package at.energieagent.austria;

import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-JVM CAS/owner/failure tests using invented data; no Android runtime or filesystem. */
public final class HouseholdLeaseTest {
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void fails(Action action) throws Exception {
        try { action.run(); } catch (Exception expected) { return; }
        throw new AssertionError("Expected failure");
    }
    private static void test(String name, Action action) throws Exception {
        action.run(); passed++; System.out.println("PASS " + name);
    }
    private static SecretKey randomKey() throws Exception {
        KeyGenerator generator = KeyGenerator.getInstance("AES"); generator.init(256); return generator.generateKey();
    }
    private static final class Blob implements EncryptedStore.BlobStore {
        byte[] value;
        int reads, writes, removes;
        boolean failRead, failWrite, failAfterWrite, ignoreWrite, failRemove;
        CountDownLatch writeStarted, writeContinue;
        @Override public byte[] read() throws Exception {
            reads++; if (failRead) throw new IOException("invented-read-error");
            return value == null ? null : value.clone();
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            writes++;
            if (writeStarted != null) {
                writeStarted.countDown();
                if (!writeContinue.await(5, TimeUnit.SECONDS)) throw new IOException("invented-timeout");
            }
            if (failWrite) throw new IOException("invented-write-error");
            if (!ignoreWrite) value = ciphertext.clone();
            if (failAfterWrite) throw new IOException("invented-ack-error");
        }
        @Override public void remove() throws Exception {
            removes++; if (failRemove) throw new IOException("invented-delete-error"); value = null;
        }
    }
    private static final class Keys implements EncryptedStore.KeyProvider {
        SecretKey key;
        int creates, removes;
        boolean failRemove;
        @Override public SecretKey existing() { return key; }
        @Override public SecretKey create() throws Exception { creates++; key = randomKey(); return key; }
        @Override public void remove() throws Exception {
            removes++; if (failRemove) throw new IOException("invented-key-delete-error"); key = null;
        }
    }
    private static final class Fixture {
        final Blob blob = new Blob(); final Keys keys = new Keys();
        final EncryptedStore store = new EncryptedStore(blob, keys);
        final HouseholdLease lease = new HouseholdLease(store);
    }

    public static void main(String[] args) throws Exception {
        test("new household owner is lazy and empty read does not create data or a key", () -> {
            Fixture f = new Fixture(); check(f.blob.reads == 0 && f.keys.creates == 0, "Construction read data");
            HouseholdLease.Snapshot first = f.lease.read(), second = f.lease.read();
            check(first.value == null && first.revision.matches("[a-f0-9]{32}-0"), "Unexpected empty snapshot");
            check(first.revision.equals(second.revision) && f.blob.writes == 0 && f.keys.creates == 0, "Read changed state"); f.lease.close();
        });
        test("CAS rejects missing, stale and malformed revisions before storage access", () -> {
            Fixture f = new Fixture(); String initial = f.lease.read().revision; int before = f.blob.reads;
            for (String invalid : new String[]{null, "", initial + "0", "../../other", initial.replace("-0", "-1")}) {
                fails(() -> f.lease.write("{\"invented\":1}", invalid)); fails(() -> f.lease.remove(invalid));
            }
            check(f.blob.reads == before && f.blob.writes == 0 && f.blob.removes == 0 && f.lease.read().revision.equals(initial), "Stale operation performed IO");
            String next = f.lease.write("{\"invented\":1}", initial);
            check(!next.equals(initial) && f.lease.read().revision.equals(next), "Write did not advance revision");
            fails(() -> f.lease.write("replacement", initial)); fails(() -> f.lease.remove(initial));
            check(f.blob.writes == 1 && f.blob.removes == 0, "Stale operation mutated data"); f.lease.close();
        });
        test("change-away-and-back and empty deletion both invalidate earlier confirmations", () -> {
            Fixture f = new Fixture(); String revision = f.lease.read().revision;
            revision = f.lease.write("A", revision); String old = revision;
            revision = f.lease.write("B", revision); revision = f.lease.write("A", revision);
            check(f.lease.read().value.equals("A") && !revision.equals(old), "ABA revision reused");
            fails(() -> f.lease.write("stale", old));
            revision = f.lease.remove(revision); String removed = revision;
            revision = f.lease.remove(revision); check(!revision.equals(removed) && f.lease.read().value == null, "Empty removal reused revision"); f.lease.close();
        });
        test("new owner and explicit close revoke old handles without touching a different record", () -> {
            Fixture f = new Fixture(); String first = f.lease.read().revision;
            String saved = f.lease.write("invented-own-record", first);
            HouseholdLease replacement = new HouseholdLease(f.store); HouseholdLease.Snapshot latest = replacement.read();
            check(!latest.revision.equals(saved) && latest.value.equals("invented-own-record"), "Owner replacement lost data or reused revision");
            int writes = f.blob.writes; f.lease.close();
            fails(f.lease::read); fails(() -> f.lease.write("revoked", saved)); fails(() -> f.lease.remove(saved));
            check(f.lease.failureRevision() == null && f.blob.writes == writes, "Revoked owner retained capability");
            replacement.close(); fails(replacement::read); check(replacement.failureRevision() == null, "Closed owner retained revision");
        });
        test("invalid input and malformed Unicode cannot persist or create a key", () -> {
            Fixture f = new Fixture(); String revision = f.lease.read().revision;
            char[] chars = new char[EncryptedStore.MAX_CHARS + 1]; Arrays.fill(chars, 'x');
            for (String invalid : new String[]{null, "", new String(chars), "\uD800"}) {
                String expected = f.lease.failureRevision(); fails(() -> f.lease.write(invalid, expected));
            }
            check(f.keys.creates == 0 && f.blob.writes == 0 && f.blob.value == null, "Invalid record persisted"); f.lease.close();
        });
        test("failed write and missing write acknowledgement never allow reuse of the preview", () -> {
            Fixture f = new Fixture(); String revision = f.lease.write("before", f.lease.read().revision);
            f.blob.failWrite = true; String first = revision; fails(() -> f.lease.write("blocked", first)); f.blob.failWrite = false;
            check(!first.equals(f.lease.read().revision) && f.lease.read().value.equals("before"), "Failed write reused revision or lost old data");
            fails(() -> f.lease.write("stale", first));
            f.blob.failAfterWrite = true; String second = f.lease.read().revision; fails(() -> f.lease.write("committed-with-error", second)); f.blob.failAfterWrite = false;
            check(!second.equals(f.lease.read().revision) && f.lease.read().value.equals("committed-with-error"), "Ambiguous commit not visible on fresh read");
            fails(() -> f.lease.write("stale", second)); f.lease.close();
        });
        test("readback verifies write acknowledgement and refuses silently dropped writes", () -> {
            Fixture f = new Fixture(); String revision = f.lease.write("before", f.lease.read().revision);
            f.blob.ignoreWrite = true; fails(() -> f.lease.write("after", revision));
            check(f.lease.read().value.equals("before") && !f.lease.read().revision.equals(revision), "Dropped write reported success"); f.lease.close();
        });
        test("unreadable encrypted record exposes only revision metadata for explicit full deletion", () -> {
            Fixture f = new Fixture(); String revision = f.lease.write("invented", f.lease.read().revision);
            f.blob.value[f.blob.value.length - 1] ^= 1; fails(f.lease::read);
            check(f.lease.failureRevision().equals(revision), "Corrupt record cannot be explicitly removed");
            fails(() -> f.lease.write("cannot-overwrite-corruption", revision));
            String current = f.lease.failureRevision(); check(!current.equals(revision), "Failed attempt retained old confirmation");
            String removed = f.lease.remove(current); check(f.lease.read().value == null && f.keys.key == null && !removed.equals(current), "Explicit removal failed"); f.lease.close();
        });
        test("failed ciphertext or key deletion stays visible and requires a fresh revision to retry", () -> {
            Fixture f = new Fixture(); String revision = f.lease.write("invented", f.lease.read().revision);
            f.blob.failRemove = true; fails(() -> f.lease.remove(revision));
            check(f.keys.removes == 0 && f.lease.read().value.equals("invented"), "Failed blob deletion removed key");
            f.blob.failRemove = false; f.keys.failRemove = true; String next = f.lease.read().revision; fails(() -> f.lease.remove(next));
            check(f.blob.value == null && f.keys.key != null && !next.equals(f.lease.failureRevision()), "Partial deletion falsely completed");
            f.keys.failRemove = false; f.lease.remove(f.lease.failureRevision()); check(f.keys.key == null, "Explicit retry did not remove key"); f.lease.close();
        });
        test("same-revision concurrent writers commit at most one record", () -> {
            Fixture f = new Fixture(); String revision = f.lease.read().revision;
            CountDownLatch go = new CountDownLatch(1); java.util.concurrent.atomic.AtomicInteger successes = new java.util.concurrent.atomic.AtomicInteger();
            Runnable write = () -> { try { go.await(); f.lease.write("invented", revision); successes.incrementAndGet(); } catch (Exception expected) {} };
            Thread first = new Thread(write), second = new Thread(write); first.start(); second.start(); go.countDown(); first.join(5000); second.join(5000);
            check(!first.isAlive() && !second.isAlive() && successes.get() == 1 && f.blob.writes == 1, "Concurrent CAS accepted twice"); f.lease.close();
        });
        test("replacement owner waits for running IO then removes it; old owner cannot resurrect data", () -> {
            Fixture f = new Fixture(); String revision = f.lease.read().revision;
            f.blob.writeStarted = new CountDownLatch(1); f.blob.writeContinue = new CountDownLatch(1);
            AtomicReference<Throwable> failure = new AtomicReference<>(); AtomicReference<HouseholdLease> replacement = new AtomicReference<>();
            Thread writer = new Thread(() -> { try { f.lease.write("old", revision); } catch (Throwable problem) { failure.set(problem); } });
            writer.start(); check(f.blob.writeStarted.await(5, TimeUnit.SECONDS), "Write did not begin");
            Thread next = new Thread(() -> { try { HouseholdLease lease = new HouseholdLease(f.store); replacement.set(lease); lease.remove(lease.read().revision); } catch (Throwable problem) { failure.set(problem); } });
            next.start(); f.blob.writeContinue.countDown(); writer.join(5000); next.join(5000);
            check(!writer.isAlive() && !next.isAlive() && failure.get() == null && replacement.get() != null, "Concurrent replacement failed");
            check(replacement.get().read().value == null && f.keys.key == null, "Running write survived replacement/delete");
            fails(() -> f.lease.write("resurrection", f.lease.failureRevision())); replacement.get().close();
        });
        test("revision exhaustion revokes the owner before storage mutation", () -> {
            Fixture f = new Fixture(); java.lang.reflect.Field counter = HouseholdLease.class.getDeclaredField("counter"); counter.setAccessible(true);
            counter.setLong(f.lease, 9_999_999_999_999_999L); String revision = f.lease.read().revision;
            fails(() -> f.lease.write("overflow", revision)); check(f.blob.writes == 0 && f.lease.failureRevision() == null, "Counter wrapped or wrote after exhaustion");
        });
        System.out.println(passed + " household lease host-JVM tests passed; no Android runtime or device test was run.");
    }
}
