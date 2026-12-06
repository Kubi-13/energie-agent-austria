package at.energieagent.austria;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.io.File;

/** Fixed invoice-only boundaries. No arbitrary paths, URLs or legacy household fields. */
public final class InvoicePolicy {
    public static final int MAX_IMAGE_BYTES = 20 * 1024 * 1024;
    public static final long MAX_SOURCE_PIXELS = 40_000_000L;
    public static final long MAX_OUTPUT_PIXELS = 4_000_000L;
    public static final int MAX_JPEG_BYTES = 4 * 1024 * 1024;
    private static final Pattern ID = Pattern.compile("[a-f0-9]{32}");
    private static final Pattern SETUP = Pattern.compile("\\{\"version\":1,\"meterId\":\"(AT[0-9]{11}[0-9A-Z]{20})\",\"operatorId\":\"([a-z-]{1,40}|markt-at[0-9]{6})\"\\}");
    private static final Set<String> OPERATORS = new HashSet<>(Arrays.asList(
        "wienernetze", "netz-noe", "netz-burgenland", "kaernten-netz", "netz-ooe", "salzburg-netz",
        "energienetze-steiermark", "tinetz", "vorarlberg-netz", "evk", "linz-netz", "stromnetz-graz",
        "ikb", "energie-klagenfurt", "eww", "feistritzwerke", "stadtwerke-feldkirch", "hallag",
        "stadtwerke-judenburg", "stadtwerke-kapfenberg", "other"));
    // Same public market codes as the local operator directory.
    private static final Set<String> MARKET_OPERATORS = new HashSet<>(Arrays.asList(
        "002110", "002120", "002130", "002210", "002220", "002230", "002250", "002270", "002280",
        "002300", "002400", "002900", "002910", "003200", "003310", "003460", "003470", "003510",
        "003520", "003540", "003570", "003580", "003590", "003900", "003910", "003920", "004110",
        "004120", "005110", "005130", "005140", "005150", "005160", "005210", "005320", "005330",
        "005350", "005370", "005460", "005470", "005480", "005490", "005530", "005540", "005600",
        "005610", "005630", "005650", "005670", "005690", "006210", "006220", "006240", "006250",
        "007240", "008110", "008120", "008140", "008150", "008180", "008190", "008210", "008250",
        "008310", "008330", "008350", "008360", "008370", "008390", "008410", "008420", "008430",
        "008440", "008460", "008470", "008490", "008510", "008540", "008550", "008560", "008570",
        "008580", "008620", "008630", "008650", "008690", "008720", "008730", "008740", "008770",
        "008850", "008910", "008930", "008950", "008970", "008990", "009220"));
    private static final Set<String> AUTHORITIES = new HashSet<>(Arrays.asList("com.android.providers.media.documents", "com.android.externalstorage.documents", "com.android.providers.downloads.documents"));
    private InvoicePolicy() {}
    public static boolean requestId(String value) { return value != null && ID.matcher(value).matches(); }
    public static boolean localAuthority(String value) { return AUTHORITIES.contains(value); }
    public static boolean imageMime(String value) { return "image/jpeg".equals(value) || "image/png".equals(value) || "image/webp".equals(value); }
    public static boolean deleted(File file) {
        if (file == null) return true;
        try { return !file.exists() || (file.delete() && !file.exists()); }
        catch (RuntimeException failure) { return false; }
    }
    public static int sampleSize(int width, int height) {
        if (width <= 0 || height <= 0 || width > 20000 || height > 20000 || (long) width * height > MAX_SOURCE_PIXELS) throw new IllegalArgumentException("image-size");
        int sample = 1;
        while (((width + sample - 1L) / sample) * ((height + sample - 1L) / sample) > MAX_OUTPUT_PIXELS) sample *= 2;
        return sample;
    }
    public static String setup(String text) {
        if (text == null || text.length() > 256) throw new IllegalArgumentException("invalid-setup");
        Matcher match = SETUP.matcher(text);
        if (!match.matches()) throw new IllegalArgumentException("invalid-setup");
        String operator = match.group(2);
        if (!OPERATORS.contains(operator) && !(operator.startsWith("markt-at") && MARKET_OPERATORS.contains(operator.substring(8)))) {
            throw new IllegalArgumentException("invalid-setup");
        }
        return text;
    }
}
