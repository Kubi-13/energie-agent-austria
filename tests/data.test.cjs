const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCSV, analyze, exampleData } = require("../dist/modules/data.js");

test("the repeated hour on the Vienna autumn transition stays two different instants", () => {
  const rows = parseCSV([
    "\uFEFFzeitpunkt;kwh",
    "2026-10-25T02:00:00+01:00;0,50",
    "2026-10-25T02:45:00+02:00;0,25",
    "2026-10-25T01:00:00Z;0.50",
  ].join("\r\n"));
  assert.deepEqual(analyze(rows, { priceCt: 20, limitKw: 1 }), {
    count: 2, totalKwh: 0.75, peakKw: 2, peakTime: Date.parse("2026-10-25T01:00Z"),
    cost: 0.15, above: 1, missing: 0,
  });
});

test("missing periods do not add phantom energy, and no price stays unknown", () => {
  const rows = parseCSV('zeitpunkt,kwh\n2026-03-29T01:45:00+01:00,"0,25"\n2026-03-29T03:30:00+02:00,0.5');
  const result = analyze(rows);
  assert.equal(result.missing, 2);
  assert.equal(result.cost, null);
  assert.equal(result.totalKwh, 0.75);
  assert.equal(analyze(rows, { priceCt: 0 }).cost, 0);
});

test("a conflicting duplicate, an ambiguous time or invalid input cannot be silently imported", () => {
  const time = "2026-11-23T00:00:00+01:00";
  assert.throws(() => parseCSV("zeitpunkt;kwh\n" + time + ";0,4\n" + time + ";0,5"), /Zeile 3.*widersprüchlich/);
  for (const invalid of ["2026-11-23T00:00", "2026-02-31T12:00Z", "2026-11-23T00:05Z", "2026-11-23T00:00:15Z"]) {
    assert.throws(() => parseCSV("zeitpunkt;kwh\n" + invalid + ";0,20"), /Zeile 2/);
  }
  for (const invalid of ["-1", "", "Infinity", "0,12kWh"]) {
    assert.throws(() => parseCSV("zeitpunkt;kwh\n" + time + ";" + invalid), /Zeile 2/);
  }
  assert.throws(() => parseCSV("zeitpunkt;kwh"), /keine Viertelstundenwerte/);
});

test("the demo has seven complete days and a reproducible visible evening peak", () => {
  const result = analyze(exampleData(), { priceCt: 24, limitKw: 4 });
  assert.equal(result.count, 672);
  assert.equal(result.missing, 0);
  assert.ok(result.above > 0 && result.above < result.count);
  assert.ok(result.peakKw > 4);
});
