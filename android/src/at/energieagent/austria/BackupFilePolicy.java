package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;

/** Ciphertext-file boundary only. It never accepts a profile, recovery code or arbitrary path. */
public final class BackupFilePolicy {
    public static final int MAX_BYTES = 32 * 1024 * 1024;
    public static final String PREFIX = "EAA-BACKUP-1:";
    public static final String FILE_NAME = "Energie-Agent-Austria-Sicherung.eaa-backup";
    // The app writes this canonical field order. Plaintext, unknown formats,
    // duplicate fields, extra metadata and code fields cannot cross this port.
    private static final String HEADER = PREFIX + "{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"";
    private static final String IV_FIELD = "\",\"iv\":\"";
    private static final String DATA_FIELD = "\",\"data\":\"";
    private BackupFilePolicy() {}

    public static String envelope(String text) throws IOException {
        if (text == null || text.length() > MAX_BYTES || text.length() < 150) throw new IOException("invalid-backup-file");
        // Scan the fixed canonical layout in linear time and constant extra
        // space. Android's regex engine must not capture a multi-megabyte data
        // group or maintain matching state proportional to the photo payload.
        int saltStart = HEADER.length(), saltEnd = saltStart + 43;
        int ivStart = saltEnd + IV_FIELD.length(), ivEnd = ivStart + 16;
        int dataStart = ivEnd + DATA_FIELD.length(), dataEnd = text.length() - 2;
        if (!text.startsWith(HEADER) || !text.endsWith("\"}") || dataEnd - dataStart < 22 ||
            !text.regionMatches(saltEnd, IV_FIELD, 0, IV_FIELD.length()) ||
            !text.regionMatches(ivEnd, DATA_FIELD, 0, DATA_FIELD.length())) throw new IOException("invalid-backup-file");
        base64(text, saltStart, saltEnd);base64(text, ivStart, ivEnd);base64(text, dataStart, dataEnd);
        int remainder = (dataEnd - dataStart) % 4;
        if (remainder == 1) throw new IOException("invalid-backup-file");
        // A 32-byte salt has two unused trailing base64 bits. Reject noncanonical forms.
        if ("AEIMQUYcgkosw048".indexOf(text.charAt(saltEnd - 1)) < 0) throw new IOException("invalid-backup-file");
        char tail = text.charAt(dataEnd - 1);
        if (remainder == 2 && "AQgw".indexOf(tail) < 0 || remainder == 3 && "AEIMQUYcgkosw048".indexOf(tail) < 0) throw new IOException("invalid-backup-file");
        return text;
    }

    private static void base64(String text, int start, int end) throws IOException {
        for (int index = start; index < end; index++) {
            if ((index & 8191) == 0 && Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
            char value = text.charAt(index);
            if (!(value >= 'A' && value <= 'Z' || value >= 'a' && value <= 'z' || value >= '0' && value <= '9' || value == '_' || value == '-'))
                throw new IOException("invalid-backup-file");
        }
    }

    public static String read(InputStream input) throws IOException {
        return read(input, MAX_BYTES);
    }

    /** A caller-specific ceiling is checked while reading, before decoding or handoff. */
    public static String read(InputStream input, int limit) throws IOException {
        if (input == null) throw new IOException("missing-stream");
        if (limit < 150 || limit > MAX_BYTES) throw new IOException("backup-resource-limit");
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer, 0, Math.min(buffer.length, limit + 1 - out.size()))) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new IOException("cancelled");
                if (count == 0) throw new IOException("no-progress");
                if (out.size() + count > limit) throw new IOException("backup-resource-limit");
                out.write(buffer, 0, count);
            }
            byte[] bytes = out.toByteArray();
            try {
                return envelope(StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString());
            } finally { java.util.Arrays.fill(bytes, (byte) 0); java.util.Arrays.fill(buffer, (byte) 0); }
        }
    }
}
