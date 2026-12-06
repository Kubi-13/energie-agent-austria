/* Actual Android shell, boot and local views. Native stores are RAM fixtures.
 * No physical device, real portal, provider, keys or OS traffic capture. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://connection-pilot.beispiel.test',NOW=Date.parse('2026-12-06T12:00:00Z');
const output=process.env.EAA_TEST_OUTPUT?path.resolve(process.env.EAA_TEST_OUTPUT):path.join(root,'output/Android-Pilot-0.17.51/Readiness-Browser');
const reports=[];
function profile(operator,simpleView){
  const c=vm.createContext({Date,Intl});
  for(const name of ['day-analysis','operator-directory','local-store'])vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
  const model=c.EnergyLocalStore.blank();model.invoiceSetup={operatorId:operator,meterId:operator==='netz-noe'?'AT0020001010012345678901234567890':'AT0010001010012345678901234567890'};
  model.settings.simpleView=simpleView;model.contract.supplier='Erfundener Haushalt - unverändert';
  return JSON.stringify(c.EnergyLocalStore.normalize(model,NOW));
}
async function environment(browser,{operator='wienernetze',simpleView=false,fontSize=18,demo=false}={}){
  const original=profile(operator,simpleView),context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:360,height:705},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[],api=[];page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));context.on('request',request=>{const url=new URL(request.url());if(url.origin!==origin)external.push(request.url());if(url.pathname.startsWith('/api/'))api.push(url.pathname);});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..')||url.search)return route.abort();
    const native=['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
    const file=path.join(root,name==='day.html'?'android/web/day.html':native.includes(name)?'android/web/'+name:'dist/'+name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    return route.fulfill(name==='day.html'?{contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())}:{path:file});
  });
  await page.addInitScript(({original,now})=>{
    Date.now=()=>now;
    const f=globalThis.__pilot={text:original,reads:0,writes:0,removes:0,legacyCalls:0,networkCalls:0};
    const forbidden=()=>{f.networkCalls++;throw Error('Network forbidden in this fixture');};
    globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
    for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
    const revision='a'.repeat(32)+'-0';
    globalThis.HouseholdHost={read(){f.reads++;return JSON.stringify({ok:true,value:f.text,revision});},write(){f.writes++;throw Error('Existing fixture must remain byte-identical');},remove(){f.removes++;throw Error('Existing fixture must not be deleted');}};
    const legacy=()=>{f.legacyCalls++;throw Error('Legacy profile is outside this test');};
    globalThis.EnergyAndroidHost={read:legacy,write:legacy,remove:legacy};globalThis.InvoiceSetupHost={read:legacy,save:legacy,clear:legacy};
    // The installed shell expects the fixed native capability to exist. This
    // test deliberately skips connection, so none of its methods may run.
    globalThis.WienerNetzeHost={beginExample:forbidden,confirmExample:forbidden,readYesterdayExample:forbidden,disconnectExample:forbidden};
  },{original,now:NOW});
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor({state:'visible'});
  await page.evaluate(size=>document.documentElement.style.fontSize=size+'px',fontSize);
  await page.locator(demo?'#android-welcome-example':'#android-welcome-setup').click();
  await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
  if(demo)await page.locator('#local-demo-skip').click();
  await page.locator('#local-tab-data').click();
  return{page,context,original,async finish(name,extra={}){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);
    assert.deepEqual(await page.evaluate(()=>[__pilot.writes,__pilot.removes,__pilot.legacyCalls,__pilot.networkCalls]),[0,0,0,0]);
    assert.equal(await page.evaluate(()=>__pilot.text),original);
    const overflow=await page.evaluate(()=>({width:innerWidth,scrollX,scrollWidth:document.documentElement.scrollWidth,items:[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&(r.right+scrollX>innerWidth+1||el.scrollWidth>el.clientWidth+1);}).slice(0,12).map(el=>({tag:el.tagName,id:el.id,class:el.className,client:el.clientWidth,scroll:el.scrollWidth,text:el.textContent.slice(0,80),rect:el.getBoundingClientRect().toJSON()}))}));
    assert.ok(overflow.scrollWidth<=overflow.width+1,JSON.stringify(overflow));
    reports.push({name,passed:true,actualAndroidBootAndViews:true,nativeStores:'synthetic RAM only',profileUnchanged:true,externalRequests:0,apiRequests:0,osNetworkCapture:false,...extra});await context.close();
  }};
}
async function check(page,operator='wienernetze'){
  await page.locator('#local-meter-operator').selectOption(operator);await page.locator('#local-meter-check').click();
  await page.locator('#local-meter-result-title').waitFor({state:'visible'});
}
async function hints(page,{device='IME',interval='quarter-hour',delivery='day'}={}){
  await page.locator('#local-readiness-details > summary').click();
  await page.locator('#local-readiness-interval').selectOption(interval);await page.locator('#local-readiness-delivery').selectOption(delivery);
  await page.locator('#local-readiness-device').locator('xpath=ancestor::details[1]').locator('summary').click();
  await page.locator('#local-readiness-device').selectOption(device);
}
async function visiblePrimary(page){
  const nav=await page.locator('#local-navigation').boundingBox();
  for(const id of ['local-meter-next','local-meter-back']){
    const box=await page.locator('#'+id).boundingBox();assert.ok(box.height>=44,id+' touch target');
    assert.ok(box.y>=0&&box.y+box.height<=(nav?nav.y:705)+1,id+' initially above navigation');
  }
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    const simple=await environment(browser,{simpleView:true}),s=simple.page;await check(s);
    await visiblePrimary(s);assert.equal(await s.locator('#local-readiness-details').isVisible(),false);
    assert.equal(await s.locator('#local-readiness').getAttribute('data-readiness'),'needs-details');
    assert.match(await s.locator('#local-readiness-meter').textContent(),/bestätigt/);assert.doesNotMatch(await s.locator('#local-readiness').textContent(),/AT001000/);
    await s.screenshot({path:path.join(output,'01-Einfacher-naechster-Schritt.png')});
    await simple.finish('simple-360x705-primary-actions-remain-visible-capabilities-unknown');

    const current=await environment(browser),p=current.page;await check(p);await hints(p,{delivery:'month'});
    assert.equal(await p.locator('#local-readiness').getAttribute('data-readiness'),'prepared');
    assert.match(await p.locator('#local-readiness-timing').textContent(),/Monatliche/);assert.match(await p.locator('#local-readiness-warnings').textContent(),/nicht automatisch jeden Vortag/);
    await p.locator('#local-readiness-device').selectOption('IMS');assert.equal(await p.locator('#local-readiness').getAttribute('data-readiness'),'conflicting-details');
    assert.match(await p.locator('#local-readiness-values').textContent(),/Widersprüchliche/);
    await p.locator('#local-meter-back').click();await check(p,'netz-noe');
    assert.equal(await p.locator('#local-readiness-interval').inputValue(),'unknown');assert.equal(await p.locator('#local-readiness').getAttribute('data-readiness'),'needs-meter');
    assert.equal(await p.locator('#local-meter-portal').count(),0);assert.equal(await p.locator('#local-meter-api').count(),0);
    await current.finish('wiener-ime-monthly-and-ims-conflict-operator-switch-clears-hints');

    const noe=await environment(browser,{operator:'netz-noe'}),n=noe.page;await check(n,'netz-noe');await hints(n,{device:'unknown',interval:'day',delivery:'month'});
    assert.equal(await n.locator('#local-readiness').getAttribute('data-readiness'),'prepared');
    assert.match(await n.locator('#local-readiness-values').textContent(),/Tageswerte/);assert.match(await n.locator('#local-readiness-timing').textContent(),/Monatliche/);
    assert.equal(await n.locator('#local-meter-portal').count(),0);assert.equal(await n.locator('#local-meter-api').count(),0);assert.equal(await n.locator('#local-portal').isVisible(),false);
    assert.match(await n.locator('#local-readiness-next').textContent(),/müssen noch/);
    await noe.finish('noe-unknown-model-daily-values-monthly-delivery-never-use-wiener-fallback');

    const large=await environment(browser,{fontSize:27}),l=large.page;await check(l);await visiblePrimary(l);await hints(l);
    for(const id of ['local-readiness-interval','local-readiness-delivery','local-readiness-device']){
      await l.locator('#'+id).scrollIntoViewIfNeeded();const box=await l.locator('#'+id).boundingBox();assert.ok(box.height>=44);assert.ok(box.x>=0&&box.x+box.width<=361);
    }
    await large.finish('large-font-360x705-primary-actions-initially-visible-and-fields-stay-within-screen');

    const reopen=await environment(browser),r=reopen.page;await check(r);await hints(r);
    await r.reload();await r.locator('#android-welcome-setup').click();await r.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');await r.locator('#local-tab-data').click();await check(r);
    for(const id of ['local-readiness-interval','local-readiness-delivery','local-readiness-device'])assert.equal(await r.locator('#'+id).inputValue(),'unknown');
    await reopen.finish('cold-reopen-discards-hints-without-writing-confirmed-household');

    const demo=await environment(browser,{demo:true}),d=demo.page;await check(d);
    assert.equal(await d.locator('#local-readiness').isVisible(),false);assert.equal(await d.evaluate(()=>__pilot.reads),0);
    await demo.finish('demo-does-not-open-own-household-for-readiness');
    const result={passed:true,reports};fs.writeFileSync(path.join(output,'Ergebnis.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
