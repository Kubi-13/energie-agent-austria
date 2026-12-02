import hashlib
from contextlib import closing
import io
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from collector import Collector, DAY_MS
from pairing import PairingStore
from start import Gateway, main
from station_privacy import StationPrivacy, RESET_FILE
from tests import test_sessions as session_tests

METER, CODE = session_tests.METER, session_tests.CODE


def db_path(directory, marker="a"):
    return Path(directory) / ("direkt-" + marker * 64 + ".sqlite3")


class RetentionTest(unittest.TestCase):
    def test_exact_cutoff_disconnected_reader_restart_and_shorter_policy(self):
        now = time.time_ns() // 1_000_000
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            path = db_path(directory)
            collector = Collector(path, METER, lambda: (_ for _ in ()).throw(OSError()), retention_days=90)
            with collector._db:
                collector._db.executemany("INSERT INTO intervals VALUES (?,1)", [(now - 90 * DAY_MS - 1,), (now - 90 * DAY_MS,), (now - 30 * DAY_MS,)])
            with patch("collector.time.time_ns", return_value=now * 1_000_000):
                collector.poll_once()
                self.assertEqual(len(collector.snapshot()["rows"]), 2)
                collector.set_retention(30)
                self.assertEqual(collector.snapshot()["rows"], [{"time": now - 30 * DAY_MS, "kwh": 1.0}])
            collector.close()
            with patch("collector.time.time_ns", return_value=(now + DAY_MS) * 1_000_000):
                restarted = Collector(path, METER, lambda: None, retention_days=30)
                self.assertEqual(restarted.snapshot()["rows"], [])
                restarted.close()

    def test_inactive_history_policy_persistence_and_no_unowned_file_deletion(self):
        now = time.time_ns() // 1_000_000
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp).resolve()
            store = StationPrivacy(directory)
            self.assertEqual(store.days, 90)
            store.set_days(30)
            self.assertEqual(StationPrivacy(directory).days, 30)
            collector = Collector(db_path(directory), METER, lambda: None)
            with collector._db:
                collector._db.execute("INSERT INTO intervals VALUES (?,1)", (now - 31 * DAY_MS,))
            collector.close()
            store.prune(now_ms=now)
            with closing(sqlite3.connect(db_path(directory))) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM intervals").fetchone()[0], 0)
            unrelated = directory / "meine-datei.txt"
            unrelated.write_text("keep", encoding="utf-8")
            store.mark_reset(complete=False, external_credential=False)
            store.erase_owned_files()
            self.assertEqual(unrelated.read_text(), "keep")
            self.assertTrue((directory / RESET_FILE).exists())
            for value in (True, 0, 31, 90.0, "90", None):
                with self.subTest(value=value), self.assertRaises(ValueError):
                    store.set_days(value)

    def test_refuses_hardlink_and_symlink_without_modifying_target(self):
        with tempfile.TemporaryDirectory() as temp, tempfile.TemporaryDirectory() as outside:
            directory = Path(temp).resolve()
            target = Path(outside).resolve() / "keep.txt"
            target.write_text("keep")
            link = directory / "direktstation.json"
            try:
                os.link(target, link)
            except OSError:
                self.skipTest("Hardlinks unavailable")
            with self.assertRaises(ValueError):
                StationPrivacy(directory).erase_owned_files()
            self.assertEqual(target.read_text(), "keep")

    def test_finish_erasure_needs_started_reset_and_explicit_confirmation(self):
        with tempfile.TemporaryDirectory() as temp, patch("start.data_home", return_value=Path(temp).resolve()), \
                patch("sys.argv", ["start.py", "--finish-erasure"]), patch("sys.stdin.isatty", return_value=True), \
                patch("sys.stdout", new_callable=io.StringIO), patch("sys.stderr", new_callable=io.StringIO):
            directory = Path(temp).resolve()
            path = directory / "direktstation.json"
            path.write_text("synthetic household")
            with self.assertRaises(SystemExit), patch("builtins.input", return_value="LOESCHEN"):
                main()
            self.assertTrue(path.exists())
            privacy = StationPrivacy(directory)
            privacy.mark_reset(complete=False, external_credential=True)
            with self.assertRaises(SystemExit), patch("builtins.input", return_value="Nein"):
                main()
            self.assertTrue(path.exists())
            with patch("builtins.input", return_value="LOESCHEN"):
                main()
            self.assertFalse(path.exists())
            self.assertEqual(privacy.reset_state()["phase"], "complete")
            self.assertTrue(privacy.reset_state()["externalCredentialRemaining"])


class PrivacyGatewayTest(unittest.TestCase):
    # Reuse actual trusted local TLS fixture, not a bypassed browser warning.
    setUpClass = classmethod(session_tests.SessionGatewayTest.setUpClass.__func__)
    tearDownClass = classmethod(session_tests.SessionGatewayTest.tearDownClass.__func__)
    request = session_tests.SessionGatewayTest.request
    login = session_tests.SessionGatewayTest.login
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        directory = Path(self.temp.name).resolve()
        self.directory = directory
        self.store = PairingStore(directory, METER, "a" * 64)
        self.collector = Collector(db_path(directory), METER, lambda: (_ for _ in ()).throw(OSError()), poll_seconds=.01)
        self.config = {"meter": METER, "code": CODE}
        (directory / "direktstation.json").write_text(json.dumps(self.config))
        (directory / "leser.json").write_text("old household")
        self.server = Gateway(("127.0.0.1", 0), self.collector, self.config, pairing_store=self.store, data_directory=directory)
        self.server.socket = self.tls.wrap_socket(self.server.socket, server_side=True)
        self.server.secure = True
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02})
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()
        self.collector.close()
        self.temp.cleanup()

    def prepare(self, cookie):
        status, body, _ = self.request("erase/prepare", {"meter": METER}, cookie=cookie)
        self.assertEqual(status, 200)
        return body["confirmation"]

    def test_retention_auth_origin_validation_and_read_policy(self):
        self.assertEqual(self.request("privacy", {"meter": METER})[0], 401)
        cookie = self.login()
        self.assertEqual(self.request("privacy", {"meter": METER}, cookie=cookie)[1]["retentionDays"], 90)
        self.assertEqual(self.request("retention", {"meter": METER, "days": 30}, cookie=cookie, origin="https://evil.test")[0], 403)
        self.assertEqual(self.request("retention", {"meter": METER, "days": True}, cookie=cookie)[0], 400)
        self.assertEqual(self.request("retention", {"meter": METER, "days": 30}, cookie=cookie)[0], 200)
        self.assertEqual(self.request("read", {"meter": METER}, cookie=cookie)[1]["retentionDays"], 30)
        self.assertEqual(StationPrivacy(self.directory).days, 30)
        self.server.secure = False
        try:
            self.assertEqual(self.request("erase/prepare", {"meter": METER}, cookie=cookie, origin="http://127.0.0.1:" + str(self.server.server_port))[0], 426)
        finally:
            self.server.secure = True

    def test_reset_requires_confirmation_bound_device_and_stops_persists_erasure(self):
        cookie = self.login()
        other = self.login(label="Mein Handy")
        confirmation = self.prepare(cookie)
        packet = {"meter": METER, "confirmation": confirmation}
        self.assertEqual(self.request("erase", packet, cookie=other)[0], 409)
        self.assertTrue((self.directory / "direktstation.json").exists())
        self.collector.start()
        status, result, headers = self.request("erase", packet, cookie=cookie)
        self.assertEqual(status, 200)
        self.assertEqual(result, {"stationReset": True, "erased": True, "collectionStopped": True,
                                  "externalCredentialRemaining": False, "serviceStopRequired": False})
        self.assertIn("Max-Age=0", headers["Set-Cookie"])
        self.assertIsNone(self.collector._thread)
        self.assertIsNone(self.collector.read_sample)
        self.assertEqual(self.config, {})
        self.assertEqual([path.name for path in self.directory.iterdir()], [RESET_FILE])
        # A dropped success response is retryable; other devices get a reset
        # marker instead of old data, without exposing the former meter ID.
        self.assertEqual(self.request("erase", packet, cookie=cookie)[0], 200)
        status, reset, _ = self.request("read", {"meter": METER}, cookie=other)
        self.assertEqual(status, 503)
        self.assertTrue(reset["stationReset"])
        self.assertNotIn(METER, json.dumps(reset))
        restarted = Gateway(("127.0.0.1", 0), data_directory=self.directory)
        try:
            self.assertTrue(restarted.reset_response()["erased"])
            self.assertIsNone(restarted.collector)
        finally:
            restarted.server_close()

    def test_expired_confirmation_and_failure_remain_stopped_after_restart(self):
        cookie = self.login()
        confirmation = self.prepare(cookie)
        packet = {"meter": METER, "confirmation": confirmation}
        self.server.erase_challenge["expires"] = 0
        self.assertEqual(self.request("erase", packet, cookie=cookie)[0], 409)
        packet["confirmation"] = self.prepare(cookie)
        with patch.object(self.server.privacy, "erase_owned_files", side_effect=OSError("test failure")):
            status, result, _ = self.request("erase", packet, cookie=cookie)
        self.assertEqual(status, 503)
        self.assertTrue(result["collectionStopped"])
        self.assertFalse(result["erased"])
        self.assertTrue(self.collector._closed)
        self.assertEqual(StationPrivacy(self.directory).reset_state()["phase"], "pending")
        with patch("start.data_home", return_value=self.directory), patch("sys.argv", ["start.py", "--station"]), \
                patch("start.Gateway") as gateway, patch("reader.make_reader", side_effect=AssertionError("must not resume")), \
                patch("builtins.input", side_effect=AssertionError("must not auto-setup")):
            main()
        self.assertIsNone(gateway.call_args.args[1])

    def test_prepared_key_scope_requires_helper_and_managed_source_is_removed(self):
        self.server.prepared_credential = True
        self.server.external_credential = True
        cookie = self.login()
        status, scope, _ = self.request("privacy", {"meter": METER}, cookie=cookie)
        self.assertTrue(scope["externalCredential"])
        self.assertTrue(scope["serviceStopRequired"])
        owned = self.directory / "am550-key.cred"
        owned.write_bytes(b"synthetic encrypted credential")
        confirmation = self.prepare(cookie)
        result = self.request("erase", {"meter": METER, "confirmation": confirmation}, cookie=cookie)[1]
        self.assertFalse(owned.exists())
        self.assertTrue(result["externalCredentialRemaining"])
        self.assertTrue(result["serviceStopRequired"])

    def test_inactive_history_and_expired_metadata_clean_without_client(self):
        path = db_path(self.directory, "b")
        old = Collector(path, METER, lambda: None)
        with old._db:
            old._db.execute("INSERT INTO intervals VALUES (?,1)", (time.time_ns() // 1_000_000 - 91 * DAY_MS,))
        old.close()
        self.store.issue(now=100)
        self.store.create_session("Mein Handy", now=100)
        self.server._maintenance_at = 0
        self.server.service_actions()
        with closing(sqlite3.connect(path)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM intervals").fetchone()[0], 0)
        with self.store.connect() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(db.execute("SELECT count(*) FROM invitations").fetchone()[0], 0)

    def test_read_waits_for_reset_and_cannot_repopulate_after_erasure(self):
        cookie = self.login()
        confirmation = self.prepare(cookie)
        entered, release = threading.Event(), threading.Event()
        original = self.server.privacy.erase_owned_files
        def held_erasure():
            entered.set()
            release.wait(2)
            original()
        results = {}
        with patch.object(self.server.privacy, "erase_owned_files", side_effect=held_erasure):
            erasing = threading.Thread(target=lambda: results.update(erase=self.request("erase", {"meter": METER, "confirmation": confirmation}, cookie=cookie)))
            erasing.start()
            self.assertTrue(entered.wait(2))
            reading = threading.Thread(target=lambda: results.update(read=self.request("read", {"meter": METER}, cookie=cookie)))
            reading.start()
            release.set()
            erasing.join(3)
            reading.join(3)
        self.assertEqual(results["erase"][0], 200)
        self.assertEqual(results["read"][0], 503)
        self.assertTrue(results["read"][1]["stationReset"])
        self.assertNotIn("rows", results["read"][1])


if __name__ == "__main__":
    unittest.main()
