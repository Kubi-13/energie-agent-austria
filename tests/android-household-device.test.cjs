/* Android-host simulation with real backup WebCrypto, not a physical Keystore test. */
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {webcrypto,randomBytes}=require('node:crypto');
const NOW=Date.parse('2026-12-04T12:00:00Z'),DAY=86400000;
const METER='AT9999990000000000000000000000001',OTHER='AT9999990000000000000000000000002';
const clone=value=>JSON.parse(JSON.stringify(value));

function nativeDisk(){
  let value=null,owner=randomBytes(16).toString('hex'),counter=0,writeFault=false,removeFault=false,race=null;
  const calls={read:0,write:0,remove:0,legacy:0,legacyKey:0,network:0};
  const legacy=Buffer.from('SYNTHETIC-OLD-PROFILE-CIPHERTEXT-DO-NOT-OPEN'),legacyBefore=Buffer.from(legacy);
  const revision=()=>owner+'-'+counter;
  function externalSet(next){value=next;counter++;}
  const host={
    read(){calls.read++;return JSON.stringify({ok:true,value,revision:revision()});},
    write(text,expectedRevision){
      calls.write++;
      if(race){const action=race;race=null;action();}
      if(expectedRevision!==revision())return JSON.stringify({ok:false,revision:revision()});
      counter++;
      if(writeFault)return JSON.stringify({ok:false,revision:revision()});
      value=text;return JSON.stringify({ok:true,revision:revision()});
    },
    remove(expectedRevision){
      calls.remove++;
      if(expectedRevision!==revision())return JSON.stringify({ok:false,revision:revision()});
      counter++;
      if(removeFault)return JSON.stringify({ok:false,revision:revision()});
      value=null;return JSON.stringify({ok:true,revision:revision()});
    }
  };
  const forbiddenHost=new Proxy({}, {get(){calls.legacy++;assert.fail('The new household must not access the old profile or invoice bridge');}});
  return {host,calls,forbiddenHost,value:()=>value,revision,externalSet,
    failWrites:()=>{writeFault=true;},failRemove:()=>{removeFault=true;},raceWrite:action=>{race=action;},
    rotateOwner(){owner=randomBytes(16).toString('hex');counter=0;},
    assertIsolation(){assert.deepEqual(legacy,legacyBefore);assert.equal(calls.legacy,0);assert.equal(calls.legacyKey,0);assert.equal(calls.network,0);}
  };
}
function android({disk=nativeDisk(),now=NOW}={}){
  let time=now;
  class Clock extends Date{static now(){return time;}}
  const deniedNetwork=()=>{disk.calls.network++;assert.fail('An Android household backup must work without network');};
  const c=vm.createContext({Date:Clock,Intl,URL,TextEncoder,TextDecoder,AbortController,AbortSignal,DOMException,
    atob,btoa,crypto:webcrypto,location:new URL('https://appassets.androidplatform.net/assets/day.html'),
    HouseholdHost:disk.host,EnergyAndroidHost:disk.forbiddenHost,InvoiceSetupHost:disk.forbiddenHost,
    LegacyKeystore:{getKey(){disk.calls.legacyKey++;assert.fail('The legacy key must not be used');}},
    localStorage:new Proxy({}, {get(){assert.fail('No plaintext browser-storage fallback');}}),
    fetch:deniedNetwork,XMLHttpRequest:deniedNetwork,WebSocket:deniedNetwork,navigator:{sendBeacon:deniedNetwork}});
  for(const name of ['operator-directory','day-analysis','agent-port','comfort-analysis','source-registry',
    'local-store','local-service','backup-crypto','backup-data','backup-port'])
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../android/web/household-platform.js'),'utf8'),c);
  const lease=c.EnergyAndroidHousehold.acquire();assert.equal(lease.mode,'android-household');
  const store=c.EnergyLocalStore.create({adapter:lease.storageAdapter,clock:()=>time});
  const registry=c.EnergySourceRegistry.create({}, {runtime:'android'});
  const service=c.EnergyLocalService.create({store,registry,clock:()=>time});
  service.load();
  const port=c.EnergyBackupPort.forService(service);
  function seed({supplier='Erfundener Haushalt A',meter=METER,days=8}={}){
    const data=c.EnergyLocalStore.blank();data.meterId=meter;data.invoiceSetup={meterId:meter,operatorId:'wienernetze'};
    data.contract={...data.contract,supplier,tariff:'Erfundener Tarif',contractNumber:'ERFUNDEN-ANDROID-14'};
    data.settings.priceCt=33.75;data.settings.simpleView=true;
    data.entries=Array.from({length:days},(_,index)=>{
      const day=c.EnergyDayAnalysis.example(time-index*DAY);delete day.demo;
      return {sourceId:'wienernetze.experimentalapi',receivedAt:time,day};
    });
    // Invented own-profile fixtures only; production never relabels a demo as a household.
    store.save(data);service.setRemember(true);return data;
  }
  return {c,disk,lease,store,service,port,seed,setTime(value){time=value;},close(){port.close();service.invalidatePending();lease.close();}};
}
async function backup(source,{example=false}={}){
  const packet=await source.port.prepare({example}),code=await source.c.EnergyBackupCrypto.createCode();
  return {packet,code,file:await source.c.EnergyBackupCrypto.seal(packet.text,code)};
}
async function preview(target,packet){return target.port.preview(await target.c.EnergyBackupCrypto.open(packet.file,packet.code));}
function corrupt(file){const prefix='EAA-BACKUP-1:',value=JSON.parse(file.slice(prefix.length));value.data=(value.data[0]==='A'?'B':'A')+value.data.slice(1);return prefix+JSON.stringify(value);}

test('A complete encrypted Android household backup restores on device B, survives cold start and keeps local agent output',async()=>{
  const a=android(),b=android();a.seed();b.service.setRemember(true);
  const packet=await backup(a),beforeA=a.disk.value(),beforeB=b.disk.value();
  assert.equal(packet.file.includes(METER),false);assert.equal(packet.file.includes('ERFUNDEN-ANDROID-14'),false);
  const review=await preview(b,packet);assert.equal(review.summary.dayCount,8);assert.equal(b.disk.value(),beforeB);
  await assert.rejects(b.port.commit(review.id,{confirmed:false}),{code:'backup-confirmation-required'});
  assert.equal(b.disk.value(),beforeB);
  await b.port.commit(review.id,{confirmed:true});
  assert.deepEqual(JSON.parse(b.service.backupSnapshot().text),JSON.parse(a.service.backupSnapshot().text));
  assert.deepEqual(clone(b.service.snapshot().summary),clone(a.service.snapshot().summary));
  assert.equal(b.service.snapshot().connection.canReadMeasurements,false);
  assert.equal(b.service.snapshot().settings.priceCt,33.75);assert.equal(b.service.snapshot().settings.simpleView,true);
  assert.equal(a.disk.value(),beforeA);const saved=b.disk.value();b.close();
  const restarted=android({disk:b.disk});
  assert.equal(restarted.service.snapshot().contract.contractNumber,'ERFUNDEN-ANDROID-14');
  assert.equal(restarted.service.snapshot().days.length,8);
  assert.deepEqual(JSON.parse(restarted.service.backupSnapshot().text),JSON.parse(saved));
  assert.deepEqual(clone(restarted.service.snapshot().summary),clone(a.service.snapshot().summary));
  a.disk.assertIsolation();b.disk.assertIsolation();
});

test('Wrong code, tampered file and authenticated invalid data never change Android household storage',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B',meter:OTHER});
  const packet=await backup(a),before=b.disk.value(),revision=b.disk.revision();
  await assert.rejects(preview(b,{...packet,code:await b.c.EnergyBackupCrypto.createCode()}),{code:'backup-open-failed'});
  await assert.rejects(preview(b,{...packet,file:corrupt(packet.file)}),{code:'backup-open-failed'});
  const illegal=JSON.parse(packet.packet.text);illegal.data.apiKey='invented-secret-only';
  await assert.rejects(preview(b,{...packet,file:await a.c.EnergyBackupCrypto.seal(JSON.stringify(illegal),packet.code)}),{code:'backup-invalid-data'});
  assert.equal(b.disk.value(),before);assert.equal(b.disk.revision(),revision);a.disk.assertIsolation();b.disk.assertIsolation();
});

test('Confirmed full replacement replaces exactly the new Android household and never the separate legacy profile',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B',meter:OTHER,days:3});
  const before=b.disk.value(),packet=await backup(a),review=await preview(b,packet);
  assert.equal(review.summary.replacesExisting,true);assert.equal(review.summary.meterLabel,'…000001');
  assert.equal(b.disk.value(),before);assert.equal(b.service.snapshot().meterId,OTHER);
  await b.port.commit(review.id,{confirmed:true});
  const state=b.service.snapshot();assert.equal(state.meterId,METER);assert.equal(state.days.length,8);
  assert.equal(state.contract.supplier,'Erfundener Haushalt A');assert.equal(state.remembered,true);
  assert.deepEqual(JSON.parse(b.service.backupSnapshot().text),JSON.parse(a.service.backupSnapshot().text));
  assert.equal(b.disk.value().includes(OTHER),false);a.disk.assertIsolation();b.disk.assertIsolation();
});

test('Encrypted example recovery remains an isolated RAM exercise even with an existing Android household',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
  const packet=await backup(a,{example:true}),before=b.disk.value(),calls={...b.disk.calls},revision=b.disk.revision();
  const review=await preview(b,packet),result=await b.port.commit(review.id,{confirmed:true});
  assert.equal(result.example,true);assert.equal(result.remembered,false);assert.equal(result.dayCount,7);
  const day=JSON.parse(packet.packet.text).data.entries.at(-1).day;
  assert.equal(result.practice.totalKwh,b.c.EnergyDayAnalysis.summarize(day).totalKwh);
  assert.equal(b.disk.value(),before);assert.equal(b.disk.revision(),revision);
  assert.deepEqual(b.disk.calls,calls);a.disk.assertIsolation();b.disk.assertIsolation();
});

test('Cancelled, dismissed and expired confirmations cannot restore to the Android host',async()=>{
  for(const action of ['abort','close','expired']){
    const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
    const packet=await backup(a),review=await preview(b,packet),before=b.disk.value(),writes=b.disk.calls.write;
    const controller=new AbortController();if(action==='abort')controller.abort();
    if(action==='close')b.port.close();if(action==='expired')b.setTime(NOW+300000);
    await assert.rejects(b.port.commit(review.id,{confirmed:true,signal:controller.signal}));
    assert.equal(b.disk.value(),before);assert.equal(b.disk.calls.write,writes);b.disk.assertIsolation();
  }
});

test('An old Android backup applies retention on the new device without releasing the meter binding',async()=>{
  const a=android({now:NOW-31*DAY}),b=android();a.seed();b.service.setRemember(true);
  const review=await preview(b,await backup(a));assert.equal(review.summary.dayCount,0);assert.equal(review.summary.expiredDays,8);
  await b.port.commit(review.id,{confirmed:true});
  const state=b.service.snapshot();assert.equal(state.days.length,0);assert.equal(state.meterId,METER);
  assert.equal(state.contract.contractNumber,'ERFUNDEN-ANDROID-14');assert.equal(state.settings.priceCt,33.75);
  assert.equal(JSON.parse(b.disk.value()).entries.length,0);b.disk.assertIsolation();
});

test('Android compare-and-swap refuses an intervening native write and changed-back values before restore',async()=>{
  for(const mutation of ['changed','aba','new-owner']){
    const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
    const review=await preview(b,await backup(a)),before=b.disk.value();
    if(mutation==='changed'){
      const newer=JSON.parse(before);newer.contract.supplier='Erfundene Änderung auf Gerät B';b.disk.externalSet(JSON.stringify(newer));
    }else if(mutation==='aba'){b.disk.externalSet(null);b.disk.externalSet(before);}
    else b.disk.rotateOwner();
    const current=b.disk.value();
    await assert.rejects(b.port.commit(review.id,{confirmed:true}));
    assert.equal(b.disk.value(),current);b.disk.assertIsolation();
  }
});

test('Native CAS closes the check-to-write race and stale adapters cannot delete another lease update',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
  const review=await preview(b,await backup(a));
  const newer=JSON.parse(b.disk.value());newer.contract.supplier='Erfundene gleichzeitige Änderung';
  const saved=JSON.stringify(newer);b.disk.raceWrite(()=>b.disk.externalSet(saved));
  await assert.rejects(b.port.commit(review.id,{confirmed:true}));assert.equal(b.disk.value(),saved);
  const first=b.c.EnergyAndroidHousehold.acquire();first.storageAdapter.read();
  const second=b.c.EnergyAndroidHousehold.acquire();second.storageAdapter.read();second.storageAdapter.write(saved);
  await assert.rejects(async()=>first.storageAdapter.remove());assert.equal(b.disk.value(),saved);
  first.close();second.close();b.disk.assertIsolation();
});

test('Failed Android persistence retains previous memory and durable household; failed deletion does not claim success',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
  const review=await preview(b,await backup(a)),before=b.disk.value(),state=b.service.backupSnapshot().text;
  b.disk.failWrites();await assert.rejects(b.port.commit(review.id,{confirmed:true}));
  assert.equal(b.disk.value(),before);assert.equal(JSON.stringify(b.store.maintain().data),state);
  // The failed mutation remains rejected. A fresh, successful read can still
  // verify the previous saved copy without probing availability by writing it.
  assert.equal(b.service.snapshot().storageStatus,'saved');
  assert.throws(()=>b.service.saveContract({supplier:'Not persisted after the read'}));
  assert.equal(b.disk.value(),before);
  b.disk.failRemove();assert.throws(()=>b.service.clear());assert.equal(b.disk.value(),before);
  b.disk.assertIsolation();
});

test('A closed Android lease rejects late restore writes without falling back to legacy or browser storage',async()=>{
  const a=android(),b=android();a.seed();b.seed({supplier:'Erfundener Haushalt B'});
  const review=await preview(b,await backup(a)),before=b.disk.value(),writes=b.disk.calls.write;
  b.lease.close();await assert.rejects(b.port.commit(review.id,{confirmed:true}));
  assert.equal(b.disk.value(),before);assert.equal(b.disk.calls.write,writes);b.disk.assertIsolation();
});
