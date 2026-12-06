/* Nine-method synthetic native bridge -> real bounded coordinator -> real local
 * service and agent. No Android device, provider, key or persistent profile. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-05T12:00:00Z');
const METER='AT'+'0'.repeat(31),OTHER='AT'+'1'.repeat(31),clone=value=>JSON.parse(JSON.stringify(value));
function fixture({time=NOW,vault={meter:null,broken:false,rotations:0},daily=true,partial=false}={}){
  let now=time,active=null,confirmed=null,sequence=0,forbidden=0,readHook=null,quality=partial?'unknown':'measured',missing=partial;
  const calls=[],reject=()=>{forbidden++;assert.fail('No network, credential or profile capability in the chain');};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const c=vm.createContext({Date:Clock,Intl,AbortController,fetch:reject,XMLHttpRequest:reject,WebSocket:reject,
    setTimeout(){assert.fail('No timers or background service');},setInterval(){assert.fail('No polling');}});
  for(const name of ['localStorage','indexedDB','HouseholdHost','EnergyAndroidHost','InvoiceSetupHost'])Object.defineProperty(c,name,{get:reject});
  for(const name of ['day-analysis','comfort-analysis','agent-port','local-store','source-registry',...(daily?['daily-read']:[]),'local-service'])
    vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
  const fail=code=>JSON.stringify({ok:false,code});
  const allowed=session=>session===active&&confirmed;
  function pair(date){const day=c.EnergyDayAnalysis.exampleForDate(date),referenceDay=c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(date));
    day.intervals.forEach(row=>{row.kwh=0.25;row.quality=quality;});referenceDay.intervals.forEach(row=>{row.kwh=0.2;});
    if(missing){day.intervals.splice(0,1);day.receivedIntervals--;day.missingIntervals++;day.complete=false;}return{day,referenceDay};}
  function response(date,session){return{ok:true,mode:'example',session,meterId:confirmed,status:'ready',...pair(date)};}
  function status(session){return{ok:true,mode:'example',session,meterId:confirmed,access:vault.meter===null?'absent':vault.meter===confirmed?'ready':'different-meter'};}
  const host={
    beginExample(){calls.push({type:'begin'});active=String(++sequence).padStart(32,'0');confirmed=null;
      return JSON.stringify({ok:true,mode:'example',session:active,meters:[{id:METER,label:'Beispiel 1'},{id:OTHER,label:'Beispiel 2'}],status:'select-meter'});},
    confirmExample(session,id,consent){calls.push({type:'confirm',id,consent});if(session!==active)return fail('session-required');
      if(consent!==true||![METER,OTHER].includes(id))return fail('confirmation-required');confirmed=id;
      return JSON.stringify({ok:true,mode:'example',session,meterId:id,status:'ready'});},
    readYesterdayExample(session){calls.push({type:'legacy-read'});return allowed(session)?JSON.stringify(response(c.EnergyDayAnalysis.yesterday(now),session)):fail('confirmation-required');},
    readDayExample(session,date){calls.push({type:'day',date});if(!allowed(session))return fail('confirmation-required');
      const result=response(date,session);return readHook?readHook(result,date,session):JSON.stringify(result);},
    disconnectExample(session){calls.push({type:'disconnect',session});if(session===active){active=null;confirmed=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
    accessStatusExample(session){calls.push({type:'status'});if(!allowed(session))return fail('confirmation-required');return vault.broken?fail('access-storage-unavailable'):JSON.stringify(status(session));},
    saveAccessExample(session,consent){calls.push({type:'save',consent});if(!allowed(session)||consent!==true)return fail('confirmation-required');
      if(vault.broken)return fail('access-storage-unavailable');if(vault.meter&&vault.meter!==confirmed)return fail('access-mismatch');vault.meter=confirmed;return JSON.stringify(status(session));},
    rotateAccessExample(session,consent){calls.push({type:'rotate',consent});if(!allowed(session)||consent!==true)return fail('confirmation-required');
      if(vault.broken)return fail('access-storage-unavailable');if(vault.meter!==confirmed)return fail('access-mismatch');vault.rotations++;return JSON.stringify(status(session));},
    clearAccessExample(session,consent){calls.push({type:'clear',consent});if(!allowed(session)||consent!==true)return fail('confirmation-required');vault.meter=null;vault.broken=false;return JSON.stringify(status(session));}
  };
  for(const name of ['credentials','apiKey','readProfile','writeProfile'])Object.defineProperty(host,name,{get:reject});
  vm.runInContext(fs.readFileSync(path.join(root,'android/web/wienernetze-platform.js'),'utf8'),c);
  const api=c.EnergyAndroidWienerNetze.acquire(host,{clock:()=>now});
  const service=c.EnergyLocalService.createDemo({clock:()=>now,registry:c.EnergySourceRegistry.create({}, {runtime:'android'}),
    exampleSource:{readYesterday:async()=>({...await api.readCached(),history:api.history()})},defaultSimpleView:true});
  return{c,api,service,calls,vault,pair,host,forbidden:()=>forbidden,active:()=>active,advance(delta){now+=delta;},
    readHook(value){readHook=value;},quality(value){quality=value;},complete(){missing=false;quality='measured';}};
}
async function connect(f,meter=METER){await f.api.begin();await f.api.confirm(meter,{confirmed:true});}
const reads=f=>f.calls.filter(call=>call.type==='day');
test('native read to local service to agent keeps quality-only corrections across L3 L2 and measured days isolated',async()=>{
  const f=fixture();f.quality('provisional');await connect(f);await f.api.readYesterday();
  let state=await f.service.example();assert.equal(state.summary.totalKwh,24);assert.equal(state.summary.qualitySummary.status,'provisional');assert.equal(state.summary.peakKw,null);assert.equal(state.summary.estimatedCostEur,null);assert.equal(state.summary.comparison.status,'unknown-quality');
  f.quality('substitute');f.advance(15*60000);await f.api.readYesterday();state=await f.service.example();
  assert.equal(state.summary.totalKwh,24);assert.equal(state.summary.qualitySummary.status,'substitute');assert.equal(state.summary.peakKw,null);assert.equal(state.summary.comparison.status,'unknown-quality');
  f.complete();f.advance(15*60000);await f.api.readYesterday();state=await f.service.example();
  assert.equal(state.summary.totalKwh,24);assert.equal(state.summary.qualitySummary.status,'measured');assert.equal(state.summary.qualitySummary.usableForPatternAdvice,true);assert.equal(state.summary.peakKw,1);assert.equal(state.summary.comparison.status,'available');
  assert.equal(reads(f).length,21);assert.equal(state.days.length,7);assert.equal(f.api.history().length,7);assert.equal(f.forbidden(),0);
});

test('one conscious read performs bounded native backfill and displays only actually read dates through local service and agent',async()=>{
  const f=fixture();assert.deepEqual(f.calls,[]);await connect(f);assert.deepEqual(f.calls.map(x=>x.type),['begin','confirm']);
  const pair=await f.api.readYesterday();assert.equal(pair.day.date,'2026-12-04');assert.equal(reads(f).length,7);
  assert.equal(f.calls.some(x=>x.type==='legacy-read'),false);assert.equal(f.api.history().length,7);
  const state=await f.service.example();assert.equal(state.demo,true);assert.equal(state.summary.totalKwh,24);
  assert.equal(state.days.length,7);assert.deepEqual(clone(state.days),clone(state.demoDays));assert.equal(state.summary.comparison.status,'available');
  const date=state.days[3],selected=f.service.selectDay(date);assert.equal(selected.selectedDay.date,date);assert.equal(selected.summary.totalKwh,24);
  assert.ok(Math.abs(selected.summary.comparison.percentageChange-25)<1e-8);assert.ok(selected.summary.insights.length>0);
  assert.equal(f.service.saveSettings({agentEnabled:false}).summary.insights.length,0);
  await f.api.readYesterday();assert.equal(reads(f).length,7,'Completed dates are not read twice in this confirmed session');
  assert.equal(f.forbidden(),0);assert.equal(f.calls.some(x=>['status','save','rotate','clear'].includes(x.type)),false);
});

test('partial days retry and upsert in place without inventing gaps or duplicating history',async()=>{
  const f=fixture({partial:true});await connect(f);await f.api.readYesterday();let state=await f.service.example();
  assert.equal(state.days.length,7);assert.equal(state.summary.slots[0].kwh,null);assert.equal(state.summary.totalKwh,23.75);
  assert.equal(state.summary.comparison.status,'incomplete');assert.ok(state.summary.insights.some(i=>i.title==='Qualität prüfen'));
  await f.api.readYesterday();assert.equal(reads(f).length,7);f.advance(15*60000);await f.api.readYesterday();assert.equal(reads(f).length,14);
  f.complete();f.advance(15*60000);await f.api.readYesterday();state=await f.service.example();
  assert.equal(reads(f).length,21);assert.equal(f.api.history().length,7);assert.equal(state.days.length,7);assert.equal(state.summary.totalKwh,24);
  assert.equal(state.summary.comparison.status,'available');assert.equal(state.summary.missingIntervals,0);assert.equal(f.forbidden(),0);
});

test('calendar advancement keeps seven primary days and their own seven references, including Vienna DST',async()=>{
  for(const [instant,count] of [['2026-03-30T12:00:00Z',92],['2026-10-26T12:00:00Z',100]]){
    const f=fixture({time:Date.parse(instant)});await connect(f);await f.api.readYesterday();const state=await f.service.example();
    assert.equal(state.summary.expectedIntervals,count);assert.equal(state.summary.comparison.status,'different-duration');assert.equal(f.api.history().length,7);
  }
  const f=fixture();await connect(f);await f.api.readYesterday();f.advance(30*86400000);await f.api.readYesterday();
  assert.equal(reads(f).length,14);assert.deepEqual(clone(f.api.history().map(x=>x.day.date)),['2027-01-03','2027-01-02','2027-01-01','2026-12-31','2026-12-30','2026-12-29','2026-12-28']);
  const all=new Set(f.api.history().flatMap(pair=>[pair.day.date,pair.referenceDay.date]));assert.equal(all.size,14);assert.equal(f.forbidden(),0);
});

test('cache-only accessors prune at one and eight calendar days without starting a native read',async()=>{
  const f=fixture();await connect(f);await f.api.readYesterday();const count=f.calls.length;
  f.advance(86400000);assert.equal(f.api.hasDay(),true);assert.equal(f.api.history().length,6);
  const yesterday=await f.api.readCached();assert.equal(yesterday.day.date,'2026-12-04');assert.equal(f.calls.length,count);
  f.advance(7*86400000);assert.equal(f.api.hasDay(),false);assert.equal(f.api.history().length,0);
  await assert.rejects(f.api.readCached(),{code:'session-required'});assert.equal(f.calls.length,count);
  await f.api.readYesterday();assert.equal(f.api.hasDay(),true);assert.equal(f.api.history().length,7);
  assert.equal((await f.api.readCached()).day.date,'2026-12-12');assert.equal(reads(f).length,14);assert.equal(f.forbidden(),0);
});

test('cache access cannot publish after a reentrant clock callback revokes the owning lease',async()=>{
  const f=fixture();await connect(f);await f.api.readYesterday();
  let revoke=false;const lease=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>{if(revoke)lease.close();return NOW;}});
  await lease.begin();await lease.confirm(METER,{confirmed:true});await lease.readYesterday();revoke=true;
  assert.equal(lease.hasDay(),false);assert.equal(lease.history().length,0);await assert.rejects(lease.readCached(),{code:'request-cancelled'});
  assert.equal(f.forbidden(),0);
});

test('disconnect, reconfirmation and a replacement lease stop the coordinator and cannot publish old native days',async()=>{
  for(const action of ['close','disconnect','meter','replace']){
    const f=fixture();await connect(f);let later;
    f.readHook((result)=>{if(!later){if(action==='close')f.api.close();else if(action==='replace')later=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW});
      else if(action==='disconnect')later=f.api.disconnect();else later=f.api.confirm(OTHER,{confirmed:true});
      if(later&&typeof later.catch==='function')later.catch(()=>{});}return JSON.stringify(result);});
    const pending=f.api.readYesterday();await assert.rejects(pending);
    if(later&&typeof later.then==='function')await later.catch(()=>{});
    assert.equal(f.api.hasDay(),false);assert.equal(f.api.history().length,0);assert.equal(f.forbidden(),0);
  }
});

test('malformed native days, wrong identity and extra data fail before entering the volatile history',async()=>{
  for(const mutate of [p=>{p.meterId=OTHER;},p=>{p.session='f'.repeat(32);},p=>{p.day.demo=false;},p=>{p.day.intervals[0].apiKey='PRIVATE';},
    p=>{p.day.intervals.push(p.day.intervals[0]);},p=>{p.referenceDay.date='2026-12-03';},p=>{p.extra='PRIVATE';}]){
    const f=fixture();await connect(f);f.readHook(p=>{mutate(p);return JSON.stringify(p);});
    await assert.rejects(f.api.readYesterday(),{code:'invalid-response'});assert.equal(f.api.hasDay(),false);assert.equal(f.api.history().length,0);
    assert.equal(reads(f).length,1);assert.equal(f.forbidden(),0);
  }
});

test('a valid empty native day is status with null total, not a fabricated measured zero',async()=>{
  const f=fixture();await connect(f);f.readHook(p=>{p.day.intervals=[];p.day.receivedIntervals=0;p.day.missingIntervals=p.day.expectedIntervals;p.day.complete=false;return JSON.stringify(p);});
  await f.api.readYesterday();const state=await f.service.example();assert.equal(state.summary.totalKwh,null);assert.equal(state.summary.missingIntervals,96);
  assert.equal(state.days.length,7);assert.equal(state.summary.slots.every(row=>row.kwh===null),true);assert.equal(f.forbidden(),0);
});

test('vault operations require confirmed identity and explicit consent; only safe state crosses the bridge',async()=>{
  const f=fixture();await assert.rejects(f.api.accessStatus(),{code:'session-required'});await f.api.begin();
  await assert.rejects(f.api.accessStatus(),{code:'confirmation-required'});assert.equal(f.calls.some(x=>x.type==='status'),false);
  await f.api.confirm(METER,{confirmed:true});assert.equal(f.calls.some(x=>x.type==='status'),false);
  assert.equal((await f.api.accessStatus()).access,'absent');
  for(const action of ['saveAccess','rotateAccess','clearAccess'])for(const consent of [undefined,{}, {confirmed:false},{confirmed:true,apiKey:'PRIVATE'}])await assert.rejects(f.api[action](consent),{code:'confirmation-required'});
  let getters=0;const bad={};Object.defineProperty(bad,'confirmed',{get(){getters++;return true;}});await assert.rejects(f.api.saveAccess(bad));assert.equal(getters,0);
  assert.equal((await f.api.saveAccess({confirmed:true})).access,'ready');assert.equal((await f.api.rotateAccess({confirmed:true})).access,'ready');assert.equal(f.vault.rotations,1);
  assert.deepEqual(Object.keys(await f.api.accessStatus()).sort(),['access','mode']);
  assert.equal((await f.api.clearAccess({confirmed:true})).access,'absent');assert.equal(f.vault.meter,null);assert.equal(f.forbidden(),0);
});

test('only explicit re-confirmation can recognize a retained test access; unreadable storage can still be explicitly removed',async()=>{
  const vault={meter:null,broken:false,rotations:0},first=fixture({vault});await connect(first);await first.api.saveAccess({confirmed:true});first.api.close();
  const second=fixture({vault});assert.deepEqual(second.calls,[]);await connect(second);assert.equal((await second.api.accessStatus()).access,'ready');
  await second.api.confirm(OTHER,{confirmed:true});assert.equal(second.api.history().length,0);assert.equal((await second.api.accessStatus()).access,'different-meter');
  await assert.rejects(second.api.saveAccess({confirmed:true}),{code:'access-mismatch'});vault.broken=true;
  await assert.rejects(second.api.accessStatus(),{code:'access-storage-unavailable'});
  assert.equal((await second.api.clearAccess({confirmed:true})).access,'absent');assert.equal(second.forbidden(),0);
});

test('legacy hosts or contexts without the coordinator retain the single-day interface',async()=>{
  const f=fixture({daily:false});await connect(f);await f.api.readYesterday();assert.equal(reads(f).length,0);
  assert.equal(f.calls.filter(x=>x.type==='legacy-read').length,1);assert.equal(f.api.history().length,1);
});

test('service rejects mixed, duplicate, malformed and oversized optional histories without replacing current days',async()=>{
  const f=fixture();await connect(f);await f.api.readYesterday();await f.service.example();const before=f.service.snapshot().selectedDay;
  for(const mutate of [h=>{h[1]=h[0];},h=>{h.push(h[0]);},h=>{h[0].day.demo=false;},h=>{h[0].referenceDay.demo=false;},
    h=>{h[0].day.intervals[0].credential='PRIVATE';},h=>{h[0].referenceDay.date='2026-12-03';}]){
    const history=clone(f.api.history());mutate(history);let response={...clone(await f.api.readCached()),history};
    const service=f.c.EnergyLocalService.createDemo({registry:f.c.EnergySourceRegistry.create({}, {runtime:'android'}),clock:()=>NOW,exampleSource:{readYesterday:()=>response}});
    await assert.rejects(service.example(),{code:'unexpected-response'});assert.equal(service.snapshot().selectedDay,null);
  }
  assert.deepEqual(clone(f.service.snapshot().selectedDay),clone(before));assert.equal(f.forbidden(),0);
});
