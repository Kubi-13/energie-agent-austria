package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.security.keystore.KeyInfo;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import org.json.JSONObject;

/** Separate disposable-emulator example-history proof. No provider, credentials,
 * raw interval output, process killing, reboot or hidden Android API access.
 */
public final class ExampleHistoryInstrumentation extends Instrumentation {
    private static final String TARGET = "at.energieagent.austria.test", VERSION = "0.17.45-test";
    private static final String FILE = "example-consumption-history-v1.enc", KEY = "energie-example-history-v1";
    private static final String METER = "AT0010001010012345678901234567890", OTHER = "AT0010001010012345678901234567891";
    private static final int CAP = 4_800_036;
    private Bundle args;
    private Context target;
    private File directory, file;
    private Class<?> controllerType, storeType;
    private Object controller, store;
    private int jobId, passed;
    private boolean owns, retained, cleaned;
    private String mode, phase = "guard", hash;
    private Map<String,Object> reported;
    private final StringBuilder log = new StringBuilder();
    private interface Action { void run() throws Exception; }
    @Override public void onCreate(Bundle value) { args = value == null ? new Bundle() : value; start(); }
    @Override public void onStart() {
        boolean success = false; String errorCode = null;
        try {
            prepare();
            if (mode.equals("tests")) tests();
            else if (mode.equals("seed")) seed();
            else {
                reported = existingProof();
                if (mode.equals("clear")) { owns = true; cleanup(); reported = null; }
                else if (mode.equals("rearm")) {
                    owns = true; phase = "separate-rearm-consent"; control("pause", METER); control("enable", METER);
                    reported = ownedState(); verifyJob(reported); hash = digest(readFile()); retained = true;
                } else retained = true; // check is read-only and never grants cleanup authority.
            }
            success = true;
        } catch (Throwable error) { errorCode = error instanceof HouseholdV2Smoke.FixedFailure ? ((HouseholdV2Smoke.FixedFailure) error).code : "history-instrumentation-unavailable"; }
        finally {
            if (owns && !(success && retained)) try { cleanup(); } catch (Throwable error) { success = false; errorCode = "history-instrumentation-cleanup-failed"; }
            Bundle result = new Bundle(); result.putString("historyResult", success ? "PASS" : "FAIL");
            result.putString("mode", Arrays.asList("tests","seed","check","clear","rearm").contains(mode) ? mode : "refused");
            result.putInt("pid", Process.myPid()); result.putInt("passed", passed);
            result.putString("retained", success && retained ? "true" : "false"); result.putString("cleanup", cleaned ? "verified" : success && retained ? "intentionally-retained" : "not-confirmed");
            if (success && reported != null) metadata(result, reported);
            if (!success) { result.putString("failureCode", errorCode == null ? "history-instrumentation-unavailable" : errorCode); result.putString("failurePhase", phase); }
            result.putString("stream", log.toString());
            result.putString("coverage", "Separate initially empty disposable-emulator fixture; seed/check/process/reboot/job execution are orchestrated externally. Rearm is separate consent, not proof of actual backoff timing. No provider/network transport or raw intervals.");
            finish(success ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
        }
    }
    private void prepare() throws Exception {
        mode = args.getString("mode"); check(Arrays.asList("tests","seed","check","clear","rearm").contains(mode), "history-explicit-mode-required");
        check("yes".equals(args.getString("confirmDisposable")), "history-disposable-confirmation-required");
        check(Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"), "history-emulator-required");
        check(VERSION.equals(args.getString("expectedVersion")), "history-expected-version"); target = getTargetContext(); check(target != null && TARGET.equals(target.getPackageName()), "history-target");
        PackageInfo info = target.getPackageManager().getPackageInfo(TARGET, 0); long version = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        check(VERSION.equals(info.versionName) && version == 17045, "history-installed-version");
        directory = target.getNoBackupFilesDir().getCanonicalFile(); File data = new File(target.getApplicationInfo().dataDir).getCanonicalFile();
        check(directory.isDirectory() && directory.getPath().startsWith(data.getPath() + File.separator), "history-private-directory"); file = new File(directory, FILE);
        ClassLoader loader = target.getClassLoader(); controllerType = loader.loadClass("at.energieagent.austria.ExampleHistoryController"); storeType = loader.loadClass("at.energieagent.austria.ExampleHistoryStorage");
        java.lang.reflect.Field field = controllerType.getDeclaredField("JOB_ID"); field.setAccessible(true); jobId = field.getInt(null);
    }
    private void fresh() throws Exception {
        HouseholdV2Smoke.assertAllStoresAbsent(target); otherStoresAbsent();
        for (String suffix : new String[]{"", ".bak", ".new"}) { File value = sibling(suffix); check(!value.exists() && !Files.isSymbolicLink(value.toPath()) && value.getCanonicalFile().equals(value.getAbsoluteFile()), "history-pre-existing-generation"); }
        check(!keys().containsAlias(KEY) && scheduler().getPendingJob(jobId) == null, "history-pre-existing-key-or-job");
        open(); owns = true;
    }
    private void open() throws Exception { controller = invoke(method(controllerType,"open",Context.class), null, target); store = invoke(method(storeType,"open",Context.class), null, target); }
    private void seed() throws Exception {
        fresh(); phase = "seed-enable"; control("enable", METER); phase = "seed-example-pair";
        LocalDate yesterday = LocalDate.now(ZoneId.of("Europe/Vienna")).minusDays(1);
        Class<?> type = target.getClassLoader().loadClass("at.energieagent.austria.WienerNetzeSession");
        Object pair = invoke(method(type,"examplePair",String.class,LocalDate.class), null, METER, yesterday);
        invoke(method(controllerType,"acceptPair",String.class,Map.class), controller, METER, pair);
        reported = ownedState(); check(pairs(reported).size() == 1, "history-seed-pair-count"); verifyJob(reported); hash = digest(readFile()); retained = true;
    }
    private Map<String,Object> existingProof() throws Exception {
        phase = "existing-ownership-guard"; String expected = args.getString("expectedGeneration");
        check(expected != null && expected.matches("[0-9a-f]{32}"), "history-generation-proof-required"); otherStoresAbsent(); canonical();
        check(keys().containsAlias(KEY), "history-proof-key-missing"); hash = digest(readFile());
        String expectedHash = args.getString("expectedCiphertextSha256");
        if (expectedHash != null) check(expectedHash.matches("[0-9a-fA-F]{64}") && hash.equalsIgnoreCase(expectedHash), "history-ciphertext-proof-mismatch");
        // Do not open the controller or engine here: state()/prune/reconcile can write.
        store = invoke(method(storeType,"open",Context.class), null, target); Map<String,Object> state = readState(); validateOwned(state);
        check(expected.equals(state.get("generation")), "history-generation-proof-mismatch");
        check(hash.equals(digest(readFile())), "history-check-mutated-ciphertext"); otherStoresAbsent(); verifyJob(state);
        if (!mode.equals("check")) controller = invoke(method(controllerType,"open",Context.class), null, target);
        return state;
    }
    private void tests() throws Exception {
        fresh();
        test("lazy example history creates no record key or job", () -> {
            Object value = control("snapshot", METER); JSONObject json = new JSONObject((Map<?,?>) value);
            check("absent".equals(json.getString("state")) && !json.getBoolean("enabled") && json.getJSONArray("pairs").length() == 0, "history-lazy-snapshot"); absent(); otherStoresAbsent();
        });
        test("explicit enable schedules one persisted generation-only periodic job and saves one fake day", () -> {
            control("enable", METER); LocalDate day = LocalDate.now(ZoneId.of("Europe/Vienna")).minusDays(1);
            Class<?> type = target.getClassLoader().loadClass("at.energieagent.austria.WienerNetzeSession");
            Object pair = invoke(method(type,"examplePair",String.class,LocalDate.class), null, METER, day);
            invoke(method(controllerType,"acceptPair",String.class,Map.class), controller, METER, pair);
            Map<String,Object> state = ownedState(); check(pairs(state).size() == 1 && Boolean.TRUE.equals(state.get("enabled")), "history-native-seed"); verifyJob(state);
        });
        test("installed history store reopens with a non-exportable AES key and no plaintext", () -> {
            byte[] before = readFile(); SecretKey key = (SecretKey) keys().getKey(KEY, null); check(key != null && key.getEncoded() == null && "AES".equals(key.getAlgorithm()), "history-native-key-policy");
            KeyInfo keyInfo = (KeyInfo) SecretKeyFactory.getInstance("AES","AndroidKeyStore").getKeySpec(key,KeyInfo.class);
            check(keyInfo.getKeySize()==256&&Arrays.asList(keyInfo.getBlockModes()).contains("GCM"),"history-native-aes256-gcm");
            String text = new String(before, StandardCharsets.ISO_8859_1); for (String marker : new String[]{METER, "\"mode\"", "\"pairs\"", "\"lastAttemptAt\""}) check(!text.contains(marker), "history-native-plaintext");
            store = invoke(method(storeType,"open",Context.class), null, target); validateOwned(readState()); check(Arrays.equals(before, readFile()), "history-reopen-mutated"); otherStoresAbsent();
        });
        test("different-meter access is redacted and does not change the confirmed job", () -> {
            Map<String,Object> before = ownedState(); byte[] ciphertext = readFile(); Map<?,?> foreign = (Map<?,?>) control("snapshot", OTHER);
            check("different-meter".equals(foreign.get("state")) && Boolean.FALSE.equals(foreign.get("enabled")) && ((List<?>)foreign.get("pairs")).isEmpty() && foreign.get("lastAttemptAt") == null && foreign.get("lastSuccessAt") == null && "never".equals(foreign.get("status")), "history-foreign-metadata");
            fail(() -> control("enable", OTHER)); fail(() -> control("pause", OTHER)); verifyJob(before); check(Arrays.equals(ciphertext, readFile()), "history-foreign-write");
            Class<?> scope = target.getClassLoader().loadClass("at.energieagent.austria.WienerNetzeSession$HistoryCancellation");
            for (String action : new String[]{"enable","pause","clear"}) {
                int[] checks = {0}; Object cancelled = Proxy.newProxyInstance(target.getClassLoader(),new Class<?>[]{scope},(proxy, operation, values) -> operation.getName().equals("cancelled") && ++checks[0] > 1);
                fail(() -> { if(action.equals("clear")) invoke(method(controllerType,action,scope),controller,cancelled); else invoke(method(controllerType,action,String.class,scope),controller,METER,cancelled); });
                verifyJob(before); check(Arrays.equals(ciphertext,readFile()),"history-canceled-control-mutated");
            }
        });
        test("tamper and key loss reject overwrite and explicit clear recovers", () -> {
            byte[] damaged = readFile(); damaged[damaged.length - 1] ^= 1; write(damaged);
            fail(this::readState); fail(() -> control("enable", METER)); check(Arrays.equals(damaged, readFile()), "history-tamper-overwrite"); control("clear"); absent();
            control("enable", METER); byte[] original = readFile(); keys().deleteEntry(KEY);
            fail(this::readState); fail(() -> control("enable", METER)); check(Arrays.equals(original, readFile()) && !keys().containsAlias(KEY), "history-missing-key-overwrite"); control("clear"); absent();
        });
        test("pause cancels its job and stale generation cannot repopulate cleared history", () -> {
            control("enable", METER); Map<String,Object> before = ownedState(); String old = (String) before.get("generation");
            verifyCompletionOrdering(old);
            Map<String,Object> paused = ownedState(); check(Boolean.FALSE.equals(paused.get("enabled")) && "paused".equals(paused.get("status")) && scheduler().getPendingJob(jobId) == null, "history-pause-job"); byte[] saved = readFile();
            Class<?> cancellation = target.getClassLoader().loadClass("at.energieagent.austria.ExampleHistory$Cancellation");
            Object token = Proxy.newProxyInstance(target.getClassLoader(), new Class<?>[]{cancellation}, (proxy, method, values) -> method.getName().equals("cancelled") ? false : null);
            check(Boolean.FALSE.equals(invoke(method(controllerType,"runJob",String.class,boolean.class,cancellation), controller, old, true, token)), "history-stale-job-retry");
            check(Arrays.equals(saved, readFile()), "history-stale-job-write"); writeGeneration(".bak", saved); writeGeneration(".new", new byte[]{1,2,3}); control("clear"); absent(); otherStoresAbsent();
        });
        cleanup();
    }
    private void test(String name, Action action) throws Exception { phase = name; action.run(); passed++; log.append("PASS ").append(name).append('\n'); }
    private void verifyCompletionOrdering(String generation) throws Exception {
        CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1), pauseStarted = new CountDownLatch(1), paused = new CountDownLatch(1);
        AtomicReference<Throwable> failed = new AtomicReference<>();
        Method completion = method(controllerType,"completeJob",String.class,boolean.class,Consumer.class);
        Consumer<Boolean> callback = allowed -> { check(Boolean.TRUE.equals(allowed),"history-completion-eligibility");entered.countDown();try{check(release.await(5,TimeUnit.SECONDS),"history-completion-release");}catch(InterruptedException error){throw new HouseholdV2Smoke.FixedFailure("history-completion-interrupted");} };
        Thread first = new Thread(() -> {try{invoke(completion,controller,generation,true,callback);}catch(Throwable error){failed.compareAndSet(null,error);entered.countDown();}});
        Thread second = new Thread(() -> {pauseStarted.countDown();try{control("pause",METER);}catch(Throwable error){failed.compareAndSet(null,error);}finally{paused.countDown();}});
        first.start();
        try {
            check(entered.await(5,TimeUnit.SECONDS)&&failed.get()==null,"history-completion-start");second.start();check(pauseStarted.await(5,TimeUnit.SECONDS),"history-pause-start");
            check(!paused.await(150,TimeUnit.MILLISECONDS),"history-pause-overtook-completion");release.countDown();first.join(5000);second.join(5000);
            check(!first.isAlive()&&!second.isAlive()&&failed.get()==null,"history-completion-ordering");
            AtomicReference<Boolean> late = new AtomicReference<>();invoke(completion,controller,generation,true,(Consumer<Boolean>)late::set);check(Boolean.FALSE.equals(late.get()),"history-completion-after-pause-retried");
        } finally {release.countDown();first.join(5000);if(second.getState()!=Thread.State.NEW)second.join(5000);}
    }
    @SuppressWarnings("unchecked") private Map<String,Object> readState() throws Exception {
        Object value = invoke(method(storeType,"read"), store); check(value != null, "history-missing-record"); return (Map<String,Object>) invoke(method(value.getClass(),"toMap"), value);
    }
    private Map<String,Object> ownedState() throws Exception { Map<String,Object> value = readState(); validateOwned(value); return value; }
    private static void validateOwned(Map<String,Object> value) {
        check("example".equals(value.get("mode")) && METER.equals(value.get("meterId")) && value.get("generation") instanceof String && ((String)value.get("generation")).matches("[0-9a-f]{32}"), "history-not-fixed-example");
    }
    @SuppressWarnings("unchecked") private static List<Map<String,Object>> pairs(Map<String,Object> value) { return (List<Map<String,Object>>) value.get("pairs"); }
    private Object control(String name, String... values) throws Exception { Class<?>[] types = new Class<?>[values.length]; Arrays.fill(types,String.class); return invoke(method(controllerType,name,types), controller, (Object[])values); }
    private void verifyJob(Map<String,Object> state) throws Exception {
        JobInfo job = scheduler().getPendingJob(jobId);
        if (Boolean.FALSE.equals(state.get("enabled"))) { check(job == null, "history-paused-job-remains"); return; }
        check(job != null && job.isPeriodic() && job.isPersisted() && job.getIntervalMillis() == 86_400_000L && job.getFlexMillis() == 21_600_000L && job.getInitialBackoffMillis() == 900_000L && job.getBackoffPolicy() == JobInfo.BACKOFF_POLICY_EXPONENTIAL && job.getNetworkType() == JobInfo.NETWORK_TYPE_ANY, "history-job-config");
        check(job.getExtras().keySet().size() == 1 && state.get("generation").equals(job.getExtras().getString("generation")) && new ComponentName(TARGET,"at.energieagent.austria.ExampleHistoryJobService").equals(job.getService()), "history-job-generation-only");
        ServiceInfo service = target.getPackageManager().getServiceInfo(job.getService(),0); check(service.exported && "android.permission.BIND_JOB_SERVICE".equals(service.permission), "history-job-service-permission");
    }
    private void metadata(Bundle result, Map<String,Object> state) {
        result.putString("enabled", String.valueOf(state.get("enabled"))); result.putString("status", (String)state.get("status")); result.putInt("count", pairs(state).size()); result.putString("generation", (String)state.get("generation"));
        result.putString("lastAttemptAt", String.valueOf(state.get("lastAttemptAt"))); result.putString("lastSuccessAt", String.valueOf(state.get("lastSuccessAt"))); result.putString("nextAttemptAt", String.valueOf(state.get("nextAttemptAt"))); result.putString("ciphertextSha256", hash);
        try { JobInfo job = scheduler().getPendingJob(jobId); result.putString("jobPresent", String.valueOf(job != null)); if (job != null) { result.putLong("jobPeriodMillis",job.getIntervalMillis()); result.putLong("jobFlexMillis",job.getFlexMillis()); result.putLong("jobBackoffMillis",job.getInitialBackoffMillis()); result.putString("jobPersisted",String.valueOf(job.isPersisted())); result.putString("jobGenerationMatches",String.valueOf(state.get("generation").equals(job.getExtras().getString("generation")))); } } catch(Exception ignored) { result.putString("jobMetadata","unavailable"); }
    }
    private void cleanup() throws Exception { if (!owns) return; phase = "cleanup"; if (controller == null) controller = invoke(method(controllerType,"open",Context.class),null,target); control("clear"); absent(); otherStoresAbsent(); HouseholdV2Smoke.assertAllStoresAbsent(target); cleaned = true; owns = false; }
    private void absent() throws Exception { for(String suffix:new String[]{"",".bak",".new"}) check(!Files.exists(sibling(suffix).toPath(),java.nio.file.LinkOption.NOFOLLOW_LINKS),"history-generation-remains"); check(!keys().containsAlias(KEY) && scheduler().getPendingJob(jobId)==null,"history-key-or-job-remains"); }
    private void canonical() throws Exception { for(String suffix:new String[]{"",".bak",".new"}) { File value=sibling(suffix);check(!Files.isSymbolicLink(value.toPath())&&value.getCanonicalFile().equals(value.getAbsoluteFile()),"history-record-path");if(suffix.isEmpty())check(value.isFile()&&value.length()>36&&value.length()<=CAP,"history-record-bound");else check(!value.exists(),"history-unexpected-generation"); } }
    private void otherStoresAbsent() throws Exception {
        for(String name:new String[]{"household-v1.enc","household-v2.enc","invoice-setup-v1.enc","wienernetze-example-access-v1.enc"})for(String suffix:new String[]{"",".bak",".new"}){File value=new File(directory,name+suffix);check(!value.exists()&&!Files.isSymbolicLink(value.toPath())&&value.getCanonicalFile().equals(value.getAbsoluteFile()),"history-other-store-present");}
        File photos=new File(directory,"meter-documents-v1");check(!photos.exists()&&!Files.isSymbolicLink(photos.toPath())&&photos.getCanonicalFile().equals(photos.getAbsoluteFile()),"history-photo-store-present");
        KeyStore source=keys();for(String alias:new String[]{"last-manager-private-v1","energie-household-v2","energie-invoice-setup-v1","energie-meter-documents-v1"})check(!source.containsAlias(alias),"history-other-key-present");java.util.Enumeration<String> names=source.aliases();int count=0;while(names.hasMoreElements()){check(++count<=16384,"history-alias-scan-bound");check(!names.nextElement().startsWith("energie-wn-example-access-v1-"),"history-access-key-present");}
    }
    private File sibling(String suffix){return new File(directory,FILE+suffix);}
    private byte[] readFile() throws Exception {canonical();try(FileInputStream input=new FileInputStream(file);ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1){check(count>0&&out.size()+count<=CAP,"history-read-bound");out.write(buffer,0,count);}return out.toByteArray();}}
    private void write(byte[] value)throws Exception{writeGeneration("",value);}
    private void writeGeneration(String suffix,byte[]value)throws Exception{try(FileOutputStream output=new FileOutputStream(sibling(suffix))){output.write(value);output.getFD().sync();}}
    private static String digest(byte[]value)throws Exception{byte[]bytes=MessageDigest.getInstance("SHA-256").digest(value);StringBuilder out=new StringBuilder(64);for(byte b:bytes)out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return out.toString();}
    private JobScheduler scheduler(){JobScheduler value=target.getSystemService(JobScheduler.class);check(value!=null,"history-scheduler-missing");return value;}
    private static KeyStore keys()throws Exception{KeyStore value=KeyStore.getInstance("AndroidKeyStore");value.load(null);return value;}
    private static Method method(Class<?>type,String name,Class<?>...types)throws Exception{Method value=type.getDeclaredMethod(name,types);value.setAccessible(true);return value;}
    private static Object invoke(Method method,Object owner,Object...args)throws Exception{try{return method.invoke(owner,args);}catch(InvocationTargetException error){Throwable cause=error.getCause();if(cause instanceof Exception)throw(Exception)cause;if(cause instanceof Error)throw(Error)cause;throw error;}}
    private static void fail(Action action)throws Exception{try{action.run();}catch(Exception expected){return;}throw new HouseholdV2Smoke.FixedFailure("history-expected-rejection");}
    private static void check(boolean value,String code){HouseholdV2Smoke.check(value,code);}
}
