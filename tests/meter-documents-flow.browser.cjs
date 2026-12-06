/* Actual Android HTML/CSS and JavaScript with fixed synthetic native replies.
   This tests browser UI visibility and Blob decoding, not Android Keystore, QR decoding or PDF bytes. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const origin='https://meter-documents.beispiel.test';
const meterId='AT0010001010012345678901234567890';
const reports=[];

async function environment(browser) {
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[],api=[],csp=[];page.setDefaultTimeout(10000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/Content Security Policy|Refused to load the image/.test(message.text()))csp.push(message.text());});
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
  await page.addInitScript(meter=>{
    globalThis.__household={text:null,counter:0,reads:0,writes:0};
    globalThis.__documents={calls:[],captures:0,invoiceCaptures:0,legacyCalls:0,rows:[],photo:null};
    const revision=()=> 'a'.repeat(32)+'-'+__household.counter;
    globalThis.HouseholdHost={
      read(){__household.reads++;return JSON.stringify({ok:true,value:__household.text,revision:revision()});},
      write(text,proof){if(proof!==revision())return '{"ok":false}';__household.counter++;__household.writes++;__household.text=text;return JSON.stringify({ok:true,revision:revision()});},
      remove(proof){if(proof!==revision())return '{"ok":false}';__household.counter++;__household.text=null;return JSON.stringify({ok:true,revision:revision()});}
    };
    globalThis.EnergyAndroidHost={read(){__documents.legacyCalls++;throw Error('Legacy profile forbidden');},write(){__documents.legacyCalls++;throw Error('Legacy profile forbidden');},remove(){__documents.legacyCalls++;throw Error('Legacy profile forbidden');}};
    globalThis.InvoiceSetupHost={read(){return '{"ok":true,"value":null}';},save(){throw Error('Separate old setup must not be written');},clear(){throw Error('Separate old setup must not be cleared');}};
    function testImage(){
      const canvas=document.createElement('canvas');canvas.width=80;canvas.height=64;
      const brush=canvas.getContext('2d');brush.fillStyle='#eee';brush.fillRect(0,0,80,64);brush.fillStyle='#111';brush.font='12px sans-serif';brush.fillText('TEST',10,35);
      return canvas.toDataURL('image/jpeg',0.8);
    }
    globalThis.InvoiceHost={
      requestImage(){__documents.invoiceCaptures++;throw Error('Meter capture must use its fixed purpose');},
      requestMeterImage(mode,requestId){
        if(!['camera','file'].includes(mode))throw Error('Invalid fixed capture mode');__documents.captures++;
        const dataURL=testImage();setTimeout(()=>dispatchEvent(new CustomEvent('eaa-invoice-image',{detail:{requestId,status:'ok',dataURL}})),0);
      },cancelImage(){}
    };
    globalThis.MeterDocumentsHost={
      request(command,text,requestId){
        const payload=JSON.parse(text);__documents.calls.push(command);let value;
        if(command==='decode')value={codes:[{text:meter,format:'QR_CODE'}]};
        else if(command==='save'){
          if(payload.confirmed!==true)throw Error('Missing confirmation');
          const {image,confirmed,...fields}=payload;
          const record={id:'b'.repeat(32),createdAt:Date.parse('2026-12-05T12:00:00Z'),...fields};
          __documents.photo=image;__documents.rows=[record];value=record;
        }else if(command==='list')value=__documents.rows;
        else if(command==='load'){
          if(payload.id!==__documents.rows[0]?.id)throw Error('Wrong selected record');value={...__documents.rows[0],image:__documents.photo};
        }else if(command==='pdf'){
          if(payload.confirmed!==true||payload.id!==__documents.rows[0]?.id)throw Error('Unconfirmed PDF');value={saved:true};
        }else if(command==='remove'){
          if(payload.confirmed!==true||payload.id!==__documents.rows[0]?.id)throw Error('Unconfirmed delete');__documents.rows=[];__documents.photo=null;value={removed:true};
        }else throw Error('Unsupported fixed synthetic command');
        setTimeout(()=>dispatchEvent(new CustomEvent('eaa-meter-documents',{detail:{requestId,status:'ok',value}})),0);
      },cancel(){}
    };
  },meterId);
  await page.goto(origin+'/day.html');await page.locator('#android-welcome-title').waitFor();
  async function finish(name){
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(csp,[]);
    assert.equal(await page.evaluate(()=>__documents.legacyCalls),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal overflow');
    reports.push({name,passed:true,actualAndroidHtmlAndCss:true,offlineBrowser:true,nativeReplies:'synthetic',qrDecoder:false,keystore:false,pdfBytes:false,osNetworkCapture:false});
    await context.close();
  }
  return {page,context,finish};
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  try{
    {
      const e=await environment(browser),p=e.page;
      assert.deepEqual(await p.evaluate(()=>[__household.reads,__documents.calls.length,__documents.captures]),[0,0,0]);
      await p.locator('#android-welcome-setup').click();
      assert.equal(await p.locator('.el-app').getAttribute('data-setup-stage'),'1');
      await p.locator('#local-meter-code-scan').click();
      // Regression: the first-setup CSS must not hide this host even though the guide disappears.
      await p.locator('#meter-documents-view').waitFor({state:'visible'});
      assert.equal(await p.locator('#local-meter-documents-host').isVisible(),true);
      assert.equal(await p.locator('#meter-documents-camera').isVisible(),true);
      assert.equal(await p.locator('.el-app').getAttribute('data-setup-stage'),'1');
      await p.locator('#meter-documents-camera').click();
      await p.locator('#meter-documents-code-result').filter({hasText:'Vollständiger Zählpunkt erkannt'}).waitFor();
      await p.waitForFunction(()=>{const image=document.getElementById('meter-documents-preview');return image.complete&&image.naturalWidth===80&&image.src.startsWith('blob:');});
      assert.equal(await p.locator('#meter-documents-meter').inputValue(),meterId);
      assert.equal(await p.locator('#meter-documents-save').isEnabled(),false);
      assert.equal(await p.locator('#meter-documents-use-setup').isEnabled(),false);
      assert.deepEqual(await p.evaluate(()=>__documents.calls),['decode']);
      await p.locator('#meter-documents-operator').selectOption('wienernetze');
      await p.locator('#meter-documents-confirm-setup').check();await p.locator('#meter-documents-use-setup').click();
      await p.locator('#meter-documents-status').filter({hasText:'bestätigte Zählpunkt'}).waitFor();
      assert.equal(await p.evaluate(()=>__documents.calls.includes('save')),false);
      await p.locator('#meter-documents-confirm-photo').check();
      await p.locator('#meter-documents-model').fill('Iskra AM550');
      assert.equal(await p.locator('#meter-documents-confirm-photo').isChecked(),false,'Editing metadata resets explicit photo consent');
      await p.locator('#meter-documents-confirm-photo').check();await p.locator('#meter-documents-save').click();
      await p.locator('#meter-documents-status').filter({hasText:'gespeichert und erneut geöffnet'}).waitFor();
      await p.waitForFunction(()=>{const image=document.getElementById('meter-documents-preview');return image.complete&&image.naturalWidth===80&&image.src.startsWith('blob:');});
      assert.equal(await p.locator('#meter-documents-record').isVisible(),true);
      assert.match(await p.locator('#meter-documents-record-details').innerText(),/Iskra AM550/);
      assert.deepEqual(await p.evaluate(()=>__documents.calls),['decode','save','list','load']);
      await p.locator('#meter-documents-pdf-preview').click();
      assert.match(await p.locator('#meter-documents-pdf-description').innerText(),new RegExp(meterId));
      assert.equal(await p.evaluate(()=>__documents.calls.includes('pdf')),false);
      await p.locator('#meter-documents-pdf-save').click();
      await p.locator('#meter-documents-status').filter({hasText:'PDF-Datei gespeichert'}).waitFor();
      assert.deepEqual(await p.evaluate(()=>__documents.calls),['decode','save','list','load','pdf']);
      assert.deepEqual(await p.evaluate(()=>[__documents.captures,__documents.invoiceCaptures,__household.writes]),[1,0,0]);
      if(process.env.EAA_SCREENSHOT_DIR){fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,'Zaehlerfoto-Einrichtung-Browser.png'),fullPage:true});}
      await p.locator('#meter-documents-delete').click();
      assert.equal(await p.evaluate(()=>__documents.calls.includes('remove')),false);
      await p.locator('#meter-documents-remove-no').click();assert.equal(await p.locator('#meter-documents-record').isVisible(),true);
      await p.locator('#meter-documents-delete').click();await p.locator('#meter-documents-remove-yes').click();
      await p.locator('#meter-documents-status').filter({hasText:'aus dieser App gelöscht'}).waitFor();
      await e.finish('welcome-local-setup2-visible-scan-preview-confirm-save-readback-explicit-pdf-delete');
    }
    {
      const e=await environment(browser),p=e.page;
      await p.locator('#android-welcome-example').click();await p.locator('#local-demo-skip').click();await p.locator('#local-tab-data').click();
      assert.equal(await p.locator('#local-meter-documents-entry').isVisible(),false);
      assert.equal(await p.locator('#meter-documents-view').count(),0);
      assert.deepEqual(await p.evaluate(()=>[__documents.calls.length,__documents.captures,__documents.invoiceCaptures,__household.reads]),[0,0,0,0]);
      await e.finish('demo-has-no-meter-document-entry-or-native-access');
    }
    console.log(JSON.stringify({passed:true,reports},null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
