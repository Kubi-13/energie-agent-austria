package at.energieagent.austria;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Reconciles only already-saved daily consent after a protected system boot.
 * It never binds a meter, saves credentials, calls enable(), or grants access. */
public final class PilotBootReceiver extends BroadcastReceiver {
    private static final ThreadPoolExecutor EXECUTOR=new ThreadPoolExecutor(1,1,0,TimeUnit.MILLISECONDS,new ArrayBlockingQueue<Runnable>(1),r->{Thread t=new Thread(r,"eaa-private-pilot-boot");t.setDaemon(true);return t;},new ThreadPoolExecutor.AbortPolicy());
    @Override public void onReceive(Context context,Intent intent){
        if(context==null||intent==null||!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()))return;
        final Context app=context.getApplicationContext();
        try{PilotConnectionPolicy.require(app.getPackageName());}catch(Exception error){cancel(app);return;}
        final String scheduled;
        try{scheduled=new PilotHistoryScheduler(app).pendingGeneration();}catch(Exception error){return;}
        final PendingResult pending=goAsync();
        try{EXECUTOR.execute(()->{
            try(PilotConnectionController connection=new PilotConnectionController(app)){
                PilotConnectionPolicy.require(app.getPackageName());
                if(!connection.reopen()||!connection.authorizationCurrent()){cancelGeneration(app,scheduled);return;}
                connection.dailyController(new PilotHistoryScheduler(app)).reconcile();
            }catch(Exception ignored){cancelGeneration(app,scheduled);}finally{pending.finish();}
        });}catch(Exception error){cancelGeneration(app,scheduled);pending.finish();}
    }
    private static void cancel(Context context){try{new PilotHistoryScheduler(context).cancel();}catch(Exception ignored){}}
    private static void cancelGeneration(Context context,String generation){try{new PilotHistoryScheduler(context).cancelGeneration(generation);}catch(Exception ignored){}}
}
