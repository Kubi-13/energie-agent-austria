/* Cache only this explicit public shell. Never cache requests, API data or profiles. */
"use strict";
const RELEASE="dashboard.01765";
const root=self.registration.scope;
const prefix="energie-agent-austria:local-shell:"+encodeURIComponent(root)+":";
const cacheName=prefix+RELEASE;
const shell = [
  "day.html", "day.css", "local.webmanifest", "local-pwa.js", "icon.svg", "local-home.svg", "hausgarten.png",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
  "modules/day-analysis.js", "modules/flow-demo.js", "modules/agent-port.js", "modules/day-client.js", "modules/day-view.js", "modules/day-boot.js",
  "modules/passkey-gate.js", "modules/passkey-vault.js", "modules/consent-flow.js", "modules/connection-readiness.js", "modules/example-scenarios.js",
  "modules/comfort-analysis.js", "modules/daily-read.js",
  "modules/backup-crypto.js", "modules/backup-data.js", "modules/backup-port.js", "modules/backup-view.js",
    "vendor/invoice-ocr/THIRD-PARTY-NOTICES.txt",
    "modules/invoice-parser.js", "modules/invoice-ocr.js", "modules/invoice-view.js", "vendor/invoice-ocr/CORE-LICENSE.txt", "vendor/invoice-ocr/TESSERACT-LICENSE.txt", "vendor/invoice-ocr/deu.traineddata", "vendor/invoice-ocr/manifest.json", "vendor/invoice-ocr/eaa-ocr-core.js", "vendor/invoice-ocr/eaa-ocr-core.wasm", "modules/invoice-worker.js",
  "modules/source-registry.js", "modules/operator-directory.js", "modules/meter-catalog.js", "modules/net-tariff.js", "modules/local-store.js", "modules/browser-platform.js", "modules/local-service.js", "modules/local-view.js", "modules/day-integration.js"
].map(path=>new URL(path,root).href);
const allowed=new Set(shell);
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(shell.map(url=>new Request(url,{cache:"reload",credentials:"omit",redirect:"error"})));
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for (const name of await caches.keys()) if (name.startsWith(prefix) && name!==cacheName) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);url.hash="";
  const target=url.href===root && request.mode==="navigate" ? new URL("day.html",root).href : url.href;
  if(!allowed.has(target))return;
  event.respondWith((async()=>{const cache=await caches.open(cacheName);return await cache.match(target)||fetch(request);})());
});
