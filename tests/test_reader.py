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

    def test_binary_decoders_remain_offline_helpers_not_live_sources(self):
        samples = (("wien-iskra", examples.VIENNA_ISKRA, 1234.567),
                   ("wien-siemens", examples.VIENNA_SIEMENS, 2345.678),
                   ("kaernten-iskra", examples.CARINTHIA_ISKRA, 3456.789),
                   ("wien-landis", examples.VIENNA_LANDIS, 4567.890))
        self.assertEqual(reader.SUPPORTED_PROFILES, ())
        self.assertEqual(set(reader.DECODE_ONLY_PROFILES), {"dsmr", *(row[0] for row in samples)})
        for profile, raw, expected in samples:
            with self.subTest(profile=profile):
                decoded = reader.decode_frame(profile, raw, examples.EXAMPLE_KEY, with_power=True)
                self.assertEqual(decoded[1], expected)
                self.assertEqual(reader._receive_frame(Mock(side_effect=[raw[:2], raw[2:]]), profile), raw)

    def test_legacy_live_factory_refuses_before_serial_io(self):
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        with patch("reader._input") as channel:
            for profile in reader.DECODE_ONLY_PROFILES:
                with self.subTest(profile=profile), self.assertRaisesRegex(reader.ReaderError, "Herkunft"):
                    reader.make_reader(port, profile=profile, key_hex=None if profile == "dsmr" else examples.EXAMPLE_KEY)
            channel.assert_not_called()

    def test_legacy_configuration_and_denial_never_echo_keys(self):
        port = "COM3" if os.name == "nt" else "/dev/ttyUSB0"
        for profile, key in (("other", None), ("wien-iskra", None), ("wien-siemens", "Z" * 32),
                             ("dsmr", examples.EXAMPLE_KEY), ("wien-iskra", "ef" * 16)):
            with self.subTest(profile=profile), self.assertRaises(reader.ReaderError) as error:
                reader.make_reader(port, profile=profile, key_hex=key)
            if key: self.assertNotIn(key, str(error.exception))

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

    def test_unverified_callable_is_rejected_before_collector_storage(self):
        read = Mock(return_value=(0, 100)); read.source_authenticated = False
        with patch("collector.sqlite3.connect") as connect, patch("collector.Path.mkdir") as mkdir:
            with self.assertRaisesRegex(ValueError, "Herkunft"):
                Collector("unused-test-only/history.db", "test", read)
            connect.assert_not_called(); mkdir.assert_not_called(); read.assert_not_called()


if __name__ == "__main__":
    unittest.main()
