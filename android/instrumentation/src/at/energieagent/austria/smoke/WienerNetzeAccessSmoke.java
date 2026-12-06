package at.energieagent.austria.smoke;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyInfo;
import android.security.keystore.KeyProperties;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Set;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import org.json.JSONObject;

/** Installed example-vault classes only, after the complete empty-disposable-target
 * guard. No real credentials, API, personal data, foreign alias mutation or UI.
 */
final class WienerNetzeAccessSmoke implements AutoCloseable {
    private static final String FILE = "wienernetze-example-access-v1.enc";
    private static final String PREFIX = "energie-wn-example-access-v1-";
    private static final String A = "AT0010001010012345678901234567890", B = "AT0010001010012345678901234567891";
    private static final String[] SUFFIXES = {"", ".bak", ".new"};
    private final Context target;
    private final File directory, file;
    private final Class<?> vaultType, sessionType, bridgeType;
    private final Method open, vaultClose, bridgeClose;
    private Object vault, bridge;
    private boolean ownsSyntheticState;

    WienerNetzeAccessSmoke(Context target) throws Exception {
        HouseholdV2Smoke.assertAllStoresAbsent(target);
        this.target = target; directory = target.getNoBackupFilesDir().getCanonicalFile(); file = new File(directory, FILE);
        ClassLoader loader = target.getClassLoader();
        vaultType = loader.loadClass("at.energieagent.austria.ExampleAccessVault");
        sessionType = loader.loadClass("at.energieagent.austria.WienerNetzeSession");
        bridgeType = loader.loadClass("at.energieagent.austria.WienerNetzeBridge");
        open = loader.loadClass("at.energieagent.austria.WienerNetzeAccessStorage").getDeclaredMethod("open", Context.class); open.setAccessible(true);
        vaultClose = vaultType.getMethod("close"); bridgeClose = bridgeType.getDeclaredMethod("close"); bridgeClose.setAccessible(true);
        vault = invoke(open, null, target);
        // Reflection and all read-only guards precede ownership or mutations.
        ownsSyntheticState = true;
    }

    void verify(HouseholdV2Smoke.Reporter report) throws Exception {
        report.test("example access empty state and native day read provision neither key nor file", () -> {
            check("absent".equals(state(A)), "wn-access-empty-state"); call("requireExample", A);
            Constructor<?> constructor = sessionType.getConstructor(vaultType); Object session = constructor.newInstance(vault);
            Constructor<?> bridgeConstructor = bridgeType.getDeclaredConstructor(sessionType); bridgeConstructor.setAccessible(true); bridge = bridgeConstructor.newInstance(session);
            JSONObject begun = reply("beginExample", new Class<?>[0]); check(begun.getBoolean("ok") && "example".equals(begun.getString("mode")), "wn-access-native-begin");
            String token = begun.getString("session"); check(token.matches("[0-9a-f]{32}"), "wn-access-native-session");
            JSONObject selected = reply("confirmExample", new Class<?>[]{String.class, String.class, boolean.class}, token, A, true);
            check(selected.getBoolean("ok"), "wn-access-native-confirm");
            String yesterday = LocalDate.now(ZoneId.of("Europe/Vienna")).minusDays(1).toString();
            JSONObject day = reply("readDayExample", new Class<?>[]{String.class, String.class}, token, yesterday);
            check(day.getBoolean("ok") && day.getJSONObject("day").getBoolean("demo") && day.getJSONObject("referenceDay").getBoolean("demo"), "wn-access-native-day");
            assertAccessAbsent(); assertOthersAbsent(); closeBridge(); reopen();
        });
        report.test("example access uses installed non-exportable AES-256 key and encrypted private ciphertext", () -> {
            call("saveExample", A); check("ready".equals(state(A)), "wn-access-save-state");
            Set<String> aliases = aliases(); check(aliases.size() == 1, "wn-access-key-count");
            SecretKey key = (SecretKey) keys().getKey(aliases.iterator().next(), null);
            check(key != null && "AES".equals(key.getAlgorithm()) && key.getEncoded() == null, "wn-access-key-exportable");
            KeyInfo info = (KeyInfo) SecretKeyFactory.getInstance("AES", "AndroidKeyStore").getKeySpec(key, KeyInfo.class);
            check(info.getKeySize() == 256 && Arrays.asList(info.getBlockModes()).contains("GCM"), "wn-access-key-policy");
            byte[] ciphertext = readFile(file); check(ciphertext.length > 68 && ciphertext.length <= 8192, "wn-access-cipher-bound");
            String text = new String(ciphertext, StandardCharsets.ISO_8859_1);
            for (String marker : new String[]{A, "EAA-EXAMPLE-ACCESS-V1", "mode=EXAMPLE", "clientId=", "clientSecret=", "apiKey="}) check(!text.contains(marker), "wn-access-plaintext-on-disk");
            assertOthersAbsent();
        });
        report.test("example access reopens and rotation replaces key and nonce while removing the old alias", () -> {
            Object old = vault; byte[] before = readFile(file); Set<String> priorKeys = aliases(); reopen();
            expect(() -> invoke(vaultType.getMethod("state", String.class), old, A), "request-cancelled");
            check("ready".equals(state(A)), "wn-access-reopen"); call("rotateExample", A);
            byte[] after = readFile(file); Set<String> nextKeys = aliases();
            check("ready".equals(state(A)) && nextKeys.size() == 1 && !nextKeys.equals(priorKeys), "wn-access-rotation-key");
            for (String alias : priorKeys) check(!keys().containsAlias(alias), "wn-access-old-alias-remains");
            check(!Arrays.equals(before, after) && !Arrays.equals(Arrays.copyOfRange(before, 40, 52), Arrays.copyOfRange(after, 40, 52)), "wn-access-rotation-nonce");
            assertOthersAbsent();
        });
        report.test("example access rejects wrong meter, tampering and lost key without overwriting ciphertext", () -> {
            byte[] good = readFile(file); Set<String> originalKeys = aliases();
            check("different-meter".equals(state(B)), "wn-access-mismatch-state");
            expect(() -> call("requireExample", B), "different-meter"); expect(() -> call("saveExample", B), "different-meter"); expect(() -> call("rotateExample", B), "different-meter");
            check(Arrays.equals(good, readFile(file)) && originalKeys.equals(aliases()), "wn-access-mismatch-overwrite");
            byte[] damaged = good.clone(); damaged[damaged.length - 1] ^= 1; writeFile(file, damaged);
            expect(() -> state(A), "unavailable"); expect(() -> call("requireExample", A), "unavailable"); expect(() -> call("saveExample", A), "unavailable");
            check(Arrays.equals(damaged, readFile(file)) && originalKeys.equals(aliases()), "wn-access-tamper-overwrite");
            call("clear"); assertAccessAbsent(); call("saveExample", A); byte[] preserved = readFile(file);
            Set<String> owned = aliases(); check(owned.size() == 1, "wn-access-lost-key-count");
            for (String alias : owned) keys().deleteEntry(alias);
            expect(() -> state(A), "unavailable"); expect(() -> call("requireExample", A), "unavailable"); expect(() -> call("saveExample", A), "unavailable");
            check(Arrays.equals(preserved, readFile(file)) && aliases().isEmpty(), "wn-access-lost-key-overwrite");
            call("clear"); assertAccessAbsent(); assertOthersAbsent();
        });
        report.test("example access explicit clear removes every owned generation and orphan alias only", () -> {
            call("saveExample", A); byte[] value = readFile(file); writeFile(sibling(".bak"), value); writeFile(sibling(".new"), new byte[]{1, 2, 3});
            String orphan = PREFIX + "000000000000000000000000000000ab"; check(!keys().containsAlias(orphan), "wn-access-orphan-collision");
            KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(orphan, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).setRandomizedEncryptionRequired(true).build());
            generator.generateKey(); call("clear"); assertAccessAbsent(); assertOthersAbsent(); HouseholdV2Smoke.assertAllStoresAbsent(target);
        });
    }

    private void reopen() throws Exception { vault = invoke(open, null, target); }
    private String state(String meter) throws Exception { return (String) call("state", meter); }
    private Object call(String name, String... values) throws Exception {
        Class<?>[] types = new Class<?>[values.length]; Arrays.fill(types, String.class);
        return invoke(vaultType.getMethod(name, types), vault, (Object[]) values);
    }
    private JSONObject reply(String name, Class<?>[] types, Object... args) throws Exception { return new JSONObject((String) invoke(bridgeType.getMethod(name, types), bridge, args)); }
    private void closeBridge() throws Exception { if (bridge != null) { invoke(bridgeClose, bridge); bridge = null; } }
    private File sibling(String suffix) { return new File(directory, FILE + suffix); }
    private void assertAccessAbsent() throws Exception {
        for (String suffix : SUFFIXES) check(!sibling(suffix).exists() && sibling(suffix).getCanonicalFile().equals(sibling(suffix).getAbsoluteFile()), "wn-access-generation-remains");
        check(aliases().isEmpty(), "wn-access-alias-remains");
    }
    private void assertOthersAbsent() throws Exception {
        for (String name : new String[]{"household-v1.enc", "household-v2.enc", "invoice-setup-v1.enc"}) for (String suffix : SUFFIXES) {
            File candidate = new File(directory, name + suffix);
            check(!candidate.exists() && candidate.getCanonicalFile().equals(candidate.getAbsoluteFile()), "wn-access-other-store-touched");
        }
        for (String alias : new String[]{"last-manager-private-v1", "energie-household-v2", "energie-invoice-setup-v1"}) check(!keys().containsAlias(alias), "wn-access-other-key-touched");
    }
    private static Set<String> aliases() throws Exception {
        Set<String> result = new HashSet<>(); Enumeration<String> values = keys().aliases(); int count = 0;
        while (values.hasMoreElements()) {
            check(++count <= 16384, "wn-access-alias-scan-bound"); String alias = values.nextElement();
            if (alias.startsWith(PREFIX)) { check(alias.substring(PREFIX.length()).matches("[0-9a-f]{32}"), "wn-access-alias-format"); result.add(alias); }
        }
        return result;
    }
    private static KeyStore keys() throws Exception { KeyStore result = KeyStore.getInstance("AndroidKeyStore"); result.load(null); return result; }
    private static Object invoke(Method method, Object owner, Object... args) throws Exception {
        try { return method.invoke(owner, args); }
        catch (InvocationTargetException error) { Throwable cause = error.getCause(); if (cause instanceof Exception) throw (Exception) cause; if (cause instanceof Error) throw (Error) cause; throw error; }
    }
    private static void expect(HouseholdV2Smoke.Action action, String code) throws Exception {
        try { action.run(); } catch (Exception error) {
            check("at.energieagent.austria.ExampleAccessVault$VaultException".equals(error.getClass().getName()), "wn-access-unexpected-failure-type");
            check(code.equals(error.getClass().getMethod("code").invoke(error)), "wn-access-unexpected-failure-code"); return;
        }
        throw new HouseholdV2Smoke.FixedFailure("wn-access-expected-rejection");
    }
    private static byte[] readFile(File file) throws Exception {
        try (FileInputStream input = new FileInputStream(file); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024]; int count;
            while ((count = input.read(buffer)) != -1) { check(count > 0 && output.size() + count <= 8192, "wn-access-test-read-bound"); output.write(buffer, 0, count); }
            return output.toByteArray();
        }
    }
    private static void writeFile(File file, byte[] value) throws Exception { try (FileOutputStream output = new FileOutputStream(file)) { output.write(value); output.getFD().sync(); } }
    private static void check(boolean value, String code) { HouseholdV2Smoke.check(value, code); }
    @Override public void close() throws Exception {
        if (!ownsSyntheticState) return;
        closeBridge(); if (vault != null) invoke(vaultClose, vault);
        // A fresh own lease can clean an ambiguous or deliberately damaged record.
        // Never clear a guard failure or delete any other namespace.
        reopen(); call("clear"); invoke(vaultClose, vault); assertAccessAbsent(); assertOthersAbsent(); HouseholdV2Smoke.assertAllStoresAbsent(target);
        ownsSyntheticState = false;
    }
}
