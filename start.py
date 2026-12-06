"""Serve the local mobile app and its optional paired meter reader."""
import argparse
from collections import OrderedDict, deque
import getpass
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import IPv4Address, IPv4Network, ip_address
import mimetypes
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import ssl
import sys
import tempfile
import threading
import time
from urllib.parse import unquote, urlsplit
import warnings
import webbrowser


SITE = Path(__file__).resolve().parent / "dist"
PUBLIC_FILES = frozenset({
    "index.html", "app.css", "report.css", "tablet.css", "contract.css", "app.js",
    "icon.svg", "pwa.js", "sw.js", "manifest.webmanifest", "vorlage.csv", "setup.css", "modules/setup.js", "modules/prepared.js", "modules/device-storage.js",
    "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
    "icons/apple-touch-icon.png", "modules/data.js", "modules/entry.js",
    "modules/meter.js", "modules/report.js", "modules/tablet.js", "modules/station.js",
    "modules/contract.js", "modules/contract-cost.js", "modules/contract-view.js",
    "modules/contract-pdf.js",
    "bridge.html", "bridge.css", "modules/bridge-client.js", "modules/bridge-view.js", "modules/bridge-boot.js",
    "day.html", "day.css", "modules/day-client.js", "modules/day-view.js", "modules/day-analysis.js", "modules/flow-demo.js", "modules/day-boot.js",
    "modules/comfort-analysis.js", "modules/connection-readiness.js", "modules/example-scenarios.js",
    "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
    "modules/invoice-parser.js", "modules/invoice-ocr.js", "modules/invoice-view.js", "vendor/invoice-ocr/CORE-LICENSE.txt", "vendor/invoice-ocr/TESSERACT-LICENSE.txt", "vendor/invoice-ocr/deu.traineddata", "vendor/invoice-ocr/manifest.json", "vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm", "modules/invoice-worker.js",
    "local.webmanifest", "local-sw.js", "local-pwa.js", "local-home.svg", "hausgarten.png", "modules/source-registry.js", "modules/operator-directory.js", "modules/meter-catalog.js", "modules/net-tariff.js", "modules/local-store.js",
    "modules/local-service.js", "modules/local-view.js", "modules/meter-documents-view.js", "modules/browser-platform.js", "modules/agent-port.js", "modules/day-integration.js", "modules/daily-read.js",
    "modules/passkey-gate.js", "modules/passkey-vault.js", "modules/consent-flow.js",
    "modules/wienernetze-demo.js",
})
HOST = "127.0.0.1"
PRIVATE_RANGES = tuple(IPv4Network(value) for value in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
METER = re.compile(r"AT[0-9]{11}[0-9A-Z]{20}")
CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
SESSION_COOKIE = "__Host-energie-session"
CONFIG_FILE = "direktstation.json"
PROFILE_LABELS = {
    "wien-iskra": "Wiener Netze · Iskraemeco AM550",
    "dsmr": "Offene DSMR-Texttelegramme",
    "wien-siemens": "Wiener Netze · Siemens IM350",
    "wien-landis": "Wiener Netze · Landis+Gyr E450",
    "kaernten-iskra": "Kärnten Netz · Iskra AM550",
}


def supported_profiles():
    import reader
    available = getattr(reader, "SUPPORTED_PROFILES", ("dsmr",))
    return [profile for profile in PROFILE_LABELS if profile in available]


def choose_profile(saved=None):
    profiles = supported_profiles()
    if not profiles:
        raise ValueError("Die Direktablesung ist derzeit aus Sicherheitsgründen nicht verfügbar. Bitte die lokale App mit Beispieldaten verwenden.")
    current = saved if saved in profiles else profiles[0]
    print("Gewähltes Zählerprofil:", PROFILE_LABELS[current])
    choice = input("Für diesen Zähler Enter drücken. Für weitere Modelle M eingeben: ").strip().lower()
    if not choice:
        return current
    if choice != "m":
        raise ValueError("Bitte Eingabetaste oder M für die Modellauswahl verwenden.")
    print("Wähle das Netzgebiet laut Netzrechnung und das Modell laut Zähler.")
    for index, profile in enumerate(profiles, 1):
        print(f"  {index}. {PROFILE_LABELS[profile]}")
    answer = input(f"Zählerprofil wählen [{profiles.index(current) + 1}]: ").strip()
    if not answer:
        return current
    if answer.isascii() and answer.isdigit() and 1 <= int(answer) <= len(profiles):
        return profiles[int(answer) - 1]
    raise ValueError("Die Auswahl war ungültig. Bitte die Nummer des passenden Zählerprofils wählen.")


def session_key(profile):
    if profile == "dsmr":
        return None
    if not sys.stdin.isatty():
        raise ValueError("Für dieses Profil bitte die Station im Terminal starten. Der Kundenschlüssel wird dort verdeckt eingegeben.")
    print("Den 32-stelligen Kundenschlüssel erhältst du vom Netzbetreiber. Er gilt in der Station nur für diesen Programmlauf.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            key = getpass.getpass("Kundenschlüssel (Eingabe verdeckt): ").strip()
        except getpass.GetPassWarning as error:
            raise ValueError("Die Eingabe kann in diesem Terminal nicht verdeckt werden.") from error
    if not re.fullmatch(r"[a-fA-F0-9]{32}", key):
        raise ValueError("Der Kundenschlüssel muss aus 32 Hexzeichen bestehen.")
    return key


def local_ports():
    """List existing device names, without opening or probing any device."""
    from reader import validate_port
    values = []
    if os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DEVICEMAP\SERIALCOMM") as key:
                for index in range(winreg.QueryInfoKey(key)[1]):
                    values.append(winreg.EnumValue(key, index)[1])
        except OSError:
            pass
    else:
        for pattern in ("ttyUSB*", "ttyACM*", "cu.*"):
            values.extend(str(path) for path in Path("/dev").glob(pattern))
    found = set()
    for value in values:
        try:
            found.add(validate_port(value))
        except ValueError:
            continue
    return sorted(found)


def choose_device():
    devices = local_ports()
    if len(devices) == 1:
        print("Gefundener Anschluss wird verwendet:", devices[0])
        return devices[0]
    if devices:
        print("An welchem Anschluss ist der Zähler angeschlossen?")
        for index, port in enumerate(devices, 1):
            print(f"  {index}. {port}")
        choice = input("Nummer oder Anschlussname: ").strip()
        if choice.isascii() and choice.isdigit() and 1 <= int(choice) <= len(devices):
            return devices[int(choice) - 1]
        if choice in devices:
            return choice
        raise ValueError("Bitte einen der angezeigten Anschlüsse wählen.")
    example = "COM3" if os.name == "nt" else ("/dev/cu.usbserial" if sys.platform == "darwin" else "/dev/ttyUSB0")
    print("Das Betriebssystem meldet keinen seriellen Anschluss. Prüfe die Verbindung zum Zähler und starte die Station erneut.")
    manual = input(f"Falls der Anschlussname bekannt ist, hier eingeben (z. B. {example}). Enter beendet die Einrichtung: ").strip()
    if not manual:
        raise ValueError("Die Einrichtung wurde vor dem Koppeln beendet.")
    return manual


def data_home():
    if sys.platform == "win32":
        return Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local") / "EnergieAgentAustria"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "EnergieAgentAustria"
    return Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share") / "energie-agent-austria"


def normalize_meter(raw):
    meter = re.sub(r"[.\s-]", "", raw).upper()
    if not METER.fullmatch(meter):
        raise ValueError("Bitte die vollständige 33-stellige Zählpunktbezeichnung mit AT eingeben.")
    return meter


def validate_reader_config(config):
    from reader import validate_port
    if not isinstance(config, dict) or config.get("version") != 2 or not all(
        isinstance(config.get(key), str) for key in ("device", "meter", "code", "meter_id")
    ):
        raise ValueError("Die gespeicherte Leserkonfiguration ist beschädigt.")
    validate_port(config["device"])
    if config.get("profile", "dsmr") not in supported_profiles():
        raise ValueError("Das gespeicherte Zählerprofil ist nicht verfügbar.")
    if set(config) - {"version", "device", "meter", "code", "meter_id", "profile"}:
        raise ValueError("Die gespeicherte Stationskonfiguration enthält unbekannte Felder.")
    if not METER.fullmatch(config["meter"]):
        raise ValueError("Zählpunkt in der Konfiguration ungültig.")
    if not re.fullmatch("[" + CODE_ALPHABET + "]{12}", config["code"]):
        raise ValueError("Der gespeicherte Kopplungscode ist ungültig.")
    if not re.fullmatch(r"[0-9a-f]{64}", config["meter_id"]):
        raise ValueError("Die Zählerzuordnung ist unvollständig. Bitte die Station neu koppeln.")
    return config


def read_config(directory):
    try:
        return validate_reader_config(json.loads((directory / CONFIG_FILE).read_text(encoding="utf-8")))
    except FileNotFoundError:
        return None


def write_config(directory, config):
    validate_reader_config(config)
    write_json(directory / CONFIG_FILE, config)


def write_json(path, config):
    directory = path.parent
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory, delete=False) as out:
        tmp = Path(out.name)
        try:
            json.dump(config, out)
            out.flush()
            os.fsync(out.fileno())
        except BaseException:
            out.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def tablet_transport(args, directory):
    path = directory / "tablet-tls.json"
    hint = ("Für das Tablet brauchst du ein auf dem Tablet vertrauenswürdiges HTTPS-Zertifikat "
            "für die private IP-Adresse oder den lokalen DNS-Namen der Station. "
            "Zertifikatskette und privaten TLS-Schlüssel als PEM-Dateien am Stationsrechner bereithalten. "
            "Erneut starten mit --tablet --cert Kette.pem --key Station.key und ggf. --tls-name NAME.")
    name = args.tls_name
    if args.cert:
        cert, key = args.cert, args.key
    elif path.exists():
        try:
            saved = json.loads(path.read_text(encoding="utf-8"))
            cert, key = Path(saved["cert"]), Path(saved["key"])
            name = name or saved["name"]
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(hint) from error
    else:
        print(hint)
        if not sys.stdin.isatty():
            raise ValueError("Für die Pfadauswahl die Station im Terminal starten.")
        cert = Path(input("Pfad zur PEM-Zertifikatskette: ").strip().strip('"'))
        key = Path(input("Pfad zum privaten TLS-Schlüssel (PEM): ").strip().strip('"'))
        name = name or input("DNS-Name im Zertifikat (Enter für die private IP): ").strip()
    if name and (not isinstance(name, str) or len(name) > 253 or not all(
        re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
        for label in name.lower().split(".")
    )):
        raise ValueError("Bitte einen gültigen DNS-Namen für das Tablet angeben.")
    cert, key = cert.expanduser().resolve(), key.expanduser().resolve()
    try:
        tls = tls_context(cert, key)
    except OSError as error:
        raise ValueError(f"TLS-Dateien konnten nicht geladen werden ({error}). {hint}") from error
    settings = {"cert": str(cert), "key": str(key), "name": (name or "").lower()}
    if args.cert or args.tls_name or not path.exists():
        write_json(path, settings)
    return tls, settings["name"]


def tls_context(cert, key):
    cert, key = Path(cert).expanduser().resolve(), Path(key).expanduser().resolve()
    for pem in (cert, key):
        if not pem.is_file() or pem.is_relative_to(SITE.resolve()):
            raise ValueError("Zertifikat und privater TLS-Schlüssel müssen Dateien außerhalb von dist sein.")
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(cert, key)
    return tls


def setup_config(directory, device, meter, profile="dsmr", key=None):
    from reader import make_reader, validate_port
    device = validate_port(device.strip())
    meter = normalize_meter(meter)
    old = read_config(directory)
    same = old is not None and old["meter"] == meter
    if profile not in supported_profiles():
        raise ValueError("Dieses Zählerprofil ist nicht verfügbar.")
    probe = make_reader(device, old["meter_id"] if same else None, profile=profile, key_hex=key)
    print("Zählerverbindung wird geprüft …", flush=True)
    probe()
    config = {"version": 2, "device": device, "meter": meter, "meter_id": probe.meter_id, "profile": profile,
              "code": old["code"] if same else "".join(secrets.choice(CODE_ALPHABET) for _ in range(12))}
    write_config(directory, config)
    return config


class Gateway(ThreadingHTTPServer):
    # Windows SO_REUSEADDR can let two listening servers share one address.
    # Keep POSIX restart behavior, but require one owner per Windows port.
    allow_reuse_address = False if os.name == "nt" else ThreadingHTTPServer.allow_reuse_address
    request_queue_size = 16
    max_connections = 16
    tls_handshake_timeout = 3
    connection_lifetime = 30
    max_failure_buckets = 256
    max_aggregate_failures = 256

    def server_bind(self):
        if os.name == "nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def configure_tls(self, context):
        """Keep accept() raw; negotiate TLS only inside a bounded worker."""
        if not isinstance(context, ssl.SSLContext):
            raise ValueError("A configured TLS server context is required")
        with self._connection_lock:
            if self._closing or self._connections or self._tls_context is not None:
                raise ValueError("TLS must be configured once before serving clients")
            self._tls_context = context
            self.secure = True

    def get_request(self):
        # A caller must not reintroduce an eager handshake on the listen socket.
        if isinstance(self.socket, ssl.SSLSocket):
            raise OSError("Use configure_tls instead of wrapping the listening socket")
        return super().get_request()

    @staticmethod
    def _close_connection(connection):
        try:
            connection.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        try:
            connection.close()
        except OSError:
            pass

    def _expire_connection(self, ticket):
        with self._connection_lock:
            connection = self._connections.get(ticket)
        if connection is not None:
            self._close_connection(connection)

    @staticmethod
    def _finish_connection(connection):
        # Send EOF in the response direction first. Closing a Windows socket
        # with an early rejected, still unread request body can otherwise reset
        # the peer before it receives the already flushed HTTP error response.
        try:
            connection.shutdown(socket.SHUT_WR)
            deadline = time.monotonic() + .2
            remaining = 64 * 1024
            while remaining:
                timeout = deadline - time.monotonic()
                if timeout <= 0:
                    break
                connection.settimeout(timeout)
                packet = connection.recv(min(8192, remaining))
                if not packet:
                    break
                remaining -= len(packet)
        except OSError:
            pass
        finally:
            try:
                connection.close()
            except OSError:
                pass

    def process_request(self, request, client_address):
        if not self._worker_slots.acquire(blocking=False):
            self._close_connection(request)
            return
        with self._connection_lock:
            if self._closing:
                self._worker_slots.release()
                self._close_connection(request)
                return
            self._connections[request] = request
        try:
            super().process_request(request, client_address)
        except BaseException:
            with self._connection_lock:
                self._connections.pop(request, None)
            self._worker_slots.release()
            self._close_connection(request)
            raise

    def process_request_thread(self, request, client_address):
        connection = request
        expiry = None
        try:
            # Bound the entire accepted connection, including trickled HTTP
            # headers, rather than restarting a lifetime with every new byte.
            expiry = threading.Timer(self.connection_lifetime, self._expire_connection, args=(request,))
            expiry.daemon = True
            expiry.start()
            with self._connection_lock:
                if self._closing:
                    return
                if self._tls_context is not None:
                    request.settimeout(self.tls_handshake_timeout)
                    connection = self._tls_context.wrap_socket(request, server_side=True,
                                                               do_handshake_on_connect=False)
                    self._connections[request] = connection
            if self._tls_context is not None:
                connection.do_handshake()
            connection.settimeout(12)
            self.finish_request(connection, client_address)
        except (OSError, ValueError):
            # Invalid/expired TLS and closed sockets are normal peer failures.
            # Do not log addresses, request strings, credentials or TLS details.
            pass
        except Exception:
            self.handle_error(connection, client_address)
        finally:
            try:
                # Only normal completion receives the bounded graceful drain.
                # Deadlines/server shutdown keep their immediate SHUT_RDWR close.
                self._finish_connection(connection)
            finally:
                if expiry is not None:
                    expiry.cancel()
                with self._connection_lock:
                    self._connections.pop(request, None)
                self._worker_slots.release()

    def handle_error(self, request, client_address):
        # The default traceback may include secret-bearing parser/IO exceptions.
        # Fixed client errors are emitted by the handler; no raw request logging.
        pass

    def server_close(self):
        with self._connection_lock:
            self._closing = True
            connections = list(self._connections.values())
        for connection in connections:
            self._close_connection(connection)
        super().server_close()

    def __init__(self, address, collector=None, config=None, tls_name=None, pairing_store=None,
                 data_directory=None, prepared_credential=False, managed_credential=False, bridge_simulation=None,
                 wienernetze=None, local_app=False):
        if local_app and any(value is not None for value in (collector, config, pairing_store, data_directory, bridge_simulation, wienernetze)):
            raise ValueError("Die lokale App ist von Stationsdaten und Provider-Zugängen getrennt.")
        if bridge_simulation is not None and any(value is not None for value in (collector, config, pairing_store, data_directory)):
            raise ValueError("Simulation und echte Stationsdaten müssen getrennt bleiben.")
        if wienernetze is not None and any(value is not None for value in (collector, config, pairing_store, data_directory, bridge_simulation)):
            raise ValueError("Wiener-Netze-Abruf und Stationsdaten müssen getrennt bleiben.")
        self._connection_lock = threading.Lock()
        self._worker_slots = threading.BoundedSemaphore(self.max_connections)
        self._connections = {}
        self._closing = False
        self._tls_context = None
        super().__init__(address, StaticApp)
        self.bridge_simulation = bridge_simulation
        self.wienernetze = wienernetze
        self.local_app = local_app
        self.collector = collector
        self.config = config
        self.tls_name = tls_name
        self.secure = False
        self.auth_lock = threading.Lock()
        self.failures = deque(maxlen=self.max_aggregate_failures)
        self.failure_buckets = OrderedDict()
        self.pairing_store = pairing_store
        self.state_lock = threading.RLock()
        self.privacy = None
        self.reset = None
        self.erase_challenge = None
        self.erase_receipt = None
        self._maintenance_at = 0
        self.prepared_credential = prepared_credential
        self.external_credential = False
        if data_directory is not None:
            from station_privacy import StationPrivacy
            self.privacy = StationPrivacy(data_directory)
            self.reset = self.privacy.reset_state()
            self.external_credential = prepared_credential and not (managed_credential and
                (self.privacy.directory / "am550-key.cred").is_file())
            if self.reset:
                if self.collector:
                    self.collector.close()
                self.collector = None
                self.config = None
                self.pairing_store = None
            elif self.collector:
                self.collector.set_retention(self.privacy.days)
                self.privacy.prune()

    def service_actions(self):
        if time.monotonic() < self._maintenance_at:
            return
        self._maintenance_at = time.monotonic() + 60
        with self.state_lock:
            if self.wienernetze:
                self.wienernetze.prune()
            for name in ("erase_challenge", "erase_receipt"):
                value = getattr(self, name)
                if value and time.monotonic() >= value["expires"]:
                    setattr(self, name, None)
            if self.reset:
                return
            try:
                if self.privacy:
                    self.privacy.prune()
                if self.pairing_store:
                    self.pairing_store.cleanup_expired()
            except Exception:
                # Do not log paths, meter identifiers or database contents.
                # Reads also enforce retention and fail rather than return old data.
                self._maintenance_at = time.monotonic() + 60

    def reset_response(self):
        return {"stationReset": True, "erased": self.reset.get("phase") == "complete",
                "collectionStopped": True,
                "externalCredentialRemaining": self.reset.get("externalCredentialRemaining", False),
                "serviceStopRequired": self.reset.get("serviceStopRequired", False)}

    def erase_station(self):
        # A durable stop marker comes first. Any subsequent I/O failure leaves
        # the station stopped on this run AND after a power cycle.
        self.privacy.owned_files()
        self.privacy.mark_reset(complete=False, external_credential=self.external_credential,
                                service_stop_required=self.prepared_credential)
        self.reset = self.privacy.reset_state()
        try:
            if self.collector:
                self.collector.close()
            self.collector = None
            if self.pairing_store:
                self.pairing_store.revoke_all()
            self.privacy.erase_owned_files()
            self.privacy.mark_reset(complete=True, external_credential=self.external_credential,
                                    service_stop_required=self.prepared_credential)
            self.reset = self.privacy.reset_state()
        finally:
            if self.config:
                self.config.clear()
            if self.pairing_store:
                self.pairing_store.meter = ""
                self.pairing_store.binding = ""
            self.config = None
            self.pairing_store = None
            with self.auth_lock:
                self.failures.clear()
                self.failure_buckets.clear()
        return self.reset_response()

    def _invalid_attempt_status(self, family, peer, status):
        """Called under auth_lock, after a credential was found to be invalid.

        Valid credentials bypass these counters. An unauthenticated peer cannot
        turn anti-guessing state into an authorization denial for a valid user.
        No credential or forwarded HTTP header is part of the stored key.
        """
        now = time.monotonic()
        try:
            source = str(ip_address(peer))
        except (ValueError, TypeError):
            source = "local"
        while self.failures and self.failures[0] <= now - 60:
            self.failures.popleft()
        for key in list(self.failure_buckets):
            values = self.failure_buckets[key]
            while values and values[0] <= now - 60:
                values.popleft()
            if not values:
                del self.failure_buckets[key]
        key = (source, family)
        values = self.failure_buckets.pop(key, deque(maxlen=10))
        limited = len(values) >= 10 or len(self.failures) >= self.max_aggregate_failures
        values.append(now)
        self.failures.append(now)
        self.failure_buckets[key] = values
        while len(self.failure_buckets) > self.max_failure_buckets:
            self.failure_buckets.popitem(last=False)
        return 429 if limited else status

    def authorize(self, supplied, peer=None):
        with self.auth_lock:
            if self.pairing_store:
                self.pairing_store.cleanup_expired()
            expected = self.config["code"].encode("ascii")
            allowed = hmac.compare_digest(expected, supplied.encode("utf-8"))
            if not allowed and self.pairing_store:
                allowed = self.pairing_store.accepts(supplied)
            if not allowed:
                return self._invalid_attempt_status("code", peer, 401)
            return 200

    def redeem_invitation(self, token, expected_meter, device, peer=None):
        with self.auth_lock:
            if not self.pairing_store:
                return 503, None
            try:
                code = self.pairing_store.redeem(token, expected_meter=expected_meter, device=device)
            except ValueError:
                return 409, None
            if code is None:
                return self._invalid_attempt_status("invitation", peer, 410), None
            return 200, code

    def authorize_session(self, token, peer=None):
        with self.auth_lock:
            if not self.pairing_store:
                return 503
            if not self.pairing_store.use_session(token):
                return self._invalid_attempt_status("session", peer, 401)
            return 200


def session_cookie_header(token=None):
    from pairing import SESSION_SECONDS
    age = SESSION_SECONDS if token else 0
    return f"{SESSION_COOKIE}={token or ''}; Max-Age={age}; Path=/; Secure; HttpOnly; SameSite=Strict"


def session_cookie_value(headers):
    values = headers.get_all("Cookie", [])
    if len(values) > 1:
        raise ValueError("Mehrdeutige Sitzung")
    found = []
    for item in (values[0].split(";") if values else []):
        name, separator, value = item.strip().partition("=")
        if name == SESSION_COOKIE:
            if not separator or not re.fullmatch(r"[0-9A-F]{64}", value):
                raise ValueError("Ungültige Sitzung")
            found.append(value)
    if len(found) > 1:
        raise ValueError("Mehrdeutige Sitzung")
    return found[0] if found else None


def private_address(value):
    try:
        address = IPv4Address(value)
    except ValueError:
        return False
    return any(address in network for network in PRIVATE_RANGES)


def lan_address(requested):
    if requested != "auto":
        if not private_address(requested):
            raise ValueError("Für --lan bitte die private IPv4-Adresse des WLAN-Adapters angeben.")
        return requested

    try:
        interfaces = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET, socket.SOCK_STREAM)
    except OSError:
        interfaces = []
    candidates = sorted({entry[4][0] for entry in interfaces if private_address(entry[4][0])})
    hint = "Die WLAN-Adresse findest du unter Windows mit ipconfig. Startbeispiel: python start.py --lan 192.168.1.23"
    if not candidates:
        raise ValueError("Keine private IPv4-Adresse erkannt. " + hint)
    if len(candidates) == 1:
        return candidates[0]
    choices = ", ".join(candidates)
    if not sys.stdin.isatty():
        raise ValueError(f"Mehrere private Adressen gefunden ({choices}). " + hint)
    for index, value in enumerate(candidates, 1):
        print(f"  {index}. {value}")
    try:
        index = int(input("Nummer des WLAN-Adapters wählen: "))
    except (ValueError, EOFError):
        index = 0
    if not 1 <= index <= len(candidates):
        raise ValueError("Die Auswahl war ungültig. " + hint)
    return candidates[index - 1]


class StaticApp(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def log_message(self, fmt, *args):
        # A local user may paste a private identifier in a URL.
        pass

    def do_GET(self):
        if self.path == "/api/wn/status":
            if not self.valid_request_origin():
                return self.json_response(403)
            if not self.secure_enough():
                return self.json_response(426)
            with self.server.state_lock:
                return self.json_response(200, self.server.wienernetze.status() if self.server.wienernetze else
                                          {"available": False, "connected": False})
        if self.path == "/api/bridge/status":
            if not self.valid_request_origin():
                return self.json_response(403)
            if not self.secure_enough():
                return self.json_response(426)
            if self.server.bridge_simulation is None:
                return self.json_response(503, {"simulation": True, "error": "simulation-not-active"})
            with self.server.state_lock:
                return self.json_response(200, self.server.bridge_simulation.snapshot())
        if self.path == "/api/reader":
            if not self.valid_request_origin():
                return self.json_response(403)
            return self.json_response(200, {"available": self.server.collector is not None and self.secure_enough()})
        self.serve_file(with_body=True)

    def do_HEAD(self):
        self.serve_file(with_body=False)

    def json_response(self, status, payload=None, cookie=None, retry_after=60):
        data = json.dumps(payload if payload is not None else {}, allow_nan=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        if status == 429:
            self.send_header("Retry-After", str(retry_after))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def secure_enough(self):
        return self.server.secure or self.server.server_address[0] == HOST

    def valid_request_origin(self, require_origin=False):
        host, port = self.server.server_address[:2]
        proto = "https" if self.server.secure else "http"
        suffix = "" if port == (443 if self.server.secure else 80) else f":{port}"
        names = {host}
        if host == HOST:
            names.add("localhost")
        if self.server.secure and self.server.tls_name:
            names.add(self.server.tls_name)
        received = self.headers.get("Host", "").lower()
        allowed = {name + suffix for name in names} | {f"{name}:{port}" for name in names}
        if received not in allowed or len(self.headers.get_all("Host", [])) != 1:
            return False
        origin = self.headers.get("Origin")
        if origin is None:
            return not require_origin
        return origin.lower() == f"{proto}://{received}" and len(self.headers.get_all("Origin", [])) == 1

    def do_POST(self):
        return self._do_POST()

    def _do_POST(self):
        if self.path.startswith("/api/wn/"):
            return self._wienernetze_post()
        if self.path not in ("/api/reader/read", "/api/reader/pair", "/api/reader/redeem",
                             "/api/reader/login", "/api/reader/session", "/api/reader/logout",
                             "/api/reader/privacy", "/api/reader/retention", "/api/reader/erase/prepare", "/api/reader/erase",
                             "/api/bridge/action"):
            return self.json_response(404)
        try:
            if self.path == "/api/bridge/action" and (self.headers.get("Transfer-Encoding") or
                    len(self.headers.get_all("Content-Length", [])) != 1):
                raise ValueError
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 2048 or self.headers.get_content_type() != "application/json":
                raise ValueError
            packet = self.rfile.read(length)
            if len(packet) != length:
                raise ValueError
        except (ValueError, TimeoutError):
            return self.json_response(400)
        if not self.valid_request_origin(require_origin=True):
            return self.json_response(403)
        if not self.secure_enough():
            return self.json_response(426)
        privacy_endpoint = self.path in ("/api/reader/privacy", "/api/reader/retention", "/api/reader/erase/prepare", "/api/reader/erase")
        cookie_endpoint = privacy_endpoint or self.path in ("/api/reader/login", "/api/reader/session", "/api/reader/logout")
        if cookie_endpoint and not self.server.secure:
            return self.json_response(426)
        try:
            data = json.loads(packet)
        except (ValueError, UnicodeError, RecursionError):
            return self.json_response(400)
        with self.server.state_lock:
            if self.path == "/api/bridge/action":
                if self.server.bridge_simulation is None:
                    return self.json_response(503, {"simulation": True, "error": "simulation-not-active"})
                from bridge import BridgeError
                origin = ("https" if self.server.secure else "http") + "://" + self.headers["Host"].lower()
                try:
                    result = self.server.bridge_simulation.action(data, origin)
                except BridgeError as error:
                    return self.json_response(error.status, {"simulation": True, "error": error.code})
                return self.json_response(200, result)
            return self._dispatch_post(data, privacy_endpoint)

    def _wienernetze_post(self):
        from wienernetze import WienerNetzeError, cookie_header, cookie_value
        action = self.path.removeprefix("/api/wn/")
        if action not in ("connect", "select", "sync", "session", "disconnect"):
            return self.json_response(404)
        if not self.valid_request_origin(require_origin=True):
            return self.json_response(403, {"error": "invalid-origin"})
        if not self.secure_enough():
            return self.json_response(426, {"error": "https-required"})
        if self.headers.get("Authorization"):
            return self.json_response(400, {"error": "invalid-request"})
        try:
            if "Transfer-Encoding" in self.headers or len(self.headers.get_all("Content-Length", [])) != 1:
                raise ValueError
            length = int(self.headers["Content-Length"])
            if not 0 < length <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError
            packet = self.rfile.read(length)
            if len(packet) != length:
                raise ValueError
            data = json.loads(packet)
            token = cookie_value(self.headers)
        except WienerNetzeError as error:
            return self.json_response(error.status, {"error": error.code})
        except (ValueError, UnicodeError, RecursionError, TimeoutError):
            return self.json_response(400, {"error": "invalid-request"})
        with self.server.state_lock:
            if self.server.wienernetze is None:
                return self.json_response(503, {"error": "wienernetze-not-active"})
            try:
                result, session = self.server.wienernetze.action(action, data, token)
                return self.json_response(200, result,
                                          cookie=cookie_header(session, self.server.secure) if session is not None else None)
            except WienerNetzeError as error:
                retry_after = 60
                if error.status == 429 and action == "sync" and self.server.wienernetze.next_sync:
                    remaining = self.server.wienernetze.next_sync / 1000 - self.server.wienernetze.clock()
                    retry_after = max(1, int(remaining) + 1)
                return self.json_response(error.status, {"error": error.code}, retry_after=retry_after)
            except Exception:
                # Never leak provider bodies, paths, meter identifiers or keys.
                return self.json_response(503, {"error": "provider-unavailable"})

    def _dispatch_post(self, data, privacy_endpoint):
        authorization = self.headers.get("Authorization", "")
        if len(self.headers.get_all("Authorization", [])) > 1:
            return self.json_response(400)
        token = authorization[7:] if authorization.startswith("Bearer ") else ""
        if self.server.reset:
            receipt = self.server.erase_receipt
            if self.path == "/api/reader/erase" and receipt and time.monotonic() < receipt["expires"]:
                try:
                    credential = token.replace("-", "").replace(" ", "").upper() if authorization else session_cookie_value(self.headers)
                    confirmation = data.get("confirmation") if isinstance(data, dict) else None
                    if (isinstance(credential, str) and isinstance(confirmation, str) and
                            hmac.compare_digest(receipt["binding"], hashlib.sha256(credential.encode("ascii")).hexdigest()) and
                            hmac.compare_digest(receipt["digest"], hashlib.sha256(confirmation.encode("ascii")).hexdigest())):
                        return self.json_response(200, self.server.reset_response(), cookie=session_cookie_header())
                except (ValueError, UnicodeError):
                    pass
            return self.json_response(503, self.server.reset_response(), cookie=session_cookie_header())
        if (self.server.collector is None or self.server.config is None) and self.path != "/api/reader/logout":
            return self.json_response(503)
        if self.path == "/api/reader/redeem":
            try:
                if (not isinstance(data, dict) or set(data) - {"meter", "device"} or
                        not isinstance(data.get("device"), str) or not re.fullmatch(r"[0-9A-F]{64}", data["device"]) or
                        ("meter" in data and (not isinstance(data["meter"], str) or not METER.fullmatch(data["meter"])))):
                    return self.json_response(400)
                status, code = self.server.redeem_invitation(token, data.get("meter"), data["device"], peer=self.client_address[0])
            except (ValueError, UnicodeError, RecursionError):
                return self.json_response(400)
            except Exception:
                return self.json_response(503)
            return self.json_response(status, {"meter": self.server.config["meter"], "code": code} if status == 200 else None)
        if self.path in ("/api/reader/session", "/api/reader/logout"):
            if data != {} or authorization:
                return self.json_response(400)
            try:
                session = session_cookie_value(self.headers)
                if self.path == "/api/reader/logout":
                    if self.server.pairing_store:
                        self.server.pairing_store.revoke_session(session)
                    return self.json_response(200, {"session": False}, cookie=session_cookie_header())
                status = self.server.authorize_session(session, peer=self.client_address[0])
            except ValueError:
                return self.json_response(400)
            except Exception:
                return self.json_response(503)
            if status != 200:
                return self.json_response(status)
            return self.json_response(200, {"meter": self.server.config["meter"], "session": True},
                                      cookie=session_cookie_header(session))
        set_cookie = None
        try:
            normalized = token.replace("-", "").replace(" ", "").upper()
            if (self.path == "/api/reader/read" or privacy_endpoint) and not authorization:
                if not self.server.secure:
                    return self.json_response(426 if self.headers.get("Cookie") else 401)
                session = session_cookie_value(self.headers)
                status = self.server.authorize_session(session, peer=self.client_address[0])
                if status == 200:
                    set_cookie = session_cookie_header(session)
            else:
                status = self.server.authorize(normalized, peer=self.client_address[0])
        except ValueError:
            return self.json_response(400)
        except Exception:
            return self.json_response(503)
        if status != 200:
            return self.json_response(status)
        if privacy_endpoint:
            return self.privacy_request(data, normalized if authorization else session)
        if self.path == "/api/reader/login":
            from pairing import SESSION_LABELS
            if (not isinstance(data, dict) or set(data) - {"remember", "label", "meter"} or
                    data.get("remember") is not True or data.get("label") not in SESSION_LABELS or
                    ("meter" in data and (not isinstance(data["meter"], str) or not METER.fullmatch(data["meter"])))):
                return self.json_response(400)
            if data.get("meter") and data["meter"] != self.server.config["meter"]:
                return self.json_response(409)
            if not self.server.pairing_store:
                return self.json_response(503)
            try:
                session = self.server.pairing_store.create_session(data["label"], source=normalized)
            except ValueError:
                return self.json_response(409)
            except Exception:
                return self.json_response(503)
            return self.json_response(200, {"meter": self.server.config["meter"], "session": True},
                                      cookie=session_cookie_header(session))
        try:
            if self.path == "/api/reader/pair":
                if data != {}:
                    return self.json_response(400)
                return self.json_response(200, {"meter": self.server.config["meter"]})
            if not isinstance(data, dict) or not isinstance(data.get("meter"), str):
                raise ValueError
            since = data.get("since")
            if since is not None and (type(since) is not int or not 0 <= since <= 2**53-1):
                raise ValueError
            if data["meter"] != self.server.config["meter"]:
                return self.json_response(404)
        except (ValueError, UnicodeError, TimeoutError, RecursionError):
            return self.json_response(400)
        try:
            snapshot = self.server.collector.snapshot(since=since)
        except Exception:
            return self.json_response(503)
        self.json_response(200, snapshot, cookie=set_cookie)

    def privacy_request(self, data, credential):
        from collector import RETENTION_DAYS
        if self.server.privacy is None:
            return self.json_response(503)
        endpoint = self.path.rsplit("/", 1)[-1]
        expected = {"meter", "days"} if endpoint == "retention" else {"meter", "confirmation"} if endpoint == "erase" else {"meter"}
        if not isinstance(data, dict) or set(data) != expected or not isinstance(data.get("meter"), str):
            return self.json_response(400)
        if data["meter"] != self.server.config["meter"]:
            return self.json_response(404)
        scope = {"externalCredential": self.server.external_credential,
                 "serviceStopRequired": self.server.prepared_credential}
        try:
            if endpoint == "privacy":
                return self.json_response(200, {"retentionDays": self.server.privacy.days, "choices": list(RETENTION_DAYS), **scope})
            if endpoint == "retention":
                self.server.privacy.set_days(data["days"])
                self.server.collector.set_retention(data["days"])
                self.server.privacy.prune()
                return self.json_response(200, {"retentionDays": self.server.privacy.days})
            binding = hashlib.sha256(credential.encode("ascii")).hexdigest()
            if endpoint == "prepare":
                confirmation = secrets.token_hex(16)
                self.server.erase_challenge = {"digest": hashlib.sha256(confirmation.encode("ascii")).hexdigest(),
                    "binding": binding, "expires": time.monotonic() + 120}
                return self.json_response(200, {"confirmation": confirmation, "expiresIn": 120, **scope})
            confirmation = data.get("confirmation")
            if not isinstance(confirmation, str) or not re.fullmatch(r"[0-9a-f]{32}", confirmation):
                return self.json_response(400)
            challenge = self.server.erase_challenge
            hashed = hashlib.sha256(confirmation.encode("ascii")).hexdigest()
            if (not challenge or time.monotonic() >= challenge["expires"] or
                    not hmac.compare_digest(challenge["binding"], binding) or
                    not hmac.compare_digest(challenge["digest"], hashed)):
                return self.json_response(409)
            self.server.erase_challenge = None
            result = self.server.erase_station()
            self.server.erase_receipt = {"digest": hashed, "binding": binding, "expires": time.monotonic() + 120}
            return self.json_response(200, result, cookie=session_cookie_header())
        except ValueError:
            return self.json_response(400)
        except Exception:
            return self.json_response(503, self.server.reset_response() if self.server.reset else None,
                                      cookie=session_cookie_header() if self.server.reset else None)

    def serve_file(self, with_body):
        if not self.valid_request_origin():
            self.send_error(403)
            return
        try:
            path = unquote(urlsplit(self.path).path)
            if not path.startswith("/") or "\\" in path or ":" in path or "\x00" in path:
                raise ValueError
            name = path[1:] or ("day.html" if self.server.wienernetze is not None or self.server.local_app else "index.html")
            if name not in PUBLIC_FILES:
                raise FileNotFoundError
            resource = (SITE / name).resolve()
            if resource.relative_to(SITE).as_posix() != name:
                raise FileNotFoundError
            if not resource.is_file():
                raise FileNotFoundError
            stream = resource.open("rb")
        except (ValueError, OSError, RuntimeError):
            self.send_error(404)
            return
        with stream:
            mime = mimetypes.guess_type(resource.name)[0] or "application/octet-stream"
            if resource.suffix.lower() == ".js":
                mime = "text/javascript"
            if resource.suffix.lower() == ".webmanifest":
                mime = "application/manifest+json"
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(stream.seek(0, 2)))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            if name == "day.html":
                self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
                self.send_header("Permissions-Policy", "publickey-credentials-get=(self), publickey-credentials-create=(self)")
            if name == "modules/invoice-worker.js":
                # Workers need their own response policy; document CSP alone
                # does not restrict a worker's fetch/importScripts calls.
                self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            if with_body:
                stream.seek(0)
                try:
                    shutil.copyfileobj(stream, self.wfile)
                except (BrokenPipeError, ConnectionResetError):
                    pass


def run_local(args, parser):
    """Public static shell only: personal records live in the user's browser."""
    if args.lan and not args.cert:
        parser.error("Die lokale App im WLAN benötigt vertrauenswürdiges HTTPS mit --cert und --key.")
    try:
        tls = tls_context(args.cert, args.key) if args.cert else None
        host = lan_address(args.lan) if args.lan else HOST
        server = Gateway((host, args.port), tls_name=(args.tls_name or "").lower(), local_app=True)
    except (ValueError, OSError):
        parser.exit(1, "Die lokale App konnte nicht starten. Bitte Port und HTTPS-Konfiguration prüfen.\n")
    with server:
        if tls:
            server.configure_tls(tls)
        url = f"{'https' if tls else 'http'}://{args.tls_name or host}:{server.server_port}/day.html"
        print("Lokale Verbrauchsapp: Übersicht, Vertrag, Agent und Datenverbindung.")
        print("Keine automatische Anmeldung oder Abfrage bei Wiener Netze. Strg+C beendet diesen Dateiserver.")
        print(url, flush=True)
        try:
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def run_wienernetze(args, parser):
    """Isolated private API mode: never open a hardware station's data path."""
    if args.lan and not args.cert:
        parser.error("Wiener-Netze-Zugangsdaten im WLAN benötigen --cert und --key für HTTPS.")
    from wienernetze import WienerNetzeService
    service = WienerNetzeService()
    try:
        tls = tls_context(args.cert, args.key) if args.cert else None
        host = lan_address(args.lan) if args.lan else HOST
        server = Gateway((host, args.port), tls_name=(args.tls_name or "").lower(), wienernetze=service)
    except (ValueError, OSError):
        parser.exit(1, "Wiener-Netze-App konnte nicht starten. Bitte Port und HTTPS-Konfiguration prüfen.\n")
    with server:
        if tls:
            server.configure_tls(tls)
        url = f"{'https' if tls else 'http'}://{args.tls_name or host}:{server.server_port}/day.html"
        print("Wiener Netze: privater Vortagsabruf über den freigegebenen Kund*innen-API-Zugang.")
        print("API-Zugang nur im Arbeitsspeicher dieses Servers. Browser-Historie nur nach eigener Speicherwahl dauerhaft.")
        print("Daten & Verbindung öffnet die Einrichtung. Strg+C beendet die Serververbindung.")
        print(url, flush=True)
        try:
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            service.clear()


def run_bridge_simulation(args, parser):
    """Explicit RAM-only mode: never resolve or open a household data directory."""
    if args.lan and not args.cert:
        parser.error("Die Simulation im WLAN benötigt --cert und --key für HTTPS.")
    from bridge import BridgeSimulation
    try:
        tls = tls_context(args.cert, args.key) if args.cert else None
        host = lan_address(args.lan) if args.lan else HOST
        server = Gateway((host, args.port), tls_name=(args.tls_name or "").lower(), bridge_simulation=BridgeSimulation())
    except (ValueError, OSError) as error:
        parser.exit(1, f"Simulation konnte nicht starten: {error}\n")
    with server:
        if tls:
            server.configure_tls(tls)
        url = f"{'https' if tls else 'http'}://{args.tls_name or host}:{server.server_port}/bridge.html"
        print("Kellerstation und Wohnungsbox: Simulation mit erfundenen Daten nur im Arbeitsspeicher.")
        print("Keine Verbindung zu einem echten Zähler. Strg+C beendet und verwirft die Simulation.")
        print(url, flush=True)
        try:
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description="Energie Agent Austria lokal starten")
    parser.add_argument("--port", type=int, default=8765, help="Lokaler Port (Standard 8765)")
    parser.add_argument("--open", action="store_true", help="App im Standardbrowser öffnen")
    parser.add_argument("--lan", nargs="?", const="auto", metavar="PRIVATE-IP",
                        help="Handytest im eigenen WLAN über die angegebene oder erkannte IPv4-Adresse")
    parser.add_argument("--station", action="store_true", help="Geführter Start der Lesestation, im WLAN mit HTTPS")
    parser.add_argument("--tablet", action="store_true", help="Tablet-Lesestation per HTTPS im privaten WLAN starten")
    parser.add_argument("--prepared", action="store_true", help="Vorbereitete Linux-Station ohne Eingaben dauerhaft betreiben")
    parser.add_argument("--preview", action="store_true", help="Beispieldaten unabhängig von der Lesestation anzeigen")
    parser.add_argument("--simulate-bridge", action="store_true", help="Kellerstation und Wohnungsbox ausschließlich im Arbeitsspeicher simulieren")
    parser.add_argument("--wienernetze", action="store_true", help="Privaten Vortagsabruf über die Wiener-Netze-API starten, Zugang nur im Arbeitsspeicher")
    parser.add_argument("--local", action="store_true", help="Lokale plattformübergreifende App ohne automatische Provider-Verbindung starten")
    parser.add_argument("--setup-reader", action="store_true", help="Zählerleser einmalig mit dem Zählpunkt koppeln")
    parser.add_argument("--device", "--meter-port", help="Serieller Anschluss des Zählers, z. B. COM3")
    parser.add_argument("--profile", choices=supported_profiles(), help="Zählerprofil für die einmalige Einrichtung")
    parser.add_argument("--meter", help="Zählpunkt des angeschlossenen Zählers einrichten")
    parser.add_argument("--forget-reader", action="store_true", help="Kopplung am ausgeschalteten Standort aufheben")
    parser.add_argument("--finish-erasure", action="store_true", help="Nach gestopptem Dienst eine unterbrochene Stationslöschung abschließen")
    parser.add_argument("--cert", type=Path, help="PEM-Zertifikatskette für HTTPS")
    parser.add_argument("--key", type=Path, help="Privater PEM-Schlüssel für HTTPS")
    parser.add_argument("--tls-name", help="Alternativer DNS-Name aus dem HTTPS-Zertifikat")
    args = parser.parse_args()
    if args.local and (args.station or args.tablet or args.prepared or args.preview or args.simulate_bridge or args.wienernetze or
                      args.setup_reader or args.device or args.meter or args.profile or args.forget_reader or args.finish_erasure):
        parser.error("--local ist von API-Experiment, Simulation und Stationsdaten getrennt.")
    if args.wienernetze and (args.station or args.tablet or args.prepared or args.preview or args.simulate_bridge or
                            args.setup_reader or args.device or args.meter or args.profile or args.forget_reader or args.finish_erasure):
        parser.error("--wienernetze ist von Lesestation, Simulation, Vorschau und Löschung echter Stationsdaten getrennt.")
    if args.simulate_bridge and (args.station or args.tablet or args.prepared or args.preview or args.setup_reader or
                                args.device or args.meter or args.profile or args.forget_reader or args.finish_erasure):
        parser.error("--simulate-bridge ist von Lesestation, Einrichtung, Vorschau und Löschung echter Daten getrennt.")
    if args.prepared:
        if (args.preview or args.setup_reader or args.device or args.meter or args.profile or args.open or
                args.forget_reader or args.finish_erasure or args.tablet or args.station or not args.lan or args.lan == "auto" or not args.cert):
            parser.error("--prepared benötigt --lan PRIVATE-IP sowie --cert und --key; Einrichtung, Vorschau und interaktiver Start sind getrennt.")
        args.station = True
    if args.tablet and (args.station or args.forget_reader):
        parser.error("--tablet startet eine eigene HTTPS-Lesestation und ist mit diesen Optionen unvereinbar.")
    if args.tablet:
        args.station = True
    if args.preview and (args.station or args.setup_reader or args.device or args.meter or args.profile or args.forget_reader):
        parser.error("--preview und die Einrichtung einer Lesestation schließen einander aus.")
    if not 1 <= args.port <= 65535:
        parser.error("Bitte einen Port von 1 bis 65535 angeben.")
    if bool(args.cert) != bool(args.key):
        parser.error("--cert und --key gemeinsam angeben.")
    if args.station and args.lan and not (args.cert or args.tablet):
        parser.error("Die Lesestation im WLAN benötigt HTTPS. Verwende --cert und --key oder --tablet.")
    if args.tls_name and not args.tablet and (not args.cert or not re.fullmatch(r"[a-z0-9][a-z0-9.-]{0,251}[a-z0-9]", args.tls_name.lower())):
        parser.error("--tls-name benötigt ein passendes Zertifikat und einen gültigen DNS-Namen.")
    if bool(args.device) != bool(args.meter):
        parser.error("--device und --meter gemeinsam angeben.")
    if args.profile and not (args.setup_reader or args.device or args.station):
        parser.error("--profile dient der Einrichtung. Bitte --setup-reader oder --device und --meter verwenden.")
    if args.simulate_bridge:
        return run_bridge_simulation(args, parser)
    if args.local:
        return run_local(args, parser)
    if args.wienernetze:
        return run_wienernetze(args, parser)
    directory = data_home()
    if args.finish_erasure:
        if args.preview or args.station or args.tablet or args.setup_reader or args.device or args.forget_reader:
            parser.error("--finish-erasure wird allein nach dem Stoppen des Stationsdienstes verwendet.")
        from station_privacy import StationPrivacy
        try:
            privacy = StationPrivacy(directory)
            reset = privacy.reset_state()
            if not reset:
                raise ValueError("Es gibt keine begonnene Stationslöschung. Bitte zuerst die Löschfunktion in der App verwenden.")
            if not sys.stdin.isatty():
                raise ValueError("Zum Abschließen die Station stoppen und diesen Befehl in einem Terminal öffnen.")
            print("Der Stationsdienst muss gestoppt sein. Noch vorhandene App-Haushaltsdaten werden endgültig gelöscht.")
            if input("Zum Bestätigen LOESCHEN eingeben: ").strip() != "LOESCHEN":
                raise ValueError("Die Löschung wurde nicht bestätigt.")
            privacy.erase_owned_files()
            privacy.mark_reset(complete=True, external_credential=reset.get("externalCredentialRemaining", False),
                               service_stop_required=reset.get("serviceStopRequired", False))
        except (OSError, ValueError, EOFError) as error:
            parser.exit(1, str(error) + "\n")
        print("App-Haushaltsdaten auf dieser Station gelöscht. Externe Schlüssel, Exporte und Sicherungen getrennt prüfen. Die Station bleibt zurückgesetzt.")
        return
    if args.forget_reader:
        if (directory / "tablet-zugaenge.sqlite3").exists():
            from pairing import PairingStore
            PairingStore(directory, "", "").revoke_all()
        (directory / CONFIG_FILE).unlink(missing_ok=True)
        print("Zugang für den nächsten Start entfernt. Eine laufende Station bitte beenden. Die Messhistorie bleibt im Datenordner:", directory)
        return
    if not (SITE / "index.html").is_file():
        parser.exit(1, "Die Datei dist/index.html fehlt. Bitte den Projektordner vollständig entpacken.\n")
    try:
        from station_privacy import StationPrivacy, RESET_FILE
        privacy = None if args.preview else StationPrivacy(directory)
        reset = privacy.reset_state() if privacy else None
        if args.tablet:
            tls, args.tls_name = tablet_transport(args, directory)
        else:
            tls = tls_context(args.cert, args.key) if args.cert else None
        if args.station and tls and args.lan is None:
            args.lan = "auto"
        host = lan_address(args.lan) if args.lan else HOST
        config = None if args.preview or reset else read_config(directory)
        if args.prepared and not reset:
            from station_service import read_credential_key, validate_prepared
            validate_prepared(directory, config, host=host, tls=tls)
        key = None
        if args.device or args.setup_reader or (args.station and not reset and (config is None or args.profile)):
            print("Direktablesung einrichten\nWähle die freigeschaltete Kundenschnittstelle, die als serieller Anschluss auf diesem Rechner bereitsteht.")
            if args.profile:
                profile = args.profile
            elif args.device:
                profile = (config or {}).get("profile", "dsmr")
            else:
                profile = choose_profile((config or {}).get("profile"))
            device_input = args.device or choose_device()
            meter_input = args.meter or input("Zählpunktbezeichnung laut Stromrechnung (AT…): ")
            key = session_key(profile)
            config = setup_config(directory, device_input, meter_input, profile, key)
            if reset:
                # Only an explicit local setup, after a successful physical
                # meter probe, can lift the durable reset marker.
                marker = directory / RESET_FILE
                privacy._check_file(marker)
                marker.unlink()
        elif config:
            key = read_credential_key(config.get("profile", "dsmr")) if args.prepared else session_key(config.get("profile", "dsmr"))
        collector = None
        if config:
            from collector import Collector
            from reader import make_reader
            fingerprint = hashlib.sha256(config["meter"].encode("ascii")).hexdigest()
            collector = Collector(directory / ("direkt-" + fingerprint + ".sqlite3"), config["meter"],
                                  make_reader(config["device"], config["meter_id"],
                                              profile=config.get("profile", "dsmr"), key_hex=key),
                                  retention_days=privacy.days)
        key = None
    except (ValueError, EOFError, OSError, ImportError) as error:
        parser.exit(1, str(error) + "\n")
    try:
        from pairing import PairingStore
        pairing_store = PairingStore(directory, config["meter"], config["meter_id"]) if config else None
        server = Gateway((host, args.port), collector, config, (args.tls_name or "").lower(), pairing_store=pairing_store,
                         data_directory=None if args.preview else directory,
                         prepared_credential=args.prepared and bool(os.environ.get("CREDENTIALS_DIRECTORY")) and
                                             (config or {}).get("profile", "dsmr") != "dsmr",
                         managed_credential=os.environ.get("ENERGIE_MANAGED_CREDENTIAL") == "1")
    except (OSError, ValueError) as error:
        parser.exit(1, f"Serverstart auf {host}:{args.port} fehlgeschlagen. Prüfe Adresse und Port. {error}\n")
    with server:
        if tls:
            server.configure_tls(tls)
        url = f"{'https' if tls else 'http'}://{args.tls_name or host}:{server.server_port}/"
        if args.tablet:
            url += "#tablet"
            print("Tablet mit demselben privaten WLAN verbinden und diese Adresse öffnen:")
        elif host != HOST:
            print("Handy und Rechner mit demselben privaten WLAN verbinden. Am Handy diese Adresse öffnen:")
        elif args.station:
            print("Die Lesestation ist auf diesem Rechner erreichbar. Für Handy oder Tablet im WLAN starte die HTTPS-Lesestation.")
        print(url, flush=True)
        if config and not args.prepared and (host == HOST or tls):
            code = config["code"]
            print("Dein Kopplungscode:", "-".join(code[i:i+4] for i in range(0,len(code),4)), flush=True)
            code = None
        if host != HOST and not tls:
            print("Die Direktablesung im WLAN benötigt HTTPS.", flush=True)
        if collector:
            print("Vorbereitete Station aktiv. Messwerte werden unabhängig vom Tablet aufgezeichnet." if args.prepared else
                  "Die Station liest automatisch, solange dieses Fenster geöffnet und der Rechner wach bleibt. Strg+C beendet die Station.", flush=True)
        try:
            if collector:
                collector.start()
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if collector:
                collector.close()


if __name__ == "__main__":
    main()
