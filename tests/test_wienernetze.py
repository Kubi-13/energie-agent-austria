"""Synthetic protocol fixtures; no real household credentials or external I/O."""
from copy import deepcopy
from datetime import datetime, timezone
import http.client
import json
import ssl
import threading
import unittest
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs

from start import Gateway, main
from wienernetze import (API_HOST, API_PATH, COOKIE_NAME, MAX_METERS, MAX_RESPONSE, SESSION_SECONDS,
                        TOKEN_HOST, TOKEN_PATH, WienerNetzeClient, WienerNetzeError,
                        WienerNetzeService, _json_request, normalize_day, previous_day)


METER = "AT" + "0" * 31
OTHER = "AT" + "1" * 31
CREDS = {"clientId": "synthetic-client", "clientSecret": "synthetic-secret", "apiKey": "synthetic-key"}
NOW = datetime(2026, 12, 2, 12, tzinfo=timezone.utc).timestamp()


def fixture(now=NOW, *, count=None, unit="WH"):
    day, begin, end = previous_day(now)
    expected = (end - begin) // 900000
    count = expected if count is None else count
    rows = [{"zeitVon": datetime.fromtimestamp((begin + i * 900000) / 1000, timezone.utc).isoformat(),
             "zeitBis": datetime.fromtimestamp((begin + (i + 1) * 900000) / 1000, timezone.utc).isoformat(),
             "messwert": 0 if i == 0 else 250, "qualitaet": "VAL"} for i in range(count)]
    return {"zaehlpunkt": METER, "zaehlwerke": [{"obisCode": "1-1:1.9.0", "einheit": unit, "messwerte": rows}]}


def metadata_fixture(identifier=METER, *, field="zaehlpunktnummer"):
    """Field-shaped synthetic metadata, not copied from a provider response.

    The names reflect the documented meter metadata shape. Every value is
    invented here; unrelated address/equipment metadata must not leave meters().
    Measurement responses intentionally retain the separate `zaehlpunkt` field.
    """
    return {field: identifier,
            "zaehlpunktname": "SYNTHETISCHER-ZAEHLPUNKT-NICHT-UEBERNEHMEN",
            "anlage": {"anlage": "SYNTHETISCHE-ANLAGE-4711", "sparte": "STROM-TEST", "typ": "BEZUG-TEST"},
            "geraet": {"equipmentnummer": "SYNTHETISCHES-EQUIPMENT-4711", "geraetenummer": "SYNTHETISCHES-GERAET-4711"},
            "idex": {"granularity": "QUARTER_HOUR", "displayLocked": False, "customerInterface": "SYNTHETISCHE-SCHNITTSTELLE"},
            "verbrauchsstelle": {"haus": "SYNTHETISCHES-HAUS", "hausnummer1": "47", "hausnummer2": "11",
                                 "land": "AT-TEST", "ort": "SYNTHETISCHER-ORT", "postleitzahl": "0000",
                                 "stockwerk": "TEST-STOCK", "strasse": "SYNTHETISCHE-STRASSE",
                                 "strasseZusatz": "NUR-TEST", "tuernummer": "TEST-TUER"}}


class MeterMetadataTest(unittest.TestCase):
    """Parser contract only: injected transport, no loopback or provider I/O."""

    def meters(self, payload):
        calls = []

        def transport(host, path, **kwargs):
            calls.append((host, path))
            if (host, path) == (TOKEN_HOST, TOKEN_PATH):
                return {"access_token": "synthetic-metadata-bearer", "expires_in": 300}
            self.assertEqual((host, path), (API_HOST, API_PATH + "zaehlpunkte?resultType=ALL"))
            return payload

        original = deepcopy(payload)
        client = WienerNetzeClient(CREDS, transport=transport, clock=lambda: NOW)
        try:
            with patch("wienernetze.http.client.HTTPSConnection", side_effect=AssertionError("External I/O forbidden")):
                result = client.meters()
            self.assertEqual(payload, original, "Metadata parsing must not mutate the supplied response")
            self.assertEqual(calls, [(TOKEN_HOST, TOKEN_PATH), (API_HOST, API_PATH + "zaehlpunkte?resultType=ALL")])
            return result
        finally:
            client.clear()

    def rejected(self, payload):
        with self.assertRaises(WienerNetzeError) as caught:
            self.meters(payload)
        self.assertEqual((caught.exception.code, caught.exception.status), ("unexpected-response", 502))

    def test_metadata_canonical_legacy_and_equal_aliases_in_all_accepted_shapes(self):
        for field in ("zaehlpunktnummer", "zaehlpunkt", "both"):
            point = metadata_fixture(field="zaehlpunktnummer" if field == "both" else field)
            if field == "both":
                point["zaehlpunkt"] = METER
            for shape, payload in (("single", point), ("list", [point]), ("wrapper", {"$rootArray": [point]})):
                with self.subTest(field=field, shape=shape):
                    result = self.meters(payload)
                    self.assertEqual(result, [{"id": METER, "label": "Zählpunkt …000000"}])
                    self.assertEqual(set(result[0]), {"id", "label"})
                    self.assertNotIn("SYNTHETISCH", json.dumps(result))
        result = self.meters([metadata_fixture(METER), metadata_fixture(OTHER, field="zaehlpunkt")])
        self.assertEqual(result, [{"id": METER, "label": "Zählpunkt …000000"}, {"id": OTHER, "label": "Zählpunkt …111111"}])

    def test_metadata_missing_invalid_alias_values_and_conflicts_fail_closed_in_every_shape(self):
        invalid = (None, True, 17, 1.5, {}, [], "", "at" + "0" * 31, "AT" + "0" * 30,
                   "AT" + "0" * 32, "AT" + "!" * 31, METER + " ", "../other")
        points = [{}]
        for value in invalid:
            points.extend(({"zaehlpunktnummer": value}, {"zaehlpunkt": value},
                           {"zaehlpunktnummer": METER, "zaehlpunkt": value},
                           {"zaehlpunktnummer": value, "zaehlpunkt": METER},
                           {"zaehlpunktnummer": value, "zaehlpunkt": value}))
        points.append({"zaehlpunktnummer": METER, "zaehlpunkt": OTHER})
        for index, point in enumerate(points):
            for shape, payload in (("single", point), ("list", [point]), ("wrapper", {"$rootArray": [point]})):
                with self.subTest(case=index, shape=shape):
                    self.rejected(payload)
        for payload in (None, False, 7, "not-a-meter", [None], [False], [7], ["not-a-meter"]):
            with self.subTest(top_type=type(payload).__name__):
                self.rejected(payload)

    def test_metadata_wrapper_is_exact_and_cannot_hide_a_point_or_nested_wrapper(self):
        for payload in ({"$rootArray": None}, {"$rootArray": {}}, {"$rootArray": metadata_fixture()},
                        {"$rootArray": "not-a-list"}, {"$rootArray": False}, {"$rootArray": ()},
                        {"$rootArray": [], "zaehlpunktnummer": METER},
                        {"$rootArray": [], "zaehlpunkt": METER},
                        {"$rootArray": [metadata_fixture()], "total": 1},
                        {"$rootArray": [], "data": []},
                        {"$rootArray": [{"$rootArray": [metadata_fixture()]}]},
                        [{"$rootArray": [metadata_fixture()]}],
                        {"data": [metadata_fixture()]}, {"meters": [metadata_fixture()]}):
            with self.subTest(payload=payload):
                self.rejected(payload)

    def test_metadata_empty_list_and_exact_empty_wrapper_are_empty_not_an_invented_point(self):
        self.assertEqual(self.meters([]), [])
        self.assertEqual(self.meters({"$rootArray": []}), [])
        self.rejected({})

    def test_metadata_size_limit_is_shared_by_single_list_and_wrapper(self):
        points = [metadata_fixture("AT" + str(index).zfill(31)) for index in range(MAX_METERS)]
        for shape in (lambda rows: rows, lambda rows: {"$rootArray": rows}):
            with self.subTest(shape=shape):
                result = self.meters(shape(points))
                self.assertEqual(len(result), MAX_METERS)
                self.assertEqual(len({point["id"] for point in result}), MAX_METERS)
                self.assertTrue(all(set(point) == {"id", "label"} for point in result))
                self.rejected(shape(points + [metadata_fixture("AT" + str(MAX_METERS).zfill(31))]))
        # A lower shared limit must also govern single-object responses: no
        # alternative envelope is permitted to bypass the common cardinality cap.
        with patch("wienernetze.MAX_METERS", 0):
            for payload in (metadata_fixture(), [metadata_fixture()], {"$rootArray": [metadata_fixture()]}):
                self.rejected(payload)

    def test_metadata_duplicate_detection_is_shared_across_aliases_and_envelopes(self):
        for fields in (("zaehlpunktnummer", "zaehlpunktnummer"), ("zaehlpunkt", "zaehlpunkt"),
                       ("zaehlpunktnummer", "zaehlpunkt"), ("zaehlpunkt", "zaehlpunktnummer")):
            points = [metadata_fixture(field=field) for field in fields]
            points[1]["zaehlpunktname"] = "ANDERER-SYNTHETISCHER-NAME-GLEICHE-ID"
            for shape, payload in (("list", points), ("wrapper", {"$rootArray": points})):
                with self.subTest(fields=fields, shape=shape):
                    self.rejected(payload)


class MetadataServiceFlowTest(unittest.TestCase):
    """Client/service integration with canonical metadata and synthetic rows."""

    def test_metadata_complete_confirmed_service_flow_and_disconnect_for_gaps_and_dst(self):
        for timestamp, expected, missing in (("2026-12-02T12:00:00+00:00", 96, False),
                                             ("2026-12-02T12:00:00+00:00", 96, True),
                                             ("2026-03-30T12:00:00+00:00", 92, False),
                                             ("2026-10-26T12:00:00+00:00", 100, True)):
            with self.subTest(timestamp=timestamp, missing=missing), \
                    patch("wienernetze.http.client.HTTPSConnection", side_effect=AssertionError("External I/O forbidden")):
                now = datetime.fromisoformat(timestamp).timestamp()
                calls, clients = [], []
                metadata = {"$rootArray": [metadata_fixture(METER), metadata_fixture(OTHER)]}
                measurements = fixture(now)
                self.assertIn("zaehlpunkt", measurements)
                self.assertNotIn("zaehlpunktnummer", measurements)
                if missing:
                    rows = measurements["zaehlwerke"][0]["messwerte"]
                    rows[1]["messwert"] = None
                    rows[2]["qualitaet"] = "EST"
                    del rows[4]

                def transport(host, path, **kwargs):
                    calls.append((host, path))
                    if (host, path) == (TOKEN_HOST, TOKEN_PATH):
                        return {"access_token": "synthetic-service-bearer", "expires_in": 300}
                    if (host, path) == (API_HOST, API_PATH + "zaehlpunkte?resultType=ALL"):
                        return deepcopy(metadata)
                    self.assertEqual(host, API_HOST)
                    self.assertTrue(path.startswith(API_PATH + "zaehlpunkte/" + METER + "/messwerte?"))
                    return deepcopy(measurements)

                def client_factory(credentials):
                    client = WienerNetzeClient(credentials, transport=transport, clock=lambda: now)
                    clients.append(client)
                    return client

                service = WienerNetzeService(client_factory=client_factory, clock=lambda: now)
                connected, token = service.action("connect", CREDS)
                self.assertTrue(connected["connected"])
                self.assertEqual([point["id"] for point in connected["meters"]], [METER, OTHER])
                self.assertIsNone(connected["selectedMeterId"])
                self.assertIsNone(connected["day"])
                self.assertEqual(len(calls), 2)
                with self.assertRaises(WienerNetzeError) as caught:
                    service.action("sync", {}, token)
                self.assertEqual((caught.exception.code, caught.exception.status), ("select-meter", 409))
                self.assertEqual(len(calls), 2, "No values may be fetched before explicit meter selection")
                with self.assertRaises(WienerNetzeError):
                    service.action("select", {"meterId": METER})
                self.assertIsNone(service.snapshot()["selectedMeterId"])
                selected, _ = service.action("select", {"meterId": METER}, token)
                self.assertEqual(selected["selectedMeterId"], METER)
                self.assertIsNone(selected["day"])
                synced, _ = service.action("sync", {}, token)
                day = synced["day"]
                self.assertEqual(len(calls), 3)
                self.assertEqual(day["expectedIntervals"], expected)
                self.assertEqual(day["end"] - day["start"], expected * 900000)
                self.assertEqual(day["intervals"][0]["kwh"], 0, "A measured zero remains a real reading")
                self.assertEqual(day["receivedIntervals"], expected - (2 if missing else 0))
                self.assertEqual(day["missingIntervals"], 2 if missing else 0)
                self.assertEqual(day["complete"], not missing)
                self.assertEqual(set(day["intervals"][0]), {"start", "end", "kwh", "quality"})
                if missing:
                    self.assertEqual(day["intervals"][1]["quality"], "unknown")
                    self.assertNotIn(day["start"] + 900000, [row["start"] for row in day["intervals"]])
                    self.assertNotIn(day["start"] + 4 * 900000, [row["start"] for row in day["intervals"]])
                else:
                    self.assertTrue(all(row["quality"] == "measured" for row in day["intervals"]))
                self.assertEqual(service.snapshot(), synced)
                self.assertEqual(service.action("session", {}, token)[0], synced)
                serialized = json.dumps(synced)
                for forbidden in ("SYNTHETISCH", "verbrauchsstelle", "anlage", "geraet", "idex",
                                  "clientSecret", "apiKey", "synthetic-secret", "synthetic-key", "synthetic-service-bearer", token):
                    self.assertNotIn(forbidden, serialized)
                disconnected, cleared_cookie = service.action("disconnect", {}, token)
                self.assertFalse(disconnected["connected"])
                self.assertEqual(disconnected["meters"], [])
                self.assertIsNone(disconnected["selectedMeterId"])
                self.assertIsNone(disconnected["day"])
                self.assertIsNone(disconnected["sessionExpiresAt"])
                self.assertEqual(cleared_cookie, "")
                self.assertEqual(clients[0].credentials, {})
                self.assertIsNone(clients[0].token)
                self.assertIsNone(service.session_digest)
                with self.assertRaises(WienerNetzeError):
                    service.action("session", {}, token)
                self.assertEqual(len(calls), 3)


class ProtocolTest(unittest.TestCase):
    def test_exact_token_and_api_protocol_and_cache(self):
        calls = []
        def transport(host, path, **kwargs):
            calls.append((host, path, kwargs))
            if host == TOKEN_HOST:
                return {"access_token": "test-bearer", "expires_in": 300}
            if "/messwerte?" in path:
                return fixture()
            return [{"zaehlpunkt": METER, "name": "Ignored private address"}]
        client = WienerNetzeClient(CREDS, transport=transport, clock=lambda: NOW)
        self.assertEqual(client.meters(), [{"id": METER, "label": "Zählpunkt …000000"}])
        day = client.yesterday(METER, NOW)
        self.assertTrue(day["complete"])
        self.assertEqual(day["intervals"][0]["kwh"], 0)
        self.assertEqual(day["intervals"][1]["kwh"], 0.25)
        self.assertEqual(len(calls), 3)
        self.assertEqual(calls[0][:2], (TOKEN_HOST, TOKEN_PATH))
        self.assertEqual(parse_qs(calls[0][2]["body"].decode()), {
            "grant_type": ["client_credentials"], "client_id": [CREDS["clientId"]], "client_secret": [CREDS["clientSecret"]]})
        self.assertEqual(calls[1][1], API_PATH + "zaehlpunkte?resultType=ALL")
        self.assertEqual(calls[1][2]["headers"], {"Authorization": "Bearer test-bearer", "x-Gateway-APIKey": CREDS["apiKey"]})
        self.assertEqual(parse_qs(calls[2][1].split("?")[1]), {
            "wertetyp": ["QUARTER_HOUR"], "datumVon": ["2026-11-30"], "datumBis": ["2026-12-02"]})
        client.clear()
        self.assertEqual(client.credentials, {})
        self.assertIsNone(client.token)

    def test_token_refresh_is_bounded_after_unauthorized(self):
        requests = []
        def transport(host, path, **kwargs):
            requests.append(host)
            if host == TOKEN_HOST:
                return {"access_token": "test", "expires_in": 300}
            raise WienerNetzeError("credentials-rejected", 401)
        with self.assertRaises(WienerNetzeError):
            WienerNetzeClient(CREDS, transport=transport).meters()
        self.assertEqual(requests, [TOKEN_HOST, API_HOST])

    def test_bad_credentials_or_meter_ids_never_reach_network(self):
        transport = MagicMock()
        for data in ({}, {**CREDS, "endpoint": "http://example.test"}, {**CREDS, "apiKey": "a\r\nb"}):
            with self.assertRaises(WienerNetzeError):
                WienerNetzeClient(data, transport=transport)
        client = WienerNetzeClient(CREDS, transport=transport)
        with self.assertRaises(WienerNetzeError):
            client.yesterday("../other?secret=1", NOW)
        transport.assert_not_called()

    def test_vienna_midnight_and_dst_independent_of_host_zone(self):
        for timestamp, date, expected in (("2026-03-30T12:00:00+00:00", "2026-03-29", 92),
                                          ("2026-10-26T12:00:00+00:00", "2026-10-25", 100),
                                          ("2026-12-01T23:10:00+00:00", "2026-12-01", 96)):
            now = datetime.fromisoformat(timestamp).timestamp()
            with self.subTest(timestamp=timestamp):
                day, start, end = previous_day(now)
                self.assertEqual(day.isoformat(), date)
                self.assertEqual((end - start) // 900000, expected)
                result = normalize_day(fixture(now), METER, date, start, end)
                self.assertTrue(result["complete"])
                self.assertEqual(result["expectedIntervals"], expected)

    def test_missing_unknown_and_export_are_not_invented_measured_import(self):
        day, start, end = previous_day(NOW)
        packet = fixture(count=3)
        rows = packet["zaehlwerke"][0]["messwerte"]
        rows[1]["messwert"] = None
        rows[2]["qualitaet"] = "EST"
        packet["zaehlwerke"].append({"obisCode": "1-1:2.9.0", "einheit": "WH", "messwerte": rows})
        result = normalize_day(packet, METER, day.isoformat(), start, end)
        self.assertEqual(result["receivedIntervals"], 2)
        self.assertEqual(result["missingIntervals"], 94)
        self.assertFalse(result["complete"])
        self.assertEqual([x["quality"] for x in result["intervals"]], ["measured", "unknown"])

    def test_malformed_data_duplicates_wrong_meter_and_daily_values_fail_closed(self):
        day, start, end = previous_day(NOW)
        mutations = [lambda p: p.update(zaehlpunkt=OTHER),
                     lambda p: p["zaehlwerke"][0].update(einheit="KW"),
                     lambda p: p["zaehlwerke"][0]["messwerte"][0].update(messwert=float("nan")),
                     lambda p: p["zaehlwerke"][0]["messwerte"][0].update(messwert=True),
                     lambda p: p["zaehlwerke"][0]["messwerte"][0].update(zeitVon="2026-12-01T00:00:00"),
                     lambda p: p["zaehlwerke"][0]["messwerte"][0].update(zeitBis="2026-12-02T00:00:00+01:00"),
                     lambda p: p["zaehlwerke"].append(p["zaehlwerke"][0]),
                     lambda p: p["zaehlwerke"][0]["messwerte"].append({**p["zaehlwerke"][0]["messwerte"][0], "messwert": 1})]
        for mutate in mutations:
            with self.subTest(mutation=mutate):
                packet = fixture(count=1)
                mutate(packet)
                with self.assertRaises(WienerNetzeError):
                    normalize_day(packet, METER, day.isoformat(), start, end)

    def test_provider_inclusive_end_and_identical_duplicates_filtered(self):
        day, start, end = previous_day(NOW)
        packet = fixture(count=97)
        packet["zaehlwerke"][0]["messwerte"].append(packet["zaehlwerke"][0]["messwerte"][0])
        result = normalize_day(packet, METER, day.isoformat(), start, end)
        self.assertEqual(result["receivedIntervals"], 96)
        self.assertTrue(result["complete"])


class TransportTest(unittest.TestCase):
    def response(self, status=200, payload=b"{}", headers=None):
        response = MagicMock()
        response.status = status
        values = {"Content-Type": "application/json", **(headers or {})}
        response.getheader.side_effect = lambda name, default=None: values.get(name, default)
        response.read1.side_effect = [payload, b""]
        return response

    def request(self, response):
        with patch("wienernetze.http.client.HTTPSConnection") as factory:
            factory.return_value.getresponse.return_value = response
            result = _json_request(API_HOST, API_PATH + "zaehlpunkte?resultType=ALL")
            context = factory.call_args.kwargs["context"]
            self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
            self.assertTrue(context.check_hostname)
            self.assertEqual(factory.call_args.kwargs["timeout"], 10)
            factory.return_value.close.assert_called_once()
            return result

    def test_verified_tls_json_success(self):
        self.assertEqual(self.request(self.response(payload=b'{"ok":true}')), {"ok": True})

    def test_redirect_rate_limit_and_error_bodies_never_exposed(self):
        for status, code in ((302, "provider-unavailable"), (401, "credentials-rejected"),
                             (403, "access-not-approved"), (429, "provider-rate-limit"), (500, "provider-unavailable")):
            response = self.response(status, payload=b"PRIVATE PROVIDER ERROR")
            with self.subTest(status=status), self.assertRaises(WienerNetzeError) as caught:
                self.request(response)
            self.assertEqual(str(caught.exception), code)
            response.read1.assert_not_called()

    def test_response_caps_content_type_and_nonfinite_json(self):
        for response in (self.response(headers={"Content-Length": str(MAX_RESPONSE + 1)}),
                         self.response(headers={"Content-Type": "text/html"}),
                         self.response(headers={"Content-Encoding": "gzip"}),
                         self.response(payload=b'{"value":NaN}'),
                         self.response(payload=b"not-json")):
            with self.assertRaises(WienerNetzeError):
                self.request(response)
        response = self.response()
        response.read1.side_effect = None
        response.read1.return_value = b"x" * 8192
        with self.assertRaises(WienerNetzeError):
            self.request(response)

    def test_arbitrary_hosts_paths_and_unencrypted_targets_rejected(self):
        with patch("wienernetze.http.client.HTTPSConnection") as factory:
            for host, path in (("example.test", TOKEN_PATH), (TOKEN_HOST, "/other"), (API_HOST, "/other")):
                with self.assertRaises(WienerNetzeError):
                    _json_request(host, path)
            factory.assert_not_called()


class FakeClient:
    def __init__(self, credentials):
        self.credentials = dict(credentials)
        self.calls = 0
    def meters(self):
        return [{"id": METER, "label": "Testzählpunkt"}]
    def yesterday(self, meter, now):
        self.calls += 1
        day, start, end = previous_day(now)
        return normalize_day(fixture(now), meter, day.isoformat(), start, end)
    def clear(self):
        self.credentials.clear()


class ServiceTest(unittest.TestCase):
    def setUp(self):
        self.clock = [NOW]
        self.service = WienerNetzeService(client_factory=FakeClient, clock=lambda: self.clock[0])

    def test_connection_session_sync_cooldown_and_complete_erasure(self):
        snapshot, token = self.service.action("connect", CREDS)
        self.assertEqual(snapshot["selectedMeterId"], METER)
        self.assertEqual(snapshot["sessionExpiresAt"], int((NOW + SESSION_SECONDS) * 1000))
        self.assertNotIn("clientSecret", json.dumps(snapshot))
        self.assertNotIn(token, json.dumps(snapshot))
        with self.assertRaises(WienerNetzeError) as caught:
            self.service.action("session", {})
        self.assertEqual(caught.exception.status, 401)
        snapshot, _ = self.service.action("sync", {}, token)
        self.assertTrue(snapshot["day"]["complete"])
        with self.assertRaises(WienerNetzeError) as caught:
            self.service.action("sync", {}, token)
        self.assertEqual(caught.exception.status, 429)
        self.assertEqual(self.service.client.calls, 1)
        client = self.service.client
        self.assertFalse(self.service.action("disconnect", {}, token)[0]["connected"])
        self.assertEqual(client.credentials, {})
        self.assertIsNone(self.service.day)
        self.assertIsNone(self.service.session_digest)
        self.assertIsNone(self.service.snapshot()["sessionExpiresAt"])

    def test_no_session_takeover_and_no_unauthorized_disconnect(self):
        _, token = self.service.action("connect", CREDS)
        for action, data in (("connect", CREDS), ("disconnect", {}), ("select", {"meterId": OTHER})):
            with self.assertRaises(WienerNetzeError):
                self.service.action(action, data)
        self.assertTrue(self.service.action("session", {}, token)[0]["connected"])

    def test_session_and_credentials_expire_after_30_days_without_activity_extension(self):
        _, token = self.service.action("connect", CREDS)
        client = self.service.client
        self.clock[0] += SESSION_SECONDS - 1
        self.service.action("session", {}, token)
        self.clock[0] += 1
        self.assertFalse(self.service.status()["connected"])
        self.assertEqual(client.credentials, {})
        with self.assertRaises(WienerNetzeError):
            self.service.action("session", {}, token)

    def test_failed_connect_clears_client_and_is_rate_limited(self):
        client = FakeClient(CREDS)
        client.meters = MagicMock(side_effect=WienerNetzeError("access-not-approved", 403))
        self.service.client_factory = lambda _: client
        with self.assertRaises(WienerNetzeError):
            self.service.action("connect", CREDS)
        self.assertEqual(client.credentials, {})
        with self.assertRaises(WienerNetzeError) as caught:
            self.service.action("connect", CREDS)
        self.assertEqual(caught.exception.status, 429)
        self.assertFalse(self.service.status()["connected"])


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.service = WienerNetzeService(client_factory=FakeClient, clock=lambda: NOW)
        self.server = Gateway(("127.0.0.1", 0), wienernetze=self.service)
        self.host = "127.0.0.1:" + str(self.server.server_port)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01})
        self.thread.start()
        self.cookie = None

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def request(self, action="status", body=None, headers=None, method=None):
        method = method or ("GET" if action == "status" else "POST")
        connection = http.client.HTTPConnection(self.host, timeout=2)
        request_headers = {"Origin": "http://" + self.host, "Content-Type": "application/json"}
        if self.cookie:
            request_headers["Cookie"] = self.cookie
        request_headers.update(headers or {})
        request_headers = {key: value for key, value in request_headers.items() if value is not None}
        try:
            connection.request(method, "/api/wn/" + action, body=json.dumps(body) if method == "POST" else None, headers=request_headers)
            response = connection.getresponse()
            raw = response.read()
            return response.status, json.loads(raw) if response.getheader("Content-Type", "").startswith("application/json") else raw, response.headers
        finally:
            connection.close()

    def connect(self):
        status, snapshot, headers = self.request("connect", CREDS)
        self.assertEqual(status, 200)
        self.cookie = headers["Set-Cookie"].split(";", 1)[0]
        return snapshot, headers

    def test_cookie_authenticated_flow_and_public_status_privacy(self):
        self.assertEqual(self.request()[1], {"available": True, "connected": False})
        snapshot, headers = self.connect()
        self.assertIn("HttpOnly", headers["Set-Cookie"])
        self.assertIn("SameSite=Strict", headers["Set-Cookie"])
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.request()[1], {"available": True, "connected": True})
        self.assertEqual(self.request("session", {}, headers={"Cookie": None})[0], 401)
        self.assertEqual(self.request("sync", {})[1]["day"]["date"], "2026-12-01")
        self.assertEqual(self.request("session", {})[1]["meters"], snapshot["meters"])
        self.assertEqual(self.request("session", method="GET")[0], 404)
        status, payload, headers = self.request("disconnect", {})
        self.assertEqual(status, 200)
        self.assertFalse(payload["connected"])
        self.assertIn("Max-Age=0", headers["Set-Cookie"])
        self.assertEqual(self.request("session", {})[0], 401)

    def test_wrong_origin_host_no_origin_and_unencrypted_lan_blocked(self):
        for headers in ({"Origin": None}, {"Origin": "https://example.test"}, {"Host": "example.test"}):
            self.assertEqual(self.request("connect", CREDS, headers=headers)[0], 403)
        with patch("start.StaticApp.secure_enough", return_value=False):
            self.assertEqual(self.request("connect", CREDS)[0], 426)
            self.assertEqual(self.request()[0], 426)
        self.assertFalse(self.service.status()["connected"])

    def test_secure_cookie_only_on_https_and_memory_mode_isolated(self):
        self.server.secure = True
        status, _, headers = self.request("connect", CREDS, headers={"Origin": "https://" + self.host})
        self.assertEqual(status, 200)
        self.assertIn("; Secure", headers["Set-Cookie"])
        self.assertIsNone(self.server.privacy)
        self.assertIsNone(self.server.collector)
        self.assertIsNone(self.server.pairing_store)

    def test_body_bounds_wrong_cookie_and_endpoint_schema(self):
        self.assertEqual(self.request("connect", {**CREDS, "extra": True})[0], 400)
        self.assertEqual(self.request("connect", {**CREDS, "apiKey": "x" * 5000})[0], 400)
        self.assertEqual(self.request("connect", CREDS, headers={"Authorization": "Bearer test"})[0], 400)
        self.connect()
        self.assertEqual(self.request("session", {}, headers={"Cookie": COOKIE_NAME + "=bad"})[0], 400)
        self.assertEqual(self.request("sync", {"url": "http://example.test"})[0], 400)


class ModeTest(unittest.TestCase):
    def test_no_station_path_access_and_url(self):
        server = MagicMock()
        server.server_port = 8845
        with patch("sys.argv", ["start.py", "--wienernetze", "--open", "--port", "8845"]), \
                patch("start.data_home", side_effect=AssertionError("real household path used")), \
                patch("start.Gateway", return_value=server) as gateway, patch("start.webbrowser.open") as browser:
            main()
        self.assertIsInstance(gateway.call_args.kwargs["wienernetze"], WienerNetzeService)
        self.assertNotIn("data_directory", gateway.call_args.kwargs)
        browser.assert_called_once_with("http://127.0.0.1:8845/day.html")

    def test_incompatible_modes_and_unencrypted_lan_refused(self):
        for flags in (["--station"], ["--prepared"], ["--preview"], ["--tablet"], ["--setup-reader"],
                      ["--forget-reader"], ["--finish-erasure"], ["--simulate-bridge"], ["--lan", "192.168.1.10"]):
            with self.subTest(flags=flags), patch("sys.argv", ["start.py", "--wienernetze", *flags]), \
                    patch("start.data_home", side_effect=AssertionError("real household path used")), \
                    patch("sys.stderr"), self.assertRaises(SystemExit) as caught:
                main()
            self.assertEqual(caught.exception.code, 2)

    def test_cannot_mix_api_state_and_station_or_simulation(self):
        for kwargs in ({"data_directory": "unused"}, {"config": {}}, {"collector": object()},
                       {"pairing_store": object()}, {"bridge_simulation": object()}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                Gateway(("127.0.0.1", 0), wienernetze=WienerNetzeService(), **kwargs)


if __name__ == "__main__":
    unittest.main()
