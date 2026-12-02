"""Passively read an explicitly selected meter profile on one OS serial port."""

import hashlib
import os
import re
import stat
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from meter_profiles import ProfileError, decode_frame


class ReaderError(ValueError):
    """A connection or measurement problem suitable for the local setup UI."""


_CLOCK = re.compile(r"0-0:1\.0\.0\(([0-9]{12})([SW])\)")
_ENERGY = re.compile(r"1-0:1\.8\.([0-9]{1,2})\(([0-9]{1,15}(?:\.[0-9]{1,6})?)\*(kWh|Wh)\)")
_METER_ID = re.compile(r"0-0:96\.1\.1\(([a-zA-Z0-9_-]{1,100})\)")
_LIMIT = 48 * 1024
_TIMEOUT = 8.0
_BAUD_RATES = {
    "dsmr": 115200,
    "wien-siemens": 9600,
    "wien-iskra": 9600,
    "wien-landis": 9600,
    "kaernten-iskra": 115200,
}
SUPPORTED_PROFILES = tuple(_BAUD_RATES)
_FRAME = re.compile(rb"(?m)^/[^\r\n]*\r?\n(?:(?!^/)[\s\S])*?^!(?:[0-9A-Fa-f]{4})?\r?\n")


def validate_port(port):
    if isinstance(port, str):
        if os.name == "nt" and re.fullmatch(r"COM[1-9][0-9]{0,2}", port, re.ASCII | re.I):
            if int(port[3:]) <= 256:
                return port.upper()
        if os.name == "posix" and re.fullmatch(r"/dev/(?:tty(?:USB|ACM|S)[0-9]{1,3}|cu\.[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,70})", port):
            return port
    example = "COM3" if os.name == "nt" else "/dev/ttyUSB0 oder /dev/cu.usbserial-01"
    raise ReaderError("Wähle einen vorhandenen seriellen Anschluss dieses Rechners, etwa " + example + ".")


@contextmanager
def _windows_input(port, baud):
    import ctypes
    from ctypes import wintypes

    class Config(ctypes.Structure):
        _fields_ = [
            ("length", wintypes.DWORD), ("baud", wintypes.DWORD), ("flags", wintypes.DWORD),
            ("reserved", wintypes.WORD), ("xon_limit", wintypes.WORD), ("xoff_limit", wintypes.WORD),
            ("bits", wintypes.BYTE), ("parity", wintypes.BYTE), ("stop", wintypes.BYTE),
            ("xon", ctypes.c_char), ("xoff", ctypes.c_char), ("error", ctypes.c_char),
            ("eof", ctypes.c_char), ("event", ctypes.c_char), ("reserved1", wintypes.WORD),
        ]

    system = ctypes.WinDLL("kernel32", use_last_error=True)
    system.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                                   wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    system.CreateFileW.restype = wintypes.HANDLE
    # Serial ports must be opened exclusively; request GENERIC_READ only.
    raw = system.CreateFileW("\\\\.\\" + port, 0x80000000, 0, None, 3, 0, None)
    if raw == ctypes.c_void_p(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())
    handle = wintypes.HANDLE(raw)

    def checked(ok):
        if not ok:
            raise ctypes.WinError(ctypes.get_last_error())

    try:
        config = Config()
        config.length = ctypes.sizeof(config)
        checked(system.GetCommState(handle, ctypes.byref(config)))
        config.baud, config.bits, config.parity, config.stop = baud, 8, 0, 0
        config.flags = 1  # Binary input; software flow control and RTS/DTR disabled.
        checked(system.SetCommState(handle, ctypes.byref(config)))
        # A quarter-second total read deadline even if the device disconnects.
        timeouts = (wintypes.DWORD * 5)(20, 0, 250, 0, 0)
        checked(system.SetCommTimeouts(handle, ctypes.byref(timeouts)))
        checked(system.PurgeComm(handle, 0x0008))  # PURGE_RXCLEAR, stale input only
        chunk = ctypes.create_string_buffer(4096)

        def receive():
            used = wintypes.DWORD()
            checked(system.ReadFile(handle, chunk, len(chunk), ctypes.byref(used), None))
            return chunk.raw[:used.value]
        yield receive
    finally:
        system.CloseHandle(handle)


@contextmanager
def _posix_input(port, baud):
    import select
    import termios

    flags = os.O_RDONLY | os.O_NONBLOCK | os.O_NOCTTY | os.O_NOFOLLOW
    fd = os.open(port, flags)
    try:
        if not stat.S_ISCHR(os.fstat(fd).st_mode) or not os.isatty(fd):
            raise ReaderError("Der ausgewählte Anschluss ist keine serielle Schnittstelle.")
        original = termios.tcgetattr(fd)
        config = termios.tcgetattr(fd)
        speed = {9600: termios.B9600, 115200: termios.B115200}[baud]
        control = termios.CS8 | termios.CLOCAL | termios.CREAD
        config[:6] = [0, 0, control, 0, speed, speed]
        config[6][termios.VMIN] = 0
        config[6][termios.VTIME] = 0
        termios.tcsetattr(fd, termios.TCSANOW, config)
        try:
            termios.tcflush(fd, termios.TCIFLUSH)

            def receive():
                if not select.select([fd], [], [], 0.25)[0]:
                    return b""
                part = os.read(fd, 4096)
                if not part:
                    raise ReaderError("Der serielle Datenstrom wurde unterbrochen.")
                return part
            yield receive
        finally:
            termios.tcsetattr(fd, termios.TCSANOW, original)
    finally:
        os.close(fd)


def _hdlc_frame(buffer):
    # Encrypted data may contain 0x7e. The 11-bit HDLC format length counts
    # every byte between both flags. Starting mid-stream is normal.
    start = buffer.find(b"~")
    while 0 <= start < len(buffer) - 2:
        header = int.from_bytes(buffer[start + 1:start + 3], "big")
        length = header & 0x07ff
        end = start + length + 1
        if header >> 12 == 0xA and length >= 7 and end < len(buffer) and buffer[end] == 0x7e:
            return bytes(buffer[start:end + 1])
        start = buffer.find(b"~", start + 1)


def _receive_frame(receive, profile="dsmr"):
    deadline = time.monotonic() + _TIMEOUT
    buffer = bytearray()
    while time.monotonic() < deadline:
        part = receive()
        if not part:
            continue
        buffer.extend(part)
        if len(buffer) > _LIMIT:
            raise ReaderError("Der Anschluss liefert kein unterstütztes Telegramm für dieses Zählerprofil.")
        if profile == "dsmr":
            match = _FRAME.search(buffer)
            if match:
                return bytes(match[0])
        else:
            frame = _hdlc_frame(buffer)
            if frame:
                return frame
    raise ReaderError("Es kommt kein vollständiges Telegramm an. Prüfe Anschluss, Zählerprofil und Freischaltung.")


@contextmanager
def _input(port, profile):
    channel = _windows_input if os.name == "nt" else _posix_input
    try:
        with channel(port, _BAUD_RATES[profile]) as receive:
            yield receive
    except OSError as error:
        raise ReaderError("Der serielle Anschluss ist nicht verfügbar. Prüfe Anschlussname, Berechtigung und Belegung.") from error


def _clock(stamp, season):
    offset = timezone(timedelta(hours=2 if season == "S" else 1))
    try:
        local = datetime.strptime("20" + stamp, "%Y%m%d%H%M%S")
    except ValueError as error:
        raise ReaderError("Die Uhrzeit im Zählertelegramm ist ungültig.") from error
    return int(local.replace(tzinfo=offset).timestamp()) * 1000


def _telegram(raw):
    try:
        lines = raw.decode("ascii").strip().splitlines()
    except UnicodeError as error:
        raise ReaderError("Dieser Zähler liefert kein lesbares DSMR-Texttelegramm.") from error
    if not lines or not lines[0].startswith("/") or not re.fullmatch(r"!(?:[0-9A-Fa-f]{4})?", lines[-1]):
        raise ReaderError("Es wird ein vollständiges, unverschlüsseltes DSMR-Texttelegramm benötigt.")

    checksum = lines[-1][1:]
    if checksum:
        crc = 0
        # DSMR CRC-16/ARC covers '/' through '!', including original CR/LF.
        for value in raw[:raw.rindex(b"!") + 1]:
            crc ^= value
            for _ in range(8):
                crc = (crc >> 1) ^ (0xA001 if crc & 1 else 0)
        if crc != int(checksum, 16):
            raise ReaderError("Das empfangene Telegramm hat eine ungültige Prüfsumme.")

    moment = None
    registers = {}
    # Read the meter's clock instead of assigning the OS receipt time.
    meter_id = lines[0]
    for line in lines[1:-1]:
        if line.startswith("0-0:1.0.0("):
            clock = _CLOCK.fullmatch(line)
            if moment is not None or not clock:
                raise ReaderError("Das Telegramm benötigt genau eine Zähleruhrzeit mit Sommer- oder Winterzeit.")
            moment = _clock(*clock.groups())
        elif line.startswith("1-0:1.8."):
            field = _ENERGY.fullmatch(line)
            if not field or field[1] in registers:
                raise ReaderError("Das Bezugsregister ist doppelt vorhanden oder hat eine unbekannte Einheit.")
            amount = Decimal(field[2])
            registers[field[1]] = amount if field[3] == "kWh" else amount / 1000
        elif identity := _METER_ID.fullmatch(line):
            meter_id += "|" + identity[1]

    if moment is None:
        raise ReaderError("Das Gerät liefert keine Zähleruhrzeit für die laufende Erfassung.")
    if "0" in registers:
        total = registers["0"]
    elif set(registers) == {"1", "2"}:
        total = registers["1"] + registers["2"]
    else:
        raise ReaderError("Das Telegramm enthält keinen vollständigen Bezugszählerstand.")
    return moment, float(total), meter_id


def make_reader(port, expected_meter_id=None, *, profile="dsmr", key_hex=None):
    """Create a synchronous read() -> (meter UTC milliseconds, cumulative kWh).

    read.meter_id is populated after a successful read. Pass the previous
    value on restart to keep data from different devices apart.
    The fingerprint uses the DLMS system title or DSMR meter identity.
    """
    port = validate_port(port)
    if not isinstance(profile, str) or profile not in _BAUD_RATES:
        raise ReaderError("Wähle ein verfügbares Zählerprofil.")
    if profile != "dsmr" and (not isinstance(key_hex, str) or not re.fullmatch(r"[a-fA-F0-9]{32}", key_hex)):
        raise ReaderError("Der Freischaltschlüssel muss aus 32 Hexadezimalzeichen bestehen.")
    if profile == "dsmr" and key_hex not in (None, ""):
        raise ReaderError("Für dieses unverschlüsselte Textprofil ist kein Schlüssel vorgesehen.")
    if expected_meter_id is not None and (not isinstance(expected_meter_id, str)
                                          or not re.fullmatch(r"[a-fA-F0-9]{64}", expected_meter_id)):
        raise ReaderError("Die gespeicherte Kennung des Stromzählers ist ungültig.")

    def read():
        read.watts = None
        watts = None
        try:
            with _input(port, profile) as receive:
                raw = _receive_frame(receive, profile)
            if profile == "dsmr":
                stamp, total, meter = _telegram(raw)
            else:
                stamp, total, meter, watts = decode_frame(profile, raw, key_hex, with_power=True)
        except ProfileError as error:
            raise ReaderError(str(error)) from None
        fingerprint = hashlib.sha256(meter.encode("ascii")).hexdigest()
        if read.meter_id is not None and fingerprint != read.meter_id:
            raise ReaderError("Der angeschlossene Stromzähler hat sich geändert. Prüfe den Zählpunkt.")
        age_ms = time.time() * 1000 - stamp
        if age_ms < -15_000 or age_ms > 60_000:
            raise ReaderError("Der Zähler liefert gerade keine aktuelle Uhrzeit. Prüfe Anschluss und Uhr des Rechners.")
        read.meter_id = fingerprint
        read.watts = watts
        return stamp, total

    read.meter_id = expected_meter_id.lower() if expected_meter_id else None
    read.watts = None
    return read
