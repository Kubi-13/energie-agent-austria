(() => {
  "use strict";
  const tokenPattern = /^[0-9a-f]{32}$/;
  const token = value => typeof value === "string" && tokenPattern.test(value);
  const fail = () => {throw Error("Die Wohnungsbox hat keine passende Simulationsantwort geliefert.");};
  const record = value => {if (!value || typeof value !== "object" || Array.isArray(value)) fail();return value;};
  const integer = value => {if (!Number.isSafeInteger(value) || value < 0) fail();return value;};
  const flag = value => {if (typeof value !== "boolean") fail();return value;};
  const text = value => {if (typeof value !== "string" || !value || value.length > 100) fail();return value;};
  const days = value => {if (![30,90,365].includes(value)) fail();return value;};
  function device(value) {
    const data=record(value);
    return {id:text(data.id),name:text(data.name),powered:flag(data.powered),retentionDays:days(data.retentionDays)};
  }
  function snapshot(input) {
    const data=record(input);
    if (data.simulation !== true) fail();
    const basement=device(data.basement), hub=device(data.hub), deletion=record(data.deletion);
    basement.rows=integer(data.basement.rows);
    if (!Array.isArray(data.hub.rows) || data.hub.rows.length > 35136) fail();
    let previous=-1;
    const sequences=new Set();
    hub.rows=data.hub.rows.map(value => {
      const row=record(value), time=integer(row.time), sequence=integer(row.sequence);
      if (time <= previous || time % 900000 || sequence < 1 || sequences.has(sequence) ||
          typeof row.kwh !== "number" || !Number.isFinite(row.kwh) || row.kwh < 0) fail();
      previous=time;sequences.add(sequence);
      return {time,kwh:row.kwh,sequence};
    });
    if (!["none","waiting","complete"].includes(deletion.state)) fail();
    return {simulation:true,now:integer(data.now),paired:flag(data.paired),linkUp:flag(data.linkUp),basement,hub,
      pendingRows:integer(data.pendingRows),policyPending:flag(data.policyPending),lastDelivery:data.lastDelivery === null ? null : integer(data.lastDelivery),
      deletion:{state:deletion.state,basementConfirmed:flag(deletion.basementConfirmed),hubConfirmed:flag(deletion.hubConfirmed)},
      sequence:integer(data.sequence)};
  }
  function create({href=location.href} = {}) {
    const base=new URL(href);
    const secure=base.protocol === "https:" || (base.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(base.hostname));
    const clientId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b => b.toString(16).padStart(2,"0")).join("");
    function parseInvitation(value) {
      if (typeof value !== "string" || value.length > 2048) throw Error("Bitte die aktuelle Demokarte dieser Wohnungsbox verwenden.");
      let url;
      try {url=new URL(value.trim());} catch {throw Error("Bitte die aktuelle Demokarte dieser Wohnungsbox verwenden.");}
      const match=/^#bruecke=([0-9a-f]{32})$/.exec(url.hash);
      if (url.origin !== base.origin || url.pathname !== "/bridge.html" || url.search || url.username || url.password || !match) {
        throw Error("Diese Karte gehört nicht zu dieser Simulation. Bitte die hier angezeigte Demokarte verwenden.");
      }
      return match[1];
    }
    async function request(path, body) {
      if (!secure) {
        const error=Error("Für ein zweites Gerät muss die Simulation über eine vorbereitete HTTPS-Adresse erreichbar sein.");error.status=426;throw error;
      }
      const controller=new AbortController(), timer=setTimeout(() => controller.abort(),9000);
      try {
        const response=await fetch(new URL(path,base.origin),{method:body ? "POST" : "GET",cache:"no-store",credentials:"omit",redirect:"error",
          ...(body ? {headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {}),signal:controller.signal});
        if (!response.ok) {
          const messages={400:"Diese Simulationsaktion ist ungültig.",403:"Die Simulation darf nur auf ihrer eigenen Seite bedient werden.",
            404:"Die Simulation ist auf diesem Server noch nicht gestartet.",409:"Diese Aktion passt nicht zum aktuellen Zustand. Bitte die Anzeige erneut prüfen.",
            410:"Die Demokarte oder Bestätigung ist abgelaufen. Bitte eine neue erzeugen.",426:"Öffne die vorbereitete HTTPS-Adresse der Simulation.",
            503:"Die Simulation ist auf diesem Server noch nicht gestartet."};
          const error=Error(messages[response.status] || "Die Simulation ist gerade nicht erreichbar.");error.status=response.status;throw error;
        }
        return record(await response.json());
      } finally {clearTimeout(timer);}
    }
    async function status() {return snapshot(await request("/api/bridge/status"));}
    async function action(name, fields={}) {
      record(fields);
      const exact=keys => {if (Object.keys(fields).some(key => !keys.includes(key)) || keys.some(key => !(key in fields))) throw Error("Ungültige Simulationsaktion.");};
      let body={action:name};
      switch (name) {
        case "invite": case "erase-prepare": case "restart": exact([]);break;
        case "pair": exact(["invitation"]);if (!token(fields.invitation)) throw Error("Die Demokarte ist ungültig.");body.invitation=fields.invitation;body.client=clientId;break;
        case "advance": exact(["quarters"]);if (!Number.isInteger(fields.quarters) || fields.quarters < 1 || fields.quarters > 96) throw Error("Bitte höchstens einen Beispieltag weitergehen.");body.quarters=fields.quarters;break;
        case "link": exact(["up"]);body.up=flag(fields.up);break;
        case "power": exact(["device","on"]);if (!["basement","hub"].includes(fields.device)) throw Error("Unbekanntes Simulationsgerät.");body.device=fields.device;body.on=flag(fields.on);break;
        case "retention": exact(["days"]);body.days=days(fields.days);break;
        case "erase": exact(["confirmation"]);if (!token(fields.confirmation)) throw Error("Bitte die Löschung erneut bestätigen.");body.confirmation=fields.confirmation;break;
        default: throw Error("Unbekannte Simulationsaktion.");
      }
      const data=await request("/api/bridge/action",body);
      if (name === "invite") {
        if (!token(data.invitation) || data.expiresIn !== 900 || parseInvitation(data.qrUrl) !== data.invitation ||
            typeof data.qrSvg !== "string" || data.qrSvg.length > 100000 || !data.qrSvg.startsWith("<svg ") ||
            /<script|<foreignObject|\bon\w+\s*=|\bhref\s*=|<!/i.test(data.qrSvg)) fail();
        return {invitation:data.invitation,expiresIn:900,qrUrl:data.qrUrl,qrSvg:data.qrSvg,status:snapshot(data.status)};
      }
      if (name === "erase-prepare") {
        if (!token(data.confirmation) || data.expiresIn !== 120) fail();
        return {confirmation:data.confirmation,expiresIn:120,status:snapshot(data.status)};
      }
      return snapshot(data);
    }
    return {status,action,parseInvitation,invitation:null,invitationError:null};
  }
  globalThis.EnergyBridgeClient=Object.freeze({create,snapshot});
})();
