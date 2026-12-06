const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require("node:path").join(__dirname, "../android/web/invoice-platform.js"), "utf8");
function clock() {
  let now = 0, sequence = 0;
  const timers = new Map();
  return {
    setTimeout(callback, delay) {
      assert.equal(typeof callback, "function");assert.ok(Number.isFinite(delay) && delay >= 0);
      const id = ++sequence;timers.set(id, {at:now + delay, callback});return id;
    },
    clearTimeout(id) {timers.delete(id);},
    advance(delay) {
      assert.ok(Number.isFinite(delay) && delay >= 0);
      const target = now + delay;
      while (true) {
        const next = [...timers].filter(([, timer]) => timer.at <= target).sort((a,b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        now = next[1].at;timers.delete(next[0]);next[1].callback();
      }
      now = target;
    },
    get active() {return timers.size;},
    get callbacks() {return [...timers.values()].map(timer => timer.callback);}
  };
}
function fixture({time} = {}) {
  const listeners = new Map(), requests = [], cancellations = [], storage = [];
  let serial = 0, saved = null;
  const context = vm.createContext({File, Uint8Array, atob,
    setTimeout:time ? time.setTimeout : setTimeout, clearTimeout:time ? time.clearTimeout : clearTimeout,
    crypto: {getRandomValues(value) {value.fill(++serial);return value;}},
    addEventListener(name, fn) {if (!listeners.has(name)) listeners.set(name, new Set());listeners.get(name).add(fn);},
    removeEventListener(name, fn) {listeners.get(name)?.delete(fn);},
    InvoiceHost: {requestImage(mode, id) {requests.push({mode, id});},
      requestMeterImage(mode, id) {requests.push({mode, id, purpose:"meter"});}, cancelImage(id) {cancellations.push(id);}},
    InvoiceSetupHost: {read() {storage.push("read");return JSON.stringify({ok:true,value:saved});},
      save(value) {storage.push("save");saved=value;return '{"ok":true}';}, clear() {storage.push("clear");saved=null;return '{"ok":true}';}},
    fetch() {assert.fail("Network access forbidden");},
    localStorage: new Proxy({}, {get() {assert.fail("Legacy/browser storage forbidden");}}),
    EnergyAndroidHost: new Proxy({}, {get() {assert.fail("Legacy native bridge forbidden");}})
  });
  vm.runInContext(source, context);
  return {api:context.EnergyInvoicePlatform, context, requests, cancellations, storage,
    emit(name, detail) {for (const fn of [...(listeners.get(name)||[])]) fn({detail});}, count(name) {return listeners.get(name)?.size || 0;}};
}
test("the invoice adapter reads nothing until requested and saves only explicitly confirmed minimal setup", async () => {
  const f = fixture(), meterId = "AT12345678901ABCDEFGHIJKLMNOPQRST";
  assert.deepEqual(f.storage, []);
  assert.equal(await f.api.readSetup(), null);
  await assert.rejects(f.api.saveSetup({meterId,operatorId:"wienernetze",confirmed:false}));
  await assert.rejects(f.api.saveSetup({meterId,operatorId:"wienernetze",confirmed:true,photo:"secret"}));
  assert.deepEqual(f.storage, ["read"]);
  const setup = await f.api.saveSetup({meterId,operatorId:"wienernetze",confirmed:true});
  assert.equal(setup.version, 1); assert.equal(Object.keys(setup).length, 3);
  assert.equal((await f.api.readSetup()).meterId, meterId);
  assert.equal(await f.api.clearSetup(), null); assert.equal(await f.api.readSetup(), null);
});

test("backup setup replacement rejects changed-and-restored targets and cancelled confirmations",async()=>{
  const f=fixture(),meterId="AT12345678901ABCDEFGHIJKLMNOPQRST",value={version:1,meterId,operatorId:"wienernetze"};
  const start=await f.api.snapshotSetup();
  await f.api.saveSetup({meterId,operatorId:"wienernetze",confirmed:true});await f.api.clearSetup();
  const guard={expectedRevision:start.revision,expectedText:JSON.stringify(start.data),isActive:()=>true};
  await assert.rejects(f.api.restoreSetup(value,guard),{code:"backup-target-changed"});
  const fresh=await f.api.snapshotSetup(),current={expectedRevision:fresh.revision,expectedText:JSON.stringify(fresh.data),isActive:()=>true};
  const controller=new AbortController();controller.abort();
  await assert.rejects(f.api.restoreSetup(value,{...current,signal:controller.signal}),{code:"backup-cancelled"});
  await assert.rejects(f.api.restoreSetup(value,{...current,isActive:()=>false}),{code:"backup-cancelled"});
  assert.equal(await f.api.readSetup(),null);
  await f.api.restoreSetup(value,current);assert.equal((await f.api.readSetup()).meterId,meterId);
  await assert.rejects(f.api.restoreSetup(value,current),{code:"backup-target-changed"});
  assert.equal(f.storage.filter(x=>x==="save").length,2);
});
test("a native image result becomes a bounded JPEG File only for the current random request", async () => {
  const f = fixture(), pending = f.api.capture({mode:"camera"});
  assert.equal(f.requests.length, 1); assert.match(f.requests[0].id, /^[a-f0-9]{32}$/);
  f.emit("eaa-invoice-image", {requestId:"bad",status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal(f.count("eaa-invoice-image"), 1);
  f.emit("eaa-invoice-image", {requestId:f.requests[0].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  const file = await pending; assert.equal(file.type,"image/jpeg"); assert.equal(file.name,"rechnung.jpg");assert.equal(file.size,5);
  assert.equal(f.count("eaa-invoice-image"), 0);assert.deepEqual(f.storage, []);
});

test("meter capture uses its fixed native purpose and never falls back to invoice wording", async () => {
  const f = fixture(), pending = f.api.capture({mode:"camera",purpose:"meter"});
  assert.equal(f.requests.length,1);assert.equal(f.requests[0].purpose,"meter");assert.equal(f.requests[0].mode,"camera");
  f.emit("eaa-invoice-image",{requestId:f.requests[0].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  const file=await pending;assert.equal(file.name,"zaehler.jpg");assert.equal(file.type,"image/jpeg");
  assert.deepEqual(f.storage,[]);
  for (const purpose of ["online","https://evil.invalid/","<b>meter</b>",null]) {
    await assert.rejects(f.api.capture({purpose}),{code:"image-unavailable"});
  }
  assert.equal(f.requests.length,1);
  delete f.context.InvoiceHost.requestMeterImage;
  await assert.rejects(f.api.capture({purpose:"meter"}),{code:"image-unavailable"});
  assert.equal(f.requests.length,1);
});

test("cancelled meter captures cannot replace the next invoice result", async () => {
  const f=fixture(),controller=new AbortController();
  const meter=f.api.capture({purpose:"meter",mode:"file",signal:controller.signal});
  controller.abort();assert.equal(await meter,null);assert.equal(f.cancellations.length,1);
  const invoice=f.api.capture();
  f.emit("eaa-invoice-image",{requestId:f.requests[0].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal(f.count("eaa-invoice-image"),1);
  f.emit("eaa-invoice-image",{requestId:f.requests[1].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal((await invoice).name,"rechnung.jpg");assert.equal(f.requests[1].purpose,undefined);
});
test("abort and pagehide cancel native work and ignore late images", async () => {
  const f = fixture(), controller = new AbortController();
  const first = f.api.capture({mode:"file",signal:controller.signal});
  await assert.rejects(f.api.capture({mode:"file"}), /nicht abgeschlossen/);
  controller.abort(); assert.equal(await first,null); assert.equal(f.cancellations.length,1);
  const second = f.api.capture({mode:"file"});
  f.emit("eaa-invoice-image", {requestId:f.requests[0].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal(f.count("eaa-invoice-image"),1);
  f.emit("pagehide"); assert.equal(await second,null); assert.equal(f.cancellations.length,2);
  assert.equal(f.count("eaa-invoice-image"),0);
});
test("bad MIME, oversized image, malformed storage and native errors remain bounded and sanitized", async () => {
  for (const dataURL of ["data:image/svg+xml;base64,/9j//9k=", "file:///private/household", "data:image/jpeg;base64,AAAA", "a".repeat(5_592_433)]) {
    const f = fixture(), pending = f.api.capture({mode:"file"});
    f.emit("eaa-invoice-image", {requestId:f.requests[0].id,status:"ok",dataURL});
    await assert.rejects(pending, error => error.code === "image-unavailable");
  }
  const f = fixture(); f.context.InvoiceSetupHost.read = () => '{"ok":true,"value":"private-path"}';
  await assert.rejects(f.api.readSetup(), error => !error.message.includes("private-path"));
  const pending = f.api.capture({mode:"camera"});
  f.emit("eaa-invoice-image", {requestId:f.requests[0].id,status:"error",privateDetail:"secret"});
  await assert.rejects(pending, error => error.code === "image-unavailable" && !error.message.includes("secret"));
});

test("human selection may take longer than two minutes before bounded processing starts", async () => {
  const time=clock(), f=fixture({time});
  let settled=false;
  const pending=f.api.capture({mode:"file"});pending.then(()=>{settled=true;},()=>{settled=true;});
  assert.equal(time.active,0);
  time.advance(10*60*1000);await Promise.resolve();
  assert.equal(settled,false);assert.deepEqual(f.cancellations,[]);assert.deepEqual(f.storage,[]);
  f.emit("eaa-invoice-image",{requestId:f.requests[0].id,status:"processing"});
  assert.equal(time.active,1);
  time.advance(119999);await Promise.resolve();assert.equal(settled,false);
  f.emit("eaa-invoice-image",{requestId:f.requests[0].id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal((await pending).name,"rechnung.jpg");assert.equal(time.active,0);assert.deepEqual(f.cancellations,[]);
});

test("a repeated processing signal cannot postpone the first active read deadline", async () => {
  const time=clock(), f=fixture({time}), pending=f.api.capture({mode:"file"});
  const rejected=assert.rejects(pending,{code:"image-unavailable"});
  const id=f.requests[0].id;
  f.emit("eaa-invoice-image",{requestId:id,status:"processing"});
  time.advance(119999);
  f.emit("eaa-invoice-image",{requestId:id,status:"processing"});
  assert.equal(time.active,1);
  time.advance(1);await rejected;
  assert.deepEqual(f.cancellations,[id]);assert.equal(f.count("eaa-invoice-image"),0);assert.equal(time.active,0);
  assert.deepEqual(f.storage,[]);
});

test("stale processing and queued timeout callbacks do not affect a newer selection", async () => {
  const time=clock(), f=fixture({time}), controller=new AbortController();
  const first=f.api.capture({mode:"file",signal:controller.signal}), oldId=f.requests[0].id;
  f.emit("eaa-invoice-image",{requestId:oldId,status:"processing"});
  const oldTimeout=time.callbacks[0];
  controller.abort();assert.equal(await first,null);assert.equal(time.active,0);
  let settled=false;
  const second=f.api.capture({mode:"file"}), newId=f.requests[1].id;second.then(()=>{settled=true;},()=>{settled=true;});
  oldTimeout();
  f.emit("eaa-invoice-image",{requestId:oldId,status:"processing"});
  f.emit("eaa-invoice-image",{requestId:oldId,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal(time.active,0);time.advance(10*60*1000);await Promise.resolve();
  assert.equal(settled,false);assert.deepEqual(f.cancellations,[oldId]);
  f.emit("eaa-invoice-image",{requestId:newId,status:"processing"});
  f.emit("eaa-invoice-image",{requestId:newId,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal((await second).name,"rechnung.jpg");assert.equal(time.active,0);assert.equal(f.count("eaa-invoice-image"),0);
});

test("abort during active processing clears its timer and later events cannot resurrect it", async () => {
  const time=clock(), f=fixture({time}), controller=new AbortController();
  const pending=f.api.capture({mode:"file",signal:controller.signal}), id=f.requests[0].id;
  f.emit("eaa-invoice-image",{requestId:id,status:"processing"});assert.equal(time.active,1);
  controller.abort();assert.equal(await pending,null);assert.equal(time.active,0);
  f.emit("eaa-invoice-image",{requestId:id,status:"processing"});
  time.advance(120000);assert.equal(time.active,0);assert.deepEqual(f.cancellations,[id]);
  assert.equal(f.count("eaa-invoice-image"),0);assert.deepEqual(f.storage,[]);
});

test("pagehide cancels an indefinitely waiting human selection without opening storage", async () => {
  const time=clock(), f=fixture({time}), pending=f.api.capture({mode:"file"}), id=f.requests[0].id;
  time.advance(24*60*60*1000);assert.equal(time.active,0);
  f.emit("pagehide");assert.equal(await pending,null);assert.deepEqual(f.cancellations,[id]);
  assert.equal(f.count("eaa-invoice-image"),0);assert.deepEqual(f.storage,[]);
});

test("malformed current processing phases fail closed without starting an extendable timer", async () => {
  for (const extra of [{dataURL:"data:image/jpeg;base64,/9j//9k="},{phase:"waiting"},{privateDetail:"not-for-diagnostics"}]) {
    const time=clock(), f=fixture({time}), pending=f.api.capture({mode:"file"}), id=f.requests[0].id;
    const rejected=assert.rejects(pending,error=>error.code==="image-unavailable"&&!error.message.includes("not-for-diagnostics"));
    f.emit("eaa-invoice-image",{requestId:id,status:"processing",...extra});
    await rejected;assert.equal(time.active,0);assert.deepEqual(f.cancellations,[id]);assert.deepEqual(f.storage,[]);
  }
  const time=clock(), f=fixture({time}), pending=f.api.capture({mode:"file"}), id=f.requests[0].id;
  const rejected=assert.rejects(pending,{code:"image-unavailable"});
  const detail={requestId:id};Object.defineProperty(detail,"status",{enumerable:true,get(){assert.fail("Phase accessor must not execute");}});
  f.emit("eaa-invoice-image",detail);await rejected;assert.equal(time.active,0);assert.deepEqual(f.cancellations,[id]);
});

test("invalid abort signals reject before acquiring any capture state and the next capture succeeds", async () => {
  const getterFailure={};Object.defineProperty(getterFailure,"aborted",{get(){throw Error("private-signal-diagnostic");}});
  for (const signal of [{},false,[],{aborted:false},{aborted:"false",addEventListener(){},removeEventListener(){}},getterFailure]) {
    const time=clock(), f=fixture({time});
    await assert.rejects(f.api.capture({mode:"file",signal}),error=>error.code==="image-unavailable"&&!error.message.includes("private-signal"));
    assert.equal(f.count("eaa-invoice-image"),0);assert.equal(time.active,0);assert.deepEqual(f.requests,[]);assert.deepEqual(f.cancellations,[]);
    const next=f.api.capture({mode:"file"}),id=f.requests[0].id;
    f.emit("eaa-invoice-image",{requestId:id,status:"processing"});
    f.emit("eaa-invoice-image",{requestId:id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
    assert.equal((await next).name,"rechnung.jpg");assert.equal(f.count("eaa-invoice-image"),0);assert.equal(time.active,0);assert.deepEqual(f.storage,[]);
  }
  const f=fixture(),controller=new AbortController();controller.abort();
  assert.equal(await f.api.capture({signal:controller.signal}),null);assert.deepEqual(f.requests,[]);assert.equal(f.count("eaa-invoice-image"),0);
});

test("throwing signal registration and cleanup hooks cannot poison the next capture", async () => {
  for (const removeThrows of [false,true]) {
    const time=clock(), f=fixture({time}), callbacks=new Set();
    const signal={aborted:false,
      addEventListener(name,fn){assert.equal(name,"abort");callbacks.add(fn);throw Error("private-add-diagnostic");},
      removeEventListener(name,fn){assert.equal(name,"abort");if(removeThrows)throw Error("private-remove-diagnostic");callbacks.delete(fn);}};
    await assert.rejects(f.api.capture({mode:"file",signal}),error=>error.code==="image-unavailable"&&!error.message.includes("private-"));
    assert.equal(f.count("eaa-invoice-image"),0);assert.equal(time.active,0);assert.deepEqual(f.requests,[]);assert.deepEqual(f.cancellations,[]);
    assert.equal(callbacks.size,removeThrows?1:0);
    const next=f.api.capture({mode:"file"}),id=f.requests[0].id;
    for (const callback of callbacks) callback();
    assert.equal(f.count("eaa-invoice-image"),1);assert.deepEqual(f.cancellations,[]);
    f.emit("eaa-invoice-image",{requestId:id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
    assert.equal((await next).name,"rechnung.jpg");assert.equal(f.count("eaa-invoice-image"),0);assert.deepEqual(f.storage,[]);
  }
});

test("a throwing signal removal hook cannot interrupt success cleanup or cancel a later request", async () => {
  const time=clock(), f=fixture({time});let retainedCallback;
  const signal={aborted:false,addEventListener(name,fn){assert.equal(name,"abort");retainedCallback=fn;},removeEventListener(){throw Error("private-remove-diagnostic");}};
  const first=f.api.capture({mode:"file",signal}),oldId=f.requests[0].id;
  f.emit("eaa-invoice-image",{requestId:oldId,status:"processing"});assert.equal(time.active,1);
  f.emit("eaa-invoice-image",{requestId:oldId,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal((await first).name,"rechnung.jpg");assert.equal(time.active,0);assert.equal(f.count("eaa-invoice-image"),0);
  const second=f.api.capture({mode:"file"}),id=f.requests[1].id;
  retainedCallback();f.emit("eaa-invoice-image",{requestId:oldId,status:"processing"});
  assert.equal(time.active,0);assert.equal(f.count("eaa-invoice-image"),1);assert.deepEqual(f.cancellations,[]);
  f.emit("eaa-invoice-image",{requestId:id,status:"ok",dataURL:"data:image/jpeg;base64,/9j//9k="});
  assert.equal((await second).name,"rechnung.jpg");assert.equal(f.count("eaa-invoice-image"),0);assert.deepEqual(f.storage,[]);
});
