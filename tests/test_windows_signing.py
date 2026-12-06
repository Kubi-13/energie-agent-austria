"""Fail-closed signing boundary. Synthetic paths only; no certificates or signing."""
from __future__ import annotations

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_windows as build


class DisabledWindowsSigningTest(unittest.TestCase):
    def test_direct_package_build_refuses_every_supplied_signing_parameter_before_io(self):
        for thumbprint, tool in (("A" * 40, None), (None, Path("missing-tool")), ("", None),
                                 ("A" * 40, Path("signtool.exe"))):
            with self.subTest(thumbprint_supplied=thumbprint is not None, tool_supplied=tool is not None), tempfile.TemporaryDirectory() as temp:
                root = Path(temp).resolve()
                work, bundle = root / "work", root / "bundle"
                with mock.patch.object(build, "prepare_payload") as prepare, mock.patch.object(build, "command") as command:
                    with self.assertRaisesRegex(ValueError, "Publisher signing is disabled"):
                        build.build_package(work, bundle, "1.2.3", thumbprint, tool)
                prepare.assert_not_called()
                command.assert_not_called()
                self.assertFalse(work.exists())
                self.assertFalse(bundle.exists())

    def test_release_environment_variables_cannot_enable_signing(self):
        # These unrecognised values demonstrate that no undocumented environment
        # bypass can activate the old signer path. No real key/tool is supplied.
        for value in ("1", "true", "allow"):
            with self.subTest(value=value), mock.patch.dict(os.environ, {
                "EAA_ENABLE_WINDOWS_SIGNING": value,
                "EAA_SIGNER_WORKSPACE": "synthetic-untrusted-workspace",
            }), mock.patch.object(sys, "argv", ["build_windows", "--release"]), \
                 mock.patch.object(build, "checked_source") as source, \
                 mock.patch.object(build, "command") as command, \
                 redirect_stdout(StringIO()), redirect_stderr(StringIO()) as error:
                self.assertEqual(build.main(), 1)
                self.assertIn("Publisher signing is disabled", error.getvalue())
                source.assert_not_called()
                command.assert_not_called()

    @unittest.skipUnless(os.name == "nt", "Windows PowerShell entry point")
    def test_standalone_helper_never_reaches_file_certificate_or_process_operations(self):
        ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
        helper = build.ROOT / "windows/sign-release.ps1"
        # All paths and credentials below are invented. Intercepts would leave a
        # marker if the helper touched file/certificate/tool invocation functions.
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            sentinel = root / "unexpected-operation.txt"
            script = root / "invoke-disabled-helper.ps1"
            def literal(path):
                return "'" + str(path).replace("'", "''") + "'"
            script.write_text(
                "$ErrorActionPreference='Stop'\n"
                "$sentinel=" + literal(sentinel) + "\n"
                "function Get-Item { [IO.File]::WriteAllText($sentinel,'file'); throw 'unexpected-file-read' }\n"
                "function Get-AuthenticodeSignature { [IO.File]::WriteAllText($sentinel,'certificate'); throw 'unexpected-certificate-read' }\n"
                "function Start-Process { [IO.File]::WriteAllText($sentinel,'process'); throw 'unexpected-process' }\n"
                "& " + literal(helper) + " -MsiPath 'missing-demo.msi' -SignToolPath 'missing-signtool.exe' -Thumbprint '" + "A" * 40 + "'\n",
                encoding="utf-8",
            )
            result = subprocess.run([str(ps), "-NoProfile", "-NonInteractive", "-File", str(script)],
                                    capture_output=True, text=True, timeout=20)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Publisher signing is disabled", result.stdout + result.stderr)
            self.assertFalse(sentinel.exists())


if __name__ == "__main__":
    unittest.main()
