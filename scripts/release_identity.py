"""Assign one signed artifact to each Windows / Android release version."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
REGISTER = ROOT / "releases" / "identities"
PLATFORMS = ("windows", "android", "android-test", "android-pilot")
VERSION_PATTERN = r"(?:0|[1-9][0-9]{0,2})"


def version_parts(version: str) -> tuple[int, int, int]:
    if not re.fullmatch(rf"{VERSION_PATTERN}\.{VERSION_PATTERN}\.{VERSION_PATTERN}", version):
        raise ValueError("VERSION muss drei kanonische Dezimalzahlen enthalten, z. B. 0.17.3.")
    major, minor, patch = (int(part) for part in version.split("."))
    if major > 255 or minor > 255 or (major, minor, patch) == (0, 0, 0):
        raise ValueError("VERSION überschreitet die gemeinsamen Grenzen für MSI und Android.")
    return major, minor, patch


def android_version_code(version: str) -> int:
    major, minor, patch = version_parts(version)
    return major * 1_000_000 + minor * 1_000 + patch


def require_android_signer(fingerprint: str, register: Path = REGISTER) -> None:
    approved = (register / "android-publisher.sha256").read_text(encoding="ascii").strip().lower()
    if not re.fullmatch(r"[a-f0-9]{64}", approved):
        raise ValueError("Für Android ist noch kein Herausgeberzertifikat in android-publisher.sha256 festgelegt.")
    if fingerprint.lower() != approved:
        raise ValueError("Android-Signieridentität weicht vom hinterlegten öffentlichen Fingerabdruck ab.")


def require_new_version(version: str, register: Path = REGISTER, *, platform: str | None = None) -> None:
    parts = version_parts(version)
    archived = json.loads((register / "audited.json").read_text(encoding="utf-8"))
    if not isinstance(archived, dict) or not archived:
        raise ValueError("Das Register der geprüften Altstände ist unvollständig.")
    for archived_version, hashes in archived.items():
        if (not isinstance(hashes, dict) or set(hashes) != {"windows-demo-msi", "android-test-apk"}
                or not all(isinstance(digest, str) and re.fullmatch(r"[a-f0-9]{64}", digest) for digest in hashes.values())):
            raise ValueError("Ungültige Paketprüfsummen im Register der Altstände.")
        if parts <= version_parts(archived_version):
            raise ValueError(f"{version} ist durch einen früheren Prüfstand gesperrt. VERSION erhöhen.")
    for record in register.glob("*.sha256"):
        if record.name == "android-publisher.sha256":
            continue
        previous, separator, family = record.stem.partition("-")
        if (not separator or family not in PLATFORMS
                or not re.fullmatch(r"[0-9a-f]{64}\n?", record.read_text(encoding="ascii"))):
            raise ValueError("Ungültiger Eintrag im Versionsregister: " + record.name)
        if parts < version_parts(previous):
            raise ValueError(f"{version} ist älter als der registrierte Stand {previous}.")
    if platform is not None:
        if platform not in PLATFORMS:
            raise ValueError("Unbekannte Release-Plattform.")
        if (register / f"{version}-{platform}.sha256").exists():
            raise ValueError(f"{platform} {version} ist bereits vergeben. Originalpaket verwenden oder VERSION erhöhen.")


def bind_package(version: str, platform: str, package: Path, register: Path = REGISTER) -> None:
    """Bind verified package bytes before exposing the build output, also across output folders."""
    if platform not in PLATFORMS:
        raise ValueError("Unbekannte Release-Plattform.")
    version_parts(version)
    with package.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    lock = register / ".write-lock"
    try:
        lock.mkdir()
    except FileExistsError as error:
        raise ValueError("Das Versionsregister ist belegt. Lauf abwarten und Register prüfen.") from error
    try:
        require_new_version(version, register)
        record = register / f"{version}-{platform}.sha256"
        if record.exists():
            if record.read_text(encoding="ascii").strip() != digest:
                raise ValueError(f"Abweichende Paketbytes für {platform} {version}. Neue VERSION erforderlich.")
            return
        # A terminated process cannot expose a partial receipt as a valid release.
        with tempfile.NamedTemporaryFile(dir=register, prefix=".pending-", delete=False) as pending:
            temporary = Path(pending.name)
        try:
            with temporary.open("wb") as stream:
                stream.write((digest + "\n").encode("ascii"))
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, record)
        finally:
            temporary.unlink(missing_ok=True)
    finally:
        lock.rmdir()


def main() -> int:
    parser = argparse.ArgumentParser(description="Projektversion und belegte Release-Kennungen prüfen")
    parser.add_argument("--version", default=(ROOT / "VERSION").read_text(encoding="ascii").strip())
    args = parser.parse_args()
    try:
        require_new_version(args.version)
        print(f"Projektversion {args.version} | Android versionCode {android_version_code(args.version)}")
        for platform in PLATFORMS:
            record = REGISTER / f"{args.version}-{platform}.sha256"
            print(f"{platform}: " + (record.read_text(encoding="ascii").strip() if record.exists() else "noch frei"))
    except (OSError, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
