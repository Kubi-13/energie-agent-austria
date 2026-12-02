const {test} = require("node:test");
const assert = require("node:assert/strict");
const {encode,prune,retentionDays,DEFAULT_RETENTION_DAYS,RETENTION_DAYS} = require("../dist/modules/device-storage.js");

const meter = "AT12345612345ABCDEFGHIJKLMNOPQRST";
const now = Date.UTC(2026,11,2);
const day = 24 * 60 * 60 * 1000;
function household() {
  return {
    version:1, profile:"Daheim", meter, operator:"Wiener Netze",
    rows:[{time:1796216400000,kwh:0.125},{time:1796217300000,kwh:0}],
    contracts:[{supplier:"Musterstrom",tariff:"Fix",contractNumber:"Beispiel-1",meter,
      validFrom:"2026-01-01",validUntil:"",priceCt:18.75}],
    source:"reader", agent:true, remember:true, retentionDays:90,
    settings:{priceCt:null,limitKw:4}, waitingForConnection:false,
    step:4,reached:4,tabletOnStart:true,deviceMode:"tablet",
    reader:{session:true,cursor:1796217300000}
  };
}
function freezeTree(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

test("gemerkter Haushalt behält Zählpunkt, Messreihe, Vertrag und Einstellungen ohne Zustandsänderung", () => {
  const state = freezeTree(household());
  const before = JSON.stringify(state);
  assert.deepEqual(JSON.parse(encode(state,now)), state);
  assert.equal(JSON.stringify(state), before);
});

test("Zugangscodes und unbekannte Geheimnisfelder werden auf jeder Ebene ausgeschlossen", () => {
  const state = household();
  const secret = "private-test-value";
  state.password = state.invitation = state.accessToken = secret;
  state.reader.code = secret;
  state.reader.password = secret;
  state.reader.extra = {secret};
  state.rows[0].password = secret;
  state.contracts[0].password = secret;
  state.contracts[0].extra = {secret};
  state.settings.invitation = secret;
  state.settings.extra = {secret};
  const result = encode(state,now);
  assert.ok(!result.includes(secret));
  assert.deepEqual(JSON.parse(result), household());
  assert.equal(state.reader.code, secret);
});

test("flüchtiger Bearer-Zugang wird ausgelassen; leerer Haushalt bleibt erneut ladbar", () => {
  const state = household();
  state.rows = [];
  state.reader = {code:"ABCDEF234567",cursor:null};
  const saved = JSON.parse(encode(state,now));
  assert.equal(saved.profile,state.profile);
  assert.equal(saved.meter,meter);
  assert.deepEqual(saved.contracts,state.contracts);
  assert.deepEqual(saved.rows,[]);
  assert.equal(saved.step,4);
  assert.equal(saved.reached,4);
  assert.equal(saved.waitingForConnection,true);
  assert.equal(Object.hasOwn(saved,"reader"),false);
  assert.equal(state.waitingForConnection,false);
});

test("Sitzungsmarker enthält ausschließlich session und cursor; unbekannter Gerätemodus wird Handy", () => {
  const state = household();
  state.reader = {session:true,code:"AB".repeat(32),cursor:null,token:"hidden"};
  state.deviceMode = {password:"hidden"};
  const saved = JSON.parse(encode(state,now));
  assert.deepEqual(saved.reader,{session:true,cursor:null});
  assert.equal(saved.deviceMode,"phone");
  delete state.deviceMode;
  assert.equal(JSON.parse(encode(state,now)).deviceMode,"phone");
});

test("verschachtelte Objekte und nicht endliche Zahlen in erlaubten Skalarfeldern werden abgewiesen", () => {
  const secret = {password:"do-not-store"};
  for (const mutate of [
    state => {state.profile=secret;},
    state => {state.meter=secret;},
    state => {state.rows[0].kwh=secret;},
    state => {state.rows[0].time=NaN;},
    state => {state.contracts[0].supplier=secret;},
    state => {state.contracts[0].priceCt=secret;},
    state => {state.settings.priceCt=secret;},
    state => {state.reader.cursor=secret;},
    state => {state.agent=secret;}
  ]) {
    const state = household();
    mutate(state);
    assert.throws(() => encode(state,now), error => error instanceof TypeError && !error.message.includes("do-not-store"));
  }
});

test("alte Haushalte erhalten eine Aufbewahrungsfrist von 90 Tagen", () => {
  const state = household();
  delete state.retentionDays;
  state.rows = [{time:now-91*day,kwh:1},{time:now-day,kwh:2}];
  const saved = JSON.parse(encode(state,now));
  assert.equal(DEFAULT_RETENTION_DAYS,90);
  assert.deepEqual(RETENTION_DAYS,[30,90,365]);
  assert.equal(saved.retentionDays,90);
  assert.deepEqual(saved.rows,[{time:now-day,kwh:2}]);
  assert.equal(state.rows.length,2);
});

test("die rollende Frist entfernt nur ältere Messwerte und behält die genaue Grenze", () => {
  for (const days of RETENTION_DAYS) {
    const cutoff = now-days*day;
    const rows = freezeTree([
      {time:cutoff-1,kwh:1,password:"expired-secret"},
      {time:cutoff,kwh:2,password:"retained-secret"},
      {time:cutoff+1,kwh:3},
      {time:now,kwh:4}
    ]);
    assert.deepEqual(prune(rows,days,now),[
      {time:cutoff,kwh:2},{time:cutoff+1,kwh:3},{time:now,kwh:4}
    ]);
    assert.equal(rows.length,4);
    const saved = JSON.parse(encode({...household(),rows,retentionDays:days},now));
    assert.equal(saved.retentionDays,days);
    assert.deepEqual(saved.rows,prune(rows,days,now));
  }
});

test("ungültige Fristen können die Löschung nicht ausschalten oder Geheimnisse speichern", () => {
  for (const days of [0,-1,31,Infinity,NaN,null,"90",{password:"hidden"}]) {
    assert.throws(() => retentionDays(days),TypeError);
    assert.throws(() => prune([],days,now),TypeError);
    assert.throws(() => encode({...household(),retentionDays:days},now),TypeError);
  }
  assert.equal(retentionDays(),90);
  assert.throws(() => prune([],90,NaN),TypeError);
  assert.throws(() => prune([{time:now-500*day,kwh:{secret:"hidden"}}],90,now),TypeError);
});

test("erneutes Bereinigen ist unveränderlich und bereits entfernte Werte kehren nicht zurück", () => {
  const rows = freezeTree([{time:now-29*day,kwh:1},{time:now-31*day,kwh:2}]);
  const first = prune(rows,30,now);
  assert.deepEqual(prune(first,30,now),first);
  assert.notEqual(prune(first,30,now),first);
  assert.deepEqual(prune(first,365,now),[{time:now-29*day,kwh:1}]);
  assert.deepEqual(prune(first,30,now+2*day),[]);
});
