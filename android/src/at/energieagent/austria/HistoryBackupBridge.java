package at.energieagent.austria;

import android.webkit.JavascriptInterface;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONObject;

/** Three fixed local EXAMPLE-history actions. No paths, keys or other profile stores. */
public final class HistoryBackupBridge {
    private final ExampleHistoryController controller;
    private final HistoryBackupLease lease;
    private final ExampleScenario scenario;
    public HistoryBackupBridge(ExampleHistoryController controller) {
        if (controller == null) throw new IllegalArgumentException("Beispielverlauf fehlt.");
        this.controller = controller;
        scenario = controller.scenario();
        lease = controller.newBackupLease();
    }
    @JavascriptInterface public String snapshot() {
        try {
            ExampleHistory.BackupSnapshot result = controller.backupSnapshot(lease);
            Map<String,Object> response = new LinkedHashMap<>();
            response.put("history", result.history);
            response.put("revision", result.revision);
            return success(response);
        } catch (Exception error) { return failure(error); }
    }
    @JavascriptInterface public String planRestore(String portableJson) {
        final Map<String,Object> portable;
        try { portable = ExampleHistoryStorage.decodePortable(portableJson);if(!scenario.accepts((String)portable.get("meterId")))return fixed("invalid-request"); }
        catch (Exception error) { return fixed("invalid-request"); }
        try { return success(controller.planBackupRestore(lease, portable)); }
        catch (Exception error) { return failure(error); }
    }
    @JavascriptInterface public String restore(String portableJson, String expectedRevision, boolean confirmed) {
        if (!confirmed) return fixed("confirmation-required");
        final Map<String,Object> portable;
        try { portable = ExampleHistoryStorage.decodePortable(portableJson);if(!scenario.accepts((String)portable.get("meterId")))return fixed("invalid-request"); }
        catch (Exception error) { return fixed("invalid-request"); }
        try { return success(controller.restoreBackup(lease, portable, expectedRevision, true)); }
        catch (Exception error) { return failure(error); }
    }
    private static String success(Map<String,Object> result) throws Exception {
        Map<String,Object> response = new LinkedHashMap<>();
        response.put("ok", true);
        response.putAll(result);
        String text = new JSONObject(response).toString();
        if (text == null || text.length() > 1_200_000) throw new Exception();
        return text;
    }
    private static String fixed(String code) {
        return "{\"ok\":false,\"code\":\"" + code + "\"}";
    }
    private static String failure(Exception error) {
        String code = error instanceof HistoryBackupLease.BackupException
            ? ((HistoryBackupLease.BackupException) error).code() : "history-backup-unavailable";
        if (!code.equals("history-backup-unavailable") && !code.equals("history-backup-target-changed")
            && !code.equals("history-backup-conflict") && !code.equals("request-cancelled")
            && !code.equals("confirmation-required") && !code.equals("invalid-request")) {
            code = "history-backup-unavailable";
        }
        return fixed(code);
    }
    void close() { lease.close(); }
}
