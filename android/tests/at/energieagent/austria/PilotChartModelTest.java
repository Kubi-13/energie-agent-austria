package at.energieagent.austria;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Pure model tests; not Canvas/device-rendering or accessibility user evidence. */
public final class PilotChartModelTest {
    private static int passed;
    private interface Action{void run()throws Exception;}
    private static void test(String label,Action action)throws Exception{action.run();passed++;System.out.println("PASS "+label);}
    private static void check(boolean value,String reason){if(!value)throw new AssertionError(reason);}
    private static Map<String,Object> map(Object... fields){Map<String,Object> out=new LinkedHashMap<>();for(int i=0;i<fields.length;i+=2)out.put((String)fields[i],fields[i+1]);return out;}
    private static Map<String,Object> day(LocalDate date,int missing){
        ZoneId zone=ZoneId.of("Europe/Vienna");long start=date.atStartOfDay(zone).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();int count=(int)((end-start)/900_000L);List<Map<String,Object>> rows=new ArrayList<>();
        for(int i=0;i<count;i++)if(i!=missing)rows.add(map("start",start+i*900_000L,"end",start+(i+1)*900_000L,"kwh",i==0?0.0:.025,"quality","measured"));
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",count,"intervals",rows,"receivedIntervals",rows.size(),"missingIntervals",count-rows.size(),"complete",rows.size()==count,"demo",false);
    }
    private static void reject(Map<String,Object> day)throws Exception{try{PilotChartModel.from(day);throw new AssertionError("Invalid chart accepted");}catch(PilotHistory.Failure expected){check("invalid-history-data".equals(expected.code()),"Unexpected chart rejection");}}
    public static void main(String[] args)throws Exception{
        test("real 96-quarter chart preserves zero versus missing slot",()->{
            PilotChartModel model=PilotChartModel.from(day(LocalDate.of(2026,12,6),4));check(model.count==96&&model.present==95&&model.missing==1,"Wrong coverage");
            check(model.slot(0).kwh!=null&&model.slot(0).kwh==0&&model.slot(4).kwh==null,"Gap became zero");
            check(model.selectionText(0).contains("0 kWh")&&model.selectionText(4).contains("Kein Messwert"),"Selection hides absence");
            check(model.description().contains("95 von 96")&&model.description().contains("kein Nullverbrauch"),"Incomplete data not described");
        });
        test("spring 92 quarters use true elapsed-time noon position",()->{
            PilotChartModel model=PilotChartModel.from(day(LocalDate.of(2026,3,29),-1));check(model.count==92&&Math.abs(model.noonFraction-44/92.0)<1e-12,"Spring clock forced to 96");
            check(model.selectionText(7).contains("01:45 (UTC+01:00)")&&model.selectionText(7).contains("03:00 (UTC+02:00)"),"Spring offset transition hidden");
        });
        test("autumn repeated hours are distinguishable by UTC offset",()->{
            PilotChartModel model=PilotChartModel.from(day(LocalDate.of(2026,10,25),-1));check(model.count==100&&Math.abs(model.noonFraction-52/100.0)<1e-12,"Autumn clock forced to 96");
            String first=model.selectionText(8),second=model.selectionText(12);check(first.contains("02:00 (UTC+02:00)")&&second.contains("02:00 (UTC+01:00)")&&!first.equals(second),"Repeated time ambiguous");
        });
        test("touch positions select correct actual quarter and bounded final slot",()->{
            PilotChartModel model=PilotChartModel.from(day(LocalDate.of(2026,12,6),-1));check(model.indexAt(0)==0&&model.indexAt(.5)==48&&model.indexAt(1)==95&&model.indexAt(-.1)==0,"Wrong selected slot");
            check(model.selectionText(95).contains("23:45–24:00 Uhr"),"Day end mislabeled");
            try{model.indexAt(Double.NaN);throw new AssertionError("NaN position accepted");}catch(IllegalArgumentException expected){}
        });
        test("demo mode incorrect intervals and timezone fail closed",()->{
            Map<String,Object> sample=day(LocalDate.of(2026,12,6),-1);sample.put("demo",true);reject(sample);
            sample=day(LocalDate.of(2026,12,6),-1);sample.put("timeZone","UTC");reject(sample);
            sample=day(LocalDate.of(2026,12,6),-1);sample.put("expectedIntervals",100);reject(sample);
        });
        test("caller mutation cannot change immutable chart data",()->{
            Map<String,Object> sample=day(LocalDate.of(2026,12,6),-1);PilotChartModel model=PilotChartModel.from(sample);((List<?>)sample.get("intervals")).clear();check(model.present==96&&model.slot(1).kwh==.025,"Caller changed model");
        });
        test("small positive values retain nonzero labels and scale",()->{
            check(!"0".equals(PilotChartModel.number(.00000005)),"Tiny positive value rounded to zero");PilotChartModel model=PilotChartModel.from(day(LocalDate.of(2026,12,6),-1));check(model.scaleMaximum>=.025&&Double.isFinite(model.scaleMaximum),"Invalid chart scale");
        });
        test("empty days remain entirely absent and subnormal input has finite scale",()->{
            Map<String,Object> empty=day(LocalDate.of(2026,12,6),-1);((List<?>)empty.get("intervals")).clear();empty.put("receivedIntervals",0);empty.put("missingIntervals",96);empty.put("complete",false);
            PilotChartModel model=PilotChartModel.from(empty);check(model.present==0&&model.missing==96&&model.slot(20).kwh==null&&model.selectionText(20).contains("Kein Messwert"),"Empty day became zeroes");
            Map<String,Object> tiny=day(LocalDate.of(2026,12,6),-1);
            @SuppressWarnings("unchecked")List<Map<String,Object>> rows=(List<Map<String,Object>>)tiny.get("intervals");for(Map<String,Object> row:rows)row.put("kwh",Double.MIN_VALUE);
            PilotChartModel small=PilotChartModel.from(tiny);check(small.scaleMaximum>0&&Double.isFinite(small.scaleMaximum)&&!"0".equals(PilotChartModel.number(Double.MIN_VALUE)),"Subnormal value produced invalid geometry");
        });
        System.out.println("Native chart model groups: "+passed);
    }
}
