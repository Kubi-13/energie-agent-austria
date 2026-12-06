/* Two isolated browser contexts, actual Android boot + views + WebCrypto.
 * Native history and SAF are synthetic; Android device/keystore evidence is separate. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://history-backup.beispiel.test',NOW=Date.parse('2026-12-05T12:00:00Z'),METER='AT0010001010012345678901234567890',reports=[];
async function environment(browser,{seed=0,enabled=false}={}){
 const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],external=[];
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(new URL(r.url()).origin!==origin)external.push(r.url());});
 await context.route('**/*',route=>{const url=new URL(route.request().url()),name=url.pathname.slice(1);
  if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
  const native=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
  const file=path.join(root,name==='day.html'?'android/web/day.html':native.includes(name)?'android/web/'+name:'dist/'+name);
  if(!fs.existsSync(file))return route.fulfill({status:404,body:''});return route.fulfill(name==='day.html'?{contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@','0.17.47')}:{path:file});});
 await page.addInitScript(({now,seed,enabled,meter})=>{
  Date.now=()=>now;
  const f=globalThis.__historyBackup={calls:[],forbidden:0,seed,enabled,exists:seed>0,history:null,revision:'a'.repeat(64),planned:null,input:null,saved:null,failRestore:false,session:null,selected:null,seq:0};
  function forbidden(){f.forbidden++;throw Error('Private stores and network are forbidden in history recovery');}
  globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
  for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
  globalThis.HouseholdHost={read:forbidden,write:forbidden,remove:forbidden};globalThis.EnergyAndroidHost={read:forbidden,write:forbidden,remove:forbidden};
  globalThis.InvoiceSetupHost={read:forbidden,save:forbidden,clear:forbidden};
  function dateAt(i){return new Date(Date.parse(EnergyDayAnalysis.yesterday(now)+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);}
  function pair(date){return{day:EnergyDayAnalysis.exampleForDate(date),referenceDay:EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date))};}
  function seedHistory(){if(f.exists&&!f.history)f.history=JSON.parse(JSON.stringify(EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId:meter,pairs:Array.from({length:seed},(_,i)=>{const p=pair(dateAt(i));if(EnergyDayAnalysis.daysAgo(p.referenceDay.date,now)>30)p.referenceDay=null;return p;})},{now})));}
  const fail=code=>JSON.stringify({ok:false,code});
  function historyMetadata(){seedHistory();return{state:f.exists?'ready':'absent',enabled:f.enabled,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:f.enabled?'waiting':f.exists?'paused':'never',pairs:f.history?.pairs||[]};}
  function history(type,token,confirmed){f.calls.push(type);if(token!==f.session||!f.selected)return fail('confirmation-required');
   if(type!=='history-status'&&confirmed!==true)return fail('confirmation-required');
   if(type==='history-enable'){f.exists=true;f.enabled=true;seedHistory();}
   if(type==='history-pause')f.enabled=false;
   if(type==='history-clear'){f.exists=false;f.enabled=false;f.history=null;}
   return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,history:historyMetadata()});}
  function read(token,date){f.calls.push('day');if(token!==f.session||!f.selected)return fail('confirmation-required');const p=pair(date);return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,status:'ready',...p});}
  globalThis.WienerNetzeHost={beginExample(){f.calls.push('begin');f.session=String(++f.seq).padStart(32,'0');f.selected=null;return JSON.stringify({ok:true,mode:'example',session:f.session,meters:[{id:meter,label:'Beispiel 1'}],status:'select-meter'});},
   confirmExample(token,id,confirmed){f.calls.push('confirm');if(token!==f.session||id!==meter||confirmed!==true)return fail('confirmation-required');f.selected=id;return JSON.stringify({ok:true,mode:'example',session:token,meterId:id,status:'ready'});},
   readYesterdayExample:token=>read(token,dateAt(0)),readDayExample:read,
   disconnectExample(token){f.calls.push('disconnect');if(token===f.session){f.session=null;f.selected=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
   accessStatusExample(token){return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,access:'absent'});},saveAccessExample:forbidden,rotateAccessExample:forbidden,clearAccessExample:forbidden,
   historySnapshotExample:token=>history('history-status',token),enableHistoryExample:(token,confirmed)=>history('history-enable',token,confirmed),pauseHistoryExample:(token,confirmed)=>history('history-pause',token,confirmed),clearHistoryExample:(token,confirmed)=>history('history-clear',token,confirmed)};
  function plan(data){seedHistory();const current=EnergyBackupData.normalizeHistory(data,{now}),total=current.pairs.length,same=!!f.history&&JSON.stringify(f.history)===JSON.stringify(current)&&total>0;
   if(total&&f.history&&!same||total&&f.enabled&&!f.history)throw Error('conflict');
   return{ok:true,revision:f.revision,imported:same?0:total,skipped:same?total:0,total,expired:data.pairs.length-total,alreadyPresent:same,paused:same?!f.enabled:true,meterLabel:'…'+data.meterId.slice(-6)};}
  globalThis.HistoryBackupHost={snapshot(){f.calls.push('backup-snapshot');seedHistory();return JSON.stringify({ok:true,history:f.history,revision:f.revision});},
   planRestore(text){f.calls.push('backup-plan');try{const data=JSON.parse(text),result=plan(data);f.planned={text,revision:f.revision};return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}},
   restore(text,rev,confirmed){f.calls.push('backup-restore');if(!confirmed)return fail('confirmation-required');if(f.failRestore)return fail('history-backup-conflict');
    if(!f.planned||f.planned.text!==text||f.planned.revision!==rev||rev!==f.revision)return fail('history-backup-target-changed');
    try{const data=JSON.parse(text),result=plan(data);if(result.imported){f.history=JSON.parse(JSON.stringify(EnergyBackupData.normalizeHistory(data,{now})));f.exists=true;f.enabled=false;f.revision='b'.repeat(64);result.revision=f.revision;}f.planned=null;return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}}};
  globalThis.BackupHost={open(requestId){f.calls.push('file-open');queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:f.input===null?{requestId,status:'cancelled'}:{requestId,status:'ok',text:f.input}})));},
   save(text,requestId){f.calls.push('file-save');f.saved=text;queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId,status:'ok'}})));},cancel(){f.calls.push('file-cancel');}};
 },{now:NOW,seed,enabled,meter:METER});
 await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
 return{page,context,async finish(name){assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await page.evaluate(()=>__historyBackup.forbidden),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  reports.push({name,passed:true,actualAndroidBootAndViews:true,actualWebCrypto:true,nativeHistory:'synthetic',nativeFiles:'synthetic',privateStoreAccess:0,externalRequests:0,providerConnection:false,androidEncryptionProof:false});await context.close();}};
}
async function ready(page){await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');}
async function loadFile(page,cipher,code){await page.evaluate(value=>{__historyBackup.input=value;},cipher);await page.locator('#backup-file').click();await page.locator('#backup-unlock-code').waitFor({state:'visible'});await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();}
async function main(){const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
 try{
  const source=await environment(browser,{seed:7,enabled:true}),s=source.page;
  assert.deepEqual(await s.evaluate(()=>__historyBackup.calls),[]);await s.locator('#android-welcome-example').click();await s.locator('#local-demo-skip').click();await s.locator('#local-tab-data').click();
  await s.locator('#local-wn-example-start').click();await s.locator('#local-wn-example-meter').selectOption(METER);await s.locator('#local-wn-example-consent').check();await s.locator('#local-wn-example-confirm').click();await ready(s);
  await s.locator('#local-wn-history > summary').click();await s.locator('#local-wn-history-backup').click();await s.locator('#backup-rescue-code').waitFor({state:'visible'});
  const code=(await s.locator('#backup-rescue-code').textContent()).trim();assert.ok(code.length>36);assert.equal(await s.locator('#backup-practice').isVisible(),false);
  assert.match(await s.locator('#backup-export-summary').textContent(),/7 gespeicherte Beispieltage/);
  await s.locator('#backup-code-check').fill(code.replace(/ /g,'').slice(-8));await s.locator('#backup-code-kept').check();await s.locator('#backup-save').click();await s.locator('#backup-done').waitFor({state:'visible'});
  const cipher=await s.evaluate(()=>__historyBackup.saved);assert.ok(cipher.startsWith('EAA-BACKUP-1:'));assert.doesNotMatch(cipher,/meterId|pairs|retentionDays/);
  assert.match(await s.locator('#backup-done-text').textContent(),/gespeicherte erfundene Verbrauchstage/);assert.equal(await s.evaluate(()=>__historyBackup.enabled),true);
  await source.finish('separate-history-export-through-real-WebCrypto-without-changing-source-consent');

  const target=await environment(browser),t=target.page;
  await t.locator('#android-welcome-backup').click();await t.locator('#backup-import').waitFor({state:'visible'});
  assert.deepEqual(await t.evaluate(()=>__historyBackup.calls),[]);
  // Timer/visibility maintenance while the file type is unknown must not open a household.
  await t.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));assert.equal(await t.evaluate(()=>__historyBackup.forbidden),0);
  const wrong=await t.evaluate(()=>EnergyBackupCrypto.createCode());await loadFile(t,cipher,wrong);
  await t.waitForFunction(()=>document.getElementById('backup-status').textContent.includes('konnte nicht geöffnet'));
  assert.equal(await t.evaluate(()=>__historyBackup.calls.includes('backup-plan')),false);
  await t.locator('#backup-other-file').click();
  const envelope=JSON.parse(cipher.slice(13));envelope.data=(envelope.data[0]==='A'?'B':'A')+envelope.data.slice(1);
  await loadFile(t,'EAA-BACKUP-1:'+JSON.stringify(envelope),code);await t.waitForFunction(()=>document.getElementById('backup-status').textContent.includes('konnte nicht geöffnet'));
  assert.equal(await t.evaluate(()=>__historyBackup.calls.includes('backup-plan')),false);
  await t.locator('#backup-other-file').click();await loadFile(t,cipher,code);await t.locator('#backup-review').waitFor({state:'visible'});
  assert.equal(await t.locator('#backup-commit').isDisabled(),true);assert.equal(await t.evaluate(()=>__historyBackup.exists),false);
  assert.match(await t.locator('#backup-review-summary').textContent(),/7 gespeicherte Beispieltage/);
  assert.match(await t.locator('#backup-review-summary').textContent(),/Tägliche Aktualisierung auf neuem Gerät ausgeschaltet/);
  await t.locator('#backup-back').click();await t.locator('#android-welcome-title').waitFor({state:'visible'});assert.equal(await t.evaluate(()=>__historyBackup.exists),false);
  await t.locator('#android-welcome-backup').click();await loadFile(t,cipher,code);await t.locator('#backup-review').waitFor({state:'visible'});
  await t.locator('#backup-confirm').check();await t.locator('#backup-commit').click();await t.locator('#backup-done').waitFor({state:'visible'});
  assert.equal(await t.locator('#backup-storage').isVisible(),false);assert.match(await t.locator('#backup-done-title').textContent(),/Verbrauchstage übernommen/);
  assert.equal(await t.evaluate(()=>__historyBackup.history.pairs.length),7);assert.equal(await t.evaluate(()=>__historyBackup.enabled),false);
  assert.equal(await t.evaluate(()=>__historyBackup.calls.filter(x=>x==='backup-restore').length),1);
  await t.locator('#backup-back').click();await t.locator('#local-tab-overview').waitFor({state:'visible'});await ready(t);
  assert.equal(await t.locator('#local-day option').count(),7);assert.equal(await t.locator('#local-day').inputValue(),'2026-12-04');
  await t.locator('#local-tab-agent').click();assert.ok((await t.locator('#local-insights').textContent()).length>0);
  assert.equal(await t.evaluate(()=>__historyBackup.calls.includes('begin')),false);assert.equal(await t.evaluate(()=>__historyBackup.calls.includes('history-enable')),false);
  await target.finish('fresh-target-wrong-code-tamper-preview-cancel-confirmed-paused-restore-and-agent-with-zero-profile-access');

  const repeat=await environment(browser,{seed:7,enabled:true}),r=repeat.page;await r.locator('#android-welcome-backup').click();await loadFile(r,cipher,code);await r.locator('#backup-review').waitFor({state:'visible'});
  assert.match(await r.locator('#backup-replace-note').textContent(),/bleibt unverändert/);await r.locator('#backup-confirm').check();await r.locator('#backup-commit').click();await r.locator('#backup-done').waitFor({state:'visible'});
  assert.match(await r.locator('#backup-done-title').textContent(),/bereits vorhanden/);assert.match(await r.locator('#backup-done-text').textContent(),/bleibt unverändert/);assert.equal(await r.evaluate(()=>__historyBackup.enabled),true);
  await repeat.finish('identical-existing-active-history-is-idempotent-and-keeps-local-consent');

  const fail=await environment(browser),q=fail.page;await q.locator('#android-welcome-backup').click();await loadFile(q,cipher,code);await q.locator('#backup-review').waitFor({state:'visible'});
  await q.evaluate(()=>{__historyBackup.failRestore=true;});await q.locator('#backup-confirm').check();await q.locator('#backup-commit').click();await q.waitForFunction(()=>document.getElementById('backup-status').textContent.includes('konnte nicht bestätigt'));
  assert.equal(await q.evaluate(()=>__historyBackup.exists),false);assert.equal(await q.locator('#backup-done').isVisible(),false);
  await fail.finish('native-conflict-after-preview-never-claims-restored-or-changes-target');
  console.log(JSON.stringify({passed:true,reports},null,2));
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
