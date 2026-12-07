package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Local portable REAL-history backup. Reuses the existing EAA-BACKUP-1 outer
 * envelope, AES-GCM, HKDF-SHA256 and generated 160-bit recovery-code format.
 * Its authenticated inner kind is distinct from household/photo backups.
 * No login, token, consent or scheduling state is accepted. Restoration and
 * target-meter confirmation remain a separate native storage transaction.
 * Mutable owned buffers are cleared; immutable JSON/JCE-internal copies cannot
 * be reliably wiped by Java, and no physical-memory erasure is promised.
 */
final class PilotHistoryBackup {
    static final String FILE_EXTENSION=".eaa-api-history";
    static final int MAX_FILE_BYTES=8*1024*1024,MAX_CLEAR_BYTES=1024*1024;
    private static final String KIND="EAA-PRIVATE-API-HISTORY";
    private static final byte[] HEAD=ascii("EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"");
    private static final byte[] IV_FIELD=ascii("\",\"iv\":\""),DATA_FIELD=ascii("\",\"data\":\""),TAIL=ascii("\"}");
    private static final byte[] INFO=ascii("Energie Agent Austria | portable backup | v1 | HKDF-SHA256 | AES-256-GCM");
    private static final byte[] CHECK_PREFIX=ascii("EAA-BACKUP-CODE-1:");
    private static final char[] ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ".toCharArray();
    private static final int MAX_CIPHER_BYTES=MAX_CLEAR_BYTES+16;
    private static final int MAX_DATA_ENCODED=(MAX_CIPHER_BYTES*4+2)/3;
    private static final int MAX_SUPPORTED_FRAME=HEAD.length+43+IV_FIELD.length+16+DATA_FIELD.length+MAX_DATA_ENCODED+TAIL.length;
    private static final Set<String> PORTABLE_FIELDS=fields("version","mode","meterId","retentionDays","days");
    private static final Set<String> WRAPPER_FIELDS=fields("format","version","history");
    private static final AtomicBoolean BUSY=new AtomicBoolean();
    private static final SecureRandom RANDOM=new SecureRandom();

    static final class Failure extends Exception {
        private final String code;
        Failure(String code){super(message(code));this.code=code;}
        String code(){return code;}
    }
    private static String message(String code){
        if("backup-invalid-code".equals(code))return "Bitte prüfe den vollständigen Rettungscode.";
        if("backup-invalid-file".equals(code))return "Diese Datei ist keine unterstützte Verlaufssicherung.";
        if("backup-open-failed".equals(code))return "Die Sicherung konnte nicht geöffnet werden. Prüfe Datei und Rettungscode. Es wurde nichts übernommen.";
        if("backup-invalid-data".equals(code))return "Diese Daten können nicht als Verlaufssicherung übernommen werden.";
        if("backup-busy".equals(code))return "Ein Sicherungsvorgang läuft bereits. Bitte warte kurz.";
        return "Die Sicherungsverschlüsselung ist nicht verfügbar.";
    }
    private static byte[] ascii(String value){return value.getBytes(StandardCharsets.US_ASCII);}
    private static Set<String> fields(String... values){return Collections.unmodifiableSet(new HashSet<>(Arrays.asList(values)));}
    private static void wipe(byte[] value){if(value!=null)Arrays.fill(value,(byte)0);}
    private static void wipe(char[] value){if(value!=null)Arrays.fill(value,'\0');}
    private PilotHistoryBackup(){}

    static char[] createRecoveryCode()throws Failure {
        byte[] raw=new byte[20];char[] body=null,check=null;
        try{
            RANDOM.nextBytes(raw);body=base32(raw);check=checksum(raw);char[] result=new char[44];int out=0;
            for(int i=0;i<36;i++){if(i>0&&i%4==0)result[out++]='-';result[out++]=i<32?body[i]:check[i-32];}
            return result;
        }catch(Exception error){throw new Failure("backup-unavailable");}
        finally{wipe(raw);wipe(body);wipe(check);}
    }
    static boolean validateRecoveryCode(char[] recoveryCode)throws Failure {
        byte[] raw=null;
        try{raw=codeBytes(recoveryCode);return true;}
        catch(Failure error){if("backup-invalid-code".equals(error.code()))return false;throw error;}
        finally{wipe(raw);}
    }
    private static char[] base32(byte[] raw){
        char[] result=new char[(raw.length*8+4)/5];int value=0,bits=0,index=0;
        for(byte input:raw){value=(value<<8)|(input&255);bits+=8;while(bits>=5){bits-=5;result[index++]=ALPHABET[(value>>>bits)&31];}value&=(1<<bits)-1;}
        if(bits>0)result[index]=ALPHABET[(value<<(5-bits))&31];return result;
    }
    private static char[] checksum(byte[] raw)throws Exception {
        MessageDigest sha=MessageDigest.getInstance("SHA-256");sha.update(CHECK_PREFIX);byte[] digest=sha.digest(raw);char[] all=null;
        try{all=base32(digest);return Arrays.copyOf(all,4);}finally{wipe(digest);wipe(all);}
    }
    private static byte[] codeBytes(char[] input)throws Failure {
        if(input==null||input.length>200)throw new Failure("backup-invalid-code");
        char[] compact=new char[36],check=null;byte[] raw=null;int length=0;
        try{
            for(char c:input){
                if(c==' '||c=='\t'||c=='\r'||c=='\n'||c=='\u00a0'||c=='-')continue;
                if(c>='a'&&c<='z')c=(char)(c-32);
                if(length==36||index(c)<0)throw new Failure("backup-invalid-code");compact[length++]=c;
            }
            if(length!=36)throw new Failure("backup-invalid-code");
            raw=new byte[20];int value=0,bits=0,at=0;
            for(int i=0;i<32;i++){value=(value<<5)|index(compact[i]);bits+=5;if(bits>=8){bits-=8;raw[at++]=(byte)(value>>>bits);}value&=(1<<bits)-1;}
            if(at!=20||bits!=0)throw new Failure("backup-invalid-code");
            check=checksum(raw);int difference=0;for(int i=0;i<4;i++)difference|=check[i]^compact[32+i];
            if(difference!=0)throw new Failure("backup-invalid-code");byte[] accepted=raw;raw=null;return accepted;
        }catch(Failure error){throw error;}
        catch(Exception error){throw new Failure("backup-unavailable");}
        finally{wipe(compact);wipe(check);wipe(raw);}
    }
    private static int index(char c){for(int i=0;i<ALPHABET.length;i++)if(ALPHABET[i]==c)return i;return -1;}

    static byte[] encrypt(Map<String,Object> portable,char[] recoveryCode)throws Failure {
        if(!BUSY.compareAndSet(false,true))throw new Failure("backup-busy");
        byte[] raw=null,clear=null,salt=null,iv=null,key=null,aad=null,ciphertext=null;
        try{
            Map<String,Object> normalized=normalizePortable(portable);Map<String,Object> wrapper=new LinkedHashMap<>();wrapper.put("format",KIND);wrapper.put("version",1);wrapper.put("history",normalized);
            clear=jsonBytes(wrapper);if(clear.length==0||clear.length>MAX_CLEAR_BYTES)throw new Failure("backup-invalid-data");
            // Never produce a file our bounded native decoder cannot reopen.
            // This preserves the shared JSON precision/scale/resource policy.
            try{new WienerNetzeJsonDecoder().decodePrivateHistoryBackup(new String(clear,StandardCharsets.UTF_8));}
            catch(Exception unsupported){throw new Failure("backup-invalid-data");}
            raw=codeBytes(recoveryCode);salt=new byte[32];iv=new byte[12];RANDOM.nextBytes(salt);RANDOM.nextBytes(iv);key=key(raw,salt);aad=binding(salt,iv);
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));cipher.updateAAD(aad);ciphertext=cipher.doFinal(clear);
            return envelope(salt,iv,ciphertext);
        }catch(Failure error){throw error;}
        catch(Exception error){throw new Failure("backup-unavailable");}
        finally{wipe(raw);wipe(clear);wipe(salt);wipe(iv);wipe(key);wipe(aad);wipe(ciphertext);BUSY.set(false);}
    }
    @SuppressWarnings("unchecked")static Map<String,Object> decrypt(byte[] input,char[] recoveryCode)throws Failure {
        if(!BUSY.compareAndSet(false,true))throw new Failure("backup-busy");
        byte[] raw=null,key=null,aad=null,clear=null;Envelope frame=null;
        try{
            frame=parseEnvelope(input);raw=codeBytes(recoveryCode);key=key(raw,frame.salt);aad=binding(frame.salt,frame.iv);
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,frame.iv));cipher.updateAAD(aad);clear=cipher.doFinal(frame.data);
            if(clear.length==0||clear.length>MAX_CLEAR_BYTES)throw new Failure("backup-open-failed");
            String text=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(clear)).toString();
            if(!text.startsWith("{")||!text.endsWith("}"))throw new Failure("backup-open-failed");
            Object value=new WienerNetzeJsonDecoder().decodePrivateHistoryBackup(text);
            if(!(value instanceof Map)||!((Map<?,?>)value).keySet().equals(WRAPPER_FIELDS))throw new Failure("backup-open-failed");
            Map<?,?> wrapper=(Map<?,?>)value;
            if(!KIND.equals(wrapper.get("format"))||integer(wrapper.get("version"),1,1)!=1||!(wrapper.get("history") instanceof Map))throw new Failure("backup-open-failed");
            return normalizePortable((Map<String,Object>)wrapper.get("history"));
        }catch(Failure error){
            if("backup-invalid-file".equals(error.code())||"backup-invalid-code".equals(error.code())||"backup-unavailable".equals(error.code()))throw error;
            throw new Failure("backup-open-failed");
        }catch(Exception error){throw new Failure("backup-open-failed");}
        finally{wipe(raw);wipe(key);wipe(aad);wipe(clear);if(frame!=null)frame.close();BUSY.set(false);}
    }
    private static byte[] key(byte[] raw,byte[] salt)throws Exception {
        // RFC5869 HKDF-SHA256, L=32. The 160-bit code is generated uniformly,
        // not a human password; no attacker-controlled KDF work parameter exists.
        Mac mac=Mac.getInstance("HmacSHA256");byte[] prk=null,expand=null;
        try{
            mac.init(new SecretKeySpec(salt,"HmacSHA256"));prk=mac.doFinal(raw);mac.init(new SecretKeySpec(prk,"HmacSHA256"));
            expand=Arrays.copyOf(INFO,INFO.length+1);expand[expand.length-1]=1;return mac.doFinal(expand);
        }finally{wipe(prk);wipe(expand);}
    }
    private static byte[] binding(byte[] salt,byte[] iv){return ascii("[\"EAA-BACKUP\",1,\"HKDF-SHA256\",\"AES-256-GCM\",\""+Base64.getUrlEncoder().withoutPadding().encodeToString(salt)+"\",\""+Base64.getUrlEncoder().withoutPadding().encodeToString(iv)+"\"]");}
    private static byte[] envelope(byte[] salt,byte[] iv,byte[] data)throws Failure {
        byte[] a=Base64.getUrlEncoder().withoutPadding().encode(salt),b=Base64.getUrlEncoder().withoutPadding().encode(iv),c=Base64.getUrlEncoder().withoutPadding().encode(data);
        try{
            int size=HEAD.length+a.length+IV_FIELD.length+b.length+DATA_FIELD.length+c.length+TAIL.length;
            if(size>MAX_FILE_BYTES||size>MAX_SUPPORTED_FRAME)throw new Failure("backup-invalid-data");
            ByteArrayOutputStream out=new ByteArrayOutputStream(size);out.write(HEAD,0,HEAD.length);out.write(a,0,a.length);out.write(IV_FIELD,0,IV_FIELD.length);out.write(b,0,b.length);out.write(DATA_FIELD,0,DATA_FIELD.length);out.write(c,0,c.length);out.write(TAIL,0,TAIL.length);return out.toByteArray();
        }finally{wipe(a);wipe(b);wipe(c);}
    }
    private static final class Envelope implements AutoCloseable {
        final byte[] salt,iv,data;
        Envelope(byte[] salt,byte[] iv,byte[] data){this.salt=salt;this.iv=iv;this.data=data;}
        public void close(){wipe(salt);wipe(iv);wipe(data);}
    }
    private static boolean matches(byte[] input,int at,byte[] expected){if(at<0||at>input.length-expected.length)return false;for(int i=0;i<expected.length;i++)if(input[at+i]!=expected[i])return false;return true;}
    private static Envelope parseEnvelope(byte[] input)throws Failure {
        int dataAt=HEAD.length+43+IV_FIELD.length+16+DATA_FIELD.length;
        if(input==null||input.length>MAX_FILE_BYTES||input.length>MAX_SUPPORTED_FRAME||input.length<dataAt+23+TAIL.length)throw new Failure("backup-invalid-file");
        byte[] stable=input.clone(),salt=null,iv=null,data=null;
        try{
            if(!matches(stable,0,HEAD)||!matches(stable,HEAD.length+43,IV_FIELD)||!matches(stable,HEAD.length+43+IV_FIELD.length+16,DATA_FIELD)||!matches(stable,stable.length-TAIL.length,TAIL))throw new Failure("backup-invalid-file");
            salt=decode(stable,HEAD.length,43,32,32);iv=decode(stable,HEAD.length+43+IV_FIELD.length,16,12,12);data=decode(stable,dataAt,stable.length-dataAt-TAIL.length,17,MAX_CIPHER_BYTES);
            Envelope accepted=new Envelope(salt,iv,data);salt=iv=data=null;return accepted;
        }finally{wipe(stable);wipe(salt);wipe(iv);wipe(data);}
    }
    private static byte[] decode(byte[] input,int at,int length,int min,int max)throws Failure {
        byte[] encoded=Arrays.copyOfRange(input,at,at+length),decoded=null,canonical=null;
        try{
            for(byte raw:encoded){int c=raw&255;if(!(c>='A'&&c<='Z'||c>='a'&&c<='z'||c>='0'&&c<='9'||c=='_'||c=='-'))throw new Failure("backup-invalid-file");}
            decoded=Base64.getUrlDecoder().decode(encoded);if(decoded.length<min||decoded.length>max)throw new Failure("backup-invalid-file");
            canonical=Base64.getUrlEncoder().withoutPadding().encode(decoded);if(!Arrays.equals(encoded,canonical))throw new Failure("backup-invalid-file");byte[] accepted=decoded;decoded=null;return accepted;
        }catch(Failure error){throw error;}catch(Exception error){throw new Failure("backup-invalid-file");}
        finally{wipe(encoded);wipe(decoded);wipe(canonical);}
    }
    private static int integer(Object value,int min,int max)throws Failure {
        if(!(value instanceof Number))throw new Failure("backup-invalid-data");double n=((Number)value).doubleValue();int result=((Number)value).intValue();
        if(!Double.isFinite(n)||n!=result||result<min||result>max)throw new Failure("backup-invalid-data");return result;
    }
    private static Map<String,Object> normalizePortable(Map<String,Object> input)throws Failure {
        try{
            if(input==null||!input.keySet().equals(PORTABLE_FIELDS)||integer(input.get("version"),1,1)!=1||!"real".equals(input.get("mode"))||!(input.get("meterId") instanceof String)||!((String)input.get("meterId")).matches(WienerNetzeRealData.METER)||!(input.get("days") instanceof List))throw new Failure("backup-invalid-data");
            int retention=integer(input.get("retentionDays"),1,30);List<?> days=(List<?>)input.get("days");if(days.size()>30)throw new Failure("backup-invalid-data");
            TreeMap<String,Map<String,Object>> unique=new TreeMap<>(Collections.reverseOrder());
            for(Object raw:days){
                rejectUnderflow(raw);
                Map<String,Object> day=PilotHistory.validateDay(raw,null);String date=(String)day.get("date");if(unique.put(date,day)!=null)throw new Failure("backup-invalid-data");
            }
            Map<String,Object> result=new LinkedHashMap<>();result.put("version",1);result.put("mode","real");result.put("meterId",input.get("meterId"));result.put("retentionDays",retention);result.put("days",new ArrayList<>(unique.values()));return result;
        }catch(Failure error){throw error;}catch(Exception error){throw new Failure("backup-invalid-data");}
    }
    private static void rejectUnderflow(Object raw)throws Failure {
        if(!(raw instanceof Map))throw new Failure("backup-invalid-data");Object rows=((Map<?,?>)raw).get("intervals");
        if(!(rows instanceof List)||((List<?>)rows).size()>100)throw new Failure("backup-invalid-data");
        for(Object value:(List<?>)rows){if(!(value instanceof Map))throw new Failure("backup-invalid-data");Object number=((Map<?,?>)value).get("kwh");
            if(number instanceof BigDecimal&&((BigDecimal)number).signum()!=0&&((BigDecimal)number).doubleValue()==0)throw new Failure("backup-invalid-data");
        }
    }
    private static byte[] jsonBytes(Object value)throws Failure {
        JsonBuffer text=new JsonBuffer();try{json(value,text);return text.toByteArray();}finally{text.wipe();}
    }
    private static final class JsonBuffer extends ByteArrayOutputStream {
        JsonBuffer(){super(MAX_CLEAR_BYTES);}
        void add(char c)throws Failure{if(count>=MAX_CLEAR_BYTES||c<32||c>126)throw new Failure("backup-invalid-data");write(c);}
        void add(String value)throws Failure{for(int i=0;i<value.length();i++)add(value.charAt(i));}
        void wipe(){Arrays.fill(buf,(byte)0);reset();}
    }
    private static void json(Object value,JsonBuffer text)throws Failure {
        if(value==null)text.add("null");
        else if(value instanceof Number||value instanceof Boolean)text.add(value.toString());
        else if(value instanceof Map){text.add('{');boolean first=true;for(Map.Entry<?,?> item:((Map<?,?>)value).entrySet()){if(!first)text.add(',');first=false;json(item.getKey(),text);text.add(':');json(item.getValue(),text);}text.add('}');}
        else if(value instanceof List){text.add('[');boolean first=true;for(Object item:(List<?>)value){if(!first)text.add(',');first=false;json(item,text);}text.add(']');}
        else if(value instanceof String){String s=(String)value;text.add('"');for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c=='"'||c=='\\')text.add('\\');text.add(c);}text.add('"');}
        else throw new Failure("backup-invalid-data");
    }
}
