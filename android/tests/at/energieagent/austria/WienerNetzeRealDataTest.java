package at.energieagent.austria;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Invented wire responses only. This tests schema handling, not provider approval. */
public final class WienerNetzeRealDataTest {
    static final String A="AT0010001010012345678901234567890",B="AT0010001010012345678901234567891";
    private static int passed;
    interface Action{void run()throws Exception;}
    static void check(boolean value,String label){if(!value)throw new AssertionError(label);}
    private static void test(String label,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+label);}
    private static void reject(Action action)throws Exception{try{action.run();throw new AssertionError("Expected refusal");}catch(WienerNetzeRealData.Failure expected){check(expected.getCause()==null,"Raw cause escaped");}}
    static Map<String,Object> map(Object... fields){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<fields.length;i+=2)result.put((String)fields[i],fields[i+1]);return result;}
    static Map<String,Object> raw(String meter,LocalDate day){
        ZoneId zone=ZoneId.of("Europe/Vienna");long start=day.atStartOfDay(zone).toInstant().toEpochMilli(),end=day.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();List<Map<String,Object>> rows=new ArrayList<>();
        for(long at=start;at<end;at+=900_000L)rows.add(map("zeitVon",Instant.ofEpochMilli(at).toString(),"zeitBis",Instant.ofEpochMilli(at+900_000L).toString(),"messwert",250,"qualitaet","VAL"));
        return map("zaehlpunkt",meter,"zaehlwerke",new ArrayList<>(Collections.singletonList(map("obisCode","1-1:1.9.0","einheit","Wh","messwerte",rows))));
    }
    @SuppressWarnings("unchecked")static Map<String,Object> register(Map<String,Object> raw){return ((List<Map<String,Object>>)raw.get("zaehlwerke")).get(0);}
    @SuppressWarnings("unchecked")static List<Map<String,Object>> readings(Map<String,Object> raw){return(List<Map<String,Object>>)register(raw).get("messwerte");}
    private static LocalDate date(){return LocalDate.of(2026,12,6);}
    public static void main(String[] args)throws Exception{
        test("real normalization has no example owner and forwards only meter id and masked label",()->{
            List<Map<String,Object>> meters=WienerNetzeRealData.normalizeMeters(Arrays.asList(map("zaehlpunktnummer",A,"address","TEST PRIVATE ADDRESS"),map("zaehlpunkt",B)));
            check(meters.size()==2&&meters.get(0).size()==2&&!meters.toString().contains("PRIVATE"),"Personal fields leaked");
            check(Boolean.FALSE.equals(WienerNetzeRealData.normalizeDay(raw(A,date()),A,date()).get("demo")),"Real data labelled example");
        });
        test("ambiguous aliases duplicates unknown envelopes and unconfirmed rootArray fail closed",()->{
            reject(()->WienerNetzeRealData.normalizeMeters(map("zaehlpunktnummer",A,"zaehlpunkt",B)));
            reject(()->WienerNetzeRealData.normalizeMeters(Arrays.asList(map("zaehlpunkt",A),map("zaehlpunkt",A))));
            reject(()->WienerNetzeRealData.normalizeMeters(map("$rootArray",Arrays.asList(map("zaehlpunkt",A)))));
            reject(()->WienerNetzeRealData.normalizeMeters(map("items",Arrays.asList(map("zaehlpunkt",A)))));
        });
        test("spring summer-time and autumn repeated clock-hour retain exact UTC intervals",()->{
            for(LocalDate day:Arrays.asList(LocalDate.of(2026,3,29),LocalDate.of(2026,10,25),date())){
                Map<String,Object> value=WienerNetzeRealData.normalizeDay(raw(A,day),A,day);int n=day.getMonthValue()==3?92:day.getMonthValue()==10?100:96;
                check(((Number)value.get("expectedIntervals")).intValue()==n&&((List<?>)value.get("intervals")).size()==n,"Wrong DST shape");
            }
        });
        test("Wh and kWh yield identical canonical quantities without price inference",()->{
            Map<String,Object> wh=raw(A,date()),kwh=raw(A,date());register(kwh).put("einheit","kWh");for(Map<String,Object> row:readings(kwh))row.put("messwert",0.25);
            check(WienerNetzeRealData.normalizeDay(wh,A,date()).equals(WienerNetzeRealData.normalizeDay(kwh,A,date())),"Unit conversion mismatch");
        });
        test("null and absent intervals remain gaps; empty list is no fabricated zero day",()->{
            Map<String,Object> value=raw(A,date());readings(value).get(0).put("messwert",null);readings(value).remove(1);
            Map<String,Object> day=WienerNetzeRealData.normalizeDay(value,A,date());check(((Number)day.get("missingIntervals")).intValue()==2&&!Boolean.TRUE.equals(day.get("complete")),"Gap filled");
            day=WienerNetzeRealData.normalizeDay(new ArrayList<>(),A,date());check(((List<?>)day.get("intervals")).isEmpty()&&((Number)day.get("missingIntervals")).intValue()==96,"Empty response filled");
        });
        test("foreign meter unknown unit and ambiguous or non-import registers are refused",()->{
            reject(()->WienerNetzeRealData.normalizeDay(raw(B,date()),A,date()));Map<String,Object> bad=raw(A,date());register(bad).put("einheit","kW");reject(()->WienerNetzeRealData.normalizeDay(bad,A,date()));
            Map<String,Object> ambiguous=raw(A,date());((List<Object>)ambiguous.get("zaehlwerke")).add(new LinkedHashMap<>(register(ambiguous)));reject(()->WienerNetzeRealData.normalizeDay(ambiguous,A,date()));
            Map<String,Object> nonImport=raw(A,date());register(nonImport).put("obisCode","1-0:2.9.0");reject(()->WienerNetzeRealData.normalizeDay(nonImport,A,date()));
        });
        test("VAL EST and unknown qualities remain distinguishable",()->{
            Map<String,Object> raw=raw(A,date());readings(raw).get(1).put("qualitaet","EST");readings(raw).get(2).put("qualitaet","UNCONFIRMED");List<?> rows=(List<?>)WienerNetzeRealData.normalizeDay(raw,A,date()).get("intervals");
            check("measured".equals(((Map<?,?>)rows.get(0)).get("quality"))&&"substitute".equals(((Map<?,?>)rows.get(1)).get("quality"))&&"unknown".equals(((Map<?,?>)rows.get(2)).get("quality")),"Quality flattened");
        });
        test("contradictory duplicate null energy and negative nonfinite or shifted values rejected",()->{
            Map<String,Object> duplicate=raw(A,date());Map<String,Object> conflict=new LinkedHashMap<>(readings(duplicate).get(0));conflict.put("messwert",500);readings(duplicate).add(conflict);reject(()->WienerNetzeRealData.normalizeDay(duplicate,A,date()));
            for(Object amount:Arrays.asList(-1,Double.NaN,Double.POSITIVE_INFINITY,"0.25")){Map<String,Object> bad=raw(A,date());readings(bad).get(0).put("messwert",amount);reject(()->WienerNetzeRealData.normalizeDay(bad,A,date()));}
            Map<String,Object> bad=raw(A,date());readings(bad).get(0).put("zeitBis","2026-12-06T00:16:00Z");reject(()->WienerNetzeRealData.normalizeDay(bad,A,date()));
        });
        System.out.println("REAL NORMALIZER: "+passed+" groups passed");
    }
}
