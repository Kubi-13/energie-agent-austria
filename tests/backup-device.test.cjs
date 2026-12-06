/* Two isolated JavaScript devices with real WebCrypto. No browser/physical-device claim. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

const NOW = Date.parse('2026-12-04T12:00:00Z'), DAY = 86400000;
const METER = 'AT9999990000000000000000000000001';
const OTHER = 'AT9999990000000000000000000000002';
const clone = value => JSON.parse(JSON.stringify(value));
function disk() {
  let text = null, writes = 0, rejected = false;
  return {
    read: () => text,
    write(value) {if (rejected) throw Error('Invented device disk failure'); text = value; writes++;},
    remove() {text = null; writes++;},
    writes: () => writes,
    failWrites: () => {rejected = true;}
  };
}
function device(name, {now = NOW, adapter = disk()} = {}) {
  let time = now;
  class Clock extends Date {static now() {return time;}}
  const c = vm.createContext({Date:Clock, Intl, URL, TextEncoder, TextDecoder,
    AbortController, AbortSignal, DOMException, atob, btoa, crypto:webcrypto,
    location:new URL('https://' + name + '.example.invalid/day.html'),
    fetch() {assert.fail('A device replacement must not contact a network');},
    localStorage:new Proxy({}, {get() {assert.fail('Only the injected local device store is allowed');}})
  });
  for (const name of ['operator-directory', 'day-analysis', 'agent-port', 'comfort-analysis',
    'source-registry', 'local-store', 'local-service', 'backup-crypto', 'backup-data', 'backup-port']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/modules', name + '.js'), 'utf8'), c);
  }
  const store = c.EnergyLocalStore.create({adapter, clock:() => time});
  const registry = {listSources:() => [], getDay() {assert.fail('No provider access during local restore');}};
  const service = c.EnergyLocalService.create({store, registry, clock:() => time});
  service.load();
  const port = c.EnergyBackupPort.forService(service);
  function seed({supplier='Erfundener Haushalt A', price=31.5, meter=METER, days=8} = {}) {
    const data = c.EnergyLocalStore.blank();
    data.meterId = meter;
    data.invoiceSetup = {meterId:meter, operatorId:'wienernetze'};
    data.contract = {...data.contract, supplier, tariff:'Erfundener Tarif', contractNumber:'ERFUNDEN-123'};
    data.settings.priceCt = price;
    data.settings.simpleView = true;
    data.entries = Array.from({length:days}, (_, i) => {
      const day = c.EnergyDayAnalysis.example(time - i * DAY); delete day.demo;
      return {sourceId:'wienernetze.experimentalapi', receivedAt:time, day};
    });
    store.save(data); service.setRemember(true);
  }
  return {c, store, service, port, adapter, seed, setTime(value) {time=value;}};
}
async function encryptFrom(source, {example=false} = {}) {
  const packet = await source.port.prepare({example});
  const code = await source.c.EnergyBackupCrypto.createCode();
  const file = await source.c.EnergyBackupCrypto.seal(packet.text, code);
  return {code, file, packet};
}
async function previewOn(target, backup) {
  const clear = await target.c.EnergyBackupCrypto.open(backup.file, backup.code);
  return target.port.preview(clear);
}
function corruptedCiphertext(file) {
  const prefix='EAA-BACKUP-1:', body=JSON.parse(file.slice(prefix.length));
  body.data=(body.data[0]==='A'?'B':'A')+body.data.slice(1);
  return prefix+JSON.stringify(body);
}

test('Real encrypted backup moves A to B across origins, requires confirmation, preserves analysis and cold-starts offline', async () => {
  const a=device('old-device'), b=device('new-device'); a.seed(); b.service.setRemember(true);
  const sourceBefore=a.adapter.read(), targetBefore=b.adapter.read();
  const backup=await encryptFrom(a);
  for (const privateText of [METER, 'ERFUNDEN-123', 'Erfundener Haushalt A', backup.code]) {
    assert.equal(backup.file.includes(privateText), false);
  }
  const preview=await previewOn(b, backup);
  assert.equal(preview.summary.dayCount, 8);
  assert.equal(preview.summary.meterLabel, '…000001');
  assert.equal(b.adapter.read(), targetBefore);
  await assert.rejects(b.port.commit(preview.id, {confirmed:false}), {code:'backup-confirmation-required'});
  assert.equal(b.adapter.read(), targetBefore);
  await b.port.commit(preview.id, {confirmed:true});
  assert.equal(a.adapter.read(), sourceBefore);
  assert.deepEqual(JSON.parse(b.service.backupSnapshot().text), JSON.parse(a.service.backupSnapshot().text));
  assert.deepEqual(clone(b.service.snapshot().summary), clone(a.service.snapshot().summary));
  assert.equal(b.service.snapshot().connection.status, 'not-connected');
  assert.equal(b.service.snapshot().settings.simpleView, true);
  assert.equal(b.service.snapshot().settings.priceCt, 31.5);
  await assert.rejects(b.port.commit(preview.id, {confirmed:true}), {code:'backup-confirmation-required'});
  const restarted=device('new-device-restarted', {adapter:b.adapter});
  assert.equal(restarted.service.snapshot().meterId, METER);
  assert.equal(restarted.service.snapshot().days.length, 8);
  assert.deepEqual(clone(restarted.service.snapshot().summary), clone(b.service.snapshot().summary));
});

test('Wrong recovery code, changed ciphertext and authenticated invalid payloads never overwrite the new device', async () => {
  const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B', meter:OTHER});
  const backup=await encryptFrom(a), before=b.adapter.read(), writes=b.adapter.writes();
  const wrongCode=await b.c.EnergyBackupCrypto.createCode();
  await assert.rejects(previewOn(b, {...backup, code:wrongCode}), {code:'backup-open-failed'});
  await assert.rejects(previewOn(b, {...backup, file:corruptedCiphertext(backup.file)}), {code:'backup-open-failed'});
  await assert.rejects(previewOn(b, {...backup, file:backup.file+'\n'}), {code:'backup-invalid-file'});
  for (const corrupt of [body => body.data.password='invented-secret',
    body => body.kind='authorization', body => body.data.entries[0].day.intervals[0].kwh=-1]) {
    const body=JSON.parse(backup.packet.text); corrupt(body);
    const forged=await a.c.EnergyBackupCrypto.seal(JSON.stringify(body), backup.code);
    await assert.rejects(previewOn(b, {...backup, file:forged}), {code:'backup-invalid-data'});
  }
  assert.equal(b.adapter.read(), before); assert.equal(b.adapter.writes(), writes);
});

test('An encrypted practice file is a rehearsal: personal source and target stores stay untouched', async () => {
  const a=device('old-device'), b=device('new-device');
  a.seed(); b.seed({supplier:'Erfundener Haushalt B', meter:OTHER});
  const beforeA=a.adapter.read(), beforeB=b.adapter.read(), writesA=a.adapter.writes(), writesB=b.adapter.writes();
  const backup=await encryptFrom(a, {example:true});
  let touches=0;
  const isolated=b.c.EnergyBackupPort.create({target:{read() {touches++; throw Error('Unexpected household read');},
    replace() {touches++; throw Error('Unexpected household write');}}});
  const clear=await b.c.EnergyBackupCrypto.open(backup.file, backup.code);
  const preview=await isolated.preview(clear);
  assert.equal(preview.summary.example, true);
  const result=await isolated.commit(preview.id, {confirmed:true});
  assert.equal(result.example, true); assert.equal(result.remembered, false); assert.equal(result.dayCount, 7);
  const expected=b.c.EnergyDayAnalysis.summarize(JSON.parse(clear).data.entries.at(-1).day);
  assert.deepEqual(clone(result.practice), {date:expected.date, totalKwh:expected.totalKwh,
    receivedIntervals:expected.receivedIntervals, expectedIntervals:expected.expectedIntervals});
  assert.deepEqual(Object.keys(result.practice).sort(), ['date','expectedIntervals','receivedIntervals','totalKwh']);
  // The result must be calculated from this file, not a separately generated example day.
  const edited=JSON.parse(clear); edited.data.entries.at(-1).day.intervals[0].kwh=1.337;
  const changedFile=await a.c.EnergyBackupCrypto.seal(JSON.stringify(edited), backup.code);
  const changedPreview=await isolated.preview(await b.c.EnergyBackupCrypto.open(changedFile, backup.code));
  const changedResult=await isolated.commit(changedPreview.id, {confirmed:true});
  assert.equal(changedResult.practice.totalKwh, b.c.EnergyDayAnalysis.summarize(edited.data.entries.at(-1).day).totalKwh);
  assert.notEqual(changedResult.practice.totalKwh, result.practice.totalKwh);
  assert.equal(touches, 0); assert.equal(a.adapter.read(), beforeA); assert.equal(b.adapter.read(), beforeB);
  assert.equal(a.adapter.writes(), writesA); assert.equal(b.adapter.writes(), writesB);
  const demo=b.c.EnergyBackupPort.create({mode:'example'}), actual=await encryptFrom(a);
  await assert.rejects(demo.preview(await b.c.EnergyBackupCrypto.open(actual.file, actual.code)), {code:'backup-example-only'});
});

test('A portable invoice setup merges only its scope; full households and other meters cannot enter a setup destination', async () => {
  const a=device('old-device'), b=device('new-device'); a.seed(); b.seed();
  const code=await a.c.EnergyBackupCrypto.createCode();
  const before=JSON.parse(b.service.backupSnapshot().text);
  const packet=a.c.EnergyBackupData.pack('invoice-setup', {version:1, meterId:METER, operatorId:'other'}, {now:NOW});
  const file=await a.c.EnergyBackupCrypto.seal(packet, code), preview=await previewOn(b, {file,code});
  await b.port.commit(preview.id, {confirmed:true});
  const after=JSON.parse(b.service.backupSnapshot().text);
  assert.deepEqual(after.contract, before.contract); assert.deepEqual(after.entries, before.entries);
  assert.deepEqual(after.settings, before.settings); assert.equal(after.invoiceSetup.operatorId, 'other');
  const other=a.c.EnergyBackupData.pack('invoice-setup', {version:1, meterId:OTHER, operatorId:'wienernetze'}, {now:NOW});
  await assert.rejects(previewOn(b, {code,file:await a.c.EnergyBackupCrypto.seal(other, code)}), {code:'backup-meter-mismatch'});
  let touches=0;
  const setupOnly=b.c.EnergyBackupPort.create({mode:'invoice-setup', target:{read() {touches++;}, replace() {touches++;}}});
  const full=await encryptFrom(a);
  await assert.rejects(setupOnly.preview(await b.c.EnergyBackupCrypto.open(full.file, full.code)), {code:'backup-scope-unavailable'});
  assert.equal(touches, 0);
});

test('Restore refuses a changed or changed-back target and never reuses a stale confirmation', async () => {
  for (const action of ['change', 'change-back', 'delete']) {
    const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B'});
    const backup=await encryptFrom(a), preview=await previewOn(b, backup);
    if (action==='delete') b.service.clear();
    else {
      b.service.saveContract({supplier:'Zwischenzeitlich geänderte Angabe'});
      if (action==='change-back') b.service.saveContract({supplier:'Erfundener Haushalt B'});
    }
    const before=b.service.backupSnapshot().text, raw=b.adapter.read();
    await assert.rejects(b.port.commit(preview.id, {confirmed:true}), {code:'backup-target-changed'}, action);
    assert.equal(b.service.backupSnapshot().text, before); assert.equal(b.adapter.read(), raw);
  }
});

test('Device replacement enforces current retention while preserving the original meter and contract', async () => {
  const a=device('old-device', {now:NOW-31*DAY}), b=device('new-device'); a.seed();
  const backup=await encryptFrom(a), preview=await previewOn(b, backup);
  assert.equal(preview.summary.dayCount, 0); assert.equal(preview.summary.expiredDays, 8);
  await b.port.commit(preview.id, {confirmed:true});
  assert.equal(b.service.snapshot().days.length, 0); assert.equal(b.service.snapshot().meterId, METER);
  assert.equal(b.service.snapshot().contract.contractNumber, 'ERFUNDEN-123');
  assert.equal(b.service.snapshot().remembered, false);
  assert.equal(b.adapter.read(), null);
});

test('Expired, dismissed and aborted confirmations do not modify an existing device', async () => {
  for (const action of ['expiry', 'clock-back', 'close', 'abort']) {
    const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B'});
    const backup=await encryptFrom(a), preview=await previewOn(b, backup), raw=b.adapter.read();
    const controller=new AbortController();
    if (action==='expiry') b.setTime(NOW+300000);
    if (action==='clock-back') b.setTime(NOW-1);
    if (action==='close') b.port.close();
    if (action==='abort') controller.abort();
    await assert.rejects(b.port.commit(preview.id, {confirmed:true, signal:controller.signal}));
    assert.equal(b.adapter.read(), raw);
  }
});

test('A failed local write during confirmed restore retains the prior durable and in-memory household', async () => {
  const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B',meter:OTHER});
  const preview=await previewOn(b, await encryptFrom(a));
  const before=b.service.backupSnapshot().text, raw=b.adapter.read(); b.adapter.failWrites();
  await assert.rejects(b.port.commit(preview.id, {confirmed:true}));
  assert.equal(b.adapter.read(), raw);
  assert.equal(b.service.snapshot().storageStatus, 'unavailable');
  assert.equal(JSON.stringify(b.store.maintain().data), before);
});

test('A queued restore reaching the real local service after cancellation cannot write a late household', async () => {
  for (const action of ['abort', 'close', 'ttl']) {
    const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B'});
    let release, entered;
    const held=new Promise(resolve => {release=resolve;});
    const enteredQueue=new Promise(resolve => {entered=resolve;});
    const port=b.c.EnergyBackupPort.forService({backupSnapshot:b.service.backupSnapshot,
      async restoreBackup(...args) {entered(); await held; return b.service.restoreBackup(...args);}});
    const backup=await encryptFrom(a), clear=await b.c.EnergyBackupCrypto.open(backup.file, backup.code);
    const preview=await port.preview(clear), raw=b.adapter.read(), controller=new AbortController();
    const pending=port.commit(preview.id, {confirmed:true, signal:controller.signal});
    await enteredQueue;
    if (action==='abort') controller.abort();
    if (action==='close') port.close();
    if (action==='ttl') b.setTime(NOW+300000);
    release();
    await assert.rejects(pending, {code:'backup-cancelled'});
    assert.equal(b.adapter.read(), raw);
    assert.equal(b.service.snapshot().contract.supplier, 'Erfundener Haushalt B');
  }
});

test('Restore blocks an in-flight provider read; after revocation its late response cannot overwrite restored data', async () => {
  const a=device('old-device'), b=device('new-device'); a.seed(); b.seed({supplier:'Erfundener Haushalt B'});
  let release;
  const registry={listSources:() => [], getDay:() => new Promise(resolve => {release=resolve;})};
  const service=b.c.EnergyLocalService.create({store:b.store, registry, clock:() => NOW});
  const port=b.c.EnergyBackupPort.forService(service), backup=await encryptFrom(a);
  const clear=await b.c.EnergyBackupCrypto.open(backup.file, backup.code);
  const before=await port.preview(clear), day=b.c.EnergyDayAnalysis.example(NOW); delete day.demo;
  const sourceId='wienernetze.experimentalapi', read=service.readSource({sourceId,meterId:METER,date:day.date});
  await assert.rejects(port.commit(before.id,{confirmed:true}), {code:'backup-connection-active'});
  assert.equal(service.snapshot().contract.supplier, 'Erfundener Haushalt B');
  service.invalidatePending();
  const fresh=await port.preview(clear); await port.commit(fresh.id, {confirmed:true});
  const raw=b.adapter.read();
  day.intervals[0].kwh=999;
  release({sourceId,kind:'provider',meterId:METER,day});
  await assert.rejects(read);
  assert.equal(b.adapter.read(), raw);
  assert.equal(service.snapshot().contract.supplier, 'Erfundener Haushalt A');
});
