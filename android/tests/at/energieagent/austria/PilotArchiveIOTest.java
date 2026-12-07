package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;

/** Synthetic ciphertext streams only; not a native SAF-provider test. */
public final class PilotArchiveIOTest {
    private interface Action{void run()throws Exception;}
    private static void check(boolean value,String text){if(!value)throw new AssertionError(text);}
    private static void fail(Action action)throws Exception{try{action.run();throw new AssertionError("Expected refusal");}catch(IOException expected){}}
    public static void main(String[] args)throws Exception{
        byte[] cipher=new byte[30000];for(int i=0;i<cipher.length;i++)cipher[i]=(byte)(i%251);
        check(Arrays.equals(cipher,PilotArchiveIO.read(new ByteArrayInputStream(cipher),cipher.length,()->false)),"Read changed bytes");
        fail(()->PilotArchiveIO.read(new ByteArrayInputStream(cipher),cipher.length-1,()->false));fail(()->PilotArchiveIO.read(new ByteArrayInputStream(cipher),149,()->false));fail(()->PilotArchiveIO.read(new ByteArrayInputStream(cipher),cipher.length,()->true));
        fail(()->PilotArchiveIO.read(new InputStream(){public int read(){return 0;}public int read(byte[] b,int at,int len){return 0;}},1000,()->false));
        final byte[][] stored={new byte[0]};final int[] writes={0};PilotArchiveIO.Document doc=new PilotArchiveIO.Document(){public InputStream read(){return new ByteArrayInputStream(stored[0]);}public OutputStream write(){writes[0]++;return new ByteArrayOutputStream(){public void close(){stored[0]=toByteArray();}};}};
        PilotArchiveIO.writeAndVerify(doc,cipher,cipher.length,()->false);check(Arrays.equals(cipher,stored[0])&&writes[0]==1,"Write not verified");fail(()->PilotArchiveIO.writeAndVerify(doc,cipher,cipher.length,()->false));check(writes[0]==1,"Existing document truncated");
        stored[0]=new byte[0];PilotArchiveIO.Document corrupt=new PilotArchiveIO.Document(){public InputStream read(){return new ByteArrayInputStream(stored[0]);}public OutputStream write(){return new ByteArrayOutputStream(){public void close(){stored[0]=toByteArray();stored[0][stored[0].length-1]^=1;}};}};fail(()->PilotArchiveIO.writeAndVerify(corrupt,cipher,cipher.length,()->false));
        java.util.Map<String,Object> empty=new java.util.LinkedHashMap<>();empty.put("days",new java.util.ArrayList<>());check(PilotArchiveIO.estimatedFrameBytes(empty)<8192,"Empty estimate unbounded");
        System.out.println("PASS archive I/O bounded reads, zero-progress/cancellation refusals, empty-target write and exact read-back verification");
    }
}
