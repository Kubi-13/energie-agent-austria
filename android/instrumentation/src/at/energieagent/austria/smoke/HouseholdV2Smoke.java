package at.energieagent.austria.smoke;

import android.content.Context;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.SecretKey;
import org.json.JSONObject;

/** Real installed v2 classes; only fixed synthetic state after a read-only empty-target guard. */
final class HouseholdV2Smoke implements AutoCloseable {
    static final String KEY = "energie-household-v2";
    static final String TEXT = "{\"disposableHouseholdV2\":\"Grüße aus Wien ⚡\",\"value\":42}";
    private static final String LEGACY_KEY = "last-manager-private-v1";
    private static final String CANARY = "{\"syntheticLegacyCanary\":\"never migrate into v2\"}";
    private static final String[] NAMES = {"household-v1.enc", "household-v2.enc", "invoice-setup-v1.enc", "wienernetze-example-access-v1.enc", "example-consumption-history-v1.enc"};
    private static final String[] KEYS = {LEGACY_KEY, KEY, "energie-invoice-setup-v1", "energie-example-history-v1"};
    private static final String[] SUFFIXES = {"", ".bak", ".new"};
    interface Action { void run() throws Exception; }
    interface Reporter { void test(String name, Action action) throws Exception; }
    static final class FixedFailure extends AssertionError {
        final String code;
        FixedFailure(String code) { super(code); this.code = code; }
    }
    private final Context target;
    private final File directory, file, legacyFile;
    private final Class<?> storeType, bridgeType;
    private final Constructor<?> bridgeConstructor;
    private final Method bridgeClose;
    private Object store, legacyStore;
    private byte[] canaryBytes;
    private SecretKey canaryKey;
    private boolean ownsSyntheticState, ownsBlocker;

    /** Must be called before opening any adapter, starting a WebView, or accepting cleanup ownership. */
    static void assertAllStoresAbsent(Context target) throws Exception {
        File directory = target.getNoBackupFilesDir().getCanonicalFile();
        File data = new File(target.getApplicationInfo().dataDir).getCanonicalFile();
        check(directory.getPath().startsWith(data.getPath() + File.separator) && directory.isDirectory(), "wrong-private-directory");
        for (String name : NAMES) for (String suffix : SUFFIXES) {
            File candidate = new File(directory, name + suffix);
            // A dangling symlink must also fail the guard. Do not follow a store outside its fixed path.
            check(candidate.getCanonicalFile().equals(candidate.getAbsoluteFile()) && !candidate.exists(), "pre-existing-store-generation");
        }
        android.app.job.JobScheduler jobs = target.getSystemService(android.app.job.JobScheduler.class);
        check(jobs != null && jobs.getPendingJob(0x45414831) == null, "pre-existing-example-history-job");
        KeyStore keys = keys();
        for (String alias : KEYS) check(!keys.containsAlias(alias), "pre-existing-store-key");
        java.util.Enumeration<String> aliases = keys.aliases();
        while (aliases.hasMoreElements()) check(!aliases.nextElement().startsWith("energie-wn-example-access-v1-"), "pre-existing-example-access-key");
    }

    HouseholdV2Smoke(Context target) throws Exception {
        assertAllStoresAbsent(target);
        this.target = target;
        directory = target.getNoBackupFilesDir().getCanonicalFile();
        file = new File(directory, "household-v2.enc");
        legacyFile = new File(directory, "household-v1.enc");
        storeType = target.getClassLoader().loadClass("at.energieagent.austria.EncryptedStore");
        bridgeType = target.getClassLoader().loadClass("at.energieagent.austria.HouseholdBridge");
        bridgeConstructor = bridgeType.getDeclaredConstructor(storeType); bridgeConstructor.setAccessible(true);
        bridgeClose = bridgeType.getDeclaredMethod("close"); bridgeClose.setAccessible(true);
        store = open("HouseholdStorage"); legacyStore = open("AndroidStorage");
        // All guard and reflection work completed before the caller can own or mutate any state.
        ownsSyntheticState = true;
    }

    void verify(Reporter report) throws Exception {
        report.test("v2 empty read creates neither file nor key", () -> { assertV2Empty(); assertAllStoresAbsent(target); });
        report.test("v2 ignores an explicitly created synthetic legacy canary", () -> {
            seedCanary();
            store = open("HouseholdStorage"); assertV2Empty(); assertCanary();
        });
        report.test("v2 Android Keystore AES-GCM roundtrip, fresh nonce and store reopen", () -> {
            write(store, TEXT); check(TEXT.equals(read(store)), "v2-roundtrip");
            byte[] first = readFile(file);
            SecretKey key = (SecretKey) keys().getKey(KEY, null);
            check(key != null && key.getEncoded() == null && first.length > 36, "v2-key-or-ciphertext");
            check(!new String(first, StandardCharsets.UTF_8).contains("disposableHouseholdV2"), "v2-plaintext");
            write(store, TEXT); byte[] second = readFile(file);
            check(!Arrays.equals(Arrays.copyOfRange(first, 8, 20), Arrays.copyOfRange(second, 8, 20)), "v2-nonce-reused");
            store = open("HouseholdStorage"); check(TEXT.equals(read(store)), "v2-reopen"); assertCanary();
        });
        report.test("v2 real AtomicFile backup generation recovers", () -> {
            writeFile(sibling(".bak"), readFile(file)); writeFile(file, new byte[]{1, 2, 3});
            check(TEXT.equals(read(store)) && !sibling(".bak").exists(), "v2-backup-recovery"); assertCanary();
        });
        report.test("v2 corrupt ciphertext rejects overwrite and requires explicit revision deletion", () -> {
            byte[] damaged = readFile(file); damaged[damaged.length - 1] ^= 1; writeFile(file, damaged);
            Object bridge = newBridge();
            try {
                JSONObject failed = reply(bridge, "read");
                check(!failed.getBoolean("ok") && failed.has("revision"), "v2-corrupt-no-revision");
                JSONObject write = reply(bridge, "write", TEXT, revision(failed));
                check(!write.getBoolean("ok") && !revision(failed).equals(revision(write)), "v2-corrupt-write-revision");
                check(Arrays.equals(damaged, readFile(file)), "v2-corrupt-overwrite");
                check(!reply(bridge, "remove", revision(failed)).getBoolean("ok"), "v2-corrupt-stale-delete");
                check(reply(bridge, "remove", revision(write)).getBoolean("ok"), "v2-corrupt-explicit-delete");
                assertV2Empty(); assertCanary();
            } finally { closeBridge(bridge); }
        });
        report.test("v2 missing Keystore alias cannot silently replace key or ciphertext", () -> {
            write(store, TEXT); byte[] original = readFile(file); keys().deleteEntry(KEY);
            fails(() -> read(store)); fails(() -> write(store, "replacement"));
            check(Arrays.equals(original, readFile(file)) && !keys().containsAlias(KEY), "v2-key-replaced");
            remove(store); assertV2Empty(); assertCanary();
        });
        report.test("v2 incomplete first AtomicFile generation and oversized blob fail closed", () -> {
            writeFile(sibling(".new"), new byte[]{1, 2, 3});
            fails(() -> read(store)); fails(() -> write(store, TEXT));
            check(sibling(".new").exists() && !file.exists() && !keys().containsAlias(KEY), "v2-incomplete-overwritten");
            remove(store); assertV2Empty();
            int max = storeType.getField("MAX_BLOB_BYTES").getInt(null);
            try (FileOutputStream stream = new FileOutputStream(file)) {
                byte[] zeros = new byte[8192]; int remaining = max + 1;
                while (remaining > 0) { int count = Math.min(remaining, zeros.length); stream.write(zeros, 0, count); remaining -= count; }
                stream.getFD().sync();
            }
            fails(() -> read(store)); fails(() -> write(store, TEXT));
            check(file.length() == max + 1 && !keys().containsAlias(KEY), "v2-oversized-overwritten");
            remove(store); assertV2Empty(); assertCanary();
        });
        report.test("v2 HouseholdBridge CAS, competing writers, revoked owner and close", this::verifyBridge);
        report.test("v2 real filesystem write/delete failures retain key and invalidate confirmation", this::verifyDiskFailures);
        report.test("v2 real WebView JavaScript reaches HouseholdBridge and rejects stale owners", () -> {
            try (HouseholdWebViewSmoke web = new HouseholdWebViewSmoke(target, this)) { web.verify(); }
            remove(store); assertV2Empty(); assertCanary();
        });
        report.test("v2 cleanup deletes only synthetic v2 state and preserves legacy canary", () -> {
            write(store, TEXT); remove(store); assertV2Empty(); assertCanary();
        });
    }

    private void verifyBridge() throws Exception {
        Set<String> exposed = new HashSet<>();
        for (Method method : bridgeType.getMethods()) if (method.isAnnotationPresent(JavascriptInterface.class)) {
            exposed.add(method.getName() + "/" + method.getParameterTypes().length);
        }
        check(exposed.equals(new HashSet<>(Arrays.asList("read/0", "write/2", "remove/1"))), "v2-api");
        Object first = newBridge(), second = null;
        try {
            JSONObject initial = reply(first, "read");
            check(initial.length() == 3 && initial.getBoolean("ok") && initial.isNull("value"), "v2-empty-contract");
            String original = revision(initial);
            JSONObject committed = reply(first, "write", TEXT, original);
            check(committed.length() == 2 && committed.getBoolean("ok") && !original.equals(revision(committed)), "v2-write-contract");
            check(!reply(first, "write", "stale", original).getBoolean("ok") && !reply(first, "remove", original).getBoolean("ok"), "v2-stale-confirmation");
            check(TEXT.equals(read(store)), "v2-stale-mutated");
            String shared = revision(committed);
            CountDownLatch start = new CountDownLatch(1), done = new CountDownLatch(2);
            AtomicReference<JSONObject> a = new AtomicReference<>(), b = new AtomicReference<>();
            AtomicReference<Throwable> error = new AtomicReference<>();
            Thread one = writer(first, "race-a", shared, start, done, a, error);
            Thread two = writer(first, "race-b", shared, start, done, b, error);
            one.start(); two.start(); start.countDown();
            check(done.await(10, TimeUnit.SECONDS) && error.get() == null, "v2-race-timeout");
            check(a.get().getBoolean("ok") != b.get().getBoolean("ok"), "v2-race-double-commit");
            check((a.get().getBoolean("ok") ? "race-a" : "race-b").equals(read(store)), "v2-race-value");
            second = newBridge(); JSONObject current = reply(second, "read");
            check(!reply(first, "read").getBoolean("ok") && !reply(first, "write", "revived", shared).getBoolean("ok")
                && !reply(first, "remove", shared).getBoolean("ok"), "v2-owner-not-revoked");
            closeBridge(first);
            check(reply(second, "read").getBoolean("ok"), "v2-old-close-revoked-new");
            check(reply(second, "remove", revision(current)).getBoolean("ok"), "v2-delete");
            String emptyRevision = revision(reply(second, "read")); closeBridge(second);
            check(!reply(second, "read").getBoolean("ok") && !reply(second, "write", "closed", emptyRevision).getBoolean("ok")
                && !reply(second, "remove", emptyRevision).getBoolean("ok"), "v2-closed-bridge");
            assertV2Empty(); assertCanary();
        } finally { closeBridge(first); if (second != null) closeBridge(second); }
    }

    private Thread writer(Object bridge, String text, String revision, CountDownLatch start, CountDownLatch done,
                          AtomicReference<JSONObject> result, AtomicReference<Throwable> failure) {
        return new Thread(() -> {
            try { check(start.await(5, TimeUnit.SECONDS), "v2-race-start"); result.set(reply(bridge, "write", text, revision)); }
            catch (Throwable error) { failure.compareAndSet(null, error); }
            finally { done.countDown(); }
        }, "synthetic-v2-cas");
    }

    private void verifyDiskFailures() throws Exception {
        write(store, TEXT); byte[] original = readFile(file);
        Object bridge = newBridge();
        try {
            String before = revision(reply(bridge, "read"));
            createBlocker();
            JSONObject failed = reply(bridge, "write", "blocked", before);
            check(!failed.getBoolean("ok") && !before.equals(revision(failed)), "v2-commit-failure-revision");
            check(Arrays.equals(original, readFile(file)) && keys().containsAlias(KEY), "v2-failed-write-damaged-state");
            removeBlocker();
            check(!reply(bridge, "write", "old-confirmation", before).getBoolean("ok"), "v2-failed-write-reused-revision");
            createBlocker();
            JSONObject deleted = reply(bridge, "remove", revision(failed));
            check(!deleted.getBoolean("ok") && !revision(failed).equals(revision(deleted)) && keys().containsAlias(KEY), "v2-delete-failure-lost-key");
            removeBlocker();
            check(!reply(bridge, "remove", revision(failed)).getBoolean("ok"), "v2-delete-reused-revision");
            check(reply(bridge, "remove", revision(deleted)).getBoolean("ok"), "v2-delete-retry");
            assertV2Empty(); assertCanary();
        } finally { removeBlocker(); closeBridge(bridge); }
    }

    private void createBlocker() throws Exception {
        check(!sibling(".new").exists() && sibling(".new").mkdir(), "v2-blocker-create");
        ownsBlocker = true;
        writeFile(new File(sibling(".new"), "synthetic-test-blocker"), new byte[]{42});
    }
    private void removeBlocker() throws Exception {
        if (!ownsBlocker) return;
        File marker = new File(sibling(".new"), "synthetic-test-blocker");
        check(!marker.exists() || marker.delete(), "v2-blocker-file-cleanup");
        check(!sibling(".new").exists() || sibling(".new").delete(), "v2-blocker-directory-cleanup");
        ownsBlocker = false;
    }
    void seedCanary() throws Exception {
        check(canaryBytes == null, "canary-already-created");
        assertAllStoresAbsent(target);
        write(legacyStore, CANARY); canaryBytes = readFile(legacyFile); canaryKey = (SecretKey) keys().getKey(LEGACY_KEY, null);
        check(canaryKey != null, "canary-key-missing");
    }
    void assertCanary() throws Exception {
        check(Arrays.equals(canaryBytes, readFile(legacyFile)) && CANARY.equals(read(legacyStore))
            && canaryKey.equals(keys().getKey(LEGACY_KEY, null)), "v2-touched-legacy-canary");
        for (String suffix : new String[]{".bak", ".new"}) check(!new File(legacyFile.getPath() + suffix).exists(), "v2-touched-legacy-generation");
        for (String suffix : SUFFIXES) check(!new File(directory, "invoice-setup-v1.enc" + suffix).exists(), "v2-touched-invoice");
        check(!keys().containsAlias("energie-invoice-setup-v1"), "v2-created-invoice-key");
    }
    void assertV2Empty() throws Exception {
        for (String suffix : SUFFIXES) check(!sibling(suffix).exists(), "v2-file-remains");
        check(!keys().containsAlias(KEY) && read(store) == null, "v2-key-or-data-remains");
    }
    @Override public void close() throws Exception {
        if (!ownsSyntheticState) return;
        // No glob, recursive removal, invoice cleanup or clearing of application data.
        removeBlocker();
        remove(store); remove(legacyStore);
        assertAllStoresAbsent(target); ownsSyntheticState = false;
    }
    Object newBridge() throws Exception { return bridgeConstructor.newInstance(store); }
    String syntheticStoredText() throws Exception { return (String) read(store); }
    void closeBridge(Object bridge) throws Exception { invoke(bridgeClose, bridge); }
    JSONObject reply(Object bridge, String name, String... values) throws Exception {
        Class<?>[] types = new Class<?>[values.length]; Arrays.fill(types, String.class);
        return new JSONObject((String) invoke(bridgeType.getMethod(name, types), bridge, (Object[]) values));
    }
    private static String revision(JSONObject value) throws Exception {
        String result = value.getString("revision"); check(result.matches("[0-9a-f]{32}-[0-9]{1,16}"), "v2-revision-format"); return result;
    }
    private Object open(String adapter) throws Exception {
        Method open = target.getClassLoader().loadClass("at.energieagent.austria." + adapter).getDeclaredMethod("open", Context.class);
        open.setAccessible(true); return invoke(open, null, target);
    }
    private Object read(Object owner) throws Exception { return invoke(storeType.getMethod("read"), owner); }
    private void write(Object owner, String text) throws Exception { invoke(storeType.getMethod("write", String.class), owner, text); }
    private void remove(Object owner) throws Exception { invoke(storeType.getMethod("remove"), owner); }
    private File sibling(String suffix) { return new File(file.getPath() + suffix); }
    private static KeyStore keys() throws Exception { KeyStore result = KeyStore.getInstance("AndroidKeyStore"); result.load(null); return result; }
    static void check(boolean value, String code) { if (!value) throw new FixedFailure(code); }
    private static void fails(Action action) throws Exception {
        try { action.run(); } catch (Exception expected) { return; }
        throw new AssertionError("v2-expected-rejection");
    }
    private static Object invoke(Method method, Object owner, Object... args) throws Exception {
        try { return method.invoke(owner, args); }
        catch (InvocationTargetException error) {
            Throwable cause = error.getCause();
            if (cause instanceof Exception) throw (Exception) cause;
            if (cause instanceof Error) throw (Error) cause;
            throw error;
        }
    }
    private static byte[] readFile(File file) throws Exception {
        try (FileInputStream input = new FileInputStream(file); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) { check(count > 0 && out.size() + count < 6_000_000, "v2-test-read-bound"); out.write(buffer, 0, count); }
            return out.toByteArray();
        }
    }
    private static void writeFile(File file, byte[] value) throws Exception {
        try (FileOutputStream out = new FileOutputStream(file)) { out.write(value); out.getFD().sync(); }
    }
}
