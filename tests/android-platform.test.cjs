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
test('Legacy storage port outside the demo remains opt-in, reopens its own contract and clears on request', () => {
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

test('older example-only callers cannot pass a household store into a demo session', () => {
  const context = vm.createContext({Intl, Date});
  for (const name of ['day-analysis','agent-port','local-store','source-registry','local-service']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/modules', name + '.js'), 'utf8'), context);
  }
  const store = new Proxy({}, {get() { assert.fail('Personal store accessed by an older demo entry point'); }});
  const registry = context.EnergySourceRegistry.create({}, {runtime:'android'});
  const demo = context.EnergyLocalService.create({exampleMeasurementsOnly: true, store, registry});
  assert.equal(demo.load().remembered, false);
  assert.equal(demo.example().selectedDay.demo, true);
  assert.equal(demo.leaveExample().selectedDay, null);
  assert.equal(demo.clear, undefined);
  assert.equal(demo.setRemember, undefined);
});
test('Android lifecycle requests only isolated demo sessions and discards pending work before remounting', () => {
  const handlers = {}, events = [];
  const buttons = {};
  const source = {readYesterday() {assert.fail('Only explicit example action may read');}};
  const context = {
    document: {getElementById: id => ({setAttribute(){},querySelectorAll(){return[];},addEventListener(_type, callback) {buttons[id] = callback;}})},
    addEventListener(name, callback) {handlers[name] = callback;},
    EnergyAndroidPlatform: {acquire() {assert.fail('The demo must never acquire a lease to the old profile');}},
    EnergySourceRegistry: {create: () => ({})},
    EnergyWienerNetzeDemo: {
      create({runtime, now}) {assert.equal(runtime,'android');assert.equal(typeof now,'function');return source;},
      createTestAgent() {assert.fail('Only an explicit agent action may analyze');}
    },
    EnergyLocalService: {createDemo(options) {
      assert.deepEqual(Object.keys(options).sort(), ['defaultSimpleView','exampleSource','registry']);
      assert.equal(options.defaultSimpleView,true);
      assert.equal(options.exampleSource,source);return {invalidatePending(){events.push('invalidate');}};
    }},
    EnergyLocalView: {mount(_container, options) {
      assert.equal(options.platform.kind,'android');assert.equal(options.platform.demoOnly,true);assert.equal(options.platform.exportAvailable,false);assert.equal(options.onApi,undefined);
      assert.equal(options.platform.createTestAgent, context.EnergyWienerNetzeDemo.createTestAgent);
      events.push('mount');return {destroy(){events.push('destroy');}};
    }},
    fetch(){assert.fail('Native boot never starts API requests');}
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../android/web/android-boot.js'),'utf8'),context);
  handlers.pageshow();assert.deepEqual(events,[]);
  buttons['android-welcome-example']();assert.deepEqual(events,['mount']);
  handlers.pagehide();assert.deepEqual(events,['mount','invalidate','destroy']);
  handlers.pageshow();assert.deepEqual(events,['mount','invalidate','destroy']);
});

test('A cancelled example read or receipt without a demo marker cannot populate the Android view', async () => {
  const context = vm.createContext({Intl, Date});
  for (const name of ['day-analysis','agent-port','local-store','source-registry','local-service']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/modules',name+'.js'),'utf8'),context);
  }
  const {EnergyDayAnalysis, EnergyLocalStore, EnergyLocalService, EnergySourceRegistry} = context;
  const memory = EnergyLocalStore.memoryAdapter();
  let reply;
  const source = {readYesterday: () => new Promise(resolve => {reply = resolve;})};
  const service = EnergyLocalService.create({exampleSource: source, store: EnergyLocalStore.create({adapter: memory}),
    registry: EnergySourceRegistry.create({}, {runtime: 'android'})});
  const pair = EnergyDayAnalysis.examplePair(Date.UTC(2026, 11, 2, 12));
  const request = service.example();
  service.invalidatePending();
  reply(pair);
  await assert.rejects(request, {code: 'request-cancelled'});
  const next = service.example();
  reply({...pair, day: {...pair.day, demo: false}});
  await assert.rejects(next, {code: 'unexpected-response'});
  assert.equal(service.snapshot().selectedDay, null);
  assert.equal(memory.read(), null);
});
