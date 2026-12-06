"""Private, RAM-only Wiener Netze next-day adapter (Python standard library).

Protocol evidence: tschoerk/Wiener-Netze-Smart-Meter-API, client.py and its
quarter-hour fixtures, revision 528678f9e29faf18f4cad99b5eb087c22949269d.
This is an independent implementation, not a bundled third-party client.
The protocol has not yet been verified against a household's live API grant.
"""

from datetime import datetime, time as wall_time, timedelta, timezone
import hashlib
import hmac
import http.client
import json
import math
import re
import secrets
import ssl
import time
from urllib.parse import urlencode
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


TOKEN_HOST = "log.wien"
TOKEN_PATH = "/auth/realms/logwien/protocol/openid-connect/token"
API_HOST = "api.wstw.at"
API_PATH = "/gateway/WN_SMART_METER_API/1.0/"
METER_ID = re.compile(r"AT[0-9A-Z]{31}")
COOKIE_NAME = "energie-wn-session"
QUARTER_MS = 15 * 60 * 1000
RETENTION_DAYS = 30
SESSION_SECONDS = RETENTION_DAYS * 86400
SYNC_SECONDS = 3600
MAX_RESPONSE = 1024 * 1024
MAX_METERS = 100


class WienerNetzeError(ValueError):
    """Only a fixed public code leaves the adapter; never an upstream body."""

    def __init__(self, code, status=400):
        super().__init__(code)
        self.code = code
        self.status = status


def _bad_schema():
    return WienerNetzeError("unexpected-response", 502)


def _vienna_local(utc):
    try:
        return utc.astimezone(ZoneInfo("Europe/Vienna"))
    except ZoneInfoNotFoundError:
        # Stock Windows Python has no IANA database. Same contemporary EU rule
        # as the project's meter adapter; the host zone is never used.
        def transition(month):
            last = datetime(utc.year, month, 31, 1, tzinfo=timezone.utc)
            return last - timedelta(days=(last.weekday() + 1) % 7)
        hours = 2 if transition(3) <= utc < transition(10) else 1
        return utc.astimezone(timezone(timedelta(hours=hours)))


def _midnight(day):
    try:
        return datetime.combine(day, wall_time(), ZoneInfo("Europe/Vienna"))
    except ZoneInfoNotFoundError:
        # At midnight the applicable offset is unambiguous, also on change days.
        probe = datetime.combine(day, wall_time(), timezone.utc) - timedelta(hours=2)
        return datetime.combine(day, wall_time(), _vienna_local(probe).tzinfo)


def previous_day(now_seconds=None):
    utc = datetime.fromtimestamp(time.time() if now_seconds is None else now_seconds, timezone.utc)
    day = _vienna_local(utc).date() - timedelta(days=1)
    start = int(_midnight(day).timestamp() * 1000)
    end = int(_midnight(day + timedelta(days=1)).timestamp() * 1000)
    return day, start, end


def cookie_header(token="", secure=False):
    age = SESSION_SECONDS if token else 0
    return (f"{COOKIE_NAME}={token}; Path=/api/wn; Max-Age={age}; HttpOnly; SameSite=Strict" +
            ("; Secure" if secure else ""))


def cookie_value(headers):
    if len(headers.get_all("Cookie", [])) > 1:
        raise WienerNetzeError("invalid-request")
    raw = headers.get("Cookie", "")
    if len(raw) > 4096:
        raise WienerNetzeError("invalid-request")
    found = []
    for pair in raw.split(";"):
        name, separator, value = pair.strip().partition("=")
        if name == COOKIE_NAME and separator:
            found.append(value)
    if len(found) > 1 or (found and not re.fullmatch(r"[A-Za-z0-9_-]{43}", found[0])):
        raise WienerNetzeError("invalid-request")
    return found[0] if found else ""


def _json_request(host, path, *, method="GET", body=None, headers=None):
    """Direct verified TLS, no environment proxy, redirects, cookies or logging."""
    permitted = ((host == TOKEN_HOST and path == TOKEN_PATH and method == "POST") or
                 (host == API_HOST and path.startswith(API_PATH + "zaehlpunkte") and method == "GET"))
    if not permitted:
        raise WienerNetzeError("invalid-endpoint")
    connection = http.client.HTTPSConnection(host, timeout=10, context=ssl.create_default_context())
    packet_headers = {"Accept": "application/json", "Accept-Encoding": "identity", **(headers or {})}
    deadline = time.monotonic() + 25
    cap = 32768 if host == TOKEN_HOST else MAX_RESPONSE
    try:
        connection.request(method, path, body=body, headers=packet_headers)
        response = connection.getresponse()
        if response.status in (400, 401) and host == TOKEN_HOST:
            raise WienerNetzeError("credentials-rejected", 401)
        if response.status == 401:
            raise WienerNetzeError("credentials-rejected", 401)
        if response.status == 403:
            raise WienerNetzeError("access-not-approved", 403)
        if response.status == 429:
            raise WienerNetzeError("provider-rate-limit", 429)
        if response.status != 200:  # Includes every redirect, without following it.
            raise WienerNetzeError("provider-unavailable", 502)
        content_type = response.getheader("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type != "application/json" or response.getheader("Content-Encoding", "identity").lower() != "identity":
            raise _bad_schema()
        size = response.getheader("Content-Length")
        if size is not None and (not size.isascii() or not size.isdigit() or int(size) > cap):
            raise _bad_schema()
        chunks = bytearray()
        while len(chunks) <= cap:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise TimeoutError
            if connection.sock is not None:
                connection.sock.settimeout(min(10, remaining))
            chunk = response.read1(min(8192, cap + 1 - len(chunks)))
            if not chunk:
                break
            chunks.extend(chunk)
        if len(chunks) > cap:
            raise _bad_schema()
        try:
            return json.loads(chunks.decode("utf-8"), parse_constant=lambda _: (_ for _ in ()).throw(ValueError()))
        except (ValueError, UnicodeError, RecursionError):
            raise _bad_schema() from None
    except WienerNetzeError:
        raise
    except (OSError, http.client.HTTPException, ValueError):
        raise WienerNetzeError("provider-unavailable", 502) from None
    finally:
        connection.close()


def _credentials(data):
    if not isinstance(data, dict) or set(data) != {"clientId", "clientSecret", "apiKey"}:
        raise WienerNetzeError("invalid-request")
    for value in data.values():
        if not isinstance(value, str) or not 1 <= len(value) <= 1024 or any(not 33 <= ord(c) <= 126 for c in value):
            raise WienerNetzeError("invalid-request")
    return dict(data)


class WienerNetzeClient:
    def __init__(self, credentials, *, transport=_json_request, clock=time.time):
        self.credentials = _credentials(credentials)
        self.transport = transport
        self.clock = clock
        self.token = None
        self.token_until = 0

    def clear(self):
        # Removes reachable references; Python cannot promise physical RAM wiping.
        self.credentials.clear()
        self.token = None
        self.token_until = 0

    def _token(self):
        if self.token and self.clock() < self.token_until:
            return self.token
        payload = urlencode({"grant_type": "client_credentials", "client_id": self.credentials["clientId"],
                             "client_secret": self.credentials["clientSecret"]}).encode("ascii")
        value = self.transport(TOKEN_HOST, TOKEN_PATH, method="POST", body=payload,
                               headers={"Content-Type": "application/x-www-form-urlencoded"})
        token = value.get("access_token") if isinstance(value, dict) else None
        expires = value.get("expires_in", 300) if isinstance(value, dict) else None
        if (not isinstance(token, str) or not 1 <= len(token) <= 16384 or
                any(not 33 <= ord(c) <= 126 for c in token) or type(expires) not in (int, float) or
                not math.isfinite(expires) or not 1 <= expires <= 86400):
            raise _bad_schema()
        self.token, self.token_until = token, self.clock() + max(0, expires - 20)
        return token

    def _get(self, path):
        token = self._token()
        try:
            return self.transport(API_HOST, API_PATH + path, headers={
                "Authorization": "Bearer " + token, "x-Gateway-APIKey": self.credentials["apiKey"]})
        except WienerNetzeError as error:
            if error.code == "credentials-rejected":
                # The next permitted attempt refreshes. Do not retry a rejected
                # request in a loop or keep a mobile browser waiting indefinitely.
                self.token = None
            raise

    def meters(self):
        payload = self._get("zaehlpunkte?resultType=ALL")
        if isinstance(payload, list):
            points = payload
        elif isinstance(payload, dict):
            if "$rootArray" in payload:
                # The Swagger export represents lists with this one wrapper.
                # Never guess among competing wrappers or ignore extra fields.
                if set(payload) != {"$rootArray"} or not isinstance(payload["$rootArray"], list):
                    raise _bad_schema()
                points = payload["$rootArray"]
            else:
                points = [payload]
        else:
            raise _bad_schema()
        if len(points) > MAX_METERS:
            raise _bad_schema()
        identifiers = []
        for point in points:
            if not isinstance(point, dict) or "$rootArray" in point:
                raise _bad_schema()
            values = [point[name] for name in ("zaehlpunktnummer", "zaehlpunkt") if name in point]
            # Validate both names before selecting an ID; conflicting or invalid
            # aliases must not conceal a different household's identifier.
            if (not values or any(not isinstance(value, str) or not METER_ID.fullmatch(value) for value in values)
                    or any(value != values[0] for value in values[1:]) or values[0] in identifiers):
                raise _bad_schema()
            identifier = values[0]
            identifiers.append(identifier)
        return [{"id": identifier, "label": f"Zählpunkt …{identifier[-6:]}"} for identifier in identifiers]

    def yesterday(self, meter_id, now_seconds):
        if not isinstance(meter_id, str) or not METER_ID.fullmatch(meter_id):
            raise WienerNetzeError("invalid-request")
        day, start, end = previous_day(now_seconds)
        # The API requires distinct dates. Include the preceding date because
        # the public protocol source does not establish whether date boundaries
        # are UTC or Vienna. Vienna midnight starts on the preceding UTC date.
        # Only yesterday's Vienna instants survive normalization/storage.
        query = urlencode({"wertetyp": "QUARTER_HOUR", "datumVon": (day - timedelta(days=1)).isoformat(),
                           "datumBis": (day + timedelta(days=1)).isoformat()})
        payload = self._get(f"zaehlpunkte/{meter_id}/messwerte?{query}")
        return normalize_day(payload, meter_id, day.isoformat(), start, end)


def _stamp(value):
    if not isinstance(value, str) or len(value) > 40:
        raise _bad_schema()
    try:
        moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if moment.utcoffset() is None:
            raise ValueError
        stamp = moment.timestamp() * 1000
        if not math.isfinite(stamp) or stamp != int(stamp):
            raise ValueError
        return int(stamp)
    except (ValueError, OverflowError):
        raise _bad_schema() from None


def normalize_day(payload, meter_id, day, start, end):
    if isinstance(payload, list):
        if not payload:
            payload = {"zaehlpunkt": meter_id, "zaehlwerke": []}
        elif len(payload) == 1:
            payload = payload[0]
        else:
            raise _bad_schema()
    if not isinstance(payload, dict) or payload.get("zaehlpunkt") != meter_id:
        raise _bad_schema()
    registers = payload.get("zaehlwerke")
    if not isinstance(registers, list) or len(registers) > 20:
        raise _bad_schema()
    candidates = [r for r in registers if isinstance(r, dict) and r.get("obisCode") in ("1-1:1.9.0", "1-0:1.9.0")]
    if len(candidates) > 1:
        raise _bad_schema()  # Never double-count multiple import registers.
    rows = {}
    if candidates:
        register = candidates[0]
        unit = register.get("einheit")
        if not isinstance(unit, str) or unit.upper() not in ("WH", "KWH"):
            raise _bad_schema()
        scale = 0.001 if unit.upper() == "WH" else 1
        measurements = register.get("messwerte")
        if not isinstance(measurements, list) or len(measurements) > 300:
            raise _bad_schema()
        for reading in measurements:
            if not isinstance(reading, dict):
                raise _bad_schema()
            begin, finish = _stamp(reading.get("zeitVon")), _stamp(reading.get("zeitBis"))
            if begin < start or begin >= end:
                continue
            amount = reading.get("messwert")
            if amount is None:  # An explicitly missing reading is a gap, never zero.
                continue
            if (finish - begin != QUARTER_MS or (begin - start) % QUARTER_MS or finish > end or
                    type(amount) not in (int, float) or not math.isfinite(amount) or not 0 <= amount * scale <= 100000):
                raise _bad_schema()
            row = {"start": begin, "end": finish, "kwh": amount * scale,
                   "quality": "measured" if reading.get("qualitaet") == "VAL" else "unknown"}
            if begin in rows and rows[begin] != row:
                raise _bad_schema()
            rows[begin] = row
    expected = (end - start) // QUARTER_MS
    result = sorted(rows.values(), key=lambda row: row["start"])
    return {"date": day, "timeZone": "Europe/Vienna", "start": start, "end": end, "expectedIntervals": expected,
            "intervals": result, "receivedIntervals": len(result), "missingIntervals": expected - len(result),
            "complete": len(result) == expected}


class WienerNetzeService:
    """One private browser household. No disk, telemetry or arbitrary URLs."""

    def __init__(self, *, client_factory=WienerNetzeClient, clock=time.time):
        self.client_factory = client_factory
        self.clock = clock
        self.client = None
        self.session_digest = None
        self.session_until = 0
        self.points = []
        self.selected = None
        self.day = None
        self.last_sync = None
        self.next_sync = None
        self.connect_after = 0

    def clear(self):
        if self.client:
            self.client.clear()
        self.client = None
        self.session_digest = None
        self.session_until = 0
        self.points = []
        self.selected = None
        self.day = None
        self.last_sync = None
        self.next_sync = None

    def prune(self):
        now = self.clock()
        if self.session_digest and now >= self.session_until:
            self.clear()
        if self.day and (not self.last_sync or now * 1000 - self.last_sync >= RETENTION_DAYS * 86400000):
            self.day = None

    def status(self):
        self.prune()
        return {"available": True, "connected": self.client is not None}

    def snapshot(self):
        return {"connected": self.client is not None, "meters": self.points,
                "selectedMeterId": self.selected, "day": self.day, "lastSyncAt": self.last_sync,
                "nextSyncAt": self.next_sync, "sessionExpiresAt": int(self.session_until * 1000) if self.session_digest else None,
                "retentionDays": RETENTION_DAYS, "storage": "memory"}

    def authorize(self, token):
        self.prune()
        digest = hashlib.sha256(token.encode("ascii")).digest() if token else b""
        if not self.session_digest or not hmac.compare_digest(self.session_digest, digest):
            raise WienerNetzeError("session-required", 401)

    def action(self, name, data, token=""):
        self.prune()
        if name == "connect":
            credentials = _credentials(data)
            if self.client is not None:
                raise WienerNetzeError("already-connected", 409)
            if self.clock() < self.connect_after:
                raise WienerNetzeError("try-later", 429)
            self.connect_after = self.clock() + 60
            client = self.client_factory(credentials)
            try:
                points = client.meters()
            except Exception:
                client.clear()
                raise
            self.client = client
            self.points = points
            self.selected = points[0]["id"] if len(points) == 1 else None
            session = secrets.token_urlsafe(32)
            self.session_digest = hashlib.sha256(session.encode("ascii")).digest()
            self.session_until = self.clock() + SESSION_SECONDS
            return self.snapshot(), session
        self.authorize(token)
        if name == "select":
            if not isinstance(data, dict) or set(data) != {"meterId"} or data["meterId"] not in [p["id"] for p in self.points]:
                raise WienerNetzeError("invalid-request")
            if data["meterId"] != self.selected:
                self.selected, self.day, self.last_sync = data["meterId"], None, None
            return self.snapshot(), None
        if data != {}:
            raise WienerNetzeError("invalid-request")
        if name == "disconnect":
            self.clear()
            return self.snapshot(), ""
        if name == "session":
            return self.snapshot(), None
        if name != "sync":
            raise WienerNetzeError("invalid-request")
        if not self.selected:
            raise WienerNetzeError("select-meter", 409)
        now = self.clock()
        if self.next_sync and now * 1000 < self.next_sync:
            raise WienerNetzeError("try-later", 429)
        # Set before the request so failures do not cause repeated provider calls.
        self.next_sync = int((now + SYNC_SECONDS) * 1000)
        self.day = self.client.yesterday(self.selected, now)
        self.last_sync = int(self.clock() * 1000)
        return self.snapshot(), None
