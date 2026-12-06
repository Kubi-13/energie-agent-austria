/* Real bundled OCR; synthetic invoice, disposable browser, no outbound requests. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root=path.resolve(__dirname,'..');
const origin='https://rechnung.beispiel.test';
const meter='AT0010001010012345678901234567890';
async function main() {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:412,height:900}});
  const requests=[],external=[],errors=[];
  context.on('request',req=>{requests.push(req.url());if(new URL(req.url()).origin!==origin)external.push(req.url());});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()), name=url.pathname.slice(1);
    if(url.origin!==origin || !/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes('..') || url.search) return route.abort();
    const file=path.join(root,'dist',name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,headers:name==='modules/invoice-worker.js'?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'"}:{}});
  });
  const page=await context.newPage();page.on('pageerror',err=>errors.push(err.message));
  try {
    await page.goto(origin+'/day.html');
    await page.waitForFunction(()=>!!globalThis.EnergyInvoiceOcr);
    const result=await page.evaluate(async meter=>{
      const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
      const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,1600,1200);c.fillStyle='#111';
      c.font='bold 54px Arial';c.fillText('STROMRECHNUNG - ERFUNDENES BEISPIEL',70,110);
      c.font='38px Arial';c.fillText('Netzbetreiber: Wiener Netze',70,230);
      c.fillText('Strom - Zaehlpunktbezeichnung:',70,320);
      c.font='48px Arial';c.fillText(meter.slice(0,2)+' '+meter.slice(2,8)+' '+meter.slice(8,13)+' '+meter.slice(13),70,390);
      c.font='32px Arial';c.fillText('Nur synthetische Testdaten. Kein Kundenkonto.',70,550);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
      const file=new File([blob],'synthetisch.png',{type:'image/png'});
      globalThis.syntheticInvoice=file;
      const before=JSON.stringify({...localStorage});
      const output=await EnergyInvoiceOcr.recognize(file);
      const parsed=EnergyInvoiceParser.parse(output.text,{confidence:output.confidence});
      return {parsed,confidence:output.confidence,storageUnchanged:before===JSON.stringify({...localStorage})};
    },meter);
    assert.ok(result.parsed.meterCandidates.some(c=>c.value===meter),'Real OCR must recognize synthetic meter');
    assert.ok(result.parsed.operatorCandidates.some(c=>c.id==='wienernetze'),'Real OCR must recognize network operator');
    assert.ok(result.confidence>0.5 && result.confidence<=1,'Normalized confidence');
    assert.equal(result.storageUnchanged,true);
    await page.locator('#passkey-demo').click();
    await page.locator('#local-demo-own-entry').waitFor();
    const overviewCards = await page.locator('#local-panel-overview > :visible').evaluateAll(cards => cards.slice(0,4).map(card => card.id));
    assert.deepEqual(overviewCards,['local-daily-consumption','local-interval-card','local-source-card','local-community']);
    assert.match(await page.locator('#local-overview-last-interval').innerText(),/kWh/);
    await page.locator('#local-tab-contract').click();
    assert.equal(await page.locator('#local-panel-contract > :visible').first().getAttribute('id'),'local-contract-scan-card');
    await page.locator('#local-contract-scan').click();
    await page.locator('#passkey-temporary').click();
    await page.locator('#local-tab-contract').click();
    assert.equal(await page.locator('#local-contract-form').isVisible(),false);
    assert.equal(await page.locator('#local-panel-contract > :visible').first().getAttribute('id'),'local-contract-scan-card');
    await page.locator('#local-contract-scan').click();
    const contractImage = await page.evaluate(async () => {
      const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1600,1200);ctx.fillStyle='#111';
      ctx.font='44px Arial';
      ctx.fillText('STROMRECHNUNG - TEST',80,120);
      ctx.fillText('Stromlieferant: Musterstrom Test',80,260);
      ctx.fillText('Netzbetreiber: Wiener Netze',80,350);
      ctx.fillText('Tarif: Haushalt Muster',80,440);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('#contract-ocr-input-file').setInputFiles({name:'vertragsbeispiel.png',mimeType:'image/png',buffer:Buffer.from(contractImage,'base64')});
    await page.locator('#contract-ocr-review').waitFor({timeout:30000});
    assert.match(await page.locator('#contract-ocr-review').innerText(),/Musterstrom Test/);
    assert.match(await page.locator('#contract-ocr-review').innerText(),/Wiener Netze/);
    assert.equal(await page.locator('#local-contract-confirmed').textContent(),'');
    await page.locator('#contract-ocr-supplier').check();
    await page.locator('#contract-ocr-networkOperator').check();
    await page.locator('#contract-ocr-apply').click();
    await page.locator('#local-contract-confirmed').waitFor();
    assert.match(await page.locator('#local-contract-confirmed').innerText(),/Musterstrom Test/);
    assert.equal(await page.locator('#local-contract-form').isVisible(),false);
    await page.locator('#local-simple-view').uncheck();
    await page.getByRole('heading',{name:'Manuelle Dateneingabe'}).waitFor();
    await page.getByText('Österreichische Stromlieferanten anzeigen',{exact:true}).click();
    await page.locator('#local-contract-choices-supplier').selectOption({label:'Wien Energie'});
    assert.equal(await page.locator('#local-contract-supplier').inputValue(),'Wien Energie');
    await page.getByText('Österreichische Netzbetreiber anzeigen',{exact:true}).click();
    await page.locator('#local-contract-choices-networkOperator').selectOption({label:'Wiener Netze'});
    assert.equal(await page.locator('#local-contract-networkOperator').inputValue(),'Wiener Netze');
    await page.locator('#local-simple-view').check();
    assert.match(await page.locator('#local-contract-confirmed').innerText(),/Musterstrom Test/);
    const cancel=await page.evaluate(async()=>{
      const a=new AbortController();let workers=0,terminated=0;
      const Original=Worker;globalThis.Worker=class extends Original {
        constructor(...args){super(...args);workers++;setTimeout(()=>a.abort(),10);}
        terminate(){terminated++;return super.terminate();}
      };
      try {await EnergyInvoiceOcr.recognize(syntheticInvoice,{signal:a.signal});return {unexpected:true};}
      catch(e){return {name:e.name,workers,terminated};}
      finally {globalThis.Worker=Original;}
    });
    assert.equal(cancel.name,'AbortError');assert.equal(cancel.workers,1);assert.ok(cancel.terminated>=1);
    const failures=await page.evaluate(async()=>{
      const cases=[new File(['<svg/>'],'unsafe.svg',{type:'image/svg+xml'}),new File(['junk'],'fake.png',{type:'image/png'})];
      const results=[];
      for(const file of cases){try{await EnergyInvoiceOcr.recognize(file);results.push('accepted');}catch(e){results.push(e.code);}}
      return results;
    });
    assert.deepEqual(failures,['invoice-image-invalid','invoice-image-invalid']);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    assert.ok(requests.some(r=>r.endsWith('deu.traineddata')));
    console.log(JSON.stringify({passed:true,realOcr:true,confidence:result.confidence,operator:'wienernetze',meterMatched:true,storageUnchanged:true,overviewOrder:true,contractScanFirst:true,contractConfirmedInSimpleView:true,advancedDirectoryChoices:true,cancelDuringWorkerInitialization:true,invalidImagesRejected:true,browserOffline:true,externalRequests:external.length,osNetworkCapture:false},null,2));
  } finally {await context.close();await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
