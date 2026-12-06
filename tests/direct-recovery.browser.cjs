/* Full bundled Android entrance/UI/ports with synthetic native hosts. No Android device proof. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://direct-recovery.beispiel.test';
const output=path.join(root,'output','Direkter-Geraetewechsel-Browser'),reports=[],codes=[];
fs.mkdirSync(output,{recursive:true});

async function environment(browser,fontScale=1){
 const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],external=[],api=[],csp=[];page.setDefaultTimeout(10000);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',message=>{if(/Content Security Policy|Refused to load/.test(message.text()))csp.push(message.text());});
 context.on('request',request=>{const url=new URL(request.url());if(url.origin!==origin)external.push(request.url());if(url.pathname.startsWith('/api/'))api.push(url.pathname);});
 await context.route('**/*',route=>{
  const url=new URL(route.request().url()),name=url.pathname.slice(1);
  if(url.origin!==origin||!/^[-a-zA-Z0-9._/]+$/.test(name)||name.includes('..'))return route.abort();
  const overrides={'day.html':'android/web/day.html','android-boot.js':'android/web/android-boot.js','invoice-platform.js':'android/web/invoice-platform.js','backup-platform.js':'android/web/backup-platform.js','household-platform.js':'android/web/household-platform.js','meter-documents-platform.js':'android/web/meter-documents-platform.js'};
  const file=path.join(root,overrides[name]||'dist/'+name);
  if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
  if(name==='day.html')return route.fulfill({contentType:'text/html',body:fs.readFileSync(file,'utf8').replace('@@VERSION@@',fs.readFileSync(path.join(root,'VERSION'),'utf8').trim())});
  return route.fulfill({path:file});
 });
 await page.addInitScript(()=>{
  globalThis.__recovery={reads:0,writes:0,deletes:0,text:null,rev:0,legacyCalls:0,fileOpens:0,photoCommands:[],restores:0,photos:[],photoRevision:'c'.repeat(64)};
  const revision=()=> 'a'.repeat(32)+'-'+__recovery.rev;
  globalThis.HouseholdHost={
   read(){__recovery.reads++;return JSON.stringify({ok:true,value:__recovery.text,revision:revision()});},
   write(value,proof){if(proof!==revision())return '{"ok":false}';__recovery.writes++;__recovery.rev++;__recovery.text=value;return JSON.stringify({ok:true,revision:revision()});},
   remove(){__recovery.deletes++;throw Error('No profile deletion in this fixture');}
  };
  const forbidden=()=>{__recovery.legacyCalls++;throw Error('Legacy or capture operation forbidden');};
  globalThis.EnergyAndroidHost={read:forbidden,write:forbidden,remove:forbidden};
  globalThis.InvoiceSetupHost={read:forbidden,save:forbidden,clear:forbidden};
  globalThis.InvoiceHost={requestImage:forbidden,requestMeterImage:forbidden,cancelImage(){}};
  globalThis.BackupHost={open(requestId){__recovery.fileOpens++;setTimeout(()=>dispatchEvent(new CustomEvent('eaa-backup-file',{detail:{requestId,status:'ok',text:__recovery.fixture.file}})),0);},save:forbidden,saveMeasurements:forbidden,cancel(){}};
  globalThis.MeterDocumentsHost={request(command,text,requestId){
   const payload=JSON.parse(text);__recovery.photoCommands.push(command);let value;
   if(command==='planRestore')value={revision:__recovery.photoRevision,imported:__recovery.photos.length?0:1,skipped:__recovery.photos.length?1:0,total:1};
   else if(command==='restore'){
    if(payload.confirmed!==true||payload.expectedRevision!==__recovery.photoRevision||payload.documents.length!==1)throw Error('Missing photo confirmation or revision');
    const existed=__recovery.photos.length>0;__recovery.restores++;if(!existed)__recovery.photos=[{...payload.documents[0],id:'f'.repeat(32)}];
    __recovery.photoRevision='d'.repeat(64);value={imported:existed?0:1,skipped:existed?1:0,total:1};
   }else if(command==='list')value=__recovery.photos.map(({image,...metadata})=>metadata);
   else if(command==='load')value=__recovery.photos.find(photo=>photo.id===payload.id);
   else throw Error('Unexpected photo command');
   setTimeout(()=>dispatchEvent(new CustomEvent('eaa-meter-documents',{detail:{requestId,status:'ok',value}})),0);
  },cancel(){}};
 });
 await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
 await page.evaluate(async scale=>{
  document.documentElement.style.fontSize=18*scale+'px';
  const meterId='AT0010001010012345678901234567890',canvas=document.createElement('canvas');canvas.width=80;canvas.height=64;
  const paint=canvas.getContext('2d');paint.fillStyle='#eee';paint.fillRect(0,0,80,64);paint.fillStyle='#111';paint.font='12px sans-serif';paint.fillText('TEST',10,35);
  const photo={id:'b'.repeat(32),createdAt:Date.now(),operatorId:'wienernetze',meterId,serialNumber:null,model:'AM550-Test',image:canvas.toDataURL('image/jpeg',0.8)};
  const data=EnergyLocalStore.blank();data.invoiceSetup={meterId,operatorId:'wienernetze'};
  const clear=EnergyBackupData.pack('household',data,{documents:[photo]});
  const code=await EnergyBackupCrypto.createCode(),file=await EnergyBackupCrypto.seal(clear,code);
  __recovery.fixture={photo,code,file};
 },fontScale);
 const code=await page.evaluate(()=>__recovery.fixture.code);codes.push(code);
 async function finish(name){
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);
  assert.equal(await page.evaluate(()=>__recovery.legacyCalls),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  reports.push({name,passed:true,fontScale,actualAndroidHtmlCssBootLocalViewBackupUiAndPorts:true,actualV2CodecAndAesGcm:true,offlineBrowser:true,nativeHosts:'synthetic',systemFilePicker:'synthetic',physicalDevice:false,osNetworkCapture:false});
  await context.close();
 }
 return{context,page,code,finish};
}
async function assertCompact(page){
 await page.locator('#backup-file').waitFor();
 assert.equal(await page.locator('.el-app').getAttribute('data-setup-stage'),'0');
 assert.equal(await page.locator('.el-app').getAttribute('data-restore-only'),'true');
 assert.equal(await page.locator('.el-app > .el-header').isVisible(),false);assert.equal(await page.locator('#local-navigation').isVisible(),false);
 assert.equal(await page.locator('#contract-ocr-view').count(),0);assert.equal(await page.locator('#backup-own-restore').isVisible(),false);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--el-navigation-space').trim()),'0px');
 assert.deepEqual(await page.evaluate(()=>[__recovery.writes,__recovery.deletes,__recovery.fileOpens,__recovery.restores,__recovery.legacyCalls]),[0,0,0,0,0]);
 assert.equal(await page.locator('#backup-help').evaluate(el=>el.open),false);
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
 try{
  const cancelled=await environment(browser),cancel=cancelled.page;
  await cancel.locator('#android-welcome-backup').click();await assertCompact(cancel);
  await cancel.locator('#backup-back').click();await cancel.locator('#android-welcome-title').waitFor();
  assert.equal(await cancel.locator('#backup-view').count(),0);assert.equal(await cancel.locator('#android-workspace').isVisible(),false);
  assert.deepEqual(await cancel.evaluate(()=>[__recovery.writes,__recovery.deletes,__recovery.restores,__recovery.legacyCalls]),[0,0,0,0]);
  await cancelled.finish('cancel-direct-device-change-before-file-returns-welcome-without-writing');
  const reviewed=await environment(browser),review=reviewed.page;
  await review.locator('#android-welcome-backup').click();await assertCompact(review);await review.locator('#backup-file').click();
  await review.locator('#backup-unlock-code').fill(reviewed.code);await review.locator('#backup-open').click();await review.locator('#backup-review').waitFor();
  assert.equal(await review.locator('#backup-commit').isEnabled(),false);
  await review.evaluate(()=>dispatchEvent(new Event('eaa-android-back',{cancelable:true})));await review.locator('#android-welcome-title').waitFor();
  assert.equal(await review.locator('#backup-view').count(),0);
  assert.deepEqual(await review.evaluate(()=>[__recovery.writes,__recovery.deletes,__recovery.restores,__recovery.photos.length]),[0,0,0,0]);
  await reviewed.finish('android-back-from-decrypted-review-discards-confirmation-and-returns-welcome');
  for(const fontScale of [1,2]){
   const e=await environment(browser,fontScale),p=e.page;
   await p.locator('#android-welcome-backup').click();await assertCompact(p);
   assert.match(await p.locator('#backup-step').innerText(),/1 von 3/);
   if(fontScale===1)await p.screenshot({path:path.join(output,'Browserreferenz-1-Datei.png'),fullPage:true});
   await p.locator('#backup-file').click();await p.locator('#backup-unlock').waitFor();assert.match(await p.locator('#backup-step').innerText(),/2 von 3/);
   await p.locator('#backup-unlock-code').fill(e.code);assert.equal(await p.locator('#backup-unlock-code').getAttribute('type'),'password');
   if(fontScale===1)await p.screenshot({path:path.join(output,'Browserreferenz-2-Code-maskiert.png'),fullPage:true,mask:[p.locator('#backup-unlock-code'),p.locator('#backup-entered-code')],maskColor:'#211934'});
   await p.locator('#backup-open').click();await p.locator('#backup-review').waitFor();assert.match(await p.locator('#backup-step').innerText(),/3 von 3/);
   assert.match(await p.locator('#backup-review-summary').innerText(),/1 Zählerfoto/);assert.doesNotMatch(await p.locator('#backup-review-summary').innerText(),/0 Verbrauchstage|Keine Vertragsangaben/);
   assert.equal(await p.locator('#backup-commit').isEnabled(),false);assert.deepEqual(await p.evaluate(()=>[__recovery.writes,__recovery.deletes,__recovery.restores]),[0,0,0]);
   if(fontScale===1)await p.screenshot({path:path.join(output,'Browserreferenz-3-Pruefen.png'),fullPage:true});
   await p.locator('#backup-confirm').check();await p.locator('#backup-commit').click();await p.locator('#backup-storage').waitFor();
   assert.equal(await p.evaluate(()=>__recovery.restores),1);assert.equal(await p.evaluate(()=>__recovery.photos.length),1);
   assert.equal(await p.evaluate(()=>__recovery.photos[0].image===__recovery.fixture.photo.image),true);
   assert.equal(await p.evaluate(()=>__recovery.text),null,'No durable household without its separate storage choice');
   await p.locator('#backup-session-only').click();await p.locator('#backup-done').waitFor();assert.equal(await p.locator('#backup-back').innerText(),'Übersicht öffnen');
   await p.locator('#backup-back').click();await p.locator('#backup-view').waitFor({state:'detached'});
   assert.equal(await p.locator('#local-page-title').innerText(),'Übersicht');assert.equal(await p.locator('.el-app > .el-header').isVisible(),true);assert.equal(await p.locator('#local-navigation').isVisible(),true);
   assert.equal(await p.locator('.el-app').getAttribute('data-restore-only'),'false');assert.equal(await p.locator('#local-confirmed-meter').textContent(),'Stromzählpunkt: AT0010001010012345678901234567890');
   assert.deepEqual(await p.evaluate(()=>[__recovery.writes,__recovery.deletes,__recovery.restores,__recovery.photos.length]),[0,0,1,1]);
   await e.finish('full-direct-device-recovery-to-own-overview-'+fontScale+'00-percent');
  }
  const result={passed:true,reports,screenshots:'Browser references, not emulator or physical-device screenshots; recovery-code fields masked.'};
  fs.writeFileSync(path.join(output,'Ergebnis.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
}
main().catch(error=>{let message=String(error?.stack||error);for(const code of codes)for(const variant of [code,code.replace(/-/g,''),code.replace(/-/g,' ')])message=message.split(variant).join('[test recovery code redacted]');console.error(message);process.exitCode=1;});
