package at.energieagent.austria;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.PersistableBundle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONObject;

/** App-process singleton for example history only. Opening it does not read a
 * record, provision a key or schedule a job; consent and reconcile are explicit.
 */
public final class ExampleHistoryController implements NetzNoeExampleSession.ScopedHistory {
    static final int JOB_ID = 0x45414831;
    static final String GENERATION = "generation";
    static final long PERIOD_MS = 24 * 60 * 60 * 1000L, FLEX_MS = 6 * 60 * 60 * 1000L, BACKOFF_MS = 15 * 60 * 1000L;
    private static volatile ExampleHistoryController instance, noeInstance;
    private final Object controls = new Object();
    private final Context context;
    private final ExampleHistory engine;
    private final ExampleScenario scenario;
    private volatile boolean scheduleUncertain;
    private volatile String eligibleGeneration;
    private ExampleHistoryController(Context context, ExampleScenario scenario) {
        this.context = context.getApplicationContext();this.scenario=scenario;
        ExampleHistory.Source source=scenario==ExampleScenario.WIEN ? WienerNetzeSession::examplePair :
            (meter,date)->CanonicalExampleDays.pair(ExampleScenario.NETZ_NOE,meter,date);
        engine = new ExampleHistory(ExampleHistoryStorage.open(this.context,scenario),source,System::currentTimeMillis,scenario);
    }
    public static synchronized ExampleHistoryController open(Context context) { return open(context,ExampleScenario.WIEN); }
    public static synchronized ExampleHistoryController open(Context context, ExampleScenario scenario) {
        if (context == null || scenario == null) throw new IllegalArgumentException("history-storage-unavailable");
        if (scenario==ExampleScenario.WIEN) { if(instance==null)instance=new ExampleHistoryController(context,scenario);return instance; }
        if(noeInstance==null)noeInstance=new ExampleHistoryController(context,scenario);return noeInstance;
    }
    ExampleHistory engine() { return engine; }
    ExampleScenario scenario() { return scenario; }
    private static WienerNetzeSession.HistoryFailure failure(String code) { return new WienerNetzeSession.HistoryFailure(code); }
    private static WienerNetzeSession.HistoryFailure mapped(Exception error) {
        if (error instanceof WienerNetzeSession.HistoryFailure) return (WienerNetzeSession.HistoryFailure) error;
        if (error instanceof ExampleHistory.HistoryException && "different-meter".equals(((ExampleHistory.HistoryException) error).code())) return failure("history-mismatch");
        return failure("history-storage-unavailable");
    }
    private JobScheduler scheduler() throws WienerNetzeSession.HistoryFailure {
        JobScheduler result = context.getSystemService(JobScheduler.class);
        if (result == null) throw failure("history-schedule-unavailable"); return result;
    }
    private void schedule(ExampleHistory.State state) throws WienerNetzeSession.HistoryFailure {
        if (state == null || !scenario.accepts(state.meterId) || !state.enabled || state.generation == null || !state.generation.matches("[0-9a-f]{32}")) throw failure("history-schedule-unavailable");
        try {
            PersistableBundle extras = new PersistableBundle(); extras.putString(GENERATION, state.generation);
            JobInfo info = new JobInfo.Builder(scenario.jobId(), new ComponentName(context, ExampleHistoryJobService.class))
                    .setPeriodic(PERIOD_MS, FLEX_MS).setPersisted(true).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setBackoffCriteria(BACKOFF_MS, JobInfo.BACKOFF_POLICY_EXPONENTIAL).setExtras(extras).build();
            if (scheduler().schedule(info) != JobScheduler.RESULT_SUCCESS) throw failure("history-schedule-unavailable");
        } catch (WienerNetzeSession.HistoryFailure error) { throw error; }
        catch (Exception error) { throw failure("history-schedule-unavailable"); }
    }
    private void cancelOwn() throws WienerNetzeSession.HistoryFailure {
        try { scheduler().cancel(scenario.jobId()); }
        catch (Exception error) { throw failure("history-schedule-unavailable"); }
    }
    private boolean matching(JobInfo job, ExampleHistory.State state) {
        if (job == null || state == null || !state.enabled) return false;
        PersistableBundle extras = job.getExtras();
        return job.getId() == scenario.jobId() && new ComponentName(context, ExampleHistoryJobService.class).equals(job.getService()) &&
                extras != null && extras.keySet().size() == 1 && state.generation.equals(extras.getString(GENERATION)) &&
                job.isPersisted() && job.isPeriodic() && job.getIntervalMillis() == PERIOD_MS && job.getFlexMillis() == FLEX_MS &&
                job.getNetworkType() == JobInfo.NETWORK_TYPE_ANY && job.getInitialBackoffMillis() == BACKOFF_MS && job.getBackoffPolicy() == JobInfo.BACKOFF_POLICY_EXPONENTIAL;
    }
    @Override public Map<String, Object> snapshot(String meter) throws Exception {
        try {
            engine.requireMeterScope(meter);
            reconcile();
            ExampleHistory.State state = engine.state();
            Map<String, Object> result = new LinkedHashMap<>();
            boolean different = state != null && !state.meterId.equals(meter);
            if (state != null && !different && state.enabled && scheduleUncertain) throw failure("history-schedule-unavailable");
            result.put("state", state == null ? "absent" : different ? "different-meter" : "ready");
            result.put("enabled", state != null && !different && state.enabled); result.put("retentionDays", 30);
            result.put("lastAttemptAt", state == null || different ? null : state.lastAttemptAt);
            result.put("lastSuccessAt", state == null || different ? null : state.lastSuccessAt);
            result.put("status", state == null || different ? "never" : state.status);
            result.put("pairs", state == null || different ? new ArrayList<>() : state.toMap().get("pairs"));
            String text = new JSONObject(result).toString();
            if (text == null || text.length() > 2_000_000) throw failure("history-storage-unavailable");
            return result;
        } catch (Exception error) { throw mapped(error); }
    }
    private static boolean cancelled(WienerNetzeSession.HistoryCancellation scope) {
        try { return scope == null || scope.cancelled(); } catch (Exception error) { return true; }
    }
    private void compensateSchedule() {
        try {
            ExampleHistory.State durable = engine.state();
            if (durable == null || !durable.enabled) { cancelOwn(); eligibleGeneration = null; }
            else { schedule(durable); eligibleGeneration = durable.generation; }
            scheduleUncertain = false;
        } catch (Exception error) {
            eligibleGeneration = null; scheduleUncertain = true;
            try { cancelOwn(); } catch (Exception ignored) {}
        }
    }
    @Override public void enable(String meter) throws Exception { enable(meter, () -> false); }
    @Override public void enable(String meter, WienerNetzeSession.HistoryCancellation scope) throws Exception {
        synchronized (controls) {
            if (cancelled(scope)) throw failure("history-storage-unavailable");
            final boolean[] schedulingFailed = {false}, scheduleAttempted = {false};
            try {
                ExampleHistory.State enabled = engine.enable(meter, true, state -> {
                    if (cancelled(scope)) throw failure("history-storage-unavailable");
                    scheduleAttempted[0] = true;
                    try { schedule(state); } catch (WienerNetzeSession.HistoryFailure error) { schedulingFailed[0] = true; throw error; }
                }, () -> cancelled(scope)); eligibleGeneration = enabled.generation; scheduleUncertain = false;
            } catch (Exception error) {
                // Pre-hook cancellation (including a blocked load) is not
                // authority to change an already consented generation's job.
                if (scheduleAttempted[0]) compensateSchedule();
                if (schedulingFailed[0]) throw failure("history-schedule-unavailable");
                throw mapped(error);
            }
        }
    }
    @Override public void storeOnce(String meter) throws Exception { storeOnce(meter, () -> false); }
    @Override public void storeOnce(String meter, WienerNetzeSession.HistoryCancellation scope) throws Exception {
        synchronized (controls) {
            if (cancelled(scope)) throw failure("history-storage-unavailable");
            try {
                engine.storeOnce(meter, true, () -> cancelled(scope));
                // No scheduler call and no eligibility change: one save is
                // neither new daily consent nor withdrawal of existing consent.
            } catch (Exception error) { throw mapped(error); }
        }
    }
    @Override public void pause(String meter) throws Exception { pause(meter, () -> false); }
    @Override public void pause(String meter, WienerNetzeSession.HistoryCancellation scope) throws Exception {
        synchronized (controls) {
            if (cancelled(scope)) throw failure("history-storage-unavailable");
            Exception failure = null;
            try { engine.pause(meter, () -> cancelled(scope)); } catch (Exception error) { failure = error; }
            if (failure != null && cancelled(scope)) throw mapped(failure);
            if (failure instanceof ExampleHistory.HistoryException && "different-meter".equals(((ExampleHistory.HistoryException) failure).code())) throw mapped(failure);
            eligibleGeneration = null;
            try { cancelOwn(); } catch (Exception error) { if (failure == null) failure = error; }
            if (failure != null) { scheduleUncertain = true; throw mapped(failure); }
            scheduleUncertain = false;
        }
    }
    @Override public void clear() throws Exception { clear(() -> false); }
    @Override public void clear(WienerNetzeSession.HistoryCancellation scope) throws Exception {
        synchronized (controls) {
            if (cancelled(scope)) throw failure("history-storage-unavailable");
            Exception failure = null;
            try { engine.clear(() -> cancelled(scope)); } catch (Exception error) { failure = error; }
            if (failure != null && cancelled(scope)) throw mapped(failure);
            eligibleGeneration = null;
            try { cancelOwn(); } catch (Exception error) { if (failure == null) failure = error; }
            if (failure != null) { scheduleUncertain = true; throw mapped(failure); }
            scheduleUncertain = false;
        }
    }
    @Override public void acceptPair(String meter, Map<String, Object> pair) throws Exception { acceptPair(meter,pair,()->false); }
    @Override public void acceptPair(String meter, Map<String,Object> pair, WienerNetzeSession.HistoryCancellation scope) throws Exception {
        if(cancelled(scope))throw failure("history-storage-unavailable");
        try { engine.acceptPair(meter,pair,()->cancelled(scope)); } catch (Exception error) { throw mapped(error); }
    }
    /** App-start reconciliation cannot turn an absent or paused record on. */
    public void reconcile() throws Exception {
        synchronized (controls) {
            try {
                ExampleHistory.State state = engine.state();
                if (state == null || !state.enabled) { eligibleGeneration = null; cancelOwn(); }
                else { if (!matching(scheduler().getPendingJob(scenario.jobId()), state)) schedule(state); eligibleGeneration = state.generation; }
                scheduleUncertain = false;
            } catch (Exception error) {
                eligibleGeneration = null; scheduleUncertain = true;
                try { cancelOwn(); } catch (Exception ignored) {}
                throw mapped(error);
            }
        }
    }
    boolean runJob(String generation, boolean online, ExampleHistory.Cancellation cancellation) throws Exception {
        if (generation == null || !generation.matches("[0-9a-f]{32}") || cancellation == null) throw failure("history-storage-unavailable");
        if (scheduleUncertain || cancellation.cancelled()) return false;
        try {
            synchronized (controls) {
                ExampleHistory.State before = engine.state();
                if (before == null || !before.enabled || !generation.equals(before.generation) || scheduleUncertain || cancellation.cancelled()) return false;
                eligibleGeneration = generation;
            }
            ExampleHistory.State result;
            try { result = engine.runGeneration(generation, online, cancellation); }
            catch (ExampleHistory.HistoryException error) {
                if ("request-cancelled".equals(error.code()) || "clock-error".equals(error.code()) || cancellation.cancelled()) return false;
                if ("read-in-progress".equals(error.code())) {
                    // A foreground one-time save may own the engine's physical
                    // gate. An old "updated" status does not mean this day's
                    // scheduled run happened. Retry only its still-enabled scope.
                    ExampleHistory.State current = engine.state();
                    return ExampleJobRuns.retryBusy(scenario,current,generation,cancellation.cancelled())
                        && retryAllowed(scenario,generation);
                }
                // A failed source can already have durably recorded retry state.
                // Inspect only this generation; corrupt storage is not retried blindly.
                result = engine.state();
            }
            return shouldRetry(result, generation, cancellation.cancelled()) && retryAllowed(scenario,generation);
        } catch (Exception error) {
            synchronized (controls) { if (generation.equals(eligibleGeneration)) eligibleGeneration = null; }
            throw mapped(error);
        }
    }
    static boolean shouldRetry(ExampleHistory.State state, String generation, boolean cancelled) {
        return !cancelled && state != null && state.enabled && state.generation.equals(generation) &&
                ("offline".equals(state.status) || "retry".equals(state.status) ||
                        ("waiting".equals(state.status) && (state.lastSuccessAt == null ||
                                (state.lastAttemptAt != null && state.lastAttemptAt > state.lastSuccessAt))));
    }
    static boolean retryAllowed(String generation) { return retryAllowed(ExampleScenario.WIEN,generation); }
    static boolean retryAllowed(ExampleScenario scenario,String generation) {
        ExampleHistoryController value = scenario==ExampleScenario.WIEN?instance:scenario==ExampleScenario.NETZ_NOE?noeInstance:null;
        return value != null && !value.scheduleUncertain && generation != null && generation.equals(value.eligibleGeneration);
    }
    /** Internal fixed system callback only; never invoke while holding a service lock.
     * Serialize completion with pause/clear/enable so an old completion cannot
     * ask the system for a retry after the app has canceled that generation.
     */
    void completeJob(String generation, boolean retry, java.util.function.Consumer<Boolean> completion) {
        synchronized (controls) { completion.accept(retry && !scheduleUncertain && generation != null && generation.equals(eligibleGeneration)); }
    }
    static boolean online(Context context) {
        try {
            ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
            if (manager == null) return false; Network active = manager.getActiveNetwork();
            NetworkCapabilities capabilities = active == null ? null : manager.getNetworkCapabilities(active);
            return capabilities != null && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Exception error) { return false; }
    }
    HistoryBackupLease newBackupLease() {
        return new HistoryBackupLease(engine);
    }
    ExampleHistory.BackupSnapshot backupSnapshot(HistoryBackupLease lease) throws HistoryBackupLease.BackupException {
        synchronized (controls) { return lease.snapshot(); }
    }
    Map<String,Object> planBackupRestore(HistoryBackupLease lease, Map<String,Object> portable) throws HistoryBackupLease.BackupException {
        synchronized (controls) { return lease.planRestore(portable); }
    }
    Map<String,Object> restoreBackup(HistoryBackupLease lease, Map<String,Object> portable, String revision, boolean confirmed) throws Exception {
        synchronized (controls) {
            Map<String,Object> result = lease.restore(portable, revision, confirmed);
            if (((Number) result.get("imported")).intValue() > 0) {
                eligibleGeneration = null;
                try { cancelOwn(); scheduleUncertain = false; }
                catch (Exception error) { scheduleUncertain = true; throw error; }
            }
            return result;
        }
    }
}
