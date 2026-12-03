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

    def test_demo_payload_contains_only_the_local_webpage_and_notices(self):
        expected = {
            "LICENSE", "README.txt", "app.ico",
            "dist/modules/agent-port.js", "dist/modules/day-analysis.js",
            "windows/demo/index.html", "windows/demo/demo.js", "windows/demo/demo.css",
        }
        with tempfile.TemporaryDirectory() as temp:
            payload = Path(temp)
            hashes = build.prepare_payload(payload)
            self.assertEqual(set(hashes), expected)
            self.assertEqual({p.relative_to(payload).as_posix() for p in payload.rglob("*") if p.is_file()}, expected)
            for relative, digest in hashes.items():
                self.assertEqual(digest, hashlib.sha256((payload / relative).read_bytes()).hexdigest())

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
