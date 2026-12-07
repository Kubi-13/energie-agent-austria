"""Runner admission tests using invented temporary files and mocked package tools.
No ADB, Android process, signing key, provider or private profile is accessed.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("eaa_private_pilot_runner", Path(__file__).with_name("run.py"))
RUNNER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(RUNNER)


class PilotRunnerTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="eaa-pilot-runner-test-")
        self.root = Path(self.directory.name).resolve()
        self.assertTrue(self.root.is_relative_to(Path(tempfile.gettempdir()).resolve()))
        self.addCleanup(self.directory.cleanup)
        self.file = self.root / "invented.apk"
        self.file.write_bytes(b"not a real APK; package-tool output is mocked")
        self.digest = hashlib.sha256(self.file.read_bytes()).hexdigest()

    def args(self, **changes):
        value = argparse.Namespace(ack_disposable_empty_emulator=True, serial="emulator-5564", adb_port=5048,
            adb=self.file, target_apk=self.file, audit_apk=self.file, expected_version="0.17.68-pilot",
            expected_version_code=17068, expected_target_sha256=self.digest, expected_audit_sha256=self.digest,
            phase="tests", seed_receipt=None, baseline_summary=None, require_new_process=False)
        for key, item in changes.items():
            setattr(value, key, item)
        return value

    def seed(self):
        return {"targetSha256": self.digest, "auditSha256": self.digest, "version": "0.17.68-pilot", "versionCode": 17068,
                "token": "a" * 64, "pid": 1234, "loginSha256": "b" * 64, "historySha256": "c" * 64, "markerSha256": "d" * 64}

    def baseline(self):
        return {"phase": "tests", "passed": 10, "cleanup": "verified", "newProcessRequired": False,
                "targetSha256": self.digest, "auditSha256": self.digest}

    def test_default_mode_is_compile_only_without_device_or_signing_calls(self):
        with patch.object(RUNNER, "compile_sources") as compile_only, patch.object(RUNNER, "build") as build, patch.object(RUNNER, "run_fixture") as run:
            self.assertEqual(RUNNER.main(["--sdk", str(self.root), "--jdk", str(self.root)]), 0)
            compile_only.assert_called_once()
            build.assert_not_called()
            run.assert_not_called()

    def test_run_arguments_without_run_mode_refuse_before_signing_or_compile(self):
        with patch.object(RUNNER, "compile_sources") as compile_only, patch.object(RUNNER, "build") as build:
            self.assertEqual(RUNNER.main(["--sdk", str(self.root), "--jdk", str(self.root), "--phase", "cleanup"]), 1)
            compile_only.assert_not_called()
            build.assert_not_called()

    def test_physical_serial_default_server_port_and_missing_acknowledgement_are_refused(self):
        for change in ({"serial": "R58MREALPHONE"}, {"serial": "192.168.1.1:5555"}, {"adb_port": 5037}, {"adb_port": 0}, {"ack_disposable_empty_emulator": False}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                RUNNER.validate_run(self.args(**change))

    def test_missing_approved_hash_version_and_missing_local_apk_are_refused(self):
        for change in ({"expected_target_sha256": ""}, {"expected_audit_sha256": "A" * 64}, {"expected_version": "version; shell command"}, {"expected_version_code": 0}, {"audit_apk": self.root / "absent.apk"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                RUNNER.validate_run(self.args(**change))

    def test_exact_pilot_preparation_suffix_is_admitted_without_shell_metacharacters(self):
        for version in ("0.17.68", "0.17.68-pilot", "0.17.68-pilot-preparation", "0.17.68-alpha.3"):
            with self.subTest(version=version):
                RUNNER.validate_run(self.args(expected_version=version))
        for version in ("0.17.68-pilot;echo", "0.17.68-", "0.17.68-pilot..prep", "0.17.68-pilot\n", "0.17.68-pilot/prep", "0.17.68-pilot$(code)"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                RUNNER.validate_run(self.args(expected_version=version))

    def test_approved_audit_copy_uses_real_copy_hashes_and_never_overwrites(self):
        destination = self.root / "approved.apk"
        RUNNER.copy_approved_audit(self.file, destination, self.digest)
        self.assertEqual(destination.read_bytes(), self.file.read_bytes())
        with self.assertRaises(ValueError):
            RUNNER.copy_approved_audit(self.file, destination, self.digest)
        self.assertEqual(destination.read_bytes(), self.file.read_bytes())
        wrong = self.root / "wrong.apk"
        with self.assertRaises(ValueError):
            RUNNER.copy_approved_audit(self.file, wrong, "0" * 64)
        self.assertFalse(wrong.exists())

    def test_audit_copy_changed_during_copy_is_refused(self):
        destination = self.root / "changed.apk"
        def changed_copy(source, target):
            target.write_bytes(b"not the approved audit")
        with patch.object(RUNNER.shutil, "copyfile", side_effect=changed_copy), self.assertRaises(ValueError):
            RUNNER.copy_approved_audit(self.file, destination, self.digest)

    def test_archive_roundtrip_requires_baseline_and_exact_completed_same_apk_pair(self):
        for phase in ("api-archive-roundtrip", "ui-empty"):
            with self.subTest(phase=phase), self.assertRaises(ValueError):
                RUNNER.validate_run(self.args(phase=phase))
        receipt = self.root / "baseline.json"
        receipt.write_text(json.dumps(self.baseline()), encoding="utf-8")
        RUNNER.validate_run(self.args(phase="api-archive-roundtrip", baseline_summary=receipt))
        RUNNER.validate_run(self.args(phase="ui-empty", baseline_summary=receipt))
        RUNNER.load_baseline(receipt, self.digest, self.digest)
        for changes in ({"phase": "seed"}, {"passed": 9}, {"passed": True}, {"cleanup": "not-confirmed"},
                        {"newProcessRequired": True}, {"targetSha256": "0" * 64}, {"auditSha256": "0" * 64}, {"extra": "unexpected"}):
            value = self.baseline()
            value.update(changes)
            receipt.write_text(json.dumps(value), encoding="utf-8")
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                RUNNER.load_baseline(receipt, self.digest, self.digest)
        receipt.write_text("x" * 9000, encoding="ascii")
        with self.assertRaises(ValueError):
            RUNNER.load_baseline(receipt, self.digest, self.digest)

    def test_archive_baseline_rejection_occurs_before_any_adb_connection(self):
        args = self.args(phase="api-archive-roundtrip", baseline_summary=self.root / "missing.json")
        args.sdk = self.root
        args.jdk = self.root
        with patch.object(RUNNER, "verify_apk"), patch.object(RUNNER.socket, "create_connection") as connect, self.assertRaises(ValueError):
            RUNNER.run_fixture(args)
        connect.assert_not_called()

    def test_followup_requires_seed_receipt_and_restart_applies_only_to_check(self):
        for change in ({"phase": "check"}, {"phase": "cleanup"}, {"require_new_process": True}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                RUNNER.validate_run(self.args(**change))
        RUNNER.validate_run(self.args())

    def test_seed_receipt_has_exact_bounded_nonstrange_proof_fields(self):
        receipt = self.root / "seed.json"
        receipt.write_text(json.dumps(self.seed()), encoding="utf-8")
        self.assertEqual(RUNNER.load_seed(receipt), self.seed())
        for changes in ({"token": "not a token"}, {"pid": True}, {"extra": "unexpected"}, {"versionCode": -1}):
            value = self.seed()
            value.update(changes)
            receipt.write_text(json.dumps(value), encoding="utf-8")
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                RUNNER.load_seed(receipt)
        receipt.write_text("x" * 9000, encoding="ascii")
        with self.assertRaises(ValueError):
            RUNNER.load_seed(receipt)

    def test_duplicate_keys_and_nonfinite_receipt_numbers_are_refused(self):
        with self.assertRaises(ValueError):
            RUNNER.unique_object([("pid", 1), ("pid", 2)])
        receipt = self.root / "seed.json"
        receipt.write_text('{"pid": NaN}', encoding="ascii")
        with self.assertRaises(ValueError):
            RUNNER.load_seed(receipt)

    def test_missing_or_duplicate_instrumentation_success_fields_never_count_as_pass(self):
        with self.assertRaises(RuntimeError):
            RUNNER.result_field("INSTRUMENTATION_CODE: -1", "nativePilotResult")
        with self.assertRaises(RuntimeError):
            RUNNER.result_field("INSTRUMENTATION_RESULT: nativePilotResult=PASS\nINSTRUMENTATION_RESULT: nativePilotResult=PASS\n", "nativePilotResult")
        self.assertEqual(RUNNER.result_field("INSTRUMENTATION_RESULT: nativePilotResult=PASS\n", "nativePilotResult"), "PASS")

    def test_adb_install_acknowledgement_accepts_only_known_preamble_and_final_success(self):
        for output in ("Success\n", "Performing Streamed Install\nSuccess\n", "Performing Push Install\r\nSuccess\r\n"):
            with self.subTest(output=output):
                self.assertTrue(RUNNER.install_acknowledged(output))
        for output in ("", "Failure [INSTALL_FAILED]", "NotSuccess", "Success\nFailure [INSTALL_FAILED]",
                       "Performing Streamed Install\nSuccess\nWarning", "unrecognized text\nSuccess", "Success\nSuccess"):
            with self.subTest(output=output):
                self.assertFalse(RUNNER.install_acknowledged(output))

    def run_mock_fixture(self, install_output, native_output=None):
        args = self.args()
        args.sdk = self.root
        args.jdk = self.root
        args.output_directory = self.root / "runs"
        operations = []
        def fake_command(arguments, **kwargs):
            operation = [str(value) for value in arguments[7:]]
            operations.append(operation)
            if operation == ["get-state"]:
                return "device\n"
            if operation == ["shell", "getprop", "ro.kernel.qemu"]:
                return "1\n"
            if operation[:4] == ["shell", "pm", "path", "--user"]:
                return "package:/data/app/invented-" + ("audit" if operation[-1] == RUNNER.AUDIT else "target") + "/base.apk\n"
            if operation[:4] == ["shell", "pm", "list", "packages"]:
                return ""
            if operation[0] == "pull":
                Path(operation[-1]).write_bytes(self.file.read_bytes())
                return "1 file pulled\n"
            if operation[:2] == ["install", "-t"]:
                return install_output
            if operation[:3] == ["shell", "am", "instrument"]:
                return native_output or "INSTRUMENTATION_RESULT: nativePilotResult=PASS\nINSTRUMENTATION_RESULT: mode=tests\nINSTRUMENTATION_RESULT: passed=10\nINSTRUMENTATION_RESULT: cleanup=verified\nINSTRUMENTATION_RESULT: pid=1234\n"
            if operation == ["uninstall", RUNNER.AUDIT]:
                return "Success\n"
            raise AssertionError("Unexpected operation in mocked runner: " + repr(operation))
        return args, operations, fake_command

    def test_streamed_install_prefix_runs_baseline_then_removes_only_owned_audit(self):
        args, operations, fake_command = self.run_mock_fixture("Performing Streamed Install\nSuccess\n")
        with patch.object(RUNNER, "verify_apk"), patch.object(RUNNER.socket, "create_connection"), patch.object(RUNNER, "command", side_effect=fake_command):
            RUNNER.run_fixture(args)
        self.assertIn(["uninstall", RUNNER.AUDIT], operations)
        self.assertEqual(sum(op[0] == "install" for op in operations), 1)
        self.assertEqual(sum(op[0] == "uninstall" for op in operations), 1)
        self.assertFalse(any("clear" in op or RUNNER.TARGET in op and op[0] in ("install", "uninstall") for op in operations))
        summary = list(args.output_directory.glob("*/run-summary.json"))
        self.assertEqual(len(summary), 1)
        self.assertEqual(json.loads(summary[0].read_text(encoding="utf-8"))["passed"], 10)

    def test_zero_exit_with_unknown_install_text_still_cleans_own_audit_before_refusal(self):
        args, operations, fake_command = self.run_mock_fixture("unknown banner\nSuccess\n")
        with patch.object(RUNNER, "verify_apk"), patch.object(RUNNER.socket, "create_connection"), patch.object(RUNNER, "command", side_effect=fake_command), self.assertRaises(RuntimeError):
            RUNNER.run_fixture(args)
        self.assertIn(["uninstall", RUNNER.AUDIT], operations)
        self.assertFalse(any(op[:3] == ["shell", "am", "instrument"] for op in operations))

    def test_apk_hash_mismatch_is_refused_before_any_package_tool_executes(self):
        with patch.object(RUNNER, "command") as command, self.assertRaises(ValueError):
            RUNNER.verify_apk(self.file, "0" * 64, RUNNER.TARGET, self.root, self.root)
        command.assert_not_called()

    def test_signer_package_version_and_internet_permission_are_separate_admission_checks(self):
        signed = "Signer #1 certificate SHA-256 digest: " + RUNNER.SIGNER + "\n"
        metadata = "package: name='" + RUNNER.TARGET + "' versionCode='17068' versionName='0.17.68-pilot'\n"
        with patch.object(RUNNER, "checked_file", side_effect=lambda value: value), patch.object(RUNNER, "command", side_effect=[signed, metadata]):
            RUNNER.verify_apk(self.file, self.digest, RUNNER.TARGET, self.root, self.root, "0.17.68-pilot", 17068)
        for certificate, badging in ((signed.replace(RUNNER.SIGNER, "f" * 64), metadata), (signed, metadata.replace(RUNNER.TARGET, RUNNER.TARGET + ".other")), (signed, metadata.replace("17068", "17069")), (signed, metadata + "uses-permission: name='android.permission.INTERNET'\n")):
            with self.subTest(badging=badging), patch.object(RUNNER, "checked_file", side_effect=lambda value: value), patch.object(RUNNER, "command", side_effect=[certificate, badging]), self.assertRaises(ValueError):
                RUNNER.verify_apk(self.file, self.digest, RUNNER.TARGET, self.root, self.root, "0.17.68-pilot", 17068)


if __name__ == "__main__":
    unittest.main()
