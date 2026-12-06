package at.energieagent.austria;

/** One accepted shutter action and its active capture deadline. No image, token,
 * Activity or Android dependency is retained by this owner. Human aiming has no
 * timer; the thirty-second bound starts only when begin() accepts the shutter.
 */
final class InvoiceCameraShot {
    static final long TIMEOUT_MILLIS = 30000;

    interface Scheduler {
        boolean postDelayed(Runnable action, long delayMillis);
        void removeCallbacks(Runnable action);
    }

    private enum Phase { NEW, ARMING, ACTIVE, DELIVERED, FAILED, CANCELLED, TIMED_OUT }
    private final Scheduler scheduler;
    private final Runnable onTimeout;
    private final Runnable timeout = new Runnable() {
        @Override public void run() { expire(); }
    };
    private Phase phase = Phase.NEW;

    InvoiceCameraShot(Scheduler scheduler, Runnable onTimeout) {
        if (scheduler == null || onTimeout == null) throw new IllegalArgumentException("camera-shot-owner");
        this.scheduler = scheduler;
        this.onTimeout = onTimeout;
    }

    /** Claims the single shutter action. False never permits starting a shot. */
    boolean begin() {
        synchronized (this) {
            if (phase != Phase.NEW) return false;
            phase = Phase.ARMING;
        }
        boolean scheduled;
        try { scheduled = scheduler.postDelayed(timeout, TIMEOUT_MILLIS); }
        catch (RuntimeException unavailable) { scheduled = false; }
        boolean accepted;
        synchronized (this) {
            // A cancellation or inline expiry during scheduling cannot be undone.
            if (phase == Phase.ARMING) phase = scheduled ? Phase.ACTIVE : Phase.FAILED;
            accepted = scheduled && phase == Phase.ACTIVE;
        }
        // A scheduler may queue before returning false/throwing, or cancellation
        // may remove the action before it is actually queued. Reap it again after
        // postDelayed returns. Terminal state makes a retained callback inert.
        if (!accepted) removeTimeout();
        return accepted;
    }

    /** Called immediately before accepting a completed capture; exactly one wins. */
    boolean deliver() { return complete(Phase.DELIVERED); }

    /** A capture/decoder failure terminates the current attempt, never restarts it. */
    boolean fail() { return complete(Phase.FAILED); }

    private boolean complete(Phase terminal) {
        synchronized (this) {
            if (phase != Phase.ACTIVE) return false;
            phase = terminal;
        }
        removeTimeout();
        return true;
    }

    /** Lifecycle cancellation is valid even before a shutter or during arming. */
    void cancel() {
        synchronized (this) {
            if (phase == Phase.NEW || phase == Phase.ARMING || phase == Phase.ACTIVE) phase = Phase.CANCELLED;
        }
        removeTimeout();
    }

    synchronized boolean isActive() { return phase == Phase.ACTIVE; }

    private void expire() {
        synchronized (this) {
            if (phase != Phase.ARMING && phase != Phase.ACTIVE) return;
            // Block worker delivery before notifying the caller's UI handler.
            phase = Phase.TIMED_OUT;
        }
        try { onTimeout.run(); }
        catch (RuntimeException unavailable) { /* Terminal ownership still prevents a late result. */ }
    }

    private void removeTimeout() {
        try { scheduler.removeCallbacks(timeout); }
        catch (RuntimeException unavailable) { /* A retained callback sees terminal state and is inert. */ }
    }
}
