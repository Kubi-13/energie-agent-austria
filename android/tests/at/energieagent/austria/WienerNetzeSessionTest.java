package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-only invented raw payloads. No Android runtime, credentials, store or network. */
public final class WienerNetzeSessionTest {
    private static int passed;
    private static final String A = "AT0010001010012345678901234567890", B = "AT0010001010012345678901234567891";
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final long QUARTER = 900_000;
    private interface Action { void run() throws Exception; }
    private interface Values { Object get(String meter, LocalDate date) throws Exception; }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void test(String name, Action action) throws Exception { action.run(); passed++; System.out.println("PASS " + name); }
    private static Map<String, Object> map(Object... fields) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (int i = 0; i < fields.length; i += 2) result.put((String) fields[i], fields[i + 1]);
        return result;
    }
    @SuppressWarnings("unchecked") private static Map<String, Object> obj(Object value) { return (Map<String, Object>) value; }
    @SuppressWarnings("unchecked") private static List<Map<String, Object>> rows(Object value) { return (List<Map<String, Object>>) value; }
    private static void error(Map<String, Object> value, String code) {
        check(value.equals(map("ok", false, "code", code)), "Failure exposed unexpected fields or code");
    }
    private static String owner(Map<String, Object> value) {
        check(Boolean.TRUE.equals(value.get("ok")) && "example".equals(value.get("mode")), "Expected example success");
        String result = (String) value.get("session"); check(result.matches("[0-9a-f]{32}"), "Invalid owner nonce"); return result;
    }
    private static final class Fake implements WienerNetzeSession.Transport {
        Object listing = Arrays.asList(map("zaehlpunktnummer", A), map("zaehlpunkt", B));
        Values values = WienerNetzeSessionTest::raw;
        int meterCalls, valueCalls, cancels;
        @Override public Object meters() { meterCalls++; return listing; }
        @Override public Object values(String meter, LocalDate date) throws Exception { valueCalls++; return values.get(meter, date); }
        @Override public void cancel() { cancels++; }
    }
    private static WienerNetzeSession session(Fake fake) { return session(fake, "2026-12-05T12:00:00Z"); }
    private static WienerNetzeSession session(Fake fake, String now) { return new WienerNetzeSession(() -> Instant.parse(now).toEpochMilli(), fake); }
    private static String ready(WienerNetzeSession session) {
        String nonce = owner(session.beginExample());
        check(Boolean.TRUE.equals(session.confirmExample(nonce, A, true).get("ok")), "Confirmation failed"); return nonce;
    }
    private static Map<String, Object> reading(long start, Object amount, String quality) {
        return map("zeitVon", Instant.ofEpochMilli(start).toString(), "zeitBis", Instant.ofEpochMilli(start + QUARTER).toString(), "messwert", amount, "qualitaet", quality);
    }
    private static Map<String, Object> raw(String meter, LocalDate date) {
        long start = date.atStartOfDay(VIENNA).toInstant().toEpochMilli(), end = date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        List<Map<String, Object>> values = new ArrayList<>();
        for (long at = start; at < end; at += QUARTER) values.add(reading(at, 250, "VAL"));
        return map("zaehlpunkt", meter, "zaehlwerke", new ArrayList<>(Collections.singletonList(map("obisCode", "1-1:1.9.0", "einheit", "Wh", "messwerte", values))));
    }
    private static Map<String, Object> register(Map<String, Object> payload) { return rows(payload.get("zaehlwerke")).get(0); }
    private static List<Map<String, Object>> measurements(Map<String, Object> payload) { return rows(register(payload).get("messwerte")); }
    private static Map<String, Object> oneRead(Fake fake) {
        WienerNetzeSession value = session(fake);
        try { return value.readYesterdayExample(ready(value)); } finally { value.close(); }
    }
    private static void rejected(Values values) {
        Fake fake = new Fake(); fake.values = values; error(oneRead(fake), "invalid-response");
    }
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(5, TimeUnit.SECONDS), "Timed out waiting for fixture"); }
    private static void join(Thread thread) throws Exception { thread.join(5000); check(!thread.isAlive(), "Fixture thread remained running"); }
    private static final class AccessMemory {
        byte[] ciphertext;
        final Map<String, SecretKey> keys = new LinkedHashMap<>();
        int reads, writes, removes;
        CountDownLatch writeStarted, writeContinue;
        ExampleAccessVault open() {
            return new ExampleAccessVault(new ExampleAccessVault.BlobStore() {
                public byte[] read() { reads++; return ciphertext == null ? null : ciphertext.clone(); }
                public void write(byte[] value) throws Exception {
                    if (writeStarted != null) { writeStarted.countDown(); await(writeContinue); }
                    writes++; ciphertext = value.clone();
                }
                public void remove() { removes++; ciphertext = null; }
            }, new ExampleAccessVault.KeyProvider() {
                public SecretKey existing(String id) { return keys.get(id); }
                public SecretKey create(String id) throws Exception { KeyGenerator generator = KeyGenerator.getInstance("AES"); generator.init(256); SecretKey key = generator.generateKey(); keys.put(id, key); return key; }
                public void remove(String id) { keys.remove(id); }
                public Iterable<String> ownIds() { return new ArrayList<>(keys.keySet()); }
            });
        }
    }
    private static class Access implements WienerNetzeSession.AccessVault {
        final ExampleAccessVault value;
        Access(ExampleAccessVault value) { this.value = value; }
        public String state(String meter) throws Exception { return value.state(meter); }
        public void saveExample(String meter) throws Exception { value.saveExample(meter); }
        public void rotateExample(String meter) throws Exception { value.rotateExample(meter); }
        public void requireExample(String meter) throws Exception { value.requireExample(meter); }
        public void clear() throws Exception { value.clear(); }
        public void close() { value.close(); }
    }
    private static WienerNetzeSession session(Fake fake, WienerNetzeSession.AccessVault vault) { return new WienerNetzeSession(() -> Instant.parse("2026-12-05T12:00:00Z").toEpochMilli(), fake, vault); }
    private static void access(Map<String, Object> response, String token, String meter, String state) {
        check(response.equals(map("ok", true, "mode", "example", "session", token, "meterId", meter, "access", state)), "Unexpected access metadata");
    }

    public static void main(String[] args) throws Exception {
        test("default bridge session is example-only and both day shapes are independent invented data", () -> {
            WienerNetzeSession value = new WienerNetzeSession();
            try {
                Map<String, Object> begun = value.beginExample(); String token = owner(begun);
                check(begun.keySet().equals(map("ok", null, "mode", null, "session", null, "meters", null, "status", null).keySet()), "Unexpected begin fields");
                List<Map<String, Object>> meters = rows(begun.get("meters")); check(meters.size() == 2, "Expected two fake meters");
                error(value.readYesterdayExample(token), "confirmation-required");
                error(value.confirmExample(token, A, false), "confirmation-required");
                check(Boolean.TRUE.equals(value.confirmExample(token, A, true).get("ok")), "Explicit confirmation failed");
                Map<String, Object> result = value.readYesterdayExample(token); owner(result);
                Map<String, Object> day = obj(result.get("day")), reference = obj(result.get("referenceDay"));
                check(Boolean.TRUE.equals(day.get("demo")) && Boolean.TRUE.equals(reference.get("demo")), "Provider example lost marker");
                check(LocalDate.parse((String) day.get("date")).minusDays(7).toString().equals(reference.get("date")), "Wrong reference date");
                check(rows(day.get("intervals")).get(0).get("kwh").equals(0.25), "Wrong invented day energy");
                check(rows(reference.get("intervals")).get(0).get("kwh").equals(0.25), "Wrong invented reference energy");
            } finally { value.close(); }
        });
        test("single meter still requires explicit confirmation and a matching current session", () -> {
            Fake fake = new Fake(); fake.listing = map("zaehlpunktnummer", A); WienerNetzeSession value = session(fake);
            try {
                error(value.readYesterdayExample(null), "session-required"); String token = owner(value.beginExample());
                error(value.readYesterdayExample(token), "confirmation-required");
                error(value.confirmExample(token, B, true), "invalid-request");
                error(value.confirmExample("00000000000000000000000000000000", A, true), "session-required");
                error(value.confirmExample(token, A, false), "confirmation-required"); check(fake.valueCalls == 0, "Unconfirmed request reached transport");
                value.confirmExample(token, A, true); check(Boolean.TRUE.equals(value.readYesterdayExample(token).get("ok")), "Confirmed selection unavailable");
            } finally { value.close(); }
        });
        test("canonical and legacy IDs require equality and accept only the three bounded envelope forms", () -> {
            for (Map<String, Object> point : Arrays.asList(map("zaehlpunktnummer", A), map("zaehlpunkt", A), map("zaehlpunktnummer", A, "zaehlpunkt", A))) {
                point.put("verbrauchsstelle", map("ort", "TEST")); point.put("geraet", map("geraetenummer", "TEST"));
                for (Object listing : Arrays.asList(point, Collections.singletonList(point), map("$rootArray", Collections.singletonList(point)))) {
                    Fake fake = new Fake(); fake.listing = listing; WienerNetzeSession value = session(fake);
                    try {
                        Map<String, Object> result = value.beginExample(); owner(result); List<Map<String, Object>> ids = rows(result.get("meters"));
                        check(ids.size() == 1 && ids.get(0).equals(map("id", A, "label", "Zählpunkt …567890")), "Provider metadata crossed boundary");
                    } finally { value.close(); }
                }
            }
        });
        test("bad aliases, wrappers, ID lengths, duplicate meters and oversized lists fail closed", () -> {
            List<Object> bad = new ArrayList<>(Arrays.asList(
                    map("zaehlpunktnummer", A, "zaehlpunkt", B), map("zaehlpunktnummer", A, "zaehlpunkt", null),
                    map("zaehlpunktnummer", false, "zaehlpunkt", A), map("zaehlpunktnummer", A + "0"),
                    map("zaehlpunktnummer", A.substring(1)), map("items", Collections.singletonList(map("zaehlpunktnummer", A))),
                    map("$rootArray", Collections.emptyList(), "extra", true), map("$rootArray", map("zaehlpunktnummer", A)),
                    Collections.singletonList(map("$rootArray", Collections.emptyList(), "zaehlpunktnummer", A)),
                    Arrays.asList(map("zaehlpunktnummer", A), map("zaehlpunkt", A))));
            List<Object> many = new ArrayList<>(); for (int i = 0; i < 101; i++) many.add(map("zaehlpunktnummer", "AT" + String.format(java.util.Locale.ROOT, "%031d", i)));
            bad.add(many); bad.add(map("$rootArray", many)); bad.add(null); bad.add("not-a-list");
            for (Object listing : bad) {
                Fake fake = new Fake(); fake.listing = listing; WienerNetzeSession value = session(fake);
                try { error(value.beginExample(), "invalid-response"); } finally { value.close(); }
            }
        });
        test("empty discovery stays unconfirmed and exactly one hundred meters are bounded", () -> {
            for (Object listing : Arrays.asList(Collections.emptyList(), map("$rootArray", Collections.emptyList()))) {
                Fake fake = new Fake(); fake.listing = listing; WienerNetzeSession value = session(fake);
                try { String token = owner(value.beginExample()); error(value.confirmExample(token, A, true), "invalid-request"); } finally { value.close(); }
            }
            List<Object> many = new ArrayList<>(); for (int i = 0; i < 100; i++) many.add(map("zaehlpunktnummer", "AT" + String.format(java.util.Locale.ROOT, "%031d", i)));
            Fake fake = new Fake(); fake.listing = map("$rootArray", many); WienerNetzeSession value = session(fake);
            try { check(rows(value.beginExample().get("meters")).size() == 100, "Hundred meter boundary failed"); } finally { value.close(); }
        });
        test("Vienna winter and both clock changes produce ninety-two, ninety-six or one hundred intervals", () -> {
            String[] now = {"2026-03-30T12:00:00Z", "2026-02-13T12:00:00Z", "2026-10-26T12:00:00Z"}; int[] count = {92, 96, 100};
            for (int i = 0; i < now.length; i++) {
                Fake fake = new Fake(); WienerNetzeSession value = session(fake, now[i]);
                try {
                    Map<String, Object> result = value.readYesterdayExample(ready(value)); owner(result); Map<String, Object> day = obj(result.get("day"));
                    check(day.get("expectedIntervals").equals(count[i]) && day.get("receivedIntervals").equals(count[i]) && day.get("missingIntervals").equals(0), "Wrong DST interval count");
                    check(Boolean.TRUE.equals(day.get("complete")) && fake.valueCalls == 2, "Incomplete pair");
                    LocalDate previous = LocalDate.parse((String) day.get("date")).minusDays(7);
                    check(previous.toString().equals(obj(result.get("referenceDay")).get("date")), "Reference used duration instead of calendar date");
                } finally { value.close(); }
            }
        });
        test("Z, colon offset and compact offset timestamps normalize to the same instants", () -> {
            for (String pattern : Arrays.asList("uuuu-MM-dd'T'HH:mm:ss'Z'", "uuuu-MM-dd'T'HH:mm:ssXXX", "uuuu-MM-dd'T'HH:mm:ssZ")) {
                Fake fake = new Fake(); fake.values = (meter, date) -> {
                    Map<String, Object> raw = raw(meter, date); DateTimeFormatter format = DateTimeFormatter.ofPattern(pattern).withZone(ZoneOffset.UTC);
                    for (Map<String, Object> row : measurements(raw)) for (String field : Arrays.asList("zeitVon", "zeitBis")) row.put(field, format.format(Instant.parse((String) row.get(field))));
                    return raw;
                };
                check(Boolean.TRUE.equals(oneRead(fake).get("ok")), "Valid offset rejected");
            }
        });
        test("invalid offsets, fractional milliseconds and malformed time or interval lengths are rejected", () -> {
            for (String text : Arrays.asList("2026-12-04T00:00:00+24:00", "2026-12-04T00:00:00+0060", "2026-12-04T00:00:00.001Z", "2026-12-04T00:00:00.000000001Z", "2026-02-30T00:00:00Z", "2026-12-04T00:00:00", "2026-12-04T24:00:00Z"))
                rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); measurements(p).get(0).put("zeitVon", text); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); Map<String, Object> row = measurements(p).get(0); row.put("zeitBis", row.get("zeitVon")); return p; });
        });
        test("WH and kWh convert explicitly while invalid units, numbers and foreign meter IDs fail", () -> {
            Fake fake = new Fake(); fake.values = (meter, date) -> {
                Map<String, Object> p = raw(meter, date); register(p).put("einheit", "kWh"); for (Map<String, Object> row : measurements(p)) row.put("messwert", 0.25); return p;
            };
            Map<String, Object> result = oneRead(fake); check(rows(obj(result.get("day")).get("intervals")).get(0).get("kwh").equals(0.25), "kWh scaled twice");
            for (Object bad : Arrays.asList(Double.NaN, Double.POSITIVE_INFINITY, -1, "250", true, Long.MAX_VALUE, 100_000_001))
                rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); measurements(p).get(0).put("messwert", bad); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); register(p).put("einheit", "W"); return p; });
            rejected((meter, date) -> raw(B, date));
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); p.put("zaehlpunktnummer", p.remove("zaehlpunkt")); return p; });
        });
        test("VAL is measured, EST stays unknown and explicit gaps or omitted readings never become zero", () -> {
            Fake fake = new Fake(); fake.values = (meter, date) -> {
                Map<String, Object> p = raw(meter, date); List<Map<String, Object>> list = measurements(p);
                list.remove(0); list.get(0).put("messwert", null); list.get(0).put("qualitaet", "GAP"); list.get(1).put("qualitaet", "EST"); return p;
            };
            Map<String, Object> day = obj(oneRead(fake).get("day")); List<Map<String, Object>> values = rows(day.get("intervals"));
            check(day.get("receivedIntervals").equals(94) && day.get("missingIntervals").equals(2) && Boolean.FALSE.equals(day.get("complete")), "Gap became measurement");
            check(values.get(0).get("quality").equals("unknown") && values.get(1).get("quality").equals("measured"), "Quality promoted");
            Fake empty = new Fake(); empty.values = (meter, date) -> Collections.emptyList(); Map<String, Object> absent = obj(oneRead(empty).get("day"));
            check(absent.get("missingIntervals").equals(96) && rows(absent.get("intervals")).isEmpty(), "Empty response invented rows");
        });
        test("Wiener quality field does not inherit metering-method semantics from L1 L2 or L3", () -> {
            for(String code:Arrays.asList("L1","L2","L3","EST","unlisted")){
                Fake fake=new Fake();fake.values=(meter,date)->{Map<String,Object> p=raw(meter,date);measurements(p).get(0).put("qualitaet",code);return p;};
                Map<String,Object> d=obj(oneRead(fake).get("day"));
                check("unknown".equals(rows(d.get("intervals")).get(0).get("quality")),"Undocumented Wiener quality code was promoted");
            }
        });
        test("duplicate import registers and conflicting duplicate readings fail instead of double counting", () -> {
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); rows(p.get("zaehlwerke")).add(new LinkedHashMap<>(register(p))); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); Map<String, Object> extra = new LinkedHashMap<>(measurements(p).get(0)); extra.put("messwert", 251); measurements(p).add(extra); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); Map<String, Object> extra = new LinkedHashMap<>(measurements(p).get(0)); extra.put("messwert", null); measurements(p).add(extra); return p; });
            Fake same = new Fake(); same.values = (meter, date) -> { Map<String, Object> p = raw(meter, date); measurements(p).add(new LinkedHashMap<>(measurements(p).get(0))); return p; };
            check(obj(oneRead(same).get("day")).get("receivedIntervals").equals(96), "Identical row counted twice");
        });
        test("disconnect revokes a late read and prevents physical overlap even across a new logical session", () -> {
            CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1); Fake fake = new Fake();
            fake.values = (meter, date) -> { started.countDown(); await(release); return raw(meter, date); };
            WienerNetzeSession value = session(fake); String token = ready(value); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(value.readYesterdayExample(token))); worker.start();
            try {
                await(started); error(value.readYesterdayExample(token), "read-in-progress");
                check(Boolean.TRUE.equals(value.disconnectExample(token).get("ok")), "Disconnect failed"); error(value.beginExample(), "read-in-progress");
                release.countDown(); join(worker); error(late.get(), "request-cancelled"); check(fake.valueCalls == 1, "Late read continued to reference");
                String fresh = owner(value.beginExample()); check(!fresh.equals(token), "Reused session"); error(value.confirmExample(token, A, true), "session-required");
                value.confirmExample(fresh, A, true); check(Boolean.TRUE.equals(value.readYesterdayExample(fresh).get("ok")), "Fresh session failed");
            } finally { release.countDown(); join(worker); value.close(); }
        });
        test("new owner cancels the previous one but its physical read remains occupied until actual return", () -> {
            CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1); Fake old = new Fake();
            old.values = (meter, date) -> { started.countDown(); await(release); return raw(meter, date); };
            WienerNetzeSession first = session(old); String token = ready(first); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(first.readYesterdayExample(token))); worker.start(); Fake fresh = new Fake(); WienerNetzeSession second = null;
            try {
                await(started); second = session(fresh); check(old.cancels == 1, "Old transport not canceled");
                error(second.beginExample(), "read-in-progress"); check(fresh.meterCalls == 0 && fresh.valueCalls == 0, "New owner overlapped old physical read");
                release.countDown(); join(worker); error(late.get(), "request-cancelled");
                error(first.confirmExample(token, A, true), "session-required"); first.close();
                String current = ready(second); check(Boolean.TRUE.equals(second.readYesterdayExample(current).get("ok")), "New owner could not proceed");
                check(old.valueCalls == 1 && old.cancels == 1, "Stale lifecycle touched current transport");
            } finally { release.countDown(); join(worker); first.close(); if (second != null) second.close(); }
        });
        test("close invalidates a blocked discovery and a subsequent owner waits for actual completion", () -> {
            CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
            WienerNetzeSession.Transport transport = new WienerNetzeSession.Transport() {
                public Object meters() throws Exception { started.countDown(); await(release); return Collections.singletonList(map("zaehlpunktnummer", A)); }
                public Object values(String meter, LocalDate date) { throw new AssertionError("Unexpected read"); }
                public void cancel() {}
            };
            WienerNetzeSession first = new WienerNetzeSession(() -> 0, transport); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(first.beginExample())); worker.start(); WienerNetzeSession second = null;
            try {
                await(started); first.close(); second = session(new Fake()); error(second.beginExample(), "read-in-progress");
                release.countDown(); join(worker); error(late.get(), "request-cancelled"); owner(second.beginExample());
            } finally { release.countDown(); join(worker); first.close(); if (second != null) second.close(); }
        });
        test("transport exceptions remain fixed and cancellation never leaks implementation text", () -> {
            Fake fake = new Fake(); fake.values = (meter, date) -> { throw new Exception("synthetic confidential implementation detail"); };
            error(oneRead(fake), "unavailable");
            WienerNetzeSession value = session(new Fake()); String token = owner(value.beginExample()); value.close(); value.close();
            error(value.readYesterdayExample(token), "session-required"); error(value.beginExample(), "unavailable");
        });
        test("returned discovery metadata cannot mutate the native selection authorization", () -> {
            Fake fake = new Fake(); fake.listing = Collections.singletonList(map("zaehlpunktnummer", A)); WienerNetzeSession value = session(fake);
            try {
                Map<String, Object> response = value.beginExample(); String token = owner(response);
                rows(response.get("meters")).get(0).put("id", B);
                error(value.confirmExample(token, B, true), "invalid-request");
                check(Boolean.TRUE.equals(value.confirmExample(token, A, true).get("ok")), "Original authorization changed");
                String fresh = owner(value.beginExample()); error(value.readYesterdayExample(token), "session-required");
                error(value.readYesterdayExample(fresh), "confirmation-required");
            } finally { value.close(); }
        });
        test("bounded register and reading lists reject oversized or competing envelope responses", () -> {
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); List<Map<String, Object>> list = rows(p.get("zaehlwerke")); for (int i = 0; i < 20; i++) list.add(map("obisCode", "other")); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); List<Map<String, Object>> list = measurements(p); while (list.size() <= 300) list.add(new LinkedHashMap<>(list.get(0))); return p; });
            rejected((meter, date) -> { Map<String, Object> p = raw(meter, date); p.put("$rootArray", Collections.emptyList()); return p; });
        });
        test("cancel completion is a global barrier so a stale cancellation cannot reach a new owner read", () -> {
            CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
            WienerNetzeSession.Transport blockingCancel = new WienerNetzeSession.Transport() {
                public Object meters() { return Collections.singletonList(map("zaehlpunktnummer", A)); }
                public Object values(String meter, LocalDate date) { return raw(meter, date); }
                public void cancel() { started.countDown(); try { await(release); } catch (Exception error) { throw new RuntimeException("synthetic-cancel-failed"); } }
            };
            WienerNetzeSession first = new WienerNetzeSession(() -> 0, blockingCancel); owner(first.beginExample());
            AtomicReference<WienerNetzeSession> middle = new AtomicReference<>(); Fake middleTransport = new Fake();
            Thread worker = new Thread(() -> middle.set(session(middleTransport))); worker.start(); WienerNetzeSession last = null;
            try {
                await(started); Fake finalTransport = new Fake(); last = session(finalTransport);
                error(last.beginExample(), "read-in-progress"); check(finalTransport.meterCalls == 0, "Read overlapped late cancel");
                release.countDown(); join(worker); error(middle.get().beginExample(), "unavailable"); owner(last.beginExample());
                first.close(); middle.get().close(); check(finalTransport.cancels == 0, "Old close canceled new transport");
            } finally { release.countDown(); join(worker); first.close(); if (middle.get() != null) middle.get().close(); if (last != null) last.close(); }
        });
        test("a late reference-day response is discarded after disconnect without reviving the completed primary day", () -> {
            CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1); Fake fake = new Fake(); int[] calls = {0};
            fake.values = (meter, date) -> { if (++calls[0] == 2) { started.countDown(); await(release); } return raw(meter, date); };
            WienerNetzeSession value = session(fake); String token = ready(value); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(value.readYesterdayExample(token))); worker.start();
            try {
                await(started); value.disconnectExample(token); error(value.beginExample(), "read-in-progress");
                release.countDown(); join(worker); error(late.get(), "request-cancelled");
                check(late.get().size() == 2 && fake.valueCalls == 2, "Late primary/reference data leaked"); owner(value.beginExample());
            } finally { release.countDown(); join(worker); value.close(); }
        });
        test("day API admits exactly the last seven Vienna dates with internal reference days seven calendar dates earlier", () -> {
            Fake fake = new Fake(); WienerNetzeSession value = session(fake); String token = ready(value);
            try {
                LocalDate yesterday = LocalDate.of(2026, 12, 4);
                for (int i = 0; i < 7; i++) {
                    String requested = yesterday.minusDays(i).toString(); Map<String, Object> result = value.readDayExample(token, requested); owner(result);
                    check(obj(result.get("day")).get("date").equals(requested), "Date selection ignored");
                    check(obj(result.get("referenceDay")).get("date").equals(yesterday.minusDays(i + 7).toString()), "Incorrect reference date");
                    check(Boolean.TRUE.equals(obj(result.get("day")).get("demo")), "Day lost example marker");
                }
                int calls = fake.valueCalls;
                for (String invalidDate : Arrays.asList(null, "", "2026-12-05", "2026-11-27", "2026-12-4", "2026-12-04T00:00:00Z", " 2026-12-04", "2026-02-30", "2026-12-04?url=other", "+2026-12-04")) error(value.readDayExample(token, invalidDate), "invalid-request");
                check(fake.valueCalls == calls, "Invalid date reached transport");
            } finally { value.close(); }
        });
        test("selected date window uses Vienna midnight and retains DST and leap-day validation", () -> {
            String[] now = {"2026-03-29T22:30:00Z", "2026-10-25T23:30:00Z", "2024-03-01T12:00:00Z"};
            String[] dates = {"2026-03-29", "2026-10-25", "2024-02-29"}; int[] count = {92, 100, 96};
            for (int i = 0; i < now.length; i++) {
                WienerNetzeSession value = session(new Fake(), now[i]); String token = ready(value);
                try { Map<String, Object> response = value.readDayExample(token, dates[i]); owner(response); check(obj(response.get("day")).get("expectedIntervals").equals(count[i]), "Selected DST/leap day incorrect"); }
                finally { value.close(); }
            }
        });
        test("legacy RAM sessions read dates without a vault but cannot mutate an access store", () -> {
            WienerNetzeSession value = session(new Fake()); String token = ready(value);
            try {
                access(value.accessStatusExample(token), token, A, "absent");
                error(value.saveAccessExample(token, false), "confirmation-required");
                error(value.saveAccessExample(token, true), "access-storage-unavailable");
                error(value.rotateAccessExample(token, true), "access-storage-unavailable");
                error(value.clearAccessExample(token, true), "access-storage-unavailable");
                owner(value.readDayExample(token, "2026-12-04"));
            } finally { value.close(); }
        });
        test("access status and mutations require the current explicitly confirmed meter and return metadata only", () -> {
            AccessMemory memory = new AccessMemory(); WienerNetzeSession value = session(new Fake(), new Access(memory.open()));
            try {
                error(value.accessStatusExample(null), "session-required"); String token = owner(value.beginExample());
                error(value.accessStatusExample(token), "confirmation-required"); error(value.saveAccessExample(token, true), "confirmation-required");
                value.confirmExample(token, A, true);
                error(value.saveAccessExample(token, false), "confirmation-required"); error(value.rotateAccessExample(token, false), "confirmation-required"); error(value.clearAccessExample(token, false), "confirmation-required");
                check(memory.reads == 0 && memory.writes == 0 && memory.keys.isEmpty(), "Unconfirmed access touched storage");
                access(value.accessStatusExample(token), token, A, "absent"); access(value.saveAccessExample(token, true), token, A, "ready");
                byte[] original = memory.ciphertext.clone(); String key = memory.keys.keySet().iterator().next();
                access(value.saveAccessExample(token, true), token, A, "ready"); check(memory.writes == 1, "Idempotent save rewrote credentials");
                access(value.rotateAccessExample(token, true), token, A, "ready");
                check(memory.writes == 2 && memory.keys.size() == 1 && !memory.keys.containsKey(key) && !Arrays.equals(original, memory.ciphertext), "Rotation did not replace example material");
                access(value.clearAccessExample(token, true), token, A, "absent"); check(memory.ciphertext == null && memory.keys.isEmpty(), "Explicit clear left owned material");
                error(value.rotateAccessExample(token, true), "invalid-request");
            } finally { value.close(); }
        });
        test("an absent vault permits RAM reads without creating a key or ciphertext", () -> {
            AccessMemory memory = new AccessMemory(); Fake fake = new Fake(); WienerNetzeSession value = session(fake, new Access(memory.open()));
            try { owner(value.readDayExample(ready(value), "2026-12-04")); check(memory.ciphertext == null && memory.keys.isEmpty() && memory.writes == 0 && fake.valueCalls == 2, "Read provisioned stored access"); }
            finally { value.close(); }
        });
        test("Activity close retains saved access and a different selected meter blocks the fake transport", () -> {
            AccessMemory memory = new AccessMemory(); WienerNetzeSession first = session(new Fake(), new Access(memory.open())); String old = ready(first);
            access(first.saveAccessExample(old, true), old, A, "ready"); byte[] saved = memory.ciphertext.clone(); first.close();
            check(Arrays.equals(saved, memory.ciphertext) && memory.keys.size() == 1, "Close deleted saved example access");
            Fake fake = new Fake(); WienerNetzeSession second = session(fake, new Access(memory.open()));
            try {
                String token = owner(second.beginExample()); second.confirmExample(token, B, true);
                access(second.accessStatusExample(token), token, B, "different-meter");
                error(second.readDayExample(token, "2026-12-04"), "access-mismatch"); error(second.saveAccessExample(token, true), "access-mismatch"); error(second.rotateAccessExample(token, true), "access-mismatch");
                check(fake.valueCalls == 0, "Wrong-meter access reached transport"); access(second.clearAccessExample(token, true), token, B, "absent"); owner(second.readDayExample(token, "2026-12-04"));
            } finally { second.close(); }
        });
        test("tampered or lost-key access fails closed before transport and explicit access clear recovers", () -> {
            for (boolean loseKey : Arrays.asList(false, true)) {
                AccessMemory memory = new AccessMemory(); Fake fake = new Fake(); WienerNetzeSession value = session(fake, new Access(memory.open())); String token = ready(value);
                try {
                    value.saveAccessExample(token, true); if (loseKey) memory.keys.clear(); else memory.ciphertext[memory.ciphertext.length - 1] ^= 1;
                    error(value.accessStatusExample(token), "access-storage-unavailable"); error(value.readDayExample(token, "2026-12-04"), "access-storage-unavailable"); check(fake.valueCalls == 0, "Damaged access reached transport");
                    access(value.clearAccessExample(token, true), token, A, "absent"); owner(value.readDayExample(token, "2026-12-04"));
                } finally { value.close(); }
            }
        });
        test("disconnect during a dispatched access write returns cancellation and serializes the next meter session", () -> {
            AccessMemory memory = new AccessMemory(); memory.writeStarted = new CountDownLatch(1); memory.writeContinue = new CountDownLatch(1);
            WienerNetzeSession value = session(new Fake(), new Access(memory.open())); String token = ready(value); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(value.saveAccessExample(token, true))); worker.start();
            try {
                await(memory.writeStarted); error(value.confirmExample(token, B, true), "read-in-progress"); error(value.readDayExample(token, "2026-12-04"), "read-in-progress");
                value.disconnectExample(token); error(value.beginExample(), "read-in-progress"); memory.writeContinue.countDown(); join(worker); error(late.get(), "request-cancelled");
                String fresh = owner(value.beginExample()); value.confirmExample(fresh, B, true); access(value.accessStatusExample(fresh), fresh, B, "different-meter");
                error(value.readDayExample(fresh, "2026-12-04"), "access-mismatch");
            } finally { memory.writeContinue.countDown(); join(worker); value.close(); }
        });
        test("close before a waiting vault mutation dispatch prevents writes and old success publication", () -> {
            AccessMemory memory = new AccessMemory(); CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
            Access access = new Access(memory.open()) { @Override public void saveExample(String meter) throws Exception { started.countDown(); await(release); super.saveExample(meter); } };
            WienerNetzeSession value = session(new Fake(), access); String token = ready(value); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(value.saveAccessExample(token, true))); worker.start(); WienerNetzeSession next = null;
            try {
                await(started); value.close(); next = session(new Fake(), new Access(memory.open())); error(next.beginExample(), "read-in-progress");
                release.countDown(); join(worker); error(late.get(), "request-cancelled"); check(memory.writes == 0 && memory.keys.isEmpty(), "Closed waiting operation wrote access"); owner(next.beginExample());
            } finally { release.countDown(); join(worker); value.close(); if (next != null) next.close(); }
        });
        test("close overlapping already dispatched I/O retains committed material but reports no stale success", () -> {
            AccessMemory memory = new AccessMemory(); memory.writeStarted = new CountDownLatch(1); memory.writeContinue = new CountDownLatch(1);
            WienerNetzeSession value = session(new Fake(), new Access(memory.open())); String token = ready(value); AtomicReference<Map<String, Object>> late = new AtomicReference<>();
            Thread worker = new Thread(() -> late.set(value.saveAccessExample(token, true))); worker.start(); WienerNetzeSession next = null;
            try {
                await(memory.writeStarted); value.close(); next = session(new Fake(), new Access(memory.open())); error(next.beginExample(), "read-in-progress");
                memory.writeContinue.countDown(); join(worker); error(late.get(), "request-cancelled");
                check(memory.ciphertext != null && memory.keys.size() == 1, "Overlapping commit was unsafely rolled back"); String fresh = ready(next); access(next.accessStatusExample(fresh), fresh, A, "ready");
            } finally { memory.writeContinue.countDown(); join(worker); value.close(); if (next != null) next.close(); }
        });
        System.out.println(passed + " Wiener Netze example session host-JVM tests passed; no Android runtime, network or real provider was used.");
    }
}
