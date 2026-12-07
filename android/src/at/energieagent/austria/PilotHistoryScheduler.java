package at.energieagent.austria;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.PersistableBundle;

/** Fixed daily private-pilot job. This never opens an example job or grants
 * consent. Android may defer execution for battery/system conditions. */
final class PilotHistoryScheduler implements PilotHistoryController.Scheduler {
    static final int JOB_ID=0x45415031;
    static final String GENERATION="pilotGeneration";
    static final long PERIOD_MS=24L*60*60*1000,FLEX_MS=6L*60*60*1000,BACKOFF_MS=15L*60*1000;
    private static final Object SCHEDULING=new Object();
    private final Context context;
    PilotHistoryScheduler(Context context){if(context==null)throw new IllegalArgumentException("pilot-context");this.context=context.getApplicationContext();}
    private JobScheduler scheduler()throws Exception {JobScheduler scheduler=context.getSystemService(JobScheduler.class);if(scheduler==null)throw new Exception("history-schedule-unavailable");return scheduler;}
    static boolean generation(String value){return value!=null&&value.matches("[0-9a-f]{32}");}
    static String generation(android.app.job.JobParameters parameters)throws Exception {
        if(parameters==null||parameters.getJobId()!=JOB_ID)throw new Exception("invalid-pilot-job");PersistableBundle extra=parameters.getExtras();
        if(extra==null||extra.keySet().size()!=1)throw new Exception("invalid-pilot-job");String value=extra.getString(GENERATION);if(!generation(value))throw new Exception("invalid-pilot-job");return value;
    }
    private boolean matches(JobInfo job,String generation){
        if(job==null||job.getId()!=JOB_ID||!new ComponentName(context,PilotHistoryJobService.class).equals(job.getService()))return false;
        PersistableBundle extras=job.getExtras();return extras!=null&&extras.keySet().size()==1&&generation.equals(extras.getString(GENERATION))&&job.isPersisted()&&job.isPeriodic()
            &&job.getIntervalMillis()==PERIOD_MS&&job.getFlexMillis()==FLEX_MS&&job.getNetworkType()==JobInfo.NETWORK_TYPE_ANY&&job.getInitialBackoffMillis()==BACKOFF_MS&&job.getBackoffPolicy()==JobInfo.BACKOFF_POLICY_EXPONENTIAL;
    }
    @Override public void schedule(String generation)throws Exception {
        // A persisted record or boot broadcast cannot open the account/profile gate.
        PilotConnectionPolicy.require(context.getPackageName());if(!generation(generation))throw new Exception("invalid-pilot-job");
        synchronized(SCHEDULING){try {
            JobScheduler scheduler=scheduler();if(matches(scheduler.getPendingJob(JOB_ID),generation))return;
            PersistableBundle extra=new PersistableBundle();extra.putString(GENERATION,generation);
            JobInfo job=new JobInfo.Builder(JOB_ID,new ComponentName(context,PilotHistoryJobService.class)).setPeriodic(PERIOD_MS,FLEX_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setBackoffCriteria(BACKOFF_MS,JobInfo.BACKOFF_POLICY_EXPONENTIAL).setExtras(extra).build();
            if(scheduler.schedule(job)!=JobScheduler.RESULT_SUCCESS)throw new Exception("history-schedule-unavailable");
        }catch(Exception error){throw new Exception("history-schedule-unavailable");}}
    }
    @Override public void cancel()throws Exception {
        // Cancellation must remain possible when policy or authorization is closed.
        synchronized(SCHEDULING){try{scheduler().cancel(JOB_ID);}catch(Exception error){throw new Exception("history-schedule-unavailable");}}
    }
    String pendingGeneration()throws Exception {
        synchronized(SCHEDULING){JobInfo job=scheduler().getPendingJob(JOB_ID);if(job==null)return null;PersistableBundle extra=job.getExtras();String value=extra==null?null:extra.getString(GENERATION);return generation(value)&&matches(job,value)?value:null;}
    }
    void cancelGeneration(String expected)throws Exception {
        if(!generation(expected))return;
        // Compare and cancel are linearized with schedule(), preserving a newer
        // user-enabled generation when an older worker finishes late.
        synchronized(SCHEDULING){JobInfo job=scheduler().getPendingJob(JOB_ID);if(matches(job,expected))scheduler().cancel(JOB_ID);}
    }
    static boolean online(Context context){
        try{ConnectivityManager manager=context.getSystemService(ConnectivityManager.class);if(manager==null)return false;Network network=manager.getActiveNetwork();NetworkCapabilities capabilities=network==null?null:manager.getNetworkCapabilities(network);
            return capabilities!=null&&capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)&&capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        }catch(Exception error){return false;}
    }
}
