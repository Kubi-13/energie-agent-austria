package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.nio.ByteBuffer;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Real domain rules with RAM-only AES-GCM fixtures; not Android Keystore/JSON. */
public final class ExampleScenarioHistoryTest {
    private static int passed;
    private interface Work { void run() throws Exception; }
    private static void check(boolean value,String label){if(!value)throw new AssertionError(label);}
    private static void test(String label,Work work)throws Exception{work.run();passed++;System.out.println("PASS "+label);}
    private static void error(String expected,Work work)throws Exception{try{work.run();throw new AssertionError("Expected failure");}catch(ExampleHistory.HistoryException e){check(expected.equals(e.code()),"Unexpected history failure: "+e.code());}}
    @SuppressWarnings("unchecked")private static Map<String,Object> obj(Object value){return(Map<String,Object>)value;}
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> list(Object value){return(List<Map<String,Object>>)value;}
    private static double total(Map<String,Object> day){double total=0;for(Map<String,Object> row:list(day.get("intervals")))total+=((Number)row.get("kwh")).doubleValue();return total;}
    private static final class EncryptedRamStore implements ExampleHistory.Store {
        byte[] ciphertext;final SecretKey key;int reads,writes,removes;
        EncryptedRamStore()throws Exception{KeyGenerator generator=KeyGenerator.getInstance("AES");generator.init(256);key=generator.generateKey();}
        @Override public ExampleHistory.State read()throws Exception{
            reads++;if(ciphertext==null)return null;
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOfRange(ciphertext,0,12)));
            byte[] plain=cipher.doFinal(ciphertext,12,ciphertext.length-12);
            try(ObjectInputStream stream=new ObjectInputStream(new ByteArrayInputStream(plain))){return ExampleHistory.State.fromMap(obj(stream.readObject()));}finally{Arrays.fill(plain,(byte)0);}
        }
        @Override public void write(ExampleHistory.State state)throws Exception{
            byte[] plain;
            try(ByteArrayOutputStream output=new ByteArrayOutputStream();ObjectOutputStream stream=new ObjectOutputStream(output)){stream.writeObject(state.toMap());stream.flush();plain=output.toByteArray();}
            try{Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key);byte[] body=cipher.doFinal(plain);ciphertext=ByteBuffer.allocate(12+body.length).put(cipher.getIV()).put(body).array();writes++;}finally{Arrays.fill(plain,(byte)0);}
        }
        @Override public void remove(){removes++;ciphertext=null;}
    }
    private static final class Fixture {
        final ExampleScenario scenario;final String meter;final EncryptedRamStore store;ExampleHistory engine;
        long now=Instant.parse("2026-12-06T12:00:00Z").toEpochMilli();int calls;String quality="measured";
        Fixture(ExampleScenario scenario)throws Exception{this.scenario=scenario;meter=scenario.meters().get(0);store=new EncryptedRamStore();engine=reopen();}
        Map<String,Object> pair(String point,LocalDate date){
            check(scenario.accepts(point),"Source received foreign meter");calls++;
            Map<String,Object> pair=CanonicalExampleDays.pair(scenario,point,date);
            for(String key:Arrays.asList("day","referenceDay"))for(Map<String,Object> row:list(obj(pair.get(key)).get("intervals")))row.put("quality",quality);
            return pair;
        }
        ExampleHistory reopen(){return new ExampleHistory(store,this::pair,()->now,scenario);}
        LocalDate today(){return Instant.ofEpochMilli(now).atZone(ZoneId.of("Europe/Vienna")).toLocalDate();}
    }
    private static final class SessionHistory implements NetzNoeExampleSession.ScopedHistory {
        final Fixture fixture;
        SessionHistory(Fixture fixture){this.fixture=fixture;}
        @Override public Map<String,Object> snapshot(String meter)throws Exception{
            fixture.engine.requireMeterScope(meter);ExampleHistory.State state=fixture.engine.state();Map<String,Object> result=new LinkedHashMap<>();
            result.put("state",state==null?"absent":"ready");result.put("enabled",state!=null&&state.enabled);result.put("retentionDays",30);
            result.put("lastAttemptAt",state==null?null:state.lastAttemptAt);result.put("lastSuccessAt",state==null?null:state.lastSuccessAt);
            result.put("status",state==null?"never":state.status);result.put("pairs",state==null?new ArrayList<>():state.toMap().get("pairs"));return result;
        }
        @Override public void enable(String meter)throws Exception{fixture.engine.enable(meter,true);}
        @Override public void storeOnce(String meter)throws Exception{fixture.engine.storeOnce(meter,true,()->false);}
        @Override public void pause(String meter)throws Exception{fixture.engine.pause(meter);}
        @Override public void clear()throws Exception{fixture.engine.clear();}
        @Override public void acceptPair(String meter,Map<String,Object> pair)throws Exception{fixture.engine.acceptPair(meter,pair);}
        @Override public void acceptPair(String meter,Map<String,Object> pair,WienerNetzeSession.HistoryCancellation scope)throws Exception{fixture.engine.acceptPair(meter,pair,scope::cancelled);}
        @Override public void enable(String meter,WienerNetzeSession.HistoryCancellation scope)throws Exception{fixture.engine.enable(meter,true,state->{},scope::cancelled);}
        @Override public void storeOnce(String meter,WienerNetzeSession.HistoryCancellation scope)throws Exception{fixture.engine.storeOnce(meter,true,scope::cancelled);}
        @Override public void pause(String meter,WienerNetzeSession.HistoryCancellation scope)throws Exception{fixture.engine.pause(meter,scope::cancelled);}
        @Override public void clear(WienerNetzeSession.HistoryCancellation scope)throws Exception{fixture.engine.clear(scope::cancelled);}
    }
    public static void main(String[] args)throws Exception{
        test("fixed synthetic scopes preserve Wiener names and separate NÖ aliases, files and jobs",()->{
            check(ExampleScenario.WIEN.jobId()==0x45414831,"Legacy job changed");
            check("example-consumption-history-v1.enc".equals(ExampleScenario.WIEN.fileName())&&"energie-example-history-v1".equals(ExampleScenario.WIEN.keyAlias()),"Legacy namespace changed");
            check(!ExampleScenario.WIEN.fileName().equals(ExampleScenario.NETZ_NOE.fileName())&&!ExampleScenario.WIEN.keyAlias().equals(ExampleScenario.NETZ_NOE.keyAlias())&&ExampleScenario.WIEN.jobId()!=ExampleScenario.NETZ_NOE.jobId(),"Namespaces collide");
            for(ExampleScenario scope:ExampleScenario.values())for(String meter:scope.meters())check(ExampleScenario.forId(scope.id())==scope&&ExampleScenario.forMeter(meter)==scope&&ExampleScenario.forJobId(scope.jobId())==scope,"Whitelist mismatch");
            for(String invalid:Arrays.asList("unknown","https://invalid.test",null))try{ExampleScenario.forId(invalid);throw new AssertionError();}catch(IllegalArgumentException expected){}
            try{ExampleScenario.NETZ_NOE.meters().add(ExampleHistory.FIRST_METER);throw new AssertionError();}catch(UnsupportedOperationException expected){}
        });
        test("NÖ canonical generator handles 92 96 and 100 quarters without a Wiener wire envelope",()->{
            String meter=ExampleScenario.NETZ_NOE.meters().get(0);
            for(String date:Arrays.asList("2026-03-29","2026-12-05","2026-10-25")){
                Map<String,Object> day=CanonicalExampleDays.day(ExampleScenario.NETZ_NOE,meter,LocalDate.parse(date));
                int expected=date.equals("2026-03-29")?92:date.equals("2026-10-25")?100:96;
                check(Boolean.TRUE.equals(day.get("demo"))&&list(day.get("intervals")).size()==expected,"Incorrect canonical day");
                check(!day.containsKey("zaehlpunkt")&&!day.containsKey("zaehlwerke")&&total(day)==expected*.1875,"Unexpected provider data or amounts");
            }
            try{CanonicalExampleDays.pair(ExampleScenario.NETZ_NOE,ExampleHistory.FIRST_METER,LocalDate.parse("2026-12-05"));throw new AssertionError();}catch(IllegalArgumentException expected){}
        });
        test("foreign meter operations fail before touching a scoped history store",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);int reads=f.store.reads;
            error("invalid-request",()->f.engine.enable(ExampleHistory.FIRST_METER,true));
            error("invalid-request",()->f.engine.pause(ExampleHistory.FIRST_METER));
            error("invalid-request",()->f.engine.storeOnce(ExampleHistory.FIRST_METER,true,()->false));
            error("invalid-request",()->f.engine.acceptPair(ExampleHistory.FIRST_METER,CanonicalExampleDays.pair(ExampleScenario.WIEN,ExampleHistory.FIRST_METER,f.today().minusDays(1))));
            check(f.store.reads==reads&&f.store.writes==0&&f.calls==0,"Foreign scope touched data");
        });
        test("a foreign stored record is rejected before retention pruning or deletion",()->{
            Fixture wien=new Fixture(ExampleScenario.WIEN);wien.engine.storeOnce(wien.meter,true,()->false);
            byte[] before=wien.store.ciphertext.clone();int writes=wien.store.writes,removes=wien.store.removes;
            ExampleHistory wrong=new ExampleHistory(wien.store,(point,date)->CanonicalExampleDays.pair(ExampleScenario.NETZ_NOE,point,date),()->wien.now+40L*86400000L,ExampleScenario.NETZ_NOE);
            error("invalid-request",wrong::state);error("invalid-request",wrong::clear);
            check(Arrays.equals(before,wien.store.ciphertext)&&writes==wien.store.writes&&removes==wien.store.removes,"Foreign data pruned or removed");
        });
        test("fourteen accelerated NÖ calendar days use the actual encrypted history engine and catch up offline dates",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);LocalDate start=LocalDate.parse("2026-10-19");
            f.now=start.plusDays(1).atTime(12,0).atZone(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();f.engine.enable(f.meter,true);
            for(int i=0;i<14;i++){
                LocalDate measured=start.plusDays(i);f.now=measured.plusDays(1).atTime(12,0).atZone(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();
                int calls=f.calls;ExampleHistory.State state=f.reopen().run(i!=1&&i!=2,false,()->false);
                if(i==1||i==2)check(f.calls==calls&&"offline".equals(state.status),"Offline performed a read");
                else check("updated".equals(state.status),"Online day not updated");
            }
            ExampleHistory.State saved=f.reopen().state();check(saved.pairs.size()==20,"Initial six catch-up dates or main fourteen dates lost");
            for(int i=0;i<14;i++){String date=start.plusDays(i).toString();check(saved.pairs.stream().anyMatch(pair->date.equals(obj(pair.get("day")).get("date"))),"Calendar day absent");}
            check(saved.pairs.stream().anyMatch(pair->"2026-10-25".equals(obj(pair.get("day")).get("date"))&&((Number)obj(pair.get("day")).get("expectedIntervals")).intValue()==100),"DST date missing");
            int calls=f.calls,writes=f.store.writes;byte[] before=f.store.ciphertext.clone();f.reopen().run(true,false,()->false);
            check(calls==f.calls&&writes==f.store.writes&&Arrays.equals(before,f.store.ciphertext),"Duplicate run changed history");
        });
        test("NÖ L3 to L2 to measured corrections preserve energy while updating the encrypted native history",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);f.quality="provisional";f.engine.enable(f.meter,true);
            ExampleHistory.State first=f.engine.run(true,true,()->false);double energy=total(obj(first.pairs.get(0).get("day")));
            check("retry".equals(first.status)&&first.lastSuccessAt==null,"Provisional day became final");
            f.quality="substitute";ExampleHistory.State second=f.reopen().run(true,true,()->false);
            check(total(obj(second.pairs.get(0).get("day")))==energy&&"substitute".equals(list(obj(second.pairs.get(0).get("day")).get("intervals")).get(0).get("quality")),"Quality-only correction lost");
            f.quality="measured";ExampleHistory.State third=f.reopen().run(true,true,()->false);
            check("updated".equals(third.status)&&third.lastSuccessAt!=null&&total(obj(third.pairs.get(0).get("day")))==energy,"Correction doubled energy or remained provisional");
        });
        test("NÖ native portable restore is paused and rejects a Wiener payload before target I/O",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);ExampleHistory.State saved=f.engine.storeOnce(f.meter,true,()->false);
            Map<String,Object> dto=f.engine.backupSnapshot(()->false).history;check(new ArrayList<>(dto.keySet()).equals(Arrays.asList("version","mode","retentionDays","meterId","pairs")),"Portable DTO changed");
            Fixture target=new Fixture(ExampleScenario.NETZ_NOE);HistoryBackupLease lease=new HistoryBackupLease(target.engine);
            Map<String,Object> plan=lease.planRestore(dto);lease.restore(dto,(String)plan.get("revision"),true);lease.close();
            ExampleHistory.State restored=target.reopen().state();check(!restored.enabled&&restored.pairs.equals(saved.pairs)&&restored.nextAttemptAt==null,"Restore transferred daily authority or changed values");
            Fixture wien=new Fixture(ExampleScenario.WIEN);wien.engine.storeOnce(wien.meter,true,()->false);
            Map<String,Object> foreign=wien.engine.backupSnapshot(()->false).history;Fixture empty=new Fixture(ExampleScenario.NETZ_NOE);HistoryBackupLease wrong=new HistoryBackupLease(empty.engine);int reads=empty.store.reads;
            try{wrong.planRestore(foreign);throw new AssertionError("Foreign preview accepted");}catch(HistoryBackupLease.BackupException expected){check("invalid-request".equals(expected.code()),"Wrong failure");}finally{wrong.close();}
            check(empty.store.reads==reads&&empty.store.writes==0,"Foreign restore touched target");
        });
        test("NÖ writes and deletion do not invalidate or change an independent Wiener restore target",()->{
            Fixture source=new Fixture(ExampleScenario.WIEN);source.engine.storeOnce(source.meter,true,()->false);Map<String,Object> dto=source.engine.backupSnapshot(()->false).history;
            Fixture target=new Fixture(ExampleScenario.WIEN);HistoryBackupLease lease=new HistoryBackupLease(target.engine);Map<String,Object> plan=lease.planRestore(dto);
            Fixture noe=new Fixture(ExampleScenario.NETZ_NOE);noe.engine.storeOnce(noe.meter,true,()->false);noe.engine.clear();
            lease.restore(dto,(String)plan.get("revision"),true);lease.close();check(target.reopen().state()!=null&&source.reopen().state()!=null,"Cross-scope revision invalidated target");
        });
        test("NÖ retention expires all measurement roles after thirty Vienna dates without releasing meter identity",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);f.engine.storeOnce(f.meter,true,()->false);f.now+=31L*86400000L;
            ExampleHistory.State state=f.reopen().state();check(state.pairs.isEmpty()&&f.meter.equals(state.meterId)&&!state.enabled,"Retention released identity or kept expired rows");
        });
        test("NÖ canonical session requires selection and uses the scoped native history for one-time save",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);NetzNoeExampleSession session=new NetzNoeExampleSession(()->f.now,f::pair,new SessionHistory(f));
            Map<String,Object> begin=session.beginExample();String id=(String)begin.get("session");check(Boolean.TRUE.equals(begin.get("ok"))&&list(begin.get("meters")).size()==1,"Wrong begin");
            check("confirmation-required".equals(session.readYesterdayExample(id).get("code")),"Read before confirmation");
            check("invalid-request".equals(session.confirmExample(id,ExampleHistory.FIRST_METER,true).get("code")),"Foreign meter selected");
            check(Boolean.TRUE.equals(session.confirmExample(id,f.meter,true).get("ok")),"Confirmation failed");
            Map<String,Object> read=session.readYesterdayExample(id);check(Boolean.TRUE.equals(read.get("ok"))&&Boolean.TRUE.equals(obj(read.get("day")).get("demo")),"Canonical read failed");
            check(f.store.writes==0,"A RAM read persisted without consent");
            check(Boolean.TRUE.equals(session.storeHistoryOnceExample(id,true).get("ok")),"Store once failed");
            check(f.reopen().state().pairs.size()==7&&!f.reopen().state().enabled,"One-time save enabled a job");
            check(Boolean.TRUE.equals(session.disconnectExample(id).get("ok"))&&"session-required".equals(session.readYesterdayExample(id).get("code")),"Disconnected session remained usable");session.close();
        });
        test("closing an NÖ owner discards its blocked late response and keeps the physical read gate occupied",()->{
            Fixture f=new Fixture(ExampleScenario.NETZ_NOE);CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicReference<Map<String,Object>> result=new AtomicReference<>();
            NetzNoeExampleSession old=new NetzNoeExampleSession(()->f.now,(meter,date)->{entered.countDown();check(release.await(5,TimeUnit.SECONDS),"Fixture timed out");return f.pair(meter,date);},new SessionHistory(f));
            String id=(String)old.beginExample().get("session");old.confirmExample(id,f.meter,true);
            Thread worker=new Thread(()->result.set(old.readYesterdayExample(id)));worker.start();check(entered.await(5,TimeUnit.SECONDS),"Read did not begin");old.close();
            NetzNoeExampleSession next=new NetzNoeExampleSession(()->f.now,f::pair,new SessionHistory(f));check("read-in-progress".equals(next.beginExample().get("code")),"Overlapping physical read accepted");
            release.countDown();worker.join(5000);check(!worker.isAlive()&&"request-cancelled".equals(result.get().get("code"))&&f.store.writes==0,"Late response published or saved");
            check(Boolean.TRUE.equals(next.beginExample().get("ok")),"Next owner stayed blocked");next.close();
        });
        System.out.println("ExampleScenarioHistory: "+passed+" checks passed; synthetic JVM AES-GCM stores only, no Android/Keystore/provider.");
    }
}
