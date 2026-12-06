/* New Android household only. Never opens the legacy household or invoice store. */
(() => {
  "use strict";
  const MAX_TEXT = 1200000;
  let owner = null;
  const failure = () => Object.assign(new Error("Der geschützte App-Speicher ist gerade nicht verfügbar. Vorhandene Daten wurden nicht als gespeichert oder gelöscht bestätigt."), {code:"storage-unavailable"});
  const revision = value => typeof value === "string" && /^[a-f0-9]{32}-[0-9]{1,16}$/.test(value);
  const exact = (value, names) => value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value,name));
  function acquire(host = globalThis.HouseholdHost) {
    // Constructing an adapter is not permission to read a household. The explicit
    // own-overview action in android-boot supplies the first storage read.
    const token = {};owner = token;
    let active = true, seen = null;
    function check() {if (!active || owner !== token || !host) throw failure();}
    function response(method,text) {
      check();
      if (typeof host[method] !== "function") throw failure();
      let raw,value;
      try {raw = method === "read" ? host.read() : method === "write" ? host.write(text,seen) : host.remove(seen);}
      catch (_) {throw failure();}
      if (typeof raw !== "string" || raw.length > MAX_TEXT*6+256) throw failure();
      try {value = JSON.parse(raw);} catch (_) {throw failure();}
      if (value?.ok === false) {
        // A corrupt new record may be explicitly removed later. Never overwrite
        // it, and do not accept a revoked native owner without a revision.
        if (exact(value,["ok","revision"]) && revision(value.revision) && method === "read") return value;
        throw failure();
      }
      const fields = method === "read" ? ["ok","value","revision"] : ["ok","revision"];
      if (!exact(value,fields) || value.ok !== true || !revision(value.revision) ||
          (method === "read" && !(value.value === null || typeof value.value === "string" && value.value.length <= MAX_TEXT))) throw failure();
      return value;
    }
    const storageAdapter = Object.freeze({
      read() {
        const value = response("read");seen = value.revision;
        if (!value.ok) throw failure();
        return value.value;
      },
      changed() {
        check();if (seen === null) return false;
        const value = response("read");
        if (!value.ok) throw failure();
        return value.revision !== seen;
      },
      write(text) {
        check();if (seen === null || typeof text !== "string" || text.length > MAX_TEXT) throw failure();
        // No API keys, sessions, arbitrary fields or mixed households enter the new store.
        try {globalThis.EnergyLocalStore.normalize(JSON.parse(text));} catch (_) {throw failure();}
        const result = response("write",text);
        if (result.revision === seen) throw failure();
        seen = result.revision;
      },
      remove() {
        check();if (seen === null) throw failure();
        const result = response("remove");
        if (result.revision === seen) throw failure();
        seen = result.revision;
      }
    });
    return Object.freeze({storageAdapter,mode:"android-household",close() {
      active = false;seen = null;if (owner === token) owner = null;
    }});
  }
  globalThis.EnergyAndroidHousehold = Object.freeze({acquire});
})();
