package at.energieagent.austria;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-only synthetic meter/day data, RAM stores, clocks and AES keys.
 * This is not an Android Keystore/process/device or real-provider proof. */
public final class PilotHistoryTest {
    private static final String A=WienerNetzeRealDataTest.A,B=WienerNetzeRealDataTest.B,P="00000000000000000000000000000001",Q="00000000000000000000000000000002";
    private static int passed;
    interface Action{void run()throws Exception;}
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
    private static void test(String label,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+label);}
    private static void reject(String code,Action action)throws Exception{try{action.run();throw new AssertionError("Expected refusal");}catch(PilotHistory.Failure e){check(code==null||code.equals(e.code()),"Unexpected refusal "+e.code());check(e.getCause()==null,"Cause leaked");}}
    private static final class Clock implements PilotHistory.Clock{long at=Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();public long nowMillis(){return at;}}
    private static final class Store implements PilotHistory.Store {PilotHistory.State state;int writes;boolean failWrite,failRemove;public PilotHistory.State read(){return state;}public void write(PilotHistory.State s)throws Exception{if(failWrite)throw new Exception("PRIVATE-SENTINEL");state=s;writes++;}public void remove()throws Exception{if(failRemove)throw new Exception("PRIVATE-SENTINEL");state=null;}}
    private static final class Source implements PilotHistory.Source {int calls,cancels;boolean fail;CountDownLatch entered,release;public Map<String,Object> read(String meter,LocalDate date)throws Exception{calls++;if(entered!=null){entered.countDown();check(release.await(5,TimeUnit.SECONDS),"Fixture release timeout");}if(fail)throw new Exception("PRIVATE-SENTINEL");return day(meter,date);}public void cancel(){cancels++;}public boolean isRetryable(Exception error){return fail;}}
    private static final class Fixture {final Clock clock=new Clock();final Store store=new Store();final Source source=new Source();final PilotHistory history=new PilotHistory(P,store,source,clock,30);}
    private static Map<String,Object> day(String meter,LocalDate date)throws Exception{return WienerNetzeRealData.normalizeDay(WienerNetzeRealDataTest.raw(meter,date),meter,date);}
    private static LocalDate yesterday(){return LocalDate.of(2026,12,6);}
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> rows(Map<String,Object> day){return(List<Map<String,Object>>)day.get("intervals");}
    private static final class Blobs implements EncryptedStore.BlobStore {byte[] value;boolean corruptWrite;public byte[] read(){return value==null?null:value.clone();}public void write(byte[] bytes){value=bytes.clone();if(corruptWrite)value[value.length-1]^=1;}public void remove(){value=null;}}
    private static final class Keys implements EncryptedStore.KeyProvider {SecretKey key;public SecretKey existing(){return key;}public SecretKey create()throws Exception{KeyGenerator g=KeyGenerator.getInstance("AES");g.init(256);return key=g.generateKey();}public void remove(){key=null;}}
    public static void main(String[] args)throws Exception{
        test("empty real history is not bound or enabled until explicit meter confirmation",()->{
            Fixture f=new Fixture();check(f.history.state()==null&&f.store.writes==0,"Constructor wrote");reject("confirmation-required",()->f.history.bind(A,false));
            PilotHistory.State bound=f.history.bind(A,true);check(!bound.enabled&&"paused".equals(bound.status)&&bound.days.isEmpty(),"Binding enabled source");reject("history-meter-mismatch",()->f.history.bind(B,true));
        });
        test("REAL day accepts one confirmed meter and rejects example mode and foreign scope",()->{
            Fixture f=new Fixture();f.history.bind(A,true);Map<String,Object> value=day(A,yesterday());f.history.acceptDay(A,value,()->false);
            reject("history-meter-mismatch",()->f.history.acceptDay(B,value,()->false));value.put("demo",true);reject("invalid-history-data",()->f.history.acceptDay(A,value,()->false));check(f.history.state().days.size()==1,"Existing day changed");
        });
        test("correction replaces its day without duplicate intervals or zero filling",()->{
            Fixture f=new Fixture();f.history.bind(A,true);Map<String,Object> value=day(A,yesterday());f.history.acceptDay(A,value,()->false);rows(value).get(0).put("kwh",0.5);rows(value).remove(1);value.put("receivedIntervals",95);value.put("missingIntervals",1);value.put("complete",false);f.history.acceptDay(A,value,()->false);
            PilotHistory.State state=f.history.state();check(state.days.size()==1&&rows(state.days.get(0)).size()==95&&((Number)rows(state.days.get(0)).get(0).get("kwh")).doubleValue()==0.5,"Correction or missingness lost");
        });
        test("caller mutation and returned snapshot mutation cannot alter durable immutable days",()->{
            Fixture f=new Fixture();f.history.bind(A,true);Map<String,Object> value=day(A,yesterday());f.history.acceptDay(A,value,()->false);rows(value).clear();Map<String,Object> snapshot=f.history.snapshot(A);((List<?>)snapshot.get("days")).clear();check(f.history.state().days.get(0).get("receivedIntervals").equals(96),"Mutation reached history");
            check(!snapshot.containsKey("generation")&&!snapshot.containsKey("profile")&&!snapshot.containsKey("accessToken")&&"real".equals(snapshot.get("mode")),"Capability escaped snapshot");
        });
        test("closed days only and retention prune use Vienna calendar age",()->{
            Fixture f=new Fixture();f.history.bind(A,true);reject("history-period-outside-retention",()->f.history.acceptDay(A,day(A,LocalDate.of(2026,12,7)),()->false));
            reject("history-period-outside-retention",()->f.history.acceptDay(A,day(A,LocalDate.of(2026,11,6)),()->false));f.history.acceptDay(A,day(A,yesterday()),()->false);f.clock.at+=31L*86_400_000;check(f.history.state().days.isEmpty(),"Expired rows retained");
        });
        test("stricter provider retention on reopen prunes encrypted-state policy safely",()->{
            Fixture f=new Fixture();f.history.bind(A,true);f.history.acceptDay(A,day(A,yesterday().minusDays(3)),()->false);PilotHistory narrower=new PilotHistory(P,f.store,f.source,f.clock,2);check(narrower.state().days.isEmpty()&&narrower.state().retentionDays==2,"Narrow policy ignored");
        });
        test("daily catchup is bounded and replay before next deadline does not fetch again",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);check(f.history.runGeneration(state.generation,true,()->false),"Run failed");check(f.source.calls==7&&f.history.state().days.size()==7,"Unbounded or missing catchup");
            check(!f.history.runGeneration(state.generation,true,()->false)&&f.source.calls==7,"Deadline ignored");
        });
        test("offline transition uses no source and recovers after bounded retry",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);check(!f.history.runGeneration(state.generation,false,()->false)&&f.source.calls==0&&"offline".equals(f.history.state().status),"Offline attempted source");
            f.clock.at+=PilotHistory.MIN_RETRY_MS;check(f.history.runGeneration(state.generation,true,()->false)&&f.source.calls==7,"Offline recovery failed");
        });
        test("failed source returns sanitized error and preserves previous complete day",()->{
            Fixture f=new Fixture();f.history.bind(A,true);f.history.acceptDay(A,day(A,yesterday().minusDays(8)),()->false);PilotHistory.State state=f.history.enable(A,true);f.source.fail=true;reject("provider-read-failed",()->f.history.runGeneration(state.generation,true,()->false));
            check(f.history.state().days.size()==1&&"retry".equals(f.history.state().status),"Error erased old day");
        });
        test("pause during blocked read prevents late commit and stale generation jobs",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);f.source.entered=new CountDownLatch(1);f.source.release=new CountDownLatch(1);AtomicReference<Throwable> failure=new AtomicReference<>();
            Thread worker=new Thread(()->{try{f.history.runGeneration(state.generation,true,()->false);}catch(Throwable e){failure.set(e);}});worker.start();check(f.source.entered.await(5,TimeUnit.SECONDS),"No source call");f.history.pause(A);f.source.release.countDown();worker.join(5000);check(!worker.isAlive()&&failure.get() instanceof PilotHistory.Failure,"Late worker not cancelled");
            check(f.history.state().days.isEmpty()&&!f.history.state().enabled&&!f.history.runGeneration(state.generation,true,()->false),"Late response persisted");
        });
        test("clear and rebind cannot resurrect an earlier in-flight response",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);f.source.entered=new CountDownLatch(1);f.source.release=new CountDownLatch(1);AtomicReference<Throwable> failure=new AtomicReference<>();Thread worker=new Thread(()->{try{f.history.runGeneration(state.generation,true,()->false);}catch(Throwable e){failure.set(e);}});worker.start();check(f.source.entered.await(5,TimeUnit.SECONDS),"No source call");f.history.clear();f.history.bind(B,true);f.source.release.countDown();worker.join(5000);check(!worker.isAlive()&&f.history.state().days.isEmpty()&&B.equals(f.history.state().meterId),"Deleted context revived");
        });
        test("cross-instance persisted generation rejects previous owner jobs after pause",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);PilotHistory other=new PilotHistory(P,f.store,f.source,f.clock,30);other.pause(A);check(!f.history.runGeneration(state.generation,true,()->false)&&f.source.calls==0,"Old generation resumed");
        });
        test("ciphertext survives fresh instance reopen but contains no plaintext meter or day",()->{
            Clock clock=new Clock();Source source=new Source();Blobs blobs=new Blobs();Keys keys=new Keys();PilotHistoryStore store=new PilotHistoryStore(P,blobs,keys);PilotHistory first=new PilotHistory(P,store,source,clock,30);first.bind(A,true);first.acceptDay(A,day(A,yesterday()),()->false);first.close();
            String bytes=new String(blobs.value,StandardCharsets.ISO_8859_1);check(!bytes.contains(A)&&!bytes.contains("2026-12-06"),"Plaintext persisted");PilotHistory next=new PilotHistory(P,new PilotHistoryStore(P,blobs,keys),source,clock,30);check(next.state().days.size()==1&&!next.state().enabled,"Reopen lost rows or enabled jobs");
        });
        test("tampered ciphertext foreign profile and failed persistence are not overwritten",()->{
            Clock clock=new Clock();Source source=new Source();Blobs blobs=new Blobs();Keys keys=new Keys();PilotHistory first=new PilotHistory(P,new PilotHistoryStore(P,blobs,keys),source,clock,30);first.bind(A,true);byte[] good=blobs.value.clone();blobs.value[blobs.value.length-1]^=1;
            reject("history-storage-unavailable",()->first.acceptDay(A,day(A,yesterday()),()->false));
            check(!Arrays.equals(good,blobs.value),"Tamper overwritten");blobs.value=good;PilotHistoryStore foreign=new PilotHistoryStore(Q,blobs,keys);reject("history-profile-mismatch",()->foreign.read());
        });
        test("full encrypted removal removes both ciphertext and dedicated key",()->{
            Clock clock=new Clock();Source source=new Source();Blobs blobs=new Blobs();Keys keys=new Keys();PilotHistory history=new PilotHistory(P,new PilotHistoryStore(P,blobs,keys),source,clock,30);history.bind(A,true);history.acceptDay(A,day(A,yesterday()),()->false);history.clear();check(blobs.value==null&&keys.key==null&&history.state()==null,"Cipher or key retained");
        });
        test("scheduler failure compensates by durable pause and rejects jobs until reconcile",()->{
            Fixture f=new Fixture();f.history.bind(A,true);final int[] calls={0};PilotHistoryController controller=new PilotHistoryController(f.history,new PilotHistoryController.Scheduler(){public void schedule(String g)throws Exception{calls[0]++;throw new Exception("PRIVATE");}public void cancel(){calls[0]++;}});
            reject("history-schedule-unavailable",()->controller.enable(A,true));check(!f.history.state().enabled&&calls[0]==2,"Enabled despite scheduling failure");check(!controller.runJob(f.history.state().generation,true,()->false),"Uncertain job ran");
        });
        test("opening and reconciling absent or paused state never enables daily consent",()->{
            Fixture f=new Fixture();final List<String> operations=new ArrayList<>();PilotHistoryController controller=new PilotHistoryController(f.history,new PilotHistoryController.Scheduler(){public void schedule(String g){operations.add("schedule");}public void cancel(){operations.add("cancel");}});
            controller.reconcile();f.history.bind(A,true);controller.reconcile();check(operations.equals(Arrays.asList("cancel","cancel")),"Reconcile silently enabled");
        });
        test("invalid binary trailing bytes mode and future clock state fail closed",()->{
            Fixture f=new Fixture();f.history.bind(A,true);String encoded=PilotHistory.encode(f.history.state());byte[] raw=java.util.Base64.getDecoder().decode(encoded);byte[] tail=Arrays.copyOf(raw,raw.length+1);reject("invalid-history-data",()->PilotHistory.decode(java.util.Base64.getEncoder().encodeToString(tail)));
            raw[6]='d';reject("invalid-history-data",()->PilotHistory.decode(java.util.Base64.getEncoder().encodeToString(raw)));
            PilotHistory.State enabled=f.history.enable(A,true);f.history.runGeneration(enabled.generation,false,()->false);f.clock.at-=1000;reject("clock-error",()->f.history.state());
        });
        test("portable real history contains only days and restores paused into empty target",()->{
            Fixture f=new Fixture();f.history.bind(A,true);f.history.acceptDay(A,day(A,yesterday()),()->false);f.history.enable(A,true);Map<String,Object> portable=f.history.exportPortable(A);
            check(portable.size()==5&&!portable.containsKey("generation")&&!portable.containsKey("enabled")&&!portable.containsKey("accessToken")&&!portable.containsKey("profile"),"Rights or credential state exported");
            Store target=new Store();PilotHistory other=new PilotHistory(Q,target,new Source(),f.clock,30);reject("confirmation-required",()->other.restorePortable(portable,A,false));PilotHistory.State restored=other.restorePortable(portable,A,true);
            check(!restored.enabled&&restored.days.size()==1&&"paused".equals(restored.status),"Restore reenabled source");
            Map<String,Object> changed=new LinkedHashMap<>(portable);changed.put("days",new ArrayList<>());reject("history-restore-conflict",()->other.restorePortable(changed,A,true));check(other.state().days.size()==1,"Conflict changed target");
        });
        test("failed clear fences other controller late writes until explicit successful recovery",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);PilotHistory other=new PilotHistory(P,f.store,f.source,f.clock,30);f.source.entered=new CountDownLatch(1);f.source.release=new CountDownLatch(1);AtomicReference<Throwable> failure=new AtomicReference<>();
            Thread worker=new Thread(()->{try{other.runGeneration(state.generation,true,()->false);}catch(Throwable e){failure.set(e);}});worker.start();check(f.source.entered.await(5,TimeUnit.SECONDS),"No source call");f.store.failRemove=true;reject("history-storage-unavailable",()->f.history.clear());f.source.release.countDown();worker.join(5000);check(!worker.isAlive()&&f.store.state.days.isEmpty(),"Failed clear allowed late mutation");reject("request-cancelled",()->other.state());
            f.store.failRemove=false;f.history.clear();check(other.state()==null,"Explicit recovery failed");
        });
        test("foreign pause is rejected without cancelling legitimate source or generation",()->{
            Fixture f=new Fixture();f.history.bind(A,true);PilotHistory.State state=f.history.enable(A,true);reject("history-meter-mismatch",()->f.history.pause(B));check(f.source.cancels==0&&f.history.state().generation.equals(state.generation),"Foreign pause disrupted valid owner");
        });
        test("failing transport cancellation cannot prevent local history deletion",()->{
            Store store=new Store();PilotHistory history=new PilotHistory(P,store,new PilotHistory.Source(){public Map<String,Object> read(String meter,LocalDate date)throws Exception{return day(meter,date);}public void cancel(){throw new IllegalStateException("PRIVATE-TRANSPORT");}},new Clock(),30);
            history.bind(A,true);history.acceptDay(A,day(A,yesterday()),()->false);history.clear();check(history.state()==null&&store.state==null,"Cancel failure blocked local deletion");
        });
        test("unknown permanent source refusal durably pauses daily submission without retry",()->{
            Store store=new Store();PilotHistory history=new PilotHistory(P,store,(meter,date)->{throw new Exception("PRIVATE-AUTH-REFUSAL");},new Clock(),30);history.bind(A,true);PilotHistory.State enabled=history.enable(A,true);
            reject("provider-read-refused",()->history.runGeneration(enabled.generation,true,()->false));check(!history.state().enabled&&history.state().nextAttemptAt==null&&!history.runGeneration(enabled.generation,true,()->false),"Wrong credential would be retried");
        });
        test("two controllers serialize consent and schedule including failed older compensation",()->{
            for(boolean failOlder:new boolean[]{false,true}){
                Fixture f=new Fixture();f.history.bind(A,true);CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1),secondFinished=new CountDownLatch(1);AtomicReference<String> scheduled=new AtomicReference<>();AtomicReference<Throwable> secondError=new AtomicReference<>();
                PilotHistoryController older=new PilotHistoryController(f.history,new PilotHistoryController.Scheduler(){public void schedule(String g)throws Exception{entered.countDown();check(release.await(5,TimeUnit.SECONDS),"Fixture schedule release timeout");if(failOlder)throw new Exception("PRIVATE-SCHEDULE");scheduled.set(g);}public void cancel(){scheduled.set(null);}});
                PilotHistoryController newer=new PilotHistoryController(new PilotHistory(P,f.store,f.source,f.clock,30),new PilotHistoryController.Scheduler(){public void schedule(String g){scheduled.set(g);}public void cancel(){scheduled.set(null);}});
                Thread first=new Thread(()->{try{older.enable(A,true);}catch(Exception ignored){}});Thread second=new Thread(()->{try{newer.enable(A,true);}catch(Throwable e){secondError.set(e);}finally{secondFinished.countDown();}});
                first.start();check(entered.await(5,TimeUnit.SECONDS),"No older schedule");second.start();check(!secondFinished.await(150,TimeUnit.MILLISECONDS),"Newer control interleaved before compensation");release.countDown();first.join(5000);second.join(5000);
                check(!first.isAlive()&&!second.isAlive()&&secondError.get()==null&&f.history.state().enabled&&f.history.state().generation.equals(scheduled.get()),"Old scheduling overwrote new consent");
            }
        });
        test("foreign controller pause cannot cancel legitimate scheduled generation",()->{
            Fixture f=new Fixture();f.history.bind(A,true);AtomicReference<String> scheduled=new AtomicReference<>();PilotHistoryController controller=new PilotHistoryController(f.history,new PilotHistoryController.Scheduler(){public void schedule(String g){scheduled.set(g);}public void cancel(){scheduled.set(null);}});
            PilotHistory.State enabled=controller.enable(A,true);reject("history-meter-mismatch",()->controller.pause(B));check(enabled.generation.equals(scheduled.get())&&f.history.state().enabled,"Foreign pause cancelled real job");
        });
        System.out.println("REAL HISTORY: "+passed+" groups passed");
    }
}
