/* Cache only this explicit public shell. Never cache requests, API data or profiles. */
"use strict";
const RELEASE="2026-12-03.provider-boundary.0171";
const root=self.registration.scope;
const prefix="energie-agent-austria:local-shell:"+encodeURIComponent(root)+":";
const cacheName=prefix+RELEASE;
const shell = [
  "day.html", "day.css", "local.webmanifest", "local-pwa.js", "icon.svg", "local-home.svg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
  "modules/day-analysis.js", "modules/agent-port.js", "modules/day-client.js", "modules/day-view.js", "modules/day-boot.js",
  "modules/source-registry.js", "modules/operator-directory.js", "modules/meter-catalog.js", "modules/local-store.js", "modules/browser-platform.js", "modules/local-service.js", "modules/local-view.js", "modules/day-integration.js"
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
