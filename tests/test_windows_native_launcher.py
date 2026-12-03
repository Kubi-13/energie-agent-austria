"""Synthetic native-start boundary tests: no portal, history helper or user store.

Everything executable is compiled locally into an owned output directory. The
managed fixture only writes synthetic markers beside itself. No machine setting,
registry key, installed application or personal KnownFolder is read or changed.
"""
from __future__ import annotations

import ctypes
import hashlib
import os
import re
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output"
sys.path.insert(0, str(ROOT / "scripts"))
import build_windows as build

MANAGED = "EnergieAgentAustria.Launcher.exe"
NATIVE = "EnergieAgentAustria.exe"
CSC = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")
PREFIXES = ("COR_", "CORECLR_", "COMPLUS_", "DOTNET_", "APPDOMAIN_MANAGER_", "NODE_", "OPENSSL_", "SSL_", "ELECTRON_", "CHROME_", "EDGE_")
EXACT = {"DEVPATH", "SSLKEYLOGFILE", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY"}

FIXTURE = r'''
using System;
using System.Collections;
using System.IO;
using System.Text;
using System.Threading;
internal static class Fixture {
    public static int Main(string[] args) {
        string root = AppDomain.CurrentDomain.BaseDirectory;
        var result = new StringBuilder();
        result.AppendLine("args=" + String.Join("|", args));
        result.AppendLine("cwd=" + Directory.GetCurrentDirectory());
        result.AppendLine("keep=" + Environment.GetEnvironmentVariable("EAA_FIXTURE_KEEP"));
        foreach (DictionaryEntry pair in Environment.GetEnvironmentVariables()) {
            string key = ((string)pair.Key).ToUpperInvariant();
            string[] prefixes = { "COR_", "CORECLR_", "COMPLUS_", "DOTNET_", "APPDOMAIN_MANAGER_", "NODE_", "OPENSSL_", "SSL_", "ELECTRON_", "CHROME_", "EDGE_" };
            bool blocked = key == "DEVPATH" || key == "SSLKEYLOGFILE" || key == "HTTP_PROXY" || key == "HTTPS_PROXY" || key == "ALL_PROXY" || key == "NO_PROXY";
            foreach (string prefix in prefixes) if (key.StartsWith(prefix, StringComparison.Ordinal)) blocked = true;
            if (blocked) result.AppendLine("unexpected=" + key); // Names only; never environment secrets.
        }
        File.WriteAllText(Path.Combine(root, "child-result.txt"), result.ToString());
        if (Environment.GetEnvironmentVariable("EAA_FIXTURE_HOLD") == "1") {
            var until = DateTime.UtcNow.AddSeconds(15);
            while (!File.Exists(Path.Combine(root, "release-child.txt"))) {
                if (DateTime.UtcNow >= until) return 70;
                Thread.Sleep(20);
            }
        }
        int exitCode;
        return Int32.TryParse(Environment.GetEnvironmentVariable("EAA_FIXTURE_EXIT"), out exitCode) ? exitCode : 0;
    }
}
'''

def native_tools() -> dict:
    """Use an already installed Microsoft C++ toolchain; never download it."""
    program_x86 = Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)"))
    locator = program_x86 / "Microsoft Visual Studio/Installer/vswhere.exe"
    if not locator.is_file():
        raise ValueError("Existing Visual Studio C++ Build Tools and Windows SDK are required")
    location = build.command([str(locator), "-latest", "-products", "*", "-requires", "Microsoft.VisualStudio.Component.VC.Tools.x86.x64", "-property", "installationPath"])
    if not location or "\n" in location:
        raise ValueError("No existing Microsoft x64 C++ toolchain found")
    vc_root = Path(location) / "VC/Tools/MSVC"
    sdk_root = program_x86 / "Windows Kits/10"
    def versions(folder: Path) -> list[Path]:
        return sorted((p for p in folder.iterdir() if p.is_dir() and re.fullmatch(r"\d+(?:\.\d+)+", p.name)),
                      key=lambda p: tuple(int(n) for n in p.name.split(".")), reverse=True)
    vc = next((p for p in versions(vc_root) if (p / "bin/Hostx64/x64/cl.exe").is_file()), None)
    sdk = next((p.name for p in versions(sdk_root / "Include") if (sdk_root / "Lib" / p.name / "um/x64/kernel32.lib").is_file()), None)
    if vc is None or sdk is None:
        raise ValueError("Existing x64 compiler and Windows SDK libraries are required")
    result = {"cl": vc / "bin/Hostx64/x64/cl.exe", "link": vc / "bin/Hostx64/x64/link.exe",
              "rc": sdk_root / "bin" / sdk / "x64/rc.exe", "mt": sdk_root / "bin" / sdk / "x64/mt.exe",
              "includes": [vc / "include", *[sdk_root / "Include" / sdk / name for name in ("ucrt", "shared", "um", "winrt")]],
              "libs": [vc / "lib/x64", sdk_root / "Lib" / sdk / "um/x64", sdk_root / "Lib" / sdk / "ucrt/x64"]}
    if any(not result[key].is_file() for key in ("cl", "link", "rc", "mt")) or any(not p.is_dir() for p in result["includes"] + result["libs"]):
        raise ValueError("The installed native toolchain is incomplete")
    return result


def compile_native_launcher(work: Path, output: Path, managed_digest: str, icon: Path | None = None, version: str = "0.0.0") -> None:
    if not re.fullmatch(r"[0-9a-f]{64}", managed_digest) or not re.fullmatch(r"\d{1,3}\.\d{1,3}\.\d{1,5}", version):
        raise ValueError("Invalid native launcher metadata")
    tool = native_tools()
    work.mkdir(parents=True, exist_ok=True)
    header = work / "ManagedLauncherIntegrity.h"
    header.write_text("static const unsigned char kManagedSha256[32] = {" + ",".join("0x" + managed_digest[i:i+2] for i in range(0, 64, 2)) + "};\n", encoding="ascii")
    obj = work / "NativeLauncher.obj"
    build.command([str(tool["cl"]), "/nologo", "/c", "/std:c++17", "/EHsc", "/O2", "/W4", "/WX", "/MT", "/GS", "/guard:cf", "/utf-8", "/DUNICODE", "/D_UNICODE",
             *["/I" + str(p) for p in [work, *tool["includes"]]], "/Fo" + str(obj), str(build.checked_source("windows/NativeLauncher.cpp"))], work)
    resources = []
    if icon is not None:
        resource = work / "NativeLauncher.rc"
        resource.write_text('#include <windows.h>\n1 ICON "' + icon.as_posix() + '"\n1 VERSIONINFO\nFILEVERSION ' + version.replace('.', ',') + ',0\nPRODUCTVERSION ' + version.replace('.', ',') + ',0\nFILEOS VOS_NT_WINDOWS32\nFILETYPE VFT_APP\nBEGIN\nBLOCK "StringFileInfo"\nBEGIN\nBLOCK "040904b0"\nBEGIN\nVALUE "FileDescription", "Energie Agent Austria\\0"\nVALUE "ProductName", "Energie Agent Austria\\0"\nVALUE "FileVersion", "' + version + '\\0"\nEND\nEND\nBLOCK "VarFileInfo"\nBEGIN\nVALUE "Translation", 0x409, 1200\nEND\nEND\n', encoding="utf-8")
        res = work / "NativeLauncher.res"
        build.command([str(tool["rc"]), "/nologo", *["/I" + str(p) for p in tool["includes"]], "/fo" + str(res), str(resource)], work)
        resources.append(str(res))
    build.command([str(tool["link"]), "/nologo", "/MACHINE:X64", "/SUBSYSTEM:WINDOWS", "/DYNAMICBASE", "/HIGHENTROPYVA", "/NXCOMPAT", "/GUARD:CF", "/CETCOMPAT", "/DEPENDENTLOADFLAG:0x800",
             "/MANIFEST:EMBED", "/MANIFESTINPUT:" + str(build.checked_source("windows/launcher.manifest")), "/OUT:" + str(output),
             *["/LIBPATH:" + str(p) for p in tool["libs"]], str(obj), *resources, "kernel32.lib", "user32.lib", "shell32.lib", "bcrypt.lib"], work, tool["mt"].parent)


def clean_environment() -> dict[str, str]:
    return {key: value for key, value in os.environ.items()
            if not key.upper().startswith(PREFIXES) and key.upper() not in EXACT}


def create_owned_junction(link: Path, target: Path) -> None:
    """Create only a synthetic directory junction inside the owned output tree."""
    if not link.parent.resolve().is_relative_to(OUTPUT.resolve()) or not target.resolve().is_relative_to(OUTPUT.resolve()):
        raise RuntimeError("Refusing a reparse fixture outside output")
    link.mkdir()
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateFileW.argtypes = [ctypes.c_wchar_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p]
    kernel.CreateFileW.restype = ctypes.c_void_p
    kernel.DeviceIoControl.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_void_p, ctypes.c_ulong, ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(ctypes.c_ulong), ctypes.c_void_p]
    kernel.DeviceIoControl.restype = ctypes.c_int
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    handle = kernel.CreateFileW(str(link), 0x40000000, 0, None, 3, 0x02200000, None)
    if handle == ctypes.c_void_p(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())
    substitute = ("\\??\\" + str(target.resolve())).encode("utf-16-le")
    print_name = str(target.resolve()).encode("utf-16-le")
    names = substitute + b"\0\0" + print_name + b"\0\0"
    data = struct.pack("<IHHHHHH", 0xA0000003, 8 + len(names), 0, 0, len(substitute), len(substitute) + 2, len(print_name)) + names
    buffer = ctypes.create_string_buffer(data)
    returned = ctypes.c_ulong()
    try:
        if not kernel.DeviceIoControl(handle, 0x900A4, buffer, len(data), None, 0, ctypes.byref(returned), None):
            raise ctypes.WinError(ctypes.get_last_error())
    finally:
        kernel.CloseHandle(handle)


@unittest.skipUnless(sys.platform == "win32", "Native startup tests require Windows")
class NativeLauncherTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not CSC.is_file():
            raise unittest.SkipTest("An installed .NET Framework compiler is required")
        try:
            cls.tools = native_tools()
        except ValueError as error:
            raise unittest.SkipTest(str(error)) from error
        OUTPUT.mkdir(exist_ok=True)
        cls.temporary = tempfile.TemporaryDirectory(prefix="native-launcher-regression-", dir=OUTPUT)
        cls.work = Path(cls.temporary.name).resolve()
        if not cls.work.is_relative_to(OUTPUT.resolve()):
            raise RuntimeError("Unsafe fixture root")
        cls.addClassCleanup(cls.cleanup_owned_fixture)
        # Child fault tests must not open Windows Error Reporting dialogs. This
        # is a temporary error mode of this test process only; restore it below.
        cls.old_error_mode = ctypes.windll.kernel32.SetErrorMode(0x0001 | 0x0002)
        cls.addClassCleanup(ctypes.windll.kernel32.SetErrorMode, cls.old_error_mode)
        cls.seed = cls.work / "seed"
        cls.seed.mkdir()
        source = cls.work / "Fixture.cs"
        source.write_text(FIXTURE, encoding="utf-8")
        build.command([str(CSC), "/nologo", "/target:exe", "/platform:x64", "/optimize+", "/out:" + str(cls.seed / MANAGED), str(source)], cls.work)
        cls.managed_hash = hashlib.sha256((cls.seed / MANAGED).read_bytes()).hexdigest()
        compile_native_launcher(cls.work / "compiler", cls.seed / NATIVE, cls.managed_hash)

    @classmethod
    def cleanup_owned_fixture(cls):
        # Verify the final absolute target before recursive removal on Windows.
        if not cls.work.is_relative_to(OUTPUT.resolve()) or cls.work == OUTPUT.resolve():
            raise RuntimeError("Refusing fixture cleanup outside output")
        cls.temporary.cleanup()

    def setUp(self):
        self.case = Path(tempfile.mkdtemp(prefix="case with spaces ä-", dir=self.work))
        for name in (NATIVE, MANAGED):
            shutil.copyfile(self.seed / name, self.case / name)

    def run_process(self, args=("--self-test",), additions=None):
        environment = clean_environment()
        environment.update(additions or {})
        return subprocess.run([str(self.case / NATIVE), *args], cwd=self.work,
                              env=environment, capture_output=True, timeout=15,
                              creationflags=subprocess.CREATE_NO_WINDOW)

    def result(self):
        return (self.case / "child-result.txt").read_text(encoding="utf-8-sig")

    def test_allowed_cli_is_forwarded_with_fixed_working_directory(self):
        for args in ((), ("--self-test",), ("--simulation",)):
            with self.subTest(args=args):
                result = self.run_process(args=args, additions={"EAA_FIXTURE_KEEP": "synthetic value ä"})
                self.assertEqual(result.returncode, 0, (result.stdout, result.stderr))
                self.assertIn("args=" + "|".join(args) + "\n", self.result())
                self.assertIn("cwd=" + str(self.case) + "\n", self.result())
                self.assertIn("keep=synthetic value ä\n", self.result())
                self.assertNotIn("unexpected=", self.result())

    def test_extra_or_unknown_arguments_never_start_managed_code(self):
        for args in (("--unknown",), ("--self-test", "extra"), ("--simulation", "--self-test")):
            with self.subTest(args=args):
                self.assertEqual(self.run_process(args=args).returncode, 64)
                self.assertFalse((self.case / "child-result.txt").exists())

    def test_missing_managed_file_returns_one(self):
        (self.case / MANAGED).unlink()
        self.assertEqual(self.run_process().returncode, 1)
        self.assertFalse((self.case / "child-result.txt").exists())

    def test_tampered_managed_file_returns_three(self):
        with (self.case / MANAGED).open("ab") as file:
            file.write(b"SYNTHETIC_TAMPER")
        self.assertEqual(self.run_process().returncode, 3)
        self.assertFalse((self.case / "child-result.txt").exists())

    def test_junction_in_application_path_is_rejected(self):
        alias = self.work / ("junction-" + self.case.name)
        try:
            create_owned_junction(alias, self.case)
            result = subprocess.run([str(alias / NATIVE), "--self-test"], cwd=self.work,
                                    env=clean_environment(), capture_output=True, timeout=15,
                                    creationflags=subprocess.CREATE_NO_WINDOW)
            self.assertEqual(result.returncode, 3)
            self.assertFalse((self.case / "child-result.txt").exists())
        finally:
            # Remove only the junction itself, never recursively walk its target.
            if alias.exists():
                alias.rmdir()

    def test_oversized_managed_file_is_rejected(self):
        with (self.case / MANAGED).open("r+b") as file:
            file.truncate(16 * 1024 * 1024 + 1)
        self.assertEqual(self.run_process().returncode, 3)
        self.assertFalse((self.case / "child-result.txt").exists())

    def test_unlisted_root_dll_and_managed_config_are_rejected(self):
        for name in ("mscoree.dll", "UNEXPECTED.DlL", MANAGED + ".config", "EnergieAgentAustria.History.exe.config", "Other.Exe.Config"):
            with self.subTest(name=name):
                sidecar = self.case / name
                sidecar.write_text("SYNTHETIC_NONEXECUTABLE", encoding="ascii")
                try:
                    self.assertEqual(self.run_process().returncode, 3)
                    self.assertFalse((self.case / "child-result.txt").exists())
                finally:
                    sidecar.unlink()

    def test_all_runtime_tls_browser_overrides_are_absent_in_managed_child(self):
        hostile = {
            "CoR_ENABLE_PROFILING": "1", "COR_PROFILER": "{11111111-1111-1111-1111-111111111111}",
            "CORECLR_PROFILER_PATH": str(self.work / "does-not-exist.dll"),
            "COMPLUS_Version": "invalid-synthetic-runtime", "DOTNET_STARTUP_HOOKS": "synthetic-hook",
            "APPDOMAIN_MANAGER_ASM": "MissingSyntheticAssembly", "APPDOMAIN_MANAGER_TYPE": "MissingSyntheticType",
            "DEVPATH": str(self.work), "NODE_OPTIONS": "--require synthetic", "OPENSSL_CONF": "synthetic",
            "SSL_CERT_FILE": "synthetic", "SSLKEYLOGFILE": str(self.work / "never-created.log"),
            "ELECTRON_RUN_AS_NODE": "1", "CHROME_LOG_FILE": "synthetic", "EDGE_LOG_FILE": "synthetic",
            "HTTP_PROXY": "http://127.0.0.1:1", "HTTPS_PROXY": "http://127.0.0.1:1", "ALL_PROXY": "synthetic", "NO_PROXY": "synthetic",
            "EAA_FIXTURE_KEEP": "ordinary variable preserved",
        }
        self.assertEqual(self.run_process(additions=hostile).returncode, 0)
        self.assertNotIn("unexpected=", self.result())
        self.assertIn("keep=ordinary variable preserved", self.result())
        self.assertFalse((self.work / "never-created.log").exists())

    def test_managed_exit_code_is_preserved(self):
        self.assertEqual(self.run_process(additions={"EAA_FIXTURE_EXIT": "17"}).returncode, 17)

    def test_verified_managed_bytes_stay_locked_until_child_exits(self):
        environment = clean_environment()
        environment["EAA_FIXTURE_HOLD"] = "1"
        process = subprocess.Popen([str(self.case / NATIVE), "--self-test"], cwd=self.work,
                                   env=environment, creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            deadline = time.monotonic() + 10
            while not (self.case / "child-result.txt").exists() and process.poll() is None and time.monotonic() < deadline:
                time.sleep(0.02)
            self.assertTrue((self.case / "child-result.txt").exists())
            self.assertIsNone(process.poll())
            with self.assertRaises(PermissionError):
                with (self.case / MANAGED).open("r+b"):
                    pass
            with self.assertRaises(PermissionError):
                (self.case / MANAGED).unlink()
        finally:
            (self.case / "release-child.txt").write_text("synthetic release", encoding="ascii")
            try:
                process.wait(timeout=20)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        self.assertEqual(process.returncode, 0)
        # No leaked launcher handle after completion.
        with (self.case / MANAGED).open("r+b"):
            pass

    def test_native_image_uses_system32_import_search_and_modern_guards(self):
        data = (self.case / NATIVE).read_bytes()
        pe = struct.unpack_from("<I", data, 0x3c)[0]
        self.assertEqual(data[pe:pe + 4], b"PE\0\0")
        optional = pe + 24
        self.assertEqual(struct.unpack_from("<H", data, optional)[0], 0x20b)
        flags = struct.unpack_from("<H", data, optional + 70)[0]
        self.assertEqual(flags & 0x4160, 0x4160)  # DYNAMIC_BASE, NX_COMPAT, GUARD_CF.
        # The PE load configuration's DependentLoadFlags is a WORD at offset 78
        # in IMAGE_LOAD_CONFIG_DIRECTORY64, before its pointer-sized fields.
        rva, size = struct.unpack_from("<II", data, optional + 112 + 10 * 8)
        self.assertGreaterEqual(size, 80)
        section_count = struct.unpack_from("<H", data, pe + 6)[0]
        section_start = optional + struct.unpack_from("<H", data, pe + 20)[0]
        load_config = None
        for index in range(section_count):
            section = section_start + index * 40
            virtual_size, virtual_address, raw_size, raw_offset = struct.unpack_from("<IIII", data, section + 8)
            if virtual_address <= rva < virtual_address + max(virtual_size, raw_size):
                load_config = raw_offset + rva - virtual_address
                break
        self.assertIsNotNone(load_config)
        self.assertEqual(struct.unpack_from("<H", data, load_config + 78)[0], 0x800)


if __name__ == "__main__":
    unittest.main()
