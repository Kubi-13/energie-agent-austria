const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const NOW=Date.parse('2026-12-02T12:00:00Z'), DAY=86400000, METER='AT'+'0'.repeat(31), OTHER='AT'+'1'.repeat(31);
const clone=value=>JSON.parse(JSON.stringify(value));
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function setup({handlers={},now=NOW,storage=null}={}) {
  const env={Date,Intl};vm.createContext(env);
  for(const name of ['day-analysis','day-client','source-registry','local-store','local-service','day-integration'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+name+'.js'),'utf8'),env);
  const clock={now};
  const day=env.EnergyDayAnalysis.example(now);delete day.demo;
  const snapshot=(overrides={})=>({connected:true,meters:[{id:METER,label:'Zählpunkt'}],selectedMeterId:METER,day:clone(day),
    lastSyncAt:now,nextSyncAt:now+3600000,sessionExpiresAt:now+30*DAY,retentionDays:30,storage:'memory',...overrides});
  const empty=()=>({connected:false,meters:[],selectedMeterId:null,day:null,lastSyncAt:null,nextSyncAt:null,sessionExpiresAt:null,retentionDays:30,storage:'memory'});
  const calls=[];
  const client={};
  for(const name of ['status','session','connect','select','sync','disconnect'])client[name]=async argument=>{
    calls.push(name);
    if(handlers[name])return handlers[name](argument);
    return name==='status'?{available:true,connected:true}:name==='disconnect'?empty():snapshot();
  };
  const adapter=storage||env.EnergyLocalStore.memoryAdapter();
  const store=env.EnergyLocalStore.create({adapter,clock:()=>clock.now});
  const integration=env.EnergyDayIntegration.create({client,store,clock:()=>clock.now});
  return {env,clock,day,snapshot,empty,calls,adapter,store,...integration};
}
const rejected=(promise,code)=>assert.rejects(promise,error=>error.code===code);

test('Construction and local views stay offline; authenticated snapshots feed real history without opt-in persistence',async()=>{
  const app=setup();
  app.service.load();app.service.snapshot();
  assert.equal(app.calls.length,0);
  assert.equal(app.service.snapshot().connection.status,'not-connected');
  await app.client.session();
  const local=app.service.snapshot();
  assert.equal(local.days.length,1);
  assert.equal(local.meterId,METER);
  assert.equal(local.connection.status,'connected');
  assert.equal(local.connection.canReadMeasurements,true);
  assert.equal(app.adapter.read(),null);
  assert.deepEqual(app.calls,['session']);
  app.service.setRemember(true);
  assert.equal(JSON.parse(app.adapter.read()).entries.length,1);
  assert.ok(!app.adapter.read().includes('sessionExpiresAt'));
});

test('Connect forwards synthetic credentials but never places them in records or snapshots',async()=>{
  let received;
  const app=setup({handlers:{connect:async value=>{received=clone(value);return app.snapshot();}}});
  await app.client.connect({clientId:'synthetic-id',clientSecret:'synthetic-secret',apiKey:'synthetic-key'});
  assert.equal(received.clientSecret,'synthetic-secret');
  assert.ok(!JSON.stringify(app.service.snapshot()).includes('synthetic-secret'));
  assert.ok(!app.service.exportData().includes('synthetic-key'));
  assert.equal(app.service.snapshot().days.length,1);
});

test('A later correction replaces the day once; local sync uses exactly one explicit network call',async()=>{
  let response;
  const other=setup({handlers:{session:async()=>response,sync:async()=>response}});
  response=other.snapshot();await other.client.session();
  response=clone(response);response.day.intervals[0].kwh=0;
  const result=await other.service.sync();
  assert.equal(result.days.length,1);
  assert.equal(result.selectedDay.intervals[0].kwh,0);
  assert.deepEqual(other.calls,['session','sync']);
});

test('Provider IDs are bound to the existing household even while local demo hides identity',async()=>{
  let response;
  const app=setup({handlers:{session:async()=>response,connect:async()=>response}});
  response=app.snapshot();await app.client.session();
  await rejected(app.client.select(OTHER),'household-mismatch');
  assert.equal(app.calls.includes('select'),false);
  app.service.example();
  await rejected(app.client.select(OTHER),'household-mismatch');
  app.service.leaveExample();
  response=app.snapshot({meters:[{id:OTHER,label:'Andere Wohnung'}],selectedMeterId:OTHER});
  await rejected(app.client.connect({clientId:'test',clientSecret:'test',apiKey:'test'}),'household-mismatch');
  const local=app.service.snapshot();
  assert.equal(local.meterId,METER);
  assert.equal(local.days.length,1);
  assert.equal(local.connection.status,'household-mismatch');
  assert.equal(local.connection.canReadMeasurements,false);
  await rejected(app.service.sync(),'household-mismatch');
});

test('Demo and provider-marked demo days cannot enter personal history',async()=>{
  const app=setup();app.service.example();await app.client.session();
  assert.equal(app.store.maintain().data.entries.length,0);
  assert.equal(app.service.snapshot().connection.meterId,null);
  await rejected(app.service.sync(),'demo-active');
  app.service.leaveExample();
  assert.equal(app.service.snapshot().connection.status,'connected');
  await app.service.sync();
  assert.equal(app.service.snapshot().days.length,1);
  let wrong;
  const forged=setup({handlers:{session:async()=>wrong}});
  wrong=forged.snapshot();wrong.day.demo=true;
  await rejected(forged.client.session(),'unexpected-response');
  assert.equal(forged.store.maintain().data.entries.length,0);
  wrong=forged.snapshot();wrong.day.sourceId='example';
  await rejected(forged.client.session(),'unexpected-response');
  assert.equal(forged.store.maintain().data.entries.length,0);
});

test('Session expiry hides provider RAM but retains permitted local history; expired status does not trigger a request',async()=>{
  let response;
  const app=setup({handlers:{session:async()=>response}});
  response=app.snapshot({sessionExpiresAt:NOW+1000});await app.client.session();
  app.clock.now+=1000;
  const state=app.service.snapshot();
  assert.equal(state.connection.status,'session-expired');
  assert.equal(state.connection.meterId,null);
  assert.equal(state.days.length,1);
  await rejected(app.service.sync(),'session-required');
  assert.deepEqual(app.calls,['session']);
  await app.service.clear();
  assert.deepEqual(app.calls,['session','disconnect']);
  assert.equal(app.service.snapshot().days.length,0);
});

test('Session-required removes authorization; server-inactive local mode still clears fully offline',async()=>{
  const error=code=>Object.assign(new Error('PRIVATE'),{code});
  let failure=null;
  const app=setup({handlers:{session:async()=>{if(failure)throw error(failure);return app.snapshot();}}});
  await app.client.session();failure='session-required';
  await rejected(app.client.session(),'session-required');
  assert.equal(app.service.snapshot().connection.status,'session-expired');
  assert.equal(app.service.snapshot().days.length,1);
  const inactive=setup({handlers:{session:async()=>{throw error('wienernetze-not-active');}}});
  await rejected(inactive.client.session(),'wienernetze-not-active');
  inactive.service.saveContract({supplier:'Nur lokal'});
  await inactive.service.clear();
  assert.deepEqual(inactive.calls,['session']);
  assert.equal(inactive.service.snapshot().contract.supplier,'');
});

test('Clear waits for a pending connect, discards its result, then disconnects before confirming deletion',async()=>{
  const pending=deferred(),app=setup({handlers:{connect:()=>pending.promise}});
  app.service.saveContract({supplier:'Privat'});app.service.setRemember(true);
  const connect=app.client.connect({clientId:'id',clientSecret:'secret',apiKey:'key'});
  const connectCheck=rejected(connect,'request-cancelled');
  await Promise.resolve();
  const clear=app.service.clear();
  await rejected(app.client.sync(),'request-cancelled');
  assert.deepEqual(app.calls,['connect']);
  pending.resolve(app.snapshot());
  await connectCheck;await clear;
  assert.deepEqual(app.calls,['connect','disconnect']);
  assert.equal(app.adapter.read(),null);
  assert.equal(app.service.snapshot().days.length,0);
  assert.equal(app.service.snapshot().contract.supplier,'');
});

test('Failed API erasure is reported, local erasure is still attempted, and retry remains possible',async()=>{
  let blocked=true;
  const app=setup({handlers:{disconnect:async()=>{if(blocked)throw Object.assign(new Error('PRIVATE'),{code:'network'});return app.empty();}}});
  await app.client.session();app.service.setRemember(true);
  await rejected(app.service.clear(),'deletion-incomplete');
  assert.equal(app.adapter.read(),null);
  assert.equal(app.service.snapshot().days.length,0);
  blocked=false;await app.service.clear();
  assert.equal(app.calls.filter(name=>name==='disconnect').length,2);
});

test('Local deletion failure after server disconnect never reports success and can be retried',async()=>{
  let raw=null,blocked=false;
  const storage={read:()=>raw,write:value=>{raw=value;},remove:()=>{if(blocked)throw Error('quota');raw=null;}};
  const app=setup({storage});await app.client.session();app.service.setRemember(true);blocked=true;
  await rejected(app.service.clear(),'deletion-incomplete');
  assert.notEqual(raw,null);
  blocked=false;await app.service.clear();
  assert.equal(raw,null);
  assert.equal(app.calls.filter(name=>name==='disconnect').length,1);
});

test('Explicit API disconnect clears local data even when the local core was showing an example',async()=>{
  const app=setup();await app.client.session();app.service.setRemember(true);app.service.example();
  const response=await app.client.disconnect();
  assert.equal(response.connected,false);
  assert.equal(app.adapter.read(),null);
  assert.equal(app.service.snapshot().demo,false);
  assert.equal(app.service.snapshot().days.length,0);
});

test('Dispose invalidates delayed reads and blocks every later data exposure or mutation',async()=>{
  const pending=deferred(),app=setup({handlers:{sync:()=>pending.promise}});
  await app.client.session();
  const reading=app.client.sync(), readingCheck=rejected(reading,'integration-disposed');
  await Promise.resolve();app.dispose();pending.resolve(app.snapshot());await readingCheck;
  for(const name of ['snapshot','load','exportData'])assert.throws(()=>app.service[name](),error=>error.code==='integration-disposed');
  await rejected(app.service.readSource({}),'integration-disposed');
  await rejected(app.service.sync(),'integration-disposed');
  await rejected(app.client.session(),'integration-disposed');
  await rejected(app.service.clear(),'integration-disposed');
  assert.throws(()=>app.service.saveContract({supplier:'late'}),error=>error.code==='integration-disposed');
});

test('Dispose during deletion can finish server cleanup but cannot write through a closed browser lease',async()=>{
  const pending=deferred();let raw=null,closed=false,writesAfterClose=0;
  const guard=()=>{if(closed){writesAfterClose++;throw Error('lease closed');}};
  const storage={read:()=>raw,write:value=>{guard();raw=value;},remove:()=>{guard();raw=null;},changed:()=>{if(closed)throw Error('lease closed');return false;}};
  const app=setup({storage,handlers:{disconnect:()=>pending.promise}});
  await app.client.session();app.service.setRemember(true);
  const saved=raw,erasure=app.service.clear(),check=rejected(erasure,'deletion-incomplete');
  await Promise.resolve();
  assert.equal(app.calls.at(-1),'disconnect');
  app.dispose();closed=true;pending.resolve(app.empty());
  await check;
  assert.equal(raw,saved);
  assert.equal(writesAfterClose,1); // The only attempt was blocked by the lease.
  assert.throws(()=>app.service.snapshot(),error=>error.code==='integration-disposed');
});

test('Only safe public error codes escape; caller-supplied raw error text never reaches the UI',async()=>{
  for(const code of ['network','provider-unavailable','https-required','unsafe-origin','invalid-origin','unknown-private-code']) {
    const app=setup({handlers:{session:async()=>{throw Object.assign(new Error('PRIVATE URL AND SECRET'),{code});}}});
    await assert.rejects(app.client.session(),error=>error.code===(code==='unknown-private-code'?'source-unavailable':code)&&!error.message.includes('PRIVATE'));
  }
});

test('Failed explicit sync preserves a conservative one-hour retry time without extra requests',async()=>{
  for(const code of ['provider-unavailable','provider-rate-limit','try-later','unexpected-response','network']) {
    let response;
    const app=setup({handlers:{session:async()=>response,sync:async()=>{throw Object.assign(new Error('PRIVATE'),{code});}}});
    response=app.snapshot({nextSyncAt:NOW-1});await app.client.session();
    app.clock.now=NOW+5000;
    await rejected(app.service.sync(),code);
    const state=app.service.snapshot();
    assert.equal(state.connection.nextSyncAt,NOW+5000+3600000,code);
    assert.equal(state.connection.status,'connected');
    assert.equal(state.days.length,1);
    assert.deepEqual(app.calls,['session','sync']);
  }
});

test('A failed sync never shortens a known later retry time or restores cleared connection state',async()=>{
  let response;
  const pending=deferred();
  const app=setup({handlers:{session:async()=>response,sync:()=>pending.promise}});
  response=app.snapshot({nextSyncAt:NOW+7200000});await app.client.session();
  const attempt=app.client.sync(), attemptCheck=rejected(attempt,'network');
  await Promise.resolve();
  pending.reject(Object.assign(new Error('PRIVATE'),{code:'network'}));await attemptCheck;
  assert.equal(app.service.snapshot().connection.nextSyncAt,NOW+7200000);
  const late=deferred();
  const erased=setup({handlers:{sync:()=>late.promise}});await erased.client.session();
  const old=erased.client.sync(), oldCheck=rejected(old,'network');
  await Promise.resolve();const clearing=erased.service.clear();
  late.reject(Object.assign(new Error('PRIVATE'),{code:'network'}));
  await oldCheck;await clearing;
  assert.equal(erased.service.snapshot().connection.nextSyncAt,null);
  assert.equal(erased.service.snapshot().connection.status,'not-connected');
});

test('A late sync failure after dispose cannot rebuild retry state or trigger a session fetch',async()=>{
  const pending=deferred(),app=setup({handlers:{sync:()=>pending.promise}});await app.client.session();
  const attempt=app.client.sync(), check=rejected(attempt,'provider-unavailable');
  await Promise.resolve();app.dispose();
  pending.reject(Object.assign(new Error('PRIVATE'),{code:'provider-unavailable'}));await check;
  assert.throws(()=>app.service.snapshot(),error=>error.code==='integration-disposed');
  assert.deepEqual(app.calls,['session','sync']);
});

test('Vienna clock-change days retain their actual 92/100 intervals through the registry and local store',async()=>{
  for(const [stamp,expected] of [['2026-03-30T12:00:00Z',92],['2026-10-26T12:00:00Z',100]]) {
    const app=setup({now:Date.parse(stamp)});await app.client.session();
    assert.equal(app.service.snapshot().selectedDay.intervals.length,expected);
    assert.equal(app.service.snapshot().summary.expectedIntervals,expected);
  }
});

test('A new provider snapshot can import while a read from its superseded grant is still finishing',async()=>{
  let response;
  const app=setup({handlers:{session:async()=>response}});
  response=app.snapshot({day:null,lastSyncAt:null});await app.client.session();
  const old=app.service.readSource({sourceId:'wienernetze.experimentalapi',meterId:METER,date:app.day.date});
  response=app.snapshot();
  const next=app.client.session();
  const results=await Promise.allSettled([old,next]);
  assert.equal(results[1].status,'fulfilled');
  assert.equal(app.service.snapshot().connection.status,'connected');
  assert.equal(app.service.snapshot().days.length,1);
  assert.equal(app.service.snapshot().selectedDay.intervals.length,96);
  assert.deepEqual(app.calls,['session','session']);
});
