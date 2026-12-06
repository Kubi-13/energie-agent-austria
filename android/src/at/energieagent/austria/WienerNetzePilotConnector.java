package at.energieagent.austria;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/** Trusted native integration seam, intentionally not a JavascriptInterface.
 * One immutable confirmed meter and one vault lease bind every request. This
 * revision exposes only package-private simulation construction. It neither
 * installs credentials nor upgrades a demo into an authorized real account. */
final class WienerNetzePilotConnector implements WienerNetzeSession.Transport, AutoCloseable {
    private final WienerNetzePilotVault vault;
    private final WienerNetzePilotVault.Lease lease;
    private final String meter;
    private final WienerNetzeHttpsTransport.ConnectionFactory connections;
    private final WienerNetzeHttpsTransport.Clock clock;
    private final Object lock=new Object();
    private volatile long generation;
    private volatile boolean closed;
    private boolean busy;
    private WienerNetzeHttpsTransport active;

    private WienerNetzePilotConnector(WienerNetzePilotVault vault,WienerNetzePilotVault.Lease lease,
            String meter,WienerNetzeHttpsTransport.ConnectionFactory connections,WienerNetzeHttpsTransport.Clock clock) {
        if(vault==null||lease==null||meter==null||!meter.matches("AT[0-9A-Z]{31}")||connections==null||clock==null)
            throw new IllegalArgumentException("pilot-dependency-missing");
        this.vault=vault;this.lease=lease;this.meter=meter;this.connections=connections;this.clock=clock;
    }
    static WienerNetzePilotConnector simulation(WienerNetzePilotVault vault,WienerNetzePilotVault.Lease lease,
            String meter,WienerNetzeHttpsTransport.ConnectionFactory connections,WienerNetzeHttpsTransport.Clock clock)
            throws WienerNetzePilotVault.Failure {
        // Verify the exact confirmation independently; an A lease cannot be relabelled B.
        WienerNetzePilotVault.Lease bound=vault.lease(meter);vault.assertCurrent(lease);
        // Both capabilities are validated by the vault against its one current record.
        vault.assertCurrent(bound);
        return new WienerNetzePilotConnector(vault,lease,meter,connections,clock);
    }
    static WienerNetzePilotConnector production() {
        throw new IllegalStateException("api-approval-required");
    }
    private boolean current(long expected){
        if(closed||generation!=expected)return false;
        try{vault.assertCurrent(lease);return !closed&&generation==expected;}
        catch(WienerNetzePilotVault.Failure e){return false;}
    }
    private Object request(String selected,LocalDate day,boolean listing)throws Exception{
        if(!listing&&!meter.equals(selected))throw new IllegalArgumentException("meter-scope-mismatch");
        final long expected;
        synchronized(lock){if(closed)throw new IllegalStateException("request-cancelled");if(busy)throw new IllegalStateException("request-busy");busy=true;expected=generation;}
        try{return vault.use(lease,secrets->{
            if(!current(expected))throw new IllegalStateException("request-cancelled");
            final String token=new String(secrets.accessToken(),StandardCharsets.US_ASCII);
            final String key=new String(secrets.apiKey(),StandardCharsets.US_ASCII);
            WienerNetzeHttpsTransport.Credentials access=new WienerNetzeHttpsTransport.Credentials(){
                public String accessToken(){return token;}public String apiKey(){return key;}
                public boolean valid(){return current(expected);}
            };
            WienerNetzeHttpsTransport transport=new WienerNetzeHttpsTransport(connections,new WienerNetzeJsonDecoder(),access,clock);
            synchronized(lock){if(!current(expected))throw new IllegalStateException("request-cancelled");active=transport;}
            try{Object result=listing?transport.meters():transport.values(selected,day);
                if(!current(expected))throw new IllegalStateException("request-cancelled");return result;
            }finally{transport.cancel();synchronized(lock){if(active==transport)active=null;}}
        });}finally{synchronized(lock){busy=false;}}
    }
    @Override public Object meters()throws Exception{return request(meter,null,true);}
    @Override public Object values(String selected,LocalDate day)throws Exception{return request(selected,day,false);}
    @Override public void cancel(){
        WienerNetzeHttpsTransport transport;
        synchronized(lock){if(generation<Long.MAX_VALUE)generation++;transport=active;}
        if(transport!=null)transport.cancel();
    }
    @Override public void close(){synchronized(lock){closed=true;}cancel();}
}
