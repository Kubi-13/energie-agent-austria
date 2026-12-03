/* Private Windows portal boundary. No transport, filesystem, credentials or automatic login. */
'use strict';
const {isAsyncFunction} = require('node:util').types;
require('../dist/modules/day-analysis.js');
require('../dist/modules/agent-port.js');
require('../dist/modules/source-registry.js');
require('../dist/modules/local-store.js');
require('../dist/modules/local-service.js');

const SOURCE = 'wienernetze.privateportal';
const DAY = globalThis.EnergyDayAnalysis;
const messages = Object.freeze({
  'invalid-selection': 'Die bestätigte Zählpunktauswahl ist nicht gültig.',
  'selection-changed': 'Der Zählpunkt passt nicht zur bestätigten Auswahl oder gespeicherten Historie.',
  'history-busy': 'Ein Vorgang läuft noch. Bitte kurz warten.',
  'history-closed': 'Der private Test wurde beendet.',
  'history-cancelled': 'Die Übernahme wurde nach einer Änderung der Freigabe verworfen.',
  'history-read-failed': 'Die bestätigten Portalwerte konnten nicht sicher übernommen werden.',
  'history-storage-failed': 'Die lokalen Daten konnten nicht sicher verarbeitet werden.',
  'history-cleanup-failed': 'Die Portal-Sitzung oder lokalen Daten konnten nicht vollständig entfernt werden.'
});
function failure(code, details) {
  const error = new Error(messages[code]);
  error.code = code;
  if (details) Object.assign(error, details);
  return error;
}
function exact(value, keys) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const fields = Object.getOwnPropertyDescriptors(value), own = Reflect.ownKeys(fields);
  return own.length === keys.length && own.every(key => keys.includes(key) && Object.hasOwn(fields[key], 'value'));
}
function confirmedSelection(value, now) {
  if (!exact(value, ['account', 'meter', 'date']) || typeof value.account !== 'string' || !/^\d{1,20}$/.test(value.account) ||
      typeof value.meter !== 'string' || !/^AT[0-9A-Z]{31}$/.test(value.meter) ||
      typeof value.date !== 'string' || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(value.date)) throw failure('invalid-selection');
  const parsed = Date.parse(value.date + 'T00:00:00Z');
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value.date ||
      !Number.isSafeInteger(now) || DAY.bounds(value.date).end > now) throw failure('invalid-selection');
  return {account: value.account, meter: value.meter, date: value.date};
}

// Store ports are trusted synchronous code, not plugins. Reject declared async
// ports before calling them; a later Promise check catches accidental contract
// violations, but cannot undo side effects in an incorrectly implemented port.
// Native implementations own atomicity and recovery on failure.
function synchronousAdapter(input) {
  if (!input || ['read', 'write', 'remove'].some(key => typeof input[key] !== 'function') ||
      (input.changed !== undefined && typeof input.changed !== 'function') ||
      ['read', 'write', 'remove', 'changed'].some(key => isAsyncFunction(input[key]))) throw failure('history-storage-failed');
  const result = {};
  for (const key of ['read', 'write', 'remove', 'changed']) {
    if (typeof input[key] !== 'function') continue;
    const operation = input[key].bind(input);
    result[key] = (...args) => {
      const value = operation(...args);
      if (value && typeof value.then === 'function') {
        Promise.resolve(value).catch(() => {});
        throw failure('history-storage-failed');
      }
      return value;
    };
  }
  return Object.freeze(result);
}

function createHistoryService({reader, adapter = globalThis.EnergyLocalStore.memoryAdapter(), clock = Date.now} = {}) {
  if (!reader || typeof reader.read !== 'function' || typeof reader.clear !== 'function' || typeof clock !== 'function')
    throw failure('invalid-selection');
  const read = reader.read.bind(reader), removePortal = reader.clear.bind(reader);
  const store = globalThis.EnergyLocalStore.create({adapter: synchronousAdapter(adapter), clock});
  let generation = 0, grant = null, closed = false, cleanup = null, cleanupFailed = false;
  const current = context => context !== null && context === grant && context.generation === generation && !closed && !cleanup && !cleanupFailed;
  const registry = globalThis.EnergySourceRegistry.create({[SOURCE]: {
    isAuthorized: () => current(grant),
    listDates: () => current(grant) ? [grant.date] : [],
    async getDay(date) {
      const context = grant;
      if (!current(context) || context.used || date !== context.date) throw failure('history-cancelled');
      // Initial registry authorization awaits a microtask. Recheck a changed
      // native store before the reader can issue its own measurement GET.
      const currentStore = store.maintain();
      if (currentStore.data.meterId && currentStore.data.meterId !== context.meter) {
        context.failure = 'selection-changed'; throw failure('selection-changed');
      }
      if (currentStore.storageStatus === 'unavailable' || currentStore.revision !== context.revision) {
        context.failure = 'history-cancelled'; throw failure('history-cancelled');
      }
      context.used = true;
      let result;
      try { result = await read(date, {account: context.account, meter: context.meter}); }
      catch (error) {
        if (error?.message === 'selection-changed') context.failure = 'selection-changed';
        throw failure('history-read-failed');
      }
      if (!current(context)) throw failure('history-cancelled');
      if (!exact(result, ['day', 'meterSuffix'])) throw failure('history-read-failed');
      if (result.meterSuffix !== context.meter.slice(-6)) {
        context.failure = 'selection-changed'; throw failure('history-read-failed');
      }
      const day = result.day;
      // Do this before projecting any fields: server UI projections may strip a
      // demo marker. This service accepts only the reader's original strict day.
      if (!exact(day, ['date', 'timeZone', 'start', 'end', 'expectedIntervals', 'receivedIntervals', 'missingIntervals', 'complete', 'intervals']) ||
          day.date !== date || !Array.isArray(day.intervals) || day.intervals.length > 100 ||
          day.intervals.some(row => !exact(row, ['start', 'end', 'kwh', 'quality']) || row.quality !== 'unknown'))
        throw failure('history-read-failed');
      // Registry validates every interval and owns the canonical provenance.
      return {meterId: context.meter, day: {...day, intervals: day.intervals.map(row => ({...row}))}};
    }
  }}, {runtime: 'windows-private'});
  const core = globalThis.EnergyLocalService.create({store, registry, clock});

  function snapshot() {
    try {
      const value = core.snapshot();
      const cached = store.maintain().data;
      const entry = cached.entries.find(item => item.day.date === value.selectedDay?.date);
      if (cached.meterId !== value.meterId || (value.selectedDay && (!entry || JSON.stringify(entry.day) !== JSON.stringify(value.selectedDay))))
        throw failure('history-storage-failed');
      return {...value, provenance: entry ? {sourceId: entry.sourceId, receivedAt: entry.receivedAt,
        experimental: globalThis.EnergySourceRegistry.providerDefinition(entry.sourceId).experimental,
        quality: entry.day.intervals.length && entry.day.intervals.every(row => row.quality === 'measured') ? 'measured' : 'unknown'} : null};
    } catch { throw failure('history-storage-failed'); }
  }
  function writable() {
    if (closed) throw failure('history-closed');
    if (cleanup) throw failure('history-busy');
    if (cleanupFailed) throw failure('history-cleanup-failed');
  }
  function invalidatePending() {
    generation++;
    if (grant) grant.account = '';
    grant = null;
    core.invalidatePending();
  }
  async function readConfirmed(selection) {
    writable();
    if (grant) throw failure('history-busy');
    const selected = confirmedSelection(selection, clock());
    // Friendly error mapping; Core independently rechecks this before getDay.
    const before = snapshot();
    if (before.storageStatus === 'unavailable') throw failure('history-storage-failed');
    if (before.meterId && before.meterId !== selected.meter) throw failure('selection-changed');
    invalidatePending();
    const context = {...selected, generation, revision: store.maintain().revision, used: false, failure: null};
    grant = context;
    try {
      await core.readSource({sourceId: SOURCE, meterId: context.meter, date: context.date});
      if (!current(context)) throw failure('history-cancelled');
      return snapshot();
    } catch {
      throw failure(!current(context) ? 'history-cancelled' : context.failure || 'history-read-failed');
    } finally {
      // The registry's final authorization check must see this grant until the
      // entire core operation settles. An old finally cannot revoke a new grant.
      context.account = '';
      if (grant === context) invalidatePending();
    }
  }
  function mutate(method, input) {
    writable();
    try { core[method](input); return snapshot(); }
    catch { throw failure('history-storage-failed'); }
  }
  function cleanupOperation(erase) {
    if (erase && closed) return Promise.reject(failure('history-closed'));
    if (!erase) closed = true;
    invalidatePending(); // Synchronous, before portal cleanup or any await.
    if (cleanup) return cleanup;
    let portalResult, portalCleared = false, historyCleared = false;
    // Install the actual pending promise before invoking either port.
    let resolve, reject;
    const operation = new Promise((yes, no) => {resolve = yes; reject = no;});
    cleanup = operation;
    try { portalResult = Promise.resolve(removePortal()).then(() => {portalCleared = true;}, () => {}); }
    catch { portalResult = Promise.resolve(); }
    if (erase) {
      try { core.clear(); historyCleared = true; } catch {}
    }
    void (async () => {
      try {
        await portalResult;
        cleanupFailed = !portalCleared || (erase && !historyCleared);
        if (cleanupFailed) throw failure('history-cleanup-failed', {portalCleared, historyCleared});
        resolve(snapshot());
      } catch (error) {
        // Only our fixed cleanup/status errors may leave this operation.
        reject(error);
      } finally { if (cleanup === operation) cleanup = null; }
    })();
    return operation;
  }
  return Object.freeze({load: snapshot, snapshot, readConfirmed, invalidatePending,
    saveSettings: fields => mutate('saveSettings', fields), saveContract: fields => mutate('saveContract', fields),
    setRemember: value => mutate('setRemember', value), selectDay: date => mutate('selectDay', date),
    clear: () => cleanupOperation(true), close: () => cleanupOperation(false)});
}
module.exports = Object.freeze({createHistoryService});
