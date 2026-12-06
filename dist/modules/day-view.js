/* Local, delayed Wiener-Netze data. Demo data never enters the real session. */
(() => {
  "use strict";
  const numbers = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const dates = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", weekday: "long", day: "numeric", month: "long", year: "numeric"});
  const timestamps = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", dateStyle: "short", timeStyle: "short"});
  const times = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});
  const preciseTimes = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset"});
  const euros = new Intl.NumberFormat("de-AT", {style: "currency", currency: "EUR"});
  const hour = 60 * 60 * 1000;
  const retention = 30 * 24 * hour;
  const qualityNames = Object.freeze({measured: "Gemessen", substitute: "Ersatzwerte", provisional: "Vorläufig", unknown: "Unbestätigt", mixed: "Gemischte Qualität", empty: "Noch keine Werte"});
  function qualityText(summary) {
    const quality=summary?.qualitySummary;
    if(!quality)return "Messwertqualität: noch nicht bestätigt.";
    const counts=[["measuredCount","gemessen"],["substituteCount","Ersatzwerte"],["provisionalCount","vorläufig"],["unknownCount","unbestätigt"]].filter(([key])=>Number.isInteger(quality[key])&&quality[key]>0).map(([key,label])=>quality[key]+" "+label);
    return "Messwertqualität: "+(qualityNames[quality.status]||"Unbestätigt")+(counts.length?" · "+counts.join(" · "):"")+".";
  }
  const emptyState = () => ({connected: false, meters: [], selectedMeterId: null, day: null, lastSyncAt: null, nextSyncAt: null, sessionExpiresAt: null});
  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function button(text, action, primary = false) {
    const element = node("button", text, "ed-button" + (primary ? " ed-primary" : ""));
    element.type = "button";
    element.addEventListener("click", action);
    return element;
  }
  function detail(text) {
    const element = node("details", undefined, "ed-details");
    element.append(node("summary", text));
    return element;
  }
  function externalLink(text, href) {
    const element = node("a", text);
    element.href = href;
    element.target = "_blank";
    element.rel = "noopener noreferrer";
    return element;
  }
  function dateLabel(date) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? dates.format(new Date(date + "T12:00:00Z")) : "Gestern";
  }
  function errorText(error) {
    const messages = {
      "credentials-rejected": "Diese API-Zugangsdaten wurden nicht angenommen. Prüfe Client-ID, Client-Secret und API-Key. Das Passwort für das Webportal gehört nicht hierher.",
      "access-not-approved": "Wiener Netze hat diesen API-Zugang noch nicht freigegeben oder der Zugriff ist nicht erlaubt. Öffne die Anleitung unter „API-Zugang eingeben“.",
      "session-required": "Die lokale Sitzung ist beendet. Bitte gib deinen API-Zugang erneut ein. Deine Zugangsdaten werden nicht dauerhaft gespeichert.",
      "already-connected": "Die lokale Anwendung ist bereits mit einem Zugang verbunden. Wenn du diese Sitzung hier nicht mehr öffnen kannst, beende das lokale Programm und starte es erneut. Danach kannst du den Zugang wieder eingeben.",
      "select-meter": "Bitte wähle zuerst deinen Zählpunkt aus.",
      "try-later": "Die nächste Abfrage ist noch nicht möglich. Warte bitte bis zur unten angezeigten Zeit. Die vorhandenen Werte bleiben sichtbar.",
      "provider-rate-limit": "Wiener Netze erlaubt gerade keine weitere Abfrage. Bitte versuche es später erneut. Die vorhandenen Werte bleiben sichtbar.",
      "provider-unavailable": "Wiener Netze ist gerade nicht erreichbar. Deine bisherigen Werte bleiben sichtbar. Bitte versuche es später erneut.",
      "unexpected-response": "Die Antwort von Wiener Netze konnte nicht sicher gelesen werden. Es wurden daraus keine Verbrauchswerte übernommen.",
      "invalid-request": "Bitte prüfe deine Eingaben und versuche es erneut.",
      "unavailable": "Die lokale Verbindung ist noch nicht bereit. Du kannst die App bereits mit einem Beispiel ausprobieren. Die Hilfe für die Einrichtung steht unten.",
      "wienernetze-not-active": "Der experimentelle Zugang ist noch nicht gestartet. Eine helfende Person kann nach der API-Freigabe den Modus --wienernetze starten. Das Beispiel bleibt verfügbar.",
      "https-required": "Für die Verbindung von einem anderen Gerät braucht diese App eine geschützte HTTPS-Adresse. Bitte lass dir bei der Einrichtung helfen.",
      "unsafe-origin": "Für die Verbindung von einem anderen Gerät braucht diese App eine geschützte HTTPS-Adresse. Bitte lass dir bei der Einrichtung helfen.",
      "invalid-origin": "Diese Anfrage passt nicht zur geöffneten App-Adresse. Bitte öffne die App über Start.cmd erneut.",
      "network": "Die lokale Verbindung antwortet gerade nicht. Prüfe, ob die App gestartet ist. Bereits angezeigte Werte bleiben erhalten.",
      "household-mismatch": "Dieser Zugang gehört zu einem anderen Zählpunkt als deine lokale Historie. Die Werte wurden nicht vermischt. Kehre zur Übersicht zurück und prüfe deinen Zugang.",
      "request-cancelled": "Diese Abfrage wurde verworfen, weil sich die Sitzung geändert hat.",
      "integration-disposed": "Diese Ansicht ist nicht mehr aktiv. Bitte öffne die App erneut.",
      "demo-active": "Kehre für einen echten Abruf zuerst zu deinen eigenen Daten zurück.",
      "deletion-incomplete": "Die Löschung ist noch nicht vollständig bestätigt. Bitte prüfe die lokale Verbindung und versuche es erneut."
    };
    if (messages[error?.code]) return messages[error.code];
    if (error?.status === 404 || error?.status === 503) return messages.unavailable;
    return "Die Abfrage konnte nicht abgeschlossen werden. Bitte versuche es erneut. Bereits angezeigte Werte bleiben erhalten.";
  }

  function mount(container, {client, analysis, onClose, getSettings} = {}) {
    if (!container || !client || !analysis || typeof analysis.summarize !== "function" || typeof analysis.example !== "function") {
      throw new Error("Die Verbrauchsansicht benötigt einen Zugang und die lokale Analyse.");
    }
    let active = true;
    let busy = false;
    let requestId = 0;
    let state = emptyState();
    let demo = false;
    let exampleDay = null;
    let eraseOpen = false;
    let lastAttemptAt = 0;
    let stateHeldAt = Date.now();
    let lastPaintYesterday = "";
    let realPrice = typeof getSettings === "function" && getSettings().priceCt !== null ? String(getSettings().priceCt) : "";
    let examplePrice = "";
    let priceInvalid = false;
    let message = "Die lokale Sitzung wird geprüft …";
    let isError = false;
    const controls = [];
    const root = node("section", undefined, "ed-app");
    const header = node("header");
    const headerTop = node("div", undefined, "ed-header-top");
    headerTop.append(node("span", "Energie Agent Austria", "ed-brand"));
    if (typeof onClose === "function") {
      const close = button("Zur Übersicht", () => {if (!busy) onClose();});
      controls.push(close);
      headerTop.append(close);
    }
    const heading = node("h1", "Dein Stromverbrauch von gestern");
    heading.tabIndex = -1;
    header.append(headerTop, heading, node("p", "Zugang verbinden, den Vortag ansehen und verständliche Hinweise erhalten. Die Werte kommen zeitversetzt von Wiener Netze – das ist keine Live-Anzeige.", "ed-intro"));
    const steps = node("ol", undefined, "ed-steps");
    steps.setAttribute("aria-label", "Deine drei Schritte");
    const stepItems = ["Zugang", "Zählpunkt", "Vortag"].map((text, index) => {
      const element = node("li");
      element.append(node("span", String(index + 1)), node("strong", text));
      steps.append(element);
      return element;
    });
    const feedback = node("p", undefined, "ed-status");
    feedback.id = "day-status";
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    const retry = button("Sitzung erneut prüfen", () => {void loadSession();});
    retry.id = "day-retry";
    retry.hidden = true;
    controls.push(retry);

    const setup = node("section", undefined, "ed-card ed-setup");
    setup.setAttribute("aria-labelledby", "day-setup-heading");
    const setupTitle = node("h2", "1. Zugang zu Wiener Netze");
    setupTitle.id = "day-setup-heading";
    setupTitle.tabIndex = -1;
    setup.append(setupTitle, node("p", "Du kannst deinen Verbrauch bereits im Webportal sehen? Das ist ein guter Anfang. Für die automatische Abfrage dieser App braucht es zusätzlich einen freigegebenen API-Zugang von Wiener Netze."));
    const exampleStart = node("div", undefined, "ed-example-start");
    exampleStart.append(node("p", "Noch keinen API-Zugang? Schau dir zuerst in Ruhe an, wie die App funktioniert. Dafür brauchst du keine Zugangsdaten."));
    const showExample = button("Mit Beispiel ausprobieren", enterDemo, true);
    showExample.id = "day-example";
    controls.push(showExample);
    exampleStart.append(showExample);
    setup.append(exampleStart);
    const apiDetails = detail("API-Zugang eingeben");
    apiDetails.id = "day-api-details";
    apiDetails.append(node("p", "API bedeutet hier: ein eigener, genehmigter Zugang für das automatische Lesen deiner Verbrauchsdaten. Dein normaler Benutzername und dein Webportal-Passwort reichen dafür nicht."));
    const guide = node("ol", undefined, "ed-instructions");
    const portalStep = node("li");
    portalStep.append(node("span", "Prüfe im "), externalLink("Wiener-Netze-Webportal", "https://www.wienernetze.at/smart-meter-webportal"), node("span", ", ob Viertelstundenwerte für deinen Zählpunkt verfügbar sind."));
    const accessStep = node("li");
    accessStep.append(node("span", "Richte über das "), externalLink("API-Portal der Wiener Stadtwerke", "https://api-portal.wienerstadtwerke.at/portal/"), node("span", " einen freigegebenen Zugang zur Smart-Meter-API ein. Bei diesem einmaligen Schritt kann dir eine vertraute Person helfen."));
    const keysStep = node("li", "Erst nach der Einrichtung erhältst du die benötigten Angaben: Client-ID, Client-Secret und API-Key. Trage sie hier ein.");
    guide.append(portalStep, accessStep, keysStep);
    apiDetails.append(guide);
    const form = node("form", undefined, "ed-form");
    form.autocomplete = "off";
    const inputs = {};
    for (const [name, text, secret] of [["clientId", "Client-ID", false], ["clientSecret", "Client-Secret", true], ["apiKey", "API-Key", true]]) {
      const wrap = node("div", undefined, "ed-field");
      const label = node("label", text);
      const input = node("input", undefined, "ed-input");
      input.id = "day-" + name;
      input.name = name;
      input.type = secret ? "password" : "text";
      input.autocomplete = "off";
      input.autocapitalize = "none";
      input.spellcheck = false;
      input.required = true;
      input.maxLength = 1024;
      input.setAttribute("data-lpignore", "true");
      label.htmlFor = input.id;
      wrap.append(label, input);
      form.append(wrap);
      inputs[name] = input;
      controls.push(input);
    }
    form.append(node("p", "Bitte kein Webportal-Passwort eintragen. Teile diese Angaben nicht in einem Chat. Die App speichert sie nicht dauerhaft.", "ed-note ed-form-note"));
    form.append(node("p", "Nach einem Neustart des lokalen Programms musst du diese Angaben erneut eingeben.", "ed-note"));
    const connect = node("button", "Zugang prüfen", "ed-button ed-primary");
    connect.type = "submit";
    connect.id = "day-connect";
    controls.push(connect);
    form.append(connect);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (busy || !form.reportValidity()) return;
      const credentials = Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, input.value.trim()]));
      for (const input of Object.values(inputs)) input.value = "";
      void connectAccess(credentials);
    });
    apiDetails.append(form);
    setup.append(apiDetails);

    const meterCard = node("section", undefined, "ed-card ed-setup");
    meterCard.hidden = true;
    const meterHeading = node("h2", "2. Deinen Zählpunkt auswählen");
    meterHeading.tabIndex = -1;
    meterCard.append(meterHeading, node("p", "Wiener Netze hat diese Zählpunkte für deinen Zugang geliefert. Wähle den Zählpunkt, dessen Verbrauch du sehen möchtest."));
    const meterLabel = node("label", "Dein Zählpunkt");
    meterLabel.htmlFor = "day-meter";
    const meterSelect = node("select", undefined, "ed-input");
    meterSelect.id = "day-meter";
    controls.push(meterSelect);
    const meterField = node("div", undefined, "ed-field");
    meterField.append(meterLabel, meterSelect);
    const useMeter = button("Diesen Zählpunkt verwenden", () => {if (meterSelect.value) void selectMeter(meterSelect.value);}, true);
    useMeter.id = "day-use-meter";
    controls.push(useMeter);
    const noMeters = node("p", "Für diesen API-Zugang wurde noch kein Zählpunkt geliefert. Bitte prüfe die Zuordnung bei Wiener Netze.", "ed-note");
    noMeters.hidden = true;
    meterCard.append(meterField, noMeters, useMeter);

    const source = node("section", undefined, "ed-source");
    source.hidden = true;
    const sourceTitle = node("strong");
    sourceTitle.id = "day-source";
    const sourceText = node("span");
    const sourceActions = node("div", undefined, "ed-actions");
    const leaveExample = button("Zu meinen Daten zurück", () => {
      if (busy) return;
      demo = false;
      exampleDay = null;
      examplePrice = "";
      priceInvalid = false;
      priceInput.value = realPrice;
      priceInput.removeAttribute("aria-invalid");
      setMessage(state.connected ? "Deine Verbindung ist wieder ausgewählt." : "Für echte Werte brauchst du den freigegebenen API-Zugang.");
      paint();
      heading.focus();
      void loadSession();
    });
    leaveExample.id = "day-leave-example";
    controls.push(leaveExample);
    sourceActions.append(leaveExample);
    source.append(sourceTitle, sourceText, sourceActions);

    const dashboard = node("div", undefined, "ed-grid");
    dashboard.hidden = true;
    const consumption = node("section", undefined, "ed-card");
    const consumptionTitle = node("h2", "Dein Verbrauch");
    consumptionTitle.tabIndex = -1;
    const measurementDate = node("p", undefined, "ed-measurement-date");
    measurementDate.id = "day-measurement-date";
    const meterNote = node("p", undefined, "ed-meter-label");
    const totalLabel = node("span", undefined, "ed-metric-label");
    const total = node("strong", undefined, "ed-total");
    total.id = "day-total";
    const coverage = node("span", undefined, "ed-coverage");
    const qualityLabel=node("p",undefined,"el-quality-label");qualityLabel.id="day-quality";
    const qualityNote=node("p",undefined,"ed-note");qualityNote.id="day-quality-note";
    coverage.id = "day-coverage";
    const dataNote = node("p", undefined, "ed-data-note");
    const graph = node("figure", undefined, "ed-graph");
    const empty = node("div", undefined, "ed-empty");
    const emptyHeading = node("h3", "Noch keine Werte für diesen Tag");
    const emptyText = node("p", "Das bedeutet nicht, dass du keinen Strom verbraucht hast. Wiener Netze liefert die Werte zeitversetzt. Sie können auch später als am Folgetag eintreffen.");
    empty.append(emptyHeading, emptyText);
    const retrieved = node("p", undefined, "ed-retrieval");
    retrieved.id = "day-retrieved";
    const schedule = node("p", undefined, "ed-note");
    const refresh = button("Vortag aktualisieren", () => {void sync(false);}, true);
    refresh.id = "day-refresh";
    controls.push(refresh);
    const refreshActions = node("div", undefined, "ed-actions");
    refreshActions.append(refresh);
    const tableDetails = detail("Alle Viertelstunden ansehen");
    const tableWrap = node("div", undefined, "ed-table-wrap");
    tableWrap.tabIndex = 0;
    tableWrap.setAttribute("role", "region");
    tableWrap.setAttribute("aria-label", "Verbrauch je Viertelstunde, Tabelle zum Scrollen");
    const table = node("table", undefined, "ed-table");
    const tableCaption = node("caption", "Zeiten in Wien. Fehlende Werte werden nicht als 0 gezählt.");
    const tableHead = node("thead");
    const headRow = node("tr");
    for (const text of ["Beginn", "Verbrauch", "Qualität"]) {
      const cell = node("th", text);
      cell.scope = "col";
      headRow.append(cell);
    }
    tableHead.append(headRow);
    const tableBody = node("tbody");
    table.append(tableCaption, tableHead, tableBody);
    tableWrap.append(table);
    tableDetails.append(tableWrap);
    const priceDetails = detail("Strompreis für eine grobe Schätzung");
    priceDetails.append(node("p", "Wenn du den Energie-Arbeitspreis aus deinem Vertrag kennst, kannst du ihn hier eintragen. Die Angabe ist freiwillig und bleibt nur während dieser Sitzung erhalten.", "ed-note"));
    const priceField = node("div", undefined, "ed-field");
    const priceLabel = node("label", "Energie-Arbeitspreis in Cent/kWh");
    const priceInput = node("input", undefined, "ed-input");
    priceInput.id = "day-price";
    priceInput.type = "number";
    priceInput.inputMode = "decimal";
    priceInput.min = "0";
    priceInput.max = "1000";
    priceInput.step = "0.01";
    priceInput.autocomplete = "off";
    priceInput.setAttribute("aria-describedby", "day-price-note day-cost");
    priceLabel.htmlFor = priceInput.id;
    const priceNote = node("p", "Leer lassen, wenn du den Preis nicht kennst. Bitte nur den reinen Energiepreis ohne Netzgebühren, Abgaben, Steuern und Grundpreis eintragen.", "ed-note");
    priceNote.id = "day-price-note";
    const priceCost = node("p", "Ohne Preisangabe wird keine Kostenschätzung angezeigt.", "ed-note");
    priceCost.id = "day-cost";
    priceCost.setAttribute("role", "status");
    priceCost.setAttribute("aria-live", "polite");
    const priceLimit = node("p", "Grobe Schätzung nur für den Energieanteil: Verbrauch × eingegebener Energiepreis. Netzgebühren, Abgaben, Steuern und Grundpreis sind nicht enthalten. Das ist keine Stromrechnung.", "ed-note");
    priceField.append(priceLabel, priceInput, priceNote);
    priceDetails.append(priceField, priceCost, priceLimit);
    controls.push(priceInput);
    priceInput.addEventListener("input", () => {
      if (demo) examplePrice = priceInput.value;
      else realPrice = priceInput.value;
      priceInvalid = !priceInput.validity.valid;
      priceInput.setAttribute("aria-invalid", String(priceInvalid));
      paint();
    });
    consumption.append(consumptionTitle, measurementDate, meterNote, totalLabel, total, coverage, qualityLabel, qualityNote, dataNote, empty, graph, retrieved, schedule, refreshActions, priceDetails, tableDetails);
    const agent = node("section", undefined, "ed-card ed-agent");
    agent.append(node("span", "Auswertung auf diesem Gerät", "ed-agent-label"), node("h2", "Dein Energie-Agent"), node("p", "Er schaut sich die verfügbaren Werte an und erklärt Auffälligkeiten. Deine Verbrauchsdaten werden dafür an keinen KI-Dienst gesendet.", "ed-note"));
    const hints = node("ul", undefined, "ed-hints");
    hints.id = "day-insights";
    const agentQuality=node("p",undefined,"ed-note");agentQuality.id="day-agent-quality";
    agent.append(agentQuality,hints);
    dashboard.append(consumption, agent);

    const toolsCard = node("section", undefined, "ed-card ed-tools");
    const delayHelp = detail("Warum sehe ich nicht den Verbrauch von jetzt?");
    delayHelp.append(node("p", "Der Zähler erfasst den Verbrauch in Viertelstunden. Diese App liest die von Wiener Netze bereitgestellten Daten des Vortags. Sie treffen zeitversetzt ein, oft erst am Folgetag. Ein vollständiger Tag nach genau 24 Stunden ist nicht garantiert."), node("p", "Während diese Ansicht geöffnet ist, prüft die App ungefähr stündlich, ob sie erneut abfragen darf. Wenn du sie wieder öffnest, prüft sie ebenfalls. Ein dauerhaft eingeschaltetes Tablet ist dafür nicht nötig. Bei ausgeschalteter oder geschlossener App läuft keine verlässliche Hintergrundabfrage.", "ed-note"));
    const privacy = detail("Was wird gespeichert – und wie lösche ich es?");
    privacy.append(node("p", "Der API-Zugang bleibt nur im Arbeitsspeicher des lokalen Servers. Der Browser erhält eine geschützte Sitzung per Cookie. Geprüfte Tageswerte werden in die lokale Übersicht übernommen und nur mit deiner Wahl „Auf diesem Gerät merken“ dauerhaft im Browser gespeichert. Dort bleiben auch freiwillige Vertragsangaben und Einstellungen."), node("p", "Nach dem Beenden des lokalen Servers muss der API-Zugang erneut eingegeben werden. Bereits gemerkte Browserdaten bleiben bestehen, bis du sie löschst oder die Messwertfrist abläuft. Für neue Werte ist Internet zu Wiener Netze nötig. Die Auswertung findet auf deinem Gerät statt.", "ed-note"));
    const erase = button("Verbindung beenden und lokale Daten entfernen", () => {
      if (busy) return;
      eraseOpen = true;
      paint();
      eraseTitle.focus();
    });
    erase.id = "day-erase";
    erase.classList.add("ed-danger");
    controls.push(erase);
    const erasePanel = node("div", undefined, "ed-erase");
    erasePanel.hidden = true;
    const eraseTitle = node("h3", "Verbindung und lokale Daten wirklich löschen?");
    eraseTitle.tabIndex = -1;
    erasePanel.append(eraseTitle, node("p", "Dabei werden der API-Zugang dieser Sitzung und deine lokale Übersicht einschließlich gespeicherter Verbrauchswerte, Vertragsangaben und Einstellungen entfernt. Für eine neue Verbindung gibst du den API-Zugang wieder ein. Dein Konto und die Daten bei Wiener Netze bleiben bestehen. Heruntergeladene Sicherungsdateien musst du selbst entfernen."));
    const confirmErase = button("Ja, Verbindung und Daten entfernen", () => {void disconnect();});
    confirmErase.id = "day-confirm-erase";
    confirmErase.classList.add("ed-danger");
    const cancelErase = button("Abbrechen", () => {eraseOpen = false;paint();erase.focus();});
    cancelErase.id = "day-cancel-erase";
    controls.push(confirmErase, cancelErase);
    const eraseActions = node("div", undefined, "ed-actions");
    eraseActions.append(cancelErase, confirmErase);
    erasePanel.append(eraseActions);
    privacy.append(erase, erasePanel);
    const technicalHelp = detail("Hilfe für die Person, die die App einrichtet");
    technicalHelp.append(node("p", "Diese Ansicht gehört zur lokal gestarteten App. Der offizielle API-Zugang muss zuvor eingerichtet und für die benötigten Zählpunkte freigegeben sein. Die Beispielansicht funktioniert ohne diesen Zugang."), node("p", "Die lokale Anwendung ist noch kein eigenständig installierbares Android-Programm. Hinweise zum Starten und zum unterstützten Betrieb stehen in der Projektanleitung. Trage Zugangsdaten ausschließlich in deine vertrauenswürdig gestartete lokale Anwendung ein.", "ed-note"));
    toolsCard.append(delayHelp, privacy, technicalHelp);
    root.append(header, steps, feedback, retry, setup, meterCard, source, dashboard, toolsCard, node("p", "Privater Open-Source-Prototyp · Wiener Netze · Zeitangaben für Wien", "ed-footer"));
    container.replaceChildren(root);

    function setMessage(text, error = false) {
      message = text;
      isError = error;
      feedback.textContent = text;
      feedback.classList.toggle("ed-error", error);
    }

    function paint() {
      if (!active) return;
      expirePersonalState();
      lastPaintYesterday = analysis.yesterday();
      const connected = Boolean(state.connected);
      const ready = connected && Boolean(state.selectedMeterId);
      const showDay = demo || ready;
      const step = showDay ? 2 : connected ? 1 : 0;
      stepItems.forEach((element, index) => {
        element.classList.toggle("ed-done", index < step);
        if (index === step) element.setAttribute("aria-current", "step");
        else element.removeAttribute("aria-current");
      });
      root.classList.toggle("ed-loading", busy);
      root.setAttribute("aria-busy", String(busy));
      controls.forEach(control => {control.disabled = busy;});
      setup.hidden = demo || connected;
      meterCard.hidden = demo || !connected || ready;
      source.hidden = !showDay;
      dashboard.hidden = !showDay;
      source.classList.toggle("ed-demo", demo);
      sourceTitle.textContent = demo ? "Beispiel – keine echten Verbrauchsdaten" : "Deine Verbindung zu Wiener Netze";
      sourceText.textContent = demo ? "Alle Zahlen sind erfunden. Es wird kein Zähler verbunden und es findet keine Abfrage bei Wiener Netze statt." : "Zeitversetzte Viertelstundenwerte. Der angezeigte Messtag steht direkt beim Verbrauch.";
      sourceActions.hidden = !demo;
      leaveExample.textContent = connected ? "Zu meinen Daten zurück" : "Zur Einrichtung";
      erase.hidden = !connected || demo || eraseOpen;
      erasePanel.hidden = !connected || demo || !eraseOpen;
      retry.hidden = busy || demo || !isError;
      setMessage(message, isError);

      if (connected && !ready) {
        const meters = Array.isArray(state.meters) ? state.meters : [];
        const previous = meterSelect.value;
        meterSelect.replaceChildren(...meters.map(meter => {
          const option = node("option", meter.label && meter.label !== meter.id ? meter.label + " · " + meter.id : meter.id);
          option.value = meter.id;
          return option;
        }));
        if (meters.some(meter => meter.id === previous)) meterSelect.value = previous;
        noMeters.hidden = meters.length > 0;
        meterField.hidden = !meters.length;
        useMeter.hidden = !meters.length;
      }
      if (!connected) meterSelect.replaceChildren();
      if (!showDay) {
        measurementDate.textContent = "";
        meterNote.textContent = "";
        total.textContent = "";
        coverage.textContent = "";
        retrieved.textContent = "";
        schedule.textContent = "";
        graph.replaceChildren();
        tableBody.replaceChildren();
        hints.replaceChildren();
        priceCost.textContent = "Ohne Preisangabe wird keine Kostenschätzung angezeigt.";
        return;
      }
      const day = demo ? exampleDay : state.day;
      if (!demo && typeof getSettings === "function") {
        const settings = getSettings();
        realPrice = settings.priceCt === null ? "" : String(settings.priceCt);
        priceInvalid = false;
      }
      priceDetails.hidden = !demo && typeof getSettings === "function";
      const hintsEnabled = demo || typeof getSettings !== "function" || getSettings().agentEnabled !== false;
      agent.hidden = !hintsEnabled;
      const priceText = demo ? examplePrice : realPrice;
      const priceCt = priceText !== "" && !priceInvalid ? Number(priceText) : null;
      const summary = day ? analysis.summarize(day, priceCt) : null;
      const hasData = Boolean(summary && summary.receivedIntervals > 0);
      const date = day?.date || analysis.yesterday();
      const olderDay = !demo && Boolean(day) && date !== analysis.yesterday();
      if (olderDay) {
        sourceTitle.textContent = "Ältere Werte – gestern noch nicht geladen";
        sourceText.textContent = "Die Werte stammen vom " + dateLabel(date) + ". Für den aktuellen Vortag liegen in dieser Ansicht noch keine neuen Daten vor.";
      }
      measurementDate.textContent = "Messtag: " + dateLabel(date);
      meterNote.textContent = demo ? "Erfundener Beispielhaushalt" : "Zählpunkt: " + state.selectedMeterId;
      totalLabel.textContent = summary?.complete ? "Verbrauch an diesem Tag" : "Bisher gemeldeter Verbrauch";
      total.textContent = hasData ? numbers.format(summary.totalKwh) + " kWh" : "Noch keine Werte";
      total.classList.toggle("ed-no-total", !hasData);
      coverage.textContent = summary ? summary.receivedIntervals + " von " + summary.expectedIntervals + " Viertelstunden vorhanden" : "Es wurden noch keine Viertelstunden abgerufen.";
      qualityLabel.textContent=qualityText(summary);qualityLabel.setAttribute("data-quality",summary?.qualitySummary?.status||"empty");
      qualityNote.textContent=!hasData?"Noch ohne Messwerte.":!summary?.qualitySummary?.allMeasured?"Ersatzwerte können geschätzt oder verteilt sein. Vorläufige und unbestätigte Werte bleiben unsicher. Daraus werden keine sicheren Spitzen oder Nachtmuster abgeleitet.":summary.complete?"Auch gemessene Werte können vom Netzbetreiber berichtigt werden.":"Die vorhandenen Werte sind gemessen. Für Tagesmuster fehlen noch Viertelstunden.";
      agentQuality.textContent=qualityText(summary)+" "+qualityNote.textContent;
      dataNote.classList.toggle("ed-incomplete", Boolean(summary && !summary.complete));
      if (!summary) dataNote.textContent = "Der Zugang ist verbunden. Erst nach der Abfrage können hier echte Verbrauchswerte erscheinen.";
      else if (!summary.complete) dataNote.textContent = "Dieser Tag ist noch unvollständig. Fehlende Werte zählen nicht als 0. Die Summe kann sich noch ändern.";
      else dataNote.textContent = "Alle Viertelstunden dieses Tages sind vorhanden.";
      if (olderDay) dataNote.textContent += " Angezeigt wird der oben genannte Messtag; der aktuelle Vortag wurde noch nicht geladen.";
      empty.hidden = hasData;
      emptyHeading.textContent = summary ? "Noch keine Werte für diesen Tag" : "Bereit für die erste Abfrage";
      emptyText.textContent = summary ? "Das bedeutet nicht, dass du keinen Strom verbraucht hast. Wiener Netze liefert die Werte zeitversetzt. Sie können auch später als am Folgetag eintreffen." : "Tippe auf „Vortag aktualisieren“, um nach den Werten von gestern zu sehen.";
      graph.hidden = !hasData;
      tableDetails.hidden = !summary;
      if (summary) {
        drawGraph(summary);
        drawTable(summary);
      } else {
        graph.replaceChildren();
        tableBody.replaceChildren();
      }
      retrieved.textContent = demo ? "Beispieldaten · kein Abruf bei Wiener Netze" : state.lastSyncAt ? "Letzte Abfrage: " + timestamps.format(new Date(state.lastSyncAt)) + " Uhr" : "Letzte Abfrage: noch nicht erfolgt";
      schedule.textContent = demo ? "Die Hinweise werden aus diesen Beispieldaten auf deinem Gerät berechnet." : state.nextSyncAt && state.nextSyncAt > Date.now() ? "Nächste Abfrage frühestens: " + timestamps.format(new Date(state.nextSyncAt)) + " Uhr. Bei geöffneter Ansicht wird automatisch geprüft." : "Bei geöffneter Ansicht wird ungefähr stündlich erneut geprüft. Du kannst auch selbst aktualisieren.";
      refreshActions.hidden = demo;
      if (priceInvalid) priceCost.textContent = "Bitte gib einen Preis zwischen 0 und 1.000 Cent/kWh mit höchstens zwei Nachkommastellen ein.";
      else if (priceText === "") priceCost.textContent = "Ohne Preisangabe wird keine Kostenschätzung angezeigt.";
      else if (!hasData || summary.estimatedCostEur === null) priceCost.textContent = hasData?"Für diese Messwertqualität wird keine Kostenschätzung angezeigt.":"Für eine Kostenschätzung fehlen noch Verbrauchswerte.";
      else priceCost.textContent = "Geschätzter Energieanteil: " + euros.format(summary.estimatedCostEur) + (summary.complete ? " für diesen Tag." : " für die bisher vorhandenen Werte. Der Tag ist noch unvollständig.");
      const items = !hintsEnabled ? [] : hasData ? summary.insights : [{title: "Für Hinweise fehlen noch Messwerte", text: "Sobald Werte vorliegen, kann dein Energie-Agent den Verbrauch zusammenfassen. Fehlende Daten werden nicht geschätzt."}];
      hints.replaceChildren(...(Array.isArray(items) ? items : []).map(item => {
        const element = node("li");
        element.append(node("h3", item.title), node("p", item.text));
        return element;
      }));
    }

    function drawGraph(summary) {
      const slots = summary.slots || [];
      const age = analysis.daysAgo(summary.date);
      const periodLabel = age === 0 ? "Heute" : age === 1 ? "Vortag" : "Messtag";
      graph.setAttribute("data-measurement-period", age === 0 ? "today" : age === 1 ? "yesterday" : "other");
      const width = 640, height = 254, left = 50, top = 23, bottom = 216, right = 625;
      const scale = Math.max(.01, ...slots.filter(slot => Number.isFinite(slot.kwh)).map(slot => slot.kwh)) * 1.15;
      const barWidth = (right - left) / Math.max(1, slots.length);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-labelledby", "day-graph-title day-graph-description");
      function part(tag, attributes, text) {
        const result = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [name, value] of Object.entries(attributes)) result.setAttribute(name, String(value));
        if (text !== undefined) result.textContent = text;
        svg.append(result);
        return result;
      }
      part("title", {id: "day-graph-title"}, "Stromverbrauch je Viertelstunde am " + dateLabel(summary.date));
      part("desc", {id: "day-graph-description"}, "Balken zeigen Kilowattstunden. Markierungen unter der Grundlinie sind fehlende Werte. Die Zeitabstände bleiben erhalten. Alle Zahlen findest du in der Tabelle darunter.");
      for (let index = 0; index <= 2; index++) {
        const value = scale * index / 2;
        const y = bottom - (bottom - top) * index / 2;
        part("line", {x1: left, x2: right, y1: y, y2: y, class: index ? "ed-chart-grid" : "ed-chart-baseline"});
        part("text", {x: left - 8, y: y + 4, "text-anchor": "end", class: "ed-chart-label"}, numbers.format(value));
      }
      part("text", {x: left, y: 13, class: "ed-chart-label"}, "kWh");
      slots.forEach((slot, index) => {
        const missing = !Number.isFinite(slot.kwh);
        const barHeight = missing ? 4 : Math.max(1, slot.kwh / scale * (bottom - top));
        const rect = part("rect", {
          x: left + index * barWidth + .55,
          y: missing ? bottom + 3 : bottom - barHeight,
          width: Math.max(1, barWidth - 1.1),
          height: barHeight,
          rx: .7,
          class: missing ? "ed-chart-gap" : "ed-chart-bar"
        });
        const label = document.createElementNS("http://www.w3.org/2000/svg", "title");
        label.textContent = preciseTimes.format(new Date(slot.start)) + ": " + (missing ? "Wert fehlt" : numbers.format(slot.kwh) + " kWh");
        rect.append(label);
      });
      for (let index = 0; index <= 4; index++) {
        const slotIndex = Math.floor(slots.length * index / 4);
        const text = index === 4 ? "24:00" : slots[slotIndex] ? times.format(new Date(slots[slotIndex].start)) : "";
        part("text", {x: left + (right - left) * index / 4, y: 246, "text-anchor": index === 0 ? "start" : index === 4 ? "end" : "middle", class: "ed-chart-label"}, text);
      }
      const legend = node("div", undefined, "ed-graph-legend");
      for (const [text, missing] of [[periodLabel, false], ["Wert fehlt", true]]) {
        const label = node("span");
        const swatch = node("i", undefined, "ed-swatch" + (missing ? " ed-missing" : ""));
        swatch.setAttribute("aria-hidden", "true");
        label.append(swatch, node("span", text));
        legend.append(label);
      }
      graph.replaceChildren(node("figcaption", "So verteilt sich dein Verbrauch über den Tag"), svg, legend);
    }

    function drawTable(summary) {
      tableBody.replaceChildren(...summary.slots.map(slot => {
        const row = node("tr", undefined, Number.isFinite(slot.kwh) ? "" : "ed-missing-row");
        row.append(node("td", preciseTimes.format(new Date(slot.start))), node("td", Number.isFinite(slot.kwh) ? numbers.format(slot.kwh) + " kWh" : "Wert fehlt"),node("td",Number.isFinite(slot.kwh)?qualityNames[slot.quality]||"Unbestätigt":"Fehlt"));
        return row;
      }));
    }

    function enterDemo() {
      if (busy) return;
      demo = true;
      exampleDay = analysis.example();
      examplePrice = "";
      priceInput.value = "";
      priceInvalid = false;
      priceInput.removeAttribute("aria-invalid");
      eraseOpen = false;
      for (const input of Object.values(inputs)) input.value = "";
      setMessage("Du siehst jetzt ein Beispiel mit erfundenen Werten.");
      paint();
      consumptionTitle.focus();
    }

    async function run(work, progress, success, focus) {
      if (busy || !active) return;
      const id = ++requestId;
      busy = true;
      setMessage(progress);
      paint();
      try {
        await work(next => {
          if (active && id === requestId) {
            acceptSnapshot(next);
          }
        });
        if (active && id === requestId) setMessage(success);
      } catch (error) {
        if (active && id === requestId) {
          if (error?.code === "session-required") clearPersonalState();
          else if (state.connected && lastAttemptAt && ["provider-unavailable", "provider-rate-limit", "try-later", "unexpected-response", "network"].includes(error?.code)) {
            state.nextSyncAt = Math.max(state.nextSyncAt || 0, lastAttemptAt + hour);
            if (error.code !== "network") {
              try {
                const next = await client.session();
                if (!active || id !== requestId) return;
                acceptSnapshot(next);
              } catch (sessionError) {
                if (!active || id !== requestId) return;
                if (sessionError?.code === "session-required") clearPersonalState();
              }
            }
          }
          setMessage(errorText(error), true);
        }
      } finally {
        if (active && id === requestId) {
          busy = false;
          paint();
          if (!isError) focus?.focus();
        }
      }
    }

    async function connectAccess(credentials) {
      await run(async update => {
        const next = await client.connect(credentials);
        credentials.clientSecret = "";
        credentials.apiKey = "";
        credentials.clientId = "";
        update(next);
        if (next.connected && next.selectedMeterId) {
          lastAttemptAt = Date.now();
          update(await client.sync());
        }
      }, "Der API-Zugang wird geprüft. Anschließend werden die verfügbaren Werte gesucht …", "Der Zugang wurde geprüft. Du siehst unten den Stand der verfügbaren Daten.", consumptionTitle);
      credentials.clientSecret = "";
      credentials.apiKey = "";
      credentials.clientId = "";
      if (state.connected && !state.selectedMeterId) {
        setMessage("Der Zugang ist verbunden. Wähle jetzt deinen Zählpunkt aus.");
        meterHeading.focus();
      }
    }

    async function selectMeter(meterId) {
      await run(async update => {
        update(await client.select(meterId));
        lastAttemptAt = Date.now();
        update(await client.sync());
      }, "Der Zählpunkt wird ausgewählt und der Vortag abgefragt …", "Die Abfrage ist abgeschlossen. Unten siehst du, welche Viertelstunden bereits verfügbar sind.", consumptionTitle);
    }

    async function sync(automatic) {
      if (!active || busy || demo || !state.connected || !state.selectedMeterId) return;
      if (state.nextSyncAt && state.nextSyncAt > Date.now()) {
        if (!automatic) setMessage("Die nächste Abfrage ist frühestens am " + timestamps.format(new Date(state.nextSyncAt)) + " Uhr möglich. Die vorhandenen Werte bleiben sichtbar.");
        return;
      }
      if (automatic && Date.now() - lastAttemptAt < hour) return;
      lastAttemptAt = Date.now();
      await run(async update => update(await client.sync()), "Die verfügbaren Viertelstunden des Vortags werden abgefragt …", "Die Abfrage ist abgeschlossen. Fehlende Werte werden nach ihrer Bereitstellung bei einer späteren Abfrage ergänzt.");
    }

    async function loadSession() {
      if (!active || busy) return;
      const id = ++requestId;
      if (!demo) setMessage("Die lokale Sitzung wird geprüft …");
      try {
        const next = await client.session();
        if (!active || id !== requestId) return;
        acceptSnapshot(next);
        if (!demo) setMessage(next.connected ? "Deine vorhandene Verbindung wurde geladen." : "Du kannst zuerst das Beispiel ansehen oder deinen API-Zugang einrichten.");
        paint();
        if (!demo && next.connected && next.selectedMeterId) void sync(true);
      } catch (error) {
        if (!active || id !== requestId) return;
        if (error?.code === "session-required") {
          clearPersonalState();
          if (!demo) setMessage("Du kannst zuerst das Beispiel ansehen oder deinen API-Zugang einrichten.");
        } else if (!demo) setMessage(errorText(error), true);
        paint();
      }
    }

    async function disconnect() {
      await run(async update => {
        update(await client.disconnect());
        eraseOpen = false;
        exampleDay = null;
        realPrice = "";
        examplePrice = "";
        priceInput.value = "";
        priceInvalid = false;
        lastAttemptAt = 0;
        for (const input of Object.values(inputs)) input.value = "";
      }, "Die Verbindung wird beendet und die Daten werden aus der lokalen Sitzung entfernt …", "Die Verbindung ist beendet. Die Daten dieser lokalen Sitzung wurden entfernt.", setupTitle);
    }

    function clearPersonalState() {
      state = emptyState();
      realPrice = "";
      eraseOpen = false;
      for (const input of Object.values(inputs)) input.value = "";
      if (!demo) {
        priceInput.value = "";
        priceInvalid = false;
        priceInput.removeAttribute("aria-invalid");
      }
    }

    function acceptSnapshot(next) {
      if (!next.connected) clearPersonalState();
      state = next;
      stateHeldAt = Date.now();
    }

    function expirePersonalState() {
      const oldest = state.day?.end ?? state.lastSyncAt ?? stateHeldAt;
      const sessionExpired = Number.isFinite(state.sessionExpiresAt) && state.sessionExpiresAt <= Date.now();
      if (!state.connected || (!sessionExpired && Date.now() - oldest < retention)) return false;
      clearPersonalState();
      if (!demo) setMessage("Die Aufbewahrungsfrist ist abgelaufen. Die persönlichen Daten wurden aus dieser Ansicht entfernt. Verbinde deinen Zugang erneut.");
      return true;
    }

    function maintainLocalState() {
      if (!active) return;
      if (expirePersonalState() || lastPaintYesterday !== analysis.yesterday()) paint();
    }

    function onVisibilityChange() {
      maintainLocalState();
      if (document.visibilityState === "visible") void sync(true);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    const interval = setInterval(() => {
      maintainLocalState();
      if (document.visibilityState === "visible") void sync(true);
    }, 60 * 1000);
    paint();
    void loadSession();
    return {
      destroy() {
        active = false;
        requestId++;
        clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        for (const input of Object.values(inputs)) input.value = "";
        state = emptyState();
        realPrice = "";
        examplePrice = "";
        priceInput.value = "";
        exampleDay = null;
        root.remove();
      }
    };
  }
  globalThis.EnergyDayView = Object.freeze({mount});
})();
