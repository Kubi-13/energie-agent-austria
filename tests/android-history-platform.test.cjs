/* Synthetic native history replies -> actual JS boundary/coordinator/service.
 * These tests do not exercise Android encryption, scheduling, devices or I/O. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-05T12:00:00Z'),METER='AT'+'0'.repeat(31),OTHER='AT'+'1'.repeat(31);
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture({time=NOW,seed=0,enabled=false,storage=null,storeOnce=true}={}){
  let now=time,session=null,meter=null,sequence=0,forbidden=0,readHook=null,historyHook=null;
  const calls=[],reject=()=>{forbidden++;assert.fail('Private stores, network and secrets are outside the history fixture');};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const c=vm.createContext({Date:Clock,Intl,AbortController,fetch:reject,XMLHttpRequest:reject,WebSocket:reject,
    setTimeout(){assert.fail('No JS background timers');},setInterval(){assert.fail('No JS background polling');}});
  for(const name of ['HouseholdHost','InvoiceSetupHost','EnergyAndroidHost','localStorage','sessionStorage','indexedDB'])Object.defineProperty(c,name,{get:reject});
  for(const name of ['day-analysis','comfort-analysis','agent-port','local-store','source-registry','daily-read','local-service'])
    vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
  function dateAt(offset){return new Date(Date.parse(c.EnergyDayAnalysis.yesterday(now)+'T00:00:00Z')-offset*86400000).toISOString().slice(0,10);}
  function pair(date){return{day:c.EnergyDayAnalysis.exampleForDate(date),referenceDay:c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(date))};}
  const store=storage||{exists:seed>0,meter:METER,enabled,status:enabled?'waiting':'paused',lastAttemptAt:null,lastSuccessAt:null,pairs:new Map(),failClear:false,failEnable:false};
  if(!storage)for(let offset=0;offset<seed;offset++)store.pairs.set(dateAt(offset),clone(pair(dateAt(offset))));
  function snapshot(){
    const empty={state:'absent',enabled:false,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:'never',pairs:[]};
    if(!store.exists)return empty;
    if(store.meter!==meter)return{...empty,state:'different-meter'};
    const allowed=new Set(Array.from({length:30},(_,index)=>dateAt(index)));
    for(const date of store.pairs.keys())if(!allowed.has(date))store.pairs.delete(date);
    const pairs=[...store.pairs.values()].sort((a,b)=>b.day.date.localeCompare(a.day.date)).map(value=>({day:clone(value.day),
      referenceDay:value.referenceDay&&allowed.has(value.referenceDay.date)?clone(value.referenceDay):null}));
    return{...empty,state:'ready',enabled:store.enabled,lastAttemptAt:store.lastAttemptAt,lastSuccessAt:store.lastSuccessAt,status:store.status,pairs};
  }
  const failure=code=>JSON.stringify({ok:false,code});
  const valid=token=>token===session&&!!meter;
  function nativeHistory(type,token,confirmed){
    calls.push({type,confirmed});if(!valid(token))return failure('confirmation-required');
    if(type!=='snapshot'&&confirmed!==true)return failure('confirmation-required');
    if(['enable','pause','store-once'].includes(type)&&store.exists&&store.meter!==meter)return failure('history-mismatch');
    if(type==='enable'){
      if(store.failEnable)return failure('history-schedule-unavailable');store.exists=true;store.meter=meter;store.enabled=true;store.status='waiting';
    }else if(type==='store-once'){
      if(store.failOnce)return failure('history-storage-unavailable');
      if(!store.exists){store.exists=true;store.meter=meter;store.enabled=false;store.status='paused';}
      for(let offset=0;offset<7;offset++)store.pairs.set(dateAt(offset),clone(pair(dateAt(offset))));
    }else if(type==='pause'){if(store.exists){store.enabled=false;store.status='paused';}}
    else if(type==='clear'){
      if(store.failClear)return failure('history-storage-unavailable');store.exists=false;store.enabled=false;store.status='never';store.pairs.clear();store.lastAttemptAt=store.lastSuccessAt=null;
    }
    const value={ok:true,mode:'example',session:token,meterId:meter,history:snapshot()};
    return historyHook?historyHook(value,type):JSON.stringify(value);
  }
  function read(token,date,type){
    calls.push({type,date});if(!valid(token))return failure('confirmation-required');
    const value=pair(date);
    if(store.exists&&store.meter===meter&&store.enabled){store.pairs.set(date,clone(value));store.lastAttemptAt=store.lastSuccessAt=now;store.status='updated';}
    const response={ok:true,mode:'example',session:token,meterId:meter,status:'ready',...value};
    return readHook?readHook(response):JSON.stringify(response);
  }
  const host={
    beginExample(){calls.push({type:'begin'});session=String(++sequence).padStart(32,'0');meter=null;return JSON.stringify({ok:true,mode:'example',session,meters:[{id:METER,label:'Beispiel 1'},{id:OTHER,label:'Beispiel 2'}],status:'select-meter'});},
    confirmExample(token,id,confirmed){calls.push({type:'confirm'});if(token!==session||confirmed!==true||![METER,OTHER].includes(id))return failure('confirmation-required');meter=id;return JSON.stringify({ok:true,mode:'example',session:token,meterId:id,status:'ready'});},
    readYesterdayExample:token=>read(token,dateAt(0),'legacy'),readDayExample:(token,date)=>read(token,date,'day'),
    disconnectExample(token){calls.push({type:'disconnect',session:token});if(token===session){session=null;meter=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
    accessStatusExample(token){calls.push({type:'access-status'});return JSON.stringify({ok:true,mode:'example',session:token,meterId:meter,access:'absent'});},
    saveAccessExample:reject,rotateAccessExample:reject,clearAccessExample:reject,
    historySnapshotExample:token=>nativeHistory('snapshot',token),enableHistoryExample:(token,confirmed)=>nativeHistory('enable',token,confirmed),
    pauseHistoryExample:(token,confirmed)=>nativeHistory('pause',token,confirmed),clearHistoryExample:(token,confirmed)=>nativeHistory('clear',token,confirmed)
  };
  if(storeOnce)host.storeHistoryOnceExample=(token,confirmed)=>nativeHistory('store-once',token,confirmed);
  for(const name of ['apiKey','credentials','readProfile','writeProfile'])Object.defineProperty(host,name,{get:reject});
  vm.runInContext(fs.readFileSync(path.join(root,'android/web/wienernetze-platform.js'),'utf8'),c);
  const api=c.EnergyAndroidWienerNetze.acquire(host,{clock:()=>now});
  const service=c.EnergyLocalService.createDemo({clock:()=>now,registry:c.EnergySourceRegistry.create({}, {runtime:'android'}),
    exampleSource:{readYesterday:async()=>({...await api.readCached(),history:api.history()})},defaultSimpleView:true});
  return{c,api,service,host,calls,store,pair,snapshot,dateAt,forbidden:()=>forbidden,advance(delta){now+=delta;},
    historyHook(value){historyHook=value;},readHook(value){readHook=value;}};
}
async function connect(f,id=METER){await f.api.begin();await f.api.confirm(id,{confirmed:true});}
const count=(f,type)=>f.calls.filter(call=>call.type===type).length;

test('one-off save is a separate confirmed local action with seven paused pairs and no daily job or access request',async()=>{
  const f=fixture();assert.equal(f.api.historyOnceAvailable(),true);assert.equal(count(f,'store-once'),0);
  await assert.rejects(f.api.storeHistoryOnce({confirmed:true}),{code:'session-required'});await connect(f);
  const result=await f.api.storeHistoryOnce({confirmed:true});
  assert.equal(result.history.state,'ready');assert.equal(result.history.enabled,false);assert.equal(result.history.status,'paused');
  assert.equal(result.history.pairs.length,7);assert.equal(result.history.lastAttemptAt,null);assert.equal(result.history.lastSuccessAt,null);
  assert.equal(count(f,'snapshot'),1);assert.equal(count(f,'store-once'),1);assert.equal(count(f,'enable'),0);
  assert.equal(count(f,'pause'),0);assert.equal(count(f,'access-status'),0);assert.equal(count(f,'day'),0);
  assert.equal(f.api.history().length,7);const state=await f.service.example();assert.equal(state.days.length,7);
  assert.equal(state.summary.comparison.status,'available');assert.ok(state.summary.insights.length>0);
  f.api.close();const next=fixture({storage:f.store});await connect(next);
  const retained=await next.api.historySnapshot();assert.equal(retained.history.enabled,false);assert.equal(retained.history.pairs.length,7);
  assert.equal(next.store.lastSuccessAt,null);assert.equal(f.forbidden()+next.forbidden(),0);
});

test('one-off preserves an already approved daily history and its status and timestamps',async()=>{
  const f=fixture({seed:3,enabled:true});f.store.status='offline';f.store.lastAttemptAt=NOW;await connect(f);
  const result=await f.api.storeHistoryOnce({confirmed:true});
  assert.equal(result.history.enabled,true);assert.equal(result.history.status,'offline');
  assert.equal(result.history.lastAttemptAt,NOW);assert.equal(result.history.lastSuccessAt,null);assert.equal(result.history.pairs.length,7);
  assert.equal(count(f,'enable')+count(f,'pause')+count(f,'clear'),0);assert.equal(f.forbidden(),0);
});

test('one-off refuses missing consent, getter inputs and a foreign meter before dispatch',async()=>{
  const f=fixture({seed:3});await connect(f);let getters=0;
  for(const options of [undefined,{}, {confirmed:false},{confirmed:true,apiKey:'PRIVATE'}])await assert.rejects(f.api.storeHistoryOnce(options),{code:'confirmation-required'});
  const options={};Object.defineProperty(options,'confirmed',{get(){getters++;return true;}});
  await assert.rejects(f.api.storeHistoryOnce(options),{code:'confirmation-required'});
  assert.equal(getters,0);assert.equal(count(f,'snapshot')+count(f,'store-once'),0);
  await f.api.confirm(OTHER,{confirmed:true});await assert.rejects(f.api.storeHistoryOnce({confirmed:true}),{code:'history-mismatch'});
  assert.equal(count(f,'store-once'),0);assert.equal(f.store.pairs.size,3);assert.equal(f.store.meter,METER);assert.equal(f.forbidden(),0);
});

test('failed one-off storage and malformed success cannot claim persistence or grant background consent',async()=>{
  const f=fixture();await connect(f);await f.api.readYesterday();f.store.failOnce=true;
  await assert.rejects(f.api.storeHistoryOnce({confirmed:true}),{code:'history-storage-unavailable'});
  assert.equal(f.api.history().length,7);assert.equal(f.api.historyState().history.state,'absent');assert.equal(f.store.exists,false);
  for(const mutate of [p=>{p.history.enabled=true;p.history.status='waiting';},p=>{p.history.lastAttemptAt=NOW;},
    p=>{p.history.status='updated';},
    p=>{p.history.lastAttemptAt=NOW;p.history.lastSuccessAt=NOW;},p=>{p.history.pairs=[];},p=>{p.history.apiKey='PRIVATE';}]){
    const bad=fixture();await connect(bad);bad.historyHook((p,type)=>{if(type==='store-once')mutate(p);return JSON.stringify(p);});
    await assert.rejects(bad.api.storeHistoryOnce({confirmed:true}),{code:'invalid-response'});
    assert.equal(bad.api.historyState().history.state,'absent');assert.equal(bad.api.history().length,0);assert.equal(bad.forbidden(),0);
  }
  assert.equal(f.forbidden(),0);
});

test('closing a one-off lease rejects its late reply while a dispatched atomic paused record may survive',async()=>{
  const f=fixture();await connect(f);
  f.historyHook((p,type)=>{if(type==='store-once')f.api.close();return JSON.stringify(p);});
  await assert.rejects(f.api.storeHistoryOnce({confirmed:true}),{code:'request-cancelled'});
  assert.equal(f.api.historyState(),null);assert.equal(f.api.history().length,0);assert.equal(f.store.enabled,false);assert.equal(f.store.pairs.size,7);
  const next=fixture({storage:f.store});await connect(next);assert.equal((await next.api.historySnapshot()).history.enabled,false);
  assert.equal(f.forbidden()+next.forbidden(),0);
});

test('legacy history support stays available without silently substituting daily enablement for one-off save',async()=>{
  const f=fixture({storeOnce:false});await connect(f);assert.equal(f.api.historyAvailable(),true);assert.equal(f.api.historyOnceAvailable(),false);
  await assert.rejects(f.api.storeHistoryOnce({confirmed:true}),{code:'unavailable'});
  assert.equal((await f.api.historySnapshot()).history.state,'absent');assert.equal(count(f,'enable')+count(f,'store-once'),0);assert.equal(f.forbidden(),0);
});

test('history is opt-in and enable refetches seven earlier RAM-only successes before persisting them',async()=>{
  const f=fixture();assert.equal(f.api.historyAvailable(),true);assert.deepEqual(f.calls,[]);await assert.rejects(f.api.historySnapshot(),{code:'session-required'});
  await connect(f);assert.equal(count(f,'snapshot'),0);assert.equal((await f.api.historySnapshot()).history.state,'absent');
  await f.api.readYesterday();assert.equal(count(f,'day'),7);assert.equal(f.store.exists,false);assert.equal(f.store.pairs.size,0);
  assert.equal((await f.api.enableHistory({confirmed:true})).history.enabled,true);await f.api.readYesterday();
  assert.equal(count(f,'day'),14);assert.equal(f.store.pairs.size,7);assert.equal(f.api.historyState().history.lastSuccessAt,NOW);
  assert.equal(f.api.history().length,7);assert.equal(f.forbidden(),0);
});

test('thirty retained primary days and nullable old references reach selection and the local agent without foreign fallback',async()=>{
  const f=fixture({seed:30});await connect(f);const result=await f.api.historySnapshot();assert.equal(result.history.pairs.length,30);
  assert.ok(Buffer.byteLength(JSON.stringify(result))>400000);assert.equal(f.api.history().length,30);
  const union=new Set(f.api.history().flatMap(pair=>[pair.day.date,...(pair.referenceDay?[pair.referenceDay.date]:[])]));assert.equal(union.size,30);
  const state=await f.service.example();assert.equal(state.days.length,30);assert.equal(state.summary.comparison.status,'available');
  const oldest=state.days.at(-1),selected=f.service.selectDay(oldest);assert.equal(selected.selectedDay.date,oldest);
  assert.equal(selected.summary.comparison.status,'missing-reference');assert.ok(selected.summary.insights.some(item=>item.text.includes('fehlt')));
  const cached=await f.api.readCached();Reflect.set(cached.day.intervals[0],'kwh',9000);assert.notEqual((await f.api.readCached()).day.intervals[0].kwh,9000);
  f.advance(86400000);assert.equal(f.api.history().length,29);f.advance(30*86400000);assert.equal(f.api.hasDay(),false);assert.equal(f.api.history().length,0);assert.equal(f.forbidden(),0);
});

test('paused histories stay readable and closing or replacing a UI lease never pauses the native background consent',async()=>{
  const f=fixture({seed:30,enabled:true});await connect(f);await f.api.historySnapshot();f.api.close();
  assert.equal(f.store.enabled,true);assert.equal(count(f,'pause'),0);assert.equal(count(f,'disconnect'),1);
  const next=fixture({storage:f.store});await connect(next);assert.equal(count(next,'snapshot'),0);
  assert.equal((await next.api.historySnapshot()).history.enabled,true);assert.equal(next.api.history().length,30);
  const paused=await next.api.pauseHistory({confirmed:true});assert.equal(paused.history.enabled,false);assert.equal(next.store.pairs.size,30);
  assert.equal(next.api.history().length,30);assert.equal(next.forbidden(),0);
});

test('consent, mismatch and failed clear do not mutate history, vault or household data',async()=>{
  const f=fixture({seed:30,enabled:true});await connect(f);await f.api.historySnapshot();let getters=0;
  for(const action of ['enableHistory','pauseHistory','clearHistory'])for(const options of [undefined,{}, {confirmed:false},{confirmed:true,apiKey:'PRIVATE'}])await assert.rejects(f.api[action](options),{code:'confirmation-required'});
  const options={};Object.defineProperty(options,'confirmed',{get(){getters++;return true;}});await assert.rejects(f.api.clearHistory(options));assert.equal(getters,0);
  f.store.failClear=true;await assert.rejects(f.api.clearHistory({confirmed:true}),{code:'history-storage-unavailable'});
  assert.equal(f.api.history().length,30);assert.equal(f.store.enabled,true);assert.equal(f.api.historyState().history.enabled,true);
  f.store.failClear=false;await f.api.clearHistory({confirmed:true});assert.equal(f.api.history().length,0);assert.equal(f.store.pairs.size,0);assert.equal(f.store.enabled,false);
  await f.api.enableHistory({confirmed:true});await f.api.readYesterday();assert.equal(f.store.pairs.size,7);
  await f.api.confirm(OTHER,{confirmed:true});const different=await f.api.historySnapshot();
  assert.deepEqual(clone(different.history),{state:'different-meter',enabled:false,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:'never',pairs:[]});
  assert.equal(f.api.history().length,0);await assert.rejects(f.api.enableHistory({confirmed:true}),{code:'history-mismatch'});
  assert.equal(f.forbidden(),0);
});

test('a scheduler failure cannot claim enablement or erase the earlier RAM example',async()=>{
  const f=fixture();await connect(f);await f.api.historySnapshot();await f.api.readYesterday();f.store.failEnable=true;
  await assert.rejects(f.api.enableHistory({confirmed:true}),{code:'history-schedule-unavailable'});
  assert.equal(f.store.enabled,false);assert.equal(f.api.history().length,7);assert.equal(f.api.historyState().history.state,'absent');assert.equal(f.forbidden(),0);
});

test('pause and clear can cancel an active native date read without late publication or a new implicit read',async()=>{
  for(const action of ['pauseHistory','clearHistory']){
    const f=fixture({seed:3,enabled:true});await connect(f);await f.api.historySnapshot();let operation;
    f.readHook(value=>{if(!operation){operation=f.api[action]({confirmed:true});operation.catch(()=>{});}return JSON.stringify(value);});
    await assert.rejects(f.api.readYesterday(),{code:'request-cancelled'});await operation;assert.equal(count(f,'day'),1);
    assert.equal(f.store.enabled,false);if(action==='clearHistory'){assert.equal(f.store.pairs.size,0);assert.equal(f.api.history().length,0);}
    assert.equal(f.forbidden(),0);
  }
});

test('history replies reject stale/foreign measurements, extra fields, duplicate dates and malformed metadata before changing RAM',async()=>{
  const mutations=[p=>{p.meterId=OTHER;},p=>{p.session='f'.repeat(32);},p=>{p.key='PRIVATE';},p=>{p.history.apiKey='PRIVATE';},
    p=>{p.history.enabled='true';},p=>{p.history.retentionDays=31;},p=>{p.history.status='PRIVATE';},p=>{p.history.lastAttemptAt=-1;},
    p=>{p.history.pairs.push(p.history.pairs[0]);},p=>{p.history.pairs[0].day.demo=false;},p=>{p.history.pairs[0].day.intervals[0].credential='PRIVATE';},
    p=>{p.history.pairs[0].day.intervals=Array(101).fill(p.history.pairs[0].day.intervals[0]);},p=>{p.history.state='different-meter';},
    p=>{p.history.state='absent';},p=>{p.history.pairs[0].referenceDay=p.history.pairs.at(-1).day;},p=>{p.history.pairs[0].referenceDay.intervals[0].kwh+=0.01;},
    p=>{p.history.pairs.at(-1).referenceDay=clone(p.history.pairs[0].referenceDay);}];
  for(const mutate of mutations){const f=fixture({seed:30});await connect(f);f.historyHook(p=>{mutate(p);return JSON.stringify(p);});
    await assert.rejects(f.api.historySnapshot(),{code:'invalid-response'});assert.equal(f.api.history().length,0);assert.equal(f.forbidden(),0);}
  const f=fixture();await connect(f);f.historyHook(()=> 'x'.repeat(2*1024*1024+1));await assert.rejects(f.api.historySnapshot(),{code:'invalid-response'});
});

test('history supports both Vienna DST dates, and cached copies never retain references outside the common 30-day window',async()=>{
  for(const [instant,count] of [['2026-03-30T12:00:00Z',92],['2026-10-26T12:00:00Z',100]]){
    const f=fixture({time:Date.parse(instant),seed:30});await connect(f);await f.api.historySnapshot();const state=await f.service.example();
    assert.equal(state.summary.expectedIntervals,count);assert.equal(state.summary.comparison.status,'different-duration');
    assert.equal(f.api.history().filter(pair=>pair.referenceDay===null).length,7);assert.equal(f.forbidden(),0);
  }
});

test('service accepts exactly thirty bounded actual dates and rejects an expired reference rather than borrowing another day',async()=>{
  const f=fixture({seed:30});await connect(f);await f.api.historySnapshot();const state=await f.service.example();
  assert.equal(state.demoDays.length,30);assert.equal(f.service.selectDay(state.days.at(-1)).summary.comparison.status,'missing-reference');
  const source={...await f.api.readCached(),history:f.api.history()};source.history.at(-1).referenceDay=f.pair(source.history.at(-1).day.date).referenceDay;
  const other=f.c.EnergyLocalService.createDemo({clock:()=>NOW,registry:f.c.EnergySourceRegistry.create({}, {runtime:'android'}),exampleSource:{readYesterday:()=>source}});
  await assert.rejects(other.example(),{code:'unexpected-response'});assert.equal(other.snapshot().selectedDay,null);assert.equal(f.forbidden(),0);
});
