const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const NOW=Date.parse('2026-12-04T12:00:00Z'),DAY=86400000,METER='AT9999990000000000000000000000001';
function environment(){
  let time=NOW;const c=vm.createContext({Intl,Date,crypto:webcrypto,fetch(){assert.fail('No network');}});
  for(const name of ['operator-directory','day-analysis','source-registry','local-store','local-service','backup-data','backup-port'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  const model=()=>{const p=c.EnergyLocalStore.blank();p.meterId=METER;p.contract.supplier='Erfundener Haushalt';const d=c.EnergyDayAnalysis.example(time);delete d.demo;p.entries=[{sourceId:'wienernetze.experimentalapi',receivedAt:time,day:d}];return p;};
  function household(data,{failWrite=false}={}){let saved=null;const adapter={read:()=>saved,write(value){if(failWrite)throw Error('private disk diagnostic');saved=value;},remove(){saved=null;}};
    const store=c.EnergyLocalStore.create({adapter,clock:()=>time});store.load();if(data)store.save(data);
    const service=c.EnergyLocalService.create({store,clock:()=>time,registry:{listSources:()=>[]}});
    const port=c.EnergyBackupPort.create({clock:()=>time,target:{async read(){const s=service.backupSnapshot();return {data:JSON.parse(s.text),proof:JSON.stringify([s.generation,s.revision,s.text]),hasData:s.hasData};},async replace(data,{proof,confirmed,isActive}){assert.equal(isActive(),true);const [expectedGeneration,expectedRevision,expectedText]=JSON.parse(proof);return service.restoreBackup(JSON.stringify(data),{confirmed,expectedGeneration,expectedRevision,expectedText});}}});
    return {store,service,port,raw:()=>saved};}
  return {c,model,household,setTime:value=>time=value};
}
test('Device A payload restores on independent device B only after explicit one-time confirmation',async()=>{
  const e=environment(),a=e.household(e.model()),b=e.household();a.service.setRemember(true);b.service.setRemember(true);
  const packet=await a.port.prepare(),before=b.raw(),preview=await b.port.preview(packet.text);
  assert.equal(b.raw(),before);assert.equal(preview.summary.dayCount,1);assert.equal(preview.summary.meterLabel,'…000001');
  await assert.rejects(b.port.commit(preview.id,{confirmed:'true'}));assert.equal(b.raw(),before);
  await b.port.commit(preview.id,{confirmed:true});assert.equal(b.service.snapshot().meterId,METER);assert.equal(b.service.snapshot().contract.supplier,'Erfundener Haushalt');
  await assert.rejects(b.port.commit(preview.id,{confirmed:true}));assert.equal(a.raw(),b.raw());
});
test('Practice exports and restores never read or write the personal target',async()=>{
  const {c}=environment();let touches=0;const target={read(){touches++;throw Error('Never read own profile');},replace(){touches++;throw Error('Never write own profile');}};
  const p=c.EnergyBackupPort.create({target,clock:()=>NOW});const packet=await p.prepare({example:true}),preview=await p.preview(packet.text),result=await p.commit(preview.id,{confirmed:true});
  assert.equal(preview.summary.example,true);assert.equal(result.example,true);assert.equal(result.dayCount,7);assert.equal(touches,0);
});
test('Example backup includes seven consecutive Vienna dates across both clock changes',()=>{
  const {c}=environment();
  for(const [clock,firstDate,lastDate,clockChange,quarters] of [
    ['2026-03-29T22:30:00Z','2026-03-23','2026-03-29','2026-03-29',92],
    ['2026-10-25T22:30:00Z','2026-10-18','2026-10-24',null,null],
    ['2026-10-26T22:30:00Z','2026-10-19','2026-10-25','2026-10-25',100]
  ]){
    const now=Date.parse(clock);
    const {data,summary}=c.EnergyBackupData.unpack(c.EnergyBackupData.example(now),{now});
    const days=data.entries.map(entry=>entry.day).sort((a,b)=>a.date.localeCompare(b.date));
    const origin=Date.parse(firstDate+'T00:00:00Z');
    assert.equal(summary.dayCount,7);
    assert.equal(days.at(-1).date,lastDate);
    assert.deepEqual(Array.from(days,day=>day.date),Array.from({length:7},(_,i)=>new Date(origin+i*DAY).toISOString().slice(0,10)));
    if(clockChange)assert.equal(days.find(day=>day.date===clockChange).intervals.length,quarters);
  }
});
test('Read-only inspection validates own files in every mode without reading or writing a destination',async()=>{
  const e=environment(),text=e.c.EnergyBackupData.pack('household',e.model(),{now:NOW});
  for(const mode of ['household','invoice-setup','example']){
    let touches=0;const port=e.c.EnergyBackupPort.create({mode,clock:()=>NOW,target:{read(){touches++;throw Error('Forbidden read');},replace(){touches++;throw Error('Forbidden write');}}});
    const result=await port.inspect(text);assert.equal(result.summary.example,false);assert.equal(result.summary.dayCount,1);assert.equal(result.summary.replacesExisting,false);
    assert.deepEqual(Object.keys(result),['summary']);assert.equal(touches,0);
    await assert.rejects(port.commit('a'.repeat(32),{confirmed:true}),{code:'backup-confirmation-required'});
    assert.throws(()=>port.inspect('{"private":"malformed"}'),{code:'backup-invalid-data'});
    assert.throws(()=>port.inspect(text,{signal:{aborted:true}}),{code:'backup-cancelled'});
    port.close();assert.throws(()=>port.inspect(text),{code:'backup-cancelled'});assert.equal(touches,0);
  }
});
test('Inspection does not create, replace or consume a confirmation-bound restore preview',async()=>{
  const e=environment(),source=e.household(e.model()),target=e.household(),packet=await source.port.prepare();
  const preview=await target.port.preview(packet.text);
  const inspected=await target.port.inspect(e.c.EnergyBackupData.example(NOW));assert.equal(inspected.summary.example,true);
  const result=await target.port.commit(preview.id,{confirmed:true});assert.equal(result.dayCount,1);assert.equal(result.kind,'household');assert.equal(result.remembered,false);
  await assert.rejects(target.port.commit(preview.id,{confirmed:true}),{code:'backup-confirmation-required'});
});
test('Restoring an old backup applies current retention and preserves household identity',()=>{
  const e=environment();e.setTime(NOW-31*DAY);const text=e.c.EnergyBackupData.pack('household',e.model(),{now:NOW-31*DAY});
  const opened=e.c.EnergyBackupData.unpack(text,{now:NOW});assert.equal(opened.data.entries.length,0);assert.equal(opened.summary.expiredDays,1);assert.equal(opened.data.meterId,METER);
});
test('Unexpected metadata, secrets, malformed scope and future timestamps cannot enter a backup payload',()=>{
  const e=environment(),valid=JSON.parse(e.c.EnergyBackupData.pack('household',e.model(),{now:NOW}));
  for(const edit of [b=>b.apiKey='invented-secret',b=>b.data.apiKey='invented-secret',b=>b.example='true',b=>b.kind='credential',b=>b.createdAt=NOW+300001,b=>b.data.entries[0].day.accessToken='invented-secret']){
    const b=JSON.parse(JSON.stringify(valid));edit(b);assert.throws(()=>e.c.EnergyBackupData.unpack(JSON.stringify(b),{now:NOW}));
  }
});
test('Preview is invalid after edits or deletion, even when the target returns to the same blank value',async()=>{
  for(const action of ['edit','delete']){
    const e=environment(),source=e.household(e.model()),target=e.household();const packet=await source.port.prepare(),preview=await target.port.preview(packet.text);
    if(action==='edit')target.service.saveContract({supplier:'Andere erfundene Daten'});else target.service.clear();
    const before=target.service.backupSnapshot().text;await assert.rejects(target.port.commit(preview.id,{confirmed:true}),{code:'backup-target-changed'});assert.equal(target.service.backupSnapshot().text,before);
  }
});
test('Preview expires at five minutes, backwards time and explicit dismissal revoke it',async()=>{
  for(const elapsed of [300000,-1]){const e=environment(),a=e.household(e.model()),b=e.household(),packet=await a.port.prepare(),p=await b.port.preview(packet.text);e.setTime(NOW+elapsed);await assert.rejects(b.port.commit(p.id,{confirmed:true}),{code:'backup-preview-expired'});assert.equal(b.service.snapshot().meterId,null);}
  const e=environment(),a=e.household(e.model()),b=e.household(),p=await b.port.preview((await a.port.prepare()).text);b.port.discard(p.id);await assert.rejects(b.port.commit(p.id,{confirmed:true}));
});
test('Example-only and Android setup destinations reject unsupported own household imports',async()=>{
  const e=environment(),packet=await e.household(e.model()).port.prepare();let calls=0;
  const practice=e.c.EnergyBackupPort.create({mode:'example',clock:()=>NOW});await assert.rejects(practice.preview(packet.text),{code:'backup-example-only'});
  const native=e.c.EnergyBackupPort.create({mode:'invoice-setup',clock:()=>NOW,target:{read(){calls++;},replace(){calls++;}}});await assert.rejects(native.preview(packet.text),{code:'backup-scope-unavailable'});assert.equal(calls,0);
});
test('Setup-only import preserves household contract/history and rejects conflicting meters before confirmation',async()=>{
  const e=environment(),target=e.household(e.model());const before=JSON.parse(target.service.backupSnapshot().text);
  const text=e.c.EnergyBackupData.pack('invoice-setup',{version:1,meterId:METER,operatorId:'wienernetze'},{now:NOW});const p=await target.port.preview(text);await target.port.commit(p.id,{confirmed:true});
  const after=JSON.parse(target.service.backupSnapshot().text);assert.deepEqual(after.contract,before.contract);assert.deepEqual(after.entries,before.entries);assert.equal(after.invoiceSetup.meterId,METER);
  const other=e.c.EnergyBackupData.pack('invoice-setup',{version:1,meterId:'AT9999990000000000000000000000002',operatorId:'wienernetze'},{now:NOW});await assert.rejects(target.port.preview(other),{code:'backup-meter-mismatch'});
});
test('Closing while the target is being checked prevents a late commit',async()=>{
  const e=environment(),packet=await e.household(e.model()).port.prepare();let reads=0,release,writes=0;
  const state={data:e.c.EnergyLocalStore.blank(),proof:'unchanged',hasData:false};
  const port=e.c.EnergyBackupPort.create({clock:()=>NOW,target:{read(){reads++;return reads===1?state:new Promise(r=>release=r);},replace(){writes++;}}});
  const preview=await port.preview(packet.text),pending=port.commit(preview.id,{confirmed:true});port.close();release(state);await assert.rejects(pending);assert.equal(writes,0);
});
