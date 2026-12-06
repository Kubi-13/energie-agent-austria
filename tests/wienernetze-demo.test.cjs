const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Neither network nor file, storage or native APIs are available to these modules.
const env = vm.createContext({AbortController});
for (const name of ["day-analysis", "source-registry", "agent-port", "daily-read", "wienernetze-demo"]) {
  const file = path.join(__dirname, "../dist/modules", name + ".js");
  vm.runInContext(fs.readFileSync(file, "utf8"), env, {filename: file});
}
const connector = env.EnergyWienerNetzeDemo;

for (const runtime of ["windows-demo", "android"]) {
  test(runtime + " reads a Vienna sample day, compares the prior week and supports a separate optional agent", async () => {
    const meter = connector.create({runtime, testKey: "BEISPIEL-ZAEHLER", now: () => Date.parse("2026-12-01T23:15:00Z")});
    const {day, referenceDay} = await meter.readYesterday();
    assert.equal(day.date, "2026-12-01");
    assert.equal(referenceDay.date, "2026-11-24");
    assert.equal(day.demo, true);
    assert.equal(referenceDay.demo, true);
    assert.equal(day.receivedIntervals, 96);
    const local = env.EnergyAgentPort.local(day, {referenceDay});
    assert.ok(Math.abs(local.totalKwh - 7.56) < 1e-8);
    assert.equal(local.comparison.status, "available");
    assert.ok(Math.abs(local.comparison.percentageChange - 25) < 1e-8);
    assert.ok(local.insights.length > 0);
    const extra = connector.createTestAgent({testKey: "BEISPIEL-AGENT"});
    await assert.rejects(extra.analyze(day), /bestätigt/);
    const reply = await extra.analyze(day, {confirmed: true});
    assert.match(reply.insights[0].text, /96 von 96 Viertelstunden und insgesamt 7,56 kWh/);
    await assert.rejects(extra.analyze({...day, demo: false}, {confirmed: true}), /Beispieltag/);
    // Each read returns independent values and never persists a caller's edits.
    day.intervals[0].kwh = 999;
    assert.equal((await meter.readYesterday()).day.intervals[0].kwh, 0.035);
  });
}

test("the example meter and optional agent reject each other's test keys and unknown keys", () => {
  assert.throws(() => connector.create({testKey: "BEISPIEL-AGENT"}), /Zähler-Testschlüssel/);
  assert.throws(() => connector.createTestAgent({testKey: "BEISPIEL-ZAEHLER"}), /Agenten-Testschlüssel/);
  for (const invalid of ["", "unknown", null]) {
    assert.throws(() => connector.create({testKey: invalid}));
    assert.throws(() => connector.createTestAgent({testKey: invalid}));
  }
  const reader = {listDates() {}, getDay() {}, isAuthorized() { return true; }};
  for (const runtime of ["windows-demo", "android"]) {
    assert.throws(() => env.EnergySourceRegistry.create({"wienernetze.experimentalapi": reader}, {runtime}));
    assert.throws(() => env.EnergySourceRegistry.create({"wienernetze.privateportal": reader}, {runtime}));
  }
});

test("a fresh read uses the current Vienna day including both clock changes", async () => {
  let time;
  const meter = connector.create({now: () => time});
  for (const [instant, date, expected] of [
    ["2026-03-29T22:10:00Z", "2026-03-29", 92],
    ["2026-10-25T23:10:00Z", "2026-10-25", 100]
  ]) {
    time = Date.parse(instant);
    const {day, referenceDay} = await meter.readYesterday();
    assert.equal(day.date, date);
    assert.equal(day.receivedIntervals, expected);
    const local = env.EnergyAgentPort.local(day, {referenceDay});
    assert.equal(local.comparison.status, "different-duration");
    assert.equal(local.comparison.percentageChange, null);
  }
});

for (const runtime of ["android", "windows-demo"]) {
  test(runtime + " daily rehearsal requires explicit confirmation, stays in RAM and feeds the local agent", async () => {
    let instant = Date.parse("2026-10-27T09:00:00Z");
    const rehearsal = connector.createDailyRead({runtime, now:() => instant});
    assert.equal(rehearsal.snapshot().status, "stopped");
    assert.equal(rehearsal.history().length, 0);
    await rehearsal.tick({online:true});
    assert.equal(rehearsal.history().length, 0);
    assert.throws(() => rehearsal.start({sourceId:"example", confirmed:false}));
    assert.throws(() => rehearsal.start({sourceId:"wienernetze.experimentalapi", confirmed:true}));
    assert.throws(() => rehearsal.start({sourceId:"example", confirmed:true, meterId:"AT0010001010012345678901234567890"}));
    rehearsal.start({sourceId:"example", confirmed:true});
    await rehearsal.tick({online:false});
    assert.equal(rehearsal.snapshot().status, "offline");
    assert.equal(rehearsal.history().length, 0);
    await rehearsal.tick({online:true});
    const history = rehearsal.history();
    assert.equal(history.length, 7);
    assert.equal(rehearsal.snapshot().count, 7);
    assert.deepEqual(Object.keys(rehearsal.snapshot()).sort(), ["count","dates","nextAttemptAt","status"]);
    assert.equal(history.at(-1).date, "2026-10-26");
    const changedClockDay = history.find(day => day.date === "2026-10-25");
    assert.equal(changedClockDay.expectedIntervals, 100);
    for (const day of history) {
      assert.equal(day.demo, true);
      const summary = env.EnergyAgentPort.local(day);
      assert.equal(summary.complete, true);
      assert.ok(summary.totalKwh > 0);
      assert.ok(summary.insights.length > 0);
    }
    history[0].intervals[0].kwh = 999;
    assert.notEqual(rehearsal.history()[0].intervals[0].kwh, 999);
    // A long pause never expands the RAM history beyond the bounded window.
    instant += 40 * 86400000;
    await rehearsal.tick({online:true});
    assert.equal(rehearsal.history().length, 7);
    assert.equal(rehearsal.snapshot().count, 7);
    assert.equal(new Set(rehearsal.history().map(day => day.date)).size, 7);
    rehearsal.stop();
    assert.equal(rehearsal.snapshot().status, "stopped");
    assert.equal(rehearsal.history().length, 0);
  });
}

test("daily rehearsal rejects the agent's sample key and discards a pending read when stopped", async () => {
  assert.throws(() => connector.createDailyRead({testKey:"BEISPIEL-AGENT"}));
  assert.throws(() => connector.createDailyRead({runtime:"browser"}));
  const rehearsal = connector.createDailyRead({now:() => Date.parse("2026-12-05T12:00:00Z")});
  rehearsal.start({sourceId:"example", confirmed:true});
  const pending = rehearsal.tick({online:true});
  rehearsal.stop();
  await pending;
  assert.equal(rehearsal.snapshot().status, "stopped");
  assert.equal(rehearsal.history().length, 0);
});

test("daily rehearsal configuration rejects getters and unknown fields without evaluating them", () => {
  let getterCalls = 0;
  const options = Object.defineProperty({}, "now", {get() {getterCalls++;return Date.now;}, enumerable:true});
  assert.throws(() => connector.createDailyRead(options));
  assert.equal(getterCalls, 0);
  assert.throws(() => connector.createDailyRead({credentials:"ERFUNDEN-KEIN-SCHLUESSEL"}));
  assert.throws(() => connector.createDailyRead({maxCatchUpDays:8}));
});
