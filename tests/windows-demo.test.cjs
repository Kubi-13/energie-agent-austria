const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const demoDir = path.join(__dirname, "../windows/demo");
const html = fs.readFileSync(path.join(demoDir, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(match => match[1]);

test("the installed sample loads fixed local assets and has no account or personal-data entry points", () => {
  const resources = [...html.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(resources, ["demo.css", "../../dist/modules/day-analysis.js", "../../dist/modules/comfort-analysis.js", "../../dist/modules/source-registry.js", "../../dist/modules/daily-read.js",
    "../../dist/modules/operator-directory.js", "../../dist/modules/meter-catalog.js", "../../dist/modules/net-tariff.js",
    "../../dist/modules/wienernetze-demo.js", "../../dist/modules/agent-port.js", "../../dist/modules/flow-demo.js",
    "../../dist/modules/local-store.js", "../../dist/modules/backup-crypto.js", "../../dist/modules/backup-data.js", "../../dist/modules/backup-port.js", "../../dist/modules/backup-view.js",
    "demo.js", "../../dist/hausgarten.png"]);
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.deepEqual(policy.split(";").map(value => value.trim()).sort(), [
    "default-src 'none'", "script-src file:", "style-src file:", "img-src file:", "connect-src 'none'",
    "base-uri 'none'", "form-action 'none'", "object-src 'none'",
  ].sort());
  assert.doesNotMatch(html, /<(?:a|form|textarea|iframe|object|embed)\b/i);
  const inputs = html.match(/<input\b[^>]*>/gi) || [];
  assert.equal(inputs.length, 1);
  assert.match(inputs[0], /type="range"/);
});

function openExample(now = Date.UTC(2026, 11, 2, 12), prefersReducedMotion = false) {
  function node(tag) {
    return {
      tag, children: [], attributes: {}, handlers: {},
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(type, listener) { this.handlers[type] = listener; },
      focus() { document.activeElement = this; },
      setAttribute(key, value) { this.attributes[key] = value; }
    };
  }
  const ids = new Map([...html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)]
    .map(match => [match[2], Object.assign(node(match[1]), { hidden: /\bhidden\b/.test(match[0]) })]));
  const document = { ...node("document"), getElementById: id => ids.get(id), createElement: node, createElementNS: (_, tag) => node(tag) };
  const timers = new Map();
  let nextTimer = 0;
  const motion = {...node("mediaQuery"), matches: prefersReducedMotion};
  const window = {...node("window"), matchMedia: () => motion, clearInterval: id => timers.delete(id),
    setInterval(callback, ms) { timers.set(++nextTimer, {callback, ms}); return nextTimer; }};
  class TestDate extends Date { static now() { return now; } }
  const context = vm.createContext({document, window, Date: TestDate, TextEncoder, TextDecoder, Uint8Array,
    crypto:require("node:crypto").webcrypto, atob, btoa, AbortController, DOMException,
    fetch(){assert.fail("The standalone demo must not contact services");},
    localStorage:new Proxy({}, {get(){assert.fail("The standalone demo must not read a household store");}}),
    indexedDB:new Proxy({}, {get(){assert.fail("The standalone demo must not read browser databases");}})});
  assert.equal(ids.get("demo-results").hidden, true);
  for (const script of scripts) vm.runInContext(fs.readFileSync(path.join(demoDir, script), "utf8"), context);
  return {ids, context, timers, motion};
}

test("Windows backup is explicitly opened, practice-only and disposed on refresh and pagehide", async () => {
  const {ids,context}=openExample();await new Promise(resolve=>setImmediate(resolve));
  let mounted=0,destroyed=0,port;
  context.EnergyBackupView={mount(_host,options){mounted++;port=options.port;assert.equal(port.mode,"example");return {destroy(){destroyed++;}};}};
  assert.equal(mounted,0);
  ids.get("demo-backup-open").handlers.click();assert.equal(mounted,1);
  const prepared=await port.prepare();assert.equal(prepared.summary.example,true);
  const real=JSON.parse(prepared.text);real.example=false;
  await assert.rejects(port.preview(JSON.stringify(real)),{code:"backup-example-only"});
  const preview=await port.preview(prepared.text);const result=await port.commit(preview.id,{confirmed:true});
  assert.equal(result.example,true);assert.equal(result.remembered,false);assert.equal(result.dayCount,7);
  await ids.get("demo-refresh").handlers.click();assert.equal(destroyed,1);
  await assert.rejects(port.prepare(),{code:"backup-cancelled"});
  ids.get("demo-backup-open").handlers.click();assert.equal(mounted,2);
  context.window.handlers.pagehide();assert.equal(destroyed,2);
  assert.equal(ids.get("demo-backup-host").hidden,true);
});

test("the installed scripts fetch a sample and run the local agent on start and on refresh", async () => {
  const {ids} = openExample();
  const refresh = ids.get("demo-refresh");
  assert.equal(refresh.disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(refresh.disabled, false);
  assert.equal(ids.get("demo-results").hidden, false);
  assert.match(ids.get("demo-status").textContent, /Beispiel geladen/);
  assert.match(ids.get("demo-day").textContent, /1\. Dezember 2026/);
  assert.match(ids.get("demo-data-state").textContent, /Erfundene Werte.*1\. Dezember 2026.*96 von 96.*Keine Live-Messung/);
  const curve = ids.get("demo-chart-data").children.find(child => child.attributes.class === "curve");
  assert.equal(curve.attributes.d.match(/ H/g).length, 96);
  assert.equal(ids.get("demo-scrub").max, 95);
  assert.match(ids.get("demo-selection").textContent, /17:00 · 0,265 kWh/);
  const rows = ids.get("demo-rows").children;
  assert.equal(rows.length, 96);
  assert.equal(rows[0].children[0].textContent, "00:00");
  assert.equal(rows.at(-1).children[0].textContent, "23:45");
  assert.equal(ids.get("demo-amount").textContent, "7,56");
  assert.equal(ids.get("demo-peak").textContent, "1,06");
  assert.equal(ids.get("demo-change").textContent, "+25 %");
  assert.equal(ids.get("demo-reference").textContent, "6,05 kWh");
  assert.equal(ids.get("demo-reference-legend").hidden, false);
  const reference = ids.get("demo-chart-data").children.find(child => child.attributes.class === "reference-curve");
  assert.equal(reference.attributes.d.match(/ H/g).length, 96);
  assert.notEqual(reference.attributes.d, curve.attributes.d);
  assert.equal(ids.get("demo-tips").children.length, 4);
  const firstHint = ids.get("demo-tips").children[0].children[1].textContent;
  assert.match(firstHint, /Der Verbrauch im Beispielhaushalt beträgt 7,56 kWh\./);
  const extra = ids.get("demo-extra");
  assert.equal(extra.disabled, false);
  assert.equal(ids.get("demo-extra-tips").children.length, 0);
  await extra.handlers.click();
  assert.ok(ids.get("demo-extra-tips").children.length > 0);
  assert.match(ids.get("demo-extra-status").textContent, /Simulierte Antwort/);
  assert.equal(ids.get("demo-tips").children.length, 4);
  await refresh.handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
  const refreshed = ids.get("demo-chart-data").children.filter(child => child.attributes.class === "curve");
  assert.equal(refreshed.length, 1);
  assert.equal(refreshed[0].attributes.d.match(/ H/g).length, 96);
  assert.equal(ids.get("demo-rows").children.length, 96);
  assert.equal(ids.get("demo-tips").children.length, 4);
  assert.equal(ids.get("demo-extra-tips").children.length, 0);
});

test("the three statements compare complete weeks consistent with the displayed previous weekday", async () => {
  const {ids} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const statements = ids.get("demo-briefing").children;
  assert.equal(statements.length, 3);
  assert.match(statements[0].children[0].textContent, /01\.12\.2026.*Beispieldaten/);
  assert.match(statements[0].children[1].textContent, /7,56 kWh/);
  assert.equal(statements[1].children[0].textContent, "Zwei ganze Wochen im Vergleich");
  assert.match(statements[1].children[1].textContent, /25\.11\.2026–01\.12\.2026: 52,92 kWh insgesamt/);
  assert.match(statements[1].children[1].textContent, /18\.11\.2026–24\.11\.2026: 53,51 kWh insgesamt/);
  assert.match(statements[1].children[1].textContent, /0,59 kWh weniger.*erfunden/);
  assert.match(statements[2].children[1].textContent, /00:00 bis 05:00 Uhr.*0,7 kWh.*erfundenen Beispiel/);
  assert.equal(ids.get("demo-reference").textContent, "6,05 kWh");
  assert.match(html, /zum Vorwochentag/);
});

test("simple mode keeps the example usable with opt-in chart and secondary functions", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const click = id => ids.get(id).handlers.click();
  click("demo-simple");
  assert.equal(ids.get("demo-main").attributes["data-simple"], "true");
  assert.equal(ids.get("demo-simple").attributes["aria-pressed"], "true");
  assert.equal(ids.get("demo-consumption").hidden, true);
  assert.equal(ids.get("demo-more").hidden, true);
  assert.equal(ids.get("demo-house-stats").hidden, true);
  assert.equal(ids.get("demo-agent").open, false);
  click("demo-chart-toggle");
  assert.equal(ids.get("demo-consumption").hidden, false);
  assert.equal(ids.get("demo-chart-toggle").attributes["aria-expanded"], "true");
  click("demo-more-toggle");
  assert.equal(ids.get("demo-more").hidden, false);
  assert.equal(ids.get("demo-more-toggle").attributes["aria-expanded"], "true");
  click("demo-connect-open");
  click("demo-connect-example");
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(ids.get("demo-main").attributes["data-simple"], "true");
  click("demo-simple");
  assert.equal(ids.get("demo-simple").attributes["aria-pressed"], "false");
  assert.equal(ids.get("demo-chart-toggle").hidden, true);
  assert.equal(ids.get("demo-consumption").hidden, false);
  assert.equal(ids.get("demo-more").hidden, false);
  assert.equal(ids.get("demo-house-stats").hidden, false);
  const again = openExample();
  assert.equal(again.ids.get("demo-main").attributes["data-simple"], "false");
  await new Promise(resolve => setImmediate(resolve));
});

test("the guided night experiment starts deliberately, shares the visible days and can be abandoned", async () => {
  const {ids, context} = openExample();
  let calls = 0;
  const comfort = context.EnergyComfort;
  context.EnergyComfort = {...comfort, experiment(options) {
    calls++;
    assert.equal(options.days.length, 14);
    assert.ok(options.days.every(day => day.demo === true));
    assert.equal(new Set(options.days.map(day => day.date)).size, 14);
    const previous = options.days.find(day => day.date === "2026-11-24");
    const sum = previous.intervals.reduce((total, row) => total + row.kwh, 0);
    assert.ok(Math.abs(sum - 6.048) < 1e-8, "The trial uses the same previous weekday as the chart");
    return comfort.experiment(options);
  }};
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
  const click = id => ids.get(id).handlers.click();
  click("demo-experiment-start");
  assert.equal(calls, 0);
  click("demo-experiment-open");
  assert.equal(ids.get("demo-experiment-plan").hidden, false);
  assert.equal(ids.get("demo-experiment-result").hidden, true);
  assert.equal(context.document.activeElement, ids.get("demo-experiment-plan-title"));
  assert.equal(calls, 0);
  click("demo-experiment-cancel");
  assert.equal(ids.get("demo-experiment-plan").hidden, true);
  assert.equal(calls, 0);
  click("demo-experiment-open");
  click("demo-experiment-start");
  assert.equal(calls, 1);
  assert.equal(ids.get("demo-experiment-result").hidden, false);
  assert.equal(ids.get("demo-experiment-metrics").hidden, false);
  assert.equal(ids.get("demo-experiment-before").textContent, "0,98 kWh je Nacht");
  assert.equal(ids.get("demo-experiment-after").textContent, "0,7 kWh je Nacht");
  assert.match(ids.get("demo-experiment-description").textContent, /erfunden/);
  assert.equal(context.document.activeElement, ids.get("demo-experiment-result-title"));
  click("demo-experiment-start");
  assert.equal(calls, 1);
  click("demo-experiment-back");
  assert.equal(ids.get("demo-experiment-result").hidden, true);
  assert.equal(ids.get("demo-experiment-before").textContent, "");
  click("demo-experiment-start");
  assert.equal(calls, 2);
  await ids.get("demo-refresh").handlers.click();
  assert.equal(ids.get("demo-experiment-result").hidden, true);
  assert.equal(ids.get("demo-experiment-intro").hidden, false);
  assert.equal(ids.get("demo-experiment-before").textContent, "");
  assert.equal(calls, 2);
  click("demo-experiment-open");
  click("demo-experiment-start");
  click("demo-experiment-close");
  assert.equal(context.document.activeElement, ids.get("demo-briefing-title"));
  assert.equal(ids.get("demo-amount").textContent, "7,56");
});

test("missing comfort data and unexpected non-demo trial results keep the original overview safe", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const comfort = context.EnergyComfort;
  context.EnergyComfort = {...comfort, experiment: () => ({status: "available", demo: false, title: "Unexpected", text: "Unexpected", baselineKwh: 1, observationKwh: .5})};
  ids.get("demo-experiment-open").handlers.click();
  ids.get("demo-experiment-start").handlers.click();
  assert.equal(ids.get("demo-experiment-result").hidden, true);
  assert.equal(ids.get("demo-experiment-metrics").hidden, true);
  assert.match(ids.get("demo-experiment-status").textContent, /konnte nicht berechnet werden/);
  context.EnergyComfort = undefined;
  await ids.get("demo-refresh").handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
  assert.match(ids.get("demo-briefing").children[0].children[0].textContent, /nicht verfügbar/);
  assert.equal(ids.get("demo-amount").textContent, "7,56");
  ids.get("demo-experiment-open").handlers.click();
  ids.get("demo-experiment-start").handlers.click();
  assert.equal(ids.get("demo-experiment-result").hidden, true);
  assert.match(ids.get("demo-experiment-status").textContent, /konnte nicht berechnet werden/);
});

test("the connection assistant checks bundled availability, preserves the example and stores no selection", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ids.get("demo-connect").hidden, true);
  const click = id => ids.get(id).handlers.click();
  click("demo-connect-open");
  assert.equal(ids.get("demo-connect").hidden, false);
  assert.equal(ids.get("demo-heading").hidden, true);
  assert.equal(ids.get("demo-results").hidden, true);
  assert.equal(context.document.activeElement, ids.get("demo-connect-title"));
  const region = ids.get("demo-connect-region");
  const operator = ids.get("demo-connect-operator");
  assert.equal(region.children.length, 10);
  assert.equal(operator.value, "unknown");
  region.value = "wien";
  region.handlers.change();
  assert.equal(operator.children[1].value, "wienernetze");
  assert.ok(operator.children.some(choice => choice.value === "netz-noe"));
  operator.value = "wienernetze";
  operator.handlers.change();
  const catalog = context.EnergyMeterCatalog;
  let calls = 0;
  context.EnergyMeterCatalog = {...catalog, checkAvailability(options) {
    calls++;
    assert.deepEqual(JSON.parse(JSON.stringify(options)), {operatorId: "wienernetze", platform: "windows-demo", apiAvailable: false});
    return catalog.checkAvailability(options);
  }};
  assert.equal(calls, 0);
  click("demo-connect-check");
  assert.equal(calls, 1);
  assert.equal(ids.get("demo-connect-selection").hidden, true);
  assert.equal(ids.get("demo-connect-result").hidden, false);
  assert.equal(ids.get("demo-connect-error").hidden, true);
  assert.equal(ids.get("demo-connect-chosen").textContent, "Wiener Netze");
  assert.match(ids.get("demo-connect-checked").textContent, /Keine Prüfung deines Anschlusses/);
  assert.equal(context.document.activeElement, ids.get("demo-connect-result-title"));
  click("demo-connect-back");
  assert.equal(ids.get("demo-connect-selection").hidden, false);
  assert.equal(operator.value, "wienernetze");
  assert.equal(context.document.activeElement, operator);
  click("demo-connect-example");
  assert.equal(ids.get("demo-connect").hidden, true);
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(ids.get("demo-amount").textContent, "7,56");
  assert.equal(ids.get("demo-rows").children.length, 96);
  assert.equal(context.document.activeElement, ids.get("demo-connect-open"));
  const restarted = openExample();
  restarted.ids.get("demo-connect-open").handlers.click();
  assert.equal(restarted.ids.get("demo-connect-operator").value, "unknown");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(restarted.ids.get("demo-results").hidden, true);
  restarted.context.document.handlers.keydown({key: "Escape"});
  assert.equal(restarted.ids.get("demo-results").hidden, false);
});

test("unknown and other operators keep a usable next step without a connection", async () => {
  const {ids} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  ids.get("demo-connect-open").handlers.click();
  ids.get("demo-connect-check").handlers.click();
  assert.equal(ids.get("demo-connect-result").hidden, false);
  assert.equal(ids.get("demo-connect-back").textContent, "Netzbetreiber auswählen");
  ids.get("demo-connect-back").handlers.click();
  ids.get("demo-connect-operator").value = "other";
  ids.get("demo-connect-check").handlers.click();
  assert.equal(ids.get("demo-connect-result").hidden, false);
  assert.equal(ids.get("demo-connect-error").hidden, true);
  ids.get("demo-connect-close").handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
});

test("availability failures and unexpected live capability fail closed without losing the example", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  ids.get("demo-connect-open").handlers.click();
  ids.get("demo-connect-operator").value = "not-a-real-operator";
  ids.get("demo-connect-check").handlers.click();
  assert.equal(ids.get("demo-connect-result").hidden, true);
  assert.equal(ids.get("demo-connect-error").hidden, false);
  assert.match(ids.get("demo-connect-error").textContent, /keine Verbindung hergestellt/);
  const catalog = context.EnergyMeterCatalog;
  context.EnergyMeterCatalog = {...catalog, checkAvailability: () => ({connectionConfirmed: true, canImport: true, nextAction: "api"})};
  ids.get("demo-connect-check").handlers.click();
  assert.equal(ids.get("demo-connect-result").hidden, true);
  assert.equal(ids.get("demo-connect-error").hidden, false);
  ids.get("demo-connect-example").handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(ids.get("demo-amount").textContent, "7,56");
  const fresh = openExample();
  fresh.context.EnergyMeterCatalog = undefined;
  fresh.ids.get("demo-connect-open").handlers.click();
  assert.equal(fresh.ids.get("demo-connect-check").disabled, true);
  assert.equal(fresh.ids.get("demo-connect-error").hidden, false);
  fresh.ids.get("demo-connect-example").handlers.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fresh.ids.get("demo-results").hidden, false);
});

test("an example refresh completing behind the assistant does not reveal the dashboard", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const source = context.EnergyWienerNetzeDemo;
  const sample = await source.create({runtime: "windows-demo"}).readYesterday();
  let resolve;
  context.EnergyWienerNetzeDemo = {...source, create: () => ({readYesterday: () => new Promise(done => { resolve = done; })})};
  const pending = ids.get("demo-refresh").handlers.click();
  ids.get("demo-connect-open").handlers.click();
  resolve(sample);
  await pending;
  assert.equal(ids.get("demo-connect").hidden, false);
  assert.equal(ids.get("demo-results").hidden, true);
  ids.get("demo-connect-example").handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
});

test("refresh discards a pending optional agent response", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  context.EnergyWienerNetzeDemo = {...context.EnergyWienerNetzeDemo,
    createTestAgent: () => ({analyze: () => pending})};
  const extra = ids.get("demo-extra");
  const running = extra.handlers.click();
  assert.equal(extra.disabled, true);
  await ids.get("demo-refresh").handlers.click();
  finish({insights: [{title: "Veraltet", text: "Veraltete Beispielantwort"}]});
  await running;
  assert.equal(ids.get("demo-extra-tips").children.length, 0);
  assert.equal(ids.get("demo-extra-status").textContent, "");
  assert.equal(extra.disabled, false);
});

test("the Windows example renders the short and long Vienna clock-change days", async () => {
  for (const [month, day, count] of [[2, 30, 92], [9, 26, 100]]) {
    const {ids} = openExample(Date.UTC(2026, month, day, 12));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(ids.get("demo-results").hidden, false);
    const rows = ids.get("demo-rows").children;
    assert.equal(rows.length, count);
    const times = rows.map(row => row.children[0].textContent);
    assert.equal(new Set(times).size, count);
    assert.match(times[0], /^00:00/);
    assert.match(times.at(-1), /^23:45/);
    const slider = ids.get("demo-scrub");
    assert.equal(slider.max, count - 1);
    for (let index = 0; index < count; index++) {
      slider.value = index;
      slider.handlers.input();
      assert.ok(slider.attributes["aria-valuetext"].startsWith(times[index] + ", "));
      assert.ok(ids.get("demo-selection").textContent.startsWith(times[index] + " · "));
    }
    assert.equal(ids.get("demo-reference-legend").hidden, true);
    assert.equal(ids.get("demo-change-note").hidden, true);
    assert.equal(ids.get("demo-reference").textContent, "–");
    assert.ok(!ids.get("demo-chart-data").children.some(child => child.attributes.class === "reference-curve"));
    assert.match(ids.get("demo-briefing").children[1].children[1].textContent, /Zeitumstellung/);
    ids.get("demo-experiment-open").handlers.click();
    ids.get("demo-experiment-start").handlers.click();
    assert.equal(ids.get("demo-experiment-result").hidden, false);
    assert.equal(ids.get("demo-experiment-metrics").hidden, true);
    assert.match(ids.get("demo-experiment-description").textContent, /Zeitumstellung/);
  }
});

test("a failed refresh hides the previous report and allows retry", async () => {
  const {ids, context} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const source = context.EnergyWienerNetzeDemo;
  context.EnergyWienerNetzeDemo = {create: () => ({readYesterday: async () => ({day: {demo: false}})})};
  const refresh = ids.get("demo-refresh");
  await refresh.handlers.click();
  assert.equal(ids.get("demo-results").hidden, true);
  assert.equal(ids.get("demo-wall-open").disabled, true);
  assert.match(ids.get("demo-status").textContent, /erneut zu versuchen/);
  assert.equal(refresh.disabled, false);
  context.EnergyWienerNetzeDemo = source;
  await refresh.handlers.click();
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(ids.get("demo-rows").children.length, 96);
});

test("the wall clock, image and flow animations are opt-in and stop in the background", async () => {
  const {ids, context, timers} = openExample();
  await new Promise(resolve => setImmediate(resolve));
  const wall = ids.get("demo-wall");
  assert.equal(wall.hidden, true);
  assert.ok(html.indexOf('src="../../dist/hausgarten.png"') > html.indexOf('<section id="demo-wall"'));
  assert.equal(timers.size, 0);
  const click = id => ids.get(id).handlers.click();
  click("demo-wall-open");
  assert.equal(wall.hidden, false);
  assert.equal(ids.get("demo-results").hidden, true);
  assert.equal(ids.get("demo-wall-time").textContent, "12:00");
  assert.match(ids.get("demo-wall-consumption").textContent, /^820 W$/);
  assert.ok(ids.get("demo-wall-production").textContent.endsWith(" W"));
  const row = ids.get("demo-rows").children.find(item => item.children[0].textContent === "12:00");
  assert.equal(ids.get("demo-wall-history").textContent, row.children[1].textContent + " kWh");
  assert.equal(wall.attributes["data-running"], "true");
  assert.equal(ids.get("demo-wall-pv").attributes["data-active"], "true");
  assert.equal(context.document.activeElement, ids.get("demo-wall-close"));
  const [timer] = timers.values();
  assert.equal(timer.ms, 6000);
  timer.callback();
  assert.equal(ids.get("demo-wall-time").textContent, "12:15");
  context.document.hidden = true;
  context.document.handlers.visibilitychange();
  assert.equal(timers.size, 0);
  assert.equal(wall.attributes["data-running"], "false");
  context.document.hidden = false;
  context.document.handlers.visibilitychange();
  assert.equal(timers.size, 1);
  click("demo-wall-pause");
  assert.equal(timers.size, 0);
  click("demo-wall-next");
  assert.equal(ids.get("demo-wall-time").textContent, "12:30");
  assert.equal(timers.size, 0);
  context.document.handlers.keydown({key: "Escape"});
  assert.equal(wall.hidden, true);
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(context.document.activeElement, ids.get("demo-wall-open"));
  click("demo-wall-open");
  assert.equal(ids.get("demo-wall-time").textContent, "12:00");
  click("demo-wall-next");
  assert.equal(timers.size, 0);
  assert.equal(ids.get("demo-wall-pause").textContent, "Simulation fortsetzen");
  click("demo-wall-pause");
  assert.equal(timers.size, 1);
  context.window.handlers.pagehide();
  assert.equal(timers.size, 0);
});

test("reduced motion starts paused and manual steps include night and DST gaps", async () => {
  for (const month of [2, 9]) {
    const {ids, timers, motion} = openExample(Date.UTC(2026, month, month === 2 ? 30 : 26, 12), true);
    await new Promise(resolve => setImmediate(resolve));
    ids.get("demo-wall-open").handlers.click();
    assert.equal(timers.size, 0);
    assert.equal(ids.get("demo-wall-pause").textContent, "Simulation fortsetzen");
    for (let quarter = 0; quarter < 56; quarter++) ids.get("demo-wall-next").handlers.click();
    assert.equal(ids.get("demo-wall-time").textContent, "02:00");
    assert.equal(ids.get("demo-wall-history").textContent, "–");
    assert.equal(ids.get("demo-wall-production").textContent, "0 W");
    assert.equal(ids.get("demo-wall-pv").attributes["data-active"], "false");
    ids.get("demo-wall-pause").handlers.click();
    assert.equal(timers.size, 1);
    motion.handlers.change();
    assert.equal(timers.size, 0);
    ids.get("demo-wall-close").handlers.click();
    assert.equal(ids.get("demo-wall").hidden, true);
  }
});
