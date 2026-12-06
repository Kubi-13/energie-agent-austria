/* Android JS/native boundary with synchronous synthetic bridge replies only.
 * No provider, device, key, persistent household, or Android runtime is used. */
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),NOW=Date.parse('2026-12-05T12:00:00Z');
const METER='AT'+'0'.repeat(31),OTHER='AT'+'1'.repeat(31),SESSION='a'.repeat(32);
const clone=value=>JSON.parse(JSON.stringify(value));
const safeError=error=>['session-required','confirmation-required','invalid-request','invalid-response',
  'read-in-progress','request-cancelled','unavailable'].includes(error?.code)&&!/PRIVATE|SENSITIVE|credential|secret-text/.test(error.message);

function fixture({time=NOW,host:overrides={},begin,confirm,read,disconnect}={}){
  let forbidden=0;
  const calls=[],reject=()=>{forbidden++;assert.fail('Example bridge must not access network or household storage');};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[time]));}static now(){return time;}}
  const c=vm.createContext({Date:Clock,Intl,AbortController,fetch:reject,XMLHttpRequest:reject,WebSocket:reject,
    setTimeout(){assert.fail('The synchronous native bridge must not start a timer');},setInterval(){assert.fail('No background polling');}});
  for(const name of ['localStorage','sessionStorage','indexedDB','HouseholdHost','EnergyAndroidHost','InvoiceSetupHost'])
    Object.defineProperty(c,name,{get:reject});
  for(const name of ['day-analysis','agent-port'])
    vm.runInContext(fs.readFileSync(path.join(root,'dist/modules',name+'.js'),'utf8'),c);
  const meters=[{id:METER,label:'Beispielzählpunkt 1'},{id:OTHER,label:'Beispielzählpunkt 2'}];
  function pair(){const day=c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.yesterday(time));
    const referenceDay=c.EnergyDayAnalysis.exampleForDate(c.EnergyDayAnalysis.previousWeekDate(day.date));return {day,referenceDay};}
  const payloads={
    begin:()=>({ok:true,mode:'example',session:SESSION,meters:clone(meters),status:'select-meter'}),
    confirm:id=>({ok:true,mode:'example',session:SESSION,meterId:id,status:'ready'}),
    read:()=>({ok:true,mode:'example',session:SESSION,meterId:METER,status:'ready',...pair()}),
    disconnect:()=>({ok:true,mode:'example',status:'disconnected'})};
  const hooks={begin,confirm,read,disconnect};
  function respond(name,args){calls.push({name,args});return hooks[name]?hooks[name](...args):JSON.stringify(payloads[name](...(name==='confirm'?args.slice(1):args)));}
  const host={beginExample(){return respond('begin',[]);},confirmExample(session,id,confirmed){return respond('confirm',[session,id,confirmed]);},
    readYesterdayExample(session){return respond('read',[session]);},disconnectExample(session){return respond('disconnect',[session]);},...overrides};
  c.WienerNetzeHost=host;
  vm.runInContext(fs.readFileSync(path.join(root,'android/web/wienernetze-platform.js'),'utf8'),c);
  const api=c.EnergyAndroidWienerNetze.acquire(host,{clock:()=>time});
  return{c,api,host,calls,hooks,payloads,pair,meters,forbidden:()=>forbidden,setTime(value){time=value;}};
}
async function connected(f){await f.api.begin();await f.api.confirm(METER,{confirmed:true});}
async function badCall(action,code){await assert.rejects(async()=>action(),error=>safeError(error)&&(!code||error.code===code));}
test('native example boundary preserves canonical L2/L3 and unknown, but refuses raw or invented quality kinds',async()=>{
  for(const quality of ['substitute','provisional','unknown','L2','L3','EST','invented']){
    const f=fixture();f.hooks.read=()=>{const p=f.payloads.read();p.day.intervals[0].quality=quality;return JSON.stringify(p);};await connected(f);
    if(['substitute','provisional','unknown'].includes(quality)){
      const result=await f.api.readYesterday();assert.equal(result.day.intervals[0].quality,quality);
      const report=f.c.EnergyAgentPort.local(result.day,{priceCt:30,referenceDay:result.referenceDay});
      assert.equal(report.qualitySummary.status,'mixed');assert.equal(report.peakKw,null);assert.equal(report.comparison.status,'unknown-quality');
      if(quality!=='substitute')assert.equal(report.estimatedCostEur,null);
    }else await badCall(()=>f.api.readYesterday(),'invalid-response');
    assert.equal(f.forbidden(),0);
  }
});

test('native example port starts lazily and requires a separately confirmed listed meter before reading',async()=>{
  const f=fixture();assert.equal(f.api.hasDay(),false);assert.deepEqual(f.calls,[]);
  await badCall(()=>f.api.readCached(),'session-required');await badCall(()=>f.api.readYesterday(),'session-required');assert.deepEqual(f.calls,[]);
  const initial=await f.api.begin();assert.equal(initial.mode,'example');assert.equal(initial.session,SESSION);
  assert.equal(initial.status,'select-meter');assert.deepEqual(clone(initial.meters),f.meters);assert.equal(f.calls.length,1);
  await badCall(()=>f.api.readYesterday(),'confirmation-required');
  for(const options of [undefined,{}, {confirmed:false},{confirmed:'true'},{confirmed:true,apiKey:'PRIVATE'}])
    await badCall(()=>f.api.confirm(METER,options));
  for(const id of [OTHER+'x','../PRIVATE','AT'+'2'.repeat(31),null,7])await badCall(()=>f.api.confirm(id,{confirmed:true}),'invalid-request');
  assert.equal(f.calls.length,1);
  const selected=await f.api.confirm(METER,{confirmed:true});assert.equal(selected.meterId,METER);assert.equal(selected.status,'ready');
  assert.deepEqual(f.calls[1],{name:'confirm',args:[SESSION,METER,true]});
  await badCall(()=>f.api.readCached(),'session-required');assert.equal(f.api.hasDay(),false);assert.equal(f.calls.length,2);
  const result=await f.api.readYesterday();assert.deepEqual(Object.keys(result).sort(),['day','referenceDay']);assert.equal(result.day.demo,true);
  assert.deepEqual(f.calls[2],{name:'read',args:[SESSION]});assert.equal(f.api.hasDay(),true);
  const total=result.day.intervals.reduce((sum,row)=>sum+row.kwh,0),report=f.c.EnergyAgentPort.local(result.day,{referenceDay:result.referenceDay,priceCt:25});
  assert.equal(report.totalKwh,total);assert.equal(report.comparison.status,'available');assert.ok(report.insights.length>0);
  const before=f.calls.length,original=result.day.intervals[0].kwh;
  Reflect.set(result.day.intervals[0],'kwh',9000);Reflect.set(result.referenceDay,'demo',false);
  const cached=await f.api.readCached();assert.equal(cached.day.intervals[0].kwh,original);assert.equal(cached.referenceDay.demo,true);
  assert.equal(f.calls.length,before,'Cached display and agent must not trigger native rereads');assert.equal(f.forbidden(),0);
});

test('confirmation and acquire options reject accessors and unexpected config without evaluating them',async()=>{
  const f=fixture();await f.api.begin();let getters=0;
  const options={};Object.defineProperty(options,'confirmed',{get(){getters++;return true;}});
  await badCall(()=>f.api.confirm(METER,options),'confirmation-required');assert.equal(getters,0);assert.equal(f.calls.length,1);
  const config={};Object.defineProperty(config,'clock',{get(){getters++;return ()=>NOW;}});
  await badCall(()=>f.c.EnergyAndroidWienerNetze.acquire(f.host,config),'invalid-request');assert.equal(getters,0);
  await badCall(()=>f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW,endpoint:'https://PRIVATE'}),'invalid-request');
  assert.equal(f.calls.length,1);assert.equal(f.forbidden(),0);
});

test('only the fixed host methods are inspected and a replacement lease cannot reuse or disconnect older ownership',async()=>{
  const f=fixture();let getters=0;const badHost={...f.host};
  Object.defineProperty(badHost,'beginExample',{get(){getters++;return ()=>'';}});
  await badCall(()=>f.c.EnergyAndroidWienerNetze.acquire(badHost),'unavailable');assert.equal(getters,0);
  for(const name of ['readProfile','writeProfile','apiKey','credentials'])
    Object.defineProperty(f.host,name,{get(){getters++;assert.fail('Unrelated host capabilities must not be inspected');}});
  await connected(f);await f.api.readYesterday();
  const next=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW});
  assert.equal(f.api.hasDay(),false);await badCall(()=>f.api.readCached(),'request-cancelled');
  await next.begin();await next.confirm(METER,{confirmed:true});await next.readYesterday();
  const before=f.calls.filter(call=>call.name==='disconnect').length;f.api.close();
  assert.equal(f.calls.filter(call=>call.name==='disconnect').length,before);assert.equal(next.hasDay(),true);
  next.close();assert.equal(f.calls.filter(call=>call.name==='disconnect').length,before+1);
  assert.equal(getters,0);assert.equal(f.forbidden(),0);
});

test('native begin envelope is bounded, exact, example-only and cannot offer duplicate or malformed meters',async()=>{
  const mutations=[p=>{delete p.session;},p=>{p.session='not-a-session';},p=>{p.session='b'.repeat(31);},
    p=>{p.mode='real';},p=>{p.status='ready';},p=>{p.apiKey='PRIVATE';},p=>{p.meters=[];},p=>{p.meters=null;},
    p=>{p.meters=[p.meters[0],p.meters[0]];},p=>{p.meters=Array.from({length:101},(_,index)=>({id:'AT'+String(index).padStart(31,'0'),label:'Beispiel'}));},
    p=>{p.meters[0].id='../PRIVATE';},p=>{p.meters[0].label='PRIVATE\nPATH';},p=>{p.meters[0].label='x'.repeat(2000);},
    p=>{p.meters[0].address='PRIVATE';},p=>{delete p.meters[0].label;},p=>{p.ok='true';}];
  for(const [index,mutate] of mutations.entries()){
    const f=fixture();f.hooks.begin=()=>{const p=f.payloads.begin();mutate(p);return JSON.stringify(p);};
    await badCall(()=>f.api.begin(),'invalid-response');assert.equal(f.api.hasDay(),false,`case ${index}`);assert.equal(f.forbidden(),0);
  }
  for(const raw of [null,undefined,7,{},'broken','{}','[]','null',JSON.stringify({ok:true,padding:'x'.repeat(2000000)})]){
    const f=fixture({begin:()=>raw});await badCall(()=>f.api.begin());assert.equal(f.api.hasDay(),false);
  }
  let getters=0;const raw={};Object.defineProperty(raw,'ok',{get(){getters++;return true;}});
  const f=fixture({begin:()=>raw});await badCall(()=>f.api.begin(),'invalid-response');assert.equal(getters,0);
  const boundary=fixture();boundary.hooks.begin=()=>JSON.stringify({...boundary.payloads.begin(),
    meters:Array.from({length:100},(_,index)=>({id:'AT'+String(index).padStart(31,'0'),label:'Beispiel '+index}))});
  assert.equal((await boundary.api.begin()).meters.length,100);
});

test('confirm acknowledgement must match the current session, selected meter, mode and exact schema',async()=>{
  for(const mutate of [p=>{p.session='b'.repeat(32);},p=>{p.meterId=OTHER;},p=>{p.mode='real';},p=>{p.status='select-meter';},
    p=>{delete p.meterId;},p=>{p.credentials='PRIVATE';}]){
    const f=fixture();await f.api.begin();f.hooks.confirm=(_session,id)=>{const p=f.payloads.confirm(id);mutate(p);return JSON.stringify(p);};
    await badCall(()=>f.api.confirm(METER,{confirmed:true}),'invalid-response');assert.equal(f.api.hasDay(),false);
    const count=f.calls.filter(call=>call.name==='read').length;await badCall(()=>f.api.readYesterday());
    assert.equal(f.calls.filter(call=>call.name==='read').length,count);assert.equal(f.forbidden(),0);
  }
});

test('read replies reject session/meter mismatches, real provenance, extra metadata and invalid day structure',async()=>{
  const mutations=[p=>{p.session='b'.repeat(32);},p=>{p.meterId=OTHER;},p=>{p.mode='real';},p=>{p.status='select-meter';},
    p=>{p.contract={number:'PRIVATE'};},p=>{delete p.day;},p=>{delete p.referenceDay;},p=>{p.referenceDay=null;},
    p=>{p.day.demo=false;},p=>{delete p.day.demo;},p=>{p.referenceDay.demo=false;},p=>{p.day.credentials='PRIVATE';},
    p=>{p.day.intervals[0].rawResponse='PRIVATE';},p=>{p.day.intervals.push(p.day.intervals[0]);},
    p=>{p.day.intervals=Array(101).fill(p.day.intervals[0]);},p=>{p.day.intervals[0].kwh=-1;},
    p=>{p.day.intervals[0].kwh=null;},p=>{p.day.receivedIntervals--;},p=>{p.day.complete=false;},
    p=>{p.day.timeZone='UTC';},p=>{p.day.start++;},p=>{p.day.date='2026-12-03';},
    p=>{p.referenceDay=fakeDatePair('2026-12-03');}];
  function fakeDatePair(date){const f=fixture();return f.c.EnergyDayAnalysis.exampleForDate(date);}
  for(const [index,mutate] of mutations.entries()){
    const f=fixture();await connected(f);f.hooks.read=()=>{const p=f.payloads.read();mutate(p);return JSON.stringify(p);};
    await badCall(()=>f.api.readYesterday(),'invalid-response');assert.equal(f.api.hasDay(),false,`case ${index}`);
    await badCall(()=>f.api.readCached());assert.equal(f.forbidden(),0);
  }
});

test('92/96/100 Vienna intervals reach the real local agent while partial and estimated readings stay provisional',async()=>{
  for(const [time,expected,comparison] of [['2026-12-05T12:00:00Z',96,'available'],['2026-03-30T12:00:00Z',92,'different-duration'],['2026-10-26T12:00:00Z',100,'different-duration']]){
    const f=fixture({time:Date.parse(time)});await connected(f);const pair=await f.api.readYesterday();
    const report=f.c.EnergyAgentPort.local(pair.day,{referenceDay:pair.referenceDay});
    assert.equal(report.expectedIntervals,expected);assert.equal(report.receivedIntervals,expected);assert.equal(report.complete,true);
    assert.equal(report.comparison.status,comparison);assert.equal(f.forbidden(),0);
  }
  for(const partial of [false,true]){
    const f=fixture();await connected(f);f.hooks.read=()=>{const p=f.payloads.read();p.day.intervals[2].quality='unknown';
      if(partial){p.day.intervals.splice(0,1);p.day.receivedIntervals--;p.day.missingIntervals++;p.day.complete=false;}return JSON.stringify(p);};
    const pair=await f.api.readYesterday(),report=f.c.EnergyAgentPort.local(pair.day,{referenceDay:pair.referenceDay});
    assert.equal(report.comparison.status,partial?'incomplete':'unknown-quality');assert.ok(report.insights.some(item=>item.title==='Qualität prüfen'));
    assert.equal(report.missingIntervals,partial?1:0);if(partial)assert.equal(report.slots[0].kwh,null);
    assert.equal(f.api.hasDay(),true);assert.equal(f.forbidden(),0);
  }
  const empty=fixture();await connected(empty);empty.hooks.read=()=>{const p=empty.payloads.read();p.day.intervals=[];
    p.day.receivedIntervals=0;p.day.missingIntervals=p.day.expectedIntervals;p.day.complete=false;return JSON.stringify(p);};
  const pair=await empty.api.readYesterday(),report=empty.c.EnergyAgentPort.local(pair.day,{referenceDay:pair.referenceDay});
  assert.equal(report.totalKwh,null);assert.equal(report.complete,false);assert.equal(report.slots.every(row=>row.kwh===null),true);
  assert.equal(report.comparison.status,'incomplete');assert.equal(empty.forbidden(),0);
});

test('native errors expose only fixed codes and no bridge exception or diagnostic payload',async()=>{
  for(const code of ['session-required','confirmation-required','invalid-request','invalid-response','read-in-progress','request-cancelled','unavailable','PRIVATE-secret-text']){
    const f=fixture({begin:()=>JSON.stringify({ok:false,code})});await badCall(()=>f.api.begin());assert.equal(f.api.hasDay(),false);
  }
  for(const raw of [{ok:false,code:'unavailable',message:'PRIVATE-sensitive'},{ok:false,code:'unavailable',path:'PRIVATE-sensitive'}]){
    const f=fixture({begin:()=>JSON.stringify(raw)});await badCall(()=>f.api.begin());
  }
  const f=fixture({begin(){throw Error('PRIVATE-SENSITIVE-BRIDGE');}});await badCall(()=>f.api.begin(),'unavailable');
  assert.equal(f.forbidden(),0);
});

test('disconnect clears cached example days; close revokes ownership and discards reentrant late bridge responses',async()=>{
  const f=fixture();await connected(f);await f.api.readYesterday();assert.equal(f.api.hasDay(),true);
  await f.api.disconnect();assert.equal(f.api.hasDay(),false);await badCall(()=>f.api.readCached(),'session-required');
  assert.deepEqual(f.calls.at(-1),{name:'disconnect',args:[SESSION]});const calls=f.calls.length;
  f.api.close();f.api.close();assert.equal(f.calls.length,calls);
  for(const action of [()=>f.api.begin(),()=>f.api.confirm(METER,{confirmed:true}),()=>f.api.readYesterday(),()=>f.api.readCached()])
    await badCall(action,'request-cancelled');
  const late=fixture();await connected(late);late.hooks.read=()=>{late.api.close();return JSON.stringify(late.payloads.read());};
  await badCall(()=>late.api.readYesterday(),'request-cancelled');assert.equal(late.api.hasDay(),false);
  await badCall(()=>late.api.readCached(),'request-cancelled');assert.equal(late.calls.filter(call=>call.name==='disconnect').length,1);
  const duringBegin=fixture();duringBegin.hooks.begin=()=>{duringBegin.api.close();return JSON.stringify(duringBegin.payloads.begin());};
  await badCall(()=>duringBegin.api.begin(),'request-cancelled');assert.equal(duringBegin.api.hasDay(),false);
  assert.equal(f.forbidden()+late.forbidden()+duringBegin.forbidden(),0);
});

test('an in-progress bridge operation cannot reenter a second native read',async()=>{
  const f=fixture();await connected(f);let overlap;
  f.hooks.read=()=>{overlap=f.api.readYesterday();return JSON.stringify(f.payloads.read());};
  await f.api.readYesterday();await badCall(()=>overlap,'read-in-progress');
  assert.equal(f.calls.filter(call=>call.name==='read').length,1);assert.equal(f.api.hasDay(),true);assert.equal(f.forbidden(),0);
});

test('parallel and reentrant disconnects cannot duplicate the native command or revive the cleared cache',async()=>{
  const f=fixture();await connected(f);await f.api.readYesterday();let reentrant;
  f.hooks.disconnect=()=>{reentrant=f.api.disconnect();return JSON.stringify(f.payloads.disconnect());};
  const first=f.api.disconnect(),parallel=f.api.disconnect();
  await badCall(()=>parallel,'read-in-progress');await badCall(()=>reentrant,'read-in-progress');await first;
  assert.equal(f.calls.filter(call=>call.name==='disconnect').length,1);assert.equal(f.api.hasDay(),false);
  await badCall(()=>f.api.readCached(),'session-required');assert.equal(f.forbidden(),0);
});

function nativeSessionFixture(){
  const f=fixture(),secondSession='b'.repeat(32);let nativeActive=null,issued=0;
  f.hooks.begin=()=>{nativeActive=++issued===1?SESSION:secondSession;return JSON.stringify({...f.payloads.begin(),session:nativeActive});};
  f.hooks.disconnect=session=>{
    // The test's simulated core is deliberately token-scoped: an obsolete
    // session cannot disconnect whichever session happens to be current.
    if(nativeActive===session)nativeActive=null;
    return JSON.stringify(f.payloads.disconnect());
  };
  return{...f,active:()=>nativeActive,issued:()=>issued,secondSession,
    disconnected:()=>f.calls.filter(call=>call.name==='disconnect').map(call=>call.args[0])};
}

test('closing after synchronous native begin but before its Promise continuation revokes the already issued token',async()=>{
  const f=nativeSessionFixture(),pending=f.api.begin();assert.equal(f.active(),SESSION);
  f.api.close();await badCall(()=>pending,'request-cancelled');
  assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION]);assert.equal(f.api.hasDay(),false);
  await badCall(()=>f.api.readCached(),'request-cancelled');assert.equal(f.forbidden(),0);
});

test('reentrant close inside native begin revokes the returned old token even though JS never accepted the session',async()=>{
  const f=nativeSessionFixture(),issue=f.hooks.begin;
  f.hooks.begin=()=>{const reply=issue();assert.equal(f.active(),SESSION);f.api.close();return reply;};
  await badCall(()=>f.api.begin(),'request-cancelled');
  assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION]);assert.equal(f.api.hasDay(),false);assert.equal(f.forbidden(),0);
});

test('acquiring a replacement lease revokes the former native session before the replacement begins',async()=>{
  const f=nativeSessionFixture();await f.api.begin();assert.equal(f.active(),SESSION);
  const next=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW});
  assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION]);
  await next.begin();assert.equal(f.active(),f.secondSession);f.api.close();
  assert.equal(f.active(),f.secondSession);assert.deepEqual(f.disconnected(),[SESSION]);
  next.close();assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION,f.secondSession]);assert.equal(f.forbidden(),0);
});

test('a late old begin continuation and close cannot revoke a replacement lease with a different token',async()=>{
  const f=nativeSessionFixture(),old=f.api.begin();assert.equal(f.active(),SESSION);
  const next=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW});
  const newer=next.begin();assert.equal(f.active(),f.secondSession);
  await badCall(()=>old,'request-cancelled');await newer;f.api.close();
  assert.equal(f.active(),f.secondSession);assert.deepEqual(f.disconnected(),[SESSION]);assert.equal(next.hasDay(),false);
  next.close();assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION,f.secondSession]);assert.equal(f.forbidden(),0);
});

test('a replacement begun reentrantly before the old begin returns survives token-scoped late cleanup',async()=>{
  const f=nativeSessionFixture(),issue=f.hooks.begin;let next,newer;
  f.hooks.begin=()=>{
    const raw=issue();
    if(f.issued()===1){next=f.c.EnergyAndroidWienerNetze.acquire(f.host,{clock:()=>NOW});newer=next.begin();}
    return raw;
  };
  await badCall(()=>f.api.begin(),'request-cancelled');await newer;f.api.close();
  assert.equal(f.active(),f.secondSession);assert.deepEqual(f.disconnected(),[SESSION]);
  next.close();assert.equal(f.active(),null);assert.deepEqual(f.disconnected(),[SESSION,f.secondSession]);assert.equal(f.forbidden(),0);
});
