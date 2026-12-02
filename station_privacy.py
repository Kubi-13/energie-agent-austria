"""Bounded retention and erasure of this station's explicitly owned files.

No recursive deletion and no deletion through user-provided paths or symlinks.
Exports, OS backups, TLS keys and legacy provisioning files are not owned here.
"""
import json
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3
import stat
import tempfile
import time

from collector import DEFAULT_RETENTION_DAYS, RETENTION_DAYS, DAY_MS

RETENTION_FILE = "aufbewahrung.json"
RESET_FILE = "station-zurueckgesetzt.json"
HISTORY = re.compile(r"direkt-[0-9a-f]{64}\.sqlite3\Z")
OWNED = re.compile(r"(?:direkt-[0-9a-f]{64}|tablet-zugaenge)\.sqlite3(?:-wal|-shm|-journal)?\Z")
EXACT_FILES = frozenset({"direktstation.json", "leser.json", "tablet-tls.json", RETENTION_FILE, "am550-key.cred"})


class StationPrivacy:
    def __init__(self, directory):
        self.directory = Path(directory).absolute()
        self._check_directory()
        self.days = DEFAULT_RETENTION_DAYS
        path = self.directory / RETENTION_FILE
        if path.exists():
            self._check_file(path)
            value = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(value, dict) or set(value) != {"days"}:
                raise ValueError("Die Aufbewahrungsregel ist beschädigt.")
            self.days = self.validate_days(value["days"])

    @staticmethod
    def validate_days(days):
        if type(days) is not int or days not in RETENTION_DAYS:
            raise ValueError("Bitte 30, 90 oder 365 Tage wählen.")
        return days

    def _check_directory(self):
        for path in (self.directory, *self.directory.parents):
            if path.is_symlink() or getattr(path, "is_junction", lambda: False)():
                raise ValueError("Der Stationsspeicher darf keine symbolischen Links enthalten.")
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not self.directory.is_dir():
            raise ValueError("Der Stationsspeicher ist kein Verzeichnis.")

    def _check_file(self, path):
        # Never resolve first: resolving would hide an attacker-controlled link.
        if path.parent != self.directory or path.is_symlink() or getattr(path, "is_junction", lambda: False)():
            raise ValueError("Eine Stationsdatei wurde umgeleitet.")
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError("Eine Stationsdatei ist keine einzelne reguläre Datei.")

    def _write(self, name, value):
        self._check_directory()
        target = self.directory / name
        if target.exists() or target.is_symlink():
            self._check_file(target)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.directory, delete=False) as stream:
            temp = Path(stream.name)
            try:
                json.dump(value, stream, separators=(",", ":"))
                stream.flush()
                os.fsync(stream.fileno())
            except BaseException:
                stream.close()
                temp.unlink(missing_ok=True)
                raise
        try:
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)

    def set_days(self, days):
        days = self.validate_days(days)
        self._write(RETENTION_FILE, {"days": days})
        self.days = days

    def reset_state(self):
        path = self.directory / RESET_FILE
        if not path.exists():
            return None
        self._check_file(path)
        value = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(value, dict) or value.get("phase") not in ("pending", "complete"):
            raise ValueError("Der Löschstatus der Station ist beschädigt.")
        return value

    def mark_reset(self, *, complete, external_credential, service_stop_required=False):
        self._write(RESET_FILE, {"phase": "complete" if complete else "pending",
                                "externalCredentialRemaining": bool(external_credential),
                                "serviceStopRequired": bool(service_stop_required)})

    def owned_files(self):
        self._check_directory()
        files = [path for path in self.directory.iterdir() if path.name in EXACT_FILES or OWNED.fullmatch(path.name)]
        for path in files:
            self._check_file(path)
        return files

    def prune(self, now_ms=None, active_path=None):
        """Clean old inactive meter databases too; use the collector for its DB."""
        cutoff = (time.time_ns() // 1_000_000 if now_ms is None else now_ms) - self.days * DAY_MS
        for path in self.owned_files():
            if not HISTORY.fullmatch(path.name) or (active_path is not None and path == Path(active_path)):
                continue
            with closing(sqlite3.connect(path, timeout=5)) as db:
                db.execute("PRAGMA secure_delete=ON")
                with db:
                    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                    if "intervals" in tables:
                        db.execute("DELETE FROM intervals WHERE start_ms < ?", (cutoff,))

    def erase_owned_files(self):
        """Caller has stopped collection, closed databases and blocked new requests.

        This is logical deletion, not a promise of forensic overwrite on flash.
        The data-free reset marker deliberately remains to prevent resurrection.
        """
        files = self.owned_files()
        for path in files:
            self._check_file(path)
            path.unlink()
        if self.owned_files():
            raise OSError("Nicht alle Stationsdaten konnten gelöscht werden.")
