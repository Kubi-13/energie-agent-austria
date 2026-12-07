package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import javax.net.ssl.HttpsURLConnection;

/** Native read-only request implementation, currently callable only with an
 * explicitly injected simulation factory. Production entry stays hard closed.
 * No endpoint, credential, response body or upstream exception is logged.
 */
public final class WienerNetzeHttpsTransport implements WienerNetzeSession.Transport {
    interface Decoder { Object decode(String json) throws Exception; }
    interface Credentials { String accessToken(); String apiKey(); boolean valid(); }
    interface Clock { long nanoTime(); }
    interface ConnectionFactory { HttpsURLConnection open(URL url) throws IOException; }
    static final int MAX_BYTES = 1024 * 1024;
    private static final long DEADLINE_NANOS = 25_000_000_000L;
    private final Object lock = new Object();
    private final ConnectionFactory factory;
    private final Decoder decoder;
    private final Credentials credentials;
    private final Clock clock;
    private long generation;
    private Object inFlight;
    private HttpsURLConnection active;

    public static final class Failure extends IOException {
        private final String code;
        Failure(String code) { super(code); this.code = code; }
        public String code() { return code; }
    }

    WienerNetzeHttpsTransport(ConnectionFactory factory, Decoder decoder, Credentials credentials, Clock clock) {
        if (factory == null || decoder == null || credentials == null || clock == null) throw new IllegalArgumentException("missing-dependency");
        this.factory = factory; this.decoder = decoder; this.credentials = credentials; this.clock = clock;
    }

    /** Intentionally no argument can enable network access. Activation needs a
     * separate reviewed release after native authorization/profile approval.
     */
    public static WienerNetzeHttpsTransport production() throws Failure {
        throw new Failure("api-approval-required");
    }

    @Override public Object meters() throws Exception { return request(WienerNetzeApiPolicy.meters()); }
    @Override public Object values(String meter, java.time.LocalDate day) throws Exception {
        try { return request(WienerNetzeApiPolicy.values(meter, day)); }
        catch (IllegalArgumentException error) { throw new Failure("invalid-request"); }
    }

    private void check(long expected, long started) throws Failure {
        synchronized (lock) { if (generation != expected) throw new Failure("request-cancelled"); }
        if (!credentials.valid()) throw new Failure("access-unavailable");
        long elapsed = clock.nanoTime() - started;
        if (elapsed < 0 || elapsed >= DEADLINE_NANOS) throw new Failure("provider-timeout");
    }

    private int remaining(long expected, long started) throws Failure {
        check(expected, started);
        long left = DEADLINE_NANOS - (clock.nanoTime() - started);
        if (left <= 0) throw new Failure("provider-timeout");
        return (int) Math.max(1, Math.min(10_000, (left + 999_999) / 1_000_000));
    }

    private Object request(URL target) throws Exception {
        final Object ticket = new Object(); final long expected; final long started = clock.nanoTime();
        synchronized (lock) {
            if (inFlight != null) throw new Failure("request-busy");
            if (generation == Long.MAX_VALUE) throw new Failure("access-unavailable");
            inFlight = ticket; expected = generation;
        }
        HttpsURLConnection connection = null;
        byte[] bytes = null;
        try {
            WienerNetzeApiPolicy.require(target);
            check(expected, started);
            String bearer = credentials.accessToken(), apiKey = credentials.apiKey();
            if (!secret(bearer, 16384) || !secret(apiKey, 1024)) throw new Failure("access-unavailable");
            check(expected, started);
            connection = factory.open(target);
            if (connection == null || !target.toExternalForm().equals(connection.getURL().toExternalForm())) throw new Failure("invalid-endpoint");
            synchronized (lock) {
                if (generation != expected) throw new Failure("request-cancelled");
                active = connection;
            }
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("GET");
            connection.setUseCaches(false);
            connection.setAllowUserInteraction(false);
            connection.setDoOutput(false);
            connection.setConnectTimeout(remaining(expected, started));
            connection.setReadTimeout(remaining(expected, started));
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Accept-Encoding", "identity");
            connection.setRequestProperty("Cache-Control", "no-store");
            connection.setRequestProperty("Connection", "close");
            connection.setRequestProperty("Cookie", "");
            connection.setRequestProperty("Authorization", "Bearer " + bearer);
            connection.setRequestProperty("x-Gateway-APIKey", apiKey);
            check(expected, started);
            int status = connection.getResponseCode();
            check(expected, started);
            if (status == 401) throw new Failure("credentials-rejected");
            if (status == 403) throw new Failure("access-not-approved");
            if (status == 429) throw new Failure("provider-rate-limit");
            if (status >= 300 && status < 400) throw new Failure("redirect-rejected");
            if (status != 200) throw new Failure("provider-unavailable");
            Map<String, List<String>> headers = connection.getHeaderFields();
            requireHeaders(headers);
            String contentType = singleHeader(headers, "Content-Type");
            if (contentType == null || !contentType.matches("(?i)application/json(?:\\s*;\\s*charset=utf-8)?")) throw new Failure("invalid-response");
            String encoding = singleHeader(headers, "Content-Encoding");
            if (encoding != null && !"identity".equalsIgnoreCase(encoding)) throw new Failure("invalid-response");
            String length = singleHeader(headers, "Content-Length");
            String transfer = singleHeader(headers, "Transfer-Encoding");
            if (transfer != null && (!"chunked".equalsIgnoreCase(transfer) || length != null)) throw new Failure("invalid-response");
            int declared = -1;
            if (length != null) {
                if (!length.matches("[0-9]{1,10}")) throw new Failure("invalid-response");
                long count = Long.parseLong(length);
                if (count > MAX_BYTES) throw new Failure("response-too-large");
                declared = (int) count;
            }
            check(expected, started);
            ByteArrayOutputStream output = new ByteArrayOutputStream(Math.min(declared < 0 ? 8192 : declared, 8192));
            try (InputStream input = connection.getInputStream()) {
                byte[] chunk = new byte[8192];
                try {
                    while (true) {
                        connection.setReadTimeout(remaining(expected, started));
                        int count = input.read(chunk, 0, Math.min(chunk.length, MAX_BYTES + 1 - output.size()));
                        check(expected, started);
                        if (count == -1) break;
                        if (count == 0) throw new Failure("invalid-response");
                        if (count > MAX_BYTES - output.size()) throw new Failure("response-too-large");
                        output.write(chunk, 0, count);
                    }
                } finally { Arrays.fill(chunk, (byte) 0); }
            }
            if (declared >= 0 && output.size() != declared) throw new Failure("invalid-response");
            bytes = output.toByteArray();
            String json;
            try {
                json = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
            } catch (java.nio.charset.CharacterCodingException error) { throw new Failure("invalid-response"); }
            check(expected, started);
            Object result;
            try { result = decoder.decode(json); }
            catch (Exception error) { throw new Failure("invalid-response"); }
            check(expected, started);
            return result;
        } catch (Failure error) { throw error; }
        catch (WienerNetzeSystemConnections.Failure error) { throw new Failure(error.clientCode()); }
        catch (java.net.SocketTimeoutException error) { throw new Failure("provider-timeout"); }
        catch (Exception error) { throw new Failure("provider-unavailable"); }
        finally {
            if (bytes != null) Arrays.fill(bytes, (byte) 0);
            try { if (connection != null) connection.disconnect(); }
            catch (RuntimeException ignored) { /* Platform cleanup cannot replace a fixed result or expose its message. */ }
            finally { synchronized (lock) { if (inFlight == ticket) { inFlight = null; active = null; } } }
        }
    }

    @Override public void cancel() {
        HttpsURLConnection connection;
        synchronized (lock) { if (generation < Long.MAX_VALUE) generation++; connection = active; }
        try { if (connection != null) connection.disconnect(); }
        catch (RuntimeException ignored) { /* Generation already invalidated; never forward platform messages. */ }
    }

    private static boolean secret(String value, int cap) {
        if (value == null || value.isEmpty() || value.length() > cap) return false;
        for (int i = 0; i < value.length(); i++) if (value.charAt(i) < 33 || value.charAt(i) > 126) return false;
        return true;
    }

    private static void requireHeaders(Map<String, List<String>> headers) throws Failure {
        if (headers == null || headers.size() > 64) throw new Failure("invalid-response");
        int total = 0;
        for (Map.Entry<String, List<String>> entry : headers.entrySet()) {
            String name = entry.getKey(); List<String> values = entry.getValue();
            if (name != null && (name.length() > 128 || !name.matches("[A-Za-z0-9-]+"))) throw new Failure("invalid-response");
            if (values == null || values.isEmpty() || values.size() > 8) throw new Failure("invalid-response");
            total += name == null ? 0 : name.length();
            for (String value : values) {
                if (value == null || value.length() > 4096 || value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0) throw new Failure("invalid-response");
                total += value.length();
                if (total > 16384) throw new Failure("invalid-response");
            }
        }
    }
    private static String singleHeader(Map<String, List<String>> headers, String sought) throws Failure {
        String result = null;
        for (Map.Entry<String, List<String>> entry : headers.entrySet()) {
            if (sought.equalsIgnoreCase(entry.getKey())) {
                if (result != null || entry.getValue().size() != 1) throw new Failure("invalid-response");
                result = entry.getValue().get(0);
            }
        }
        return result;
    }

}
