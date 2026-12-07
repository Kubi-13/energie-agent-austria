/* Local meter-document capability. No network, general filesystem or profile access. */
(() => {
  "use strict";
  const meter = /^AT[0-9]{11}[0-9A-Z]{20}$/;
  const serial = /^(?=.*[0-9])[A-Z0-9][A-Z0-9-]{3,63}$/;
  const idPattern = /^[a-f0-9]{32}$/;
  const imageLimit = 4 * 1024 * 1024;
  const savedLimit = 640 * 1024;
  const archiveLimit = 20 * 1024 * 1024;
  const transferPlaintextLimit = Math.floor((8 * 1024 * 1024 - 512) * 3 / 4) - 16;
  const revision = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  let pending = null;
  const failure = () => Object.assign(new Error("Der Schritt konnte auf diesem Gerät nicht sicher abgeschlossen werden."), {code:"meter-documents-unavailable"});
  const resourceFailure = () => Object.assign(new Error("Dieser Schritt konnte wegen wenig Arbeitsspeicher oder zu vielen Daten nicht bestätigt werden. Öffne die Ansicht erneut und prüfe die gespeicherten Angaben. Größere Sicherungen kannst du im lokalen Browser am Computer öffnen."),{code:"backup-resource-limit"});
  const isResource = error => {try {const field=error&&typeof error==="object"?Object.getOwnPropertyDescriptor(error,"code"):null;return field&&Object.hasOwn(field,"value")&&field.value==="backup-resource-limit";}catch (_) {return false;}};
  const aborted = () => new DOMException("Vorgang beendet.", "AbortError");
  function exact(value, names) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    return keys.length === names.length && keys.every(key => names.includes(key) && Object.hasOwn(fields[key], "value"));
  }
  function jpeg(value, limit = imageLimit) {
    if (typeof value !== "string" || value.length > Math.ceil(limit / 3) * 4 + 23 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) throw failure();
    let bytes;
    try { bytes = atob(value.slice(23)); } catch (_) { throw failure(); }
    if (bytes.length < 4 || bytes.length > limit || bytes.charCodeAt(0) !== 255 || bytes.charCodeAt(1) !== 216 || bytes.charCodeAt(2) !== 255 || bytes.charCodeAt(bytes.length-2) !== 255 || bytes.charCodeAt(bytes.length-1) !== 217) throw failure();
    return value;
  }
  function text(value, limit) {
    if (typeof value !== "string" || value.length === 0 || value.length > limit || /[\x00-\x1f\x7f]/.test(value)) return false;
    for (let index=0;index<value.length;index++) {
      const code=value.charCodeAt(index);
      if (code>=0xd800 && code<=0xdbff) {const next=value.charCodeAt(++index);if (!(next>=0xdc00&&next<=0xdfff))return false;}
      else if(code>=0xdc00&&code<=0xdfff)return false;
    }
    return true;
  }
  function fields(value) {
    if (!(value.meterId === null || typeof value.meterId === "string" && meter.test(value.meterId)) ||
        !(value.serialNumber === null || typeof value.serialNumber === "string" && serial.test(value.serialNumber)) ||
        !(value.operatorId === null || typeof value.operatorId === "string" && /^[a-z0-9-]{1,64}$/.test(value.operatorId)) ||
        !(value.model === null || text(value.model,100)) || !(value.meterId || value.serialNumber)) throw failure();
    return {operatorId:value.operatorId,meterId:value.meterId,serialNumber:value.serialNumber,model:value.model};
  }
  function metadata(value) {
    if (!exact(value,["id","createdAt","operatorId","meterId","serialNumber","model"]) || !idPattern.test(value.id) ||
        !Number.isSafeInteger(value.createdAt) || value.createdAt < 0 || value.createdAt > 4102444800000) throw failure();
    return Object.freeze({id:value.id,createdAt:value.createdAt,...fields(value)});
  }
  function document(value) {
    if (!exact(value,["id","createdAt","operatorId","meterId","serialNumber","model","image"])) throw failure();
    const {image,...record}=value;
    return Object.freeze({...metadata(record),image:jpeg(image,savedLimit)});
  }
  function documents(value) {
    if (!Array.isArray(value) || value.length > 20) throw failure();
    const checked=value.map(document);
    if (new Set(checked.map(item=>item.id)).size !== checked.length || checked.reduce((sum,item)=>sum+item.image.length+2048,0)>archiveLimit) throw failure();
    return Object.freeze(checked);
  }
  function admitArchive(value) {
    if (!Array.isArray(value) || value.length > 20) throw failure();
    let size=512;
    for (const item of value) {
      const field=item&&typeof item==="object"?Object.getOwnPropertyDescriptor(item,"image"):null;
      if (!field || !Object.hasOwn(field,"value") || typeof field.value!=="string") throw failure();
      size+=field.value.length+4096;
      if(size>transferPlaintextLimit)throw resourceFailure();
    }
  }
  function counts(value,withRevision=false) {
    if (!exact(value,withRevision?["revision","imported","skipped","total"]:["imported","skipped","total"]) ||
        (withRevision && !revision(value.revision)) || [value.imported,value.skipped,value.total].some(n=>!Number.isSafeInteger(n)||n<0||n>20) || value.imported+value.skipped>20 || value.total<value.imported) throw failure();
    return Object.freeze({...value});
  }
  function result(command, value) {
    if (command === "decode") {
      if (!exact(value,["codes"]) || !Array.isArray(value.codes) || value.codes.length > 16) throw failure();
      return Object.freeze({codes:Object.freeze(value.codes.map(code => {
        if (!exact(code,["text","format"]) || typeof code.text !== "string" || code.text.length > 4096 || typeof code.format !== "string" || !/^[A-Z0-9_]{1,32}$/.test(code.format)) throw failure();
        return Object.freeze({text:code.text,format:code.format});
      }))});
    }
    if (command === "list") {
      if (!Array.isArray(value) || value.length > 20) throw failure();
      const entries=value.map(metadata);
      if (new Set(entries.map(entry=>entry.id)).size !== entries.length) throw failure();
      return Object.freeze(entries);
    }
    if (command === "load") {
      return document(value);
    }
    if (command === "snapshot") {
      if (!exact(value,["revision","documents"]) || !revision(value.revision)) throw failure();
      return Object.freeze({revision:value.revision,documents:documents(value.documents)});
    }
    if (command === "planRestore") return counts(value,true);
    if (command === "restore") return counts(value);
    if (command === "save") return metadata(value);
    if (command === "remove" || command === "clear") {
      if (!exact(value,["removed"]) || value.removed !== true) throw failure();
      return Object.freeze({removed:true});
    }
    if (command === "pdf") {
      if (exact(value,["cancelled"]) && value.cancelled === true) return Object.freeze({saved:false,cancelled:true});
      if (!exact(value,["saved"]) || value.saved !== true) throw failure();
      return Object.freeze({saved:true});
    }
    throw failure();
  }
  function available() {
    const host=globalThis.MeterDocumentsHost;
    return Boolean(host && typeof host.request === "function" && typeof host.cancel === "function");
  }
  function transfer(command, payload, {signal} = {}) {
    if (signal?.aborted) return Promise.reject(aborted());
    if (pending || !available()) return Promise.reject(failure());
    const host=globalThis.MeterDocumentsHost;
    let requestId;
    try {requestId=[...crypto.getRandomValues(new Uint8Array(16))].map(byte=>byte.toString(16).padStart(2,"0")).join("");}
    catch (_) {return Promise.reject(failure());}
    return new Promise((resolve,reject) => {
      let completed=false, timer;
      function finish(value,error) {
        if (completed) return;
        completed=true;clearTimeout(timer);removeEventListener("eaa-meter-documents",receive);signal?.removeEventListener("abort",cancel);
        payload=null;pending=null;
        if (error) reject(error);else resolve(value);
      }
      function cancel() {
        finish(null,aborted());
        try {host.cancel(requestId);} catch (_) {}
      }
      function receive(event) {
        const detail=event.detail;
        if (completed || detail?.requestId !== requestId) return;
        if (!exact(detail,["requestId","status","value"])) {finish(null,failure());return;}
        if (detail.status === "cancelled") {finish(command === "pdf" ? Object.freeze({saved:false,cancelled:true}) : null);return;}
        if (detail.status === "resource-limit") {finish(null,resourceFailure());return;}
        if (detail.status !== "ok") {finish(null,failure());return;}
        try {
          const value=result(command,detail.value);
          if (command === "load" && value.id !== payload.id) throw failure();
          if (command === "save" && ["operatorId","meterId","serialNumber","model"].some(name=>value[name] !== payload[name])) throw failure();
          if ((command === "planRestore" || command === "restore") && value.imported+value.skipped !== payload.documents.length) throw failure();
          finish(value);
        } catch (_) {finish(null,failure());}
      }
      pending={cancel};addEventListener("eaa-meter-documents",receive);signal?.addEventListener("abort",cancel,{once:true});
      timer=setTimeout(cancel,180000);
      if (signal?.aborted) {cancel();return;}
      try {host.request(command,JSON.stringify(payload),requestId);} catch (_) {finish(null,failure());}
    });
  }
  function checked(command, payload, options) {
    try {
      if (command === "decode") {
        if (!exact(payload,["image"])) throw failure();
        jpeg(payload.image);
      } else if (command === "save") {
        if (!exact(payload,["image","operatorId","meterId","serialNumber","model","confirmed"]) || payload.confirmed !== true) throw failure();
        jpeg(payload.image);fields(payload);
      } else if (["load","remove","pdf"].includes(command)) {
        if (!exact(payload,command === "load" ? ["id"] : ["id","confirmed"]) || !idPattern.test(payload.id) || (command !== "load" && payload.confirmed !== true)) throw failure();
      } else if (command === "clear") {
        if (!exact(payload,["confirmed"]) || payload.confirmed !== true) throw failure();
      } else if (command === "planRestore" || command === "restore") {
        if (!exact(payload,command === "restore"?["documents","expectedRevision","confirmed"]:["documents"]) ||
            (command === "restore" && (payload.confirmed !== true || !revision(payload.expectedRevision)))) throw failure();
        admitArchive(payload.documents);documents(payload.documents);
      } else if (!exact(payload,[])) throw failure();
      return transfer(command,payload,options);
    } catch (error) {return Promise.reject(isResource(error) ? resourceFailure() : failure());}
  }
  addEventListener("pagehide",()=>pending?.cancel());
  globalThis.EnergyMeterDocumentsPlatform=Object.freeze({available,
    decode:(image,options)=>checked("decode",{image},options),
    list:options=>checked("list",{},options),
    load:(id,options)=>checked("load",{id},options),
    save:(value,options)=>checked("save",value,options),
    remove:(id,options)=>checked("remove",{id,confirmed:true},options),
    pdf:(id,options)=>checked("pdf",{id,confirmed:true},options),
    clear:(value,options)=>checked("clear",value,options),
    snapshot:options=>checked("snapshot",{},options),
    planRestore:(value,options)=>checked("planRestore",{documents:value},options),
    restore:(value,options)=>checked("restore",value,options)
  });
})();
