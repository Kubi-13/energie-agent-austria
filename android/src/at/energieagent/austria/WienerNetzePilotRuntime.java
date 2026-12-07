package at.energieagent.austria;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Native-only integration seam for the explicitly documented legacy account
 * profile. No default factory, provider approval switch or JavascriptInterface.
 * The application must keep its real-network entry closed until the intended
 * account-bound authorization profile and changed package are actually approved.
 * All synchronous network work belongs on an application-owned worker thread.
 */
final class WienerNetzePilotRuntime implements PilotHistory.Source, AutoCloseable {
    // Product RAM-session limit, not a declaration of provider authorization.
    static final long RAM_SESSION_MILLIS=30L*60_000L;
    interface Clock extends WienerNetzeHttpsTransport.Clock { long nowMillis(); }
    interface CredentialSource { Login open(String confirmedMeter) throws Exception; }
    static final class Failure extends Exception {
        private final String code;
        Failure(String code) { super(code); this.code=code; }
        String code() { return code; }
    }
    static final class Login implements AutoCloseable {
        final String meter;
        final long validUntilMillis;
        private byte[] id,secret,key;
        Login(String meter,byte[] id,byte[] secret,byte[] apiKey,long validUntilMillis) throws Failure {
            if(meter==null||!meter.matches(WienerNetzeRealData.METER))throw new Failure("meter-scope-mismatch");
            if(validUntilMillis<=0)throw new Failure("credentials-expired");
            this.meter=meter;this.validUntilMillis=validUntilMillis;
            try {this.id=copy(id,1024);this.secret=copy(secret,4096);this.key=apiKey(apiKey);}
            catch(Failure error) {close();throw error;}
        }
        private synchronized Credentials credentials() throws Failure {
            if(id==null||secret==null||key==null)throw new Failure("access-unavailable");
            return new Credentials(id,secret,key,validUntilMillis);
        }
        @Override public synchronized void close(){wipe(id);wipe(secret);wipe(key);id=secret=key=null;}
        @Override public String toString(){return "Login[redacted]";}
    }
    static final class MeterChoice {
        final String label;
        private final String meter;
        private final Object owner;
        private MeterChoice(String meter,Object owner,boolean ambiguous){this.meter=meter;this.owner=owner;this.label=ambiguous?"Zählpunkt "+meter:"Zählpunkt …"+meter.substring(meter.length()-6);}
        /** Native confirmation UI only; never bind to Javascript or diagnostics. */
        String confirmationLabel(){return "Zählpunkt "+meter;}
        @Override public String toString(){return "MeterChoice[redacted]";}
    }
    private static final class Credentials implements AutoCloseable {
        byte[] id,secret,key;
        final long validUntil;
        Credentials(byte[] id,byte[] secret,byte[] apiKey,long validUntil)throws Failure {
            if(validUntil<=0)throw new Failure("credentials-expired");this.validUntil=validUntil;
            try {this.id=copy(id,1024);this.secret=copy(secret,4096);this.key=apiKey(apiKey);}
            catch(Failure error){close();throw error;}
        }
        Credentials duplicate()throws Failure {return new Credentials(id,secret,key,validUntil);}
        @Override public void close(){wipe(id);wipe(secret);wipe(key);id=secret=key=null;}
    }
    private final Object lock=new Object();
    private final WienerNetzeTokenClient.Profile profile;
    private final WienerNetzeHttpsTransport.ConnectionFactory connections;
    private final Clock clock;
    private long generation,lastWall=Long.MIN_VALUE,tokenUntil,tokenStartedNanos,tokenLifetimeNanos;
    private long authorizationUntil,authorizationGeneration=-1;
    private boolean closed,busy,authorized;
    private String selected;
    private Object choiceOwner=new Object();
    private List<MeterChoice> choices=Collections.emptyList();
    private Set<String> permitted=Collections.emptySet();
    private Credentials ram;
    private CredentialSource stored;
    private byte[] token,fingerprint;
    private WienerNetzeTokenClient activeToken;
    private WienerNetzeHttpsTransport activeRead;

    WienerNetzePilotRuntime(WienerNetzeTokenClient.Profile profile,
            WienerNetzeHttpsTransport.ConnectionFactory connections,Clock clock) {
        if(profile!=WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS||connections==null||clock==null)
            throw new IllegalArgumentException("pilot-runtime-dependency");
        this.profile=profile;this.connections=connections;this.clock=clock;
    }
    private static byte[] copy(byte[] input,int maximum)throws Failure {
        if(input==null||input.length==0||input.length>maximum)throw new Failure("credentials-invalid");
        return input.clone();
    }
    private static byte[] apiKey(byte[] input)throws Failure {
        byte[] value=copy(input,1024);
        for(byte b:value)if((b&255)<33||(b&255)>126){wipe(value);throw new Failure("credentials-invalid");}
        return value;
    }
    private static void wipe(byte[] value){if(value!=null)Arrays.fill(value,(byte)0);}
    private long now()throws Failure {
        long value=clock.nowMillis();
        synchronized(lock){if(value<=0||value<lastWall)throw new Failure("clock-invalid");lastWall=value;}
        return value;
    }
    private void check(long expected)throws Failure {
        synchronized(lock){if(closed||generation!=expected)throw new Failure("request-cancelled");}
    }
    private void live(Credentials credentials,long expected)throws Failure {
        check(expected);if(now()>=credentials.validUntil)throw new Failure("credentials-expired");
    }
    private long start()throws Failure {
        synchronized(lock){
            if(closed||generation==Long.MAX_VALUE)throw new Failure("request-cancelled");
            if(busy)throw new Failure("request-busy");busy=true;return generation;
        }
    }
    private void finish(){synchronized(lock){busy=false;}}
    private void clearToken(){wipe(token);wipe(fingerprint);token=fingerprint=null;tokenUntil=tokenStartedNanos=tokenLifetimeNanos=0;}
    private void clearAccount(){
        clearToken();if(ram!=null)ram.close();ram=null;stored=null;selected=null;authorized=false;
        authorizationUntil=0;authorizationGeneration=-1;
        choices=Collections.emptyList();permitted=Collections.emptySet();choiceOwner=new Object();
    }
    /** Opens the server-provided meter list using RAM credentials only. No
     * persistence and no measurement request can occur before confirm(). */
    List<MeterChoice> begin(byte[] clientId,byte[] clientSecret,byte[] apiKey)throws Failure {
        cancel();
        long expected=start();
        Credentials pending=null;
        try {
            synchronized(lock){clearAccount();}
            pending=new Credentials(clientId,clientSecret,apiKey,Math.addExact(now(),RAM_SESSION_MILLIS));
            List<Map<String,Object>> meters=WienerNetzeRealData.normalizeMeters(raw(pending,null,null,true,expected));
            check(expected);Object owner=new Object();List<MeterChoice> next=new ArrayList<>();Set<String> ids=new HashSet<>();
            Map<String,Integer> suffixes=new HashMap<>();
            for(Map<String,Object> meter:meters){String id=(String)meter.get("id"),suffix=id.substring(id.length()-6);suffixes.put(suffix,suffixes.getOrDefault(suffix,0)+1);}
            for(Map<String,Object> meter:meters){String id=(String)meter.get("id");ids.add(id);next.add(new MeterChoice(id,owner,suffixes.get(id.substring(id.length()-6))>1));}
            synchronized(lock){
                check(expected);ram=pending;pending=null;choiceOwner=owner;permitted=Collections.unmodifiableSet(ids);
                choices=Collections.unmodifiableList(next);return choices;
            }
        }catch(Exception error){
            if(pending!=null)live(pending,expected);
            throw fixed(error);
        }
        finally{if(pending!=null)pending.close();finish();}
    }
    String confirm(MeterChoice choice,boolean confirmed)throws Failure {
        synchronized(lock){
            if(closed||busy||choice==null||!confirmed||ram==null||choice.owner!=choiceOwner||!choices.contains(choice)||!permitted.contains(choice.meter))
                throw new Failure("confirmation-required");
            if(now()>=ram.validUntil)throw new Failure("credentials-expired");
            if(selected!=null&&!selected.equals(choice.meter))throw new Failure("meter-scope-mismatch");
            selected=choice.meter;authorized=true;authorizationUntil=ram.validUntil;authorizationGeneration=generation;return selected;
        }
    }
    /** Trusted native storage supplies a separately confirmed, still-current
     * per-meter record. Provider membership is rechecked before any value read.
     * Reads and closes one supplied native Login on the caller's worker to cache
     * its deadline. No network or persistence occurs here. The commit-time
     * authorizationCurrent() check never invokes the source or storage. */
    void restoreConfirmed(String meter,CredentialSource source)throws Failure {
        if(meter==null||!meter.matches(WienerNetzeRealData.METER)||source==null)throw new Failure("meter-scope-mismatch");
        cancel();long expected=start();Credentials accepted=null;
        try{
            synchronized(lock){check(expected);clearAccount();}
            try(Login login=source.open(meter)){
                check(expected);if(login==null||!meter.equals(login.meter))throw new Failure("meter-scope-mismatch");
                accepted=login.credentials();live(accepted,expected);
                synchronized(lock){check(expected);selected=meter;stored=source;authorized=false;authorizationUntil=accepted.validUntil;authorizationGeneration=expected;}
            }
        }catch(Exception error){throw fixed(error);}
        finally{if(accepted!=null)accepted.close();finish();}
    }
    /** Bounded RAM/clock-only commit guard. Credential rotation and local
     * revocation must cancel the owner before replacing its confirmed record. */
    boolean authorizationCurrent(){
        synchronized(lock){
            if(closed||selected==null||authorizationGeneration!=generation||authorizationUntil<=0)return false;
            try{long wall=clock.nowMillis();if(wall<=0||wall<lastWall||wall>=authorizationUntil)return false;lastWall=wall;return true;}
            catch(RuntimeException invalidClock){return false;}
        }
    }
    private Credentials credentials(String meter,long expected)throws Exception {
        final CredentialSource source;
        synchronized(lock){check(expected);source=stored;if(source==null){if(ram==null)throw new Failure("access-unavailable");return ram.duplicate();}}
        try(Login login=source.open(meter)){
            check(expected);if(login==null||!meter.equals(login.meter))throw new Failure("meter-scope-mismatch");
            return login.credentials();
        }
    }
    @Override public Map<String,Object> read(String meter,LocalDate date)throws Failure {
        long expected=start();Credentials credentials=null;
        try {
            if(date==null||date.getYear()<2000||date.getYear()>2099)throw new Failure("invalid-request");
            synchronized(lock){check(expected);if(selected==null)throw new Failure("confirmation-required");if(!selected.equals(meter))throw new Failure("meter-scope-mismatch");}
            credentials=credentials(meter,expected);live(credentials,expected);
            // Renewal or a changed encrypted credential record invalidates the
            // prior account-membership check before any measurement request.
            ensureToken(credentials,expected,false);
            boolean verify; synchronized(lock){verify=!authorized;}
            if(verify){
                List<Map<String,Object>> meters=WienerNetzeRealData.normalizeMeters(raw(credentials,null,null,true,expected));
                boolean found=false;for(Map<String,Object> item:meters)if(meter.equals(item.get("id")))found=true;
                if(!found)throw new Failure("meter-access-denied");
                synchronized(lock){check(expected);authorized=true;}
            }
            Object value=raw(credentials,meter,date,false,expected);live(credentials,expected);
            Map<String,Object> result=WienerNetzeRealData.normalizeDay(value,meter,date);live(credentials,expected);
            synchronized(lock){check(expected);authorizationUntil=credentials.validUntil;authorizationGeneration=expected;}
            return result;
        }catch(Exception error){
            if(credentials!=null)try{live(credentials,expected);}catch(Failure authority){synchronized(lock){clearToken();authorized=false;}throw authority;}
            throw fixed(error);
        }
        finally{if(credentials!=null)credentials.close();finish();}
    }
    private static byte[] fingerprint(Credentials credentials)throws Exception {
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        for(byte[] field:new byte[][]{credentials.id,credentials.secret,credentials.key}){
            digest.update((byte)(field.length>>>24));digest.update((byte)(field.length>>>16));digest.update((byte)(field.length>>>8));digest.update((byte)field.length);digest.update(field);
        }
        for(int i=7;i>=0;i--)digest.update((byte)(credentials.validUntil>>>(8*i)));
        return digest.digest();
    }
    private boolean tokenCurrent(byte[] wanted,long wall)throws Failure {
        synchronized(lock){
            long elapsed=clock.nanoTime()-tokenStartedNanos;
            return token!=null&&fingerprint!=null&&MessageDigest.isEqual(wanted,fingerprint)&&wall<tokenUntil&&elapsed>=0&&elapsed<tokenLifetimeNanos;
        }
    }
    private void ensureToken(Credentials credentials,long expected,boolean force)throws Exception {
        byte[] wanted=fingerprint(credentials),fresh=null;WienerNetzeTokenClient client=null;
        try {
            long startedWall=now(),startedNanos=clock.nanoTime();live(credentials,expected);
            if(!force&&tokenCurrent(wanted,startedWall))return;
            synchronized(lock){check(expected);clearToken();authorized=false;}
            client=new WienerNetzeTokenClient(profile,connections,clock);
            synchronized(lock){check(expected);activeToken=client;}
            try(WienerNetzeTokenClient.Token granted=client.request(credentials.id,credentials.secret)){
                live(credentials,expected);long duration=(granted.expiresInSeconds-Math.min(20,granted.expiresInSeconds/10))*1000;
                long until=Math.min(Math.addExact(startedWall,duration),credentials.validUntil);
                if(until<=now())throw new Failure("credentials-expired");
                fresh=granted.accessToken();
                synchronized(lock){check(expected);token=fresh;fresh=null;fingerprint=wanted;wanted=null;tokenUntil=until;tokenStartedNanos=startedNanos;tokenLifetimeNanos=duration*1_000_000L;}
            }
        }finally{
            if(client!=null)client.close();
            synchronized(lock){if(activeToken==client)activeToken=null;}
            wipe(wanted);wipe(fresh);
        }
    }
    private Object raw(Credentials credentials,String meter,LocalDate date,boolean listing,long expected)throws Exception {
        for(int attempt=0;attempt<2;attempt++){
            ensureToken(credentials,expected,attempt>0);live(credentials,expected);
            final String bearer,key=new String(credentials.key,StandardCharsets.US_ASCII);
            synchronized(lock){check(expected);bearer=new String(token,StandardCharsets.US_ASCII);}
            WienerNetzeHttpsTransport transport=new WienerNetzeHttpsTransport(connections,new WienerNetzeJsonDecoder(),new WienerNetzeHttpsTransport.Credentials(){
                public String accessToken(){return bearer;}public String apiKey(){return key;}
                public boolean valid(){synchronized(lock){long wall=clock.nowMillis();return !closed&&generation==expected&&wall>=lastWall&&wall<credentials.validUntil;}}
            },clock);
            synchronized(lock){check(expected);activeRead=transport;}
            try {
                if(!listing&&attempt>0){
                    List<Map<String,Object>> meters=WienerNetzeRealData.normalizeMeters(transport.meters());
                    boolean found=false;for(Map<String,Object> item:meters)if(meter.equals(item.get("id")))found=true;
                    if(!found)throw new Failure("meter-access-denied");
                    synchronized(lock){check(expected);authorized=true;}
                }
                Object value=listing?transport.meters():transport.values(meter,date);live(credentials,expected);return value;
            }catch(WienerNetzeHttpsTransport.Failure error){
                if(!"credentials-rejected".equals(error.code()))throw error;
                synchronized(lock){clearToken();authorized=false;}
                if(attempt==1)throw error;
            }finally{transport.cancel();synchronized(lock){if(activeRead==transport)activeRead=null;}}
        }
        throw new Failure("credentials-rejected");
    }
    private static Failure fixed(Exception error) {
        if(error instanceof Failure)return (Failure)error;
        if(error instanceof WienerNetzeTokenClient.Failure)return new Failure(((WienerNetzeTokenClient.Failure)error).code());
        if(error instanceof WienerNetzeHttpsTransport.Failure)return new Failure(((WienerNetzeHttpsTransport.Failure)error).code());
        if(error instanceof WienerNetzeRealData.Failure)return new Failure(((WienerNetzeRealData.Failure)error).code());
        return new Failure("access-unavailable");
    }
    @Override public boolean isRetryable(Exception error){
        if(!(error instanceof Failure))return false;
        String code=((Failure)error).code();
        return "provider-timeout".equals(code)||"provider-unavailable".equals(code)||"provider-rate-limit".equals(code)||"request-busy".equals(code);
    }
    @Override public void cancel(){
        WienerNetzeTokenClient pendingToken;WienerNetzeHttpsTransport pendingRead;
        synchronized(lock){if(generation<Long.MAX_VALUE)generation++;clearToken();if(ram!=null)ram.close();ram=null;authorized=false;authorizationUntil=0;authorizationGeneration=-1;pendingToken=activeToken;pendingRead=activeRead;choiceOwner=new Object();choices=Collections.emptyList();}
        if(pendingToken!=null)pendingToken.cancel();if(pendingRead!=null)pendingRead.cancel();
    }
    @Override public void close(){synchronized(lock){closed=true;}cancel();synchronized(lock){clearAccount();}}
}
