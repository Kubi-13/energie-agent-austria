package at.energieagent.austria;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.os.PersistableBundle;
import android.os.Build;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** One accepted run per fixed scope, executed serially with a bounded scope queue. */
public final class ExampleHistoryJobService extends JobService {
    private static final ThreadPoolExecutor EXECUTOR=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,
        new ArrayBlockingQueue<Runnable>(ExampleJobRuns.queueCapacity()),work->{Thread thread=new Thread(work,"eaa-example-history-job");thread.setDaemon(true);return thread;},new ThreadPoolExecutor.AbortPolicy());
    private final Object lock=new Object();
    private final ExampleJobRuns<Task> runs=new ExampleJobRuns<>();
    private boolean destroyed;
    private static final class Task {
        final JobParameters parameters;
        final AtomicBoolean signalled=new AtomicBoolean();
        Future<?> future;
        Task(JobParameters parameters){this.parameters=parameters;}
    }
    private static String generation(JobParameters parameters){
        if(parameters==null)throw new IllegalArgumentException();
        PersistableBundle extras=parameters.getExtras();
        if(extras==null||extras.keySet().size()!=1)throw new IllegalArgumentException();
        String generation=extras.getString(ExampleHistoryController.GENERATION);
        if(generation==null||!generation.matches("[0-9a-f]{32}"))throw new IllegalArgumentException();
        return generation;
    }
    @Override public boolean onStartJob(JobParameters parameters){
        final String generation;final ExampleScenario scenario;
        try{generation=generation(parameters);scenario=ExampleScenario.forJobId(parameters.getJobId());}catch(Exception error){return false;}
        synchronized(lock){
            if(destroyed)return false;
            Task task=new Task(parameters);ExampleJobRuns.Run<Task> run=runs.start(scenario,generation,task);
            if(run==null)return false;
            try{task.future=EXECUTOR.submit(()->execute(run));}
            catch(Exception error){runs.stop(scenario,generation);return false;}
            return true;
        }
    }
    private void signal(ExampleJobRuns.Run<Task> run,boolean retry){
        // Linearize the OS callback with onStopJob itself, not only with the
        // end of computation. Stop can still cancel a computed-but-unsignalled run.
        synchronized(lock){
            if(runs.complete(run)&&run.value.signalled.compareAndSet(false,true))jobFinished(run.value.parameters,retry);
        }
    }
    private void execute(ExampleJobRuns.Run<Task> run){
        boolean retry=false;ExampleHistoryController controller=null;
        try{
            if(runs.active(run)){
                controller=ExampleHistoryController.open(getApplicationContext(),run.scenario);
                retry=controller.runJob(run.generation,ExampleHistoryController.online(getApplicationContext()),()->run.cancelled()||Thread.currentThread().isInterrupted());
            }
        }catch(Exception ignored){/* No raw diagnostic or provider payload crosses this boundary. */}
        finally{
            final boolean finish;
            synchronized(lock){finish=runs.active(run);}
            if(finish){
                try{
                    if(controller==null)signal(run,false);
                    else controller.completeJob(run.generation,retry,allowed->signal(run,allowed));
                }catch(Exception error){signal(run,false);}
            }
        }
    }
    @Override public boolean onStopJob(JobParameters parameters){
        final String generation;final ExampleScenario scenario;
        try{generation=generation(parameters);scenario=ExampleScenario.forJobId(parameters.getJobId());}catch(Exception error){return false;}
        final boolean retry;
        synchronized(lock){
            ExampleJobRuns.Run<Task> run=runs.stop(scenario,generation);
            if(run==null)return false;
            // onStopJob is the terminal OS acknowledgement for this run. Its
            // worker must never send a later jobFinished callback as well.
            run.value.signalled.set(true);
            if(run.value.future!=null)run.value.future.cancel(true);
            EXECUTOR.purge();
            boolean eligible=ExampleHistoryController.retryAllowed(scenario,generation);
            try{retry=retryForStop(Build.VERSION.SDK_INT,Build.VERSION.SDK_INT>=31?parameters.getStopReason():-1,eligible);}catch(Exception error){return false;}
        }
        return retry&&ExampleHistoryController.retryAllowed(scenario,generation);
    }
    static boolean retryForStop(int sdk,int reason,boolean eligible){return sdk>=31&&eligible&&reason==JobParameters.STOP_REASON_CONSTRAINT_CONNECTIVITY;}
    @Override public void onDestroy(){
        final List<ExampleJobRuns.Run<Task>> abandoned;
        synchronized(lock){
            destroyed=true;abandoned=runs.destroy();
            for(ExampleJobRuns.Run<Task> run:abandoned)if(run.value.future!=null)run.value.future.cancel(true);
            EXECUTOR.purge();
            // Stop and destruction cannot interleave with these terminal OS
            // callbacks. A run removed by onStopJob is absent from abandoned.
            for(ExampleJobRuns.Run<Task> run:abandoned)try{
                if(run.value.signalled.compareAndSet(false,true))jobFinished(run.value.parameters,false);
            }catch(Exception ignored){/* Settle the other scope even if one OS callback is gone. */}
        }
        super.onDestroy();
    }
}
