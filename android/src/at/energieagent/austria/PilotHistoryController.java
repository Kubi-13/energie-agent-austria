package at.energieagent.austria;

/** Scheduling seam for the separately identified private pilot. Opening a
 * controller neither grants daily consent nor enables a job. A scheduling failure
 * is compensated by pausing the engine; it never becomes a claimed success. */
final class PilotHistoryController {
    interface Scheduler { void schedule(String generation)throws Exception;void cancel()throws Exception; }
    private static final Object CONTROLS=new Object();
    static Object transactionLock(){return CONTROLS;}
    private final PilotHistory history;
    private final Scheduler scheduler;
    private boolean uncertain;
    PilotHistoryController(PilotHistory history,Scheduler scheduler) {
        if(history==null||scheduler==null)throw new IllegalArgumentException("pilot-history-dependency");this.history=history;this.scheduler=scheduler;
    }
    PilotHistory.State enable(String meter,boolean confirmed)throws Exception {synchronized(CONTROLS){
        if(!confirmed)throw new PilotHistory.Failure("confirmation-required");
        PilotHistory.State enabled=history.enable(meter,true);
        try {scheduler.schedule(enabled.generation);uncertain=false;return enabled;}
        catch(Exception error){uncertain=true;try{history.pause(meter);}catch(Exception ignored){}try{scheduler.cancel();}catch(Exception ignored){}throw new PilotHistory.Failure("history-schedule-unavailable");}
    }}
    void pause(String meter)throws Exception {synchronized(CONTROLS){
        if(meter==null||!meter.matches(WienerNetzeRealData.METER))throw new PilotHistory.Failure("invalid-history-data");
        Exception failure=null;try{history.pause(meter);}catch(Exception error){failure=error;}
        if(failure instanceof PilotHistory.Failure&&"history-meter-mismatch".equals(((PilotHistory.Failure)failure).code()))throw failure;
        try{scheduler.cancel();}catch(Exception error){if(failure==null)failure=error;}
        uncertain=failure!=null;if(uncertain)throw new PilotHistory.Failure("history-schedule-unavailable");
    }}
    void clear()throws Exception {synchronized(CONTROLS){
        Exception failure=null;try{history.clear();}catch(Exception error){failure=error;}
        try{scheduler.cancel();}catch(Exception error){if(failure==null)failure=error;}
        uncertain=failure!=null;if(uncertain)throw new PilotHistory.Failure("history-storage-unavailable");
    }}
    void reconcile()throws Exception {synchronized(CONTROLS){
        try {PilotHistory.State state=history.state();if(state==null||!state.enabled)scheduler.cancel();else scheduler.schedule(state.generation);uncertain=false;}
        catch(Exception error){uncertain=true;try{scheduler.cancel();}catch(Exception ignored){}throw new PilotHistory.Failure("history-schedule-unavailable");}
    }}
    boolean runJob(String generation,boolean online,PilotHistory.Cancellation cancellation)throws Exception {
        synchronized(CONTROLS){if(uncertain||cancellation==null||cancellation.cancelled())return false;PilotHistory.State state=history.state();if(state==null||!state.enabled||!state.generation.equals(generation))return false;}
        return history.runGeneration(generation,online,cancellation);
    }
    boolean retryAllowed(String generation)throws Exception {synchronized(CONTROLS){PilotHistory.State state=history.state();return !uncertain&&state!=null&&state.enabled&&state.generation.equals(generation);}}
}
