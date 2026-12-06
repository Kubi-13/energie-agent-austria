package at.energieagent.austria;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Host-only state sequences using the actual production bridge/capture classes.
 * No camera, Android dispatch, image decoding, profile or provider I/O occurs.
 */
public final class BridgeRetryTest {
    private static final String ID="11111111111111111111111111111111", NEXT="22222222222222222222222222222222";
    private static int total, failures;
    interface Test { void run() throws Exception; }
    static void test(String name,Test test) {
        total++;
        try {test.run();System.out.println("PASS "+name);}
        catch(Throwable e){failures++;while(e.getCause()!=null)e=e.getCause();System.out.println("FAIL "+name+": "+e.getClass().getSimpleName()+" "+e.getMessage());}
    }
    static void check(boolean value,String reason) {if(!value)throw new AssertionError(reason);}
    static Object get(Object target,String name)throws Exception{Field f=target.getClass().getDeclaredField(name);f.setAccessible(true);return f.get(target);}
    static final class Case implements AutoCloseable {
        final Activity activity=new Activity();final WebView web=new WebView();final InvoiceImagesBridge bridge=new InvoiceImagesBridge(activity,web);
        Case(){activity.granted=true;}
        void camera(boolean meter)throws Exception{
            if(meter)bridge.requestMeterImage("camera",ID);else bridge.requestImage("camera",ID);
            choose();
        }
        void choose()throws Exception{((AlertDialog)get(bridge,"dialog")).positive();}
        int waiting()throws Exception{return (Integer)get(bridge,"awaitingResult");}
        Object pending()throws Exception{return get(bridge,"pending");}
        long generation()throws Exception{return (Long)get(bridge,"generation");}
        InvoiceCapture.Ticket ticket()throws Exception{return (InvoiceCapture.Ticket)get(bridge,"capture");}
        Intent last(){return activity.intents.get(activity.intents.size()-1);}
        Intent retryData(InvoiceCapture.Ticket t){return new Intent().putExtra(InvoiceCameraActivity.CAPTURE_TOKEN,t.token);}
        void retry()throws Exception{
            InvoiceCapture.Ticket old=ticket();int code=waiting();
            // The outgoing native Activity closes its single-use handoff first.
            InvoiceCapture.PROCESS.cancel(old);
            check(bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,retryData(old)),"own result not consumed");
        }
        @Override public void close(){bridge.close();}
    }
    public static void main(String[] args) {
        test("retry uses fresh ticket and unused request code",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();int first=c.waiting();
            check(InvoiceCapture.PROCESS.attach(old.token)==old,"initial native attach");c.retry();
            InvoiceCapture.Ticket next=c.ticket();
            check(next!=null&&next!=old&&!next.token.equals(old.token),"old ticket reused");
            check(first==InvoiceImagesBridge.CAMERA&&c.waiting()==InvoiceImagesBridge.CAMERA_RETRY_FIRST,"retry code reused");
            check(c.activity.starts.size()==2&&c.last().type==InvoiceCameraActivity.class,"new private camera not launched");
            check(next.token.equals(c.last().getStringExtra(InvoiceCameraActivity.CAPTURE_TOKEN)),"new Intent not bound to new handoff");
        }});
        test("retry keeps same logical request generation and pending ID",()->{try(Case c=new Case()){
            c.camera(false);long generation=c.generation();int events=c.web.events.size();Object deadline=get(c.bridge,"readDeadline");c.retry();
            check(ID.equals(c.pending())&&c.generation()==generation,"logical request replaced");
            check(get(c.bridge,"readDeadline")==deadline,"new unbounded processing owner created");
            check(c.web.events.size()==events,"retry falsely completed Web request");
        }});
        test("invoice retry preserves invoice purpose",()->{try(Case c=new Case()){
            c.camera(false);check(!c.last().getBooleanExtra(InvoiceCameraActivity.METER_PURPOSE,true),"initial purpose missing");c.retry();
            check(!c.last().getBooleanExtra(InvoiceCameraActivity.METER_PURPOSE,true),"invoice turned into meter capture");
        }});
        test("meter retry preserves meter purpose",()->{try(Case c=new Case()){
            c.camera(true);check(c.last().getBooleanExtra(InvoiceCameraActivity.METER_PURPOSE,false),"initial meter purpose missing");c.retry();
            check(c.last().getBooleanExtra(InvoiceCameraActivity.METER_PURPOSE,false),"meter turned into invoice capture");
        }});
        test("old camera attach and late bytes cannot enter retry",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();check(InvoiceCapture.PROCESS.attach(old.token)==old,"attach");c.retry();InvoiceCapture.Ticket next=c.ticket();
            check(InvoiceCapture.PROCESS.attach(old.token)==null&&!InvoiceCapture.PROCESS.offer(old,new byte[]{1,2,3}),"late old image accepted");
            check(InvoiceCapture.PROCESS.take(old)==null,"old bytes returned");
            check(InvoiceCapture.PROCESS.attach(next.token)==next,"new owner cannot attach");byte[] fresh={4,5,6};
            check(InvoiceCapture.PROCESS.offer(next,fresh)&&InvoiceCapture.PROCESS.take(next)==fresh,"new owner handoff failed");
        }});
        test("old cancel cannot revoke retry owner",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();c.retry();InvoiceCapture.Ticket next=c.ticket();
            check(InvoiceCapture.PROCESS.attach(next.token)==next,"new attach");InvoiceCapture.PROCESS.cancel(old);
            check(InvoiceCapture.PROCESS.offer(next,new byte[]{3,4}),"old cancellation revoked new owner");
        }});
        test("retry clears staged old bytes before replacing owner",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();check(InvoiceCapture.PROCESS.attach(old.token)==old,"old attach");byte[] bytes={7,8,9};
            check(InvoiceCapture.PROCESS.offer(old,bytes),"staged fixture");
            c.bridge.activityResult(c.waiting(),InvoiceCameraActivity.RESULT_RETRY,c.retryData(old));
            check(Arrays.equals(bytes,new byte[3])&&c.ticket()!=old,"old payload retained on retry");
        }});
        test("duplicate old retry does not mutate live new attempt",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();int code=c.waiting();Intent data=c.retryData(old);c.retry();
            InvoiceCapture.Ticket next=c.ticket();int nextCode=c.waiting(),events=c.web.events.size();
            check(c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,data),"old own code not consumed");
            check(c.activity.starts.size()==2&&c.ticket()==next&&c.waiting()==nextCode&&ID.equals(c.pending()),"duplicate retry corrupted new owner");
            check(c.web.events.size()==events,"duplicate retry emitted result");
        }});
        test("old canceled result cannot cancel new attempt",()->{try(Case c=new Case()){
            c.camera(false);int oldCode=c.waiting();c.retry();InvoiceCapture.Ticket next=c.ticket();int newCode=c.waiting();
            check(c.bridge.activityResult(oldCode,Activity.RESULT_CANCELED,null),"own stale cancel not consumed");
            check(c.ticket()==next&&c.waiting()==newCode&&ID.equals(c.pending()),"old cancellation applied to new attempt");
        }});
        test("old successful result cannot process new attempt",()->{try(Case c=new Case()){
            c.camera(false);int oldCode=c.waiting();c.retry();InvoiceCapture.Ticket next=c.ticket();int newCode=c.waiting(),events=c.web.events.size();
            check(c.bridge.activityResult(oldCode,Activity.RESULT_OK,null),"own stale success not consumed");
            check(c.ticket()==next&&c.waiting()==newCode&&c.web.events.size()==events,"stale success consumed new photo");
        }});
        test("unrelated request code is not consumed",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket owner=c.ticket();int code=c.waiting();
            check(!c.bridge.activityResult(91,InvoiceCameraActivity.RESULT_RETRY,c.retryData(owner)),"foreign code consumed");
            check(c.ticket()==owner&&c.waiting()==code&&c.activity.starts.size()==1,"foreign result mutated camera");
        }});
        test("file picker retry marker cannot launch camera",()->{try(Case c=new Case()){
            c.bridge.requestImage("file",ID);c.choose();
            c.bridge.activityResult(InvoiceImagesBridge.PICK,InvoiceCameraActivity.RESULT_RETRY,new Intent());
            check(c.activity.starts.size()==1&&c.ticket()==null,"picker result escalated into camera");
        }});
        test("current retry without token cannot mutate legitimate owner",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket owner=c.ticket();int code=c.waiting();long generation=c.generation();
            c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,new Intent());
            check(c.activity.starts.size()==1&&c.ticket()==owner&&ID.equals(c.pending())&&c.waiting()==code&&c.generation()==generation,"missing token changed legitimate owner");
        }});
        test("current retry with another token cannot mutate legitimate owner",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket owner=c.ticket();int code=c.waiting();long generation=c.generation();
            c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,new Intent().putExtra(InvoiceCameraActivity.CAPTURE_TOKEN,"unrelated-invented-token"));
            check(c.activity.starts.size()==1&&c.ticket()==owner&&ID.equals(c.pending())&&c.waiting()==code&&c.generation()==generation,"wrong owner token changed legitimate owner");
        }});
        test("current retry with null result cannot mutate legitimate owner",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket owner=c.ticket();int code=c.waiting();long generation=c.generation();
            c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,null);
            check(c.activity.starts.size()==1&&c.ticket()==owner&&ID.equals(c.pending())&&c.waiting()==code&&c.generation()==generation,"null retry changed legitimate owner");
        }});
        test("cancelled logical request cannot restart from late retry",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();int code=c.waiting();c.bridge.cancelImage(ID);
            c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,c.retryData(old));
            check(c.activity.starts.size()==1&&c.ticket()==null&&c.pending()==null,"cancelled request revived");
        }});
        test("closed bridge cannot restart from late retry",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();int code=c.waiting();c.bridge.close();
            c.bridge.activityResult(code,InvoiceCameraActivity.RESULT_RETRY,c.retryData(old));
            check(c.activity.starts.size()==1&&c.ticket()==null&&c.pending()==null,"closed bridge revived");
        }});
        test("cancel while retry result is in flight acknowledges slot then permits fresh request",()->{try(Case c=new Case()){
            c.camera(false);InvoiceCapture.Ticket old=c.ticket();int oldCode=c.waiting();Intent retry=c.retryData(old);
            InvoiceCapture.PROCESS.cancel(old);c.bridge.cancelImage(ID);
            check(c.pending()==null&&c.ticket()==null&&c.waiting()==oldCode,"cancelled external slot should await acknowledgement");
            c.bridge.activityResult(oldCode,InvoiceCameraActivity.RESULT_RETRY,retry);
            check(c.waiting()==0&&c.activity.starts.size()==1,"late retry failed to release cancelled slot or restarted camera");
            c.bridge.requestImage("camera",NEXT);c.choose();InvoiceCapture.Ticket fresh=c.ticket();int freshCode=c.waiting();
            check(fresh!=null&&fresh!=old&&NEXT.equals(c.pending())&&freshCode!=oldCode,"next logical request could not begin");
            c.bridge.activityResult(oldCode,InvoiceCameraActivity.RESULT_RETRY,retry);
            check(c.ticket()==fresh&&c.waiting()==freshCode&&c.activity.starts.size()==2,"duplicated old acknowledgement damaged new request");
        }});
        test("launch refusal clears new ticket and permits later request",()->{try(Case c=new Case()){
            c.camera(false);c.activity.failNextStart=true;c.retry();
            check(c.ticket()==null&&c.pending()==null&&c.waiting()==0,"failed launch retained live owner");
            c.bridge.requestImage("camera",NEXT);c.choose();
            check(c.ticket()!=null&&NEXT.equals(c.pending())&&c.activity.starts.size()==2,"failed launch left handoff busy");
        }});
        test("request codes stay unique across logical requests",()->{try(Case c=new Case()){
            c.camera(false);int first=c.waiting();c.bridge.activityResult(first,Activity.RESULT_CANCELED,null);
            c.bridge.requestImage("camera",NEXT);c.choose();int next=c.waiting();InvoiceCapture.Ticket owner=c.ticket();
            c.bridge.activityResult(first,InvoiceCameraActivity.RESULT_RETRY,new Intent());
            check(next!=first&&c.waiting()==next&&c.ticket()==owner&&NEXT.equals(c.pending()),"new logical request reused old callback code");
        }});
        test("new attempt OK consumes one synthetic handoff and clears bytes",()->{try(Case c=new Case()){
            c.camera(false);c.retry();InvoiceCapture.Ticket owner=c.ticket();int code=c.waiting();
            check(InvoiceCapture.PROCESS.attach(owner.token)==owner,"retry native attach");byte[] invented={4,5,6};
            check(InvoiceCapture.PROCESS.offer(owner,invented),"synthetic handoff offer");
            check(c.bridge.activityResult(code,Activity.RESULT_OK,null),"new code success not consumed");
            long end=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(5);
            while(c.web.events.stream().noneMatch(s->s.contains("status=ok"))&&System.nanoTime()<end)Thread.sleep(5);
            check(c.web.events.stream().filter(s->s.contains("status=ok")).count()==1,"exactly one successful handoff expected");
            check(c.pending()==null&&c.ticket()==null&&c.waiting()==0,"success retained ownership");
            check(Arrays.equals(invented,new byte[3]),"consumed image buffer not cleared");
            int events=c.web.events.size();c.bridge.activityResult(code,Activity.RESULT_OK,null);
            check(c.web.events.size()==events&&c.activity.starts.size()==2,"duplicate success delivered twice");
        }});
        test("new attempt Cancel clears the retried logical request",()->{try(Case c=new Case()){
            c.camera(false);c.retry();InvoiceCapture.Ticket owner=c.ticket();
            check(c.bridge.activityResult(c.waiting(),Activity.RESULT_CANCELED,null),"new code cancel not consumed");
            check(c.pending()==null&&c.ticket()==null&&c.waiting()==0,"retry cancellation stuck");
            check(InvoiceCapture.PROCESS.attach(owner.token)==null,"cancelled retry ticket survived");
            check(c.web.events.stream().filter(s->s.contains("status=cancelled")).count()==1,"cancellation not emitted once");
        }});
        test("retry rechecks revoked permission before another camera launch",()->{try(Case c=new Case()){
            c.camera(false);int oldCode=c.waiting();c.activity.granted=false;c.retry();
            check(c.activity.starts.size()==1&&c.ticket()==null&&c.waiting()==0,"camera launched without permission");
            check(c.activity.permissionRequests==1&&(Boolean)get(c.bridge,"awaitingPermission")&&ID.equals(c.pending()),"permission owner missing");
            c.bridge.activityResult(oldCode,Activity.RESULT_CANCELED,null);
            check((Boolean)get(c.bridge,"awaitingPermission")&&ID.equals(c.pending()),"stale cancel broke permission retry");
            c.activity.granted=true;c.bridge.permissionResult(InvoiceImagesBridge.PERMISSION,new int[]{0});
            check(c.activity.starts.size()==2&&c.ticket()!=null&&c.waiting()==InvoiceImagesBridge.CAMERA_RETRY_FIRST,"permission reply did not launch fresh retry");
        }});
        test("camera attempt range excludes backup PDF picker and permission codes",()->{
            Set<Integer> codes=new HashSet<>();codes.add(InvoiceImagesBridge.CAMERA);
            for(int i=0;i<InvoiceImagesBridge.CAMERA_ATTEMPT_LIMIT-1;i++)codes.add(InvoiceImagesBridge.CAMERA_RETRY_FIRST+i);
            check(codes.size()==256,"attempt range has duplicates");
            for(int code:codes)check(InvoiceImagesBridge.isCameraRequestCode(code),"own allocated camera code not routed");
            for(int other:new int[]{InvoiceImagesBridge.PICK,InvoiceImagesBridge.PERMISSION,7411,7412,7461,InvoiceImagesBridge.CAMERA_RETRY_FIRST-1,InvoiceImagesBridge.CAMERA_RETRY_FIRST+InvoiceImagesBridge.CAMERA_ATTEMPT_LIMIT-1}){
                check(!codes.contains(other)&&!InvoiceImagesBridge.isCameraRequestCode(other),"noncamera or exhausted code routed as camera: "+other);
            }
        });
        test("bounded attempt codes never wrap and late result cannot revive",()->{try(Case c=new Case()){
            c.camera(false);Set<Integer> codes=new HashSet<>();
            for(int i=1;i<=InvoiceImagesBridge.CAMERA_ATTEMPT_LIMIT;i++){
                check(codes.add(c.waiting()),"request code reused");
                check(c.ticket()!=null,"early attempt refusal");
                if(i<InvoiceImagesBridge.CAMERA_ATTEMPT_LIMIT)c.retry();
            }
            check(c.activity.starts.size()==256&&codes.size()==256,"unexpected attempt budget");
            InvoiceCapture.Ticket last=c.ticket();int lastCode=c.waiting();c.retry();
            check(c.activity.starts.size()==256&&c.ticket()==null&&c.pending()==null&&c.waiting()==0,"attempt code wrapped or request stuck");
            c.bridge.activityResult(lastCode,InvoiceCameraActivity.RESULT_RETRY,c.retryData(last));
            check(c.activity.starts.size()==256&&c.ticket()==null,"late capped result revived capture");
        }});
        System.out.println("BridgeRetryTest: "+(total-failures)+"/"+total+" passed; Android fakes only, no device, camera pixels or profile I/O.");
        if(failures!=0)System.exit(1);
    }
}
