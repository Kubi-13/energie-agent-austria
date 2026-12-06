package at.energieagent.austria;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Generated canonical examples, not any operator's wire protocol or real data. */
public final class CanonicalExampleDays {
    private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");
    private static final long QUARTER = 900000L;
    private CanonicalExampleDays() {}
    private static Map<String,Object> map(Object... fields) {
        Map<String,Object> result = new LinkedHashMap<>();
        for (int i=0;i<fields.length;i+=2) result.put((String)fields[i],fields[i+1]);
        return result;
    }
    public static Map<String,Object> day(ExampleScenario scenario, String meter, LocalDate date) {
        if (scenario == null || !scenario.accepts(meter) || date == null || date.getYear() < 2 || date.getYear() > 9998)
            throw new IllegalArgumentException("invalid-example-day");
        long start=date.atStartOfDay(VIENNA).toInstant().toEpochMilli(), end=date.plusDays(1).atStartOfDay(VIENNA).toInstant().toEpochMilli();
        List<Map<String,Object>> rows = new ArrayList<>();
        // Different fixed sample amounts make accidental cross-scope reuse visible.
        double kwh = scenario == ExampleScenario.NETZ_NOE ? 0.1875 : 0.25;
        for (long at=start;at<end;at+=QUARTER) rows.add(map("start",at,"end",at+QUARTER,"kwh",kwh,"quality","measured"));
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,
            "expectedIntervals",rows.size(),"intervals",rows,"receivedIntervals",rows.size(),"missingIntervals",0,"complete",true,"demo",true);
    }
    public static Map<String,Object> pair(ExampleScenario scenario, String meter, LocalDate date) {
        return map("day",day(scenario,meter,date),"referenceDay",day(scenario,meter,date.minusDays(7)));
    }
}
