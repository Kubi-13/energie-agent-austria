package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Two explicitly separate invocations on an independently verified fresh emulator.
 * Seed retains only its own generated fake record on success. Verify accepts
 * cleanup ownership only after the supplied ciphertext hash and fixed fake meter
 * have both been verified. This class does not kill or restart any process.
 */
public final class WienerNetzePersistenceInstrumentation extends Instrumentation {
    private static final String TARGET = "at.energieagent.austria.test";
    private static final String VERSION = "0.17.44-test";
    private static final String FILE = "wienernetze-example-access-v1.enc";
    private static final String PREFIX = "energie-wn-example-access-v1-";
    private static final String METER = "AT0010001010012345678901234567890";
    private Bundle arguments;
    private Context target;
    private File directory, file;
    private Class<?> vaultType;
    private Method open;
    private Object vault;
    private boolean ownsSyntheticState, retained, cleanupVerified;
    private String mode, ciphertextHash;

    @Override public void onCreate(Bundle args) { arguments = args == null ? new Bundle() : args; start(); }
    @Override public void onStart() {
        boolean success = false; String failureCode = null;
        try {
            prepare();
            if ("seed".equals(mode)) seed(); else verify();
            success = true;
        } catch (Throwable error) {
            failureCode = error instanceof HouseholdV2Smoke.FixedFailure ? ((HouseholdV2Smoke.FixedFailure) error).code : "persistence-unavailable";
        } finally {
            // A successful seed is the only intentionally retained test state.
            // A failed guard/hash check never grants authority to remove data.
            if (ownsSyntheticState && !(success && retained)) {
                try { cleanup(); } catch (Throwable error) { success = false; failureCode = "persistence-cleanup-failed"; }
            }
            try { closeVault(); } catch (Throwable error) { success = false; failureCode = "persistence-close-failed"; }
            Bundle result = new Bundle();
            result.putString("persistenceResult", success ? "PASS" : "FAIL");
            result.putString("mode", "seed".equals(mode) ? "seed" : "verify".equals(mode) ? "verify" : "refused");
            result.putInt("pid", Process.myPid());
            if (success && ciphertextHash != null) result.putString("ciphertextSha256", ciphertextHash);
            result.putString("retained", success && retained ? "true" : "false");
            result.putString("cleanup", cleanupVerified ? "verified" : success && retained ? "intentionally-retained" : "not-confirmed");
            if (!success) result.putString("failureCode", failureCode == null ? "persistence-unavailable" : failureCode);
            result.putString("coverage", "Separate fixed-fake seed/verify invocations; caller must independently verify a new disposable emulator, force-stop and changed process PID. No real access or network.");
            finish(success ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
        }
    }

    private void prepare() throws Exception {
        mode = arguments.getString("mode");
        check("seed".equals(mode) || "verify".equals(mode), "persistence-explicit-mode-required");
        check("yes".equals(arguments.getString("confirmDisposable")), "persistence-explicit-disposable-required");
        check(Build.HARDWARE.contains("ranchu") || Build.HARDWARE.contains("goldfish"), "persistence-emulator-required");
        check(VERSION.equals(arguments.getString("expectedVersion")), "persistence-wrong-expected-version");
        target = getTargetContext(); check(target != null && TARGET.equals(target.getPackageName()), "persistence-wrong-target");
        PackageInfo installed = target.getPackageManager().getPackageInfo(TARGET, 0);
        long code = Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
        check(VERSION.equals(installed.versionName) && code == 17044, "persistence-wrong-installed-version");
        directory = target.getNoBackupFilesDir().getCanonicalFile();
        File data = new File(target.getApplicationInfo().dataDir).getCanonicalFile();
        check(directory.isDirectory() && directory.getPath().startsWith(data.getPath() + File.separator), "persistence-private-directory");
        file = new File(directory, FILE);
    }
    private void reflect() throws Exception {
        ClassLoader loader = target.getClassLoader();
        vaultType = loader.loadClass("at.energieagent.austria.ExampleAccessVault");
        open = loader.loadClass("at.energieagent.austria.WienerNetzeAccessStorage").getDeclaredMethod("open", Context.class); open.setAccessible(true);
    }
    private void seed() throws Exception {
        HouseholdV2Smoke.assertAllStoresAbsent(target);
        assertOtherStoresAbsent();
        reflect(); vault = invoke(open, null, target);
        // All pre-existing-state checks completed before taking cleanup ownership.
        ownsSyntheticState = true;
        check("absent".equals(state()), "persistence-seed-not-empty"); call("saveExample", METER);
        check("ready".equals(state()), "persistence-seed-not-ready"); assertOtherStoresAbsent(); assertCanonicalRecord();
        check(ownAliases().size() == 1, "persistence-seed-key-count");
        ciphertextHash = sha256(readCiphertext());
        closeVault(); retained = true;
    }
    private void verify() throws Exception {
        String expected = arguments.getString("expectedCiphertextSha256");
        check(expected != null && expected.matches("[0-9a-fA-F]{64}"), "persistence-expected-hash-required");
        assertOtherStoresAbsent(); assertCanonicalRecord();
        String actual = sha256(readCiphertext());
        check(actual.equals(expected.toLowerCase(Locale.ROOT)), "persistence-hash-mismatch");
        check(ownAliases().size() == 1, "persistence-verify-key-count");
        reflect(); vault = invoke(open, null, target);
        check("ready".equals(state()), "persistence-record-not-fixed-example"); call("requireExample", METER);
        check(actual.equals(sha256(readCiphertext())), "persistence-record-changed-during-read");
        assertOtherStoresAbsent(); check(ownAliases().size() == 1, "persistence-key-count-changed");
        // Hash, fake-record/meter identity and complete separation were validated.
        // Only now may this invocation remove this one test's retained material.
        ciphertextHash = actual; ownsSyntheticState = true; cleanup();
    }
    private void cleanup() throws Exception {
        if (!ownsSyntheticState) return;
        closeVault(); vault = invoke(open, null, target); call("clear"); closeVault();
        HouseholdV2Smoke.assertAllStoresAbsent(target); cleanupVerified = true; ownsSyntheticState = false;
    }
    private void closeVault() throws Exception {
        if (vault == null) return;
        Object value = vault; vault = null; invoke(vaultType.getMethod("close"), value);
    }
    private String state() throws Exception { return (String) call("state", METER); }
    private Object call(String name, String... values) throws Exception {
        Class<?>[] types = new Class<?>[values.length]; java.util.Arrays.fill(types, String.class);
        return invoke(vaultType.getMethod(name, types), vault, (Object[]) values);
    }
    private void assertCanonicalRecord() throws Exception {
        for (String suffix : new String[]{"", ".bak", ".new"}) {
            File candidate = new File(directory, FILE + suffix);
            check(candidate.getCanonicalFile().equals(candidate.getAbsoluteFile()) && !Files.isSymbolicLink(candidate.toPath()), "persistence-record-path");
            if (suffix.isEmpty()) check(candidate.isFile() && candidate.length() > 68 && candidate.length() <= 8192, "persistence-record-bound");
            else check(!candidate.exists(), "persistence-unexpected-generation");
        }
    }
    private void assertOtherStoresAbsent() throws Exception {
        for (String name : new String[]{"household-v1.enc", "household-v2.enc", "invoice-setup-v1.enc"}) for (String suffix : new String[]{"", ".bak", ".new"}) {
            File candidate = new File(directory, name + suffix);
            check(!candidate.exists() && candidate.getCanonicalFile().equals(candidate.getAbsoluteFile()) && !Files.isSymbolicLink(candidate.toPath()), "persistence-other-store-present");
        }
        File photos = new File(directory, "meter-documents-v1");
        check(!photos.exists() && photos.getCanonicalFile().equals(photos.getAbsoluteFile()) && !Files.isSymbolicLink(photos.toPath()), "persistence-other-photo-store-present");
        KeyStore source = keys();
        for (String alias : new String[]{"last-manager-private-v1", "energie-household-v2", "energie-invoice-setup-v1", "energie-meter-documents-v1"}) check(!source.containsAlias(alias), "persistence-other-key-present");
    }
    private static Set<String> ownAliases() throws Exception {
        KeyStore source = keys(); Enumeration<String> aliases = source.aliases(); Set<String> own = new HashSet<>(); int count = 0;
        while (aliases.hasMoreElements()) {
            check(++count <= 16384, "persistence-alias-scan-bound"); String alias = aliases.nextElement();
            if (alias.startsWith(PREFIX)) { check(alias.substring(PREFIX.length()).matches("[0-9a-f]{32}"), "persistence-own-alias-format"); own.add(alias); }
        }
        return own;
    }
    private byte[] readCiphertext() throws Exception {
        assertCanonicalRecord();
        try (FileInputStream input = new FileInputStream(file); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024]; int count;
            while ((count = input.read(buffer)) != -1) { check(count > 0 && output.size() + count <= 8192, "persistence-read-bound"); output.write(buffer, 0, count); }
            byte[] bytes = output.toByteArray(); check(bytes.length > 68, "persistence-short-record"); return bytes;
        }
    }
    private static String sha256(byte[] value) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(value); char[] hex = "0123456789abcdef".toCharArray(), result = new char[64];
        for (int i = 0; i < digest.length; i++) { result[i * 2] = hex[(digest[i] & 255) >>> 4]; result[i * 2 + 1] = hex[digest[i] & 15]; }
        return new String(result);
    }
    private static KeyStore keys() throws Exception { KeyStore result = KeyStore.getInstance("AndroidKeyStore"); result.load(null); return result; }
    private static Object invoke(Method method, Object owner, Object... args) throws Exception {
        try { return method.invoke(owner, args); }
        catch (InvocationTargetException error) { Throwable cause = error.getCause(); if (cause instanceof Exception) throw (Exception) cause; if (cause instanceof Error) throw (Error) cause; throw error; }
    }
    private static void check(boolean value, String code) { HouseholdV2Smoke.check(value, code); }
}
