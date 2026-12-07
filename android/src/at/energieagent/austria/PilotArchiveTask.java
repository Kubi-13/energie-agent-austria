package at.energieagent.austria;

import java.util.concurrent.atomic.AtomicInteger;

/** Owned work buffers are released even if an executor rejects/cancels a task
 * before run(). Running work keeps its buffers until its finally block ends. */
final class PilotArchiveTask implements Runnable {
    private final AtomicInteger state=new AtomicInteger();
    private Runnable work,cleanup;
    private volatile boolean cancelled;
    PilotArchiveTask(Runnable work,Runnable cleanup){if(work==null||cleanup==null)throw new IllegalArgumentException();this.work=work;this.cleanup=cleanup;}
    private void clean(){Runnable release; synchronized(this){work=null;release=cleanup;cleanup=null;}if(release!=null)release.run();}
    @Override public void run(){if(!state.compareAndSet(0,1))return;try{Runnable action;synchronized(this){action=work;}if(action!=null)action.run();}finally{state.set(2);clean();}}
    void cancel(){cancelled=true;if(state.compareAndSet(0,2))clean();}
    boolean cancelledRunning(){return cancelled&&state.get()==1;}
}
