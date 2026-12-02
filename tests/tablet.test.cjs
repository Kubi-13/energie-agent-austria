const test = require("node:test");
const assert = require("node:assert/strict");
require("../dist/modules/report.js");
require("../dist/modules/tablet.js");
const {currentPower, summarize} = globalThis.EnergyTablet;
const now = Date.parse("2026-03-29T04:00:00+02:00");
const online = {connection: "online", live: {time: now - 40000, watts: 0}};

test("Live-Wert braucht Stationskontakt und eine frische Messung", () => {
  assert.equal(currentPower(online, now), 0);
  assert.equal(currentPower(online, now + 1), null);
  assert.equal(currentPower(online, now - 40001), null);
  for (const connection of ["unreachable", "unpaired", "connecting", "meter-offline", "waiting"]) {
    assert.equal(currentPower({...online, connection}, now), null);
  }
  assert.equal(currentPower({connection: "online", rows: [{time: now, kwh: 1}]}, now), null);
});

test("Zeitumstellungen und Tageswechsel zählen Wiener Viertelstunden", () => {
  assert.equal(summarize([], now, "today").slots.length, 92);
  assert.equal(summarize([], now, "today").due, 12);
  const midnight = Date.parse("2026-10-26T00:00:00+01:00");
  assert.equal(summarize([], midnight, "yesterday").due, 100);
  assert.equal(summarize([], midnight, "today").due, 0);
});

test("Null, Lücke und noch nicht beendete Viertelstunde bleiben unterscheidbar", () => {
  const result = summarize([{time: now - 1800000, kwh: 0}, {time: now - 900000, kwh: .125}, {time: now, kwh: 1}], now, "today");
  assert.equal(result.recorded, 2);
  assert.equal(result.total, .125);
  assert.equal(result.slots[0].kwh, undefined);
});
