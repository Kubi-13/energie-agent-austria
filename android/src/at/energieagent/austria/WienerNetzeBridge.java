package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import java.util.Map;
import org.json.JSONObject;

/** Example-only scoped bridge. No credential/key/URL input or export. Optional
 * example-access vault exposes only state and confirmed save/rotate/clear actions.
 */
public final class WienerNetzeBridge {
    private final WienerNetzeSession session;
    WienerNetzeBridge(WienerNetzeSession session) {
        if (session == null) throw new IllegalArgumentException("missing-example-session");
        this.session = session;
    }
    private static String encode(Map<String, Object> value) { return new JSONObject(value).toString(); }
    private static String failure() { return "{\"ok\":false,\"code\":\"unavailable\"}"; }
    @JavascriptInterface public String beginExample() {
        try { return encode(session.beginExample()); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String confirmExample(String owner, String meterId, boolean confirmed) {
        try { return encode(session.confirmExample(owner, meterId, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String readYesterdayExample(String owner) {
        try { return encode(session.readYesterdayExample(owner)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String readDayExample(String owner, String date) {
        try { return encode(session.readDayExample(owner, date)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String accessStatusExample(String owner) {
        try { return encode(session.accessStatusExample(owner)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String saveAccessExample(String owner, boolean confirmed) {
        try { return encode(session.saveAccessExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String rotateAccessExample(String owner, boolean confirmed) {
        try { return encode(session.rotateAccessExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String clearAccessExample(String owner, boolean confirmed) {
        try { return encode(session.clearAccessExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String disconnectExample(String owner) {
        try { return encode(session.disconnectExample(owner)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String historySnapshotExample(String owner) {
        try { return encode(session.historySnapshotExample(owner)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String enableHistoryExample(String owner, boolean confirmed) {
        try { return encode(session.enableHistoryExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String storeHistoryOnceExample(String owner, boolean confirmed) {
        try { return encode(session.storeHistoryOnceExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String pauseHistoryExample(String owner, boolean confirmed) {
        try { return encode(session.pauseHistoryExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    @JavascriptInterface public String clearHistoryExample(String owner, boolean confirmed) {
        try { return encode(session.clearHistoryExample(owner, confirmed)); } catch (Exception ignored) { return failure(); }
    }
    void close() { session.close(); }
}
