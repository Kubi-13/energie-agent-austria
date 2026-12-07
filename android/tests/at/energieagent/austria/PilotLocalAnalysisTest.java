package at.energieagent.austria;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
public final class PilotLocalAnalysisTest{
 @SuppressWarnings("unchecked")public static void main(String[] args)throws Exception{
  Map<String,Object> day=new LinkedHashMap<>(CanonicalExampleDays.day(ExampleScenario.WIEN,"AT0010001010012345678901234567890",LocalDate.of(2026,12,6)));day.put("demo",false);
  PilotLocalAnalysis.Result full=PilotLocalAnalysis.analyze(day);if(!full.complete||full.kwh!=24.0||!full.hint.contains("5 kWh"))throw new AssertionError("local analysis");
  for(double tiny:new double[]{0.0001,Double.MIN_VALUE}){
   Map<String,Object> small=new LinkedHashMap<>(day);List<Map<String,Object>> tinyRows=new ArrayList<>();
   for(Map<String,Object> original:(List<Map<String,Object>>)day.get("intervals")){Map<String,Object> copy=new LinkedHashMap<>(original);copy.put("kwh",tinyRows.isEmpty()?tiny:0.0);tinyRows.add(copy);}
   small.put("intervals",tinyRows);PilotLocalAnalysis.Result result=PilotLocalAnalysis.analyze(small);
   if(result.kwh<=0||result.hint.contains("waren es 0 kWh")||!result.hint.contains(PilotChartModel.number(tiny)+" kWh"))throw new AssertionError("positive value rounded to zero");
  }
  List<Map<String,Object>> rows=new ArrayList<>((List<Map<String,Object>>)day.get("intervals"));rows.remove(0);day.put("intervals",rows);day.put("receivedIntervals",95);day.put("missingIntervals",1);day.put("complete",false);
  if(!"Erfasste Teilmenge".equals(PilotLocalAnalysis.analyze(day).amountLabel)||!PilotLocalAnalysis.analyze(day).hint.contains("unvollständig"))throw new AssertionError("partial day mislabeled");
  day.put("intervals",new ArrayList<>());day.put("receivedIntervals",0);day.put("missingIntervals",96);if(PilotLocalAnalysis.analyze(day).kwh!=null)throw new AssertionError("invented zero");
  day.put("demo",true);try{PilotLocalAnalysis.analyze(day);throw new AssertionError("example accepted as real");}catch(PilotHistory.Failure expected){}
  System.out.println("PASS local agent: whole-day amount, partial labeling, empty is not zero, provenance isolation");
 }
}
