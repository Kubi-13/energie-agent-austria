package at.energieagent.austria;

import java.io.IOException;
import java.util.regex.Pattern;

/** Allows only the fixed measurement CSV schema through the document picker. */
final class MeasurementFilePolicy {
    static final String FILE_NAME = "Energie-Agent-Austria-Messwerte.csv";
    private static final String HEADER = "Datum_Wien;Beginn_UTC;Ende_UTC;Verbrauch_kWh;Qualitaet";
    private static final String DATE = "[0-9]{4}-[0-9]{2}-[0-9]{2}";
    private static final String TIME = DATE + "T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.000Z";
    private static final String NUMBER = "[0-9]{1,7}(?:,[0-9]{1,24})?(?:e[+-]?[0-9]{1,3})?";
    private static final Pattern ROW = Pattern.compile(DATE + ";" + TIME + ";" + TIME
        + ";(?:" + NUMBER + ";(?:gemessen|unbekannt)|;fehlt)");
    private static final int MAX_ROWS = 3200;
    private static final int MAX_LINE = 128;

    private MeasurementFilePolicy() {}

    static String csv(String text) throws IOException {
        if (text == null || text.length() > HEADER.length() + 1 + MAX_ROWS * (MAX_LINE + 1)
            || !text.startsWith(HEADER + "\n") || !text.endsWith("\n")) throw new IOException("invalid-csv");
        int start = HEADER.length() + 1, rows = 0;
        boolean hasValue = false;
        while (start < text.length()) {
            int end = text.indexOf('\n', start);
            if (end < 0 || end - start > MAX_LINE || ++rows > MAX_ROWS) throw new IOException("invalid-csv");
            String row = text.substring(start, end);
            if (!ROW.matcher(row).matches()) throw new IOException("invalid-csv");
            hasValue |= !row.endsWith(";fehlt");
            start = end + 1;
        }
        if (!hasValue) throw new IOException("empty-csv");
        return text;
    }
}
