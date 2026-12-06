const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const {webcrypto} = require("node:crypto");

class Element {
  constructor(tag, text = "") {this.tag = tag; this.textContent = text; this.children = []; this.events = {};}
  append(...children) {this.children.push(...children);}
  replaceChildren(...children) {this.children = children;}
  addEventListener(name, fn) {this.events[name] = fn;}
  setAttribute(name, value) {this[name] = value;}
  querySelectorAll(selector) {
    return this.children.flatMap(el => [ ...(selector === el.tag || selector === "#" + el.id ? [el] : []), ...el.querySelectorAll(selector)]);
  }
  querySelector(selector) {return this.querySelectorAll(selector)[0];}
}
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise(done=>{resolve=done;});
  return {resolve,promise};
}
function fixture({text = null, mode="exclusive", supported=true, url="https://localhost/day.html?view=api"} = {}) {
  const events = {}, windowEvents = {}, views = [], apiViews = [], backupViews = [], enrollments = [], unlocks = [], writes = [], sessions = [], ciphertext = new Map(), inspected = [];
  const ui = new Element("main"), pending = {};
  let raw = text, seen, accessible = mode === "exclusive", reads = 0;
  const storage = {
    read() {if (!accessible) throw Error("unavailable"); reads++; seen = raw; return raw;},
    write(next) {if (!accessible || seen !== raw || pending.failWrite) throw Error("unavailable"); raw = seen = next; writes.push(next);},
    changed() {return seen !== raw;},
    remove() {raw = seen = null;}
  };
  let serial = 0;
  function session() {
    const s = {closed:false, close() {this.closed=true;}, async seal(value) {
      if(pending.seal)await pending.seal.promise;
      if(s.closed)throw Error("released");
      if(pending.unsealedResult)return value;
      const opaque = "EAA-PASSKEY-test-" + (++serial);
      ciphertext.set(opaque,value);return opaque;
    }};
    sessions.push(s);return s;
  }
  const vault = {
    supported:()=>supported, isEnvelope:t=>typeof t==="string" && t.startsWith("EAA-PASSKEY-"),
    async enroll(value,options) {
      enrollments.push({value,options});
      if(pending.failEnroll)throw Error("PRF unsupported");
      const current=session(); if(pending.enroll)await pending.enroll.promise;
      return {session:current,envelope:await current.seal(value)};
    },
    async unlock(token) {
      unlocks.push(token);
      if(!ciphertext.has(token))throw Error("invalid");
      return {session:session(),profileText:ciphertext.get(token)};
    }
  };
  const doc = {visibilityState:"visible",createElement:tag=>new Element(tag),
    addEventListener(name,fn){events[name]=fn;},removeEventListener(name){delete events[name];}};
  const ctx = {URL, AbortController, Date, Intl, crypto:webcrypto, EnergyPasskeyVault:vault, document:doc, location:{href:url},
    addEventListener(name,fn){windowEvents[name]=fn;}, removeEventListener(name){delete windowEvents[name];},
    EnergyLocalView:{mount(target,opts){const view={...opts,destroy(){this.destroyed=true;}};views.push(view);return view;}},
    EnergyBackupCrypto:{supported:()=>true},
    EnergyBackupView:{mount(target,opts){const view={...opts,destroy(){this.destroyed=true;}};backupViews.push(view);return view;}},
    EnergyDayClient:{create(){throw Error("provider accessed");}},
    EnergyDayView:{mount(target,opts){apiViews.push(opts);return {destroy(){}};}}};
  vm.createContext(ctx);
  for(const name of ["source-registry","operator-directory","day-analysis","comfort-analysis","local-store","local-service","backup-data","backup-port","passkey-gate"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../dist/modules/"+name+".js"),"utf8"),ctx);
  }
  const localStore=ctx.EnergyLocalStore;
  ctx.EnergyLocalStore={...localStore,normalize(value,...args){inspected.push(value?.contract?.supplier);return localStore.normalize(value,...args);}};
  const gate=ctx.EnergyPasskeyGate.mount(ui,{storageAdapter:storage,mode});
  function find(id){return ui.querySelector("#passkey-"+id);}
  function click(id){const el=find(id);assert.ok(el,id);el.events.click();}
  return {ctx,raw:()=>raw,replace:t=>{raw=t;},reads:()=>reads,writes,gate,find,click,views,apiViews,backupViews,enrollments,unlocks,
    events,windowEvents,pending,doc,sessions,ciphertext,inspected,ui,block(){accessible=false;}};
}

test("unavailable lease offers only isolated choices, and a temporary household cannot persist or call providers", async () => {
  const f=fixture({mode:"unavailable",text:"personal"});
  assert.equal(f.reads(),0);
  assert.equal(f.find("legacy"),undefined);assert.equal(f.find("setup"),undefined);
  assert.equal(f.find("restore"),undefined);
  f.click("demo");assert.equal(f.views[0].platform.demoOnly,true);
  f.click("back");f.click("temporary");
  const {service,platform}=f.views.at(-1);
  assert.equal(platform.temporaryOnly,true);
  assert.equal(service.load().contract.supplier,"");service.saveContract({supplier:"Temporary"});
  assert.throws(()=>service.setRemember(true));
  assert.equal(service.snapshot().contract.supplier,"Temporary");
  f.click("back");f.click("temporary");
  assert.equal(f.views.at(-1).service.load().contract.supplier,"");
  assert.equal(f.raw(),"personal");assert.equal(f.reads(),0);
});

test("the browser without PRF keeps a new household and restored invoice setup only in the open session", async () => {
  const seed=fixture();
  const data=seed.ctx.EnergyLocalStore.blank();
  data.invoiceSetup={meterId:"AT"+"0".repeat(31),operatorId:"wienernetze"};
  data.contract.supplier="Erfundener Haushalt vom ersten Gerät";
  const backup=seed.ctx.EnergyBackupData.pack("household",data);
  const target=fixture({supported:false});
  target.click("temporary");
  const {service,platform}=target.views[0];
  assert.equal(platform.temporaryOnly,true);
  assert.equal(service.load().invoiceSetup,null);
  const port=target.ctx.EnergyBackupPort.forService(service);
  const preview=await port.preview(backup);
  await port.commit(preview.id,{confirmed:true});
  assert.equal(service.snapshot().invoiceSetup.operatorId,"wienernetze");
  assert.equal(service.snapshot().contract.supplier,"Erfundener Haushalt vom ersten Gerät");
  assert.equal(service.snapshot().remembered,false);
  assert.throws(()=>service.setRemember(true));
  assert.deepEqual(target.writes,[]);
  assert.equal(target.raw(),null);
  target.click("back");target.click("temporary");
  assert.equal(target.views.at(-1).service.load().invoiceSetup,null);
  assert.equal(target.raw(),null);
});

test("older plaintext is neither parsed nor overwritten by the demo and unrelated RAM session", () => {
  const model=fixture().ctx.EnergyLocalStore.blank();
  model.contract.supplier="Erfundener Altbestand";
  const old=JSON.stringify(model),f=fixture({text:old});
  assert.equal(f.find("legacy"),undefined);
  f.click("demo");f.views.at(-1).service.example();
  f.click("back");f.click("temporary");
  const {service}=f.views.at(-1);
  assert.equal(service.load().contract.supplier,"");
  service.saveContract({supplier:"Neue erfundene Sitzung"});
  service.clear();
  assert.equal(f.raw(),old);
  assert.deepEqual(f.writes,[]);
  assert.ok(!f.inspected.includes("Erfundener Altbestand"));
});

test("failed PRF setup leaves the old household; deletion requires the explicit older-record action", async () => {
  const model=fixture().ctx.EnergyLocalStore.blank();
  model.contract.supplier="Erfundener Altbestand";
  const old=JSON.stringify(model),f=fixture({text:old});
  f.pending.failEnroll=true;
  f.click("setup");await flush();
  assert.equal(f.raw(),old);
  assert.deepEqual(f.writes,[]);
  assert.match(f.find("status").textContent,/PRF/);
  f.click("delete-legacy");
  assert.equal(f.raw(),null);
  assert.equal(f.find("delete-legacy"),undefined);
  const changed=fixture({text:old});
  changed.replace("EAA-PASSKEY-other");
  changed.click("delete-legacy");
  assert.equal(changed.raw(),"EAA-PASSKEY-other");
  assert.ok(changed.find("unlock"));
});

test("the browser storage boundary rejects a result without an encryption envelope", async () => {
  const f=fixture();
  f.pending.unsealedResult=true;
  f.click("setup");await flush();
  assert.equal(f.raw(),null);
  assert.deepEqual(f.writes,[]);
  assert.equal(f.views.length,0);
  assert.equal(f.sessions[0].closed,true);
});

function realBackup(f,supplier='Restored synthetic household') {
  const model=f.ctx.EnergyLocalStore.blank();model.contract.supplier=supplier;model.settings.simpleView=true;
  return f.ctx.EnergyBackupData.pack('household',model);
}
function restoreOptions(snapshot,more={}) {
  return {confirmed:true,expectedGeneration:snapshot.generation,expectedRevision:snapshot.revision,expectedText:snapshot.text,...more};
}

test('Lost-passkey restore previews without decrypting an old record and enrolls a new passkey only after confirmation',async()=>{
  const original='EAA-PASSKEY-lost-credential',f=fixture({text:original});
  f.click('restore');const backup=f.backupViews.at(-1),port=backup.port;
  assert.equal(backup.restoreOnly,true);assert.equal(f.raw(),original);assert.equal(f.enrollments.length,0);
  const preview=await port.preview(realBackup(f));
  assert.equal(preview.summary.replacesExisting,true);assert.equal(f.writes.length,0);assert.equal(f.unlocks.length,0);
  await assert.rejects(port.commit(preview.id),{code:'backup-confirmation-required'});assert.equal(f.enrollments.length,0);
  const result=await port.commit(preview.id,{confirmed:true,signal:new AbortController().signal});
  assert.equal(f.writes.length,1);assert.equal(f.enrollments.length,1);assert.equal(f.unlocks.length,0);
  assert.equal(JSON.parse(f.ciphertext.get(f.raw())).contract.supplier,'Restored synthetic household');
  assert.equal(f.views.length,0);backup.onRestored(result);
  assert.equal(f.views.at(-1).platform.passkeyProtected,true);assert.equal(backup.destroyed,true);assert.equal(f.sessions[0].closed,false);
  assert.equal((await f.views.at(-1).service.load()).settings.simpleView,true);f.gate.destroy();assert.equal(f.sessions[0].closed,true);
});

test('Replacement-device recovery also starts with no profile, while a practice restore never reads or writes a household',async()=>{
  const f=fixture();f.click('restore');const backup=f.backupViews.at(-1),port=backup.port;
  const reads=f.reads(),preview=await port.preview(f.ctx.EnergyBackupData.example());
  assert.equal(f.reads(),reads);const practice=await port.commit(preview.id,{confirmed:true});backup.onRestored(practice);
  assert.equal(practice.example,true);assert.equal(f.reads(),reads);assert.equal(f.enrollments.length,0);assert.equal(f.raw(),null);assert.equal(f.views.length,0);
  const own=await port.preview(realBackup(f));assert.equal(own.summary.replacesExisting,false);
  const result=await port.commit(own.id,{confirmed:true});backup.onRestored(result);
  assert.equal(f.writes.length,1);assert.equal((await f.views.at(-1).service.load()).contract.supplier,'Restored synthetic household');f.gate.destroy();
});

test('A connection-only backup cannot replace a locked or new household through lost-passkey recovery',async()=>{
  for(const original of ['EAA-PASSKEY-keep-full-household',null]) {
    const f=fixture({text:original});f.click('restore');const port=f.backupViews.at(-1).port;
    const setup=f.ctx.EnergyBackupData.pack('invoice-setup',{version:1,meterId:'AT0010001010012345678901234567890',operatorId:'wienernetze'});
    await assert.rejects(port.preview(setup),{code:'backup-scope-unavailable'});
    assert.equal(f.raw(),original);assert.equal(f.writes.length,0);assert.equal(f.enrollments.length,0);assert.equal(f.views.length,0);f.gate.destroy();
  }
});

test('Recovery cancellation, backgrounding and changed storage close late enrollment sessions without replacing the old record',async()=>{
  for(const action of ['abort','back','hidden','external','lease','port-close']) {
    const original='EAA-PASSKEY-lost-'+action,f=fixture({text:original});f.click('restore');
    const port=f.backupViews.at(-1).port,preview=await port.preview(realBackup(f)),controller=new AbortController();
    f.pending.enroll=deferred();const pending=port.commit(preview.id,{confirmed:true,signal:controller.signal});const rejected=assert.rejects(pending);
    await flush();assert.equal(f.enrollments.length,1);assert.equal(f.raw(),original);
    if(action==='abort')controller.abort();
    if(action==='back')f.click('back');
    if(action==='hidden'){f.doc.visibilityState='hidden';f.events.visibilitychange();}
    if(action==='external')f.replace('EAA-PASSKEY-other');
    if(action==='lease')f.block();
    if(action==='port-close')port.close();
    f.pending.enroll.resolve();await rejected;
    assert.equal(f.raw(),action==='external'?'EAA-PASSKEY-other':original);assert.equal(f.writes.length,0);assert.equal(f.sessions[0].closed,true);assert.equal(f.views.length,0);f.gate.destroy();
  }
});

test('Recovery failure and an intervening replacement keep the original encrypted record and never publish an open profile',async()=>{
  const original='EAA-PASSKEY-before-restore',f=fixture({text:original});f.click('restore');
  const port=f.backupViews.at(-1).port,preview=await port.preview(realBackup(f));
  f.pending.failWrite=true;await assert.rejects(port.commit(preview.id,{confirmed:true}));
  assert.equal(f.raw(),original);assert.equal(f.sessions[0].closed,true);assert.equal(f.writes.length,0);assert.equal(f.views.length,0);f.gate.destroy();
  const g=fixture({text:original});g.click('restore');const other=g.backupViews.at(-1).port;
  const pending=await other.preview(realBackup(g));g.replace('EAA-PASSKEY-intervening');
  await assert.rejects(other.commit(pending.id,{confirmed:true}));assert.equal(g.raw(),'EAA-PASSKEY-intervening');assert.equal(g.enrollments.length,0);g.gate.destroy();
});

test('A queued cancelled protected restore never reaches the domain store or discards an independently authorized save',async()=>{
  const f=fixture();f.click('setup');await flush();const service=f.views.at(-1).service;
  const before=await service.backupSnapshot(),model=JSON.parse(before.text);model.contract.supplier='Should not restore';
  f.pending.seal=deferred();const saved=service.saveContract({supplier:'Separately authorized'});await flush();
  const controller=new AbortController(),pending=service.restoreBackup(JSON.stringify(model),restoreOptions(before,{signal:controller.signal,isActive:()=>true}));
  const rejected=assert.rejects(pending,{code:'backup-cancelled'});controller.abort();f.pending.seal.resolve();await saved;await rejected;
  assert.equal((await service.snapshot()).contract.supplier,'Separately authorized');assert.equal(f.views.at(-1).destroyed,undefined);f.gate.destroy();
});

test('Cancelling a protected restore during encryption drops its staged model and prevents later queued saves from committing it',async()=>{
  for(const cancelThrough of ['signal','isActive']) {
    const f=fixture();f.click('setup');await flush();const service=f.views.at(-1).service;
    const before=await service.backupSnapshot(),original=f.raw(),writes=f.writes.length,model=JSON.parse(before.text);model.contract.supplier='Discard staged restore';
    const controller=new AbortController();let accepted=true;f.pending.seal=deferred();
    const pending=service.restoreBackup(JSON.stringify(model),restoreOptions(before,{signal:controller.signal,isActive:()=>accepted}));const rejected=assert.rejects(pending);
    await flush();const later=service.saveSettings({simpleView:true});const laterRejected=assert.rejects(later);
    if(cancelThrough==='signal')controller.abort();else accepted=false;
    f.pending.seal.resolve();await rejected;await laterRejected;
    assert.equal(f.raw(),original);assert.equal(f.writes.length,writes);assert.equal(f.sessions[0].closed,true);assert.ok(f.find('unlock'));
    f.click('unlock');await flush();assert.equal((await f.views.at(-1).service.load()).contract.supplier,'');f.gate.destroy();
  }
});
test('Cancelling the post-restore remember choice while sealing cannot persist a session-only household', async () => {
  for (const cancelThrough of ['signal', 'isActive']) {
    const f=fixture();f.click('setup');await flush();const service=f.views.at(-1).service;
    await service.clear();await service.saveContract({supplier:'Only this synthetic session'});
    assert.equal((await service.snapshot()).remembered,false);
    const before=await service.backupSnapshot(),original=f.raw(),writes=f.writes.length;
    const controller=new AbortController();let accepted=true;f.pending.seal=deferred();
    const pending=service.setRemember(true,{expectedText:before.text,expectedGeneration:before.generation,expectedRevision:before.revision,signal:controller.signal,isActive:()=>accepted});
    const rejected=assert.rejects(pending,{code:'backup-cancelled'});await flush();
    if(cancelThrough==='signal')controller.abort();else accepted=false;
    f.pending.seal.resolve();await rejected;
    assert.equal(f.raw(),original);assert.equal(f.writes.length,writes);assert.equal(f.sessions[0].closed,true);
    f.click('unlock');await flush();assert.equal((await f.views.at(-1).service.load()).contract.supplier,'');f.gate.destroy();
  }
});

test("damaged legacy or encrypted records cannot be kept as a new profile; the independent session stays available", async () => {
  const broken=fixture({text:"{"});
  assert.equal(broken.find("unlock"),undefined);assert.equal(broken.find("legacy"),undefined);
  assert.ok(broken.find("temporary"));
  broken.click("setup");await flush();
  assert.equal(broken.views.length,0);assert.equal(broken.raw(),"{");
  assert.match(broken.find("status").textContent,/nicht lesbar/);
  const unsupported=fixture({text:"EAA-PASSKEY-test-1",supported:false});
  assert.equal(unsupported.find("unlock"),undefined);assert.equal(unsupported.find("legacy"),undefined);
  const damaged=fixture({text:"EAA-PASSKEY-test-not-found"});
  damaged.click("unlock");await flush();
  assert.ok(damaged.find("unlock"));assert.equal(damaged.views.length,0);assert.equal(damaged.writes.length,0);
});
test("localhost suggestion preserves the port, drops query and is restricted to the literal loopback address", () => {
  const f=fixture({supported:false,url:"http://127.0.0.1:8846/day.html?personal=value"});
  assert.equal(f.ui.querySelector("a").href,"http://localhost:8846/day.html");
  assert.equal(fixture({supported:false,url:"http://other.test/day.html"}).ui.querySelector("a"),undefined);
});
test("existing raw record changes only on explicit completed enrolment, all subsequent writes are encrypted and acknowledged", async () => {
  const blank=fixture().ctx.EnergyLocalStore.blank();
  blank.contract.supplier="Example household";
  const original=JSON.stringify(blank), f=fixture({text:original});
  assert.equal(f.raw(),original);f.pending.enroll=deferred();f.click("setup");
  assert.equal(f.raw(),original);assert.equal(f.views.length,0);
  f.pending.enroll.resolve();await flush();
  const service=f.views[0].service;
  assert.equal(f.views[0].onApi,undefined);assert.equal(f.views[0].platform.passkeyProtected,true);
  assert.equal((await service.load()).contract.supplier,"Example household");
  assert.equal(f.writes.length,1);const before=f.raw();
  f.pending.seal=deferred();
  let saved=false;
  const save=service.saveContract({supplier:"Changed household"}).then(()=>{saved=true;});
  await flush();assert.equal(saved,false);assert.equal(f.raw(),before);
  f.pending.seal.resolve();await save;
  assert.equal(JSON.parse(f.ciphertext.get(f.raw())).contract.supplier,"Changed household");
  assert.ok(f.writes.every(raw=>raw.startsWith("EAA-PASSKEY-test-") && !raw.includes("household")));
  f.click("lock");assert.ok(f.find("unlock"));assert.equal(f.find("legacy"),undefined);
  await assert.rejects(service.snapshot());assert.equal(f.sessions[0].closed,true);
  f.click("unlock");await flush();
  assert.equal((await f.views[1].service.load()).contract.supplier,"Changed household");
  assert.equal(f.apiViews.length,0);
});
test("background lock and forgotten encrypted data keep late writes from restoring old records", async () => {
  const f=fixture();f.click("setup");await flush();
  let service=f.views[0].service;await service.load();
  const encrypted=f.raw();
  f.pending.seal=deferred();
  const pending=service.saveContract({supplier:"Pending"});
  await flush();
  f.doc.visibilityState="hidden";f.events.visibilitychange();
  assert.ok(f.find("unlock"));f.pending.seal.resolve();await assert.rejects(pending);
  assert.equal(f.raw(),encrypted);
  f.doc.visibilityState="visible";f.click("unlock");await flush();service=f.views.at(-1).service;
  await service.load();await service.saveContract({supplier:"New"});
  await service.clear();assert.equal(f.ciphertext.get(f.raw()),"null");
  f.events.freeze();assert.ok(f.find("unlock"));
  f.click("unlock");await flush();service=f.views.at(-1).service;
  assert.equal((await service.load()).remembered,false);
  assert.equal((await service.snapshot()).contract.supplier,"");
  f.click("forget");assert.equal(f.raw(),null);assert.ok(f.find("setup"));
});
test("abandoned proof and an external storage replacement cannot overwrite another household",async()=>{
  const f=fixture();f.pending.enroll=deferred();f.click("setup");f.gate.destroy();
  f.pending.enroll.resolve();await flush();assert.equal(f.raw(),null);assert.equal(f.sessions[0].closed,true);
  const g=fixture();g.pending.enroll=deferred();g.click("setup");g.replace("other");g.pending.enroll.resolve();await flush();
  assert.equal(g.raw(),"other");assert.equal(g.views.length,0);assert.equal(g.sessions[0].closed,true);
});
test("a full browser store does not mark a changed contract as saved",async()=>{
  const f=fixture();f.click("setup");await flush();
  const before=f.raw(), old=f.views[0];await old.service.load();
  f.pending.failWrite=true;
  await assert.rejects(old.service.saveContract({supplier:"Not committed"}));
  assert.equal(f.raw(),before);assert.equal(old.destroyed,true);assert.ok(f.find("unlock"));
  f.pending.failWrite=false;f.click("unlock");await flush();
  assert.equal((await f.views.at(-1).service.load()).contract.supplier,"");
});
test("open session notices external changes, revokes old access and drops visible household",async()=>{
  const f=fixture();f.click("setup");await flush();const old=f.views[0];
  f.replace("EAA-PASSKEY-other");f.windowEvents.storage({key:f.ctx.EnergyLocalStore.KEY});
  assert.equal(old.destroyed,true);assert.ok(f.find("unlock"));await assert.rejects(old.service.snapshot());
});
test("an explicit private API bookmark still switches to and from the RAM-only local view",()=>{
  const f=fixture();
  const client={},service={leaveExample(){},snapshot(){return {settings:{}};}};
  f.ctx.EnergyDayClient={create:()=>client};
  f.ctx.EnergyDayIntegration={create({store}){
    store.load();assert.throws(()=>store.setRemember(true));
    return {client,service,dispose(){}};
  }};
  assert.equal(f.apiViews.length,0);f.click("temporary");
  assert.equal(f.apiViews[0].client,client);
  f.apiViews[0].onClose();assert.equal(f.views[0].service,service);
  f.views[0].onApi();assert.equal(f.apiViews.length,2);
  assert.equal(f.views[0].platform.temporaryOnly,true);
  assert.equal(f.raw(),null);
});

test("comfort preferences and a personal plan use the protected commit queue and cannot return after lock",async()=>{
  const seed=fixture();
  const model=seed.ctx.EnergyLocalStore.blank(),now=Date.now();
  model.meterId='AT'+'0'.repeat(31);
  model.entries=seed.ctx.EnergyComfort.exampleHistory(now).days.map(day=>{
    const own=JSON.parse(JSON.stringify(day));delete own.demo;
    return {sourceId:'wienernetze.experimentalapi',receivedAt:now,day:own};
  });seed.gate.destroy();
  const f=fixture({text:JSON.stringify(model)});f.click('setup');await flush();
  const service=f.views[0].service;await service.load();
  await service.saveSettings({simpleView:true});await service.startNightTrial();
  const encrypted=f.raw(),stored=JSON.parse(f.ciphertext.get(encrypted));
  assert.equal(stored.settings.simpleView,true);assert.equal(stored.settings.nightTrial.kind,'night-use');
  assert.equal(encrypted.includes('night-use'),false);assert.equal(encrypted.includes('simpleView'),false);
  f.pending.seal=deferred();const stopped=service.stopNightTrial();await flush();
  f.click('lock');f.pending.seal.resolve();await assert.rejects(stopped);
  assert.equal(f.raw(),encrypted);assert.ok(f.find('unlock'));
  f.click('unlock');await flush();const reopened=f.views.at(-1).service;
  assert.equal((await reopened.load()).settings.nightTrial.kind,'night-use');
  await reopened.stopNightTrial();assert.equal((await reopened.snapshot()).settings.nightTrial,null);
  f.gate.destroy();
});
