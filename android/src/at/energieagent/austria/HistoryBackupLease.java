package at.energieagent.austria;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/** Local EXAMPLE-only export/restore authority. It never owns the engine or its job. */
public final class HistoryBackupLease {
    private static final ConcurrentHashMap<ExampleScenario,HistoryBackupLease> OWNERS = new ConcurrentHashMap<>();
    private final ExampleHistory engine;
    private final ExampleScenario scenario;
    private final AtomicLong epoch = new AtomicLong();
    private final AtomicReference<Plan> pending = new AtomicReference<>();
    private volatile boolean active = true;

    public static final class BackupException extends Exception {
        private final String code;
        private BackupException(String code) {
            super("Die Beispielsicherung konnte nicht sicher verarbeitet werden.");
            this.code = code;
        }
        public String code() { return code; }
    }
    private static final class Plan {
        final long epoch, createdAt;
        final String payloadHash, revision;
        final ExampleScenario scenario;
        Plan(long epoch, long createdAt, String payloadHash, String revision, ExampleScenario scenario) {
            this.epoch = epoch;
            this.createdAt = createdAt;
            this.payloadHash = payloadHash;
            this.revision = revision;
            this.scenario = scenario;
        }
    }
    public HistoryBackupLease(ExampleHistory engine) {
        if (engine == null) throw new IllegalArgumentException("Beispielverlauf fehlt.");
        this.engine = engine;
        scenario = engine.scenario();
        if (scenario == null) throw new IllegalArgumentException("Beispielverlauf fehlt.");
        HistoryBackupLease previous = OWNERS.put(scenario,this);
        if (previous != null) previous.close();
    }
    private boolean cancelled(long expectedEpoch) {
        return !active || OWNERS.get(scenario) != this || epoch.get() != expectedEpoch;
    }
    private void check(long expectedEpoch) throws BackupException {
        if (cancelled(expectedEpoch)) throw new BackupException("request-cancelled");
    }
    private boolean expired(Plan plan) {
        try { long now=engine.backupNow();return now<plan.createdAt||now-plan.createdAt>=300000L; }
        catch(Exception error) { return true; }
    }
    private static BackupException mapped(Exception error) {
        if (error instanceof BackupException) return (BackupException) error;
        if (error instanceof ExampleHistory.HistoryException) {
            String code = ((ExampleHistory.HistoryException) error).code();
            if (code.equals("history-backup-target-changed") || code.equals("history-backup-conflict")
                || code.equals("invalid-request") || code.equals("request-cancelled")) {
                return new BackupException(code);
            }
        }
        return new BackupException("history-backup-unavailable");
    }
    public ExampleHistory.BackupSnapshot snapshot() throws BackupException {
        long operation = epoch.get();
        check(operation);
        try {
            ExampleHistory.BackupSnapshot result = engine.backupSnapshot(() -> cancelled(operation));
            check(operation);
            return result;
        } catch (Exception error) { throw mapped(error); }
    }
    public Map<String,Object> planRestore(Map<String,Object> portable) throws BackupException {
        final long operation;
        synchronized (this) {
            operation = epoch.incrementAndGet();
            pending.set(null);
        }
        check(operation);
        try {
            Map<String,Object> canonical = ExampleHistory.normalizePortable(portable);
            engine.requireMeterScope((String)canonical.get("meterId"));
            String hash = ExampleHistory.portableHash(canonical);
            long createdAt = engine.backupNow();
            Map<String,Object> result = engine.planPortableRestore(canonical, createdAt, () -> cancelled(operation));
            Plan plan = new Plan(operation, createdAt, hash, (String) result.get("revision"),scenario);
            synchronized (this) {
                check(operation);
                pending.set(plan);
            }
            return new LinkedHashMap<>(result);
        } catch (Exception error) { throw mapped(error); }
    }
    public Map<String,Object> restore(Map<String,Object> portable, String expectedRevision, boolean confirmed) throws BackupException {
        long operation = epoch.get();
        check(operation);
        if (!confirmed) throw new BackupException("confirmation-required");
        if (expectedRevision == null || !expectedRevision.matches("[0-9a-f]{64}")) {
            throw new BackupException("invalid-request");
        }
        try {
            Plan plan = pending.get();
            if (plan == null || plan.epoch != operation || plan.scenario != scenario || !expectedRevision.equals(plan.revision)) {
                throw new BackupException("history-backup-target-changed");
            }
            if (expired(plan)) throw new BackupException("history-backup-target-changed");
            Map<String,Object> canonical = ExampleHistory.normalizePortable(portable);
            engine.requireMeterScope((String)canonical.get("meterId"));
            if (!plan.payloadHash.equals(ExampleHistory.portableHash(canonical)) || !pending.compareAndSet(plan, null)) {
                throw new BackupException("history-backup-target-changed");
            }
            check(operation);
            final Map<String,Object> result;
            try { result = engine.restorePortable(canonical, expectedRevision, plan.createdAt, () -> cancelled(operation)||expired(plan)); }
            catch(Exception error) {
                if(!cancelled(operation)&&expired(plan))throw new BackupException("history-backup-target-changed");
                throw error;
            }
            check(operation);
            if (expired(plan)) throw new BackupException("history-backup-target-changed");
            return new LinkedHashMap<>(result);
        } catch (Exception error) { throw mapped(error); }
    }
    public synchronized void close() {
        active = false;
        epoch.incrementAndGet();
        pending.set(null);
        OWNERS.remove(scenario,this);
    }
}
