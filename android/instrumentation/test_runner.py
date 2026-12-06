"""Host-only runner safety checks. No SDK, key, emulator or ADB subprocess is used."""
from __future__ import annotations

import importlib.util
import contextlib
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("native_smoke_runner", Path(__file__).with_name("run.py"))
runner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(runner)


class RunnerSafetyTest(unittest.TestCase):
    def setUp(self):
        # Mock Android PASS text must not appear in a host-only evidence log.
        output = contextlib.ExitStack()
        output.enter_context(contextlib.redirect_stdout(io.StringIO()))
        output.enter_context(contextlib.redirect_stderr(io.StringIO()))
        self.addCleanup(output.close)

    def test_default_only_compiles_without_signing_or_device_access(self):
        with patch.object(runner, "compile_sources") as compile_sources, patch.object(runner, "build") as build, \
                patch.object(runner, "run") as run, patch("sys.argv", ["run.py", "--sdk", "sdk", "--jdk", "jdk"]):
            self.assertEqual(runner.main(), 0)
            compile_sources.assert_called_once()
            build.assert_not_called()
            run.assert_not_called()

    def test_missing_expected_version_refuses_before_build_or_adb(self):
        with tempfile.TemporaryDirectory() as temp:
            adb = Path(temp) / "adb.exe"
            adb.touch()
            with patch.object(runner, "build") as build, patch.object(runner, "run") as run, \
                    patch("sys.argv", ["run.py", "--sdk", "sdk", "--jdk", "jdk", "--run-disposable-emulator",
                                       "--adb", str(adb), "--serial", "emulator-5580"]):
                self.assertEqual(runner.main(), 1)
                build.assert_not_called()
                run.assert_not_called()

    def test_activity_opt_in_requires_explicit_emulator_run(self):
        with patch.object(runner, "compile_sources") as compile_sources, patch.object(runner, "build") as build, \
                patch("sys.argv", ["run.py", "--sdk", "sdk", "--jdk", "jdk", "--include-main-activity"]):
            self.assertEqual(runner.main(), 1)
            compile_sources.assert_not_called()
            build.assert_not_called()

    def test_physical_serial_refuses_before_any_subprocess(self):
        with patch.object(runner, "command") as command:
            with self.assertRaises(ValueError):
                runner.run(Path("test.apk"), Path("adb.exe"), "physical-device", 5037, "0.17.15-test")
            command.assert_not_called()

    def test_existing_instrumentation_is_not_replaced_or_uninstalled(self):
        with tempfile.TemporaryDirectory() as temp:
            adb = Path(temp) / "adb.exe"
            adb.touch()
            with patch.object(runner, "command", side_effect=["device", "1", "package:target.apk", "package:existing-test.apk"]) as command:
                with self.assertRaises(ValueError):
                    runner.run(Path(temp) / "test.apk", adb, "emulator-5580", 5048, "0.17.15-test")
                self.assertEqual(command.call_count, 4)
                self.assertFalse(any("install" in call.args[0] or "uninstall" in call.args[0] for call in command.call_args_list))

    def test_zero_exit_and_legacy_pass_do_not_count_as_v2_success(self):
        with tempfile.TemporaryDirectory() as temp:
            adb = Path(temp) / "adb.exe"
            adb.touch()
            old_report = "INSTRUMENTATION_RESULT: nativeSmokeResult=PASS\nINSTRUMENTATION_RESULT: passed=14\nCLEANUP verified\n"
            with patch.object(runner, "command", side_effect=["device", "1", "package:target.apk", "", "Success", old_report, "Success"]) as command:
                with self.assertRaises(RuntimeError):
                    runner.run(Path(temp) / "test.apk", adb, "emulator-5580", 5048, "0.17.15-test")
                self.assertEqual(command.call_args.args[0][-2:], ["uninstall", runner.TEST_PACKAGE])
                self.assertTrue((Path(temp) / "result.txt").is_file())

    def test_v2_pass_requires_full_count_and_both_cleanup_markers(self):
        with tempfile.TemporaryDirectory() as temp:
            adb = Path(temp) / "adb.exe"
            adb.touch()
            report = "INSTRUMENTATION_RESULT: nativeSmokeResult=PASS\nINSTRUMENTATION_RESULT: passed=30\nV2 CLEANUP verified\nEXAMPLE ACCESS CLEANUP verified\nCLEANUP verified\n"
            def android36(args, env, timeout=60):
                # Actual Android 36 absence behavior: `pm path missing` exits 1; filtered list exits 0.
                if args[-3:] == ["pm", "path", runner.TEST_PACKAGE]:
                    raise RuntimeError("pm path absent package exits 1")
                if args[-1] == "get-state":
                    return "device"
                if args[-1] == "ro.kernel.qemu":
                    return "1"
                if args[-3:] == ["pm", "path", runner.TARGET_PACKAGE]:
                    return "package:target.apk"
                if args[-6:] == ["pm", "list", "packages", "--user", "0", runner.TEST_PACKAGE]:
                    return ""
                if "instrument" in args:
                    return report
                if "install" in args or "uninstall" in args:
                    return "Success"
                self.fail("Unexpected Android command")
            with patch.object(runner, "command", side_effect=android36):
                runner.run(Path(temp) / "test.apk", adb, "emulator-5580", 5048, "0.17.15-test")

    def test_requested_activity_run_cannot_accept_base_suite_only(self):
        with tempfile.TemporaryDirectory() as temp:
            adb = Path(temp) / "adb.exe"
            adb.touch()
            for count in (25, 28, 29, 30, 34):
                report = f"INSTRUMENTATION_RESULT: nativeSmokeResult=PASS\nINSTRUMENTATION_RESULT: passed={count}\nV2 CLEANUP verified\nMAIN ACTIVITY CLEANUP verified\nCLEANUP verified\n"
                with patch.object(runner, "command", side_effect=["device", "1", "package:target.apk", "", "Success", report, "Success"]):
                    with self.assertRaises(RuntimeError):
                        runner.run(Path(temp) / "test.apk", adb, "emulator-5580", 5048, "0.17.45-test", True)


if __name__ == "__main__":
    unittest.main()
