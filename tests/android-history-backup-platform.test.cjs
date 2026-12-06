/* Synthetic native bridge only; Android keystore/device proof belongs to instrumentation. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-05T12:00:00Z'),METER='AT0010001010012345678901234567890',R='a'.repeat(64),S='b'.repeat(64),copy=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 let now=NOW,state=null,enabled=false,rev=R,hook=null;const calls=[];
 const reject=()=>assert.fail('Private stores, network and credentials are outside this capability');
 const c=vm.createContext({Date,Intl,TextEncoder,AbortController,fetch:reject,setInterval:reject,setTimeout:reject});
 for(const name of ['HouseholdHost','InvoiceSetupHost','EnergyAndroidHost','localStorage','sessionStorage','indexedDB'])Object.defineProperty(c,name,{get:reject});
 for(const name of ['day-analysis','comfort-analysis','local-store','backup-data'])vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
 const pair=date=>({day:c.EnergyDayAnalysis.exampleForDate(date),referenceDay:c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(date))});
 const dto=(count=7)=>({version:1,mode:'example',retentionDays:30,meterId:METER,pairs:Array.from({length:count},(_,i)=>{
  const date=new Date(Date.parse('2026-12-04T00:00:00Z')-i*86400000).toISOString().slice(0,10),value=pair(date);
  if(c.EnergyDayAnalysis.daysAgo(value.referenceDay.date,now)>30)value.referenceDay=null;return value;
 })});
 function meta(value){const current=c.EnergyBackupData.normalizeHistory(value,{now});const total=current.pairs.length,already=!!state&&JSON.stringify(state)===JSON.stringify(current)&&total>0;
  return{ok:true,revision:rev,imported:already?0:total,skipped:already?total:0,total,expired:value.pairs.length-total,alreadyPresent:already,paused:already?!enabled:true,meterLabel:'…'+METER.slice(-6)};
 }
 function response(value,type){return hook?hook(value,type):JSON.stringify(value);}
 const host={snapshot(){calls.push('snapshot');return response({ok:true,history:state,revision:rev},'snapshot');},
  planRestore(text){calls.push('plan');return response(meta(JSON.parse(text)),'plan');},
  restore(text,expected,confirmed){calls.push('restore');assert.equal(confirmed,true);if(expected!==rev)return JSON.stringify({ok:false,code:'history-backup-target-changed'});
   const incoming=JSON.parse(text),result=meta(incoming);if(result.imported){state=copy(c.EnergyBackupData.normalizeHistory(incoming,{now}));enabled=false;rev=S;result.revision=rev;}return response(result,'restore');}};
 vm.runInContext(fs.readFileSync(path.join(root,'android/web/history-backup-platform.js'),'utf8'),c);
 const api=c.EnergyHistoryBackupPlatform.acquire(host,{clock:()=>now});
 return{c,api,host,calls,dto,setHook:value=>hook=value,setState(value,active=false){state=copy(c.EnergyBackupData.normalizeHistory(value,{now}));enabled=active;},state:()=>copy(state),enabled:()=>enabled,advance:delta=>now+=delta};
}
test('acquire and availability do not read; empty snapshot, plan and explicitly confirmed restore are isolated',async()=>{
 const f=fixture();assert.equal(f.api.available(),true);assert.deepEqual(f.calls,[]);assert.equal((await f.api.snapshot()).history,null);
 const data=f.dto(),plan=await f.api.planRestore(data);assert.equal(plan.imported,7);assert.equal(f.state(),null);
 await assert.rejects(f.api.restore(data,{expectedRevision:R}),{code:'confirmation-required'});assert.equal(f.calls.includes('restore'),false);
 const result=await f.api.restore(data,{expectedRevision:R,confirmed:true,isActive:()=>true});assert.equal(result.imported,7);assert.equal(result.paused,true);assert.equal(result.revision,S);
 assert.equal(f.state().pairs.length,7);assert.equal(f.enabled(),false);assert.equal(Object.hasOwn(result,'ok'),false);
});
test('thirty current dates fit the bounded reply and returned values cannot mutate native state',async()=>{
 const f=fixture(),data=f.dto(30);f.setState(data);assert.ok(Buffer.byteLength(JSON.stringify(data))>400000);
 const snapshot=await f.api.snapshot();assert.equal(snapshot.history.pairs.length,30);Reflect.set(snapshot.history.pairs[0].day.intervals[0],'kwh',9000);
 assert.notEqual((await f.api.snapshot()).history.pairs[0].day.intervals[0].kwh,9000);
 // JSON field order is transport detail; structural validation does not depend on it.
 f.setHook((value,type)=>JSON.stringify(type==='snapshot'?{revision:value.revision,history:value.history,ok:true}:value));assert.equal((await f.api.snapshot()).history.pairs.length,30);
});
test('fixed native failures, malformed counts, unknown fields and oversized JSON never expose raw details',async()=>{
 const f=fixture();for(const code of ['history-backup-conflict','history-backup-target-changed','history-backup-unavailable']){
  f.setHook(()=>JSON.stringify({ok:false,code}));await assert.rejects(f.api.snapshot(),{code});}
 f.setHook(()=>JSON.stringify({ok:false,code:'PRIVATE-NATIVE-DETAIL'}));await assert.rejects(f.api.snapshot(),e=>e.code==='history-backup-unavailable'&&!e.message.includes('PRIVATE'));
 for(const change of [x=>({...x,secret:'never'}),x=>({...x,total:8}),x=>({...x,imported:6}),x=>({...x,paused:false}),x=>({...x,meterLabel:'PRIVATE-METER'})]){
  f.setHook((value)=>JSON.stringify(change(value)));await assert.rejects(f.api.planRestore(f.dto()),{code:'history-backup-unavailable'});}
 f.setHook(()=> ' '.repeat(1200001));await assert.rejects(f.api.snapshot(),{code:'history-backup-unavailable'});
});
test('strict DTOs reject real identifiers, mixed days, getters and extra arrays before bridge dispatch',async()=>{
 const f=fixture();for(const mutate of [x=>x.meterId='AT'+'9'.repeat(31),x=>x.apiKey='fake',x=>x.pairs.push(x.pairs[0]),x=>x.pairs[0].day.intervals.push(x.pairs[0].day.intervals[0])]){
  const value=f.dto();mutate(value);await assert.rejects(f.api.planRestore(value),{code:'invalid-request'});}
 let reads=0;const value=f.dto();Object.defineProperty(value,'meterId',{get(){reads++;return METER;}});
 await assert.rejects(f.api.planRestore(value),{code:'invalid-request'});assert.equal(reads,0);
 const opts={expectedRevision:R,confirmed:true};Object.defineProperty(opts,'isActive',{get(){reads++;return()=>true;}});
 await assert.rejects(f.api.restore(f.dto(),opts),{code:'invalid-request'});assert.equal(reads,0);assert.deepEqual(f.calls,[]);
});
test('cancel, replaced owner, reentrant close and final isActive gate suppress dispatch or late publication',async()=>{
 const f=fixture(),abort=new AbortController();abort.abort();await assert.rejects(f.api.snapshot({signal:abort.signal}),{code:'request-cancelled'});
 await assert.rejects(f.api.restore(f.dto(),{expectedRevision:R,confirmed:true,isActive:()=>false}),{code:'request-cancelled'});assert.deepEqual(f.calls,[]);
 const pending=f.api.snapshot();f.api.close();await assert.rejects(pending,{code:'request-cancelled'});assert.equal(f.api.available(),false);
 const g=fixture();g.setHook(value=>{g.api.close();return JSON.stringify(value);});await assert.rejects(g.api.snapshot(),{code:'request-cancelled'});
 const h=fixture(),old=h.api,read=old.snapshot(),next=h.c.EnergyHistoryBackupPlatform.acquire(h.host,{clock:()=>NOW});await assert.rejects(read,{code:'request-cancelled'});
 old.close();assert.equal(next.available(),true);assert.equal((await next.snapshot()).history,null);
});
test('duplicate restore preserves existing automation while all-expired files never write',async()=>{
 const f=fixture(),data=f.dto();f.setState(data,true);const plan=await f.api.planRestore(data);assert.equal(plan.alreadyPresent,true);assert.equal(plan.paused,false);
 const result=await f.api.restore(data,{expectedRevision:R,confirmed:true});assert.equal(result.imported,0);assert.equal(result.skipped,7);assert.equal(f.enabled(),true);
 const g=fixture();g.advance(40*86400000);const expired=await g.api.planRestore(data);assert.equal(expired.total,0);assert.equal(expired.expired,7);
 const empty=await g.api.restore(data,{expectedRevision:R,confirmed:true});assert.equal(empty.imported,0);assert.equal(empty.revision,R);assert.equal(g.state(),null);
});
test('optional absent native host stays unavailable and bad clocks cannot leak native calls',async()=>{
 const f=fixture();const missing=f.c.EnergyHistoryBackupPlatform.acquire(null);assert.equal(missing.available(),false);await assert.rejects(missing.snapshot(),{code:'history-backup-unavailable'});
 const bad=f.c.EnergyHistoryBackupPlatform.acquire(f.host,{clock:()=>NaN});await assert.rejects(bad.planRestore(f.dto()),{code:'invalid-request'});assert.deepEqual(f.calls,[]);
});
test('own accessor-backed host methods are not evaluated and acquired methods cannot be replaced mid-flow',async()=>{
 const f=fixture();let reads=0;const host={planRestore:f.host.planRestore,restore:f.host.restore};
 Object.defineProperty(host,'snapshot',{get(){reads++;throw Error('Host accessor must not execute');}});
 const invalid=f.c.EnergyHistoryBackupPlatform.acquire(host);assert.equal(invalid.available(),false);await assert.rejects(invalid.snapshot(),{code:'history-backup-unavailable'});assert.equal(reads,0);
 const api=f.c.EnergyHistoryBackupPlatform.acquire(f.host,{clock:()=>NOW});f.host.snapshot=()=>{throw Error('Replaced host method must not run');};
 assert.equal((await api.snapshot()).history,null);assert.deepEqual(f.calls,['snapshot']);
});
