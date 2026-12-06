package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.HttpsURLConnection;

/** Fake connection at the native HTTP boundary; real vault/JSON/parser/history code.
 * No socket, DNS resolution, filesystem access, Android device or existing profile. */
public final class WienerNetzePilotConnectorTest {
    static int checks;
    static final String A="AT0010001010012345678901234567890",B="AT0010001010012345678901234567891";
    static final long NOW=Instant.parse("2026-12-06T12:00:00Z").toEpochMilli();
    static void check(boolean b){if(!b)throw new AssertionError("pilot-native-chain");checks++;}
    static void error(Map<String,Object> value){check(Boolean.FALSE.equals(value.get("ok"))&&value.size()==2);}
    static final class Blobs implements WienerNetzePilotVault.BlobStore{
        byte[] value;public byte[] read(){return value==null?null:value.clone();}
        public void write(byte[] next){value=next.clone();}public void remove(){value=null;}
    }
    static final class Keys implements WienerNetzePilotVault.KeyProvider{
        final Map<String,SecretKey> values=new HashMap<>();
        public SecretKey existing(String id){return values.get(id);}
        public SecretKey create(String id){byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);SecretKey result=new SecretKeySpec(key,"AES");values.put(id,result);return result;}
        public void remove(String id){values.remove(id);}public Iterable<String> ownIds(){return new ArrayList<>(values.keySet());}
    }
    static final class Ram implements ExampleHistory.Store{
        ExampleHistory.State value;int writes;
        public ExampleHistory.State read(){return value;}public void write(ExampleHistory.State next){value=next;writes++;}public void remove(){value=null;}
    }
    static final class History implements WienerNetzeSession.History{
        final Ram ram=new Ram();final ExampleHistory engine;
        History(long now){engine=new ExampleHistory(ram,WienerNetzeSession::examplePair,()->now);}
        public Map<String,Object> snapshot(String meter){return Collections.emptyMap();}
        public void enable(String meter)throws Exception{engine.enable(meter,true);}
        public void pause(String meter)throws Exception{engine.pause(meter);}
        public void clear()throws Exception{engine.clear();}
        public void acceptPair(String meter,Map<String,Object> pair)throws Exception{throw new AssertionError("unscoped-write");}
        public void acceptPair(String meter,Map<String,Object> pair,WienerNetzeSession.HistoryCancellation scope)throws Exception{engine.acceptPair(meter,pair,scope::cancelled);}
    }
    static final class Http extends HttpsURLConnection{
        final Factory owner;final byte[] body;final int status;
        boolean disconnected;final Map<String,List<String>> headers=new LinkedHashMap<>();
        Http(URL url,Factory owner,String body,int status){super(url);this.owner=owner;this.body=body.getBytes(StandardCharsets.UTF_8);this.status=status;
            headers.put("Content-Type",Collections.singletonList("application/json; charset=utf-8"));headers.put("Content-Length",Collections.singletonList(Integer.toString(this.body.length)));
            if(status==302)headers.put("Location",Collections.singletonList("http://192.168.1.1/private"));}
        public void connect(){}public boolean usingProxy(){return false;}public void disconnect(){disconnected=true;}
        public String getCipherSuite(){return "SIMULATED-NO-TLS";}public Certificate[] getLocalCertificates(){return null;}public Certificate[] getServerCertificates(){return new Certificate[0];}
        public int getResponseCode(){return status;}public Map<String,List<String>> getHeaderFields(){return headers;}
        public InputStream getInputStream()throws java.io.IOException{
            if(owner.block&&getURL().getPath().endsWith("/messwerte")){
                owner.entered.countDown();try{if(!owner.release.await(5,TimeUnit.SECONDS))throw new java.io.IOException("test-wait-expired");}
                catch(InterruptedException e){Thread.currentThread().interrupt();throw new java.io.IOException("interrupted");}}
            return new ByteArrayInputStream(body);
        }
    }
    static final class Factory implements WienerNetzeHttpsTransport.ConnectionFactory{
        final List<Http> requests=new ArrayList<>();String mode="ok";boolean block;
        final CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
        public HttpsURLConnection open(URL url){
            check(url.getHost().equals("api.wstw.at")&&url.getProtocol().equals("https"));
            String body;int status=200;
            if(url.getQuery().equals("resultType=ALL"))body="[{\"zaehlpunktnummer\":\""+A+"\"}]";
            else{
                String from=url.getQuery().split("&datumVon=")[1].substring(0,10);LocalDate date=LocalDate.parse(from).plusDays(1);
                body=day(mode.equals("foreign")?B:A,date,mode);
                if(mode.equals("redirect"))status=302;if(mode.equals("denied"))status=403;
                if(mode.equals("json-duplicate"))body="{\"zaehlpunkt\":\""+A+"\",\"zaehlpunkt\":\""+B+"\",\"zaehlwerke\":[]}";
            }
            Http h=new Http(url,this,body,status);requests.add(h);return h;
        }
    }
    static String day(String meter,LocalDate date,String mode){
        long start=date.atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();
        StringBuilder json=new StringBuilder("{\"zaehlpunkt\":\"").append(meter).append("\",\"next\":\"http://192.168.1.1/secrets\",\"document\":\"file:///private/profile\",\"zaehlwerke\":[{\"obisCode\":\"1-1:1.9.0\",\"einheit\":\"").append(mode.equals("unit")?"MW":"KWH").append("\",\"messwerte\":[");
        boolean comma=false;for(long at=start;at<end;at+=900000){if(mode.equals("gap")&&at==start)continue;
            if(comma)json.append(',');comma=true;
            json.append("{\"zeitVon\":\"").append(Instant.ofEpochMilli(at)).append("\",\"zeitBis\":\"").append(Instant.ofEpochMilli(at+900000)).append("\",\"messwert\":0.125,\"qualitaet\":\"VAL\"}");}
        return json.append("]}]}").toString();
    }
    static final class Fixture implements AutoCloseable{
        final Blobs blobs=new Blobs();final Keys keys=new Keys();final Factory factory=new Factory();final History history;
        final WienerNetzePilotVault vault;
        final WienerNetzePilotVault.Lease lease;final WienerNetzePilotConnector connector;final WienerNetzeSession session;final String owner;
        Fixture()throws Exception{this("2026-12-05");}
        Fixture(String day)throws Exception{
            long now=LocalDate.parse(day).plusDays(1).atTime(12,0).atZone(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();
            history=new History(now);vault=new WienerNetzePilotVault("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",blobs,keys,()->now);
            try(WienerNetzePilotVault.Credentials credentials=new WienerNetzePilotVault.Credentials("SYNTHETIC-token".getBytes(StandardCharsets.US_ASCII),new byte[0],"SYNTHETIC-key".getBytes(StandardCharsets.US_ASCII),now+3600000,now+86400000)){
                lease=vault.install(A,credentials);}
            connector=WienerNetzePilotConnector.simulation(vault,lease,A,factory,System::nanoTime);
            session=new WienerNetzeSession(()->now,connector,null,history);
            Map<String,Object> begin=session.beginExample();check(Boolean.TRUE.equals(begin.get("ok")));owner=(String)begin.get("session");
            check(Boolean.TRUE.equals(session.confirmExample(owner,A,true).get("ok")));history.enable(A);
        }
        public void close(){session.close();connector.close();vault.close();}
    }
    public static void main(String[] args)throws Exception{
        long started=System.nanoTime();
        try{WienerNetzePilotConnector.production();throw new AssertionError("production-open");}catch(IllegalStateException expected){check("api-approval-required".equals(expected.getMessage()));}
        for(String date:new String[]{"2026-03-29","2026-10-25","2026-12-05"})try(Fixture f=new Fixture(date)){
                Map<String,Object> result=f.session.readDayExample(f.owner,date);check(Boolean.TRUE.equals(result.get("ok")));
                Map<?,?> day=(Map<?,?>)result.get("day");int expectedCount=date.endsWith("03-29")?92:date.endsWith("10-25")?100:96;
                check(((Number)day.get("receivedIntervals")).intValue()==expectedCount&&Boolean.TRUE.equals(day.get("demo")));
                double total=0;for(Object row:(List<?>)day.get("intervals"))total+=((Number)((Map<?,?>)row).get("kwh")).doubleValue();check(total==expectedCount*0.125);
            check(f.history.ram.writes>1);check(!new String(f.blobs.value,StandardCharsets.ISO_8859_1).contains("SYNTHETIC-token"));
            for(Http h:f.factory.requests){check(h.disconnected&&!h.getInstanceFollowRedirects()&&"GET".equals(h.getRequestMethod()));check("".equals(h.getRequestProperty("Cookie")));}
            int before=f.factory.requests.size();try{f.connector.values(B,LocalDate.parse("2026-12-05"));throw new AssertionError("scope-open");}catch(IllegalArgumentException expected){check(f.factory.requests.size()==before);}
            try{WienerNetzePilotConnector.simulation(f.vault,f.lease,B,f.factory,System::nanoTime);throw new AssertionError("lease-relabelled");}catch(WienerNetzePilotVault.Failure expected){checks++;}
        }
        for(String mode:new String[]{"foreign","unit","redirect","denied","json-duplicate"})try(Fixture f=new Fixture()){
            f.factory.mode=mode;int before=f.history.ram.writes;error(f.session.readDayExample(f.owner,"2026-12-05"));check(before==f.history.ram.writes);
            check(f.factory.requests.size()==2); // List + failed day; never visit injected LAN/file locations.
        }
        try(Fixture f=new Fixture()){
            f.factory.mode="gap";Map<String,Object> result=f.session.readDayExample(f.owner,"2026-12-05");check(Boolean.TRUE.equals(result.get("ok")));
            Map<?,?> day=(Map<?,?>)result.get("day");check(((Number)day.get("missingIntervals")).intValue()==1&&Boolean.FALSE.equals(day.get("complete")));
        }
        try(Fixture f=new Fixture()){
            f.factory.block=true;AtomicReference<Map<String,Object>> late=new AtomicReference<>();int before=f.history.ram.writes;
            Thread worker=new Thread(()->late.set(f.session.readDayExample(f.owner,"2026-12-05")));worker.start();
            try{check(f.factory.entered.await(5,TimeUnit.SECONDS));f.vault.revoke();f.connector.cancel();f.factory.release.countDown();worker.join(5000);
                check(!worker.isAlive());error(late.get());check(f.history.ram.writes==before&&f.blobs.value==null&&f.keys.values.isEmpty());
            }finally{f.factory.release.countDown();worker.join(5000);}
        }
        try(Fixture f=new Fixture()){
            for(int i=0;i<200;i++)check(Boolean.TRUE.equals(f.session.readDayExample(f.owner,"2026-12-05").get("ok")));
            check(f.factory.requests.size()==401); // No hidden fetches, redirects, file or LAN connections.
            error(f.session.readDayExample("FOREIGN-owner","2026-12-05"));check(f.factory.requests.size()==401);
        }
        System.out.println("PASS native pilot end-to-end/attack/stress: "+checks+" checks, 200 full fetch+JSON+validation+history cycles, elapsedMs="+(System.nanoTime()-started)/1000000);
    }
}
