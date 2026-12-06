/* One RAM-only API session feeding validated days into the local application.
 * Construction and local snapshots never contact a server. Credentials are
 * forwarded only by an explicit client.connect call and are never retained.
 */
(function (root) {
  "use strict";
  const SOURCE = "wienernetze.experimentalapi", RETENTION = 30 * 86400000;
  const meter = value => typeof value === "string" && /^AT[0-9A-Z]{31}$/.test(value);
  const copy = value => JSON.parse(JSON.stringify(value));
  const empty = () => ({connected:false,meters:[],selectedMeterId:null,day:null,lastSyncAt:null,nextSyncAt:null,
    sessionExpiresAt:null,retentionDays:30,storage:"memory"});
  const messages = Object.freeze({
    "household-mismatch":"Dieser API-Zählpunkt passt nicht zu deinen gespeicherten Daten. Die Haushalte wurden nicht vermischt.",
    "request-cancelled":"Diese Abfrage wurde nach einer Änderung der Sitzung verworfen.",
    "integration-disposed":"Diese Ansicht ist beendet. Öffne die App erneut.",
    "demo-active":"Kehre für deine persönlichen Messwerte zuerst aus dem Beispiel zurück.",
    "deletion-incomplete":"Die Löschung konnte nicht vollständig bestätigt werden. Bitte versuche es erneut; bei einer nicht erreichbaren API-Verbindung beende auch das lokale Programm.",
    "session-required":"Die API-Sitzung ist nicht mehr aktiv. Bitte verbinde deinen Zugang erneut.",
    "credentials-rejected":"Der API-Zugang wurde nicht angenommen. Bitte prüfe die Zugangsdaten.",
    "access-not-approved":"Der Zugriff auf diese API ist noch nicht freigegeben.",
    "already-connected":"Hier ist bereits ein API-Zugang verbunden.",
    "select-meter":"Bitte wähle zuerst deinen freigegebenen Zählpunkt aus.",
    "try-later":"Die nächste Abfrage ist noch nicht möglich. Bitte versuche es später erneut.",
    "provider-rate-limit":"Die Datenquelle erlaubt gerade keine weitere Abfrage.",
    "unexpected-response":"Die Antwort konnte nicht sicher gelesen werden. Es wurden keine neuen Werte übernommen.",
    "invalid-request":"Bitte prüfe die Angaben für diese Abfrage.",
    "wienernetze-not-active":"Der lokale Server stellt gerade keinen Wiener-Netze-Zugang bereit.",
    "unavailable":"Der Wiener-Netze-Zugang ist an dieser App-Adresse nicht verfügbar.",
    "network":"Die Verbindung antwortet gerade nicht. Bereits gespeicherte Werte bleiben erhalten.",
    "provider-unavailable":"Wiener Netze ist gerade nicht erreichbar. Bereits gespeicherte Werte bleiben erhalten.",
    "https-required":"Für diesen Zugriff ist eine geschützte HTTPS-Verbindung erforderlich.",
    "unsafe-origin":"Diese App-Adresse ist für den Zugriff nicht ausreichend geschützt.",
    "invalid-origin":"Die Anfrage passt nicht zur geöffneten App-Adresse.",
    "source-unavailable":"Die Verbindung konnte nicht abgeschlossen werden. Bereits gespeicherte Werte bleiben erhalten."
  });
  function failure(code) {
    const safe = Object.hasOwn(messages, code) ? code : "source-unavailable";
    const error = new Error(messages[safe]); error.code = safe; return error;
  }
  function create({client,store,clock=Date.now}={}) {
    if (!client || !store || !["session","connect","select","sync","disconnect","status"].every(key=>typeof client[key]==="function")) {
      throw failure("invalid-request");
    }
    let cached = null, heldAt = 0, expired = false, disposed = false, generation = 0;
    let serverNeedsDisconnect = false, tail = Promise.resolve(), deleting = null;

    function prune() {
      if (cached && (clock() >= cached.sessionExpiresAt || clock()-heldAt >= RETENTION ||
          (cached.day && clock()-cached.day.end >= RETENTION))) {
        cached=null; heldAt=0; expired=true;
      }
      return cached;
    }
    function authorized() {
      const state=prune();
      return !disposed && !!state?.connected && meter(state.selectedMeterId);
    }
    const registry = root.EnergySourceRegistry.create({
      "local.history": {listDates:async()=>store.maintain().data.entries.map(entry=>entry.day.date),
        getDay:async date=>store.maintain().data.entries.find(entry=>entry.day.date===date)?.day || null},
      "example": {listDates:async()=>[root.EnergyDayAnalysis.yesterday(clock())],
        getDay:async date=>date===root.EnergyDayAnalysis.yesterday(clock())?root.EnergyDayAnalysis.example(clock()):null},
      [SOURCE]: {isAuthorized:()=>authorized(),
        listDates:()=>authorized() && cached.day ? [cached.day.date] : [],
        getDay:date=>authorized() && cached.day?.date===date ? {meterId:cached.selectedMeterId,day:copy(cached.day)} : null}
    }, {runtime:"browser"});
    const core=root.EnergyLocalService.create({store,registry,clock});

    function state() {
      if(disposed)throw failure("integration-disposed");
      const local=core.snapshot(), current=prune();
      const localMeter=store.maintain().data.meterId;
      const mismatch=!!current?.selectedMeterId && !!localMeter && current.selectedMeterId!==localMeter;
      const status=disposed ? "not-connected" : mismatch ? "household-mismatch" : current?.connected ?
        (current.selectedMeterId ? "connected" : "select-meter") : expired ? "session-expired" : "not-connected";
      if(local.demo)return {...local,connection:{status:"not-connected",canReadMeasurements:false,meterId:null,
        lastSyncAt:null,nextSyncAt:null,sessionExpiresAt:null}};
      return {...local,connection:{status,canReadMeasurements:status==="connected",meterId:current?.selectedMeterId || null,
        lastSyncAt:current?.lastSyncAt ?? null,nextSyncAt:current?.nextSyncAt ?? null,sessionExpiresAt:current?.sessionExpiresAt ?? null}};
    }
    function live(id) {
      if(disposed)throw failure("integration-disposed");
      if(id!==generation)throw failure("request-cancelled");
    }
    function enqueue(operation) {
      const result=tail.then(operation);
      tail=result.catch(()=>{});
      return result;
    }
    function validate(value) {
      if(value?.day && Object.hasOwn(value.day,"demo") && value.day.demo!==false)throw failure("unexpected-response");
      if(value?.day) {
        const fields=["date","timeZone","start","end","expectedIntervals","intervals","receivedIntervals","missingIntervals","complete","demo"];
        if(Object.keys(value.day).some(key=>!fields.includes(key)) ||
            !Array.isArray(value.day.intervals) || value.day.intervals.some(row=>!row ||
              Object.keys(row).some(key=>!["start","end","kwh","quality"].includes(key))))throw failure("unexpected-response");
      }
      let next;
      try { next=root.EnergyDayClient.snapshot(value); }
      catch (_) { throw failure("unexpected-response"); }
      if(next.meters.some(point=>!meter(point.id)) || (next.selectedMeterId!==null && !meter(next.selectedMeterId)))throw failure("unexpected-response");
      if(next.day && next.day.end>clock())throw failure("unexpected-response");
      return next;
    }
    async function accept(value,id) {
      live(id);
      const next=validate(value);
      // A freshly accepted provider snapshot is a new local grant context.
      // Replies still pending under the previous context cannot cross into it,
      // even when a new login selects the same meter again.
      core.invalidatePending();
      if(!next.connected) { cached=null;heldAt=0;expired=false;serverNeedsDisconnect=false;return next; }
      serverNeedsDisconnect=true;
      if(next.sessionExpiresAt<=clock() || (next.day && clock()-next.day.end>=RETENTION)) {
        cached=null;heldAt=0;expired=true;throw failure("session-required");
      }
      cached=copy(next);heldAt=clock();expired=false;
      const local=core.snapshot();
      const localMeter=store.maintain().data.meterId;
      if(localMeter && next.selectedMeterId && localMeter!==next.selectedMeterId)throw failure("household-mismatch");
      // The API view may inspect its own example while the local view remains in
      // demo mode. Never import into that mode or relabel its synthetic values.
      if(next.day && next.selectedMeterId && !local.demo) {
        await core.readSource({sourceId:SOURCE,meterId:next.selectedMeterId,date:next.day.date});
        live(id);
      }
      return copy(next);
    }
    function call(name,argument) {
      if(disposed)return Promise.reject(failure("integration-disposed"));
      if(deleting)return Promise.reject(failure("request-cancelled"));
      const id=generation;
      return enqueue(async()=>{
        live(id);
        if(name==="select") {
          core.snapshot();
          const localMeter=store.maintain().data.meterId;
          if(!meter(argument))throw failure("invalid-request");
          if(localMeter && localMeter!==argument)throw failure("household-mismatch");
        }
        // A request may finish on the server even when this view disappears.
        // Remember that possibility before awaiting any authenticated operation.
        if(name!=="status")serverNeedsDisconnect=true;
        const attemptedAt=clock();
        try {
          const result=await client[name](argument);
          live(id);
          if(name==="status") {
            if(typeof result?.available!=="boolean" || typeof result?.connected!=="boolean")throw failure("unexpected-response");
            return {available:result.available,connected:result.connected};
          }
          return await accept(result,id);
        } catch(error) {
          if(name==="sync" && id===generation && !disposed &&
              ["provider-unavailable","provider-rate-limit","try-later","unexpected-response","network"].includes(error?.code)) {
            // The gateway starts its one-hour cooldown before contacting the
            // provider. Even a lost response may have reached that point. Keep
            // the local retry time conservative without another network request.
            const current=prune();
            if(current?.connected)current.nextSyncAt=Math.max(current.nextSyncAt || 0,attemptedAt+3600000);
          }
          if(id===generation && !disposed && ["wienernetze-not-active","unavailable"].includes(error?.code)) {
            core.invalidatePending();
            serverNeedsDisconnect=false;cached=null;heldAt=0;expired=false;
          }
          if(id===generation && !disposed && ["session-required","credentials-rejected","access-not-approved"].includes(error?.code)) {
            core.invalidatePending();
            cached=null;heldAt=0;expired=true;
            if(error?.code==="session-required")serverNeedsDisconnect=false;
          }
          throw failure(error?.code);
        }
      });
    }

    function erase(fromApi) {
      if(disposed)return Promise.reject(failure("integration-disposed"));
      if(deleting)return deleting;
      if(core.snapshot().demo) {
        if(!fromApi)return Promise.reject(failure("demo-active"));
        core.leaveExample();
      }
      generation++;core.invalidatePending();cached=null;heldAt=0;expired=false;
      // Queue after any in-flight login: it may have created the server session
      // even though its response has just been invalidated for local purposes.
      deleting=enqueue(async()=>{
        let failed=false;
        if(serverNeedsDisconnect) {
          try {
            const result=validate(await client.disconnect());
            if(result.connected)throw failure("unexpected-response");
            serverNeedsDisconnect=false;
          } catch(error) {
            if(error?.code==="session-required")serverNeedsDisconnect=false;
            else failed=true;
          }
        }
        try { core.clear(); }
        catch (_) { failed=true; }
        if(failed)throw failure("deletion-incomplete");
        return empty();
      }).finally(()=>{deleting=null;});
      return deleting;
    }
    const wrappedClient=Object.freeze({
      status:()=>call("status"),session:()=>call("session"),connect:credentials=>call("connect",credentials),
      select:meterId=>call("select",meterId),sync:()=>call("sync"),disconnect:()=>erase(true)
    });
    const service={
      load:()=>{if(disposed)throw failure("integration-disposed");core.load();return state();},snapshot:state,
      exportData:()=>{if(disposed)throw failure("integration-disposed");return core.exportData();},
      exportMeasurements:(from,to)=>{if(disposed)throw failure("integration-disposed");return core.exportMeasurements(from,to);},
      backupSnapshot:()=>{if(disposed)throw failure("integration-disposed");return core.backupSnapshot();},
      restoreBackup(text,options) {
        if(disposed)throw failure("integration-disposed");
        if(serverNeedsDisconnect||cached?.connected||deleting)throw Object.assign(new Error(),{code:"backup-connection-active"});
        const result=core.restoreBackup(text,options);
        generation++;cached=null;heldAt=0;expired=false;
        return state();
      },
      async readSource(query) {if(disposed)throw failure("integration-disposed");await core.readSource(query);return state();},
      async sync() {
        if(disposed)throw failure("integration-disposed");
        if(core.snapshot().demo)throw failure("demo-active");
        const connection=state().connection;
        if(connection.status==="household-mismatch")throw failure("household-mismatch");
        if(!connection.canReadMeasurements)throw failure(connection.status==="select-meter"?"select-meter":"session-required");
        await wrappedClient.sync();return state();
      },
      async clear() {await erase(false);return state();},
      invalidatePending() {generation++;core.invalidatePending();}
    };
    for(const name of ["example","leaveExample","selectDay","saveSettings","saveContract","saveInvoiceSetup","clearInvoiceSetup","startNightTrial","stopNightTrial","setRemember"]) {
      service[name]=(...args)=>{if(disposed)throw failure("integration-disposed");core[name](...args);return state();};
    }
    function dispose() {
      if(disposed)return;
      disposed=true;generation++;core.invalidatePending();cached=null;heldAt=0;expired=false;
    }
    return Object.freeze({service:Object.freeze(service),client:wrappedClient,dispose});
  }
  root.EnergyDayIntegration=Object.freeze({create});
})(globalThis);
