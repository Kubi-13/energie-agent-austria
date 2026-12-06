/* Two explicit invented profiles through the actual Android boot/views and
 * actual WebCrypto. Native data, jobs and file picker are synthetic RAM ports. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://example-profiles.beispiel.test',NOW=Date.parse('2026-12-06T12:00:00Z'),reports=[];
const output=process.env.EAA_TEST_OUTPUT?path.resolve(process.env.EAA_TEST_OUTPUT):path.join(root,'output/Android-Pilot-0.17.52/UI-Browser');
async function environment(browser,{seed={},font=18,missingNoeBackup=false}={}){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:360,height:705},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'}),page=await context.newPage(),errors=[],external=[];
  page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));context.on('request',request=>{if(new URL(request.url()).origin!==origin)external.push(request.url());});
  await context.route('**/*',route=>{const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..')||url.search)return route.abort();
    const native=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
    const file=path.join(root,name==='day.html'?'android/web/day.html':native.includes(name)?'android/web/'+name:'dist/'+name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});return route.fulfill(name==='day.html'?{contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())}:{path:file});
  });
  await page.addInitScript(({now,seed,missingNoeBackup})=>{
    Date.now=()=>now;
    const all=globalThis.__scenarios={states:{},privateCalls:0,networkCalls:0,fileInput:null,fileSaved:null,fileSaves:0,cancelSave:false,beginSwitch:false,ownCanary:'SYNTHETIC-OLD-PROFILE-UNCHANGED'};
    const forbidden=()=>{all.privateCalls++;throw Error('Own and old profiles are forbidden');};
    for(const name of ['EnergyAndroidHost','HouseholdHost','InvoiceSetupHost'])globalThis[name]={read:forbidden,write:forbidden,remove:forbidden,save:forbidden,clear:forbidden};
    const network=()=>{all.networkCalls++;throw Error('External data access forbidden');};
    globalThis.fetch=network;globalThis.XMLHttpRequest=network;globalThis.WebSocket=network;
    for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:network,configurable:true});
    const copy=value=>JSON.parse(JSON.stringify(value)),fail=code=>JSON.stringify({ok:false,code});
    function state(id){return all.states[id]||(all.states[id]={id,calls:[],session:null,meter:null,seq:0,cache:{},history:seed[id]?.history?copy(seed[id].history):null,enabled:seed[id]?.enabled===true,revision:(id==='netz-noe'?'b':'a').repeat(64),plan:null});}
    function dateAt(index){return new Date(Date.parse(EnergyDayAnalysis.yesterday(now)+'T00:00:00Z')-index*86400000).toISOString().slice(0,10);}
    function pair(id,date){const existing=state(id).history?.pairs.find(value=>value.day.date===date);if(existing)return copy(existing);
      const day=EnergyDayAnalysis.exampleForDate(date),referenceDay=EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date));for(const current of [day,referenceDay])for(const row of current.intervals)row.kwh=id==='netz-noe'?.25:.125;return{day,referenceDay};}
    function meta(id){const f=state(id);return{state:f.history?'ready':'absent',enabled:f.enabled,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:f.history?f.enabled?'waiting':'paused':'never',pairs:f.history?.pairs||[]};}
    function history(id,type,token,confirmed){const f=state(id);f.calls.push(type);if(token!==f.session||!f.meter)return fail('confirmation-required');if(type!=='status'&&confirmed!==true)return fail('confirmation-required');
      if(type==='once'&&!f.history){f.history=copy(EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId:f.meter,pairs:Object.values(f.cache)},{now}));f.enabled=false;}
      if(type==='enable'){if(!f.history)f.history=copy(EnergyBackupData.normalizeHistory({version:1,mode:'example',retentionDays:30,meterId:f.meter,pairs:Array.from({length:7},(_,i)=>pair(id,dateAt(i)))},{now}));f.enabled=true;}
      if(type==='pause')f.enabled=false;if(type==='clear'){f.history=null;f.enabled=false;}
      return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.meter,history:meta(id)});}
    function read(id,token,date){const f=state(id);f.calls.push('read');if(token!==f.session||!f.meter)return fail('confirmation-required');const current=pair(id,date);f.cache[date]=copy(current);return JSON.stringify({ok:true,mode:'example',session:token,meterId:f.meter,status:'ready',...current});}
    function host(id){return{
      beginExample(){const f=state(id);f.calls.push('begin');f.session=(id==='netz-noe'?'b':'a').repeat(16)+String(++f.seq).padStart(16,'0');f.meter=null;f.cache={};
        const reply=JSON.stringify({ok:true,mode:'example',session:f.session,meters:EnergyExampleScenarios.get(id).meterIds.map(meter=>({id:meter,label:'Erfundener '+id+' Zähler'})),status:'select-meter'});
        if(id==='netz-noe'&&all.beginSwitch){all.beginSwitch=false;document.querySelector('#local-demo-back').click();queueMicrotask(()=>{const select=document.querySelector('#local-demo-profile');select.value='wienernetze';select.dispatchEvent(new Event('change',{bubbles:true}));});}
        return reply;},
      confirmExample(token,meter,confirmed){const f=state(id);f.calls.push('confirm');if(token!==f.session||!EnergyExampleScenarios.get(id).meterIds.includes(meter)||confirmed!==true)return fail('confirmation-required');f.meter=meter;return JSON.stringify({ok:true,mode:'example',session:token,meterId:meter,status:'ready'});},
      readYesterdayExample:token=>read(id,token,dateAt(0)),readDayExample:(token,date)=>read(id,token,date),
      disconnectExample(token){const f=state(id);f.calls.push('disconnect');if(token===f.session){f.session=f.meter=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
      historySnapshotExample:token=>history(id,'status',token),storeHistoryOnceExample:(token,confirmed)=>history(id,'once',token,confirmed),enableHistoryExample:(token,confirmed)=>history(id,'enable',token,confirmed),pauseHistoryExample:(token,confirmed)=>history(id,'pause',token,confirmed),clearHistoryExample:(token,confirmed)=>history(id,'clear',token,confirmed)
    };}
    globalThis.WienerNetzeHost=host('wienernetze');globalThis.NoeExampleHost=host('netz-noe');
    function backupHost(id){
      function plan(data){const f=state(id),checked=EnergyBackupData.normalizeHistory(data,{now});if(EnergyExampleScenarios.forMeter(checked.meterId).id!==id)throw Error('profile mismatch');
        const total=checked.pairs.length,same=!!f.history&&JSON.stringify(f.history)===JSON.stringify(checked)&&total>0;if(total&&f.history&&!same)throw Error('conflict');
        return{ok:true,revision:f.revision,imported:same?0:total,skipped:same?total:0,total,expired:data.pairs.length-total,alreadyPresent:same,paused:same?!f.enabled:true,meterLabel:'…'+data.meterId.slice(-6)};}
      return{snapshot(){const f=state(id);f.calls.push('backup-snapshot');return JSON.stringify({ok:true,history:f.history,revision:f.revision});},
        planRestore(text){const f=state(id);f.calls.push('backup-plan');try{const result=plan(JSON.parse(text));f.plan={text,revision:f.revision};return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}},
        restore(text,revision,confirmed){const f=state(id);f.calls.push('backup-restore');if(!confirmed)return fail('confirmation-required');if(!f.plan||f.plan.text!==text||f.plan.revision!==revision||f.revision!==revision)return fail('history-backup-target-changed');try{const result=plan(JSON.parse(text));if(result.imported){f.history=copy(EnergyBackupData.normalizeHistory(JSON.parse(text),{now}));f.enabled=false;f.revision=(id==='netz-noe'?'d':'c').repeat(64);result.revision=f.revision;}f.plan=null;return JSON.stringify(result);}catch(_){return fail('history-backup-conflict');}}
      };}
    globalThis.HistoryBackupHost=backupHost('wienernetze');if(!missingNoeBackup)globalThis.NetzNoeHistoryBackupHost=backupHost('netz-noe');
    globalThis.BackupHost={open(requestId){queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:all.fileInput?{requestId,status:'ok',text:all.fileInput}:{requestId,status:'cancelled'}})));},
      save(text,requestId){all.fileSaves++;if(!all.cancelSave)all.fileSaved=text;queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId,status:all.cancelSave?'cancelled':'ok'}})));},cancel(){}};
    // Seed fake disk states without issuing any application/native-port call.
    for(const id of Object.keys(seed))state(id);
  },{now:NOW,seed,missingNoeBackup});
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor({state:'visible'});await page.evaluate(size=>document.documentElement.style.fontSize=size+'px',font);
  return{page,context,async finish(name,extra={}){assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(await page.evaluate(()=>[__scenarios.privateCalls,__scenarios.networkCalls]),[0,0]);assert.equal(await page.evaluate(()=>__scenarios.ownCanary),'SYNTHETIC-OLD-PROFILE-UNCHANGED');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);reports.push({name,passed:true,actualAndroidBootAndViews:true,actualWebCrypto:true,nativeStoresAndJobs:'synthetic RAM only',privateProfileAccess:0,externalRequests:0,osNetworkCapture:false,...extra});await context.close();}};
}
async function ready(page){await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');}
async function start(page,id='wienernetze'){await page.locator('#android-welcome-example').click();await ready(page);if(id!=='wienernetze'){await page.locator('#local-demo-profile').selectOption(id);await page.waitForFunction(value=>document.querySelector('.el-app')?.dataset.exampleProfile===value,id);await ready(page);}}
async function confirm(page){await page.locator('#local-demo-next').click();await page.locator('#local-demo-confirm').check();await page.locator('#local-demo-confirm-next').click();await page.locator('#local-demo-approval-grant').click();await ready(page);await page.locator('#local-demo-open-overview').click();await ready(page);}
async function save(page){await page.locator('#local-demo-overview-next').click();await page.locator('#local-basic-agent-action').click();await page.locator('#local-demo-save').click();await ready(page);}
async function exportFile(page){await page.locator('#local-demo-backup').click();await page.locator('#backup-rescue-code').waitFor({state:'visible'});const code=(await page.locator('#backup-rescue-code').textContent()).trim();await page.locator('#backup-code-check').fill(code.replace(/ /g,'').slice(-8));await page.locator('#backup-code-kept').check();await page.locator('#backup-save').click();await page.locator('#backup-done').waitFor({state:'visible'});return{code,cipher:await page.evaluate(()=>__scenarios.fileSaved)};}
async function openFile(page,cipher,code){await page.evaluate(cipher=>{__scenarios.fileInput=cipher;},cipher);await page.locator('#backup-file').click();await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();await page.locator('#backup-review').waitFor({state:'visible'});}
async function primary(page,selector,scroll=false){const loc=page.locator(selector);if(scroll)await loc.scrollIntoViewIfNeeded();const r=await loc.boundingBox(),nav=await page.locator('#local-navigation').isVisible()?await page.locator('#local-navigation').boundingBox():null;assert.ok(r.height>=44);assert.ok(r.y>=0&&r.y+r.height<=(nav?nav.y:705)+1,selector+' above navigation');}
(async()=>{fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
 try{
  const source=await environment(browser),s=source.page;await start(s);assert.equal(await s.locator('#local-demo-meter option').count(),2);await primary(s,'#local-demo-next');
  await s.locator('#local-demo-profile').selectOption('netz-noe');await s.waitForFunction(()=>document.querySelector('.el-app')?.dataset.exampleProfile==='netz-noe');await ready(s);assert.equal(await s.locator('#local-demo-meter option').count(),1);await primary(s,'#local-demo-next');await s.screenshot({path:path.join(output,'01-Noe-Beispielstart.png')});await confirm(s);
  assert.equal(await s.locator('#local-day option').count(),7);assert.match(await s.locator('#local-total').textContent(),/24/);assert.match(await s.locator('#local-example-profile-label').textContent(),/Niederösterreich/);assert.equal(await s.locator('#local-agent-provider-portal').count(),0);
  await s.screenshot({path:path.join(output,'02-Noe-Uebersicht.png')});
  await save(s);assert.equal(await s.evaluate(()=>__scenarios.states['netz-noe'].enabled),false);assert.equal(await s.evaluate(()=>__scenarios.states['netz-noe'].history.pairs.length),7);assert.equal(await s.evaluate(()=>__scenarios.states.wienernetze?.calls.length||0),0);
  const backup=await exportFile(s);assert.ok(backup.cipher.startsWith('EAA-BACKUP-1:'));assert.doesNotMatch(backup.cipher,/meterId|pairs|netz-noe/);await source.finish('noe-seven-day-guide-agent-once-save-and-actual-encrypted-backup');

  const target=await environment(browser),t=target.page;await t.locator('#android-welcome-backup').click();await openFile(t,backup.cipher,backup.code);assert.match(await t.locator('#backup-review').textContent(),/Niederösterreich/);assert.equal(await t.evaluate(()=>__scenarios.states.wienernetze?.calls.length||0),0);await t.screenshot({path:path.join(output,'03-Noe-Wiederherstellungsvorschau.png')});
  await t.locator('#backup-confirm').check();await t.locator('#backup-commit').click();await t.locator('#backup-done').waitFor({state:'visible'});await t.locator('#backup-back').click();await ready(t);
  assert.equal(await t.locator('.el-app').getAttribute('data-example-profile'),'netz-noe');assert.equal(await t.locator('#local-day option').count(),7);assert.equal(await t.evaluate(()=>__scenarios.states['netz-noe'].enabled),false);
  const seed=await t.evaluate(()=>({ 'netz-noe':{history:__scenarios.states['netz-noe'].history,enabled:false}}));await target.finish('welcome-restore-routes-to-noe-only-and-opens-noe-overview-paused');

  seed['netz-noe'].history.pairs[0].day.intervals[0].kwh=.512;seed['netz-noe'].history.pairs[0].day.intervals[0].quality='provisional';
  const cold=await environment(browser,{seed}),c=cold.page;await start(c,'netz-noe');await confirm(c);assert.match(await c.locator('#local-quality').textContent(),/vorläufig/i);assert.match(await c.locator('#local-total').textContent(),/24,26/);assert.equal(await c.evaluate(()=>__scenarios.states['netz-noe'].history.pairs[0].day.intervals[0].kwh),.512);await cold.finish('fresh-context-noe-cold-reopen-loads-nondefault-stored-value-and-quality');

  const cancel=await environment(browser),a=cancel.page;await a.locator('#android-welcome-backup').click();await openFile(a,backup.cipher,backup.code);await a.locator('#backup-back').click();await a.locator('#android-welcome-title').waitFor({state:'visible'});assert.equal(await a.evaluate(()=>__scenarios.states['netz-noe'].history),null);assert.equal(await a.evaluate(()=>__scenarios.states.wienernetze?.calls.length||0),0);await cancel.finish('noe-restore-preview-cancel-never-writes-or-opens-wiener-or-household');

  const large=await environment(browser,{font:27}),l=large.page;await start(l,'netz-noe');await primary(l,'#local-demo-next',true);assert.equal(await l.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await confirm(l);await l.locator('#local-demo-overview-next').click();await primary(l,'#local-basic-agent-action',true);await large.finish('noe-large-font-controls-retain-44px-targets-above-navigation');

  const late=await environment(browser),q=late.page;await start(q,'netz-noe');await q.locator('#local-demo-next').click();await q.locator('#local-demo-confirm').check();await q.locator('#local-demo-confirm-next').click();await q.evaluate(()=>__scenarios.beginSwitch=true);await q.locator('#local-demo-approval-grant').click();await q.waitForFunction(()=>document.querySelector('.el-app')?.dataset.exampleProfile==='wienernetze');await ready(q);assert.equal(await q.locator('#local-demo-step').textContent(),'Schritt 1 von 3 · Beispielübung');assert.equal(await q.evaluate(()=>__scenarios.states['netz-noe'].history),null);assert.equal(await q.evaluate(()=>__scenarios.states['netz-noe'].calls.includes('once')),false);await late.finish('reentrant-late-noe-begin-cannot-publish-after-profile-switch');

  const missing=await environment(browser,{missingNoeBackup:true}),m=missing.page;await start(m,'netz-noe');await confirm(m);await m.locator('#local-tab-data').click();assert.equal(await m.locator('#local-backup-entry').isVisible(),false);assert.equal(await m.evaluate(()=>__scenarios.fileSaves),0);await missing.finish('missing-noe-history-backup-capability-never-falls-back-to-household-demo');

  const wienHistory=JSON.parse(JSON.stringify(seed['netz-noe'].history));wienHistory.meterId='AT0010001010012345678901234567890';for(const pair of wienHistory.pairs)for(const day of [pair.day,pair.referenceDay].filter(Boolean))for(const row of day.intervals){row.kwh=.125;row.quality='measured';}
  const cross=await environment(browser,{seed:{wienernetze:{history:wienHistory,enabled:true}}}),x=cross.page;await start(x);await confirm(x);const beforeWien=await x.evaluate(()=>JSON.stringify(__scenarios.states.wienernetze.history));
  await x.locator('#local-tab-data').click();await x.locator('#local-backup-open').click();await x.locator('#backup-restore').click();await openFile(x,backup.cipher,backup.code);assert.match(await x.locator('#backup-review').textContent(),/Niederösterreich/);
  await x.locator('#backup-confirm').check();await x.locator('#backup-commit').click();await x.locator('#backup-done').waitFor({state:'visible'});await x.locator('#backup-back').click();await ready(x);assert.equal(await x.locator('.el-app').getAttribute('data-example-profile'),'netz-noe');assert.equal(await x.evaluate(()=>JSON.stringify(__scenarios.states.wienernetze.history)),beforeWien);assert.equal(await x.evaluate(()=>__scenarios.states.wienernetze.enabled),true);assert.equal(await x.evaluate(()=>__scenarios.states['netz-noe'].enabled),false);await cross.finish('noe-file-imported-from-wiener-demo-routes-only-noe-and-preserves-wiener-job-and-history');

  const jobs=await environment(browser,{seed:{...seed,wienernetze:{history:wienHistory,enabled:true}}}),j=jobs.page;await start(j,'netz-noe');await confirm(j);const retainedWien=JSON.stringify(wienHistory);await j.locator('#local-tab-data').click();await j.locator('#local-wn-history > summary').click();assert.equal(await j.locator('#local-wn-access').isVisible(),false);
  await j.locator('#local-wn-history-enable').click();await ready(j);assert.equal(await j.evaluate(()=>__scenarios.states['netz-noe'].enabled),true);await j.locator('#local-wn-history-pause').click();await ready(j);assert.equal(await j.evaluate(()=>__scenarios.states['netz-noe'].enabled),false);
  await j.locator('#local-wn-history-clear').click();await j.locator('#local-wn-history-clear-confirm').click();await ready(j);assert.equal(await j.evaluate(()=>__scenarios.states['netz-noe'].history),null);assert.equal(await j.evaluate(()=>__scenarios.states.wienernetze.enabled),true);assert.equal(await j.evaluate(()=>__scenarios.states.wienernetze.calls.length),0);assert.equal(await j.evaluate(()=>JSON.stringify(__scenarios.states.wienernetze.history)),retainedWien);await jobs.finish('noe-example-daily-toggle-pause-and-delete-never-open-wiener-vault-or-access-card');

  const result={passed:true,reports};fs.writeFileSync(path.join(output,'Ergebnis.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
