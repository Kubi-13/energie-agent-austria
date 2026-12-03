/* Application layer. Providers, persistence and clock can be replaced per platform. */
(() => {
  "use strict";
  function create({store,registry,clock=Date.now}={}) {
    if (!store || !registry) throw new Error("Lokaler Speicher und Datenquellen fehlen.");
    let loaded=false, demo=false, exampleDay=null, exampleReference=null, examplePrice=null, exampleAgent=true, selectedDate=null, generation=0, pendingRead=null;
    function real() { if (!loaded) { loaded=true; return store.load(); } return store.maintain(); }
    function snapshot() {
      const cached=real(), days=cached.data.entries.map(entry=>entry.day.date).reverse();
      if (!days.includes(selectedDate)) selectedDate=days[0] || null;
      const day=demo ? exampleDay : cached.data.entries.find(entry=>entry.day.date===selectedDate)?.day || null;
      const price=demo ? examplePrice : cached.data.settings.priceCt;
      const agentEnabled=demo ? exampleAgent : cached.data.settings.agentEnabled;
      // Both real days come from the same validated household model; never mix demo and own history.
      const referenceDate=day ? EnergyDayAnalysis.previousWeekDate(day.date) : null;
      const referenceDay=demo ? exampleReference : cached.data.entries.find(entry=>entry.day.date===referenceDate)?.day || null;
      const summary=day ? (globalThis.EnergyAgentPort ? EnergyAgentPort.local(day,{enabled:agentEnabled,priceCt:price,referenceDay}) : EnergyDayAnalysis.summarize(day,price)) : null;
      if (summary && !agentEnabled) summary.insights=[];
      return {version:1,source:demo ? "demo" : "local",demo,days:demo ? [exampleDay.date] : days,
        selectedDay:day ? JSON.parse(JSON.stringify(day)) : null,
        summary,contract:demo ? EnergyLocalStore.blank().contract : cached.data.contract,
        settings:{retentionDays:30,priceCt:price,agentEnabled},remembered:cached.remembered,storageStatus:cached.storageStatus,
        meterId:demo ? null : cached.data.meterId,
        connection:{status:"not-connected",canReadMeasurements:false},sources:registry.listSources()};
    }
    function example() {
      demo=true; examplePrice=null; exampleAgent=true;exampleDay=EnergyDayAnalysis.example(clock());
      const referenceDate=EnergyDayAnalysis.previousWeekDate(exampleDay.date);
      // Noon UTC on the following calendar day gives example() the intended previous day in Vienna, also at DST changes.
      exampleReference=EnergyDayAnalysis.example(Date.parse(referenceDate+"T12:00:00Z")+86400000);
      exampleReference.intervals=exampleReference.intervals.map(row=>({...row,kwh:Math.round(row.kwh*0.8*1000000)/1000000}));
      return snapshot();
    }
    function leaveExample() { demo=false;exampleDay=null;exampleReference=null;examplePrice=null;return snapshot(); }
    function selectDay(date) {
      const valid=demo ? date===exampleDay.date : real().data.entries.some(entry=>entry.day.date===date);
      if (!valid) throw new Error("Dieser Verbrauchstag ist nicht gespeichert.");
      if (!demo) selectedDate=date;
      return snapshot();
    }
    function saveSettings(fields) {
      if (!fields || Object.keys(fields).some(key=>!["priceCt","retentionDays","agentEnabled"].includes(key))) throw new Error("Die Einstellung ist nicht gültig.");
      const model=real().data;
      const settings={...model.settings,...(demo ? {priceCt:examplePrice,agentEnabled:exampleAgent} : {}),...fields};
      EnergyLocalStore.normalize({...model,settings},clock());
      if (demo) { examplePrice=settings.priceCt;exampleAgent=settings.agentEnabled; }
      else store.save({...model,settings});
      return snapshot();
    }
    function saveContract(fields) {
      if (demo) throw new Error("Kehre für deine Vertragsdaten zuerst zur lokalen Übersicht zurück.");
      const model=real().data;
      store.save({...model,contract:{...model.contract,...fields}});
      return snapshot();
    }
    function setRemember(value) {
      if (demo) throw new Error("Beispieldaten werden nicht gespeichert. Kehre zuerst zu deinen Daten zurück.");
      real();store.setRemember(value);return snapshot();
    }
    function clear() {
      if (demo) throw new Error("Kehre zum Löschen zuerst zu deinen Daten zurück.");
      invalidatePending(); // In-flight adapters must never repopulate deleted data.
      store.clear();selectedDate=null;return snapshot();
    }
    function exportData() {
      if (demo) throw new Error("Beispieldaten werden nicht als eigene Daten exportiert.");
      return JSON.stringify(real().data,null,2);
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
    return Object.freeze({load:snapshot,snapshot,example,leaveExample,selectDay,saveSettings,saveContract,setRemember,clear,exportData,readSource,invalidatePending});
  }
  globalThis.EnergyLocalService=Object.freeze({create});
})();
