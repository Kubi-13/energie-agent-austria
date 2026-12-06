package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Native-only preparation. No WebView API, network, backup/export or credential logging.
 * It stores opaque granted tokens, not a provider login/password or a shared app secret.
 * Official authorization/refresh profiles must still be confirmed before real use.
 */
final class WienerNetzePilotVault implements AutoCloseable {
    static final int MAX_BLOB_BYTES = 16_384, MAX_KEYS = 64;
    private static final long DAY = 86_400_000L, MAX_GRANT = 30 * DAY;
    private static final byte[] MAGIC = {'E','A','A','P','W','N',1,0};
    private static final int HEADER = 72, IV = 12, TAG = 16;
    private static final Object TRANSACTIONS = new Object();
    interface Clock { long nowMillis(); }
    interface BlobStore { byte[] read() throws Exception; void write(byte[] ciphertext) throws Exception; void remove() throws Exception; }
    interface KeyProvider {
        SecretKey existing(String id) throws Exception;
        SecretKey create(String id) throws Exception;
        void remove(String id) throws Exception;
        Iterable<String> ownIds() throws Exception;
    }
    interface CredentialUse<T> { T run(Credentials credentials) throws Exception; }
    static final class Failure extends Exception {
        private final String code;
        Failure(String code) { super("Der Pilotzugang ist nicht verfügbar."); this.code = code; }
        String code() { return code; }
    }
    static final class Credentials implements AutoCloseable {
        private final byte[] accessToken, refreshToken, apiKey;
        final long accessExpiresAt, authorizationExpiresAt;
        private boolean closed;
        Credentials(byte[] accessToken, byte[] refreshToken, byte[] apiKey, long accessExpiresAt, long authorizationExpiresAt) {
            this.accessToken = copy(accessToken); this.refreshToken = copy(refreshToken); this.apiKey = copy(apiKey);
            this.accessExpiresAt = accessExpiresAt; this.authorizationExpiresAt = authorizationExpiresAt;
        }
        private static byte[] copy(byte[] bytes) { return bytes == null ? new byte[0] : bytes.clone(); }
        byte[] accessToken() { if (closed) throw new IllegalStateException("credentials-closed"); return accessToken; }
        byte[] refreshToken() { if (closed) throw new IllegalStateException("credentials-closed"); return refreshToken; }
        byte[] apiKey() { if (closed) throw new IllegalStateException("credentials-closed"); return apiKey; }
        @Override public void close() { closed = true; wipe(accessToken); wipe(refreshToken); wipe(apiKey); }
        @Override public String toString() { return "Credentials[redacted]"; }
    }
    static final class Lease {
        private final WienerNetzePilotVault owner;
        private final String meter, keyId;
        private final Object epoch;
        final long accessExpiresAt, authorizationExpiresAt;
        private Lease(WienerNetzePilotVault owner, Record record, Object epoch) {
            this.owner = owner; this.meter = record.meter; this.keyId = record.keyId; this.epoch = epoch;
            this.accessExpiresAt = record.credentials.accessExpiresAt; this.authorizationExpiresAt = record.credentials.authorizationExpiresAt;
        }
        @Override public String toString() { return "AccessLease[redacted]"; }
    }
    private static final class Record implements AutoCloseable {
        final String keyId, meter; final long issuedAt; final Credentials credentials;
        Record(String keyId, String meter, long issuedAt, Credentials credentials) { this.keyId=keyId; this.meter=meter; this.issuedAt=issuedAt; this.credentials=credentials; }
        @Override public void close() { credentials.close(); }
    }
    private final String profile;
    private final BlobStore blobs;
    private final KeyProvider keys;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();
    private volatile boolean active = true;
    private volatile Object epoch=new Object();
    private long observedTime = Long.MIN_VALUE;

    WienerNetzePilotVault(String profile, BlobStore blobs, KeyProvider keys, Clock clock) {
        if (!id(profile) || blobs == null || keys == null || clock == null) throw new IllegalArgumentException("pilot-storage-missing");
        this.profile=profile; this.blobs=blobs; this.keys=keys; this.clock=clock;
    }
    private static void wipe(byte[] bytes) { if (bytes != null) Arrays.fill(bytes,(byte)0); }
    private static boolean id(String value) { return value != null && value.matches("[0-9a-f]{32}"); }
    private static boolean meter(String value) { return value != null && value.matches("AT[0-9A-Z]{31}"); }
    private void check() throws Failure { if (!active) throw new Failure("cancelled"); }
    private long now() throws Failure {
        check(); long value = clock.nowMillis();
        if (value <= 0 || value < observedTime) throw new Failure("clock-invalid");
        observedTime = value; return value;
    }
    private static void key(SecretKey secret) throws Exception {
        if (secret == null || !"AES".equals(secret.getAlgorithm())) throw new Exception();
        byte[] encoded = secret.getEncoded();
        try { if (encoded != null && encoded.length != 32) throw new Exception(); } finally { wipe(encoded); }
    }
    private static boolean token(byte[] value, int max, boolean required) {
        if (value == null || value.length > max || (required && value.length == 0)) return false;
        for (byte b : value) if ((b & 255) < 33 || (b & 255) > 126) return false;
        return true;
    }
    private static void credentials(Credentials value, long issuedAt, long current) throws Failure {
        if (value == null || value.closed || !token(value.accessToken,4096,true) || !token(value.refreshToken,4096,false) || !token(value.apiKey,1024,true)
            || issuedAt <= 0 || issuedAt > current || value.accessExpiresAt <= current || value.authorizationExpiresAt <= current
            || value.accessExpiresAt > value.authorizationExpiresAt || value.accessExpiresAt-issuedAt > DAY
            || value.authorizationExpiresAt-issuedAt > MAX_GRANT) throw new Failure("invalid-or-expired-access");
    }
    private List<String> ownIds() throws Exception {
        List<String> result = new ArrayList<>(); Set<String> seen = new HashSet<>();
        Iterable<String> values = keys.ownIds(); if (values == null) throw new Exception();
        for (String value : values) { if (!id(value) || result.size() >= MAX_KEYS || !seen.add(value)) throw new Exception(); result.add(value); }
        return result;
    }
    private void cleanup(String keep) throws Exception {
        for (String value : ownIds()) if (!value.equals(keep)) { keys.remove(value); if (keys.existing(value) != null) throw new Exception(); }
        for (String value : ownIds()) if (!value.equals(keep)) throw new Exception();
    }
    private String randomId() {
        byte[] bytes = new byte[16]; random.nextBytes(bytes); char[] hex = new char[32]; char[] digits="0123456789abcdef".toCharArray();
        for (int i=0;i<bytes.length;i++) { hex[i*2]=digits[(bytes[i]&255)>>>4]; hex[i*2+1]=digits[bytes[i]&15]; }
        wipe(bytes); return new String(hex);
    }
    private static byte[] readBytes(DataInputStream input, int max) throws Exception {
        int size=input.readInt(); if (size < 0 || size > max || size > input.available()) throw new Exception();
        byte[] result=new byte[size]; input.readFully(result); return result;
    }
    private static void writeBytes(DataOutputStream output, byte[] value) throws Exception { output.writeInt(value.length); output.write(value); }
    private static final class WipingOutput extends ByteArrayOutputStream {
        WipingOutput() { super(12_000); }
        @Override public void close() { Arrays.fill(buf,(byte)0); reset(); }
    }
    private static byte[] encode(String meter, long issuedAt, Credentials value) throws Exception {
        try (WipingOutput bytes=new WipingOutput(); DataOutputStream output=new DataOutputStream(bytes)) {
            output.writeInt(1); output.writeUTF(meter); output.writeLong(issuedAt); output.writeLong(value.accessExpiresAt); output.writeLong(value.authorizationExpiresAt);
            writeBytes(output,value.accessToken); writeBytes(output,value.refreshToken); writeBytes(output,value.apiKey); output.flush(); return bytes.toByteArray();
        }
    }
    private Record read(long current) throws Exception {
        check(); byte[] blob=blobs.read(); check(); if (blob==null) return null;
        if (blob.length < HEADER+IV+TAG || blob.length > MAX_BLOB_BYTES || !Arrays.equals(MAGIC,Arrays.copyOf(blob,MAGIC.length))) throw new Exception();
        byte[] header=Arrays.copyOf(blob,HEADER);
        String keyId=new String(header,8,32,StandardCharsets.US_ASCII), scope=new String(header,40,32,StandardCharsets.US_ASCII);
        if (!id(keyId) || !profile.equals(scope)) throw new Failure("scope-mismatch");
        SecretKey secret=keys.existing(keyId); key(secret); check();
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE,secret,new GCMParameterSpec(128,Arrays.copyOfRange(blob,HEADER,HEADER+IV))); cipher.updateAAD(header);
        byte[] plain=cipher.doFinal(blob,HEADER+IV,blob.length-HEADER-IV), access=null, refresh=null, api=null;
        try {
            if (plain.length > 12_000) throw new Exception();
            DataInputStream input=new DataInputStream(new ByteArrayInputStream(plain));
            if (input.readInt()!=1) throw new Exception();
            String parsedMeter=input.readUTF(); long issuedAt=input.readLong(), accessExpiry=input.readLong(), grantExpiry=input.readLong();
            access=readBytes(input,4096); refresh=readBytes(input,4096); api=readBytes(input,1024);
            if (input.available()!=0 || !meter(parsedMeter)) throw new Exception();
            Credentials value=new Credentials(access,refresh,api,accessExpiry,grantExpiry);
            try { credentials(value,issuedAt,current); check(); return new Record(keyId,parsedMeter,issuedAt,value); }
            catch (Exception error) { value.close(); throw error; }
        } finally { wipe(plain); wipe(access); wipe(refresh); wipe(api); }
    }
    private Failure failure(Exception error) { return error instanceof Failure ? (Failure)error : new Failure(active ? "unavailable" : "cancelled"); }
    Lease lease(String confirmedMeter) throws Failure {
        synchronized (TRANSACTIONS) {
            if (!meter(confirmedMeter)) throw new Failure("invalid-request");
            try (Record record=read(now())) {
                if (record==null) throw new Failure("absent");
                if (!confirmedMeter.equals(record.meter)) throw new Failure("scope-mismatch");
                return new Lease(this,record,epoch);
            } catch (Exception error) { throw failure(error); }
        }
    }
    void assertCurrent(Lease lease) throws Failure {
        synchronized (TRANSACTIONS) { try (Record ignored=current(lease)) {} catch (Exception error) { throw failure(error); } }
    }
    private Record current(Lease lease) throws Exception {
        check();
        if (lease==null || lease.owner!=this || lease.epoch!=epoch) throw new Failure("stale-access");
        Record record=read(now());
        if (record==null) throw new Failure("absent");
        if (lease.epoch!=epoch || !active || !record.keyId.equals(lease.keyId) || !record.meter.equals(lease.meter)) { record.close(); throw new Failure("stale-access"); }
        return record;
    }
    <T> T use(Lease lease, CredentialUse<T> action) throws Failure {
        if (action==null) throw new Failure("invalid-request");
        Record record;
        synchronized (TRANSACTIONS) { try { record=current(lease); } catch (Exception error) { throw failure(error); } }
        try {
            T value=action.run(record.credentials);
            assertCurrent(lease); return value;
        } catch (Exception error) { throw failure(error); } finally { record.close(); }
    }
    Lease install(String confirmedMeter, Credentials value) throws Failure { return save(null,confirmedMeter,value); }
    Lease replace(Lease expected, Credentials value) throws Failure {
        if (expected==null) throw new Failure("invalid-request"); return save(expected,expected.meter,value);
    }
    private Lease save(Lease expected, String confirmedMeter, Credentials value) throws Failure {
        synchronized (TRANSACTIONS) {
            byte[] plain=null;
            try {
                Object startedEpoch=epoch;
                long current=now(); if (!meter(confirmedMeter)) throw new Failure("invalid-request"); credentials(value,current,current);
                Record previous=expected==null ? read(current) : current(expected);
                try {
                    if (expected==null && previous!=null) throw new Failure("already-configured");
                    if (expected!=null && value.authorizationExpiresAt>previous.credentials.authorizationExpiresAt) throw new Failure("grant-extension-refused");
                    cleanup(previous==null ? null : previous.keyId);
                }
                finally { if (previous!=null) previous.close(); }
                String keyId=randomId();
                if (keys.existing(keyId)!=null) throw new Exception();
                SecretKey secret=keys.create(keyId); key(secret); check();
                plain=encode(confirmedMeter,current,value);
                byte[] header=ByteBuffer.allocate(HEADER).put(MAGIC).put(keyId.getBytes(StandardCharsets.US_ASCII)).put(profile.getBytes(StandardCharsets.US_ASCII)).array();
                Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE,secret); byte[] iv=cipher.getIV(); if (iv==null || iv.length!=IV) throw new Exception(); cipher.updateAAD(header);
                byte[] ciphertext=cipher.doFinal(plain), blob=ByteBuffer.allocate(HEADER+IV+ciphertext.length).put(header).put(iv).put(ciphertext).array();
                if (blob.length>MAX_BLOB_BYTES || epoch!=startedEpoch) throw new Failure("stale-access"); check(); blobs.write(blob); check();
                if (epoch!=startedEpoch || !Arrays.equals(blob,blobs.read())) throw new Failure("unavailable");
                try (Record verified=read(now())) {
                    if (verified==null || !keyId.equals(verified.keyId) || !confirmedMeter.equals(verified.meter)) throw new Exception();
                    cleanup(keyId); check(); if (epoch!=startedEpoch) throw new Failure("stale-access"); return new Lease(this,verified,startedEpoch);
                }
            } catch (Exception error) { throw failure(error); } finally { wipe(plain); }
        }
    }
    /** Invalidates in-flight work first. Success means this namespace's keys and all file generations are gone. */
    void revoke() throws Failure {
        epoch=new Object();
        synchronized (TRANSACTIONS) {
            check(); boolean failed=false;
            try {
                byte[] blob=blobs.read();
                if (blob!=null && blob.length>=HEADER && Arrays.equals(MAGIC,Arrays.copyOf(blob,MAGIC.length))
                    && !profile.equals(new String(blob,40,32,StandardCharsets.US_ASCII))) throw new Failure("scope-mismatch");
            } catch (Failure error) { throw error; } catch (Exception error) { throw new Failure("deletion-incomplete"); }
            try { cleanup(null); } catch (Exception error) { failed=true; }
            try { blobs.remove(); if (blobs.read()!=null) failed=true; } catch (Exception error) { failed=true; }
            if (failed) throw new Failure("deletion-incomplete");
        }
    }
    @Override public void close() { active=false; epoch=new Object(); }
}
