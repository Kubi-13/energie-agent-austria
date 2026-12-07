"""Owned loopback TLS listeners and invented auth only; no LAN or user profile."""
import concurrent.futures
from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
import unittest
from unittest import mock

from pairing import PairingStore
from start import Gateway

METER = "AT" + "0" * 31
CODE = "ABCDEFGHJKLM"


class Collector:
    def set_retention(self, days):
        self.days = days

    def close(self):
        pass

    def snapshot(self, since=None):
        return {"meter": METER, "status": "waiting", "rows": [], "lastSeen": None}


class GatewayTlsRateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        openssl = shutil.which("openssl")
        if not openssl and os.name == "nt":
            path = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Git/usr/bin/openssl.exe"
            openssl = str(path) if path.is_file() else None
        if not openssl:
            raise unittest.SkipTest("Owned TLS fixture requires installed openssl")
        cls.temp = tempfile.TemporaryDirectory(prefix="eaa-tls-regression-")
        root = Path(cls.temp.name).resolve()
        cert, key = root / "cert.pem", root / "key.pem"
        subprocess.run([openssl, "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                        "-out", str(cert), "-keyout", str(key)], check=True, capture_output=True)
        cls.context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        cls.context.minimum_version = ssl.TLSVersion.TLSv1_2
        cls.context.load_cert_chain(cert, key)
        cls.client_context = ssl.create_default_context(cafile=str(cert))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    @contextmanager
    def gateway(self, *, tls=False, pairing_store=None, directory=None, **settings):
        with Gateway(("127.0.0.1", 0), Collector(), {"meter": METER, "code": CODE},
                     pairing_store=pairing_store, data_directory=directory) as server:
            for name, value in settings.items():
                setattr(server, name, value)
            if tls:
                server.configure_tls(self.context)
            worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .01}, daemon=True)
            worker.start()
            try:
                yield server
            finally:
                server.shutdown()
                worker.join(2)
                self.assertFalse(worker.is_alive(), "Owned accept loop did not stop")

    def request(self, server, *, tls=False, token=CODE, endpoint="read", body=None, cookie=None, timeout=1,
                extra_headers=None):
        host = f"127.0.0.1:{server.server_port}"
        factory = http.client.HTTPSConnection if tls else http.client.HTTPConnection
        kwargs = {"context": self.client_context} if tls else {}
        client = factory("127.0.0.1", server.server_port, timeout=timeout, **kwargs)
        headers = {"Origin": ("https://" if tls else "http://") + host, "Content-Type": "application/json"}
        if token is not None:
            headers["Authorization"] = "Bearer " + token
        if cookie is not None:
            headers["Cookie"] = cookie
        headers.update(extra_headers or {})
        try:
            payload = {"meter": METER} if body is None else body
            client.request("POST", "/api/reader/" + endpoint, json.dumps(payload), headers)
            response = client.getresponse()
            return response.status, json.loads(response.read())
        finally:
            client.close()

    def wait_for_idle_workers(self, server, timeout=5):
        """Observe cleanup completion, including the pop/release interval.

        A vacant tracker alone is insufficient: a finishing worker releases its
        semaphore slot just after removing its entry. Probe all slots without
        blocking and always restore them before waiting or returning.
        """
        deadline = time.monotonic() + timeout
        wake = threading.Event()
        while True:
            acquired = 0
            ready = False
            try:
                with server._connection_lock:
                    if not server._connections:
                        while acquired < server.max_connections and server._worker_slots.acquire(blocking=False):
                            acquired += 1
                        ready = acquired == server.max_connections
            finally:
                for unused in range(acquired):
                    server._worker_slots.release()
            if ready:
                return
            remaining = deadline - time.monotonic()
            self.assertGreater(remaining, 0, "Owned TLS workers did not finish and release their slots")
            wake.wait(min(.01, remaining))

    def test_idle_tcp_peer_cannot_block_a_second_valid_https_client(self):
        with self.gateway(tls=True) as server:
            idle = socket.create_connection(server.server_address, timeout=1)
            try:
                status, body = self.request(server, tls=True, timeout=.6)
                self.assertEqual(status, 200)
                self.assertEqual(body["meter"], METER)
            finally:
                idle.close()

    def test_invalid_manual_guesses_do_not_lock_out_the_correct_code(self):
        with self.gateway() as server:
            for unused in range(10):
                self.assertEqual(self.request(server, token="wrong")[0], 401)
            self.assertEqual(self.request(server, token="wrong")[0], 429)
            self.assertEqual(self.request(server)[0], 200)

    def test_forwarded_headers_cannot_spoof_the_failure_bucket_peer(self):
        with self.gateway() as server:
            for number in range(10):
                self.assertEqual(self.request(server, token="wrong", extra_headers={"X-Forwarded-For": f"10.0.0.{number}"})[0], 401)
            self.assertEqual(self.request(server, token="wrong", extra_headers={"X-Forwarded-For": "10.1.1.1"})[0], 429)
            self.assertEqual(self.request(server)[0], 200)

    def test_valid_cookie_can_read_prepare_and_erase_own_fixture_after_all_failure_families_saturate(self):
        with tempfile.TemporaryDirectory(prefix="eaa-privacy-under-failures-") as temp:
            directory = Path(temp).resolve()
            store = PairingStore(directory, METER, "a" * 64)
            token = store.create_session("Mein Handy")
            cookie = "__Host-energie-session=" + token
            with self.gateway(tls=True, pairing_store=store, directory=directory) as server:
                for unused in range(11):
                    self.request(server, tls=True, token="wrong")
                    self.request(server, tls=True, token=None, endpoint="session", body={},
                                 cookie="__Host-energie-session=" + "D" * 64)
                    self.request(server, tls=True, token="0" * 32, endpoint="redeem", body={"device": "C" * 64})
                self.assertEqual(self.request(server, tls=True, token=None, cookie=cookie)[0], 200)
                self.assertEqual(self.request(server, tls=True, token=None, endpoint="privacy", cookie=cookie)[0], 200)
                status, prepared = self.request(server, tls=True, token=None, endpoint="erase/prepare", cookie=cookie)
                self.assertEqual(status, 200)
                status, erased = self.request(server, tls=True, token=None, endpoint="erase", cookie=cookie,
                                              body={"meter": METER, "confirmation": prepared["confirmation"]})
                self.assertEqual(status, 200)
                self.assertTrue(erased["erased"])
                self.assertFalse(store.path.exists())

    def test_partial_clienthello_closes_by_handshake_deadline(self):
        with self.gateway(tls=True, tls_handshake_timeout=.15) as server:
            client = socket.create_connection(server.server_address, timeout=1)
            try:
                client.sendall(b"\x16\x03\x01\x00\x40")
                client.settimeout(1)
                self.assertEqual(client.recv(1), b"")
                self.assertEqual(self.request(server, tls=True)[0], 200)
            finally:
                client.close()

    def test_malformed_tls_record_cannot_terminate_the_accept_loop(self):
        with self.gateway(tls=True) as server:
            client = socket.create_connection(server.server_address, timeout=1)
            try:
                client.sendall(b"not-a-tls-record")
                client.settimeout(1)
                try:
                    client.recv(1024)
                except ConnectionResetError:
                    pass
                self.assertEqual(self.request(server, tls=True)[0], 200)
            finally:
                client.close()

    def test_deadline_worker_start_failure_releases_its_connection_slot(self):
        with self.gateway() as server:
            with mock.patch("start.threading.Timer", side_effect=RuntimeError("invented timer start failure")):
                client = socket.create_connection(server.server_address, timeout=1)
                try:
                    client.settimeout(1)
                    self.assertEqual(client.recv(1), b"")
                finally:
                    client.close()
            self.assertEqual(self.request(server)[0], 200)

    def test_total_connection_lifetime_closes_http_without_finishing_headers(self):
        with self.gateway(connection_lifetime=.2) as server:
            client = socket.create_connection(server.server_address, timeout=1)
            try:
                client.sendall(b"GET / HTTP/1.1\r\nHost:")
                client.settimeout(1)
                self.assertEqual(client.recv(1), b"")
                self.assertEqual(self.request(server)[0], 200)
            finally:
                client.close()

    def test_worker_limit_closes_excess_connections_and_shutdown_unblocks_idle_tls(self):
        with self.gateway(tls=True, tls_handshake_timeout=.3) as server:
            clients = []
            try:
                for unused in range(server.max_connections + 2):
                    clients.append(socket.create_connection(server.server_address, timeout=1))
                self.assertLessEqual(len(server._connections), server.max_connections)
                clients[-1].settimeout(1)
                self.assertEqual(clients[-1].recv(1), b"")
                self.wait_for_idle_workers(server)
                server.tls_handshake_timeout = Gateway.tls_handshake_timeout
                # Exactly one valid request after observed recovery. Its client
                # budget covers the production handshake deadline; no retries.
                self.assertEqual(self.request(server, tls=True,
                                              timeout=Gateway.tls_handshake_timeout + 1)[0], 200)
                started = time.monotonic()
                server.shutdown()
                server.server_close()
                self.assertLess(time.monotonic() - started, 1)
            finally:
                for client in clients:
                    client.close()


class GatewayAuthBucketTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="eaa-auth-regression-")
        self.store = PairingStore(self.temp.name, METER, "a" * 64)
        self.server = Gateway(("127.0.0.1", 0), Collector(), {"meter": METER, "code": CODE}, pairing_store=self.store)

    def tearDown(self):
        self.server.server_close()
        self.temp.cleanup()

    def test_auth_families_and_valid_credentials_survive_unrelated_failure_saturation(self):
        session = self.store.create_session("Mein Handy")
        paired = self.store.redeem(self.store.issue())
        invitation = self.store.issue()
        for unused in range(10):
            self.assertEqual(self.server.authorize("wrong", peer="127.0.0.2"), 401)
        self.assertEqual(self.server.authorize("wrong", peer="127.0.0.2"), 429)
        self.assertEqual(self.server.authorize("wrong", peer="127.0.0.3"), 401)
        self.assertEqual(self.server.authorize(CODE, peer="127.0.0.2"), 200)
        self.assertEqual(self.server.authorize(paired, peer="127.0.0.2"), 200)
        self.assertEqual(self.server.authorize_session(session, peer="127.0.0.2"), 200)
        self.assertEqual(self.server.redeem_invitation("0"*32, METER, "C"*64, peer="127.0.0.2")[0], 410)
        for unused in range(10):
            self.server.authorize_session("D"*64, peer="127.0.0.2")
            self.server.redeem_invitation("0"*32, METER, "C"*64, peer="127.0.0.2")
        self.assertEqual(self.server.authorize_session(session, peer="127.0.0.2"), 200)
        self.assertEqual(self.server.redeem_invitation(invitation, METER, "C"*64, peer="127.0.0.2")[0], 200)

    def test_invalid_buckets_expire_and_do_not_accumulate_unbounded_peers(self):
        with mock.patch("start.time.monotonic", return_value=100):
            for unused in range(11):
                result = self.server.authorize("wrong", peer="127.0.0.2")
            self.assertEqual(result, 429)
        with mock.patch("start.time.monotonic", return_value=161):
            self.assertEqual(self.server.authorize("wrong", peer="127.0.0.2"), 401)
            for number in range(1000):
                self.server.authorize("wrong", peer=f"10.{number//256}.{number%256}.1")
            self.assertLessEqual(len(self.server.failure_buckets), self.server.max_failure_buckets)
            self.assertLessEqual(len(self.server.failures), self.server.max_aggregate_failures)
            self.assertEqual(self.server.authorize(CODE, peer="127.0.0.2"), 200)

    def test_concurrent_invalid_guesses_keep_authentication_and_memory_bounded(self):
        def attack(index):
            return self.server.authorize("wrong", peer="127.0.0.2")
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(attack, range(80)))
        self.assertEqual(results.count(401), 10)
        self.assertEqual(results.count(429), 70)
        self.assertEqual(self.server.authorize(CODE, peer="127.0.0.2"), 200)


class GatewayGracefulFinishTest(unittest.TestCase):
    def test_normal_drain_is_byte_and_deadline_bounded_and_only_half_closes_output(self):
        class Peer:
            def __init__(self):
                self.shutdown_modes = []
                self.bytes_read = 0
                self.closed = False
            def shutdown(self, mode):
                self.shutdown_modes.append(mode)
            def settimeout(self, timeout):
                self.timeout = timeout
            def recv(self, size):
                self.bytes_read += size
                return b"x" * size
            def close(self):
                self.closed = True
        peer = Peer()
        with mock.patch("start.time.monotonic", return_value=100):
            Gateway._finish_connection(peer)
        self.assertEqual(peer.bytes_read, 64 * 1024)
        self.assertEqual(peer.shutdown_modes, [socket.SHUT_WR])
        self.assertTrue(peer.closed)
        peer = Peer()
        with mock.patch("start.time.monotonic", side_effect=[100, 100.1, 100.3]):
            Gateway._finish_connection(peer)
        self.assertEqual(peer.bytes_read, 8192)
        self.assertTrue(peer.closed)

    def test_disabled_serial_profiles_fail_clearly_before_any_prompt(self):
        from start import choose_profile
        with mock.patch("start.supported_profiles", return_value=[]), mock.patch("builtins.input") as prompt:
            with self.assertRaisesRegex(ValueError, "Direktablesung.*nicht verfügbar"):
                choose_profile()
        prompt.assert_not_called()

    def test_invalid_provider_body_sequence_delivers_400_without_reset_or_retry(self):
        from wienernetze import WienerNetzeService
        credentials = {"clientId": "synthetic-client", "clientSecret": "synthetic-secret", "apiKey": "synthetic-key"}
        never_open_provider = mock.Mock(side_effect=AssertionError("No provider request is allowed in this test"))
        service = WienerNetzeService(client_factory=never_open_provider)
        with Gateway(("127.0.0.1", 0), wienernetze=service) as server:
            worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .01}, daemon=True)
            worker.start()
            try:
                host = f"127.0.0.1:{server.server_port}"
                cases = (({**credentials, "extra": True}, {}),
                         ({**credentials, "apiKey": "x" * 5000}, {}),
                         (credentials, {"Authorization": "Bearer test"}))
                # Each of the 225 requests must deliver its own complete error.
                # An exception fails its case; there are no retry semantics.
                for iteration in range(75):
                    for data, extra in cases:
                        with self.subTest(iteration=iteration, authorization=bool(extra)):
                            client = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=2)
                            try:
                                client.request("POST", "/api/wn/connect", json.dumps(data), {
                                    "Origin": "http://" + host, "Content-Type": "application/json", **extra})
                                with client.getresponse() as response:
                                    self.assertEqual(response.status, 400)
                                    self.assertIsInstance(json.loads(response.read()), dict)
                            finally:
                                client.close()
                never_open_provider.assert_not_called()
            finally:
                server.shutdown()
                worker.join(2)
                service.clear()


if __name__ == "__main__":
    unittest.main()
