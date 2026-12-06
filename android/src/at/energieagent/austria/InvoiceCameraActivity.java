package at.energieagent.austria;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.ImageFormat;
import android.graphics.Matrix;
import android.graphics.SurfaceTexture;
import android.hardware.display.DisplayManager;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureFailure;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.Image;
import android.media.ImageReader;
import android.os.Bundle;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.util.Size;
import android.view.Surface;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.nio.ByteBuffer;
import java.util.Arrays;

/** Private camera surface. No external camera app, gallery write, image Intent or media upload. */
public final class InvoiceCameraActivity extends Activity {
    static final String CAPTURE_TOKEN = "at.energieagent.austria.invoice.capture";
    static final String METER_PURPOSE = "at.energieagent.austria.meter.capture";
    static final int RESULT_RETRY = Activity.RESULT_FIRST_USER;
    private TextureView preview;
    private FrameLayout previewFrame;
    private Size previewSize;
    private boolean previewAspectMatched;
    private DisplayManager displays;
    private TextView status;
    private Button shutter;
    private Button retry;
    private LinearLayout failurePanel;
    private TextView failureTitle;
    private boolean retryRequested;
    private HandlerThread thread;
    private Handler worker;
    private CameraDevice camera;
    private CameraCaptureSession session;
    private ImageReader reader;
    private Surface surface;
    private InvoiceCapture.Ticket ticket;
    private volatile boolean finished, captured, failed;
    private boolean preserveCapture;
    private int sensorOrientation;
    private final Handler main = new Handler(Looper.getMainLooper());
    private InvoiceCameraShot shot;
    // Fixed process-local state only: no image, identifier or persistent log.
    private String terminalReason = "active";
    private final DisplayManager.DisplayListener displayListener = new DisplayManager.DisplayListener() {
        @Override public void onDisplayAdded(int displayId) {}
        @Override public void onDisplayRemoved(int displayId) {}
        @Override public void onDisplayChanged(int displayId) {
            try { if (!finished && getWindowManager().getDefaultDisplay().getDisplayId() == displayId) configurePreview(); }
            catch (RuntimeException unavailable) { fail(); }
        }
    };

    @Override public void onCreate(Bundle ignoredState) {
        super.onCreate(null); getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setResult(RESULT_CANCELED);
        if (checkSelfPermission(android.Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { finishFor("permission-missing"); return; }
        ticket = InvoiceCapture.PROCESS.attach(getIntent().getStringExtra(CAPTURE_TOKEN));
        if (ticket == null) { finishFor("ticket-unavailable"); return; }
        LinearLayout layout = new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL); layout.setBackgroundColor(0xff17131d);
        int padding = Math.round(18 * getResources().getDisplayMetrics().density);
        layout.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(padding + bars.left, padding + bars.top, padding + bars.right, padding + bars.bottom);
                return WindowInsets.CONSUMED;
            }
            view.setPadding(padding + insets.getSystemWindowInsetLeft(), padding + insets.getSystemWindowInsetTop(), padding + insets.getSystemWindowInsetRight(), padding + insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        status = new TextView(this); status.setTextColor(0xffeeeeee); status.setTextSize(20);
        status.setText(getIntent().getBooleanExtra(METER_PURPOSE, false)
            ? "Halte den Code oder deinen Zähler gut lesbar ins Bild. Erst deine spätere Bestätigung speichert eine verschlüsselte Kopie in der App."
            : "Halte Zählpunkt und Netzbetreiber gut lesbar ins Bild. Die App speichert das Foto nicht.");
        layout.addView(status);
        previewFrame = new FrameLayout(this); previewFrame.setBackgroundColor(0xff100c14);
        layout.addView(previewFrame, new LinearLayout.LayoutParams(-1, 0, 1));
        preview = new TextureView(this);
        previewFrame.addView(preview, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        failurePanel = new LinearLayout(this); failurePanel.setOrientation(LinearLayout.VERTICAL);
        failurePanel.setGravity(Gravity.CENTER); failurePanel.setPadding(padding, padding, padding, padding);
        failurePanel.setBackgroundColor(0xff100c14); failurePanel.setVisibility(View.GONE);
        failureTitle = new TextView(this); failureTitle.setTextColor(0xffffffff); failureTitle.setTextSize(24); failureTitle.setGravity(Gravity.CENTER);
        failurePanel.addView(failureTitle);
        TextView failureHint = new TextView(this); failureHint.setTextColor(0xffeeeeee); failureHint.setTextSize(18); failureHint.setGravity(Gravity.CENTER);
        failureHint.setPadding(0, padding, 0, 0);
        failureHint.setText("Öffne die Kamera mit „Erneut versuchen“ neu.");
        failurePanel.addView(failureHint);
        previewFrame.addView(failurePanel, new FrameLayout.LayoutParams(-1, -1));
        previewFrame.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> configurePreview());
        preview.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> applyPreviewTransform());
        shutter = new Button(this); shutter.setText("Foto aufnehmen"); shutter.setEnabled(false); shutter.setOnClickListener(v -> capture()); layout.addView(shutter);
        retry = new Button(this); retry.setText("Erneut versuchen"); retry.setTextColor(0xffffffff);
        retry.setBackgroundTintList(ColorStateList.valueOf(0xff7040a0)); retry.setVisibility(View.GONE);
        retry.setOnClickListener(v -> retryCapture()); layout.addView(retry);
        Button cancel = new Button(this); cancel.setText("Abbrechen"); cancel.setOnClickListener(v -> finishFor("user-cancel")); layout.addView(cancel); setContentView(layout); layout.requestApplyInsets();
        thread = new HandlerThread("invoice-camera"); thread.start(); worker = new Handler(thread.getLooper());
        shot = new InvoiceCameraShot(new InvoiceCameraShot.Scheduler() {
            @Override public boolean postDelayed(Runnable action, long delay) { return main.postDelayed(action, delay); }
            @Override public void removeCallbacks(Runnable action) { main.removeCallbacks(action); }
        }, () -> fail("capture-timeout"));
        displays = (DisplayManager) getSystemService(DISPLAY_SERVICE);
        try { if (displays != null) displays.registerDisplayListener(displayListener, main); }
        catch (RuntimeException unavailable) { fail(); return; }
        preview.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int width, int height) { openCamera(texture); }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture texture, int width, int height) { configurePreview(); }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) { if (!finished) finishFor("preview-destroyed"); return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
        });
    }
    private static int[][] dimensions(Size[] sizes) {
        if (sizes == null) return null;
        int[][] values = new int[sizes.length][];
        for (int i = 0; i < sizes.length; i++) if (sizes[i] != null) values[i] = new int[]{sizes[i].getWidth(), sizes[i].getHeight()};
        return values;
    }
    private int displayDegrees() {
        int rotation = getWindowManager().getDefaultDisplay().getRotation();
        return rotation == Surface.ROTATION_90 ? 90 : rotation == Surface.ROTATION_180 ? 180 : rotation == Surface.ROTATION_270 ? 270 : 0;
    }
    private void configurePreview() {
        if (finished || failed || previewFrame == null || previewSize == null || previewFrame.getWidth() <= 0 || previewFrame.getHeight() <= 0) return;
        try {
            InvoiceCameraGeometry.Plan plan = InvoiceCameraGeometry.fit(previewFrame.getWidth(), previewFrame.getHeight(),
                previewSize.getWidth(), previewSize.getHeight(), sensorOrientation, displayDegrees());
            FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) preview.getLayoutParams();
            if (params.width != plan.width || params.height != plan.height || params.gravity != Gravity.CENTER) {
                preview.setLayoutParams(new FrameLayout.LayoutParams(plan.width, plan.height, Gravity.CENTER));
            }
            applyPreviewTransform();
        } catch (RuntimeException unavailable) { fail(); }
    }
    private void applyPreviewTransform() {
        if (finished || failed || preview == null || previewSize == null || preview.getWidth() <= 0 || preview.getHeight() <= 0) return;
        try {
            InvoiceCameraGeometry.Plan plan = InvoiceCameraGeometry.transform(preview.getWidth(), preview.getHeight(),
                previewSize.getWidth(), previewSize.getHeight(), sensorOrientation, displayDegrees());
            Matrix matrix = new Matrix(); matrix.setValues(plan.matrixValues()); preview.setTransform(matrix);
        } catch (RuntimeException unavailable) { fail(); }
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        if (!finished && previewFrame != null) { previewFrame.requestApplyInsets(); previewFrame.post(this::configurePreview); }
    }
    private void openCamera(SurfaceTexture texture) {
        if (finished || failed || reader != null) return;
        try {
            CameraManager manager = (CameraManager) getSystemService(CAMERA_SERVICE); String selected = null; CameraCharacteristics characteristics = null;
            for (String id : manager.getCameraIdList()) {
                CameraCharacteristics value = manager.getCameraCharacteristics(id);
                if (Integer.valueOf(CameraCharacteristics.LENS_FACING_BACK).equals(value.get(CameraCharacteristics.LENS_FACING))) { selected = id; characteristics = value; break; }
            }
            if (selected == null || characteristics == null) throw new IllegalStateException();
            StreamConfigurationMap map = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
            InvoiceCameraGeometry.Pair sizes = map == null ? null : InvoiceCameraGeometry.select(
                dimensions(map.getOutputSizes(ImageFormat.JPEG)), dimensions(map.getOutputSizes(SurfaceTexture.class)),
                InvoicePolicy.MAX_OUTPUT_PIXELS, 1920L * 1080);
            if (sizes == null) throw new IllegalStateException();
            Integer angle = characteristics.get(CameraCharacteristics.SENSOR_ORIENTATION); sensorOrientation = angle == null ? 0 : angle;
            previewSize = new Size(sizes.previewWidth, sizes.previewHeight); previewAspectMatched = sizes.matchingAspect;
            if (!previewAspectMatched) status.append("\nLass etwas Rand um die Angaben; die Vorschau kann einen anderen Ausschnitt zeigen.");
            configurePreview();
            if (finished || failed) return;
            texture.setDefaultBufferSize(previewSize.getWidth(), previewSize.getHeight()); surface = new Surface(texture);
            reader = ImageReader.newInstance(sizes.photoWidth, sizes.photoHeight, ImageFormat.JPEG, 2);
            reader.setOnImageAvailableListener(this::receiveImage, worker);
            // Camera state and lifecycle callbacks run on the Activity thread.
            // A late open after finish can close the device even if the image worker has ended.
            manager.openCamera(selected, new CameraDevice.StateCallback() {
                @Override public void onOpened(CameraDevice device) {
                    if (finished || failed) { device.close(); return; } camera = device;
                    try {
                        device.createCaptureSession(Arrays.asList(surface, reader.getSurface()), new CameraCaptureSession.StateCallback() {
                            @Override public void onConfigured(CameraCaptureSession ready) {
                                if (finished || failed || camera != device) { ready.close(); return; } session = ready;
                                try {
                                    CaptureRequest.Builder request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
                                    request.addTarget(surface); request.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
                                    session.setRepeatingRequest(request.build(), null, null);
                                    shutter.setEnabled(true);
                                } catch (Exception failure) { fail(); }
                            }
                            @Override public void onConfigureFailed(CameraCaptureSession failed) { failed.close(); fail(); }
                        }, main);
                    } catch (Exception failure) { fail(); }
                }
                @Override public void onDisconnected(CameraDevice device) { device.close(); fail(); }
                @Override public void onError(CameraDevice device, int code) { device.close(); fail(); }
            }, main);
        } catch (Exception failure) { fail(); }
    }
    private void receiveImage(ImageReader source) {
        byte[] encoded = null, clean = null;
        try (Image image = source.acquireNextImage()) {
            if (image == null || finished || failed || captured || shot == null || !shot.isActive()) return;
            ByteBuffer buffer = image.getPlanes()[0].getBuffer();
            if (buffer.remaining() > InvoicePolicy.MAX_IMAGE_BYTES) throw new IllegalStateException();
            encoded = new byte[buffer.remaining()];
            buffer.get(encoded);
            clean = InvoiceImage.sanitize(encoded);
            final byte[] prepared = clean;
            // Commit the handoff and RESULT_OK together on the lifecycle thread.
            // A pause/timeout during decoding must discard the prepared pixels.
            if (main.post(() -> {
                byte[] owned = prepared;
                try {
                    if (finished || failed || !shot.deliver()) return;
                    if (!InvoiceCapture.PROCESS.offer(ticket, owned)) { fail("capture-discarded"); return; }
                    owned = null;
                    captured = true;
                    setResult(RESULT_OK);
                    preserveCapture = true;
                    terminalReason = "captured";
                    finish();
                } finally { if (owned != null) Arrays.fill(owned, (byte) 0); }
            })) clean = null;
            else if (shot != null) shot.fail();
        } catch (Exception | OutOfMemoryError failure) {
            if (shot != null) shot.fail();
            fail();
        } finally {
            if (encoded != null) Arrays.fill(encoded, (byte) 0);
            if (clean != null) Arrays.fill(clean, (byte) 0);
        }
    }
    private void capture() {
        if (finished || failed || camera == null || session == null || shot == null) return;
        boolean alreadyActive = shot.isActive();
        if (!shot.begin()) { if (!alreadyActive) fail("capture-unavailable"); return; }
        shutter.setEnabled(false);
        int displayDegrees = displayDegrees();
        try {
            CaptureRequest.Builder request = camera.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE);
            request.addTarget(reader.getSurface()); request.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE);
            request.set(CaptureRequest.JPEG_ORIENTATION, (sensorOrientation - displayDegrees + 360) % 360);
            request.set(CaptureRequest.JPEG_QUALITY, (byte) 90);
            session.capture(request.build(), new CameraCaptureSession.CaptureCallback() {
                @Override public void onCaptureFailed(CameraCaptureSession source, CaptureRequest request, CaptureFailure failure) { fail("capture-failed"); }
                @Override public void onCaptureSequenceAborted(CameraCaptureSession source, int sequenceId) { fail("capture-aborted"); }
            }, main);
        } catch (Exception failure) { fail(); }
    }
    private void fail() { fail("camera-unavailable"); }
    private void fail(String reason) {
        runOnUiThread(() -> {
            if (finished || captured || failed) return;
            failed = true;
            terminalReason = reason;
            if (shot != null) shot.fail();
            closeCamera();
            status.setText("capture-timeout".equals(reason)
                ? "Die Aufnahme hat zu lange gedauert. Es wurde nichts gespeichert."
                : "Die Kamera konnte das Foto nicht aufnehmen. Es wurde nichts gespeichert.");
            failureTitle.setText("capture-timeout".equals(reason) ? "Keine Aufnahme erhalten" : "Aufnahme nicht möglich");
            // Cover the last preview frame without destroying its Surface while
            // this error screen still owns the request. Retry starts a new owner.
            preview.setAlpha(0f); failurePanel.setVisibility(View.VISIBLE);
            shutter.setEnabled(false); shutter.setVisibility(View.GONE);
            retry.setVisibility(View.VISIBLE); retry.setEnabled(true);
        });
    }
    private void retryCapture() {
        if (finished || captured || !failed || ticket == null || retryRequested) return;
        retryRequested = true; retry.setEnabled(false);
        setResult(RESULT_RETRY, new Intent().putExtra(CAPTURE_TOKEN, ticket.token));
        finish();
    }
    private void closeCamera() {
        if (session != null) { session.close(); session = null; }
        if (camera != null) { camera.close(); camera = null; }
        if (reader != null) {
            ImageReader closing = reader;
            reader = null;
            // Close after any image callback already copying its buffer.
            if (!worker.post(closing::close)) closing.close();
        }
        if (surface != null) { surface.release(); surface = null; }
    }
    private void finishFor(String reason) { if ("active".equals(terminalReason)) terminalReason = reason; finish(); }
    @Override protected void onPause() { super.onPause(); if (!isFinishing()) finishFor("background-pause"); }
    @Override public void finish() { if ("active".equals(terminalReason)) terminalReason = "closed"; finished = true; if (shot != null) shot.cancel(); if (!preserveCapture) InvoiceCapture.PROCESS.cancel(ticket); closeCamera(); super.finish(); }
    @Override protected void onDestroy() {
        if (displays != null) { try { displays.unregisterDisplayListener(displayListener); } catch (RuntimeException unavailable) { /* Continue independent camera cleanup. */ } displays = null; }
        if ("active".equals(terminalReason)) terminalReason = "destroyed";
        finished = true; if (shot != null) shot.cancel(); if (!preserveCapture) InvoiceCapture.PROCESS.cancel(ticket);
        closeCamera(); if (thread != null) thread.quitSafely(); super.onDestroy();
    }
}
