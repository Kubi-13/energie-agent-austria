const {test} = require("node:test");
const assert = require("node:assert/strict");
const {schedule, estimate} = require("../dist/modules/contract-cost.js");

const a = "AT12345612345ABCDEFGHIJKLMNOPQRST";
const b = "AT12345612345ABCDEFGHIJKLMNOPQRSU";
const contract = (validFrom, priceCt, validUntil = "", meter = "") => ({validFrom, priceCt, validUntil, meter});
const row = (text, kwh = 1) => ({time:Date.parse(text), kwh});

test("Zeitfolge ist nach Beginn sortiert und auf den lokalen Zählpunkt begrenzt", () => {
  const local = contract("2026-03-01", 0);
  const own = contract("2026-02-01", 10, "", a);
  const unknown = contract("2026-04-01", null);
  const contracts = [unknown, local, own, contract("2026-01-01", 20, "", b), contract("", 33)];
  assert.deepEqual(schedule(contracts, a), [own, local, unknown]);
  assert.deepEqual(schedule(contracts, ""), [local, unknown]);
  assert.equal(contracts[0], unknown);
});

test("23- und 25-Stunden-Tage umfassen exakt die erfassten Wiener Viertelstunden", () => {
  for (const [date, first, count] of [
    ["2026-03-29","2026-03-28T23:00:00Z",92],
    ["2026-10-25","2026-10-24T22:00:00Z",100]
  ]) {
    const rows = Array.from({length:count+2}, (_, i) => ({time:Date.parse(first) + (i-1)*900000, kwh:1}));
    const prices = schedule([contract(date, 25, date)], a);
    assert.deepEqual(estimate(rows.reverse(), prices), {cost:count * 0.25, covered:count});
  }
});

test("Nach Tarifende und ab unbekanntem Preis endet die Abdeckung auch bei älterem offenen Vertrag", () => {
  const prices = schedule([
    contract("2026-07-01", 24, "2026-07-03"), contract("2026-06-01", 12),
    contract("2026-07-10", 30), contract("2026-08-01", null)
  ], a);
  const rows = [
    row("2026-07-31T22:00:00Z"), row("2026-05-01T22:00:00Z"), row("2026-07-03T22:00:00Z"),
    row("2026-07-03T21:45:00Z"), row("2026-06-30T21:45:00Z"), row("2026-06-30T22:00:00Z"),
    row("2026-07-09T22:00:00Z")
  ];
  assert.deepEqual(estimate(rows, prices), {cost:0.9, covered:4});
});

test("Nullkosten, fehlende Werte und Bruchteile eines Cent bleiben unterscheidbar", () => {
  const reading = row("2026-01-01T00:00:00Z", 0.1);
  const price = rate => schedule([contract("2026-01-01", rate)], a);
  assert.deepEqual(estimate([reading], []), {cost:null, covered:0});
  assert.deepEqual(estimate([reading], price(null)), {cost:null, covered:0});
  assert.deepEqual(estimate([reading], price(0)), {cost:0, covered:1});
  assert.deepEqual(estimate([{...reading,kwh:0}, {...reading,kwh:undefined}], price(3)), {cost:0, covered:1});
  assert.equal(estimate([reading], price(2.5)).cost, 0.0025);
});
