package at.energieagent.austria;

import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

/** Local deterministic hints. No device identification, savings promise, cloud,
 * network or external model. Only validated REAL days enter this boundary. */
final class PilotLocalAnalysis {
    static final class Result {
        final Double kwh;final String amountLabel,hint;final int present,expected;final boolean complete,allMeasured;
        Result(Double kwh,String label,String hint,int present,int expected,boolean complete,boolean measured){this.kwh=kwh;amountLabel=label;this.hint=hint;this.present=present;this.expected=expected;this.complete=complete;allMeasured=measured;}
    }
    @SuppressWarnings("unchecked")static Result analyze(Map<String,Object> input)throws PilotHistory.Failure{
        Map<String,Object> day=PilotHistory.validateDay(input,null);List<Map<String,Object>> rows=(List<Map<String,Object>>)day.get("intervals");
        boolean complete=Boolean.TRUE.equals(day.get("complete")),measured=!rows.isEmpty();double total=0,night=0;
        for(Map<String,Object> row:rows){double value=((Number)row.get("kwh")).doubleValue();total+=value;measured&="measured".equals(row.get("quality"));int hour=Instant.ofEpochMilli(((Number)row.get("start")).longValue()).atZone(ZoneId.of("Europe/Vienna")).getHour();if(hour<5)night+=value;}
        int expected=((Number)day.get("expectedIntervals")).intValue();
        if(rows.isEmpty())return new Result(null,"Noch keine Werte","Für diesen Tag sind noch keine Verbrauchswerte vorhanden.",0,expected,false,false);
        if(!complete)return new Result(total,"Erfasste Teilmenge","Dieser Tag ist unvollständig. Warte auf die fehlenden Werte, bevor du den Verbrauch vergleichst.",rows.size(),expected,false,measured);
        if(!measured)return new Result(total,"Tagesverbrauch","Dieser Tag enthält Ersatzwerte oder unbestätigte Werte. Daraus gibt es noch keinen verlässlichen Verbrauchshinweis.",rows.size(),expected,true,false);
        return new Result(total,"Tagesverbrauch","Von 00:00 bis 05:00 Uhr waren es "+PilotChartModel.number(night)+" kWh. Schau nach, was nachts eingeschaltet bleibt. Notwendige Geräte sollen weiterlaufen. Der Gesamtzähler erkennt keine einzelnen Geräte.",rows.size(),expected,true,true);
    }
    private PilotLocalAnalysis(){}
}
