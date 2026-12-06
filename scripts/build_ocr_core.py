"""Offline Windows build of the pinned, patched, raw-pixel-only OCR core.

No download, SDK activation, package hook, profile setting or source-tree
mutation is performed. Every input is verified before a new work directory
is created. See native/ocr/README.md for the explicit local tool arguments.
"""
from __future__ import annotations

import argparse
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import time

ROOT = Path(__file__).resolve().parents[1]
NATIVE = ROOT / "native/ocr"
MAX_ARCHIVE_BYTES = 32 * 1024 * 1024
MAX_SOURCE_BYTES = 192 * 1024 * 1024
MAX_SOURCE_FILE_BYTES = 32 * 1024 * 1024
MAX_SOURCE_FILES = 5000
EXPORTS = ["_malloc", "_free", "_eaa_version", "_eaa_leptonica_version",
           "_eaa_init", "_eaa_recognize_rgba", "_eaa_text_ptr",
           "_eaa_text_length", "_eaa_confidence", "_eaa_destroy"]
LEPT_MACROS = ["HAVE_LIBZ", "HAVE_LIBPNG", "HAVE_LIBJPEG", "HAVE_LIBTIFF",
               "HAVE_LIBGIF", "HAVE_LIBWEBP", "HAVE_LIBWEBP_ANIM", "HAVE_LIBJP2K"]
TESS_MACROS = ["HAVE_TIFFIO_H", "HAVE_LIBARCHIVE", "HAVE_LIBCURL"]


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def no_reparse(path: Path) -> None:
    """Reject symlinks/junctions in the complete existing path, without resolving them first."""
    candidate = path.absolute()
    for current in [candidate, *candidate.parents]:
        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        if current.is_symlink() or bool(getattr(info, "st_file_attributes", 0) & 0x400):
            raise ValueError("Linked path is not a build input or destination: " + current.name)


def local_path(path: Path, *, directory: bool = False) -> Path:
    path = Path(path).absolute()
    if any(char in str(path) for char in '\r\n";|&<>^%!$'):
        raise ValueError("Unsupported metacharacter in local build path")
    no_reparse(path)
    if not (path.is_dir() if directory else path.is_file()):
        raise ValueError("Missing local build input: " + path.name)
    return path


def checked_bytes(path: Path, maximum: int, expected: str | None = None,
                  length: int | None = None) -> bytes:
    path = local_path(path)
    if path.stat().st_size > maximum:
        raise ValueError("Build input exceeds its bound: " + path.name)
    with path.open("rb") as handle:
        data = handle.read(maximum + 1)
    if len(data) > maximum or (length is not None and len(data) != length):
        raise ValueError("Build input size differs: " + path.name)
    if expected is not None and sha256(data) != expected:
        raise ValueError("Build input hash differs: " + path.name)
    return data


def relative_name(name: str) -> str:
    if not name or any(char in name for char in '\\:\x00\r\n'):
        raise ValueError("Invalid source-relative name")
    pieces = PurePosixPath(name).parts
    if PurePosixPath(name).is_absolute() or any(piece in {"", ".", ".."} for piece in pieces):
        raise ValueError("Invalid source-relative name")
    if str(PurePosixPath(name)) != name:
        raise ValueError("Noncanonical source-relative name")
    for piece in pieces:
        if piece.endswith((".", " ")) or re.fullmatch(r"(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?", piece, re.I):
            raise ValueError("Unsupported Windows source name")
    return name


def tree_digest(files: dict[str, bytes]) -> str:
    return sha256("".join(name + "\0" + sha256(data) + "\n"
                          for name, data in sorted(files.items())).encode("utf-8"))


def archive_files(data: bytes, entry: dict) -> dict[str, bytes]:
    """Read only regular files from an already hash-verified, fixed archive."""
    relative_name(entry["archiveRoot"])
    prefix = entry["archiveRoot"] + "/"
    result: dict[str, bytes] = {}
    case_names: set[str] = set()
    total = 0
    with tarfile.open(fileobj=BytesIO(data), mode="r:gz") as archive:
        for item in archive:
            if item.name == entry["archiveRoot"] and item.isdir():
                continue
            if not item.name.startswith(prefix):
                raise ValueError("Unexpected archive root")
            name = item.name[len(prefix):].removesuffix("/")
            relative_name(name)
            if item.isdir():
                continue
            if not item.isfile() or item.size > MAX_SOURCE_FILE_BYTES:
                raise ValueError("Archive contains unsupported entry")
            if name.casefold() in case_names or len(result) >= MAX_SOURCE_FILES:
                raise ValueError("Duplicate or excessive archive files")
            case_names.add(name.casefold())
            total += item.size
            if total > MAX_SOURCE_BYTES:
                raise ValueError("Source archive exceeds unpacked bound")
            handle = archive.extractfile(item)
            if handle is None:
                raise ValueError("Missing archive content")
            content = handle.read(MAX_SOURCE_FILE_BYTES + 1)
            if len(content) != item.size:
                raise ValueError("Source member size differs")
            result[name] = content
    if len(result) != entry["files"] or tree_digest(result) != entry["baseTreeSha256"]:
        raise ValueError("Source file inventory differs from the lock")
    return result


def code_patch(original: bytes, entry: dict) -> bytes:
    """Retain original patch bytes except the explicitly excluded release-note diff."""
    if sha256(original) != entry["originalSha256"]:
        raise ValueError("Original patch hash differs")
    chunks = re.split(rb"(?m)(?=^diff --git )", original)
    if len(chunks) < 2:
        raise ValueError("Patch has no file changes")
    kept = [chunks[0]]
    names = []
    for chunk in chunks[1:]:
        match = re.match(rb"diff --git a/(src/[a-z0-9_]+\.c) b/\1\n", chunk)
        if match:
            names.append(match.group(1).decode("ascii")); kept.append(chunk)
        elif entry.get("excludedDocumentation") == "version-notes.html" and chunk.startswith(b"diff --git a/version-notes.html b/version-notes.html\n"):
            continue
        else:
            raise ValueError("Patch changes an undeclared file")
    if set(names) != set(entry["before"]) or set(names) != set(entry["after"]):
        raise ValueError("Patch file scope differs")
    result = b"".join(kept)
    if sha256(result) != entry["appliedCodeSha256"]:
        raise ValueError("Code-only patch transformation differs")
    return result


def fresh_work_dir(path: Path, inputs: list[Path]) -> Path:
    path = Path(path)
    if not path.is_absolute():
        raise ValueError("Work directory must be an explicit absolute path")
    if any(char in str(path) for char in '\r\n";|&<>^%!$'):
        raise ValueError("Unsupported metacharacter in work path")
    no_reparse(path)
    if path.exists() or not path.parent.is_dir():
        raise ValueError("A new work directory with an existing parent is required")
    resolved = path.resolve()
    for item in inputs:
        current = item.resolve()
        if resolved.is_relative_to(current) or current.is_relative_to(resolved):
            raise ValueError("Build destination overlaps an input directory")
    return path.absolute()


def validate_inputs(args, native: Path = NATIVE) -> dict:
    native = local_path(native, directory=True)
    lock_bytes = checked_bytes(native / "sources.lock.json", 1024 * 1024)
    lock = json.loads(lock_bytes)
    if lock.get("format") != 1 or len(lock["sources"]) != 2 or len(lock["patches"]) != 7:
        raise ValueError("Unsupported native source lock")
    sdk = local_path(args.sdk, directory=True)
    archives = local_path(args.archives, directory=True)
    tools = {name: local_path(getattr(args, name)) for name in ["cmake", "ninja", "node", "patch_tool", "python"]}
    checks = lock["toolchain"]
    for name in ["cmake", "ninja", "node", "patch_tool"]:
        kind = "patch" if name == "patch_tool" else name
        checked_bytes(tools[name], 256 * 1024 * 1024, checks["hostTools"][kind]["sha256"])
    for rel, expected in checks["sdkFiles"].items():
        relative_name(rel)
        checked_bytes(sdk / rel, 256 * 1024 * 1024, expected)
    relative_name(lock["bridge"]["file"])
    bridge = checked_bytes(native / lock["bridge"]["file"], 128 * 1024, lock["bridge"]["sha256"])
    sources = []
    for entry in lock["sources"]:
        relative_name(entry["archiveFile"])
        raw = checked_bytes(archives / entry["archiveFile"], MAX_ARCHIVE_BYTES,
                            entry["archiveSha256"], entry["archiveBytes"])
        sources.append({"entry": entry, "files": archive_files(raw, entry)})
    patches = []
    for entry in lock["patches"]:
        relative_name(entry["file"])
        original = checked_bytes(native / entry["file"], 128 * 1024, entry["originalSha256"])
        patches.append({"entry": entry, "prepared": code_patch(original, entry)})
    work = fresh_work_dir(args.work_dir, [sdk, archives, native])
    return {"lock": lock, "lockSha256": sha256(lock_bytes), "sdk": sdk,
            "archives": archives, "tools": tools, "bridge": bridge,
            "sources": sources, "patches": patches, "work": work}


def owned_path(work: Path, relative: str) -> Path:
    relative_name(relative)
    result = work / relative
    no_reparse(result)
    if not result.resolve().is_relative_to(work.resolve()):
        raise ValueError("Output left the new work directory")
    return result


def write_new(work: Path, relative: str, data: bytes) -> Path:
    target = owned_path(work, relative)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("xb") as handle:
        handle.write(data)
    return target


def process_environment(plan: dict) -> dict[str, str]:
    work, sdk, tools = plan["work"], plan["sdk"], plan["tools"]
    # Do not inherit activation hooks, compiler launchers, credentials or
    # application-specific Node/Python/loader configuration.
    env = {key: value for key, value in os.environ.items()
           if key.upper() in {"SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "PROCESSOR_ARCHITECTURE", "NUMBER_OF_PROCESSORS"}}
    env.update({"EM_CONFIG": str(work / "emscripten-config.py"),
                "EM_CACHE": str(work / "cache"), "EM_PORTS": str(work / "ports"),
                "EMSDK": str(sdk), "EMSDK_NODE": str(tools["node"]),
                "EMSDK_PYTHON": str(tools["python"]), "EMSDK_NOTTY": "1",
                "PYTHONUTF8": "1", "PYTHONNOUSERSITE": "1", "PYTHONDONTWRITEBYTECODE": "1",
                "PYTHONPYCACHEPREFIX": str(work / "python-cache"),
                "SOURCE_DATE_EPOCH": str(plan["lock"]["sourceDateEpoch"]),
                "TMP": str(work / "tmp"), "TEMP": str(work / "tmp"), "LC_ALL": "C", "LANG": "C"})
    system = Path(env.get("SystemRoot", env.get("SYSTEMROOT", "C:/Windows")))
    env["PATH"] = os.pathsep.join(str(p) for p in [tools["cmake"].parent, tools["ninja"].parent,
        sdk / "upstream/emscripten", tools["node"].parent, tools["python"].parent,
        tools["patch_tool"].parent, system / "System32", system])
    return env


def prefix_flags(mappings: list[tuple[Path, str]]) -> list[str]:
    # Broad directory maps first, specific source maps last. This matters when
    # fresh source copies live beneath the new work directory.
    ordered = sorted(mappings, key=lambda item: len(item[0].as_posix()))
    return ["-ffile-prefix-map=" + source.as_posix() + "=" + target for source, target in ordered]


def cmake_flags(flags: list[str]) -> str:
    # The CMake cache entry is a command-line string, unlike subprocess argv.
    # Quote each complete flag so paths containing spaces remain one argument.
    return " ".join('"' + flag.replace('"', '\\"') + '"' for flag in flags)


def reject_enabled_macros(content: str, macros: list[str]) -> None:
    for macro in macros:
        if re.search(r"^\s*#\s*define\s+" + re.escape(macro) + r"\s+1\b", content, re.M):
            raise ValueError("Forbidden optional dependency enabled: " + macro)


def build(plan: dict, jobs: int = 4) -> dict:
    if not 1 <= jobs <= 16:
        raise ValueError("Build jobs must be between 1 and 16")
    work, sdk, tools, lock = plan["work"], plan["sdk"], plan["tools"], plan["lock"]
    if work.exists():
        raise ValueError("Work directory appeared after preflight")
    no_reparse(work)
    work.mkdir()
    write_new(work, "build-inputs.json", json.dumps({"lockSha256": plan["lockSha256"],
        "bridgeSha256": lock["bridge"]["sha256"], "offline": True}, indent=2).encode() + b"\n")
    owned_path(work, "tmp").mkdir()
    source_dirs = {}
    for source in plan["sources"]:
        entry = source["entry"]
        relative = "sources/" + entry["archiveRoot"]
        source_dirs[entry["project"]] = owned_path(work, relative)
        for name, data in source["files"].items():
            write_new(work, relative + "/" + name, data)
    bridge = write_new(work, "sources/eaa/eaa_ocr_bridge.cpp", plan["bridge"])
    config = "\n".join(["# Isolated build configuration; no SDK activation.",
        "LLVM_ROOT = " + repr(str(sdk / "upstream/bin")),
        "BINARYEN_ROOT = " + repr(str(sdk / "upstream")),
        "EMSCRIPTEN_ROOT = " + repr(str(sdk / "upstream/emscripten")),
        "NODE_JS = [" + repr(str(tools["node"])) + "]"]) + "\n"
    write_new(work, "emscripten-config.py", config.encode())
    env = process_environment(plan)
    records = []

    def run(name, args, timeout=1800):
        no_reparse(work)
        start = time.monotonic()
        print("START " + name, flush=True)
        command = [str(x) for x in args]
        result = subprocess.run(command, cwd=work, env=env, capture_output=True,
                                text=True, encoding="utf-8", errors="replace", timeout=timeout)
        output = result.stdout + result.stderr
        write_new(work, name + ".log", output.encode())
        records.append({"step": name, "argv": command, "exitCode": result.returncode,
                        "seconds": round(time.monotonic() - start, 3)})
        (owned_path(work, "commands.json")).write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")
        print(("PASS " if result.returncode == 0 else "FAIL ") + name, flush=True)
        if result.returncode:
            raise RuntimeError("Native build step failed: " + name + "\n" + output[-4000:])
        return output

    applied = []
    lept = source_dirs["leptonica"]
    for number, patch in enumerate(plan["patches"], 1):
        entry = patch["entry"]
        for name, expected in entry["before"].items():
            checked_bytes(lept / relative_name(name), MAX_SOURCE_FILE_BYTES, expected)
        patch_path = write_new(work, "patches/" + entry["commit"] + ".patch", patch["prepared"])
        command = [tools["patch_tool"], "--batch", "--forward", "--fuzz=0", "--no-backup-if-mismatch",
                   "--strip=1", "--directory=" + lept.as_posix(), "--input=" + patch_path.as_posix()]
        run(f"patch-{number:02}-dry", [*command, "--dry-run"], 60)
        run(f"patch-{number:02}", command, 60)
        for name, expected in entry["after"].items():
            checked_bytes(lept / relative_name(name), MAX_SOURCE_FILE_BYTES, expected)
        applied.append({"commit": entry["commit"], "originalSha256": entry["originalSha256"],
                        "appliedCodeSha256": sha256(patch["prepared"]), "fuzz": 0,
                        "before": entry["before"], "after": entry["after"],
                        "excludedDocumentation": entry.get("excludedDocumentation")})
    for source in plan["sources"]:
        entry = source["entry"]; directory = source_dirs[entry["project"]]
        actual = {p.relative_to(directory).as_posix(): checked_bytes(p, MAX_SOURCE_FILE_BYTES)
                  for p in directory.rglob("*") if p.is_file()}
        if len(actual) != entry["files"] or tree_digest(actual) != entry["patchedTreeSha256"]:
            raise ValueError("Patched complete source tree differs: " + entry["project"])

    prefix = work / "prefix"
    tess = source_dirs["tesseract"]
    maps = prefix_flags([(lept, "/src/leptonica"), (tess, "/src/tesseract"),
                         (work, "/build"), (sdk.parent, "/toolchain"), (bridge.parent, "/src/eaa")])
    common = ["-ffunction-sections", "-fdata-sections", *maps]
    generic = ["-G", "Ninja", "-DCMAKE_MAKE_PROGRAM=" + str(tools["ninja"]),
        "-DCMAKE_BUILD_TYPE=Release", "-DCMAKE_INSTALL_LIBDIR=lib", "-DBUILD_SHARED_LIBS=OFF",
        "-DSW_BUILD=OFF", "-DCMAKE_FIND_USE_PACKAGE_REGISTRY=OFF",
        "-DCMAKE_FIND_USE_SYSTEM_PACKAGE_REGISTRY=OFF", "-DCMAKE_FIND_USE_CMAKE_ENVIRONMENT_PATH=OFF",
        "-DFETCHCONTENT_FULLY_DISCONNECTED=ON"]
    cmake = [tools["python"], sdk / "upstream/emscripten/emcmake.py", tools["cmake"]]
    run("compiler-version", [tools["python"], sdk / "upstream/emscripten/emcc.py", "--version"], 60)
    run("lept-config", [*cmake, "-S", lept, "-B", work / "lept", *generic,
        "-DCMAKE_INSTALL_PREFIX=" + prefix.as_posix(), "-DBUILD_PROG=OFF", "-DSYM_LINK=OFF", "-DSTRICT_CONF=ON",
        *["-DENABLE_" + codec + "=OFF" for codec in ["ZLIB", "PNG", "JPEG", "TIFF", "GIF", "WEBP", "OPENJPEG"]],
        "-DCMAKE_C_FLAGS=" + cmake_flags([*common, "-DNO_CONSOLE_IO"])])
    run("lept-build", [tools["cmake"], "--build", work / "lept", "--target", "install", "--parallel", jobs])
    lept_config = checked_bytes(work / "lept/src/config_auto.h", 128 * 1024)
    reject_enabled_macros(lept_config.decode(), LEPT_MACROS)
    run("tess-config", [*cmake, "-S", tess, "-B", work / "tess", *generic,
        "-DLeptonica_DIR=" + (prefix / "lib/cmake/leptonica").as_posix(), "-DCMAKE_PREFIX_PATH=" + prefix.as_posix(),
        "-DOPENMP_BUILD=OFF", "-DOPENCL_BUILD=OFF", "-DGRAPHICS_DISABLED=ON", "-DDISABLED_LEGACY_ENGINE=ON",
        "-DDISABLE_TIFF=ON", "-DDISABLE_ARCHIVE=ON", "-DDISABLE_CURL=ON", "-DBUILD_TRAINING_TOOLS=OFF",
        "-DBUILD_TESTS=OFF", "-DUSE_SYSTEM_ICU=OFF", "-DINSTALL_CONFIGS=OFF", "-DENABLE_NATIVE=OFF",
        "-DENABLE_LTO=OFF", "-DENABLE_UNITY_BUILD=OFF", "-DENABLE_PRECOMPILED_HEADERS=OFF",
        "-DENABLE_CCACHE=OFF", "-DENABLE_NINJA_POOL=OFF",
        *["-D" + feature + "=OFF" for feature in ["HAVE_AVX", "HAVE_AVX2", "HAVE_AVX512F", "HAVE_FMA", "HAVE_SSE4_1", "HAVE_NEON"]],
        "-DLEPT_TIFF_RESULT=1", "-DCMAKE_CXX_FLAGS=" + cmake_flags([*common, "-fexceptions"])])
    run("tess-build", [tools["cmake"], "--build", work / "tess", "--target", "libtesseract", "--parallel", jobs])
    tess_config = checked_bytes(work / "tess/config_auto.h", 128 * 1024)
    reject_enabled_macros(tess_config.decode(), TESS_MACROS)
    tess_libs = list((work / "tess").rglob("libtesseract.a"))
    lept_libs = list((prefix / "lib").glob("*.a"))
    if len(tess_libs) != 1 or len(lept_libs) != 1:
        raise ValueError("Unexpected native library inventory")
    run("bridge-link", [tools["python"], sdk / "upstream/emscripten/em++.py", bridge, tess_libs[0], lept_libs[0],
        "-I" + (tess / "include").as_posix(), "-I" + (work / "tess/include").as_posix(), "-I" + (prefix / "include").as_posix(),
        "-std=c++17", "-O3", "-fexceptions", "-ffunction-sections", "-fdata-sections", *maps,
        "-sMODULARIZE=1", "-sEXPORT_NAME=EAAOcrCore", "-sENVIRONMENT=worker", "-sDYNAMIC_EXECUTION=0",
        "-sFILESYSTEM=0", "-sALLOW_MEMORY_GROWTH=1", "-sINITIAL_MEMORY=33554432", "-sMAXIMUM_MEMORY=268435456",
        "-sSTACK_SIZE=5242880", "-sABORTING_MALLOC=0", "-sEXIT_RUNTIME=0", "-sDISABLE_EXCEPTION_CATCHING=0",
        "-sEXPORTED_FUNCTIONS=" + json.dumps(EXPORTS, separators=(",", ":")), "-sEXPORTED_RUNTIME_METHODS=[]",
        "-Wl,--gc-sections", "-Wl,-Map," + (work / "eaa-ocr-core.map").as_posix(), "-o", work / "eaa-ocr-core.js"])
    artifacts = {}
    for name in ["eaa-ocr-core.js", "eaa-ocr-core.wasm", "eaa-ocr-core.map"]:
        data = checked_bytes(work / name, 32 * 1024 * 1024)
        artifacts[name] = {"bytes": len(data), "sha256": sha256(data)}
    matches = {name: artifacts[name]["sha256"] == expected
               for name, expected in lock["expectedReferenceArtifacts"].items()}
    result = {"passed": all(matches.values()), "offline": True, "sourceDateEpoch": lock["sourceDateEpoch"],
        "sourceLockSha256": plan["lockSha256"], "sources": lock["sources"], "patches": applied,
        "bridgeSha256": sha256(plan["bridge"]), "toolchain": lock["toolchain"],
        "hostPythonSha256": sha256(checked_bytes(tools["python"], 256 * 1024 * 1024)),
        "configurationHashes": {"leptonica": sha256(lept_config), "tesseract": sha256(tess_config)},
        "expectedRuntime": lock["expectedRuntime"], "runtimeObservedByThisBuild": False,
        "publicExports": EXPORTS, "codecsDisabled": True, "filesystemExported": False,
        "maximumMemoryBytes": 268435456, "artifacts": artifacts,
        "referenceArtifactMatches": matches,
        "noProfileSettingsOrSdkActivation": True, "foreignSourcesModified": False}
    write_new(work, "build-result.json", json.dumps(result, indent=2).encode() + b"\n")
    if not result["passed"]:
        raise RuntimeError("Compiled bytes differ from the pinned functional reference; review required, no release success claimed")
    print(json.dumps({key: result[key] for key in ["passed", "artifacts", "referenceArtifactMatches"]}, indent=2))
    return result


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archives", type=Path, required=True, help="Existing directory containing the two pinned source .tar.gz files")
    parser.add_argument("--sdk", type=Path, required=True, help="Existing portable emsdk directory with upstream/")
    for name in ["cmake", "ninja", "node", "patch-tool"]:
        parser.add_argument("--" + name, type=Path, required=True)
    parser.add_argument("--python", type=Path, default=Path(sys.executable))
    parser.add_argument("--work-dir", type=Path, required=True, help="New absolute directory; parent must already exist")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args(argv)
    try:
        if os.name != "nt":
            raise ValueError("This pinned toolchain recipe targets Windows; resulting WASM is portable")
        if not 1 <= args.jobs <= 16:
            raise ValueError("Build jobs must be between 1 and 16")
        build(validate_inputs(args), args.jobs)
    except (OSError, ValueError, RuntimeError, tarfile.TarError, subprocess.SubprocessError) as error:
        print("OCR build failed; no success or publication claimed: " + str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
