const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const METER = "AT0010000000012345678901234567890";
const OTHER = "AT0010000000000000000000000000001";
const sample = "Netzbetreiber: Wiener Netze\nStrom Zählpunkt: " + METER + "\nKundenadresse: PRIVATE-ADRESSE\nIBAN: AT611904300234573201\nPRIVATE-ROHTEXT";
const scripts = ["operator-directory.js", "meter-catalog.js", "invoice-parser.js", "invoice-view.js"].map(name => fs.readFileSync(path.join(__dirname, "../dist/modules", name), "utf8"));
const settle = async () => {for (let i = 0; i < 15; i++) await Promise.resolve();};
const deferred = () => {let resolve, reject;const promise = new Promise((ok, no) => {resolve = ok;reject = no;});return {promise, resolve, reject};};
const picture = () => new File(["synthetic-image-fixture"], "PRIVATE-FILENAME.png", {type:"image/png"});

function page({recognize, capture, initialSetup = null, initialAction, load, save, clear, parse, onPhase} = {}) {
  class Element {
    constructor(tag) {this.tag = tag;this.children = [];this.attributes = {};this.events = {};this.text = "";this.value = "";this.hidden = false;this.disabled = false;this.checked = false;this.files = [];}
    set textContent(value) {this.text = String(value);this.children = [];}
    get textContent() {return this.text + this.children.map(child => child.textContent).join(" ");}
    append(...items) {for (const item of items) {this.children.push(item);item.parent = this;}}
    replaceChildren(...items) {this.text = "";this.children.forEach(item => item.parent = null);this.children = [];this.append(...items);}
    setAttribute(key, value) {this.attributes[key] = String(value);}
    getAttribute(key) {return this.attributes[key] ?? null;}
    addEventListener(event, callback) {(this.events[event] ||= []).push(callback);}
    emit(event) {if (!this.disabled) for (const callback of this.events[event] || []) callback({preventDefault() {}});}
    click() {this.emit("click");}
    focus() {document.activeElement = this;}
    remove() {if (this.parent) this.parent.children = this.parent.children.filter(item => item !== this);this.parent = null;}
  }
  const document = {activeElement:null,createElement:tag => new Element(tag)};
  const context = {document, AbortController, Set, Map, Intl, Date,
    fetch() {assert.fail("The invoice view must not make requests");},
    URL:{createObjectURL() {assert.fail("No invoice preview or image URL is needed");}},
    localStorage:new Proxy({}, {get() {assert.fail("The view must use the injected setup service");}})};
  vm.createContext(context);scripts.forEach(script => vm.runInContext(script, context));
  const container = new Element("main"), saved = [], published = [], recognized = [], captured = [];
  let clearCalls = 0, readCalls = 0, closeCalls = 0, view;
  const service = {
    async saveInvoiceSetup(fields) {saved.push({...fields});return save ? save(fields) : {invoiceSetup:{meterId:fields.meterId,operatorId:fields.operatorId}};},
    async clearInvoiceSetup() {clearCalls++;return clear ? clear() : {invoiceSetup:null};}
  };
  if (load) service.readInvoiceSetup = async () => {readCalls++;return load();};
  const options = {service,initialSetup:load ? undefined : initialSetup,initialAction,onPhase,
    recognize:async (file, args) => {recognized.push({file, ...args});return recognize ? recognize(file, args) : {text:sample,confidence:.85};},
    onSaved:value => published.push(value),onClose:() => {closeCalls++;view.destroy();}};
  if (capture) options.capture = async args => {captured.push(args);return capture(args);};
  if (parse) options.parse = parse;
  view = context.EnergyInvoiceView.mount(container, options);
  const all = () => {const result = [];function walk(el) {result.push(el);el.children.forEach(walk);}walk(container);return result;};
  return {view,document,container,saved,published,recognized,captured,context,
    id:id => all().find(el => el.id === id),text:() => container.textContent,
    select(file = picture()) {const input = all().find(el => el.id === "invoice-file-input");input.files = [file];input.value = "PRIVATE-DEVICE-PATH";input.emit("change");},
    clearCalls:() => clearCalls,readCalls:() => readCalls,closeCalls:() => closeCalls};
}

test("an explicit initial file choice opens the native image picker once and retains confirmation before saving", async () => {
  const p = page({initialAction:"file",capture:async ({mode}) => {assert.equal(mode,"file");return picture();}});
  await settle();
  assert.equal(p.captured.length, 1);
  assert.equal(p.id("invoice-review").hidden, false);
  assert.equal(p.id("invoice-save").disabled, true);
  assert.equal(p.saved.length, 0);
  p.view.destroy();
});

test("recognition renders only proposals and saving requires a new explicit review after edits", async () => {
  const p = page();await settle();
  assert.equal(p.recognized.length, 0);assert.equal(p.saved.length, 0);
  assert.equal(p.id("invoice-camera-input").getAttribute("capture"), "environment");
  assert.equal(p.id("invoice-file-input").accept, "image/jpeg,image/png,image/webp");
  p.select();await settle();
  assert.equal(p.id("invoice-file-input").value, "");
  assert.equal(p.id("invoice-review").hidden, false);
  assert.equal(p.id("invoice-meter").value, METER);
  assert.equal(p.id("invoice-operator").value, "wienernetze");
  assert.equal(p.document.activeElement, p.id("invoice-review-title"));
  assert.doesNotMatch(p.text(), /PRIVATE-|AT611904300234573201/);
  assert.equal(p.saved.length, 0);
  assert.equal(p.id("invoice-save").disabled, true);
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");
  assert.equal(p.id("invoice-save").disabled, false);
  p.id("invoice-meter").emit("input");
  assert.equal(p.id("invoice-confirm").checked, false);
  p.id("invoice-operator").value = "unknown";p.id("invoice-operator").emit("change");
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");
  assert.equal(p.id("invoice-save").disabled, true);
  p.id("invoice-operator").value = "other";p.id("invoice-operator").emit("change");
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");
  p.id("invoice-save").emit("click");await settle();
  assert.deepEqual(p.saved, [{meterId:METER,operatorId:"other",confirmed:true}]);
  assert.equal(p.published.length, 1);
  assert.equal(p.id("invoice-saved").hidden, false);
  assert.match(p.id("invoice-saved-meter").textContent, new RegExp(METER));
  assert.match(p.id("invoice-status").textContent, /noch kein Zähler verbunden/);
  assert.equal(p.id("invoice-meter").value, "");
  p.view.destroy();
});

test("several candidates require a choice and never overwrite an existing setup while scanning", async () => {
  const initialSetup = {meterId:OTHER,operatorId:"netz-noe"};
  const p = page({initialSetup,recognize:async () => ({text:"Strom Zählpunkt: " + METER + "\nStrom Zählpunkt: " + OTHER + "\nNetzbetreiber: Wiener Netze",confidence:.6})});
  await settle();p.select();await settle();
  assert.equal(p.id("invoice-meter").value, "");
  assert.equal(p.id("invoice-meter-candidate").value, "");
  assert.equal(p.id("invoice-meter-candidate").children.length, 3);
  p.id("invoice-meter-candidate").value = METER;p.id("invoice-meter-candidate").emit("change");
  assert.equal(p.id("invoice-meter").value, METER);
  assert.equal(p.id("invoice-confirm").checked, false);
  p.id("invoice-new").emit("click");
  assert.equal(p.id("invoice-review").hidden, true);
  assert.match(p.id("invoice-saved-meter").textContent, new RegExp(OTHER));
  assert.equal(p.saved.length, 0);assert.equal(p.clearCalls(), 0);
  p.view.destroy();
});

test("OCR word gaps stay an unconfirmed proposal and a missing identifier gets one clear recovery hint", async () => {
  const actual = "AT0010001010012345678901234567890";
  const text = "Stromrechnung\nNetzbetreiber: Wiener Netze\nStromzaehlpunkt:\n\n" + actual.slice(0,-4) + " " + actual.slice(-4);
  const p = page({recognize:async () => ({text,confidence:.93})});
  await settle();p.select();await settle();
  assert.equal(p.id("invoice-meter").value, actual);
  assert.equal(p.id("invoice-confirm").checked, false);
  assert.equal(p.id("invoice-save").disabled, true);
  assert.equal(p.saved.length, 0);
  assert.match(p.id("invoice-ambiguities").textContent, /vereinheitlicht/);
  p.view.destroy();
  const missing = page({recognize:async () => ({text:"Netzbetreiber: Wiener Netze",confidence:.93})});
  await settle();missing.select();await settle();
  assert.equal(missing.id("invoice-meter").value, "");
  const hints = missing.id("invoice-ambiguities").children.filter(el => /(?:Strom)?zählpunkt.*(?:nicht|Kein)|Kein.*(?:Strom)?zählpunkt/i.test(el.textContent));
  assert.equal(hints.length, 1);
  assert.match(hints[0].textContent, /schärferes Foto/);
  assert.equal(missing.id("invoice-save").disabled, true);
  assert.equal(missing.saved.length, 0);
  missing.view.destroy();
});

test("recognition status explains missing, single and multiple meter proposals without claiming confirmation", async () => {
  for (const [text, expectedStatus, expectedMeter] of [
    ["", /Stromzählpunkt wurde noch nicht erkannt.*schärferes Foto/, ""],
    ["Netzbetreiber: Wiener Netze", /Stromzählpunkt wurde noch nicht erkannt.*schärferes Foto/, ""],
    [sample, /^Die Vorschläge sind bereit\./, METER],
    ["Strom Zählpunkt: " + METER + "\nStrom Zählpunkt: " + OTHER + "\nNetzbetreiber: Wiener Netze", /Mehrere mögliche Stromzählpunkte erkannt.*Wähle den richtigen/, ""]
  ]) {
    const p = page({recognize:async () => ({text,confidence:.6})});
    await settle();p.select();await settle();
    assert.equal(p.id("invoice-review").hidden, false);
    assert.match(p.id("invoice-status").textContent, expectedStatus);
    assert.match(p.id("invoice-status").textContent, /Es wurde (?:noch )?nichts gespeichert/);
    assert.equal(p.id("invoice-meter").value, expectedMeter);
    assert.equal(p.id("invoice-confirm").checked, false);
    assert.equal(p.id("invoice-save").disabled, true);
    assert.equal(p.saved.length, 0);assert.equal(p.clearCalls(), 0);
    p.view.destroy();
  }
});

test("cancelling recognition invalidates late replies and allows a fresh image", async () => {
  const pending = deferred();let attempts = 0;
  const p = page({recognize:async () => ++attempts === 1 ? pending.promise : {text:sample,confidence:.9}});
  await settle();p.select();await settle();
  assert.equal(p.id("invoice-recognizing").hidden, false);
  p.id("invoice-cancel").emit("click");
  assert.equal(p.recognized[0].signal.aborted, true);
  assert.equal(p.id("invoice-choose").hidden, false);
  p.select();await settle();
  pending.resolve({text:"Strom Zählpunkt: " + OTHER,confidence:.9});await settle();
  assert.equal(p.id("invoice-meter").value, METER);
  assert.equal(p.saved.length, 0);
  p.view.destroy();
});

test("native capture is explicit and destroying the view ignores a late image", async () => {
  const pending = deferred();const p = page({capture:() => pending.promise});
  await settle();assert.equal(p.captured.length, 0);
  p.id("invoice-capture").emit("click");await settle();
  assert.equal(p.captured[0].mode, "camera");
  p.view.destroy();
  assert.equal(p.captured[0].signal.aborted, true);
  pending.resolve(picture());await settle();
  assert.equal(p.recognized.length, 0);assert.equal(p.saved.length, 0);assert.equal(p.text(), "");
});

test("unsupported images and internal errors never expose raw data or claim a save", async () => {
  const p = page({recognize:async () => {throw Error("PRIVATE-ENGINE-DETAIL");}});
  await settle();
  p.select(new File(["wrong"], "private.svg", {type:"image/svg+xml"}));await settle();
  assert.equal(p.recognized.length, 0);
  p.select({type:"image/png",size:21*1024*1024});await settle();
  assert.equal(p.recognized.length, 0);
  p.select();await settle();
  assert.doesNotMatch(p.text(), /PRIVATE-|private.svg/);
  assert.equal(p.id("invoice-choose").hidden, false);
  assert.equal(p.saved.length, 0);p.view.destroy();
  const failed = page({save:async () => {throw Error("PRIVATE-STORAGE-DETAIL");}});
  await settle();failed.select();await settle();
  failed.id("invoice-confirm").checked = true;failed.id("invoice-confirm").emit("change");failed.id("invoice-save").emit("click");await settle();
  assert.match(failed.id("invoice-status").textContent, /nicht bestätigt/);
  assert.equal(failed.id("invoice-confirm").checked, false);
  assert.equal(failed.id("invoice-review").hidden, false);
  assert.equal(failed.published.length, 0);
  assert.doesNotMatch(failed.text(), /PRIVATE-/);failed.view.destroy();
});

test("deleting setup needs confirmation and only acknowledges the service result", async () => {
  const p = page({initialSetup:{version:1,meterId:METER,operatorId:"wienernetze"}});
  await settle();p.id("invoice-clear").emit("click");
  assert.equal(p.id("invoice-clear-confirmation").hidden, false);
  p.id("invoice-keep").emit("click");assert.equal(p.clearCalls(), 0);
  p.id("invoice-clear").emit("click");p.id("invoice-confirm-clear").emit("click");await settle();
  assert.equal(p.clearCalls(), 1);assert.equal(p.id("invoice-saved").hidden, true);
  assert.equal(p.id("invoice-meter").value, "");assert.equal(p.saved.length, 0);
  assert.equal(p.published.length, 1);p.view.destroy();
});

test("a failed read blocks replacement and a destroyed save cannot repaint or publish", async () => {
  const unreadable = page({load:async () => {throw Error("PRIVATE-READ");}});await settle();
  assert.equal(unreadable.readCalls(), 1);assert.equal(unreadable.id("invoice-choose").hidden, true);
  assert.doesNotMatch(unreadable.text(), /PRIVATE-/);unreadable.view.destroy();
  const pending = deferred();const p = page({save:() => pending.promise});await settle();p.select();await settle();
  p.id("invoice-confirm").checked = true;p.id("invoice-confirm").emit("change");p.id("invoice-save").emit("click");await settle();
  assert.equal(p.id("invoice-back").disabled, true);
  p.view.destroy();pending.resolve({invoiceSetup:{meterId:METER,operatorId:"wienernetze"}});await settle();
  assert.equal(p.saved.length, 1, "A confirmed in-flight write is not falsely represented as rolled back");
  assert.equal(p.published.length, 0);assert.equal(p.text(), "");
});


test("phase notifications expose only labels and never replace explicit invoice confirmation", async () => {
  const phases=[];const p=page({onPhase:phase=>{phases.push(phase);if(phase==="review")throw Error("PRIVATE-CALLBACK");}});
  await settle();p.select();await settle();
  assert.ok(phases.includes("recognizing"));assert.ok(phases.includes("review"));
  assert.ok(phases.every(value=>typeof value==="string"&&["ready","loading","capturing","recognizing","review","saving","saved","clearing","blocked"].includes(value)));
  assert.equal(p.id("invoice-save").disabled,true);assert.equal(p.saved.length,0);assert.doesNotMatch(p.text(),/PRIVATE-CALLBACK/);
  const reviews=phases.filter(value=>value==="review").length;p.id("invoice-meter").emit("input");assert.equal(phases.filter(value=>value==="review").length,reviews);
  p.id("invoice-confirm").checked=true;p.id("invoice-confirm").emit("change");p.id("invoice-save").emit("click");await settle();
  assert.equal(p.saved.length,1);assert.ok(phases.includes("saving"));assert.ok(phases.includes("saved"));p.view.destroy();
});

test("a destroyed invoice view never notifies a late recognition phase", async () => {
  const pending=deferred(),phases=[];const p=page({recognize:()=>pending.promise,onPhase:phase=>phases.push(phase)});await settle();p.select();await settle();p.view.destroy();const before=[...phases];pending.resolve({text:sample,confidence:.9});await settle();
  assert.deepEqual(phases,before);assert.equal(p.saved.length,0);
});
