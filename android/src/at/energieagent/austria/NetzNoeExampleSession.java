package at.energieagent.austria;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Fixed NÖ canonical-example session. No provider wire format, key or network. */
public final class NetzNoeExampleSession {
    interface Clock { long nowMillis(); }
    interface Source { Map<String,Object> pair(String meter, LocalDate date) throws Exception; }
    interface ScopedHistory extends WienerNetzeSession.History {
        void acceptPair(String meter, Map<String,Object> pair, WienerNetzeSession.HistoryCancellation scope) throws Exception;
    }
    private static final Object LOCK = new Object();
    private static NetzNoeExampleSession current;
    private static Object physicalRead;
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final String METER = "AT9999980000000000000000000000001";
    private final Clock clock;
    private final Source source;
    private final WienerNetzeSession.History history;
    private String session, meter;
    private long epoch;
    private boolean closed;
    public NetzNoeExampleSession(WienerNetzeSession.History history) {
        this(System::currentTimeMillis,(point,date)->CanonicalExampleDays.pair(ExampleScenario.NETZ_NOE,point,date),history);
    }
    NetzNoeExampleSession(Clock clock, Source source, WienerNetzeSession.History history) {
        if(clock==null||source==null)throw new IllegalArgumentException("missing-example-dependency");
        this.clock=clock;this.source=source;this.history=history;
        synchronized(LOCK){if(current!=null)current.invalidateLocked();current=this;}
    }
    private static final class Failure extends RuntimeException {
        final String code;
        Failure(String code){super(code);this.code=code;}
    }
    private static Map<String,Object> map(Object... fields){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<fields.length;i+=2)result.put((String)fields[i],fields[i+1]);return result;}
    private static Map<String,Object> failure(String code){return map("ok",false,"code",code);}
    private static String nonce(){byte[] bytes=new byte[16];new SecureRandom().nextBytes(bytes);StringBuilder result=new StringBuilder(32);for(byte value:bytes)result.append(String.format(java.util.Locale.ROOT,"%02x",value&255));Arrays.fill(bytes,(byte)0);return result.toString();}
    private void invalidateLocked(){epoch++;session=null;meter=null;}
    private boolean alive(long expected){return !closed&&current==this&&epoch==expected;}
    private void requireSession(String requested){if(closed||current!=this||session==null||requested==null||!requested.matches("[0-9a-f]{32}")||!session.equals(requested))throw new Failure("session-required");}
    private LocalDate yesterday(){long now=clock.nowMillis();if(now<0||now>4102444800000L)throw new Failure("unavailable");return Instant.ofEpochMilli(now).atZone(VIENNA).toLocalDate().minusDays(1);}
    public Map<String,Object> beginExample(){
        synchronized(LOCK){
            if(closed||current!=this)return failure("unavailable");
            if(physicalRead!=null)return failure("read-in-progress");
            invalidateLocked();session=nonce();
            return map("ok",true,"mode","example","session",session,"meters",Collections.singletonList(map("id",METER,"label","Beispielzähler NÖ · …000001")),"status","select-meter");
        }
    }
    public Map<String,Object> confirmExample(String requested,String selected,boolean confirmed){
        synchronized(LOCK){try{
            requireSession(requested);if(!confirmed)throw new Failure("confirmation-required");
            if(!METER.equals(selected))throw new Failure("invalid-request");
            if(physicalRead!=null)throw new Failure("read-in-progress");
            epoch++;meter=selected;
            return map("ok",true,"mode","example","session",session,"meterId",meter,"status","ready");
        }catch(Failure error){return failure(error.code);}}
    }
    public Map<String,Object> readYesterdayExample(String requested){return read(requested,null,true);}
    public Map<String,Object> readDayExample(String requested,String date){return read(requested,date,false);}
    @SuppressWarnings("unchecked")
    private Map<String,Object> read(String requested,String date,boolean latest){
        final long expected;final Object ticket=new Object();final String selected;
        synchronized(LOCK){try{
            requireSession(requested);if(meter==null)throw new Failure("confirmation-required");
            if(physicalRead!=null)throw new Failure("read-in-progress");
            expected=epoch;selected=meter;physicalRead=ticket;
        }catch(Failure error){return failure(error.code);}}
        try{
            LocalDate last=yesterday(),day=last;
            if(!latest){
                if(date==null||!date.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new Failure("invalid-request");
                try{day=LocalDate.parse(date);if(!day.toString().equals(date))throw new Exception();}catch(Exception error){throw new Failure("invalid-request");}
                if(day.isBefore(last.minusDays(6))||day.isAfter(last))throw new Failure("invalid-request");
            }
            Map<String,Object> supplied=source.pair(selected,day);
            Map<String,Object> normalized;
            try{
                Map<String,Object> portable=ExampleHistory.normalizePortable(map("version",1,"mode","example","retentionDays",30,"meterId",selected,"pairs",new ArrayList<>(Collections.singletonList(supplied))));
                normalized=(Map<String,Object>)((List<?>)portable.get("pairs")).get(0);
                if(!day.toString().equals(((Map<?,?>)normalized.get("day")).get("date"))||normalized.get("referenceDay")==null)throw new Exception();
            }catch(Exception error){throw new Failure("invalid-response");}
            synchronized(LOCK){if(!alive(expected)||!selected.equals(meter))throw new Failure("request-cancelled");}
            LocalDate currentLast=yesterday();if(day.isBefore(currentLast.minusDays(6))||day.isAfter(currentLast))throw new Failure("request-cancelled");
            WienerNetzeSession.HistoryCancellation scope=()->{synchronized(LOCK){return !alive(expected)||!selected.equals(meter);}};
            if(history instanceof ScopedHistory)((ScopedHistory)history).acceptPair(selected,normalized,scope);
            else if(history!=null){if(scope.cancelled())throw new Failure("request-cancelled");history.acceptPair(selected,normalized);}
            synchronized(LOCK){
                if(!alive(expected)||!selected.equals(meter))throw new Failure("request-cancelled");
                return map("ok",true,"mode","example","session",session,"meterId",selected,"status","ready","day",normalized.get("day"),"referenceDay",normalized.get("referenceDay"));
            }
        }catch(Failure error){return failure(error.code);}
        catch(WienerNetzeSession.HistoryFailure error){return failure(error.code());}
        catch(Exception error){return failure("unavailable");}
        finally{synchronized(LOCK){if(physicalRead==ticket)physicalRead=null;}}
    }
    public Map<String,Object> historySnapshotExample(String requested){return history(requested,true,"snapshot");}
    public Map<String,Object> enableHistoryExample(String requested,boolean confirmed){return history(requested,confirmed,"enable");}
    public Map<String,Object> storeHistoryOnceExample(String requested,boolean confirmed){return history(requested,confirmed,"store-once");}
    public Map<String,Object> pauseHistoryExample(String requested,boolean confirmed){return history(requested,confirmed,"pause");}
    public Map<String,Object> clearHistoryExample(String requested,boolean confirmed){return history(requested,confirmed,"clear");}
    private Map<String,Object> history(String requested,boolean confirmed,String operation){
        final long expected;final String selected;final Object ticket=new Object();
        synchronized(LOCK){try{
            requireSession(requested);if(meter==null||!confirmed)throw new Failure("confirmation-required");
            if(physicalRead!=null)throw new Failure("read-in-progress");
            expected=epoch;selected=meter;physicalRead=ticket;
        }catch(Failure error){return failure(error.code);}}
        try{
            if(history==null)throw new Failure("history-storage-unavailable");
            WienerNetzeSession.HistoryCancellation scope=()->{synchronized(LOCK){return !alive(expected)||!selected.equals(meter);}};
            if(scope.cancelled())throw new Failure("request-cancelled");
            if(operation.equals("enable"))history.enable(selected,scope);
            else if(operation.equals("store-once"))history.storeOnce(selected,scope);
            else if(operation.equals("pause"))history.pause(selected,scope);
            else if(operation.equals("clear"))history.clear(scope);
            if(scope.cancelled())throw new Failure("request-cancelled");
            Map<String,Object> result=history.snapshot(selected);
            synchronized(LOCK){if(!alive(expected)||!selected.equals(meter))throw new Failure("request-cancelled");return map("ok",true,"mode","example","session",session,"meterId",selected,"history",result);}
        }catch(Failure error){return failure(error.code);}
        catch(WienerNetzeSession.HistoryFailure error){return failure(error.code());}
        catch(Exception error){return failure("history-storage-unavailable");}
        finally{synchronized(LOCK){if(physicalRead==ticket)physicalRead=null;}}
    }
    public Map<String,Object> disconnectExample(String requested){
        synchronized(LOCK){try{requireSession(requested);invalidateLocked();return map("ok",true,"mode","example","status","disconnected");}catch(Failure error){return failure(error.code);}}
    }
    public void close(){synchronized(LOCK){closed=true;invalidateLocked();if(current==this)current=null;}}
}
