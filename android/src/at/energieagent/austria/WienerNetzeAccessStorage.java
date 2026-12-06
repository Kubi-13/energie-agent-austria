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
import java.util.Enumeration;
import java.util.List;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Fixed, separate, no-backup fake-access namespace. Does not discover other stores. */
final class WienerNetzeAccessStorage {
    private static final String FILE = "wienernetze-example-access-v1.enc";
    private static final String PREFIX = "energie-wn-example-access-v1-";
    private static final Object OWNERS = new Object();
    private static ExampleAccessVault owner;
    private WienerNetzeAccessStorage() {}
    static ExampleAccessVault open(Context context) {
        synchronized (OWNERS) {
            if (owner != null) owner.close();
            owner = new ExampleAccessVault(new Disk(new File(context.getNoBackupFilesDir(), FILE)), new Keys());
            return owner;
        }
    }
    private static void validId(String id) throws IOException { if (id == null || !id.matches("[0-9a-f]{32}")) throw new IOException("access-unavailable"); }
    private static final class Disk implements ExampleAccessVault.BlobStore {
        private final File base;
        private final AtomicFile atomic;
        Disk(File base) { this.base = base; this.atomic = new AtomicFile(base); }
        private File generation(String suffix) throws IOException {
            File value = new File(base.getPath() + suffix);
            if (Files.isSymbolicLink(value.toPath()) || !value.getCanonicalFile().getParentFile().equals(base.getParentFile().getCanonicalFile())) throw new IOException("access-unavailable");
            if (value.exists() && (!value.isFile() || value.length() > ExampleAccessVault.MAX_BLOB_BYTES)) throw new IOException("access-unavailable");
            return value;
        }
        private void syncDirectory() throws Exception {
            FileDescriptor descriptor = Os.open(base.getParentFile().getAbsolutePath(), OsConstants.O_RDONLY | OsConstants.O_CLOEXEC, 0);
            try { if (!OsConstants.S_ISDIR(Os.fstat(descriptor).st_mode)) throw new IOException("access-unavailable"); Os.fsync(descriptor); } finally { Os.close(descriptor); }
        }
        @Override public byte[] read() throws Exception {
            File main = generation(""), backup = generation(".bak"), next = generation(".new");
            if (next.exists()) throw new IOException("access-unavailable");
            if (!main.exists() && !backup.exists()) return null;
            try (FileInputStream input = atomic.openRead(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[1024]; int count;
                while ((count = input.read(buffer)) != -1) {
                    if (count == 0 || out.size() + count > ExampleAccessVault.MAX_BLOB_BYTES) throw new IOException("access-unavailable");
                    out.write(buffer, 0, count);
                }
                return out.toByteArray();
            }
        }
        @Override public void write(byte[] value) throws Exception {
            if (value == null || value.length < 1 || value.length > ExampleAccessVault.MAX_BLOB_BYTES) throw new IOException("access-unavailable");
            read(); FileOutputStream output = null;
            try {
                output = atomic.startWrite(); output.write(value); output.flush(); output.getFD().sync();
                atomic.finishWrite(output); output = null; syncDirectory();
                if (!Arrays.equals(value, read())) throw new IOException("access-unavailable");
            } catch (Exception error) { if (output != null) atomic.failWrite(output); throw error; }
        }
        @Override public void remove() throws Exception {
            // Deletion must also recover a stalled .new or malformed record.
            // Do not call read()/generation() before deleting these fixed paths.
            for (String suffix : new String[]{"", ".bak", ".new"}) {
                File value = new File(base.getPath() + suffix);
                if (!value.getAbsoluteFile().getParentFile().equals(base.getAbsoluteFile().getParentFile())) throw new IOException("access-unavailable");
                if (Files.exists(value.toPath(),LinkOption.NOFOLLOW_LINKS)) Files.delete(value.toPath());
                if (Files.exists(value.toPath(),LinkOption.NOFOLLOW_LINKS)) throw new IOException("access-unavailable");
            }
            syncDirectory();
            for (String suffix : new String[]{"", ".bak", ".new"}) if (Files.exists(new File(base.getPath() + suffix).toPath(),LinkOption.NOFOLLOW_LINKS)) throw new IOException("access-unavailable");
        }
    }
    private static final class Keys implements ExampleAccessVault.KeyProvider {
        private KeyStore store() throws Exception { KeyStore result = KeyStore.getInstance("AndroidKeyStore"); result.load(null); return result; }
        @Override public SecretKey existing(String id) throws Exception {
            validId(id); KeyStore source = store(); String alias = PREFIX + id;
            if (!source.containsAlias(alias)) return null;
            java.security.Key result = source.getKey(alias, null);
            if (!(result instanceof SecretKey)) throw new IOException("access-unavailable");
            return (SecretKey) result;
        }
        @Override public SecretKey create(String id) throws Exception {
            validId(id); if (store().containsAlias(PREFIX + id)) throw new IOException("access-unavailable");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(PREFIX + id,KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setRandomizedEncryptionRequired(true).build());
            return generator.generateKey();
        }
        @Override public void remove(String id) throws Exception {
            validId(id); KeyStore source = store(); source.deleteEntry(PREFIX + id);
            if (source.containsAlias(PREFIX + id)) throw new IOException("access-unavailable");
        }
        @Override public Iterable<String> ownIds() throws Exception {
            Enumeration<String> aliases = store().aliases(); List<String> result = new ArrayList<>(); int scanned = 0;
            while (aliases.hasMoreElements()) {
                if (++scanned > 16384) throw new IOException("access-unavailable");
                String alias = aliases.nextElement();
                if (!alias.startsWith(PREFIX)) continue;
                String id = alias.substring(PREFIX.length()); validId(id);
                if (result.size() >= ExampleAccessVault.MAX_OWN_KEYS) throw new IOException("access-unavailable"); result.add(id);
            }
            return result;
        }
    }
}
