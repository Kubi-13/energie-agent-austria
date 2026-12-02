import os
import unittest
from contextlib import nullcontext
from datetime import datetime, timezone
from unittest.mock import Mock, patch

import reader
from collector import Collector, MAX_GAP_MS
if __package__:
    from . import test_meter_profiles as examples
else:
    import test_meter_profiles as examples


def frame(stamp="261025021500S", fields="1-0:1.8.0(000009876*Wh)", name="/TEST\\123"):
    return (name + "\r\n\r\n0-0:1.0.0(" + stamp + ")\r\n" + fields +
            "\r\n1-0:2.8.0(12345*kWh)\r\n!\r\n").encode("ascii")


class ReaderTest(unittest.TestCase):
    def test_selects_import_total_and_converts_wh_even_if_other_registers_present(self):
        fields = "1-0:1.8.0(12356*Wh)\r\n1-0:1.8.1(6*kWh)\r\n1-0:1.8.2(6.356*kWh)"
        stamp, total, _ = reader._telegram(frame(fields=fields))
        self.assertEqual(stamp, datetime(2026, 10, 25, 0, 15, tzinfo=timezone.utc).timestamp()*1000)
        self.assertEqual(total, 12.356)

    def test_two_tariffs_and_ambiguous_october_clock(self):
        fields = "1-0:1.8.1(2000*Wh)\r\n1-0:1.8.2(0.5*kWh)"
        summer, total, _ = reader._telegram(frame(fields=fields))
        winter, *_ = reader._telegram(frame(stamp="261025021500W", fields=fields))
        self.assertEqual(winter - summer, 3600000)
        self.assertEqual(total, 2.5)

    def test_errors_on_unsupported_timestamps_units_and_incomplete_tariffs(self):
        for raw in (frame("261025021500"), frame(fields="1-0:1.8.1(18*Wh)"),
                    frame(fields="1-0:1.8.0(500*W)"), frame()[:-3], b"\xff\x01"):
            with self.subTest(raw=raw), self.assertRaises(reader.ReaderError):
                reader._telegram(raw)

    def test_only_local_serial_identifiers(self):
        for system, good, bad in [
            ("nt", ["COM1", "com9", "COM256"], ["COM0", "COM257", "COM01", "C:/COM3", "192.168.1.3", None]),
            ("posix", ["/dev/ttyUSB0", "/dev/ttyACM10", "/dev/ttyS1", "/dev/cu.usbserial-A01"],
             ["/tmp/data", "/dev/cu.x/../../etc/passwd", "/dev/tty", "/dev/cu.", "http://host", None]),
        ]:
            with patch("reader.os.name", system):
                for port in good:
                    self.assertTrue(reader.validate_port(port))
                for port in bad:
                    with self.subTest(port=port), self.assertRaises(reader.ReaderError):
                        reader.make_reader(port)

    def test_framing_handles_partial_first_and_chunk_boundaries(self):
        raw = frame()
        stream = Mock(side_effect=[b"partial packet\r\n!\r\n", raw[:2], raw[2:45], raw[45:-1], raw[-1:]])
        self.assertEqual(reader._receive_frame(stream), raw)

    def test_fragmented_hdlc_is_read_at_profile_baud_and_decoded_to_import(self):
        samples = (
            ("wien-iskra", examples.VIENNA_ISKRA, 9600, examples.EXAMPLE_KEY, 1234.567, examples.SAMPLE_TIME),
            ("wien-siemens", examples.VIENNA_SIEMENS, 9600, examples.EXAMPLE_KEY, 2345.678, examples.SAMPLE_TIME),
            ("kaernten-iskra", examples.CARINTHIA_ISKRA, 115200, examples.EXAMPLE_KEY, 3456.789, examples.SAMPLE_TIME),
            ("wien-landis", examples.VIENNA_LANDIS, 9600, examples.EXAMPLE_KEY, 4567.890, examples.SAMPLE_TIME),
        )
        self.assertIn(b"~", examples.VIENNA_ISKRA[3:-1])
        self.assertEqual(set(reader.SUPPORTED_PROFILES), {"dsmr", *(row[0] for row in samples)})
        driver = "reader._windows_input" if os.name == "nt" else "reader._posix_input"
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        for profile, raw, baud, key, total, iso in samples:
            now = datetime.fromisoformat(iso).timestamp()
            stream = Mock(side_effect=[b"partial~\xa7\xff", raw[:2], raw[2:50], raw[50:-1], raw[-1:]])
            with self.subTest(profile=profile), patch(driver, return_value=nullcontext(stream)) as channel:
                read = reader.make_reader(port, profile=profile, key_hex=key)
                channel.assert_not_called()
                with patch("reader.time.time", return_value=now):
                    self.assertEqual(read(), (int(now) * 1000, total))
                self.assertRegex(read.meter_id, r"^[a-f0-9]{64}$")
                self.assertEqual(read.watts, 625 if profile == "wien-iskra" else None)
                channel.assert_called_once_with(port, baud)

    def test_am550_live_before_first_interval_and_on_loss(self):
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        read = reader.make_reader(port, profile="wien-iskra", key_hex=examples.EXAMPLE_KEY)
        station = Collector(":memory:", "test", read)
        self.addCleanup(station.close)
        stamp = int(datetime.fromisoformat(examples.SAMPLE_TIME).timestamp()) * 1000
        stream = Mock(side_effect=[examples.VIENNA_ISKRA, examples.VIENNA_ISKRA, OSError()])
        with patch("reader._input", return_value=nullcontext(stream)), patch("reader.time.time", return_value=stamp / 1000), \
                patch("collector.time.time_ns", return_value=stamp * 1_000_000) as clock, \
                patch("collector.time.monotonic_ns", return_value=0) as elapsed:
            self.assertIsNone(station.snapshot()["live"])
            station.poll_once()
            self.assertEqual(station.snapshot()["live"], {"time": stamp, "watts": 625})
            self.assertEqual(station.snapshot()["rows"], [])
            clock.return_value += (MAX_GAP_MS + 1) * 1_000_000
            self.assertIsNone(station.snapshot()["live"])
            clock.return_value = stamp * 1_000_000
            elapsed.return_value = (MAX_GAP_MS + 1) * 1_000_000
            station.poll_once()  # A repeated telegram cannot renew receipt freshness.
            self.assertIsNone(station.snapshot()["live"])
            station.poll_once()
            self.assertEqual(station.snapshot()["reason"], "reader")
            self.assertIsNone(station.snapshot()["live"])

    def test_binary_profiles_require_valid_key_and_reject_mismatch_without_leaking_it(self):
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        for profile, key in (("other", None), ("wien-iskra", None), ("wien-siemens", "Z" * 32),
                             ("dsmr", examples.EXAMPLE_KEY)):
            with self.subTest(profile=profile), self.assertRaises(reader.ReaderError):
                reader.make_reader(port, profile=profile, key_hex=key)
        wrong_key = "ef" * 16
        read = reader.make_reader(port, profile="wien-iskra", key_hex=wrong_key)
        with patch("reader._input", return_value=nullcontext(lambda: examples.VIENNA_ISKRA)), self.assertRaises(reader.ReaderError) as error:
            read()
        self.assertNotIn(wrong_key, str(error.exception))
        self.assertIsNone(read.meter_id)

    def test_silent_port_times_out_and_oversize_stream_is_rejected(self):
        with patch("reader.time.monotonic", side_effect=[0, 0, reader._TIMEOUT]):
            with self.assertRaisesRegex(reader.ReaderError, "kein vollständiges"):
                reader._receive_frame(lambda: b"")
        with self.assertRaisesRegex(reader.ReaderError, "unterstütztes"):
            reader._receive_frame(lambda: b"x" * (reader._LIMIT + 1))

    def test_optional_checksum_rejects_transmission_errors(self):
        # CRC independently derived by polynomial division with 0x18005.
        raw = b"/LAB\r\n0-0:1.0.0(261025021500S)\r\n1-0:1.8.0(123*Wh)\r\n!C9D5\r\n"
        self.assertEqual(reader._telegram(raw)[1], .123)
        with self.assertRaisesRegex(reader.ReaderError, "Prüfsumme"):
            reader._telegram(raw.replace(b"123*", b"213*"))

    def test_passive_reader_uses_meter_time_rejects_stale_and_swapped_samples(self):
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        stamp, *_ = reader._telegram(frame())
        # Constructing the reader only validates settings. Replace all serial
        # I/O with synthetic telegrams; no physical port is touched in tests.
        stream = Mock(side_effect=[frame(), frame(), frame(name="/OTHER")])
        with patch("reader._input", return_value=nullcontext(stream)) as receive:
            first = reader.make_reader(port)
            receive.assert_not_called()
            with patch("reader.time.time", return_value=stamp / 1000):
                self.assertEqual(first(), (stamp, 9.876))
            with patch("reader.time.time", return_value=stamp / 1000 + 61):
                with self.assertRaisesRegex(reader.ReaderError, "aktuelle Uhrzeit"):
                    first()
            second = reader.make_reader(port, first.meter_id)
            with self.assertRaisesRegex(reader.ReaderError, "Stromzähler hat sich geändert"):
                second()


if __name__ == "__main__":
    unittest.main()
