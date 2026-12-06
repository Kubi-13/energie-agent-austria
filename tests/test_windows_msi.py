"""Build a disposable MSI and inspect its actual database; never install it."""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
POWERSHELL = Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"


@unittest.skipUnless(os.name == "nt" and POWERSHELL.is_file(), "Windows Installer COM requires Windows")
class WindowsMsiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sdk = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Windows Kits/10/bin"
        if not any(sdk.glob("*/x86/Orca-x86_en-us.msi")):
            raise unittest.SkipTest("The Windows SDK Orca schema package is required for MSI build tests")
        cls.temp = tempfile.TemporaryDirectory(prefix="eaa-msi-tests-")
        cls.addClassCleanup(cls.temp.cleanup)
        cls.base = Path(cls.temp.name).resolve()
        cls.payload = cls.base / "payload"
        cls.payload.mkdir()
        cls.manifest = (ROOT / "windows/demo-payload.txt").read_text(encoding="utf-8").splitlines()
        for relative in cls.manifest:
            file = cls.payload / relative
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes((ROOT / "LICENSE").read_bytes() if relative == "LICENSE" else b"Synthetic fixture")
        cls.msi = cls.base / "test.msi"
        result = cls.build(cls.payload, cls.msi)
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)
        cls.data = cls.inspect(cls.msi)

    @classmethod
    def build(cls, payload, output):
        return subprocess.run(
            [str(POWERSHELL), "-NoProfile", "-File", str(ROOT / "windows/build-msi.ps1"),
             "-PayloadDirectory", str(payload), "-OutputPath", str(output), "-Version", VERSION],
            cwd=ROOT, capture_output=True, text=True, timeout=60, env={k: v for k, v in os.environ.items() if k.upper() != "PSMODULEPATH"},
        )

    @classmethod
    def inspect(cls, file):
        # Fixed query script with the path passed as an argument, never interpolated into shell code.
        script = cls.base / "inspect.ps1"
        script.write_text(r'''
param([string]$Path)
$ErrorActionPreference='Stop'
$installer=New-Object -ComObject WindowsInstaller.Installer
$db=$installer.OpenDatabase($Path,0)
function Rows([string]$Table) {
    $view=$db.OpenView('SELECT * FROM `'+$Table+'`'); [void]$view.Execute()
    $rows=New-Object 'System.Collections.Generic.List[object]'
    while($row=$view.Fetch()) {
        $values=New-Object 'System.Collections.Generic.List[string]'
        for($i=1;$i -le $row.FieldCount();$i++) { $values.Add($row.StringData($i)) }
        $rows.Add($values.ToArray()); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($row)
    }
    [void]$view.Close(); [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($view)
    return ,$rows.ToArray()
}
$summary=$db.SummaryInformation(0)
$result=@{Template=$summary.Property(7);WordCount=$summary.Property(15);Tables=(Rows '_Tables');Property=(Rows 'Property');Component=(Rows 'Component');Registry=(Rows 'Registry');File=(Rows 'File');RemoveFile=(Rows 'RemoveFile');Directory=(Rows 'Directory');Upgrade=(Rows 'Upgrade');Execute=(Rows 'InstallExecuteSequence');Shortcut=(Rows 'Shortcut');Launch=(Rows 'LaunchCondition');Control=(Rows 'Control');AppSearch=(Rows 'AppSearch');RegLocator=(Rows 'RegLocator')}
$result|ConvertTo-Json -Depth 10 -Compress
''', encoding="ascii")
        result = subprocess.run([str(POWERSHELL), "-NoProfile", "-File", str(script), str(file)],
                                capture_output=True, text=True, timeout=30, env={k: v for k, v in os.environ.items() if k.upper() != "PSMODULEPATH"})
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)
        return json.loads(result.stdout)

    def test_per_user_without_custom_actions_services_or_elevation(self):
        tables = {row[0] for row in self.data["Tables"]}
        self.assertFalse(tables & {"CustomAction", "ServiceInstall", "ServiceControl", "Environment"})
        self.assertTrue({"AppSearch", "Signature", "RegLocator"} <= tables,
                        "AppSearch requires the Signature table even for a raw registry locator")
        props = dict(self.data["Property"])
        self.assertNotIn("ALLUSERS", props)
        self.assertEqual(self.data["Template"], "x64;1031")
        self.assertEqual(self.data["WordCount"], 10)
        self.assertEqual(props["MSIRESTARTMANAGERCONTROL"], "Disable")
        self.assertTrue(any(row[0] == "NOT ALLUSERS" for row in self.data["Launch"]))
        self.assertTrue(all(int(row[3]) == 260 and row[5] for row in self.data["Component"]))
        self.assertTrue(all(row[1] == "1" for row in self.data["Registry"]), "only HKCU may be written")
        self.assertIn("_Validation", tables)
        self.assertEqual(props["ErrorDialog"], "ErrorDlg")

    def test_payload_and_cleanup_are_limited_to_program_files(self):
        self.assertEqual(len(self.data["File"]), len(self.manifest))
        names = {row[2].split("|", 1)[-1] for row in self.data["File"]}
        self.assertEqual(names, {Path(relative).name for relative in self.manifest})
        for row in self.data["RemoveFile"]:
            self.assertEqual(row[2], "", "only empty program directories may be removed")
            self.assertEqual(row[4], "2")
            self.assertNotIn(row[3], {"LocalAppDataFolder", "ProgramMenuFolder"})
        directories = {row[0]: row for row in self.data["Directory"]}
        self.assertEqual(directories["INSTALLDIR"][1:], ["ProgramsDirectory", "EAADEMO|EnergieAgentAustriaDemo"])
        self.assertEqual(directories["ApplicationMenu"][2], "EAADEMO|Energie Agent Austria Demo")
        self.assertTrue(all(row[2].startswith(r"Software\EnergieAgentAustria\DemoInstaller")
                            for row in self.data["Registry"]))
        self.assertEqual(directories["ProgramsDirectory"][1], "LocalAppDataFolder")
        self.assertIn(["INSTALLDIR", "PreviousInstallDirectory"], self.data["AppSearch"])
        self.assertTrue(any(row[0] == "PreviousInstallDirectory" and row[1] == "1" and row[3] == "InstallDir"
                            for row in self.data["RegLocator"]))
        self.assertTrue(any(row[0] == "RInstallDirectory" and row[1] == "1" and row[4] == "[INSTALLDIR]"
                            for row in self.data["Registry"]), "uninstall must restore the actual installation directory")

    def test_upgrade_is_transactional_and_downgrade_is_detected(self):
        actions = {row[0]: int(row[2]) for row in self.data["Execute"]}
        self.assertLess(actions["InstallInitialize"], actions["RemoveExistingProducts"])
        self.assertLess(actions["RemoveExistingProducts"], actions["ProcessComponents"])
        self.assertLess(actions["InstallFiles"], actions["InstallFinalize"])
        self.assertTrue(any(row[4] == "2" and row[6] == "EAANEWERPRODUCTS" for row in self.data["Upgrade"]))
        self.assertIn("EAANEWERPRODUCTS", dict(self.data["Property"])["SecureCustomProperties"])

    def test_product_identity_and_upgrade_range_cover_published_alpha3(self):
        # These identities were read from the published v0.17.1-alpha.3 MSI.
        family = "{C300441B-916E-5297-BE1E-4B9884521915}"
        old_product = "{E43606CD-DA95-5012-8885-583C010A9EB6}"
        props = dict(self.data["Property"])
        self.assertEqual(props["ProductVersion"], VERSION)
        self.assertGreater(tuple(map(int, VERSION.split("."))), (0, 17, 1))
        self.assertEqual(props["UpgradeCode"], family)
        self.assertNotEqual(props["ProductCode"], old_product)
        self.assertIn([family, "", VERSION, "", "1", "ALL", "EAAOLDPRODUCTS"], self.data["Upgrade"])
        self.assertIn([family, VERSION, "", "", "2", "", "EAANEWERPRODUCTS"], self.data["Upgrade"])

    def test_license_ui_and_non_advertised_start_menu_are_present(self):
        controls = self.data["Control"]
        self.assertTrue(any(row[0] == "WelcomeDlg" and row[2] == "ScrollableText" and "MIT License" in row[9] for row in controls))
        self.assertTrue(all(row[1] == "ApplicationMenu" and row[4].startswith("[#") for row in self.data["Shortcut"]))
        self.assertEqual(len(self.data["Shortcut"]), 1)
        shortcut = self.data["Shortcut"][0]
        index_file = next(row for row in self.data["File"] if row[2].endswith("|index.html"))
        self.assertEqual(shortcut[4], "[#" + index_file[0] + "]")
        self.assertEqual(shortcut[5], "")
        self.assertEqual(shortcut[2].split("|")[-1], "Energie Agent Austria Demo")
        self.assertTrue(any(row[0] == "FilesInUse" and row[2] == "ListBox" and row[8] == "FileInUseProcess" for row in controls))
        error_buttons = [row for row in controls if row[0] == "ErrorDlg" and row[2] == "PushButton"]
        self.assertEqual(len(error_buttons), 7)
        self.assertTrue(all(not row[10] for row in error_buttons), "Error-dialog buttons must not have a tab-order chain")

    def test_existing_msi_cannot_be_overwritten(self):
        before = self.msi.read_bytes()
        result = self.build(self.payload, self.msi)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.msi.read_bytes(), before)

    def test_portal_code_cannot_be_added_to_demo_package(self):
        folder = self.payload / "portal_test"
        folder.mkdir()
        unexpected = folder / "main.cjs"
        unexpected.write_text("// Synthetic fixture", encoding="ascii")
        try:
            destination = self.base / "with-portal.msi"
            result = self.build(self.payload, destination)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(destination.exists())
        finally:
            unexpected.unlink()
            folder.rmdir()

    def test_private_payload_files_are_rejected_before_publication(self):
        private_file = self.payload / "private.key"
        private_file.write_text("SYNTHETIC NOT A KEY", encoding="ascii")
        try:
            destination = self.base / "rejected.msi"
            result = self.build(self.payload, destination)
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse(destination.exists())
        finally:
            private_file.unlink()


if __name__ == "__main__":
    unittest.main()
