/* Private portal test: pure validation and date/model conversion, no network or disk writes.
 * Protocol evidence (community implementation, NOT a provider specification or live proof):
 * https://github.com/DarwinsBuddy/WienerNetzeSmartmeter/blob/main/custom_components/wnsm/api/client.py
 * https://github.com/DarwinsBuddy/WienerNetzeSmartmeter/blob/main/tests/it/__init__.py
 * No login reproduction, refresh-token exchange, arbitrary URL or API method is provided.
 */
"use strict";

require("../dist/modules/day-analysis.js");
const analysis = globalThis.EnergyDayAnalysis;
const PORTAL_ORIGIN = "https://smartmeter-web.wienernetze.at";
const SERVICE_ORIGIN = "https://service.wienernetze.at";
const READ_PATH = "/sm/api/user/messwerte/bewegungsdaten";
const QUARTER = 15 * 60 * 1000;
const ACCOUNT = /^[0-9]{1,20}$/;
const METER = /^AT[0-9A-Z]{31}$/;
const AUTHORIZATION = /^Bearer [A-Za-z0-9._~+\/-]+={0,2}$/;
const ERROR = "Die Portalwerte konnten nicht eindeutig und sicher zugeordnet werden. Es wurden keine Werte übernommen.";
const QUERY_KEYS = new Set(["geschaeftspartner", "zaehlpunktnummer", "rolle", "zeitpunktVon", "zeitpunktBis", "aggregat", "wandler"]);

function invalid() { throw new Error(ERROR); }

// JSON-shaped records only. Never invoke a supplied accessor or copy unknown keys.
function record(value, allowed, required = allowed) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) invalid();
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) invalid();
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.some(key => typeof key !== "string" || !allowed.includes(key) || !Object.hasOwn(descriptors[key], "value")) ||
      required.some(key => !Object.hasOwn(descriptors, key))) invalid();
  return value;
}

function validAuthorization(value) {
  return typeof value === "string" && value.length <= 8192 && AUTHORIZATION.test(value);
}

function selectionIds(selection) {
  record(selection, ["account", "meter", "authorization"], ["account", "meter"]);
  if (typeof selection.account !== "string" || !ACCOUNT.test(selection.account) ||
      typeof selection.meter !== "string" || !METER.test(selection.meter) ||
      (Object.hasOwn(selection, "authorization") && !validAuthorization(selection.authorization))) invalid();
  return {account: selection.account, meter: selection.meter};
}

function dayBounds(date) {
  // The caller supplies EnergyDayAnalysis.yesterday(), not a date supplied by a portal URL.
  if (typeof date !== "string" || !/^[2-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(date) || date.startsWith("9999-")) invalid();
  const result = analysis.bounds(date);
  if (![92, 96, 100].includes(result.expectedIntervals)) invalid();
  return result;
}

function timestamp(value) {
  if (typeof value !== "string" || value.length > 29) invalid();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) invalid();
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, fraction = "", offset] = match;
  const year = +yearText, month = +monthText, day = +dayText, hour = +hourText, minute = +minuteText, second = +secondText;
  if (year < 2000 || year > 9998 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) invalid();
  const midnight = new Date(Date.UTC(year, month - 1, day));
  if (midnight.toISOString().slice(0, 10) !== `${yearText}-${monthText}-${dayText}`) invalid();
  let offsetMinutes = 0;
  if (offset !== "Z") {
    const offsetHours = +offset.slice(1, 3), minutes = +offset.slice(4, 6);
    if (offsetHours > 14 || minutes > 59 || (offsetHours === 14 && minutes !== 0)) invalid();
    offsetMinutes = (offset[0] === "+" ? 1 : -1) * (offsetHours * 60 + minutes);
  }
  const expected = Date.UTC(year, month - 1, day, hour, minute, second, +(fraction + "000").slice(0, 3)) - offsetMinutes * 60000;
  const parsed = Date.parse(value);
  if (!Number.isSafeInteger(parsed) || parsed !== expected) invalid();
  return parsed;
}

/**
 * Observe an already authenticated portal GET. Invalid/irrelevant observations return null.
 * Only the Bearer header and validated IDs are returned; callers MUST keep them in RAM.
 * V001/different aggregates may reveal the current consumption selection, but no incoming
 * URL is reused. buildReadUrl always constructs a separate V002/NONE quarter-hour request.
 */
function captureRequest(url, method, headers) {
  try {
    if (method !== "GET" || typeof url !== "string" || url.length > 4096 || /[\s\\]/.test(url)) return null;
    // Check the raw path too: URL normalization must not hide dot segments or escaped paths.
    const raw = /^https:\/\/service\.wienernetze\.at(?::443)?([^?#]*)(?:\?[^#]*)?$/.exec(url);
    if (!raw || raw[1] !== READ_PATH) return null;
    const parsed = new URL(url);
    if (parsed.origin !== SERVICE_ORIGIN || parsed.username || parsed.password || parsed.hash || parsed.pathname !== READ_PATH) return null;
    const seen = new Set();
    for (const [key] of parsed.searchParams) {
      if (!QUERY_KEYS.has(key) || seen.has(key)) return null;
      seen.add(key);
    }
    const account = parsed.searchParams.get("geschaeftspartner"), meter = parsed.searchParams.get("zaehlpunktnummer");
    selectionIds({account, meter});
    if (!["V001", "V002"].includes(parsed.searchParams.get("rolle"))) return null;
    for (const field of ["zeitpunktVon", "zeitpunktBis"]) {
      if (seen.has(field)) timestamp(parsed.searchParams.get(field));
    }
    if (seen.has("aggregat") && !/^[A-Z_]{1,16}$/.test(parsed.searchParams.get("aggregat"))) return null;
    if (seen.has("wandler") && !["true", "false"].includes(parsed.searchParams.get("wandler"))) return null;
    if (headers === null || typeof headers !== "object" || Array.isArray(headers)) return null;
    const proto = Object.getPrototypeOf(headers);
    if (proto !== Object.prototype && proto !== null) return null;
    const descriptors = Object.getOwnPropertyDescriptors(headers);
    const headerNames = Reflect.ownKeys(descriptors);
    if (headerNames.length > 128 || headerNames.some(key => typeof key !== "string" || !Object.hasOwn(descriptors[key], "value"))) return null;
    const authNames = headerNames.filter(key => key.toLowerCase() === "authorization");
    if (authNames.length !== 1) return null;
    const authorization = descriptors[authNames[0]].value;
    if (!validAuthorization(authorization)) return null;
    return {authorization, account, meter};
  } catch (_) {
    return null; // No URL, token, ID, portal text or provider error is echoed.
  }
}

/** Return the single fixed read URL for a Wiener calendar day. Never contains credentials. */
function buildReadUrl(selection, date) {
  try {
    const {account, meter} = selectionIds(selection), bounds = dayBounds(date);
    const url = new URL(READ_PATH, SERVICE_ORIGIN);
    url.search = new URLSearchParams({
      geschaeftspartner: account,
      zaehlpunktnummer: meter,
      rolle: "V002",
      zeitpunktVon: new Date(bounds.start).toISOString(),
      zeitpunktBis: new Date(bounds.end - 1).toISOString(),
      aggregat: "NONE",
      wandler: "false"
    }).toString();
    return url.href;
  } catch (_) { invalid(); }
}

/**
 * Convert one already decoded JSON response to EnergyDayAnalysis's day model.
 * Strict known schema; no metadata/identifiers/secrets are copied to the returned day.
 * Every value remains quality="unknown": geschaetzt=false is not billing validation.
 * Null readings remain missing slots, and genuine zero readings remain present.
 */
function normalizeResponse(payload, selection, date) {
  try {
    const {account, meter} = selectionIds(selection), bounds = dayBounds(date);
    record(payload, ["descriptor", "values"]);
    const descriptor = record(payload.descriptor, ["geschaeftspartnernummer", "zaehlpunktnummer", "rolle", "aggregat", "granularitaet", "einheit"]);
    if (descriptor.geschaeftspartnernummer !== account || descriptor.zaehlpunktnummer !== meter ||
        descriptor.rolle !== "V002" || descriptor.aggregat !== "NONE" || descriptor.granularitaet !== "QH" ||
        !["WH", "KWH"].includes(descriptor.einheit)) invalid();
    if (!Array.isArray(payload.values) || payload.values.length > bounds.expectedIntervals) invalid();
    const factor = descriptor.einheit === "WH" ? 0.001 : 1;
    const seen = new Set(), intervals = [];
    for (const value of payload.values) {
      record(value, ["wert", "zeitpunktVon", "zeitpunktBis", "geschaetzt"]);
      const start = timestamp(value.zeitpunktVon), end = timestamp(value.zeitpunktBis);
      if (start < bounds.start || start >= bounds.end || (start - bounds.start) % QUARTER !== 0 ||
          end !== start + QUARTER || end > bounds.end || seen.has(start) || typeof value.geschaetzt !== "boolean") invalid();
      seen.add(start); // Null and populated duplicates conflict too.
      if (value.wert === null) continue;
      if (typeof value.wert !== "number" || !Number.isFinite(value.wert) || value.wert < 0) invalid();
      const kwh = value.wert === 0 ? 0 : value.wert * factor;
      if (!Number.isFinite(kwh) || kwh > 1000000) invalid();
      intervals.push({start, end, kwh, quality: "unknown"});
    }
    intervals.sort((a, b) => a.start - b.start);
    const day = {date, timeZone: "Europe/Vienna", ...bounds, intervals,
      receivedIntervals: intervals.length, missingIntervals: bounds.expectedIntervals - intervals.length,
      complete: intervals.length === bounds.expectedIntervals};
    analysis.summarize(day); // Shared domain checks, no network or persistence.
    return day;
  } catch (_) { invalid(); }
}

module.exports = Object.freeze({PORTAL_ORIGIN, SERVICE_ORIGIN, READ_PATH, captureRequest, buildReadUrl, normalizeResponse});
