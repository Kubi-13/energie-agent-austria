package at.energieagent.austria;

import java.io.IOException;
import java.security.SecureRandom;

/** New household owner and compare-and-swap boundary. No Android or filesystem dependency. */
public final class HouseholdLease {
    private static final Object LOCK = new Object();
    private static HouseholdLease current;
    private static final long MAX_REVISION = 9_999_999_999_999_999L;
    private final EncryptedStore store;
    private final String owner;
    private long counter;
    private boolean closed;

    public static final class Snapshot {
        public final String value, revision;
        Snapshot(String value, String revision) { this.value = value; this.revision = revision; }
    }

    public HouseholdLease(EncryptedStore store) {
        if (store == null) throw new IllegalArgumentException("missing-store");
        this.store = store;
        byte[] random = new byte[16]; new SecureRandom().nextBytes(random);
        char[] chars = new char[32]; final char[] alphabet = "0123456789abcdef".toCharArray();
        for (int i = 0; i < random.length; i++) {
            chars[i * 2] = alphabet[(random[i] & 255) >>> 4]; chars[i * 2 + 1] = alphabet[random[i] & 15];
        }
        owner = new String(chars);
        synchronized (LOCK) {
            if (current != null) current.closed = true;
            current = this;
        }
    }

    private void check() {
        if (closed || current != this) throw new IllegalStateException("household-closed");
    }
    private String revision() { return owner + "-" + counter; }
    private void expect(String expected) throws IOException {
        check();
        if (expected == null || expected.length() > 49 || !revision().equals(expected)) throw new IOException("household-changed");
    }
    private void advance() throws IOException {
        if (counter >= MAX_REVISION) { closed = true; if (current == this) current = null; throw new IOException("revision-exhausted"); }
        counter++;
    }

    public Snapshot read() throws Exception {
        synchronized (LOCK) { check(); return new Snapshot(store.read(), revision()); }
    }
    public String write(String text, String expectedRevision) throws Exception {
        synchronized (LOCK) {
            expect(expectedRevision);
            if (text == null || text.isEmpty() || text.length() > EncryptedStore.MAX_CHARS) throw new IOException("invalid-record");
            // An IO error can occur after a durable commit. Invalidate the old
            // confirmation before attempting IO, including on an eventual error.
            advance();
            store.write(text);
            if (!text.equals(store.read())) throw new IOException("write-not-verified");
            return revision();
        }
    }
    public String remove(String expectedRevision) throws Exception {
        synchronized (LOCK) {
            expect(expectedRevision); advance();
            store.remove();
            if (store.read() != null) throw new IOException("delete-not-verified");
            return revision();
        }
    }
    /** Current metadata only, for an explicit retry/delete after a failed read. */
    public String failureRevision() {
        synchronized (LOCK) { return closed || current != this ? null : revision(); }
    }
    public void close() {
        synchronized (LOCK) { closed = true; if (current == this) current = null; }
    }
}
