package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Synthetic admission checks; no device, file, profile or recovery code. */
public final class BackupTransferBudgetTest {
    private static int checks;
    private static void check(boolean yes){if(!yes)throw new AssertionError("backup-resource-boundary");checks++;}
    private static String envelope(int dataSize){
        char[] chars=new char[dataSize];java.util.Arrays.fill(chars,'A');
        return "EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\",\"iv\":\"AAAAAAAAAAAAAAAA\",\"data\":\""+new String(chars)+"\"}";
    }
    public static void main(String[] args)throws Exception{
        final long MiB=1024L*1024;
        check(BackupFilePolicy.MAX_BYTES==32*MiB);
        check(BackupTransferBudget.limit(512*MiB,128*MiB,64*MiB)==8*MiB);
        check(BackupTransferBudget.limit(128*MiB,96*MiB,16*MiB)==16*MiB/24);
        for(long[] bad:new long[][]{{0,0,0},{128*MiB,129*MiB,0},{128*MiB,64*MiB,65*MiB},{128*MiB,128*MiB,0},{64*MiB,60*MiB,4*MiB}})
            check(BackupTransferBudget.limit(bad[0],bad[1],bad[2])==0);
        check(BackupTransferBudget.plaintextLimit(8*1024*1024)<6*MiB);
        check(BackupTransferBudget.permitsResponse(256,0));
        check(BackupTransferBudget.permitsResponse(8*1024,0));
        check(!BackupTransferBudget.permitsResponse(8*1024+1,0));
        check(!BackupTransferBudget.permitsResponse(-1,8*1024*1024));
        check(BackupTransferBudget.permitsResponse(2*1024*1024,8*1024*1024));
        check(!BackupTransferBudget.permitsResponse(9*1024*1024,8*1024*1024));
        String medium=envelope(2*1024*1024);
        check(BackupFilePolicy.envelope(medium)==medium);
        check(medium.equals(BackupFilePolicy.read(new ByteArrayInputStream(medium.getBytes(StandardCharsets.US_ASCII)),8*1024*1024)));
        final int[] read={0};InputStream large=new InputStream(){
            @Override public int read(){read[0]++;return 'A';}
            @Override public int read(byte[] b,int offset,int length){java.util.Arrays.fill(b,offset,offset+length,(byte)'A');read[0]+=length;return length;}
        };
        try {BackupFilePolicy.read(large,256*1024);throw new AssertionError("unbounded-file-read");}
        catch(IOException expected){check("backup-resource-limit".equals(expected.getMessage()));}
        check(read[0]==256*1024+1);
        try {BackupFilePolicy.read(new ByteArrayInputStream(new byte[0]),0);throw new AssertionError("zero-budget-accepted");}
        catch(IOException expected){check("backup-resource-limit".equals(expected.getMessage()));}
        String small=envelope(24);
        check(small.equals(BackupFilePolicy.read(new ByteArrayInputStream(small.getBytes(StandardCharsets.US_ASCII)),256*1024)));
        System.out.println("PASS Android backup transfer budget: "+checks+" checks; bounded generated oversized stream, 2MiB photo-like ciphertext accepted, format32MiB unchanged.");
    }
}
