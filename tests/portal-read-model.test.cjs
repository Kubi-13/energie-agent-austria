"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {PORTAL_ORIGIN, SERVICE_ORIGIN, READ_PATH, captureRequest, buildReadUrl, normalizeResponse} = require("../portal_test/read-model.cjs");
const analysis = globalThis.EnergyDayAnalysis;
const selection = Object.freeze({account: "1234567890", meter: "AT" + "0".repeat(31)});
const authorization = "Bearer SYNTHETIC_TEST_ONLY.session-not-a-real-token";
const date = "2026-12-02";

function fixture(day = date, unit = "KWH") {
  const bounds = analysis.bounds(day), values = [];
  for (let start = bounds.start; start < bounds.end; start += 900000) {
    values.push({wert: unit === "WH" ? 125 : 0.125, zeitpunktVon: new Date(start).toISOString(),
      zeitpunktBis: new Date(start + 900000).toISOString(), geschaetzt: false});
  }
  return {descriptor: {geschaeftspartnernummer: selection.account, zaehlpunktnummer: selection.meter,
    rolle: "V002", aggregat: "NONE", granularitaet: "QH", einheit: unit}, values};
}

test("Portal capture takes only a strict observed read request; credentials never appear in the generated URL", () => {
  const url = buildReadUrl(selection, date);
  assert.equal(PORTAL_ORIGIN, "https://smartmeter-web.wienernetze.at");
  assert.equal(new URL(url).origin, SERVICE_ORIGIN);
  assert.equal(new URL(url).pathname, READ_PATH);
  assert.deepEqual(captureRequest(url, "GET", {Authorization: authorization, Cookie: "discard-this-synthetic-value"}), {authorization, ...selection});
  assert.deepEqual(captureRequest(url.replace(SERVICE_ORIGIN, SERVICE_ORIGIN + ":443"), "GET", {authorization}), {authorization, ...selection});
  assert.equal(buildReadUrl({authorization, ...selection}, date), url);
  assert.ok(!url.includes("Bearer"));
  assert.ok(!url.includes("SYNTHETIC"));
});

test("Daily or aggregated observations can identify consumption but generated requests always ask for unaggregated V002", () => {
  const observed = new URL(buildReadUrl(selection, date));
  observed.searchParams.set("rolle", "V001"); observed.searchParams.set("aggregat", "DAY"); observed.searchParams.set("wandler", "true");
  const selected = captureRequest(observed.href, "GET", {Authorization: authorization});
  assert.deepEqual(selected, {authorization, ...selection});
  const outgoing = new URL(buildReadUrl(selected, date));
  assert.equal(outgoing.searchParams.get("rolle"), "V002");
  assert.equal(outgoing.searchParams.get("aggregat"), "NONE");
  assert.equal(outgoing.searchParams.get("wandler"), "false");
});

test("Capture rejects origin/path confusion, redirects, methods, duplicate IDs and authorization smuggling", () => {
  const valid = buildReadUrl(selection, date);
  const badUrls = [
    valid.replace("https:", "http:"), valid.replace("service.wienernetze.at", "service.wienernetze.at.evil.test"),
    valid.replace(SERVICE_ORIGIN, "https://service.wienernetze.at@evil.test"),
    valid.replace(SERVICE_ORIGIN, "https://user:password@service.wienernetze.at"),
    valid.replace(SERVICE_ORIGIN, SERVICE_ORIGIN + ":444"), valid + "#fragment", valid + "&url=https%3A%2F%2Fevil.test",
    valid.replace(READ_PATH, "/sm/api/../api/user/messwerte/bewegungsdaten"),
    valid.replace(READ_PATH, "/sm/api/user/messwerte/%62ewegungsdaten"), valid.replace(READ_PATH, READ_PATH + "/"),
    valid + "&geschaeftspartner=1234567890", valid + "&%67eschaeftspartner=1234567890",
    valid.replace("rolle=V002", "rolle=E002"), valid.replace("rolle=V002", "rolle=V002&rolle=V001"),
    valid.replace("geschaeftspartner=1234567890", "geschaeftspartner=..%2Fsecret"),
    valid.replace("zaehlpunktnummer=" + selection.meter, "zaehlpunktnummer=AT%3Cscript%3E"),
    "\n" + valid, valid.replace("/sm/", "\\sm/"), valid.replace("2026-12-01T23", "2026-02-30T23")
  ];
  for (const url of badUrls) assert.equal(captureRequest(url, "GET", {Authorization: authorization}), null, url);
  for (const method of ["POST", "DELETE", "PUT", "get", null]) assert.equal(captureRequest(valid, method, {Authorization: authorization}), null);
  for (const headers of [{}, {Authorization: "Basic x"}, {Authorization: authorization + "\r\nX-Evil: value"},
    {Authorization: authorization, authorization}, {Authorization: "Bearer " + "a".repeat(8192)}, {Authorization: [authorization]}, null]) {
    assert.equal(captureRequest(valid, "GET", headers), null);
  }
});

test("No supplied getters run and ambiguous selection records fail without echoing secrets", () => {
  let accessed = false;
  const headers = {get Authorization() { accessed = true; return authorization; }};
  assert.equal(captureRequest(buildReadUrl(selection, date), "GET", headers), null);
  assert.equal(accessed, false);
  for (const bad of [null, [], {...selection, url: "https://evil.test"}, {...selection, account: 1234567890},
    {...selection, meter: selection.meter.toLowerCase()}, {...selection, account: "SECRET_PASSWORD"},
    Object.create(selection), {...selection, authorization: "SECRET_PASSWORD"}]) {
    assert.throws(() => buildReadUrl(bad, date), error => !error.message.includes("SECRET_PASSWORD"));
  }
  const payload = fixture();
  Object.defineProperty(payload, "descriptor", {get() {accessed = true; return {};}, enumerable: true});
  assert.throws(() => normalizeResponse(payload, selection, date));
  assert.equal(accessed, false);
});

test("Wiener normal, spring and autumn days use 96, 92 and 100 UTC intervals", () => {
  for (const [day, expected, from, until] of [
    [date, 96, "2026-12-01T23:00:00.000Z", "2026-12-02T22:59:59.999Z"],
    ["2026-03-29", 92, "2026-03-28T23:00:00.000Z", "2026-03-29T21:59:59.999Z"],
    ["2026-10-25", 100, "2026-10-24T22:00:00.000Z", "2026-10-25T22:59:59.999Z"]
  ]) {
    const url = new URL(buildReadUrl(selection, day));
    assert.equal(url.searchParams.get("zeitpunktVon"), from);
    assert.equal(url.searchParams.get("zeitpunktBis"), until);
    const normalized = normalizeResponse(fixture(day), selection, day);
    assert.equal(normalized.expectedIntervals, expected);
    assert.equal(normalized.receivedIntervals, expected);
    assert.equal(normalized.complete, true);
    assert.equal(analysis.summarize(normalized).totalKwh, expected * 0.125);
  }
  for (const invalid of [null, "2026-02-30", "2026-2-02", "2026-12-02T00:00:00Z", "9999-12-31", "0000-01-01"]) {
    assert.throws(() => buildReadUrl(selection, invalid));
    assert.throws(() => normalizeResponse(fixture(), selection, invalid));
  }
});

test("Units normalize without inventing validation, while null readings remain gaps and zeros remain readings", () => {
  const raw = fixture(date, "WH"), snapshot = structuredClone(raw);
  raw.values[0].wert = 0; raw.values[1].wert = null; raw.values[2].geschaetzt = true;
  const before = structuredClone(raw), day = normalizeResponse(raw, selection, date);
  assert.deepEqual(raw, before);
  assert.equal(day.receivedIntervals, 95); assert.equal(day.missingIntervals, 1); assert.equal(day.complete, false);
  assert.equal(day.intervals[0].kwh, 0); assert.equal(day.intervals[1].kwh, 0.125);
  assert.ok(day.intervals.every(row => row.quality === "unknown"));
  assert.equal(analysis.summarize(day).slots[1].kwh, null);
  assert.ok(analysis.summarize(day).insights.some(item => item.title === "Qualität prüfen"));
  const empty = {...snapshot, values: []};
  assert.equal(analysis.summarize(normalizeResponse(empty, selection, date)).totalKwh, null);
  const nulls = fixture(); nulls.values.forEach(row => row.wert = null);
  assert.equal(normalizeResponse(nulls, selection, date).receivedIntervals, 0);
});

test("Explicit timestamp offsets identify the same quarters; response order is immaterial", () => {
  const raw = fixture();
  raw.values[0].zeitpunktVon = "2026-12-02T00:00:00+01:00";
  raw.values[0].zeitpunktBis = "2026-12-02T00:15:00+01:00";
  raw.values.reverse();
  const day = normalizeResponse(raw, selection, date);
  assert.equal(day.intervals[0].start, analysis.bounds(date).start);
  assert.equal(day.intervals.at(-1).end, analysis.bounds(date).end);
});

test("Descriptor identity, role, units and resolution cannot be replaced or interpreted as quarter-hour consumption", () => {
  const mutations = [
    raw => raw.descriptor.geschaeftspartnernummer = "9999999999", raw => raw.descriptor.zaehlpunktnummer = "AT" + "1".repeat(31),
    raw => raw.descriptor.rolle = "E002", raw => raw.descriptor.rolle = "V001", raw => raw.descriptor.granularitaet = "D",
    raw => raw.descriptor.aggregat = "DAY", raw => raw.descriptor.einheit = "KW", raw => raw.descriptor.einheit = "kWh",
    raw => raw.descriptor.einheit = null, raw => delete raw.descriptor.rolle, raw => raw.descriptor.authorization = "SECRET_PASSWORD",
    raw => raw.token = "SECRET_PASSWORD", raw => raw.values = null, raw => raw.values = {}, raw => raw.descriptor = []
  ];
  for (const mutate of mutations) {
    const raw = fixture(); mutate(raw);
    assert.throws(() => normalizeResponse(raw, selection, date), error => !error.message.includes("SECRET_PASSWORD"));
  }
});

test("Malformed, duplicated, misaligned and out-of-day readings fail closed including duplicates of a null slot", () => {
  const mutations = [
    raw => raw.values[0].wert = -1, raw => raw.values[0].wert = NaN, raw => raw.values[0].wert = Infinity,
    raw => raw.values[0].wert = true, raw => raw.values[0].wert = "0.125", raw => raw.values[0].wert = 1000001,
    raw => raw.values[0].geschaetzt = "false", raw => delete raw.values[0].geschaetzt,
    raw => raw.values[0].zeitpunktVon = "2026-12-01T23:00:00", raw => raw.values[0].zeitpunktVon = "2026-02-30T23:00:00Z",
    raw => raw.values[0].zeitpunktVon = "2026-12-01T23:00:01Z", raw => raw.values[0].zeitpunktVon = "2026-12-01T22:45:00Z",
    raw => raw.values[0].zeitpunktBis = "2026-12-01T23:30:00Z", raw => raw.values[0].zeitpunktBis = "2026-12-01T23:00:00Z",
    raw => raw.values[0].zeitpunktVon = "2026-12-01T24:00:00Z", raw => raw.values[0].zeitpunktVon = "2026-12-02T00:00:00+25:00",
    raw => raw.values[0].password = "SECRET_PASSWORD", raw => raw.values[0] = null,
    raw => {raw.values[1] = {...raw.values[0]}; raw.values[0].wert = null;},
    raw => raw.values.push({...raw.values[0]})
  ];
  for (const mutate of mutations) {
    const raw = fixture(); mutate(raw);
    assert.throws(() => normalizeResponse(raw, selection, date), error => !error.message.includes("SECRET_PASSWORD"));
  }
});

test("Prototype pollution and source text are not retained in the normalized model", () => {
  const raw = fixture();
  const poisoned = JSON.parse(JSON.stringify(raw).replace('"descriptor":{', '"descriptor":{"__proto__":{"polluted":true},'));
  assert.throws(() => normalizeResponse(poisoned, selection, date));
  assert.equal({}.polluted, undefined);
  const day = normalizeResponse(raw, {authorization, ...selection}, date);
  const text = JSON.stringify(day);
  for (const secret of [authorization, selection.account, selection.meter, "descriptor", "geschaeftspartner"]) assert.ok(!text.includes(secret));
  assert.deepEqual(Object.keys(day).sort(), ["date", "timeZone", "start", "end", "expectedIntervals", "intervals", "receivedIntervals", "missingIntervals", "complete"].sort());
});
