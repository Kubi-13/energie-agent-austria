"""Build the offline, sample-only, per-user Windows MSI with Windows Installer.

The installed files are a local webpage, its example calculation and documentation.
Only the developer machine needs Python. There is no downloadable runtime.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import uuid

ROOT = Path(__file__).resolve().parents[1]


def sha256(file: Path) -> str:
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def checked_source(relative: str) -> Path:
    file = ROOT / relative
    if not file.is_file() or file.is_symlink() or not file.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError("Build source missing or linked: " + relative)
    for parent in file.parents:
        if parent == ROOT:
            break
        if parent.is_symlink() or (hasattr(parent, "is_junction") and parent.is_junction()):
            raise ValueError("Linked build source: " + relative)
    return file


def checked_directory(directory: Path, allowed: Path) -> Path:
    directory = directory.absolute()
    if ".." in directory.parts or not directory.is_relative_to(allowed.absolute()):
        raise ValueError("Build directory is outside its allowed root")
    # Check every existing ancestor before creating anything; do not follow a junction.
    for candidate in [directory, *directory.parents]:
        if candidate.exists() and (candidate.is_symlink() or (hasattr(candidate, "is_junction") and candidate.is_junction())):
            raise ValueError("Linked build directory is not supported")
    if directory.resolve() != directory:
        raise ValueError("Ambiguous build directory")
    directory.mkdir(parents=True, exist_ok=True)
    return directory


def command(args: list[str], cwd: Path = ROOT, tool_path: Path | None = None) -> str:
    environment = os.environ.copy()
    # A calling PowerShell 7 process can export incompatible module paths to Windows PowerShell.
    environment.pop("PSModulePath", None)
    environment.pop("PSMODULEPATH", None)
    # CLR activation happens before managed Main; compiler/runtime overrides must
    # be removed by this parent process, not by the managed tool being started.
    for key in list(environment):
        upper = key.upper()
        if upper.startswith(("COR_", "CORECLR_", "COMPLUS_", "DOTNET_", "APPDOMAIN_MANAGER_")) or upper in {"CL", "_CL_", "LINK", "_LINK_", "INCLUDE", "LIB", "LIBPATH"}:
            environment.pop(key)
    if tool_path is not None:
        # link.exe locates the SDK's manifest tool as a child. Prefer the verified
        # installed SDK directory without changing the caller's environment.
        environment["PATH"] = str(tool_path) + os.pathsep + environment.get("PATH", "")
    result = subprocess.run(args, cwd=cwd, env=environment, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode:
        raise ValueError("Build command failed: " + Path(args[0]).name + "\n" + (result.stdout + result.stderr)[-6000:])
    return result.stdout.strip()


def icon_bytes(png: bytes) -> bytes:
    # ICO accepts embedded PNG at 256px; use the existing, owned 192px project icon.
    if not png.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Expected project PNG icon")
    width, height = struct.unpack(">II", png[16:24])
    if width != height or not 1 <= width <= 256:
        raise ValueError("Unsupported icon dimensions")
    return struct.pack("<HHH", 0, 1, 1) + struct.pack("<BBBBHHII", width % 256, height % 256, 0, 0, 1, 32, len(png), 22) + png


def prepare_payload(payload: Path) -> dict[str, str]:
    """Stage exactly the source-controlled list checked again by the MSI builder."""
    files = checked_source("windows/demo-payload.txt").read_text(encoding="utf-8").splitlines()
    hashes = {}
    for relative in files:
        if not relative or relative in hashes or not re.fullmatch(r"[a-zA-Z0-9_./-]+", relative) or any(
            part in ("", ".", "..") for part in relative.split("/")
        ):
            raise ValueError("Invalid demo payload manifest entry")
        target = payload / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if relative == "app.ico":
            target.write_bytes(icon_bytes(checked_source("dist/icons/icon-192.png").read_bytes()))
        else:
            source = "windows/README-installed.txt" if relative == "README.txt" else relative
            shutil.copyfile(checked_source(source), target)
        hashes[relative] = sha256(target)
    return hashes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "output" / "windows-demo")
    parser.add_argument("--sign-thumbprint", help="Optional existing trusted code-signing certificate in CurrentUser/My; no certificate is created")
    parser.add_argument("--signtool", type=Path)
    args = parser.parse_args()
    try:
        if os.name != "nt":
            raise ValueError("Windows build tools are required")
        version = checked_source("VERSION").read_text(encoding="utf-8").strip()
        if not re.fullmatch(r"\d{1,3}\.\d{1,3}\.\d{1,5}", version):
            raise ValueError("Expected a three-part MSI version")
        if args.sign_thumbprint and (not re.fullmatch(r"[0-9A-Fa-f]{40}", args.sign_thumbprint) or not args.signtool or not args.signtool.is_file()):
            raise ValueError("Signing requires an existing certificate thumbprint and signtool")
        output = checked_directory(args.output_dir, ROOT / "output")
        final = output / f"Energie-Agent-Austria-{version}-Windows-Demo-x64.msi"
        if final.exists():
            raise ValueError("Installer already exists; choose a fresh output directory")
        work = output / ("build-" + uuid.uuid4().hex)
        payload = work / "payload"
        payload.mkdir(parents=True)
        files = prepare_payload(payload)
        powershell = str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe")
        candidate = work / "installer.msi"
        msi_command = [powershell, "-NoProfile", "-NonInteractive", "-File", str(checked_source("windows/build-msi.ps1")), "-PayloadDirectory", str(payload), "-OutputPath", str(candidate), "-Version", version]
        if args.sign_thumbprint:
            msi_command.append("-PublisherSigned")
        command(msi_command)
        if args.sign_thumbprint:
            command([str(args.signtool), "sign", "/sha1", args.sign_thumbprint, "/fd", "SHA256", "/tr", "https://timestamp.digicert.com", "/td", "SHA256", str(candidate)])
            command([str(args.signtool), "verify", "/pa", "/all", str(candidate)])
        # A requested signature must succeed before a deliverable path is created.
        candidate.replace(final)
        digest = sha256(final)
        final.with_suffix(".msi.sha256").write_text(digest + "  " + final.name + "\n", encoding="ascii")
        inventory = {
            "product": "Energie Agent Austria Demo", "version": version, "platform": "Windows 11 x64",
            "installer_sha256": digest, "publisher_signed": bool(args.sign_thumbprint),
            "entry": "windows/demo/index.html", "licenses": ["LICENSE"], "files": files,
        }
        (output / "build-inventory.json").write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Created: " + str(final))
        print("SHA-256: " + digest)
        print("Publisher signed: " + str(bool(args.sign_thumbprint)))
        print("Payload: " + str(payload))
        return 0
    except (OSError, ValueError) as error:
        print("Windows installer not created: " + str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
