import http.client
import json
import threading
import unittest
from unittest.mock import MagicMock, patch

from bridge import (Acknowledgement, BridgeError, BridgeMessage, BridgeSimulation,
                    DAY_MS, DeviceStore, QUARTER_MS, SimulatedTransport)
from start import Gateway, main


ORIGIN = "http://127.0.0.1:8842"
CLIENT = "a" * 32
NOW = 1_798_761_600_000 // QUARTER_MS * QUARTER_MS


class DroppedAcknowledgementTransport(SimulatedTransport):
    def __init__(self):
        super().__init__()
        self.drop_kind = None

    def exchange(self, message, receiver, now):
        acknowledgement = super().exchange(message, receiver, now)
        return None if self.drop_kind == message.kind else acknowledgement


class BridgeModelTest(unittest.TestCase):
    def setUp(self):
        self.clock = [1000]
        self.transport = DroppedAcknowledgementTransport()
        self.simulation = BridgeSimulation(clock=lambda: self.clock[0], now_ms=NOW, transport=self.transport)

    def action(self, action, **kwargs):
        return self.simulation.action({"action": action, **kwargs}, ORIGIN)

    def pair(self):
        invitation = self.action("invite")["invitation"]
        return self.action("pair", invitation=invitation, client=CLIENT)

    def assert_error(self, code, action, **kwargs):
        with self.assertRaises(BridgeError) as caught:
            self.action(action, **kwargs)
        self.assertEqual(caught.exception.code, code)

    def test_initial_state_has_no_measurements_or_credentials(self):
        result = self.simulation.snapshot()
        self.assertFalse(result["paired"])
        self.assertEqual(result["hub"]["rows"], [])
        self.assertEqual(result["basement"]["rows"], 0)
        self.assertNotEqual(result["hub"]["id"], result["basement"]["id"])
        self.assertIsNot(self.simulation.hub.rows, self.simulation.basement.rows)
        invitation = self.action("invite")
        self.assertEqual(invitation["qrUrl"], ORIGIN + "/bridge.html#bruecke=" + invitation["invitation"])
        self.assertIn("<svg", invitation["qrSvg"])
        self.assertNotIn(invitation["invitation"], json.dumps(self.simulation.snapshot()))
        self.assertNotIn(invitation["invitation"], repr(self.simulation.invitation))

    def test_invitation_single_use_expiry_replacement_and_same_client_retry(self):
        first = self.action("invite")["invitation"]
        second = self.action("invite")["invitation"]
        self.assert_error("card-expired", "pair", invitation=first, client=CLIENT)
        paired = self.action("pair", invitation=second, client=CLIENT)
        self.assertTrue(paired["paired"])
        self.assertEqual(self.action("pair", invitation=second, client=CLIENT), paired)
        self.assert_error("card-used", "pair", invitation=second, client="b" * 32)
        self.clock[0] += 900
        self.assert_error("card-expired", "pair", invitation=second, client=CLIENT)

    def test_failed_connection_does_not_consume_card(self):
        invitation = self.action("invite")["invitation"]
        self.action("link", up=False)
        self.assert_error("basement-unreachable", "pair", invitation=invitation, client=CLIENT)
        self.action("link", up=True)
        self.assertTrue(self.action("pair", invitation=invitation, client=CLIENT)["paired"])

    def test_no_reading_until_explicit_advance_and_gap_when_basement_is_off(self):
        self.pair()
        self.clock[0] += 100000
        self.assertEqual(self.simulation.snapshot()["sequence"], 0)
        first = self.action("advance", quarters=1)
        self.assertEqual(first["hub"]["rows"][0]["time"], NOW)
        self.action("power", device="basement", on=False)
        self.action("advance", quarters=2)
        self.action("power", device="basement", on=True)
        second = self.action("advance", quarters=1)
        self.assertEqual([row["time"] for row in second["hub"]["rows"]], [NOW, NOW + 3 * QUARTER_MS])
        self.assertEqual(second["sequence"], 2)

    def test_buffering_and_catchup_without_duplicate_intervals(self):
        self.pair()
        self.action("advance", quarters=1)
        self.action("link", up=False)
        offline = self.action("advance", quarters=4)
        self.assertEqual((len(offline["hub"]["rows"]), offline["pendingRows"]), (1, 4))
        online = self.action("link", up=True)
        self.assertEqual((len(online["hub"]["rows"]), online["pendingRows"]), (5, 0))
        self.assertEqual(self.action("link", up=True), online)

    def test_powered_off_hub_recovers_buffered_rows(self):
        self.pair()
        self.action("power", device="hub", on=False)
        self.action("advance", quarters=3)
        self.assert_error("hub-offline", "retention", days=30)
        result = self.action("power", device="hub", on=True)
        self.assertEqual(len(result["hub"]["rows"]), 3)
        self.assertEqual(result["pendingRows"], 0)

    def test_lost_reading_acknowledgement_is_safe_to_retry(self):
        self.pair()
        self.transport.drop_kind = "interval"
        result = self.action("advance", quarters=2)
        self.assertEqual((result["pendingRows"], len(result["hub"]["rows"])), (2, 2))
        self.transport.drop_kind = None
        retried = self.action("link", up=True)
        self.assertEqual((retried["pendingRows"], len(retried["hub"]["rows"])), (0, 2))

    def test_acknowledgement_for_another_recipient_is_not_accepted(self):
        self.pair()
        with patch.object(self.transport, "exchange", return_value=Acknowledgement("other", "other", "interval-1")):
            waiting = self.action("advance", quarters=1)
        self.assertEqual(waiting["pendingRows"], 1)
        self.assertEqual(waiting["hub"]["rows"], [])
        self.assertEqual(self.action("link", up=True)["pendingRows"], 0)

    def test_retention_reaches_basement_only_after_acknowledged_contact(self):
        self.pair()
        old = {"sequence": 1, "time": NOW - 60 * DAY_MS, "kwh": 0.1}
        self.simulation.basement.accept(old)
        self.simulation.hub.accept(old)
        self.action("link", up=False)
        waiting = self.action("retention", days=30)
        self.assertTrue(waiting["policyPending"])
        self.assertEqual((waiting["hub"]["retentionDays"], waiting["basement"]["retentionDays"]), (30, 90))
        self.assertEqual((len(waiting["hub"]["rows"]), waiting["basement"]["rows"]), (0, 1))
        self.transport.drop_kind = "retention"
        self.assertTrue(self.action("link", up=True)["policyPending"])
        self.transport.drop_kind = None
        result = self.action("link", up=True)
        self.assertFalse(result["policyPending"])
        self.assertEqual(result["basement"]["rows"], 0)

    def test_expired_records_are_not_forwarded_after_reconnection(self):
        self.pair()
        self.action("link", up=False)
        self.simulation.basement.accept({"sequence": 1, "time": NOW - 91 * DAY_MS, "kwh": 0.1})
        result = self.action("link", up=True)
        self.assertEqual((result["basement"]["rows"], len(result["hub"]["rows"])), (0, 0))

    def test_erasure_waits_for_basement_and_does_not_resume_collection(self):
        self.pair()
        self.action("advance", quarters=2)
        self.action("link", up=False)
        confirmation = self.action("erase-prepare")["confirmation"]
        waiting = self.action("erase", confirmation=confirmation)
        self.assertEqual(waiting["deletion"], {"state": "waiting", "hubConfirmed": True, "basementConfirmed": False})
        self.assertEqual(waiting["hub"]["rows"], [])
        self.assertEqual(waiting["basement"]["rows"], 2)
        self.assertEqual(self.action("erase", confirmation=confirmation), waiting)
        self.action("advance", quarters=1)
        erased = self.action("link", up=True)
        self.assertEqual(erased["deletion"], {"state": "complete", "hubConfirmed": True, "basementConfirmed": True})
        self.assertEqual(erased["basement"]["rows"], 0)
        self.assertFalse(erased["paired"])
        self.assert_error("erasure-pending-or-complete", "advance", quarters=1)
        self.assert_error("erasure-pending-or-complete", "invite")

    def test_lost_erasure_ack_stays_waiting_and_retries_idempotently(self):
        self.pair()
        self.action("advance", quarters=2)
        self.transport.drop_kind = "erase"
        confirmation = self.action("erase-prepare")["confirmation"]
        result = self.action("erase", confirmation=confirmation)
        self.assertEqual(result["basement"]["rows"], 0)
        self.assertEqual(result["deletion"]["state"], "waiting")
        self.assertFalse(result["deletion"]["basementConfirmed"])
        self.transport.drop_kind = None
        self.assertEqual(self.action("link", up=True)["deletion"]["state"], "complete")

    def test_erasure_challenge_expires_without_deleting(self):
        self.pair()
        self.action("advance", quarters=1)
        confirmation = self.action("erase-prepare")["confirmation"]
        self.clock[0] += 120
        self.assert_error("confirmation-expired", "erase", confirmation=confirmation)
        self.assertEqual(self.simulation.snapshot()["basement"]["rows"], 1)

    def test_restart_creates_new_device_identity_and_invalidates_old_card(self):
        before = self.simulation.snapshot()
        invitation = self.action("invite")["invitation"]
        after = self.action("restart")
        self.assertNotEqual(before["basement"]["id"], after["basement"]["id"])
        self.assertNotEqual(before["hub"]["id"], after["hub"]["id"])
        self.assert_error("card-expired", "pair", invitation=invitation, client=CLIENT)

    def test_schema_rejects_unknown_fields_bounds_and_non_boolean_switches(self):
        invalid = [None, [], {}, {"action": "invite", "url": "https://example.test"},
                   {"action": "unknown"}, {"action": "advance", "quarters": True},
                   {"action": "advance", "quarters": 97}, {"action": "advance", "quarters": 0},
                   {"action": "power", "device": "other", "on": True},
                   {"action": "link", "up": 1}, {"action": "retention", "days": 31}]
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(BridgeError) as caught:
                self.simulation.action(value, ORIGIN)
            self.assertEqual(caught.exception.status, 400)
        with self.assertRaises(BridgeError) as caught:
            self.simulation.action({"action": "invite"}, "https://" + "x" * 100 + ".test")
        self.assertEqual(caught.exception.code, "station-address-too-long")

    def test_message_recipient_validation_and_sequence_conflict(self):
        device = DeviceStore("receiver", "Test")
        message = BridgeMessage("sender", "receiver", "interval-1", "interval", (1, NOW, 0.1))
        self.assertEqual(device.receive(message, NOW), Acknowledgement("receiver", "sender", "interval-1"))
        device.receive(message, NOW)
        self.assertEqual(len(device.rows), 1)
        with self.assertRaises(BridgeError):
            device.receive(BridgeMessage("sender", "other", "interval-1", "interval", (1, NOW, 0.1)), NOW)
        with self.assertRaises(BridgeError):
            device.receive(BridgeMessage("sender", "receiver", "interval-1", "interval", (1, NOW, 0.2)), NOW)
        with self.assertRaises(BridgeError):
            device.receive(BridgeMessage("sender", "receiver", "interval-2", "interval", (2, NOW, float("nan"))), NOW)


class BridgeGatewayTest(unittest.TestCase):
    def setUp(self):
        self.server = Gateway(("127.0.0.1", 0), bridge_simulation=BridgeSimulation(now_ms=NOW))
        self.host = "127.0.0.1:" + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def request(self, method="POST", path="/api/bridge/action", body=None, headers=None):
        connection = http.client.HTTPConnection(self.host, timeout=2)
        request_headers = {"Content-Type": "application/json", "Origin": "http://" + self.host, **(headers or {})}
        request_headers = {key: value for key, value in request_headers.items() if value is not None}
        try:
            connection.request(method, path, body=json.dumps(body) if method == "POST" else None, headers=request_headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read()), response.headers
        finally:
            connection.close()

    def test_end_to_end_and_no_real_reader(self):
        status, invite, headers = self.request(body={"action": "invite"})
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.request(body={"action": "pair", "invitation": invite["invitation"], "client": CLIENT})[0], 200)
        self.assertEqual(len(self.request(body={"action": "advance", "quarters": 1})[1]["hub"]["rows"]), 1)
        self.assertEqual(self.request("GET", "/api/reader")[1], {"available": False})
        self.assertEqual(self.request(path="/api/reader/read", body={})[0], 503)
        self.assertIsNone(self.server.privacy)
        self.assertIsNone(self.server.pairing_store)

    def test_origin_host_transport_and_exact_action_schema_enforced(self):
        for headers in ({"Origin": None}, {"Origin": "https://example.test"}, {"Host": "example.test"}):
            self.assertEqual(self.request(body={"action": "invite"}, headers=headers)[0], 403)
        self.assertEqual(self.request("GET", "/api/bridge/status", headers={"Host": "example.test"})[0], 403)
        self.assertEqual(self.request(body={"action": "invite", "extra": True})[0], 400)
        with patch("start.StaticApp.secure_enough", return_value=False):
            self.assertEqual(self.request("GET", "/api/bridge/status")[0], 426)
            self.assertEqual(self.request(body={"action": "invite"})[0], 426)

    def test_api_unavailable_outside_simulation(self):
        self.server.bridge_simulation = None
        self.assertEqual(self.request("GET", "/api/bridge/status")[0], 503)
        self.assertEqual(self.request(body={"action": "invite"})[0], 503)

    def test_second_server_cannot_claim_live_port(self):
        with self.assertRaises(OSError):
            with Gateway(self.server.server_address, bridge_simulation=BridgeSimulation()):
                self.fail("A second server claimed the active simulation port")
        self.assertEqual(self.request("GET", "/api/bridge/status")[0], 200)


class BridgeModeIsolationTest(unittest.TestCase):
    def test_simulation_never_resolves_household_path(self):
        server = MagicMock()
        server.server_port = 8842
        with patch("sys.argv", ["start.py", "--simulate-bridge", "--open", "--port", "8842"]), \
                patch("start.data_home", side_effect=AssertionError("real household path used")), \
                patch("start.read_config", side_effect=AssertionError("real configuration used")), \
                patch("start.Gateway", return_value=server) as gateway, patch("start.webbrowser.open") as browser:
            main()
        self.assertIsInstance(gateway.call_args.kwargs["bridge_simulation"], BridgeSimulation)
        self.assertNotIn("data_directory", gateway.call_args.kwargs)
        browser.assert_called_once_with(ORIGIN + "/bridge.html")

    def test_incompatible_modes_and_unencrypted_lan_rejected_before_path_access(self):
        for flags in (["--station"], ["--prepared"], ["--preview"], ["--tablet"], ["--setup-reader"],
                      ["--forget-reader"], ["--finish-erasure"], ["--lan", "192.168.1.10"]):
            with self.subTest(flags=flags), patch("sys.argv", ["start.py", "--simulate-bridge", *flags]), \
                    patch("start.data_home", side_effect=AssertionError("real household path used")), \
                    patch("sys.stderr"), self.assertRaises(SystemExit) as caught:
                main()
            self.assertEqual(caught.exception.code, 2)

    def test_gateway_refuses_simulation_combined_with_real_storage(self):
        for kwargs in ({"data_directory": "unused"}, {"config": {}}, {"collector": object()}, {"pairing_store": object()}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                Gateway(("127.0.0.1", 0), bridge_simulation=BridgeSimulation(), **kwargs)


if __name__ == "__main__":
    unittest.main()
