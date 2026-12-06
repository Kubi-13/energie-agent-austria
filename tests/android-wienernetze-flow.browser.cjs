/* Real Android HTML/CSS/boot/view + JS bridge. Native replies are synthetic and
 * the browser is offline: no claim about Android runtime, TLS, or provider grant.
 * Personal setup stores remain blocked throughout the demo. Local setup
 * and saved-household re-entry are tested separately in invoice-flow.browser.cjs. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://android-wienernetze.beispiel.test';
const NOW=Date.parse('2026-12-05T12:00:00Z'),METER='AT'+'0'.repeat(31),reports=[];

async function environment(browser,{partial=false,preparedSetup=false}={}){
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900},
    locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[],api=[],csp=[];page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/Content Security Policy|Refused to load/.test(message.text()))csp.push(message.text());});
  context.on('request',request=>{const url=new URL(request.url());if(url.origin!==origin)external.push(request.url());if(url.pathname.startsWith('/api/'))api.push(url.pathname);});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
    const nativeFiles=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
    const file=path.join(root,name==='day.html'?'android/web/day.html':nativeFiles.includes(name)?'android/web/'+name:'dist/'+name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    if(name==='day.html')return route.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())});
    return route.fulfill({path:file});
  });
  await page.addInitScript(({now,partial,preparedSetup})=>{
    Date.now=()=>now;
    const meter='AT'+'0'.repeat(31),other='AT'+'1'.repeat(31),session='a'.repeat(32);
    globalThis.__wn={calls:[],confirmed:false,connected:false,forbidden:0,capabilities:{},capabilityEvents:[],
      allowPreparedRead:false,oldProfile:'SYNTHETIC-OLD-CONTRACT-UNTOUCHED'};
    function capability(name){
      __wn.capabilities[name]=(__wn.capabilities[name]||0)+1;
      // Only fixed test capability codes and this test origin's app filenames
      // enter diagnostics. No arguments, data values or local paths are logged.
      const frames=String(new Error().stack).split('\n').flatMap(line=>{
        const found=line.match(/https:\/\/android-wienernetze\.beispiel\.test\/([-a-zA-Z0-9._/]+):([0-9]+):[0-9]+/);
        return found?[{file:found[1],line:Number(found[2])}]:[];
      }).slice(0,5);
      if(__wn.capabilityEvents.length<20)__wn.capabilityEvents.push({capability:name,frames});
    }
    function forbidden(name){return function(){
      capability(name);__wn.forbidden++;
      throw Error('Forbidden test capability: '+name);
    };}
    globalThis.HouseholdHost={read:forbidden('household.read'),write:forbidden('household.write'),remove:forbidden('household.remove')};
    globalThis.EnergyAndroidHost={read:forbidden('legacy.read'),write:forbidden('legacy.write'),remove:forbidden('legacy.remove')};
    globalThis.InvoiceSetupHost={
      // This separate store remains forbidden in the normal demo. A dedicated
      // test permits its read immediately before the user's explicit action.
      read(){
        capability('invoice-setup.read');
        if(!__wn.allowPreparedRead){__wn.forbidden++;throw Error('Prepared connection read without explicit test action');}
        return JSON.stringify({ok:true,value:preparedSetup?JSON.stringify({version:1,meterId:'AT'+'9'.repeat(31),operatorId:'wienernetze'}):null});
      },
      save:forbidden('invoice-setup.save'),clear:forbidden('invoice-setup.clear')};
    globalThis.fetch=forbidden('network.fetch');globalThis.XMLHttpRequest=forbidden('network.xhr');globalThis.WebSocket=forbidden('network.websocket');
    for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden('browser.'+name),configurable:true});
    globalThis.WienerNetzeHost={
      beginExample(){__wn.calls.push('begin');__wn.connected=true;__wn.confirmed=false;
        return JSON.stringify({ok:true,mode:'example',session,meters:[{id:meter,label:'Erfundener Zählpunkt 1'},{id:other,label:'Erfundener Zählpunkt 2'}],status:'select-meter'});},
      confirmExample(value,id,confirmed){__wn.calls.push('confirm');if(!__wn.connected||value!==session||id!==meter||confirmed!==true)throw Error('Missing explicit synthetic meter confirmation');
        __wn.confirmed=true;return JSON.stringify({ok:true,mode:'example',session,meterId:id,status:'ready'});},
      readYesterdayExample(value){__wn.calls.push('read');if(!__wn.connected||!__wn.confirmed||value!==session)throw Error('Read without synthetic confirmation');
        const day=EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.yesterday(now));
        const referenceDay=EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(day.date));
        day.intervals.forEach(row=>{row.kwh=0.25;});referenceDay.intervals.forEach(row=>{row.kwh=0.2;});
        if(partial){day.intervals.splice(0,1);day.receivedIntervals--;day.missingIntervals++;day.complete=false;day.intervals[1].quality='unknown';}
        return JSON.stringify({ok:true,mode:'example',session,meterId:meter,status:'ready',day,referenceDay});},
      disconnectExample(value){__wn.calls.push('disconnect');if(value!==session)throw Error('Wrong synthetic session');
        __wn.connected=false;__wn.confirmed=false;return JSON.stringify({ok:true,mode:'example',status:'disconnected'});}
    };
  },{now:NOW,partial,preparedSetup});
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
  async function finish(name,{preparedReads=0}={}){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);
    const capabilityEvidence=await page.evaluate(()=>({count:__wn.forbidden,counters:__wn.capabilities,events:__wn.capabilityEvents}));
    assert.equal(capabilityEvidence.count,0,JSON.stringify(capabilityEvidence));
    assert.deepEqual(capabilityEvidence.counters,preparedReads?{'invoice-setup.read':preparedReads}:{},JSON.stringify(capabilityEvidence));
    assert.equal(await page.evaluate(()=>__wn.oldProfile),'SYNTHETIC-OLD-CONTRACT-UNTOUCHED');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal overflow');
    reports.push({name,passed:true,actualAndroidHtmlCssBootView:true,actualLocalAgent:true,offlineBrowser:true,
      nativeReplies:'synthetic',androidRuntime:false,providerConnection:false,osNetworkCapture:false,
      preparedConnectionReads:capabilityEvidence.counters['invoice-setup.read']||0,
      preparedConnectionReadPurpose:preparedReads?'separate explicit user action':'not requested',
      preparedConnectionReadOrigins:capabilityEvidence.events.filter(event=>event.capability==='invoice-setup.read').map(event=>event.frames),
      additionalProfileAccessByNativeExample:0,householdAndLegacyProfileAccess:0,storageWrites:0});
    await context.close();
  }
  return{page,context,finish};
}
async function startConfirmed(page){
  assert.deepEqual(await page.evaluate(()=>__wn.calls),[]);
  await page.locator('#android-welcome-example').click();await page.locator('#local-demo-skip').click();await page.locator('#local-tab-data').click();
  await page.locator('#local-wn-example-start').waitFor({state:'visible'});
  assert.deepEqual(await page.evaluate(()=>__wn.capabilities),{},'Demo entry and navigation must not read any private store');
  assert.deepEqual(await page.evaluate(()=>__wn.calls),[],'Opening demo and data tab must not begin a native connection');
  await page.locator('#local-wn-example-start').click();await page.locator('#local-wn-example-meter').waitFor({state:'visible'});
  assert.deepEqual(await page.evaluate(()=>__wn.calls),['begin']);
  await page.locator('#local-wn-example-meter').selectOption(METER);
  assert.equal(await page.locator('#local-wn-example-consent').isChecked(),false);
  assert.equal(await page.locator('#local-wn-example-confirm').isEnabled(),false);
  assert.equal(await page.locator('#local-wn-example-read').isVisible(),false);
  await page.locator('#local-wn-example-consent').check();await page.locator('#local-wn-example-confirm').click();
  await page.waitForFunction(()=>document.getElementById('local-wn-example-read')?.disabled===false);
  assert.deepEqual(await page.evaluate(()=>__wn.calls),['begin','confirm']);
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    const full=await environment(browser),page=full.page;await startConfirmed(page);
    await page.locator('#local-wn-example-read').click();
    await page.waitForFunction(()=>document.getElementById('local-total')?.textContent.includes('24'));
    assert.deepEqual(await page.evaluate(()=>__wn.calls),['begin','confirm','read']);
    await page.locator('#local-tab-overview').click();assert.match(await page.locator('#local-total').innerText(),/24/);
    await page.locator('#local-tab-agent').click();
    assert.match(await page.locator('#local-insights').textContent(),/vollständig|Viertelstunden/);
    assert.match(await page.locator('#local-insights').textContent(),/25/);
    assert.deepEqual(await page.evaluate(()=>__wn.calls),['begin','confirm','read'],'Agent view uses confirmed cached results');
    if(process.env.EAA_SCREENSHOT_DIR){fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Wiener-Netze-Beispielanschluss-Agent-Browser.png'),fullPage:true});}
    await page.locator('#local-tab-data').click();await page.locator('#local-wn-example-disconnect').click();
    await page.waitForFunction(()=>__wn.calls.at(-1)==='disconnect'&&!__wn.connected);
    assert.equal(await page.locator('#local-wn-example-read').isVisible(),false);
    await full.finish('explicit-native-example-connect-meter-consent-read-local-agent-disconnect');

    const partial=await environment(browser,{partial:true}),p=partial.page;await startConfirmed(p);
    await p.locator('#local-wn-example-read').click();
    await p.waitForFunction(()=>document.getElementById('local-total')?.textContent.includes('23,75'));
    await p.locator('#local-tab-agent').click();
    const hints=await p.locator('#local-insights').textContent();assert.match(hints,/fehlen|fehlt/);assert.match(hints,/Qualität/);
    assert.doesNotMatch(hints,/25 %/);assert.deepEqual(await p.evaluate(()=>__wn.calls),['begin','confirm','read']);
    await partial.finish('partial-native-example-keeps-gaps-and-estimated-quality-provisional');

    const prepared=await environment(browser,{preparedSetup:true}),q=prepared.page;
    assert.deepEqual(await q.evaluate(()=>__wn.capabilities),{});
    await q.locator('#android-welcome-example').click();await q.locator('#local-demo-skip').click();await q.locator('#local-tab-data').click();
    assert.equal(await q.locator('#local-previous-setup-open').count(),0,'The demo receives no personal setup capability');
    assert.deepEqual(await q.evaluate(()=>__wn.capabilities),{},'Even an existing prepared setup is never read inside the demo');
    assert.equal(await q.locator('#local-confirmed-meter').textContent(),'');
    assert.equal(await q.locator('#local-invoice-entry').isVisible(),false);
    await q.locator('#local-tab-overview').click();assert.equal(await q.locator('#local-onboarding-summary').isVisible(),false);
    assert.equal(await q.locator('#local-onboarding-summary').textContent(),'');
    await q.locator('#local-tab-contract').click();assert.equal(await q.locator('#local-contract-scan').count(),0);
    assert.deepEqual(await q.evaluate(()=>__wn.calls),[],'Demo navigation cannot begin the example session or read a prepared connection');
    await prepared.finish('prepared-private-connection-is-unreachable-through-demo-overview-data-and-contract');
    console.log(JSON.stringify({passed:true,reports},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
