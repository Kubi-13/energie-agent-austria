/* Entrance to the browser day app. The native sample applications have separate entry points. */
(() => {
  "use strict";
  const changed = () => new Error("Die gespeicherten Daten haben sich geändert. Bitte öffne die Übersicht erneut.");

  // The domain store uses a synchronous port. Stage individual operations in memory and acknowledge
  // a change to the view only after encryption and the single, atomic browser-storage write succeed.
  function protectedProfile(adapter, envelope, profileText, session, onFailure) {
    let active = true;
    let durable = profileText;
    let draft = profileText === "null" ? null : profileText;
    let queue = Promise.resolve();
    const stage = {
      read: () => draft,
      write: text => { if (!active) throw changed(); draft = text; },
      remove: () => { if (!active) throw changed(); draft = null; }
    };
    const store = EnergyLocalStore.create({adapter:stage, defaultSimpleView:true});
    const registry = EnergySourceRegistry.create({}, {runtime:"browser"});
    let core = EnergyLocalService.create({store, registry});
    profileText = null;
    function close() {
      if (!active) return;
      active = false;
      core.invalidatePending();
      core = null;
      session.close();
      session = draft = durable = envelope = null;
    }
    function check() {
      if (!active || adapter.changed() || adapter.read() !== envelope) throw changed();
    }
    function invoke(method, args) {
      const guarded = method === "restoreBackup" || (method === "setRemember" && args[0] === true && args[1] !== undefined);
      const restoreOptions = guarded ? args[1] : null;
      function authorized() {
        if (guarded && (restoreOptions?.signal?.aborted ||
            (restoreOptions?.isActive !== undefined && (typeof restoreOptions.isActive !== "function" || restoreOptions.isActive() !== true)))) {
          throw Object.assign(new Error("Die Wiederherstellung wurde beendet."), {code:"backup-cancelled"});
        }
      }
      const job = queue.then(async () => {
        if (!active) throw changed();
        try { check(); } catch (error) { close(); onFailure(); throw error; }
        // A cancelled transaction waiting behind another save must never reach the domain store.
        authorized();
        let result, workError;
        try { result = await core[method](...args); } catch (error) { workError = error; }
        if (!active) throw changed();
        try {
          authorized();
          if (guarded && workError) throw workError;
          const content = draft === null ? "null" : draft;
          if (content !== durable) {
            const sealed = await session.seal(content);
            check();
            // Staging is not consent to a later save: cancellation while encrypting closes
            // this profile, leaving the durable record intact and dropping its draft.
            authorized();
            adapter.write(sealed);
            durable = content;
            envelope = sealed;
          }
        } catch (error) {
          if (active) { close(); onFailure(); }
          throw error;
        }
        if (workError) throw workError;
        return result;
      });
      queue = job.catch(() => {});
      return job;
    }
    const service = {};
    for (const name of ["load","snapshot","example","leaveExample","selectDay","saveSettings","saveContract","saveInvoiceSetup","clearInvoiceSetup","startNightTrial","stopNightTrial","setRemember","clear","exportData","exportMeasurements","backupSnapshot","restoreBackup"]) {
      service[name] = (...args) => invoke(name, args);
    }
    return {service, close};
  }

  function mount(container, lease) {
    let alive = true;
    let request = null, view = null, integration = null, profile = null, backupPort = null, restoredProfile = null;
    let phase = "entry", kind = "unavailable";
    const vault = globalThis.EnergyPasskeyVault;
    const adapter = lease.storageAdapter;
    // The browser's durable adapter is reachable here only through an envelope boundary.
    const storage = {
      read: () => adapter.read(),
      changed: () => adapter.changed(),
      remove: () => adapter.remove(),
      write(text) {
        if (!vault?.isEnvelope(text)) throw changed();
        return adapter.write(text);
      }
    };

    function clearContent() {
      view?.destroy();
      view = null;
      backupPort?.close();
      backupPort = null;
      restoredProfile?.session.close();
      restoredProfile = null;
      integration?.dispose();
      integration = null;
      profile?.close();
      profile = null;
      container.replaceChildren();
    }
    function element(tag, text, className) {
      const el = document.createElement(tag);
      if (text !== undefined) el.textContent = text;
      if (className) el.className = className;
      return el;
    }
    function button(parent, id, label, action, primary = false) {
      const el = element("button", label, primary ? "ed-button ed-primary" : "ed-button");
      el.type = "button";
      el.id = "passkey-" + id;
      el.addEventListener("click", action);
      parent.append(el);
      return el;
    }
    function state() {
      if (lease.mode !== "exclusive" || !vault) return "unavailable";
      const text = storage.read();
      if (text === null) return "new";
      if (vault.isEnvelope(text)) return "locked";
      // Check the storage format without decoding a legacy household on the entry
      // screen. Only the explicit migration reads its model into the application.
      if (typeof text === "string" && text.length <= 1200000 && text.trimStart().startsWith("{")) return "legacy";
      return "damaged";
    }
    function entry(message = "", focus = false) {
      if (!alive) return;
      request?.abort();
      request = null;
      clearContent();
      phase = "entry";
      try { kind = state(); } catch { kind = "unavailable"; }
      const section = element("section", undefined, "ed-app ed-card pk-entry");
      const heading = element("h1", "Mein Haushalt");
      heading.tabIndex = -1;
      section.append(heading);
      const note = element("p");
      const actions = element("div", undefined, "ed-actions");
      const details = element("details", undefined, "pk-forget");
      details.append(element("summary", "Hinweise zu Passkey und Sicherung"));
      section.append(note, actions);
      const eligible = Boolean(vault?.supported());
      const status = element("p", message, "ed-note");
      status.id = "passkey-status";
      status.setAttribute("role", "status");
      if (kind === "locked") {
        note.textContent = "Diese Übersicht ist gesperrt. Zum Öffnen brauchst du deinen Passkey.";
        if (eligible) button(actions, "unlock", "Mit Passkey öffnen", () => void authenticate(false), true);
        else status.textContent = "Öffne diese Adresse in einem Browser mit Passkey-Unterstützung.";
      } else if (kind === "new" || kind === "legacy") {
        note.textContent = kind === "legacy"
          ? "Hier liegt ein älterer Browserstand ohne App-Verschlüsselung. Beim Schützen prüft die App den Inhalt und speichert ihn mit deinem Passkey verschlüsselt."
          : "Mit einem Passkey kannst du deine Übersicht verschlüsselt auf diesem Gerät speichern.";
        if (eligible) {
          button(actions, "setup", kind === "legacy" ? "Haushalt mit Passkey schützen" : "Passkey einrichten", () => void authenticate(true), true);
          details.append(element("p", "Bestätige die Einrichtung und das erste Öffnen mit deinem Gerät. Eine Sicherungsdatei mit Rettungscode ermöglicht die Wiederherstellung mit einem neuen Passkey.", "ed-note"));
        } else {
          const url = new URL(location.href);
          if (url.protocol === "http:" && url.hostname === "127.0.0.1") {
            const link = element("a", "Passkey auf localhost einrichten", "ed-button");
            link.href = url.origin.replace("127.0.0.1", "localhost") + "/day.html";
            actions.append(link);
            section.append(element("p", "Die beiden Adressen haben getrennte Browserspeicher. Vorhandene Daten bleiben an ihrer bisherigen Adresse.", "ed-note"));
          } else section.append(element("p", "Für einen Passkey brauchst du einen unterstützten Browser und eine sichere App-Adresse.", "ed-note"));
        }
      } else {
        note.textContent = kind === "damaged" ? "Die gespeicherten Daten sind nicht lesbar. Das Profil bleibt geschlossen."
          : "Der private Speicher ist hier nicht verfügbar. Schließe gegebenenfalls das andere App-Fenster und lade die Seite erneut.";
      }
      button(actions, "temporary", "Nur für diese Sitzung", startTemporary);
      details.append(element("p", "Ohne Passkey bleiben deine Eingaben bis zum Schließen oder Neuladen im Arbeitsspeicher. Du kannst eine verschlüsselte Sicherungsdatei speichern.", "ed-note"));
      if (kind === "legacy" || kind === "damaged") {
        const details = element("details", undefined, "pk-forget");
        details.append(element("summary", "Älteren Browserstand entfernen"),
          element("p", "Dabei wird der bisherige Browserstand an dieser App-Adresse gelöscht. Lösche ihn erst, wenn du ihn nicht mehr brauchst."));
        button(details, "delete-legacy", "Älteren Browserstand endgültig löschen", () => {
          if (!alive || request || phase !== "entry" || (kind !== "legacy" && kind !== "damaged")) return;
          try {
            if (storage.changed()) throw changed();
            storage.remove();
            entry("Der ältere Browserstand wurde entfernt.");
          } catch { entry("Das Entfernen konnte nicht bestätigt werden. Bitte prüfe die Übersicht erneut."); }
        });
        section.append(details);
      }
      if (eligible && lease.mode === "exclusive" && kind !== "unavailable" && globalThis.EnergyBackupPort && globalThis.EnergyBackupView && globalThis.EnergyBackupCrypto?.supported()) {
        button(actions, "restore", "Sicherung wiederherstellen", startRecovery);
        details.append(element("p", "Mit einer Sicherungsdatei und dem Rettungscode kannst du einen neuen Passkey einrichten. Vorhandene Daten werden erst nach deiner Bestätigung ersetzt.", "ed-note"));
      }
      button(actions, "demo", "Beispiel ohne Anmeldung ansehen", startDemo);
      section.append(status, details);
      container.append(section);
      if (focus) {heading.focus();heading.scrollIntoView?.({block:"start"});}
    }
    function layout(name, label, action) {
      clearContent();
      phase = name;
      const nav = element("div", undefined, "pk-controls");
      button(nav, name === "protected" ? "lock" : "back", label, action);
      const content = element("div");
      container.append(nav, content);
      return {nav, content};
    }
    function startDemo() {
      if (!alive || phase !== "entry" || request) return;
      const {content} = layout("demo", "Zur Anmeldung", () => entry());
      const registry = EnergySourceRegistry.create({}, {runtime:"browser"});
      const service = EnergyLocalService.createDemo({registry, defaultSimpleView:true});
      view = EnergyLocalView.mount(content, {service, platform:{demoOnly:true, exportAvailable:false, returnToWelcome:() => entry("",true)}});
    }
    function startTemporary() {
      if (!alive || phase !== "entry" || request) return;
      const withApi = (kind === "new" || kind === "legacy") &&
        typeof globalThis.EnergyDayIntegration?.create === "function" && typeof globalThis.EnergyDayClient?.create === "function";
      const {content} = layout("temporary", "Sitzung beenden", () => entry());
      const sessionAdapter = {read:()=>null, remove() {}, write() { throw new Error("Dauerhaftes Speichern erfordert einen Passkey."); }};
      const store = EnergyLocalStore.create({adapter:sessionAdapter, defaultSimpleView:true});
      if (withApi) integration = EnergyDayIntegration.create({client:EnergyDayClient.create(), store});
      const service = integration?.service || EnergyLocalService.create({
        store, registry:EnergySourceRegistry.create({}, {runtime:"browser"})
      });
      const local = () => {
        if (!alive || phase !== "temporary") return;
        view?.destroy();
        view = EnergyLocalView.mount(content, {service, platform:{temporaryOnly:true, exportAvailable:false,
          sessionApiAvailable:Boolean(integration)}, onApi:integration ? api : undefined});
      };
      const api = () => {
        if (!alive || phase !== "temporary" || !integration) return;
        view?.destroy();
        service.leaveExample();
        view = EnergyDayView.mount(content, {client:integration.client, analysis:EnergyDayAnalysis, onClose:local, getSettings:()=>service.snapshot().settings});
      };
      if (integration && new URL(location.href).searchParams.get("view") === "api") api(); else local();
    }
    function startRecovery() {
      if (!alive || request || phase !== "entry" || lease.mode !== "exclusive" || !vault?.supported() || !globalThis.EnergyBackupPort || !globalThis.EnergyBackupView) return;
      try { if (storage.changed()) throw changed();storage.read(); } catch { return entry(changed().message); }
      const {content} = layout("recovery", "Wiederherstellung beenden", () => entry());
      function guard({proof,signal,isActive} = {}) {
        if (!alive || phase !== "recovery" || lease.mode !== "exclusive" || signal?.aborted ||
            (isActive && !isActive()) || document.visibilityState === "hidden" || storage.changed()) throw changed();
        const raw = storage.read();
        if (proof !== undefined && JSON.stringify([raw]) !== proof) throw changed();
        return raw;
      }
      backupPort = EnergyBackupPort.create({mode:"household",allowSetupImport:false,target:{
        read() {
          const raw = guard();
          // A lost passkey gives no authority to decrypt or merge the old household.
          return {data:EnergyLocalStore.blank(),proof:JSON.stringify([raw]),hasData:raw !== null};
        },
        async replace(data, authorization) {
          guard(authorization);
          if (authorization.confirmed !== true || request) throw changed();
          const op = new AbortController();request = op;
          const abort = () => op.abort();
          authorization.signal?.addEventListener("abort", abort, {once:true});
          let result;
          try {
            const text = JSON.stringify(EnergyLocalStore.normalize(data));
            guard(authorization);
            if (op.signal.aborted) throw changed();
            result = await vault.enroll(text,{signal:op.signal});
            guard(authorization);
            if (request !== op || op.signal.aborted || !result?.session || !vault.isEnvelope(result.envelope)) throw changed();
            storage.write(result.envelope);
            restoredProfile = {session:result.session,envelope:result.envelope,text};
            result = null;
            return {remembered:true,restored:true};
          } finally {
            authorization.signal?.removeEventListener("abort", abort);
            result?.session.close();
            if (request === op) request = null;
          }
        }
      }});
      try {
        view = EnergyBackupView.mount(content,{port:backupPort,restoreOnly:true,onClose:()=>entry(),onRestored:state=>{
          if (state?.example === true) return;
          const accepted = restoredProfile;
          if (!accepted) return;
          try {
            if (!alive || phase !== "recovery" || lease.mode !== "exclusive" || storage.changed() || storage.read() !== accepted.envelope) throw changed();
            restoredProfile = null;
            openProtected(accepted,accepted.envelope,accepted.text);
          } catch { accepted.session.close();entry("Die Wiederherstellung wurde gespeichert. Öffne die Übersicht mit deinem neuen Passkey erneut."); }
        }});
      } catch { entry("Die Wiederherstellung ist in dieser Ansicht nicht verfügbar."); }
    }
    function openProtected(result, envelope, text) {
      const {content, nav} = layout("protected", "Haushalt sperren", () => entry());
      profile = protectedProfile(storage, envelope, text, result.session,
        () => entry("Die Änderung konnte nicht sicher gespeichert werden. Die Übersicht wurde gesperrt."));
      view = EnergyLocalView.mount(content, {service:profile.service, platform:{passkeyProtected:true}});
      const details = element("details");
      details.className = "pk-forget";
      const confirmation = element("div");
      details.append(element("summary", "Passkey-Verknüpfung entfernen"), confirmation);
      confirmation.append(element("p", "Damit werden die geschützte Übersicht und die Passkey-Verknüpfung aus dieser App auf diesem Gerät gelöscht. Der Eintrag in deinem Passkey-Manager bleibt dort verwaltbar."));
      button(confirmation, "forget", "Haushalt und Verknüpfung endgültig löschen", () => {
        if (!alive || phase !== "protected") return;
        // Revoke pending commits before removing the protected record.
        profile.close();
        try {
          if (storage.changed()) throw changed();
          storage.remove();
          entry("Die geschützte Übersicht wurde von dieser App entfernt.");
        } catch { entry("Das Entfernen konnte nicht bestätigt werden. Bitte prüfe die Übersicht erneut."); }
      });
      nav.append(details);
    }
    async function authenticate(enroll) {
      if (!alive || request || phase !== "entry" || !vault?.supported()) return;
      const op = new AbortController();
      request = op;
      const status = container.querySelector("#passkey-status");
      const disable = flag => { for (const control of container.querySelectorAll("button")) control.disabled = flag; };
      disable(true);
      status.textContent = "Bestätige den Passkey auf deinem Gerät.";
      let result;
      try {
        if (storage.changed()) throw changed();
        const raw = storage.read();
        if (enroll ? (kind !== "new" && kind !== "legacy") : kind !== "locked") throw changed();
        let text;
        if (enroll) {
          text = raw === null ? JSON.stringify(EnergyLocalStore.blank()) : raw;
          if (typeof text !== "string" || text.length > 1200000) throw changed();
          try { text = JSON.stringify(EnergyLocalStore.normalize(JSON.parse(text))); }
          catch {
            request = null;
            entry("Der bisherige Browserstand ist nicht lesbar und wurde nicht ersetzt.");
            return;
          }
          result = await vault.enroll(text,{signal:op.signal});
        } else {
          if (!vault.isEnvelope(raw)) throw changed();
          result = await vault.unlock(raw,{signal:op.signal});
          text = result.profileText;
          if (text !== "null") EnergyLocalStore.normalize(JSON.parse(text));
        }
        if (!alive || request !== op || document.visibilityState === "hidden" || storage.changed() || storage.read() !== raw) throw changed();
        if (enroll) storage.write(result.envelope);
        openProtected(result,enroll ? result.envelope : raw,text);
        request = null;
      } catch {
        result?.session.close();
        if (!alive || request !== op) return;
        request = null;
        entry("Der Passkey konnte nicht verwendet werden. Bitte verwende einen Passkey mit Verschlüsselungsfunktion (PRF) oder versuche es erneut.");
      }
    }
    function hidden() {
      if (document.visibilityState === "hidden" && ["protected","recovery"].includes(phase)) entry();
    }
    function freeze() {
      if (request || ["protected","recovery"].includes(phase)) entry();
    }
    function storageChange(event) {
      if (!["protected","recovery"].includes(phase) || (event.key !== null && event.key !== EnergyLocalStore.KEY && event.key !== EnergyLocalStore.KEY + ".deletion")) return;
      try { if (!storage.changed()) return; } catch { /* The lease was revoked. */ }
      entry("Die gespeicherte Übersicht wurde geändert. Bitte öffne sie erneut.");
    }
    addEventListener("storage", storageChange);
    document.addEventListener("visibilitychange", hidden);
    document.addEventListener("freeze", freeze);
    entry();
    return {destroy() {
      alive = false;
      phase = "closed";
      request?.abort();
      request = null;
      removeEventListener("storage", storageChange);
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("freeze", freeze);
      clearContent();
    }};
  }
  globalThis.EnergyPasskeyGate = Object.freeze({mount});
})();
