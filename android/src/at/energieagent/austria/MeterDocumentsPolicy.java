package at.energieagent.austria;

import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.util.regex.Pattern;

/** Fixed photo/document limits. No caller-supplied path or URI is a storage target. */
public final class MeterDocumentsPolicy {
    public static final int MAX_DOCUMENTS = 20;
    public static final int MAX_JPEG_BYTES = 640 * 1024;
    public static final int MAX_INPUT_JPEG_BYTES = 4 * 1024 * 1024;
    public static final int MAX_CODE_CHARS = 4096;
    public static final int MAX_ARCHIVE_CHARS = 20 * 1024 * 1024;
    public static final String PDF_NAME = "Energie-Agent-Austria-Zaehlerunterlagen.pdf";
    private static final Pattern ID = Pattern.compile("[a-f0-9]{32}");
    private static final Pattern METER = Pattern.compile("AT[0-9]{11}[0-9A-Z]{20}");
    private static final Pattern SERIAL = Pattern.compile("(?=.*[0-9])[A-Z0-9][A-Z0-9-]{3,63}");
    private static final Pattern OPERATOR = Pattern.compile("[a-z0-9-]{1,64}");
    private MeterDocumentsPolicy() {}
    public static boolean id(String value) { return value != null && ID.matcher(value).matches(); }
    public static boolean revision(String value) { return value != null && value.matches("[a-f0-9]{64}"); }

    /** Strip JPEG application/comment metadata without recompressing pixels.
     * The app's encoder emits baseline JPEG. Reject later scan metadata,
     * trailing data and other image encodings rather than carrying them into a backup. */
    public static byte[] archiveJpeg(byte[] input) throws IOException {
        if (input == null || input.length < 12 || input.length > MAX_JPEG_BYTES ||
            (input[0] & 255) != 255 || (input[1] & 255) != 216) throw new IOException("invalid-photo");
        ByteArrayOutputStream output = new ByteArrayOutputStream(input.length);
        output.write(input, 0, 2);
        int position = 2;boolean frame = false;
        while (position < input.length) {
            int begin = position;
            if ((input[position++] & 255) != 255 || position >= input.length) throw new IOException("invalid-jpeg-marker");
            int marker = input[position++] & 255;
            if (marker == 0 || marker == 255 || marker == 216 || marker == 217 || marker >= 208 && marker <= 215)
                throw new IOException("invalid-jpeg-marker");
            if (position + 2 > input.length) throw new IOException("invalid-jpeg-segment");
            int length = ((input[position] & 255) << 8) | (input[position + 1] & 255);
            if (length < 2 || position + length > input.length) throw new IOException("invalid-jpeg-segment");
            if (marker == 192) {
                if (frame || length < 8) throw new IOException("invalid-jpeg-frame");
                frame = true;
                int height = ((input[position + 3] & 255) << 8) | (input[position + 4] & 255);
                int width = ((input[position + 5] & 255) << 8) | (input[position + 6] & 255);
                if (input[position + 2] != 8 || width < 1 || height < 1 || width > 1600 || height > 1600)
                    throw new IOException("photo-dimensions");
            } else if (marker >= 193 && marker <= 207 && marker != 196 && marker != 200 && marker != 204) {
                throw new IOException("unsupported-jpeg-frame");
            }
            boolean metadata = marker >= 224 && marker <= 239 || marker == 254;
            if (!metadata) output.write(input, begin, length + 2);
            position += length;
            if (marker == 218) {
                if (!frame) throw new IOException("missing-jpeg-frame");
                int scan = position;
                while (scan < input.length - 1) {
                    if ((input[scan++] & 255) != 255) continue;
                    int next = input[scan++] & 255;
                    if (next == 0 || next >= 208 && next <= 215) continue;
                    if (next == 217 && scan == input.length) {
                        output.write(input, position, input.length - position);
                        return output.toByteArray();
                    }
                    throw new IOException("unsupported-jpeg-scan");
                }
                throw new IOException("missing-jpeg-end");
            }
        }
        throw new IOException("missing-jpeg-scan");
    }
    public static void metadata(String operator, String meter, String serial, String model) throws IOException {
        if (operator != null && !OPERATOR.matcher(operator).matches()) throw new IOException("invalid-operator");
        if (meter != null && !METER.matcher(meter).matches()) throw new IOException("invalid-meter");
        if (serial != null && !SERIAL.matcher(serial).matches()) throw new IOException("invalid-serial");
        if (meter == null && serial == null) throw new IOException("missing-meter-identity");
        if (model != null && (model.length() == 0 || model.length() > 100 || model.matches("(?s).*[\\x00-\\x1f\\x7f].*"))) throw new IOException("invalid-model");
        if (model != null) for (int index = 0; index < model.length(); index++) {
            char value = model.charAt(index);
            if (Character.isHighSurrogate(value)) {
                if (++index >= model.length() || !Character.isLowSurrogate(model.charAt(index))) throw new IOException("invalid-model-unicode");
            } else if (Character.isLowSurrogate(value)) throw new IOException("invalid-model-unicode");
        }
    }
}
