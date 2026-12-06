package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import javax.crypto.SecretKey;
import org.json.JSONObject;

/**
 * Runs installed production classes on an explicitly disposable, initially empty emulator.
 * No UI clicks, WebView debugging, screenshots or remote requests. A separate opt-in starts MainActivity.
 * All reflection is against this project's installed classes, never hidden Android APIs.
 */
public final class NativeSmokeInstrumentation extends Instrumentation {
    private static final String TARGET = "at.energieagent.austria.test";
    private static final String KEY = "last-manager-private-v1";
    private static final String TEXT = "{\"disposableSmokeTest\":\"Grüße aus Wien ⚡\",\"value\":42}";
    private static final String[] ASSETS = {"day.html", "day.css", "local-home.svg", "hausgarten.png", "icon.svg", "icons/icon-192.png",
        "modules/day-analysis.js", "modules/flow-demo.js", "modules/agent-port.js", "modules/source-registry.js", "modules/daily-read.js", "modules/wienernetze-demo.js", "modules/operator-directory.js", "modules/meter-catalog.js", "modules/local-store.js",
        "modules/comfort-analysis.js", "modules/net-tariff.js", "modules/connection-readiness.js", "modules/example-scenarios.js", "example-platform.js",
        "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js", "backup-platform.js", "household-platform.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
            "modules/invoice-parser.js","modules/invoice-ocr.js","modules/invoice-view.js","invoice-platform.js","vendor/invoice-ocr/CORE-LICENSE.txt","vendor/invoice-ocr/TESSERACT-LICENSE.txt","vendor/invoice-ocr/deu.traineddata","vendor/invoice-ocr/manifest.json","vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm","modules/invoice-worker.js",
        "modules/local-service.js", "modules/consent-flow.js", "modules/local-view.js", "modules/meter-documents-view.js", "meter-documents-platform.js", "wienernetze-platform.js", "history-backup-platform.js", "android-boot.js"};
    private Bundle arguments;
    private Context target;
    private Class<?> storeType;
    private Class<?> bridgeType;
    private Object store;
    private File file;
    private int passed;
    private boolean ownsTestData;
    private final StringBuilder report = new StringBuilder();
    private interface Action { void run() throws Exception; }

    @Override public void onCreate(Bundle args) {
        arguments = args == null ? new Bundle() : args;
        start();
    }

    @Override public void onStart() {
        boolean success = false;
        try {
            prepare();
            test("installed manifest and bundled assets", this::assetsAndPermissions);
            test("empty native read does not create key or file", () -> {
                check(read() == null && !file.exists() && !keyStore().containsAlias(KEY), "empty-read-created-state");
            });
            try (CatalogWebViewSmoke web = new CatalogWebViewSmoke(target)) {
                test("isolated WebView executes installed operator catalog with safe Android results", web::verifyCatalog);
                report.append("RUNTIME ").append(web.runtimeVersion()).append('\n');
                test("isolated WebView rejects forbidden local scripts with a working allowed control", web::verifyBlockedAssets);
                test("isolated WebView verifies provider policy, offline RAM history and revoked or regranted replies", web::verifyProviderBoundary);
            }
            assertEmpty();
            try (HouseholdV2Smoke household = new HouseholdV2Smoke(target)) {
                household.verify((name, action) -> test(name, action::run));
            }
            HouseholdV2Smoke.assertAllStoresAbsent(target);
            report.append("V2 CLEANUP verified\n");
            try (WienerNetzeAccessSmoke access = new WienerNetzeAccessSmoke(target)) {
                access.verify((name, action) -> test(name, action::run));
            }
            HouseholdV2Smoke.assertAllStoresAbsent(target);
            report.append("EXAMPLE ACCESS CLEANUP verified\n");
            test("actual Keystore AES-GCM roundtrip and AtomicFile reopen", this::roundTrip);
            test("fresh native GCM nonce on each write", () -> {
                byte[] first = readFile(file); write(TEXT); byte[] second = readFile(file);
                check(!Arrays.equals(Arrays.copyOfRange(first, 8, 20), Arrays.copyOfRange(second, 8, 20)), "nonce-reused");
                check(TEXT.equals(read()), "repeat-write-failed");
            });
            test("actual AtomicFile backup recovery", () -> {
                byte[] valid = readFile(file);
                writeFile(sibling(".bak"), valid);
                writeFile(file, new byte[]{1, 2, 3});
                check(TEXT.equals(read()) && !sibling(".bak").exists(), "backup-recovery-failed");
            });
            test("tampering rejected without overwrite; explicit deletion recovers", () -> {
                byte[] damaged = readFile(file); damaged[damaged.length - 1] ^= 1; writeFile(file, damaged);
                fails(this::read); fails(() -> write("replacement"));
                check(Arrays.equals(damaged, readFile(file)), "corrupt-record-overwritten");
                remove(); assertEmpty(); write(TEXT); check(TEXT.equals(read()), "explicit-recovery-failed");
            });
            test("missing native key rejects read and overwrite", () -> {
                byte[] original = readFile(file); keyStore().deleteEntry(KEY);
                fails(this::read); fails(() -> write("replacement"));
                check(Arrays.equals(original, readFile(file)) && !keyStore().containsAlias(KEY), "missing-key-replaced");
                remove(); assertEmpty();
            });
            test("unfinished AtomicFile first write is rejected until deletion", () -> {
                writeFile(sibling(".new"), new byte[]{1, 2, 3});
                fails(this::read); fails(() -> write(TEXT));
                check(sibling(".new").exists() && !file.exists(), "unfinished-write-overwritten");
                remove(); assertEmpty();
            });
            test("native on-disk size bound rejects oversized record", () -> {
                int max = storeType.getField("MAX_BLOB_BYTES").getInt(null);
                try (FileOutputStream stream = new FileOutputStream(file)) {
                    byte[] zeros = new byte[8192];
                    int remaining = max + 1;
                    while (remaining > 0) { int count = Math.min(remaining, zeros.length); stream.write(zeros, 0, count); remaining -= count; }
                    stream.getFD().sync();
                }
                fails(this::read); fails(() -> write(TEXT));
                check(file.length() == max + 1 && !keyStore().containsAlias(KEY), "oversized-record-overwritten");
                remove(); assertEmpty();
            });
            test("real NativeBridge JSON contract and revoked owner", this::bridgeLifecycle);
            test("final deletion removes file generations and Keystore alias", () -> {
                write(TEXT); remove(); assertEmpty();
            });
            if ("yes".equals(arguments.getString("includeMainActivity"))) {
                HouseholdV2Smoke.assertAllStoresAbsent(target);
                try (HouseholdV2Smoke household = new HouseholdV2Smoke(target);
                     MainActivitySmoke main = new MainActivitySmoke(this, target, household)) {
                    main.verify((name, action) -> test(name, action::run));
                }
                HouseholdV2Smoke.assertAllStoresAbsent(target);
                report.append("MAIN ACTIVITY CLEANUP verified\n");
            }
            success = true;
        } catch (Throwable failure) {
            // Test messages are fixed assertions. Never include a path, data or raw exception message.
            report.append("FAIL after ").append(passed).append(" tests: ").append(failure.getClass().getSimpleName()).append('\n');
            if (failure instanceof HouseholdV2Smoke.FixedFailure) {
                report.append("FIXTURE CODE ").append(((HouseholdV2Smoke.FixedFailure) failure).code).append('\n');
            }
        } finally {
            if (ownsTestData) {
                try { remove(); assertEmpty(); HouseholdV2Smoke.assertAllStoresAbsent(target); report.append("CLEANUP verified\n"); }
                catch (Throwable failure) { success = false; report.append("CLEANUP FAILED\n"); }
            }
            Bundle result = new Bundle();
            result.putString("stream", report.toString());
            result.putString("nativeSmokeResult", success ? "PASS" : "FAIL");
            result.putInt("passed", passed);
            result.putString("coverage", "HouseholdStorage-v2/HouseholdBridge CAS/Keystore/AtomicFile/failure injection/synthetic legacy canary/real isolated WebView JS-to-v2 bridge; retained legacy AndroidStorage/NativeBridge/catalog coverage; "
                + ("yes".equals(arguments.getString("includeMainActivity"))
                    ? "opt-in real MainActivity/document/installed JS adapter/finish+Activity reopen and explicit page events; no UI clicks/SAF/OS background/process-restart test"
                    : "no MainActivity/UI/SAF/process-restart test"));
            finish(success ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
        }
    }

    private void prepare() throws Exception {
        check("yes".equals(arguments.getString("confirmDisposable")), "explicit-confirmation-required");
        check(Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"), "emulator-required");
        target = getTargetContext();
        check(TARGET.equals(target.getPackageName()), "wrong-target");
        String expectedVersion = arguments.getString("expectedVersion");
        check(expectedVersion != null && expectedVersion.matches("[0-9]+\\.[0-9]+\\.[0-9]+-test"), "expected-version-required");
        PackageInfo installed = target.getPackageManager().getPackageInfo(TARGET, 0);
        check(expectedVersion.equals(installed.versionName), "wrong-installed-version");
        long versionCode = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
        report.append("TARGET ").append(installed.versionName).append(" code ").append(versionCode).append('\n');
        HouseholdV2Smoke.assertAllStoresAbsent(target);
        File directory = target.getNoBackupFilesDir().getCanonicalFile();
        File data = new File(target.getApplicationInfo().dataDir).getCanonicalFile();
        check(directory.getPath().startsWith(data.getPath() + File.separator) && directory.isDirectory(), "wrong-private-directory");
        file = new File(directory, "household-v1.enc");
        // Never erase pre-existing app data or its key, even in an emulator.
        for (String suffix : new String[]{"", ".bak", ".new"}) check(!sibling(suffix).exists(), "pre-existing-data");
        check(!keyStore().containsAlias(KEY), "pre-existing-key");
        for (String suffix : new String[]{"", ".bak", ".new"}) check(!new File(directory, "invoice-setup-v1.enc" + suffix).exists(), "pre-existing-invoice-setup");
        check(!keyStore().containsAlias("energie-invoice-setup-v1"), "pre-existing-invoice-key");
        ClassLoader loader = target.getClassLoader();
        Class<?> adapter = loader.loadClass("at.energieagent.austria.AndroidStorage");
        storeType = loader.loadClass("at.energieagent.austria.EncryptedStore");
        bridgeType = loader.loadClass("at.energieagent.austria.NativeBridge");
        Method open = adapter.getDeclaredMethod("open", Context.class); open.setAccessible(true);
        store = invoke(open, null, target);
        ownsTestData = true;
    }

    private void assetsAndPermissions() throws Exception {
        PackageInfo info = target.getPackageManager().getPackageInfo(TARGET, PackageManager.GET_PERMISSIONS);
        check(info.requestedPermissions != null && new HashSet<>(Arrays.asList(info.requestedPermissions)).equals(new HashSet<>(Arrays.asList("android.permission.CAMERA", "android.permission.ACCESS_NETWORK_STATE", "android.permission.RECEIVE_BOOT_COMPLETED"))), "unexpected-permissions");
        android.content.pm.ServiceInfo service = target.getPackageManager().getServiceInfo(new android.content.ComponentName(target.getPackageName(), "at.energieagent.austria.ExampleHistoryJobService"), 0);
        check(service.exported && "android.permission.BIND_JOB_SERVICE".equals(service.permission), "history-service-not-system-protected");
        check((info.applicationInfo.flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0, "debuggable-target");
        check((info.applicationInfo.flags & ApplicationInfo.FLAG_ALLOW_BACKUP) == 0, "backup-enabled");
        Set<String> actual = new HashSet<>(); collectAssets("www", "", actual);
        check(actual.equals(new HashSet<>(Arrays.asList(ASSETS))), "unexpected-assets");
        Class<?> policy = target.getClassLoader().loadClass("at.energieagent.austria.ContentPolicy");
        Method asset = policy.getMethod("asset", String.class, String.class);
        for (String relative : ASSETS) {
            check(relative.equals(invoke(asset, null, "https://appassets.androidplatform.net/" + relative, "GET")), "asset-not-allowed");
            try (InputStream input = target.getAssets().open("www/" + relative)) { check(input.read() >= 0, "empty-asset"); }
        }
        check(invoke(asset, null, "https://evil.invalid/day.html", "GET") == null, "foreign-origin-allowed");
        check(invoke(asset, null, "https://appassets.androidplatform.net/day.html?x=1", "GET") == null, "query-allowed");
        check(invoke(asset, null, "https://appassets.androidplatform.net/day.html", "POST") == null, "post-allowed");
        String html;
        try (InputStream input = target.getAssets().open("www/day.html")) { html = new String(bytes(input), StandardCharsets.UTF_8); }
        check(html.contains("connect-src 'self'") && html.contains("worker-src 'self'") && html.contains("wasm-unsafe-eval") && html.contains("frame-src 'none'") && !html.contains("day-client.js"), "wrong-native-document");
    }

    private void collectAssets(String folder, String relative, Set<String> result) throws Exception {
        String[] names = target.getAssets().list(folder);
        check(names != null, "missing-asset-directory");
        for (String name : names) {
            String path = relative.isEmpty() ? name : relative + "/" + name;
            String[] children = target.getAssets().list(folder + "/" + name);
            if (children != null && children.length > 0) collectAssets(folder + "/" + name, path, result);
            else result.add(path);
        }
    }

    private void roundTrip() throws Exception {
        write(TEXT);
        check(TEXT.equals(read()), "roundtrip-failed");
        check(file.exists() && file.length() > 36, "ciphertext-missing");
        SecretKey key = (SecretKey) keyStore().getKey(KEY, null);
        check(key != null && key.getEncoded() == null, "key-exportable-or-missing");
        byte[] ciphertext = readFile(file);
        check(!new String(ciphertext, StandardCharsets.UTF_8).contains("disposableSmokeTest"), "plaintext-on-disk");
        Class<?> adapter = target.getClassLoader().loadClass("at.energieagent.austria.AndroidStorage");
        Method open = adapter.getDeclaredMethod("open", Context.class); open.setAccessible(true);
        store = invoke(open, null, target);
        check(TEXT.equals(read()), "reopen-failed");
    }

    private void bridgeLifecycle() throws Exception {
        Set<String> exposed = new HashSet<>();
        for (Method method : bridgeType.getMethods()) if (method.isAnnotationPresent(JavascriptInterface.class)) exposed.add(method.getName());
        check(exposed.equals(new HashSet<>(Arrays.asList("read", "write", "remove"))), "unexpected-bridge-api");
        Constructor<?> create = bridgeType.getDeclaredConstructor(storeType); create.setAccessible(true);
        Object first = create.newInstance(store), second = null;
        Method close = bridgeType.getDeclaredMethod("close"); close.setAccessible(true);
        try {
            check(reply(first, "write", TEXT).getBoolean("ok"), "bridge-write-failed");
            JSONObject initial = reply(first, "read");
            check(initial.length() == 2 && initial.getBoolean("ok") && TEXT.equals(initial.getString("value")), "bridge-read-invalid");
            second = create.newInstance(store);
            check(reply(second, "remove").getBoolean("ok"), "bridge-delete-failed");
            JSONObject stale = reply(first, "write", "resurrection");
            check(stale.length() == 1 && !stale.getBoolean("ok"), "old-bridge-revived-data");
            check(!reply(first, "read").getBoolean("ok") && !reply(first, "remove").getBoolean("ok"), "old-bridge-not-revoked");
            invoke(close, first);
            check(reply(second, "read").isNull("value"), "old-close-invalidated-new-owner");
            invoke(close, second);
            check(!reply(second, "write", "closed").getBoolean("ok"), "closed-bridge-wrote");
            assertEmpty();
        } finally {
            invoke(close, first); if (second != null) invoke(close, second);
        }
    }

    private JSONObject reply(Object bridge, String name, String... value) throws Exception {
        Method method = value.length == 0 ? bridgeType.getMethod(name) : bridgeType.getMethod(name, String.class);
        return new JSONObject((String) invoke(method, bridge, (Object[]) value));
    }
    private Object read() throws Exception { return invoke(storeType.getMethod("read"), store); }
    private void write(String text) throws Exception { invoke(storeType.getMethod("write", String.class), store, text); }
    private void remove() throws Exception { invoke(storeType.getMethod("remove"), store); }
    private File sibling(String suffix) { return new File(file.getPath() + suffix); }
    private KeyStore keyStore() throws Exception { KeyStore keys = KeyStore.getInstance("AndroidKeyStore"); keys.load(null); return keys; }
    private void assertEmpty() throws Exception {
        for (String suffix : new String[]{"", ".bak", ".new"}) check(!sibling(suffix).exists(), "file-remains");
        check(!keyStore().containsAlias(KEY) && read() == null, "key-or-data-remains");
    }
    private void test(String name, Action action) throws Exception {
        action.run(); passed++; report.append("PASS ").append(name).append('\n');
        Bundle status = new Bundle(); status.putString("stream", "PASS " + name + "\n"); sendStatus(0, status);
    }
    private static void check(boolean condition, String code) { if (!condition) throw new HouseholdV2Smoke.FixedFailure(code); }
    private static void fails(Action action) throws Exception {
        try { action.run(); } catch (Exception expected) { return; }
        throw new AssertionError("expected-rejection");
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
        try (InputStream input = new FileInputStream(file)) { return bytes(input); }
    }
    private static byte[] bytes(InputStream input) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream(); byte[] buffer = new byte[8192]; int count;
        while ((count = input.read(buffer)) != -1) { check(output.size() + count < 6_000_000, "test-read-bound"); output.write(buffer, 0, count); }
        return output.toByteArray();
    }
    private static void writeFile(File file, byte[] value) throws Exception {
        try (FileOutputStream stream = new FileOutputStream(file)) { stream.write(value); stream.getFD().sync(); }
    }
}
