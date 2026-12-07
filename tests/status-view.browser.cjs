/* Local synthetic households only. Desktop Chromium layout, not a physical-device test. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const output = process.env.EAA_TEST_OUTPUT ? path.resolve(process.env.EAA_TEST_OUTPUT) : path.join(root, 'output/Releasevorbereitung-0.17.15');
const origin = 'https://status.beispiel.test';

(async () => {
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  const observations = [];
  try {
    for (const width of [320, 412, 820]) for (const scale of [100, 200]) {
      const context = await browser.newContext({serviceWorkers:'block',viewport:{width,height:1000},locale:'de-AT',timezoneId:'Europe/Vienna',reducedMotion:'reduce'});
      const page = await context.newPage(), external = [], errors = [], api = [];
      page.on('pageerror', error => errors.push(error.message));
      context.on('request', request => {const url = new URL(request.url());if (url.origin !== origin) external.push(request.url());if (url.pathname.startsWith('/api/')) api.push(url.pathname);});
      await context.route('**/*', route => {
        const url = new URL(route.request().url()), name = url.pathname.slice(1);
        if (url.origin !== origin || !/^[-a-zA-Z0-9._/]+$/.test(name) || name.includes('..') || url.search) return route.abort();
        const file = path.join(root, 'dist', name);
        return fs.existsSync(file) ? route.fulfill({path:file}) : route.fulfill({status:404,body:''});
      });
      await page.goto(origin + '/day.html');await page.locator('#passkey-temporary').waitFor();await context.setOffline(true);
      await page.evaluate(scale => {
        document.documentElement.style.setProperty('font-size', (18 * scale / 100) + 'px');
        const view = EnergyLocalView;
        globalThis.EnergyLocalView = {mount(container, options) {globalThis.__statusService = options.service;return view.mount(container, options);}};
      }, scale);
      await page.locator('#passkey-temporary').click();await page.locator('#local-data-status').waitFor();
      assert.equal(await page.locator('#local-data-kind').innerText(), 'Noch keine eigenen Werte');
      const storeBefore = await page.evaluate(() => JSON.stringify({...localStorage}));
      await page.evaluate(async () => {
        const now = Date.now(), day = EnergyDayAnalysis.example(now - 3 * 86400000);delete day.demo;
        day.intervals.pop();day.receivedIntervals--;day.missingIntervals++;day.complete = false;
        const data = {...EnergyLocalStore.blank(),meterId:'AT9999990000000000000000000000001',entries:[{sourceId:'wienernetze.experimentalapi',receivedAt:now,day}]};
        const proof = await __statusService.backupSnapshot();
        await __statusService.restoreBackup(JSON.stringify(data), {confirmed:true,expectedGeneration:proof.generation,expectedRevision:proof.revision,expectedText:proof.text});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(() => document.getElementById('local-data-kind').textContent === 'Eigene Werte');
      assert.match(await page.locator('#local-data-date').innerText(), /Alter Tag · 4 Tage alt/);
      assert.match(await page.locator('#local-data-coverage').innerText(), /Datenlücken:.*1 Wert fehlt/);
      assert.equal(await page.locator('#local-data-status').evaluate(el => Boolean(el.closest('details'))), false);
      const overflow = await page.evaluate(() => ({width:innerWidth,content:document.documentElement.scrollWidth,elements:[...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0,12).map(el => ({tag:el.tagName,id:el.id,class:el.className,text:el.textContent.slice(0,60),right:el.getBoundingClientRect().right}))}));
      if (overflow.content > overflow.width + 1) await page.screenshot({path:path.join(output,'Datenstand-Ueberlauf.png'),fullPage:true});
      assert.equal(overflow.content <= overflow.width + 1, true, 'own status overflow at ' + width + '/' + scale + ': ' + JSON.stringify(overflow));
      if (width === 412 || width === 320 && scale === 200) await page.locator('.ed-source').screenshot({path:path.join(output, 'Datenstand-' + width + '-' + scale + '.png')});
      await page.locator('#local-simple-view').check();await page.locator('[data-simple-view="true"]').waitFor();
      assert.equal(await page.locator('#local-history').isVisible(), false);assert.equal(await page.locator('#local-data-status').isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'simple status overflow');
      await page.locator('#local-tab-contract').click();
      const input = page.locator('#local-contract-supplier');assert.equal(await input.getAttribute('maxlength'), '200');
      // The minimal contract view starts with scanning. Manual editing is an
      // explicitly selected advanced option, including in the browser app.
      assert.equal(await page.locator('#local-contract-form').isVisible(), false);
      assert.equal(await input.isVisible(), false);
      await page.locator('#local-simple-view').uncheck();
      await page.locator('[data-simple-view="false"]').waitFor();
      await input.waitFor({state:'visible'});
      await input.fill('A'.repeat(200));await page.locator('#local-save-contract').click();
      await page.waitForFunction(() => document.getElementById('local-contract-status').textContent.includes('wurden in deine lokale Übersicht übernommen'));
      await input.evaluate(el => {el.value = 'B'.repeat(201);el.dispatchEvent(new Event('input',{bubbles:true}));el.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
      assert.match(await page.locator('#local-contract-status').innerText(), /höchstens 200 Zeichen/);
      assert.equal(await page.evaluate(async () => (await __statusService.snapshot()).contract.supplier), 'A'.repeat(200));
      await input.fill('Korrigierte Testfirma');await page.locator('#local-save-contract').click();
      await page.waitForFunction(() => document.getElementById('local-contract-status').textContent.includes('wurden in deine lokale Übersicht übernommen'));
      await page.locator('#local-tab-overview').click();await page.locator('#local-example').click();
      await page.waitForFunction(() => document.getElementById('local-data-kind').textContent.includes('frei erfunden'));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'example status overflow');
      await page.locator('#local-leave-example').click();await page.waitForFunction(() => document.getElementById('local-data-kind').textContent === 'Eigene Werte');
      assert.match(await page.locator('#local-data-date').innerText(), /Alter Tag/);
      assert.equal(await page.evaluate(() => JSON.stringify({...localStorage})), storeBefore);
      assert.deepEqual(errors, []);assert.deepEqual(external, []);assert.deepEqual(api, []);
      observations.push({width,textScale:scale,passed:true,externalRequests:0,apiRequests:0,persistentHouseholdWrites:0,syntheticOnly:true});
      await context.close();
    }
    const report = {passed:true,engine:'Chromium',engineVersion:browser.version(),physicalDevice:false,resources:'Local fixture routes only; browser offline after loading',observations};
    fs.writeFileSync(path.join(output, 'Datenstand-Browser.json'), JSON.stringify(report,null,2) + '\n');
    console.log(JSON.stringify(report,null,2));
  } finally {await browser.close();}
})().catch(error => {console.error(error);process.exitCode = 1;});
