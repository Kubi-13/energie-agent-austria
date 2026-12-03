const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const now=Date.parse('2026-12-02T12:00:00Z');
function setup(){const context={Intl,Date};vm.createContext(context);for(const file of ['day-analysis','agent-port','source-registry','local-store','local-service'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules/'+file+'.js'),'utf8'),context);return context;}
function data(context){const day=context.EnergyDayAnalysis.example(now);delete day.demo;return {version:1,meterId:'AT'+'0'.repeat(31),settings:{retentionDays:30,priceCt:30},entries:[{sourceId:'wienernetze.experimentalapi',receivedAt:now,day}]};}

test('New and legacy unspecified contracts do not guess a grid operator; explicit saved fields survive',()=>{
  const c=setup();
  assert.equal(c.EnergyLocalStore.blank().contract.networkOperator,'');
  assert.equal(c.EnergyLocalStore.normalize(data(c),now).contract.networkOperator,'');
  for(const name of ['Wiener Netze','Kleines Testnetz']){
    const saved={...data(c),contract:{networkOperator:name}};
    assert.equal(c.EnergyLocalStore.normalize(saved,now).contract.networkOperator,name);
  }
});
test('Persistence is opt-in and a restart reloads only the versioned allowlist',()=>{
  const c=setup(),a=c.EnergyLocalStore.memoryAdapter(),s=c.EnergyLocalStore.create({adapter:a,clock:()=>now});
  s.load();s.save(data(c));assert.equal(a.read(),null);s.setRemember(true);
  const restored=c.EnergyLocalStore.create({adapter:a,clock:()=>now}).load();assert.equal(restored.data.entries.length,1);assert.equal(restored.remembered,true);
  s.setRemember(false);assert.equal(a.read(),null);assert.equal(s.maintain().data.entries.length,1);
});
test('Demo, secrets, mixed shape, duplicates and future data never enter saved history',()=>{
  const c=setup();for(const change of [m=>m.password='secret',m=>m.entries[0].day.demo=true,m=>m.entries[0].sourceId='example',
    m=>m.entries.push(m.entries[0]),m=>m.entries[0].receivedAt++,m=>m.entries[0].day.intervals[0].apiKey='secret',m=>m.meterId=null,
    m=>m.entries[0].day.intervals[0].kwh=-1]){const m=data(c);change(m);assert.throws(()=>c.EnergyLocalStore.normalize(m,now));}
});
test('Expired days are removed while the meter binding survives use, restart and export',()=>{
  const c=setup(),a=c.EnergyLocalStore.memoryAdapter();let clock=now;const s=c.EnergyLocalStore.create({adapter:a,clock:()=>clock});
  const model=data(c);
  s.load();s.save(model);s.setRemember(true);clock+=31*86400000;
  const state=s.maintain();assert.equal(state.data.entries.length,0);assert.equal(state.data.meterId,model.meterId);
  const persisted=JSON.parse(a.read());assert.equal(persisted.entries.length,0);assert.equal(persisted.meterId,model.meterId);
  const restored=c.EnergyLocalStore.create({adapter:a,clock:()=>clock});
  const service=c.EnergyLocalService.create({store:restored,registry:{listSources:()=>[]},clock:()=>clock});
  const reopened=service.load();assert.equal(reopened.days.length,0);assert.equal(reopened.meterId,model.meterId);
  const exported=JSON.parse(service.exportData());assert.equal(exported.entries.length,0);assert.equal(exported.meterId,model.meterId);
});

test('An expired history rejects another meter before source access until explicit local deletion',async()=>{
  const c=setup(),a=c.EnergyLocalStore.memoryAdapter();let clock=now,calls=0;
  const original=c.EnergyLocalStore.create({adapter:a,clock:()=>clock}),model=data(c);
  original.load();original.save(model);original.setRemember(true);clock+=31*86400000;
  const restored=c.EnergyLocalStore.create({adapter:a,clock:()=>clock});
  const day=c.EnergyDayAnalysis.example(clock);delete day.demo;
  const otherMeter='AT'+'1'.repeat(31),sourceId='wienernetze.experimentalapi';
  const registry={listSources:()=>[],getDay:async()=>{calls++;return {sourceId,kind:'provider',meterId:otherMeter,day};}};
  const service=c.EnergyLocalService.create({store:restored,registry,clock:()=>clock});
  const query={sourceId,meterId:otherMeter,date:day.date};
  assert.equal(service.load().days.length,0);
  await assert.rejects(service.readSource(query),/anderer Zählpunkt/);
  assert.equal(calls,0);assert.equal(service.snapshot().meterId,model.meterId);
  const cleared=service.clear();assert.equal(cleared.meterId,null);assert.equal(a.read(),null);
  const fresh=await service.readSource(query);
  assert.equal(calls,1);assert.equal(fresh.meterId,otherMeter);assert.equal(fresh.days.length,1);
});
test('Unreadable stored data are preserved and failed deletion is never reported as success',()=>{
  const c=setup();let raw='broken',writes=0;const a={read:()=>raw,write:()=>{writes++;},remove:()=>{throw Error('blocked');}};
  const s=c.EnergyLocalStore.create({adapter:a,clock:()=>now});assert.equal(s.load().storageStatus,'unavailable');
  assert.throws(()=>s.setRemember(true));assert.throws(()=>s.clear());assert.equal(raw,'broken');assert.equal(writes,0);
});
test('Failed persistence does not commit a change to the in-memory model',()=>{
  const c=setup(),a=c.EnergyLocalStore.memoryAdapter();let broken=false;
  const s=c.EnergyLocalStore.create({adapter:{read:a.read,remove:a.remove,write:t=>{if(broken)throw Error('full');a.write(t);}},clock:()=>now});
  s.load();s.setRemember(true);broken=true;assert.throws(()=>s.save(data(c)));assert.equal(s.maintain().data.entries.length,0);
});
test('Demo cannot change real settings, export or erase a household',()=>{
  const c=setup(),s=c.EnergyLocalStore.create({clock:()=>now});s.load();s.save(data(c));
  const service=c.EnergyLocalService.create({store:s,registry:{listSources:()=>[]},clock:()=>now});
  service.example();service.saveSettings({priceCt:5});assert.throws(()=>service.clear());assert.throws(()=>service.exportData());assert.throws(()=>service.setRemember(true));
  const state=service.leaveExample();assert.equal(state.settings.priceCt,30);assert.equal(state.days.length,1);assert.equal(state.connection.canReadMeasurements,false);
});
test('Deleted data cannot be restored by a late provider response',async()=>{
  const c=setup(),s=c.EnergyLocalStore.create({clock:()=>now});let finish;
  const model=data(c),registry={listSources:()=>[],getDay:()=>new Promise(resolve=>{finish=resolve;})};
  const service=c.EnergyLocalService.create({store:s,registry,clock:()=>now});service.load();
  const request=service.readSource({sourceId:'wienernetze.experimentalapi',meterId:model.meterId,date:model.entries[0].day.date});
  service.clear();finish({sourceId:'wienernetze.experimentalapi',kind:'provider',day:model.entries[0].day});
  await assert.rejects(request);assert.equal(service.snapshot().days.length,0);
});
test('Provider days replace corrected dates, reject mixed households, and remain distinct from connection authorization',async()=>{
  const c=setup(),s=c.EnergyLocalStore.create({clock:()=>now}),model=data(c),receipt={sourceId:'wienernetze.experimentalapi',kind:'provider',meterId:model.meterId,day:model.entries[0].day};
  const service=c.EnergyLocalService.create({store:s,registry:{listSources:()=>[],getDay:async()=>receipt},clock:()=>now});
  const query={sourceId:receipt.sourceId,meterId:model.meterId,date:receipt.day.date};
  await service.readSource(query);await service.readSource(query);assert.equal(service.snapshot().days.length,1);
  assert.equal(service.snapshot().connection.status,'not-connected');
  await assert.rejects(service.readSource({...query,meterId:'AT'+'1'.repeat(31)}));
});
test('A stale browser tab observes deletion and cannot silently restore the erased household',()=>{
  const c=setup(),map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const first=c.EnergyLocalStore.create({adapter:c.EnergyLocalStore.browserAdapter(storage),clock:()=>now});first.load();first.save(data(c));first.setRemember(true);
  const second=c.EnergyLocalStore.create({adapter:c.EnergyLocalStore.browserAdapter(storage),clock:()=>now});const old=second.load().data;
  first.clear();assert.throws(()=>second.save(old));assert.equal(second.maintain().data.entries.length,0);
  assert.equal(storage.getItem(c.EnergyLocalStore.KEY),null);assert.ok(storage.getItem(c.EnergyLocalStore.KEY+'.deletion'));
});

test('Weekly analysis uses the selected household day and only its exact retained reference',()=>{
  const c=setup(),s=c.EnergyLocalStore.create({clock:()=>now}),model=data(c);
  const reference=c.EnergyDayAnalysis.example(Date.parse('2026-11-25T12:00:00Z'));delete reference.demo;
  reference.intervals.forEach(row=>{row.kwh/=2;});
  model.entries.push({sourceId:'wienernetze.experimentalapi',receivedAt:now,day:reference});
  s.load();s.save(model);
  const service=c.EnergyLocalService.create({store:s,registry:{listSources:()=>[]},clock:()=>now});
  const current=service.snapshot();
  assert.equal(current.summary.comparison.status,'available');
  assert.equal(current.summary.comparison.referenceDate,'2026-11-24');
  assert.ok(Math.abs(current.summary.comparison.percentageChange-100)<1e-10);
  assert.equal(service.selectDay('2026-11-24').summary.comparison.status,'missing-reference');
  const example=service.example();
  assert.equal(example.summary.comparison.status,'available');
  assert.ok(Math.abs(example.summary.comparison.percentageChange-25)<1e-10);
  assert.equal(s.maintain().data.entries.length,2);
  const own=service.leaveExample();
  assert.equal(own.selectedDay.date,'2026-11-24');
  assert.equal(own.summary.comparison.status,'missing-reference');
  service.clear();
  assert.equal(service.snapshot().summary,null);
});

test('A week comparison expires with its measurement days and does not keep a hidden reference',()=>{
  const c=setup();let time=now;
  const s=c.EnergyLocalStore.create({clock:()=>time}),model=data(c);
  const reference=c.EnergyDayAnalysis.example(Date.parse('2026-11-25T12:00:00Z'));delete reference.demo;
  model.entries.push({sourceId:'wienernetze.experimentalapi',receivedAt:now,day:reference});
  s.load();s.save(model);
  const service=c.EnergyLocalService.create({store:s,registry:{listSources:()=>[]},clock:()=>time});
  assert.equal(service.snapshot().summary.comparison.status,'available');
  time+=24*86400000;
  const later=service.snapshot();
  assert.equal(later.days.length,1);
  assert.equal(later.summary.comparison.status,'missing-reference');
});

test('Stored provenance uses the fixed provider policy even offline; unknown and non-provider sources fail closed',()=>{
  const c=setup(),model=data(c);
  const offline=c.EnergySourceRegistry.create({}, {runtime:'android'});
  assert.equal(offline.describe('wienernetze.experimentalapi').available,false);
  assert.equal(c.EnergyLocalStore.normalize(model,now).entries.length,1);
  for(const sourceId of ['example','local.history','wienernetze.portal','netz-noe.api','https://example.invalid','__proto__',null]){
    const invalid=data(c);invalid.entries[0].sourceId=sourceId;
    assert.throws(()=>c.EnergyLocalStore.normalize(invalid,now));
  }
  const raw=JSON.stringify(model),adapter=c.EnergyLocalStore.memoryAdapter();adapter.write(raw);
  vm.runInContext('globalThis.EnergySourceRegistry=undefined',c);
  assert.equal(vm.runInContext('typeof globalThis.EnergySourceRegistry',c),'undefined');
  const store=c.EnergyLocalStore.create({adapter,clock:()=>now});
  assert.equal(store.load().storageStatus,'unavailable');
  assert.throws(()=>store.save(model));assert.equal(adapter.read(),raw);
  assert.equal(c.EnergyLocalStore.normalize(c.EnergyLocalStore.blank(),now).entries.length,0);
});

test('Core and history accept a future reviewed policy entry without provider literals in either consumer',async()=>{
  const c=setup(),sourceId='synthetic.reviewed-provider',original=c.EnergySourceRegistry;
  // Test-only policy injection represents a future source-code addition, not a
  // runtime plugin or user-supplied URL. This source is absent from every app build.
  const synthetic=Object.freeze({id:sourceId,kind:'provider'});
  c.EnergySourceRegistry=Object.freeze({...original,
    providerDefinition:id=>id===sourceId?synthetic:original.providerDefinition(id)});
  const model=data(c),day=model.entries[0].day;
  const adapter=c.EnergyLocalStore.memoryAdapter(),store=c.EnergyLocalStore.create({adapter,clock:()=>now});
  let reply={sourceId,kind:'provider',meterId:model.meterId,day};
  const registry={listSources:()=>[],getDay:async()=>reply};
  const service=c.EnergyLocalService.create({store,registry,clock:()=>now});
  const query={sourceId,meterId:model.meterId,date:day.date};
  await service.readSource(query);service.setRemember(true);
  assert.equal(JSON.parse(service.exportData()).entries[0].sourceId,sourceId);
  const reopened=c.EnergyLocalStore.create({adapter,clock:()=>now}).load();
  assert.equal(reopened.data.entries[0].sourceId,sourceId);
  const corrected=JSON.parse(JSON.stringify(day));corrected.intervals[0].kwh=0;
  reply={...reply,day:corrected};await service.readSource(query);
  assert.equal(service.snapshot().days.length,1);assert.equal(service.snapshot().selectedDay.intervals[0].kwh,0);
  reply={...reply,meterId:'AT'+'1'.repeat(31)};
  await assert.rejects(service.readSource(query));
  assert.equal(service.snapshot().meterId,model.meterId);
});

test('Real registry rejects revoked and replaced grants before a delayed day can reach the history',async()=>{
  for(const transition of ['revoked','replaced','deleted']){
    const c=setup(),model=data(c),sourceId='wienernetze.experimentalapi';let authorized=true,finish,started;
    const ready=new Promise(resolve=>{started=resolve;});
    const registry=c.EnergySourceRegistry.create({[sourceId]:{
      isAuthorized:async()=>authorized,listDates:async()=>[model.entries[0].day.date],
      getDay:()=>{started();return new Promise(resolve=>{finish=resolve;});}
    }});
    const store=c.EnergyLocalStore.create({clock:()=>now}),service=c.EnergyLocalService.create({store,registry,clock:()=>now});
    const pending=service.readSource({sourceId,meterId:model.meterId,date:model.entries[0].day.date});
    const rejected=assert.rejects(pending);
    await ready;
    authorized=false;
    if(transition==='replaced') {service.invalidatePending();authorized=true;}
    if(transition==='deleted') service.clear();
    finish({meterId:model.meterId,day:model.entries[0].day});await rejected;
    assert.equal(service.snapshot().days.length,0,transition);
    assert.equal(service.snapshot().meterId,null,transition);
  }
});

test('A discarded read cannot keep or release the guard belonging to a newer grant',async()=>{
  const c=setup(),model=data(c),sourceId='wienernetze.experimentalapi',replies=[];
  const registry={listSources:()=>[],getDay:()=>new Promise(resolve=>{replies.push(resolve);})};
  const service=c.EnergyLocalService.create({store:c.EnergyLocalStore.create({clock:()=>now}),registry,clock:()=>now});
  const query={sourceId,meterId:model.meterId,date:model.entries[0].day.date};
  const receipt={sourceId,kind:'provider',meterId:model.meterId,day:model.entries[0].day};
  const old=service.readSource(query),oldCheck=assert.rejects(old);
  service.invalidatePending();
  const current=service.readSource(query);
  assert.equal(replies.length,2);
  replies[0](receipt);await oldCheck;
  await assert.rejects(service.readSource(query),/Eine Abfrage/);
  assert.equal(replies.length,2);
  replies[1](receipt);await current;
  assert.equal(service.snapshot().days.length,1);
});
