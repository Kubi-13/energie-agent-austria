/* Offline synthetic device replacement through the actual app UI. Not a physical-device test. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium,webkit} = require('playwright');
const root=path.resolve(__dirname,'..'), reports=[];
const meter='AT9999990000000000000000000000001';

async function device(browser,name,{native=false,virtualPasskey=false,width=820,offline=true,householdRecord=null}={}) {
  const origin='https://'+name+'.beispiel.test';
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:1180},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[],api=[];page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push(error.message));
  context.on('request',req=>{const url=new URL(req.url());if(url.origin!==origin)external.push(req.url());if(url.pathname.startsWith('/api/'))api.push(url.pathname);});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
    const overrides=native?{'day.html':'android/web/day.html',...Object.fromEntries(['android-boot','invoice-platform','backup-platform','household-platform','meter-documents-platform','wienernetze-platform','history-backup-platform'].map(name=>[name+'.js','android/web/'+name+'.js']))}:{};
    const file=path.join(root,overrides[name]||'dist/'+name);
    if(native&&name==='day.html')return route.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())});
    return fs.existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:''});
  });
  let cdp,authenticatorId;
  if(virtualPasskey){
    cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable',{enableUI:false});
    ({authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',ctap2Version:'ctap2_1',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,hasPrf:true,automaticPresenceSimulation:true}}));
  }
  if(native)await page.addInitScript(initialRecord=>{
    globalThis.__native={setup:null,reads:0,writes:0,legacyCalls:0,saved:null,selected:null};
    globalThis.__household={text:initialRecord,counter:0,reads:0,writes:0,removes:0,failWrite:false};
    const revision=()=> 'a'.repeat(32)+'-'+__household.counter;
    globalThis.HouseholdHost={
      read(){__household.reads++;return JSON.stringify({ok:true,value:__household.text,revision:revision()});},
      write(text,proof){if(proof!==revision())return '{"ok":false}';__household.counter++;if(__household.failWrite)return JSON.stringify({ok:false,revision:revision()});__household.writes++;__household.text=text;return JSON.stringify({ok:true,revision:revision()});},
      remove(proof){if(proof!==revision())return '{"ok":false}';__household.counter++;__household.removes++;__household.text=null;return JSON.stringify({ok:true,revision:revision()});}
    };
    globalThis.EnergyAndroidHost={read(){__native.legacyCalls++;throw Error('Old profile forbidden');},write(){__native.legacyCalls++;throw Error('Old profile forbidden');},remove(){__native.legacyCalls++;throw Error('Old profile forbidden');}};
    globalThis.InvoiceSetupHost={read(){__native.reads++;return JSON.stringify({ok:true,value:__native.setup?JSON.stringify(__native.setup):null});},save(text){__native.writes++;__native.setup=JSON.parse(text);return '{"ok":true}';},clear(){__native.writes++;__native.setup=null;return '{"ok":true}';}};
    globalThis.InvoiceHost={requestImage(){throw Error('No OCR needed');},cancelImage(){}};
    // This older fixture exercises household/setup backup only. The optional
    // native example capability is present but no provider action is requested.
    const exampleUnavailable=()=>'{"ok":false,"code":"unavailable"}';
    globalThis.WienerNetzeHost={beginExample:exampleUnavailable,confirmExample:exampleUnavailable,readYesterdayExample:exampleUnavailable,disconnectExample:exampleUnavailable};
    globalThis.MeterDocumentsHost={request(command,payload,requestId){
      if(command!=='snapshot')throw Error('This household fixture has no meter photographs');
      queueMicrotask(()=>dispatchEvent(new CustomEvent('eaa-meter-documents',{detail:{requestId,status:'ok',value:{revision:'c'.repeat(64),documents:[]}}})));
    },cancel(){}};
    const respond=detail=>setTimeout(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail})),0);
    globalThis.BackupHost={save(text,requestId){__native.saved=text;respond({requestId,status:'ok'});},open(requestId){respond({requestId,status:__native.selected?'ok':'cancelled',text:__native.selected||undefined});},cancel(){}};
  },householdRecord);
  await page.goto(origin+'/day.html');await context.setOffline(offline);
  if(native) {await page.locator('#android-welcome-example').click();await page.locator('#local-demo-skip').click();}
  async function captureService(){await page.evaluate(()=>{const original=EnergyLocalView.mount;EnergyLocalView=Object.freeze({mount(container,options){globalThis.__service=options.service;return original(container,options);}});});}
  async function enter(kind){await captureService();await page.locator('#passkey-'+kind).click();await page.locator('#local-navigation').waitFor();}
  async function open(){await page.locator('#local-tab-data').click();await page.locator('#local-backup-open').click();await page.locator('#backup-view').waitFor();}
  async function own({advanced=true}={}){
    await captureService();
    await page.evaluate(()=>dispatchEvent(new Event('eaa-android-back',{cancelable:true})));
    await page.locator('#android-welcome-title').waitFor({state:'visible'});await page.locator('#android-welcome-setup').click();
    await page.waitForFunction(()=>document.querySelector('.el-app')?.getAttribute('aria-busy')==='false');
    const stage=await page.locator('.el-app').getAttribute('data-setup-stage');
    if(stage==='1'){
      assert.equal(await page.locator('#local-navigation').isVisible(),false);await page.locator('#local-setup-skip').click();
      await page.locator('#local-first-setup-confirm').click();assert.equal(await page.locator('#local-first-setup-keep').isChecked(),false);
      await page.locator('#local-first-setup-remember').click();
    }
    await page.locator('#local-tab-data').click();if(advanced)await page.locator('#local-advanced-view').check();
  }
  async function exportFile(practice=false){
    if(practice)await page.locator('#backup-more > summary').click();
    await page.locator(practice?'#backup-practice':'#backup-create').click();await page.locator('#backup-export').waitFor();
    const code=await page.locator('#backup-rescue-code').innerText();
    assert.equal(await page.locator('#backup-save').isEnabled(),false);
    await page.locator('#backup-code-check').fill(code.replace(/\s/g,'').slice(-8));await page.locator('#backup-code-kept').check();
    let envelope;
    if(native){await page.locator('#backup-save').click();await page.locator('#backup-done').waitFor();envelope=await page.evaluate(()=>__native.saved);}
    else {const waiting=page.waitForEvent('download');await page.locator('#backup-save').click();const downloaded=await waiting;envelope=fs.readFileSync(await downloaded.path(),'utf8');await page.locator('#backup-done').waitFor();assert.match(await page.locator('#backup-done-title').innerText(),/Download angefordert/);}
    assert.match(envelope,/^EAA-BACKUP-1:/);assert.equal(envelope.includes(meter),false);assert.equal(envelope.includes(code),false);assert.equal(envelope.includes('supplier'),false);
    assert.equal(await page.locator('#backup-rescue-code').innerText(),'');
    return {code,envelope};
  }
  async function selectFile(envelope,{initial=false}={}){
    if(!initial)await page.locator('#backup-restore').click();
    if(native){await page.evaluate(text=>{__native.selected=text;},envelope);await page.locator('#backup-file').click();}
    else {const choosing=page.waitForEvent('filechooser');await page.locator('#backup-file').click();const chooser=await choosing;await chooser.setFiles({name:'Energie-Agent-Austria-Sicherung.eaa-backup',mimeType:'application/octet-stream',buffer:Buffer.from(envelope)});}
    try {await page.locator('#backup-unlock').waitFor();}
    catch(error){console.error({device:name,status:await page.locator('#backup-status').innerText()});throw error;}
  }
  async function unlock(code){await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();}
  async function confirm(){assert.equal(await page.locator('#backup-commit').isEnabled(),false);await page.locator('#backup-confirm').check();await page.locator('#backup-commit').click();}
  async function verifyFile(file,{afterExport=false}={}){
    if(!afterExport)await page.locator('#backup-more > summary').click();
    await page.locator(afterExport?'#backup-test-restore':'#backup-verify').click();
    await selectFile(file.envelope,{initial:true});await unlock(file.code);await page.locator('#backup-done').waitFor();
    assert.equal(await page.locator('#backup-review').isVisible(),false);assert.equal(await page.locator('#backup-storage').isVisible(),false);
    assert.match(await page.locator('#backup-done-text').innerText(),/Es wurde nichts übernommen/);
  }
  async function finish(label){
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,label+' overflow');
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);
    if(native)assert.equal(await page.evaluate(()=>__native.legacyCalls),0);
    reports.push({name:label,width,passed:true,offlineBrowser:offline,allNonFixtureRequestsBlocked:true,externalRequests:0,apiRequests:0,physicalDevice:false,nativeBridge:native?'synthetic':'none'});
    await context.close();
  }
  return {page,context,cdp,authenticatorId,enter,open,own,exportFile,selectFile,unlock,confirm,verifyFile,finish,captureService};
}
async function main(){
  if(process.env.EAA_SCREENSHOT_DIR)fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  let own,sourceModel,oldEnvelope;
  try{
    const a=await device(browser,'device-a',{virtualPasskey:true,width:412});
    sourceModel=await a.page.evaluate(()=>{
      const data=EnergyBackupData.unpack(EnergyBackupData.example()).data;
      data.contract.supplier='Erfundener Haushalt A';data.settings.priceCt=29;
      localStorage.setItem(EnergyLocalStore.KEY,JSON.stringify(data));return data;
    });
    await a.page.reload();await a.enter('setup');await a.page.locator('#passkey-lock').waitFor();await a.open();own=await a.exportFile();
    oldEnvelope=await a.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY));assert.match(oldEnvelope,/^EAA-PASSKEY-/);
    await a.verifyFile(own,{afterExport:true});assert.match(await a.page.locator('#backup-done-text').innerText(),/stimmt mit der soeben erstellten Sicherung überein/);
    assert.match(await a.page.locator('#backup-done-summary').innerText(),/7 Verbrauchstage/);assert.equal(await a.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY)),oldEnvelope);
    if(process.env.EAA_SCREENSHOT_DIR)await a.page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Sicherung-schreibfrei-geprueft-Telefon.png'),fullPage:true});
    await a.finish('Chromium: protected source exports and reselects an identical encrypted household; verification leaves the profile unchanged');

    const b=await device(browser,'device-b',{virtualPasskey:true});await b.enter('setup');await b.open();
    const before=await b.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY));await b.selectFile(own.envelope);
    const wrong=await b.page.evaluate(()=>EnergyBackupCrypto.createCode());await b.unlock(wrong);
    await b.page.waitForFunction(()=>document.querySelector('#backup-status').textContent.includes('konnte nicht geöffnet'));
    assert.equal(await b.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY)),before);
    await b.unlock(own.code);await b.page.locator('#backup-review').waitFor();
    assert.equal(await b.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY)),before,'preview must not write');
    if(process.env.EAA_SCREENSHOT_DIR){fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});await b.page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Wiederherstellung-pruefen-Tablet.png'),fullPage:true});}
    await b.confirm();await b.page.locator('#backup-done').waitFor();
    let restored=await b.page.evaluate(async()=>JSON.parse((await __service.backupSnapshot()).text));assert.deepEqual(restored,sourceModel);
    await b.page.locator('#passkey-lock').click();await b.page.locator('#passkey-unlock').click();await b.page.locator('#local-navigation').waitFor();
    assert.equal(await b.page.evaluate(async()=>JSON.parse((await __service.backupSnapshot()).text).contract.supplier),'Erfundener Haushalt A');
    await b.finish('Chromium: independent device, wrong code, confirm, encrypted save and reopen');

    const c=await device(browser,'replacement',{virtualPasskey:true,width:412});
    // The old record comes from a different origin and authenticator: its passkey is unavailable here.
    await c.page.evaluate(text=>localStorage.setItem('at.energieagent.local.v1',text),oldEnvelope);await c.page.reload();await c.captureService();
    await c.page.locator('#passkey-restore').click();await c.selectFile(own.envelope,{initial:true});await c.unlock(own.code);await c.page.locator('#backup-review').waitFor();
    assert.equal(await c.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY)),oldEnvelope);
    await c.confirm();await c.page.locator('#passkey-lock').waitFor();
    assert.deepEqual(await c.page.evaluate(async()=>JSON.parse((await __service.backupSnapshot()).text)),sourceModel);
    assert.notEqual(await c.page.evaluate(()=>localStorage.getItem(EnergyLocalStore.KEY)),oldEnvelope);
    await c.finish('Chromium: lost passkey replaced after consent with a new virtual passkey');

    const ram=await device(browser,'replacement-session',{width:412});
    await ram.enter('temporary');await ram.open();await ram.selectFile(own.envelope);await ram.unlock(own.code);
    await ram.page.locator('#backup-review').waitFor();
    assert.equal(await ram.page.evaluate(()=>localStorage.length),0);
    await ram.confirm();await ram.page.locator('#backup-done').waitFor();
    assert.deepEqual(await ram.page.evaluate(async()=>JSON.parse((await __service.backupSnapshot()).text)),sourceModel);
    assert.equal(await ram.page.locator('#backup-storage').isVisible(),false);
    assert.equal(await ram.page.locator('#local-remember').isVisible(),false);
    assert.equal(await ram.page.evaluate(()=>localStorage.length),0);
    await ram.page.reload();await ram.enter('temporary');
    assert.equal(await ram.page.evaluate(async()=> (await __service.snapshot()).contract.supplier),'');
    assert.equal(await ram.page.evaluate(()=>localStorage.length),0);
    await ram.finish('Chromium: independent device imports an encrypted backup without a passkey, in memory only');

    const n1=await device(browser,'android-a',{native:true,width:412});
    const oldSetup={version:1,meterId:meter,operatorId:'wienernetze'};
    await n1.page.evaluate(value=>{__native.setup=value;},oldSetup);
    assert.equal(await n1.page.locator('#local-backup-open').isVisible(),false,'A demo without a history capability cannot open personal setup backup');
    await n1.own();await n1.open();
    // Exercise compatibility with a fabricated older setup-only file through the explicit local destination.
    const fragment=await n1.page.evaluate(async data=>{const code=await EnergyBackupCrypto.createCode();return {code,envelope:await EnergyBackupCrypto.seal(EnergyBackupData.pack('invoice-setup',data),code)};},oldSetup);
    await n1.selectFile(fragment.envelope);await n1.unlock(fragment.code);await n1.page.locator('#backup-review').waitFor();
    assert.equal(await n1.page.evaluate(()=>__household.writes),0);await n1.confirm();await n1.page.locator('#backup-done').waitFor();assert.equal(await n1.page.locator('#backup-storage').isVisible(),false);
    assert.deepEqual(await n1.page.evaluate(()=>__service.snapshot().invoiceSetup),{meterId:meter,operatorId:'wienernetze'});
    assert.deepEqual(await n1.page.evaluate(()=>[__native.reads,__native.writes,__household.writes]),[0,0,0]);
    await n1.page.locator('#backup-again').click();const setupBackup=await n1.exportFile();
    const inspectionBefore=await n1.page.evaluate(()=>[__native.reads,__native.writes,__household.reads,__household.writes]);
    await n1.verifyFile(setupBackup,{afterExport:true});assert.match(await n1.page.locator('#backup-done-text').innerText(),/stimmt mit der soeben erstellten Sicherung überein/);
    assert.deepEqual(await n1.page.evaluate(()=>[__native.reads,__native.writes,__household.reads,__household.writes]),inspectionBefore);
    assert.deepEqual(await n1.page.evaluate(()=>__native.setup),oldSetup);
    await n1.finish('Android: explicit local setup-only compatibility import and full-profile export; independent legacy setup remains unopened and unchanged');
    const n2=await device(browser,'android-b',{native:true,width:320});await n2.own();await n2.open();await n2.selectFile(setupBackup.envelope);await n2.unlock(setupBackup.code);await n2.page.locator('#backup-review').waitFor();
    assert.equal(await n2.page.evaluate(()=>__household.writes),0);await n2.confirm();await n2.page.locator('#backup-storage').waitFor();await n2.page.locator('#backup-session-only').click();await n2.page.locator('#backup-done').waitFor();
    assert.deepEqual(await n2.page.evaluate(()=>__service.snapshot().invoiceSetup),{meterId:meter,operatorId:'wienernetze'});
    assert.deepEqual(await n2.page.evaluate(()=>[__native.reads,__native.writes,__household.writes]),[0,0,0]);
    await n2.page.locator('#backup-again').click();const practice=await n2.exportFile(true);
    await n2.page.locator('#backup-again').click();await n2.selectFile(practice.envelope);await n2.unlock(practice.code);await n2.page.locator('#backup-review').waitFor();await n2.confirm();await n2.page.locator('#backup-done').waitFor();
    assert.equal(await n2.page.evaluate(()=>__household.writes),0);assert.match(await n2.page.locator('#backup-done-text').innerText(),/kWh/);
    await n2.finish('Android: second local device restores connection in memory; practice backup never changes its own connection or native setup');

    const fullA=await device(browser,'android-household-a',{native:true,width:412});
    assert.equal(await fullA.page.evaluate(()=>__household.reads),0,'startup never reads the new household');
    const startupInvoiceReads=await fullA.page.evaluate(()=>__native.reads);
    const unrelatedOldSetup={version:1,meterId:'AT9999990000000000000000000000002',operatorId:'netz-noe'};
    await fullA.page.evaluate(value=>{__native.setup=value;},unrelatedOldSetup);await fullA.own();
    await fullA.open();await fullA.selectFile(own.envelope);const blankRecord=await fullA.page.evaluate(()=>__household.text);
    await fullA.unlock(own.code);await fullA.page.locator('#backup-review').waitFor();assert.equal(await fullA.page.evaluate(()=>__household.text),blankRecord);
    await fullA.confirm();await fullA.page.locator('#backup-storage').waitFor();assert.equal(await fullA.page.evaluate(()=>__household.text),null);
    assert.equal(await fullA.page.evaluate(()=>__household.writes),0);assert.deepEqual(await fullA.page.evaluate(()=>JSON.parse(__service.backupSnapshot().text)),sourceModel);
    if(process.env.EAA_SCREENSHOT_DIR)await fullA.page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Geraetewechsel-Speicherwahl-Telefon.png'),fullPage:true});
    await fullA.page.locator('#backup-remember').click();await fullA.page.locator('#backup-done').waitFor();assert.deepEqual(await fullA.page.evaluate(()=>JSON.parse(__household.text)),sourceModel);
    assert.match(await fullA.page.locator('#backup-done-text').innerText(),/7 Verbrauchstagen.*auf diesem Gerät gespeichert/);
    await fullA.page.locator('#backup-back').click();await fullA.page.locator('#local-tab-contract').click();
    await fullA.page.locator('#local-contract-supplier').fill('Erfundener Android-Haushalt');await fullA.page.locator('#local-save-contract').click();
    await fullA.page.waitForFunction(()=>JSON.parse(__household.text).contract.supplier==='Erfundener Android-Haushalt');
    await fullA.page.locator('#local-contract-supplier').fill('Noch nicht übernommener Entwurf');
    await fullA.page.locator('#local-tab-data').click();await fullA.page.locator('#local-close-household').click();
    await fullA.page.locator('#local-household-leave-panel').waitFor();
    assert.match(await fullA.page.locator('#local-household-leave-note').innerText(),/noch nicht mit „Übernehmen“/);
    await fullA.page.locator('#local-household-cancel-leave').click();await fullA.page.locator('#local-tab-contract').click();
    assert.equal(await fullA.page.locator('#local-contract-supplier').inputValue(),'Noch nicht übernommener Entwurf');
    assert.equal(await fullA.page.evaluate(()=>JSON.parse(__household.text).contract.supplier),'Erfundener Android-Haushalt');
    await fullA.page.locator('#local-contract-supplier').fill('Erfundener Android-Haushalt');await fullA.page.locator('#local-save-contract').click();
    await fullA.page.waitForFunction(()=>!document.getElementById('local-save-contract').disabled);
    await fullA.page.locator('#local-price').fill('31.5');await fullA.page.locator('#local-save-settings').click();
    await fullA.page.waitForFunction(()=>JSON.parse(__household.text).settings.priceCt===31.5);await fullA.page.locator('#local-advanced-view').uncheck();
    await fullA.page.waitForFunction(()=>JSON.parse(__household.text).settings.simpleView===true);
    const expected=await fullA.page.evaluate(()=>JSON.parse(__household.text));await fullA.open();const fullFile=await fullA.exportFile();
    assert.equal(await fullA.page.evaluate(()=>__native.reads),startupInvoiceReads,'own household does not read the separate invoice store');
    await fullA.page.locator('#backup-back').click();await fullA.page.locator('#local-close-household').click();
    const reads=await fullA.page.evaluate(()=>__household.reads);if(await fullA.page.locator('#android-welcome-title').isVisible())await fullA.page.locator('#android-welcome-example').click();await fullA.page.locator('#local-demo-skip').click();await fullA.page.locator('#local-tab-agent').click();
    assert.equal(await fullA.page.evaluate(()=>__household.reads),reads);assert.doesNotMatch(await fullA.page.locator('body').innerText(),/Erfundener Android-Haushalt/);
    assert.deepEqual(await fullA.page.evaluate(()=>__native.setup),unrelatedOldSetup);assert.equal(await fullA.page.evaluate(()=>__native.writes),0);
    assert.equal(await fullA.page.evaluate(()=>__native.reads),startupInvoiceReads,'returning to demo does not open a private setup automatically');
    await fullA.page.locator('#local-tab-data').click();assert.equal(await fullA.page.locator('#local-previous-setup-open').count(),0);
    assert.equal(await fullA.page.evaluate(()=>__native.reads),startupInvoiceReads,'demo is never given a personal setup capability');
    assert.equal(await fullA.page.evaluate(()=>__household.reads),reads,'demo cannot read a household');
    await fullA.finish('Android full household: browser import, real UI contract/settings edits, export, demo isolation');

    const session=await device(browser,'android-household-session',{native:true,width:320});await session.own();await session.open();await session.selectFile(own.envelope);await session.unlock(own.code);await session.page.locator('#backup-review').waitFor();
    await session.confirm();await session.page.locator('#backup-storage').waitFor();await session.page.locator('#backup-session-only').click();await session.page.locator('#backup-done').waitFor();
    assert.match(await session.page.locator('#backup-done-text').innerText(),/Nur für diese Sitzung.*nicht dauerhaft gespeichert/);
    assert.equal(await session.page.evaluate(()=>__household.text),null);assert.equal(await session.page.evaluate(()=>__household.writes),0);assert.equal(await session.page.evaluate(()=>__service.snapshot().remembered),false);
    await session.finish('Android full household: explicit session-only device change restores seven days without a persistent write');

    const existing={...sourceModel,contract:{...sourceModel.contract,supplier:'Anderer erfundener neuer Haushalt'}};
    const fullB=await device(browser,'android-household-b',{native:true,width:820,householdRecord:JSON.stringify(existing)});
    assert.equal(await fullB.page.evaluate(()=>__household.reads),0);await fullB.own();await fullB.open();
    const prior=await fullB.page.evaluate(()=>__household.text);await fullB.selectFile(fullFile.envelope);await fullB.unlock(fullFile.code);await fullB.page.locator('#backup-review').waitFor();
    assert.equal(await fullB.page.evaluate(()=>__household.text),prior);assert.match(await fullB.page.locator('#backup-review').innerText(),/ersetzt/);
    await fullB.confirm();await fullB.page.locator('#backup-done').waitFor();assert.deepEqual(await fullB.page.evaluate(()=>JSON.parse(__household.text)),expected);
    await fullB.page.locator('#backup-back').click();await fullB.page.getByText('Speichern und Einstellungen',{exact:true}).click();
    await fullB.page.locator('#local-remember').click();await fullB.page.locator('#local-forget-saved-panel').waitFor();
    assert.equal(await fullB.page.locator('#local-remember').isChecked(),true);assert.equal(await fullB.page.evaluate(()=>__household.removes),0);
    await fullB.page.locator('#local-cancel-forget-saved').click();
    const preserved=await fullB.page.evaluate(()=>__household.text);assert.deepEqual(JSON.parse(preserved),expected);
    if(process.env.EAA_SCREENSHOT_DIR){
      fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});await fullB.page.locator('#local-tab-overview').click();
      await fullB.page.evaluate(()=>{const note=document.createElement('p');note.textContent='Prüfaufnahme – ausschließlich erfundene Daten';document.getElementById('day-root').prepend(note);});
      await fullB.page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Android-Haushalt-wiederhergestellt.png'),fullPage:true});
    }
    await fullB.finish('Android full household: second device restores all fields after consent; cancelled opt-out preserves record');
    const restarted=await device(browser,'android-household-restart',{native:true,width:412,householdRecord:preserved});
    assert.equal(await restarted.page.evaluate(()=>__household.reads),0);await restarted.own({advanced:false});
    assert.deepEqual(await restarted.page.evaluate(()=>JSON.parse(__service.backupSnapshot().text)),expected);
    assert.equal((await restarted.page.evaluate(()=>__service.snapshot().summary)).receivedIntervals,96);
    await restarted.finish('Android full household: simulated process restart reloads data and local agent analysis');
  }finally{await browser.close();}
  if(process.env.PLAYWRIGHT_BROWSERS_PATH){
    const browser=await webkit.launch({headless:true});
    try{
      // Windows WebKit's offline emulation also denies new Blob(...).text().
      // Keep all external routes blocked; do not claim an offline-OS/iPad test.
      const a=await device(browser,'webkit-a',{width:820,offline:false});await a.enter('demo');await a.open();const file=await a.exportFile();await a.finish('WebKit: tablet export with external network routes blocked');
      const b=await device(browser,'webkit-b',{width:820,offline:false});await b.enter('demo');await b.open();await b.selectFile(file.envelope);await b.unlock(file.code);await b.page.locator('#backup-review').waitFor();await b.confirm();await b.page.locator('#backup-done').waitFor();
      assert.match(await b.page.locator('#backup-done-text').innerText(),/kWh/);assert.equal(await b.page.evaluate(()=>localStorage.length),0);
      await b.page.locator('#backup-again').click();await b.verifyFile(own);assert.match(await b.page.locator('#backup-done-summary').innerText(),/Deine lokale Übersicht/);
      assert.equal(await b.page.evaluate(()=>localStorage.length),0);assert.equal(await b.page.locator('#backup-commit').isVisible(),false);
      await b.finish('WebKit: separate tablet example restored; own household backup inspected in demo without profile storage or restore controls');
    }finally{await browser.close();}
  }
  console.log(JSON.stringify({passed:true,scope:'synthetic UI device change with real encryption',physicalDevice:false,osNetworkCapture:false,reports},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
