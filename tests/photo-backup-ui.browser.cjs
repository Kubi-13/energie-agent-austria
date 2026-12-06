/* Actual Android document/CSS + backup UI/codec/crypto. The destination and file picker
   are synthetic; this is not Android Keystore, SAF, or physical-device evidence. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), reports=[];
const origin='https://photo-backup-ui.beispiel.test';

async function environment(browser,{savedFile=null,partial=false,restoreOnly=false,fontScale=1}={}) {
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
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
  await page.evaluate(({savedFile,partial,restoreOnly,fontScale})=>{
    document.documentElement.style.fontSize=(18*fontScale)+'px';
    if(restoreOnly)document.documentElement.style.setProperty('--el-navigation-space','0px');
    const meterId='AT0010001010012345678901234567890';
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=64;
    const paint=canvas.getContext('2d');paint.fillStyle='#eee';paint.fillRect(0,0,80,64);paint.fillStyle='#111';paint.font='12px sans-serif';paint.fillText('TEST',10,35);
    const documentRecord={id:'b'.repeat(32),createdAt:Date.now(),operatorId:'wienernetze',meterId,serialNumber:null,model:'AM550-Test',image:canvas.toDataURL('image/jpeg',0.8)};
    const data=EnergyLocalStore.blank();data.invoiceSetup={meterId,operatorId:'wienernetze'};
    const payload=EnergyBackupData.pack('household',data,{documents:[documentRecord],example:false,now:Date.now()});
    const backupSummary=EnergyBackupData.unpack(payload).summary;
    if(backupSummary.photoCount!==1||backupSummary.hasPhotoArchive!==true)throw Error('Photo codec fixture unavailable');
    globalThis.__photoBackup={saved:null,selected:savedFile,preview:null,restored:[],commits:0,reads:0,payload,photo:documentRecord};
    const port={mode:'household',async prepare(){return {text:payload,summary:backupSummary};},
      async inspect(text){return {summary:EnergyBackupData.unpack(text).summary};},
      async preview(text){__photoBackup.preview=EnergyBackupData.unpack(text);return {id:'a'.repeat(32),summary:{...__photoBackup.preview.summary,replacesExisting:false}};},
      async commit(id,{confirmed}){
        if(id!=='a'.repeat(32)||confirmed!==true||!__photoBackup.preview)throw Error('Missing explicit consent');
        __photoBackup.commits++;
        if(partial)return {restored:true,remembered:false,photosPending:true,photoCount:1};
        __photoBackup.restored=__photoBackup.preview.documents;
        return {restored:true,remembered:false,photos:{imported:1,skipped:0,total:1}};
      },discard(){__photoBackup.preview=null;}};
    const files={async save(text){__photoBackup.saved=text;return {saved:true};},async open(){return __photoBackup.selected;}};
    const container=document.getElementById('android-workspace');container.replaceChildren();container.hidden=false;
    document.getElementById('android-welcome').hidden=true;
    globalThis.__photoBackupView=EnergyBackupView.mount(container,{port,files,crypto:EnergyBackupCrypto,restoreOnly,
      onClose(){__photoBackupView.destroy();},onRememberRestored:async()=>({remembered:true,storageStatus:'saved'})});
  },{savedFile,partial,restoreOnly,fontScale});
  async function finish(name){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal overflow');
    reports.push({name,passed:true,actualAndroidDocumentAndCss:true,actualBackupUi:true,actualV2Codec:true,actualAesGcm:true,offlineBrowser:true,nativeStorage:'synthetic',systemFilePicker:'synthetic',physicalDevice:false,osNetworkCapture:false});
    await context.close();
  }
  return {page,context,finish};
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    const a=await environment(browser),p=a.page;
    await p.locator('#backup-create').click();await p.locator('#backup-export').waitFor();
    assert.match(await p.locator('#backup-export-summary').innerText(),/1 Zählerfoto enthalten/);
    const code=await p.locator('#backup-rescue-code').innerText();
    assert.equal(await p.locator('#backup-save').isEnabled(),false);
    await p.locator('#backup-code-check').fill(code.replace(/\s/g,'').slice(-8));await p.locator('#backup-code-kept').check();
    await p.locator('#backup-save').click();await p.locator('#backup-done').waitFor();
    const encrypted=await p.evaluate(()=>__photoBackup.saved),sourcePhoto=await p.evaluate(()=>__photoBackup.photo);
    assert.match(encrypted,/^EAA-BACKUP-1:/);assert.equal(encrypted.includes('AM550-Test'),false);assert.equal(encrypted.includes(sourcePhoto.image),false);
    assert.equal(await p.locator('#backup-rescue-code').innerText(),'');
    await a.finish('photo-in-one-encrypted-backup-after-code-acknowledgement');

    const b=await environment(browser,{savedFile:encrypted}),q=b.page;
    await q.locator('#backup-restore').click();await q.locator('#backup-file').click();await q.locator('#backup-unlock').waitFor();
    await q.locator('#backup-unlock-code').fill(code);await q.locator('#backup-open').click();await q.locator('#backup-review').waitFor();
    assert.match(await q.locator('#backup-review-summary').innerText(),/1 Zählerfoto enthalten/);
    assert.match(await q.locator('#backup-replace-note').innerText(),/Vorhandene Zählerfotos bleiben erhalten/);
    assert.equal(await q.evaluate(()=>__photoBackup.commits),0);assert.equal(await q.locator('#backup-commit').isEnabled(),false);
    await q.locator('#backup-confirm').check();await q.locator('#backup-commit').click();await q.locator('#backup-storage').waitFor();
    assert.deepEqual(await q.evaluate(()=>__photoBackup.restored),[sourcePhoto]);
    assert.match(await q.locator('#backup-storage-text').innerText(),/Fotos sind verschlüsselt auf diesem Gerät gespeichert/);
    await q.locator('#backup-session-only').click();await q.locator('#backup-done').waitFor();
    assert.match(await q.locator('#backup-done-text').innerText(),/Haushaltsangaben wurden nicht dauerhaft gespeichert/);
    assert.match(await q.locator('#backup-done-text').innerText(),/1 ergänzt, 0 bereits vorhanden/);
    await b.finish('independent-ui-instance-decrypts-photo-and-confirms-before-synthetic-restore');

    const c=await environment(browser,{savedFile:encrypted,partial:true}),r=c.page;
    await r.locator('#backup-restore').click();await r.locator('#backup-file').click();await r.locator('#backup-unlock').waitFor();
    await r.locator('#backup-unlock-code').fill(code);await r.locator('#backup-open').click();await r.locator('#backup-review').waitFor();
    await r.locator('#backup-confirm').check();await r.locator('#backup-commit').click();await r.locator('#backup-storage').waitFor();
    assert.match(await r.locator('#backup-storage-text').innerText(),/Zählerfotos konnte noch nicht vollständig bestätigt/);
    await r.locator('#backup-remember').click();await r.locator('#backup-done').waitFor();
    assert.match(await r.locator('#backup-done-title').innerText(),/Fotos noch prüfen/);
    assert.match(await r.locator('#backup-done-text').innerText(),/Öffne dieselbe Sicherung erneut/);
    assert.equal(await r.evaluate(()=>__photoBackup.restored.length),0);
    await c.finish('partial-photo-restore-remains-incomplete-after-household-storage-choice');
    for(const fontScale of [1,2]){
      const e=await environment(browser,{savedFile:encrypted,restoreOnly:true,fontScale}),s=e.page;
      assert.equal(await s.locator('#backup-view').getAttribute('data-restore-only'),'true');
      assert.match(await s.locator('#backup-step').innerText(),/1 von 3/);
      assert.equal(await s.locator('#backup-help').evaluate(el=>el.open),false);
      assert.equal(await s.locator('#backup-import .ed-primary').count(),1);
      const screenshotDir=path.join(root,'output','Minimaler-Geraetewechsel-UI');fs.mkdirSync(screenshotDir,{recursive:true});
      await s.screenshot({path:path.join(screenshotDir,'1-Datei-'+fontScale+'00-Prozent.png'),fullPage:true});
      await s.locator('#backup-file').click();assert.match(await s.locator('#backup-step').innerText(),/2 von 3/);
      await s.locator('#backup-unlock-code').fill(code);
      await s.screenshot({path:path.join(screenshotDir,'2-Code-'+fontScale+'00-Prozent.png'),fullPage:true,mask:[s.locator('#backup-unlock-code'),s.locator('#backup-entered-code')],maskColor:'#211934'});
      await s.locator('#backup-open').click();await s.locator('#backup-review').waitFor();
      assert.match(await s.locator('#backup-step').innerText(),/3 von 3/);
      assert.match(await s.locator('#backup-review-summary').innerText(),/1 Zählerfoto/);
      assert.doesNotMatch(await s.locator('#backup-review-summary').innerText(),/0 Verbrauchstage|Keine Vertragsangaben/);
      assert.equal(await s.locator('#backup-commit').isEnabled(),false);assert.equal(await s.evaluate(()=>__photoBackup.commits),0);
      assert.match(await s.locator('#backup-confirm').locator('..').innerText(),/dauerhaft verschlüsselt speichern/);
      await s.locator('#backup-title').scrollIntoViewIfNeeded();
      await s.screenshot({path:path.join(screenshotDir,'Pruefen-'+fontScale+'00-Prozent.png'),fullPage:true});
      await s.locator('#backup-confirm').check();await s.locator('#backup-commit').click();await s.locator('#backup-storage').waitFor();
      assert.match(await s.locator('#backup-storage-text').innerText(),/dauerhaft verschlüsselt gespeichert/);
      await s.locator('#backup-session-only').click();await s.locator('#backup-done').waitFor();
      assert.equal(await s.locator('#backup-back').innerText(),'Übersicht öffnen');assert.equal(await s.locator('#backup-again').isVisible(),false);
      assert.match(await s.locator('#backup-done-text').innerText(),/Haushaltsangaben nur für diese Sitzung/);
      await e.finish('minimal-device-transfer-'+fontScale+'00-percent-text-keeps-confirmation-and-storage-choice');
    }
    console.log(JSON.stringify({passed:true,reports},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
