/* UI integration with explicit synthetic OCR/Android bridges. Real OCR is tested separately. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright");
const root = path.resolve(__dirname, "..");
const origin = "https://invoice-flow.beispiel.test";
const meterId = "AT0010001010012345678901234567890";
const syntheticText = "Netzbetreiber: Wiener Netze\nStrom Zählpunkt: " + meterId + "\nIBAN: AT611904300234573201\nPRIVATE-ADRESSE-TEST\nPRIVATE-ROHTEXT-TEST";
const syntheticImage = {name:"nur-synthetischer-test.png",mimeType:"image/png",buffer:Buffer.from("Explicit UI fixture; real decoding is covered by invoice-ocr.browser.cjs")};
const reports = [];

async function environment(browser, mode, large = false) {
  const context = await browser.newContext({offline:true,serviceWorkers:"block",viewport:{width:412,height:900},locale:"de-AT",timezoneId:"Europe/Vienna",reducedMotion:"reduce"});
  const external = [], api = [], errors = [];
  const page = await context.newPage();page.setDefaultTimeout(10000);
  page.on("pageerror",error => errors.push(error.message));
  context.on("request",request => {const url = new URL(request.url());if (url.origin !== origin) external.push(request.url());if (url.pathname.startsWith("/api/")) api.push(url.pathname);});
  await context.route("**/*", route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1);
    if (url.origin !== origin || !/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes("..")) return route.abort();
    if (name === "modules/invoice-ocr.js") return route.fulfill({contentType:"application/javascript",body:`
      globalThis.__ocrCalls=0;globalThis.__ocrAborts=0;globalThis.__ocrWait=false;
      globalThis.EnergyInvoiceOcr=Object.freeze({async recognize(file,{signal}={}){
        __ocrCalls++;
        if(__ocrWait)await new Promise((resolve,reject)=>{
          const stop=()=>{__ocrAborts++;reject(new DOMException('Synthetic cancelled request','AbortError'));};
          if(signal?.aborted)stop();else signal?.addEventListener('abort',stop,{once:true});
        });
        return {text:${JSON.stringify(syntheticText)},confidence:0.91};
      }});`});
    const overrides = mode === "android" ? {"day.html":"android/web/day.html","android-boot.js":"android/web/android-boot.js","invoice-platform.js":"android/web/invoice-platform.js","backup-platform.js":"android/web/backup-platform.js","household-platform.js":"android/web/household-platform.js"} : {};
    const file = path.join(root, overrides[name] || "dist/" + name);
    if (!fs.existsSync(file)) return route.fulfill({status:404,body:""});
    return route.fulfill({path:file});
  });
  if (mode === "protected" || mode === "legacy") {
    const cdp = await context.newCDPSession(page);await cdp.send("WebAuthn.enable",{enableUI:false});
    await cdp.send("WebAuthn.addVirtualAuthenticator",{options:{protocol:"ctap2",transport:"internal",ctap2Version:"ctap2_1",hasResidentKey:true,hasUserVerification:true,isUserVerified:true,hasPrf:mode === "protected",automaticPresenceSimulation:true}});
  }
  if (mode === "android") await page.addInitScript(() => {
    globalThis.__native = {reads:0,saves:0,clears:0,captures:0,cancelled:0,legacyCalls:0,setup:null,nextCapture:"cancelled"};
    globalThis.__household = {reads:0,writes:0,text:null,rev:0};
    const revision = () => "a".repeat(32) + "-" + __household.rev;
    globalThis.HouseholdHost = {
      read(){if(globalThis.__seedHousehold){__household.text=globalThis.__seedHousehold;delete globalThis.__seedHousehold;}__household.reads++;return JSON.stringify({ok:true,value:__household.text,revision:revision()});},
      write(text,proof){
        if (proof !== revision()) return '{"ok":false}';
        __household.writes++;__household.text=text;__household.rev++;
        return JSON.stringify({ok:true,revision:revision()});
      }
    };
    globalThis.EnergyAndroidHost = {read(){__native.legacyCalls++;throw Error("Old profile is out of scope");},write(){__native.legacyCalls++;throw Error("Old profile is out of scope");},remove(){__native.legacyCalls++;throw Error("Old profile is out of scope");}};
    globalThis.InvoiceSetupHost = {
      read(){
        if (globalThis.__seedInvoice) {__native.setup=globalThis.__seedInvoice;delete globalThis.__seedInvoice;}
        __native.reads++;
        return JSON.stringify({ok:true,value:__native.setup ? JSON.stringify(__native.setup) : null});
      },
      save(text){__native.saves++;__native.setup=JSON.parse(text);return JSON.stringify({ok:true});},
      clear(){__native.clears++;__native.setup=null;return JSON.stringify({ok:true});}
    };
    globalThis.InvoiceHost = {
      requestImage(mode,requestId){__native.captures++;const status=__native.nextCapture;setTimeout(()=>dispatchEvent(new CustomEvent("eaa-invoice-image",{detail:{requestId,status,...(status==="ok"?{dataURL:"data:image/jpeg;base64,"+btoa(String.fromCharCode(255,216,255,1,2,255,217))}:{})}})),0);},
      cancelImage(){__native.cancelled++;}
    };
  });
  await page.goto(origin + "/day.html");
  if (mode === "legacy") {
    await page.evaluate(() => {
      const old = EnergyLocalStore.blank();
      old.contract.supplier = "Erfundener älterer Browserstand";
      localStorage.setItem(EnergyLocalStore.KEY, JSON.stringify(old));
    });
    await page.reload();
  }
  if (large) await page.evaluate(() => document.documentElement.style.setProperty("font-size","200%","important"));
  if (mode !== "android") {
    await page.locator("#passkey-demo").waitFor();
    await page.evaluate(() => {
      const original=EnergyLocalService;
      globalThis.EnergyLocalService=Object.freeze({...original,create(options){const service=original.create(options);globalThis.__inspectedService=service;return service;}});
    });
    if (mode === "legacy") {
      await page.locator("#passkey-setup").click();
      await page.waitForFunction(() => document.getElementById("passkey-status").textContent.includes("PRF"));
    }
    await page.locator(mode === "protected" ? "#passkey-setup" : mode === "demo" ? "#passkey-demo" : "#passkey-temporary").click();
  }
  if (mode !== "android") await page.locator("#local-navigation").waitFor();
  const withinViewport = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),true,mode + " horizontal overflow");
  const rawStorage = () => page.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(key => [key,localStorage.getItem(key)]))));
  const open = async () => {await page.locator("#local-tab-data").click();await page.locator("#local-invoice-open").click();await page.locator("#invoice-choose").waitFor();};
  const recognize = async () => {
    await page.locator("#invoice-file-input").setInputFiles(syntheticImage);await page.locator("#invoice-review").waitFor();
    if (process.env.EAA_SCREENSHOT_DIR) {
      fs.mkdirSync(process.env.EAA_SCREENSHOT_DIR,{recursive:true});
      await page.screenshot({path:path.join(process.env.EAA_SCREENSHOT_DIR,"Rechnung-pruefen-"+mode+".png"),fullPage:true});
    }
  };
  const save = async () => {
    assert.equal(await page.locator("#invoice-save").isEnabled(),false);
    await page.locator("#invoice-confirm").check();await page.locator("#invoice-save").click();await page.locator("#invoice-done").waitFor();
    assert.match(await page.locator("#invoice-saved-meter").innerText(),new RegExp(meterId));
  };
  const finish = async () => {
    await withinViewport();assert.deepEqual(external,[]);assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
    reports.push({mode,width:412,largeText:large,passed:true,externalRequests:0,apiRequests:0,ocr:"synthetic UI fixture",nativeDevice:false});
    await context.close();
  };
  return {context,page,open,recognize,save,finish,rawStorage,withinViewport};
}

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,args:["--disable-sync","--disable-background-networking","--disable-component-update"]});
  try {
    {
      const e = await environment(browser,"ram",true), p=e.page;
      const original=await e.rawStorage();await e.open();
      await p.locator("#invoice-file-input").setInputFiles([]);
      assert.equal(await p.evaluate(()=>__ocrCalls),0);
      await p.evaluate(()=>{__ocrWait=true;});
      await p.locator("#invoice-file-input").setInputFiles(syntheticImage);await p.locator("#invoice-recognizing").waitFor();
      await p.locator("#invoice-cancel").focus();await p.keyboard.press("Enter");await p.locator("#invoice-choose").waitFor();
      assert.equal(await p.evaluate(()=>__ocrAborts),1);assert.equal(await e.rawStorage(),original);
      await p.evaluate(()=>{__ocrWait=false;});await e.recognize();
      assert.doesNotMatch(await p.locator("#invoice-view").innerText(),/PRIVATE-|AT611904300234573201/);
      await e.withinViewport();await e.save();
      const state=await p.evaluate(()=>({setup:__inspectedService.snapshot().invoiceSetup,meterId:__inspectedService.snapshot().meterId}));
      assert.deepEqual(state,{setup:{meterId,operatorId:"wienernetze"},meterId:null});
      assert.equal(await e.rawStorage(),original,"RAM setup did not opt into persistence");
      await p.reload();await p.locator("#passkey-temporary").click();await e.open();
      assert.equal(await p.locator("#invoice-saved").isVisible(),false);
      await e.finish();
    }
    {
      const e=await environment(browser,"legacy"),p=e.page;
      const unchanged = await e.rawStorage();
      assert.match(unchanged,/Erfundener älterer Browserstand/);
      assert.equal(await p.locator("#local-remember").isVisible(),false);
      assert.equal(await p.evaluate(()=>__inspectedService.snapshot().contract.supplier),"");
      await e.open();await e.recognize();await e.save();
      await p.locator("#invoice-clear").click();await p.locator("#invoice-keep").click();
      assert.match(await p.locator("#invoice-saved-meter").innerText(),new RegExp(meterId));
      await p.locator("#invoice-clear").click();await p.locator("#invoice-confirm-clear").click();await p.locator("#invoice-choose").waitFor();
      assert.equal(await p.evaluate(()=>__inspectedService.snapshot().invoiceSetup),null);
      assert.equal(await e.rawStorage(),unchanged);
      await p.reload();await p.locator("#passkey-temporary").click();await e.open();
      assert.equal(await p.locator("#invoice-saved").isVisible(),false);
      assert.equal(await e.rawStorage(),unchanged);
      await e.finish();
    }
    {
      const e=await environment(browser,"protected",true),p=e.page;
      await p.locator("#passkey-lock").waitFor();await e.open();await e.recognize();await e.save();
      const stored=await e.rawStorage();assert.equal(stored.includes(meterId),false);assert.equal(stored.includes("invoiceSetup"),false);
      await p.locator("#passkey-lock").click();assert.equal(await p.locator("#invoice-view").count(),0);
      await p.locator("#passkey-unlock").click();await p.locator("#passkey-lock").waitFor();await e.open();
      assert.match(await p.locator("#invoice-saved-meter").innerText(),new RegExp(meterId));
      await e.finish();
    }
    {
      const e=await environment(browser,"demo"),p=e.page;
      const before=await e.rawStorage();await p.locator("#local-tab-data").click();
      assert.equal(await p.locator("#local-invoice-entry").isVisible(),false);
      assert.equal(await p.locator("#invoice-view").count(),0);
      assert.equal(await p.evaluate(()=>__ocrCalls),0);assert.equal(await e.rawStorage(),before);
      await e.finish();
    }
    {
      const e=await environment(browser,"android",true),p=e.page;
      await p.locator("#android-welcome-title").waitFor();
      assert.equal(await p.locator("#local-navigation").count(),0);
      assert.deepEqual(await p.evaluate(()=>[__native.reads,__household.reads,__native.captures]),[0,0,0]);
      await p.locator("#android-welcome-setup").click();await p.locator("#local-setup-photo").waitFor();
      await p.locator("#local-setup-photo").click();await p.locator("#invoice-choose").waitFor();
      assert.equal(await p.evaluate(()=>__native.saves),0);assert.equal(await p.evaluate(()=>__ocrCalls),0);
      await p.evaluate(()=>{__native.nextCapture="ok";});
      await p.locator("#invoice-capture").click();await p.locator("#invoice-review").waitFor();await e.withinViewport();
      assert.equal(await p.locator("#invoice-save").isEnabled(),false);await p.locator("#invoice-confirm").check();await p.locator("#invoice-save").click();
      await p.locator("#local-first-setup-storage").waitFor({state:"visible"});
      assert.deepEqual(await p.evaluate(()=>[__native.reads,__native.saves,__native.clears,__native.legacyCalls]),[0,0,0,0]);
      assert.equal(await p.evaluate(()=>__household.writes),0);
      await p.locator("#local-first-setup-keep").check();await p.locator("#local-first-setup-remember").click();await p.locator("#local-panel-overview").waitFor({state:"visible"});
      const saved=await p.evaluate(()=>__household.text);assert.equal(JSON.parse(saved).invoiceSetup.meterId,meterId);
      await p.addInitScript(record=>{globalThis.__seedHousehold=record;},saved);await p.reload();
      await p.locator("#android-welcome-example").click();await p.locator("#local-demo-skip").click();
      assert.doesNotMatch(await p.locator("#android-workspace").innerText(),/PRIVATE-|PRIVATE-ROHTEXT-TEST/);
      assert.equal(await p.locator("#local-confirmed-setup").isVisible(),false);
      assert.deepEqual(await p.evaluate(()=>[__native.reads,__household.reads,__native.captures]),[0,0,0]);
      assert.equal(await p.evaluate(()=>globalThis.__seedHousehold || __household.text),saved);
      await p.locator("#local-tab-contract").click();assert.match(await p.locator("#local-contract-demo").innerText(),/erfunden/);
      assert.equal(await p.locator("#local-contract-scan").count(),0);
      // A new explicit local entry, rather than a demo restart, may read the stored test-owned household.
      await p.reload();await p.locator("#android-welcome-setup").click();await p.locator("#local-panel-overview").waitFor({state:"visible"});
      await p.locator("#local-tab-data").click();assert.match(await p.locator("#local-confirmed-meter").innerText(),new RegExp(meterId));
      assert.equal(await p.evaluate(()=>__household.writes),0);assert.ok(await p.evaluate(()=>__household.reads)>0);
      assert.deepEqual(await p.evaluate(()=>[__native.reads,__native.saves,__native.clears,__native.legacyCalls]),[0,0,0,0]);
      assert.equal(await p.evaluate(()=>globalThis.__seedHousehold || __household.text),saved);await e.finish();
    }
    console.log(JSON.stringify({passed:true,syntheticOcr:true,realOcrTest:"tests/invoice-ocr.browser.cjs",osNetworkCapture:false,reports},null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
