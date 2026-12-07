package at.energieagent.austria;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** Fixed-purpose direct HTTPS, using platform trust and hostname verification.
 *
 * Stock URL.openConnection() resolves again after a DNS precheck. This adapter
 * instead connects its raw socket to the inspected InetAddress and layers the
 * platform TLS socket using the original hostname (HTTPS identification + SNI).
 * Credentials are written only after that handshake. There is no proxy,
 * CookieHandler, URLConnection cache, redirect following or connection reuse.
 * The small HTTP/1.1 reader accepts only bounded uncompressed response framing.
 *
 * Construction alone performs no DNS or I/O. Tests inject resolver and channel;
 * they do not prove an Android TLS/provider exchange. Interrupted system DNS may
 * continue inside a native lookup: at most two workers, no queue, no replacement
 * threads. The operation and every socket nevertheless have a total deadline.
 */
final class WienerNetzeSystemConnections implements WienerNetzeHttpsTransport.ConnectionFactory, AutoCloseable {
    static final String LOGWIEN_TOKEN = "https://log.wien/auth/realms/logwien/protocol/openid-connect/token";
    static final int MAX_RESPONSE = 1024 * 1024, MAX_REQUEST = 16 * 1024;
    private static final long TOTAL_MILLIS = 25_000, DNS_MILLIS = 3_000;
    private static final int MAX_CONNECTIONS = 4, MAX_ADDRESSES = 8, MAX_HEADERS = 64, MAX_HEADER_BYTES = 16 * 1024;
    interface Resolver { InetAddress[] resolve(String host) throws Exception; }
    interface Control { void socket(Socket socket) throws IOException; int remaining() throws IOException; }
    interface Channel extends AutoCloseable {
        InputStream input() throws IOException;
        OutputStream output() throws IOException;
        void timeout(int millis) throws IOException;
        String cipher();
        Certificate[] certificates() throws IOException;
        @Override void close() throws IOException;
    }
    interface Channels { Channel connect(InetAddress address, String hostname, int timeout, Control control) throws IOException; }
    static final class Failure extends IOException {
        Failure(String code) { super(code); }
        String code() { return getMessage(); }
        String clientCode() {
            // Only our typed, fixed boundary failures enter this mapping.
            // Unknown diagnostic text is never promoted into a public code.
            switch (code()) {
                case "tls-rejected": case "private-destination": case "invalid-endpoint":
                case "request-cancelled": case "request-busy": case "invalid-request": case "response-too-large": return code();
                case "dns-busy": return "request-busy";
                case "dns-timeout": return "provider-timeout";
                case "tls-unavailable": return "tls-rejected";
                case "dns-unavailable": case "connection-unavailable": return "provider-unavailable";
                default: return "invalid-response";
            }
        }
    }
    private static final class WipingBuffer extends ByteArrayOutputStream {
        WipingBuffer() { super(MAX_REQUEST); }
        void wipe() { Arrays.fill(buf, (byte) 0); reset(); }
    }
    private final Resolver resolver;
    private final Channels channels;
    private final long dnsMillis, totalMillis;
    private final ThreadPoolExecutor lookups;
    private final boolean ownsLookups;
    private final ScheduledThreadPoolExecutor deadlines;
    private final Set<Direct> active = new LinkedHashSet<>();
    private boolean closed;

    private static ThreadFactory daemonThreads() {
        return task -> { Thread thread = new Thread(task, "eaa-fixed-https"); thread.setDaemon(true); return thread; };
    }
    private static ThreadPoolExecutor lookupPool() {
        return new ThreadPoolExecutor(0, 2, 20, TimeUnit.SECONDS, new SynchronousQueue<>(), daemonThreads(), new ThreadPoolExecutor.AbortPolicy());
    }
    private static final class SystemLookups { static final ThreadPoolExecutor SHARED = lookupPool(); }
    WienerNetzeSystemConnections() {
        this(InetAddress::getAllByName, WienerNetzeSystemConnections::systemChannel, DNS_MILLIS, TOTAL_MILLIS, SystemLookups.SHARED, false);
    }
    WienerNetzeSystemConnections(Resolver resolver, Channels channels) { this(resolver, channels, DNS_MILLIS, TOTAL_MILLIS); }
    WienerNetzeSystemConnections(Resolver resolver, Channels channels, long dnsMillis, long totalMillis) {
        this(resolver, channels, dnsMillis, totalMillis, lookupPool(), true);
    }
    private WienerNetzeSystemConnections(Resolver resolver, Channels channels, long dnsMillis, long totalMillis, ThreadPoolExecutor lookups, boolean ownsLookups) {
        if (resolver == null || channels == null) throw new IllegalArgumentException("missing-dependency");
        // Test seams may shorten deadlines, never extend the production bounds.
        if (dnsMillis < 1 || dnsMillis > DNS_MILLIS || totalMillis < 1 || totalMillis > TOTAL_MILLIS) throw new IllegalArgumentException("invalid-deadline");
        this.resolver = resolver; this.channels = channels;
        this.dnsMillis = dnsMillis; this.totalMillis = totalMillis;
        this.lookups = lookups; this.ownsLookups = ownsLookups;
        deadlines = new ScheduledThreadPoolExecutor(1, daemonThreads());
        deadlines.setRemoveOnCancelPolicy(true);
        deadlines.setExecuteExistingDelayedTasksAfterShutdownPolicy(false);
    }

    private static boolean token(URL url) { return url != null && LOGWIEN_TOKEN.equals(url.toExternalForm()); }
    private static void target(URL url) throws Failure {
        if (token(url)) return;
        try { WienerNetzeApiPolicy.require(url); }
        catch (RuntimeException error) { throw new Failure("invalid-endpoint"); }
    }
    @Override public HttpsURLConnection open(URL url) throws IOException {
        target(url);
        synchronized (active) {
            if (closed) throw new Failure("request-cancelled");
            if (active.size() >= MAX_CONNECTIONS) throw new Failure("request-busy");
            Direct result = new Direct(url); active.add(result); return result;
        }
    }
    @Override public void close() {
        List<Direct> connections;
        synchronized (active) { closed = true; connections = new ArrayList<>(active); }
        for (Direct connection : connections) connection.disconnect();
        // Native system DNS may ignore interrupts. Recreating controllers must
        // never create replacement production workers beyond this shared pool.
        if (ownsLookups) lookups.shutdownNow();
        deadlines.shutdownNow();
    }

    static void configureTls(SSLSocket socket, String hostname) throws IOException {
        SSLParameters parameters = socket.getSSLParameters();
        List<String> protocols = new ArrayList<>();
        for (String protocol : socket.getSupportedProtocols())
            if (protocol.equals("TLSv1.3") || protocol.equals("TLSv1.2")) protocols.add(protocol);
        if (protocols.isEmpty()) throw new Failure("tls-unavailable");
        parameters.setProtocols(protocols.toArray(new String[0]));
        parameters.setEndpointIdentificationAlgorithm("HTTPS");
        parameters.setServerNames(Collections.singletonList(new SNIHostName(hostname)));
        // HTTP/1.1 only; no ALPN request for HTTP/2 that this reader cannot parse.
        socket.setSSLParameters(parameters);
    }

    private static Channel systemChannel(InetAddress address, String hostname, int timeout, Control control) throws IOException {
        // Recheck the address at the final socket boundary. No hostname connect.
        if (!WienerNetzeApiPolicy.publicAddress(address)) throw new Failure("private-destination");
        Socket raw = new Socket(Proxy.NO_PROXY); control.socket(raw);
        SSLSocket tls = null;
        try {
            raw.connect(new InetSocketAddress(address, 443), Math.min(timeout, control.remaining()));
            raw.setSoTimeout(Math.min(timeout, control.remaining()));
            tls = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(raw, hostname, 443, true);
            control.socket(tls);
            configureTls(tls, hostname);
            tls.setSoTimeout(Math.min(timeout, control.remaining()));
            tls.startHandshake(); control.remaining();
            final SSLSocket socket = tls;
            return new Channel() {
                public InputStream input() throws IOException { return socket.getInputStream(); }
                public OutputStream output() throws IOException { return socket.getOutputStream(); }
                public void timeout(int millis) throws IOException { socket.setSoTimeout(millis); }
                public String cipher() { return socket.getSession().getCipherSuite(); }
                public Certificate[] certificates() throws IOException { return socket.getSession().getPeerCertificates(); }
                public void close() throws IOException { socket.close(); }
            };
        } catch (IOException | RuntimeException error) {
            // Close TCP first: TLS close_notify must not keep a blocked writer alive.
            try { raw.close(); } catch (IOException ignored) { }
            try { if (tls != null) tls.close(); } catch (IOException ignored) { }
            if (error instanceof Failure) throw (Failure) error;
            if (error instanceof SSLException) throw new Failure("tls-rejected");
            if (error instanceof SocketTimeoutException) throw new SocketTimeoutException("provider-timeout");
            throw new Failure("connection-unavailable");
        }
    }

    private final class Direct extends HttpsURLConnection implements Control {
        private final Object lock = new Object();
        private final Map<String, String> requestHeaders = new LinkedHashMap<>();
        private final WipingBuffer request = new WipingBuffer();
        private volatile boolean cancelled, started, ready, expired;
        private boolean cleanupClaimed;
        private long until;
        private int expectedRequest = -1;
        private Future<InetAddress[]> lookup;
        private ScheduledFuture<?> deadline;
        private final Set<Socket> pendingSockets = new LinkedHashSet<>();
        private Channel channel;
        private InputStream body;
        private Map<String, List<String>> responseHeaders = Collections.emptyMap();
        private int status = -1;
        private IOException failed;
        Direct(URL url) { super(url); instanceFollowRedirects = false; useCaches = false; allowUserInteraction = false; }

        private void editable() { if (started || cancelled) throw new IllegalStateException("request-started"); }
        @Override public void setRequestMethod(String value) throws java.net.ProtocolException {
            editable();
            if (!((token(url) && "POST".equals(value)) || (!token(url) && "GET".equals(value)))) throw new java.net.ProtocolException("invalid-method");
            method = value;
        }
        @Override public void setInstanceFollowRedirects(boolean follow) { editable(); if (follow) throw new IllegalArgumentException("redirect-rejected"); instanceFollowRedirects = false; }
        @Override public void setUseCaches(boolean use) { editable(); if (use) throw new IllegalArgumentException("cache-rejected"); useCaches = false; }
        @Override public void setAllowUserInteraction(boolean allow) { editable(); if (allow) throw new IllegalArgumentException("interaction-rejected"); allowUserInteraction = false; }
        @Override public void setRequestProperty(String name, String value) {
            editable();
            if (name == null || value == null || !name.matches("[A-Za-z0-9-]{1,128}") || value.length() > 16384) throw new IllegalArgumentException("invalid-request-header");
            String lower = name.toLowerCase(Locale.ROOT);
            for (int i = 0; i < value.length(); i++) if (value.charAt(i) < 32 || value.charAt(i) > 126) throw new IllegalArgumentException("invalid-request-header");
            if (lower.equals("cookie")) { if (!value.isEmpty()) throw new IllegalArgumentException("cookies-rejected"); return; }
            if (!Arrays.asList("accept", "accept-encoding", "cache-control", "connection", "content-type", "authorization", "x-gateway-apikey").contains(lower)) throw new IllegalArgumentException("invalid-request-header");
            if (token(url) && (lower.equals("authorization") || lower.equals("x-gateway-apikey"))) throw new IllegalArgumentException("token-header-rejected");
            if (lower.equals("connection") && !value.equalsIgnoreCase("close") || lower.equals("accept-encoding") && !value.equalsIgnoreCase("identity")) throw new IllegalArgumentException("invalid-request-header");
            requestHeaders.put(lower, value);
        }
        @Override public void addRequestProperty(String name, String value) { throw new IllegalArgumentException("duplicate-request-header"); }
        @Override public String getRequestProperty(String name) { return name == null ? null : requestHeaders.get(name.toLowerCase(Locale.ROOT)); }
        @Override public void setFixedLengthStreamingMode(int length) {
            editable(); if (length < 0 || length > MAX_REQUEST) throw new IllegalArgumentException("request-too-large"); expectedRequest = length;
        }
        @Override public void setFixedLengthStreamingMode(long length) {
            if (length < 0 || length > MAX_REQUEST) throw new IllegalArgumentException("request-too-large"); setFixedLengthStreamingMode((int) length);
        }
        @Override public void setChunkedStreamingMode(int size) { throw new IllegalArgumentException("request-framing-rejected"); }
        @Override public OutputStream getOutputStream() throws IOException {
            editable();
            if (!token(url) || !"POST".equals(method) || !doOutput || expectedRequest < 0) throw new Failure("invalid-request");
            return new OutputStream() {
                public void write(int value) throws IOException { write(new byte[]{(byte) value}, 0, 1); }
                public void write(byte[] bytes, int offset, int count) throws IOException {
                    if (bytes == null || offset < 0 || count < 0 || offset > bytes.length - count) throw new IndexOutOfBoundsException();
                    synchronized (lock) {
                        if (started || cancelled) throw new Failure("request-cancelled");
                        if (count > MAX_REQUEST - request.size() || count > expectedRequest - request.size()) throw new Failure("request-too-large");
                        request.write(bytes, offset, count);
                    }
                }
            };
        }
        @Override public int remaining() throws IOException {
            if (expired) throw new SocketTimeoutException("provider-timeout");
            if (cancelled) throw new Failure("request-cancelled");
            long nanos = until - System.nanoTime();
            if (nanos <= 0) throw new SocketTimeoutException("provider-timeout");
            return (int) Math.max(1, Math.min(10_000, TimeUnit.NANOSECONDS.toMillis(nanos) + 1));
        }
        @Override public void socket(Socket socket) throws IOException {
            synchronized (lock) {
                if (cancelled) { socket.close(); throw new Failure("request-cancelled"); }
                pendingSockets.add(socket);
            }
        }
        private InetAddress[] addresses() throws IOException {
            Future<InetAddress[]> pending;
            try {
                synchronized (lock) {
                    remaining();
                    pending = lookups.submit(() -> resolver.resolve(url.getHost())); lookup = pending;
                }
            } catch (RejectedExecutionException error) { throw new Failure("dns-busy"); }
            try {
                InetAddress[] values = pending.get(Math.min(dnsMillis, remaining()), TimeUnit.MILLISECONDS);
                remaining();
                if (values == null || values.length == 0 || values.length > MAX_ADDRESSES) throw new Failure("invalid-dns-response");
                // Validate every answer before connecting to even the first one.
                InetAddress[] copy = values.clone();
                for (InetAddress value : copy) if (!WienerNetzeApiPolicy.publicAddress(value)) throw new Failure("private-destination");
                return copy;
            } catch (TimeoutException error) { pending.cancel(true); throw new Failure("dns-timeout"); }
            catch (InterruptedException error) { pending.cancel(true); Thread.currentThread().interrupt(); throw new Failure("request-cancelled"); }
            catch (ExecutionException error) { throw new Failure("dns-unavailable"); }
            catch (java.util.concurrent.CancellationException error) { throw new Failure("request-cancelled"); }
            finally { synchronized (lock) { if (lookup == pending) lookup = null; } }
        }
        private void exchange() throws IOException {
            synchronized (lock) {
                if (ready) return;
                if (failed != null) throw failed;
                if (started) throw new Failure("request-busy");
                if (cancelled) throw new Failure("request-cancelled");
                if (token(url) ? !"POST".equals(method) || !doOutput || expectedRequest != request.size() : !"GET".equals(method) || doOutput || request.size() != 0) throw new Failure("invalid-request");
                started = true;
                until = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(totalMillis);
                try { deadline = deadlines.schedule(() -> { expired = true; disconnect(); }, totalMillis, TimeUnit.MILLISECONDS); }
                catch (RejectedExecutionException error) { throw new Failure("request-cancelled"); }
            }
            byte[] staged = null;
            try {
                InetAddress[] addresses = addresses();
                IOException last = null;
                for (InetAddress address : addresses) {
                    remaining();
                    try {
                        Channel opened = channels.connect(address, url.getHost(), Math.min(getConnectTimeout() > 0 ? getConnectTimeout() : 10_000, remaining()), this);
                        synchronized (lock) {
                            if (cancelled) { if (opened != null) opened.close(); throw new Failure("request-cancelled"); }
                            if (opened == null) throw new Failure("connection-unavailable");
                            channel = opened;
                        }
                        break;
                    } catch (IOException error) {
                        last = error;
                        if ("tls-rejected".equals(error.getMessage())) throw new Failure("tls-rejected");
                        remaining();
                    }
                }
                if (channel == null) throw new Failure("connection-unavailable");
                remaining();
                OutputStream output = channel.output();
                StringBuilder head = new StringBuilder(method).append(' ').append(url.getFile()).append(" HTTP/1.1\r\nHost: ").append(url.getHost()).append("\r\nConnection: close\r\n");
                int headerBytes = head.length();
                for (Map.Entry<String, String> header : requestHeaders.entrySet()) {
                    if (header.getKey().equals("connection")) continue;
                    headerBytes += header.getKey().length() + header.getValue().length() + 4;
                    if (headerBytes > MAX_HEADER_BYTES) throw new Failure("request-too-large");
                    head.append(header.getKey()).append(": ").append(header.getValue()).append("\r\n");
                }
                if (token(url)) head.append("Content-Length: ").append(request.size()).append("\r\n");
                head.append("\r\n");
                remaining(); output.write(head.toString().getBytes(StandardCharsets.US_ASCII));
                if (token(url)) { staged = request.toByteArray(); output.write(staged); }
                output.flush(); remaining();
                InputStream input = channel.input();
                readResponse(input);
                synchronized (lock) { remaining(); connected = true; ready = true; }
            } catch (IOException | RuntimeException error) {
                IOException safe = error instanceof Failure ? (Failure) error : expired || error instanceof SocketTimeoutException
                        ? new SocketTimeoutException("provider-timeout") : new Failure(cancelled ? "request-cancelled" : "connection-unavailable");
                synchronized (lock) { failed = safe; }
                disconnect(); throw safe;
            } finally {
                if (staged != null) Arrays.fill(staged, (byte) 0);
                // Fixed capacity prevents abandoned growth copies of credentials.
                synchronized (lock) { request.wipe(); requestHeaders.clear(); }
            }
        }
        private int readByte(InputStream input) throws IOException {
            int timeout = Math.min(getReadTimeout() > 0 ? getReadTimeout() : 10_000, remaining());
            channel.timeout(timeout);
                try { int value = input.read(); remaining(); return value; }
                catch (SocketTimeoutException error) { throw new SocketTimeoutException("provider-timeout"); }
                catch (IOException error) { if (error instanceof Failure) throw error; remaining(); throw new Failure("connection-unavailable"); }
        }
        private String line(InputStream input, int maximum) throws IOException {
            StringBuilder result = new StringBuilder();
            while (true) {
                int value = readByte(input);
                if (value < 0) throw new Failure("truncated-response");
                if (value == '\r') { if (readByte(input) != '\n') throw new Failure("invalid-response-framing"); return result.toString(); }
                if (value == '\n' || value < 32 && value != '\t' || value > 126 || result.length() >= maximum) throw new Failure("invalid-response-framing");
                result.append((char) value);
            }
        }
        private void readResponse(InputStream input) throws IOException {
            String statusLine = line(input, 256);
            if (!statusLine.matches("HTTP/1\\.[01] [2-5][0-9]{2}(?: [\\x20-\\x7e]*)?")) throw new Failure("invalid-response-status");
            status = Integer.parseInt(statusLine.substring(9, 12));
            Map<String, List<String>> headers = new LinkedHashMap<>();
            headers.put(null, Collections.singletonList(statusLine));
            int bytes = statusLine.length() + 2, count = 0;
            while (true) {
                String line = line(input, 4096); bytes += line.length() + 2;
                if (bytes > MAX_HEADER_BYTES) throw new Failure("response-headers-too-large");
                if (line.isEmpty()) break;
                if (++count > MAX_HEADERS) throw new Failure("response-headers-too-large");
                int colon = line.indexOf(':');
                if (colon < 1 || !line.substring(0, colon).matches("[A-Za-z0-9-]{1,128}")) throw new Failure("invalid-response-header");
                String name = line.substring(0, colon).toLowerCase(Locale.ROOT), value = line.substring(colon + 1).trim();
                List<String> existing = headers.get(name);
                if (existing == null) { existing = new ArrayList<>(); headers.put(name, existing); }
                if (existing.size() >= 8) throw new Failure("invalid-response-header");
                existing.add(value);
            }
            String length = one(headers, "content-length"), transfer = one(headers, "transfer-encoding"), encoding = one(headers, "content-encoding");
            if (encoding != null && !encoding.equalsIgnoreCase("identity")) throw new Failure("compressed-response-rejected");
            if (transfer != null && (length != null || !transfer.equalsIgnoreCase("chunked"))) throw new Failure("invalid-response-framing");
            long size = -1;
            if (length != null) {
                if (!length.matches("[0-9]{1,10}")) throw new Failure("invalid-response-framing");
                size = Long.parseLong(length);
                if (size > MAX_RESPONSE) throw new Failure("response-too-large");
            }
            Map<String, List<String>> frozen = new LinkedHashMap<>();
            for (Map.Entry<String, List<String>> entry : headers.entrySet()) frozen.put(entry.getKey(), Collections.unmodifiableList(new ArrayList<>(entry.getValue())));
            responseHeaders = Collections.unmodifiableMap(frozen);
            body = new Body(input, size, transfer != null);
        }
        private String one(Map<String, List<String>> headers, String name) throws IOException {
            List<String> values = headers.get(name);
            if (values == null) return null;
            if (values.size() != 1) throw new Failure("duplicate-response-header");
            return values.get(0);
        }
        private final class Body extends InputStream {
            private final InputStream input;
            private final boolean chunked;
            private long left, total;
            private boolean needChunk = true, chunkEnd, ended;
            Body(InputStream input, long length, boolean chunked) { this.input = input; this.left = length; this.chunked = chunked; }
            @Override public int read() throws IOException { byte[] one = new byte[1]; return read(one, 0, 1) < 0 ? -1 : one[0] & 255; }
            @Override public int read(byte[] bytes, int offset, int count) throws IOException {
                if (bytes == null || offset < 0 || count < 0 || offset > bytes.length - count) throw new IndexOutOfBoundsException();
                if (count == 0) return 0;
                if (ended) return -1;
                remaining();
                if (chunked && (needChunk || left == 0)) {
                    if (chunkEnd) { if (readByte(input) != '\r' || readByte(input) != '\n') throw new Failure("invalid-response-framing"); chunkEnd = false; }
                    String chunk = line(input, 32);
                    if (!chunk.matches("[0-9A-Fa-f]{1,8}")) throw new Failure("invalid-response-framing");
                    left = Long.parseLong(chunk, 16); needChunk = false;
                    if (left > MAX_RESPONSE - total) throw new Failure("response-too-large");
                    if (left == 0) {
                        // Trailers are unnecessary for this API and are not accepted.
                        if (!line(input, 0).isEmpty()) throw new Failure("invalid-response-framing");
                        ended = true; return -1;
                    }
                }
                if (left == 0) { ended = true; return -1; }
                int bound = (int) Math.min(count, left < 0 ? MAX_RESPONSE + 1L - total : left);
                channel.timeout(Math.min(getReadTimeout() > 0 ? getReadTimeout() : 10_000, remaining()));
                int read;
                try { read = input.read(bytes, offset, bound); remaining(); }
                catch (SocketTimeoutException error) { throw new SocketTimeoutException("provider-timeout"); }
                catch (IOException error) { if (error instanceof Failure) throw error; remaining(); throw new Failure("connection-unavailable"); }
                if (read < 0) {
                    if (left > 0) throw new Failure("truncated-response");
                    ended = true; return -1;
                }
                if (read == 0) throw new Failure("invalid-response-framing");
                total += read;
                if (total > MAX_RESPONSE) throw new Failure("response-too-large");
                if (left > 0) { left -= read; if (chunked && left == 0) chunkEnd = true; }
                return read;
            }
            @Override public void close() { disconnect(); ended = true; }
        }
        @Override public int getResponseCode() throws IOException { exchange(); return status; }
        @Override public Map<String, List<String>> getHeaderFields() { return responseHeaders; }
        @Override public InputStream getInputStream() throws IOException { exchange(); if (status != 200) throw new Failure("provider-status-error"); return body; }
        @Override public InputStream getErrorStream() { return null; }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() throws IOException { exchange(); }
        @Override public String getCipherSuite() { if (!ready) throw new IllegalStateException("not-connected"); return channel.cipher(); }
        @Override public Certificate[] getLocalCertificates() { return null; }
        @Override public Certificate[] getServerCertificates() throws javax.net.ssl.SSLPeerUnverifiedException {
            if (!ready) throw new IllegalStateException("not-connected");
            try { return channel.certificates(); } catch (IOException error) { throw new javax.net.ssl.SSLPeerUnverifiedException("tls-unavailable"); }
        }
        @Override public void disconnect() {
            List<Socket> sockets; Channel opened; Future<InetAddress[]> pending; ScheduledFuture<?> timer;
            synchronized (lock) {
                if (cleanupClaimed) return;
                cleanupClaimed = true;
                cancelled = true; sockets = new ArrayList<>(pendingSockets); pendingSockets.clear(); opened = channel;
                pending = lookup; lookup = null; timer = deadline; deadline = null;
                if (!started) { request.wipe(); requestHeaders.clear(); }
            }
            if (pending != null) pending.cancel(true);
            if (timer != null) timer.cancel(false);
            // Registration order is raw TCP then TLS. Closing raw TCP first is
            // essential to interrupt a blocked TLS write, not just TLS reads.
            for (Socket socket : sockets) try { socket.close(); } catch (IOException ignored) { }
            try { if (opened != null) opened.close(); } catch (IOException ignored) { }
            synchronized (active) { active.remove(this); }
        }
    }
}
