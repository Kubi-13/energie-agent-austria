package at.energieagent.austria;

import java.net.InetAddress;
import java.net.MalformedURLException;
import java.net.URL;
import java.time.LocalDate;

/** Fixed read-only gateway request shapes. No caller-supplied host, path or URL.
 * These shapes are integration preparation, not confirmation of a mobile grant.
 */
public final class WienerNetzeApiPolicy {
    static final String ORIGIN = "https://api.wstw.at";
    static final String BASE = "/gateway/WN_SMART_METER_API/1.0/";
    private static final String METER = "AT[0-9A-Z]{31}";
    private WienerNetzeApiPolicy() { }

    static URL meters() { return url(ORIGIN + BASE + "zaehlpunkte?resultType=ALL"); }

    static URL values(String meter, LocalDate day) {
        if (meter == null || !meter.matches(METER) || day == null ||
                day.getYear() < 2000 || day.getYear() > 2099) throw new IllegalArgumentException("invalid-request");
        // Same bounded date preparation as the existing adapter. Provider date
        // boundary semantics still require real authorization/documentation review.
        return url(ORIGIN + BASE + "zaehlpunkte/" + meter + "/messwerte?wertetyp=QUARTER_HOUR&datumVon=" +
                day.minusDays(1) + "&datumBis=" + day.plusDays(1));
    }

    static void require(URL value) {
        if (value == null || !"https".equals(value.getProtocol()) || !"api.wstw.at".equals(value.getHost()) ||
                value.getPort() != -1 || value.getUserInfo() != null || value.getRef() != null) reject();
        String text = value.toExternalForm();
        if (text.equals(meters().toExternalForm())) return;
        String fixed = ORIGIN + BASE + "zaehlpunkte/";
        if (!text.startsWith(fixed)) reject();
        String tail = text.substring(fixed.length());
        if (!tail.matches(METER + "/messwerte\\?wertetyp=QUARTER_HOUR&datumVon=[0-9]{4}-[0-9]{2}-[0-9]{2}&datumBis=[0-9]{4}-[0-9]{2}-[0-9]{2}")) reject();
        int from = tail.indexOf("&datumVon=") + 10;
        int until = tail.indexOf("&datumBis=") + 10;
        try {
            LocalDate start = LocalDate.parse(tail.substring(from, from + 10));
            LocalDate end = LocalDate.parse(tail.substring(until, until + 10));
            if (!start.plusDays(2).equals(end) || start.getYear() < 1999 || end.getYear() > 2100) reject();
        } catch (RuntimeException error) { reject(); }
    }

    /** Defense in depth for a future system factory. Reserved and local
     * destinations are rejected without probing them. Trusted-host TLS remains
     * mandatory; this is not a custom certificate or DNS pinning mechanism.
     */
    static boolean publicAddress(InetAddress address) {
        if (address == null || address.isAnyLocalAddress() || address.isLoopbackAddress() ||
                address.isLinkLocalAddress() || address.isSiteLocalAddress() || address.isMulticastAddress()) return false;
        byte[] raw = address.getAddress();
        if (raw.length == 4) {
            int a = raw[0] & 255, b = raw[1] & 255, c = raw[2] & 255;
            return !(a == 0 || a == 10 || a == 127 || a >= 224 ||
                    a == 100 && b >= 64 && b <= 127 || a == 169 && b == 254 ||
                    a == 172 && b >= 16 && b <= 31 || a == 192 && b == 168 ||
                    a == 192 && b == 0 || a == 192 && b == 2 || a == 192 && b == 88 && c == 99 ||
                    a == 198 && (b == 18 || b == 19 || b == 51 && c == 100) || a == 203 && b == 0 && c == 113);
        }
        if (raw.length != 16) return false;
        // Only global-unicast 2000::/3; exclude documentation and transition
        // ranges (including 6to4 and Teredo) instead of tunnelling to IPv4 LANs.
        int a = raw[0] & 255, b = raw[1] & 255, c = raw[2] & 255, d = raw[3] & 255;
        return (a & 0xe0) == 0x20 && !(a == 0x20 && b == 0x02) &&
                !(a == 0x20 && b == 0x01 && c == 0 && d == 0) &&
                !(a == 0x20 && b == 0x01 && c == 0x0d && d == 0xb8);
    }

    private static URL url(String text) {
        try { return new URL(text); } catch (MalformedURLException error) { throw new IllegalArgumentException("invalid-endpoint"); }
    }
    private static void reject() { throw new IllegalArgumentException("invalid-endpoint"); }
}
