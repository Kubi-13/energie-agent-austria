package at.energieagent.austria;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Example-only provider preparation. No real credentials, URLs or network.
 * Optional vault access is limited to generated example-access lifecycle methods.
 * WH/kWh and the two import OBIS codes below are an UNCONFIRMED example profile,
 * not a claim that a real provider connection has been approved or verified.
 */
public final class WienerNetzeSession {
    interface Clock { long nowMillis(); }
    interface Transport {
        Object meters() throws Exception;
        Object values(String meterId, LocalDate date) throws Exception;
        void cancel();
    }
    interface AccessVault {
        String state(String meterId) throws Exception;
        void saveExample(String meterId) throws Exception;
        void rotateExample(String meterId) throws Exception;
        void requireExample(String meterId) throws Exception;
        void clear() throws Exception;
        void close();
    }
    interface HistoryCancellation { boolean cancelled(); }
    private static void requireHistoryScope(HistoryCancellation scope) throws HistoryFailure {
        if (scope == null || scope.cancelled()) throw new HistoryFailure("history-storage-unavailable");
    }
    interface History {
        Map<String, Object> snapshot(String meterId) throws Exception;
        void enable(String meterId) throws Exception;
        void pause(String meterId) throws Exception;
        void clear() throws Exception;
        void acceptPair(String meterId, Map<String, Object> pair) throws Exception;
        // A store without a commit-time cancellation contract must not write a late response.
        default void acceptPair(String meterId, Map<String, Object> pair, HistoryCancellation scope) throws Exception {
            throw new HistoryFailure("history-storage-unavailable");
        }
        default void storeOnce(String meterId) throws Exception { throw new HistoryFailure("history-storage-unavailable"); }
        default void enable(String meterId, HistoryCancellation scope) throws Exception { requireHistoryScope(scope); enable(meterId); }
        default void storeOnce(String meterId, HistoryCancellation scope) throws Exception { requireHistoryScope(scope); storeOnce(meterId); }
        default void pause(String meterId, HistoryCancellation scope) throws Exception { requireHistoryScope(scope); pause(meterId); }
        default void clear(HistoryCancellation scope) throws Exception { requireHistoryScope(scope); clear(); }
    }
    public static final class HistoryFailure extends Exception {
        private final String code;
        public HistoryFailure(String code) {
            super("Die Beispielhistorie konnte nicht sicher verarbeitet werden.");
            this.code = Arrays.asList("history-storage-unavailable", "history-mismatch", "history-schedule-unavailable").contains(code) ? code : "history-storage-unavailable";
        }
        public String code() { return code; }
    }
    private static final Object LOCK = new Object();
    private static WienerNetzeSession current;
    private static Object physicalRead;
    private static int cancellations;
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final long QUARTER = 15 * 60 * 1000;
    private static final int MAX_METERS = 100;
    private static final String METER = "AT[0-9A-Z]{31}";
    private static final String STAMP = "[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\\.[0-9]{1,9})?(?:Z|[+-][0-9]{2}:[0-9]{2}|[+-][0-9]{4})";
    private final Clock clock;
    private final Transport transport;
    private final AccessVault vault;
    private final History history;
    private long epoch;
    private boolean closed;
    private String session, meter;
    private Set<String> allowed = Collections.emptySet();

    public WienerNetzeSession() { this(System::currentTimeMillis, new FakeTransport(), null); }
    public WienerNetzeSession(ExampleAccessVault vault) { this(System::currentTimeMillis, new FakeTransport(), adapt(vault)); }
    WienerNetzeSession(Clock clock, Transport transport) { this(clock, transport, null); }
    public WienerNetzeSession(ExampleAccessVault vault, History history) { this(System::currentTimeMillis, new FakeTransport(), adapt(vault), history); }
    WienerNetzeSession(Clock clock, Transport transport, AccessVault vault) { this(clock, transport, vault, null); }
    WienerNetzeSession(Clock clock, Transport transport, AccessVault vault, History history) {
        if (clock == null || transport == null) throw new IllegalArgumentException("missing-example-dependency");
        this.clock = clock; this.transport = transport; this.vault = vault; this.history = history;
        WienerNetzeSession previous;
        synchronized (LOCK) {
            previous = current;
            if (previous != null) { previous.invalidateLocked(true); cancellations++; }
            current = this;
        }
        if (previous != null) { previous.closeVaultOutsideLock(); previous.cancelOutsideLock(); }
    }

    private static AccessVault adapt(ExampleAccessVault vault) {
        if (vault == null) return null;
        return new AccessVault() {
            public String state(String meterId) throws Exception { try { return vault.state(meterId); } catch (ExampleAccessVault.VaultException error) { throw accessError(error); } }
            public void saveExample(String meterId) throws Exception { try { vault.saveExample(meterId); } catch (ExampleAccessVault.VaultException error) { throw accessError(error); } }
            public void rotateExample(String meterId) throws Exception { try { vault.rotateExample(meterId); } catch (ExampleAccessVault.VaultException error) { throw accessError(error); } }
            public void requireExample(String meterId) throws Exception { try { vault.requireExample(meterId); } catch (ExampleAccessVault.VaultException error) { throw accessError(error); } }
            public void clear() throws Exception { try { vault.clear(); } catch (ExampleAccessVault.VaultException error) { throw accessError(error); } }
            public void close() { vault.close(); }
        };
    }
    private static Failure accessError(ExampleAccessVault.VaultException error) {
        return new Failure("different-meter".equals(error.code()) ? "access-mismatch" :
                "invalid-request".equals(error.code()) ? "invalid-request" : "access-storage-unavailable");
    }

    private static final class Failure extends RuntimeException {
        final String code;
        Failure(String code) { super(code); this.code = code; }
    }
    private static Failure invalid() { return new Failure("invalid-response"); }
    private static Map<String, Object> object(Object... fields) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (int i = 0; i < fields.length; i += 2) result.put((String) fields[i], fields[i + 1]);
        return result;
    }
    private static Map<String, Object> failure(String code) { return object("ok", false, "code", code); }
    private static String nonce() {
        byte[] bytes = new byte[16]; new SecureRandom().nextBytes(bytes);
        char[] chars = new char[32]; char[] hex = "0123456789abcdef".toCharArray();
        for (int i = 0; i < bytes.length; i++) { chars[i * 2] = hex[(bytes[i] & 255) >>> 4]; chars[i * 2 + 1] = hex[bytes[i] & 15]; }
        Arrays.fill(bytes, (byte) 0);
        return new String(chars);
    }
    private boolean aliveLocked(long expected) { return !closed && current == this && epoch == expected; }
    private void requireSessionLocked(String requested) {
        if (closed || current != this || session == null || requested == null ||
                !requested.matches("[0-9a-f]{32}") || !session.equals(requested)) throw new Failure("session-required");
    }
    private void advanceLocked() {
        if (epoch == Long.MAX_VALUE) { invalidateLocked(true); if (current == this) current = null; throw new Failure("unavailable"); }
        epoch++;
    }
    private void invalidateLocked(boolean finish) {
        if (epoch < Long.MAX_VALUE) epoch++;
        closed |= finish; session = null; meter = null; allowed = Collections.emptySet();
    }
    private void cancelOutsideLock() {
        try { transport.cancel(); } catch (Exception ignored) { /* Only fixed responses leave this boundary. */ }
        finally { synchronized (LOCK) { cancellations--; } }
    }
    private void closeVaultOutsideLock() {
        if (vault != null) try { vault.close(); } catch (Exception ignored) { /* Revoke never deletes durable example access. */ }
    }
    private static boolean busyLocked() { return physicalRead != null || cancellations != 0; }
    private Map<String, Object> failedRead(long expected, Exception error) {
        synchronized (LOCK) {
            if (!aliveLocked(expected)) return failure("request-cancelled");
            return failure(error instanceof Failure ? ((Failure) error).code : "unavailable");
        }
    }

    public Map<String, Object> beginExample() {
        final long expected; final Object ticket = new Object();
        synchronized (LOCK) {
            if (closed || current != this) return failure("unavailable");
            if (busyLocked()) return failure("read-in-progress");
            try { advanceLocked(); } catch (Failure e) { return failure(e.code); }
            session = null; meter = null; allowed = Collections.emptySet();
            expected = epoch; physicalRead = ticket;
        }
        try {
            List<Map<String, Object>> meters = normalizeMeters(transport.meters());
            String next = nonce(); Set<String> identifiers = new HashSet<>();
            for (Map<String, Object> value : meters) identifiers.add((String) value.get("id"));
            synchronized (LOCK) {
                if (!aliveLocked(expected)) return failure("request-cancelled");
                allowed = identifiers; session = next;
                return object("ok", true, "mode", "example", "session", session, "meters", meters, "status", "select-meter");
            }
        } catch (Exception error) { return failedRead(expected, error); }
        finally { synchronized (LOCK) { if (physicalRead == ticket) physicalRead = null; } }
    }

    public Map<String, Object> confirmExample(String requested, String meterId, boolean confirmed) {
        synchronized (LOCK) {
            try {
                requireSessionLocked(requested);
                if (!confirmed) throw new Failure("confirmation-required");
                if (!(meterId != null && meterId.matches(METER) && allowed.contains(meterId))) throw new Failure("invalid-request");
                if (busyLocked()) throw new Failure("read-in-progress");
                advanceLocked(); meter = meterId;
                return object("ok", true, "mode", "example", "session", session, "meterId", meter, "status", "ready");
            } catch (Failure error) { return failure(error.code); }
        }
    }

    public Map<String, Object> readYesterdayExample(String requested) { return readDay(requested, null, true); }
    public Map<String, Object> readDayExample(String requested, String date) { return readDay(requested, date, false); }
    private Map<String, Object> readDay(String requested, String date, boolean yesterdayOnly) {
        final long expected; final String selected; final Object ticket = new Object();
        synchronized (LOCK) {
            try {
                requireSessionLocked(requested);
                if (meter == null) throw new Failure("confirmation-required");
                if (busyLocked()) throw new Failure("read-in-progress");
                expected = epoch; selected = meter; physicalRead = ticket;
            } catch (Failure error) { return failure(error.code); }
        }
        try {
            LocalDate yesterday = Instant.ofEpochMilli(clock.nowMillis()).atZone(VIENNA).toLocalDate().minusDays(1);
            if (yesterday.getYear() < 1 || yesterday.getYear() > 9999) throw new Failure("unavailable");
            LocalDate day = yesterday;
            if (!yesterdayOnly) {
                if (date == null || !date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}")) throw new Failure("invalid-request");
                try { day = LocalDate.parse(date, DateTimeFormatter.ISO_LOCAL_DATE); } catch (Exception error) { throw new Failure("invalid-request"); }
                if (day.isBefore(yesterday.minusDays(6)) || day.isAfter(yesterday)) throw new Failure("invalid-request");
            }
            requireAccess(expected, selected);
            Map<String, Object> normalized = normalizeDay(transport.values(selected, day), selected, day);
            synchronized (LOCK) { if (!aliveLocked(expected)) return failure("request-cancelled"); }
            LocalDate reference = day.minusDays(7);
            requireAccess(expected, selected);
            Map<String, Object> previous = normalizeDay(transport.values(selected, reference), selected, reference);
            synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) return failure("request-cancelled"); }
            if (history != null) {
                HistoryCancellation scope = () -> { synchronized (LOCK) { return !aliveLocked(expected) || !selected.equals(meter); } };
                try { history.acceptPair(selected, object("day", normalized, "referenceDay", previous), scope); }
                catch (HistoryFailure error) { throw new Failure(error.code()); }
                catch (Exception error) { throw new Failure("history-storage-unavailable"); }
            }
            synchronized (LOCK) {
                if (!aliveLocked(expected) || !selected.equals(meter)) return failure("request-cancelled");
                return object("ok", true, "mode", "example", "session", session, "meterId", selected,
                        "status", "ready", "day", normalized, "referenceDay", previous);
            }
        } catch (Exception error) { return failedRead(expected, error); }
        finally { synchronized (LOCK) { if (physicalRead == ticket) physicalRead = null; } }
    }

    private void requireAccess(long expected, String selected) throws Exception {
        synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) throw new Failure("request-cancelled"); }
        if (vault != null) {
            try { vault.requireExample(selected); }
            catch (Failure error) { throw error; }
            catch (ExampleAccessVault.VaultException error) { throw accessError(error); }
            catch (Exception error) { throw new Failure("access-storage-unavailable"); }
        }
        synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) throw new Failure("request-cancelled"); }
    }

    public Map<String, Object> historySnapshotExample(String requested) { return historyAction(requested, true, "snapshot"); }
    public Map<String, Object> enableHistoryExample(String requested, boolean confirmed) { return historyAction(requested, confirmed, "enable"); }
    public Map<String, Object> storeHistoryOnceExample(String requested, boolean confirmed) { return historyAction(requested, confirmed, "store-once"); }
    public Map<String, Object> pauseHistoryExample(String requested, boolean confirmed) { return historyAction(requested, confirmed, "pause"); }
    public Map<String, Object> clearHistoryExample(String requested, boolean confirmed) { return historyAction(requested, confirmed, "clear"); }
    private Map<String, Object> historyAction(String requested, boolean confirmed, String operation) {
        final long expected; final String selected; final Object ticket = new Object();
        synchronized (LOCK) {
            try {
                requireSessionLocked(requested);
                if (meter == null || !confirmed) throw new Failure("confirmation-required");
                if (busyLocked()) throw new Failure("read-in-progress");
                expected = epoch; selected = meter; physicalRead = ticket;
            } catch (Failure error) { return failure(error.code); }
        }
        try {
            synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) return failure("request-cancelled"); }
            if (history == null) throw new Failure("history-storage-unavailable");
            HistoryCancellation scope = () -> { synchronized (LOCK) { return !aliveLocked(expected) || !selected.equals(meter); } };
            if (operation.equals("enable")) history.enable(selected, scope);
            else if (operation.equals("store-once")) history.storeOnce(selected, scope);
            else if (operation.equals("pause")) history.pause(selected, scope);
            else if (operation.equals("clear")) history.clear(scope);
            Map<String, Object> snapshot = history.snapshot(selected);
            synchronized (LOCK) {
                if (!aliveLocked(expected) || !selected.equals(meter)) return failure("request-cancelled");
                return object("ok", true, "mode", "example", "session", session, "meterId", selected, "history", snapshot);
            }
        } catch (HistoryFailure error) { return failedRead(expected, new Failure(error.code())); }
        catch (Exception error) { return failedRead(expected, error instanceof Failure ? error : new Failure("history-storage-unavailable")); }
        finally { synchronized (LOCK) { if (physicalRead == ticket) physicalRead = null; } }
    }

    /** Local fake source for a background job: no session, owner, vault or transport URL. */
    static Map<String, Object> examplePair(String meterId, LocalDate day) {
        if (day == null || day.getYear() < 2 || day.getYear() > 9998) throw invalid();
        FakeTransport fake = new FakeTransport();
        Map<String, Object> current = normalizeDay(fake.values(meterId, day), meterId, day);
        LocalDate reference = day.minusDays(7);
        return object("day", current, "referenceDay", normalizeDay(fake.values(meterId, reference), meterId, reference));
    }

    public Map<String, Object> accessStatusExample(String requested) { return access(requested, true, "status"); }
    public Map<String, Object> saveAccessExample(String requested, boolean confirmed) { return access(requested, confirmed, "save"); }
    public Map<String, Object> rotateAccessExample(String requested, boolean confirmed) { return access(requested, confirmed, "rotate"); }
    public Map<String, Object> clearAccessExample(String requested, boolean confirmed) { return access(requested, confirmed, "clear"); }
    private Map<String, Object> access(String requested, boolean confirmed, String operation) {
        final long expected; final String selected; final Object ticket = new Object();
        synchronized (LOCK) {
            try {
                requireSessionLocked(requested);
                if (meter == null) throw new Failure("confirmation-required");
                if (!confirmed) throw new Failure("confirmation-required");
                if (busyLocked()) throw new Failure("read-in-progress");
                expected = epoch; selected = meter; physicalRead = ticket;
            } catch (Failure error) { return failure(error.code); }
        }
        try {
            if (vault == null && !operation.equals("status")) throw new Failure("access-storage-unavailable");
            synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) throw new Failure("request-cancelled"); }
            String state;
            try {
                if (vault == null) state = "absent";
                else {
                    if (operation.equals("save")) vault.saveExample(selected);
                    else if (operation.equals("rotate")) vault.rotateExample(selected);
                    else if (operation.equals("clear")) vault.clear();
                    synchronized (LOCK) { if (!aliveLocked(expected) || !selected.equals(meter)) throw new Failure("request-cancelled"); }
                    state = vault.state(selected);
                }
            } catch (Failure error) { throw error; }
            catch (ExampleAccessVault.VaultException error) { throw accessError(error); }
            catch (Exception error) { throw new Failure("access-storage-unavailable"); }
            if (!("absent".equals(state) || "ready".equals(state) || "different-meter".equals(state))) throw new Failure("access-storage-unavailable");
            if ((operation.equals("save") || operation.equals("rotate")) && !state.equals("ready")) throw new Failure(state.equals("different-meter") ? "access-mismatch" : "access-storage-unavailable");
            if (operation.equals("clear") && !state.equals("absent")) throw new Failure("access-storage-unavailable");
            synchronized (LOCK) {
                if (!aliveLocked(expected) || !selected.equals(meter)) return failure("request-cancelled");
                return object("ok", true, "mode", "example", "session", session, "meterId", selected, "access", state);
            }
        } catch (Exception error) { return failedRead(expected, error); }
        finally { synchronized (LOCK) { if (physicalRead == ticket) physicalRead = null; } }
    }

    public Map<String, Object> disconnectExample(String requested) {
        final long expected;
        synchronized (LOCK) {
            try { requireSessionLocked(requested); } catch (Failure error) { return failure(error.code); }
            invalidateLocked(false); expected = epoch; cancellations++;
        }
        cancelOutsideLock();
        synchronized (LOCK) {
            if (!aliveLocked(expected)) return failure("request-cancelled");
            return object("ok", true, "mode", "example", "status", "disconnected");
        }
    }
    /** Revokes the owner and drops references; no promise of physical RAM wiping. */
    public void close() {
        synchronized (LOCK) {
            if (closed) return;
            invalidateLocked(true); if (current == this) current = null; cancellations++;
        }
        closeVaultOutsideLock(); cancelOutsideLock();
    }

    private static List<Map<String, Object>> normalizeMeters(Object raw) {
        List<?> points;
        if (raw instanceof List) points = (List<?>) raw;
        else if (raw instanceof Map) {
            Map<?, ?> map = (Map<?, ?>) raw;
            if (map.containsKey("$rootArray")) {
                if (map.size() != 1 || !(map.get("$rootArray") instanceof List)) throw invalid();
                points = (List<?>) map.get("$rootArray");
            } else points = Collections.singletonList(raw);
        } else throw invalid();
        if (points.size() > MAX_METERS) throw invalid();
        List<Map<String, Object>> result = new ArrayList<>(); Set<String> seen = new HashSet<>();
        for (Object point : points) {
            if (!(point instanceof Map)) throw invalid(); Map<?, ?> map = (Map<?, ?>) point;
            if (map.containsKey("$rootArray")) throw invalid(); String identifier = null;
            for (String name : Arrays.asList("zaehlpunktnummer", "zaehlpunkt")) {
                if (!map.containsKey(name)) continue; Object value = map.get(name);
                if (!(value instanceof String) || !((String) value).matches(METER)) throw invalid();
                if (identifier != null && !identifier.equals(value)) throw invalid(); identifier = (String) value;
            }
            if (identifier == null || !seen.add(identifier)) throw invalid();
            result.add(object("id", identifier, "label", "Zählpunkt …" + identifier.substring(identifier.length() - 6)));
        }
        return result;
    }

    private static long stamp(Object value) {
        if (!(value instanceof String)) throw invalid(); String text = (String) value;
        if (text.length() > 40 || !text.matches(STAMP)) throw invalid();
        if (text.matches(".*[+-][0-9]{4}$")) text = text.substring(0, text.length() - 2) + ":" + text.substring(text.length() - 2);
        try {
            OffsetDateTime parsed = OffsetDateTime.parse(text, DateTimeFormatter.ISO_OFFSET_DATE_TIME);
            if (parsed.getNano() != 0) throw invalid();
            return parsed.toInstant().toEpochMilli();
        } catch (Exception error) { throw invalid(); }
    }
    private static double kwh(Object value, String unit) {
        if (!(value instanceof Number) || !Double.isFinite(((Number) value).doubleValue())) throw invalid();
        try {
            String text = value.toString(); if (text.length() > 64) throw invalid();
            BigDecimal amount = new BigDecimal(text);
            if (amount.signum() < 0 || amount.abs().compareTo(BigDecimal.valueOf(9_007_199_254_740_991L)) > 0) throw invalid();
            if (unit.equals("WH")) amount = amount.movePointLeft(3);
            if (amount.compareTo(BigDecimal.valueOf(100_000)) > 0) throw invalid();
            return amount.doubleValue();
        } catch (Exception error) { throw invalid(); }
    }
    private static Map<String, Object> normalizeDay(Object raw, String requested, LocalDate date) {
        if (raw instanceof List) {
            List<?> list = (List<?>) raw;
            if (list.isEmpty()) raw = object("zaehlpunkt", requested, "zaehlwerke", Collections.emptyList());
            else if (list.size() == 1) raw = list.get(0); else throw invalid();
        }
        if (!(raw instanceof Map)) throw invalid(); Map<?, ?> payload = (Map<?, ?>) raw;
        if (payload.containsKey("$rootArray") || !requested.equals(payload.get("zaehlpunkt")) || !(payload.get("zaehlwerke") instanceof List)) throw invalid();
        List<?> registers = (List<?>) payload.get("zaehlwerke"); if (registers.size() > 20) throw invalid();
        Map<?, ?> selected = null;
        for (Object value : registers) {
            if (!(value instanceof Map)) throw invalid(); Map<?, ?> register = (Map<?, ?>) value;
            Object code = register.get("obisCode"); if (!(code instanceof String) || ((String) code).length() > 100) throw invalid();
            if (code.equals("1-1:1.9.0") || code.equals("1-0:1.9.0")) {
                if (selected != null) throw invalid(); selected = register;
            }
        }
        long start = date.atStartOfDay(VIENNA).toInstant().toEpochMilli();
        long end = date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        int expected = (int) ((end - start) / QUARTER);
        if (expected != 92 && expected != 96 && expected != 100) throw invalid();
        TreeMap<Long, Map<String, Object>> rows = new TreeMap<>(); Set<Long> gaps = new HashSet<>();
        if (selected != null) {
            Object value = selected.get("einheit"); if (!(value instanceof String)) throw invalid();
            String unit = ((String) value).toUpperCase(Locale.ROOT);
            if (!unit.equals("WH") && !unit.equals("KWH")) throw invalid();
            if (!(selected.get("messwerte") instanceof List)) throw invalid(); List<?> measurements = (List<?>) selected.get("messwerte");
            if (measurements.size() > 300) throw invalid();
            for (Object entry : measurements) {
                if (!(entry instanceof Map)) throw invalid(); Map<?, ?> reading = (Map<?, ?>) entry;
                long begin = stamp(reading.get("zeitVon")), finish = stamp(reading.get("zeitBis"));
                Object quality = reading.get("qualitaet");
                if (!(quality instanceof String) || ((String) quality).length() > 32 || ((String) quality).isEmpty()) throw invalid();
                if (finish - begin != QUARTER || (begin - start) % QUARTER != 0) throw invalid();
                Object amount = reading.get("messwert"); Double energy = amount == null ? null : kwh(amount, unit);
                if (begin < start || begin >= end) continue;
                if (finish > end) throw invalid();
                if (energy == null) { if (rows.containsKey(begin)) throw invalid(); gaps.add(begin); continue; }
                if (gaps.contains(begin)) throw invalid();
                Map<String, Object> row = object("start", begin, "end", finish, "kwh", energy, "quality", quality.equals("VAL") ? "measured" : "unknown");
                if (rows.containsKey(begin) && !rows.get(begin).equals(row)) throw invalid(); rows.put(begin, row);
            }
        }
        List<Map<String, Object>> intervals = new ArrayList<>(rows.values());
        return object("date", date.toString(), "timeZone", "Europe/Vienna", "start", start, "end", end,
                "expectedIntervals", expected, "intervals", intervals, "receivedIntervals", intervals.size(),
                "missingIntervals", expected - intervals.size(), "complete", intervals.size() == expected, "demo", true);
    }

    private static final class FakeTransport implements Transport {
        private final String first = "AT0010001010012345678901234567890", second = "AT0010001010012345678901234567891";
        @Override public Object meters() { return Arrays.asList(object("zaehlpunktnummer", first), object("zaehlpunktnummer", second)); }
        @Override public Object values(String meterId, LocalDate date) {
            if (!meterId.equals(first) && !meterId.equals(second)) throw invalid();
            long start = date.atStartOfDay(VIENNA).toInstant().toEpochMilli(), end = date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
            List<Map<String, Object>> readings = new ArrayList<>();
            for (long at = start; at < end; at += QUARTER) readings.add(object("zeitVon", Instant.ofEpochMilli(at).toString(),
                    "zeitBis", Instant.ofEpochMilli(at + QUARTER).toString(), "qualitaet", "VAL", "messwert", 250));
            return object("zaehlpunkt", meterId, "zaehlwerke", Collections.singletonList(object("obisCode", "1-1:1.9.0", "einheit", "WH", "messwerte", readings)));
        }
        @Override public void cancel() { /* Stateless local example source. */ }
    }
}
