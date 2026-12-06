const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dist = path.join(__dirname, '../dist');
const scope = 'https://local.example.test/app/';
const shellSource = fs.readFileSync(path.join(dist, 'local-sw.js'), 'utf8');
function worker() {
  const handlers = new Map(), installed = [], deleted = [], fetched = [], matched = [];
  let claimed = 0, cached = {publicShell: true};
  const prefix = 'energie-agent-austria:local-shell:' + encodeURIComponent(scope) + ':';
  const cache = {addAll: async requests => installed.push(...requests),
    match: async target => { matched.push(target); return cached; }};
  const context = {
    URL, Request,
    self: {registration: {scope}, clients: {claim: async () => { claimed++; }}, addEventListener: (name, callback) => handlers.set(name, callback)},
    caches: {open: async () => cache, keys: async () => [prefix + 'old-release', 'unrelated-cache'], delete: async name => deleted.push(name)},
    fetch: async request => { fetched.push(request); return {network: true}; }
  };
  vm.runInNewContext(shellSource, context);
  async function lifecycle(name) {
    let task;
    handlers.get(name)({waitUntil(value) { task = value; }});
    await task;
  }
  function fetchEvent(url, {method = 'GET', mode = 'same-origin'} = {}) {
    let response, intercepted = false;
    const request = {url, method, mode};
    handlers.get('fetch')({request, respondWith(value) { intercepted = true; response = value; }});
    return {intercepted, response, request};
  }
  return {installed, deleted, fetched, matched, lifecycle, fetchEvent,
    claimed: () => claimed, noCachedResponse: () => { cached = undefined; }};
}

test('Offline installation caches only public same-origin shell files without credentials or redirects', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  assert.ok(sw.installed.length > 10);
  const targets = new Set(sw.installed.map(request => request.url));
  assert.equal(targets.size, sw.installed.length);
  assert.ok(targets.has(new URL('hausgarten.png', scope).href), 'Wall illustration is available offline');
  assert.ok(targets.has(new URL('modules/flow-demo.js', scope).href), 'Power simulation is available offline');
  for (const request of sw.installed) {
    const url = new URL(request.url);
    assert.equal(url.origin, new URL(scope).origin);
    assert.ok(url.href.startsWith(scope));
    assert.equal(url.search, '');
    assert.equal(url.hash, '');
    assert.equal(request.method, 'GET');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    assert.equal(request.cache, 'reload');
    const relative = url.href.slice(scope.length);
    assert.match(relative, /\.(?:html|css|js|webmanifest|svg|png|wasm|traineddata|json|txt)$/);
    assert.ok(!relative.startsWith('api/'));
    assert.ok(fs.existsSync(path.join(dist, relative)), 'Every cached shell file must exist: ' + relative);
  }
  // Every script needed by the actual shell must also be available offline.
  const html = fs.readFileSync(path.join(dist, 'day.html'), 'utf8');
  for (const match of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)) {
    assert.ok(targets.has(new URL(match[1], scope).href), 'Missing public script in offline shell: ' + match[1]);
  }
  assert.ok(targets.has(new URL('local.webmanifest', scope).href));
});

test('API, query-bearing, POST, external and undeclared resources are never intercepted', () => {
  const sw = worker();
  for (const url of [scope + 'api/wn/status', scope + 'api/wn/session', scope + 'api/reader',
    scope + 'day.html?view=api', scope + 'day.css?household=private', scope + '?secret=private',
    scope + 'profile.json', scope + 'private/export.json', 'https://external.example/day.html']) {
    assert.equal(sw.fetchEvent(url, {mode: 'navigate'}).intercepted, false, url);
  }
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) {
    assert.equal(sw.fetchEvent(scope + 'day.html', {method}).intercepted, false);
  }
  assert.equal(sw.fetched.length, 0);
  assert.equal(sw.matched.length, 0);
});

test('Only declared public GETs and clean root navigations use the shell cache', async () => {
  const sw = worker();
  const page = sw.fetchEvent(scope + 'day.html');
  assert.equal(page.intercepted, true);
  assert.deepEqual(await page.response, {publicShell: true});
  const root = sw.fetchEvent(scope, {mode: 'navigate'});
  assert.equal(root.intercepted, true);
  await root.response;
  assert.equal(sw.matched[1], scope + 'day.html');
  assert.equal(sw.fetchEvent(scope).intercepted, false);
  sw.noCachedResponse();
  const css = sw.fetchEvent(scope + 'day.css');
  assert.deepEqual(await css.response, {network: true});
  assert.equal(sw.fetched.length, 1);
  assert.equal(sw.fetched[0], css.request);
});

test('Activation deletes only this scoped public shell cache family', async () => {
  const sw = worker();
  await sw.lifecycle('activate');
  assert.equal(sw.deleted.length, 1);
  assert.match(sw.deleted[0], /local-shell:.*old-release$/);
  assert.equal(sw.claimed(), 1);
});

const bootSource = fs.readFileSync(path.join(dist, 'modules/day-boot.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
function boot(url = scope + 'day.html') {
  const events = new Map(), acquisitions = [], gates = [];
  const container = {};
  const context = {URL, location:{href:url}, document:{getElementById:()=>container},
    addEventListener:(name, callback)=>events.set(name, callback),
    EnergyBrowserPlatform:{acquire:()=>new Promise(resolve=>acquisitions.push(resolve))},
    EnergyPasskeyGate:{mount(target, lease) {
      assert.equal(target, container);
      const gate = {lease, destroyed:false, destroy() { this.destroyed = true; }};
      gates.push(gate); return gate;
    }}
  };
  vm.runInNewContext(bootSource, context);
  function grant(index) {
    const lease = {closed:0,close() { this.closed++; return Promise.resolve(); }};
    acquisitions[index](lease); return lease;
  }
  return {events,acquisitions,gates,grant};
}
test('An abandoned lease is closed without opening any entrance or household', async () => {
  const page = boot();
  page.events.get('pagehide')();
  const stale = page.grant(0);
  await flush();
  assert.equal(stale.closed,1);
  assert.equal(page.gates.length,0);
  page.events.get('pageshow')();
  const current = page.grant(1);
  await flush();
  assert.equal(page.gates[0].lease,current);
  page.events.get('pagehide')();
  assert.equal(page.gates[0].destroyed,true);
  assert.equal(current.closed,1);
});
test('Repeated pageshow does not replace the new lease with an earlier one', async () => {
  const page = boot();
  page.events.get('pagehide')();
  page.events.get('pageshow')();
  page.events.get('pageshow')();
  assert.equal(page.acquisitions.length,2);
  const current = page.grant(1);
  await flush();
  const stale = page.grant(0);
  await flush();
  assert.equal(stale.closed,1);
  assert.equal(current.closed,0);
  assert.deepEqual(page.gates.map(gate => gate.lease),[current]);
  page.events.get('pageshow')();
  assert.equal(page.acquisitions.length,2);
  page.events.get('pagehide')();
  assert.equal(current.closed,1);
});
test('A direct API bookmark also reaches the entrance before any integration is created', async () => {
  const page = boot(scope + 'day.html?view=api');
  const current = page.grant(0);
  await flush();
  assert.equal(page.gates[0].lease,current);
  assert.equal(page.acquisitions.length,1);
});
