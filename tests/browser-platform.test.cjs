const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function locks() {
  const held = new Map(), requests = [];
  return {
    held, requests,
    request(name, options, callback) {
      requests.push({name, options});
      if (held.has(name)) return Promise.resolve().then(() => callback(null));
      const owner = {};
      held.set(name, owner);
      return Promise.resolve().then(() => callback({name, mode: options.mode})).finally(() => {
        if (held.get(name) === owner) held.delete(name);
      });
    }
  };
}
function storage() {
  const map = new Map();
  return {map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key)};
}
function environment(manager, localStorage = storage(), extra = {}) {
  const context = {Date, Intl, navigator: manager === undefined ? {} : {locks: manager}, localStorage, ...extra};
  vm.createContext(context);
  for (const name of ['day-analysis', 'source-registry', 'local-store', 'browser-platform']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/modules/' + name + '.js'), 'utf8'), context);
  }
  return context;
}
const now = Date.parse('2026-12-02T12:00:00Z');
function model(env) {
  const value = env.EnergyLocalStore.blank();
  value.meterId = 'AT' + '0'.repeat(31);
  const day = env.EnergyDayAnalysis.example(now);
  delete day.demo;
  value.entries = [{sourceId: 'wienernetze.experimentalapi', receivedAt: now, day}];
  return value;
}

test('A granted lease holds the browser lock until explicit close', async () => {
  const manager = locks(), env = environment(manager);
  const lease = await env.EnergyBrowserPlatform.acquire();
  assert.equal(lease.mode, 'exclusive');
  assert.equal(manager.held.size, 1);
  assert.equal(manager.requests[0].name, 'at.energieagent.local.v1.exclusive');
  assert.equal(manager.requests[0].options.mode, 'exclusive');
  assert.equal(manager.requests[0].options.ifAvailable, true);
  lease.storageAdapter.read();
  lease.storageAdapter.write('synthetic');
  assert.equal(lease.storageAdapter.read(), 'synthetic');
  assert.equal(Object.isFrozen(lease), true);
  assert.equal(Object.isFrozen(lease.storageAdapter), true);
  const closing = lease.close();
  for (const name of ['read', 'write', 'remove', 'changed']) {
    assert.throws(() => lease.storageAdapter[name](), error => error.code === 'storage-unavailable');
  }
  await closing;
  await lease.close();
  assert.equal(manager.held.size, 0);
});

test('A second tab cannot read, persist or erase while the first owns the session', async () => {
  const manager = locks(), shared = storage();
  const first = environment(manager, shared), second = environment(manager, shared);
  const owner = await first.EnergyBrowserPlatform.acquire();
  owner.storageAdapter.read(); owner.storageAdapter.write('existing private profile');
  const blocked = await second.EnergyBrowserPlatform.acquire();
  assert.equal(blocked.mode, 'unavailable');
  for (const method of ['read', 'write', 'remove']) {
    assert.throws(() => blocked.storageAdapter[method]('replacement'), error => error.code === 'storage-unavailable');
  }
  assert.equal(shared.getItem(first.EnergyLocalStore.KEY), 'existing private profile');
  await blocked.close();
  assert.equal(manager.held.size, 1);
  await owner.close();
  const next = await second.EnergyBrowserPlatform.acquire();
  assert.equal(next.mode, 'exclusive');
  assert.equal(next.storageAdapter.read(), 'existing private profile');
  await next.close();
});

test('A released stale tab cannot resurrect data deleted by the next owner', async () => {
  const manager = locks(), shared = storage(), first = environment(manager, shared), second = environment(manager, shared);
  const oldLease = await first.EnergyBrowserPlatform.acquire();
  const oldStore = first.EnergyLocalStore.create({adapter: oldLease.storageAdapter, clock: () => now});
  oldStore.load(); oldStore.save(model(first)); oldStore.setRemember(true);
  assert.equal(JSON.parse(shared.getItem(first.EnergyLocalStore.KEY)).entries.length, 1);
  const oldModel = oldStore.maintain().data;
  await oldLease.close();
  const nextLease = await second.EnergyBrowserPlatform.acquire();
  const nextStore = second.EnergyLocalStore.create({adapter: nextLease.storageAdapter, clock: () => now});
  nextStore.load(); nextStore.clear();
  assert.throws(() => oldStore.save(oldModel));
  assert.throws(() => oldStore.setRemember(true));
  assert.equal(shared.getItem(first.EnergyLocalStore.KEY), null);
  await nextLease.close();
});

test('Unsupported locks never construct a storage adapter; RAM use remains available', async () => {
  const env = environment(undefined);
  let factoryCalls = 0;
  const core = env.EnergyLocalStore;
  env.EnergyLocalStore = {...core, browserAdapter: () => { factoryCalls++; throw new Error('must not run'); }};
  const lease = await env.EnergyBrowserPlatform.acquire();
  assert.equal(lease.mode, 'unavailable');
  assert.equal(factoryCalls, 0);
  const local = core.create({adapter: lease.storageAdapter, clock: () => now});
  assert.equal(local.load().storageStatus, 'unavailable');
  const snapshot = local.save(model(env));
  assert.equal(snapshot.data.entries.length, 1);
  assert.equal(snapshot.remembered, false);
  assert.throws(() => local.setRemember(true));
  assert.throws(() => local.clear());
  assert.equal(env.localStorage.getItem(core.KEY), null);
  await lease.close();
});

test('A denied lock request or inaccessible navigator fails closed without leaking errors', async () => {
  for (const manager of [{request: () => { throw new Error('PRIVATE'); }},
    {request: () => Promise.reject(new Error('PRIVATE'))},
    Object.defineProperty({}, 'request', {get() { throw new Error('PRIVATE'); }})]) {
    const env = environment(manager);
    const lease = await env.EnergyBrowserPlatform.acquire();
    assert.equal(lease.mode, 'unavailable');
    assert.throws(() => lease.storageAdapter.read(), error => error.code === 'storage-unavailable' && !error.message.includes('PRIVATE'));
  }
  const env = environment(locks());
  Object.defineProperty(env, 'navigator', {get() { throw new Error('PRIVATE'); }});
  assert.equal((await env.EnergyBrowserPlatform.acquire()).mode, 'unavailable');
});

test('A storage adapter factory failure releases the granted lock for a later tab', async () => {
  const manager = locks(), broken = environment(manager);
  broken.EnergyLocalStore = {browserAdapter() { throw new Error('PRIVATE'); }};
  assert.equal((await broken.EnergyBrowserPlatform.acquire()).mode, 'unavailable');
  // The granted callback has settled; wait for its release task in the fake manager.
  await Promise.resolve(); await Promise.resolve();
  const next = await environment(manager).EnergyBrowserPlatform.acquire();
  assert.equal(next.mode, 'exclusive');
  await next.close();
});

test('Unexpected lock termination revokes already-issued adapter access', async () => {
  let terminate;
  const manager = {request(name, options, callback) {
    const request = new Promise((_, reject) => { terminate = reject; });
    Promise.resolve().then(() => callback({name, mode: options.mode}));
    return request;
  }};
  const env = environment(manager), lease = await env.EnergyBrowserPlatform.acquire();
  assert.equal(lease.mode, 'exclusive');
  terminate(new Error('PRIVATE browser failure'));
  await Promise.resolve(); await Promise.resolve();
  assert.throws(() => lease.storageAdapter.read(), error => error.code === 'storage-unavailable');
  await lease.close();
});
