package at.energieagent.austria;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import android.util.Base64;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import org.json.JSONArray;
import org.json.JSONObject;

/** Separately encrypted, opt-in meter photos. Read/list operations create neither files nor keys. */
final class MeterDocumentsStorage {
    private static final String ALIAS = "energie-meter-documents-v1";
    // Activity recreation may leave an older cancelled worker finishing rollback.
    // All instances in this process serialize reads and mutations of this collection.
    private static final Object COLLECTION = new Object();
    private final File directory;
    private final Keys keys = new Keys();
    MeterDocumentsStorage(Context context) { directory = new File(context.getNoBackupFilesDir(), "meter-documents-v1"); }

    synchronized JSONArray list() throws Exception {
        synchronized (COLLECTION) {
        JSONArray result = new JSONArray();
        for (String id : ids()) result.put(metadata(record(id)));
        return result;
        }
    }
    synchronized JSONObject load(String id) throws Exception {
        synchronized (COLLECTION) {
        JSONObject data = record(id), result = metadata(data);
        return result.put("image", data.getString("image"));
        }
    }
    synchronized JSONObject snapshot() throws Exception {
        return snapshot(Math.min(MeterDocumentsPolicy.MAX_ARCHIVE_CHARS, BackupTransferBudget.currentPlaintextLimit()));
    }
    synchronized JSONObject snapshot(int characterLimit) throws Exception {
        synchronized (COLLECTION) {
        if (characterLimit < 512 || characterLimit > MeterDocumentsPolicy.MAX_ARCHIVE_CHARS) throw new IOException("backup-resource-limit");
        JSONArray documents = new JSONArray();JSONArray revision = new JSONArray();
        long admittedCharacters = 512;
        for (String id : ids()) {
            JSONObject data = record(id);
            // Count the existing image string before portable() decodes/re-encodes
            // it. Reject the whole archive, never omit a photo or mutate storage.
            admittedCharacters += data.getString("image").length() + 4096L;
            if (admittedCharacters > characterLimit) throw new IOException("backup-resource-limit");
            JSONObject portable = portable(data, false);
            documents.put(portable);revision.put(new JSONArray().put(id).put(fingerprint(portable)));
        }
        return new JSONObject().put("revision", hash(revision.toString())).put("documents", documents);
        }
    }
    synchronized JSONObject planRestore(JSONArray documents) throws Exception {
        synchronized (COLLECTION) {
        Prepared prepared = prepareRestore(documents);
        return planned(prepared);
        }
    }
    interface Commit { void run(MeterDocumentsImport.Guard mutation) throws Exception; }
    synchronized JSONObject restore(JSONArray documents, String expectedRevision, Commit commit) throws Exception {
        synchronized (COLLECTION) {
        if (!MeterDocumentsPolicy.revision(expectedRevision) || commit == null) throw new IOException("invalid-revision");
        Prepared prepared = prepareRestore(documents);
        if (!expectedRevision.equals(prepared.revision)) throw new IOException("documents-changed");
        Set<String> reserved = new HashSet<>();
        MeterDocumentsImport.append(prepared.plan, new MeterDocumentsImport.IO() {
            @Override public void add(String id, String payload) throws Exception {
                commit.run(() -> {
                    // This random ID is local; neither old nor supplied IDs are write targets.
                    for (String suffix : new String[]{"", ".bak", ".new"})
                        if (new File(file(id).getPath() + suffix).exists()) throw new IOException("id-collision");
                    if (!directory.exists() && !directory.mkdirs() || !directory.isDirectory()) throw new IOException("storage-unavailable");
                    if (!reserved.add(id)) throw new IOException("id-collision");
                    JSONObject incoming = new JSONObject(payload);
                    JSONObject data = new JSONObject().put("version", 1).put("id", id);
                    for (String key : new String[]{"createdAt", "operatorId", "meterId", "serialNumber", "model", "image"}) data.put(key, incoming.get(key));
                    store(id).write(data.toString());
                    if (!data.toString().equals(record(id).toString())) throw new IOException("write-not-verified");
                });
            }
            @Override public void removeNew(String id) throws Exception { if (reserved.remove(id)) new Disk(file(id)).remove(); }
        }, () -> commit.run(() -> {}));
        // A process death may leave some appended records. A retry deduplicates those records.
        return new JSONObject().put("imported", prepared.plan.additions.size()).put("skipped", prepared.plan.skipped).put("total", prepared.plan.total);
        }
    }
    private static final class Prepared {
        final String revision;final MeterDocumentsImport.Plan plan;
        Prepared(String revision, MeterDocumentsImport.Plan plan) { this.revision = revision;this.plan = plan; }
    }
    private Prepared prepareRestore(JSONArray documents) throws Exception {
        if (documents == null || documents.length() > MeterDocumentsPolicy.MAX_DOCUMENTS) throw new IOException("document-limit");
        JSONObject current = snapshot();JSONArray present = current.getJSONArray("documents");
        List<String> existing = new ArrayList<>();
        for (int index = 0; index < present.length(); index++) existing.add(fingerprint(present.getJSONObject(index)));
        List<MeterDocumentsImport.Entry> requested = new ArrayList<>();Set<String> providedIds = new HashSet<>();
        for (int index = 0; index < documents.length(); index++) {
            if (Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
            Object item = documents.get(index);if (!(item instanceof JSONObject)) throw new IOException("invalid-document");
            JSONObject clean = portable((JSONObject) item, true);
            if (!providedIds.add(clean.getString("id"))) throw new IOException("duplicate-id");
            requested.add(new MeterDocumentsImport.Entry(fingerprint(clean), clean.toString()));
        }
        return new Prepared(current.getString("revision"), MeterDocumentsImport.plan(existing, requested));
    }
    private static JSONObject planned(Prepared prepared) throws Exception {
        return new JSONObject().put("revision", prepared.revision).put("imported", prepared.plan.additions.size()).put("skipped", prepared.plan.skipped).put("total", prepared.plan.total);
    }
    private static JSONObject portable(JSONObject data, boolean incoming) throws Exception {
        String[] names = {"id", "createdAt", "operatorId", "meterId", "serialNumber", "model", "image"};
        if (data.length() != (incoming ? names.length : names.length + 1)) throw new IOException("invalid-document-fields");
        for (String name : names) if (!data.has(name)) throw new IOException("missing-document-field");
        String id = data.getString("id");if (!MeterDocumentsPolicy.id(id)) throw new IOException("invalid-id");
        Object rawDate = data.get("createdAt");
        if (!(rawDate instanceof Number) || ((Number) rawDate).doubleValue() != ((Number) rawDate).longValue()) throw new IOException("invalid-date");
        long date = ((Number) rawDate).longValue();if (date < 0 || date > 4102444800000L) throw new IOException("invalid-date");
        if (incoming && date > System.currentTimeMillis() + 300000L) throw new IOException("future-photo-date");
        String operator = nullableString(data, "operatorId"), meter = nullableString(data, "meterId");
        String serial = nullableString(data, "serialNumber"), model = nullableString(data, "model");
        MeterDocumentsPolicy.metadata(operator, meter, serial, model);
        String text = data.getString("image");
        if (!text.startsWith("data:image/jpeg;base64,") || text.length() > 874000 || !text.substring(23).matches("[A-Za-z0-9+/]+={0,2}")) throw new IOException("invalid-photo");
        byte[] bytes = Base64.decode(text.substring(23), Base64.NO_WRAP), clean = null;
        Bitmap decoded = null;
        try {
            if (!Base64.encodeToString(bytes, Base64.NO_WRAP).equals(text.substring(23))) throw new IOException("invalid-photo-encoding");
            clean = MeterDocumentsPolicy.archiveJpeg(bytes);
            if (incoming) {
                BitmapFactory.Options bounds = new BitmapFactory.Options();bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(clean, 0, clean.length, bounds);
                if (!"image/jpeg".equals(bounds.outMimeType) || bounds.outWidth < 1 || bounds.outWidth > 1600 || bounds.outHeight < 1 || bounds.outHeight > 1600)
                    throw new IOException("invalid-photo-dimensions");
                decoded = BitmapFactory.decodeByteArray(clean, 0, clean.length);
                if (decoded == null) throw new IOException("invalid-photo-pixels");
            }
            JSONObject out = new JSONObject();for (String name : names) out.put(name, data.get(name));
            out.put("image", "data:image/jpeg;base64," + Base64.encodeToString(clean, Base64.NO_WRAP));
            return out;
        } finally { Arrays.fill(bytes, (byte) 0);if (clean != null) Arrays.fill(clean, (byte) 0);if (decoded != null) decoded.recycle(); }
    }
    private static String fingerprint(JSONObject data) throws Exception {
        JSONArray fields = new JSONArray();
        for (String name : new String[]{"createdAt", "operatorId", "meterId", "serialNumber", "model", "image"}) fields.put(data.get(name));
        return hash(fields.toString());
    }
    private static String hash(String value) throws Exception {
        byte[] source = value.getBytes(StandardCharsets.UTF_8), digest = null;
        try {
            digest = MessageDigest.getInstance("SHA-256").digest(source);StringBuilder text = new StringBuilder(64);
            for (byte item : digest) text.append(String.format(java.util.Locale.ROOT, "%02x", item & 255));return text.toString();
        } finally { Arrays.fill(source, (byte) 0);if (digest != null) Arrays.fill(digest, (byte) 0); }
    }
    synchronized JSONObject save(String image, String operator, String meter, String serial, String model) throws Exception {
        synchronized (COLLECTION) {
        MeterDocumentsPolicy.metadata(operator, meter, serial, model);
        List<String> existing = ids();
        // Verify every prior record before creating another one. Corruption is visible to the caller.
        for (String id : existing) record(id);
        if (existing.size() >= MeterDocumentsPolicy.MAX_DOCUMENTS) throw new IOException("document-limit");
        if (!directory.exists() && !directory.mkdirs() || !directory.isDirectory()) throw new IOException("storage-unavailable");
        String id = UUID.randomUUID().toString().replace("-", "");
        JSONObject data = new JSONObject().put("version", 1).put("id", id).put("createdAt", System.currentTimeMillis())
            .put("operatorId", nullable(operator)).put("meterId", nullable(meter)).put("serialNumber", nullable(serial))
            .put("model", nullable(model)).put("image", image);
        store(id).write(data.toString());
        JSONObject check = record(id);
        if (!data.toString().equals(check.toString())) throw new IOException("write-not-verified");
        return metadata(check);
        }
    }
    synchronized void remove(String id) throws Exception {
        synchronized (COLLECTION) {
        record(id);
        store(id).remove();
        }
    }
    synchronized void clear() throws Exception {
        synchronized (COLLECTION) {
        for (String id : ids()) new Disk(file(id)).remove();
        if (!ids().isEmpty()) throw new IOException("deletion-incomplete");
        keys.removeKey();
        }
    }
    private JSONObject record(String id) throws Exception {
        String text = store(id).read();
        if (text == null) throw new IOException("document-not-found");
        JSONObject data = new JSONObject(text);
        if (data.length() != 8 || data.getInt("version") != 1 || !id.equals(data.getString("id"))) throw new IOException("invalid-record");
        String operator = nullableString(data, "operatorId"), meter = nullableString(data, "meterId");
        String serial = nullableString(data, "serialNumber"), model = nullableString(data, "model");
        MeterDocumentsPolicy.metadata(operator, meter, serial, model);
        long date = data.getLong("createdAt");
        if (date < 0 || date > 4102444800000L) throw new IOException("invalid-date");
        String image = data.getString("image");
        if (!image.startsWith("data:image/jpeg;base64,") || image.length() > 900000 || !image.substring(23).matches("[A-Za-z0-9+/]+={0,2}")) throw new IOException("invalid-image");
        return data;
    }
    private List<String> ids() throws IOException {
        if (!directory.exists()) return Collections.emptyList();
        File[] files = directory.listFiles();
        if (files == null) throw new IOException("storage-unavailable");
        Set<String> found = new HashSet<>();
        for (File file : files) {
            String name = file.getName();
            if (!file.isFile() || !name.matches("[a-f0-9]{32}\\.enc(?:\\.bak|\\.new)?")) throw new IOException("invalid-directory");
            found.add(name.substring(0, 32));
        }
        if (found.size() > MeterDocumentsPolicy.MAX_DOCUMENTS) throw new IOException("document-limit");
        List<String> result = new ArrayList<>(found);Collections.sort(result);return result;
    }
    private File file(String id) throws IOException {
        if (!MeterDocumentsPolicy.id(id)) throw new IOException("invalid-id");
        File file = new File(directory, id + ".enc");
        if (!file.getCanonicalFile().getParentFile().equals(directory.getCanonicalFile())) throw new IOException("invalid-path");
        return file;
    }
    private EncryptedStore store(String id) throws IOException { return new EncryptedStore(new Disk(file(id)), keys); }
    private static Object nullable(String value) { return value == null ? JSONObject.NULL : value; }
    static String nullableString(JSONObject data, String name) throws Exception {
        if (!data.has(name)) throw new IOException("missing-field");
        Object value = data.get(name);
        if (value == JSONObject.NULL) return null;
        if (!(value instanceof String)) throw new IOException("invalid-field");
        return (String) value;
    }
    private static JSONObject metadata(JSONObject data) throws Exception {
        JSONObject out = new JSONObject();
        for (String key : new String[]{"id", "createdAt", "operatorId", "meterId", "serialNumber", "model"}) out.put(key, data.get(key));
        return out;
    }
    private static final class Disk implements EncryptedStore.BlobStore {
        private final File base;
        private final AtomicFile atomic;
        Disk(File file) { base = file;atomic = new AtomicFile(file); }
        @Override public byte[] read() throws Exception {
            if (!base.exists() && !new File(base.getPath() + ".bak").exists()) {
                if (new File(base.getPath() + ".new").exists()) throw new IOException("incomplete-write");
                return null;
            }
            try (FileInputStream input = atomic.openRead(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];int count;
                while ((count = input.read(buffer)) != -1) {
                    if (count == 0 || output.size() + count > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("invalid-record");
                    output.write(buffer, 0, count);
                }
                return output.toByteArray();
            }
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            if (ciphertext == null || ciphertext.length > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("record-too-large");
            FileOutputStream output = null;
            try {
                output = atomic.startWrite();output.write(ciphertext);output.getFD().sync();atomic.finishWrite(output);output = null;
                if (!Arrays.equals(ciphertext, read())) throw new IOException("write-not-verified");
            } catch (Exception failure) { if (output != null) atomic.failWrite(output);throw failure; }
        }
        @Override public void remove() throws Exception {
            atomic.delete();
            for (String suffix : new String[]{"", ".bak", ".new"}) {
                File file = new File(base.getPath() + suffix);
                if (file.exists() && !file.delete() || file.exists()) throw new IOException("delete-failed");
            }
        }
    }
    private static final class Keys implements EncryptedStore.KeyProvider {
        private KeyStore keyStore() throws Exception { KeyStore value = KeyStore.getInstance("AndroidKeyStore");value.load(null);return value; }
        @Override public SecretKey existing() throws Exception {
            KeyStore store = keyStore();if (!store.containsAlias(ALIAS)) return null;
            java.security.Key key = store.getKey(ALIAS, null);
            if (!(key instanceof SecretKey)) throw new IOException("invalid-key");return (SecretKey) key;
        }
        @Override public SecretKey create() throws Exception {
            if (keyStore().containsAlias(ALIAS)) throw new IOException("key-already-exists");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @Override public void remove() { /* Other document records retain their shared key. */ }
        void removeKey() throws Exception {
            KeyStore store = keyStore();if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
            if (store.containsAlias(ALIAS)) throw new IOException("key-delete-failed");
        }
    }
}
