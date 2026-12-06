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

/** Fixed native pilot namespace. Never opens a household, example-access or backup store.
 * Not exposed to JavaScript and not opened by the existing demo. No real access is enabled.
 */
final class WienerNetzePilotAccessStorage {
    private static final String FILE_PREFIX="wienernetze-pilot-access-v1-";
    private static final String KEY_PREFIX="energie-wn-pilot-access-v1-";
    private static WienerNetzePilotVault owner;
    private WienerNetzePilotAccessStorage() {}
    static synchronized WienerNetzePilotVault open(Context context, String profile) {
        if (context==null || profile==null || !profile.matches("[0-9a-f]{32}")) throw new IllegalArgumentException("pilot-storage-missing");
        if (owner!=null) owner.close();
        owner=new WienerNetzePilotVault(profile,new Disk(new File(context.getNoBackupFilesDir(),FILE_PREFIX+profile+".enc")),new Keys(profile),System::currentTimeMillis);
        return owner;
    }
    private static void validId(String id) throws IOException { if (id==null || !id.matches("[0-9a-f]{32}")) throw new IOException("pilot-access-unavailable"); }
    private static final class Disk implements WienerNetzePilotVault.BlobStore {
        private final File base; private final AtomicFile atomic;
        Disk(File base) { this.base=base; this.atomic=new AtomicFile(base); }
        private File generation(String suffix) throws IOException {
            File root=base.getParentFile(), value=new File(base.getPath()+suffix);
            if (Files.isSymbolicLink(root.toPath()) || !root.isDirectory() || Files.isSymbolicLink(value.toPath())
                || !value.getCanonicalFile().getParentFile().equals(root.getCanonicalFile())) throw new IOException("pilot-access-unavailable");
            if (value.exists() && (!value.isFile() || value.length()>WienerNetzePilotVault.MAX_BLOB_BYTES)) throw new IOException("pilot-access-unavailable");
            return value;
        }
        private void syncDirectory() throws Exception {
            FileDescriptor descriptor=Os.open(base.getParentFile().getAbsolutePath(),OsConstants.O_RDONLY|OsConstants.O_CLOEXEC,0);
            try { if (!OsConstants.S_ISDIR(Os.fstat(descriptor).st_mode)) throw new IOException("pilot-access-unavailable"); Os.fsync(descriptor); }
            finally { Os.close(descriptor); }
        }
        @Override public byte[] read() throws Exception {
            File main=generation(""), backup=generation(".bak"), next=generation(".new");
            if (next.exists()) throw new IOException("pilot-access-unavailable");
            if (!main.exists()&&!backup.exists()) return null;
            try (FileInputStream input=atomic.openRead(); ByteArrayOutputStream out=new ByteArrayOutputStream()) {
                byte[] buffer=new byte[1024]; int count;
                while ((count=input.read(buffer))!=-1) {
                    if (count==0 || out.size()+count>WienerNetzePilotVault.MAX_BLOB_BYTES) throw new IOException("pilot-access-unavailable");
                    out.write(buffer,0,count);
                }
                return out.toByteArray();
            }
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            if (ciphertext==null || ciphertext.length<1 || ciphertext.length>WienerNetzePilotVault.MAX_BLOB_BYTES) throw new IOException("pilot-access-unavailable");
            read(); FileOutputStream output=null;
            try {
                output=atomic.startWrite(); output.write(ciphertext); output.flush(); output.getFD().sync();
                atomic.finishWrite(output); output=null; Os.chmod(base.getAbsolutePath(),0600); syncDirectory();
                if (!Arrays.equals(ciphertext,read())) throw new IOException("pilot-access-unavailable");
            } catch (Exception error) { if (output!=null) atomic.failWrite(output); throw error; }
        }
        @Override public void remove() throws Exception {
            // Unlink only these three fixed entries, including corrupt/stalled generations.
            // A symlink itself may be unlinked; its target is never opened or removed.
            for (String suffix:new String[]{"",".bak",".new"}) {
                File value=new File(base.getPath()+suffix);
                if (!value.getAbsoluteFile().getParentFile().equals(base.getAbsoluteFile().getParentFile())) throw new IOException("pilot-access-unavailable");
                if (Files.exists(value.toPath(),LinkOption.NOFOLLOW_LINKS)) Files.delete(value.toPath());
                if (Files.exists(value.toPath(),LinkOption.NOFOLLOW_LINKS)) throw new IOException("pilot-access-unavailable");
            }
            syncDirectory();
        }
    }
    private static final class Keys implements WienerNetzePilotVault.KeyProvider {
        private final String prefix;
        Keys(String profile) { this.prefix=KEY_PREFIX+profile+"-"; }
        private KeyStore store() throws Exception { KeyStore result=KeyStore.getInstance("AndroidKeyStore"); result.load(null); return result; }
        @Override public SecretKey existing(String id) throws Exception {
            validId(id); KeyStore source=store(); if (!source.containsAlias(prefix+id)) return null;
            java.security.Key result=source.getKey(prefix+id,null); if (!(result instanceof SecretKey)) throw new IOException("pilot-access-unavailable"); return (SecretKey)result;
        }
        @Override public SecretKey create(String id) throws Exception {
            validId(id); if (store().containsAlias(prefix+id)) throw new IOException("pilot-access-unavailable");
            KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(prefix+id,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setRandomizedEncryptionRequired(true).build()); return generator.generateKey();
        }
        @Override public void remove(String id) throws Exception {
            validId(id); KeyStore source=store(); source.deleteEntry(prefix+id); if (source.containsAlias(prefix+id)) throw new IOException("pilot-access-unavailable");
        }
        @Override public Iterable<String> ownIds() throws Exception {
            Enumeration<String> aliases=store().aliases(); List<String> result=new ArrayList<>(); int scanned=0;
            while (aliases.hasMoreElements()) {
                if (++scanned>16384) throw new IOException("pilot-access-unavailable");
                String alias=aliases.nextElement(); if (!alias.startsWith(prefix)) continue;
                String id=alias.substring(prefix.length()); validId(id);
                if (result.size()>=WienerNetzePilotVault.MAX_KEYS) throw new IOException("pilot-access-unavailable"); result.add(id);
            }
            return result;
        }
    }
}
