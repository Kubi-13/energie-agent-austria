"""Local app shell isolation: no household station path or provider connection."""
import http.client
import hashlib
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import MagicMock, patch

from start import Gateway, main


class LocalAppModeTest(unittest.TestCase):
    def test_local_start_never_opens_station_storage_or_provider(self):
        server = MagicMock()
        server.server_port = 8846
        with patch("sys.argv", ["start.py", "--local", "--open", "--port", "8846"]), \
                patch("start.data_home", side_effect=AssertionError("station path resolved")), \
                patch("start.read_config", side_effect=AssertionError("station configuration opened")), \
                patch("wienernetze.WienerNetzeService", side_effect=AssertionError("provider activated")), \
                patch("start.Gateway", return_value=server) as gateway, \
                patch("start.webbrowser.open") as browser:
            main()
        self.assertTrue(gateway.call_args.kwargs["local_app"])
        self.assertNotIn("data_directory", gateway.call_args.kwargs)
        self.assertNotIn("wienernetze", gateway.call_args.kwargs)
        browser.assert_called_once_with("http://127.0.0.1:8846/day.html")
        server.serve_forever.assert_called_once()

    def test_mixed_modes_and_unencrypted_lan_fail_before_any_household_path(self):
        combinations = [["--station"], ["--tablet"], ["--prepared"], ["--preview"],
                        ["--wienernetze"], ["--simulate-bridge"], ["--setup-reader"],
                        ["--forget-reader"], ["--finish-erasure"], ["--profile", "dsmr"],
                        ["--device", "COM3", "--meter", "AT" + "0" * 31],
                        ["--lan", "192.168.1.10"]]
        for flags in combinations:
            with self.subTest(flags=flags), patch("sys.argv", ["start.py", "--local", *flags]), \
                    patch("start.data_home", side_effect=AssertionError("station path resolved")), \
                    patch("start.Gateway", side_effect=AssertionError("server opened")), \
                    patch("sys.stderr"), self.assertRaises(SystemExit) as caught:
                main()
            self.assertEqual(caught.exception.code, 2)

    def test_gateway_cannot_mix_local_mode_with_private_backends(self):
        for kwargs in ({"data_directory": "unused"}, {"collector": object()}, {"config": {}},
                       {"pairing_store": object()}, {"bridge_simulation": object()}, {"wienernetze": object()}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                Gateway(("127.0.0.1", 0), local_app=True, **kwargs)


class LocalAppGatewayTest(unittest.TestCase):
    def setUp(self):
        self.server = Gateway(("127.0.0.1", 0), local_app=True)
        self.host = "127.0.0.1:" + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def request(self, method, path, body=None):
        connection = http.client.HTTPConnection(self.host, timeout=2)
        try:
            connection.request(method, path, body=json.dumps(body) if method == "POST" else None,
                               headers={"Origin": "http://" + self.host, "Content-Type": "application/json"})
            response = connection.getresponse()
            packet = response.read()
            data = json.loads(packet) if response.getheader("Content-Type", "").startswith("application/json") else packet
            return response.status, data, response.headers
        finally:
            connection.close()

    def test_provider_and_station_apis_remain_inactive(self):
        with patch("wienernetze.http.client.HTTPSConnection", side_effect=AssertionError("external call attempted")):
            self.assertEqual(self.request("GET", "/api/wn/status")[:2], (200, {"available": False, "connected": False}))
            for name in ("connect", "select", "sync", "session", "disconnect"):
                status, result, headers = self.request("POST", "/api/wn/" + name, {})
                self.assertEqual((status, result), (503, {"error": "wienernetze-not-active"}))
                self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertEqual(self.request("GET", "/api/reader")[:2], (200, {"available": False}))
            self.assertEqual(self.request("POST", "/api/reader/read", {})[0], 503)
            self.assertEqual(self.request("GET", "/api/bridge/status")[0], 503)
        self.assertIsNone(self.server.privacy)
        self.assertIsNone(self.server.collector)
        self.assertIsNone(self.server.pairing_store)

    def test_root_serves_local_shell_and_never_undeclared_private_files(self):
        with tempfile.TemporaryDirectory() as directory:
            site = Path(directory).resolve()
            (site / "day.html").write_bytes(b"public local shell")
            (site / "index.html").write_bytes(b"legacy station shell")
            (site / "profile.json").write_bytes(b"private household")
            with patch("start.SITE", site):
                self.assertEqual(self.request("GET", "/")[:2], (200, b"public local shell"))
                self.assertEqual(self.request("GET", "/day.html")[:2], (200, b"public local shell"))
                for path in ("/", "/day.html?view=api"):
                    status, _, headers = self.request("GET", path)
                    self.assertEqual(status, 200)
                    self.assertEqual(headers["Content-Security-Policy"], "frame-ancestors 'none'")
                    self.assertEqual(headers["Permissions-Policy"],
                                     "publickey-credentials-get=(self), publickey-credentials-create=(self)")
                self.assertEqual(self.request("GET", "/profile.json")[0], 404)

    def test_browser_serves_bundled_passkey_modules_for_offline_use(self):
        status, shell, _ = self.request("GET", "/day.html")
        self.assertEqual(status, 200)
        for module in ("passkey-gate", "passkey-vault"):
            path = "modules/" + module + ".js"
            self.assertIn(('src="' + path + '"').encode(), shell)
            status, body, headers = self.request("GET", "/" + path)
            self.assertEqual(status, 200)
            self.assertTrue(body)
            self.assertEqual(headers["Content-Type"], "text/javascript")

    def test_ocr_worker_has_own_network_restriction_and_model_is_bundled(self):
        status, worker, headers = self.request("GET", "/modules/invoice-worker.js")
        self.assertEqual(status, 200)
        self.assertTrue(worker)
        policy = headers["Content-Security-Policy"]
        self.assertIn("connect-src 'self'", policy)
        self.assertIn("script-src 'self' 'wasm-unsafe-eval'", policy)
        self.assertNotIn("unsafe-eval'", policy.replace("wasm-unsafe-eval'", ""))
        status, model, _ = self.request("GET", "/vendor/invoice-ocr/deu.traineddata")
        self.assertEqual(status, 200)
        self.assertEqual(len(model), 2070514)
        self.assertEqual(hashlib.sha256(model).hexdigest(),
                         "a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03")
        for retired in ("worker.min.js", "deu.traineddata.gz", "tesseract-core-lstm.wasm.js"):
            self.assertEqual(self.request("GET", "/vendor/invoice-ocr/" + retired)[0], 404)
        self.assertEqual(self.request("GET", "/vendor/invoice-ocr/unapproved.js")[0], 404)


if __name__ == "__main__":
    unittest.main()
