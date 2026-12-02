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

/** Android-only adapters. No caller-supplied path or key alias is accepted. */
final class AndroidStorage {
    private static final String KEY_ALIAS = "last-manager-private-v1";
    private AndroidStorage() {}

    static EncryptedStore open(Context context) {
        File location = new File(context.getNoBackupFilesDir(), "household-v1.enc");
        return new EncryptedStore(new Disk(location), new Keys());
    }

    private static final class Disk implements EncryptedStore.BlobStore {
        private final File base;
        private final AtomicFile atomic;
        Disk(File base) { this.base = base; this.atomic = new AtomicFile(base); }

        @Override public byte[] read() throws Exception {
            if (!base.exists() && !new File(base.getPath() + ".bak").exists()) {
                // An unfinished first write must not be silently treated as a fresh store.
                if (new File(base.getPath() + ".new").exists()) throw new IOException("incomplete-write");
                return null;
            }
            try (FileInputStream input = atomic.openRead(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("record-too-large");
                    output.write(buffer, 0, count);
                }
                return output.toByteArray();
            }
        }

        @Override public void write(byte[] ciphertext) throws Exception {
            if (ciphertext == null || ciphertext.length > EncryptedStore.MAX_BLOB_BYTES) throw new IOException("record-too-large");
            FileOutputStream output = null;
            try {
                output = atomic.startWrite();
                output.write(ciphertext);
                // AtomicFile.finishWrite() does not surface every fsync/rename failure.
                output.getFD().sync();
                atomic.finishWrite(output);
                output = null;
                if (!Arrays.equals(ciphertext, read())) throw new IOException("write-not-committed");
            } catch (Exception error) {
                if (output != null) atomic.failWrite(output);
                throw error;
            }
        }

        @Override public void remove() throws Exception {
            atomic.delete();
            // AtomicFile.delete() returns void. Verify all generations, including API-level variants.
            for (String suffix : new String[]{"", ".bak", ".new"}) {
                File file = new File(base.getPath() + suffix);
                if (file.exists() && !file.delete()) throw new IOException("delete-failed");
                if (file.exists()) throw new IOException("delete-failed");
            }
        }
    }

    private static final class Keys implements EncryptedStore.KeyProvider {
        private KeyStore keyStore() throws Exception {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            return store;
        }
        @Override public SecretKey existing() throws Exception {
            KeyStore store = keyStore();
            if (!store.containsAlias(KEY_ALIAS)) return null;
            java.security.Key key = store.getKey(KEY_ALIAS, null);
            if (!(key instanceof SecretKey)) throw new IOException("invalid-key");
            return (SecretKey) key;
        }
        @Override public SecretKey create() throws Exception {
            if (keyStore().containsAlias(KEY_ALIAS)) throw new IOException("key-already-exists");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @Override public void remove() throws Exception {
            KeyStore store = keyStore();
            if (store.containsAlias(KEY_ALIAS)) store.deleteEntry(KEY_ALIAS);
            if (store.containsAlias(KEY_ALIAS)) throw new IOException("key-delete-failed");
        }
    }
}
