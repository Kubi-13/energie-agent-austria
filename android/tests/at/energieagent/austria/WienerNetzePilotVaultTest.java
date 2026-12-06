package at.energieagent.austria;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Host-only synthetic credentials, ciphertext, clocks and keys. No files/devices/network. */
public final class WienerNetzePilotVaultTest {
    private static final String A="AT0010001010012345678901234567890", B="AT0010001010012345678901234567891";
    private static final String P="00000000000000000000000000000001", Q="00000000000000000000000000000002";
    private static final long START=1_800_000_000_000L;
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void check(boolean value,String label) { if (!value) throw new AssertionError(label); }
    private static void test(String label,Action action) throws Exception { action.run(); passed++; System.out.println("PASS "+label); }
    private static void reject(String code,Action action) throws Exception {
        try { action.run(); throw new AssertionError("Expected access refusal"); }
        catch (WienerNetzePilotVault.Failure failure) {
            if (code!=null) check(code.equals(failure.code()),"Unexpected refusal code");
            check(failure.getCause()==null&&!failure.toString().contains("EAA-TEST-"),"Sensitive error escaped");
        }
    }
    private static byte[] text(String value) { return value.getBytes(StandardCharsets.US_ASCII); }
    private static boolean wiped(byte[] value) { for (byte b:value) if (b!=0) return false; return true; }
    private static final class Clock implements WienerNetzePilotVault.Clock { long now=START; @Override public long nowMillis() { return now; } }
    private static final class Blobs implements WienerNetzePilotVault.BlobStore {
        byte[] value; boolean before,after,removeFails; int writes;
        @Override public byte[] read() { return value==null?null:value.clone(); }
        @Override public void write(byte[] ciphertext) throws Exception {
            writes++; if (before) throw new Exception("EAA-TEST-PRIVATE-IO"); value=ciphertext.clone(); if (after) throw new Exception("EAA-TEST-PRIVATE-IO");
        }
        @Override public void remove() throws Exception { if (removeFails) throw new Exception("EAA-TEST-PRIVATE-DELETE"); value=null; }
    }
    private static final class Keys implements WienerNetzePilotVault.KeyProvider {
        final Map<String,SecretKey> values=new LinkedHashMap<>(); boolean removeFails; int creates;
        @Override public SecretKey existing(String id) { check(id.matches("[0-9a-f]{32}"),"Foreign key lookup"); return values.get(id); }
        @Override public SecretKey create(String id) throws Exception {
            check(!values.containsKey(id),"Key overwrite"); KeyGenerator generator=KeyGenerator.getInstance("AES"); generator.init(256);
            SecretKey result=generator.generateKey(); values.put(id,result); creates++; return result;
        }
        @Override public void remove(String id) throws Exception { if (removeFails) throw new Exception("EAA-TEST-PRIVATE-KEY"); values.remove(id); }
        @Override public Iterable<String> ownIds() { return new ArrayList<>(values.keySet()); }
    }
    private static final class Fixture {
        final Clock clock=new Clock(); final Blobs blobs=new Blobs(); final Keys keys=new Keys();
        final WienerNetzePilotVault vault=new WienerNetzePilotVault(P,blobs,keys,clock);
        WienerNetzePilotVault reopen(String profile) { return new WienerNetzePilotVault(profile,blobs,keys,clock); }
        WienerNetzePilotVault.Credentials credentials() { return new WienerNetzePilotVault.Credentials(text("EAA-TEST-ACCESS-OPAQUE"),text("EAA-TEST-REFRESH-OPAQUE"),text("EAA-TEST-GATEWAY-KEY"),clock.now+3_600_000L,clock.now+86_400_000L); }
        WienerNetzePilotVault.Lease install() throws Exception { try (WienerNetzePilotVault.Credentials value=credentials()) { return vault.install(A,value); } }
    }
    private static String keyId(byte[] value) { return new String(value,8,32,StandardCharsets.US_ASCII); }
    private static byte[] decrypt(Fixture f) throws Exception {
        byte[] blob=f.blobs.value; Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,f.keys.existing(keyId(blob)),new GCMParameterSpec(128,Arrays.copyOfRange(blob,72,84))); cipher.updateAAD(Arrays.copyOf(blob,72)); return cipher.doFinal(blob,84,blob.length-84);
    }
    private static void forge(Fixture f,byte[] plain) throws Exception {
        byte[] header=Arrays.copyOf(f.blobs.value,72); Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,f.keys.existing(keyId(header))); cipher.updateAAD(header);
        byte[] encrypted=cipher.doFinal(plain); f.blobs.value=ByteBuffer.allocate(84+encrypted.length).put(header).put(cipher.getIV()).put(encrypted).array();
    }
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(10,TimeUnit.SECONDS),"Synthetic race timed out"); }
    public static void main(String[] args) throws Exception {
        test("pilot vault absent read creates no file or key",()->{
            Fixture f=new Fixture(); reject("absent",()->f.vault.lease(A)); check(f.blobs.writes==0&&f.keys.creates==0,"Read created persistent access");
            for (String invalid:new String[]{null,"",A+"\n","at"+A.substring(2),"../../household"}) reject("invalid-request",()->f.vault.lease(invalid));
        });
        test("AES256 GCM save read reopen and callback wipe with no secret export",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install();
            check(!new String(f.blobs.value,StandardCharsets.ISO_8859_1).contains("EAA-TEST-"),"Plain secret in blob");
            AtomicReference<byte[]> used=new AtomicReference<>();
            int count=f.vault.use(lease,c->{ used.set(c.accessToken()); check(c.toString().equals("Credentials[redacted]"),"Secret debug string"); return c.apiKey().length; });
            check(count==20&&wiped(used.get()),"Callback secret copy was not wiped");
            WienerNetzePilotVault reopened=f.reopen(P); reopened.assertCurrent(reopened.lease(A));
            check(f.blobs.value.length<=WienerNetzePilotVault.MAX_BLOB_BYTES&&f.keys.values.size()==1,"Unbounded record");
        });
        test("profile meter and vault-owner confusion rejected without mutation",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install(); byte[] before=f.blobs.value.clone();
            reject("scope-mismatch",()->f.vault.lease(B)); reject("scope-mismatch",()->f.reopen(Q).lease(A));
            reject("scope-mismatch",()->f.reopen(Q).revoke());
            WienerNetzePilotVault second=f.reopen(P); reject("stale-access",()->second.assertCurrent(lease));
            try (WienerNetzePilotVault.Credentials c=f.credentials()) { reject("already-configured",()->f.vault.install(B,c)); }
            check(Arrays.equals(before,f.blobs.value),"Scope confusion changed access");
        });
        test("credential input bounds header injection expiry and backwards clock fail closed",()->{
            Fixture f=new Fixture();
            for (byte[] token:new byte[][]{new byte[0],text("EAA-TEST-HEADER\r\nHost:127.0.0.1"),new byte[4097],new byte[]{(byte)255}}) {
                try (WienerNetzePilotVault.Credentials c=new WienerNetzePilotVault.Credentials(token,null,text("EAA-TEST-KEY"),START+1000,START+2000)) { reject("invalid-or-expired-access",()->f.vault.install(A,c)); }
            }
            for (long[] dates:new long[][]{{START,START+1000},{START+2000,START+1000},{START+86_400_001L,START+86_400_001L},{START+1000,START+30*86_400_000L+1}}) {
                try (WienerNetzePilotVault.Credentials c=new WienerNetzePilotVault.Credentials(text("EAA-TEST-ACCESS"),null,text("EAA-TEST-KEY"),dates[0],dates[1])) { reject("invalid-or-expired-access",()->f.vault.install(A,c)); }
            }
            check(f.blobs.writes==0&&f.keys.creates==0,"Invalid inputs reached key/write");
            WienerNetzePilotVault.Lease lease=f.install(); f.clock.now--; reject("clock-invalid",()->f.vault.assertCurrent(lease)); f.clock.now=START+3_600_000L; reject("invalid-or-expired-access",()->f.vault.assertCurrent(lease));
        });
        test("every ciphertext byte mutation truncation and oversize is refused",()->{
            Fixture f=new Fixture(); f.install(); byte[] saved=f.blobs.value.clone(); int writes=f.blobs.writes;
            for (int i=0;i<saved.length;i++) { f.blobs.value=saved.clone(); f.blobs.value[i]^=1; reject(null,()->f.reopen(P).lease(A)); }
            for (int size:new int[]{0,7,71,99,WienerNetzePilotVault.MAX_BLOB_BYTES+1}) { f.blobs.value=Arrays.copyOf(saved,size); reject(null,()->f.reopen(P).lease(A)); }
            check(f.blobs.writes==writes,"Corrupt record was repaired silently");
        });
        test("authenticated invalid record version oversized token and trailing bytes are refused",()->{
            Fixture f=new Fixture(); f.install(); byte[] saved=f.blobs.value.clone(), plain=decrypt(f);
            try {
                byte[] version=plain.clone(); version[3]=2; forge(f,version); reject(null,()->f.reopen(P).lease(A));
                f.blobs.value=saved.clone(); byte[] length=plain.clone(); ByteBuffer.wrap(length).putInt(63,Integer.MAX_VALUE); forge(f,length); reject(null,()->f.reopen(P).lease(A));
                f.blobs.value=saved.clone(); forge(f,Arrays.copyOf(plain,plain.length+1)); reject(null,()->f.reopen(P).lease(A));
            } finally { Arrays.fill(plain,(byte)0); }
        });
        test("rotation invalidates leases and destroys old decryption keys against rollback",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease old=f.install(); byte[] saved=f.blobs.value.clone(); String oldId=keyId(saved);
            WienerNetzePilotVault.Lease fresh;
            try (WienerNetzePilotVault.Credentials c=f.credentials()) { fresh=f.vault.replace(old,c); }
            reject("stale-access",()->f.vault.assertCurrent(old)); f.vault.assertCurrent(fresh); check(!f.keys.values.containsKey(oldId)&&f.keys.values.size()==1,"Old generation key retained after verified save");
            f.blobs.value=saved; reject("unavailable",()->f.reopen(P).lease(A));
        });
        test("token renewal cannot silently extend the confirmed authorization period",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease old=f.install(); byte[] saved=f.blobs.value.clone(); f.clock.now+=1000;
            try (WienerNetzePilotVault.Credentials c=f.credentials()) { reject("grant-extension-refused",()->f.vault.replace(old,c)); }
            check(Arrays.equals(saved,f.blobs.value)&&f.keys.values.size()==1,"Grant extension changed storage");
            try (WienerNetzePilotVault.Credentials c=new WienerNetzePilotVault.Credentials(text("EAA-TEST-NEW-TOKEN"),null,text("EAA-TEST-KEY"),f.clock.now+1000,old.authorizationExpiresAt)) { f.vault.replace(old,c); }
        });
        test("ambiguous write failures preserve recoverable state and report failure",()->{
            for (boolean after:new boolean[]{false,true}) {
                Fixture f=new Fixture(); WienerNetzePilotVault.Lease old=f.install(); f.blobs.before=!after; f.blobs.after=after;
                try (WienerNetzePilotVault.Credentials c=f.credentials()) { reject("unavailable",()->f.vault.replace(old,c)); }
                check(f.keys.values.size()==2,"Ambiguous save destroyed keys"); f.blobs.before=f.blobs.after=false;
                WienerNetzePilotVault.Lease current=f.vault.lease(A);
                try (WienerNetzePilotVault.Credentials c=f.credentials()) { f.vault.replace(current,c); }
                check(f.keys.values.size()==1,"Orphan keys not reclaimed after valid readback");
            }
        });
        test("revoke invalidates pending response and wipes callback buffers",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install(); CountDownLatch started=new CountDownLatch(1),release=new CountDownLatch(1);
            AtomicReference<Throwable> outcome=new AtomicReference<>(); AtomicReference<byte[]> used=new AtomicReference<>();
            Thread worker=new Thread(()->{try { f.vault.use(lease,c->{used.set(c.accessToken()); started.countDown(); await(release); return "simulated-api-reply";}); outcome.set(new AssertionError("Revoked response accepted")); } catch (Throwable t) {outcome.set(t);} });
            worker.start(); await(started); f.vault.revoke(); release.countDown(); worker.join(10_000);
            check(!worker.isAlive()&&outcome.get() instanceof WienerNetzePilotVault.Failure,"Race did not refuse response"); check(wiped(used.get())&&f.blobs.value==null&&f.keys.values.isEmpty(),"Revoke retained credentials"); reject("stale-access",()->f.vault.assertCurrent(lease));
        });
        test("revoke reports either key or blob deletion failure and explicit retry recovers",()->{
            for (boolean keyFailure:new boolean[]{false,true}) {
                Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install(); f.keys.removeFails=keyFailure; f.blobs.removeFails=!keyFailure;
                reject("deletion-incomplete",f.vault::revoke); reject("stale-access",()->f.vault.assertCurrent(lease));
                f.keys.removeFails=f.blobs.removeFails=false; f.vault.revoke(); check(f.blobs.value==null&&f.keys.values.isEmpty(),"Deletion retry failed");
            }
        });
        test("late callback exception has no provider message or cause and close cancels",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install(); AtomicReference<byte[]> used=new AtomicReference<>();
            reject("unavailable",()->f.vault.use(lease,c->{used.set(c.apiKey());throw new Exception("EAA-TEST-PRIVATE-SECRET");})); check(wiped(used.get()),"Exceptional callback buffer retained");
            f.vault.close(); reject("cancelled",()->f.vault.assertCurrent(lease)); check(f.blobs.value!=null,"Closing silently deleted durable access");
        });
        test("1000 rotations use fresh nonces bounded one-key state and stable scope",()->{
            Fixture f=new Fixture(); WienerNetzePilotVault.Lease lease=f.install(); Set<String> nonces=new HashSet<>();
            for (int i=0;i<1000;i++) {
                check(nonces.add(Base64.getEncoder().encodeToString(Arrays.copyOfRange(f.blobs.value,72,84))),"Nonce reused");
                try (WienerNetzePilotVault.Credentials c=f.credentials()) { lease=f.vault.replace(lease,c); }
                check(f.keys.values.size()==1&&f.blobs.value.length<=WienerNetzePilotVault.MAX_BLOB_BYTES,"Stress grew key/blob state");
            }
            f.vault.assertCurrent(lease); f.vault.revoke(); check(f.keys.values.isEmpty(),"Stress final cleanup failed");
        });
        test("eight concurrent writers cannot overwrite with an outdated access lease",()->{
            Fixture f=new Fixture(); f.install(); AtomicReference<Throwable> failure=new AtomicReference<>(); AtomicInteger writes=new AtomicInteger(),stale=new AtomicInteger(); List<Thread> workers=new ArrayList<>();
            for (int t=0;t<8;t++) {
                Thread worker=new Thread(()->{try {for (int i=0;i<100;i++) { WienerNetzePilotVault.Lease lease=f.vault.lease(A); try (WienerNetzePilotVault.Credentials c=f.credentials()) {try { f.vault.replace(lease,c); writes.incrementAndGet(); } catch (WienerNetzePilotVault.Failure e) {if (!"stale-access".equals(e.code())) throw e; stale.incrementAndGet();}} }} catch (Throwable e) {failure.compareAndSet(null,e);} });
                workers.add(worker);worker.start();
            }
            for (Thread worker:workers) {worker.join(20_000);check(!worker.isAlive(),"Concurrent stress worker stuck");}
            if (failure.get()!=null) throw new AssertionError("Concurrent stress failed",failure.get());
            check(writes.get()+stale.get()==800&&writes.get()>0&&f.keys.values.size()==1,"Concurrent accounting/cleanup failed"); f.vault.assertCurrent(f.vault.lease(A));
        });
        System.out.println("Pilot vault checks: "+passed+" passed; 1000 rotations and 800 concurrent attempts; no network or private profile access.");
    }
}
