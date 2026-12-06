/* Real Android boot/view/coordinator/agent with a nine-method synthetic bridge.
 * Offline browser evidence only; no Android Keystore or provider is exercised. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://wienernetze-chain.beispiel.test',NOW=Date.parse('2026-12-05T12:00:00Z');
const METER='AT'+'0'.repeat(31),reports=[];
async function environment(browser,{broken=false}={}){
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
  await page.addInitScript(({now,broken})=>{
    Date.now=()=>now;const meter='AT'+'0'.repeat(31),other='AT'+'1'.repeat(31);
    globalThis.__chain={calls:[],forbidden:0,session:null,selected:null,sequence:0,vaultMeter:null,broken,rotations:0};
    function forbidden(){__chain.forbidden++;throw Error('Network and household stores are forbidden in this rehearsal');}
    globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
    for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
    globalThis.HouseholdHost={read:forbidden,write:forbidden,remove:forbidden};globalThis.EnergyAndroidHost={read:forbidden,write:forbidden,remove:forbidden};
    globalThis.InvoiceSetupHost={read:forbidden,save:forbidden,clear:forbidden};
    const fail=code=>JSON.stringify({ok:false,code});
    const permitted=session=>session===__chain.session&&!!__chain.selected;
    const access=session=>JSON.stringify({ok:true,mode:'example',session,meterId:__chain.selected,
      access:__chain.vaultMeter===null?'absent':__chain.vaultMeter===__chain.selected?'ready':'different-meter'});
    function dayReply(session,date){const day=EnergyDayAnalysis.exampleForDate(date),referenceDay=EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date));
      day.intervals.forEach(row=>{row.kwh=0.25;});referenceDay.intervals.forEach(row=>{row.kwh=0.2;});
      return JSON.stringify({ok:true,mode:'example',session,meterId:__chain.selected,status:'ready',day,referenceDay});}
    globalThis.WienerNetzeHost={
      beginExample(){__chain.calls.push({type:'begin'});__chain.session=String(++__chain.sequence).padStart(32,'0');__chain.selected=null;
        return JSON.stringify({ok:true,mode:'example',session:__chain.session,meters:[{id:meter,label:'Beispiel 1'},{id:other,label:'Beispiel 2'}],status:'select-meter'});},
      confirmExample(session,id,confirmed){__chain.calls.push({type:'confirm'});if(session!==__chain.session||confirmed!==true||![meter,other].includes(id))return fail('confirmation-required');
        __chain.selected=id;return JSON.stringify({ok:true,mode:'example',session,meterId:id,status:'ready'});},
      readYesterdayExample(session){__chain.calls.push({type:'legacy'});return permitted(session)?dayReply(session,EnergyDayAnalysis.yesterday(now)):fail('confirmation-required');},
      readDayExample(session,date){__chain.calls.push({type:'day',date});return permitted(session)?dayReply(session,date):fail('confirmation-required');},
      disconnectExample(session){__chain.calls.push({type:'disconnect'});if(session===__chain.session){__chain.session=null;__chain.selected=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
      accessStatusExample(session){__chain.calls.push({type:'status'});if(!permitted(session))return fail('confirmation-required');return __chain.broken?fail('access-storage-unavailable'):access(session);},
      saveAccessExample(session,confirmed){__chain.calls.push({type:'save'});if(!permitted(session)||confirmed!==true)return fail('confirmation-required');if(__chain.broken)return fail('access-storage-unavailable');
        if(__chain.vaultMeter&&__chain.vaultMeter!==__chain.selected)return fail('access-mismatch');__chain.vaultMeter=__chain.selected;return access(session);},
      rotateAccessExample(session,confirmed){__chain.calls.push({type:'rotate'});if(!permitted(session)||confirmed!==true)return fail('confirmation-required');if(__chain.broken)return fail('access-storage-unavailable');
        if(__chain.vaultMeter!==__chain.selected)return fail('access-mismatch');__chain.rotations++;return access(session);},
      clearAccessExample(session,confirmed){__chain.calls.push({type:'clear'});if(!permitted(session)||confirmed!==true)return fail('confirmation-required');__chain.vaultMeter=null;__chain.broken=false;return access(session);}
    };
  },{now:NOW,broken});
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
  async function finish(name){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);assert.equal(await page.evaluate(()=>__chain.forbidden),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    reports.push({name,passed:true,actualAndroidBootAndView:true,actualDailyCoordinator:true,actualLocalServiceAndAgent:true,
      nativeAndVaultReplies:'synthetic',offlineBrowser:true,privateProfileAccess:0,providerConnection:false,androidKeystore:false,osNetworkCapture:false});await context.close();
  }
  return{page,context,finish};
}
async function confirmed(page){
  await page.locator('#android-welcome-example').click();await page.locator('#local-demo-skip').click();await page.locator('#local-tab-data').click();await page.locator('#local-wn-example-start').waitFor({state:'visible'});
  assert.equal(await page.locator('#local-wn-access').isVisible(),false);
  const before=await page.evaluate(()=>__chain.calls.filter(x=>['status','save','rotate','clear'].includes(x.type)).length);
  await page.locator('#local-wn-example-start').click();await page.locator('#local-wn-example-meter').selectOption(METER);
  await page.locator('#local-wn-example-consent').check();await page.locator('#local-wn-example-confirm').click();
  await page.waitForFunction(()=>document.getElementById('local-wn-example-read')?.disabled===false);
  assert.equal(await page.evaluate(()=>__chain.calls.filter(x=>x.type==='status').length),before+1);
  assert.equal(await page.evaluate(()=>__chain.calls.some(x=>['save','rotate','clear'].includes(x.type))),false);
}
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    const f=await environment(browser),p=f.page;await confirmed(p);await p.locator('#local-wn-example-read').click();
    await p.waitForFunction(()=>document.getElementById('local-day')?.options.length===7);
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='day').length),7);assert.equal(await p.evaluate(()=>__chain.calls.some(x=>x.type==='legacy')),false);
    await p.locator('#local-tab-overview').click();await p.locator('#local-show-history').click();await p.locator('#local-day').selectOption('2026-12-02');
    await p.waitForFunction(()=>document.getElementById('local-day')?.value==='2026-12-02');await p.locator('#local-tab-agent').click();
    const hints=await p.locator('#local-insights').textContent();assert.match(hints,/25\. November 2026/);assert.match(hints,/25 %/);
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='day').length),7);
    if(process.env.EAA_SCREENSHOT_DIR){fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Wiener-Netze-Siebentage-Agent-Browser.png'),fullPage:true});}
    await p.locator('#local-tab-data').click();assert.equal(await p.locator('#local-wn-access').evaluate(el=>el.open),false);
    await p.locator('#local-wn-access > summary').click();assert.match(await p.locator('#local-wn-access-status').textContent(),/kein Testzugang/);
    assert.equal(await p.locator('#local-wn-access-rotate').isVisible(),false);
    await p.locator('#local-wn-access-save').click();await p.waitForFunction(()=>__chain.vaultMeter!==null&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    assert.match(await p.locator('#local-wn-access-status').textContent(),/gespeichert/);
    await p.locator('#local-advanced-view').check();await p.locator('#local-wn-access-rotate').waitFor({state:'visible'});await p.locator('#local-wn-access-rotate').click();
    await p.waitForFunction(()=>__chain.rotations===1&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    await p.locator('#local-wn-access-clear').click();assert.equal(await p.locator('#local-wn-access-clear-confirmation').isVisible(),true);
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='clear').length),0);
    await p.locator('#local-wn-access-keep').click();assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='clear').length),0);
    await p.locator('#local-wn-access-clear').click();await p.locator('#local-wn-access-clear-confirm').click();
    await p.waitForFunction(()=>__chain.vaultMeter===null&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='clear').length),1);
    await p.locator('#local-wn-access-save').click();await p.waitForFunction(()=>__chain.vaultMeter!==null&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    const before=await p.evaluate(()=>({status:__chain.calls.filter(x=>x.type==='status').length,day:__chain.calls.filter(x=>x.type==='day').length}));
    await p.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'));});await p.locator('#android-welcome-title').waitFor({state:'visible'});
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='status').length),before.status);
    // Same-page lifecycle simulation retains the synthetic vault metadata only;
    // it does not claim an actual process death or Android Keystore reopening.
    await p.locator('#android-welcome-example').click();await p.locator('#local-demo-skip').click();await p.locator('#local-tab-data').click();await p.locator('#local-wn-example-start').click();
    await p.locator('#local-wn-example-meter').selectOption(METER);await p.locator('#local-wn-example-consent').check();await p.locator('#local-wn-example-confirm').click();
    await p.waitForFunction(()=>document.getElementById('local-wn-example-read')?.disabled===false);
    assert.equal(await p.evaluate(()=>__chain.calls.filter(x=>x.type==='day').length),before.day);
    await p.locator('#local-wn-access > summary').click();assert.match(await p.locator('#local-wn-access-status').textContent(),/gespeichert/);
    await f.finish('seven-native-days-select-agent-explicit-vault-save-advanced-rotate-clear-and-lifecycle-reconfirmation');

    const broken=await environment(browser,{broken:true}),q=broken.page;await confirmed(q);await q.locator('#local-wn-access > summary').click();
    assert.match(await q.locator('#local-wn-access-status').textContent(),/nicht sicher/);assert.equal(await q.locator('#local-wn-access-clear').isEnabled(),true);
    await q.locator('#local-wn-access-save').click();await q.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    assert.equal(await q.evaluate(()=>__chain.vaultMeter),null);assert.match(await q.locator('#local-wn-access-status').textContent(),/nicht sicher/);
    await q.locator('#local-wn-access-clear').click();await q.locator('#local-wn-access-clear-confirm').click();
    await q.waitForFunction(()=>!__chain.broken&&document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    assert.match(await q.locator('#local-wn-access-status').textContent(),/kein Testzugang/);
    await broken.finish('unreadable-test-vault-shows-error-without-false-success-and-allows-explicit-removal');
    console.log(JSON.stringify({passed:true,reports},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
