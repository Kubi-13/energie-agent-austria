package at.energieagent.austria;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/** Fixed-scope run ownership; execution is supplied by one serial service worker. */
final class ExampleJobRuns<T> {
    static int queueCapacity(){return ExampleScenario.values().length;}
    static boolean retryBusy(ExampleScenario scenario,ExampleHistory.State state,String generation,boolean cancelled){
        return !cancelled&&scenario!=null&&state!=null&&state.enabled&&scenario.accepts(state.meterId)
            &&generation!=null&&generation.matches("[0-9a-f]{32}")&&generation.equals(state.generation);
    }
    static final class Run<T> {
        final ExampleScenario scenario;
        final String generation;
        final T value;
        private volatile boolean cancelled;
        private String terminal;
        private Run(ExampleScenario scenario,String generation,T value){this.scenario=scenario;this.generation=generation;this.value=value;}
        boolean cancelled(){return cancelled;}
    }
    private final Map<ExampleScenario,Run<T>> pending=new EnumMap<>(ExampleScenario.class);
    synchronized Run<T> start(ExampleScenario scenario,String generation,T value){
        if(scenario==null||generation==null||!generation.matches("[0-9a-f]{32}")||value==null)throw new IllegalArgumentException("invalid-example-job-run");
        if(pending.containsKey(scenario))return null;
        Run<T> run=new Run<>(scenario,generation,value);pending.put(scenario,run);return run;
    }
    synchronized boolean active(Run<T> run){return run!=null&&!run.cancelled&&run.terminal==null&&pending.get(run.scenario)==run;}
    synchronized boolean complete(Run<T> run){
        if(!active(run))return false;
        pending.remove(run.scenario);run.terminal="completed";return true;
    }
    synchronized Run<T> stop(ExampleScenario scenario,String generation){
        Run<T> run=pending.get(scenario);
        if(run==null||!run.generation.equals(generation))return null;
        pending.remove(scenario);run.cancelled=true;run.terminal="stopped";return run;
    }
    synchronized List<Run<T>> destroy(){
        List<Run<T>> result=new ArrayList<>(pending.values());pending.clear();
        for(Run<T> run:result){run.cancelled=true;run.terminal="destroyed";}
        return result;
    }
    synchronized int size(){return pending.size();}
}
