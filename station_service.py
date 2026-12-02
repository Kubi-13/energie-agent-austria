"""Helpers for a prepared Linux station; never put the meter key in argv or logs."""
from __future__ import annotations

import argparse
import getpass
from ipaddress import IPv4Address, IPv4Network
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import warnings


CREDENTIAL_NAME = "am550-key"
ROOT = Path(__file__).resolve().parent
_KEY = re.compile(rb"[0-9a-fA-F]{32}(?:\r?\n)?\Z")
_PRIVATE = tuple(IPv4Network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def _private_directory(path: Path) -> Path:
    """Reject link redirection and publicly writable/readable final directories."""
    if not path.is_absolute() or ".." in path.parts:
        raise ValueError("Ein absoluter, geschützter Stationspfad ist erforderlich.")
    try:
        for component in (path, *path.parents):
            if component.is_symlink():
                raise ValueError("Stationspfade dürfen keine symbolischen Links enthalten.")
        info = path.stat()
        if not stat.S_ISDIR(info.st_mode):
            raise ValueError("Das geschützte Stationsverzeichnis fehlt.")
        if os.name == "posix" and (info.st_mode & 0o077 or
                (os.geteuid() != 0 and info.st_uid not in (0, os.geteuid()))):
            raise ValueError("Das Stationsverzeichnis muss nur für sein Dienstkonto zugänglich sein (0700).")
    except OSError as error:
        raise ValueError("Das geschützte Stationsverzeichnis kann nicht geöffnet werden.") from error
    return path


def _read_private_file(path: Path, limit: int) -> bytes:
    _private_directory(path.parent)
    try:
        before = path.lstat()
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > limit:
            raise ValueError("Die geschützte Stationsdatei ist keine zulässige reguläre Datei.")
        if os.name == "posix" and (before.st_mode & 0o077 or before.st_uid not in (0, os.geteuid())):
            raise ValueError("Die geschützte Stationsdatei darf nur für ihr Dienstkonto lesbar sein.")
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
        with os.fdopen(os.open(path, flags), "rb") as stream:
            opened = os.fstat(stream.fileno())
            if (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
                raise ValueError("Die Stationsdatei wurde während des Öffnens verändert.")
            value = stream.read(limit + 1)
            if len(value) > limit:
                raise ValueError("Die geschützte Stationsdatei ist zu groß.")
            return value
    except OSError as error:
        raise ValueError("Die geschützte Stationsdatei fehlt oder ist nicht lesbar.") from error


def read_credential_key(profile: str) -> str | None:
    """Read systemd's runtime credential, not an arbitrary supplied secret path."""
    if profile == "dsmr":
        return None
    if profile != "wien-iskra":
        raise ValueError("Die vorbereitete verschlüsselte Station ist für den Wiener AM550 vorgesehen.")
    directory = os.environ.get("CREDENTIALS_DIRECTORY")
    if not directory:
        raise ValueError("Der Dienst hat keinen geschützten AM550-Schlüssel erhalten. Die Vorbereitung prüfen lassen.")
    value = _read_private_file(Path(directory) / CREDENTIAL_NAME, 34)
    if not _KEY.fullmatch(value):
        raise ValueError("Der geschützte AM550-Schlüssel hat nicht das erforderliche Format.")
    return value.rstrip(b"\r\n").decode("ascii")


def validate_prepared(directory: Path, config, *, host: str, tls) -> None:
    """Fail closed before an unattended service starts; setup remains a separate action."""
    if sys.platform != "linux":
        raise ValueError("Der vorbereitete Dienst benötigt Linux mit systemd-Credentials.")
    if config is None:
        raise ValueError("Die Lesestation ist noch nicht vorbereitet. Zähler und Lesekopf zuerst einmalig zuordnen.")
    try:
        address = IPv4Address(host)
    except ValueError:
        raise ValueError("Die vorbereitete Station benötigt eine feste private IPv4-Adresse.") from None
    if not any(address in network for network in _PRIVATE):
        raise ValueError("Die vorbereitete Station benötigt eine feste private IPv4-Adresse.")
    if tls is None:
        raise ValueError("Die vorbereitete Station benötigt ein vertrauenswürdig eingerichtetes HTTPS-Zertifikat.")
    _private_directory(Path(directory))
    # Check permissions and link redirection as well as read_config's content checks.
    _read_private_file(Path(directory) / "direktstation.json", 8192)


def encrypt_key(output: Path) -> None:
    """Run during provisioning on the station; output only encrypted credentials."""
    if sys.platform != "linux" or not sys.stdin.isatty():
        raise ValueError("Zum Vorbereiten den Befehl in einem Linux-Terminal auf der Lesestation öffnen.")
    executable = shutil.which("systemd-creds")
    if not executable:
        raise ValueError("systemd-creds fehlt. Die Station benötigt systemd ab Version 250.")
    output = Path(output)
    _private_directory(output.parent)
    if output.is_relative_to(ROOT) or output.exists() or output.is_symlink():
        raise ValueError("Ein neuer Ausgabepfad außerhalb des Projektordners ist erforderlich.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            value = getpass.getpass("AM550-Kundenschlüssel (Eingabe verdeckt): ")
        except getpass.GetPassWarning as error:
            raise ValueError("Dieses Terminal kann den Schlüssel nicht verdeckt entgegennehmen.") from error
    if not re.fullmatch(r"[0-9a-fA-F]{32}", value):
        raise ValueError("Der AM550-Schlüssel muss aus 32 Hexzeichen bestehen.")
    try:
        result = subprocess.run([executable, "encrypt", "--name=" + CREDENTIAL_NAME,
                                 "--with-key=auto", "-", "-"],
                                input=value.encode("ascii"), stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, timeout=30, check=False)
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("Die verschlüsselte Schlüsselablage konnte nicht erstellt werden.") from error
    finally:
        value = None
    # Do not echo stderr: tools can include their input in diagnostic output.
    if result.returncode or not result.stdout or len(result.stdout) > 256 * 1024:
        raise ValueError("Die verschlüsselte Schlüsselablage konnte nicht erstellt werden.")
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
    try:
        with os.fdopen(os.open(output, flags, 0o600), "wb") as stream:
            stream.write(result.stdout)
            stream.flush()
            os.fsync(stream.fileno())
    except OSError as error:
        raise ValueError("Die verschlüsselte Schlüsselablage konnte nicht gespeichert werden.") from error


def main() -> int:
    parser = argparse.ArgumentParser(description="Vorbereitung einer dauerhaft laufenden AM550-Station")
    commands = parser.add_subparsers(dest="command", required=True)
    command = commands.add_parser("encrypt-key", help="Kundenschlüssel verdeckt eingeben und für systemd verschlüsseln")
    command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        encrypt_key(args.output)
    except (ValueError, EOFError) as error:
        print(str(error), file=sys.stderr)
        return 1
    print("Verschlüsselte Schlüsselablage erstellt. Der Schlüssel wurde nicht ausgegeben.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
