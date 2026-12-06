from io import BytesIO
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_release import archive_bytes, write_once
from check_release import check_content, manifest_files


class ReleaseTest(unittest.TestCase):
    def test_manifest_rejects_escape_duplicate_and_private_names(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            (root / "README.md").write_text("public", encoding="utf-8")
            manifest = root / "release-files.txt"
            manifest.write_text("README.md\n", encoding="utf-8")
            self.assertEqual(manifest_files(root), [root / "README.md"])
            for value in ("../README.md", "/README.md", "C:/secret.txt", "README.md\nREADME.md",
                          "private/record.md", "key.pem", "signing.jks", "signing.keystore", "app.apk", "app.exe", "runtime.dll", "setup.msi", "payload.cab", "direktstation.json", "meter.sqlite3",
                          ".env.local", "dist/../README.md", "missing.md"):
                with self.subTest(path=value):
                    manifest.write_text(value + "\n", encoding="utf-8")
                    with self.assertRaises(ValueError):
                        manifest_files(root)

    def test_link_must_not_add_files_from_outside_project(self):
        with tempfile.TemporaryDirectory() as temp:
            parent = Path(temp).resolve()
            root = parent / "project"
            root.mkdir()
            outside = parent / "private.md"
            outside.write_text("not public", encoding="utf-8")
            try:
                (root / "public.md").symlink_to(outside)
            except OSError:
                self.skipTest("OS erlaubt in dieser Sitzung keine symbolischen Links")
            (root / "release-files.txt").write_text("public.md\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                manifest_files(root)

    def test_secret_warning_never_prints_the_matched_value(self):
        # Assemble artificial markers so the test source is not a token itself.
        private_key = b"-----BEGIN " + b"PRIVATE KEY-----"
        token = b"ghp_" + b"x" * 36
        for secret in (private_key, token):
            with self.assertRaises(ValueError) as raised:
                check_content(Path("example.txt"), secret)
            self.assertNotIn(secret.decode(), str(raised.exception))
        check_content(Path("example.txt"), b"ordinary project text")

    def test_archive_has_deterministic_paths_dates_and_line_endings(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            text = root / "README.md"
            cmd = root / "Start.cmd"
            image = root / "image.png"
            text.write_bytes(b"first\r\nsecond\r\n")
            cmd.write_bytes(b"@echo off\n")
            image.write_bytes(b"\x89PNG\r\n\x1a\n")
            files = [cmd, image, text]
            first = archive_bytes(root, files, "0.5.0")
            text.write_bytes(b"first\nsecond\n")
            cmd.write_bytes(b"@echo off\r\n")
            self.assertEqual(first, archive_bytes(root, list(reversed(files)), "0.5.0"))
            with zipfile.ZipFile(BytesIO(first)) as archive:
                prefix = "energie-agent-austria-0.5.0/"
                self.assertEqual(archive.read(prefix + "README.md"), b"first\nsecond\n")
                self.assertEqual(archive.read(prefix + "Start.cmd"), b"@echo off\r\n")
                self.assertEqual(archive.read(prefix + "image.png"), image.read_bytes())
                self.assertTrue(all(info.date_time == (2026, 1, 1, 0, 0, 0) for info in archive.infolist()))
                self.assertIsNone(archive.testzip())

    def test_vendored_barcode_code_and_licenses_are_preserved_byte_for_byte(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            vendor = root / "android/vendor/zxing-core"
            vendor.mkdir(parents=True)
            jar = vendor / "core-3.5.4.jar"
            license_file = vendor / "LICENSE.txt"
            jar.write_bytes(b"PK\x03\x04\r\n\x00\xff\r\n")
            license_file.write_bytes(b"Upstream license\r\n")
            with zipfile.ZipFile(BytesIO(archive_bytes(root, [jar, license_file], "0.17.34"))) as archive:
                for file in (jar, license_file):
                    self.assertEqual(archive.read("energie-agent-austria-0.17.34/" + file.relative_to(root).as_posix()), file.read_bytes())

    def test_native_build_locks_original_patches_and_licenses_keep_their_hashes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            files = []
            for name in ("sources.lock.json", "runtime-lock.json", "patches/upstream.patch", "licenses/sources.json", "licenses/LICENSE.txt"):
                file = root / "native/ocr" / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(b"Pinned original bytes\r\nNext line\r\n")
                files.append(file)
            with zipfile.ZipFile(BytesIO(archive_bytes(root, files, "0.17.56"))) as archive:
                for file in files:
                    self.assertEqual(archive.read("energie-agent-austria-0.17.56/" + file.relative_to(root).as_posix()), file.read_bytes())

    def test_changed_release_is_not_silently_overwritten(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp).resolve() / "release.zip"
            write_once(target, b"original")
            write_once(target, b"original")
            with self.assertRaises(ValueError):
                write_once(target, b"different")
            self.assertEqual(target.read_bytes(), b"original")


if __name__ == "__main__":
    unittest.main()
