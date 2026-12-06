package at.energieagent.austria.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
import android.security.keystore.KeyInfo;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Explicitly disposable two-emulator NÖ UI/crypto/native-history transfer proof.
 * Only the file picker/saver is substituted. Recovery codes stay in fixed private
 * cache files and RAM; neither codes, keys nor measurement rows enter results.
 */
public final class NoeHistoryTransferInstrumentation extends Instrumentation {
    private static final String TARGET="at.energieagent.austria.test", VERSION="0.17.52-test";
    private static final String TEST_CERT_SHA256="44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8";
    private static final String METER="AT9999980000000000000000000000001", HISTORY="example-netz-noe-consumption-history-v1.enc", KEY="energie-example-netz-noe-history-v1";
    private static final String CANARY="{\"syntheticHistoryTransferCanary\":\"only this disposable target\",\"version\":1}";
    private static final String CACHE="eaa-noe-history-transfer-test", BACKUP="history.eaa-backup", CODE="recovery.txt", PROOF="proof.json";
    private static final int JOB=0x45414832, FILE_CAP=32*1024*1024;
    private Bundle args;
    private Context target;
    private File directory,cache;
    private Activity activity;
    private WebView web;
    private Class<?> controllerType,storeType,stateType,encryptedType;
    private Object controller,store,canaryStore;
    private String mode,phase="guard",role,canaryHash,portableHash,cipherHash,generation,fileHash,proofHash;
    private boolean owns,retained,cleaned,differentSourceCipher;
    private int passed;
    private final StringBuilder log=new StringBuilder();
    private interface Action { void run() throws Exception; }
    @Override public void onCreate(Bundle value){args=value==null?new Bundle():value;start();}
    @Override public void onStart(){
        boolean success=false;String failure=null,failurePhase=null;
        try{
            prepare();
            if(mode.equals("source"))source();else if(mode.equals("target"))destination();
            else{existingProof();if(mode.equals("cleanup")){owns=true;cleanup();}else{test("cold process retains encrypted history, gap and paused state",this::verifyInstalled);retained=true;}}
            success=true;
        }catch(Throwable error){failure=error instanceof HouseholdV2Smoke.FixedFailure?((HouseholdV2Smoke.FixedFailure)error).code:"history-transfer-unavailable";failurePhase=phase;}
        finally{
            finishActivity();
            if(owns&&!(success&&retained))try{cleanup();}catch(Throwable error){success=false;failure="history-transfer-cleanup-failed";}
            Bundle result=new Bundle();result.putString("historyTransferResult",success?"PASS":"FAIL");result.putString("mode",Arrays.asList("source","target","verify","cleanup").contains(mode)?mode:"refused");result.putString("exampleProfileId","netz-noe");result.putInt("retentionDays",30);
            result.putInt("passed",passed);result.putInt("pid",Process.myPid());result.putString("retained",String.valueOf(success&&retained));result.putString("cleanup",cleaned?"verified":success&&retained?"intentionally-retained":"not-confirmed");
            if(success&&retained){result.putString("deviceRole",role);result.putString("generation",generation);result.putString("portableSha256",portableHash);result.putString("ciphertextSha256",cipherHash);result.putString("encryptedFileSha256",fileHash);result.putString("proofSha256",proofHash);if(canaryHash!=null)result.putString("canarySha256",canaryHash);if(differentSourceCipher)result.putString("differentCiphertextBytes","true; not evidence of different key material");result.putInt("days",7);result.putInt("missingIntervals",1);result.putString("jobPresent",String.valueOf(role.equals("source")));}
            if(!success){result.putString("failureCode",failure==null?"history-transfer-unavailable":failure);result.putString("failurePhase",failurePhase==null?phase:failurePhase);}
            result.putString("stream",log.toString());result.putString("coverage","Actual installed MainActivity NÖ example, bundled WebCrypto, scoped native history snapshot/plan/restore and Keystore; only private test file picker/saver substituted. One missing interval prepared explicitly in owned source state. Two disposable emulators and process restart orchestrated externally. No cloud/provider, SAF/touch automation, physical-device or cross-device key-extraction claim. Recovery code and files are deliberately excluded from logs and audit exports.");
            finish(success?Activity.RESULT_OK:Activity.RESULT_CANCELED,result);
        }
    }
    private void prepare()throws Exception{
        mode=args.getString("mode");check(Arrays.asList("source","target","verify","cleanup").contains(mode),"transfer-explicit-mode-required");
        check("yes".equals(args.getString("confirmDisposable")),"transfer-disposable-confirmation-required");check(Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"),"transfer-emulator-required");
        check(VERSION.equals(args.getString("expectedVersion")),"transfer-expected-version");target=getTargetContext();check(target!=null&&TARGET.equals(target.getPackageName()),"transfer-target");
        PackageInfo info=target.getPackageManager().getPackageInfo(TARGET,PackageManager.GET_SIGNATURES);check(VERSION.equals(info.versionName)&&(Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode)==17052,"transfer-installed-version");
        // The local test build has its own app ID/version and pinned public test
        // certificate. Do not infer disposable ownership from its name alone.
        check(info.signatures!=null&&info.signatures.length==1&&TEST_CERT_SHA256.equals(digest(info.signatures[0].toByteArray())),"transfer-test-certificate-required");
        File data=new File(target.getApplicationInfo().dataDir).getCanonicalFile();directory=target.getNoBackupFilesDir().getCanonicalFile();File parent=target.getCacheDir().getCanonicalFile();
        check(directory.isDirectory()&&directory.getPath().startsWith(data.getPath()+File.separator)&&parent.getPath().startsWith(data.getPath()+File.separator),"transfer-private-directory");cache=new File(parent,CACHE);path(cache,false);
        ClassLoader loader=target.getClassLoader();controllerType=loader.loadClass("at.energieagent.austria.ExampleHistoryController");storeType=loader.loadClass("at.energieagent.austria.ExampleHistoryStorage");stateType=loader.loadClass("at.energieagent.austria.ExampleHistory$State");encryptedType=loader.loadClass("at.energieagent.austria.EncryptedStore");
    }
    private void source()throws Exception{
        role="source";fresh(false);test("source starts at welcome with every protected store absent",()->{
            launch();welcome();HouseholdV2Smoke.assertAllStoresAbsent(target);
            // android-boot captures the file capability when it mounts the view.
            // Substitute it before entering Demo, not after that capability is held.
            script("(()=>{window.__historyTransfer={file:null,code:null,profileCalls:0};const original=EnergyBackupPlatform;EnergyBackupPlatform={...original,files:{open:async()=>__historyTransfer.file,save:async value=>{__historyTransfer.file=value;return{saved:true};}}};return true;})()");
        });
        test("source explicitly enables seven example days through installed UI",()->{connect();click("local-wn-history-enable");await("document.querySelector('#local-wn-history-count')?.textContent.startsWith('7 ')&&!document.querySelector('#local-wn-history-pause')?.disabled","transfer-source-enable");ownedState(true,0);});
        test("fixture preparation creates one validated synthetic interval gap",()->{prepareGap();click("local-wn-history-refresh");await("!document.querySelector('#local-wn-history-backup')?.disabled","transfer-source-refresh");ownedState(true);});
        test("source creates v3 through actual BackupView and WebCrypto",()->{
            click("local-wn-history-backup");await("!!document.querySelector('#backup-export:not([hidden])')&&!!document.querySelector('#backup-rescue-code')?.textContent||!!document.querySelector('#backup-create:not(:disabled)')&&!document.querySelector('#backup-create').closest('[hidden]')","transfer-source-backup-entry");
            script("(()=>{const e=document.querySelector('#backup-create');if(e&&!e.disabled&&!e.closest('[hidden]'))e.click();return true;})()");
            await("!!document.querySelector('#backup-export:not([hidden])')&&!!document.querySelector('#backup-rescue-code')?.textContent","transfer-source-code");
            script("(()=>{const f=__historyTransfer;f.code=document.querySelector('#backup-rescue-code').textContent;const input=document.querySelector('#backup-code-check');input.value=f.code.replace(/[^0-9A-Z]/g,'').slice(-8);input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#backup-code-kept').click();return !document.querySelector('#backup-save').disabled;})()");click("backup-save");
            await("!!__historyTransfer.file&&!!document.querySelector('#backup-done:not([hidden])')","transfer-source-export");
            String encrypted=string("__historyTransfer.file"),code=string("__historyTransfer.code");check(encrypted.startsWith("EAA-BACKUP-1:")&&encrypted.length()<2_000_000&&code.length()<128,"transfer-export-bounds");
            write(cacheFile(BACKUP),encrypted.getBytes(StandardCharsets.UTF_8));write(cacheFile(CODE),code.getBytes(StandardCharsets.UTF_8));encrypted=null;code=null;
            script("(()=>{__historyTransfer.file=null;__historyTransfer.code=null;return true;})()");
            fileHash=digest(read(cacheFile(BACKUP),FILE_CAP));portableHash=portableDigest();ownedState(true);keyProof();check(scheduler().getPendingJob(JOB)!=null,"transfer-source-job-changed");saveProof();
        });
        retained=true;
    }
    private void destination()throws Exception{
        role="target";fresh(true);
        test("target is initially empty and owns only a newly encrypted synthetic canary",()->{seedCanary();launch();welcome();installFiles();forbidProfiles();canaryUnchanged();noHistory();});
        test("wrong recovery code and altered ciphertext fail without creating history",()->{
            startRestore();script("(()=>{(async()=>{__historyTransfer.wrong=await EnergyBackupCrypto.createCode();})();return true;})()");await("typeof __historyTransfer.wrong==='string'","transfer-wrong-code-ready");enterCode("__historyTransfer.wrong");failedOpen();noHistory();canaryUnchanged();
            click("backup-other-file");script("(()=>{const f=__historyTransfer;const prefix='EAA-BACKUP-1:',r=JSON.parse(f.file.slice(prefix.length));r.data=(r.data[0]==='A'?'B':'A')+r.data.slice(1);f.selected=prefix+JSON.stringify(r);return true;})()");click("backup-file");awaitUnlock();enterCode("__historyTransfer.code");failedOpen();noHistory();canaryUnchanged();
            click("backup-back");await("!!document.querySelector('#android-welcome:not([hidden])')","transfer-invalid-back");
        });
        test("preview and cancellation do not touch history or any existing profile",()->{
            script("(()=>{__historyTransfer.selected=__historyTransfer.file;return true;})()");startRestore();enterCode("__historyTransfer.code");review();noHistory();canaryUnchanged();
            script("(()=>{document.querySelector('#backup-commit').click();return document.querySelector('#backup-commit').disabled&&!document.querySelector('#backup-confirm').checked;})()");noHistory();click("backup-back");await("!!document.querySelector('#android-welcome:not([hidden])')","transfer-cancel-welcome");noHistory();canaryUnchanged();
        });
        test("explicit confirmation imports seven days and the gap with fresh AES encryption and no job",()->{
            startRestore();enterCode("__historyTransfer.code");review();noHistory();click("backup-confirm");click("backup-commit");awaitDone(false);ownedState(false);canaryUnchanged();keyProof();
            portableHash=portableDigest();check(portableHash.equals(requiredHash("expectedPortableSha256")),"transfer-portable-hash-mismatch");fileHash=digest(read(cacheFile(BACKUP),FILE_CAP));
            if(args.containsKey("expectedSourceCiphertextSha256")){check(!cipherHash.equals(requiredHash("expectedSourceCiphertextSha256")),"transfer-identical-source-ciphertext");differentSourceCipher=true;}
            check(fileHash.equals(requiredHash("expectedEncryptedFileSha256")),"transfer-encrypted-file-mismatch");
            script("(()=>{return document.querySelector('#backup-storage').hidden&&document.querySelector('#backup-back').textContent.includes('Verbrauchstage');})()");click("backup-back");
            await("!!document.querySelector('#local-panel-overview:not([hidden])')&&document.querySelector('#local-day')?.options.length===7&&document.querySelector('.el-app')?.dataset.exampleProfile==='netz-noe'","transfer-restored-overview");canaryUnchanged();
        });
        test("repeating the same encrypted file preserves ciphertext, generation and paused consent",()->{
            String before=digest(read(historyFile(),4_800_036)),beforeGeneration=generation;
            finishActivity();launch();welcome();installFiles();forbidProfiles();startRestore();enterCode("__historyTransfer.code");review();click("backup-confirm");click("backup-commit");awaitDone(true);
            ownedState(false);check(beforeGeneration.equals(generation)&&before.equals(digest(read(historyFile(),4_800_036))),"transfer-duplicate-mutated");canaryUnchanged();
        });
        saveProof();retained=true;
    }
    private void fresh(boolean transferred)throws Exception{
        HouseholdV2Smoke.assertAllStoresAbsent(target);otherStoresAbsent(false);noHistory();check(!Files.exists(cacheFile(PROOF).toPath(),LinkOption.NOFOLLOW_LINKS),"transfer-existing-proof");
        if(transferred){check(cache.isDirectory(),"transfer-input-directory");Set<String> names=new HashSet<>(Arrays.asList(cache.list()));check(names.equals(new HashSet<>(Arrays.asList(BACKUP,CODE))),"transfer-unexpected-input-files");read(cacheFile(BACKUP),FILE_CAP);read(cacheFile(CODE),200);}
        else{check(!cache.exists(),"transfer-existing-output-directory");check(cache.mkdir(),"transfer-cache-create");}
        open();owns=true;
    }
    @SuppressWarnings({"rawtypes","unchecked"})private void open()throws Exception{
        Class<?> scenarioType=target.getClassLoader().loadClass("at.energieagent.austria.ExampleScenario");
        Object scenario=Enum.valueOf((Class)scenarioType,"NETZ_NOE");
        controller=invoke(method(controllerType,"open",Context.class,scenarioType),null,target,scenario);
        store=invoke(method(storeType,"open",Context.class,scenarioType),null,target,scenario);
    }
    private void connect()throws Exception{
        click("android-welcome-example");await("!!document.querySelector('#local-demo-profile')&&!document.querySelector('#local-demo-profile').disabled","transfer-example-mount");
        script("(()=>{const s=document.querySelector('#local-demo-profile');s.value='netz-noe';s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
        await("document.querySelector('.el-app')?.dataset.exampleProfile==='netz-noe'&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false'","transfer-noe-selected");
        click("local-demo-skip");await("!!document.querySelector('#local-navigation:not([hidden])')","transfer-noe-overview");
        click("local-tab-data");click("local-wn-example-start");await("document.querySelector('#local-wn-example-meter')?.options.length===2","transfer-example-meters");
        script("(()=>{const s=document.querySelector('#local-wn-example-meter');s.value="+JSONObject.quote(METER)+";s.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#local-wn-example-consent').click();document.querySelector('#local-wn-example-confirm').click();return true;})()");
        await("!document.querySelector('#local-wn-example-read')?.disabled&&!document.querySelector('#local-wn-history')?.hidden","transfer-example-confirmed");script("(()=>{document.querySelector('#local-wn-history').open=true;return true;})()");
    }
    @SuppressWarnings("unchecked")private void prepareGap()throws Exception{
        Object state=invoke(method(storeType,"read"),store);Map<String,Object> value=(Map<String,Object>)invoke(method(stateType,"toMap"),state);List<Map<String,Object>> pairs=(List<Map<String,Object>>)value.get("pairs");check(pairs.size()==7,"transfer-source-count");String date=(String)((Map<?,?>)pairs.get(0).get("day")).get("date");
        for(Map<String,Object> pair:pairs)for(String role:new String[]{"day","referenceDay"}){Object raw=pair.get(role);if(raw instanceof Map&&date.equals(((Map<?,?>)raw).get("date"))){Map<String,Object> day=(Map<String,Object>)raw;List<Map<String,Object>> rows=(List<Map<String,Object>>)day.get("intervals");check(rows.size()==((Number)day.get("expectedIntervals")).intValue(),"transfer-gap-source-full");rows.remove(0);day.put("receivedIntervals",rows.size());day.put("missingIntervals",1);day.put("complete",false);}}
        Object checked=invoke(method(stateType,"fromMap",Map.class),null,value);invoke(method(storeType,"write",stateType),store,checked);
    }
    private void installFiles()throws Exception{
        String file=new String(read(cacheFile(BACKUP),FILE_CAP),StandardCharsets.UTF_8),code=new String(read(cacheFile(CODE),200),StandardCharsets.UTF_8);check(file.startsWith("EAA-BACKUP-1:")&&file.length()<2_000_000&&code.length()<128,"transfer-input-bound");
        script("(()=>{window.__historyTransfer={file:"+JSONObject.quote(file)+",selected:"+JSONObject.quote(file)+",code:"+JSONObject.quote(code)+",profileCalls:0};const original=EnergyBackupPlatform;EnergyBackupPlatform={...original,files:{open:async()=>__historyTransfer.selected,save:async()=>{throw Error('fixture-export-not-allowed');}}};return true;})()");file=null;code=null;
    }
    private void forbidProfiles()throws Exception{
        script("(()=>{const forbidden=new Proxy({}, {get(){return()=>{__historyTransfer.profileCalls++;throw Error('fixture-profile-forbidden');};}});globalThis.HouseholdHost=forbidden;globalThis.InvoiceSetupHost=forbidden;globalThis.MeterDocumentsHost=forbidden;globalThis.HistoryBackupHost=forbidden;globalThis.WienerNetzeHost=forbidden;return globalThis.HouseholdHost===forbidden&&globalThis.InvoiceSetupHost===forbidden&&globalThis.MeterDocumentsHost===forbidden&&typeof NetzNoeHistoryBackupHost.snapshot==='function';})()");
    }
    private void startRestore()throws Exception{click("android-welcome-backup");await("!!document.querySelector('#backup-import:not([hidden])')","transfer-welcome-direct-import");script("(()=>{return !document.querySelector('#invoice-review')&&!document.querySelector('#backup-choice:not([hidden])')&&!document.querySelector('#local-navigation:not([hidden])');})()");click("backup-file");awaitUnlock();}
    private void awaitUnlock()throws Exception{await("!!document.querySelector('#backup-unlock:not([hidden])')&&document.querySelector('#backup-unlock-code').type==='password'","transfer-masked-code");}
    private void enterCode(String expression)throws Exception{script("(()=>{const input=document.querySelector('#backup-unlock-code');input.value="+expression+";input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#backup-open').click();return true;})()");}
    private void failedOpen()throws Exception{await("!!document.querySelector('#backup-unlock:not([hidden])')&&document.querySelector('#backup-status')?.textContent.includes('nicht geöffnet')&&!document.querySelector('#backup-review:not([hidden])')","transfer-invalid-file-rejected");}
    private void review()throws Exception{await("!!document.querySelector('#backup-review:not([hidden])')&&document.querySelector('#backup-review-summary')?.textContent.includes('7')&&document.querySelector('#backup-review-summary')?.textContent.includes('Netz Niederösterreich')&&document.querySelector('#backup-commit')?.disabled","transfer-history-preview");}
    private void awaitDone(boolean duplicate)throws Exception{await("!!document.querySelector('#backup-done:not([hidden])')&&document.querySelector('#backup-done-title')?.textContent.includes("+JSONObject.quote(duplicate?"bereits vorhanden":"übernommen")+")","transfer-history-done");}
    private void seedCanary()throws Exception{
        Class<?> type=target.getClassLoader().loadClass("at.energieagent.austria.HouseholdStorage");canaryStore=invoke(method(type,"open",Context.class),null,target);invoke(method(encryptedType,"write",String.class),canaryStore,CANARY);canaryHash=digest(read(canaryFile(),8192));
    }
    private void canaryUnchanged()throws Exception{
        if(canaryHash==null){otherStoresAbsent(false);return;}
        check(canaryHash.equals(digest(read(canaryFile(),8192))),"transfer-canary-cipher-changed");otherStoresAbsent(true);script("__historyTransfer.profileCalls===0");
    }
    private void noHistory()throws Exception{for(String suffix:new String[]{"",".bak",".new"})absent(new File(directory,HISTORY+suffix));check(!keys().containsAlias(KEY)&&scheduler().getPendingJob(JOB)==null,"transfer-unconfirmed-history-key-or-job");}
    private Map<String,Object> ownedState(boolean enabled)throws Exception{return ownedState(enabled,1);}
    private Map<String,Object> ownedState(boolean enabled,int expectedMissing)throws Exception{return ownedState(enabled,expectedMissing,true);}
    @SuppressWarnings("unchecked")private Map<String,Object> ownedState(boolean enabled,int expectedMissing,boolean checkSystemJob)throws Exception{
        Object state=invoke(method(storeType,"read"),store);check(state!=null,"transfer-history-absent");Map<String,Object> value=(Map<String,Object>)invoke(method(stateType,"toMap"),state);
        check("example".equals(value.get("mode"))&&METER.equals(value.get("meterId"))&&Boolean.valueOf(enabled).equals(value.get("enabled")),"transfer-history-binding");
        List<Map<String,Object>> pairs=(List<Map<String,Object>>)value.get("pairs");check(pairs.size()==7,"transfer-history-seven");int missing=0;for(Map<String,Object> pair:pairs)missing+=((Number)((Map<?,?>)pair.get("day")).get("missingIntervals")).intValue();check(missing==expectedMissing,"transfer-history-gap");
        generation=(String)value.get("generation");check(generation!=null&&generation.matches("[a-f0-9]{32}"),"transfer-generation");JobInfo job=scheduler().getPendingJob(JOB);
        if(checkSystemJob)check(enabled?job!=null&&generation.equals(job.getExtras().getString("generation")):job==null,"transfer-consent-job");if(!enabled)check("paused".equals(value.get("status")),"transfer-restored-paused");cipherHash=digest(read(historyFile(),4_800_036));return value;
    }
    private String portableDigest()throws Exception{
        String raw=string("(()=>{const r=JSON.parse(NetzNoeHistoryBackupHost.snapshot());if(!r.ok||!r.history||r.history.retentionDays!==30||EnergyExampleScenarios.forMeter(r.history.meterId).id!=='netz-noe')throw Error('fixture-snapshot');return JSON.stringify(EnergyBackupData.normalizeHistory(r.history,{now:Date.now(),allowExpired:true}));})()");return digest(raw.getBytes(StandardCharsets.UTF_8));
    }
    private void keyProof()throws Exception{
        SecretKey key=(SecretKey)keys().getKey(KEY,null);check(key!=null&&key.getEncoded()==null&&"AES".equals(key.getAlgorithm()),"transfer-nonexportable-key");KeyInfo info=(KeyInfo)SecretKeyFactory.getInstance("AES","AndroidKeyStore").getKeySpec(key,KeyInfo.class);check(info.getKeySize()==256,"transfer-key-size");
        String bytes=new String(read(historyFile(),4_800_036),StandardCharsets.ISO_8859_1);for(String marker:new String[]{METER,"referenceDay","intervals"})check(!bytes.contains(marker),"transfer-history-plaintext");
    }
    private void saveProof()throws Exception{
        JSONObject value=new JSONObject();value.put("version",1);value.put("scope","eaa-noe-history-transfer-fixture");value.put("role",role);value.put("generation",generation);value.put("portableSha256",portableHash);value.put("ciphertextSha256",cipherHash);value.put("encryptedFileSha256",fileHash);value.put("canarySha256",canaryHash==null?JSONObject.NULL:canaryHash);value.put("days",7);value.put("missingIntervals",1);
        check(!cacheFile(PROOF).exists(),"transfer-existing-owned-proof");write(cacheFile(PROOF),value.toString().getBytes(StandardCharsets.UTF_8));proofHash=digest(read(cacheFile(PROOF),2048));
    }
    private void existingProof()throws Exception{
        phase="existing-ownership-guard";proofHash=digest(read(cacheFile(PROOF),2048));check(proofHash.equals(requiredHash("expectedProofSha256")),"transfer-proof-hash");JSONObject p=new JSONObject(new String(read(cacheFile(PROOF),2048),StandardCharsets.UTF_8));
        check(p.length()==10&&p.getInt("version")==1&&"eaa-noe-history-transfer-fixture".equals(p.getString("scope"))&&p.getInt("days")==7&&p.getInt("missingIntervals")==1,"transfer-proof-schema");role=p.getString("role");check(Arrays.asList("source","target").contains(role),"transfer-proof-role");
        generation=p.getString("generation");check(generation.matches("[a-f0-9]{32}")&&generation.equals(args.getString("expectedGeneration")),"transfer-proof-generation");portableHash=p.getString("portableSha256");cipherHash=p.getString("ciphertextSha256");fileHash=p.getString("encryptedFileSha256");canaryHash=p.isNull("canarySha256")?null:p.getString("canarySha256");
        check(portableHash.equals(requiredHash("expectedPortableSha256"))&&cipherHash.equals(requiredHash("expectedCiphertextSha256"))&&fileHash.equals(requiredHash("expectedEncryptedFileSha256")),"transfer-proof-digests");
        check(role.equals("target")?canaryHash!=null&&canaryHash.equals(requiredHash("expectedCanarySha256")):canaryHash==null,"transfer-proof-canary");
        check(cipherHash.equals(digest(read(historyFile(),4_800_036)))&&fileHash.equals(digest(read(cacheFile(BACKUP),FILE_CAP))),"transfer-existing-cipher");otherStoresAbsent(canaryHash!=null);if(canaryHash!=null)check(canaryHash.equals(digest(read(canaryFile(),8192))),"transfer-existing-canary");open();
        String expected=generation;ownedState(role.equals("source"),1,false);check(expected.equals(generation),"transfer-existing-generation");keyProof();
    }
    private void verifyInstalled()throws Exception{
        String before=cipherHash;launch();welcome();check(before.equals(digest(read(historyFile(),4_800_036))),"transfer-restart-cipher-mutated");
        String actual=portableDigest();check(actual.equals(portableHash),"transfer-restart-portable-hash");ownedState(role.equals("source"),1,false);keyProof();if(canaryHash!=null)check(canaryHash.equals(digest(read(canaryFile(),8192))),"transfer-restart-canary");
        // A regular explicit NÖ reopening must use the encrypted stored day,
        // without first importing the backup again or using generated fallback.
        installFiles();forbidProfiles();connect();click("local-wn-example-overview");
        await("document.querySelector('.el-app')?.dataset.exampleProfile==='netz-noe'&&document.querySelector('#local-day')?.options.length===7&&document.querySelector('#local-total')?.textContent.includes('17,81')","transfer-direct-cold-noe-gap");
        // The selected scope has now reconciled its own prior opt-in. The
        // welcome page deliberately did not recreate any profile's job.
        ownedState(role.equals("source"));
        check(before.equals(digest(read(historyFile(),4_800_036))),"transfer-direct-reopen-mutated-cipher");canaryUnchanged();
        finishActivity();launch();welcome();
        installFiles();forbidProfiles();startRestore();enterCode("__historyTransfer.code");review();click("backup-confirm");click("backup-commit");awaitDone(true);click("backup-back");
        await("!!document.querySelector('#local-panel-overview:not([hidden])')&&document.querySelector('.el-app')?.dataset.exampleProfile==='netz-noe'&&document.querySelector('#local-day')?.options.length===7","transfer-cold-noe-overview");
        check(before.equals(digest(read(historyFile(),4_800_036))),"transfer-cold-duplicate-mutated-cipher");ownedState(role.equals("source"));canaryUnchanged();
    }
    private void cleanup()throws Exception{
        if(!owns)return;phase="cleanup";finishActivity();
        if(canaryHash!=null)check(canaryHash.equals(digest(read(canaryFile(),8192))),"transfer-cleanup-canary-changed");
        if(controller==null)open();invoke(method(controllerType,"clear"),controller);noHistory();
        if(canaryHash!=null){if(canaryStore==null){Class<?> type=target.getClassLoader().loadClass("at.energieagent.austria.HouseholdStorage");canaryStore=invoke(method(type,"open",Context.class),null,target);}check(CANARY.equals(invoke(method(encryptedType,"read"),canaryStore)),"transfer-cleanup-canary-content");invoke(method(encryptedType,"remove"),canaryStore);}
        HouseholdV2Smoke.assertAllStoresAbsent(target);otherStoresAbsent(false);
        if(cache.exists()){String[] names=cache.list();check(names!=null&&new HashSet<>(Arrays.asList(BACKUP,CODE,PROOF)).containsAll(Arrays.asList(names)),"transfer-cleanup-unowned-cache-file");for(String name:names){File own=cacheFile(name);path(own,true);check(own.isFile()&&own.delete()&&!own.exists(),"transfer-cleanup-file");}check(cache.delete()&&!cache.exists(),"transfer-cleanup-directory");}
        cleaned=true;owns=false;
    }
    private void otherStoresAbsent(boolean allowCanary)throws Exception{
        for(String name:new String[]{"household-v1.enc","invoice-setup-v1.enc","wienernetze-example-access-v1.enc","example-consumption-history-v1.enc"})for(String suffix:new String[]{"",".bak",".new"})absent(new File(directory,name+suffix));
        for(String suffix:new String[]{"",".bak",".new"})if(!allowCanary||!suffix.isEmpty())absent(new File(directory,"household-v2.enc"+suffix));absent(new File(directory,"meter-documents-v1"));
        KeyStore k=keys();for(String alias:new String[]{"last-manager-private-v1","energie-invoice-setup-v1","energie-meter-documents-v1","energie-example-history-v1"})check(!k.containsAlias(alias),"transfer-other-key");if(!allowCanary)check(!k.containsAlias("energie-household-v2"),"transfer-household-key");
        check(scheduler().getPendingJob(0x45414831)==null,"transfer-wiener-job-unexpected");
        java.util.Enumeration<String> names=k.aliases();int count=0;while(names.hasMoreElements()){check(++count<=16384,"transfer-key-scan-bound");check(!names.nextElement().startsWith("energie-wn-example-access-v1-"),"transfer-access-key");}
    }
    private void launch()throws Exception{
        check(activity==null,"transfer-activity-already-open");Intent intent=new Intent(Intent.ACTION_MAIN).setClassName(TARGET,"at.energieagent.austria.MainActivity").addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);activity=startActivitySync(intent);check(activity!=null,"transfer-activity-launch");
        AtomicReference<Throwable> failed=new AtomicReference<>();runOnMainSync(()->{try{Field f=activity.getClass().getDeclaredField("web");f.setAccessible(true);web=(WebView)f.get(activity);WebSettings s=web.getSettings();check(s.getJavaScriptEnabled()&&s.getBlockNetworkLoads()&&!s.getAllowFileAccess()&&!s.getAllowContentAccess()&&!s.getDomStorageEnabled()&&!s.getDatabaseEnabled()&&(activity.getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0,"transfer-webview-isolation");}catch(Throwable e){failed.set(e);}});check(failed.get()==null,"transfer-webview-inspection");
        await("document.readyState==='complete'&&location.href==='https://appassets.androidplatform.net/day.html'&&typeof EnergyBackupData==='object'&&typeof EnergyBackupCrypto==='object'","transfer-document-ready");
    }
    private void welcome()throws Exception{await("!!document.querySelector('#android-welcome:not([hidden])')&&!document.querySelector('#local-navigation')","transfer-welcome-required");}
    private void click(String id)throws Exception{script("(()=>{const e=document.getElementById("+JSONObject.quote(id)+");if(!e||e.disabled||e.hidden)return false;e.click();return true;})()");}
    private void script(String js)throws Exception{check("true".equals(evaluate(js)),"transfer-js-contract");}
    private String string(String js)throws Exception{Object value=new JSONTokener(evaluate(js)).nextValue();check(value instanceof String,"transfer-js-string");return(String)value;}
    private String evaluate(String js)throws Exception{CountDownLatch done=new CountDownLatch(1);AtomicReference<String> result=new AtomicReference<>();runOnMainSync(()->web.evaluateJavascript(js,value->{result.set(value);done.countDown();}));check(done.await(10,TimeUnit.SECONDS),"transfer-js-timeout");check(result.get()!=null,"transfer-js-empty");return result.get();}
    private void await(String js,String error)throws Exception{long deadline=SystemClock.uptimeMillis()+15000;while(SystemClock.uptimeMillis()<deadline){if("true".equals(evaluate("(()=>{try{return !!("+js+");}catch(e){return false;}})()")))return;Thread.sleep(50);}throw new HouseholdV2Smoke.FixedFailure(error);}
    private void finishActivity(){if(activity==null)return;Activity old=activity;runOnMainSync(old::finish);waitForIdleSync();activity=null;web=null;}
    private void test(String description,Action action)throws Exception{phase=description;action.run();passed++;log.append("PASS ").append(description).append('\n');}
    private JobScheduler scheduler(){JobScheduler value=target.getSystemService(JobScheduler.class);check(value!=null,"transfer-scheduler");return value;}
    private File cacheFile(String name){return new File(cache,name);}
    private File historyFile()throws Exception{File value=new File(directory,HISTORY);for(String suffix:new String[]{".bak",".new"})absent(new File(directory,HISTORY+suffix));return value;}
    private File canaryFile(){return new File(directory,"household-v2.enc");}
    private static void path(File value,boolean required)throws Exception{check(!Files.isSymbolicLink(value.toPath())&&value.getCanonicalFile().equals(value.getAbsoluteFile())&&(!required||value.exists()),"transfer-fixed-path");}
    private static void absent(File value)throws Exception{path(value,false);check(!Files.exists(value.toPath(),LinkOption.NOFOLLOW_LINKS),"transfer-unexpected-store");}
    private static byte[] read(File file,int cap)throws Exception{path(file,true);check(file.isFile()&&file.length()>0&&file.length()<=cap,"transfer-file-bound");try(FileInputStream in=new FileInputStream(file);ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){check(n>0&&out.size()+n<=cap,"transfer-read-bound");out.write(b,0,n);}return out.toByteArray();}}
    private static void write(File file,byte[] value)throws Exception{path(file,false);check(!file.exists(),"transfer-overwrite-refused");try(FileOutputStream out=new FileOutputStream(file)){out.write(value);out.getFD().sync();}}
    private String requiredHash(String name){String value=args.getString(name);check(value!=null&&value.matches("[a-f0-9]{64}"),"transfer-expected-hash-required");return value;}
    private static String digest(byte[] value)throws Exception{byte[] hash=MessageDigest.getInstance("SHA-256").digest(value);StringBuilder text=new StringBuilder(64);for(byte b:hash)text.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return text.toString();}
    private static KeyStore keys()throws Exception{KeyStore k=KeyStore.getInstance("AndroidKeyStore");k.load(null);return k;}
    private static Method method(Class<?> type,String name,Class<?>...types)throws Exception{Method m=type.getDeclaredMethod(name,types);m.setAccessible(true);return m;}
    private static Object invoke(Method method,Object owner,Object...values)throws Exception{try{return method.invoke(owner,values);}catch(InvocationTargetException e){Throwable cause=e.getCause();if(cause instanceof Exception)throw(Exception)cause;if(cause instanceof Error)throw(Error)cause;throw e;}}
    private static void check(boolean value,String code){HouseholdV2Smoke.check(value,code);}
}
