"""Compile by default; optional build or explicitly authorized disposable-emulator run.

No target install/uninstall, app-data clear, force-stop, reboot, ADB-server startup,
physical-device run, cloud access or dependency download is performed here.
Read README.md before invoking --run-disposable-emulator.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
TARGET = "at.energieagent.austria.pilot"
AUDIT = TARGET + ".audit"
COMPONENT = AUDIT + "/at.energieagent.austria.pilotaudit.PilotStorageInstrumentation"
SIGNER = "44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8"
SEED_KEYS = {"targetSha256", "auditSha256", "version", "versionCode", "token", "pid", "loginSha256", "historySha256", "markerSha256"}
PHASES = ("tests", "seed", "check", "cleanup", "api-archive-roundtrip", "ui-empty")
VERSION_NAME = r"\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?"


def sha256(file: Path) -> str:
    value = hashlib.sha256()
    with file.open("rb") as stream:
        for data in iter(lambda: stream.read(1024 * 1024), b""):
            value.update(data)
    return value.hexdigest()


def checked_file(file: Path) -> Path:
    if not file.is_file() or file.is_symlink():
        raise ValueError("A regular explicitly selected local file is required")
    return file.resolve(strict=True)


def copy_approved_audit(source: Path, destination: Path, expected_hash: str) -> None:
    source = checked_file(source)
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hash or "") or sha256(source) != expected_hash:
        raise ValueError("Wrong approved audit copy source")
    if destination.exists() or destination.is_symlink():
        raise ValueError("Refusing to overwrite an existing audit copy")
    shutil.copyfile(source, destination)
    if sha256(destination) != expected_hash:
        raise ValueError("Approved audit copy changed during copying")


def command(args: list[object], timeout: int = 60, env: dict[str, str] | None = None) -> str:
    run = subprocess.run([str(x) for x in args], cwd=ROOT, env=env, capture_output=True,
                         text=True, encoding="utf-8", errors="replace", timeout=timeout)
    if run.returncode:
        # These tools process APKs or synthetic fixture arguments only. No raw
        # upstream output is repeated into a public report on failure.
        raise RuntimeError("Local pilot fixture command failed")
    return run.stdout + run.stderr


def compile_sources(sdk: Path, jdk: Path, output: Path | None = None) -> Path:
    android = checked_file(sdk / "platforms/android-36/android.jar")
    javac = checked_file(jdk / "bin/javac.exe")
    parent = output or ROOT / "artifacts"
    parent.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="android-pilot-audit-", dir=parent))
    classes = work / "classes"
    classes.mkdir()
    sources = sorted((HERE / "src").rglob("*.java"))
    if not sources:
        raise ValueError("Missing local pilot fixture source")
    result = command([javac, "-encoding", "UTF-8", "--release", "8", "-classpath", android,
                      "-d", classes, *sources])
    (work / "compile.log").write_text(result, encoding="utf-8", newline="\n")
    print("Compiled only; no signing-key or Android-device access: " + str(work))
    return work


def verify_apk(apk: Path, expected_hash: str, package: str, sdk: Path, jdk: Path,
               version: str | None = None, version_code: int | None = None) -> None:
    apk = checked_file(apk)
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hash or "") or sha256(apk) != expected_hash:
        raise ValueError("The APK differs from the explicitly approved SHA-256")
    tools = sdk / "build-tools/36.0.0"
    signer = command([checked_file(jdk / "bin/java.exe"), "-jar", checked_file(tools / "lib/apksigner.jar"),
                      "verify", "--verbose", "--print-certs", apk])
    certificates = re.findall(r"^Signer #[0-9]+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$", signer, re.M)
    if [v.lower() for v in certificates] != [SIGNER]:
        raise ValueError("Refusing an unknown or multiple APK signer identity")
    metadata = command([checked_file(tools / "aapt2.exe"), "dump", "badging", apk])
    identity = re.search(r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", metadata, re.M)
    if not identity or identity.group(1) != package:
        raise ValueError("Wrong fixed pilot/audit package")
    if version is not None and (identity.group(3) != version or identity.group(2) != str(version_code)):
        raise ValueError("Wrong explicitly selected pilot version")
    if re.search(r"^uses-permission(?:-sdk-\d+)?: name='android\.permission\.INTERNET'", metadata, re.M):
        raise ValueError("This fixture only admits the network-disabled pre-live package")


def build(sdk: Path, jdk: Path, output: Path | None = None) -> Path:
    work = compile_sources(sdk, jdk, output)
    tools, android = sdk / "build-tools/36.0.0", sdk / "platforms/android-36/android.jar"
    java = checked_file(jdk / "bin/java.exe")
    key = checked_file(ROOT / "private/android-test-signing.p12")
    for file in (tools / "aapt2.exe", tools / "zipalign.exe", tools / "lib/d8.jar", tools / "lib/apksigner.jar"):
        checked_file(file)
    linked, bytecode, unsigned = work / "linked.apk", work / "classes.jar", work / "unsigned.apk"
    command([tools / "aapt2.exe", "link", "-o", linked, "-I", android, "--manifest", HERE / "AndroidManifest.xml",
             "--min-sdk-version", "26", "--target-sdk-version", "36", "--version-code", "1", "--version-name", "pilot-audit-1"])
    with zipfile.ZipFile(bytecode, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in sorted((work / "classes").rglob("*.class")):
            archive.write(file, file.relative_to(work / "classes").as_posix())
    dex = work / "dex"
    dex.mkdir()
    command([java, "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--release", "--min-api", "26", "--lib", android, "--output", dex, bytecode])
    with zipfile.ZipFile(linked) as source, zipfile.ZipFile(unsigned, "w") as archive:
        for item in source.infolist():
            archive.writestr(item, source.read(item.filename))
        for file in sorted(dex.glob("*.dex")):
            archive.write(file, file.name)
    aligned, signed = work / "aligned.apk", work / "pilot-audit.apk"
    command([tools / "zipalign.exe", "-p", "4", unsigned, aligned])
    env = dict(os.environ)
    env["EAA_PILOT_AUDIT_TEST_PASSWORD"] = "android"  # Deliberately local public test identity, never publisher signing.
    command([java, "-jar", tools / "lib/apksigner.jar", "sign", "--ks", key,
             "--ks-pass", "env:EAA_PILOT_AUDIT_TEST_PASSWORD", "--key-pass", "env:EAA_PILOT_AUDIT_TEST_PASSWORD",
             "--ks-key-alias", "local-test", "--v4-signing-enabled", "false", "--out", signed, aligned], env=env)
    digest = sha256(signed)
    verify_apk(signed, digest, AUDIT, sdk, jdk)
    (work / "pilot-audit.apk.sha256").write_text(digest + "  pilot-audit.apk\n", encoding="ascii")
    print("Built audit APK only; no installation: " + str(signed))
    print("Audit SHA-256: " + digest)
    return signed


def validate_run(args: argparse.Namespace) -> None:
    if args.phase not in PHASES:
        raise ValueError("Unknown private pilot fixture phase")
    if not args.ack_disposable_empty_emulator:
        raise ValueError("Explicit disposable-empty-emulator acknowledgement is required")
    if not re.fullmatch(r"emulator-\d{4,5}", args.serial or ""):
        raise ValueError("Only an explicitly selected emulator is allowed")
    if not args.adb_port or not 1024 <= args.adb_port <= 65535 or args.adb_port == 5037:
        raise ValueError("An existing dedicated non-default ADB port is required")
    if args.adb is None or args.target_apk is None or args.audit_apk is None:
        raise ValueError("Select local ADB, target APK and approved audit APK")
    for file in (args.adb, args.target_apk, args.audit_apk):
        checked_file(file)
    if not re.fullmatch(VERSION_NAME, args.expected_version or "") or args.expected_version_code is None or args.expected_version_code <= 0:
        raise ValueError("Exact target versionName and positive versionCode are required")
    for digest in (args.expected_target_sha256, args.expected_audit_sha256):
        if not re.fullmatch(r"[0-9a-f]{64}", digest or ""):
            raise ValueError("Explicit approved target and audit hashes are required")
    if args.phase in ("check", "cleanup") and args.seed_receipt is None:
        raise ValueError("A prior seed receipt is required before reading or cleaning retained fixtures")
    if args.require_new_process and args.phase != "check":
        raise ValueError("New-process evidence applies only to the check phase")
    if args.phase in ("api-archive-roundtrip", "ui-empty") and args.baseline_summary is None:
        raise ValueError("This native follow-up requires a prior baseline result for the same package pair")


def unique_object(pairs: list[tuple[str, object]]) -> dict[str, object]:
    value: dict[str, object] = {}
    for key, item in pairs:
        if key in value:
            raise ValueError("Duplicate receipt key")
        value[key] = item
    return value


def load_seed(file: Path) -> dict[str, object]:
    file = checked_file(file)
    if file.stat().st_size > 8192:
        raise ValueError("Seed receipt too large")
    value = json.loads(file.read_text(encoding="utf-8"), object_pairs_hook=unique_object,
                       parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Invalid receipt constant")))
    if not isinstance(value, dict) or set(value) != SEED_KEYS:
        raise ValueError("Wrong seed receipt shape")
    for field in ("targetSha256", "auditSha256", "token", "loginSha256", "historySha256", "markerSha256"):
        if not isinstance(value[field], str) or not re.fullmatch(r"[0-9a-f]{64}", value[field]):
            raise ValueError("Invalid seed proof")
    if type(value["pid"]) is not int or value["pid"] <= 0 or type(value["versionCode"]) is not int or value["versionCode"] <= 0 or not isinstance(value["version"], str):
        raise ValueError("Invalid seed identity")
    return value


def load_baseline(file: Path, target_hash: str, audit_hash: str) -> None:
    file = checked_file(file)
    if file.stat().st_size > 8192:
        raise ValueError("Baseline receipt too large")
    value = json.loads(file.read_text(encoding="utf-8"), object_pairs_hook=unique_object,
                       parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Invalid baseline constant")))
    expected = {"phase", "passed", "cleanup", "newProcessRequired", "targetSha256", "auditSha256"}
    if not isinstance(value, dict) or set(value) != expected or value["phase"] != "tests" or type(value["passed"]) is not int or value["passed"] != 10 or value["cleanup"] != "verified" or value["newProcessRequired"] is not False:
        raise ValueError("A completed ten-case baseline with verified cleanup is required")
    if value["targetSha256"] != target_hash or value["auditSha256"] != audit_hash:
        raise ValueError("Baseline belongs to a different target/audit package pair")


def result_field(text: str, name: str) -> str:
    matches = re.findall(r"^INSTRUMENTATION_RESULT: " + re.escape(name) + r"=(.*)$", text, re.M)
    if len(matches) != 1:
        raise RuntimeError("Missing or duplicate instrumentation result field")
    return matches[0].strip()


def install_acknowledged(output: str) -> bool:
    # Current ADB prints a transport preamble before the package-manager result.
    # Do not accept substrings, a Success before an error, or arbitrary banners.
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    return lines == ["Success"] or lines in (["Performing Streamed Install", "Success"],
                                             ["Performing Push Install", "Success"])


def run_fixture(args: argparse.Namespace) -> None:
    validate_run(args)
    verify_apk(args.target_apk, args.expected_target_sha256, TARGET, args.sdk, args.jdk, args.expected_version, args.expected_version_code)
    verify_apk(args.audit_apk, args.expected_audit_sha256, AUDIT, args.sdk, args.jdk)
    seed = load_seed(args.seed_receipt) if args.phase in ("check", "cleanup") else None
    if args.phase in ("api-archive-roundtrip", "ui-empty"):
        load_baseline(args.baseline_summary, args.expected_target_sha256, args.expected_audit_sha256)
    if seed is not None and (seed["targetSha256"] != args.expected_target_sha256 or seed["auditSha256"] != args.expected_audit_sha256 or seed["version"] != args.expected_version or seed["versionCode"] != args.expected_version_code):
        raise ValueError("Seed belongs to a different approved package pair")
    # Refuse to let ADB auto-start a server or reuse the user's default server.
    with socket.create_connection(("127.0.0.1", args.adb_port), timeout=1):
        pass
    # Explicit server host selects the client-to-existing-server path instead of
    # the implicit local/default-server startup path.
    base = [args.adb, "-H", "127.0.0.1", "-P", str(args.adb_port), "-s", args.serial]
    if command([*base, "get-state"]).strip() != "device" or command([*base, "shell", "getprop", "ro.kernel.qemu"]).strip() != "1":
        raise ValueError("Selected disposable emulator is not ready")
    paths = command([*base, "shell", "pm", "path", "--user", "0", TARGET]).strip()
    match = re.fullmatch(r"package:(/data/app/[A-Za-z0-9_~./+=-]+/base\.apk)", paths)
    if not match or "/../" in match.group(1) or "/./" in match.group(1):
        raise ValueError("Expected one installed base APK for the fixed pilot target")
    if command([*base, "shell", "pm", "list", "packages", "--user", "0", AUDIT]).strip():
        raise ValueError("Refusing to replace or remove a pre-existing audit package")
    parent = args.output_directory or ROOT / "artifacts"
    parent.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="android-pilot-audit-run-", dir=parent))
    audit_copy = work / "approved-pilot-audit.apk"
    copy_approved_audit(args.audit_apk, audit_copy, args.expected_audit_sha256)
    verify_apk(audit_copy, args.expected_audit_sha256, AUDIT, args.sdk, args.jdk)
    installed_copy = work / "installed-pilot-base.apk"
    command([*base, "pull", match.group(1), installed_copy])
    if sha256(installed_copy) != args.expected_target_sha256:
        raise ValueError("Installed pilot differs from the approved local APK")
    token = str(seed["token"]) if seed is not None else secrets.token_hex(32)
    extras = ["-e", "confirmDisposable", "yes", "-e", "phase", args.phase, "-e", "ownershipToken", token,
              "-e", "expectedVersion", args.expected_version, "-e", "expectedVersionCode", str(args.expected_version_code),
              "-e", "expectedTargetSha256", args.expected_target_sha256, "-e", "expectedAuditSha256", args.expected_audit_sha256]
    if seed is not None:
        extras += ["-e", "expectedLoginSha256", str(seed["loginSha256"]), "-e", "expectedHistorySha256", str(seed["historySha256"]),
                   "-e", "expectedMarkerSha256", str(seed["markerSha256"]), "-e", "expectedSeedPid", str(seed["pid"])]
    if args.require_new_process:
        extras += ["-e", "requireNewProcess", "yes"]
    if args.phase in ("api-archive-roundtrip", "ui-empty"):
        extras += ["-e", "baselineVerified", "yes", "-e", "expectedBaselineSha256", sha256(args.baseline_summary)]
    installed = False
    try:
        installation = command([*base, "install", "-t", audit_copy])
        # A zero exit from our own non-replacing install establishes cleanup
        # ownership even if its human-readable acknowledgement is unexpected.
        # Mark it BEFORE parsing, otherwise a known ADB preamble leaks the APK.
        installed = True
        if not install_acknowledged(installation):
            raise RuntimeError("Audit fixture installation did not succeed")
        audit_path = command([*base, "shell", "pm", "path", "--user", "0", AUDIT]).strip()
        audit_match = re.fullmatch(r"package:(/data/app/[A-Za-z0-9_~./+=-]+/base\.apk)", audit_path)
        if not audit_match or "/../" in audit_match.group(1) or "/./" in audit_match.group(1):
            raise RuntimeError("Installed audit package path was not confirmed")
        installed_audit = work / "installed-audit-base.apk"
        command([*base, "pull", audit_match.group(1), installed_audit])
        if sha256(installed_audit) != args.expected_audit_sha256:
            raise RuntimeError("Installed audit APK differs from the approved fixture")
        output = command([*base, "shell", "am", "instrument", "-w", "-r", *extras, COMPONENT], timeout=180)
        (work / "result.txt").write_text(output, encoding="utf-8", newline="\n")
        if result_field(output, "nativePilotResult") != "PASS" or result_field(output, "mode") != args.phase:
            raise RuntimeError("Native pilot fixture refused or failed; inspect local result")
        expected = 10 if args.phase in ("tests", "api-archive-roundtrip") else 4 if args.phase == "ui-empty" else 2 if args.phase in ("seed", "check") else 0
        if result_field(output, "passed") != str(expected):
            raise RuntimeError("Native pilot fixture has incomplete coverage")
        cleanup = result_field(output, "cleanup")
        if cleanup != ("owned-fixture-retained" if args.phase in ("seed", "check") else "verified"):
            raise RuntimeError("Native pilot fixture cleanup/retention proof missing")
        receipt: dict[str, object] = {"targetSha256": args.expected_target_sha256, "auditSha256": args.expected_audit_sha256,
                                    "version": args.expected_version, "versionCode": args.expected_version_code, "token": token,
                                    "pid": int(result_field(output, "pid"))}
        if args.phase == "seed":
            receipt.update({"loginSha256": result_field(output, "loginCiphertextSha256"), "historySha256": result_field(output, "historyCiphertextSha256"), "markerSha256": result_field(output, "markerSha256")})
            (work / "seed-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
        (work / "run-summary.json").write_text(json.dumps({"phase": args.phase, "passed": expected, "cleanup": cleanup,
            "newProcessRequired": args.require_new_process, "targetSha256": args.expected_target_sha256,
            "auditSha256": args.expected_audit_sha256}, indent=2) + "\n", encoding="utf-8")
        print("Native pilot fixture PASS; local report: " + str(work))
    finally:
        if installed and command([*base, "uninstall", AUDIT]).strip() != "Success":
            raise RuntimeError("Owned audit-package removal was not confirmed")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sdk", type=Path, required=True)
    parser.add_argument("--jdk", type=Path, required=True)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--build-signed", action="store_true")
    modes.add_argument("--run-disposable-emulator", action="store_true")
    parser.add_argument("--output-directory", type=Path)
    parser.add_argument("--ack-disposable-empty-emulator", action="store_true")
    parser.add_argument("--adb", type=Path)
    parser.add_argument("--adb-port", type=int)
    parser.add_argument("--serial")
    parser.add_argument("--target-apk", type=Path)
    parser.add_argument("--audit-apk", type=Path)
    parser.add_argument("--expected-target-sha256")
    parser.add_argument("--expected-audit-sha256")
    parser.add_argument("--expected-version")
    parser.add_argument("--expected-version-code", type=int)
    parser.add_argument("--phase", choices=PHASES, default="tests")
    parser.add_argument("--seed-receipt", type=Path)
    parser.add_argument("--baseline-summary", type=Path)
    parser.add_argument("--require-new-process", action="store_true")
    args = parser.parse_args(argv)
    try:
        run_options = any((args.adb, args.serial, args.target_apk, args.audit_apk, args.seed_receipt, args.baseline_summary, args.require_new_process,
                           args.ack_disposable_empty_emulator, args.adb_port, args.expected_version, args.expected_version_code,
                           args.expected_target_sha256, args.expected_audit_sha256, args.phase != "tests"))
        if run_options and not args.run_disposable_emulator:
            raise ValueError("Android-run arguments require the explicit run mode")
        if args.run_disposable_emulator:
            run_fixture(args)
        elif args.build_signed:
            build(args.sdk, args.jdk, args.output_directory)
        else:
            compile_sources(args.sdk, args.jdk, args.output_directory)
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired):
        print("Pilot fixture stopped safely; no general data cleanup is performed.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
