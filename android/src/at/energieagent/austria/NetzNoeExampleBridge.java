package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import java.util.Map;
import org.json.JSONObject;

/** Fixed canonical NÖ example only. No credential, URL or personal-profile input. */
public final class NetzNoeExampleBridge {
    private final NetzNoeExampleSession session;
    NetzNoeExampleBridge(NetzNoeExampleSession session){if(session==null)throw new IllegalArgumentException("missing-example-session");this.session=session;}
    private static String encode(Map<String,Object> value){return new JSONObject(value).toString();}
    private static String failure(){return "{\"ok\":false,\"code\":\"unavailable\"}";}
    @JavascriptInterface public String beginExample(){try{return encode(session.beginExample());}catch(Exception error){return failure();}}
    @JavascriptInterface public String confirmExample(String owner,String meter,boolean confirmed){try{return encode(session.confirmExample(owner,meter,confirmed));}catch(Exception error){return failure();}}
    @JavascriptInterface public String readYesterdayExample(String owner){try{return encode(session.readYesterdayExample(owner));}catch(Exception error){return failure();}}
    @JavascriptInterface public String readDayExample(String owner,String date){try{return encode(session.readDayExample(owner,date));}catch(Exception error){return failure();}}
    @JavascriptInterface public String disconnectExample(String owner){try{return encode(session.disconnectExample(owner));}catch(Exception error){return failure();}}
    @JavascriptInterface public String historySnapshotExample(String owner){try{return encode(session.historySnapshotExample(owner));}catch(Exception error){return failure();}}
    @JavascriptInterface public String enableHistoryExample(String owner,boolean confirmed){try{return encode(session.enableHistoryExample(owner,confirmed));}catch(Exception error){return failure();}}
    @JavascriptInterface public String storeHistoryOnceExample(String owner,boolean confirmed){try{return encode(session.storeHistoryOnceExample(owner,confirmed));}catch(Exception error){return failure();}}
    @JavascriptInterface public String pauseHistoryExample(String owner,boolean confirmed){try{return encode(session.pauseHistoryExample(owner,confirmed));}catch(Exception error){return failure();}}
    @JavascriptInterface public String clearHistoryExample(String owner,boolean confirmed){try{return encode(session.clearHistoryExample(owner,confirmed));}catch(Exception error){return failure();}}
    void close(){session.close();}
}
