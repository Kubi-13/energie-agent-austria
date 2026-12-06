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
    public static final String API_PORTAL_URL = "https://api-portal.wienerstadtwerke.at/portal/auth/login";
    public static final String OPERATOR_DIRECTORY_URL = "https://www.e-control.at/de/konsumenten/strom-und-gasnetzbetreiber-finden";
    public static final String SUPPLIER_DIRECTORY_URL = "https://www.e-control.at/de/konsumenten/anbieter-uebersicht";
    private static final Set<String> ASSETS = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
        "day.html", "day.css", "local-home.svg", "hausgarten.png", "icon.svg", "icons/icon-192.png",
        "modules/day-analysis.js", "modules/flow-demo.js", "modules/agent-port.js", "modules/source-registry.js", "modules/daily-read.js", "modules/wienernetze-demo.js", "modules/operator-directory.js", "modules/meter-catalog.js",
        "modules/comfort-analysis.js", "modules/net-tariff.js", "modules/connection-readiness.js", "modules/example-scenarios.js", "example-platform.js",
        "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js", "backup-platform.js", "household-platform.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
        "modules/local-store.js", "modules/local-service.js", "modules/consent-flow.js", "modules/local-view.js", "modules/meter-documents-view.js", "meter-documents-platform.js",
        "modules/invoice-parser.js", "modules/invoice-ocr.js", "modules/invoice-view.js", "vendor/invoice-ocr/CORE-LICENSE.txt", "vendor/invoice-ocr/TESSERACT-LICENSE.txt", "vendor/invoice-ocr/deu.traineddata", "vendor/invoice-ocr/manifest.json", "vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm", "modules/invoice-worker.js",
        "invoice-platform.js", "wienernetze-platform.js", "history-backup-platform.js", "android-boot.js"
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
        return mainFrame && gesture && "GET".equals(method) && (PORTAL_URL.equals(url) || API_PORTAL_URL.equals(url)
            || OPERATOR_DIRECTORY_URL.equals(url) || SUPPLIER_DIRECTORY_URL.equals(url));
    }
}
