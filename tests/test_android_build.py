from html.parser import HTMLParser
from pathlib import Path
import sys
import tempfile
import re
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_android import NATIVE_ASSETS, SHARED_ASSETS, checked_file, prepare_assets, tools_at


class AndroidBuildTest(unittest.TestCase):
    def test_native_request_policy_matches_every_bundled_asset(self):
        source = (Path(__file__).resolve().parents[1] / "android/src/at/energieagent/austria/ContentPolicy.java").read_text(encoding="utf-8")
        match = re.search(r"Arrays\.asList\((.*?)\)\)\)", source, re.S)
        self.assertIsNotNone(match, "Native asset policy must remain inspectable")
        allowed = set(re.findall(r'"([^"\n]+)"', match.group(1)))
        self.assertEqual(allowed, set(NATIVE_ASSETS) | set(SHARED_ASSETS))

    def test_android_bundle_omits_browser_storage_api_clients_workers_and_private_files(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp)
            prepare_assets(target, "0.15.0")
            names = {path.relative_to(target).as_posix() for path in target.rglob("*") if path.is_file()}
            self.assertEqual(names, set(NATIVE_ASSETS) | set(SHARED_ASSETS))
            for name in ("local-sw.js", "sw.js", "modules/day-client.js", "modules/browser-platform.js", "modules/day-integration.js"):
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
            self.assertIn("connect-src 'none'", html)
            self.assertIn("frame-src 'none'", html)
            self.assertNotIn("unsafe-inline", html)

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


if __name__ == "__main__":
    unittest.main()
