/* Local consumption overview. Opening the provider portal never grants app access. */
(() => {
  "use strict";
  const number = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const metricNumber = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 2});
  const money = new Intl.NumberFormat("de-AT", {style: "currency", currency: "EUR"});
  const dates = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", dateStyle: "long"});
  const dateTimes = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", dateStyle: "short", timeStyle: "short"});
  const clock = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});
  const detailedClock = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset"});
  const contractTextLimit = 200;
  const invoiceMeterPattern = /^AT[0-9]{11}[0-9A-Z]{20}$/;
  const portalUrl = "https://smartmeter-web.wienernetze.at/";
  const navigationSpaces = new Map();
  let originalNavigationSpace = "", originalNavigationPriority = "", appliedNavigationSpace = "";
  const empty = () => ({source: "local", demo: false, days: [], selectedDay: null, summary: null, settings: {retentionDays: 30, priceCt: null, agentEnabled: true}, contract: {}, remembered: false, storageStatus: "memory", connection: {status: "not-connected", canReadMeasurements: false}});
  const qualityNames = Object.freeze({measured: "Gemessen", substitute: "Ersatzwerte", provisional: "Vorläufig", unknown: "Unbestätigt", mixed: "Gemischte Qualität", empty: "Noch keine Werte"});
  function qualityText(summary) {
    const quality = summary?.qualitySummary;
    if (!quality) return "Messwertqualität: noch nicht bestätigt.";
    const parts = [["measuredCount", "gemessen"], ["substituteCount", "Ersatzwerte"], ["provisionalCount", "vorläufig"], ["unknownCount", "unbestätigt"]]
      .filter(([key]) => Number.isInteger(quality[key]) && quality[key] > 0).map(([key, label]) => quality[key] + " " + label);
    return "Messwertqualität: " + (qualityNames[quality.status] || "Unbestätigt") + (parts.length ? " · " + parts.join(" · ") : "") + ".";
  }
  function qualityAdvice(summary) {
    if (!summary?.receivedIntervals) return "Ohne Verbrauchswerte ist noch keine Auswertung möglich.";
    if (!summary.qualitySummary?.allMeasured) return "Ersatzwerte, vorläufige oder unbestätigte Werte belegen keine sicheren Verbrauchsspitzen oder Nachtmuster. Der Agent gibt daraus keine Sparversprechen ab.";
    return summary.complete ? "Gemessen bedeutet nicht unveränderlich: Der Netzbetreiber kann Werte später berichtigen." : "Gemessene Werte mit Lücken: Für verlässliche Tagesmuster fehlen noch Viertelstunden.";
  }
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
      data: ["M4 6h16M4 12h16M4 18h16", "M8 3v6M16 9v6M10 15v6"],
      display: ["M3 4h18v13H3Z", "M12 17v4M8 21h8"],
      production: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8", "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"],
      battery: ["M3 7h16v10H3Z", "M21 10v4", "M11 9l-3 4h5l-3 3"],
      grid: ["M12 2 6 22M12 2l6 20M4 8h16l-8-4ZM3 14h18l-9-5ZM8 18h8"],
      history: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M12 7v5l3 2"],
      brand: ["M5 18h6l4-9 3 14 4-9h5"]
    };
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [key, value] of Object.entries({viewBox: name === "brand" ? "0 0 32 32" : "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": name === "brand" ? "2.6" : "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", class: "el-nav-icon", "aria-hidden": "true", focusable: "false"})) svg.setAttribute(key, value);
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

  function drawDashboardChart(figure, summary, periodLabel, referenceKwh, selected, select) {
    const slots = summary.slots;
    const width = 600, height = 180, step = width / slots.length;
    const peak = Math.max(.01, ...slots.map(slot => slot.kwh ?? 0), ...(referenceKwh || []));
    const ceiling = Math.ceil(peak * 10) / 10;
    const y = value => height * (1 - value / ceiling);
    function shape(tag, attributes) {
      const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
      return element;
    }

    const svg = shape("svg", {viewBox: "0 0 600 180", preserveAspectRatio: "none", role: "img", "aria-label": "Stromverbrauch in kWh je Viertelstunde. Die genauen Einzelwerte stehen auch in der Tabelle."});
    const defs = shape("defs", {});
    const fill = shape("linearGradient", {id: "local-area-fill", x1: 0, y1: 0, x2: 0, y2: 1, gradientUnits: "objectBoundingBox"});
    fill.append(shape("stop", {offset: "0%", "stop-opacity": ".58"}), shape("stop", {offset: "100%", "stop-opacity": ".12"}));
    defs.append(fill);
    svg.append(defs);
    for (const level of [0, .5, 1]) svg.append(shape("line", {x1: 0, x2: width, y1: height * level, y2: height * level, class: "ed-chart-grid"}));
    let path = "", startX = 0;
    slots.forEach((slot, index) => {
      const x = index * step;
      if (!Number.isFinite(slot.kwh)) {
        svg.append(shape("line", {x1: x, x2: x + step, y1: height, y2: height, class: "el-line-gap"}));
        return;
      }
      if (!path) {
        startX = x;
        path = "M" + x + " " + y(slot.kwh);
      } else {
        path += "V" + y(slot.kwh);
      }
      path += "H" + (x + step);
      if (!Number.isFinite(slots[index + 1]?.kwh)) {
        svg.append(shape("path", {d: path + "V" + height + "H" + startX + "Z", fill: "url(#local-area-fill)"}));
        svg.append(shape("path", {d: path, class: "el-chart-trace", fill: "none", "vector-effect": "non-scaling-stroke"}));
        path = "";
      }
    });

    if (referenceKwh) {
      const path = referenceKwh.map((kwh, index) => (index ? "V" : "M0 ") + y(kwh) + "H" + (index + 1) * step).join("");
      svg.append(shape("path", {d: path, class: "el-chart-reference", fill: "none", "vector-effect": "non-scaling-stroke"}));
    }
    const cursor = shape("line", {y1: 0, y2: height, class: "el-chart-cursor"});
    svg.append(cursor);
    const slider = node("input", undefined, "el-chart-slider");
    slider.id = "local-chart-interval";
    slider.type = "range";
    slider.min = "0";
    slider.max = String(slots.length - 1);
    slider.step = "1";
    slider.setAttribute("aria-label", "Viertelstunde im Verlauf auswählen");
    const value = node("strong");
    const time = node("span");
    const referenceReading = node("span", undefined, "el-reference-reading");
    const readout = node("div", undefined, "el-chart-readout");
    const selectionLabel = node("label", "Zeitpunkt wählen");
    selectionLabel.htmlFor = slider.id;
    readout.append(selectionLabel, time, value);
    if (referenceKwh) readout.append(referenceReading);
    const clockAt = slots.length === 100 ? detailedClock : clock;
    function read(index) {
      const slot = slots[index];
      slider.value = String(index);
      const x = (index + .5) * step;
      cursor.setAttribute("x1", x);
      cursor.setAttribute("x2", x);
      time.textContent = clockAt.format(slot.start) + " Uhr";
      value.textContent = Number.isFinite(slot.kwh) ? number.format(slot.kwh) + " kWh" : "Wert fehlt";
      if (referenceKwh) referenceReading.textContent = "Vorwoche " + number.format(referenceKwh[index]) + " kWh";
      slider.setAttribute("aria-valuetext", time.textContent + ", " + value.textContent + (referenceKwh ? ", " + referenceReading.textContent : ""));
    }
    slider.addEventListener("input", () => {
      const index = Number(slider.value);
      read(index);
      select(index);
    });
    read(selected);
    const plot = node("div", undefined, "el-dashboard-plot");
    plot.append(svg, slider);
    const labels = node("div", undefined, "el-dashboard-y");
    labels.setAttribute("aria-hidden", "true");
    labels.append(...[ceiling, ceiling / 2, 0].map(tick => node("span", number.format(tick))));
    const hours = node("div", undefined, "el-dashboard-x");
    for (let i = 0; i <= 4; i++) {
      const idx = Math.floor(slots.length * i / 4);
      hours.append(node("span", i === 4 ? "24:00" : clock.format(slots[idx].start)));
    }
    const chart = node("div", undefined, "el-dashboard-chart");
    chart.append(labels, plot, hours);
    const caption = node("figcaption", "Tagesverlauf · kWh je Viertelstunde");
    if (referenceKwh) {
      const legend = node("span", undefined, "el-curve-legend");
      legend.append(node("span", periodLabel), node("span", "Vorwoche"));
      caption.append(legend);
    }
    figure.replaceChildren(caption, chart, readout);
  }
  function messageFor(error) {
    const messages = {
      "storage-unavailable": "Speichern oder Löschen konnte nicht bestätigt werden. Es können bereits Angaben in diesem Browser liegen. Prüfe den Speicherstand nach erneutem Öffnen.",
      "invalid-settings": "Bitte prüfe den Strompreis. Er darf zwischen 0 und 1.000 Cent/kWh liegen. Du kannst das Feld auch leer lassen.",
      "invalid-price": "Bitte prüfe den Strompreis. Er darf zwischen 0 und 1.000 Cent/kWh liegen. Du kannst das Feld auch leer lassen.",
      "export-date-range": "Bitte wähle ein gültiges Von- und Bis-Datum.",
      "export-no-values": "Für diesen Zeitraum sind keine Messwerte vorhanden.",
      "day-not-found": "Dieser Messtag ist nicht mehr in der lokalen Historie vorhanden.",
      "demo-active": "Du siehst gerade ein Beispiel. Kehre zuerst zur lokalen Übersicht zurück.",
      "invalid-data": "Die lokalen Daten konnten nicht sicher gelesen werden. Es werden daraus keine Verbrauchswerte angezeigt.",
      "invalid-contract-length": "Bitte kürze die Vertragsangaben auf höchstens 200 Zeichen pro Textfeld. Deine bisherigen Vertragsdaten bleiben erhalten.",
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
    const demoOnly = platform?.demoOnly === true;
    const returnToWelcome = demoOnly && typeof platform?.returnToWelcome === "function" ? platform.returnToWelcome : null;
    const startInBackup = Boolean(isAndroid && returnToWelcome && platform.startInBackup);
    const nativeHousehold = isAndroid && !demoOnly && platform?.nativeHousehold === true;
    const exampleCandidate = platform?.exampleMeter || platform?.wienerNetze;
    const exampleMeter = isAndroid && demoOnly && exampleCandidate && ["begin","confirm","readYesterday","hasDay","disconnect","close"].every(name => typeof exampleCandidate[name] === "function") ? exampleCandidate : null;
    const legacyExample = Object.freeze({id:"wienernetze",operatorId:"wienernetze",label:"Wiener Netze",meterIds:Object.freeze(["AT0010001010012345678901234567890","AT0010001010012345678901234567891"])});
    const requestedExample = demoOnly ? platform?.exampleProfile?.id || "wienernetze" : "wienernetze";
    const exampleProfile = typeof globalThis.EnergyExampleScenarios?.get === "function" ? EnergyExampleScenarios.get(requestedExample) : requestedExample === "wienernetze" ? legacyExample : null;
    if (!exampleProfile || !["wienernetze","netz-noe"].includes(exampleProfile.id)) throw Error("example-profile-unavailable");
    const exampleProfiles = typeof globalThis.EnergyExampleScenarios?.list === "function" ? EnergyExampleScenarios.list() : [legacyExample];
    const canChangeExample = demoOnly && typeof platform?.changeExampleProfile === "function" && Array.isArray(exampleProfiles) && exampleProfiles.length === 2;
    const fromWelcome = nativeHousehold && platform.fromWelcome === true;
    const welcomeRestore = fromWelcome && platform.restoreBackup === true;
    let welcomeRestoreCompleted = false, backupWelcomeRestore = false;
    let setupStage = fromWelcome && !welcomeRestore ? 1 : 0;
    let demoStep = demoOnly && platform.guidedDemo === true && !startInBackup ? 1 : 0;
    let demoTour = demoStep ? "setup" : null, demoConfirmed = false, demoGeneration = 0;
    const demoApproval = demoOnly && typeof globalThis.EnergyConsentFlow?.createExample === "function" ? EnergyConsentFlow.createExample() : null;
    let demoApprovalTimer=null;
    let demoCancellation=Promise.resolve();
    let demoStored = false, storeDemoOnce = null, connectDemoForTour = null;
    const demoMeters = [...exampleProfile.meterIds];
    let setupExitOpen = false;
    const passkeyProtected = platform?.passkeyProtected === true;
    const temporaryOnly = platform?.temporaryOnly === true;
    const nativeConnectionNote = "Automatischer Wiener-Netze-Abruf ist in dieser Android-Testversion noch nicht verbunden.";
    const storageUnavailable = isAndroid ? "Speichern oder Löschen konnte nicht bestätigt werden. Es können bereits Angaben auf diesem Gerät liegen. Prüfe den Speicherstand nach erneutem Öffnen." : messageFor({code: "storage-unavailable"});
    const viewMessage = failure => failure?.code === "storage-unavailable" ? storageUnavailable : messageFor(failure);
    let active = true, busy = false, generation = 0;
    let state = empty();
    let eraseOpen = false, forgetSavedOpen = false, leaveHouseholdOpen = false;
    let settingsDirty = false;
    let contractDirty = false;
    let currentTab = startInBackup || welcomeRestore || fromWelcome ? "data" : "overview";
    let invoiceView = null, invoiceGeneration = 0, invoicePhase = null;
    let contractScanView = null;
    let meterDocumentsView = null;
    let backupView = null, backupPort = null, backupGeneration = 0;
    let wnBusy = false, wnGeneration = 0, paintWnExample = () => {}, disconnectWnExample = null, refreshStoredExample = null;
    let historyExpanded = false, trialStopOpen = false, displayedSimpleView = null;
    let lastConnectionWarning = "";
    let message = "Die lokale Übersicht wird geöffnet …";
    let error = false;
    let selectedChartDay = null, selectedInterval = 0;
    const controls = [];
    const root = node("section", undefined, "ed-app el-app" + (demoOnly ? " el-dashboard" : ""));
    if (demoOnly) root.setAttribute("data-example-profile", exampleProfile.id);
    const header = node("header", undefined, "el-header");
    const headerTop = node("div", undefined, "el-header-top");
    const brand = node("div", undefined, "el-brand-block");
    if (demoOnly) {
      const mark = node("span", undefined, "el-dashboard-mark");
      mark.append(navigationIcon("brand"));
      brand.append(mark, node("strong", "Energie Agent Austria", "el-wordmark"));
    } else {
      brand.append(node("strong", "Energie Agent Austria", "el-wordmark"), node("span", "Österreich · Lokal", "el-region"));
    }
    const sourcePill = node("span", "Lokal", "el-header-pill");
    sourcePill.id = "local-source-pill";
    headerTop.append(brand, sourcePill);
    const title = node("h1", "Übersicht", "el-page-title");
    title.id = "local-page-title";
    title.tabIndex = -1;
    const simpleLabel = node("label", undefined, "el-check el-simple-control" + (isAndroid ? " el-android-view-control" : ""));
    const simpleToggle = node("input");
    simpleToggle.type = "checkbox";
    simpleToggle.id = isAndroid ? "local-advanced-view" : "local-simple-view";
    const simpleText = node("span", isAndroid ? "Erweiterte Ansicht" : "Einfach anzeigen");
    simpleText.append(node("small", isAndroid ? "Zeigt zusätzliche Optionen in allen Bereichen." : "Größere Schrift und weniger Details. Jederzeit umschaltbar."));
    simpleLabel.append(simpleToggle, simpleText);
    simpleToggle.addEventListener("change", () => {
      if (!active || busy) return;
      const simpleView = isAndroid ? !simpleToggle.checked : simpleToggle.checked;
      historyExpanded = false;
      void change(() => service.saveSettings({simpleView}), "Die Ansicht wird angepasst …", simpleView ? "Einfache Ansicht aktiv." : "Erweiterte Ansicht aktiv.", simpleToggle);
    });
    controls.push(simpleToggle);
    header.append(headerTop);
    if (!isAndroid) header.append(simpleLabel);
    header.append(title);
    const exampleContext = node("p", "Beispiel · " + exampleProfile.label, "ed-note el-example-context");
    exampleContext.id = "local-example-profile-label";exampleContext.hidden = !demoOnly;
    if (demoOnly) header.append(exampleContext);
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
    function openExample() {
      if (currentTab !== "overview") navigateTo("overview");
      void change(() => service.example(), "Das Beispiel wird geladen …", "Der Beispieltag ist bereit. Unter „Agent“ findest du die Auswertung.", reportTitle, "all");
    }
    const tryExample = button(isAndroid ? "Beispiel für gestern abrufen" : "Mit Beispiel ausprobieren", openExample, isAndroid);
    tryExample.id = "local-example";
    controls.push(tryExample);
    const syncButton = button("Vortag aktualisieren", () => {void sync();}, true);
    syncButton.id = "local-sync";
    controls.push(syncButton);
    function openMeterGuide() {
      if (!active || busy) return;
      navigateTo("data");
      meterGuideTitle.focus({preventScroll: true});
      meterGuideTitle.scrollIntoView({block: "start", behavior: "instant"});
    }
    const checkConnection = button(isAndroid ? "Eigene Werte einrichten" : "Zähler verbinden", openMeterGuide);
    checkConnection.id = "local-check-connection";
    controls.push(checkConnection);
    const welcomeActions = node("div", undefined, "ed-actions");
    if (isAndroid) welcomeActions.append(tryExample, checkConnection, syncButton, portal);
    else welcomeActions.append(checkConnection, syncButton, portal, tryExample);
    const syncNote = node("p", undefined, "ed-note el-sync-note");
    syncNote.id = "local-sync-note";
    syncButton.setAttribute("aria-describedby", syncNote.id);
    const portalHelp = detail("Webportal und App-Verbindung");
    portalHelp.append(node("p", isAndroid ? "Das Portal öffnet im Browser deines Android-Geräts. Eine Anmeldung dort verbindet diese App noch nicht. Dein Portal-Passwort bleibt im Portal." : "Das Portal öffnet in einem neuen Browserfenster. Eine Anmeldung dort verbindet diese App noch nicht. Dein Portal-Passwort bleibt im Portal.", "ed-note"));
    welcome.append(welcomeActions, syncNote, portalHelp);

    const source = node("section", undefined, "ed-source el-source-pending el-source-compact");
    source.id = "local-source-card";
    const dataStatus = node("div", undefined, "el-data-status");
    dataStatus.id = "local-data-status";
    const dataStatusHeading = node("h2", "Datenstand");
    dataStatusHeading.id = "local-data-status-heading";
    dataStatus.setAttribute("role", "region");
    dataStatus.setAttribute("aria-labelledby", dataStatusHeading.id);
    const dataKind = node("strong", undefined, "el-data-kind");dataKind.id = "local-data-kind";
    const dataDate = node("p");dataDate.id = "local-data-date";
    const dataCoverage = node("p");dataCoverage.id = "local-data-coverage";
    const qualityLabel = node("p", undefined, "el-quality-label");qualityLabel.id="local-quality";
    const qualityNote = node("p", undefined, "ed-note");qualityNote.id="local-quality-note";
    dataStatus.append(dataStatusHeading, dataKind, dataDate, dataCoverage, qualityLabel, qualityNote);
    const sourceDetails = node("details", undefined, "el-source-details el-advanced-option");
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
    const leaveExample = button(demoOnly ? "Zur Startseite" : "Zur lokalen Übersicht", () => {
      if (returnToWelcome) {returnToWelcome();return;}
      currentTab = "overview";
      void change(() => service.leaveExample(), "Zurück zur Übersicht …",
        demoOnly ? "Du bist wieder auf der Startseite der Demo." : "Du siehst wieder deine eigene lokale Übersicht.", title, "all");
    });
    leaveExample.id = "local-leave-example";
    controls.push(leaveExample);
    const exampleActions = node("div", undefined, "ed-actions el-source-actions");
    if (isAndroid) {
      const refreshExample = button("Beispiel für gestern aktualisieren", openExample);
      refreshExample.classList.add("el-advanced-option");
      refreshExample.id = "local-refresh-example";
      controls.push(refreshExample);
      exampleActions.append(refreshExample);
    }
    exampleActions.append(leaveExample);
    const exampleConnection = button(isAndroid ? "Eigene Werte einrichten" : "Meinen Zähler verbinden", openMeterGuide);
    exampleConnection.id = "local-example-connection";
    controls.push(exampleConnection);
    exampleActions.append(exampleConnection);
    sourceBody.append(sourceText, lastRetrieval, latestMeasurement, nextRetrieval);
    sourceDetails.append(sourceSummary, sourceBody);
    const setupAtStart = node("p", undefined, "ed-note");
    setupAtStart.id = "local-onboarding-summary";
    setupAtStart.hidden = true;
    source.append(dataStatus, sourceDetails, setupAtStart);
    if (!isAndroid || !demoOnly) source.append(exampleActions);

    function addHousePreview(card, id) {
      card.classList.add("el-house-preview");
      const picture = node("img", undefined, "el-house-preview-image");
      picture.id = id;
      picture.alt = "";
      picture.src = "hausgarten.png";
      card.append(picture);
    }

    const emptyCard = node("section", undefined, "ed-card el-empty-hero");
    emptyCard.id = "local-empty";
    const emptyValue = node("strong", undefined, "el-empty-value");
    emptyValue.append(node("span", "--"), node("span", " kWh", "el-unit"));
    const emptyText = node("p");
    if (nativeHousehold) addHousePreview(emptyCard, "local-house-empty-preview");
    const emptyFigures = node("div", undefined, "el-house-preview-content");
    emptyFigures.append(emptyValue, node("h2", "Noch keine Messwerte"), emptyText);
    emptyCard.append(emptyFigures);

    const briefing = node("section", undefined, "ed-card el-briefing");
    briefing.id = "local-briefing";
    const briefingTitle = node("h2", "Dein Tag in drei Aussagen");
    briefingTitle.id = "local-briefing-title";
    briefing.setAttribute("aria-labelledby", briefingTitle.id);
    const briefingSource = node("p", undefined, "ed-note");
    briefingSource.id = "local-briefing-source";
    const briefingItems = node("ul", undefined, "el-briefing-items");
    briefingItems.id = "local-briefing-items";
    briefing.append(briefingTitle, briefingSource, briefingItems);

    const report = node("div");
    report.hidden = true;
    const consumption = node("section", undefined, "ed-card el-consumption");
    const reportHeading = node("div", undefined, "el-consumption-heading");
    const reportTitle = node("h2", "Tagesverbrauch");
    reportTitle.tabIndex = -1;
    const reportDate = node("p", undefined, "ed-measurement-date");
    reportDate.id = "local-measurement-date";
    const dayField = node("div", undefined, "ed-field");
    const dayLabel = node("label", "Messtag auswählen");
    const daySelect = node("select", undefined, "ed-input");
    daySelect.id = "local-day";
    dayLabel.htmlFor = daySelect.id;
    daySelect.addEventListener("change", () => {const date = daySelect.value;if (date) void change(() => service.selectDay(date), "Der Messtag wird angezeigt …", "Der ausgewählte Messtag wird angezeigt.");});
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
    for (const text of ["Beginn", "Verbrauch", "Qualität"]) {
      const cell = node("th", text); cell.scope = "col"; headerRow.append(cell);
    }
    tableHead.append(headerRow);
    const tableBody = node("tbody");
    table.append(tableHead, tableBody);
    tableWrap.append(table);
    tableDetails.append(tableWrap);
    const historyPanel = node("section", undefined, "el-history");
    historyPanel.id = "local-history";
    const historyTitle = node("h3", "Dein Verbrauch im Verlauf");
    historyTitle.id = "local-history-title";
    historyTitle.tabIndex = -1;
    historyPanel.setAttribute("aria-labelledby", historyTitle.id);
    historyPanel.append(historyTitle, dayField, graph, coverage, dataNote, costDetails, tableDetails);
    const showHistory = button("Verlauf ansehen", () => {
      if (!active || busy || state.settings?.simpleView !== true) return;
      historyExpanded = !historyExpanded;
      paint();
      const target = historyExpanded ? historyTitle : showHistory;
      target.focus({preventScroll: true});
      target.scrollIntoView({block: "start", behavior: "instant"});
    });
    showHistory.id = "local-show-history";
    showHistory.setAttribute("aria-controls", historyPanel.id);
    controls.push(showHistory);
    const comparisonValue = node("strong");
    const comparisonDate = node("small");
    const peakValue = node("strong");
    const peakTime = node("small");
    const showWall = button(undefined, () => openWall(true));
    showWall.classList.add("el-advanced-option");
    showWall.id = "local-open-wall";
    showWall.setAttribute("aria-controls", "local-wall");
    showWall.append(navigationIcon("display"), node("span", "Daueransicht öffnen"));
    controls.push(showWall);
    const dayMetrics = node("div", undefined, "el-day-metrics");
    report.id = "local-daily-consumption";
    const intervalsCard = node("section", undefined, "ed-card el-consumption");
    intervalsCard.id = "local-interval-card";
    const intervalsTitle = node("h2", "15-Minuten-Verbrauch");
    const intervalsIntro = node("p", undefined, "ed-note");
    intervalsIntro.id = "local-overview-interval-status";
    const latestInterval = node("p");latestInterval.id = "local-overview-last-interval";
    const liveValue = node("p", undefined, "ed-total");liveValue.id = "local-live-value";
    const intervalContent = node("div");
    intervalContent.append(intervalsIntro, latestInterval, showHistory, historyPanel);
    intervalsCard.append(intervalsTitle, liveValue, intervalContent);
    const minimalDemoExit = button("Zu meinen Daten", enterOwnOverview, true);
    minimalDemoExit.id = "local-demo-own-entry";
    controls.push(minimalDemoExit);
    let liveExpiry;
    if (demoOnly) {
      const hero = node("section", undefined, "el-overview-card");
      const figures = node("div", undefined, "el-overview-figures el-house-preview-content");
      figures.append(reportTitle, metricLabel, total, reportDate);
      const overviewTop = node("div", undefined, "el-overview-top");
      if (isAndroid) {
        addHousePreview(overviewTop, "local-house-preview");
        figures.append(showWall);
        overviewTop.append(figures);
      } else overviewTop.append(figures, showWall);
      const comparison = node("section", undefined, "el-day-metric el-reference-metric");
      comparison.append(node("h2", "Vorwochentag"), comparisonValue, comparisonDate);
      const peak = node("section", undefined, "el-day-metric");
      peak.append(node("h2", "Höchste Leistung"), peakValue, peakTime);
      dayMetrics.append(comparison, peak);
      hero.append(overviewTop, dayMetrics);
      if (!isAndroid) hero.append(cost);
      else figures.append(cost);
      figures.append(minimalDemoExit);
      report.append(hero);
    } else {
      reportHeading.append(reportTitle, reportDate);
      if (nativeHousehold) {
        const overviewTop = node("div", undefined, "el-overview-top el-own-overview-top");
        addHousePreview(overviewTop, "local-house-preview");
        const figures = node("div", undefined, "el-house-preview-content");
        figures.append(reportHeading, metricLabel, total);
        overviewTop.append(figures);
        consumption.append(overviewTop);
      } else consumption.append(reportHeading, metricLabel, total);
      consumption.append(cost);
      consumption.append(showWall);
      consumption.append(minimalDemoExit);
      report.append(consumption);
    }
    const showHints = button("Hinweise des Agenten ansehen", () => navigateTo("agent"));
    showHints.id = "local-show-agent";
    controls.push(showHints);
    const reportActions = node("div", undefined, "ed-actions");
    reportActions.classList.add("el-advanced-option");
    reportActions.append(showHints);
    if (demoOnly) report.append(reportActions);
    else consumption.append(reportActions);
    const agent = node("section", undefined, "ed-card ed-agent");
    const agentHelp = detail("Wie arbeitet der Agent?");agentHelp.id = "local-agent-help";
    agentHelp.append(node("p", "Er erklärt deine Messwerte und vergleicht passende Tage mit der Vorwoche. Alles wird auf diesem Gerät berechnet; dafür werden keine Daten an einen KI-Dienst gesendet.", "ed-note"));
    agent.append(node("span", "Auswertung auf diesem Gerät", "ed-agent-label"), node("h2", "Dein Energie-Agent"));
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
    const agentQuality = node("p", undefined, "ed-note el-quality-label");agentQuality.id="local-agent-quality";
    const quickHint = node("section", undefined, "el-basic-agent-hint");quickHint.id = "local-basic-agent-hint";
    const quickHintTitle = node("h3");quickHintTitle.id = "local-basic-agent-title";
    const quickHintText = node("p");quickHintText.id = "local-basic-agent-text";
    const quickHintAction = button("Verbrauch ansehen", () => {if (demoTour === "agent") {demoTour = "backup";navigateTo("data");} else navigateTo("overview");}, true);quickHintAction.id = "local-basic-agent-action";controls.push(quickHintAction);
    quickHint.append(quickHintTitle, quickHintText, quickHintAction);
    const hints = node("ul", undefined, "ed-hints");
    hints.id = "local-insights";
    const hintDetails = detail("Weitere Hinweise ansehen");
    hintDetails.id = "local-detailed-hints";
    hintDetails.children[0].id = "local-more-hints";
    hintDetails.append(hints);
    agent.append(quickHint, agentQuality, agentStatus, agentLabel, hintDetails, agentHelp);
    const trial = node("section", undefined, "ed-card el-night-trial el-advanced-option");
    trial.id = "local-night-trial";
    const trialTitle = node("h2", "Nachtverbrauch beobachten");
    trialTitle.id = "local-night-trial-title";
    trial.setAttribute("aria-labelledby", trialTitle.id);
    const trialDemo = node("p", "Simulation · 14 erfundene Messtage. Das Beispiel zeigt keine echte Ersparnis.", "el-demo-notice");
    trialDemo.id = "local-night-trial-demo";
    const trialSummary = node("p", "Sieben Nächte von 00:00 bis 05:00 Uhr mit der Vorwoche vergleichen. Die App schaltet keine Geräte. Notwendige Geräte bleiben unverändert.");
    trialSummary.id = "local-night-trial-summary";
    const trialHelp = detail("So läuft der Versuch");
    trialHelp.id = "local-night-trial-help";
    const trialPlan = node("div");
    trialPlan.id = "local-night-trial-plan";
    trialPlan.append(node("p", "Wir vergleichen den durchschnittlichen Verbrauch pro Nacht von 00:00 bis 05:00 Uhr. Im eigenen Haushalt zählen die sieben Nächte vor dem Starttag und die sieben Nächte ab dem nächsten Kalendertag. Der Starttag bleibt frei. Alle Zeiten gelten für Österreich."));
    const trialSteps = node("ol", undefined, "el-trial-steps");
    for (const step of ["Starte den Versuch bewusst. Die App schaltet keine Geräte und ruft dabei keine neuen Messwerte ab.", "Beobachte einen freiwilligen kleinen Wechsel, etwa ob unnötige Beleuchtung nachts aus bleibt. Kühlung, Heizung, medizinische Geräte und notwendige Versorgung bleiben unverändert.", "Sobald die sieben Tage vorbei und die passenden vollständigen Werte vorhanden sind, kannst du den Vergleich hier ansehen. Ein Unterschied allein beweist keine Einsparung durch deine Änderung."]) trialSteps.append(node("li", step));
    trialPlan.append(trialSteps);
    trialHelp.append(trialPlan);
    const trialStatus = node("h3");
    trialStatus.id = "local-night-trial-status";
    trialStatus.tabIndex = -1;
    const trialText = node("p");
    trialText.id = "local-night-trial-text";
    const trialCounts = node("p", undefined, "ed-note");
    trialCounts.id = "local-night-trial-counts";
    const trialStorage = node("p", undefined, "ed-note");
    trialStorage.id = "local-night-trial-storage";
    const trialEligibility = node("p", undefined, "ed-note");
    trialEligibility.id = "local-night-trial-eligibility";
    const trialStart = button("Sparversuch starten", () => {
      if (!active || busy || state.settings?.agentEnabled === false || state.settings?.nightTrial || state.trialEligibility?.canStart !== true || typeof service.startNightTrial !== "function") return;
      const demo = state.source === "demo" || state.demo === true;
      void change(() => service.startNightTrial(), demo ? "Der Beispielversuch wird vorbereitet …" : "Dein Sparversuch wird gestartet …", demo ? "Der Beispielversuch ist bereit. Alle verglichenen Werte sind erfunden." : "Der Sparversuch ist geplant. Die erste Beobachtungsnacht beginnt um Mitternacht.", trialStatus);
    }, true);
    trialStart.id = "local-night-trial-start";
    trialStart.setAttribute("aria-describedby", trialSummary.id + " " + trialEligibility.id);
    const trialStop = button("Sparversuch beenden", () => {
      if (!active || busy || !state.settings?.nightTrial) return;
      trialStopOpen = true;paint();trialStopTitle.focus();
    });
    trialStop.id = "local-night-trial-stop";
    const trialActions = node("div", undefined, "ed-actions");
    trialActions.append(trialStart, trialStop);
    const trialStopPanel = node("div", undefined, "ed-erase");
    trialStopPanel.id = "local-night-trial-stop-confirmation";
    const trialStopTitle = node("h3", "Sparversuch wirklich beenden?");
    trialStopTitle.id = "local-night-trial-stop-title";
    trialStopTitle.tabIndex = -1;
    const trialKeep = button("Weiter beobachten", () => {if (!active || busy) return;trialStopOpen = false;paint();trialStop.focus();});
    trialKeep.id = "local-night-trial-cancel-stop";
    const trialConfirm = button("Ja, Versuch beenden", () => {
      if (!active || busy || !trialStopOpen || !state.settings?.nightTrial || typeof service.stopNightTrial !== "function") return;
      void change(() => service.stopNightTrial(), "Der Sparversuch wird beendet …", "Der Sparversuch ist beendet. Gespeicherte Messwerte wurden dadurch nicht gelöscht.", trialStatus);
    });
    trialConfirm.id = "local-night-trial-confirm-stop";
    const stopActions = node("div", undefined, "ed-actions");
    stopActions.append(trialKeep, trialConfirm);
    trialStopPanel.append(trialStopTitle, node("p", "Dabei wird nur der Versuchsplan entfernt. Deine gespeicherten Messwerte werden dadurch nicht gelöscht."), stopActions);
    controls.push(trialStart, trialStop, trialKeep, trialConfirm);
    trial.append(trialTitle, trialDemo, trialSummary, trialStatus, trialText, trialCounts, trialEligibility, trialActions, trialStopPanel, trialStorage, trialHelp);
    const externalAgent = node("section", undefined, "ed-card");
    const hasTestAgent = isAndroid && typeof platform?.createTestAgent === "function";
    externalAgent.append(node("h2", hasTestAgent ? "Zusatzagent ausprobieren" : "Externer Agent – für später"),
      node("p", hasTestAgent ? "Der auf diesem Gerät simulierte Zusatzagent erhält nach dem Antippen drei Angaben: den Tagesverbrauch in kWh sowie die Anzahl der vorhandenen und der erwarteten Viertelstunden. Der Testschlüssel liegt bereit." : "Ein externer KI-Dienst ist derzeit nicht verbunden. Diese Funktion ist noch nicht verfügbar. Deine Daten werden nicht an einen solchen Dienst gesendet."));
    const externalButton = button(hasTestAgent ? "Zusatzagent mit Testschlüssel ausprobieren" : "Externer Agent noch nicht verfügbar", () => {void runTestAgent();});
    externalButton.id = "local-external-agent";
    externalButton.disabled = true;
    const testHints = node("ul", undefined, "ed-hints");
    testHints.id = "local-test-agent-insights";
    testHints.setAttribute("aria-live", "polite");
    let testHintsDate = null;
    externalAgent.append(externalButton, testHints);
    if (isAndroid && typeof globalThis.EnergieFlowDemo?.simulateShift === "function") panels.agent.append(makeAgentSimulation());
    panels.agent.append(agent, trial);
    if (!isAndroid || hasTestAgent) panels.agent.append(externalAgent);
    if (isAndroid) {
      const apiOptions = node("details", undefined, "ed-card el-advanced-option");
      apiOptions.id = "local-agent-api";
      const meterApi = button("Netzbetreiber und Abruf prüfen", openMeterGuide);
      meterApi.id = "local-agent-meter-api";
      controls.push(meterApi);
      const requestApi = node("a", "Offizielles API-Portal der Wiener Stadtwerke öffnen", "ed-button");
      requestApi.id = "local-agent-provider-portal";
      requestApi.href = "https://api-portal.wienerstadtwerke.at/portal/auth/login";
      requestApi.rel = "noreferrer";
      const providerActions = node("div", undefined, "ed-actions");
      providerActions.append(meterApi);
      if (!demoOnly || exampleProfile.id === "wienernetze") providerActions.append(requestApi);
      apiOptions.append(node("summary", "API-Verbindung"), node("h3", "Messwerte vom Netzbetreiber"),
        node("p", demoOnly && exampleProfile.id === "netz-noe" ? "Hier werden nur erfundene NÖ-Beispieltage ausgewertet. Ein echter Netz-Niederösterreich-Zugang ist nicht verbunden." : "Prüfe zuerst deinen Netzbetreiber. Für Wien kannst du das offizielle API-Portal im Browser aufrufen. Der direkte Messwertabruf in dieser Android-Version ist noch nicht angebunden."), providerActions,
        node("h3", "Externer Zusatzagent"), node("p", "Eigener Zugang, getrennt vom Netzbetreiber. In dieser Android-Version kannst du den Zusatzagenten mit Beispieldaten testen. Ein Anschluss an einen externen Dienst ist vorbereitet."));
      panels.agent.append(apiOptions);
    }

    function makeAgentSimulation() {
      const card = node("section", undefined, "ed-card el-agent-simulation el-advanced-option");
      card.id = "local-agent-simulation";
      const toggle = node("input");
      toggle.type = "checkbox";toggle.id = "local-agent-shift";
      const label = node("label", undefined, "el-check");
      label.append(toggle, node("span", "Eine Verbrauchsspitze von 18 auf 13 Uhr verschieben"));
      controls.push(toggle);
      const figure = node("figure");
      const chart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chart.setAttribute("viewBox", "0 0 310 120");
      chart.setAttribute("role", "img");chart.setAttribute("aria-label", "Simulierter Tagesverlauf von Verbrauch und Solarerzeugung in Kilowatt");
      function line(y, text) {
        const grid = document.createElementNS("http://www.w3.org/2000/svg", "line");
        for (const [k,v] of Object.entries({x1:26,x2:305,y1:y,y2:y,class:"el-agent-grid"})) grid.setAttribute(k, v);
        const value = document.createElementNS("http://www.w3.org/2000/svg", "text");
        value.setAttribute("x","2");value.setAttribute("y",y+3);value.textContent=text;
        chart.append(grid, value);
      }
      line(17,"2,5");line(60,"1,25");line(103,"0");
      const production = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      production.setAttribute("class","el-agent-solar");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      use.setAttribute("class","el-agent-use");
      chart.append(production,use);
      const axis = node("div", undefined, "el-agent-chart-axis");
      for (const time of ["00:00","06:00","12:00","18:00","24:00"]) axis.append(node("span",time));
      const result = node("p");result.id = "local-agent-sim-result";result.setAttribute("role","status");
      function render() {
        const run = EnergieFlowDemo.simulateShift(toggle.checked);
        const points = key => run.slots.map((slot,i)=> (26 + i * 279 / 95).toFixed(1) + "," + (103 - slot[key] * 86 / 2500).toFixed(1)).join(" ");
        use.setAttribute("points",points("consumptionW"));
        production.setAttribute("points",points("productionW"));
        result.textContent = "Netzbezug im Beispiel: " + metricNumber.format(run.gridKwh) + " kWh am Tag.";
      }
      toggle.addEventListener("change", render);
      figure.append(node("figcaption", "Tagesverlauf in kW · Verbrauch (Lila), Photovoltaik (Grün gestrichelt)"),chart,axis);
      card.append(node("h2","Simulation: Strom zur Sonnenzeit nutzen"), node("p","Erfundener Haushalt mit Photovoltaik, ohne Speicher. Die Verbrauchsmenge bleibt gleich."), label, figure, result);
      render();
      return card;
    }

    const contractCard = node("section", undefined, "ed-card");
    const scanCard = node("section", undefined, "ed-card");
    scanCard.id = "local-contract-scan-card";
    scanCard.append(node("h2", "Stromrechnung scannen"));
    const contractDemo = demoOnly
      ? node("div")
      : node("p", "Du siehst ein Beispiel. Dein eigener Vertrag bleibt dabei ausgeblendet. Kehre zur lokalen Übersicht zurück, um Vertragsdaten einzutragen.", "el-storage-status");
    contractDemo.id = "local-contract-demo";
    if (demoOnly) {
      const sample = node("dl", undefined, "el-contract-sample");
      sample.append(node("dt", "Stromanbieter"), node("dd", "Musterstrom"), node("dt", "Tarif"), node("dd", "Haushalt Beispiel"), node("dt", "Netzbetreiber"), node("dd", exampleProfile.id === "netz-noe" ? "Netz Niederösterreich · Beispiel" : "Musternetz"));
      contractDemo.append(node("p", "Alle Angaben sind erfunden.", "ed-note"), sample);
      if (isAndroid && typeof platform?.openHousehold === "function") {
        const openContract = button("Meinen Vertrag eintragen", () => {void switchHousehold({openContract:true});}, true);
        openContract.id = "local-open-own-contract";
        controls.push(openContract);
        const actions = node("div", undefined, "ed-actions");
        actions.append(openContract);
        contractDemo.append(actions);
      }
    }
    const contractForm = node("form");
    contractForm.id = "local-contract-form";
    contractForm.autocomplete = "off";
    const contractInputs = {};
    const contractFields = node("div", undefined, "el-contract-grid");
    for (const [name, labelText, type] of [["supplier", "Stromanbieter / Firma", "text"], ["tariff", "Tarifname", "text"], ["networkOperator", "Netzbetreiber", "text"], ["contractNumber", "Vertragsnummer (freiwillig)", "text"], ["validFrom", "Vertragsbeginn (freiwillig)", "date"], ["validUntil", "Vertragsende (freiwillig)", "date"]]) {
      const field = node("div", undefined, "ed-field");
      if (type === "date") field.classList.add("el-advanced-option");
      const label = node("label", labelText);
      const input = node("input", undefined, "ed-input");
      input.id = "local-contract-" + name;
      input.type = type;
      input.autocomplete = "off";
      if (type === "text") {
        input.maxLength = contractTextLimit;
        input.setAttribute("aria-describedby", "local-contract-limit");
      }
      label.htmlFor = input.id;
      function markContractEdited() {
        contractDirty = true;contractFeedback.textContent = "";input.removeAttribute("aria-invalid");

      }
      input.addEventListener("input", markContractEdited);
      contractInputs[name] = input;
      controls.push(input);
      field.append(label, input);
      if (name === "supplier" || name === "networkOperator") {
        const choices = name === "supplier" ? globalThis.EnergyOperatorDirectory?.suppliers || [] :
          (globalThis.EnergyMeterCatalog?.operators?.() || []).filter(entry => !["unknown", "other"].includes(entry.id)).map(entry => entry.label);
        if (choices.length) {
          const list = detail(name === "supplier" ? "Österreichische Stromlieferanten anzeigen" : "Österreichische Netzbetreiber anzeigen");
          const selectLabel = node("label", name === "supplier" ? "Stromlieferant aus der Liste" : "Netzbetreiber aus der Liste");
          const choice = node("select", undefined, "ed-input");
          choice.id = "local-contract-choices-" + name;selectLabel.htmlFor = choice.id;
          const options = choices.map(label => {const option = node("option", label);option.value = label;return option;});
          const placeholder = node("option", "Bitte auswählen");placeholder.value = "";
          choice.append(placeholder, ...options);
          choice.addEventListener("change", () => {if (choice.value) {input.value = choice.value;markContractEdited();}});
          const official = node("a", name === "supplier" ? "Aktuelle Lieferanten bei E-Control" : "Aktuelle Netzbetreiber bei E-Control");
          official.href = name === "supplier" ? "https://www.e-control.at/de/konsumenten/anbieter-uebersicht" :
            "https://www.e-control.at/de/konsumenten/strom-und-gasnetzbetreiber-finden";
          official.rel = "noopener noreferrer";
          if (!isAndroid) official.target = "_blank";
          list.append(selectLabel, choice, official);
          controls.push(choice);field.append(list);
        }
      }
      contractFields.append(field);
    }
    const saveContract = node("button", "Vertragsdaten übernehmen", "ed-button ed-primary");
    saveContract.type = "submit";
    saveContract.id = "local-save-contract";
    controls.push(saveContract);
    const contractFeedback = node("p", undefined, "ed-status el-feedback el-inline-feedback");
    contractFeedback.id = "local-contract-status";
    const contractLimit = node("p", "Höchstens 200 Zeichen pro Textfeld. Du kannst Angaben auch frei lassen.", "ed-note");
    contractLimit.id = "local-contract-limit";
    const scanContract = button("Vertrag oder Stromrechnung scannen", () => {
      if (openOwn) {void switchHousehold({openContract:true,contractScan:true});return;}
      if (returnToWelcome && (demoOnly || state.demo)) {returnToWelcome();return;}
      openContractScan();
    }, true);
    scanContract.id = isAndroid && demoOnly ? "local-open-own-contract-scan" : "local-contract-scan";
    scanContract.setAttribute("aria-controls", "local-contract-scan-host");
    controls.push(scanContract);
    scanCard.append(scanContract);
    const scanUnavailable = node("p", "Die Texterkennung ist hier gerade nicht verfügbar.", "ed-note");
    scanCard.append(scanUnavailable);
    const savedContract = node("dl", undefined, "el-contract-sample");
    savedContract.id = "local-contract-confirmed";
    const contractStorageNote = node("p", undefined, "ed-note");
    contractForm.append(node("h3", "Manuelle Dateneingabe"), contractLimit, contractFields, contractStorageNote, saveContract, contractFeedback);
    contractForm.addEventListener("submit", event => {
      event.preventDefault();
      if (busy || state.source === "demo" || state.demo) return;
      const tooLong = Object.values(contractInputs).find(input => input.type === "text" && input.value.length > contractTextLimit);
      if (tooLong) {
        const notice = messageFor({code: "invalid-contract-length"});
        tooLong.setAttribute("aria-invalid", "true");tooLong.focus();
        contractFeedback.textContent = notice;contractFeedback.classList.toggle("ed-error", true);
        setMessage(notice, true);return;
      }
      if (!contractForm.reportValidity()) return;
      const fields = Object.fromEntries(Object.entries(contractInputs).map(([name, input]) => [name, input.value.trim()]));
      saveContractFields(fields);
    });
    function saveContractFields(fields, focusAfter) {
      void change(() => service.saveContract(fields), "Die Vertragsdaten werden übernommen …", "Die Vertragsdaten wurden in deine lokale Übersicht übernommen.", focusAfter, "contract", contractFeedback);
    }
    contractCard.append(node("h2", demoOnly ? "Beispiel für einen Stromvertrag" : "Mein Stromvertrag"), contractDemo, savedContract);
    if (!demoOnly) {
      contractCard.append(contractForm);
      if (nativeHousehold) {
        const nextStep = button("Weiter zum Stromanschluss", openMeterGuide);
        nextStep.id = "local-contract-next";
        nextStep.classList.add("el-regular-contract-next");
        controls.push(nextStep);
        contractCard.append(nextStep);
      }
    }
    const contractScanHost = node("div");
    contractScanHost.id = "local-contract-scan-host";contractScanHost.hidden = true;
    panels.contract.append(contractScanHost, scanCard, contractCard);

    function contractScanAvailable() {
      return !demoOnly && !state.demo && state.source !== "demo" &&
        (!isAndroid || typeof platform?.invoiceCapture === "function") && typeof globalThis.EnergyInvoiceView?.mountContract === "function" &&
        typeof globalThis.EnergyInvoiceParser?.parseContract === "function" && typeof globalThis.EnergyInvoiceOcr?.recognize === "function";
    }
    function closeContractScan(focus = false) {
      contractScanView?.destroy();contractScanView = null;contractScanHost.hidden = true;
      if (active) {paint();if (focus) scanContract.focus();}
    }
    function openContractScan() {
      if (!active || busy || contractScanView || currentTab !== "contract" || !contractScanAvailable()) return;
      const simpleView = isSimpleView();
      try {
        contractScanView = EnergyInvoiceView.mountContract(contractScanHost, {
          capture: platform?.invoiceCapture,
          applyLabel: simpleView ? "Ausgewählte Angaben übernehmen" : undefined,
          current: Object.fromEntries(Object.entries(contractInputs).map(([key, input]) => [key, input.value])),
          onClose: () => closeContractScan(true),
          onApply: fields => {
            if (!contractScanView || !active) return;
            if (simpleView) {
              closeContractScan();
              saveContractFields({...state.contract, ...fields}, scanContract);
              return;
            }
            for (const [key, value] of Object.entries(fields)) contractInputs[key].value = value;
            contractDirty = true;
            closeContractScan();
            contractFeedback.textContent = "Vorschläge im Formular. Prüfe sie und tippe danach auf „Vertragsdaten übernehmen“.";
            contractFeedback.classList.toggle("ed-error", false);
            saveContract.focus();
          }
        });
        paint();
        contractScanView.focus({preventScroll: true});
        if (!setupStage) contractScanHost.scrollIntoView({block: "start", behavior: "instant"});
      } catch (_) {
        closeContractScan(true);
        setMessage("Die Texterkennung konnte nicht geöffnet werden. Unter „Erweiterte Ansicht“ kannst du die Vertragsdaten eingeben.", true);
      }
    }

    // Session-only guidance. The explicit check uses bundled capabilities, not a network request.
    const meterCatalog = globalThis.EnergyMeterCatalog;
    const guideApiAvailable = !isAndroid && !demoOnly && !passkeyProtected && (!temporaryOnly || platform?.sessionApiAvailable === true) && typeof onApi === "function";
    let guideAvailable = false, guideOperator = demoOnly && exampleProfile.id === "netz-noe" ? "netz-noe" : "unknown", guideModel = "unknown", guideQuery = "", guideRegion = "all";
    let guideChecked = false, guideResultAction = null;
    let readinessIdentity = null, readinessDevice = "unknown", readinessInterval = "unknown", readinessDelivery = "unknown";
    let guideTouched = false, invoiceReadGeneration = 0, invoiceReadFailed = false, invoiceReading = false, nativeSetupRequested = false, confirmedNativeSetup = null;
    let guideButtons = [], guideLinks = [];
    const meterGuide = node("section", undefined, "ed-card el-meter-guide");
    meterGuide.id = "local-meter-guide";
    const meterGuideTitle = node("h2", isAndroid ? "Eigene Werte einrichten" : "Deinen Zähler verbinden");
    meterGuideTitle.id = "local-meter-guide-title";
    meterGuideTitle.tabIndex = -1;
    meterGuide.setAttribute("aria-labelledby", meterGuideTitle.id);
    const guideNote = node("p", isAndroid ? "Bereite deinen Anschluss mit der Stromrechnung vor. Die App prüft hier, welche Zugänge sie unterstützt. Dein Zähler wird dadurch noch nicht verbunden." : "Diese Auswahl zeigt Verbindungsmöglichkeiten. Sie verbindet noch keinen Zähler und ändert deine Vertragsdaten nicht.", "ed-note");
    guideNote.id = "local-meter-guide-note";
    guideNote.classList.add("el-pro-details");
    const nativeInvoices = isAndroid && !nativeHousehold && platform?.invoices && ["capture", "read", "save", "clear"].every(name => typeof platform.invoices[name] === "function") ? platform.invoices : null;
    const householdInvoiceCapture = nativeHousehold && typeof platform?.invoiceCapture === "function" ? platform.invoiceCapture : null;
    const invoiceEntry = node("section", undefined, "ei-entry");
    invoiceEntry.id = "local-invoice-entry";
    invoiceEntry.append(node("h3", isAndroid ? "Rechnung zur Hand?" : "Angaben aus deiner Stromrechnung"), node("p", "Ein Foto kann das Abtippen erleichtern. Die Erkennung läuft lokal. Danach prüfst und bestätigst du Stromzählpunkt und Netzbetreiber selbst.", "ed-note"));
    const confirmedSetupCard = node("section", undefined, "ei-saved");
    confirmedSetupCard.id = "local-onboarding-confirmed";
    const confirmedOperator = node("p"), confirmedMeter = node("p", undefined, "ei-meter-full");
    confirmedOperator.id = "local-confirmed-operator";confirmedMeter.id = "local-confirmed-meter";
    confirmedSetupCard.append(node("h3", "Bestätigte Anschlussangaben"), confirmedOperator, confirmedMeter);
    const setupReadStatus = node("p", undefined, "ed-note");
    setupReadStatus.id = "local-onboarding-status";setupReadStatus.setAttribute("role", "status");
    const invoiceOpen = button("Rechnung übernehmen", () => {
      const prepared = nativeInvoices ? confirmedNativeSetup : nativeHousehold ? confirmedInvoice(state.invoiceSetup) : null;
      openInvoice(isAndroid && !prepared ? "file" : undefined);
    }, !isAndroid);
    invoiceOpen.id = "local-invoice-open";
    const startCamera = button("Rechnung fotografieren", () => openInvoice("camera"), true);
    startCamera.id = "local-setup-photo";
    const startManual = button("Netzbetreiber eingeben", () => {
      if (!active || busy || !guideAvailable) return;
      guideChecked = false;renderMeterGuide();
      guideSearch.open = true;searchInput.focus();
    });
    startManual.id = "local-setup-manual";
    const skipSetup = button(demoOnly ? "Beispiel ansehen" : "Zur Übersicht", () => {
      if (!active || busy) return;
      if (setupStage === 1) goToSetupStage(2);
      else navigateTo("overview");
    });
    skipSetup.id = "local-setup-skip";
    const copySetup = button("In eigene Übersicht übernehmen", () => {
      if (confirmedNativeSetup) void switchHousehold({invoiceProposal:confirmedNativeSetup});
    });
    copySetup.id = "local-setup-copy";
    controls.push(invoiceOpen, startCamera, startManual, skipSetup, copySetup);
    if (isAndroid) {
      const setupActions = node("div", undefined, "ed-actions");
      setupActions.append(startCamera, invoiceOpen, startManual, skipSetup);
      confirmedSetupCard.append(copySetup);
      if (nativeInvoices) invoiceEntry.append(node("p", "Bestätigte Angaben bleiben verschlüsselt auf diesem Gerät und getrennt vom Beispiel.", "ed-note"));
      invoiceEntry.append(confirmedSetupCard, setupReadStatus, setupActions);
    } else invoiceEntry.append(invoiceOpen);
    const invoiceHost = node("div");
    invoiceHost.id = "local-invoice-host";invoiceHost.hidden = true;
    function invoiceAvailable() {
      if (!globalThis.EnergyInvoiceView || !globalThis.EnergyInvoiceOcr || !globalThis.EnergyInvoiceParser) return false;
      return Boolean(nativeInvoices) || ((!isAndroid || householdInvoiceCapture) && !demoOnly && state.source !== "demo" && state.demo !== true && typeof service.saveInvoiceSetup === "function" && typeof service.clearInvoiceSetup === "function");
    }
    function confirmedInvoice(setup) {
      if (typeof setup?.meterId !== "string" || !invoiceMeterPattern.test(setup.meterId) || typeof setup.operatorId !== "string" || setup.operatorId === "unknown") return null;
      const operators = meterCatalog?.operators?.();
      const label = Array.isArray(operators) ? operators.find(operator => operator.id === setup.operatorId)?.label : null;
      return typeof label === "string" ? {meterId:setup.meterId, operatorId:setup.operatorId, label} : null;
    }
    function selectConfirmedOperator(setup) {
      guideOperator = setup?.operatorId || "unknown";guideModel = "unknown";guideChecked = false;guideQuery = "";searchInput.value = "";
      renderMeterGuide();
    }
    async function readConfirmedNativeSetup({explicit = false} = {}) {
      if (!nativeInvoices || !active || invoiceReading || (demoOnly && (!explicit || currentTab !== "data"))) return;
      const id = ++invoiceReadGeneration, viewGeneration = generation;
      invoiceReading = true;nativeSetupRequested = explicit || nativeSetupRequested;paint();
      const current = () => active && id === invoiceReadGeneration && (!demoOnly || (generation === viewGeneration && currentTab === "data"));
      try {
        const record = await nativeInvoices.read();
        if (!current()) return;
        const setup = confirmedInvoice(record);
        if (record !== null && !setup) throw new Error("invalid-setup");
        confirmedNativeSetup = setup;invoiceReadFailed = false;
        if (!demoOnly && !guideTouched && !guideChecked) selectConfirmedOperator(setup);
      } catch (_) {
        if (!current()) return;
        confirmedNativeSetup = null;invoiceReadFailed = true;
      } finally {
        if (active && id === invoiceReadGeneration) {invoiceReading = false;paint();}
      }
    }
    function closeInvoice(focus = false) {
      invoiceGeneration++;invoiceView?.destroy();invoiceView = null;invoicePhase = null;invoiceHost.replaceChildren();invoiceHost.hidden = true;
      if (active) {paint();if (focus) invoiceOpen.focus();}
    }
    function openInvoice(initialAction, proposal) {
      if (!active || busy || invoiceView || !invoiceAvailable()) return;
      invoiceReadGeneration++;invoiceReading = false;
      if (meterDocumentsView) closeMeterDocuments();
      resetMeasurementExport();
      if (backupView) closeBackup();
      const requestId = ++invoiceGeneration;
      try {
        const invoiceService = nativeInvoices ? {readInvoiceSetup: () => nativeInvoices.read(), saveInvoiceSetup: fields => nativeInvoices.save(fields), clearInvoiceSetup: () => nativeInvoices.clear()} : service;
        invoiceView = EnergyInvoiceView.mount(invoiceHost, {service: invoiceService, initialAction, proposal,
          initialSetup: nativeInvoices ? undefined : state.invoiceSetup || null,
          capture: nativeInvoices ? options => nativeInvoices.capture(options) : householdInvoiceCapture || undefined,
          storageMode: nativeInvoices ? "android" : nativeHousehold ? state.remembered ? "android-household" : "android-household-memory" : state.remembered ? "profile" : "memory",
          onClose: () => {if (active && requestId === invoiceGeneration) closeInvoice(true);},
          onPhase: phase => {
            if (!active || requestId !== invoiceGeneration || setupStage !== 1) return;
            invoicePhase = phase;paint();
          },
          onSaved: result => {
            if (!active || requestId !== invoiceGeneration) return;
            if (!nativeInvoices && result && Object.prototype.hasOwnProperty.call(result, "invoiceSetup")) state = result;
            const setup = nativeInvoices ? result : result?.invoiceSetup;
            if (nativeInvoices) {
              invoiceReadGeneration++;invoiceReading = false;confirmedNativeSetup = confirmedInvoice(setup);invoiceReadFailed = false;
            }
            selectConfirmedOperator(setup);paint();
            if (setupStage === 1 && setup) {closeInvoice();goToSetupStage(3);}
          }
        });
        invoiceHost.hidden = false;paint();
      } catch (_) {
        invoiceView = null;invoiceHost.replaceChildren();invoiceHost.hidden = true;
        setMessage("Die Rechnungserkennung konnte nicht geöffnet werden. Deine Anschlussangaben wurden nicht geändert.", true);
      }
    }
    const guideStep = node("p", "Schritt 1 von 2 · Netzbetreiber wählen", "el-guide-step");
    guideStep.id = "local-meter-step";
    const guideSelection = node("div");
    guideSelection.id = "local-meter-selection";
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
    guideFields.append(operatorField);
    const modelHelp = detail("Zählermodell angeben (freiwillig)");
    modelHelp.classList.add("el-advanced-option");
    modelHelp.id = "local-meter-model-help";
    modelHelp.append(modelField);
    const checkAvailability = button("Verfügbarkeit in dieser App prüfen", () => {
      if (!active || busy || !guideAvailable || guideChecked) return;
      guideChecked = true;
      renderMeterGuide();
      paintConnection();
      guideResultTitle.focus({preventScroll: true});
      guideResultTitle.scrollIntoView({block: "start", behavior: "instant"});
    }, true);
    checkAvailability.id = "local-meter-check";
    const checkNote = node("p", "Wir prüfen, welche Verbindung diese App bereits unterstützt. Dafür brauchst du weder Passwort noch Zählpunktnummer. Es wird keine Internetabfrage gestartet.", "ed-note");
    checkNote.id = "local-meter-check-note";
    checkAvailability.setAttribute("aria-describedby", checkNote.id);
    const checkActions = node("div", undefined, "ed-actions el-guide-actions");
    checkActions.append(checkAvailability);
    const enterMeter = button("Zählpunkt von Hand eintragen", () => openInvoice("manual", {operatorId:guideOperator}));
    enterMeter.id = "local-setup-enter-meter";
    if (isAndroid) checkActions.append(enterMeter);
    guideSelection.append(guideFields, guideSearch, modelHelp, checkNote, checkActions);
    const guideResult = node("section", undefined, "el-guide-result");
    guideResult.id = "local-meter-result";
    const guideResultTitle = node("h3");
    guideResultTitle.id = "local-meter-result-title";
    guideResultTitle.tabIndex = -1;
    guideResult.setAttribute("aria-labelledby", guideResultTitle.id);
    const guideSummary = node("p");
    guideSummary.id = "local-meter-summary";
    guideSummary.classList.add("el-pro-details");
    guideSummary.setAttribute("role", "status");
    guideSummary.setAttribute("aria-live", "polite");
    guideSummary.setAttribute("aria-atomic", "true");
    const guideScope = node("p", "Geprüft wird der mitgelieferte Stand dieser App. Das ist keine Prüfung beim Netzbetreiber und bestätigt keine Verbindung zu deinem Zähler.", "ed-note");
    guideScope.id = "local-meter-check-scope";
    guideScope.classList.add("el-pro-details");
    function returnToGuideSelection() {
      if (!active || busy || !guideAvailable) return;
      guideChecked = false;
      renderMeterGuide();
      paintConnection();
      operatorSelect.focus({preventScroll: true});
      operatorSelect.scrollIntoView({block: "start", behavior: "instant"});
    }
    const guideNext = button("Beispiel ansehen", () => {
      if (!active || busy || !guideAvailable || !guideChecked) return;
      if (guideResultAction === "choose") returnToGuideSelection();
      else if (guideResultAction === "demo") {if (setupStage === 1) goToSetupStage(2);else openExample();}
      else if (guideResultAction === "api" && guideApiAvailable && guideOperator === "wienernetze") onApi();
    }, true);
    guideNext.id = "local-meter-next";
    const guideBack = button("Netzbetreiber ändern", returnToGuideSelection);
    guideBack.id = "local-meter-back";
    const resultActions = node("div", undefined, "ed-actions el-guide-actions");
    resultActions.append(guideNext, guideBack);
    const guideAdvanced = detail("Weitere Verbindungsmöglichkeiten verstehen");
    guideAdvanced.classList.add("el-advanced-option");
    guideAdvanced.id = "local-meter-advanced";
    const guideAdvice = node("p");
    guideAdvice.id = "local-meter-advice";
    const guideModelNote = node("p", undefined, "ed-note");
    guideModelNote.id = "local-meter-model-note";
    const guideRoutes = node("ul", undefined, "el-connection-routes");
    guideRoutes.id = "local-meter-routes";
    const guideVerified = node("p", undefined, "ed-note");
    guideVerified.id = "local-meter-verified";
    guideVerified.classList.add("el-pro-details");
    guideAdvanced.append(guideAdvice, guideModelNote, guideRoutes);
    const readinessCard = node("section", undefined, "el-readiness");
    readinessCard.id = "local-readiness";
    const readinessTitle = node("h4", "Mögliche Werte");
    readinessTitle.id = "local-readiness-title";
    readinessCard.setAttribute("aria-labelledby", readinessTitle.id);
    const readinessState = node("p", undefined, "el-readiness-status el-pro-details");
    readinessState.id = "local-readiness-status";
    readinessState.setAttribute("role", "status");
    readinessState.setAttribute("aria-live", "polite");
    const readinessList = node("dl", undefined, "el-readiness-list");
    const readinessMeter = node("dd"), readinessValues = node("dd"), readinessTiming = node("dd");
    readinessMeter.id = "local-readiness-meter";readinessValues.id = "local-readiness-values";readinessTiming.id = "local-readiness-timing";
    readinessList.append(node("dt", "Anschluss"), readinessMeter, node("dt", "Werte"), readinessValues, node("dt", "Aktualität"), readinessTiming);
    const readinessNext = node("p", undefined, "el-readiness-next");
    readinessNext.id = "local-readiness-next";
    const readinessWarnings = node("ul", undefined, "ed-note el-pro-details");
    readinessWarnings.id = "local-readiness-warnings";
    const readinessNote = node("p", "Vorbereitung auf diesem Gerät. Eine Auswahl ist keine Datenfreigabe und startet keinen Abruf.", "ed-note");
    readinessNote.id = "local-readiness-note";
    const readinessDetails = detail("Angaben aus dem Portal (freiwillig)");
    readinessDetails.id = "local-readiness-details";
    readinessDetails.classList.add("el-advanced-option");
    const readinessSessionNote = node("p", "Nur wenn du diese Angaben bereits kennst. Es sind unbestätigte eigene Hinweise; sie bleiben nur bis zum Schließen dieser Ansicht und werden nicht gespeichert.", "ed-note");
    readinessSessionNote.id = "local-readiness-session-note";
    function readinessField(id, label, options) {
      const field = node("div", undefined, "ed-field"), text = node("label", label), select = node("select", undefined, "ed-input");
      select.id = id;text.htmlFor = id;select.setAttribute("aria-describedby", readinessSessionNote.id);
      select.append(...options.map(([value, name]) => {const option=node("option", name);option.value=value;return option;}));
      select.value = "unknown";field.append(text, select);controls.push(select);
      return {field, select};
    }
    const readinessPortal = readinessField("local-readiness-interval", "Welche Werte siehst du im Netzbetreiberportal?", [["unknown","Weiß ich noch nicht"],["day","Tageswerte"],["quarter-hour","Viertelstundenwerte"]]);
    const readinessFrequency = readinessField("local-readiness-delivery", "Wie oft werden neue Werte bereitgestellt?", [["unknown","Weiß ich noch nicht"],["day","Täglich"],["month","Monatlich"]]);
    const readinessConfiguration = detail("Technische Zählerkonfiguration (freiwillig)");
    const readinessType = readinessField("local-readiness-device", "Konfiguration auf deinen Unterlagen", [["unknown","Weiß ich noch nicht"],["IME","IME · erweiterte Funktionen"],["IMS","IMS · Standardfunktionen"],["DSZ","DSZ · digitaler Standardzähler"],["NONSMART","NONSMART"],["LPZ","LPZ · Lastprofilzähler"],["PAUSCHAL","Pauschal"]]);
    readinessConfiguration.append(node("p", "Die Konfiguration ist nicht die Zählermarke. Du musst dafür nicht zum Zähler gehen.", "ed-note"), readinessType.field);
    readinessDetails.append(readinessSessionNote, readinessPortal.field, readinessFrequency.field, readinessConfiguration);
    readinessCard.append(readinessTitle, readinessState, readinessList, readinessNext, readinessWarnings, readinessNote, readinessDetails);
    // Keep the existing primary action close to the focused result heading;
    // optional capability details must not push it behind mobile navigation.
    guideResult.append(guideResultTitle, resultActions, readinessCard, guideSummary, guideScope, guideVerified, guideAdvanced);
    const guideCancel = button("Zur Übersicht", () => {
      if (!active || busy) return;
      if (setupStage === 1) goToSetupStage(2);
      else navigateTo("overview");
    });
    guideCancel.id = "local-meter-cancel";
    const guideFooter = node("div", undefined, "ed-actions el-guide-actions");
    guideFooter.append(guideCancel);
    const operatorDirectoryLink = node("a", "Aktuelle Netzbetreiber bei E-Control", "ed-button");
    operatorDirectoryLink.href = "https://www.e-control.at/de/konsumenten/strom-und-gasnetzbetreiber-finden";
    operatorDirectoryLink.rel = "noopener noreferrer";
    if (!isAndroid) operatorDirectoryLink.target = "_blank";
    guideFooter.append(operatorDirectoryLink);
    const guideSession = node("p", "Du kannst jederzeit zur Übersicht zurück. Deine Auswahl bleibt bis zum Schließen oder Neuladen dieser Ansicht erhalten.", "ed-note");
    const meterDocumentsEntry = node("section", undefined, "ei-entry");
    meterDocumentsEntry.id = "local-meter-documents-entry";
    const meterScanButton = button("Code am Zähler scannen", () => openMeterDocuments("scan"), true);
    meterScanButton.id = "local-meter-code-scan";
    const meterPhotosButton = button("Zählerfoto und Unterlagen", () => openMeterDocuments("documents"));
    meterPhotosButton.id = "local-meter-photos";
    controls.push(meterScanButton, meterPhotosButton);
    const meterDocumentActions = node("div", undefined, "ed-actions");
    meterDocumentActions.append(meterScanButton, meterPhotosButton);
    meterDocumentsEntry.append(node("h3", "Direkt am Zähler"), meterDocumentActions);
    const meterDocumentsHost = node("div");
    meterDocumentsHost.id = "local-meter-documents-host";meterDocumentsHost.hidden = true;
    function meterDocumentsAvailable() {
      return nativeHousehold && !state.demo && typeof platform?.invoiceCapture === "function" &&
        typeof globalThis.EnergyMeterDocumentsView?.mount === "function" && platform?.meterDocuments?.available?.() === true;
    }
    function closeMeterDocuments() {
      meterDocumentsView?.destroy();meterDocumentsView = null;
      meterDocumentsHost.replaceChildren();meterDocumentsHost.hidden = true;
      if (active) paint();
    }
    function openMeterDocuments(initialAction) {
      if (!active || busy || meterDocumentsView || !meterDocumentsAvailable()) return;
      resetMeasurementExport();
      if (invoiceView) closeInvoice();
      if (backupView) closeBackup();
      let confirmedDuringVisit = false;
      try {
        meterDocumentsView = EnergyMeterDocumentsView.mount(meterDocumentsHost, {
          port:platform.meterDocuments,capture:platform.invoiceCapture,initialAction,
          initialSetup:state.invoiceSetup || null,operators:meterCatalog.operators().filter(entry => entry.id !== "unknown"),
          onClose:() => {
            if (!active) return;
            closeMeterDocuments();
            if (setupStage === 1 && confirmedDuringVisit && state.invoiceSetup) goToSetupStage(3);
            else meterScanButton.focus();
          },
          onConfirmSetup:async (fields,{signal} = {}) => {
            if (!active || !meterDocumentsView || busy || signal?.aborted) throw new Error("inactive-view");
            state = await service.saveInvoiceSetup({...fields,confirmed:true});
            if (!active || !meterDocumentsView) return;
            confirmedDuringVisit = true;
            guideTouched = false;selectConfirmedOperator(state.invoiceSetup);paint();
          }
        });
        paint();meterDocumentsView.focus();
        meterDocumentsHost.scrollIntoView({block:"start",behavior:"instant"});
      } catch (_) {
        closeMeterDocuments();setMessage("Der Zählerscan konnte nicht geöffnet werden. Bitte versuche es erneut.",true);
      }
    }
    meterGuide.append(meterGuideTitle, guideNote, invoiceEntry, meterDocumentsEntry, guideStep, guideSelection, guideResult, guideFooter, guideSession);

    function fillGuideSelect(select, choices, value, fallback = "unknown") {
      if (!Array.isArray(choices) || !choices.length || choices.length > 250 ||
          !choices.some(choice => choice?.id === fallback) ||
          choices.some(choice => typeof choice?.id !== "string" || typeof choice?.label !== "string")) throw new Error("catalog-unavailable");
      select.replaceChildren(...choices.map(choice => {const option = node("option", choice.label);option.value = choice.id;return option;}));
      const selected = choices.some(choice => choice.id === value) ? value : fallback;
      select.value = selected;
      return selected;
    }
    function resetReadinessHints() {
      readinessDevice = readinessInterval = readinessDelivery = "unknown";
      readinessType.select.value = readinessPortal.select.value = readinessFrequency.select.value = "unknown";
      readinessDetails.open = readinessConfiguration.open = false;
    }
    function renderReadiness() {
      const demo = demoOnly || state.demo === true || state.source === "demo";
      readinessCard.hidden = demo || !guideChecked || !guideAvailable;
      if (demo) {
        readinessIdentity = null;resetReadinessHints();
        readinessState.textContent = readinessMeter.textContent = readinessValues.textContent = readinessTiming.textContent = readinessNext.textContent = "";
        readinessWarnings.replaceChildren();return;
      }
      const setup = confirmedInvoice(state.invoiceSetup);
      const storedMeter = typeof state.meterId === "string" && invoiceMeterPattern.test(state.meterId) ? state.meterId : null;
      const meterId = setup?.operatorId === guideOperator ? setup.meterId : null;
      // Keep hints with this one in-session selection. An existing history's
      // meter alone does not prove its relationship to a newly chosen operator.
      const identity = guideOperator + "|" + (setup?.meterId || storedMeter || "");
      if (identity !== readinessIdentity) {readinessIdentity = identity;resetReadinessHints();}
      const selects = [readinessType.select, readinessPortal.select, readinessFrequency.select];
      try {
        const api = globalThis.EnergyConnectionReadiness;
        if (typeof api?.assess !== "function") throw Error("readiness-unavailable");
        const result = api.assess({operatorId:guideOperator, meterId, deviceType:readinessDevice, portalInterval:readinessInterval, deliveryFrequency:readinessDelivery});
        const keys = ["status","title","summary","nextAction","operatorLabel","meterPresent","deviceType","deviceTypeLabel","portalInterval","intervalLabel","deliveryFrequency","deliveryLabel","warnings","connectionConfirmed","canImport","canReadLive","evidence"];
        if (!result || typeof result !== "object" || Array.isArray(result)) throw Error("readiness-unavailable");
        const fields = Object.getOwnPropertyDescriptors(result);
        if (Reflect.ownKeys(fields).length !== keys.length || Reflect.ownKeys(fields).some(key => typeof key !== "string" || !keys.includes(key) || !Object.hasOwn(fields[key],"value"))) throw Error("readiness-unavailable");
        const safe = Object.fromEntries(keys.map(key => [key, fields[key].value]));
        if (!["needs-operator","needs-meter","needs-details","conflicting-details","limited-data","prepared"].includes(safe.status) ||
            !["choose-operator","confirm-meter","check-portal","verify-details","await-approved-access"].includes(safe.nextAction) ||
            safe.evidence !== "user-hints" || safe.connectionConfirmed !== false || safe.canImport !== false || safe.canReadLive !== false || safe.meterPresent !== Boolean(meterId) ||
            safe.deviceType !== readinessDevice || safe.portalInterval !== readinessInterval || safe.deliveryFrequency !== readinessDelivery ||
            ["title","summary","operatorLabel","deviceTypeLabel","intervalLabel","deliveryLabel"].some(key => typeof safe[key] !== "string" || safe[key].length > 1600) ||
            !Array.isArray(safe.warnings) || safe.warnings.length > 10 || safe.warnings.some(value => typeof value !== "string" || value.length > 1600)) throw Error("readiness-unavailable");
        readinessCard.setAttribute("data-readiness", safe.status);
        readinessState.textContent = safe.title;
        readinessMeter.textContent = safe.meterPresent ? "Zählpunkt bestätigt" : storedMeter || setup ? "Zuordnung noch bestätigen" : "Zählpunkt noch bestätigen";
        readinessValues.textContent = safe.intervalLabel === "Widersprüchliche Angaben" ? safe.intervalLabel : ({day:"Tageswerte angegeben","quarter-hour":"Viertelstunden angegeben"})[safe.portalInterval] || safe.intervalLabel;
        readinessTiming.textContent = ({day:"Tägliche Bereitstellung angegeben",month:"Monatliche Bereitstellung angegeben"})[safe.deliveryFrequency] || safe.deliveryLabel;
        readinessNext.textContent = safe.summary;
        readinessWarnings.replaceChildren(...safe.warnings.map(value => node("li", value)));
        readinessWarnings.hidden = safe.warnings.length === 0;
        selects.forEach(select => {select.disabled = busy || !guideChecked || !guideAvailable;});
      } catch (_) {
        readinessCard.setAttribute("data-readiness", "unavailable");
        readinessState.textContent = "Zusatzprüfung gerade nicht verfügbar";
        readinessMeter.textContent = meterId ? "Bestätigte Angaben bleiben erhalten" : "Zählpunkt noch bestätigen";
        readinessValues.textContent = readinessTiming.textContent = "Noch nicht bestätigt";
        readinessNext.textContent = "Du kannst die übrige Einrichtung fortsetzen. Eine Verbindung oder ein Messwertabruf wurde dadurch nicht bestätigt.";
        readinessWarnings.replaceChildren();readinessWarnings.hidden = true;
        selects.forEach(select => {select.disabled = true;});
      }
    }
    for (const [select, key] of [[readinessType.select,"device"],[readinessPortal.select,"interval"],[readinessFrequency.select,"delivery"]]) {
      select.addEventListener("change", () => {
        if (!active || busy || !guideChecked || !guideAvailable || demoOnly || state.demo === true || state.source === "demo") return;
        if (key === "device") readinessDevice = select.value;
        else if (key === "interval") readinessInterval = select.value;
        else readinessDelivery = select.value;
        renderReadiness();
      });
    }
    function paintGuideControls() {
      operatorSelect.disabled = busy || !guideAvailable;
      modelSelect.disabled = busy || !guideAvailable;
      searchInput.disabled = busy || !guideAvailable;
      regionSelect.disabled = busy || !guideAvailable;
      checkAvailability.disabled = busy || !guideAvailable || guideChecked;
      enterMeter.hidden = !invoiceAvailable() || guideOperator === "unknown";
      enterMeter.disabled = busy || !guideAvailable || guideChecked;
      guideNext.disabled = busy || !guideAvailable || !guideChecked || !guideResultAction;
      guideBack.disabled = busy || !guideAvailable || !guideChecked;
      guideCancel.disabled = busy;
      guideButtons.forEach(control => {control.disabled = busy;});
      guideLinks.forEach(link => {link.setAttribute("aria-disabled", String(busy));link.tabIndex = busy ? -1 : 0;});
    }
    function renderMeterGuide() {
      guideButtons = [];guideLinks = [];guideRoutes.replaceChildren();
      guideResultAction = null;
      guideResult.hidden = !guideChecked;
      guideSelection.hidden = guideChecked;
      guideAdvanced.hidden = !guideChecked;
      guideAdvanced.open = false;
      guideStep.textContent = guideChecked ? "Schritt 2 von 2 · Dein nächster Schritt" : "Schritt 1 von 2 · Netzbetreiber wählen";
      try {
        if (!meterCatalog || typeof meterCatalog.regions !== "function" || typeof meterCatalog.searchOperators !== "function" || typeof meterCatalog.models !== "function" || typeof meterCatalog.assess !== "function" || typeof meterCatalog.checkAvailability !== "function") throw new Error("catalog-unavailable");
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
        guideAvailable = true;guideFields.hidden = false;guideSearch.hidden = false;
        if (!guideChecked) {
          guideSummary.textContent = "";guideAdvice.textContent = "";guideModelNote.textContent = "";guideVerified.textContent = "";
          renderReadiness();
          paintGuideControls();
          return;
        }
        const availability = meterCatalog.checkAvailability({operatorId: guideOperator, platform: isAndroid ? "android" : "browser", apiAvailable: guideApiAvailable});
        if (!availability || availability.operatorId !== guideOperator || availability.checkKind !== "bundled-app-capabilities" || availability.connectionConfirmed !== false || availability.canImport !== false ||
            !["unknown", "planned", "demo-only", "experimental"].includes(availability.status) || !["choose", "demo", "api"].includes(availability.nextAction) ||
            typeof availability.title !== "string" || typeof availability.description !== "string" || typeof availability.operatorLabel !== "string" ||
            (availability.nextAction === "api" && (!guideApiAvailable || guideOperator !== "wienernetze"))) throw new Error("catalog-unavailable");
        guideResultTitle.textContent = availability.operatorLabel + " · " + availability.title;
        guideSummary.textContent = availability.description;
        guideResultAction = availability.nextAction;
        guideNext.textContent = guideResultAction === "choose" ? "Netzbetreiber auswählen" : guideResultAction === "api" ? "API-Voraussetzungen ansehen" : "Beispiel ansehen";
        guideBack.hidden = guideResultAction === "choose";
        guideResult.setAttribute("data-availability", availability.status);
        const advice = meterCatalog.assess({operatorId: guideOperator, modelId: guideModel, platform: isAndroid ? "android" : "browser", apiAvailable: guideApiAvailable});
        if (!advice || typeof advice.summary !== "string" || !Array.isArray(advice.routes)) throw new Error("catalog-unavailable");
        guideAdvice.textContent = advice.summary;
        guideModelNote.textContent = advice.modelNote || "";
        guideModelNote.hidden = !advice.modelNote;
        guideVerified.textContent = availability.verifiedAt ? "Stand der Verbindungshinweise: " + dateLabel(availability.verifiedAt) : "";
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
            link.addEventListener("click", event => {if (!active || busy || !guideChecked) event.preventDefault();});
            guideLinks.push(link);body.append(link);
          } else if (guideOperator === "wienernetze" && route.action === "api" && guideApiAvailable) {
            const action = button("Experimentellen API-Zugang öffnen", () => {if (active && !busy && guideChecked && guideOperator === "wienernetze") onApi();});
            action.id = "local-meter-api";
            guideButtons.push(action);body.append(action);
          }
          guideRoutes.append(item);
        }
      } catch (_) {
        guideAvailable = false;guideFields.hidden = true;guideSearch.hidden = true;
        guideSelection.hidden = true;guideResult.hidden = false;guideAdvanced.hidden = true;
        guideResultAction = null;guideStep.textContent = "Verbindungshilfe derzeit nicht verfügbar";
        guideResultTitle.textContent = "Bitte später noch einmal versuchen";
        guideButtons = [];guideLinks = [];guideRoutes.replaceChildren();
        guideSummary.textContent = "Die Verbindungshilfe konnte nicht geladen werden. Deine gespeicherten Werte und die übrigen Funktionen bleiben davon getrennt.";
        guideModelNote.textContent = "";guideModelNote.hidden = true;guideVerified.textContent = "";
      }
      renderReadiness();
      paintGuideControls();
    }
    operatorSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideTouched = true;
      guideOperator = operatorSelect.value;guideModel = "unknown";guideChecked = false;renderMeterGuide();paintConnection();
    });
    modelSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideTouched = true;
      readinessIdentity = null;
      guideModel = modelSelect.value;guideChecked = false;renderMeterGuide();paintConnection();
    });
    searchInput.addEventListener("input", () => {
      if (!active || busy || !guideAvailable) return;
      guideTouched = true;
      guideQuery = searchInput.value.slice(0, 80);guideOperator = "unknown";guideModel = "unknown";guideChecked = false;renderMeterGuide();paintConnection();
    });
    regionSelect.addEventListener("change", () => {
      if (!active || busy || !guideAvailable) return;
      guideTouched = true;
      guideRegion = regionSelect.value;guideOperator = "unknown";guideModel = "unknown";guideChecked = false;renderMeterGuide();paintConnection();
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
    rememberText.append(node("small", passkeyProtected ? "Die App verschlüsselt die gespeicherte Übersicht mit deinem Passkey. Beim Wechsel in den Hintergrund wird sie gesperrt." : isAndroid ? "Speichert verschlüsselt im privaten App-Speicher. Der Schlüssel liegt im Android Keystore. Wer dein entsperrtes Gerät nutzt, kann angezeigte Werte sehen. Verwende eine Gerätesperre." : "Speichert im Browserprofil. Wer dein entsperrtes Gerät nutzt, kann die Werte sehen. Verwende dies auf deinem eigenen, gesperrten Gerät."));
    rememberLabel.append(remember, rememberText);
    rememberLabel.hidden = temporaryOnly;
    remember.addEventListener("change", () => {
      if (!active || busy) return;
      const checked = remember.checked;
      if (!checked && state.remembered) {forgetSavedOpen = true;paint();forgetSavedTitle.focus();return;}
      if (!checked) {paint();return;}
      void change(() => service.setRemember(checked), "Die Speichereinstellung wird geändert …", checked ? "Deine lokale Übersicht wird auf diesem Gerät gespeichert." : "Die gespeicherte Kopie wurde entfernt. Die Daten bleiben nur für diese Sitzung erhalten.");
    });
    controls.push(remember);
    const forgetSavedPanel = node("div", undefined, "ed-erase");forgetSavedPanel.id = "local-forget-saved-panel";
    const forgetSavedTitle = node("h3", "Gespeicherte Kopie wirklich entfernen?");forgetSavedTitle.tabIndex = -1;
    const cancelForgetSaved = button("Weiter auf diesem Gerät speichern", () => {if (!active || busy) return;forgetSavedOpen = false;paint();remember.focus();});cancelForgetSaved.id = "local-cancel-forget-saved";
    const confirmForgetSaved = button("Ja, gespeicherte Kopie entfernen", () => {
      if (!active || busy || !forgetSavedOpen || !state.remembered || state.demo) return;
      forgetSavedOpen = false;
      void change(() => service.setRemember(false), "Die gespeicherte Kopie wird entfernt …", "Die gespeicherte Kopie wurde entfernt. Die Daten bleiben nur für diese Sitzung erhalten.", remember);
    });confirmForgetSaved.id = "local-confirm-forget-saved";confirmForgetSaved.classList.add("ed-danger");
    controls.push(cancelForgetSaved,confirmForgetSaved);
    const forgetSavedActions = node("div",undefined,"ed-actions");forgetSavedActions.append(cancelForgetSaved,confirmForgetSaved);
    forgetSavedPanel.append(forgetSavedTitle,node("p", "Verbrauchswerte, Vertragsangaben und Einstellungen bleiben danach nur noch in dieser Sitzung. Wenn du sie später wieder brauchst, erstelle vorher eine Sicherung. Bereits heruntergeladene Sicherungsdateien bleiben bestehen."),forgetSavedActions);
    settings.append(storageText, rememberLabel, forgetSavedPanel, node("p", "Aufbewahrungsfrist für Verbrauchswerte: 30 Tage. Ältere Werte werden bei der nächsten Nutzung automatisch entfernt. Deine Zählpunktzuordnung, Vertragsangaben und Einstellungen bleiben bis zur eigenen Löschung erhalten. Die App speichert hier keine Portal-Passwörter oder API-Schlüssel.", "ed-note"));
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
    priceCard.id = "local-contract-price-card";
    priceCard.classList.add("el-advanced-option");
    priceCard.append(node("h2", "Strompreis für eine grobe Schätzung"), priceForm);
    if (!demoOnly) panels.contract.append(priceCard);
    const backup = node("section", undefined, "ed-card");backup.id = "local-backup-entry";
    backup.append(node("h2", "Sicherung und Gerätewechsel"), node("p", "Bewahre eine verschlüsselte Kopie auf. Zum Öffnen brauchst du die Datei und deinen getrennt aufbewahrten Rettungscode. Du kannst zuerst mit Beispieldaten üben.", "ed-note"));
    const backupOpen = button("Sichern oder Gerät wechseln", () => openBackup(false,Boolean(demoOnly && isAndroid && (exampleProfile.id === "netz-noe" || platform.historyBackup?.available?.() === true))));backupOpen.id = "local-backup-open";
    controls.push(backupOpen);backup.append(backupOpen);
    const backupHost = node("div");backupHost.id = "local-backup-host";backupHost.hidden = true;
    function backupAvailable() {
      if (isAndroid && demoOnly && exampleProfile.id === "netz-noe" && platform.historyBackup?.available?.() !== true) return false;
      return Boolean(globalThis.EnergyBackupView && globalThis.EnergyBackupPort && globalThis.EnergyBackupCrypto?.supported() &&
        (!isAndroid || (platform?.backupFiles && (nativeHousehold || platform.historyBackup?.available?.() === true || (nativeInvoices && typeof nativeInvoices.snapshot === "function" && typeof nativeInvoices.restore === "function")))));
    }
    function closeBackup(focus = false) {
      backupGeneration++;backupPort?.close();backupPort = null;backupView?.destroy();backupView = null;
      backupWelcomeRestore = false;
      backupHost.replaceChildren();backupHost.hidden = true;
      if (active) {paint();if (focus) backupOpen.focus();}
    }
    function openBackup(restoreOnly = false, historyOnly = false, autoCreate = false) {
      if (!active || busy || backupView || !backupAvailable()) return;
      if (isAndroid && demoOnly && exampleProfile.id === "netz-noe") historyOnly = true;
      invoiceReadGeneration++;invoiceReading = false;
      resetMeasurementExport();
      if (invoiceView) closeInvoice();
      if (meterDocumentsView) closeMeterDocuments();
      const requestId = ++backupGeneration;
      const directRestore = welcomeRestore && !welcomeRestoreCompleted && restoreOnly === true;
      let restoredProof = null, restoredOutcome = null;
      try {
        backupWelcomeRestore = directRestore;
        const history = isAndroid ? platform.historyBackup || null : null;
        const historyForProfile = isAndroid && typeof platform.historyBackupForProfile === "function" ? profileId => platform.historyBackupForProfile(profileId) : null;
        backupPort = historyOnly ? EnergyBackupPort.forHistory(history,{historyForProfile}) : isAndroid && !nativeHousehold && nativeInvoices ? EnergyBackupPort.forInvoice(nativeInvoices,{history,historyForProfile}) : state.demo || state.source === "demo" || demoOnly ? EnergyBackupPort.create({mode:"example",history,historyForProfile}) : EnergyBackupPort.forService(service,{documents:nativeHousehold ? platform.meterDocuments || null : null,history,historyForProfile});
        backupView = EnergyBackupView.mount(backupHost, {port:backupPort,files:isAndroid ? platform.backupFiles : undefined,restoreOnly,autoCreate:autoCreate === true,
          onClose:() => {
            if (!active || requestId !== backupGeneration) return;
            if (restoredOutcome?.kind === "consumption-history" && restoredOutcome.restored === true && typeof platform.openHistoryOverview === "function") {
              // History recovery never promotes the temporary household workspace.
              let profileId = restoredOutcome.exampleProfileId;
              if (!profileId && !globalThis.EnergyExampleScenarios) profileId = "wienernetze";
              if (!["wienernetze","netz-noe"].includes(profileId)) {setMessage("Die Verbrauchstage sind gespeichert. Ihr Beispielbereich konnte noch nicht sicher geöffnet werden.",true);return;}
              void Promise.resolve(platform.openHistoryOverview(profileId)).catch(() => {
                if(active)setMessage("Die Verbrauchstage sind gespeichert. Öffne sie später in der Beispielansicht.",true);
              });
            } else if (startInBackup) returnToWelcome();
            else if (directRestore && !restoredOutcome) {
              try {platform.closeHousehold();}
              catch (_) {if (active) setMessage("Die Startseite konnte gerade nicht geöffnet werden. Bitte versuche es erneut.",true);}
            } else {
              closeBackup(!directRestore);
              if (directRestore) {
                navigateTo("overview");
                if (restoredOutcome?.photosPending === true) setMessage("Die Haushaltsangaben wurden übernommen. Die Zählerfotos sind noch nicht vollständig bestätigt. Öffne dieselbe Sicherung unter „Daten“ erneut.",true);
              }
            }
          },
          onOpenHousehold:openOwn ? () => {
            if (!active || requestId !== backupGeneration) return;
            closeBackup();void switchHousehold({restoreBackup:true});
          } : undefined,
          onRestored:result => {
            if (!active || requestId !== backupGeneration) return;
            if(result?.kind === "consumption-history") {if(result.restored===true)restoredOutcome=result;return;}
            if(result?.example) return;
            restoredOutcome = result;
            if (directRestore) welcomeRestoreCompleted = true;
            if (isAndroid && !nativeHousehold) {
              guideTouched = false;guideChecked = false;
              void readConfirmedNativeSetup({explicit:true});return;
            }
            restoredProof = Promise.resolve(service.backupSnapshot()).catch(() => null);
            settingsDirty = false;contractDirty = false;void refresh();
          },
          onRememberRestored:temporaryOnly ? undefined : async ({signal, isActive} = {}) => {
            const current = () => active && requestId === backupGeneration && !signal?.aborted && typeof isActive === "function" && isActive() && !state.demo && state.source !== "demo" && !demoOnly && (!isAndroid || nativeHousehold);
            if (!current() || !restoredProof) throw Object.assign(new Error(), {code:"backup-cancelled"});
            const proof = await restoredProof;
            if (!current() || !proof) throw Object.assign(new Error(), {code:"backup-cancelled"});
            const next = await service.setRemember(true, {expectedText:proof.text,expectedGeneration:proof.generation,expectedRevision:proof.revision,signal,isActive:current});
            if (current()) {state = next;paint();}
            return next;
          }});
        paint();
      } catch (_) {
        closeBackup();setMessage("Die Sicherung ist in dieser Ansicht gerade nicht verfügbar. Deine Daten wurden nicht ersetzt.", true);
      }
    }
    const erase = button("Lokale Daten entfernen", () => {if (!busy) {eraseOpen = true;paint();eraseTitle.focus();}});
    erase.id = "local-erase";
    erase.classList.add("ed-danger");
    controls.push(erase);
    const eraseSection = node("div", undefined, "el-reset");
    const erasePanel = node("div", undefined, "ed-erase");
    const eraseTitle = node("h3", "Diese lokale Übersicht wirklich löschen?");
    eraseTitle.tabIndex = -1;
    erasePanel.append(eraseTitle, node("p", passkeyProtected ? "Die App entfernt die Verbrauchswerte, Vertragsangaben und Einstellungen aus dieser Übersicht. Deine Passkey-Verknüpfung bleibt bestehen. Bereits heruntergeladene Sicherungen löschst du getrennt." : isAndroid ? "Dabei werden die Verbrauchswerte, Vertragsangaben, Einstellungen und die von dieser App gespeicherte verschlüsselte Kopie entfernt. Dein Konto und deine Daten bei deinem Netzbetreiber bleiben bestehen. Andere Sicherungskopien musst du selbst löschen." : "Dabei werden die Verbrauchswerte, Vertragsangaben, Einstellungen und gespeicherten Kopien dieser lokalen Übersicht entfernt. Eine in dieser Sitzung verbundene API-Verbindung wird ebenfalls beendet. Nach einem Neuladen noch nicht geprüfte Server-Sitzungen sind damit nicht als beendet bestätigt. Dein Konto, deine Freigabe und deine Daten bei deinem Netzbetreiber bleiben bestehen. Bereits heruntergeladene Sicherungsdateien musst du selbst löschen."));
    if (nativeHousehold) erasePanel.append(node("p", "Auch alle Zählerfotos in der Dokumentenablage dieser App werden entfernt. Bereits exportierte Fotos und PDF-Dateien löschst du selbst an ihrem Speicherort."));
    if (isAndroid) erasePanel.append(node("p", "Ein getrennt gespeicherter Testzugang bleibt erhalten. Entferne ihn gesondert im Beispielanschluss unter „Testzugang entfernen“."));
    if (isAndroid) erasePanel.append(node("p", "Eine getrennt gespeicherte Beispielhistorie und ihre tägliche Aktualisierung bleiben ebenfalls bestehen. Du entfernst sie gesondert unter „Beispielhistorie löschen“."));
    const cancelErase = button("Abbrechen", () => {eraseOpen = false;paint();erase.focus();});
    cancelErase.id = "local-cancel-erase";
    const confirmErase = button("Ja, lokale Daten entfernen", () => {void change(async () => {
      if (meterDocumentsAvailable()) await platform.meterDocuments.clear({confirmed:true});
      return service.clear();
    }, "Die lokalen Daten werden entfernt …", "Die Daten dieser lokalen Übersicht wurden entfernt.", title, "all");});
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
    helpDetails.classList.add("el-pro-details");
    const helpIntro = node("p"), helpUsage = node("p", undefined, "ed-note");
    helpDetails.append(helpIntro, helpUsage);
    help.append(helpDetails);
    let advancedHelp = null, advancedNote = null, lastRecoveryStatus = "";
    if (guideApiAvailable) {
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
    const ownEntry = node("section", undefined, "ed-card el-own-entry");
    ownEntry.id = "local-own-entry";
    ownEntry.hidden = true;
    const ownEntryTitle = node("h2", "Tagesverbrauch");
    const ownEntryNote = node("p", "Für diesen Tag fehlen Tageswerte.", "ed-note");
    async function enterOwnOverview() {
      if (!active || busy || (ownEntry.hidden && minimalDemoExit.hidden)) return;
      if (openOwn) {await switchHousehold({startSetup:true});return;}
      if (returnToWelcome) {returnToWelcome();return;}
      if (state.demo) {
        await change(() => service.leaveExample(), "Eigene Übersicht wird geöffnet …", "", title, "all");
        if (!active || error || state.demo || state.days?.length) return;
      }
      const {readable, waitUntil} = connectionStatus();
      if (readable && !waitUntil) void sync();
      else openMeterGuide();
    }
    const ownEntryButton = button("Eigene Werte einrichten", () => {if (state.invoiceSetup && !state.demo && !connectionStatus().readable) navigateTo("data");else enterOwnOverview();}, true);
    ownEntryButton.id = "local-own-entry-button";
    ownEntry.append(ownEntryTitle, ownEntryNote, ownEntryButton);
    controls.push(ownEntryButton);
    const communityCard = node("section", undefined, "ed-card");
    communityCard.id = "local-community";
    communityCard.append(node("h2", "Energiegemeinschaft"), node("p", "Keiner beigetreten."));
    panels.overview.append(ownEntry, report, intervalsCard, source, communityCard, exampleActions, briefing, welcome, emptyCard);
    const householdEntry = node("section",undefined,"ed-card");householdEntry.id = "local-household-entry";
    const openOwn = isAndroid && demoOnly && typeof platform?.openHousehold === "function";
    const closeOwn = nativeHousehold && typeof platform?.closeHousehold === "function";
    async function switchHousehold({confirmed = false, restoreBackup = false, invoiceProposal = null, openContract = false, contractScan = false, startSetup = false} = {}) {
      if (!active || busy || (!openOwn && !closeOwn) || invoiceView || backupView || meterDocumentsView) return;
      if (closeOwn && (!state.remembered || contractDirty || settingsDirty) && !confirmed) {
        leaveHouseholdNote.textContent = contractDirty || settingsDirty
          ? "Du hast Änderungen noch nicht mit „Übernehmen“ gespeichert. Wähle „Hier bleiben“, um sie zuerst zu übernehmen."
          : "Diese Sitzung wird beendet. Wenn du eigene Eingaben behalten möchtest, bleibe hier und wähle „Auf diesem Gerät merken“ oder erstelle eine Sicherung.";
        leaveHouseholdOpen = true;paint();leaveHouseholdTitle.focus();return;
      }
      leaveHouseholdOpen = false;
      const id = ++generation;busy = true;setMessage(openOwn ? "Deine eigene Übersicht wird geöffnet …" : "Die Beispielansicht wird geöffnet …");paint();
      try {await (openOwn ? platform.openHousehold(invoiceProposal ? {invoiceProposal} : startSetup ? {fromWelcome:true} : {restoreBackup, openContract, contractScan}) : platform.closeHousehold());}
      catch (_) {if (active && id === generation) setMessage("Die Ansicht konnte nicht gewechselt werden. Bereits gespeicherte Daten bleiben erhalten.",true);}
      finally {if (active && id === generation) {busy = false;paint();}}
    }
    const householdSwitch = button(openOwn ? "Eigene Übersicht öffnen" : fromWelcome ? "Zur Startseite" : "Zur Beispielansicht", () => {void switchHousehold();});householdSwitch.id = openOwn ? "local-open-household" : "local-close-household";controls.push(householdSwitch);
    const householdNote = node("p",undefined,"ed-note");householdNote.id = "local-household-note";
    const leaveHouseholdPanel = node("div",undefined,"ed-erase");leaveHouseholdPanel.id = "local-household-leave-panel";
    const leaveHouseholdTitle = node("h3","Ungespeicherte Eingaben verwerfen?");leaveHouseholdTitle.tabIndex = -1;
    const cancelHouseholdLeave = button("Hier bleiben",()=>{if (!active || busy) return;leaveHouseholdOpen = false;paint();householdSwitch.focus();});cancelHouseholdLeave.id = "local-household-cancel-leave";
    const confirmHouseholdLeave = button(fromWelcome ? "Ja, zurück zur Startseite" : "Ja, zur Beispielansicht wechseln",()=>{if (leaveHouseholdOpen) void switchHousehold({confirmed:true});});confirmHouseholdLeave.id = "local-household-confirm-leave";
    controls.push(cancelHouseholdLeave,confirmHouseholdLeave);
    const leaveHouseholdActions = node("div",undefined,"ed-actions");leaveHouseholdActions.append(cancelHouseholdLeave,confirmHouseholdLeave);
    const leaveHouseholdNote = node("p");leaveHouseholdNote.id = "local-household-leave-note";
    leaveHouseholdPanel.append(leaveHouseholdTitle,leaveHouseholdNote,leaveHouseholdActions);
    householdEntry.append(node("h2",openOwn ? "Deine eigene Übersicht" : "Eigene Daten · getrennt vom Beispiel"),householdNote,householdSwitch,leaveHouseholdPanel);
    const measurementInfo = node("section", undefined, "ed-card");
    measurementInfo.id = "local-measurement-info";
    measurementInfo.classList.add("el-pro-details");
    const intervalStatus = node("p");
    intervalStatus.id = "local-interval-status";
    measurementInfo.append(node("h2", "Welche Messwerte sind verfügbar?"), intervalStatus,
      node("p", "Live-Werte · derzeit in dieser Übersicht nicht verbunden. Für den momentanen Netzbezug in Watt ist eine Lesestation am Zähler nötig."));
    if (closeOwn) panels.data.append(householdEntry);
    if (exampleMeter) {
      const card = node("section",undefined,"ed-card");card.id = "local-wn-example";
      const heading = node("h2", exampleProfile.id === "netz-noe" ? "NÖ-Beispielanschluss ausprobieren" : "Wiener-Netze-Anschluss ausprobieren");heading.tabIndex = -1;
      const step = node("p",undefined,"ed-note");step.id = "local-wn-example-step";
      const status = node("p",undefined,"ed-status");status.id = "local-wn-example-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
      let phase = "idle", points = [], text = "Starte die Verbindung mit einem erfundenen Zähler.", failed = false, disconnecting = false;
      const accessAvailable = typeof exampleMeter.accessAvailable === "function" && exampleMeter.accessAvailable() && ["accessStatus","saveAccess","rotateAccess","clearAccess"].every(name => typeof exampleMeter[name] === "function");
      const historyAvailable = typeof exampleMeter.historyAvailable === "function" && exampleMeter.historyAvailable() && ["historySnapshot","enableHistory","pauseHistory","clearHistory"].every(name => typeof exampleMeter[name] === "function");
      let accessState = null, accessFailed = false, accessText = "Der Testzugang ist noch nicht geprüft.", clearAccessOpen = false;
      let historyMetadata = null, historyFailed = false, historyText = "Die gespeicherte Beispielhistorie ist noch nicht geprüft.", clearHistoryOpen = false;
      let lastHistoryForegroundAt = null;
      const historyClock = new Intl.DateTimeFormat("de-AT",{timeZone:"Europe/Vienna",dateStyle:"medium",timeStyle:"short"});
      function resetHistory() {historyMetadata = null;historyFailed = false;historyText = "Die gespeicherte Beispielhistorie ist noch nicht geprüft.";clearHistoryOpen = false;}
      function acceptHistory(value) {
        const next = value?.history;
        if (!next || !["absent","ready","different-meter"].includes(next.state) || typeof next.enabled !== "boolean" || !Array.isArray(next.pairs)) throw Object.assign(new Error(),{code:"invalid-response"});
        historyMetadata = {state:next.state,enabled:next.enabled,status:next.status,lastAttemptAt:next.lastAttemptAt,lastSuccessAt:next.lastSuccessAt,count:next.pairs.length};historyFailed = false;
        demoStored = next.state === "ready" && next.pairs.length > 0;
        historyText = next.state === "different-meter" ? "Eine Beispielhistorie gehört zu einem anderen Beispielzähler. Dessen Werte werden nicht angezeigt."
          : next.state === "absent" ? "Es ist keine Beispielhistorie gespeichert. Ohne deine Zustimmung bleiben Beispieltage nur für diese Sitzung."
            : next.enabled ? "Die Beispielhistorie ist auf diesem Gerät gespeichert. Die tägliche Aktualisierung ist eingeschaltet."
              : "Die Beispielhistorie ist auf diesem Gerät gespeichert. Die tägliche Aktualisierung ist ausgeschaltet; vorhandene Tage bleiben lesbar.";
      }
      function syncHistoryState() {const next = typeof exampleMeter.historyState === "function" ? exampleMeter.historyState() : null;if (next) acceptHistory(next);}
      function historyError() {historyFailed = true;historyText = (historyMetadata?.enabled ? "Die tägliche Aktualisierung bleibt eingeschaltet. " : "") + "Der Zustand oder die Änderung konnte noch nicht vollständig bestätigt werden. Prüfe den Status erneut oder entferne nur die Beispielhistorie.";}
      function resetAccess() {accessState = null;accessFailed = false;accessText = "Der Testzugang ist noch nicht geprüft.";clearAccessOpen = false;}
      function acceptAccess(value) {
        if (!["absent","ready","different-meter"].includes(value?.access)) throw Object.assign(new Error(),{code:"invalid-response"});
        accessState = value.access;accessFailed = false;
        accessText = value.access === "ready" ? "Der Testzugang für diesen Beispielzähler ist auf diesem Gerät gespeichert. Es ist kein echter API-Zugang."
          : value.access === "different-meter" ? "Es ist ein Testzugang für einen anderen Beispielzähler gespeichert. Er wird hier nicht verwendet. Du kannst ihn entfernen."
            : "Auf diesem Gerät ist kein Testzugang gespeichert. Die Beispielverbindung funktioniert nur für diese Sitzung.";
      }
      function accessError() {accessFailed = true;accessText = "Der gespeicherte Testzugang konnte nicht sicher geprüft oder geändert werden. Du kannst den Status erneut prüfen oder nur den gespeicherten Testzugang entfernen.";}
      const start = button("Mit Beispiel verbinden",() => {void run(() => exampleMeter.begin(),"Beispielzähler werden vorbereitet …",value => {
        resetAccess();resetHistory();
        points = value.meters;select.replaceChildren(node("option","Bitte Beispielzähler wählen"));select.children[0].value = "";
        for (const point of points) {const option = node("option",point.label);option.value = point.id;select.append(option);}
        select.value = "";consent.checked = false;phase = "select";text = "Wähle deinen Beispielzähler und bestätige ihn.";
      },() => select);},true);start.id = "local-wn-example-start";
      const selection = node("div");
      const field = node("div",undefined,"ed-field"), label = node("label","Beispielzähler");
      const select = node("select",undefined,"ed-input");select.id = "local-wn-example-meter";label.htmlFor = select.id;field.append(label,select);
      const consentLabel = node("label",undefined,"el-check"), consent = node("input");consent.type = "checkbox";consent.id = "local-wn-example-consent";
      consentLabel.append(consent,node("span","Ich bestätige diesen erfundenen Beispielzähler."));
      const confirm = button("Beispielzähler bestätigen",() => {
        if (!consent.checked || !points.some(point => point.id === select.value)) return;
        void run(async current => {
          const value = await exampleMeter.confirm(select.value,{confirmed:true});
          if (accessAvailable && current()) {try {const result = await exampleMeter.accessStatus();if (current()) acceptAccess(result);} catch (_) {if (current()) accessError();}}
          if (historyAvailable && current()) {
            try {
              const saved = await exampleMeter.historySnapshot();if (!current()) return value;acceptHistory(saved);
              if (exampleMeter.hasDay()) {const next = await service.example();if (current()) state = next;}
            } catch (_) {if (current()) historyError();}
          }
          return value;
        },"Beispielzähler wird bestätigt …",() => {
          phase = historyAvailable && exampleMeter.hasDay() ? "done" : "ready";
          text = phase === "done" ? "Der Beispielzähler ist bestätigt. Seine gespeicherten Beispieltage sind bereit." : "Der Beispielzähler ist bestätigt. Lade jetzt seine erfundenen Werte.";
        },() => read);
      },true);confirm.id = "local-wn-example-confirm";
      selection.append(field,consentLabel,confirm);
      select.addEventListener("change",() => {if (!busy) {consent.checked = false;paintWnExample();}});
      consent.addEventListener("change",() => paintWnExample());
      const values = node("div");
      const read = button("Beispieltage laden",() => {void run(async current => {
        try {await exampleMeter.readYesterday();} catch (error) {if (current() && historyAvailable) {syncHistoryState();historyError();}throw error;}
        if (!current()) return;if (historyAvailable) syncHistoryState();
        return service.example();
      },"Beispielwerte werden geladen …",next => {
        if (!next?.demo || next.source !== "demo") throw Object.assign(new Error(),{code:"invalid-response"});
        state = next;phase = "done";text = "Die Beispielwerte sind geladen. Einige verfügbare Beispieltage stehen jetzt in der Übersicht und beim lokalen Agenten bereit.";
      },() => overview);},true);read.id = "local-wn-example-read";
      const overview = button("Zur Verbrauchsübersicht",() => navigateTo("overview"),true);overview.id = "local-wn-example-overview";
      values.append(read,overview);
      const disconnect = button("Beispiel trennen",() => {void disconnectWnExample();});disconnect.id = "local-wn-example-disconnect";
      const accessDetails = node("details");accessDetails.id = "local-wn-access";
      const accessStatus = node("p",undefined,"ed-status");accessStatus.id = "local-wn-access-status";accessStatus.setAttribute("role","status");accessStatus.setAttribute("aria-live","polite");accessStatus.tabIndex = -1;
      function runAccess(work, progress, success) {
        if (!["ready","done"].includes(phase)) return;
        void run(async current => {try {return await work();} catch (error) {if (current()) accessError();throw error;}},progress,value => {
          acceptAccess(value);clearAccessOpen = false;text = success;
        },() => accessStatus);
      }
      const accessRead = button("Status prüfen",() => runAccess(() => exampleMeter.accessStatus(),"Der gespeicherte Testzugang wird geprüft …","Der Status des Testzugangs ist geprüft."));accessRead.id = "local-wn-access-status-read";
      const accessSave = button("Testzugang speichern",() => runAccess(() => exampleMeter.saveAccess({confirmed:true}),"Der Testzugang wird auf diesem Gerät gespeichert …","Der Testzugang ist bestätigt auf diesem Gerät gespeichert."));accessSave.id = "local-wn-access-save";
      const accessRotate = button("Schutzschlüssel erneuern",() => runAccess(() => exampleMeter.rotateAccess({confirmed:true}),"Der Schutzschlüssel des Testzugangs wird erneuert …","Der Schutzschlüssel des Testzugangs ist bestätigt erneuert."));accessRotate.id = "local-wn-access-rotate";accessRotate.classList.add("el-advanced-option");
      const accessClear = button("Testzugang entfernen",() => {if (!busy) {clearAccessOpen = true;paintWnExample();accessClearTitle.focus();}});accessClear.id = "local-wn-access-clear";
      const accessClearPanel = node("div",undefined,"ed-erase");accessClearPanel.id = "local-wn-access-clear-confirmation";
      const accessClearTitle = node("h3","Nur den gespeicherten Testzugang entfernen?");accessClearTitle.tabIndex = -1;
      const accessKeep = button("Behalten",() => {if (!busy) {clearAccessOpen = false;paintWnExample();accessClear.focus();}});accessKeep.id = "local-wn-access-keep";
      const accessRemove = button("Ja, Testzugang entfernen",() => {if (clearAccessOpen) runAccess(() => exampleMeter.clearAccess({confirmed:true}),"Der gespeicherte Testzugang wird entfernt …","Der gespeicherte Testzugang ist bestätigt entfernt. Deine Haushaltsdaten bleiben unverändert.");});accessRemove.id = "local-wn-access-clear-confirm";
      const accessActions = node("div",undefined,"ed-actions");accessActions.append(accessRead,accessSave,accessRotate,accessClear);
      const accessClearActions = node("div",undefined,"ed-actions");accessClearActions.append(accessKeep,accessRemove);
      accessClearPanel.append(accessClearTitle,node("p","Entfernt wird nur der gespeicherte Beispielzugang auf diesem Gerät. Verbrauchswerte, Verträge, Zählerfotos und Haushaltsdaten werden dabei nicht gelöscht."),accessClearActions);
      accessDetails.append(node("summary","Testzugang auf diesem Gerät"),node("p","Freiwilliger Sicherheitstest mit erfundenem Zugang. Es werden keine echten API-Schlüssel gespeichert oder angezeigt.","ed-note"),accessStatus,accessActions,accessClearPanel);
      const historyDetails = node("details");historyDetails.id = "local-wn-history";
      const historyStatus = node("p",undefined,"ed-status");historyStatus.id = "local-wn-history-status";historyStatus.setAttribute("role","status");historyStatus.setAttribute("aria-live","polite");historyStatus.tabIndex = -1;
      const historyCount = node("p",undefined,"ed-note");historyCount.id = "local-wn-history-count";
      const historyLast = node("p",undefined,"ed-note");historyLast.id = "local-wn-history-last-success";
      async function displayHistory(current) {
        const next = await service.example();if (current()) {state = next;phase = exampleMeter.hasDay() ? "done" : "ready";}
      }
      function runHistory(work,progress,success,{reload=false}={}) {
        if (!["ready","done","disconnect-error"].includes(phase)) return;
        void run(async current => {
          try {
            const result = await work();if (!current()) return result;acceptHistory(result);
            if (reload) {await exampleMeter.readYesterday();if (!current()) return result;syncHistoryState();}
            if (current()) await displayHistory(current);
            return result;
          } catch (error) {if (current()) {syncHistoryState();historyError();}throw error;}
        },progress,result => {if (typeof exampleMeter.historyState === "function") syncHistoryState();else acceptHistory(result);clearHistoryOpen = false;text = success;},() => historyStatus);
      }
      const historyRefresh = button("Gespeicherte Tage laden",() => runHistory(() => exampleMeter.historySnapshot(),"Die gespeicherte Beispielhistorie wird geprüft …","Die gespeicherte Beispielhistorie ist geprüft."));historyRefresh.id = "local-wn-history-refresh";
      const saveOnce = () => runHistory(() => exampleMeter.storeHistoryOnce({confirmed:true}),"Die Beispieltage werden einmalig gespeichert …","Die Beispieltage sind gespeichert. Eine neue tägliche Aktualisierung wurde nicht eingeschaltet.");
      const historyOnce = button("Einmalig speichern",saveOnce);historyOnce.id = "local-wn-history-store-once";
      storeDemoOnce = historyAvailable && typeof exampleMeter.storeHistoryOnce === "function" && (typeof exampleMeter.historyOnceAvailable !== "function" || exampleMeter.historyOnceAvailable()) ? saveOnce : null;
      connectDemoForTour = () => {phase="done";syncHistoryState();text="Der Beispielzähler ist bestätigt. Seine erfundenen Tage sind geladen.";};
      const historyEnable = button("Speichern und täglich aktualisieren",() => runHistory(() => exampleMeter.enableHistory({confirmed:true}),"Die Beispielhistorie wird eingeschaltet und mit Beispieltagen gefüllt …","Die Beispielhistorie ist gespeichert. Die tägliche Aktualisierung ist eingeschaltet.",{reload:true}));historyEnable.id = "local-wn-history-enable";
      const historyPause = button("Tägliche Aktualisierung ausschalten",() => runHistory(() => exampleMeter.pauseHistory({confirmed:true}),"Die tägliche Aktualisierung wird ausgeschaltet …","Die tägliche Aktualisierung ist bestätigt ausgeschaltet. Gespeicherte Beispieltage bleiben erhalten."));historyPause.id = "local-wn-history-pause";
      const historyBackup = button("Verbrauchstage sichern",() => openBackup(false,true,true));historyBackup.id = "local-wn-history-backup";
      const historyClear = button("Beispielhistorie löschen",() => {if (!busy) {clearHistoryOpen = true;paintWnExample();historyClearTitle.focus();}});historyClear.id = "local-wn-history-clear";
      const historyClearPanel = node("div",undefined,"ed-erase");historyClearPanel.id = "local-wn-history-clear-confirmation";
      const historyClearTitle = node("h3","Nur die gespeicherte Beispielhistorie löschen?");historyClearTitle.tabIndex = -1;
      const historyKeep = button("Behalten",() => {if (!busy) {clearHistoryOpen = false;paintWnExample();historyClear.focus();}});historyKeep.id = "local-wn-history-keep";
      const historyRemove = button("Ja, Beispielhistorie löschen",() => {if (clearHistoryOpen) runHistory(() => exampleMeter.clearHistory({confirmed:true}),"Die Beispielhistorie und ihre tägliche Aktualisierung werden entfernt …","Die Beispielhistorie ist bestätigt gelöscht. Ihre tägliche Aktualisierung ist beendet. Der getrennte Testzugang bleibt erhalten.");});historyRemove.id = "local-wn-history-clear-confirm";
      const historyActions = node("div",undefined,"ed-actions");historyActions.append(historyOnce,historyRefresh,historyEnable,historyPause,historyBackup,historyClear);
      const historyClearActions = node("div",undefined,"ed-actions");historyClearActions.append(historyKeep,historyRemove);
      historyClearPanel.append(historyClearTitle,node("p","Gelöscht werden nur die gespeicherten erfundenen Beispieltage. Ihre tägliche Aktualisierung wird beendet. Der getrennte Testzugang, deine Haushaltsdaten, Verträge und Zählerfotos bleiben unverändert."),historyClearActions);
      historyDetails.append(node("summary","Beispielhistorie auf diesem Gerät"),node("p","Freiwillig: erfundene Beispieltage verschlüsselt auf diesem Gerät speichern. Die tägliche Aktualisierung ist eine getrennte Wahl. Es sind keine echten Verbrauchswerte.","ed-note"),historyStatus,historyCount,historyLast,
        node("p","Android bestimmt den Ausführungszeitpunkt; die Aktualisierung erfolgt nicht punktgenau. Ohne passende Verbindung wartet die tägliche Aufgabe. Bereits gespeicherte Beispieltage bleiben offline lesbar. Messwerte und Vergleichswerte bleiben höchstens 30 Tage erhalten.","ed-note"),historyActions,historyClearPanel);
      refreshStoredExample = () => {
        if (!historyAvailable || !active || busy || wnBusy || !state.demo || state.source !== "demo" || historyMetadata?.state !== "ready" ||
          !["ready","done"].includes(phase) || invoiceView || backupView || meterDocumentsView || contractScanView || clearHistoryOpen || clearAccessOpen) return false;
        const now = typeof globalThis.performance?.now === "function" ? globalThis.performance.now() : Date.now();
        if (!Number.isFinite(now) || lastHistoryForegroundAt !== null && now >= lastHistoryForegroundAt && now-lastHistoryForegroundAt<1000) return false;
        lastHistoryForegroundAt = now;
        runHistory(() => exampleMeter.historySnapshot(),"Neu gespeicherte Beispieltage werden angezeigt …","Die gespeicherte Beispielhistorie ist aktualisiert.");return true;
      };
      function publicError(error) {
        let code;
        try {const field = Object.getOwnPropertyDescriptor(error,"code");if (field && Object.hasOwn(field,"value")) code = field.value;} catch (_) {}
        return ({"confirmation-required":"Bitte bestätige zuerst den Beispielzähler.","session-required":"Starte die Beispielverbindung bitte erneut.",
          "request-cancelled":"Der Beispielvorgang wurde beendet.","read-in-progress":"Bitte warte, bis der Beispielvorgang beendet ist."})[code] || "Das Beispiel konnte gerade nicht ausgeführt werden. Bitte versuche es erneut.";
      }
      async function run(work, progress, accept, focus) {
        if (!active || busy || wnBusy || !state.demo || state.source !== "demo") return;
        const id = ++wnGeneration, viewId = ++generation;
        const current = () => active && id === wnGeneration && viewId === generation;
        wnBusy = busy = true;text = progress;failed = false;paint();
        try {
          const value = await work(current);if (!current()) return;
          accept(value);
        } catch (error) {if (current()) {failed = true;text = publicError(error);}}
        finally {if (current()) {wnBusy = busy = false;paint();if (!failed) focus?.()?.focus();}}
      }
      disconnectWnExample = async () => {
        if (!active || disconnecting || (busy && !wnBusy)) return;
        const id = ++wnGeneration, viewId = ++generation;
        const current = () => active && id === wnGeneration && viewId === generation;
        service.invalidatePending?.();
        wnBusy = busy = disconnecting = true;text = "Die Beispielverbindung wird beendet …";failed = false;consent.checked = false;paint();
        try {
          if (historyAvailable) {
            if (!historyMetadata) {const saved = await exampleMeter.historySnapshot();if (!current()) return;acceptHistory(saved);}
            if (historyMetadata.enabled) {const paused = await exampleMeter.pauseHistory({confirmed:true});if (!current()) return;acceptHistory(paused);}
          }
          await exampleMeter.disconnect();if (!current()) return;
          const pausedNote = historyAvailable && historyMetadata?.state === "ready" ? " Die tägliche Aktualisierung ist ausgeschaltet. Gespeicherte Beispieltage bleiben erhalten." : "";
          phase = "idle";points = [];select.replaceChildren();resetAccess();resetHistory();text = "Die Beispielverbindung ist getrennt." + pausedNote + " Bereits angezeigte Werte bleiben Beispieldaten. Ein getrennt gespeicherter Testzugang bleibt erhalten. Entferne ihn gesondert unter „Testzugang entfernen“.";
          return true;
        } catch (_) {if (current()) {phase = "disconnect-error";failed = true;text = "Die Trennung konnte noch nicht bestätigt werden. Bitte versuche es erneut.";}return false;}
        finally {if (current()) {wnBusy = busy = disconnecting = false;paint();(failed ? disconnect : start).focus();}}
      };
      paintWnExample = () => {
        card.hidden = !state.demo || state.source !== "demo" || Boolean(invoiceView || backupView || meterDocumentsView || contractScanView) || demoTour === "backup";
        step.textContent = phase === "idle" ? "1 von 3 · Mit Beispiel verbinden" : phase === "select" ? "2 von 3 · Beispielzähler bestätigen" : phase === "disconnect-error" ? "Trennung erneut versuchen" : "3 von 3 · Beispielwerte laden";
        status.textContent = "Beispieldaten · keine echte Verbindung. " + text;status.classList.toggle("ed-error",failed);
        start.hidden = phase !== "idle";start.disabled = busy;
        selection.hidden = phase !== "select";select.disabled = consent.disabled = busy;
        confirm.disabled = busy || !consent.checked || !points.some(point => point.id === select.value);
        values.hidden = !["ready","done"].includes(phase);read.disabled = busy;read.classList.toggle("ed-primary",phase !== "done");
        overview.hidden = phase !== "done";overview.disabled = busy;
        disconnect.hidden = phase === "idle" && !wnBusy;disconnect.disabled = disconnecting || (busy && !wnBusy);
        disconnect.textContent = disconnecting ? "Wird getrennt …" : wnBusy ? "Abbrechen" : phase === "disconnect-error" ? "Erneut trennen" : "Beispiel trennen";
        accessDetails.hidden = !accessAvailable || !["ready","done"].includes(phase);
        accessStatus.textContent = accessText;accessStatus.classList.toggle("ed-error",accessFailed);
        accessRead.disabled = accessClear.disabled = accessKeep.disabled = accessRemove.disabled = busy;
        accessSave.disabled = busy || accessState === "ready" || accessState === "different-meter";
        accessRotate.disabled = busy || accessState !== "ready";
        accessClearPanel.hidden = !clearAccessOpen;
        historyDetails.hidden = !historyAvailable || !["ready","done","disconnect-error"].includes(phase);
        historyStatus.textContent = historyText;historyStatus.classList.toggle("ed-error",historyFailed);
        historyCount.textContent = historyMetadata?.state === "ready" ? historyMetadata.count + " gespeicherte Beispieltage · höchstens 30 Tage."
          : "Ohne gespeicherte Historie bleiben geladene Beispieltage nur in dieser Sitzung.";
        const job = {never:"Noch keine tägliche Ausführung.",waiting:"Wartet auf eine passende Ausführung durch Android.",offline:"Offline: Die tägliche Aufgabe wartet auf eine passende Verbindung.",updated:"Die letzte Aktualisierung ist bestätigt.",retry:"Die Aktualisierung wird später erneut versucht.",paused:"Die tägliche Aktualisierung ist ausgeschaltet."};
        historyLast.textContent = (historyMetadata?.lastSuccessAt === null || historyMetadata?.lastSuccessAt === undefined ? "Noch keine erfolgreiche tägliche Aktualisierung." : "Letzter Erfolg: " + historyClock.format(historyMetadata.lastSuccessAt) + ".")
          + " " + (job[historyMetadata?.status] || "");
        historyRefresh.disabled = historyClear.disabled = historyKeep.disabled = historyRemove.disabled = busy;
        historyOnce.hidden = !storeDemoOnce;
        historyOnce.disabled = busy || historyMetadata?.state === "different-meter";
        historyEnable.disabled = busy || historyMetadata?.enabled === true || historyMetadata?.state === "different-meter";
        historyPause.disabled = busy || historyMetadata?.enabled !== true;
        historyBackup.hidden = platform.historyBackup?.available?.() !== true;
        historyBackup.disabled = busy || historyMetadata?.state !== "ready" || !historyMetadata.count;
        historyClearPanel.hidden = !clearHistoryOpen;
      };
      controls.push(start,select,consent,confirm,read,overview,accessRead,accessSave,accessRotate,accessClear,accessKeep,accessRemove,historyOnce,historyRefresh,historyEnable,historyPause,historyClear,historyKeep,historyRemove);
      card.append(heading,node("p","Drei Schritte mit erfundenen Daten. Es werden keine echten Zugangsdaten benötigt. Beim Laden können bis zu sieben verfügbare Beispieltage abgerufen werden.","ed-note"),step,status,start,selection,values,historyDetails,accessDetails,disconnect);
      panels.data.append(card);
    }
    const approvalCard=node("section",undefined,"ed-card el-approval-card");approvalCard.id="local-approval-card";
    const approvalCardStatus=node("p",undefined,"el-approval-status");approvalCardStatus.id="local-approval-status";approvalCardStatus.setAttribute("role","status");
    const approvalCardNote=node("p",undefined,"ed-note");approvalCardNote.id="local-approval-note";
    const approvalPractice=button("Freigabe mit Beispiel üben",()=>{if(busy)return;if(!demoOnly){openExample();return;}resetDemoApproval();demoConfirmed=false;demoStep=1;demoTour="setup";paint();demoTitle.focus();},true);approvalPractice.id="local-approval-practice";
    const approvalRevoke=button("Beispielfreigabe widerrufen",()=>{void endExampleApproval("revoked");});approvalRevoke.id="local-approval-revoke";
    const approvalMore=detail("Weitere Zustände im Beispiel üben");approvalMore.id="local-approval-more";
    const approvalExpire=button("Beispielfreigabe ablaufen lassen",()=>{void endExampleApproval("expired");});approvalExpire.id="local-approval-expire";
    approvalMore.append(approvalExpire);controls.push(approvalPractice,approvalRevoke,approvalExpire);
    approvalCard.append(node("h2","Datenfreigabe"),approvalCardStatus,approvalCardNote,approvalPractice,approvalRevoke,approvalMore);
    async function endExampleApproval(status){
      if(!active||busy||!demoOnly||demoApproval?.snapshot().status!=="granted")return;
      const token=++demoGeneration;busy=true;paint();
      try{
        await demoApproval.respond(status);if(!active||token!==demoGeneration)return;
        busy=false;const stopped=disconnectWnExample?await disconnectWnExample():true;
        if(active&&token===demoGeneration)setMessage(stopped!==true?"Die Freigabeübung ist beendet. Die Trennung und das Anhalten einer Beispielaktualisierung sind noch nicht bestätigt. Bitte versuche die Trennung erneut.":status==="revoked"?"Die Beispielfreigabe ist widerrufen. Eigene Angaben bleiben unverändert.":"Die Beispielfreigabe ist abgelaufen. Gespeicherte Beispieltage bleiben verfügbar.",stopped!==true);
      }finally{if(active&&token===demoGeneration){busy=false;paint();approvalCardStatus.focus();}}
    }
    panels.data.append(meterGuide, approvalCard, invoiceHost, meterDocumentsHost, measurementInfo);
    let previousSetupButton = null;
    if (demoOnly && nativeInvoices) {
      const previousSetup = button("Früher vorbereiteten Anschluss ansehen",() => {
        if (!active || busy || invoiceReading || currentTab !== "data" || invoiceView || backupView || meterDocumentsView) return;
        void readConfirmedNativeSetup({explicit:true});
      });
      previousSetup.id = "local-previous-setup-open";
      controls.push(previousSetup);panels.data.append(previousSetup);previousSetupButton = previousSetup;
    } else if (nativeHousehold && typeof platform.readPreparedInvoice === "function") {
      const previousSetup = button("Früher vorbereiteten Anschluss ansehen", async () => {
        const guard = generation;
        try {
          const previous = confirmedInvoice(await platform.readPreparedInvoice());
          if (!active || busy || generation !== guard || currentTab !== "data" || invoiceView || backupView || meterDocumentsView) return;
          if (!previous) {setMessage("Es gibt keine früher vorbereiteten Anschlussangaben.");return;}
          if (state.invoiceSetup || (state.meterId && state.meterId !== previous.meterId) || state.storageStatus === "unavailable") {
            setMessage("Prüfe zuerst die vorhandenen Anschlussangaben in diesem Haushalt.");return;
          }
          openInvoice("manual", previous);
        } catch (_) {
          if (active && generation === guard && currentTab === "data") setMessage("Frühere Anschlussangaben konnten nicht geöffnet werden.", true);
        }
      });
      previousSetup.classList.add("el-setup-prepared");
      controls.push(previousSetup);panels.data.append(previousSetup);previousSetupButton = previousSetup;
    }
    if (openOwn) panels.data.append(householdEntry);
    panels.data.append(backup, backupHost);
    if (!demoOnly) panels.data.append(settingsCard);
    const exportPanel = node("section", undefined, "ed-card el-advanced-option");
    exportPanel.id = "local-measurement-export";
    exportPanel.hidden = true;
    const saveNativeExport = platform?.saveMeasurements;
    const canExport = !demoOnly && typeof service.exportMeasurements === "function" &&
      (!isAndroid || typeof saveNativeExport === "function");
    const exportForm = node("form");
    exportForm.id = "local-export-form";
    const exportFields = node("div", undefined, "el-contract-grid");
    function exportDate(key, labelText) {
      const field = node("div", undefined, "ed-field");
      const input = node("input", undefined, "ed-input");
      input.type = "date";input.id = "local-export-" + key;input.required = true;
      const label = node("label", labelText);label.htmlFor = input.id;
      field.append(label,input);exportFields.append(field);controls.push(input);
      input.addEventListener("input", resetMeasurementExport);
      return input;
    }
    const exportFrom = exportDate("from", "Von");
    const exportTo = exportDate("to", "Bis");
    const exportPrepare = node("button", "Datei vorbereiten", "ed-button ed-primary");
    exportPrepare.type = "submit";
    exportPrepare.id = "local-export-prepare";
    const exportSave = button(isAndroid ? "CSV speichern" : "CSV herunterladen", () => {void saveExport();}, true);
    exportSave.id = "local-export-download";
    exportSave.hidden = true;
    const exportStatus = node("p", undefined, "ed-note");
    exportStatus.id = "local-export-status";
    exportStatus.setAttribute("role", "status");
    exportStatus.setAttribute("aria-atomic", "true");
    const exportHelp = node("p", "Die unverschlüsselte CSV enthält nur Viertelstundenwerte aus den vorhandenen Messtagen. Wähle zum Speichern einen lokalen Ordner.", "ed-note");
    const exportActions = node("div", undefined, "ed-actions");
    exportActions.append(exportPrepare, exportSave);
    exportForm.append(exportFields, exportActions);
    exportPanel.append(node("h2", "Messwerte herunterladen"), exportHelp, exportForm, exportStatus);
    if (canExport) panels.data.append(exportPanel);
    controls.push(exportPrepare, exportSave);
    let preparedExport = null, exportAbort = null;
    function resetMeasurementExport() {
      preparedExport = null;
      exportSave.hidden = true;
      exportStatus.textContent = "";
      exportAbort?.abort();
      exportAbort = null;
    }
    function paintMeasurementExport(simpleView, demo) {
      const hide = !canExport || simpleView || demo || Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      exportPanel.hidden = hide;
      if (hide) {
        if (preparedExport) resetMeasurementExport();
        return;
      }
      const dates = state.days || [];
      const enabled = dates.length > 0 && state.storageStatus !== "unavailable";
      exportForm.hidden = !enabled;
      if (!enabled) {
        resetMeasurementExport();
        exportStatus.textContent = "Sobald eigene Messwerte vorliegen, kannst du hier einen Zeitraum herunterladen.";
        return;
      }
      const earliest = dates.at(-1), latest = dates[0];
      for (const input of [exportFrom, exportTo]) {
        input.min = earliest;input.max = latest;
      }
      if (!exportFrom.value) exportFrom.value = earliest;
      if (!exportTo.value) exportTo.value = latest;
    }
    exportForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!active || busy || exportPanel.hidden || exportForm.hidden || !exportForm.reportValidity()) return;
      resetMeasurementExport();
      const from = exportFrom.value, to = exportTo.value, id = ++generation;
      busy = true;paint();
      try {
        const result = await service.exportMeasurements(from, to);
        if (!active || id !== generation || exportPanel.hidden) return;
        preparedExport = {...result, from, to};
        exportSave.hidden = false;
        exportStatus.textContent = result.count + " Werte aus " + result.dayCount + (result.dayCount === 1 ? " Tag bereit." : " Tagen bereit.");
      } catch (failure) {
        if (active && id === generation) exportStatus.textContent = viewMessage(failure);
      } finally {
        if (active && id === generation) {
          busy = false;paint();
          if (preparedExport) exportSave.focus();
        }
      }
    });
    async function saveExport() {
      if (!active || busy || exportPanel.hidden || !preparedExport) return;
      const {csv,from,to} = preparedExport;
      if (!isAndroid) {
        let url;
        try {
          url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8"}));
          const link = node("a");
          link.href = url;link.download = "Energie-Agent-Austria-Messwerte-" + from + "_bis_" + to + ".csv";link.hidden = true;
          exportPanel.append(link);
          try {link.click();} finally {link.remove();}
          const downloadUrl = url;
          setTimeout(() => URL.revokeObjectURL(downloadUrl), 30000);
          exportStatus.textContent = "Der Download wurde an den Browser übergeben.";
        } catch (_) {
          if (url) URL.revokeObjectURL(url);
          exportStatus.textContent = "Der Download konnte nicht gestartet werden.";
        }
        return;
      }
      const request = new AbortController();
      exportAbort = request;busy = true;paint();
      try {
        const result = await saveNativeExport(csv, {signal:request.signal});
        if (active && exportAbort === request) exportStatus.textContent = result.saved ? "CSV-Datei gespeichert." : "Das Speichern wurde abgebrochen.";
      } catch (_) {
        if (active && exportAbort === request) exportStatus.textContent = "Die CSV-Datei konnte nicht gespeichert werden. Prüfe den gewählten Ordner.";
      } finally {
        if (exportAbort === request) exportAbort = null;
        if (active) {busy = false;paint();}
      }
    }
    const netTariffs = globalThis.EnergyNetTariff?.createView?.(document, {idPrefix:"local-net-tariff", classes:{card:"ed-card", input:"ed-input", note:"ed-note"}});
    if (netTariffs) {netTariffs.classList.add("el-advanced-option");panels.data.append(netTariffs);}
    let energySharingCard = null;
    if (isAndroid) {
      const p2p = node("details", undefined, "ed-card el-advanced-option");
      p2p.id = "local-energy-sharing";
      p2p.append(node("summary", "Strom teilen · Energiegemeinschaft und P2P"),
        node("p", "Du kannst zusätzlich zu deinem Stromliefervertrag an einer Energiegemeinschaft teilnehmen oder erneuerbaren Strom per P2P-Vertrag teilen. Eine EEG oder BEG und ein P2P-Vertrag sind unterschiedliche Wege."),
        node("h3", "Was brauchst du?"),
        node("p", "Für einen P2P-Vertrag braucht ihr die beteiligten Anlagen und Zählpunkte, die vereinbarte Aufteilung und eine Meldung an den Netzbetreiber. Die Zuordnung erfolgt je Viertelstunde. Für deinen restlichen Strom bleibt die Lieferantenwahl frei."),
        node("h3", "Was ändert sich 2027 und 2028?"),
        node("p", "Seit Oktober 2026 gelten die Regeln zur gemeinsamen Energienutzung. Netzbetreiberübergreifende Abläufe sind laut Koordinationsstelle voraussichtlich ab April 2027 möglich. Frag bei den beteiligten Netzbetreibern nach."),
        node("p", "Ab 1. Jänner 2027 gelten die Grundsätze für reduzierte Netznutzungsentgelte im Nahebereich. Ob dein Anschluss dazugehört, hängt vom Netz ab. Der Netzbetreiber gibt dazu binnen 14 Tagen Auskunft."),
        node("p", "Bis zu fünf Teilnahmen je Anlage sind möglich. Bis 1. April 2028 muss es möglich sein, die Zuordnung und Teilnahmefaktoren mehrmals täglich anzupassen."),
        node("p", "In der App ist das eine Orientierung. Teilnahme und Abrechnung sind noch nicht angebunden. Stand 4. Dezember 2026 · ElWG §§ 68–72, SNE-G-V § 9.", "ed-note"));
      panels.data.append(p2p);energySharingCard = p2p;
    }
    panels.data.append(help);
    const demoAssistant = node("section", undefined, "ed-card el-demo-assistant");demoAssistant.id = "local-demo-assistant";
    const demoLabel = node("p", "Nur Beispieldaten · kein eigener Haushalt", "ed-agent-label");
    const demoTitle = node("h2");demoTitle.id = "local-demo-title";demoTitle.tabIndex = -1;
    const demoStepText = node("p", "", "ed-note");demoStepText.id = "local-demo-step";
    const demoProfileLabel = node("label", "Beispielnetzbetreiber", "ed-field");demoProfileLabel.id="local-demo-profile-label";
    const demoProfileSelect = node("select", undefined, "ed-input");demoProfileSelect.id="local-demo-profile";demoProfileLabel.htmlFor=demoProfileSelect.id;
    for (const profile of exampleProfiles) {const option=node("option",profile.label+" · Beispiel");option.value=profile.id;demoProfileSelect.append(option);}
    demoProfileSelect.value=exampleProfile.id;demoProfileLabel.append(demoProfileSelect);
    demoProfileSelect.addEventListener("change",()=>{
      if(!active||busy||demoStep!==1||!canChangeExample)return;
      const selected=demoProfileSelect.value;
      if(!["wienernetze","netz-noe"].includes(selected)||selected===exampleProfile.id){demoProfileSelect.value=exampleProfile.id;return;}
      resetDemoApproval();service.invalidatePending?.();
      try {platform.changeExampleProfile(selected);}
      catch (_) {demoProfileSelect.value=exampleProfile.id;setMessage("Das andere Beispiel konnte nicht geöffnet werden. Deine eigenen Angaben bleiben unverändert.",true);paint();}
    });
    const demoInvoice = node("div", undefined, "el-demo-invoice");demoInvoice.id = "local-demo-invoice";
    demoInvoice.append(node("strong", "Beispielrechnung"), node("p", "Netzbetreiber: "+exampleProfile.label), node("p", "Diese Angaben und alle Verbrauchswerte sind erfunden."));
    const demoMeterLabel = node("label", "Beispielzähler", "ed-field");demoMeterLabel.id="local-demo-meter-label";
    const demoMeter = node("select", undefined, "ed-input");demoMeter.id = "local-demo-meter";demoMeterLabel.htmlFor = demoMeter.id;
    for (const [index,id] of demoMeters.entries()) {const option=node("option", "Beispiel " + (index+1) + " · …" + id.slice(-6));option.value=id;demoMeter.append(option);}
    demoMeter.value=demoMeters[0];demoMeterLabel.append(demoMeter);
    const demoNext = button("Beispielangaben ansehen", () => {if (!busy && demoStep === 1) {resetDemoApproval();demoStep=2;demoConfirmed=false;paint();demoTitle.focus();}}, true);demoNext.id="local-demo-next";
    const demoReview = node("p");demoReview.id="local-demo-review";
    const demoConsent = node("input");demoConsent.type="checkbox";demoConsent.id="local-demo-confirm";
    const demoConsentLabel=node("label",undefined,"el-check");demoConsentLabel.id="local-demo-confirm-label";demoConsentLabel.append(demoConsent,node("span","Ich bestätige diesen erfundenen Beispielanschluss."));
    demoConsent.addEventListener("change",()=>{demoConfirmed=demoConsent.checked;if(!demoConfirmed)resetDemoApproval();paint();});
    demoMeter.addEventListener("change",()=>{resetDemoApproval();demoConfirmed=false;demoConsent.checked=false;paint();});
    const demoConfirm=button("Freigabe üben",()=>{void requestDemoApproval();},true);demoConfirm.id="local-demo-confirm-next";
    const demoApprovalStatus=node("p",undefined,"el-approval-status");demoApprovalStatus.id="local-demo-approval-status";demoApprovalStatus.setAttribute("role","status");demoApprovalStatus.setAttribute("aria-live","polite");
    const demoPortal=node("section",undefined,"el-example-portal");demoPortal.id="local-demo-portal";
    const demoPortalTitle=node("h3","Freigabe im Beispielportal");demoPortalTitle.tabIndex=-1;
    demoPortal.append(demoPortalTitle,node("p","Nur eine Offline-Übung. Kein Portal wird geöffnet. Es werden keine eigenen Daten freigegeben.","ed-note"));
    const demoGrant=button("Beispiel freigeben",()=>{void respondDemoApproval("granted");},true);demoGrant.id="local-demo-approval-grant";
    const demoReject=button("Ablehnen",()=>{void respondDemoApproval("rejected");});demoReject.id="local-demo-approval-reject";
    const demoCancel=button("Freigabe abbrechen",()=>{resetDemoApproval();setMessage("Die Freigabeübung wurde abgebrochen. Eigene Angaben bleiben unverändert.");paint();demoConfirm.focus();});demoCancel.id="local-demo-approval-cancel";
    demoPortal.append(demoGrant,demoReject,demoCancel);
    const demoOpen=button("Beispielübersicht öffnen",()=>{if(!busy&&demoStep===3){demoStep=0;demoTour="overview";currentTab="overview";paint();scheduleNavigationMeasurement();title.focus();header.scrollIntoView({block:"start",behavior:"instant"});}},true);demoOpen.id="local-demo-open-overview";
    const demoBack=button("Angaben ändern",()=>{if(demoStep>1){resetDemoApproval();demoStep=1;demoConfirmed=false;setMessage("");paint();demoTitle.focus();}},false);demoBack.id="local-demo-back";
    const demoSkip=button("Direkt zur Beispielübersicht",()=>{if(demoStep){resetDemoApproval();demoStep=0;demoTour=null;currentTab="overview";paint();scheduleNavigationMeasurement();title.focus();}},false);demoSkip.id="local-demo-skip";
    const demoNote=node("p","Die Übung öffnet keine persönlichen Angaben. Kamera und eigene Rechnungen gehören zum getrennten lokalen Bereich.","ed-note");
    demoAssistant.append(demoLabel,demoStepText,demoTitle,demoProfileLabel,demoInvoice,demoMeterLabel,demoNext,demoReview,demoConsentLabel,demoConfirm,demoApprovalStatus,demoPortal,demoOpen,demoNote,demoBack,demoSkip);
    controls.push(demoProfileSelect,demoMeter,demoNext,demoConsent,demoConfirm,demoGrant,demoReject,demoCancel,demoOpen,demoBack,demoSkip);
    const demoOverviewNext=button("Weiter zum Agenten",()=>{if(!busy&&demoTour){demoTour="agent";navigateTo("agent");}},true);demoOverviewNext.id="local-demo-overview-next";
    if(demoOnly)report.append(demoOverviewNext);
    const demoBackupCoach=node("section",undefined,"ed-card el-demo-coach");demoBackupCoach.id="local-demo-backup-coach";
    const demoBackupText=node("p");demoBackupText.id="local-demo-backup-status";
    const demoSave=button("Beispieltage einmal speichern",()=>{if(!busy&&storeDemoOnce)storeDemoOnce();},true);demoSave.id="local-demo-save";
    const demoBackup=button("Sicherung öffnen",()=>{if(!busy&&demoStored)openBackup(false,true,true);},true);demoBackup.id="local-demo-backup";
    const demoFinish=button("Übung beenden",()=>{if(!busy){demoTour=null;paint();}},false);demoFinish.id="local-demo-finish";
    demoBackupCoach.append(node("h2","Beispielsicherung"),demoBackupText,demoSave,demoBackup,demoFinish);controls.push(demoSave,demoBackup,demoFinish);
    if(demoOnly){panels.data.replaceChildren(demoBackupCoach,...Array.from(panels.data.children));}
    function resetDemoApproval(){
      demoGeneration++;demoApproval?.cancel();
      if(demoApprovalTimer!==null){clearTimeout(demoApprovalTimer);demoApprovalTimer=null;}
      if(demoStep&&busy){service.invalidatePending?.();if(exampleMeter)demoCancellation=Promise.resolve(exampleMeter.disconnect()).catch(()=>{});busy=false;}
    }
    async function requestDemoApproval(){
      if(!active||busy||demoStep!==2||!demoConfirmed||!demoMeters.includes(demoMeter.value)||!demoApproval)return;
      const token=++demoGeneration;
      await demoCancellation;if(!active||token!==demoGeneration||demoStep!==2)return;
      const result=await demoApproval.request();
      if(!active||token!==demoGeneration||demoStep!==2)return;
      if(result.status==="waiting")demoApprovalTimer=setTimeout(()=>{demoApprovalTimer=null;if(active&&token===demoGeneration&&demoStep===2){demoApproval.snapshot();paint();}},120001);
      paint();if(result.status==="waiting")demoPortalTitle.focus();
    }
    async function respondDemoApproval(status){
      if(!active||busy||demoStep!==2||!demoConfirmed||demoApproval?.snapshot().status!=="waiting")return;
      const token=demoGeneration;
      const result=await demoApproval.respond(status);
      if(!active||token!==demoGeneration||demoStep!==2)return;
      if(demoApprovalTimer!==null){clearTimeout(demoApprovalTimer);demoApprovalTimer=null;}
      if(result.status==="granted")await confirmGuidedDemo();else{paint();demoApprovalStatus.focus();}
    }
    async function confirmGuidedDemo(){
      if(!active||busy||demoStep!==2||!demoConfirmed||!demoMeters.includes(demoMeter.value)||demoApproval?.snapshot().status!=="granted")return;
      const token=++demoGeneration, selected=demoMeter.value;busy=true;setMessage("Beispieltage werden auf diesem Gerät vorbereitet …");paint();
      const current=()=>active&&token===demoGeneration&&demoStep===2&&demoApproval?.snapshot().status==="granted";
      try{
        if(exampleMeter){
          const began=await exampleMeter.begin();if(!current())return;
          if(!began?.meters?.some(item=>item.id===selected))throw Error("example-meter-unavailable");
          await exampleMeter.confirm(selected,{confirmed:true});if(!current())return;
          await exampleMeter.readYesterday();if(!current())return;
        }
        const next=await service.example();if(!current())return;
        if(!next?.demo||next.source!=="demo")throw Error("example-only");
        state=next;connectDemoForTour?.();demoStep=3;setMessage("");
      }catch(_){if(current())setMessage("Das Beispiel konnte nicht vorbereitet werden. Wähle „Angaben ändern“, um einen anderen Beispielzähler zu prüfen, oder öffne die Beispielübersicht direkt.",true);}
      finally{if(active&&token===demoGeneration){busy=false;paint();demoTitle.focus();}}
    }
    function paintDemoAssistant(){
      demoAssistant.hidden=!demoStep;demoStepText.textContent=demoStep?"Schritt "+demoStep+" von 3 · Beispielübung":"";
      demoTitle.textContent=["","Beispielanschluss auswählen","Prüfen und Freigabe üben","Dein Beispiel ist bereit"][demoStep]||"";
      demoInvoice.hidden=demoMeterLabel.hidden=demoNext.hidden=demoStep!==1;
      // The profile selector already names this invented operator. Avoid the
      // duplicate example invoice pushing the primary action below the screen.
      if (canChangeExample) demoInvoice.hidden=true;
      demoProfileLabel.hidden=demoStep!==1||!canChangeExample;
      demoProfileSelect.disabled=busy||!canChangeExample;demoProfileSelect.value=exampleProfile.id;
      if (exampleProfile.id === "netz-noe") demoMeterLabel.hidden=true;
      demoReview.hidden=demoConsentLabel.hidden=demoConfirm.hidden=demoStep!==2;
      demoReview.textContent=exampleProfile.label+" · erfundener Zählpunkt endet auf …"+demoMeter.value.slice(-6);
      const approval=demoApproval?.snapshot(), waiting=approval?.status==="waiting";
      demoConsent.checked=demoConfirmed;demoConsent.disabled=busy||waiting;
      demoConfirm.disabled=busy||!demoConfirmed||!demoApproval;demoConfirm.hidden=demoStep!==2||waiting;
      demoConfirm.textContent=approval&&["rejected","timeout","expired","revoked"].includes(approval.status)?"Freigabe erneut üben":"Freigabe üben";
      demoPortal.hidden=demoStep!==2||!waiting;
      demoApprovalStatus.hidden=!demoStep||demoStep===1;
      demoApprovalStatus.tabIndex=-1;
      demoApprovalStatus.textContent=approval?approval.label+(waiting?" · Erlaube oder beende die Offline-Übung unten.":approval.status==="granted"?" · Nur erfundene Werte.":approval.status==="idle"?" · Die Bestätigung deiner Angaben erteilt noch keine Freigabe.":" · Es wurden keine eigenen Daten verändert."):"Die Freigabeübung ist auf diesem Gerät nicht verfügbar. Du kannst direkt zur Beispielübersicht wechseln.";
      demoAssistant.setAttribute("data-approval-status",approval?.status||"unavailable");
      demoOpen.hidden=demoStep!==3;demoBack.hidden=demoStep<2;
      demoBack.disabled=false;demoSkip.disabled=false;demoCancel.disabled=false;
      demoOverviewNext.hidden=demoTour!=="overview"||Boolean(demoStep);
      demoBackupCoach.hidden=demoTour!=="backup"||Boolean(backupView);
      demoBackupText.textContent=!storeDemoOnce?"Die Beispielsicherung ist auf diesem Testgerät nicht verfügbar. Du kannst die Übung hier beenden.":demoStored?"Beispieltage gespeichert. Auf einem neuen Gerät bleibt die tägliche Aktualisierung aus.":"Speichere die Beispieltage einmalig. Dabei wird keine tägliche Aktualisierung eingeschaltet.";
      demoSave.hidden=demoStored;demoSave.disabled=busy||!storeDemoOnce;
      demoBackup.hidden=!demoStored;demoFinish.disabled=busy;
    }

    const setupSteps = node("section", undefined, "ed-card el-first-setup-steps");
    setupSteps.id = "local-first-setup";setupSteps.hidden = true;
    const stepText = node("p", undefined, "ed-agent-label");
    stepText.id = "local-first-setup-step";stepText.setAttribute("role", "status");
    const setupBack = button("Vorheriger Schritt", () => goToSetupStage(setupStage - 1));
    setupBack.id = "local-first-setup-back";
    const setupCancel = button("Einrichtung abbrechen", requestSetupExit);setupCancel.id = "local-first-setup-cancel";
    const setupStepActions = node("div", undefined, "ed-actions");
    setupStepActions.append(setupBack, setupCancel);
    const exitPrompt = node("div", undefined, "ed-erase");
    exitPrompt.id = "local-first-setup-exit";exitPrompt.hidden = true;
    const exitTitle = node("h3", "Einrichtung wirklich verlassen?");
    exitTitle.tabIndex = -1;
    const stay = button("Weiter einrichten", () => {setupExitOpen = false;paint();setupCancel.focus();}, true);stay.id = "local-first-setup-stay";
    const leaveSetup = button("Zur Startseite", () => {if (setupExitOpen && !busy) void switchHousehold({confirmed:true});});
    leaveSetup.id = "local-first-setup-leave";
    const exitActions = node("div", undefined, "ed-actions");exitActions.append(stay, leaveSetup);
    exitPrompt.append(exitTitle, node("p", "Nicht gespeicherte Eingaben werden verworfen. Bereits gespeicherte Angaben bleiben erhalten."), exitActions);
    setupSteps.append(stepText, exitPrompt);
    const setupReview = node("section", undefined, "ed-card");
    setupReview.id = "local-first-setup-review";setupReview.hidden = true;
    const setupReviewTitle = node("h2", "Stimmen diese Angaben?");setupReviewTitle.tabIndex = -1;
    const setupSummary = node("ul");setupSummary.id = "local-first-setup-summary";
    const confirmSetup = button("Angaben bestätigen und weiter", () => {if (!busy && !setupExitOpen && setupStage === 2) goToSetupStage(3);}, true);
    confirmSetup.id = "local-first-setup-confirm";
    setupReview.append(setupReviewTitle, setupSummary, node("p", "Ein Vertrag ist freiwillig. Du kannst ihn später im Reiter „Vertrag“ fotografieren. Eigene Verbrauchswerte brauchen eine verfügbare Datenquelle.", "ed-note"), confirmSetup);
    const setupSave = node("section", undefined, "ed-card");
    setupSave.id = "local-first-setup-storage";setupSave.hidden = true;
    const setupSaveTitle = node("h2", "Deine Übersicht ist bereit");setupSaveTitle.tabIndex = -1;
    const keepSetup = node("input");keepSetup.type = "checkbox";keepSetup.id = "local-first-setup-keep";
    const keepSetupLabel = node("label", undefined, "el-check");keepSetupLabel.append(keepSetup, node("span", "Auf diesem Gerät verschlüsselt merken"));
    const rememberSetup = button("Übersicht öffnen", () => {
      if (!active || busy || setupExitOpen || setupStage !== 3) return;
      if (!keepSetup.checked) {goToSetupStage(0);return;}
      if (state.storageStatus === "unavailable") {setMessage(storageUnavailable,true);return;}
      void change(() => service.setRemember(true), "Deine Angaben werden verschlüsselt gespeichert …", "Deine Einrichtung ist auf diesem Gerät gespeichert.").then(() => {
        if (active && setupStage === 3 && !error && state.remembered && state.storageStatus === "saved") goToSetupStage(0);
      });
    }, true);
    rememberSetup.id = "local-first-setup-remember";
    const setupStorageNote = node("p", undefined, "ed-note");setupStorageNote.id = "local-first-setup-storage-note";
    setupSave.append(setupSaveTitle, keepSetupLabel, rememberSetup, setupStorageNote);
    const skipMeterFallback = button("Anschluss später einrichten", () => {if (setupStage === 1) goToSetupStage(2);});
    skipMeterFallback.id = "local-first-setup-skip-meter";
    const setupAfterMeter = node("div", undefined, "ed-actions");setupAfterMeter.hidden = true;setupAfterMeter.append(skipMeterFallback);
    controls.push(setupBack, setupCancel, stay, leaveSetup, confirmSetup, keepSetup, rememberSetup, skipMeterFallback);

    if (demoOnly) root.append(header, navigation, feedback, demoAssistant, ...Object.values(panels));
    else root.append(header, navigation, feedback, setupSteps, ...Object.values(panels), setupAfterMeter, setupReview, setupSave, setupStepActions);
    if (isAndroid) root.append(simpleLabel);
    if (!demoOnly && !isAndroid) root.append(node("p", "Privater Open-Source-Prototyp · Lokale Auswertung · Zeiten für Wien", "ed-footer"));

    function goToSetupStage(stage) {
      if (!active || busy || !setupStage || setupExitOpen || ![0, 1, 2, 3].includes(stage)) return;
      if (contractScanView) closeContractScan();
      if (invoiceView) closeInvoice();
      if (meterDocumentsView) closeMeterDocuments();
      setupStage = stage;
      if (stage === 3) keepSetup.checked = state.remembered === true;
      navigateTo(stage ? "data" : "overview");
      if (stage === 1) meterGuideTitle.focus({preventScroll: true});
      if (stage === 2) setupReviewTitle.focus();
      if (stage === 3) setupSaveTitle.focus();
      if (stage === 0) scheduleNavigationMeasurement();
    }

    function requestSetupExit() {
      if (!active || busy || !setupStage) return;
      if (contractScanView) closeContractScan();
      if (invoiceView) closeInvoice();
      if (meterDocumentsView) closeMeterDocuments();
      setupExitOpen = true;paint();exitTitle.focus();
    }

    const wall = node("section", undefined, "el-wall");
    wall.id = "local-wall";
    wall.hidden = true;
    wall.setAttribute("aria-label", "Stromfluss im Beispielhaushalt");
    const wallTop = node("div", undefined, "el-wall-top");
    const closeWallButton = button("Zur Übersicht", () => closeWall(true));
    closeWallButton.id = "local-wall-close";
    const wallTime = node("strong");
    wallTime.id = "local-wall-time";
    const wallClock = node("div", undefined, "el-wall-clock");
    wallClock.append(node("span", "Simulation · 15-Minuten-Schritte"), wallTime);
    wallTop.append(wallClock, closeWallButton);
    const scene = node("div", undefined, "el-house-scene");
    const flowDiagram = node("div", undefined, "el-energy-diagram");
    const flowNodes = {};
    for (const [key, label, icon] of [["production", "PV-Anlage", "production"], ["consumption", "Haushalt", "overview"], ["battery", "Speicher", "battery"], ["grid", "Stromnetz", "grid"]]) {
      const card = button(undefined, () => {
        if (wall.hidden) return;
        selectedFlowNode = key;
        renderWall();
      });
      card.classList.add("el-energy-node", "el-energy-" + key);
      card.id = "local-wall-node-" + key;
      card.setAttribute("aria-controls", "local-wall-flow-detail");
      const heading = node("span", undefined, "el-energy-label");
      heading.append(navigationIcon(icon), node("span", label));
      const value = node("strong");
      value.id = "local-wall-" + key;
      const status = node("small");
      status.id = "local-wall-" + key + "-status";
      const connector = node("span", undefined, "el-energy-connector el-energy-line-" + key);
      connector.id = "local-wall-line-" + key;
      connector.setAttribute("aria-hidden", "true");
      card.append(heading, value, status);
      flowDiagram.append(card, connector);
      flowNodes[key] = {card, value, status, connector, label};
    }
    const flowHub = node("span", "Stromfluss", "el-energy-hub");
    const hubLine = node("span", undefined, "el-energy-hub-line");
    hubLine.setAttribute("aria-hidden", "true");
    flowDiagram.append(scene, hubLine, flowHub);
    const flowDetail = node("section", undefined, "ed-card el-energy-detail");
    flowDetail.id = "local-wall-flow-detail";
    const flowDetailTitle = node("h2");
    flowDetailTitle.id = "local-wall-flow-detail-title";
    flowDetail.setAttribute("aria-labelledby", flowDetailTitle.id);
    const flowDetailText = node("p");
    const batteryGauge = node("progress");
    batteryGauge.max = 100;
    batteryGauge.setAttribute("aria-label", "Simulierter Ladestand");
    flowDetail.append(flowDetailTitle, flowDetailText, batteryGauge);
    const wallHistoryCard = node("section", undefined, "el-wall-reading el-wall-history");
    const wallHistoryTitle = node("h2", "Vortag im Beispiel");
    const wallHistoryValue = node("strong");
    wallHistoryValue.id = "local-wall-history";
    const wallHistoryNote = node("p", undefined, "ed-note");
    wallHistoryCard.append(wallHistoryTitle, wallHistoryValue, wallHistoryNote);
    const wallSettings = node("section", undefined, "ed-card el-energy-settings");
    const timeLabel = node("label", "Uhrzeit im Beispiel", "el-energy-time-label");
    timeLabel.htmlFor = "local-wall-time-slider";
    const timeSlider = node("input");
    timeSlider.type = "range";timeSlider.min = "0";timeSlider.max = "95";timeSlider.step = "1";
    timeSlider.id = "local-wall-time-slider";
    timeSlider.addEventListener("input", () => {
      const index = Number(timeSlider.value);
      if (wall.hidden || !Number.isInteger(index) || index < 0 || index > 95) return;
      paused = true;flowIndex = index;syncWallTimer();renderWall();
    });
    const hourMarks = node("div", undefined, "el-energy-time-marks");
    hourMarks.setAttribute("aria-hidden", "true");
    for (const text of ["00:00", "06:00", "12:00", "18:00", "23:45"]) hourMarks.append(node("span", text));
    const batteryLabel = node("label", undefined, "el-check");
    const useBattery = node("input");
    useBattery.type = "checkbox";useBattery.id = "local-wall-use-battery";
    useBattery.addEventListener("change", () => {if (!wall.hidden) renderWall();});
    batteryLabel.append(useBattery, node("span", "Mit Batteriespeicher simulieren"));
    const wallControls = node("div", undefined, "ed-actions el-wall-actions");
    const pauseWall = button("Simulation pausieren", () => {
      if (wall.hidden) return;
      paused = !paused;
      syncWallTimer();
    });
    pauseWall.id = "local-wall-pause";
    const nextWall = button("Nächste Viertelstunde", () => {
      if (wall.hidden) return;
      paused = true;
      syncWallTimer();
      nextFlowSample();
    });
    nextWall.id = "local-wall-next";
    wallControls.append(pauseWall, nextWall);
    wallSettings.append(timeLabel, timeSlider, hourMarks, batteryLabel, wallControls);
    wall.append(wallTop, flowDiagram, flowDetail, wallSettings, wallHistoryCard);
    root.append(wall);
    container.replaceChildren(root);

    const motionPreference = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    let flowIndex = 48, flowTimer = null, paused = false, wallBackPending = false;
    let selectedFlowNode = "battery";
    let wallSummary = null, wallHistory = null;
    const wallAvailable = () => state.demo === true && state.selectedDay?.demo === true && Array.isArray(state.summary?.slots) && typeof globalThis.EnergieFlowDemo?.flow === "function";
    function renderWall() {
      if (wallSummary !== state.summary) {
        wallSummary = state.summary;
        wallHistory = EnergieFlowDemo.historyByTime(wallSummary.slots);
      }
      const sample = EnergieFlowDemo.flow(flowIndex, useBattery.checked);
      const watts = value => number.format(value) + " W";
      const charge = sample.capacityWh ? Math.min(100, Math.round(sample.batteryWh / sample.capacityWh * 100)) : 0;
      function update(key, value, status, direction) {
        const entry = flowNodes[key];
        entry.value.textContent = value;
        entry.status.textContent = status;
        entry.connector.setAttribute("data-direction", direction);
        entry.connector.textContent = direction === "up" ? "↑" : direction === "down" ? "↓" : "·";
        entry.card.setAttribute("aria-pressed", String(key === selectedFlowNode));
      }
      wallTime.textContent = sample.time + " Uhr";
      timeSlider.value = String(flowIndex);
      timeSlider.setAttribute("aria-valuetext", wallTime.textContent);
      update("production", watts(sample.productionW), sample.productionW ? "Erzeugt Strom" : "Keine Erzeugung", sample.productionW ? "down" : "idle");
      update("consumption", watts(sample.consumptionW), "Verbraucht Strom", "up");
      update("battery", useBattery.checked ? charge + " %" : "Aus",
        sample.chargeW ? "Lädt mit " + watts(sample.chargeW) : sample.dischargeW ? "Liefert " + watts(sample.dischargeW) : useBattery.checked ? "Kein Stromfluss" : "Ohne Speicher",
        sample.chargeW ? "down" : sample.dischargeW ? "up" : "idle");
      update("grid", watts(sample.gridImportW || sample.gridExportW),
        sample.gridImportW ? "Bezug aus dem Netz" : sample.gridExportW ? "Einspeisung ins Netz" : "Kein Stromfluss",
        sample.gridImportW ? "up" : sample.gridExportW ? "down" : "idle");
      flowDetailTitle.textContent = flowNodes[selectedFlowNode].label + " · " + sample.time + " Uhr";
      const descriptions = {
        production: sample.productionW ? "Von der PV-Anlage gehen " + watts(sample.directW) + " in den Haushalt, " + watts(sample.chargeW) + " in den Speicher und " + watts(sample.gridExportW) + " ins Netz." : "Die PV-Anlage liefert zu dieser Beispielzeit keinen Strom.",
        consumption: "Der Haushalt erhält " + watts(sample.directW) + " von der PV-Anlage, " + watts(sample.dischargeW) + " aus dem Speicher und " + watts(sample.gridImportW) + " aus dem Netz.",
        battery: useBattery.checked ? "Der Speicher enthält zu Beginn dieser Viertelstunde " + metricNumber.format(sample.batteryWh / 1000) + " von " + metricNumber.format(sample.capacityWh / 1000) + " kWh. " + (sample.chargeW ? "Er lädt mit überschüssigem Sonnenstrom." : sample.dischargeW ? "Er liefert Strom an den Haushalt." : "Er lädt gerade nicht und gibt keinen Strom ab.") : "Die Simulation läuft ohne Batterie. Überschuss geht direkt ins Netz. Wenn Solarstrom fehlt, liefert das Netz den Rest.",
        grid: sample.gridImportW ? "Das Stromnetz deckt den Teil des Verbrauchs, den PV-Anlage und Speicher zu dieser Zeit nicht liefern." : sample.gridExportW ? "Überschüssiger Strom, den der Haushalt und der Speicher in dieser Viertelstunde nicht aufnehmen, fließt ins Netz." : "In dieser Viertelstunde fließt kein Strom ins Netz und keiner aus dem Netz zurück."
      };
      flowDetailText.textContent = descriptions[selectedFlowNode];
      batteryGauge.hidden = selectedFlowNode !== "battery" || !useBattery.checked;
      batteryGauge.value = charge;
      const historical = wallHistory.get(sample.time);
      wallHistoryValue.textContent = Number.isFinite(historical) ? number.format(historical) + " kWh" : "–";
      wallHistoryNote.textContent = dateLabel(wallSummary.date) + ", " + sample.time + " Uhr · " +
        (Number.isFinite(historical) ? "Verbrauch in dieser Viertelstunde." : "Kein eindeutiger Wert für diese Viertelstunde.");
    }
    function nextFlowSample() {
      flowIndex = (flowIndex + 1) % 96;
      renderWall();
    }
    function syncWallTimer() {
      if (flowTimer !== null) clearInterval(flowTimer);
      flowTimer = null;
      const playing = active && !wall.hidden && !paused && document.visibilityState === "visible";
      wall.setAttribute("data-running", String(playing));
      pauseWall.textContent = paused ? "Simulation fortsetzen" : "Simulation pausieren";
      if (playing) flowTimer = setInterval(nextFlowSample, 6000);
    }
    function onMotionChange(event) {
      if (event.matches && !wall.hidden) { paused = true; syncWallTimer(); }
    }
    function openWall(addHistory) {
      if (!active || busy || wallBackPending || !wall.hidden || currentTab !== "overview" || !wallAvailable()) return;
      if (addHistory && globalThis.history && history.state?.eaaWall !== true) {
        try { history.pushState({...history.state, eaaWall: true}, ""); } catch { /* The in-app return button also works without browser history. */ }
      }
      const image = node("img", undefined, "el-house-image");
      image.alt = "Haus mit Photovoltaikanlage am Dach und Batteriespeicher an der Außenwand";
      image.src = "hausgarten.png";
      scene.replaceChildren(image);
      wall.hidden = false;
      navigation.hidden = source.hidden = panels.overview.hidden = true;
      title.textContent = "Daueransicht";
      flowIndex = 48;
      useBattery.checked = true;
      selectedFlowNode = "battery";
      paused = Boolean(motionPreference?.matches);
      renderWall();
      syncWallTimer();
      title.focus({preventScroll: true});
      header.scrollIntoView({block: "start", behavior: "instant"});
    }
    function closeWall(removeHistory) {
      if (wall.hidden) return;
      wall.hidden = true;
      syncWallTimer();
      scene.replaceChildren();
      wallSummary = wallHistory = null;
      navigation.hidden = source.hidden = false;
      if (removeHistory && globalThis.history?.state?.eaaWall === true) {
        wallBackPending = true;
        try { history.back(); } catch { wallBackPending = false; }
      }
      paint();
      if (!showWall.hidden) showWall.focus();
    }
    function onWallHistory() {
      wallBackPending = false;
      if (globalThis.history?.state?.eaaWall === true) openWall(false);
      else closeWall(false);
    }
    function onWallKey(event) {
      if (event.key === "Escape" && !wall.hidden) { event.preventDefault(); closeWall(true); }
      else if (event.key === "Escape" && contractScanView) {event.preventDefault();closeContractScan(true);}
      else if (event.key === "Escape" && meterDocumentsView) {event.preventDefault();meterDocumentsView.requestClose();}
    }

    function navigateTo(id) {
      if (!active || busy || !panels[id] || demoStep) return;
      if (setupStage && id !== "data") return;
      if (id !== currentTab && invoiceReading) {invoiceReadGeneration++;invoiceReading = false;}
      if (id !== currentTab) resetMeasurementExport();
      if (invoiceView && id !== currentTab) closeInvoice();
      if (meterDocumentsView && id !== currentTab) closeMeterDocuments();
      if (contractScanView && id !== currentTab) closeContractScan();
      if (backupView && id !== currentTab) closeBackup();
      if (!wall.hidden) closeWall(true);
      forgetSavedOpen = false;
      leaveHouseholdOpen = false;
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
      if (root.getAttribute("data-restore-only") === "true") {
        navigationSpaces.set(navigationSpaceOwner,0);
        const value = Math.max(0,...navigationSpaces.values()) + "px";
        if (documentStyle.getPropertyValue("--el-navigation-space") !== value) documentStyle.setProperty("--el-navigation-space",value);
        appliedNavigationSpace = value;
        return;
      }
      const styles = getComputedStyle(navigation);
      const pixels = value => Number.parseFloat(value) || 0;
      const available = navigation.clientWidth - pixels(styles.paddingLeft) - pixels(styles.paddingRight);
      if (!(available > 0)) return;
      const gap = pixels(styles.columnGap);
      const widest = Math.max(...tabLabelsToMeasure.map(label => {
        const buttonStyle = getComputedStyle(label.parentElement);
        return Math.max(25, label.getBoundingClientRect().width) + pixels(buttonStyle.paddingLeft) + pixels(buttonStyle.paddingRight) + pixels(buttonStyle.borderLeftWidth) + pixels(buttonStyle.borderRightWidth);
      }));
      const count = tabLabelsToMeasure.length;
      const columns = count * widest + (count - 1) * gap <= available ? count : 2 * widest + gap <= available ? 2 : 1;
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

    function isSimpleView() {
      return isAndroid ? state.settings?.simpleView !== false : state.settings?.simpleView === true;
    }
    function paintComfort(demo, agentEnabled, hasDay) {
      const simpleView = isSimpleView();
      const hasLive = paintIntervalMode(hasDay, simpleView, demo);
      const emptyOverview = currentTab === "overview" && !hasDay && !setupStage && wall.hidden;
      const minimalEntry = simpleView && (emptyOverview || (currentTab === "overview" && demo && !setupStage && wall.hidden));
      ownEntry.hidden = !emptyOverview;
      ownEntryNote.hidden = !hasLive && !state.invoiceSetup;
      if (!hasLive && state.invoiceSetup) ownEntryNote.textContent = "Dein Anschluss ist erfasst. Der Abruf eigener Messwerte ist noch nicht verfügbar.";
      ownEntryButton.hidden = hasLive;
      if (emptyOverview) {
        const {readable, waitUntil} = connectionStatus();
        ownEntryButton.textContent = demo ? "Zu meinen Daten" : readable ? waitUntil ? "Verbindung ansehen" : "Vortag abrufen" : state.invoiceSetup ? "Verbindungsstatus ansehen" : "Stromanschluss einrichten";
      }
      minimalDemoExit.hidden = !minimalEntry || !demo || !hasDay || Boolean(demoTour);
      briefing.hidden = simpleView;
      if (minimalEntry) {
        source.hidden = false;
        emptyCard.hidden = true;
        welcome.hidden = true;
        exampleActions.hidden = true;
      }
      if (simpleView && !invoiceView && !backupView && (!advancedHelp || advancedHelp.hidden)) help.hidden = true;
      paintMeasurementExport(simpleView, demo);
      simpleToggle.checked = isAndroid ? !simpleView : simpleView;
      simpleLabel.hidden = Boolean(contractScanView || meterDocumentsView || (isAndroid && (setupStage > 1 || !wall.hidden || invoiceView || backupView)));
      simpleToggle.disabled = busy || (demoOnly && !demo);
      root.classList.toggle("el-simple", simpleView);
      root.setAttribute("data-simple-view", String(simpleView));
      if (displayedSimpleView !== simpleView) {
        displayedSimpleView = simpleView;
        hintDetails.open = !simpleView;
        trialHelp.open = !simpleView;
        agentHelp.open = !simpleView;
        scheduleNavigationMeasurement();
      }
      hintDetails.hidden = !agentEnabled || !hasDay;
      showHistory.hidden = !simpleView || !hasDay;
      showHistory.textContent = historyExpanded ? "Verlauf ausblenden" : "Verlauf ansehen";
      showHistory.setAttribute("aria-expanded", String(!simpleView || historyExpanded));
      historyPanel.hidden = simpleView && !historyExpanded;
      dayMetrics.hidden = simpleView && !historyExpanded;
      externalAgent.hidden = simpleView || (hasTestAgent && !demo);
      briefingSource.textContent = demo ? "Beispiel · Alle Verbrauchswerte und Vergleiche sind erfunden." : hasDay ? "Aus deinen vorhandenen Messwerten auf diesem Gerät berechnet." : "Noch ohne eigene Verbrauchswerte. Du kannst zuerst das Beispiel ansehen.";
      let items = state.briefing?.items;
      if (!Array.isArray(items) || items.length !== 3 || items.some(item => typeof item?.id !== "string" || typeof item?.title !== "string" || typeof item?.text !== "string")) {
        items = [
          {id: "day", title: "Dein Tag", text: "Für eine verlässliche Tagesaussage fehlen noch geprüfte Messwerte."},
          {id: "week", title: "Deine Woche", text: "Ein Wochenvergleich braucht passende vollständige Messtage."},
          {id: "hint", title: "Dein nächster Schritt", text: agentEnabled ? "Du kannst die Verbindung prüfen oder den Ablauf mit Beispieldaten ansehen." : "Der lokale Energie-Agent ist ausgeschaltet."}
        ];
      }
      briefingItems.replaceChildren(...items.map(item => {
        const row = node("li");
        row.setAttribute("data-statement", item.id);
        row.append(node("h3", item.title), node("p", item.text));
        return row;
      }));
      quickHint.hidden = !simpleView || !agentEnabled || !hasDay;
      const firstHint = items.find(item => item.id === "hint");
      quickHintTitle.textContent = quickHint.hidden ? "" : firstHint?.title || "Ein kleiner nächster Schritt";
      quickHintText.textContent = quickHint.hidden ? "" : firstHint?.text || "";
      quickHintAction.disabled = busy || quickHint.hidden;
      quickHintAction.textContent = demoTour === "agent" ? "Weiter zur Sicherung" : "Verbrauch ansehen";
      agentHelp.hidden = !agentEnabled;
      const hasPlan = Boolean(state.settings?.nightTrial);
      const experiment = state.experiment;
      trialStatus.hidden = !hasPlan;
      trialText.hidden = !hasPlan && agentEnabled;
      trialDemo.hidden = !demo;
      trialStart.textContent = demo ? "Sparversuch mit Beispiel ausprobieren" : "Sparversuch starten";
      trialStart.hidden = hasPlan;
      trialStart.disabled = busy || !agentEnabled || (demoOnly && !demo) || state.trialEligibility?.canStart !== true || typeof service.startNightTrial !== "function";
      trialEligibility.hidden = hasPlan;
      trialEligibility.textContent = typeof state.trialEligibility?.reason === "string" ? state.trialEligibility.reason : "Dieser Sparversuch kann in dieser Ansicht noch nicht sicher gestartet werden.";
      trialStop.hidden = !hasPlan || trialStopOpen;
      trialStop.disabled = busy || !hasPlan || typeof service.stopNightTrial !== "function";
      trialStopPanel.hidden = !hasPlan || !trialStopOpen;
      trialConfirm.disabled = busy || !hasPlan || !trialStopOpen || typeof service.stopNightTrial !== "function";
      if (hasPlan && !agentEnabled) {
        trialStatus.textContent = "Sparversuch gespeichert · Agent ausgeschaltet";
        trialText.textContent = "Dein Plan mit seinem ursprünglichen Zeitraum bleibt erhalten. Schalte den lokalen Agenten wieder ein, um den Vergleich auszuwerten, oder beende den Versuch.";
      } else if (hasPlan && typeof experiment?.title === "string" && typeof experiment?.text === "string") {
        trialStatus.textContent = experiment.title;
        trialText.textContent = experiment.text;
      } else {
        trialStatus.textContent = hasPlan ? "Für den Vergleich fehlen noch Angaben" : "Noch kein Sparversuch gestartet";
        trialText.textContent = hasPlan ? "Dein Versuchsplan bleibt erhalten. Du kannst ihn unten beenden oder später erneut nachsehen." : !agentEnabled ? "Schalte den lokalen Energie-Agenten oben ein, wenn du den Sparversuch starten möchtest." : demo ? "Beim Start zeigen wir den fertigen Ablauf mit zwei erfundenen Wochen. Dein eigener Haushalt bleibt getrennt." : "Du bestimmst den Beginn. Der Plan nutzt nur vorhandene Werte; er startet keine neue Abfrage beim Netzbetreiber.";
      }
      const hasCounts = hasPlan && Number.isSafeInteger(experiment?.baselineCount) && Number.isSafeInteger(experiment?.observationCount) && experiment.baselineCount >= 0 && experiment.observationCount >= 0 && experiment.baselineCount <= 7 && experiment.observationCount <= 7;
      trialCounts.hidden = !hasCounts;
      trialCounts.textContent = hasCounts ? "Vor Beginn: " + experiment.baselineCount + " von 7 vollständigen Nächten. Ab Beginn: " + experiment.observationCount + " von 7 vollständigen Nächten." : "";
      trialStorage.textContent = demo ? "Der Beispielversuch und seine Einstellungen bleiben nur in dieser Sitzung. Es werden keine Haushaltsdaten gespeichert oder verändert." : state.remembered ? "Dein Versuchsplan wird zusammen mit deiner lokalen Übersicht gespeichert. Du kannst ihn jederzeit beenden." : "Der Versuchsplan bleibt nur für diese Sitzung. Dauerhaft bleibt er erst mit „Auf diesem Gerät merken“ unter „Daten & Verbindung“ erhalten.";
    }

    function paint() {
      if (!active) return;
      const compactRestore = backupWelcomeRestore && Boolean(backupView);
      const wasCompactRestore = root.getAttribute("data-restore-only") === "true";
      root.setAttribute("data-restore-only",String(compactRestore));
      header.hidden = compactRestore;
      feedback.hidden = compactRestore && !error || Boolean(demoStep && !error && !busy);
      source.hidden = !wall.hidden || currentTab !== "overview";
      navigation.hidden = compactRestore || !wall.hidden || Boolean(setupStage || demoStep);
      if (compactRestore) {
        navigationSpaces.set(navigationSpaceOwner,0);
        const value = Math.max(0,...navigationSpaces.values()) + "px";
        if (documentStyle.getPropertyValue("--el-navigation-space") !== value) documentStyle.setProperty("--el-navigation-space",value);
        appliedNavigationSpace = value;
      } else if (wasCompactRestore) scheduleNavigationMeasurement();
      root.setAttribute("data-demo-step", String(demoStep));
      root.setAttribute("data-demo-tour", demoTour || "");
      root.setAttribute("data-setup-stage", String(setupStage));
      const setupVisibleStep = setupStage === 1 && ["review","saving"].includes(invoicePhase) ? 2 : setupStage;
      root.setAttribute("data-setup-visible-step", String(setupVisibleStep));
      setupSteps.hidden = !setupStage;
      stepText.textContent = ["", "Schritt 1 von 3 · Anschluss erfassen", "Schritt 2 von 3 · Angaben bestätigen", "Schritt 3 von 3 · Übersicht öffnen"][setupVisibleStep];
      setupStorageNote.textContent = state.storageStatus === "unavailable" ? "Das Speichern konnte nicht bestätigt werden. Es können bereits Angaben auf diesem Gerät liegen. Ohne Häkchen öffnest du die Sitzung, ohne einen weiteren Speicherversuch oder eine Löschung auszulösen. Prüfe den Speicherstand nach erneutem Öffnen." : "Ohne Häkchen bleiben neue Angaben nur bis zum Schließen der App. Bereits gespeicherte Angaben bleiben beim Neustart erhalten.";
      setupBack.hidden = setupStage < 2;
      setupStepActions.hidden = !setupStage || setupExitOpen;
      exitPrompt.hidden = !setupExitOpen;
      setupReview.hidden = setupStage !== 2 || setupExitOpen;
      setupSave.hidden = setupStage !== 3 || setupExitOpen;
      const demo = state.source === "demo" || state.demo === true;
      renderReadiness();
      const summary = state.summary;
      const hasDay = Boolean(state.selectedDay && summary);
      const hasValues = hasDay && summary.receivedIntervals > 0;
      showWall.hidden = !wallAvailable();
      if (!wall.hidden && showWall.hidden) { closeWall(true); return; }
      const agentEnabled = state.settings?.agentEnabled !== false;
      controls.forEach(control => {control.disabled = busy;});
      paintDemoAssistant();
      exampleContext.hidden=!demoOnly||Boolean(demoStep);
      const approvalSnapshot=demoOnly?demoApproval?.snapshot():null;
      approvalCard.hidden=Boolean(setupStage||invoiceView||backupView||meterDocumentsView||contractScanView);
      approvalCardStatus.tabIndex=-1;
      approvalCardStatus.textContent=demoOnly?(approvalSnapshot?.label||"Freigabeübung noch nicht verfügbar")+" · nur Beispieldaten":"Vorbereitung · noch keine Datenfreigabe in dieser App";
      approvalCardNote.textContent=demoOnly?"Diese Offline-Übung ist keine Berechtigung für deinen Haushalt. Eine echte Freigabe erfolgt später über das offizielle Portal des Netzbetreibers.":"1. Anschluss bestätigen. 2. Im offiziellen Netzbetreiberportal freigeben. 3. Bestätigung abwarten. Der offizielle Freigabeweg wird erst nach geprüfter Anbindung angeboten; neue Werte kommen heute noch nicht automatisch.";
      approvalPractice.hidden=!demoOnly;approvalRevoke.hidden=!demoOnly||approvalSnapshot?.status!=="granted";approvalMore.hidden=approvalRevoke.hidden;
      approvalCard.setAttribute("data-approval-status",demoOnly?approvalSnapshot?.status||"unavailable":"prepared");
      paintWnExample();
      keepSetup.disabled = busy;
      rememberSetup.disabled = busy;
      saveContract.textContent = "Vertragsdaten übernehmen";
      contractStorageNote.textContent = "Die Vertragsnummer ist freiwillig. Dauerhaft bleiben die Angaben mit „Auf diesem Gerät merken“ unter „Daten“ gespeichert.";
      paintGuideControls();
      for (const [id, panel] of Object.entries(panels)) {
        panel.hidden = currentTab !== id || !wall.hidden || setupStage > 1 || setupExitOpen || Boolean(demoStep);
        if (currentTab === id) tabButtons[id].setAttribute("aria-current", "page");
        else tabButtons[id].removeAttribute("aria-current");
      }
      root.setAttribute("aria-busy", String(busy));
      title.textContent = !wall.hidden ? "Daueransicht" : demoStep ? "Beispiel einrichten" : setupStage ? "Ersteinrichtung" : demoOnly && currentTab === "overview" ? "Stromübersicht" : tabLabels[currentTab];
      if (!wall.hidden) renderWall();
      paintConnection();
      exampleActions.hidden = !demo;
      welcome.hidden = demo;
      emptyCard.hidden = hasDay;
      report.hidden = !hasDay;
      invoiceEntry.hidden = !invoiceAvailable();
      setupAfterMeter.hidden = setupStage !== 1 || !invoiceEntry.hidden || Boolean(invoiceView || meterDocumentsView) || setupExitOpen;
      const confirmed = nativeInvoices ? confirmedNativeSetup : nativeHousehold ? confirmedInvoice(state.invoiceSetup) : null;
      guideStep.hidden = Boolean(setupStage);
      guideFooter.hidden = Boolean(setupStage);
      guideSession.hidden = isSimpleView();
      if (isAndroid) {
        startCamera.classList.toggle("ed-primary", !setupStage || !confirmed);
        skipSetup.classList.toggle("ed-primary", setupStage === 1 && Boolean(confirmed));
        checkAvailability.classList.toggle("ed-primary", !setupStage || !invoiceAvailable());
        meterScanButton.classList.toggle("ed-primary", !setupStage || !invoiceAvailable());
      }
      if (isAndroid) meterGuideTitle.textContent = setupStage === 1 ? "Stromanschluss vorbereiten" : "Eigene Werte einrichten";
      if (isAndroid) {
        guideCancel.textContent = setupStage === 1 ? "Angaben prüfen" : "Zur Übersicht";
        if (guideResultAction === "demo") guideNext.textContent = setupStage === 1 ? "Angaben prüfen" : "Beispiel ansehen";
      }
      if (setupStage === 2) {
        const hasContract = Object.values(state.contract || {}).some(Boolean);
        setupSummary.replaceChildren(node("li", confirmed ? "Stromanschluss: " + confirmed.label + " · Zählpunkt endet auf " + confirmed.meterId.slice(-6) : "Stromanschluss: später einrichten"),
          node("li", hasContract ? "Vertrag: Angaben übernommen" : "Vertrag: später eintragen"),
          node("li", "Eigene Verbrauchswerte erscheinen, sobald eine passende Datenquelle zur Verfügung steht."));
      }
      if (isAndroid) skipSetup.textContent = setupStage === 1 ? (confirmed ? "Angaben prüfen" : "Anschluss später einrichten") : demoOnly ? "Beispiel ansehen" : "Zur Übersicht";
      confirmedSetupCard.hidden = !confirmed;
      confirmedOperator.textContent = confirmed ? "Netzbetreiber: " + confirmed.label : "";
      confirmedMeter.textContent = confirmed ? demoOnly ? "Stromzählpunkt endet auf …" + confirmed.meterId.slice(-6) : "Stromzählpunkt: " + confirmed.meterId : "";
      copySetup.hidden = !openOwn || !confirmedNativeSetup;
      setupReadStatus.textContent = invoiceReading ? "Die früher vorbereiteten Anschlussangaben werden gelesen …" : invoiceReadFailed ? "Die vorhandenen Anschlussangaben konnten gerade nicht gelesen werden." : demoOnly && nativeSetupRequested && !confirmed ? "Es sind keine früher vorbereiteten Anschlussangaben vorhanden." : "";
      setupReadStatus.hidden = !setupReadStatus.textContent;
      setupAtStart.hidden = demoOnly || !confirmed || currentTab !== "overview" || !wall.hidden;
      setupAtStart.textContent = !demoOnly && confirmed ? "Bestätigt: " + confirmed.label + " · Zählpunkt endet auf " + confirmed.meterId.slice(-6) : "";
      if (isAndroid) {
        const label = confirmed ? "Anschlussangaben ansehen" : "Eigene Werte einrichten";
        exampleConnection.textContent = label;
        checkConnection.textContent = label;
        invoiceOpen.textContent = confirmed ? "Angaben prüfen oder ändern" : "Vorhandenes Bild auswählen";
      }
      meterGuide.hidden = Boolean(invoiceView || backupView || meterDocumentsView);
      meterDocumentsEntry.hidden = !meterDocumentsAvailable();
      meterDocumentsHost.hidden = !meterDocumentsView;
      invoiceHost.hidden = !invoiceView;
      backupHost.hidden = !backupView;
      settingsCard.hidden = demo || Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      householdEntry.hidden = (!openOwn && !closeOwn) || Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      householdSwitch.disabled = busy || (!openOwn && !closeOwn);
      householdSwitch.hidden = leaveHouseholdOpen;
      leaveHouseholdPanel.hidden = !leaveHouseholdOpen || !closeOwn;
      householdNote.textContent = state.storageStatus === "unavailable" ? storageUnavailable : openOwn ? "Öffne deine persönliche Übersicht getrennt von den Beispieldaten. Du kannst bestätigte Angaben eingeben oder eine Sicherung übernehmen. Ein Zähler wird dadurch noch nicht verbunden." : state.remembered ? "Deine eigene Übersicht bleibt verschlüsselt auf diesem Gerät gespeichert. In der Beispielansicht werden deine eigenen Daten nicht angezeigt." : "Diese eigene Übersicht ist nur für diese Sitzung geöffnet. Beim Zurückgehen gehen ungespeicherte Eingaben verloren. Wähle vorher „Auf diesem Gerät merken“ oder erstelle eine Sicherung, wenn du sie behalten möchtest.";
      measurementInfo.hidden = Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      help.hidden = Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      if (netTariffs) netTariffs.hidden = isSimpleView() || Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      if (previousSetupButton) {previousSetupButton.hidden = Boolean(invoiceView || backupView || meterDocumentsView);previousSetupButton.disabled = busy || invoiceReading;}
      if (energySharingCard) energySharingCard.hidden = isSimpleView() || Boolean(setupStage || invoiceView || backupView || meterDocumentsView);
      contractForm.hidden = demo || isSimpleView();
      contractDemo.hidden = !demoOnly && !demo;
      const contract = state.contract || {};
      const confirmedFields = [["Stromlieferant", contract.supplier], ["Netzbetreiber", contract.networkOperator], ["Tarif", contract.tariff]];
      savedContract.replaceChildren(...confirmedFields.filter(([, value]) => value).flatMap(([label, value]) => [node("dt", label), node("dd", value)]));
      savedContract.hidden = demo || !isSimpleView() || savedContract.children.length === 0;
      contractCard.hidden = Boolean(contractScanView) || (isSimpleView() && !demo && savedContract.hidden && !nativeHousehold);
      contractScanHost.hidden = !contractScanView;
      scanCard.hidden = Boolean(contractScanView);
      scanContract.hidden = !(openOwn || (returnToWelcome && (demoOnly || demo)) || contractScanAvailable());
      scanUnavailable.hidden = !scanContract.hidden;
      priceCard.hidden = demo || isSimpleView() || Boolean(contractScanView);
      for (const [name, input] of Object.entries(contractInputs)) {
        if (demo) input.value = "";
        else if (!contractDirty) input.value = state.contract?.[name] || "";
      }
      agentToggle.checked = agentEnabled;
      if (demoOnly) agentToggle.disabled = busy || !demo;
      externalButton.disabled = busy || !hasTestAgent || !demo || !hasDay;
      paintComfort(demo, agentEnabled, hasDay);
      if (testHintsDate && (!demo || state.selectedDay?.date !== testHintsDate)) {
        testHints.replaceChildren();
        testHintsDate = null;
      }
      agentStatus.textContent = !agentEnabled ? "Der lokale Energie-Agent ist ausgeschaltet. Es werden keine Hinweise angezeigt." : !hasDay ? "Der Agent ist bereit. Für Hinweise fehlen noch eigene Messwerte. Du kannst seine Auswertung mit dem Beispiel kennenlernen." : demo ? "Der Agent erklärt gerade erfundene Beispielwerte. Deine eigenen Einstellungen bleiben getrennt." : "Der Agent erklärt die vorhandenen lokalen Messwerte. Die Hinweise gelten für den jeweils ausgewählten Messtag.";
      erasePanel.hidden = !eraseOpen || demo;
      erase.hidden = eraseOpen;
      remember.checked = Boolean(state.remembered);
      forgetSavedPanel.hidden = !forgetSavedOpen || !state.remembered || demo;
      if (!settingsDirty) price.value = state.settings?.priceCt === null || state.settings?.priceCt === undefined ? "" : String(state.settings.priceCt);
      storageText.textContent = state.storageStatus === "unavailable" ? storageUnavailable : state.remembered ? isAndroid ? "Auf diesem Gerät verschlüsselt gespeichert. Die Daten liegen im privaten App-Speicher, der Schlüssel im Android Keystore." : "Auf diesem Gerät gespeichert. Die Daten liegen im Browserprofil. Es gibt keine zusätzliche Verschlüsselung durch diese App." : isAndroid ? "Nur für diese Sitzung. Ohne deine Zustimmung werden keine Verbrauchswerte dauerhaft in der App gespeichert." : "Nur für diese Sitzung. Ohne deine Zustimmung werden keine Verbrauchswerte dauerhaft im Browser gespeichert.";
      if (temporaryOnly) storageText.textContent = "Diese Übersicht liegt nur im Arbeitsspeicher. Beim Beenden dieser Sitzung gehen deine Eingaben verloren.";
      if (passkeyProtected && state.remembered && state.storageStatus !== "unavailable") {
        storageText.textContent = "Auf diesem Gerät mit deinem Passkey verschlüsselt gespeichert.";
      }
      backup.hidden = Boolean(setupStage || invoiceView || backupView || meterDocumentsView) || !backupAvailable();
      backupOpen.disabled = busy || !backupAvailable();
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
      reportDate.textContent = (demoOnly ? "" : "Messtag: ") + dateLabel(day.date);
      const days = Array.isArray(state.days) ? state.days : [];
      daySelect.replaceChildren(...days.map(date => {const option = node("option", dateLabel(date));option.value = date;return option;}));
      daySelect.value = day.date;
      dayField.hidden = days.length < 2;
      metricLabel.textContent = summary.complete ? "Verbrauch an diesem Tag" : "Bisher vorhandener Verbrauch";
      total.textContent = hasValues ? number.format(summary.totalKwh) + " kWh" : "Noch keine Werte";
      if (demoOnly) {
        metricLabel.hidden = summary.complete;
        if (hasValues) total.replaceChildren(node("span", number.format(summary.totalKwh)), node("span", " kWh", "el-total-unit"));
        const comparison = summary.comparison;
        const comparable = comparison?.status === "available" && Number.isFinite(comparison.referenceTotalKwh);
        comparisonValue.textContent = comparable ? metricNumber.format(comparison.referenceTotalKwh) + " kWh" : "–";
        comparisonDate.textContent = comparable ? dateLabel(comparison.referenceDate) : "Kein vergleichbarer Vorwochentag";
        peakValue.textContent = Number.isFinite(summary.peakKw) ? number.format(summary.peakKw) + " kW" : "–";
        peakTime.textContent = Number.isFinite(summary.peakStart) ? clock.format(summary.peakStart) + " Uhr · 15-Minuten-Mittel" : "Nicht sicher bestimmbar";
        dataNote.hidden = summary.complete;
      }
      total.classList.toggle("ed-no-total", !hasValues);
      coverage.textContent = summary.receivedIntervals + " von " + summary.expectedIntervals + " Viertelstunden vorhanden";
      dataNote.textContent = summary.complete ? "Alle Viertelstunden dieses Messtages sind vorhanden." : "Dieser Tag ist unvollständig. Fehlende Messwerte zählen nicht als 0; die Summe enthält nur vorhandene Werte.";
      dataNote.classList.toggle("ed-incomplete", !summary.complete);
      graph.hidden = !hasValues;
      drawGraph(summary, demo);
      tableBody.replaceChildren(...summary.slots.map(slot => {
        const row = node("tr", undefined, Number.isFinite(slot.kwh) ? "" : "ed-missing-row");
        row.append(node("td", detailedClock.format(new Date(slot.start))), node("td", Number.isFinite(slot.kwh) ? number.format(slot.kwh) + " kWh" : "Wert fehlt"),node("td",Number.isFinite(slot.kwh)?qualityNames[slot.quality]||"Unbestätigt":"Fehlt"));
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

    function paintIntervalMode(hasDay, simpleView, demo) {
      if (liveExpiry !== undefined) clearTimeout(liveExpiry);
      liveExpiry = undefined;
      const sample = state.liveMeasurement;
      const age = Date.now() - sample?.readAt;
      // Only a connected source's fresh reading for this confirmed meter can replace the interval view.
      const hasLive = !demo && Boolean(sample && sample.operatorId === state.invoiceSetup?.operatorId &&
        sample.meterId === state.invoiceSetup?.meterId && invoiceMeterPattern.test(sample.meterId) &&
        Number.isSafeInteger(sample.readAt) && age >= 0 && age < 60000 && Number.isFinite(sample.watts) &&
        sample.watts >= 0 && sample.watts <= 1000000 && meterCatalog?.models?.(sample.operatorId).some(model => model.kind !== "unknown" && model.id === sample.modelId));
      intervalsCard.hidden = !hasDay && simpleView && !hasLive;
      intervalsTitle.textContent = hasLive ? "Live-Verbrauch" : "15-Minuten-Verbrauch";
      intervalContent.hidden = hasLive;
      liveValue.hidden = !hasLive;
      liveValue.textContent = hasLive ? metricNumber.format(sample.watts) + " W" : "";
      const last = state.summary?.slots?.findLast(slot => Number.isFinite(slot.kwh));
      latestInterval.hidden = !last;
      latestInterval.textContent = last ? clock.format(last.start) + "–" + clock.format(last.end) + " Uhr · " + metricNumber.format(last.kwh) + " kWh" : "";
      if (hasLive) liveExpiry = setTimeout(() => {liveExpiry = undefined;paint();}, 60000 - age);
      return hasLive;
    }

    function paintDataStatus(demo) {
      const day = state.selectedDay, summary = state.summary;
      const hasDay = Boolean(day && summary);
      const hasValues = hasDay && summary.receivedIntervals > 0;
      qualityLabel.textContent=qualityText(summary);qualityNote.textContent=qualityAdvice(summary);
      qualityLabel.setAttribute("data-quality",summary?.qualitySummary?.status||"empty");
      agentQuality.textContent=qualityText(summary)+" "+qualityAdvice(summary);agentQuality.hidden=!hasValues;
      dataKind.textContent = demo ? "Beispieldaten · frei erfunden" : hasValues ? "Eigene Werte" : state.storageStatus === "unavailable" ? "Eigene Werte gerade nicht lesbar" : "Noch keine eigenen Werte";
      dataStatus.setAttribute("data-kind", demo ? "example" : hasValues ? "own" : "empty");
      dataStatus.setAttribute("data-old", "false");
      if (!hasDay) {
        dataDate.textContent = "Messtag: noch keiner vorhanden.";
        dataCoverage.textContent = "Vollständigkeit: noch nicht prüfbar. Fehlende Werte werden nicht als 0 angezeigt.";
        dataStatus.setAttribute("data-incomplete", "true");
        return;
      }
      const age = EnergyDayAnalysis.daysAgo(day.date);
      const ageText = age > 1 ? "Alter Tag · " + age + " Tage alt" : age === 1 ? "Gestern · 1 Tag alt" : age === 0 ? "Heute" : "Datum liegt in der Zukunft · bitte prüfen";
      dataDate.textContent = "Messtag: " + dateLabel(day.date) + " · " + ageText + ".";
      const latest = (state.days || []).slice().sort().at(-1);
      if (!demo && latest && latest > day.date) dataDate.textContent += " Neuester vorhandener Messtag: " + dateLabel(latest) + ".";
      const missing = summary.expectedIntervals - summary.receivedIntervals;
      dataCoverage.textContent = (summary.complete ? "Vollständig: " : "Datenlücken: ") + summary.receivedIntervals + " von " + summary.expectedIntervals + " Viertelstunden vorhanden." + (missing > 0 ? " " + missing + (missing === 1 ? " Wert fehlt." : " Werte fehlen.") + " Fehlende Werte zählen nicht als 0." : "");
      dataStatus.setAttribute("data-old", String(age > 1 || age < 0));
      dataStatus.setAttribute("data-incomplete", String(!summary.complete));
    }

    function paintConnection() {
      const {connection, demo, expired, readable, waitUntil} = connectionStatus();
      paintDataStatus(demo);
      const hasHistory = Boolean(state.days?.length);
      const canSync = readable && typeof service.sync === "function";
      intervalStatus.textContent = "15-Minuten-Werte · " + (demo ? "Beispieldaten in kWh."
        : canSync ? "Wiener Netze liefert Werte des Vortags. Du kannst sie mit „Vortag aktualisieren“ abrufen."
        : hasHistory ? "Gespeicherte Tageswerte in kWh. Für neue Werte ist ein freigegebener Lesezugang nötig."
        : "Hier erscheinen Tageswerte in kWh, sobald passende Messwerte übernommen wurden.");
      const operatorId = state.invoiceSetup?.operatorId;
      const operator = operatorId ? meterCatalog?.operators?.().find(entry => entry.id === operatorId) : null;
      intervalsIntro.textContent = demo ? "Beispielwerte in kWh je Viertelstunde."
        : readable ? "Wiener Netze · zeitversetzte Werte des Vortags."
        : hasHistory ? "Gespeicherte Messwerte in kWh je Viertelstunde."
        : operator ? operator.label + " · Der Messwertabruf ist noch nicht verbunden."
        : "Sobald dein Anschluss Werte liefert, erscheinen sie hier.";
      const wienerContext = (guideChecked && guideAvailable && guideOperator === "wienernetze") || readable;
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
      helpIntro.textContent = wienerContext ? isAndroid ? nativeConnectionNote : guideApiAvailable || readable ? "Ein genehmigter Wiener-Netze-API-Zugang kann geprüfte Tageswerte in diese lokale Historie übernehmen. Das Öffnen des Webportals erteilt der App diese Berechtigung nicht. Du brauchst dafür einen eigenen, freigegebenen API-Zugang." : "Diese Ansicht hat noch keinen Wiener-Netze-Messwertabruf. Ein vorhandener Portalzugang schaltet ihn hier nicht frei. Du kannst den Ablauf mit Beispieldaten kennenlernen." : "Neue Messwerte brauchen eine passende, freigegebene Datenquelle für deinen Netzbetreiber. Prüfe die Verbindungsmöglichkeiten in der Karte oben. Eine Auswahl allein verbindet deinen Zähler noch nicht.";
      helpUsage.textContent = wienerContext && (isAndroid || (!guideApiAvailable && !readable)) ? "Deine echten Werte kannst du im externen Webportal ansehen. Es werden dabei keine Werte automatisch in diese App übernommen. Die Beispielansicht funktioniert auch ohne Internet. Die App fragt hier weder Portal-Passwörter noch API-Schlüssel ab." : wienerContext ? "Nach der Einrichtung kannst du den Vortag über „Vortag aktualisieren“ abrufen. Es gibt hier noch keine automatische Hintergrundabfrage. Für neue Werte ist Internet nötig. Bereits gespeicherte Werte und die lokale Auswertung bleiben auch ohne Verbindung verfügbar." : "Mit dem Beispiel kannst du die Anzeige und den lokalen Agenten kennenlernen. Bereits gespeicherte Werte und die lokale Auswertung bleiben auch ohne Internet verfügbar. Es gibt hier noch keine automatische Hintergrundabfrage.";
      if (recoverWienerAccess) helpIntro.textContent = "Dein bestehender Wiener-Netze-Zugang braucht deine Aufmerksamkeit. Verwende unten „" + recoveryLabel + "“. Die Orientierung für andere Netzbetreiber bleibt davon unabhängig.";
      source.classList.toggle("ed-demo", demo);
      source.classList.toggle("el-source-pending", !demo && !readable);
      sourcePill.classList.toggle("el-pill-demo", demo);
      sourcePill.textContent = demoOnly ? "Beispieldaten" : demo ? "Beispiel" : readable ? "Wiener Netze" : "Lokal";
      sourcePill.setAttribute("aria-label", demo ? "Datenquelle: erfundenes Beispiel" : readable ? "Datenquelle: Wiener Netze, zeitversetzt" : "Datenquelle: lokal, kein aktiver Abruf");
      syncButton.hidden = !canSync;
      syncButton.disabled = busy || !canSync || Boolean(waitUntil);
      syncNote.hidden = demo || !canSync || !waitUntil;
      syncNote.textContent = !syncNote.hidden ? "Wieder verfügbar ab " + dateTimes.format(new Date(waitUntil)) + " Uhr." : "";
      portal.classList.toggle("ed-primary", !isAndroid && !canSync);
      lastRetrieval.hidden = demo;
      latestMeasurement.hidden = demo;
      nextRetrieval.hidden = demo || !canSync;
      if (demo) {
        if (lastConnectionWarning !== "demo") sourceDetails.open = false;
        lastConnectionWarning = "demo";
        sourceTitle.textContent = "Beispiel – keine echten Verbrauchsdaten";
        sourceText.textContent = isAndroid ? "Die App hat den Wiener-Netze-Abruf mit erfundenen Viertelstundenwerten auf diesem Gerät durchgespielt." : "Alle Zahlen sind erfunden. Das Beispiel bleibt getrennt von deiner eigenen Historie. Es findet dabei keine API-Abfrage statt.";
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
      emptyText.textContent = nativeHousehold ? "Hier erscheinen deine Messwerte, sobald sie aus einer passenden Quelle übernommen wurden. Unter „Daten“ findest du deinen Anschluss und die Sicherung." : isAndroid ? "Tippe auf „Beispiel für gestern abrufen“, um den Verbrauch und die Hinweise für einen erfundenen Haushalt anzusehen." : readable ? "Dein Lesezugang ist bereit. Tippe auf „Vortag aktualisieren“, um nach verfügbaren Messwerten zu sehen. Noch fehlende Werte werden nicht geschätzt." : "Hier sind noch keine eigenen Messwerte angekommen. Sobald dein freigegebener Lesezugang eingerichtet ist, kannst du Tageswerte abrufen und lokal auswerten.";
      if (passkeyProtected || temporaryOnly) {
        helpIntro.textContent = passkeyProtected ? "Dieser Haushalt wird lokal mit deinem Passkey geöffnet. Für den Netzbetreiber ist eine eigene Freigabe erforderlich." : "Die App verwendet für diese Sitzung einen neuen Haushalt im Arbeitsspeicher.";
        helpUsage.textContent = "Der Netzbetreiber-Abruf ist in dieser Ansicht nicht angeschlossen.";
        welcomeText.textContent = "Du kannst gespeicherte Daten ansehen, deinen Vertrag ergänzen und den Agenten mit Beispieldaten ausprobieren.";
        if (!hasHistory) emptyText.textContent = "In diesem Haushalt sind noch keine eigenen Viertelstundenwerte gespeichert.";
      }
      if (demoOnly) {
        sourceTitle.textContent = "Beispielansicht";
        sourceText.textContent = "Die Demo arbeitet mit erfundenen Werten im Arbeitsspeicher.";
        lastRetrieval.hidden = latestMeasurement.hidden = nextRetrieval.hidden = true;
        helpUsage.textContent = "Der Beispielabruf und die Auswertung laufen vollständig auf deinem Gerät.";
      }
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

    async function runTestAgent() {
      if (!active || busy || !hasTestAgent || !state.demo || state.selectedDay?.demo !== true) return;
      const day = state.selectedDay;
      await change(async () => {
        const request = generation;
        const {insights} = await platform.createTestAgent().analyze(day, {confirmed: true});
        const next = await service.snapshot();
        if (active && request === generation && next.demo && next.selectedDay?.date === day.date) {
          testHints.replaceChildren(...insights.map(hint => {
            const item = node("li");
            item.append(node("h3", hint.title), node("p", hint.text));
            return item;
          }));
          testHintsDate = day.date;
        }
        return next;
      }, "Der Zusatzagent wertet den Beispieltag aus …", "Die simulierte Antwort des Zusatzagenten ist bereit.");
    }

    function drawGraph(summary, demo) {
      const slots = summary.slots;
      const age = EnergyDayAnalysis.daysAgo(summary.date);
      const period = age === 0 ? "today" : age === 1 ? "yesterday" : "other";
      const periodLabel = age === 0 ? "Heute" : age === 1 ? "Vortag" : "Messtag";
      graph.setAttribute("data-measurement-period", period);
      if (demoOnly && slots.length) {
        if (selectedChartDay !== summary.date) {
          selectedChartDay = summary.date;
          selectedInterval = Math.max(0, slots.findIndex(slot => slot.start === summary.peakStart));
        }
        drawDashboardChart(graph, summary, periodLabel, state.exampleReferenceKwh, selectedInterval, index => {selectedInterval = index;});
        return;
      }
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
      for (const [text, missing] of [[periodLabel, false], ["Wert fehlt", true]]) {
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
      resetMeasurementExport();
      if (invoiceView) closeInvoice();
      if (backupView) closeBackup();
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
        forgetSavedOpen = false;
        leaveHouseholdOpen = false;
        trialStopOpen = false;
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
      if (!active || busy || welcomeRestore && !welcomeRestoreCompleted) return;
      const id = ++generation;
      try {
        const next = await service.snapshot();
        if (!active || id !== generation) return;
        if (JSON.stringify(next) !== JSON.stringify(state)) {
          resetMeasurementExport();
          state = next;
          paint();
        } else paintConnection();
      } catch (failure) {
        if (active && id === generation) {setMessage(viewMessage(failure), true);paint();}
      }
    }

    function visible() {
      if (!wall.hidden) syncWallTimer();
      if (document.visibilityState === "visible" && refreshStoredExample?.() !== true) void refresh();
    }
    document.addEventListener("visibilitychange", visible);
    document.addEventListener("keydown", onWallKey);
    addEventListener("popstate", onWallHistory);
    motionPreference?.addEventListener("change", onMotionChange);
    const interval = setInterval(() => {void refresh();}, 60 * 1000);
    paint();
    if (typeof ResizeObserver === "function") {
      navigationObserver = new ResizeObserver(scheduleNavigationMeasurement);
      navigationObserver.observe(navigation);
      tabLabelsToMeasure.forEach(label => navigationObserver.observe(label));
    }
    addEventListener("resize", scheduleNavigationMeasurement);
    measureNavigation();
    if (demoOnly) {
      void change(() => service.example(), "Der Beispieltag wird geladen …", "").then(() => {
        if (startInBackup && active && currentTab === "data") {
          if (backupAvailable()) {
            openBackup();
            if (backupView) {
              document.getElementById("backup-title")?.focus({preventScroll: true});
              backupHost.scrollIntoView({block: "start", behavior: "instant"});
            }
          } else setMessage("Die Sicherungsfunktion ist auf diesem Gerät gerade nicht verfügbar.", true);
        }
        else if (returnToWelcome && active && currentTab === "overview") title.focus();
      });
    }
    else if (welcomeRestore) {
      // The backup type is still unknown. Do not open a household merely to
      // restore the independent example-history store from the welcome page.
      void Promise.resolve().then(() => {if(active)openBackup(true);});
    }
    else void change(() => service.load(), "Deine Angaben werden geöffnet …", fromWelcome ? "" : "Deine lokale Übersicht ist bereit.").then(() => {
      if (!active || !nativeHousehold) return;
      if (state.invoiceSetup && !guideTouched) {selectConfirmedOperator(state.invoiceSetup);paint();}
      if (platform.restoreBackup === true) {navigateTo("data");openBackup(true);return;}
      if (fromWelcome) {
        if (state.remembered || state.storageStatus === "unavailable") {goToSetupStage(0);if(state.remembered)setMessage("Deine gespeicherte Einrichtung ist geöffnet.");}
        else {navigateTo("data");meterGuideTitle.focus({preventScroll:true});}
        return;
      }
      if (platform.openContract === true) {
        navigateTo("contract");
        if (platform.contractScan === true) openContractScan();
        return;
      }
      const proposal = confirmedInvoice(platform.invoiceProposal);
      if (!proposal) return;
      navigateTo("data");
      if (state.storageStatus === "unavailable" || state.invoiceSetup || (state.meterId && state.meterId !== proposal.meterId)) {
        setMessage("Die Anschlussangaben wurden nicht übernommen. Prüfe zuerst deine eigene Übersicht.", true);
      } else {
        openInvoice("manual", proposal);
      }
    });
    return {goBack() {
      if (!active || !isAndroid) return false;
      if(demoStep){resetDemoApproval();if(demoStep>1){demoStep--;demoConfirmed=false;paint();demoTitle.focus();}else if(returnToWelcome)returnToWelcome();return true;}
      if (wnBusy && disconnectWnExample) {void disconnectWnExample();return true;}
      if (busy) return true;
      if (!wall.hidden) {closeWall(true);return true;}
      if (backupView) {backupView.requestClose();return true;}
      if (meterDocumentsView) {meterDocumentsView.requestClose();return true;}
      if (invoiceView) {closeInvoice(true);return true;}
      if (contractScanView) {closeContractScan(true);return true;}
      if (setupStage) {
        if (setupExitOpen) {setupExitOpen = false;paint();setupCancel.focus();}
        else if (setupStage > 1) goToSetupStage(setupStage - 1);
        else requestSetupExit();
        return true;
      }
      if (leaveHouseholdOpen) {leaveHouseholdOpen = false;paint();householdSwitch.focus();return true;}
      if (closeOwn) {navigateTo("data");void switchHousehold();return true;}
      if (returnToWelcome && (currentTab === "overview" || (startInBackup && currentTab === "data"))) {returnToWelcome();return true;}
      if (currentTab !== "overview") {navigateTo("overview");return true;}
      return false;
    },destroy() {
      active = false;demoGeneration++;demoApproval?.destroy();if(demoApprovalTimer!==null)clearTimeout(demoApprovalTimer);
      wnGeneration++;if (exampleMeter) {service.invalidatePending?.();try {exampleMeter.close();} catch (_) {}}
      resetMeasurementExport();
      invoiceGeneration++;invoiceReadGeneration++;invoiceView?.destroy();invoiceView = null;
      contractScanView?.destroy();contractScanView = null;
      closeMeterDocuments();
      closeBackup();
      generation++;
      clearInterval(interval);
      if (flowTimer !== null) clearInterval(flowTimer);
      if (liveExpiry !== undefined) clearTimeout(liveExpiry);
      document.removeEventListener("keydown", onWallKey);
      removeEventListener("popstate", onWallHistory);
      motionPreference?.removeEventListener("change", onMotionChange);
      document.removeEventListener("visibilitychange", visible);
      releaseNavigationSpace();
      price.value = "";
      searchInput.value = "";
      confirmedNativeSetup = null;confirmedMeter.textContent = "";confirmedOperator.textContent = "";setupAtStart.textContent = "";
      for (const input of Object.values(contractInputs)) input.value = "";
      state = empty();
      root.remove();
    }};
  }
  globalThis.EnergyLocalView = Object.freeze({mount});
})();
