/* Android starts on the welcome page; each workspace opens only on request. */
(() => {
  "use strict";
  const welcome = document.getElementById("android-welcome");
  const welcomeTitle = document.getElementById("android-welcome-title");
  const setupButton = document.getElementById("android-welcome-setup");
  const exampleButton = document.getElementById("android-welcome-example");
  const backupButton = document.getElementById("android-welcome-backup");
  const advanced = document.getElementById("android-welcome-advanced");
  const planned = document.getElementById("android-welcome-planned");
  const welcomeStatus = document.getElementById("android-welcome-status");
  const container = document.getElementById("android-workspace");
  if (!welcome || !welcomeTitle || !setupButton || !exampleButton || !container) return;
  let view = null, service = null, householdLease = null, exampleMeterLease = null, historyBackupLease = null;
  const historyBackupLeases = new Map();
  const legacyExampleProfile = Object.freeze({id:"wienernetze",operatorId:"wienernetze",label:"Wiener Netze",meterIds:Object.freeze(["AT0010001010012345678901234567890","AT0010001010012345678901234567891"])});
  function exampleProfile(profileId = "wienernetze") {
    const profile = typeof globalThis.EnergyExampleScenarios?.get === "function" ? EnergyExampleScenarios.get(profileId) : profileId === "wienernetze" ? legacyExampleProfile : null;
    if (!profile || !["wienernetze","netz-noe"].includes(profile.id) || profile.id !== profileId) throw Error("example-profile-unavailable");
    return profile;
  }
  function historyForProfile(profileId = "wienernetze") {
    const profile = exampleProfile(profileId);
    if (historyBackupLeases.has(profile.id)) return historyBackupLeases.get(profile.id);
    const lease = typeof globalThis.EnergyHistoryBackupPlatform?.acquire === "function"
      ? globalThis.EnergyExampleScenarios ? EnergyHistoryBackupPlatform.acquire({profileId:profile.id}) : EnergyHistoryBackupPlatform.acquire() : null;
    historyBackupLeases.set(profile.id, lease);return lease;
  }
  function fallbackExampleSource(profile) {
    if (profile.id === "wienernetze") return EnergyWienerNetzeDemo.create({runtime:"android",now:Date.now});
    // Generic invented quantities, not a purported Netz-NÖ API response.
    return Object.freeze({async readYesterday() {
      const {day,referenceDay} = EnergyDayAnalysis.examplePair(Date.now()), samples = new Map([[day.date,day],[referenceDay.date,referenceDay]]);
      const registry = EnergySourceRegistry.create({example:{listDates:async()=>[...samples.keys()],getDay:async date=>samples.get(date)||null}},{runtime:"android"});
      const read = async date => {const result=await registry.getDay("example",date);if(result?.kind!=="demo")throw Error("example-only");return {...result.day,demo:true};};
      return {day:await read(day.date),referenceDay:await read(referenceDay.date)};
    }});
  }
  let active = true, opening = false, generation = 0;
  function showAdvanced() {
    if (!advanced || !planned) return;
    planned.hidden = advanced.checked !== true;
    advanced.setAttribute("aria-expanded", String(!planned.hidden));
    if (planned.hidden) for (const detail of planned.querySelectorAll("details")) detail.open = false;
  }
  advanced?.addEventListener("change", showAdvanced);
  if (advanced) advanced.checked = false;
  showAdvanced();
  function openExample(entry) {
    if (!active || view || opening) return;
    try {
      welcome.hidden = true;
      container.hidden = false;
      const registry = EnergySourceRegistry.create({}, {runtime: "android"});
      const restored = entry && typeof entry === "object" && entry.history
        ? EnergyBackupData.normalizeHistory(entry.history,{now:Date.now()}) : null;
      const restoredProfile = restored ? globalThis.EnergyExampleScenarios?.forMeter(restored.meterId) || (legacyExampleProfile.meterIds.includes(restored.meterId) ? legacyExampleProfile : null) : null;
      const requestedProfile = entry && typeof entry === "object" ? entry.profileId : undefined;
      if (restored && (!restoredProfile || requestedProfile !== undefined && requestedProfile !== restoredProfile.id)) throw Error("example-profile-mismatch");
      const profile = exampleProfile(restoredProfile?.id || requestedProfile || "wienernetze");
      const fallbackExample = fallbackExampleSource(profile);
      const fallbackSource = restored?.pairs.length ? {readYesterday:async()=>({
        day:restored.pairs[0].day,referenceDay:restored.pairs[0].referenceDay,history:restored.pairs
      })} : fallbackExample;
      historyBackupLease = historyForProfile(profile.id);
      // The native rehearsal has its own RAM session and never receives a household adapter.
      exampleMeterLease = typeof globalThis.EnergyAndroidExampleMeter?.acquire === "function"
        ? EnergyAndroidExampleMeter.acquire(profile.id) : profile.id === "wienernetze" && typeof globalThis.EnergyAndroidWienerNetze?.acquire === "function" ? EnergyAndroidWienerNetze.acquire() : null;
      if (profile.id === "netz-noe" && !exampleMeterLease) throw Error("example-profile-unavailable");
      const exampleLease = exampleMeterLease;
      const exampleSource = exampleLease
        ? {readYesterday: async () => exampleLease.hasDay()
          ? {...await exampleLease.readCached(), ...(typeof exampleLease.history === "function" ? {history:exampleLease.history()} : {})}
          : fallbackSource.readYesterday()}
        : fallbackSource;
      service = EnergyLocalService.createDemo({registry, exampleSource, defaultSimpleView:true});
      view = EnergyLocalView.mount(container, {service, platform: {
        kind: "android", demoOnly: true, exportAvailable: false,
        startInBackup: entry === "backup",
        guidedDemo: entry === undefined || entry?.guidedDemo === true,
        returnToWelcome: showWelcome,
        openHousehold: typeof globalThis.EnergyAndroidHousehold?.acquire === "function" ? openHousehold : undefined,
        backupFiles: globalThis.EnergyBackupPlatform?.files,
        historyBackup: historyBackupLease,
        historyBackupForProfile: historyForProfile,
        openHistoryOverview,
        exampleProfile: profile,
        exampleProfiles: typeof globalThis.EnergyExampleScenarios?.list === "function" ? EnergyExampleScenarios.list() : [legacyExampleProfile],
        changeExampleProfile,
        createTestAgent: EnergyWienerNetzeDemo.createTestAgent,
        exampleMeter: exampleLease,
        ...(profile.id === "wienernetze" ? {wienerNetze:exampleLease} : {})
      }});
    } catch (_) {
      showWelcome();
      if (welcomeStatus) {
        welcomeStatus.textContent = "Die Beispielansicht konnte gerade nicht gestartet werden. Bitte versuche es erneut.";
        welcomeStatus.hidden = false;
      }
    }
  }
  function changeExampleProfile(profileId) {
    if (!active || opening || !view || householdLease) throw Error("example-profile-unavailable");
    const profile = exampleProfile(profileId);
    clear();openExample({profileId:profile.id,guidedDemo:true});
  }
  function clear() {
    generation++;opening = false;
    service?.invalidatePending();
    view?.destroy();
    householdLease?.close();
    exampleMeterLease?.close();
    for (const lease of historyBackupLeases.values()) lease?.close();
    historyBackupLeases.clear();
    view = null; service = null; householdLease = null; exampleMeterLease = null; historyBackupLease = null;
  }
  function showWelcome(focus = true) {
    clear();
    container.hidden = true;
    welcome.hidden = false;
    if (advanced) advanced.checked = false;
    showAdvanced();
    if (welcomeStatus) {welcomeStatus.textContent = "";welcomeStatus.hidden = true;}
    if (focus) {
      welcomeTitle.focus({preventScroll: true});
      welcomeTitle.scrollIntoView({block: "start"});
    }
  }
  async function openHousehold({restoreBackup = false, invoiceProposal = null, openContract = false, contractScan = false, fromWelcome = false} = {}) {
    if (!active || opening || householdLease || (!view && !fromWelcome)) return;
    if (typeof globalThis.EnergyAndroidHousehold?.acquire !== "function") throw new Error("Der lokale Speicher ist gerade nicht verfügbar.");
    const requestId = ++generation;opening = true;
    let acquired, ownerGeneration = requestId;
    try {
      acquired = await EnergyAndroidHousehold.acquire();
      if (!active || requestId !== generation) {acquired?.close();return;}
      if (acquired?.mode !== "android-household" || !acquired.storageAdapter || typeof acquired.close !== "function") throw new Error("Der eigene App-Speicher ist nicht verfügbar.");
      clear();ownerGeneration = generation;householdLease = acquired;acquired = null;
      welcome.hidden = true;container.hidden = false;
      const store = EnergyLocalStore.create({adapter:householdLease.storageAdapter, defaultSimpleView:true,deferMaintenanceWrites:restoreBackup === true});
      const registry = EnergySourceRegistry.create({}, {runtime:"android"});
      service = EnergyLocalService.create({store,registry});
      historyBackupLease = historyForProfile("wienernetze");
      view = EnergyLocalView.mount(container,{service,platform:{
        kind:"android",nativeHousehold:true,demoOnly:false,exportAvailable:false,restoreBackup:restoreBackup === true,invoiceProposal,openContract:openContract === true,contractScan:contractScan === true,fromWelcome,
        backupFiles:globalThis.EnergyBackupPlatform?.files,
        historyBackup:historyBackupLease,
        historyBackupForProfile:historyForProfile,
        openHistoryOverview,
        saveMeasurements:globalThis.EnergyBackupPlatform?.saveMeasurements,
        meterDocuments:globalThis.EnergyMeterDocumentsPlatform,
        invoiceCapture:typeof globalThis.EnergyInvoicePlatform?.capture === "function" ? options=>EnergyInvoicePlatform.capture(options) : undefined,
        readPreparedInvoice:typeof globalThis.EnergyInvoicePlatform?.readSetup === "function" ? ()=>EnergyInvoicePlatform.readSetup() : undefined,
        closeHousehold:()=>{if (active && householdLease) {if (fromWelcome) showWelcome();else {clear();openExample();}}}
      }});
    } catch (error) {
      acquired?.close();
      if (!active || ownerGeneration !== generation) return;
      if (active && householdLease) showWelcome();
      throw Object.assign(new Error("Deine eigene Übersicht konnte nicht geöffnet werden. Vorhandene Daten bleiben unverändert."),{code:"storage-unavailable"});
    } finally {if (requestId === generation) opening = false;}
  }
  function unmount() {
    active = false;clear();
  }
  async function openHistoryOverview(profileId = "wienernetze") {
    if(!active||opening)throw new Error("Die Verbrauchstage sind gerade nicht verfügbar.");
    const profile=exampleProfile(profileId), lease=historyForProfile(profile.id);
    if(!lease?.available())throw new Error("Die Verbrauchstage sind gerade nicht verfügbar.");
    const requestId=++generation;opening=true;
    try{
      // Only the explicit completion button opens this independent store.
      const snapshot=await lease.snapshot();
      if(!active||requestId!==generation)return;
      if(!snapshot.history?.pairs.length)throw new Error("Keine aktuellen Verbrauchstage vorhanden.");
      const history=EnergyBackupData.normalizeHistory(snapshot.history,{now:Date.now()});
      const actual = globalThis.EnergyExampleScenarios?.forMeter(history.meterId) || (legacyExampleProfile.meterIds.includes(history.meterId) ? legacyExampleProfile : null);
      if(actual?.id!==profile.id)throw Error("example-profile-mismatch");
      clear();openExample({history,profileId:profile.id});
    }finally{if(requestId===generation)opening=false;}
  }
  async function openFromWelcome(restoreBackup = false) {
    try {await openHousehold({fromWelcome: true, restoreBackup});}
    catch (_) {
      if (active && welcomeStatus && !welcome.hidden) {
        welcomeStatus.textContent = restoreBackup ? "Der Gerätewechsel ist gerade nicht verfügbar. Bitte versuche es erneut." : "Die lokale Ansicht ist gerade nicht verfügbar. Bitte versuche es erneut.";
        welcomeStatus.hidden = false;
      }
    }
  }
  setupButton.addEventListener("click", () => openFromWelcome());
  exampleButton.addEventListener("click", () => openExample());
  backupButton?.addEventListener("click", () => openFromWelcome(true));
  addEventListener("eaa-android-back", event => {
    if (opening || view?.goBack?.() === true) event.preventDefault();
  });
  addEventListener("pagehide", unmount);
  addEventListener("pageshow", () => {
    if (active) return;
    active = true;
    showWelcome(false);
  });
})();
