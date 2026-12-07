package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-only bounded synthetic workload. Timings are NOT Android UI, flash,
 * Keystore, provider-latency, battery-life or whole-app benchmark claims. */
public final class PilotHistoryStressTest {
    private static final String P="00000000000000000000000000000009",A=WienerNetzeRealDataTest.A,B=WienerNetzeRealDataTest.B;
    private static final long NOW=Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
    private static final LocalDate YESTERDAY=LocalDate.of(2026,12,6);
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
    private static final class Blobs implements EncryptedStore.BlobStore {byte[] value;public byte[] read(){return value==null?null:value.clone();}public void write(byte[] bytes){value=bytes.clone();}public void remove(){value=null;}}
    private static final class Keys implements EncryptedStore.KeyProvider {SecretKey key;public SecretKey existing(){return key;}public SecretKey create()throws Exception{KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);return key=gen.generateKey();}public void remove(){key=null;}}
    private static final class Memory implements PilotHistory.Store {PilotHistory.State state;public PilotHistory.State read(){return state;}public void write(PilotHistory.State s){state=s;}public void remove(){state=null;}}
    private static Map<String,Object> day(LocalDate date)throws Exception{return WienerNetzeRealData.normalizeDay(WienerNetzeRealDataTest.raw(A,date),A,date);}
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> rows(Map<String,Object> day){return(List<Map<String,Object>>)day.get("intervals");}
    public static void main(String[] args)throws Exception {
        long start=System.nanoTime();Blobs blobs=new Blobs();Keys keys=new Keys();PilotHistoryStore durable=new PilotHistoryStore(P,blobs,keys);
        PilotHistory history=new PilotHistory(P,durable,(meter,date)->day(date),()->NOW,30);history.bind(A,true);
        for(int i=0;i<30;i++)history.acceptDay(A,day(YESTERDAY.minusDays(i)),()->false);
        check(history.state().days.size()==30,"30-day encrypted history missing");List<Long> timings=new ArrayList<>();
        Map<String,Object> corrected=day(YESTERDAY);
        for(int i=0;i<1000;i++){
            rows(corrected).get(0).put("kwh",0.25+i/1000.0);long at=System.nanoTime();history.acceptDay(A,corrected,()->false);timings.add(System.nanoTime()-at);
        }
        check(history.state().days.size()==30&&rows(history.state().days.get(0)).size()==96,"Corrections duplicated history");
        check(((Number)rows(history.state().days.get(0)).get(0).get("kwh")).doubleValue()==1.249,"Last corrected value lost");
        byte[] before=blobs.value.clone();int foreign=0;
        for(int i=0;i<1000;i++)try{history.acceptDay(B,corrected,()->false);throw new AssertionError("Foreign accepted");}catch(PilotHistory.Failure e){check("history-meter-mismatch".equals(e.code()),"Wrong rejection");foreign++;}
        check(Arrays.equals(before,blobs.value),"Foreign attempts mutated ciphertext");
        int malformed=0;for(int i=0;i<10000;i++){
            Map<String,Object> raw=WienerNetzeRealDataTest.raw(A,YESTERDAY);Map<String,Object> row=WienerNetzeRealDataTest.readings(raw).get(0);
            switch(i%5){case 0:row.put("zeitVon","file:///private/credentials");break;case 1:row.put("messwert",Double.NaN);break;case 2:row.put("messwert",-i-1);break;case 3:WienerNetzeRealDataTest.register(raw).put("einheit","MW");break;default:raw.put("zaehlpunkt",B);}
            try{WienerNetzeRealData.normalizeDay(raw,A,YESTERDAY);throw new AssertionError("Malformed accepted");}catch(WienerNetzeRealData.Failure expected){malformed++;}
        }
        int late=0;for(int i=0;i<200;i++){
            Memory memory=new Memory();CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicReference<Throwable> outcome=new AtomicReference<>();
            PilotHistory h=new PilotHistory(P,memory,(meter,date)->{entered.countDown();check(release.await(5,TimeUnit.SECONDS),"Fixture release timeout");return day(date);},()->NOW,30);
            h.bind(A,true);PilotHistory.State enabled=h.enable(A,true);Thread worker=new Thread(()->{try{h.runGeneration(enabled.generation,true,()->false);}catch(Throwable e){outcome.set(e);}});worker.start();check(entered.await(5,TimeUnit.SECONDS),"Fixture source timeout");h.pause(A);release.countDown();worker.join(5000);
            check(!worker.isAlive()&&outcome.get() instanceof PilotHistory.Failure&&!h.state().enabled&&h.state().days.isEmpty(),"Late response persisted");h.clear();h.close();late++;
        }
        timings.sort(Long::compareTo);double median=timings.get(500)/1_000_000.0,p95=timings.get(949)/1_000_000.0,max=timings.get(999)/1_000_000.0;
        System.out.println("PASS 30 encrypted days, 1000 correction upserts, 1000 foreign meter refusals, 10000 malformed payloads, 200 late-revoke races");
        System.out.printf(java.util.Locale.ROOT,"{\"scope\":\"host-only-real-history-synthetic\",\"days\":30,\"corrections\":1000,\"foreignRefused\":%d,\"malformedRefused\":%d,\"lateRevokeRefused\":%d,\"ciphertextBytes\":%d,\"correctionMedianMs\":%.3f,\"correctionP95Ms\":%.3f,\"correctionMaxMs\":%.3f,\"elapsedMs\":%.3f}%n",foreign,malformed,late,blobs.value.length,median,p95,max,(System.nanoTime()-start)/1_000_000.0);
    }
}
