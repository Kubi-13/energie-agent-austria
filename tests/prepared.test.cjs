const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../dist/modules/prepared.js"), "utf8");
const invitation = "0123456789abcdef0123456789abcdef";

function page(hash) {
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.listeners = new Map(); this.attributes = {}; }
    append(...children) { for (const child of children) { this.children.push(child); child.parent = this; } }
    setAttribute(key, value) { this.attributes[key] = value; }
    addEventListener(name, callback) {
      if (!this.listeners.has(name)) this.listeners.set(name, []);
      this.listeners.get(name).push(callback);
    }
    async emit(name) { for (const callback of this.listeners.get(name) || []) await callback({preventDefault() {}}); }
    showModal() { this.open = true; }
    close() { this.open = false; void this.emit("close"); }
    remove() { this.parent.children = this.parent.children.filter(item => item !== this); }
    focus() { document.activeElement = this; }
    get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
  }
  const document = {body: new Element("body"), activeElement: null,
    createElement: tag => new Element(tag),
    getElementById: id => elements().find(item => item.id === id)};
  const elements = () => {
    const all = [];
    function walk(node) { all.push(node); node.children.forEach(walk); }
    walk(document.body);
    return all;
  };
  const forbidden = new Proxy({}, {get() { throw Error("No storage, network or camera access without user action"); }});
  const context = {
    location: new URL("https://station.local/" + hash),
    history: {replaceState(_state, _title, url) { context.location = new URL(url); }},
    document, navigator: forbidden, localStorage: forbidden, sessionStorage: forbidden,
    fetch() { throw Error("No network without confirmation"); }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {api: context.EnergyPrepared, document, elements, location: () => context.location,
    navigateHash: hash => {context.location.hash = hash;},
    byText: text => elements().find(item => item.textContent === text),
    visibleText: () => elements().map(item => item.textContent || "").join(" ")};
}

test("QR-Einladung verschwindet sofort aus der URL; erst Bestätigung übergibt sie", async () => {
  const view = page("#koppeln=" + invitation);
  assert.equal(view.location().hash, "#koppeln");
  assert.equal(view.api.hasPending(), true);
  assert.equal(view.elements().length, 1);
  const calls = [];
  view.api.open({onConfirm: async data => calls.push({...data})});
  assert.equal(calls.length, 0);
  assert.equal(view.visibleText().includes(invitation), false);
  assert.equal(view.document.getElementById("prepared-remember").checked, false);
  await view.byText("Dieses Tablet verbinden").emit("click");
  assert.deepEqual(calls, [{invitation, remember: false}]);
  assert.equal(view.api.hasPending(), false);
  assert.equal(view.document.getElementById("energy-prepared-dialog"), undefined);
  view.api.open({onConfirm: async data => calls.push(data)});
  assert.equal(calls.length, 1);
});

test("Unvollständige oder manipulierte Karten senden keine Einladung", () => {
  for (const hash of ["#koppeln", "#koppeln=", "#koppeln=" + invitation + "extra", "#koppeln=%30" + invitation.slice(1)]) {
    const view = page(hash);
    assert.equal(view.location().hash, "#koppeln");
    view.api.open({onConfirm: () => assert.fail("Invalid invitation sent")});
    assert.match(view.visibleText(), /fehlt oder ist unvollständig/);
    assert.equal(view.byText("Dieses Tablet verbinden"), undefined);
    assert.equal(view.visibleText().includes(invitation), false);
  }
  const ordinary = page("#tablet");
  assert.equal(ordinary.api.hasPending(), false);
  assert.equal(ordinary.location().hash, "#tablet");
});

test("Speichern bleibt freiwillig; eine laufende Kopplung kann nicht doppelt ausgelöst werden", async () => {
  const view = page("#koppeln=" + invitation);
  let release, count = 0;
  const waiting = new Promise(resolve => { release = resolve; });
  view.api.open({onConfirm: async data => { count++; assert.equal(data.remember, true); await waiting; }});
  view.document.getElementById("prepared-remember").checked = true;
  const confirm = view.byText("Dieses Tablet verbinden");
  const pending = confirm.emit("click");
  await confirm.emit("click");
  await view.byText("Schließen").emit("click");
  await view.document.getElementById("energy-prepared-dialog").emit("cancel");
  assert.equal(count, 1);
  assert.equal(confirm.disabled, true);
  assert.equal(view.document.getElementById("energy-prepared-dialog").open, true);
  release();
  await pending;
  assert.equal(view.api.hasPending(), false);
});

test("Fehler verraten keine Einladung; Abbruch verwirft den Zugang im Arbeitsspeicher", async () => {
  const view = page("#koppeln=" + invitation);
  let closed = 0;
  view.api.open({onConfirm: async () => { const error = Error(invitation); error.status = 410; throw error; }, onClose: () => closed++});
  await view.byText("Dieses Tablet verbinden").emit("click");
  assert.match(view.visibleText(), /abgelaufen oder schon verwendet/);
  assert.equal(view.visibleText().includes(invitation), false);
  assert.equal(view.byText("Dieses Tablet verbinden").disabled, false);
  await view.document.getElementById("energy-prepared-dialog").emit("cancel");
  assert.equal(closed, 1);
  assert.equal(view.api.hasPending(), false);
  assert.equal(view.document.getElementById("energy-prepared-dialog"), undefined);
});

test("Scannen in einer bereits geöffneten App wird erfasst, ersetzt aber keine laufende Bestätigung", async () => {
  const view = page("#tablet");
  view.navigateHash("#koppeln=" + invitation);
  assert.equal(view.api.capture(), true);
  assert.equal(view.location().hash, "#koppeln");
  const calls = [];
  view.api.open({onConfirm: async data => calls.push({...data})});
  view.navigateHash("#koppeln=" + "a".repeat(32));
  view.api.capture();
  assert.equal(view.location().hash, "#koppeln");
  assert.equal(calls.length, 0);
  await view.byText("Dieses Tablet verbinden").emit("click");
  assert.deepEqual(calls, [{invitation, remember: false}]);
  assert.equal(view.api.hasPending(), false);
  assert.equal(view.api.capture(), false);
});
