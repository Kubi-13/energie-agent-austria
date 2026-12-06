/* Real offline WebCrypto/WASM worker: corrupt local asset bytes in disposable contexts. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://ocr-grenze.beispiel.test';
const output=path.resolve(process.env.EAA_TEST_OUTPUT||path.join(root,'output/OCR-Kern-'+fs.readFileSync(path.join(root,'VERSION'),'utf8').trim()+'/tests'));
const workerPolicy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; object-src 'none'";
const observer=`
;(() => {
  const original=EAAOcrCore;
  EAAOcrCore=function(options){
    return Promise.resolve(original(options)).then(core=>{
      const initialize=core._eaa_init;
      core._eaa_init=function(...args){self.postMessage({audit:'native-init'});return initialize(...args);};
      return core;
    });
  };
})();
`;
async function main(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const results=[];
  try{
    for(const tamper of ['wasm','model']){
      const context=await browser.newContext({offline:true,serviceWorkers:'block'}),requests=[],external=[],pageErrors=[];
      context.on('request',req=>{requests.push(req.url());if(new URL(req.url()).origin!==origin)external.push(req.url());});
      await context.route('**/*',async route=>{
        const url=new URL(route.request().url()),rel=url.pathname.slice(1);
        if(url.origin!==origin||url.search||url.hash||!rel||rel.includes('..')||!/^[-a-zA-Z0-9._/]+$/.test(rel))return route.abort();
        if(rel==='probe.html')return route.fulfill({body:'<!doctype html><meta charset="utf-8"><title>Erfundener OCR-Grenztest</title>',contentType:'text/html'});
        const allowed=['modules/invoice-worker.js','vendor/invoice-ocr/eaa-ocr-core.js','vendor/invoice-ocr/eaa-ocr-core.wasm','vendor/invoice-ocr/deu.traineddata'];
        if(!allowed.includes(rel))return route.abort();
        let body=fs.readFileSync(path.join(root,'dist',rel));
        if((tamper==='wasm'&&rel.endsWith('.wasm'))||(tamper==='model'&&rel.endsWith('/deu.traineddata'))){body=Buffer.from(body);body[Math.floor(body.length/2)]^=1;}
        if(rel.endsWith('eaa-ocr-core.js'))body=Buffer.concat([body,Buffer.from(observer)]);
        return route.fulfill({body,contentType:rel.endsWith('.js')?'application/javascript':rel.endsWith('.wasm')?'application/wasm':'application/octet-stream',headers:rel==='modules/invoice-worker.js'?{'Content-Security-Policy':workerPolicy}:{}});
      });
      const page=await context.newPage();page.on('pageerror',error=>pageErrors.push(error.message));
      try{
        await page.goto(origin+'/probe.html');
        const result=await page.evaluate(async tamper=>{
          localStorage.setItem('synthetic-canary','unchanged');
          const before=JSON.stringify({...localStorage});
          const beforeIdb=(await indexedDB.databases()).map(x=>x.name).sort();
          const beforeCaches=(await caches.keys()).sort();
          const run=await new Promise(resolve=>{
            const worker=new Worker('/modules/invoice-worker.js'),responses=[],audits=[];
            const timer=setTimeout(()=>{worker.terminate();resolve({timeout:true,responses,audits});},20000);
            function done(extra={}){clearTimeout(timer);worker.terminate();resolve({responses,audits,...extra});}
            worker.onerror=event=>{event.preventDefault();done({workerError:true});};
            worker.onmessage=({data})=>{
              if(data.audit){audits.push(data.audit);return;}
              responses.push(data);
              if(data.status==='reject')return done();
              if(data.jobId==='1'&&data.status==='resolve')worker.postMessage({workerId:'invoice',jobId:'2',action:'loadLanguage',payload:{langs:'deu',options:{langPath:location.origin+'/vendor/invoice-ocr/',cacheMethod:'none',gzip:false,lstmOnly:true}}});
            };
            worker.postMessage({workerId:'invoice',jobId:'1',action:'load',payload:{options:{lstmOnly:true,logging:false,corePath:location.origin+'/vendor/invoice-ocr/eaa-ocr-core.js'}}});
          });
          return {...run,tamper,storageUnchanged:before===JSON.stringify({...localStorage}),idbUnchanged:JSON.stringify(beforeIdb)===JSON.stringify((await indexedDB.databases()).map(x=>x.name).sort()),cachesUnchanged:JSON.stringify(beforeCaches)===JSON.stringify((await caches.keys()).sort())};
        },tamper);
        assert.equal(result.timeout,undefined,'must fail promptly, not at the watchdog');assert.equal(result.workerError,undefined,'normal fixed rejection, not an unsanitized native exception');
        assert.equal(result.responses.length,tamper==='wasm'?1:2);
        if(tamper==='model'){assert.equal(result.responses[0].status,'resolve','real WASM load must complete before corrupt model test');assert.equal(result.responses[0].jobId,'1');}
        const rejected=result.responses.at(-1);assert.equal(rejected.workerId,'invoice');assert.equal(rejected.jobId,tamper==='wasm'?'1':'2');assert.equal(rejected.status,'reject');assert.deepEqual(rejected.data,{code:'invoice-ocr-failed'});
        assert.deepEqual(result.audits,[],'no native model initialization before the hash gate');
        assert.equal(result.storageUnchanged,true);assert.equal(result.idbUnchanged,true);assert.equal(result.cachesUnchanged,true);
        assert.doesNotMatch(JSON.stringify(result),/PRIVATE|WebAssembly\.CompileError|RuntimeError|stack|Zählpunkt/);
        if(tamper==='wasm')assert.equal(requests.some(url=>url.endsWith('eaa-ocr-core.js')),false,'corrupt WASM must be rejected before importing glue');
        assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
        results.push({passed:true,tamper,realBrowserCrypto:true,realWasmLoaded:tamper==='model',nativeInitBeforeFailure:false,rejection:rejected,storageUnchanged:true,idbUnchanged:true,cachesUnchanged:true,externalRequests:0,osNetworkCapture:false,requests});
      }finally{await context.close();}
    }
  }finally{await browser.close();}
  const report={passed:true,date:'2026-12-06',cases:results.length,engine:'Headless Chrome; isolated offline contexts',deviceAccessed:false,existingProfilesAccessed:false,normalOcrQualityTest:false,scope:'Exact worker and real cryptographic hash validation; real WASM on the model-tamper path. Core glue has an appended observer for the primitive native initialization call. All input bytes are local synthetic test resources.',results};
  fs.writeFileSync(path.join(output,'worker-browser-tamper.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
