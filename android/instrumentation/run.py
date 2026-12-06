"""Compile native smoke instrumentation without keys, signing or device access by default.

Explicit --build-signed or --run-disposable-emulator uses the existing local test key.
Never builds or changes the target APK or contacts a remote service. Only the separate
--include-main-activity opt-in starts the real Activity, without UI clicks or SAF actions.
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


def compile_sources(sdk: Path, jdk: Path, output_directory: Path | None = None) -> Path:
    android = sdk / "platforms" / "android-36" / "android.jar"
    javac = jdk / "bin" / "javac.exe"
    for path in (android, javac):
        if not path.is_file() or path.is_symlink():
            raise ValueError("Missing local compile input: " + str(path))
    artifacts = output_directory or ROOT / "artifacts"
    artifacts.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="android-native-smoke-", dir=artifacts))
    classes = work / "classes"
    classes.mkdir()
    sources = sorted((HERE / "src").rglob("*.java"))
    if not sources:
        raise ValueError("No instrumentation sources")
    output = command([javac, "-J-Duser.language=en", "-J-Duser.country=US", "-encoding", "UTF-8", "--release", "8", "-classpath", android, "-d", classes, *sources], dict(os.environ))
    (work / "compile.log").write_text(output, encoding="utf-8", newline="\n")
    print(output, end="")
    print("Compiled instrumentation classes (no signing, key access or Android run): " + str(classes))
    return work


def build(sdk: Path, jdk: Path, output_directory: Path | None = None) -> Path:
    work = compile_sources(sdk, jdk, output_directory)
    tools = sdk / "build-tools" / "36.0.0"
    android = sdk / "platforms" / "android-36" / "android.jar"
    java, javac = jdk / "bin" / "java.exe", jdk / "bin" / "javac.exe"
    key = ROOT / "private" / "android-test-signing.p12"
    for path in (android, java, javac, key, tools / "aapt2.exe", tools / "zipalign.exe",
                 tools / "lib" / "d8.jar", tools / "lib" / "apksigner.jar"):
        if not path.is_file() or path.is_symlink():
            raise ValueError("Missing local build input: " + str(path))
    classes, dex = work / "classes", work / "dex"
    dex.mkdir()
    env = dict(os.environ)
    env["LM_ANDROID_TEST_PASSWORD"] = "android"  # Existing, deliberately non-production local key.
    linked = work / "linked.apk"
    command([tools / "aapt2.exe", "link", "-o", linked, "-I", android, "--manifest", HERE / "AndroidManifest.xml",
             "--min-sdk-version", "26", "--target-sdk-version", "36", "--version-code", "1", "--version-name", "native-smoke"], env)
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


def run(apk: Path, adb: Path, serial: str, port: int, expected_version: str, include_main_activity: bool = False) -> None:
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
    # `pm path` exits 1 for an absent package on API 36; an empty filtered list is a valid zero-exit query.
    if command([*base, "shell", "pm", "list", "packages", "--user", "0", TEST_PACKAGE], env).strip():
        raise ValueError("Refusing to replace a pre-existing instrumentation package")
    installed = False
    try:
        print(command([*base, "install", "-t", apk], env).strip())
        installed = True
        extra = ["-e", "includeMainActivity", "yes"] if include_main_activity else []
        output = command([*base, "shell", "am", "instrument", "-w", "-r", "-e", "confirmDisposable", "yes",
                          "-e", "expectedVersion", expected_version,
                          *extra,
                          TEST_PACKAGE + "/at.energieagent.austria.smoke.NativeSmokeInstrumentation"], env, timeout=180)
        report = apk.parent / "result.txt"
        report.write_text(output, encoding="utf-8", newline="\n")
        print(output)
        print("Saved report: " + str(report))
        expected_count = 35 if include_main_activity else 30
        if ("INSTRUMENTATION_RESULT: nativeSmokeResult=PASS" not in output
                or not re.search(rf"^INSTRUMENTATION_RESULT: passed={expected_count}\s*$", output, re.MULTILINE)
                or "V2 CLEANUP verified" not in output or "EXAMPLE ACCESS CLEANUP verified" not in output or "\nCLEANUP verified" not in output
                or include_main_activity and "MAIN ACTIVITY CLEANUP verified" not in output):
            raise RuntimeError("Native smoke test did not pass with verified cleanup")
    finally:
        if installed:
            print("Remove instrumentation only: " + command([*base, "uninstall", TEST_PACKAGE], env).strip())


def main() -> int:
    # Windows consoles can use a legacy codepage even while child tools emit UTF-8.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
        sys.stderr.reconfigure(errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--jdk", type=Path, required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--build-signed", action="store_true", help="Explicitly access local test key and sign an instrumentation APK")
    mode.add_argument("--run-disposable-emulator", action="store_true")
    parser.add_argument("--output-directory", type=Path, help="Parent for a fresh compile/build directory (default: artifacts)")
    parser.add_argument("--adb", type=Path)
    parser.add_argument("--serial")
    parser.add_argument("--adb-port", type=int, default=5037)
    parser.add_argument("--expected-version", help="Exact installed target version, e.g. 0.17.15-test; required to run")
    parser.add_argument("--include-main-activity", action="store_true", help="Additional real Activity/document/adapter test; requires explicit emulator run")
    args = parser.parse_args()
    try:
        if args.include_main_activity and not args.run_disposable_emulator:
            raise ValueError("--include-main-activity requires --run-disposable-emulator")
        if args.run_disposable_emulator:
            if (args.adb is None or args.serial is None or not re.fullmatch(r"emulator-\d{4,5}", args.serial)
                    or not 1 <= args.adb_port <= 65535 or not args.adb.is_file()
                    or not re.fullmatch(r"\d+\.\d+\.\d+-test", args.expected_version or "")):
                raise ValueError("Explicit --adb, emulator --serial, valid --adb-port and --expected-version are required")
            apk = build(args.sdk, args.jdk, args.output_directory)
            run(apk, args.adb, args.serial, args.adb_port, args.expected_version, args.include_main_activity)
        elif args.build_signed:
            build(args.sdk, args.jdk, args.output_directory)
        else:
            compile_sources(args.sdk, args.jdk, args.output_directory)
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        print("Native smoke test failed: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
