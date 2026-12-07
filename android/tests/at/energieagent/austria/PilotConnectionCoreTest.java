package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;

/** Tests the SAME core used by the thin Android adapter. Runtime, normalizer,
 * history and lifecycle are actual production classes; only OS/network/store
 * ports are fake. No Android context, key, file, DNS or socket is accessed. */
public final class PilotConnectionCoreTest {
    private static final String METER="AT0010001010012345678901234567890";
    private static final char[] ID="invented-id".toCharArray(),SECRET="invented-secret".toCharArray(),KEY="invented-api-key".toCharArray();
    private static final long NOW=Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
    private static final AtomicInteger PROFILES=new AtomicInteger();
    private static int passed;
    interface Action{void run()throws Exception;}
    private static void test(String name,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    private static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void failure(String code,Action action)throws Exception{try{action.run();throw new AssertionError("Expected "+code);}catch(Exception error){check(code.equals(error.getMessage()),"Wrong error "+error.getMessage());}}
    private static void await(CountDownLatch latch)throws Exception{check(latch.await(5,TimeUnit.SECONDS),"Fixture timed out");}
    private static void waitThread(Thread thread)throws Exception{thread.join(5000);check(!thread.isAlive(),"Worker remained live");}
    private static void state(Thread thread,Thread.State expected)throws Exception{long until=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);while(thread.getState()!=expected&&thread.isAlive()&&System.nanoTime()<until)Thread.sleep(1);check(thread.getState()==expected,"Worker did not reach "+expected+": "+thread.getState());}
    private static final class StateStore implements PilotHistory.Store{
        volatile PilotHistory.State value;volatile CountDownLatch writing,release;boolean failRemove;final AtomicInteger writes=new AtomicInteger(),removes=new AtomicInteger();final AtomicBoolean closeAck=new AtomicBoolean(),lateWrite=new AtomicBoolean();
        public PilotHistory.State read(){return value;}
        public void write(PilotHistory.State next)throws Exception{CountDownLatch begin=writing,proceed=release;if(begin!=null){begin.countDown();await(proceed);}if(closeAck.get())lateWrite.set(true);value=next;writes.incrementAndGet();}
        public void remove()throws Exception{removes.incrementAndGet();if(failRemove)throw new Exception("synthetic-corrupt-filesystem");value=null;}
    }
    private static final class LoginStore implements PilotConnectionCore.LoginStore{
        volatile String value;volatile CountDownLatch saving,release;final AtomicInteger saves=new AtomicInteger(),reads=new AtomicInteger(),clears=new AtomicInteger();final AtomicBoolean closeAck=new AtomicBoolean(),lateSave=new AtomicBoolean();
        public PilotLoginRecord read(long now)throws Exception{reads.incrementAndGet();String text=value;return text==null?null:PilotLoginRecord.decode(text,now);}
        public void save(PilotLoginRecord record,long now)throws Exception{CountDownLatch begin=saving,proceed=release;if(begin!=null){begin.countDown();await(proceed);}if(closeAck.get())lateSave.set(true);value=record.encode(now);saves.incrementAndGet();}
        public void clear(){value=null;clears.incrementAndGet();}
    }
    private static final class Scheduler implements PilotHistoryController.Scheduler{
        volatile String generation;volatile CountDownLatch cancelling,release;final AtomicInteger cancellations=new AtomicInteger();boolean failCancel;
        public void schedule(String value){generation=value;}
        public void cancel()throws Exception{cancellations.incrementAndGet();CountDownLatch begin=cancelling,proceed=release;if(begin!=null){begin.countDown();await(proceed);}generation=null;if(failCancel)throw new Exception("synthetic-cancel-failure");}
    }
    private static final class MemoryFactory implements WienerNetzeHttpsTransport.ConnectionFactory,AutoCloseable{
        final AtomicInteger requests=new AtomicInteger(),opens=new AtomicInteger(),closes=new AtomicInteger();volatile boolean closed;volatile CountDownLatch reading,release,closing,closeRelease;
        public HttpsURLConnection open(URL target)throws java.io.IOException{
            if(closed)throw new java.io.IOException("synthetic-closed");opens.incrementAndGet();String response;
            if(target.getPath().endsWith("/token"))response="{\"access_token\":\"invented-token\",\"token_type\":\"Bearer\",\"expires_in\":3600}";
            else if(target.getPath().endsWith("/zaehlpunkte"))response="[{\"zaehlpunktnummer\":\""+METER+"\"}]";
            else{
                String from=target.getQuery().split("datumVon=")[1].substring(0,10);LocalDate date=LocalDate.parse(from).plusDays(1);String start=date+"T00:00:00+01:00",end=date+"T00:15:00+01:00";
                response="{\"zaehlpunkt\":\""+METER+"\",\"zaehlwerke\":[{\"obisCode\":\"1-0:1.9.0\",\"einheit\":\"KWH\",\"messwerte\":[{\"zeitVon\":\""+start+"\",\"zeitBis\":\""+end+"\",\"messwert\":0.125,\"qualitaet\":\"VAL\"}]}]}";
            }
            final byte[] body=response.getBytes(StandardCharsets.UTF_8);final boolean values=target.getPath().endsWith("/messwerte");
            return new HttpsURLConnection(target){
                public void connect(){}public boolean usingProxy(){return false;}public void disconnect(){CountDownLatch gate=release;if(gate!=null)gate.countDown();}
                public int getResponseCode(){requests.incrementAndGet();return 200;}
                public Map<String,List<String>> getHeaderFields(){return Collections.singletonMap("Content-Type",Collections.singletonList("application/json"));}
                public OutputStream getOutputStream(){return new ByteArrayOutputStream();}
                public InputStream getInputStream(){return new ByteArrayInputStream(body){@Override public synchronized int read(byte[] b,int off,int len){if(values&&reading!=null){reading.countDown();try{await(release);}catch(Exception error){throw new AssertionError(error);}}return super.read(b,off,len);}};}
                public String getCipherSuite(){return "FAKE-NO-TLS";}public Certificate[] getLocalCertificates(){return null;}public Certificate[] getServerCertificates(){return new Certificate[0];}
            };
        }
        public void close(){closed=true;closes.incrementAndGet();CountDownLatch gate=release;if(gate!=null)gate.countDown();if(closing!=null){closing.countDown();try{await(closeRelease);}catch(Exception error){throw new AssertionError(error);}}}
    }
    private static final class Environment implements PilotConnectionCore.Environment{
        final String profile=String.format(java.util.Locale.ROOT,"%032x",PROFILES.incrementAndGet());final AtomicLong now=new AtomicLong(NOW);final AtomicInteger constructions=new AtomicInteger();
        final StateStore history=new StateStore();final LoginStore login=new LoginStore();final Scheduler scheduler=new Scheduler();volatile MemoryFactory latest;volatile CountDownLatch constructing,release;volatile boolean allowed=true;volatile PilotHistory latestHistory;
        public void require()throws Exception{if(!allowed)throw new Exception("account-link-required");}
        public long nowMillis(){return now.get();}
        public void purgeNative()throws Exception{
            Exception failure=null;try{scheduler.cancel();}catch(Exception error){failure=error;}
            try(PilotHistory deletion=new PilotHistory(profile,history,(meter,date)->{throw new Exception("no-network-deletion");},now::get,30)){deletion.clear();}catch(Exception error){failure=error;}
            try{login.clear();}catch(Exception error){failure=error;}
            if(failure!=null)throw new Exception("deletion-incomplete");
        }
        public PilotConnectionCore.Resources open()throws Exception{
            constructions.incrementAndGet();MemoryFactory connections=new MemoryFactory();latest=connections;
            WienerNetzePilotRuntime runtime=new WienerNetzePilotRuntime(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,connections,new WienerNetzePilotRuntime.Clock(){public long nowMillis(){return now.get();}public long nanoTime(){return System.nanoTime();}});
            PilotHistory engine=new PilotHistory(profile,history,runtime,now::get,30);latestHistory=engine;PilotConnectionCore.Resources result=new PilotConnectionCore.Resources(runtime,engine,login,scheduler,connections);
            if(constructing!=null){constructing.countDown();await(release);}return result;
        }
    }
    private static WienerNetzePilotRuntime.MeterChoice begin(PilotConnectionCore core)throws Exception{return core.begin(ID,SECRET,KEY).get(0);}
    private static void confirm(PilotConnectionCore core,boolean remember)throws Exception{core.confirm(begin(core),true,remember,ID,SECRET,KEY);}
    private static Thread run(Action action,AtomicReference<Throwable> error){Thread t=new Thread(()->{try{action.run();}catch(Throwable e){error.set(e);}});t.start();return t;}
    public static void main(String[] args)throws Exception{
        test("production policy remains closed and denied environment performs no construction",()->{
            check(!PilotConnectionPolicy.accountProfileConfirmed(),"Production account gate opened");Environment env=new Environment();env.allowed=false;try(PilotConnectionCore core=new PilotConnectionCore(env)){failure("account-link-required",()->begin(core));check(env.constructions.get()==0,"Denied work opened resources");}
        });
        test("actual core connects, confirms, reads, stores and analyzes invented REAL day",()->{
            Environment env=new Environment();try(PilotConnectionCore core=new PilotConnectionCore(env)){confirm(core,true);Map<String,Object> day=core.readYesterday();check(Boolean.FALSE.equals(day.get("demo")),"Wrong model mode");check(PilotLocalAnalysis.analyze(day).amountLabel.equals("Erfasste Teilmenge"),"Partial amount lost");check(((List<?>)core.historySnapshot().get("days")).size()==1,"History not committed");core.enableDaily(true);check(env.scheduler.generation!=null,"Consent not scheduled");core.pauseDaily();check(env.scheduler.generation==null,"Pause not cancelled");}
        });
        test("close wins unpublished construction and late resources are closed without HTTP",()->{
            Environment env=new Environment();env.constructing=new CountDownLatch(1);env.release=new CountDownLatch(1);PilotConnectionCore core=new PilotConnectionCore(env);AtomicReference<Throwable> error=new AtomicReference<>();Thread worker=run(()->begin(core),error);await(env.constructing);core.close();env.release.countDown();waitThread(worker);check(error.get()!=null&&"request-cancelled".equals(error.get().getMessage()),"Late construction accepted");check(env.latest.requests.get()==0&&env.latest.closes.get()==1,"Late resources leaked or requested");
        });
        test("close acknowledged before queued begin and read means zero subsequent HTTP",()->{
            Environment env=new Environment();PilotConnectionCore core=new PilotConnectionCore(env);confirm(core,true);int before=env.latest.requests.get();core.close();failure("request-cancelled",()->begin(core));failure("request-cancelled",core::readYesterday);failure("request-cancelled",core::reopen);check(env.latest.requests.get()==before&&env.constructions.get()==1,"Closed core restarted traffic");
        });
        test("close waits for already-started confirmed login commit, then forbids new commits",()->{
            Environment env=new Environment();PilotConnectionCore core=new PilotConnectionCore(env);WienerNetzePilotRuntime.MeterChoice choice=begin(core);env.login.saving=new CountDownLatch(1);env.login.release=new CountDownLatch(1);AtomicReference<Throwable> saveError=new AtomicReference<>(),closeError=new AtomicReference<>();
            Thread saver=run(()->core.confirm(choice,true,true,ID,SECRET,KEY),saveError);await(env.login.saving);CountDownLatch closing=new CountDownLatch(1),ack=new CountDownLatch(1);Thread closer=run(()->{closing.countDown();core.close();env.login.closeAck.set(true);ack.countDown();},closeError);await(closing);state(closer,Thread.State.BLOCKED);check(ack.getCount()==1,"Close acknowledged in-flight commit");env.login.release.countDown();waitThread(saver);waitThread(closer);check(saveError.get()==null&&closeError.get()==null&&!env.login.lateSave.get(),"Commit/close ordering failed");int saves=env.login.saves.get();failure("request-cancelled",()->core.confirm(choice,true,true,ID,SECRET,KEY));check(env.login.saves.get()==saves,"New commit after close");
        });
        test("snapshot retention-prune is inside the same commit versus close boundary",()->{
            Environment env=new Environment();PilotConnectionCore core=new PilotConnectionCore(env);confirm(core,false);core.readYesterday();env.now.addAndGet(31L*86400000L);env.history.writing=new CountDownLatch(1);env.history.release=new CountDownLatch(1);AtomicReference<Throwable> error=new AtomicReference<>();Thread snapshot=run(core::historySnapshot,error);await(env.history.writing);CountDownLatch ack=new CountDownLatch(1);Thread closer=run(()->{core.close();env.history.closeAck.set(true);ack.countDown();},new AtomicReference<>());state(closer,Thread.State.BLOCKED);check(ack.getCount()==1,"Prune write escaped close barrier");env.history.release.countDown();waitThread(snapshot);waitThread(closer);check(error.get()==null&&!env.history.lateWrite.get(),"Snapshot/close failed");int writes=env.history.writes.get();failure("request-cancelled",core::historySnapshot);check(env.history.writes.get()==writes,"Late prune after close");
        });
        test("concurrent close callers acknowledge only after physical resource cleanup",()->{
            Environment env=new Environment();PilotConnectionCore core=new PilotConnectionCore(env);confirm(core,false);env.latest.closing=new CountDownLatch(1);env.latest.closeRelease=new CountDownLatch(1);AtomicReference<Throwable> firstError=new AtomicReference<>(),secondError=new AtomicReference<>();Thread first=run(core::close,firstError);await(env.latest.closing);CountDownLatch secondAck=new CountDownLatch(1);Thread second=run(()->{core.close();secondAck.countDown();},secondError);state(second,Thread.State.WAITING);check(secondAck.getCount()==1,"Second close returned before cleanup");int requests=env.latest.requests.get();failure("request-cancelled",core::readYesterday);check(env.latest.requests.get()==requests,"Closing core admitted HTTP");env.latest.closeRelease.countDown();waitThread(first);waitThread(second);check(firstError.get()==null&&secondError.get()==null&&env.latest.closes.get()==1,"Concurrent cleanup duplicated or failed");
        });
        test("closed stale delete cannot erase a newly restored controller record",()->{
            Environment env=new Environment();PilotConnectionCore old=new PilotConnectionCore(env);confirm(old,true);old.close();String saved=env.login.value;try(PilotConnectionCore fresh=new PilotConnectionCore(env)){check(fresh.reopen(),"New controller could not reopen");failure("request-cancelled",old::disconnect);check(saved.equals(env.login.value)&&env.login.clears.get()==0&&fresh.authorizationCurrent(),"Stale delete erased new access");}
        });
        test("cancelled authorization cannot reopen or read saved credentials automatically",()->{
            Environment env=new Environment();try(PilotConnectionCore core=new PilotConnectionCore(env)){confirm(core,true);int calls=env.latest.requests.get(),reads=env.login.reads.get();core.cancel();check(!core.authorizationCurrent(),"Cancelled grant stays active");failure("request-cancelled",core::readYesterday);failure("request-cancelled",core::reopen);check(env.latest.requests.get()==calls&&env.login.reads.get()==reads,"Cancellation woke credential/network work");confirm(core,true);check(core.authorizationCurrent(),"Explicit new setup could not resume");}
        });
        test("late in-flight value response after close cannot commit history",()->{
            Environment env=new Environment();PilotConnectionCore core=new PilotConnectionCore(env);confirm(core,false);env.latest.reading=new CountDownLatch(1);env.latest.release=new CountDownLatch(1);AtomicReference<Throwable> error=new AtomicReference<>();Thread reader=run(core::readYesterday,error);await(env.latest.reading);int writes=env.history.writes.get();core.close();waitThread(reader);check(error.get()!=null&&env.history.writes.get()==writes,"Late network data committed after close");
        });
        test("deletion attempts scheduler, history and login cleanup despite an earlier failure",()->{
            Environment env=new Environment();try(PilotConnectionCore core=new PilotConnectionCore(env)){confirm(core,true);env.scheduler.failCancel=true;failure("deletion-incomplete",core::disconnect);check(env.scheduler.cancellations.get()==1&&env.history.value==null&&env.login.value==null,"Partial failure skipped later cleanup");check(!core.authorizationCurrent(),"Deleted grant retained");}
        });
        test("unopened deletion purges old records even when provider policy refuses all access",()->{
            Environment env=new Environment();try(PilotConnectionCore previous=new PilotConnectionCore(env)){confirm(previous,true);previous.enableDaily(true);}int constructed=env.constructions.get(),requests=env.latest.requests.get();env.allowed=false;
            try(PilotConnectionCore fresh=new PilotConnectionCore(env)){fresh.disconnect();check(env.login.value==null&&env.history.value==null&&env.scheduler.generation==null,"Unopened purge skipped stored data");check(env.constructions.get()==constructed&&env.latest.requests.get()==requests,"Deletion constructed network resources");}
        });
        test("unopened corrupt-store deletion attempts every path and reports incomplete cleanup",()->{
            Environment env=new Environment();env.history.failRemove=true;env.login.value="invented-corrupt-record";env.scheduler.generation="a";env.allowed=false;
            try(PilotConnectionCore core=new PilotConnectionCore(env)){failure("deletion-incomplete",core::disconnect);check(env.scheduler.cancellations.get()==1&&env.history.removes.get()==1&&env.login.clears.get()==1,"Corruption skipped another cleanup path");check(env.login.value==null&&env.constructions.get()==0,"Purge leaked into network construction");}
        });
        test("global consent transaction orders deletion against another live controller enable",()->{
            Environment env=new Environment();try(PilotConnectionCore deleting=new PilotConnectionCore(env);PilotConnectionCore enabling=new PilotConnectionCore(env)){
                confirm(deleting,true);check(enabling.reopen(),"Second controller reopen");env.scheduler.cancelling=new CountDownLatch(1);env.scheduler.release=new CountDownLatch(1);AtomicReference<Throwable> deleteError=new AtomicReference<>(),enableError=new AtomicReference<>();
                Thread first=run(deleting::disconnect,deleteError);await(env.scheduler.cancelling);Thread second=run(()->enabling.enableDaily(true),enableError);state(second,Thread.State.BLOCKED);env.scheduler.release.countDown();waitThread(first);waitThread(second);
                check(deleteError.get()==null&&enableError.get()!=null&&"saved-access-required".equals(enableError.get().getMessage()),"Deleted account was re-enabled by stale confirmation");check(env.scheduler.generation==null&&env.history.value==null&&env.login.value==null,"Deletion/scheduling transaction tore");
            }
        });
        System.out.println("TOTAL "+passed+" actual connection core groups; fake ports only, no Android/network/Keystore proof");
    }
}
