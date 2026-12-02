const test = require("node:test");
const assert = require("node:assert/strict");
const { possibleTimes, readingFor } = require("../dist/modules/entry.js");

test("manual input maps Vienna summer and winter readings to absolute instants", () => {
  assert.deepEqual(readingFor("2026-07-14", "00:00", "", " 0,125 "), {
    time: Date.parse("2026-07-13T22:00Z"), kwh: 0.125
  });
  assert.deepEqual(readingFor("2026-12-01", "18:45", "", "0"), {
    time: Date.parse("2026-12-01T17:45Z"), kwh: 0
  });
});

test("both readings of Vienna's repeated 02:15 require an explicit choice", () => {
  const values = ["first", "second"].map(choice => readingFor("2026-10-25", "02:15", choice, "1").time);
  assert.deepEqual(values, [Date.parse("2026-10-25T00:15Z"), Date.parse("2026-10-25T01:15Z")]);
  assert.throws(() => readingFor("2026-10-25", "02:15", "", "1"), /zweimal/);
});

test("the spring gap, impossible dates, off-grid times and malformed energy are refused", () => {
  assert.throws(() => possibleTimes("2026-03-29", "02:30"), /entfällt/);
  assert.throws(() => possibleTimes("2026-02-31", "06:00"), /Datum/);
  assert.throws(() => possibleTimes("2026-02-01", "11:01"), /Minute/);
  for (const value of ["", "-1", "Infinity", "=3", "0,25\n2026-01-01T00:00Z;1"]) {
    assert.throws(() => readingFor("2026-01-01", "00:15", "", value));
  }
});
