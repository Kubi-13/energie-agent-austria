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
import java.util.Arrays;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** New opt-in household only. Never discovers, opens or migrates any earlier store. */
final class HouseholdStorage {
    private static final String ALIAS = "energie-household-v2";
    private HouseholdStorage() {}
    static EncryptedStore open(Context context) {
        return new EncryptedStore(new Disk(new File(context.getNoBackupFilesDir(), "household-v2.enc")), new Keys());
    }
    private static final class Disk implements EncryptedStore.BlobStore {
        private final File base;
        private final AtomicFile atomic;
        Disk(File file) { base = file; atomic = new AtomicFile(file); }
        @Override public byte[] read() throws Exception {
            if (!base.exists() && !new File(base.getPath() + ".bak").exists()) {
                if (new File(base.getPath() + ".new").exists()) throw new IOException("incomplete-write");
                return null;
            }
            try (FileInputStream input = atomic.openRead(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192]; int count;
                while ((count = input.read(buffer)) != -1) {
                    if (count == 0) throw new IOException("no-progress");
                    if (out.size() + count > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("record-too-large");
                    out.write(buffer, 0, count);
                }
                return out.toByteArray();
            }
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            if (ciphertext == null || ciphertext.length > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("record-too-large");
            FileOutputStream output = null;
            try {
                output = atomic.startWrite(); output.write(ciphertext); output.getFD().sync();
                atomic.finishWrite(output); output = null;
                if (!Arrays.equals(ciphertext, read())) throw new IOException("write-not-committed");
            } catch (Exception failure) { if (output != null) atomic.failWrite(output); throw failure; }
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
        private KeyStore keyStore() throws Exception { KeyStore value = KeyStore.getInstance("AndroidKeyStore"); value.load(null); return value; }
        @Override public SecretKey existing() throws Exception {
            KeyStore store = keyStore(); if (!store.containsAlias(ALIAS)) return null;
            java.security.Key key = store.getKey(ALIAS, null);
            if (!(key instanceof SecretKey)) throw new IOException("invalid-key");
            return (SecretKey) key;
        }
        @Override public SecretKey create() throws Exception {
            if (keyStore().containsAlias(ALIAS)) throw new IOException("key-already-exists");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @Override public void remove() throws Exception {
            KeyStore store = keyStore(); if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
            if (store.containsAlias(ALIAS)) throw new IOException("key-delete-failed");
        }
    }
}
