/* Local, bounded OCR. Fixed raw-pixel worker: no CDN, model input or storage. */
(function (root) {
  "use strict";
  const MAX_BYTES = 20 * 1024 * 1024, MAX_PIXELS = 40000000;
  const workerURL = new URL("invoice-worker.js", document.currentScript.src);
  const langURL = new URL("../vendor/invoice-ocr/", document.currentScript.src);
  const coreURL = new URL("eaa-ocr-core.js", langURL);
  const abortGetter = typeof AbortSignal === "function" ? Object.getOwnPropertyDescriptor(AbortSignal.prototype, "aborted")?.get : null;
  const addListener = typeof EventTarget === "function" ? EventTarget.prototype.addEventListener : null;
  const removeListener = typeof EventTarget === "function" ? EventTarget.prototype.removeEventListener : null;
  const codes = new Set(["invoice-image-invalid","invoice-image-too-large","invoice-unavailable","invoice-busy","invoice-timeout","invoice-ocr-failed"]);
  let busy = false;
  function failure(code) { const e = new Error(code); e.code = code; return e; }
  function aborted() { return new DOMException("Abgebrochen", "AbortError"); }
  function dimensions(bytes, type) {
    const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (i, s) => [...s].every((c, j) => bytes[i + j] === c.charCodeAt(0));
    if (type === "image/png" && bytes.length >= 24 && bytes[0] === 137 && ascii(1, "PNG\r\n\x1a\n") && ascii(12, "IHDR")) {
      return [b.getUint32(16), b.getUint32(20)];
    }
    if (type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216) {
      let i = 2;
      while (i + 4 <= bytes.length) {
        if (bytes[i++] !== 255) break;
        while (bytes[i] === 255) i++;
        const marker = bytes[i++];
        if (marker === 217 || marker === 218) break;
        if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
        if (i + 2 > bytes.length) break;
        const len = b.getUint16(i);
        if (len < 2 || i + len > bytes.length) break;
        if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker) && len >= 8) {
          return [b.getUint16(i + 5), b.getUint16(i + 3)];
        }
        i += len;
      }
    }
    if (type === "image/webp" && bytes.length >= 30 && ascii(0, "RIFF") && ascii(8, "WEBP")) {
      if (ascii(12, "VP8X")) return [1 + bytes[24] + bytes[25]*256 + bytes[26]*65536, 1 + bytes[27] + bytes[28]*256 + bytes[29]*65536];
      if (ascii(12, "VP8 ") && bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42) return [b.getUint16(26,true)&16383,b.getUint16(28,true)&16383];
      if (ascii(12, "VP8L") && bytes[20] === 47) return [1 + (b.getUint32(21,true)&16383),1 + ((b.getUint32(21,true)>>>14)&16383)];
    }
    throw failure("invoice-image-invalid");
  }
  async function prepare(file, check) {
    if (!(file instanceof Blob) || !["image/png","image/jpeg","image/webp"].includes(file.type) || !file.size || file.size > MAX_BYTES) throw failure("invoice-image-invalid");
    let bytes = new Uint8Array(await file.arrayBuffer()); check();
    const [w,h] = dimensions(bytes, file.type);
    if (!w || !h || w*h > MAX_PIXELS || w > 20000 || h > 20000) throw failure("invoice-image-too-large");
    bytes = null;
    // Decode only after dimensions were bounded. Only fresh canvas RGBA leaves
    // this boundary; encoded source bytes and EXIF never enter native OCR.
    let bitmap, canvas;
    try {
      bitmap = await createImageBitmap(file, {imageOrientation:"from-image"}); check();
      if (!Number.isInteger(bitmap.width) || !Number.isInteger(bitmap.height) || bitmap.width <= 0 || bitmap.height <= 0 ||
          bitmap.width > 20000 || bitmap.height > 20000 || bitmap.width*bitmap.height > MAX_PIXELS) throw failure("invoice-image-too-large");
      const scale = Math.min(1, Math.sqrt(4000000/(bitmap.width*bitmap.height)),3200/Math.max(bitmap.width,bitmap.height));
      canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.floor(bitmap.width*scale)); canvas.height = Math.max(1,Math.floor(bitmap.height*scale));
      if (canvas.width*canvas.height > 4000000) canvas.height = Math.max(1,Math.floor(4000000/canvas.width));
      const ctx = canvas.getContext("2d",{alpha:false});
      if (!ctx) throw failure("invoice-unavailable");
      ctx.fillStyle = "#fff"; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const pixels = ctx.getImageData(0,0,canvas.width,canvas.height); check();
      const data = new Uint8Array(pixels.data.buffer,pixels.data.byteOffset,pixels.data.byteLength);
      if (data.byteLength !== canvas.width*canvas.height*4) throw failure("invoice-image-invalid");
      return {data,width:canvas.width,height:canvas.height};
    } finally { bitmap?.close(); if (canvas) { canvas.width=1; canvas.height=1; } }
  }
  async function recognize(file, options = {}) {
    if (busy) throw failure("invoice-busy");
    let signal, signalAborted;
    try {
      if (!options || typeof options !== "object") throw failure("invoice-ocr-failed");
      signal = options.signal ?? null;
      // Use the native getter as a brand check, including signals from another
      // realm. A lookalike or overridden instance method must not acquire busy.
      if (signal !== null && (!abortGetter || !addListener || !removeListener)) throw failure("invoice-ocr-failed");
      signalAborted = signal !== null && abortGetter.call(signal);
    } catch (_) { throw failure("invoice-ocr-failed"); }
    if (signalAborted) throw aborted();
    if (workerURL.origin !== location.origin || !["http:","https:"].includes(workerURL.protocol)) throw failure("invoice-unavailable");
    busy = true;
    let worker, pending, preparation, timer, ended=false, timedOut=false, sequence=0, stopReject;
    const stopped = new Promise((_,reject) => { stopReject=reject; });
    // Attach handler immediately, including when abort happens during image decoding.
    stopped.catch(()=>{});
    const check = () => { if (ended || (signal !== null && abortGetter.call(signal))) throw timedOut ? failure("invoice-timeout") : aborted(); };
    function stop(timeout=false) {
      if (ended) return;
      ended=true; timedOut=timeout; worker?.terminate();
      const error=timeout?failure("invoice-timeout"):aborted();
      pending?.reject(error);pending=null;stopReject(error);
    }
    const onAbort=()=>stop();
    function rejectWorker() {
      if (ended) return;
      const current=pending;pending=null;
      current?.reject(failure("invoice-ocr-failed"));
    }
    function job(action,payload) {
      check();
      return new Promise((resolve,reject)=>{
        const jobId=String(++sequence);pending={resolve,reject,jobId,action};
        const message={workerId:"invoice",jobId,action,payload};
        if (action === "recognize") worker.postMessage(message,[payload.image.data.buffer]);
        else worker.postMessage(message);
      });
    }
    try {
      if (signal !== null) addListener.call(signal,"abort",onAbort,{once:true});
      timer=setTimeout(()=>stop(true),90000);
      preparation = prepare(file,check);
      const image = await Promise.race([preparation,stopped]); check();
      worker = new Worker(workerURL.href, {name:"invoice-local-ocr"});
      worker.onerror = event => { event.preventDefault();rejectWorker(); };
      worker.onmessageerror = () => rejectWorker();
      worker.onmessage = ({data}) => {
        if (ended || !pending || !data || typeof data !== "object" || Array.isArray(data) ||
            data.workerId !== "invoice" || data.jobId !== pending.jobId || data.action !== pending.action) return;
        const keys=Object.keys(data), expected=["workerId","jobId","action","status","data"];
        if (keys.length !== expected.length || expected.some(key => !Object.prototype.hasOwnProperty.call(data,key)) ||
            !["progress","resolve","reject"].includes(data.status)) { rejectWorker();return; }
        if (data.status === "progress") {
          const progress=data.data?.progress;
          if (typeof progress !== "number" || !Number.isFinite(progress)) { rejectWorker();return; }
          try { options.onProgress?.(Math.max(0,Math.min(1,progress))); } catch {}
          return;
        }
        const current=pending;pending=null;
        if (data.status === "resolve") current.resolve(data.data);
        else current.reject(failure("invoice-ocr-failed"));
      };
      await job("load",{options:{lstmOnly:true,corePath:coreURL.href,logging:false}});
      await job("loadLanguage",{langs:"deu",options:{langPath:langURL.href,cacheMethod:"none",gzip:false,lstmOnly:true}});
      await job("initialize",{langs:"deu",oem:1,config:{}});
      await job("setParameters",{params:{tessedit_pageseg_mode:"3",user_defined_dpi:"300"}});
      const result = await job("recognize",{image,options:{},output:{text:true}}); check();
      if (typeof result?.text !== "string" || result.text.length > 60000) throw failure("invoice-ocr-failed");
      const confidence = Number(result.confidence);
      return Object.freeze({text:result.text,confidence:Number.isFinite(confidence)?Math.max(0,Math.min(1,confidence/100)):0});
    } catch (error) {
      if (error?.name === "AbortError") throw aborted();
      if (codes.has(error?.code)) throw failure(error.code);
      throw failure("invoice-ocr-failed");
    } finally {
      ended=true;clearTimeout(timer);
      if (signal !== null) removeListener.call(signal,"abort",onAbort);
      worker?.terminate();pending=null;
      // Browser decoding cannot be cancelled. Keep one-at-a-time protection until
      // its bitmap/canvas cleanup finishes, even though cancellation returns now.
      if (preparation) preparation.then(()=>{busy=false;},()=>{busy=false;});
      else busy=false;
    }
  }
  root.EnergyInvoiceOcr=Object.freeze({recognize,maxBytes:MAX_BYTES});
})(globalThis);
