"""Build a private, per-user Windows MSI with a pinned official Node.js runtime.

No account access, installation, certificate generation or cloud publishing.
Only --download-runtime permits downloading the pinned archive from nodejs.org.
The host application's Node runtime is never redistributed.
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
import urllib.request
import uuid
import zipfile

ROOT = Path(__file__).resolve().parents[1]
NODE_VERSION = "24.23.0"
NODE_ARCHIVE = f"node-v{NODE_VERSION}-win-x64.zip"
# Obtained from https://nodejs.org/dist/v24.23.0/SHASUMS256.txt on 2026-12-03.
NODE_SHA256 = "7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772"
NODE_URL = f"https://nodejs.org/dist/v{NODE_VERSION}/{NODE_ARCHIVE}"
MAX_ARCHIVE = 128 * 1024 * 1024
PAYLOAD = (
    "LICENSE", "portal_test/browser.cjs", "portal_test/paths.cjs", "portal_test/main.cjs",
    "portal_test/read-model.cjs", "portal_test/server.cjs", "portal_test/ui/index.html",
    "portal_test/ui/app.js", "portal_test/ui/style.css", "portal_test/history-service.cjs", "portal_test/windows-history.cjs",
    "dist/modules/day-analysis.js", "dist/modules/agent-port.js", "dist/modules/source-registry.js",
    "dist/modules/local-store.js", "dist/modules/local-service.js",
    "windows/NATIVE-NOTICES.txt", "windows/licenses/MSVC-STL-LICENSE.txt",
)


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


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("Unexpected runtime download redirect")


def runtime_archive(download: bool) -> Path:
    directory = checked_directory(ROOT / "private" / "windows-build-cache", ROOT / "private")
    file = directory / NODE_ARCHIVE
    if not file.exists():
        if not download:
            raise ValueError("Pinned runtime missing; use --download-runtime once")
        temporary = directory / ("download-" + uuid.uuid4().hex + ".tmp")
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        try:
            request = urllib.request.Request(NODE_URL, headers={"User-Agent": "EnergieAgentAustria-local-build/1"})
            with opener.open(request, timeout=30) as response, temporary.open("xb") as output:
                if response.status != 200 or response.url != NODE_URL:
                    raise ValueError("Unexpected download response")
                size = 0
                while chunk := response.read(1024 * 1024):
                    size += len(chunk)
                    if size > MAX_ARCHIVE:
                        raise ValueError("Runtime archive too large")
                    output.write(chunk)
            if sha256(temporary) != NODE_SHA256:
                raise ValueError("Official runtime checksum mismatch")
            temporary.replace(file)
        finally:
            if temporary.exists():
                temporary.unlink()
    if file.is_symlink() or file.stat().st_size > MAX_ARCHIVE or sha256(file) != NODE_SHA256:
        raise ValueError("Pinned runtime archive is not authentic")
    return file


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


def native_tools() -> dict:
    """Use an already installed Microsoft C++ toolchain; never download it."""
    program_x86 = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)"))
    locator = program_x86 / "Microsoft Visual Studio/Installer/vswhere.exe"
    if not locator.is_file():
        raise ValueError("Existing Visual Studio C++ Build Tools and Windows SDK are required")
    location = command([str(locator), "-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"])
    if not location or "\n" in location:
        raise ValueError("No existing Microsoft x64 C++ toolchain found")
    vc_root = Path(location) / "VC/Tools/MSVC"
    sdk_root = program_x86 / "Windows Kits/10"
    def versions(folder: Path) -> list[Path]:
        return sorted((p for p in folder.iterdir() if p.is_dir() and re.fullmatch(r"\d+(?:\.\d+)+", p.name)),
                      key=lambda p: tuple(int(n) for n in p.name.split(".")), reverse=True)
    vc = next((p for p in versions(vc_root) if (p / "bin/Hostx64/x64/cl.exe").is_file()), None)
    sdk = next((p.name for p in versions(sdk_root / "Include") if (sdk_root / "Lib" / p.name / "um/x64/kernel32.lib").is_file()), None)
    if vc is None or sdk is None:
        raise ValueError("Existing x64 compiler and Windows SDK libraries are required")
    result = {"cl": vc / "bin/Hostx64/x64/cl.exe", "link": vc / "bin/Hostx64/x64/link.exe",
              "rc": sdk_root / "bin" / sdk / "x64/rc.exe", "mt": sdk_root / "bin" / sdk / "x64/mt.exe",
              "includes": [vc / "include", *[sdk_root / "Include" / sdk / name for name in ("ucrt", "shared", "um", "winrt")]],
              "libs": [vc / "lib/x64", sdk_root / "Lib" / sdk / "um/x64", sdk_root / "Lib" / sdk / "ucrt/x64"]}
    if any(not result[key].is_file() for key in ("cl", "link", "rc", "mt")) or any(not p.is_dir() for p in result["includes"] + result["libs"]):
        raise ValueError("The installed native toolchain is incomplete")
    return result


def compile_native_launcher(work: Path, output: Path, managed_digest: str, icon: Path | None = None, version: str = "0.0.0") -> None:
    if not re.fullmatch(r"[0-9a-f]{64}", managed_digest) or not re.fullmatch(r"\d{1,3}\.\d{1,3}\.\d{1,5}", version):
        raise ValueError("Invalid native launcher metadata")
    tool = native_tools()
    work.mkdir(parents=True, exist_ok=True)
    header = work / "ManagedLauncherIntegrity.h"
    header.write_text("static const unsigned char kManagedSha256[32] = {" + ",".join("0x" + managed_digest[i:i+2] for i in range(0, 64, 2)) + "};\n", encoding="ascii")
    obj = work / "NativeLauncher.obj"
    command([str(tool["cl"]), "/nologo", "/c", "/std:c++17", "/EHsc", "/O2", "/W4", "/WX", "/MT", "/GS", "/guard:cf", "/utf-8", "/DUNICODE", "/D_UNICODE",
             *["/I" + str(p) for p in [work, *tool["includes"]]], "/Fo" + str(obj), str(checked_source("windows/NativeLauncher.cpp"))], work)
    resources = []
    if icon is not None:
        resource = work / "NativeLauncher.rc"
        resource.write_text('#include <windows.h>\n1 ICON "' + icon.as_posix() + '"\n1 VERSIONINFO\nFILEVERSION ' + version.replace('.', ',') + ',0\nPRODUCTVERSION ' + version.replace('.', ',') + ',0\nFILEOS VOS_NT_WINDOWS32\nFILETYPE VFT_APP\nBEGIN\nBLOCK "StringFileInfo"\nBEGIN\nBLOCK "040904b0"\nBEGIN\nVALUE "FileDescription", "Energie Agent Austria\\0"\nVALUE "ProductName", "Energie Agent Austria\\0"\nVALUE "FileVersion", "' + version + '\\0"\nEND\nEND\nBLOCK "VarFileInfo"\nBEGIN\nVALUE "Translation", 0x409, 1200\nEND\nEND\n', encoding="utf-8")
        res = work / "NativeLauncher.res"
        command([str(tool["rc"]), "/nologo", *["/I" + str(p) for p in tool["includes"]], "/fo" + str(res), str(resource)], work)
        resources.append(str(res))
    command([str(tool["link"]), "/nologo", "/MACHINE:X64", "/SUBSYSTEM:WINDOWS", "/DYNAMICBASE", "/HIGHENTROPYVA", "/NXCOMPAT", "/GUARD:CF", "/CETCOMPAT", "/DEPENDENTLOADFLAG:0x800",
             "/MANIFEST:EMBED", "/MANIFESTINPUT:" + str(checked_source("windows/launcher.manifest")), "/OUT:" + str(output),
             *["/LIBPATH:" + str(p) for p in tool["libs"]], str(obj), *resources, "kernel32.lib", "user32.lib", "shell32.lib", "bcrypt.lib"], work, tool["mt"].parent)


def icon_bytes(png: bytes) -> bytes:
    # ICO accepts embedded PNG at 256px; use the existing, owned 192px project icon.
    if not png.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Expected project PNG icon")
    width, height = struct.unpack(">II", png[16:24])
    if width != height or not 1 <= width <= 256:
        raise ValueError("Unsupported icon dimensions")
    return struct.pack("<HHH", 0, 1, 1) + struct.pack("<BBBBHHII", width % 256, height % 256, 0, 0, 1, 32, len(png), 22) + png


def extract_runtime(archive: Path, payload: Path) -> None:
    # Do not extractall: only the two exact verified members are permitted.
    prefix = f"node-v{NODE_VERSION}-win-x64/"
    with zipfile.ZipFile(archive) as source:
        for member, target, maximum in [("node.exe", "runtime/node.exe", 180 * 1024 * 1024), ("LICENSE", "THIRD-PARTY-NOTICES.txt", 2 * 1024 * 1024)]:
            info = source.getinfo(prefix + member)
            if info.is_dir() or info.file_size > maximum or info.file_size < 1:
                raise ValueError("Invalid runtime archive member")
            destination = payload / target
            destination.parent.mkdir(parents=True, exist_ok=True)
            with source.open(info) as inp, destination.open("xb") as out:
                shutil.copyfileobj(inp, out)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download-runtime", action="store_true")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "output" / "windows-0.17.1-test")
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
        final = output / f"Energie-Agent-Austria-{version}-x64-test.msi"
        if final.exists():
            raise ValueError("Installer already exists; choose a fresh output directory")
        work = output / ("build-" + uuid.uuid4().hex)
        payload = work / "payload"
        payload.mkdir(parents=True)
        for relative in PAYLOAD:
            target = payload / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(checked_source(relative), target)
        shutil.copyfile(checked_source("windows/README-installed.txt"), payload / "README.txt")
        if args.sign_thumbprint:
            text = (payload / "README.txt").read_text(encoding="utf-8")
            text = text.replace("Dieses private Testpaket ist ohne Herausgebersignatur.", "Dieses private Testpaket wurde mit der beim Build gewählten Herausgebersignatur versehen.")
            (payload / "README.txt").write_text(text, encoding="utf-8")
        csc = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        icon_builder = work / "IconBuilder.exe"
        command([str(csc), "/nologo", "/target:exe", "/r:System.Drawing.dll", "/out:" + str(icon_builder), str(checked_source("windows/IconBuilder.cs"))])
        icon_png = work / "app-icon.png"
        command([str(icon_builder), str(icon_png)])
        (payload / "app.ico").write_bytes(icon_bytes(icon_png.read_bytes()))
        extract_runtime(runtime_archive(args.download_runtime), payload)
        # Verify Authenticode using Windows trust, independently of the pinned ZIP checksum.
        signature_script = work / "verify-node.ps1"
        signature_script.write_text("param([string]$File)\n$s=Get-AuthenticodeSignature -LiteralPath $File\nif($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'OpenJS Foundation'){throw 'Node publisher signature is not valid'}\n", encoding="utf-8")
        powershell = str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe")
        command([powershell, "-NoProfile", "-NonInteractive", "-File", str(signature_script), "-File", str(payload / "runtime/node.exe")])
        def sign(file: Path) -> None:
            if args.sign_thumbprint:
                command([str(args.signtool), "sign", "/sha1", args.sign_thumbprint, "/fd", "SHA256", "/tr", "https://timestamp.digicert.com", "/td", "SHA256", str(file)])
                command([str(args.signtool), "verify", "/pa", "/all", str(file)])
        history_host = payload / "EnergieAgentAustria.History.exe"
        command([str(csc), "/nologo", "/target:exe", "/platform:x64", "/optimize+", "/checked+", "/highentropyva+", "/utf8output",
                 "/r:System.Security.dll", "/out:" + str(history_host), "/win32manifest:" + str(checked_source("windows/launcher.manifest")),
                 str(checked_source("windows/WindowsHistoryStore.cs")), str(checked_source("windows/HistoryHost.cs"))])
        # Sign before compiling its exact final digest into the launcher.
        sign(history_host)
        files = {f.relative_to(payload).as_posix(): sha256(f) for f in sorted(payload.rglob("*")) if f.is_file()}
        integrity = work / "PayloadIntegrity.g.cs"
        entries = ",\n".join("            {" + json.dumps(name) + ", " + json.dumps(digest) + "}" for name, digest in files.items())
        integrity.write_text("internal static class PayloadIntegrity { internal static readonly System.Collections.Generic.Dictionary<string,string> Files = new System.Collections.Generic.Dictionary<string,string> {\n" + entries + "\n}; }\n", encoding="utf-8")
        metadata = work / "AssemblyInfo.g.cs"
        metadata.write_text('using System.Reflection;\n[assembly: AssemblyTitle("Energie Agent Austria")]\n[assembly: AssemblyProduct("Energie Agent Austria")]\n[assembly: AssemblyCompany("Energie Agent Austria contributors")]\n[assembly: AssemblyCopyright("Copyright 2026 Energie Agent Austria contributors. MIT License.")]\n[assembly: AssemblyVersion("' + version + '.0")]\n[assembly: AssemblyFileVersion("' + version + '.0")]\n', encoding="utf-8")
        managed = payload / "EnergieAgentAustria.Launcher.exe"
        command([str(csc), "/nologo", "/target:winexe", "/platform:x64", "/optimize+", "/checked+", "/highentropyva+", "/utf8output", "/r:System.Windows.Forms.dll", "/out:" + str(managed), "/win32manifest:" + str(checked_source("windows/launcher.manifest")), "/win32icon:" + str(payload / "app.ico"), str(checked_source("windows/Launcher.cs")), str(integrity), str(metadata)])
        sign(managed)
        files[managed.name] = sha256(managed)
        exe = payload / "EnergieAgentAustria.exe"
        compile_native_launcher(work, exe, sha256(managed), payload / "app.ico", version)
        sign(exe)
        command([str(exe), "--self-test"])
        candidate = work / "installer.msi"
        msi_command = [powershell, "-NoProfile", "-NonInteractive", "-File", str(checked_source("windows/build-msi.ps1")), "-PayloadDirectory", str(payload), "-OutputPath", str(candidate), "-Version", version]
        if args.sign_thumbprint:
            msi_command.append("-PublisherSigned")
        command(msi_command)
        sign(candidate)
        # A requested signature must succeed before a deliverable path is created.
        candidate.replace(final)
        digest = sha256(final)
        final.with_suffix(".msi.sha256").write_text(digest + "  " + final.name + "\n", encoding="ascii")
        inventory = {
            "product": "Energie Agent Austria", "version": version, "platform": "Windows 11 x64", "test_build": True,
            "installer_sha256": digest, "publisher_signed": bool(args.sign_thumbprint),
            "node_version": NODE_VERSION, "node_archive_url": NODE_URL, "node_archive_sha256": NODE_SHA256,
            "node_authenticode": "Valid / OpenJS Foundation", "licenses": ["LICENSE", "THIRD-PARTY-NOTICES.txt", "windows/NATIVE-NOTICES.txt", "windows/licenses/MSVC-STL-LICENSE.txt"],
            "files": {**files, "EnergieAgentAustria.exe": sha256(exe)},
        }
        (output / "build-inventory.json").write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Created: " + str(final))
        print("SHA-256: " + digest)
        print("Publisher signed: " + str(bool(args.sign_thumbprint)))
        print("Payload: " + str(payload))
        return 0
    except (OSError, ValueError, zipfile.BadZipFile) as error:
        print("Windows installer not created: " + str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
