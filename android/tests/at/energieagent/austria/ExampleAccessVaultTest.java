package at.energieagent.austria;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host-only RAM blobs/keys. No Android runtime, filesystem, network or real access. */
public final class ExampleAccessVaultTest {
    private static final String A = "AT0010001010012345678901234567890", B = "AT0010001010012345678901234567891";
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void test(String name, Action action) throws Exception { action.run(); passed++; System.out.println("PASS " + name); }
    private static void error(String code, Action action) throws Exception {
        try { action.run(); throw new AssertionError("Expected fixed vault failure"); }
        catch (ExampleAccessVault.VaultException failure) {
            check(code.equals(failure.code()), "Unexpected fixed failure code");
            check(failure.getCause() == null && !failure.getMessage().contains("PRIVATE"), "Underlying diagnostics escaped");
        }
    }
    private static SecretKey aes(int bits) throws Exception { KeyGenerator generator = KeyGenerator.getInstance("AES"); generator.init(bits); return generator.generateKey(); }
    private static final class Blobs implements ExampleAccessVault.BlobStore {
        byte[] value; int reads, writes, removes; boolean failBeforeWrite, failAfterWrite, failRemove, ghostRemove, changeReadback;
        Runnable afterWrite;
        @Override public byte[] read() {
            reads++; if (value == null) return null;
            byte[] result = value.clone(); if (changeReadback) result[result.length - 1] ^= 1; return result;
        }
        @Override public void write(byte[] ciphertext) throws Exception {
            writes++; if (failBeforeWrite) throw new Exception("PRIVATE-write-before");
            value = ciphertext.clone(); if (afterWrite != null) afterWrite.run();
            if (failAfterWrite) throw new Exception("PRIVATE-write-after");
        }
        @Override public void remove() throws Exception {
            removes++; if (failRemove) throw new Exception("PRIVATE-delete"); if (!ghostRemove) value = null;
        }
    }
    private static final class Keys implements ExampleAccessVault.KeyProvider {
        final Map<String, SecretKey> values = new LinkedHashMap<>();
        final List<String> removed = new ArrayList<>();
        int creates, lookups, bits = 256; boolean failRemove, ghostRemove; String extraId; Runnable afterCreate;
        private void valid(String id) { check(id != null && id.matches("[0-9a-f]{32}"), "Foreign alias reached key provider"); }
        @Override public SecretKey existing(String id) { valid(id); lookups++; return values.get(id); }
        @Override public SecretKey create(String id) throws Exception {
            valid(id); check(!values.containsKey(id), "Key ID overwritten"); creates++;
            SecretKey result = aes(bits); values.put(id,result); if (afterCreate != null) afterCreate.run(); return result;
        }
        @Override public void remove(String id) throws Exception {
            valid(id); if (failRemove) throw new Exception("PRIVATE-key-delete"); removed.add(id); if (!ghostRemove) values.remove(id);
        }
        @Override public Iterable<String> ownIds() { List<String> result = new ArrayList<>(values.keySet()); if (extraId != null) result.add(extraId); return result; }
    }
    private static final class Fixture {
        final Blobs blobs = new Blobs(); final Keys keys = new Keys(); final ExampleAccessVault vault = new ExampleAccessVault(blobs,keys);
        ExampleAccessVault reopen() { return new ExampleAccessVault(blobs,keys); }
    }
    private static String keyId(byte[] blob) { return new String(blob,8,32,StandardCharsets.US_ASCII); }
    private static byte[] iv(byte[] blob) { return Arrays.copyOfRange(blob,40,52); }
    private static byte[] plaintext(Fixture fixture) throws Exception {
        byte[] blob = fixture.blobs.value; Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,fixture.keys.values.get(keyId(blob)),new javax.crypto.spec.GCMParameterSpec(128,iv(blob)));
        cipher.updateAAD(Arrays.copyOfRange(blob,0,40)); return cipher.doFinal(blob,52,blob.length-52);
    }
    private static void forge(Fixture fixture, byte[] plain) throws Exception {
        byte[] header = Arrays.copyOfRange(fixture.blobs.value,0,40);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,fixture.keys.values.get(keyId(header)));
        cipher.updateAAD(header); byte[] encrypted = cipher.doFinal(plain);
        fixture.blobs.value = ByteBuffer.allocate(52+encrypted.length).put(header).put(cipher.getIV()).put(encrypted).array();
    }
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(5,TimeUnit.SECONDS), "Fixture timed out"); }
    public static void main(String[] args) throws Exception {
        test("empty status and require create no file or key; input and closure fail closed",() -> {
            Fixture f = new Fixture(); check("absent".equals(f.vault.state(A)),"Not empty"); f.vault.requireExample(A);
            check(f.blobs.writes == 0 && f.keys.creates == 0 && f.blobs.value == null,"Read created access");
            for (String invalid : new String[]{null,"",A+"\n","at"+A.substring(2),"../private"}) error("invalid-request",() -> f.vault.state(invalid));
            error("invalid-request",() -> f.vault.rotateExample(A)); f.vault.close();
            error("request-cancelled",() -> f.vault.state(A)); error("request-cancelled",() -> f.vault.saveExample(A));
            error("request-cancelled",f.vault::clear);
        });
        test("saved content is canonical generated example-only and matching save is idempotent",() -> {
            Fixture f = new Fixture(); f.vault.saveExample(A); check("ready".equals(f.reopen().state(A)),"Reopen failed");
            byte[] ciphertext = f.blobs.value.clone(), plain = plaintext(f);
            try {
                String text = new String(plain,StandardCharsets.UTF_8);
                check(text.startsWith("EAA-EXAMPLE-ACCESS-V1\nmode=EXAMPLE\nmeter="+A+"\n"),"Not canonical example");
                check(text.contains("clientId=EAA-TEST-CLIENT-") && text.contains("clientSecret=EAA-TEST-SECRET-") && text.contains("apiKey=EAA-TEST-KEY-"),"Not generated fake values");
                check(!new String(ciphertext,StandardCharsets.ISO_8859_1).contains("EAA-TEST-"),"Plaintext in ciphertext");
            } finally { Arrays.fill(plain,(byte)0); }
            f.vault.saveExample(A); check(f.blobs.writes == 1 && f.keys.creates == 1 && Arrays.equals(ciphertext,f.blobs.value),"Idempotent save rewrote access");
            check("different-meter".equals(f.vault.state(B)),"Mismatched state");
            error("different-meter",() -> f.vault.requireExample(B)); error("different-meter",() -> f.vault.saveExample(B)); error("different-meter",() -> f.vault.rotateExample(B));
            check(Arrays.equals(ciphertext,f.blobs.value),"Mismatch overwrote access");
        });
        test("rotation uses fresh AES256 key and IV, verifies readback, then removes only old keys",() -> {
            Fixture f = new Fixture(); f.vault.saveExample(A); byte[] old = f.blobs.value.clone(); String previous = keyId(old);
            f.vault.rotateExample(A); check(!previous.equals(keyId(f.blobs.value)) && !Arrays.equals(iv(old),iv(f.blobs.value)),"Rotation reused key or nonce");
            check(f.keys.values.size() == 1 && f.keys.removed.contains(previous),"Old key not cleaned"); check("ready".equals(f.vault.state(A)),"Rotated data unreadable");
        });
        test("ciphertext, IV and authenticated header/key ID tampering cannot be overwritten",() -> {
            for (int position : new int[]{0,4,8,40,52}) {
                Fixture f = new Fixture(); f.vault.saveExample(A); f.blobs.value[position] ^= 1; byte[] broken = f.blobs.value.clone(); int creates = f.keys.creates;
                error("unavailable",() -> f.vault.state(A)); error("unavailable",() -> f.vault.saveExample(A)); error("unavailable",() -> f.vault.rotateExample(A));
                check(f.keys.creates == creates && Arrays.equals(broken,f.blobs.value),"Corruption overwritten");
            }
            Fixture f = new Fixture(); f.vault.saveExample(A); String original = keyId(f.blobs.value), other = "11111111111111111111111111111111";
            f.keys.values.put(other,f.keys.values.get(original));System.arraycopy(other.getBytes(StandardCharsets.US_ASCII),0,f.blobs.value,8,32);
            error("unavailable",() -> f.vault.state(A));
        });
        test("missing and weak keys fail closed without silent replacement",() -> {
            Fixture f = new Fixture(); f.vault.saveExample(A); f.keys.values.clear(); int created = f.keys.creates;
            error("unavailable",() -> f.vault.state(A)); error("unavailable",() -> f.vault.saveExample(A));check(f.keys.creates == created,"Lost key replaced");
            f.vault.clear();check("absent".equals(f.vault.state(A)),"Explicit deletion failed");f.vault.saveExample(A);
            Fixture weak = new Fixture();weak.keys.bits = 128;error("unavailable",() -> weak.vault.saveExample(A));check(weak.blobs.value == null,"Weak key committed");
        });
        test("strict UTF8, canonical fields and bounded plaintext/ciphertext reject authenticated malformed records",() -> {
            for (byte[] bytes : new byte[][]{new byte[]{(byte)0xc3,0x28},new byte[ExampleAccessVault.MAX_PLAIN_BYTES+1],"mode=REAL\n".getBytes(StandardCharsets.UTF_8)}) {
                Fixture f = new Fixture(); f.vault.saveExample(A); forge(f,bytes); error("unavailable",() -> f.vault.state(A));
                int writes = f.blobs.writes;error("unavailable",() -> f.vault.saveExample(A));check(f.blobs.writes == writes,"Malformed data overwritten");
            }
            Fixture large = new Fixture();large.blobs.value = new byte[ExampleAccessVault.MAX_BLOB_BYTES+1];error("unavailable",() -> large.vault.state(A));check(large.keys.lookups == 0,"Oversized blob reached keys");
            Fixture shortBlob = new Fixture();shortBlob.blobs.value = new byte[12];error("unavailable",() -> shortBlob.vault.state(A));
        });
        test("ambiguous write failures retain old and new keys until verified explicit recovery",() -> {
            for (boolean after : new boolean[]{false,true}) {
                Fixture f = new Fixture();f.vault.saveExample(A);String old = keyId(f.blobs.value);
                f.blobs.failBeforeWrite = !after;f.blobs.failAfterWrite = after;error("unavailable",() -> f.vault.rotateExample(A));
                check(f.keys.values.size() == 2 && f.keys.values.containsKey(old) && f.keys.removed.isEmpty(),"Ambiguous commit removed a key");
                check("ready".equals(f.reopen().state(A)),"Original or newly committed record lost");
                f.blobs.failBeforeWrite = f.blobs.failAfterWrite = false;f.vault.saveExample(A);check(f.keys.values.size() == 1,"Orphan recovery failed");
            }
        });
        test("wrong write readback cannot claim success or delete the previous key",() -> {
            Fixture f = new Fixture();f.vault.saveExample(A);String old = keyId(f.blobs.value);
            f.blobs.afterWrite = () -> f.blobs.changeReadback = true;error("unavailable",() -> f.vault.rotateExample(A));
            check(f.keys.values.containsKey(old) && f.keys.values.size() == 2 && f.keys.removed.isEmpty(),"Unverified readback cleaned keys");
            f.blobs.changeReadback = false;f.blobs.afterWrite = null;f.vault.clear();check(f.keys.values.isEmpty(),"Explicit recovery failed");
        });
        test("ciphertext deletion failure or false success keeps every key and permits retry",() -> {
            for (boolean ghost : new boolean[]{false,true}) {
                Fixture f = new Fixture();f.vault.saveExample(A);f.blobs.failRemove = !ghost;f.blobs.ghostRemove = ghost;
                error("unavailable",f.vault::clear);check(f.keys.values.size() == 1 && f.keys.removed.isEmpty(),"Failed file deletion removed keys");
                f.blobs.failRemove = f.blobs.ghostRemove = false;f.vault.clear();check(f.blobs.value == null && f.keys.values.isEmpty(),"Deletion retry failed");
            }
        });
        test("key deletion failure or false success stays visible after file removal and is retryable",() -> {
            for (boolean ghost : new boolean[]{false,true}) {
                Fixture f = new Fixture();f.vault.saveExample(A);f.keys.failRemove = !ghost;f.keys.ghostRemove = ghost;
                error("unavailable",f.vault::clear);check(f.blobs.value == null && f.keys.values.size() == 1,"Wrong deletion outcome");
                f.keys.failRemove = f.keys.ghostRemove = false;f.vault.clear();check(f.keys.values.isEmpty(),"Key deletion retry failed");
            }
        });
        test("postcommit orphan cleanup failure is not reported as successful rotation",() -> {
            Fixture f = new Fixture();f.vault.saveExample(A);String old = keyId(f.blobs.value);f.keys.failRemove = true;
            error("unavailable",() -> f.vault.rotateExample(A));check(!old.equals(keyId(f.blobs.value)) && f.keys.values.size() == 2,"New commit or old key lost");
            check("ready".equals(f.vault.state(A)),"Committed rotation not readable");f.keys.failRemove = false;f.vault.saveExample(A);check(f.keys.values.size() == 1,"Retry did not clean own orphan");
        });
        test("malicious and excessive key listings cannot remove an unrelated alias",() -> {
            Fixture f = new Fixture();f.vault.saveExample(A);f.keys.extraId = "energie-household-v2";error("unavailable",f.vault::clear);
            check(f.keys.removed.isEmpty(),"Foreign listing caused partial cleanup");f.keys.extraId = null;f.vault.clear();
            Fixture bounded = new Fixture();for (int i = 0; i <= ExampleAccessVault.MAX_OWN_KEYS; i++) bounded.keys.values.put(String.format(java.util.Locale.ROOT,"%032x",i),aes(256));
            error("unavailable",() -> bounded.vault.saveExample(A));check(bounded.blobs.value == null && bounded.keys.creates == 0,"Excessive listing created access");
        });
        test("close before commit blocks writes and close after ambiguous dispatch never deletes recovery keys",() -> {
            Fixture before = new Fixture();before.keys.afterCreate = before.vault::close;error("request-cancelled",() -> before.vault.saveExample(A));
            check(before.blobs.value == null && before.keys.values.size() == 1,"Precommit close wrote data or lost orphan key");before.reopen().clear();
            Fixture after = new Fixture();after.vault.saveExample(A);after.blobs.afterWrite = after.vault::close;error("request-cancelled",() -> after.vault.rotateExample(A));
            check(after.keys.values.size() == 2 && after.keys.removed.isEmpty(),"Close destroyed ambiguous recovery key");check("ready".equals(after.reopen().state(A)),"Committed dispatch cannot reopen");
        });
        test("a mutation queued behind physical IO cannot start after close",() -> {
            Fixture f = new Fixture();CountDownLatch entered = new CountDownLatch(1), release = new CountDownLatch(1);
            AtomicReference<Throwable> first = new AtomicReference<>(), second = new AtomicReference<>();
            f.blobs.afterWrite = () -> {entered.countDown();try {await(release);} catch (Exception error) {throw new RuntimeException(error);}};
            Thread writer = new Thread(() -> {try {f.vault.saveExample(A);} catch (Throwable error) {first.set(error);}});
            Thread waiting = new Thread(() -> {try {f.vault.saveExample(B);} catch (Throwable error) {second.set(error);}});
            writer.start();await(entered);waiting.start();f.vault.close();release.countDown();writer.join(5000);waiting.join(5000);
            check(!writer.isAlive() && !waiting.isAlive(),"Vault blocked close");
            check(first.get() instanceof ExampleAccessVault.VaultException && second.get() instanceof ExampleAccessVault.VaultException,"Closed work succeeded");
            check(f.blobs.writes == 1 && f.keys.creates == 1 && "ready".equals(f.reopen().state(A)),"Waiting mutation committed");
        });
        System.out.println("PASS " + passed + " example-access vault tests; RAM-only fixtures.");
    }
}
