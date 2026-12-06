/* Canonical NÖ example boundary only. No provider format, network, real keys or stores. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-06T12:00:00Z'),NOE='AT9999980000000000000000000000001',WN='AT0010001010012345678901234567890';
const clone=value=>JSON.parse(JSON.stringify(value));
function fixture({time=NOW,seed=null}={}){
  let forbidden=0,sequence=0,session=null,selected=null,exists=!!seed,enabled=false,saved=seed?clone(seed):[],hook=null;
  const calls=[],cache=new Map(),reject=()=>{forbidden++;assert.fail('Private stores and provider APIs are outside this fixture');};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[time]));}static now(){return time;}}
  const c=vm.createContext({Date:Clock,Intl,AbortController,fetch:reject,XMLHttpRequest:reject,WebSocket:reject});
  for(const name of ['localStorage','sessionStorage','indexedDB','HouseholdHost','EnergyAndroidHost','InvoiceSetupHost','WienerNetzeHost'])Object.defineProperty(c,name,{get:reject});
  for(const name of ['day-analysis','daily-read','example-scenarios'])vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
  function pair(date){const day=c.EnergyDayAnalysis.exampleForDate(date),referenceDay=c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(date));for(const current of [day,referenceDay])for(const row of current.intervals)row.kwh=.25;return{day,referenceDay};}
  const fail=code=>JSON.stringify({ok:false,code});
  const meta=()=>({state:exists?'ready':'absent',enabled,retentionDays:30,lastAttemptAt:null,lastSuccessAt:null,status:exists?enabled?'waiting':'paused':'never',pairs:exists?saved:[]});
  function history(name,owner,confirmed){calls.push(name);if(owner!==session||!selected)return fail('confirmation-required');if(name!=='history-status'&&confirmed!==true)return fail('confirmation-required');
    if(name==='history-once'&&!exists){exists=true;saved=clone([...cache.values()]);enabled=false;}
    if(name==='history-enable'){exists=true;saved=clone([...cache.values()]);enabled=true;}
    if(name==='history-pause')enabled=false;
    if(name==='history-clear'){exists=false;enabled=false;saved=[];}
    return JSON.stringify({ok:true,mode:'example',session:owner,meterId:selected,history:meta()});}
  function read(owner,date){calls.push('day');if(owner!==session||!selected)return fail('confirmation-required');const current=saved.find(item=>item.day.date===date)||pair(date);cache.set(date,clone(current));const value={ok:true,mode:'example',session:owner,meterId:selected,status:'ready',...clone(current)};return JSON.stringify(hook?hook(value):value);}
  const host={
    beginExample(){calls.push('begin');session=String(++sequence).padStart(32,'0');selected=null;return JSON.stringify({ok:true,mode:'example',session,meters:[{id:NOE,label:'Beispielzähler NÖ'}],status:'select-meter'});},
    confirmExample(owner,meter,confirmed){calls.push('confirm');if(owner!==session||meter!==NOE||confirmed!==true)return fail('confirmation-required');selected=meter;return JSON.stringify({ok:true,mode:'example',session:owner,meterId:meter,status:'ready'});},
    readYesterdayExample:owner=>read(owner,c.EnergyDayAnalysis.yesterday(time)),readDayExample:read,
    disconnectExample(owner){calls.push('disconnect');if(owner===session){session=null;selected=null;}return JSON.stringify({ok:true,mode:'example',status:'disconnected'});},
    historySnapshotExample:owner=>history('history-status',owner),storeHistoryOnceExample:(owner,confirmed)=>history('history-once',owner,confirmed),enableHistoryExample:(owner,confirmed)=>history('history-enable',owner,confirmed),pauseHistoryExample:(owner,confirmed)=>history('history-pause',owner,confirmed),clearHistoryExample:(owner,confirmed)=>history('history-clear',owner,confirmed)
  };
  c.NoeExampleHost=host;vm.runInContext(fs.readFileSync(path.join(root,'android/web/example-platform.js'),'utf8'),c);
  const api=c.EnergyAndroidExampleMeter.acquire('netz-noe',{clock:()=>time});
  return{c,api,host,calls,pair,forbidden:()=>forbidden,saved:()=>clone(saved),enabled:()=>enabled,readHook:value=>{hook=value;},setTime(value){time=value;}};
}
async function connected(f){await f.api.begin();await f.api.confirm(NOE,{confirmed:true});}

test('NÖ canonical port is lazy, bound to its exact fake point, and has no access-vault capability',async()=>{
  const f=fixture();assert.deepEqual(f.calls,[]);assert.equal(f.api.profileId,'netz-noe');assert.equal(f.api.accessAvailable(),false);assert.equal(f.api.saveAccess,undefined);
  await assert.rejects(f.api.readYesterday(),e=>e.code==='session-required');
  const list=await f.api.begin();assert.deepEqual(clone(list.meters.map(item=>item.id)),[NOE]);
  await assert.rejects(f.api.confirm(WN,{confirmed:true}),e=>e.code==='invalid-request');
  await assert.rejects(f.api.confirm(NOE,{confirmed:false}),e=>e.code==='confirmation-required');
  await f.api.confirm(NOE,{confirmed:true});await f.api.readYesterday();
  assert.equal(f.api.history().length,7);assert.equal(f.calls.filter(name=>name==='day').length,7);
  assert.equal(f.forbidden(),0);f.api.close();
});

test('NÖ one-time storage and history reopening preserve values without enabling a job or touching Wiener storage',async()=>{
  const f=fixture();await connected(f);await f.api.readYesterday();
  const result=await f.api.storeHistoryOnce({confirmed:true});assert.equal(result.history.pairs.length,7);assert.equal(result.history.enabled,false);assert.equal(f.enabled(),false);
  const data=f.saved();data[0].day.intervals[0].quality='provisional';data[0].day.intervals[0].kwh=.731;
  f.api.close();const reopened=fixture({seed:data});await connected(reopened);await reopened.api.historySnapshot();
  assert.equal(reopened.api.history().length,7);assert.equal((await reopened.api.readCached()).day.intervals[0].kwh,.731);assert.equal((await reopened.api.readCached()).day.intervals[0].quality,'provisional');
  assert.equal(reopened.enabled(),false);assert.equal(reopened.forbidden(),0);reopened.api.close();
});

test('NÖ daily toggle, pause and clear use only its explicit native example methods',async()=>{
  const f=fixture();await connected(f);await f.api.readYesterday();await f.api.enableHistory({confirmed:true});assert.equal(f.enabled(),true);
  await f.api.pauseHistory({confirmed:true});assert.equal(f.enabled(),false);assert.equal(f.saved().length,7);
  await f.api.clearHistory({confirmed:true});assert.equal(f.saved().length,0);assert.equal(f.api.hasDay(),false);assert.equal(f.forbidden(),0);f.api.close();
});

test('NÖ rejects a foreign point, raw quality, wrong date and non-example response before caching',async()=>{
  for(const patch of [value=>({...value,meterId:WN}),value=>({...value,mode:'provider'}),value=>{value.day.demo=false;return value;},value=>{value.day.intervals[0].quality='L2';return value;},value=>{value.day.date='2026-01-01';return value;}]){
    const f=fixture();f.readHook(patch);await connected(f);await assert.rejects(f.api.readYesterday());assert.equal(f.api.hasDay(),false);assert.equal(f.forbidden(),0);f.api.close();
  }
});

test('NÖ spring and autumn days keep 92 and 100 true quarter-hours',async()=>{
  for(const [stamp,expected] of [['2026-03-30T12:00:00Z',92],['2026-10-26T12:00:00Z',100]]){
    const f=fixture({time:Date.parse(stamp)});await connected(f);const result=await f.api.readYesterday();assert.equal(result.day.expectedIntervals,expected);assert.equal(result.day.intervals.length,expected);f.api.close();
  }
});

test('invalid scenario and option getters fail without executing code or closing an existing connection',async()=>{
  const f=fixture();await connected(f);let getters=0;
  for(const [profile,config] of [['other',{}],['netz-noe',{url:'https://invalid.example'}],['netz-noe',Object.defineProperty({},'host',{get(){getters++;return f.host;}})]])assert.throws(()=>f.c.EnergyAndroidExampleMeter.acquire(profile,config));
  assert.equal(getters,0);await f.api.readYesterday();assert.equal(f.api.hasDay(),true);assert.equal(f.forbidden(),0);f.api.close();
});

test('a replaced NÖ owner revokes the exact old nonce and never publishes its reentrant begin reply',async()=>{
  const f=fixture();let replacement;
  const original=f.host.beginExample;
  f.host.beginExample=function(){const value=original();replacement=f.c.EnergyAndroidExampleMeter.acquire('netz-noe',{host:f.host});return value;};
  const stale=f.c.EnergyAndroidExampleMeter.acquire('netz-noe',{host:f.host});
  await assert.rejects(stale.begin(),e=>e.code==='request-cancelled');assert.equal(stale.hasDay(),false);assert.ok(f.calls.includes('disconnect'));replacement.close();
});

test('the facade delegates the Wiener default to the unchanged legacy port and closes NÖ scope',async()=>{
  const f=fixture();await connected(f);let closes=0;
  f.c.EnergyAndroidWienerNetze={acquire(host,opts){assert.equal(host,'explicit-WN-fixture');assert.equal(typeof opts.clock,'function');return{close(){closes++;},hasDay:()=>false};}};
  const wn=f.c.EnergyAndroidExampleMeter.acquire('wienernetze',{host:'explicit-WN-fixture'});assert.equal(wn.profileId,'wienernetze');assert.equal(f.api.hasDay(),false);
  await assert.rejects(f.api.readCached(),e=>e.code==='request-cancelled');assert.equal(f.forbidden(),0);wn.close();assert.equal(closes,1);
});
