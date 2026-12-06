package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import org.json.JSONObject;

/** Only explicitly confirmed invoice identifiers. This lease is separate from NativeBridge. */
public final class InvoiceSetupBridge {
    private static final Object LOCK = new Object();
    private static InvoiceSetupBridge current;
    private final EncryptedStore store;
    private boolean closed;
    InvoiceSetupBridge(EncryptedStore store) {
        this.store = store;
        synchronized (LOCK) { if (current != null) current.closed = true; current = this; }
    }
    private void check() { if (closed || current != this) throw new IllegalStateException("closed"); }
    @JavascriptInterface public String read() {
        synchronized (LOCK) { try {
            check(); String value = store.read(); if (value != null) InvoicePolicy.setup(value);
            return "{\"ok\":true,\"value\":" + (value == null ? "null" : JSONObject.quote(value)) + "}";
        } catch (Exception ignored) { return "{\"ok\":false}"; } }
    }
    @JavascriptInterface public String save(String value) {
        synchronized (LOCK) { try { check(); store.write(InvoicePolicy.setup(value)); return "{\"ok\":true}"; }
        catch (Exception ignored) { return "{\"ok\":false}"; } }
    }
    @JavascriptInterface public String clear() {
        synchronized (LOCK) { try { check(); store.remove(); return "{\"ok\":true}"; }
        catch (Exception ignored) { return "{\"ok\":false}"; } }
    }
    void close() { synchronized (LOCK) { closed = true; if (current == this) current = null; } }
}
