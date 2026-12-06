/* Actual Android boot, view, history boundary, local calculations; all native
 * storage/jobs are synthetic. Offline browser proof is not Android JobScheduler
 * or encryption proof and does not contact a provider or household profile. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://android-history.beispiel.test',NOW=Date.parse('2026-12-05T12:00:00Z');
const METER='AT'+'0'.repeat(31),reports=[];
async function environment(browser,{seed=0,enabled=false,offline=false,failClear=false}={}){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[],api=[],csp=[];page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(/Content Security Policy|Refused to load/.test(message.text()))csp.push(message.text());});
  context.on('request',request=>{const url=new URL(request.url());if(url.origin!==origin)external.push(request.url());if(url.pathname.startsWith('/api/'))api.push(url.pathname);});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
    const native=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
    const file=path.join(root,name==='day.html'?'android/web/day.html':native.includes(name)?'android/web/'+name:'dist/'+name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    if(name==='day.html')return route.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())});
    return route.fulfill({path:file});
  });
  await page.addInitScript(({now,seed,enabled,offline,failClear})=>{
    const meter='AT'+'0'.repeat(31),other='AT'+'1'.repeat(31);
    globalThis.__historyFixture={now,calls:[],forbidden:0,session:null,selected:null,sequence:0,visibility:'visible',
      exists:seed>0,enabled,offline,failClear,status:offline?'offline':enabled?'waiting':'paused',lastAttemptAt:null,lastSuccessAt:null,pairs:new Map(),seeded:false};
    Date.now=()=>__historyFixture.now;
    Object.defineProperty(document,'visibilityState',{get:()=>__historyFixture.visibility,configurable:true});
    function forbidden(){__historyFixture.forbidden++;throw Error('Network, private profile and credentials are forbidden in this history demo');}
    globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
    for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
    globalThis.HouseholdHost={read:forbidden,write:forbidden,remove:forbidden};globalThis.EnergyAndroidHost={read:forbidden,write:forbidden,remove:forbidden};
    globalThis.InvoiceSetupHost={read:forbidden,save:forbidden,clear:forbidden};
    const fail=code=>JSON.stringify({ok:false,code});
    const valid=session=>session===__historyFixture.session&&!!__historyFixture.selected;
    function dateAt(offset){return new Date(Date.parse(EnergyDayAnalysis.yesterday(Date.now())+'T00:00:00Z')-offset*86400000).toISOString().slice(0,10);}
    function pair(date){return{day:EnergyDayAnalysis.exampleForDate(date),referenceDay:EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date))};}
    function snapshot(){
      const state=__historyFixture;
      if(!state.seeded){for(let offset=0;offset<seed;offset++)state.pairs.set(dateAt(offset),pair(dateAt(offset)));state.seeded=true;}
      const empty={state:'absent',enabled:false,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:'never',pairs:[]};
      if(!state.exists)return empty;
      const allowed=new Set(Array.from({length:30},(_,index)=>dateAt(index)));
      for(const date of state.pairs.keys())if(!allowed.has(date))state.pairs.delete(date);
      return{...empty,state:'ready',enabled:state.enabled,status:state.status,lastAttemptAt:state.lastAttemptAt,lastSuccessAt:state.lastSuccessAt,
        pairs:[...state.pairs.values()].sort((a,b)=>b.day.date.localeCompare(a.day.date)).map(value=>({day:value.day,referenceDay:allowed.has(value.referenceDay?.date)?value.referenceDay:null}))};
    }
    function nativeHistory(type,session,confirmed){
      const state=__historyFixture;state.calls.push({type});if(!valid(session)||type!=='snapshot'&&confirmed!==true)return fail('confirmation-required');
      if(type==='enable'){state.exists=true;state.enabled=true;state.status='waiting';}
      if(type==='pause'){state.enabled=false;state.status='paused';}
      if(type==='clear'){if(state.failClear)return fail('history-storage-unavailable');state.exists=false;state.enabled=false;state.pairs.clear();state.lastAttemptAt=state.lastSuccessAt=null;state.status='never';}
      return JSON.stringify({ok:true,mode:'example',session,meterId:state.selected,history:snapshot()});
    }
    function read(session,date,type){
      const state=__historyFixture;state.calls.push({type,date});if(!valid(session))return fail('confirmation-required');const value=pair(date);
      if(state.exists){state.pairs.set(date,value);state.lastAttemptAt=state.lastSuccessAt=Date.now();state.status=state.enabled?'updated':'paused';}
      return JSON.stringify({ok:true,mode:'example',session,meterId:state.selected,status:'ready',...value});
    }
    globalThis.WienerNetzeHost={
      beginExample(){const state=__historyFixture;state.calls.push({type:'begin'});state.session=String(++state.sequence).padStart(32,'0');state.selected=null;
        return JSON.stringify({ok:true,mode:'example',session:state.session,meters:[{id:meter,label:'Beispiel 1'},{id:other,label:'Beispiel 2'}],status:'select-meter'});},
      confirmExample(session,id,confirmed){const state=__historyFixture;state.calls.push({type:'confirm'});if(session!==state.session||confirmed!==true||![meter,other].includes(id))return fail('confirmation-required');state.selected=id;
        return JSON.stringify({ok:true,mode:'example',session,meterId:id,status:'ready'});},
      readYesterdayExample:session=>read(session,dateAt(0),'legacy'),readDayExample:(session,date)=>read(session,date,'day'),
      disconnectExample(session){const state=__historyFixture;state.calls.push({type:'disconnect'});if(session===state.session){state.session=null;state.selected=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
      accessStatusExample(session){__historyFixture.calls.push({type:'access-status'});return JSON.stringify({ok:true,mode:'example',session,meterId:__historyFixture.selected,access:'absent'});},
      saveAccessExample:forbidden,rotateAccessExample:forbidden,clearAccessExample:forbidden,
      historySnapshotExample:session=>nativeHistory('snapshot',session),enableHistoryExample:(session,confirmed)=>nativeHistory('enable',session,confirmed),
      pauseHistoryExample:(session,confirmed)=>nativeHistory('pause',session,confirmed),clearHistoryExample:(session,confirmed)=>nativeHistory('clear',session,confirmed)
    };
    __historyFixture.simulateJob=()=>{const state=__historyFixture;if(!state.enabled)return;state.lastAttemptAt=Date.now();
      if(state.offline){state.status='offline';return;}state.pairs.set(dateAt(0),pair(dateAt(0)));state.lastSuccessAt=Date.now();state.status='updated';};
  },{now:NOW,seed,enabled,offline,failClear});
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
  async function finish(name){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);assert.equal(await page.evaluate(()=>__historyFixture.forbidden),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    reports.push({name,passed:true,actualAndroidBootAndView:true,actualHistoryBoundaryAndAgent:true,offlineBrowser:true,
      nativeStorageAndJobs:'synthetic',privateProfileAndCredentialAccess:0,androidEncryption:false,androidScheduler:false,providerConnection:false,osNetworkCapture:false});await context.close();
  }
  return{page,context,finish};
}
async function confirmed(page){
  const before=await page.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length);
  await page.locator('#android-welcome-example').click();await page.locator('#local-demo-skip').click();await page.locator('#local-tab-data').click();await page.locator('#local-wn-example-start').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length),before);
  assert.equal(await page.locator('#local-wn-history').isVisible(),false);
  await page.locator('#local-wn-example-start').click();await page.locator('#local-wn-example-meter').selectOption(METER);
  await page.locator('#local-wn-example-consent').check();await page.locator('#local-wn-example-confirm').click();
  await page.waitForFunction(()=>document.getElementById('local-wn-example-read')?.disabled===false);
  assert.equal(await page.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length),before+1);
  await page.locator('#local-wn-history > summary').click();
}
async function ready(page){await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    const f=await environment(browser),p=f.page;await confirmed(p);assert.match(await p.locator('#local-wn-history-status').textContent(),/keine Beispielhistorie/);
    await p.locator('#local-wn-example-read').click();await ready(p);assert.equal(await p.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='day').length),7);
    assert.equal(await p.evaluate(()=>__historyFixture.exists),false);await p.locator('#local-wn-history-enable').click();await ready(p);
    assert.equal(await p.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='day').length),14);assert.equal(await p.evaluate(()=>__historyFixture.pairs.size),7);
    assert.match(await p.locator('#local-wn-history-status').textContent(),/eingeschaltet/);assert.match(await p.locator('#local-wn-history-last-success').textContent(),/Letzter Erfolg/);
    const snapshots=await p.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length);
    await p.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'));});await p.locator('#android-welcome-title').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>__historyFixture.enabled),true);assert.equal(await p.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='pause').length),0);
    assert.equal(await p.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length),snapshots);
    await confirmed(p);assert.match(await p.locator('#local-wn-history-count').textContent(),/7 gespeicherte/);
    await p.locator('#local-wn-example-disconnect').click();await ready(p);
    assert.equal(await p.evaluate(()=>__historyFixture.enabled),false);assert.equal(await p.evaluate(()=>__historyFixture.pairs.size),7);
    assert.deepEqual(await p.evaluate(()=>__historyFixture.calls.slice(-2).map(x=>x.type)),['pause','disconnect']);
    await f.finish('fresh-ram-enable-refetch-saved-reopen-without-auto-read-and-explicit-disconnect-pauses-job');

    const saved=await environment(browser,{seed:30,enabled:true,offline:true}),q=saved.page;await confirmed(q);
    assert.match(await q.locator('#local-wn-history-count').textContent(),/30 gespeicherte/);assert.match(await q.locator('#local-wn-history-last-success').textContent(),/Offline/);
    assert.equal(await q.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='day').length),0);
    await q.locator('#local-tab-overview').click();await q.locator('#local-show-history').click();await q.locator('#local-day').selectOption('2026-11-05');
    await q.locator('#local-tab-agent').click();assert.match(await q.locator('#local-insights').textContent(),/fehlt noch/);
    const before=await q.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length);
    await q.evaluate(()=>{__historyFixture.visibility='hidden';document.dispatchEvent(new Event('visibilitychange'));__historyFixture.now+=86400000;
      __historyFixture.offline=false;__historyFixture.simulateJob();__historyFixture.visibility='visible';document.dispatchEvent(new Event('visibilitychange'));document.dispatchEvent(new Event('visibilitychange'));});
    await ready(q);assert.equal(await q.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='snapshot').length),before+1);
    await q.locator('#local-tab-overview').click();if(!await q.locator('#local-day').isVisible())await q.locator('#local-show-history').click();
    assert.equal(await q.locator('#local-day option').count(),30);assert.equal(await q.locator('#local-day option[value="2026-12-05"]').count(),1);
    assert.equal(await q.locator('#local-day option[value="2026-11-05"]').count(),0);
    await saved.finish('thirty-offline-days-select-old-null-reference-agent-and-one-foreground-refresh-for-duplicate-resume');

    const failure=await environment(browser,{seed:30,enabled:true,failClear:true}),r=failure.page;await confirmed(r);
    await r.locator('#local-wn-history-clear').click();assert.equal(await r.locator('#local-wn-history-clear-confirmation').isVisible(),true);
    assert.equal(await r.evaluate(()=>__historyFixture.calls.filter(x=>x.type==='clear').length),0);
    await r.locator('#local-wn-history-clear-confirm').click();await ready(r);assert.equal(await r.evaluate(()=>__historyFixture.pairs.size),30);
    assert.match(await r.locator('#local-wn-history-status').textContent(),/nicht vollständig bestätigt/);
    await r.evaluate(()=>{__historyFixture.failClear=false;});await r.locator('#local-wn-history-clear-confirm').click();await ready(r);
    assert.equal(await r.evaluate(()=>__historyFixture.pairs.size),0);assert.equal(await r.evaluate(()=>__historyFixture.enabled),false);
    assert.match(await r.locator('#local-wn-history-status').textContent(),/keine Beispielhistorie/);
    await r.locator('#local-wn-history-enable').click();await ready(r);assert.equal(await r.evaluate(()=>__historyFixture.pairs.size),7);
    await failure.finish('failed-history-clear-never-claims-erasure-retry-clears-only-example-history-and-reenable-refills');
    console.log(JSON.stringify({passed:true,reports},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
