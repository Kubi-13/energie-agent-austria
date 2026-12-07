package at.energieagent.austria;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.ProviderInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.NotFoundException;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.multi.GenericMultipleBarcodeReader;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local, fixed-purpose code/photo/PDF operations. It never navigates or resolves a decoded URL. */
public final class MeterDocumentsBridge {
    private static final String JPEG_PREFIX = "data:image/jpeg;base64,";
    private static final int SAVE_PDF = 7461;
    private static final int MAX_PDF_BYTES = 6 * 1024 * 1024;
    private final Activity activity;
    private final WebView web;
    private final MeterDocumentsStorage storage;
    private final Object gate = new Object();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final ExecutorService closer = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(1));
    private final AtomicReference<Closeable> openStream = new AtomicReference<>();
    private volatile String pending;
    private volatile long generation;
    private volatile boolean closed;
    private Future<?> processing;
    private Runnable timeout;
    private boolean awaitingResult;
    private byte[] pdfBytes;

    MeterDocumentsBridge(Activity activity, WebView web) {
        this.activity = activity;this.web = web;storage = new MeterDocumentsStorage(activity);
    }
    @JavascriptInterface public void request(String command, String payload, String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        if (payload != null) {
            try { BackupTransferBudget.requireLength(payload.length()); }
            catch (IOException failure) { main.post(() -> emit(requestId, "resource-limit", null));return; }
        }
        if (command == null || !Arrays.asList("decode", "list", "load", "save", "remove", "clear", "pdf", "snapshot", "planRestore", "restore").contains(command)
            || payload == null || payload.length() > (("restore".equals(command) || "planRestore".equals(command)) ? MeterDocumentsPolicy.MAX_ARCHIVE_CHARS + 4096 : 5_700_000)) { main.post(() -> emit(requestId, "error", null));return; }
        main.post(() -> {
            synchronized (gate) {
                if (closed || pending != null || awaitingResult || !ContentPolicy.START_URL.equals(web.getUrl()) || !activity.hasWindowFocus()) {
                    emit(requestId, "error", null);return;
                }
                pending = requestId;generation++;
            }
            long ticket = generation;
            timeout = () -> { if (requestId.equals(pending)) finish("error", null); };
            main.postDelayed(timeout, 180000);
            try { processing = work.submit(() -> execute(command, payload, requestId, ticket)); }
            catch (RuntimeException unavailable) { finish("error", null); }
        });
    }
    @JavascriptInterface public void cancel(String requestId) {
        if (!InvoicePolicy.requestId(requestId)) return;
        main.post(() -> { if (requestId.equals(pending)) finish("cancelled", null); });
    }
    private void execute(String command, String payload, String requestId, long ticket) {
        Object value = null;byte[] image = null, pdf = null;
        try {
            check(ticket);
            JSONObject data = new JSONObject(payload);
            if ("decode".equals(command)) {
                exact(data, "image");image = image(data.getString("image"));value = decode(image);
            } else if ("list".equals(command)) {
                exact(data);
                synchronized (gate) { check(ticket);value = storage.list(); }
            } else if ("load".equals(command)) {
                exact(data, "id");
                synchronized (gate) { check(ticket);value = storage.load(data.getString("id")); }
            } else if ("snapshot".equals(command)) {
                exact(data);check(ticket);value = storage.snapshot(BackupTransferBudget.currentPlaintextLimit());
            } else if ("planRestore".equals(command)) {
                exact(data, "documents");check(ticket);value = storage.planRestore(data.getJSONArray("documents"));
            } else if ("restore".equals(command)) {
                exact(data, "documents", "expectedRevision", "confirmed");confirmed(data);
                value = storage.restore(data.getJSONArray("documents"), data.getString("expectedRevision"), mutation -> {
                    // Cancellation and each individual write serialize; rollback only removes this import's new IDs.
                    synchronized (gate) { check(ticket);mutation.check(); }
                });
            } else if ("save".equals(command)) {
                exact(data, "image", "operatorId", "meterId", "serialNumber", "model", "confirmed");confirmed(data);
                String operator = MeterDocumentsStorage.nullableString(data, "operatorId"), meter = MeterDocumentsStorage.nullableString(data, "meterId");
                String serial = MeterDocumentsStorage.nullableString(data, "serialNumber"), model = MeterDocumentsStorage.nullableString(data, "model");
                MeterDocumentsPolicy.metadata(operator, meter, serial, model);
                image = compact(image(data.getString("image")));
                String clean = JPEG_PREFIX + Base64.encodeToString(image, Base64.NO_WRAP);
                // Cancellation and commit serialize. A closed view can never start a later write.
                synchronized (gate) { check(ticket);value = storage.save(clean, operator, meter, serial, model); }
            } else if ("remove".equals(command)) {
                exact(data, "id", "confirmed");confirmed(data);
                synchronized (gate) { check(ticket);storage.remove(data.getString("id")); }
                value = new JSONObject().put("removed", true);
            } else if ("clear".equals(command)) {
                exact(data, "confirmed");confirmed(data);
                synchronized (gate) { check(ticket);storage.clear(); }
                value = new JSONObject().put("removed", true);
            } else {
                exact(data, "id", "confirmed");confirmed(data);
                JSONObject document;
                synchronized (gate) { check(ticket);document = storage.load(data.getString("id")); }
                pdf = pdf(document);check(ticket);
                byte[] prepared = pdf;pdf = null;
                main.post(() -> beginPdf(requestId, ticket, prepared));return;
            }
            check(ticket);
            requireHandoffBudget(value);
            Object result = value;
            main.post(() -> { if (!closed && generation == ticket && requestId.equals(pending)) finish("ok", result); });
        } catch (Exception | OutOfMemoryError unavailable) {
            String status = unavailable instanceof OutOfMemoryError || "backup-resource-limit".equals(unavailable.getMessage()) ? "resource-limit" : "error";
            main.post(() -> { if (!closed && generation == ticket && requestId.equals(pending)) finish(status, null); });
        } finally {
            if (image != null) Arrays.fill(image, (byte) 0);
            if (pdf != null) Arrays.fill(pdf, (byte) 0);
        }
    }
    private static void exact(JSONObject object, String... names) throws IOException {
        if (object.length() != names.length) throw new IOException("invalid-fields");
        for (String name : names) if (!object.has(name)) throw new IOException("missing-field");
    }
    private static void confirmed(JSONObject data) throws Exception {
        if (!Boolean.TRUE.equals(data.get("confirmed"))) throw new IOException("confirmation-required");
    }
    private void check(long ticket) throws IOException {
        if (closed || ticket != generation || pending == null || Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
    }
    private static byte[] image(String text) throws Exception {
        if (text == null || !text.startsWith(JPEG_PREFIX) || text.length() > 5_600_000 || !text.substring(JPEG_PREFIX.length()).matches("[A-Za-z0-9+/]+={0,2}")) throw new IOException("invalid-image");
        byte[] bytes = Base64.decode(text.substring(JPEG_PREFIX.length()), Base64.NO_WRAP);
        if (bytes.length > MeterDocumentsPolicy.MAX_INPUT_JPEG_BYTES) { Arrays.fill(bytes, (byte) 0);throw new IOException("image-too-large"); }
        return InvoiceImage.sanitize(bytes);
    }
    private static byte[] compact(byte[] source) throws Exception {
        Bitmap decoded = null, scaled = null;
        try {
            decoded = BitmapFactory.decodeByteArray(source, 0, source.length);
            if (decoded == null) throw new IOException("invalid-image");
            double ratio = Math.min(1.0, 1600.0 / Math.max(decoded.getWidth(), decoded.getHeight()));
            scaled = Bitmap.createScaledBitmap(decoded, Math.max(1, (int) (decoded.getWidth() * ratio)), Math.max(1, (int) (decoded.getHeight() * ratio)), true);
            for (int quality : new int[]{85, 70, 55, 40}) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                if (!scaled.compress(Bitmap.CompressFormat.JPEG, quality, output)) throw new IOException("encoding-failed");
                if (output.size() <= MeterDocumentsPolicy.MAX_JPEG_BYTES) return output.toByteArray();
            }
            throw new IOException("photo-too-large");
        } finally {
            Arrays.fill(source, (byte) 0);
            if (scaled != null && scaled != decoded) scaled.recycle();if (decoded != null) decoded.recycle();
        }
    }
    private static JSONObject decode(byte[] jpeg) throws Exception {
        Bitmap bitmap = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
        if (bitmap == null) throw new IOException("invalid-image");
        int[] pixels = new int[bitmap.getWidth() * bitmap.getHeight()];
        try {
            int width = bitmap.getWidth(), height = bitmap.getHeight();bitmap.getPixels(pixels, 0, width, 0, 0, width, height);
            BinaryBitmap binary = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(width, height, pixels)));
            Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
            MultiFormatReader reader = new MultiFormatReader();reader.setHints(hints);
            Result[] results;
            try { results = new GenericMultipleBarcodeReader(reader).decodeMultiple(binary, hints); }
            catch (NotFoundException missing) { results = new Result[0]; }
            JSONArray codes = new JSONArray();Set<String> seen = new HashSet<>();
            for (Result result : results) {
                String text = result.getText();
                if (text == null || text.length() > MeterDocumentsPolicy.MAX_CODE_CHARS || !seen.add(text)) continue;
                if (codes.length() >= 16) throw new IOException("too-many-codes");
                codes.put(new JSONObject().put("text", text).put("format", result.getBarcodeFormat().toString()));
            }
            return new JSONObject().put("codes", codes);
        } finally { Arrays.fill(pixels, 0);bitmap.recycle(); }
    }
    private static byte[] pdf(JSONObject document) throws Exception {
        byte[] source = image(document.getString("image"));Bitmap bitmap = null;
        PdfDocument pdf = new PdfDocument();
        try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            bitmap = BitmapFactory.decodeByteArray(source, 0, source.length);
            if (bitmap == null) throw new IOException("invalid-image");
            PdfDocument.Page page = pdf.startPage(new PdfDocument.PageInfo.Builder(595, 842, 1).create());
            Canvas canvas = page.getCanvas();canvas.drawColor(Color.WHITE);
            Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);text.setColor(Color.BLACK);text.setTextSize(17);text.setFakeBoldText(true);
            canvas.drawText("Energie Agent Austria", 36, 45, text);text.setTextSize(14);canvas.drawText("Zaehlerunterlagen fuer den Elektriker", 36, 70, text);
            text.setFakeBoldText(false);text.setTextSize(10);
            float y = 95;
            String date = new java.text.SimpleDateFormat("dd.MM.yyyy HH:mm", java.util.Locale.GERMAN).format(new java.util.Date(document.getLong("createdAt")));
            canvas.drawText("Aufgenommen: " + date, 36, y, text);y += 18;
            for (String[] entry : new String[][]{{"operatorId", "Netzbetreiber-ID"}, {"meterId", "Bestaetigter Zaehlpunkt"}, {"serialNumber", "Zaehlernummer"}, {"model", "Modell"}}) {
                String value = MeterDocumentsStorage.nullableString(document, entry[0]);
                if (value != null) y = drawLines(canvas, text, entry[1] + " " + value, y);
            }
            float availableWidth = 523, availableHeight = 760 - y;
            float factor = Math.min(availableWidth / bitmap.getWidth(), availableHeight / bitmap.getHeight());
            float w = bitmap.getWidth() * factor, h = bitmap.getHeight() * factor;
            canvas.drawBitmap(bitmap, null, new RectF(36, y + 10, 36 + w, y + 10 + h), new Paint(Paint.FILTER_BITMAP_FLAG));
            text.setTextSize(9);canvas.drawText("Vom Nutzer ausgewaehlte Angaben. Ein Datenabruf wird damit nicht freigeschaltet.", 36, 810, text);
            pdf.finishPage(page);pdf.writeTo(output);
            if (output.size() > MAX_PDF_BYTES) throw new IOException("pdf-too-large");return output.toByteArray();
        } finally {
            try { pdf.close(); }
            finally { Arrays.fill(source, (byte) 0);if (bitmap != null) bitmap.recycle(); }
        }
    }
    private static float drawLines(Canvas canvas, Paint paint, String value, float y) {
        int start = 0;
        while (start < value.length()) {
            int count = paint.breakText(value, start, value.length(), true, 523, null);
            if (count < 1) count = 1;
            canvas.drawText(value, start, start + count, 36, y, paint);y += 16;start += count;
        }
        return y + 2;
    }
    private void beginPdf(String requestId, long ticket, byte[] bytes) {
        if (closed || generation != ticket || !requestId.equals(pending)) { Arrays.fill(bytes, (byte) 0);return; }
        pdfBytes = bytes;
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/pdf").addCategory(Intent.CATEGORY_OPENABLE);
            intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);intent.putExtra(Intent.EXTRA_TITLE, MeterDocumentsPolicy.PDF_NAME);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            awaitingResult = true;activity.startActivityForResult(intent, SAVE_PDF);
        } catch (Exception unavailable) { awaitingResult = false;finish("error", null); }
    }
    boolean activityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != SAVE_PDF) return false;
        awaitingResult = false;
        if (closed || pending == null) return true;
        if (resultCode != Activity.RESULT_OK) { finish("cancelled", null);return true; }
        Uri selected;
        try {
            selected = data == null ? null : data.getData();
            if (selected == null || !"content".equals(selected.getScheme()) || !InvoicePolicy.localAuthority(selected.getAuthority()) || selected.getQuery() != null || selected.getFragment() != null
                || !DocumentsContract.isDocumentUri(activity, selected) || DocumentsContract.isTreeUri(selected)) throw new IOException("invalid-document");
            if (data.getClipData() != null && (data.getClipData().getItemCount() != 1 || !selected.equals(data.getClipData().getItemAt(0).getUri()))) throw new IOException("multiple-documents");
            ProviderInfo provider = activity.getPackageManager().resolveContentProvider(selected.getAuthority(), 0);
            if (provider == null || provider.applicationInfo == null || provider.applicationInfo.uid == Process.myUid() ||
                (provider.applicationInfo.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) == 0) throw new IOException("nonlocal-provider");
            int grant = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            if ((data.getFlags() & grant) != grant || activity.checkUriPermission(selected, Process.myPid(), Process.myUid(), grant) != android.content.pm.PackageManager.PERMISSION_GRANTED) throw new IOException("missing-grant");
        } catch (Exception failure) { finish("error", null);return true; }
        byte[] bytes = pdfBytes;pdfBytes = null;
        long ticket = generation;String requestId = pending;Uri target = selected;
        try { processing = work.submit(() -> {
            String status = "error";
            try {
                check(ticket);if (bytes == null || bytes.length > MAX_PDF_BYTES) throw new IOException("missing-pdf");
                try (InputStream input = activity.getContentResolver().openInputStream(target)) {
                    if (input == null) throw new IOException("missing-input");openStream.set(input);check(ticket);
                    if (input.read() != -1) throw new IOException("existing-document");
                } finally { openStream.set(null); }
                try (OutputStream output = activity.getContentResolver().openOutputStream(target, "w")) {
                    if (output == null) throw new IOException("missing-output");openStream.set(output);
                    for (int offset = 0; offset < bytes.length; offset += 8192) { check(ticket);output.write(bytes, offset, Math.min(8192, bytes.length - offset)); }
                    output.flush();
                } finally { openStream.set(null); }
                try (InputStream input = activity.getContentResolver().openInputStream(target)) {
                    if (input == null) throw new IOException("missing-input");openStream.set(input);
                    byte[] buffer = new byte[8192];int offset = 0;
                    while (offset < bytes.length) {
                        check(ticket);int count = input.read(buffer, 0, Math.min(buffer.length, bytes.length - offset));
                        if (count <= 0) throw new IOException("write-not-verified");
                        for (int i = 0; i < count; i++) if (buffer[i] != bytes[offset + i]) throw new IOException("write-not-verified");
                        offset += count;
                    }
                    if (input.read() != -1) throw new IOException("write-not-verified");
                } finally { openStream.set(null); }
                check(ticket);status = "ok";
            } catch (Exception failure) { status = "error"; }
            finally { if (bytes != null) Arrays.fill(bytes, (byte) 0); }
            String result = status;
            main.post(() -> { if (!closed && generation == ticket && requestId.equals(pending)) {
                try { finish(result, "ok".equals(result) ? new JSONObject().put("saved", true) : null); } catch (Exception ignored) { finish("error", null); }
            }});
        }); } catch (RuntimeException failure) { if (bytes != null) Arrays.fill(bytes, (byte) 0);finish("error", null); }
        return true;
    }
    private void emit(String requestId, String status, Object value) {
        if (closed || !ContentPolicy.START_URL.equals(web.getUrl())) return;
        try {
            requireHandoffBudget(value);
            JSONObject detail = new JSONObject().put("requestId", requestId).put("status", status).put("value", value == null ? JSONObject.NULL : value);
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('eaa-meter-documents',{detail:" + detail.toString() + "}));", null);
        } catch (Exception | OutOfMemoryError unavailable) {
            // A large snapshot can exceed the remaining WebView/heap budget.
            // Return a tiny failure without retaining or retrying the image payload.
            try {
                if (!closed && ContentPolicy.START_URL.equals(web.getUrl())) web.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('eaa-meter-documents',{detail:{requestId:'" + requestId + "',status:'resource-limit',value:null}}));", null);
            } catch (Exception | OutOfMemoryError ignored) { /* The JS timeout reports an unavailable result. */ }
        }
    }
    private static void requireHandoffBudget(Object value) throws Exception {
        // Inspect existing values without first materializing a complete JSON string.
        long characters = jsonCharacters(value, 0, new int[]{0});
        if (characters > Integer.MAX_VALUE) throw new IOException("backup-resource-limit");
        BackupTransferBudget.requireResponseLength((int)characters);
    }
    private static long jsonCharacters(Object value, int depth, int[] nodes) throws Exception {
        if (depth > 12 || ++nodes[0] > 10000) throw new IOException("backup-resource-limit");
        if (value == null || value == JSONObject.NULL) return 4;
        if (value instanceof String) {
            String text=(String)value;long size=2;
            for(int i=0;i<text.length();i++) {
                if ((i & 8191)==0 && Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
                char c=text.charAt(i);size += c<32||c=='\u2028'||c=='\u2029'?6:c=='"'||c=='\\'||c=='/'?2:1;
                if(size>BackupTransferBudget.MAX_TRANSFER_BYTES)throw new IOException("backup-resource-limit");
            }
            return size;
        }
        long size=2;
        if(value instanceof JSONObject) {
            JSONObject object=(JSONObject)value;java.util.Iterator<String> names=object.keys();
            while(names.hasNext()) {String name=names.next();size+=jsonCharacters(name,depth+1,nodes)+1+jsonCharacters(object.get(name),depth+1,nodes)+1;if(size>BackupTransferBudget.MAX_TRANSFER_BYTES)throw new IOException("backup-resource-limit");}
            return size;
        }
        if(value instanceof JSONArray) {
            JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++){size+=jsonCharacters(array.get(i),depth+1,nodes)+1;if(size>BackupTransferBudget.MAX_TRANSFER_BYTES)throw new IOException("backup-resource-limit");}return size;
        }
        if(value instanceof Boolean)return 5;if(value instanceof Number)return 64;
        throw new IOException("backup-resource-limit");
    }
    private void finish(String status, Object value) {
        String requestId;
        synchronized (gate) { requestId = pending;pending = null;generation++; }
        if (timeout != null) { main.removeCallbacks(timeout);timeout = null; }
        if (processing != null) { processing.cancel(true);processing = null; }
        if (pdfBytes != null) { Arrays.fill(pdfBytes, (byte) 0);pdfBytes = null; }
        Closeable stream = openStream.getAndSet(null);
        if (stream != null) try { closer.execute(() -> { try { stream.close(); } catch (Exception ignored) {} }); } catch (RuntimeException ignored) {}
        if (awaitingResult) activity.finishActivity(SAVE_PDF);
        if (requestId != null) emit(requestId, status, value);
    }
    void pause() { if (!awaitingResult) finish("cancelled", null); }
    void close() { finish("cancelled", null);closed = true;work.shutdownNow();closer.shutdown(); }
}
