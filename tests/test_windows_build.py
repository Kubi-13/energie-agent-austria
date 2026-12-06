"""Local packaging checks. No real account, download, installer or machine settings."""
from __future__ import annotations

import hashlib
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from types import SimpleNamespace
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_windows as build


class WindowsBuildTest(unittest.TestCase):
    @unittest.skipUnless(os.name == "nt", "Windows MSI build command")
    def test_unsigned_msi_uses_the_same_version_slot_and_can_be_recovered_after_a_committed_write(self):
        import release_identity as identity
        project = build.ROOT
        for interrupt in (False, True):
            with self.subTest(interrupt=interrupt), tempfile.TemporaryDirectory() as temp:
                # Windows TEMP can use an 8.3 alias. The build intentionally
                # rejects ambiguous output roots, so resolve the owned fixture
                # before passing it to the real directory safety checks.
                root = Path(temp).resolve()
                version = "1.2.3"
                (root / "VERSION").write_text(version, encoding="utf-8")
                register = root / "register"
                register.mkdir()
                (register / "audited.json").write_bytes((project / "releases/identities/audited.json").read_bytes())
                candidate_bytes = b"synthetic unsigned demo MSI"
                digest = hashlib.sha256(candidate_bytes).hexdigest()
                name = f"Energie-Agent-Austria-{version}-Windows-Demo-x64.msi"
                sdk_tool = root / "signtool.exe"
                sdk_tool.write_bytes(b"fixture")

                def check_version(value, *, platform):
                    identity.require_new_version(value, register, platform=platform)

                def bind(value, platform, path):
                    identity.bind_package(value, platform, path, register)
                    if interrupt:
                        raise OSError("simulated failure after the record became durable")

                def unsigned_only(args):
                    self.assertTrue(args[4].endswith("build-msi.ps1"))
                    self.assertNotIn("-PublisherSigned", args)
                    Path(args[args.index("-OutputPath") + 1]).write_bytes(candidate_bytes)
                    return ""

                stderr = io.StringIO()
                fake_module = SimpleNamespace(require_new_version=check_version, bind_package=bind)
                with mock.patch.object(build, "ROOT", root), mock.patch.object(build, "checked_source",
                     side_effect=lambda rel: (root if rel == "VERSION" else project) / rel), \
                     mock.patch.dict(sys.modules, {"release_identity": fake_module}), \
                     mock.patch.object(build, "command", side_effect=unsigned_only) as invoke, \
                     redirect_stdout(io.StringIO()), redirect_stderr(stderr):
                    with mock.patch.object(sys, "argv", ["build_windows"]):
                        self.assertEqual(build.main(), 1 if interrupt else 0, stderr.getvalue())
                    self.assertEqual((register / f"{version}-windows.sha256").read_text().strip(), digest)
                    with mock.patch.object(sys, "argv", ["build_windows", "--release", "--sign-thumbprint", "A"*40,
                                                         "--signtool", str(sdk_tool)]):
                        self.assertEqual(build.main(), 1)
                    self.assertEqual(invoke.call_count, 1)
                target = root / "output" / "windows-demo" / version
                if interrupt:
                    self.assertFalse(target.exists())
                    paths = list(target.parent.glob("windows-msi-stage-*/bundle/" + name))
                    self.assertEqual(len(paths), 1)
                    package = paths[0]
                    self.assertIn(str(package), stderr.getvalue())
                    self.assertIn(digest, stderr.getvalue())
                else:
                    package = target / name
                self.assertEqual(package.read_bytes(), candidate_bytes)
                self.assertEqual(package.with_suffix(".msi.sha256").read_text().split()[0], digest)
                self.assertFalse(json.loads((package.parent / "build-inventory.json").read_text())["publisher_signed"])

    @unittest.skipUnless(os.name == "nt", "Windows release command")
    def test_release_binds_only_verified_bytes_before_exposing_any_deliverable(self):
        project = build.ROOT
        cert = "AC" * 20
        for scenario in ("missing_timestamp", "wrong_signer", "version_already_bound", "move_unavailable", "ok"):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as temp:
                # Keep the synthetic ROOT canonical even when TEMP is an alias;
                # production path/junction validation remains fully enabled.
                root = Path(temp).resolve()
                tool = root / "signtool.exe"
                tool.write_bytes(b"synthetic tool; subprocess is mocked")
                version = "1.3.8"
                (root / "VERSION").write_text(version, encoding="utf-8")
                name = f"Energie-Agent-Austria-{version}-Windows-Demo-x64.msi"
                target = root / "output" / "windows-release" / version
                calls = []

                def fake_command(args):
                    if args[4].endswith("build-msi.ps1"):
                        self.assertIn("-PublisherSigned", args)
                        Path(args[args.index("-OutputPath") + 1]).write_bytes(b"fixture-unsigned")
                        calls.append("build")
                        return ""
                    self.assertTrue(args[4].endswith("sign-release.ps1"))
                    self.assertEqual(args[args.index("-Thumbprint") + 1], cert)
                    candidate = Path(args[args.index("-MsiPath") + 1])
                    candidate.write_bytes(b"fixture-after-signing")
                    calls.append("sign")
                    return json.dumps({"signer_sha1": cert if scenario != "wrong_signer" else "0" * 40,
                                       "signer_sha256": "a" * 64,
                                       "timestamp_certificate_sha256": "" if scenario == "missing_timestamp" else "b" * 64})

                def bind(value, platform, file):
                    self.assertEqual((value, platform, file.name), (version, "windows", name))
                    self.assertEqual(file.read_bytes(), b"fixture-after-signing")
                    self.assertFalse(target.exists())
                    calls.append("bind")
                    if scenario == "version_already_bound":
                        raise ValueError("version already bound")
                    if scenario == "move_unavailable":
                        target.mkdir()

                def check_version(value, *, platform):
                    self.assertEqual((value, platform), (version, "windows"))
                    calls.append("version")
                ledger = SimpleNamespace(require_new_version=check_version, bind_package=bind)
                args = ["build_windows", "--release", "--sign-thumbprint", cert.lower(), "--signtool", str(tool)]
                stderr = io.StringIO()
                with mock.patch.object(build, "ROOT", root), mock.patch.object(build, "checked_source",
                     side_effect=lambda rel: (root if rel == "VERSION" else project) / rel), \
                     mock.patch.object(build, "command", side_effect=fake_command), mock.patch.object(sys, "argv", args), \
                     mock.patch.dict(sys.modules, {"release_identity": ledger}), redirect_stdout(io.StringIO()), redirect_stderr(stderr):
                    result = build.main()
                if scenario == "ok":
                    self.assertEqual(result, 0, stderr.getvalue())
                    self.assertEqual(calls, ["version", "build", "sign", "bind"])
                    digest = hashlib.sha256((target / name).read_bytes()).hexdigest()
                    self.assertEqual((target / (name + ".sha256")).read_text().split()[0], digest)
                    inventory = json.loads((target / "build-inventory.json").read_text())
                    self.assertEqual(inventory["installer_sha256"], digest)
                    self.assertEqual(inventory["signing"]["signer_sha1"], cert)
                    self.assertTrue(inventory["publisher_signed"])
                elif scenario == "move_unavailable":
                    self.assertEqual(result, 1)
                    self.assertFalse((target / name).exists())
                    kept = list(target.parent.glob("windows-msi-stage-*/bundle/" + name))
                    self.assertEqual(len(kept), 1)
                    self.assertEqual(kept[0].read_bytes(), b"fixture-after-signing")
                else:
                    self.assertEqual(result, 1)
                    self.assertFalse(target.exists())
                    self.assertEqual(calls, ["version", "build", "sign"] + (["bind"] if scenario == "version_already_bound" else []))

    @unittest.skipUnless(os.name == "nt", "Windows Authenticode")
    def test_signing_helper_rejects_an_unsigned_tool_before_execution(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            tool = root / "signtool.exe"
            tool.write_bytes(b"non executable test fixture")
            candidate = root / "demo.msi"
            candidate.write_bytes(b"synthetic MSI input")
            ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
            with self.assertRaisesRegex(ValueError, "valid Microsoft signature"):
                build.command([str(ps), "-NoProfile", "-NonInteractive", "-File", str(build.ROOT / "windows/sign-release.ps1"),
                               "-MsiPath", str(candidate), "-SignToolPath", str(tool), "-Thumbprint", "A" * 40])
            self.assertEqual(candidate.read_bytes(), b"synthetic MSI input")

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
            "LICENSE", "README.txt", "app.ico", "dist/hausgarten.png",
            "dist/modules/agent-port.js", "dist/modules/day-analysis.js", "dist/modules/flow-demo.js",
            "dist/modules/comfort-analysis.js",
            "dist/modules/local-store.js", "dist/modules/backup-crypto.js", "dist/modules/backup-data.js",
            "dist/modules/backup-port.js", "dist/modules/backup-view.js",
            "dist/modules/meter-catalog.js", "dist/modules/operator-directory.js", "dist/modules/net-tariff.js",
            "dist/modules/source-registry.js", "dist/modules/daily-read.js", "dist/modules/wienernetze-demo.js",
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
