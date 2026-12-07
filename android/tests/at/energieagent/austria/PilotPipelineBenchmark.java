package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.cert.Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.net.ssl.HttpsURLConnection;

/** Host JVM benchmark, not an Android-device or provider performance claim.
 * Every HTTP reply, credential and meter is invented. Persistence is AES-GCM
 * over isolated RAM blobs with temporary JVM keys. Only the optional result
 * argument writes a report; no previous profile or credential file is opened.
 */
public final class PilotPipelineBenchmark {
    private static final String A="AT0010001010012345678901234567890",B="AT0010001010012345678901234567891";
    private static final String ID="BENCH-CLIENT-INVENTED-ONLY",SECRET="BENCH-SECRET-INVENTED-ONLY",KEY="BENCH-APIKEY-INVENTED-ONLY",TOKEN="BENCH-TOKEN-INVENTED-ONLY";
    private static final LocalDate[] DATES={LocalDate.of(2026,3,29),LocalDate.of(2026,10,25),LocalDate.of(2026,12,6)};
    private static final int WARMUP=5,ITERATIONS=200;
    private static final Set<String> FORBIDDEN_PORTABLE_FIELDS=Collections.unmodifiableSet(new HashSet<>(Arrays.asList("clientid","client_id","clientsecret","client_secret","apikey","api_key","accesstoken","access_token","refreshtoken","refresh_token","authorization","generation","profile","enabled","nextattemptat")));
    private static int groups;
    private interface Action {void run()throws Exception;}
    private static void test(String label,Action action)throws Exception{action.run();groups++;System.out.println("PASS "+label);}
    private static void check(boolean value,String reason){if(!value)throw new AssertionError(reason);}
    private static byte[] bytes(String value){return value.getBytes(StandardCharsets.UTF_8);}
    private static String profile(int value){return String.format(java.util.Locale.ROOT,"%032x",value);}
    private static long usedHeap(){Runtime r=Runtime.getRuntime();return r.totalMemory()-r.freeMemory();}
    private static int expected(LocalDate day){ZoneId zone=ZoneId.of("Europe/Vienna");return(int)((day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()-day.atStartOfDay(zone).toInstant().toEpochMilli())/900_000L);}
    private static double quantity(LocalDate day){double total=0;for(int i=0;i<expected(day);i++)total+=(20+i%7)/1000.0;return total;}
    private static String wire(String meter,LocalDate day){
        Instant start=day.atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant();StringBuilder out=new StringBuilder();
        out.append("{\"zaehlpunkt\":\"").append(meter).append("\",\"zaehlwerke\":[{\"obisCode\":\"1-1:1.9.0\",\"einheit\":\"Wh\",\"messwerte\":[");
        for(int i=0;i<expected(day);i++){if(i>0)out.append(',');out.append("{\"zeitVon\":\"").append(start.plusSeconds(i*900L)).append("\",\"zeitBis\":\"").append(start.plusSeconds((i+1)*900L)).append("\",\"messwert\":").append(20+i%7).append(",\"qualitaet\":\"VAL\"}");}
        return out.append("]}]}").toString();
    }
    private static final class Clock implements WienerNetzePilotRuntime.Clock {
        final AtomicLong wall,nanos=new AtomicLong();
        Clock(LocalDate day){wall=new AtomicLong(day.plusDays(1).atTime(12,0).atZone(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli());}
        public long nowMillis(){return wall.get();}public long nanoTime(){return nanos.get();}
        void advance(long millis){wall.addAndGet(millis);nanos.addAndGet(millis*1_000_000L);}
    }
    private static final class Blobs implements EncryptedStore.BlobStore {
        byte[] value;
        public byte[] read(){return value==null?null:value.clone();}
        public void write(byte[] ciphertext){value=ciphertext.clone();}
        public void remove(){value=null;}
    }
    private static final class Keys implements EncryptedStore.KeyProvider {
        SecretKey key;
        public SecretKey existing(){return key;}
        public SecretKey create()throws Exception{KeyGenerator generator=KeyGenerator.getInstance("AES");generator.init(256);return key=generator.generateKey();}
        public void remove(){key=null;}
    }
    private static class Fake extends HttpsURLConnection {
        final byte[] body;InputStream input;int disconnected;
        Fake(URL url,String body){super(url);this.body=bytes(body);}
        @Override public OutputStream getOutputStream(){return new ByteArrayOutputStream();}
        @Override public int getResponseCode(){return 200;}
        @Override public Map<String,List<String>> getHeaderFields(){Map<String,List<String>> out=new LinkedHashMap<>();out.put("Content-Type",Collections.singletonList("application/json"));return out;}
        @Override public InputStream getInputStream(){return input==null?new ByteArrayInputStream(body):input;}
        @Override public void disconnect(){disconnected++;}
        @Override public void connect(){}
        @Override public boolean usingProxy(){return false;}
        @Override public String getCipherSuite(){return "SIMULATED-NOT-TLS-EVIDENCE";}
        @Override public Certificate[] getLocalCertificates(){return null;}
        @Override public Certificate[] getServerCertificates(){return new Certificate[0];}
    }
    private static final class Fixture implements AutoCloseable {
        final String meter;final Clock clock;final Blobs blobs=new Blobs();final Keys keys=new Keys();
        final PilotHistoryStore store;final PilotHistory history;final WienerNetzePilotRuntime runtime;
        final List<Fake> connections=new ArrayList<>();int tokenRequests,meterRequests,valueRequests;
        volatile boolean timeoutValues,blockValues;final AtomicReference<Blocked> pending=new AtomicReference<>();
        Fixture(String meter,LocalDate day,int profile)throws Exception {
            this.meter=meter;clock=new Clock(day);
            runtime=new WienerNetzePilotRuntime(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,url->{
                final Fake connection;
                if(url.getHost().equals("log.wien")){tokenRequests++;connection=new Fake(url,"{\"access_token\":\""+TOKEN+"\",\"token_type\":\"Bearer\",\"expires_in\":300}");}
                else if(url.getPath().endsWith("/zaehlpunkte")){meterRequests++;connection=new Fake(url,"[{\"zaehlpunktnummer\":\""+meter+"\",\"address\":\"invented-ignored\"}]");}
                else {
                    valueRequests++;String path=url.getPath();String requested=path.substring(path.indexOf("/zaehlpunkte/")+13,path.indexOf("/messwerte"));check(meter.equals(requested),"Fixture received foreign scope");
                    String query=url.getQuery();int dateIndex=query.indexOf("datumVon=")+9;LocalDate date=LocalDate.parse(query.substring(dateIndex,dateIndex+10)).plusDays(1);
                    connection=new Fake(url,wire(meter,date));
                    if(timeoutValues)connection.input=new ByteArrayInputStream(connection.body){@Override public synchronized int read(byte[] out,int offset,int size){clock.nanos.addAndGet(25_000_000_000L);return super.read(out,offset,size);}};
                    else if(blockValues){Blocked blocked=new Blocked(connection.body);connection.input=blocked;pending.set(blocked);}
                }
                connections.add(connection);return connection;
            },clock);
            store=new PilotHistoryStore(profile(profile),blobs,keys);history=new PilotHistory(profile(profile),store,runtime,clock::nowMillis,30);
        }
        void connect()throws Exception{
            List<WienerNetzePilotRuntime.MeterChoice> choices=runtime.begin(bytes(ID),bytes(SECRET),bytes(KEY));check(choices.size()==1,"Unexpected meter count");
            check(meter.equals(runtime.confirm(choices.get(0),true)),"Wrong confirmation");
        }
        void persist(LocalDate day)throws Exception{history.bind(meter,true);Map<String,Object> value=runtime.read(meter,day);history.acceptDay(meter,value,()->!runtime.authorizationCurrent());}
        @Override public void close(){history.close();runtime.close();}
    }
    private static final class Blocked extends InputStream {
        final CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);final ByteArrayInputStream data;
        Blocked(byte[] body){data=new ByteArrayInputStream(body);}
        @Override public int read(byte[] out,int offset,int count)throws IOException{
            entered.countDown();try{if(!release.await(5,TimeUnit.SECONDS))throw new IOException("fake-timeout");}catch(InterruptedException e){Thread.currentThread().interrupt();throw new IOException("fake-interrupted");}return data.read(out,offset,count);
        }
        @Override public int read()throws IOException{byte[] value=new byte[1];return read(value,0,1)<0?-1:value[0]&255;}
    }
    private static final class NeverSource implements PilotHistory.Source {
        int reads;
        public Map<String,Object> read(String meter,LocalDate day)throws Exception{reads++;throw new Exception("restore-must-not-open-provider");}
    }
    private static void noSecrets(Object value){
        if(value instanceof Map){for(Map.Entry<?,?> field:((Map<?,?>)value).entrySet()){
            String name=String.valueOf(field.getKey()).toLowerCase(java.util.Locale.ROOT);
            check(!FORBIDDEN_PORTABLE_FIELDS.contains(name),"Credential or scheduling field in portable data");noSecrets(field.getValue());
        }}else if(value instanceof List){for(Object item:(List<?>)value)noSecrets(item);}
        else if(value instanceof String){String text=(String)value;for(String secret:Arrays.asList(ID,SECRET,KEY,TOKEN))check(!text.contains(secret),"Secret value in portable data");}
    }
    private static void cipherOnly(Blobs blobs,String meter,LocalDate day){
        check(blobs.value!=null&&blobs.value.length>32,"Missing encrypted state");String value=new String(blobs.value,StandardCharsets.ISO_8859_1);
        for(String forbidden:Arrays.asList(meter,day.toString(),ID,SECRET,KEY,TOKEN))check(!value.contains(forbidden),"Plaintext in encrypted RAM blob");
    }
    private static final Map<String,List<Long>> timings=new LinkedHashMap<>();
    private static final Map<Integer,Integer> intervalCoverage=new LinkedHashMap<>();
    private static final Map<String,Integer> meterCoverage=new LinkedHashMap<>();
    private static long sampledHeapPeak;
    private static void record(String name,long start,boolean measured){if(measured)timings.computeIfAbsent(name,k->new ArrayList<>()).add(System.nanoTime()-start);sampledHeapPeak=Math.max(sampledHeapPeak,usedHeap());}
    private static void flow(int iteration,boolean measured)throws Exception{
        String meter=iteration%2==0?A:B;LocalDate date=DATES[iteration%DATES.length];long totalStart=System.nanoTime();
        try(Fixture f=new Fixture(meter,date,meter.equals(A)?1:2)){
            long start=System.nanoTime();f.connect();record("token_list_confirm",start,measured);
            start=System.nanoTime();Map<String,Object> day=f.runtime.read(meter,date);record("read_normalize",start,measured);
            check(expected(date)==((Number)day.get("receivedIntervals")).intValue()&&Boolean.FALSE.equals(day.get("demo")),"Wrong day length or example data");
            start=System.nanoTime();f.history.bind(meter,true);f.history.acceptDay(meter,day,()->!f.runtime.authorizationCurrent());PilotHistory.State durable=f.store.read();record("encrypt_and_reopen",start,measured);
            check(durable!=null&&durable.days.size()==1&&!durable.enabled,"Persisted state mismatch");cipherOnly(f.blobs,meter,date);
            start=System.nanoTime();PilotLocalAnalysis.Result result=PilotLocalAnalysis.analyze(durable.days.get(0));record("local_analysis",start,measured);
            check(result.complete&&result.allMeasured&&result.expected==expected(date)&&result.present==expected(date)&&result.kwh!=null&&Math.abs(result.kwh-quantity(date))<1e-9,"Incorrect local analysis");
            start=System.nanoTime();Map<String,Object> portable=f.history.exportPortable(meter);noSecrets(portable);
            check(portable.keySet().equals(new HashSet<>(Arrays.asList("version","mode","meterId","retentionDays","days"))),"Portable fields changed");
            Blobs restoredBlobs=new Blobs();Keys restoredKeys=new Keys();NeverSource never=new NeverSource();String targetProfile=profile(meter.equals(A)?3:4);
            PilotHistoryStore restoredStore=new PilotHistoryStore(targetProfile,restoredBlobs,restoredKeys);PilotHistory restored=new PilotHistory(targetProfile,restoredStore,never,f.clock::nowMillis,30);
            try{
                restored.restorePortable(portable,meter,true);PilotHistory.State imported=restoredStore.read();
                check(imported!=null&&!imported.enabled&&"paused".equals(imported.status)&&imported.nextAttemptAt==null&&never.reads==0,"Restore activated provider or jobs");
                PilotLocalAnalysis.Result after=PilotLocalAnalysis.analyze(imported.days.get(0));check(after.kwh.equals(result.kwh)&&after.present==result.present,"Restore changed measurements");
                cipherOnly(restoredBlobs,meter,date);check(!Arrays.equals(f.blobs.value,restoredBlobs.value),"Fresh profile copied ciphertext");
                record("portable_restore_and_analyze",start,measured);
            }finally{restored.close();}
            check(f.tokenRequests==1&&f.meterRequests==1&&f.valueRequests==1,"Unexpected request count");for(Fake connection:f.connections)check(connection.disconnected==1,"Connection retained");
            if(measured){intervalCoverage.merge(expected(date),1,Integer::sum);meterCoverage.merge(meter.equals(A)?"scope_a":"scope_b",1,Integer::sum);}
        }
        record("whole_pipeline",totalStart,measured);
    }
    private static Map<String,Object> stats(List<Long> values){
        List<Long> sorted=new ArrayList<>(values);Collections.sort(sorted);int count=sorted.size();double median=count%2==0?(sorted.get(count/2-1)/2.0+sorted.get(count/2)/2.0)/1_000_000.0:sorted.get(count/2)/1_000_000.0;
        Map<String,Object> out=new LinkedHashMap<>();out.put("samples",count);out.put("medianMs",median);out.put("p95Ms",sorted.get(Math.max(0,(int)Math.ceil(count*.95)-1))/1_000_000.0);out.put("minMs",sorted.get(0)/1_000_000.0);out.put("maxMs",sorted.get(count-1)/1_000_000.0);return out;
    }
    private static String json(Object value){
        if(value==null)return "null";if(value instanceof Number||value instanceof Boolean)return value.toString();
        if(value instanceof Map){StringBuilder out=new StringBuilder("{");boolean first=true;for(Map.Entry<?,?> item:((Map<?,?>)value).entrySet()){if(!first)out.append(',');first=false;out.append(json(String.valueOf(item.getKey()))).append(':').append(json(item.getValue()));}return out.append('}').toString();}
        if(value instanceof List){StringBuilder out=new StringBuilder("[");boolean first=true;for(Object item:(List<?>)value){if(!first)out.append(',');first=false;out.append(json(item));}return out.append(']').toString();}
        String text=String.valueOf(value);StringBuilder out=new StringBuilder("\"");for(int i=0;i<text.length();i++){char c=text.charAt(i);if(c=='"'||c=='\\')out.append('\\').append(c);else if(c<32)out.append(String.format(java.util.Locale.ROOT,"\\u%04x",(int)c));else out.append(c);}return out.append('"').toString();
    }
    public static void main(String[] args)throws Exception{
        long startHeap=usedHeap();sampledHeapPeak=startHeap;
        test("200 full synthetic auth-to-encrypted-history-analysis-restore pipelines",()->{for(int i=0;i<WARMUP;i++)flow(i,false);for(int i=0;i<ITERATIONS;i++)flow(i,true);});
        test("measured runs cover 92 96 100 intervals and two isolated meter scopes",()->{
            check(intervalCoverage.keySet().equals(new HashSet<>(Arrays.asList(92,96,100)))&&meterCoverage.size()==2,"Missing DST or meter coverage");check(meterCoverage.get("scope_a")==100&&meterCoverage.get("scope_b")==100,"Unbalanced scopes");
        });
        test("offline daily run performs no provider request then catches up bounded",()->{
            try(Fixture f=new Fixture(A,DATES[2],5)){f.connect();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);int before=f.connections.size();
                check(!f.history.runGeneration(state.generation,false,()->!f.runtime.authorizationCurrent())&&f.connections.size()==before&&f.valueRequests==0,"Offline run used network");
                long due=f.history.state().nextAttemptAt;f.clock.advance(due-f.clock.nowMillis()+1);
                check(f.history.runGeneration(state.generation,true,()->!f.runtime.authorizationCurrent())&&f.valueRequests>0&&f.valueRequests<=PilotHistory.MAX_CATCH_UP,"Offline catchup failed or unbounded");}
        });
        test("timed-out value response commits no measurement and schedules bounded retry",()->{
            try(Fixture f=new Fixture(A,DATES[2],6)){f.connect();f.history.bind(A,true);PilotHistory.State enabled=f.history.enable(A,true);f.timeoutValues=true;
                try{f.history.runGeneration(enabled.generation,true,()->!f.runtime.authorizationCurrent());throw new AssertionError("Timeout accepted");}catch(PilotHistory.Failure e){check("provider-read-failed".equals(e.code()),"Timeout classified incorrectly");}
                PilotHistory.State state=f.history.state();check(state.days.isEmpty()&&state.enabled&&"retry".equals(state.status)&&state.nextAttemptAt>f.clock.nowMillis(),"Timeout committed or lost retry");}
        });
        test("interruption during provider read leaves existing encrypted history unchanged",()->{
            try(Fixture f=new Fixture(A,DATES[2],7)){f.connect();f.history.bind(A,true);byte[] before=f.blobs.value.clone();f.blockValues=true;
                AtomicReference<Object> outcome=new AtomicReference<>();Thread worker=new Thread(()->{try{Map<String,Object> day=f.runtime.read(A,DATES[2]);f.history.acceptDay(A,day,()->!f.runtime.authorizationCurrent());outcome.set("unexpected-success");}catch(Exception e){outcome.set(e);}});worker.start();
                long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);while(f.pending.get()==null&&System.nanoTime()<deadline)Thread.yield();check(f.pending.get()!=null&&f.pending.get().entered.await(5,TimeUnit.SECONDS),"Read never blocked");
                f.runtime.cancel();f.pending.get().release.countDown();worker.join(5000);check(!worker.isAlive()&&outcome.get() instanceof WienerNetzePilotRuntime.Failure,"Cancelled read leaked");
                check(f.history.state().days.isEmpty()&&Arrays.equals(before,f.blobs.value),"Cancellation changed encrypted history");}
        });
        test("foreign scope request has no provider or encrypted-state side effect",()->{
            try(Fixture f=new Fixture(A,DATES[2],8)){f.connect();f.history.bind(A,true);byte[] before=f.blobs.value.clone();int calls=f.connections.size();
                try{f.runtime.read(B,DATES[2]);throw new AssertionError("Foreign scope accepted");}catch(WienerNetzePilotRuntime.Failure e){check("meter-scope-mismatch".equals(e.code()),"Wrong scope failure");}
                check(calls==f.connections.size()&&Arrays.equals(before,f.blobs.value),"Foreign scope caused I/O or mutation");}
        });
        test("portable credential injection is rejected without restoring any target state",()->{
            try(Fixture f=new Fixture(A,DATES[2],9)){f.connect();f.persist(DATES[2]);Map<String,Object> portable=f.history.exportPortable(A);portable.put("apiKey",KEY);
                Blobs targetBlobs=new Blobs();Keys targetKeys=new Keys();PilotHistory target=new PilotHistory(profile(10),new PilotHistoryStore(profile(10),targetBlobs,targetKeys),new NeverSource(),f.clock::nowMillis,30);
                try{try{target.restorePortable(portable,A,true);throw new AssertionError("Injected access restored");}catch(PilotHistory.Failure expected){check("invalid-history-data".equals(expected.code()),"Wrong injection failure");}
                    check(targetBlobs.value==null&&targetKeys.key==null,"Injected portable data created state");}finally{target.close();}}
        });
        Map<String,Object> report=new LinkedHashMap<>(),host=new LinkedHashMap<>(),stages=new LinkedHashMap<>();
        host.put("osName",System.getProperty("os.name"));host.put("osVersion",System.getProperty("os.version"));host.put("architecture",System.getProperty("os.arch"));host.put("javaVersion",System.getProperty("java.version"));host.put("vm",System.getProperty("java.vm.name"));host.put("availableProcessors",Runtime.getRuntime().availableProcessors());host.put("maxHeapBytes",Runtime.getRuntime().maxMemory());
        for(Map.Entry<String,List<Long>> stage:timings.entrySet())stages.put(stage.getKey(),stats(stage.getValue()));
        report.put("kind","synthetic-host-jvm-pipeline-benchmark");report.put("realNetwork",false);report.put("androidDeviceEvidence",false);report.put("existingProfilesUsed",false);report.put("persistence","AES-GCM over isolated RAM blobs and JVM keys; not Android Keystore");
        report.put("scope","token+meterlist+explicitconfirmation+real-normalization+encrypted-history+local-analysis+portable-restore");report.put("warmupIterations",WARMUP);report.put("measuredIterations",ITERATIONS);report.put("functionalGroups",groups);report.put("host",host);report.put("stages",stages);report.put("intervalCoverage",intervalCoverage);report.put("meterCoverage",meterCoverage);report.put("heapUsedBeforeBytes",startHeap);report.put("heapUsedAfterBytes",usedHeap());report.put("peakSampledHeapUsedBytes",sampledHeapPeak);report.put("timingLimitations","Includes invented response generation and in-memory transport. No radio, TLS, disk, Keystore or Android UI latency; sampled heap is not peak RSS. Native portable history only, not the outer .eaa-backup/photo archive format.");
        String encoded=json(report);new WienerNetzeJsonDecoder().decode(encoded);
        if(args.length>0){Path target=Paths.get(args[0]);Path parent=target.toAbsolutePath().getParent();if(parent!=null)Files.createDirectories(parent);Files.write(target,encoded.getBytes(StandardCharsets.UTF_8));}
        System.out.println("BENCHMARK "+encoded);System.out.println("Native pipeline benchmark functional groups: "+groups);
    }
}
