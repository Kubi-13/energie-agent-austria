"""Build native smoke instrumentation; optionally run ONLY on an explicitly disposable emulator.

Uses installed SDK/JDK and the existing local test signing key. Never builds or changes
the target APK, starts an Activity, uses UI automation, or contacts a remote service.
"""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
TEST_PACKAGE = "at.energieagent.austria.test.instrumentation"
TARGET_PACKAGE = "at.energieagent.austria.test"


def command(args: list[object], env: dict[str, str], timeout: int = 60) -> str:
    result = subprocess.run([str(value) for value in args], cwd=ROOT, env=env, capture_output=True,
                            text=True, encoding="utf-8", errors="replace", timeout=timeout)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    return result.stdout + result.stderr


def build(sdk: Path, jdk: Path) -> Path:
    tools = sdk / "build-tools" / "36.0.0"
    android = sdk / "platforms" / "android-36" / "android.jar"
    java, javac = jdk / "bin" / "java.exe", jdk / "bin" / "javac.exe"
    key = ROOT / "private" / "android-test-signing.p12"
    for path in (android, java, javac, key, tools / "aapt2.exe", tools / "zipalign.exe",
                 tools / "lib" / "d8.jar", tools / "lib" / "apksigner.jar"):
        if not path.is_file() or path.is_symlink():
            raise ValueError("Missing local build input: " + str(path))
    artifacts = ROOT / "artifacts"
    artifacts.mkdir(exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="android-native-smoke-", dir=artifacts))
    classes, dex = work / "classes", work / "dex"
    classes.mkdir()
    dex.mkdir()
    env = dict(os.environ)
    env["LM_ANDROID_TEST_PASSWORD"] = "android"  # Existing, deliberately non-production local key.
    linked = work / "linked.apk"
    command([tools / "aapt2.exe", "link", "-o", linked, "-I", android, "--manifest", HERE / "AndroidManifest.xml",
             "--min-sdk-version", "26", "--target-sdk-version", "36", "--version-code", "1", "--version-name", "native-smoke"], env)
    sources = sorted((HERE / "src").rglob("*.java"))
    if not sources:
        raise ValueError("No instrumentation sources")
    command([javac, "-encoding", "UTF-8", "--release", "8", "-classpath", android, "-d", classes, *sources], env)
    bytecode = work / "classes.jar"
    with zipfile.ZipFile(bytecode, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in sorted(classes.rglob("*.class")):
            archive.write(file, file.relative_to(classes).as_posix())
    command([java, "-cp", tools / "lib" / "d8.jar", "com.android.tools.r8.D8", "--release", "--min-api", "26",
             "--lib", android, "--output", dex, bytecode], env)
    unsigned = work / "unsigned.apk"
    with zipfile.ZipFile(linked) as source, zipfile.ZipFile(unsigned, "w") as archive:
        for item in source.infolist():
            archive.writestr(item, source.read(item.filename))
        for file in sorted(dex.glob("*.dex")):
            archive.write(file, file.name)
    aligned, signed = work / "aligned.apk", work / "native-smoke-test.apk"
    command([tools / "zipalign.exe", "-f", "-p", "4", unsigned, aligned], env)
    signer = [java, "-jar", tools / "lib" / "apksigner.jar"]
    command([*signer, "sign", "--ks", key, "--ks-pass", "env:LM_ANDROID_TEST_PASSWORD", "--ks-key-alias", "local-test",
             "--v4-signing-enabled", "false", "--out", signed, aligned], env)
    command([*signer, "verify", "--verbose", signed], env)
    command([tools / "zipalign.exe", "-c", "-p", "4", signed], env)
    print("Instrumentation APK: " + str(signed))
    print("SHA-256: " + hashlib.sha256(signed.read_bytes()).hexdigest())
    return signed


def run(apk: Path, adb: Path, serial: str, port: int) -> None:
    if not re.fullmatch(r"emulator-\d{4,5}", serial) or not 1 <= port <= 65535 or not adb.is_file():
        raise ValueError("An explicit emulator serial, local ADB binary and valid ADB port are required")
    env = dict(os.environ)
    base = [adb, "-P", str(port), "-s", serial]
    if command([*base, "get-state"], env).strip() != "device":
        raise ValueError("Emulator is not ready")
    if command([*base, "shell", "getprop", "ro.kernel.qemu"], env).strip() != "1":
        raise ValueError("Refusing a non-emulator target")
    if not command([*base, "shell", "pm", "path", TARGET_PACKAGE], env).strip().startswith("package:"):
        raise ValueError("The target test app must already be installed")
    installed = False
    try:
        print(command([*base, "install", "-r", "-t", apk], env).strip())
        installed = True
        output = command([*base, "shell", "am", "instrument", "-w", "-r", "-e", "confirmDisposable", "yes",
                          TEST_PACKAGE + "/at.energieagent.austria.smoke.NativeSmokeInstrumentation"], env)
        report = apk.parent / "result.txt"
        report.write_text(output, encoding="utf-8", newline="\n")
        print(output)
        print("Saved report: " + str(report))
        if "INSTRUMENTATION_RESULT: nativeSmokeResult=PASS" not in output or "CLEANUP verified" not in output:
            raise RuntimeError("Native smoke test did not pass with verified cleanup")
    finally:
        if installed:
            print("Remove instrumentation only: " + command([*base, "uninstall", TEST_PACKAGE], env).strip())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--jdk", type=Path, required=True)
    parser.add_argument("--run-disposable-emulator", action="store_true")
    parser.add_argument("--adb", type=Path)
    parser.add_argument("--serial")
    parser.add_argument("--adb-port", type=int, default=5037)
    args = parser.parse_args()
    try:
        apk = build(args.sdk, args.jdk)
        if args.run_disposable_emulator:
            if args.adb is None or args.serial is None:
                raise ValueError("--adb and --serial are required for an emulator run")
            run(apk, args.adb, args.serial, args.adb_port)
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        print("Native smoke test failed: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
