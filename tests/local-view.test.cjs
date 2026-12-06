const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const files = ["day-analysis.js", "comfort-analysis.js", "agent-port.js", "local-store.js", "source-registry.js", "wienernetze-demo.js", "local-service.js", "operator-directory.js", "meter-catalog.js", "connection-readiness.js", "invoice-parser.js", "invoice-view.js", "flow-demo.js", "consent-flow.js", "local-view.js"];
const scripts = files.map(file => fs.readFileSync(path.join(__dirname, "../dist/modules", file), "utf8"));
const now = Date.parse("2026-12-02T10:00:00Z");
const settle = async () => {for (let index = 0; index < 15; index++) await Promise.resolve();};

function page({blockedRemove = false, blockedWrite = false, commitThenThrow = false, corrupt = false, delayedLoad = null, savedHistory = false, completeBaseline = false, integration = null, platform, installedAndroid = false, guidedAndroid = false, originalNavigationSpace = "", missingCatalog = false, missingReadiness = false, readinessOverride = null, apiAvailable = true, catalogOverride = null, availabilityOverride = null, invoiceOcr = null, invoiceBridge = null, meterDocumentsMount = null} = {}) {
  const listeners = new Map(), timers = new Map();
  const timeouts = new Map();
  const windowListeners = new Map(), frames = new Map(), observers = [], scrolls = [];
  const layout = {width: 400, labelWidths: [72, 56, 40, 36], rowHeight: 68, bottom: 0};
  const styleValues = new Map(originalNavigationSpace ? [["--el-navigation-space", {value: originalNavigationSpace, priority: "important"}]] : []);
  const rootStyle = {
    getPropertyValue: name => styleValues.get(name)?.value || "",
    getPropertyPriority: name => styleValues.get(name)?.priority || "",
    setProperty(name, value, priority = "") {styleValues.set(name, {value: String(value), priority});},
    removeProperty(name) {styleValues.delete(name);}
  };
  let time = now, sequence = 0, persisted = corrupt ? "broken-json" : null, reads = 0, writes = 0, removals = 0;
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
  const motionListeners = new Set();
  const motion = {
    matches: false,
    addEventListener(_type, callback) {motionListeners.add(callback);},
    removeEventListener(_type, callback) {motionListeners.delete(callback);},
    set(value) {this.matches = value; for (const callback of motionListeners) callback(this);}
  };
  const historyStack = [null];
  const history = {
    get state() {return historyStack.at(-1);},
    pushState(state) {historyStack.push(state);},
    back() {if (historyStack.length > 1) historyStack.pop(); for (const callback of windowListeners.get("popstate") || []) callback();}
  };
  const context = {
    document, Date: Clock, Intl, history, AbortController, matchMedia: () => motion,
    setInterval(callback) {const id = ++sequence;timers.set(id, callback);return id;},
    clearInterval(id) {timers.delete(id);},
    setTimeout(callback, delay) {const id = ++sequence;timeouts.set(id, {callback, at:time + delay});return id;},
    clearTimeout(id) {timeouts.delete(id);},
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
    if ((!missingCatalog || files[index] !== "meter-catalog.js") && (!missingReadiness || files[index] !== "connection-readiness.js")) vm.runInContext(script, context);
  }
  if (catalogOverride) {
    context.guideCatalogFixture = catalogOverride;
    vm.runInContext("globalThis.EnergyMeterCatalog = guideCatalogFixture;", context);
  }
  if (availabilityOverride) {
    context.availabilityFixture = availabilityOverride;
    vm.runInContext("globalThis.EnergyMeterCatalog = {...EnergyMeterCatalog, checkAvailability: availabilityFixture};", context);
  }
  if (readinessOverride) {
    const original = context.EnergyConnectionReadiness;
    context.EnergyConnectionReadiness = {assess: value => readinessOverride(original, value)};
  }
  if (invoiceOcr) context.EnergyInvoiceOcr = {recognize:invoiceOcr};
  if (meterDocumentsMount) context.EnergyMeterDocumentsView = {mount:meterDocumentsMount};
  if (savedHistory) {
    const day = context.EnergyDayAnalysis.example(now);
    delete day.demo;
    persisted = JSON.stringify({...context.EnergyLocalStore.blank(), meterId: "AT" + "0".repeat(31), entries: [{sourceId: "wienernetze.experimentalapi", receivedAt: now, day}]});
    if (completeBaseline) {
      const profile = JSON.parse(persisted);
      profile.entries = context.EnergyComfort.exampleHistory(now).days.slice(-7).map(day => {
        const measuredDay = JSON.parse(JSON.stringify(day));
        delete measuredDay.demo;
        return {sourceId: "wienernetze.experimentalapi", receivedAt: now, day: measuredDay};
      });
      persisted = JSON.stringify(profile);
    }
    if (installedAndroid) {
      const profile = JSON.parse(persisted);
      profile.contract.supplier = "Altprofil-Testanbieter";
      profile.contract.contractNumber = "ALT-4711";
      profile.settings.priceCt = 43.21;
      persisted = JSON.stringify(profile);
    }
  }
  const adapter = {
    read: () => {reads++;return persisted;},
    write(text) {writes++;if (blockedWrite) throw Error("Synthetic write unavailable");persisted = text;if (commitThenThrow) throw Error("Synthetic acknowledgement unavailable");},
    remove() {removals++;if (blockedRemove) throw Error("Sensitive storage path");persisted = null;}
  };
  const runtime = platform?.kind === "android" ? "android" : "browser";
  if (runtime === "android" && savedHistory && platform?.nativeHousehold !== true) {
    const analysis = context.EnergyDayAnalysis;
    context.EnergyDayAnalysis = {...analysis, summarize(day, ...args) {
      assert.equal(day.demo, true, "The Android demo must never calculate a stored household's usage");
      return analysis.summarize(day, ...args);
    }};
  }
  const store = context.EnergyLocalStore.create({adapter, clock: () => time});
  const registry = context.EnergySourceRegistry.create({}, {runtime});
  const exampleSource = runtime === "android" ? context.EnergyWienerNetzeDemo.create({runtime, now: () => time}) : undefined;
  const actualService = context.EnergyLocalService.create({store, registry, clock: () => time, exampleSource});
  if (exampleSource) platform = {createTestAgent: context.EnergyWienerNetzeDemo.createTestAgent, ...platform};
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
  let view;
  let startAndroidExample;
  if (installedAndroid) {
    // Execute the installed HTML entry point with a real, populated synthetic profile behind a spy bridge.
    const shell = Object.fromEntries(["android-welcome","android-welcome-title","android-welcome-setup","android-welcome-example"].map(id => [id, new Element("div")]));
    document.getElementById = id => id === "android-workspace" ? container : shell[id] || null;
    startAndroidExample = () => {
      shell["android-welcome-example"].emit("click");
      if (!guidedAndroid) {const find = element => element.id === "local-demo-skip" ? element : element.children.map(find).find(Boolean);find(container)?.emit("click");}
    };
    context.EnergyAndroidHost = {read() {return JSON.stringify({ok:true,value:adapter.read()});},
      write(text) {adapter.write(text);return '{"ok":true}';}, remove() {adapter.remove();return '{"ok":true}';}};
    const localView = context.EnergyLocalView;
    context.EnergyLocalView = {mount(node, options) {
      service = options.service;
      options = {...options,platform:{...options.platform,guidedDemo:guidedAndroid}};
      if (invoiceBridge) options = {...options, platform:{...options.platform,invoices:invoiceBridge}};
      view = localView.mount(node, options);
      return view;
    }};
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../android/web/android-boot.js"), "utf8"), context);
    startAndroidExample();
  } else {
    view = context.EnergyLocalView.mount(container, {service, onApi: apiAvailable ? () => {apiCalls++;} : undefined, platform});
  }
  const elements = () => {const result = [];const walk = element => {result.push(element);element.children.forEach(walk);};walk(container);return result;};
  return {
    get view() { return view; }, get service() { return service; }, store, context, container, document, connection,
    id: id => elements().find(element => element.id === id || element.getAttribute("id") === id),
    allText: () => container.textContent,
    persisted: () => persisted, reads: () => reads, writes: () => writes, removals: () => removals,
    startAndroidExample,
    emitWindow(name) {for (const handler of windowListeners.get(name) || []) handler();},
    tick() {[...timers.values()].forEach(callback => callback());},
    advance(milliseconds) {time += milliseconds;for (const [id, timeout] of timeouts) if (timeout.at <= time) {timeouts.delete(id);timeout.callback();}},
    timers: () => timers.size,
    syncCalls: () => syncCalls,
    apiCalls: () => apiCalls,
    exportCalls: () => exportCalls,
    visibilityListeners: () => (listeners.get("visibilitychange") || []).length,
    setVisible(value) {document.visibilityState = value ? "visible" : "hidden"; for (const handler of listeners.get("visibilitychange") || []) handler();},
    setReduceMotion: value => motion.set(value),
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

test("overview keeps daily consumption, measurements, data status and energy community in order", async () => {
  const p = page();
  await settle();
  const children = p.id("local-panel-overview").children;
  assert.deepEqual(children.slice(0,5).map(element => element.id), ["local-own-entry", "local-daily-consumption", "local-interval-card", "local-source-card", "local-community"]);
  assert.equal(p.id("local-own-entry").hidden, false);
  assert.equal(p.id("local-daily-consumption").hidden, true);
  p.id("local-example").emit("click");
  await settle();
  assert.equal(p.id("local-own-entry").hidden, true);
  assert.equal(p.id("local-daily-consumption").hidden, false);
  assert.match(p.id("local-overview-last-interval").textContent, /Uhr.*kWh/);
  assert.match(p.id("local-community").textContent, /Keiner beigetreten/);
  assert.equal(p.id("local-empty").hidden, true);
  p.view.destroy();
});

test("the live card requires a fresh sample for the confirmed operator and a documented meter", async () => {
  const meterId = "AT" + "0".repeat(31);
  const sample = {operatorId:"wienernetze",modelId:"iskraemeco-am550",meterId,readAt:now,watts:430};
  for (const [reading, expected] of [[sample,true],[{...sample,operatorId:"netz-noe"},false],[{...sample,meterId:"AT" + "1".repeat(31)},false],[{...sample,modelId:"unknown"},false],[{...sample,readAt:now-60000},false]]) {
    const p = page({delayedLoad:Promise.resolve({invoiceSetup:{operatorId:"wienernetze",meterId}, liveMeasurement:reading, settings:{}})});
    await settle();
    assert.equal(p.id("local-live-value").hidden,!expected);
    if (expected) {
      assert.equal(p.id("local-live-value").textContent,"430 W");
      p.advance(60000);
      assert.equal(p.id("local-live-value").hidden,true);
      assert.match(p.id("local-interval-card").textContent,/15-Minuten-Verbrauch/);
    }
    p.view.destroy();
  }
});

test("three statements use the current snapshot and turning the agent off removes its recommendation", async () => {
  const p = page();
  await settle();
  assert.equal(p.id("local-briefing-items").children.length, 3);
  assert.deepEqual(p.id("local-briefing-items").children.map(item => item.getAttribute("data-statement")), ["day", "week", "hint"]);
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  p.id("local-example").emit("click");
  await settle();
  const snapshot = p.service.snapshot();
  assert.equal(p.id("local-briefing-items").children[0].children[1].textContent, snapshot.briefing.items[0].text);
  assert.equal(p.id("local-briefing-items").children[1].children[1].textContent, snapshot.briefing.items[1].text);
  assert.match(p.id("local-briefing-source").textContent, /erfunden/);
  assert.match(p.id("local-briefing-items").children[2].textContent, /00:00 bis 05:00/);
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.match(p.id("local-briefing-items").children[2].textContent, /Agent ausgeschaltet/);
  assert.doesNotMatch(p.id("local-briefing-items").children[2].textContent, /Schau nach|eingeschaltet bleibt/);
  assert.equal(p.id("local-insights").children.length, 0);
  assert.equal(p.id("local-night-trial-start").disabled, true);
  p.id("local-night-trial-start").emit("click");
  await settle();
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  assert.equal(p.writes(), 0);
  assert.equal(p.apiCalls(), 0);
  p.view.destroy();
});

test("simple view is reversible, keeps history reachable by keyboard and isolates example preferences", async () => {
  const p = page();
  await settle();
  p.id("local-simple-view").checked = true;
  p.id("local-simple-view").emit("change");
  await settle();
  assert.equal(p.service.snapshot().settings.simpleView, true);
  assert.equal(p.document.activeElement, p.id("local-simple-view"));
  assert.equal(p.id("local-history").hidden, true);
  assert.equal(p.writes(), 0, "A preference in RAM is not saved without permission");
  p.id("local-example").emit("click");
  await settle();
  assert.equal(p.id("local-simple-view").checked, true);
  assert.equal(p.id("local-show-history").hidden, false);
  assert.equal(p.id("local-show-history").getAttribute("aria-expanded"), "false");
  p.id("local-show-history").emit("click");
  assert.equal(p.id("local-history").hidden, false);
  assert.equal(p.id("local-show-history").getAttribute("aria-expanded"), "true");
  assert.equal(p.document.activeElement, p.id("local-history-title"));
  p.id("local-tab-agent").emit("click");
  p.id("local-tab-overview").emit("click");
  assert.equal(p.id("local-history").hidden, false, "Tab changes retain the user's expanded detail view");
  p.id("local-show-history").emit("click");
  assert.equal(p.id("local-history").hidden, true);
  assert.equal(p.document.activeElement, p.id("local-show-history"));
  p.id("local-simple-view").checked = false;
  p.id("local-simple-view").emit("change");
  await settle();
  assert.equal(p.id("local-history").hidden, false);
  assert.equal(p.id("local-briefing").hidden, false);
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.id("local-simple-view").checked, true, "The example did not change the own preference");
  p.id("local-tab-contract").emit("click");
  assert.equal(p.id("local-panel-contract").hidden, false);
  p.id("local-tab-data").emit("click");
  assert.equal(p.id("local-panel-data").hidden, false);
  assert.equal(p.id("local-meter-operator").disabled, false);
  assert.equal(p.id("local-erase").hidden, false);
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  p.view.destroy();
});

test("simple agent view collapses longer help while preserving deliberate expansion and trial controls", async () => {
  const p = page();
  await settle();
  p.id("local-example").emit("click");
  await settle();
  assert.equal(p.id("local-detailed-hints").open, true);
  assert.equal(p.id("local-night-trial-help").open, true);
  const hintCount = p.id("local-insights").children.length;
  assert.ok(hintCount > 0);
  p.id("local-simple-view").checked = true;
  p.id("local-simple-view").emit("change");
  await settle();
  p.id("local-tab-agent").emit("click");
  assert.equal(p.id("local-detailed-hints").tag, "details");
  assert.equal(p.id("local-more-hints").tag, "summary");
  assert.equal(p.id("local-detailed-hints").open, false);
  assert.equal(p.id("local-night-trial-help").open, false);
  assert.equal(p.id("local-insights").children.length, hintCount, "The extra detail was retained");
  assert.equal(p.id("local-night-trial-plan").parent, p.id("local-night-trial-help"));
  assert.equal(p.id("local-night-trial-summary").hidden, false);
  assert.equal(p.id("local-night-trial-start").disabled, false);
  assert.equal(p.id("local-night-trial-status").hidden, true);
  assert.match(p.id("local-night-trial-summary").textContent, /00:00 bis 05:00.*keine Geräte/);
  p.id("local-detailed-hints").open = true;
  p.id("local-night-trial-help").open = true;
  p.id("local-tab-overview").emit("click");
  p.id("local-tab-agent").emit("click");
  assert.equal(p.id("local-detailed-hints").open, true);
  assert.equal(p.id("local-night-trial-help").open, true);
  p.id("local-night-trial-help").open = false;
  p.id("local-night-trial-start").emit("click");
  await settle();
  assert.equal(p.id("local-night-trial-status").hidden, false);
  assert.equal(p.id("local-night-trial-text").hidden, false);
  assert.equal(p.id("local-night-trial-help").open, false);
  assert.equal(p.document.activeElement, p.id("local-night-trial-status"));
  assert.equal(p.id("local-night-trial-stop").hidden, false);
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.equal(p.id("local-detailed-hints").hidden, true);
  assert.equal(p.id("local-insights").children.length, 0);
  assert.equal(p.id("local-night-trial-stop").disabled, false);
  p.id("local-simple-view").checked = false;
  p.id("local-simple-view").emit("change");
  await settle();
  assert.equal(p.id("local-night-trial-help").open, true);
  assert.equal(p.id("local-detailed-hints").hidden, true, "Normal view does not re-enable agent advice");
  assert.equal(p.writes(), 0);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("an own night plan starts only by choice and stopping it preserves the household history", async () => {
  const p = page({savedHistory: true, completeBaseline: true});
  await settle();
  const original = JSON.parse(p.persisted());
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  p.id("local-tab-agent").emit("click");
  p.tick();
  await settle();
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  assert.match(p.id("local-night-trial-plan").textContent, /00:00 bis 05:00/);
  assert.match(p.id("local-night-trial-plan").textContent, /keine Geräte/);
  assert.match(p.id("local-night-trial-plan").textContent, /medizinische Geräte/);
  p.id("local-night-trial-start").emit("click");
  await settle();
  assert.equal(p.service.snapshot().settings.nightTrial.startDate, "2026-12-02");
  assert.equal(p.service.snapshot().experiment.status, "collecting");
  assert.equal(p.document.activeElement, p.id("local-night-trial-status"));
  assert.equal(p.id("local-night-trial-stop").hidden, false);
  const started = p.persisted();
  p.id("local-night-trial-stop").emit("click");
  assert.equal(p.id("local-night-trial-stop-confirmation").hidden, false);
  assert.equal(p.document.activeElement, p.id("local-night-trial-stop-title"));
  p.id("local-night-trial-cancel-stop").emit("click");
  assert.equal(p.persisted(), started);
  assert.equal(p.document.activeElement, p.id("local-night-trial-stop"));
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  assert.match(p.id("local-night-trial-status").textContent, /Agent ausgeschaltet/);
  assert.equal(p.id("local-night-trial-stop").disabled, false);
  p.id("local-night-trial-stop").emit("click");
  p.id("local-night-trial-confirm-stop").emit("click");
  await settle();
  const stopped = JSON.parse(p.persisted());
  assert.equal(stopped.settings.nightTrial, null);
  assert.deepEqual(stopped.entries, original.entries);
  assert.equal(stopped.meterId, original.meterId);
  assert.deepEqual(stopped.contract, original.contract);
  assert.equal(p.id("local-night-trial-stop-confirmation").hidden, true);
  assert.equal(p.document.activeElement, p.id("local-night-trial-status"));
  assert.equal(p.syncCalls(), 0);
  assert.equal(p.apiCalls(), 0);
  p.view.destroy();
});

test("an own trial without a complete baseline explains the gap instead of starting", async () => {
  const p = page({savedHistory: true});
  await settle();
  const before = p.persisted();
  const writesBefore = p.writes();
  p.id("local-tab-agent").emit("click");
  assert.equal(p.id("local-night-trial-start").disabled, true);
  assert.match(p.id("local-night-trial-eligibility").textContent, /Vorherwoche|vollständig/);
  assert.match(p.id("local-night-trial-eligibility").textContent, /1\/7|1 von 7/);
  p.id("local-night-trial-start").emit("click");
  await settle();
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  assert.equal(p.persisted(), before);
  assert.equal(p.writes(), writesBefore);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("Android comfort controls and simulated trial never touch an old profile and reset on remount", async () => {
  const p = page({savedHistory: true, installedAndroid: true, platform: {kind: "android", demoOnly: true}});
  await settle();
  const oldProfile = p.persisted();
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  assert.equal(p.id("local-advanced-view").checked, false);
  assert.equal(p.service.snapshot().settings.simpleView, true);
  p.id("local-advanced-view").checked = true;
  p.id("local-advanced-view").emit("change");
  await settle();
  assert.equal(p.service.snapshot().settings.simpleView, false);
  p.id("local-tab-agent").emit("click");
  assert.match(p.id("local-night-trial-start").textContent, /mit Beispiel ausprobieren/);
  assert.equal(p.id("local-night-trial-demo").hidden, false);
  p.id("local-night-trial-start").emit("click");
  await settle();
  assert.equal(p.service.snapshot().experiment.status, "available");
  assert.match(p.id("local-night-trial-status").textContent, /Erfundener/);
  assert.match(p.id("local-night-trial-text").textContent, /Alle Werte sind erfunden/);
  assert.match(p.id("local-night-trial-counts").textContent, /Vor Beginn: 7 von 7.*Ab Beginn: 7 von 7/);
  assert.equal(p.id("local-night-trial-start").hidden, true);
  p.id("local-night-trial-stop").emit("click");
  p.id("local-night-trial-confirm-stop").emit("click");
  await settle();
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  p.emitWindow("pagehide");
  p.emitWindow("pageshow");
  p.startAndroidExample();
  await settle();
  assert.equal(p.id("local-advanced-view").checked, false);
  assert.equal(p.service.snapshot().settings.simpleView, true);
  assert.equal(p.service.snapshot().settings.nightTrial, null);
  assert.equal(p.reads(), 0);
  assert.equal(p.writes(), 0);
  assert.equal(p.removals(), 0);
  assert.equal(p.persisted(), oldProfile);
  assert.doesNotMatch(p.allText(), /Altprofil-Testanbieter|ALT-4711|43[.,]21/);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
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
  assert.match(feedback.textContent, /Speichern oder Löschen konnte nicht bestätigt werden/);
  assert.doesNotMatch(feedback.textContent, /PRIVATE/);
  assert.equal(p.scrolls().length, before);
  p.view.destroy();
});

test("contract text fields use the model's 200-character limit and preserve an existing profile on rejection", async () => {
  const p = page({savedHistory: true});await settle();
  p.id("local-tab-contract").emit("click");
  for (const name of ["supplier", "tariff", "networkOperator", "contractNumber"]) {
    const input = p.id("local-contract-" + name);
    assert.equal(input.maxLength, 200);
    assert.equal(input.getAttribute("aria-describedby"), "local-contract-limit");
  }
  assert.match(p.id("local-contract-limit").textContent, /200 Zeichen pro Textfeld/);
  const input = p.id("local-contract-supplier");input.value = "A".repeat(200);input.emit("input");
  p.id("local-contract-form").emit("submit");await settle();
  assert.equal(p.service.snapshot().contract.supplier.length, 200);
  const before = p.persisted(), writes = p.writes();
  input.value = "B".repeat(201);input.emit("input");p.id("local-contract-form").emit("submit");await settle();
  assert.equal(p.persisted(), before);assert.equal(p.writes(), writes);
  assert.equal(input.value.length, 201);assert.equal(input.getAttribute("aria-invalid"), "true");assert.equal(p.document.activeElement, input);
  assert.match(p.id("local-contract-status").textContent, /höchstens 200 Zeichen/);
  assert.doesNotMatch(p.id("local-contract-status").textContent, /nicht sicher gelesen/);
  assert.throws(() => p.service.saveContract({supplier:"C".repeat(201)}), failure => failure.code === "invalid-contract-length");
  assert.equal(p.persisted(), before);assert.equal(p.writes(), writes);
  input.value = "Korrigiert";input.emit("input");assert.equal(input.getAttribute("aria-invalid"), null);
  p.id("local-contract-form").emit("submit");await settle();assert.equal(p.service.snapshot().contract.supplier, "Korrigiert");p.view.destroy();
});

test("the visible data status separates missing values from an approved connection", async () => {
  for (const integration of [null, {}]) {
    const p = page({integration});await settle();
    assert.equal(p.id("local-data-kind").textContent, "Noch keine eigenen Werte");
    assert.match(p.id("local-data-date").textContent, /noch keiner vorhanden/);
    assert.match(p.id("local-data-coverage").textContent, /noch nicht prüfbar/);
    const status = p.id("local-data-status");
    assert.equal(status.hidden, false);assert.equal(status.parent.tag, "section");
    assert.equal(status.getAttribute("aria-labelledby"), "local-data-status-heading");
    if (integration) {
      assert.match(p.id("local-source").textContent, /Lesezugang verbunden/);
      assert.doesNotMatch(status.parent.textContent, /keine Verbindung|kein Lesezugang verbunden/);
    } else assert.match(p.id("local-source").textContent, /noch kein Lesezugang verbunden/);
    assert.equal(p.syncCalls(), 0);p.view.destroy();
  }
});

test("the data tab explains delayed intervals and unavailable live values without starting a read", async () => {
  const p = page({integration:{}});
  await settle();
  p.id("local-tab-data").emit("click");
  assert.equal(p.id("local-measurement-info").hidden, false);
  assert.match(p.id("local-interval-status").textContent, /15-Minuten-Werte.*Vortag/);
  assert.match(p.id("local-measurement-info").textContent, /Live-Werte.*nicht verbunden.*Watt/);
  assert.equal(p.syncCalls(), 0);
  p.id("local-tab-overview").emit("click");
  p.id("local-example").emit("click");
  await settle();
  p.id("local-tab-data").emit("click");
  assert.match(p.id("local-interval-status").textContent, /Beispieldaten in kWh/);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("advanced data export uses only the chosen household dates and revokes a prepared file on edit", async () => {
  const p = page({savedHistory:true, completeBaseline:true});
  await settle();
  p.id("local-tab-data").emit("click");
  assert.equal(p.id("local-measurement-export").hidden, false);
  const selected = p.service.snapshot().days[0];
  const model = JSON.parse(p.persisted());
  const day = model.entries.find(entry => entry.day.date === selected).day;
  day.intervals.shift();day.receivedIntervals--;day.missingIntervals++;day.complete = false;
  p.store.save(model);
  const file = p.service.exportMeasurements(selected, selected);
  assert.equal(file.dayCount, 1);
  assert.equal(file.count, 95);
  assert.equal(file.csv.trimEnd().split("\n").length, 97);
  assert.match(file.csv, /Z;;fehlt\n/);
  assert.doesNotMatch(file.csv, /AT0{31}|Einrichtung|Vertrag/);
  assert.throws(() => p.service.exportMeasurements("2026-02-30", selected), failure => failure.code === "export-date-range");
  assert.throws(() => p.service.exportMeasurements("2026-01-01", "2026-01-02"), failure => failure.code === "export-no-values");
  p.id("local-export-from").value = selected;
  p.id("local-export-to").value = selected;
  p.id("local-export-form").emit("submit");await settle();
  assert.equal(p.id("local-export-download").hidden, false);
  assert.match(p.id("local-export-status").textContent, /95 Werte aus 1 Tag/);
  p.id("local-export-from").emit("input");
  assert.equal(p.id("local-export-download").hidden, true);
  p.id("local-simple-view").checked = true;
  p.id("local-simple-view").emit("change");await settle();
  assert.equal(p.id("local-measurement-export").hidden, true);
  p.view.destroy();
});

test("simple mode replaces the empty placeholders and opens own Android setup directly from the demo", async () => {
  const browser = page();
  await settle();
  browser.id("local-simple-view").checked = true;
  browser.id("local-simple-view").emit("change");await settle();
  assert.equal(browser.id("local-empty").hidden, true);
  assert.equal(browser.id("local-own-entry").hidden, false);
  browser.id("local-own-entry-button").emit("click");
  assert.equal(browser.id("local-panel-data").hidden, false);
  browser.view.destroy();

  let opened;
  const android = page({platform:{kind:"android",demoOnly:true,openHousehold(options){opened=options;}}});
  await settle();
  android.id("local-advanced-view").checked = false;
  android.id("local-advanced-view").emit("change");await settle();
  assert.equal(android.id("local-demo-own-entry").textContent, "Zu meinen Daten");
  android.id("local-demo-own-entry").emit("click");await settle();
  assert.equal(opened.fromWelcome, true);
  assert.equal(android.writes(), 0);
  android.view.destroy();
});

test("own values show date, age and completeness outside the collapsed connection details", async () => {
  const p = page({savedHistory:true});await settle();
  assert.equal(p.id("local-data-kind").textContent, "Eigene Werte");
  assert.match(p.id("local-data-date").textContent, /1\. Dezember 2026.*Gestern.*1 Tag alt/);
  assert.match(p.id("local-data-coverage").textContent, /Vollständig: 96 von 96/);
  assert.match(p.id("local-source").textContent, /kein aktiver Lesezugang/);
  p.advance(13 * 3600000 + 60000);p.tick();await settle();
  assert.match(p.id("local-data-date").textContent, /Alter Tag · 2 Tage alt/);
  assert.equal(p.id("local-data-status").getAttribute("data-old"), "true");
  p.id("local-simple-view").checked = true;p.id("local-simple-view").emit("change");await settle();
  assert.equal(p.id("local-history").hidden, true);assert.equal(p.id("local-data-status").hidden, false);
  assert.match(p.id("local-data-date").textContent, /2 Tage alt/);p.view.destroy();
});

test("data gaps remain visible for partial and entirely missing days without treating missing values as zero", async () => {
  for (const count of [95, 0]) {
    const p = page({savedHistory:true});await settle();
    const model = JSON.parse(p.persisted()), day = model.entries[0].day;
    day.intervals = day.intervals.slice(0, count);day.receivedIntervals = count;day.missingIntervals = 96 - count;day.complete = false;
    p.store.save(model);p.tick();await settle();
    assert.match(p.id("local-data-coverage").textContent, new RegExp("Datenlücken: " + count + " von 96"));
    assert.match(p.id("local-data-coverage").textContent, count ? /1 Wert fehlt/ : /96 Werte fehlen/);
    assert.match(p.id("local-data-coverage").textContent, /nicht als 0/);
    assert.equal(p.id("local-data-status").getAttribute("data-incomplete"), "true");
    if (!count) {assert.equal(p.id("local-data-kind").textContent, "Noch keine eigenen Werte");assert.equal(p.id("local-total").textContent, "Noch keine Werte");}
    p.view.destroy();
  }
});

test("example status remains explicit and returning restores the own data status", async () => {
  const p = page({savedHistory:true, integration:{}});await settle();
  const own = p.id("local-data-status").textContent, persisted = p.persisted();
  p.id("local-example").emit("click");await settle();
  assert.match(p.id("local-data-kind").textContent, /Beispieldaten · frei erfunden/);
  assert.match(p.id("local-data-date").textContent, /1\. Dezember 2026/);
  assert.doesNotMatch(p.id("local-source").textContent, /verbunden/);
  assert.equal(p.persisted(), persisted);assert.equal(p.syncCalls(), 0);
  p.id("local-leave-example").emit("click");await settle();
  assert.equal(p.id("local-data-status").textContent, own);p.view.destroy();
});

test("the selected old day is identified separately from the newest own day", async () => {
  const p = page({savedHistory:true, completeBaseline:true});await settle();
  const dates = p.service.snapshot().days, oldest = dates.at(-1), newest = dates[0];
  p.id("local-day").value = oldest;p.id("local-day").emit("change");await settle();
  assert.match(p.id("local-data-date").textContent, /Alter Tag/);
  assert.match(p.id("local-data-date").textContent, /Neuester vorhandener Messtag/);
  assert.equal(p.id("local-chart-title").parent.parent.getAttribute("data-measurement-period"), "other");
  assert.equal(p.service.snapshot().selectedDay.date, oldest);assert.notEqual(oldest, newest);
  p.view.destroy();
});

test("data age and interval count follow Vienna calendar dates across both daylight-saving changes", async () => {
  for (const [instant, expected] of [["2026-03-30T00:01:00Z", 92], ["2026-10-26T00:01:00Z", 100]]) {
    const p = page();await settle();const current = Date.parse(instant);p.advance(current - now);
    const day = p.context.EnergyDayAnalysis.example(current);delete day.demo;
    p.store.save({...p.context.EnergyLocalStore.blank(), meterId:"AT" + "0".repeat(31), entries:[{sourceId:"wienernetze.experimentalapi",receivedAt:current,day}]});
    p.tick();await settle();
    assert.match(p.id("local-data-date").textContent, /Gestern · 1 Tag alt/);
    assert.equal(p.id("local-chart-title").parent.parent.getAttribute("data-measurement-period"), "yesterday");
    assert.match(p.id("local-data-coverage").textContent, new RegExp("Vollständig: " + expected + " von " + expected));
    assert.equal(p.id("local-data-status").getAttribute("data-old"), "false");p.view.destroy();
  }
});

test("the local home needs no account and opening the portal never connects it", async () => {
  const p = page();
  await settle();
  const portal = p.id("local-portal");
  assert.equal(portal.hidden, true);
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  assert.equal(portal.hidden, true, "Choosing an operator alone does not complete the check");
  p.id("local-meter-check").emit("click");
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
  assert.equal(p.service.snapshot().remembered, true);
  assert.equal(p.id("local-remember").checked, true);
  assert.equal(p.id("local-forget-saved-panel").hidden, false);
  const saved = p.persisted();p.id("local-cancel-forget-saved").emit("click");
  assert.equal(p.persisted(), saved);assert.equal(p.id("local-forget-saved-panel").hidden, true);
  p.id("local-remember").checked = false;p.id("local-remember").emit("change");
  p.id("local-confirm-forget-saved").emit("click");await settle();
  assert.equal(p.service.snapshot().remembered, false);
  assert.equal(p.persisted(), null);
  assert.match(p.id("local-storage-status").textContent, /Nur für diese Sitzung/);
  p.view.destroy();
});

test('Returning from a memory-only Android household asks before discarding the session',async()=>{
  let closed=0;const p=page({platform:{kind:'android',nativeHousehold:true,closeHousehold(){closed++;}}});await settle();
  p.id('local-tab-data').emit('click');p.id('local-close-household').emit('click');await settle();
  assert.equal(closed,0);assert.equal(p.id('local-household-leave-panel').hidden,false);
  p.id('local-household-cancel-leave').emit('click');assert.equal(closed,0);assert.equal(p.id('local-household-leave-panel').hidden,true);
  p.id('local-close-household').emit('click');p.id('local-household-confirm-leave').emit('click');await settle();assert.equal(closed,1);assert.equal(p.persisted(),null);p.view.destroy();
  let savedClosed=0;const q=page({platform:{kind:'android',nativeHousehold:true,closeHousehold(){savedClosed++;}}});await settle();
  q.id('local-tab-data').emit('click');q.id('local-remember').checked=true;q.id('local-remember').emit('change');await settle();
  q.id('local-close-household').emit('click');await settle();assert.equal(savedClosed,1);assert.equal(q.id('local-household-leave-panel').hidden,true);q.view.destroy();
});

test('Android Back protects an unsubmitted price even in a remembered household',async()=>{
  let closed=0;const p=page({platform:{kind:'android',nativeHousehold:true,closeHousehold(){closed++;}}});await settle();
  p.id('local-tab-data').emit('click');p.id('local-remember').checked=true;p.id('local-remember').emit('change');await settle();
  assert.equal(p.service.snapshot().remembered,true);
  const saved=p.persisted();
  p.id('local-tab-contract').emit('click');p.id('local-price').value='31.5';p.id('local-price').emit('input');
  assert.equal(p.view.goBack(),true);await settle();
  assert.equal(p.id('local-household-leave-panel').hidden,false);assert.equal(closed,0);
  assert.match(p.id('local-household-leave-note').textContent,/noch nicht.*Übernehmen/);
  assert.equal(p.view.goBack(),true);assert.equal(p.id('local-household-leave-panel').hidden,true);
  p.id('local-tab-contract').emit('click');assert.equal(p.id('local-price').value,'31.5');
  assert.equal(p.persisted(),saved);
  assert.equal(p.view.goBack(),true);p.id('local-household-confirm-leave').emit('click');await settle();
  assert.equal(closed,1);assert.equal(p.persisted(),saved);p.view.destroy();
});

test('The own Android household offers full-profile backup and ignores any old invoice-storage capability',async()=>{
  const legacy=new Proxy({},{get(){assert.fail('Own view must not inspect legacy invoice capabilities');}}),files={open:async()=>null,save:async()=>({saved:true})};
  const p=page({platform:{kind:'android',nativeHousehold:true,invoices:legacy,backupFiles:files}});await settle();
  let own=0,practice=0,options;
  p.context.EnergyBackupCrypto={supported:()=>true};
  p.context.EnergyBackupPort={forService(service){assert.equal(service,p.service);own++;return {mode:'household',close(){}};},forInvoice(){assert.fail('Wrong backup scope');},create(value){assert.equal(value.mode,'example');practice++;return {mode:'example',close(){}};}};
  p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){}};}};
  p.id('local-tab-data').emit('click');assert.equal(p.id('local-backup-entry').hidden,false);p.id('local-backup-open').emit('click');
  assert.equal(own,1);assert.equal(options.files,files);assert.equal(options.port.mode,'household');
  p.service.saveContract({supplier:'Wiederhergestellte Beispieldaten'});options.onRestored({remembered:false});await settle();
  assert.equal(p.id('local-contract-supplier').value,'Wiederhergestellte Beispieldaten');assert.match(p.id('local-storage-status').textContent,/Nur für diese Sitzung/);
  options.onClose();p.id('local-example').emit('click');await settle();p.id('local-tab-data').emit('click');p.id('local-backup-open').emit('click');
  assert.equal(practice,1);assert.equal(options.port.mode,'example');assert.equal(p.persisted(),null);p.view.destroy();
});

test('direct recovery skips setup and navigation, then returns safely on cancel or successful restore',async()=>{
  for (const restored of [false,true]) {
    let closed=0,options;
    const p=page({platform:{kind:'android',nativeHousehold:true,fromWelcome:true,restoreBackup:true,backupFiles:{},closeHousehold(){closed++;}}});
    p.context.EnergyBackupCrypto={supported:()=>true};
    p.context.EnergyBackupPort={forService(service){assert.equal(service,p.service);return {mode:'household',close(){}};},forInvoice(){assert.fail('Recovery must not use legacy setup');}};
    p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){},requestClose(){opts.onClose();}};}};
    await settle();p.flushFrames();
    assert.equal(options.restoreOnly,true);assert.equal(p.container.children[0].getAttribute('data-setup-stage'),'0');
    assert.equal(p.container.children[0].getAttribute('data-restore-only'),'true');
    assert.equal(p.id('local-page-title').parent.hidden,true);assert.equal(p.id('local-navigation').hidden,true);
    assert.equal(p.id('local-status').hidden,true);assert.equal(p.navigationSpace(),'0px');
    assert.equal(p.persisted(),null);assert.equal(p.writes(),0);
    if(restored){p.service.saveContract({supplier:'Nur erfundene Wiederherstellung'});options.onRestored({remembered:false});await settle();}
    assert.equal(p.view.goBack(),true);await settle();
    if(restored){
      assert.equal(closed,0);assert.equal(p.id('local-page-title').textContent,'Übersicht');assert.equal(p.id('local-page-title').parent.hidden,false);
      assert.equal(p.id('local-navigation').hidden,false);assert.equal(p.persisted(),null);
      assert.equal(p.service.snapshot().contract.supplier,'Nur erfundene Wiederherstellung');
    }else assert.equal(closed,1);
    p.view.destroy();
  }
});

test('leaving a partially confirmed photo restore retains a visible warning in the overview',async()=>{
  let options;
  const p=page({platform:{kind:'android',nativeHousehold:true,fromWelcome:true,restoreBackup:true,backupFiles:{},closeHousehold(){assert.fail('Committed session must remain open');}}});
  p.context.EnergyBackupCrypto={supported:()=>true};p.context.EnergyBackupPort={forService(){return{mode:'household',close(){}};}};
  p.context.EnergyBackupView={mount(_node,opts){options=opts;return{destroy(){}};}};await settle();
  options.onRestored({remembered:false,photosPending:true});await settle();options.onClose();
  assert.equal(p.id('local-status').hidden,false);assert.match(p.id('local-status').textContent,/Zählerfotos sind noch nicht vollständig bestätigt/);
  assert.equal(p.id('local-page-title').textContent,'Übersicht');p.view.destroy();
});

test('a later backup cancel or Android Back keeps a successfully recovered session open',async()=>{
  for(const cancel of ['button','android-back']){
    let closed=0,options;
    const p=page({platform:{kind:'android',nativeHousehold:true,fromWelcome:true,restoreBackup:true,backupFiles:{},closeHousehold(){closed++;}}});
    p.context.EnergyBackupCrypto={supported:()=>true};
    p.context.EnergyBackupPort={forService(){return {mode:'household',close(){}};}};
    p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){},requestClose(){opts.onClose();}};}};
    await settle();p.flushFrames();
    assert.equal(options.restoreOnly,true);
    p.service.saveContract({supplier:'Nur erfundene Wiederherstellung'});
    options.onRestored({remembered:false});await settle();
    assert.equal(p.container.children[0].getAttribute('data-restore-only'),'true','The initial restore stays visually isolated through its completion');
    options.onClose();await settle();
    assert.equal(p.id('local-page-title').textContent,'Übersicht');
    p.id('local-tab-data').emit('click');p.id('local-backup-open').emit('click');
    assert.equal(options.restoreOnly,false);
    assert.equal(p.container.children[0].getAttribute('data-restore-only'),'false');
    assert.equal(p.id('local-page-title').parent.hidden,false);assert.equal(p.id('local-navigation').hidden,false);
    if(cancel==='button') options.onClose();else assert.equal(p.view.goBack(),true);
    await settle();
    assert.equal(closed,0,'Cancelling a later backup must not close the recovered household');
    assert.equal(p.service.snapshot().contract.supplier,'Nur erfundene Wiederherstellung');
    assert.equal(p.service.snapshot().remembered,false);assert.equal(p.persisted(),null);assert.equal(p.writes(),0);
    assert.equal(p.id('local-backup-host').hidden,true);
    p.view.destroy();
  }
});

test('an example rehearsal during initial recovery still returns to welcome without saving',async()=>{
  let closed=0,options;
  const p=page({platform:{kind:'android',nativeHousehold:true,fromWelcome:true,restoreBackup:true,backupFiles:{},closeHousehold(){closed++;}}});
  p.context.EnergyBackupCrypto={supported:()=>true};p.context.EnergyBackupPort={forService(){return {mode:'household',close(){}};}};
  p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){},requestClose(){opts.onClose();}};}};
  await settle();
  options.onRestored({example:true,remembered:false});await settle();
  assert.equal(p.view.goBack(),true);assert.equal(closed,1);assert.equal(p.persisted(),null);assert.equal(p.writes(),0);
  p.view.destroy();
});

test('remembering a restored household requires a live explicit action and preserves its data',async()=>{
  const p=page({platform:{kind:'android',nativeHousehold:true,backupFiles:{}}});await settle();let options;
  p.context.EnergyBackupCrypto={supported:()=>true};
  p.context.EnergyBackupPort={forService(){return {mode:'household',close(){}};}};
  p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){}};}};
  p.id('local-tab-data').emit('click');p.id('local-backup-open').emit('click');
  p.service.saveContract({supplier:'Nur Testdaten'});options.onRestored({remembered:false});await settle();
  assert.equal(p.persisted(),null);assert.equal(p.service.snapshot().remembered,false);
  const aborted=new AbortController();aborted.abort();
  await assert.rejects(options.onRememberRestored({signal:aborted.signal,isActive:()=>true}),failure=>failure.code==='backup-cancelled');
  assert.equal(p.persisted(),null);
  const result=await options.onRememberRestored({isActive:()=>true});
  assert.equal(result.remembered,true);assert.equal(JSON.parse(p.persisted()).contract.supplier,'Nur Testdaten');
  assert.match(p.id('local-storage-status').textContent,/verschlüsselt gespeichert/);
  const writes=p.writes();options.onClose();
  await assert.rejects(options.onRememberRestored({isActive:()=>true}),failure=>failure.code==='backup-cancelled');
  assert.equal(p.writes(),writes);p.view.destroy();
});

test('a later household change invalidates the restored-profile storage choice',async()=>{
  const p=page();await settle();let options;
  p.context.EnergyBackupCrypto={supported:()=>true};
  p.context.EnergyBackupPort={forService(){return {mode:'household',close(){}};}};
  p.context.EnergyBackupView={mount(_node,opts){options=opts;return {destroy(){}};}};
  p.id('local-tab-data').emit('click');p.id('local-backup-open').emit('click');
  p.service.saveContract({supplier:'Wiederhergestellte Testfirma'});options.onRestored({remembered:false});await settle();
  p.service.saveContract({supplier:'Danach geänderte Testfirma'});
  await assert.rejects(options.onRememberRestored({isActive:()=>true}),failure=>failure.code==='backup-target-changed');
  assert.equal(p.persisted(),null);assert.equal(p.service.snapshot().contract.supplier,'Danach geänderte Testfirma');
  p.view.destroy();
});

test('Native household OCR writes reviewed setup to the own session without persisting or using legacy setup',async()=>{
  const meterId='AT0010001010012345678901234567890';let captures=0;
  const p=page({platform:{kind:'android',nativeHousehold:true,invoiceCapture:async()=>{captures++;return {type:'image/png',size:100};},invoices:new Proxy({},{get(){assert.fail('Legacy setup accessed');}})},invoiceOcr:async()=>({text:'Strom Zählpunkt: '+meterId+'\nNetzbetreiber: Wiener Netze',confidence:.9})});
  await settle();p.id('local-tab-data').emit('click');p.id('local-invoice-open').emit('click');await settle();
  assert.match(p.allText(),/geschützten App-Zwischenspeicher/);assert.match(p.allText(),/nur für die aktuelle Sitzung/);
  p.id('invoice-capture').emit('click');await settle();assert.equal(captures,1);assert.equal(p.service.snapshot().invoiceSetup,null);
  p.id('invoice-confirm').checked=true;p.id('invoice-confirm').emit('change');p.id('invoice-save').emit('click');await settle();
  assert.equal(p.service.snapshot().invoiceSetup.meterId,meterId);assert.equal(p.service.snapshot().remembered,false);assert.equal(p.persisted(),null);assert.equal(p.writes(),0);p.view.destroy();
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
  assert.match(p.id("local-status").textContent, /Löschen konnte nicht bestätigt werden/);
  assert.doesNotMatch(p.id("local-status").textContent, /wurden entfernt/);
  assert.doesNotMatch(p.allText(), /Sensitive storage path/);
  p.view.destroy();
});

test("unreadable saved data is reported without replacing it", async () => {
  const p = page({corrupt: true});
  await settle();
  assert.equal(p.persisted(), "broken-json");
  assert.equal(p.writes(), 0);
  assert.match(p.id("local-storage-status").textContent, /Es können bereits Angaben in diesem Browser liegen/);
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

test("the legacy Android view with an injected household service still offers opt-in native storage", async () => {
  const p = page({platform: {kind: "android", exportAvailable: false}});
  await settle();
  assert.equal(p.id("local-remember").checked, false);
  assert.equal(p.writes(), 0);
  assert.match(p.id("local-storage-status").textContent, /Nur für diese Sitzung/);
  assert.equal(p.id("local-portal").hidden, true);
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-check").emit("click");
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
  assert.equal(p.service.snapshot().remembered,true);
  p.id("local-confirm-forget-saved").emit("click");
  await settle();
  assert.equal(p.persisted(), null);
  p.view.destroy();
});

test("installed Android demo never accesses the old profile at startup, in tabs, during analysis or on remount", async () => {
  const p = page({platform: {kind: "android"}, installedAndroid: true, savedHistory: true});
  await settle();
  const original = p.persisted();
  const writesBefore = p.writes();
  assert.equal(writesBefore, 0);
  assert.equal(JSON.parse(original).entries.length, 1);
  function checkIsolation() {
    assert.equal(p.service.snapshot().storageStatus, "memory");
    for (const id of ["local-contract-form", "local-contract-supplier", "local-price",
      "local-remember", "local-erase", "local-confirm-erase", "local-export", "local-save-settings"]) {
      assert.equal(p.id(id), undefined, id);
    }
    assert.doesNotMatch(p.allText(), /Altprofil-Testanbieter|ALT-4711|43[.,]21/);
    assert.equal(p.service.snapshot().contract.supplier, "");
    assert.equal(p.service.snapshot().settings.priceCt, null);
    assert.equal(p.reads(), 0);
    assert.equal(p.writes(), 0);
    assert.equal(p.removals(), 0);
    assert.equal(p.persisted(), original);
  }
  checkIsolation();
  p.id("local-tab-contract").emit("click");
  assert.equal(p.id("local-panel-contract").hidden, false);
  assert.match(p.id("local-contract-demo").textContent, /Alle Angaben sind erfunden.*Musterstrom/);
  checkIsolation();
  p.id("local-tab-data").emit("click");
  checkIsolation();
  p.id("local-tab-overview").emit("click");
  assert.equal(p.service.snapshot().summary.receivedIntervals, 96);
  const reference = p.service.snapshot().exampleReferenceKwh;
  assert.equal(reference.length, 96);
  const referenceTotal = reference.reduce((sum, kwh) => sum + kwh, 0);
  assert.equal(referenceTotal, p.service.snapshot().summary.comparison.referenceTotalKwh);
  assert.equal(p.id("local-source-pill").textContent, "Beispieldaten");
  assert.equal(p.service.snapshot().meterId, null);
  assert.throws(() => p.service.selectDay("2026-11-30"));
  for (const method of ["saveContract", "setRemember", "clear", "exportData", "readSource"]) {
    assert.equal(p.service[method], undefined, method);
  }
  assert.throws(() => p.service.saveSettings({priceCt: 9.99}));
  assert.equal(p.id("local-example").textContent, "Beispiel für gestern abrufen");
  assert.equal(p.id("local-test-agent-insights").children.length, 0);
  assert.equal(p.service.snapshot().selectedDay.demo, true);
  assert.equal(p.service.snapshot().selectedDay.date, "2026-12-01");
  assert.match(p.id("local-total").textContent, /kWh/);
  assert.match(p.id("local-coverage").textContent, /96 von 96/);
  const slider = p.id("local-chart-interval");
  assert.equal(slider.max, "95");
  slider.value = "0";
  slider.emit("input");
  assert.match(slider.getAttribute("aria-valuetext"), /00:00 Uhr, [0-9,]+ kWh/);
  assert.match(slider.getAttribute("aria-valuetext"), /Vorwoche 0,028 kWh/);
  p.id("local-show-agent").emit("click");
  assert.equal(p.id("local-page-title").textContent, "Agent");
  assert.match(p.id("local-insights").textContent, /Vergleich zur Vorwoche/);
  assert.equal(p.id("local-test-agent-insights").textContent, "");
  p.id("local-external-agent").emit("click");
  await settle();
  assert.ok(p.id("local-test-agent-insights").children.length > 0);
  assert.match(p.id("local-status").textContent, /simulierte Antwort/);
  p.id("local-agent-enabled").checked = false;
  p.id("local-agent-enabled").emit("change");
  await settle();
  p.advance(86400000);
  p.id("local-refresh-example").emit("click");
  await settle();
  assert.equal(p.id("local-page-title").textContent, "Stromübersicht");
  assert.equal(p.service.snapshot().selectedDay.date, "2026-12-02");
  assert.equal(p.id("local-insights").textContent, "");
  assert.equal(p.id("local-test-agent-insights").textContent, "");
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.id("local-navigation"), undefined);
  assert.equal(p.writes(), writesBefore);
  assert.equal(p.persisted(), original);
  p.startAndroidExample();
  await settle();
  assert.equal(p.service.snapshot().selectedDay.demo, true);
  p.emitWindow("pagehide");
  p.emitWindow("pageshow");
  p.startAndroidExample?.();
  await settle();
  assert.equal(p.service.snapshot().demo, true);
  assert.equal(p.service.snapshot().settings.agentEnabled, true);
  checkIsolation();
  p.view.destroy();
});

test("the example wall opens explicitly and pauses both the clock and the visible flow", async () => {
  const p = page({platform: {kind: "android"}, installedAndroid: true, savedHistory: true});
  await settle();
  const imageIn = element => element.children.some(child => child.src === "hausgarten.png" || imageIn(child));
  const wall = p.id("local-wall");
  assert.equal(wall.hidden, true);
  assert.equal(p.id("local-house-preview").src, "hausgarten.png");
  assert.equal(imageIn(wall), false);
  p.id("local-open-wall").emit("click");
  assert.equal(wall.hidden, false);
  assert.equal(imageIn(wall), true);
  assert.equal(p.context.history.state.eaaWall, true);
  assert.equal(p.id("local-panel-overview").hidden, true);
  assert.equal(p.id("local-wall-time").textContent, "12:00 Uhr");
  assert.equal(p.id("local-wall-history").textContent, "0,175 kWh");
  assert.equal(p.id("local-wall-consumption").textContent, "820 W");
  assert.equal(p.id("local-wall-production").textContent.replace(/\D/g, ""), "2150");
  assert.match(p.id("local-wall-battery-status").textContent, /Lädt/);
  assert.equal(p.id("local-wall-line-battery").getAttribute("data-direction"), "down");
  assert.equal(p.id("local-wall-node-battery").getAttribute("aria-pressed"), "true");
  assert.equal(wall.getAttribute("data-running"), "true");
  p.tick();
  assert.equal(p.id("local-wall-time").textContent, "12:15 Uhr");
  p.id("local-wall-pause").emit("click");
  p.tick();
  assert.equal(p.id("local-wall-time").textContent, "12:15 Uhr");
  p.id("local-wall-next").emit("click");
  assert.equal(p.id("local-wall-time").textContent, "12:30 Uhr");
  p.id("local-wall-pause").emit("click");
  p.setVisible(false);
  p.tick();
  assert.equal(wall.getAttribute("data-running"), "false");
  assert.equal(p.id("local-wall-time").textContent, "12:30 Uhr");
  p.setVisible(true);
  assert.equal(wall.getAttribute("data-running"), "true");
  p.setReduceMotion(true);
  assert.equal(wall.getAttribute("data-running"), "false");
  p.id("local-wall-time-slider").value = "74";
  p.id("local-wall-time-slider").emit("input");
  assert.equal(p.id("local-wall-time").textContent, "18:30 Uhr");
  assert.match(p.id("local-wall-battery-status").textContent, /Liefert/);
  assert.equal(p.id("local-wall-line-battery").getAttribute("data-direction"), "up");
  p.id("local-wall-node-grid").emit("click");
  assert.match(p.id("local-wall-flow-detail-title").textContent, /Stromnetz/);
  p.id("local-wall-use-battery").checked = false;
  p.id("local-wall-use-battery").emit("change");
  assert.equal(p.id("local-wall-battery").textContent, "Aus");
  assert.equal(p.id("local-wall-grid-status").textContent, "Bezug aus dem Netz");
  p.context.history.back();
  assert.equal(imageIn(wall), false);
  assert.equal(p.id("local-house-preview").src, "hausgarten.png");
  assert.equal(wall.hidden, true);
  assert.equal(p.document.activeElement, p.id("local-open-wall"));
  p.id("local-open-wall").emit("click");
  assert.equal(wall.getAttribute("data-running"), "false");
  p.id("local-wall-close").emit("click");
  assert.equal(p.context.history.state, null);
  assert.equal(wall.hidden, true);
  assert.equal(p.timers(), 1);
  p.id("local-open-wall").emit("click");
  p.id("local-wall-pause").emit("click");
  p.view.destroy();
  assert.equal(p.timers(), 0);
  assert.equal(p.reads() + p.writes() + p.removals(), 0);
});

test("the browser wall is available only in the explicitly selected example", async () => {
  const p = page({savedHistory: true});
  await settle();
  assert.equal(p.id("local-open-wall").hidden, true);
  p.id("local-open-wall").emit("click");
  assert.equal(p.id("local-wall").hidden, true);
  p.id("local-example").emit("click");
  await settle();
  assert.equal(p.id("local-open-wall").hidden, false);
  p.id("local-open-wall").emit("click");
  assert.equal(p.id("local-wall").hidden, false);
  p.id("local-wall-close").emit("click");
  p.id("local-leave-example").emit("click");
  await settle();
  assert.equal(p.id("local-open-wall").hidden, true);
  p.view.destroy();
});

test("Android defaults to no file export or API action even when a service exposes those methods", async () => {
  for (const platform of [{kind: "android"}, {kind: "android", exportAvailable: false}]) {
    const p = page({platform, integration: {}});
    await settle();
    assert.equal(p.id("local-backup-entry").hidden, true);
    assert.equal(p.id("local-backup-open").disabled, true);
    assert.equal(p.id("local-api"), undefined);
    assert.equal(p.id("local-sync").hidden, true);
    p.id("local-backup-open").disabled = false;
    p.id("local-backup-open").emit("click");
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

test("A simulated agent response arriving after Android unmount cannot paint the old view", async () => {
  let reply;
  const pending = new Promise(resolve => {reply = resolve;});
  const p = page({platform: {kind: "android", createTestAgent: () => ({analyze: () => pending})}});
  await settle();
  p.id("local-example").emit("click");
  await settle();
  p.id("local-show-agent").emit("click");
  const output = p.id("local-test-agent-insights");
  p.id("local-external-agent").emit("click");
  p.view.destroy();
  reply({insights: [{title: "Späte Antwort", text: "Test"}]});
  await settle();
  assert.equal(output.textContent, "");
  assert.equal(p.writes(), 0);
});

test("the legacy Android household view does not report failed storage operations as successful", async () => {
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
  assert.match(p.id("local-status").textContent, /Löschen konnte nicht bestätigt werden/);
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
  assert.equal(p.id("local-meter-result").hidden, true);
  p.id("local-meter-check").emit("click");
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
    p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-meter-model").value, "unknown");
    assert.match(p.id("local-meter-advice").textContent, /genaue Zählermodell brauchst du dafür nicht/);
    const portal = p.id("local-meter-portal");
    assert.equal(portal.href, "https://smartmeter-web.wienernetze.at/");
    assert.equal(portal.target, platform ? "_self" : "_blank");
    assert.equal(portal.rel, "noopener noreferrer");
    assert.equal(Boolean(p.id("local-meter-api")), expectedApi);
    assert.match(p.id("local-meter-routes").textContent, /passendes Lesegerät/);
    assert.match(p.id("local-meter-routes").textContent, /keine neuen Werte/);
    if (expectedApi) assert.match(p.id("local-meter-routes").textContent, /genehmigter API-Zugang/);
    else assert.match(p.id("local-meter-routes").textContent, /App-Ansicht bietet den Wiener-Netze-Abruf noch nicht an/);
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
  p.id("local-meter-check").emit("click");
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
  assert.equal(p.id("local-meter-next").disabled, true);
  assert.equal(p.id("local-meter-back").disabled, true);
  assert.equal(p.id("local-meter-cancel").disabled, true);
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
  assert.equal(p.id("local-meter-next").disabled, false);
  assert.equal(p.id("local-meter-back").disabled, false);
  assert.equal(p.id("local-meter-cancel").disabled, false);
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

test("checked results keep technical routes behind an optional disclosure with explicit portal action", async () => {
  for (const platform of [undefined, {kind: "android"}]) {
    const p = page({platform});
    await settle();
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-meter-advanced").open, false);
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
    assert.match(routes[1].children[0].children[0].textContent, platform ? /Beispiel ansehen/ : /Experimentelle Einrichtung möglich/);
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
  assert.match(p.id("local-meter-search-status").textContent, /stehen zuerst|noch keinen regionalen Hinweis/);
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
    assert.equal(p.id("local-portal").hidden, true);
    p.id("local-meter-check").emit("click");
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
    checkAvailability: () => {assert.fail("The availability check requires an explicit user action");},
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

test("the wizard checks only on request, resumes across tabs and returns to a preserved selection", async () => {
  let checks = 0;
  const p = page({availabilityOverride: options => {
    checks++;
    assert.equal(options.operatorId, "wienernetze");
    assert.equal(options.apiAvailable, true);
    return {operatorId: options.operatorId, operatorLabel: "Wiener Netze", checkKind: "bundled-app-capabilities", connectionConfirmed: false, canImport: false,
      status: "experimental", title: "Gesonderte Freigabe nötig", description: "Nur eine Prüfung des App-Stands.", nextAction: "api", verifiedAt: "2026-12-04"};
  }});
  await settle();
  const before = JSON.stringify(p.service.snapshot());
  p.id("local-check-connection").emit("click");
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  assert.equal(checks, 0);
  assert.equal(p.id("local-meter-result").hidden, true);
  assert.equal(p.id("local-meter-portal"), undefined);
  assert.equal(p.id("local-meter-next").disabled, true);
  p.id("local-meter-check").emit("click");
  assert.equal(checks, 1);
  assert.equal(p.id("local-meter-selection").hidden, true);
  assert.equal(p.id("local-meter-result").hidden, false);
  assert.equal(p.document.activeElement, p.id("local-meter-result-title"));
  assert.match(p.id("local-meter-check-scope").textContent, /keine Prüfung beim Netzbetreiber/);
  assert.equal(p.apiCalls(), 0);
  p.id("local-tab-agent").emit("click");
  p.id("local-tab-data").emit("click");
  assert.equal(checks, 1, "Tab changes preserve the result without repeating any check");
  assert.equal(p.id("local-meter-result").hidden, false);
  p.id("local-meter-cancel").emit("click");
  assert.equal(p.id("local-panel-overview").hidden, false);
  p.id("local-check-connection").emit("click");
  assert.equal(p.id("local-meter-result").hidden, false);
  const previousApi = p.id("local-meter-api"), previousPortal = p.id("local-meter-portal");
  p.id("local-meter-back").emit("click");
  assert.equal(p.document.activeElement, p.id("local-meter-operator"));
  assert.equal(p.id("local-meter-operator").value, "wienernetze");
  assert.equal(p.id("local-meter-result").hidden, true);
  previousApi.emit("click");
  let prevented = false;
  previousPortal.listeners.get("click")[0]({preventDefault() {prevented = true;}});
  assert.equal(prevented, true);
  p.id("local-meter-next").emit("click");
  assert.equal(p.apiCalls(), 0, "A stale or hidden action cannot start API setup");
  assert.equal(JSON.stringify(p.service.snapshot()), before);
  assert.equal(p.writes(), 0);
  assert.equal(p.syncCalls(), 0);
  p.id("local-meter-check").emit("click");
  assert.equal(p.apiCalls(), 0);
  p.id("local-meter-next").emit("click");
  assert.equal(p.apiCalls(), 1, "The next API action requires its own deliberate click");
  p.view.destroy();
});

test("unknown and unlisted operators get a safe next step without a Wiener connection", async () => {
  for (const operator of ["unknown", "other", "netz-noe"]) {
    const p = page();
    await settle();
    p.id("local-check-connection").emit("click");
    p.id("local-meter-operator").value = operator;
    p.id("local-meter-operator").emit("change");
    p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-meter-result").hidden, false);
    assert.equal(p.id("local-meter-api"), undefined);
    assert.equal(p.id("local-meter-portal"), undefined);
    assert.equal(p.id("local-portal").hidden, true);
    p.id("local-meter-next").emit("click");
    await settle();
    if (operator === "unknown") {
      assert.equal(p.id("local-meter-selection").hidden, false);
      assert.equal(p.document.activeElement, p.id("local-meter-operator"));
    } else {
      assert.equal(p.id("local-panel-overview").hidden, false);
      assert.equal(p.service.snapshot().demo, true);
      assert.match(p.id("local-total").textContent, /kWh/);
      p.id("local-example-connection").emit("click");
      assert.equal(p.id("local-panel-data").hidden, false);
      assert.equal(p.id("local-meter-operator").value, operator);
    }
    assert.equal(p.apiCalls(), 0);
    assert.equal(p.syncCalls(), 0);
    assert.equal(p.writes(), 0);
    p.view.destroy();
  }
});

test("restricted views cannot offer API setup even if a callback was injected", async () => {
  for (const platform of [{passkeyProtected: true}, {temporaryOnly: true}, {demoOnly: true}, {kind: "android", demoOnly: true}]) {
    const p = page({platform, apiAvailable: true});
    await settle();
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    p.id("local-meter-model").value = "iskraemeco-am550";
    p.id("local-meter-model").emit("change");
    p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-meter-api"), undefined);
    assert.equal(p.id("local-api"), undefined);
    assert.equal(p.id("local-meter-next").textContent, "Beispiel ansehen");
    assert.doesNotMatch(p.id("local-meter-summary").textContent, /kann jetzt.*abrufen|Verbindung hergestellt/);
    p.id("local-meter-next").emit("click");
    await settle();
    assert.equal(p.service.snapshot().demo, true);
    assert.equal(p.apiCalls(), 0);
    assert.equal(p.syncCalls(), 0);
    assert.equal(p.writes(), 0);
    p.view.destroy();
  }
});

test("inconsistent availability claims fail closed while the example remains usable", async () => {
  for (const patch of [{connectionConfirmed: true}, {canImport: true}, {operatorId: "netz-noe"}, {status: "production-ready"}, {nextAction: "login"}, {nextAction: "api"}]) {
    const p = page({apiAvailable: false, availabilityOverride: () => ({operatorId: "wienernetze", operatorLabel: "Wiener Netze", checkKind: "bundled-app-capabilities", connectionConfirmed: false, canImport: false,
      status: "demo-only", title: "Beispiel", description: "Beispiel", nextAction: "demo", ...patch})});
    await settle();
    p.id("local-meter-operator").value = "wienernetze";
    p.id("local-meter-operator").emit("change");
    p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-meter-next").disabled, true);
    assert.equal(p.id("local-meter-api"), undefined);
    assert.equal(p.id("local-meter-portal"), undefined);
    assert.match(p.id("local-meter-summary").textContent, /konnte nicht geladen werden/);
    p.id("local-example").emit("click");
    await settle();
    assert.equal(p.service.snapshot().demo, true);
    assert.equal(p.apiCalls(), 0);
    assert.equal(p.writes(), 0);
    p.view.destroy();
  }
});

test("the installed Android wizard never reads or mutates a synthetic old household", async () => {
  const p = page({savedHistory: true, installedAndroid: true, platform: {kind: "android", demoOnly: true}});
  await settle();
  const oldProfile = p.persisted();
  p.id("local-example-connection").emit("click");
  p.id("local-meter-operator").value = "wienernetze";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-check").emit("click");
  assert.equal(p.id("local-meter-next").textContent, "Beispiel ansehen");
  p.id("local-meter-next").emit("click");
  await settle();
  p.id("local-example-connection").emit("click");
  p.id("local-meter-back").emit("click");
  p.id("local-meter-operator").value = "other";
  p.id("local-meter-operator").emit("change");
  p.id("local-meter-check").emit("click");
  p.id("local-meter-next").emit("click");
  await settle();
  assert.equal(p.reads(), 0);
  assert.equal(p.writes(), 0);
  assert.equal(p.removals(), 0);
  assert.equal(p.persisted(), oldProfile);
  assert.doesNotMatch(p.allText(), /Altprofil-Testanbieter|ALT-4711|43[.,]21/);
  assert.equal(p.apiCalls(), 0);
  assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("the browser invoice entry stores only reviewed setup without binding a meter or opting into storage", async () => {
  const meterId = "AT0010000000012345678901234567890";
  const p = page({invoiceOcr: async () => ({text:"Strom Zählpunkt: " + meterId + "\nNetzbetreiber: Wiener Netze\nPRIVATE-ROHTEXT",confidence:.9})});
  await settle();p.id("local-check-connection").emit("click");
  assert.equal(p.id("local-invoice-entry").hidden, false);
  p.id("local-invoice-open").emit("click");await settle();
  assert.equal(p.id("local-meter-guide").hidden, true);
  p.id("invoice-file-input").files = [{type:"image/png",size:200}];
  p.id("invoice-file-input").emit("change");await settle();
  assert.equal(p.service.snapshot().invoiceSetup, null);
  assert.equal(p.id("invoice-save").disabled, true);
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");
  p.id("invoice-save").emit("click");await settle();
  assert.equal(p.service.snapshot().invoiceSetup.meterId, meterId);
  assert.equal(p.service.snapshot().meterId, null);
  assert.equal(p.writes(), 0);
  assert.doesNotMatch(p.allText(), /PRIVATE-ROHTEXT/);
  p.id("invoice-done").emit("click");
  assert.equal(p.id("invoice-view"), undefined);
  assert.equal(p.id("local-meter-guide").hidden, false);
  assert.equal(p.id("local-meter-operator").value, "wienernetze");
  assert.equal(p.id("local-meter-result").hidden, true);
  assert.equal(p.apiCalls(), 0);assert.equal(p.syncCalls(), 0);
  p.view.destroy();
});

test("tab changes discard the invoice recognition and a late OCR result cannot repopulate it", async () => {
  let release, signal;
  const pending = new Promise(resolve => {release = resolve;});
  const p = page({invoiceOcr:async (_file, options) => {signal = options.signal;return pending;}});
  await settle();p.id("local-check-connection").emit("click");p.id("local-invoice-open").emit("click");await settle();
  p.id("invoice-file-input").files = [{type:"image/jpeg",size:100}];p.id("invoice-file-input").emit("change");await settle();
  p.id("local-tab-overview").emit("click");
  assert.equal(signal.aborted, true);
  assert.equal(p.id("invoice-view"), undefined);
  release({text:"Strom Zählpunkt: AT0010000000012345678901234567890",confidence:.8});await settle();
  assert.equal(p.service.snapshot().invoiceSetup, null);
  assert.equal(p.writes(), 0);
  p.view.destroy();
});

test("demo views cannot open personal invoice scanning without the separate native capability", async () => {
  for (const platform of [{demoOnly:true}, {kind:"android",demoOnly:true}]) {
    const p = page({platform,invoiceOcr:async () => {assert.fail("The demo must not start personal OCR");}});
    await settle();
    assert.equal(p.id("local-invoice-entry").hidden, true);
    p.id("local-invoice-open").emit("click");await settle();
    assert.equal(p.id("invoice-view"), undefined);
    p.view.destroy();
  }
});

test("Android invoice setup uses only its explicit separate capability and never the old household", async () => {
  const meterId = "AT0010000000012345678901234567890";
  let separateSetup = null, reads = 0, writes = 0, captures = 0;
  const invoiceBridge = {
    async read() {reads++;return separateSetup;},
    async capture({mode}) {assert.equal(mode,"camera");captures++;return {type:"image/jpeg",size:200};},
    async save(fields) {assert.equal(fields.confirmed,true);writes++;return separateSetup = {meterId:fields.meterId,operatorId:fields.operatorId};},
    async clear() {return separateSetup = null;}
  };
  const p = page({savedHistory:true,installedAndroid:true,invoiceBridge,platform:{kind:"android",demoOnly:true},invoiceOcr:async () => ({text:"Strom Zählpunkt: " + meterId + "\nNetzbetreiber: Wiener Netze",confidence:.8})});
  await settle();const oldProfile = p.persisted();
  assert.equal(reads,0);assert.equal(captures,0);
  p.id("local-example-connection").emit("click");
  assert.match(p.id("local-invoice-entry").textContent,/getrennt vom Beispiel/);
  p.id("local-setup-photo").emit("click");await settle();
  assert.equal(reads,1);
  assert.equal(captures,1);assert.equal(writes,0);
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");p.id("invoice-save").emit("click");await settle();
  assert.equal(writes,1);assert.equal(separateSetup.meterId,meterId);
  assert.equal(p.service.snapshot().invoiceSetup,null);
  assert.equal(p.service.snapshot().meterId,null);
  assert.equal(p.reads(),0);assert.equal(p.writes(),0);assert.equal(p.removals(),0);assert.equal(p.persisted(),oldProfile);
  assert.doesNotMatch(p.allText(),/Altprofil-Testanbieter|ALT-4711|43[.,]21/);
  const readsBeforeReopen = reads;
  p.emitWindow("pagehide");p.emitWindow("pageshow");p.startAndroidExample();await settle();
  assert.equal(reads,readsBeforeReopen);
  assert.doesNotMatch(p.id("local-onboarding-summary").textContent,/Wiener Netze|67890/);
  assert.equal(p.id("local-meter-operator").value,"unknown");
  assert.equal(p.reads(),0);
  p.id("local-example-connection").emit("click");
  p.id("local-previous-setup-open").emit("click");await settle();
  assert.equal(reads,readsBeforeReopen+1);
  assert.match(p.id("local-confirmed-meter").textContent,/567890/);
  assert.ok(!p.id("local-confirmed-meter").textContent.includes(meterId));
  assert.equal(p.id("local-meter-operator").value,"unknown");
  p.id("local-invoice-open").emit("click");await settle();
  p.id("invoice-clear").emit("click");p.id("invoice-confirm-clear").emit("click");await settle();
  assert.equal(separateSetup,null);assert.equal(p.persisted(),oldProfile);
  assert.equal(p.id("local-confirmed-meter").textContent,"");
  p.view.destroy();
});

test("A proposed Android transfer does not replace existing differently bound household data", async () => {
  const proposal = {meterId:"AT9999990000000000000000000000002",operatorId:"netz-noe"};
  const p = page({savedHistory:true, platform:{kind:"android",nativeHousehold:true,invoiceProposal:proposal,invoiceCapture(){assert.fail("No camera needed");}},
    invoiceOcr:async()=>assert.fail("No OCR needed")});
  await settle();
  assert.ok(!p.id("invoice-view"));
  assert.equal(p.service.snapshot().invoiceSetup,null);
  assert.match(p.allText(),/Anschlussangaben wurden nicht übernommen/);
  p.view.destroy();
});

test("meter documents stay outside demos and release their view when navigating away", async () => {
  let mounted=0,destroyed=0,options;
  const mount=(_host,value)=>{mounted++;options=value;return {focus(){},destroy(){destroyed++;},requestClose(){value.onClose();}};};
  const capability={available:()=>true};
  for (const platform of [{kind:"browser"},{kind:"android",demoOnly:true}]) {
    const p=page({platform:{...platform,meterDocuments:capability,invoiceCapture(){}},meterDocumentsMount:mount});
    await settle();p.id("local-tab-data").emit("click");
    assert.equal(p.id("local-meter-documents-entry").hidden,true);
    p.id("local-meter-code-scan").emit("click");assert.equal(mounted,0);p.view.destroy();
  }
  const p=page({platform:{kind:"android",nativeHousehold:true,meterDocuments:capability,invoiceCapture(){}},meterDocumentsMount:mount});
  await settle();p.id("local-tab-data").emit("click");p.id("local-meter-code-scan").emit("click");
  assert.equal(mounted,1);assert.equal(p.id("local-meter-documents-host").hidden,false);
  const before=JSON.stringify(p.service.snapshot());const stopped=new AbortController();stopped.abort();
  await assert.rejects(options.onConfirmSetup({meterId:"AT0010001010012345678901234567890",operatorId:"wienernetze"},{signal:stopped.signal}),/inactive-view/);
  assert.equal(JSON.stringify(p.service.snapshot()),before);
  p.id("local-tab-overview").emit("click");assert.equal(destroyed,1);
  assert.equal(p.id("local-meter-documents-host").hidden,true);p.view.destroy();
});

test("failed photo deletion cannot report a successful complete household erasure", async () => {
  let clears=0;
  const p=page({savedHistory:true,platform:{kind:"android",nativeHousehold:true,invoiceCapture(){},meterDocuments:{available:()=>true,async clear(value){assert.equal(value.confirmed,true);clears++;throw Error("private-path");}}},
    meterDocumentsMount(){assert.fail("Erasure does not mount a photo view");}});
  await settle();const before=p.persisted();p.id("local-tab-data").emit("click");
  p.id("local-erase").emit("click");p.id("local-confirm-erase").emit("click");await settle();
  assert.equal(clears,1);assert.equal(p.persisted(),before);assert.equal(p.removals(),0);
  assert.doesNotMatch(p.allText(),/private-path|Die Daten dieser lokalen Übersicht wurden entfernt/);p.view.destroy();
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


test("first setup starts at the connection and finishes without compulsory contract or storage", async () => {
  const p = page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true}});
  await settle();
  const root = p.container.children[0];
  assert.equal(root.getAttribute("data-setup-stage"), "1");
  assert.match(p.id("local-first-setup-step").textContent, /Anschluss erfassen/);
  assert.equal(p.id("local-panel-contract").hidden, true);
  assert.equal(p.id("contract-ocr-view"), undefined, "No camera or OCR starts merely by entering setup");
  p.id("local-first-setup-confirm").emit("click");
  assert.equal(root.getAttribute("data-setup-stage"), "1", "A hidden stale confirmation cannot bypass the capture step");
  p.id("local-first-setup-skip-meter").emit("click");
  assert.equal(root.getAttribute("data-setup-stage"), "2");
  assert.equal(p.id("local-first-setup-review").hidden, false);
  assert.match(p.id("local-first-setup-summary").textContent, /später einrichten/);
  assert.equal(p.writes(),0);
  p.id("local-first-setup-confirm").emit("click");
  assert.equal(root.getAttribute("data-setup-stage"), "3");
  assert.equal(p.id("local-first-setup-keep").checked,false);
  p.id("local-first-setup-remember").emit("click");
  assert.equal(root.getAttribute("data-setup-stage"), "0");
  assert.equal(p.id("local-panel-overview").hidden,false);
  assert.equal(p.service.snapshot().remembered,false);
  assert.equal(p.writes(),0);
  assert.equal(p.removals(),0);
  p.view.destroy();
});

test("background and declined setup exit keep the confirmed in-session step without writes", async () => {
  const p=page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true,closeHousehold(){assert.fail("The declined exit must not close a profile");}}});
  await settle();p.id("local-first-setup-skip-meter").emit("click");
  const root=p.container.children[0];assert.equal(root.getAttribute("data-setup-stage"),"2");
  const summary=p.id("local-first-setup-summary").textContent;
  p.setVisible(false);p.tick();await settle();p.setVisible(true);await settle();
  assert.equal(root.getAttribute("data-setup-stage"),"2");assert.equal(p.id("local-first-setup-summary").textContent,summary);
  p.id("local-first-setup-cancel").emit("click");assert.equal(p.id("local-first-setup-exit").hidden,false);
  p.id("local-first-setup-stay").emit("click");assert.equal(p.id("local-first-setup-exit").hidden,true);
  assert.equal(root.getAttribute("data-setup-stage"),"2");assert.equal(p.writes(),0);assert.equal(p.removals(),0);
  p.view.destroy();
});

test("Android first setup offers a direct file choice before manual setup without opening the camera or saving a draft", async () => {
  const modes=[];
  const p=page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true,invoiceCapture:async({mode})=>{modes.push(mode);return null;}},invoiceOcr:async()=>assert.fail("Cancelled picker has no image")});
  await settle();
  const pick=p.id("local-invoice-open"), camera=p.id("local-setup-photo"), manual=p.id("local-setup-manual");
  assert.match(pick.textContent,/Vorhandenes Bild auswählen/);
  const siblings=camera.parent.children;
  assert.ok(siblings.indexOf(pick)<siblings.indexOf(manual));
  pick.emit("click");await settle();
  assert.deepEqual(modes,["file"]);
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"1");
  assert.equal(p.service.snapshot().invoiceSetup,null);assert.equal(p.writes(),0);assert.equal(p.removals(),0);
  p.view.destroy();
});

test("cancelled invoice capture returns to the same setup step and never saves a draft", async () => {
  let captures=0,recognitions=0;
  const p=page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true,invoiceCapture:async()=>{captures++;return null;}},invoiceOcr:async()=>{recognitions++;assert.fail("Cancelled camera has no image to recognize");}});
  await settle();p.id("local-setup-photo").emit("click");await settle();
  assert.equal(captures,1);assert.equal(recognitions,0);assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"1");
  assert.equal(p.view.goBack(),true);await settle();
  assert.equal(p.id("invoice-view"),undefined);assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"1");
  assert.equal(p.service.snapshot().invoiceSetup,null);assert.equal(p.writes(),0);assert.equal(p.removals(),0);
  p.view.destroy();
});

test("storage failure does not complete setup or silently overwrite any profile", async () => {
  const p=page({blockedWrite:true,platform:{kind:"android",nativeHousehold:true,fromWelcome:true}});
  await settle();p.id("local-first-setup-skip-meter").emit("click");p.id("local-first-setup-confirm").emit("click");
  p.id("local-first-setup-keep").checked=true;p.id("local-first-setup-remember").emit("click");await settle();
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"3");assert.equal(p.service.snapshot().remembered,false);
  assert.match(p.id("local-status").textContent,/Speichern|gespeichert|App-Speicher/);
  assert.equal(p.persisted(),null);assert.equal(p.removals(),0);
  assert.equal(p.id("local-first-setup-keep").disabled,false,"After a write failure the user must be able to withdraw optional storage consent");
  p.id("local-first-setup-keep").checked=false;p.id("local-first-setup-remember").emit("click");
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"0");assert.equal(p.service.snapshot().remembered,false);
  p.view.destroy();
});

test("encrypted-storage consent is explicit and saved setup reopens without launching capture", async () => {
  const p=page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true}});
  await settle();p.id("local-first-setup-skip-meter").emit("click");p.id("local-first-setup-confirm").emit("click");
  assert.equal(p.writes(),0);p.id("local-first-setup-keep").checked=true;p.id("local-first-setup-remember").emit("click");await settle();
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"0");assert.equal(p.service.snapshot().remembered,true);assert.ok(p.writes()>0);
  p.view.destroy();
  let capture=0;
  const saved=page({savedHistory:true,platform:{kind:"android",nativeHousehold:true,fromWelcome:true,invoiceCapture:async()=>{capture++;throw Error("Must be explicit");}}});
  await settle();assert.equal(saved.container.children[0].getAttribute("data-setup-stage"),"0");assert.equal(saved.id("local-panel-overview").hidden,false);assert.equal(capture,0);
  assert.match(saved.id("local-status").textContent,/gespeicherte Einrichtung/);assert.equal(saved.writes(),1,"The explicitly opened synthetic store performs its existing normalized maintenance write");assert.equal(saved.removals(),0);
  saved.view.destroy();
});

test("simple local agent offers one next step while deeper explanation remains on demand", async () => {
  const p=page({installedAndroid:true});await settle();
  p.id("local-tab-agent").emit("click");
  assert.equal(p.id("local-basic-agent-hint").hidden,false);assert.ok(p.id("local-basic-agent-text").textContent.length>0);
  assert.equal(p.id("local-detailed-hints").open,false);assert.equal(p.id("local-agent-help").open,false);
  p.id("local-basic-agent-action").emit("click");assert.equal(p.id("local-panel-overview").hidden,false);
  assert.equal(p.writes(),0);assert.equal(p.removals(),0);p.view.destroy();
});


test("uncertain storage acknowledgement never promises that disk is empty or rolls back a write", async () => {
  const p=page({commitThenThrow:true,platform:{kind:"android",nativeHousehold:true,fromWelcome:true,closeHousehold(){assert.fail("This test never leaves the owned test workspace");}}});
  await settle();p.id("local-first-setup-skip-meter").emit("click");p.id("local-first-setup-confirm").emit("click");
  p.id("local-first-setup-keep").checked=true;p.id("local-first-setup-remember").emit("click");await settle();
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"3");assert.equal(p.service.snapshot().remembered,false);
  assert.ok(p.persisted(),"Synthetic write committed before its acknowledgement failed");const committed=p.persisted();
  assert.match(p.id("local-first-setup-storage-note").textContent,/bereits Angaben/);assert.doesNotMatch(p.id("local-status").textContent,/nicht überschrieben/);
  assert.equal(p.id("local-first-setup-keep").disabled,false);
  p.id("local-first-setup-cancel").emit("click");assert.match(p.id("local-first-setup-exit").textContent,/Bereits gespeicherte Angaben bleiben erhalten/);
  p.id("local-first-setup-stay").emit("click");p.id("local-first-setup-keep").checked=false;p.id("local-first-setup-remember").emit("click");
  assert.equal(p.container.children[0].getAttribute("data-setup-stage"),"0");assert.equal(p.persisted(),committed);assert.equal(p.removals(),0);
  assert.match(p.id("local-household-note").textContent,/bereits Angaben/);p.view.destroy();
});

test("invoice review is setup step two and its single confirmation proceeds directly to storage", async () => {
  const meter="AT0010000000012345678901234567890";
  const p=page({platform:{kind:"android",nativeHousehold:true,fromWelcome:true,invoiceCapture:async()=>({type:"image/png",size:20})},invoiceOcr:async()=>({text:"Netzbetreiber Wiener Netze\nZählpunkt "+meter,confidence:.95})});
  await settle();p.id("local-setup-photo").emit("click");await settle();
  const root=p.container.children[0];assert.equal(root.getAttribute("data-setup-visible-step"),"2");
  assert.equal(p.id("invoice-review").hidden,false);assert.equal(p.id("local-first-setup-review").hidden,true);assert.equal(p.writes(),0);
  assert.equal(p.id("invoice-save").disabled,true);p.id("invoice-confirm").checked=true;p.id("invoice-confirm").emit("change");
  p.id("invoice-save").emit("click");await settle();assert.equal(root.getAttribute("data-setup-stage"),"3");
  assert.equal(p.id("invoice-view"),undefined);assert.equal(p.id("local-first-setup-review").hidden,true);assert.equal(p.service.snapshot().invoiceSetup.meterId,meter);
  assert.equal(p.writes(),0);p.view.destroy();
});


test("Android guided example confirms fictive setup before the overview without opening old profile storage", async () => {
  const p=page({installedAndroid:true,guidedAndroid:true,savedHistory:true});await settle();const original=p.persisted();
  assert.equal(p.container.children[0].getAttribute("data-demo-step"),"1");
  assert.equal(p.id("local-navigation").hidden,true);assert.equal(p.id("local-panel-overview").hidden,true);
  p.id("local-demo-next").emit("click");assert.equal(p.container.children[0].getAttribute("data-demo-step"),"2");
  assert.equal(p.id("local-demo-confirm-next").disabled,true);
  p.id("local-demo-confirm").checked=true;p.id("local-demo-confirm").emit("change");
  p.id("local-demo-confirm-next").emit("click");await settle();
  assert.equal(p.container.children[0].getAttribute("data-demo-step"),"2");
  assert.equal(p.id("local-demo-portal").hidden,false);
  p.id("local-demo-approval-grant").emit("click");await settle();
  assert.equal(p.container.children[0].getAttribute("data-demo-step"),"3");
  p.id("local-demo-open-overview").emit("click");
  assert.equal(p.id("local-panel-overview").hidden,false);assert.equal(p.id("local-navigation").hidden,false);
  p.id("local-demo-overview-next").emit("click");assert.equal(p.id("local-panel-agent").hidden,false);
  assert.equal(p.id("local-basic-agent-action").textContent,"Weiter zur Sicherung");
  p.id("local-basic-agent-action").emit("click");assert.equal(p.id("local-demo-backup-coach").hidden,false);
  assert.equal(p.reads(),0);assert.equal(p.writes(),0);assert.equal(p.removals(),0);assert.equal(p.persisted(),original);
  p.view.destroy();
});

test("Android guided example back and deliberate skip never confirm or store a profile", async () => {
  const p=page({installedAndroid:true,guidedAndroid:true,savedHistory:true});await settle();
  p.id("local-demo-next").emit("click");assert.equal(p.view.goBack(),true);
  assert.equal(p.container.children[0].getAttribute("data-demo-step"),"1");
  p.id("local-demo-skip").emit("click");assert.equal(p.id("local-panel-overview").hidden,false);
  assert.equal(p.id("local-demo-overview-next").hidden,true);
  assert.equal(p.reads(),0);assert.equal(p.writes(),0);assert.equal(p.removals(),0);p.view.destroy();
});

test("the consent rehearsal rejects, cancels and times out without touching an old profile",async()=>{
  const p=page({installedAndroid:true,guidedAndroid:true,savedHistory:true});await settle();const original=p.persisted();
  p.id("local-demo-next").emit("click");p.id("local-demo-confirm").checked=true;p.id("local-demo-confirm").emit("change");
  p.id("local-demo-confirm-next").emit("click");await settle();assert.equal(p.container.children[0].getAttribute("data-demo-step"),"2");
  assert.equal(p.id("local-demo-assistant").getAttribute("data-approval-status"),"waiting");
  p.id("local-demo-approval-reject").emit("click");await settle();assert.equal(p.id("local-demo-assistant").getAttribute("data-approval-status"),"rejected");
  p.id("local-demo-confirm-next").emit("click");await settle();p.id("local-demo-approval-cancel").emit("click");assert.equal(p.id("local-demo-assistant").getAttribute("data-approval-status"),"idle");
  p.id("local-demo-confirm-next").emit("click");await settle();p.advance(120001);await settle();assert.equal(p.id("local-demo-assistant").getAttribute("data-approval-status"),"timeout");
  assert.equal(p.reads(),0);assert.equal(p.writes(),0);assert.equal(p.removals(),0);assert.equal(p.persisted(),original);p.view.destroy();
});

test("a complete own day labels substitute and provisional values without treating them as measured",async()=>{
  for(const [quality,label] of [["substitute","Ersatzwerte"],["provisional","Vorläufig"],["unknown","Unbestätigt"]]){
    const p=page({savedHistory:true});await settle();const model=JSON.parse(p.persisted());
    for(const interval of model.entries[0].day.intervals)interval.quality=quality;
    p.store.save(model);p.tick();await settle();
    assert.match(p.id("local-quality").textContent,new RegExp(label));assert.match(p.id("local-data-coverage").textContent,/Vollständig: 96 von 96/);
    assert.match(p.id("local-agent-quality").textContent,/keine sicheren/);assert.equal(p.id("local-quality").getAttribute("data-quality"),quality);
    p.view.destroy();
  }
});

test("connection preparation separates confirmed meter, portal interval and delivery without writing a profile", async () => {
  const p=page({savedHistory:true,platform:{kind:"android",nativeHousehold:true}});await settle();
  p.service.saveInvoiceSetup({meterId:"AT"+"0".repeat(31),operatorId:"wienernetze",confirmed:true});p.tick();await settle();
  const before=p.persisted(),writes=p.writes();
  p.id("local-tab-data").emit("click");p.id("local-meter-operator").value="wienernetze";p.id("local-meter-operator").emit("change");p.id("local-meter-check").emit("click");
  assert.equal(p.id("local-readiness").hidden,false);assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"needs-details");
  assert.match(p.id("local-readiness-meter").textContent,/bestätigt/);assert.doesNotMatch(p.id("local-readiness").textContent,/AT0{31}/);
  for(const [id,value] of [["local-readiness-device","IME"],["local-readiness-interval","quarter-hour"],["local-readiness-delivery","month"]]){p.id(id).value=value;p.id(id).emit("change");}
  assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"prepared");
  assert.match(p.id("local-readiness-values").textContent,/Viertelstunden.*angegeben/);
  assert.match(p.id("local-readiness-timing").textContent,/Monatliche/);assert.match(p.id("local-readiness-warnings").textContent,/nicht automatisch jeden Vortag/);
  assert.match(p.id("local-readiness-note").textContent,/keine Datenfreigabe/);assert.match(p.id("local-readiness-session-note").textContent,/nicht gespeichert/);
  p.id("local-readiness-device").value="IMS";p.id("local-readiness-device").emit("change");
  assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"conflicting-details");assert.match(p.id("local-readiness-values").textContent,/Widersprüchliche/);
  p.id("local-tab-agent").emit("click");p.id("local-tab-data").emit("click");
  assert.equal(p.id("local-readiness-device").value,"IMS");assert.equal(p.persisted(),before);assert.equal(p.writes(),writes);assert.equal(p.syncCalls(),0);p.view.destroy();
});

test("changing the operator or model clears session hints and never reuses a different meter association", async () => {
  const p=page({platform:{kind:"android",nativeHousehold:true}});await settle();
  p.service.saveInvoiceSetup({meterId:"AT0010001010012345678901234567890",operatorId:"wienernetze",confirmed:true});p.tick();await settle();
  p.id("local-meter-operator").value="wienernetze";p.id("local-meter-operator").emit("change");p.id("local-meter-check").emit("click");
  p.id("local-readiness-interval").value="quarter-hour";p.id("local-readiness-interval").emit("change");
  p.id("local-meter-back").emit("click");p.id("local-meter-operator").value="netz-noe";p.id("local-meter-operator").emit("change");p.id("local-meter-check").emit("click");
  assert.equal(p.id("local-readiness-interval").value,"unknown");assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"needs-meter");
  assert.match(p.id("local-readiness-meter").textContent,/Zuordnung.*noch bestätigen/);
  p.id("local-readiness-delivery").value="month";p.id("local-readiness-delivery").emit("change");
  p.id("local-meter-back").emit("click");p.id("local-meter-model").value="sagemcom-s210";p.id("local-meter-model").emit("change");p.id("local-meter-check").emit("click");
  assert.equal(p.id("local-readiness-delivery").value,"unknown");assert.equal(p.writes(),0);assert.equal(p.removals(),0);p.view.destroy();
});

test("missing or forged readiness modules cannot promote a connection and leave the main guide usable", async () => {
  for(const options of [{missingReadiness:true},...[
    {status:"connected"},{connectionConfirmed:true},{canImport:true},{canReadLive:true},{evidence:"provider"},{meterPresent:true}
  ].map(patch=>({readinessOverride:(api,value)=>({...api.assess(value),...patch})}))]){
    const p=page(options);await settle();p.id("local-meter-operator").value="wienernetze";p.id("local-meter-operator").emit("change");p.id("local-meter-check").emit("click");
    assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"unavailable");
    assert.match(p.id("local-readiness-status").textContent,/nicht verfügbar/);
    assert.equal(p.id("local-meter-next").disabled,false);assert.equal(p.writes(),0);assert.equal(p.syncCalls(),0);p.view.destroy();
  }
  let getters=0;
  const p=page({readinessOverride:(api,value)=>Object.defineProperty({...api.assess(value)},"title",{get(){getters++;return "Connected";}})});
  await settle();p.id("local-meter-check").emit("click");
  assert.equal(p.id("local-readiness").getAttribute("data-readiness"),"unavailable");assert.equal(getters,0);p.view.destroy();
});

test("readiness hints are discarded on remount and the installed demo never reads an old profile for them", async () => {
  const p=page();await settle();p.id("local-meter-operator").value="wienernetze";p.id("local-meter-operator").emit("change");p.id("local-meter-check").emit("click");
  p.id("local-readiness-interval").value="quarter-hour";p.id("local-readiness-interval").emit("change");p.view.destroy();
  const reopened=page();await settle();reopened.id("local-meter-operator").value="wienernetze";reopened.id("local-meter-operator").emit("change");reopened.id("local-meter-check").emit("click");
  assert.equal(reopened.id("local-readiness-interval").value,"unknown");assert.equal(reopened.persisted(),null);assert.equal(reopened.writes(),0);reopened.view.destroy();
  const demo=page({installedAndroid:true,savedHistory:true});await settle();const before=demo.persisted();
  demo.id("local-tab-data").emit("click");demo.id("local-meter-operator").value="wienernetze";demo.id("local-meter-operator").emit("change");demo.id("local-meter-check").emit("click");
  assert.equal(demo.id("local-readiness").hidden,true);assert.equal(demo.reads(),0);assert.equal(demo.writes(),0);assert.equal(demo.removals(),0);assert.equal(demo.persisted(),before);demo.view.destroy();
});
