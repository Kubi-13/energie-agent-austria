package at.energieagent.austria;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;

/** Actual shared coordinator, exercised by JVM tests and fixed Android ports.
 * Network work never holds lifecycle/consent monitors. Existing local commits
 * finish before close acknowledges; an unpublished resource is discarded.
 * cancel suspends reads/reopen until an explicit new begin; close is permanent. */
final class PilotConnectionCore implements AutoCloseable {
    interface LoginStore {
        PilotLoginRecord read(long now)throws Exception;
        void save(PilotLoginRecord record,long now)throws Exception;
        void clear()throws Exception;
    }
    interface Environment {
        void require()throws Exception;
        long nowMillis();
        /** Inert construction; the adapter cleans any partially made resources. */
        Resources open()throws Exception;
        /** Exact native storage/job purge, independent of provider approval.
         * Must verify the private package and attempt every cleanup path. */
        void purgeNative()throws Exception;
    }
    static final class Resources implements AutoCloseable {
        final WienerNetzePilotRuntime runtime;
        final PilotHistory history;
        final LoginStore login;
        final PilotHistoryController.Scheduler scheduler;
        private final AutoCloseable connections;
        private boolean closed;
        Resources(WienerNetzePilotRuntime runtime,PilotHistory history,LoginStore login,PilotHistoryController.Scheduler scheduler,AutoCloseable connections){
            if(runtime==null||history==null||login==null||scheduler==null||connections==null)throw new IllegalArgumentException("pilot-resource-missing");
            this.runtime=runtime;this.history=history;this.login=login;this.scheduler=scheduler;this.connections=connections;
        }
        @Override public void close(){synchronized(this){if(closed)return;closed=true;}try{runtime.close();}finally{try{history.close();}finally{try{connections.close();}catch(Exception ignored){}}}}
    }
    private final Environment environment;
    private final Object lifecycle=new Object();
    private final CountDownLatch closeDone=new CountDownLatch(1);
    private volatile Resources resources;
    private Object opening;
    private volatile long generation,grantDeadline;
    private volatile boolean closed,suspended;
    private volatile String meter;
    PilotConnectionCore(Environment environment){if(environment==null)throw new IllegalArgumentException("pilot-environment-missing");this.environment=environment;}
    private Exception cancelled(){return new Exception("request-cancelled");}
    private void check(long expected)throws Exception{if(closed||suspended||expected!=generation)throw cancelled();environment.require();}
    private long start(boolean explicitBegin)throws Exception{synchronized(lifecycle){if(closed||generation==Long.MAX_VALUE)throw cancelled();if(explicitBegin){generation++;suspended=false;grantDeadline=0;meter=null;}check(generation);return generation;}}
    private Resources open(long expected)throws Exception{
        final Object ticket=new Object();synchronized(lifecycle){check(expected);if(resources!=null)return resources;if(opening!=null)throw new Exception("request-busy");opening=ticket;}
        Resources next=null;boolean accepted=false;
        try{next=environment.open();if(next==null)throw new Exception("pilot-resource-missing");synchronized(lifecycle){check(expected);resources=next;accepted=true;return next;}}
        finally{synchronized(lifecycle){if(opening==ticket)opening=null;}if(!accepted&&next!=null)next.close();}
    }
    private Resources current(long expected)throws Exception{check(expected);Resources r=resources;if(r==null)throw new Exception("confirmation-required");return r;}
    static byte[] ascii(char[] value)throws Exception{
        if(value==null||value.length==0||value.length>4096)throw new Exception("invalid-access");byte[] out=new byte[value.length];
        for(int i=0;i<value.length;i++){if(value[i]<33||value[i]>126){Arrays.fill(out,(byte)0);throw new Exception("invalid-access");}out[i]=(byte)value[i];}return out;
    }
    List<WienerNetzePilotRuntime.MeterChoice> begin(char[] id,char[] secret,char[] apiKey)throws Exception{
        long expected=start(true);Resources r=open(expected);byte[] a=null,b=null,c=null;
        try{a=ascii(id);b=ascii(secret);c=ascii(apiKey);check(expected);List<WienerNetzePilotRuntime.MeterChoice> result=r.runtime.begin(a,b,c);check(expected);return result;}
        finally{wipe(a);wipe(b);wipe(c);}
    }
    String confirm(WienerNetzePilotRuntime.MeterChoice choice,boolean confirmed,boolean remember,char[] id,char[] secret,char[] key)throws Exception{
        synchronized(lifecycle){long expected=generation;Resources r=current(expected);if(!confirmed)throw new Exception("confirmation-required");synchronized(PilotHistoryController.transactionLock()){
            String selected=r.runtime.confirm(choice,true);check(expected);r.history.bind(selected,true);check(expected);long now=environment.nowMillis();
            if(remember){try(PilotLoginRecord record=new PilotLoginRecord(id,secret,key,selected,now,Math.addExact(now,PilotLoginRecord.WINDOW_MILLIS))){r.login.save(record,now);grantDeadline=record.confirmBefore;}check(expected);r.runtime.restoreConfirmed(selected,value->storedLogin(r,value,expected));}
            else grantDeadline=Math.addExact(now,30*60*1000L);
            meter=selected;return selected;
        }}
    }
    private WienerNetzePilotRuntime.Login storedLogin(Resources expectedResources,String selected,long expected)throws Exception{
        synchronized(lifecycle){Resources r=current(expected);if(r!=expectedResources)throw cancelled();try(PilotLoginRecord record=r.login.read(environment.nowMillis())){
            if(record==null||!selected.equals(record.meter))throw new Exception("access-unavailable");WienerNetzePilotRuntime.Login login=null;
            try{login=record.use(environment.nowMillis(),(id,secret,key)->{byte[] a=id.getBytes(StandardCharsets.US_ASCII),b=secret.getBytes(StandardCharsets.US_ASCII),c=key.getBytes(StandardCharsets.US_ASCII);try{return new WienerNetzePilotRuntime.Login(selected,a,b,c,record.confirmBefore);}finally{wipe(a);wipe(b);wipe(c);}});check(expected);WienerNetzePilotRuntime.Login accepted=login;login=null;return accepted;}
            finally{if(login!=null)login.close();}
        }}
    }
    boolean reopen()throws Exception{
        long expected=start(false);Resources r=open(expected);synchronized(lifecycle){check(expected);synchronized(PilotHistoryController.transactionLock()){
            try(PilotLoginRecord record=r.login.read(environment.nowMillis())){if(record==null)return false;String selected=record.meter;PilotHistory.State state=r.history.state();if(state==null||!selected.equals(state.meterId))throw new Exception("history-meter-mismatch");r.runtime.restoreConfirmed(selected,value->storedLogin(r,value,expected));check(expected);meter=selected;grantDeadline=record.confirmBefore;return true;}
        }}
    }
    Map<String,Object> readYesterday()throws Exception{
        long expected=start(false);final Resources r;final String selected;synchronized(lifecycle){r=current(expected);selected=meter;if(selected==null)throw new Exception("confirmation-required");}
        LocalDate day=Instant.ofEpochMilli(environment.nowMillis()).atZone(ZoneId.of("Europe/Vienna")).toLocalDate().minusDays(1);Map<String,Object> result=r.runtime.read(selected,day);
        synchronized(lifecycle){check(expected);if(!authorizationCurrent())throw new Exception("access-expired");r.history.acceptDay(selected,result,()->closed||suspended||generation!=expected||!authorizationCurrent());check(expected);return result;}
    }
    Map<String,Object> historySnapshot()throws Exception{synchronized(lifecycle){Resources r=current(generation);if(meter==null)throw new Exception("confirmation-required");return r.history.snapshot(meter);}}
    void disconnect()throws Exception{
        synchronized(lifecycle){if(closed||generation==Long.MAX_VALUE)throw cancelled();generation++;suspended=true;grantDeadline=0;Resources r=resources;
            if(r==null){synchronized(PilotHistoryController.transactionLock()){try{environment.purgeNative();}finally{meter=null;}}return;}
            r.runtime.cancel();Exception failure=null;synchronized(PilotHistoryController.transactionLock()){
                try{r.scheduler.cancel();}catch(Exception error){failure=error;}
                try{r.history.clear();}catch(Exception error){failure=error;}
                try{r.login.clear();}catch(Exception error){failure=error;}
            }
            meter=null;if(failure!=null)throw new Exception("deletion-incomplete");
        }
    }
    boolean authorizationCurrent(){Resources r=resources;if(closed||suspended||meter==null||r==null)return false;try{environment.require();return grantDeadline>environment.nowMillis()&&r.runtime.authorizationCurrent();}catch(Exception error){return false;}}
    PilotHistoryController dailyController(PilotHistoryController.Scheduler scheduler)throws Exception{synchronized(lifecycle){Resources r=current(generation);if(meter==null)throw new Exception("confirmation-required");return new PilotHistoryController(r.history,scheduler);}}
    String selectedMeter(){return meter;}
    void enableDaily(boolean confirmed)throws Exception{synchronized(lifecycle){Resources r=current(generation);if(!confirmed||meter==null)throw new Exception("confirmation-required");synchronized(PilotHistoryController.transactionLock()){
        try(PilotLoginRecord record=r.login.read(environment.nowMillis())){if(record==null||!meter.equals(record.meter))throw new Exception("saved-access-required");}new PilotHistoryController(r.history,r.scheduler).enable(meter,true);
    }}}
    void pauseDaily()throws Exception{synchronized(lifecycle){Resources r=current(generation);if(meter==null)throw new Exception("confirmation-required");new PilotHistoryController(r.history,r.scheduler).pause(meter);}}
    void cancel(){Resources r;synchronized(lifecycle){if(closed)return;if(generation<Long.MAX_VALUE)generation++;suspended=true;grantDeadline=0;r=resources;}if(r!=null)r.runtime.cancel();}
    @Override public void close(){
        Resources r;boolean owner=false;synchronized(lifecycle){if(!closed){closed=true;if(generation<Long.MAX_VALUE)generation++;suspended=true;grantDeadline=0;owner=true;}r=resources;}
        if(owner){try{if(r!=null)r.close();}finally{closeDone.countDown();}}
        else{boolean interrupted=false;while(true){try{closeDone.await();break;}catch(InterruptedException error){interrupted=true;}}if(interrupted)Thread.currentThread().interrupt();}
    }
    private static void wipe(byte[] value){if(value!=null)Arrays.fill(value,(byte)0);}
}
