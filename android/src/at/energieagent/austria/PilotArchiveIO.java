package at.energieagent.austria;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** Bounded ciphertext I/O only. Local SAF-provider admission is the Android
 * activity's separate responsibility. No path, recovery code or plaintext. */
final class PilotArchiveIO {
    interface Cancellation {boolean cancelled();}
    interface Document {InputStream read()throws Exception;OutputStream write()throws Exception;}
    private PilotArchiveIO(){}
    private static void check(Cancellation scope)throws IOException{if(Thread.currentThread().isInterrupted()||scope==null||scope.cancelled())throw new IOException("archive-cancelled");}
    private static void limit(int limit)throws IOException{if(limit<150||limit>8*1024*1024)throw new IOException("backup-resource-limit");}
    static int estimatedFrameBytes(Map<String,Object> canonical)throws IOException {
        if(canonical==null||!(canonical.get("days") instanceof List))throw new IOException("backup-invalid-data");List<?> days=(List<?>)canonical.get("days");if(days.size()>30)throw new IOException("backup-invalid-data");long clear=512+days.size()*512L;
        for(Object value:days){if(!(value instanceof Map)||!(((Map<?,?>)value).get("intervals") instanceof List))throw new IOException("backup-invalid-data");int count=((List<?>)((Map<?,?>)value).get("intervals")).size();if(count>100)throw new IOException("backup-invalid-data");clear+=count*128L;}
        return(int)((clear+16)*4/3+512);
    }
    static byte[] read(InputStream input,int limit,Cancellation scope)throws Exception {
        limit(limit);if(input==null)throw new IOException("archive-file-unavailable");byte[] collected=new byte[Math.min(8192,limit)],block=new byte[Math.min(8192,limit)];int size=0;
        try{
            while(true){check(scope);int count=input.read(block,0,Math.min(block.length,limit+1-size));if(count<0)break;if(count==0)throw new IOException("archive-file-no-progress");if(size+count>limit)throw new IOException("backup-resource-limit");
                if(size+count>collected.length){int next=(int)Math.min(limit,Math.max((long)collected.length*2,size+(long)count));byte[] grown=Arrays.copyOf(collected,next);Arrays.fill(collected,(byte)0);collected=grown;}
                System.arraycopy(block,0,collected,size,count);size+=count;
            }
            check(scope);if(size<150)throw new IOException("backup-invalid-file");return Arrays.copyOf(collected,size);
        }finally{Arrays.fill(collected,(byte)0);Arrays.fill(block,(byte)0);}
    }
    static void writeAndVerify(Document document,byte[] ciphertext,int limit,Cancellation scope)throws Exception {
        limit(limit);if(document==null||ciphertext==null||ciphertext.length<150||ciphertext.length>limit)throw new IOException("backup-resource-limit");check(scope);
        try(InputStream existing=document.read()){if(existing==null||existing.read()!=-1)throw new IOException("archive-existing-document");}
        check(scope);
        try(OutputStream output=document.write()){
            if(output==null)throw new IOException("archive-file-unavailable");for(int offset=0;offset<ciphertext.length;offset+=8192){check(scope);output.write(ciphertext,offset,Math.min(8192,ciphertext.length-offset));}output.flush();
        }
        check(scope);byte[] block=new byte[Math.min(8192,ciphertext.length)];
        try(InputStream verify=document.read()){
            if(verify==null)throw new IOException("archive-write-unconfirmed");int offset=0;while(offset<ciphertext.length){check(scope);int n=verify.read(block,0,Math.min(block.length,ciphertext.length-offset));if(n<=0)throw new IOException("archive-write-unconfirmed");for(int i=0;i<n;i++)if(block[i]!=ciphertext[offset+i])throw new IOException("archive-write-unconfirmed");offset+=n;}
            if(verify.read()!=-1)throw new IOException("archive-write-unconfirmed");check(scope);
        }finally{Arrays.fill(block,(byte)0);}
    }
}
