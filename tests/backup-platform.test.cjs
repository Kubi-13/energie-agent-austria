const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const {webcrypto} = require("node:crypto");
const source = fs.readFileSync(path.join(__dirname,"../android/web/backup-platform.js"),"utf8");
const cryptoSource = fs.readFileSync(path.join(__dirname,"../dist/modules/backup-crypto.js"),"utf8");
const fixtureEnvelope = () => "EAA-BACKUP-1:" + JSON.stringify({format:"EAA-BACKUP",version:1,kdf:"HKDF-SHA256",cipher:"AES-256-GCM",salt:"A".repeat(43),iv:"A".repeat(16),data:"A".repeat(22)});
function fixture() {
  const listeners = new Map(), requests = [], cancellations = [], timers = new Map();
  let timerId = 0;
  const context = vm.createContext({Uint8Array,DOMException,TextEncoder,TextDecoder,atob,btoa,
    crypto:webcrypto,
    setTimeout(fn) {timers.set(++timerId,fn);return timerId;}, clearTimeout(id) {timers.delete(id);},
    addEventListener(name,fn) {if (!listeners.has(name)) listeners.set(name,new Set());listeners.get(name).add(fn);},
    removeEventListener(name,fn) {listeners.get(name)?.delete(fn);},
    BackupHost:{open(id) {requests.push({mode:"open",id});},save(text,id) {requests.push({mode:"save",id,text});},cancel(id) {cancellations.push(id);}},
    fetch() {assert.fail("Network forbidden");},
    localStorage:new Proxy({}, {get(){assert.fail("Old/browser profile forbidden");}}),
    EnergyAndroidHost:new Proxy({}, {get(){assert.fail("Native old profile forbidden");}}),
    InvoiceSetupHost:new Proxy({}, {get(){assert.fail("Invoice profile inaccessible to file port");}})
  });
  vm.runInContext(source,context);
  return {api:context.EnergyBackupPlatform.files,context,requests,cancellations,timers,
    emit(name,detail) {for (const fn of [...(listeners.get(name)||[])]) fn({detail});},
    answer(detail) {this.emit("eaa-backup-file",{requestId:requests.at(-1).id,...detail});},
    count(name) {return listeners.get(name)?.size || 0;}};
}
const safeFailure = error => error.code === "backup-file-unavailable" && !error.message.includes("private-secret");

test("encrypted file adapter initializes without opening files or accessing any household", async () => {
  const f=fixture();assert.deepEqual(f.requests,[]);assert.equal(f.count("eaa-backup-file"),0);
  assert.deepEqual(Object.keys(f.api),["maxFileBytes","maxPlaintextBytes","open","save"]);assert.ok(Object.isFrozen(f.api));
  assert.equal(f.api.maxFileBytes,8*1024*1024);assert.ok(f.api.maxPlaintextBytes<6*1024*1024);
  const waiting=f.api.open();assert.equal(f.requests.length,1);assert.match(f.requests[0].id,/^[a-f0-9]{32}$/);
  f.emit("eaa-backup-file",{requestId:"0".repeat(32),status:"ok",text:fixtureEnvelope()});
  assert.equal(f.count("eaa-backup-file"),1);
  f.answer({status:"ok",text:fixtureEnvelope()});assert.equal(await waiting,fixtureEnvelope());
  assert.equal(f.timers.size,0);assert.equal(f.count("eaa-backup-file"),0);
});

test("saving transports ciphertext only and success waits for matching native acknowledgement", async () => {
  const f=fixture(), text=fixtureEnvelope(), waiting=f.api.save(text);let done=false;
  waiting.then(()=>{done=true;});await Promise.resolve();assert.equal(done,false);
  assert.equal(f.requests[0].text,text);assert.equal(f.requests[0].mode,"save");
  f.answer({status:"ok"});assert.equal((await waiting).saved,true);assert.equal(f.count("eaa-backup-file"),0);
});

test("a genuine fresh crypto envelope crosses both file directions without mutation", async () => {
  const f=fixture();vm.runInContext(cryptoSource,f.context);
  const code=await f.context.EnergyBackupCrypto.createCode();
  const text=await f.context.EnergyBackupCrypto.seal('{"invented":"Gerätewechsel"}',code);
  const save=f.api.save(text);assert.equal(f.requests.at(-1).text,text);f.answer({status:"ok"});await save;
  const open=f.api.open();f.answer({status:"ok",text});const reopened=await open;
  assert.equal(await f.context.EnergyBackupCrypto.open(reopened,code),'{"invented":"Gerätewechsel"}');
});

test("plaintext, unknown headers, duplicate fields and oversized files cannot reach native save", async () => {
  const good=fixtureEnvelope();
  for (const invalid of [null, "", '{"meterId":"private-secret"}', "private-secret", good+"\n", good.replace("1:","2:"),
      good.replace('"version":1','"version":2'),good.replace('"version":1','"version":1,"version":1'),
      good.replace('"data":"'+'A'.repeat(22),'"data":"'+'A'.repeat(21)+'B'),
      good.replace('"data":"'+'A'.repeat(22),'"data":"'+'A'.repeat(25)),
      good.replace(/}$/,',"code":"private-secret"}'),"EAA-BACKUP-1:"+"A".repeat(5*1024*1024)]) {
    const f=fixture();await assert.rejects(f.api.save(invalid),safeFailure);assert.equal(f.requests.length,0);
    const open=f.api.open();f.answer({status:"ok",text:invalid});await assert.rejects(open,safeFailure);
  }
});

test("native cancellation resolves explicitly and permits a fresh request", async () => {
  const f=fixture(), open=f.api.open();f.answer({status:"cancelled"});assert.equal(await open,null);
  const save=f.api.save(fixtureEnvelope());f.answer({status:"cancelled"});
  const result=await save;assert.equal(result.saved,false);assert.equal(result.cancelled,true);assert.equal(f.timers.size,0);
});

test("abort, pagehide and timeout cancel native work; stale replies cannot complete next operation", async () => {
  const f=fixture(), controller=new AbortController();
  const first=f.api.open({signal:controller.signal});const firstId=f.requests[0].id;
  await assert.rejects(f.api.save(fixtureEnvelope()),safeFailure);
  controller.abort();await assert.rejects(first,{name:"AbortError"});assert.equal(f.cancellations[0],firstId);
  const second=f.api.open();f.emit("eaa-backup-file",{requestId:firstId,status:"ok",text:fixtureEnvelope()});
  assert.equal(f.count("eaa-backup-file"),1);f.emit("pagehide");await assert.rejects(second,{name:"AbortError"});
  const third=f.api.save(fixtureEnvelope());[...f.timers.values()][0]();await assert.rejects(third,{name:"AbortError"});
  assert.equal(f.cancellations.length,3);assert.equal(f.count("eaa-backup-file"),0);assert.equal(f.timers.size,0);
  await assert.rejects(f.api.open({signal:controller.signal}),{name:"AbortError"});assert.equal(f.requests.length,3);
});

test("native failures, extra fields and malformed replies fail closed without diagnostics", async () => {
  for (const reply of [{status:"error"},{status:"ok",privateDetail:"private-secret"},{status:"unknown"},{status:"ok",text:fixtureEnvelope()}]) {
    const f=fixture(), save=f.api.save(fixtureEnvelope());f.answer(reply);await assert.rejects(save,safeFailure);
  }
  const f=fixture();f.context.BackupHost.open=()=>{throw new Error("private-secret");};
  await assert.rejects(f.api.open(),safeFailure);assert.equal(f.timers.size,0);assert.equal(f.count("eaa-backup-file"),0);
  delete f.context.BackupHost;await assert.rejects(f.api.open(),safeFailure);
});

test("repeated cancellation leaves no stale listeners, timers or pending native request", async () => {
  const f=fixture();
  for (let index=0;index<300;index++) {
    const waiting=index%2?f.api.save(fixtureEnvelope()):f.api.open();f.answer({status:"cancelled"});await waiting;
    assert.equal(f.count("eaa-backup-file"),0);assert.equal(f.timers.size,0);
  }
  assert.equal(new Set(f.requests.map(item=>item.id)).size,300);
});

test("Android rejects a maximum-format-size handoff before JSON parsing and permits retry",async()=>{
  const f=fixture(),large="EAA-BACKUP-1:"+"A".repeat(32*1024*1024);
  vm.runInContext('globalThis.parseCalls=0;const actualParse=JSON.parse;JSON.parse=(...args)=>{parseCalls++;return actualParse(...args);};',f.context);
  const resource=error=>error.code==="backup-resource-limit"&&!error.message.includes("PRIVATE");
  await assert.rejects(f.api.save(large),resource);assert.equal(f.requests.length,0);assert.equal(f.context.parseCalls,0);
  const open=f.api.open();f.answer({status:"ok",text:large});await assert.rejects(open,resource);
  assert.equal(f.context.parseCalls,0);assert.equal(f.count("eaa-backup-file"),0);assert.equal(f.timers.size,0);
  const retry=f.api.open();f.answer({status:"ok",text:fixtureEnvelope()});assert.equal(await retry,fixtureEnvelope());
  assert.equal(f.context.parseCalls,1);
});

test("native resource admission failure is actionable, drops state and allows a smaller file",async()=>{
  const f=fixture();const first=f.api.open();f.answer({status:"resource-limit"});
  await assert.rejects(first,error=>error.code==="backup-resource-limit"&&/lokalen Browser am Computer/.test(error.message));
  assert.equal(f.count("eaa-backup-file"),0);assert.equal(f.timers.size,0);
  const again=f.api.open();f.answer({status:"ok",text:fixtureEnvelope()});assert.equal(await again,fixtureEnvelope());
});

test("ordinary two-MiB photo-like ciphertext remains byte-identical across the Android file port",async()=>{
  const f=fixture(),medium=fixtureEnvelope().replace('"data":"'+'A'.repeat(22),'"data":"'+'A'.repeat(2*1024*1024));
  const write=f.api.save(medium);assert.equal(f.requests.at(-1).text,medium);f.answer({status:"ok"});await write;
  const open=f.api.open();f.answer({status:"ok",text:medium});assert.equal(await open,medium);
});
