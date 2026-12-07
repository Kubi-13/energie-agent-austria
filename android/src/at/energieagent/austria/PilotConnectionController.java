package at.energieagent.austria;

import android.content.Context;
import java.util.List;
import java.util.Map;

/** Fixed Android ports for the shared JVM-tested core. No Intent, WebView,
 * preference or imported file supplies an Environment or changes the policy. */
final class PilotConnectionController implements AutoCloseable {
    private final PilotConnectionCore core;
    PilotConnectionController(Context context){
        if(context==null)throw new IllegalArgumentException("pilot-context");final Context app=context.getApplicationContext();
        core=new PilotConnectionCore(new PilotConnectionCore.Environment(){
            public void require()throws Exception{PilotConnectionPolicy.require(app.getPackageName());}
            public long nowMillis(){return System.currentTimeMillis();}
            public void purgeNative()throws Exception{
                // Privacy deletion never requires a working provider account.
                // This path constructs no runtime, network factory or token client.
                if(!PilotConnectionPolicy.PACKAGE.equals(app.getPackageName()))throw new Exception("deletion-incomplete");
                Exception failure=null;PilotHistory deletion=null;
                try{new PilotHistoryScheduler(app).cancel();}catch(Exception error){failure=error;}
                try{
                    deletion=new PilotHistory(PilotConnectionPolicy.HISTORY_PROFILE,PilotHistoryStorage.open(app,PilotConnectionPolicy.HISTORY_PROFILE),(meter,date)->{throw new Exception("access-unavailable");},System::currentTimeMillis,30);
                    deletion.clear();
                }catch(Exception error){failure=error;}finally{if(deletion!=null)deletion.close();}
                try{new PilotLoginStorage(app).clear();}catch(Exception error){failure=error;}
                if(failure!=null)throw new Exception("deletion-incomplete");
            }
            public PilotConnectionCore.Resources open()throws Exception{
                require();WienerNetzeSystemConnections connections=new WienerNetzeSystemConnections();WienerNetzePilotRuntime runtime=null;PilotHistory history=null;
                try{
                    runtime=new WienerNetzePilotRuntime(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,connections,new WienerNetzePilotRuntime.Clock(){public long nanoTime(){return System.nanoTime();}public long nowMillis(){return System.currentTimeMillis();}});
                    final PilotLoginStorage login=new PilotLoginStorage(app);
                    history=new PilotHistory(PilotConnectionPolicy.HISTORY_PROFILE,PilotHistoryStorage.open(app,PilotConnectionPolicy.HISTORY_PROFILE),runtime,System::currentTimeMillis,30);
                    return new PilotConnectionCore.Resources(runtime,history,new PilotConnectionCore.LoginStore(){
                        public PilotLoginRecord read(long now)throws Exception{return login.read(now);}
                        public void save(PilotLoginRecord record,long now)throws Exception{login.save(record,now);}
                        public void clear()throws Exception{login.clear();}
                    },new PilotHistoryScheduler(app),connections);
                }catch(Exception error){try{if(runtime!=null)runtime.close();}finally{try{if(history!=null)history.close();}finally{connections.close();}}throw error;}
            }
        });
    }
    static byte[] ascii(char[] value)throws Exception{return PilotConnectionCore.ascii(value);}
    List<WienerNetzePilotRuntime.MeterChoice> begin(char[] id,char[] secret,char[] key)throws Exception{return core.begin(id,secret,key);}
    String confirm(WienerNetzePilotRuntime.MeterChoice choice,boolean confirmed,boolean remember,char[] id,char[] secret,char[] key)throws Exception{return core.confirm(choice,confirmed,remember,id,secret,key);}
    boolean reopen()throws Exception{return core.reopen();}
    Map<String,Object> readYesterday()throws Exception{return core.readYesterday();}
    Map<String,Object> historySnapshot()throws Exception{return core.historySnapshot();}
    void disconnect()throws Exception{core.disconnect();}
    boolean authorizationCurrent(){return core.authorizationCurrent();}
    PilotHistoryController dailyController(PilotHistoryController.Scheduler scheduler)throws Exception{return core.dailyController(scheduler);}
    String selectedMeter(){return core.selectedMeter();}
    void enableDaily(boolean confirmed)throws Exception{core.enableDaily(confirmed);}
    void pauseDaily()throws Exception{core.pauseDaily();}
    void cancel(){core.cancel();}
    @Override public void close(){core.close();}
}
