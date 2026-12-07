package at.energieagent.austria;

import java.io.Closeable;
import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Same operation/lease helpers used by native BackupActivity, with memory-only
 * resource and cancellation doubles. No SAF, Android, file or key access. */
public final class PilotArchiveLifecycleTest {
    interface Action{void run()throws Exception;}private static int passed;
    private static void test(String name,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+name);}
    private static void check(boolean value,String text){if(!value)throw new AssertionError(text);}
    private static void await(CountDownLatch latch)throws Exception{check(latch.await(5,TimeUnit.SECONDS),"Fixture timed out");}
    private static boolean empty(char[] code){for(char c:code)if(c!=0)return false;return true;}
    private static boolean empty(byte[] data){for(byte b:data)if(b!=0)return false;return true;}
    private static final class Resource implements Closeable{final AtomicInteger closes=new AtomicInteger();public void close(){closes.incrementAndGet();}}
    private static PilotArchiveLease lease(AtomicBoolean current){return new PilotArchiveLease(current::get,(resource,cancel)->{try{if(resource!=null)resource.close();}catch(IOException error){throw new AssertionError(error);}if(cancel!=null)cancel.run();});}
    public static void main(String[] args)throws Exception{
        test("cancelled queued recovery code and ciphertext are wiped without running work",()->{
            char[] code="invented-recovery-code".toCharArray();byte[] cipher={1,2,3};AtomicInteger ran=new AtomicInteger(),cleaned=new AtomicInteger();
            PilotArchiveTask task=new PilotArchiveTask(ran::incrementAndGet,()->{Arrays.fill(code,'\0');Arrays.fill(cipher,(byte)0);cleaned.incrementAndGet();});task.cancel();task.run();task.cancel();check(ran.get()==0&&cleaned.get()==1&&empty(code)&&empty(cipher),"Queued cleanup failed");
        });
        test("executor rejection releases caller-owned secrets exactly once",()->{
            ThreadPoolExecutor pool=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1));pool.shutdown();char[] code="invented-only".toCharArray();AtomicInteger cleaned=new AtomicInteger();PilotArchiveTask task=new PilotArchiveTask(()->{throw new AssertionError("Rejected work ran");},()->{Arrays.fill(code,'\0');cleaned.incrementAndGet();});
            try{pool.submit(task);throw new AssertionError("Rejected submit accepted");}catch(java.util.concurrent.RejectedExecutionException expected){task.cancel();}check(empty(code)&&cleaned.get()==1,"Rejected code retained");
        });
        test("future cancellation before execution still wipes the explicit owned task",()->{
            ThreadPoolExecutor pool=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1));CountDownLatch running=new CountDownLatch(1),release=new CountDownLatch(1);char[] code="invented-only".toCharArray();
            try{pool.submit(()->{running.countDown();try{await(release);}catch(Exception error){throw new AssertionError(error);}});await(running);PilotArchiveTask task=new PilotArchiveTask(()->{throw new AssertionError("Cancelled queued work ran");},()->Arrays.fill(code,'\0'));Future<?> future=pool.submit(task);task.cancel();future.cancel(true);check(empty(code),"Future-cancelled task skipped cleanup");}finally{release.countDown();pool.shutdownNow();pool.awaitTermination(5,TimeUnit.SECONDS);}
        });
        test("running cancellation retains active crypto input until its finally cleanup",()->{
            CountDownLatch running=new CountDownLatch(1),release=new CountDownLatch(1);char[] code="invented-only".toCharArray();AtomicReference<Throwable> error=new AtomicReference<>();
            PilotArchiveTask task=new PilotArchiveTask(()->{running.countDown();try{await(release);check(!empty(code),"Active input wiped during crypto");}catch(Exception failure){throw new AssertionError(failure);}},()->Arrays.fill(code,'\0'));
            Thread worker=new Thread(()->{try{task.run();}catch(Throwable failure){error.set(failure);}});worker.start();await(running);task.cancel();check(task.cancelledRunning()&&!empty(code),"Running status/ownership wrong");release.countDown();worker.join(5000);check(!worker.isAlive()&&error.get()==null&&empty(code)&&!task.cancelledRunning(),"Running cleanup failed");
        });
        test("throwing work still cleans buffers and drops action exactly once",()->{
            AtomicInteger cleanup=new AtomicInteger(),work=new AtomicInteger();PilotArchiveTask task=new PilotArchiveTask(()->{work.incrementAndGet();throw new IllegalStateException("synthetic");},cleanup::incrementAndGet);try{task.run();throw new AssertionError();}catch(IllegalStateException expected){}task.run();task.cancel();check(work.get()==1&&cleanup.get()==1,"Work/cleanup repeated");
        });
        test("opening cancellation is registered before any resource exists",()->{
            AtomicBoolean current=new AtomicBoolean(true);AtomicInteger cancelled=new AtomicInteger();PilotArchiveLease lease=lease(current);lease.opening(cancelled::incrementAndGet);lease.cancel();check(cancelled.get()==1,"Open cancellation lost");Resource late=new Resource();try{lease.acquired(late);throw new AssertionError("Late stream accepted");}catch(IOException expected){check("archive-cancelled".equals(expected.getMessage()),"Wrong failure");}check(late.closes.get()==1,"Late stream leaked");
        });
        test("revoked operation refuses and closes a resource even without explicit cancel call",()->{
            AtomicBoolean current=new AtomicBoolean(true);AtomicInteger cancelled=new AtomicInteger();PilotArchiveLease lease=lease(current);lease.opening(cancelled::incrementAndGet);current.set(false);Resource resource=new Resource();try{lease.acquired(resource);throw new AssertionError();}catch(IOException expected){}lease.cancel();check(resource.closes.get()==1&&cancelled.get()==1,"Revoked resource retained");
        });
        test("active lease cancellation closes stream and open handle once",()->{
            AtomicBoolean current=new AtomicBoolean(true);AtomicInteger cancelled=new AtomicInteger();Resource resource=new Resource();PilotArchiveLease lease=lease(current);lease.opening(cancelled::incrementAndGet);lease.acquired(resource);lease.cancel();lease.cancel();check(resource.closes.get()==1&&cancelled.get()==1,"Cancellation duplicated or skipped");
        });
        test("normal completion removes cancellation and wrong-resource finish cannot abandon active stream",()->{
            AtomicBoolean current=new AtomicBoolean(true);AtomicInteger cancelled=new AtomicInteger();Resource resource=new Resource();PilotArchiveLease lease=lease(current);lease.opening(cancelled::incrementAndGet);lease.acquired(resource);lease.finished(new Resource());lease.cancel();check(resource.closes.get()==1,"Wrong finish orphaned stream");
            PilotArchiveLease complete=lease(current);Resource done=new Resource();complete.opening(cancelled::incrementAndGet);complete.acquired(done);done.close();complete.finished(done);complete.cancel();check(done.closes.get()==1&&cancelled.get()==1,"Completed lease was cancelled again");
        });
        test("late provider result after concurrent cancellation is never admitted",()->{
            AtomicBoolean current=new AtomicBoolean(true);AtomicInteger cancelled=new AtomicInteger();PilotArchiveLease lease=lease(current);CountDownLatch providerOpened=new CountDownLatch(1),release=new CountDownLatch(1);Resource resource=new Resource();AtomicReference<Throwable> failure=new AtomicReference<>();
            Thread provider=new Thread(()->{try{lease.opening(cancelled::incrementAndGet);providerOpened.countDown();await(release);lease.acquired(resource);}catch(Throwable error){failure.set(error);}});provider.start();await(providerOpened);current.set(false);lease.cancel();release.countDown();provider.join(5000);check(!provider.isAlive()&&failure.get() instanceof IOException&&resource.closes.get()==1&&cancelled.get()==1,"Late provider admission race");
        });
        System.out.println("TOTAL "+passed+" actual archive lifecycle helper groups; no Android/SAF/provider proof");
    }
}
