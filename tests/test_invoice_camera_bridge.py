"""Exercise the real image bridge's permission and retry ownership with host Android fakes.

This compiles four production Java sources, not a copied bridge implementation.
It does not run Android, grant OS permissions, open a camera, read profiles or
validate Android callback timing. Provider and image paths in the fakes refuse I/O.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "tests/fixtures/invoice-bridge-host"
PRODUCTION = ("InvoiceImagesBridge.java", "InvoiceCapture.java", "InvoicePolicy.java", "InvoiceReadDeadline.java")


class InvoiceCameraBridgeHostTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        candidates = []
        if os.environ.get("JAVA_HOME"):
            candidates.append(Path(os.environ["JAVA_HOME"]) / "bin")
        compiler = shutil.which("javac")
        if compiler:
            candidates.append(Path(compiler).resolve().parent)
        candidates.append(Path("C:/Program Files/Android/openjdk/jdk-21.0.8/bin"))
        suffix = ".exe" if os.name == "nt" else ""
        for directory in candidates:
            javac, java = directory / ("javac" + suffix), directory / ("java" + suffix)
            if not javac.is_file() or not java.is_file():
                continue
            probe = subprocess.run([str(javac), "-version"], capture_output=True, timeout=15)
            version = re.search(r"javac\s+(\d+)", (probe.stdout + probe.stderr).decode("utf-8", "replace"))
            if probe.returncode == 0 and version and int(version[1]) >= 11:
                cls.javac, cls.java = javac, java
                return
        raise unittest.SkipTest("Host-JVM bridge regression requires an installed JDK 11 or newer; no download attempted")

    def run_host_suite(self, suite, expected):
        fakes = json.loads((FIXTURE / "android-fakes.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory(prefix="eaa-bridge-host-") as temporary:
            base = Path(temporary)
            source, classes = base / "src", base / "classes"
            classes.mkdir()
            for name, text in fakes.items():
                relative = Path(name)
                self.assertFalse(relative.is_absolute())
                self.assertNotIn("..", relative.parts)
                self.assertEqual(relative.suffix, ".java")
                target = source / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(text + "\n", encoding="utf-8")
            package = source / "at/energieagent/austria"
            package.mkdir(parents=True, exist_ok=True)
            for name in PRODUCTION:
                shutil.copyfile(ROOT / "android/src/at/energieagent/austria" / name, package / name)
            shutil.copyfile(FIXTURE / (suite + ".java"), package / (suite + ".java"))
            compiled = subprocess.run(
                [str(self.javac), "-encoding", "UTF-8", "--release", "8", "-d", str(classes)]
                + [str(file) for file in sorted(source.rglob("*.java"))],
                capture_output=True, timeout=60,
            )
            self.assertEqual(compiled.returncode, 0, (compiled.stdout + compiled.stderr).decode("utf-8", "replace"))
            tested = subprocess.run(
                [str(self.java), "-cp", str(classes), "at.energieagent.austria." + suite],
                capture_output=True, timeout=30,
            )
            log = (tested.stdout + tested.stderr).decode("utf-8", "replace")
            self.assertEqual(tested.returncode, 0, log)
            self.assertIn(expected, log)
            return log

    def test_permission_and_external_activity_ownership(self):
        self.run_host_suite("BridgePermissionTest", "BridgePermissionTest: 12/12 passed")

    def test_camera_retry_fresh_handoff_and_replayed_results(self):
        self.run_host_suite("BridgeRetryTest", "BridgeRetryTest: 25/25 passed")


if __name__ == "__main__":
    unittest.main()
