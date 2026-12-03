"""Check the explicit public file list. This is a guardrail, not a security audit."""
from __future__ import annotations

from html.parser import HTMLParser
import ast
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = "release-files.txt"
PRIVATE_NAMES = {"direktstation.json", "tablet-tls.json", "leser.json", ".env"}
PRIVATE_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".jks", ".keystore", ".apk", ".idsig", ".class", ".jar", ".crt", ".cer", ".der", ".cred", ".db", ".log", ".zip", ".msi", ".cab", ".exe", ".dll"}
PRIVATE_PARTS = {".git", "__pycache__", "node_modules", ".venv", "private", "imports", "exports", "backups"}
SECRET_PATTERNS = (
    re.compile(rb"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"),
    re.compile(rb"\bgh[pousr]_[A-Za-z0-9]{30,}\b"),
    re.compile(rb"\bgithub_pat_[A-Za-z0-9_]{40,}\b"),
    re.compile(rb"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(rb"#koppeln=[0-9a-f]{32}\b"),
)


def manifest_files(root: Path) -> list[Path]:
    root = root.resolve()
    names = (root / MANIFEST).read_text(encoding="utf-8").splitlines()
    files = []
    seen = set()
    for raw in names:
        if not raw or raw.startswith("#"):
            continue
        name = PurePosixPath(raw)
        if (raw != raw.strip() or "\\" in raw or ":" in raw or name.is_absolute()
                or ".." in name.parts or name.as_posix() != raw or raw in seen):
            raise ValueError("Unzulässiger oder doppelter Pfad in " + MANIFEST)
        if ({part.lower() for part in name.parts} & PRIVATE_PARTS or name.name.lower() in PRIVATE_NAMES
                or name.name.lower().startswith(".env.") or name.suffix.lower() in PRIVATE_SUFFIXES
                or (name.name.lower().startswith("kopplung") and name.suffix.lower() == ".html")
                or ".sqlite" in name.name.lower()):
            raise ValueError("Private oder erzeugte Datei in der Freigabeliste: " + raw)
        seen.add(raw)
        file = root / raw
        if not file.resolve().is_relative_to(root):
            raise ValueError("Pfad verlässt den Projektordner: " + raw)
        cursor = file
        while cursor != root:
            if cursor.is_symlink():
                raise ValueError("Symbolische Links sind im Paket nicht erlaubt: " + raw)
            cursor = cursor.parent
        if not file.is_file() or file.stat().st_size > 8 * 1024 * 1024:
            raise ValueError("Freigegebene Datei fehlt oder ist größer als 8 MiB: " + raw)
        files.append(file)
    if not files:
        raise ValueError("Leere Freigabeliste")
    return files


def check_content(file: Path, data: bytes) -> None:
    if any(pattern.search(data) for pattern in SECRET_PATTERNS):
        # Never echo the matched secret to logs or CI output.
        raise ValueError("Mögliches Geheimnis in " + file.name + "; lokal prüfen, nicht veröffentlichen")


class AppAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        key = "src" if tag in ("script", "img") else "href" if tag == "link" else None
        if key and attrs.get(key):
            self.paths.add(attrs[key])


def verify(root: Path = ROOT) -> list[Path]:
    root = root.resolve()
    files = manifest_files(root)
    public = {file.relative_to(root).as_posix() for file in files}
    required = {"README.md", "LICENSE", "VERSION", MANIFEST, "SECURITY.md", "PRIVACY.md",
                "CONTRIBUTING.md", "CHANGELOG.md", ".gitignore", ".gitattributes",
                "dist/index.html", "dist/sw.js", "scripts/check_release.py", "scripts/build_release.py"}
    if not required <= public:
        raise ValueError("Pflichtdateien fehlen in der Freigabeliste: " + ", ".join(sorted(required - public)))
    version = (root / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[a-z0-9.]+)?", version):
        raise ValueError("VERSION ist keine gültige Versionsnummer")
    html = (root / "dist/index.html").read_text(encoding="utf-8")
    if "v" + version not in html:
        raise ValueError("VERSION und sichtbare App-Version stimmen nicht überein")
    parser = AppAssets()
    for page in files:
        if page.parent == root / "dist" and page.suffix == ".html":
            parser.feed(page.read_text(encoding="utf-8"))
    assets = set(parser.paths)
    for worker in ("dist/sw.js", "dist/local-sw.js"):
        if worker not in public:
            continue
        sw = (root / worker).read_text(encoding="utf-8")
        shell = re.search(r"const shell = \[(.*?)\]\.map", sw, re.S)
        if not shell:
            raise ValueError("Offline-Dateiliste konnte nicht geprüft werden")
        assets.update(re.findall(r'"([^"\n]+)"', shell[1]))
    for asset in assets:
        if "dist/" + asset not in public:
            raise ValueError("App-Datei fehlt im Paket oder verweist extern: " + asset)
    tree = ast.parse((root / "start.py").read_text(encoding="utf-8"))
    allowlist = next((node.value for node in tree.body if isinstance(node, ast.Assign)
                      and any(isinstance(target, ast.Name) and target.id == "PUBLIC_FILES" for target in node.targets)), None)
    if not (isinstance(allowlist, ast.Call) and isinstance(allowlist.func, ast.Name)
            and allowlist.func.id == "frozenset" and len(allowlist.args) == 1):
        raise ValueError("Öffentliche Server-Dateiliste konnte nicht geprüft werden")
    served = ast.literal_eval(allowlist.args[0])
    if {"dist/" + name for name in served} != {name for name in public if name.startswith("dist/")}:
        raise ValueError("Öffentliche Server-Dateiliste und App-Dateien im Paket weichen ab")
    for file in files:
        data = file.read_bytes()
        check_content(file, data)
        if file.suffix == ".md":
            for link in re.findall(r"\]\(([^\s)]+)\)", data.decode("utf-8")):
                if link.startswith(("https://", "http://", "mailto:", "#")):
                    continue
                target = (file.parent / link.split("#", 1)[0]).resolve()
                if not target.is_relative_to(root) or target.relative_to(root).as_posix() not in public:
                    raise ValueError("Dokumentlink fehlt im Paket: " + file.name + " -> " + link)
    # A source ZIP does not have a Git index. In a checkout, the manifest must
    # also cover every tracked file; a stray tracked invoice must fail CI.
    if (root / ".git").exists():
        tracked = subprocess.run(["git", "ls-files", "-z"], cwd=root, check=True, capture_output=True).stdout
        paths = {part.decode("utf-8") for part in tracked.split(b"\0") if part}
        if paths and paths != public:
            raise ValueError("Git-Dateiliste und Freigabeliste weichen ab; git status und release-files.txt prüfen")
    return files


def main() -> int:
    try:
        files = verify()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print("Freigabeprüfung fehlgeschlagen: " + str(error), file=sys.stderr)
        return 1
    print(f"Freigabeprüfung bestanden: {len(files)} Dateien, lokale Links und Offline-Dateien geprüft.")
    print("Der Musterscan ersetzt keine manuelle Prüfung auf Haushaltsdaten oder unbekannte Geheimnisse.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
