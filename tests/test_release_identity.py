import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from release_identity import android_version_code, bind_package, require_android_signer, require_new_version


class ReleaseIdentityTest(unittest.TestCase):
    def setUp(self):
        area = tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.register = Path(area.name)
        self.package = self.register / "candidate.bin"
        self.package.write_bytes(b"synthetic A")
        (self.register / "audited.json").write_text(json.dumps({
            "0.17.2": {"windows-demo-msi": "a" * 64, "android-test-apk": "b" * 64}
        }), encoding="utf-8")

    def test_numeric_codes_and_shared_bounds(self):
        self.assertEqual(android_version_code("0.17.3"), 17003)
        self.assertLess(android_version_code("1.255.999"), android_version_code("2.0.0"))
        for value in ["00.17.3", "0.17.003", "0.17.3-test", "0.17.1000", "0.256.0", "256.0.0", "0.0.0"]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                android_version_code(value)

    def test_historical_and_earlier_versions_cannot_be_issued(self):
        for value in ["0.17.1", "0.17.2"]:
            with self.assertRaises(ValueError):
                require_new_version(value, self.register)
        bind_package("0.17.4", "windows", self.package, self.register)
        with self.assertRaises(ValueError):
            require_new_version("0.17.3", self.register)

    def test_same_bytes_can_be_recovered_but_new_bytes_cannot_be_issued(self):
        bind_package("0.17.3", "windows", self.package, self.register)
        bind_package("0.17.3", "windows", self.package, self.register)
        with self.assertRaises(ValueError):
            require_new_version("0.17.3", self.register, platform="windows")
        self.package.write_bytes(b"synthetic B")
        with self.assertRaises(ValueError):
            bind_package("0.17.3", "windows", self.package, self.register)
        for other in ["android-test", "android", "android-pilot"]:
            require_new_version("0.17.3", self.register, platform=other)
            bind_package("0.17.3", other, self.package, self.register)
        expected = hashlib.sha256(b"synthetic A").hexdigest()
        self.assertEqual((self.register / "0.17.3-windows.sha256").read_text().strip(), expected)

    def test_busy_or_invalid_register_stops_the_build(self):
        (self.register / ".write-lock").mkdir()
        with self.assertRaises(ValueError):
            bind_package("0.17.3", "windows", self.package, self.register)
        self.assertFalse((self.register / "0.17.3-windows.sha256").exists())
        (self.register / "broken.sha256").write_text("bad", encoding="ascii")
        with self.assertRaises(ValueError):
            require_new_version("0.17.3", self.register)

    def test_signing_identity_must_be_configured_and_match(self):
        pin = self.register / "android-publisher.sha256"
        pin.write_text("UNCONFIGURED\n", encoding="ascii")
        with self.assertRaises(ValueError):
            require_android_signer("a" * 64, self.register)
        pin.write_text("a" * 64, encoding="ascii")
        require_android_signer("A" * 64, self.register)
        with self.assertRaises(ValueError):
            require_android_signer("b" * 64, self.register)
