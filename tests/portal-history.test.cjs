'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHistoryService} = require('../portal_test/history-service.cjs');
const DAY = globalThis.EnergyDayAnalysis;
const NOW = Date.parse('2026-12-03T12:00:00Z');
const IDS = {account: '98765432101234567890', meter: 'AT' + '1'.repeat(31), date: '2026-12-02'};
const OTHER = 'AT' + '2'.repeat(31);
const SECRET = 'NEVER-PERSIST-BEARER-OR-READER-ERROR';
const sourceId = 'wienernetze.privateportal';
const copy = value => JSON.parse(JSON.stringify(value));
function deferred() {let resolve, reject; const promise = new Promise((yes, no) => {resolve = yes; reject = no;}); return {promise, resolve, reject};}
function dayFor(date = IDS.date, kwh = 0.125) {
  const bounds = DAY.bounds(date), intervals = [];
  for (let start = bounds.start; start < bounds.end; start += 900000)
    intervals.push({start, end: start + 900000, kwh: start === bounds.start ? 0 : kwh, quality: 'unknown'});
  return {date, timeZone: 'Europe/Vienna', ...bounds, intervals, complete: true, receivedIntervals: intervals.length, missingIntervals: 0};
}
function receipt(date = IDS.date, meter = IDS.meter) {return {day: dayFor(date), meterSuffix: meter.slice(-6)};}
function disk() {
  let text = null;
  const calls = {reads: 0, writes: 0, removes: 0};
  return {calls, peek: () => text, replace: value => {text = value;},
    adapter: {read() {calls.reads++; return text;}, write(value) {calls.writes++; text = value;}, remove() {calls.removes++; text = null;}}};
}
function setup({adapter, now = NOW, read, clear} = {}) {
  const calls = {read: [], clear: 0}, clock = {now};
  const reader = {async read(date, expected) {calls.read.push({date, expected: copy(expected)}); return read ? read(date, expected) : receipt(date, expected.meter);},
    async clear() {calls.clear++; if (clear) return clear();}};
  const service = createHistoryService({reader, ...(adapter ? {adapter} : {}), clock: () => clock.now});
  return {service, calls, reader, clock};
}
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code && !error.message.includes(SECRET));

test('A confirmed read uses the real shared model without persisting account or authorization', async () => {
  const storage = disk(), app = setup({adapter: storage.adapter});
  assert.equal(app.service.load().meterId, null);
  const state = await app.service.readConfirmed({...IDS});
  assert.deepEqual(app.calls.read, [{date: IDS.date, expected: {account: IDS.account, meter: IDS.meter}}]);
  assert.equal(state.meterId, IDS.meter);
  assert.deepEqual(state.days, [IDS.date]);
  assert.equal(state.selectedDay.intervals[0].kwh, 0);
  assert.ok(state.selectedDay.intervals.every(row => row.quality === 'unknown'));
  assert.deepEqual(state.provenance, {sourceId, receivedAt: NOW, experimental: true, quality: 'unknown'});
  assert.equal(state.connection.canReadMeasurements, false);
  assert.equal(state.remembered, false);
  assert.equal(state.storageStatus, 'memory');
  assert.equal(storage.peek(), null);
  assert.equal(storage.calls.writes, 0);
  const serialized = JSON.stringify(state);
  for (const forbidden of [IDS.account, 'account', 'selectionId', 'sessionId', SECRET]) assert.ok(!serialized.includes('"' + forbidden + '"'));
  assert.ok(!serialized.includes('Bearer '));
  state.selectedDay.intervals[0].kwh = 999;
  assert.equal(app.service.snapshot().selectedDay.intervals[0].kwh, 0);
});

test('Remembering is explicit and restores only validated history, settings and contract on reopening', async () => {
  const storage = disk(), first = setup({adapter: storage.adapter});
  await first.service.readConfirmed(IDS);
  first.service.saveSettings({priceCt: 32, agentEnabled: false});
  first.service.saveContract({supplier: 'Beispielenergie', tariff: 'Privat', networkOperator: 'Wiener Netze'});
  assert.equal(storage.peek(), null);
  assert.equal(first.service.setRemember(true).remembered, true);
  const model = JSON.parse(storage.peek());
  assert.equal(model.version, 1);
  assert.deepEqual(Object.keys(model).sort(), ['contract', 'entries', 'invoiceSetup', 'meterId', 'settings', 'version']);
  assert.deepEqual(Object.keys(model.entries[0]).sort(), ['day', 'receivedAt', 'sourceId']);
  assert.ok(!storage.peek().includes(IDS.account));
  const second = setup({adapter: storage.adapter});
  const reopened = second.service.load();
  assert.equal(reopened.remembered, true);
  assert.equal(reopened.settings.priceCt, 32);
  assert.equal(reopened.settings.agentEnabled, false);
  assert.equal(reopened.contract.supplier, 'Beispielenergie');
  assert.deepEqual(reopened.summary.insights, []);
  assert.deepEqual(second.calls.read, []);
  assert.equal(second.service.setRemember(false).remembered, false);
  assert.equal(storage.peek(), null);
  assert.deepEqual(second.service.snapshot().days, [IDS.date]);
});

test('Selected dates carry their own receipt time and unknown quality prevents a verified weekly comparison', async () => {
  const app = setup();
  await app.service.readConfirmed({...IDS, date: '2026-11-25'});
  app.clock.now += 1000;
  await app.service.readConfirmed(IDS);
  const current = app.service.snapshot();
  assert.equal(current.provenance.receivedAt, NOW + 1000);
  assert.equal(current.summary.comparison.status, 'unknown-quality');
  const previous = app.service.selectDay('2026-11-25');
  assert.equal(previous.provenance.receivedAt, NOW);
  assert.equal(previous.selectedDay.date, '2026-11-25');
  assert.throws(() => app.service.selectDay('2026-10-25'), error => error.code === 'history-storage-failed');
});

test('An existing meter prevents another meter GET before and after retention expiry and restart', async () => {
  const storage = disk(), first = setup({adapter: storage.adapter});
  await first.service.readConfirmed(IDS); first.service.setRemember(true);
  await rejects(first.service.readConfirmed({...IDS, meter: OTHER}), 'selection-changed');
  assert.equal(first.calls.read.length, 1);
  const second = setup({adapter: storage.adapter, now: NOW + 31 * 86400000});
  assert.deepEqual(second.service.load().days, []);
  assert.equal(second.service.snapshot().meterId, IDS.meter);
  assert.equal(JSON.parse(storage.peek()).meterId, IDS.meter);
  await rejects(second.service.readConfirmed({...IDS, meter: OTHER, date: DAY.yesterday(second.clock.now)}), 'selection-changed');
  assert.equal(second.calls.read.length, 0);
  await second.service.clear();
  assert.equal(second.service.snapshot().meterId, null);
  const fresh = await second.service.readConfirmed({...IDS, meter: OTHER, date: DAY.yesterday(second.clock.now)});
  assert.equal(fresh.meterId, OTHER);
});

test('A native store changed during initial authorization blocks GET before another household or deletion is bypassed', async () => {
  for (const change of ['meter', 'deleted']) {
    const storage = disk(); let revision = 0, observed = 0;
    const adapter = {...storage.adapter, read() {observed = revision; return storage.adapter.read();}, changed: () => observed !== revision};
    const first = setup({adapter});
    await first.service.readConfirmed(IDS); first.service.setRemember(true);
    const app = setup({adapter}); app.service.load();
    const pending = app.service.readConfirmed(IDS);
    const replaced = JSON.parse(storage.peek()); replaced.meterId = OTHER;
    storage.replace(change === 'meter' ? JSON.stringify(replaced) : null); revision++;
    await rejects(pending, change === 'meter' ? 'selection-changed' : 'history-cancelled');
    assert.equal(app.calls.read.length, 0);
    assert.equal(app.service.snapshot().meterId, change === 'meter' ? OTHER : null);
  }
});

test('Invalid or unconfirmed selections cannot invoke a reader or execute getters', async () => {
  const app = setup(); let touched = 0;
  for (const selected of [undefined, null, {}, {...IDS, account: '1x'}, {...IDS, meter: OTHER.toLowerCase()},
    {...IDS, date: '2026-02-30'}, {...IDS, date: '2026-12-03'}, {...IDS, authorization: SECRET},
    {...IDS, date: new String(IDS.date)}, Object.create(IDS),
    Object.defineProperty({...IDS}, 'account', {get() {touched++; return IDS.account;}})])
    await rejects(app.service.readConfirmed(selected), 'invalid-selection');
  assert.equal(touched, 0);
  assert.equal(app.calls.read.length, 0);
});

test('The original strict receipt rejects demo, secrets, wrong date, wrong suffix and upgraded quality', async () => {
  for (const mutate of [value => value.day.demo = true, value => value.day.demo = false,
    value => value.authorization = SECRET, value => value.day.account = IDS.account,
    value => value.day.intervals[0].quality = 'measured', value => value.day.intervals[0].token = SECRET,
    value => value.day.date = '2026-12-01', value => value.meterSuffix = '999999',
    value => value.day.intervals[0].kwh = -1, value => value.day.missingIntervals++]) {
    const storage = disk(), value = receipt(); mutate(value);
    const app = setup({adapter: storage.adapter, read: async () => value});
    app.service.setRemember(true);
    await assert.rejects(app.service.readConfirmed(IDS));
    assert.deepEqual(app.service.snapshot().days, []);
    assert.equal(JSON.parse(storage.peek()).meterId, null);
    assert.ok(!storage.peek().includes(SECRET));
  }
});

test('Reader errors are scrubbed and only the fixed changed-selection signal survives', async () => {
  for (const message of [SECRET, 'selection-changed']) {
    const app = setup({read: async () => {const error = new Error(message); error.code = 'history-cleanup-failed'; throw error;}});
    await rejects(app.service.readConfirmed(IDS), message === 'selection-changed' ? 'selection-changed' : 'history-read-failed');
    assert.deepEqual(app.service.snapshot().days, []);
  }
});

test('Simultaneous reads are denied and a consumed operation cannot read a second time without a new call', async () => {
  const entered = deferred(), gate = deferred();
  const app = setup({read: async (date, expected) => {entered.resolve(); await gate.promise; return receipt(date, expected.meter);}});
  const pending = app.service.readConfirmed(IDS); await entered.promise;
  await rejects(app.service.readConfirmed(IDS), 'history-busy');
  gate.resolve(); await pending;
  assert.equal(app.calls.read.length, 1);
});

test('Clear synchronously invalidates the response even while reader cleanup is still pending', async () => {
  const storage = disk(), entered = deferred(), response = deferred(), cleanup = deferred();
  const app = setup({adapter: storage.adapter, read: async () => {entered.resolve(); return response.promise;}, clear: () => cleanup.promise});
  app.service.setRemember(true);
  const pending = app.service.readConfirmed(IDS); await entered.promise;
  const removed = app.service.clear();
  assert.equal(storage.peek(), null);
  assert.throws(() => app.service.setRemember(true), error => error.code === 'history-busy');
  response.resolve(receipt()); await rejects(pending, 'history-cancelled');
  assert.deepEqual(app.service.snapshot().days, []);
  cleanup.resolve(); await removed;
  assert.equal(app.calls.clear, 1);
  assert.equal(storage.peek(), null);
});

test('A read completing its asynchronous finally after clear cannot resurrect a saved household', async () => {
  const storage = disk(), finallyEntered = deferred(), finishFinally = deferred();
  const app = setup({adapter: storage.adapter, read: async () => {try {return receipt();} finally {finallyEntered.resolve(); await finishFinally.promise;}}});
  app.service.setRemember(true);
  const pending = app.service.readConfirmed(IDS); await finallyEntered.promise;
  await app.service.clear(); finishFinally.resolve();
  await rejects(pending, 'history-cancelled');
  assert.equal(storage.peek(), null);
  assert.equal(app.service.snapshot().meterId, null);
});

test('Invalidate and regrant for the same meter never authorizes an old answer or releases the newer guard', async () => {
  const entered = [deferred(), deferred()], gates = [deferred(), deferred()]; let index = 0;
  const app = setup({read: async () => {const call = index++; entered[call].resolve(); return gates[call].promise;}});
  const old = app.service.readConfirmed(IDS); await entered[0].promise;
  app.service.invalidatePending();
  const next = app.service.readConfirmed(IDS); await entered[1].promise;
  gates[0].resolve(receipt()); await rejects(old, 'history-cancelled');
  await rejects(app.service.readConfirmed(IDS), 'history-busy');
  assert.deepEqual(app.service.snapshot().days, []);
  const updated = receipt(); updated.day.intervals[1].kwh = 0.75;
  gates[1].resolve(updated); await next;
  assert.equal(app.service.snapshot().selectedDay.intervals[1].kwh, 0.75);
});

test('Both cleanup ports are attempted and partial failures block new reads until a successful retry', async () => {
  for (const failed of ['portal', 'storage', 'both']) {
    const storage = disk(); let blocked = true;
    const app = setup({adapter: {...storage.adapter, remove() {storage.calls.removes++; if (blocked && failed !== 'portal') throw Error(SECRET); storage.replace(null);}},
      clear: async () => {if (blocked && failed !== 'storage') throw Error(SECRET);}});
    await app.service.readConfirmed(IDS); app.service.setRemember(true);
    await assert.rejects(app.service.clear(), error => error.code === 'history-cleanup-failed' &&
      error.portalCleared === (failed === 'storage') && error.historyCleared === (failed === 'portal') && !error.message.includes(SECRET));
    assert.equal(app.calls.clear, 1);
    assert.equal(storage.calls.removes, 1);
    await rejects(app.service.readConfirmed(IDS), 'history-cleanup-failed');
    blocked = false; await app.service.clear();
    assert.equal(storage.peek(), null);
    assert.equal(app.service.snapshot().meterId, null);
  }
});

test('Close revokes a pending read and portal session while retaining previously remembered history', async () => {
  const storage = disk(), entered = deferred(), gate = deferred(); let delay = false;
  const app = setup({adapter: storage.adapter, read: async () => {if (delay) {entered.resolve(); await gate.promise;} return receipt();}});
  await app.service.readConfirmed(IDS); app.service.setRemember(true);
  const before = storage.peek(); delay = true;
  const pending = app.service.readConfirmed(IDS); await entered.promise;
  await app.service.close(); gate.resolve(); await rejects(pending, 'history-cancelled');
  assert.equal(storage.peek(), before);
  assert.equal(app.calls.clear, 1);
  await rejects(app.service.readConfirmed(IDS), 'history-closed');
  assert.throws(() => app.service.saveSettings({priceCt: 20}), error => error.code === 'history-closed');
  const next = setup({adapter: storage.adapter});
  assert.deepEqual(next.service.load().days, [IDS.date]);
  assert.equal(next.calls.read.length, 0);
});

test('A failed close is visible, keeps saved data and can retry portal cleanup without reopening reads', async () => {
  const storage = disk(); let fail = true;
  const app = setup({adapter: storage.adapter, clear: async () => {if (fail) throw Error(SECRET);}});
  await app.service.readConfirmed(IDS); app.service.setRemember(true);
  const before = storage.peek();
  await assert.rejects(app.service.close(), error => error.code === 'history-cleanup-failed' && error.historyCleared === false && error.portalCleared === false);
  assert.equal(storage.peek(), before);
  fail = false; await app.service.close();
  assert.equal(app.calls.clear, 2);
  await rejects(app.service.readConfirmed(IDS), 'history-closed');
});

test('A read crossing midnight retains the day selected before dispatch', async () => {
  const entered = deferred(), gate = deferred();
  const app = setup({now: Date.parse('2026-12-03T22:59:30Z'), read: async (date, expected) => {entered.resolve(); await gate.promise; return receipt(date, expected.meter);}});
  const pending = app.service.readConfirmed(IDS); await entered.promise;
  app.clock.now += 60000; gate.resolve();
  assert.equal((await pending).selectedDay.date, IDS.date);
});

test('Unusable persisted data and write failures cannot report success or fetch another household', async () => {
  const broken = disk(); broken.replace(SECRET);
  const app = setup({adapter: broken.adapter});
  assert.equal(app.service.load().storageStatus, 'unavailable');
  await rejects(app.service.readConfirmed(IDS), 'history-storage-failed');
  assert.equal(app.calls.read.length, 0);
  assert.equal(broken.peek(), SECRET);
  const storage = disk(); let fail = false;
  const second = setup({adapter: {...storage.adapter, write(text) {if (fail) throw Error(SECRET); storage.adapter.write(text);}}});
  second.service.setRemember(true); fail = true;
  await rejects(second.service.readConfirmed(IDS), 'history-read-failed');
  assert.deepEqual(second.service.snapshot().days, []);
  assert.equal(JSON.parse(storage.peek()).meterId, null);
});

test('Declared async store ports are rejected before invocation; accidental Promise results cannot report success', async () => {
  let invoked = 0;
  for (const method of ['read', 'write', 'remove', 'changed']) {
    const storage = disk();
    assert.throws(() => setup({adapter: {...storage.adapter, [method]: async () => {invoked++;}}}), error => error.code === 'history-storage-failed');
  }
  assert.equal(invoked, 0);
  for (const method of ['read', 'write', 'remove']) {
    const storage = disk(), app = setup({adapter: {...storage.adapter, [method]: () => Promise.reject(Error(SECRET))}});
    if (method === 'read') assert.equal(app.service.load().storageStatus, 'unavailable');
    else if (method === 'write') assert.throws(() => app.service.setRemember(true), error => error.code === 'history-storage-failed');
    else await rejects(app.service.clear(), 'history-cleanup-failed');
  }
});
