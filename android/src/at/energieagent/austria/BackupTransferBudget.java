package at.energieagent.austria;

import java.io.IOException;

/** Admission for the Android native-to-WebView copy chain, not a file-format limit.
 * Reserve room for the rest of the app and conservatively account for concurrent
 * byte arrays, UTF-16 strings, JSONObject and JavaScript representations. */
final class BackupTransferBudget {
    static final int MAX_TRANSFER_BYTES = 8 * 1024 * 1024;
    static final int SMALL_RESPONSE_CHARS = 8 * 1024;
    static final long RESERVE_BYTES = 32L * 1024 * 1024;
    static final int COPY_FACTOR = 24;
    private BackupTransferBudget() {}

    static int limit(long maximum, long allocated, long free) {
        if (maximum <= 0 || allocated < 0 || allocated > maximum || free < 0 || free > allocated) return 0;
        long available = maximum - allocated + free;
        if (available <= RESERVE_BYTES) return 0;
        return (int)Math.min(MAX_TRANSFER_BYTES, (available - RESERVE_BYTES) / COPY_FACTOR);
    }
    static int currentLimit() {
        Runtime runtime = Runtime.getRuntime();
        return limit(runtime.maxMemory(), runtime.totalMemory(), runtime.freeMemory());
    }
    static int plaintextLimit(int fileLimit) {
        return (int)Math.max(0, ((long)fileLimit - 512) * 3 / 4 - 16);
    }
    static int currentPlaintextLimit() { return plaintextLimit(currentLimit()); }
    static void requireLength(int length) throws IOException {
        if (length < 0 || length > currentLimit()) throw new IOException("backup-resource-limit");
    }
    static boolean permitsResponse(int length, int bulkLimit) {
        return length >= 0 && (length <= SMALL_RESPONSE_CHARS || length <= bulkLimit);
    }
    static void requireResponseLength(int length) throws IOException {
        // A tiny completion acknowledgement must not be rejected after a commit
        // merely because the conservative bulk-transfer reserve is unavailable.
        if (!permitsResponse(length, currentLimit())) throw new IOException("backup-resource-limit");
    }
}
