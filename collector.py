"""Local, read-only meter sampling and quarter-hour history (Python standard library)."""

import math
import sqlite3
import threading
import time
from pathlib import Path


QUARTER_MS = 15 * 60 * 1000
MAX_GAP_MS = 40_000
RETENTION_DAYS = (30, 90, 365)
DEFAULT_RETENTION_DAYS = 90
DAY_MS = 86_400_000


class Collector:
    """read_sample() returns (UTC epoch milliseconds, cumulative import in kWh).

    Only consecutive samples in one uninterrupted run can establish an interval.
    An exact sample on a quarter-hour boundary is sufficient for that endpoint.
    Between two samples, the boundary counter is a linear estimate. Completed
    intervals survive restarts; an open interval is discarded on stop/restart.
    """

    def __init__(self, db_path, meter, read_sample, poll_seconds=10, retention_days=DEFAULT_RETENTION_DAYS):
        if getattr(read_sample, "source_authenticated", None) is False:
            raise ValueError("Messwerte ohne bestätigte Herkunft dürfen keine Haushaltshistorie erzeugen.")
        if not isinstance(meter, str) or not meter.strip():
            raise ValueError("Für die Aufzeichnung fehlt der Zählpunkt.")
        if not math.isfinite(poll_seconds) or not 0 < poll_seconds <= MAX_GAP_MS / 1000:
            raise ValueError("Der Ablesetakt muss zwischen 0 und 40 Sekunden liegen.")
        if str(db_path) != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self.meter = meter
        self.read_sample = read_sample
        self.poll_seconds = poll_seconds
        self._lock = threading.RLock()
        self._lifecycle = threading.Lock()
        self._stop = threading.Event()
        self._thread = None
        self._previous = None
        self._boundary = None
        self._last_seen = None
        self._watts = None
        self._received_ns = None
        self._status = "waiting"
        self._reason = None
        self._closed = False
        self.retention_days = self._validated_days(retention_days)
        self._db = sqlite3.connect(db_path, check_same_thread=False, timeout=5)
        try:
            self._db.execute("PRAGMA secure_delete=ON")
            with self._db:
                self._db.execute("CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
                self._db.execute("INSERT OR IGNORE INTO metadata VALUES ('meter', ?)", (meter,))
                owner = self._db.execute("SELECT value FROM metadata WHERE key='meter'").fetchone()[0]
                if owner != meter:
                    raise ValueError("Dieser Speicher gehört zu einem anderen Zählpunkt.")
                self._db.execute(
                    "CREATE TABLE IF NOT EXISTS intervals "
                    "(start_ms INTEGER PRIMARY KEY, kwh REAL NOT NULL CHECK(kwh >= 0))"
                )
            self.prune()
        except Exception:
            self._db.close()
            raise

    def start(self):
        with self._lifecycle:
            if self._closed:
                raise RuntimeError("Dieser Datenspeicher ist geschlossen.")
            if self._thread and self._thread.is_alive():
                return
            self._stop.clear()
            self._thread = threading.Thread(target=self._run, name="meter-collector", daemon=True)
            self._thread.start()

    def stop(self):
        with self._lifecycle:
            self._stop.set()
            if self._thread:
                self._thread.join()  # The hardware adapter must bound the duration of a read.
                self._thread = None
            with self._lock:
                self._interrupt("stopped")

    def close(self):
        self.stop()
        with self._lock:
            if not self._closed:
                self._db.close()
                self._closed = True
                self.read_sample = None
                self._last_seen = None
                self._received_ns = None
                self.meter = ""

    @staticmethod
    def _validated_days(days):
        if type(days) is not int or days not in RETENTION_DAYS:
            raise ValueError("Bitte 30, 90 oder 365 Tage wählen.")
        return days

    def set_retention(self, days):
        with self._lock:
            self.retention_days = self._validated_days(days)
            self.prune()

    def prune(self, now_ms=None):
        """Rolling UTC cutoff; run even when the reader is disconnected."""
        cutoff = (time.time_ns() // 1_000_000 if now_ms is None else now_ms) - self.retention_days * DAY_MS
        with self._lock:
            if self._closed:
                return
            with self._db:
                self._db.execute("DELETE FROM intervals WHERE start_ms < ?", (cutoff,))

    def _run(self):
        while not self._stop.is_set():
            self.poll_once()
            if self._stop.wait(self.poll_seconds):
                return

    def poll_once(self):
        """One adapter read. The collector thread is its sole caller in operation."""
        if getattr(self.read_sample, "source_authenticated", None) is False:
            with self._lock:
                self._interrupt("unauthenticated-source")
            return
        try:
            self.prune()
        except sqlite3.Error:
            with self._lock:
                self._interrupt("storage")
            return
        try:
            timestamp, counter = self.read_sample()
            watts = getattr(self.read_sample, "watts", None)
        except Exception:
            with self._lock:
                self._interrupt("reader")
            return
        now = time.time_ns() // 1_000_000
        with self._lock:
            valid = (type(timestamp) is int and 0 <= now - timestamp <= MAX_GAP_MS
                     and type(counter) in (float, int) and 0 <= counter < 10**15
                     and math.isfinite(counter))
            if not valid:
                self._interrupt("invalid-sample")
                return
            if self._last_seen is not None and timestamp <= self._last_seen:
                if self._previous == (timestamp, counter):
                    return
                self._interrupt("out-of-order")
                return
            self._last_seen = timestamp
            self._watts = watts if type(watts) is int and 0 <= watts <= 0xffffffff else None
            self._received_ns = time.monotonic_ns()
            self._status = "collecting"
            self._reason = None
            try:
                self._advance(timestamp, counter)
            except sqlite3.Error:
                self._interrupt("storage")

    def _interrupt(self, reason):
        self._watts = None
        self._previous = None
        self._boundary = None
        self._status = "offline"
        self._reason = reason

    def _advance(self, timestamp, counter):
        previous = self._previous
        self._previous = (timestamp, counter)
        segment_broken = (previous is None or timestamp - previous[0] > MAX_GAP_MS
                          or counter < previous[1])
        boundary = timestamp // QUARTER_MS * QUARTER_MS
        if segment_broken:
            self._boundary = (timestamp, counter) if timestamp == boundary else None
            return
        prev_time, prev_counter = previous
        if boundary <= prev_time:
            return
        fraction = (boundary - prev_time) / (timestamp - prev_time)
        edge_counter = counter if timestamp == boundary else prev_counter + fraction * (counter - prev_counter)
        start = self._boundary
        self._boundary = (boundary, edge_counter)
        if start is None or start[0] != boundary - QUARTER_MS:
            return
        amount = round(edge_counter - start[1], 9)
        with self._db:
            old = self._db.execute("SELECT kwh FROM intervals WHERE start_ms=?", (start[0],)).fetchone()
            if old and old[0] != amount:
                # Never replace established history with a second conflicting run.
                self._interrupt("conflict")
            elif old is None:
                self._db.execute("INSERT INTO intervals VALUES (?, ?)", (start[0], amount))

    def snapshot(self, since=None):
        """since is an exclusive UTC interval start in milliseconds."""
        if since is not None and (type(since) is not int or not -(2**63) <= since < 2**63):
            raise ValueError("Ungültiger Startzeitpunkt für die Abfrage.")
        with self._lock:
            self.prune()
            query = "SELECT start_ms,kwh FROM intervals"
            args = ()
            if since is not None:
                query += " WHERE start_ms > ?"
                args = (since,)
            rows = [{"time": start, "kwh": kwh}
                    for start, kwh in self._db.execute(query + " ORDER BY start_ms", args)]
            status, reason = self._status, self._reason
            now = time.time_ns() // 1_000_000
            if status == "collecting" and (not 0 <= now - self._last_seen <= MAX_GAP_MS
                    or time.monotonic_ns() - self._received_ns > MAX_GAP_MS * 1_000_000):
                status, reason = "offline", "stale"
            live = ({"time": self._last_seen, "watts": self._watts}
                    if status == "collecting" and self._watts is not None else None)
            return {"meter": self.meter, "status": status, "reason": reason, "lastSeen": self._last_seen,
                    "quality": "local-estimate", "rows": rows, "live": live,
                    "retentionDays": self.retention_days}
