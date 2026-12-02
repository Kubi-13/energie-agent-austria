package at.energieagent.austria;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Platform-independent encrypted envelope; persistence is called only after JS opt-in. */
public final class EncryptedStore {
    public static final int MAX_CHARS = 1_200_000;
    public static final int MAX_BLOB_BYTES = MAX_CHARS * 4 + 8 + 12 + 16;
    private static final byte[] MAGIC = {'L', 'M', 'A', 'T', 1, 0, 0, 0};
    private static final int IV_BYTES = 12;
    private final BlobStore blobs;
    private final KeyProvider keys;

    public interface BlobStore {
        byte[] read() throws Exception;
        void write(byte[] ciphertext) throws Exception;
        void remove() throws Exception;
    }

    public interface KeyProvider {
        SecretKey existing() throws Exception;
        SecretKey create() throws Exception;
        void remove() throws Exception;
    }

    public EncryptedStore(BlobStore blobs, KeyProvider keys) {
        if (blobs == null || keys == null) throw new IllegalArgumentException();
        this.blobs = blobs;
        this.keys = keys;
    }

    public synchronized String read() throws Exception {
        byte[] blob = blobs.read();
        if (blob == null) return null;
        if (blob.length < MAGIC.length + IV_BYTES + 16 || blob.length > MAX_BLOB_BYTES)
            throw new IOException("invalid-record");
        if (!Arrays.equals(MAGIC, Arrays.copyOfRange(blob, 0, MAGIC.length)))
            throw new IOException("invalid-record");
        SecretKey key = keys.existing();
        if (key == null) throw new GeneralSecurityException("missing-key");
        byte[] iv = Arrays.copyOfRange(blob, MAGIC.length, MAGIC.length + IV_BYTES);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
        cipher.updateAAD(MAGIC);
        byte[] plain = cipher.doFinal(blob, MAGIC.length + IV_BYTES, blob.length - MAGIC.length - IV_BYTES);
        try {
            String text = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(plain)).toString();
            if (text.length() > MAX_CHARS) throw new IOException("record-too-large");
            return text;
        } finally {
            Arrays.fill(plain, (byte) 0);
        }
    }

    public synchronized void write(String text) throws Exception {
        if (text == null || text.length() > MAX_CHARS) throw new IOException("record-too-large");
        // Do not overwrite a corrupt record, a lost key, or an inaccessible file.
        // Explicit remove() is the only recovery path; failures remain visible to the UI.
        read();
        ByteBuffer encoded = StandardCharsets.UTF_8.newEncoder()
            .onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
            .encode(CharBuffer.wrap(text));
        byte[] plain = new byte[encoded.remaining()];
        encoded.get(plain);
        if (encoded.hasArray()) Arrays.fill(encoded.array(), (byte) 0);
        try {
            SecretKey key = keys.existing();
            if (key == null) key = keys.create();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            // The provider generates a new nonce, including for Android Keystore keys.
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] iv = cipher.getIV();
            if (iv == null || iv.length != IV_BYTES) throw new GeneralSecurityException("invalid-iv");
            cipher.updateAAD(MAGIC);
            byte[] encrypted = cipher.doFinal(plain);
            ByteBuffer envelope = ByteBuffer.allocate(MAGIC.length + IV_BYTES + encrypted.length);
            envelope.put(MAGIC).put(iv).put(encrypted);
            blobs.write(envelope.array());
        } finally {
            Arrays.fill(plain, (byte) 0);
        }
    }

    public synchronized void remove() throws Exception {
        // Keep the key if ciphertext removal failed, and report a failed key removal too.
        blobs.remove();
        keys.remove();
    }
}
