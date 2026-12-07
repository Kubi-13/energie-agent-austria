package at.energieagent.austria.pilotaudit;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
import android.security.keystore.KeyInfo;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.TextView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.Cipher;
import javax.crypto.AEADBadTagException;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Only this fixture's invented login and fixed history profile may be touched.
 * No provider, real credential, account collection, external storage or network.
 * A seeded follow-up requires the exact ownership token and ciphertext hashes.
 * Actual process restart/reboot is performed separately by the operator. */
public final class PilotStorageInstrumentation extends Instrumentation {
    private static final String TARGET="at.energieagent.austria.pilot",AUDIT=TARGET+".audit";
    private static final String SIGNER="44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8";
    private static final String PROFILE="f17a0000000000000000000000000001",DEFAULT_PROFILE="00000000000000000000000000000001";
    private static final String METER="AT0010001010012345678901234567890",OTHER="AT0010001010012345678901234567891";
    private static final String ID="EAA-AUDIT-CLIENT-ID",SECRET="EAA-AUDIT-CLIENT-SECRET",KEY="EAA-AUDIT-GATEWAY-KEY";
    private static final String LOGIN_FILE="wienernetze-individual-login-v1.enc",LOGIN_KEY="energie-wienernetze-pilot-individual-login-v1";
    private static final String HISTORY_FILE="wienernetze-pilot-history-v1-"+PROFILE+".enc",HISTORY_KEY="energie-wn-pilot-history-v1-"+PROFILE;
    private static final String MARKER="eaa-pilot-audit-ownership-v1.json";
    private static final String[] SUFFIXES={"",".bak",".new"};
    private Context target;private ClassLoader loader;private Bundle args;
    private File directory;private Object login,historyStore,history;
    private String phase="guard",mode,token,targetHash;private long confirmedAt;
    private boolean owns,retained,cleaned,ownsDefault;private int passed,defaultCancels;
    private Object defaultStore,defaultHistory;
    private final StringBuilder log=new StringBuilder();
    private interface Action{void run()throws Exception;}
    private static final class Refusal extends Exception{final String code;Refusal(String code){super(code);this.code=code;}}
    private static void check(boolean value,String code)throws Refusal{if(!value)throw new Refusal(code);}
    @Override public void onCreate(Bundle args){this.args=args==null?new Bundle():args;start();}
    @Override public void onStart(){
        boolean success=false;String failure="pilot-fixture-unavailable",failurePhase=null,failureKind="unclassified";
        try{
            prepare();
            if(mode.equals("tests")){fresh();tests();cleanup();}
            else if(mode.equals("api-archive-roundtrip")){fresh();archiveRoundtrip();cleanup();}
            else if(mode.equals("ui-empty")){fresh();uiEmpty();cleanup();}
            else if(mode.equals("seed")){fresh();seed();writeMarker();retained=true;}
            else {existingProof();if(mode.equals("cleanup")){owns=true;cleanup();}else {checkSeeded();retained=true;}}
            success=true;
        }catch(Throwable error){failurePhase=phase;failureKind=PilotFailureDiagnostics.kind(error);if(error instanceof Refusal)failure=((Refusal)error).code;else {String nativeCode=PilotFailureDiagnostics.nativeCode(error);if(nativeCode!=null)failure=nativeCode;}}
        finally{
            if(owns&&!(success&&retained)&&!cleaned)try{cleanup();}catch(Throwable error){success=false;failure="pilot-cleanup-failed";}
            Bundle result=new Bundle();result.putString("nativePilotResult",success?"PASS":"FAIL");result.putString("mode",mode==null?"refused":mode);result.putInt("passed",passed);result.putInt("pid",Process.myPid());
            result.putString("cleanup",cleaned?"verified":success&&retained?"owned-fixture-retained":"not-confirmed");result.putString("stream",log.toString());
            if(success&&retained)try{result.putString("loginCiphertextSha256",digest(read(file(LOGIN_FILE),40000)));result.putString("historyCiphertextSha256",digest(read(file(HISTORY_FILE),4800036)));result.putString("markerSha256",digest(read(file(MARKER),4096)));}catch(Throwable error){success=false;result.putString("nativePilotResult","FAIL");failure="pilot-proof-unavailable";}
            if(!success){result.putString("failureCode",failure);result.putString("failureKind",failureKind);result.putString("failurePhase",failurePhase==null?phase:failurePhase);}
            result.putString("coverage",mode!=null&&mode.equals("ui-empty")?"Empty private native activity/lifecycle check only. No scan, SAF interaction, provider, physical-device, network capture or real measurement proof.":"Synthetic native Android Keystore/AtomicFile/archive fixture only. No UI, provider, physical hardware attestation, network capture or real measurement proof.");
            finish(success?Activity.RESULT_OK:Activity.RESULT_CANCELED,result);
        }
    }
    private static Method method(Class<?> type,String name,Class<?>... params)throws Exception{Method m=type.getDeclaredMethod(name,params);m.setAccessible(true);return m;}
    private static Object invoke(Method method,Object receiver,Object... values)throws Exception{try{return method.invoke(receiver,values);}catch(InvocationTargetException error){Throwable cause=error.getCause();if(cause instanceof Exception)throw(Exception)cause;throw new Refusal("pilot-native-operation-failed");}}
    private Object make(String name,Class<?>[] types,Object... values)throws Exception{Constructor<?> c=loader.loadClass("at.energieagent.austria."+name).getDeclaredConstructor(types);c.setAccessible(true);return c.newInstance(values);}
    private Object call(Object object,String name,Class<?>[] types,Object... values)throws Exception{return invoke(method(object.getClass(),name,types),object,values);}
    private static Object field(Object value,String name)throws Exception{Field field=value.getClass().getDeclaredField(name);field.setAccessible(true);return field.get(value);}
    private static Map<String,Object> map(Object... values){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)result.put((String)values[i],values[i+1]);return result;}
    private File file(String name)throws Exception{File value=new File(directory,name);check(value.getCanonicalFile().equals(value.getAbsoluteFile())&&!Files.isSymbolicLink(value.toPath()),"pilot-unsafe-test-file");return value;}
    private static byte[] read(File file,int cap)throws Exception{check(file.isFile()&&file.length()>0&&file.length()<=cap,"pilot-test-file-unavailable");try(FileInputStream in=new FileInputStream(file);ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];for(int n;(n=in.read(b))!=-1;){check(n>0&&out.size()+n<=cap,"pilot-test-file-size");out.write(b,0,n);}return out.toByteArray();}}
    private static void write(File file,byte[] bytes)throws Exception{try(FileOutputStream out=new FileOutputStream(file)){out.write(bytes);out.flush();out.getFD().sync();}}
    private static String digest(byte[] bytes)throws Exception{byte[] hash=MessageDigest.getInstance("SHA-256").digest(bytes);StringBuilder out=new StringBuilder();for(byte b:hash)out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return out.toString();}
    private static String apkDigest(File file)throws Exception{MessageDigest sha=MessageDigest.getInstance("SHA-256");try(FileInputStream in=new FileInputStream(file)){byte[] b=new byte[8192];for(int n;(n=in.read(b))!=-1;)sha.update(b,0,n);}StringBuilder out=new StringBuilder();for(byte b:sha.digest())out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return out.toString();}
    private static KeyStore keys()throws Exception{KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);return keys;}
    private void absent(String name)throws Exception{for(String suffix:SUFFIXES)check(!file(name+suffix).exists(),"pilot-pre-existing-store");}
    private void otherStoresAbsent()throws Exception{
        JobScheduler jobs=target.getSystemService(JobScheduler.class);check(jobs!=null&&jobs.getAllPendingJobs().isEmpty(),"pilot-pre-existing-job");
        if(!ownsDefault){absent(defaultFile());check(!keys().containsAlias(defaultKey()),"pilot-pre-existing-default-key");}
        for(String name:new String[]{"household-v1.enc","household-v2.enc","invoice-setup-v1.enc","example-consumption-history-v1.enc","wienernetze-example-access-v1.enc"})absent(name);
        for(String alias:new String[]{"last-manager-private-v1","energie-household-v2","energie-invoice-setup-v1","energie-example-history-v1"})check(!keys().containsAlias(alias),"pilot-pre-existing-other-key");
    }
    private void prepare()throws Exception{
        check("yes".equals(args.getString("confirmDisposable")),"pilot-disposable-confirmation-required");mode=args.getString("phase");check(Arrays.asList("tests","seed","check","cleanup","api-archive-roundtrip","ui-empty").contains(mode),"pilot-invalid-phase");token=args.getString("ownershipToken");check(token!=null&&token.matches("[0-9a-f]{64}"),"pilot-ownership-token-required");
        if(mode.equals("api-archive-roundtrip")||mode.equals("ui-empty"))check("yes".equals(args.getString("baselineVerified"))&&args.getString("expectedBaselineSha256","").matches("[0-9a-f]{64}"),"pilot-baseline-proof-required");
        check(Build.HARDWARE!=null&&(Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish")),"pilot-emulator-required");
        target=getTargetContext();check(TARGET.equals(target.getPackageName()),"pilot-target-package");loader=target.getClassLoader();PackageManager pm=target.getPackageManager();
        PackageInfo info=pm.getPackageInfo(TARGET,PackageManager.GET_PERMISSIONS|PackageManager.GET_SIGNATURES);String version=args.getString("expectedVersion");long code=Long.parseLong(args.getString("expectedVersionCode","-1"));
        check(version!=null&&version.equals(info.versionName)&&code==(Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode),"pilot-installed-version");
        check(info.signatures!=null&&info.signatures.length==1&&SIGNER.equals(digest(info.signatures[0].toByteArray()))&&pm.checkSignatures(TARGET,AUDIT)==PackageManager.SIGNATURE_MATCH,"pilot-signer-mismatch");
        PackageInfo auditInfo=pm.getPackageInfo(AUDIT,0);String auditHash=args.getString("expectedAuditSha256");check(auditHash!=null&&auditHash.matches("[0-9a-f]{64}")&&auditHash.equals(apkDigest(new File(auditInfo.applicationInfo.sourceDir))),"pilot-installed-audit-hash");
        List<String> permissions=info.requestedPermissions==null?new ArrayList<>():Arrays.asList(info.requestedPermissions);check(!permissions.contains("android.permission.INTERNET"),"pilot-internet-must-be-absent");
        check((info.applicationInfo.flags&(ApplicationInfo.FLAG_DEBUGGABLE|ApplicationInfo.FLAG_ALLOW_BACKUP))==0,"pilot-debug-or-backup-enabled");
        targetHash=args.getString("expectedTargetSha256");check(targetHash!=null&&targetHash.matches("[0-9a-f]{64}")&&targetHash.equals(apkDigest(new File(info.applicationInfo.sourceDir))),"pilot-installed-apk-hash");
        Class<?> policy=loader.loadClass("at.energieagent.austria.PilotConnectionPolicy");check(Boolean.FALSE.equals(invoke(method(policy,"accountProfileConfirmed"),null)),"pilot-profile-must-remain-closed");
        directory=target.getNoBackupFilesDir().getCanonicalFile();File data=new File(info.applicationInfo.dataDir).getCanonicalFile();check(directory.isDirectory()&&!Files.isSymbolicLink(directory.toPath())&&directory.getPath().startsWith(data.getPath()+File.separator),"pilot-private-directory");
    }
    private void fresh()throws Exception{
        phase="fresh-ownership-guard";otherStoresAbsent();absent(LOGIN_FILE);absent(HISTORY_FILE);check(!keys().containsAlias(LOGIN_KEY)&&!keys().containsAlias(HISTORY_KEY)&&!file(MARKER).exists(),"pilot-pre-existing-fixture");
        check(file(MARKER).createNewFile(),"pilot-marker-exists");owns=true;writeMarker();openStores();
    }
    private void openStores()throws Exception{
        login=make("PilotLoginStorage",new Class<?>[]{Context.class},target);Object[] opened=openHistory(PROFILE);historyStore=opened[0];history=opened[1];
    }
    private Object[] openHistory(String profile)throws Exception{
        Class<?> storage=loader.loadClass("at.energieagent.austria.PilotHistoryStorage");Object store=invoke(method(storage,"open",Context.class,String.class),null,target,profile);
        Class<?> storeType=loader.loadClass("at.energieagent.austria.PilotHistory$Store"),sourceType=loader.loadClass("at.energieagent.austria.PilotHistory$Source"),clockType=loader.loadClass("at.energieagent.austria.PilotHistory$Clock");
        Object source=Proxy.newProxyInstance(loader,new Class<?>[]{sourceType},(p,m,a)->{if(m.getName().equals("read"))throw new Refusal("pilot-fixture-network-forbidden");if(m.getName().equals("isRetryable"))return false;if(m.getName().equals("cancel")){if(DEFAULT_PROFILE.equals(profile))defaultCancels++;return null;}if(m.getName().equals("toString"))return"synthetic-pilot-source";return null;});
        Object clock=Proxy.newProxyInstance(loader,new Class<?>[]{clockType},(p,m,a)->m.getName().equals("nowMillis")?System.currentTimeMillis():null);
        Object engine=make("PilotHistory",new Class<?>[]{String.class,storeType,sourceType,clockType,int.class},profile,store,source,clock,30);return new Object[]{store,engine};
    }
    private void seed()throws Exception{
        phase="seed-synthetic-login-history";confirmedAt=System.currentTimeMillis();saveLogin();call(history,"bind",new Class<?>[]{String.class,boolean.class},METER,true);accept(day());verifyNative();passed+=2;log.append("PASS synthetic login and real-mode test history seeded\n");
    }
    private void saveLogin()throws Exception{
        Object record=make("PilotLoginRecord",new Class<?>[]{char[].class,char[].class,char[].class,String.class,long.class,long.class},ID.toCharArray(),SECRET.toCharArray(),KEY.toCharArray(),METER,confirmedAt,confirmedAt+30L*86400000L);
        try{call(login,"save",new Class<?>[]{record.getClass(),long.class},record,System.currentTimeMillis());}finally{call(record,"close",new Class<?>[0]);}
    }
    private Map<String,Object> day(){
        LocalDate date=LocalDate.now(ZoneId.of("Europe/Vienna")).minusDays(1);long start=date.atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli(),end=date.plusDays(1).atStartOfDay(ZoneId.of("Europe/Vienna")).toInstant().toEpochMilli();List<Map<String,Object>> intervals=new ArrayList<>();for(long at=start;at<end;at+=900000)intervals.add(map("start",at,"end",at+900000,"kwh",0.25,"quality","measured"));int n=intervals.size();
        return map("date",date.toString(),"timeZone","Europe/Vienna","start",start,"end",end,"expectedIntervals",n,"intervals",intervals,"receivedIntervals",n,"missingIntervals",0,"complete",true,"demo",false);
    }
    private Object cancellation()throws Exception{Class<?> type=loader.loadClass("at.energieagent.austria.PilotHistory$Cancellation");return Proxy.newProxyInstance(loader,new Class<?>[]{type},(p,m,a)->m.getName().equals("cancelled")?false:null);}
    private void accept(Map<String,Object> day)throws Exception{acceptOn(history,day);}
    private void acceptOn(Object engine,Map<String,Object> day)throws Exception{Object scope=cancellation();call(engine,"acceptDay",new Class<?>[]{String.class,Map.class,scope.getClass().getInterfaces()[0]},METER,day,scope);}
    private void verifyNative()throws Exception{
        long readAt=mode.equals("cleanup")?confirmedAt+1:System.currentTimeMillis();Object record=call(login,"read",new Class<?>[]{long.class},readAt);check(record!=null,"pilot-login-missing");
        try{Class<?> use=loader.loadClass("at.energieagent.austria.PilotLoginRecord$Use");Object action=Proxy.newProxyInstance(loader,new Class<?>[]{use},(p,m,a)->m.getName().equals("run")?ID.equals(a[0])&&SECRET.equals(a[1])&&KEY.equals(a[2]):null);check(Boolean.TRUE.equals(call(record,"use",new Class<?>[]{long.class,use},readAt,action)),"pilot-login-reopen-content");}finally{call(record,"close",new Class<?>[0]);}
        Object state=call(historyStore,"read",new Class<?>[0]);check(state!=null,"pilot-history-missing");Map<?,?> map=(Map<?,?>)call(state,"toMap",new Class<?>[0]);check("real".equals(map.get("mode"))&&METER.equals(map.get("meterId"))&&Boolean.FALSE.equals(map.get("enabled"))&&((List<?>)map.get("days")).size()==1,"pilot-history-reopen-content");
        for(String alias:new String[]{LOGIN_KEY,HISTORY_KEY}){SecretKey key=(SecretKey)keys().getKey(alias,null);check(key!=null&&key.getEncoded()==null,"pilot-exportable-keystore-key");KeyInfo info=(KeyInfo)SecretKeyFactory.getInstance(key.getAlgorithm(),"AndroidKeyStore").getKeySpec(key,KeyInfo.class);check(info.getKeySize()==256,"pilot-key-size");}
        for(String name:new String[]{LOGIN_FILE,HISTORY_FILE}){String bytes=new String(read(file(name),4800036),StandardCharsets.ISO_8859_1);for(String sentinel:new String[]{ID,SECRET,KEY,METER})check(!bytes.contains(sentinel),"pilot-plaintext-in-file");}
        otherStoresAbsent();
    }
    private void test(String name,Action action)throws Exception{phase=name;action.run();passed++;log.append("PASS ").append(name).append('\n');}
    private void fails(Action action)throws Exception{try{action.run();throw new Refusal("pilot-expected-refusal-missing");}catch(Refusal e){throw e;}catch(Exception expected){}}
    private void failsCode(String expected,Action action)throws Exception{try{action.run();throw new Refusal("pilot-expected-refusal-missing");}catch(Refusal e){throw e;}catch(Exception error){check(expected.equals(invoke(method(error.getClass(),"code"),error)),"pilot-unexpected-refusal-code");}}
    private void tests()throws Exception{
        test("closed controller gate creates no login or history",()->{Object controller=make("PilotConnectionController",new Class<?>[]{Context.class},target);try{fails(()->call(controller,"reopen",new Class<?>[0]));check(Boolean.FALSE.equals(call(controller,"authorizationCurrent",new Class<?>[0])),"pilot-closed-controller-authorized");absent(LOGIN_FILE);absent(HISTORY_FILE);}finally{call(controller,"close",new Class<?>[0]);}});
        seed();
        test("actual Keystore AES-GCM and reopened stores preserve synthetic records",()->{openStores();verifyNative();});
        test("saving login again uses fresh randomized ciphertext",()->{byte[] before=read(file(LOGIN_FILE),40000);saveLogin();check(!Arrays.equals(before,read(file(LOGIN_FILE),40000)),"pilot-login-nonce-reused");verifyNative();});
        test("expired synthetic login is refused without deleting its ciphertext",()->{byte[] before=read(file(LOGIN_FILE),40000);fails(()->call(login,"read",new Class<?>[]{long.class},confirmedAt+30L*86400000L+1));check(Arrays.equals(before,read(file(LOGIN_FILE),40000)),"pilot-expired-read-mutated");});
        test("tampered login is refused without overwrite and explicit clear recovers",()->{byte[] bad=read(file(LOGIN_FILE),40000);bad[bad.length-1]^=1;write(file(LOGIN_FILE),bad);fails(()->call(login,"read",new Class<?>[]{long.class},System.currentTimeMillis()));fails(this::saveLogin);check(Arrays.equals(bad,read(file(LOGIN_FILE),40000)),"pilot-login-tamper-overwritten");call(login,"clear",new Class<?>[0]);absent(LOGIN_FILE);check(!keys().containsAlias(LOGIN_KEY),"pilot-login-key-remains");saveLogin();verifyNative();});
        test("tampered real history and lost key cannot silently overwrite",()->{byte[] bad=read(file(HISTORY_FILE),4800036);bad[bad.length-1]^=1;write(file(HISTORY_FILE),bad);fails(()->call(historyStore,"read",new Class<?>[0]));fails(()->accept(day()));check(Arrays.equals(bad,read(file(HISTORY_FILE),4800036)),"pilot-history-tamper-overwritten");call(history,"clear",new Class<?>[0]);call(history,"bind",new Class<?>[]{String.class,boolean.class},METER,true);accept(day());byte[] original=read(file(HISTORY_FILE),4800036);keys().deleteEntry(HISTORY_KEY);fails(()->call(historyStore,"read",new Class<?>[0]));fails(()->accept(day()));check(Arrays.equals(original,read(file(HISTORY_FILE),4800036))&&!keys().containsAlias(HISTORY_KEY),"pilot-lost-history-key-replaced");call(history,"clear",new Class<?>[0]);call(history,"bind",new Class<?>[]{String.class,boolean.class},METER,true);accept(day());verifyNative();});
        test("foreign meter and example-labelled day cannot mutate native history",()->{byte[] before=read(file(HISTORY_FILE),4800036);Object scope=cancellation();fails(()->call(history,"acceptDay",new Class<?>[]{String.class,Map.class,scope.getClass().getInterfaces()[0]},OTHER,day(),scope));Map<String,Object> example=day();example.put("demo",true);fails(()->accept(example));check(Arrays.equals(before,read(file(HISTORY_FILE),4800036)),"pilot-foreign-or-example-mutated");});
        test("closed controller with saved synthetic login still refuses live access",()->{byte[] before=read(file(LOGIN_FILE),40000);Object controller=make("PilotConnectionController",new Class<?>[]{Context.class},target);try{fails(()->call(controller,"reopen",new Class<?>[0]));check(Arrays.equals(before,read(file(LOGIN_FILE),40000)),"pilot-gate-modified-login");}finally{call(controller,"close",new Class<?>[0]);}});
    }
    private static String defaultFile(){return "wienernetze-pilot-history-v1-"+DEFAULT_PROFILE+".enc";}
    private static String defaultKey(){return "energie-wn-pilot-history-v1-"+DEFAULT_PROFILE;}
    private void defaultMarker()throws Exception{
        check(owns&&ownsDefault&&mode.equals("api-archive-roundtrip"),"pilot-default-not-owned");JSONObject marker=new JSONObject(new String(read(file(MARKER),4096),StandardCharsets.UTF_8));
        check(marker.getInt("version")==1&&token.equals(marker.getString("token"))&&DEFAULT_PROFILE.equals(marker.getString("profile"))&&targetHash.equals(marker.getString("targetSha256"))&&mode.equals(marker.getString("kind")),"pilot-default-marker-mismatch");
    }
    private void noLoginOrJobs()throws Exception{absent(LOGIN_FILE);check(!keys().containsAlias(LOGIN_KEY),"pilot-roundtrip-login-created");JobScheduler jobs=target.getSystemService(JobScheduler.class);check(jobs!=null&&jobs.getAllPendingJobs().isEmpty(),"pilot-roundtrip-job-created");}
    private void mainCheck(Action action)throws Exception{
        final Throwable[] error={null};runOnMainSync(()->{try{action.run();}catch(Throwable value){error[0]=value;}});
        if(error[0]!=null){if(error[0] instanceof Exception)throw(Exception)error[0];throw new Refusal("pilot-ui-unavailable");}
    }
    private void waitUi(Action assertion)throws Exception{
        long deadline=SystemClock.elapsedRealtime()+8000;Refusal last=null;
        do{waitForIdleSync();try{mainCheck(assertion);return;}catch(Refusal pending){last=pending;}Thread.sleep(25);}while(SystemClock.elapsedRealtime()<deadline);
        throw last==null?new Refusal("pilot-ui-timeout"):last;
    }
    private static String viewText(View view){StringBuilder text=new StringBuilder();if(view instanceof TextView)text.append(((TextView)view).getText()).append('\n');if(view instanceof ViewGroup){ViewGroup group=(ViewGroup)view;for(int i=0;i<group.getChildCount();i++)text.append(viewText(group.getChildAt(i)));}return text.toString();}
    private static int disabledFields(View view)throws Exception{int count=0;if(view instanceof EditText){EditText input=(EditText)view;check(!input.isEnabled()&&input.length()==0&&!input.isSaveEnabled()&&input.getImportantForAutofill()==View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS,"pilot-closed-input-exposed");count++;}if(view instanceof ViewGroup){ViewGroup group=(ViewGroup)view;for(int i=0;i<group.getChildCount();i++)count+=disabledFields(group.getChildAt(i));}return count;}
    private void emptyHistoryUi(Activity activity)throws Exception{
        check(!activity.isFinishing()&&!activity.isDestroyed()&&Boolean.TRUE.equals(field(activity,"active"))&&Boolean.FALSE.equals(field(activity,"reading")),"pilot-empty-history-not-ready");String text=viewText(activity.getWindow().getDecorView());
        check(text.contains("Dein gespeicherter Verbrauch")&&text.contains("Noch keine gespeicherten Verbrauchswerte.")&&!text.contains("konnten nicht")&&!text.contains("lösche")&&!text.contains("Pilotdaten bewusst"),"pilot-empty-history-misleading-error");
        check((activity.getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0,"pilot-empty-history-not-secure");
    }
    private void uiEmpty()throws Exception{
        final Activity[] owned=new Activity[2];
        try{
            test("empty saved history opens with a normal empty state and no deletion advice",()->{
                owned[0]=startActivitySync(new Intent().setClassName(TARGET,"at.energieagent.austria.PilotHistoryActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));waitUi(()->emptyHistoryUi(owned[0]));noLoginOrJobs();otherStoresAbsent();
            });
            test("the production polling callback completes another empty read without creating a store",()->{
                mainCheck(()->((Runnable)field(owned[0],"refresh")).run());waitUi(()->emptyHistoryUi(owned[0]));noLoginOrJobs();otherStoresAbsent();
            });
            test("opening closed setup stops and clears history while credential controls remain disabled",()->{
                owned[1]=startActivitySync(new Intent().setClassName(TARGET,"at.energieagent.austria.PilotSetupActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));waitUi(()->{
                    check(Boolean.FALSE.equals(field(owned[0],"active")),"pilot-history-not-stopped");check(((ViewGroup)field(owned[0],"content")).getChildCount()==0,"pilot-stopped-history-visible");
                    check(disabledFields(owned[1].getWindow().getDecorView())==3,"pilot-closed-setup-fields");check(!((View)field(owned[1],"connect")).isEnabled()&&!((View)field(owned[1],"remember")).isEnabled(),"pilot-closed-controls-enabled");
                    check((owned[1].getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0,"pilot-closed-setup-not-secure");Object controller=field(owned[1],"controller");check(Boolean.FALSE.equals(call(controller,"authorizationCurrent",new Class<?>[0])),"pilot-closed-setup-authorized");
                });
                mainCheck(()->((Runnable)field(owned[0],"refresh")).run());mainCheck(()->check(((ViewGroup)field(owned[0],"content")).getChildCount()==0,"pilot-stopped-poll-rendered"));noLoginOrJobs();otherStoresAbsent();
            });
            test("returning from setup resumes the empty history without stale error or new access",()->{
                mainCheck(()->owned[1].finish());waitUi(()->emptyHistoryUi(owned[0]));mainCheck(()->((Runnable)field(owned[0],"refresh")).run());waitUi(()->emptyHistoryUi(owned[0]));noLoginOrJobs();otherStoresAbsent();
            });
        }finally{
            for(int i=1;i>=0;i--){final Activity activity=owned[i];if(activity!=null){mainCheck(activity::finish);waitUi(()->check(activity.isDestroyed(),"pilot-owned-ui-not-closed"));}}
        }
        noLoginOrJobs();otherStoresAbsent();absent(HISTORY_FILE);check(!keys().containsAlias(HISTORY_KEY),"pilot-ui-created-test-history-key");
    }
    private static final class ArchiveRun {Object archive,plan;Map<String,Object> portable,decoded;byte[] sourceCipher,encrypted;char[] recovery;}
    @SuppressWarnings("unchecked")private void archiveRoundtrip()throws Exception{
        final ArchiveRun run=new ArchiveRun();
        try{
            test("fresh default history namespace is empty before any roundtrip source write",()->{
                Class<?> policy=loader.loadClass("at.energieagent.austria.PilotConnectionPolicy");Field profile=policy.getDeclaredField("HISTORY_PROFILE");profile.setAccessible(true);check(DEFAULT_PROFILE.equals(profile.get(null)),"pilot-default-profile-changed");absent(defaultFile());check(!keys().containsAlias(defaultKey()),"pilot-pre-existing-default-key");noLoginOrJobs();
                ownsDefault=true;writeMarker();defaultMarker();Object[] opened=openHistory(DEFAULT_PROFILE);defaultStore=opened[0];defaultHistory=opened[1];check(call(defaultStore,"read",new Class<?>[0])==null,"pilot-default-not-empty");
            });
            test("synthetic default history is persisted with an actual nonexportable AES256 key",()->{
                defaultMarker();call(defaultHistory,"bind",new Class<?>[]{String.class,boolean.class},METER,true);acceptOn(defaultHistory,day());run.sourceCipher=read(file(defaultFile()),4800036);SecretKey key=(SecretKey)keys().getKey(defaultKey(),null);check(key!=null&&key.getEncoded()==null,"pilot-roundtrip-exportable-key");KeyInfo info=(KeyInfo)SecretKeyFactory.getInstance(key.getAlgorithm(),"AndroidKeyStore").getKeySpec(key,KeyInfo.class);check(info.getKeySize()==256,"pilot-roundtrip-key-size");noLoginOrJobs();
            });
            test("offline facade exports the exact history without ciphertext or source-epoch changes",()->{
                Class<?> engine=loader.loadClass("at.energieagent.austria.PilotHistory");Object revision=invoke(method(engine,"archiveRevision",String.class),null,DEFAULT_PROFILE);run.archive=make("PilotLocalArchive",new Class<?>[]{Context.class},target);run.portable=(Map<String,Object>)call(run.archive,"snapshot",new Class<?>[0]);
                check(run.portable.size()==5&&"real".equals(run.portable.get("mode"))&&METER.equals(run.portable.get("meterId"))&&((List<?>)run.portable.get("days")).size()==1,"pilot-roundtrip-snapshot-shape");call(run.archive,"close",new Class<?>[0]);run.archive=null;
                check(Arrays.equals(run.sourceCipher,read(file(defaultFile()),4800036))&&revision.equals(invoke(method(engine,"archiveRevision",String.class),null,DEFAULT_PROFILE))&&defaultCancels==0,"pilot-roundtrip-export-mutated-source");noLoginOrJobs();
            });
            test("native portable encryption and decryption preserve the isolated private-history kind",()->{
                Class<?> cipher=loader.loadClass("at.energieagent.austria.PilotHistoryBackup");run.recovery=(char[])invoke(method(cipher,"createRecoveryCode"),null);check(Boolean.TRUE.equals(invoke(method(cipher,"validateRecoveryCode",char[].class),null,run.recovery)),"pilot-roundtrip-code-invalid");char[] before=run.recovery.clone();
                try{run.encrypted=(byte[])invoke(method(cipher,"encrypt",Map.class,char[].class),null,run.portable,run.recovery);run.decoded=(Map<String,Object>)invoke(method(cipher,"decrypt",byte[].class,char[].class),null,run.encrypted,run.recovery);check(Arrays.equals(before,run.recovery),"pilot-roundtrip-code-mutated");}finally{Arrays.fill(before,'\0');}
                check(run.encrypted.length>=150&&run.encrypted.length<=8*1024*1024&&!new String(run.encrypted,StandardCharsets.ISO_8859_1).contains(METER)&&run.decoded.size()==5&&METER.equals(run.decoded.get("meterId"))&&"real".equals(run.decoded.get("mode")),"pilot-roundtrip-cipher-or-payload");noLoginOrJobs();
            });
            test("restore refuses an occupied source without changing its ciphertext",()->{
                run.archive=make("PilotLocalArchive",new Class<?>[]{Context.class},target);failsCode("archive-target-not-empty",()->call(run.archive,"plan",new Class<?>[]{Map.class},run.decoded));check(Arrays.equals(run.sourceCipher,read(file(defaultFile()),4800036)),"pilot-roundtrip-occupied-overwrite");
            });
            test("only the marker-owned source is removed before the fresh destination is planned",()->{
                defaultMarker();call(defaultHistory,"clear",new Class<?>[0]);absent(defaultFile());check(!keys().containsAlias(defaultKey()),"pilot-roundtrip-old-key-remains");noLoginOrJobs();otherStoresAbsent();
            });
            test("full meter and affirmative confirmation are required before any destination write",()->{
                File parent=target.getNoBackupFilesDir(),child=new File(parent,defaultFile());log.append("DIAG archive parentCanonicalSame=").append(parent.getCanonicalFile().equals(parent.getAbsoluteFile())).append(" childCanonicalSame=").append(child.getCanonicalFile().equals(child.getAbsoluteFile())).append('\n');
                phase="archive-empty-target-plan";run.plan=call(run.archive,"plan",new Class<?>[]{Map.class},run.decoded);
                phase="archive-preview-field-reflection";check(METER.equals(field(run.plan,"meter"))&&Integer.valueOf(1).equals(field(run.plan,"dayCount")),"pilot-roundtrip-preview-fields");
                Class<?> plan=run.plan.getClass();phase="archive-refuse-unconfirmed-restore";failsCode("confirmation-required",()->call(run.archive,"restore",new Class<?>[]{plan,String.class,boolean.class},run.plan,METER,false));phase="archive-refuse-wrong-meter-restore";failsCode("archive-wrong-confirmation",()->call(run.archive,"restore",new Class<?>[]{plan,String.class,boolean.class},run.plan,OTHER,true));phase="archive-confirmation-no-premature-write";absent(defaultFile());check(!keys().containsAlias(defaultKey()),"pilot-roundtrip-premature-write");
            });
            test("fresh native restore is exact paused and independent of the removed source key",()->{
                Object saved=call(run.archive,"restore",new Class<?>[]{run.plan.getClass(),String.class,boolean.class},run.plan,METER,true);Map<?,?> state=(Map<?,?>)call(saved,"toMap",new Class<?>[0]);Map<String,Object> snapshot=(Map<String,Object>)call(run.archive,"snapshot",new Class<?>[0]);
                check(Boolean.FALSE.equals(state.get("enabled"))&&"paused".equals(state.get("status"))&&state.get("nextAttemptAt")==null&&run.portable.equals(snapshot),"pilot-roundtrip-restored-state");
                SecretKey key=(SecretKey)keys().getKey(defaultKey(),null);check(key!=null&&key.getEncoded()==null,"pilot-roundtrip-restored-key");Cipher aes=Cipher.getInstance("AES/GCM/NoPadding");aes.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Arrays.copyOfRange(run.sourceCipher,8,20)));aes.updateAAD(Arrays.copyOfRange(run.sourceCipher,0,8));byte[] unexpected=null;
                try{unexpected=aes.doFinal(run.sourceCipher,20,run.sourceCipher.length-20);throw new Refusal("pilot-roundtrip-old-cipher-key-reused");}catch(AEADBadTagException expected){}finally{if(unexpected!=null)Arrays.fill(unexpected,(byte)0);}noLoginOrJobs();
            });
            test("a second restore refuses the now occupied destination without overwrite",()->{
                byte[] before=read(file(defaultFile()),4800036);failsCode("archive-target-not-empty",()->call(run.archive,"plan",new Class<?>[]{Map.class},run.decoded));check(Arrays.equals(before,read(file(defaultFile()),4800036)),"pilot-roundtrip-second-overwrite");Arrays.fill(before,(byte)0);noLoginOrJobs();
            });
            test("closing the archive preserves the restored history and does not cancel a source",()->{
                byte[] before=read(file(defaultFile()),4800036);int cancels=defaultCancels;call(run.archive,"close",new Class<?>[0]);run.archive=null;check(Arrays.equals(before,read(file(defaultFile()),4800036))&&cancels==defaultCancels,"pilot-roundtrip-close-mutated-source");Arrays.fill(before,(byte)0);noLoginOrJobs();otherStoresAbsent();
            });
        }finally{if(run.archive!=null)try{call(run.archive,"close",new Class<?>[0]);}catch(Exception ignored){}if(run.sourceCipher!=null)Arrays.fill(run.sourceCipher,(byte)0);if(run.encrypted!=null)Arrays.fill(run.encrypted,(byte)0);if(run.recovery!=null)Arrays.fill(run.recovery,'\0');run.portable=run.decoded=null;}
    }
    private void writeMarker()throws Exception{
        boolean archive=mode.equals("api-archive-roundtrip");JSONObject marker=new JSONObject();marker.put("version",1);marker.put("token",token);marker.put("profile",archive?DEFAULT_PROFILE:PROFILE);marker.put("targetSha256",targetHash);marker.put("confirmedAt",confirmedAt);marker.put("seedPid",Process.myPid());if(archive)marker.put("kind","api-archive-roundtrip");
        if(file(LOGIN_FILE).exists())marker.put("loginSha256",digest(read(file(LOGIN_FILE),40000)));String historyName=archive?defaultFile():HISTORY_FILE;if(file(historyName).exists())marker.put("historySha256",digest(read(file(historyName),4800036)));write(file(MARKER),marker.toString().getBytes(StandardCharsets.UTF_8));
    }
    private void existingProof()throws Exception{
        phase="seed-ownership-proof";otherStoresAbsent();byte[] markerBytes=read(file(MARKER),4096);String expectedMarker=args.getString("expectedMarkerSha256","");check(expectedMarker.matches("[0-9a-f]{64}")&&expectedMarker.equals(digest(markerBytes)),"pilot-marker-hash-mismatch");String markerText=new String(markerBytes,StandardCharsets.UTF_8);JSONObject marker=new JSONObject(markerText);
        check(marker.length()==8&&marker.getInt("version")==1&&token.equals(marker.getString("token"))&&PROFILE.equals(marker.getString("profile"))&&targetHash.equals(marker.getString("targetSha256")),"pilot-marker-proof-mismatch");
        check(args.getString("expectedLoginSha256","").matches("[0-9a-f]{64}")&&args.getString("expectedHistorySha256","").matches("[0-9a-f]{64}"),"pilot-ciphertext-proof-required");
        check(marker.getString("loginSha256").equals(args.getString("expectedLoginSha256"))&&marker.getString("historySha256").equals(args.getString("expectedHistorySha256"))&&marker.getString("loginSha256").equals(digest(read(file(LOGIN_FILE),40000)))&&marker.getString("historySha256").equals(digest(read(file(HISTORY_FILE),4800036))),"pilot-ciphertext-proof-mismatch");
        if(mode.equals("check")&&"yes".equals(args.getString("requireNewProcess"))){int prior=Integer.parseInt(args.getString("expectedSeedPid","-1"));check(prior>0&&prior==marker.getInt("seedPid")&&prior!=Process.myPid(),"pilot-new-process-not-proven");}
        confirmedAt=marker.getLong("confirmedAt");check(confirmedAt>0,"pilot-invalid-seed-date");openStores();if(mode.equals("cleanup"))verifyNative();
    }
    private void checkSeeded()throws Exception{phase="read-only-seeded-reopen";byte[] loginBefore=read(file(LOGIN_FILE),40000),historyBefore=read(file(HISTORY_FILE),4800036);verifyNative();check(Arrays.equals(loginBefore,read(file(LOGIN_FILE),40000))&&Arrays.equals(historyBefore,read(file(HISTORY_FILE),4800036)),"pilot-check-changed-ciphertext");passed+=2;log.append("PASS independently reopened seeded login and real history without mutation\n");}
    private void cleanup()throws Exception{
        phase="owned-cleanup";check(owns,"pilot-cleanup-not-owned");
        if(mode.equals("api-archive-roundtrip")){
            if(ownsDefault){defaultMarker();if(defaultStore==null){Object[] opened=openHistory(DEFAULT_PROFILE);defaultStore=opened[0];defaultHistory=opened[1];}call(defaultHistory,"clear",new Class<?>[0]);absent(defaultFile());check(!keys().containsAlias(defaultKey()),"pilot-roundtrip-cleanup-key-remains");}
            absent(LOGIN_FILE);absent(HISTORY_FILE);check(!keys().containsAlias(LOGIN_KEY)&&!keys().containsAlias(HISTORY_KEY),"pilot-roundtrip-other-key-created");otherStoresAbsent();check(file(MARKER).delete()&&!file(MARKER).exists(),"pilot-cleanup-marker-remains");cleaned=true;log.append("PILOT API ARCHIVE OWNED CLEANUP verified\n");return;
        }
        if(login==null||historyStore==null)openStores();call(login,"clear",new Class<?>[0]);call(historyStore,"remove",new Class<?>[0]);
        absent(LOGIN_FILE);absent(HISTORY_FILE);check(!keys().containsAlias(LOGIN_KEY)&&!keys().containsAlias(HISTORY_KEY),"pilot-cleanup-key-remains");otherStoresAbsent();check(file(MARKER).delete()&&!file(MARKER).exists(),"pilot-cleanup-marker-remains");cleaned=true;log.append("PILOT OWNED CLEANUP verified\n");
    }
}
