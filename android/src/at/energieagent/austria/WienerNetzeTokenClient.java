package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import javax.net.ssl.HttpsURLConnection;

/** Native-only, explicitly selected authentication profile from the supplied
 * legacy Postman collection. Gateway OAuth credentials are NOT established as
 * log.wien credentials. There is no production factory or automatic profile
 * fallback; selecting this client does not establish a provider authorization.
 * Tests inject every connection. Secrets never enter a JavascriptInterface.
 */
final class WienerNetzeTokenClient implements AutoCloseable {
    enum Profile { DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS }
    static final int MAX_RESPONSE_BYTES = 32_768, MAX_TOKEN_BYTES = 4_096;
    private static final long DEADLINE_NANOS = 25_000_000_000L;
    private static final String LOGWIEN_TOKEN = "https://log.wien/auth/realms/logwien/protocol/openid-connect/token";
    private final WienerNetzeHttpsTransport.ConnectionFactory connections;
    private final WienerNetzeHttpsTransport.Clock clock;
    private final Object lock = new Object();
    private long generation;
    private boolean closed;
    private Object inFlight;
    private HttpsURLConnection active;

    static final class Failure extends IOException {
        private final String code;
        Failure(String code) { super(code); this.code = code; }
        String code() { return code; }
    }

    static final class Token implements AutoCloseable {
        private byte[] access;
        final long expiresInSeconds;
        private Token(byte[] access, long expiresInSeconds) {
            this.access = access; this.expiresInSeconds = expiresInSeconds;
        }
        synchronized byte[] accessToken() {
            if (access == null) throw new IllegalStateException("token-closed");
            return access.clone();
        }
        @Override public synchronized void close() { wipe(access); access = null; }
        @Override public String toString() { return "Token[redacted]"; }
    }

    WienerNetzeTokenClient(Profile profile, WienerNetzeHttpsTransport.ConnectionFactory connections,
            WienerNetzeHttpsTransport.Clock clock) {
        if (profile != Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS || connections == null || clock == null)
            throw new IllegalArgumentException("token-profile-unavailable");
        this.connections = connections; this.clock = clock;
    }

    static URL documentedLogwienTarget() {
        try { return new URL(LOGWIEN_TOKEN); }
        catch (java.net.MalformedURLException impossible) { throw new IllegalStateException("token-profile-unavailable"); }
    }

    private void check(long expected, long started) throws Failure {
        synchronized (lock) {
            if (closed || generation != expected) throw new Failure("request-cancelled");
        }
        long elapsed = clock.nanoTime() - started;
        if (elapsed < 0 || elapsed >= DEADLINE_NANOS) throw new Failure("provider-timeout");
    }

    private int remaining(long expected, long started) throws Failure {
        check(expected, started);
        long left = DEADLINE_NANOS - (clock.nanoTime() - started);
        if (left <= 0) throw new Failure("provider-timeout");
        return (int)Math.max(1, Math.min(10_000, (left + 999_999) / 1_000_000));
    }

    /** Caller owns its input arrays. Mutable internal credential buffers are
     * cleared; the JVM cannot promise physical wiping of immutable JSON strings.
     * The API key belongs to the gateway read request, not this token request.
     */
    Token request(byte[] clientId, byte[] clientSecret) throws Failure {
        final Object ticket = new Object(); final long expected; final long started = clock.nanoTime();
        synchronized (lock) {
            if (closed || generation == Long.MAX_VALUE) throw new Failure("request-cancelled");
            if (inFlight != null) throw new Failure("request-busy");
            inFlight = ticket; expected = generation;
        }
        byte[] id = null, secret = null, form = null, response = null;
        WipingBuffer responseBuffer = null;
        HttpsURLConnection connection = null;
        Token result = null;
        try {
            check(expected, started);
            id = credentialCopy(clientId, 1_024); secret = credentialCopy(clientSecret, 4_096);
            form = form(id, secret);
            check(expected, started);
            URL target = documentedLogwienTarget();
            connection = connections.open(target);
            if (connection == null || !LOGWIEN_TOKEN.equals(connection.getURL().toExternalForm()))
                throw new Failure("invalid-endpoint");
            synchronized (lock) {
                if (closed || generation != expected) throw new Failure("request-cancelled");
                active = connection;
            }
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setUseCaches(false);
            connection.setAllowUserInteraction(false);
            connection.setConnectTimeout(remaining(expected, started));
            connection.setReadTimeout(remaining(expected, started));
            connection.setFixedLengthStreamingMode(form.length);
            connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Accept-Encoding", "identity");
            connection.setRequestProperty("Cache-Control", "no-store");
            connection.setRequestProperty("Connection", "close");
            connection.setRequestProperty("Cookie", "");
            check(expected, started);
            try (OutputStream output = connection.getOutputStream()) {
                check(expected, started); output.write(form); check(expected, started);
            }
            check(expected, started);
            int status = connection.getResponseCode();
            check(expected, started);
            if (status == 400 || status == 401) throw new Failure("credentials-rejected");
            if (status == 403) throw new Failure("access-not-approved");
            if (status == 429) throw new Failure("provider-rate-limit");
            if (status >= 300 && status < 400) throw new Failure("redirect-rejected");
            if (status != 200) throw new Failure("provider-unavailable");
            Map<String,List<String>> headers = connection.getHeaderFields();
            requireHeaders(headers);
            String type = single(headers,"Content-Type"), encoding = single(headers,"Content-Encoding");
            if (type == null || !type.matches("(?i)application/json(?:\\s*;\\s*charset=utf-8)?") ||
                    encoding != null && !"identity".equalsIgnoreCase(encoding)) throw new Failure("invalid-response");
            String length = single(headers,"Content-Length"), transfer = single(headers,"Transfer-Encoding");
            if (transfer != null && (!"chunked".equalsIgnoreCase(transfer) || length != null)) throw new Failure("invalid-response");
            int declared = -1;
            if (length != null) {
                if (!length.matches("[0-9]{1,10}")) throw new Failure("invalid-response");
                long count = Long.parseLong(length);
                if (count > MAX_RESPONSE_BYTES) throw new Failure("response-too-large");
                declared = (int)count;
            }
            // Fixed bounded capacity avoids abandoned secret-bearing grow copies.
            WipingBuffer buffer = new WipingBuffer(MAX_RESPONSE_BYTES);
            responseBuffer = buffer;
            byte[] chunk = new byte[2_048];
            try (InputStream input = connection.getInputStream()) {
                while (true) {
                    connection.setReadTimeout(remaining(expected, started));
                    int count = input.read(chunk,0,Math.min(chunk.length,MAX_RESPONSE_BYTES+1-buffer.size()));
                    check(expected, started);
                    if (count == -1) break;
                    if (count <= 0) throw new Failure("invalid-response");
                    if (count > MAX_RESPONSE_BYTES-buffer.size()) throw new Failure("response-too-large");
                    buffer.write(chunk,0,count);
                }
            } finally { wipe(chunk); }
            if (declared >= 0 && buffer.size() != declared) throw new Failure("invalid-response");
            response = buffer.toByteArray();
            String json;
            try { json = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(response)).toString(); }
            catch (java.nio.charset.CharacterCodingException invalid) { throw new Failure("invalid-response"); }
            check(expected, started);
            result = token(json);
            check(expected, started);
            Token accepted = result; result = null;
            return accepted;
        } catch (Failure error) { throw error; }
        catch (WienerNetzeSystemConnections.Failure error) { throw new Failure(error.clientCode()); }
        catch (javax.net.ssl.SSLException error) { throw new Failure("tls-rejected"); }
        catch (java.net.SocketTimeoutException error) { throw new Failure("provider-timeout"); }
        catch (Exception error) { throw new Failure("provider-unavailable"); }
        finally {
            if (result != null) result.close();
            wipe(id); wipe(secret); wipe(form); wipe(response);
            if (responseBuffer != null) responseBuffer.wipe();
            try { if (connection != null) connection.disconnect(); }
            catch (RuntimeException ignored) { /* Fixed result; never expose upstream diagnostic text. */ }
            finally { synchronized (lock) { if (inFlight == ticket) { inFlight = null; active = null; } } }
        }
    }

    private static Token token(String json) throws Failure {
        Object parsed;
        try { parsed = new WienerNetzeJsonDecoder().decode(json); }
        catch (Exception invalid) { throw new Failure("invalid-response"); }
        if (!(parsed instanceof Map)) throw new Failure("invalid-response");
        Map<?,?> object = (Map<?,?>)parsed;
        Object access = object.get("access_token"), type = object.get("token_type"), expiry = object.get("expires_in");
        if (!(access instanceof String) || !(type instanceof String) || !"Bearer".equalsIgnoreCase((String)type)
                || !(expiry instanceof BigDecimal)) throw new Failure("invalid-response");
        String value = (String)access;
        if (value.isEmpty() || value.length() > MAX_TOKEN_BYTES || !value.matches("[A-Za-z0-9._~+/-]+=*"))
            throw new Failure("invalid-response");
        long seconds;
        try { seconds = ((BigDecimal)expiry).longValueExact(); }
        catch (ArithmeticException invalid) { throw new Failure("invalid-response"); }
        if (seconds < 1 || seconds > 86_400) throw new Failure("invalid-response");
        // No refresh token is used or retained for this client_credentials profile.
        return new Token(value.getBytes(StandardCharsets.US_ASCII),seconds);
    }

    private static byte[] credentialCopy(byte[] value, int limit) throws Failure {
        if (value == null || value.length == 0 || value.length > limit) throw new Failure("credentials-invalid");
        byte[] copy = value.clone();
        CharBuffer text = null;
        try {
            text = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(copy));
            for (int i=0;i<text.length();i++) if (Character.isISOControl(text.charAt(i))) throw new Failure("credentials-invalid");
            byte[] accepted = copy; copy = null; return accepted;
        } catch (java.nio.charset.CharacterCodingException invalid) { throw new Failure("credentials-invalid"); }
        finally { wipe(copy); if (text != null && text.hasArray()) Arrays.fill(text.array(),'\0'); }
    }

    private static byte[] form(byte[] id, byte[] secret) {
        WipingBuffer out = new WipingBuffer(3*(id.length+secret.length)+64);
        try {
            ascii(out,"grant_type=client_credentials&client_id="); encode(out,id);
            ascii(out,"&client_secret="); encode(out,secret);
            return out.toByteArray();
        } finally { out.wipe(); }
    }
    private static void ascii(ByteArrayOutputStream out,String value) {
        byte[] bytes = value.getBytes(StandardCharsets.US_ASCII);out.write(bytes,0,bytes.length);
    }
    private static void encode(ByteArrayOutputStream out,byte[] value) {
        final byte[] hex="0123456789ABCDEF".getBytes(StandardCharsets.US_ASCII);
        for(byte b:value) { int c=b&255;
            if(c>='a'&&c<='z'||c>='A'&&c<='Z'||c>='0'&&c<='9'||c=='-'||c=='_'||c=='.'||c=='*')out.write(c);
            else if(c==' ')out.write('+');
            else {out.write('%');out.write(hex[c>>>4]);out.write(hex[c&15]);}
        }
    }
    private static void wipe(byte[] value) { if(value != null)Arrays.fill(value,(byte)0); }
    private static final class WipingBuffer extends ByteArrayOutputStream {
        WipingBuffer(int capacity) { super(capacity); }
        void wipe() { Arrays.fill(buf,(byte)0);reset(); }
    }

    private static void requireHeaders(Map<String,List<String>> headers) throws Failure {
        if(headers==null || headers.size()>64)throw new Failure("invalid-response");
        int total=0;
        for(Map.Entry<String,List<String>> field:headers.entrySet()) {
            String name=field.getKey();List<String> values=field.getValue();
            if(name!=null&&(name.length()>128||!name.matches("[A-Za-z0-9-]+")))throw new Failure("invalid-response");
            if(values==null||values.isEmpty()||values.size()>8)throw new Failure("invalid-response");
            total+=name==null?0:name.length();
            for(String value:values) {
                if(value==null||value.length()>4_096||value.indexOf('\r')>=0||value.indexOf('\n')>=0)throw new Failure("invalid-response");
                total+=value.length();if(total>16_384)throw new Failure("invalid-response");
            }
        }
    }
    private static String single(Map<String,List<String>> headers,String sought) throws Failure {
        String result=null;
        for(Map.Entry<String,List<String>> field:headers.entrySet())if(sought.equalsIgnoreCase(field.getKey())) {
            if(result!=null||field.getValue().size()!=1)throw new Failure("invalid-response");
            result=field.getValue().get(0);
        }
        return result;
    }
    void cancel() {
        HttpsURLConnection connection;
        synchronized(lock) { if(generation<Long.MAX_VALUE)generation++;connection=active; }
        try { if(connection!=null)connection.disconnect(); }
        catch(RuntimeException ignored) { /* Cancellation still invalidates the response. */ }
    }
    @Override public void close() { synchronized(lock) {closed=true;}cancel(); }
}
