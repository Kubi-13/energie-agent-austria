/* Bounded local attack/load simulation. All invoice bytes are generated here. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://ocr-load.beispiel.test';
const version=fs.readFileSync(path.join(root,'VERSION'),'utf8').trim();
const out=path.resolve(process.env.EAA_TEST_OUTPUT || path.join(root,'output/Angriff-Last-'+version));
async function main(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  const context=await browser.newContext({offline:true,serviceWorkers:'block'});
  const external=[],errors=[];let failModel=false;
  context.on('request',req=>{if(new URL(req.url()).origin!==origin)external.push(req.url());});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin||url.search||!/^[a-zA-Z0-9._/-]+$/.test(name)||name.includes('..'))return route.abort();
    if(failModel&&name.endsWith('deu.traineddata'))return route.fulfill({status:503,body:'Unavailable'});
    const file=path.join(root,'dist',name);
    if(!fs.existsSync(file))return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,headers:name.endsWith('invoice-worker.js')?{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'"}:{}});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(origin+'/day.html');await page.waitForFunction(()=>!!globalThis.EnergyInvoiceOcr);
    await page.evaluate(async()=>{
      const Original=Worker;globalThis.auditWorkers={created:0,active:0,peak:0,terminated:0};
      globalThis.Worker=class extends Original {
        constructor(...args){super(...args);this.auditAlive=true;auditWorkers.created++;auditWorkers.active++;auditWorkers.peak=Math.max(auditWorkers.peak,auditWorkers.active);}
        terminate(){if(this.auditAlive){this.auditAlive=false;auditWorkers.active--;auditWorkers.terminated++;}return super.terminate();}
      };
      const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1200;
      const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,1600,1200);c.fillStyle='#111';
      c.font='44px Arial';c.fillText('STROMRECHNUNG - ERFUNDENER TEST',70,110);c.fillText('Netzbetreiber: Wiener Netze',70,230);
      c.fillText('Strom Zaehlpunkt:',70,320);c.fillText('AT 001000 10100 12345678901234567890',70,390);
      globalThis.auditFile=new File([await new Promise(r=>canvas.toBlob(r,'image/png'))],'synthetisch.png',{type:'image/png'});
    });
    const attacks=await page.evaluate(async()=>{
      const before=JSON.stringify({...localStorage});
      const oversizedHeader=new Uint8Array(24);oversizedHeader.set([137,80,78,71,13,10,26,10],0);oversizedHeader.set([73,72,68,82],12);
      const dims=new DataView(oversizedHeader.buffer);dims.setUint32(16,40001);dims.setUint32(20,40001);
      const cases=[
        ['url-instead-of-image','https://outside.invalid/private'],
        ['script-disguised-as-jpeg',new File(['<svg onload="fetch(\'https://outside.invalid\')"/>'],'bild.jpg',{type:'image/jpeg'})],
        ['huge-png-header',new File([oversizedHeader],'bild.png',{type:'image/png'})],
        ['over-byte-limit',new File([new Uint8Array(20*1024*1024+1)],'bild.png',{type:'image/png'})],
        ['truncated-jpeg',new File([new Uint8Array([255,216,255,192,0,2])],'bild.jpg',{type:'image/jpeg'})],
        ['empty-webp',new File([],'bild.webp',{type:'image/webp'})]
      ];
      const results=[];
      for(const [name,file] of cases){try{await EnergyInvoiceOcr.recognize(file);results.push({name,rejected:false});}catch(e){results.push({name,rejected:true,code:e.code});}}
      return {results,workersCreated:auditWorkers.created,storageUnchanged:before===JSON.stringify({...localStorage})};
    });
    assert.ok(attacks.results.every(x=>x.rejected&&/^invoice-/.test(x.code)));assert.equal(attacks.workersCreated,0);assert.equal(attacks.storageUnchanged,true);
    const parallel=await page.evaluate(async()=>{
      const tasks=Array.from({length:16},()=>EnergyInvoiceOcr.recognize(auditFile).then(()=>({ok:true}),e=>({ok:false,code:e.code})));
      const results=await Promise.all(tasks);return {accepted:results.filter(x=>x.ok).length,busy:results.filter(x=>x.code==='invoice-busy').length,workers:{...auditWorkers}};
    });
    assert.equal(parallel.accepted,1);assert.equal(parallel.busy,15);assert.equal(parallel.workers.active,0);assert.equal(parallel.workers.peak,1);
    const serial=await page.evaluate(async()=>{
      const times=[];let matched=0;const before=JSON.stringify({...localStorage});
      for(let i=0;i<12;i++){
        const start=performance.now(),value=await EnergyInvoiceOcr.recognize(auditFile);times.push(Math.round(performance.now()-start));
        const parsed=EnergyInvoiceParser.parse(value.text,{confidence:value.confidence});
        if(parsed.meterCandidates.some(x=>x.value==='AT0010001010012345678901234567890')&&parsed.operatorCandidates.some(x=>x.id==='wienernetze'))matched++;
      }
      const sorted=[...times].sort((a,b)=>a-b);
      return {runs:times.length,matched,timesMs:times,p50Ms:sorted[Math.floor(sorted.length/2)],maxMs:Math.max(...times),workers:{...auditWorkers},storageUnchanged:before===JSON.stringify({...localStorage})};
    });
    assert.equal(serial.matched,12);assert.equal(serial.workers.active,0);assert.equal(serial.workers.peak,1);assert.equal(serial.storageUnchanged,true);
    const cancelled=await page.evaluate(async()=>{
      let aborts=0;
      for(let i=0;i<8;i++){
        const c=new AbortController(),t=setInterval(()=>{if(auditWorkers.active)c.abort();},5);
        try{await EnergyInvoiceOcr.recognize(auditFile,{signal:c.signal});}catch(e){if(e.name==='AbortError')aborts++;else throw e;}finally{clearInterval(t);}
      }
      return {aborts,workers:{...auditWorkers}};
    });
    assert.equal(cancelled.aborts,8);assert.equal(cancelled.workers.active,0);
    failModel=true;
    const failedModel=await page.evaluate(async()=>{
      try{await EnergyInvoiceOcr.recognize(auditFile);return {unexpectedSuccess:true};}
      catch(e){return {code:e.code,workers:{...auditWorkers}};}
    });
    assert.equal(failedModel.code,'invoice-ocr-failed');assert.equal(failedModel.workers.active,0);
    failModel=false;
    const recovered=await page.evaluate(async()=>{await EnergyInvoiceOcr.recognize(auditFile);return {workers:{...auditWorkers}};});
    assert.equal(recovered.workers.active,0);assert.equal(recovered.workers.peak,1);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    const report={version,passed:true,engine:'Chromium',browserOffline:true,scope:'Generated invoice bytes; local resource route; no real user data or external services',attacks,parallel,serial,cancelled,failedModel,recovered,externalRequests:external.length,uncaughtPageErrors:errors.length,limits:['Desktop measurements are not mobile performance promises','Owned Worker handles counted; no heap leak proof','No OS network capture','No native camera or iPadOS device exercised']};
    fs.writeFileSync(path.join(out,'OCR-Lastsimulation.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({passed:true,attacks:6,parallelRequests:16,serialOcrRuns:12,aborts:8,maxActiveWorkers:recovered.workers.peak,p50Ms:serial.p50Ms,maxMs:serial.maxMs,externalRequests:0}));
  }finally{await context.close();await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
