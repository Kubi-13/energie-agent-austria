// MIT License. See LICENSE. Native boundary before any CLR startup code runs.
// This guards the supported entry point against inherited runtime overrides.
// It is not a boundary against malware already running as this Windows user:
// such code can replace this unsigned launcher or run the managed helper directly.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <shellapi.h>
#include <bcrypt.h>
#include <algorithm>
#include <cwchar>
#include <string>
#include <utility>
#include <vector>
#include "ManagedLauncherIntegrity.h"

namespace {
constexpr wchar_t kManagedName[] = L"EnergieAgentAustria.Launcher.exe";
constexpr wchar_t kTitle[] = L"Energie Agent Austria";

struct Handle {
    HANDLE value = INVALID_HANDLE_VALUE;
    explicit Handle(HANDLE handle = INVALID_HANDLE_VALUE) : value(handle) {}
    ~Handle() { if (value != INVALID_HANDLE_VALUE && value != nullptr) CloseHandle(value); }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
    Handle(Handle&& other) noexcept : value(other.value) { other.value = INVALID_HANDLE_VALUE; }
};

struct Hash {
    BCRYPT_ALG_HANDLE algorithm = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
    std::vector<unsigned char> object;
    ~Hash() {
        if (hash) BCryptDestroyHash(hash);
        if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0);
    }
};

bool Same(const std::wstring& left, const std::wstring& right) {
    return CompareStringOrdinal(left.c_str(), static_cast<int>(left.size()),
        right.c_str(), static_cast<int>(right.size()), TRUE) == CSTR_EQUAL;
}

bool StartsWith(const std::wstring& value, const wchar_t* prefix) {
    const size_t size = wcslen(prefix);
    return value.size() >= size && CompareStringOrdinal(value.c_str(), static_cast<int>(size),
        prefix, static_cast<int>(size), TRUE) == CSTR_EQUAL;
}

bool AbsoluteLocal(const std::wstring& path) {
    return path.size() >= 3 && ((path[0] >= L'A' && path[0] <= L'Z') ||
        (path[0] >= L'a' && path[0] <= L'z')) && path[1] == L':' && path[2] == L'\\';
}

std::wstring OwnPath() {
    std::vector<wchar_t> buffer(32768);
    const DWORD size = GetModuleFileNameW(nullptr, buffer.data(), static_cast<DWORD>(buffer.size()));
    if (!size || size >= buffer.size()) throw 3;
    std::wstring path(buffer.data(), size);
    if (!AbsoluteLocal(path)) throw 3; // No UNC, device paths or relative entry points.
    const DWORD fullSize = GetFullPathNameW(path.c_str(), static_cast<DWORD>(buffer.size()), buffer.data(), nullptr);
    if (!fullSize || fullSize >= buffer.size()) throw 3;
    std::wstring full(buffer.data(), fullSize);
    if (!Same(path, full)) throw 3;
    return full;
}

void CheckFinalPath(HANDLE file, const std::wstring& expected) {
    std::vector<wchar_t> buffer(32768);
    const DWORD size = GetFinalPathNameByHandleW(file, buffer.data(), static_cast<DWORD>(buffer.size()), FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
    if (!size || size >= buffer.size()) throw 3;
    std::wstring actual(buffer.data(), size);
    if (actual.compare(0, 4, L"\\\\?\\") == 0) actual.erase(0, 4);
    if (!AbsoluteLocal(actual) || !Same(actual, expected)) throw 3;
}

void LockDirectoryChain(const std::wstring& root, std::vector<Handle>& locks) {
    // Deny deletion/renaming of ancestors for the complete managed child lifetime.
    // Opening the reparse point itself ensures a junction is never silently followed.
    size_t end = 3;
    for (;;) {
        const std::wstring part = root.substr(0, end);
        Handle handle(CreateFileW(part.c_str(), FILE_READ_ATTRIBUTES,
            FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, nullptr));
        if (handle.value == INVALID_HANDLE_VALUE) throw 3;
        BY_HANDLE_FILE_INFORMATION info{};
        if (!GetFileInformationByHandle(handle.value, &info) ||
            !(info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) ||
            (info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) throw 3;
        CheckFinalPath(handle.value, part);
        locks.push_back(std::move(handle));
        if (end == root.size()) break;
        end = root.find(L'\\', end + (end == 3 ? 0 : 1));
        if (end == std::wstring::npos) end = root.size();
    }
}

void CheckNoStartupSidecars(const std::wstring& root) {
    WIN32_FIND_DATAW entry{};
    const HANDLE search = FindFirstFileW((root + L"\\*").c_str(), &entry);
    if (search == INVALID_HANDLE_VALUE) throw 3;
    bool safe = true;
    do {
        const std::wstring name(entry.cFileName);
        if ((name.size() >= 11 && Same(name.substr(name.size() - 11), L".exe.config")) ||
            (name.size() >= 4 && Same(name.substr(name.size() - 4), L".dll"))) {
            safe = false;
            break;
        }
    } while (FindNextFileW(search, &entry));
    const DWORD error = GetLastError();
    FindClose(search);
    if (!safe || error != ERROR_NO_MORE_FILES) throw 3;
    // This is a pre-start check, not an ACL against concurrent same-user writers.
    // The managed helper must not be used as an alternative public entry point.
}

Handle OpenManaged(const std::wstring& path) {
    Handle file(CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr,
        OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT | FILE_FLAG_SEQUENTIAL_SCAN, nullptr));
    if (file.value == INVALID_HANDLE_VALUE) {
        const DWORD error = GetLastError();
        throw (error == ERROR_FILE_NOT_FOUND || error == ERROR_PATH_NOT_FOUND) ? 1 : 3;
    }
    BY_HANDLE_FILE_INFORMATION info{};
    if (GetFileType(file.value) != FILE_TYPE_DISK || !GetFileInformationByHandle(file.value, &info) ||
        (info.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT))) throw 3;
    CheckFinalPath(file.value, path);
    return file;
}

void CheckHash(HANDLE file) {
    LARGE_INTEGER size{};
    if (!GetFileSizeEx(file, &size) || size.QuadPart <= 0 || size.QuadPart > 16 * 1024 * 1024) throw 3;
    Hash hash;
    if (BCryptOpenAlgorithmProvider(&hash.algorithm, BCRYPT_SHA256_ALGORITHM, nullptr, 0) < 0) throw 3;
    DWORD objectSize = 0;
    DWORD bytes = 0;
    if (BCryptGetProperty(hash.algorithm, BCRYPT_OBJECT_LENGTH, reinterpret_cast<PUCHAR>(&objectSize),
        sizeof(objectSize), &bytes, 0) < 0 || bytes != sizeof(objectSize) || !objectSize || objectSize > 1048576) throw 3;
    hash.object.resize(objectSize);
    if (BCryptCreateHash(hash.algorithm, &hash.hash, hash.object.data(), objectSize, nullptr, 0, 0) < 0) throw 3;
    unsigned char chunk[65536];
    for (;;) {
        DWORD count = 0;
        if (!ReadFile(file, chunk, sizeof(chunk), &count, nullptr)) throw 3;
        if (!count) break;
        if (BCryptHashData(hash.hash, chunk, count, 0) < 0) throw 3;
    }
    unsigned char actual[32]{};
    if (BCryptFinishHash(hash.hash, actual, sizeof(actual), 0) < 0 ||
        !std::equal(std::begin(actual), std::end(actual), std::begin(kManagedSha256))) throw 3;
}

bool BlockEnvironmentKey(const std::wstring& key) {
    const wchar_t* prefixes[] = {L"COR_", L"CORECLR_", L"COMPLUS_", L"DOTNET_", L"APPDOMAIN_MANAGER_",
        L"NODE_", L"OPENSSL_", L"SSL_", L"ELECTRON_", L"CHROME_", L"EDGE_"};
    for (const wchar_t* prefix : prefixes) if (StartsWith(key, prefix)) return true;
    const wchar_t* names[] = {L"DEVPATH", L"SSLKEYLOGFILE", L"HTTP_PROXY", L"HTTPS_PROXY", L"ALL_PROXY", L"NO_PROXY"};
    for (const wchar_t* name : names) if (Same(key, name)) return true;
    return false;
}

std::vector<wchar_t> ChildEnvironment() {
    LPWCH block = GetEnvironmentStringsW();
    if (!block) throw 1;
    std::vector<std::wstring> entries;
    try {
        for (const wchar_t* item = block; *item; item += wcslen(item) + 1) {
            const std::wstring entry(item);
            // Preserve Windows' =C:= drive-working-directory entries; these are not runtime overrides.
            const size_t equals = entry.find(L'=', entry[0] == L'=' ? 1 : 0);
            if (equals != std::wstring::npos && !BlockEnvironmentKey(entry.substr(0, equals))) entries.push_back(entry);
        }
    } catch (...) {
        FreeEnvironmentStringsW(block);
        throw;
    }
    FreeEnvironmentStringsW(block);
    std::sort(entries.begin(), entries.end(), [](const std::wstring& a, const std::wstring& b) {
        const size_t aName = a.find(L'=', a[0] == L'=' ? 1 : 0);
        const size_t bName = b.find(L'=', b[0] == L'=' ? 1 : 0);
        return CompareStringOrdinal(a.c_str(), static_cast<int>(aName),
            b.c_str(), static_cast<int>(bName), TRUE) == CSTR_LESS_THAN;
    });
    std::vector<wchar_t> result;
    for (const auto& entry : entries) {
        result.insert(result.end(), entry.begin(), entry.end());
        result.push_back(L'\0');
    }
    if (result.empty()) result.push_back(L'\0');
    result.push_back(L'\0');
    return result;
}

std::wstring QuoteArgument(const std::wstring& value) {
    std::wstring quoted = L"\"";
    size_t slashes = 0;
    for (const wchar_t ch : value) {
        if (ch == L'\\') { ++slashes; continue; }
        if (ch == L'\"') quoted.append(slashes * 2 + 1, L'\\');
        else quoted.append(slashes, L'\\');
        slashes = 0;
        quoted += ch;
    }
    quoted.append(slashes * 2, L'\\');
    quoted += L'\"';
    return quoted;
}

int Run(const std::wstring& argument) {
    const std::wstring own = OwnPath();
    const size_t slash = own.rfind(L'\\');
    if (slash == std::wstring::npos || slash < 2) throw 3;
    const std::wstring root = own.substr(0, slash == 2 ? 3 : slash);
    std::vector<Handle> directories;
    LockDirectoryChain(root, directories);
    CheckNoStartupSidecars(root);
    const std::wstring managedPath = root + (root.back() == L'\\' ? L"" : L"\\") + kManagedName;
    Handle managed = OpenManaged(managedPath);
    CheckHash(managed.value); // This read handle denies writes/deletion until after WaitForSingleObject.
    std::vector<wchar_t> environment = ChildEnvironment();
    std::wstring command = QuoteArgument(managedPath);
    if (!argument.empty()) command += L" " + QuoteArgument(argument);
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION process{};
    if (!CreateProcessW(managedPath.c_str(), command.data(), nullptr, nullptr, FALSE,
        CREATE_UNICODE_ENVIRONMENT | CREATE_NO_WINDOW, environment.data(), root.c_str(), &startup, &process)) throw 1;
    Handle child(process.hProcess);
    Handle thread(process.hThread);
    if (WaitForSingleObject(child.value, INFINITE) != WAIT_OBJECT_0) throw 1;
    DWORD exitCode = 1;
    if (!GetExitCodeProcess(child.value, &exitCode)) throw 1;
    return static_cast<int>(exitCode);
}

int Failure(bool silent, int code) {
    if (!silent) MessageBoxW(nullptr,
        L"Die Anwendung konnte nicht sicher gestartet werden. Programmdateien fehlen oder wurden verändert. "
        L"Bitte die Installation über Windows → Installierte Apps reparieren. Der Portaltest wurde nicht gestartet.",
        kTitle, MB_OK | MB_ICONERROR);
    return code;
}
} // namespace

int WINAPI wWinMain(HINSTANCE, HINSTANCE, PWSTR, int) {
    int count = 0;
    LPWSTR* args = CommandLineToArgvW(GetCommandLineW(), &count);
    if (!args) return 64;
    std::wstring argument;
    if (count == 2) argument = args[1];
    const bool valid = count == 1 || (count == 2 && (argument == L"--self-test" || argument == L"--simulation"));
    LocalFree(args);
    if (!valid) return 64;
    const bool silent = argument == L"--self-test";
    try { return Run(argument); }
    catch (int code) { return Failure(silent, code); }
    catch (...) { return Failure(silent, 1); }
}
