package at.energieagent.austria;
import java.util.Arrays;
import java.util.Base64;
public final class PilotLoginRecordTest{
 interface Work{void run()throws Exception;}
 static void reject(Work work)throws Exception{try{work.run();throw new AssertionError("accepted invalid login");}catch(PilotLoginRecord.Failure expected){if(!"pilot-login-unavailable".equals(expected.getMessage()))throw new AssertionError();}}
 public static void main(String[] args)throws Exception{
  long now=1796644800000L;String meter="AT0010001010012345678901234567890";
  char[] id="EXAMPLE-client-id".toCharArray(),secret="EXAMPLE-secret-only".toCharArray(),key="EXAMPLE-gateway-key".toCharArray();
  PilotLoginRecord record=new PilotLoginRecord(id,secret,key,meter,now,now+86400000L);Arrays.fill(id,'x');
  String text=record.encode(now);try(PilotLoginRecord copy=PilotLoginRecord.decode(text,now+1)){if(!meter.equals(copy.meter)||!"EXAMPLE-client-id".equals(copy.use(now,(a,b,c)->a)))throw new AssertionError();}
  reject(()->PilotLoginRecord.decode(text,now-1));reject(()->PilotLoginRecord.decode(text,now+86400000L));reject(()->PilotLoginRecord.decode(text+" ",now));
  byte[] bytes=Base64.getDecoder().decode(text);byte[] appended=Arrays.copyOf(bytes,bytes.length+1);reject(()->PilotLoginRecord.decode(Base64.getEncoder().encodeToString(appended),now));
  reject(()->new PilotLoginRecord("bad\nheader".toCharArray(),secret,key,meter,now,now+1));reject(()->new PilotLoginRecord("id".toCharArray(),secret,key,meter,now,now+PilotLoginRecord.WINDOW_MILLIS+1));
  record.close();reject(()->record.encode(now));reject(()->record.use(now,(a,b,c)->a));
  PilotLoginRecord concurrent=new PilotLoginRecord("id".toCharArray(),secret,key,meter,now,now+1);
  reject(()->concurrent.use(now,(a,b,c)->{Thread closing=new Thread(concurrent::close);closing.start();closing.join(1000);if(closing.isAlive())throw new AssertionError("record held across callback");return a;}));
  System.out.println("PASS native individual login boundary: roundtrip, caller isolation, expiry, malformed/trailing data, header safety, close");
 }
}
