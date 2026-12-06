import io
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import station_service as service


KEY = "ab" * 16  # Deliberately synthetic; never copied from a meter.


class StationCredentialTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.directory = Path(self.temporary.name).resolve()
        self.directory.chmod(0o700)
        self.file = self.directory / service.CREDENTIAL_NAME
        self.environment = patch.dict(os.environ, {"CREDENTIALS_DIRECTORY": str(self.directory)})
        self.environment.start()

    def tearDown(self):
        self.environment.stop()
        self.temporary.cleanup()

    def write(self, data):
        self.file.write_bytes(data)
        self.file.chmod(0o600)

    def test_reads_only_the_systemd_credential_and_never_prompts(self):
        self.write((KEY + "\n").encode("ascii"))
        with patch("station_service.getpass.getpass", side_effect=AssertionError("must not prompt")):
            self.assertEqual(service.read_credential_key("wien-iskra"), KEY)
            self.assertIsNone(service.read_credential_key("dsmr"))
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-siemens")

    def test_missing_invalid_and_oversized_credentials_fail_without_disclosure(self):
        with patch.dict(os.environ, {}, clear=True), self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")
        for content in (b"", b"ab", b"g" * 32, KEY.encode() + b" ignored", b"a" * 1024, b"\xff" * 32):
            self.write(content)
            with self.assertRaises(ValueError) as caught:
                service.read_credential_key("wien-iskra")
            self.assertNotIn(KEY, str(caught.exception))
        self.file.unlink()
        self.file.mkdir()
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")

    def test_symbolic_link_is_rejected(self):
        target = self.directory / "other"
        target.write_text(KEY, encoding="ascii")
        try:
            self.file.symlink_to(target)
        except OSError:
            self.skipTest("Symbolische Links sind für dieses Testkonto nicht verfügbar")
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")

    @unittest.skipUnless(os.name == "posix", "POSIX-Dateirechte")
    def test_world_readable_secret_or_directory_is_rejected(self):
        self.write(KEY.encode())
        self.file.chmod(0o644)
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")
        self.file.chmod(0o600)
        self.directory.chmod(0o755)
        with self.assertRaises(ValueError):
            service.read_credential_key("wien-iskra")

    def test_prepared_mode_requires_configuration_private_address_and_tls(self):
        config = self.directory / "direktstation.json"
        config.write_text("{}", encoding="ascii")
        config.chmod(0o600)
        with patch("station_service.sys.platform", "linux"):
            service.validate_prepared(self.directory, {}, host="192.168.1.50", tls=object())
            for record, host, tls in ((None, "192.168.1.50", object()), ({}, "127.0.0.1", object()),
                                      ({}, "8.8.8.8", object()), ({}, "auto", object()),
                                      ({}, "192.168.1.50", None)):
                with self.assertRaises(ValueError):
                    service.validate_prepared(self.directory, record, host=host, tls=tls)

    def test_encryption_uses_masked_input_and_pipe_not_command_line(self):
        output = self.directory / "am550-key.cred"
        response = subprocess.CompletedProcess([], 0, stdout=b"encrypted-example", stderr=b"")
        with patch("station_service.sys.platform", "linux"), patch("station_service.sys.stdin.isatty", return_value=True), \
                patch("station_service.shutil.which", return_value="/usr/bin/systemd-creds"), \
                patch("station_service.getpass.getpass", return_value=KEY), \
                patch("station_service.subprocess.run", return_value=response) as command:
            service.encrypt_key(output)
            self.assertEqual(output.read_bytes(), b"encrypted-example")
            self.assertEqual(command.call_args.kwargs["input"], KEY.encode())
            self.assertNotIn(KEY, " ".join(command.call_args.args[0]))
            self.assertIn("--name=am550-key", command.call_args.args[0])
            with self.assertRaises(ValueError):
                service.encrypt_key(output)
            if os.name == "posix":
                self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)

    def test_encrypt_failure_does_not_echo_subprocess_output_or_leave_file(self):
        output = self.directory / "am550-key.cred"
        response = subprocess.CompletedProcess([], 1, stdout=KEY.encode(), stderr=KEY.encode())
        with patch("station_service.sys.platform", "linux"), patch("station_service.sys.stdin.isatty", return_value=True), \
                patch("station_service.shutil.which", return_value="/usr/bin/systemd-creds"), \
                patch("station_service.getpass.getpass", return_value=KEY), \
                patch("station_service.subprocess.run", return_value=response), self.assertRaises(ValueError) as caught:
            service.encrypt_key(output)
        self.assertNotIn(KEY, str(caught.exception))
        self.assertFalse(output.exists())


class PreparedStartTest(unittest.TestCase):
    def setUp(self):
        import start
        import reader
        # These tests fake the reader and validate only configuration/key
        # isolation. No archived live profile is enabled in the application.
        capability = patch("start.supported_profiles", return_value=[p for p in start.PROFILE_LABELS if p in reader.DECODE_ONLY_PROFILES])
        capability.start()
        self.addCleanup(capability.stop)
        self.temporary = tempfile.TemporaryDirectory()
        self.directory = Path(self.temporary.name).resolve()
        self.directory.chmod(0o700)
        self.config = {"version": 2, "device": "COM3" if os.name == "nt" else "/dev/ttyUSB0",
                       "meter": "AT" + "0" * 31, "meter_id": "0" * 64,
                       "profile": "wien-iskra", "code": "ABCDEFGHJKLM"}
        start.write_config(self.directory, self.config)
        self.credential = self.directory / service.CREDENTIAL_NAME
        self.credential.write_text(KEY, encoding="ascii")
        self.credential.chmod(0o600)
        self.args = ["start.py", "--prepared", "--lan", "192.168.1.50", "--cert", "cert.pem", "--key", "key.pem"]

    def tearDown(self):
        self.temporary.cleanup()

    def test_prepared_rejects_interactive_modes_auto_address_and_missing_tls_before_prompts(self):
        import start
        variants = [self.args + [option] for option in ("--preview", "--setup-reader", "--open", "--station", "--tablet")]
        variants += [self.args + ["--device", self.config["device"], "--meter", self.config["meter"]],
                     ["start.py", "--prepared", "--lan", "--cert", "cert.pem", "--key", "key.pem"],
                     ["start.py", "--prepared", "--lan", "192.168.1.50"],
                     ["start.py", "--prepared", "--lan", "192.168.1.50", "--cert", "cert.pem"]]
        with patch("builtins.input", side_effect=AssertionError("must not prompt")), \
                patch("start.session_key", side_effect=AssertionError("must not prompt")), \
                patch("start.read_config") as read, patch("sys.stderr", new_callable=io.StringIO):
            for arguments in variants:
                with self.subTest(arguments=arguments), patch("sys.argv", arguments), self.assertRaises(SystemExit) as stopped:
                    start.main()
                self.assertEqual(stopped.exception.code, 2)
            read.assert_not_called()

    def test_missing_configuration_stops_without_a_prompt_or_gateway(self):
        import start
        (self.directory / start.CONFIG_FILE).unlink()
        with patch("sys.argv", self.args), patch("start.data_home", return_value=self.directory), \
                patch("start.tls_context", return_value=MagicMock()), patch("station_service.sys.platform", "linux"), \
                patch("sys.stdin.isatty", return_value=False), patch("start.Gateway") as gateway, \
                patch("builtins.input", side_effect=AssertionError("must not prompt")), \
                patch("start.session_key", side_effect=AssertionError("must not prompt")), \
                patch("sys.stderr", new_callable=io.StringIO), self.assertRaises(SystemExit) as stopped:
            start.main()
        self.assertEqual(stopped.exception.code, 1)
        gateway.assert_not_called()

    def test_restart_reads_runtime_credential_without_tty_or_logging_secrets(self):
        import start
        gateway = MagicMock()
        gateway.server_port = 8765
        tls = MagicMock()
        read_key = service.read_credential_key
        with patch("sys.argv", self.args), patch("start.data_home", return_value=self.directory), \
                patch("start.tls_context", return_value=tls), patch("station_service.sys.platform", "linux"), \
                patch.dict(os.environ, {"CREDENTIALS_DIRECTORY": str(self.directory)}), \
                patch("sys.stdin.isatty", return_value=False), patch("start.Gateway", return_value=gateway), \
                patch("reader.make_reader") as reader, patch("collector.Collector") as collector, \
                patch("builtins.input", side_effect=AssertionError("must not prompt")), \
                patch("start.session_key", side_effect=AssertionError("must not prompt")), \
                patch("station_service.read_credential_key", wraps=read_key) as runtime_key, \
                patch("sys.stdout", new_callable=io.StringIO) as output:
            start.main()
            self.credential.write_text("cd" * 16, encoding="ascii")
            start.main()
        self.assertEqual(runtime_key.call_count, 2)
        self.assertEqual([call.kwargs["key_hex"] for call in reader.call_args_list], [KEY, "cd" * 16])
        self.assertEqual(collector.return_value.start.call_count, 2)
        self.assertEqual(collector.return_value.close.call_count, 2)
        self.assertEqual(gateway.configure_tls.call_count, 2)
        for secret in (KEY, "cd" * 16, self.config["meter"], self.config["code"], "ABCD-EFGH-JKLM"):
            self.assertNotIn(secret, output.getvalue())
        self.assertIn("Vorbereitete Station aktiv", output.getvalue())

    def test_forget_and_reenroll_same_meter_does_not_restore_old_tablet_access(self):
        import start
        from pairing import PairingStore
        store = PairingStore(self.directory, self.config["meter"], self.config["meter_id"])
        device = store.redeem(store.issue())
        self.assertTrue(store.accepts(device))
        with patch("sys.argv", ["start.py", "--forget-reader"]), \
                patch("start.data_home", return_value=self.directory), patch("sys.stdout", new_callable=io.StringIO):
            start.main()
        self.assertFalse((self.directory / start.CONFIG_FILE).exists())
        start.write_config(self.directory, self.config)
        restarted = PairingStore(self.directory, self.config["meter"], self.config["meter_id"])
        self.assertFalse(restarted.accepts(device))


if __name__ == "__main__":
    unittest.main()
