package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.HandshakeCompletedListener;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSession;
import javax.net.ssl.SSLSocket;

/** Fake DNS answers + memory channels only. No sockets, system DNS, TLS peer,
 * real token, Android storage or household/profile access. */
public final class WienerNetzeSystemConnectionsTest {
    interface Action { void run() throws Exception; }
    private static int passed;
    private static void test(String name, Action action) throws Exception { action.run(); passed++; System.out.println("PASS " + name); }
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void failure(String code, Action action) throws Exception {
        try { action.run(); throw new AssertionError("Expected " + code); }
        catch (IOException error) { check(error.getMessage().equals(code), "Wrong fixed code: " + error.getMessage()); check(error.getCause() == null, "Cause leaked"); }
    }
    private static InetAddress ip(int... parts) throws Exception { byte[] raw = new byte[parts.length]; for (int i=0;i<parts.length;i++) raw[i]=(byte)parts[i]; return InetAddress.getByAddress(raw); }
    private static final String OK = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n[]";
    private static void await(CountDownLatch latch) throws Exception { check(latch.await(3, TimeUnit.SECONDS), "Fixture deadline"); }
    private static final class TlsParameters extends SSLSocket {
        String[] supported={"SSLv3","TLSv1","TLSv1.1","TLSv1.2","TLSv1.3"};SSLParameters applied;
        public String[] getSupportedCipherSuites(){return new String[0];}public String[] getEnabledCipherSuites(){return new String[0];}public void setEnabledCipherSuites(String[] values){}
        public String[] getSupportedProtocols(){return supported;}public String[] getEnabledProtocols(){return supported;}public void setEnabledProtocols(String[] values){}
        public SSLSession getSession(){return null;}public void addHandshakeCompletedListener(HandshakeCompletedListener value){}public void removeHandshakeCompletedListener(HandshakeCompletedListener value){}public void startHandshake(){}
        public void setUseClientMode(boolean value){}public boolean getUseClientMode(){return true;}public void setNeedClientAuth(boolean value){}public boolean getNeedClientAuth(){return false;}public void setWantClientAuth(boolean value){}public boolean getWantClientAuth(){return false;}public void setEnableSessionCreation(boolean value){}public boolean getEnableSessionCreation(){return true;}
        @Override public SSLParameters getSSLParameters(){return new SSLParameters();}@Override public void setSSLParameters(SSLParameters values){applied=values;}
    }
    private static final class Memory implements WienerNetzeSystemConnections.Channel {
        InputStream input;
        final ByteArrayOutputStream output = new ByteArrayOutputStream();
        boolean closed;
        int timeout;
        Runnable onClose = () -> {};
        Memory(String response) { input = new ByteArrayInputStream(response.getBytes(StandardCharsets.US_ASCII)); }
        public InputStream input() { return input; }
        public ByteArrayOutputStream output() { return output; }
        public void timeout(int millis) { timeout = millis; }
        public String cipher() { return "FAKE-NO-TLS"; }
        public Certificate[] certificates() { return new Certificate[0]; }
        public void close() { closed=true;onClose.run(); }
        String sent() { return new String(output.toByteArray(),StandardCharsets.US_ASCII); }
    }
    private static class Fixture implements AutoCloseable {
        final AtomicInteger resolves=new AtomicInteger(), connects=new AtomicInteger();
        final List<Memory> memory=new ArrayList<>();
        InetAddress[] answers;
        String response=OK;
        WienerNetzeSystemConnections factory;
        Fixture() throws Exception {
            answers = new InetAddress[]{ip(8,8,8,8)};
            factory=new WienerNetzeSystemConnections(host->{resolves.incrementAndGet();return answers;},(address,host,timeout,control)->{
                connects.incrementAndGet();check(Arrays.asList(answers).contains(address),"Address not bound");check(host.equals("api.wstw.at")||host.equals("log.wien"),"Foreign TLS host");
                check(timeout>0&&timeout<=10000,"Connect timeout invalid");Memory channel=new Memory(response);memory.add(channel);return channel;
            });
        }
        HttpsURLConnection get() throws Exception { return factory.open(WienerNetzeApiPolicy.meters()); }
        public void close(){factory.close();}
    }
    private static String body(HttpsURLConnection connection) throws Exception {
        check(connection.getResponseCode()==200,"Status");ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        try(InputStream input=connection.getInputStream()){byte[] buffer=new byte[321];for(int count;(count=input.read(buffer))!=-1;)bytes.write(buffer,0,count);}
        return new String(bytes.toByteArray(),StandardCharsets.US_ASCII);
    }
    public static void main(String[] args) throws Exception {
        test("TLS parameters retain hostname verification and SNI with minimum TLS1.2",()->{
            TlsParameters socket=new TlsParameters();WienerNetzeSystemConnections.configureTls(socket,"api.wstw.at");
            check(Arrays.asList(socket.applied.getProtocols()).equals(Arrays.asList("TLSv1.2","TLSv1.3")),"Legacy TLS remains enabled");check("HTTPS".equals(socket.applied.getEndpointIdentificationAlgorithm()),"Hostname verification missing");check(socket.applied.getServerNames().size()==1&&"api.wstw.at".equals(((SNIHostName)socket.applied.getServerNames().get(0)).getAsciiName()),"Wrong SNI host");
            socket.supported=new String[]{"SSLv3","TLSv1","TLSv1.1"};failure("tls-unavailable",()->WienerNetzeSystemConnections.configureTls(socket,"api.wstw.at"));
        });
        test("factory construction and URL opening are inert until exchange",()->{try(Fixture f=new Fixture()){HttpsURLConnection c=f.get();check(f.resolves.get()==0&&f.connects.get()==0,"Unexpected I/O");c.disconnect();}});
        test("exact allowlist rejects host and path injection before lookup",()->{try(Fixture f=new Fixture()){
            for(String url:Arrays.asList("http://api.wstw.at/","https://api.wstw.at:443/gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL","https://api.wstw.at@127.0.0.1/","https://api.wstw.at.evil.invalid/","https://log.wien/auth/realms/logwien/protocol/openid-connect/token?x=1","https://log.wien/other","https://192.168.1.1/","https://[::1]/"))failure("invalid-endpoint",()->f.factory.open(new URL(url)));
            check(f.resolves.get()==0,"Invalid target resolved");
        }});
        test("all DNS answers validated before first connect, including mixed LAN answer",()->{try(Fixture f=new Fixture()){
            for(InetAddress address:Arrays.asList(ip(127,0,0,1),ip(10,0,0,1),ip(192,168,1,1),ip(169,254,169,254),ip(100,64,0,1))){f.answers=new InetAddress[]{ip(8,8,8,8),address};failure("private-destination",()->f.get().getResponseCode());}
            check(f.connects.get()==0,"A private target was probed");
        }});
        test("DNS count bounded and null answers rejected",()->{try(Fixture f=new Fixture()){
            f.answers=new InetAddress[9];Arrays.fill(f.answers,ip(8,8,8,8));failure("invalid-dns-response",()->f.get().getResponseCode());
            f.answers=new InetAddress[0];failure("invalid-dns-response",()->f.get().getResponseCode());
            f.answers=new InetAddress[]{null};failure("private-destination",()->f.get().getResponseCode());check(f.connects.get()==0,"Invalid DNS reached connect");
        }});
        test("direct GET preserves fixed hostname, no cookies, proxies or cache",()->{try(Fixture f=new Fixture()){
            HttpsURLConnection c=f.get();c.setRequestMethod("GET");c.setDoOutput(false);c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setAllowUserInteraction(false);
            c.setRequestProperty("Cookie","");c.setRequestProperty("Authorization","Bearer invented-only");c.setRequestProperty("x-Gateway-APIKey","invented-key-only");
            check(body(c).equals("[]"),"Body");String sent=f.memory.get(0).sent();check(sent.startsWith("GET /gateway/WN_SMART_METER_API/1.0/zaehlpunkte?resultType=ALL HTTP/1.1\r\nHost: api.wstw.at\r\n"),"Wrong request target");
            check(sent.contains("authorization: Bearer invented-only\r\n")&&!sent.toLowerCase().contains("cookie:"),"Header isolation");check(!c.usingProxy()&&!c.getUseCaches(),"Proxy/cache");check(f.memory.get(0).closed,"Stream close didn't disconnect");
        }});
        test("token POST supports bounded fixed form and never receives gateway key",()->{try(Fixture f=new Fixture()){
            HttpsURLConnection c=f.factory.open(new URL(WienerNetzeSystemConnections.LOGWIEN_TOKEN));c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
            byte[] form="grant_type=client_credentials&client_id=invented&client_secret=invented".getBytes(StandardCharsets.US_ASCII);c.setFixedLengthStreamingMode(form.length);c.getOutputStream().write(form);check(body(c).equals("[]"),"Token body");
            String sent=f.memory.get(0).sent();check(sent.startsWith("POST /auth/realms/logwien/protocol/openid-connect/token HTTP/1.1\r\nHost: log.wien\r\n"),"Token target");check(sent.endsWith(new String(form,StandardCharsets.US_ASCII)),"Form altered");check(!sent.contains("x-gateway"),"Gateway key leaked");
            HttpsURLConnection blocked=f.factory.open(new URL(WienerNetzeSystemConnections.LOGWIEN_TOKEN));try{blocked.setRequestProperty("x-Gateway-APIKey","invented");throw new AssertionError();}catch(IllegalArgumentException expected){check(expected.getMessage().equals("token-header-rejected"),"Wrong token header rejection");}blocked.disconnect();
        }});
        test("method, request framing, header CRLF, cookies and proxy headers rejected",()->{try(Fixture f=new Fixture()){
            HttpsURLConnection c=f.get();for(String[] pair:new String[][]{{"Cookie","sid=not-real"},{"Host","evil.invalid"},{"Proxy-Authorization","secret"},{"Authorization","Bearer x\r\nx: y"},{"Accept-Encoding","gzip"},{"Connection","keep-alive"}}){try{c.setRequestProperty(pair[0],pair[1]);throw new AssertionError("Header accepted");}catch(IllegalArgumentException expected){}}
            try{c.setRequestMethod("POST");throw new AssertionError();}catch(java.net.ProtocolException expected){}
            try{c.setInstanceFollowRedirects(true);throw new AssertionError();}catch(IllegalArgumentException expected){}
            try{c.setUseCaches(true);throw new AssertionError();}catch(IllegalArgumentException expected){}
            c.setDoOutput(true);failure("invalid-request",c::getResponseCode);c.disconnect();check(f.resolves.get()==0,"Invalid request resolved");
        }});
        test("fixed form length and allocation limit enforced before DNS",()->{try(Fixture f=new Fixture()){
            HttpsURLConnection c=f.factory.open(new URL(WienerNetzeSystemConnections.LOGWIEN_TOKEN));c.setRequestMethod("POST");c.setDoOutput(true);c.setFixedLengthStreamingMode(3);c.getOutputStream().write(new byte[]{1,2});failure("invalid-request",c::getResponseCode);c.disconnect();
            HttpsURLConnection huge=f.factory.open(new URL(WienerNetzeSystemConnections.LOGWIEN_TOKEN));try{huge.setFixedLengthStreamingMode(16385);throw new AssertionError();}catch(IllegalArgumentException expected){}huge.disconnect();check(f.resolves.get()==0,"Form rejected too late");
        }});
        test("valid chunked response and zero-length body",()->{try(Fixture f=new Fixture()){
            f.response="HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n1\r\n[\r\n1\r\n]\r\n0\r\n\r\n";check(body(f.get()).equals("[]"),"Chunked content");
            f.response="HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n";check(body(f.get()).isEmpty(),"Zero content");
        }});
        test("content-length and terminal chunk cannot seed a following exchange",()->{try(Fixture f=new Fixture()){
            for(String response:Arrays.asList("HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\n[]HTTP/1.1 200 injected\r\n\r\nprivate", "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2\r\n[]\r\n0\r\n\r\nHTTP/1.1 200 injected\r\n\r\nprivate")){
                f.response=response;check(body(f.get()).equals("[]"),"Bytes after framed body escaped");check(f.memory.get(f.memory.size()-1).closed,"One-shot response connection reused");
            }
            f.response=OK;check(body(f.get()).equals("[]"),"Leftovers carried to next connection");check(f.connects.get()==3,"A previous connection was reused");
        }});
        test("duplicate CL, duplicate TE and CL/TE rejected",()->{try(Fixture f=new Fixture()){
            for(String header:Arrays.asList("Content-Length: 2\r\nContent-Length: 2","Transfer-Encoding: chunked\r\nTransfer-Encoding: chunked","Content-Length: 2\r\nTransfer-Encoding: chunked")){
                f.response="HTTP/1.1 200 OK\r\n"+header+"\r\n\r\n[]";failure(header.contains("Content-Length: 2\r\nTransfer")?"invalid-response-framing":"duplicate-response-header",()->f.get().getResponseCode());
            }
        }});
        test("header/status framing and compression strictly bounded",()->{try(Fixture f=new Fixture()){
            for(String malformed:Arrays.asList("HTTP/2 200 OK\r\n\r\n","HTTP/1.1 100 Continue\r\n\r\n","HTTP/1.1 200 OK\n\n","HTTP/1.1 200 OK\r\n folded: no\r\n\r\n","HTTP/1.1 200 OK\r\nContent-Length: 1048577\r\n\r\n","HTTP/1.1 200 OK\r\nContent-Encoding: gzip\r\n\r\n")){
                f.response=malformed;try{f.get().getResponseCode();throw new AssertionError("Malformed head accepted");}catch(WienerNetzeSystemConnections.Failure expected){check(expected.getCause()==null,"Cause leaked");}
            }
        }});
        test("body EOF, malformed chunks, trailers and oversized chunks rejected",()->{try(Fixture f=new Fixture()){
            for(String malformed:Arrays.asList("Content-Length: 3\r\n\r\n[]","Transfer-Encoding: chunked\r\n\r\nx\r\n","Transfer-Encoding: chunked\r\n\r\n100001\r\n","Transfer-Encoding: chunked\r\n\r\n2\r\n[]XX0\r\n\r\n","Transfer-Encoding: chunked\r\n\r\n0\r\nX: trailer\r\n\r\n")){
                f.response="HTTP/1.1 200 OK\r\n"+malformed;try{body(f.get());throw new AssertionError("Malformed body accepted");}catch(WienerNetzeSystemConnections.Failure expected){}
            }
        }});
        test("eof-framed bodies and chunk totals obey aggregate response limit",()->{try(Fixture f=new Fixture()){
            char[] text=new char[WienerNetzeSystemConnections.MAX_RESPONSE+1];Arrays.fill(text,'x');
            f.response="HTTP/1.1 200 OK\r\n\r\n"+new String(text);failure("response-too-large",()->body(f.get()));
            String half=new String(text,0,524288);f.response="HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n80000\r\n"+half+"\r\n80000\r\n"+half+"\r\n1\r\nx\r\n0\r\n\r\n";failure("response-too-large",()->body(f.get()));
        }});
        test("header count and length bounded before reading a body",()->{try(Fixture f=new Fixture()){
            StringBuilder headers=new StringBuilder("HTTP/1.1 200 OK\r\n");for(int i=0;i<65;i++)headers.append("X-Test-").append(i).append(": x\r\n");f.response=headers+"\r\n";failure("response-headers-too-large",()->f.get().getResponseCode());
            char[] large=new char[4097];Arrays.fill(large,'x');f.response="HTTP/1.1 200 OK\r\nX: "+new String(large)+"\r\n\r\n";failure("invalid-response-framing",()->f.get().getResponseCode());
        }});
        test("redirect exposed as status only with no second exchange",()->{try(Fixture f=new Fixture()){
            f.response="HTTP/1.1 302 Found\r\nLocation: https://192.168.1.1/private\r\nSet-Cookie: private=ignored\r\nContent-Length: 0\r\n\r\n";
            HttpsURLConnection c=f.get();check(c.getResponseCode()==302,"Redirect status");failure("provider-status-error",c::getInputStream);c.disconnect();check(f.connects.get()==1&&f.resolves.get()==1,"Followed redirect");
        }});
        test("connection handles bounded, release on disconnect and close refuses further I/O",()->{try(Fixture f=new Fixture()){
            List<HttpsURLConnection> held=new ArrayList<>();for(int i=0;i<4;i++)held.add(f.get());failure("request-busy",f::get);held.get(0).disconnect();HttpsURLConnection replacement=f.get();replacement.disconnect();f.close();failure("request-cancelled",f::get);check(f.connects.get()==0,"Unused handles connected");
        }});
        test("raw TCP closes before layered TLS teardown to release blocked writers",()->{
            List<String> order=new ArrayList<>();Memory memory=new Memory(OK);memory.onClose=()->order.add("channel");
            try(WienerNetzeSystemConnections factory=new WienerNetzeSystemConnections(host->new InetAddress[]{ip(8,8,8,8)},(ip,host,timeout,control)->{
                control.socket(new Socket(){@Override public void close(){order.add("tcp");}});
                control.socket(new Socket(){@Override public void close(){check(order.contains("tcp"),"TLS teardown before TCP close");order.add("tls");}});
                return memory;
            })){check(body(factory.open(WienerNetzeApiPolicy.meters())).equals("[]"),"Body");check(order.equals(Arrays.asList("tcp","tls","channel")),"Wrong close order: "+order);}
        });
        test("cancelled DNS does not grow workers or queue when resolver ignores interruption",()->{
            CountDownLatch began=new CountDownLatch(2),release=new CountDownLatch(1);AtomicInteger connects=new AtomicInteger();
            try(WienerNetzeSystemConnections factory=new WienerNetzeSystemConnections(host->{began.countDown();while(true){try{release.await();break;}catch(InterruptedException ignored){}}return new InetAddress[]{ip(8,8,8,8)};},(ip,host,timeout,control)->{connects.incrementAndGet();return new Memory(OK);})){ 
                List<Thread> threads=new ArrayList<>();List<HttpsURLConnection> handles=new ArrayList<>();AtomicInteger cancelled=new AtomicInteger();
                for(int i=0;i<2;i++){HttpsURLConnection c=factory.open(WienerNetzeApiPolicy.meters());handles.add(c);Thread t=new Thread(()->{try{c.getResponseCode();}catch(IOException expected){cancelled.incrementAndGet();}});threads.add(t);t.start();}
                await(began);for(HttpsURLConnection c:handles)c.disconnect();for(Thread t:threads){t.join(2000);check(!t.isAlive(),"Cancelled caller held by DNS");}
                check(cancelled.get()==2,"DNS caller cancellation");failure("dns-busy",()->factory.open(WienerNetzeApiPolicy.meters()).getResponseCode());check(connects.get()==0,"Cancelled lookup dialled");
            }finally{release.countDown();}
        });
        test("total deadline closes a blocked channel and caller recovers",()->{
            CountDownLatch reading=new CountDownLatch(1),closed=new CountDownLatch(1);Memory memory=new Memory(OK);memory.onClose=closed::countDown;
            memory.input=new InputStream(){public int read()throws IOException{reading.countDown();try{check(closed.await(2,TimeUnit.SECONDS),"Deadline failed to close");}catch(InterruptedException e){Thread.currentThread().interrupt();}throw new IOException("upstream-private-detail");}};
            try(WienerNetzeSystemConnections factory=new WienerNetzeSystemConnections(host->new InetAddress[]{ip(8,8,8,8)},(ip,host,timeout,control)->memory,50,100)){
                HttpsURLConnection c=factory.open(WienerNetzeApiPolicy.meters());failure("provider-timeout",c::getResponseCode);await(reading);check(memory.closed,"Deadline did not close channel");
            }
        });
        test("deadline also closes a blocked TLS-output channel without returning secret diagnostics",()->{
            CountDownLatch closed=new CountDownLatch(1);Memory memory=new Memory(OK);memory.onClose=closed::countDown;
            WienerNetzeSystemConnections.Channel blocked=new WienerNetzeSystemConnections.Channel(){
                public InputStream input(){return memory.input;}public OutputStream output(){return new OutputStream(){public void write(int value)throws IOException{try{check(closed.await(2,TimeUnit.SECONDS),"Write not interrupted by deadline");}catch(InterruptedException e){Thread.currentThread().interrupt();}throw new IOException("do-not-return-invented-secret");}};}
                public void timeout(int ms){}public String cipher(){return "FAKE";}public Certificate[] certificates(){return new Certificate[0];}public void close(){memory.close();}
            };
            try(WienerNetzeSystemConnections factory=new WienerNetzeSystemConnections(host->new InetAddress[]{ip(8,8,8,8)},(ip,host,timeout,control)->blocked,50,100)){
                failure("provider-timeout",()->factory.open(WienerNetzeApiPolicy.meters()).getResponseCode());check(memory.closed,"Blocked writer retained");
            }
        });
        test("factory interoperates with the real token parser and gateway transport using memory channels",()->{try(Fixture f=new Fixture()){
            String json="{\"access_token\":\"invented-token\",\"token_type\":\"Bearer\",\"expires_in\":120}";
            f.response="HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: "+json.length()+"\r\n\r\n"+json;
            try(WienerNetzeTokenClient client=new WienerNetzeTokenClient(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,f.factory,System::nanoTime);WienerNetzeTokenClient.Token value=client.request("invented-id".getBytes(StandardCharsets.US_ASCII),"invented-secret".getBytes(StandardCharsets.US_ASCII))){check(new String(value.accessToken(),StandardCharsets.US_ASCII).equals("invented-token"),"Token parser integration");}
            f.response=OK;WienerNetzeHttpsTransport.Credentials access=new WienerNetzeHttpsTransport.Credentials(){public String accessToken(){return "invented-token";}public String apiKey(){return "invented-key";}public boolean valid(){return true;}};
            WienerNetzeHttpsTransport gateway=new WienerNetzeHttpsTransport(f.factory,jsonText->jsonText,access,System::nanoTime);check(gateway.meters().equals("[]"),"Gateway transport integration");gateway.cancel();
            check(f.memory.get(0).sent().contains("Host: log.wien\r\n")&&!f.memory.get(0).sent().contains("x-gateway"),"Token credential boundary");check(f.memory.get(1).sent().contains("Host: api.wstw.at\r\n")&&f.memory.get(1).sent().contains("x-gateway-apikey: invented-key"),"Gateway credential boundary");
        }});
        test("failure storms remain reusable without stale response/cookie state",()->{try(Fixture f=new Fixture()){
            for(int i=0;i<1000;i++){f.response="HTTP/1.1 200 OK\r\nContent-Length: 2\r\nContent-Length: 3\r\n\r\n[]";failure("duplicate-response-header",()->f.get().getResponseCode());}
            f.response=OK;check(body(f.get()).equals("[]"),"Factory unusable after errors");for(Memory m:f.memory)check(m.closed,"Leaked memory channel");
        }});
        System.out.println("TOTAL "+passed+" system connection groups; synthetic channels only");
    }
}
