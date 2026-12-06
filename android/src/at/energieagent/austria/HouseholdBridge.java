package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import org.json.JSONObject;

/** Only the new household record with explicit revision checks; no path/key selection. */
public final class HouseholdBridge {
    private final HouseholdLease lease;
    HouseholdBridge(EncryptedStore store) { lease = new HouseholdLease(store); }
    @JavascriptInterface public String read() {
        try {
            HouseholdLease.Snapshot result = lease.read();
            return "{\"ok\":true,\"value\":" + (result.value == null ? "null" : JSONObject.quote(result.value))
                + ",\"revision\":" + JSONObject.quote(result.revision) + "}";
        } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String write(String text, String expectedRevision) {
        try { return success(lease.write(text, expectedRevision)); }
        catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String remove(String expectedRevision) {
        try { return success(lease.remove(expectedRevision)); }
        catch (Exception ignored) { return failure(); }
    }
    private String success(String revision) { return "{\"ok\":true,\"revision\":" + JSONObject.quote(revision) + "}"; }
    private String failure() {
        String revision = lease.failureRevision();
        return revision == null ? "{\"ok\":false}" : "{\"ok\":false,\"revision\":" + JSONObject.quote(revision) + "}";
    }
    void close() { lease.close(); }
}
