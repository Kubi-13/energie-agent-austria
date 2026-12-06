const test = require("node:test");
const assert = require("node:assert/strict");
require("../dist/modules/day-analysis.js");
require("../dist/modules/flow-demo.js");
const {sample, historyByTime, flow} = globalThis.EnergieFlowDemo;

test("the storage model balances all quarter-hours and keeps charge within its capacity", () => {
  for (const useBattery of [false, true]) {
    let prior;
    for (let i = 0; i < 96; i++) {
      const state = flow(i, useBattery);
      assert.equal(state.productionW + state.gridImportW + state.dischargeW,
        state.consumptionW + state.gridExportW + state.chargeW);
      assert.ok(state.batteryEndWh >= state.capacityWh / 10 && state.batteryEndWh <= state.capacityWh);
      assert.ok(!state.chargeW || !state.dischargeW);
      assert.ok(!state.gridExportW || !state.gridImportW);
      if (prior) assert.equal(state.batteryWh, prior.batteryEndWh);
      if (!useBattery) assert.equal(state.capacityWh + state.chargeW + state.dischargeW, 0);
      prior = state;
    }
  }
  assert.ok(flow(48).chargeW > 0);
  assert.ok(flow(48, false).gridExportW > flow(48).gridExportW);
  assert.ok(flow(74).dischargeW > 0);
  assert.ok(flow(74, false).gridImportW > flow(74).gridImportW);
  assert.ok(flow(0).gridImportW > 0);
});

test("the shifted load has the same energy and less simulated grid import", () => {
  const normal = EnergieFlowDemo.simulateShift(false);
  const shifted = EnergieFlowDemo.simulateShift(true);
  const sum = run => run.slots.reduce((total, point) => total + point.consumptionW, 0);
  assert.equal(sum(normal), sum(shifted));
  assert.equal(normal.slots[72].consumptionW - shifted.slots[72].consumptionW, 650);
  assert.equal(shifted.slots[52].consumptionW - normal.slots[52].consumptionW, 650);
  assert.ok(shifted.gridKwh < normal.gridKwh);
});

test("the simulation covers every quarter, including simultaneous consumption and PV and a quiet night", () => {
  const slots = Array.from({length: 96}, (_, index) => sample(index));
  assert.equal(new Set(slots.map(row => row.time)).size, 96);
  assert.deepEqual(slots[48], sample());
  assert.equal(sample().time, "12:00");
  assert.equal(slots[95].time, "23:45");
  assert.equal(slots[0].productionW, 0);
  assert.ok(slots[0].consumptionW > 0);
  assert.ok(slots[48].productionW > slots[48].consumptionW);
  for (const index of [-1, 96, 1.5, "12"]) assert.throws(() => sample(index), RangeError);
});

test("the historical energy uses the loaded Vienna quarters and marks clock changes and gaps", () => {
  function mapFor(date) {
    const {day} = EnergyDayAnalysis.examplePair(Date.parse(date + "T12:00:00Z"));
    return historyByTime(EnergyDayAnalysis.summarize(day).slots);
  }
  assert.equal(mapFor("2026-03-30").has("02:15"), false);
  assert.equal(mapFor("2026-10-26").get("02:15"), null);
  assert.equal(mapFor("2026-12-04").get("12:00"), 0.175);
  const start = Date.parse("2026-12-03T11:00:00Z");
  assert.equal(historyByTime([{start, kwh: 0, quality: "measured"}]).get("12:00"), 0);
  assert.equal(historyByTime([{start, kwh: 0.2, quality: "unknown"}]).get("12:00"), null);
  assert.equal(historyByTime([{start, kwh: null, quality: null}]).get("12:00"), null);
});
