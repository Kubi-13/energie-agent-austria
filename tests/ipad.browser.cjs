/* Tablet-size touch simulation of the unchanged browser app. Desktop WebKit/Chromium are not iPadOS. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {chromium, webkit} = require('playwright');
const root = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(root,'VERSION'),'utf8').trim();
const output = process.env.EAA_TEST_OUTPUT ? path.resolve(process.env.EAA_TEST_OUTPUT) : path.join(root, 'output/Angriff-Last-'+version);
const origin = 'https://tablet.beispiel.test';
const meter = 'AT0010001010012345678901234567890';
const observations = [];
let syntheticPNG = null;
const sourceNames=['VERSION','dist/day.html','dist/day.css','dist/vendor/invoice-ocr/manifest.json',
  ...fs.readdirSync(path.join(root,'dist/modules')).filter(name=>name.endsWith('.js')).sort().map(name=>'dist/modules/'+name)];
const sourceHashes=()=>Object.fromEntries(sourceNames.map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')]));

async function setup(browser, name, largeText) {
  const engine=browser.browserType().name();
  // Windows WebKit rejects offline navigation before fixture interception, even
  // for a minimal HTML page. Block all non-fixture URLs instead, then switch to
  // offline after the shell/OCR has loaded. Do not equate this with a device test.
  const context = await browser.newContext({offline:engine!=='webkit',serviceWorkers:'block',viewport:{width:820,height:1180},hasTouch:true,
    deviceScaleFactor:1,locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page = await context.newPage();page.setDefaultTimeout(10000);
  const external=[],api=[],errors=[],layoutChecks=[];
  context.on('request',request=>{
    const url=new URL(request.url());
    if(url.origin!==origin)external.push(request.url());
    if(url.pathname.startsWith('/api/'))api.push(url.pathname);
  });
  page.on('pageerror',error=>errors.push(error.message));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin || !/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes('..') || url.search) return route.abort();
    const file=path.join(root,'dist',name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,headers:name==='modules/invoice-worker.js'?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'"}:{}});
  });
  await page.goto(origin+'/day.html');
  await page.locator('#passkey-demo').waitFor();
  if(largeText)await page.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'));
  const store=()=>page.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
  const layout=async(label)=>{
    const dimensions=await page.evaluate(()=>({viewport:innerWidth,content:document.documentElement.scrollWidth}));
    assert.ok(dimensions.content<=dimensions.viewport+1,name+' '+label+' horizontal overflow');
    const boxes=await page.locator('#local-navigation button:visible').evaluateAll(elements=>elements.map(el=>{
      const rect=el.getBoundingClientRect();return {width:rect.width,height:rect.height,label:el.textContent};
    }));
    for(const box of boxes){assert.ok(box.width>=44,name+' tab too narrow');assert.ok(box.height>=44,name+' tab too short');}
    layoutChecks.push({label,...dimensions,navigationButtons:boxes.length});
  };
  const rotate=async(size,label)=>{await page.setViewportSize(size);await page.waitForTimeout(100);await layout(label);};
  const finish=async(extra)=>{
    assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
    observations.push({name,passed:true,largeText,engine,engineVersion:browser.version(),touch:true,initialBrowserOffline:engine!=='webkit',allResourcesFromLocalFixture:true,
      layoutChecks,externalAppRequests:0,apiRequests:0,...extra});
    await context.close();
  };
  return {context,page,store,layout,rotate,finish,engine};
}

async function demonstration(browser,largeText) {
  const e=await setup(browser,'Beispiel-'+(largeText?'200':'100'),largeText),p=e.page;
  const before=await e.store();
  await p.locator('#passkey-demo').tap();
  await p.locator('#local-demo-own-entry').waitFor();
  await p.locator('#local-simple-view').uncheck();
  await p.locator('#local-briefing-items > li').first().waitFor();
  assert.equal(await p.locator('#local-briefing-items > li').count(),3);
  await e.layout('overview-portrait');
  await p.locator('#local-open-wall').tap();await p.locator('#local-wall').waitFor();
  await p.waitForFunction(()=>{const img=document.querySelector('.el-house-scene img');return img?.complete&&img.naturalWidth>0;});
  await e.context.setOffline(true);
  await e.rotate({width:1180,height:820},'wall-landscape');
  await p.screenshot({path:path.join(output,e.engine+'-iPad-Format-Daueransicht-'+(largeText?'200':'100')+'.png'),fullPage:true});
  await e.rotate({width:820,height:1180},'wall-portrait');
  await p.locator('#local-wall-close').tap();
  await p.locator('#local-tab-data').tap();
  assert.equal(await p.locator('#local-invoice-open').isVisible(),false,'Personal invoice scan must remain absent in example view');
  await p.locator('#local-meter-operator').selectOption('wienernetze');await p.locator('#local-meter-check').tap();
  await p.locator('#local-meter-result').waitFor();
  assert.match(await p.locator('#local-meter-result').innerText(),/Beispiel|Vorbereitung|experimentell/i);
  await e.layout('operator-portrait');
  await e.rotate({width:1180,height:820},'operator-landscape');
  await p.locator('#local-tab-overview').tap();await p.locator('#local-simple-view').check();
  await p.locator('[data-simple-view="true"]').waitFor();
  assert.equal(await p.locator('#local-history').isVisible(),false);
  await p.locator('#local-show-history').tap();await p.locator('#local-history').waitFor();
  await p.locator('#local-tab-agent').tap();await p.locator('#local-night-trial-start').tap();
  await p.locator('#local-night-trial-stop').waitFor();
  assert.match(await p.locator('#local-night-trial-text').innerText(),/erfunden|Beispiel/);
  await e.layout('agent-landscape');
  await e.rotate({width:820,height:1180},'agent-portrait');
  await p.screenshot({path:path.join(output,e.engine+'-iPad-Format-Agent-'+(largeText?'200':'100')+'.png'),fullPage:true});
  for(let i=0;i<8;i++){await p.locator('#local-tab-data').tap();await p.locator('#local-tab-overview').tap();await p.locator('#local-tab-agent').tap();}
  assert.equal(await e.store(),before,'Example interactions must not store household data');
  await e.finish({demoPreservedStorage:true,repeatedNavigationActions:24,invoiceEntryBlockedInDemo:true,browserOfflineAfterShell:true});
}

async function invoice(browser,largeText) {
  const e=await setup(browser,'Rechnungsfoto-'+(largeText?'200':'100'),largeText),p=e.page;
  await p.evaluate(()=>{
    const original=EnergyInvoiceOcr;
    globalThis.EnergyInvoiceOcr=Object.freeze({...original,async recognize(...args){const result=await original.recognize(...args);globalThis.__syntheticOcrResult=result;return result;}});
  });
  await p.locator('#passkey-temporary').tap();await p.locator('#local-tab-data').tap();await p.locator('#local-invoice-open').tap();
  await p.locator('#invoice-choose').waitFor();
  const before=await e.store();
  assert.equal(await p.locator('#invoice-camera-input').getAttribute('capture'),'environment');
  assert.equal(await p.locator('#invoice-camera-input').getAttribute('accept'),'image/jpeg,image/png,image/webp');
  const png=syntheticPNG || await p.evaluate(async meter=>{
    const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
    const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,1600,1200);c.fillStyle='#111';
    c.font='bold 54px Arial';c.fillText('STROMRECHNUNG - ERFUNDENES BEISPIEL',70,110);
    c.font='38px Arial';c.fillText('Netzbetreiber: Wiener Netze',70,230);c.fillText('Strom - Zaehlpunktbezeichnung:',70,320);
    c.font='48px Arial';c.fillText(meter.slice(0,2)+' '+meter.slice(2,8)+' '+meter.slice(8,13)+' '+meter.slice(13),70,390);
    return canvas.toDataURL('image/png').split(',')[1];
  },meter);
  if(!syntheticPNG){syntheticPNG=png;fs.writeFileSync(path.join(output,'Erfundene-Testrechnung.png'),Buffer.from(png,'base64'));}
  await p.locator('#invoice-file-input').setInputFiles({name:'erfundene-tabletrechnung.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await p.locator('#invoice-review').waitFor({timeout:30000});
  await e.context.setOffline(true);
  assert.equal(await p.locator('#invoice-meter').inputValue(),meter,JSON.stringify(await p.evaluate(()=>globalThis.__syntheticOcrResult)));
  assert.equal(await p.locator('#invoice-operator').inputValue(),'wienernetze');
  assert.equal(await p.locator('#invoice-save').isEnabled(),false);assert.equal(await e.store(),before);
  await e.layout('invoice-portrait');
  await e.rotate({width:1180,height:820},'invoice-landscape');
  assert.equal(await p.locator('#invoice-meter').inputValue(),meter);
  await p.screenshot({path:path.join(output,e.engine+'-iPad-Format-Rechnungspruefung-'+(largeText?'200':'100')+'.png'),fullPage:true});
  await p.locator('#invoice-confirm').check();await p.locator('#invoice-save').tap();await p.locator('#invoice-done').waitFor();
  assert.match(await p.locator('#invoice-saved-meter').innerText(),new RegExp(meter));
  assert.equal(await e.store(),before,'Saving in a non-persistent session must not opt into storage');
  await p.locator('#invoice-clear').tap();await p.locator('#invoice-confirm-clear').tap();await p.locator('#invoice-choose').waitFor();
  await e.rotate({width:820,height:1180},'invoice-after-clear-portrait');
  assert.equal(await p.locator('#invoice-saved').isVisible(),false);
  await e.finish({realBundledOcr:true,explicitConfirmationRequired:true,rotationPreservedDraft:true,sessionStorageUnchanged:true,physicalCamera:false,browserOfflineAfterRecognition:true});
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const sourceBefore=sourceHashes();
  const webkitInstalled=fs.existsSync(webkit.executablePath());
  const engines=webkitInstalled?[chromium,webkit]:[chromium];let webkitExecuted=false;
  for(const type of engines){
    let browser;
    try {
      browser=await type.launch(type===chromium?{executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
        args:['--disable-sync','--disable-background-networking','--disable-component-update']}:{headless:true});
      if(type===webkit)webkitExecuted=true;
      for(const large of [false,true])for(const scenario of [demonstration,invoice]){
        try {await scenario(browser,large);}
        catch(error){observations.push({name:scenario.name+'-'+(large?'200':'100'),engine:type.name(),largeText:large,passed:false,reason:String(error.message).slice(0,2000)});}
        finally {for(const context of browser.contexts())await context.close();}
      }
    } catch(error){observations.push({name:'browser-launch',engine:type.name(),passed:false,reason:String(error.message).slice(0,2000)});}
    finally {await browser?.close();}
  }
  const sourceUnchanged=JSON.stringify(sourceBefore)===JSON.stringify(sourceHashes());
  const result={version,passed:sourceUnchanged&&observations.every(item=>item.passed),sourceUnchanged,sourceHashes:sourceBefore,kind:'Desktop browser engines with tablet-format touch simulation, not iPadOS/Safari device',
    operatingSystem:process.platform,webkitInstalled,webkitExecuted,physicalIPadTest:false,nativeIOSBuild:false,
    networkMode:'All app requests supplied from local fixtures; Chromium offline throughout, WebKit offline after shell/recognition',serviceWorkerTest:false,osNetworkCapture:false,
    webkitHarnessLimit:'Windows WebKit offline navigation rejects before route interception, confirmed with minimal HTML; initial fixture loading therefore uses routing isolation instead',
    requiredDeviceTests:['Safari/iPadOS and home-screen app','real camera and photo picker','device passkey/PRF and protected profile','actual offline cache reopening','VoiceOver and native display settings'],observations};
  fs.writeFileSync(path.join(output,'iPad-Simulation.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
  if(!result.passed)process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
