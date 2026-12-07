package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;

/** All sockets are replaced with injected fake HttpsURLConnection instances.
 * No network, DNS lookup, real credential, Android profile or existing file.
 */
public final class WienerNetzeHttpsTransportTest {
    private static final String A = "AT0010001010012345678901234567890";
    private static final String TOKEN = "invented-access-token-only", KEY = "invented-api-key-only";
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void test(String name, Action action) throws Exception { action.run(); passed++; System.out.println("PASS " + name); }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void failure(String code, Action action) throws Exception {
        try { action.run(); throw new AssertionError("Expected " + code); }
        catch (WienerNetzeHttpsTransport.Failure error) {
            check(code.equals(error.code()) && code.equals(error.getMessage()), "Unexpected fixed failure: " + error.getMessage());
            check(error.getCause() == null, "Upstream cause escaped");
        }
    }
    private static final class Credentials implements WienerNetzeHttpsTransport.Credentials {
        boolean valid = true; String token = TOKEN, key = KEY;
        public String accessToken() { return token; }
        public String apiKey() { return key; }
        public boolean valid() { return valid; }
    }
    private static class Fake extends HttpsURLConnection {
        int status = 200, reads, disconnects;
        byte[] body = "[]".getBytes(StandardCharsets.UTF_8);
        final Map<String, List<String>> headers = new LinkedHashMap<>();
        InputStream input;
        Fake(URL url) {
            super(url);
            headers.put("Content-Type", Collections.singletonList("application/json; charset=utf-8"));
        }
        void header(String name, String value) { headers.put(name, Collections.singletonList(value)); }
        @Override public int getResponseCode() { return status; }
        @Override public Map<String, List<String>> getHeaderFields() { return headers; }
        @Override public InputStream getInputStream() { reads++; return input == null ? new ByteArrayInputStream(body) : input; }
        @Override public void disconnect() { disconnects++; }
        @Override public boolean usingProxy() { return false; }
        @Override public void connect() { }
        @Override public String getCipherSuite() { return "SIMULATED-NOT-TLS-EVIDENCE"; }
        @Override public Certificate[] getLocalCertificates() { return null; }
        @Override public Certificate[] getServerCertificates() { return new Certificate[0]; }
    }
    private static final class Fixture {
        final Credentials credentials = new Credentials();
        final AtomicLong time = new AtomicLong();
        final List<Fake> connections = new ArrayList<>();
        WienerNetzeHttpsTransport.Decoder decoder = json -> json;
        java.util.function.Consumer<Fake> prepare = value -> { };
        final WienerNetzeHttpsTransport transport = new WienerNetzeHttpsTransport(url -> {
            Fake value = new Fake(url); prepare.accept(value); connections.add(value); return value;
        }, json -> decoder.decode(json), credentials, time::get);
        Fake last() { return connections.get(connections.size() - 1); }
    }
    private static void invalidURL(String value) throws Exception {
        try { WienerNetzeApiPolicy.require(new URL(value)); throw new AssertionError("Endpoint accepted: " + value); }
        catch (IllegalArgumentException expected) { check("invalid-endpoint".equals(expected.getMessage()), "Wrong endpoint failure"); }
    }
    private static InetAddress ip(int... parts) throws Exception {
        byte[] raw = new byte[parts.length]; for (int i = 0; i < parts.length; i++) raw[i] = (byte) parts[i];
        return InetAddress.getByAddress(raw);
    }
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(5, TimeUnit.SECONDS), "Fixture latch timed out"); }

    public static void main(String[] args) throws Exception {
        test("production is hard blocked before any network dependency", () -> failure("api-approval-required", WienerNetzeHttpsTransport::production));
        test("only fixed official read paths are accepted", () -> {
            WienerNetzeApiPolicy.require(WienerNetzeApiPolicy.meters());
            WienerNetzeApiPolicy.require(WienerNetzeApiPolicy.values(A, LocalDate.of(2026, 12, 5)));
            for (String url : Arrays.asList(
                    "http://api.wstw.at/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://api.wstw.at.evil.invalid/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://api.wstw.at@127.0.0.1/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://user:pass@api.wstw.at/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://192.168.1.1/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://[::1]/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://api.wstw.at:8443/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL",
                    "https://api.wstw.at/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL#https://192.168.1.1",
                    "https://api.wstw.at/gateway/WN_SMART_METER_API/1.0/../admin",
                    "https://api.wstw.at/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL&url=http://192.168.1.1")) invalidURL(url);
        });
        test("LAN metadata and reserved peer candidates are rejected without DNS", () -> {
            for (InetAddress value : Arrays.asList(ip(0,0,0,0), ip(10,1,2,3), ip(127,0,0,1), ip(169,254,169,254),
                    ip(172,16,0,1), ip(172,31,255,255), ip(192,168,0,1), ip(100,64,0,1), ip(198,18,0,1),
                    ip(192,0,2,1), ip(198,51,100,1), ip(203,0,113,1), ip(224,0,0,1),
                    ip(0xfc,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1), ip(0xfe,0x80,0,0,0,0,0,0,0,0,0,0,0,0,0,1),
                    ip(0x20,1,0x0d,0xb8,0,0,0,0,0,0,0,0,0,0,0,1), ip(0x20,2,0xc0,0xa8,0,1,0,0,0,0,0,0,0,0,0,1))) {
                check(!WienerNetzeApiPolicy.publicAddress(value), "Private/reserved candidate accepted");
            }
            check(WienerNetzeApiPolicy.publicAddress(ip(8,8,8,8)), "Public candidate rejected");
        });
        test("real request code configures fixed native GET and native-only headers", () -> {
            Fixture f = new Fixture(); check("[]".equals(f.transport.meters()), "Body did not reach decoder"); Fake c = f.last();
            check("GET".equals(c.getRequestMethod()) && !c.getInstanceFollowRedirects() && !c.getUseCaches() && !c.getAllowUserInteraction(), "Unsafe request defaults");
            check("Bearer ".concat(TOKEN).equals(c.getRequestProperty("Authorization")) && KEY.equals(c.getRequestProperty("x-Gateway-APIKey")), "Missing native credentials");
            check("identity".equals(c.getRequestProperty("Accept-Encoding")) && "".equals(c.getRequestProperty("Cookie")), "Unexpected compression/cookie");
            check(c.getConnectTimeout() > 0 && c.getReadTimeout() > 0 && c.disconnects == 1, "Missing limits or cleanup");
        });
        test("meter and date cannot inject paths query headers or LAN URLs", () -> {
            Fixture f = new Fixture();
            for (String bad : Arrays.asList("http://192.168.1.1", A + "?url=http://127.0.0.1", "../admin", A + "\r\nX-Test: secret")) {
                failure("invalid-request", () -> f.transport.values(bad, LocalDate.of(2026,12,5)));
            }
            check(f.connections.isEmpty(), "Invalid request opened a connection");
            f.transport.values(A, LocalDate.of(2026,12,5));
            check(f.last().getURL().toExternalForm().endsWith(A + "/messwerte?wertetyp=QUARTER_HOUR&datumVon=2026-12-04&datumBis=2026-12-06"), "Unexpected date bounds");
        });
        test("header injection and missing authority fail before connection", () -> {
            Fixture f = new Fixture(); f.credentials.token = "secret\r\nHost: 192.168.1.1";
            failure("access-unavailable", f.transport::meters); f.credentials.token = TOKEN; f.credentials.valid = false;
            failure("access-unavailable", f.transport::meters); check(f.connections.isEmpty(), "Rejected secret opened connection");
        });
        for (int status : new int[]{301,302,303,307,308}) {
            test("redirect " + status + " never follows location or reads body", () -> {
                Fixture f = new Fixture(); f.prepare = c -> { c.status = status; c.header("Location", "http://192.168.1.1/private"); };
                failure("redirect-rejected", f.transport::meters);
                check(f.connections.size() == 1 && f.last().reads == 0 && f.last().disconnects == 1, "Redirect reached another destination or body");
            });
        }
        for (int status : new int[]{401,403,429,500}) {
            test("status " + status + " has a fixed error and no retry/body disclosure", () -> {
                Fixture f = new Fixture(); f.prepare = c -> { c.status = status; c.body = "password private-profile".getBytes(StandardCharsets.UTF_8); };
                failure(status == 401 ? "credentials-rejected" : status == 403 ? "access-not-approved" : status == 429 ? "provider-rate-limit" : "provider-unavailable", f.transport::meters);
                check(f.connections.size() == 1 && f.last().reads == 0, "Status triggered retry or body read");
            });
        }
        test("compression wrong MIME and unsupported charset fail before body", () -> {
            for (String[] bad : new String[][]{{"Content-Encoding","gzip"},{"Content-Type","text/html"},{"Content-Type","application/json; charset=iso-8859-1"}}) {
                Fixture f = new Fixture(); f.prepare = c -> c.header(bad[0],bad[1]); failure("invalid-response", f.transport::meters); check(f.last().reads == 0,"Invalid MIME reached body");
            }
        });
        test("duplicate contradictory length headers and response splitting fail closed", () -> {
            Fixture f = new Fixture(); f.prepare = c -> { c.header("Content-Length","2"); c.header("content-length","2"); }; failure("invalid-response", f.transport::meters);
            f.prepare = c -> c.header("Location","safe\r\nX-Private: stolen"); failure("invalid-response",f.transport::meters);
        });
        test("ambiguous transfer framing cannot be smuggled through response headers", () -> {
            Fixture f = new Fixture(); f.prepare = c -> { c.header("Content-Length","2"); c.header("Transfer-Encoding","chunked"); };
            failure("invalid-response", f.transport::meters);
            f.prepare = c -> c.header("Transfer-Encoding","gzip, chunked"); failure("invalid-response", f.transport::meters);
            check(f.last().reads==0,"Unsupported framing reached input");
        });
        test("header floods and oversized declared bodies are bounded", () -> {
            Fixture f = new Fixture(); f.prepare = c -> c.header("X-Flood", String.join("",Collections.nCopies(4097,"a"))); failure("invalid-response",f.transport::meters);
            f.prepare = c -> c.header("Content-Length", Integer.toString(WienerNetzeHttpsTransport.MAX_BYTES + 1)); failure("response-too-large",f.transport::meters);
            check(f.last().reads == 0,"Oversized declared body was read");
        });
        test("unknown length stream cap and truncated length mismatch are rejected", () -> {
            Fixture f = new Fixture(); f.prepare = c -> { c.body = new byte[WienerNetzeHttpsTransport.MAX_BYTES + 1]; Arrays.fill(c.body,(byte)' '); }; failure("response-too-large",f.transport::meters);
            f.prepare = c -> c.header("Content-Length","3"); failure("invalid-response",f.transport::meters);
        });
        test("malformed UTF8 and decoder failures never expose response text", () -> {
            Fixture f = new Fixture(); f.prepare = c -> c.body = new byte[]{(byte)0xc3,(byte)0x28}; failure("invalid-response",f.transport::meters);
            f.prepare = c -> { }; f.decoder = json -> { throw new IllegalArgumentException("private-profile " + TOKEN); }; failure("invalid-response",f.transport::meters);
        });
        test("slow-drip stream cannot extend the overall monotonic deadline", () -> {
            Fixture f = new Fixture(); AtomicInteger decoded = new AtomicInteger(); f.decoder = json -> { decoded.incrementAndGet(); return json; };
            f.prepare = c -> c.input = new InputStream() {
                public int read() { return 32; }
                public int read(byte[] b,int off,int len) { f.time.addAndGet(9_000_000_000L); b[off]=32; return 1; }
            };
            failure("provider-timeout",f.transport::meters); check(decoded.get()==0,"Timed-out body reached decoder");
        });
        test("cancellation while a response is arriving drops late data", () -> {
            Fixture f = new Fixture(); AtomicInteger decoded = new AtomicInteger(); f.decoder = json -> { decoded.incrementAndGet(); return json; };
            f.prepare = c -> c.input = new ByteArrayInputStream(c.body) {
                @Override public synchronized int read(byte[] b,int off,int len) { f.transport.cancel(); return super.read(b,off,len); }
            };
            failure("request-cancelled",f.transport::meters); check(decoded.get()==0 && f.last().disconnects>=1,"Cancelled data escaped");
        });
        test("revoked credential snapshot cannot accept an in-flight result", () -> {
            Fixture f = new Fixture(); f.prepare = c -> c.input = new ByteArrayInputStream(c.body) {
                @Override public synchronized int read(byte[] b,int off,int len) { f.credentials.valid = false; return super.read(b,off,len); }
            };
            failure("access-unavailable",f.transport::meters);
        });
        test("one in-flight read rejects parallel work without another connection", () -> {
            Fixture f = new Fixture(); CountDownLatch started = new CountDownLatch(1), proceed = new CountDownLatch(1); AtomicReference<Throwable> error = new AtomicReference<>();
            f.prepare = c -> c.input = new ByteArrayInputStream(c.body) {
                @Override public synchronized int read(byte[] b,int off,int len) { started.countDown(); try { await(proceed); } catch(Exception e) { throw new AssertionError(e); } return super.read(b,off,len); }
            };
            Thread first = new Thread(() -> { try { f.transport.meters(); } catch(Throwable e) { error.set(e); } }); first.start();
            try { await(started); failure("request-busy",f.transport::meters); check(f.connections.size()==1,"Parallel read opened another connection"); }
            finally { proceed.countDown(); first.join(5000); }
            check(!first.isAlive() && error.get()==null,"Original read failed or remained running");
        });
        test("cleanup failures cannot leak platform messages or leave read permanently busy", () -> {
            AtomicInteger opens=new AtomicInteger(); Credentials credentials=new Credentials();
            WienerNetzeHttpsTransport transport = new WienerNetzeHttpsTransport(url -> {
                final boolean fail=opens.getAndIncrement()==0;
                return new Fake(url) { @Override public void disconnect(){super.disconnect();if(fail)throw new IllegalStateException("private-profile "+TOKEN);} };
            }, json->json, credentials, System::nanoTime);
            check("[]".equals(transport.meters()),"Cleanup failure escaped original result");
            check("[]".equals(transport.meters())&&opens.get()==2,"Cleanup failure left pending ticket");
        });
        test("typed system policy failures remain permanent and DNS availability stays transient", () -> {
            Credentials credentials=new Credentials();
            for(String[] pair:new String[][]{{"tls-rejected","tls-rejected"},{"private-destination","private-destination"},{"invalid-endpoint","invalid-endpoint"},{"invalid-dns-response","invalid-response"},{"invalid-response-framing","invalid-response"},{"duplicate-response-header","invalid-response"},{"response-too-large","response-too-large"},{"request-cancelled","request-cancelled"},{"dns-busy","request-busy"},{"dns-timeout","provider-timeout"},{"dns-unavailable","provider-unavailable"},{"connection-unavailable","provider-unavailable"},{"never-expose-invented-secret","invalid-response"}}){
                WienerNetzeHttpsTransport transport=new WienerNetzeHttpsTransport(url->{throw new WienerNetzeSystemConnections.Failure(pair[0]);},json->json,credentials,System::nanoTime);
                failure(pair[1],transport::meters);
            }
        });
        test("stress 2000 mixed successful and rejected reads release connections", () -> {
            Fixture f = new Fixture(); long begin = System.nanoTime();
            for (int i=0;i<2000;i++) {
                final boolean reject = i%3==0; f.prepare = c -> { if(reject)c.header("Content-Encoding","gzip"); };
                if(reject) failure("invalid-response",f.transport::meters); else check("[]".equals(f.transport.meters()),"Stress result changed");
                check(f.last().disconnects==1,"Stress leaked connection");
            }
            check(f.connections.size()==2000,"Unexpected implicit retries");
            System.out.println("METRIC simulated_transport_requests=2000 elapsed_ms="+((System.nanoTime()-begin)/1_000_000));
        });
        System.out.println("PASS total="+passed+"; simulated native transport only; no TLS/device/network proof");
    }
}
