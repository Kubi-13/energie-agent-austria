package at.energieagent.austria;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Synthetic local-only crypto/schema/restore tests. The fixed public recovery
 * vector below is intentionally non-secret: bytes 00..13 from an independent
 * Node.js HKDF/AES-GCM construction. Never use it to protect personal data. */
public final class PilotHistoryBackupTest {
    private static final String A="AT0010001010012345678901234567890",P="c0000000000000000000000000000001";
    private static final char[] PUBLIC_VECTOR_CODE="000G-40R4-0M30-E209-185G-R38E-1W81-24GK-X9BK".toCharArray();
    private static final String NODE_VECTOR="EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"ICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8\",\"iv\":\"QEFCQ0RFRkdISUpL\",\"data\":\"3qwc9mD6TL_g4NSYmk09dmdIMzUpZO9p0CVyk1ewcuuDR3TyVm9LO325Z9YqJBVdGctoS7kj451zgipjWkwcxarmeaycN2QqBjiF-vCuu-EChR4Nc2tM_0jWFH3mr8E_jFX01gRsC2216UE-wBdjoBNiApgAu4OdgxxjIiajn7piwCzOznbYFAvVLct6uHYNpZ8xwJul-HsYwOXWS-jxdbxWWnoPout8xeiyPusB53MhC8AXb4GGluASb4l09qbxlxm-x0rqNmJMGsa_ap2Z4NSenOSweixpgFh6LBhuQ2XE-9AUhMz0I5Xhi4pbGo1F3OEDJcL5VvAXl4CTyxDwuUWPFbD06zlbN4mwLsRIFIAtczquQM3krX9yDtKQcnMkrfX-OuI2Ylxka4RNCEqFO12y2WqF7-D70NbnhJNNKvm31Ikgro_FHhs0i-B0gqTB570RKsAEHRNT9-Uz9FjwX_YOHLwh4_OoFx7O7Uop6gFSbT7M7iW2eu66v6CJ8td6Sml8jEbdgajhSM1JpIc9PCDeofjfrReypO2cUZ5B5wUIMsqJ-yuWTJYyEn1sujNvLQUQuf9EaFxHCzLqASgqqggh7M7OXLI\"}";
    private static final byte[] PUBLIC_NODE_KEY=hex("7ed22fdd6dc0656c450dce96628ba268c2e6b32d32faec3752adf9cb432fb193");
    private static int passed;
    private interface Action{void run()throws Exception;}
    private static void test(String name,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    private static void check(boolean value,String reason){if(!value)throw new AssertionError(reason);}
    private static byte[] bytes(String value){return value.getBytes(StandardCharsets.UTF_8);}
    private static byte[] hex(String value){byte[] out=new byte[value.length()/2];for(int i=0;i<out.length;i++)out[i]=(byte)Integer.parseInt(value.substring(i*2,i*2+2),16);return out;}
    private static void reject(String code,Action action)throws Exception{
        try{action.run();throw new AssertionError("Expected "+code);}catch(PilotHistoryBackup.Failure error){check(code.equals(error.code())&&error.getCause()==null,"Unfixed crypto failure");check(!error.getMessage().contains(A)&&!error.getMessage().contains(new String(PUBLIC_VECTOR_CODE)),"Sensitive diagnostics");}
    }
    private static Map<String,Object> map(Object... fields){Map<String,Object> out=new LinkedHashMap<>();for(int i=0;i<fields.length;i+=2)out.put((String)fields[i],fields[i+1]);return out;}
    private static Map<String,Object> day(LocalDate date,boolean complete){
        ZoneId zone=ZoneId.of("Europe/Vienna");long start=date.atStartOfDay(zone).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();int count=(int)((end-start)/900_000L);List<Map<String,Object>> rows=new ArrayList<>();
        for(int i=0;i<(complete?count:1);i++)rows.add(map("start",start+i*900_000L,"end",start+(i+1)*900_000L,"kwh",.125,"quality","measured"));
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",count,"intervals",rows,"receivedIntervals",rows.size(),"missingIntervals",count-rows.size(),"complete",rows.size()==count,"demo",false);
    }
    private static Map<String,Object> portable(int days){List<Map<String,Object>> rows=new ArrayList<>();for(int i=0;i<days;i++)rows.add(day(LocalDate.of(2026,12,6).minusDays(i),days>1));return map("version",1,"mode","real","meterId",A,"retentionDays",30,"days",rows);}
    private static String json(Object value){
        if(value==null)return "null";if(value instanceof Number||value instanceof Boolean)return value.toString();
        if(value instanceof Map){StringBuilder out=new StringBuilder("{");boolean first=true;for(Map.Entry<?,?> item:((Map<?,?>)value).entrySet()){if(!first)out.append(',');first=false;out.append(json(item.getKey())).append(':').append(json(item.getValue()));}return out.append('}').toString();}
        if(value instanceof List){StringBuilder out=new StringBuilder("[");boolean first=true;for(Object item:(List<?>)value){if(!first)out.append(',');first=false;out.append(json(item));}return out.append(']').toString();}
        return "\""+String.valueOf(value).replace("\\","\\\\").replace("\"","\\\"")+"\"";
    }
    private static String wrapper(Map<String,Object> data){return json(map("format","EAA-PRIVATE-API-HISTORY","version",1,"history",data));}
    private static byte[] crafted(byte[] plaintext)throws Exception {
        // Independent fixed public Node-derived HKDF key, fresh IV on every test
        // encryption. This bypasses production payload validation for refusals.
        byte[] salt=new byte[32],iv=new byte[12];for(int i=0;i<salt.length;i++)salt[i]=(byte)(i+32);new SecureRandom().nextBytes(iv);
        String s=Base64.getUrlEncoder().withoutPadding().encodeToString(salt),v=Base64.getUrlEncoder().withoutPadding().encodeToString(iv);
        byte[] aad=bytes("[\"EAA-BACKUP\",1,\"HKDF-SHA256\",\"AES-256-GCM\",\""+s+"\",\""+v+"\"]");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(PUBLIC_NODE_KEY,"AES"),new GCMParameterSpec(128,iv));cipher.updateAAD(aad);
        String data=Base64.getUrlEncoder().withoutPadding().encodeToString(cipher.doFinal(plaintext));
        return bytes("EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\""+s+"\",\"iv\":\""+v+"\",\"data\":\""+data+"\"}");
    }
    private static String field(String envelope,String name){String prefix="\""+name+"\":\"";int start=envelope.indexOf(prefix)+prefix.length();return envelope.substring(start,envelope.indexOf('"',start));}
    @SuppressWarnings("unchecked")public static void main(String[] args)throws Exception{
        test("generated codes use existing 160-bit format checksum and unique randomness",()->{
            Set<String> seen=new HashSet<>();for(int i=0;i<64;i++){char[] code=PilotHistoryBackup.createRecoveryCode();try{check(code.length==44&&new String(code).matches("[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){8}")&&PilotHistoryBackup.validateRecoveryCode(code),"Invalid generated recovery format");check(seen.add(new String(code)),"Repeated recovery code");}finally{Arrays.fill(code,'\0');}}
            check(PilotHistoryBackup.validateRecoveryCode(PUBLIC_VECTOR_CODE),"Independent public code checksum disagrees");
        });
        test("code typography accepts separators case but never guessed symbols",()->{
            check(PilotHistoryBackup.validateRecoveryCode(new String(PUBLIC_VECTOR_CODE).replace('-',' ').toLowerCase(java.util.Locale.ROOT).toCharArray()),"Friendly code separators rejected");
            check(!PilotHistoryBackup.validateRecoveryCode("OOOO-OOOO-OOOO-OOOO-OOOO-OOOO-OOOO-OOOO-OOOO".toCharArray()),"Ambiguous O silently corrected");
            char[] typo=PUBLIC_VECTOR_CODE.clone();typo[typo.length-1]=typo[typo.length-1]=='0'?'1':'0';check(!PilotHistoryBackup.validateRecoveryCode(typo),"Checksum typo accepted");
            check(!PilotHistoryBackup.validateRecoveryCode(new char[201]),"Oversized code accepted");
        });
        test("opens independent Node HKDF AES-GCM vector and preserves real payload",()->{
            Map<String,Object> recovered=PilotHistoryBackup.decrypt(bytes(NODE_VECTOR),PUBLIC_VECTOR_CODE);check(portable(1).equals(recovered),"Node-format interoperability failed");
        });
        test("thirty full days roundtrip retains every interval without plaintext file fields",()->{
            Map<String,Object> data=portable(30);byte[] encrypted=PilotHistoryBackup.encrypt(data,PUBLIC_VECTOR_CODE);Map<String,Object> opened=PilotHistoryBackup.decrypt(encrypted,PUBLIC_VECTOR_CODE);
            check(data.equals(opened)&&((List<?>)opened.get("days")).size()==30,"Complete history not restored");String text=new String(encrypted,StandardCharsets.US_ASCII);
            check(!text.contains(A)&&!text.contains("2026-12-06")&&!text.contains("meterId")&&!text.contains(new String(PUBLIC_VECTOR_CODE))&&encrypted.length<PilotHistoryBackup.MAX_FILE_BYTES,"Plaintext leaked or oversized backup");
            int intervals=0;for(Object raw:(List<?>)opened.get("days"))intervals+=((List<?>)((Map<?,?>)raw).get("intervals")).size();check(intervals==2880,"Partial history accepted");
        });
        test("repeated encryptions use independent random salt and IV",()->{
            String first=new String(PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE),StandardCharsets.US_ASCII),second=new String(PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE),StandardCharsets.US_ASCII);
            check(!first.equals(second)&&!field(first,"salt").equals(field(second,"salt"))&&!field(first,"iv").equals(field(second,"iv")),"Salt or nonce reused");
        });
        test("wrong valid code and tampered ciphertext disclose the same safe error",()->{
            byte[] encrypted=PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE);char[] other=PilotHistoryBackup.createRecoveryCode();try{reject("backup-open-failed",()->PilotHistoryBackup.decrypt(encrypted,other));}finally{Arrays.fill(other,'\0');}
            String text=new String(encrypted,StandardCharsets.US_ASCII);String data=field(text,"data");String tampered=text.replace(data,(data.charAt(0)=='A'?"B":"A")+data.substring(1));reject("backup-open-failed",()->PilotHistoryBackup.decrypt(bytes(tampered),PUBLIC_VECTOR_CODE));
        });
        test("authenticated metadata protects salt IV and version algorithms",()->{
            String text=new String(PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE),StandardCharsets.US_ASCII);
            for(String key:Arrays.asList("salt","iv")){String value=field(text,key);String bad=text.replace(value,(value.charAt(0)=='A'?"B":"A")+value.substring(1));reject("backup-open-failed",()->PilotHistoryBackup.decrypt(bytes(bad),PUBLIC_VECTOR_CODE));}
            reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(bytes(text.replace("HKDF-SHA256","PBKDF2-SHA256")),PUBLIC_VECTOR_CODE));
            reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(bytes(text.replace("\"version\":1","\"version\":2")),PUBLIC_VECTOR_CODE));
        });
        test("strict envelope rejects trailing whitespace duplicate fields padding and oversized input",()->{
            String text=new String(PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE),StandardCharsets.US_ASCII);
            for(String bad:Arrays.asList(text+"\n",text+"{}"," "+text,text.replace("\"version\":1","\"version\":1,\"version\":1"),text.replace("\"iv\":\"","\"unknown\":0,\"iv\":\""))){reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(bytes(bad),PUBLIC_VECTOR_CODE));}
            String salt=field(text,"salt");reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(bytes(text.replace(salt,salt+"=")),PUBLIC_VECTOR_CODE));
            String alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";int last=alphabet.indexOf(salt.charAt(salt.length()-1));
            String noncanonical=salt.substring(0,salt.length()-1)+alphabet.charAt(last+1);reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(bytes(text.replace(salt,noncanonical)),PUBLIC_VECTOR_CODE));
            reject("backup-invalid-file",()->PilotHistoryBackup.decrypt(new byte[PilotHistoryBackup.MAX_FILE_BYTES+1],"bad".toCharArray()));
        });
        test("payload purpose unknown fields credentials and mixed example mode are refused",()->{
            Map<String,Object> injected=portable(1);injected.put("apiKey","invented-key-only");reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(injected,PUBLIC_VECTOR_CODE));
            reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(bytes(wrapper(injected))),PUBLIC_VECTOR_CODE));
            String valid=wrapper(portable(1));for(String bad:Arrays.asList(valid.replace("EAA-PRIVATE-API-HISTORY","EAA-HOUSEHOLD"),valid.replace("\"mode\":\"real\"","\"mode\":\"example\""),valid.replace("\"demo\":false","\"demo\":true"),valid.replace("\"history\":","\"unknown\":0,\"history\":"),valid+"\n",valid+"{}"))reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(bytes(bad)),PUBLIC_VECTOR_CODE));
        });
        test("nested secret fields duplicate inner keys and invalid UTF8 never return data",()->{
            Map<String,Object> payload=portable(1);Map<String,Object> first=(Map<String,Object>)((List<?>)payload.get("days")).get(0);first.put("accessToken","invented-token-only");reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(payload,PUBLIC_VECTOR_CODE));
            reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(bytes(wrapper(payload))),PUBLIC_VECTOR_CODE));
            String duplicate=wrapper(portable(1)).replace("\"version\":1","\"version\":1,\"version\":1");reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(bytes(duplicate)),PUBLIC_VECTOR_CODE));
            reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(new byte[]{(byte)0xc3,(byte)0x28}),PUBLIC_VECTOR_CODE));
        });
        test("duplicate days oversized histories and example input fail before encryption",()->{
            Map<String,Object> duplicate=portable(1);((List<Object>)duplicate.get("days")).add(day(LocalDate.of(2026,12,6),false));reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(duplicate,PUBLIC_VECTOR_CODE));
            reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(portable(31),PUBLIC_VECTOR_CODE));
            Map<String,Object> mixed=portable(1);mixed.put("mode","example");reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(mixed,PUBLIC_VECTOR_CODE));
        });
        test("native positive Double extremes roundtrip without weakening ordinary API decoder",()->{
            Map<String,Object> payload=portable(1);Map<String,Object> first=(Map<String,Object>)((List<?>)payload.get("days")).get(0);Map<String,Object> interval=(Map<String,Object>)((List<?>)first.get("intervals")).get(0);interval.put("kwh",Double.MIN_VALUE);
            check(payload.equals(PilotHistoryBackup.decrypt(PilotHistoryBackup.encrypt(payload,PUBLIC_VECTOR_CODE),PUBLIC_VECTOR_CODE)),"Smallest native value lost");
            interval.put("kwh",1e-103);check(payload.equals(PilotHistoryBackup.decrypt(PilotHistoryBackup.encrypt(payload,PUBLIC_VECTOR_CODE),PUBLIC_VECTOR_CODE)),"Small native value lost");
            try{new WienerNetzeJsonDecoder().decode("{\"kwh\":4.9e-324}");throw new AssertionError("API numeric budget expanded");}catch(WienerNetzeJsonDecoder.InvalidJson expected){}
            try{new WienerNetzeJsonDecoder().decodePrivateHistoryBackup("{\"kwh\":1e-401}");throw new AssertionError("Backup numeric budget unbounded");}catch(WienerNetzeJsonDecoder.InvalidJson expected){}
        });
        test("authenticated nonzero decimal underflow is rejected rather than changed to zero",()->{
            Map<String,Object> payload=portable(1);Map<String,Object> first=(Map<String,Object>)((List<?>)payload.get("days")).get(0);Map<String,Object> interval=(Map<String,Object>)((List<?>)first.get("intervals")).get(0);interval.put("kwh",new java.math.BigDecimal("1e-400"));
            reject("backup-invalid-data",()->PilotHistoryBackup.encrypt(payload,PUBLIC_VECTOR_CODE));
            reject("backup-open-failed",()->PilotHistoryBackup.decrypt(crafted(bytes(wrapper(payload))),PUBLIC_VECTOR_CODE));
        });
        test("engine does not mutate caller code input or previous map after errors",()->{
            Map<String,Object> data=portable(1);String before=data.toString();char[] code=PUBLIC_VECTOR_CODE.clone(),copy=code.clone();byte[] encrypted=PilotHistoryBackup.encrypt(data,code),original=encrypted.clone();PilotHistoryBackup.decrypt(encrypted,code);
            check(Arrays.equals(code,copy)&&Arrays.equals(encrypted,original)&&before.equals(data.toString()),"Caller input changed");reject("backup-invalid-code",()->PilotHistoryBackup.encrypt(data,"bad".toCharArray()));check(before.equals(data.toString()),"Failed backup changed source");
        });
        test("native portable transfer restores fresh profile paused without credentials",()->{
            Map<String,Object> restored=PilotHistoryBackup.decrypt(PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE),PUBLIC_VECTOR_CODE);
            final PilotHistory.State[] state={null};final int[] calls={0};PilotHistory.Store store=new PilotHistory.Store(){public PilotHistory.State read(){return state[0];}public void write(PilotHistory.State value){state[0]=value;}public void remove(){state[0]=null;}};
            PilotHistory history=new PilotHistory(P,store,(meter,date)->{calls[0]++;throw new Exception("no-provider-on-restore");},()->LocalDate.of(2026,12,7).atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli(),30);
            try{history.restorePortable(restored,A,true);check(state[0]!=null&&!state[0].enabled&&state[0].nextAttemptAt==null&&calls[0]==0&&state[0].days.size()==1,"Restore connected provider");}finally{history.close();}
        });
        test("parallel encrypt refused and busy state clears after completion",()->{
            CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);Map<String,Object> actual=portable(1);
            Map<String,Object> blocking=new LinkedHashMap<String,Object>(actual){@Override public Object get(Object key){if("version".equals(key)){entered.countDown();try{if(!release.await(5,TimeUnit.SECONDS))throw new IllegalStateException("fake-timeout");}catch(InterruptedException e){Thread.currentThread().interrupt();throw new IllegalStateException("fake-interrupted");}}return super.get(key);}};
            AtomicReference<Object> outcome=new AtomicReference<>();Thread worker=new Thread(()->{try{outcome.set(PilotHistoryBackup.encrypt(blocking,PUBLIC_VECTOR_CODE));}catch(Exception error){outcome.set(error);}});worker.start();check(entered.await(5,TimeUnit.SECONDS),"Crypto operation did not block");
            try{reject("backup-busy",()->PilotHistoryBackup.encrypt(actual,PUBLIC_VECTOR_CODE));}finally{release.countDown();}worker.join(5000);check(!worker.isAlive()&&outcome.get() instanceof byte[],"Original encryption failed");
            check(PilotHistoryBackup.decrypt((byte[])outcome.get(),PUBLIC_VECTOR_CODE).equals(actual),"Busy state stuck");
        });
        if(args.length>0)Files.write(Paths.get(args[0]),PilotHistoryBackup.encrypt(portable(1),PUBLIC_VECTOR_CODE));
        System.out.println("Native history backup groups: "+passed);
    }
}
