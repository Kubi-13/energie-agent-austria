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
import java.util.Arrays;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Fixed REAL pilot files, isolated from examples, household and access storage.
 * App-private UID + noBackupFilesDir + independent Android Keystore alias per profile.
 * Filesystem deletion removes local entries; physical flash erasure is not claimed. */
final class PilotHistoryStorage {
    private PilotHistoryStorage() {}
    static PilotHistoryStore open(Context context,String profile) {
        if(context==null||profile==null||!profile.matches("[0-9a-f]{32}"))throw new IllegalArgumentException("pilot-history-profile");
        Context app=context.getApplicationContext();
        return new PilotHistoryStore(profile,new Disk(new File(app.getNoBackupFilesDir(),"wienernetze-pilot-history-v1-"+profile+".enc")),new Keys("energie-wn-pilot-history-v1-"+profile));
    }
    private static IOException unavailable(){return new IOException("history-storage-unavailable");}
    private static final class Disk implements EncryptedStore.BlobStore {
        private final File base; private final AtomicFile atomic;
        Disk(File base) { this.base = base; atomic = new AtomicFile(base); }
        private File generation(String suffix) throws Exception {
            File value = new File(base.getPath() + suffix);
            if (Files.isSymbolicLink(base.getParentFile().toPath()) || !base.getParentFile().isDirectory() || Files.isSymbolicLink(value.toPath()) || !value.getCanonicalFile().getParentFile().equals(base.getParentFile().getCanonicalFile())) throw unavailable();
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
                output = atomic.startWrite(); output.write(ciphertext); output.flush(); output.getFD().sync(); atomic.finishWrite(output); output = null; Os.chmod(base.getAbsolutePath(), 0600); syncDirectory();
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
