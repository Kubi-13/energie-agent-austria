package at.energieagent.austria;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.media.ExifInterface;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;

/** Bounded decode and fresh JPEG encoding. Metadata and original bytes never enter the WebView. */
final class InvoiceImage {
    private InvoiceImage() {}
    /** Remove only the app's former camera files when upgrading from a disk-based capture. */
    static boolean cleanLegacyCache(Context context) {
        try {
            File[] files = context.getCacheDir().listFiles((dir, name) -> name.matches("invoice-capture-[a-f0-9]{32}\\.jpg"));
            if (files == null) return false;
            boolean clean = true;
            for (File file : files) if (!file.isFile() || !InvoicePolicy.deleted(file)) clean = false;
            return clean;
        } catch (RuntimeException unavailable) {
            return false;
        }
    }
    static byte[] read(InputStream input) throws IOException {
        try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384]; int count;
            while ((count = input.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted() || output.size() + count > InvoicePolicy.MAX_IMAGE_BYTES) throw new IOException("image-too-large");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }
    static byte[] sanitize(byte[] source) throws IOException {
        if (source == null || source.length == 0 || source.length > InvoicePolicy.MAX_IMAGE_BYTES) throw new IOException("image-size");
        Bitmap decoded = null, oriented = null, clean = null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options(); bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(source, 0, source.length, bounds);
            if (!InvoicePolicy.imageMime(bounds.outMimeType)) throw new IOException("image-type");
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = InvoicePolicy.sampleSize(bounds.outWidth, bounds.outHeight);
            options.inPreferredConfig = Bitmap.Config.ARGB_8888;
            decoded = BitmapFactory.decodeByteArray(source, 0, source.length, options);
            if (decoded == null || (long) decoded.getWidth() * decoded.getHeight() > InvoicePolicy.MAX_OUTPUT_PIXELS) throw new IOException("image-decode");
            int orientation = ExifInterface.ORIENTATION_NORMAL;
            try { orientation = new ExifInterface(new ByteArrayInputStream(source)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL); }
            catch (IOException ignored) { /* Pixel decoding succeeded. No source metadata is copied. */ }
            Matrix matrix = new Matrix();
            switch (orientation) {
                case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: matrix.setScale(-1, 1); break;
                case ExifInterface.ORIENTATION_ROTATE_180: matrix.setRotate(180); break;
                case ExifInterface.ORIENTATION_FLIP_VERTICAL: matrix.setScale(1, -1); break;
                case ExifInterface.ORIENTATION_TRANSPOSE: matrix.setRotate(90); matrix.postScale(-1, 1); break;
                case ExifInterface.ORIENTATION_ROTATE_90: matrix.setRotate(90); break;
                case ExifInterface.ORIENTATION_TRANSVERSE: matrix.setRotate(-90); matrix.postScale(-1, 1); break;
                case ExifInterface.ORIENTATION_ROTATE_270: matrix.setRotate(270); break;
                default: break;
            }
            oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), matrix, true);
            clean = Bitmap.createBitmap(oriented.getWidth(), oriented.getHeight(), Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(clean); canvas.drawColor(Color.WHITE); canvas.drawBitmap(oriented, 0, 0, null);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!clean.compress(Bitmap.CompressFormat.JPEG, 90, output) || output.size() > InvoicePolicy.MAX_JPEG_BYTES) throw new IOException("image-output-size");
            return output.toByteArray();
        } catch (IllegalArgumentException | OutOfMemoryError failure) { throw new IOException("image-decode"); }
        finally {
            Arrays.fill(source, (byte) 0);
            if (clean != null) clean.recycle();
            if (oriented != null && oriented != decoded) oriented.recycle();
            if (decoded != null) decoded.recycle();
        }
    }
}
