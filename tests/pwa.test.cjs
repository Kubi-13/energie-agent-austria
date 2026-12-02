const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../dist/pwa.js'), 'utf8');

function emitter(extra = {}) {
  const handlers = new Map();
  return Object.assign({
    addEventListener(name, callback) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(callback);
    },
    async emit(name) { for (const callback of handlers.get(name) || []) await callback(); }
  }, extra);
}

async function setup({controlled = true, waiting = false, fail = false, secure = true} = {}) {
  const notices = [], timers = [], calls = [];
  let now = 1000000, updates = 0;
  const registration = emitter({waiting: waiting ? {} : null, installing: null,
    async update() { updates++; throw Error('offline'); }});
  const window = emitter({isSecureContext: secure});
  const document = emitter({hidden: false,
    getElementById(id) { return notices.find(node => node.id === id); },
    createElement() { return {attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }}; },
    body: {prepend(node) { notices.unshift(node); }}
  });
  const navigator = {serviceWorker: emitter({controller: controlled ? {} : null,
    async register(url, options) {
      calls.push({url, options});
      if (fail) throw Error('unavailable');
      return registration;
    }})};
  const forbidden = new Proxy({}, {get() { throw Error('Speicher oder ungefragtes Neuladen ist unzulässig'); }});
  const context = {window, document, navigator, location: {protocol: 'https:', reload: forbidden},
    Date: {now: () => now}, setInterval(callback) {timers.push(callback);},
    localStorage: forbidden, sessionStorage: forbidden};
  vm.runInNewContext(source, context);
  await window.emit('load');
  return {window, document, registration, navigator, notices, timers, calls,
    advance(ms) {now += ms;}, updates() {return updates;}};
}

test('Erstinstallation und unsicherer Kontext erzeugen keinen Aktualisierungshinweis', async () => {
  const first = await setup({controlled: false});
  first.registration.installing = emitter({state: 'installing'});
  await first.registration.emit('updatefound');
  first.registration.installing.state = 'installed';
  await first.registration.installing.emit('statechange');
  assert.equal(first.notices.length, 0);
  const insecure = await setup({secure: false});
  assert.equal(insecure.calls.length, 0);
});

test('Wartendes Update zeigt einen lesbaren Hinweis ohne Neuladen oder Speicherung', async () => {
  const page = await setup({waiting: true});
  assert.equal(page.notices.length, 1);
  assert.equal(page.notices[0].attributes.role, 'status');
  assert.match(page.notices[0].textContent, /neue App-Version/);
  assert.match(page.notices[0].textContent, /Nicht gemerkte Angaben/);
  assert.equal(page.calls[0].options.updateViaCache, 'none');
});

test('Später installiertes Update wird einmal angekündigt', async () => {
  const page = await setup();
  const worker = emitter({state: 'installing'});
  page.registration.installing = worker;
  await page.registration.emit('updatefound');
  assert.equal(page.notices.length, 0);
  worker.state = 'installed';
  await worker.emit('statechange');
  await worker.emit('statechange');
  assert.equal(page.notices.length, 1);
});

test('Lange offene Seiten prüfen gedrosselt; Offline-Fehler unterbrechen die App nicht', async () => {
  const page = await setup();
  await page.window.emit('online');
  assert.equal(page.updates(), 0);
  page.advance(300000);
  page.document.hidden = true;
  await page.timers[0]();
  assert.equal(page.updates(), 0);
  page.document.hidden = false;
  await page.document.emit('visibilitychange');
  assert.equal(page.updates(), 1);
  await page.window.emit('online');
  assert.equal(page.updates(), 1);
  page.advance(300000);
  await page.timers[0]();
  assert.equal(page.updates(), 2);
});

test('Blockierte Offline-Registrierung lässt die normale App weiterlaufen', async () => {
  const page = await setup({fail: true});
  assert.equal(page.notices.length, 0);
  assert.equal(page.timers.length, 0);
});
