/* Energie Agent Austria, MIT. Fixed offline OCR capability, not a general Tesseract worker.
 * Pinned Tesseract 5.5.5 and security-backported Leptonica; no native codecs or FS API.
 * Only the reviewed raw model and bounded raw RGBA enter the primitive C interface. */
"use strict";
(() => {
  const base = new URL("../vendor/invoice-ocr/", self.location.href);
  const coreURL = new URL("eaa-ocr-core.js", base);
  const wasmURL = new URL("eaa-ocr-core.wasm", base);
  const modelURL = new URL("deu.traineddata", base);
  const WASM_HASH = "02ff1c53edd2946628eac7bb47b7752fd1b3e6ecf889d74611e21ee97383dfe4";
  const MODEL_HASH = "a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03";
  const actions = ["load", "loadLanguage", "initialize", "setParameters", "recognize"];
  let step = 0, running = false, failed = false, core, memory, model;
  function require(ok) { if (!ok) throw new Error("invoice-ocr-failed"); }
  function exact(value, names) {
    return value !== null && typeof value === "object" && !Array.isArray(value) &&
      Object.keys(value).length === names.length && names.every(k => Object.prototype.hasOwnProperty.call(value, k));
  }
  function answer(message, status, data) {
    self.postMessage({workerId:"invoice", jobId:message.jobId, action:message.action, status, data});
  }
  function dispose() {
    try { core?._eaa_destroy(); } catch {}
    model?.fill(0); model = null;
  }
  function nativeString(pointer, length, max) {
    require(Number.isInteger(pointer) && pointer > 0 && pointer < memory.buffer.byteLength);
    if (length === null) {
      const bytes = new Uint8Array(memory.buffer), end = Math.min(bytes.length,pointer+max+1);
      let p = pointer;
      while (p < end && bytes[p] !== 0) p++;
      require(p < end && bytes[p] === 0); length = p-pointer;
    }
    require(Number.isInteger(length) && length >= 0 && length <= max && pointer+length <= memory.buffer.byteLength);
    return new TextDecoder("utf-8",{fatal:true}).decode(new Uint8Array(memory.buffer,pointer,length));
  }
  async function verifiedBytes(url, length, hash) {
    require(url.origin === self.location.origin && ["https:","http:"].includes(url.protocol));
    const response = await fetch(url.href, {credentials:"omit", cache:"no-store", redirect:"error"});
    require(response.ok && !response.redirected && response.url === url.href && response.body);
    const reader = response.body.getReader(), data = new Uint8Array(length);
    let offset = 0, complete = false;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) { complete = true; break; }
        require(part.value instanceof Uint8Array && part.value.length > 0 && offset + part.value.length <= length);
        data.set(part.value, offset); offset += part.value.length;
      }
    } finally { if (!complete) { try { await reader.cancel(); } catch {} } reader.releaseLock(); }
    require(offset === length && self.crypto?.subtle);
    const digest = new Uint8Array(await self.crypto.subtle.digest("SHA-256", data));
    require(Array.from(digest, b => b.toString(16).padStart(2,"0")).join("") === hash);
    return data;
  }
  async function load(payload) {
    require(exact(payload,["options"]) && exact(payload.options,["lstmOnly","corePath","logging"]));
    require(payload.options.lstmOnly === true && payload.options.logging === false && payload.options.corePath === coreURL.href);
    require(!self.location.search && !self.location.hash && coreURL.origin === self.location.origin);
    // Both code files are immutable build-pinned package resources. The bytes
    // passed to WebAssembly are also verified here, before compilation, without
    // a verify-then-refetch race. Glue has the same code trust as this worker.
    const wasm = await verifiedBytes(wasmURL, 1905620, WASM_HASH);
    const compiled = await WebAssembly.compile(wasm);
    importScripts(coreURL.href);
    require(typeof EAAOcrCore === "function");
    let rejectInstantiation;
    const instantiationFailure = new Promise((_,reject) => { rejectInstantiation = reject; });
    instantiationFailure.catch(() => {});
    const ready = EAAOcrCore({
      print(){}, printErr(){}, locateFile(){throw new Error("invoice-ocr-failed");},
      instantiateWasm(imports, receive) {
        try {
          const instance = new WebAssembly.Instance(compiled, imports);
          memory = Object.values(instance.exports).find(value => value instanceof WebAssembly.Memory);
          require(memory);
          receive(instance, compiled);
          return instance.exports;
        } catch (_) { rejectInstantiation(new Error("invoice-ocr-failed")); return {}; }
      }
    });
    core = await Promise.race([ready, instantiationFailure]);
    require(memory && core && typeof core._malloc === "function" && typeof core._free === "function");
    for (const name of ["_eaa_version","_eaa_leptonica_version","_eaa_init","_eaa_recognize_rgba","_eaa_text_ptr","_eaa_text_length","_eaa_confidence","_eaa_destroy"]) require(typeof core[name] === "function");
    require(nativeString(core._eaa_version(),null,128) === "5.5.5");
    require(nativeString(core._eaa_leptonica_version(),null,128) === "leptonica-1.87.0");
  }
  async function loadLanguage(payload) {
    require(exact(payload,["langs","options"]) && payload.langs === "deu");
    require(exact(payload.options,["langPath","cacheMethod","gzip","lstmOnly"]));
    const opts = payload.options;
    require(opts.langPath === base.href && opts.cacheMethod === "none" && opts.gzip === false && opts.lstmOnly === true);
    // The verified buffer itself is used. No gzip/parser, mutable model cache,
    // caller-selected language, model URL or model bytes enter the engine.
    model = await verifiedBytes(modelURL, 2070514, MODEL_HASH);
  }
  function initialize(payload) {
    require(exact(payload,["langs","oem","config"]) && payload.langs === "deu" && payload.oem === 1 && exact(payload.config,[]));
    require(model instanceof Uint8Array && model.length === 2070514);
    const pointer = core._malloc(model.byteLength);
    require(Number.isInteger(pointer) && pointer > 0 && pointer+model.byteLength <= memory.buffer.byteLength);
    try {
      new Uint8Array(memory.buffer,pointer,model.byteLength).set(model);
      require(core._eaa_init(pointer,model.byteLength) === 0);
    } finally {
      new Uint8Array(memory.buffer,pointer,model.byteLength).fill(0);
      core._free(pointer); model.fill(0); model = null;
    }
  }
  function parameters(payload) {
    require(exact(payload,["params"]) && exact(payload.params,["tessedit_pageseg_mode","user_defined_dpi"]));
    require(payload.params.tessedit_pageseg_mode === "3" && payload.params.user_defined_dpi === "300");
  }
  function recognize(payload) {
    require(exact(payload,["image","options","output"]) && exact(payload.options,[]) && exact(payload.output,["text"]) && payload.output.text === true);
    const image = payload.image;
    require(exact(image,["data","width","height"]));
    const {data,width,height} = image;
    require(Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width <= 3200 && height <= 3200 && width*height <= 4000000);
    require(data instanceof Uint8Array && data.byteLength === width*height*4);
    const pointer = core._malloc(data.byteLength);
    require(Number.isInteger(pointer) && pointer > 0 && pointer + data.byteLength <= memory.buffer.byteLength);
    try {
      new Uint8Array(memory.buffer, pointer, data.byteLength).set(data);
      require(core._eaa_recognize_rgba(pointer,data.byteLength,width,height) === 0);
      const text = nativeString(core._eaa_text_ptr(),core._eaa_text_length(),240000), confidence = core._eaa_confidence();
      require(typeof text === "string" && text.length <= 60000 && Number.isFinite(confidence));
      return {text,confidence:Math.max(0,Math.min(100,confidence))};
    } finally {
      new Uint8Array(memory.buffer, pointer, data.byteLength).fill(0);
      core._free(pointer); dispose();
    }
  }
  self.onmessage = async ({data:message}) => {
    if (failed || !exact(message,["workerId","jobId","action","payload"]) || message.workerId !== "invoice" ||
        typeof message.jobId !== "string" || !/^[1-5]$/.test(message.jobId) || !actions.includes(message.action)) return;
    try {
      require(!running && message.jobId === String(step+1) && message.action === actions[step]);
      running = true;
      let result = {};
      if (step === 0) await load(message.payload);
      else if (step === 1) await loadLanguage(message.payload);
      else if (step === 2) initialize(message.payload);
      else if (step === 3) parameters(message.payload);
      else result = recognize(message.payload);
      require(!failed);
      step++; answer(message,"resolve",result);
    } catch (_) {
      failed = true; dispose(); answer(message,"reject",{code:"invoice-ocr-failed"});
    } finally { running = false; }
  };
})();
