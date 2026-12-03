'use strict';
/* Independent confirmation-boundary tests. Every reader and clock is synthetic;
   HTTP is restricted to the disposable server on 127.0.0.1. No browser is started. */
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {createTestServer}=require('../portal_test/server.cjs');
const analysis=globalThis.EnergyDayAnalysis;
const NOW=Date.parse('2026-12-03T11:00:00Z');
const IDS=Object.freeze({account:'98765432101234567890',meter:'AT'+'0'.repeat(25)+'TEST01'});
const SECRET='SYNTHETIC_SELECTION_SECRET';
const unknownId='Z'.repeat(43);
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function dayFor(date){const day=analysis.example(Date.parse(date+'T12:00:00Z')+86400000);delete day.demo;day.intervals.forEach(row=>{row.quality='unknown';});return day;}
async function setup(t,handlers={},initialTime=NOW){
  const clock={now:initialTime},calls={open:0,detect:0,read:0,clear:0},reads=[];
  const reader={
    async open(){calls.open++;return handlers.open?.();},
    async detect(){calls.detect++;return handlers.detect?handlers.detect():{...IDS};},
    async read(date,expected){calls.read++;reads.push({date,expected:{...expected}});return handlers.read?handlers.read(date,expected):{day:dayFor(date),meterSuffix:expected.meter.slice(-6)};},
    async clear(){calls.clear++;return handlers.clear?.();}
  };
  const app=await createTestServer({reader,clock:()=>clock.now});
  assert.equal(app.server.address().address,'127.0.0.1');
  t.after(()=>app.close());
  return {...app,clock,calls,reads};
}
function request(app,route='/api/status',{method='POST',body='{}',headers={},omit=[]}={}){
  const url=new URL(app.origin);
  assert.equal(url.hostname,'127.0.0.1');
  const chosen={Host:url.host,Origin:app.origin,'X-EAA-Session':app.token,'Content-Type':'application/json','Content-Length':String(Buffer.byteLength(body)),...headers};
  for(const name of omit)delete chosen[name];
  return new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port:Number(url.port),path:route,method,headers:chosen,agent:false},res=>{
      const chunks=[];res.on('data',chunk=>chunks.push(chunk));res.on('end',()=>{
        const text=Buffer.concat(chunks).toString('utf8');let data;try{data=JSON.parse(text);}catch{}
        resolve({status:res.statusCode,text,data});
      });
    });
    req.setTimeout(3000,()=>req.destroy(new Error('synthetic-loopback-timeout')));
    req.on('error',reject);req.end(body);
  });
}
const read=(app,id,extra={})=>request(app,'/api/read',{body:JSON.stringify({selectionId:id,...extra})});
async function detect(app){const response=await request(app,'/api/detect');assert.equal(response.status,200);assert.equal(response.data.phase,'selection-ready');return response.data.selection;}

test('Read requires an actual server-issued selection, even with a valid local session',async t=>{
  const app=await setup(t);
  for(const body of ['{}','null','[]','{"selectionId":null}','{"selectionId":17}','{"selectionId":"short"}']){
    assert.equal((await request(app,'/api/read',{body})).status,400);
  }
  const missing=await read(app,unknownId);assert.equal(missing.status,409);assert.equal(missing.data.error,'selection-required');
  assert.equal(app.calls.read,0);assert.equal(app.calls.detect,0);
});

test('Selection responses expose only a short-lived nonce and full meter, while read receives both private IDs',async t=>{
  const app=await setup(t),response=await request(app,'/api/detect'),selection=response.data.selection;
  assert.equal(response.status,200);assert.deepEqual(Object.keys(selection).sort(),['expiresAt','id','meter']);
  assert.match(selection.id,/^[-_A-Za-z0-9]{43}$/);assert.notEqual(selection.id,app.token);
  assert.equal(selection.meter,IDS.meter);assert.equal(selection.expiresAt,NOW+300000);
  assert.equal(app.calls.read,0);assert.ok(!response.text.includes(IDS.account));assert.ok(!response.text.includes('authorization'));
  const status=await request(app);assert.deepEqual(status.data.selection,selection);assert.ok(!status.text.includes(IDS.account));
  const loaded=await read(app,selection.id);assert.equal(loaded.data.phase,'loaded');assert.equal(loaded.data.selection,null);
  assert.deepEqual(app.reads,[{date:'2026-12-02',expected:IDS}]);
  assert.ok(!loaded.text.includes(IDS.account));assert.ok(!loaded.text.includes(selection.id));
});

test('Wrong and foreign selection IDs cannot replace the confirmed account or meter',async t=>{
  const first=await setup(t),second=await setup(t);
  const a=await detect(first),b=await detect(second);assert.notEqual(a.id,b.id);
  for(const id of [unknownId,a.id]){const rejected=await read(second,id);assert.equal(rejected.status,409);assert.equal(rejected.data.error,'selection-changed');}
  assert.equal(second.calls.read,0);assert.equal((await request(second)).data.selection.id,b.id);
  assert.equal((await read(second,b.id)).data.phase,'loaded');assert.deepEqual(second.reads[0].expected,IDS);
});

test('A selection cannot be overridden through additional read-body keys',async t=>{
  const app=await setup(t),selection=await detect(app);
  for(const extra of [{meter:'AT'+'1'.repeat(31)},{account:'1'},{url:'https://invalid.example/'},{date:'2000-01-01'},{authorization:SECRET},{password:SECRET},{constructor:{prototype:{changed:true}}}]){
    const response=await read(app,selection.id,extra);assert.equal(response.status,400);assert.ok(!response.text.includes(SECRET));
  }
  const protoBody='{"selectionId":"'+selection.id+'","__proto__":{"changed":true}}';
  assert.equal((await request(app,'/api/read',{body:protoBody})).status,400);
  assert.equal(app.calls.read,0);assert.equal({}.changed,undefined);
  assert.equal((await read(app,selection.id)).data.phase,'loaded');
});

test('Full meter and account are passed intact rather than identified by their suffix',async t=>{
  for(const selected of [IDS,{account:IDS.account,meter:'AT'+'1'.repeat(25)+'TEST01'},{account:'11111111111111111111',meter:IDS.meter}]){
    const app=await setup(t,{detect:async()=>({...selected})}),selection=await detect(app);
    await read(app,selection.id);assert.deepEqual(app.reads[0].expected,selected);
  }
});

test('Malformed detection output fails closed without invoking getters or relaying secrets',async t=>{
  let getterCalls=0;
  const accessor={meter:IDS.meter};Object.defineProperty(accessor,'account',{enumerable:true,get(){getterCalls++;return IDS.account;}});
  const malformed=[null,[],{},Object.create(IDS),{account:IDS.account,meter:'invalid'},
    {account:'x',meter:IDS.meter},{...IDS,authorization:SECRET},{...IDS,password:SECRET},accessor];
  for(const value of malformed){
    const app=await setup(t,{detect:async()=>value}),response=await request(app,'/api/detect');
    assert.equal(response.status,200);assert.equal(response.data.phase,'error');assert.equal(response.data.error,'read-failed');
    assert.equal(response.data.selection,null);assert.ok(!response.text.includes(SECRET));assert.equal(app.calls.read,0);
  }
  const throwing=await setup(t,{detect:async()=>{throw new Error(SECRET);}}),failure=await request(throwing,'/api/detect');
  assert.equal(failure.data.error,'read-failed');assert.ok(!failure.text.includes(SECRET));assert.equal(getterCalls,0);
});

test('Concurrent and replayed confirmations trigger at most one read and failures consume the nonce',async t=>{
  for(const fails of [false,true]){
    const entered=deferred(),gate=deferred();
    const app=await setup(t,{read:async(date,expected)=>{entered.resolve();await gate.promise;if(fails)throw new Error(SECRET);return {day:dayFor(date),meterSuffix:expected.meter.slice(-6)};}});
    const selection=await detect(app),pending=read(app,selection.id);await entered.promise;
    try{
      assert.equal((await request(app)).data.selection,null);
      assert.equal((await read(app,selection.id)).status,409);assert.equal(app.calls.read,1);
    }finally{gate.resolve();}
    const result=await pending;assert.equal(result.data.phase,fails?'error':'loaded');assert.ok(!result.text.includes(SECRET));
    app.clock.now+=60000;
    assert.equal((await read(app,selection.id)).status,409);assert.equal(app.calls.read,1);
  }
});

test('TTL rejects the exact boundary, hides expired status and also rejects a backwards clock',async t=>{
  for(const offset of [300000,300001,-1]){
    const app=await setup(t),selection=await detect(app);app.clock.now=NOW+offset;
    const status=await request(app);assert.equal(status.data.selection,null);assert.equal(status.data.error,'selection-expired');
    const denied=await read(app,selection.id);assert.equal(denied.status,409);assert.equal(denied.data.error,'selection-expired');assert.equal(app.calls.read,0);
  }
  const valid=await setup(t),selection=await detect(valid);valid.clock.now=NOW+299999;
  assert.equal((await read(valid,selection.id)).data.phase,'loaded');assert.equal(valid.calls.read,1);
});

test('Changing the Vienna date expires an unused selection even within its five-minute TTL',async t=>{
  const before=Date.parse('2026-12-03T22:59:30Z'),app=await setup(t,{},before),selection=await detect(app);
  app.clock.now+=30000;
  assert.equal((await read(app,selection.id)).data.error,'selection-expired');assert.equal(app.calls.read,0);
});

test('A confirmed read crossing Vienna midnight validates against the originally selected day',async t=>{
  const before=Date.parse('2026-12-03T22:59:30Z'),entered=deferred(),gate=deferred();
  const app=await setup(t,{read:async(date,expected)=>{entered.resolve();await gate.promise;return {day:dayFor(date),meterSuffix:expected.meter.slice(-6)};}},before);
  const selection=await detect(app),pending=read(app,selection.id);await entered.promise;app.clock.now+=60000;gate.resolve();
  const result=await pending;assert.equal(result.data.phase,'loaded');assert.equal(result.data.day.date,'2026-12-02');assert.equal(app.reads[0].date,'2026-12-02');
});

test('A replacement detection revokes old approval before waiting, including a failed replacement',async t=>{
  for(const fails of [false,true]){
    let attempts=0;const entered=deferred(),gate=deferred();
    const app=await setup(t,{detect:async()=>{if(attempts++===0)return {...IDS};entered.resolve();await gate.promise;if(fails)throw new Error(SECRET);return {...IDS};}});
    const old=await detect(app);app.clock.now+=10000;
    const pending=request(app,'/api/detect');await entered.promise;
    try{const status=await request(app);assert.equal(status.data.selection,null);assert.equal(status.data.phase,'detecting');assert.equal((await read(app,old.id)).status,409);}
    finally{gate.resolve();}
    const replacement=await pending;
    assert.equal(replacement.data.phase,fails?'error':'selection-ready');
    if(!fails)assert.notEqual(replacement.data.selection.id,old.id);
    assert.equal((await read(app,old.id)).status,409);assert.equal(app.calls.read,0);
  }
});

test('Opening the portal revokes selection and old displayed values before awaiting an error or success',async t=>{
  for(const fails of [false,true]){
    const entered=deferred(),gate=deferred();
    const app=await setup(t,{open:async()=>{entered.resolve();await gate.promise;if(fails)throw new Error(SECRET);}});
    const selection=await detect(app),pending=request(app,'/api/open');await entered.promise;
    try{const status=await request(app);assert.equal(status.data.selection,null);assert.equal(status.data.day,null);assert.equal(status.data.phase,'opening');}
    finally{gate.resolve();}
    const opened=await pending;assert.equal(opened.data.phase,fails?'error':'login');assert.equal(opened.data.selection,null);
    assert.equal((await read(app,selection.id)).status,409);assert.equal(app.calls.read,0);
  }
});

test('Clearing during detection prevents a late result from recreating a selection',async t=>{
  const entered=deferred(),gate=deferred();
  const app=await setup(t,{detect:async()=>{entered.resolve();await gate.promise;return {...IDS};}});
  const pending=request(app,'/api/detect');await entered.promise;
  const cleared=await request(app,'/api/clear');assert.equal(cleared.status,200);assert.equal(cleared.data.selection,null);
  gate.resolve();const late=await pending;assert.equal(late.data.selection,null);assert.equal(late.data.day,null);
  const status=await request(app);assert.equal(status.data.selection,null);assert.equal(status.data.phase,'ready');assert.equal(app.calls.read,0);
});

test('Detection and reading have separate exact retry limits and no implicit retry',async t=>{
  const app=await setup(t),first=await detect(app);
  assert.equal((await read(app,first.id)).data.phase,'loaded','detection must not throttle its own confirmation');
  app.clock.now=NOW+9999;assert.equal((await request(app,'/api/detect')).status,429);assert.equal(app.calls.detect,1);
  app.clock.now=NOW+10000;const next=await detect(app);assert.equal(app.calls.detect,2);
  app.clock.now=NOW+59999;assert.equal((await read(app,next.id)).status,429);assert.equal(app.calls.read,1);
  app.clock.now=NOW+60000;assert.equal((await read(app,next.id)).data.phase,'loaded');assert.equal(app.calls.read,2);
});

test('New detection does not erase the confirmed household history or relabel its provenance',async t=>{
  const app=await setup(t),first=await detect(app);assert.equal((await read(app,first.id)).data.phase,'loaded');
  app.clock.now+=10000;
  const response=await request(app,'/api/detect');assert.equal(response.data.phase,'selection-ready');
  assert.deepEqual(response.data.day,dayFor('2026-12-02'));assert.equal(response.data.meterSuffix,IDS.meter.slice(-6));assert.equal(response.data.receivedAt,NOW);
  assert.equal(response.data.history.provenance.sourceId,'wienernetze.privateportal');
  assert.equal(response.data.history.provenance.quality,'unknown');assert.equal(response.data.history.days.length,1);
});

test('Cleanup failures block detection and preserve a visible unsuccessful-erasure state',async t=>{
  let failures=1;const app=await setup(t,{clear:async()=>{if(failures-->0)throw new Error(SECRET);}});
  const selection=await detect(app),cleared=await request(app,'/api/clear');
  assert.equal(cleared.status,500);assert.equal(cleared.data.error,'cleanup-failed');assert.equal(cleared.data.selection,null);
  assert.equal((await request(app,'/api/detect')).status,409);assert.equal((await read(app,selection.id)).status,409);
  assert.equal(app.calls.detect,1);assert.equal(app.calls.read,0);assert.ok(!cleared.text.includes(SECRET));
});

test('Detection enforces session, exact Host/Origin, methods and an empty body before invoking the reader',async t=>{
  const app=await setup(t),foreign=await setup(t);
  for(const attempt of [
    {omit:['X-EAA-Session']},{headers:{'X-EAA-Session':foreign.token}},
    {omit:['Origin']},{headers:{Origin:'null'}},{headers:{Origin:'https://invalid.example'}},
    {headers:{Host:'localhost:'+new URL(app.origin).port}},{headers:{Host:'invalid.example'}},
    {headers:{'Sec-Fetch-Site':'cross-site'}},{headers:{'Sec-Fetch-Site':'same-site'}}
  ])assert.equal((await request(app,'/api/detect',attempt)).status,403);
  for(const method of ['GET','PUT','DELETE','OPTIONS'])assert.equal((await request(app,'/api/detect',{method})).status,405);
  for(const body of ['null','[]','{"selectionId":"'+unknownId+'"}','{"meter":"'+IDS.meter+'"}','{"password":"'+SECRET+'"}','{"x":"'+'a'.repeat(200)+'"}']){
    const result=await request(app,'/api/detect',{body});assert.ok([400,413].includes(result.status));assert.ok(!result.text.includes(SECRET));
  }
  assert.equal(app.calls.detect,0);assert.equal(app.calls.read,0);
});
