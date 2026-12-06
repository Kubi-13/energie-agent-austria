/* Two isolated browser contexts, actual Android boot + views + WebCrypto.
 * Native history and SAF are synthetic; Android device/keystore evidence is separate. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://history-backup.beispiel.test',NOW=Date.parse('2026-12-05T12:00:00Z'),METER='AT0010001010012345678901234567890',reports=[];
async function environment(browser,{seed=0,enabled=false,quality='measured',timerControl=false}={}){
 const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:360,height:705},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],external=[];
 page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(new URL(r.url()).origin!==origin)external.push(r.url());});
 await context.route('**/*',route=>{const url=new URL(route.request().url()),name=url.pathname.slice(1);
  if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
  const native=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
  const file=path.join(root,name==='day.html'?'android/web/day.html':native.includes(name)?'android/web/'+name:'dist/'+name);
  if(!fs.existsSync(file))return route.fulfill({status:404,body:''});return route.fulfill(name==='day.html'?{contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())}:{path:file});});
 await page.addInitScript(({now,seed,enabled,meter,quality,timerControl})=>{
  globalThis.__fakeNow=now;Date.now=()=>globalThis.__fakeNow;
  if(timerControl){const timers=new Map(),nativeTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>ms===120001?(timers.set('approval',()=>fn(...args)),123456789):nativeTimeout(fn,ms,...args);globalThis.__finishApprovalWait=()=>{globalThis.__fakeNow=now+120001;timers.get('approval')?.();};}
  const f=globalThis.__historyBackup={calls:[],forbidden:0,seed,enabled,exists:seed>0,history:null,revision:'a'.repeat(64),planned:null,input:null,saved:null,failRestore:false,session:null,selected:null,seq:0};
  function forbidden(){f.forbidden++;throw Error('Private stores and network are forbidden in history recovery');}
  globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
  for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
  globalThis.MeterDocumentsHost={request:forbidden,cancel:forbidden};globalThis.InvoiceHost={requestImage:forbidden,cancelImage:forbidden};globalThis.HouseholdHost={read:forbidden,write:forbidden,remove:forbidden};globalThis.EnergyAndroidHost={read:forbidden,write:forbidden,remove:forbidden};
  globalThis.InvoiceSetupHost={read:forbidden,save:forbidden,clear:forbidden};
  function dateAt(i){return new Date(Date.parse(EnergyDayAnalysis.yesterday(now)+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);}
  function pair(date){const day=EnergyDayAnalysis.exampleForDate(date),referenceDay=EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date));for(const current of [day,referenceDay])for(const interval of current.intervals)interval.quality=quality;return{day,referenceDay};}
  function seedHistory(){if(f.exists&&!f.history)f.history=JSON.parse(JSON.stringify(EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId:meter,pairs:Array.from({length:seed},(_,i)=>{const p=pair(dateAt(i));if(EnergyDayAnalysis.daysAgo(p.referenceDay.date,now)>30)p.referenceDay=null;return p;})},{now})));}
  const fail=code=>JSON.stringify({ok:false,code});
  function historyMetadata(){seedHistory();return{state:f.exists?'ready':'absent',enabled:f.enabled,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:f.enabled?'waiting':f.exists?'paused':'never',pairs:f.history?.pairs||[]};}
  function history(type,token,confirmed){f.calls.push(type);if(token!==f.session||!f.selected)return fail('confirmation-required');
   if(type!=='history-status'&&confirmed!==true)return fail('confirmation-required');
   if(type==='history-once'&&!f.exists){f.exists=true;f.enabled=false;f.history=JSON.parse(JSON.stringify(EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId:meter,pairs:Array.from({length:7},(_,i)=>pair(dateAt(i)))},{now})));}
   if(type==='history-enable'){f.exists=true;f.enabled=true;seedHistory();}
   if(type==='history-pause')f.enabled=false;
   if(type==='history-clear'){f.exists=false;f.enabled=false;f.history=null;}
   return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,history:historyMetadata()});}
  function read(token,date){f.calls.push('day');if(token!==f.session||!f.selected)return fail('confirmation-required');const p=pair(date);return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,status:'ready',...p});}
  globalThis.WienerNetzeHost={beginExample(){f.calls.push('begin');f.session=String(++f.seq).padStart(32,'0');f.selected=null;return JSON.stringify({ok:true,mode:'example',session:f.session,meters:[{id:meter,label:'Beispiel 1'}],status:'select-meter'});},
   confirmExample(token,id,confirmed){f.calls.push('confirm');if(token!==f.session||id!==meter||confirmed!==true)return fail('confirmation-required');f.selected=id;return JSON.stringify({ok:true,mode:'example',session:token,meterId:id,status:'ready'});},
   readYesterdayExample:token=>read(token,dateAt(0)),readDayExample:read,
   disconnectExample(token){f.calls.push('disconnect');if(f.failDisconnect)return fail('unavailable');if(token===f.session){f.session=null;f.selected=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
   accessStatusExample(token){return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.selected,access:'absent'});},saveAccessExample:forbidden,rotateAccessExample:forbidden,clearAccessExample:forbidden,
   historySnapshotExample:token=>history('history-status',token),storeHistoryOnceExample:(token,confirmed)=>history('history-once',token,confirmed),enableHistoryExample:(token,confirmed)=>history('history-enable',token,confirmed),pauseHistoryExample:(token,confirmed)=>history('history-pause',token,confirmed),clearHistoryExample:(token,confirmed)=>history('history-clear',token,confirmed)};
  function plan(data){seedHistory();const current=EnergyBackupData.normalizeHistory(data,{now}),total=current.pairs.length,same=!!f.history&&JSON.stringify(f.history)===JSON.stringify(current)&&total>0;
   if(total&&f.history&&!same||total&&f.enabled&&!f.history)throw Error('conflict');
   return{ok:true,revision:f.revision,imported:same?0:total,skipped:same?total:0,total,expired:data.pairs.length-total,alreadyPresent:same,paused:same?!f.enabled:true,meterLabel:'…'+data.meterId.slice(-6)};}
  globalThis.HistoryBackupHost={snapshot(){f.calls.push('backup-snapshot');seedHistory();return JSON.stringify({ok:true,history:f.history,revision:f.revision});},
   planRestore(text){f.calls.push('backup-plan');try{const data=JSON.parse(text),result=plan(data);f.planned={text,revision:f.revision};return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}},
   restore(text,rev,confirmed){f.calls.push('backup-restore');if(!confirmed)return fail('confirmation-required');if(f.failRestore)return fail('history-backup-conflict');
    if(!f.planned||f.planned.text!==text||f.planned.revision!==rev||rev!==f.revision)return fail('history-backup-target-changed');
    try{const data=JSON.parse(text),result=plan(data);if(result.imported){f.history=JSON.parse(JSON.stringify(EnergyBackupData.normalizeHistory(data,{now})));f.exists=true;f.enabled=false;f.revision='b'.repeat(64);result.revision=f.revision;}f.planned=null;return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}}};
  globalThis.BackupHost={open(requestId){f.calls.push('file-open');queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:f.input===null?{requestId,status:'cancelled'}:{requestId,status:'ok',text:f.input}})));},
   save(text,requestId){f.calls.push('file-save');if(!f.cancelSave)f.saved=text;queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId,status:f.cancelSave?'cancelled':'ok'}})));},cancel(){f.calls.push('file-cancel');}};
 },{now:NOW,seed,enabled,meter:METER,quality,timerControl});
 await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
 return{page,context,async finish(name){assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await page.evaluate(()=>__historyBackup.forbidden),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  reports.push({name,passed:true,actualAndroidBootAndViews:true,actualWebCrypto:true,nativeHistory:'synthetic',nativeFiles:'synthetic',privateStoreAccess:0,externalRequests:0,providerConnection:false,androidEncryptionProof:false});await context.close();}};
}
async function ready(page){await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');}
async function loadFile(page,cipher,code){await page.evaluate(value=>{__historyBackup.input=value;},cipher);await page.locator('#backup-file').click();await page.locator('#backup-unlock-code').waitFor({state:'visible'});await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();}

async function visiblePrimary(page,selector,{initial=false}={}){
 const locator=page.locator(selector);await locator.waitFor({state:'visible'});
 if(!initial)await locator.scrollIntoViewIfNeeded();
 const rect=await locator.boundingBox(),nav=await page.locator('#local-navigation').isVisible()?await page.locator('#local-navigation').boundingBox():null;
 assert.ok(rect.height>=44,selector+' touch height');assert.ok(rect.y>=0&&rect.y+rect.height<=(nav?nav.y:705)+1,selector+' fully above navigation');
 return{selector,rect,nav};
}
async function guided(page){
 await page.locator('#android-welcome-example').click();await ready(page);
 assert.equal(await page.locator('#local-demo-step').textContent(),'Schritt 1 von 3 · Beispielübung');
 await visiblePrimary(page,'#local-demo-next',{initial:true});await page.locator('#local-demo-next').click();
 assert.equal(await page.locator('#local-demo-confirm-next').isDisabled(),true);
 await page.locator('#local-demo-confirm').check();await visiblePrimary(page,'#local-demo-confirm-next',{initial:true});await page.locator('#local-demo-confirm-next').click();await ready(page);
 assert.equal(await page.locator('#local-demo-assistant').getAttribute('data-approval-status'),'waiting');assert.equal(await page.evaluate(()=>__historyBackup.calls.length),0);
 await visiblePrimary(page,'#local-demo-approval-grant');await page.locator('#local-demo-approval-grant').click();await ready(page);
 assert.match(await page.locator('#local-demo-title').textContent(),/bereit/);await visiblePrimary(page,'#local-demo-open-overview',{initial:true});await page.locator('#local-demo-open-overview').click();await ready(page);
}
async function main(){const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
 try{
  const source=await environment(browser),s=source.page;await guided(s);
  await s.waitForFunction(()=>document.querySelector('#local-navigation')?.dataset.columns==='4');
  const nav=await s.locator('#local-navigation').boundingBox();assert.ok(nav.height<85);assert.equal(await s.locator('#local-total').isVisible(),true);
  await s.locator('#local-demo-overview-next').click();await visiblePrimary(s,'#local-basic-agent-action',{initial:true});
  assert.match(await s.locator('#local-basic-agent-text').textContent(),/./);await s.locator('#local-basic-agent-action').click();
  await visiblePrimary(s,'#local-demo-save',{initial:true});assert.equal(await s.locator('#local-wn-example').isVisible(),false);
  await s.locator('#local-demo-save').click();await ready(s);assert.equal(await s.evaluate(()=>__historyBackup.enabled),false);assert.equal(await s.evaluate(()=>__historyBackup.history.pairs.length),7);
  assert.equal(await s.evaluate(()=>__historyBackup.calls.filter(x=>x==='history-once').length),1);
  await s.locator('#local-demo-backup').click();await s.locator('#backup-rescue-code').waitFor({state:'visible'});
  const code=(await s.locator('#backup-rescue-code').textContent()).trim();await s.locator('#backup-code-check').fill(code.replace(/ /g,'').slice(-8));await s.locator('#backup-code-kept').check();await s.evaluate(()=>__historyBackup.cancelSave=true);await s.locator('#backup-save').click();await s.waitForFunction(()=>document.querySelector('#backup-status').textContent.includes('Speichern abgebrochen'));assert.equal(await s.locator('#backup-done').isVisible(),false);assert.equal(await s.evaluate(()=>__historyBackup.saved),null);await s.evaluate(()=>__historyBackup.cancelSave=false);await s.locator('#backup-save').click();await s.locator('#backup-done').waitFor({state:'visible'});
  const cipher=await s.evaluate(()=>__historyBackup.saved);assert.ok(cipher.startsWith('EAA-BACKUP-1:'));assert.doesNotMatch(cipher,/meterId|pairs|retentionDays/);
  await source.finish('guided-360x705-setup-overview-agent-one-time-save-and-encrypted-backup');
  const target=await environment(browser),t=target.page;await t.locator('#android-welcome-backup').click();await loadFile(t,cipher,code);await t.locator('#backup-review').waitFor({state:'visible'});
  await t.locator('#backup-confirm').check();await t.locator('#backup-commit').click();await t.locator('#backup-done').waitFor({state:'visible'});await t.locator('#backup-back').click();await ready(t);
  assert.equal(await t.locator('#local-demo-assistant').isVisible(),false);assert.equal(await t.locator('#local-day option').count(),7);assert.equal(await t.evaluate(()=>__historyBackup.enabled),false);
  assert.equal(await t.evaluate(()=>__historyBackup.calls.includes('begin')),false);await target.finish('restored-example-history-opens-overview-without-wizard-or-daily-consent');
  const large=await environment(browser),l=large.page;await l.evaluate(()=>document.documentElement.style.fontSize='27px');await l.locator('#android-welcome-example').click();await ready(l);
  await visiblePrimary(l,'#local-demo-next');await l.locator('#local-demo-next').click();await l.locator('#local-demo-confirm').check();await visiblePrimary(l,'#local-demo-confirm-next');await l.locator('#local-demo-confirm-next').click();await ready(l);await visiblePrimary(l,'#local-demo-approval-grant');await l.locator('#local-demo-approval-grant').click();await ready(l);await l.locator('#local-demo-open-overview').click();
  await l.waitForFunction(()=>document.querySelector('#local-navigation')?.dataset.columns==='2');
  const largeNav=await l.locator('#local-navigation').boundingBox();for(const id of ['overview','contract','agent','data']){const box=await l.locator('#local-tab-'+id).boundingBox();assert.ok(box.height>=44);}
  await l.locator('#local-demo-overview-next').click();await visiblePrimary(l,'#local-basic-agent-action');
  assert.ok((await l.locator('#local-basic-agent-action').boundingBox()).y+52<largeNav.y+1);await large.finish('large-font-wrapped-labelled-navigation-scrolls-actions-clear-of-bottom-bar');
  const skip=await environment(browser),k=skip.page;await k.locator('#android-welcome-example').click();await ready(k);await k.locator('#local-demo-skip').click();assert.equal(await k.locator('#local-demo-assistant').isVisible(),false);assert.equal(await k.evaluate(()=>__historyBackup.calls.length),0);await skip.finish('explicit-skip-does-not-connect-save-or-read-private-profile');
  const interrupted=await environment(browser,{timerControl:true}),i=interrupted.page;
  await i.locator('#android-welcome-example').click();await ready(i);await i.locator('#local-demo-next').click();await i.locator('#local-demo-confirm').check();await i.locator('#local-demo-confirm-next').click();
  await i.locator('#local-demo-portal').waitFor({state:'visible'});await i.locator('#local-demo-approval-reject').click();assert.equal(await i.locator('#local-demo-assistant').getAttribute('data-approval-status'),'rejected');assert.deepEqual(await i.evaluate(()=>__historyBackup.calls),[]);
  await i.locator('#local-demo-confirm-next').click();await i.locator('#local-demo-portal').waitFor({state:'visible'});await i.locator('#local-demo-approval-cancel').click();assert.equal(await i.locator('#local-demo-assistant').getAttribute('data-approval-status'),'idle');assert.deepEqual(await i.evaluate(()=>__historyBackup.calls),[]);
  await i.locator('#local-demo-confirm-next').click();await i.locator('#local-demo-portal').waitFor({state:'visible'});await i.evaluate(()=>__finishApprovalWait());assert.equal(await i.locator('#local-demo-assistant').getAttribute('data-approval-status'),'timeout');assert.deepEqual(await i.evaluate(()=>__historyBackup.calls),[]);
  await i.locator('#local-demo-confirm-next').click();await i.locator('#local-demo-portal').waitFor({state:'visible'});await i.evaluate(()=>dispatchEvent(new Event('eaa-android-back',{cancelable:true})));assert.equal(await i.locator('#local-demo-step').textContent(),'Schritt 1 von 3 · Beispielübung');assert.deepEqual(await i.evaluate(()=>__historyBackup.calls),[]);
  await i.locator('#local-demo-next').click();await i.locator('#local-demo-confirm').check();await i.locator('#local-demo-confirm-next').click();await i.locator('#local-demo-approval-grant').click();await ready(i);await i.locator('#local-demo-open-overview').click();await i.locator('#local-tab-data').click();const readBeforeRevoke=await i.evaluate(()=>__historyBackup.calls.filter(x=>x==='day').length);await i.locator('#local-approval-revoke').click();await ready(i);assert.equal(await i.locator('#local-approval-card').getAttribute('data-approval-status'),'revoked');assert.equal(await i.evaluate(()=>__historyBackup.calls.filter(x=>x==='day').length),readBeforeRevoke);
  await i.locator('#local-approval-practice').click();await i.locator('#local-demo-next').click();await i.locator('#local-demo-confirm').check();await i.locator('#local-demo-confirm-next').click();await i.locator('#local-demo-approval-grant').click();await ready(i);await i.locator('#local-demo-open-overview').click();await i.locator('#local-tab-data').click();await i.locator('#local-approval-more').evaluate(el=>el.open=true);await i.locator('#local-approval-expire').click();await ready(i);assert.equal(await i.locator('#local-approval-card').getAttribute('data-approval-status'),'expired');
  await interrupted.finish('offline-example-grant-reject-cancel-timeout-back-revoke-expiry-never-accesses-private-stores');
  const failedDisconnect=await environment(browser),d=failedDisconnect.page;await guided(d);await d.locator('#local-tab-data').click();await d.evaluate(()=>__historyBackup.failDisconnect=true);await d.locator('#local-approval-revoke').click();await ready(d);assert.match(await d.locator('#local-status').textContent(),/noch nicht bestätigt/);assert.match(await d.locator('#local-status').textContent(),/erneut/);assert.equal(await d.locator('#local-wn-example-disconnect').isVisible(),true);await failedDisconnect.finish('failed-example-disconnect-never-confirms-stopped-background-updates');
  for(const quality of ['substitute','provisional','unknown']){
   const fixture=await environment(browser,{quality}),q=fixture.page;await guided(q);
   const label={substitute:'Ersatzwerte',provisional:'Vorläufig',unknown:'Unbestätigt'}[quality];assert.match(await q.locator('#local-quality').textContent(),new RegExp(label));assert.match(await q.locator('#local-data-coverage').textContent(),/96 von 96/);
   await q.locator('#local-advanced-view').check();assert.match(await q.locator('.el-day-metric').last().textContent(),/Nicht sicher bestimmbar/);if(quality!=='substitute')assert.equal(await q.locator('#local-cost').isVisible(),false);
   await q.locator('#local-demo-overview-next').click();assert.match(await q.locator('#local-agent-quality').textContent(),new RegExp(label));assert.match(await q.locator('#local-agent-quality').textContent(),/keine sicheren/);
   await fixture.finish('raw-'+quality+'-fixture-separates-quality-from-completeness-and-blocks-peak-claims');
  }
  console.log(JSON.stringify({passed:true,reports},null,2));
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
