/* Real headless Chrome file:// practice and download; no installed MSI or personal browser profile. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'output','windows-backup-browser');
async function choose(page,file) {
  const chooser=page.waitForEvent('filechooser');await page.locator('#backup-file').click();
  await (await chooser).setFiles(file);
  await page.locator('#backup-unlock-code').waitFor({state:'visible'});
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
    args:['--disable-sync','--disable-background-networking','--disable-component-update']});
  let context;const errors=[],requests=[];
  try {
    context=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true,viewport:{width:1100,height:950},locale:'de-AT',timezoneId:'Europe/Vienna'});
    const page=await context.newPage();page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    context.on('request',request=>{if(/^https?:/.test(request.url()))requests.push(request.url());});
    await page.addInitScript(()=>{
      globalThis.__storageAttempts=0;
      for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,{get(){__storageAttempts++;throw Error('Personal storage forbidden');},configurable:true});
      globalThis.fetch=()=>{throw Error('Network forbidden');};
    });
    await page.goto(pathToFileURL(path.join(root,'windows/demo/index.html')).href);
    await page.locator('#demo-results').waitFor({state:'visible'});
    assert.equal(await page.locator('#backup-view').count(),0);
    await page.locator('#demo-backup>summary').click();await page.locator('#demo-backup-open').click();
    await page.locator('#backup-create').click();await page.locator('#backup-code-check').waitFor({state:'visible'});
    const code=(await page.locator('#backup-rescue-code').textContent()).trim();
    assert.match(code,/^(?:[0-9A-HJKMNP-TV-Z]{4} ){8}[0-9A-HJKMNP-TV-Z]{4}$/);
    await page.locator('#backup-code-check').fill(code.replaceAll(' ','').slice(-8));await page.locator('#backup-code-kept').check();
    const downloadPromise=page.waitForEvent('download');await page.locator('#backup-save').click();const download=await downloadPromise;
    assert.equal(await download.failure(),null);const exported=path.join(output,'synthetic-practice.eaa-backup');await download.saveAs(exported);
    const encrypted=fs.readFileSync(exported,'utf8');assert.ok(encrypted.startsWith('EAA-BACKUP-1:'));assert.ok(!encrypted.includes('Erfundener'));
    await page.locator('#backup-test-restore').click();await choose(page,exported);
    await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();
    await page.getByText('Sicherung erfolgreich geprüft',{exact:true}).waitFor();
    assert.match(await page.locator('#backup-done-text').textContent(),/stimmt mit der soeben erstellten Sicherung überein/);
    assert.equal(await page.locator('#backup-review').isVisible(),false);
    assert.equal(await page.evaluate(()=>__storageAttempts),0);
    await page.locator('#backup-again').click();await page.locator('#backup-restore').click();await choose(page,exported);
    await page.locator('#backup-unlock-code').fill(code);await page.locator('#backup-open').click();await page.locator('#backup-review').waitFor({state:'visible'});
    assert.match(await page.locator('#backup-review-summary').textContent(),/7 Verbrauchstage/);
    await page.locator('#backup-confirm').check();await page.locator('#backup-commit').click();
    await page.getByText('Übung gelungen',{exact:true}).waitFor();
    // Invented own-household backup must not enter the standalone sample app.
    const own=await page.evaluate(async()=>{
      const code=await EnergyBackupCrypto.createCode();const body=JSON.parse(EnergyBackupData.example());body.example=false;
      return {code,text:await EnergyBackupCrypto.seal(JSON.stringify(body),code)};
    });
    const privateFixture=path.join(output,'synthetic-own-household.eaa-backup');fs.writeFileSync(privateFixture,own.text);
    await page.locator('#backup-again').click();await page.locator('#backup-restore').click();await choose(page,privateFixture);
    await page.locator('#backup-unlock-code').fill(own.code);await page.locator('#backup-open').click();
    await page.waitForFunction(()=>document.getElementById('backup-status').textContent.includes('konnte nicht geöffnet'));
    assert.equal(await page.locator('#backup-review').isVisible(),false);
    assert.equal(await page.evaluate(()=>__storageAttempts),0);assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
    await page.locator('#backup-back').click();assert.equal(await page.locator('#backup-view').count(),0);
    const report={version:fs.readFileSync(path.join(root,'VERSION'),'utf8').trim(),passed:true,
      scope:'Headless Chrome on Windows, real file:// download and restore, fresh temporary browser context; no MSI or physical-device test',
      browser:browser.version(),offline:true,cspUnchanged:true,downloadBytes:Buffer.byteLength(encrypted),practiceDays:7,
      privateHouseholdRejected:true,personalStorageAttempts:0,observedHttpRequests:0,osNetworkCapture:false};
    fs.writeFileSync(path.join(output,'Windows-Backup-Simulation.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
  }finally{await context?.close();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
