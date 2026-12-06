package at.energieagent.austria;

/** One image request: human waiting has no clock; active reading has one deadline.
 * No image, URI, profile or Android dependency is retained by this small owner.
 */
final class InvoiceReadDeadline {
    static final long READ_TIMEOUT_MILLIS = 120000;
    interface Scheduler {
        boolean postDelayed(Runnable action, long delayMillis);
        void removeCallbacks(Runnable action);
    }
    private enum Phase { WAITING, PROCESSING, TERMINAL }
    private final Scheduler scheduler;
    private final Runnable expired;
    private Phase phase = Phase.WAITING;
    private Runnable callback;

    InvoiceReadDeadline(Scheduler scheduler, Runnable expired) {
        if (scheduler == null || expired == null) throw new IllegalArgumentException("deadline-owner");
        this.scheduler = scheduler;
        this.expired = expired;
    }
    /** False means duplicate/ended request or scheduler unavailable; never extends a deadline. */
    synchronized boolean startProcessing() {
        if (phase != Phase.WAITING) return false;
        phase = Phase.PROCESSING;
        final Runnable task = new Runnable() {
            @Override public void run() {
                if (takeExpiry(this)) expired.run();
            }
        };
        callback = task;
        try {
            if (scheduler.postDelayed(task, READ_TIMEOUT_MILLIS)) return true;
        } catch (RuntimeException unavailable) { /* Refuse processing when a deadline cannot be scheduled. */ }
        phase = Phase.TERMINAL;
        callback = null;
        // A rejecting scheduler may already have queued the action. Its identity
        // is invalidated first, so even a late callback cannot invoke expired.
        scheduler.removeCallbacks(task);
        return false;
    }
    private synchronized boolean takeExpiry(Runnable action) {
        if (phase != Phase.PROCESSING || callback != action) return false;
        phase = Phase.TERMINAL;
        callback = null;
        return true;
    }
    synchronized void cancel() {
        Runnable previous = callback;
        phase = Phase.TERMINAL;
        callback = null;
        if (previous != null) scheduler.removeCallbacks(previous);
    }
}
