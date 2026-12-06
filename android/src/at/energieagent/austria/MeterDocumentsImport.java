package at.energieagent.austria;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Append-only photo-import plan and rollback. Existing records are never write targets. */
public final class MeterDocumentsImport {
    public static final class Entry {
        public final String fingerprint;
        public final String payload;
        public Entry(String fingerprint, String payload) throws IOException {
            if (!MeterDocumentsPolicy.revision(fingerprint) || payload == null) throw new IOException("invalid-import-entry");
            this.fingerprint = fingerprint;this.payload = payload;
        }
    }
    public static final class Plan {
        public final List<Entry> additions;
        public final int skipped;
        public final int total;
        private Plan(List<Entry> additions, int skipped, int total) {
            this.additions = Collections.unmodifiableList(additions);this.skipped = skipped;this.total = total;
        }
    }
    public interface IO {
        /** Must reject an existing ID and persist encrypted bytes only. */
        void add(String freshId, String payload) throws Exception;
        void removeNew(String freshId) throws Exception;
    }
    public interface Guard { void check() throws Exception; }
    private MeterDocumentsImport() {}
    public static Plan plan(List<String> existing, List<Entry> requested) throws IOException {
        if (existing == null || requested == null || existing.size() > MeterDocumentsPolicy.MAX_DOCUMENTS || requested.size() > MeterDocumentsPolicy.MAX_DOCUMENTS)
            throw new IOException("document-limit");
        Set<String> seen = new HashSet<>();
        for (String fingerprint : existing) {
            if (!MeterDocumentsPolicy.revision(fingerprint)) throw new IOException("invalid-existing-photo");
            seen.add(fingerprint);
        }
        List<Entry> additions = new ArrayList<>();int skipped = 0;
        for (Entry entry : requested) {
            if (entry == null) throw new IOException("invalid-import-entry");
            if (seen.add(entry.fingerprint)) additions.add(entry);else skipped++;
        }
        if (existing.size() + additions.size() > MeterDocumentsPolicy.MAX_DOCUMENTS) throw new IOException("document-limit");
        return new Plan(additions, skipped, existing.size() + additions.size());
    }
    public static void append(Plan plan, IO target, Guard guard) throws Exception {
        if (plan == null || target == null || guard == null) throw new IOException("import-unavailable");
        List<String> created = new ArrayList<>();
        try {
            for (Entry entry : plan.additions) {
                guard.check();
                String freshId = UUID.randomUUID().toString().replace("-", "");
                // Include an interrupted/failed AtomicFile write in rollback.
                created.add(freshId);target.add(freshId, entry.payload);
            }
            guard.check();
        } catch (Exception | OutOfMemoryError failure) {
            for (int index = created.size() - 1; index >= 0; index--) {
                try { target.removeNew(created.get(index)); }
                catch (Exception | OutOfMemoryError cleanup) { failure.addSuppressed(cleanup); }
            }
            throw failure;
        }
    }
}
