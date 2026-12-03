"""Local packaging checks. No real account, download, installer or machine settings."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_windows as build


class WindowsBuildTest(unittest.TestCase):
    def test_dotdot_build_directory_is_rejected_before_creation(self):
        with tempfile.TemporaryDirectory() as temp:
            parent = Path(temp)
            allowed = parent / "allowed"
            with self.assertRaises(ValueError):
                build.checked_directory(allowed / ".." / "outside", allowed)
            self.assertFalse((parent / "outside").exists())
            self.assertFalse(allowed.exists())

    def test_managed_build_tools_receive_no_inherited_activation_or_compiler_overrides(self):
        hostile = {"APPDOMAIN_MANAGER_ASM": "SyntheticManager", "COR_ENABLE_PROFILING": "1", "COMPLUS_Version": "fixture", "CL": "/bad", "LIB": "fixture", "KEEP_TEST": "allowed"}
        result = subprocess.CompletedProcess([], 0, stdout="ok", stderr="")
        with mock.patch.dict(os.environ, hostile, clear=True), mock.patch.object(build.subprocess, "run", return_value=result) as run:
            self.assertEqual(build.command(["synthetic-tool"]), "ok")
            child = run.call_args.kwargs["env"]
            self.assertEqual(child, {"KEEP_TEST": "allowed"})

    def test_outside_build_directory_is_rejected_before_it_is_created(self):
        with tempfile.TemporaryDirectory() as temp:
            parent = Path(temp)
            target = parent / "outside"
            with self.assertRaises(ValueError):
                build.checked_directory(target, parent / "allowed")
            self.assertFalse(target.exists())

    def test_bad_cached_runtime_is_rejected_without_using_network(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve(strict=True)
            cache = root / "private/windows-build-cache"
            cache.mkdir(parents=True)
            (cache / build.NODE_ARCHIVE).write_bytes(b"not an official runtime")
            with mock.patch.object(build, "ROOT", root), mock.patch.object(build.urllib.request, "build_opener") as network:
                with self.assertRaisesRegex(ValueError, "not authentic"):
                    build.runtime_archive(False)
                network.assert_not_called()

    def test_missing_runtime_requires_explicit_download_option(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve(strict=True)
            with mock.patch.object(build, "ROOT", root), mock.patch.object(build.urllib.request, "build_opener") as network:
                with self.assertRaisesRegex(ValueError, "download-runtime"):
                    build.runtime_archive(False)
                network.assert_not_called()

    def test_archive_extraction_is_an_exact_allowlist_and_never_follows_zip_paths(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            archive = root / "fixture.zip"
            prefix = "node-v" + build.NODE_VERSION + "-win-x64/"
            with zipfile.ZipFile(archive, "w") as z:
                z.writestr(prefix + "node.exe", b"SYNTHETIC_NONEXECUTABLE")
                z.writestr(prefix + "LICENSE", b"SYNTHETIC_LICENSE")
                z.writestr("../../escape.txt", b"must not extract")
                z.writestr(prefix + "install-script.cmd", b"must not execute")
            payload = root / "payload"
            payload.mkdir()
            build.extract_runtime(archive, payload)
            self.assertEqual(sorted(f.relative_to(payload).as_posix() for f in payload.rglob("*") if f.is_file()), ["THIRD-PARTY-NOTICES.txt", "runtime/node.exe"])
            self.assertFalse((root / "escape.txt").exists())

    def test_source_links_and_traversal_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "project"
            root.mkdir()
            outside = root.parent / "outside.cjs"
            outside.write_text("private")
            with mock.patch.object(build, "ROOT", root):
                with self.assertRaises(ValueError):
                    build.checked_source("../outside.cjs")
                with self.assertRaises(ValueError):
                    build.checked_source("missing.cjs")

    def test_ico_wraps_owned_png_without_reencoding_or_network(self):
        png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 8 + struct.pack(">II", 192, 192) + b"fixture"
        result = build.icon_bytes(png)
        self.assertEqual(struct.unpack("<HHH", result[:6]), (0, 1, 1))
        self.assertEqual(result[22:], png)
        with self.assertRaises(ValueError):
            build.icon_bytes(b"invalid")

    @unittest.skipUnless(os.name == "nt", "Windows .NET launcher verification")
    def test_compiled_launcher_rejects_modified_missing_files_and_unknown_arguments(self):
        csc = Path(os.environ["SystemRoot"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        if not csc.is_file():
            self.skipTest("Windows .NET Framework compiler is unavailable")
        with tempfile.TemporaryDirectory(prefix="eaa-launcher-test-") as temp:
            root = Path(temp)
            item = root / "payload.cjs"
            item.write_bytes(b"SYNTHETIC_NONEXECUTABLE")
            digest = hashlib.sha256(item.read_bytes()).hexdigest()
            constants = root / "Integrity.cs"
            constants.write_text('internal static class PayloadIntegrity { internal static readonly System.Collections.Generic.Dictionary<string,string> Files = new System.Collections.Generic.Dictionary<string,string> {{"payload.cjs","' + digest + '"}}; }')
            exe = root / "test.exe"
            subprocess.run([str(csc), "/nologo", "/target:winexe", "/platform:x64", "/r:System.Windows.Forms.dll", "/out:" + str(exe), str(build.ROOT / "windows/Launcher.cs"), str(constants)], check=True, capture_output=True)
            def invoke(*args):
                return subprocess.run([str(exe), *args], timeout=15, capture_output=True).returncode
            self.assertEqual(invoke("--self-test"), 0)
            self.assertEqual(invoke("--arbitrary-path", "C:\\Windows"), 64)
            item.write_bytes(b"TAMPERED")
            self.assertEqual(invoke("--self-test"), 3)
            item.unlink()
            self.assertEqual(invoke("--self-test"), 1)


if __name__ == "__main__":
    unittest.main()
