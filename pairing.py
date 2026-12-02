"""Local, expiring QR invitations and separately revocable tablet access."""
from __future__ import annotations

import argparse
from contextlib import contextmanager
import hashlib
import html
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time
from urllib.parse import urlsplit


INVITATION_SECONDS = 15 * 60
DEVICE_LIMIT = 8
SESSION_SECONDS = 30 * 24 * 60 * 60
SESSION_LIMIT = 16
SESSION_LABELS = ("Mein Handy", "Mein Tablet")


def digest(value):
    return hashlib.sha256(value.encode("ascii")).hexdigest()


class PairingStore:
    def __init__(self, directory, meter, meter_id):
        directory = Path(directory)
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.path = directory / "tablet-zugaenge.sqlite3"
        self.meter = meter
        self.binding = digest(meter + ":" + meter_id)
        if self.path.is_symlink():
            raise ValueError("Die Tablet-Zugänge dürfen kein symbolischer Link sein.")
        fd = os.open(self.path, os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600)
        os.close(fd)
        with self.connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS invitations (digest TEXT PRIMARY KEY, binding TEXT NOT NULL, expires INTEGER NOT NULL, redeemed TEXT);
                CREATE TABLE IF NOT EXISTS devices (digest TEXT PRIMARY KEY, binding TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS sessions (
                    digest TEXT PRIMARY KEY, binding TEXT NOT NULL, id TEXT NOT NULL UNIQUE,
                    label TEXT NOT NULL, expires INTEGER NOT NULL, lastseen INTEGER NOT NULL,
                    source_digest TEXT
                );
            """)
            if "redeemed" not in {row[1] for row in db.execute("PRAGMA table_info(invitations)")}:
                db.execute("ALTER TABLE invitations ADD COLUMN redeemed TEXT")

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path, timeout=5)
        try:
            connection.execute("PRAGMA secure_delete=ON")
            with connection:
                yield connection
        finally:
            connection.close()

    @staticmethod
    def _remove_expired(db, current):
        # Retention is enforced on the next station/store operation, not by a
        # background timer. Permanent QR grants and meter history are untouched.
        db.execute("DELETE FROM sessions WHERE expires<=?", (current,))
        db.execute("DELETE FROM invitations WHERE expires<=?", (current,))

    def cleanup_expired(self, now=None):
        current = int(time.time() if now is None else now)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)

    def issue(self, now=None):
        token = secrets.token_hex(16)
        current = int(time.time() if now is None else now)
        expires = current + INVITATION_SECONDS
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)
            db.execute("DELETE FROM invitations")
            db.execute("INSERT INTO invitations VALUES (?, ?, ?, NULL)", (digest(token), self.binding, expires))
        return token

    def redeem(self, token, now=None, expected_meter=None, device=None):
        if not isinstance(token, str) or not re.fullmatch(r"[0-9a-f]{32}", token):
            return None
        device = secrets.token_hex(32).upper() if device is None else device
        if not isinstance(device, str) or not re.fullmatch(r"[0-9A-F]{64}", device):
            return None
        current = int(time.time() if now is None else now)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)
            found = db.execute("SELECT redeemed FROM invitations WHERE digest=? AND binding=? AND expires>?",
                               (digest(token), self.binding, current)).fetchone()
            if not found:
                return None
            if expected_meter and expected_meter != self.meter:
                raise ValueError("Diese Station gehört zu einem anderen Zählpunkt.")
            if found[0] is not None:
                # Retry of a lost response may use exactly the same private device
                # credential. A second tablet cannot claim this invitation.
                if found[0] == digest(device) and db.execute("SELECT 1 FROM devices WHERE digest=? AND binding=?",
                                                           (found[0], self.binding)).fetchone():
                    return device
                return None
            count = db.execute("SELECT count(*) FROM devices WHERE binding=?", (self.binding,)).fetchone()[0]
            if count >= DEVICE_LIMIT:
                raise ValueError("Die Station hat bereits acht Tablet-Zugänge. Bitte die helfende Person um Freigabe bitten.")
            db.execute("UPDATE invitations SET redeemed=? WHERE digest=?", (digest(device), digest(token)))
            db.execute("INSERT INTO devices VALUES (?, ?)", (digest(device), self.binding))
        return device

    def accepts(self, token):
        if not isinstance(token, str) or not re.fullmatch(r"[0-9A-F]{64}", token):
            return False
        with self.connect() as db:
            return db.execute("SELECT 1 FROM devices WHERE digest=? AND binding=?",
                              (digest(token), self.binding)).fetchone() is not None

    def revoke_all(self):
        with self.connect() as db:
            db.execute("DELETE FROM devices")
            db.execute("DELETE FROM invitations")
            db.execute("DELETE FROM sessions")

    def create_session(self, label, source=None, now=None):
        if label not in SESSION_LABELS:
            raise ValueError("Bitte Handy oder Tablet als Gerätenamen wählen.")
        current = int(time.time() if now is None else now)
        token = secrets.token_hex(32).upper()
        identifier = secrets.token_hex(6)
        source_hash = digest(source) if isinstance(source, str) and re.fullmatch(r"[0-9A-F]{64}", source) else None
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)
            # A lost login response must not use another slot on each retry.
            # Only unacknowledged migrations from this exact QR access are replaced.
            if source_hash:
                db.execute("DELETE FROM sessions WHERE binding=? AND source_digest=?", (self.binding, source_hash))
            if db.execute("SELECT count(*) FROM sessions WHERE binding=?", (self.binding,)).fetchone()[0] >= SESSION_LIMIT:
                raise ValueError("Bitte zuerst einen nicht mehr verwendeten Gerätezugang widerrufen.")
            db.execute("INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?)",
                       (digest(token), self.binding, identifier, label, current + SESSION_SECONDS, current, source_hash))
        return token

    def use_session(self, token, now=None):
        if not isinstance(token, str) or not re.fullmatch(r"[0-9A-F]{64}", token):
            return False
        current = int(time.time() if now is None else now)
        hashed = digest(token)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)
            row = db.execute("SELECT source_digest FROM sessions WHERE digest=? AND binding=? AND expires>?",
                             (hashed, self.binding, current)).fetchone()
            if row is None:
                return False
            # Arrival of the HttpOnly cookie confirms that the browser received
            # it. Retire the old QR access only after this acknowledgement.
            if row[0]:
                db.execute("DELETE FROM devices WHERE digest=? AND binding=?", (row[0], self.binding))
            db.execute("UPDATE sessions SET lastseen=?, expires=?, source_digest=NULL WHERE digest=?",
                       (current, current + SESSION_SECONDS, hashed))
        return True

    def revoke_session(self, token):
        if not isinstance(token, str) or not re.fullmatch(r"[0-9A-F]{64}", token):
            return
        with self.connect() as db:
            db.execute("DELETE FROM sessions WHERE digest=? AND binding=?", (digest(token), self.binding))

    def list_sessions(self, now=None):
        current = int(time.time() if now is None else now)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            self._remove_expired(db, current)
            rows = db.execute("SELECT id, label, lastseen, expires FROM sessions WHERE binding=? AND expires>? ORDER BY lastseen DESC, id",
                              (self.binding, current)).fetchall()
        return [dict(zip(("id", "label", "lastseen", "expires"), row)) for row in rows]

    def revoke_session_id(self, identifier):
        if not isinstance(identifier, str) or not re.fullmatch(r"[0-9a-f]{12}", identifier):
            raise ValueError("Bitte die zwölfstellige Geräte-ID aus --list-tablets verwenden.")
        with self.connect() as db:
            return db.execute("DELETE FROM sessions WHERE id=? AND binding=?", (identifier, self.binding)).rowcount > 0


def base_address(raw):
    url = urlsplit(raw)
    try:
        port = url.port
    except ValueError as error:
        raise ValueError("Die Stationsadresse hat keinen gültigen Port.") from error
    if (url.scheme != "https" or not url.hostname or url.username or url.password or
            url.path not in ("", "/") or url.query or url.fragment or not raw.isascii() or
            not re.fullmatch(r"[a-zA-Z0-9.-]+", url.hostname) or (port is not None and not 1 <= port <= 65535)):
        raise ValueError("Bitte die geprüfte HTTPS-Adresse der Station ohne Zusatz eingeben.")
    return "https://" + url.netloc.lower() + "/"


def card_document(address, token):
    from qr_svg import qr_svg
    link = base_address(address) + "#koppeln=" + token
    code = qr_svg(link)
    # The invitation appears only in this private, explicitly generated card.
    return ("<!doctype html><html lang='de'><meta charset='utf-8'>"
            "<meta name='referrer' content='no-referrer'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>Dein Tablet verbinden</title><style>body{font:22px system-ui;max-width:38rem;margin:2rem auto;padding:1rem}"
            "svg{display:block;width:min(100%,24rem);height:auto}li{margin:1rem 0}a{overflow-wrap:anywhere}</style>"
            "<h1>Dein Tablet verbinden</h1><ol><li>Tablet mit deinem WLAN verbinden.</li>"
            "<li>Kamera öffnen und diesen QR-Code ansehen.</li><li>Auf den Link und dann auf „Dieses Tablet verbinden“ tippen.</li></ol>"
            + code + "<p>Nur für deinen Haushalt: Diese Karte gewährt Zugriff auf die Verbrauchswerte. "
            "Sie gilt einmal und nur 15 Minuten ab Erstellung. Danach kann die helfende Person eine neue Karte erstellen.</p>"
            "<p>Keine Sicherheitswarnung übergehen. Die Station und dieses Tablet müssen vorher sicher eingerichtet sein.</p>"
            "<p>Wenn die Karte auf diesem Tablet geöffnet ist: <a href='" + html.escape(link, quote=True) +
            "'>Dieses Tablet verbinden</a></p></html>")


def main():
    parser = argparse.ArgumentParser(description="Private Verbindungskarte für eine vorbereitete Lesestation erstellen")
    parser.add_argument("--base-url", help="Geprüfte HTTPS-Adresse der Station im Heimnetz")
    parser.add_argument("--output", type=Path, help="Private HTML-Verbindungskarte außerhalb des Projektordners")
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument("--revoke-tablets", action="store_true", help="Alle QR-Zugänge, gemerkten Geräte und die Einladung widerrufen")
    actions.add_argument("--list-tablets", action="store_true", help="Gemerkte Geräte mit öffentlicher Geräte-ID anzeigen")
    actions.add_argument("--revoke-tablet", metavar="ID", help="Ein gemerktes Gerät anhand seiner öffentlichen Geräte-ID widerrufen")
    args = parser.parse_args()
    from start import data_home, read_config
    try:
        directory = data_home()
        config = read_config(directory)
        if config is None:
            raise ValueError("Zuerst die Station und den echten Zähler einmalig vorbereiten.")
        store = PairingStore(directory, config["meter"], config["meter_id"])
        if args.list_tablets or args.revoke_tablet:
            if args.output or args.base_url:
                raise ValueError("Geräteverwaltung und neue Karte bitte getrennt ausführen.")
            if args.list_tablets:
                for device in store.list_sessions():
                    seen = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(device["lastseen"]))
                    print(device["id"], device["label"], "zuletzt verwendet:", seen)
                print("Geräteliste abgeschlossen. Angezeigte IDs sind keine Zugangsschlüssel.")
            else:
                print("Gerätezugang widerrufen." if store.revoke_session_id(args.revoke_tablet) else "Kein aktiver Gerätezugang mit dieser ID gefunden.")
            return
        if args.revoke_tablets:
            if args.output or args.base_url:
                raise ValueError("Widerruf und neue Karte bitte getrennt ausführen.")
            store.revoke_all()
            print("Alle QR-Zugänge, gemerkten Geräte und die Einladung sind widerrufen. Der manuelle Stationscode bleibt unverändert.")
            return
        if not args.output or not args.base_url:
            raise ValueError("Für eine Karte --base-url und --output angeben.")
        target = args.output.expanduser().absolute()
        project = Path(__file__).resolve().parent
        if target.resolve().is_relative_to(project) or target.suffix.lower() != ".html":
            raise ValueError("Die private HTML-Karte muss außerhalb des Projektordners liegen.")
        # Check size/format before replacing any existing invitation.
        card_document(args.base_url, "0" * 32)
        fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as file:
                file.write(card_document(args.base_url, store.issue()))
        except BaseException:
            target.unlink(missing_ok=True)
            raise
        print("Private Verbindungskarte erstellt. Lokal öffnen; einmal verwendbar, 15 Minuten gültig. Nicht veröffentlichen.")
    except (ValueError, OSError, sqlite3.Error) as error:
        parser.exit(1, str(error) + "\n")


if __name__ == "__main__":
    main()
