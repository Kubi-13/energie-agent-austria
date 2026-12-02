"""Two virtual local devices and a replaceable, explicitly simulated transport.

No meter hardware, filesystem, network connection or production keys are used.
The model demonstrates delivery and acknowledgements, NOT radio encryption.
Only the controller's explicit advance action moves the simulated clock.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import hashlib
import hmac
import math
import secrets
import time

from qr_svg import qr_svg

QUARTER_MS = 900_000
DAY_MS = 86_400_000
RETENTION_DAYS = (30, 90, 365)


class BridgeError(ValueError):
    def __init__(self, status, code):
        super().__init__(code)
        self.status = status
        self.code = code


def _token(value):
    return isinstance(value, str) and len(value) == 32 and all(c in "0123456789abcdef" for c in value)


def _digest(value):
    return hashlib.sha256(value.encode("ascii")).hexdigest()


@dataclass(frozen=True)
class BridgeMessage:
    """Versioned immutable wire-shaped record; not a cryptographic identity."""
    source: str
    target: str
    message_id: str
    kind: str
    payload: tuple
    version: int = 1


@dataclass(frozen=True)
class Acknowledgement:
    source: str
    target: str
    message_id: str


@dataclass
class DeviceStore:
    """Independent virtual persistence; power loss preserves this model's RAM."""
    id: str
    name: str
    powered: bool = True
    retention_days: int = 90
    rows: dict = field(default_factory=dict)
    erased: bool = False

    def prune(self, now):
        cutoff = now - self.retention_days * DAY_MS
        self.rows = {sequence: row for sequence, row in self.rows.items() if row["time"] >= cutoff}

    def accept(self, row):
        """Idempotent handover; a sequence cannot silently replace old data."""
        if (not isinstance(row, dict) or set(row) != {"sequence", "time", "kwh"} or
                type(row["sequence"]) is not int or not 1 <= row["sequence"] <= 2**53 - 1 or
                type(row["time"]) is not int or row["time"] < 0 or row["time"] % QUARTER_MS or
                type(row["kwh"]) not in (int, float) or not math.isfinite(row["kwh"]) or not 0 <= row["kwh"] <= 100):
            raise BridgeError(400, "invalid-interval")
        if self.erased:
            raise BridgeError(409, "device-erased")
        existing = self.rows.get(row["sequence"])
        if existing is not None and existing != row:
            raise BridgeError(409, "conflicting-interval")
        self.rows[row["sequence"]] = dict(row)

    def erase(self):
        self.rows.clear()
        self.erased = True

    def receive(self, message, now):
        if (not isinstance(message, BridgeMessage) or type(message.version) is not int or message.version != 1 or message.target != self.id or
                not isinstance(message.source, str) or not 1 <= len(message.source) <= 100 or
                not isinstance(message.message_id, str) or not 1 <= len(message.message_id) <= 100 or
                type(message.payload) is not tuple):
            raise BridgeError(400, "invalid-envelope")
        if message.kind == "interval" and len(message.payload) == 3:
            self.accept(dict(zip(("sequence", "time", "kwh"), message.payload)))
            self.prune(now)
        elif message.kind == "retention" and len(message.payload) == 1:
            if self.erased or type(message.payload[0]) is not int or message.payload[0] not in RETENTION_DAYS:
                raise BridgeError(400, "invalid-retention")
            self.retention_days = message.payload[0]
            self.prune(now)
        elif message.kind == "erase" and not message.payload:
            self.erase()
        else:
            raise BridgeError(400, "invalid-envelope")
        return Acknowledgement(self.id, message.source, message.message_id)


class SimulatedTransport:
    """Replace this boundary only after a real authenticated transport exists.

    Reachability here is just a switch. It proves neither reception, identities,
    cryptographic authenticity nor power-loss-safe sequence storage on hardware.
    """
    def __init__(self):
        self.up = True

    def can_exchange(self, basement, hub):
        return self.up and basement.powered and hub.powered

    def exchange(self, message, receiver, now):
        """A hardware adapter replaces delivery here and returns a checked ack.

        Only this fake adapter directly calls the in-memory receiving device.
        A lost acknowledgement is represented by None; retries are idempotent.
        """
        if not self.up or not receiver.powered:
            return None
        return receiver.receive(message, now)


class BridgeSimulation:
    def __init__(self, *, clock=time.monotonic, now_ms=None, transport=None):
        self.clock = clock
        self.now = ((time.time_ns() // 1_000_000 if now_ms is None else now_ms) // QUARTER_MS) * QUARTER_MS
        self.transport = transport if transport is not None else SimulatedTransport()
        self._reset()

    def _reset(self):
        self.basement = DeviceStore("keller-" + secrets.token_hex(4), "Kellerstation (Simulation)")
        self.hub = DeviceStore("wohnung-" + secrets.token_hex(4), "Wohnungsbox (Simulation)")
        self.transport.up = True
        self.paired = False
        self.sequence = 0
        self.acknowledged = set()
        self.last_delivery = None
        self.invitation = None
        self.challenge = None
        self.receipt = None
        self.deletion = "none"
        self.erase_request = None
        self.basement_erase_confirmed = False
        self.policy_confirmed = 90

    def _cleanup(self):
        now = self.clock()
        for name in ("invitation", "challenge", "receipt"):
            value = getattr(self, name)
            if value and now >= value["expires"]:
                setattr(self, name, None)
        if self.basement.powered:
            self.basement.prune(self.now)
        if self.hub.powered:
            self.hub.prune(self.now)
        self.acknowledged.intersection_update(self.basement.rows)

    def _exchange(self):
        if not self.transport.can_exchange(self.basement, self.hub):
            return
        if self.deletion == "waiting":
            message = BridgeMessage(self.hub.id, self.basement.id, self.erase_request, "erase", ())
            if self._send(message, self.basement):
                self.basement_erase_confirmed = True
                self.acknowledged.clear()
                self.invitation = None
                self.paired = False
                self.last_delivery = None
                self.deletion = "complete"
            return
        if not self.paired or self.deletion != "none":
            return
        if self.policy_confirmed != self.hub.retention_days:
            message = BridgeMessage(self.hub.id, self.basement.id, "retention-" + str(self.hub.retention_days),
                                    "retention", (self.hub.retention_days,))
            if self._send(message, self.basement):
                self.policy_confirmed = self.hub.retention_days
        self.basement.prune(self.now)
        self.hub.prune(self.now)
        rows = [row for sequence, row in sorted(self.basement.rows.items()) if sequence not in self.acknowledged]
        accepted = []
        for row in rows:
            message = BridgeMessage(self.basement.id, self.hub.id, "interval-" + str(row["sequence"]), "interval",
                                    (row["sequence"], row["time"], row["kwh"]))
            if self._send(message, self.hub):
                accepted.append(row["sequence"])
        # A future adapter must acknowledge only successful writes. Pruning and
        # retransmissions stay correct when an acknowledgement is lost.
        self.acknowledged.update(sequence for sequence in accepted if sequence in self.basement.rows)
        if accepted:
            self.last_delivery = self.now
        self.hub.prune(self.now)

    def _send(self, message, receiver):
        ack = self.transport.exchange(message, receiver, self.now)
        return ack == Acknowledgement(message.target, message.source, message.message_id)

    def snapshot(self):
        self._cleanup()
        return {
            "simulation": True, "now": self.now, "paired": self.paired, "linkUp": self.transport.up,
            "basement": {"id": self.basement.id, "name": self.basement.name,
                         "powered": self.basement.powered, "rows": len(self.basement.rows),
                         "retentionDays": self.basement.retention_days},
            "hub": {"id": self.hub.id, "name": self.hub.name, "powered": self.hub.powered,
                    "rows": [dict(row) for _, row in sorted(self.hub.rows.items())],
                    "retentionDays": self.hub.retention_days},
            "sequence": self.sequence, "lastDelivery": self.last_delivery,
            "pendingRows": sum(sequence not in self.acknowledged for sequence in self.basement.rows),
            "policyPending": self.policy_confirmed != self.hub.retention_days,
            "deletion": {"state": self.deletion, "basementConfirmed": self.basement_erase_confirmed,
                         "hubConfirmed": self.hub.erased},
        }

    def _require_hub(self):
        if not self.hub.powered:
            raise BridgeError(409, "hub-offline")

    def _require_active(self):
        if self.deletion != "none":
            raise BridgeError(409, "erasure-pending-or-complete")

    def action(self, data, origin):
        schemas = {"invite": {"action"}, "pair": {"action", "invitation", "client"},
                   "advance": {"action", "quarters"}, "link": {"action", "up"},
                   "power": {"action", "device", "on"}, "retention": {"action", "days"},
                   "erase-prepare": {"action"}, "erase": {"action", "confirmation"}, "restart": {"action"}}
        if not isinstance(data, dict) or not isinstance(data.get("action"), str):
            raise BridgeError(400, "invalid-action")
        action = data["action"]
        if action not in schemas or set(data) != schemas[action]:
            raise BridgeError(400, "invalid-action")
        self._cleanup()
        if action == "restart":
            self._reset()
        elif action == "invite":
            self._require_active()
            self._require_hub()
            if self.paired:
                raise BridgeError(409, "already-paired")
            invitation = secrets.token_hex(16)
            url = origin + "/bridge.html#bruecke=" + invitation
            try:
                svg = qr_svg(url)
            except ValueError:
                raise BridgeError(400, "station-address-too-long") from None
            self.invitation = {"digest": _digest(invitation), "expires": self.clock() + 900, "client": None}
            return {"invitation": invitation, "expiresIn": 900, "qrUrl": url, "qrSvg": svg, "status": self.snapshot()}
        elif action == "pair":
            if not _token(data["invitation"]) or not _token(data["client"]):
                raise BridgeError(400, "invalid-card")
            self._require_active()
            self._require_hub()
            invitation = self.invitation
            if not invitation or not hmac.compare_digest(invitation["digest"], _digest(data["invitation"])):
                raise BridgeError(410, "card-expired")
            client = _digest(data["client"])
            if invitation["client"] is not None:
                if invitation["client"] != client:
                    raise BridgeError(410, "card-used")
                return self.snapshot()
            if not self.transport.can_exchange(self.basement, self.hub):
                raise BridgeError(409, "basement-unreachable")
            invitation["client"] = client
            self.paired = True
            self._exchange()
        elif action == "advance":
            quarters = data["quarters"]
            if type(quarters) is not int or not 1 <= quarters <= 96:
                raise BridgeError(400, "invalid-quarters")
            if self.deletion == "complete":
                raise BridgeError(409, "erasure-pending-or-complete")
            for _ in range(quarters):
                start = self.now
                self.now += QUARTER_MS
                if self.basement.powered and not self.basement.erased:
                    self.sequence += 1
                    # Deterministic fictional load: never read a real meter.
                    hour = (start // 3_600_000) % 24
                    amount = round(0.06 + (0.18 if 17 <= hour <= 21 else 0.03) + (self.sequence % 7) * 0.011, 3)
                    self.basement.accept({"sequence": self.sequence, "time": start, "kwh": amount})
                self._cleanup()
                self._exchange()
        elif action == "link":
            if type(data["up"]) is not bool:
                raise BridgeError(400, "invalid-link")
            self.transport.up = data["up"]
            self._exchange()
        elif action == "power":
            if data["device"] not in ("basement", "hub") or type(data["on"]) is not bool:
                raise BridgeError(400, "invalid-power")
            device = self.basement if data["device"] == "basement" else self.hub
            device.powered = data["on"]
            self._cleanup()
            self._exchange()
        elif action == "retention":
            self._require_active()
            self._require_hub()
            if type(data["days"]) is not int or data["days"] not in RETENTION_DAYS:
                raise BridgeError(400, "invalid-retention")
            self.hub.retention_days = data["days"]
            self.hub.prune(self.now)
            self._exchange()
        elif action == "erase-prepare":
            self._require_active()
            self._require_hub()
            confirmation = secrets.token_hex(16)
            self.challenge = {"digest": _digest(confirmation), "expires": self.clock() + 120}
            return {"confirmation": confirmation, "expiresIn": 120, "status": self.snapshot()}
        elif action == "erase":
            if not _token(data["confirmation"]):
                raise BridgeError(400, "invalid-confirmation")
            hashed = _digest(data["confirmation"])
            if self.receipt and hmac.compare_digest(self.receipt["digest"], hashed):
                return self.snapshot()
            self._require_active()
            self._require_hub()
            if not self.challenge or not hmac.compare_digest(self.challenge["digest"], hashed):
                raise BridgeError(410, "confirmation-expired")
            self.challenge = None
            self.receipt = {"digest": hashed, "expires": self.clock() + 120}
            self.hub.erase()
            self.deletion = "waiting"
            self.erase_request = "erase-" + secrets.token_hex(16)
            self.invitation = None
            self._exchange()
        return self.snapshot()
