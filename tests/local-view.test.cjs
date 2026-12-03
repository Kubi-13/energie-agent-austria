const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const files = ["day-analysis.js", "agent-port.js", "local-store.js", "source-registry.js", "local-service.js", "operator-directory.js", "meter-catalog.js", "local-view.js"];
const scripts = files.map(file => fs.readFileSync(path.join(__dirname, "../dist/modules", file), "utf8"));
const now = Date.parse("2026-12-02T10:00:00Z");
const settle = async () => {for (let index = 0; index < 15; index++) await Promise.resolve();};

function page({blockedRemove = false, corrupt = false, delayedLoad = null, savedHistory = false, integration = null, platform, originalNavigationSpace = "", missingCatalog = false, apiAvailable = true, catalogOverride = null} = {}) {
  const listeners = new Map(), timers = new Map();
  const windowListeners = new Map(), frames = new Map(), observers = [], scrolls = [];
  const layout = {width: 400, labelWidths: [72, 56, 40, 36], rowHeight: 68, bottom: 0};
  const styleValues = new Map(originalNavigationSpace ? [["--el-navigation-space", {value: originalNavigationSpace, priority: "important"}]] : []);
  const rootStyle = {
    getPropertyValue: name => styleValues.get(name)?.value || "",
    getPropertyPriority: name => styleValues.get(name)?.priority || "",
    setProperty(name, value, priority = "") {styleValues.set(name, {value: String(value), priority});},
    removeProperty(name) {styleValues.delete(name);}
  };
  let time = now, sequence = 0, persisted = corrupt ? "broken-json" : null, writes = 0, removals = 0;
  class Element {
    constructor(tag) {
      this.tag = tag; this.children = []; this.attributes = {}; this.listeners = new Map();
      this.value = ""; this.hidden = false; this.disabled = false; this.text = ""; this.checked = false;
      this.validity = {valid: true};
      const classes = new Set();
      this.classList = {add: name => classes.add(name), toggle(name, force) { const use = force ?? !classes.has(name); use ? classes.add(name) : classes.delete(name); }};
    }
    set textContent(value) {this.text = String(value);this.children = [];}
    get textContent() {return this.text + this.children.map(child => child.textContent).join(" ");}
    append(...children) {for (const child of children) {this.children.push(child);child.parent = this;}}
    replaceChildren(...children) {this.text = "";this.children.forEach(child => {child.parent = null;});this.children = [];this.append(...children);}
    setAttribute(name, value) {this.attributes[name] = String(value);}
    getAttribute(name) {return this.attributes[name] ?? null;}
    removeAttribute(name) {delete this.attributes[name];}
    addEventListener(name, callback) {this.listeners.set(name, [...(this.listeners.get(name) || []), callback]);}
    emit(name) {if (this.disabled) return;for (const callback of this.listeners.get(name) || []) callback({preventDefault() {}});}
    focus() {document.activeElement = this;}
    scrollIntoView(options) {scrolls.push({element: this, options});}
    get parentElement() {return this.parent;}
    get clientWidth() {return this.id === "local-navigation" ? layout.width : 0;}
    getBoundingClientRect() {
      if (this.id === "local-navigation") {
        const rows = 4 / Number(this.attributes["data-columns"] || 4);
        return {width: layout.width, height: rows * layout.rowHeight + (rows - 1) * 4 + 20};
      }
      if (this.className === "el-nav-label") {
        const index = ["overview", "contract", "agent", "data"].indexOf(this.parent.id.replace("local-tab-", ""));
        return {width: layout.labelWidths[index], height: 20};
      }
      return {width: 0, height: 0};
    }
    reportValidity() {return this.validity.valid;}
    remove() {if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);this.parent = null;}
  }
  const container = new Element("main");
  const document = {
    visibilityState: "visible", activeElement: null, documentElement: {style: rootStyle},
    createElement: tag => new Element(tag), createElementNS: (_namespace, tag) => new Element(tag),
    addEventListener(name, callback) {listeners.set(name, [...(listeners.get(name) || []), callback]);},
    removeEventListener(name, callback) {listeners.set(name, (listeners.get(name) || []).filter(item => item !== callback));}
  };
  class Clock extends Date {constructor(...args) {super(...(args.length ? args : [time]));} static now() {return time;}}
  const context = {
    document, Date: Clock, Intl,
    setInterval(callback) {const id = ++sequence;timers.set(id, callback);return id;},
    clearInterval(id) {timers.delete(id);},
    addEventListener(name, callback) {windowListeners.set(name, [...(windowListeners.get(name) || []), callback]);},
    removeEventListener(name, callback) {windowListeners.set(name, (windowListeners.get(name) || []).filter(item => item !== callback));},
    requestAnimationFrame(callback) {const id = ++sequence;frames.set(id, callback);return id;},
    cancelAnimationFrame(id) {frames.delete(id);},
    ResizeObserver: class {
      constructor(callback) {this.callback = callback;this.targets = new Set();observers.push(this);}
      observe(target) {this.targets.add(target);}
      disconnect() {this.targets.clear();}
    },
    getComputedStyle(element) {return element.id === "local-navigation" ? {paddingLeft: "8px", paddingRight: "8px", columnGap: "4px", bottom: layout.bottom + "px"} : {paddingLeft: "3px", paddingRight: "3px", borderLeftWidth: "0px", borderRightWidth: "0px"};},
    fetch() {assert.fail("The local home must never request provider data");},
    localStorage: new Proxy({}, {get() {assert.fail("The view must use the injected service, not browser storage");}})
  };
  vm.createContext(context);
  for (const [index, script] of scripts.entries()) {
    if (!missingCatalog || files[index] !== "meter-catalog.js") vm.runInContext(script, context);
  }
  if (catalogOverride) {
    context.guideCatalogFixture = catalogOverride;
    vm.runInContext("globalThis.EnergyMeterCatalog = guideCatalogFixture;", context);
  }
  if (savedHistory) {
    const day = context.EnergyDayAnalysis.example(now);
    delete day.demo;
    persisted = JSON.stringify({...context.EnergyLocalStore.blank(), meterId: "AT" + "0".repeat(31), entries: [{sourceId: "wienernetze.experimentalapi", receivedAt: now, day}]});
  }
  const adapter = {
    read: () => persisted,
    write(text) {writes++;persisted = text;},
    remove() {removals++;if (blockedRemove) throw Error("Sensitive storage path");persisted = null;}
  };
  const store = context.EnergyLocalStore.create({adapter, clock: () => time});
  const registry = context.EnergySourceRegistry.create();
  const actualService = context.EnergyLocalService.create({store, registry, clock: () => time});
  let syncCalls = 0;
  const connection = integration ? {status: "connected", canReadMeasurements: true, lastSyncAt: null, nextSyncAt: null, sessionExpiresAt: now + 30 * 86400000, meterId: "AT" + "0".repeat(31), ...integration.connection} : null;
  let service = actualService;
  if (integration) {
    const augment = snapshot => ({...snapshot, connection: {...connection}});
    service = Object.fromEntries(Object.entries(actualService).map(([name, method]) => [name, (...args) => augment(method(...args))]));
    service.sync = async () => {
      syncCalls++;
      if (integration.onSync) await integration.onSync({connection, service: actualService, store, time});
      else {connection.lastSyncAt = time;connection.nextSyncAt = time + 3600000;}
      return augment(actualService.snapshot());
    };
    service.clear = async () => {
      if (integration.onClear) await integration.onClear({connection, service: actualService, store});
      const next = actualService.clear();
      Object.assign(connection, {status: "not-connected", canReadMeasurements: false, lastSyncAt: null, nextSyncAt: null, sessionExpiresAt: null, meterId: null});
      return augment(next);
    };
  }
  let exportCalls = 0;
  const exportData = service.exportData;
  service = {...service, exportData() {exportCalls++;return exportData();}};
  if (delayedLoad) service = {...service, load: () => delayedLoad};
  let apiCalls = 0;
  const view = context.EnergyLocalView.mount(container, {service, onApi: apiAvailable ? () => {apiCalls++;} : undefined, platform});
  const elements = () => {const result = [];const walk = element => {result.push(element);element.children.forEach(walk);};walk(container);return result;};
  return {
    view, service, store, context, container, document, connection,
    id: id => elements().find(element => element.id === id),
    allText: () => container.textContent,
    persisted: () => persisted, writes: () => writes, removals: () => removals,
    tick() {[...timers.values()].forEach(callback => callback());},
    advance(milliseconds) {time += milliseconds;},
    timers: () => timers.size,
    syncCalls: () => syncCalls,
    apiCalls: () => apiCalls,
    exportCalls: () => exportCalls,
    visibilityListeners: () => (listeners.get("visibilitychange") || []).length,
    scrolls: () => scrolls,
    navigationSpace: () => rootStyle.getPropertyValue("--el-navigation-space"),
    navigationPriority: () => rootStyle.getPropertyPriority("--el-navigation-space"),
    resizeNavigation(next) {Object.assign(layout, next);observers.filter(observer => observer.targets.size).forEach(observer => observer.callback());},
    flushFrames() {const pending = [...frames.values()];frames.clear();pending.forEach(callback => callback());},
    pendingFrames: () => frames.size,
    observedTargets: () => observers.reduce((total, observer) => total + observer.targets.size, 0),
    resizeListeners: () => (windowListeners.get("resize") || []).length
  };
}

test("explicit navigation starts at the heading while repainting preserves position and drafts", async () => {
  const p = page();
  await settle();
  assert.equal(p.scrolls().length, 0);
  p.id("local-tab-contract").emit("click");
  assert.equal(p.document.activeElement, p.id("local-page-title"));
  assert.equal(p.id("local-page-title").textContent, "Vertrag");
  assert.equal(p.scrolls().at(-1).element, p.id("local-page-title"));
  assert.equal(p.scrolls().at(-1).options.block, "start");
  assert.equal(p.scrolls().at(-1).options.behavior, "instant");
  p.id("local-contract-supplier").value = "Noch nicht übernommen";
  p.id("local-contract-supplier").emit("input");
  p.id("local-tab-agent").emit("click");
  const before = p.scrolls().length;
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  p.tick();
  await settle();
  assert.equal(p.scrolls().length, before);
  p.id("local-tab-contract").emit("click");
  assert.equal(p.id("local-contract-supplier").value, "Noch nicht übernommen");
  p.id("local-tab-overview").emit("click");
  p.id("local-example").emit("click");
  await settle();
  p.id("local-show-agent").emit("click");
  assert.equal(p.document.activeElement, p.id("local-page-title"));
  assert.equal(p.id("local-page-title").textContent, "Agent");
  assert.equal(p.scrolls().at(-1).element, p.id("local-page-title"));
  p.view.destroy();
});

test("empty overview puts its next actions before decoration and keeps the report first", async () => {
  const p = page();
  await settle();
  const children = p.id("local-panel-overview").children;
  assert.equal(children[1], p.id("local-welcome"));
  assert.equal(children[2], p.id("local-empty"));
  assert.equal(children[0].hidden, true);
  p.id("local-example").emit("click");
  await settle();
  assert.equal(children[0].hidden, false);
  assert.equal(p.id("local-empty").hidden, true);
  p.view.destroy();
});

test("navigation reserves its measured height, adapts to labels, and releases observers", async () => {
  const p = page({originalNavigationSpace: "72px"});
  await settle();
  assert.equal(p.id("local-navigation").getAttribute("data-columns"), "4");
  assert.equal(p.navigationSpace(), "104px");
  assert.equal(p.observedTargets(), 5);
  p.resizeNavigation({labelWidths: [140, 120, 100, 80], rowHeight: 100});
  assert.equal(p.pendingFrames(), 1);
  p.flushFrames();
  assert.equal(p.id("local-navigation").getAttribute("data-columns"), "2");
  assert.equal(p.navigationSpace(), "240px");
  p.resizeNavigation({width: 240});
  p.flushFrames();
  assert.equal(p.id("local-navigation").getAttribute("data-columns"), "1");
  assert.equal(p.navigationSpace(), "448px");
  p.resizeNavigation({width: 800, bottom: 16});
  p.flushFrames();
  assert.equal(p.id("local-navigation").getAttribute("data-columns"), "4");
  assert.equal(p.navigationSpace(), "152px");
  p.resizeNavigation({width: 400});
  p.view.destroy();
  assert.equal(p.pendingFrames(), 0);
  assert.equal(p.observedTargets(), 0);
  assert.equal(p.resizeListeners(), 0);
  assert.equal(p.navigationSpace(), "72px");
  assert.equal(p.navigationPriority(), "important");
});

test("disposing an older view preserves the navigation reservation of another mounted view", async () => {
  const p = page({originalNavigationSpace: "72px"});
  await settle();
  const secondContainer = p.document.createElement("main");
  const secondView = p.context.EnergyLocalView.mount(secondContainer, {service: p.service});
  await settle();
  p.view.destroy();
  assert.equal(p.navigationSpace(), "104px");
  assert.equal(p.observedTargets(), 5);
  secondView.destroy();
  assert.equal(p.navigationSpace(), "72px");
  assert.equal(p.observedTargets(), 0);
});

test("contract feedback is visible beside the submit button without duplicate live announcements or scrolling", async () => {
  const p = page();
  await settle();
  p.id("local-tab-contract").emit("click");
  p.id("local-contract-supplier").value = "Testfirma";
  p.id("local-contract-supplier").emit("input");
  const before = p.scrolls().length;
  p.id("local-contract-form").emit("submit");
  await settle();
  const feedback = p.id("local-contract-status");
  assert.match(feedback.textContent, /Vertragsdaten wurden.*übernommen/);
  assert.equal(feedback.parent, p.id("local-contract-form"));
  assert.equal(feedback.getAttribute("aria-live"), null);
  assert.equal(feedback.getAttribute("role"), null);
  assert.equal(p.id("local-status").getAttribute("role"), "status");
  assert.equal(p.scrolls().length, before);
  p.id("local-contract-supplier").emit("input");
  assert.equal(feedback.textContent, "");
  p.service.saveContract = () => {throw Object.assign(new Error("PRIVATE STORAGE ERROR"), {code: "storage-unavailable"});};
  p.id("local-contract-form").emit("submit");
  await settle();
  assert.match(feedback.textContent, /Speichern oder Löschen im Browser/);
  assert.doesNotMatch(feedback.textContent, /PRIVATE/);
  assert.equal(p.scrolls().length, before);
  p.view.destroy();
});

test("the local home needs no account and opening the portal never connects it", async () => {
  const p = page();
  await settle();
  const portal = p.id("local-portal");
  assert.equal(portal.hidden, true);
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  assert.equal(portal.hidden, false);
  assert.equal(portal.href, "https://smartmeter-web.wienernetze.at/");
  assert.equal(portal.target, "_blank");
  assert.equal(portal.rel, "noopener noreferrer");
  const before = p.id("local-source").textContent;
  portal.emit("click");
  await settle();
  assert.equal(p.id("local-source").textContent, before);
  assert.equal(p.service.snapshot().connection.canReadMeasurements, false);
  assert.equal(p.id("local-total").textContent, "");
  assert.equal(p.id("local-remember").checked, false);
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("example data stays separate and is never remembered as personal history", async () => {
  const p = page();
  await settle();
  p.id("local-example").emit("click");
  await settle();
  assert.match(p.id("local-source").textContent, /Beispiel/);
  assert.match(p.id("local-total").textContent, /kWh/);
  assert.match(p.id("local-coverage").textContent, /96 von 96/);
  assert.match(p.id("local-insights").textContent, /Vergleich zur Vorwoche/);
  assert.match(p.id("local-insights").textContent, /24\. November 2026/);
  assert.match(p.id("local-insights").textContent, /1,51 kWh \(25 %\) mehr/);
  assert.equal(p.service.snapshot().demo, true);
  assert.equal(p.writes(), 0);
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.service.snapshot().demo, false);
  assert.equal(p.service.snapshot().days.length, 0);
  assert.equal(p.id("local-total").textContent, "");
  assert.equal(p.id("local-insights").textContent, "");
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("remembering needs explicit choice and opting out removes only the saved copy", async () => {
  const p = page();
  await settle();
  assert.equal(p.persisted(), null);
  p.id("local-tab-data").emit("click");
  p.id("local-remember").checked = true;
  p.id("local-remember").emit("change");
  await settle();
  assert.equal(p.service.snapshot().remembered, true);
  assert.ok(p.persisted());
  assert.match(p.id("local-storage-status").textContent, /keine zusätzliche Verschlüsselung/);
  p.id("local-remember").checked = false;
  p.id("local-remember").emit("change");
  await settle();
  assert.equal(p.service.snapshot().remembered, false);
  assert.equal(p.persisted(), null);
  assert.match(p.id("local-storage-status").textContent, /Nur für diese Sitzung/);
  p.view.destroy();
});

test("cancelled deletion does not change storage and failed deletion never claims success", async () => {
  const p = page({blockedRemove: true});
  await settle();
  p.id("local-tab-data").emit("click");
  p.id("local-remember").checked = true;
  p.id("local-remember").emit("change");
  await settle();
  const retained = p.persisted();
  p.id("local-erase").emit("click");
  p.id("local-cancel-erase").emit("click");
  assert.equal(p.removals(), 0);
  assert.equal(p.persisted(), retained);
  p.id("local-erase").emit("click");
  p.id("local-confirm-erase").emit("click");
  await settle();
  assert.equal(p.persisted(), retained);
  assert.match(p.id("local-status").textContent, /Löschen im Browser ist gerade nicht möglich/);
  assert.doesNotMatch(p.id("local-status").textContent, /wurden entfernt/);
  assert.doesNotMatch(p.allText(), /Sensitive storage path/);
  p.view.destroy();
});

test("unreadable saved data is reported without replacing it", async () => {
  const p = page({corrupt: true});
  await settle();
  assert.equal(p.persisted(), "broken-json");
  assert.equal(p.writes(), 0);
  assert.match(p.id("local-storage-status").textContent, /Vorhandene Daten wurden nicht überschrieben/);
  assert.equal(p.id("local-total").textContent, "");
  p.view.destroy();
});

test("maintenance removes expired personal history even while an example is open", async () => {
  const p = page({savedHistory: true});
  await settle();
  assert.match(p.id("local-total").textContent, /kWh/);
  p.id("local-example").emit("click");
  await settle();
  p.advance(31 * 86400000);
  p.tick();
  await settle();
  assert.match(p.id("local-source").textContent, /Beispiel/);
  assert.equal(JSON.parse(p.persisted()).entries.length, 0);
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.id("local-total").textContent, "");
  assert.equal(p.id("local-insights").textContent, "");
  assert.equal(p.service.snapshot().meterId, "AT" + "0".repeat(31), "The confirmed meter binding outlives measurement retention");
  p.view.destroy();
});

test("destroy prevents a late load from repainting and removes maintenance listeners", async () => {
  let release;
  const waiting = new Promise(resolve => {release = resolve;});
  const p = page({delayedLoad: waiting});
  assert.equal(p.timers(), 1);
  p.view.destroy();
  release(p.service.snapshot());
  await settle();
  assert.equal(p.container.children.length, 0);
  assert.equal(p.timers(), 0);
  assert.equal(p.visibilityListeners(), 0);
});

test("turning the local agent off removes hints and turning it on restores them", async () => {
  const p = page({savedHistory: true});
  await settle();
  p.id("local-tab-agent").emit("click");
  assert.equal(p.id("local-panel-agent").hidden, false);
  assert.equal(p.id("local-panel-overview").hidden, true);
  assert.ok(p.id("local-insights").textContent.length > 0);
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.equal(p.service.snapshot().settings.agentEnabled, false);
  assert.equal(p.id("local-insights").textContent, "");
  assert.match(p.id("local-agent-status").textContent, /ausgeschaltet/);
  assert.equal(p.id("local-external-agent").disabled, true);
  p.id("local-agent-enabled").checked = true;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.equal(p.service.snapshot().settings.agentEnabled, true);
  assert.ok(p.id("local-insights").textContent.length > 0);
  p.view.destroy();
});

test("the example agent switch does not change the real agent preference", async () => {
  const p = page();
  await settle();
  p.id("local-example").emit("click");
  await settle();
  p.id("local-tab-agent").emit("click");
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.equal(p.service.snapshot().settings.agentEnabled, false);
  assert.equal(p.id("local-insights").textContent, "");
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.service.snapshot().settings.agentEnabled, true);
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("contract details can be remembered locally and never appear in the example", async () => {
  const p = page();
  await settle();
  p.id("local-tab-data").emit("click");
  p.id("local-remember").checked = true;
  p.id("local-remember").emit("change");
  await settle();
  p.id("local-tab-contract").emit("click");
  assert.equal(p.id("local-contract-networkOperator").value, "");
  p.id("local-contract-supplier").value = "Private Testfirma";
  p.id("local-contract-supplier").emit("input");
  p.id("local-contract-tariff").value = "Testtarif";
  p.id("local-contract-form").emit("submit");
  await settle();
  assert.equal(p.service.snapshot().contract.supplier, "Private Testfirma");
  assert.equal(JSON.parse(p.persisted()).contract.supplier, "Private Testfirma");
  const saved = p.persisted();
  p.id("local-tab-overview").emit("click");
  p.id("local-example").emit("click");
  await settle();
  p.id("local-tab-contract").emit("click");
  assert.equal(p.id("local-contract-form").hidden, true);
  assert.equal(p.id("local-contract-supplier").value, "");
  assert.equal(p.id("local-contract-demo").hidden, false);
  p.id("local-contract-supplier").value = "Must not be saved";
  p.id("local-contract-form").emit("submit");
  await settle();
  assert.equal(p.persisted(), saved);
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.id("local-contract-supplier").value, "Private Testfirma");
  p.view.destroy();
});

test("an approved connection enables manual sync but load, portal and maintenance never fetch", async () => {
  const p = page({savedHistory: true, integration: {}});
  await settle();
  assert.match(p.id("local-source").textContent, /Lesezugang verbunden/);
  assert.equal(p.id("local-sync").hidden, false);
  assert.equal(p.id("local-sync").disabled, false);
  assert.match(p.id("local-last-retrieval").textContent, /kein bestätigter Zeitpunkt verfügbar/);
  assert.match(p.id("local-latest-measurement").textContent, /1\. Dezember 2026/);
  p.id("local-portal").emit("click");
  p.tick();
  await settle();
  assert.equal(p.syncCalls(), 0);
  p.id("local-sync").emit("click");
  await settle();
  assert.equal(p.syncCalls(), 1);
  assert.match(p.id("local-last-retrieval").textContent, /11:00/);
  assert.match(p.id("local-next-retrieval").textContent, /12:00/);
  assert.match(p.id("local-measurement-date").textContent, /1\. Dezember 2026/);
  assert.equal(p.id("local-sync").disabled, true);
  p.id("local-sync").emit("click");
  assert.equal(p.syncCalls(), 1);
  p.view.destroy();
});

test("cooldown is released by local maintenance without another API request", async () => {
  const p = page({integration: {connection: {nextSyncAt: now + 3600000}}});
  await settle();
  assert.equal(p.id("local-sync").disabled, true);
  assert.match(p.id("local-next-retrieval").textContent, /Nächster Abruf frühestens/);
  p.advance(3600001);
  p.tick();
  await settle();
  assert.equal(p.id("local-sync").disabled, false);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("the example hides a real connection and cannot trigger sync", async () => {
  const p = page({savedHistory: true, integration: {connection: {lastSyncAt: now}}});
  await settle();
  p.id("local-example").emit("click");
  await settle();
  assert.match(p.id("local-source").textContent, /Beispiel/);
  assert.doesNotMatch(p.id("local-source").textContent, /verbunden/);
  assert.equal(p.id("local-last-retrieval").textContent, "");
  assert.equal(p.id("local-latest-measurement").textContent, "");
  assert.equal(p.id("local-sync").hidden, true);
  assert.equal(p.id("local-sync").disabled, true);
  p.id("local-sync").emit("click");
  p.tick();
  await settle();
  assert.equal(p.syncCalls(), 0);
  p.id("local-leave-example").emit("click");
  await settle();
  assert.match(p.id("local-source").textContent, /Lesezugang verbunden/);
  assert.equal(p.id("local-sync").hidden, false);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("session expiry and provider failure preserve history and never expose raw errors", async () => {
  for (const code of ["session-required", "provider-unavailable"]) {
    const p = page({savedHistory: true, integration: {onSync({connection}) {
      if (code === "session-required") {connection.status = "session-expired";connection.canReadMeasurements = false;}
      connection.nextSyncAt = now + 3600000;
      throw Object.assign(new Error("PRIVATE TOKEN IN RAW ERROR"), {code});
    }}});
    await settle();
    const before = p.id("local-total").textContent;
    p.id("local-sync").emit("click");
    await settle();
    assert.equal(p.id("local-total").textContent, before);
    assert.match(p.id("local-status").textContent, /gespeicherte[n]? Werte bleiben verfügbar/);
    assert.doesNotMatch(p.allText(), /PRIVATE TOKEN/);
    if (code === "session-required") {
      assert.match(p.id("local-source").textContent, /abgelaufen/);
      assert.equal(p.id("local-sync").hidden, true);
    } else assert.equal(p.id("local-sync").disabled, true);
    p.view.destroy();
  }
});

test("unselected, mismatched and locally expired connections do not offer reading", async () => {
  for (const [connection, text] of [
    [{status: "select-meter", canReadMeasurements: false}, /Zählpunkt noch auswählen/],
    [{status: "household-mismatch", canReadMeasurements: false}, /Anderer Zählpunkt/],
    [{sessionExpiresAt: now - 1}, /abgelaufen/]
  ]) {
    const p = page({savedHistory: true, integration: {connection}});
    await settle();
    assert.match(p.id("local-source").textContent, text);
    assert.equal(p.id("local-sync").hidden, true);
    assert.equal(p.id("local-sync").disabled, true);
    assert.match(p.id("local-total").textContent, /kWh/);
    assert.equal(p.syncCalls(), 0);
    p.view.destroy();
  }
});

test("an incomplete combined deletion is never reported as complete", async () => {
  const p = page({savedHistory: true, integration: {onClear() {throw Object.assign(new Error("PRIVATE DELETE DETAIL"), {code: "deletion-incomplete"});}}});
  await settle();
  p.id("local-tab-data").emit("click");
  p.id("local-erase").emit("click");
  assert.match(p.allText(), /Eine in dieser Sitzung verbundene API-Verbindung wird ebenfalls beendet/);
  p.id("local-confirm-erase").emit("click");
  await settle();
  assert.match(p.id("local-status").textContent, /vollständige Löschung wurde nicht bestätigt/);
  assert.doesNotMatch(p.allText(), /PRIVATE DELETE DETAIL/);
  assert.match(p.id("local-total").textContent, /kWh/);
  p.view.destroy();
});

test("Android platform metadata uses native storage wording with the same explicit consent", async () => {
  const p = page({platform: {kind: "android", exportAvailable: false}});
  await settle();
  assert.equal(p.id("local-remember").checked, false);
  assert.equal(p.writes(), 0);
  assert.match(p.id("local-storage-status").textContent, /Nur für diese Sitzung/);
  assert.equal(p.id("local-portal").hidden, true);
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  assert.match(p.allText(), /Automatischer Wiener-Netze-Abruf ist in dieser Android-Testversion noch nicht verbunden/);
  assert.doesNotMatch(p.allText(), /Browserprofil/);
  assert.equal(p.id("local-api"), undefined);
  assert.equal(p.id("local-portal").target, "_self");
  assert.equal(p.id("local-portal").href, "https://smartmeter-web.wienernetze.at/");
  assert.equal(p.id("local-total").textContent, "");
  p.id("local-tab-data").emit("click");
  p.id("local-remember").checked = true;
  p.id("local-remember").emit("change");
  await settle();
  assert.equal(p.service.snapshot().remembered, true);
  assert.match(p.id("local-storage-status").textContent, /verschlüsselt gespeichert/);
  assert.match(p.id("local-storage-status").textContent, /Android Keystore/);
  p.id("local-remember").checked = false;
  p.id("local-remember").emit("change");
  await settle();
  assert.equal(p.persisted(), null);
  p.view.destroy();
});

test("Android defaults to no file export or API action even when a service exposes those methods", async () => {
  for (const platform of [{kind: "android"}, {kind: "android", exportAvailable: false}]) {
    const p = page({platform, integration: {}});
    await settle();
    assert.equal(p.id("local-export").hidden, true);
    assert.equal(p.id("local-export").disabled, true);
    assert.equal(p.id("local-api"), undefined);
    assert.equal(p.id("local-sync").hidden, true);
    p.id("local-export").disabled = false;
    p.id("local-export").emit("click");
    p.id("local-sync").disabled = false;
    p.id("local-sync").emit("click");
    p.id("local-portal").emit("click");
    p.tick();
    await settle();
    assert.equal(p.exportCalls(), 0);
    assert.equal(p.syncCalls(), 0);
    assert.equal(p.id("local-total").textContent, "");
    p.view.destroy();
  }
});

test("Android storage failure does not claim successful persistence or deletion", async () => {
  const p = page({platform: {kind: "android", exportAvailable: false}, blockedRemove: true});
  await settle();
  p.id("local-tab-data").emit("click");
  p.id("local-remember").checked = true;
  p.id("local-remember").emit("change");
  await settle();
  const retained = p.persisted();
  p.id("local-erase").emit("click");
  p.id("local-confirm-erase").emit("click");
  await settle();
  assert.equal(p.persisted(), retained);
  assert.match(p.id("local-status").textContent, /Löschen im App-Speicher ist gerade nicht möglich/);
  assert.doesNotMatch(p.id("local-status").textContent, /wurden entfernt|Browser/);
  p.view.destroy();
});

test("connection guidance starts unknown and its overview action focuses the first data card", async () => {
  const p = page();
  await settle();
  const before = JSON.stringify(p.service.snapshot());
  assert.equal(p.id("local-meter-operator").value, "unknown");
  assert.equal(p.id("local-meter-model").value, "unknown");
  assert.equal(p.id("local-meter-routes").children.length, 0);
  assert.equal(p.id("local-meter-api"), undefined);
  assert.equal(p.id("local-meter-portal"), undefined);
  p.id("local-check-connection").emit("click");
  assert.equal(p.id("local-panel-data").hidden, false);
  assert.equal(p.id("local-panel-data").children[0], p.id("local-meter-guide"));
  assert.equal(p.document.activeElement, p.id("local-meter-guide-title"));
  assert.equal(p.scrolls().at(-1).element, p.id("local-meter-guide-title"));
  assert.match(p.id("local-meter-guide-note").textContent, /verbindet noch keinen Zähler und ändert deine Vertragsdaten nicht/);
  assert.equal(JSON.stringify(p.service.snapshot()), before);
  assert.equal(p.writes(), 0);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("operator changes reset and filter the model without changing contracts or stored data", async () => {
  const p = page();
  await settle();
  const before = JSON.stringify(p.service.snapshot());
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  assert.ok(p.id("local-meter-model").children.some(option => option.value === "iskraemeco-am550"));
  p.id("local-meter-model").value = "iskraemeco-am550";
  p.id("local-meter-model").emit("change");
  p.id("local-meter-operator").value = "netz-noe";
  p.id("local-meter-operator").emit("change");
  assert.equal(p.id("local-meter-model").value, "unknown");
  assert.ok(p.id("local-meter-model").children.some(option => option.value === "sagemcom-s210"));
  assert.ok(!p.id("local-meter-model").children.some(option => option.value === "iskraemeco-am550"));
  assert.equal(p.id("local-meter-api"), undefined);
  assert.equal(p.id("local-meter-portal"), undefined);
  assert.match(p.id("local-meter-routes").textContent, /Anbindung noch offen/);
  p.id("local-meter-operator").value = "unknown";
  p.id("local-meter-operator").emit("change");
  assert.equal(p.id("local-meter-model").children.length, 1);
  assert.equal(p.id("local-meter-routes").children.length, 0);
  assert.equal(JSON.stringify(p.service.snapshot()), before);
  assert.equal(p.writes(), 0);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("Wiener guidance needs no known model and only exposes platform-supported explicit actions", async () => {
  for (const [platform, apiAvailable, expectedApi] of [[undefined, true, true], [{kind: "android"}, true, false], [undefined, false, false]]) {
    const p = page({platform, apiAvailable});
    await settle();
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    assert.equal(p.id("local-meter-model").value, "unknown");
    assert.match(p.id("local-meter-summary").textContent, /genaue Zählermodell brauchst du dafür nicht/);
    const portal = p.id("local-meter-portal");
    assert.equal(portal.href, "https://smartmeter-web.wienernetze.at/");
    assert.equal(portal.target, platform ? "_self" : "_blank");
    assert.equal(portal.rel, "noopener noreferrer");
    assert.equal(Boolean(p.id("local-meter-api")), expectedApi);
    assert.match(p.id("local-meter-routes").textContent, /passendes Lesegerät/);
    assert.match(p.id("local-meter-routes").textContent, /keine neuen Werte/);
    if (platform) assert.match(p.id("local-meter-routes").textContent, /Android-Testversion hat noch keinen direkten Messwertabruf/);
    else assert.match(p.id("local-meter-routes").textContent, /genehmigter API-Zugang/);
    assert.equal(p.apiCalls(), 0);
    if (expectedApi) {p.id("local-meter-api").parent.open = true;p.id("local-meter-api").emit("click");assert.equal(p.apiCalls(), 1);}
    assert.equal(p.syncCalls(), 0);
    assert.equal(p.writes(), 0);
    p.view.destroy();
  }
});

test("maintenance preserves guide choices and pending work disables dynamically created actions", async () => {
  let release;
  const pending = new Promise(resolve => {release = resolve;});
  const p = page({integration: {onSync: () => pending}});
  await settle();
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-model").value = "iskraemeco-am550";
  p.id("local-meter-model").emit("change");
  const api = p.id("local-meter-api"), portal = p.id("local-meter-portal");
  api.parent.open = true;
  p.tick();
  await settle();
  assert.equal(p.id("local-meter-model").value, "iskraemeco-am550");
  assert.equal(p.id("local-meter-operator").value, "wienernetze");
  assert.equal(p.id("local-meter-api"), api, "Repainting does not append another set of controls");
  assert.equal(api.parent.open, true, "Repainting preserves an explicitly opened explanation");
  p.id("local-sync").emit("click");
  await settle();
  assert.equal(api.disabled, true);
  assert.equal(p.id("local-meter-operator").disabled, true);
  assert.equal(p.id("local-meter-model").disabled, true);
  assert.equal(p.id("local-meter-search").disabled, true);
  assert.equal(p.id("local-meter-region").disabled, true);
  assert.equal(portal.getAttribute("aria-disabled"), "true");
  assert.equal(portal.tabIndex, -1);
  let prevented = false;
  portal.listeners.get("click")[0]({preventDefault() {prevented = true;}});
  assert.equal(prevented, true);
  api.emit("click");
  assert.equal(p.apiCalls(), 0);
  release();
  await settle();
  assert.equal(api.disabled, false);
  assert.equal(portal.getAttribute("aria-disabled"), "false");
  assert.equal(p.id("local-meter-model").value, "iskraemeco-am550");
  assert.equal(p.id("local-meter-operator").disabled, false);
  assert.equal(p.id("local-meter-search").disabled, false);
  assert.equal(p.id("local-meter-region").disabled, false);
  assert.equal(p.apiCalls(), 0);
  p.view.destroy();
});

test("a missing catalog fails closed without disabling the existing local overview", async () => {
  const p = page({missingCatalog: true});
  await settle();
  assert.match(p.id("local-meter-summary").textContent, /Verbindungshilfe konnte nicht geladen werden/);
  assert.equal(p.id("local-meter-operator").disabled, true);
  assert.equal(p.id("local-meter-model").disabled, true);
  assert.equal(p.id("local-meter-routes").children.length, 0);
  assert.equal(p.id("local-meter-api"), undefined);
  assert.equal(p.id("local-meter-portal"), undefined);
  p.id("local-example").emit("click");
  await settle();
  assert.match(p.id("local-total").textContent, /kWh/);
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("the portal stays directly visible while technical routes start collapsed with visible availability", async () => {
  for (const platform of [undefined, {kind: "android"}]) {
    const p = page({platform});
    await settle();
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    const routes = p.id("local-meter-routes").children;
    assert.equal(routes.length, 4);
    assert.equal(p.id("local-meter-portal").parent, routes[0]);
    assert.equal(routes[0].children[0].tag, "h3");
    for (const item of routes.slice(1)) {
      assert.equal(item.children.length, 1);
      const details = item.children[0];
      assert.equal(details.tag, "details");
      assert.equal(Boolean(details.open), false);
      assert.equal(details.children[0].tag, "summary");
      assert.equal(details.children[0].children.length, 2, "Title and availability are visible before expanding");
      assert.ok(details.children[0].children.every(part => part.textContent.length > 0));
      assert.equal(details.children[1].tag, "p", "The longer explanation is inside the disclosure");
    }
    assert.match(routes[1].children[0].children[0].textContent, platform ? /nicht verbunden/ : /gesonderte Freigabe nötig/);
    assert.match(routes[3].children[0].children[0].textContent, /noch nicht verbunden/);
    if (!platform) assert.equal(p.id("local-meter-api").parent, routes[1].children[0]);
    else assert.equal(p.id("local-meter-api"), undefined);
    assert.equal(p.writes(), 0);
    assert.equal(p.syncCalls(), 0);
    assert.equal(p.apiCalls(), 0);
    p.view.destroy();
  }
});

test("offline name search leaves unknown and other choices and never chooses the first match", async () => {
  const p = page();
  await settle();
  const before = JSON.stringify(p.service.snapshot());
  const search = p.id("local-meter-search");
  assert.equal(search.maxLength, 80);
  assert.equal(search.autocomplete, "off");
  assert.equal(Boolean(p.id("local-meter-search-help").open), false);
  p.id("local-meter-search-help").open = true;
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-model").value = "iskraemeco-am550";
  p.id("local-meter-model").emit("change");
  search.value = "KeinPassenderNetzbetreiberXYZ";
  search.emit("input");
  assert.equal(p.id("local-meter-operator").value, "unknown");
  assert.equal(p.id("local-meter-model").value, "unknown");
  assert.deepEqual(p.id("local-meter-operator").children.map(option => option.value).sort(), ["other", "unknown"]);
  assert.match(p.id("local-meter-search-status").textContent, /Kein passender Eintrag/);
  assert.match(p.id("local-meter-search-status").textContent, /noch nicht vollständig/);
  assert.equal(p.id("local-portal").hidden, true);
  search.value = "Wiener Netze";
  search.emit("input");
  assert.ok(p.id("local-meter-operator").children.some(option => option.value === "wienernetze"));
  assert.equal(p.id("local-meter-operator").value, "unknown", "Matching a provider is not selecting or connecting it");
  assert.equal(p.id("local-meter-portal"), undefined);
  p.tick();
  await settle();
  assert.equal(search.value, "Wiener Netze");
  assert.equal(p.id("local-meter-search-help").open, true);
  assert.equal(JSON.stringify(p.service.snapshot()), before);
  assert.equal(p.writes(), 0);
  assert.equal(p.syncCalls(), 0);
  assert.equal(p.apiCalls(), 0);
  p.view.destroy();
});

test("choosing a region keeps every unfiltered operator available and resets the informative choice", async () => {
  const p = page();
  await settle();
  const before = JSON.stringify(p.service.snapshot());
  const original = p.id("local-meter-operator").children.map(option => option.value).sort();
  assert.equal(p.id("local-meter-region").value, "all");
  assert.equal(p.id("local-meter-region").children.length, 10);
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-model").value = "iskraemeco-am550";
  p.id("local-meter-model").emit("change");
  p.id("local-meter-region").value = "kaernten";
  p.id("local-meter-region").emit("change");
  assert.equal(p.id("local-meter-operator").value, "unknown");
  assert.equal(p.id("local-meter-model").value, "unknown");
  assert.deepEqual(p.id("local-meter-operator").children.map(option => option.value).sort(), original);
  assert.match(p.id("local-meter-search-status").textContent, /Kärnten/);
  assert.match(p.id("local-meter-search-status").textContent, /noch keinen regionalen Hinweis/);
  assert.match(p.id("local-meter-search-note").textContent, /Grenzgebieten/);
  p.tick();
  await settle();
  assert.equal(p.id("local-meter-region").value, "kaernten");
  assert.equal(JSON.stringify(p.service.snapshot()), before);
  assert.equal(p.writes(), 0);
  assert.equal(p.apiCalls(), 0);
  p.view.destroy();
});

test("the neutral Austrian start does not present Wiener links for another provider", async () => {
  for (const platform of [undefined, {kind: "android"}]) {
    const p = page({platform});
    await settle();
    assert.match(p.allText(), /Österreich · Lokal/);
    assert.doesNotMatch(p.allText(), /Wien · Lokal/);
    assert.match(p.id("local-welcome-text").textContent, /Verbindungsmöglichkeiten für deinen Netzbetreiber/);
    assert.doesNotMatch(p.id("local-welcome-text").textContent, /Wiener/);
    assert.equal(p.id("local-portal").hidden, true);
    if (!platform) assert.equal(p.id("local-api").parent.hidden, true);
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    assert.equal(p.id("local-portal").hidden, false);
    p.id("local-meter-operator").value = "netz-noe";
    p.id("local-meter-operator").emit("change");
    assert.equal(p.id("local-portal").hidden, true);
    assert.equal(p.id("local-meter-portal"), undefined);
    assert.doesNotMatch(p.id("local-welcome-text").textContent, /Wiener/);
    if (!platform) {
      assert.equal(p.id("local-api").parent.hidden, true);
      p.id("local-api").emit("click");
      assert.equal(p.apiCalls(), 0);
    }
    assert.equal(p.writes(), 0);
    p.view.destroy();
  }
  const connected = page({integration: {}});
  await settle();
  connected.id("local-meter-operator").value = "netz-noe";
  connected.id("local-meter-operator").emit("change");
  assert.equal(connected.id("local-portal").hidden, false, "An actual Wiener session remains explicitly accessible");
  assert.match(connected.id("local-source").textContent, /Wiener-Netze-Lesezugang verbunden/);
  assert.equal(connected.service.snapshot().connection.status, "connected");
  assert.equal(connected.syncCalls(), 0);
  connected.advance(31 * 86400000);
  connected.tick();
  await settle();
  assert.equal(connected.id("local-portal").hidden, true, "An expired session is not an active Wiener connection");
  assert.equal(connected.id("local-api").parent.hidden, false, "The existing access can still be renewed");
  assert.match(connected.id("local-api").parent.children[0].textContent, /Bestehenden Wiener-Netze-Zugang erneuern/);
  connected.view.destroy();
});

test("the operator selector accepts 250 bounded entries without pretending complete coverage", async () => {
  const choices = [{id: "unknown", label: "Netzbetreiber weiß ich noch nicht"}, ...Array.from({length: 248}, (_, index) => ({id: "fixture-" + index, label: "Testnetz " + index})), {id: "other", label: "Ein anderer Netzbetreiber"}];
  const p = page({catalogOverride: {
    regions: () => [{id: "all", label: "Alle Bundesländer"}],
    searchOperators: () => ({choices, matchedCount: 248, prioritizedCount: 0, regionLabel: "Alle Bundesländer", complete: false}),
    models: () => [{id: "unknown", label: "Modell weiß ich nicht"}],
    assess: () => ({summary: "Nur eine Testliste.", modelNote: "", routes: [], verifiedAt: "2026-12-03"})
  }});
  await settle();
  assert.equal(p.id("local-meter-operator").children.length, 250);
  assert.equal(p.id("local-meter-operator").disabled, false);
  assert.equal(p.id("local-meter-operator").value, "unknown");
  assert.match(p.id("local-meter-search-status").textContent, /248 Betreiber/);
  assert.match(p.id("local-meter-search-status").textContent, /noch nicht vollständig/);
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("existing Wiener access stays recoverable for selection, expiry and mismatch despite a different guide choice", async () => {
  for (const [status, label] of [["select-meter", /fortsetzen/], ["session-expired", /erneuern/], ["household-mismatch", /prüfen/]]) {
    for (const operator of ["unknown", "netz-noe"]) {
      const p = page({integration: {connection: {status, canReadMeasurements: false}}});
      await settle();
      const before = JSON.stringify(p.service.snapshot());
      p.id("local-meter-operator").value = operator;
      p.id("local-meter-operator").emit("change");
      const api = p.id("local-api"), help = api.parent;
      assert.equal(help.hidden, false);
      assert.equal(help.open, true);
      assert.match(help.children[0].textContent, /Bestehenden Wiener-Netze-Zugang/);
      assert.match(help.children[0].textContent, label);
      assert.match(help.textContent, /Auswahl in der Verbindungshilfe ändert diesen Zugang nicht/);
      assert.match(p.id("local-source").textContent, /Wiener/);
      assert.equal(p.id("local-portal").hidden, true);
      assert.equal(p.id("local-meter-api"), undefined, "Another provider does not inherit the Wiener route");
      assert.equal(p.id("local-sync").hidden, true);
      assert.equal(p.apiCalls(), 0);
      assert.equal(p.syncCalls(), 0);
      assert.equal(p.writes(), 0);
      assert.equal(JSON.stringify(p.service.snapshot()), before);
      api.emit("click");
      assert.equal(p.apiCalls(), 1, "The explicitly requested recovery action is reachable");
      help.open = false;
      p.tick();
      await settle();
      assert.equal(help.open, false, "Routine updates do not reopen an explanation the user closed");
      p.view.destroy();
    }
  }
});
