"""Pinned third-party OCR bytes and limited local runtime configuration."""
import hashlib
import base64
from contextlib import contextmanager, redirect_stdout
import gzip
import json
from io import BytesIO
from io import StringIO
import os
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest import mock
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build_release import archive_bytes
import vendor_invoice_ocr as vendor


class InvoiceAssetsTest(unittest.TestCase):
    def test_source_archive_preserves_binary_model_and_pinned_vendor_bytes(self):
        files = list((ROOT / "dist/vendor/invoice-ocr").glob("*"))
        data = archive_bytes(ROOT, files, "0.17.11")
        with zipfile.ZipFile(BytesIO(data)) as archive:
            for file in files:
                self.assertEqual(archive.read("energie-agent-austria-0.17.11/" + file.relative_to(ROOT).as_posix()), file.read_bytes())

    def test_pinned_runtime_bytes(self):
        base = ROOT / "dist/vendor/invoice-ocr"
        manifest = json.loads((base / "manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(manifest["format"], 3)
        self.assertEqual(len(manifest["archives"]), 1)
        self.assertEqual(set(manifest["files"]), vendor.OUTPUT_FILES - {"manifest.json"})
        for name in ("eaa-ocr-core.js", "eaa-ocr-core.wasm", "deu.traineddata"):
            self.assertEqual(hashlib.sha256((base / name).read_bytes()).hexdigest(), manifest["files"][name])
        for name, digest in manifest["files"].items():
            self.assertEqual(Path(name).name, name)
            self.assertEqual(hashlib.sha256((base / name).read_bytes()).hexdigest(), digest)
        for name in vendor.RETIRED_FILES:
            self.assertFalse((base / name).exists(), name)
        transform, = manifest["transforms"]
        self.assertEqual(transform["inputSha256"], vendor.MODEL_GZIP_SHA256)
        self.assertEqual(transform["outputSha256"], vendor.MODEL_SHA256)
        self.assertEqual(transform["outputBytes"], vendor.MODEL_BYTES)
        self.assertEqual(transform["maxOutputBytes"], vendor.MODEL_BYTES)
        self.assertEqual(transform["operation"], "bounded-gzip-decompress")
        self.assertFalse(manifest["origins"]["deu.traineddata"]["unchanged"])
        self.assertTrue(manifest["origins"]["eaa-ocr-core.js"]["unchangedFromVerifiedInput"])
        self.assertTrue(manifest["origins"]["eaa-ocr-core.wasm"]["unchangedFromVerifiedInput"])
        runtime = manifest["nativeBuild"]
        self.assertEqual(runtime["core"]["tesseract"], "5.5.5")
        self.assertEqual(runtime["core"]["leptonica"], "1.87.0")
        self.assertEqual(len(runtime["core"]["leptonicaPatches"]), 7)
        self.assertTrue(runtime["build"]["codecsDisabled"])
        self.assertFalse(runtime["build"]["filesystemApi"])

    def test_ocr_adapter_has_only_local_fixed_resources(self):
        source = (ROOT / "dist/modules/invoice-ocr.js").read_text(encoding="utf-8")
        self.assertNotIn("https://", source)
        self.assertNotIn("http://", source)
        self.assertIn('invoice-worker.js', source)
        for old in ("worker.min.js", "tesseract-core-lstm.js", "tesseract-core-lstm.wasm.js", "deu.traineddata.gz"):
            self.assertNotIn(old, source)
        self.assertIn('worker?.terminate()', source)
        self.assertNotIn("localStorage", source)
        self.assertNotIn("console.", source)

    def test_photo_capability_does_not_enter_static_windows_example(self):
        files = (ROOT / "windows/demo-payload.txt").read_text(encoding="utf-8")
        self.assertNotIn("invoice-", files)
        self.assertNotIn("invoice-platform", (ROOT / "windows/demo/index.html").read_text(encoding="utf-8"))


def archive_members(members):
    buffer = BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as archive:
        for name, data in members.items():
            info = tarfile.TarInfo(name)
            info.size = len(data)
            archive.addfile(info, BytesIO(data))
    return buffer.getvalue()


def directory_bytes(directory):
    return {p.name: p.read_bytes() for p in directory.iterdir() if p.is_file()}


@contextmanager
def synthetic_native():
    """Plain text build placeholders are verified but never executed as native code."""
    with tempfile.TemporaryDirectory(prefix="eaa-native-input-test-") as temp:
        # macOS may return /var/... while the real directory is /private/var/....
        # Canonicalize this test-owned root, keeping the production reparse guard intact.
        root = Path(temp).resolve(strict=True)
        source = root / "native/ocr"
        source.mkdir(parents=True)
        (source / "licenses").mkdir()
        native = root / "release-build"
        native.mkdir()
        files = {"eaa-ocr-core.js": b"harmless synthetic wrapper", "eaa-ocr-core.wasm": b"harmless synthetic wasm placeholder"}
        for name, data in files.items():
            (native / name).write_bytes(data)
        patches = [format(index, "040x") for index in range(1, 8)]
        source_bytes = (json.dumps({"patches": [{"project": "leptonica", "commit": commit} for commit in patches]}) + "\n").encode()
        bridge = b"// Harmless test bridge source; never compiled.\n"
        license_text = b"Synthetic reviewed native license\n"
        (source / "sources.lock.json").write_bytes(source_bytes)
        (source / "eaa_ocr_bridge.cpp").write_bytes(bridge)
        (source / "licenses/TESSERACT-LICENSE.txt").write_bytes(license_text)
        lock = {
            "format": 1,
            "sourceLockSha256": hashlib.sha256(source_bytes).hexdigest(),
            "bridgeSha256": hashlib.sha256(bridge).hexdigest(),
            "artifacts": {name: {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()} for name, data in files.items()},
            "license": {"path": "native/ocr/licenses/TESSERACT-LICENSE.txt", "sha256": hashlib.sha256(license_text).hexdigest()},
            "core": {"tesseract": "5.5.5", "leptonica": "1.87.0", "leptonicaPatches": patches},
            "build": {"emscripten": "4.0.15", "sourceDateEpoch": 1795651200, "memoryMaxBytes": 268435456, "codecsDisabled": True, "filesystemApi": False},
        }
        (source / "runtime-lock.json").write_text(json.dumps(lock), encoding="utf-8")
        with mock.patch.object(vendor, "ROOT", root):
            yield root, native, lock, {**files, "CORE-LICENSE.txt": license_text}


def write_native_lock(root, lock):
    (root / "native/ocr/runtime-lock.json").write_text(json.dumps(lock), encoding="utf-8")


class NativeVerificationTest(unittest.TestCase):
    def test_exact_release_bytes_and_stable_metadata(self):
        with synthetic_native() as (root, native, lock, expected):
            files, metadata = vendor.verified_native(native)
            self.assertEqual(files, expected)
            self.assertEqual(metadata["runtimeLock"], "native/ocr/runtime-lock.json")
            self.assertEqual(metadata["runtimeLockSha256"], hashlib.sha256((root / metadata["runtimeLock"]).read_bytes()).hexdigest())
            for name in ("sourceLockSha256", "bridgeSha256", "core", "build", "artifacts", "license"):
                self.assertEqual(metadata[name], lock[name])
            self.assertNotIn(str(root), json.dumps(metadata))
            self.assertNotIn(str(native), json.dumps(metadata))

    def test_changed_native_bytes_are_rejected_for_each_artifact(self):
        for name in ("eaa-ocr-core.js", "eaa-ocr-core.wasm"):
            with self.subTest(name=name), synthetic_native() as (_, native, _, expected):
                # Same-length text placeholders test identity, not engine parsing.
                (native / name).write_bytes(b"!" + expected[name][1:])
                with self.assertRaisesRegex(ValueError, "Pinned native release artifact differs"):
                    vendor.verified_native(native)

    def test_native_lengths_are_enforced_independently_of_hashes(self):
        for name in ("eaa-ocr-core.js", "eaa-ocr-core.wasm"):
            with self.subTest(name=name), synthetic_native() as (root, native, lock, _):
                lock["artifacts"][name]["bytes"] += 1
                write_native_lock(root, lock)
                with self.assertRaisesRegex(ValueError, "Pinned native release artifact differs"):
                    vendor.verified_native(native)

    def test_source_lock_and_bridge_identity_are_checked(self):
        for name, message in (("sources.lock.json", "source lock differs"), ("eaa_ocr_bridge.cpp", "bridge source differs")):
            with self.subTest(name=name), synthetic_native() as (root, native, _, _):
                (root / "native/ocr" / name).write_bytes(b"ordinary changed source fixture")
                with self.assertRaisesRegex(ValueError, message):
                    vendor.verified_native(native)

    def test_license_identity_and_fixed_source_path_are_checked(self):
        with synthetic_native() as (root, native, _, _):
            (root / "native/ocr/licenses/TESSERACT-LICENSE.txt").write_bytes(b"changed license fixture")
            with self.assertRaisesRegex(ValueError, "Native license differs"):
                vendor.verified_native(native)
        with synthetic_native() as (root, native, lock, _):
            lock["license"]["path"] = "other-license.txt"
            write_native_lock(root, lock)
            with self.assertRaisesRegex(ValueError, "Invalid native license identity"):
                vendor.verified_native(native)

    def test_release_configuration_cannot_select_debug_or_extra_runtime_apis(self):
        changes = {"emscripten": "debug", "sourceDateEpoch": 0, "memoryMaxBytes": 536870912, "codecsDisabled": False, "filesystemApi": True}
        for name, value in changes.items():
            with self.subTest(name=name), synthetic_native() as (root, native, lock, _):
                lock["build"][name] = value
                write_native_lock(root, lock)
                with self.assertRaisesRegex(ValueError, "Native release configuration differs"):
                    vendor.verified_native(native)
        with synthetic_native() as (root, native, lock, _):
            lock["build"]["sanitizer"] = "address"
            write_native_lock(root, lock)
            with self.assertRaisesRegex(ValueError, "Native release configuration differs"):
                vendor.verified_native(native)

    def test_old_versions_or_different_patch_sets_are_rejected(self):
        for field in ("tesseract", "leptonica", "leptonicaPatches"):
            with self.subTest(field=field), synthetic_native() as (root, native, lock, _):
                if field == "leptonicaPatches":
                    lock["core"][field].reverse()
                else:
                    lock["core"][field] = "old-version"
                write_native_lock(root, lock)
                with self.assertRaisesRegex(ValueError, "Native (core version|patch source metadata) differs"):
                    vendor.verified_native(native)

    def test_invalid_runtime_metadata_has_no_implicit_defaults(self):
        mutations = (
            lambda lock: lock.update(format=True),
            lambda lock: lock.update(unreviewed=True),
            lambda lock: lock["artifacts"].pop("eaa-ocr-core.wasm"),
            lambda lock: lock["artifacts"]["eaa-ocr-core.js"].update(bytes=True),
            lambda lock: lock["artifacts"]["eaa-ocr-core.js"].update(sha256="unknown"),
            lambda lock: lock["build"].update(codecsDisabled=1),
            lambda lock: lock["core"].update(leptonicaPatches=[{}] * 7),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(case=index), synthetic_native() as (root, native, lock, _):
                mutate(lock)
                write_native_lock(root, lock)
                with self.assertRaises(ValueError):
                    vendor.verified_native(native)

    def test_duplicate_and_nonfinite_runtime_lock_fields_are_rejected(self):
        for data in (b'{"format":1,"format":1}', b'{"format":NaN}'):
            with self.subTest(data=data), synthetic_native() as (root, native, _, _):
                (root / "native/ocr/runtime-lock.json").write_bytes(data)
                with self.assertRaises(ValueError):
                    vendor.verified_native(native)

    def test_native_provider_does_not_read_an_alternative_artifact(self):
        with synthetic_native() as (_, native, _, _):
            (native / "eaa-ocr-core.wasm").unlink()
            (native / "debug-eaa-ocr-core.wasm").write_bytes(b"unused harmless placeholder")
            with self.assertRaisesRegex(ValueError, "Invalid bounded input"):
                vendor.verified_native(native)


@contextmanager
def synthetic_vendor():
    """Tiny valid archives; no dependency on developer downloads or network."""
    with tempfile.TemporaryDirectory(prefix="eaa-vendor-test-") as temp:
        parent = Path(temp).resolve(strict=True)
        archives = parent / "archives"
        destination = parent / "vendor"
        native = parent / "native-build"
        archives.mkdir()
        destination.mkdir()
        native.mkdir()
        notice = b"Reviewed synthetic native notice"
        license_text = b"Synthetic model license fixture"
        model = b"Synthetic raw language model"
        compressed = gzip.compress(model, mtime=0)
        native_files = {"eaa-ocr-core.js": b"synthetic core wrapper", "eaa-ocr-core.wasm": b"synthetic wasm", "CORE-LICENSE.txt": b"synthetic core license"}
        metadata = {"runtimeLock": "native/ocr/runtime-lock.json", "runtimeLockSha256": "0" * 64, "sourceLockSha256": "1" * 64, "bridgeSha256": "2" * 64, "license": {"path": "native/ocr/licenses/TESSERACT-LICENSE.txt", "sha256": hashlib.sha256(native_files["CORE-LICENSE.txt"]).hexdigest()}, "core": {"tesseract": "5.5.5", "leptonica": "1.87.0", "leptonicaPatches": []}, "build": {"codecsDisabled": True, "filesystemApi": False}}
        packages = []
        # Two harmless model archives exercise multi-input preflight independently
        # of the one-archive production selection. Nothing here is an OCR engine.
        for name in ("test-prerequisite", "test-model"):
            members = {"package/4.0.0_best_int/deu.traineddata.gz": compressed}
            content = archive_members(members)
            (archives / (name + ".tgz")).write_bytes(content)
            mapping = {}
            for member, data in members.items():
                target = "deu.traineddata"
                mapping[member] = (target, len(data), hashlib.sha256(data).hexdigest())
            packages.append((name, "https://invalid.example/never-requested", base64.b64encode(hashlib.sha512(content).digest()).decode(), mapping))
        (destination / "THIRD-PARTY-NOTICES.txt").write_bytes(notice)
        (destination / "TESSERACT-LICENSE.txt").write_bytes(license_text)
        (destination / "manifest.json").write_bytes(b'{"previous":true}\n')
        with mock.patch.multiple(vendor, PACKAGES=tuple(packages), NOTICE_SHA256=hashlib.sha256(notice).hexdigest(), MODEL_LICENSE_SHA256=hashlib.sha256(license_text).hexdigest(), MODEL_BYTES=len(model), MODEL_SHA256=hashlib.sha256(model).hexdigest(), MODEL_GZIP_SHA256=hashlib.sha256(compressed).hexdigest()), mock.patch.object(vendor, "verified_native", return_value=(native_files, metadata)):
            yield archives, destination, native


class VendorPublicationTest(unittest.TestCase):
    def test_failed_native_preflight_leaves_the_existing_vendor_unchanged(self):
        with synthetic_vendor() as (archives, destination, native):
            old = directory_bytes(destination)
            with mock.patch.object(vendor, "verified_native", side_effect=ValueError("synthetic native identity differs")):
                with self.assertRaisesRegex(ValueError, "native identity differs"):
                    vendor.rebuild(archives, destination, native)
            self.assertEqual(directory_bytes(destination), old)
            self.assertEqual(sorted(p.name for p in destination.parent.iterdir()), ["archives", "native-build", "vendor"])

    def test_second_archive_failure_leaves_all_existing_bytes_unchanged(self):
        with synthetic_vendor() as (archives, destination, native):
            old = directory_bytes(destination)
            (archives / "test-model.tgz").write_bytes(b"corrupt second archive")
            with self.assertRaisesRegex(ValueError, "Archive verification"):
                vendor.rebuild(archives, destination, native)
            self.assertEqual(directory_bytes(destination), old)
            self.assertEqual(sorted(p.name for p in destination.parent.iterdir()), ["archives", "native-build", "vendor"])

    def test_notice_tamper_is_rejected_without_writing_any_artifact(self):
        with synthetic_vendor() as (archives, destination, native):
            (destination / "THIRD-PARTY-NOTICES.txt").write_bytes(b"unreviewed notice")
            old = directory_bytes(destination)
            with self.assertRaisesRegex(ValueError, "notice or model license"):
                vendor.rebuild(archives, destination, native)
            self.assertEqual(directory_bytes(destination), old)

    def test_changed_retired_file_and_unknown_entries_are_never_removed(self):
        for name in ["worker.min.js", "unrelated-document.txt"]:
            with self.subTest(name=name), synthetic_vendor() as (archives, destination, native):
                (destination / name).write_bytes(b"keep this synthetic file")
                old = directory_bytes(destination)
                with self.assertRaises(ValueError):
                    vendor.rebuild(archives, destination, native)
                self.assertEqual(directory_bytes(destination), old)

    def test_complete_publication_removes_only_verified_retired_files_and_records_transform(self):
        with synthetic_vendor() as (archives, destination, native):
            retired = b"verified previous worker fixture"
            (destination / "worker.min.js").write_bytes(retired)
            with mock.patch.object(vendor, "RETIRED_FILES", {"worker.min.js": hashlib.sha256(retired).hexdigest()}):
                manifest = vendor.rebuild(archives, destination, native)
            self.assertEqual(set(directory_bytes(destination)), vendor.OUTPUT_FILES)
            self.assertEqual(manifest["format"], 3)
            for name, digest in manifest["files"].items():
                self.assertEqual(hashlib.sha256((destination / name).read_bytes()).hexdigest(), digest)
            self.assertEqual(manifest["transforms"][0]["outputSha256"], vendor.MODEL_SHA256)
            self.assertEqual(sorted(p.name for p in destination.parent.iterdir()), ["archives", "native-build", "vendor"])

    def test_staged_io_failure_preserves_existing_set_and_does_not_report_success(self):
        with synthetic_vendor() as (archives, destination, native):
            old = directory_bytes(destination)
            original = vendor.checked_write
            count = 0
            def failing_write(path, data):
                nonlocal count
                original(path, data)
                count += 1
                if count == 3:
                    raise OSError("synthetic disk failure")
            capture = StringIO()
            with mock.patch.object(vendor, "checked_write", failing_write), redirect_stdout(capture):
                with self.assertRaisesRegex(OSError, "synthetic disk failure"):
                    vendor.rebuild(archives, destination, native)
            self.assertEqual(capture.getvalue(), "")
            self.assertEqual(directory_bytes(destination), old)

    def test_failed_publish_restores_previous_complete_directory(self):
        with synthetic_vendor() as (archives, destination, native):
            old = directory_bytes(destination)
            count = 0
            def failing_replace(source, target):
                nonlocal count
                count += 1
                if count == 2:
                    raise OSError("synthetic publish failure")
                os.replace(source, target)
            with self.assertRaisesRegex(OSError, "synthetic publish failure"):
                vendor.rebuild(archives, destination, native, replace=failing_replace)
            self.assertEqual(directory_bytes(destination), old)
            self.assertEqual(sorted(p.name for p in destination.parent.iterdir()), ["archives", "native-build", "vendor"])

    def test_failed_publish_and_rollback_leave_no_partial_public_set(self):
        with synthetic_vendor() as (archives, destination, native):
            old = directory_bytes(destination)
            count = 0
            def failing_replace(source, target):
                nonlocal count
                count += 1
                if count in (2, 3):
                    raise OSError("synthetic blocked rename")
                os.replace(source, target)
            with self.assertRaisesRegex(OSError, "synthetic blocked rename"):
                vendor.rebuild(archives, destination, native, replace=failing_replace)
            self.assertFalse(destination.exists())
            backups = list(destination.parent.glob(".eaa-ocr-previous-*"))
            self.assertEqual(len(backups), 1)
            self.assertEqual(directory_bytes(backups[0]), old)
            self.assertFalse(list(destination.parent.glob(".eaa-ocr-stage-*")))

    def test_model_decompression_rejects_output_above_the_exact_bound(self):
        bomb = gzip.compress(b"x" * 100000, mtime=0)
        with mock.patch.multiple(vendor, MODEL_BYTES=100, MODEL_GZIP_SHA256=hashlib.sha256(bomb).hexdigest()):
            with self.assertRaisesRegex(ValueError, "Bounded raw model differs"):
                vendor.raw_model(bomb)


if __name__ == "__main__":
    unittest.main()
