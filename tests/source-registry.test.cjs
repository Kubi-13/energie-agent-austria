const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function environment() {
  // Deliberately no fetch, storage, navigator, document, or provider credentials.
  const context = {Intl, Date};
  vm.createContext(context);
  for (const file of ['day-analysis.js', 'source-registry.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/modules/', file), 'utf8'), context);
  }
  return context;
}
const env = environment();
const api = env.EnergySourceRegistry;
const date = '2026-12-01';
const meterId = 'AT' + '0'.repeat(31);
const clone = value => JSON.parse(JSON.stringify(value));
function realDay(dayDate = date) {
  const bounds = env.EnergyDayAnalysis.bounds(dayDate), intervals = [];
  for (let start = bounds.start; start < bounds.end; start += 900000) {
    intervals.push({start, end: start + 900000, kwh: start === bounds.start ? 0 : 0.125, quality: 'measured'});
  }
  return {date: dayDate, timeZone: 'Europe/Vienna', ...bounds, intervals,
    complete: true, receivedIntervals: intervals.length, missingIntervals: 0};
}
const adapter = day => ({listDates: async () => [day.date], getDay: async () => day});

test('Sources are fixed, default disconnected, and expose no write operation', () => {
  const registry = api.create();
  assert.deepEqual(clone(registry.listSources().map(source => source.id)),
    ['local.history', 'example', 'wienernetze.experimentalapi', 'wienernetze.privateportal', 'wienernetze.portal']);
  assert.deepEqual(Object.keys(registry).sort(), ['describe', 'getDay', 'invalidatePending', 'listDates', 'listSources']);
  for (const source of registry.listSources()) {
    assert.equal(source.capabilities.canWriteProvider, false);
    assert.equal(source.capabilities.canReadMeasurements, false);
    assert.equal(source.available, false);
    assert.equal(Object.isFrozen(source), true);
    assert.equal(Object.isFrozen(source.capabilities), true);
  }
  assert.equal(registry.describe('wienernetze.experimentalapi').experimental, true);
  assert.throws(() => registry.describe('arbitrary-provider'), error => error.code === 'unknown-source');
});

test('Official portal is external-only and cannot grant measurement-reading permission', async () => {
  const registry = api.create();
  const portal = registry.describe('wienernetze.portal');
  assert.equal(portal.url, 'https://smartmeter-web.wienernetze.at/');
  assert.equal(portal.status, 'external-only');
  assert.equal(portal.capabilities.authorization, 'unavailable');
  await assert.rejects(registry.getDay(portal.id, date), error => error.code === 'source-read-unavailable');
  await assert.rejects(registry.listDates(portal.id), error => error.code === 'source-read-unavailable');
  assert.throws(() => api.create({[portal.id]: adapter(realDay())}), error => error.code === 'invalid-adapter');
});

test('Unknown modules, writes, accessors and missing authorization hooks are rejected', () => {
  assert.throws(() => api.create({'unexpected': adapter(realDay())}), error => error.code === 'unknown-source');
  assert.throws(() => api.create({'local.history': {...adapter(realDay()), setDay() {}}}), error => error.code === 'invalid-adapter');
  assert.throws(() => api.create({'wienernetze.experimentalapi': adapter(realDay())}), error => error.code === 'invalid-adapter');
  const inheritedGrant = Object.assign(Object.create({isAuthorized: async () => true}), adapter(realDay()));
  assert.throws(() => api.create({'wienernetze.experimentalapi': inheritedGrant}), error => error.code === 'invalid-adapter');
  let getterCalled = false;
  const adapters = Object.defineProperty({}, 'local.history', {get() { getterCalled = true; return adapter(realDay()); }});
  assert.throws(() => api.create(adapters), error => error.code === 'invalid-adapter');
  assert.equal(getterCalled, false);
});

test('Authorization is checked before each API read, with no implied portal login', async () => {
  let authorized = false, calls = 0;
  const registry = api.create({'wienernetze.experimentalapi': {
    isAuthorized: async () => authorized,
    listDates: async () => { calls++; return [date]; },
    getDay: async () => { calls++; return {meterId, day: realDay()}; }
  }});
  assert.equal(registry.describe('wienernetze.experimentalapi').capabilities.canReadMeasurements, true);
  assert.equal(registry.describe('wienernetze.experimentalapi').status, 'setup-required');
  await assert.rejects(registry.listDates('wienernetze.experimentalapi'), error => error.code === 'authorization-required');
  await assert.rejects(registry.getDay('wienernetze.experimentalapi', date), error => error.code === 'authorization-required');
  assert.equal(calls, 0);
  authorized = true;
  const result = await registry.getDay('wienernetze.experimentalapi', date);
  assert.equal(calls, 1);
  assert.equal(result.sourceId, 'wienernetze.experimentalapi');
  assert.equal(result.kind, 'provider');
  assert.equal(result.experimental, true);
  assert.equal(result.meterId, meterId);
  assert.deepEqual(clone(result.day), realDay());
  authorized = false;
  await assert.rejects(registry.getDay('wienernetze.experimentalapi', date), error => error.code === 'authorization-required');
  assert.equal(calls, 1);
});

test('Real and example provenance cannot be interchanged or injected through extra fields', async () => {
  const demo = {...realDay(), demo: true};
  const registry = api.create({'example': adapter(demo)});
  const example = await registry.getDay('example', date);
  assert.equal(example.kind, 'demo');
  assert.equal(example.sourceId, 'example');
  assert.equal(example.meterId, null);
  assert.equal(Object.hasOwn(example.day, 'demo'), false);
  for (const sourceId of ['local.history', 'wienernetze.experimentalapi']) {
    const sourceAdapter = value => ({listDates: async () => [date],
      getDay: async () => sourceId === 'wienernetze.experimentalapi' ? {meterId, day: value} : value,
      isAuthorized: async () => true});
    const configured = api.create({[sourceId]: sourceAdapter(demo)});
    await assert.rejects(configured.getDay(sourceId, date), error => error.code === 'invalid-provenance');
    for (const field of ['sourceId', 'kind', 'provenance', 'apiKey']) {
      const forged = {...realDay(), [field]: 'example'};
      const bad = api.create({[sourceId]: sourceAdapter(forged)});
      await assert.rejects(bad.getDay(sourceId, date), error => error.code === 'invalid-day');
    }
  }
  await assert.rejects(api.create({'example': adapter(realDay())}).getDay('example', date),
    error => error.code === 'invalid-provenance');
});

test('Provider records must carry their own valid meter identity in an exact wrapper', async () => {
  for (const value of [realDay(), {day: realDay()}, {meterId, day: realDay(), secret: 'private'},
    {meterId: 'other-household', day: realDay()}, {meterId: 'AT' + '0'.repeat(30), day: realDay()},
    {meterId: 'at' + '0'.repeat(31), day: realDay()}, {meterId: null, day: realDay()}]) {
    const registry = api.create({'wienernetze.experimentalapi': {
      isAuthorized: async () => true, listDates: async () => [date], getDay: async () => value
    }});
    await assert.rejects(registry.getDay('wienernetze.experimentalapi', date),
      error => error.code === 'invalid-provenance');
  }
  const secondMeter = 'AT' + '1'.repeat(31);
  const registry = api.create({'wienernetze.experimentalapi': {
    isAuthorized: async () => true, listDates: async () => [date],
    getDay: async () => ({meterId: secondMeter, day: realDay()})
  }});
  assert.equal((await registry.getDay('wienernetze.experimentalapi', date)).meterId, secondMeter);
});

test('Day validation preserves zero, gaps and DST without manufacturing missing quarters', async () => {
  for (const [dayDate, count] of [['2026-03-29', 92], ['2026-10-25', 100], [date, 96]]) {
    const day = realDay(dayDate);
    day.intervals.splice(1, 1); day.receivedIntervals--; day.missingIntervals++; day.complete = false;
    const registry = api.create({'local.history': adapter(day)});
    const result = await registry.getDay('local.history', dayDate);
    assert.equal(result.day.expectedIntervals, count);
    assert.equal(result.day.intervals.length, count - 1);
    assert.equal(result.day.missingIntervals, 1);
    assert.equal(result.day.intervals[0].kwh, 0);
    assert.equal(result.day.intervals.some(row => row.start === day.start + 900000), false);
    assert.equal(day.intervals.length, count - 1);
  }
});

test('Malformed intervals, wrong dates and inherited or extra fields fail closed', async () => {
  for (const change of [day => day.intervals[0].kwh = NaN, day => day.intervals[0].kwh = -1,
    day => day.intervals[0].end++, day => day.receivedIntervals--,
    day => day.intervals[0].sourceId = 'example', day => day.intervals.push(day.intervals[0]),
    day => day.date = '2026-11-30', day => delete day.complete]) {
    const day = realDay(); change(day);
    await assert.rejects(api.create({'local.history': adapter(day)}).getDay('local.history', date),
      error => error.code === 'invalid-day');
  }
  const inherited = Object.create({complete: true});
  Object.assign(inherited, realDay()); delete inherited.complete;
  await assert.rejects(api.create({'local.history': adapter(inherited)}).getDay('local.history', date),
    error => error.code === 'invalid-day');
});

test('Available dates are bounded, real calendar dates, unique and newest first', async () => {
  const make = values => api.create({'local.history': {listDates: async () => values, getDay: async () => null}});
  assert.deepEqual(clone(await make(['2026-11-30', date]).listDates('local.history')), [date, '2026-11-30']);
  for (const values of [[date, date], ['2026-02-30'], [null], ['2026-12-01T00:00Z'], new Array(1), new Array(367).fill(date), {}]) {
    await assert.rejects(make(values).listDates('local.history'), error => error.code === 'invalid-date-list');
  }
  const missing = make([]);
  assert.equal(await missing.getDay('local.history', date), null);
  await assert.rejects(missing.getDay('local.history', '2026-02-30'), error => error.code === 'invalid-date');
});

test('Provider exception details and spoofed error codes never escape', async () => {
  const registry = api.create({'wienernetze.experimentalapi': {
    isAuthorized: async () => true,
    listDates: async () => { const error = new Error('PRIVATE SECRET'); error.code = 'invalid-day'; throw error; },
    getDay: async () => { throw new Error('PRIVATE METER URL'); }
  }});
  for (const promise of [registry.listDates('wienernetze.experimentalapi'), registry.getDay('wienernetze.experimentalapi', date)]) {
    await assert.rejects(promise, error => error.code === 'source-unavailable' && !error.message.includes('PRIVATE'));
  }
});

test('Adapter and result mutations cannot alter previously normalized records', async () => {
  const day = realDay(), input = adapter(day), registry = api.create({'local.history': input});
  input.getDay = async () => { throw new Error('replaced'); };
  const result = await registry.getDay('local.history', date);
  result.day.intervals[0].kwh = 999;
  assert.equal(day.intervals[0].kwh, 0);
  day.intervals[1].kwh = 777;
  assert.equal(result.day.intervals[1].kwh, 0.125);
  assert.equal(Object.isFrozen(registry), true);
});

const providerId = 'wienernetze.experimentalapi';
test('Private portal provenance is distinct, immutable and installable only in the Windows private runtime', async () => {
  const id = 'wienernetze.privateportal', source = api.providerDefinition(id);
  assert.equal(source.kind, 'provider');
  assert.equal(source.experimental, true);
  assert.equal(source.status, 'confirmation-required');
  assert.equal(source.providerMeta.providerApiVersion, null);
  assert.equal(source.providerMeta.testStatus, 'synthetic');
  assert.deepEqual(clone(source.providerMeta.supportedRuntimes), ['windows-private']);
  assert.ok(Object.isFrozen(source.providerMeta));
  assert.ok(Object.isFrozen(source.providerMeta.supportedRuntimes));
  const input = {[id]: {isAuthorized: () => false, listDates: () => [date], getDay: () => ({meterId, day: realDay()})}};
  for (const runtime of ['browser', 'android']) {
    assert.throws(() => api.create(input, {runtime}), error => error.code === 'invalid-adapter');
    assert.equal(api.create({}, {runtime}).describe(id).available, false);
  }
  assert.throws(() => api.create(input), error => error.code === 'invalid-adapter');
  const registry = api.create(input, {runtime: 'windows-private'});
  assert.equal(registry.describe(id).available, true);
  await assert.rejects(registry.getDay(id, date), error => error.code === 'authorization-required');
  assert.equal(registry.describe(providerId).available, false);
  assert.equal(registry.describe('wienernetze.portal').kind, 'external');
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => {resolve = yes; reject = no;});
  return {promise, resolve, reject};
}
function provider(overrides = {}) {
  return {isAuthorized: async () => true, listDates: async () => [date],
    getDay: async () => ({meterId, day: realDay()}), ...overrides};
}

test('Static provider policy is immutable provenance, not installed access or a guessed API version', () => {
  const source = api.providerDefinition(providerId);
  assert.equal(source.id, providerId);
  assert.equal(source.kind, 'provider');
  assert.equal(source.experimental, true);
  assert.deepEqual(clone(source.providerMeta), {
    operatorId: 'wienernetze', adapterContractVersion: 1, providerApiVersion: null,
    measurementModel: 'electricity-import-day.v1', intervalMinutes: 15, delivery: 'previous-day-delayed',
    supportedRuntimes: ['browser'], testStatus: 'synthetic'
  });
  for (const value of [source, source.providerMeta, source.providerMeta.supportedRuntimes]) assert.ok(Object.isFrozen(value));
  assert.throws(() => source.providerMeta.supportedRuntimes.push('android'));
  try { source.providerMeta.providerApiVersion = 'official'; source.providerMeta.testStatus = 'production'; } catch {}
  assert.equal(api.providerDefinition(providerId).providerMeta.providerApiVersion, null);
  assert.equal(api.providerDefinition(providerId).providerMeta.testStatus, 'synthetic');
  assert.equal(Object.hasOwn(source.providerMeta, 'url'), false);
  for (const runtime of ['browser', 'android', 'windows-private']) {
    const info = api.create({}, {runtime}).describe(providerId);
    assert.deepEqual(clone(info.providerMeta), clone(source.providerMeta));
    assert.equal(info.available, false);
    assert.equal(info.capabilities.canReadMeasurements, false);
  }
  for (const value of [null, '__proto__', 'unreviewed.officialapi'])
    assert.throws(() => api.providerDefinition(value), error => error.code === 'unknown-source');
  for (const value of ['example', 'local.history', 'wienernetze.portal'])
    assert.throws(() => api.providerDefinition(value), error => error.code === 'source-read-unavailable');
});

test('Runtime options cannot enable unsupported adapters or register metadata, sources or URLs', () => {
  const input = {[providerId]: provider()};
  assert.equal(api.create(input).describe(providerId).available, true);
  assert.equal(api.create(input, {runtime: 'browser'}).describe(providerId).available, true);
  for (const runtime of ['android', 'windows-private']) {
    assert.throws(() => api.create(input, {runtime}), error => error.code === 'invalid-adapter');
    const registry = api.create({'local.history': adapter(realDay())}, {runtime});
    assert.equal(registry.describe('local.history').available, true);
    assert.equal(registry.describe(providerId).available, false);
  }
  let touched = 0;
  for (const options of [null, [], {runtime: null}, {runtime: 'ios'}, {runtime: 'Browser'},
    {runtime: 'android', supportedRuntimes: ['android']}, {runtime: 'browser', sources: []},
    {runtime: 'browser', url: 'https://private.invalid'}, {runtime: 'browser', providerMeta: {}},
    Object.create({runtime: 'android'}),
    Object.defineProperty({}, 'runtime', {get() {touched++; return 'browser';}})])
    assert.throws(() => api.create(input, options), error => error.code === 'invalid-adapter');
  assert.equal(touched, 0);
  assert.throws(() => api.create({'unreviewed.officialapi': provider()}), error => error.code === 'unknown-source');
  assert.throws(() => api.create({[providerId]: {...provider(), providerMeta: {supportedRuntimes: ['android']}}}),
    error => error.code === 'invalid-adapter');
});

test('Revocation while a provider day or date list is pending prevents publication, including null days', async () => {
  for (const operation of ['getDay', 'listDates', 'nullDay']) {
    const started = deferred(), answer = deferred();
    let authorized = true, authCalls = 0;
    const method = operation === 'listDates' ? 'listDates' : 'getDay';
    const registry = api.create({[providerId]: provider({
      isAuthorized: async () => {authCalls++; return authorized;},
      [method]: async () => {started.resolve(); return answer.promise;}
    })});
    const pending = method === 'getDay' ? registry.getDay(providerId, date) : registry.listDates(providerId);
    await started.promise;
    authorized = false;
    answer.resolve(operation === 'listDates' ? [date] : operation === 'nullDay' ? null : {meterId, day: realDay()});
    await assert.rejects(pending, error => error.code === 'authorization-required');
    assert.equal(authCalls, 2);
  }
});

test('Invalidation during an asynchronous initial authorization blocks the provider call', async () => {
  const entered = deferred(), grant = deferred();
  let calls = 0;
  const registry = api.create({[providerId]: provider({
    isAuthorized: async () => {entered.resolve(); return grant.promise;},
    getDay: async () => {calls++; return {meterId, day: realDay()};}
  })});
  const pending = registry.getDay(providerId, date);
  await entered.promise;
  registry.invalidatePending(providerId);
  grant.resolve(true);
  await assert.rejects(pending, error => error.code === 'request-cancelled');
  assert.equal(calls, 0);
});

test('Invalidation during the final asynchronous authorization discards a completed day or date list', async () => {
  for (const method of ['getDay', 'listDates']) {
    const entered = deferred(), grant = deferred();
    let authCalls = 0;
    const registry = api.create({[providerId]: provider({
      isAuthorized: async () => {if (++authCalls === 1) return true; entered.resolve(); return grant.promise;}
    })});
    const pending = method === 'getDay' ? registry.getDay(providerId, date) : registry.listDates(providerId);
    await entered.promise;
    registry.invalidatePending();
    grant.resolve(true);
    await assert.rejects(pending, error => error.code === 'request-cancelled');
    assert.equal(authCalls, 2);
  }
});

test('A new granted phase cannot legitimize an older response after per-source invalidation', async () => {
  for (const method of ['getDay', 'listDates']) {
    const entered = deferred(), answer = deferred();
    let authorized = true, calls = 0;
    const fresh = method === 'getDay' ? {meterId, day: realDay()} : [date];
    const registry = api.create({[providerId]: provider({
      isAuthorized: async () => authorized,
      [method]: async () => {if (++calls > 1) return fresh; entered.resolve(); return answer.promise;}
    })});
    const read = () => method === 'getDay' ? registry.getDay(providerId, date) : registry.listDates(providerId);
    const pending = read();
    await entered.promise;
    authorized = false;
    registry.invalidatePending(providerId);
    authorized = true;
    answer.resolve(fresh);
    await assert.rejects(pending, error => error.code === 'request-cancelled');
    const result = await read();
    assert.ok(result);
    assert.equal(calls, 2);
  }
});

test('Per-source invalidation leaves unrelated reads intact; global invalidation covers local reads too', async () => {
  const entered = deferred(), answer = deferred();
  const registry = api.create({[providerId]: provider({getDay: async () => {entered.resolve(); return answer.promise;}})});
  const pending = registry.getDay(providerId, date);
  await entered.promise;
  registry.invalidatePending('local.history');
  answer.resolve({meterId, day: realDay()});
  assert.equal((await pending).sourceId, providerId);
  const localEntered = deferred(), localAnswer = deferred();
  const local = api.create({'local.history': {listDates: async () => [], getDay: async () => {localEntered.resolve(); return localAnswer.promise;}}});
  const localPending = local.getDay('local.history', date);
  await localEntered.promise;
  local.invalidatePending();
  localAnswer.resolve(realDay());
  await assert.rejects(localPending, error => error.code === 'request-cancelled');
  for (const value of [null, '__proto__', 'unreviewed.officialapi', {}])
    assert.throws(() => registry.invalidatePending(value), error => error.code === 'unknown-source');
});

test('Authorization exceptions stay sanitized in both phases, even if they spoof cancellation', async () => {
  for (const phase of [1, 2]) {
    let authCalls = 0;
    const registry = api.create({[providerId]: provider({isAuthorized: async () => {
      if (++authCalls === phase) {const error = new Error('PRIVATE TOKEN URL'); error.code = 'request-cancelled'; throw error;}
      return true;
    }})});
    await assert.rejects(registry.getDay(providerId, date), error => error.code === 'source-unavailable' && !error.message.includes('PRIVATE'));
    assert.equal(authCalls, phase);
  }
  const entered = deferred(), answer = deferred();
  const registry = api.create({[providerId]: provider({getDay: async () => {entered.resolve(); return answer.promise;}})});
  const pending = registry.getDay(providerId, date);
  await entered.promise;
  registry.invalidatePending();
  answer.reject(new Error('PRIVATE SECRET'));
  await assert.rejects(pending, error => error.code === 'request-cancelled' && !error.message.includes('PRIVATE'));
});

test('A previously issued registry error cannot smuggle changed text or codes back through an adapter', async () => {
  let borrowed;
  try {api.providerDefinition('unknown-provider');} catch (error) {borrowed = error;}
  assert.ok(borrowed);
  borrowed.message = 'PRIVATE ACCESS TOKEN';
  borrowed.code = 'authorization-required';
  const registry = api.create({[providerId]: provider({getDay: async () => {throw borrowed;}})});
  await assert.rejects(registry.getDay(providerId, date), error => error !== borrowed &&
    error.code === 'unknown-source' && !error.message.includes('PRIVATE'));
});
