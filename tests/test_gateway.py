import http.client
import json
import os
from pathlib import Path
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from start import (CONFIG_FILE, Gateway, StaticApp, choose_device, choose_profile, main,
                   read_config, session_key, setup_config, tablet_transport, tls_context)


METER = "AT" + "0" * 31
CODE = "ABCDEFGHJKLM"


class FixtureCollector:
    def snapshot(self, since=None):
        readings = [{"time": 900000, "kwh": 0.125}, {"time": 1800000, "kwh": 0.36}]
        return {"meter": METER, "status": "collecting", "lastSeen": 2700000,
                "rows": [r for r in readings if since is None or r["time"] > since]}


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.server = Gateway(("127.0.0.1", 0), FixtureCollector(), {"meter": METER, "code": CODE})
        self.host = "127.0.0.1:" + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def request(self, method="POST", path="/api/reader/read", meter=METER, code=CODE, since=None, body=None, **extra):
        connection = http.client.HTTPConnection(self.host, timeout=2)
        headers = {"Host": self.host, "Origin": "http://" + self.host, "Content-Type": "application/json",
                   "Authorization": "Bearer " + code, **extra}
        payload = json.dumps(body if body is not None else {"meter": meter, "since": since}) if method == "POST" else None
        try:
            connection.request(method, path, body=payload, headers=headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read()), response.headers
        finally:
            connection.close()

    def test_only_capability_disclosed_until_authenticated(self):
        status, body, headers = self.request(method="GET", path="/api/reader", code="")
        self.assertEqual((status, body), (200, {"available": True}))
        self.assertEqual(headers["Cache-Control"], "no-store")
        for kwargs, expected in (({"code":""}, 401), ({"meter":"other"}, 404), ({"Host":"thirdparty.test"}, 403),
                                 ({"Origin":"https://unrelated.test"}, 403), ({"since":True}, 400)):
            self.assertEqual(self.request(**kwargs)[:2], (expected, {}))
        status, data, headers = self.request(code="abcd-efgh-jklm", since=900000)
        self.assertEqual(status, 200)
        self.assertEqual(data["rows"], [{"time": 1800000, "kwh": 0.36}])
        self.assertEqual(headers["Cache-Control"], "no-store")

    def test_repeated_bad_codes_limited(self):
        for unused in range(10):
            self.assertEqual(self.request(code="wrong")[0], 401)
        self.assertEqual(self.request(code="wrong")[0], 429)

    def test_pairing_reveals_only_meter_to_authorized_phone(self):
        for kwargs, expected in (({"code":"wrong"}, 401), ({"Origin":"https://unrelated.test"}, 403)):
            self.assertEqual(self.request(path="/api/reader/pair", body={}, **kwargs)[:2], (expected, {}))
        self.assertEqual(self.request(path="/api/reader/pair", body={})[:2], (200, {"meter": METER}))

    def test_unavailable_and_insecure_station(self):
        self.server.collector = None
        self.assertEqual(self.request(method="GET", path="/api/reader")[1], {"available": False})
        self.assertEqual(self.request()[0], 503)
        self.server.collector = FixtureCollector()
        # Simulate the transport mode without exposing a port outside loopback.
        with patch("start.StaticApp.secure_enough", return_value=False):
            self.assertEqual(self.request(method="GET", path="/api/reader")[1], {"available": False})
            self.assertEqual(self.request()[0], 426)

    def test_api_transport_requires_loopback_or_tls(self):
        state = SimpleNamespace(secure=False, server_address=("192.168.1.23", 8765))
        request = SimpleNamespace(server=state)
        self.assertFalse(StaticApp.secure_enough(request))
        state.secure = True
        self.assertTrue(StaticApp.secure_enough(request))

    def test_only_named_app_files_are_served(self):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp).resolve()
            (site / "index.html").write_bytes(b"app")
            (site / "notes.txt").write_bytes(b"private")
            with patch("start.SITE", site):
                client = http.client.HTTPConnection(self.host, timeout=2)
                try:
                    for path, status in (("/", 200), ("/index.html", 200), ("/notes.txt", 404)):
                        client.request("GET", path)
                        response = client.getresponse()
                        self.assertEqual(response.status, status)
                        response.read()
                finally:
                    client.close()


class TabletTransportTest(unittest.TestCase):
    def test_all_tls_modes_require_private_files_outside_dist(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            public = directory / "dist"
            public.mkdir()
            (public / "index.html").touch()
            inside, outside = public / "example.pem", directory / "example.pem"
            inside.touch()
            outside.touch()
            with patch("start.SITE", public):
                for cert, key in ((inside, outside), (outside, inside)):
                    with self.assertRaisesRegex(ValueError, "außerhalb von dist"):
                        tls_context(cert, key)
                with patch("sys.argv", ["start.py", "--station", "--cert", str(outside), "--key", str(inside)]), \
                        patch("start.read_config") as config, self.assertRaises(SystemExit):
                    main()
                config.assert_not_called()

    def test_station_stays_local_without_tls(self):
        with tempfile.TemporaryDirectory() as temp, patch("start.data_home", return_value=Path(temp).resolve()), \
                patch("sys.argv", ["start.py", "--station"]), patch("start.read_config", return_value=None), \
                patch("start.choose_device"), patch("start.choose_profile", return_value="dsmr"), \
                patch("builtins.input", return_value=METER), patch("start.setup_config", return_value=None), \
                patch("start.lan_address") as lan, patch("start.Gateway") as gateway:
            main()
            lan.assert_not_called()
            self.assertEqual(gateway.call_args.args[0][0], "127.0.0.1")

    def test_explicit_lan_station_requires_https_before_setup(self):
        with patch("sys.argv", ["start.py", "--station", "--lan"]), patch("start.read_config") as config, \
                self.assertRaises(SystemExit):
            main()
        config.assert_not_called()

    def test_missing_tls_stops_before_meter_setup(self):
        with tempfile.TemporaryDirectory() as temp, patch("start.data_home", return_value=Path(temp).resolve()), \
                patch("sys.argv", ["start.py", "--tablet"]), patch("sys.stdin.isatty", return_value=False), \
                patch("start.read_config") as reader, self.assertRaises(SystemExit) as stopped:
            main()
        self.assertEqual(stopped.exception.code, 1)
        reader.assert_not_called()

    def test_https_restart_pair_and_read(self):
        openssl = shutil.which("openssl")
        if not openssl and os.name == "nt":
            candidate = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/usr/bin/openssl.exe"
            if candidate.is_file():
                openssl = str(candidate)
        if not openssl:
            self.skipTest("Testzertifikat erfordert openssl")
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            cert, key = directory / "cert.pem", directory / "key.pem"
            subprocess.run([openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                            "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                            "-out", str(cert), "-keyout", str(key)], check=True, capture_output=True)
            tablet_transport(SimpleNamespace(cert=cert, key=key, tls_name=None), directory)
            tls, name = tablet_transport(SimpleNamespace(cert=None, key=None, tls_name=None), directory)
            with Gateway(("127.0.0.1", 0), FixtureCollector(), {"meter": METER, "code": CODE}, name) as server:
                server.configure_tls(tls)
                server.secure = True
                thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02})
                thread.start()
                try:
                    context = ssl.create_default_context(cafile=str(cert))
                    for endpoint, body, code, expected in (("pair", {}, CODE, 200),
                            ("read", {"meter": METER}, "", 401), ("read", {"meter": METER}, CODE, 200)):
                        client = http.client.HTTPSConnection("127.0.0.1", server.server_port, context=context, timeout=3)
                        try:
                            client.request("POST", "/api/reader/" + endpoint, json.dumps(body), {
                                "Content-Type": "application/json", "Authorization": "Bearer " + code,
                                "Origin": f"https://127.0.0.1:{server.server_port}"})
                            response = client.getresponse()
                            self.assertEqual(response.status, expected)
                            data = json.loads(response.read())
                            if expected == 200:
                                self.assertEqual(data["meter"], METER)
                            if endpoint == "read" and expected == 200:
                                self.assertEqual(len(data["rows"]), 2)
                        finally:
                            client.close()
                finally:
                    server.shutdown()
                    thread.join()


class ConfigurationTest(unittest.TestCase):
    def setUp(self):
        # Exercise archived configuration mechanics with explicitly simulated
        # capabilities. The real live-reader factory remains unconditionally off.
        import reader
        import start
        capability = patch("start.supported_profiles", return_value=[p for p in start.PROFILE_LABELS if p in reader.DECODE_ONLY_PROFILES])
        capability.start()
        self.addCleanup(capability.stop)

    def test_setup_defaults_to_wien_iskra_but_keeps_existing_profile(self):
        with patch("builtins.input", return_value=""):
            self.assertEqual(choose_profile(), "wien-iskra")
            self.assertEqual(choose_profile("dsmr"), "dsmr")
        with patch("builtins.input", side_effect=["m", "2"]):
            self.assertEqual(choose_profile(), "dsmr")

    def test_device_selection_only_prompts_if_needed(self):
        with patch("start.local_ports", return_value=["COM3"]), patch("builtins.input") as prompt:
            self.assertEqual(choose_device(), "COM3")
            prompt.assert_not_called()
        with patch("start.local_ports", return_value=["COM3", "COM4"]), patch("builtins.input", return_value="2"):
            self.assertEqual(choose_device(), "COM4")
        with patch("start.local_ports", return_value=[]), patch("builtins.input", return_value=""):
            with self.assertRaisesRegex(ValueError, "vor dem Koppeln"):
                choose_device()

    def test_preview_ignores_all_reader_configuration(self):
        with patch("sys.argv", ["start.py", "--preview"]), patch("start.Gateway") as gateway, \
                patch("start.read_config") as config, patch("start.session_key") as key:
            main()
            config.assert_not_called()
            key.assert_not_called()
            self.assertIsNone(gateway.call_args.args[1])

    def test_reader_verified_before_saving_and_bound_across_restarts(self):
        with tempfile.TemporaryDirectory() as temp, patch("reader.make_reader") as factory:
            directory = Path(temp).resolve()
            probe = factory.return_value
            probe.meter_id = "b" * 64
            devices = ("COM3", "COM4") if os.name == "nt" else (
                ("/dev/cu.usbserial-A", "/dev/cu.usbserial-B") if sys.platform == "darwin" else ("/dev/ttyUSB0", "/dev/ttyUSB1"))
            probe.side_effect = ValueError("Keine Verbindung")
            with self.assertRaises(ValueError):
                setup_config(directory, devices[0], METER)
            self.assertIsNone(read_config(directory))
            probe.side_effect = None
            configured = setup_config(directory, devices[0], METER)
            again = setup_config(directory, devices[1], METER)
            self.assertEqual(configured["code"], again["code"])
            self.assertEqual(read_config(directory), again)
            factory.assert_called_with(devices[1], probe.meter_id, profile="dsmr", key_hex=None)
            with self.assertRaises(ValueError):
                setup_config(directory, "http://example.test/reader", METER)

    def test_old_configuration_is_never_used_for_serial_startup(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            (directory / "leser.json").write_bytes(b"obsolete config: not even valid json")
            self.assertIsNone(read_config(directory))

    def test_encrypted_profile_persists_identity_and_profile_only(self):
        test_key = "17" * 16
        device = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        with tempfile.TemporaryDirectory() as temp, patch("reader.make_reader") as factory, \
                patch("start.supported_profiles", return_value=["dsmr", "wien-siemens"]):
            directory = Path(temp).resolve()
            factory.return_value.meter_id = "a" * 64
            config = setup_config(directory, device, METER, "wien-siemens", test_key)
            factory.assert_called_once_with(device, None, profile="wien-siemens", key_hex=test_key)
            self.assertEqual(config["profile"], "wien-siemens")
            self.assertNotIn(test_key, (directory / CONFIG_FILE).read_text(encoding="utf-8"))
            self.assertEqual(set(config), {"device", "version", "meter", "code", "meter_id", "profile"})

    def test_masked_terminal_required_only_for_encrypted_profile(self):
        with patch("sys.stdin.isatty", return_value=False), patch("getpass.getpass") as prompt:
            self.assertIsNone(session_key("dsmr"))
            with self.assertRaises(ValueError):
                session_key("wien-iskra")
            prompt.assert_not_called()
        with patch("sys.stdin.isatty", return_value=True), patch("getpass.getpass", return_value="ef" * 16):
            self.assertEqual(session_key("wien-iskra"), "ef" * 16)


if __name__ == "__main__":
    unittest.main()
