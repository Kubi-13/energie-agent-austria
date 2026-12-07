package at.energieagent.austria;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Native REAL-data boundary. No example-session owner, storage, network or credentials.
 * Supported wire fields are the explicit private-pilot profile, not a declaration
 * that all API exports or Austrian registers have been approved. Unknown envelopes,
 * ambiguous import registers, units and contradictory values fail closed. */
final class WienerNetzeRealData {
    static final String METER = "AT[0-9A-Z]{31}";
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final long QUARTER = 900_000L;
    private static final String STAMP = "[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\\.[0-9]{1,9})?(?:Z|[+-][0-9]{2}:[0-9]{2}|[+-][0-9]{4})";
    static final class Failure extends Exception {
        private final String code;
        Failure(String code) { super(code); this.code=code; }
        String code() { return code; }
    }
    private WienerNetzeRealData() {}
    private static Failure invalid() { return new Failure("invalid-provider-data"); }
    static Map<String,Object> map(Object... fields) {
        Map<String,Object> result=new LinkedHashMap<>();
        for(int i=0;i<fields.length;i+=2)result.put((String)fields[i],fields[i+1]);
        return result;
    }
    static List<Map<String,Object>> normalizeMeters(Object raw) throws Failure {
        final List<?> rows;
        if(raw instanceof List)rows=(List<?>)raw;
        else if(raw instanceof Map) {
            // $rootArray is an export artefact whose use on the wire is not confirmed.
            if(((Map<?,?>)raw).containsKey("$rootArray"))throw new Failure("unsupported-meter-envelope");
            rows=Collections.singletonList(raw);
        }else throw invalid();
        if(rows.size()>100)throw invalid();
        Set<String> seen=new HashSet<>();List<Map<String,Object>> result=new ArrayList<>();
        for(Object row:rows) {
            if(!(row instanceof Map))throw invalid();Map<?,?> value=(Map<?,?>)row;
            if(value.containsKey("$rootArray"))throw invalid();String id=null;
            for(String field:Arrays.asList("zaehlpunktnummer","zaehlpunkt")) {
                if(!value.containsKey(field))continue;Object candidate=value.get(field);
                if(!(candidate instanceof String)||!((String)candidate).matches(METER))throw invalid();
                if(id!=null&&!id.equals(candidate))throw invalid();id=(String)candidate;
            }
            if(id==null||!seen.add(id))throw invalid();
            // No supplier, address or customer record is propagated to the WebView.
            result.add(map("id",id,"label","Zählpunkt …"+id.substring(id.length()-6)));
        }
        return result;
    }
    private static long stamp(Object value)throws Failure {
        if(!(value instanceof String))throw invalid();String text=(String)value;
        if(text.length()>40||!text.matches(STAMP))throw invalid();
        if(text.matches(".*[+-][0-9]{4}$"))text=text.substring(0,text.length()-2)+":"+text.substring(text.length()-2);
        try {OffsetDateTime date=OffsetDateTime.parse(text,DateTimeFormatter.ISO_OFFSET_DATE_TIME);if(date.getNano()!=0)throw invalid();return date.toInstant().toEpochMilli();}
        catch(Exception error){throw invalid();}
    }
    private static double kwh(Object value,String unit)throws Failure {
        if(!(value instanceof Number)||!Double.isFinite(((Number)value).doubleValue()))throw invalid();
        try {
            String text=value.toString();if(text.length()>64)throw invalid();BigDecimal energy=new BigDecimal(text);
            if(energy.signum()<0||energy.compareTo(BigDecimal.valueOf(9_007_199_254_740_991L))>0)throw invalid();
            if(unit.equals("WH"))energy=energy.movePointLeft(3);
            if(energy.compareTo(BigDecimal.valueOf(100_000))>0)throw invalid();return energy.doubleValue();
        }catch(Exception error){throw invalid();}
    }
    static Map<String,Object> normalizeDay(Object raw,String requested,LocalDate day)throws Failure {
        if(requested==null||!requested.matches(METER)||day==null||day.getYear()<2000||day.getYear()>2099)throw invalid();
        if(raw instanceof List) {
            List<?> list=(List<?>)raw;
            if(list.isEmpty())raw=map("zaehlpunkt",requested,"zaehlwerke",Collections.emptyList());
            else if(list.size()==1)raw=list.get(0);else throw invalid();
        }
        if(!(raw instanceof Map))throw invalid();Map<?,?> payload=(Map<?,?>)raw;
        if(payload.containsKey("$rootArray")||!requested.equals(payload.get("zaehlpunkt"))||!(payload.get("zaehlwerke") instanceof List))throw invalid();
        List<?> registers=(List<?>)payload.get("zaehlwerke");if(registers.size()>20)throw invalid();Map<?,?> selected=null;
        for(Object value:registers) {
            if(!(value instanceof Map))throw invalid();Map<?,?> register=(Map<?,?>)value;Object code=register.get("obisCode");
            if(!(code instanceof String)||((String)code).length()>100)throw invalid();
            if(code.equals("1-1:1.9.0")||code.equals("1-0:1.9.0")) {if(selected!=null)throw new Failure("ambiguous-import-register");selected=register;}
        }
        if(selected==null&&!registers.isEmpty())throw new Failure("unsupported-import-register");
        long start=day.atStartOfDay(VIENNA).toInstant().toEpochMilli(),end=day.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        int expected=(int)((end-start)/QUARTER);if(expected!=92&&expected!=96&&expected!=100)throw invalid();
        TreeMap<Long,Map<String,Object>> rows=new TreeMap<>();Set<Long> gaps=new HashSet<>();
        if(selected!=null) {
            Object value=selected.get("einheit");if(!(value instanceof String))throw invalid();String unit=((String)value).toUpperCase(Locale.ROOT);
            if(!unit.equals("WH")&&!unit.equals("KWH"))throw new Failure("unsupported-energy-unit");
            if(!(selected.get("messwerte") instanceof List))throw invalid();List<?> readings=(List<?>)selected.get("messwerte");if(readings.size()>300)throw invalid();
            for(Object entry:readings) {
                if(!(entry instanceof Map))throw invalid();Map<?,?> reading=(Map<?,?>)entry;
                long begin=stamp(reading.get("zeitVon")),finish=stamp(reading.get("zeitBis"));
                Object quality=reading.get("qualitaet");if(!(quality instanceof String)||((String)quality).isEmpty()||((String)quality).length()>32)throw invalid();
                if(finish-begin!=QUARTER||(begin-start)%QUARTER!=0)throw invalid();
                Object amount=reading.get("messwert");Double energy=amount==null?null:kwh(amount,unit);
                if(begin<start||begin>=end)continue;if(finish>end)throw invalid();
                if(energy==null){if(rows.containsKey(begin))throw invalid();gaps.add(begin);continue;}
                if(gaps.contains(begin))throw invalid();
                String normalized="VAL".equals(quality)?"measured":"EST".equals(quality)?"substitute":"unknown";
                Map<String,Object> row=map("start",begin,"end",finish,"kwh",energy==0?0.0:energy,"quality",normalized);
                if(rows.containsKey(begin)&&!rows.get(begin).equals(row))throw new Failure("conflicting-interval");rows.put(begin,row);
            }
        }
        return map("date",day.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",expected,
            "intervals",new ArrayList<>(rows.values()),"receivedIntervals",rows.size(),"missingIntervals",expected-rows.size(),"complete",rows.size()==expected,"demo",false);
    }
}
