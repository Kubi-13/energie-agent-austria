/* Actual Android boot/views and WebCrypto; only RAM native stores, camera/OCR and
 * file selection are synthetic. Existing profiles and remote services are forbidden. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'https://simple-interruption.beispiel.test';
const meter = 'AT0010001010012345678901234567890';
const NOW = Date.parse('2026-12-05T12:00:00Z');
const reports = [];

async function environment(browser, {household = null} = {}) {
  const context = await browser.newContext({offline:true, serviceWorkers:'block', viewport:{width:412,height:900}, locale:'de-AT', timezoneId:'Europe/Vienna', reducedMotion:'reduce'});
  const page = await context.newPage(), errors = [], external = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errors.push(e.message));
  context.on('request', r => {if (new URL(r.url()).origin !== origin) external.push(r.url());});
  await context.route('**/*', route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1);
    if (url.origin !== origin || !/^[-a-zA-Z0-9._/]+$/.test(name) || name.includes('..')) return route.abort();
    if (name === 'modules/invoice-ocr.js') return route.fulfill({contentType:'application/javascript', body:`
      globalThis.EnergyInvoiceOcr=Object.freeze({async recognize(file,{signal}={}){
        __simple.ocr++;
        if(signal?.aborted)throw new DOMException('Aborted synthetic OCR','AbortError');
        return{text:'Netzbetreiber: Wiener Netze\\nStrom Zählpunkt: ${meter}',confidence:.99};
      }});`});
    const native = ['android-boot.js','invoice-platform.js','backup-platform.js','household-platform.js','meter-documents-platform.js','wienernetze-platform.js','example-platform.js','history-backup-platform.js'];
    const file = path.join(root, name === 'day.html' ? 'android/web/day.html' : native.includes(name) ? 'android/web/'+name : 'dist/'+name);
    if (!fs.existsSync(file)) return route.fulfill({status:404,body:''});
    return route.fulfill(name === 'day.html' ? {contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@','0.17.47')} : {path:file});
  });
  await page.addInitScript(({now,household}) => {
    Date.now = () => now;
    const f = globalThis.__simple = {household, revision:0, reads:0, writes:0, removes:0, legacyCalls:0, invoiceCalls:0, captureCalls:0, captureCancels:0, ocr:0, requestId:null, camera:'cancelled', file:null, fileMode:'ok', fileRequest:null, fileCancels:0, fileReads:0, externalCalls:0, legacyCanary:'Unberührtes erfundenes Altprofil'};
    const forbidden = () => {f.externalCalls++; throw Error('External data access forbidden in this fixture');};
    globalThis.fetch=forbidden;globalThis.XMLHttpRequest=forbidden;globalThis.WebSocket=forbidden;
    for (const name of ['localStorage','sessionStorage','indexedDB']) Object.defineProperty(globalThis,name,{get:forbidden,configurable:true});
    const revision = () => 'a'.repeat(32)+'-'+f.revision;
    globalThis.HouseholdHost = {
      read(){f.reads++;return JSON.stringify({ok:true,value:f.household,revision:revision()});},
      write(text,proof){if(proof!==revision())return '{"ok":false}';f.writes++;f.household=text;f.revision++;return JSON.stringify({ok:true,revision:revision()});},
      remove(proof){if(proof!==revision())return '{"ok":false}';f.removes++;f.household=null;f.revision++;return JSON.stringify({ok:true,revision:revision()});}
    };
    function legacy(){f.legacyCalls++;throw Error('Legacy profile is outside this test');}
    globalThis.EnergyAndroidHost={read:legacy,write:legacy,remove:legacy};
    function invoice(){f.invoiceCalls++;throw Error('Separate old invoice setup is outside this test');}
    globalThis.InvoiceSetupHost={read:invoice,save:invoice,clear:invoice};
    const image=()=> 'data:image/jpeg;base64,'+btoa(String.fromCharCode(255,216,255,1,2,255,217));
    f.deliverCamera=(requestId,status='ok')=>dispatchEvent(new CustomEvent('eaa-invoice-image',{detail:{requestId,status,...(status==='ok'?{dataURL:image()}:{})}}));
    globalThis.InvoiceHost={
      requestImage(mode,id){f.captureCalls++;f.requestId=id;if(f.camera!=='deferred')queueMicrotask(()=>f.deliverCamera(id,f.camera));},
      cancelImage(){f.captureCancels++;}
    };
    globalThis.WienerNetzeHost={
      beginExample(){return JSON.stringify({ok:true,mode:'example',session:'1'.repeat(32),meters:[{id:'AT0010001010012345678901234567890',label:'Beispiel'}],status:'select-meter'});},
      confirmExample(session,id,confirmed){return JSON.stringify({ok:true,mode:'example',session,meterId:id,status:confirmed?'ready':'select-meter'});},
      readYesterdayExample(session){const date=EnergyDayAnalysis.yesterday(Date.now());return JSON.stringify({ok:true,mode:'example',session,meterId:'AT0010001010012345678901234567890',status:'ready',day:EnergyDayAnalysis.exampleForDate(date),referenceDay:EnergyDayAnalysis.exampleForDate(EnergyDayAnalysis.previousWeekDate(date))});},
      disconnectExample(){return JSON.stringify({ok:true,mode:'example',status:'disconnected'});}
    };
    globalThis.BackupHost={
      open(requestId){f.fileReads++;f.fileRequest=requestId;if(f.fileMode==='deferred')return;queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:f.fileMode==='cancelled'?{requestId,status:'cancelled'}:f.fileMode==='error'?{requestId,status:'error'}:{requestId,status:'ok',text:f.file}})));},
      save(text,requestId){queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId,status:'cancelled'}})));},
      cancel(){f.fileCancels++;}
    };
  }, {now:NOW,household});
  await page.goto(origin+'/day.html');
  await page.locator('#android-welcome-title').waitFor({state:'visible'});
  return {page,context,async finish(name,extra={}) {
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    assert.deepEqual(await page.evaluate(()=>[__simple.legacyCalls,__simple.invoiceCalls,__simple.externalCalls]),[0,0,0]);
    assert.equal(await page.evaluate(()=>__simple.legacyCanary),'Unberührtes erfundenes Altprofil');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
    reports.push({name,passed:true,actualAndroidBootAndViews:true,nativeStores:'RAM-only synthetic',cameraAndOcr:'synthetic',systemFilePicker:'synthetic',legacyReads:0,externalRequests:0,osNetworkCapture:false,...extra});
    await context.close();
  }};
}
async function ready(page){await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');}
async function stage(page,number){await page.waitForFunction(n=>document.querySelector('.el-app')?.getAttribute('data-setup-stage')===String(n),number);}
async function own(page){await page.locator('#android-welcome-setup').click();await ready(page);}
async function cancelWelcome(page){await page.evaluate(()=>{dispatchEvent(new PageTransitionEvent('pagehide'));dispatchEvent(new PageTransitionEvent('pageshow'));});await page.locator('#android-welcome-title').waitFor({state:'visible'});}
async function importFile(page,text,code){await page.evaluate(text=>{__simple.file=text;__simple.fileMode='ok';},text);await page.locator('#backup-file').click();await page.locator('#backup-unlock-code').waitFor({state:'visible'});await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try {
    {
      const e=await environment(browser),p=e.page;
      assert.equal(await p.locator('#local-navigation').count(),0);
      assert.deepEqual(await p.evaluate(()=>[__simple.reads,__simple.writes,__simple.captureCalls]),[0,0,0]);
      assert.equal(await p.locator('#android-welcome-planned').isVisible(),false);
      await p.locator('#android-welcome-advanced').check();assert.equal(await p.locator('#android-welcome-planned').isVisible(),true);
      await p.locator('#android-welcome-advanced').uncheck();
      await own(p);await stage(p,1);assert.equal(await p.locator('#local-setup-photo').isVisible(),true);
      await p.locator('#local-setup-skip').click();await stage(p,2);
      await p.locator('#local-first-setup-confirm').click();await stage(p,3);
      assert.equal(await p.locator('#local-first-setup-keep').isChecked(),false);
      await p.locator('#local-first-setup-remember').click();await stage(p,0);
      assert.equal(await p.locator('#local-panel-overview').isVisible(),true);
      assert.equal(await p.locator('#local-data-status').count(),1);
      assert.equal(await p.locator('#local-data-status').getAttribute('data-kind'),'empty');
      assert.deepEqual(await p.evaluate(()=>[__simple.writes,__simple.removes,__simple.captureCalls]),[0,0,0]);
      await cancelWelcome(p);await own(p);await stage(p,1);
      assert.equal(await p.evaluate(()=>__simple.household),null);
      await e.finish('three-simple-start-ways-optional-contract-and-session-exit-without-persistence');
    }
    let confirmedHousehold;
    {
      const e=await environment(browser),p=e.page;
      await own(p);await stage(p,1);await p.locator('#local-setup-photo').click();await p.locator('#invoice-choose').waitFor({state:'visible'});
      await p.locator('#invoice-capture').click();await p.waitForFunction(()=>document.querySelector('#invoice-status')?.textContent.includes('nichts gespeichert'));
      assert.deepEqual(await p.evaluate(()=>[__simple.writes,__simple.ocr]),[0,0]);
      await p.evaluate(()=>{__simple.camera='deferred';});await p.locator('#invoice-capture').click();await p.locator('#invoice-recognizing').waitFor({state:'visible'});
      const abandonedId=await p.evaluate(()=>__simple.requestId);
      await p.locator('#invoice-cancel').click();await p.locator('#invoice-choose').waitFor({state:'visible'});
      await p.evaluate(id=>__simple.deliverCamera(id,'ok'),abandonedId);
      assert.equal(await p.locator('#invoice-review').isVisible(),false);assert.equal(await p.evaluate(()=>__simple.ocr),0);
      await p.evaluate(()=>{__simple.camera='ok';});await p.locator('#invoice-capture').click();await p.locator('#invoice-review').waitFor({state:'visible'});
      assert.equal(await p.locator('.el-app').getAttribute('data-setup-visible-step'),'2');
      assert.equal(await p.locator('#invoice-save').isDisabled(),true);
      await p.locator('#invoice-meter').fill('AT123');await p.locator('#invoice-confirm').check();assert.equal(await p.locator('#invoice-save').isDisabled(),true);assert.equal(await p.evaluate(()=>__simple.writes),0);
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await p.locator('#invoice-meter').inputValue(),'AT123');
      assert.equal(await p.locator('#invoice-save').isDisabled(),true);
      await p.locator('#invoice-meter').fill(meter);assert.equal(await p.locator('#invoice-confirm').isChecked(),false);
      await p.locator('#invoice-operator').selectOption('wienernetze');await p.locator('#invoice-confirm').check();await p.locator('#invoice-save').click();
      await stage(p,3);assert.equal(await p.evaluate(()=>__simple.writes),0);
      assert.equal(await p.locator('#local-first-setup-keep').isChecked(),false);await p.locator('#local-first-setup-keep').check();
      await p.locator('#local-first-setup-remember').click();await stage(p,0);await ready(p);
      confirmedHousehold=await p.evaluate(()=>__simple.household);assert.ok(confirmedHousehold);
      assert.equal(JSON.parse(confirmedHousehold).invoiceSetup.meterId,meter);
      assert.equal(await p.locator('#local-data-status').count(),1);
      await p.locator('#local-tab-contract').click();assert.equal(await p.locator('#local-contract-scan').isVisible(),true);
      assert.equal(await p.locator('#local-contract-form').isVisible(),false);
      await p.locator('#local-tab-data').click();await p.locator('#local-advanced-view').check();await ready(p);
      await p.locator('#local-tab-contract').click();assert.equal(await p.locator('#local-contract-form').isVisible(),true);
      await e.finish('camera-cancel-late-answer-invalid-meter-correction-and-explicit-encrypted-store-consent',{nativeEncryptionProven:false});
    }
    {
      const e=await environment(browser,{household:confirmedHousehold}),p=e.page;
      assert.deepEqual(await p.evaluate(()=>[__simple.reads,__simple.writes]),[0,0]);
      await own(p);await stage(p,0);assert.equal(await p.locator('#local-panel-overview').isVisible(),true);
      assert.equal(await p.evaluate(()=>__simple.captureCalls),0);
      await p.locator('#local-tab-data').click();assert.match(await p.locator('#local-confirmed-meter').textContent(),new RegExp(meter));
      assert.equal(await p.evaluate(()=>__simple.household),confirmedHousehold);
      await e.finish('saved-synthetic-new-household-reopens-only-after-explicit-local-action',{restartModel:'new page seeded from prior test-owned synthetic native record; actual device persistence tested separately'});
    }
    {
      const e=await environment(browser,{household:confirmedHousehold}),p=e.page;
      await p.locator('#android-welcome-backup').click();await p.locator('#backup-import').waitFor({state:'visible'});
      assert.equal(await p.evaluate(()=>__simple.reads),0);
      await p.evaluate(()=>{__simple.fileMode='cancelled';});await p.locator('#backup-file').click();await p.waitForFunction(()=>document.querySelector('#backup-import')&&!document.querySelector('#backup-import').hidden);
      assert.equal(await p.evaluate(()=>__simple.writes),0);
      const good=await p.evaluate(async()=>{const text=EnergyBackupData.pack('household',JSON.parse(__simple.household),{now:Date.now()}),code=await EnergyBackupCrypto.createCode();return{code,cipher:await EnergyBackupCrypto.seal(text,code)};});
      const wrong=await p.evaluate(()=>EnergyBackupCrypto.createCode());await importFile(p,good.cipher,wrong);
      await p.waitForFunction(()=>document.querySelector('#backup-status')?.textContent.includes('nicht geöffnet'));
      assert.equal(await p.evaluate(()=>__simple.reads),0);assert.equal(await p.evaluate(()=>__simple.writes),0);
      await p.locator('#backup-other-file').click();const body=JSON.parse(good.cipher.slice(13));body.data=(body.data[0]==='A'?'B':'A')+body.data.slice(1);
      await importFile(p,'EAA-BACKUP-1:'+JSON.stringify(body),good.code);await p.waitForFunction(()=>document.querySelector('#backup-status')?.textContent.includes('nicht geöffnet'));
      assert.equal(await p.evaluate(()=>__simple.writes),0);
      await p.locator('#backup-other-file').click();await importFile(p,good.cipher,good.code);await p.locator('#backup-review').waitFor({state:'visible'});
      assert.equal(await p.locator('#backup-commit').isDisabled(),true);await p.locator('#backup-back').click();await p.locator('#android-welcome-title').waitFor({state:'visible'});
      assert.equal(await p.evaluate(()=>__simple.household),confirmedHousehold);assert.deepEqual(await p.evaluate(()=>[__simple.writes,__simple.removes]),[0,0]);
      await e.finish('cancelled-filepicker-wrong-code-tamper-and-preview-abort-preserve-test-owned-household',{actualWebCrypto:true});
    }
    {
      const e=await environment(browser,{household:confirmedHousehold}),p=e.page;
      await p.locator('#android-welcome-example').click();await p.locator('#local-demo-skip').click();await ready(p);
      assert.deepEqual(await p.evaluate(()=>[__simple.reads,__simple.writes]),[0,0]);
      assert.equal(await p.locator('#local-data-status').count(),1);
      assert.equal(await p.locator('#local-data-status').getAttribute('data-kind'),'example');
      await p.locator('#local-tab-agent').click();
      await p.locator('#local-basic-agent-hint').waitFor({state:'visible'});
      assert.ok((await p.locator('#local-basic-agent-title').textContent()).trim());
      assert.ok((await p.locator('#local-basic-agent-text').textContent()).trim());
      assert.equal(await p.locator('#local-agent-api').isVisible(),false);
      await p.locator('#local-basic-agent-action').click();
      assert.equal(await p.locator('#local-panel-overview').isVisible(),true);
      assert.deepEqual(await p.evaluate(()=>[__simple.reads,__simple.writes]),[0,0]);
      await e.finish('one-simple-offline-agent-hint-and-action-with-no-household-read');
    }
    console.log(JSON.stringify({passed:true,scope:'local interruption and failed-attempt simulations with no existing profiles',reports},null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
