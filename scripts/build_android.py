"""Build a local Android test APK using an already installed JDK and Android SDK.

No downloads, SDK license acceptance, device installation or release publishing.
The test signing key stays under ignored private/ and is never part of a source ZIP.
"""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
SHARED_ASSETS = (
    "day.css", "local-home.svg", "icon.svg", "icons/icon-192.png",
    "modules/day-analysis.js", "modules/agent-port.js", "modules/source-registry.js", "modules/operator-directory.js", "modules/meter-catalog.js",
    "modules/local-store.js", "modules/local-service.js", "modules/local-view.js",
)
NATIVE_ASSETS = ("day.html", "android-platform.js", "android-boot.js")
SDK_LEVEL = 36
MIN_SDK = 26
BUILD_TOOLS = "36.0.0"


def checked_file(base: Path, relative: str) -> Path:
    file = base / relative
    if not file.resolve().is_relative_to(base.resolve()) or file.is_symlink() or not file.is_file():
        raise ValueError("Build-Datei fehlt oder verlässt den Quellordner: " + relative)
    return file


def prepare_assets(destination: Path, version: str) -> None:
    for relative in SHARED_ASSETS:
        source = checked_file(ROOT / "dist", relative)
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    for relative in NATIVE_ASSETS:
        source = checked_file(ROOT / "android" / "web", relative)
        target = destination / relative
        data = source.read_text(encoding="utf-8").replace("@@VERSION@@", version)
        target.write_text(data, encoding="utf-8", newline="\n")


def tools_at(sdk: Path, jdk: Path) -> dict[str, Path]:
    exe = ".exe" if os.name == "nt" else ""
    build = sdk / "build-tools" / BUILD_TOOLS
    result = {name: jdk / "bin" / (name + exe) for name in ("java", "javac", "keytool")}
    result.update({name: build / (name + exe) for name in ("aapt2", "zipalign")})
    result.update({"android": sdk / "platforms" / f"android-{SDK_LEVEL}" / "android.jar",
                   "d8": build / "lib" / "d8.jar", "signer": build / "lib" / "apksigner.jar"})
    for name, file in result.items():
        if not file.is_file():
            raise ValueError(f"Werkzeug fehlt ({name}): {file}")
    return result


def command(args: list[object], env: dict[str, str]) -> str:
    result = subprocess.run([str(value) for value in args], cwd=ROOT, env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode:
        # Arguments contain no private passwords; tool output is restricted to this build.
        raise RuntimeError(result.stdout + result.stderr)
    if result.stderr.strip():
        print(result.stderr.strip(), file=sys.stderr)
    return result.stdout


def build(sdk: Path, jdk: Path, output: Path) -> Path:
    tool = tools_at(sdk.resolve(), jdk.resolve())
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("Eine numerische Projektversion ist erforderlich")
    major, minor, patch = map(int, version.split("."))
    code = major * 1000000 + minor * 1000 + patch
    if not 0 < code < 2100000000 or minor >= 1000 or patch >= 1000:
        raise ValueError("Version kann nicht als Android-Versionscode verwendet werden")
    output = output.resolve()
    if output.is_relative_to(ROOT) and (output == ROOT or output.relative_to(ROOT).parts[0] != "artifacts"):
        raise ValueError("Innerhalb des Projekts nur artifacts als Ausgabeordner verwenden")
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"Energie-Agent-Austria-Android-{version}-test.apk"
    if target.exists():
        raise ValueError("Test-APK besteht bereits; einen neuen Ausgabeordner verwenden")
    artifacts = ROOT / "artifacts"
    artifacts.mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="android-build-", dir=artifacts)).resolve()
    if not work.is_relative_to(artifacts.resolve()):
        raise ValueError("Build-Verzeichnis liegt außerhalb von artifacts")
    # Keep compiler intermediates for local diagnosis; no recursive delete is performed.
    assets = work / "assets" / "www"
    assets.mkdir(parents=True)
    prepare_assets(assets, version)
    classes, generated, dex = (work / name for name in ("classes", "generated", "dex"))
    for directory in (classes, generated, dex):
        directory.mkdir()
    env = dict(os.environ)
    # Public test-key password, intentionally unsuitable for production signing.
    env["LM_ANDROID_TEST_PASSWORD"] = "android"
    resources = work / "resources.zip"
    command([tool["aapt2"], "compile", "--dir", ROOT / "android" / "res", "-o", resources], env)
    linked = work / "linked.apk"
    command([tool["aapt2"], "link", "-o", linked, "-I", tool["android"], "--manifest", ROOT / "android" / "AndroidManifest.xml",
             "--java", generated, "--custom-package", "at.energieagent.austria", "--min-sdk-version", MIN_SDK,
             "--target-sdk-version", SDK_LEVEL, "--version-code", code, "--version-name", version + "-test",
             "-A", work / "assets", resources], env)
    sources = sorted((ROOT / "android" / "src").rglob("*.java")) + sorted(generated.rglob("*.java"))
    if not sources:
        raise ValueError("Keine Android-Java-Quelldateien vorhanden")
    command([tool["javac"], "-encoding", "UTF-8", "--release", "8", "-classpath", tool["android"], "-d", classes, *sources], env)
    bytecode = work / "classes.jar"
    with zipfile.ZipFile(bytecode, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(classes.rglob("*.class")):
            archive.write(file, file.relative_to(classes).as_posix())
    command([tool["java"], "-cp", tool["d8"], "com.android.tools.r8.D8", "--release", "--min-api", MIN_SDK, "--lib", tool["android"], "--output", dex, bytecode], env)
    unsigned = work / "unsigned.apk"
    # Rebuild headers consistently when adding DEX. Appending with zipfile alone can
    # normalize AAPT's central UTF-8 flags while retaining different local headers.
    # Preserve each resource's compression mode (resources.arsc must stay stored).
    with zipfile.ZipFile(linked) as resources_archive, zipfile.ZipFile(unsigned, "w") as archive:
        for info in resources_archive.infolist():
            archive.writestr(info, resources_archive.read(info.filename))
        for file in sorted(dex.glob("*.dex")):
            archive.write(file, file.name)
    aligned = work / "aligned.apk"
    command([tool["zipalign"], "-f", "-p", "4", unsigned, aligned], env)
    private = ROOT / "private"
    private.mkdir(exist_ok=True)
    key = private / "android-test-signing.p12"
    if key.is_symlink() or not key.resolve().is_relative_to(private.resolve()):
        raise ValueError("Unzulässiger Test-Schlüsselpfad")
    if not key.exists():
        command([tool["keytool"], "-genkeypair", "-keystore", key, "-storetype", "PKCS12", "-storepass:env", "LM_ANDROID_TEST_PASSWORD",
                 "-alias", "local-test", "-keyalg", "RSA", "-keysize", "3072", "-validity", "3650", "-dname", "CN=Energie Agent Austria Local Test", "-noprompt"], env)
    signed = work / "signed.apk"
    signer = [tool["java"], "-jar", tool["signer"]]
    command([*signer, "sign", "--ks", key, "--ks-pass", "env:LM_ANDROID_TEST_PASSWORD", "--ks-key-alias", "local-test",
             "--v4-signing-enabled", "false", "--out", signed, aligned], env)
    verification = command([*signer, "verify", "--verbose", "--print-certs", signed], env)
    command([tool["zipalign"], "-c", "-p", "4", signed], env)
    with zipfile.ZipFile(signed) as archive:
        expected = {"assets/www/" + name for name in (*SHARED_ASSETS, *NATIVE_ASSETS)}
        packaged = {name for name in archive.namelist() if name.startswith("assets/")}
        if packaged != expected or "classes.dex" not in archive.namelist() or archive.testzip() is not None:
            raise ValueError("APK enthält nicht die geprüften App-Dateien")
    data = signed.read_bytes()
    with target.open("xb") as stream:
        stream.write(data)
    digest = hashlib.sha256(data).hexdigest()
    target.with_suffix(".apk.sha256").write_text(digest + "  " + target.name + "\n", encoding="ascii")
    print(verification.strip())
    print(f"Test-APK: {target}\nSHA-256: {digest}\nBuild-Verzeichnis: {work}")
    print("Nur lokaler Testschlüssel. Keine Installation oder Geräteprüfung wurde vorgenommen.")
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--jdk", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "artifacts")
    args = parser.parse_args()
    try:
        build(args.sdk, args.jdk, args.output_dir)
    except (OSError, ValueError, RuntimeError) as error:
        print("Android-Build fehlgeschlagen: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
