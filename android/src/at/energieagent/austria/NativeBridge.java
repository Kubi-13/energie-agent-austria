package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import org.json.JSONObject;

/** The entire JS-to-native API; no paths, URLs, credentials, or diagnostic exceptions cross it. */
public final class NativeBridge {
    private static final String OK = "{\"ok\":true}";
    private static final String ERROR = "{\"ok\":false}";
    private final StoreLease lease;
    NativeBridge(EncryptedStore store) { lease = new StoreLease(store); }

    @JavascriptInterface public String read() {
        try {
            String value = lease.read();
            return "{\"ok\":true,\"value\":" + (value == null ? "null" : JSONObject.quote(value)) + "}";
        } catch (Exception ignored) { return ERROR; }
    }
    @JavascriptInterface public String write(String text) {
        try { lease.write(text); return OK; }
        catch (Exception ignored) { return ERROR; }
    }
    @JavascriptInterface public String remove() {
        try { lease.remove(); return OK; }
        catch (Exception ignored) { return ERROR; }
    }
    void close() { lease.close(); }
}
