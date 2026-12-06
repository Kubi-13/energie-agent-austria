/* Fixed local invoice/meter-image adapter. No legacy profile, account, filesystem or network access. */
(() => {
  "use strict";
  const operators = new Set(["wienernetze", "netz-noe", "netz-burgenland", "kaernten-netz", "netz-ooe", "salzburg-netz", "energienetze-steiermark", "tinetz", "vorarlberg-netz", "evk", "other"]);
  const meterPattern = /^AT[0-9]{11}[0-9A-Z]{20}$/;
  const failure = code => Object.assign(new Error("Dieser Schritt konnte auf dem Gerät nicht abgeschlossen werden."), {code});
  let pending = null, setupRevision = 0;
  function validate(value, expectedKeys) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw failure("invalid-invoice-setup");
    const descriptors = Object.getOwnPropertyDescriptors(value);
    if (Reflect.ownKeys(descriptors).length !== expectedKeys.length || Reflect.ownKeys(descriptors).some(key => !expectedKeys.includes(key) || !Object.hasOwn(descriptors[key], "value"))) throw failure("invalid-invoice-setup");
    if (typeof value.meterId !== "string" || !meterPattern.test(value.meterId) || !operators.has(value.operatorId)) throw failure("invalid-invoice-setup");
  }
  function reply(text) {
    if (typeof text !== "string" || text.length > 1024) throw failure("invoice-storage-unavailable");
    let result;
    try { result = JSON.parse(text); } catch { throw failure("invoice-storage-unavailable"); }
    if (!result || result.ok !== true) throw failure("invoice-storage-unavailable");
    return result;
  }
  function store() {
    const bridge = globalThis.InvoiceSetupHost;
    if (!bridge || typeof bridge.read !== "function" || typeof bridge.save !== "function" || typeof bridge.clear !== "function") throw failure("invoice-storage-unavailable");
    return bridge;
  }
  function readSetupValue() {
    const response = reply(store().read());
    if (response.value === null) return null;
    if (typeof response.value !== "string" || response.value.length > 256) throw failure("invoice-storage-unavailable");
    let value;
    try { value = JSON.parse(response.value); } catch { throw failure("invoice-storage-unavailable"); }
    validate(value, ["version", "meterId", "operatorId"]);
    if (value.version !== 1) throw failure("invalid-invoice-setup");
    return Object.freeze({version: 1, meterId: value.meterId, operatorId: value.operatorId});
  }
  async function readSetup() { return readSetupValue(); }
  async function snapshotSetup() { return {data:readSetupValue(),revision:setupRevision}; }
  async function saveSetup(value) {
    validate(value, ["meterId", "operatorId", "confirmed"]);
    if (value.confirmed !== true) throw failure("invoice-confirmation-required");
    const setup = Object.freeze({version: 1, meterId: value.meterId, operatorId: value.operatorId});
    reply(store().save(JSON.stringify(setup)));
    setupRevision++;
    return setup;
  }
  async function clearSetup() { reply(store().clear()); setupRevision++;return null; }
  async function restoreSetup(value,{expectedRevision,expectedText,signal,isActive}={}) {
    if(value!==null) { validate(value,["version","meterId","operatorId"]);if(value.version!==1)throw failure("invalid-invoice-setup"); }
    if(!Number.isSafeInteger(expectedRevision)||typeof expectedText!=="string"||typeof isActive!=="function")throw failure("backup-confirmation-required");
    // No await between the comparison and the synchronous local bridge commit.
    if(signal?.aborted||!isActive())throw failure("backup-cancelled");
    const before=readSetupValue();
    if(setupRevision!==expectedRevision||JSON.stringify(before)!==expectedText)throw failure("backup-target-changed");
    if(value===null)reply(store().clear());else reply(store().save(JSON.stringify(value)));
    setupRevision++;
    return value;
  }
  function capture({mode = "camera", signal, purpose = "invoice"} = {}) {
    if (!["camera", "file"].includes(mode) || !["invoice", "meter"].includes(purpose)) return Promise.reject(failure("image-unavailable"));
    let abortBinding = null;
    try {
      if (signal !== undefined && signal !== null) {
        if (typeof signal !== "object" || Array.isArray(signal)) throw failure("image-unavailable");
        const aborted = signal.aborted, add = signal.addEventListener, remove = signal.removeEventListener;
        if (typeof aborted !== "boolean" || typeof add !== "function" || typeof remove !== "function") throw failure("image-unavailable");
        abortBinding = {target:signal, aborted, add, remove};
      }
    } catch { return Promise.reject(failure("image-unavailable")); }
    if (abortBinding?.aborted) return Promise.resolve(null);
    if (pending) return Promise.reject(failure("image-busy"));
    const bridge = globalThis.InvoiceHost;
    const requestMethod = purpose === "meter" ? "requestMeterImage" : "requestImage";
    if (!bridge || typeof bridge[requestMethod] !== "function" || typeof bridge.cancelImage !== "function") return Promise.reject(failure("image-unavailable"));
    let requestId;
    try { requestId = [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, "0")).join(""); }
    catch { return Promise.reject(failure("image-unavailable")); }
    return new Promise((resolve, reject) => {
      let completed = false, processing = false, nativeRequested = false, timer = null;
      function finish(value, error) {
        if (completed) return;
        completed = true;
        // A broken caller-supplied signal must not retain the capture slot.
        // A listener that its remove hook refuses to detach is inert afterwards.
        try { clearTimeout(timer); } catch { /* Continue independent cleanup. */ }
        try { removeEventListener("eaa-invoice-image", receive); } catch { /* A completed receiver is inert. */ }
        if (abortBinding) { try { Reflect.apply(abortBinding.remove, abortBinding.target, ["abort", cancel]); } catch { /* Completed abort callback is inert. */ } }
        pending = null;
        if (error) reject(error); else resolve(value);
      }
      function cancelNative() {
        if (!nativeRequested) return;
        try { bridge.cancelImage(requestId); } catch { /* No diagnostic/native data leaves the adapter. */ }
      }
      function cancel() {
        if (completed) return;
        finish(null);
        cancelNative();
      }
      function rejectImage() {
        if (completed) return;
        finish(null, failure("image-unavailable"));
        cancelNative();
      }
      function receive(event) {
        const detail = event.detail;
        if (completed || !detail || typeof detail !== "object" || Array.isArray(detail)) return;
        const descriptors = Object.getOwnPropertyDescriptors(detail);
        if (!Object.hasOwn(descriptors, "requestId") || !Object.hasOwn(descriptors.requestId, "value") || descriptors.requestId.value !== requestId) return;
        const keys = Reflect.ownKeys(descriptors);
        if (!Object.hasOwn(descriptors, "status") || !Object.hasOwn(descriptors.status, "value") || keys.some(key => !Object.hasOwn(descriptors[key], "value"))) { rejectImage(); return; }
        const status = descriptors.status.value;
        if (status === "processing") {
          if (keys.length !== 2 || !keys.every(key => key === "requestId" || key === "status")) { rejectImage(); return; }
          // Waiting for a person holds only one request. The bounded read/decode
          // watchdog starts with the native phase signal, never with the picker.
          // Repeated signals cannot extend the first processing deadline.
          if (!processing) { processing = true; timer = setTimeout(rejectImage, 120000); }
          return;
        }
        if (status === "cancelled" && keys.length === 2) { finish(null); return; }
        if (status !== "ok" || keys.length !== 3 || !Object.hasOwn(descriptors, "dataURL")) { rejectImage(); return; }
        const dataURL = descriptors.dataURL.value;
        let bytes;
        try {
          if (typeof dataURL !== "string" || dataURL.length > 5_592_432 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(dataURL)) throw failure("image-unavailable");
          const binary = atob(dataURL.slice(23));
          if (binary.length < 4 || binary.length > 4 * 1024 * 1024) throw failure("image-unavailable");
          bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
          if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw failure("image-unavailable");
          const file = new File([bytes], purpose === "meter" ? "zaehler.jpg" : "rechnung.jpg", {type: "image/jpeg"});
          finish(file);
        } catch { finish(null, failure("image-unavailable")); }
        finally { bytes?.fill(0); }
      }
      pending = {cancel};
      try {
        addEventListener("eaa-invoice-image", receive);
        if (abortBinding) Reflect.apply(abortBinding.add, abortBinding.target, ["abort", cancel, {once:true}]);
        if (completed) return;
        if (abortBinding) {
          const aborted = abortBinding.target.aborted;
          if (typeof aborted !== "boolean") throw failure("image-unavailable");
          if (aborted) { cancel(); return; }
        }
        nativeRequested = true;
        bridge[requestMethod](mode, requestId);
      } catch { rejectImage(); }
    });
  }
  addEventListener("pagehide", () => pending?.cancel());
  globalThis.EnergyInvoicePlatform = Object.freeze({capture, readSetup, saveSetup, clearSetup,snapshotSetup,restoreSetup});
})();
