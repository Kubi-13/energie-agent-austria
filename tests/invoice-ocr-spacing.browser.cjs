/* Real bundled OCR, exactly the fictional phone-demo invoice and additional
   synthetic images. Disposable browser; no live account, server or cloud. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'https://ocr-abstaende.beispiel.test';
const actual = 'AT0010001010012345678901234567890';
const fixture = path.join(__dirname, 'fixtures/invoice-spacing.png');
const fixtureSha256 = '3cbebb9f2c0f79f5a36e28ef95fec2b3240576f614066a542c82b976a4e35aac';
const html = '<!doctype html><meta charset="utf-8"><title>Erfundene OCR-Testrechnung</title>' +
  ['operator-directory','meter-catalog','invoice-parser','invoice-ocr','invoice-view'].map(name => '<script src="/modules/' + name + '.js"></script>').join('') + '<main id="review"></main>';

async function main() {
  assert.equal(createHash('sha256').update(fs.readFileSync(fixture)).digest('hex'), fixtureSha256,
    'The original synthetic .47 phone fixture must stay byte-for-byte unchanged');
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking']});
  const context = await browser.newContext({offline:true,serviceWorkers:'block'});
  const requests = [], external = [], errors = [];
  context.on('request', request => {requests.push(request.url());if(new URL(request.url()).origin !== origin) external.push(request.url());});
  await context.route('**/*', route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1);
    if(url.origin !== origin || !/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes('..') || url.search) return route.abort();
    if(name === 'ocr-fixture.html') return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    const file = name === 'fixture.png' ? fixture : path.join(root, 'dist', name);
    if(!fs.existsSync(file)) return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,headers:name === 'modules/invoice-worker.js' ? {'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'"} : {}});
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin + '/ocr-fixture.html');
    const exact = await page.evaluate(async () => {
      const blob = await (await fetch('/fixture.png')).blob();
      globalThis.syntheticInvoice = new File([blob], 'erfundene-rechnung.png', {type:'image/png'});
      const before = JSON.stringify({...localStorage});
      const started = performance.now();
      const result = await EnergyInvoiceOcr.recognize(syntheticInvoice);
      globalThis.syntheticText = result;
      const parsed = EnergyInvoiceParser.parse(result.text, {confidence:result.confidence});
      return {...result,parsed,durationMs:Math.round(performance.now()-started),storageUnchanged:before === JSON.stringify({...localStorage})};
    });
    assert.deepEqual(exact.parsed.meterCandidates.map(row => row.value), [actual]);
    assert.deepEqual(exact.parsed.operatorCandidates.map(row => row.id), ['wienernetze']);
    assert.equal(exact.parsed.meterCandidates[0].uncertain, true);
    assert.equal(exact.storageUnchanged, true);
    assert.ok(exact.parsed.warnings.some(text => text.includes('vereinheitlicht')));
    // The full unmodified OCR output below is safe: only our invented fixture.
    // No browser storage, user file names, real invoice or native profile is read.
    console.log(JSON.stringify({fixture:'invoice-spacing.png',fixtureSha256,realBundledOcr:true,syntheticOnly:true,...exact},null,2));

    const variants = await page.evaluate(async () => {
      const output = [];
      const cases = [
        {name:'anderer-zaehlpunkt',heading:'STROMRECHNUNG',meter:'AT9999990000012345678901234567890',split:23},
        {name:'andere-gruppierung',heading:'STROMRECHNUNG',meter:'AT9999980000098765432109876543210',split:18},
        {name:'foto-16zu9-viermillionen-grenze',heading:'STROMRECHNUNG',meter:'AT9999960000012345678901234567890',split:18,width:4000,height:2250},
        {name:'gas-nicht-uebernehmen',heading:'GASRECHNUNG',meter:'AT9999970000012345678901234567890',split:26},
        {name:'iban-nicht-uebernehmen',heading:'STROMRECHNUNG',label:'IBAN:',meter:'AT611904300234573201',split:8}
      ];
      for(const fixture of cases) {
        const canvas = document.createElement('canvas');canvas.width=fixture.width||1600;canvas.height=fixture.height||850;
        const ctx = canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#111';
        ctx.font='bold 44px Arial';ctx.fillText('BEISPIEL - KEINE ECHTE RECHNUNG',60,90);
        ctx.font='42px Arial';ctx.fillText(fixture.heading,60,180);ctx.fillText('Netzbetreiber: Wiener Netze',60,280);
        ctx.fillText(fixture.label || 'Zaehlpunkt:',60,380);
        ctx.font='48px Arial';ctx.fillText(fixture.meter.slice(0,fixture.split) + ' ' + fixture.meter.slice(fixture.split),60,475);
        ctx.font='30px Arial';ctx.fillText('Nur erfundene Angaben. Keine Zugangsdaten.',60,620);
        const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
        const recognized = await EnergyInvoiceOcr.recognize(new File([blob],fixture.name+'.png',{type:'image/png'}));
        const parsed = EnergyInvoiceParser.parse(recognized.text,{confidence:recognized.confidence});
        output.push({name:fixture.name,expected:fixture.name.includes('nicht-') ? [] : [fixture.meter],recognized:parsed.meterCandidates.map(row=>row.value),confidence:recognized.confidence});
        canvas.width=canvas.height=1;
      }
      return output;
    });
    for(const result of variants) assert.deepEqual(result.recognized,result.expected,result.name);

    const review = await page.evaluate(async () => {
      const saved = [];
      const view = EnergyInvoiceView.mount(document.querySelector('#review'), {
        service:{saveInvoiceSetup:async value => {saved.push(value);return {invoiceSetup:{meterId:value.meterId,operatorId:value.operatorId}};}},
        recognize:async () => syntheticText
      });
      globalThis.fixtureReview={view,saved};
      const fileInput = document.querySelector('#invoice-file-input');
      const transfer = new DataTransfer();transfer.items.add(syntheticInvoice);fileInput.files=transfer.files;
      fileInput.dispatchEvent(new Event('change'));
      for(let index=0;index<30;index++) await Promise.resolve();
      return {meter:document.querySelector('#invoice-meter').value,confirmed:document.querySelector('#invoice-confirm').checked,
        saveDisabled:document.querySelector('#invoice-save').disabled,saved:saved.length};
    });
    assert.deepEqual(review,{meter:actual,confirmed:false,saveDisabled:true,saved:0});
    await page.locator('#invoice-confirm').check();
    await page.locator('#invoice-save').click();
    await page.locator('#invoice-saved').waitFor({state:'visible'});
    assert.equal(await page.evaluate(() => fixtureReview.saved.length),1);
    assert.deepEqual(await page.evaluate(() => fixtureReview.saved[0]),{meterId:actual,operatorId:'wienernetze',confirmed:true});
    await page.evaluate(() => fixtureReview.view.destroy());

    const cancel = await page.evaluate(async () => {
      const controller = new AbortController();let workers=0,terminated=0;
      const Original = Worker;
      globalThis.Worker = class extends Original {
        constructor(...args){super(...args);workers++;setTimeout(()=>controller.abort(),10);}
        terminate(){terminated++;return super.terminate();}
      };
      try {await EnergyInvoiceOcr.recognize(syntheticInvoice,{signal:controller.signal});return {unexpected:true};}
      catch(error){return {name:error.name,workers,terminated};}
      finally {globalThis.Worker=Original;}
    });
    assert.equal(cancel.name,'AbortError');assert.equal(cancel.workers,1);assert.ok(cancel.terminated>=1);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    assert.ok(requests.some(url => url.endsWith('deu.traineddata')));
    console.log(JSON.stringify({passed:true,variants,reviewBeforeConfirmation:review,explicitConfirmationRequired:true,
      cancellation:cancel,browserOffline:true,externalAppRequests:external.length,osNetworkCapture:false},null,2));
  } finally {await context.close();await browser.close();}
}
main().catch(error => {console.error(error);process.exitCode=1;});
