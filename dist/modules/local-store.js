/* Platform port: the core never uses browser storage directly. No credentials. */
(() => {
  "use strict";
  const KEY = "at.energieagent.local.v1", DAY = 86400000;
  const bad = () => { throw new Error("Die lokalen Daten sind nicht lesbar. Sie wurden nicht überschrieben."); };
  function exact(value, keys) {
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) bad();
  }
  function emptyContract() { return {supplier:"",tariff:"",networkOperator:"",contractNumber:"",validFrom:"",validUntil:""}; }
  function contract(value = emptyContract()) {
    exact(value,Object.keys(emptyContract()));
    const result={...emptyContract(),...value};
    for (const text of Object.values(result)) if (typeof text!=="string" || text.length>200 || /[\x00-\x1f\x7f]/.test(text)) bad();
    for (const key of ["validFrom","validUntil"]) {
      const date=result[key];
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date+"T00:00:00Z")) || new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)) bad();
    }
    if (result.validFrom && result.validUntil && result.validFrom>result.validUntil) bad();
    return result;
  }
  function nightTrial(value, now) {
    if (value === undefined || value === null) return null;
    if (!value || typeof value !== "object" || Array.isArray(value)) bad();
    const fields = Object.getOwnPropertyDescriptors(value);
    if (Reflect.ownKeys(fields).length !== 2 || !Object.hasOwn(fields, "kind") || !Object.hasOwn(fields, "startDate") ||
        Reflect.ownKeys(fields).some(key => !Object.hasOwn(fields[key], "value"))) bad();
    const kind = fields.kind.value, startDate = fields.startDate.value;
    if (kind !== "night-use" || typeof startDate !== "string") bad();
    try { if (EnergyDayAnalysis.bounds(startDate).start > now || startDate < "1970-01-01") bad(); }
    catch { bad(); }
    return {kind, startDate};
  }
  function invoiceSetup(value,boundMeterId) {
    if(value===undefined||value===null)return null;
    if(!value||typeof value!=="object"||Array.isArray(value))bad();
    const fields=Object.getOwnPropertyDescriptors(value);
    if(Reflect.ownKeys(fields).length!==2||!Object.hasOwn(fields,"meterId")||!Object.hasOwn(fields,"operatorId")||
        Reflect.ownKeys(fields).some(key=>!Object.hasOwn(fields[key],"value")))bad();
    const meterId=fields.meterId.value,operatorId=fields.operatorId.value;
    if(typeof meterId!=="string"||!/^AT[0-9]{11}[0-9A-Z]{20}$/.test(meterId)||typeof operatorId!=="string")bad();
    const entries=globalThis.EnergyOperatorDirectory?.entries;
    if(operatorId!=="other"&&(!Array.isArray(entries)||!entries.some(entry=>entry.id===operatorId)))bad();
    if(boundMeterId!==null&&meterId!==boundMeterId)bad();
    return {meterId,operatorId};
  }
  function blank() { return {version:1,meterId:null,invoiceSetup:null,settings:{retentionDays:30,priceCt:null,agentEnabled:true,simpleView:false,nightTrial:null},contract:emptyContract(),entries:[]}; }
  function normalize(value, now = Date.now()) {
    exact(value,["version","meterId","invoiceSetup","settings","contract","entries"]);
    if (value.version !== 1 || !(value.meterId === null || (typeof value.meterId === "string" && /^AT[0-9A-Z]{31}$/.test(value.meterId))) ||
        !Array.isArray(value.entries) || value.entries.length > 32 || !Number.isSafeInteger(now)) bad();
    exact(value.settings,["retentionDays","priceCt","agentEnabled","simpleView","nightTrial"]);
    const price = value.settings.priceCt;
    if (value.settings.retentionDays !== 30 || !(price === null || (typeof price === "number" && Number.isFinite(price) && price >= 0 && price <= 1000))) bad();
    const agentEnabled=value.settings.agentEnabled===undefined ? true : value.settings.agentEnabled;
    const simpleView=value.settings.simpleView===undefined ? false : value.settings.simpleView;
    if (typeof agentEnabled!=="boolean" || typeof simpleView!=="boolean") bad();
    const trial=nightTrial(value.settings.nightTrial,now);
    const setupField=Object.getOwnPropertyDescriptor(value,"invoiceSetup");
    if(setupField&&!Object.hasOwn(setupField,"value"))bad();
    const setup=invoiceSetup(setupField?.value,value.meterId);
    const details=contract(value.contract);
    const dates = new Set(), entries = [];
    for (const entry of value.entries) {
      exact(entry,["sourceId","receivedAt","day"]);
      // Persisted provenance comes from the fixed, reviewed source policy, not
      // from installed adapters or a live login. History must remain readable offline.
      try { globalThis.EnergySourceRegistry.providerDefinition(entry.sourceId); } catch { bad(); }
      if (value.meterId === null || !Number.isSafeInteger(entry.receivedAt) || entry.receivedAt > now || entry.receivedAt < 0) bad();
      const d = entry.day;
      exact(d,["date","timeZone","start","end","expectedIntervals","receivedIntervals","missingIntervals","complete","intervals"]);
      if (!Array.isArray(d.intervals) || d.intervals.length > 100 || d.end > now) bad();
      for (const row of d.intervals) exact(row,["start","end","kwh","quality"]);
      try { EnergyDayAnalysis.validateDay(d); } catch { bad(); }
      if (dates.has(d.date)) bad();
      dates.add(d.date);
      // Remove old measurement days as well as old cached responses. No hidden anchor.
      if (d.end <= now - 30 * DAY || entry.receivedAt <= now - 30 * DAY) continue;
      entries.push({sourceId:entry.sourceId,receivedAt:entry.receivedAt,day:{date:d.date,timeZone:d.timeZone,start:d.start,end:d.end,
        expectedIntervals:d.expectedIntervals,receivedIntervals:d.receivedIntervals,missingIntervals:d.missingIntervals,complete:d.complete,
        intervals:d.intervals.map(row=>({start:row.start,end:row.end,kwh:row.kwh,quality:row.quality}))}});
    }
    entries.sort((a,b)=>a.day.start-b.day.start);
    // Measurement expiry must not release the household's confirmed meter binding.
    // Only an explicit clear resets that identity before another meter is accepted.
    return {version:1,meterId:value.meterId,invoiceSetup:setup,settings:{retentionDays:30,priceCt:price,agentEnabled,simpleView,nightTrial:trial},contract:details,entries};
  }
  function browserAdapter(storage) {
    // Lazy access: blocked storage must not stop the RAM-only application.
    const get = () => storage === undefined ? globalThis.localStorage : storage;
    let seen=null, deletion=null, initialized=false;
    function read() {
      seen=get().getItem(KEY);deletion=get().getItem(KEY+".deletion");initialized=true;return seen;
    }
    function changed() { return initialized && (get().getItem(KEY)!==seen || get().getItem(KEY+".deletion")!==deletion); }
    return Object.freeze({read,changed,
      write(text) {
        if (changed()) throw new Error("Die Daten wurden in einem anderen Fenster geändert.");
        get().setItem(KEY,text);seen=text;deletion=get().getItem(KEY+".deletion");initialized=true;
      },
      remove() {
        // A non-personal marker prevents a stale open tab from silently restoring a deleted profile.
        get().setItem(KEY+".deletion",String(Date.now())+"-"+Math.random().toString(36).slice(2));
        get().removeItem(KEY);read();
      }});
  }
  function memoryAdapter() {
    let text = null;
    return Object.freeze({read:()=>text,write:value=>{text=value;},remove:()=>{text=null;}});
  }
  function create({adapter = memoryAdapter(),clock = Date.now,defaultSimpleView = false,deferMaintenanceWrites = false} = {}) {
    if (typeof deferMaintenanceWrites !== "boolean") bad();
    function freshModel() {
      const next = blank();
      next.settings.simpleView = defaultSimpleView === true;
      return next;
    }
    let model = freshModel(), remembered = false, storageStatus = "memory", loaded = false, blocked = false, revision=0;
    // Recovery may inspect a destination before the user confirms replacement.
    // Normalize/prune that preview in RAM, then resume normal maintenance only
    // after a successful explicit mutation. Cancelled recovery never rewrites it.
    let maintenanceDeferred = deferMaintenanceWrites;
    function state() { return {data:normalize(model,clock()),remembered,storageStatus,revision}; }
    function load() {
      if (loaded) return maintain();
      loaded = true;
      model=freshModel();remembered=false;blocked=false;storageStatus="memory";revision++;
      try {
        const text = adapter.read();
        if (text !== null && text !== undefined) {
          if (typeof text !== "string" || text.length > 1200000) bad();
          model = normalize(JSON.parse(text),clock());
          remembered = true;
          // Reopening unchanged confirmed data needs no new write or revision.
          // Retention and format normalization still persist actual changes.
          const normalized = JSON.stringify(model);
          if (!maintenanceDeferred && normalized !== text) adapter.write(normalized);
          storageStatus = "saved";
        }
      } catch (_) {
        blocked = true;
        storageStatus = "unavailable";
      }
      return state();
    }
    function maintain() {
      try { if (adapter.changed?.()) { loaded=false;return load(); } }
      catch { storageStatus="unavailable";blocked=true; }
      const next = normalize(model,clock()), changed = JSON.stringify(next) !== JSON.stringify(model);
      model = next;
      if (remembered && changed && !maintenanceDeferred) {
        try { adapter.write(JSON.stringify(model)); storageStatus="saved"; }
        catch { storageStatus="unavailable"; blocked=true; }
      }
      return state();
    }
    function save(value) {
      if (adapter.changed?.()) { loaded=false;load();throw new Error("Die Daten wurden in einem anderen Fenster geändert. Bitte prüfe die aktuelle Ansicht."); }
      const next = normalize(value,clock());
      if (remembered) {
        if (blocked) throw new Error("Der Gerätespeicher ist nicht verfügbar. Bitte behebe das Speicherproblem oder lösche diese lokalen App-Daten.");
        try { adapter.write(JSON.stringify(next)); }
        catch { storageStatus="unavailable"; throw new Error("Die Änderung konnte nicht auf diesem Gerät gespeichert werden."); }
      }
      model = next;maintenanceDeferred = false;
      revision++;
      return state();
    }
    function setRemember(value) {
      if (typeof value !== "boolean") bad();
      if (value && adapter.changed?.()) { loaded=false;load();throw new Error("Die Daten wurden in einem anderen Fenster geändert. Bitte prüfe die aktuelle Ansicht."); }
      if (blocked && value) throw new Error("Der Gerätespeicher kann gerade nicht sicher verwendet werden. Die App arbeitet vorerst ohne dauerhafte Speicherung.");
      const next = normalize(model,clock());
      try { value ? adapter.write(JSON.stringify(next)) : adapter.remove(); }
      catch { storageStatus="unavailable"; throw new Error("Die Speicherwahl konnte nicht geändert werden. Vorhandene gespeicherte Daten wurden nicht als gelöscht bestätigt."); }
      model=next; remembered=value; blocked=false; storageStatus=value ? "saved" : "memory";maintenanceDeferred=false;
      revision++;
      return state();
    }
    function clear() {
      try { adapter.remove(); }
      catch { storageStatus="unavailable"; throw new Error("Die gespeicherten Daten konnten nicht gelöscht werden. Bitte entferne die Websitedaten in den Browser-Einstellungen."); }
      model=freshModel(); remembered=false; blocked=false; storageStatus="memory";maintenanceDeferred=false;revision++;
      return state();
    }
    return Object.freeze({load,maintain,save,setRemember,clear,defaultSimpleView:defaultSimpleView === true});
  }
  globalThis.EnergyLocalStore = Object.freeze({KEY,blank,normalize,create,browserAdapter,memoryAdapter});
})();
