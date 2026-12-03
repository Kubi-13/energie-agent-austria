package at.energieagent.austria;

import java.io.IOException;
import java.util.Arrays;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-JVM tests, not Android device/Keystore/instrumentation tests. */
public final class NativeCoreTest {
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
    private static final class MemoryBlob implements EncryptedStore.BlobStore {
        byte[] value;
        boolean failRead, failWrite, failRemove;
        CountDownLatch writeStarted, writeContinue;
        @Override public byte[] read() throws Exception {
            if (failRead) throw new IOException("test");
            return value == null ? null : value.clone();
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            if (failWrite) throw new IOException("test");
            if (writeStarted != null) {
                writeStarted.countDown();
                if (!writeContinue.await(5, TimeUnit.SECONDS)) throw new AssertionError("Write timed out");
            }
            value = ciphertext.clone();
        }
        @Override public void remove() throws Exception { if (failRemove) throw new IOException("test"); value = null; }
    }
    private static final class MemoryKeys implements EncryptedStore.KeyProvider {
        SecretKey key;
        int creates, removes;
        boolean failRemove;
        @Override public SecretKey existing() { return key; }
        @Override public SecretKey create() throws Exception { creates++; key = randomKey(); return key; }
        @Override public void remove() throws Exception {
            removes++;
            if (failRemove) throw new IOException("test");
            key = null;
        }
    }
    private static final class Fixture {
        final MemoryBlob blob = new MemoryBlob();
        final MemoryKeys keys = new MemoryKeys();
        final EncryptedStore store = new EncryptedStore(blob, keys);
    }

    public static void main(String[] args) throws Exception {
        test("empty read creates neither file nor key", () -> {
            Fixture f = new Fixture();
            check(f.store.read() == null && f.blob.value == null && f.keys.creates == 0, "Read changed storage");
        });
        test("round trip including Unicode and JSON escaped content", () -> {
            Fixture f = new Fixture(); String text = "{\"name\":\"Grüße aus Wien ⚡\",\"line\":\"a\\nb\"}";
            f.store.write(text); check(text.equals(f.store.read()), "Round trip failed");
            check(f.keys.creates == 1, "Wrong key count");
            check(!new String(f.blob.value, java.nio.charset.StandardCharsets.UTF_8).contains("Grüße"), "Plaintext persisted");
        });
        test("each write uses a fresh nonce and retains the key", () -> {
            Fixture f = new Fixture(); f.store.write("same"); byte[] first = f.blob.value.clone();
            f.store.write("same");
            check(!Arrays.equals(Arrays.copyOfRange(first, 8, 20), Arrays.copyOfRange(f.blob.value, 8, 20)), "Nonce reused");
            check(f.keys.creates == 1 && "same".equals(f.store.read()), "Unexpected key change");
        });
        test("tampered ciphertext rejects read and overwrite until explicit removal", () -> {
            Fixture f = new Fixture(); f.store.write("private"); f.blob.value[f.blob.value.length - 1] ^= 1;
            byte[] damaged = f.blob.value.clone(); fails(f.store::read); fails(() -> f.store.write("replacement"));
            check(Arrays.equals(damaged, f.blob.value), "Corrupt record overwritten");
            f.store.remove(); f.store.write("new"); check("new".equals(f.store.read()), "Explicit recovery failed");
        });
        test("version, truncation and oversized envelopes fail closed", () -> {
            Fixture f = new Fixture(); f.store.write("private"); byte[] valid = f.blob.value.clone();
            f.blob.value[4] = 2; fails(f.store::read);
            f.blob.value = Arrays.copyOf(valid, 20); fails(f.store::read);
            f.blob.value = Arrays.copyOf(valid, valid.length - 1); fails(f.store::read);
            f.blob.value = new byte[EncryptedStore.MAX_BLOB_BYTES + 1]; fails(f.store::read);
        });
        test("wrong or missing keys fail closed without replacement key creation", () -> {
            Fixture f = new Fixture(); f.store.write("private"); byte[] before = f.blob.value.clone();
            f.keys.key = randomKey(); fails(f.store::read); fails(() -> f.store.write("bad"));
            f.keys.key = null; fails(f.store::read); fails(() -> f.store.write("bad"));
            check(f.keys.creates == 1 && Arrays.equals(before, f.blob.value), "Missing key silently replaced");
        });
        test("input character bound and malformed Unicode rejected before persistence", () -> {
            Fixture f = new Fixture(); char[] chars = new char[EncryptedStore.MAX_CHARS + 1]; Arrays.fill(chars, 'x');
            fails(() -> f.store.write(new String(chars))); fails(() -> f.store.write(null));
            fails(() -> f.store.write("\uD800"));
            check(f.keys.creates == 0 && f.blob.value == null, "Invalid input persisted");
            f.store.write(new String(chars, 0, EncryptedStore.MAX_CHARS));
            check(f.store.read().length() == EncryptedStore.MAX_CHARS, "Boundary input rejected");
        });
        test("read failures and atomic write failures preserve existing content", () -> {
            Fixture f = new Fixture(); f.store.write("before"); byte[] before = f.blob.value.clone();
            f.blob.failRead = true; fails(() -> f.store.write("after")); f.blob.failRead = false;
            f.blob.failWrite = true; fails(() -> f.store.write("after")); f.blob.failWrite = false;
            check(Arrays.equals(before, f.blob.value) && "before".equals(f.store.read()), "Record changed on failure");
        });
        test("ciphertext deletion failure does not delete key or report success", () -> {
            Fixture f = new Fixture(); f.store.write("private"); f.blob.failRemove = true;
            fails(f.store::remove); check(f.keys.removes == 0 && "private".equals(f.store.read()), "Key deleted prematurely");
            f.blob.failRemove = false; f.store.remove();
            check(f.blob.value == null && f.keys.key == null, "Retry did not remove both");
        });
        test("key deletion failure remains visible and removal can be retried", () -> {
            Fixture f = new Fixture(); f.store.write("private"); f.keys.failRemove = true;
            fails(f.store::remove); check(f.blob.value == null && f.keys.key != null, "Wrong partial deletion state");
            f.keys.failRemove = false; f.store.remove();
            check(f.keys.key == null && f.store.read() == null, "Retry failed");
        });
        test("new native owner and explicit close reject stale bridge operations", () -> {
            Fixture f = new Fixture(); StoreLease first = new StoreLease(f.store); first.write("before");
            StoreLease second = new StoreLease(f.store); second.remove(); first.close();
            fails(() -> first.write("resurrection")); fails(first::read); fails(first::remove);
            check(second.read() == null, "Old bridge restored data"); second.write("current"); second.close();
            fails(() -> second.write("closed")); fails(second::read); fails(second::remove);
        });
        test("owner replacement and deletion serialize behind an already running write", () -> {
            Fixture f = new Fixture(); StoreLease first = new StoreLease(f.store);
            f.blob.writeStarted = new CountDownLatch(1); f.blob.writeContinue = new CountDownLatch(1);
            AtomicReference<Throwable> failure = new AtomicReference<>();
            AtomicReference<StoreLease> next = new AtomicReference<>();
            Thread writer = new Thread(() -> { try { first.write("old"); } catch (Throwable error) { failure.set(error); } });
            writer.start(); check(f.blob.writeStarted.await(5, TimeUnit.SECONDS), "Write did not start");
            Thread replacement = new Thread(() -> {
                try { StoreLease second = new StoreLease(f.store); next.set(second); second.remove(); }
                catch (Throwable error) { failure.set(error); }
            });
            replacement.start(); f.blob.writeContinue.countDown(); writer.join(5000); replacement.join(5000);
            check(!writer.isAlive() && !replacement.isAlive() && failure.get() == null, "Concurrent operation failed");
            check(next.get() != null && next.get().read() == null && f.keys.key == null, "Delete raced with prior write");
            fails(() -> first.write("resurrection")); next.get().close();
        });
        test("bundle policy allows only exact approved GET assets", () -> {
            String[] assets = {"day.html", "day.css", "local-home.svg", "icon.svg", "icons/icon-192.png",
                "modules/day-analysis.js", "modules/agent-port.js", "modules/source-registry.js", "modules/meter-catalog.js", "modules/local-store.js",
                "modules/local-service.js", "modules/local-view.js", "android-platform.js", "android-boot.js"};
            for (String asset : assets) check(asset.equals(ContentPolicy.asset(ContentPolicy.ORIGIN + "/" + asset, "GET")), "Missing asset " + asset);
            String[] denied = {"http://appassets.androidplatform.net/day.html", "https://evil.example/day.html",
                ContentPolicy.START_URL + "?a=1", ContentPolicy.START_URL + "#x", ContentPolicy.ORIGIN + "/../day.html",
                ContentPolicy.ORIGIN + "/%64ay.html", ContentPolicy.ORIGIN + "/modules/../day.html",
                ContentPolicy.ORIGIN + "/modules/day-client.js", ContentPolicy.ORIGIN + "/local-sw.js",
                "https://appassets.androidplatform.net:443/day.html", "https://user@appassets.androidplatform.net/day.html",
                "https://appassets.androidplatform.net.evil.example/day.html", "file:///day.html", "content://day.html", "data:text/html,test"};
            for (String url : denied) check(ContentPolicy.asset(url, "GET") == null, "Allowed " + url);
            check(ContentPolicy.asset(ContentPolicy.START_URL, "POST") == null, "Allowed POST");
            check(ContentPolicy.asset(ContentPolicy.START_URL, "get") == null, "Allowed malformed method");
        });
        test("portal requires exact URL, main frame, GET and explicit user gesture", () -> {
            check(ContentPolicy.externalPortal(ContentPolicy.PORTAL_URL, true, true, "GET"), "Portal rejected");
            check(!ContentPolicy.externalPortal(ContentPolicy.PORTAL_URL, true, false, "GET"), "Gesture bypass");
            check(!ContentPolicy.externalPortal(ContentPolicy.PORTAL_URL, false, true, "GET"), "Frame bypass");
            check(!ContentPolicy.externalPortal(ContentPolicy.PORTAL_URL, true, true, "POST"), "Method bypass");
            check(!ContentPolicy.externalPortal(ContentPolicy.PORTAL_URL + "?next=evil", true, true, "GET"), "URL bypass");
        });
        System.out.println(passed + " host-JVM tests passed; no Android runtime or device test was run.");
    }
}
