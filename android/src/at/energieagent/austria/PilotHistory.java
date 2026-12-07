package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** REAL-only history domain. The injected source must return validated real days.
 * Neither credentials nor provider URLs are part of state, snapshot or persistence.
 * App-process controllers share a bounded profile lock; Android services must run
 * in this same private app process. This does not claim interprocess file locking. */
final class PilotHistory implements AutoCloseable {
    static final int MAX_RETENTION_DAYS=30, MAX_CATCH_UP=7;
    static final long MIN_RETRY_MS=900_000L, MAX_RETRY_MS=21_600_000L, PERIOD_MS=86_400_000L;
    private static final long MAX_TIME=4_102_444_800_000L, QUARTER=900_000L;
    private static final ZoneId VIENNA=ZoneId.of("Europe/Vienna");
    private static final class Gate { long revision;boolean uncertain,running; }
    private static final Map<String,Gate> LOCKS=new HashMap<>();
    private static Gate profileGate(String profile){
        if(profile==null||!profile.matches("[0-9a-f]{32}"))throw new IllegalArgumentException("pilot-history-profile");
        synchronized(LOCKS){if(!LOCKS.containsKey(profile)&&LOCKS.size()>=32)throw new IllegalStateException("pilot-history-capacity");return LOCKS.computeIfAbsent(profile,k->new Gate());}
    }
    static Object archiveLock(String profile){return profileGate(profile);}
    static long archiveRevision(String profile){Gate gate=profileGate(profile);synchronized(gate){return gate.revision;}}
    private final String profile;
    private final int maximumRetention;
    private final Store store;
    private final Source source;
    private final Clock clock;
    private final Gate lock;
    private boolean closed;
    interface Store { State read()throws Exception;void write(State value)throws Exception;void remove()throws Exception; }
    interface Source {
        Map<String,Object> read(String meter,LocalDate date)throws Exception;
        default void cancel(){}
        // Unknown failures must not repeatedly submit a possibly wrong secret.
        default boolean isRetryable(Exception error){return false;}
    }
    interface Clock { long nowMillis(); }
    interface Cancellation { boolean cancelled(); }
    static final class Failure extends Exception {
        private final String code;
        Failure(String code){super(code);this.code=code;}
        String code(){return code;}
    }
    static final class State {
        final String profile,meterId,generation,status;
        final int retentionDays,failureCount;
        final boolean enabled;
        final Long lastAttemptAt,lastSuccessAt,nextAttemptAt;
        final List<Map<String,Object>> days;
        private State(String profile,String meter,int retention,boolean enabled,String generation,String status,
                List<Map<String,Object>> days,Long attempt,Long success,Long next,int failures) {
            this.profile=profile;this.meterId=meter;this.retentionDays=retention;this.enabled=enabled;this.generation=generation;this.status=status;
            this.days=freezeDays(days);this.lastAttemptAt=attempt;this.lastSuccessAt=success;this.nextAttemptAt=next;this.failureCount=failures;
        }
        Map<String,Object> toMap(){return map("version",1,"mode","real","profile",profile,"meterId",meterId,"retentionDays",retentionDays,
            "enabled",enabled,"generation",generation,"status",status,"days",copy(days),"lastAttemptAt",lastAttemptAt,"lastSuccessAt",lastSuccessAt,"nextAttemptAt",nextAttemptAt,"failureCount",failureCount);}
    }
    PilotHistory(String profile,Store store,Source source,Clock clock,int maximumRetention) {
        if(profile==null||!profile.matches("[0-9a-f]{32}")||store==null||source==null||clock==null||maximumRetention<1||maximumRetention>MAX_RETENTION_DAYS)throw new IllegalArgumentException("pilot-history-dependency");
        this.profile=profile;this.store=store;this.source=source;this.clock=clock;this.maximumRetention=maximumRetention;
        this.lock=profileGate(profile);
    }
    private static Failure invalid(){return new Failure("invalid-history-data");}
    private static String meter(String value)throws Failure{if(value==null||!value.matches(WienerNetzeRealData.METER))throw invalid();return value;}
    private static boolean cancelled(Cancellation scope){try{return scope!=null&&scope.cancelled();}catch(Exception error){return true;}}
    private void check(Cancellation scope)throws Failure{if(closed||lock.uncertain||cancelled(scope))throw new Failure("request-cancelled");}
    private long now()throws Failure{try{long n=clock.nowMillis();if(n<0||n>MAX_TIME)throw new Failure("clock-error");return n;}catch(Failure e){throw e;}catch(Exception e){throw new Failure("clock-error");}}
    private static String generation(){byte[] bytes=new byte[16];new SecureRandom().nextBytes(bytes);StringBuilder b=new StringBuilder();for(byte value:bytes)b.append(String.format(java.util.Locale.ROOT,"%02x",value&255));Arrays.fill(bytes,(byte)0);return b.toString();}
    private void advance()throws Failure{if(lock.revision==Long.MAX_VALUE){closed=true;throw new Failure("request-cancelled");}lock.revision++;}
    private static LocalDate today(long at){return Instant.ofEpochMilli(at).atZone(VIENNA).toLocalDate();}
    private static Map<String,Object> map(Object... values){Map<String,Object> out=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)out.put((String)values[i],values[i+1]);return out;}
    @SuppressWarnings("unchecked")private static Object copy(Object value){if(value instanceof Map){Map<String,Object> r=new LinkedHashMap<>();for(Map.Entry<?,?> e:((Map<?,?>)value).entrySet())r.put((String)e.getKey(),copy(e.getValue()));return r;}if(value instanceof List){List<Object> r=new ArrayList<>();for(Object o:(List<?>)value)r.add(copy(o));return r;}return value;}
    @SuppressWarnings("unchecked")private static Object freeze(Object value){if(value instanceof Map){Map<String,Object> r=new LinkedHashMap<>();for(Map.Entry<?,?> e:((Map<?,?>)value).entrySet())r.put((String)e.getKey(),freeze(e.getValue()));return Collections.unmodifiableMap(r);}if(value instanceof List){List<Object> r=new ArrayList<>();for(Object o:(List<?>)value)r.add(freeze(o));return Collections.unmodifiableList(r);}return value;}
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> freezeDays(List<Map<String,Object>> days){return(List<Map<String,Object>>)freeze(days);}
    private static long integer(Object value,long min,long max)throws Failure{if(!(value instanceof Number))throw invalid();double d=((Number)value).doubleValue();long n=((Number)value).longValue();if(!Double.isFinite(d)||d!=n||n<min||n>max)throw invalid();return n;}
    static Map<String,Object> validateDay(Object raw,LocalDate expected)throws Failure {
        if(!(raw instanceof Map))throw invalid();Map<?,?> data=(Map<?,?>)raw;
        Set<String> names=new HashSet<>(Arrays.asList("date","timeZone","start","end","expectedIntervals","intervals","receivedIntervals","missingIntervals","complete","demo"));
        if(!data.keySet().equals(names)||!(data.get("date") instanceof String)||!Boolean.FALSE.equals(data.get("demo"))||!"Europe/Vienna".equals(data.get("timeZone")))throw invalid();
        LocalDate date;try{date=LocalDate.parse((String)data.get("date"));}catch(Exception error){throw invalid();}
        if(date.getYear()<2000||date.getYear()>2099||!date.toString().equals(data.get("date"))||expected!=null&&!date.equals(expected))throw invalid();
        long start=date.atStartOfDay(VIENNA).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();int count=(int)((end-start)/QUARTER);
        if(!Arrays.asList(92,96,100).contains(count)||integer(data.get("start"),0,MAX_TIME)!=start||integer(data.get("end"),0,MAX_TIME)!=end||integer(data.get("expectedIntervals"),92,100)!=count||!(data.get("intervals") instanceof List))throw invalid();
        List<?> rawRows=(List<?>)data.get("intervals");if(rawRows.size()>100)throw invalid();TreeMap<Long,Map<String,Object>> rows=new TreeMap<>();
        for(Object value:rawRows) {
            if(!(value instanceof Map))throw invalid();Map<?,?> row=(Map<?,?>)value;if(!row.keySet().equals(new HashSet<>(Arrays.asList("start","end","kwh","quality"))))throw invalid();
            long begin=integer(row.get("start"),0,MAX_TIME),finish=integer(row.get("end"),0,MAX_TIME);Object amount=row.get("kwh"),quality=row.get("quality");
            if(!(amount instanceof Number))throw invalid();double energy=((Number)amount).doubleValue();
            if(begin<start||begin>=end||(begin-start)%QUARTER!=0||finish!=begin+QUARTER||!Double.isFinite(energy)||energy<0||energy>100_000||!Arrays.asList("measured","substitute","provisional","unknown").contains(quality)||rows.containsKey(begin))throw invalid();
            rows.put(begin,map("start",begin,"end",finish,"kwh",energy==0?0.0:energy,"quality",quality));
        }
        if(integer(data.get("receivedIntervals"),0,100)!=rows.size()||integer(data.get("missingIntervals"),0,100)!=count-rows.size()||!Boolean.valueOf(rows.size()==count).equals(data.get("complete")))throw invalid();
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",count,"intervals",new ArrayList<>(rows.values()),"receivedIntervals",rows.size(),"missingIntervals",count-rows.size(),"complete",rows.size()==count,"demo",false);
    }
    private State load(long at,Cancellation scope)throws Exception {
        check(scope);State state=store.read();check(scope);if(state==null)return null;
        State validated=decode(encode(state));if(!profile.equals(validated.profile))throw new Failure("history-profile-mismatch");
        if(validated.lastAttemptAt!=null&&validated.lastAttemptAt>at||validated.lastSuccessAt!=null&&validated.lastSuccessAt>at)throw new Failure("clock-error");
        State pruned=prune(validated,at);if(!pruned.toMap().equals(validated.toMap())){check(scope);store.write(pruned);check(scope);}return pruned;
    }
    private State prune(State state,long at)throws Failure {
        int retention=Math.min(state.retentionDays,maximumRetention);List<Map<String,Object>> days=new ArrayList<>();
        for(Map<String,Object> day:state.days){long age=ChronoUnit.DAYS.between(LocalDate.parse((String)day.get("date")),today(at));if(age<1)throw new Failure("clock-error");if(age<=retention)days.add(day);}
        return new State(profile,state.meterId,retention,state.enabled,state.generation,state.status,days,state.lastAttemptAt,state.lastSuccessAt,state.nextAttemptAt,state.failureCount);
    }
    State state()throws Exception{synchronized(lock){return load(now(),null);}}
    State bind(String selected,boolean confirmed)throws Exception {
        meter(selected);if(!confirmed)throw new Failure("confirmation-required");synchronized(lock){check(null);State current=load(now(),null);
            if(current!=null){if(!current.meterId.equals(selected))throw new Failure("history-meter-mismatch");return current;}
            advance();State next=new State(profile,selected,maximumRetention,false,generation(),"paused",new ArrayList<>(),null,null,null,0);store.write(next);return next;}
    }
    private State scope(String selected,long at,Cancellation cancellation)throws Exception {State state=load(at,cancellation);if(state==null)throw new Failure("confirmation-required");if(!state.meterId.equals(meter(selected)))throw new Failure("history-meter-mismatch");return state;}
    State enable(String selected,boolean confirmed)throws Exception {
        if(!confirmed)throw new Failure("confirmation-required");synchronized(lock){State state=scope(selected,now(),null);advance();State next=new State(profile,state.meterId,state.retentionDays,true,generation(),"waiting",state.days,state.lastAttemptAt,state.lastSuccessAt,now(),0);store.write(next);return next;}
    }
    State pause(String selected)throws Exception {
        boolean attempted=false;
        try {
            synchronized(lock){check(null);State state=scope(selected,now(),null);advance();attempted=true;State next=new State(profile,state.meterId,state.retentionDays,false,generation(),"paused",state.days,state.lastAttemptAt,state.lastSuccessAt,null,state.failureCount);
                try{store.write(next);return next;}catch(Exception error){lock.uncertain=true;throw new Failure("history-storage-unavailable");}}
        }finally{if(attempted)try{source.cancel();}catch(Exception ignored){}}
    }
    void clear()throws Exception {
        try {
            synchronized(lock){if(closed)throw new Failure("request-cancelled");advance();lock.uncertain=true;
                try{store.remove();if(store.read()!=null)throw new Failure("history-storage-unavailable");lock.uncertain=false;}catch(Exception error){throw new Failure("history-storage-unavailable");}}
        }finally{try{source.cancel();}catch(Exception ignored){}}
    }
    void acceptDay(String selected,Map<String,Object> raw,Cancellation cancellation)throws Exception {
        final long expected;final String generation;
        synchronized(lock){State state=scope(selected,now(),cancellation);expected=lock.revision;generation=state.generation;}
        Map<String,Object> day=validateDay(raw,null);
        synchronized(lock){if(lock.revision!=expected)throw new Failure("request-cancelled");State state=scope(selected,now(),cancellation);if(!generation.equals(state.generation))throw new Failure("request-cancelled");commitDay(state,day,now(),cancellation);}
    }
    private State commitDay(State current,Map<String,Object> day,long at,Cancellation cancellation)throws Exception {
        long age=ChronoUnit.DAYS.between(LocalDate.parse((String)day.get("date")),today(at));if(age<1||age>current.retentionDays)throw new Failure("history-period-outside-retention");
        TreeMap<String,Map<String,Object>> byDate=new TreeMap<>(Collections.reverseOrder());for(Map<String,Object> existing:current.days)byDate.put((String)existing.get("date"),existing);byDate.put((String)day.get("date"),day);
        State next=new State(profile,current.meterId,current.retentionDays,current.enabled,current.generation,current.status,new ArrayList<>(byDate.values()),current.lastAttemptAt,current.lastSuccessAt,current.nextAttemptAt,current.failureCount);
        check(cancellation);store.write(next);check(cancellation);return next;
    }
    boolean runGeneration(String requested,boolean online,Cancellation cancellation)throws Exception {
        final long expected;final String selected;final List<LocalDate> wanted=new ArrayList<>();
        synchronized(lock){check(cancellation);if(lock.running)throw new Failure("read-in-progress");State state=load(now(),cancellation);
            if(state==null||!state.enabled||!state.generation.equals(requested))return false;if(state.nextAttemptAt!=null&&state.nextAttemptAt>now())return false;
            if(!online){writeStatus(state,"offline",now(),false);return false;}lock.running=true;expected=lock.revision;selected=state.meterId;
            Set<String> complete=new HashSet<>();for(Map<String,Object> day:state.days)if(Boolean.TRUE.equals(day.get("complete")))complete.add((String)day.get("date"));
            LocalDate yesterday=today(now()).minusDays(1);for(int i=0;i<Math.min(MAX_CATCH_UP,state.retentionDays);i++){LocalDate day=yesterday.minusDays(i);if(i<3||!complete.contains(day.toString()))wanted.add(day);}}
        try {
            for(LocalDate date:wanted){
                synchronized(lock){requireRun(requested,expected,selected,cancellation);}
                Map<String,Object> day=validateDay(source.read(selected,date),date);
                synchronized(lock){State current=requireRun(requested,expected,selected,cancellation);commitDay(current,day,now(),cancellation);}
            }
            synchronized(lock){State current=requireRun(requested,expected,selected,cancellation);writeStatus(current,"updated",now(),true);return true;}
        }catch(Exception error){
            boolean retryable=false;try{retryable=source.isRetryable(error);}catch(Exception ignored){}
            synchronized(lock){if(!closed&&!lock.uncertain&&lock.revision==expected&&!cancelled(cancellation)){
                State current=load(now(),cancellation);
                if(current!=null&&current.enabled&&current.generation.equals(requested)){
                    if(retryable)writeStatus(current,"retry",now(),false);
                    else {advance();State paused=new State(profile,current.meterId,current.retentionDays,false,generation(),"paused",current.days,now(),current.lastSuccessAt,null,Math.min(20,current.failureCount+1));
                        try{store.write(paused);}catch(Exception persistence){lock.uncertain=true;throw new Failure("history-storage-unavailable");}}
                }
            }}
            if(error instanceof Failure)throw error;throw new Failure(retryable?"provider-read-failed":"provider-read-refused");
        }finally{synchronized(lock){lock.running=false;}}
    }
    private State requireRun(String generation,long expected,String selected,Cancellation scope)throws Exception {
        if(lock.revision!=expected)throw new Failure("request-cancelled");State current=scope(selected,now(),scope);if(!current.enabled||!current.generation.equals(generation))throw new Failure("request-cancelled");return current;
    }
    private void writeStatus(State state,String status,long at,boolean success)throws Exception {
        int failures=success?0:Math.min(20,state.failureCount+1);long delay=success?PERIOD_MS:Math.min(MAX_RETRY_MS,MIN_RETRY_MS*(1L<<Math.min(5,failures-1)));
        Long successAt=success?Long.valueOf(at):state.lastSuccessAt;
        State next=new State(profile,state.meterId,state.retentionDays,state.enabled,state.generation,status,state.days,at,successAt,Math.min(MAX_TIME,at+delay),failures);store.write(next);
    }
    Map<String,Object> snapshot(String selected)throws Exception{synchronized(lock){State state=scope(selected,now(),null);Map<String,Object> out=state.toMap();out.remove("generation");out.remove("profile");return out;}}
    Map<String,Object> exportPortable(String selected)throws Exception {
        synchronized(lock){State state=scope(selected,now(),null);return map("version",1,"mode","real","meterId",state.meterId,"retentionDays",state.retentionDays,"days",copy(state.days));}
    }
    static Map<String,Object> archivePortable(State state)throws Exception {
        if(state==null)throw new Failure("archive-no-values");State canonical=decode(encode(state));
        return map("version",1,"mode","real","meterId",canonical.meterId,"retentionDays",canonical.retentionDays,"days",copy(canonical.days));
    }
    /** Local retention maintenance without a Source, token or daily-consent change. */
    static State archiveRead(String profile,Store store,long at,int cap)throws Exception {
        Gate gate=profileGate(profile);synchronized(gate){
            if(gate.uncertain)throw new Failure("history-storage-unavailable");if(at<0||at>MAX_TIME||cap<1||cap>MAX_RETENTION_DAYS)throw new Failure("clock-error");
            State read=store.read();if(read==null)return null;State state=decode(encode(read));if(!profile.equals(state.profile))throw new Failure("history-profile-mismatch");
            if(state.lastAttemptAt!=null&&state.lastAttemptAt>at||state.lastSuccessAt!=null&&state.lastSuccessAt>at)throw new Failure("clock-error");
            int retention=Math.min(cap,state.retentionDays);List<Map<String,Object>> days=new ArrayList<>();
            for(Map<String,Object> day:state.days){long age=ChronoUnit.DAYS.between(LocalDate.parse((String)day.get("date")),today(at));if(age<1)throw new Failure("clock-error");if(age<=retention)days.add(day);}
            State pruned=new State(profile,state.meterId,retention,state.enabled,state.generation,state.status,days,state.lastAttemptAt,state.lastSuccessAt,state.nextAttemptAt,state.failureCount);
            if(!pruned.toMap().equals(state.toMap()))store.write(pruned);return pruned;
        }
    }
    static State archiveValidate(String profile,Map<String,Object> portable,long at,int cap)throws Exception {
        profileGate(profile);if(at<0||at>MAX_TIME||cap<1||cap>MAX_RETENTION_DAYS)throw new Failure("clock-error");
        if(portable==null||!portable.keySet().equals(new HashSet<>(Arrays.asList("version","mode","meterId","retentionDays","days")))||integer(portable.get("version"),1,1)!=1||!"real".equals(portable.get("mode"))||!(portable.get("meterId") instanceof String)||!(portable.get("days") instanceof List))throw invalid();
        String meter=meter((String)portable.get("meterId"));int retention=Math.min(cap,(int)integer(portable.get("retentionDays"),1,MAX_RETENTION_DAYS));List<?> raw=(List<?>)portable.get("days");if(raw.isEmpty()||raw.size()>MAX_RETENTION_DAYS)throw new Failure("archive-no-values");
        TreeMap<String,Map<String,Object>> days=new TreeMap<>(Collections.reverseOrder());
        for(Object value:raw){Map<String,Object> day=validateDay(value,null);String date=(String)day.get("date");long age=ChronoUnit.DAYS.between(LocalDate.parse(date),today(at));if(age<1)throw new Failure("archive-future-values");if(age>retention)throw new Failure("archive-expired-values");if(days.put(date,day)!=null)throw invalid();}
        return new State(profile,meter,retention,false,generation(),"paused",new ArrayList<>(days.values()),null,null,null,0);
    }
    static State archiveWriteEmpty(String profile,Store store,State proposed,long expectedRevision,Cancellation scope)throws Exception {
        Gate gate=profileGate(profile);synchronized(gate){
            if(gate.uncertain||gate.running)throw new Failure("archive-target-busy");if(gate.revision!=expectedRevision||cancelled(scope))throw new Failure("archive-plan-changed");
            if(store.read()!=null)throw new Failure("archive-target-not-empty");
            if(proposed==null||!profile.equals(proposed.profile)||proposed.enabled||!"paused".equals(proposed.status)||proposed.nextAttemptAt!=null)throw invalid();
            State verified=decode(encode(proposed));if(cancelled(scope)||gate.revision==Long.MAX_VALUE)throw new Failure("archive-plan-changed");gate.revision++;
            // Once this confirmed commit begins, lifecycle cancellation must not
            // claim an unchanged destination. Verify the complete write instead.
            try{store.write(verified);State saved=store.read();if(saved==null||!saved.toMap().equals(verified.toMap()))throw new Failure("archive-restore-unconfirmed");return saved;}
            catch(Exception error){gate.uncertain=true;throw new Failure("archive-restore-unconfirmed");}
        }
    }
    State restorePortable(Map<String,Object> portable,String confirmedMeter,boolean confirmed)throws Exception {
        if(!confirmed)throw new Failure("confirmation-required");meter(confirmedMeter);
        if(portable==null||!portable.keySet().equals(new HashSet<>(Arrays.asList("version","mode","meterId","retentionDays","days")))||integer(portable.get("version"),1,1)!=1||!"real".equals(portable.get("mode"))||!confirmedMeter.equals(portable.get("meterId"))||!(portable.get("days") instanceof List))throw invalid();
        int retention=(int)integer(portable.get("retentionDays"),1,MAX_RETENTION_DAYS);retention=Math.min(retention,maximumRetention);List<?> raw=(List<?>)portable.get("days");if(raw.size()>MAX_RETENTION_DAYS)throw invalid();
        TreeMap<String,Map<String,Object>> unique=new TreeMap<>(Collections.reverseOrder());
        for(Object value:raw){Map<String,Object> day=validateDay(value,null);String date=(String)day.get("date");if(unique.put(date,day)!=null)throw invalid();}
        synchronized(lock){check(null);long at=now();State imported=prune(new State(profile,confirmedMeter,retention,false,generation(),"paused",new ArrayList<>(unique.values()),null,null,null,0),at);State current=load(at,null);
            if(current!=null){if(!confirmedMeter.equals(current.meterId))throw new Failure("history-meter-mismatch");if(!current.days.equals(imported.days)||current.retentionDays!=imported.retentionDays)throw new Failure("history-restore-conflict");return current;}
            advance();store.write(imported);return imported;
        }
    }
    @Override public void close(){synchronized(lock){closed=true;}try{source.cancel();}catch(Exception ignored){}}

    // Strict small binary schema within the authenticated EncryptedStore envelope.
    // It is not a Java serialization stream and cannot instantiate arbitrary classes.
    static String encode(State value)throws Exception {
        if(value==null)throw invalid();ByteArrayOutputStream buffer=new ByteArrayOutputStream();
        try(DataOutputStream out=new DataOutputStream(buffer)){
            out.writeInt(1);out.writeUTF("real");out.writeUTF(value.profile);out.writeUTF(value.meterId);out.writeInt(value.retentionDays);out.writeBoolean(value.enabled);out.writeUTF(value.generation);out.writeUTF(value.status);
            nullable(out,value.lastAttemptAt);nullable(out,value.lastSuccessAt);nullable(out,value.nextAttemptAt);out.writeInt(value.failureCount);out.writeInt(value.days.size());
            for(Map<String,Object> raw:value.days){Map<String,Object> day=validateDay(raw,null);out.writeUTF((String)day.get("date"));List<?> rows=(List<?>)day.get("intervals");out.writeInt(rows.size());for(Object row:rows){Map<?,?> entry=(Map<?,?>)row;out.writeLong(((Number)entry.get("start")).longValue());out.writeDouble(((Number)entry.get("kwh")).doubleValue());out.writeUTF((String)entry.get("quality"));}}
        }
        byte[] bytes=buffer.toByteArray();try{if(bytes.length>600_000)throw invalid();return Base64.getEncoder().encodeToString(bytes);}finally{Arrays.fill(bytes,(byte)0);}
    }
    static State decode(String encoded)throws Exception {
        if(encoded==null)return null;if(encoded.length()<1||encoded.length()>800_000)throw invalid();byte[] bytes;
        try{bytes=Base64.getDecoder().decode(encoded);}catch(Exception error){throw invalid();}
        try(DataInputStream in=new DataInputStream(new ByteArrayInputStream(bytes))){
            if(in.readInt()!=1||!"real".equals(in.readUTF()))throw invalid();String profile=in.readUTF(),meter=meter(in.readUTF());if(!profile.matches("[0-9a-f]{32}"))throw invalid();
            int retention=in.readInt();boolean enabled=in.readBoolean();String generation=in.readUTF(),status=in.readUTF();
            if(retention<1||retention>MAX_RETENTION_DAYS||!generation.matches("[0-9a-f]{32}")||!Arrays.asList("paused","waiting","updated","offline","retry").contains(status)||enabled=="paused".equals(status))throw invalid();
            Long attempt=nullable(in),success=nullable(in),next=nullable(in);int failures=in.readInt(),count=in.readInt();
            if(failures<0||failures>20||count<0||count>MAX_RETENTION_DAYS||!enabled&&next!=null||success!=null&&(attempt==null||success>attempt))throw invalid();
            List<Map<String,Object>> days=new ArrayList<>();Set<String> seen=new HashSet<>();
            for(int i=0;i<count;i++){
                String dateText=in.readUTF();LocalDate date=LocalDate.parse(dateText);int rows=in.readInt();if(rows<0||rows>100||!seen.add(dateText))throw invalid();long start=date.atStartOfDay(VIENNA).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();int expected=(int)((end-start)/QUARTER);List<Map<String,Object>> values=new ArrayList<>();
                for(int r=0;r<rows;r++){long begin=in.readLong();double kwh=in.readDouble();String quality=in.readUTF();values.add(map("start",begin,"end",begin+QUARTER,"kwh",kwh,"quality",quality));}
                days.add(validateDay(map("date",dateText,"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",expected,"intervals",values,"receivedIntervals",rows,"missingIntervals",expected-rows,"complete",rows==expected,"demo",false),date));
            }
            if(in.read()!=-1)throw invalid();days.sort((a,b)->((String)b.get("date")).compareTo((String)a.get("date")));return new State(profile,meter,retention,enabled,generation,status,days,attempt,success,next,failures);
        }catch(Failure error){throw error;}catch(Exception error){throw invalid();}finally{Arrays.fill(bytes,(byte)0);}
    }
    private static void nullable(DataOutputStream out,Long value)throws Exception {out.writeBoolean(value!=null);if(value!=null){if(value<0||value>MAX_TIME)throw invalid();out.writeLong(value);}}
    private static Long nullable(DataInputStream in)throws Exception {if(!in.readBoolean())return null;long value=in.readLong();if(value<0||value>MAX_TIME)throw invalid();return value;}
}
