(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const storageKey = "at.energieagent.household.v1";
  const titles = ["Deinen Haushalt einrichten", "Dein Zählpunkt", "Deinen Zähler verbinden", "Deine Zielwerte", "Dein Verbrauch"];
  const labels = ["Haushalt", "Zählpunkt", "Verbindung", "Einstellungen", "Verbrauch"];
  const intros = [
    "Starte mit Zähler verbinden. Einen Namen für deinen Haushalt kannst du freiwillig ergänzen.",
    "Übernimm deinen Zählpunkt von der vorbereiteten Lesestation oder scanne den Code auf deiner Rechnung.",
    "Einmal verbinden. Danach kommt dein Verbrauch automatisch.",
    "Lege fest, mit welchem Preis und welcher Leistung du deinen Verbrauch vergleichen möchtest.",
    "Entdecke den Verlauf deines Netzbezugs und die höchsten Viertelstundenwerte."
  ];
  const blank = () => ({version:1,profile:"",meter:"",operator:"",rows:[],contracts:[],source:"manual",agent:true,remember:false,
    settings:{priceCt:null,limitKw:null},waitingForConnection:false,deviceMode:"phone",retentionDays:90,step:0,reached:0});
  const number = new Intl.NumberFormat("de-AT",{maximumFractionDigits:2});
  const intervalCount = count => count === 1 ? "1 Viertelstunde" : number.format(count) + " Viertelstunden";
  let storageMessage = "";
  let state = load();
  let realState = null;
  let connectionNote = "";
  let reading = null;
  let tablet = null;
  let observation = null;
  let contractRoute = null;
  let accessOperation = null;
  let privacyLoad = null;
  let pendingErase = null;
  const demo = () => realState !== null;
  const tabletRoute = () => location.hash === "#tablet" || location.hash === "#tablet-beispiel";
  const protectedTablet = () => location.protocol === "https:" ||
    (location.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(location.hostname));
  const needsTabletHttps = () => tabletRoute() && !demo() && !protectedTablet();

  function setRoute(hash) {
    if (location.hash !== hash) history.pushState(null,"",location.href.split("#")[0] + hash);
  }
  function updateTablet() {
    if (!tablet) return;
    if (demo()) {
      // The example day ends at a fixed evening hour so today/yesterday
      // refer to the sample week. The watt reading is an illustrative value.
      const last = state.rows[state.rows.length - 1].time;
      const now = last - 5 * 3600000;
      tablet.update({demo:true,now,rows:state.rows,live:{time:now,watts:486},lastSeen:now});
      return;
    }
    const current = state.reader && observation?.owner === state && observation.meter === state.meter ? observation : null;
    tablet.update({demo:false,rows:state.rows,live:current?.live,lastSeen:current?.lastSeen,
      connection:current?.connection || (state.reader ? "connecting" : "unpaired")});
  }
  function statusForTablet(connection, live = null, lastSeen) {
    const previous = observation?.owner === state && observation.meter === state.meter ? observation : null;
    observation = {owner:state,meter:state.meter,connection,live,lastSeen:lastSeen ?? previous?.lastSeen ?? null};
  }
  function resetExample() {
    if (!demo()) return;
    state = realState;
    realState = null;
    connectionNote = "";
    observation = null;
  }
  function routeChanged() {
    if (accessOperation) {
      history.replaceState(null,"",location.href.split("#")[0] + accessOperation.route);
      return;
    }
    EnergyPrepared.capture();
    const setupDialog = $("energy-setup-dialog");
    if (setupDialog?.open && location.hash !== "#einrichten") setupDialog.close();
    const dialog = $("energy-contract-dialog");
    if (dialog?.open && location.hash !== contractRoute && !dialog.requestContractClose()) {
      setRoute(contractRoute);
      return;
    }
    const example = ["#beispiel","#tablet-beispiel"].includes(location.hash);
    if (example && !demo()) {startDemo(); return;}
    if (!example && demo()) resetExample();
    if (EnergyPrepared.hasPending()) {render();openPrepared();return;}
    if (location.hash === "#einrichten") {render();openSetup();return;}
    if (location.hash === "#verbinden") {beginConnection();return;}
    if ((tabletRoute() || example) && (state.reader || state.rows.length) && state.step !== 4) go(4);
    else render();
    if (location.hash === "#vertrag") openContracts();
    if (state.step !== 2) syncWhenVisible();
  }
  function openView(hash) {
    if (accessOperation) return;
    setRoute(hash);
    routeChanged();
    ($("tablet-root").hidden ? $("page-title") : $("tablet-root")).focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function beginConnection() {
    if ($("profile")) {
      const previouslySaved = state.remember;
      state.profile = $("profile").value.trim() || state.profile;
      state.remember = $("remember").checked;
      if (previouslySaved && !state.remember) save(true);
    }
    state.profile ||= "Mein Haushalt";
    state.waitingForConnection = !state.reader;
    go(2);
  }
  function openSetup() {
    if ($("energy-setup-dialog")) return;
    if (demo()) {resetExample();setRoute("");render();}
    const previousRoute = location.hash === "#einrichten" ? "" : location.hash;
    setRoute("#einrichten");
    EnergySetup.open({
      onConnect() {
        if (demo()) resetExample();
        history.replaceState(null,"",location.href.split("#")[0] + "#verbinden");
        beginConnection();
      },
      onClose() {
        if (location.hash === "#einrichten") history.replaceState(null,"",location.href.split("#")[0] + previousRoute);
      }
    });
  }
  function openPrepared() {
    const owner = state;
    let device;
    EnergyPrepared.open({
      async onConfirm({invitation,remember}) {
        device ||= EnergyStation.deviceCode();
        const paired = await EnergyStation.redeem(invitation,state.meter,device);
        if (state !== owner) throw Error("Der Haushalt hat gewechselt.");
        if (state.meter && state.meter !== paired.meter) {
          const error = Error("Die Station gehört zu einem anderen Zählpunkt."); error.status=409; throw error;
        }
        const access = await accessFor(paired.code,remember,"Mein Tablet");
        if (state !== owner) throw Error("Der Haushalt hat gewechselt.");
        const previouslySaved = state.remember;
        state.profile ||= "Mein Haushalt";
        state.meter = paired.meter;
        state.reader = access;
        state.deviceMode = "tablet";
        state.waitingForConnection = false;
        state.remember = remember;
        if (previouslySaved && !remember) save(true);
        statusForTablet("connecting");
        connectionNote = "Tablet verbunden. Die Messwerte werden automatisch abgerufen …";
        history.replaceState(null,"",location.href.split("#")[0] + "#tablet");
        go(4);
        void synchronize(state.reader.code,true);
        $("energy-prepared-dialog")?.addEventListener("close", () => $("tablet-root").focus({preventScroll:true}), {once:true});
      },
      onClose() {
        history.replaceState(null,"",location.href.split("#")[0]);
        render();
      }
    });
  }
  function currentAccessView(operation) {
    return state === operation.owner && state.step === operation.step && state.meter === operation.meter &&
      (!operation.anchor || operation.anchor.isConnected);
  }
  async function withAccessOperation(action) {
    if (accessOperation) throw Error("Bitte warte, bis die laufende Verbindung abgeschlossen ist.");
    const operation = {owner:state,step:state.step,meter:state.meter,route:location.hash,
      anchor:$("content").firstElementChild || $("tablet-root")};
    accessOperation = operation;
    reading = null;
    try {return await action(operation);}
    finally {accessOperation = null;}
  }
  async function secureAccess(code, label) {
    return withAccessOperation(async operation => {
      let issued = false;
      try {
        const login = await EnergyStation.login(code,label || (operation.owner.deviceMode === "tablet" ? "Mein Tablet" : "Mein Handy"),operation.meter);
        issued = true;
        const confirmed = await EnergyStation.session();
        if (login.meter !== confirmed.meter || (operation.meter && operation.meter !== confirmed.meter)) {
          const error=Error("Die Station gehört zu einem anderen Zählpunkt.");error.status=409;throw error;
        }
        if (!currentAccessView(operation)) throw Error("Die Ansicht hat gewechselt. Bitte verbinde dieses Gerät erneut.");
        return {session:true,cursor:null};
      } catch (error) {
        // A response can fail after Set-Cookie arrived. No other access change
        // may run until this attempted login has been cleaned up.
        if (issued || !error.status) {try {await EnergyStation.logout();} catch {}}
        throw error;
      }
    });
  }
  async function accessFor(code, remember, label) {
    if (remember) return secureAccess(code,label);
    return withAccessOperation(async operation => {
      // Remove even a cookie whose local reader marker was already lost.
      if (location.protocol === "https:") await EnergyStation.logout();
      if (!currentAccessView(operation)) throw Error("Die Ansicht hat gewechselt. Bitte verbinde dieses Gerät erneut.");
      return {code,cursor:null};
    });
  }
  async function logoutAccess() {
    return withAccessOperation(async operation => {
      if (location.protocol === "https:") await EnergyStation.logout();
      else if (operation.owner.reader?.session) throw Error("Öffne die HTTPS-Adresse zum sicheren Abmelden.");
      if (!currentAccessView(operation)) throw Error("Die Ansicht hat gewechselt.");
    });
  }
  function showAccessNotice() {
    const show = !demo() && state.remember && Boolean(state.reader?.code);
    $("access-notice").hidden = !show;
  }
  function renderTabletScreen() {
    const container = $("tablet-root");
    const blocked = needsTabletHttps();
    const display = tabletRoute() && state.step === 4;
    container.hidden = !blocked && !display;
    document.querySelector(".shell").hidden = !container.hidden;
    if (!container.hidden) $("content").replaceChildren();
    if (container.hidden || blocked) {
      tablet?.destroy();
      tablet = null;
    }
    if (blocked) {
      const section = el("section","card");
      section.append(el("h1","","Tablet im Heimnetz verbinden"),
        el("p","","Öffne am Tablet die HTTPS-Adresse aus Start-Tablet.cmd. Diese Adresse verbindet das Tablet verschlüsselt mit deiner Lesestation."),
        button("Beispielanzeige ansehen",() => openView("#tablet-beispiel")));
      container.replaceChildren(section);
    } else if (display) {
      if (!tablet) tablet = EnergyTablet.mount(container,{
        onReport:() => openView(demo() ? "#beispiel" : ""),
        onSetup:() => {
          if (demo()) {resetExample();setRoute("#tablet");}
          beginConnection();
        }
      });
      updateTablet();
    }
    return !container.hidden;
  }

  function load() {
    let saved = null;
    try {
      saved = localStorage.getItem(storageKey);
      if (!saved) return blank();
      const input = JSON.parse(saved);
      if (input.version !== 1 || input.remember !== true || !Array.isArray(input.rows) ||
          !Number.isInteger(input.reached) || input.reached < 0 || input.reached > 4 ||
          !Number.isInteger(input.step) || input.step < 0 || input.step > input.reached ||
          typeof input.profile !== "string" || typeof input.operator !== "string" || typeof input.meter !== "string" ||
          typeof input.agent !== "boolean" || !["csv","manual","mixed","reader"].includes(input.source) ||
          !input.settings || (input.settings.limitKw !== null && (!Number.isFinite(input.settings.limitKw) || input.settings.limitKw <= 0)) ||
          (input.reached >= 1 && !input.profile.trim()) ||
          (input.meter && EnergyMeter.normalize(input.meter) !== input.meter) ||
          (input.reached >= 2 && !input.meter && input.waitingForConnection !== true) ||
          (input.reached >= 3 && !input.rows.length && !input.reader && input.waitingForConnection !== true)) throw Error();
      if (input.reader && ((input.reader.session !== true && !/^(?:[A-Z0-9]{12}|[A-F0-9]{64})$/.test(input.reader.code)) ||
          !input.meter ||
          (input.reader.cursor != null && !Number.isSafeInteger(input.reader.cursor)))) throw Error();
      EnergyData.analyze(input.rows,input.settings);
      const savedContracts = input.contracts;
      input.contracts = [];
      if (Array.isArray(savedContracts)) {
        for (const record of savedContracts) {
          try { input.contracts.push(EnergyContract.validate(record)); }
          catch { storageMessage = "Eine gespeicherte Vertragsangabe war unlesbar. Prüfe deine Stromverträge."; }
        }
      }
      input.deviceMode = ["phone","tablet"].includes(input.deviceMode) ? input.deviceMode : (input.tabletOnStart ? "tablet" : "phone");
      input.retentionDays = EnergyDeviceStorage.retentionDays(input.retentionDays);
      input.rows = EnergyDeviceStorage.prune(input.rows,input.retentionDays);
      if (!input.rows.length && !input.reader) input.waitingForConnection = true;
      if (input.reader?.code) storageMessage = "Dein Haushalt bleibt erhalten. Der bisher gespeicherte Zugang wird nur noch in dieser Sitzung verwendet. Mit „Zugang sicher merken“ stellst du ihn um.";
      try {localStorage.setItem(storageKey,EnergyDeviceStorage.encode(input));}
      catch {
        try {localStorage.removeItem(storageKey);} catch {}
        storageMessage = "Die sichere Speicherumstellung konnte nicht abgeschlossen werden. Deine Angaben bleiben in dieser Sitzung verfügbar. Prüfe die Websitedaten dieses Geräts.";
      }
      return input;
    } catch {
      if (saved !== null) {
        try {
          const damaged = JSON.parse(saved);
          if (damaged && typeof damaged === "object" && !Array.isArray(damaged) && damaged.reader && typeof damaged.reader === "object") {
            delete damaged.reader.code;
            damaged.waitingForConnection = true;
          }
          if (damaged && Array.isArray(damaged.rows)) {
            damaged.retentionDays = [30,90,365].includes(damaged.retentionDays) ? damaged.retentionDays : 90;
            damaged.rows = EnergyDeviceStorage.prune(damaged.rows,damaged.retentionDays);
          }
          localStorage.setItem(storageKey,JSON.stringify(damaged));
        } catch {try {localStorage.removeItem(storageKey);} catch {}}
      }
      storageMessage = "Der lokale Speicher ist nicht verfügbar oder das gespeicherte Profil ist unlesbar. Du kannst einen neuen Durchgang starten.";
      return blank();
    }
  }
  function save(removeSaved = false) {
    if (demo()) return;
    pruneState(state);
    if (!state.remember && !removeSaved) return;
    try {
      if (state.remember) localStorage.setItem(storageKey,EnergyDeviceStorage.encode(state));
      else localStorage.removeItem(storageKey);
      storageMessage = "";
    } catch {
      storageMessage = "Der Browser konnte die Änderung am Speicher nicht übernehmen. Der aktuelle Stand gilt für diese Sitzung.";
    }
    showStorage();
  }
  function pruneState(owner) {
    const before = owner.rows.length;
    owner.retentionDays = EnergyDeviceStorage.retentionDays(owner.retentionDays);
    owner.rows = EnergyDeviceStorage.prune(owner.rows,owner.retentionDays);
    if (!owner.rows.length && !owner.reader) owner.waitingForConnection = true;
    return before !== owner.rows.length;
  }
  function maintainLocal() {
    const owner = realState || state;
    if (!pruneState(owner)) return;
    if (owner.remember) {
      try {localStorage.setItem(storageKey,EnergyDeviceStorage.encode(owner));}
      catch {storageMessage="Alte Messwerte sind ausgeblendet. Der Browser konnte sie noch nicht aus dem Speicher entfernen.";showStorage();}
    }
    if (!demo()) {
      if (state.step === 4) render();
      else refreshReaderView(true);
    }
  }
  function showStorage() {
    $("storage-notice").textContent = storageMessage;
    $("storage-notice").hidden = !storageMessage;
  }
  function suggestedMeter() {
    const meters = new Set(state.contracts.map(record => record.meter).filter(Boolean));
    return meters.size === 1 ? [...meters][0] : "";
  }
  function openContracts() {
    if ($("energy-contract-dialog")?.open) return;
    const owner = state;
    let resultMessage = "";
    contractRoute = location.hash;
    $("contract-note").hidden = true;
    const verifyOwner = () => {
      if (owner !== state) throw Error("Der Haushalt hat gewechselt. Öffne seine Verträge erneut.");
    };
    EnergyContractView.open({
      records:state.contracts, meter:state.meter, remember:state.remember, demo:demo(),
      onSave(record,index,options) {
        verifyOwner();
        const next = EnergyContract.validate(record);
        if (next.priceCt !== null && !next.validFrom) throw Error("Für den Arbeitspreis fehlt das Startdatum.");
        if (next.meter && state.meter && next.meter !== state.meter) throw Error("Der Vertrag gehört zu einem anderen Zählpunkt.");
        for (const [i,previous] of state.contracts.entries()) {
          if (i === index) continue;
          if (Object.keys(next).every(key => previous[key] === next[key])) throw Error("Dieser Vertrag ist bereits gespeichert.");
          if (next.validFrom && previous.validFrom === next.validFrom && (!next.meter || !previous.meter || previous.meter === next.meter)) {
            throw Error("Für diesen Zählpunkt gibt es bereits einen Vertrag mit diesem Startdatum. Bearbeite den vorhandenen Eintrag.");
          }
        }
        if (index === null) state.contracts.push(next);
        else state.contracts[index] = next;
        if (!demo() && options.remember) state.remember = true;
        resultMessage = state.remember ? "Stromvertrag übernommen." : "Stromvertrag für diese Sitzung übernommen.";
        save();
      },
      onRemove(index) {
        verifyOwner();
        state.contracts.splice(index,1);
        resultMessage = "Stromvertrag aus dem Haushalt entfernt.";
        save();
      },
      onClose() {
        const direct = contractRoute === "#vertrag" && location.hash === "#vertrag";
        contractRoute = null;
        if (direct) {
          const home = state.tabletOnStart && state.step === 4 ? "#tablet" : "";
          history.replaceState(null,"",location.href.split("#")[0] + home);
          if (home) render();
        }
        if (owner === state && resultMessage) {
          if (state.step === 4) render();
          else if (state.step === 3) updatePriceSource();
          else if (state.step === 0 && $("remember")) $("remember").checked = state.remember;
          else if (state.step === 1 && !$("meter").value) $("meter").value = suggestedMeter();
          else if (state.step === 2 && $("connection-remember")) $("connection-remember").checked = state.remember;
          $("contract-note").textContent = resultMessage;
          $("contract-note").hidden = false;
        }
        if (direct || document.activeElement === document.body) {
          ($("tablet-root").hidden ? $("open-contracts") : $("tablet-root")).focus({preventScroll:true});
        }
      }
    });
  }
  function el(tag,cls,text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(label,action,cls="secondary") {
    const node = el("button",cls,label);
    node.type = "button";
    node.onclick = action;
    return node;
  }
  function go(step) {
    if (accessOperation) return;
    if (step === 4 && location.hash === "#verbinden") {
      history.replaceState(null,"",location.href.split("#")[0]);
    }
    $("contract-note").hidden = true;
    state.step = step;
    state.reached = Math.max(step,state.reached);
    save();
    render();
    ($("tablet-root").hidden ? $("page-title") : $("tablet-root")).focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  function render() {
    showStorage();
    showAccessNotice();
    if (state.step === 4 && state.remember && !demo() && !needsTabletHttps() && location.hash !== "#vertrag") {
      const onTablet = state.deviceMode === "tablet";
      if (Boolean(state.tabletOnStart) !== onTablet) {
        state.tabletOnStart = onTablet;
        save();
      }
    }
    if (renderTabletScreen()) return;
    const step = state.step;
    $("demo-notice").hidden = !demo();
    $("crumb").textContent = step === 4 ? "Auswertung" : "Einrichtung";
    $("kicker").textContent = state.profile || "Dein Haushalt";
    $("page-title").textContent = titles[step];
    $("intro").textContent = intros[step];
    const nav = $("steps");
    nav.replaceChildren();
    labels.forEach((label,index) => {
      const li = el("li");
      const node = button("",() => go(index),"step");
      node.append(el("span","stepnum",String(index + 1)),el("span","",label));
      node.disabled = index > state.reached;
      if (index === step) node.setAttribute("aria-current","step");
      li.append(node);
      nav.append(li);
    });
    const root = $("content");
    root.replaceChildren();
    if (step === 4) {
      renderReport(root);
      const actions = el("div","actions");
      actions.append(button("Tabletansicht öffnen",() => openView(demo() ? "#tablet-beispiel" : "#tablet")),
        button("Einstellungen ändern",() => go(3)),button("Zähler verbinden",beginConnection));
      root.append(actions);
      return;
    }
    const columns = el("div","two-col");
    const card = el("section","card");
    const formIds = ["profile-form","meter-form","data-form","settings-form"];
    card.append($(formIds[step]).content.cloneNode(true));
    columns.append(card,step === 0 && !demo() ? sampleCard() : contextCard());
    root.append(columns);
    card.querySelectorAll("[data-open-models]").forEach(node => {node.onclick = openSetup;});
    [profileForm,meterForm,dataForm,settingsForm][step](card);
    if (step > 0) card.querySelector("form .actions").append(button("Zurück",() => go(step - 1)));
  }
  function renderReport(root) {
    if (state.reader && !demo()) {
      root.append(el("p","notice",connectionNote || "Die Verbindung zur Lesestation wird aktualisiert."));
    }
    const report = el("div","");
    root.append(report);
    if (state.rows.length) EnergyReport.render(report,state);
    else {
      const empty = el("section","card");
      empty.append(el("h2","",state.reader ? "Die Zählerverbindung ist eingerichtet" : "Deine Übersicht ist vorbereitet"),
        el("p","",state.reader
          ? "Hier erscheint dein Diagramm nach der ersten vollständig erfassten Viertelstunde. Die Sammlung dauert anfangs etwa 15 bis 30 Minuten. Die laufende Station sammelt auch bei geschlossener App weiter."
          : "Für deinen echten Verbrauch fehlt noch die Verbindung zum Zähler. Sobald deine Lesestation eingerichtet und verbunden ist, erscheinen die Werte automatisch."));
      if (state.reader && !state.remember) empty.append(el("p","","Du hast die Verbindung nur für diese Sitzung freigegeben. Nach dem Neuladen gibst du den Verbindungscode erneut ein."));
      if (state.agent) empty.append(el("p","","Die Hinweise zum Verbrauch entstehen auf diesem Gerät, sobald genügend Messwerte vorliegen."));
      if (!state.reader) {
        empty.append(button("Wiener AM550 einrichten",openSetup,"primary"),
          button("Beispiel ansehen",() => openView("#beispiel")));
      }
      report.append(empty);
    }
  }
  function sampleCard() {
    const side = el("aside","sample");
    side.append($("sample-card").content.cloneNode(true));
    const rows = EnergyData.exampleData().slice(0,96);
    const hours = Array.from({length:24},(_,i) => rows.slice(i*4,i*4+4).reduce((total,row) => total+row.kwh,0));
    const max = Math.max(...hours);
    side.querySelector("#sample-energy").textContent = number.format(EnergyData.analyze(rows).totalKwh);
    for (const value of hours) {
      const bar = el("i",value === max ? "high" : "");
      bar.style.height = Math.max(2,value/max*100) + "%";
      side.querySelector("#spark").append(bar);
    }
    side.querySelector("#try-tablet").onclick = () => openView("#tablet-beispiel");
    side.querySelector("#try-demo").onclick = () => openView("#beispiel");
    return side;
  }
  function startDemo(event) {
    const fromReader = event?.currentTarget?.id === "reader-demo";
    if ($("profile")) state.profile = $("profile").value;
    realState = state;
    connectionNote = "";
    state = {...blank(),profile:"Beispielwohnung",meter:"AT0000000000000000000000000000001",source:"demo",
      rows:EnergyData.exampleData(),settings:{priceCt:22.5,limitKw:4}};
    go(fromReader ? 2 : 4);
  }
  function contextCard() {
    const aside = el("aside","card side-note");
    aside.append(el("p","card-label",demo() ? "Beispieldaten" : "Dein Haushalt"),el("h2","",state.profile || "Haushaltsprofil"));
    const dl = el("dl","piece");
    function item(title,value) {
      dl.append(el("dt","",title),el("dd","",value));
    }
    if (state.meter) item("Zählpunkt","AT … " + state.meter.slice(-6));
    if (state.rows.length) item("Datenstand",intervalCount(state.rows.length));
    else item("Verbindung",state.reader ? "Verbunden" : "Noch einzurichten");
    item("Verarbeitung",demo() ? "Getrennte Beispielsitzung" : "Im eigenen Haushalt");
    aside.append(dl);
    return aside;
  }
  function submit(card,action) {
    const form = card.querySelector("form");
    form.onsubmit = event => {
      event.preventDefault();
      try { action(); } catch(error) {
        const box = card.querySelector(".error");
        if (box) box.textContent = error.message;
      }
    };
  }
  function profileForm(card) {
    const input = $("profile");
    input.value = state.profile;
    $("remember").checked = state.remember;
    $("remember").disabled = Boolean(state.reader?.session);
    if (state.reader?.session) card.querySelector("#remember").closest("label").nextElementSibling.textContent = "Zum Beenden des gemerkten Zugangs wähle unter „Lokale Daten“: Dieses Gerät abmelden.";
    if (demo()) {
      $("remember").closest("label").hidden = true;
      card.querySelector("#remember").closest("label").nextElementSibling.textContent = "Dieser Beispieldurchgang bleibt getrennt von deinem eigenen Haushalt.";
    }
    input.oninput = () => input.setCustomValidity("");
    const simpleStart = button("Zähler verbinden",beginConnection,"primary");
    simpleStart.id = "begin-connection";
    card.insertBefore(simpleStart,card.querySelector("form"));
    const form = card.querySelector("form");
    const pin = $("start-code");
    const connect = $("start-connect");
    const next = $("profile-next");
    next.className = "secondary";
    const feedback = $("start-feedback");
    const owner = state;
    let pending = false;
    if (!demo() && !state.reached && !state.meter) {
      void EnergyStation.available().then(available => {
        if (!available || !card.isConnected || state !== owner) return;
        $("page-title").textContent = "Deine Lesestation verbinden";
        $("intro").textContent = "Gib den Verbindungscode ein, um deinen Verbrauch zu sehen.";
        card.querySelector("h2").textContent = "Mit der Lesestation starten";
        card.querySelector('[for="profile"]').textContent = "Name des Haushalts (optional)";
        input.required = false;
        $("start-pair").hidden = false;
        simpleStart.hidden = true;
        connect.type = "submit";
        next.type = "button";
        next.className = "secondary";
        next.textContent = "Schrittweise einrichten";
        next.onclick = () => {
          const previouslySaved = state.remember;
          state.profile = input.value.trim() || "Mein Haushalt";
          state.remember = $("remember").checked;
          if (previouslySaved && !state.remember) save(true);
          go(1);
        };
        form.onsubmit = async event => {
          event.preventDefault();
          if (pending) return;
          const code = pin.value.toUpperCase().replace(/[-\s]/g,"");
          if (!/^[A-Z0-9]{12}$/.test(code)) {
            feedback.textContent = "Bitte gib die zwölf Zeichen vom Stationsrechner ein.";
            pin.focus();
            return;
          }
          pending = true;
          connect.disabled = true;
          pin.readOnly = true;
          const rememberControl = $("remember");
          const rememberChoice = rememberControl.checked;
          rememberControl.disabled = true;
          feedback.textContent = "Verbindung zur Lesestation wird geprüft …";
          try {
            const meter = await EnergyStation.pair(code);
            if (!card.isConnected || state !== owner) return;
            const access = await accessFor(code,rememberChoice);
            if (!card.isConnected || state !== owner) return;
            state.profile = input.value.trim() || "Mein Haushalt";
            const previouslySaved = state.remember;
            state.remember = rememberChoice;
            if (previouslySaved && !state.remember) save(true);
            state.meter = meter;
            state.reader = access;
            state.settings.limitKw = null;
            state.waitingForConnection = false;
            statusForTablet("connecting");
            connectionNote = "Messwerte werden von deiner Lesestation abgerufen …";
            go(4);
            await synchronize(state.reader.code,true);
          } catch (error) {
            feedback.textContent = error.status ? error.message : "Die Lesestation antwortet gerade nicht. Prüfe dein WLAN und versuche es erneut.";
          } finally {
            pending = false;
            connect.disabled = false;
            pin.readOnly = false;
            rememberControl.disabled = Boolean(state.reader?.session);
          }
        };
      });
    }
    submit(card,() => {
      state.profile = input.value.trim() || "Mein Haushalt";
      const previouslySaved = state.remember;
      state.remember = !demo() && $("remember").checked;
      if (previouslySaved && !state.remember) save(true);
      go(1);
    });
  }
  function meterForm(card) {
    const input = $("meter");
    input.value = state.meter || suggestedMeter();
    $("operator").value = state.operator;
    $("meter-later").onclick = beginConnection;
    if (demo()) {input.readOnly=true; card.querySelector("details").hidden=true;}
    if (!demo() && !state.meter) {
      const owner = state;
      const quick = $("quick-pair");
      void EnergyStation.available().then(ready => {if (card.isConnected) quick.hidden=!ready;});
      const pair = $("pair-household");
      const pin = $("station-pin");
      const feedback = $("quick-note");
      pair.onclick = async () => {
        const code = pin.value.toUpperCase().replace(/[-\s]/g,"");
        if (!/^[A-Z0-9]{12}$/.test(code)) {feedback.textContent="Bitte gib die zwölf Zeichen vom Stationsrechner ein."; pin.focus();return;}
        const rememberChoice = state.remember;
        pair.disabled=true; feedback.textContent="Zählpunkt wird übernommen …";
        try {
          const meter = await EnergyStation.pair(code);
          if (!card.isConnected || state !== owner) return;
          const access = await accessFor(code,rememberChoice);
          if (!card.isConnected || state !== owner) return;
          state.meter=meter;
          state.reader=access;
          state.waitingForConnection=false;
          statusForTablet("connecting");
          connectionNote="Zählpunkt übernommen. Verbindung zum Leser wird geprüft …";
          go(2);
        } catch(error) {
          feedback.textContent=error.status ? error.message : "Die Lesestation ist gerade nicht erreichbar. Bitte versuche es erneut.";
        } finally {pair.disabled=false;}
      };
      pin.onkeydown=event => {if(event.key==="Enter"){event.preventDefault();pair.click();}};
    }
    const scanPhoto = async event => {
      const photo = event.currentTarget;
      const file = photo.files[0];
      if (!file) return;
      const pickers = Array.from(card.querySelectorAll('input[type="file"]'));
      pickers.forEach(node => {node.disabled=true;});
      const formButton = card.querySelector("form .primary");
      formButton.disabled = true;
      const status = card.querySelector(".status");
      card.querySelector(".error").textContent = "";
      status.textContent = "Foto wird auf deinem Gerät gelesen …";
      try {
        input.value = await EnergyMeter.scan(file);
        status.textContent = "Zählpunkt erkannt. Bitte prüfe die Bezeichnung.";
        input.focus();
      } catch(error) {status.textContent=""; card.querySelector(".error").textContent=error.message;}
      finally {pickers.forEach(node => {node.disabled=false;}); photo.value=""; formButton.disabled=false;}
    };
    $("photo").onchange = scanPhoto;
    $("capture").onchange = scanPhoto;
    submit(card,() => {
      const meter = EnergyMeter.normalize(input.value);
      if (state.reader?.session && state.meter && meter !== state.meter) {
        throw Error("Melde dieses Gerät zuerst unter „Lokale Daten“ ab. Danach kannst du den Zählpunkt wechseln.");
      }
      const unassigned = state.contracts.filter(contract => !contract.meter);
      if (state.meter && meter !== state.meter && (state.rows.length || state.reader || unassigned.length)) {
        const binding = unassigned.length ? " Verträge ohne Zählpunkt werden dem bisherigen Anschluss zugeordnet." : "";
        if (!window.confirm("Zählpunkt wechseln und die bisherigen Messwerte und die Kopplung aus diesem Profil entfernen?" + binding)) return;
        for (const contract of unassigned) contract.meter = state.meter;
        state.rows=[]; state.source="manual"; state.reached=2; delete state.reader; connectionNote="";
      }
      state.meter=meter;
      state.operator=$("operator").value.trim();
      go(2);
    });
  }
  function mergeRows(oldRows,newRows) {
    const map = new Map(oldRows.map(r => [r.time,r]));
    for (const row of newRows) {
      const existing = map.get(row.time);
      if (existing && existing.kwh !== row.kwh) throw Error("Abweichende Werte für dieselbe Viertelstunde. Prüfe deine Datei. Der bisherige Datenstand bleibt erhalten.");
      map.set(row.time,row);
    }
    if (map.size > 150000) throw Error("Das Profil unterstützt insgesamt bis zu 150.000 Viertelstunden.");
    return Array.from(map.values()).sort((a,b) => a.time-b.time);
  }
  async function synchronize(code, pairing = false) {
    const owner = state;
    const meter = owner.meter;
    const identity = owner.reader;
    if (demo() || needsTabletHttps() || (reading && !pairing)) return;
    const ticket = {};
    reading = ticket;
    try {
      const snap = await EnergyStation.read(meter,code,pairing ? null : identity?.cursor);
      if (reading !== ticket || state !== owner || state.meter !== meter || state.reader !== identity || demo()) return;
      const before = state.rows.length;
      const previousRetention = state.retentionDays;
      if ([30,90,365].includes(snap.retentionDays)) state.retentionDays = snap.retentionDays;
      // Imported values may come from the billing meter. Prefer these on an
      // overlap and use the local estimates for previously absent intervals.
      if (snap.rows.length) {
        EnergyData.analyze(snap.rows);
        const existing = new Set(state.rows.map(row => row.time));
        const additional = snap.rows.filter(row => !existing.has(row.time));
        state.rows = mergeRows(state.rows,additional);
        if (additional.length) {
          state.source = before && state.source !== "reader" ? "mixed" : "reader";
        }
      }
      const cursor = snap.rows.reduce((max,row) => Math.max(max,row.time),identity?.cursor ?? -Infinity);
      state.reader = {...(identity?.session ? {session:true} : {code}),cursor:Number.isFinite(cursor) ? cursor : null};
      pruneState(state);
      const connection = snap.status === "collecting" ? "online" : snap.status === "offline" ? "meter-offline" : "waiting";
      statusForTablet(connection,connection === "online" ? snap.live : null,snap.lastSeen);
      const time = Number.isSafeInteger(snap.lastSeen) ?
        new Date(snap.lastSeen).toLocaleString("de-AT",{timeZone:"Europe/Vienna",dateStyle:"short",timeStyle:"short"}) : "";
      if (snap.status === "offline") connectionNote="Die Station ist verbunden. Der Zählerleser liefert gerade keine frischen Werte. Die Station versucht es weiter.";
      else if (!Number.isFinite(cursor)) connectionNote="Station verbunden. Die erste vollständige Viertelstunde erscheint nach rund 15 bis 30 Minuten bei durchgehendem Empfang.";
      else connectionNote="Automatische Ablesung aktiv. Neue Viertelstunden erscheinen hier von selbst.";
      if (time) connectionNote+=" Letzte Ablesung am " + time + " Uhr.";
      if (pairing || previousRetention !== state.retentionDays || state.rows.length !== before || cursor !== (identity?.cursor ?? -Infinity)) save();
      refreshReaderView(state.rows.length !== before);
    } catch (error) {
      if (reading !== ticket || state !== owner || state.meter !== meter || state.reader !== identity || demo()) return;
      if (error.stationReset) {stationWasReset(error);return;}
      statusForTablet("unreachable");
      connectionNote = error.status || error.message?.startsWith("Die Lesestation") ?
        error.message : "Die Lesestation antwortet gerade nicht. Prüfe, ob sie läuft und dein Handy im selben WLAN ist.";
      if ([401,404].includes(error.status) && identity) {
        delete state.reader;
        state.waitingForConnection = true;
        save(); render();
      }
      refreshReaderView(false);
    } finally {if (reading === ticket) reading=null;}
  }
  function refreshReaderView(changed) {
    if (tablet) {updateTablet();return;}
    if (needsTabletHttps()) return;
    if (state.step === 2) {
      const status = $("reader-status");
      if (status) status.textContent=connectionNote;
      if (state.reader) {
        $("pairing-input").hidden=true; $("reader-code").value="";
        $("reader-connect").hidden=true; $("reader-unlink").hidden=false;
        $("reader-retry").hidden=true; $("reader-help").hidden=true;
        $("reader-setup").hidden=true;
        $("connection-next").textContent="Verbrauch ansehen";
        $("data-count").textContent=intervalCount(state.rows.length)+" verfügbar.";
        if (changed) $("content").querySelector("aside").replaceWith(contextCard());
      }
    }
    if (state.step === 4 && state.reader) {
      if (changed) {
        const picker = $("content").querySelector('input[type="date"]');
        const selected = picker && picker.value !== picker.max ? picker.value : null;
        render();
        const nextPicker = $("content").querySelector('input[type="date"]');
        if (selected && nextPicker) {nextPicker.value=selected; nextPicker.dispatchEvent(new Event("change"));}
      } else {
        const note = $("content").querySelector(".notice");
        if (note) note.textContent=connectionNote;
      }
    }
  }
  function rememberConnection() {
    if (demo()) return;
    const previouslySaved = state.remember;
    state.remember = $("connection-remember").checked;
    if (previouslySaved && !state.remember) save(true);
  }
  function readerControls(card) {
    const owner = state;
    const connect = $("reader-connect");
    const input = $("reader-code");
    const status = $("reader-status");
    const retry = $("reader-retry");
    const help = $("reader-help");
    $("reader-demo").onclick = () => openView("#beispiel");
    if (demo()) {
      status.textContent = "Beispielwohnung bereit. Ihr Verbrauch und die Hinweise sind bereits vorhanden.";
      help.hidden = true;
      $("reader-setup").hidden = true;
      $("reader-demo").hidden = true;
      return;
    }
    let pending = false;
    async function discover() {
      retry.disabled = true;
      status.textContent = "Die Verbindung wird geprüft …";
      const available = await EnergyStation.available();
      if (!card.isConnected || state !== owner || state.reader) return;
      $("pairing-input").hidden = !available;
      connect.hidden = !available;
      retry.hidden = available;
      retry.disabled = false;
      $("reader-setup").hidden = available;
      status.textContent = available
        ? "Deine Lesestation ist bereit. Gib ihren Verbindungscode ein."
        : "Deine Lesestation ist noch nicht erreichbar. Du kannst sie später verbinden.";
      help.open = false;
    }
    connect.onclick = async () => {
      if (pending) return;
      const code = input.value.toUpperCase().replace(/[-\s]/g, "");
      if (!/^[A-Z0-9]{12}$/.test(code)) {
        status.textContent = "Gib die zwölf Zeichen vom Bildschirm der Lesestation ein.";
        input.focus();
        return;
      }
      pending = true;
      connect.disabled = true;
      const rememberControl = $("connection-remember");
      const rememberChoice = rememberControl.checked;
      rememberControl.disabled = true;
      status.textContent = "Verbindung wird geprüft …";
      try {
        const meter = await EnergyStation.pair(code);
        if (!card.isConnected || state !== owner) return;
        if (state.meter && state.meter !== meter) {
          throw Error("Diese Lesestation gehört zu einem anderen Zählpunkt. Prüfe den Anschluss unter Zählpunkt.");
        }
        const access = await accessFor(code,rememberChoice);
        if (!card.isConnected || state !== owner) return;
        const previouslySaved = state.remember;
        state.remember = rememberChoice;
        if (previouslySaved && !rememberChoice) save(true);
        state.meter = meter;
        state.reader = access;
        state.waitingForConnection = false;
        statusForTablet("connecting");
        connectionNote = "Zähler verbunden. Die Messwerte werden automatisch abgerufen …";
        go(4);
        await synchronize(state.reader.code,true);
      } catch (error) {
        if (card.isConnected && state === owner) status.textContent = error.message || "Die Verbindung konnte noch nicht hergestellt werden.";
      } finally {
        pending = false;
        connect.disabled = false;
        rememberControl.disabled = Boolean(state.reader?.session);
      }
    };
    input.onkeydown = event => {
      if (event.key === "Enter") {event.preventDefault();connect.click();}
    };
    retry.onclick = discover;
    $("reader-unlink").onclick = async () => {
      const identity = state.reader;
      try {await logoutAccess();}
      catch {status.textContent="Zum sicheren Abmelden muss die Station erreichbar sein. Bitte versuche es im Heim-WLAN erneut.";return;}
      if (state !== owner || state.reader !== identity || demo()) return;
      delete state.reader;
      reading = null;
      connectionNote = "";
      observation = null;
      state.waitingForConnection = true;
      save();
      render();
    };
    if (state.reader) {
      if (!connectionNote) connectionNote = "Die Verbindung zur Lesestation wird geprüft …";
      refreshReaderView(false);
      void synchronize(state.reader.code);
    } else void discover();
  }
  function dataForm(card) {
    $("connection-remember").checked = state.remember;
    $("connection-remember").disabled = Boolean(state.reader?.session);
    $("connection-remember").closest("label").hidden = demo();
    $("data-count").textContent = state.rows.length ? intervalCount(state.rows.length) + " verfügbar." : "";
    $("connection-next").textContent = state.reader || state.rows.length ? "Verbrauch ansehen" : "Übersicht öffnen";
    readerControls(card);
    submit(card,() => {
      rememberConnection();
      state.profile ||= "Mein Haushalt";
      state.waitingForConnection = !state.reader;
      go(4);
    });
  }
  function advancedData() {
    if ($("advanced-dialog")) return;
    $("privacy-dialog").close();
    const owner = state;
    const dialog = el("dialog");
    dialog.id = "advanced-dialog";
    dialog.setAttribute("aria-labelledby","advanced-heading");
    const heading = el("h2","","Messwerte für Fortgeschrittene");
    heading.id = "advanced-heading";
    dialog.append(heading,$("advanced-data-form").content.cloneNode(true));
    dialog.append(button("Schließen",() => dialog.close()));
    document.body.append(dialog);
    let changed = false;
    const error = dialog.querySelector(".error");
    function acceptRows(incoming,source) {
      if (!dialog.open || state !== owner) return;
      if (!state.meter) throw Error("Ergänze zuerst den Zählpunkt deines Haushalts, damit die Messwerte zugeordnet werden können.");
      const rows = mergeRows(state.rows,incoming);
      if (rows.length > state.rows.length) state.source = state.rows.length && state.source !== source ? "mixed" : source;
      state.rows = rows;
      changed = true;
      save();
      error.textContent = "";
      $("advanced-status").textContent = intervalCount(rows.length) + " verfügbar.";
    }
    EnergyEntry.mount($("single-entry"),rows => acceptRows(rows,"manual"));
    $("csv-file").onchange = async event => {
      const input = event.currentTarget;
      const file = input.files[0];
      if (!file) return;
      input.disabled = true;
      try {
        if (file.size > 8 * 1024 * 1024) throw Error("Bitte eine Datei mit maximal 8 MB wählen.");
        const text = await file.text();
        if (dialog.open && state === owner) acceptRows(EnergyData.parseCSV(text),"csv");
      } catch (problem) {error.textContent = problem.message;}
      finally {input.value = "";input.disabled = false;}
    };
    $("parse-text").onclick = () => {
      try {
        acceptRows(EnergyData.parseCSV($("csv-text").value),"manual");
        $("csv-text").value = "";
      } catch (problem) {error.textContent = problem.message;}
    };
    dialog.addEventListener("close",() => {
      dialog.remove();
      if (changed && state === owner) render();
      $("privacy").focus();
    },{once:true});
    dialog.showModal();
  }
  function decimal(raw,label,allowZero) {
    if (!/^\d+(?:[.,]\d+)?$/.test(raw)) throw Error("Bitte für " + label + " eine Zahl eingeben.");
    const value=Number(raw.replace(",","."));
    if (value>1e9 || (!allowZero && value===0)) throw Error("Bitte den Wert für " + label + " prüfen.");
    return value;
  }
  function updatePriceSource() {
    const scheduled = EnergyContractCost.schedule(state.contracts,state.meter).length > 0;
    $("price").disabled = scheduled;
    document.querySelector('label[for="price"]').textContent = scheduled ?
      "Manueller Vergleichspreis (derzeit inaktiv)" : "Arbeitspreis in Cent/kWh (optional)";
    $("price-hint").textContent = scheduled
      ? "Die Auswertung verwendet die datierten Verträge dieses Haushalts. Zeiträume ohne bestätigten Arbeitspreis bleiben in der Kostenschätzung offen."
      : "Ohne datierten Stromvertrag gilt der eingegebene Preis für alle ausgewerteten Viertelstunden.";
  }
  function settingsForm(card) {
    $("manage-rates").onclick = openContracts;
    $("agent").checked = state.agent;
    updatePriceSource();
    $("price").value=state.settings.priceCt === null ? "" : String(state.settings.priceCt).replace(".",",");
    $("limit").value=state.settings.limitKw === null ? "" : String(state.settings.limitKw).replace(".",",");
    submit(card,() => {
      const price = $("price").value.trim();
      state.settings = {priceCt: $("price").disabled ? state.settings.priceCt : price ? decimal(price,"den Arbeitspreis",true) : null,
        limitKw:$("limit").value.trim() ? decimal($("limit").value.trim(),"das Leistungsziel",false) : null};
      state.agent = $("agent").checked;
      go(4);
    });
  }
  $("leave-demo").onclick = () => {
    resetExample();
    if (["#beispiel","#tablet-beispiel"].includes(location.hash)) history.replaceState(null,"",location.href.split("#")[0]);
    render();
    window.scrollTo(0,0);
    if (state.step !== 2) syncWhenVisible();
  };
  $("open-contracts").onclick = openContracts;
  function openDeviceSettings() {
    maintainLocal();
    $("erase").hidden=demo();
    $("logout-device").hidden=demo() || location.protocol !== "https:";
    $("export-household").hidden=demo();
    $("device-mode").value=state.deviceMode || "phone";
    $("retention-days").value=String(state.retentionDays || 90);
    $("retention-save").disabled=demo();
    $("retention-days").disabled=demo();
    $("retention-status").textContent="";
    $("retention-scope").textContent=state.reader ?
      "Diese Einstellung gilt für die Lesestation und wird auf verbundenen Geräten übernommen. Ältere Messwerte werden gelöscht. Zählpunkt und Vertragsangaben bleiben erhalten." :
      "Diese Einstellung gilt für die Messwerte auf diesem Gerät. Eine später verbundene Lesestation gibt ihre eigene Speicherdauer vor. Zählpunkt und Vertragsangaben bleiben erhalten.";
    $("device-status").textContent=state.remember ? "Zählpunkt und Haushaltsdaten werden auf diesem Gerät gemerkt." : "Deine Angaben gelten nur für diese geöffnete Seite. Zum Merken wähle beim Haushalt „Daten auf diesem Gerät merken“.";
    $("privacy-dialog").showModal();
    if (state.reader && !demo()) void loadStationPrivacy();
  }
  async function loadStationPrivacy() {
    const owner=state, ticket={}; privacyLoad=ticket;
    $("retention-save").disabled=true; $("retention-days").disabled=true;
    $("retention-status").textContent="Speicherdauer der Lesestation wird geprüft …";
    try {
      const info=await EnergyStation.privacy(owner.meter,owner.reader?.code);
      if (privacyLoad !== ticket || state !== owner || !$("privacy-dialog").open) return;
      state.retentionDays=info.retentionDays;save();
      $("retention-days").value=String(info.retentionDays);
      $("retention-save").disabled=false;$("retention-days").disabled=false;
      $("retention-status").textContent="Die Lesestation behält die letzten " + info.retentionDays + " Tage. Ältere Messwerte werden automatisch gelöscht.";
      refreshReaderView(true);
    } catch (error) {
      if (privacyLoad !== ticket || state !== owner || !$("privacy-dialog").open) return;
      if (error.stationReset) {stationWasReset(error);return;}
      $("retention-status").textContent="Die Speicherdauer der Station konnte noch nicht geprüft werden. Verbinde dich mit dem Heimnetz und öffne „Lokale Daten“ erneut. Es wurde nichts geändert.";
    }
  }
  $("retention-save").onclick = async () => {
    if (demo()) return;
    const owner=state, days=Number($("retention-days").value);
    if (days < state.retentionDays && !window.confirm("Messwerte, die älter als " + days + " Tage sind, werden endgültig gelöscht. Kürzere Speicherdauer übernehmen?")) return;
    $("retention-save").disabled=true;
    try {
      await withAccessOperation(async () => {
        if (owner.reader) {
          const result=await EnergyStation.retention(owner.meter,owner.reader.code,days);
          if (result.retentionDays !== days) throw Error("Die Speicherdauer wurde nicht bestätigt.");
        }
        if (state !== owner) throw Error("Der Haushalt hat gewechselt.");
        state.retentionDays=days;save();
        $("retention-status").textContent="Gespeichert: Die letzten " + days + " Tage bleiben erhalten. Bereits gelöschte Werte kommen bei einer längeren Frist nicht zurück.";
        if (storageMessage) $("retention-status").textContent+=" " + storageMessage;
        refreshReaderView(true);
      });
    } catch (error) {
      if (state !== owner) return;
      if (error.stationReset) {stationWasReset(error);return;}
      $("retention-status").textContent="Die Änderung wurde noch nicht bestätigt. Bitte im Heimnetz erneut prüfen. Eine bereits auf der Station ausgeführte Verkürzung kann nicht rückgängig gemacht werden.";
    } finally {$("retention-save").disabled=demo();}
  };
  $("privacy").onclick = openDeviceSettings;
  $("device-mode-save").onclick = () => {
    state.deviceMode=$("device-mode").value;
    state.tabletOnStart=state.deviceMode === "tablet";
    save();
    $("privacy-dialog").close();
    if (state.step === 4) openView(state.deviceMode === "tablet" ? "#tablet" : "");
    else render();
  };
  $("secure-access").onclick = async () => {
    const owner=state, identity=state.reader;
    if (!identity?.code || !state.remember || demo()) return;
    $("secure-access").disabled=true;
    $("access-status").textContent="Der geschützte Zugang wird eingerichtet …";
    try {
      const access=await secureAccess(identity.code);
      if (state !== owner) return;
      reading=null;state.reader={...access,cursor:identity.cursor};save();render();syncWhenVisible();
    } catch (error) {
      $("access-status").textContent=error.status===426 ? "Dafür ist die HTTPS-Adresse deiner Station nötig. Die Vorschau speichert keine Zugangscodes." : "Der Zugang konnte noch nicht umgestellt werden. Prüfe die Stationsverbindung und versuche es erneut.";
    } finally {$("secure-access").disabled=false;}
  };
  $("logout-device").onclick = async () => {
    const owner=state, identity=state.reader;
    $("logout-device").disabled=true;
    try {
      await logoutAccess();
      if (state !== owner || state.reader !== identity || demo()) return;
      delete state.reader;reading=null;observation=null;state.waitingForConnection=true;save();render();
      $("logout-device").hidden=true;
      $("device-status").textContent="Dieses Gerät ist abgemeldet. Gespeicherte Messwerte bleiben lokal sichtbar.";
    } catch {$("device-status").textContent="Abmelden noch nicht möglich. Die Station muss im Heim-WLAN erreichbar sein; der Zugang bleibt bis dahin bestehen.";}
    finally {$("logout-device").disabled=false;}
  };
  $("export-household").onclick = () => {
    maintainLocal();
    const copy=JSON.parse(EnergyDeviceStorage.encode(state));
    const data={schema:"at.energieagent.haushalt",version:1,profile:copy.profile,meter:copy.meter,operator:copy.operator,
      rows:copy.rows,contracts:copy.contracts,settings:copy.settings,retentionDays:copy.retentionDays};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="energie-haushalt.json";link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    $("device-status").textContent="Download gestartet. Die Datei enthält persönliche Haushaltsdaten, keine Zugangscodes.";
  };
  $("close-privacy").onclick = () => $("privacy-dialog").close();
  $("advanced-data").onclick = advancedData;
  function clearHousehold() {
    reading=null;privacyLoad=null;state=blank();realState=null;connectionNote="";observation=null;
    history.replaceState(null,"",location.href.split("#")[0]);
    try {localStorage.removeItem(storageKey);storageMessage="";}
    catch {storageMessage="Der Browser hat die lokale Löschung nicht bestätigt. Bitte die Websitedaten dieser App in den Browsereinstellungen löschen.";}
    render();
    return !storageMessage;
  }
  function stationWasReset(result) {
    const local=clearHousehold();
    $("privacy-dialog").close();
    storageMessage=(result.erased ? "Die Lesestation wurde zurückgesetzt. " : "Die Lesestation ist gesperrt; ihre Löschung muss noch vor Ort abgeschlossen werden. ") +
      (local ? "Der Haushalt auf diesem Gerät wurde entfernt." : storageMessage);
    showStorage();
  }
  $("erase").onclick = () => {
    if (demo()) return;
    privacyLoad=null;pendingErase=null;
    $("erase-heading").textContent="Was möchtest du löschen?";
    $("erase-choices").hidden=false;$("erase-confirmation").hidden=true;
    $("erase-confirm").hidden=true;$("erase-status").textContent="";$("erase-cancel").textContent="Zurück";
    $("erase-station").disabled=!state.reader || location.protocol !== "https:";
    $("erase-availability").textContent=state.reader ? "Für die Lesestation muss dieses Gerät über die sichere Adresse mit ihr verbunden sein." : "Für die Löschung der Lesestation verbinde dieses Gerät zuerst mit ihr. Nur so wird die richtige Station gelöscht.";
    $("privacy-dialog").close();$("erase-dialog").showModal();
  };
  function showEraseConfirmation(scope, details = {}) {
    pendingErase={scope,owner:state,meter:state.meter,code:state.reader?.code,
      confirmation:details.confirmation,externalCredential:details.externalCredential,serviceStopRequired:details.serviceStopRequired};
    $("erase-heading").textContent="Wirklich endgültig löschen?";
    $("erase-choices").hidden=true;$("erase-confirmation").hidden=false;
    $("erase-description").textContent=scope === "station" ?
      "Alle von der App verwalteten Haushaltsdaten auf dieser Lesestation und diesem Gerät werden gelöscht. Alle Stationszugänge werden gesperrt. Die Aufzeichnung endet. Für neue Werte ist eine neue Einrichtung nötig." :
      "Zählpunkt, Vertragsangaben und Messwerte werden von diesem Gerät entfernt. Der gemerkte Zugang wird abgemeldet. Die Lesestation und andere Geräte bleiben erhalten.";
    const extra=[];
    if (details.externalCredential) extra.push("Ein Zählerschlüssel liegt außerhalb der App. Die helfende Person muss auch diese Datei auf der Station entfernen.");
    if (details.serviceStopRequired) extra.push("Die helfende Person muss anschließend den Stationsdienst beenden, damit auch seine geschützte Schlüsselkopie entfernt wird.");
    $("erase-extra").textContent=extra.join(" ");$("erase-extra").hidden=!extra.length;
    $("erase-status").textContent="";$("erase-agree").checked=false;
    $("erase-confirm").textContent="Endgültig löschen";$("erase-confirm").hidden=false;$("erase-confirm").disabled=true;
    $("erase-cancel").textContent="Abbrechen";$("erase-heading").focus();
  }
  $("erase-local").onclick = () => showEraseConfirmation("local");
  $("erase-station").onclick = async () => {
    const owner=state;
    $("erase-status").textContent="Die Lesestation wird geprüft. Es wird noch nichts gelöscht …";
    try {
      const details=await withAccessOperation(() => EnergyStation.prepareErase(owner.meter,owner.reader?.code));
      if (state !== owner || !$("erase-dialog").open) return;
      showEraseConfirmation("station",details);
    } catch (error) {
      if (state !== owner) return;
      if (error.stationReset) {stationWasReset(error);$("erase-status").textContent="Die Station wurde bereits zurückgesetzt. Prüfe die Hinweise zur Löschung vor Ort.";return;}
      $("erase-status").textContent="Die Lesestation konnte nicht erreicht oder dein Zugang nicht bestätigt werden. Es wurde noch nichts gelöscht. Bitte im Heimnetz erneut versuchen.";
    }
  };
  $("erase-agree").onchange = () => {$("erase-confirm").disabled=!$("erase-agree").checked;};
  $("erase-cancel").onclick = () => {
    pendingErase=null;$("erase-dialog").close();$("privacy").focus();
  };
  $("erase-dialog").addEventListener("close",() => {pendingErase=null;});
  $("erase-confirm").onclick = async () => {
    const pending=pendingErase;
    if (!pending || !$("erase-agree").checked || state !== pending.owner) return;
    $("erase-confirm").disabled=true;
    $("erase-status").textContent="Die Löschung läuft. Bitte lasse diese Seite geöffnet …";
    try {
      let result={};
      if (pending.scope === "station") {
        result=await withAccessOperation(() => EnergyStation.erase(pending.meter,pending.code,pending.confirmation));
      } else await logoutAccess();
      if (state !== pending.owner) return;
      const local=clearHousehold();
      $("erase-heading").textContent=local && !result.externalCredentialRemaining && !result.serviceStopRequired ? "Löschung abgeschlossen" : "Haushaltsdaten gelöscht – Abschluss prüfen";
      $("erase-confirmation").hidden=true;$("erase-confirm").hidden=true;pendingErase=null;
      const lines=[pending.scope === "station" ? "Die Aufzeichnung ist beendet. Die von der App verwalteten Haushaltsdaten und Stationszugänge wurden entfernt." : "Dieses Gerät ist abgemeldet."];
      lines.push(local ? "Der Haushalt auf diesem Gerät wurde gelöscht." : storageMessage);
      if (result.externalCredentialRemaining) lines.push("Noch offen: Die helfende Person muss den außerhalb der App gespeicherten Zählerschlüssel entfernen.");
      if (result.serviceStopRequired) lines.push("Noch offen: Die helfende Person muss den Stationsdienst beenden, damit seine geschützte Schlüsselkopie entfernt wird.");
      if (pending.scope === "station") lines.push("Andere verbundene Geräte entfernen ihren Haushalt, wenn sie diese zurückgesetzte Station wieder erreichen. Öffne dort die App. Falls sie die Station nicht erreichen, lösche den Haushalt auf jedem Gerät selbst.");
      lines.push("Heruntergeladene Dateien, Originalverträge und selbst angelegte Sicherungen bitte getrennt löschen.");
      $("erase-status").textContent=lines.join(" ");$("erase-cancel").textContent="Fertig";
    } catch (error) {
      if (state !== pending.owner) return;
      if (pending.scope === "station" && error.status === 409) {
        pendingErase=null;$("erase-confirmation").hidden=true;$("erase-confirm").hidden=true;$("erase-choices").hidden=false;
        $("erase-heading").textContent="Bitte noch einmal bestätigen";
        $("erase-status").textContent="Die kurze Bestätigung ist abgelaufen. Tippe erneut auf „Gerät und Lesestation“. Danach kannst du die Löschung neu bestätigen.";
        $("erase-cancel").textContent="Abbrechen";return;
      }
      if (error.stationReset && error.erased) {
        stationWasReset(error);pendingErase=null;$("erase-confirmation").hidden=true;$("erase-confirm").hidden=true;
        $("erase-heading").textContent="Stationslöschung bestätigt";
        $("erase-status").textContent="Die Aufzeichnung ist beendet und die Stationsdaten sind gelöscht. Bitte die Hinweise zur lokalen Löschung und zu Schlüsselkopien prüfen. Weitere Geräte und eigene Sicherungen getrennt prüfen.";
        if (error.externalCredentialRemaining || error.serviceStopRequired) $("erase-status").textContent+=" Die helfende Person muss noch Schlüsseldateien und den laufenden Dienst bereinigen.";
        $("erase-cancel").textContent="Fertig";return;
      }
      if (pending.scope === "station") {
        $("erase-status").textContent="Die Station hat den Abschluss noch nicht bestätigt. Die Löschung kann bereits begonnen haben. Bleibe im Heimnetz und tippe auf „Löschung erneut prüfen“. Bei weiterem Fehler bitte die helfende Person um Prüfung bitten.";
        $("erase-confirm").textContent="Löschung erneut prüfen";
      } else $("erase-status").textContent="Die Station konnte das Abmelden nicht bestätigen. Es wurde auf diesem Gerät noch nichts gelöscht. Bitte im Heimnetz erneut versuchen.";
      $("erase-confirm").disabled=false;
    }
  };
  // Keep the consent and household stable while the one cookie-changing
  // operation is in flight. Hash navigation is handled by routeChanged above.
  for (const kind of ["click","submit","cancel"]) document.addEventListener(kind,event => {
    if (!accessOperation) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  window.addEventListener("hashchange",routeChanged);
  function syncWhenVisible() {
    if (!document.hidden && !accessOperation) maintainLocal();
    if (!accessOperation && state.reader && !demo() && !document.hidden && !needsTabletHttps()) void synchronize(state.reader.code);
  }
  setInterval(syncWhenVisible,15000);
  setInterval(() => {if (!accessOperation) maintainLocal();},60000);
  window.addEventListener("storage",event => {
    if (event.key !== storageKey) return;
    const owner=realState || state;
    if (!owner.remember) return;
    if (event.newValue === null) {
      clearHousehold();pendingErase=null;$("erase-dialog").close();$("privacy-dialog").close();
      storageMessage="Der Haushalt wurde in einem anderen Fenster dieses Geräts entfernt.";showStorage();return;
    }
    try {
      const updated=JSON.parse(event.newValue);
      if (updated.meter !== owner.meter || updated.profile !== owner.profile || ![30,90,365].includes(updated.retentionDays)) return;
      owner.retentionDays=updated.retentionDays;
      maintainLocal();
      if ($("privacy-dialog").open) {
        $("retention-days").value=String(owner.retentionDays);
        $("retention-status").textContent="Die Speicherdauer wurde in einem anderen Fenster auf " + owner.retentionDays + " Tage geändert.";
      }
    } catch {}
  });
  document.addEventListener("visibilitychange",syncWhenVisible);
  window.addEventListener("online",syncWhenVisible);
  window.addEventListener("offline",() => {
    if (!demo() && state.reader) {
      reading = null;
      statusForTablet("unreachable");
      connectionNote = "Die Verbindung zur Station ist unterbrochen. Die bisher erfassten Werte bleiben sichtbar.";
      refreshReaderView(false);
    }
  });
  // An installed web app launches its manifest URL without the tablet fragment.
  if (!location.hash && state.remember && state.tabletOnStart === true && state.step === 4) {
    history.replaceState(null,"",location.href.split("#")[0] + "#tablet");
  }
  routeChanged();
})();
