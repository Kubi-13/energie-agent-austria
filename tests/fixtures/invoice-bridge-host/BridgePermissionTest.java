package at.energieagent.austria;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.pm.PackageManager;
import android.webkit.WebView;
import java.lang.reflect.Field;
import java.lang.reflect.Method;

/** Host-only state sequences against the unmodified production bridge methods. */
public final class BridgePermissionTest {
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
        void request(String mode,String id)throws Exception{bridge.requestImage(mode,id);}
        void choose()throws Exception{((AlertDialog)get(bridge,"dialog")).positive();}
        void begin(String mode)throws Exception{Method m=InvoiceImagesBridge.class.getDeclaredMethod("begin",String.class);m.setAccessible(true);m.invoke(bridge,mode);}
        void grant(){activity.granted=true;bridge.permissionResult(InvoiceImagesBridge.PERMISSION,new int[]{PackageManager.PERMISSION_GRANTED});}
        int waiting()throws Exception{return (Integer)get(bridge,"awaitingResult");}
        boolean permissionWaiting()throws Exception{return (Boolean)get(bridge,"awaitingPermission");}
        Object pending()throws Exception{return get(bridge,"pending");}
        Object ticket()throws Exception{return get(bridge,"capture");}
        @Override public void close(){bridge.close();}
    }
    public static void main(String[] args) {
        test("single requested grant launches exactly one camera",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();check(c.activity.permissionRequests==1&&c.permissionWaiting(),"one permission request");c.grant();
            check(c.activity.starts.size()==1&&c.waiting()==InvoiceImagesBridge.CAMERA,"one camera waiting");check(ID.equals(c.pending())&&c.ticket()!=null,"request and ticket retained");
        }});
        test("duplicate granted callback cannot cancel first live camera",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();c.grant();Object ticket=c.ticket();int events=c.web.events.size();c.grant();
            check(c.activity.starts.size()==1,"no second start");check(c.waiting()==InvoiceImagesBridge.CAMERA,"live camera request code preserved");check(ID.equals(c.pending())&&c.ticket()==ticket,"live request and original handoff preserved");check(c.web.events.size()==events,"no fabricated error event");
        }});
        test("unsolicited grant cannot replace a file-choice dialog",()->{try(Case c=new Case()){
            c.request("file",ID);Object dialog=get(c.bridge,"dialog");c.grant();check(c.activity.starts.isEmpty(),"no camera without pending permission");check(get(c.bridge,"dialog")==dialog&&ID.equals(c.pending()),"original file dialog retained");
        }});
        test("duplicate grant cannot replace a live local file picker",()->{try(Case c=new Case()){
            c.request("file",ID);c.choose();check(c.waiting()==InvoiceImagesBridge.PICK,"picker waiting");c.grant();
            check(c.activity.starts.size()==1&&c.waiting()==InvoiceImagesBridge.PICK,"picker stays sole external request");check(c.ticket()==null,"no camera handoff created");
        }});
        test("cancelled permission request ignores its late grant",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();c.bridge.cancelImage(ID);check(c.pending()==null,"cancelled request cleared");c.grant();check(c.activity.starts.isEmpty()&&!c.permissionWaiting(),"late reply acknowledged without launch");
        }});
        test("cancel then acknowledged reply then new file request rejects duplicate reply",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();c.bridge.cancelImage(ID);c.grant();c.request("file",NEXT);c.choose();c.grant();
            check(c.activity.starts.size()==1&&c.waiting()==InvoiceImagesBridge.PICK&&NEXT.equals(c.pending()),"new file request not replaced by old duplicate grant");
        }});
        test("unrelated permission code is not consumed",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();check(!c.bridge.permissionResult(10,new int[]{0}),"wrong code unhandled");check(c.permissionWaiting()&&c.activity.starts.isEmpty(),"permission owner unchanged");
        }});
        test("null permission result falls back without exception or camera",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();check(c.bridge.permissionResult(InvoiceImagesBridge.PERMISSION,null),"own result consumed");check(!c.permissionWaiting()&&c.activity.starts.isEmpty(),"no camera from missing result");check(get(c.bridge,"dialog")!=null&&ID.equals(c.pending()),"safe file-choice fallback retained");
        }});
        test("empty denial result offers only file fallback",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();c.bridge.permissionResult(InvoiceImagesBridge.PERMISSION,new int[0]);
            check(!c.permissionWaiting()&&c.activity.starts.isEmpty()&&get(c.bridge,"dialog")!=null,"fallback without launch");
        }});
        test("repeat begin cannot invalidate an already launched camera",()->{try(Case c=new Case()){
            c.activity.granted=true;c.request("camera",ID);c.choose();Object ticket=c.ticket();c.begin("camera");
            check(c.activity.starts.size()==1&&c.waiting()==InvoiceImagesBridge.CAMERA&&c.ticket()==ticket&&ID.equals(c.pending()),"live camera request retained");
        }});
        test("repeat begin while permission prompt waits cannot request twice",()->{try(Case c=new Case()){
            c.request("camera",ID);c.choose();c.begin("camera");check(c.activity.permissionRequests==1&&c.permissionWaiting(),"single permission request");
        }});
        test("closed bridge cannot launch from a pending permission reply",()->{
            Case c=new Case();try{c.request("camera",ID);c.choose();c.bridge.close();c.grant();check(c.activity.starts.isEmpty(),"closed bridge not launched");}finally{c.close();}
        });
        System.out.println("BridgePermissionTest: "+(total-failures)+"/"+total+" passed; Android fakes only, no device or OS permissions.");
        if(failures!=0)System.exit(1);
    }
}
