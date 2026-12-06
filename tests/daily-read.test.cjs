/* Pure clock/adapter coordinator tests; no transport, persistence or device claims. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const NOW=Date.parse('2026-12-05T12:00:00Z');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
function environment({time=NOW,readDay,onDay,maxCatchUpDays=7,minRetryMs=1000,maxRetryMs=4000}={}){
  let now=time,reads=[],deliveries=[],signals=[];
  const c=vm.createContext({Date,Intl,AbortController,
    fetch(){assert.fail('No network is available in this coordinator');},
    setTimeout(){assert.fail('No timer may be started');},setInterval(){assert.fail('No timer may be started');},
    localStorage:new Proxy({},{get(){assert.fail('No storage access');}})});
  for(const name of ['day-analysis','daily-read'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  const api=c.EnergyDailyRead.create({clock:()=>now,maxCatchUpDays,minRetryMs,maxRetryMs,
    readDay:(date,options)=>{reads.push(date);signals.push(options.signal);return readDay?readDay(date,options,c):c.EnergyDayAnalysis.exampleForDate(date);},
    onDay:(day,options)=>{deliveries.push(day);return onDay?.(day,options,c);}});
  return{c,api,reads,deliveries,signals,setTime(value){now=value;},advance(value){now+=value;}};
}
function plain(value){return JSON.parse(JSON.stringify(value));}
test('complete L3 to L2 to measured corrections with identical kWh are delivered once each and then stop retrying',async()=>{
  let quality='provisional';
  const e=environment({maxCatchUpDays:1,readDay:(date,_o,c)=>{const d=c.EnergyDayAnalysis.exampleForDate(date);for(const row of d.intervals)row.quality=quality;return d;}});
  e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});
  assert.equal(e.deliveries.length,1);assert.equal(e.api.snapshot().count,0);assert.equal(e.api.snapshot().status,'partial');
  e.advance(1000);await e.api.tick({online:true});assert.equal(e.deliveries.length,1,'Identical unconfirmed data must not be redelivered');
  quality='substitute';e.advance(1000);await e.api.tick({online:true});assert.equal(e.deliveries.length,2);assert.equal(e.api.snapshot().count,0);
  quality='measured';e.advance(1000);await e.api.tick({online:true});assert.equal(e.deliveries.length,3);assert.equal(e.api.snapshot().count,1);assert.equal(e.api.snapshot().status,'current');
  assert.deepEqual(e.deliveries.map(d=>d.intervals[0].quality),['provisional','substitute','measured']);
  assert.equal(new Set(e.deliveries.map(d=>d.intervals.reduce((sum,row)=>sum+row.kwh,0))).size,1,'Only quality changed');
  e.advance(1000);await e.api.tick({online:true});assert.equal(e.reads.length,4);assert.equal(e.deliveries.length,3);
});
test('only an explicitly confirmed example session can start and no start or snapshot performs a read',async()=>{
  const e=environment();assert.deepEqual(plain(e.api.snapshot()),{status:'stopped',dates:[],count:0,nextAttemptAt:null});
  await e.api.tick({online:true});assert.equal(e.reads.length,0);
  for(const options of [{sourceId:'example',confirmed:false},{sourceId:'wienernetze.experimentalapi',confirmed:true},
    {sourceId:'example',confirmed:true,meterId:'AT0010001010012345678901234567890'},{sourceId:'example',confirmed:true,apiKey:'private'},
    {sourceId:'example',confirmed:true,meterId:''}])assert.throws(()=>e.api.start(options));
  e.api.start({sourceId:'example',confirmed:true,meterId:null});assert.equal(e.reads.length,0);assert.equal(e.api.snapshot().status,'ready');
  await e.api.tick();assert.equal(e.reads.length,0);assert.equal(e.api.snapshot().status,'offline');
  await assert.rejects(e.api.tick({online:'true'}));assert.equal(e.reads.length,0);
});
test('daily success is bounded, read once per completed calendar date and snapshots expose metadata only',async()=>{
  const e=environment();e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});
  assert.equal(e.reads.length,7);assert.equal(new Set(e.reads).size,7);assert.equal(e.reads[0],'2026-12-04');
  assert.equal(e.deliveries.length,7);assert.equal(e.api.snapshot().status,'current');assert.equal(e.api.snapshot().count,7);
  assert.deepEqual(Object.keys(e.api.snapshot()),['status','dates','count','nextAttemptAt']);
  const snapshot=e.api.snapshot();assert.equal(Object.isFrozen(snapshot),true);assert.equal(Object.isFrozen(snapshot.dates),true);
  await e.api.tick({online:true});assert.equal(e.reads.length,7);
  assert.equal(e.api.snapshot().nextAttemptAt,Date.parse('2026-12-05T23:00:00Z'));
  e.advance(30*86400000);await e.api.tick({online:true});
  assert.equal(e.reads.length,14);assert.deepEqual(e.reads.slice(7),['2027-01-03','2027-01-02','2027-01-01','2026-12-31','2026-12-30','2026-12-29','2026-12-28']);
  assert.equal(e.api.snapshot().count,7);assert.equal(e.deliveries.length,14);
});
test('offline cancels the current request and the physical single-read gate survives stop and new start',async()=>{
  const pending=deferred();let count=0;
  const e=environment({maxCatchUpDays:1,readDay:(date,_options,c)=>++count===1?pending.promise:c.EnergyDayAnalysis.exampleForDate(date)});
  e.api.start({sourceId:'example',confirmed:true});const first=e.api.tick({online:true});
  assert.equal(e.reads.length,1);await e.api.tick({online:true});assert.equal(e.reads.length,1);
  await e.api.tick({online:false});assert.equal(e.signals[0].aborted,true);assert.equal(e.api.snapshot().status,'offline');
  e.api.stop();e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(e.reads.length,1);
  pending.resolve(e.c.EnergyDayAnalysis.exampleForDate('2026-12-04'));await first;assert.equal(e.deliveries.length,0);
  await e.api.tick({online:true});assert.equal(e.deliveries.length,1);assert.equal(e.reads.length,2);
});
test('null and empty days stay absent, retry with capped backoff and never fabricate a zero day',async()=>{
  const e=environment({maxCatchUpDays:1,readDay:(date,_options,c)=>{
    if(e.reads.length<3)return null;
    const day=c.EnergyDayAnalysis.exampleForDate(date);day.intervals=[];day.receivedIntervals=0;day.missingIntervals=96;day.complete=false;return day;
  }});
  e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(e.api.snapshot().nextAttemptAt,NOW+1000);
  await e.api.tick({online:true});assert.equal(e.reads.length,1);
  e.advance(1000);await e.api.tick({online:true});assert.equal(e.api.snapshot().nextAttemptAt,NOW+3000);
  e.advance(2000);await e.api.tick({online:true});assert.equal(e.api.snapshot().nextAttemptAt,NOW+7000);
  e.advance(4000);await e.api.tick({online:true});assert.equal(e.api.snapshot().nextAttemptAt,NOW+11000);
  assert.equal(e.deliveries.length,0);assert.equal(e.api.snapshot().count,0);
});
test('strict output copies reject extras, getters, oversized rows and invalid provenance before delivery',async()=>{
  for(const mutate of [day=>{day.demo=false;},day=>{day.meterId='AT0010001010012345678901234567890';},day=>{day.credentials='private';},
    day=>{day.intervals=Array(101).fill(day.intervals[0]);},day=>{day.intervals[0].rawResponse='private';},
    day=>{day.intervals[0].kwh=NaN;},day=>{day.date='2026-12-03';},day=>{day.complete=false;}]){
    const e=environment({maxCatchUpDays:1,readDay:(date,_o,c)=>{const day=c.EnergyDayAnalysis.exampleForDate(date);mutate(day);return day;}});
    e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(e.deliveries.length,0);assert.equal(e.api.snapshot().status,'waiting');
  }
  let getterCalls=0;
  const e=environment({maxCatchUpDays:1,readDay:(date,_o,c)=>{const day=c.EnergyDayAnalysis.exampleForDate(date);Object.defineProperty(day,'then',{get(){getterCalls++;throw Error('private');}});return day;}});
  e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(getterCalls,0);assert.equal(e.deliveries.length,0);
  const value=environment({maxCatchUpDays:1});value.api.start({sourceId:'example',confirmed:true});await value.api.tick({online:true});
  const received=value.deliveries[0];assert.equal(Object.isFrozen(received),true);assert.equal(Object.isFrozen(received.intervals),true);assert.equal(Object.isFrozen(received.intervals[0]),true);
});
test('partial days can progress to complete without duplicate partial callbacks or zero-filled gaps',async()=>{
  let complete=false;
  const e=environment({maxCatchUpDays:1,readDay:(date,_o,c)=>{
    const day=c.EnergyDayAnalysis.exampleForDate(date);
    if(!complete){day.intervals.splice(1,1);day.receivedIntervals--;day.missingIntervals++;day.complete=false;}return day;
  }});
  e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});
  assert.equal(e.api.snapshot().status,'partial');assert.equal(e.api.snapshot().count,0);assert.equal(e.deliveries.length,1);
  assert.equal(e.c.EnergyDayAnalysis.summarize(e.deliveries[0]).slots[1].kwh,null);
  e.advance(1000);await e.api.tick({online:true});assert.equal(e.deliveries.length,1);assert.equal(e.api.snapshot().count,0);
  complete=true;e.advance(1000);await e.api.tick({online:true});assert.equal(e.deliveries.length,2);assert.equal(e.api.snapshot().count,1);
  await e.api.tick({online:true});assert.equal(e.reads.length,3);assert.equal(e.deliveries.length,2);
});
test('authorization revokes the session and error text/getters can never enter metadata or callbacks',async()=>{
  let auth=true,codeGetter=0;
  const e=environment({maxCatchUpDays:1,readDay:()=>{if(auth)throw Object.assign(new Error('PRIVATE provider diagnostics'),{code:'authorization-required'});const error={message:'PRIVATE'};Object.defineProperty(error,'code',{get(){codeGetter++;return 'authorization-required';}});throw error;}});
  e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(e.api.snapshot().status,'authorization-required');
  await e.api.tick({online:true});assert.equal(e.reads.length,1);assert.equal(e.deliveries.length,0);
  auth=false;e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});assert.equal(codeGetter,0);assert.equal(e.api.snapshot().status,'waiting');
  assert.doesNotMatch(JSON.stringify(e.api.snapshot()),/PRIVATE|diagnostic|message|code/);
});
test('Vienna midnight and both DST transitions use calendar days rather than fixed 24-hour assumptions',async()=>{
  for(const [clock,date,quarters,next] of [
    ['2026-03-29T22:30:00Z','2026-03-29',92,'2026-03-30T22:00:00Z'],
    ['2026-10-25T23:30:00Z','2026-10-25',100,'2026-10-26T23:00:00Z'],
    ['2026-12-05T23:30:00Z','2026-12-05',96,'2026-12-06T23:00:00Z']]){
    const e=environment({maxCatchUpDays:1,time:Date.parse(clock)});e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});
    assert.equal(e.deliveries[0].date,date);assert.equal(e.deliveries[0].expectedIntervals,quarters);assert.equal(e.api.snapshot().nextAttemptAt,Date.parse(next));
  }
  const e=environment({maxCatchUpDays:1,time:Date.parse('2026-12-05T22:59:59Z')});e.api.start({sourceId:'example',confirmed:true});await e.api.tick({online:true});
  e.advance(1000);await e.api.tick({online:true});assert.deepEqual(e.reads,['2026-12-04','2026-12-05']);
});
test('late responses outside the rolling window and invalid/backwards clocks never publish stale days',async()=>{
  const pending=deferred(),e=environment({maxCatchUpDays:1,readDay:()=>pending.promise});e.api.start({sourceId:'example',confirmed:true});const reading=e.api.tick({online:true});
  e.advance(30*86400000);pending.resolve(e.c.EnergyDayAnalysis.exampleForDate('2026-12-04'));await reading;assert.equal(e.deliveries.length,0);assert.equal(e.api.snapshot().count,0);
  const q=environment({maxCatchUpDays:1});q.api.start({sourceId:'example',confirmed:true});q.setTime(NOW-1);await q.api.tick({online:true});assert.equal(q.api.snapshot().status,'clock-error');assert.equal(q.reads.length,0);
  q.setTime(NOW);await q.api.tick({online:true});assert.equal(q.reads.length,0);q.api.start({sourceId:'example',confirmed:true});await q.api.tick({online:true});assert.equal(q.reads.length,1);
  for(const invalid of [NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1]){const p=environment({time:invalid});assert.equal(p.api.start({sourceId:'example',confirmed:true}).status,'clock-error');await p.api.tick({online:true});assert.equal(p.reads.length,0);}
});
test('configuration and confirmation getters are rejected without evaluation',()=>{
  const e=environment();let called=0;const options={sourceId:'example'};Object.defineProperty(options,'confirmed',{get(){called++;return true;}});
  assert.throws(()=>e.api.start(options));assert.equal(called,0);
  const config={readDay(){},onDay(){}};Object.defineProperty(config,'clock',{get(){called++;return ()=>NOW;}});
  assert.throws(()=>e.c.EnergyDailyRead.create(config));assert.equal(called,0);
  assert.throws(()=>e.c.EnergyDailyRead.create({readDay(){},onDay(){},apiKey:'private'}));
  for(const maxCatchUpDays of [0,8,30,1.5])assert.throws(()=>e.c.EnergyDailyRead.create({clock:()=>NOW,readDay(){},onDay(){},maxCatchUpDays}));
  for(const minRetryMs of [0,999,NaN,Infinity])assert.throws(()=>e.c.EnergyDailyRead.create({clock:()=>NOW,readDay(){},onDay(){},minRetryMs}));
});
