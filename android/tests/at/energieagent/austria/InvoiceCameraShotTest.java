package at.energieagent.austria;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Actual capture owner with an invented monotonic scheduler; no Android/camera,
 * photo, existing profile, permission changes or device calls occur here.
 */
public final class InvoiceCameraShotTest {
    private static int passed;
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void test(String name, Runnable action) { action.run(); passed++; System.out.println("PASS " + name); }
    private static void await(CountDownLatch value) {
        try { check(value.await(2, TimeUnit.SECONDS), "Bounded test worker did not complete"); }
        catch (InterruptedException stopped) { Thread.currentThread().interrupt(); throw new AssertionError(stopped); }
    }
    private static Thread start(Runnable action, AtomicReference<Throwable> failure, CountDownLatch done) {
        Thread value = new Thread(() -> {try {action.run();} catch (Throwable problem) {failure.compareAndSet(null, problem);} finally {done.countDown();}}, "invented-camera-owner-test");
        value.setDaemon(true);value.start();return value;
    }
    private static final class Scheduled {
        final Runnable action;
        final long at;
        boolean removed;
        Scheduled(Runnable action, long at) { this.action = action; this.at = at; }
    }
    private static class Clock implements InvoiceCameraShot.Scheduler {
        long now;
        int posted;
        boolean reject, failPost, failRemove;
        Runnable duringPost;
        final List<Scheduled> tasks = new ArrayList<>();
        @Override public boolean postDelayed(Runnable action, long delay) {
            check(delay == 30000 && delay == InvoiceCameraShot.TIMEOUT_MILLIS, "Active capture bound changed");
            synchronized (this) {posted++;tasks.add(new Scheduled(action, now + delay));}
            if (duringPost != null) duringPost.run();
            if (failPost) throw new IllegalStateException("invented scheduler unavailable");
            return !reject;
        }
        @Override public synchronized void removeCallbacks(Runnable action) {
            if (failRemove) throw new IllegalStateException("invented remove unavailable");
            for (Scheduled task : tasks) if (task.action == action) task.removed = true;
        }
        void advance(long duration) {
            List<Runnable> due = new ArrayList<>();
            synchronized (this) {
                now += duration;
                for (Scheduled task : tasks) if (!task.removed && task.at <= now) {task.removed = true;due.add(task.action);}
            }
            for (Runnable action : due) action.run();
        }
        synchronized Runnable first() { return tasks.get(0).action; }
        synchronized boolean firstRemoved() { return tasks.get(0).removed; }
    }
    public static void main(String[] args) {
        test("human aiming remains untimed until the shutter is accepted", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            clock.advance(24 * 60 * 60 * 1000L);
            check(clock.posted == 0 && !shot.isActive() && expired[0] == 0, "Human waiting was bounded");
            check(shot.begin() && shot.isActive(), "Shutter after human wait refused");
        });
        test("only the first shutter is accepted and duplicates cannot extend its deadline", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(shot.begin(), "First shutter refused");clock.advance(15000);
            check(!shot.begin() && clock.posted == 1, "Duplicate shutter rearmed deadline");clock.advance(14999);
            check(shot.isActive() && expired[0] == 0, "Shot expired early");clock.advance(1);
            check(!shot.isActive() && expired[0] == 1, "Original active deadline missing");
        });
        test("expiry invalidates delivery before notifying the timeout handler", () -> {
            Clock clock = new Clock();AtomicInteger expired = new AtomicInteger();InvoiceCameraShot[] owner = new InvoiceCameraShot[1];
            owner[0] = new InvoiceCameraShot(clock, () -> {check(!owner[0].isActive() && !owner[0].deliver(), "Handler observed active expired shot");expired.incrementAndGet();});
            check(owner[0].begin(), "Start failed");clock.advance(30000);
            check(expired.get() == 1 && !owner[0].begin() && !owner[0].fail(), "Expired owner restarted");
        });
        test("a successful capture wins once and makes retained timer callbacks inert", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(shot.begin(), "Start failed");Runnable stale = clock.first();clock.advance(400);
            check(shot.deliver() && !shot.deliver() && !shot.fail() && !shot.isActive(), "Success was repeated");
            stale.run();clock.advance(60000);check(expired[0] == 0 && clock.firstRemoved(), "Completed result later expired");
        });
        test("capture failure is terminal and does not permit a second shutter", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(shot.begin() && shot.fail(), "Failure not accepted");
            check(!shot.begin() && !shot.deliver() && !shot.fail(), "Failed shot was reopened");
            clock.first().run();check(expired[0] == 0 && !shot.isActive(), "Failed shot timed out later");
        });
        test("lifecycle cancellation before a shutter never schedules active work", () -> {
            Clock clock = new Clock();InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> {throw new AssertionError("Unexpected expiry");});
            shot.cancel();shot.cancel();check(!shot.begin() && !shot.deliver() && !shot.fail() && clock.posted == 0, "Cancelled waiting owner activated");
        });
        test("pause cancellation during a shot blocks late JPEG delivery and timeout", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(shot.begin(), "Start failed");Runnable stale = clock.first();shot.cancel();shot.cancel();
            stale.run();clock.advance(30000);check(!shot.deliver() && !shot.begin() && expired[0] == 0, "Cancelled worker was accepted");
        });
        test("a rejecting scheduler fails closed even when it queued the task first", () -> {
            Clock clock = new Clock();clock.reject = true;int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(!shot.begin() && !shot.isActive() && !shot.deliver(), "Rejected clock permitted unbounded shot");
            clock.first().run();check(expired[0] == 0 && clock.firstRemoved() && !shot.begin(), "Rejected clock became active later");
        });
        test("a throwing scheduler fails closed and invalidates its tentative queued task", () -> {
            Clock clock = new Clock();clock.failPost = true;int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(!shot.begin() && !shot.deliver(), "Throwing clock permitted shot");clock.first().run();
            check(expired[0] == 0 && clock.firstRemoved(), "Tentative failed timer emitted expiry");
        });
        test("failed callback removal cannot revive a completed capture", () -> {
            Clock clock = new Clock();clock.failRemove = true;int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(shot.begin() && shot.deliver(), "Removal failure escaped success cleanup");shot.cancel();clock.first().run();
            check(expired[0] == 0 && !shot.deliver(), "Unremovable callback revived capture");
        });
        test("failed callback removal cannot reopen a rejected clock", () -> {
            Clock clock = new Clock();clock.reject = true;clock.failRemove = true;int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            check(!shot.begin(), "Rejected clock was accepted");clock.first().run();check(expired[0] == 0 && !shot.isActive(), "Retained rejected task fired");
        });
        test("an inline clock expiry cannot be undone when scheduling returns", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            clock.duringPost = () -> clock.first().run();
            check(!shot.begin() && expired[0] == 1 && !shot.isActive() && !shot.deliver(), "Inline expiry was reopened");clock.first().run();
            check(expired[0] == 1, "Inline callback fired twice");
        });
        test("cancellation while scheduling cannot be undone by the scheduler return", () -> {
            Clock clock = new Clock();int[] expired = {0};InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> expired[0]++);
            clock.duringPost = shot::cancel;
            check(!shot.begin() && !shot.isActive() && clock.firstRemoved(), "Scheduling reactivated cancelled capture");clock.first().run();
            check(expired[0] == 0 && !shot.deliver(), "Cancelled arming callback delivered");
        });
        test("delivery during unconfirmed scheduling cannot bypass a later clock rejection", () -> {
            Clock clock = new Clock();clock.reject = true;InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> {throw new AssertionError("Unexpected expiry");});
            clock.duringPost = () -> check(!shot.deliver(), "Worker bypassed clock confirmation");
            check(!shot.begin() && !shot.isActive(), "Rejected arming owner activated");
        });
        test("a broken timeout observer leaves the result terminal", () -> {
            Clock clock = new Clock();InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> {throw new IllegalStateException("invented UI unavailable");});
            check(shot.begin(), "Start failed");clock.first().run();check(!shot.deliver() && !shot.begin() && !shot.isActive(), "Broken observer reopened capture");
        });
        test("cross-thread cancellation during clock registration cannot leak a late timer", () -> {
            Clock clock = new Clock();CountDownLatch posting = new CountDownLatch(1), release = new CountDownLatch(1), done = new CountDownLatch(1);
            AtomicReference<Throwable> failure = new AtomicReference<>();AtomicInteger expired = new AtomicInteger();InvoiceCameraShot shot = new InvoiceCameraShot(clock, expired::incrementAndGet);
            clock.duringPost = () -> {posting.countDown();await(release);};
            start(() -> check(!shot.begin(), "Cancelled registration accepted"), failure, done);await(posting);shot.cancel();release.countDown();await(done);
            check(failure.get() == null && clock.firstRemoved() && !shot.deliver(), "Registration/cancel race failed");clock.first().run();check(expired.get() == 0, "Late registration expired");
        });
        test("concurrent shutter attempts claim exactly one active capture", () -> {
            Clock clock = new Clock();CountDownLatch start = new CountDownLatch(1), done = new CountDownLatch(2);AtomicReference<Throwable> failure = new AtomicReference<>();AtomicInteger accepted = new AtomicInteger();
            InvoiceCameraShot shot = new InvoiceCameraShot(clock, () -> {});
            Runnable contender = () -> {await(start);if (shot.begin()) accepted.incrementAndGet();};
            start(contender, failure, done);start(contender, failure, done);start.countDown();await(done);
            check(failure.get() == null && accepted.get() == 1 && clock.posted == 1 && shot.isActive(), "Duplicate shutter raced through");shot.cancel();
        });
        test("worker completion racing timeout has exactly one winning terminal result", () -> {
            for (int i = 0; i < 64; i++) {
                Clock clock = new Clock();CountDownLatch start = new CountDownLatch(1), done = new CountDownLatch(2);AtomicReference<Throwable> failure = new AtomicReference<>();AtomicInteger delivered = new AtomicInteger(), expired = new AtomicInteger();
                InvoiceCameraShot shot = new InvoiceCameraShot(clock, expired::incrementAndGet);check(shot.begin(), "Start failed");Runnable timer = clock.first();
                start(() -> {await(start);if (shot.deliver()) delivered.incrementAndGet();}, failure, done);
                start(() -> {await(start);timer.run();}, failure, done);start.countDown();await(done);
                check(failure.get() == null && delivered.get() + expired.get() == 1 && !shot.isActive() && !shot.deliver(), "Completion/timeout produced two results");
            }
        });
        test("a stale callback of an old camera cannot expire a new camera owner", () -> {
            Clock clock = new Clock();int[] oldExpired = {0}, nextExpired = {0};InvoiceCameraShot old = new InvoiceCameraShot(clock, () -> oldExpired[0]++);
            check(old.begin(), "Old start failed");Runnable stale = clock.first();old.cancel();clock.advance(10000);
            InvoiceCameraShot next = new InvoiceCameraShot(clock, () -> nextExpired[0]++);check(next.begin(), "Next start failed");stale.run();clock.advance(20000);
            check(oldExpired[0] == 0 && nextExpired[0] == 0 && next.isActive(), "Old callback expired newer camera");clock.advance(10000);
            check(nextExpired[0] == 1, "New owner lost own deadline");
        });
        System.out.println("InvoiceCameraShot: " + passed + " checks passed; simulated active capture clock and bounded JVM races, no Android/camera calls.");
    }
}
