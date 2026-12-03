const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script = fs.readFileSync(path.join(__dirname, '../android/web/android-platform.js'), 'utf8');
function platform(host) {
  const context = {EnergyAndroidHost: host, localStorage: new Proxy({}, {get() {assert.fail('Never fall back to unencrypted browser storage');}})};
  vm.createContext(context); vm.runInContext(script, context);
  return context.EnergyAndroidPlatform.acquire();
}
test('Native storage port preserves payload, explicit persistence and deletion acknowledgements', () => {
  let value = null, writes = 0, deletes = 0;
  const session = platform({read: () => JSON.stringify({ok:true,value}), write(text) {writes++;value = text;return '{"ok":true}';}, remove() {deletes++;value=null;return '{"ok":true}';}});
  assert.equal(writes, 0); assert.equal(session.storageAdapter.read(), null);
  session.storageAdapter.write('{"contract":"Wien – äöü"}');
  assert.equal(session.storageAdapter.read(), '{"contract":"Wien – äöü"}');
  session.storageAdapter.remove(); assert.equal(session.storageAdapter.read(), null);
  assert.equal(writes, 1); assert.equal(deletes, 1);
  session.close();
  for (const action of [() => session.storageAdapter.read(), () => session.storageAdapter.write('{}'), () => session.storageAdapter.remove()]) assert.throws(action, {code:'storage-unavailable'});
  assert.equal(writes, 1); assert.equal(deletes, 1);
});
test('Missing bridge, broken JSON, false acknowledgements, unexpected fields and oversized payloads fail closed', () => {
  for (const raw of [null, '{}', 'broken', '{"ok":false,"message":"private path"}', '{"ok":true}', '{"ok":true,"value":1}', '{"ok":true,"value":null,"secret":"hidden"}', JSON.stringify({ok:true,value:'x'.repeat(1200001)})]) {
    const session = platform({read:() => raw});
    assert.throws(() => session.storageAdapter.read(), error => error.code === 'storage-unavailable' && !error.message.includes('private path'));
  }
  assert.throws(() => platform().storageAdapter.read(), {code:'storage-unavailable'});
  const session = platform({write:() => '{"ok":false}',remove:() => {throw Error('private data');}});
  assert.throws(() => session.storageAdapter.write('{}'), {code:'storage-unavailable'});
  assert.throws(() => session.storageAdapter.write('x'.repeat(1200001)), {code:'storage-unavailable'});
  assert.throws(() => session.storageAdapter.remove(), error => error.code === 'storage-unavailable' && !error.message.includes('private data'));
});
test('Existing local model remains opt-in, separates demo, reopens own contract and clears through native port', () => {
  let saved = null, writes = 0;
  const context = {Intl, Date, EnergyAndroidHost:{read:() => JSON.stringify({ok:true,value:saved}),write(text){saved=text;writes++;return '{"ok":true}';},remove(){saved=null;return '{"ok":true}';}},fetch(){assert.fail('Offline app does not fetch');}};
  vm.createContext(context);
  for (const name of ['day-analysis','agent-port','local-store','source-registry','local-service']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),context);
  vm.runInContext(script,context);
  const create = () => context.EnergyLocalService.create({store:context.EnergyLocalStore.create({adapter:context.EnergyAndroidPlatform.acquire().storageAdapter}),registry:context.EnergySourceRegistry.create({}, {runtime:'android'})});
  let service=create();
  service.load();service.saveContract({supplier:'Synthetischer Testanbieter'});
  assert.equal(writes,0); assert.equal(saved,null);
  service.setRemember(true); const before = saved;
  service.example(); assert.equal(service.snapshot().demo,true); assert.equal(saved,before);
  service=create();assert.equal(service.load().contract.supplier,'Synthetischer Testanbieter');assert.equal(service.snapshot().demo,false);
  service.clear(); assert.equal(saved,null); assert.equal(service.snapshot().contract.supplier,'');
});
test('Android lifecycle revokes the old adapter and invalidates pending work before remounting', () => {
  const handlers = {}, events = [];
  const context = {
    document: {getElementById: () => ({})},
    addEventListener(name, callback) {handlers[name] = callback;},
    EnergyAndroidPlatform: {acquire() {events.push('acquire');return {storageAdapter:{},close(){events.push('revoke');}};}},
    EnergyLocalStore: {create: () => ({})}, EnergySourceRegistry: {create: () => ({})},
    EnergyLocalService: {create: () => ({invalidatePending(){events.push('invalidate');}})},
    EnergyLocalView: {mount(_container, options) {
      assert.equal(options.platform.kind,'android');assert.equal(options.platform.exportAvailable,false);assert.equal(options.onApi,undefined);
      events.push('mount');return {destroy(){events.push('destroy');}};
    }},
    fetch(){assert.fail('Native boot never starts API requests');}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../android/web/android-boot.js'),'utf8'),context);
  handlers.pageshow();assert.deepEqual(events,['acquire','mount']);
  handlers.pagehide();assert.deepEqual(events,['acquire','mount','invalidate','revoke','destroy']);
  handlers.pageshow();assert.deepEqual(events,['acquire','mount','invalidate','revoke','destroy','acquire','mount']);
});
