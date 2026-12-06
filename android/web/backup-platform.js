/* Local file picker for encrypted backups and a separate measurement CSV export. */
(() => {
  "use strict";
  // Android handoff ceiling; the cross-platform ciphertext format remains 32 MiB.
  const maxBytes = 8 * 1024 * 1024;
  const maxPlaintextBytes = Math.floor((maxBytes - 512) * 3 / 4) - 16;
  const error = () => Object.assign(new Error("Die Sicherungsdatei konnte nicht sicher gelesen oder gespeichert werden. Wähle einen lokalen Ordner auf diesem Gerät."), {code:"backup-file-unavailable"});
  const resourceError = () => Object.assign(new Error("Diese Sicherung ist für die Android-App zu groß oder der Arbeitsspeicher reicht nicht. Öffne größere Sicherungen im lokalen Browser am Computer. Deine gespeicherten Daten bleiben unverändert."), {code:"backup-resource-limit"});
  const isResource = failure => {try {const field=failure&&typeof failure==="object"?Object.getOwnPropertyDescriptor(failure,"code"):null;return field&&Object.hasOwn(field,"value")&&field.value==="backup-resource-limit";}catch (_) {return false;}};
  const aborted = () => new DOMException("Vorgang beendet.", "AbortError");
  const own = (value, names) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    return keys.length === names.length && keys.every(key => names.includes(key) && Object.hasOwn(fields[key], "value"));
  };
  function envelope(text) {
    if (typeof text === "string" && text.length > maxBytes) throw resourceError();
    if (typeof text !== "string" || text.length > maxBytes || text.length < 150 || !text.startsWith("EAA-BACKUP-1:") || /[^\x20-\x7e]/.test(text)) throw error();
    let value;
    try { value = JSON.parse(text.slice(13)); } catch { throw error(); }
    if (!own(value,["format","version","kdf","cipher","salt","iv","data"]) || value.format !== "EAA-BACKUP" || value.version !== 1 || value.kdf !== "HKDF-SHA256" || value.cipher !== "AES-256-GCM" ||
        typeof value.salt !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.salt) || typeof value.iv !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(value.iv) ||
        typeof value.data !== "string" || !/^[A-Za-z0-9_-]{22,}$/.test(value.data)) throw error();
    const tail = value.data.at(-1), remainder = value.data.length % 4;
    if (!"AEIMQUYcgkosw048".includes(value.salt.at(-1)) || remainder === 1 ||
        (remainder === 2 && !"AQgw".includes(tail)) || (remainder === 3 && !"AEIMQUYcgkosw048".includes(tail))) throw error();
    // The pinned writer is canonical. Refuse duplicates, alternate encodings and
    // unreviewed metadata instead of letting the native picker touch that file.
    const canonical = "EAA-BACKUP-1:" + JSON.stringify({format:value.format,version:value.version,kdf:value.kdf,cipher:value.cipher,salt:value.salt,iv:value.iv,data:value.data});
    if (canonical !== text) throw error();
    return text;
  }
  let pending = null;
  function transfer(mode, text, {signal} = {}) {
    if (signal?.aborted) return Promise.reject(aborted());
    if (pending) return Promise.reject(error());
    const bridge = globalThis.BackupHost;
    if (!bridge || typeof bridge.open !== "function" || typeof bridge.save !== "function" || typeof bridge.cancel !== "function") return Promise.reject(error());
    if (mode === "measurements" && typeof bridge.saveMeasurements !== "function") return Promise.reject(error());
    if (mode === "save") { try { text = envelope(text); } catch (failure) { return Promise.reject(isResource(failure) ? resourceError() : error()); } }
    let requestId;
    try { requestId = [...crypto.getRandomValues(new Uint8Array(16))].map(byte=>byte.toString(16).padStart(2,"0")).join(""); }
    catch { return Promise.reject(error()); }
    return new Promise((resolve,reject) => {
      let completed = false, timer;
      function finish(value,failure) {
        if (completed) return;
        completed = true;clearTimeout(timer);removeEventListener("eaa-backup-file",receive);signal?.removeEventListener("abort",cancel);
        pending = null;text = null;
        if (failure) reject(failure);else resolve(value);
      }
      function cancel() {
        finish(null,aborted());
        try { bridge.cancel(requestId); } catch { /* No native errors exposed. */ }
      }
      function receive(event) {
        const detail = event.detail;
        if (completed || detail?.requestId !== requestId) return;
        const expected = mode === "open" && detail.status === "ok" ? ["requestId","status","text"] : ["requestId","status"];
        if (!own(detail,expected)) { finish(null,error());return; }
        if (detail.status === "cancelled") { finish(mode === "open" ? null : Object.freeze({saved:false,cancelled:true}));return; }
        if (detail.status === "resource-limit") { finish(null,resourceError());return; }
        if (detail.status !== "ok") { finish(null,error());return; }
        if (mode !== "open") { finish(Object.freeze({saved:true}));return; }
        try { finish(envelope(detail.text)); } catch (failure) { finish(null,isResource(failure) ? resourceError() : error()); }
      }
      pending = {cancel};addEventListener("eaa-backup-file",receive);signal?.addEventListener("abort",cancel,{once:true});
      timer = setTimeout(cancel,180000);
      if (signal?.aborted) { cancel();return; }
      try {
        if (mode === "open") bridge.open(requestId);
        else if (mode === "measurements") bridge.saveMeasurements(text,requestId);
        else bridge.save(text,requestId);
      }
      catch { finish(null,error()); }
    });
  }
  addEventListener("pagehide",()=>pending?.cancel());
  globalThis.EnergyBackupPlatform = Object.freeze({files:Object.freeze({
    maxFileBytes:maxBytes, maxPlaintextBytes,
    open: options=>transfer("open",null,options),
    save: (text,options)=>transfer("save",text,options)
  }), saveMeasurements:(text,options)=>transfer("measurements",text,options)});
})();
