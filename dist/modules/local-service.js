/* Application layer. Providers, persistence and clock can be replaced per platform. */
(() => {
  "use strict";
  const exampleFailure = () => Object.assign(new Error("Die Beispieltage konnten nicht sicher übernommen werden."),{code:"unexpected-response"});
  function exampleRecord(value, required, optional = []) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw exampleFailure();
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    if (required.some(key => !Object.hasOwn(fields,key)) || keys.some(key => !required.includes(key) && !optional.includes(key) || !Object.hasOwn(fields[key],"value"))) throw exampleFailure();
    return Object.fromEntries(keys.map(key => [key,fields[key].value]));
  }
  function exampleList(value, limit, minimum = 0) {
    if (!Array.isArray(value)) throw exampleFailure();
    const length = Object.getOwnPropertyDescriptor(value,"length")?.value;
    if (!Number.isSafeInteger(length) || length < minimum || length > limit) throw exampleFailure();
    const fields = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(fields);
    if (keys.length !== length+1 || keys.some(key => key !== "length" && (typeof key !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key)>=length || !Object.hasOwn(fields[key],"value")))) throw exampleFailure();
    return Array.from({length},(_,index) => {if (!Object.hasOwn(fields[String(index)] || {},"value")) throw exampleFailure();return fields[String(index)].value;});
  }
  function exampleDayCopy(value) {
    const day = exampleRecord(value,["date","timeZone","start","end","expectedIntervals","intervals","receivedIntervals","missingIntervals","complete","demo"]);
    if (day.demo !== true || day.timeZone !== "Europe/Vienna") throw exampleFailure();
    const rows = exampleList(day.intervals,100).map(row => {
      const fields = exampleRecord(row,["start","end","kwh","quality"]);
      if (!Number.isSafeInteger(fields.start) || !Number.isSafeInteger(fields.end) || typeof fields.kwh !== "number" || !Number.isFinite(fields.kwh) || fields.kwh<0 || fields.kwh>1000000 || !["measured","substitute","provisional","unknown"].includes(fields.quality)) throw exampleFailure();
      return {start:fields.start,end:fields.end,kwh:fields.kwh,quality:fields.quality};
    });
    const copy = {date:day.date,timeZone:day.timeZone,start:day.start,end:day.end,expectedIntervals:day.expectedIntervals,
      intervals:rows,receivedIntervals:day.receivedIntervals,missingIntervals:day.missingIntervals,complete:day.complete,demo:true};
    try {EnergyDayAnalysis.validateDay(copy);} catch (_) {throw exampleFailure();}
    rows.sort((a,b) => a.start-b.start);return copy;
  }
  function examplePairCopy(value, allowNullReference = false) {
    const fields = exampleRecord(value,["day","referenceDay"]);
    const day = exampleDayCopy(fields.day), referenceDay = allowNullReference && fields.referenceDay === null ? null : exampleDayCopy(fields.referenceDay);
    if (referenceDay && referenceDay.date !== EnergyDayAnalysis.previousWeekDate(day.date)) throw exampleFailure();
    return {day,referenceDay};
  }
  function create({store,registry,clock=Date.now,exampleSource,exampleMeasurementsOnly=false,includeExampleCurve=false}={}) {
    // Older Android entry points requested this mode while still passing their native store.
    if (exampleMeasurementsOnly) return createDemo({registry, exampleSource, clock});
    if (!store || !registry) throw new Error("Lokaler Speicher und Datenquellen fehlen.");
    let loaded=false, demo=false, exampleDay=null, exampleReference=null, examplePrice=null, exampleAgent=true, selectedDate=null, generation=0, pendingRead=null;
    let exampleSimple=false, exampleTrial=null, examplePairs=null, exampleSelectedDate=null;
    function today(now=clock()) {
      const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Vienna",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).map(part=>[part.type,part.value]));
      return parts.year+"-"+parts.month+"-"+parts.day;
    }
    function real() { if (!loaded) { loaded=true; return store.load(); } return store.maintain(); }
    function demoHistory() {
      if (!exampleDay) return null;
      if (examplePairs) {
        const actual = new Map();
        for (const pair of examplePairs.values()) {actual.set(pair.day.date,pair.day);if (pair.referenceDay) actual.set(pair.referenceDay.date,pair.referenceDay);}
        return {days:[...actual.values()].sort((a,b) => a.date.localeCompare(b.date)),startDate:[...examplePairs.keys()].sort().slice(-7)[0]};
      }
      if (!globalThis.EnergyComfort) return null;
      const generated=EnergyComfort.exampleHistory(exampleDay.end);
      return {...generated,days:generated.days.map(day=>day.date===exampleDay.date ? exampleDay : day.date===exampleReference?.date ? exampleReference : day)};
    }
    function snapshot() {
      const cached=real();
      const entries=cached.data.entries;
      const days=entries.map(entry=>entry.day.date).reverse();
      if (!days.includes(selectedDate)) selectedDate=days[0] || null;
      const exampleDates = examplePairs ? [...examplePairs.keys()].sort().reverse() : exampleDay ? [exampleDay.date] : [];
      if (examplePairs && !examplePairs.has(exampleSelectedDate)) exampleSelectedDate=exampleDates[0] || null;
      const selectedPair = examplePairs?.get(exampleSelectedDate);
      const day=demo ? selectedPair?.day || exampleDay : entries.find(entry=>entry.day.date===selectedDate)?.day || null;
      const price=demo ? examplePrice : cached.data.settings.priceCt;
      const agentEnabled=demo ? exampleAgent : cached.data.settings.agentEnabled;
      const simpleView=demo ? exampleSimple : cached.data.settings.simpleView;
      const nightTrial=demo ? exampleTrial : cached.data.settings.nightTrial;
      // Both real days come from the same validated household model; never mix demo and own history.
      const referenceDate=day ? EnergyDayAnalysis.previousWeekDate(day.date) : null;
      const referenceDay=demo ? selectedPair ? selectedPair.referenceDay : exampleReference : entries.find(entry=>entry.day.date===referenceDate)?.day || null;
      const summary=day ? (globalThis.EnergyAgentPort ? EnergyAgentPort.local(day,{enabled:agentEnabled,priceCt:price,referenceDay}) : EnergyDayAnalysis.summarize(day,price)) : null;
      if (summary && !agentEnabled) summary.insights=[];
      const comfortDays=demo ? demoHistory()?.days || [] : entries.map(entry=>entry.day);
      const now=clock();
      const briefing=globalThis.EnergyComfort ? EnergyComfort.briefing({day,days:comfortDays,agentEnabled,now}) : null;
      const experiment=globalThis.EnergyComfort && nightTrial && agentEnabled ? EnergyComfort.experiment({days:comfortDays,startDate:nightTrial.startDate,now,startsNextNight:!demo}) : null;
      const baseline=globalThis.EnergyComfort && !nightTrial && (!demo || examplePairs) ? EnergyComfort.experiment({days:comfortDays,startDate:demo ? demoHistory().startDate : today(now),now,startsNextNight:!demo}) : null;
      const canStart=Boolean(globalThis.EnergyComfort && agentEnabled && !nightTrial && (demo && !examplePairs || baseline?.baselineCount===7));
      const trialEligibility={canStart,baselineCount:demo && !examplePairs ? 7 : baseline?.baselineCount || 0,requiredCount:7,
        reason:nightTrial ? "Ein Sparversuch ist bereits gestartet." : !agentEnabled ? "Schalte für den Sparversuch den lokalen Agenten ein." :
          !globalThis.EnergyComfort ? "Der Sparversuch ist in dieser Ansicht nicht verfügbar." : canStart ? (demo ? "Du kannst den Versuch mit erfundenen Daten durchspielen." : "Die sieben Tage der Vorherwoche liegen vollständig und gemessen vor.") :
            "Für den Start brauchst du die sieben vollständigen, gemessenen Vortage. Vorhanden: "+(baseline?.baselineCount || 0)+" von 7. Es werden keine fehlenden Werte ergänzt."};
      const state = {version:1,source:demo ? "demo" : "local",demo,days:demo ? exampleDates : days,demoDays:demo ? exampleDates.slice() : [],
        selectedDay:day ? JSON.parse(JSON.stringify(day)) : null,
        summary,contract:demo ? EnergyLocalStore.blank().contract : cached.data.contract,
        settings:{retentionDays:30,priceCt:price,agentEnabled,simpleView,nightTrial:nightTrial ? {...nightTrial} : null},briefing,experiment,trialEligibility,
        remembered:cached.remembered,storageStatus:cached.storageStatus,
        meterId:demo ? null : cached.data.meterId,
        invoiceSetup:demo || !cached.data.invoiceSetup ? null : {...cached.data.invoiceSetup},
        connection:{status:"not-connected",canReadMeasurements:false},sources:registry.listSources()};
      if (includeExampleCurve && demo && referenceDay?.demo === true && summary?.comparison?.status === "available") {
        state.exampleReferenceKwh = EnergyDayAnalysis.summarize(referenceDay).slots.map(slot => slot.kwh);
      }
      return state;
    }
    async function readExample() {
      const request=++generation;
      // exampleSource is bundled executable adapter code. Its returned data is
      // validated below; this is not a sandbox for arbitrary third-party code.
      const response=await exampleSource.readYesterday();
      if (request!==generation) throw Object.assign(new Error(),{code:"request-cancelled"});
      const fields=exampleRecord(response,["day","referenceDay"],["history"]);
      const {day,referenceDay}=examplePairCopy({day:fields.day,referenceDay:fields.referenceDay},Object.hasOwn(fields,"history"));
      let history=null;
      if (Object.hasOwn(fields,"history")) {
        history=new Map();const now=clock(),observed=new Map();
        if (!Number.isSafeInteger(now) || now<0 || now>4102444800000) throw exampleFailure();
        for (const value of exampleList(fields.history,30,1)) {
          const pair=examplePairCopy(value,true),age=EnergyDayAnalysis.daysAgo(pair.day.date,now);
          const referenceAge=pair.referenceDay ? EnergyDayAnalysis.daysAgo(pair.referenceDay.date,now) : null;
          if (age<1 || age>30 || (referenceAge !== null && (referenceAge<1 || referenceAge>30)) || history.has(pair.day.date)) throw exampleFailure();
          for (const value of [pair.day,pair.referenceDay].filter(Boolean)) {
            const encoded=JSON.stringify(value);
            if (observed.has(value.date) && observed.get(value.date)!==encoded) throw exampleFailure();
            observed.set(value.date,encoded);
          }
          history.set(pair.day.date,pair);
        }
        if (!history.has(day.date) || JSON.stringify(history.get(day.date))!==JSON.stringify({day,referenceDay})) throw exampleFailure();
      }
      if (!demo) { examplePrice=null;exampleAgent=true;exampleSimple=real().data.settings.simpleView; }
      if (!demo || exampleDay?.date!==day.date) exampleTrial=null;
      demo=true;exampleDay=day;exampleReference=referenceDay;examplePairs=history;
      if (!history?.has(exampleSelectedDate)) exampleSelectedDate=day.date;
      return snapshot();
    }
    function example() {
      if (exampleSource) return readExample();
      const {day,referenceDay}=EnergyDayAnalysis.examplePair(clock());
      if (!demo) { exampleSimple=real().data.settings.simpleView;exampleTrial=null; }
      if (exampleDay?.date!==day.date) exampleTrial=null;
      demo=true;examplePrice=null;exampleAgent=true;exampleDay=day;exampleReference=referenceDay;examplePairs=null;exampleSelectedDate=null;
      return snapshot();
    }
    function leaveExample() { if (exampleSource) generation++;demo=false;exampleDay=null;exampleReference=null;examplePairs=null;exampleSelectedDate=null;examplePrice=null;exampleTrial=null;return snapshot(); }
    function selectDay(date) {
      const valid=demo ? examplePairs ? examplePairs.has(date) : date===exampleDay.date : real().data.entries.some(entry=>entry.day.date===date);
      if (!valid) throw new Error("Dieser Verbrauchstag ist nicht gespeichert.");
      if (demo && examplePairs) exampleSelectedDate=date;else if (!demo) selectedDate=date;
      return snapshot();
    }
    function saveSettings(fields) {
      if (!fields || Object.keys(fields).some(key=>!["priceCt","retentionDays","agentEnabled","simpleView"].includes(key))) throw new Error("Die Einstellung ist nicht gültig.");
      const model=real().data;
      const settings={...model.settings,...(demo ? {priceCt:examplePrice,agentEnabled:exampleAgent,simpleView:exampleSimple,nightTrial:exampleTrial} : {}),...fields};
      EnergyLocalStore.normalize({...model,settings},clock());
      if (demo) { examplePrice=settings.priceCt;exampleAgent=settings.agentEnabled;exampleSimple=settings.simpleView; }
      else store.save({...model,settings});
      return snapshot();
    }
    function startNightTrial() {
      if (!globalThis.EnergyComfort) throw new Error("Der Sparversuch ist in dieser Ansicht nicht verfügbar.");
      const model=real().data;
      if (!(demo ? exampleAgent : model.settings.agentEnabled)) throw new Error("Schalte für den Sparversuch zuerst den lokalen Agenten ein.");
      if (demo ? exampleTrial : model.settings.nightTrial) throw new Error("Ein Sparversuch ist bereits gestartet. Beende ihn vor einem neuen Versuch.");
      // Bind the readiness check and saved date to the same calendar instant,
      // including a start that crosses Vienna midnight while the UI updates.
      const now=clock(),startDate=demo ? demoHistory().startDate : today(now);
      if (!demo || examplePairs) {
        const baseline=EnergyComfort.experiment({days:demo ? demoHistory().days : model.entries.map(entry=>entry.day),startDate,now,startsNextNight:!demo});
        if (baseline.baselineCount!==7) throw new Error("Für den Start brauchst du die sieben vollständigen, gemessenen Vortage. Vorhanden: "+baseline.baselineCount+" von 7.");
      }
      const trial={kind:"night-use",startDate};
      if (demo) exampleTrial=trial;
      else store.save({...model,settings:{...model.settings,nightTrial:trial}});
      return snapshot();
    }
    function stopNightTrial() {
      if (demo) exampleTrial=null;
      else { const model=real().data;store.save({...model,settings:{...model.settings,nightTrial:null}}); }
      return snapshot();
    }
    function saveContract(fields) {
      if (demo) throw new Error("Kehre für deine Vertragsdaten zuerst zur lokalen Übersicht zurück.");
      if (fields && ["supplier","tariff","networkOperator","contractNumber"].some(key => typeof fields[key] === "string" && fields[key].length > 200)) {
        throw Object.assign(new Error("Bitte kürze die Vertragsangaben auf höchstens 200 Zeichen pro Textfeld."), {code:"invalid-contract-length"});
      }
      const model=real().data;
      store.save({...model,contract:{...model.contract,...fields}});
      return snapshot();
    }
    function saveInvoiceSetup(value) {
      if(demo)throw new Error("Kehre für deine Rechnungsangaben zuerst zur lokalen Übersicht zurück.");
      if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Bitte Stromzählpunkt und Netzbetreiber selbst bestätigen.");
      const fields=Object.getOwnPropertyDescriptors(value);
      if(Reflect.ownKeys(fields).length!==3||!["meterId","operatorId","confirmed"].every(key=>Object.hasOwn(fields,key))||
          Reflect.ownKeys(fields).some(key=>!Object.hasOwn(fields[key],"value"))||fields.confirmed.value!==true) {
        throw new Error("Bitte Stromzählpunkt und Netzbetreiber selbst bestätigen.");
      }
      const current=real();
      if(current.storageStatus==="unavailable")throw new Error("Dein gespeichertes Profil ist gerade nicht lesbar. Die Rechnungsangaben wurden nicht geändert.");
      const model=current.data;
      if(model.meterId&&model.meterId!==fields.meterId.value)throw new Error("Der Stromzählpunkt passt nicht zu deinen gespeicherten Messwerten. Die bestehenden Daten bleiben erhalten.");
      store.save({...model,invoiceSetup:{meterId:fields.meterId.value,operatorId:fields.operatorId.value}});
      return snapshot();
    }
    function clearInvoiceSetup() {
      if(demo)throw new Error("Kehre zum Entfernen deiner Rechnungsangaben zuerst zur lokalen Übersicht zurück.");
      const current=real();
      if(current.storageStatus==="unavailable")throw new Error("Dein gespeichertes Profil ist gerade nicht lesbar. Die Rechnungsangaben wurden nicht entfernt.");
      store.save({...current.data,invoiceSetup:null});return snapshot();
    }
    function setRemember(value, options) {
      if (demo) throw new Error("Beispieldaten werden nicht gespeichert. Kehre zuerst zu deinen Daten zurück.");
      if (options !== undefined) {
        if (value !== true || !options || typeof options.expectedText !== "string" || !Number.isSafeInteger(options.expectedGeneration) || !Number.isSafeInteger(options.expectedRevision)) throw Object.assign(new Error(),{code:"backup-confirmation-required"});
        const current = backupSnapshot();
        if (current.generation !== options.expectedGeneration || current.revision !== options.expectedRevision || current.text !== options.expectedText) throw Object.assign(new Error(),{code:"backup-target-changed"});
        if (options.signal?.aborted || (options.isActive && !options.isActive())) throw Object.assign(new Error(),{code:"backup-cancelled"});
      }
      real();store.setRemember(value);return snapshot();
    }
    function clear() {
      if (demo) throw new Error("Kehre zum Löschen zuerst zu deinen Daten zurück.");
      invalidatePending(); // In-flight adapters must never repopulate deleted data.
      store.clear();selectedDate=null;return snapshot();
    }
    function exportData() {
      if (demo) throw new Error("In der Beispielansicht ist der Datenexport gesperrt.");
      return JSON.stringify(real().data,null,2);
    }
    function exportMeasurements(from, to) {
      if (demo) throw Object.assign(new Error(), {code:"demo-active"});
      try {
        EnergyDayAnalysis.bounds(from);
        EnergyDayAnalysis.bounds(to);
        if (from > to) throw new Error();
      } catch (_) {
        throw Object.assign(new Error(), {code:"export-date-range"});
      }
      const current = real();
      if (current.storageStatus === "unavailable") throw Object.assign(new Error(), {code:"storage-unavailable"});
      const days = current.data.entries.map(entry => entry.day).filter(day => day.date >= from && day.date <= to);
      if (!days.some(day => day.intervals.length)) throw Object.assign(new Error(), {code:"export-no-values"});
      const lines = ["Datum_Wien;Beginn_UTC;Ende_UTC;Verbrauch_kWh;Qualitaet"];
      let count = 0;
      for (const day of days) {
        const {slots} = EnergyDayAnalysis.summarize(day);
        for (const {start, end, kwh, quality} of slots) {
          if (kwh !== null) count++;
          lines.push([day.date, new Date(start).toISOString(), new Date(end).toISOString(),
            kwh === null ? "" : String(kwh).replace(".", ","),
            kwh === null ? "fehlt" : ({measured:"gemessen",substitute:"Ersatzwert",provisional:"vorläufig",unknown:"unbekannt"})[quality]].join(";"));
        }
      }
      return Object.freeze({csv:lines.join("\n") + "\n", dayCount:days.length, count});
    }
    function backupSnapshot() {
      if(demo)throw Object.assign(new Error(),{code:"backup-example-only"});
      const current=real();
      if(current.storageStatus==="unavailable")throw Object.assign(new Error(),{code:"storage-unavailable"});
      const data=current.data;
      const customView = data.settings.simpleView !== (store.defaultSimpleView === true);
      return {text:JSON.stringify(data),generation,revision:current.revision,hasData:Boolean(data.meterId||data.invoiceSetup||data.entries.length||Object.values(data.contract).some(Boolean)||data.settings.priceCt!==null||!data.settings.agentEnabled||customView||data.settings.nightTrial)};
    }
    function restoreBackup(text,options) {
      if(demo||pendingRead)throw Object.assign(new Error(),{code:"backup-connection-active"});
      if(!options||options.confirmed!==true||typeof options.expectedText!=="string"||!Number.isSafeInteger(options.expectedGeneration)||typeof text!=="string"||text.length>1200000)throw Object.assign(new Error(),{code:"backup-confirmation-required"});
      if(options.signal?.aborted || (options.isActive && !options.isActive()))throw Object.assign(new Error(),{code:"backup-cancelled"});
      const current=backupSnapshot();
      if(current.generation!==options.expectedGeneration||current.revision!==options.expectedRevision||current.text!==options.expectedText)throw Object.assign(new Error(),{code:"backup-target-changed"});
      const next=EnergyLocalStore.normalize(JSON.parse(text),clock());
      // Revoke reads before replacing the one household. The store commits before
      // publishing the new in-memory model, and retains the user's storage choice.
      invalidatePending();store.save(next);selectedDate=null;return snapshot();
    }
    async function readSource({sourceId,meterId,date}={}) {
      if (demo || pendingRead) throw new Error("Eine Abfrage ist jetzt nicht möglich.");
      try { globalThis.EnergySourceRegistry.providerDefinition(sourceId); }
      catch { throw new Error("Für diese Quelle fehlt ein freigegebener Zählpunkt."); }
      if (typeof meterId !== "string" || !/^AT[0-9A-Z]{31}$/.test(meterId)) throw new Error("Für diese Quelle fehlt ein freigegebener Zählpunkt.");
      const beforeState=real(), before=beforeState.data;
      if (before.meterId && before.meterId !== meterId) throw new Error("Ein anderer Zählpunkt ist gespeichert. Vermische keine Haushalte.");
      const id=generation;
      const request={};
      pendingRead=request;
      try {
        const receipt=await registry.getDay(sourceId,date);
        if (id!==generation) throw new Error("Die Abfrage wurde nach dem Löschen verworfen.");
        const currentState=real(),current=currentState.data;
        if (currentState.revision!==beforeState.revision) throw new Error("Die lokalen Daten wurden während der Abfrage geändert. Die Antwort wurde verworfen.");
        if (receipt===null) return snapshot();
        if (receipt.sourceId!==sourceId || receipt.kind!=="provider" || receipt.meterId!==meterId || receipt.day.date!==date || receipt.day.demo ||
            (current.meterId && current.meterId!==meterId)) throw new Error("Die Datenquelle passt nicht zu diesem Haushalt.");
        const entries=current.entries.filter(entry=>entry.day.date!==date);
        entries.push({sourceId,receivedAt:clock(),day:receipt.day});
        store.save({...current,meterId,entries});selectedDate=date;
        return snapshot();
      } finally { if (pendingRead===request) pendingRead=null; }
    }
    function invalidatePending() {
      generation++;
      // The next grant may start a new read while the discarded old one finishes.
      // Its finally must never release the new request's guard.
      pendingRead=null;
      // Also invalidate authorization checks and replies waiting inside a source.
      // This cancels local acceptance; the platform still owns provider revocation.
      registry.invalidatePending?.();
    }
    return Object.freeze({load:snapshot,snapshot,example,leaveExample,selectDay,saveSettings,saveContract,saveInvoiceSetup,clearInvoiceSetup,startNightTrial,stopNightTrial,setRemember,clear,exportData,exportMeasurements,backupSnapshot,restoreBackup,readSource,invalidatePending});
  }
  function createDemo({registry, exampleSource, clock=Date.now, defaultSimpleView=false}) {
    // Every mount starts in a fresh session. The demo never receives a household storage adapter.
    const store = EnergyLocalStore.create({adapter: EnergyLocalStore.memoryAdapter(), clock, defaultSimpleView});
    const session = create({store, registry, exampleSource, clock, includeExampleCurve:true});
    function saveSettings(fields) {
      if (!fields || typeof fields!=="object" || Array.isArray(fields) || !Object.keys(fields).length ||
          Object.keys(fields).some(key=>!["agentEnabled","simpleView"].includes(key) || typeof fields[key]!=="boolean")) {
        throw new Error("Im Beispiel lassen sich der lokale Agent und die einfache Ansicht umschalten.");
      }
      return session.saveSettings(fields);
    }
    function startNightTrial() {
      if (!session.snapshot().demo) throw new Error("Öffne zuerst den Beispieltag, um den Sparversuch auszuprobieren.");
      return session.startNightTrial();
    }
    return Object.freeze({load: session.load, snapshot: session.snapshot, example: session.example,
      leaveExample: session.leaveExample, selectDay: session.selectDay, saveSettings,startNightTrial,stopNightTrial:session.stopNightTrial,
      invalidatePending: session.invalidatePending});
  }
  globalThis.EnergyLocalService=Object.freeze({create,createDemo});
})();
