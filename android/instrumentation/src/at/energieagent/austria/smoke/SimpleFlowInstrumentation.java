package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.File;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;

/** Real MainActivity and Keystore; camera/OCR and file picker are explicit RAM fixtures.
 * Refuses pre-existing stores. Never accepts or logs real credentials or recovery codes. */
public final class SimpleFlowInstrumentation extends Instrumentation {
    private static final String APP="at.energieagent.austria.test", VERSION="0.17.47-test";
    private static final String CERT="44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8";
    private static final String METER="AT0010001010012345678901234567890", KEY="energie-household-v2";
    private Bundle args;
    private Context target;
    private Activity activity;
    private WebView web;
    private File directory,householdFile;
    private Object householdStore;
    private Class<?> encryptedType;
    private boolean owns,cleaned;
    private int passed;
    private String phase="guard",cipherHash;
    private final StringBuilder log=new StringBuilder();
    private interface Action {void run()throws Exception;}
    @Override public void onCreate(Bundle value){args=value==null?new Bundle():value;start();}
    @Override public void onStart(){
        boolean success=false;String failure=null,failurePhase=null;
        try{
            prepare();
            test("fresh welcome has three simple choices and creates no protected stores",()->{
                launch();welcome();script("document.querySelectorAll('.android-welcome-actions > button').length===3&&!document.querySelector('#android-welcome-advanced').checked&&document.querySelector('#android-welcome-planned').hidden");
                HouseholdV2Smoke.assertAllStoresAbsent(target);
            });
            test("cancelled camera and late camera answer cannot save or populate a review",()->{
                installCamera();click("android-welcome-setup");stage(1);click("local-setup-photo");await("!!document.querySelector('#invoice-choose:not([hidden])')","simple-camera-entry");
                click("invoice-capture");await("document.querySelector('#invoice-status')?.textContent.includes('nichts gespeichert')","simple-camera-cancel");
                script("(()=>{__simpleNative.camera='deferred';return true;})()");click("invoice-capture");await("!!document.querySelector('#invoice-recognizing:not([hidden])')","simple-camera-pending");
                click("invoice-cancel");await("!!document.querySelector('#invoice-choose:not([hidden])')","simple-camera-abort");
                script("(()=>{__simpleNative.deliver(__simpleNative.request);return true;})()");
                script("document.querySelector('#invoice-review').hidden&&__simpleNative.ocr===0");HouseholdV2Smoke.assertAllStoresAbsent(target);
            });
            test("invalid invoice stays unsaved and corrected confirmed setup persists only after keep consent",()->{
                script("(()=>{__simpleNative.camera='ok';return true;})()");click("invoice-capture");await("!!document.querySelector('#invoice-review:not([hidden])')","simple-invoice-review");
                script("document.querySelector('.el-app').getAttribute('data-setup-visible-step')==='2'");
                script("(()=>{const input=document.querySelector('#invoice-meter');input.value='AT123';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#invoice-confirm').click();return document.querySelector('#invoice-save').disabled;})()");HouseholdV2Smoke.assertAllStoresAbsent(target);
                script("(()=>{const input=document.querySelector('#invoice-meter');input.value='"+METER+"';input.dispatchEvent(new Event('input',{bubbles:true}));return !document.querySelector('#invoice-confirm').checked;})()");
                script("(()=>{const operator=document.querySelector('#invoice-operator');operator.value='wienernetze';operator.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#invoice-confirm').click();return !document.querySelector('#invoice-save').disabled;})()");
                click("invoice-save");stage(3);HouseholdV2Smoke.assertAllStoresAbsent(target);
                script("!document.querySelector('#local-first-setup-keep').checked");HouseholdV2Smoke.assertAllStoresAbsent(target);
                click("local-first-setup-keep");click("local-first-setup-remember");stage(0);stored();cipherHash=digest(Files.readAllBytes(householdFile.toPath()));
            });
            test("Activity close and reopen starts at welcome then explicitly resumes confirmed own overview",()->{
                finishActivity();launch();welcome();stored();unchanged();
                click("android-welcome-setup");stage(0);await("!!document.querySelector('#local-panel-overview:not([hidden])')","simple-saved-overview");
                click("local-tab-data");script("document.querySelector('#local-confirmed-meter').textContent.includes('"+METER+"')");unchanged();
                finishActivity();launch();welcome();
            });
            test("wrong code, changed ciphertext and cancelled preview preserve encrypted test household",()->{
                installFile();click("android-welcome-backup");await("!!document.querySelector('#backup-import:not([hidden])')","simple-backup-entry");
                script("(()=>{(async()=>{const f=__simpleNative;const value=JSON.parse(HouseholdHost.read());if(!value.ok)throw Error('fixture-read');const text=EnergyBackupData.pack('household',JSON.parse(value.value),{now:Date.now()});f.code=await EnergyBackupCrypto.createCode();f.wrong=await EnergyBackupCrypto.createCode();f.file=await EnergyBackupCrypto.seal(text,f.code);f.selected=f.file;f.ready=true;})();return true;})()");
                await("__simpleNative.ready===true","simple-backup-fixture-ready");click("backup-file");unlock("__simpleNative.wrong");failedOpen();unchanged();
                click("backup-other-file");script("(()=>{const f=__simpleNative,b=JSON.parse(f.file.slice(13));b.data=(b.data[0]==='A'?'B':'A')+b.data.slice(1);f.selected='EAA-BACKUP-1:'+JSON.stringify(b);return true;})()");click("backup-file");unlock("__simpleNative.code");failedOpen();unchanged();
                click("backup-other-file");script("(()=>{__simpleNative.selected=__simpleNative.file;return true;})()");click("backup-file");unlock("__simpleNative.code");
                await("!!document.querySelector('#backup-review:not([hidden])')&&document.querySelector('#backup-commit').disabled&&!document.querySelector('#backup-confirm').checked","simple-backup-preview");unchanged();click("backup-back");welcome();unchanged();
            });
            success=true;
        }catch(Throwable error){failure=error instanceof HouseholdV2Smoke.FixedFailure?((HouseholdV2Smoke.FixedFailure)error).code:"simple-flow-unavailable";failurePhase=phase;}
        finally{
            finishActivity();
            if(owns)try{cleanup();}catch(Throwable error){success=false;failure="simple-flow-cleanup-failed";}
            Bundle result=new Bundle();result.putString("simpleFlowResult",success?"PASS":"FAIL");result.putInt("passed",passed);result.putString("cleanup",cleaned?"verified":"not-confirmed");
            result.putString("stream",log.toString());result.putString("coverage","Actual MainActivity, bundled views, WebCrypto and native encrypted v2 store. Camera/OCR and file selection are RAM-only fixture substitutions. Activity recreation is not a process or OS reboot. Only freshly created synthetic data; no legacy profile, real credentials, provider, cloud, SAF or touch-input claim. No recovery codes or profile contents enter results.");
            if(!success){result.putString("failureCode",failure==null?"simple-flow-unavailable":failure);result.putString("failurePhase",failurePhase==null?phase:failurePhase);}
            finish(success?Activity.RESULT_OK:Activity.RESULT_CANCELED,result);
        }
    }
    private void prepare()throws Exception{
        check("yes".equals(args.getString("confirmDisposable"))&&VERSION.equals(args.getString("expectedVersion")),"simple-explicit-disposable-version-required");
        check(Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"),"simple-emulator-required");target=getTargetContext();check(target!=null&&APP.equals(target.getPackageName()),"simple-target-package");
        PackageInfo info=target.getPackageManager().getPackageInfo(APP,PackageManager.GET_SIGNATURES);check(VERSION.equals(info.versionName)&&(Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode)==17047,"simple-installed-version");
        check(info.signatures!=null&&info.signatures.length==1&&CERT.equals(digest(info.signatures[0].toByteArray())),"simple-test-certificate");
        HouseholdV2Smoke.assertAllStoresAbsent(target);directory=target.getNoBackupFilesDir().getCanonicalFile();householdFile=new File(directory,"household-v2.enc");
        Class<?> type=target.getClassLoader().loadClass("at.energieagent.austria.HouseholdStorage");encryptedType=target.getClassLoader().loadClass("at.energieagent.austria.EncryptedStore");householdStore=invoke(method(type,"open",Context.class),null,target);
        owns=true;
    }
    private void installCamera()throws Exception{
        script("(()=>{const f=globalThis.__simpleNative={camera:'cancelled',request:null,ocr:0};f.deliver=(request,status='ok')=>dispatchEvent(new CustomEvent('eaa-invoice-image',{detail:{requestId:request,status,...(status==='ok'?{dataURL:'data:image/jpeg;base64,'+btoa(String.fromCharCode(255,216,255,1,2,255,217))}:{})}}));globalThis.InvoiceHost={requestImage(mode,id){f.request=id;if(f.camera!=='deferred')queueMicrotask(()=>f.deliver(id,f.camera));},cancelImage(){}};globalThis.EnergyInvoiceOcr=Object.freeze({async recognize(){f.ocr++;return{text:'Netzbetreiber: Wiener Netze\\nStrom Zählpunkt: "+METER+"',confidence:.99};}});return true;})()");
    }
    private void installFile()throws Exception{
        script("(()=>{const f=globalThis.__simpleNative={ready:false};const original=EnergyBackupPlatform;globalThis.EnergyBackupPlatform={...original,files:{open:async()=>f.selected,save:async()=>({saved:false,cancelled:true})}};return true;})()");
    }
    private void unlock(String expression)throws Exception{await("!!document.querySelector('#backup-unlock:not([hidden])')","simple-backup-unlock");script("(()=>{const input=document.querySelector('#backup-unlock-code');input.value="+expression+";input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#backup-open').click();return true;})()");}
    private void failedOpen()throws Exception{await("document.querySelector('#backup-status')?.textContent.includes('nicht geöffnet')&&document.querySelector('#backup-review').hidden","simple-backup-reject");}
    private void stored()throws Exception{
        Object raw=invoke(method(encryptedType,"read"),householdStore);check(raw instanceof String,"simple-saved-record");JSONObject value=new JSONObject((String)raw);check(METER.equals(value.getJSONObject("invoiceSetup").getString("meterId"))&&"wienernetze".equals(value.getJSONObject("invoiceSetup").getString("operatorId")),"simple-saved-setup");
        KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);java.security.Key key=keys.getKey(KEY,null);check(key!=null&&key.getEncoded()==null,"simple-nonexportable-key");
        byte[] ciphertext=Files.readAllBytes(householdFile.toPath());check(!new String(ciphertext,StandardCharsets.ISO_8859_1).contains(METER),"simple-plaintext-cipher");
        for(String name:new String[]{"household-v1.enc","invoice-setup-v1.enc","wienernetze-example-access-v1.enc","example-consumption-history-v1.enc"})for(String suffix:new String[]{"",".bak",".new"})check(!new File(directory,name+suffix).exists(),"simple-unrelated-store-created");
    }
    private void unchanged()throws Exception{stored();check(cipherHash.equals(digest(Files.readAllBytes(householdFile.toPath()))),"simple-saved-record-changed");}
    private void cleanup()throws Exception{invoke(method(encryptedType,"remove"),householdStore);HouseholdV2Smoke.assertAllStoresAbsent(target);cleaned=true;owns=false;}
    private void launch()throws Exception{
        check(activity==null,"simple-activity-open");Intent intent=new Intent(Intent.ACTION_MAIN).setClassName(APP,"at.energieagent.austria.MainActivity").addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);activity=startActivitySync(intent);check(activity!=null,"simple-activity-start");
        AtomicReference<Throwable> failed=new AtomicReference<>();runOnMainSync(()->{try{Field field=activity.getClass().getDeclaredField("web");field.setAccessible(true);web=(WebView)field.get(activity);WebSettings s=web.getSettings();check(s.getJavaScriptEnabled()&&s.getBlockNetworkLoads()&&!s.getAllowFileAccess()&&!s.getAllowContentAccess()&&!s.getDomStorageEnabled()&&!s.getDatabaseEnabled()&&(activity.getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0,"simple-webview-isolation");}catch(Throwable e){failed.set(e);}});check(failed.get()==null,"simple-webview-inspection");
        await("document.readyState==='complete'&&location.href==='https://appassets.androidplatform.net/day.html'&&typeof EnergyBackupCrypto==='object'","simple-document-ready");
    }
    private void welcome()throws Exception{await("!!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#local-navigation')","simple-welcome");}
    private void stage(int number)throws Exception{await("document.querySelector('.el-app')?.getAttribute('data-setup-stage')==='"+number+"'&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false'","simple-stage-"+number);}
    private void click(String id)throws Exception{script("(()=>{const e=document.getElementById("+JSONObject.quote(id)+");if(!e||e.disabled||e.hidden)return false;e.click();return true;})()");}
    private void script(String js)throws Exception{check("true".equals(evaluate(js)),"simple-js-contract");}
    private String evaluate(String js)throws Exception{CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();runOnMainSync(()->web.evaluateJavascript(js,v->{result.set(v);done.countDown();}));check(done.await(10,TimeUnit.SECONDS),"simple-js-timeout");return result.get();}
    private void await(String js,String error)throws Exception{long until=SystemClock.uptimeMillis()+15000;while(SystemClock.uptimeMillis()<until){if("true".equals(evaluate("(()=>{try{return !!("+js+");}catch(e){return false;}})()")))return;Thread.sleep(50);}throw new HouseholdV2Smoke.FixedFailure(error);}
    private void finishActivity(){if(activity==null)return;Activity closing=activity;runOnMainSync(closing::finish);waitForIdleSync();activity=null;web=null;}
    private void test(String description,Action action)throws Exception{phase=description;action.run();passed++;log.append("PASS ").append(description).append('\n');}
    private static Method method(Class<?> type,String name,Class<?>...params)throws Exception{Method m=type.getDeclaredMethod(name,params);m.setAccessible(true);return m;}
    private static Object invoke(Method method,Object owner,Object...args)throws Exception{try{return method.invoke(owner,args);}catch(InvocationTargetException e){Throwable cause=e.getCause();if(cause instanceof Exception)throw(Exception)cause;throw e;}}
    private static String digest(byte[] bytes)throws Exception{StringBuilder out=new StringBuilder();for(byte b:MessageDigest.getInstance("SHA-256").digest(bytes))out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return out.toString();}
    private static void check(boolean value,String code){if(!value)throw new HouseholdV2Smoke.FixedFailure(code);}
}
