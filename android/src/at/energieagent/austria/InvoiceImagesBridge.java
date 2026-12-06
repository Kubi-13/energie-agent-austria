package at.energieagent.austria;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.InputStream;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

/** Fixed request/result bridge. No file descriptors or untrusted content URIs reach JavaScript. */
public final class InvoiceImagesBridge {
    static final int PICK = 7381, CAMERA = 7382, PERMISSION = 7383;
    static final int CAMERA_RETRY_FIRST = 16384, CAMERA_ATTEMPT_LIMIT = 256;
    private final Activity activity;
    private final WebView web;
    private final boolean legacyCacheClean;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final ExecutorService streamCloser = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final AtomicReference<InputStream> activeInput = new AtomicReference<>();
    private InvoiceReadDeadline readDeadline;
    private volatile String pending;
    private volatile long generation;
    private Future<?> processing;
    private AlertDialog dialog;
    private volatile boolean closed;
    private boolean awaitingPermission;
    private boolean meterPurpose;
    private int awaitingResult;
    private InvoiceCapture.Ticket capture;
    // Never reuse a camera result code within this bridge lifetime. A delayed
    // duplicate result from an earlier Activity must not own a newer attempt.
    private int cameraAttempts;

    InvoiceImagesBridge(Activity activity, WebView web) {
        this.activity = activity; this.web = web;
        legacyCacheClean = InvoiceImage.cleanLegacyCache(activity);
    }
    @JavascriptInterface public void requestImage(String mode, String requestId) {
        request(mode, requestId, false);
    }
    @JavascriptInterface public void requestMeterImage(String mode, String requestId) {
        request(mode, requestId, true);
    }
    private void request(String mode, String requestId, boolean forMeter) {
        if (!InvoicePolicy.requestId(requestId) || !("camera".equals(mode) || "file".equals(mode))) return;
        main.post(() -> {
            if (closed || !ContentPolicy.START_URL.equals(web.getUrl()) || !activity.hasWindowFocus()) { emit(requestId, "error", null); return; }
            if (!legacyCacheClean) { cleanupMessage(); emit(requestId, "error", null); return; }
            if (pending != null || awaitingResult != 0 || awaitingPermission) { emit(requestId, "error", null); return; }
            pending = requestId;
            meterPurpose = forMeter;
            generation++;
            final long requestGeneration = generation;
            // Permission dialogs, photography and the system document picker
            // belong to the person. No stream or decoded image is held here.
            readDeadline = new InvoiceReadDeadline(new InvoiceReadDeadline.Scheduler() {
                @Override public boolean postDelayed(Runnable action, long delay) { return main.postDelayed(action, delay); }
                @Override public void removeCallbacks(Runnable action) { main.removeCallbacks(action); }
            }, () -> { if (requestGeneration == generation && requestId.equals(pending)) finish("error", null); });
            showChoice(forMeter ? "Zählerbild auf diesem Gerät lesen" : "Rechnung auf diesem Gerät lesen",
                forMeter ? ("camera".equals(mode) ? "Die App öffnet jetzt ihre Kamera. Code und Foto werden nur auf diesem Gerät geprüft. Erst deine spätere ausdrückliche Bestätigung speichert eine verschlüsselte Kopie."
                    : "Wähle ein Zählerbild auf diesem Gerät. Erst deine spätere ausdrückliche Bestätigung speichert eine verschlüsselte Kopie in der App.")
                    : ("camera".equals(mode) ? "Die App öffnet jetzt ihre Kamera. Das Foto wird auf diesem Gerät ausgewertet und danach verworfen."
                    : "Wähle ein bereits auf diesem Gerät gespeichertes Rechnungsbild."),
                "Fortfahren", mode);
        });
    }
    private void showChoice(String title, String message, String action, String mode) {
        String requestId = pending;
        dialog = new AlertDialog.Builder(activity).setTitle(title).setMessage(message)
            .setPositiveButton(action, (value, which) -> { dialog = null; if (requestId.equals(pending)) begin(mode); })
            .setNegativeButton("Abbrechen", (value, which) -> finish("cancelled", null))
            .setOnCancelListener(value -> finish("cancelled", null)).create();
        dialog.show();
        dialog.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
    }
    @JavascriptInterface public void cancelImage(String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        main.post(() -> { if (requestId.equals(pending)) finish("cancelled", null); });
    }
    private void begin(String mode) {
        if (closed || pending == null || awaitingResult != 0 || awaitingPermission) return;
        try {
            if ("camera".equals(mode)) {
                if (activity.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    awaitingPermission = true; activity.requestPermissions(new String[]{Manifest.permission.CAMERA}, PERMISSION); return;
                }
                launchCamera();
            } else {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/jpeg", "image/png", "image/webp"});
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true); intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                awaitingResult = PICK; activity.startActivityForResult(intent, PICK);
            }
        } catch (Exception failure) { awaitingResult = 0; awaitingPermission = false; finish("error", null); }
    }
    private void launchCamera() {
        if (awaitingResult != 0 || capture != null) return;
        if (cameraAttempts >= CAMERA_ATTEMPT_LIMIT) throw new IllegalStateException("camera-attempt-limit");
        final int requestCode = cameraAttempts == 0 ? CAMERA : CAMERA_RETRY_FIRST + cameraAttempts - 1;
        cameraAttempts++;
        capture = InvoiceCapture.PROCESS.begin();
        Intent intent = new Intent(activity, InvoiceCameraActivity.class);
        intent.putExtra(InvoiceCameraActivity.CAPTURE_TOKEN, capture.token);
        intent.putExtra(InvoiceCameraActivity.METER_PURPOSE, meterPurpose);
        awaitingResult = requestCode;
        activity.startActivityForResult(intent, requestCode);
    }
    static boolean isCameraRequestCode(int code) {
        return code == CAMERA || (code >= CAMERA_RETRY_FIRST && code < CAMERA_RETRY_FIRST + CAMERA_ATTEMPT_LIMIT - 1);
    }
    boolean permissionResult(int requestCode, int[] results) {
        if (requestCode != PERMISSION) return false;
        // A permission callback belongs only to the one outstanding prompt.
        // Replayed callbacks must not launch or cancel another camera/picker.
        if (!awaitingPermission) return true;
        awaitingPermission = false;
        if (pending == null || closed) return true;
        if (results != null && results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED) {
            try { launchCamera(); } catch (Exception failure) { awaitingResult = 0; finish("error", null); }
        } else {
            showChoice("Kamera nicht freigegeben", meterPurpose ? "Du kannst stattdessen ein Zählerbild von diesem Gerät auswählen." : "Du kannst stattdessen ein Rechnungsfoto von diesem Gerät auswählen.",
                "Bild auswählen", "file");
        }
        return true;
    }
    boolean activityResult(int requestCode, int resultCode, Intent data) {
        final boolean cameraRequest = isCameraRequestCode(requestCode);
        if (requestCode != PICK && !cameraRequest) return false;
        if (awaitingResult != requestCode) return true;
        if (cameraRequest && resultCode == InvoiceCameraActivity.RESULT_RETRY) {
            // A cancellation may have disposed the ticket while Android was
            // returning this exact Activity. Acknowledge it without restarting.
            if (closed || pending == null) {
                awaitingResult = 0;
                InvoiceCapture.PROCESS.cancel(capture); capture = null;
                return true;
            }
            // A private camera retry is bound both to this request code and its
            // current single-use ticket; no result URI or image is accepted.
            boolean matchingTicket = false;
            try { matchingTicket = capture != null && data != null && capture.token.equals(data.getStringExtra(InvoiceCameraActivity.CAPTURE_TOKEN)); }
            catch (RuntimeException invalid) { /* Refuse malformed private result. */ }
            if (!matchingTicket) return true;
            awaitingResult = 0;
            InvoiceCapture.PROCESS.cancel(capture); capture = null;
            try { begin("camera"); }
            catch (RuntimeException unavailable) { awaitingResult = 0; finish("error", null); }
            return true;
        }
        awaitingResult = 0;
        if (closed || pending == null) return true;
        if (resultCode != Activity.RESULT_OK) { finish("cancelled", null); return true; }
        final String requestId = pending;
        final long requestGeneration = generation;
        final InvoiceCapture.Ticket cameraTicket = cameraRequest ? capture : null;
        Uri chosen = null;
        final boolean grantedRead = data != null && (data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0;
        try {
            if (requestCode == PICK) {
                chosen = data == null ? null : data.getData();
                if (chosen == null || !"content".equals(chosen.getScheme()) || !InvoicePolicy.localAuthority(chosen.getAuthority()) || chosen.getFragment() != null || chosen.getQuery() != null) throw new IllegalStateException();
                if (data.getClipData() != null && (data.getClipData().getItemCount() != 1 || !chosen.equals(data.getClipData().getItemAt(0).getUri()))) throw new IllegalStateException();
                if (!grantedRead) throw new IllegalStateException();
            } else if (cameraTicket == null) throw new IllegalStateException();
        } catch (Exception failure) { finish("error", null); return true; }
        final Uri inputUri = chosen;
        // From this point, validation and reading are active bounded work.
        // Provider calls can block, so they run on the existing single worker.
        if (readDeadline == null || !readDeadline.startProcessing()) { finish("error", null); return true; }
        emit(requestId, "processing", null);
        try { processing = executor.submit(() -> {
            if (closed || requestGeneration != generation || !requestId.equals(pending) || Thread.currentThread().isInterrupted()) return;
            byte[] jpeg = null;
            String resultStatus = "error", resultURL = null;
            try {
                if (cameraTicket == null) validateDocument(inputUri, grantedRead);
                if (closed || requestGeneration != generation || !requestId.equals(pending) || Thread.currentThread().isInterrupted()) throw new IllegalStateException();
                jpeg = cameraTicket == null ? readDocument(inputUri, requestGeneration) : InvoiceCapture.PROCESS.take(cameraTicket);
                if (jpeg == null || closed || requestGeneration != generation || Thread.currentThread().isInterrupted()) throw new IllegalStateException();
                resultURL = "data:image/jpeg;base64," + Base64.encodeToString(jpeg, Base64.NO_WRAP);
                resultStatus = "ok";
            } catch (Exception | OutOfMemoryError failure) {
                resultStatus = "error"; resultURL = null;
            } finally {
                if (jpeg != null) Arrays.fill(jpeg, (byte) 0);
            }
            final String deliveredStatus = resultStatus, deliveredURL = resultURL;
            main.post(() -> {
                if (!closed && requestGeneration == generation && requestId.equals(pending)) finish(deliveredStatus, deliveredURL);
            });
        }); } catch (RuntimeException failure) { finish("error", null); }
        return true;
    }
    private void validateDocument(Uri chosen, boolean grantedRead) {
        ProviderInfo provider = activity.getPackageManager().resolveContentProvider(chosen.getAuthority(), 0);
        if (provider == null || provider.applicationInfo == null || provider.applicationInfo.uid == Process.myUid()
            || (provider.applicationInfo.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) == 0) throw new IllegalStateException();
        if (!grantedRead || activity.checkUriPermission(chosen, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED) throw new IllegalStateException();
        if (!InvoicePolicy.imageMime(activity.getContentResolver().getType(chosen))) throw new IllegalStateException();
    }
    private byte[] readDocument(Uri inputUri, long requestGeneration) throws Exception {
        try (InputStream input = activity.getContentResolver().openInputStream(inputUri)) {
            if (input == null) throw new IllegalStateException();
            activeInput.set(input);
            if (closed || requestGeneration != generation || Thread.currentThread().isInterrupted()) throw new IllegalStateException();
            return InvoiceImage.sanitize(InvoiceImage.read(input));
        } finally {
            activeInput.set(null);
        }
    }
    private void emit(String requestId, String status, String dataURL) {
        if (closed || !ContentPolicy.START_URL.equals(web.getUrl())) return;
        try {
            JSONObject detail = new JSONObject().put("requestId", requestId).put("status", status);
            if (dataURL != null) detail.put("dataURL", dataURL);
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('eaa-invoice-image',{detail:" + detail.toString() + "}));", null);
        } catch (Exception ignored) { /* Lifecycle changes discard results instead of navigating. */ }
    }
    private void finish(String status, String dataURL) {
        String requestId = pending; pending = null;
        generation++;
        if (readDeadline != null) { readDeadline.cancel(); readDeadline = null; }
        if (processing != null) { processing.cancel(true); processing = null; }
        closeInputOffMain();
        if (dialog != null) { dialog.dismiss(); dialog = null; }
        if (awaitingResult != 0) activity.finishActivity(awaitingResult);
        // Keep a cancelled external request blocked until Android acknowledges it.
        // Otherwise its late result could be mistaken for a newly started capture.
        InvoiceCapture.PROCESS.cancel(capture);
        capture = null;
        if (requestId != null) emit(requestId, status, dataURL);
    }
    private void cleanupMessage() {
        if (!closed) Toast.makeText(activity, "Ein altes Rechnungsfoto konnte nicht entfernt werden. Bitte die App neu starten.", Toast.LENGTH_LONG).show();
    }
    private void closeInputOffMain() {
        InputStream input = activeInput.getAndSet(null);
        if (input == null) return;
        try { streamCloser.execute(() -> { try { input.close(); } catch (Exception ignored) {} }); }
        catch (RuntimeException unavailable) { activeInput.compareAndSet(null, input); }
        // A provider may block even close(). The executors/queues remain bounded; no UI-thread wait.
    }
    void pause() { if (awaitingResult == 0 && !awaitingPermission) finish("cancelled", null); }
    void close() { closed = true; finish("cancelled", null); executor.shutdownNow(); streamCloser.shutdown(); }
}
