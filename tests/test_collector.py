import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from collector import Collector, QUARTER_MS


START = 1_800_000_000_000  # exact UTC quarter boundary
Q = QUARTER_MS


class Fixture:
    def __init__(self, path=":memory:"):
        self.collector = Collector(path, "meter-A", self.read)
        self.now = START
        self.value = None

    def read(self):
        if self.value is None:
            raise OSError("disconnected")
        return self.value

    def sample(self, offset, kwh=None, arrival=None):
        self.now = START + (offset if arrival is None else arrival)
        self.value = (START + offset, (100 + offset / Q) if kwh is None else kwh)
        with patch("collector.time.time_ns", return_value=self.now * 1_000_000):
            self.collector.poll_once()

    def series(self, start, end):
        for offset in range(start, end + 1, 10_000):
            self.sample(offset)

    def view(self, since=None):
        with patch("collector.time.time_ns", return_value=self.now * 1_000_000):
            return self.collector.snapshot(since)


class CollectorTest(unittest.TestCase):
    def setUp(self):
        self.f = Fixture()
        self.addCleanup(self.f.collector.close)

    def test_source_losing_origin_proof_cannot_write_or_read_new_measurements(self):
        self.f.series(0, 2 * Q)
        before = self.f.view()["rows"]
        changes = self.f.collector._db.total_changes
        from unittest.mock import Mock
        forged = Mock(return_value=(START + 3 * Q, 100000))
        forged.source_authenticated = False
        self.f.collector.read_sample = forged
        for _ in range(1000): self.f.collector.poll_once()
        forged.assert_not_called()
        self.assertEqual(self.f.collector._db.total_changes, changes)
        self.assertEqual(self.f.view()["rows"], before)
        self.assertEqual(self.f.view()["reason"], "unauthenticated-source")
        self.assertIsNone(self.f.view()["live"])

    def test_interpolates_crossing_both_edges_and_handles_repeated_sample(self):
        self.f.series(-4000, 2 * Q + 6000)
        self.f.sample(2 * Q + 6000)
        self.assertEqual(self.f.view()["rows"], [{"time": START, "kwh": 1.0}, {"time": START + Q, "kwh": 1.0}])
        self.assertEqual(len(self.f.view(START)["rows"]), 1)

    def test_first_partial_and_missing_middle_interval(self):
        self.f.series(50_000, Q + 320_000)
        self.f.series(Q + 380_000, 3 * Q)
        self.assertEqual(self.f.view()["rows"], [{"time": START + 2 * Q, "kwh": 1.0}])

    def test_missing_communication_marks_offline_and_interrupts_interval(self):
        self.f.series(0, 450_000)
        self.f.value = None
        self.f.collector.poll_once()
        self.assertEqual(self.f.view()["status"], "offline")
        self.f.series(460_000, 2 * Q)
        self.assertEqual(self.f.view()["rows"], [{"time": START + Q, "kwh": 1.0}])

    def test_reset_and_future_sample_do_not_create_energy(self):
        self.f.series(0, 400_000)
        for offset in range(410_000, Q + 1, 10_000):
            self.f.sample(offset, kwh=0)
        self.assertEqual(self.f.view()["rows"], [])
        self.f.sample(Q + 10_000, arrival=Q)
        self.assertEqual(self.f.view()["status"], "offline")
        self.f.sample(Q + 20_000, arrival=Q + 70_000)
        self.assertEqual(self.f.view()["status"], "offline")

    def test_history_survives_restart_without_joining_partial_runs(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp, "readings.sqlite3")
            first = Fixture(path)
            try:
                first.series(0, Q + 330_000)
            finally:
                first.collector.close()
            second = Fixture(path)
            try:
                second.series(Q + 340_000, 3 * Q)
                self.assertEqual(second.view()["rows"], [{"time": START, "kwh": 1}, {"time": START + 2 * Q, "kwh": 1}])
                with self.assertRaises(ValueError):
                    Collector(path, "meter-B", self.f.read)
            finally:
                second.collector.close()

    def test_zero_load_is_a_real_measurement(self):
        for offset in range(0, Q + 1, 10_000):
            self.f.sample(offset, kwh=14)
        self.assertEqual(self.f.view()["rows"], [{"time": START, "kwh": 0}])


if __name__ == "__main__":
    unittest.main()
