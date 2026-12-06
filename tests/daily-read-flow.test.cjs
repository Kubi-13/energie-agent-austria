/* Genuine arithmetic/agent flow, with an in-memory example adapter and every
 * transport/storage surface disabled. This is not a real provider/device test. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const NOW=Date.parse('2026-12-05T12:00:00Z');
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
function flow({time=NOW,maxCatchUpDays=7,readDay,onDay}={}){
  let now=time,reads=[],networkAttempts=0,storageAttempts=0,callbacks=0;
  const days=new Map(),reports=new Map(),signals=[];
  const forbiddenNetwork=()=>{networkAttempts++;throw Error('Network disabled for example-only rehearsal');};
  const forbiddenStorage=()=>{storageAttempts++;throw Error('No native or browser profile storage in this rehearsal');};
  const c=vm.createContext({Date,Intl,AbortController,fetch:forbiddenNetwork,XMLHttpRequest:forbiddenNetwork,
    WebSocket:forbiddenNetwork,EventSource:forbiddenNetwork,
    setTimeout(){assert.fail('The coordinator must not create timers');},setInterval(){assert.fail('The coordinator must not create timers');}});
  for(const name of ['localStorage','sessionStorage','indexedDB','EnergyNativeProfile','Android'])
    Object.defineProperty(c,name,{get:forbiddenStorage});
  for(const name of ['day-analysis','agent-port','daily-read'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  function commit(day,{signal}){
    if(signal.aborted)return;
    // Test-owned volatile state only. Upsert makes a later complete answer replace
    // its partial predecessor; no persistent household profile exists here.
    days.set(day.date,day);
    for(const date of [...days.keys()].sort().slice(0,Math.max(0,days.size-7)))days.delete(date);
    const report=c.EnergyAgentPort.local(day,{enabled:true,priceCt:25});
    reports.set(day.date,report);
    for(const date of [...reports.keys()])if(!days.has(date))reports.delete(date);
  }
  const api=c.EnergyDailyRead.create({clock:()=>now,maxCatchUpDays,minRetryMs:1000,maxRetryMs:4000,
    readDay:(date,options)=>{reads.push(date);signals.push(options.signal);return readDay?readDay(date,options,c):c.EnergyDayAnalysis.exampleForDate(date);},
    onDay:(day,options)=>{callbacks++;return onDay?onDay(day,options,{c,commit}):commit(day,options);}});
  return{c,api,reads,days,reports,signals,commit,get callbacks(){return callbacks;},get networkAttempts(){return networkAttempts;},
    get storageAttempts(){return storageAttempts;},advance(delta){now+=delta;},setTime(value){now=value;}};
}
const start=f=>f.api.start({sourceId:'example',confirmed:true});

test('confirmed example read reaches genuine local agent arithmetic with all transport and profile storage disabled',async()=>{
  const f=flow();await f.api.tick({online:true});assert.equal(f.reads.length,0);
  start(f);await f.api.tick({online:false});assert.equal(f.reads.length,0);
  // online is only an explicit connectivity hint. The injected example adapter
  // is deliberately usable without any network transport or account.
  await f.api.tick({online:true});assert.equal(f.days.size,7);assert.equal(f.api.snapshot().count,7);
  const day=f.days.get('2026-12-04'),report=f.reports.get(day.date);
  assert.equal(report.totalKwh,day.intervals.reduce((sum,row)=>sum+row.kwh,0));
  assert.ok(Math.abs(report.totalKwh-7.56)<1e-10);assert.ok(Math.abs(report.estimatedCostEur-1.89)<1e-10);
  assert.equal(report.complete,true);assert.equal(report.slots.length,96);assert.equal(report.comparison.status,'missing-reference');
  assert.ok(report.insights.some(item=>item.title==='Der Tag ist vollständig'));
  assert.equal(f.c.EnergyAgentPort.local(day,{enabled:false}).insights.length,0);
  assert.equal(f.c.EnergyAgentPort.createExternal().available,false);
  assert.equal(f.networkAttempts,0);assert.equal(f.storageAttempts,0);
  assert.deepEqual(Object.keys(f.api.snapshot()),['status','dates','count','nextAttemptAt']);
  assert.doesNotMatch(JSON.stringify(f.api.snapshot()),/intervals|kwh|price|meter|secret|contract/i);
});

test('later intervals upsert one stored day, while missing intervals and absent retries never become fabricated zeros',async()=>{
  let mode='partial';
  const f=flow({maxCatchUpDays:1,readDay:(date,_options,c)=>{
    if(mode==='null')return null;
    const day=c.EnergyDayAnalysis.exampleForDate(date);
    if(mode==='partial'){day.intervals.splice(8,2);day.receivedIntervals-=2;day.missingIntervals+=2;day.complete=false;}
    if(mode==='empty'){day.intervals=[];day.receivedIntervals=0;day.missingIntervals=96;day.complete=false;}
    return day;
  }});
  start(f);await f.api.tick({online:true});const first=f.days.get('2026-12-04');
  assert.equal(f.days.size,1);assert.equal(f.callbacks,1);assert.equal(f.api.snapshot().count,0);
  assert.equal(f.reports.get(first.date).slots[8].kwh,null);assert.equal(f.reports.get(first.date).slots[9].kwh,null);
  assert.equal(f.reports.get(first.date).complete,false);assert.ok(f.reports.get(first.date).insights.some(i=>i.title==='Es fehlen noch Werte'));
  f.advance(1000);await f.api.tick({online:true});assert.equal(f.callbacks,1);
  mode='null';f.advance(1000);await f.api.tick({online:true});assert.equal(f.days.get(first.date),first);
  mode='empty';f.advance(1000);await f.api.tick({online:true});assert.equal(f.days.get(first.date),first);assert.equal(f.callbacks,1);
  mode='full';f.advance(2000);await f.api.tick({online:true});
  assert.equal(f.days.size,1);assert.equal(f.callbacks,2);assert.equal(f.api.snapshot().count,1);
  assert.equal(f.reports.get(first.date).slots[8].kwh,f.days.get(first.date).intervals[8].kwh);
  assert.equal(f.reports.get(first.date).slots.filter(slot=>slot.kwh===null).length,0);
  assert.equal(f.reports.get(first.date).complete,true);assert.equal(f.networkAttempts,0);assert.equal(f.storageAttempts,0);
});

test('thirty days offline cause only seven recent calendar reads and keep the volatile example history bounded',async()=>{
  const f=flow();start(f);await f.api.tick({online:true});assert.equal(f.days.size,7);
  await f.api.tick({online:false});f.advance(30*86400000);await f.api.tick({online:false});assert.equal(f.reads.length,7);
  await f.api.tick({online:true});assert.equal(f.reads.length,14);assert.equal(f.days.size,7);assert.equal(f.reports.size,7);
  assert.equal(f.api.snapshot().count,7);assert.deepEqual([...f.days.keys()].sort(),[
    '2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
  assert.equal(f.networkAttempts,0);assert.equal(f.storageAttempts,0);
});

test('real local day validation and agent preserve 23-hour and 25-hour Vienna days',async()=>{
  for(const [now,date,expected] of [['2026-03-29T22:30:00Z','2026-03-29',92],['2026-10-25T23:30:00Z','2026-10-25',100]]){
    const f=flow({time:Date.parse(now),maxCatchUpDays:1});start(f);await f.api.tick({online:true});
    const day=f.days.get(date),report=f.reports.get(date);assert.ok(day);assert.equal(day.expectedIntervals,expected);
    assert.equal(report.slots.length,expected);assert.equal(report.end-report.start,expected*15*60000);
    assert.equal(report.missingIntervals,0);assert.equal(report.totalKwh,day.intervals.reduce((sum,row)=>sum+row.kwh,0));
    const reference=f.c.EnergyDayAnalysis.exampleForDate(f.c.EnergyDayAnalysis.previousWeekDate(date));
    assert.equal(f.c.EnergyAgentPort.local(day,{referenceDay:reference}).comparison.status,'different-duration');
    assert.equal(f.networkAttempts,0);assert.equal(f.storageAttempts,0);
  }
});

test('an aborted or replaced session cannot publish a late example response or overlap physical reads',async()=>{
  for(const cancel of ['offline','stop','replace']){
    const old=deferred();let count=0;
    const f=flow({maxCatchUpDays:1,readDay:(date,_options,c)=>++count===1?old.promise:c.EnergyDayAnalysis.exampleForDate(date)});
    start(f);const pending=f.api.tick({online:true});assert.equal(f.reads.length,1);
    if(cancel==='offline')await f.api.tick({online:false});else if(cancel==='stop')f.api.stop();else start(f);
    assert.equal(f.signals[0].aborted,true);await f.api.tick({online:true});assert.equal(f.reads.length,1);
    old.resolve(f.c.EnergyDayAnalysis.exampleForDate('2026-12-04'));await pending;
    assert.equal(f.days.size,0);assert.equal(f.callbacks,0);assert.equal(f.api.snapshot().count,0);
    if(cancel==='stop')start(f);
    await f.api.tick({online:true});assert.equal(f.reads.length,2);assert.equal(f.days.size,1);
    assert.equal(f.networkAttempts,0);assert.equal(f.storageAttempts,0);
  }
});

test('a callback must acknowledge success before completion; cancellation is available to an asynchronous sink',async()=>{
  const ready=deferred();let first=true;
  const f=flow({maxCatchUpDays:1,onDay:async(day,options,{commit})=>{
    if(first){first=false;await ready.promise;if(options.signal.aborted)return;throw Error('Rejected before volatile commit');}
    commit(day,options);
  }});
  start(f);const reading=f.api.tick({online:true});await Promise.resolve();await Promise.resolve();
  assert.equal(f.api.snapshot().count,0);assert.equal(f.days.size,0);ready.resolve();await reading;
  assert.equal(f.api.snapshot().count,0);assert.equal(f.api.snapshot().status,'waiting');assert.equal(f.days.size,0);
  f.advance(1000);await f.api.tick({online:true});assert.equal(f.days.size,1);assert.equal(f.api.snapshot().count,1);
  const finish=deferred(),g=flow({maxCatchUpDays:1,onDay:async(day,options,{commit})=>{await finish.promise;commit(day,options);}});
  start(g);const pending=g.api.tick({online:true});await Promise.resolve();await Promise.resolve();
  g.api.stop();finish.resolve();await pending;assert.equal(g.days.size,0);assert.equal(g.api.snapshot().count,0);
  assert.equal(g.api.snapshot().status,'stopped');assert.equal(g.networkAttempts,0);assert.equal(g.storageAttempts,0);
});
