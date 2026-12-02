import contextlib
from email.message import Message
import http.client
import io
import json
import os
from pathlib import Path
import shutil
import ssl
import subprocess
import tempfile
import threading
import unittest
from unittest.mock import patch

from pairing import PairingStore, SESSION_SECONDS, digest, main as pairing_main
from start import Gateway, SESSION_COOKIE, session_cookie_header, session_cookie_value, tls_context

METER = "AT" + "0" * 31
CODE = "ABCDEFGHJKLM"


class SessionStoreTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.store = PairingStore(self.directory, METER, "a" * 64)

    def tearDown(self):
        self.temp.cleanup()

    def test_hash_storage_migration_ack_and_idle_expiry(self):
        old = self.store.redeem(self.store.issue(now=100), now=101)
        token = self.store.create_session("Mein Handy", source=old, now=102)
        self.assertTrue(self.store.accepts(old))
        content = self.store.path.read_bytes()
        self.assertNotIn(token.encode(), content)
        self.assertNotIn(old.encode(), content)
        self.assertTrue(self.store.use_session(token, now=200))
        self.assertFalse(self.store.accepts(old))
        restarted = PairingStore(self.directory, METER, "a" * 64)
        self.assertTrue(restarted.use_session(token, now=200 + SESSION_SECONDS - 1))
        self.assertFalse(restarted.use_session(token, now=200 + 2 * SESSION_SECONDS - 1))

    def test_independent_devices_station_binding_revoke_and_lost_login_response(self):
        old = self.store.redeem(self.store.issue(now=100), now=101)
        discarded = self.store.create_session("Mein Handy", source=old, now=102)
        phone = self.store.create_session("Mein Handy", source=old, now=103)
        self.assertFalse(self.store.use_session(discarded, now=104))
        self.assertTrue(self.store.use_session(phone, now=104))
        tablet = self.store.create_session("Mein Tablet", now=105)
        listed = self.store.list_sessions(now=106)
        self.assertEqual(len(listed), 2)
        self.assertEqual(set(listed[0]), {"id", "label", "lastseen", "expires"})
        self.assertNotIn(phone, json.dumps(listed))
        other_station = PairingStore(self.directory, "AT" + "1" * 31, "a" * 64)
        self.assertFalse(other_station.use_session(phone, now=106))
        identifier = next(device["id"] for device in listed if device["label"] == "Mein Handy")
        self.assertTrue(self.store.revoke_session_id(identifier))
        self.assertFalse(self.store.use_session(phone, now=107))
        self.assertTrue(self.store.use_session(tablet, now=107))
        self.store.revoke_all()
        self.assertFalse(self.store.use_session(tablet, now=108))

    def test_cookie_flags_and_reject_duplicate_cookie_names_or_headers(self):
        token = "A" * 64
        header = session_cookie_header(token)
        for attribute in ("Secure", "HttpOnly", "SameSite=Strict", "Path=/", "Max-Age=" + str(SESSION_SECONDS)):
            self.assertIn(attribute, header)
        self.assertNotIn("Domain", header)
        headers = Message()
        headers["Cookie"] = "unrelated=1; " + SESSION_COOKIE + "=" + token
        self.assertEqual(session_cookie_value(headers), token)
        headers.replace_header("Cookie", SESSION_COOKIE + "=" + token + "; " + SESSION_COOKIE + "=" + token)
        with self.assertRaises(ValueError):
            session_cookie_value(headers)
        headers.replace_header("Cookie", SESSION_COOKIE + "=" + token)
        headers["Cookie"] = "unrelated=2"
        with self.assertRaises(ValueError):
            session_cookie_value(headers)
        self.assertIn("Max-Age=0", session_cookie_header())

    def test_expired_metadata_removed_by_use_or_list_without_new_login(self):
        for action in ("use", "list"):
            with self.subTest(operation=action):
                self.store.revoke_all()
                old = self.store.redeem(self.store.issue(now=100), now=101)
                expired = self.store.create_session("Mein Handy", now=102)
                active = self.store.create_session("Mein Tablet", now=200)
                now = 102 + SESSION_SECONDS
                if action == "use":
                    self.assertFalse(self.store.use_session(expired, now=now))
                else:
                    self.assertEqual(len(self.store.list_sessions(now=now)), 1)
                with self.store.connect() as db:
                    self.assertEqual(db.execute("SELECT count(*) FROM invitations").fetchone()[0], 0)
                    self.assertEqual(db.execute("SELECT count(*) FROM sessions").fetchone()[0], 1)
                    self.assertIsNone(db.execute("SELECT 1 FROM sessions WHERE digest=?", (digest(expired),)).fetchone())
                self.assertTrue(self.store.accepts(old))
                self.assertTrue(self.store.use_session(active, now=now))

    def test_cli_lists_only_public_device_information_and_revokes_one(self):
        token = self.store.create_session("Mein Handy")
        identifier = self.store.list_sessions()[0]["id"]
        config = {"meter": METER, "meter_id": "a" * 64}
        output = io.StringIO()
        with patch("start.data_home", return_value=self.directory), patch("start.read_config", return_value=config), \
                patch("sys.argv", ["pairing.py", "--list-tablets"]), contextlib.redirect_stdout(output):
            pairing_main()
        self.assertIn(identifier, output.getvalue())
        self.assertIn("Mein Handy", output.getvalue())
        self.assertNotIn(token, output.getvalue())
        self.assertNotIn(digest(token), output.getvalue())
        with patch("start.data_home", return_value=self.directory), patch("start.read_config", return_value=config), \
                patch("sys.argv", ["pairing.py", "--revoke-tablet", identifier]), contextlib.redirect_stdout(io.StringIO()):
            pairing_main()
        self.assertFalse(self.store.use_session(token))


class FixtureCollector:
    def snapshot(self, since=None):
        return {"meter": METER, "status": "waiting", "rows": [], "lastSeen": None}


class SessionGatewayTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        openssl = shutil.which("openssl")
        if not openssl and os.name == "nt":
            candidate = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/usr/bin/openssl.exe"
            if candidate.is_file():
                openssl = str(candidate)
        if not openssl:
            raise unittest.SkipTest("TLS-Testzertifikat erfordert openssl")
        cls.tls_temp = tempfile.TemporaryDirectory()
        cert, key = Path(cls.tls_temp.name) / "cert.pem", Path(cls.tls_temp.name) / "key.pem"
        subprocess.run([openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                        "-out", str(cert), "-keyout", str(key)], check=True, capture_output=True)
        cls.tls = tls_context(cert, key)
        cls.client_context = ssl.create_default_context(cafile=str(cert))

    @classmethod
    def tearDownClass(cls):
        cls.tls_temp.cleanup()

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = PairingStore(self.temp.name, METER, "a" * 64)
        self.server = Gateway(("127.0.0.1", 0), FixtureCollector(), {"meter": METER, "code": CODE}, pairing_store=self.store)
        self.server.socket = self.tls.wrap_socket(self.server.socket, server_side=True)
        self.server.secure = True
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()
        self.temp.cleanup()

    def request(self, endpoint, body=None, code=None, cookie=None, origin=None):
        host = "127.0.0.1:" + str(self.server.server_port)
        client = http.client.HTTPSConnection(host, context=self.client_context, timeout=3)
        try:
            headers = {"Origin": origin or "https://" + host, "Content-Type": "application/json"}
            if code is not None:
                headers["Authorization"] = "Bearer " + code
            if cookie is not None:
                headers["Cookie"] = cookie
            client.request("POST", "/api/reader/" + endpoint, json.dumps(body if body is not None else {}), headers)
            response = client.getresponse()
            return response.status, json.loads(response.read()), response.headers
        finally:
            client.close()

    def login(self, code=CODE, label="Mein Tablet"):
        status, body, headers = self.request("login", {"remember": True, "label": label}, code=code)
        self.assertEqual((status, body), (200, {"meter": METER, "session": True}))
        return headers["Set-Cookie"].split(";", 1)[0]

    def test_tls_cookie_login_restore_read_and_logout(self):
        cookie = self.login()
        for endpoint, body in (("session", {}), ("read", {"meter": METER})):
            status, response, headers = self.request(endpoint, body, cookie=cookie)
            self.assertEqual(status, 200)
            self.assertEqual(response["meter"], METER)
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertIn("HttpOnly", headers["Set-Cookie"])
            self.assertNotIn(cookie.split("=", 1)[1], json.dumps(response))
        self.assertEqual(self.request("read", {"meter": METER}, cookie=cookie, code="wrong")[0], 401)
        status, response, headers = self.request("logout", cookie=cookie)
        self.assertEqual((status, response), (200, {"session": False}))
        self.assertIn("Max-Age=0", headers["Set-Cookie"])
        self.assertEqual(self.request("session", cookie=cookie)[0], 401)
        self.assertEqual(self.request("logout", cookie=cookie)[0], 200)

    def test_qr_migration_is_acknowledged_and_other_device_survives_revoke(self):
        old = self.store.redeem(self.store.issue())
        phone_cookie = self.login(old, "Mein Handy")
        self.assertTrue(self.store.accepts(old))
        self.assertEqual(self.request("session", cookie=phone_cookie)[0], 200)
        self.assertFalse(self.store.accepts(old))
        tablet_cookie = self.login()
        phone = next(row for row in self.store.list_sessions() if row["label"] == "Mein Handy")
        self.store.revoke_session_id(phone["id"])
        self.assertEqual(self.request("session", cookie=phone_cookie)[0], 401)
        self.assertEqual(self.request("session", cookie=tablet_cookie)[0], 200)

    def test_origin_bad_cookie_expiry_and_opt_in_validation(self):
        cookie = self.login()
        self.assertEqual(self.request("session", cookie=cookie, origin="https://other.invalid")[0], 403)
        self.assertEqual(self.request("logout", cookie=cookie, origin="https://other.invalid")[0], 403)
        self.assertEqual(self.request("session", cookie=cookie + "; " + cookie)[0], 400)
        self.assertEqual(self.request("login", {"remember": False, "label": "Mein Handy"}, code=CODE)[0], 400)
        self.assertEqual(self.request("login", {"remember": True, "label": "untrusted label"}, code=CODE)[0], 400)
        with self.store.connect() as db:
            db.execute("UPDATE sessions SET expires=0")
        self.assertEqual(self.request("session", cookie=cookie)[0], 401)
        self.assertIn("Max-Age=0", self.request("logout", cookie=cookie)[2]["Set-Cookie"])

    def test_login_expected_household_rejected_before_cookie_or_session_creation(self):
        other = "AT" + "1" * 31
        base = {"remember": True, "label": "Mein Handy"}
        for meter, expected in ((other, 409), (True, 400), ("wrong", 400)):
            status, body, headers = self.request("login", {**base, "meter": meter}, code=CODE)
            self.assertEqual((status, body), (expected, {}))
            self.assertIsNone(headers.get("Set-Cookie"))
            self.assertEqual(self.store.list_sessions(), [])
        self.assertEqual(self.request("login", {**base, "meter": METER}, code=CODE)[0], 200)

    def test_plain_loopback_never_issues_or_accepts_session_cookie(self):
        with Gateway(("127.0.0.1", 0), FixtureCollector(), {"meter": METER, "code": CODE}, pairing_store=self.store) as plain:
            thread = threading.Thread(target=plain.serve_forever, kwargs={"poll_interval": .02})
            thread.start()
            try:
                host = "127.0.0.1:" + str(plain.server_port)
                for endpoint in ("login", "session", "logout"):
                    client = http.client.HTTPConnection(host, timeout=3)
                    try:
                        client.request("POST", "/api/reader/" + endpoint, "{}", {"Origin": "http://" + host, "Content-Type": "application/json", "Authorization": "Bearer " + CODE})
                        response = client.getresponse()
                        self.assertEqual(response.status, 426)
                        self.assertIsNone(response.headers.get("Set-Cookie"))
                        response.read()
                    finally:
                        client.close()
            finally:
                plain.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main()
