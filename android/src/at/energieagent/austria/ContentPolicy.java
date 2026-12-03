package at.energieagent.austria;

import java.net.URI;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** Exact immutable bundle paths; no traversal, URL decoding, arbitrary IO, or network fallback. */
public final class ContentPolicy {
    public static final String ORIGIN = "https://appassets.androidplatform.net";
    public static final String START_URL = ORIGIN + "/day.html";
    public static final String PORTAL_URL = "https://smartmeter-web.wienernetze.at/";
    private static final Set<String> ASSETS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "day.html", "day.css", "local-home.svg", "icon.svg", "icons/icon-192.png",
        "modules/day-analysis.js", "modules/agent-port.js", "modules/source-registry.js", "modules/operator-directory.js", "modules/meter-catalog.js",
        "modules/local-store.js", "modules/local-service.js", "modules/local-view.js",
        "android-platform.js", "android-boot.js"
    )));

    private ContentPolicy() {}

    public static String asset(String url, String method) {
        if (!"GET".equals(method) || url == null || url.length() > 256) return null;
        try {
            URI uri = new URI(url);
            if (!"https".equals(uri.getScheme()) || !"appassets.androidplatform.net".equals(uri.getRawAuthority())
                || uri.getRawQuery() != null || uri.getRawFragment() != null) return null;
            String path = uri.getRawPath();
            if (path == null || !path.startsWith("/")) return null;
            String relative = path.substring(1);
            return ASSETS.contains(relative) ? relative : null;
        } catch (Exception ignored) { return null; }
    }

    public static boolean externalPortal(String url, boolean mainFrame, boolean gesture, String method) {
        return mainFrame && gesture && "GET".equals(method) && PORTAL_URL.equals(url);
    }
}
