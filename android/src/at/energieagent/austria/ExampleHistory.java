package at.energieagent.austria;

import java.security.SecureRandom;
import java.security.MessageDigest;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.ConcurrentHashMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Durable EXAMPLE-only history rules. No Android, JSON, credentials or network. */
public final class ExampleHistory {
    public static final String FIRST_METER = "AT0010001010012345678901234567890";
    public static final String SECOND_METER = "AT0010001010012345678901234567891";
    public static final int RETENTION_DAYS = 30, MAX_CATCH_UP = 7;
    public static final long MIN_RETRY_MS = 900000L, MAX_RETRY_MS = 21600000L;
    private static final long MAX_TIME = 4102444800000L, QUARTER = 900000L;
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final Object LOCK = new Object();
    private static final Map<ExampleScenario,Object> revisions = new ConcurrentHashMap<>();
    private static final Map<ExampleScenario,String> backupRevisions = new ConcurrentHashMap<>();
    private static Object physicalRun;
    private final Store store;
    private final Source source;
    private final Clock clock;
    private final ExampleScenario scenario;
    private volatile boolean active = true;

    public interface Store { State read() throws Exception; void write(State value) throws Exception; void remove() throws Exception; }
    public interface Source { Map<String,Object> read(String meterId, LocalDate day) throws Exception; }
    public interface Clock { long nowMillis(); }
    public interface Cancellation { boolean cancelled(); }
    public interface BeforeEnable { void schedule(State proposed) throws Exception; }
    public static final class HistoryException extends Exception {
        private final String code;
        private HistoryException(String code) { super("Der Beispielverlauf konnte nicht sicher verarbeitet werden."); this.code = code; }
        public String code() { return code; }
    }
    public static final class State {
        public final boolean enabled;
        public final String generation, meterId, status;
        public final List<Map<String,Object>> pairs;
        public final Long lastAttemptAt, lastSuccessAt, nextAttemptAt;
        public final int failureCount;
        private State(boolean enabled, String generation, String meterId, List<Map<String,Object>> pairs,
                Long attempt, Long success, Long next, int failures, String status) {
            this.enabled=enabled;this.generation=generation;this.meterId=meterId;
            this.pairs=freezePairs(pairs);this.lastAttemptAt=attempt;this.lastSuccessAt=success;this.nextAttemptAt=next;this.failureCount=failures;this.status=status;
        }
        public Map<String,Object> toMap() {
            return map("version",1,"mode","example","enabled",enabled,"generation",generation,"meterId",meterId,
                "pairs",copy(pairs),"lastAttemptAt",lastAttemptAt,"lastSuccessAt",lastSuccessAt,"nextAttemptAt",nextAttemptAt,"failureCount",failureCount,"status",status);
        }
        public static State fromMap(Map<String,Object> value) throws HistoryException {
            try {
                Map<String,Object> data = fields(value, "version", "mode", "enabled", "generation", "meterId", "pairs",
                    "lastAttemptAt", "lastSuccessAt", "nextAttemptAt", "failureCount", "status");
                if (integer(data.get("version"), 1, 1) != 1 || !"example".equals(data.get("mode")) || !(data.get("enabled") instanceof Boolean)) {
                    throw invalid();
                }
                String generation = text(data.get("generation"), 32);
                if (!generation.matches("[0-9a-f]{32}")) {
                    throw invalid();
                }
                String meter = meter(data.get("meterId"));
                String status = text(data.get("status"), 16);
                if (!Arrays.asList("never", "waiting", "offline", "updated", "retry", "paused").contains(status)) {
                    throw invalid();
                }
                boolean enabled = (Boolean) data.get("enabled");
                Long attempt = stamp(data.get("lastAttemptAt"));
                Long success = stamp(data.get("lastSuccessAt"));
                Long next = stamp(data.get("nextAttemptAt"));
                int failures = (int) integer(data.get("failureCount"), 0, 20);
                if ((!enabled && (!Arrays.asList("never", "paused").contains(status) || next != null))
                    || (enabled && Arrays.asList("never", "paused").contains(status)) || (success != null && attempt == null)) {
                    throw invalid();
                }
                List<?> raw = list(data.get("pairs"), 30);
                List<Map<String,Object>> pairs = new ArrayList<>();
                Set<String> seen = new HashSet<>();
                Map<String,Map<String,Object>> canonical = new HashMap<>();
                for (Object item : raw) {
                    Map<String,Object> pair = pair(item, null, true);
                    String date = dateOf(pair);
                    if (!seen.add(date)) {
                        throw invalid();
                    }
                    consistent(canonical, obj(pair.get("day")));
                    if (pair.get("referenceDay") != null) {
                        consistent(canonical, obj(pair.get("referenceDay")));
                    }
                    pairs.add(pair);
                }
                pairs.sort((a,b) -> dateOf(b).compareTo(dateOf(a)));
                return new State(enabled, generation, meter, pairs, attempt, success, next, failures, status);
            } catch (HistoryException error) {
                throw error;
            } catch (Exception error) {
                throw invalid();
            }
        }
    }
    public ExampleHistory(Store store, Source source) { this(store,source,System::currentTimeMillis); }
    public ExampleHistory(Store store, Source source, Clock clock) { this(store,source,clock,ExampleScenario.WIEN); }
    public ExampleHistory(Store store, Source source, Clock clock, ExampleScenario scenario) {
        if(store==null||source==null||clock==null||scenario==null)throw new IllegalArgumentException("Beispielabhängigkeit fehlt.");
        this.store=store;this.source=source;this.clock=clock;this.scenario=scenario;
    }
    public ExampleScenario scenario() { return scenario; }
    public void requireMeterScope(String meterId) throws HistoryException { if (!scenario.accepts(meterId)) throw invalid(); }
    private Object revision() { return revisions.computeIfAbsent(scenario,key->new Object()); }
    private String backupRevision() { return backupRevisions.computeIfAbsent(scenario,key->generation()); }
    private void advanceRevision() { revisions.put(scenario,new Object());backupRevisions.put(scenario,generation()); }
    private static HistoryException invalid(){return new HistoryException("invalid-request");}
    private static String text(Object value,int max)throws HistoryException{if(!(value instanceof String)||((String)value).length()>max)throw invalid();return(String)value;}
    private static String meter(Object value)throws HistoryException{if(!(value instanceof String))throw invalid();try{ExampleScenario.forMeter((String)value);}catch(IllegalArgumentException error){throw invalid();}return(String)value;}
    private static long integer(Object value,long min,long max)throws HistoryException{
        if(!(value instanceof Number))throw invalid();double number=((Number)value).doubleValue();long result=((Number)value).longValue();
        if(!Double.isFinite(number)||number!=result||result<min||result>max)throw invalid();return result;
    }
    private static Long stamp(Object value)throws HistoryException{return value==null?null:integer(value,0,MAX_TIME);}
    private static Map<String,Object> fields(Object value,String...names)throws HistoryException{
        if(value==null||(value.getClass()!=LinkedHashMap.class&&value.getClass()!=HashMap.class))throw invalid();
        Map<?,?> raw=(Map<?,?>)value;if(raw.size()!=names.length)throw invalid();Map<String,Object> result=new LinkedHashMap<>();
        for(String name:names){if(!raw.containsKey(name))throw invalid();result.put(name,raw.get(name));}return result;
    }
    private static List<?> list(Object value,int max)throws HistoryException{if(value==null||value.getClass()!=ArrayList.class||((List<?>)value).size()>max)throw invalid();return(List<?>)value;}
    @SuppressWarnings("unchecked")private static Map<String,Object> obj(Object value){return(Map<String,Object>)value;}
    private static LocalDate calendar(long time){return Instant.ofEpochMilli(time).atZone(VIENNA).toLocalDate();}
    private static String dateOf(Map<String,Object> pair){return(String)obj(pair.get("day")).get("date");}
    private static Map<String,Object> day(Object raw,LocalDate expected)throws HistoryException{
        Map<String,Object> data=fields(raw,"date","timeZone","start","end","expectedIntervals","intervals","receivedIntervals","missingIntervals","complete","demo");
        String date=text(data.get("date"),10);LocalDate parsed;
        try{parsed=LocalDate.parse(date);if(!parsed.toString().equals(date)||parsed.getYear()<1||parsed.getYear()>9999)throw invalid();}catch(Exception error){throw invalid();}
        if(expected!=null&&!expected.equals(parsed)||!"Europe/Vienna".equals(data.get("timeZone"))||!Boolean.TRUE.equals(data.get("demo")))throw invalid();
        long start=parsed.atStartOfDay(VIENNA).toInstant().toEpochMilli(),end=parsed.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        int count=(int)((end-start)/QUARTER);if(!Arrays.asList(92,96,100).contains(count)||integer(data.get("start"),0,MAX_TIME)!=start||integer(data.get("end"),0,MAX_TIME)!=end||integer(data.get("expectedIntervals"),92,100)!=count)throw invalid();
        TreeMap<Long,Map<String,Object>> rows=new TreeMap<>();
        for(Object value:list(data.get("intervals"),100)){
            Map<String,Object> row=fields(value,"start","end","kwh","quality");long begin=integer(row.get("start"),0,MAX_TIME),finish=integer(row.get("end"),0,MAX_TIME);
            Object energy=row.get("kwh");if(!(energy instanceof Number))throw invalid();double kwh=((Number)energy).doubleValue();String quality=text(row.get("quality"),16);
            if(begin<start||begin>=end||(begin-start)%QUARTER!=0||finish!=begin+QUARTER||!Double.isFinite(kwh)||kwh<0||kwh>1000000||!Arrays.asList("measured","substitute","provisional","unknown").contains(quality)||rows.containsKey(begin))throw invalid();
            rows.put(begin,map("start",begin,"end",finish,"kwh",kwh == 0 ? 0.0 : kwh,"quality",quality));
        }
        int received=rows.size(),missing=count-received;if(integer(data.get("receivedIntervals"),0,100)!=received||integer(data.get("missingIntervals"),0,100)!=missing||!(data.get("complete") instanceof Boolean)||!Boolean.valueOf(missing==0).equals(data.get("complete")))throw invalid();
        return map("date",date,"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",count,"intervals",new ArrayList<>(rows.values()),"receivedIntervals",received,"missingIntervals",missing,"complete",missing==0,"demo",true);
    }
    private static Map<String,Object> pair(Object raw,LocalDate expected,boolean nullable)throws HistoryException{
        Map<String,Object> values=fields(raw,"day","referenceDay"),day=day(values.get("day"),expected);Object reference=values.get("referenceDay");
        if(reference==null&&!nullable)throw invalid();return map("day",day,"referenceDay",reference==null?null:day(reference,LocalDate.parse((String)day.get("date")).minusDays(7)));
    }
    private static Map<String,Object> map(Object...fields){Map<String,Object> result=new LinkedHashMap<>();for(int index=0;index<fields.length;index+=2)result.put((String)fields[index],fields[index+1]);return result;}
    @SuppressWarnings("unchecked")private static Object copy(Object value){
        if(value instanceof Map){Map<String,Object> result=new LinkedHashMap<>();for(Map.Entry<?,?> item:((Map<?,?>)value).entrySet())result.put((String)item.getKey(),copy(item.getValue()));return result;}
        if(value instanceof List){List<Object> result=new ArrayList<>();for(Object item:(List<?>)value)result.add(copy(item));return result;}return value;
    }
    @SuppressWarnings("unchecked")private static Object freeze(Object value){
        if(value instanceof Map){Map<String,Object> result=new LinkedHashMap<>();for(Map.Entry<?,?> item:((Map<?,?>)value).entrySet())result.put((String)item.getKey(),freeze(item.getValue()));return Collections.unmodifiableMap(result);}
        if(value instanceof List){List<Object> result=new ArrayList<>();for(Object item:(List<?>)value)result.add(freeze(item));return Collections.unmodifiableList(result);}return value;
    }
    @SuppressWarnings("unchecked")private static List<Map<String,Object>> freezePairs(List<Map<String,Object>> pairs){return(List<Map<String,Object>>)freeze(pairs);}
    private static String generation(){byte[] bytes=new byte[16];new SecureRandom().nextBytes(bytes);StringBuilder out=new StringBuilder(32);for(byte value:bytes)out.append(String.format(java.util.Locale.ROOT,"%02x",value&255));Arrays.fill(bytes,(byte)0);return out.toString();}
    private void check()throws HistoryException{if(!active)throw new HistoryException("request-cancelled");}
    private long now()throws HistoryException{try{long value=clock.nowMillis();if(value<0||value>MAX_TIME)throw new HistoryException("clock-error");return value;}catch(HistoryException error){throw error;}catch(Exception error){throw new HistoryException("clock-error");}}
    private void cancel(Cancellation cancellation)throws HistoryException{check();try{if(cancellation!=null&&cancellation.cancelled())throw new HistoryException("request-cancelled");}catch(HistoryException error){throw error;}catch(Exception error){throw new HistoryException("request-cancelled");}}
    private State load(long time) throws Exception {
        return load(time, null);
    }
    private State load(long time, Cancellation cancellation) throws Exception {
        State value = store.read();
        cancel(cancellation);
        if (value == null) {
            return null;
        }
        State validated = State.fromMap(value.toMap());
        requireMeterScope(validated.meterId);
        if (validated.lastAttemptAt != null && validated.lastAttemptAt > time
            || validated.lastSuccessAt != null && validated.lastSuccessAt > time) {
            throw new HistoryException("clock-error");
        }
        State pruned = prune(validated, time);
        if (!pruned.toMap().equals(validated.toMap())) {
            write(pruned, cancellation);
        }
        return pruned;
    }
    private State prune(State value,long time)throws HistoryException{
        requireMeterScope(value.meterId);
        LocalDate today = calendar(time);
        List<Map<String,Object>> pairs = new ArrayList<>();
        for (Map<String,Object> source : value.pairs) {
            LocalDate date = LocalDate.parse(dateOf(source));
            long age = ChronoUnit.DAYS.between(date, today);
            if (age < 1) {
                throw new HistoryException("clock-error");
            }
            if (age > RETENTION_DAYS) {
                continue;
            }
            Map<String,Object> pair = obj(copy(source));
            long referenceAge = ChronoUnit.DAYS.between(date.minusDays(7), today);
            if (referenceAge > RETENTION_DAYS) {
                pair.put("referenceDay", null);
            } else if (pair.get("referenceDay") == null) {
                throw invalid();
            }
            pairs.add(pair);
        }
        return new State(value.enabled, value.generation, value.meterId, pairs, value.lastAttemptAt,
            value.lastSuccessAt, value.nextAttemptAt, value.failureCount, value.status);
    }
    private void write(State value) throws Exception {
        write(value, null);
    }
    private void write(State value, Cancellation cancellation) throws Exception {
        cancel(cancellation);
        requireMeterScope(value.meterId);
        advanceRevision();
        store.write(value);
        check();
        State read = store.read();
        check();
        if (read == null || !State.fromMap(read.toMap()).toMap().equals(value.toMap())) {
            throw new Exception();
        }
    }
    private static long nextDay(long now){return Math.min(MAX_TIME,calendar(now).plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli());}
    private static long retry(long now,int failureCount){long delay=Math.min(MAX_RETRY_MS,MIN_RETRY_MS*(1L<<Math.min(5,Math.max(0,failureCount-1))));return Math.min(MAX_TIME,now+delay);}
    private HistoryException failure(Exception error){return error instanceof HistoryException?(HistoryException)error:new HistoryException(active?"unavailable":"request-cancelled");}
    public State state() throws HistoryException {
        synchronized (LOCK) {
            check();
            try {
                return load(now());
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    public State enable(String meterId, boolean confirmed) throws HistoryException {
        return enable(meterId, confirmed, proposed -> {}, () -> false);
    }
    public State enable(String meterId, boolean confirmed, BeforeEnable before) throws HistoryException {
        return enable(meterId, confirmed, before, () -> false);
    }
    public State enable(String meterId, boolean confirmed, BeforeEnable before, Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            requireMeterScope(meterId);
            if (!confirmed || before == null) {
                throw invalid();
            }
            try {
                long time = now();
                State old = load(time, cancellation);
                cancel(cancellation);
                if (old != null && !old.meterId.equals(meterId)) {
                    throw new HistoryException("different-meter");
                }
                boolean alreadyToday = old != null && old.failureCount == 0 && old.lastSuccessAt != null
                    && calendar(old.lastSuccessAt).equals(calendar(time));
                State next = new State(true, generation(), meterId, old == null ? new ArrayList<>() : new ArrayList<>(old.pairs),
                    old == null ? null : old.lastAttemptAt, old == null ? null : old.lastSuccessAt,
                    alreadyToday ? nextDay(time) : time, 0, "waiting");
                Object expected = revision();
                cancel(cancellation);
                before.schedule(next);
                cancel(cancellation);
                State after = load(now(), cancellation);
                cancel(cancellation);
                if (revision() != expected || (old == null ? after != null : after == null || !old.toMap().equals(after.toMap()))) {
                    throw new HistoryException("request-cancelled");
                }
                write(next, cancellation);
                return next;
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    public State pause(String meterId) throws HistoryException {
        return pause(meterId, () -> false);
    }
    public State pause(String meterId, Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            requireMeterScope(meterId);
            try {
                State old = load(now(), cancellation);
                cancel(cancellation);
                if (old == null) {
                    return null;
                }
                if (!old.meterId.equals(meterId)) {
                    throw new HistoryException("different-meter");
                }
                State next = new State(false, generation(), meterId, new ArrayList<>(old.pairs), old.lastAttemptAt,
                    old.lastSuccessAt, null, old.failureCount, "paused");
                write(next, cancellation);
                return next;
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    public void clear() throws HistoryException {
        clear(() -> false);
    }
    public void clear(Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            try {
                cancel(cancellation);
                // A valid record from another fixed scope is never a deletion target.
                State existing = null;
                try { existing = store.read(); } catch (Exception ignored) { /* Owned corrupt-file recovery remains possible. */ }
                if (existing != null) requireMeterScope(existing.meterId);
                advanceRevision();
                store.remove();
                check();
                if (store.read() != null) {
                    throw new Exception();
                }
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    private State merged(State value,List<Map<String,Object>> incoming,long time,Long attempt,Long success,Long next,int failures,String status)throws HistoryException{
        Map<String,Map<String,Object>> canonical = new HashMap<>();
        Set<String> primary = new HashSet<>();
        for (Map<String,Object> item : value.pairs) {
            primary.add(dateOf(item));
            consistent(canonical, obj(item.get("day")));
            if (item.get("referenceDay") != null) {
                consistent(canonical, obj(item.get("referenceDay")));
            }
        }
        Map<String,Map<String,Object>> updates = new HashMap<>();
        for (Map<String,Object> item : incoming) {
            primary.add(dateOf(item));
            consistent(updates, obj(item.get("day")));
            if (item.get("referenceDay") != null) {
                consistent(updates, obj(item.get("referenceDay")));
            }
        }
        // A date has one version regardless of its primary/reference role.
        // Apply incoming corrections once, then rebuild every affected pair.
        for (Map.Entry<String,Map<String,Object>> update : updates.entrySet()) {
            Map<String,Object> previous = canonical.get(update.getKey());
            Map<String,Object> replacement = obj(copy(update.getValue()));
            canonical.put(update.getKey(), previous == null ? replacement : upsertDay(previous, replacement));
        }
        List<String> dates = new ArrayList<>(primary);
        dates.sort(Collections.reverseOrder());
        List<Map<String,Object>> pairs = new ArrayList<>();
        LocalDate today = calendar(time);
        for (String date : dates) {
            LocalDate parsed = LocalDate.parse(date);
            long age = ChronoUnit.DAYS.between(parsed, today);
            if (age < 1) {
                throw new HistoryException("clock-error");
            }
            if (age > RETENTION_DAYS || pairs.size() >= 30) {
                continue;
            }
            String referenceDate = parsed.minusDays(7).toString();
            Map<String,Object> reference = ChronoUnit.DAYS.between(parsed.minusDays(7), today) > RETENTION_DAYS ? null : canonical.get(referenceDate);
            if (reference == null && ChronoUnit.DAYS.between(parsed.minusDays(7), today) <= RETENTION_DAYS) {
                throw invalid();
            }
            pairs.add(map("day", canonical.get(date), "referenceDay", reference));
        }
        return new State(value.enabled, value.generation, value.meterId, pairs, attempt, success, next, failures, status);
    }
    private static void consistent(Map<String,Map<String,Object>> canonical, Map<String,Object> day) throws HistoryException {
        String date = (String) day.get("date");
        Map<String,Object> previous = canonical.get(date);
        if (previous != null && !previous.equals(day)) {
            throw invalid();
        }
        canonical.put(date, obj(copy(day)));
    }
    private static Map<String,Object> upsertDay(Map<String,Object> old, Map<String,Object> incoming) {
        List<?> provided = (List<?>) incoming.get("intervals");
        if (provided.isEmpty()) {
            return obj(copy(old));
        }
        TreeMap<Long,Map<String,Object>> rows = new TreeMap<>();
        for (Object value : (List<?>) old.get("intervals")) {
            Map<String,Object> row = obj(value);
            rows.put((Long) row.get("start"), row);
        }
        // Consistent partial updates add missing quarters. A changed overlap is
        // a correction: replace that day's version instead of mixing revisions.
        for (Object value : provided) {
            Map<String,Object> row = obj(value);
            Map<String,Object> previous = rows.get((Long) row.get("start"));
            if (previous != null && !previous.equals(row)) {
                return incoming;
            }
        }
        for (Object value : provided) {
            Map<String,Object> row = obj(value);
            rows.put((Long) row.get("start"), row);
        }
        Map<String,Object> next = obj(copy(incoming));
        int received = rows.size();
        int expected = (Integer) next.get("expectedIntervals");
        next.put("intervals", new ArrayList<>(rows.values()));
        next.put("receivedIntervals", received);
        next.put("missingIntervals", expected - received);
        next.put("complete", received == expected);
        return next;
    }
    private static boolean measured(Map<String,Object> day) {
        if (!Boolean.TRUE.equals(day.get("complete"))) {
            return false;
        }
        for (Object row : (List<?>) day.get("intervals")) {
            if (!"measured".equals(obj(row).get("quality"))) {
                return false;
            }
        }
        return true;
    }
    public State acceptPair(String meterId, Map<String,Object> pair) throws HistoryException { return acceptPair(meterId,pair,null); }
    public State acceptPair(String meterId, Map<String,Object> pair, Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            requireMeterScope(meterId);
            try {
                long time = now();
                State old = load(time, cancellation);
                if (old == null) {
                    return null;
                }
                if (!old.meterId.equals(meterId)) {
                    throw new HistoryException("different-meter");
                }
                if (!old.enabled) {
                    return old;
                }
                Map<String,Object> checked = pair(pair, null, false);
                long age = ChronoUnit.DAYS.between(LocalDate.parse(dateOf(checked)), calendar(time));
                if (age < 1 || age > 7) {
                    throw invalid();
                }
                State next = merged(old, Collections.singletonList(checked), time, old.lastAttemptAt,
                    old.lastSuccessAt, old.nextAttemptAt, old.failureCount, old.status);
                write(next,cancellation);
                return next;
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    /** One explicitly confirmed local save. It grants no background authority:
     * a new record is paused, an existing generation keeps its exact consent
     * and scheduling metadata. Fetch and validation finish before one write.
     */
    public State storeOnce(String meterId, boolean confirmed, Cancellation cancellation) throws HistoryException {
        State original;
        State base;
        long started;
        Object expectedRevision;
        Object ticket = new Object();
        synchronized (LOCK) {
            cancel(cancellation);
            requireMeterScope(meterId);
            if (!confirmed) throw invalid();
            try {
                started = now();
                // This read is deliberately non-mutating: refusal, cancellation
                // or an unavailable source cannot prune another meter's record.
                original = readBackupTarget(started, cancellation);
                if (original != null && !original.meterId.equals(meterId)) {
                    throw new HistoryException("different-meter");
                }
                if (physicalRun != null) throw new HistoryException("read-in-progress");
                base = original == null
                    ? new State(false, generation(), meterId, new ArrayList<>(), null, null, null, 0, "paused")
                    : prune(original, started);
                cancel(cancellation);
                expectedRevision = revision();
                physicalRun = ticket;
            } catch (Exception error) {
                throw failure(error);
            }
        }
        try {
            List<Map<String,Object>> fetched = new ArrayList<>();
            LocalDate today = calendar(started);
            for (int offset = 1; offset <= MAX_CATCH_UP; offset++) {
                cancel(cancellation);
                if (revision() != expectedRevision) throw new HistoryException("request-cancelled");
                LocalDate date = today.minusDays(offset);
                fetched.add(pair(source.read(meterId, date), date, false));
                cancel(cancellation);
            }
            synchronized (LOCK) {
                cancel(cancellation);
                long time = now();
                State current = readBackupTarget(time, cancellation);
                if (time < started) throw new HistoryException("clock-error");
                if (revision() != expectedRevision || !calendar(time).equals(today)
                    || (original == null ? current != null : current == null || !original.toMap().equals(current.toMap()))) {
                    throw new HistoryException("request-cancelled");
                }
                State next = merged(base, fetched, time, base.lastAttemptAt, base.lastSuccessAt,
                    base.nextAttemptAt, base.failureCount, base.status);
                // An unchanged repeat needs no key rotation or durable rewrite.
                if (current == null || !next.toMap().equals(current.toMap())) write(next, cancellation);
                cancel(cancellation);
                return next;
            }
        } catch (Exception error) {
            throw failure(error);
        } finally {
            synchronized (LOCK) {
                if (physicalRun == ticket) physicalRun = null;
            }
        }
    }
    public State run(boolean online, boolean manual, Cancellation cancellation) throws HistoryException {
        return execute(null, online, manual, cancellation);
    }
    public State runGeneration(String expectedGeneration, boolean online, Cancellation cancellation) throws HistoryException {
        if (expectedGeneration == null || !expectedGeneration.matches("[0-9a-f]{32}")) {
            throw invalid();
        }
        return execute(expectedGeneration, online, false, cancellation);
    }
    private State execute(String expectedGeneration, boolean online, boolean manual, Cancellation cancellation) throws HistoryException {
        State claimed;
        long started;
        Object ticket = new Object();
        Object expectedRevision;
        synchronized (LOCK) {
            cancel(cancellation);
            try {
                started = now();
                State old = load(started, cancellation);
                cancel(cancellation);
                if (old == null || !old.enabled) {
                    return old;
                }
                if (expectedGeneration != null && !old.generation.equals(expectedGeneration)) {
                    throw new HistoryException("request-cancelled");
                }
                if (physicalRun != null) {
                    throw new HistoryException("read-in-progress");
                }
                if (!manual && old.nextAttemptAt != null && started < old.nextAttemptAt) {
                    return old;
                }
                if (!manual && old.failureCount == 0 && old.lastSuccessAt != null
                    && calendar(old.lastSuccessAt).equals(calendar(started))) {
                    return old;
                }
                if (retry(started, old.failureCount) <= started) {
                    throw new HistoryException("clock-error");
                }
                if (!online) {
                    State next = new State(true, old.generation, old.meterId, new ArrayList<>(old.pairs), started,
                        old.lastSuccessAt, retry(started, old.failureCount), old.failureCount, "offline");
                    write(next, cancellation);
                    return next;
                }
                claimed = new State(true, old.generation, old.meterId, new ArrayList<>(old.pairs), started,
                    old.lastSuccessAt, retry(started, old.failureCount), old.failureCount, "waiting");
                write(claimed, cancellation);
                expectedRevision = revision();
                physicalRun = ticket;
            } catch (Exception error) {
                throw failure(error);
            }
        }
        try {
            List<Map<String,Object>> fetched = new ArrayList<>();
            LocalDate today = calendar(started);
            boolean complete = true;
            for (int offset = 1; offset <= MAX_CATCH_UP; offset++) {
                cancel(cancellation);
                if (revision() != expectedRevision) {
                    throw new HistoryException("request-cancelled");
                }
                LocalDate date = today.minusDays(offset);
                Map<String,Object> value = pair(source.read(claimed.meterId, date), date, false);
                cancel(cancellation);
                if (!measured(obj(value.get("day"))) || !measured(obj(value.get("referenceDay")))) {
                    complete = false;
                }
                fetched.add(value);
            }
            synchronized (LOCK) {
                cancel(cancellation);
                long time = now();
                State current = load(time, cancellation);
                if (time < started) {
                    throw new HistoryException("clock-error");
                }
                // Generation, state proof and in-process revision all have to
                // match before an old physical fetch may publish new history.
                if (revision() != expectedRevision || current == null || !current.enabled
                    || !current.generation.equals(claimed.generation) || !current.meterId.equals(claimed.meterId)
                    || !current.toMap().equals(claimed.toMap()) || !calendar(time).equals(today)) {
                    throw new HistoryException("request-cancelled");
                }
                int failures = complete ? 0 : Math.min(20, current.failureCount + 1);
                State next = merged(current, fetched, time, started,
                    complete ? Long.valueOf(time) : current.lastSuccessAt,
                    complete ? nextDay(time) : Math.min(MAX_TIME, time + MIN_RETRY_MS),
                    failures, complete ? "updated" : "retry");
                write(next, cancellation);
                cancel(cancellation);
                return next;
            }
        } catch (Exception error) {
            HistoryException issue = failure(error);
            if (!"request-cancelled".equals(issue.code()) && !"clock-error".equals(issue.code())) {
                synchronized (LOCK) {
                    try {
                        cancel(cancellation);
                        State current = load(now(), cancellation);
                        if (revision() == expectedRevision && current != null && current.enabled
                            && current.generation.equals(claimed.generation) && current.toMap().equals(claimed.toMap())) {
                            long time = now();
                            int failures = Math.min(20, current.failureCount + 1);
                            State next = new State(true, current.generation, current.meterId, new ArrayList<>(current.pairs),
                                started, current.lastSuccessAt, retry(time, failures), failures, "retry");
                            write(next, cancellation);
                        }
                    } catch (Exception failed) {
                        throw failure(failed);
                    }
                }
            }
            throw issue;
        } finally {
            synchronized (LOCK) {
                if (physicalRun == ticket) {
                    physicalRun = null;
                }
            }
        }
    }
    public static final class BackupSnapshot {
        public final Map<String,Object> history;
        public final String revision;
        private BackupSnapshot(Map<String,Object> history, String revision) {
            this.history = history == null ? null : obj(copy(history));
            this.revision = revision;
        }
    }
    private static final class Portable {
        final State retained;
        final int expired;
        Portable(State retained, int expired) {
            this.retained = retained;
            this.expired = expired;
        }
    }
    static Map<String,Object> normalizePortable(Map<String,Object> raw) throws HistoryException {
        Map<String,Object> fields = fields(raw, "version", "mode", "retentionDays", "meterId", "pairs");
        if (integer(fields.get("version"), 1, 1) != 1 || !"example".equals(fields.get("mode"))
            || integer(fields.get("retentionDays"), 30, 30) != 30) {
            throw invalid();
        }
        String meter = meter(fields.get("meterId"));
        State validated = State.fromMap(map("version", 1, "mode", "example", "enabled", false,
            "generation", "00000000000000000000000000000000", "meterId", meter, "pairs", fields.get("pairs"),
            "lastAttemptAt", null, "lastSuccessAt", null, "nextAttemptAt", null, "failureCount", 0, "status", "paused"));
        return portable(validated);
    }
    private static Map<String,Object> portable(State state) {
        return map("version", 1, "mode", "example", "retentionDays", 30, "meterId", state.meterId,
            "pairs", copy(state.pairs));
    }
    private Portable preparePortable(Map<String,Object> raw, long time) throws HistoryException {
        Map<String,Object> canonical = normalizePortable(raw);
        requireMeterScope((String)canonical.get("meterId"));
        State source = State.fromMap(map("version", 1, "mode", "example", "enabled", false,
            "generation", "00000000000000000000000000000000", "meterId", canonical.get("meterId"), "pairs", canonical.get("pairs"),
            "lastAttemptAt", null, "lastSuccessAt", null, "nextAttemptAt", null, "failureCount", 0, "status", "paused"));
        State retained;
        try {
            retained = prune(source, time);
        } catch (HistoryException error) {
            throw invalid();
        }
        return new Portable(retained, source.pairs.size() - retained.pairs.size());
    }
    private static void digest(MessageDigest digest, Object value) {
        if (value == null) {
            digest.update((byte) 0);
        } else if (value instanceof Map) {
            digest.update((byte) 1);
            List<String> keys = new ArrayList<>();
            for (Object key : ((Map<?,?>) value).keySet()) {
                keys.add((String) key);
            }
            Collections.sort(keys);
            digest.update(ByteBuffer.allocate(4).putInt(keys.size()).array());
            for (String key : keys) {
                digest(digest, key);
                digest(digest, ((Map<?,?>) value).get(key));
            }
        } else if (value instanceof List) {
            digest.update((byte) 2);
            digest.update(ByteBuffer.allocate(4).putInt(((List<?>) value).size()).array());
            for (Object item : (List<?>) value) {
                digest(digest, item);
            }
        } else if (value instanceof Boolean) {
            digest.update((byte) ((Boolean) value ? 3 : 4));
        } else {
            digest.update((byte) (value instanceof Number ? 5 : 6));
            byte[] text = value.toString().getBytes(StandardCharsets.UTF_8);
            digest.update(ByteBuffer.allocate(4).putInt(text.length).array());
            digest.update(text);
        }
    }
    static String portableHash(Map<String,Object> value) throws HistoryException {
        return fingerprint(normalizePortable(value));
    }
    private static String fingerprint(Object value) throws HistoryException {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest(digest, value);
            StringBuilder result = new StringBuilder(64);
            for (byte item : digest.digest()) {
                result.append(String.format(java.util.Locale.ROOT, "%02x", item & 255));
            }
            return result.toString();
        } catch (Exception error) {
            throw new HistoryException("history-backup-unavailable");
        }
    }
    private String targetRevision(State state) throws HistoryException {
        return fingerprint(map("scenario", scenario.id(), "revision", backupRevision(), "state", state == null ? null : state.toMap()));
    }
    long backupNow() throws HistoryException {
        check();
        return now();
    }
    private static void freshPlan(long time, long plannedAt) throws HistoryException {
        if (time < plannedAt || time - plannedAt > 300000L || !calendar(time).equals(calendar(plannedAt))) {
            throw new HistoryException("history-backup-target-changed");
        }
    }
    private State readBackupTarget(long time, Cancellation cancellation) throws Exception {
        State state = store.read();
        cancel(cancellation);
        if (state == null) {
            return null;
        }
        State validated = State.fromMap(state.toMap());
        requireMeterScope(validated.meterId);
        if (validated.lastAttemptAt != null && validated.lastAttemptAt > time
            || validated.lastSuccessAt != null && validated.lastSuccessAt > time) {
            throw new HistoryException("clock-error");
        }
        // Planning and failed restores must not mutate even an expired target.
        prune(validated, time);
        return validated;
    }
    public BackupSnapshot backupSnapshot(Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            try {
                State state = load(now(), cancellation);
                cancel(cancellation);
                return new BackupSnapshot(state == null ? null : portable(state), targetRevision(state));
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    private Map<String,Object> restoreMetadata(Portable incoming, State current, String revision) throws HistoryException {
        int total = incoming.retained.pairs.size();
        boolean already = total != 0 && current != null && !current.pairs.isEmpty()
            && portable(current).equals(portable(incoming.retained));
        boolean empty = current == null || (!current.enabled && current.pairs.isEmpty());
        if (total != 0 && !empty && !already) {
            throw new HistoryException("history-backup-conflict");
        }
        boolean paused = total == 0 || already ? current == null || !current.enabled : true;
        return map("revision", revision, "imported", already ? 0 : total, "skipped", already ? total : 0,
            "total", total, "expired", incoming.expired, "alreadyPresent", already, "paused", paused,
            "meterLabel", "…" + incoming.retained.meterId.substring(incoming.retained.meterId.length() - 6));
    }
    Map<String,Object> planPortableRestore(Map<String,Object> raw, long plannedAt, Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            try {
                long time = now();
                freshPlan(time, plannedAt);
                Portable incoming = preparePortable(raw, time);
                State current = readBackupTarget(time, cancellation);
                cancel(cancellation);
                freshPlan(now(), plannedAt);
                return restoreMetadata(incoming, current == null ? null : prune(current, time), targetRevision(current));
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    Map<String,Object> restorePortable(Map<String,Object> raw, String expectedRevision, long plannedAt, Cancellation cancellation) throws HistoryException {
        synchronized (LOCK) {
            cancel(cancellation);
            if (expectedRevision == null || !expectedRevision.matches("[0-9a-f]{64}")) {
                throw invalid();
            }
            try {
                long time = now();
                freshPlan(time, plannedAt);
                Portable incoming = preparePortable(raw, time);
                State current = readBackupTarget(time, cancellation);
                cancel(cancellation);
                freshPlan(now(), plannedAt);
                String actualRevision = targetRevision(current);
                if (!actualRevision.equals(expectedRevision)) {
                    throw new HistoryException("history-backup-target-changed");
                }
                Map<String,Object> metadata = restoreMetadata(incoming, current == null ? null : prune(current, time), actualRevision);
                if (incoming.retained.pairs.isEmpty() || Boolean.TRUE.equals(metadata.get("alreadyPresent"))) {
                    return metadata;
                }
                State restored = new State(false, generation(), incoming.retained.meterId, new ArrayList<>(incoming.retained.pairs),
                    null, null, null, 0, "paused");
                freshPlan(now(), plannedAt);
                write(restored, cancellation);
                metadata.put("revision", targetRevision(restored));
                return metadata;
            } catch (Exception error) {
                throw failure(error);
            }
        }
    }
    public void close(){active=false;}
}
