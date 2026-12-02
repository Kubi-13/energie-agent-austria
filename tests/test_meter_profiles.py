import json
from pathlib import Path
import unittest
from datetime import datetime
from unittest.mock import patch

from meter_profiles import (
    ProfileError, _clock, _crc, _measurement, decode_frame, decrypt_suite0_encryption_only,
)


# Independently encoded by scripts/generate_test_frames.cjs using Node crypto.
_frames = json.loads(Path(__file__).with_name("synthetic-frames.json").read_text(encoding="utf-8"))
EXAMPLE_KEY = b"ONLY-A-TEST-KEY!".hex()
VIENNA_ISKRA = bytes.fromhex(_frames["wien-iskra"])
VIENNA_SIEMENS = bytes.fromhex(_frames["wien-siemens"])
CARINTHIA_ISKRA = bytes.fromhex(_frames["kaernten-iskra"])
VIENNA_LANDIS = bytes.fromhex(_frames["wien-landis"])
SAMPLE_TIME = "2024-02-29T11:34:56+00:00"


class ProfileTests(unittest.TestCase):
    def test_native_payload_transform_nist_known_answer(self):
        # AES-128 GCM, example 2, four complete blocks plus a partial-block check.
        # https://csrc.nist.gov/CSRC/media/Projects/Cryptographic-Standards-and-Guidelines/documents/examples/AES_GCM.pdf
        key = bytes.fromhex("feffe9928665731c6d6a8f9467308308")
        nonce = bytes.fromhex("cafebabefacedbaddecaf888")
        cipher = bytes.fromhex("42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e"
                               "21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091473f5985")
        plain = bytes.fromhex("d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72"
                              "1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255")
        for size in (1, 16, 29, 64):
            with self.subTest(size=size):
                self.assertEqual(decrypt_suite0_encryption_only(key, nonce, cipher[:size]), plain[:size])

    def test_synthetic_profile_examples(self):
        examples = (
            ("wien-iskra", VIENNA_ISKRA, 1234.567, b"ISKTEST1"),
            ("wien-siemens", VIENNA_SIEMENS, 2345.678, b"SMSTEST2"),
            ("kaernten-iskra", CARINTHIA_ISKRA, 3456.789, b"ISKTEST3"),
            ("wien-landis", VIENNA_LANDIS, 4567.890, b"LGZTEST4"),
        )
        expected_time = int(datetime.fromisoformat(SAMPLE_TIME).timestamp()) * 1000
        for profile, frame, energy, title in examples:
            with self.subTest(profile=profile):
                self.assertEqual(decode_frame(profile, frame, EXAMPLE_KEY),
                                 (expected_time, energy, title.hex()))

    def test_landis_dst_fold_and_nonexistent_spring_hour(self):
        # 25 October 2026 02:15 occurs twice; the status flag chooses the occurrence.
        wall = "07ea0a1907020f00008000"
        summer = _clock(bytes.fromhex(wall + "80"), use_vienna_dst=True)
        winter = _clock(bytes.fromhex(wall + "00"), use_vienna_dst=True)
        self.assertEqual(winter - summer, 3600_000)
        for flag in ("80", "00"):
            with self.assertRaises(ProfileError):
                _clock(bytes.fromhex("07ea031d07020f00008000" + flag), use_vienna_dst=True)

    def test_corruption_segmentation_invalid_security_or_wrong_profile(self):
        damaged = bytearray(VIENNA_ISKRA)
        damaged[40] ^= 1
        bad_hcs = bytearray(VIENNA_ISKRA)
        bad_hcs[7] ^= 1
        bad_hcs[-3:-1] = _crc(bad_hcs[1:-3])
        authenticated = bytearray(VIENNA_ISKRA)
        authenticated[23] = 0x30
        authenticated[-3:-1] = _crc(authenticated[1:-3])
        segmented = bytearray(VIENNA_ISKRA)
        segmented[1] |= 8
        for frame in (damaged, bad_hcs, authenticated, segmented, VIENNA_ISKRA[:-1], b""):
            with self.subTest(frame=bytes(frame[:9])), self.assertRaises(ProfileError):
                decode_frame("wien-iskra", bytes(frame), EXAMPLE_KEY)
        for profile, frame in (("wien-landis", VIENNA_SIEMENS),
                               ("kaernten-iskra", VIENNA_ISKRA),
                               ("wien-iskra", VIENNA_LANDIS)):
            with self.subTest(profile=profile), self.assertRaises(ProfileError):
                decode_frame(profile, frame, EXAMPLE_KEY)

    def test_wrong_key_and_runtime_errors_without_key_disclosure(self):
        for key in ("g" * 32, "abc", "0123456789abcdef" * 2):
            with self.subTest(key_length=len(key)), self.assertRaises(ProfileError) as error:
                decode_frame("wien-iskra", VIENNA_ISKRA, key)
            self.assertNotIn(key, str(error.exception))
        with patch("meter_profiles.sys.platform", "unknown"), self.assertRaisesRegex(ProfileError, "Betriebssystem"):
            decode_frame("wien-iskra", VIENNA_ISKRA, EXAMPLE_KEY)

    def test_invalid_clock_is_not_used_for_history(self):
        for clock in ("07ea0c020312083700800000", "07ea0c020312083700ffc401",
                      "07ea0c0203123c3700ffc400", "07ea0c020512083700ffc400"):
            with self.subTest(clock=clock), self.assertRaises(ProfileError):
                _clock(bytes.fromhex(clock))
        with self.assertRaises(ProfileError):
            _measurement("wien-landis", bytes.fromhex("0f000000010002090900"))
