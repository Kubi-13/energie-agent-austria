/* Offline rehearsal only. No account, network, persistent grant or personal data. */
(() => {
  "use strict";
  const states = new Set(["waiting", "granted", "rejected", "timeout", "expired", "revoked"]);
  const titles = Object.freeze({idle: "Noch nicht angefragt", waiting: "Wartet auf Freigabe", granted: "Im Beispiel freigegeben", rejected: "Abgelehnt", timeout: "Wartezeit vorbei", expired: "Freigabe abgelaufen", revoked: "Freigabe widerrufen"});

  // Future provider adapters must supply a bundled origin policy. This function
  // validates a URL; it never opens it or sends the request to a WebView.
  function validatePortalApprovalUrl(value, allowedOrigins) {
    if (typeof value !== "string" || value.length > 4096 || /[\s\\]/.test(value) || !Array.isArray(allowedOrigins) || !allowedOrigins.length) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password || url.hash || url.port || url.hostname.endsWith(".") || /^\d+(?:\.\d+){3}$/.test(url.hostname) || url.hostname.includes(":")) return null;
      const approved = allowedOrigins.some(origin => {
        if (typeof origin !== "string") return false;
        const parsed = new URL(origin);
        return origin === parsed.origin && parsed.protocol === "https:" && !parsed.port && parsed.origin === url.origin;
      });
      return approved ? url.href : null;
    } catch (_) {return null;}
  }

  function create({adapter, now = Date.now, timeoutMs = 120000} = {}) {
    if (!adapter || adapter.mode !== "example" || !["request", "read", "cancel"].every(key => typeof adapter[key] === "function") || typeof now !== "function" || !Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 300000) throw Error("example-adapter-required");
    let active = true, generation = 0, requestId = null, startedAt = null, status = "idle", expiresAt = null;
    function snapshot() {
      if (active && status === "waiting" && now() >= startedAt + timeoutMs) {status = "timeout";generation++;}
      if (active && status === "granted" && expiresAt !== null && now() >= expiresAt) {status = "expired";generation++;}
      return Object.freeze({mode: "example", status, label: titles[status], expiresAt});
    }
    function accept(value, token, id) {
      if (!active || token !== generation || requestId !== id || status !== "waiting" && status !== "granted") return snapshot();
      snapshot();
      if (token !== generation) return snapshot();
      if (!value || value.mode !== "example" || value.requestId !== id || !states.has(value.status)) throw Error("unexpected-example-response");
      const until = value.expiresAt;
      if (value.status === "granted" && (!Number.isFinite(until) || until <= now())) throw Error("expired-example-response");
      status = value.status;expiresAt = status === "granted" ? until : null;
      return snapshot();
    }
    async function request() {
      if (!active) throw Error("flow-closed");
      cancel();const token = ++generation, id = "example-" + token;
      requestId = id;startedAt = now();status = "waiting";
      try {return accept(await adapter.request(id), token, id);}
      catch (_) {if (active && token === generation) {status = "rejected";expiresAt = null;}return snapshot();}
    }
    async function refresh() {
      if (!active || !requestId || !["waiting", "granted"].includes(snapshot().status)) return snapshot();
      const token = generation, id = requestId;
      try {return accept(await adapter.read(id), token, id);}
      catch (_) {if (active && token === generation) {status = "rejected";expiresAt = null;}return snapshot();}
    }
    function cancel() {
      const id = requestId;generation++;requestId = null;startedAt = null;status = "idle";expiresAt = null;
      if (id) {try {adapter.cancel(id);} catch (_) {}}
      return snapshot();
    }
    return Object.freeze({request, refresh, snapshot, cancel, destroy() {cancel();active = false;}});
  }

  function createExample({now = Date.now, timeoutMs = 120000} = {}) {
    let record = null;
    const adapter = Object.freeze({mode: "example", request(id) {record = {mode: "example", requestId: id, status: "waiting", expiresAt: null};return {...record};}, read(id) {return record?.requestId === id ? {...record} : null;}, cancel(id) {if (record?.requestId === id) record = null;}});
    const flow = create({adapter, now, timeoutMs});
    // These are synthetic provider answers, used only inside the labelled demo.
    async function respond(status) {
      const before = flow.snapshot();
      if (!record || !states.has(status) || !["waiting", "granted"].includes(before.status)) return before;
      record = {...record, status, expiresAt: status === "granted" ? now() + 86400000 : null};
      return flow.refresh();
    }
    return Object.freeze({...flow, respond});
  }
  globalThis.EnergyConsentFlow = Object.freeze({create, createExample, validatePortalApprovalUrl});
})();
