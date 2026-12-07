package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;

/** Host-only complete native auth/read/REAL-history integration. Every response
 * and credential is invented. No DNS, sockets, Android storage or real account. */
public final class WienerNetzePilotRuntimeTest {
    private static final String A="AT0010001010012345678901234567890",B="AT0010001010012345678901234567891";
    private static final LocalDate DAY=LocalDate.of(2026,12,6);
    private static final String PROFILE="b0000000000000000000000000000001";
    private static final byte[] ID=bytes("invented-client-only"),SECRET=bytes("invented-secret-only"),KEY=bytes("invented-gateway-key-only");
    private static int passed;
    private interface Action {void run()throws Exception;}
    private static void test(String name,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    private static void check(boolean value,String reason){if(!value)throw new AssertionError(reason);}
    private static byte[] bytes(String value){return value.getBytes(StandardCharsets.UTF_8);}
    private static void fail(String code,Action action)throws Exception{
        try{action.run();throw new AssertionError("Expected "+code);}catch(WienerNetzePilotRuntime.Failure error){check(code.equals(error.code())&&code.equals(error.getMessage())&&error.getCause()==null,"Unfixed failure");}
    }
    private static String wire(String meter,LocalDate day){
        Instant start=day.atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant();
        return "{\"zaehlpunkt\":\""+meter+"\",\"zaehlwerke\":[{\"obisCode\":\"1-1:1.9.0\",\"einheit\":\"Wh\",\"messwerte\":[{\"zeitVon\":\""+start+"\",\"zeitBis\":\""+start.plusSeconds(900)+"\",\"messwert\":125,\"qualitaet\":\"VAL\"}]}]}";
    }
    private static class Fake extends HttpsURLConnection{
        int status=200,disconnects;byte[] body;InputStream input;final ByteArrayOutputStream posted=new ByteArrayOutputStream();
        Fake(URL url,String json){super(url);body=bytes(json);}
        @Override public OutputStream getOutputStream(){return posted;}
        @Override public int getResponseCode(){return status;}
        @Override public Map<String,List<String>> getHeaderFields(){Map<String,List<String>> out=new LinkedHashMap<>();out.put("Content-Type",Collections.singletonList("application/json"));return out;}
        @Override public InputStream getInputStream(){return input==null?new ByteArrayInputStream(body):input;}
        @Override public void disconnect(){disconnects++;}
        @Override public boolean usingProxy(){return false;}
        @Override public void connect(){}
        @Override public String getCipherSuite(){return "FAKE-NOT-A-NETWORK-PROOF";}
        @Override public Certificate[] getLocalCertificates(){return null;}
        @Override public Certificate[] getServerCertificates(){return new Certificate[0];}
    }
    private static final class Clock implements WienerNetzePilotRuntime.Clock{
        final AtomicLong wall=new AtomicLong(Instant.parse("2026-12-07T12:00:00Z").toEpochMilli()),nanos=new AtomicLong();
        public long nowMillis(){return wall.get();}public long nanoTime(){return nanos.get();}
        void advance(long millis){wall.addAndGet(millis);nanos.addAndGet(millis*1_000_000L);}
    }
    private static final class Fixture{
        final Clock clock=new Clock();final List<String> operations=new ArrayList<>();final List<Fake> connections=new ArrayList<>();
        String listed=A,foreignPayload,factoryFailure;int tokens,lists,values,unauthorizedValues;boolean always401;
        java.util.function.Consumer<Fake> prepare=c->{};
        final WienerNetzePilotRuntime runtime=new WienerNetzePilotRuntime(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,url->{
            if(factoryFailure!=null)throw new WienerNetzeSystemConnections.Failure(factoryFailure);
            final Fake c;
            if(url.getHost().equals("log.wien")){
                operations.add("token");tokens++;c=new Fake(url,"{\"access_token\":\"invented-token-"+tokens+"\",\"token_type\":\"Bearer\",\"expires_in\":300}");
            }else if(url.getPath().endsWith("/zaehlpunkte")){
                operations.add("meters");lists++;String[] ids=listed.isEmpty()?new String[0]:listed.split(",");StringBuilder body=new StringBuilder("[");
                for(int i=0;i<ids.length;i++){if(i>0)body.append(',');body.append("{\"zaehlpunktnummer\":\"").append(ids[i]).append("\",\"address\":\"invented-address-never-displayed\"}");}body.append(']');c=new Fake(url,body.toString());
            }else{
                operations.add("values");values++;String path=url.getPath();String meter=path.substring(path.indexOf("/zaehlpunkte/")+13,path.indexOf("/messwerte"));
                String query=url.getQuery();int dateIndex=query.indexOf("datumVon=")+9;LocalDate date=LocalDate.parse(query.substring(dateIndex,dateIndex+10)).plusDays(1);
                c=new Fake(url,wire(foreignPayload==null?meter:foreignPayload,date));if(always401||unauthorizedValues-->0)c.status=401;
            }
            prepare.accept(c);connections.add(c);return c;
        },clock);
        WienerNetzePilotRuntime.MeterChoice begin()throws Exception{return runtime.begin(ID,SECRET,KEY).get(0);}
        void confirm()throws Exception{check(A.equals(runtime.confirm(begin(),true)),"Wrong confirmation");}
        WienerNetzePilotRuntime.Login login(String meter)throws Exception{return new WienerNetzePilotRuntime.Login(meter,ID,SECRET,KEY,clock.nowMillis()+86_400_000);}
        void restore()throws Exception{runtime.restoreConfirmed(A,this::login);}
    }
    private static final class BlockingInput extends InputStream{
        final CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);final ByteArrayInputStream data;
        BlockingInput(byte[] value){data=new ByteArrayInputStream(value);}
        @Override public int read(byte[] out,int offset,int length)throws IOException{
            entered.countDown();try{if(!release.await(5,TimeUnit.SECONDS))throw new IOException("fake-timeout");}catch(InterruptedException e){Thread.currentThread().interrupt();throw new IOException("fake-interrupted");}return data.read(out,offset,length);
        }
        @Override public int read()throws IOException{byte[] value=new byte[1];return read(value,0,1)<0?-1:value[0]&255;}
    }
    public static void main(String[] args)throws Exception{
        test("initial meter check is RAM only and returns masked native choices",()->{
            Fixture f=new Fixture();f.listed=A+","+B;List<WienerNetzePilotRuntime.MeterChoice> choices=f.runtime.begin(ID,SECRET,KEY);
            check(f.operations.equals(Arrays.asList("token","meters"))&&f.values==0&&choices.size()==2,"Preconfirmation fetched values");
            for(WienerNetzePilotRuntime.MeterChoice c:choices)check(c.label.startsWith("Zählpunkt …")&&!c.label.contains(A)&&!c.toString().contains(A),"Unmasked data escaped");
            fail("confirmation-required",()->f.runtime.read(A,DAY));fail("confirmation-required",()->f.runtime.confirm(choices.get(0),false));
        });
        test("explicit confirmation connects token through real normalization",()->{
            Fixture f=new Fixture();f.confirm();Map<String,Object> day=f.runtime.read(A,DAY);
            check(f.operations.equals(Arrays.asList("token","meters","values")),"Unexpected or repeated authentication");
            check(Boolean.FALSE.equals(day.get("demo"))&&"2026-12-06".equals(day.get("date"))&&Integer.valueOf(1).equals(day.get("receivedIntervals")),"Not a REAL day");
            Map<?,?> interval=(Map<?,?>)((List<?>)day.get("intervals")).get(0);check(Double.valueOf(.125).equals(interval.get("kwh")),"Wrong energy normalization");
            for(Fake connection:f.connections)check(connection.disconnects==1,"Connection retained");
        });
        test("foreign requested meter is rejected before credentials or network",()->{
            Fixture f=new Fixture();f.confirm();int before=f.connections.size();fail("meter-scope-mismatch",()->f.runtime.read(B,DAY));check(f.connections.size()==before,"Foreign meter reached network");
        });
        test("foreign response meter fails before entering history",()->{
            Fixture f=new Fixture();f.confirm();f.foreignPayload=B;fail("invalid-provider-data",()->f.runtime.read(A,DAY));
        });
        test("stale confirmation choice cannot cross account switch",()->{
            Fixture f=new Fixture();WienerNetzePilotRuntime.MeterChoice old=f.begin();f.listed=B;WienerNetzePilotRuntime.MeterChoice current=f.begin();
            fail("confirmation-required",()->f.runtime.confirm(old,true));check(B.equals(f.runtime.confirm(current,true)),"Current account choice rejected");
            fail("meter-scope-mismatch",()->f.runtime.read(A,DAY));check(f.values==0,"Previous account fetched values");
        });
        test("restored credentials recheck provider membership before values",()->{
            Fixture f=new Fixture();f.restore();f.runtime.read(A,DAY);check(f.operations.equals(Arrays.asList("token","meters","values")),"Restored account not checked");
            Fixture denied=new Fixture();denied.listed=B;denied.restore();fail("meter-access-denied",()->denied.runtime.read(A,DAY));check(denied.values==0,"Denied account fetched values");
        });
        test("native credential callback cannot relabel a foreign stored record",()->{
            Fixture f=new Fixture();fail("meter-scope-mismatch",()->f.runtime.restoreConfirmed(A,meter->f.login(B)));
            fail("confirmation-required",()->f.runtime.read(A,DAY));check(f.connections.isEmpty(),"Foreign login reached provider");
        });
        test("token expiry renews and rechecks membership",()->{
            Fixture f=new Fixture();f.restore();f.runtime.read(A,DAY);f.clock.advance(281_000);f.runtime.read(A,DAY);
            check(f.tokens==2&&f.lists==2&&f.values==2,"Token expiry reused authorization");
        });
        test("credential rotation invalidates token and prior account membership",()->{
            Fixture f=new Fixture();final byte[][] secret={SECRET};f.runtime.restoreConfirmed(A,meter->new WienerNetzePilotRuntime.Login(meter,ID,secret[0],KEY,f.clock.nowMillis()+86_400_000));f.runtime.read(A,DAY);
            secret[0]=bytes("different-invented-account-secret");f.listed=B;fail("meter-access-denied",()->f.runtime.read(A,DAY));check(f.tokens==2&&f.lists==2&&f.values==1,"Rotated account reused old membership");
        });
        test("one API401 reauthenticates once and verifies meter before retry",()->{
            Fixture f=new Fixture();f.confirm();f.unauthorizedValues=1;f.runtime.read(A,DAY);check(f.tokens==2&&f.lists==2&&f.values==2,"401 did not renew and verify exactly once");
            Fixture denied=new Fixture();denied.confirm();denied.always401=true;fail("credentials-rejected",()->denied.runtime.read(A,DAY));check(denied.tokens==2&&denied.values==2,"401 retried without bound");
        });
        test("cancelled initial RAM login requires fresh login",()->{
            Fixture f=new Fixture();f.confirm();f.runtime.cancel();fail("access-unavailable",()->f.runtime.read(A,DAY));check(f.values==0,"Cancelled RAM credentials reused");
        });
        test("cancelled late token response cannot return meter choices",()->{
            Fixture f=new Fixture();BlockingInput[] pending=new BlockingInput[1];f.prepare=c->{if(c.getURL().getHost().equals("log.wien")){pending[0]=new BlockingInput(c.body);c.input=pending[0];}};
            AtomicReference<Object> outcome=new AtomicReference<>();Thread worker=new Thread(()->{try{outcome.set(f.runtime.begin(ID,SECRET,KEY));}catch(Exception e){outcome.set(e);}});worker.start();
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);while(pending[0]==null&&System.nanoTime()<deadline)Thread.yield();check(pending[0]!=null&&pending[0].entered.await(5,TimeUnit.SECONDS),"Token never blocked");
            f.runtime.cancel();pending[0].release.countDown();worker.join(5000);check(!worker.isAlive(),"Cancelled token stuck");
            check(outcome.get() instanceof WienerNetzePilotRuntime.Failure&&"request-cancelled".equals(((WienerNetzePilotRuntime.Failure)outcome.get()).code())&&f.lists==0,"Late choices escaped");
        });
        test("backward wall clock cannot silently extend token validity",()->{
            Fixture f=new Fixture();f.restore();f.runtime.read(A,DAY);f.clock.wall.addAndGet(-1000);fail("clock-invalid",()->f.runtime.read(A,DAY));check(f.values==1,"Invalid clock reached values");
        });
        test("expired native login is rejected before authentication",()->{
            Fixture f=new Fixture();fail("credentials-expired",()->f.runtime.restoreConfirmed(A,meter->new WienerNetzePilotRuntime.Login(meter,ID,SECRET,KEY,f.clock.nowMillis())));
            check(f.connections.isEmpty(),"Expired login reached token endpoint");
        });
        test("authorization expiry during a value response rejects late data",()->{
            Fixture f=new Fixture();long until=f.clock.nowMillis()+1_000;
            f.runtime.restoreConfirmed(A,meter->new WienerNetzePilotRuntime.Login(meter,ID,SECRET,KEY,until));
            AtomicReference<BlockingInput> pending=new AtomicReference<>();f.prepare=c->{if(c.getURL().getPath().endsWith("/messwerte")){BlockingInput block=new BlockingInput(c.body);c.input=block;pending.set(block);}};
            AtomicReference<Object> outcome=new AtomicReference<>();Thread worker=new Thread(()->{try{outcome.set(f.runtime.read(A,DAY));}catch(Exception e){outcome.set(e);}});worker.start();
            long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);while(pending.get()==null&&System.nanoTime()<deadline)Thread.yield();check(pending.get()!=null&&pending.get().entered.await(5,TimeUnit.SECONDS),"Value never blocked");
            f.clock.advance(1_001);pending.get().release.countDown();worker.join(5000);check(!worker.isAlive(),"Expired response stuck");
            check(outcome.get() instanceof WienerNetzePilotRuntime.Failure&&"credentials-expired".equals(((WienerNetzePilotRuntime.Failure)outcome.get()).code()),"Expired value escaped");
        });
        test("initial RAM session has a finite product lifetime",()->{
            Fixture f=new Fixture();WienerNetzePilotRuntime.MeterChoice choice=f.begin();f.clock.advance(WienerNetzePilotRuntime.RAM_SESSION_MILLIS);
            fail("credentials-expired",()->f.runtime.confirm(choice,true));check(f.values==0,"Expired setup selected values");
        });
        test("ambiguous suffixes require full native identifiers for confirmation",()->{
            String sameSuffix="AT0020001010012345678901234567890";Fixture f=new Fixture();f.listed=A+","+sameSuffix;
            List<WienerNetzePilotRuntime.MeterChoice> choices=f.runtime.begin(ID,SECRET,KEY);
            check(!choices.get(0).label.equals(choices.get(1).label),"Same suffix choices indistinguishable");
            check(choices.get(0).label.contains(A)&&choices.get(1).label.contains(sameSuffix),"Ambiguous native list hides exact identifiers");
            check(choices.get(0).confirmationLabel().equals("Zählpunkt "+A),"Confirmation omits full exact identifier");
        });
        test("authorization guard performs no credential storage or network I/O",()->{
            Fixture f=new Fixture();AtomicInteger reads=new AtomicInteger();f.runtime.restoreConfirmed(A,meter->{reads.incrementAndGet();return f.login(meter);});
            check(reads.get()==1&&f.connections.isEmpty(),"Restore did not validate exactly one native record");
            for(int i=0;i<1000;i++)check(f.runtime.authorizationCurrent(),"Current authorization rejected");
            check(reads.get()==1&&f.connections.isEmpty(),"Commit guard performed I/O");f.runtime.cancel();check(!f.runtime.authorizationCurrent(),"Cancelled guard remains true");
        });
        test("expiry after source result prevents final history commit",()->{
            Fixture f=new Fixture();long until=f.clock.nowMillis()+1_000;
            f.runtime.restoreConfirmed(A,meter->new WienerNetzePilotRuntime.Login(meter,ID,SECRET,KEY,until));
            final PilotHistory.State[] stored={null};PilotHistory.Store store=new PilotHistory.Store(){public PilotHistory.State read(){return stored[0];}public void write(PilotHistory.State value){stored[0]=value;}public void remove(){stored[0]=null;}};
            PilotHistory history=new PilotHistory("b0000000000000000000000000000002",store,f.runtime,f.clock::nowMillis,30);history.bind(A,true);
            Map<String,Object> result=f.runtime.read(A,DAY);check(f.runtime.authorizationCurrent(),"Fresh result has no authority");
            f.clock.advance(1_001);check(!f.runtime.authorizationCurrent(),"Expired cached deadline extended");
            try{history.acceptDay(A,result,()->!f.runtime.authorizationCurrent());throw new AssertionError("Expired result committed");}
            catch(PilotHistory.Failure error){check("request-cancelled".equals(error.code()),"Wrong final expiry rejection");}
            check(history.state().days.isEmpty(),"Expired day entered history");history.close();f.runtime.close();
        });
        test("only typed transient transport failures permit background retry",()->{
            Fixture f=new Fixture();for(String code:Arrays.asList("provider-timeout","provider-unavailable","provider-rate-limit","request-busy"))check(f.runtime.isRetryable(new WienerNetzePilotRuntime.Failure(code)),"Transient refused");
            for(String code:Arrays.asList("credentials-rejected","credentials-expired","meter-access-denied","invalid-provider-data","redirect-rejected","clock-invalid","request-cancelled"))check(!f.runtime.isRetryable(new WienerNetzePilotRuntime.Failure(code)),"Permanent fault retried");
            check(!f.runtime.isRetryable(new Exception("provider-timeout")),"Exception text trusted for retry");
        });
        test("factory security refusal and DNS transient classification survive full runtime",()->{
            String[][] cases={{"tls-rejected","tls-rejected","false"},{"private-destination","private-destination","false"},
                {"invalid-dns-response","invalid-response","false"},{"invalid-response-framing","invalid-response","false"},
                {"dns-unavailable","provider-unavailable","true"},{"dns-timeout","provider-timeout","true"},{"dns-busy","request-busy","true"}};
            for(String[] item:cases){Fixture f=new Fixture();f.restore();f.factoryFailure=item[0];
                try{f.runtime.read(A,DAY);throw new AssertionError("Factory refusal accepted");}
                catch(WienerNetzePilotRuntime.Failure error){check(item[1].equals(error.code())&&Boolean.parseBoolean(item[2])==f.runtime.isRetryable(error),"Factory retry category lost");}
            }
        });
        test("close prevents new authentication and data reads",()->{
            Fixture f=new Fixture();f.confirm();f.runtime.close();int before=f.connections.size();fail("request-cancelled",()->f.runtime.read(A,DAY));fail("request-cancelled",f::begin);check(f.connections.size()==before,"Closed runtime used credentials");
        });
        test("native API response flows into REAL-only history using its source seam",()->{
            Fixture f=new Fixture();f.restore();final PilotHistory.State[] stored={null};PilotHistory.Store store=new PilotHistory.Store(){public PilotHistory.State read(){return stored[0];}public void write(PilotHistory.State value){stored[0]=value;}public void remove(){stored[0]=null;}};
            PilotHistory history=new PilotHistory(PROFILE,store,f.runtime,f.clock::nowMillis,30);history.bind(A,true);PilotHistory.State enabled=history.enable(A,true);
            check(history.runGeneration(enabled.generation,true,()->false),"History job did not read runtime");check(!history.state().days.isEmpty(),"No real history days");
            for(Map<String,Object> day:history.state().days)check(Boolean.FALSE.equals(day.get("demo")),"Example data entered real store");
            history.pause(A);check(!history.state().enabled,"History pause lost");history.close();f.runtime.close();
        });
        System.out.println("Native pilot runtime groups: "+passed);
    }
}
