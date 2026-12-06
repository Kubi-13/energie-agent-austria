"""Harmless offline fixtures for native-build preflight and deterministic config."""
import argparse
import hashlib
from io import BytesIO
import importlib.util
import json
import os
from pathlib import Path
import shlex
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("eaa_native_builder", ROOT / "scripts/build_ocr_core.py")
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


def archive(root, files):
    output = BytesIO()
    with tarfile.open(fileobj=output, mode="w:gz") as result:
        for name, data in files.items():
            item = tarfile.TarInfo(root + "/" + name)
            item.size = len(data)
            result.addfile(item, BytesIO(data))
    return output.getvalue()


class NativeBuildTest(unittest.TestCase):
    def setUp(self):
        self.scratch_parent = ROOT / "output"
        self.scratch_parent.mkdir(exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(prefix="eaa normal build ", dir=self.scratch_parent)
        self.base = Path(self.temporary.name).absolute()
        self.native = self.base / "native"
        self.sdk = self.base / "sdk"
        self.archives = self.base / "archives"
        self.work = self.base / "new work with spaces"
        for path in [self.native / "patches", self.sdk, self.archives, self.base / "tools"]:
            path.mkdir(parents=True, exist_ok=True)
        self.tools = {}
        for name in ["cmake", "ninja", "node", "patch_tool", "python"]:
            path = self.base / "tools" / (name + ".txt")
            path.write_bytes((name + " normal fixture").encode())
            self.tools[name] = path
        emcc = self.sdk / "upstream/emcc.txt"
        emcc.parent.mkdir()
        emcc.write_bytes(b"normal compiler fixture")
        bridge = b"// normal bridge fixture\n"
        (self.native / "bridge.cpp").write_bytes(bridge)
        patches = []
        lept_files = {}
        for number in range(7):
            name = f"src/item{number}.c"
            old, new = b"/* before */\n", b"/* after */\n"
            lept_files[name] = old
            data = (f"diff --git a/{name} b/{name}\n--- a/{name}\n+++ b/{name}\n@@ -1 +1 @@\n-/* before */\n+/* after */\n").encode()
            patch_file = f"patches/p{number}.patch"
            (self.native / patch_file).write_bytes(data)
            patches.append({"commit": str(number) * 40, "file": patch_file,
                "originalSha256": builder.sha256(data), "appliedCodeSha256": builder.sha256(data),
                "before": {name: builder.sha256(old)}, "after": {name: builder.sha256(new)}, "fuzz": 0})
        sources = []
        for project, files in [("tesseract", {"README.txt": b"ordinary fixture\n"}), ("leptonica", lept_files)]:
            directory = project + "-fixture"
            data = archive(directory, files)
            name = project + ".tar.gz"
            (self.archives / name).write_bytes(data)
            sources.append({"project": project, "archiveFile": name, "archiveRoot": directory,
                "archiveBytes": len(data), "archiveSha256": builder.sha256(data), "files": len(files),
                "baseTreeSha256": builder.tree_digest(files), "patchedTreeSha256": builder.tree_digest(files)})
        self.lock = {"format": 1, "sourceDateEpoch": 1795651200, "sources": sources, "patches": patches,
            "bridge": {"file": "bridge.cpp", "sha256": builder.sha256(bridge)},
            "toolchain": {"sdkFiles": {"upstream/emcc.txt": builder.sha256(emcc.read_bytes())},
                "hostTools": {("patch" if key == "patch_tool" else key): {"sha256": builder.sha256(value.read_bytes())}
                              for key, value in self.tools.items() if key != "python"}}}
        self.save_lock()
        self.args = argparse.Namespace(sdk=self.sdk, archives=self.archives, work_dir=self.work, **self.tools)

    def save_lock(self):
        (self.native / "sources.lock.json").write_text(json.dumps(self.lock), encoding="utf-8")

    def tearDown(self):
        self.assertTrue(self.base.resolve().is_relative_to(self.scratch_parent.resolve()))
        self.temporary.cleanup()

    def test_complete_preflight_reads_only_and_does_not_create_work(self):
        plan = builder.validate_inputs(self.args, self.native)
        self.assertEqual(len(plan["sources"]), 2)
        self.assertEqual(len(plan["patches"]), 7)
        self.assertEqual(plan["work"], self.work)
        self.assertFalse(self.work.exists())

    def test_changed_plain_archive_fails_before_destination_creation(self):
        (self.archives / "tesseract.tar.gz").write_bytes(b"ordinary changed input")
        with self.assertRaisesRegex(ValueError, "size differs|hash differs"):
            builder.validate_inputs(self.args, self.native)
        self.assertFalse(self.work.exists())

    def test_changed_plain_patch_fails_before_destination_creation(self):
        (self.native / "patches/p3.patch").write_bytes(b"ordinary changed text")
        with self.assertRaisesRegex(ValueError, "hash differs"):
            builder.validate_inputs(self.args, self.native)
        self.assertFalse(self.work.exists())

    def test_missing_tool_fails_before_destination_creation(self):
        self.tools["node"].unlink()
        with self.assertRaisesRegex(ValueError, "Missing"):
            builder.validate_inputs(self.args, self.native)
        self.assertFalse(self.work.exists())

    def test_existing_destination_and_content_are_preserved(self):
        self.work.mkdir()
        note = self.work / "ordinary.txt"
        note.write_text("keep this fixture", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "new work directory"):
            builder.validate_inputs(self.args, self.native)
        self.assertEqual(note.read_text(), "keep this fixture")

    def test_destination_may_not_overlap_readonly_archive_inputs(self):
        self.args.work_dir = self.archives / "new directory"
        with self.assertRaisesRegex(ValueError, "overlaps"):
            builder.validate_inputs(self.args, self.native)
        self.assertFalse(self.args.work_dir.exists())

    def test_relative_work_and_metacharacter_paths_are_not_accepted(self):
        for name in [Path("relative directory"), self.base / "ordinary;config"]:
            with self.subTest(name=str(name)), self.assertRaises(ValueError):
                builder.fresh_work_dir(name, [self.sdk])

    def test_linked_inputs_are_not_followed(self):
        original = self.tools["node"]
        link = self.base / "tools/linked-node.txt"
        try:
            link.symlink_to(original)
        except OSError:
            self.skipTest("OS does not permit the isolated symlink fixture")
        self.args.node = link
        with self.assertRaisesRegex(ValueError, "Linked"):
            builder.validate_inputs(self.args, self.native)
        self.assertFalse(self.work.exists())

    def test_prefix_maps_preserve_spaces_and_specific_map_precedence(self):
        broad = self.base / "new work"
        specific = broad / "sources/leptonica"
        maps = builder.prefix_flags([(specific, "/src/leptonica"), (broad, "/build")])
        self.assertTrue(maps[0].endswith("=/build"))
        self.assertTrue(maps[1].endswith("=/src/leptonica"))
        self.assertEqual(shlex.split(builder.cmake_flags(maps)), maps)
        self.assertEqual(len(maps), 2)

    def test_process_environment_does_not_inherit_extra_settings(self):
        plan = builder.validate_inputs(self.args, self.native)
        with patch.dict(os.environ, {"EAA_UNUSED_UNIT_SETTING": "fixture", "NODE_OPTIONS": "fixture", "CC": "fixture"}):
            env = builder.process_environment(plan)
        for name in ["EAA_UNUSED_UNIT_SETTING", "NODE_OPTIONS", "CC"]:
            self.assertNotIn(name, env)
        self.assertEqual(env["SOURCE_DATE_EPOCH"], "1795651200")
        self.assertTrue(Path(env["EM_CONFIG"]).is_relative_to(self.work))
        self.assertTrue(Path(env["PYTHONPYCACHEPREFIX"]).is_relative_to(self.work))

    def test_optional_codec_config_is_checked_before_link(self):
        builder.reject_enabled_macros("/* #undef HAVE_LIBZ */\n#define HAVE_LIBPNG 0\n", builder.LEPT_MACROS)
        with self.assertRaisesRegex(ValueError, "HAVE_LIBZ"):
            builder.reject_enabled_macros("#define HAVE_LIBZ 1\n", builder.LEPT_MACROS)

    def test_writer_is_contained_and_never_overwrites_a_file(self):
        self.work.mkdir()
        builder.write_new(self.work, "normal/item.txt", b"first")
        with self.assertRaises(FileExistsError):
            builder.write_new(self.work, "normal/item.txt", b"second")
        with self.assertRaises(ValueError):
            builder.owned_path(self.work, "../outside.txt")
        self.assertEqual((self.work / "normal/item.txt").read_bytes(), b"first")

    def test_committed_bridge_and_original_patches_match_the_lock(self):
        native = ROOT / "native/ocr"
        lock = json.loads((native / "sources.lock.json").read_text(encoding="utf-8"))
        self.assertEqual(len(lock["patches"]), 7)
        self.assertEqual(builder.sha256((native / lock["bridge"]["file"]).read_bytes()), lock["bridge"]["sha256"])
        for entry in lock["patches"]:
            data = (native / entry["file"]).read_bytes()
            transformed = builder.code_patch(data, entry)
            self.assertEqual(builder.sha256(transformed), entry["appliedCodeSha256"])
        documentation_only = [row for row in lock["patches"] if row.get("excludedDocumentation")]
        self.assertEqual([row["excludedDocumentation"] for row in documentation_only], ["version-notes.html"])


if __name__ == "__main__":
    unittest.main()
