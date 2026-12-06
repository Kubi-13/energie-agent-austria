package at.energieagent.austria;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.provider.DocumentsContract;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

/** Explicit single-file SAF bridge for encrypted backups and a fixed measurement CSV export. */
public final class BackupFilesBridge {
    private static final int OPEN = 7411, SAVE = 7412;
    private final Activity activity;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final ExecutorService closer = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final AtomicReference<Closeable> stream = new AtomicReference<>();
    private volatile String pending;
    private volatile long generation;
    private volatile boolean closed;
    private String payload;
    private boolean writing, measurements, awaitingResult;
    private Future<?> processing;
    private Runnable timeout;

    BackupFilesBridge(Activity activity, WebView web) { this.activity = activity; this.web = web; }
    @JavascriptInterface public void open(String requestId) { begin(requestId, null, false); }
    @JavascriptInterface public void save(String text, String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        try { BackupTransferBudget.requireLength(text == null ? -1 : text.length()); BackupFilePolicy.envelope(text); }
        catch (Exception | OutOfMemoryError failure) { main.post(() -> emit(requestId, resourceStatus(failure), null)); return; }
        begin(requestId, text, false);
    }
    @JavascriptInterface public void saveMeasurements(String text, String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        try { MeasurementFilePolicy.csv(text); }
        catch (Exception failure) { main.post(() -> emit(requestId, "error", null)); return; }
        begin(requestId, text, true);
    }
    @JavascriptInterface public void cancel(String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        main.post(() -> { if (requestId.equals(pending)) finish("cancelled", null); });
    }
    private void begin(String requestId, String text, boolean csv) {
        if (!InvoicePolicy.requestId(requestId)) return;
        main.post(() -> {
            if (closed || !ContentPolicy.START_URL.equals(web.getUrl()) || !activity.hasWindowFocus() || pending != null || awaitingResult) {
                emit(requestId, "error", null); return;
            }
            if (!csv && text != null) {
                try { BackupTransferBudget.requireLength(text.length()); }
                catch (IOException failure) { emit(requestId, "resource-limit", null); return; }
            }
            pending = requestId; payload = text; writing = text != null; measurements = csv; generation++;
            timeout = () -> { if (requestId.equals(pending)) finish("error", null); };
            main.postDelayed(timeout, 180000);
            try {
                Intent intent = new Intent(writing ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT)
                    .setType(csv ? "text/csv" : writing ? "application/octet-stream" : "*/*").addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true); intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | (writing ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0));
                if (writing) intent.putExtra(Intent.EXTRA_TITLE, csv ? MeasurementFilePolicy.FILE_NAME : BackupFilePolicy.FILE_NAME);
                awaitingResult = true; activity.startActivityForResult(intent, writing ? SAVE : OPEN);
            } catch (Exception failure) { awaitingResult = false; finish("error", null); }
        });
    }
    boolean activityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != OPEN && requestCode != SAVE) return false;
        awaitingResult = false;
        if (closed || pending == null) return true;
        if (resultCode != Activity.RESULT_OK) { finish("cancelled", null); return true; }
        if ((requestCode == SAVE) != writing) { finish("error", null); return true; }
        final Uri selected;
        try {
            selected = data == null ? null : data.getData();
            if (selected == null || !"content".equals(selected.getScheme()) || !InvoicePolicy.localAuthority(selected.getAuthority())
                || selected.getQuery() != null || selected.getFragment() != null || !DocumentsContract.isDocumentUri(activity, selected)
                || DocumentsContract.isTreeUri(selected)) throw new IOException("invalid-document");
            if (data.getClipData() != null && (data.getClipData().getItemCount() != 1 || !selected.equals(data.getClipData().getItemAt(0).getUri()))) throw new IOException("multiple-documents");
            ProviderInfo provider = activity.getPackageManager().resolveContentProvider(selected.getAuthority(), 0);
            if (provider == null || provider.applicationInfo == null || provider.applicationInfo.uid == Process.myUid()
                || (provider.applicationInfo.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) == 0) throw new IOException("nonlocal-provider");
            int required = Intent.FLAG_GRANT_READ_URI_PERMISSION | (writing ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0);
            if ((data.getFlags() & required) != required || activity.checkUriPermission(selected, Process.myPid(), Process.myUid(), required) != PackageManager.PERMISSION_GRANTED) throw new IOException("missing-grant");
        } catch (Exception failure) { finish("error", null); return true; }
        final String requestId = pending, text = payload;
        final long ticket = generation;
        final boolean save = writing, csv = measurements;
        payload = null;
        try { processing = work.submit(() -> {
            String result = null, status = "error";
            byte[] bytes = null;
            try {
                check(ticket);
                if (!csv && save) BackupTransferBudget.requireLength(text.length());
                if (save) {
                    // ACTION_CREATE_DOCUMENT creates a new file. Refuse a nonempty
                    // result as an additional guard; never truncate old backups.
                    try (InputStream input = activity.getContentResolver().openInputStream(selected)) {
                        if (input == null) throw new IOException("missing-input");
                        stream.set(input); check(ticket);
                        if (input.read() != -1) throw new IOException("existing-document");
                    } finally { stream.set(null); }
                    check(ticket);
                    bytes = (csv ? MeasurementFilePolicy.csv(text) : BackupFilePolicy.envelope(text)).getBytes(StandardCharsets.US_ASCII);
                    try (OutputStream output = activity.getContentResolver().openOutputStream(selected, "w")) {
                        if (output == null) throw new IOException("missing-output");
                        stream.set(output); check(ticket);
                        for (int offset = 0; offset < bytes.length; offset += 8192) {
                            check(ticket); output.write(bytes, offset, Math.min(8192, bytes.length - offset));
                        }
                        output.flush();
                    } finally { stream.set(null); }
                }
                check(ticket);
                try (InputStream input = activity.getContentResolver().openInputStream(selected)) {
                    if (input == null) throw new IOException("missing-input");
                    stream.set(input); check(ticket);
                    if (save) {
                        byte[] buffer = new byte[8192];
                        try {
                            int offset = 0;
                            while (offset < bytes.length) {
                                check(ticket);
                                int count = input.read(buffer, 0, Math.min(buffer.length, bytes.length - offset));
                                if (count <= 0) throw new IOException("write-not-verified");
                                for (int i = 0; i < count; i++) {
                                    if (buffer[i] != bytes[offset + i]) throw new IOException("write-not-verified");
                                }
                                offset += count;
                            }
                            if (input.read() != -1) throw new IOException("write-not-verified");
                        } finally { Arrays.fill(buffer, (byte) 0); }
                    } else result = BackupFilePolicy.read(input, BackupTransferBudget.currentLimit());
                } finally { stream.set(null); }
                check(ticket);
                status = "ok";
            } catch (Exception | OutOfMemoryError failure) { result = null; status = resourceStatus(failure); }
            finally { if (bytes != null) Arrays.fill(bytes, (byte) 0); }
            final String resultStatus = status, value = save ? null : result;
            main.post(() -> { if (!closed && ticket == generation && requestId.equals(pending)) finish(resultStatus, value); });
        }); } catch (RuntimeException failure) { finish("error", null); }
        return true;
    }
    private void check(long ticket) throws IOException {
        if (closed || ticket != generation || pending == null || Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
    }
    private void emit(String requestId, String status, String text) {
        if (closed || !ContentPolicy.START_URL.equals(web.getUrl())) return;
        try {
            if (text != null) BackupTransferBudget.requireLength(text.length());
            JSONObject detail = new JSONObject().put("requestId", requestId).put("status", status);
            if (text != null) detail.put("text", text);
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('eaa-backup-file',{detail:" + detail.toString() + "}));", null);
        } catch (OutOfMemoryError failure) { emitResourceLimit(requestId); }
        catch (Exception failure) { if ("backup-resource-limit".equals(failure.getMessage())) emitResourceLimit(requestId); }
    }
    private static String resourceStatus(Throwable failure) {
        return failure instanceof OutOfMemoryError || "backup-resource-limit".equals(failure.getMessage()) ? "resource-limit" : "error";
    }
    private void emitResourceLimit(String requestId) {
        if (closed || !InvoicePolicy.requestId(requestId) || !ContentPolicy.START_URL.equals(web.getUrl())) return;
        // Fixed, tiny fallback: no full payload, JSONObject or recursive retry.
        try { web.evaluateJavascript("window.dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId:'" + requestId + "',status:'resource-limit'}}));", null); }
        catch (Exception | OutOfMemoryError ignored) { /* JS timeout still ends the operation if the renderer has gone. */ }
    }
    private void finish(String status, String text) {
        String requestId = pending; pending = null; payload = null; writing = false; measurements = false; generation++;
        if (timeout != null) { main.removeCallbacks(timeout); timeout = null; }
        if (processing != null) { processing.cancel(true); processing = null; }
        Closeable open = stream.getAndSet(null);
        if (open != null) {
            try { closer.execute(() -> { try { open.close(); } catch (Exception ignored) {} }); }
            catch (RuntimeException unavailable) { stream.compareAndSet(null, open); }
        }
        if (awaitingResult) { activity.finishActivity(OPEN); activity.finishActivity(SAVE); }
        // Keep a cancelled picker blocked until Android acknowledges its result.
        if (requestId != null) emit(requestId, status, text);
    }
    void pause() { if (!awaitingResult) finish("cancelled", null); }
    void close() { finish("cancelled", null); closed = true; work.shutdownNow(); closer.shutdown(); }
}
