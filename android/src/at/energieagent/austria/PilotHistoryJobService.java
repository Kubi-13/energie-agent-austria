package at.energieagent.austria;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.os.Build;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Private real-data job, not registered in the public example manifest.
 * One worker, one bounded queue and one app-process physical-run owner. */
public final class PilotHistoryJobService extends JobService {
    private static final ThreadPoolExecutor EXECUTOR=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1),r->{Thread t=new Thread(r,"eaa-private-pilot-job");t.setDaemon(true);return t;},new ThreadPoolExecutor.AbortPolicy());
    private static final ThreadPoolExecutor CANCELLER=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1),r->{Thread t=new Thread(r,"eaa-private-pilot-cancel");t.setDaemon(true);return t;},new ThreadPoolExecutor.AbortPolicy());
    private static final PilotJobGuard<Task> RUNS=new PilotJobGuard<>();
    private volatile boolean destroyed;
    private static final class Task {
        final PilotHistoryJobService owner;final JobParameters parameters;
        final AtomicBoolean cancelScheduled=new AtomicBoolean();
        volatile PilotConnectionController connection;volatile Future<?> future;volatile boolean retryEligible;
        Task(PilotHistoryJobService owner,JobParameters parameters){this.owner=owner;this.parameters=parameters;}
    }
    @Override public boolean onStartJob(JobParameters parameters){
        final String generation;
        try{PilotConnectionPolicy.require(getPackageName());}catch(Exception error){cancelOwn();return false;}
        try{generation=PilotHistoryScheduler.generation(parameters);}catch(Exception error){return false;}
        if(destroyed)return false;Task task=new Task(this,parameters);PilotJobGuard.Run<Task> run=RUNS.start(generation,task);if(run==null)return false;
        try{task.future=EXECUTOR.submit(()->execute(run));return true;}
        catch(Exception error){RUNS.stop(run);return false;}
    }
    private static boolean cancelled(PilotJobGuard.Run<Task> run){
        PilotConnectionController connection=run.value.connection;
        return run.cancelled()||run.value.owner.destroyed||Thread.currentThread().isInterrupted()||connection!=null&&!connection.authorizationCurrent();
    }
    private void execute(PilotJobGuard.Run<Task> run){
        if(!RUNS.begin(run))return;boolean retry=false,authorizationReady=false;PilotConnectionController connection=null;PilotHistoryController controller=null;
        try{
            PilotConnectionPolicy.require(getPackageName());
            if(run.cancelled()||destroyed||Thread.currentThread().isInterrupted())return;
            connection=new PilotConnectionController(getApplicationContext());run.value.connection=connection;
            if(run.cancelled()||destroyed||!connection.reopen())return;
            authorizationReady=connection.authorizationCurrent();
            if(!authorizationReady)return;
            final PilotConnectionController active=connection;
            controller=connection.dailyController(new PilotHistoryScheduler(getApplicationContext()));
            run.value.retryEligible=active.authorizationCurrent()&&controller.retryAllowed(run.generation);
            if(!run.value.retryEligible||cancelled(run))return;
            controller.runJob(run.generation,PilotHistoryScheduler.online(getApplicationContext()),()->cancelled(run));
        }catch(Exception ignored){/* Fixed status only; no payload, raw cause or credential logging. */}
        finally{
            // Missing/expired/corrupt authorization is a stop, including failures
            // before a history controller exists. Do not retain a periodic job
            // that keeps reopening the same unavailable credential record.
            if(!authorizationReady||connection==null||!connection.authorizationCurrent())cancelGeneration(run.generation);
            if(connection!=null&&controller!=null&&!cancelled(run)){
                try{
                    PilotConnectionPolicy.require(getPackageName());
                    Map<String,Object> state=connection.historySnapshot();String status=(String)state.get("status");Object failures=state.get("failureCount");
                    run.value.retryEligible=connection.authorizationCurrent()&&controller.retryAllowed(run.generation);
                    retry=run.value.retryEligible&&failures instanceof Number&&((Number)failures).intValue()<=8&&("offline".equals(status)||"retry".equals(status));
                    if(!Boolean.TRUE.equals(state.get("enabled")))cancelGeneration(run.generation);
                }catch(Exception ignored){retry=false;run.value.retryEligible=false;}
            }
            if(connection!=null)try{connection.close();}catch(Exception ignored){}
            final boolean again=retry&&!run.cancelled()&&!destroyed;
            RUNS.finish(run,()->{try{jobFinished(run.value.parameters,again);}catch(Exception ignored){}});
            EXECUTOR.purge();
        }
    }
    private static void cancelTransport(PilotJobGuard.Run<Task> run){
        Future<?> future=run.value.future;if(future!=null)future.cancel(true);
        if(run.value.cancelScheduled.compareAndSet(false,true))try{CANCELLER.execute(()->{PilotConnectionController connection=run.value.connection;if(connection!=null)try{connection.cancel();}catch(Exception ignored){}});}catch(Exception ignored){}
        EXECUTOR.purge();
    }
    @Override public boolean onStopJob(JobParameters parameters){
        final String generation;try{generation=PilotHistoryScheduler.generation(parameters);}catch(Exception error){return false;}
        PilotJobGuard.Run<Task> run=RUNS.current();if(run==null||run.value.owner!=this||!generation.equals(run.generation)||!RUNS.stop(run))return false;
        PilotConnectionController connection=run.value.connection;
        boolean authorized=connection!=null&&connection.authorizationCurrent();
        cancelTransport(run);
        // No Keystore/disk/network work on the Android callback thread.
        try{return Build.VERSION.SDK_INT>=31&&parameters.getStopReason()==JobParameters.STOP_REASON_CONSTRAINT_CONNECTIVITY&&run.value.retryEligible&&authorized&&!destroyed;}
        catch(Exception ignored){return false;}
    }
    private void cancelOwn(){try{new PilotHistoryScheduler(getApplicationContext()).cancel();}catch(Exception ignored){}}
    private void cancelGeneration(String expected){try{new PilotHistoryScheduler(getApplicationContext()).cancelGeneration(expected);}catch(Exception ignored){}}
    @Override public void onDestroy(){
        destroyed=true;PilotJobGuard.Run<Task> run=RUNS.current();
        if(run!=null&&run.value.owner==this){RUNS.abort(run,()->{try{jobFinished(run.value.parameters,false);}catch(Exception ignored){}});cancelTransport(run);}
        super.onDestroy();
    }
}
