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
            String[] assets = {"day.html", "day.css", "local-home.svg", "hausgarten.png", "icon.svg", "icons/icon-192.png",
                "modules/day-analysis.js", "modules/flow-demo.js", "modules/agent-port.js", "modules/source-registry.js", "modules/wienernetze-demo.js", "modules/meter-catalog.js", "modules/local-store.js",
                "modules/comfort-analysis.js",
                "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js", "backup-platform.js", "household-platform.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
            "modules/invoice-parser.js","modules/invoice-ocr.js","modules/invoice-view.js","invoice-platform.js","vendor/invoice-ocr/CORE-LICENSE.txt","vendor/invoice-ocr/TESSERACT-LICENSE.txt","vendor/invoice-ocr/deu.traineddata","vendor/invoice-ocr/manifest.json","vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm","modules/invoice-worker.js",
                "modules/local-service.js", "modules/local-view.js", "android-boot.js"};
            for (String asset : assets) check(asset.equals(ContentPolicy.asset(ContentPolicy.ORIGIN + "/" + asset, "GET")), "Missing asset " + asset);
            String[] denied = {"http://appassets.androidplatform.net/day.html", "https://evil.example/day.html",
                ContentPolicy.START_URL + "?a=1", ContentPolicy.START_URL + "#x", ContentPolicy.ORIGIN + "/../day.html",
                ContentPolicy.ORIGIN + "/%64ay.html", ContentPolicy.ORIGIN + "/modules/../day.html",
                ContentPolicy.ORIGIN + "/modules/day-client.js", ContentPolicy.ORIGIN + "/local-sw.js", ContentPolicy.ORIGIN + "/android-platform.js",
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
            check(ContentPolicy.externalPortal(ContentPolicy.API_PORTAL_URL, true, true, "GET"), "API portal rejected");
            check(!ContentPolicy.externalPortal(ContentPolicy.API_PORTAL_URL + "#redirect", true, true, "GET"), "API portal fragment");
            check(!ContentPolicy.externalPortal(ContentPolicy.API_PORTAL_URL, true, false, "GET"), "API portal requires gesture");
            for (String directory : new String[]{ContentPolicy.OPERATOR_DIRECTORY_URL, ContentPolicy.SUPPLIER_DIRECTORY_URL}) {
                check(ContentPolicy.externalPortal(directory, true, true, "GET"), "Directory rejected");
                check(!ContentPolicy.externalPortal(directory, true, false, "GET"), "Directory requires gesture");
                check(!ContentPolicy.externalPortal(directory + "?data=extra", true, true, "GET"), "Directory URL must be exact");
            }
        });
        test("invoice setup permits only the new minimal confirmed record", () -> {
            String meter = "AT12345678901ABCDEFGHIJKLMNOPQRST";
            String setup = "{\"version\":1,\"meterId\":\"" + meter + "\",\"operatorId\":\"wienernetze\"}";
            check(setup.equals(InvoicePolicy.setup(setup)), "Invoice setup rejected");
            String marketSetup = setup.replace("wienernetze", "markt-at002110");
            check(marketSetup.equals(InvoicePolicy.setup(marketSetup)), "Known regional operator rejected");
            fails(() -> InvoicePolicy.setup(setup.replace("wienernetze", "markt-at999999")));
            for (String invalid : new String[]{null, "", setup + "\n", setup.replace("ABCDEFGHIJKLMNOPQRST", "abcdefghijklmnopqrst"), setup.replace("12345678901", "ABCDEFGHIJK"), setup.replace("wienernetze", "unknown"), setup.replace("\"version\":1", "\"version\":2"), setup.replace("}", ",\"path\":\"household-v1.enc\"}"), setup.replace("\"version\":1", "\"version\":1,\"version\":1")}) fails(() -> InvoicePolicy.setup(invalid));
        });
        test("invoice image boundaries reject cloud, private paths and oversized decodes", () -> {
            check(InvoicePolicy.localAuthority("com.android.providers.media.documents"), "Local media rejected");
            check(InvoicePolicy.localAuthority("com.android.externalstorage.documents"), "Local storage rejected");
            check(InvoicePolicy.localAuthority("com.android.providers.downloads.documents"), "Local downloads rejected");
            for (String invalid : new String[]{null, "at.energieagent.austria", "com.google.android.apps.docs.storage", "user@com.android.providers.media.documents", "com.android.providers.media.documents.evil"}) check(!InvoicePolicy.localAuthority(invalid), "Authority bypass");
            check(InvoicePolicy.requestId("0123456789abcdef0123456789abcdef"), "Request ID rejected");
            check(!InvoicePolicy.requestId("../household-v1.enc") && !InvoicePolicy.requestId(null), "Request path bypass");
            check(InvoicePolicy.sampleSize(8000, 5000) == 4, "Oversized target pixels");
            check(InvoicePolicy.sampleSize(2000, 2000) == 1, "Unnecessary resizing");
            fails(() -> InvoicePolicy.sampleSize(0, 1)); fails(() -> InvoicePolicy.sampleSize(8001, 5000)); fails(() -> InvoicePolicy.sampleSize(50000, 1));
            check(!InvoicePolicy.imageMime("image/svg+xml") && !InvoicePolicy.imageMime("application/pdf") && InvoicePolicy.imageMime("image/jpeg"), "Image format bypass");
        });
        test("camera photo handoff transfers a bounded buffer to the initiating request only once", () -> {
            InvoiceCapture capture = new InvoiceCapture();
            InvoiceCapture.Ticket owner = capture.begin();
            InvoiceCapture.Ticket other = new InvoiceCapture().begin();
            byte[] image = {1, 2, 3};
            check(capture.attach(other.token) == null, "Another request attached");
            check(!capture.offer(owner, image), "Image accepted before camera attached");
            check(capture.attach(owner.token) == owner && capture.attach(owner.token) == null, "Camera attached twice");
            check(!capture.offer(owner, new byte[InvoicePolicy.MAX_JPEG_BYTES + 1]), "Oversized buffer retained");
            check(capture.offer(owner, image), "Valid buffer was not accepted");
            check(capture.take(other) == null, "Another request received the photo");
            check(capture.take(owner) == image && capture.take(owner) == null, "Expected exactly one transfer");
        });
        test("camera cancellation clears staged bytes and an old camera cannot affect the next request", () -> {
            InvoiceCapture capture = new InvoiceCapture();
            InvoiceCapture.Ticket owner = capture.begin();
            byte[] image = {1, 2, 3};
            check(capture.attach(owner.token) == owner && capture.offer(owner, image), "Invalid fixture");
            fails(capture::begin);
            capture.cancel(owner);
            check(Arrays.equals(image, new byte[3]) && capture.take(owner) == null, "Cancelled photo survived");
            InvoiceCapture.Ticket next = capture.begin();
            check(capture.attach(owner.token) == null, "Old camera reattached");
            check(capture.attach(next.token) == next, "New camera could not attach");
            capture.cancel(owner);
            byte[] fresh = {4, 5, 6};
            check(capture.offer(next, fresh) && capture.take(next) == fresh, "Old cancellation revoked the new transfer");
        });
        test("invoice cleanup requires verified absence instead of trusting a delete attempt", () -> {
            class SimulatedFile extends java.io.File {
                boolean present = true, succeeds, disappears; int calls;
                SimulatedFile(boolean succeeds, boolean disappears) { super("synthetic-no-io"); this.succeeds = succeeds; this.disappears = disappears; }
                @Override public boolean exists() { return present; }
                @Override public boolean delete() { calls++; if (disappears) present = false; return succeeds; }
            }
            check(InvoicePolicy.deleted(null), "Absent cache reference rejected");
            SimulatedFile missing = new SimulatedFile(false, false); missing.present = false;
            check(InvoicePolicy.deleted(missing) && missing.calls == 0, "Absent file mutated");
            check(InvoicePolicy.deleted(new SimulatedFile(true, true)), "Verified removal rejected");
            check(!InvoicePolicy.deleted(new SimulatedFile(false, false)), "Failed deletion treated as success");
            check(!InvoicePolicy.deleted(new SimulatedFile(true, false)), "Still-existing file treated as removed");
            check(!InvoicePolicy.deleted(new SimulatedFile(false, true)), "Unsuccessful operation silently accepted");
        });
        test("encrypted backup boundary accepts only the pinned canonical envelope", () -> {
            String salt = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
            String data = "AAAAAAAAAAAAAAAAAAAAAA";
            String encrypted = "EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"" + salt + "\",\"iv\":\"AAAAAAAAAAAAAAAA\",\"data\":\"" + data + "\"}";
            check(BackupFilePolicy.envelope(encrypted).equals(encrypted), "Canonical envelope rejected");
            check(encrypted.equals(BackupFilePolicy.read(new java.io.ByteArrayInputStream(encrypted.getBytes(java.nio.charset.StandardCharsets.UTF_8)))), "File roundtrip changed bytes");
            for (String invalid : new String[]{null, "", "{\"meterId\":\"AT12345678901ABCDEFGHIJKLMNOPQRST\"}",
                encrypted + "\n", " " + encrypted, encrypted.replace("\"version\":1", "\"version\":2"),
                encrypted.replace("\"version\":1", "\"version\":1,\"version\":1"),
                encrypted.replace("EAA-BACKUP-1:", "EAA-BACKUP-2:"), encrypted.replace("HKDF-SHA256", "PBKDF2"),
                encrypted.replace("AES-256-GCM", "AES-256-CBC"), encrypted.replace("}", ",\"code\":\"secret\"}"),
                encrypted.replace(salt, salt.substring(1) + "B"), encrypted.replace("\"data\":\"" + data, "\"data\":\"" + data + "AAA"),
                encrypted.replace("\"data\":\"" + data, "\"data\":\"" + data.substring(1) + "B"),
                encrypted.replace("\"iv\":\"AAAAAAAAAAAAAAAA", "\"iv\":\"AAAAAAAAAAAAAAA="),
                encrypted.replace("\"data\":\"" + data, "\"data\":\"" + data + "=")}) fails(() -> BackupFilePolicy.envelope(invalid));
        });
        test("large canonical photo backup scans without regex captures and rejects malformed boundary fields", () -> {
            String salt = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
            String prefix = "EAA-BACKUP-1:{\"format\":\"EAA-BACKUP\",\"version\":1,\"kdf\":\"HKDF-SHA256\",\"cipher\":\"AES-256-GCM\",\"salt\":\"" + salt + "\",\"iv\":\"AAAAAAAAAAAAAAAA\",\"data\":\"";
            char[] chars = new char[1024 * 1024];Arrays.fill(chars, 'A');
            String large = prefix + new String(chars) + "\"}";
            check(BackupFilePolicy.envelope(large) == large, "Photo envelope was copied or rejected");
            check(large.equals(BackupFilePolicy.read(new java.io.ByteArrayInputStream(large.getBytes(java.nio.charset.StandardCharsets.US_ASCII)))), "Large file changed");
            for (String invalid : new String[]{large.substring(0, large.length() - 4) + "B\"}",
                prefix + new String(chars) + "=\"}", prefix + new String(chars) + "\",\"data\":\"AAAA\"}",
                prefix + new String(chars) + "\",\"path\":\"../private\"}",
                large.replace("\"version\":1", "\"version\":1,\"version\":1"),
                large.replace("\"salt\":\"", "\"salt\":\" "),large.replace("\"iv\":\"", "\"iv\":\"A"),
                large.replace("\"cipher\":\"AES-256-GCM\"", "\"cipher\":\"AES-256-GCM\",\"recoveryCode\":\"secret\""),
                large + "\n",large.replace("EAA-BACKUP-1:", "EAA-BACKUP-2:")}) fails(() -> BackupFilePolicy.envelope(invalid));
            String badMiddle = prefix + new String(chars,0,500000) + "/" + new String(chars,500001,chars.length - 500001) + "\"}";
            fails(() -> BackupFilePolicy.envelope(badMiddle));
            Thread.currentThread().interrupt();
            try {fails(() -> BackupFilePolicy.envelope(large));}finally{Thread.interrupted();}
        });
        test("backup reader bounds content and rejects malformed UTF8, stalled streams and interruption", () -> {
            fails(() -> BackupFilePolicy.read(null));
            fails(() -> BackupFilePolicy.read(new java.io.ByteArrayInputStream(new byte[]{(byte) 0xC3, (byte) 0x28})));
            fails(() -> BackupFilePolicy.read(new java.io.ByteArrayInputStream(new byte[BackupFilePolicy.MAX_BYTES + 1])));
            fails(() -> BackupFilePolicy.read(new java.io.InputStream() {
                @Override public int read() { return 0; }
                @Override public int read(byte[] value) { return 0; }
            }));
            Thread.currentThread().interrupt();
            try { fails(() -> BackupFilePolicy.read(new java.io.ByteArrayInputStream(new byte[]{1}))); }
            finally { Thread.interrupted(); }
            char[] oversized = new char[BackupFilePolicy.MAX_BYTES + 1]; Arrays.fill(oversized, 'A');
            fails(() -> BackupFilePolicy.envelope(new String(oversized)));
        });
        test("measurement picker accepts only bounded numeric CSV and marked gaps", () -> {
            String header = "Datum_Wien;Beginn_UTC;Ende_UTC;Verbrauch_kWh;Qualitaet\n";
            String interval = "2026-12-03;2026-12-02T23:00:00.000Z;2026-12-02T23:15:00.000Z;";
            String csv = header + interval + "0,125;gemessen\n" + interval + ";fehlt\n";
            check(csv.equals(MeasurementFilePolicy.csv(csv)), "Measurement export changed");
            fails(() -> MeasurementFilePolicy.csv(header));
            fails(() -> MeasurementFilePolicy.csv(header + interval + ";fehlt\n"));
            fails(() -> MeasurementFilePolicy.csv(csv + "Vertrag;Testvertrag\n"));
            fails(() -> MeasurementFilePolicy.csv(header + interval + "=2+3;gemessen\n"));
            StringBuilder oversized = new StringBuilder(header);
            for (int i = 0; i <= 3200; i++) oversized.append(interval).append("0;gemessen\n");
            fails(() -> MeasurementFilePolicy.csv(oversized.toString()));
        });
        test("meter document IDs cannot become storage paths", () -> {
            check(MeterDocumentsPolicy.id("0123456789abcdef0123456789abcdef"), "Document ID rejected");
            for (String invalid : new String[]{null, "", "../household-v2.enc", "0123456789ABCDEF0123456789ABCDEF", "a"}) {
                check(!MeterDocumentsPolicy.id(invalid), "Accepted untrusted document ID");
            }
        });
        test("meter document metadata requires an identified meter and bounded plain fields", () -> {
            String meter = "AT0010001010012345678901234567890";
            MeterDocumentsPolicy.metadata("wienernetze", meter, null, "Iskraemeco AM550");
            MeterDocumentsPolicy.metadata(null, null, "ISK12345-67", null);
            fails(() -> MeterDocumentsPolicy.metadata(null, null, null, null));
            fails(() -> MeterDocumentsPolicy.metadata(null, "AT0123", null, null));
            fails(() -> MeterDocumentsPolicy.metadata(null, null, "https://example.test/", null));
            // Model names are bounded literal text, never markup or a path.
            MeterDocumentsPolicy.metadata("1-netz", meter, "A001", "AM550 (v2): \"Privat\"");
            MeterDocumentsPolicy.metadata(null, meter, null, "<script>");
            for (String invalid : new String[]{"ABCD", "abc1", "A01", "A001/22", "A001 22", "A001\n", new String(new char[65]).replace('\0', '1')}) {
                fails(() -> MeterDocumentsPolicy.metadata(null, null, invalid, null));
            }
            for (String invalid : new String[]{"", "AM550\nExport", "AM550\u007f", new String(new char[101]).replace('\0', 'A')}) {
                fails(() -> MeterDocumentsPolicy.metadata(null, meter, null, invalid));
            }
            fails(() -> MeterDocumentsPolicy.metadata(new String(new char[65]).replace('\0', 'a'), meter, null, null));
            fails(() -> MeterDocumentsPolicy.metadata("../", meter, null, null));
            check(MeterDocumentsPolicy.MAX_DOCUMENTS == 20 && MeterDocumentsPolicy.MAX_JPEG_BYTES == 640 * 1024, "Unexpected storage limit");
        });
        System.out.println(passed + " host-JVM tests passed; no Android runtime or device test was run.");
    }
}
