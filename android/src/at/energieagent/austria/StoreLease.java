package at.energieagent.austria;

/** One native owner for the process. Revocation and every disk operation share this lock. */
public final class StoreLease {
    private static final Object LOCK = new Object();
    private static StoreLease current;
    private final EncryptedStore store;
    private boolean closed;

    public StoreLease(EncryptedStore store) {
        if (store == null) throw new IllegalArgumentException();
        this.store = store;
        synchronized (LOCK) {
            if (current != null) current.closed = true;
            current = this;
        }
    }

    private void check() {
        if (closed || current != this) throw new IllegalStateException("storage-closed");
    }

    public String read() throws Exception {
        synchronized (LOCK) { check(); return store.read(); }
    }
    public void write(String text) throws Exception {
        synchronized (LOCK) { check(); store.write(text); }
    }
    public void remove() throws Exception {
        synchronized (LOCK) { check(); store.remove(); }
    }
    public void close() {
        synchronized (LOCK) {
            closed = true;
            if (current == this) current = null;
        }
    }
}
