// The phone talks only to the station that served this app. Meter addresses
// and the physical reader's configuration belong to that station.
(() => {
  "use strict";
  function secureOrigin() {
    const origin = new URL(location.href);
    return origin.protocol === "https:" || (origin.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname));
  }
  async function request(path, options = {}) {
    if (!secureOrigin()) {
      const error = new Error("Öffne die HTTPS-Adresse deiner Lesestation, um den Verbindungscode sicher zu verwenden.");
      error.status = 426;
      throw error;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 9000);
    try {
      return await fetch(new URL(path, location.href), {
        cache: "no-store", credentials: "same-origin", redirect: "error", ...options, signal: abort.signal
      }).then(async response => {
        if (!response.ok) {
          const messages = {
            401: "Der Zugang ist abgelaufen oder wurde gesperrt. Bitte verbinde dieses Gerät erneut.",
            404: "Der gespeicherte Zählpunkt stimmt mit dieser Station nicht überein. Bitte prüfe die Bezeichnung.",
            426: "Öffne die sichere Adresse deiner Lesestation.",
            429: "Zu viele Versuche. Bitte warte kurz und versuche es erneut.",
            503: "Auf dieser Station ist noch kein Leser eingerichtet."
          };
          const error = new Error(messages[response.status] || "Die Lesestation ist gerade nicht erreichbar.");
          error.status = response.status;
          if (response.status === 503) {
            try {
              const detail = await response.json();
              if (detail.stationReset === true) {
                error.stationReset = true;
                error.erased = detail.erased === true;
                error.externalCredentialRemaining = detail.externalCredentialRemaining === true;
                error.serviceStopRequired = detail.serviceStopRequired === true;
              }
            } catch {}
          }
          throw error;
        }
        return response.json();
      });
    } finally {clearTimeout(timer);}
  }
  async function available() {
    if (!secureOrigin()) return false;
    try {return (await request("./api/reader")).available === true;}
    catch {return false;}
  }
  async function read(meter, code, since) {
    const snapshot = await request("./api/reader/read", {
      method: "POST",
      headers: {"Content-Type":"application/json",...(code ? {"Authorization":"Bearer " + code} : {})},
      body: JSON.stringify({meter, ...(since == null ? {} : {since})})
    });
    if (snapshot.meter !== meter || !Array.isArray(snapshot.rows) ||
        !["waiting","collecting","offline"].includes(snapshot.status)) {
      throw new Error("Die Lesestation hat keine passende Messreihe geliefert.");
    }
    return snapshot;
  }
  async function pair(code) {
    const data = await request("./api/reader/pair", {
      method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer " + code},
      body:"{}"
    });
    return EnergyMeter.normalize(data.meter);
  }
  function deviceCode() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2,"0")).join("").toUpperCase();
  }
  async function redeem(invitation, meter = "", device = deviceCode()) {
    if (!/^[0-9a-f]{32}$/.test(invitation)) throw new Error("Die Verbindungskarte ist ungültig.");
    if (!/^[0-9A-F]{64}$/.test(device)) throw new Error("Der Tablet-Zugang ist ungültig.");
    const data = await request("./api/reader/redeem", {
      method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer " + invitation},
      body:JSON.stringify(meter ? {meter,device} : {device})
    });
    if (data.code !== device) throw new Error("Die Station hat keinen gültigen Tablet-Zugang geliefert.");
    return {meter:EnergyMeter.normalize(data.meter),code:data.code};
  }
  async function login(code, label = "Mein Handy", meter = "") {
    const data = await request("./api/reader/login", {
      method:"POST", headers:{"Content-Type":"application/json","Authorization":"Bearer " + code},
      body:JSON.stringify({remember:true,label,...(meter ? {meter} : {})})
    });
    if (data.session !== true) throw new Error("Der geschützte Zugang wurde nicht bestätigt.");
    return {meter:EnergyMeter.normalize(data.meter),session:true};
  }
  async function session() {
    const data = await request("./api/reader/session", {method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    if (data.session !== true) throw new Error("Der geschützte Zugang wurde nicht bestätigt.");
    return {meter:EnergyMeter.normalize(data.meter),session:true};
  }
  async function logout() {
    await request("./api/reader/logout", {method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
  }
  async function privacyRequest(path, meter, code, extra = {}) {
    if (location.protocol !== "https:") {
      const error = Error("Öffne die sichere HTTPS-Adresse deiner Lesestation."); error.status=426; throw error;
    }
    return request("./api/reader/" + path, {method:"POST",
      headers:{"Content-Type":"application/json",...(code ? {"Authorization":"Bearer " + code} : {})},
      body:JSON.stringify({meter,...extra})});
  }
  function policy(data) {
    if (![30,90,365].includes(data.retentionDays)) throw Error("Die Speicherdauer wurde von der Station nicht bestätigt.");
    return data;
  }
  async function privacy(meter, code) {return policy(await privacyRequest("privacy",meter,code));}
  async function retention(meter, code, days) {
    if (![30,90,365].includes(days)) throw Error("Bitte 30, 90 oder 365 Tage wählen.");
    return policy(await privacyRequest("retention",meter,code,{days}));
  }
  async function prepareErase(meter, code) {
    const data = await privacyRequest("erase/prepare",meter,code);
    if (typeof data.confirmation !== "string" || !/^[0-9a-f]{32}$/.test(data.confirmation) || data.expiresIn !== 120 ||
        typeof data.externalCredential !== "boolean" || typeof data.serviceStopRequired !== "boolean") throw Error("Die Löschung konnte nicht vorbereitet werden.");
    return data;
  }
  async function erase(meter, code, confirmation) {
    if (typeof confirmation !== "string" || !/^[0-9a-f]{32}$/.test(confirmation)) throw Error("Bitte die Löschung noch einmal vorbereiten.");
    const data = await privacyRequest("erase",meter,code,{confirmation});
    if (data.erased !== true || data.collectionStopped !== true || typeof data.externalCredentialRemaining !== "boolean" ||
        typeof data.serviceStopRequired !== "boolean") throw Error("Die vollständige Löschung wurde noch nicht bestätigt.");
    return data;
  }
  globalThis.EnergyStation = Object.freeze({available,read,pair,redeem,deviceCode,login,session,logout,privacy,retention,prepareErase,erase});
})();
