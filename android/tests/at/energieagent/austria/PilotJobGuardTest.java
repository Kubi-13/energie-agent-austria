package at.energieagent.austria;

/** Host-only Android job lifecycle ownership; no Android callbacks are claimed. */
public final class PilotJobGuardTest {
    private static final String A="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",B="bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static void check(boolean value,String label){if(!value)throw new AssertionError(label);}
    public static void main(String[] args){
        PilotJobGuard<Object> guard=new PilotJobGuard<>();Object value=new Object();int[] callbacks={0};
        check(guard.start("bad",value)==null,"Invalid generation accepted");
        PilotJobGuard.Run<Object> first=guard.start(A,value);check(first!=null&&guard.start(A,value)==null&&guard.start(B,value)==null,"Duplicate run admitted");
        check(guard.begin(first),"Accepted worker not entered");check(guard.stop(first)&&first.cancelled(),"Stop failed");check(guard.start(B,value)==null,"Running cancelled worker released physical slot early");
        guard.finish(first,()->callbacks[0]++);check(callbacks[0]==0&&guard.current()==null,"Stopped run sent terminal callback twice");
        PilotJobGuard.Run<Object> queued=guard.start(A,value);check(guard.stop(queued)&&guard.current()==null&&!guard.begin(queued),"Queued cancelled task retained slot");
        PilotJobGuard.Run<Object> next=guard.start(B,value);check(guard.begin(next),"Replacement not entered");guard.finish(first,()->callbacks[0]++);check(guard.current()==next,"Stale worker completed new run");
        guard.finish(next,()->callbacks[0]++);guard.finish(next,()->callbacks[0]++);check(callbacks[0]==1,"Completion signalled twice");
        PilotJobGuard.Run<Object> destroyed=guard.start(A,value);guard.begin(destroyed);guard.abort(destroyed,()->callbacks[0]++);check(guard.start(B,value)==null,"Destroyed live worker released slot early");guard.abort(destroyed,()->callbacks[0]++);guard.finish(destroyed,()->callbacks[0]++);check(callbacks[0]==2,"Destroy callback duplicated");
        PilotJobGuard.Run<Object> queuedDestroyed=guard.start(A,value);guard.abort(queuedDestroyed,()->callbacks[0]++);check(guard.current()==null&&callbacks[0]==3,"Queued destroy not settled");
        System.out.println("PASS private job guard rejects malformed/duplicate/stale owners, holds physical slots and delivers terminal callback once");
    }
}
