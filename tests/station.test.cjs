const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../dist/modules/station.js"), "utf8");
const meter = "AT0000000000000000000000000000001";
const code = "ABCDEFGHIJKL";

function station(href, respond) {
  const calls = [];
  const timers = new Map();
  let serial = 0;
  const context = {
    URL, AbortController, crypto: require("node:crypto").webcrypto, location: new URL(href),
    EnergyMeter: {normalize: value => value},
    setTimeout(callback, delay) {
      const id = ++serial;
      timers.set(id, {callback, delay});
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch: async (url, options) => {
      calls.push({url, options});
      return respond(url, options);
    }
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return {api: context.EnergyStation, calls, timers};
}

test("Unsichere Adressen senden weder Verbindungscode noch Messwertanfrage", async () => {
  for (const address of [
    "http://192.168.1.20:8765/", "http://station.local/", "http://localhost.example/",
    "http://127.0.0.2/", "file:///C:/energie/index.html"
  ]) {
    const connection = station(address, () => { throw Error("Unerwartete Übertragung"); });
    assert.equal(await connection.api.available(), false);
    for (const request of [
      () => connection.api.pair(code),
      () => connection.api.read(meter, code, 0),
      () => connection.api.redeem("a".repeat(32),meter,"A".repeat(64))
    ]) {
      await assert.rejects(request, error =>
        error.status === 426 && error.message.includes("HTTPS") && !error.message.includes(code));
    }
    assert.equal(connection.calls.length, 0);
    assert.equal(connection.timers.size, 0);
  }
});

test("QR-Einladung geht nur nach Aufruf an die eigene Station; eigener Tablet-Zugang ist überprüfbar", async () => {
  const invitation = "a".repeat(32), device = "B".repeat(64);
  const connection = station("https://station.local/#koppeln", (_url, options) => ({
    ok: true, json: async () => ({meter,code:JSON.parse(options.body).device})
  }));
  assert.equal(connection.calls.length,0);
  const result = await connection.api.redeem(invitation,meter,device);
  assert.equal(result.code,device);
  assert.equal(result.meter,meter);
  assert.equal(connection.calls[0].url.href,"https://station.local/api/reader/redeem");
  assert.equal(connection.calls[0].options.headers.Authorization,"Bearer " + invitation);
  assert.deepEqual(JSON.parse(connection.calls[0].options.body),{meter,device});
  const generated = connection.api.deviceCode();
  assert.match(generated,/^[0-9A-F]{64}$/);
  assert.notEqual(generated,connection.api.deviceCode());
  await assert.rejects(connection.api.redeem("bad",meter,device));
  assert.equal(connection.calls.length,1);
  const malformed = station("https://station.local/", () => ({ok:true,json:async()=>({meter,code:"C".repeat(64)})}));
  await assert.rejects(malformed.api.redeem(invitation,meter,device));
});

test("Geschützte Stationen erhalten Anfragen nur an ihre eigene Adresse", async () => {
  for (const address of [
    "https://station.example:8765/index.html#tablet",
    "http://localhost:8765/", "http://127.0.0.1:8765/", "http://[::1]:8765/"
  ]) {
    const connection = station(address, url => ({
      ok: true,
      json: async () => url.pathname.endsWith("/pair") ? {meter} :
        url.pathname.endsWith("/read") ? {meter, rows: [], status: "waiting"} : {available: true}
    }));
    assert.equal(await connection.api.available(), true);
    assert.equal(await connection.api.pair(code), meter);
    assert.equal((await connection.api.read(meter, code, 0)).meter, meter);
    for (const {url, options} of connection.calls) {
      assert.equal(url.origin, new URL(address).origin);
      assert.equal(options.redirect, "error");
      assert.equal(options.cache, "no-store");
      assert.equal(options.credentials, "same-origin");
    }
    assert.equal(connection.calls[1].options.headers.Authorization, "Bearer " + code);
    assert.equal(connection.calls[2].options.body, JSON.stringify({meter, since: 0}));
    assert.equal(connection.timers.size, 0);
  }
});

test("Zeitüberschreitungen brechen den Abruf ab und geben den Timer frei", async () => {
  const connection = station("https://station.example/", (_url, options) =>
    new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(new Error("Abgebrochen")), {once: true});
    }));
  const pending = connection.api.read(meter, code);
  assert.equal(connection.calls.length, 1);
  const timer = [...connection.timers.values()][0];
  assert.equal(timer.delay, 9000);
  timer.callback();
  await assert.rejects(pending, /Abgebrochen/);
  assert.equal(connection.calls[0].options.signal.aborted, true);
  assert.equal(connection.timers.size, 0);
});

test("Gemerkte Anmeldung nutzt Cookie ohne Zugriffsmittel im JSON oder folgenden Authorization-Header", async () => {
  const connection = station("https://station.local/", url => ({ok:true,json:async()=>
    url.pathname.endsWith("/read") ? {meter,rows:[],status:"waiting"} : {meter,session:true}}));
  assert.equal((await connection.api.login(code,"Mein Handy",meter)).session,true);
  assert.equal((await connection.api.session()).meter,meter);
  await connection.api.read(meter,undefined,0);
  await connection.api.logout();
  assert.equal(connection.calls[0].options.headers.Authorization,"Bearer " + code);
  assert.deepEqual(JSON.parse(connection.calls[0].options.body),{remember:true,label:"Mein Handy",meter});
  for (const call of connection.calls.slice(1)) {
    assert.equal(call.options.headers.Authorization,undefined);
    assert.equal(call.options.credentials,"same-origin");
    assert.equal(call.url.origin,"https://station.local");
  }
});

const confirmation = "a".repeat(32);
const preparation = {confirmation,expiresIn:120,externalCredential:false,serviceStopRequired:false};
const erased = {erased:true,collectionStopped:true,externalCredentialRemaining:false,serviceStopRequired:false};

test("Datenschutzaktionen benötigen HTTPS auch in der lokalen Vorschau", async () => {
  for (const address of ["http://127.0.0.1:8765/","http://localhost:8765/","http://[::1]:8765/","http://station.local/"]) {
    const connection = station(address,() => {throw Error("Unerwartete Übertragung");});
    for (const request of [
      () => connection.api.privacy(meter,code),
      () => connection.api.retention(meter,code,30),
      () => connection.api.prepareErase(meter,code),
      () => connection.api.erase(meter,code,confirmation)
    ]) await assert.rejects(request,error => error.status===426 && error.message.includes("HTTPS"));
    assert.equal(connection.calls.length,0);
    assert.equal(connection.timers.size,0);
  }
});

test("Fristen und Löschung bleiben am HTTPS-Ursprung und übertragen nur erforderliche Felder", async () => {
  for (const credential of [undefined,code]) {
    const address = "https://station.local:8765/index.html#tablet";
    const connection = station(address,url => ({ok:true,json:async()=>
      url.pathname.endsWith("/prepare") ? preparation : url.pathname.endsWith("/erase") ? erased : {retentionDays:30}}));
    assert.equal((await connection.api.privacy(meter,credential)).retentionDays,30);
    assert.equal((await connection.api.retention(meter,credential,30)).retentionDays,30);
    assert.equal((await connection.api.prepareErase(meter,credential)).confirmation,confirmation);
    assert.equal((await connection.api.erase(meter,credential,confirmation)).erased,true);
    const paths = ["privacy","retention","erase/prepare","erase"];
    const bodies = [{meter},{meter,days:30},{meter},{meter,confirmation}];
    connection.calls.forEach(({url,options},i) => {
      assert.equal(url.href,"https://station.local:8765/api/reader/"+paths[i]);
      assert.equal(options.method,"POST");
      assert.equal(options.credentials,"same-origin");
      assert.equal(options.redirect,"error");
      assert.equal(options.cache,"no-store");
      assert.equal(options.headers["Content-Type"],"application/json");
      assert.equal(options.headers.Authorization,credential ? "Bearer "+credential : undefined);
      assert.deepEqual(JSON.parse(options.body),bodies[i]);
    });
    assert.equal(connection.timers.size,0);
  }
});

test("ungültige Fristen und fehlende Löschbestätigungen senden keine Anfrage", async () => {
  const connection = station("https://station.local/",() => {throw Error("Unerwartete Übertragung");});
  for (const days of [undefined,null,0,31,Infinity,"90",[90]]) {
    await assert.rejects(connection.api.retention(meter,code,days));
  }
  for (const token of [undefined,null,"","a".repeat(31),"A".repeat(32),[confirmation]]) {
    await assert.rejects(connection.api.erase(meter,code,token));
  }
  assert.equal(connection.calls.length,0);
});

test("ungültige Antworten bestätigen weder Frist noch vollständige Löschung", async () => {
  for (const data of [null,{}, {retentionDays:0},{retentionDays:"90"},{retentionDays:[90]}]) {
    const connection = station("https://station.local/",()=>({ok:true,json:async()=>data}));
    await assert.rejects(connection.api.privacy(meter,code));
    await assert.rejects(connection.api.retention(meter,code,90));
  }
  for (const data of [
    null,{}, {...preparation,confirmation:"bad"},{...preparation,confirmation:[confirmation]},
    {...preparation,expiresIn:121},{...preparation,externalCredential:"false"},
    {...preparation,serviceStopRequired:undefined}
  ]) {
    const connection = station("https://station.local/",()=>({ok:true,json:async()=>data}));
    await assert.rejects(connection.api.prepareErase(meter,code));
  }
  for (const data of [
    null,{}, {...erased,erased:false},{...erased,erased:"true"}, {...erased,collectionStopped:false},
    {...erased,externalCredentialRemaining:undefined},{...erased,serviceStopRequired:"false"}
  ]) {
    const connection = station("https://station.local/",()=>({ok:true,json:async()=>data}));
    await assert.rejects(connection.api.erase(meter,code,confirmation));
  }
});

test("bestätigter Stationsreset wird ohne sensible Fehlerdetails weitergegeben", async () => {
  const connection = station("https://station.local/",()=>({ok:false,status:503,json:async()=>({
    stationReset:true,erased:true,externalCredentialRemaining:true,serviceStopRequired:true,
    password:"do-not-expose",message:"do-not-expose"
  })}));
  await assert.rejects(connection.api.read(meter,code),error =>
    error.status===503 && error.stationReset===true && error.erased===true &&
    error.externalCredentialRemaining===true && error.serviceStopRequired===true &&
    !error.message.includes("do-not-expose") && error.password===undefined);
  assert.equal(connection.timers.size,0);
  for (const data of [{}, {stationReset:"true",erased:true}, null]) {
    const malformed = station("https://station.local/",()=>({ok:false,status:503,json:async()=>data}));
    await assert.rejects(malformed.api.read(meter,code),error => error.status===503 && error.stationReset===undefined);
  }
});

test("abgelaufene Bestätigung bleibt als 409 unterscheidbar und wird nicht automatisch wiederholt", async () => {
  const connection = station("https://station.local/",()=>({ok:false,status:409,json:async()=>({})}));
  await assert.rejects(connection.api.erase(meter,code,confirmation),error=>error.status===409);
  assert.equal(connection.calls.length,1);
  assert.equal(connection.timers.size,0);
});
