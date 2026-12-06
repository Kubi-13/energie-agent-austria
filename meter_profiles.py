"""Passive DLMS/COSEM Suite 0 encryption-only push profiles for Vienna and KNG.

The user supplies their own interface key. Suite 0 security control 0x20
provides confidentiality; HDLC CRCs detect transmission errors. A frame with
an authentication tag requires a different, authenticated decoder. These
archived parsers are for offline fixtures only, not trusted household intake.
reader.make_reader refuses live use until a reviewed authenticated source exists.
"""

import ctypes
import re
import socket
import sys
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


_MAKERS = {"wien-siemens": b"SMS", "wien-iskra": b"ISK",
           "wien-landis": b"LGZ", "kaernten-iskra": b"ISK"}
_BAD_FRAME = "Das empfangene HDLC-Telegramm ist unvollständig oder ungültig."
_BAD_DATA = "Die Messdaten passen nicht zum Zählerprofil. Prüfe Profil und Freischaltschlüssel."


class ProfileError(ValueError):
    """Local setup or data error, safe to display without disclosing secrets."""


class _Fields:
    def __init__(self, data):
        self.data = data
        self.pos = 0

    def take(self, length):
        end = self.pos + length
        if end > len(self.data):
            raise ProfileError(_BAD_DATA)
        value = self.data[self.pos:end]
        self.pos = end
        return value

    def expect(self, value):
        if self.take(len(value)) != value:
            raise ProfileError(_BAD_DATA)

    def length(self):
        first = self.take(1)[0]
        if first < 128:
            return first
        count = first & 127
        if count not in (1, 2):
            raise ProfileError(_BAD_DATA)
        value = int.from_bytes(self.take(count), "big")
        if value < (128 if count == 1 else 256):
            raise ProfileError(_BAD_DATA)
        return value

    def octets(self, size=None):
        self.expect(b"\x09")
        value = self.take(self.length())
        if size is not None and len(value) != size:
            raise ProfileError(_BAD_DATA)
        return value

    def finish(self):
        if self.pos != len(self.data):
            raise ProfileError(_BAD_DATA)


def _crc(data):
    """HDLC CRC-16/IBM-SDLC, least significant octet transmitted first."""
    reg = 0xffff
    for octet in data:
        reg ^= octet
        for _ in range(8):
            reg = (reg >> 1) ^ (0x8408 if reg & 1 else 0)
    return (reg ^ 0xffff).to_bytes(2, "little")


def _envelope(frame):
    if not isinstance(frame, bytes) or not 27 <= len(frame) <= 2049:
        raise ProfileError(_BAD_FRAME)
    if frame[0] != 0x7e or frame[-1] != 0x7e:
        raise ProfileError(_BAD_FRAME)
    raw = frame[1:-1]
    if raw[0] & 0xf8 != 0xa0 or int.from_bytes(raw[:2], "big") & 0x7ff != len(raw):
        raise ProfileError(_BAD_FRAME)
    if _crc(raw[:-2]) != raw[-2:]:
        raise ProfileError("Das Zählertelegramm hat eine ungültige HDLC-Prüfsumme.")
    fields = _Fields(raw[:-2])
    fields.take(2)
    for _ in range(2):
        for size in range(1, 5):
            if fields.take(1)[0] & 1:
                if size == 3:
                    raise ProfileError(_BAD_FRAME)
                break
        else:
            raise ProfileError(_BAD_FRAME)
    if fields.take(1)[0] not in (0x03, 0x13):
        raise ProfileError(_BAD_FRAME)
    fields.expect(_crc(raw[:fields.pos]))
    if fields.take(3) not in (b"\xe6\xe7\x00", b"\xe6\xe6\x00"):
        raise ProfileError(_BAD_FRAME)
    fields.expect(b"\xdb\x08")
    title = fields.take(8)
    secured = _Fields(fields.take(fields.length()))
    fields.finish()
    if secured.take(1) != b"\x20":
        raise ProfileError("Der Sicherheitsmodus dieses Telegramms wird vom gewählten Profil nicht unterstützt.")
    counter = secured.take(4)
    ciphertext = secured.data[secured.pos:]
    if not ciphertext:
        raise ProfileError(_BAD_FRAME)
    return title, counter, ciphertext


_CRYPTO_ERROR = "Die AES-Funktion des Betriebssystems ist nicht verfügbar."


def _checked(status):
    if status != 0:
        raise ProfileError(_CRYPTO_ERROR)


def _windows_payload(key, nonce, data):
    # CNG exposes AES-GCM. For security control 0x20, GCM's payload
    # transformation is symmetric. CNG computes a fresh, unused local tag.
    # Authenticated wire modes have already been rejected by _envelope.
    lib = ctypes.WinDLL("bcrypt.dll", winmode=0x800)  # LOAD_LIBRARY_SEARCH_SYSTEM32
    ptr, uint = ctypes.c_void_p, ctypes.c_uint32
    ptr_out = ctypes.POINTER(ptr)

    class AuthInfo(ctypes.Structure):
        _fields_ = [("size", uint), ("version", uint), ("nonce", ptr), ("nonceLen", uint),
                    ("aad", ptr), ("aadLen", uint), ("tag", ptr), ("tagLen", uint),
                    ("chain", ptr), ("chainLen", uint), ("processedAAD", uint),
                    ("processedData", ctypes.c_uint64), ("flags", uint)]

    lib.BCryptOpenAlgorithmProvider.argtypes = [ptr_out, ctypes.c_wchar_p, ctypes.c_wchar_p, uint]
    lib.BCryptSetProperty.argtypes = [ptr, ctypes.c_wchar_p, ptr, uint, uint]
    lib.BCryptGenerateSymmetricKey.argtypes = [ptr, ptr_out, ptr, uint, ptr, uint, uint]
    lib.BCryptEncrypt.argtypes = [ptr, ptr, uint, ptr, ptr, uint, ptr, uint, ctypes.POINTER(uint), uint]
    lib.BCryptDestroyKey.argtypes = [ptr]
    lib.BCryptCloseAlgorithmProvider.argtypes = [ptr, uint]
    provider, keyhandle = ptr(), ptr()
    _checked(lib.BCryptOpenAlgorithmProvider(ctypes.byref(provider), "AES", None, 0))
    try:
        mode = ctypes.create_unicode_buffer("ChainingModeGCM")
        _checked(lib.BCryptSetProperty(provider, "ChainingMode", mode, ctypes.sizeof(mode), 0))
        _checked(lib.BCryptGenerateSymmetricKey(provider, ctypes.byref(keyhandle), None, 0, key, len(key), 0))
        iv = ctypes.create_string_buffer(nonce)
        tag = ctypes.create_string_buffer(16)
        info = AuthInfo(size=ctypes.sizeof(AuthInfo), version=1, nonce=ctypes.addressof(iv),
                        nonceLen=len(nonce), tag=ctypes.addressof(tag), tagLen=16)
        out = ctypes.create_string_buffer(len(data))
        written = uint()
        _checked(lib.BCryptEncrypt(keyhandle, data, len(data), ctypes.byref(info), None, 0,
                                   out, len(out), ctypes.byref(written), 0))
        if written.value != len(data):
            raise ProfileError(_CRYPTO_ERROR)
        return out.raw
    finally:
        if keyhandle.value:
            lib.BCryptDestroyKey(keyhandle)
        lib.BCryptCloseAlgorithmProvider(provider, 0)


def _mac_payload(key, iv, data):
    lib = ctypes.CDLL("/usr/lib/system/libcommonCrypto.dylib")
    ptr, size, uint = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint32
    lib.CCCryptorCreateWithMode.argtypes = [uint, uint, uint, uint, ptr, ptr, size,
                                             ptr, size, ctypes.c_int, uint, ctypes.POINTER(ptr)]
    lib.CCCryptorUpdate.argtypes = [ptr, ptr, size, ptr, size, ctypes.POINTER(size)]
    lib.CCCryptorRelease.argtypes = [ptr]
    handle = ptr()
    # kCCDecrypt, kCCModeCTR, kCCAlgorithmAES, ccNoPadding, kCCModeOptionCTR_BE
    _checked(lib.CCCryptorCreateWithMode(1, 4, 0, 0, iv, key, len(key), None, 0, 0, 2, ctypes.byref(handle)))
    try:
        out = ctypes.create_string_buffer(len(data))
        written = size()
        _checked(lib.CCCryptorUpdate(handle, data, len(data), out, len(out), ctypes.byref(written)))
        if written.value != len(data):
            raise ProfileError(_CRYPTO_ERROR)
        return out.raw
    finally:
        lib.CCCryptorRelease(handle)


def _linux_payload(key, iv, data):
    with socket.socket(socket.AF_ALG, socket.SOCK_SEQPACKET, 0) as transform:
        transform.bind(("skcipher", "ctr(aes)"))
        transform.setsockopt(socket.SOL_ALG, socket.ALG_SET_KEY, key)
        connection, _ = transform.accept()
        with connection:
            if connection.sendmsg_afalg([data], op=socket.ALG_OP_DECRYPT, iv=iv) != len(data):
                raise ProfileError(_CRYPTO_ERROR)
            result = connection.recv(len(data))
            if len(result) != len(data):
                raise ProfileError(_CRYPTO_ERROR)
            return result


def decrypt_suite0_encryption_only(key, nonce, ciphertext):
    """Decrypt a Suite 0 encryption-only payload using the host crypto provider.

    The caller must enforce security control 0x20 before invoking this function.
    """
    if not (isinstance(key, bytes) and len(key) == 16 and
            isinstance(nonce, bytes) and len(nonce) == 12 and
            isinstance(ciphertext, bytes) and 0 < len(ciphertext) <= 65535):
        raise ProfileError(_BAD_DATA)
    # NIST SP 800-38D: for a 96-bit nonce the first payload counter is 2.
    iv = nonce + b"\x00\x00\x00\x02"
    try:
        if sys.platform == "win32":
            return _windows_payload(key, nonce, ciphertext)
        if sys.platform == "darwin":
            return _mac_payload(key, iv, ciphertext)
        if sys.platform.startswith("linux"):
            return _linux_payload(key, iv, ciphertext)
    except (OSError, AttributeError) as error:
        raise ProfileError(_CRYPTO_ERROR) from error
    raise ProfileError(_CRYPTO_ERROR)


def _vienna_offset_matches(local):
    utc = local.astimezone(timezone.utc)
    try:
        # Consult installed IANA rules when available.
        return utc.astimezone(ZoneInfo("Europe/Vienna")).utcoffset() == local.utcoffset()
    except ZoneInfoNotFoundError:
        # Stock Windows Python has no IANA database. EU summer time starts and
        # ends at 01:00 UTC on the last Sundays of March and October.
        def transition(month):
            last_day = datetime(utc.year, month, 31, 1, tzinfo=timezone.utc)
            return last_day - timedelta(days=(last_day.weekday() + 1) % 7)
        expected = 2 if transition(3) <= utc < transition(10) else 1
        return local.utcoffset() == timedelta(hours=expected)


def _clock(stamp, use_vienna_dst=False):
    year = int.from_bytes(stamp[:2], "big")
    month, day, weekday, hour, minute, second, hundredths = stamp[2:9]
    deviation = int.from_bytes(stamp[9:11], "big", signed=True)
    status = stamp[11]
    # Actual E450s in Vienna can publish 0x8000 (unspecified deviation) and
    # a valid DST bit in the COSEM clock register. Resolve that combination
    # in the operator's time zone, independent of the station's system zone.
    resolve_zone = use_vienna_dst and deviation == -32768
    if resolve_zone:
        deviation = -120 if status == 0x80 else -60
    if not 2000 <= year <= 2099 or status not in (0, 0x80) or deviation not in (-120, -60, 0):
        raise ProfileError("Die Zähleruhrzeit enthält keinen verlässlichen UTC-Bezug.")
    if hundredths == 255:
        hundredths = 0  # optional subsecond precision
    if hundredths > 99:
        raise ProfileError(_BAD_DATA)
    try:
        offset = timezone(timedelta(minutes=-deviation))
        local = datetime(year, month, day, hour, minute, second, hundredths * 10_000, tzinfo=offset)
    except ValueError as error:
        raise ProfileError(_BAD_DATA) from error
    if weekday not in (255, local.isoweekday()):
        raise ProfileError(_BAD_DATA)
    if resolve_zone and not _vienna_offset_matches(local):
        raise ProfileError("Die Uhrzeit und die Sommerzeitangabe des Zählers widersprechen sich.")
    return int(local.timestamp()) * 1000 + hundredths * 10


def _measurement(profile, data, *, with_power=False):
    fields = _Fields(data)
    fields.expect(b"\x0f")  # data-notification APDU
    fields.take(4)  # long-invoke-id-and-priority
    size = fields.length()
    if size not in (0, 12):
        raise ProfileError(_BAD_DATA)
    pushed = fields.take(size)
    if profile == "kaernten-iskra":
        fields.expect(b"\x02\x0c")
        fields.octets(6)  # push object logical name
        if not fields.octets() or not pushed:
            raise ProfileError(_BAD_DATA)
        clock, date = fields.octets(4), fields.octets(5)
        # KNG publishes wall-clock time and calendar date as separate fields,
        # so the push timestamp supplies the UTC deviation and clock status.
        if date[:4] != pushed[:4] or clock[:3] != pushed[5:8]:
            raise ProfileError(_BAD_DATA)
        stamp = pushed
        registers = 6
    else:
        if profile == "wien-siemens" and fields.data[fields.pos:fields.pos + 2] == b"\x02\x0a":
            fields.expect(b"\x02\x0a")
            fields.octets(16)  # Device ID 2
        else:
            fields.expect(b"\x02\x09")
        stamp = fields.octets(12)  # COSEM clock in the capture object list
        registers = 8
    moment = _clock(stamp, use_vienna_dst=profile == "wien-landis")
    energy = None
    watts = None
    for pos in range(registers):
        fields.expect(b"\x06")  # double-long-unsigned
        value = int.from_bytes(fields.take(4), "big")
        if pos == 0:
            energy = value / 1000  # import register 1-0:1.8.0 is in Wh
        elif pos == 4 and profile == "wien-iskra":
            watts = value  # Wiener AM550 capture list: 1-0:1.7.0 in W.
    if profile == "kaernten-iskra":
        fields.octets()  # customer information text
        fields.octets()  # customer information code
    fields.finish()
    return (moment, energy, watts) if with_power else (moment, energy)


def decode_frame(profile, frame, key_hex, *, with_power=False):
    """Return epoch ms, cumulative import in kWh, meter ID and optionally import W."""
    if profile not in _MAKERS:
        raise ProfileError("Das ausgewählte Zählerprofil ist unbekannt.")
    if not isinstance(key_hex, str) or not re.fullmatch(r"[a-fA-F0-9]{32}", key_hex):
        raise ProfileError("Der Freischaltschlüssel muss aus 32 Hexadezimalzeichen bestehen.")
    title, counter, encrypted = _envelope(frame)
    # Some meters use opaque, utility-assigned system titles. A recognizable
    # manufacturer ID must agree with the locally selected profile.
    if title[:3] in _MAKERS.values() and title[:3] != _MAKERS[profile]:
        raise ProfileError(_BAD_DATA)
    data = decrypt_suite0_encryption_only(bytes.fromhex(key_hex), title + counter, encrypted)
    moment, energy, watts = _measurement(profile, data, with_power=True)
    sample = (moment, energy, title.hex())
    return (*sample, watts) if with_power else sample
