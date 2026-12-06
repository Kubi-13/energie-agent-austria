import concurrent.futures
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from pairing import PairingStore, base_address, card_document
from start import Gateway

METER = "AT" + "0" * 31
OTHER = "AT" + "1" * 31


class PairingTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.directory = Path(self.temp.name)
        self.store = PairingStore(self.directory, METER, "a" * 64)

    def tearDown(self):
        self.temp.cleanup()

    def test_once_only_expiry_restart_and_revocation(self):
        expired = self.store.issue(now=100)
        self.assertIsNone(self.store.redeem(expired, now=1000))
        invitation = self.store.issue(now=200)
        self.assertFalse(self.store.accepts(invitation))
        with self.assertRaises(ValueError):
            self.store.redeem(invitation, now=201, expected_meter=OTHER)
        device = self.store.redeem(invitation, now=202, expected_meter=METER)
        self.assertTrue(self.store.accepts(device))
        self.assertIsNone(self.store.redeem(invitation, now=203))
        restarted = PairingStore(self.directory, METER, "a" * 64)
        self.assertTrue(restarted.accepts(device))
        rebound = PairingStore(self.directory, OTHER, "a" * 64)
        self.assertFalse(rebound.accepts(device))
        content = self.store.path.read_bytes()
        self.assertNotIn(invitation.encode(), content)
        self.assertNotIn(device.encode(), content)
        restarted.revoke_all()
        self.assertFalse(self.store.accepts(device))

    def test_concurrent_redemption_only_one_device_and_new_card_invalidates_old(self):
        first = self.store.issue()
        second = self.store.issue()
        self.assertIsNone(self.store.redeem(first))
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda unused: self.store.redeem(second), range(4)))
        self.assertEqual(len([value for value in results if value]), 1)

    def test_lost_response_retry_uses_same_device_and_does_not_consume_slots(self):
        invitation = self.store.issue(now=100)
        device = "D" * 64
        for unused in range(10):
            self.assertEqual(self.store.redeem(invitation, now=101, device=device), device)
        self.assertIsNone(self.store.redeem(invitation, now=102, device="E" * 64))
        with self.store.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM devices").fetchone()[0], 1)

    def test_limits_and_invalid_inputs(self):
        for invalid in [None, "", "x" * 32, "A" * 32, "0" * 33]:
            self.assertIsNone(self.store.redeem(invalid))
        for unused in range(8):
            self.assertIsNotNone(self.store.redeem(self.store.issue()))
        with self.assertRaises(ValueError):
            self.store.redeem(self.store.issue())
        self.store.revoke_all()
        self.assertIsNotNone(self.store.redeem(self.store.issue()))

    def test_card_is_local_and_rejects_unsafe_addresses_or_overflow(self):
        address = "https://192.168.1.50:8765/"
        token = "0" * 32
        card = card_document(address, token)
        self.assertIn("<svg", card)
        self.assertIn(address + "#koppeln=" + token, card)
        self.assertNotIn("<script", card)
        for invalid in ["http://192.168.1.50/", "https://user:pass@station.local/", "https://station.local/?code=x",
                        "https://station.local/#x", "https://station.local/file", "https://station.local:99999/"]:
            with self.assertRaises(ValueError):
                base_address(invalid)
        with self.assertRaises(ValueError):
            card_document("https://" + "a" * 90 + ".local/", token)


class FixtureCollector:
    def snapshot(self, since=None):
        return {"meter": METER, "status": "waiting", "rows": [], "lastSeen": None}


class PairingGatewayTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = PairingStore(self.temp.name, METER, "a" * 64)
        self.server = Gateway(("127.0.0.1", 0), FixtureCollector(), {"meter": METER, "code": "ABCDEFGHJKLM"}, pairing_store=self.store)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()
        self.temp.cleanup()

    def request(self, token, endpoint="redeem", body=None, origin=None):
        host = "127.0.0.1:" + str(self.server.server_port)
        client = http.client.HTTPConnection(host, timeout=3)
        try:
            payload = {} if body is None else body.copy()
            if endpoint == "redeem":
                payload.setdefault("device", "C" * 64)
            client.request("POST", "/api/reader/" + endpoint, json.dumps(payload), {
                "Authorization": "Bearer " + token, "Origin": origin or "http://" + host, "Content-Type": "application/json"})
            response = client.getresponse()
            return response.status, json.loads(response.read()), response.headers
        finally:
            client.close()

    def test_qr_exchange_access_restart_replay_and_revoke(self):
        invitation = self.store.issue()
        self.assertEqual(self.request(invitation, origin="https://other.invalid")[0], 403)
        self.assertEqual(self.request(invitation, body={"meter": OTHER})[0], 409)
        self.assertEqual(self.request(invitation, body={"meter": True})[0], 400)
        status, paired, headers = self.request(invitation, body={"meter": METER})
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(paired["meter"], METER)
        self.assertEqual(self.request(invitation)[0], 200)
        self.assertEqual(self.request(invitation, body={"device": "D" * 64})[0], 410)
        self.assertEqual(self.request(paired["code"], "read", {"meter": METER})[1]["rows"], [])
        self.server.pairing_store = PairingStore(self.temp.name, METER, "a" * 64)
        self.assertEqual(self.request(paired["code"], "read", {"meter": METER})[0], 200)
        self.store.revoke_all()
        self.assertEqual(self.request(paired["code"], "read", {"meter": METER})[0], 401)

    def test_wrong_invitation_is_rate_limited(self):
        for unused in range(10):
            self.assertEqual(self.request("0" * 32)[0], 410)
        self.assertEqual(self.request("0" * 32)[0], 429)
        self.assertEqual(self.request(self.store.issue())[0], 200)


if __name__ == "__main__":
    unittest.main()
