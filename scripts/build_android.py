"""Build an Android demo APK using an already installed JDK and Android SDK.

No downloads, SDK license acceptance, device installation or release publishing.
The test signing key stays under ignored private/ and is never part of a source ZIP.
"""
from __future__ import annotations

import argparse
import getpass
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import warnings
import zipfile

from release_identity import android_version_code, bind_package, require_android_signer, require_new_version

ROOT = Path(__file__).resolve().parents[1]
SHARED_ASSETS = (
    "day.css", "local-home.svg", "hausgarten.png", "icon.svg", "icons/icon-192.png",
    "modules/day-analysis.js", "modules/flow-demo.js", "modules/agent-port.js", "modules/source-registry.js", "modules/daily-read.js", "modules/wienernetze-demo.js", "modules/operator-directory.js", "modules/meter-catalog.js",
    "modules/comfort-analysis.js", "modules/net-tariff.js", "modules/connection-readiness.js", "modules/example-scenarios.js",
    "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
    "modules/invoice-parser.js", "modules/invoice-ocr.js", "modules/invoice-view.js", "vendor/invoice-ocr/CORE-LICENSE.txt", "vendor/invoice-ocr/TESSERACT-LICENSE.txt", "vendor/invoice-ocr/deu.traineddata", "vendor/invoice-ocr/manifest.json", "vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm", "modules/invoice-worker.js",
    "modules/local-store.js", "modules/local-service.js", "modules/consent-flow.js", "modules/local-view.js", "modules/meter-documents-view.js",
)
NATIVE_ASSETS = ("day.html", "android-boot.js", "invoice-platform.js", "backup-platform.js", "household-platform.js", "meter-documents-platform.js", "wienernetze-platform.js", "example-platform.js", "history-backup-platform.js")
SDK_LEVEL = 36
MIN_SDK = 26
BUILD_TOOLS = "36.0.0"
RELEASE_PACKAGE = "at.energieagent.austria"
TEST_PACKAGE = RELEASE_PACKAGE + ".test"
RELEASE_PASSWORD_ENV = "EAA_ANDROID_STORE_PASSWORD"
AUDITED_TEST_SIGNER = "44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8"
ZXING_DIRECTORY = "android/vendor/zxing-core"
ZXING_FILES = {
    "core-3.5.4.jar": "71de5d89341b5fcf5dd89da7f44e84d825d0e084cdf3ec77c9abe26b0f0ceb13",
    "core-3.5.4.pom": "502c7368ae869f15428c020a2432eec9dde7436454f3edd1816e0d4b3d0609bf",
    "LICENSE.txt": "3f62881f0566227a24b12e5a754cc79f39aaa94883038e95c94812e1f50af42f",
    "NOTICE.txt": "4db4b60aace29ec6c5c4f13ca9cac1930d3c0c54bcc67dceead0c10771120e66",
}


def checked_file(base: Path, relative: str) -> Path:
    file = base / relative
    if not file.resolve().is_relative_to(base.resolve()) or file.is_symlink() or not file.is_file():
        raise ValueError("Build-Datei fehlt oder verlässt den Quellordner: " + relative)
    return file


def verify_zxing_dependency(root: Path = ROOT) -> Path:
    """Use the pinned offline decoder and preserve its original licence bytes."""
    for name, digest in ZXING_FILES.items():
        file = checked_file(root, ZXING_DIRECTORY + "/" + name)
        if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise ValueError("Gebündelte ZXing-Datei weicht von der geprüften Version ab: " + name)
    return root / ZXING_DIRECTORY / "core-3.5.4.jar"


def prepare_assets(destination: Path, version: str) -> None:
    for relative in SHARED_ASSETS:
        source = checked_file(ROOT / "dist", relative)
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        # Match the public source archive's first-party text normalization.
        # Pinned vendor bytes and binary assets must remain untouched.
        if not relative.startswith("vendor/") and source.suffix.lower() in {".js", ".css", ".svg"}:
            target.write_bytes(source.read_bytes().replace(b"\r\n", b"\n"))
        else:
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
    if env.get(RELEASE_PASSWORD_ENV):
        # A signing-tool diagnostic must never echo the supplied secret.
        if result.returncode:
            raise RuntimeError("Die Android-Release-Signierung ist fehlgeschlagen. Keystore, Alias und Passwort prüfen.")
        return ""
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    if result.stderr.strip():
        print(result.stderr.strip(), file=sys.stderr)
    return result.stdout


def release_signer(keystore: Path | None, alias: str | None, fingerprint: str | None) -> tuple[Path, str, str]:
    if not keystore or not alias or not fingerprint:
        raise ValueError("Für --release sind --keystore, --key-alias und --cert-sha256 erforderlich")
    key = keystore.resolve(strict=True)
    if not key.is_file() or key.is_relative_to(ROOT) or alias.casefold() == "local-test":
        raise ValueError("Ein separater Release-Keystore außerhalb des Projekts und ein Release-Alias sind erforderlich")
    digest = fingerprint.strip().replace(":", "").lower()
    if not re.fullmatch(r"[a-f0-9]{64}", digest) or digest == AUDITED_TEST_SIGNER:
        raise ValueError("Den SHA-256-Fingerabdruck des freigegebenen Release-Zertifikats angeben")
    return key, alias, digest


def release_password() -> str:
    if os.environ.get(RELEASE_PASSWORD_ENV):
        return os.environ[RELEASE_PASSWORD_ENV]
    if not sys.stdin.isatty():
        raise ValueError("Passwort über die geschützte Build-Umgebung oder ein interaktives Terminal bereitstellen")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            password = getpass.getpass("Release-Keystore-Passwort: ")
        except (getpass.GetPassWarning, EOFError):
            raise ValueError("Verdeckte Passworteingabe nicht verfügbar") from None
    if not password:
        raise ValueError("Das Release-Keystore-Passwort fehlt")
    return password


def verify_identity(badging: str, package: str, version_name: str, code: int) -> None:
    package_info = re.search(r"^package: ([^\r\n]+)", badging, re.M)
    values = dict(re.findall(r"([a-zA-Z]+)='([^']*)'", package_info[1])) if package_info else {}
    if (values.get("name"), values.get("versionName"), values.get("versionCode")) != (package, version_name, str(code)):
        raise ValueError("App-ID, Versionsname oder Versionscode im fertigen APK weichen vom Buildauftrag ab")


def verify_release_certificate(report: str, expected_digest: str) -> None:
    signers = re.findall(r"^Signer #[0-9]+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$", report, re.M)
    if [value.lower() for value in signers] != [expected_digest]:
        raise ValueError("APK-Signatur entspricht nicht genau dem erwarteten Release-Zertifikat")
    if not re.search(r"^Verified using v2 scheme [^\n]+: true\s*$", report, re.M):
        raise ValueError("Die erforderliche APK-v2-Signatur konnte nicht bestätigt werden")
    if re.search(r"^Signer #[0-9]+ certificate DN: .*CN=Energie Agent Austria Local Test(?:$|[, ])", report, re.M | re.I):
        raise ValueError("Ein lokales Testzertifikat kann keine Release-Freigabe erhalten")


def build(sdk: Path, jdk: Path, output: Path, *, release: bool = False, keystore: Path | None = None,
          key_alias: str | None = None, cert_sha256: str | None = None, pilot: bool = False) -> Path:
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    code = android_version_code(version)
    if pilot and release:
        raise ValueError("Der private vorbereitete Pilot ist keine öffentliche Release-Ausgabe.")
    family = "android-pilot" if pilot else "android" if release else "android-test"
    require_new_version(version, platform=family)
    if release:
        key, alias, expected_digest = release_signer(keystore, key_alias, cert_sha256)
        require_android_signer(expected_digest)
    elif any(value is not None for value in (keystore, key_alias, cert_sha256)):
        raise ValueError("Release-Signieroptionen sind ausschließlich mit --release gültig")
    tool = tools_at(sdk.resolve(), jdk.resolve())
    zxing = verify_zxing_dependency()
    version_name = version + "-pilot-preparation" if pilot else version if release else version + "-test"
    package = RELEASE_PACKAGE + ".pilot" if pilot else RELEASE_PACKAGE if release else TEST_PACKAGE
    manifest = ROOT / "android" / "pilot" / "AndroidManifest.xml" if pilot else ROOT / "android" / "AndroidManifest.xml"
    output = output.resolve()
    if output.is_relative_to(ROOT) and (output == ROOT or output.relative_to(ROOT).parts[0] != "artifacts"):
        raise ValueError("Innerhalb des Projekts nur artifacts als Ausgabeordner verwenden")
    output.mkdir(parents=True, exist_ok=True)
    target = output / f"Energie-Agent-Austria-Android-{version_name}.apk"
    checksum = target.with_suffix(".apk.sha256")
    if target.exists() or checksum.exists():
        raise ValueError("APK oder Prüfsumme besteht bereits")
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
    env = {name: value for name, value in os.environ.items() if name.upper() != RELEASE_PASSWORD_ENV}
    resources = work / "resources.zip"
    command([tool["aapt2"], "compile", "--dir", ROOT / "android" / "res", "-o", resources], env)
    linked = work / "linked.apk"
    command([tool["aapt2"], "link", "-o", linked, "-I", tool["android"], "--manifest", manifest,
             "--java", generated, "--custom-package", "at.energieagent.austria", "--min-sdk-version", MIN_SDK,
             "--target-sdk-version", SDK_LEVEL, "--version-code", code, "--version-name", version_name,
             *(["--rename-manifest-package", package] if release or pilot else []),
             "-A", work / "assets", resources], env)
    sources = sorted((ROOT / "android" / "src").rglob("*.java")) + sorted(generated.rglob("*.java"))
    if not sources:
        raise ValueError("Keine Android-Java-Quelldateien vorhanden")
    classpath = os.pathsep.join((str(tool["android"]), str(zxing)))
    command([tool["javac"], "-encoding", "UTF-8", "--release", "8", "-classpath", classpath, "-d", classes, *sources], env)
    bytecode = work / "classes.jar"
    with zipfile.ZipFile(bytecode, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(classes.rglob("*.class")):
            archive.write(file, file.relative_to(classes).as_posix())
    command([tool["java"], "-cp", tool["d8"], "com.android.tools.r8.D8", "--release", "--min-api", MIN_SDK, "--lib", tool["android"], "--output", dex, bytecode, zxing], env)
    unsigned = work / "unsigned.apk"
    # Rebuild headers consistently when adding DEX. Appending with zipfile alone can
    # normalize AAPT's central UTF-8 flags while retaining different local headers.
    # Preserve each resource's compression mode (resources.arsc must stay stored).
    with zipfile.ZipFile(linked) as resources_archive, zipfile.ZipFile(unsigned, "w") as archive:
        for info in resources_archive.infolist():
            archive.writestr(info, resources_archive.read(info.filename))
        for file in sorted(dex.glob("*.dex")):
            archive.write(file, file.name)
        for name in ("LICENSE.txt", "NOTICE.txt"):
            archive.write(ROOT / ZXING_DIRECTORY / name, "META-INF/ZXING-" + name)
    aligned = work / "aligned.apk"
    command([tool["zipalign"], "-f", "-p", "4", unsigned, aligned], env)
    if release:
        password_name = RELEASE_PASSWORD_ENV
        password = release_password()
    else:
        password_name, password, alias = "LM_ANDROID_TEST_PASSWORD", "android", "local-test"
        private = ROOT / "private"
        if private.resolve() != private:
            raise ValueError("Der lokale Testschlüsselordner muss unmittelbar im Projekt liegen")
        private.mkdir(exist_ok=True)
        key = private / "android-test-signing.p12"
        if key.is_symlink() or not key.resolve().is_relative_to(private.resolve()):
            raise ValueError("Unzulässiger Test-Schlüsselpfad")
        if not key.exists():
            command([tool["keytool"], "-genkeypair", "-keystore", key, "-storetype", "PKCS12", "-storepass:env", password_name,
                     "-alias", alias, "-keyalg", "RSA", "-keysize", "3072", "-validity", "3650", "-dname", "CN=Energie Agent Austria Local Test", "-noprompt"], {**env, password_name: password})
    signer = [tool["java"], "-jar", tool["signer"]]
    with tempfile.TemporaryDirectory(prefix="sign-", dir=work) as signing_dir:
        signed = Path(signing_dir) / "signed.apk"
        command([*signer, "sign", "--ks", key, "--ks-pass", "env:" + password_name, "--key-pass", "env:" + password_name,
                 "--ks-key-alias", alias, "--v4-signing-enabled", "false", "--out", signed, aligned], {**env, password_name: password})
        verification = command([*signer, "verify", "--verbose", "--print-certs", signed], env)
        if release:
            verify_release_certificate(verification, expected_digest)
        verify_identity(command([tool["aapt2"], "dump", "badging", signed], env), package, version_name, code)
        command([tool["zipalign"], "-c", "-p", "4", signed], env)
        with zipfile.ZipFile(signed) as archive:
            expected = {"assets/www/" + name for name in (*SHARED_ASSETS, *NATIVE_ASSETS)}
            packaged = {name for name in archive.namelist() if name.startswith("assets/")}
            if packaged != expected or "classes.dex" not in archive.namelist() or archive.testzip() is not None:
                raise ValueError("APK enthält nicht die geprüften App-Dateien")
        data = signed.read_bytes()
        # Keep the original recoverable if exporting fails after registration.
        verified_copy = work / "verified-release.apk" if release else work / "verified-test.apk"
        signed.replace(verified_copy)
        try:
            bind_package(version, family, verified_copy)
        except Exception:
            # A registry write can have completed even if releasing the lock failed.
            print(f"Geprüfter Kandidat erhalten: {verified_copy}. Vor Nutzung mit dem Versionsregister abgleichen.",
                  file=sys.stderr)
            raise
    digest = hashlib.sha256(data).hexdigest()
    created = []
    try:
        with target.open("xb") as stream:
            created.append(target)
            stream.write(data)
        with checksum.open("x", encoding="ascii") as sidecar:
            created.append(checksum)
            sidecar.write(digest + "  " + target.name + "\n")
    except BaseException:
        for incomplete in created:
            incomplete.unlink(missing_ok=True)
        print(f"Registriertes Original für die Wiederherstellung: {verified_copy}", file=sys.stderr)
        raise
    print(verification.strip())
    print(f"APK: {target}\nApp-ID: {package}\nVersion: {version_name} ({code})\nSHA-256: {digest}")
    return target


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--jdk", type=Path, required=True)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "artifacts")
    parser.add_argument("--release", action="store_true", help="Separate Release-App-ID und vorgegebenes Signierzertifikat verwenden")
    parser.add_argument("--pilot", action="store_true", help="Getrennte private Pilot-Vorbereitung ohne Netzwerkfreigabe bauen")
    parser.add_argument("--keystore", type=Path, help="Externer PKCS12-Release-Keystore")
    parser.add_argument("--key-alias", help="Alias des Release-Schlüssels")
    parser.add_argument("--cert-sha256", help="Vertrauenswürdig bestätigter SHA-256-Fingerabdruck des Release-Zertifikats")
    args = parser.parse_args()
    try:
        build(args.sdk, args.jdk, args.output_dir, release=args.release, keystore=args.keystore,
              key_alias=args.key_alias, cert_sha256=args.cert_sha256, pilot=args.pilot)
    except (OSError, ValueError, RuntimeError) as error:
        print("Android-Build fehlgeschlagen: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
