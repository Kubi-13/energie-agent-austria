package at.energieagent.austria;

import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Fake access only. No caller-supplied secrets, plaintext export or network API. */
public final class ExampleAccessVault {
    public static final int MAX_PLAIN_BYTES = 4096;
    public static final int MAX_BLOB_BYTES = 8192;
    public static final int MAX_OWN_KEYS = 1024;
    private static final Object TRANSACTIONS = new Object();
    private static final byte[] MAGIC = {'E', 'A', 'A', 'X', 1, 0, 0, 0};
    private static final int HEADER_BYTES = MAGIC.length + 32, IV_BYTES = 12, TAG_BYTES = 16;
    private static final Pattern ID = Pattern.compile("[0-9a-f]{32}");
    private static final Pattern METER = Pattern.compile("AT[0-9A-Z]{31}");
    private static final Pattern RECORD = Pattern.compile("EAA-EXAMPLE-ACCESS-V1\\nmode=EXAMPLE\\nmeter=(AT[0-9A-Z]{31})\\nclientId=EAA-TEST-CLIENT-[0-9a-f]{32}\\nclientSecret=EAA-TEST-SECRET-[0-9a-f]{64}\\napiKey=EAA-TEST-KEY-[0-9a-f]{64}\\n");
    private final BlobStore blobs;
    private final KeyProvider keys;
    private final SecureRandom random = new SecureRandom();
    private volatile boolean active = true;

    public interface BlobStore {
        byte[] read() throws Exception;
        void write(byte[] ciphertext) throws Exception;
        /** Must remove and verify every atomic file generation, or throw. */
        void remove() throws Exception;
    }
    public interface KeyProvider {
        SecretKey existing(String id) throws Exception;
        /** Create a fresh AES-256 key; never overwrite an existing ID. */
        SecretKey create(String id) throws Exception;
        void remove(String id) throws Exception;
        /** Only this vault's namespace, expressed as strict 32-hex IDs. */
        Iterable<String> ownIds() throws Exception;
    }
    public static final class VaultException extends Exception {
        private final String code;
        private VaultException(String code) { super("Der Beispielzugang konnte nicht sicher verarbeitet werden."); this.code = code; }
        public String code() { return code; }
    }
    private static final class Record {
        final String keyId, meter;
        Record(String keyId, String meter) { this.keyId = keyId; this.meter = meter; }
    }
    public ExampleAccessVault(BlobStore blobs, KeyProvider keys) {
        if (blobs == null || keys == null) throw new IllegalArgumentException("Beispielablage fehlt.");
        this.blobs = blobs; this.keys = keys;
    }
    private void check() throws VaultException { if (!active) throw new VaultException("request-cancelled"); }
    private void meter(String value) throws VaultException { if (value == null || !METER.matcher(value).matches()) throw new VaultException("invalid-request"); }
    private VaultException unavailable() { return new VaultException(active ? "unavailable" : "request-cancelled"); }
    private static void id(String value) throws Exception { if (value == null || !ID.matcher(value).matches()) throw new Exception(); }
    private static void key(SecretKey value) throws Exception {
        if (value == null || !"AES".equals(value.getAlgorithm())) throw new Exception();
        byte[] encoded = value.getEncoded();
        try { if (encoded != null && encoded.length != 32) throw new Exception(); }
        finally { if (encoded != null) Arrays.fill(encoded, (byte) 0); }
    }
    private String randomId(int bytes) {
        byte[] value = new byte[bytes]; random.nextBytes(value);
        try {
            char[] chars = new char[bytes * 2]; final char[] alphabet = "0123456789abcdef".toCharArray();
            for (int i = 0; i < bytes; i++) { chars[i * 2] = alphabet[(value[i] & 255) >>> 4]; chars[i * 2 + 1] = alphabet[value[i] & 15]; }
            return new String(chars);
        } finally { Arrays.fill(value, (byte) 0); }
    }
    private byte[] plain(String meter) {
        return ("EAA-EXAMPLE-ACCESS-V1\nmode=EXAMPLE\nmeter=" + meter + "\nclientId=EAA-TEST-CLIENT-" + randomId(16)
            + "\nclientSecret=EAA-TEST-SECRET-" + randomId(32) + "\napiKey=EAA-TEST-KEY-" + randomId(32) + "\n").getBytes(StandardCharsets.UTF_8);
    }
    private Record read() throws Exception {
        check(); byte[] blob = blobs.read(); check();
        if (blob == null) return null;
        if (blob.length < HEADER_BYTES + IV_BYTES + TAG_BYTES || blob.length > MAX_BLOB_BYTES) throw new Exception();
        if (!Arrays.equals(MAGIC, Arrays.copyOfRange(blob, 0, MAGIC.length))) throw new Exception();
        byte[] header = Arrays.copyOfRange(blob, 0, HEADER_BYTES);
        String keyId = new String(header, MAGIC.length, 32, StandardCharsets.US_ASCII); id(keyId);
        SecretKey secret = keys.existing(keyId); check(); key(secret);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secret, new GCMParameterSpec(128, Arrays.copyOfRange(blob, HEADER_BYTES, HEADER_BYTES + IV_BYTES)));
        cipher.updateAAD(header);
        byte[] decoded = cipher.doFinal(blob, HEADER_BYTES + IV_BYTES, blob.length - HEADER_BYTES - IV_BYTES);
        try {
            if (decoded.length > MAX_PLAIN_BYTES) throw new Exception();
            String text = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(decoded)).toString();
            Matcher parsed = RECORD.matcher(text); if (!parsed.matches()) throw new Exception();
            check(); return new Record(keyId, parsed.group(1));
        } finally { Arrays.fill(decoded, (byte) 0); }
    }
    private List<String> ownIds() throws Exception {
        check(); Iterable<String> values = keys.ownIds(); if (values == null) throw new Exception();
        List<String> result = new ArrayList<>(); Set<String> seen = new HashSet<>();
        for (String value : values) {
            check(); id(value); if (result.size() >= MAX_OWN_KEYS || !seen.add(value)) throw new Exception(); result.add(value);
        }
        return result;
    }
    private void cleanup(String keep) throws Exception {
        for (String value : ownIds()) {
            if (value.equals(keep)) continue;
            check(); keys.remove(value); check(); if (keys.existing(value) != null) throw new Exception();
        }
        for (String value : ownIds()) if (!value.equals(keep)) throw new Exception();
    }
    public String state(String meterId) throws VaultException {
        synchronized (TRANSACTIONS) {
            check(); meter(meterId);
            try { Record current = read(); return current == null ? "absent" : current.meter.equals(meterId) ? "ready" : "different-meter"; }
            catch (VaultException error) { throw error; } catch (Exception error) { throw unavailable(); }
        }
    }
    public void requireExample(String meterId) throws VaultException {
        String result = state(meterId); if ("different-meter".equals(result)) throw new VaultException("different-meter");
    }
    public void saveExample(String meterId) throws VaultException { mutate(meterId, false); }
    public void rotateExample(String meterId) throws VaultException { mutate(meterId, true); }
    private void mutate(String meterId, boolean rotate) throws VaultException {
        synchronized (TRANSACTIONS) {
            check(); meter(meterId); byte[] plaintext = null;
            try {
                Record previous = read();
                if (previous != null && !previous.meter.equals(meterId)) throw new VaultException("different-meter");
                if (rotate && previous == null) throw new VaultException("invalid-request");
                if (!rotate && previous != null) { cleanup(previous.keyId); check(); return; }
                if (ownIds().size() >= MAX_OWN_KEYS) throw new Exception();
                String keyId = null;
                for (int attempt = 0; attempt < 8; attempt++) {
                    String candidate = randomId(16); check(); if (keys.existing(candidate) == null) { keyId = candidate; break; }
                }
                if (keyId == null) throw new Exception();
                check(); SecretKey secret = keys.create(keyId); check(); key(secret);
                byte[] header = ByteBuffer.allocate(HEADER_BYTES).put(MAGIC).put(keyId.getBytes(StandardCharsets.US_ASCII)).array();
                plaintext = plain(meterId); if (plaintext.length > MAX_PLAIN_BYTES) throw new Exception();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, secret);
                byte[] iv = cipher.getIV(); if (iv == null || iv.length != IV_BYTES) throw new Exception();
                cipher.updateAAD(header); byte[] encrypted = cipher.doFinal(plaintext);
                byte[] blob = ByteBuffer.allocate(header.length + IV_BYTES + encrypted.length).put(header).put(iv).put(encrypted).array();
                if (blob.length > MAX_BLOB_BYTES) throw new Exception();
                check(); blobs.write(blob); check();
                byte[] stored = blobs.read(); check(); if (stored == null || !Arrays.equals(stored, blob)) throw new Exception();
                Record verified = read();
                if (verified == null || !keyId.equals(verified.keyId) || !meterId.equals(verified.meter)) throw new Exception();
                // Only a verified ciphertext/decrypt readback permits removing old
                // keys. Ambiguous writes retain all keys and report failure.
                cleanup(keyId); check();
            } catch (VaultException error) { throw error; } catch (Exception error) { throw unavailable(); }
            finally { if (plaintext != null) Arrays.fill(plaintext, (byte) 0); }
        }
    }
    public void clear() throws VaultException {
        synchronized (TRANSACTIONS) {
            check();
            try {
                blobs.remove(); check(); if (blobs.read() != null) throw new Exception();
                cleanup(null); check(); if (!ownIds().isEmpty()) throw new Exception();
            } catch (VaultException error) { throw error; } catch (Exception error) { throw unavailable(); }
        }
    }
    /** Revokes pending/waiting work; already dispatched I/O may have committed. */
    public void close() { active = false; }
}
