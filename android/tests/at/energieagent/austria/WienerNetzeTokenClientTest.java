package at.energieagent.austria;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import javax.net.ssl.HttpsURLConnection;

/** Fake connections only. No DNS, sockets, real access or existing profiles. */
public final class WienerNetzeTokenClientTest {
    private static final byte[] ID = bytes("invented-client-only"), SECRET = bytes("invented-secret-only");
    private static final String VALID = "{\"access_token\":\"invented-token-only\",\"token_type\":\"Bearer\",\"expires_in\":300}";
    private static int passed;
    private interface Action { void run() throws Exception; }
    private static void test(String name,Action action)throws Exception {action.run();passed++;System.out.println("PASS "+name);}
    private static void check(boolean value,String reason) {if(!value)throw new AssertionError(reason);}
    private static byte[] bytes(String value) {return value.getBytes(StandardCharsets.UTF_8);}
    private static void fail(String code,Action action)throws Exception {
        try {action.run();throw new AssertionError("Expected "+code);}
        catch(WienerNetzeTokenClient.Failure e) {check(code.equals(e.code())&&code.equals(e.getMessage())&&e.getCause()==null,"Unfixed error escaped");}
    }
    private static class Fake extends HttpsURLConnection {
        int status=200, reads, writes, disconnects;
        byte[] body=bytes(VALID), writtenReference;
        final ByteArrayOutputStream captured=new ByteArrayOutputStream();
        final Map<String,List<String>> headers=new LinkedHashMap<>();
        InputStream input;
        Runnable beforeStatus=()->{};
        Fake(URL url) {super(url);header("Content-Type","application/json; charset=utf-8");}
        void header(String name,String value) {headers.put(name,Collections.singletonList(value));}
        int fixedLength() {return fixedContentLength;}
        @Override public OutputStream getOutputStream() {
            writes++;return new OutputStream(){
                public void write(int value){captured.write(value);}
                public void write(byte[] value,int offset,int length){writtenReference=value;captured.write(value,offset,length);}
            };
        }
        @Override public int getResponseCode(){beforeStatus.run();return status;}
        @Override public Map<String,List<String>> getHeaderFields(){return headers;}
        @Override public InputStream getInputStream(){reads++;return input==null?new ByteArrayInputStream(body):input;}
        @Override public void disconnect(){disconnects++;}
        @Override public boolean usingProxy(){return false;}
        @Override public void connect(){}
        @Override public String getCipherSuite(){return "FAKE-NOT-A-TLS-NETWORK-TEST";}
        @Override public Certificate[] getLocalCertificates(){return null;}
        @Override public Certificate[] getServerCertificates(){return new Certificate[0];}
    }
    private static final class Fixture {
        final AtomicLong time=new AtomicLong();
        final List<Fake> connections=new ArrayList<>();
        java.util.function.Consumer<Fake> prepare=c->{};
        final WienerNetzeTokenClient client=new WienerNetzeTokenClient(
            WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,url->{
                Fake c=new Fake(url);prepare.accept(c);connections.add(c);return c;
            },time::get);
        Fake last(){return connections.get(connections.size()-1);}
        WienerNetzeTokenClient.Token request()throws Exception{return client.request(ID,SECRET);}
    }
    private static void wrongJson(String value)throws Exception {
        Fixture f=new Fixture();f.prepare=c->c.body=bytes(value);fail("invalid-response",f::request);
    }
    private static final class BlockingInput extends InputStream {
        final CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
        final ByteArrayInputStream body=new ByteArrayInputStream(bytes(VALID));
        @Override public int read(byte[] out,int offset,int length)throws IOException {
            entered.countDown();try {if(!release.await(5,TimeUnit.SECONDS))throw new IOException("fake-test-timeout");}
            catch(InterruptedException e){Thread.currentThread().interrupt();throw new IOException("fake-interrupted");}
            return body.read(out,offset,length);
        }
        @Override public int read()throws IOException {byte[] value=new byte[1];return read(value,0,1)<0?-1:value[0]&255;}
    }
    public static void main(String[] args)throws Exception {
        test("explicit legacy profile requires deliberate selection",()->{
            try {new WienerNetzeTokenClient(null,u->null,System::nanoTime);throw new AssertionError("Null profile accepted");}
            catch(IllegalArgumentException expected){check("token-profile-unavailable".equals(expected.getMessage()),"Wrong profile failure");}
            check(WienerNetzeTokenClient.documentedLogwienTarget().toExternalForm().equals("https://log.wien/auth/realms/logwien/protocol/openid-connect/token"),"Undocumented target");
        });
        test("form POST only sends credentials to documented logwien target",()->{
            Fixture f=new Fixture();byte[] beforeId=ID.clone(),beforeSecret=SECRET.clone();
            try(WienerNetzeTokenClient.Token token=f.request()){
                check(Arrays.equals(bytes("invented-token-only"),token.accessToken())&&token.expiresInSeconds==300,"Wrong token result");
                check("Token[redacted]".equals(token.toString()),"Token leaked through diagnostic");
            }
            Fake c=f.last();String form=new String(c.captured.toByteArray(),StandardCharsets.US_ASCII);
            check(form.equals("grant_type=client_credentials&client_id=invented-client-only&client_secret=invented-secret-only"),"Wrong form");
            check("POST".equals(c.getRequestMethod())&&c.getDoOutput()&&!c.getInstanceFollowRedirects()&&!c.getUseCaches()&&!c.getAllowUserInteraction(),"Unsafe request defaults");
            check(c.fixedLength()==c.captured.size()&&c.getConnectTimeout()>0&&c.getReadTimeout()>0,"Unbounded request");
            check("application/x-www-form-urlencoded".equals(c.getRequestProperty("Content-Type"))&&"".equals(c.getRequestProperty("Cookie")),"Wrong form header/cookies");
            check(c.getRequestProperty("Authorization")==null&&c.getRequestProperty("x-Gateway-APIKey")==null,"Gateway credentials sent to token endpoint");
            check(Arrays.equals(ID,beforeId)&&Arrays.equals(SECRET,beforeSecret),"Caller-owned inputs changed");
            check(c.disconnects==1&&c.writtenReference!=null,"No cleanup");
            for(byte b:c.writtenReference)check(b==0,"Mutable encoded credential buffer retained");
        });
        test("form encoding protects separators unicode spaces and plus",()->{
            Fixture f=new Fixture();try(WienerNetzeTokenClient.Token ignored=f.client.request(bytes("id&= +ä"),bytes("s&=+ /ü"))){}
            check(new String(f.last().captured.toByteArray(),StandardCharsets.US_ASCII).equals("grant_type=client_credentials&client_id=id%26%3D+%2B%C3%A4&client_secret=s%26%3D%2B+%2F%C3%BC"),"Form injection or bad UTF-8 encoding");
        });
        test("invalid secret input fails before opening connection",()->{
            Fixture f=new Fixture();for(byte[] bad:new byte[][]{null,new byte[0],bytes("secret\r\nX-Test: value"),new byte[]{(byte)0xc3},new byte[4097]})fail("credentials-invalid",()->f.client.request(ID,bad));
            check(f.connections.isEmpty(),"Invalid credentials reached connection factory");
        });
        test("factory cannot substitute gateway LAN or alternate token target",()->{
            final Fake[] connection=new Fake[1];WienerNetzeTokenClient client=new WienerNetzeTokenClient(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,
                u->connection[0]=new Fake(new URL("https://api.wstw.at/invoke/pub.apigateway.oauth2/getAccessToken")),System::nanoTime);
            fail("invalid-endpoint",()->client.request(ID,SECRET));check(connection[0].writes==0&&connection[0].disconnects==1,"Wrong target received credentials");
        });
        test("rejected auth status and redirects never consume response bodies",()->{
            for(int status:new int[]{400,401,403,429,301,302,307,308,500}){
                Fixture f=new Fixture();f.prepare=c->{c.status=status;c.header("Location","http://192.168.1.1/private");};
                String code=status==400||status==401?"credentials-rejected":status==403?"access-not-approved":status==429?"provider-rate-limit":status<400?"redirect-rejected":"provider-unavailable";
                fail(code,f::request);check(f.connections.size()==1&&f.last().reads==0&&f.last().disconnects==1,"Error followed redirect/read body");
            }
        });
        test("malformed token JSON fields expiration duplicate keys and token reject",()->{
            for(String value:Arrays.asList("[]","{}",VALID.replace("\"Bearer\"","\"Basic\""),VALID.replace("300","0"),VALID.replace("300","86401"),VALID.replace("300","1.5"),
                    VALID.replace("300","null"),VALID.replace("300","true"),VALID.replace("invented-token-only",""),VALID.replace("invented-token-only","bad token"),
                    VALID.replace("invented-token-only","bad\\r\\nvalue"),VALID.replace("invented-token-only","bad,value"),
                    VALID.replace("\"expires_in\":300","\"expires_in\":300,\"expires_in\":301"),VALID+"x"))wrongJson(value);
            wrongJson(VALID.replace("invented-token-only",String.join("",Collections.nCopies(4097,"a"))));
        });
        test("token result does not expose mutable retained token and closes safely",()->{
            Fixture f=new Fixture();WienerNetzeTokenClient.Token token=f.request();byte[] copy=token.accessToken();Arrays.fill(copy,(byte)0);
            check(Arrays.equals(bytes("invented-token-only"),token.accessToken()),"Result reference escaped");token.close();token.close();
            try{token.accessToken();throw new AssertionError("Closed token readable");}catch(IllegalStateException expected){check("token-closed".equals(expected.getMessage()),"Wrong closed message");}
        });
        test("response headers reject duplicate mime compression and conflicting length",()->{
            for(int mode=0;mode<5;mode++){
                final int current=mode;Fixture f=new Fixture();f.prepare=c->{
                    if(current==0)c.header("content-type","application/json");
                    if(current==1)c.header("Content-Type","text/html");
                    if(current==2)c.header("Content-Encoding","gzip");
                    if(current==3){c.header("Content-Length","100");c.header("Transfer-Encoding","chunked");}
                    if(current==4)c.header("Content-Type","application/json\r\nX-Private: value");
                };fail("invalid-response",f::request);check(f.last().reads==0,"Invalid headers allowed body");
            }
        });
        test("oversized declared or streamed body fails bounded and disconnects",()->{
            Fixture declared=new Fixture();declared.prepare=c->c.header("Content-Length","32769");fail("response-too-large",declared::request);check(declared.last().reads==0,"Oversized declared body read");
            Fixture streamed=new Fixture();streamed.prepare=c->c.body=new byte[WienerNetzeTokenClient.MAX_RESPONSE_BYTES+100];fail("response-too-large",streamed::request);check(streamed.last().disconnects==1,"Oversized stream retained");
        });
        test("invalid UTF8 wrong length and no-progress streams fail closed",()->{
            Fixture utf8=new Fixture();utf8.prepare=c->c.body=new byte[]{(byte)0xc3,(byte)0x28};fail("invalid-response",utf8::request);
            Fixture length=new Fixture();length.prepare=c->c.header("Content-Length","1");fail("invalid-response",length::request);
            Fixture stalled=new Fixture();stalled.prepare=c->c.input=new InputStream(){public int read(){return 0;}public int read(byte[] v,int o,int l){return 0;}};fail("invalid-response",stalled::request);
        });
        test("expired overall budget rejects a successful late token",()->{
            Fixture f=new Fixture();f.prepare=c->c.beforeStatus=()->f.time.set(25_000_000_000L);fail("provider-timeout",f::request);check(f.last().disconnects==1,"Late token not cleaned up");
        });
        test("transport diagnostics are sanitized without upstream cause",()->{
            WienerNetzeTokenClient client=new WienerNetzeTokenClient(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,u->{throw new IOException("invented-secret-would-leak-here");},System::nanoTime);
            fail("provider-unavailable",()->client.request(ID,SECRET));
        });
        test("typed TLS and LAN policy refusal retain nonretryable categories",()->{
            for(String code:Arrays.asList("tls-rejected","tls-unavailable","private-destination","invalid-dns-response","invalid-endpoint","invalid-response-framing")){
                WienerNetzeTokenClient client=new WienerNetzeTokenClient(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,u->{throw new WienerNetzeSystemConnections.Failure(code);},System::nanoTime);
                String category=code.startsWith("tls-")?"tls-rejected":code.equals("private-destination")||code.equals("invalid-endpoint")?code:"invalid-response";
                fail(category,()->client.request(ID,SECRET));
            }
            WienerNetzeTokenClient tls=new WienerNetzeTokenClient(WienerNetzeTokenClient.Profile.DOCUMENTED_LOGWIEN_CLIENT_CREDENTIALS,u->{throw new javax.net.ssl.SSLHandshakeException("SENSITIVE-UNTRUSTED-DIAGNOSTIC");},System::nanoTime);
            fail("tls-rejected",()->tls.request(ID,SECRET));
        });
        test("cancellation while response blocked rejects late token",()->{
            Fixture f=new Fixture();BlockingInput input=new BlockingInput();f.prepare=c->c.input=input;AtomicReference<Object> outcome=new AtomicReference<>();
            Thread worker=new Thread(()->{try{outcome.set(f.request());}catch(Exception e){outcome.set(e);}});worker.start();check(input.entered.await(5,TimeUnit.SECONDS),"Read never blocked");
            f.client.cancel();input.release.countDown();worker.join(5000);check(!worker.isAlive(),"Cancelled read stuck");
            check(outcome.get() instanceof WienerNetzeTokenClient.Failure&&"request-cancelled".equals(((WienerNetzeTokenClient.Failure)outcome.get()).code()),"Late token escaped cancellation");
        });
        test("concurrent request refused without corrupting in-flight token",()->{
            Fixture f=new Fixture();BlockingInput input=new BlockingInput();f.prepare=c->c.input=input;AtomicReference<Object> outcome=new AtomicReference<>();
            Thread worker=new Thread(()->{try{outcome.set(f.request());}catch(Exception e){outcome.set(e);}});worker.start();check(input.entered.await(5,TimeUnit.SECONDS),"Read never blocked");
            try{fail("request-busy",f::request);}finally{input.release.countDown();}worker.join(5000);
            check(outcome.get() instanceof WienerNetzeTokenClient.Token&&f.connections.size()==1,"Concurrent request changed token");((WienerNetzeTokenClient.Token)outcome.get()).close();
        });
        test("close prevents all later credential operations",()->{
            Fixture f=new Fixture();f.client.close();fail("request-cancelled",f::request);check(f.connections.isEmpty(),"Closed client opened network");
        });
        test("bounded sequential authentication stress always releases connection",()->{
            Fixture f=new Fixture();for(int i=0;i<500;i++)try(WienerNetzeTokenClient.Token token=f.request()){check(token.expiresInSeconds==300,"Stress token mismatch");}
            check(f.connections.size()==500,"Stress count mismatch");for(Fake c:f.connections)check(c.disconnects==1,"Stress resource not released");
        });
        System.out.println("Native token client groups: "+passed);
    }
}
