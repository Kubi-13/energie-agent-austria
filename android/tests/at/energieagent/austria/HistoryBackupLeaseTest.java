package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/** Local synthetic stores only. Android encryption and JSON have separate device checks. */
public final class HistoryBackupLeaseTest {
    private static final String A = ExampleHistory.FIRST_METER, B = ExampleHistory.SECOND_METER;
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final long NOW = Instant.parse("2026-12-05T12:00:00Z").toEpochMilli();
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void test(String name, Action action) throws Exception {
        action.run();
        passed++;
        System.out.println("PASS " + name);
    }
    private static void error(String expected, Action action) throws Exception {
        try { action.run(); throw new AssertionError("Expected fixed backup error"); }
        catch (HistoryBackupLease.BackupException error) {
            check(expected.equals(error.code()), "Unexpected error: " + error.code());
            check(error.getCause() == null && !error.getMessage().contains("PRIVATE"), "Diagnostic escaped");
        }
    }
    private static Map<String,Object> map(Object... fields) {
        Map<String,Object> result = new LinkedHashMap<>();
        for (int i = 0; i < fields.length; i += 2) result.put((String) fields[i], fields[i + 1]);
        return result;
    }
    @SuppressWarnings("unchecked") private static Map<String,Object> obj(Object value) { return (Map<String,Object>) value; }
    @SuppressWarnings("unchecked") private static List<Map<String,Object>> list(Object value) { return (List<Map<String,Object>>) value; }
    private static Map<String,Object> day(LocalDate date, double energy) {
        long start = date.atStartOfDay(VIENNA).toInstant().toEpochMilli();
        long end = date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        List<Map<String,Object>> rows = new ArrayList<>();
        for (long time = start; time < end; time += 900000L) {
            rows.add(map("start", time, "end", time + 900000L, "kwh", energy, "quality", "measured"));
        }
        return map("date", date.toString(), "timeZone", "Europe/Vienna", "start", start, "end", end,
            "expectedIntervals", rows.size(), "intervals", rows, "receivedIntervals", rows.size(),
            "missingIntervals", 0, "complete", true, "demo", true);
    }
    private static Map<String,Object> pair(LocalDate date, double energy) {
        return map("day", day(date, energy), "referenceDay", day(date.minusDays(7), energy));
    }
    private static Map<String,Object> portable(String meter, LocalDate... dates) {
        List<Map<String,Object>> pairs = new ArrayList<>();
        for (LocalDate date : dates) pairs.add(pair(date, 0.25));
        return map("version", 1, "mode", "example", "retentionDays", 30, "meterId", meter, "pairs", pairs);
    }
    private static final class Store implements ExampleHistory.Store {
        ExampleHistory.State value;
        int reads, writes, removes;
        boolean corrupt, failBeforeWrite, failAfterWrite;
        Runnable beforeRead, afterWrite;
        @Override public ExampleHistory.State read() throws Exception {
            reads++;
            if (beforeRead != null) beforeRead.run();
            if (corrupt) throw new Exception("PRIVATE-storage");
            return value == null ? null : ExampleHistory.State.fromMap(value.toMap());
        }
        @Override public void write(ExampleHistory.State state) throws Exception {
            writes++;
            if (failBeforeWrite) throw new Exception("PRIVATE-before");
            value = ExampleHistory.State.fromMap(state.toMap());
            if (afterWrite != null) afterWrite.run();
            if (failAfterWrite) throw new Exception("PRIVATE-after");
        }
        @Override public void remove() { removes++; value = null; }
    }
    private static final class Fixture {
        long now = NOW;
        int fetches;
        final Store store = new Store();
        final ExampleHistory engine;
        Fixture() { this(ExampleScenario.WIEN); }
        Fixture(ExampleScenario scenario) { engine = new ExampleHistory(store, (meter, date) -> {
            fetches++;
            return pair(date, 0.25);
        }, () -> now,scenario); }
        LocalDate today() { return Instant.ofEpochMilli(now).atZone(VIENNA).toLocalDate(); }
        HistoryBackupLease lease() { return new HistoryBackupLease(engine); }
        void filled() throws Exception { engine.enable(A, true); engine.run(true, false, () -> false); }
    }
    private static String revision(Map<String,Object> metadata) { return (String) metadata.get("revision"); }
    private static void count(Map<String,Object> metadata, int imported, int skipped, int total, int expired) {
        check(((Number) metadata.get("imported")).intValue() == imported, "Imported count");
        check(((Number) metadata.get("skipped")).intValue() == skipped, "Skipped count");
        check(((Number) metadata.get("total")).intValue() == total, "Total count");
        check(((Number) metadata.get("expired")).intValue() == expired, "Expired count");
        check(revision(metadata).matches("[0-9a-f]{64}"), "Opaque revision missing");
        check(metadata.keySet().equals(new java.util.HashSet<>(Arrays.asList("revision", "imported", "skipped", "total", "expired", "alreadyPresent", "paused", "meterLabel"))), "Unexpected metadata");
        check("…567890".equals(metadata.get("meterLabel")) || "…567891".equals(metadata.get("meterLabel")), "Meter was not masked");
    }
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(5, TimeUnit.SECONDS), "Fixture timeout"); }
    public static void main(String[] args) throws Exception {
        test("constructor and unconfirmed restore do not read or create any record", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            check(f.store.reads == 0 && f.store.writes == 0, "Constructor touched storage");
            error("confirmation-required", () -> lease.restore(portable(A, f.today().minusDays(1)), "0", false));
            error("history-backup-target-changed", () -> lease.restore(portable(A, f.today().minusDays(1)), new String(new char[64]).replace('\0', '0'), true));
            check(f.store.reads == 0, "Unconfirmed action read storage");
            check(lease.snapshot().history == null && f.store.writes == 0, "Absent snapshot created state");
        });
        test("export excludes runtime and does not pause, fetch or mutate an enabled history", () -> {
            Fixture f = new Fixture();
            f.filled();
            Map<String,Object> before = f.store.value.toMap();
            int writes = f.store.writes, fetches = f.fetches;
            ExampleHistory.BackupSnapshot result = f.lease().snapshot();
            check(result.history.keySet().equals(new java.util.HashSet<>(Arrays.asList("version", "mode", "retentionDays", "meterId", "pairs"))), "Runtime exported");
            check(result.revision.matches("[0-9a-f]{64}") && list(result.history.get("pairs")).size() == 7, "Incomplete snapshot");
            list(result.history.get("pairs")).clear();
            check(before.equals(f.store.value.toMap()) && f.store.writes == writes && f.fetches == fetches, "Export changed source");
        });
        test("fresh import is explicitly confirmed, paused, local and idempotent", () -> {
            Fixture f = new Fixture();
            Map<String,Object> input = portable(A, f.today().minusDays(1), f.today().minusDays(2));
            HistoryBackupLease lease = f.lease();
            Map<String,Object> plan = lease.planRestore(input);
            count(plan, 2, 0, 2, 0);
            check(f.store.value == null && f.store.writes == 0, "Plan wrote state");
            String firstRevision = revision(plan);
            error("confirmation-required", () -> lease.restore(input, firstRevision, false));
            Map<String,Object> result = lease.restore(input, revision(plan), true);
            count(result, 2, 0, 2, 0);
            ExampleHistory.State restored = f.store.value;
            check(!restored.enabled && restored.status.equals("paused") && restored.failureCount == 0
                && restored.lastAttemptAt == null && restored.lastSuccessAt == null && restored.nextAttemptAt == null, "Runtime authority was restored");
            check(restored.generation.matches("[0-9a-f]{32}") && !restored.generation.matches("0{32}") && f.fetches == 0, "Generation/source invalid");
            int writes = f.store.writes;
            plan = lease.planRestore(input);
            count(plan, 0, 2, 2, 0);
            result = lease.restore(input, revision(plan), true);
            check(Boolean.TRUE.equals(result.get("alreadyPresent")) && Boolean.TRUE.equals(result.get("paused")) && f.store.writes == writes, "Duplicate wrote state");
            check(revision(result).equals(revision(plan)), "No-op changed revision");
        });
        test("exact duplicate preserves existing automatic consent and runtime", () -> {
            Fixture f = new Fixture();
            f.filled();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = lease.snapshot().history;
            Map<String,Object> before = f.store.value.toMap();
            int writes = f.store.writes;
            Map<String,Object> plan = lease.planRestore(input);
            count(plan, 0, 7, 7, 0);
            Map<String,Object> result = lease.restore(input, revision(plan), true);
            check(Boolean.FALSE.equals(result.get("paused")) && before.equals(f.store.value.toMap()) && f.store.writes == writes, "Duplicate changed consent/runtime");
        });
        test("different meter, nonidentical data and enabled-empty target are conflicts without writes", () -> {
            Fixture f = new Fixture();
            f.engine.enable(A, true);
            HistoryBackupLease lease = f.lease();
            int writes = f.store.writes;
            error("history-backup-conflict", () -> lease.planRestore(portable(A, f.today().minusDays(1))));
            check(f.store.writes == writes, "Enabled-empty was replaced");
            f.engine.run(true, false, () -> false);
            writes = f.store.writes;
            error("history-backup-conflict", () -> lease.planRestore(portable(B, f.today().minusDays(1))));
            error("history-backup-conflict", () -> lease.planRestore(portable(A, f.today().minusDays(2))));
            check(f.store.writes == writes, "Conflict changed target");
        });
        test("paused empty target permits import but expired input never enables or clears anything", () -> {
            Fixture f = new Fixture();
            f.engine.enable(B, true);
            f.engine.pause(B);
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1));
            Map<String,Object> plan = lease.planRestore(input);
            lease.restore(input, revision(plan), true);
            check(f.store.value.meterId.equals(A) && !f.store.value.enabled, "Paused empty did not import");
            Map<String,Object> expired = portable(B, f.today().minusDays(40));
            int writes = f.store.writes;
            Map<String,Object> before = f.store.value.toMap();
            plan = lease.planRestore(expired);
            count(plan, 0, 0, 0, 1);
            Map<String,Object> result = lease.restore(expired, revision(plan), true);
            check(Boolean.FALSE.equals(result.get("alreadyPresent")) && f.store.writes == writes && before.equals(f.store.value.toMap()), "Expired import changed target");
        });
        test("thirty-day retention drops old primary days and old comparison values transparently", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1), f.today().minusDays(24), f.today().minusDays(30), f.today().minusDays(31));
            Map<String,Object> plan = lease.planRestore(input);
            count(plan, 3, 0, 3, 1);
            lease.restore(input, revision(plan), true);
            check(f.store.value.pairs.size() == 3 && f.store.value.pairs.get(1).get("referenceDay") == null && f.store.value.pairs.get(2).get("referenceDay") == null, "References exceeded retention");
        });
        test("strict foreign, secret, duplicate, inconsistent, future and missing-reference records fail closed", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> extra = portable(A, f.today().minusDays(1));
            extra.put("clientSecret", "PRIVATE");
            error("invalid-request", () -> lease.planRestore(extra));
            Map<String,Object> foreign = portable(A, f.today().minusDays(1));
            foreign.put("mode", "personal");
            error("invalid-request", () -> lease.planRestore(foreign));
            Map<String,Object> unknown = portable("AT0000000000000000000000000000000", f.today().minusDays(1));
            error("invalid-request", () -> lease.planRestore(unknown));
            Map<String,Object> duplicate = portable(A, f.today().minusDays(1), f.today().minusDays(1));
            error("invalid-request", () -> lease.planRestore(duplicate));
            Map<String,Object> conflict = portable(A, f.today().minusDays(1), f.today().minusDays(8));
            list(obj(list(conflict.get("pairs")).get(1).get("day")).get("intervals")).get(0).put("kwh", 0.5);
            error("invalid-request", () -> lease.planRestore(conflict));
            error("invalid-request", () -> lease.planRestore(portable(A, f.today())));
            Map<String,Object> missing = portable(A, f.today().minusDays(1));
            list(missing.get("pairs")).get(0).put("referenceDay", null);
            error("invalid-request", () -> lease.planRestore(missing));
            Map<String,Object> over = portable(A);
            for (int i = 1; i <= 31; i++) list(over.get("pairs")).add(pair(f.today().minusDays(i), 0.25));
            error("invalid-request", () -> lease.planRestore(over));
            check(f.store.writes == 0 && f.store.value == null, "Invalid payload wrote state");
        });
        test("payload and destination changes invalidate an existing preview, including empty ABA", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1), f.today().minusDays(40));
            Map<String,Object> plan = lease.planRestore(input);
            Map<String,Object> changed = portable(A, f.today().minusDays(1), f.today().minusDays(41));
            error("history-backup-target-changed", () -> lease.restore(changed, revision(plan), true));
            Map<String,Object> second = lease.planRestore(input);
            f.engine.enable(A, true);
            f.engine.clear();
            error("history-backup-target-changed", () -> lease.restore(input, revision(second), true));
            check(f.store.value == null && f.store.writes == 1, "ABA restore resurrected data");
            Map<String,Object> third = lease.planRestore(input);
            f.engine.enable(A, true);
            error("history-backup-target-changed", () -> lease.restore(input, revision(third), true));
        });
        test("pause and a background-equivalent commit invalidate a duplicate preview without restoring authority", () -> {
            for (boolean pause : Arrays.asList(false, true)) {
                Fixture f = new Fixture();
                f.filled();
                HistoryBackupLease lease = f.lease();
                Map<String,Object> input = lease.snapshot().history;
                Map<String,Object> plan = lease.planRestore(input);
                if (pause) f.engine.pause(A);
                else {
                    f.now += 1000;
                    f.engine.run(true, true, () -> false);
                }
                int writes = f.store.writes;
                Map<String,Object> before = f.store.value.toMap();
                error("history-backup-target-changed", () -> lease.restore(input, revision(plan), true));
                check(writes == f.store.writes && before.equals(f.store.value.toMap()), "Stale duplicate replaced runtime state");
            }
        });
        test("previewing an expired conflicting target is read-only", () -> {
            Fixture f = new Fixture();
            f.filled();
            f.now += 28 * 86400000L;
            HistoryBackupLease lease = f.lease();
            int writes = f.store.writes;
            Map<String,Object> before = f.store.value.toMap();
            error("history-backup-conflict", () -> lease.planRestore(portable(B, f.today().minusDays(1))));
            check(writes == f.store.writes && before.equals(f.store.value.toMap()), "Conflict silently pruned or replaced target");
        });
        test("plan expires at five minutes, clock rollback and Vienna midnight without target writes", () -> {
            for (int scenario = 0; scenario < 3; scenario++) {
                Fixture f = new Fixture();
                if (scenario == 2) f.now = Instant.parse("2026-12-05T22:59:00Z").toEpochMilli();
                HistoryBackupLease lease = f.lease();
                Map<String,Object> input = portable(A, f.today().minusDays(1));
                Map<String,Object> plan = lease.planRestore(input);
                f.now += scenario == 0 ? 300001L : scenario == 1 ? -1L : 120000L;
                error("history-backup-target-changed", () -> lease.restore(input, revision(plan), true));
                check(f.store.writes == 0 && f.store.value == null, "Stale plan wrote state");
            }
        });
        test("clock changes during target read cannot acknowledge expired duplicate or empty plans", () -> {
            Fixture f = new Fixture();
            f.filled();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = lease.snapshot().history;
            Map<String,Object> plan = lease.planRestore(input);
            int writes = f.store.writes;
            AtomicBoolean once = new AtomicBoolean();
            f.store.beforeRead = () -> { if (once.compareAndSet(false, true)) f.now += 300001L; };
            error("history-backup-target-changed", () -> lease.restore(input, revision(plan), true));
            check(f.store.writes == writes, "Expired duplicate mutated target");
        });
        test("lease replacement and close reject pending preview and restore without touching source", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease old = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1));
            Map<String,Object> plan = old.planRestore(input);
            HistoryBackupLease next = f.lease();
            error("request-cancelled", () -> old.restore(input, revision(plan), true));
            error("request-cancelled", old::snapshot);
            next.close();
            error("request-cancelled", () -> next.planRestore(input));
            check(f.store.writes == 0 && f.fetches == 0, "Revoked lease changed data");
        });
        test("close during blocked target read prevents late restore and any retention writes", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1));
            Map<String,Object> plan = lease.planRestore(input);
            CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
            AtomicBoolean once = new AtomicBoolean();
            AtomicReference<Throwable> issue = new AtomicReference<>();
            f.store.beforeRead = () -> {
                if (once.compareAndSet(false, true)) {
                    entered.countDown();
                    try { await(release); } catch (Exception error) { throw new RuntimeException(error); }
                }
            };
            Thread worker = new Thread(() -> {
                try { lease.restore(input, revision(plan), true); } catch (Throwable error) { issue.set(error); }
            });
            worker.start();
            await(entered);
            lease.close();
            release.countDown();
            worker.join(5000);
            check(!worker.isAlive() && issue.get() instanceof HistoryBackupLease.BackupException
                && ((HistoryBackupLease.BackupException) issue.get()).code().equals("request-cancelled"), "Late restore acknowledged");
            check(f.store.writes == 0 && f.store.value == null, "Late restore committed before dispatch");
        });
        test("already dispatched atomic commit may remain but a closed lease never acknowledges it", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            Map<String,Object> input = portable(A, f.today().minusDays(1));
            Map<String,Object> plan = lease.planRestore(input);
            f.store.afterWrite = lease::close;
            error("request-cancelled", () -> lease.restore(input, revision(plan), true));
            check(f.store.value != null && !f.store.value.enabled && f.store.writes == 1, "Unsafe rollback of dispatched commit");
        });
        test("corrupt storage and ambiguous writes never report success or erase a target", () -> {
            Fixture f = new Fixture();
            HistoryBackupLease lease = f.lease();
            f.store.corrupt = true;
            error("history-backup-unavailable", lease::snapshot);
            error("history-backup-unavailable", () -> lease.planRestore(portable(A, f.today().minusDays(1))));
            check(f.store.writes == 0 && f.store.removes == 0, "Corruption was erased");
            f.store.corrupt = false;
            Map<String,Object> input = portable(A, f.today().minusDays(1));
            Map<String,Object> plan = lease.planRestore(input);
            f.store.failAfterWrite = true;
            error("history-backup-unavailable", () -> lease.restore(input, revision(plan), true));
            check(f.store.value != null && !f.store.value.enabled && f.store.removes == 0, "Ambiguous commit rolled back");
        });
        test("DST quarters, partial quality, zero normalization and cloned input survive portable transfer", () -> {
            for (String date : Arrays.asList("2026-03-29", "2026-10-25")) {
                Fixture f = new Fixture();
                LocalDate measured = LocalDate.parse(date);
                f.now = measured.plusDays(1).atTime(12, 0).atZone(VIENNA).toInstant().toEpochMilli();
                HistoryBackupLease lease = f.lease();
                Map<String,Object> input = portable(A, measured);
                Map<String,Object> primary = obj(list(input.get("pairs")).get(0).get("day"));
                List<Map<String,Object>> quarters = list(primary.get("intervals"));
                int expected = quarters.size();
                quarters.get(0).put("kwh", -0.0);
                quarters.get(0).put("quality", "unknown");
                quarters.remove(quarters.size() - 1);
                primary.put("receivedIntervals", quarters.size());
                primary.put("missingIntervals", 1);
                primary.put("complete", false);
                Map<String,Object> plan = lease.planRestore(input);
                lease.restore(input, revision(plan), true);
                Map<String,Object> actual = obj(list(f.store.value.toMap().get("pairs")).get(0).get("day"));
                check(expected == (date.contains("03-29") ? 92 : 100), "DST fixture invalid");
                check(((Number) actual.get("receivedIntervals")).intValue() == expected - 1 && Boolean.FALSE.equals(actual.get("complete")), "Partial was filled");
                double zero = ((Number) list(actual.get("intervals")).get(0).get("kwh")).doubleValue();
                check(Double.doubleToLongBits(zero) == Double.doubleToLongBits(0.0), "Noncanonical negative zero");
                quarters.clear();
                check(list(obj(list(f.store.value.toMap().get("pairs")).get(0).get("day")).get("intervals")).size() == expected - 1, "Input aliases target");
            }
        });
        test("scope rejects foreign portable before opening even a corrupt target; other scope lease stays active", () -> {
            Fixture w = new Fixture(), n = new Fixture(ExampleScenario.NETZ_NOE);
            HistoryBackupLease wl=w.lease(), nl=n.lease();
            w.store.corrupt=true;n.store.corrupt=true;
            String nm=ExampleScenario.NETZ_NOE.meters().get(0);
            error("invalid-request",()->wl.planRestore(portable(nm,w.today().minusDays(1))));
            error("invalid-request",()->nl.planRestore(portable(A,n.today().minusDays(1))));
            check(w.store.reads==0&&n.store.reads==0&&w.store.writes==0&&n.store.writes==0,"Foreign scope touched target");
            w.store.corrupt=false;n.store.corrupt=false;
            check(wl.snapshot().history==null&&nl.snapshot().history==null,"Other scenario revoked lease");
            wl.close();nl.close();
        });
        test("Noe restore remains paused and Wiener owner replacement cannot close its pending preview", () -> {
            Fixture w = new Fixture(), n = new Fixture(ExampleScenario.NETZ_NOE);
            HistoryBackupLease wl=w.lease(), nl=n.lease();
            String nm=ExampleScenario.NETZ_NOE.meters().get(0);
            Map<String,Object> input=portable(nm,n.today().minusDays(1)), plan=nl.planRestore(input);
            HistoryBackupLease newerW=w.lease();
            Map<String,Object> result=nl.restore(input,revision(plan),true);
            check(Boolean.TRUE.equals(result.get("paused"))&&n.store.value!=null&&!n.store.value.enabled,"Noe restore enabled jobs");
            check(nm.equals(n.store.value.meterId)&&w.store.reads==0&&w.store.writes==0,"Noe entered Wiener scope");
            check(newerW.snapshot().history==null,"Wiener scope changed");
            nl.close();newerW.close();wl.close();
        });
        test("portable hash and scenario remain bound between preview and commit", () -> {
            Fixture w = new Fixture(), n = new Fixture(ExampleScenario.NETZ_NOE);
            HistoryBackupLease wl=w.lease(), nl=n.lease();
            String nm=ExampleScenario.NETZ_NOE.meters().get(0);
            Map<String,Object> wi=portable(A,w.today().minusDays(1)), ni=portable(nm,n.today().minusDays(1));
            Map<String,Object> wp=wl.planRestore(wi),np=nl.planRestore(ni);
            int wr=w.store.reads,nr=n.store.reads;
            error("invalid-request",()->wl.restore(ni,revision(wp),true));
            error("invalid-request",()->nl.restore(wi,revision(np),true));
            check(w.store.reads==wr&&n.store.reads==nr&&w.store.writes==0&&n.store.writes==0,"Cross-scope commit touched storage");
            wl.close();nl.close();
        });
        test("Noe corrupt target remains unchanged and an expired preview never writes", () -> {
            Fixture n=new Fixture(ExampleScenario.NETZ_NOE);
            HistoryBackupLease lease=n.lease();
            String nm=ExampleScenario.NETZ_NOE.meters().get(0);
            Map<String,Object> input=portable(nm,n.today().minusDays(1));
            n.store.corrupt=true;
            error("history-backup-unavailable",()->lease.planRestore(input));
            check(n.store.writes==0&&n.store.removes==0,"Corrupt Noe target changed");
            n.store.corrupt=false;
            Map<String,Object> plan=lease.planRestore(input);
            n.now+=300000;
            error("history-backup-target-changed",()->lease.restore(input,revision(plan),true));
            check(n.store.writes==0&&n.store.value==null,"Expired Noe preview wrote target");
            lease.close();
        });
        System.out.println("HistoryBackupLease: " + passed + " checks passed; synthetic JVM stores only.");
    }
}
