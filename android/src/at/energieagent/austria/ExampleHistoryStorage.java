package at.energieagent.austria;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.system.Os;
import android.system.OsConstants;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Fixed separate no-backup example history; never opens household, photo or access stores. */
final class ExampleHistoryStorage implements ExampleHistory.Store {
    private static final String FILE = "example-consumption-history-v1.enc", ALIAS = "energie-example-history-v1";
    private static final Object IO = new Object();
    private final EncryptedStore encrypted;
    private final ExampleScenario scenario;
    private ExampleHistoryStorage(Context context, ExampleScenario scenario) {
        if (context == null || scenario == null) throw new IllegalArgumentException("history-storage-unavailable");
        this.scenario=scenario;
        encrypted = new EncryptedStore(new Disk(new File(context.getNoBackupFilesDir(), scenario.fileName())), new Keys(scenario.keyAlias()));
    }
    static ExampleHistoryStorage open(Context context) { return open(context,ExampleScenario.WIEN); }
    static ExampleHistoryStorage open(Context context, ExampleScenario scenario) { return new ExampleHistoryStorage(context.getApplicationContext(),scenario); }
    private ExampleHistory.State checked(String text) throws Exception {
        ExampleHistory.State state=decode(text);
        if(state!=null&&!scenario.accepts(state.meterId))throw unavailable();
        return state;
    }
    @Override public ExampleHistory.State read() throws Exception {
        synchronized (IO) { return checked(encrypted.read()); }
    }
    @Override public void write(ExampleHistory.State state) throws Exception {
        synchronized (IO) {
            if (state == null) throw unavailable();
            if (!scenario.accepts(state.meterId)) throw unavailable();
            // Validate the existing plaintext too: authenticated but invalid JSON
            // or schema is not authority to replace a damaged record.
            checked(encrypted.read());
            Map<String, Object> canonical = ExampleHistory.State.fromMap(state.toMap()).toMap();
            String text = new JSONObject(canonical).toString();
            if (text == null || text.length() > EncryptedStore.MAX_CHARS) throw unavailable();
            encrypted.write(text);
            ExampleHistory.State check = checked(encrypted.read());
            if (check == null || !canonical.equals(check.toMap())) throw unavailable();
        }
    }
    @Override public void remove() throws Exception {
        synchronized (IO) {
            encrypted.remove();
            if (encrypted.read() != null || new Keys(scenario.keyAlias()).existing() != null) throw unavailable();
        }
    }
    private static ExampleHistory.State decode(String text) throws Exception {
        if (text == null) return null;
        if (text.length() > EncryptedStore.MAX_CHARS) throw unavailable();
        Object value = new Decoder(text).parse();
        if (!(value instanceof Map)) throw unavailable();
        @SuppressWarnings("unchecked") Map<String, Object> map = (Map<String, Object>) value;
        return ExampleHistory.State.fromMap(map);
    }
    static Map<String,Object> decodePortable(String text) throws Exception {
        if (text == null || text.length() == 0 || text.length() > 1_200_000) throw unavailable();
        Object value = new Decoder(text).parse();
        if (!(value instanceof Map)) throw unavailable();
        @SuppressWarnings("unchecked") Map<String,Object> map = (Map<String,Object>) value;
        return ExampleHistory.normalizePortable(map);
    }
    private static IOException unavailable() { return new IOException("history-storage-unavailable"); }

    /** Strict, bounded JSON structure; platform JSON decodes only prechecked quoted strings. */
    private static final class Decoder {
        final String text; int at, nodes;
        Decoder(String text) { this.text = text; }
        Object parse() throws Exception { Object value = value(0); space(); if (at != text.length()) throw unavailable(); return value; }
        void space() { while (at < text.length() && " \t\r\n".indexOf(text.charAt(at)) >= 0) at++; }
        char next() throws Exception { if (at >= text.length()) throw unavailable(); return text.charAt(at++); }
        Object value(int depth) throws Exception {
            if (depth > 32 || ++nodes > 100_000) throw unavailable(); space(); char c = next();
            if (c == '{') {
                Map<String, Object> result = new LinkedHashMap<>(); space(); if (at < text.length() && text.charAt(at) == '}') { at++; return result; }
                while (true) {
                    space(); if (next() != '"') throw unavailable(); String key = string();
                    if (key.length() > 128 || result.containsKey(key)) throw unavailable(); space(); if (next() != ':') throw unavailable();
                    result.put(key, value(depth + 1)); space(); c = next(); if (c == '}') return result; if (c != ',') throw unavailable();
                }
            }
            if (c == '[') {
                List<Object> result = new ArrayList<>(); space(); if (at < text.length() && text.charAt(at) == ']') { at++; return result; }
                while (true) { result.add(value(depth + 1)); space(); c = next(); if (c == ']') return result; if (c != ',') throw unavailable(); }
            }
            if (c == '"') return string();
            int begin = at - 1;
            while (at < text.length() && ",]} \t\r\n".indexOf(text.charAt(at)) < 0) at++;
            String token = text.substring(begin, at); if (token.length() > 64) throw unavailable();
            if (token.equals("null")) return null; if (token.equals("true")) return true; if (token.equals("false")) return false;
            if (!token.matches("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?")) throw unavailable();
            try {
                if (token.indexOf('.') < 0 && token.indexOf('e') < 0 && token.indexOf('E') < 0) return Long.valueOf(token);
                Double number = Double.valueOf(token); if (!Double.isFinite(number)) throw unavailable(); return number;
            } catch (NumberFormatException error) { throw unavailable(); }
        }
        String string() throws Exception {
            int begin = at - 1;
            while (true) {
                char c = next();
                if (c < 0x20) throw unavailable();
                if (c == '"') { Object value = new JSONTokener(text.substring(begin, at)).nextValue(); if (!(value instanceof String)) throw unavailable(); return (String) value; }
                if (c == '\\') {
                    char escaped = next(); if ("\"\\/bfnrtu".indexOf(escaped) < 0) throw unavailable();
                    if (escaped == 'u') for (int i = 0; i < 4; i++) if ("0123456789abcdefABCDEF".indexOf(next()) < 0) throw unavailable();
                }
            }
        }
    }

    private static final class Disk implements EncryptedStore.BlobStore {
        private final File base; private final AtomicFile atomic;
        Disk(File base) { this.base = base; atomic = new AtomicFile(base); }
        private File generation(String suffix) throws Exception {
            File value = new File(base.getPath() + suffix);
            if (Files.isSymbolicLink(value.toPath()) || !value.getCanonicalFile().getParentFile().equals(base.getParentFile().getCanonicalFile())) throw unavailable();
            if (value.exists() && (!value.isFile() || value.length() > EncryptedStore.MAX_BLOB_BYTES)) throw unavailable();
            return value;
        }
        private void syncDirectory() throws Exception {
            FileDescriptor descriptor = Os.open(base.getParentFile().getAbsolutePath(), OsConstants.O_RDONLY | OsConstants.O_CLOEXEC, 0);
            try { if (!OsConstants.S_ISDIR(Os.fstat(descriptor).st_mode)) throw unavailable(); Os.fsync(descriptor); } finally { Os.close(descriptor); }
        }
        @Override public byte[] read() throws Exception {
            File main = generation(""), backup = generation(".bak"), next = generation(".new");
            if (next.exists()) throw unavailable(); if (!main.exists() && !backup.exists()) return null;
            try (FileInputStream input = atomic.openRead(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192]; int count;
                while ((count = input.read(buffer)) != -1) { if (count == 0 || output.size() + count > EncryptedStore.MAX_BLOB_BYTES) throw unavailable(); output.write(buffer, 0, count); }
                return output.toByteArray();
            }
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            if (ciphertext == null || ciphertext.length > EncryptedStore.MAX_BLOB_BYTES) throw unavailable(); read(); FileOutputStream output = null;
            try {
                output = atomic.startWrite(); output.write(ciphertext); output.flush(); output.getFD().sync(); atomic.finishWrite(output); output = null; syncDirectory();
                if (!Arrays.equals(ciphertext, read())) throw unavailable();
            } catch (Exception error) { if (output != null) atomic.failWrite(output); throw error; }
        }
        @Override public void remove() throws Exception {
            // Explicit recovery must also remove malformed records and dangling
            // links, without following them or recursively touching a directory.
            for (String suffix : new String[]{"", ".bak", ".new"}) {
                File value = new File(base.getPath() + suffix);
                if (!value.getAbsoluteFile().getParentFile().equals(base.getAbsoluteFile().getParentFile())) throw unavailable();
                Files.deleteIfExists(value.toPath()); if (Files.exists(value.toPath(), LinkOption.NOFOLLOW_LINKS)) throw unavailable();
            }
            syncDirectory();
        }
    }
    private static final class Keys implements EncryptedStore.KeyProvider {
        private final String alias;
        Keys(String alias) { this.alias=alias; }
        private KeyStore store() throws Exception { KeyStore value = KeyStore.getInstance("AndroidKeyStore"); value.load(null); return value; }
        @Override public SecretKey existing() throws Exception {
            KeyStore source = store(); if (!source.containsAlias(alias)) return null; java.security.Key value = source.getKey(alias, null);
            if (!(value instanceof SecretKey)) throw unavailable(); return (SecretKey) value;
        }
        @Override public SecretKey create() throws Exception {
            if (store().containsAlias(alias)) throw unavailable(); KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @Override public void remove() throws Exception { KeyStore source = store(); source.deleteEntry(alias); if (source.containsAlias(alias)) throw unavailable(); }
    }
}
