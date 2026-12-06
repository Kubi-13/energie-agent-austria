package at.energieagent.austria;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Actual serial executor plus fixed-scope ownership rules; not JobScheduler. */
public final class ExampleJobRunsTest {
    private static final String A="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",B="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static int passed;
    private interface Work{void run()throws Exception;}
    private static void check(boolean value,String label){if(!value)throw new AssertionError(label);}
    private static void test(String label,Work work)throws Exception{work.run();passed++;System.out.println("PASS "+label);}
    private static void waitFor(CountDownLatch latch)throws Exception{check(latch.await(5,TimeUnit.SECONDS),"Fixture timed out");}
    private static final class RamStore implements ExampleHistory.Store {
        ExampleHistory.State state;
        @Override public ExampleHistory.State read(){return state;}
        @Override public void write(ExampleHistory.State value){state=value;}
        @Override public void remove(){state=null;}
    }
    public static void main(String[] args)throws Exception{
        test("both example scopes obtain independent slots and wrong generations cannot stop either",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();
            ExampleJobRuns.Run<String> wien=runs.start(ExampleScenario.WIEN,A,"wien"),noe=runs.start(ExampleScenario.NETZ_NOE,A,"noe");
            check(wien!=null&&noe!=null&&runs.size()==2,"Second scope was refused");
            check(runs.start(ExampleScenario.WIEN,B,"duplicate")==null,"Same scope overlapped");
            check(runs.stop(ExampleScenario.WIEN,B)==null&&runs.active(wien)&&runs.active(noe),"Wrong generation stopped work");
            check(runs.complete(wien)&&runs.complete(noe)&&!runs.complete(wien)&&runs.size()==0,"Finish was lost or repeated");
        });
        test("one serial worker executes a queued NÖ run after a blocked Wiener run without starvation",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();ExecutorService worker=Executors.newSingleThreadExecutor();
            CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicInteger completions=new AtomicInteger();List<String> order=new ArrayList<>();
            try{
                ExampleJobRuns.Run<String> wien=runs.start(ExampleScenario.WIEN,A,"wien"),noe=runs.start(ExampleScenario.NETZ_NOE,B,"noe");
                Future<?> first=worker.submit(()->{try{entered.countDown();waitFor(release);order.add(wien.value);}catch(Exception error){throw new AssertionError(error);}finally{if(runs.complete(wien))completions.incrementAndGet();}});
                waitFor(entered);Future<?> second=worker.submit(()->{order.add(noe.value);if(runs.complete(noe))completions.incrementAndGet();});
                check(runs.size()==2&&!second.isDone(),"Second job did not remain queued");release.countDown();first.get(5,TimeUnit.SECONDS);second.get(5,TimeUnit.SECONDS);
                check(order.equals(Arrays.asList("wien","noe"))&&completions.get()==2&&runs.size()==0,"Queued scope was lost or overlapped");
            }finally{release.countDown();worker.shutdownNow();}
        });
        test("a completed callback tail cannot make a new scoped run lose its bounded queue slot",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();
            ThreadPoolExecutor worker=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(ExampleJobRuns.queueCapacity()));
            CountDownLatch tail=new CountDownLatch(1),release=new CountDownLatch(1);List<String> order=new ArrayList<>();
            try{
                ExampleJobRuns.Run<String> old=runs.start(ExampleScenario.WIEN,A,"wien-old"),noe=runs.start(ExampleScenario.NETZ_NOE,A,"noe");
                Future<?> first=worker.submit(()->{try{check(runs.complete(old),"Old completion failed");tail.countDown();waitFor(release);order.add(old.value);}catch(Exception error){throw new AssertionError(error);}});
                waitFor(tail);Future<?> second=worker.submit(()->{order.add(noe.value);check(runs.complete(noe),"NÖ completion failed");});
                ExampleJobRuns.Run<String> next=runs.start(ExampleScenario.WIEN,B,"wien-next");
                Future<?> third=worker.submit(()->{order.add(next.value);check(runs.complete(next),"Next completion failed");});
                check(worker.getQueue().size()==2&&runs.size()==2,"Finishing callback consumed a pending scope slot");
                release.countDown();first.get(5,TimeUnit.SECONDS);second.get(5,TimeUnit.SECONDS);third.get(5,TimeUnit.SECONDS);
                check(order.equals(Arrays.asList("wien-old","noe","wien-next"))&&runs.size()==0,"Bounded callback tail starved a scope");
            }finally{release.countDown();worker.shutdownNow();}
        });
        test("stopping a queued NÖ generation leaves Wiener work live and permits a later NÖ generation",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();
            ExampleJobRuns.Run<String> wien=runs.start(ExampleScenario.WIEN,A,"wien"),old=runs.start(ExampleScenario.NETZ_NOE,A,"old");
            check(runs.stop(ExampleScenario.NETZ_NOE,A)==old&&old.cancelled()&&runs.active(wien),"Stop crossed scopes");
            ExampleJobRuns.Run<String> next=runs.start(ExampleScenario.NETZ_NOE,B,"next");
            check(next!=null&&runs.stop(ExampleScenario.NETZ_NOE,A)==null&&!runs.complete(old)&&runs.active(next),"Stale stop or completion took the new owner");
            check(runs.complete(wien)&&runs.complete(next),"Live runs did not finish");
        });
        test("stopping a running Wiener generation frees the serial worker for queued NÖ work without double finish",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();ExecutorService worker=Executors.newSingleThreadExecutor();
            CountDownLatch entered=new CountDownLatch(1),hold=new CountDownLatch(1);AtomicInteger finished=new AtomicInteger();
            try{
                ExampleJobRuns.Run<String> wien=runs.start(ExampleScenario.WIEN,A,"wien"),noe=runs.start(ExampleScenario.NETZ_NOE,B,"noe");
                Future<?> first=worker.submit(()->{try{entered.countDown();hold.await();}catch(InterruptedException stopped){Thread.currentThread().interrupt();}finally{if(runs.complete(wien))finished.incrementAndGet();}});
                waitFor(entered);Future<?> second=worker.submit(()->{if(runs.complete(noe))finished.incrementAndGet();});
                check(runs.stop(ExampleScenario.WIEN,A)==wien,"Wrong stop owner");first.cancel(true);second.get(5,TimeUnit.SECONDS);
                check(finished.get()==1&&!runs.complete(wien)&&runs.size()==0,"Stopped run double-finished or queued NÖ starved");
            }finally{hold.countDown();worker.shutdownNow();}
        });
        test("stop in the computed but unsignalled completion window suppresses the late finish",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();ExampleJobRuns.Run<String> run=runs.start(ExampleScenario.WIEN,A,"computed");
            check(runs.active(run),"Computed run disappeared before its signal");
            check(runs.stop(ExampleScenario.WIEN,A)==run,"Stop could not find computed run");
            check(!runs.complete(run)&&run.cancelled()&&runs.size()==0,"Late callback escaped terminal stop");
        });
        test("foreground engine busy retries an enabled updated scope while cancelled or changed generations do not",()->{
            long[] clock={Instant.parse("2026-12-06T12:00:00Z").toEpochMilli()};RamStore noeStore=new RamStore(),wienStore=new RamStore();
            String noeMeter=ExampleScenario.NETZ_NOE.meters().get(0),wienMeter=ExampleScenario.WIEN.meters().get(0);
            ExampleHistory noe=new ExampleHistory(noeStore,(meter,date)->CanonicalExampleDays.pair(ExampleScenario.NETZ_NOE,meter,date),()->clock[0],ExampleScenario.NETZ_NOE);
            noe.enable(noeMeter,true);ExampleHistory.State yesterday=noe.run(true,true,()->false);String generation=yesterday.generation;
            check("updated".equals(yesterday.status),"Fixture needs a persisted old updated state");clock[0]+=86400000L;
            CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);AtomicReference<Throwable> failed=new AtomicReference<>();
            ExampleHistory foreground=new ExampleHistory(wienStore,(meter,date)->{entered.countDown();waitFor(release);return CanonicalExampleDays.pair(ExampleScenario.WIEN,meter,date);},()->clock[0],ExampleScenario.WIEN);
            Thread worker=new Thread(()->{try{foreground.storeOnce(wienMeter,true,()->false);}catch(Throwable error){failed.set(error);}});
            worker.start();waitFor(entered);
            try{
                try{noe.runGeneration(generation,true,()->false);throw new AssertionError("Overlapping physical source ran");}
                catch(ExampleHistory.HistoryException expected){check("read-in-progress".equals(expected.code()),"Expected foreground busy");}
                ExampleHistory.State current=noe.state();
                check("updated".equals(current.status)&&ExampleJobRuns.retryBusy(ExampleScenario.NETZ_NOE,current,generation,false),"Old updated state suppressed transient retry");
                check(!ExampleJobRuns.retryBusy(ExampleScenario.NETZ_NOE,current,generation,true),"Cancelled run requested retry");
                check(!ExampleJobRuns.retryBusy(ExampleScenario.NETZ_NOE,current,A,false),"Wrong generation requested retry");
                check(!ExampleJobRuns.retryBusy(ExampleScenario.WIEN,current,generation,false),"Retry crossed scopes");
                Map<String,Object> paused=current.toMap();paused.put("enabled",false);paused.put("status","paused");paused.put("nextAttemptAt",null);
                check(!ExampleJobRuns.retryBusy(ExampleScenario.NETZ_NOE,ExampleHistory.State.fromMap(paused),generation,false),"Disabled state requested retry");
            }finally{release.countDown();worker.join(5000);}
            check(!worker.isAlive()&&failed.get()==null,"Foreground fixture failed");
            check("updated".equals(noe.runGeneration(generation,true,()->false).status),"Deferred native generation did not resume after foreground finished");
        });
        test("destroy returns each remaining run exactly once and prevents late completion callbacks",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();ExampleJobRuns.Run<String> wien=runs.start(ExampleScenario.WIEN,A,"wien"),noe=runs.start(ExampleScenario.NETZ_NOE,B,"noe");
            List<ExampleJobRuns.Run<String>> left=runs.destroy();check(left.size()==2&&left.contains(wien)&&left.contains(noe),"Destroy lost a scope");
            check(wien.cancelled()&&noe.cancelled()&&runs.destroy().isEmpty()&&!runs.complete(wien)&&!runs.complete(noe),"Destroyed run acknowledged twice");
        });
        test("malformed run identities cannot occupy a fixed-scope slot",()->{
            ExampleJobRuns<String> runs=new ExampleJobRuns<>();
            for(String value:Arrays.asList("",null,"private-token","AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"))try{runs.start(ExampleScenario.WIEN,value,"test");throw new AssertionError("Invalid generation accepted");}catch(IllegalArgumentException expected){}
            try{runs.start(null,A,"test");throw new AssertionError();}catch(IllegalArgumentException expected){}
            check(runs.size()==0,"Invalid identity created work");
        });
        System.out.println("ExampleJobRuns: "+passed+" checks passed; serial JVM executor, no Android JobScheduler.");
    }
}
