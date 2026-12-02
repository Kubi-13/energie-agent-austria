(() => {
  "use strict";

  // This is a household cache, not a credential store or an encryption layer.
  // Copy every supported field explicitly; never serialize the live state.
  const DEFAULT_RETENTION_DAYS = 90;
  const RETENTION_DAYS = Object.freeze([30, 90, 365]);
  const DAY_MS = 24 * 60 * 60 * 1000;
  const invalid = () => { throw new TypeError("Die lokalen Haushaltsdaten haben ein ungültiges Format."); };
  function record(value) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) invalid();
    return value;
  }
  function text(value, fallback = "") {
    if (value === undefined) return fallback;
    if (typeof value !== "string") invalid();
    return value;
  }
  function flag(value, fallback = false) {
    if (value === undefined) return fallback;
    if (typeof value !== "boolean") invalid();
    return value;
  }
  function number(value, nullable = false) {
    if (nullable && (value === null || value === undefined)) return null;
    if (typeof value !== "number" || !Number.isFinite(value)) invalid();
    return value;
  }
  function index(value) {
    const result = value === undefined ? 0 : number(value);
    if (!Number.isInteger(result) || result < 0 || result > 4) invalid();
    return result;
  }
  function array(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) invalid();
    return value;
  }
  function interval(value) {
    const row = record(value);
    const time = number(row.time);
    if (!Number.isSafeInteger(time)) invalid();
    return {time, kwh:number(row.kwh)};
  }
  function retentionDays(value = DEFAULT_RETENTION_DAYS) {
    if (!RETENTION_DAYS.includes(value)) invalid();
    return value;
  }
  function prune(rows, days = DEFAULT_RETENTION_DAYS, now = Date.now()) {
    const cutoff = number(now) - retentionDays(days) * DAY_MS;
    // Validate before filtering so an expired malformed entry cannot bypass
    // the same allowlist used for the retained rows.
    return array(rows).map(interval).filter(row => row.time >= cutoff);
  }
  function contract(value) {
    const entry = record(value);
    return {
      supplier:text(entry.supplier), tariff:text(entry.tariff),
      contractNumber:text(entry.contractNumber), meter:text(entry.meter),
      validFrom:text(entry.validFrom), validUntil:text(entry.validUntil),
      priceCt:number(entry.priceCt, true)
    };
  }
  function encode(input, now = Date.now()) {
    const state = record(input);
    if (state.version !== 1) invalid();
    const settings = record(state.settings);
    const source = text(state.source, "manual");
    if (!["csv", "manual", "mixed", "reader"].includes(source)) invalid();
    const days = retentionDays(state.retentionDays);
    const saved = {
      version:1,
      profile:text(state.profile), meter:text(state.meter), operator:text(state.operator),
      rows:prune(state.rows, days, now), contracts:array(state.contracts).map(contract),
      retentionDays:days,
      source, agent:flag(state.agent, true), remember:flag(state.remember),
      settings:{priceCt:number(settings.priceCt, true), limitKw:number(settings.limitKw, true)},
      waitingForConnection:flag(state.waitingForConnection),
      step:index(state.step), reached:index(state.reached),
      tabletOnStart:flag(state.tabletOnStart),
      deviceMode:state.deviceMode === "tablet" ? "tablet" : "phone"
    };
    if (saved.step > saved.reached) invalid();
    if (state.reader !== undefined && state.reader !== null) {
      const reader = record(state.reader);
      if (reader.session === true) {
        const cursor = number(reader.cursor, true);
        if (cursor !== null && !Number.isSafeInteger(cursor)) invalid();
        saved.reader = {session:true, cursor};
      } else {
        // A bearer credential may still exist only in the current page during
        // migration or an unremembered connection. Keep its household, never it.
        saved.waitingForConnection = true;
      }
    }
    return JSON.stringify(saved);
  }

  const api = Object.freeze({encode, prune, retentionDays, DEFAULT_RETENTION_DAYS, RETENTION_DAYS});
  globalThis.EnergyDeviceStorage = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
