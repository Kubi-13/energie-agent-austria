package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;

/** Native-only individual login configuration. Never a WebView/backup payload.
 * Portal gateway OAuth credentials are NOT interchangeable with this profile.
 * The 30-day limit is an app confirmation window, not a provider grant claim. */
final class PilotLoginRecord implements AutoCloseable {
    static final String PROFILE="documented-logwien-client-credentials-v1";
    static final int MAX_TEXT=24000;
    static final long WINDOW_MILLIS=30L*86400000L;
    private final char[] clientId,clientSecret,apiKey;
    final String meter;
    final long confirmedAt,confirmBefore;
    private boolean closed;
    private long generation;
    interface Use<T> { T run(String clientId,String clientSecret,String apiKey)throws Exception; }
    static final class Failure extends Exception { Failure(){super("pilot-login-unavailable");} }

    PilotLoginRecord(char[] id,char[] secret,char[] apiKey,String meter,long at,long before)throws Failure {
        if(!valid(id,1024)||!valid(secret,4096)||!valid(apiKey,1024)||meter==null||!meter.matches("AT[0-9A-Z]{31}")||at<=0||before<=at||before-at>WINDOW_MILLIS)throw new Failure();
        clientId=id.clone();clientSecret=secret.clone();this.apiKey=apiKey.clone();this.meter=meter;confirmedAt=at;confirmBefore=before;
    }
    private static boolean valid(char[] value,int max){if(value==null||value.length==0||value.length>max)return false;for(char c:value)if(c<33||c>126)return false;return true;}
    synchronized void requireCurrent(long now)throws Failure{if(closed||now<confirmedAt||now>=confirmBefore)throw new Failure();}
    <T>T use(long now,Use<T> action)throws Failure{
        final String id,secret,key;final long expected;
        synchronized(this){requireCurrent(now);if(action==null)throw new Failure();expected=generation;id=new String(clientId);secret=new String(clientSecret);key=new String(apiKey);}
        // Never hold the record monitor over an external callback. A concurrent
        // close invalidates its returned result; runtime owns network cancellation.
        try{T result=action.run(id,secret,key);synchronized(this){requireCurrent(now);if(generation!=expected)throw new Failure();}return result;}catch(Exception error){throw new Failure();}
    }
    private static final class WipingBuffer extends ByteArrayOutputStream {WipingBuffer(){super(8192);}void wipe(){Arrays.fill(buf,(byte)0);reset();}}
    private static void write(DataOutputStream out,char[] chars)throws Exception{
        byte[] bytes=new byte[chars.length];for(int i=0;i<chars.length;i++)bytes[i]=(byte)chars[i];
        try{out.writeInt(bytes.length);out.write(bytes);}finally{Arrays.fill(bytes,(byte)0);}
    }
    synchronized String encode(long now)throws Failure{
        requireCurrent(now);byte[] plain=null;WipingBuffer bytes=new WipingBuffer();
        try{
            DataOutputStream out=new DataOutputStream(bytes);
            out.writeInt(1);out.writeUTF(PROFILE);out.writeUTF(meter);out.writeLong(confirmedAt);out.writeLong(confirmBefore);
            write(out,clientId);write(out,clientSecret);write(out,apiKey);out.flush();plain=bytes.toByteArray();
            String result=Base64.getEncoder().encodeToString(plain);if(result.length()>MAX_TEXT)throw new Failure();return result;
        }catch(Exception error){throw new Failure();}finally{bytes.wipe();if(plain!=null)Arrays.fill(plain,(byte)0);}
    }
    private static char[] read(DataInputStream in,int max)throws Exception{
        int length=in.readInt();if(length<1||length>max||length>in.available())throw new Failure();
        char[] result=new char[length];for(int i=0;i<length;i++)result[i]=(char)in.readUnsignedByte();
        if(!valid(result,max)){Arrays.fill(result,'\0');throw new Failure();}return result;
    }
    static PilotLoginRecord decode(String text,long now)throws Failure{
        if(text==null||text.length()<1||text.length()>MAX_TEXT)throw new Failure();
        byte[] plain=null;char[] id=null,secret=null,key=null;
        try{
            plain=Base64.getDecoder().decode(text);if(!Base64.getEncoder().encodeToString(plain).equals(text))throw new Failure();
            DataInputStream in=new DataInputStream(new ByteArrayInputStream(plain));
            if(in.readInt()!=1||!PROFILE.equals(in.readUTF()))throw new Failure();
            String meter=in.readUTF();long at=in.readLong(),before=in.readLong();id=read(in,1024);secret=read(in,4096);key=read(in,1024);
            if(in.available()!=0)throw new Failure();
            PilotLoginRecord result=new PilotLoginRecord(id,secret,key,meter,at,before);
            try{result.requireCurrent(now);return result;}catch(Failure error){result.close();throw error;}
        }catch(Exception error){throw new Failure();}finally{if(plain!=null)Arrays.fill(plain,(byte)0);if(id!=null)Arrays.fill(id,'\0');if(secret!=null)Arrays.fill(secret,'\0');if(key!=null)Arrays.fill(key,'\0');}
    }
    @Override public synchronized void close(){closed=true;if(generation<Long.MAX_VALUE)generation++;Arrays.fill(clientId,'\0');Arrays.fill(clientSecret,'\0');Arrays.fill(apiKey,'\0');}
}
