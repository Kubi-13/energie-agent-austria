package at.energieagent.austria;

import java.util.ArrayList;
import java.util.List;

/** Fake monotonic clock exercises the actual production deadline owner, no Android/profile access. */
public final class InvoiceReadDeadlineTest {
    private static int passed;
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private interface Action { void run(); }
    private static void test(String name, Action action) { action.run(); passed++; System.out.println("PASS " + name); }
    private static final class Scheduled {
        final Runnable action;
        final long at;
        boolean removed;
        Scheduled(Runnable action, long at) { this.action = action; this.at = at; }
    }
    private static final class Clock implements InvoiceReadDeadline.Scheduler {
        long now;
        int posted;
        boolean reject, fail;
        final List<Scheduled> tasks = new ArrayList<>();
        @Override public boolean postDelayed(Runnable action, long delay) {
            check(delay == 120000, "Read bound changed");
            posted++;tasks.add(new Scheduled(action, now + delay));
            if (fail) throw new IllegalStateException("test scheduler unavailable");
            return !reject;
        }
        @Override public void removeCallbacks(Runnable action) {
            for (Scheduled task : tasks) if (task.action == action) task.removed = true;
        }
        void advance(long duration) {
            now += duration;
            for (Scheduled task : new ArrayList<>(tasks)) {
                if (!task.removed && task.at <= now) {task.removed = true;task.action.run();}
            }
        }
        Runnable firstCallback() { return tasks.get(0).action; }
    }
    public static void main(String[] args) {
        test("human selection can remain open beyond two minutes without scheduling active work", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            clock.advance(24 * 60 * 60 * 1000L);
            check(clock.posted == 0 && expired[0] == 0, "Human waiting acquired a deadline");
            deadline.cancel();check(!deadline.startProcessing(), "Cancelled waiting request restarted");
        });
        test("selection after a long wait receives the full bounded processing interval", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            clock.advance(180000);check(deadline.startProcessing(), "Processing was refused");
            clock.advance(119999);check(expired[0] == 0, "Human time was counted");
            clock.advance(1);check(expired[0] == 1, "Active processing did not time out");
        });
        test("duplicate processing cannot extend the original read deadline", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(deadline.startProcessing(), "Initial processing failed");clock.advance(60000);
            check(!deadline.startProcessing() && clock.posted == 1, "Duplicate scheduled another timeout");
            clock.advance(60000);check(expired[0] == 1, "Duplicate postponed expiry");
        });
        test("cancellation while waiting does not schedule or emit a read failure", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            deadline.cancel();deadline.cancel();clock.advance(3600000);
            check(!deadline.startProcessing() && clock.posted == 0 && expired[0] == 0, "Waiting cancellation reopened work");
        });
        test("cancellation invalidates even a callback already obtained by the dispatcher", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(deadline.startProcessing(), "Start failed");Runnable stale = clock.firstCallback();
            deadline.cancel();stale.run();stale.run();clock.advance(120000);
            check(expired[0] == 0, "Late cancelled callback emitted failure");
        });
        test("an old cancelled request cannot expire a later request", () -> {
            Clock clock = new Clock();int[] oldExpired = {0}, newExpired = {0};
            InvoiceReadDeadline old = new InvoiceReadDeadline(clock, () -> oldExpired[0]++);
            check(old.startProcessing(), "Old start failed");Runnable stale = clock.firstCallback();old.cancel();
            clock.advance(30000);
            InvoiceReadDeadline next = new InvoiceReadDeadline(clock, () -> newExpired[0]++);
            check(next.startProcessing(), "New start failed");stale.run();clock.advance(90000);
            check(oldExpired[0] == 0 && newExpired[0] == 0, "Stale callback changed new lifetime");
            clock.advance(30000);check(newExpired[0] == 1, "New deadline missing");
        });
        test("an expired callback emits exactly once and cannot restart the request", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(deadline.startProcessing(), "Start failed");Runnable repeat = clock.firstCallback();
            clock.advance(120000);repeat.run();deadline.cancel();repeat.run();
            check(expired[0] == 1 && !deadline.startProcessing(), "Expiry reopened or repeated");
        });
        test("a rejecting scheduler refuses processing and ignores any queued callback", () -> {
            Clock clock = new Clock();clock.reject = true;int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(!deadline.startProcessing(), "Rejected timer allowed processing");
            clock.firstCallback().run();clock.advance(120000);
            check(expired[0] == 0 && !deadline.startProcessing(), "Rejected timer later became valid");
        });
        test("a throwing scheduler refuses processing and invalidates its tentative callback", () -> {
            Clock clock = new Clock();clock.fail = true;int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(!deadline.startProcessing(), "Unavailable scheduler allowed unbounded processing");
            clock.firstCallback().run();check(expired[0] == 0, "Failed schedule produced expiry");
        });
        test("successful completion uses the same cancellation path without later timeout", () -> {
            Clock clock = new Clock();int[] expired = {0};
            InvoiceReadDeadline deadline = new InvoiceReadDeadline(clock, () -> expired[0]++);
            check(deadline.startProcessing(), "Start failed");clock.advance(500);deadline.cancel();
            clock.advance(120000);check(expired[0] == 0, "Completed read later failed");
        });
        System.out.println("InvoiceReadDeadline: " + passed + " checks passed; simulated human wait and active read clock, no Android calls.");
    }
}
