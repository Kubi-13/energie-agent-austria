/* Local consumption overview. Opening the provider portal never grants app access. */
(() => {
  "use strict";
  const number = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const money = new Intl.NumberFormat("de-AT", {style: "currency", currency: "EUR"});
  const dates = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", dateStyle: "long"});
  const dateTimes = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", dateStyle: "short", timeStyle: "short"});
  const clock = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});
  const detailedClock = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset"});
  const portalUrl = "https://smartmeter-web.wienernetze.at/";
  const navigationSpaces = new Map();
  let originalNavigationSpace = "", originalNavigationPriority = "", appliedNavigationSpace = "";
  const empty = () => ({source: "local", demo: false, days: [], selectedDay: null, summary: null, settings: {retentionDays: 30, priceCt: null, agentEnabled: true}, contract: {}, remembered: false, storageStatus: "memory", connection: {status: "not-connected", canReadMeasurements: false}});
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
  function navigationIcon(name) {
    const paths = {
      overview: ["M3 11 12 3l9 8", "M5 10v11h14V10", "M9 21v-7h6v7"],
      contract: ["M6 3h8l4 4v14H6Z", "M14 3v5h4", "M9 12h6M9 16h6"],
      agent: ["m13 2-8 12h6l-1 8 9-13h-7Z"],
      data: ["M4 6h16M4 12h16M4 18h16", "M8 3v6M16 9v6M10 15v6"]
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [key, value] of Object.entries({viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", class: "el-nav-icon", "aria-hidden": "true", focusable: "false"})) svg.setAttribute(key, value);
    for (const value of paths[name]) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", value);
      svg.append(path);
    }
    return svg;
  }
  function dateLabel(date) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? dates.format(new Date(date + "T12:00:00Z")) : "Noch kein Messtag";
  }
  function messageFor(error) {
    const messages = {
      "storage-unavailable": "Speichern oder Löschen im Browser ist gerade nicht möglich. Vorhandene Daten wurden nicht überschrieben.",
      "invalid-settings": "Bitte prüfe den Strompreis. Er darf zwischen 0 und 1.000 Cent/kWh liegen. Du kannst das Feld auch leer lassen.",
      "invalid-price": "Bitte prüfe den Strompreis. Er darf zwischen 0 und 1.000 Cent/kWh liegen. Du kannst das Feld auch leer lassen.",
      "day-not-found": "Dieser Messtag ist nicht mehr in der lokalen Historie vorhanden.",
      "demo-active": "Du siehst gerade ein Beispiel. Kehre zuerst zur lokalen Übersicht zurück.",
      "invalid-data": "Die lokalen Daten konnten nicht sicher gelesen werden. Es werden daraus keine Verbrauchswerte angezeigt.",
      "session-required": "Der Lesezugang ist abgelaufen. Verbinde ihn unter „Daten & Verbindung“ erneut. Deine gespeicherten Werte bleiben verfügbar.",
      "household-mismatch": "Die gelieferten Werte gehören zu einem anderen Zählpunkt. Sie wurden nicht mit deiner lokalen Historie vermischt.",
      "source-unavailable": "Die Datenquelle ist gerade nicht erreichbar. Bereits gespeicherte Werte bleiben verfügbar.",
      "provider-unavailable": "Wiener Netze ist gerade nicht erreichbar. Bereits gespeicherte Werte bleiben verfügbar.",
      "provider-rate-limit": "Wiener Netze erlaubt gerade keine weitere Abfrage. Bitte beachte die Zeit für den nächsten Abruf. Bereits gespeicherte Werte bleiben verfügbar.",
      "try-later": "Die nächste Abfrage ist noch nicht möglich. Bitte beachte die angezeigte Freigabezeit.",
      "network": "Die Verbindung ist unterbrochen oder die lokale Anwendung nicht erreichbar. Bereits gespeicherte Werte bleiben verfügbar.",
      "unexpected-response": "Die Antwort konnte nicht sicher gelesen werden. Daraus wurden keine neuen Verbrauchswerte übernommen.",
      "request-cancelled": "Die Abfrage wurde abgebrochen. Bereits gespeicherte Werte bleiben verfügbar.",
      "integration-disposed": "Diese Verbindung wurde beendet. Öffne die lokale Übersicht erneut.",
      "deletion-incomplete": "Die Löschung konnte nicht vollständig abgeschlossen werden. Lokale Daten oder eine in dieser Sitzung bekannte API-Verbindung können noch vorhanden sein. Bitte versuche es erneut; eine vollständige Löschung wurde nicht bestätigt.",
      "select-meter": "Bitte wähle unter „Daten & Verbindung“ zuerst deinen Zählpunkt aus.",
      "authorization-required": "Für diesen Lesezugang fehlt die Freigabe. Bereits gespeicherte Werte bleiben verfügbar."
    };
    return messages[error?.code] || "Dieser Schritt konnte nicht abgeschlossen werden. Bitte versuche es erneut. Bereits gespeicherte Werte bleiben verfügbar.";
  }

  function mount(container, {service, onApi, platform} = {}) {
    if (!container || !service || typeof service.load !== "function" || typeof service.example !== "function") throw new Error("Der lokale Verbrauchsdienst fehlt.");
    const isAndroid = platform?.kind === "android";
    const exportAvailable = platform?.exportAvailable === true || (!isAndroid && platform?.exportAvailable !== false);
    const nativeConnectionNote = "Automatischer Wiener-Netze-Abruf ist in dieser Android-Testversion noch nicht verbunden.";
    const storageUnavailable = isAndroid ? "Speichern oder Löschen im App-Speicher ist gerade nicht möglich. Vorhandene Daten wurden nicht überschrieben." : messageFor({code: "storage-unavailable"});
    const viewMessage = failure => failure?.code === "storage-unavailable" ? storageUnavailable : messageFor(failure);
    let active = true, busy = false, generation = 0;
    let state = empty();
    let eraseOpen = false;
    let settingsDirty = false;
    let contractDirty = false;
    let currentTab = "overview";
    let lastConnectionWarning = "";
    let message = "Die lokale Übersicht wird geöffnet …";
    let error = false;
    const controls = [];
    const downloads = new Set();
    const root = node("section", undefined, "ed-app el-app");
    const header = node("header", undefined, "el-header");
    const headerTop = node("div", undefined, "el-header-top");
    const brand = node("div", undefined, "el-brand-block");
    brand.append(node("strong", "Energie Agent Austria", "el-wordmark"), node("span", "Österreich · Lokal", "el-region"));
    const sourcePill = node("span", "Lokal", "el-header-pill");
    sourcePill.id = "local-source-pill";
    headerTop.append(brand, sourcePill);
    const title = node("h1", "Übersicht", "el-page-title");
    title.id = "local-page-title";
    title.tabIndex = -1;
    header.append(headerTop, title);
    const feedback = node("p", undefined, "ed-status el-feedback");
    feedback.id = "local-status";
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    const navigation = node("nav", undefined, "el-navigation");
    navigation.id = "local-navigation";
    navigation.setAttribute("aria-label", "Bereiche der App");
    const panels = {};
    const tabButtons = {};
    const tabLabelsToMeasure = [];
    const tabLabels = {overview: "Übersicht", contract: "Vertrag", agent: "Agent", data: "Daten & Verbindung"};
    for (const [id, label] of Object.entries(tabLabels)) {
      const tab = button(undefined, () => navigateTo(id));
      tab.id = "local-tab-" + id;
      tab.setAttribute("aria-controls", "local-panel-" + id);
      tab.setAttribute("aria-label", label);
      const tabLabel = node("span", id === "data" ? "Daten" : label, "el-nav-label");
      tabLabelsToMeasure.push(tabLabel);
      tab.append(navigationIcon(id), tabLabel);
      const panel = node("section");
      panel.id = "local-panel-" + id;
      panel.tabIndex = -1;
      panel.setAttribute("aria-label", label);
      panels[id] = panel;
      tabButtons[id] = tab;
      controls.push(tab);
      navigation.append(tab);
    }

    const welcome = node("section", undefined, "ed-card el-welcome-card");
    welcome.id = "local-welcome";
    const welcomeText = node("p");
    welcomeText.id = "local-welcome-text";
    welcome.append(node("h2", "Deine Verbindung"), welcomeText);
    const portal = node("a", "Mein Wiener-Netze-Webportal öffnen", "ed-button ed-primary");
    portal.id = "local-portal";
    portal.href = portalUrl;
    portal.target = isAndroid ? "_self" : "_blank";
    portal.rel = "noopener noreferrer";
    const tryExample = button("Mit Beispiel ausprobieren", () => {void change(() => service.example(), "Das Beispiel wird geöffnet …", "Du siehst erfundene Beispielwerte. Deine eigene Historie bleibt getrennt.", reportTitle, "all");});
    tryExample.id = "local-example";
    controls.push(tryExample);
    const syncButton = button("Vortag aktualisieren", () => {void sync();}, true);
    syncButton.id = "local-sync";
    controls.push(syncButton);
    const checkConnection = button("Verbindungsmöglichkeiten prüfen", () => {
      if (!active || busy) return;
      navigateTo("data");
      meterGuideTitle.focus({preventScroll: true});
      meterGuideTitle.scrollIntoView({block: "start", behavior: "instant"});
    });
    checkConnection.id = "local-check-connection";
    controls.push(checkConnection);
    const welcomeActions = node("div", undefined, "ed-actions");
    welcomeActions.append(checkConnection, syncButton, portal, tryExample);
    const syncNote = node("p", undefined, "ed-note el-sync-note");
    syncNote.id = "local-sync-note";
    syncButton.setAttribute("aria-describedby", syncNote.id);
    const portalHelp = detail("Webportal und App-Verbindung");
    portalHelp.append(node("p", isAndroid ? "Das Portal öffnet im Browser deines Android-Geräts. Eine Anmeldung dort verbindet diese App noch nicht. Dein Portal-Passwort bleibt im Portal." : "Das Portal öffnet in einem neuen Browserfenster. Eine Anmeldung dort verbindet diese App noch nicht. Dein Portal-Passwort bleibt im Portal.", "ed-note"));
    welcome.append(welcomeActions, syncNote, portalHelp);

    const source = node("section", undefined, "ed-source el-source-pending el-source-compact");
    const sourceDetails = node("details", undefined, "el-source-details");
    const sourceSummary = node("summary", undefined, "el-source-summary");
    const sourceTitle = node("strong");
    sourceTitle.id = "local-source";
    const sourceDot = node("span", undefined, "el-source-dot");
    sourceDot.setAttribute("aria-hidden", "true");
    const sourceLabel = node("span", undefined, "el-source-label");
    sourceLabel.append(sourceDot, sourceTitle);
    sourceSummary.append(sourceLabel, node("span", "Details", "el-source-more"));
    const sourceBody = node("div", undefined, "el-source-body");
    const sourceText = node("p");
    const lastRetrieval = node("p", undefined, "ed-note");
    lastRetrieval.id = "local-last-retrieval";
    const latestMeasurement = node("p", undefined, "ed-note");
    latestMeasurement.id = "local-latest-measurement";
    const nextRetrieval = node("p", undefined, "ed-note");
    nextRetrieval.id = "local-next-retrieval";
    const leaveExample = button("Zur lokalen Übersicht", () => {currentTab = "overview";void change(() => service.leaveExample(), "Deine lokale Übersicht wird geladen …", "Du siehst wieder deine eigene lokale Übersicht.", title, "all");});
    leaveExample.id = "local-leave-example";
    controls.push(leaveExample);
    const exampleActions = node("div", undefined, "ed-actions el-source-actions");
    exampleActions.append(leaveExample);
    sourceBody.append(sourceText, lastRetrieval, latestMeasurement, nextRetrieval);
    sourceDetails.append(sourceSummary, sourceBody);
    source.append(sourceDetails, exampleActions);

    const emptyCard = node("section", undefined, "ed-card el-empty-hero");
    emptyCard.id = "local-empty";
    const emptyImage = node("img", undefined, "el-empty-visual");
    emptyImage.src = "local-home.svg";
    emptyImage.alt = "";
    emptyImage.width = 320;
    emptyImage.height = 210;
    emptyImage.setAttribute("aria-hidden", "true");
    const emptyValue = node("strong", undefined, "el-empty-value");
    emptyValue.append(node("span", "--"), node("span", " kWh", "el-unit"));
    const emptyText = node("p");
    emptyCard.append(node("span", "Dein Zuhause", "ed-agent-label"), emptyImage, emptyValue, node("h2", "Noch keine Messwerte"), emptyText);

    const report = node("div");
    report.hidden = true;
    const consumption = node("section", undefined, "ed-card el-consumption");
    const reportHeading = node("div", undefined, "el-consumption-heading");
    const reportTitle = node("h2", "Stromverbrauch");
    reportTitle.tabIndex = -1;
    const reportDate = node("p", undefined, "ed-measurement-date");
    reportDate.id = "local-measurement-date";
    const dayField = node("div", undefined, "ed-field");
    const dayLabel = node("label", "Messtag auswählen");
    const daySelect = node("select", undefined, "ed-input");
    daySelect.id = "local-day";
    dayLabel.htmlFor = daySelect.id;
    daySelect.addEventListener("change", () => {if (daySelect.value) void change(() => service.selectDay(daySelect.value), "Der Messtag wird angezeigt …", "Der ausgewählte Messtag wird angezeigt.");});
    controls.push(daySelect);
    dayField.append(dayLabel, daySelect);
    const metricLabel = node("span", undefined, "ed-metric-label");
    const total = node("strong", undefined, "ed-total");
    total.id = "local-total";
    const coverage = node("span", undefined, "ed-coverage");
    coverage.id = "local-coverage";
    const dataNote = node("p", undefined, "ed-data-note");
    const graph = node("figure", undefined, "ed-graph");
    const cost = node("p", undefined, "ed-note el-cost");
    cost.id = "local-cost";
    const costDetails = detail("Zur Kostenschätzung");
    const costExplanation = node("p", undefined, "ed-note");
    costExplanation.id = "local-cost-explanation";
    cost.setAttribute("aria-describedby", costExplanation.id);
    costDetails.append(costExplanation);
    const tableDetails = detail("Alle Viertelstunden ansehen");
    const tableWrap = node("div", undefined, "ed-table-wrap");
    tableWrap.tabIndex = 0;
    tableWrap.setAttribute("role", "region");
    tableWrap.setAttribute("aria-label", "Tabelle mit Verbrauch je Viertelstunde");
    const table = node("table", undefined, "ed-table");
    table.append(node("caption", "Zeiten in Wien. Fehlende Werte werden nicht als 0 gezählt."));
    const tableHead = node("thead");
    const headerRow = node("tr");
    for (const text of ["Beginn", "Verbrauch"]) {
      const cell = node("th", text); cell.scope = "col"; headerRow.append(cell);
    }
    tableHead.append(headerRow);
    const tableBody = node("tbody");
    table.append(tableHead, tableBody);
    tableWrap.append(table);
    tableDetails.append(tableWrap);
    reportHeading.append(reportTitle, reportDate);
    consumption.append(reportHeading, dayField, metricLabel, total, cost, graph, coverage, dataNote, costDetails, tableDetails);
    const showHints = button("Hinweise des Agenten ansehen", () => navigateTo("agent"));
    showHints.id = "local-show-agent";
    controls.push(showHints);
    const reportActions = node("div", undefined, "ed-actions");
    reportActions.append(showHints);
    consumption.append(reportActions);
    const agent = node("section", undefined, "ed-card ed-agent");
    agent.append(node("span", "Auswertung auf diesem Gerät", "ed-agent-label"), node("h2", "Energie Agent Austria"), node("p", "Er erklärt deine Messwerte und vergleicht passende Tage mit der Vorwoche. Alles wird auf diesem Gerät berechnet; dafür werden keine Daten an einen KI-Dienst gesendet.", "ed-note"));
    const agentLabel = node("label", undefined, "el-check");
    const agentToggle = node("input");
    agentToggle.type = "checkbox";
    agentToggle.id = "local-agent-enabled";
    agentLabel.append(agentToggle, node("span", "Lokalen Energie-Agenten einschalten"));
    agentToggle.addEventListener("change", () => {
      const agentEnabled = agentToggle.checked;
      void change(() => service.saveSettings({agentEnabled}), "Die Einstellung für den Agenten wird geändert …", agentEnabled ? "Der lokale Energie-Agent ist eingeschaltet." : "Der lokale Energie-Agent ist ausgeschaltet. Es werden keine Hinweise angezeigt.");
    });
    controls.push(agentToggle);
    const agentStatus = node("p", undefined, "ed-note");
    agentStatus.id = "local-agent-status";
    const hints = node("ul", undefined, "ed-hints");
    hints.id = "local-insights";
    agent.append(agentLabel, agentStatus, hints);
    const externalAgent = node("section", undefined, "ed-card");
    externalAgent.append(node("h2", "Externer Agent – für später"), node("p", "Ein externer KI-Dienst ist derzeit nicht verbunden. Diese Funktion ist noch nicht verfügbar. Deine Daten werden nicht an einen solchen Dienst gesendet."));
    const externalButton = button("Externer Agent noch nicht verfügbar", () => {});
    externalButton.id = "local-external-agent";
    externalButton.disabled = true;
    externalAgent.append(externalButton);
    panels.agent.append(agent, externalAgent);
    report.append(consumption);

    const contractCard = node("section", undefined, "ed-card");
    contractCard.append(node("h2", "Mein Stromvertrag"), node("p", "Hier kannst du deinen Anbieter, Tarif und Netzbetreiber für deine eigene Übersicht eintragen. Alle Angaben sind freiwillig. Es wird kein Vertrag abgeschlossen oder geändert.", "ed-note"));
    const contractDemo = node("p", "Du siehst ein Beispiel. Dein eigener Vertrag bleibt dabei ausgeblendet. Kehre zur lokalen Übersicht zurück, um Vertragsdaten einzutragen.", "el-storage-status");
    contractDemo.id = "local-contract-demo";
    const contractForm = node("form");
    contractForm.id = "local-contract-form";
    contractForm.autocomplete = "off";
    const contractInputs = {};
    const contractFields = node("div", undefined, "el-contract-grid");
    for (const [name, labelText, type] of [["supplier", "Stromanbieter / Firma", "text"], ["tariff", "Tarifname", "text"], ["networkOperator", "Netzbetreiber", "text"], ["contractNumber", "Vertragsnummer (freiwillig)", "text"], ["validFrom", "Vertragsbeginn (freiwillig)", "date"], ["validUntil", "Vertragsende (freiwillig)", "date"]]) {
      const field = node("div", undefined, "ed-field");
      const label = node("label", labelText);
      const input = node("input", undefined, "ed-input");
      input.id = "local-contract-" + name;
      input.type = type;
      input.autocomplete = "off";
      input.maxLength = 256;
      label.htmlFor = input.id;
      input.addEventListener("input", () => {contractDirty = true;contractFeedback.textContent = "";});
      contractInputs[name] = input;
      controls.push(input);
      field.append(label, input);
      contractFields.append(field);
    }
    const saveContract = node("button", "Vertragsdaten übernehmen", "ed-button ed-primary");
    saveContract.type = "submit";
    saveContract.id = "local-save-contract";
    controls.push(saveContract);
    const contractFeedback = node("p", undefined, "ed-status el-feedback el-inline-feedback");
    contractFeedback.id = "local-contract-status";
    contractForm.append(contractFields, node("p", "Du kannst die Vertragsnummer frei lassen. Diese Angaben bleiben lokal; dauerhaft gespeichert werden sie nur mit „Auf diesem Gerät merken“ im Bereich „Daten & Verbindung“.", "ed-note"), saveContract, contractFeedback);
    contractForm.addEventListener("submit", event => {
      event.preventDefault();
      if (busy || state.source === "demo" || state.demo || !contractForm.reportValidity()) return;
      const fields = Object.fromEntries(Object.entries(contractInputs).map(([name, input]) => [name, input.value.trim()]));
      void change(() => service.saveContract(fields), "Die Vertragsdaten werden übernommen …", "Die Vertragsdaten wurden in deine lokale Übersicht übernommen.", undefined, "contract", contractFeedback);
    });
    contractCard.append(contractDemo, contractForm);
    panels.contract.append(contractCard);

    // This guide is an offline explanation, never a connection or a contract edit.
    const meterCatalog = globalThis.EnergyMeterCatalog;
    let guideAvailable = false, guideOperator = "unknown", guideModel = "unknown", guideQuery = "", guideRegion = "all";
    let guideButtons = [], guideLinks = [];
    const meterGuide = node("section", undefined, "ed-card el-meter-guide");
    meterGuide.id = "local-meter-guide";
    const meterGuideTitle = node("h2", "Deinen Zähler verbinden");
    meterGuideTitle.id = "local-meter-guide-title";
    meterGuideTitle.tabIndex = -1;
    meterGuide.setAttribute("aria-labelledby", meterGuideTitle.id);
    const guideNote = node("p", "Diese Auswahl zeigt Verbindungsmöglichkeiten. Sie verbindet noch keinen Zähler und ändert deine Vertragsdaten nicht.", "ed-note");
    guideNote.id = "local-meter-guide-note";
    const guideSearch = detail("Netzbetreiber finden");
    guideSearch.id = "local-meter-search-help";
    const searchFields = node("div", undefined, "el-contract-grid");
    const searchField = node("div", undefined, "ed-field");
    const searchLabel = node("label", "Name auf deiner Rechnung (freiwillig)");
    const searchInput = node("input", undefined, "ed-input");
    searchInput.id = "local-meter-search";
    searchInput.type = "search";
    searchInput.maxLength = 80;
    searchInput.autocomplete = "off";
    searchInput.spellcheck = false;
    searchLabel.htmlFor = searchInput.id;
    searchField.append(searchLabel, searchInput);
    const regionField = node("div", undefined, "ed-field");
    const regionLabel = node("label", "Bundesland (freiwillig)");
    const regionSelect = node("select", undefined, "ed-input");
    regionSelect.id = "local-meter-region";
    regionLabel.htmlFor = regionSelect.id;
    regionField.append(regionLabel, regionSelect);
    searchFields.append(searchField, regionField);
    const searchNote = node("p", "Der Name grenzt die Liste ein. Das Bundesland ordnet bekannte Betreiber nach vorne; andere bleiben auswählbar. Gerade in Grenzgebieten kann dein Betreiber aus einer anderen Region kommen. Diese Suche bleibt nur in dieser Ansicht auf deinem Gerät.", "ed-note");
    searchNote.id = "local-meter-search-note";
    searchInput.setAttribute("aria-describedby", searchNote.id);
    regionSelect.setAttribute("aria-describedby", searchNote.id);
    const searchStatus = node("p", undefined, "ed-note");
    searchStatus.id = "local-meter-search-status";
    searchStatus.setAttribute("role", "status");
    searchStatus.setAttribute("aria-live", "polite");
    searchStatus.setAttribute("aria-atomic", "true");
    guideSearch.append(searchFields, searchNote, searchStatus);
    const guideFields = node("div", undefined, "el-contract-grid");
    const operatorField = node("div", undefined, "ed-field");
    const operatorLabel = node("label", "Dein Netzbetreiber");
    const operatorSelect = node("select", undefined, "ed-input");
    operatorSelect.id = "local-meter-operator";
    operatorLabel.htmlFor = operatorSelect.id;
    operatorSelect.setAttribute("aria-describedby", guideNote.id);
    operatorField.append(operatorLabel, operatorSelect, node("p", "Der Netzbetreiber steht auf deiner Stromrechnung. Er kann eine andere Firma als dein Stromanbieter sein.", "ed-note"));
    const modelField = node("div", undefined, "ed-field");
    const modelLabel = node("label", "Dein Zählermodell (freiwillig)");
    const modelSelect = node("select", undefined, "ed-input");
    modelSelect.id = "local-meter-model";
    modelLabel.htmlFor = modelSelect.id;
    modelField.append(modelLabel, modelSelect, node("p", "Wenn du das Modell nicht kennst, lass „Modell weiß ich nicht“ ausgewählt. Du musst dafür nicht zum Zähler gehen.", "ed-note"));
    guideFields.append(operatorField, modelField);
    const guideSummary = node("p");
    guideSummary.id = "local-meter-summary";
    guideSummary.setAttribute("role", "status");
    guideSummary.setAttribute("aria-live", "polite");
    guideSummary.setAttribute("aria-atomic", "true");
    const guideModelNote = node("p", undefined, "ed-note");
    guideModelNote.id = "local-meter-model-note";
    const guideRoutes = node("ul", undefined, "el-connection-routes");
    guideRoutes.id = "local-meter-routes";
    const guideVerified = node("p", undefined, "ed-note");
    guideVerified.id = "local-meter-verified";
    meterGuide.append(meterGuideTitle, guideNote, guideSearch, guideFields, guideSummary, guideModelNote, guideRoutes, guideVerified);

    function fillGuideSelect(select, choices, value, fallback = "unknown") {
      if (!Array.isArray(choices) || !choices.length || choices.length > 250 ||
          !choices.some(choice => choice?.id === fallback) ||
          choices.some(choice => typeof choice?.id !== "string" || typeof choice?.label !== "string")) throw new Error("catalog-unavailable");
      select.replaceChildren(...choices.map(choice => {const option = node("option", choice.label);option.value = choice.id;return option;}));
      const selected = choices.some(choice => choice.id === value) ? value : fallback;
      select.value = selected;
      return selected;
    }
    function paintGuideControls() {
      operatorSelect.disabled = busy || !guideAvailable;
      modelSelect.disabled = busy || !guideAvailable;
      searchInput.disabled = busy || !guideAvailable;
      regionSelect.disabled = busy || !guideAvailable;
      guideButtons.forEach(control => {control.disabled = busy;});
      guideLinks.forEach(link => {link.setAttribute("aria-disabled", String(busy));link.tabIndex = busy ? -1 : 0;});
    }
    function renderMeterGuide() {
      guideButtons = [];guideLinks = [];guideRoutes.replaceChildren();
      try {
        if (!meterCatalog || typeof meterCatalog.regions !== "function" || typeof meterCatalog.searchOperators !== "function" || typeof meterCatalog.models !== "function" || typeof meterCatalog.assess !== "function") throw new Error("catalog-unavailable");
        guideRegion = fillGuideSelect(regionSelect, meterCatalog.regions(), guideRegion, "all");
        const found = meterCatalog.searchOperators({query: guideQuery, regionId: guideRegion});
        if (!found || !Number.isSafeInteger(found.matchedCount) || found.matchedCount < 0 || !Number.isSafeInteger(found.prioritizedCount) || found.prioritizedCount < 0 || typeof found.regionLabel !== "string" || found.complete !== false) throw new Error("catalog-unavailable");
        guideOperator = fillGuideSelect(operatorSelect, found.choices, guideOperator);
        let regionHint = "";
        if (guideRegion !== "all") {
          regionHint = found.prioritizedCount > 0
            ? " Bekannte Betreiber für „" + found.regionLabel + "“ stehen zuerst. Alle Treffer bleiben auswählbar."
            : " Für „" + found.regionLabel + "“ gibt es unter den Treffern noch keinen regionalen Hinweis.";
        }
        searchStatus.textContent = found.matchedCount === 0
          ? "Kein passender Eintrag gefunden. Prüfe den Namen oder wähle „Ein anderer Netzbetreiber“. Die Liste ist noch nicht vollständig."
          : found.matchedCount + " Betreiber in dieser Liste." + regionHint + " Die Liste ist noch nicht vollständig. Bitte wähle deinen Betreiber selbst aus.";
        guideModel = fillGuideSelect(modelSelect, meterCatalog.models(guideOperator), guideModel);
        const advice = meterCatalog.assess({operatorId: guideOperator, modelId: guideModel, platform: isAndroid ? "android" : "browser"});
        if (!advice || typeof advice.summary !== "string" || !Array.isArray(advice.routes)) throw new Error("catalog-unavailable");
        guideSummary.textContent = advice.summary;
        guideModelNote.textContent = advice.modelNote || "";
        guideModelNote.hidden = !advice.modelNote;
        guideVerified.textContent = advice.verifiedAt ? "Stand der Verbindungshinweise: " + dateLabel(advice.verifiedAt) : "";
        for (const route of advice.routes) {
          const item = node("li");
          const portalRoute = guideOperator === "wienernetze" && route.action === "portal";
          let body = item;
          if (portalRoute) item.append(node("h3", route.title), node("p", route.statusLabel, "el-connection-status"));
          else {
            const details = node("details", undefined, "ed-details el-connection-detail");
            const summary = node("summary");
            summary.append(node("span", route.title), node("span", route.statusLabel, "el-connection-status"));
            details.append(summary);item.append(details);body = details;
          }
          body.append(node("p", route.description));
          if (portalRoute) {
            const link = node("a", "Wiener-Netze-Portal öffnen", "ed-button");
            link.id = "local-meter-portal";
            link.href = portalUrl;
            link.target = isAndroid ? "_self" : "_blank";
            link.rel = "noopener noreferrer";
            link.addEventListener("click", event => {if (!active || busy) event.preventDefault();});
            guideLinks.push(link);body.append(link);
          } else if (guideOperator === "wienernetze" && route.action === "api" && !isAndroid && typeof onApi === "function") {
            const action = button("Experimentellen API-Zugang öffnen", () => {if (active && !busy) onApi();});
            action.id = "local-meter-api";
            guideButtons.push(action);body.append(action);
          }
          guideRoutes.append(item);
        }
        guideAvailable = true;guideFields.hidden = false;guideSearch.hidden = false;
      } catch (_) {
        guideAvailable = false;guideFields.hidden = true;guideSearch.hidden = true;
        guideButtons = [];guideLinks = [];guideRoutes.replaceChildren();
        guideSummary.textContent = "Die Verbindungshilfe konnte nicht geladen werden. Deine gespeicherten Werte und die übrigen Funktionen bleiben davon getrennt.";
        guideModelNote.textContent = "";guideModelNote.hidden = true;guideVerified.textContent = "";
      }
      paintGuideControls();
    }
    operatorSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideOperator = operatorSelect.value;guideModel = "unknown";renderMeterGuide();paintConnection();
    });
    modelSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideModel = modelSelect.value;renderMeterGuide();
    });
    searchInput.addEventListener("input", () => {
      if (!active || busy || !guideAvailable) return;
      guideQuery = searchInput.value.slice(0, 80);guideOperator = "unknown";guideModel = "unknown";renderMeterGuide();paintConnection();
    });
    regionSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideRegion = regionSelect.value;guideOperator = "unknown";guideModel = "unknown";renderMeterGuide();paintConnection();
    });
    renderMeterGuide();

    const settingsCard = node("section", undefined, "ed-card ed-tools");
    const settings = detail("Speichern und Einstellungen");
    settings.classList.add("el-card-detail");
    const storageText = node("p", undefined, "el-storage-status");
    storageText.id = "local-storage-status";
    const rememberLabel = node("label", undefined, "el-check");
    const remember = node("input");
    remember.type = "checkbox";
    remember.id = "local-remember";
    const rememberText = node("span", "Auf diesem Gerät merken");
    rememberText.append(node("small", isAndroid ? "Speichert verschlüsselt im privaten App-Speicher. Der Schlüssel liegt im Android Keystore. Wer dein entsperrtes Gerät nutzt, kann angezeigte Werte sehen. Verwende eine Gerätesperre." : "Speichert im Browserprofil. Wer dein entsperrtes Gerät nutzt, kann die Werte sehen. Verwende dies auf deinem eigenen, gesperrten Gerät."));
    rememberLabel.append(remember, rememberText);
    remember.addEventListener("change", () => {
      const checked = remember.checked;
      void change(() => service.setRemember(checked), "Die Speichereinstellung wird geändert …", checked ? "Deine lokale Übersicht wird auf diesem Gerät gespeichert." : "Die gespeicherte Kopie wurde entfernt. Die Daten bleiben nur für diese Sitzung erhalten.");
    });
    controls.push(remember);
    settings.append(storageText, rememberLabel, node("p", "Aufbewahrungsfrist für Verbrauchswerte: 30 Tage. Ältere Werte werden bei der nächsten Nutzung automatisch entfernt. Deine Zählpunktzuordnung, Vertragsangaben und Einstellungen bleiben bis zur eigenen Löschung erhalten. Die App speichert hier keine Portal-Passwörter oder API-Schlüssel.", "ed-note"));
    const priceForm = node("form");
    const priceField = node("div", undefined, "ed-field");
    const priceLabel = node("label", "Energie-Arbeitspreis in Cent/kWh (freiwillig)");
    const price = node("input", undefined, "ed-input");
    price.id = "local-price";
    priceLabel.htmlFor = price.id;
    price.type = "number";
    price.inputMode = "decimal";
    price.min = "0";
    price.max = "1000";
    price.step = "0.01";
    price.autocomplete = "off";
    price.setAttribute("aria-describedby", "local-price-note");
    price.addEventListener("input", () => {settingsDirty = true;});
    controls.push(price);
    const priceNote = node("p", "Leer lassen, wenn du den Preis nicht kennst. Nur den Energiepreis ohne Netzgebühren, Abgaben, Steuern und Grundpreis eintragen. Die spätere Kostenschätzung ersetzt keine Stromrechnung.", "ed-note");
    priceNote.id = "local-price-note";
    priceField.append(priceLabel, price, priceNote);
    const save = node("button", "Strompreis übernehmen", "ed-button");
    save.type = "submit";
    save.id = "local-save-settings";
    controls.push(save);
    priceForm.append(priceField, save);
    priceForm.addEventListener("submit", event => {
      event.preventDefault();
      if (busy || !priceForm.reportValidity()) return;
      const priceCt = price.value === "" ? null : Number(price.value);
      if (priceCt !== null && (!Number.isFinite(priceCt) || priceCt < 0 || priceCt > 1000)) {
        setMessage(messageFor({code: "invalid-price"}), true); return;
      }
      void change(() => service.saveSettings({retentionDays: 30, priceCt}), "Der Strompreis wird übernommen …", "Der Strompreis wurde für deine lokale Übersicht übernommen.", undefined, "price");
    });
    const priceCard = node("section", undefined, "ed-card");
    priceCard.append(node("h2", "Strompreis für eine grobe Schätzung"), priceForm);
    panels.contract.append(priceCard);
    const backup = detail("Eine lokale Sicherung herunterladen");
    backup.append(node("p", "Die Sicherungsdatei enthält deine lokalen Verbrauchswerte und Einstellungen im JSON-Format. Sie ist nicht verschlüsselt. Bewahre sie an einem geschützten Ort auf.", "ed-note"));
    const exportButton = button("Lokale Sicherung herunterladen", () => {void exportLocal();});
    exportButton.id = "local-export";
    controls.push(exportButton);
    backup.append(exportButton);
    settings.append(backup);
    const erase = button("Lokale Daten entfernen", () => {if (!busy) {eraseOpen = true;paint();eraseTitle.focus();}});
    erase.id = "local-erase";
    erase.classList.add("ed-danger");
    controls.push(erase);
    const eraseSection = node("div", undefined, "el-reset");
    const erasePanel = node("div", undefined, "ed-erase");
    const eraseTitle = node("h3", "Diese lokale Übersicht wirklich löschen?");
    eraseTitle.tabIndex = -1;
    erasePanel.append(eraseTitle, node("p", isAndroid ? "Dabei werden die Verbrauchswerte, Vertragsangaben, Einstellungen und die von dieser App gespeicherte verschlüsselte Kopie entfernt. Dein Konto und deine Daten bei Wiener Netze bleiben bestehen. Andere Sicherungskopien musst du selbst löschen." : "Dabei werden die Verbrauchswerte, Vertragsangaben, Einstellungen und gespeicherten Kopien dieser lokalen Übersicht entfernt. Eine in dieser Sitzung verbundene API-Verbindung wird ebenfalls beendet. Nach einem Neuladen noch nicht geprüfte Server-Sitzungen sind damit nicht als beendet bestätigt. Dein Konto, deine Freigabe und deine Daten bei Wiener Netze bleiben bestehen. Bereits heruntergeladene Sicherungsdateien musst du selbst löschen."));
    const cancelErase = button("Abbrechen", () => {eraseOpen = false;paint();erase.focus();});
    cancelErase.id = "local-cancel-erase";
    const confirmErase = button("Ja, lokale Daten entfernen", () => {void change(() => service.clear(), "Die lokalen Daten werden entfernt …", "Die Daten dieser lokalen Übersicht wurden entfernt.", title, "all");});
    confirmErase.id = "local-confirm-erase";
    confirmErase.classList.add("ed-danger");
    controls.push(cancelErase, confirmErase);
    const eraseActions = node("div", undefined, "ed-actions");
    eraseActions.append(cancelErase, confirmErase);
    erasePanel.append(eraseActions);
    eraseSection.append(erase, erasePanel);
    settings.append(eraseSection);
    settingsCard.append(settings);

    const help = node("section", undefined, "ed-card ed-tools");
    const helpDetails = detail("Wie kommt mein Verbrauch in die App?");
    const helpIntro = node("p"), helpUsage = node("p", undefined, "ed-note");
    helpDetails.append(helpIntro, helpUsage);
    help.append(helpDetails);
    let advancedHelp = null, advancedNote = null, lastRecoveryStatus = "";
    if (!isAndroid && typeof onApi === "function") {
      const advanced = detail("Für die Einrichtung: experimenteller API-Zugang");
      advancedHelp = advanced;
      advancedNote = node("p", undefined, "ed-note");
      advanced.append(advancedNote);
      const api = button("Experimentellen API-Zugang öffnen", () => {if (active && !busy && !advanced.hidden) onApi();});
      api.id = "local-api";
      controls.push(api);
      advanced.append(api);
      help.append(advanced);
    }
    panels.overview.append(report, welcome, emptyCard);
    panels.data.append(meterGuide, settingsCard, help);
    root.append(header, navigation, feedback, source, panels.overview, panels.contract, panels.agent, panels.data, node("p", isAndroid ? "Android-Testversion · Lokale Auswertung · Zeiten für Wien" : "Privater Open-Source-Prototyp · Lokale Auswertung · Zeiten für Wien", "ed-footer"));
    container.replaceChildren(root);

    function navigateTo(id) {
      if (!active || busy || !panels[id]) return;
      currentTab = id;
      paint();
      title.focus({preventScroll: true});
      title.scrollIntoView({block: "start", behavior: "instant"});
    }

    // Reserve the rendered height, including wrapped labels and safe-area padding.
    // Each mounted view owns its reservation so disposing an old view cannot clear another.
    const navigationSpaceOwner = {};
    const documentStyle = document.documentElement.style;
    if (!navigationSpaces.size) {
      originalNavigationSpace = documentStyle.getPropertyValue("--el-navigation-space");
      originalNavigationPriority = documentStyle.getPropertyPriority("--el-navigation-space");
    }
    navigationSpaces.set(navigationSpaceOwner, 0);
    let navigationObserver = null, navigationFrame = null;
    function applyNavigationSpace() {
      const height = Math.max(0, ...navigationSpaces.values());
      if (!height) return;
      const value = height + "px";
      if (documentStyle.getPropertyValue("--el-navigation-space") !== value) documentStyle.setProperty("--el-navigation-space", value);
      appliedNavigationSpace = value;
    }
    function measureNavigation() {
      if (!active) return;
      const styles = getComputedStyle(navigation);
      const pixels = value => Number.parseFloat(value) || 0;
      const available = navigation.clientWidth - pixels(styles.paddingLeft) - pixels(styles.paddingRight);
      if (!(available > 0)) return;
      const gap = pixels(styles.columnGap);
      const widest = Math.max(...tabLabelsToMeasure.map(label => {
        const buttonStyle = getComputedStyle(label.parentElement);
        return Math.max(25, label.getBoundingClientRect().width) + pixels(buttonStyle.paddingLeft) + pixels(buttonStyle.paddingRight) + pixels(buttonStyle.borderLeftWidth) + pixels(buttonStyle.borderRightWidth);
      }));
      const columns = 4 * widest + 3 * gap <= available ? 4 : 2 * widest + gap <= available ? 2 : 1;
      const columnValue = String(columns);
      if (navigation.getAttribute("data-columns") !== columnValue) navigation.setAttribute("data-columns", columnValue);
      const height = Math.ceil(navigation.getBoundingClientRect().height + pixels(styles.bottom) + 16);
      navigationSpaces.set(navigationSpaceOwner, height);
      applyNavigationSpace();
    }
    function scheduleNavigationMeasurement() {
      if (!active || navigationFrame !== null) return;
      navigationFrame = requestAnimationFrame(() => {navigationFrame = null;measureNavigation();});
    }
    function releaseNavigationSpace() {
      navigationObserver?.disconnect();
      removeEventListener("resize", scheduleNavigationMeasurement);
      if (navigationFrame !== null) cancelAnimationFrame(navigationFrame);
      navigationFrame = null;
      navigationSpaces.delete(navigationSpaceOwner);
      if (navigationSpaces.size) applyNavigationSpace();
      else if (documentStyle.getPropertyValue("--el-navigation-space") === appliedNavigationSpace) {
        if (originalNavigationSpace) documentStyle.setProperty("--el-navigation-space", originalNavigationSpace, originalNavigationPriority);
        else documentStyle.removeProperty("--el-navigation-space");
        appliedNavigationSpace = "";
      }
    }

    function setMessage(text, failed = false) {
      message = text;
      error = failed;
      feedback.textContent = text;
      feedback.classList.toggle("ed-error", failed);
    }

    function paint() {
      if (!active) return;
      const demo = state.source === "demo" || state.demo === true;
      const summary = state.summary;
      const hasDay = Boolean(state.selectedDay && summary);
      const hasValues = hasDay && summary.receivedIntervals > 0;
      const agentEnabled = state.settings?.agentEnabled !== false;
      controls.forEach(control => {control.disabled = busy;});
      paintGuideControls();
      for (const [id, panel] of Object.entries(panels)) {
        panel.hidden = currentTab !== id;
        if (currentTab === id) tabButtons[id].setAttribute("aria-current", "page");
        else tabButtons[id].removeAttribute("aria-current");
      }
      root.setAttribute("aria-busy", String(busy));
      title.textContent = tabLabels[currentTab];
      paintConnection();
      exampleActions.hidden = !demo;
      welcome.hidden = demo;
      emptyCard.hidden = hasDay;
      report.hidden = !hasDay;
      settingsCard.hidden = demo;
      contractForm.hidden = demo;
      contractDemo.hidden = !demo;
      priceCard.hidden = demo;
      for (const [name, input] of Object.entries(contractInputs)) {
        if (demo) input.value = "";
        else if (!contractDirty) input.value = state.contract?.[name] || "";
      }
      agentToggle.checked = agentEnabled;
      agentStatus.textContent = !agentEnabled ? "Der lokale Energie-Agent ist ausgeschaltet. Es werden keine Hinweise angezeigt." : !hasDay ? "Der Agent ist bereit. Für Hinweise fehlen noch eigene Messwerte. Du kannst seine Auswertung mit dem Beispiel kennenlernen." : demo ? "Der Agent erklärt gerade erfundene Beispielwerte. Deine eigenen Einstellungen bleiben getrennt." : "Der Agent erklärt die vorhandenen lokalen Messwerte. Die Hinweise gelten für den jeweils ausgewählten Messtag.";
      erasePanel.hidden = !eraseOpen || demo;
      erase.hidden = eraseOpen;
      remember.checked = Boolean(state.remembered);
      if (!settingsDirty) price.value = state.settings?.priceCt === null || state.settings?.priceCt === undefined ? "" : String(state.settings.priceCt);
      storageText.textContent = state.storageStatus === "unavailable" ? storageUnavailable : state.remembered ? isAndroid ? "Auf diesem Gerät verschlüsselt gespeichert. Die Daten liegen im privaten App-Speicher, der Schlüssel im Android Keystore." : "Auf diesem Gerät gespeichert. Die Daten liegen im Browserprofil. Es gibt keine zusätzliche Verschlüsselung durch diese App." : isAndroid ? "Nur für diese Sitzung. Ohne deine Zustimmung werden keine Verbrauchswerte dauerhaft in der App gespeichert." : "Nur für diese Sitzung. Ohne deine Zustimmung werden keine Verbrauchswerte dauerhaft im Browser gespeichert.";
      backup.hidden = demo || !exportAvailable;
      exportButton.hidden = !exportAvailable;
      exportButton.disabled = busy || !exportAvailable;
      setMessage(message, error);
      if (!hasDay) {
        reportDate.textContent = "";
        total.textContent = "";
        coverage.textContent = "";
        cost.textContent = "";
        costExplanation.textContent = "";
        costDetails.hidden = true;
        daySelect.replaceChildren();
        graph.replaceChildren();
        tableBody.replaceChildren();
        hints.replaceChildren();
        return;
      }
      const day = state.selectedDay;
      reportDate.textContent = "Messtag: " + dateLabel(day.date);
      const days = Array.isArray(state.days) ? state.days : [];
      daySelect.replaceChildren(...days.map(date => {const option = node("option", dateLabel(date));option.value = date;return option;}));
      daySelect.value = day.date;
      dayField.hidden = days.length < 2;
      metricLabel.textContent = summary.complete ? "Verbrauch an diesem Tag" : "Bisher vorhandener Verbrauch";
      total.textContent = hasValues ? number.format(summary.totalKwh) + " kWh" : "Noch keine Werte";
      total.classList.toggle("ed-no-total", !hasValues);
      coverage.textContent = summary.receivedIntervals + " von " + summary.expectedIntervals + " Viertelstunden vorhanden";
      dataNote.textContent = summary.complete ? "Alle Viertelstunden dieses Messtages sind vorhanden." : "Dieser Tag ist unvollständig. Fehlende Messwerte zählen nicht als 0; die Summe enthält nur vorhandene Werte.";
      dataNote.classList.toggle("ed-incomplete", !summary.complete);
      graph.hidden = !hasValues;
      drawGraph(summary, demo);
      tableBody.replaceChildren(...summary.slots.map(slot => {
        const row = node("tr", undefined, Number.isFinite(slot.kwh) ? "" : "ed-missing-row");
        row.append(node("td", detailedClock.format(new Date(slot.start))), node("td", Number.isFinite(slot.kwh) ? number.format(slot.kwh) + " kWh" : "Wert fehlt"));
        return row;
      }));
      cost.hidden = summary.estimatedCostEur === null || summary.estimatedCostEur === undefined;
      cost.textContent = cost.hidden ? "" : "ca. " + money.format(summary.estimatedCostEur) + " Energieanteil";
      costDetails.hidden = cost.hidden;
      costExplanation.textContent = cost.hidden ? "" : "Geschätzt aus dem eingegebenen Energiepreis und dem vorhandenen Verbrauch. Ohne Netzgebühren, Abgaben, Steuern und Grundpreis. Keine Stromrechnung." + (summary.complete ? "" : " Der Tag ist unvollständig; die Schätzung enthält nur die vorhandenen Werte.");
      hints.replaceChildren(...(agentEnabled ? summary.insights : []).map(item => {const element = node("li");element.append(node("h3", item.title), node("p", item.text));return element;}));
    }

    function connectionStatus() {
      const connection = state.connection || {};
      const demo = state.source === "demo" || state.demo === true;
      const expired = connection.status === "session-expired" || (typeof connection.sessionExpiresAt === "number" && Number.isFinite(connection.sessionExpiresAt) && connection.sessionExpiresAt <= Date.now());
      const readable = !isAndroid && !demo && !expired && connection.status === "connected" && connection.canReadMeasurements === true;
      const waitUntil = typeof connection.nextSyncAt === "number" && Number.isFinite(connection.nextSyncAt) && connection.nextSyncAt > Date.now() ? connection.nextSyncAt : null;
      return {connection, demo, expired, readable, waitUntil};
    }

    function paintConnection() {
      const {connection, demo, expired, readable, waitUntil} = connectionStatus();
      const hasHistory = Boolean(state.days?.length);
      const canSync = readable && typeof service.sync === "function";
      const wienerContext = guideOperator === "wienernetze" || readable;
      const recoverWienerAccess = !isAndroid && !demo && (["select-meter", "session-expired", "household-mismatch"].includes(connection.status) || (connection.status === "connected" && expired));
      const recoveryLabel = expired ? "Bestehenden Wiener-Netze-Zugang erneuern" : connection.status === "select-meter" ? "Bestehenden Wiener-Netze-Zugang fortsetzen" : "Bestehenden Wiener-Netze-Zugang prüfen";
      portal.hidden = demo || !wienerContext;
      portalHelp.hidden = demo || !wienerContext;
      if (advancedHelp) {
        advancedHelp.hidden = demo || (!wienerContext && !recoverWienerAccess);
        advancedHelp.children[0].textContent = recoverWienerAccess ? recoveryLabel : readable ? "Bestehenden Wiener-Netze-Zugang öffnen" : "Für die Einrichtung: experimenteller Wiener-Netze-API-Zugang";
        advancedNote.textContent = recoverWienerAccess ? "Dieser Hinweis betrifft deinen bestehenden Wiener-Netze-Zugang. Die Auswahl in der Verbindungshilfe ändert diesen Zugang nicht. Prüfe dort die Anmeldung und den Zählpunkt. Deine gespeicherten Werte bleiben verfügbar; allein das Anzeigen dieses Hinweises startet keine Abfrage." : "Dieser experimentelle Zugang übernimmt geprüfte Tageswerte in dieselbe lokale Historie. Dafür brauchst du einen genehmigten Wiener-Netze-API-Zugang. Dein normales Portal-Passwort reicht nicht. Beim Öffnen dieser lokalen Übersicht wird keine API-Abfrage gestartet.";
        const recoveryStatus = recoverWienerAccess ? expired ? "expired" : connection.status : "";
        if (recoveryStatus && recoveryStatus !== lastRecoveryStatus) advancedHelp.open = true;
        lastRecoveryStatus = recoveryStatus;
      }
      helpIntro.textContent = wienerContext ? isAndroid ? nativeConnectionNote : "Ein genehmigter Wiener-Netze-API-Zugang kann geprüfte Tageswerte in diese lokale Historie übernehmen. Das Öffnen des Webportals erteilt der App diese Berechtigung nicht. Du brauchst dafür einen eigenen, freigegebenen API-Zugang." : "Neue Messwerte brauchen eine passende, freigegebene Datenquelle für deinen Netzbetreiber. Prüfe die Verbindungsmöglichkeiten in der Karte oben. Eine Auswahl allein verbindet deinen Zähler noch nicht.";
      helpUsage.textContent = wienerContext ? isAndroid ? "Deine echten Werte kannst du im externen Webportal ansehen. Es werden dabei keine Werte automatisch in diese App übernommen. Eigene lokale Daten und die Beispielansicht funktionieren auch ohne Internet. Die App fragt hier weder Portal-Passwörter noch API-Schlüssel ab." : "Nach der Einrichtung kannst du den Vortag über „Vortag aktualisieren“ abrufen. Es gibt hier noch keine automatische Hintergrundabfrage. Für neue Werte ist Internet nötig. Bereits gespeicherte Werte und die lokale Auswertung bleiben auch ohne Verbindung verfügbar." : "Mit dem Beispiel kannst du die Anzeige und den lokalen Agenten kennenlernen. Bereits gespeicherte Werte und die lokale Auswertung bleiben auch ohne Internet verfügbar. Es gibt hier noch keine automatische Hintergrundabfrage.";
      if (recoverWienerAccess) helpIntro.textContent = "Dein bestehender Wiener-Netze-Zugang braucht deine Aufmerksamkeit. Verwende unten „" + recoveryLabel + "“. Die Orientierung für andere Netzbetreiber bleibt davon unabhängig.";
      source.classList.toggle("ed-demo", demo);
      source.classList.toggle("el-source-pending", !demo && !readable);
      sourcePill.classList.toggle("el-pill-demo", demo);
      sourcePill.textContent = demo ? "Beispiel" : readable ? "Wiener Netze" : "Lokal";
      sourcePill.setAttribute("aria-label", demo ? "Datenquelle: erfundenes Beispiel" : readable ? "Datenquelle: Wiener Netze, zeitversetzt" : "Datenquelle: lokal, kein aktiver Abruf");
      syncButton.hidden = !canSync;
      syncButton.disabled = busy || !canSync || Boolean(waitUntil);
      syncNote.hidden = demo || !canSync || !waitUntil;
      syncNote.textContent = !syncNote.hidden ? "Wieder verfügbar ab " + dateTimes.format(new Date(waitUntil)) + " Uhr." : "";
      portal.classList.toggle("ed-primary", !canSync);
      lastRetrieval.hidden = demo;
      latestMeasurement.hidden = demo;
      nextRetrieval.hidden = demo || !canSync;
      if (demo) {
        if (lastConnectionWarning !== "demo") sourceDetails.open = false;
        lastConnectionWarning = "demo";
        sourceTitle.textContent = "Beispiel – keine echten Verbrauchsdaten";
        sourceText.textContent = "Alle Zahlen sind erfunden. Das Beispiel bleibt getrennt von deiner eigenen Historie. Es findet dabei keine API-Abfrage statt.";
        lastRetrieval.textContent = "";
        latestMeasurement.textContent = "";
        nextRetrieval.textContent = "";
        return;
      }
      const warning = expired ? "expired" : ["household-mismatch", "select-meter"].includes(connection.status) ? connection.status : "";
      if (warning && warning !== lastConnectionWarning) sourceDetails.open = true;
      lastConnectionWarning = warning;
      if (expired) {
        sourceTitle.textContent = "Wiener-Netze-Lesezugang abgelaufen · lokale Werte bleiben verfügbar";
        sourceText.textContent = "Öffne unter „Daten & Verbindung“ den Hinweis „Bestehenden Wiener-Netze-Zugang erneuern“, wenn du neue Werte abrufen möchtest.";
      } else if (connection.status === "household-mismatch") {
        sourceTitle.textContent = "Wiener Netze: Anderer Zählpunkt · Übernahme gesperrt";
        sourceText.textContent = "Die geprüfte Wiener-Netze-Verbindung gehört zu einem anderen Zählpunkt. Deine gespeicherte Historie wird damit nicht vermischt. Öffne unter „Daten & Verbindung“ den Hinweis „Bestehenden Wiener-Netze-Zugang prüfen“.";
      } else if (connection.status === "select-meter") {
        sourceTitle.textContent = "Wiener-Netze-API-Zugang erkannt · Zählpunkt noch auswählen";
        sourceText.textContent = "Öffne unter „Daten & Verbindung“ den Hinweis „Bestehenden Wiener-Netze-Zugang fortsetzen“ und wähle deinen Zählpunkt. Erst danach ist ein Messwertabruf möglich.";
      } else if (readable) {
        sourceTitle.textContent = "Wiener-Netze-Lesezugang verbunden";
        sourceText.textContent = "Du kannst die zeitversetzten Werte des Vortags abrufen. Das ist keine Live-Anzeige und es gibt keine automatische Hintergrundabfrage.";
      } else {
        sourceTitle.textContent = hasHistory ? "Lokale Historie · kein aktiver Lesezugang" : "Lokale Übersicht · noch kein Lesezugang verbunden";
        sourceText.textContent = hasHistory ? "Deine gespeicherten Werte bleiben sichtbar. Ein neuer Abruf benötigt eine passende, freigegebene Datenquelle." : "Es wurden noch keine echten Messwerte in diese App übernommen. Prüfe zuerst die Verbindungsmöglichkeiten für deinen Netzbetreiber.";
      }
      const stamp = connection.lastSyncAt;
      lastRetrieval.textContent = typeof stamp === "number" && Number.isFinite(stamp) ? "Letzte Abfrage: " + dateTimes.format(new Date(stamp)) + " Uhr" : "Letzte Abfrage: kein bestätigter Zeitpunkt verfügbar";
      const latest = (state.days || []).slice().sort().at(-1);
      latestMeasurement.textContent = latest ? "Neuester vorhandener Messtag: " + dateLabel(latest) : "Noch kein eigener Messtag vorhanden";
      nextRetrieval.textContent = canSync ? waitUntil ? "Nächster Abruf frühestens: " + dateTimes.format(new Date(waitUntil)) + " Uhr. Der Knopf wird dann wieder freigegeben." : "Du kannst den Vortag jetzt selbst aktualisieren." : "";
      welcomeText.textContent = !wienerContext ? "Prüfe zuerst die Verbindungsmöglichkeiten für deinen Netzbetreiber. Mit dem Beispiel kannst du die Verbrauchsanzeige und den lokalen Agenten kennenlernen." : isAndroid ? nativeConnectionNote + " Deine echten Werte kannst du im Wiener-Netze-Webportal ansehen." : readable ? "Mit „Vortag aktualisieren“ übernimmst du verfügbare Tageswerte in deine lokale Historie. Du kannst deinen Verbrauch auch direkt im Wiener-Netze-Webportal ansehen." : "Im Wiener-Netze-Webportal kannst du deine echten Verbrauchswerte ansehen. Für die Übernahme in diese App richtest du unter „Daten & Verbindung“ einen gesondert freigegebenen API-Zugang ein.";
      emptyText.textContent = isAndroid ? "Hier sind noch keine eigenen Messwerte gespeichert. Mit dem Beispiel kannst du die Anzeige und die lokalen Hinweise ausprobieren." : readable ? "Dein Lesezugang ist bereit. Tippe auf „Vortag aktualisieren“, um nach verfügbaren Messwerten zu sehen. Noch fehlende Werte werden nicht geschätzt." : "Hier sind noch keine eigenen Messwerte angekommen. Sobald dein freigegebener Lesezugang eingerichtet ist, kannst du Tageswerte abrufen und lokal auswerten.";
    }

    async function sync() {
      const {demo, readable, waitUntil} = connectionStatus();
      if (!active || busy || demo || !readable || typeof service.sync !== "function") return;
      if (waitUntil) {
        setMessage("Der nächste Abruf ist frühestens am " + dateTimes.format(new Date(waitUntil)) + " Uhr möglich.");
        paintConnection();
        return;
      }
      await change(() => service.sync(), "Die verfügbaren Viertelstunden des Vortags werden abgefragt …", "Die Abfrage ist abgeschlossen. Die Übersicht zeigt den vorhandenen Messtag und mögliche Datenlücken.", reportTitle);
    }

    function drawGraph(summary, demo) {
      const slots = summary.slots;
      const left = 0, right = 640, top = 10, bottom = 206;
      const maximum = Math.max(.01, ...slots.filter(slot => Number.isFinite(slot.kwh)).map(slot => slot.kwh)) * 1.15;
      const barWidth = (right - left) / Math.max(1, slots.length);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 640 216");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-labelledby", "local-chart-title local-chart-description");
      function part(tag, attributes, text) {
        const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
        if (text !== undefined) element.textContent = text;
        svg.append(element);
        return element;
      }
      part("title", {id: "local-chart-title"}, (demo ? "Beispiel: " : "") + "Verbrauch je Viertelstunde am " + dateLabel(summary.date));
      part("desc", {id: "local-chart-description"}, "Balken zeigen Kilowattstunden. Die Skala reicht von 0 bis " + number.format(maximum) + " kWh je Viertelstunde. Markierungen unter der Grundlinie sind fehlende Werte. Die Zeitabstände bleiben erhalten. Die Zahlen stehen auch in der Tabelle.");
      for (let index = 0; index <= 2; index++) {
        const y = bottom - (bottom - top) * index / 2;
        part("line", {x1: left, x2: right, y1: y, y2: y, class: index ? "ed-chart-grid" : "ed-chart-baseline"});
      }
      slots.forEach((slot, index) => {
        const missing = !Number.isFinite(slot.kwh);
        const height = missing ? 4 : Math.max(1, slot.kwh / maximum * (bottom - top));
        const rect = part("rect", {x: left + index * barWidth + .55, y: missing ? bottom + 3 : bottom - height, width: Math.max(1, barWidth - 1.1), height, rx: .7, class: missing ? "ed-chart-gap" : "ed-chart-bar"});
        const label = document.createElementNS("http://www.w3.org/2000/svg", "title");
        label.textContent = detailedClock.format(new Date(slot.start)) + ": " + (missing ? "Wert fehlt" : number.format(slot.kwh) + " kWh");
        rect.append(label);
      });
      const axis = node("div", undefined, "el-chart-axis");
      for (let index = 0; index <= 4; index++) {
        const slot = slots[Math.floor(slots.length * index / 4)];
        axis.append(node("span", index === 4 ? "24:00" : slot ? clock.format(new Date(slot.start)) : "", "el-chart-tick"));
      }
      const legend = node("div", undefined, "ed-graph-legend");
      for (const [text, missing] of [["Verbrauch", false], ["Wert fehlt", true]]) {
        const item = node("span");
        const swatch = node("i", undefined, "ed-swatch" + (missing ? " ed-missing" : ""));
        swatch.setAttribute("aria-hidden", "true");
        item.append(swatch, node("span", text));
        legend.append(item);
      }
      const scale = node("p", "Skala: 0 bis " + number.format(maximum) + " kWh je Viertelstunde", "el-chart-scale");
      graph.replaceChildren(node("figcaption", demo ? "Beispiel: So verteilt sich der Verbrauch über den Tag" : "So verteilt sich dein Verbrauch über den Tag"), scale, svg, axis, legend);
    }

    async function change(work, progress, success, focus, resetDrafts, inlineFeedback) {
      if (!active || busy) return;
      const id = ++generation;
      busy = true;
      setMessage(progress);
      if (inlineFeedback) {inlineFeedback.textContent = progress;inlineFeedback.classList.toggle("ed-error", false);}
      paint();
      try {
        const next = await work();
        if (!active || id !== generation) return;
        state = next;
        eraseOpen = false;
        if (resetDrafts === "all" || resetDrafts === "price") settingsDirty = false;
        if (resetDrafts === "all" || resetDrafts === "contract") contractDirty = false;
        if (resetDrafts === "all") contractFeedback.textContent = "";
        if (state.storageStatus === "unavailable" && state.source !== "demo") setMessage(storageUnavailable, true);
        else setMessage(success);
      } catch (failure) {
        if (active && id === generation) {
          try {
            const latest = await service.snapshot();
            if (!active || id !== generation) return;
            state = latest;
          } catch (_) { /* Keep the last known state; never claim a failed deletion succeeded. */ }
          if (active && id === generation) setMessage(state.storageStatus === "unavailable" && failure?.code !== "deletion-incomplete" ? storageUnavailable : viewMessage(failure), true);
        }
      } finally {
        if (active && id === generation) {
          busy = false;
          paint();
          if (inlineFeedback) {inlineFeedback.textContent = message;inlineFeedback.classList.toggle("ed-error", error);}
          if (!error) focus?.focus();
        }
      }
    }

    async function refresh() {
      if (!active || busy) return;
      const id = ++generation;
      try {
        const next = await service.snapshot();
        if (!active || id !== generation) return;
        if (JSON.stringify(next) !== JSON.stringify(state)) {
          state = next;
          paint();
        } else paintConnection();
      } catch (failure) {
        if (active && id === generation) {setMessage(viewMessage(failure), true);paint();}
      }
    }

    async function exportLocal() {
      if (!active || busy || !exportAvailable || state.demo || state.source === "demo") return;
      const id = ++generation;
      busy = true;
      setMessage("Die lokale Sicherung wird vorbereitet …");
      paint();
      try {
        const text = await service.exportData();
        if (!active || id !== generation) return;
        const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
        downloads.add(url);
        const link = node("a");
        link.href = url;
        link.download = "energie-agent-austria-" + new Date().toISOString().slice(0, 10) + ".json";
        root.append(link);
        link.click();
        link.remove();
        setTimeout(() => {URL.revokeObjectURL(url);downloads.delete(url);}, 1000);
        setMessage("Die Sicherung wurde zum Herunterladen bereitgestellt. Bewahre die Datei an einem geschützten Ort auf.");
      } catch (failure) {
        if (active && id === generation) setMessage(viewMessage(failure), true);
      } finally {
        if (active && id === generation) {busy = false;paint();}
      }
    }

    function visible() { if (document.visibilityState === "visible") void refresh(); }
    document.addEventListener("visibilitychange", visible);
    const interval = setInterval(() => {void refresh();}, 60 * 1000);
    paint();
    if (typeof ResizeObserver === "function") {
      navigationObserver = new ResizeObserver(scheduleNavigationMeasurement);
      navigationObserver.observe(navigation);
      tabLabelsToMeasure.forEach(label => navigationObserver.observe(label));
    }
    addEventListener("resize", scheduleNavigationMeasurement);
    measureNavigation();
    void change(() => service.load(), "Die lokale Übersicht wird geöffnet …", "Deine lokale Übersicht ist bereit.");
    return {destroy() {
      active = false;
      generation++;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visible);
      releaseNavigationSpace();
      for (const url of downloads) URL.revokeObjectURL(url);
      downloads.clear();
      price.value = "";
      searchInput.value = "";
      for (const input of Object.values(contractInputs)) input.value = "";
      state = empty();
      root.remove();
    }};
  }
  globalThis.EnergyLocalView = Object.freeze({mount});
})();
