package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** RAM-only encrypted fake codec. Serialization is test-only, never an app format. */
public final class ExampleHistoryTest {
    private static final String A=ExampleHistory.FIRST_METER,B=ExampleHistory.SECOND_METER;
    private static final ZoneId VIENNA=ZoneId.of("Europe/Vienna");
    private static final long NOW=Instant.parse("2026-12-05T12:00:00Z").toEpochMilli(),DAY=86400000L;
    private static int passed;
    private interface Action{void run()throws Exception;}
    private static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void test(String name,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    private static void error(String code,Action action)throws Exception{try{action.run();throw new AssertionError("Expected fixed history error");}catch(ExampleHistory.HistoryException failure){check(code.equals(failure.code()),"Unexpected error code: "+failure.code());check(failure.getCause()==null&&!failure.getMessage().contains("PRIVATE"),"Diagnostics escaped");}}
    private static Map<String,Object> map(Object...values){Map<String,Object> result=new LinkedHashMap<>();for(int index=0;index<values.length;index+=2)result.put((String)values[index],values[index+1]);return result;}
    @SuppressWarnings("unchecked")private static Map<String,Object> obj(Object value){return(Map<String,Object>)value;}
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> rows(Object value){return(List<Map<String,Object>>)value;}
    private static Map<String,Object> day(LocalDate date,double energy){
        long start=date.atStartOfDay(VIENNA).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();List<Map<String,Object>> rows=new ArrayList<>();
        for(long time=start;time<end;time+=900000L)rows.add(map("start",time,"end",time+900000L,"kwh",energy,"quality","measured"));
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",rows.size(),"intervals",rows,"receivedIntervals",rows.size(),"missingIntervals",0,"complete",true,"demo",true);
    }
    private static Map<String,Object> pair(LocalDate date,double energy){return map("day",day(date,energy),"referenceDay",day(date.minusDays(7),energy));}
    private static void resize(Map<String,Object> day,int count){List<Map<String,Object>> values=rows(day.get("intervals"));while(values.size()>count)values.remove(values.size()-1);int expected=((Number)day.get("expectedIntervals")).intValue();day.put("receivedIntervals",values.size());day.put("missingIntervals",expected-values.size());day.put("complete",values.size()==expected);}
    private static double total(Map<String,Object> day){double total=0;for(Map<String,Object> row:rows(day.get("intervals")))total+=((Number)row.get("kwh")).doubleValue();return total;}
    private static final class EncryptedFakeStore implements ExampleHistory.Store{
        byte[] ciphertext;SecretKey key;int reads,writes,removes;boolean failBeforeWrite,failAfterWrite,failRemove,ghostRemove;Runnable beforeRead,afterWrite;
        EncryptedFakeStore()throws Exception{KeyGenerator generator=KeyGenerator.getInstance("AES");generator.init(256);key=generator.generateKey();}
        void raw(Map<String,Object> map)throws Exception{
            byte[] plain;
            try(ByteArrayOutputStream output=new ByteArrayOutputStream();ObjectOutputStream stream=new ObjectOutputStream(output)){stream.writeObject(map);stream.flush();plain=output.toByteArray();}
            try{Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key);byte[] body=cipher.doFinal(plain);ciphertext=ByteBuffer.allocate(12+body.length).put(cipher.getIV()).put(body).array();}finally{Arrays.fill(plain,(byte)0);}
        }
        @Override public ExampleHistory.State read()throws Exception{
            reads++;if(beforeRead!=null)beforeRead.run();if(ciphertext==null)return null;if(ciphertext.length<28||ciphertext.length>2000000||key==null)throw new Exception("PRIVATE-codec");
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOfRange(ciphertext,0,12)));byte[] plain=cipher.doFinal(ciphertext,12,ciphertext.length-12);
            try(ObjectInputStream stream=new ObjectInputStream(new ByteArrayInputStream(plain))){return ExampleHistory.State.fromMap(obj(stream.readObject()));}finally{Arrays.fill(plain,(byte)0);}
        }
        @Override public void write(ExampleHistory.State state)throws Exception{writes++;if(failBeforeWrite)throw new Exception("PRIVATE-write-before");raw(state.toMap());if(afterWrite!=null)afterWrite.run();if(failAfterWrite)throw new Exception("PRIVATE-write-after");}
        @Override public void remove()throws Exception{removes++;if(failRemove)throw new Exception("PRIVATE-remove");if(!ghostRemove)ciphertext=null;}
    }
    private static final class Fixture{
        long now=NOW;int calls,failures;double energy=0.25;int supplied=100;boolean unknown;String quality="measured";Runnable fetchHook;
        final List<LocalDate> dates=new ArrayList<>();final List<String> meters=new ArrayList<>();
        final EncryptedFakeStore store=new EncryptedFakeStore();final ExampleHistory engine;
        Fixture()throws Exception{engine=reopen();}
        ExampleHistory reopen(){return new ExampleHistory(store,(meter,date)->{calls++;dates.add(date);meters.add(meter);if(fetchHook!=null)fetchHook.run();if(failures-->0)throw new Exception("PRIVATE-source");Map<String,Object> pair=pair(date,energy);Map<String,Object> day=obj(pair.get("day"));resize(day,Math.min(supplied,((Number)day.get("expectedIntervals")).intValue()));for(Map<String,Object> row:rows(day.get("intervals")))row.put("quality",unknown?"unknown":quality);return pair;},()->now);}
        LocalDate today(){return Instant.ofEpochMilli(now).atZone(VIENNA).toLocalDate();}
    }
    private static void await(CountDownLatch latch)throws Exception{check(latch.await(5,TimeUnit.SECONDS),"Fixture timed out");}
    public static void main(String[] args)throws Exception{
        test("quality-only L3 to L2 to measured corrections survive encrypted reopening without double-counting",()->{
            Fixture f=new Fixture();f.quality="provisional";f.engine.enable(A,true);
            ExampleHistory.State provisional=f.engine.run(true,true,()->false);
            check("retry".equals(provisional.status)&&provisional.lastSuccessAt==null&&provisional.pairs.size()==7,"Provisional values became confirmed success");
            double energy=total(obj(provisional.pairs.get(0).get("day")));int writes=f.store.writes;
            f.quality="substitute";ExampleHistory.State substitute=f.reopen().run(true,true,()->false);
            check(f.store.writes>writes&&"retry".equals(substitute.status)&&substitute.lastSuccessAt==null,"Quality-only correction lost or prematurely confirmed");
            check("substitute".equals(rows(obj(f.reopen().state().pairs.get(0).get("day")).get("intervals")).get(0).get("quality")),"L2 did not persist");
            check(total(obj(substitute.pairs.get(0).get("day")))==energy&&rows(obj(substitute.pairs.get(0).get("day")).get("intervals")).size()==96,"Correction doubled consumption");
            f.quality="measured";ExampleHistory.State measured=f.reopen().run(true,true,()->false);
            check("updated".equals(measured.status)&&measured.lastSuccessAt!=null&&"measured".equals(rows(obj(measured.pairs.get(0).get("day")).get("intervals")).get(0).get("quality")),"Final measured revision not applied");
        });
        test("portable encrypted example history retains L2 L3 and legacy qualities on a fresh paused destination",()->{
            for(String quality:Arrays.asList("substitute","provisional","unknown")){
                Fixture source=new Fixture();source.quality=quality;ExampleHistory.State saved=source.engine.storeOnce(A,true,()->false);
                byte[] original=source.store.ciphertext.clone();int writes=source.store.writes;
                ExampleHistory.BackupSnapshot snapshot=source.engine.backupSnapshot(()->false);
                check(Arrays.equals(original,source.store.ciphertext)&&source.store.writes==writes,"Read-only backup rewrote original history");
                Fixture target=new Fixture();HistoryBackupLease lease=new HistoryBackupLease(target.engine);
                try{Map<String,Object> plan=lease.planRestore(snapshot.history);lease.restore(snapshot.history,(String)plan.get("revision"),true);
                    ExampleHistory.State restored=target.reopen().state();check(!restored.enabled&&restored.pairs.equals(saved.pairs)&&restored.lastSuccessAt==null,"Quality backup changed values or transferred authority");
                    check(quality.equals(rows(obj(restored.pairs.get(0).get("day")).get("intervals")).get(0).get("quality")),"Canonical quality lost");
                }finally{lease.close();}
            }
        });
        test("native quality storage rejects raw method codes and invented kinds without modifying prior history",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);f.engine.run(true,true,()->false);
            byte[] original=f.store.ciphertext.clone();int writes=f.store.writes;
            for(String quality:Arrays.asList("L1","L2","L3","EST","invented")){
                Map<String,Object> incoming=pair(f.today().minusDays(1),0.25);rows(obj(incoming.get("day")).get("intervals")).get(0).put("quality",quality);
                error("invalid-request",()->f.engine.acceptPair(A,incoming));
                check(Arrays.equals(original,f.store.ciphertext)&&f.store.writes==writes,"Invalid quality overwrote history");
            }
        });
        test("one confirmed save persists seven fake day pairs paused without daily authority or attempt timestamps",()->{
            Fixture f=new Fixture();
            error("invalid-request",()->f.engine.storeOnce(A,false,()->false));
            error("invalid-request",()->f.engine.storeOnce("AT0000000000000000000000000000000",true,()->false));
            check(f.calls==0&&f.store.writes==0,"Invalid one-off touched storage");
            ExampleHistory.State saved=f.engine.storeOnce(A,true,()->false);
            check(!saved.enabled&&"paused".equals(saved.status)&&saved.pairs.size()==7&&f.calls==7&&f.store.writes==1,"One-off grant or partial write");
            check(saved.lastAttemptAt==null&&saved.lastSuccessAt==null&&saved.nextAttemptAt==null&&saved.failureCount==0,"One-off impersonated a daily job");
            check(saved.generation.matches("[0-9a-f]{32}")&&f.meters.stream().allMatch(A::equals),"Wrong meter or generation");
            check(f.reopen().run(true,false,()->false).toMap().equals(saved.toMap())&&f.calls==7,"Reopen enabled paused record");
            ExampleHistory.State repeated=f.engine.storeOnce(A,true,()->false);
            check(repeated.toMap().equals(saved.toMap())&&f.calls==14&&f.store.writes==1,"Repeat changed authority or rewrote identical data");
        });
        test("one-off preserves an enabled generation and exact offline retry metadata without invoking scheduling",()->{
            Fixture f=new Fixture();int[] schedules={0};
            f.engine.enable(A,true,state->schedules[0]++);
            ExampleHistory.State before=f.engine.run(false,false,()->false);
            ExampleHistory.State after=f.engine.storeOnce(A,true,()->false);
            check(after.enabled&&after.generation.equals(before.generation)&&schedules[0]==1,"One-off changed daily consent");
            Map<String,Object> expected=before.toMap(),actual=after.toMap();expected.remove("pairs");actual.remove("pairs");
            check(actual.equals(expected)&&after.pairs.size()==7,"One-off changed scheduler or retry metadata");
            check(f.reopen().state().enabled,"One-off stopped an existing approved job");
        });
        test("paused one-off retains thirty primary days and prunes references with the same thirty-day window",()->{
            Fixture f=new Fixture();ExampleHistory.State paused=f.engine.storeOnce(A,true,()->false);
            Map<String,Object> raw=paused.toMap();List<Map<String,Object>> seeded=new ArrayList<>();
            for(int offset=1;offset<=30;offset++)seeded.add(pair(f.today().minusDays(offset),0.25));raw.put("pairs",seeded);f.store.raw(raw);
            ExampleHistory.State after=f.engine.storeOnce(A,true,()->false);
            check(!after.enabled&&paused.generation.equals(after.generation)&&after.pairs.size()==30&&after.nextAttemptAt==null,"Paused consent changed");
            int absent=0;for(Map<String,Object> value:after.pairs){
                check(ChronoUnit.DAYS.between(LocalDate.parse((String)obj(value.get("day")).get("date")),f.today())<=30,"Expired primary retained");
                if(value.get("referenceDay")==null)absent++;else check(ChronoUnit.DAYS.between(LocalDate.parse((String)obj(value.get("referenceDay")).get("date")),f.today())<=30,"Expired reference retained");
            }check(absent==7,"Reference retention mismatch");
        });
        test("one-off refuses a different expired meter without even pruning its encrypted record",()->{
            Fixture f=new Fixture();f.engine.storeOnce(A,true,()->false);f.now+=31*DAY;
            byte[] before=f.store.ciphertext.clone();int writes=f.store.writes,calls=f.calls;
            error("different-meter",()->f.engine.storeOnce(B,true,()->false));
            check(Arrays.equals(before,f.store.ciphertext)&&writes==f.store.writes&&calls==f.calls,"Foreign record changed before refusal");
        });
        test("one-off cancellation before dispatch and during a blocked read or fetch cannot commit",()->{
            Fixture pre=new Fixture();error("request-cancelled",()->pre.engine.storeOnce(A,true,()->true));check(pre.store.reads==0&&pre.store.writes==0,"Pre-cancel dispatched");
            Fixture blocked=new Fixture();CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
            AtomicBoolean cancelled=new AtomicBoolean(),once=new AtomicBoolean();AtomicReference<Throwable> issue=new AtomicReference<>();
            blocked.store.beforeRead=()->{if(once.compareAndSet(false,true)){entered.countDown();try{await(release);}catch(Exception failed){throw new RuntimeException(failed);}}};
            Thread worker=new Thread(()->{try{blocked.engine.storeOnce(A,true,cancelled::get);}catch(Throwable failed){issue.set(failed);}});
            worker.start();await(entered);cancelled.set(true);release.countDown();worker.join(5000);
            check(!worker.isAlive()&&issue.get() instanceof ExampleHistory.HistoryException&&"request-cancelled".equals(((ExampleHistory.HistoryException)issue.get()).code())&&blocked.store.writes==0&&blocked.calls==0,"Blocked cancelled save committed");
            Fixture fetched=new Fixture();AtomicBoolean revoked=new AtomicBoolean();fetched.fetchHook=()->revoked.set(true);
            error("request-cancelled",()->fetched.engine.storeOnce(A,true,revoked::get));check(fetched.store.writes==0&&fetched.calls==1,"Cancelled fetch wrote");
        });
        test("one-off source or write failures do not publish partial history and ambiguous writes never report success",()->{
            Fixture source=new Fixture();source.failures=1;error("unavailable",()->source.engine.storeOnce(A,true,()->false));check(source.store.writes==0&&source.engine.state()==null,"Source failure persisted a partial record");
            Fixture write=new Fixture();write.store.failBeforeWrite=true;error("unavailable",()->write.engine.storeOnce(A,true,()->false));check(write.store.ciphertext==null,"Failed write published");
            write.store.failBeforeWrite=false;write.store.failAfterWrite=true;error("unavailable",()->write.engine.storeOnce(A,true,()->false));
            ExampleHistory.State durable=write.reopen().state();check(!durable.enabled&&durable.pairs.size()==7&&durable.lastSuccessAt==null,"Ambiguous commit became authorized or partial");
            write.store.failAfterWrite=false;AtomicBoolean cancelled=new AtomicBoolean();write.energy=0.5;write.store.afterWrite=()->cancelled.set(true);
            error("request-cancelled",()->write.engine.storeOnce(A,true,cancelled::get));check(write.reopen().state().pairs.size()==7,"After-dispatch cancellation rolled back safe atomic commit");
        });
        test("one-off detects clock changes and competing generations before commit and releases its physical slot",()->{
            for(String action:Arrays.asList("forward","backward","clear","pause","close")){
                Fixture f=new Fixture();f.engine.storeOnce(A,true,()->false);int writes=f.store.writes;AtomicBoolean once=new AtomicBoolean();
                f.fetchHook=()->{if(once.compareAndSet(false,true)){try{
                    error("read-in-progress",()->f.reopen().storeOnce(A,true,()->false));
                    if(action.equals("forward"))f.now+=DAY;else if(action.equals("backward"))f.now-=DAY;
                    else if(action.equals("clear"))f.engine.clear();else if(action.equals("pause"))f.engine.pause(A);else f.engine.close();
                }catch(Exception failed){throw new RuntimeException(failed);}}};
                error(action.equals("backward")?"clock-error":"request-cancelled",()->f.engine.storeOnce(A,true,()->false));
                check(f.store.writes==writes+(action.equals("pause")?1:0),"Stale fetch wrote after change");
                f.fetchHook=null;f.now=NOW;check(!f.reopen().storeOnce(A,true,()->false).enabled,"Slot was not released or consent granted");
            }
        });
        test("one-off history transfers through portable backup to a fresh paused target without copying authority",()->{
            Fixture source=new Fixture();ExampleHistory.State saved=source.engine.storeOnce(A,true,()->false);
            ExampleHistory.BackupSnapshot snapshot=source.engine.backupSnapshot(()->false);
            check(snapshot.history.size()==5&&!snapshot.history.containsKey("generation")&&!snapshot.history.containsKey("enabled"),"Backup exported scheduling authority");
            Fixture target=new Fixture();HistoryBackupLease lease=new HistoryBackupLease(target.engine);
            try{Map<String,Object> plan=lease.planRestore(snapshot.history);Map<String,Object> result=lease.restore(snapshot.history,(String)plan.get("revision"),true);
                ExampleHistory.State restored=target.reopen().state();
                check(((Number)result.get("imported")).intValue()==7&&!restored.enabled&&restored.pairs.equals(saved.pairs)&&!restored.generation.equals(saved.generation)&&restored.lastSuccessAt==null,"One-off portable restore mismatch");
            }finally{lease.close();}
        });
        test("absent reads and unconfirmed setup never create history or fetch",()->{
            Fixture f=new Fixture();check(f.engine.state()==null,"Not absent");check(f.engine.run(true,false,()->false)==null,"Absent ran");
            check(f.engine.acceptPair(A,pair(f.today().minusDays(1),0.3))==null,"Foreground silently opted in");error("invalid-request",()->f.engine.enable(A,false));
            error("invalid-request",()->f.engine.enable("AT0000000000000000000000000000000",true));check(f.calls==0&&f.store.writes==0,"Absent path wrote");
            f.engine.close();error("request-cancelled",()->f.engine.state());
        });
        test("scheduler refusal and reentrant clear cannot produce enabled state",()->{
            Fixture f=new Fixture();error("unavailable",()->f.engine.enable(A,true,state->{throw new Exception("PRIVATE-schedule");}));check(f.engine.state()==null&&f.store.writes==0,"Schedule failure committed");
            error("request-cancelled",()->f.engine.enable(A,true,state->f.engine.clear()));check(f.engine.state()==null,"Hook resurrected clear");
            final String[] scheduled={null};ExampleHistory.State enabled=f.engine.enable(A,true,state->scheduled[0]=state.generation);check(enabled.enabled&&enabled.generation.equals(scheduled[0]),"Wrong scheduled generation");
        });
        test("scope cancellation during blocking load prevents retention, scheduling and metadata mutations",()->{
            for(String operation:Arrays.asList("enable","pause","run")){
                Fixture f=new Fixture();f.engine.enable(A,true);f.engine.run(true,false,()->false);f.now+=31*DAY;
                int writes=f.store.writes,removes=f.store.removes;byte[] before=f.store.ciphertext.clone();CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
                AtomicBoolean cancelled=new AtomicBoolean(),once=new AtomicBoolean();AtomicReference<Throwable> issue=new AtomicReference<>();int[] hooks={0};
                f.store.beforeRead=()->{if(once.compareAndSet(false,true)){entered.countDown();try{await(release);}catch(Exception error){throw new RuntimeException(error);}}};
                Thread worker=new Thread(()->{try{if(operation.equals("enable"))f.engine.enable(A,true,state->hooks[0]++,cancelled::get);else if(operation.equals("pause"))f.engine.pause(A,cancelled::get);else f.engine.run(true,false,cancelled::get);}catch(Throwable error){issue.set(error);}});
                worker.start();await(entered);cancelled.set(true);release.countDown();worker.join(5000);
                check(!worker.isAlive()&&issue.get() instanceof ExampleHistory.HistoryException&&"request-cancelled".equals(((ExampleHistory.HistoryException)issue.get()).code()),"Cancelled load succeeded");
                check(writes==f.store.writes&&removes==f.store.removes&&hooks[0]==0&&Arrays.equals(before,f.store.ciphertext),"Cancelled load mutated durable history or scheduler");
            }
        });
        test("scope cancellation during scheduling prevents enabled commit and cancelled pause/clear preserve state",()->{
            Fixture f=new Fixture();CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicBoolean cancelled=new AtomicBoolean();AtomicReference<Throwable> issue=new AtomicReference<>();
            Thread worker=new Thread(()->{try{f.engine.enable(A,true,state->{entered.countDown();await(release);},cancelled::get);}catch(Throwable error){issue.set(error);}});
            worker.start();await(entered);cancelled.set(true);release.countDown();worker.join(5000);
            check(!worker.isAlive()&&issue.get() instanceof ExampleHistory.HistoryException&&f.store.writes==0&&f.store.ciphertext==null,"Cancelled scheduling committed enable");
            cancelled.set(false);f.engine.enable(A,true);byte[] before=f.store.ciphertext.clone();int writes=f.store.writes,removes=f.store.removes;
            error("request-cancelled",()->f.engine.pause(A,()->true));error("request-cancelled",()->f.engine.clear(()->true));
            check(Arrays.equals(before,f.store.ciphertext)&&writes==f.store.writes&&removes==f.store.removes,"Pre-dispatch cancellation mutated state");
        });
        test("already dispatched atomic IO may stay committed without an unsafe scope rollback",()->{
            Fixture f=new Fixture();AtomicBoolean cancelled=new AtomicBoolean();f.store.afterWrite=()->cancelled.set(true);
            f.engine.enable(A,true,state->{},cancelled::get);check(cancelled.get()&&f.store.read().enabled&&f.store.writes==1,"Dispatched enable was rolled back");
            f.store.afterWrite=null;f.engine.clear();check(f.engine.state()==null,"Explicit cleanup failed");
        });
        test("one daily run fetches seven newest dates and restart does not duplicate today's success",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);ExampleHistory.State done=f.engine.run(true,false,()->false);
            check(f.calls==7&&done.pairs.size()==7&&"updated".equals(done.status),"Daily run not bounded");
            check(f.dates.get(0).equals(f.today().minusDays(1))&&f.dates.get(6).equals(f.today().minusDays(7)),"Wrong date order");
            check(total(obj(done.pairs.get(0).get("day")))==24.0,"Wrong consumption");
            check(done.nextAttemptAt==Instant.parse("2026-12-05T23:00:00Z").toEpochMilli(),"Not Vienna midnight");
            f.reopen().run(true,false,()->false);f.engine.pause(A);f.engine.enable(A,true);f.engine.run(true,false,()->false);check(f.calls==7,"Restart or re-enable duplicated success");
            f.energy=0.5;ExampleHistory.State corrected=f.engine.run(true,true,()->false);check(f.calls==14&&corrected.pairs.size()==7&&total(obj(corrected.pairs.get(0).get("day")))==48.0,"Manual correction double counted");
        });
        test("offline and persistent retry wait survive restart without inventing readings",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);ExampleHistory.State offline=f.engine.run(false,false,()->false);check("offline".equals(offline.status)&&offline.pairs.isEmpty()&&f.calls==0,"Offline fabricated data");
            ExampleHistory reopened=f.reopen();reopened.run(true,false,()->false);check(f.calls==0,"Retry delay lost on restart");f.now+=ExampleHistory.MIN_RETRY_MS;
            f.failures=2;error("unavailable",()->reopened.run(true,false,()->false));ExampleHistory.State first=reopened.state();check(first.failureCount==1&&first.nextAttemptAt==f.now+ExampleHistory.MIN_RETRY_MS,"First retry wrong");
            f.now+=ExampleHistory.MIN_RETRY_MS;error("unavailable",()->f.reopen().run(true,false,()->false));ExampleHistory.State second=reopened.state();check(second.failureCount==2&&second.nextAttemptAt==f.now+2*ExampleHistory.MIN_RETRY_MS,"Backoff lost");
            f.now=second.nextAttemptAt;check("updated".equals(f.reopen().run(true,false,()->false).status),"Retry failed to recover");
            Fixture longPause=new Fixture();longPause.engine.enable(A,true);longPause.now+=90*DAY;longPause.engine.run(true,false,()->false);check(longPause.calls==7,"Long outage fetched unbounded history");
        });
        test("empty and stale partial responses preserve known quarters; corrections replace versions",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);f.supplied=40;ExampleHistory.State partial=f.engine.run(true,false,()->false);check("retry".equals(partial.status)&&rows(obj(partial.pairs.get(0).get("day")).get("intervals")).size()==40,"Partial gap lost");
            f.supplied=0;f.now+=ExampleHistory.MIN_RETRY_MS;ExampleHistory.State empty=f.engine.run(true,false,()->false);check(rows(obj(empty.pairs.get(0).get("day")).get("intervals")).size()==40&&total(obj(empty.pairs.get(0).get("day")))==10.0,"Empty response erased known quarters");
            f.supplied=20;f.now+=ExampleHistory.MIN_RETRY_MS;check(rows(obj(f.engine.run(true,false,()->false).pairs.get(0).get("day")).get("intervals")).size()==40,"Stale partial erased data");
            f.supplied=100;f.now+=ExampleHistory.MIN_RETRY_MS;ExampleHistory.State full=f.engine.run(true,false,()->false);check(full.pairs.size()==7&&total(obj(full.pairs.get(0).get("day")))==24.0,"Fill duplicated data");
            f.supplied=30;f.energy=0.5;ExampleHistory.State correction=f.engine.run(true,true,()->false);check(total(obj(correction.pairs.get(0).get("day")))==15.0,"Conflicting correction mixed versions");
            f.engine.pause(A);ExampleHistory.State reenabled=f.engine.enable(A,true);check(reenabled.nextAttemptAt==f.now,"Partial retry suppressed by an earlier complete run");
        });
        test("estimated values remain unknown and retry instead of becoming confirmed",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);f.unknown=true;ExampleHistory.State state=f.engine.run(true,false,()->false);
            check("retry".equals(state.status)&&state.lastSuccessAt==null&&"unknown".equals(rows(obj(state.pairs.get(0).get("day")).get("intervals")).get(0).get("quality")),"Estimated values confirmed");
        });
        test("thirty calendar days apply to both primary and reference measurements and paused cleanup persists",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);for(int i=0;i<41;i++){if(i>0)f.now+=DAY;f.engine.run(true,false,()->false);}
            ExampleHistory.State state=f.engine.state();check(state.pairs.size()==30,"Wrong retained primary count");int missingReferences=0;
            for(Map<String,Object> pair:state.pairs){long age=ChronoUnit.DAYS.between(LocalDate.parse((String)obj(pair.get("day")).get("date")),f.today());check(age>=1&&age<=30,"Primary outside retention");
                if(pair.get("referenceDay")==null)missingReferences++;else check(ChronoUnit.DAYS.between(LocalDate.parse((String)obj(pair.get("referenceDay")).get("date")),f.today())<=30,"Reference retained for 37 days");}
            check(missingReferences==7,"Old references not removed");f.engine.pause(A);f.now+=31*DAY;int writes=f.store.writes;check(f.reopen().state().pairs.isEmpty()&&f.store.writes>writes,"Paused retention did not persist");
        });
        test("DST quarters and next local midnight are correct without host timezone dependence",()->{
            for(Object[] scenario:new Object[][]{{"2026-03-30T12:00:00Z",92,"2026-03-30T22:00:00Z"},{"2026-10-26T12:00:00Z",100,"2026-10-26T23:00:00Z"}}){
                Fixture f=new Fixture();f.now=Instant.parse((String)scenario[0]).toEpochMilli();f.engine.enable(A,true);ExampleHistory.State state=f.engine.run(true,false,()->false);
                check(((Number)obj(state.pairs.get(0).get("day")).get("expectedIntervals")).intValue()==(Integer)scenario[1],"Wrong DST count");check(state.nextAttemptAt==Instant.parse((String)scenario[2]).toEpochMilli(),"Wrong DST midnight");}
        });
        test("one corrected calendar date propagates to every primary and reference role",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);for(int i=0;i<31;i++){if(i>0)f.now+=DAY;f.engine.run(true,false,()->false);}
            LocalDate primary=f.today().minusDays(3),reference=primary.minusDays(7);f.engine.acceptPair(A,pair(primary,0.5));ExampleHistory.State state=f.engine.state();
            Map<String,Map<String,Object>> canonical=new LinkedHashMap<>();int references=0,primaries=0;
            for(Map<String,Object> pair:state.pairs)for(String role:Arrays.asList("day","referenceDay")){
                if(pair.get(role)==null)continue;Map<String,Object> day=obj(pair.get(role));String date=(String)day.get("date");
                check(!canonical.containsKey(date)||canonical.get(date).equals(day),"Calendar date has conflicting versions");canonical.put(date,day);
                if(date.equals(reference.toString())){check(total(day)==48.0,"Correction did not propagate");if(role.equals("day"))primaries++;else references++;}
            }
            check(primaries==1&&references==1,"Correction was not represented in both roles");
            Map<String,Object> raw=state.toMap();for(Map<String,Object> pair:rows(raw.get("pairs")))if(pair.get("referenceDay")!=null&&reference.toString().equals(obj(pair.get("referenceDay")).get("date"))){rows(obj(pair.get("referenceDay")).get("intervals")).get(0).put("kwh",0.75);break;}
            error("invalid-request",()->ExampleHistory.State.fromMap(raw));f.store.raw(raw);byte[] corrupted=f.store.ciphertext.clone();error("invalid-request",()->f.engine.state());check(Arrays.equals(corrupted,f.store.ciphertext),"Conflicting saved versions were silently selected");
        });
        test("clock rollback, negative clock and stored future day never mutate existing history",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);f.engine.run(true,false,()->false);byte[] before=f.store.ciphertext.clone();int writes=f.store.writes;
            f.now-=DAY;error("clock-error",()->f.engine.state());error("clock-error",()->f.engine.run(true,true,()->false));check(Arrays.equals(before,f.store.ciphertext)&&writes==f.store.writes,"Rollback erased future-looking data");
            f.now=-1;error("clock-error",()->f.engine.state());check(Arrays.equals(before,f.store.ciphertext),"Negative clock wrote");
            Fixture upper=new Fixture();upper.now=4102444800000L;upper.engine.enable(A,true);int upperWrites=upper.store.writes;error("clock-error",()->upper.engine.run(true,false,()->false));check(upper.calls==0&&upper.store.writes==upperWrites,"Saturated retry created unbounded immediate work");
            Fixture future=new Fixture();ExampleHistory.State empty=future.engine.enable(A,true);Map<String,Object> map=empty.toMap();List<Map<String,Object>> pairs=new ArrayList<>();pairs.add(pair(future.today().plusDays(1),0.25));map.put("pairs",pairs);future.store.raw(map);byte[] futureBlob=future.store.ciphertext.clone();
            error("clock-error",()->future.engine.state());check(Arrays.equals(futureBlob,future.store.ciphertext),"Future state silently pruned");
        });
        test("strict schemas reject aliases, extras, duplicates, malformed days and nonfinite numbers",()->{
            Fixture f=new Fixture();ExampleHistory.State empty=f.engine.enable(A,true);
            for(String key:Arrays.asList("credentials","clientSecret","meter")){Map<String,Object> raw=empty.toMap();raw.put(key,"PRIVATE");error("invalid-request",()->ExampleHistory.State.fromMap(raw));}
            Map<String,Object> duplicate=empty.toMap();List<Map<String,Object>> pairs=new ArrayList<>();pairs.add(pair(f.today().minusDays(1),0.25));pairs.add(pair(f.today().minusDays(1),0.25));duplicate.put("pairs",pairs);error("invalid-request",()->ExampleHistory.State.fromMap(duplicate));
            for(Object bad:Arrays.asList(Double.NaN,Double.POSITIVE_INFINITY,-1L,4102444800001L)){Map<String,Object> raw=empty.toMap();raw.put("lastAttemptAt",bad);error("invalid-request",()->ExampleHistory.State.fromMap(raw));}
            Map<String,Object> secret=pair(f.today().minusDays(1),0.25);rows(obj(secret.get("day")).get("intervals")).get(0).put("apiKey","PRIVATE");error("invalid-request",()->f.engine.acceptPair(A,secret));
            Map<String,Object> wrongReference=pair(f.today().minusDays(1),0.25);wrongReference.put("referenceDay",day(f.today().minusDays(9),0.2));error("invalid-request",()->f.engine.acceptPair(A,wrongReference));
        });
        test("foreground opt-in and immutable clones never mix meter identities",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);Map<String,Object> incoming=pair(f.today().minusDays(1),0.25);ExampleHistory.State state=f.engine.acceptPair(A,incoming);
            rows(obj(incoming.get("day")).get("intervals")).get(0).put("kwh",999.0);check(total(obj(state.pairs.get(0).get("day")))==24.0,"Caller mutation escaped");
            Map<String,Object> detached=state.toMap();obj(rows(detached.get("pairs")).get(0).get("day")).put("demo",false);check(Boolean.TRUE.equals(obj(state.pairs.get(0).get("day")).get("demo")),"toMap aliased state");
            error("different-meter",()->f.engine.enable(B,true));error("different-meter",()->f.engine.pause(B));error("different-meter",()->f.engine.acceptPair(B,pair(f.today().minusDays(1),0.25)));
            f.engine.pause(A);int writes=f.store.writes;f.engine.acceptPair(A,pair(f.today().minusDays(1),0.5));check(writes==f.store.writes,"Paused foreground wrote");
            f.engine.clear();f.engine.enable(B,true);f.engine.run(true,false,()->false);check(f.engine.state().meterId.equals(B)&&f.meters.stream().allMatch(B::equals),"Different meter inherited history");
        });
        test("pause, clear, re-enable and close revoke in-flight fetch before commit",()->{
            for(String action:Arrays.asList("pause","clear","reenable","close","clock")){
                Fixture f=new Fixture();ExampleHistory.State initial=f.engine.enable(A,true);CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicReference<Throwable> error=new AtomicReference<>();
                f.fetchHook=()->{entered.countDown();try{await(release);}catch(Exception failed){throw new RuntimeException(failed);}};
                Thread worker=new Thread(()->{try{f.engine.runGeneration(initial.generation,true,()->false);}catch(Throwable failed){error.set(failed);}});worker.start();await(entered);
                if(action.equals("pause"))f.engine.pause(A);else if(action.equals("clear"))f.engine.clear();else if(action.equals("reenable")){f.engine.clear();f.engine.enable(B,true);}else if(action.equals("close"))f.engine.close();else f.now-=DAY;
                release.countDown();worker.join(5000);check(!worker.isAlive()&&error.get() instanceof ExampleHistory.HistoryException,"Late fetch succeeded");check(f.calls<=1||action.equals("clock"),"Revoked fetch kept calling");
                if(action.equals("clear"))check(f.store.read()==null,"Clear resurrected history");if(action.equals("reenable"))check(f.store.read().meterId.equals(B)&&f.store.read().pairs.isEmpty(),"Old meter committed after re-enable");
            }
        });
        test("cancellation and old scheduled generations cannot run or resurrect data",()->{
            Fixture f=new Fixture();ExampleHistory.State old=f.engine.enable(A,true);f.engine.pause(A);f.engine.enable(A,true);error("request-cancelled",()->f.engine.runGeneration(old.generation,true,()->false));check(f.calls==0,"Old generation fetched");
            error("request-cancelled",()->f.engine.run(true,true,()->true));check(f.calls==0,"Cancelled run fetched");
            AtomicBoolean cancelled=new AtomicBoolean();f.fetchHook=()->cancelled.set(true);error("request-cancelled",()->f.engine.run(true,true,cancelled::get));check(f.engine.state().pairs.isEmpty(),"Cancelled fetch wrote days");
        });
        test("corruption and ambiguous IO fail visibly, clear remains explicit and retryable",()->{
            Fixture f=new Fixture();f.engine.enable(A,true);f.engine.run(true,false,()->false);f.store.ciphertext[f.store.ciphertext.length-1]^=1;byte[] corrupted=f.store.ciphertext.clone();
            error("unavailable",()->f.engine.state());error("unavailable",()->f.engine.enable(A,true));check(Arrays.equals(corrupted,f.store.ciphertext),"Corruption overwritten");f.engine.clear();check(f.engine.state()==null,"Explicit corrupt clear failed");
            Fixture failed=new Fixture();failed.store.failBeforeWrite=true;error("unavailable",()->failed.engine.enable(A,true));check(failed.store.ciphertext==null,"Failed write acknowledged");
            failed.store.failBeforeWrite=false;failed.store.failAfterWrite=true;error("unavailable",()->failed.engine.enable(A,true));check(failed.reopen().state().enabled,"Ambiguous commit became unreadable");failed.store.failAfterWrite=false;
            failed.store.failRemove=true;error("unavailable",failed.engine::clear);check(failed.reopen().state()!=null,"Delete error claimed removal");failed.store.failRemove=false;failed.store.ghostRemove=true;error("unavailable",failed.engine::clear);failed.store.ghostRemove=false;failed.engine.clear();check(failed.engine.state()==null,"Delete retry failed");
        });
        System.out.println("PASS "+passed+" example-history tests; encrypted RAM codec only.");
    }
}
