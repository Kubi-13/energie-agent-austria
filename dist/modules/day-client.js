/* Credentials travel only to the same local gateway. Nothing is persisted here. */
(function (root) {
  "use strict";
  const messages = Object.freeze({
    "invalid-request": "Bitte prüfe die Eingaben und versuche es noch einmal.",
    "credentials-rejected": "Dieser API-Zugang wurde nicht angenommen. Bitte prüfe Client-ID, Client-Secret und API-Key. Das Portal-Passwort gehört nicht hierher.",
    "session-required": "Bitte verbinde deinen API-Zugang erneut. Der lokale Zugang ist nicht mehr aktiv.",
    "access-not-approved": "Der API-Zugang ist noch nicht freigegeben oder noch nicht mit deinem Zählpunkt verknüpft.",
    "already-connected": "Hier ist bereits ein Zugang verbunden. Trenne ihn zuerst. Falls der verbundene Browser nicht mehr erreichbar ist, starte das lokale Programm neu; dabei werden Zugang und Werte entfernt.",
    "select-meter": "Bitte wähle zuerst deinen Zählpunkt aus.",
    "try-later": "Die letzte Prüfung ist noch nicht lange her. Bitte versuche es später erneut.",
    "provider-rate-limit": "Wiener Netze nimmt gerade keine weiteren Abfragen an. Bitte versuche es später erneut.",
    "provider-unavailable": "Wiener Netze ist gerade nicht erreichbar. Bereits angezeigte Werte bleiben erhalten.",
    "unexpected-response": "Die Antwort enthält keine verlässlich lesbaren Tageswerte. Bitte versuche es später erneut.",
    "unavailable": "Der experimentelle Wiener-Netze-Zugang läuft noch nicht. Eine helfende Person kann ihn nach der API-Freigabe mit --wienernetze starten.",
    "wienernetze-not-active": "Der experimentelle Wiener-Netze-Zugang läuft noch nicht. Eine helfende Person kann ihn nach der API-Freigabe mit --wienernetze starten.",
    "https-required": "Für den Zugang auf einem anderen Gerät wird eine geschützte HTTPS-Verbindung benötigt.",
    "invalid-origin": "Diese Anfrage passt nicht zur geöffneten App-Adresse. Bitte öffne die App über Start.cmd erneut.",
    "unsafe-origin": "Für den Zugang auf einem anderen Gerät wird eine geschützte HTTPS-Verbindung benötigt.",
    "network": "Die Verbindung ist unterbrochen oder dauert zu lange. Bitte prüfe, ob die App noch läuft, und versuche es erneut."
  });
  function failure(code) {
    const safe = Object.hasOwn(messages, code) ? code : "unexpected-response";
    const error = new Error(messages[safe]); error.code = safe; return error;
  }
  const validText = (value, limit) => typeof value === "string" && value.length > 0 && value.length <= limit && !/[\x00-\x1f\x7f]/.test(value);
  const stamp = value => value === null || (Number.isSafeInteger(value) && value >= 0);
  function snapshot(value) {
    if (!value || typeof value.connected !== "boolean" || !Array.isArray(value.meters) || value.meters.length > 200 ||
        value.retentionDays !== 30 || value.storage !== "memory" || !stamp(value.lastSyncAt) || !stamp(value.nextSyncAt) ||
        !stamp(value.sessionExpiresAt) || (value.connected && value.sessionExpiresAt === null)) throw failure("unexpected-response");
    const ids = new Set();
    const meters = value.meters.map(meter => {
      if (!meter || !validText(meter.id,256) || !validText(meter.label,500) || ids.has(meter.id)) throw failure("unexpected-response");
      ids.add(meter.id); return {id:meter.id,label:meter.label};
    });
    if (value.selectedMeterId !== null && !ids.has(value.selectedMeterId)) throw failure("unexpected-response");
    let day = null;
    if (value.day !== null) {
      if (!value.connected || value.selectedMeterId === null || !value.day || !Array.isArray(value.day.intervals) || value.day.intervals.length > 100) throw failure("unexpected-response");
      const d = value.day;
      // Do not sanitize away provenance before a real-history consumer sees it.
      if (Object.hasOwn(d, "demo") && d.demo !== false) throw failure("unexpected-response");
      day = {date:d.date,timeZone:d.timeZone,start:d.start,end:d.end,expectedIntervals:d.expectedIntervals,
        receivedIntervals:d.receivedIntervals,missingIntervals:d.missingIntervals,complete:d.complete,
        intervals:d.intervals.map(row => ({start:row?.start,end:row?.end,kwh:row?.kwh,quality:row?.quality}))};
      try { root.EnergyDayAnalysis.summarize(day); } catch (_) { throw failure("unexpected-response"); }
    }
    if (!value.connected && (meters.length || value.selectedMeterId !== null || day || value.lastSyncAt !== null || value.nextSyncAt !== null || value.sessionExpiresAt !== null)) throw failure("unexpected-response");
    return {connected:value.connected,meters,selectedMeterId:value.selectedMeterId,day,
      lastSyncAt:value.lastSyncAt,nextSyncAt:value.nextSyncAt,sessionExpiresAt:value.sessionExpiresAt,retentionDays:30,storage:"memory"};
  }
  function create() {
    async function request(name, fields) {
      const base = new URL(root.location.href);
      const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname);
      if (base.username || base.password || !(base.protocol === "https:" || (base.protocol === "http:" && loopback))) throw failure("unsafe-origin");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(),60000);
      try {
        const response = await fetch(new URL("/api/wn/" + name, base), {
          method:name === "status" ? "GET" : "POST", credentials:"same-origin", cache:"no-store", redirect:"error",
          headers:name === "status" ? {Accept:"application/json"} : {Accept:"application/json","Content-Type":"application/json"},
          ...(name === "status" ? {} : {body:JSON.stringify(fields || {})}), signal:controller.signal
        });
        if (+response.headers.get("Content-Length") > 524288) throw failure("unexpected-response");
        const text = await response.text();
        if (text.length > 524288) throw failure("unexpected-response");
        let value;
        try { value = JSON.parse(text); } catch (_) { throw failure(response.status === 404 ? "unavailable" : "unexpected-response"); }
        if (!response.ok) throw failure(value?.error);
        if (name === "status") {
          if (typeof value?.available !== "boolean" || typeof value?.connected !== "boolean") throw failure("unexpected-response");
          return {available:value.available,connected:value.connected};
        }
        return snapshot(value);
      } catch (error) {
        if (error?.code && Object.hasOwn(messages,error.code)) throw error;
        throw failure("network");
      } finally { clearTimeout(timer); }
    }
    return Object.freeze({
      status:() => request("status"), session:() => request("session"),
      connect(credentials) {
        if (!credentials || !["clientId","clientSecret","apiKey"].every(key => validText(credentials[key],1024) && /^[!-~]+$/.test(credentials[key]))) return Promise.reject(failure("invalid-request"));
        return request("connect",{clientId:credentials.clientId,clientSecret:credentials.clientSecret,apiKey:credentials.apiKey});
      },
      select(meterId) {
        if (!validText(meterId,256)) return Promise.reject(failure("invalid-request"));
        return request("select",{meterId});
      },
      sync:() => request("sync"), disconnect:() => request("disconnect")
    });
  }
  root.EnergyDayClient = Object.freeze({create,snapshot});
})(globalThis);
