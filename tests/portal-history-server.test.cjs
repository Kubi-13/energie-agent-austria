'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {createTestServer}=require('../portal_test/server.cjs');
const NOW=Date.parse('2026-12-03T11:00:00Z'),METER='AT'+'0'.repeat(31),OTHER='AT'+'1'.repeat(31);
function fixture(){
  let raw=null;const adapter={read:()=>raw,write:value=>{raw=value;},remove:()=>{raw=null;}};
  return {adapter,raw:()=>raw};
}
function day(){const d=globalThis.EnergyDayAnalysis.example(NOW);delete d.demo;d.intervals.forEach(row=>{row.quality='unknown';});return d;}
async function setup(t,store,options={}){
  let selected=METER,reads=0,clears=0;const reader={open:async()=>{},detect:async()=>({account:'123',meter:selected}),
    read:async()=>{reads++;return {day:day(),meterSuffix:selected.slice(-6)};},clear:async()=>{clears++;}};
  const app=await createTestServer({reader,storageAdapter:store.adapter,storageAvailable:true,clock:()=>NOW,...options});
  t.after(()=>app.close());
  return {...app,select:value=>{selected=value;},reads:()=>reads,clears:()=>clears};
}
function request(app,route='/api/status',body={}){
  const text=JSON.stringify(body),url=new URL(app.origin);
  return new Promise((resolve,reject)=>{
    const req=http.request(app.origin+route,{method:'POST',agent:false,headers:{Host:url.host,Origin:app.origin,'X-EAA-Session':app.token,
      'Content-Type':'application/json','Content-Length':Buffer.byteLength(text)}},res=>{
      const chunks=[];res.on('data',v=>chunks.push(v));res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(Buffer.concat(chunks))}));
    });req.setTimeout(3000,()=>req.destroy(new Error('local timeout')));req.on('error',reject);req.end(text);
  });
}
async function read(app){const selected=await request(app,'/api/detect');assert.equal(selected.data.phase,'selection-ready');return request(app,'/api/read',{selectionId:selected.data.selection.id});}
test('Explicit remember, contract and agent choices survive a separate server instance without portal login',async t=>{
  const store=fixture(),first=await setup(t,store);
  const initial=await request(first);assert.equal(initial.data.history.remembered,false);assert.equal(store.raw(),null);
  assert.equal((await read(first)).data.phase,'loaded');assert.equal(store.raw(),null);
  const contract={supplier:'Testfirma',tariff:'Testtarif',networkOperator:'Wiener Netze',contractNumber:'',validFrom:'',validUntil:''};
  assert.equal((await request(first,'/api/contract',contract)).status,200);
  assert.equal((await request(first,'/api/settings',{agentEnabled:false,priceCt:25})).status,200);
  assert.equal((await request(first,'/api/remember',{remember:true})).data.history.remembered,true);
  const saved=JSON.parse(store.raw());assert.equal(saved.meterId,METER);assert.equal(saved.entries[0].sourceId,'wienernetze.privateportal');
  assert.ok(!store.raw().includes('"account"'));assert.ok(!store.raw().includes(first.token));
  await first.close();
  const second=await setup(t,store),state=await request(second);
  assert.equal(second.reads(),0);assert.equal(state.data.day.date,'2026-12-02');
  assert.equal(state.data.history.contract.supplier,'Testfirma');assert.equal(state.data.history.settings.agentEnabled,false);
  assert.equal(state.data.history.settings.priceCt,25);assert.equal(state.data.history.provenance.quality,'unknown');
  assert.ok(!JSON.stringify(state.data.history).includes(METER),'full meter remains outside ordinary history snapshots');
  second.select(OTHER);const denied=await read(second);assert.equal(denied.data.error,'selection-changed');assert.equal(second.reads(),0);
  assert.equal(denied.data.day.date,'2026-12-02');
  const removed=await request(second,'/api/clear');assert.equal(removed.status,200);assert.equal(removed.data.day,null);assert.equal(store.raw(),null);
});
test('Turning memory off removes the saved copy while explicit close keeps chosen saved history',async t=>{
  const store=fixture(),app=await setup(t,store);await read(app);await request(app,'/api/remember',{remember:true});
  const off=await request(app,'/api/remember',{remember:false});assert.equal(store.raw(),null);assert.ok(off.data.day);
  await request(app,'/api/remember',{remember:true});const saved=store.raw();
  const closed=await request(app,'/api/close');assert.equal(closed.status,200);assert.equal(closed.data.day,null);assert.equal(closed.data.history,null);
  assert.equal(store.raw(),saved);
});
test('Simulation never reads a provided personal adapter or grants history writes',async t=>{
  let touches=0;const bad={read(){touches++;throw Error('private');},write(){touches++;},remove(){touches++;}};
  const app=await setup(t,{adapter:bad},{simulation:true});
  assert.equal((await request(app)).data.history,null);
  for(const [route,body] of [['remember',{remember:true}],['settings',{agentEnabled:true,priceCt:null}],['history-day',{date:'2026-12-02'}]])
    assert.equal((await request(app,'/api/'+route,body)).status,409);
  await request(app,'/api/clear');await app.close();assert.equal(touches,0);
});
test('New mutation routes reject unknown fields, wrong types and unavailable storage without writing',async t=>{
  const store=fixture(),app=await setup(t,store,{storageAvailable:false});
  for(const [route,body] of [['settings',{agentEnabled:'yes',priceCt:20}],['settings',{agentEnabled:true,priceCt:1001}],
    ['remember',{remember:true,path:'C:\\private'}],['history-day',{date:'2026-12-02',meter:METER}],
    ['contract',{supplier:'Test',password:'secret'}]]){
    assert.equal((await request(app,'/api/'+route,body)).status,400);
  }
  assert.equal((await request(app,'/api/remember',{remember:true})).status,409);assert.equal(store.raw(),null);
});

test('A store changed between snapshot and provenance returns a safe HTTP error and leaves the server usable',async t=>{
  const model=globalThis.EnergyLocalStore.blank();
  model.meterId=METER;model.entries=[{sourceId:'wienernetze.privateportal',receivedAt:NOW,day:day()}];
  let raw=JSON.stringify(model),armed=false,checks=0;
  const adapter={read:()=>raw,write:value=>{raw=value;},remove:()=>{raw=null;},changed(){
    // The first maintain builds the selected day. The second observes another
    // native process's revision, so history.snapshot must fail its consistency check.
    if(armed&&++checks===2){raw=JSON.stringify({...model,meterId:OTHER});return true;}
    return false;
  }};
  const app=await setup(t,{adapter});
  const selected=await request(app,'/api/detect');assert.ok(selected.data.selection);
  armed=true;
  const result=await request(app);
  assert.equal(checks,2,'the error response must not retry the failing store');
  assert.equal(result.status,500);
  assert.equal(result.data.error,'history-failed');
  assert.equal(result.data.day,null);assert.equal(result.data.history,null);assert.equal(result.data.selection,null);
  for(const secret of [METER,OTHER,app.token,'"account"'])assert.ok(!JSON.stringify(result.data).includes(secret));
  assert.equal(app.reads(),0);
  armed=false;
  const recovered=await request(app);
  assert.equal(recovered.status,200);assert.equal(recovered.data.selection,null);
  const removed=await request(app,'/api/clear');assert.equal(removed.status,200);assert.equal(raw,null);
});
