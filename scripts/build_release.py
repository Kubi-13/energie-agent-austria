"""Create a deterministic source archive from the reviewed public manifest."""
from __future__ import annotations

import argparse
import hashlib
from io import BytesIO
from pathlib import Path
import sys
import zipfile

from check_release import ROOT, verify


def archive_bytes(root: Path, files: list[Path], version: str) -> bytes:
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for file in sorted(files):
            name = "energie-agent-austria-" + version + "/" + file.relative_to(root).as_posix()
            info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            data = file.read_bytes()
            # Match .gitattributes. Vendored OCR bytes, including compressed
            # language data and original licenses, must keep their pinned hashes.
            preserve = file.relative_to(root).as_posix().startswith(("dist/vendor/invoice-ocr/", "android/vendor/zxing-core/", "native/ocr/"))
            if not preserve and file.suffix.lower() not in {".png", ".gz", ".wasm"}:
                data = data.replace(b"\r\n", b"\n")
                if file.suffix.lower() == ".cmd":
                    data = data.replace(b"\n", b"\r\n")
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    return buffer.getvalue()


def write_once(path: Path, data: bytes) -> None:
    if path.exists():
        if path.read_bytes() != data:
            raise ValueError("Ein anderes Paket liegt bereits unter " + path.name + ". Anderen Ausgabeordner wählen.")
        return
    with path.open("xb") as stream:
        stream.write(data)


def main() -> int:
    parser = argparse.ArgumentParser(description="Geprüftes Quellcodepaket mit SHA-256 erstellen")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "artifacts")
    args = parser.parse_args()
    try:
        files = verify()
        version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
        output = args.output_dir.resolve()
        if output.is_relative_to(ROOT) and (output == ROOT or output.relative_to(ROOT).parts[0] != "artifacts"):
            raise ValueError("Innerhalb des Projekts nur artifacts als Ausgabeordner verwenden")
        output.mkdir(parents=True, exist_ok=True)
        target = output / ("Energie-Agent-Austria-" + version + ".zip")
        data = archive_bytes(ROOT, files, version)
        digest = hashlib.sha256(data).hexdigest()
        write_once(target, data)
        write_once(target.with_suffix(".zip.sha256"), (digest + "  " + target.name + "\n").encode("ascii"))
        with zipfile.ZipFile(BytesIO(data)) as archive:
            if archive.testzip() is not None or len(archive.namelist()) != len(files):
                raise ValueError("Archivprüfung fehlgeschlagen")
        print(f"Erstellt: {target}\nSHA-256: {digest}\nDateien: {len(files)}")
    except (OSError, ValueError) as error:
        print("Paket nicht erstellt: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
