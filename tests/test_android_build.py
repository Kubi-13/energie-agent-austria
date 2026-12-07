from html.parser import HTMLParser
from pathlib import Path
import sys
import tempfile
import re
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch
from subprocess import CompletedProcess

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_android import (AUDITED_TEST_SIGNER, NATIVE_ASSETS, RELEASE_PACKAGE, RELEASE_PASSWORD_ENV, SHARED_ASSETS, TEST_PACKAGE,
                           build, checked_file, command, prepare_assets, release_signer, tools_at, verify_identity,
                           verify_release_certificate)


class AndroidBuildTest(unittest.TestCase):
    def test_private_preparation_has_separate_identity_and_no_network_permission(self):
        root = Path(__file__).resolve().parents[1]
        ns = '{http://schemas.android.com/apk/res/android}'
        manifest = ET.fromstring((root / 'android/pilot/AndroidManifest.xml').read_text(encoding='utf-8'))
        self.assertEqual(manifest.get('package'), 'at.energieagent.austria.pilot')
        self.assertNotIn('android.permission.INTERNET', {p.get(ns + 'name') for p in manifest.findall('uses-permission')})
        app = manifest.find('application')
        self.assertEqual(app.get(ns + 'allowBackup'), 'false')
        self.assertEqual(app.get(ns + 'debuggable'), 'false')
        exported = [a.get(ns + 'name') for a in app.findall('activity') if a.get(ns + 'exported') == 'true']
        self.assertEqual(exported, ['at.energieagent.austria.PilotSetupActivity'])
        for service in app.findall('service'):
            self.assertEqual(service.get(ns + 'permission'), 'android.permission.BIND_JOB_SERVICE')
        policy = (root / 'android/src/at/energieagent/austria/PilotConnectionPolicy.java').read_text(encoding='utf-8')
        self.assertRegex(policy, r'boolean\s+accountProfileConfirmed\(\)\s*\{\s*return false;\s*\}')

    def test_pilot_cannot_use_release_signing_or_consume_example_package_identity(self):
        with tempfile.TemporaryDirectory() as temp:
            directory = Path(temp)
            with patch('build_android.require_new_version', side_effect=RuntimeError('stop-before-toolchain')) as reserve:
                with self.assertRaisesRegex(RuntimeError, 'stop-before-toolchain'):
                    build(directory, directory, directory, pilot=True)
                self.assertEqual(reserve.call_args.kwargs['platform'], 'android-pilot')
                reserve.reset_mock()
                with self.assertRaises(ValueError):
                    build(directory, directory, directory, pilot=True, release=True)
                reserve.assert_not_called()

    def test_working_copy_line_endings_do_not_change_first_party_assets_or_vendor_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "source"
            first = root / "dist/modules/first.js"
            vendor = root / "dist/vendor/pinned.js"
            image = root / "dist/image.png"
            for file in (first, vendor, image):
                file.parent.mkdir(parents=True, exist_ok=True)
            first.write_bytes(b"first\r\nsecond\r\n")
            vendor.write_bytes(b"pinned\r\nbytes\r\n")
            image.write_bytes(b"\x89PNG\r\n\x1a\n")
            one, two = Path(temp) / "one", Path(temp) / "two"
            with patch("build_android.ROOT", root), patch("build_android.SHARED_ASSETS", ("modules/first.js", "vendor/pinned.js", "image.png")), patch("build_android.NATIVE_ASSETS", ()):
                prepare_assets(one, "0.17.48")
                first.write_bytes(b"first\nsecond\n")
                prepare_assets(two, "0.17.48")
            self.assertEqual((one / "modules/first.js").read_bytes(), (two / "modules/first.js").read_bytes())
            self.assertEqual((one / "vendor/pinned.js").read_bytes(), vendor.read_bytes())
            self.assertEqual((one / "image.png").read_bytes(), image.read_bytes())

    def test_native_request_policy_matches_every_bundled_asset(self):
        source = (Path(__file__).resolve().parents[1] / "android/src/at/energieagent/austria/ContentPolicy.java").read_text(encoding="utf-8")
        match = re.search(r"Arrays\.asList\((.*?)\)\)\)", source, re.S)
        self.assertIsNotNone(match, "Native asset policy must remain inspectable")
        allowed = set(re.findall(r'"([^"\n]+)"', match.group(1)))
        self.assertEqual(allowed, set(NATIVE_ASSETS) | set(SHARED_ASSETS))
        fixture = (Path(__file__).resolve().parents[1] / "android/instrumentation/src/at/energieagent/austria/smoke/NativeSmokeInstrumentation.java").read_text(encoding="utf-8")
        fixture_assets = re.search(r"ASSETS = \{(.*?)\};", fixture, re.S)
        self.assertIsNotNone(fixture_assets)
        self.assertEqual(set(re.findall(r'"([^"\n]+)"', fixture_assets.group(1))), allowed)

    def test_android_bundle_omits_browser_storage_api_clients_serviceworkers_and_private_files(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp)
            prepare_assets(target, "0.15.0")
            names = {path.relative_to(target).as_posix() for path in target.rglob("*") if path.is_file()}
            self.assertEqual(names, set(NATIVE_ASSETS) | set(SHARED_ASSETS))
            for name in ("android-platform.js", "local-sw.js", "sw.js", "modules/day-client.js", "modules/browser-platform.js",
                         "modules/day-integration.js", "modules/passkey-vault.js", "modules/passkey-gate.js"):
                self.assertNotIn(name, names)
            self.assertIn("v0.15.0", (target / "day.html").read_text(encoding="utf-8"))
            assets = []
            class Links(HTMLParser):
                def handle_starttag(self, tag, attrs):
                    attrs = dict(attrs)
                    if tag == "script":
                        self_outer.assertIn("src", attrs)
                        assets.append(attrs["src"])
                    if tag == "link":
                        assets.append(attrs["href"])
            self_outer = self
            Links().feed((target / "day.html").read_text(encoding="utf-8"))
            self.assertTrue(set(assets).issubset(names))
            html = (target / "day.html").read_text(encoding="utf-8")
            self.assertIn("connect-src 'self'", html)
            self.assertIn("worker-src 'self'", html)
            self.assertIn("frame-src 'none'", html)
            self.assertNotIn("unsafe-inline", html)

    def test_activity_exposes_only_separate_new_household_and_invoice_capabilities(self):
        source = (Path(__file__).resolve().parents[1] / "android/src/at/energieagent/austria/MainActivity.java").read_text(encoding="utf-8")
        for capability in ("new NativeBridge", "AndroidStorage", "StoreLease", "EnergyAndroidHost"):
            self.assertNotIn(capability, source)
        self.assertEqual(re.findall(r'addJavascriptInterface\((\w+), "([^"]+)"\)', source),
                         [("invoiceImages", "InvoiceHost"), ("invoiceSetup", "InvoiceSetupHost"), ("backupFiles", "BackupHost"), ("household", "HouseholdHost"), ("meterDocuments", "MeterDocumentsHost"), ("wienerNetze", "WienerNetzeHost"), ("noeExample", "NoeExampleHost"), ("historyBackup", "HistoryBackupHost"), ("noeHistoryBackup", "NetzNoeHistoryBackupHost")])
        self.assertIn('setAllowFileAccess(false)', source)
        self.assertIn('setAllowContentAccess(false)', source)
        self.assertIn('setBlockNetworkLoads(true)', source)
        self.assertIn("connect-src 'self'", source)
        self.assertIn("worker-src 'self'", source)
        self.assertNotIn("unsafe-inline", source)
        self.assertIn("img-src 'self' blob:", source)

    def test_new_household_native_storage_is_fixed_separate_and_compare_and_swap_bound(self):
        root = Path(__file__).resolve().parents[1]
        native = root / 'android/src/at/energieagent/austria'
        storage = (native / 'HouseholdStorage.java').read_text(encoding='utf-8')
        bridge = (native / 'HouseholdBridge.java').read_text(encoding='utf-8')
        lease = (native / 'HouseholdLease.java').read_text(encoding='utf-8')
        for forbidden in ('household-v1.enc', 'last-manager-private-v1', 'invoice-setup-v1.enc', 'energie-invoice-setup-v1',
                          'AndroidStorage', 'NativeBridge', 'listFiles(', 'java.net', 'getExternal', 'getFilesDir('):
            for code in (storage, bridge, lease):
                self.assertNotIn(forbidden, code)
        for required in ('getNoBackupFilesDir()', 'household-v2.enc', 'energie-household-v2', 'AtomicFile',
                         'getFD().sync()', 'Arrays.equals(ciphertext, read())', 'key-delete-failed', 'delete-failed'):
            self.assertIn(required, storage)
        self.assertEqual(re.findall(r'@JavascriptInterface public String (\w+)\(', bridge), ['read', 'write', 'remove'])
        self.assertIn('lease.write(text, expectedRevision)', bridge)
        self.assertIn('lease.remove(expectedRevision)', bridge)
        self.assertIn('lease.failureRevision()', bridge)
        self.assertIn('new SecureRandom().nextBytes(random)', lease)
        self.assertIn('synchronized (LOCK)', lease)
        self.assertIn('if (!text.equals(store.read()))', lease)
        self.assertIn('if (store.read() != null)', lease)
        self.assertIn('9_999_999_999_999_999L', lease)

    def test_invoice_capabilities_are_separate_and_camera_is_private(self):
        root = Path(__file__).resolve().parents[1]
        namespace = '{http://schemas.android.com/apk/res/android}'
        manifest = ET.fromstring((root / 'android/AndroidManifest.xml').read_text(encoding='utf-8'))
        self.assertEqual(set(item.get(namespace + 'name') for item in manifest.findall('uses-permission')), {'android.permission.CAMERA','android.permission.ACCESS_NETWORK_STATE','android.permission.RECEIVE_BOOT_COMPLETED'})
        jobs = manifest.findall('application/service')
        self.assertEqual(len(jobs),1)
        self.assertEqual(jobs[0].get(namespace + 'name'),'at.energieagent.austria.ExampleHistoryJobService')
        self.assertEqual(jobs[0].get(namespace + 'permission'),'android.permission.BIND_JOB_SERVICE')
        self.assertEqual(jobs[0].get(namespace + 'exported'),'true')
        camera = next(item for item in manifest.findall('application/activity') if item.get(namespace + 'name').endswith('.InvoiceCameraActivity'))
        self.assertEqual(camera.get(namespace + 'exported'), 'false')
        storage = (root / 'android/src/at/energieagent/austria/InvoiceStorage.java').read_text(encoding='utf-8')
        self.assertIn('getNoBackupFilesDir()', storage)
        self.assertIn('invoice-setup-v1.enc', storage)
        self.assertIn('energie-invoice-setup-v1', storage)
        self.assertNotIn('household-v1.enc', storage)
        self.assertNotIn('last-manager-private-v1', storage)
        for name, methods in [('InvoiceSetupBridge.java', ['read', 'save', 'clear']), ('InvoiceImagesBridge.java', ['requestImage', 'requestMeterImage', 'cancelImage']),
                              ('BackupFilesBridge.java', ['open', 'save', 'saveMeasurements', 'cancel'])]:
            code = (root / 'android/src/at/energieagent/austria' / name).read_text(encoding='utf-8')
            self.assertEqual(re.findall(r'@JavascriptInterface public (?:String|void) (\w+)\(', code), methods)

    def test_backup_native_file_port_has_no_profile_key_or_network_capability(self):
        root = Path(__file__).resolve().parents[1]
        bridge = (root / 'android/src/at/energieagent/austria/BackupFilesBridge.java').read_text(encoding='utf-8')
        for forbidden in ('AndroidStorage', 'InvoiceStorage', 'EncryptedStore', 'StoreLease', 'KeyStore', 'java.net', 'getFilesDir',
                          'new File(', 'deleteDocument', 'takePersistableUriPermission', 'household-v1.enc', 'last-manager-private-v1'):
            self.assertNotIn(forbidden, bridge)
        for required in ('Intent.ACTION_CREATE_DOCUMENT', 'Intent.ACTION_OPEN_DOCUMENT', 'Intent.CATEGORY_OPENABLE',
                         'Intent.EXTRA_LOCAL_ONLY', 'InvoicePolicy.localAuthority', 'ApplicationInfo.FLAG_SYSTEM',
                         'checkUriPermission', 'DocumentsContract.isDocumentUri', 'DocumentsContract.isTreeUri',
                         'existing-document', 'BackupFilePolicy.envelope', 'BackupFilePolicy.read', 'write-not-verified',
                         'ArrayBlockingQueue<>(1)', 'ticket == generation', 'eaa-backup-file'):
            self.assertIn(required, bridge)
        self.assertIn('if (input.read() != -1)', bridge)
        self.assertIn('while (offset < bytes.length)', bridge)
        self.assertIn('if (buffer[i] != bytes[offset + i]) throw new IOException("write-not-verified")', bridge)
        adapter = (root / 'android/web/backup-platform.js').read_text(encoding='utf-8')
        for forbidden in ('fetch(', 'XMLHttpRequest', 'localStorage', 'EnergyAndroidHost', 'InvoiceSetupHost'):
            self.assertNotIn(forbidden, adapter)

    def test_asset_paths_cannot_escape_source_root_or_follow_symlink(self):
        with tempfile.TemporaryDirectory() as temp:
            parent = Path(temp)
            source = parent / "source"
            source.mkdir()
            outside = parent / "private.txt"
            outside.write_text("private", encoding="utf-8")
            with self.assertRaises(ValueError):
                checked_file(source, "../private.txt")
            try:
                (source / "linked.txt").symlink_to(outside)
            except OSError:
                return  # Escape rejection still covered on Windows without symlink privilege.
            with self.assertRaises(ValueError):
                checked_file(source, "linked.txt")

    def test_missing_toolchain_fails_before_build_or_download(self):
        with tempfile.TemporaryDirectory() as temp:
            with self.assertRaises(ValueError):
                tools_at(Path(temp), Path(temp))

    def test_release_requires_separate_key_and_explicit_public_fingerprint(self):
        digest = "bc" * 32
        with tempfile.TemporaryDirectory() as temp:
            fixture = Path(temp) / "fixture.p12"
            fixture.touch()
            key, alias, pin = release_signer(fixture, "fixture", ":".join(["BC"] * 32))
            self.assertEqual((key, alias, pin), (fixture.resolve(), "fixture", digest))
            for arguments in [(None, "fixture", digest), (fixture, "local-test", digest),
                              (fixture, "fixture", AUDITED_TEST_SIGNER), (fixture, "fixture", "12:34"),
                              (Path(__file__), "fixture", digest)]:
                with self.subTest(arguments=arguments), self.assertRaises(ValueError):
                    release_signer(*arguments)

    def test_verified_output_must_have_one_pinned_release_signer_and_scheme_v2(self):
        digest = "2a" * 32
        v2 = "Verified using v2 scheme (APK Signature Scheme v2): true\n"
        signer = "Signer #1 certificate SHA-256 digest: " + digest + "\n"
        verify_release_certificate(v2 + signer, digest)
        for report in [v2, signer, v2 + signer.replace(digest, "ac" * 32),
                       v2 + signer + signer.replace("#1", "#2"),
                       v2 + signer + "Signer #1 certificate DN: CN=Energie Agent Austria Local Test\n"]:
            with self.subTest(report=report), self.assertRaises(ValueError):
                verify_release_certificate(report, digest)

    def test_verify_identity_reads_the_final_package_and_all_three_values(self):
        line = f"package: name='{RELEASE_PACKAGE}' versionCode='17003' versionName='0.17.3' platformBuildVersionName='16'\n"
        verify_identity(line, RELEASE_PACKAGE, "0.17.3", 17003)
        for package, version, code in [(TEST_PACKAGE, "0.17.3", 17003), (RELEASE_PACKAGE, "0.17.3-test", 17003),
                                       (RELEASE_PACKAGE, "0.17.3", 17002)]:
            with self.subTest(package=package, version=version, code=code), self.assertRaises(ValueError):
                verify_identity(line, package, version, code)

    def test_signing_tool_diagnostics_are_not_returned_or_logged(self):
        dummy = "placeholder-secret"
        for status in (0, 1):
            output = CompletedProcess([], status, stdout=dummy, stderr=dummy)
            with patch("build_android.subprocess.run", return_value=output), patch("builtins.print") as printed:
                if status:
                    with self.assertRaises(RuntimeError) as failure:
                        command(["unused"], {RELEASE_PASSWORD_ENV: dummy})
                    self.assertNotIn(dummy, str(failure.exception))
                else:
                    self.assertEqual(command(["unused"], {RELEASE_PASSWORD_ENV: dummy}), "")
                printed.assert_not_called()


if __name__ == "__main__":
    unittest.main()
