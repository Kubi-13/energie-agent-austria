"""Publish the pinned locally built native OCR core and raw German model offline.

Usage: python scripts/vendor_invoice_ocr.py --archives output/ocr-vendor --native-build <verified-build>
No npm, network request, package hooks or native build is executed. All inputs
are checked before the existing vendor directory is changed. The complete
staged set, including its manifest, is checked before an atomic directory move.
"""
import argparse
import base64
import gzip
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import re
import tarfile
import tempfile
import uuid

ROOT = Path(__file__).resolve().parents[1]
MAX_ARCHIVE_BYTES = 50 * 1024 * 1024
MAX_MEMBER_BYTES = 8 * 1024 * 1024
MODEL_BYTES = 2070514
MODEL_SHA256 = "a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03"
MODEL_GZIP_SHA256 = "306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b"
NOTICE_SHA256 = "c3434a0710f83e9893badbb030526f7b2a83ba386a1e4d9baf6e96cc1f0250ab"
MODEL_LICENSE_SHA256 = "b40930bbcf80744c86c46a12bc9da056641d722716c378f5659b9e555ef833e1"

PACKAGES = (
    ("deu-1.0.0", "https://registry.npmjs.org/@tesseract.js-data/deu/-/deu-1.0.0.tgz", "3ter1p2gFAiCd5CMC+PodZ9YY2UDomkKj+ytlKeeZqOUmhLx1SDnYPf5zog0g5MBbxYveW+8omI3PUflqHfZ4Q==", {
        "package/4.0.0_best_int/deu.traineddata.gz": ("deu.traineddata", None, MODEL_GZIP_SHA256),
    }),
)
RETIRED_FILES = {
    "worker.min.js": "576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d",
    "worker.min.js.LICENSE.txt": "45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac",
    "tesseract-core-lstm.wasm.js": "eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680",
    "deu.traineddata.gz": MODEL_GZIP_SHA256,
    "tesseract-core-lstm.js": "6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85",
    "tesseract-core-lstm.wasm": "66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3",
}
OUTPUT_FILES = {"eaa-ocr-core.js", "eaa-ocr-core.wasm", "deu.traineddata", "CORE-LICENSE.txt", "TESSERACT-LICENSE.txt", "THIRD-PARTY-NOTICES.txt", "manifest.json"}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def reparse(path):
    # st_file_attributes covers Windows junctions on Python before is_junction.
    try:
        attributes = getattr(path.lstat(), "st_file_attributes", 0)
    except FileNotFoundError:
        return False
    return path.is_symlink() or bool(attributes & 0x400)


def checked_read(path, limit):
    if reparse(path) or not path.is_file() or path.stat().st_size > limit:
        raise ValueError("Invalid bounded input: " + path.name)
    with path.open("rb") as handle:
        data = handle.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Input grew beyond its limit: " + path.name)
    return data


def snapshot(directory):
    if reparse(directory) or not directory.is_dir():
        raise ValueError("Vendor directory must be a real existing directory")
    result = {}
    for path in directory.iterdir():
        if path.name not in OUTPUT_FILES | RETIRED_FILES.keys():
            raise ValueError("Unexpected vendor entry; refusing mutation: " + path.name)
        result[path.name] = checked_read(path, MAX_MEMBER_BYTES)
    for name, digest in RETIRED_FILES.items():
        if name in result and sha256(result[name]) != digest:
            raise ValueError("Retired artifact differs; refusing removal: " + name)
    return result


def raw_model(compressed):
    if sha256(compressed) != MODEL_GZIP_SHA256:
        raise ValueError("Pinned compressed model differs")
    with gzip.GzipFile(fileobj=BytesIO(compressed), mode="rb") as stream:
        data = stream.read(MODEL_BYTES + 1)
    if len(data) != MODEL_BYTES or sha256(data) != MODEL_SHA256:
        raise ValueError("Bounded raw model differs")
    return data


def strict_json(data):
    def pairs(items):
        value = {}
        for key, item in items:
            if key in value:
                raise ValueError("Duplicate native lock field")
            value[key] = item
        return value
    def constant(_):
        raise ValueError("Non-finite native lock value")
    return json.loads(data.decode("utf-8"), object_pairs_hook=pairs, parse_constant=constant)


def verified_native(native_build):
    """Use exactly the reviewed release bytes and local source identities, never a debug build."""
    lock_bytes = checked_read(ROOT / "native/ocr/runtime-lock.json", 256 * 1024)
    lock = strict_json(lock_bytes)
    required = {"format", "sourceLockSha256", "bridgeSha256", "artifacts", "license", "core", "build"}
    if not isinstance(lock, dict) or set(lock) != required or type(lock["format"]) is not int or lock["format"] != 1:
        raise ValueError("Invalid native runtime lock")
    for name in ("sourceLockSha256", "bridgeSha256"):
        if not isinstance(lock[name], str) or not re.fullmatch(r"[0-9a-f]{64}", lock[name]):
            raise ValueError("Invalid native identity digest")
    source_bytes = checked_read(ROOT / "native/ocr/sources.lock.json", 256 * 1024)
    if sha256(source_bytes) != lock["sourceLockSha256"]:
        raise ValueError("Native source lock differs")
    if sha256(checked_read(ROOT / "native/ocr/eaa_ocr_bridge.cpp", 1024 * 1024)) != lock["bridgeSha256"]:
        raise ValueError("Native bridge source differs")
    source = strict_json(source_bytes)
    core, build = lock["core"], lock["build"]
    if not isinstance(core, dict) or set(core) != {"tesseract", "leptonica", "leptonicaPatches"}:
        raise ValueError("Invalid native core metadata")
    if core["tesseract"] != "5.5.5" or core["leptonica"] != "1.87.0":
        raise ValueError("Native core version differs")
    patches = core["leptonicaPatches"]
    if not isinstance(patches, list) or len(patches) != 7 or any(not isinstance(p, str) or not re.fullmatch(r"[0-9a-f]{40}", p) for p in patches):
        raise ValueError("Invalid native patch identities")
    source_patches = source.get("patches") if isinstance(source, dict) else None
    if len(set(patches)) != 7 or not isinstance(source_patches, list) or any(not isinstance(p, dict) for p in source_patches) or [p.get("commit") for p in source_patches] != patches:
        raise ValueError("Native patch source metadata differs")
    expected_build = {"emscripten": "4.0.15", "sourceDateEpoch": 1795651200, "memoryMaxBytes": 268435456, "codecsDisabled": True, "filesystemApi": False}
    if not isinstance(build, dict) or set(build) != set(expected_build) or any(type(build[k]) is not type(v) or build[k] != v for k, v in expected_build.items()):
        raise ValueError("Native release configuration differs")
    artifacts = lock["artifacts"]
    names = {"eaa-ocr-core.js", "eaa-ocr-core.wasm"}
    if not isinstance(artifacts, dict) or set(artifacts) != names:
        raise ValueError("Invalid native artifact set")
    directory = Path(native_build).absolute()
    if not directory.is_dir() or any(reparse(p) for p in (directory, *directory.parents)):
        raise ValueError("Native build directory must be real")
    files = {}
    for name in sorted(names):
        item = artifacts[name]
        if not isinstance(item, dict) or set(item) != {"bytes", "sha256"} or type(item["bytes"]) is not int or not 0 < item["bytes"] <= MAX_MEMBER_BYTES or not isinstance(item["sha256"], str) or not re.fullmatch(r"[0-9a-f]{64}", item["sha256"]):
            raise ValueError("Invalid native artifact identity")
        data = checked_read(directory / name, MAX_MEMBER_BYTES)
        if len(data) != item["bytes"] or sha256(data) != item["sha256"]:
            raise ValueError("Pinned native release artifact differs: " + name)
        files[name] = data
    license_info = lock["license"]
    if not isinstance(license_info, dict) or set(license_info) != {"path", "sha256"} or license_info["path"] != "native/ocr/licenses/TESSERACT-LICENSE.txt" or not isinstance(license_info["sha256"], str) or not re.fullmatch(r"[0-9a-f]{64}", license_info["sha256"]):
        raise ValueError("Invalid native license identity")
    license_text = checked_read(ROOT / license_info["path"], MAX_MEMBER_BYTES)
    if sha256(license_text) != license_info["sha256"]:
        raise ValueError("Native license differs")
    files["CORE-LICENSE.txt"] = license_text
    metadata = {"runtimeLock": "native/ocr/runtime-lock.json", "runtimeLockSha256": sha256(lock_bytes), "sourceLockSha256": lock["sourceLockSha256"], "bridgeSha256": lock["bridgeSha256"], "core": core, "build": build, "artifacts": artifacts, "license": license_info}
    return files, metadata


def verified_inputs(archives, current, native_build):
    """Verify ALL archives and maintained notices before publishing any byte."""
    notice = current.get("THIRD-PARTY-NOTICES.txt", b"")
    license_text = current.get("TESSERACT-LICENSE.txt", b"")
    if sha256(notice) != NOTICE_SHA256 or sha256(license_text) != MODEL_LICENSE_SHA256:
        raise ValueError("Reviewed notice or model license differs; review before repinning")
    contents = []
    for name, url, integrity, members in PACKAGES:
        data = checked_read(archives / (name + ".tgz"), MAX_ARCHIVE_BYTES)
        if base64.b64encode(hashlib.sha512(data).digest()).decode() != integrity:
            raise ValueError("Archive verification failed: " + name)
        contents.append(data)
    native_files, native_metadata = verified_native(native_build)
    files = {"THIRD-PARTY-NOTICES.txt": notice, "TESSERACT-LICENSE.txt": license_text, **native_files}
    manifest = {"format": 3, "files": {}, "archives": [], "origins": {}, "transforms": [], "nativeBuild": native_metadata}
    for name in native_files:
        manifest["origins"][name] = {"source": "reviewed-local-native-build" if name != "CORE-LICENSE.txt" else native_metadata["license"]["path"], "runtimeLockSha256": native_metadata["runtimeLockSha256"], "unchangedFromVerifiedInput": True}
    for package, data in zip(PACKAGES, contents):
        name, url, integrity, members = package
        manifest["archives"].append({"name": name, "url": url, "integrity": "sha512-" + integrity})
        with tarfile.open(fileobj=BytesIO(data), mode="r:gz") as source:
            for member, (target, length, digest) in members.items():
                if target != "deu.traineddata":
                    raise ValueError("Archive may supply only the pinned raw model")
                info = source.getmember(member)
                if not info.isfile() or not 0 < info.size <= MAX_MEMBER_BYTES:
                    raise ValueError("Invalid archive member: " + member)
                stream = source.extractfile(info)
                if stream is None:
                    raise ValueError("Missing archive member: " + member)
                with stream:
                    content = stream.read(MAX_MEMBER_BYTES + 1)
                if len(content) != info.size or (length is not None and len(content) != length) or sha256(content) != digest:
                    raise ValueError("Pinned archive artifact differs: " + target)
                origin = {"archive": name, "member": member, "unchanged": target != "deu.traineddata"}
                if target == "deu.traineddata":
                    content = raw_model(content)
                    manifest["transforms"].append({"archive": name, "member": member, "operation": "bounded-gzip-decompress", "inputSha256": MODEL_GZIP_SHA256, "output": target, "outputBytes": MODEL_BYTES, "maxOutputBytes": MODEL_BYTES, "outputSha256": MODEL_SHA256})
                files[target] = content
                manifest["origins"][target] = origin
    manifest["files"] = {name: sha256(content) for name, content in sorted(files.items())}
    files["manifest.json"] = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    if set(files) != OUTPUT_FILES:
        raise ValueError("Incomplete vendor output")
    return files, manifest


def checked_write(path, data):
    with path.open("xb") as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    if checked_read(path, MAX_MEMBER_BYTES) != data:
        raise OSError("Staged readback mismatch")


def remove_owned_directory(directory, expected):
    """No recursive deletion: only exact, unchanged files created or moved here."""
    if reparse(directory) or not directory.is_dir():
        raise OSError("Refusing changed staging directory")
    actual = {p.name for p in directory.iterdir()}
    if not actual.issubset(expected):
        raise OSError("Refusing unexpected staging entries")
    for name in sorted(actual):
        path = directory / name
        if checked_read(path, MAX_MEMBER_BYTES) != expected[name]:
            raise OSError("Refusing changed staging file")
    for name in sorted(actual):
        (directory / name).unlink()
    directory.rmdir()


def rebuild(archives, destination, native_build, *, replace=os.replace):
    destination = Path(destination).absolute()
    parent = destination.parent
    if reparse(parent) or not parent.is_dir():
        raise ValueError("Invalid vendor parent")
    current = snapshot(destination)
    files, manifest = verified_inputs(Path(archives), current, native_build)
    stage = Path(tempfile.mkdtemp(prefix=".eaa-ocr-stage-", dir=parent))
    previous = parent / (".eaa-ocr-previous-" + uuid.uuid4().hex)
    assert stage.resolve().parent == parent.resolve() and previous.resolve().parent == parent.resolve()
    published = False
    try:
        for name in sorted(files.keys() - {"manifest.json"}):
            checked_write(stage / name, files[name])
        # A manifest is a complete-set marker: write it only after every artifact.
        checked_write(stage / "manifest.json", files["manifest.json"])
        if snapshot(destination) != current:
            raise OSError("Vendor changed during preparation")
        replace(destination, previous)
        try:
            replace(stage, destination)
            published = True
        except BaseException:
            # If rollback itself fails, the public path remains absent rather
            # than exposing a mixture. The previous set is retained for recovery.
            replace(previous, destination)
            raise
        if snapshot(destination) != files:
            raise OSError("Published vendor set differs")
        remove_owned_directory(previous, current)
    finally:
        if not published and stage.exists():
            remove_owned_directory(stage, files)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archives", type=Path, required=True)
    parser.add_argument("--native-build", type=Path, required=True)
    args = parser.parse_args()
    try:
        manifest = rebuild(args.archives, ROOT / "dist/vendor/invoice-ocr", args.native_build)
    except (OSError, ValueError, tarfile.TarError, EOFError) as error:
        raise SystemExit("Vendor update failed; no success reported: " + str(error))
    print("Verified and published", len(manifest["files"]), "offline OCR artifacts; manifest format 3.")


if __name__ == "__main__":
    main()
