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

/** Dedicated individual-login store. No JS interface and no backup/export path.
 * APK UID + fixed distinct file/key namespace isolate it from examples/households. */
final class PilotLoginStorage {
    private static final String ALIAS="energie-wienernetze-pilot-individual-login-v1";
    private static final Object TRANSACTIONS=new Object();
    private final EncryptedStore encrypted;
    PilotLoginStorage(Context context)throws IOException {
        if(context==null||!"at.energieagent.austria.pilot".equals(context.getPackageName()))throw new IOException("pilot-login-unavailable");
        encrypted=new EncryptedStore(new Disk(new File(context.getNoBackupFilesDir(),"wienernetze-individual-login-v1.enc")),new Keys());
    }
    PilotLoginRecord read(long now)throws PilotLoginRecord.Failure{synchronized(TRANSACTIONS){
        try{String text=encrypted.read();return text==null?null:PilotLoginRecord.decode(text,now);}catch(Exception error){throw new PilotLoginRecord.Failure();}
    }}
    void save(PilotLoginRecord record,long now)throws PilotLoginRecord.Failure{synchronized(TRANSACTIONS){
        try{if(record==null)throw new Exception();encrypted.write(record.encode(now));try(PilotLoginRecord check=read(now)){if(check==null||!record.meter.equals(check.meter))throw new Exception();}}catch(Exception error){throw new PilotLoginRecord.Failure();}
    }}
    void clear()throws PilotLoginRecord.Failure{synchronized(TRANSACTIONS){try{encrypted.remove();if(encrypted.read()!=null)throw new Exception();}catch(Exception error){throw new PilotLoginRecord.Failure();}}}
    private static final class Disk implements EncryptedStore.BlobStore{
        final File base;final AtomicFile atomic;Disk(File base){this.base=base;atomic=new AtomicFile(base);}
        File check(String suffix)throws Exception{File file=new File(base.getPath()+suffix),parent=base.getParentFile();if(!parent.isDirectory()||Files.isSymbolicLink(parent.toPath())||Files.isSymbolicLink(file.toPath())||!file.getCanonicalFile().getParentFile().equals(parent.getCanonicalFile())||(file.exists()&&(!file.isFile()||file.length()>40000)))throw new IOException("pilot-login-unavailable");return file;}
        void sync()throws Exception{FileDescriptor fd=Os.open(base.getParent(),OsConstants.O_RDONLY|OsConstants.O_CLOEXEC,0);try{Os.fsync(fd);}finally{Os.close(fd);}}
        public byte[] read()throws Exception{
            File main=check(""),old=check(".bak"),next=check(".new");if(next.exists())throw new IOException("pilot-login-unavailable");if(!main.exists()&&!old.exists())return null;
            try(FileInputStream in=atomic.openRead();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] buffer=new byte[2048];try{for(int n;(n=in.read(buffer))!=-1;){if(n==0||out.size()+n>40000)throw new IOException("pilot-login-unavailable");out.write(buffer,0,n);}return out.toByteArray();}finally{Arrays.fill(buffer,(byte)0);}
            }
        }
        public void write(byte[] ciphertext)throws Exception{
            if(ciphertext==null||ciphertext.length>40000)throw new IOException("pilot-login-unavailable");read();FileOutputStream stream=null;
            try{stream=atomic.startWrite();stream.write(ciphertext);stream.flush();stream.getFD().sync();atomic.finishWrite(stream);stream=null;Os.chmod(base.getPath(),0600);sync();if(!Arrays.equals(ciphertext,read()))throw new IOException("pilot-login-unavailable");}catch(Exception e){if(stream!=null)atomic.failWrite(stream);throw e;}
        }
        public void remove()throws Exception{for(String suffix:new String[]{"",".bak",".new"}){File target=new File(base.getPath()+suffix);if(!target.getAbsoluteFile().getParentFile().equals(base.getAbsoluteFile().getParentFile()))throw new IOException("pilot-login-unavailable");Files.deleteIfExists(target.toPath());if(Files.exists(target.toPath(),LinkOption.NOFOLLOW_LINKS))throw new IOException("pilot-login-unavailable");}sync();}
    }
    private static final class Keys implements EncryptedStore.KeyProvider{
        KeyStore store()throws Exception{KeyStore s=KeyStore.getInstance("AndroidKeyStore");s.load(null);return s;}
        public SecretKey existing()throws Exception{KeyStore s=store();if(!s.containsAlias(ALIAS))return null;java.security.Key key=s.getKey(ALIAS,null);if(!(key instanceof SecretKey))throw new IOException("pilot-login-unavailable");return (SecretKey)key;}
        public SecretKey create()throws Exception{if(store().containsAlias(ALIAS))throw new IOException("pilot-login-unavailable");KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setRandomizedEncryptionRequired(true).build());return g.generateKey();}
        public void remove()throws Exception{KeyStore s=store();s.deleteEntry(ALIAS);if(s.containsAlias(ALIAS))throw new IOException("pilot-login-unavailable");}
    }
}
