/* Bounded volatile rehearsal for daily reads. No timers, transport, credentials or storage. */
(() => {
  "use strict";
  const DAY = 86400000, MAX_TIME = 4102444800000;
  const DAY_KEYS = ["date", "timeZone", "start", "end", "expectedIntervals", "intervals", "receivedIntervals", "missingIntervals", "complete", "demo"];
  const ROW_KEYS = ["start", "end", "kwh", "quality"];
  const AUTH = new Set(["authorization-required", "unauthorized", "forbidden"]);
  const failure = code => Object.assign(new Error("Die tägliche Beispielabfrage konnte nicht sicher ausgeführt werden."), {code});

  function record(value, required, optional = []) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw failure("daily-read-invalid-data");
    const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
    if (required.some(key => !Object.hasOwn(descriptors, key)) || keys.some(key =>
      !required.includes(key) && !optional.includes(key) || !Object.hasOwn(descriptors[key], "value"))) throw failure("daily-read-invalid-data");
    const result = Object.create(null);
    for (const key of keys) result[key] = descriptors[key].value;
    return result;
  }
  function errorCode(error) {
    if (!error || (typeof error !== "object" && typeof error !== "function")) return null;
    try {
      const field = Object.getOwnPropertyDescriptor(error, "code");
      return field && Object.hasOwn(field, "value") && typeof field.value === "string" && AUTH.has(field.value) ? "authorization-required" : null;
    } catch (_) {return null;}
  }
  function validTime(value) {return Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME;}
  function readResult(value) {
    // A data object is not a thenable. Do not execute an unexpected "then"
    // getter while deciding whether an adapter returned a native Promise.
    const wrap = item => Object.freeze({value:item});
    try {return Promise.prototype.then.call(value, wrap);}
    catch (_) {return Promise.resolve(wrap(value));}
  }
  function shifted(date, delta) {
    return new Date(Date.parse(date + "T00:00:00Z") + delta * DAY).toISOString().slice(0, 10);
  }
  function checkedDay(value, date, analysis) {
    const input = record(value, DAY_KEYS);
    if (input.date !== date || input.timeZone !== "Europe/Vienna" || input.demo !== true ||
      !Number.isSafeInteger(input.start) || !Number.isSafeInteger(input.end) ||
      ![92, 96, 100].includes(input.expectedIntervals) || !Number.isSafeInteger(input.receivedIntervals) ||
      !Number.isSafeInteger(input.missingIntervals) || typeof input.complete !== "boolean" || !Array.isArray(input.intervals)) throw failure("daily-read-invalid-day");
    const lengthField = Object.getOwnPropertyDescriptor(input.intervals, "length"), length = lengthField?.value;
    if (!lengthField || !Object.hasOwn(lengthField, "value") || !Number.isSafeInteger(length) || length < 0 || length > 100) throw failure("daily-read-invalid-day");
    const fields = Object.getOwnPropertyDescriptors(input.intervals), keys = Reflect.ownKeys(fields);
    if (keys.length !== length + 1 ||
      keys.some(key => key !== "length" && (typeof key !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key) >= length || !Object.hasOwn(fields[key], "value")))) throw failure("daily-read-invalid-day");
    const intervals = [];
    for (let index = 0; index < length; index++) {
      const descriptor = fields[String(index)];
      if (!descriptor || !Object.hasOwn(descriptor, "value")) throw failure("daily-read-invalid-day");
      const row = record(descriptor.value, ROW_KEYS);
      if (!Number.isSafeInteger(row.start) || !Number.isSafeInteger(row.end) || typeof row.kwh !== "number" ||
        !Number.isFinite(row.kwh) || row.kwh < 0 || row.kwh > 1000000 || !["measured", "substitute", "provisional", "unknown"].includes(row.quality)) throw failure("daily-read-invalid-day");
      intervals.push({start:row.start, end:row.end, kwh:row.kwh, quality:row.quality});
    }
    const day = {date:input.date, timeZone:input.timeZone, start:input.start, end:input.end,
      expectedIntervals:input.expectedIntervals, intervals, receivedIntervals:input.receivedIntervals,
      missingIntervals:input.missingIntervals, complete:input.complete, demo:true};
    try {analysis.validateDay(day);} catch (_) {throw failure("daily-read-invalid-day");}
    intervals.sort((a, b) => a.start - b.start);
    for (const row of intervals) Object.freeze(row);
    Object.freeze(intervals);return Object.freeze(day);
  }

  function create(value = {}) {
    let options;
    try {options = record(value, ["readDay", "onDay"], ["clock", "maxCatchUpDays", "minRetryMs", "maxRetryMs"]);}
    catch (_) {throw failure("daily-read-unavailable");}
    const {clock = Date.now, readDay, onDay, maxCatchUpDays = 7, minRetryMs = 15 * 60 * 1000, maxRetryMs = 6 * 60 * 60 * 1000} = options;
    const analysis = globalThis.EnergyDayAnalysis;
    if (typeof clock !== "function" || typeof readDay !== "function" || typeof onDay !== "function" ||
      !Number.isSafeInteger(maxCatchUpDays) || maxCatchUpDays < 1 || maxCatchUpDays > 7 ||
      !Number.isSafeInteger(minRetryMs) || minRetryMs < 1000 || minRetryMs > DAY ||
      !Number.isSafeInteger(maxRetryMs) || maxRetryMs < minRetryMs || maxRetryMs > DAY ||
      !analysis || ["yesterday", "bounds", "validateDay"].some(name => typeof analysis[name] !== "function") || typeof AbortController !== "function") throw failure("daily-read-unavailable");
    let active = false, epoch = 0, requestEpoch = 0, running = null, online = false;
    let status = "stopped", nextAttemptAt = null, lastClock = null;
    const states = new Map();

    function snapshot() {
      const dates = Object.freeze([...states].filter(([, state]) => state.done).map(([date]) => date).sort());
      return Object.freeze({status, dates, count:dates.length, nextAttemptAt});
    }
    function cancelRequest() {requestEpoch++;running?.controller.abort();}
    function end(nextStatus) {
      active = false;epoch++;cancelRequest();online = false;status = nextStatus;nextAttemptAt = null;states.clear();lastClock = null;
      return snapshot();
    }
    function stop() {return end("stopped");}
    function now() {
      let value;
      try {value = clock();} catch (_) {end("clock-error");return null;}
      if (!validTime(value) || (lastClock !== null && value < lastClock)) {end("clock-error");return null;}
      lastClock = value;return value;
    }
    function windowAt(time) {
      const yesterday = analysis.yesterday(time);
      return Array.from({length:maxCatchUpDays}, (_, index) => shifted(yesterday, -index));
    }
    function refresh(time) {
      let dates;
      try {dates = windowAt(time);} catch (_) {end("clock-error");return null;}
      for (const date of [...states.keys()]) if (!dates.includes(date)) states.delete(date);
      for (const date of dates) if (!states.has(date)) states.set(date, {done:false, attempts:0, due:time, fingerprint:null});
      return dates;
    }
    function current(token) {return active && online && epoch === token.epoch && requestEpoch === token.requestEpoch && !token.controller.signal.aborted;}
    function settle(time) {
      if (!active) return;
      const dates = refresh(time);if (!dates) return;
      if (!online) {status = "offline";nextAttemptAt = null;return;}
      const pending = dates.map(date => states.get(date)).filter(state => !state.done);
      let midnight;
      try {midnight = analysis.bounds(shifted(dates[0], 1)).end;} catch (_) {end("clock-error");return;}
      if (!validTime(midnight)) {end("clock-error");return;}
      nextAttemptAt = pending.length ? Math.min(midnight, ...pending.map(state => state.due)) : midnight;
      status = !pending.length ? "current" : pending.some(state => state.fingerprint !== null) ? "partial" : pending.some(state => state.due <= time) ? "ready" : "waiting";
    }
    function defer(state, time, partial = false) {
      state.attempts = partial ? 0 : Math.min(20, state.attempts + 1);
      const delay = partial ? minRetryMs : Math.min(maxRetryMs, minRetryMs * (2 ** (state.attempts - 1)));
      state.due = Math.min(MAX_TIME, time + delay);
      if (state.due <= time) end("clock-error");
    }
    function start(value) {
      let options;
      try {options = record(value, ["sourceId", "confirmed"], ["meterId"]);} catch (_) {throw failure("daily-read-invalid-options");}
      if (options.confirmed !== true) throw failure("daily-read-confirmation-required");
      if (options.sourceId !== "example" || (options.meterId !== undefined && options.meterId !== null)) throw failure("daily-read-example-only");
      // Replacing a session revokes its pending read. The physical single-read
      // gate stays occupied until an adapter that ignores abort finally settles.
      epoch++;cancelRequest();states.clear();active = true;online = false;status = "ready";lastClock = null;
      const time = now();if (time === null || !refresh(time)) return snapshot();
      nextAttemptAt = time;return snapshot();
    }
    async function run(token, dates) {
      try {
        for (const date of dates) {
          if (!current(token)) break;
          const time = now();if (time === null) break;
          const window = refresh(time);if (!window || !window.includes(date)) break;
          const state = states.get(date);
          if (state.done || state.due > time) continue;
          status = "reading";nextAttemptAt = null;
          try {
            const {value} = await readResult(readDay(date, Object.freeze({signal:token.controller.signal})));
            if (!current(token)) break;
            const receivedAt = now();if (receivedAt === null) break;
            const live = refresh(receivedAt);if (!live || !live.includes(date)) break;
            if (value === null) {defer(state, receivedAt);continue;}
            const day = checkedDay(value, date, analysis);
            if (day.receivedIntervals === 0) {defer(state, receivedAt);continue;}
            // Complete estimated days must remain eligible for quality-only corrections.
            const confirmed = day.complete && day.intervals.every(row => row.quality === "measured");
            const fingerprint = confirmed ? null : JSON.stringify(day);
            if (confirmed || fingerprint !== state.fingerprint) {
              if (!current(token)) break;
              await onDay(day, Object.freeze({signal:token.controller.signal}));
              if (!current(token)) break;
              const acceptedAt = now();if (acceptedAt === null) break;
              const latest = refresh(acceptedAt);if (!latest || !latest.includes(date)) break;
              if (confirmed) {state.done = true;state.fingerprint = null;state.attempts = 0;state.due = null;}
              else {state.fingerprint = fingerprint;defer(state, acceptedAt, true);}
            } else defer(state, receivedAt, true);
          } catch (error) {
            if (!current(token)) break;
            if (errorCode(error) === "authorization-required") {end("authorization-required");break;}
            const failedAt = now();if (failedAt === null) break;
            defer(state, failedAt);
          }
        }
      } finally {
        if (running === token) running = null;
        if (active && epoch === token.epoch) {const time = now();if (time !== null) settle(time);}
      }
      return snapshot();
    }
    function tick(value = {online:false}) {
      let options;
      try {options = record(value, ["online"]);} catch (_) {return Promise.reject(failure("daily-read-invalid-options"));}
      if (typeof options.online !== "boolean") return Promise.reject(failure("daily-read-invalid-options"));
      if (!active) return Promise.resolve(snapshot());
      const time = now();if (time === null || !refresh(time)) return Promise.resolve(snapshot());
      online = options.online;
      if (!online) {cancelRequest();status = "offline";nextAttemptAt = null;return Promise.resolve(snapshot());}
      if (running) {status = current(running) ? "reading" : "waiting";nextAttemptAt = null;return Promise.resolve(snapshot());}
      const dates = windowAt(time).filter(date => !states.get(date).done && states.get(date).due <= time);
      if (!dates.length) {settle(time);return Promise.resolve(snapshot());}
      const token = {epoch, requestEpoch, controller:new AbortController()};
      running = token;
      return run(token, dates);
    }
    return Object.freeze({start, tick, stop, snapshot});
  }
  globalThis.EnergyDailyRead = Object.freeze({create});
})();
