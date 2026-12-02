/* Native persistence port. No browser-storage fallback and no network capability. */
(() => {
  "use strict";
  const MAX_TEXT = 1200000;
  function failure() {
    const error = new Error("Der geschützte App-Speicher ist gerade nicht verfügbar. Vorhandene Daten wurden nicht als gespeichert oder gelöscht bestätigt.");
    error.code = "storage-unavailable";
    return error;
  }
  function acquire(host = globalThis.EnergyAndroidHost) {
    let active = true;
    function call(method, text) {
      if (!active || !host || typeof host[method] !== "function") throw failure();
      let raw;
      try { raw = method === "write" ? host.write(text) : host[method](); }
      catch (_) { throw failure(); }
      if (typeof raw !== "string" || raw.length > MAX_TEXT * 6 + 64) throw failure();
      let reply;
      try { reply = JSON.parse(raw); } catch (_) { throw failure(); }
      if (!reply || typeof reply !== "object" || Array.isArray(reply) || reply.ok !== true ||
          Object.keys(reply).some(key => !["ok", ...(method === "read" ? ["value"] : [])].includes(key))) throw failure();
      if (method === "read") {
        if (!(reply.value === null || (typeof reply.value === "string" && reply.value.length <= MAX_TEXT))) throw failure();
        return reply.value;
      }
    }
    const storageAdapter = Object.freeze({
      read: () => call("read"),
      write(text) {
        if (typeof text !== "string" || text.length > MAX_TEXT) throw failure();
        call("write", text);
      },
      remove: () => call("remove")
    });
    return Object.freeze({storageAdapter, mode: "android", close() { active = false; }});
  }
  globalThis.EnergyAndroidPlatform = Object.freeze({acquire});
})();
