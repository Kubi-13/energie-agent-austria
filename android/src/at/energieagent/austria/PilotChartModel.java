package at.energieagent.austria;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Immutable, REAL-only quarter-hour chart. An absent value stays null; measured
 * zero remains a present reading. The x axis is elapsed time, not a forced
 * 96-slot clock, so repeated hours and summer-time gaps remain truthful. */
final class PilotChartModel {
    private static final ZoneId VIENNA=ZoneId.of("Europe/Vienna");
    private static final Locale LOCALE=Locale.forLanguageTag("de-AT");
    private static final DateTimeFormatter CLOCK=DateTimeFormatter.ofPattern("HH:mm",LOCALE);
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("d. MMMM uuuu",LOCALE);
    static final class Slot {
        final int index;final long start,end;final Double kwh;final String quality;
        private Slot(int index,long start,long end,Double kwh,String quality){this.index=index;this.start=start;this.end=end;this.kwh=kwh;this.quality=quality;}
    }
    final LocalDate date;
    final long start,end;
    final int count,present,missing;
    final double noonFraction,scaleMaximum;
    private final Slot[] slots;
    @SuppressWarnings("unchecked") static PilotChartModel from(Map<String,Object> input)throws PilotHistory.Failure {
        Map<String,Object> day=PilotHistory.validateDay(input,null);
        LocalDate date=LocalDate.parse((String)day.get("date"));long start=((Number)day.get("start")).longValue(),end=((Number)day.get("end")).longValue();
        int count=((Number)day.get("expectedIntervals")).intValue();Slot[] slots=new Slot[count];
        for(int i=0;i<count;i++)slots[i]=new Slot(i,start+i*900_000L,start+(i+1)*900_000L,null,null);
        int present=0;double maximum=0;
        for(Map<String,Object> row:(List<Map<String,Object>>)day.get("intervals")){
            long begin=((Number)row.get("start")).longValue();int index=(int)((begin-start)/900_000L);double value=((Number)row.get("kwh")).doubleValue();
            slots[index]=new Slot(index,begin,((Number)row.get("end")).longValue(),value,(String)row.get("quality"));present++;maximum=Math.max(maximum,value);
        }
        return new PilotChartModel(date,start,end,count,present,slots,niceMaximum(maximum));
    }
    private PilotChartModel(LocalDate date,long start,long end,int count,int present,Slot[] slots,double scaleMaximum){
        this.date=date;this.start=start;this.end=end;this.count=count;this.present=present;missing=count-present;this.slots=slots;this.scaleMaximum=scaleMaximum;
        noonFraction=(date.atTime(12,0).atZone(VIENNA).toInstant().toEpochMilli()-start)/(double)(end-start);
    }
    private static double niceMaximum(double value){
        if(value<=0)return .1;double power=Math.pow(10,Math.floor(Math.log10(value))),normalized=value/power;
        if(power==0||!Double.isFinite(power))return Math.max(value,Double.MIN_NORMAL);
        return (normalized<=1?1:normalized<=2?2:normalized<=5?5:10)*power;
    }
    Slot slot(int index){if(index<0||index>=count)throw new IllegalArgumentException("invalid-chart-index");return slots[index];}
    int indexAt(double fraction){
        if(!Double.isFinite(fraction))throw new IllegalArgumentException("invalid-chart-position");
        return Math.max(0,Math.min(count-1,(int)Math.floor(fraction*count)));
    }
    static String number(double value){
        String pattern=value>0&&value<.000001?"0.###E0":"0.######";
        DecimalFormat format=new DecimalFormat(pattern,DecimalFormatSymbols.getInstance(LOCALE));format.setGroupingUsed(false);return format.format(value);
    }
    String selectionText(int index){
        Slot selected=slot(index);ZonedDateTime from=Instant.ofEpochMilli(selected.start).atZone(VIENNA),until=Instant.ofEpochMilli(selected.end).atZone(VIENNA);
        boolean offsets=count!=96||!from.getOffset().equals(until.getOffset());
        String first=CLOCK.format(from),last=CLOCK.format(until);
        if(selected.end==end)last="24:00";
        if(offsets){first+=" (UTC"+from.getOffset()+")";last+=" (UTC"+until.getOffset()+")";}
        String period=first+"–"+last+" Uhr";
        if(selected.kwh==null)return period+" · Kein Messwert vorhanden.";
        String quality="measured".equals(selected.quality)?"gemessen":"substitute".equals(selected.quality)?"Ersatzwert":"Qualität unbestätigt";
        return period+" · "+number(selected.kwh)+" kWh · "+quality+".";
    }
    String description(){return DATE.format(date)+". Verbrauch in kWh je Viertelstunde. "+present+" von "+count+" Werten vorhanden. "+missing+" Lücken. Fehlende Werte sind kein Nullverbrauch.";}
}
