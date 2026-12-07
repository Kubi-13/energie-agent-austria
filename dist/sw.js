/* Bump RELEASE whenever a file in the offline shell changes. A new worker waits
   for existing tabs to close before activating its complete shell. */
"use strict";

const RELEASE = "dashboard.01767";
const root = self.registration.scope;
const prefix = "energie-agent-austria:shell:" + encodeURIComponent(root) + ":";
const cacheName = prefix + RELEASE;
const shell = [
  "bridge.html", "bridge.css", "modules/bridge-client.js", "modules/bridge-view.js", "modules/bridge-boot.js",
  "index.html", "app.css", "report.css", "tablet.css", "contract.css", "setup.css", "modules/setup.js", "modules/prepared.js", "modules/device-storage.js", "app.js", "icon.svg", "pwa.js",
  "manifest.webmanifest", "modules/data.js", "modules/entry.js", "modules/meter.js", "modules/report.js", "modules/tablet.js", "modules/station.js",
  "modules/contract.js", "modules/contract-cost.js", "modules/contract-view.js", "modules/contract-pdf.js",
  "vorlage.csv", "hausgarten.png", "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"
].map(path => new URL(path, root).href);
const paths = new Set(shell);
const index = new URL("index.html", root).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // addAll is atomic. An unavailable file leaves the previous install active.
    await cache.addAll(shell.map(url => new Request(url, {cache: "reload", credentials: "same-origin", redirect: "error"})));
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const outdated = names.filter(name => name.startsWith(prefix) && name !== cacheName);
    await Promise.all(outdated.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET") return;
  // Only serve the exact manifest entries and our root document. Never record
  // a query string, request body, import, profile or runtime response.
  const url = new URL(request.url);
  url.hash = "";
  const target = url.href === root && request.mode === "navigate" ? index : url.href;
  if (!paths.has(target)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(target) || fetch(request);
  })());
});
