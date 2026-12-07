package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

/** Local history-only archive transactions. This never constructs a provider,
 * login decoder, Source or job. Restoring needs a still-empty destination and
 * explicit full-meter confirmation. No partial expiry import is performed. */
final class PilotArchiveCore implements AutoCloseable {
    interface EmptyTarget {void requireEmpty()throws Exception;}
    interface Clock {long nowMillis();}
    static final class Plan {
        final String meter,fromDate,toDate;final int dayCount,retentionDays;
        private final PilotArchiveCore owner;private final long ownerGeneration,historyRevision;
        private final PilotHistory.State state;
        Plan(PilotArchiveCore owner,long ownerGeneration,long historyRevision,PilotHistory.State state){
            this.owner=owner;this.ownerGeneration=ownerGeneration;this.historyRevision=historyRevision;this.state=state;meter=state.meterId;dayCount=state.days.size();retentionDays=state.retentionDays;
            fromDate=(String)state.days.get(dayCount-1).get("date");toDate=(String)state.days.get(0).get("date");
        }
    }
    private final String profile;private final PilotHistory.Store store;private final EmptyTarget destination;private final Clock clock;private final int retention;
    private final AtomicLong generation=new AtomicLong();private volatile boolean closed;
    PilotArchiveCore(String profile,PilotHistory.Store store,EmptyTarget destination,Clock clock,int retention){
        if(profile==null||!profile.matches("[0-9a-f]{32}")||store==null||destination==null||clock==null||retention<1||retention>30)throw new IllegalArgumentException("archive-dependency");this.profile=profile;this.store=store;this.destination=destination;this.clock=clock;this.retention=retention;
    }
    private void check(long expected)throws PilotHistory.Failure{if(closed||generation.get()!=expected)throw new PilotHistory.Failure("archive-cancelled");}
    Map<String,Object> snapshot()throws Exception{
        long expected=generation.get();check(expected);synchronized(PilotHistoryController.transactionLock()){
            PilotHistory.State state=PilotHistory.archiveRead(profile,store,clock.nowMillis(),retention);check(expected);return PilotHistory.archivePortable(state);
        }
    }
    long validUntil(Map<String,Object> portable)throws Exception {
        check(generation.get());
        PilotHistory.State state=PilotHistory.archiveValidate(profile,portable,clock.nowMillis(),retention);LocalDate oldest=LocalDate.parse((String)state.days.get(state.days.size()-1).get("date"));
        return oldest.plusDays(state.retentionDays+1L).atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();
    }
    Plan plan(Map<String,Object> portable)throws Exception {
        long expected=generation.get();check(expected);synchronized(PilotHistoryController.transactionLock()){synchronized(PilotHistory.archiveLock(profile)){
            check(expected);destination.requireEmpty();if(store.read()!=null)throw new PilotHistory.Failure("archive-target-not-empty");
            PilotHistory.State validated=PilotHistory.archiveValidate(profile,portable,clock.nowMillis(),retention);check(expected);return new Plan(this,expected,PilotHistory.archiveRevision(profile),validated);
        }}
    }
    PilotHistory.State restore(Plan plan,String fullMeter,boolean confirmed)throws Exception {
        if(!confirmed)throw new PilotHistory.Failure("confirmation-required");
        if(plan==null||plan.owner!=this||!plan.meter.equals(fullMeter))throw new PilotHistory.Failure("archive-wrong-confirmation");check(plan.ownerGeneration);
        synchronized(PilotHistoryController.transactionLock()){synchronized(PilotHistory.archiveLock(profile)){
            check(plan.ownerGeneration);destination.requireEmpty();
            PilotHistory.State fresh=PilotHistory.archiveValidate(profile,PilotHistory.archivePortable(plan.state),clock.nowMillis(),retention);
            check(plan.ownerGeneration);PilotHistory.State result=PilotHistory.archiveWriteEmpty(profile,store,fresh,plan.historyRevision,()->closed||generation.get()!=plan.ownerGeneration);generation.incrementAndGet();return result;
        }}
    }
    @Override public void close(){closed=true;generation.incrementAndGet();}
}
