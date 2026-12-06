const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const viewSource = fs.readFileSync(path.join(__dirname, "../dist/modules/day-view.js"), "utf8");
const analysisSource = fs.readFileSync(path.join(__dirname, "../dist/modules/day-analysis.js"), "utf8");
const initialTime = Date.parse("2026-12-02T10:00:00Z");
const hour = 3600000;
const error = code => Object.assign(new Error("Private provider details must not appear"), {code});
const settle = async () => { for (let index = 0; index < 12; index++) await Promise.resolve(); };

// Only DOM primitives are faked; the real view, analysis, timers and async states run.
function page(overrides = {}) {
  let now = initialTime;
  const listeners = new Map(), timers = new Map();
  let timerId = 0;
  class Element {
    constructor(tag) {
      this.tag = tag; this.children = []; this.attributes = {}; this.listeners = new Map();
      this.value = ""; this.hidden = false; this.disabled = false; this.text = "";
      this.validity = {valid: true};
      const classes = new Set();
      this.classList = {add: name => classes.add(name), toggle(name, force) { const use = force ?? !classes.has(name); use ? classes.add(name) : classes.delete(name); }};
    }
    set textContent(value) { this.text = String(value); this.children = []; }
    get textContent() { return this.text + this.children.map(child => child.textContent).join(" "); }
    append(...children) { for (const child of children) { this.children.push(child); child.parent = this; } }
    replaceChildren(...children) { this.text = ""; this.children.forEach(child => {child.parent = null;}); this.children = []; this.append(...children); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    removeAttribute(name) { delete this.attributes[name]; }
    addEventListener(name, callback) { this.listeners.set(name, [...(this.listeners.get(name) || []), callback]); }
    emit(name) { if (this.disabled) return; for (const callback of this.listeners.get(name) || []) callback({preventDefault() {}}); }
    focus() { document.activeElement = this; }
    reportValidity() { return this.validity.valid; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; }
  }
  const container = new Element("main");
  const document = {
    visibilityState: "visible", activeElement: null,
    createElement: tag => new Element(tag), createElementNS: (_namespace, tag) => new Element(tag),
    addEventListener(name, callback) { listeners.set(name, [...(listeners.get(name) || []), callback]); },
    removeEventListener(name, callback) { listeners.set(name, (listeners.get(name) || []).filter(item => item !== callback)); }
  };
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const context = {document, Date: Clock, Intl,
    setInterval(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearInterval(id) { timers.delete(id); }};
  vm.createContext(context);
  vm.runInContext(analysisSource, context);
  vm.runInContext(viewSource, context);
  let snapshot = {
    connected: true, meters: [{id: "PRIVATE-METER-AT001", label: "Privater Haushalt"}], selectedMeterId: "PRIVATE-METER-AT001",
    day: context.EnergyDayAnalysis.example(), lastSyncAt: now, nextSyncAt: now + hour,
    sessionExpiresAt: now + 30 * 24 * hour, retentionDays: 30, storage: "memory"
  };
  const calls = {session: 0, sync: 0, disconnect: 0};
  const client = {
    async session() { calls.session++; return overrides.session ? overrides.session(snapshot) : snapshot; },
    async sync() { calls.sync++; return overrides.sync ? overrides.sync(snapshot) : snapshot; },
    async disconnect() { calls.disconnect++; return {connected: false, meters: [], selectedMeterId: null, day: null, lastSyncAt: null, nextSyncAt: null, sessionExpiresAt: null}; },
    async connect() { return snapshot; }, async select() { return snapshot; }
  };
  const view = context.EnergyDayView.mount(container, {client, analysis: context.EnergyDayAnalysis, getSettings: overrides.getSettings});
  const elements = () => { const result = []; const walk = element => {result.push(element); element.children.forEach(walk);}; walk(container); return result; };
  return {
    view, container, calls, document,
    get snapshot() { return snapshot; }, set snapshot(value) { snapshot = value; },
    id: id => elements().find(element => element.id === id),
    allText: () => container.textContent,
    advance(milliseconds) { now += milliseconds; },
    tick() { [...timers.values()].forEach(callback => callback()); },
    visibility(value) { document.visibilityState = value; for (const callback of listeners.get("visibilitychange") || []) callback(); },
    timers: () => timers.size,
    visibilityListeners: () => (listeners.get("visibilitychange") || []).length
  };
}

test("integrated setup respects the shared agent switch and contract price", async () => {
  const p = page({getSettings: () => ({agentEnabled: false, priceCt: 25})});
  await settle();
  assert.equal(p.id("day-insights").textContent, "");
  assert.equal(p.id("day-insights").parent.hidden, true);
  assert.match(p.id("day-cost").textContent, /1,89/);
  assert.match(p.id("day-total").textContent, /7,56/);
  p.view.destroy();
});

test("quality is shown independently from complete intervals and uncertain patterns are not claimed",async()=>{
  for(const [quality,label] of [["substitute","Ersatzwerte"],["provisional","Vorläufig"],["unknown","Unbestätigt"]]){
    const p=page({getSettings:()=>({priceCt:25}),session:snapshot=>({...snapshot,day:{...snapshot.day,intervals:snapshot.day.intervals.map(value=>({...value,quality}))}})});
    await settle();assert.match(p.id("day-quality").textContent,new RegExp(label));
    assert.match(p.id("day-agent-quality").textContent,/keine sicheren/);
    assert.match(p.id("day-quality-note").textContent,/Ersatzwerte/);
    assert.doesNotMatch(p.id("day-insights").textContent,/Deine höchste|größte Verbrauchsspitze/);
    if(quality!=="substitute")assert.match(p.id("day-cost").textContent,/Messwertqualität/);
    p.view.destroy();
  }
});

test("session expiry removes personal DOM and price while offline", async () => {
  const p = page({sync: () => {throw error("network");}});
  await settle();
  assert.match(p.allText(), /PRIVATE-METER-AT001/);
  p.id("day-price").value = "20";
  p.id("day-price").emit("input");
  assert.match(p.id("day-cost").textContent, /Geschätzter Energieanteil/);
  p.snapshot.sessionExpiresAt = initialTime + hour;
  p.advance(hour + 1);
  p.visibility("visible");
  await settle();
  assert.doesNotMatch(p.allText(), /PRIVATE-METER-AT001/);
  assert.equal(p.id("day-total").textContent, "");
  assert.equal(p.id("day-price").value, "");
  assert.equal(p.calls.sync, 0);
  assert.match(p.id("day-status").textContent, /Aufbewahrungsfrist/);
  p.view.destroy();
});

test("hidden personal state also expires while the example is open", async () => {
  let release;
  let initial = true;
  const pending = new Promise(resolve => { release = resolve; });
  const p = page({session: snapshot => {if (initial) {initial = false; return pending;} return snapshot;}, sync: () => {throw error("network");}});
  p.id("day-example").emit("click");
  release(p.snapshot);
  await settle();
  assert.match(p.id("day-source").textContent, /Beispiel/);
  p.snapshot.sessionExpiresAt = initialTime + hour;
  p.advance(hour + 1);
  p.tick();
  await settle();
  assert.match(p.id("day-source").textContent, /Beispiel/);
  assert.doesNotMatch(p.allText(), /PRIVATE-METER-AT001/);
  p.id("day-leave-example").emit("click");
  await settle();
  assert.doesNotMatch(p.allText(), /PRIVATE-METER-AT001/);
  assert.equal(p.id("day-total").textContent, "");
  assert.equal(p.calls.sync, 0);
  p.view.destroy();
});

test("session-required clears personal results; provider errors retain last values with safe text", async () => {
  const expired = page({sync: () => {throw error("session-required");}});
  await settle();
  expired.advance(hour + 1);
  expired.id("day-refresh").emit("click");
  await settle();
  assert.doesNotMatch(expired.allText(), /PRIVATE-METER-AT001/);
  assert.equal(expired.id("day-total").textContent, "");
  assert.doesNotMatch(expired.allText(), /Private provider details/);
  expired.view.destroy();
  const retained = page({sync: () => {throw error("provider-unavailable");}});
  await settle();
  retained.advance(hour + 1);
  retained.id("day-refresh").emit("click");
  await settle();
  assert.match(retained.allText(), /PRIVATE-METER-AT001/);
  assert.match(retained.id("day-total").textContent, /kWh/);
  assert.doesNotMatch(retained.allText(), /Private provider details/);
  assert.equal(retained.calls.session, 2);
  retained.view.destroy();
});

test("network failure applies an hourly backoff and midnight relabels during cooldown", async () => {
  const p = page({sync: () => {throw error("network");}});
  await settle();
  p.advance(hour + 1);
  p.id("day-refresh").emit("click");
  await settle();
  assert.equal(p.calls.sync, 1);
  p.id("day-refresh").emit("click");
  await settle();
  assert.equal(p.calls.sync, 1);
  p.advance(12 * hour);
  p.snapshot.nextSyncAt = Date.parse("2026-12-03T02:00:00Z");
  p.tick();
  await settle();
  assert.match(p.id("day-source").textContent, /Ältere Werte/);
  p.view.destroy();
});

test("destroy removes timers/listeners and a late session cannot repaint", async () => {
  let resolve;
  const pending = new Promise(done => {resolve = done;});
  const p = page({session: () => pending});
  assert.equal(p.timers(), 1);
  p.view.destroy();
  assert.equal(p.timers(), 0);
  assert.equal(p.visibilityListeners(), 0);
  resolve(p.snapshot);
  await settle();
  assert.equal(p.container.children.length, 0);
  assert.doesNotMatch(p.allText(), /PRIVATE-METER-AT001/);
});

test("cancelling removal never calls disconnect", async () => {
  const p = page();
  await settle();
  p.id("day-erase").emit("click");
  p.id("day-cancel-erase").emit("click");
  assert.equal(p.calls.disconnect, 0);
  assert.match(p.allText(), /PRIVATE-METER-AT001/);
  p.view.destroy();
});
