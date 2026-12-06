'use strict';
/* Adversarial tests target only a disposable loopback instance with synthetic readers.
   No browser, Wiener-Netze endpoint, real identifier or account is contacted. */
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const net=require('node:net');
const vm=require('node:vm');
const https=require('node:https');
const {EventEmitter}=require('node:events');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createTestServer}=require('../portal_test/server.cjs');
const {captureRequest,buildReadUrl,normalizeResponse}=require('../portal_test/read-model.cjs');
const {PrivateBrowser,removeProfile,getJson}=require('../portal_test/browser.cjs');
const analysis=globalThis.EnergyDayAnalysis;
const NOW=Date.parse('2026-12-03T11:00:00Z');
const SECRET_MARKER='SYNTHETIC_MUST_NOT_LEAK';
const SELECTED={account:'1234567890',meter:'AT'+'0'.repeat(25)+'TEST00'};
function day(){const result=analysis.example(NOW);delete result.demo;result.intervals.forEach(row=>{row.quality='unknown';});return result;}
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
async function setup(t,overrides={}){
  const calls={open:0,detect:0,read:0,clear:0},clock={now:NOW};
  const reader={async open(){calls.open++;},async detect(){calls.detect++;return {...SELECTED};},async read(date,expected){calls.read++;assert.equal(date,'2026-12-02');assert.deepEqual(expected,SELECTED);return {day:day(),meterSuffix:'TEST00'};},async clear(){calls.clear++;},...overrides};
  const server=await createTestServer({reader,clock:()=>clock.now});
  t.after(()=>server.close());return {...server,calls,clock};
}
const confirmBody=selectionId=>JSON.stringify({selectionId});
async function confirmedRead(app){
  const detected=await request(app,'/api/detect');
  assert.equal(detected.status,200);assert.equal(detected.data.phase,'selection-ready');
  return request(app,'/api/read',{body:confirmBody(detected.data.selection.id)});
}
function request(app,route='/api/status',{method='POST',body='{}',headers={},omit=[]}={}){
  const chosen={'Host':new URL(app.origin).host,'Origin':app.origin,'X-EAA-Session':app.token,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body)),...headers};
  for(const name of omit)delete chosen[name];
  return new Promise((resolve,reject)=>{
    const req=http.request(app.origin+route,{method,headers:chosen,agent:false},res=>{
      const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');let data;try{data=JSON.parse(text);}catch{}resolve({status:res.statusCode,headers:res.headers,text,data});});
    });req.setTimeout(3000,()=>req.destroy(new Error('local-test-timeout')));req.on('error',reject);req.end(body);
  });
}
function rawRequest(app,lines,body=''){
  return new Promise((resolve,reject)=>{
    const url=new URL(app.origin),socket=net.createConnection({host:'127.0.0.1',port:Number(url.port)}),chunks=[];
    socket.setTimeout(3000,()=>socket.destroy(new Error('local-test-timeout')));
    socket.on('connect',()=>socket.end(lines.join('\r\n')+'\r\n\r\n'+body));
    socket.on('data',part=>chunks.push(part));socket.on('error',reject);
    socket.on('end',()=>{const text=Buffer.concat(chunks).toString('utf8');resolve({status:Number(/^HTTP\/1\.1 (\d+)/.exec(text)?.[1]),text});});
  });
}

test('Private test listener is loopback-only and serves no credentials, data files or permissive CORS',async t=>{
  const app=await setup(t);assert.equal(app.server.address().address,'127.0.0.1');
  const page=await request(app,'/',{method:'GET',body:''});assert.equal(page.status,200);
  assert.ok(!page.text.includes(app.token));assert.ok(!page.text.includes(SECRET_MARKER));
  assert.match(page.headers['content-security-policy'],/frame-ancestors 'none'/);
  assert.match(page.headers['content-security-policy'],/form-action 'none'/);
  assert.equal(page.headers['cache-control'],'no-store');assert.equal(page.headers['referrer-policy'],'no-referrer');
  assert.equal(page.headers['access-control-allow-origin'],undefined);assert.equal(page.headers['set-cookie'],undefined);
  for(const route of ['/private/profile.json','/../private/profile.json','/%2e%2e/private/profile.json','/app.js?secret=1','/api/read?url=https://evil.test','/api/read#x']){
    const response=await request(app,route,{method:'GET',body:''});assert.ok([403,404,405].includes(response.status));
  }
  assert.equal(app.calls.read,0);assert.equal(app.calls.open,0);
});

test('Cross-origin forms, DNS rebinding and missing credentials cannot trigger browser actions',async t=>{
  const app=await setup(t);
  const attempts=[
    {omit:['X-EAA-Session']},{headers:{'X-EAA-Session':'wrong'}},{headers:{'X-EAA-Session':'é'.repeat(43)}},
    {omit:['Origin']},{headers:{Origin:'null'}},{headers:{Origin:'https://evil.test'}},
    {headers:{Origin:app.origin+'.evil.test'}},{headers:{Host:'evil.test'}},
    {headers:{Host:'localhost:'+new URL(app.origin).port}},
    {headers:{'Sec-Fetch-Site':'cross-site'}},{headers:{'Sec-Fetch-Site':'same-site'}}
  ];
  for(const attempt of attempts){const response=await request(app,'/api/open',attempt);assert.equal(response.status,403);}
  assert.equal(app.calls.open,0);assert.equal(app.calls.read,0);
  assert.equal((await request(app)).status,200,'server remains usable after malformed secret');
});

test('Tokens from another process instance and rejected methods have no effects',async t=>{
  const first=await setup(t),second=await setup(t);
  assert.notEqual(first.token,second.token);
  assert.equal((await request(second,'/api/open',{headers:{'X-EAA-Session':first.token}})).status,403);
  for(const route of ['/api/open','/api/detect','/api/read','/api/clear','/api/close','/api/status']){
    for(const method of ['GET','PUT','DELETE','OPTIONS'])assert.equal((await request(first,route,{method})).status,405);
  }
  assert.equal(first.calls.open+first.calls.read+first.calls.clear,0);assert.equal(second.calls.open+second.calls.read,0);
});

test('Duplicate headers and HTTP framing ambiguities are rejected without dispatch',async t=>{
  const app=await setup(t),host=new URL(app.origin).host;
  const base=['POST /api/open HTTP/1.1','Host: '+host,'Origin: '+app.origin,'X-EAA-Session: '+app.token,'Content-Type: application/json','Content-Length: 2','Connection: close'];
  const attacks=[['Host: '+host],['Origin: '+app.origin],['X-EAA-Session: '+app.token],['Content-Length: 2'],['Transfer-Encoding: chunked']];
  for(const additional of attacks){const result=await rawRequest(app,[...base,...additional],'{}');assert.ok([400,403].includes(result.status));assert.ok(!result.text.includes(app.token));}
  assert.equal(app.calls.open,0);
});

test('Oversized and unexpected JSON inputs cannot become commands or URLs',async t=>{
  const app=await setup(t);
  const bodies=['null','[]','"open"','0','true','{"url":"https://evil.test"}','{"__proto__":{"polluted":true}}','{"constructor":{"prototype":{"polluted":true}}}','{"password":"'+SECRET_MARKER+'"}','{"x":"'+'a'.repeat(200)+'"}','{','[[]]'];
  for(const body of bodies){const response=await request(app,'/api/open',{body});assert.ok([400,413].includes(response.status));assert.ok(!response.text.includes(SECRET_MARKER));}
  assert.equal((await request(app,'/api/open',{headers:{'Content-Type':'text/plain'}})).status,400);
  assert.equal({}.polluted,undefined);assert.equal(app.calls.open,0);
});

test('Reader secrets and extra fields are rejected before entering the shared history',async t=>{
  const payload={day:{...day(),authorization:SECRET_MARKER,html:'<img src=x onerror=alert(1)>'},meterSuffix:'TEST00',password:SECRET_MARKER,cookie:SECRET_MARKER};
  payload.day.intervals[0].secret=SECRET_MARKER;
  const app=await setup(t,{async read(){return payload;}});
  const response=await confirmedRead(app);assert.equal(response.status,200);assert.equal(response.data.phase,'error');
  assert.equal(response.data.day,null);assert.ok(!response.text.includes(SECRET_MARKER));assert.ok(!response.text.includes('<img'));
  assert.ok(!response.text.includes('authorization'));assert.ok(!response.text.includes('cookie'));
  const status=await request(app);assert.deepEqual(status.data.day,response.data.day);
  app.clock.now+=10000;
  const detected=await request(app,'/api/detect');
  assert.equal((await request(app,'/api/read',{body:confirmBody(detected.data.selection.id)})).status,429,'retries are rate limited');
});

test('Malformed or cross-day reader results fail without returning source bodies',async t=>{
  const mutations=[
    value=>value.meterSuffix='<svg/>',value=>value.day.date='2026-12-01',value=>value.day.demo=true,
    value=>value.day.intervals[0].kwh=NaN,value=>value.day.intervals[0].kwh=-1,
    value=>value.day.intervals[0].kwh=true,value=>value.day.intervals[0].start++,
    value=>value.day.intervals[1]={...value.day.intervals[0]},value=>value.day.receivedIntervals=0
  ];
  for(const mutate of mutations){
    const payload={day:day(),meterSuffix:'TEST00'};mutate(payload);
    const app=await setup(t,{async read(){return payload;}});const response=await confirmedRead(app);
    assert.equal(response.status,200);assert.equal(response.data.phase,'error');assert.equal(response.data.day,null);assert.ok(['read-failed','selection-changed'].includes(response.data.error));
  }
  const app=await setup(t,{async read(){throw new Error(SECRET_MARKER);}});
  const error=await confirmedRead(app);assert.equal(error.data.error,'read-failed');assert.ok(!error.text.includes(SECRET_MARKER));
});

test('Clear revokes an in-flight read so late values cannot reappear',async t=>{
  const reading=deferred(),started=deferred();
  const app=await setup(t,{async read(){started.resolve();return reading.promise;}});
  const pending=confirmedRead(app);await started.promise;
  assert.equal((await request(app,'/api/open')).status,409);
  const erased=await request(app,'/api/clear');assert.equal(erased.status,200);assert.equal(erased.data.day,null);
  reading.resolve({day:day(),meterSuffix:'TEST00'});await pending;
  const status=await request(app);assert.equal(status.data.day,null);assert.equal(status.data.meterSuffix,null);assert.equal(status.data.receivedAt,null);
});

test('A pending clear blocks opening or reading a replacement session',async t=>{
  const clearing=deferred(),started=deferred();let count=0;
  const app=await setup(t,{async clear(){if(count++===0){started.resolve();await clearing.promise;}}});
  const pending=request(app,'/api/clear');await started.promise;
  try{
    assert.equal((await request(app,'/api/open')).status,409);
    assert.equal((await request(app,'/api/read',{body:confirmBody('A'.repeat(43))})).status,409);
  }finally{clearing.resolve();await pending;}
});

test('Cleanup failures are reported without falsely confirming erasure or leaking details',async t=>{
  let count=0;const app=await setup(t,{async clear(){if(count++===0)throw new Error(SECRET_MARKER);}});
  const response=await request(app,'/api/clear');assert.equal(response.status,500);assert.equal(response.data.error,'cleanup-failed');assert.equal(response.data.phase,'error');
  assert.ok(!response.text.includes(SECRET_MARKER));
  assert.equal((await request(app,'/api/open')).status,409);
  assert.equal((await request(app,'/api/read',{body:confirmBody('A'.repeat(43))})).status,409);
});

test('Portal URL and payload injection attacks remain pure local validation failures',()=>{
  const selected={account:'1234567890',meter:'AT'+'0'.repeat(31)},date='2026-12-02';
  const original=buildReadUrl(selected,date),headers={Authorization:'Bearer SYNTHETIC_TEST_ONLY'};
  for(const url of [original.replace('https:','file:'),original.replace('service.wienernetze.at','service.wienernetze.at.evil.test'),original+'&url=https://evil.test',original+'&zaehlpunktnummer='+selected.meter,original.replace('/sm/api','/%73m/api'),original+'#fragment',original.replace('https://','https://user:pass@')])assert.equal(captureRequest(url,'GET',headers),null);
  assert.equal(captureRequest(original,'POST',headers),null);
  assert.equal(captureRequest(original,'GET',{Authorization:headers.Authorization,authorization:headers.Authorization}),null);
  const bounds=analysis.bounds(date),payload={descriptor:{geschaeftspartnernummer:selected.account,zaehlpunktnummer:selected.meter,rolle:'V002',aggregat:'NONE',granularitaet:'QH',einheit:'KWH'},values:[{wert:0,zeitpunktVon:new Date(bounds.start).toISOString(),zeitpunktBis:new Date(bounds.start+900000).toISOString(),geschaetzt:false}]};
  for(const field of ['__proto__','constructor','html','authorization']){
    const malicious=JSON.parse(JSON.stringify(payload));Object.defineProperty(malicious,field,{value:SECRET_MARKER,enumerable:true});
    assert.throws(()=>normalizeResponse(malicious,selected,date),error=>!error.message.includes(SECRET_MARKER));
  }
  assert.equal({}.polluted,undefined);
});

test('User interface renders source text through textContent and never stores the startup secret',async()=>{
  const source=await fs.readFile(path.join(__dirname,'..','portal_test','ui','app.js'),'utf8');
  assert.ok(!/\.innerHTML\s*=|insertAdjacentHTML|document\.write\s*\(/.test(source));
  assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(source));
  assert.match(source,/history\.replaceState/);
});

async function fakeUi(fetcher){
  class Element{
    constructor(){this.text='';this.children=[];this.handlers={};this.style={};this.hidden=false;this.disabled=false;this.checked=false;this.value='';}
    set textContent(value){this.text=String(value);this.children=[];}
    get textContent(){return this.text;}
    addEventListener(name,handler){this.handlers[name]=handler;}
    replaceChildren(...children){this.textContent='';this.children=children;}
    append(...children){this.children.push(...children);}
    reportValidity(){return true;}
    focus(){document.activeElement=this;}
  }
  const html=await fs.readFile(path.join(__dirname,'..','portal_test','ui','index.html'),'utf8');
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(match=>match[1]);
  const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
  let replaced=false;
  const document={getElementById:id=>elements[id],createElement:()=>new Element()};
  const source=await fs.readFile(path.join(__dirname,'..','portal_test','ui','app.js'),'utf8');
  let time=NOW;
  class FixtureDate extends Date {static now(){return time;}}
  vm.runInNewContext(source,{document,location:{hash:'#'+'A'.repeat(43),pathname:'/'},history:{replaceState(){replaced=true;}},fetch:fetcher,EnergyDayAnalysis:analysis,Intl,Math,Date:FixtureDate});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(replaced,true);
  const emit=async(id,event='click')=>{
    await elements[id].handlers[event]?.({preventDefault(){}});
    await new Promise(resolve=>setImmediate(resolve));
  };
  return {elements,click:id=>emit(id),emit,advance:ms=>{time+=ms;}};
}
const uiReply=(state,status=200)=>({ok:status>=200&&status<300,status,json:async()=>JSON.parse(JSON.stringify(state))});
const uiHistory=()=>({days:[],selectedDate:null,remembered:false,storageAvailable:true,storageStatus:'memory',
  settings:{retentionDays:30,agentEnabled:true,priceCt:null},
  contract:{supplier:'',tariff:'',networkOperator:'',contractNumber:'',validFrom:'',validUntil:''},provenance:null});
const uiEmpty={phase:'ready',simulation:false,day:null,meterSuffix:null,error:null,receivedAt:null,selection:null,history:uiHistory()};
const uiLoaded=()=>({...uiEmpty,phase:'loaded',day:day(),meterSuffix:'TEST00',receivedAt:NOW,
  history:{...uiHistory(),days:[day().date],selectedDate:day().date,provenance:{sourceId:'wienernetze.privateportal',receivedAt:NOW,experimental:true,quality:'unknown'}}});
const uiSelected=()=>({...uiEmpty,phase:'selection-ready',selection:{id:'B'.repeat(43),meter:SELECTED.meter,expiresAt:NOW+300000}});

test('UI requires a displayed selection and sends only its confirmation, never a meter or account',async()=>{
  const calls=[];
  const ui=await fakeUi(async(url,options)=>{
    calls.push({url,body:JSON.parse(options.body)});
    return uiReply(url==='/api/detect'?uiSelected():url==='/api/read'?uiLoaded():uiEmpty);
  });
  assert.equal(ui.elements.read.disabled,true);
  await ui.click('read');assert.equal(calls.length,1);
  await ui.click('detect');
  assert.equal(ui.elements['selection-meter'].textContent,SELECTED.meter);
  assert.equal(ui.elements['selection-panel'].hidden,false);assert.equal(ui.elements.read.disabled,false);
  await ui.click('read');
  assert.deepEqual(calls.at(-1),{url:'/api/read',body:{selectionId:'B'.repeat(43)}});
  assert.equal(ui.elements['selection-panel'].hidden,true);assert.equal(ui.elements['selection-meter'].textContent,'');
  assert.equal(ui.elements.read.disabled,true);assert.equal(ui.elements.result.hidden,false);
});

test('UI refuses an expired confirmation at the exact boundary without dispatching a read',async()=>{
  let reads=0;
  const ui=await fakeUi(async url=>{
    if(url==='/api/read')reads++;
    return uiReply(url==='/api/detect'?uiSelected():uiEmpty);
  });
  await ui.click('detect');ui.advance(300000);await ui.click('read');
  assert.equal(reads,0);assert.equal(ui.elements.read.disabled,true);
  assert.equal(ui.elements['selection-meter'].textContent,'');assert.match(ui.elements.status.textContent,/abgelaufen/);
});

test('UI discards a late discovery after clear and recovers from a stale busy snapshot',async()=>{
  const late=deferred(),started=deferred();let opens=0;
  const ui=await fakeUi(async url=>{
    if(url==='/api/detect'){started.resolve();return late.promise;}
    if(url==='/api/open'){opens++;return uiReply({...uiEmpty,phase:'login'});}
    return uiReply({...uiEmpty,busy:true});
  });
  assert.equal(ui.elements.open.disabled,false);
  const discovering=ui.click('detect');await started.promise;
  await ui.click('clear');await ui.click('confirm-clear');assert.equal(ui.elements.open.disabled,false);
  late.resolve(uiReply(uiSelected()));await discovering;
  assert.equal(ui.elements['selection-panel'].hidden,true);assert.equal(ui.elements.read.disabled,true);
  await ui.click('open');assert.equal(opens,1);
});

test('UI clear removes rendered measurements immediately and late read responses cannot restore them',async()=>{
  const late=deferred(),started=deferred();let reads=0,clearCalls=0;
  const ui=await fakeUi(async url=>{
    if(url==='/api/status')return uiReply(uiLoaded());
    if(url==='/api/detect')return uiReply({...uiLoaded(),...uiSelected(),day:day(),history:uiLoaded().history});
    if(url==='/api/read'){reads++;started.resolve();return late.promise;}
    if(url==='/api/clear'){clearCalls++;return uiReply(uiEmpty);}
    throw new Error('unexpected-local-fixture-request');
  });
  assert.equal(ui.elements.rows.children.length,96);assert.equal(ui.elements.result.hidden,false);
  await ui.click('detect');
  const reading=ui.click('read');await started.promise;
  await ui.click('clear');assert.equal(clearCalls,0);await ui.click('confirm-clear');assert.equal(clearCalls,1);
  assert.equal(ui.elements.result.hidden,true);assert.equal(ui.elements.total.textContent,'');assert.equal(ui.elements.rows.children.length,0);
  late.resolve(uiReply(uiLoaded()));await reading;
  assert.equal(ui.elements.result.hidden,true);assert.equal(ui.elements.rows.children.length,0);assert.equal(ui.elements.meter.textContent,'');assert.equal(reads,1);
});

test('UI cleanup error leaves no hidden measurement DOM and does not announce successful erasure',async()=>{
  const ui=await fakeUi(async url=>url==='/api/status'?uiReply(uiLoaded()):uiReply({...uiEmpty,phase:'error',error:'cleanup-failed'},500));
  await ui.click('clear');await ui.click('confirm-clear');
  assert.equal(ui.elements.result.hidden,true);assert.equal(ui.elements.rows.children.length,0);assert.equal(ui.elements.total.textContent,'');
  assert.match(ui.elements.status.textContent,/nicht vollständig/);
});

test('UI close revokes the startup token and makes all further actions inert',async()=>{
  let requests=0;
  const saved=uiLoaded();saved.history.remembered=true;saved.history.storageStatus='saved';
  const ui=await fakeUi(async()=>{requests++;return uiReply(saved);});
  await ui.click('close');const before=requests;
  for(const name of ['open','detect','read','clear','close']){assert.equal(ui.elements[name].disabled,true);await ui.click(name);}
  assert.equal(requests,before);
  assert.equal(saved.history.remembered,true);
  assert.equal(ui.elements['history-panel'].hidden,true);
  assert.equal(ui.elements['contract-panel'].hidden,true);
  assert.match(ui.elements.status.textContent,/Gemerkte lokale Daten bleiben/);
  assert.doesNotMatch(ui.elements.status.textContent,/Werte werden entfernt|Daten wurden entfernt/);
});

test('UI cancelled deletion makes no request and preserves history, saved status and local drafts',async()=>{
  let requests=0;
  const state=uiLoaded();state.history.remembered=true;state.history.storageStatus='saved';state.history.contract.supplier='Synthetic local company';
  const ui=await fakeUi(async()=>{requests++;return uiReply(state);});
  const total=ui.elements.total.textContent,rows=ui.elements.rows.children.length,before=requests;
  ui.elements['contract-supplier'].value='Not yet submitted';await ui.emit('contract-supplier','input');
  ui.elements.price.value='27';await ui.emit('price','input');
  await ui.click('clear');
  assert.equal(requests,before);assert.equal(ui.elements['clear-panel'].hidden,false);
  assert.equal(ui.elements.result.hidden,false);assert.equal(ui.elements.total.textContent,total);
  await ui.click('cancel-clear');
  assert.equal(requests,before);assert.equal(ui.elements['clear-panel'].hidden,true);
  assert.equal(ui.elements.result.hidden,false);assert.equal(ui.elements.rows.children.length,rows);
  assert.equal(ui.elements['contract-supplier'].value,'Not yet submitted');assert.equal(ui.elements.price.value,'27');
  assert.equal(ui.elements.remember.checked,true);assert.match(ui.elements['storage-status'].textContent,/Auf diesem Rechner gespeichert/);
});

test('UI local history, contract, agent and price send bounded explicit actions without automatic persistence',async()=>{
  const calls=[],state=uiLoaded();
  const ui=await fakeUi(async(url,options)=>{
    const body=JSON.parse(options.body);calls.push({url,body});
    if(url==='/api/settings')Object.assign(state.history.settings,body);
    if(url==='/api/contract')state.history.contract=body;
    if(url==='/api/remember'){state.history.remembered=body.remember;state.history.storageStatus=body.remember?'saved':'memory';}
    return uiReply(state);
  });
  assert.deepEqual(calls.map(call=>call.url),['/api/status']);assert.equal(ui.elements.remember.checked,false);
  assert.match(ui.elements.provenance.textContent,/Messqualität ist nicht bestätigt/);
  ui.elements['history-day'].value=state.day.date;await ui.emit('history-day','change');
  assert.deepEqual(calls.at(-1),{url:'/api/history-day',body:{date:state.day.date}});
  ui.elements['agent-enabled'].checked=false;await ui.emit('agent-enabled','change');
  assert.deepEqual(calls.at(-1),{url:'/api/settings',body:{agentEnabled:false,priceCt:null}});
  assert.equal(ui.elements.insights.children.length,0);assert.match(ui.elements['agent-output-status'].textContent,/ausgeschaltet/);
  ui.elements.price.value='30';await ui.emit('price','input');await ui.emit('price-form','submit');
  assert.deepEqual(calls.at(-1),{url:'/api/settings',body:{agentEnabled:false,priceCt:30}});
  // A submitted price does not make the portal experiment's unknown-quality
  // values suitable for a cost estimate.
  assert.equal(ui.elements.cost.hidden,true);
  ui.elements['contract-supplier'].value='  Synthetic <b>literal</b> company  ';await ui.emit('contract-supplier','input');await ui.emit('contract-form','submit');
  assert.deepEqual(calls.at(-1),{url:'/api/contract',body:{supplier:'Synthetic <b>literal</b> company',tariff:'',networkOperator:'',contractNumber:'',validFrom:'',validUntil:''}});
  assert.equal(ui.elements['contract-supplier'].value,'Synthetic <b>literal</b> company');
  assert.ok(calls.every(call=>!['/api/open','/api/detect','/api/read','/api/remember'].includes(call.url)));
  ui.elements.remember.checked=true;await ui.emit('remember','change');
  assert.deepEqual(calls.at(-1),{url:'/api/remember',body:{remember:true}});
  assert.equal(ui.elements.remember.checked,true);assert.match(ui.elements['storage-status'].textContent,/Auf diesem Rechner gespeichert/);
});

test('UI simulation hides and erases real history fields and refuses forged local mutation events',async()=>{
  const state=uiLoaded();state.simulation=true;state.history.contract.supplier=SECRET_MARKER;
  let requests=0;
  const ui=await fakeUi(async()=>{requests++;return uiReply(state);});
  for(const id of ['history-panel','contract-panel','agent-panel','storage-panel'])assert.equal(ui.elements[id].hidden,true);
  assert.equal(ui.elements['contract-supplier'].value,'');assert.equal(ui.elements['history-day'].children.length,0);
  assert.equal(ui.elements.result.hidden,false);assert.match(ui.elements.provenance.textContent,/Erfundene Beispielwerte/);
  const before=requests;
  for(const [id,event] of [['remember','change'],['agent-enabled','change'],['history-day','change'],['price-form','submit'],['contract-form','submit']])await ui.emit(id,event);
  assert.equal(requests,before);assert.equal(ui.elements.remember.disabled,true);
  await ui.click('clear');assert.match(ui.elements['clear-description'].textContent,/Persönlichen|persönlichen/);
  assert.match(ui.elements['clear-description'].textContent,/nicht angefasst/);await ui.click('cancel-clear');assert.equal(requests,before);
  assert.ok(Object.values(ui.elements).every(element=>!element.textContent.includes(SECRET_MARKER)&&!element.value.includes(SECRET_MARKER)));
});

test('UI storage-unavailable capability prevents persistence and error snapshots replace stale saved state',async()=>{
  const memory=uiLoaded();memory.history.storageAvailable=false;let memoryRequests=0;
  const local=await fakeUi(async()=>{memoryRequests++;return uiReply(memory);});
  assert.equal(local.elements.remember.disabled,true);assert.match(local.elements['storage-status'].textContent,/nur für diese Sitzung/);
  const before=memoryRequests;local.elements.remember.checked=true;await local.emit('remember','change');assert.equal(memoryRequests,before);
  for(const status of [409,500]){
    const saved=uiLoaded();saved.history.remembered=true;saved.history.storageStatus='saved';saved.history.contract.supplier='Old stored company';
    const failed=status===500?{...uiEmpty,phase:'error',history:null,error:'history-failed'}:
      {...saved,phase:'error',error:'storage-unavailable',history:{...saved.history,storageStatus:'unavailable',contract:{...saved.history.contract,supplier:'Current authoritative company'}}};
    const ui=await fakeUi(async url=>url==='/api/status'?uiReply(saved):uiReply({...failed,message:SECRET_MARKER},status));
    ui.elements['contract-supplier'].value='Old unsaved draft';await ui.emit('contract-supplier','input');
    ui.elements['agent-enabled'].checked=false;await ui.emit('agent-enabled','change');
    assert.doesNotMatch(ui.elements.status.textContent,/gespeichert|wurden entfernt|Synthetic credential/);
    assert.doesNotMatch(ui.elements['storage-status'].textContent,/Auf diesem Rechner gespeichert/);
    if(status===500){
      for(const id of ['result','history-panel','contract-panel','agent-panel','storage-panel'])assert.equal(ui.elements[id].hidden,true);
      assert.equal(ui.elements['contract-supplier'].value,'');assert.equal(ui.elements.rows.children.length,0);assert.equal(ui.elements.total.textContent,'');
    }else{
      assert.equal(ui.elements['contract-supplier'].value,'Current authoritative company');
      assert.match(ui.elements['storage-status'].textContent,/nicht bestätigt/);
    }
    assert.ok(Object.values(ui.elements).every(element=>!element.textContent.includes(SECRET_MARKER)));
  }
});

test('UI clear also revokes a late contract mutation so personal fields cannot reappear',async()=>{
  const late=deferred(),started=deferred(),saved=uiLoaded();saved.history.contract.supplier='Previous company';
  const ui=await fakeUi(async url=>{
    if(url==='/api/status')return uiReply(saved);
    if(url==='/api/contract'){started.resolve();return late.promise;}
    if(url==='/api/clear')return uiReply(uiEmpty);
    throw new Error('unexpected-local-fixture-request');
  });
  ui.elements['contract-supplier'].value='New private company';await ui.emit('contract-supplier','input');
  const saving=ui.emit('contract-form','submit');await started.promise;
  await ui.click('clear');await ui.click('confirm-clear');
  assert.equal(ui.elements['contract-supplier'].value,'');assert.equal(ui.elements.result.hidden,true);
  late.resolve(uiReply({...saved,history:{...saved.history,contract:{...saved.history.contract,supplier:'New private company'}}}));
  await saving;await new Promise(resolve=>setImmediate(resolve));
  assert.equal(ui.elements['contract-supplier'].value,'');assert.equal(ui.elements.result.hidden,true);assert.equal(ui.elements['history-day'].children.length,0);
});

test('Browser HTTP reader rejects external destinations before opening a connection',()=>{
  const invalid=['http://service.wienernetze.at/sm/api/user/messwerte/bewegungsdaten',
    'https://service.wienernetze.at.evil.test/sm/api/user/messwerte/bewegungsdaten',
    'https://user:password@service.wienernetze.at/sm/api/user/messwerte/bewegungsdaten',
    'https://service.wienernetze.at/sm/api/user/messwerte/bewegungsdaten#fragment',
    'https://service.wienernetze.at:444/sm/api/user/messwerte/bewegungsdaten',
    'https://service.wienernetze.at/sm/api/user/delete','file:///C:/Windows/win.ini'];
  for(const url of invalid)assert.throws(()=>getJson(url,'Bearer SYNTHETIC_TEST_ONLY',new AbortController().signal),/portal-unavailable/);
});

test('Synthetic upstream redirects, errors, compressed data and oversized responses fail closed without retries',async()=>{
  const selection={account:'1234567890',meter:'AT'+'0'.repeat(31)},url=buildReadUrl(selection,'2026-12-02');
  const attacks=[
    {status:302,headers:{location:'https://evil.example.test/'}},
    {status:401},{status:403},{status:429},
    {headers:{'content-type':'text/html'}},{headers:{'content-encoding':'gzip'}},
    {headers:{'content-length':'1048577'}},{headers:{'content-length':'nonsense'}},
    {body:Buffer.alloc(1048577,65)},{body:Buffer.from(SECRET_MARKER)},
    {socketError:true},{aborted:true}
  ];
  for(const attack of attacks){
    const original=https.get;let calls=0;
    https.get=(target,options,callback)=>{
      calls++;assert.equal(target.href,url);assert.equal(options.rejectUnauthorized,true);
      assert.equal(options.headers.Cookie,undefined);assert.equal(options.headers['Accept-Encoding'],'identity');
      const request=new EventEmitter();request.destroy=()=>{};
      queueMicrotask(()=>{
        if(attack.socketError){request.emit('error',new Error(SECRET_MARKER));return;}
        const response=new EventEmitter();response.statusCode=attack.status||200;
        response.headers={'content-type':'application/json',...attack.headers};response.destroy=()=>{};
        callback(response);
        if(attack.aborted){response.emit('aborted');return;}
        response.emit('data',attack.body||Buffer.from('{}'));response.emit('end');
      });return request;
    };
    try{await assert.rejects(getJson(url,'Bearer SYNTHETIC_TEST_ONLY',new AbortController().signal),error=>error.message==='portal-unavailable');assert.equal(calls,1);}
    finally{https.get=original;}
  }
});

test('A renewed login or foreign document navigation aborts the scoped observation',async()=>{
  for(const url of ['https://log.wien/auth/realms/logwien/protocol/openid-connect/auth','https://foreign.example.test/']){
    const browser=new PrivateBrowser();let disabled=0;
    browser.portal={targetId:'synthetic-target'};
    browser.pipe={listeners:new Set(),async send(method){
      if(method==='Target.getTargetInfo')return {targetInfo:{url:'https://smartmeter-web.wienernetze.at/'}};
      if(method==='Target.attachToTarget')return {sessionId:'synthetic-session'};
      if(method==='Page.reload')queueMicrotask(()=>{for(const listener of this.listeners)listener({sessionId:'synthetic-session',method:'Page.frameNavigated',params:{frame:{url}}});});
      if(method==='Fetch.disable')disabled++;
      return {};
    }};
    const pending=browser.read('2026-12-02',SELECTED).then(()=>false,()=>true);
    try{
      const timely=await Promise.race([pending,new Promise(resolve=>setTimeout(()=>resolve(false),150))]);
      assert.equal(timely,true,'observation must stop at a login/foreign navigation, not wait for credentials');
      assert.ok(disabled>0);
    }finally{browser.cancelCapture?.();await pending;}
  }
});

test('Profile cleanup refuses outside paths and linked roots, and does not traverse a nested junction',async t=>{
  const root=path.resolve(__dirname,'..','private','portal-test');
  await fs.mkdir(root,{recursive:true});assert.equal((await fs.lstat(root)).isSymbolicLink(),false);
  const canonical=await fs.realpath(root);
  const profile=await fs.mkdtemp(path.join(canonical,'run-security-'));
  const canary=await fs.mkdtemp(path.join(canonical,'security-canary-'));
  const alias=path.join(canonical,'run-security-link-'+path.basename(profile));
  const sentinel=path.join(canary,'keep.txt');await fs.writeFile(sentinel,'SYNTHETIC_KEEP');
  // Cleanup only newly created, verified children; never the browser root or existing runs.
  t.after(async()=>{for(const entry of [alias,profile,canary]){
    assert.equal(path.dirname(entry),canonical);await fs.rm(entry,{recursive:true,force:true});
  }});
  await assert.rejects(removeProfile(canary),/portal-unavailable/);
  assert.equal(await fs.readFile(sentinel,'utf8'),'SYNTHETIC_KEEP');
  try{
    await fs.symlink(canary,alias,process.platform==='win32'?'junction':'dir');
    await fs.symlink(canary,path.join(profile,'linked-data'),process.platform==='win32'?'junction':'dir');
  }catch(error){if(['EPERM','EACCES','ENOTSUP'].includes(error.code)){t.skip('This OS does not permit the isolated link fixture.');return;}throw error;}
  await assert.rejects(removeProfile(alias),/portal-unavailable/);
  await removeProfile(profile);
  assert.equal(await fs.readFile(sentinel,'utf8'),'SYNTHETIC_KEEP');
  await assert.rejects(fs.access(profile));
});
