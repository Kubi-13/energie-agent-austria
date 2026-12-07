package at.energieagent.austria;

/** One physical private-pilot run in the app process, including stopped workers
 * until they actually exit. Terminal callbacks are serialized against stop. */
final class PilotJobGuard<T> {
    interface Signal { void complete(); }
    static final class Run<T> {
        final String generation;final T value;private volatile boolean cancelled;private boolean started,settled;
        Run(String generation,T value){this.generation=generation;this.value=value;}
        boolean cancelled(){return cancelled;}
    }
    private Run<T> current;
    synchronized Run<T> start(String generation,T value){
        if(generation==null||!generation.matches("[0-9a-f]{32}")||value==null||current!=null)return null;
        return current=new Run<>(generation,value);
    }
    synchronized boolean begin(Run<T> run){if(current!=run||run.cancelled||run.settled)return false;run.started=true;return true;}
    synchronized Run<T> current(){return current;}
    synchronized boolean active(Run<T> run){return current==run&&!run.cancelled&&!run.settled;}
    synchronized boolean stop(Run<T> run){
        if(current!=run||run.settled)return false;run.cancelled=true;run.settled=true;if(!run.started)current=null;return true;
    }
    synchronized void abort(Run<T> run,Signal signal){
        if(current!=run)return;run.cancelled=true;
        try{if(!run.settled){run.settled=true;signal.complete();}}
        finally{if(!run.started)current=null;}
    }
    synchronized void finish(Run<T> run,Signal signal){
        if(current!=run)return;
        try{if(!run.settled){run.settled=true;signal.complete();}}
        finally{current=null;}
    }
}
