/* Native example connection only. No transport, credentials or profile storage. */
(() => {
  "use strict";
  const LIMIT = 400000, HISTORY_LIMIT = 2*1024*1024, METER = /^AT[0-9A-Z]{31}$/, SESSION = /^[a-f0-9]{32}$/;
  const HISTORY_METHODS = ["historySnapshotExample","enableHistoryExample","pauseHistoryExample","clearHistoryExample"];
  const STORE_ONCE = "storeHistoryOnceExample";
  const DAY_FIELDS = ["date", "timeZone", "start", "end", "expectedIntervals", "intervals", "receivedIntervals", "missingIntervals", "complete", "demo"];
  const CODES = new Set(["session-required", "confirmation-required", "invalid-request", "invalid-response", "read-in-progress", "request-cancelled", "unavailable", "access-storage-unavailable", "access-mismatch", "history-storage-unavailable", "history-mismatch", "history-schedule-unavailable"]);
  let owner = null;
  const failure = code => Object.assign(new Error("Die Wiener-Netze-Beispielverbindung ist gerade nicht verfügbar."), {code:CODES.has(code) ? code : "invalid-response"});
  function record(value, required, optional = []) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw failure("invalid-response");
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    if (required.some(key => !Object.hasOwn(fields,key)) || keys.some(key => !required.includes(key) && !optional.includes(key) || !Object.hasOwn(fields[key],"value"))) throw failure("invalid-response");
    const result = Object.create(null);
    for (const key of keys) result[key] = fields[key].value;
    return result;
  }
  function list(value, limit, minimum = 0) {
    if (!Array.isArray(value)) throw failure("invalid-response");
    const size = Object.getOwnPropertyDescriptor(value,"length")?.value;
    if (!Number.isSafeInteger(size) || size < minimum || size > limit) throw failure("invalid-response");
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    if (keys.length !== size + 1 || keys.some(key => key !== "length" && (typeof key !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key) >= size || !Object.hasOwn(fields[key],"value")))) throw failure("invalid-response");
    return Array.from({length:size}, (_, index) => {
      const field = fields[String(index)];
      if (!field || !Object.hasOwn(field,"value")) throw failure("invalid-response");
      return field.value;
    });
  }
  const clone = value => JSON.parse(JSON.stringify(value));
  function parse(raw, limit = LIMIT) {
    if (typeof raw !== "string" || !raw.length || raw.length > limit) throw failure("invalid-response");
    let bytes = 0;
    for (const character of raw) {
      const point = character.codePointAt(0);
      bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
      if (bytes > limit) throw failure("invalid-response");
    }
    try {return JSON.parse(raw);} catch (_) {throw failure("invalid-response");}
  }
  function day(value, date, analysis) {
    const input = record(value,DAY_FIELDS);
    if (input.date !== date || input.timeZone !== "Europe/Vienna" || input.demo !== true) throw failure("invalid-response");
    const intervals = list(input.intervals,100).map(value => {
      const row = record(value,["start","end","kwh","quality"]);
      if (!Number.isSafeInteger(row.start) || !Number.isSafeInteger(row.end) || !Number.isFinite(row.kwh) || row.kwh < 0 || row.kwh > 1000000 || !["measured","substitute","provisional","unknown"].includes(row.quality)) throw failure("invalid-response");
      return {start:row.start,end:row.end,kwh:row.kwh,quality:row.quality};
    });
    const result = {date:input.date,timeZone:input.timeZone,start:input.start,end:input.end,expectedIntervals:input.expectedIntervals,
      intervals,receivedIntervals:input.receivedIntervals,missingIntervals:input.missingIntervals,complete:input.complete,demo:true};
    try {analysis.validateDay(result);} catch (_) {throw failure("invalid-response");}
    intervals.sort((a,b) => a.start-b.start);
    return result;
  }
  function acquire(host = globalThis.WienerNetzeHost, options = {}) {
    let config;
    try {config = record(options,[],["clock"]);} catch (_) {throw failure("invalid-request");}
    const clock = config.clock === undefined ? Date.now : config.clock;
    const analysis = globalThis.EnergyDayAnalysis;
    if (!host || typeof clock !== "function" || !analysis || ["validateDay","yesterday","previousWeekDate"].some(name => typeof analysis[name] !== "function")) throw failure("unavailable");
    const methods = Object.create(null);
    const requiredMethods = ["beginExample","confirmExample","readYesterdayExample","disconnectExample"];
    const optionalMethods = ["readDayExample","accessStatusExample","saveAccessExample","rotateAccessExample","clearAccessExample",...HISTORY_METHODS,STORE_ONCE];
    for (const name of [...requiredMethods,...optionalMethods]) {
      // The JavaScriptInterface is a trusted, fixed native capability. Reject
      // accessor-backed JS test doubles rather than executing their getters.
      let descriptor;
      try {descriptor = Object.getOwnPropertyDescriptor(host,name);} catch (_) {throw failure("unavailable");}
      if (descriptor && !Object.hasOwn(descriptor,"value")) throw failure("unavailable");
      const method = descriptor ? descriptor.value : host[name];
      if (method === undefined && optionalMethods.includes(name)) continue;
      if (typeof method !== "function") throw failure("unavailable");
      methods[name] = method;
    }
    const token = {};
    let active = true, generation = 0, busy = false, disconnecting = false, session = null, nativeSession = null, meterId = null, meters = [], cached = null;
    let coordinator = null, readScope = null, pendingPair = null, lastReadError = null, retainedHistory = false, currentHistory = null;
    const pairs = new Map();
    const accessMethods = ["accessStatusExample","saveAccessExample","rotateAccessExample","clearAccessExample"];
    const hasAccess = accessMethods.every(name => typeof methods[name] === "function");
    const hasHistory = HISTORY_METHODS.every(name => typeof methods[name] === "function");
    const hasStoreOnce = hasHistory && typeof methods[STORE_ONCE] === "function";
    const hasDailyRead = typeof methods.readDayExample === "function" && typeof globalThis.EnergyDailyRead?.create === "function";
    const current = id => active && owner === token && (id === undefined || id === generation);
    const check = id => {if (!current(id)) throw failure("request-cancelled");};
    function stopReads() {coordinator?.stop();coordinator = null;readScope = pendingPair = lastReadError = null;pairs.clear();cached = null;retainedHistory = false;currentHistory = null;}
    function reset() {stopReads();session = meterId = null;meters = [];}
    function release(resource) {
      if (!resource || resource.revoked) return;
      resource.revoked = true;if (nativeSession === resource) nativeSession = null;
      // Always revoke this exact token, even after this lease lost ownership.
      // A late old begin must never disconnect a newer lease's native session.
      try {methods.disconnectExample.call(host,resource.session);} catch (_) {}
    }
    function date() {
      let instant;
      try {instant = clock();} catch (_) {throw failure("invalid-response");}
      if (!Number.isSafeInteger(instant) || instant < 0 || instant > 4102444800000) throw failure("invalid-response");
      try {return analysis.yesterday(instant);} catch (_) {throw failure("invalid-response");}
    }
    function allowedDates(count = 7) {
      const last = Date.parse(date()+"T00:00:00Z");
      return Array.from({length:count},(_,index) => new Date(last-index*86400000).toISOString().slice(0,10));
    }
    function updateCached(id = generation) {
      const allowed = allowedDates(retainedHistory ? 30 : 7), references = new Set(allowedDates(30));
      check(id);
      for (const key of pairs.keys()) if (!allowed.includes(key)) pairs.delete(key);
      for (const [key,pair] of pairs) if (pair.referenceDay && !references.has(pair.referenceDay.date)) pairs.set(key,{day:pair.day,referenceDay:null});
      cached = [...pairs].sort(([a],[b]) => b.localeCompare(a))[0]?.[1] || null;
    }
    function pairFrom(value, expectedDate, expectedSession, expectedMeter) {
      if (value.session !== expectedSession || value.meterId !== expectedMeter || value.status !== "ready") throw failure("invalid-response");
      return {day:day(value.day,expectedDate,analysis),referenceDay:day(value.referenceDay,analysis.previousWeekDate(expectedDate),analysis)};
    }
    function checkedHistory(value) {
      const input = record(value,["state","enabled","retentionDays","lastAttemptAt","lastSuccessAt","status","pairs"]);
      if (!["absent","ready","different-meter"].includes(input.state) || typeof input.enabled !== "boolean" || input.retentionDays !== 30 ||
        !["never","waiting","offline","updated","retry","paused"].includes(input.status) ||
        [input.lastAttemptAt,input.lastSuccessAt].some(value => value !== null && (!Number.isSafeInteger(value) || value<0 || value>4102444800000))) throw failure("invalid-response");
      const allowed = new Set(allowedDates(30)), seen = new Set();
      const loaded = list(input.pairs,30).map(value => {
        const pair = record(value,["day","referenceDay"]), date = record(pair.day,DAY_FIELDS).date;
        if (typeof date !== "string" || !allowed.has(date) || seen.has(date)) throw failure("invalid-response");
        seen.add(date);
        const currentDay = day(pair.day,date,analysis), referenceDate = analysis.previousWeekDate(date);
        const referenceDay = pair.referenceDay === null ? null : day(pair.referenceDay,referenceDate,analysis);
        if (referenceDay && !allowed.has(referenceDate)) throw failure("invalid-response");
        return {day:currentDay,referenceDay};
      }).sort((a,b) => b.day.date.localeCompare(a.day.date));
      if (input.state !== "ready" && (input.enabled || loaded.length || input.lastAttemptAt !== null || input.lastSuccessAt !== null || input.status !== "never")) throw failure("invalid-response");
      if (input.status === "paused" && input.enabled) throw failure("invalid-response");
      const observed = new Map();
      for (const pair of loaded) for (const value of [pair.day,pair.referenceDay].filter(Boolean)) {
        const encoded = JSON.stringify(value);
        if (observed.has(value.date) && observed.get(value.date) !== encoded) throw failure("invalid-response");
        observed.set(value.date,encoded);
      }
      return {...input,pairs:loaded};
    }
    async function historyReply(name, id, expectedSession, expectedMeter, beforeOnce = null) {
      const value = await invoke(name,name === "historySnapshotExample" ? [expectedSession] : [expectedSession,true],id,["ok","mode","session","meterId","history"]);check(id);
      if (value.session !== expectedSession || value.meterId !== expectedMeter) throw failure("invalid-response");
      const result = checkedHistory(value.history);check(id);
      if (name === "enableHistoryExample" && (result.state !== "ready" || !result.enabled)) throw failure("invalid-response");
      if (name === "pauseHistoryExample" && (result.state === "different-meter" || result.enabled)) throw failure("invalid-response");
      if (name === STORE_ONCE && (!beforeOnce || result.state !== "ready" || !result.pairs.length || result.enabled !== beforeOnce.enabled
        || result.status !== (beforeOnce.state === "absent" ? "paused" : beforeOnce.status) || result.lastAttemptAt !== beforeOnce.lastAttemptAt
        || result.lastSuccessAt !== beforeOnce.lastSuccessAt)) throw failure("invalid-response");
      if (name === "clearHistoryExample") {
        if (result.state !== "absent") throw failure("invalid-response");
        stopReads();beginDailyRead();
      } else {
        retainedHistory = result.state === "ready";
        // A different meter never contributes any foreign values. Confirming a
        // new meter already revoked the former session's volatile map.
        if (retainedHistory) {
          const observed = new Map();
          for (const pair of result.pairs) {pairs.set(pair.day.date,pair);observed.set(pair.day.date,pair.day);if (pair.referenceDay) observed.set(pair.referenceDay.date,pair.referenceDay);}
          // A checked native snapshot is the authority for corrected dates.
          // Apply each version to every cached occurrence, including references.
          for (const [date,pair] of pairs) pairs.set(date,{day:observed.get(date) || pair.day,
            referenceDay:observed.get(analysis.previousWeekDate(date)) || pair.referenceDay});
        }
        updateCached(id);
        if (name === "enableHistoryExample") {
          // Earlier RAM-only successes must be fetched again after the user
          // enables persistence, otherwise the coordinator would skip them.
          coordinator?.stop();coordinator = null;readScope = pendingPair = lastReadError = null;beginDailyRead();
        }
      }
      currentHistory = result;
      if (name === "pauseHistoryExample" && !coordinator) beginDailyRead();
      return {mode:"example",history:clone(result)};
    }
    function historyState() {
      if (!current() || !currentHistory) return null;
      const id = generation, allowed = new Set(allowedDates(30));check(id);
      const retained = currentHistory.pairs.filter(pair => allowed.has(pair.day.date)).map(pair => ({day:pair.day,
        referenceDay:pair.referenceDay && allowed.has(pair.referenceDay.date) ? pair.referenceDay : null}));
      return {mode:"example",history:clone({...currentHistory,pairs:retained})};
    }
    function beginDailyRead() {
      if (!hasDailyRead) return;
      const grantSession = session, grantMeter = meterId;
      coordinator = EnergyDailyRead.create({clock,readDay:async (requestedDate,{signal}) => {
        const scope = readScope;
        if (!scope || scope.session !== grantSession || scope.meterId !== grantMeter || signal.aborted) throw failure("request-cancelled");
        check(scope.id);
        if (scope.error) throw failure(scope.error.code);
        try {
          if (!allowedDates().includes(requestedDate)) throw failure("invalid-request");
          const value = await invoke("readDayExample",[grantSession,requestedDate],scope.id,["ok","mode","session","meterId","status","day","referenceDay"]);
          check(scope.id);if (signal.aborted) throw failure("request-cancelled");
          const result = pairFrom(value,requestedDate,grantSession,grantMeter);
          pendingPair = {scope,date:requestedDate,result};
          // A validated empty response is useful status metadata, not a measured
          // zero. Never replace an already received partial day with emptiness.
          if (!result.day.receivedIntervals && !pairs.has(requestedDate)) {pairs.set(requestedDate,result);updateCached();}
          return result.day;
        } catch (error) {
          if (current(scope.id) && !signal.aborted) {
            scope.error = failure(CODES.has(error?.code) ? error.code : "invalid-response");lastReadError = scope.error;
          }
          throw Object.assign(new Error(),{code:["session-required","confirmation-required"].includes(scope.error?.code) ? "authorization-required" : "unavailable"});
        }
      },onDay:(accepted,{signal}) => {
        const pending = pendingPair, scope = readScope;
        if (!scope || pending?.scope !== scope || pending.date !== accepted.date || signal.aborted) throw failure("request-cancelled");
        check(scope.id);
        pairs.set(accepted.date,{day:clone(accepted),referenceDay:pending.result.referenceDay});updateCached();
      }});
      coordinator.start({sourceId:"example",confirmed:true});
    }
    async function invoke(name, args, id, fields, onIssued) {
      check(id);
      let raw, issued = null;
      try {raw = methods[name].apply(host,args);} catch (_) {check(id);throw failure("unavailable");}
      try {
        const value = parse(raw,HISTORY_METHODS.includes(name) || name === STORE_ONCE ? HISTORY_LIMIT : LIMIT);
        if (name === "beginExample" && value?.ok === true && value.mode === "example" && typeof value.session === "string" && SESSION.test(value.session)) {
          issued = {session:value.session,revoked:false};onIssued?.(issued);
          if (current(id)) nativeSession = issued;else release(issued);
        }
        // Register an issued native token before yielding. This also handles a
        // reentrant close/acquire inside the native begin call before it returns.
        await Promise.resolve();check(id);
        if (value?.ok === false) {
          const error = record(value,["ok","code"]);
          throw failure(CODES.has(error.code) ? error.code : "invalid-response");
        }
        const result = record(value,fields);
        if (result.ok !== true || result.mode !== "example") throw failure("invalid-response");
        return result;
      } catch (error) {
        release(issued);throw error;
      }
    }
    async function begin() {
      check();if (busy) throw failure("read-in-progress");
      const id = ++generation;busy = true;reset();release(nativeSession);
      let issued = null;
      try {
        const value = await invoke("beginExample",[],id,["ok","mode","session","meters","status"],resource => {issued = resource;});check(id);
        if (typeof value.session !== "string" || !SESSION.test(value.session) || value.status !== "select-meter") throw failure("invalid-response");
        const seen = new Set();
        const points = list(value.meters,100,1).map(value => {
          const point = record(value,["id","label"]);
          if (typeof point.id !== "string" || !METER.test(point.id) || seen.has(point.id) || typeof point.label !== "string" || !point.label.length || point.label.length > 100 || /[\u0000-\u001f\u007f]/.test(point.label)) throw failure("invalid-response");
          seen.add(point.id);return {id:point.id,label:point.label};
        });
        session = value.session;nativeSession = issued;meters = points;
        return {mode:"example",session,meters:clone(meters),status:"select-meter"};
      } catch (error) {
        release(issued);throw error;
      } finally {if (id === generation) busy = false;}
    }
    async function confirm(idValue, options = {}) {
      check();let consent;
      try {consent = record(options,["confirmed"]);} catch (_) {throw failure("confirmation-required");}
      if (consent.confirmed !== true) throw failure("confirmation-required");
      if (!session) throw failure("session-required");
      if (typeof idValue !== "string" || !METER.test(idValue) || !meters.some(point => point.id === idValue)) throw failure("invalid-request");
      // An explicit meter change revokes an ongoing read before a new identity
      // is accepted. Other operations retain the single-operation guard.
      if (busy && !readScope) throw failure("read-in-progress");
      const id = ++generation, expectedSession = session;busy = true;stopReads();meterId = null;
      try {
        const value = await invoke("confirmExample",[expectedSession,idValue,true],id,["ok","mode","session","meterId","status"]);check(id);
        if (value.session !== expectedSession || value.meterId !== idValue || value.status !== "ready") throw failure("invalid-response");
        meterId = idValue;beginDailyRead();return {mode:"example",session,meterId,status:"ready"};
      } finally {if (id === generation) busy = false;}
    }
    async function readYesterday() {
      check();if (!session) throw failure("session-required");if (!meterId) throw failure("confirmation-required");
      if (busy) throw failure("read-in-progress");
      const id = ++generation, expectedSession = session, expectedMeter = meterId, expectedDate = date();busy = true;
      try {
        if (coordinator) {
          updateCached();const scope = {id,session:expectedSession,meterId:expectedMeter,error:null};readScope = scope;pendingPair = null;
          const state = await coordinator.tick({online:true});check(id);
          if (scope.error) throw scope.error;
          if (state.status === "clock-error") throw failure("invalid-response");
          if (hasHistory) await historyReply("historySnapshotExample",id,expectedSession,expectedMeter);
          updateCached();if (!cached) throw lastReadError || failure("session-required");
          return clone(cached);
        }
        const value = await invoke("readYesterdayExample",[expectedSession],id,["ok","mode","session","meterId","status","day","referenceDay"]);check(id);
        const result = pairFrom(value,expectedDate,expectedSession,expectedMeter);
        check(id);cached = result;pairs.clear();pairs.set(result.day.date,result);
        if (hasHistory) await historyReply("historySnapshotExample",id,expectedSession,expectedMeter);
        return clone(cached || result);
      } finally {if (id === generation) {busy = false;readScope = pendingPair = null;}}
    }
    async function readCached() {
      const id = generation;check(id);
      await Promise.resolve();check(id);
      updateCached(id);
      if (!session || !meterId || !cached) throw failure("session-required");
      return clone(cached);
    }
    function history() {
      if (!current()) return [];
      const id = generation;updateCached(id);check(id);
      return clone([...pairs.values()].sort((a,b) => b.day.date.localeCompare(a.day.date)));
    }
    async function access(name, options) {
      check();if (!session) throw failure("session-required");if (!meterId) throw failure("confirmation-required");
      if (!hasAccess) throw failure("unavailable");if (busy) throw failure("read-in-progress");
      if (name !== "accessStatusExample") {
        let fields;try {fields = record(options,["confirmed"]);} catch (_) {throw failure("confirmation-required");}
        if (fields.confirmed !== true) throw failure("confirmation-required");
      }
      const id = ++generation, expectedSession = session, expectedMeter = meterId;busy = true;
      try {
        const value = await invoke(name,name === "accessStatusExample" ? [expectedSession] : [expectedSession,true],id,["ok","mode","session","meterId","access"]);check(id);
        if (value.session !== expectedSession || value.meterId !== expectedMeter || !["absent","ready","different-meter"].includes(value.access)) throw failure("invalid-response");
        return {mode:"example",access:value.access};
      } finally {if (id === generation) busy = false;}
    }
    async function historyOperation(name, options) {
      check();if (!session) throw failure("session-required");if (!meterId) throw failure("confirmation-required");
      if (!hasHistory) throw failure("unavailable");
      if (name === STORE_ONCE && !hasStoreOnce) throw failure("unavailable");
      if (busy && !(readScope && ["pauseHistoryExample","clearHistoryExample"].includes(name))) throw failure("read-in-progress");
      if (name !== "historySnapshotExample") {
        let fields;try {fields = record(options,["confirmed"]);} catch (_) {throw failure("confirmation-required");}
        if (fields.confirmed !== true) throw failure("confirmation-required");
      }
      if (readScope) {coordinator?.stop();coordinator = null;readScope = pendingPair = lastReadError = null;}
      const id = ++generation, expectedSession = session, expectedMeter = meterId;busy = true;
      try {
        let before = null;
        if (name === STORE_ONCE) {
          before = (await historyReply("historySnapshotExample",id,expectedSession,expectedMeter)).history;
          if (before.state === "different-meter") throw failure("history-mismatch");
        }
        return await historyReply(name,id,expectedSession,expectedMeter,before);
      }
      finally {if (id === generation) busy = false;}
    }
    async function disconnect() {
      check();if (disconnecting) throw failure("read-in-progress");
      const id = ++generation, previous = nativeSession;busy = disconnecting = true;reset();
      try {
        if (previous && !previous.revoked) {
          const value = await invoke("disconnectExample",[previous.session],id,["ok","mode","status"]);check(id);
          if (value.status !== "disconnected") throw failure("invalid-response");
          previous.revoked = true;
        }
        nativeSession = null;return {mode:"example",status:"disconnected"};
      } finally {if (id === generation) busy = disconnecting = false;}
    }
    function close() {
      if (!active) return;
      const previous = nativeSession;
      active = false;generation++;busy = disconnecting = false;reset();nativeSession = null;if (owner === token) owner = null;
      release(previous);
    }
    token.revoke = close;
    const previousOwner = owner;owner = token;previousOwner?.revoke();
    return Object.freeze({begin,confirm,readYesterday,readCached,history,disconnect,close,
      accessAvailable:() => current() && hasAccess,
      accessStatus:() => access("accessStatusExample"),saveAccess:options => access("saveAccessExample",options),
      rotateAccess:options => access("rotateAccessExample",options),clearAccess:options => access("clearAccessExample",options),
      historyAvailable:() => current() && hasHistory,historyState,
      historyOnceAvailable:() => current() && hasStoreOnce,
      historySnapshot:() => historyOperation("historySnapshotExample"),enableHistory:options => historyOperation("enableHistoryExample",options),
      storeHistoryOnce:options => historyOperation(STORE_ONCE,options),
      pauseHistory:options => historyOperation("pauseHistoryExample",options),clearHistory:options => historyOperation("clearHistoryExample",options),
      hasDay() {
        if (!current()) return false;
        try {const id = generation;updateCached(id);return current(id) && Boolean(session && meterId && cached);}
        catch (_) {pairs.clear();cached = null;return false;}
      }});
  }
  globalThis.EnergyAndroidWienerNetze = Object.freeze({acquire});
})();
