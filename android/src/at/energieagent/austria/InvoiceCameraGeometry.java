package at.energieagent.austria;

/** Camera2 rear-preview geometry, without Android, image bytes or device state.
 * TextureView already compensates SENSOR_ORIENTATION. Its remaining stretch is
 * undone before one common fit scale and the negative display rotation.
 */
final class InvoiceCameraGeometry {
    private static final int MAX_DIMENSION = 20000;

    static final class Pair {
        final int photoWidth, photoHeight, previewWidth, previewHeight;
        final boolean matchingAspect;
        private Pair(int[] photo, int[] preview, boolean matches) {
            photoWidth = photo[0]; photoHeight = photo[1];
            previewWidth = preview[0]; previewHeight = preview[1]; matchingAspect = matches;
        }
    }
    static final class Plan {
        final int width, height, relativeRotation;
        final double pixelScale;
        private final float[] values;
        private Plan(int width, int height, int relativeRotation, double scale, float[] values) {
            this.width = width; this.height = height; this.relativeRotation = relativeRotation;
            this.pixelScale = scale; this.values = values;
        }
        float[] matrixValues() { return values.clone(); }
    }

    private InvoiceCameraGeometry() {}
    private static void dimension(int value) {
        if (value <= 0 || value > MAX_DIMENSION) throw new IllegalArgumentException("camera-dimension");
    }
    private static void angle(int value) {
        if (value != 0 && value != 90 && value != 180 && value != 270) throw new IllegalArgumentException("camera-angle");
    }
    private static boolean usable(int[] size, long pixels) {
        return size != null && size.length == 2 && size[0] > 0 && size[1] > 0
            && size[0] <= MAX_DIMENSION && size[1] <= MAX_DIMENSION && (long) size[0] * size[1] <= pixels;
    }
    private static boolean larger(int[] a, int[] b) {
        return b == null || (long) a[0] * a[1] > (long) b[0] * b[1]
            || (long) a[0] * a[1] == (long) b[0] * b[1] && (a[0] > b[0] || a[0] == b[0] && a[1] > b[1]);
    }
    private static boolean sameAspect(int[] a, int[] b) { return (long) a[0] * b[1] == (long) a[1] * b[0]; }

    /** Prefer the largest bounded JPEG having a bounded preview of its ratio.
     * Without any matching pair, keep the largest bounded JPEG and choose the
     * closest preview ratio; callers must retain the explicit fallback hint.
     */
    static Pair select(int[][] photos, int[][] previews, long photoPixels, long previewPixels) {
        if (photoPixels <= 0 || previewPixels <= 0) throw new IllegalArgumentException("camera-budget");
        if (photos == null || previews == null) return null;
        int[] bestPhoto = null, bestPreview = null, largestPhoto = null;
        for (int[] photo : photos) {
            if (!usable(photo, photoPixels)) continue;
            if (larger(photo, largestPhoto)) largestPhoto = photo;
            int[] matched = null;
            for (int[] preview : previews) if (usable(preview, previewPixels) && sameAspect(photo, preview) && larger(preview, matched)) matched = preview;
            if (matched != null && (larger(photo, bestPhoto) || bestPhoto != null
                && photo[0] == bestPhoto[0] && photo[1] == bestPhoto[1] && larger(matched, bestPreview))) {
                bestPhoto = photo; bestPreview = matched;
            }
        }
        if (bestPhoto != null) return new Pair(bestPhoto, bestPreview, true);
        if (largestPhoto == null) return null;
        double closest = Double.POSITIVE_INFINITY;
        for (int[] preview : previews) {
            if (!usable(preview, previewPixels)) continue;
            double a = (double) preview[0] * largestPhoto[1], b = (double) preview[1] * largestPhoto[0];
            double distance = Math.abs(a - b) / (a + b);
            if (distance < closest || distance == closest && larger(preview, bestPreview)) { closest = distance; bestPreview = preview; }
        }
        return bestPreview == null ? null : new Pair(largestPhoto, bestPreview, false);
    }

    /** The largest centered preview rectangle inside the available parent. */
    static Plan fit(int availableWidth, int availableHeight, int bufferWidth, int bufferHeight, int sensorDegrees, int displayDegrees) {
        dimension(availableWidth); dimension(availableHeight); dimension(bufferWidth); dimension(bufferHeight);
        angle(sensorDegrees); angle(displayDegrees);
        int relative = (sensorDegrees - displayDegrees + 360) % 360;
        int orientedWidth = relative % 180 == 0 ? bufferWidth : bufferHeight;
        int orientedHeight = relative % 180 == 0 ? bufferHeight : bufferWidth;
        double scale = Math.min((double) availableWidth / orientedWidth, (double) availableHeight / orientedHeight);
        int width = Math.min(availableWidth, Math.max(1, (int) Math.floor(orientedWidth * scale + 1e-9)));
        int height = Math.min(availableHeight, Math.max(1, (int) Math.floor(orientedHeight * scale + 1e-9)));
        return transform(width, height, bufferWidth, bufferHeight, sensorDegrees, displayDegrees);
    }

    /** Matrix for the actual current TextureView bounds, including layout transitions. */
    static Plan transform(int viewWidth, int viewHeight, int bufferWidth, int bufferHeight, int sensorDegrees, int displayDegrees) {
        dimension(viewWidth); dimension(viewHeight); dimension(bufferWidth); dimension(bufferHeight);
        angle(sensorDegrees); angle(displayDegrees);
        int naturalWidth = sensorDegrees % 180 == 0 ? bufferWidth : bufferHeight;
        int naturalHeight = sensorDegrees % 180 == 0 ? bufferHeight : bufferWidth;
        int relative = (sensorDegrees - displayDegrees + 360) % 360;
        int orientedWidth = relative % 180 == 0 ? bufferWidth : bufferHeight;
        int orientedHeight = relative % 180 == 0 ? bufferHeight : bufferWidth;
        double scale = Math.min((double) viewWidth / orientedWidth, (double) viewHeight / orientedHeight);
        double sx = scale * naturalWidth / viewWidth, sy = scale * naturalHeight / viewHeight;
        // Exact quarter-turn values avoid trigonometric drift in the center fit.
        int cosine = displayDegrees == 0 ? 1 : displayDegrees == 180 ? -1 : 0;
        int sine = displayDegrees == 90 ? -1 : displayDegrees == 270 ? 1 : 0;
        double a = cosine * sx, b = -sine * sy, c = sine * sx, d = cosine * sy;
        double cx = viewWidth / 2.0, cy = viewHeight / 2.0;
        float[] values = {(float) a, (float) b, (float) (cx - a * cx - b * cy),
            (float) c, (float) d, (float) (cy - c * cx - d * cy), 0, 0, 1};
        return new Plan(viewWidth, viewHeight, relative, scale, values);
    }
}
