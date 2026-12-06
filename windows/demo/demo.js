(() => {
  "use strict";
  const dayFormat = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", dateStyle: "full" });
  const timeOptions = { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
  const timeFormat = new Intl.DateTimeFormat("de-AT", timeOptions);
  const winterChangeTime = new Intl.DateTimeFormat("de-AT", {...timeOptions, timeZoneName: "short"});
  const numberFormat = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 3 });
  const metricFormat = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 2 });
  const shortDate = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", day: "numeric", month: "short" });
  const element = id => document.getElementById(id);
  let activeDay = null;
  let simple = false, chartRequested = false, moreRequested = false;
  let comfortHistory = null, comfortStartDate = null, comfortNow = null;
  const connection = element("demo-connect");
  const openConnection = element("demo-connect-open");
  const regionChoice = element("demo-connect-region");
  const operatorChoice = element("demo-connect-operator");
  const checkConnection = element("demo-connect-check");
  let connectionInitialized = false;
  const wall = element("demo-wall");
  const openWall = element("demo-wall-open");
  const closeWall = element("demo-wall-close");
  const pauseWall = element("demo-wall-pause");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let wallIndex = 48;
  let wallPaused = true;
  let wallTimer = null;
  let wallHistory = new Map();
  let backupView = null, backupPort = null;

  function closeBackup(focus = false) {
    backupView?.destroy();backupView = null;
    backupPort?.close();backupPort = null;
    element("demo-backup-host").hidden = true;
    element("demo-backup-open").hidden = false;
    if (focus) element("demo-backup-open").focus();
  }
  element("demo-backup-open").addEventListener("click", () => {
    if (backupView) return;
    const host = element("demo-backup-host"), status = element("demo-backup-status");
    status.textContent = "";
    try {
      if (!globalThis.EnergyBackupCrypto?.supported()) throw Error("backup-unavailable");
      // The standalone demo never acquires a profile/store or a household target.
      backupPort = EnergyBackupPort.create({mode:"example"});
      host.hidden = false;
      backupView = EnergyBackupView.mount(host, {port:backupPort,onClose:()=>closeBackup(true)});
      element("demo-backup-open").hidden = true;
    } catch {
      closeBackup();status.textContent = "Die Sicherungsübung ist in diesem Browser nicht verfügbar. Verwende eine aktuelle Version von Edge oder Chrome.";
    }
  });
  element("demo-backup").addEventListener("toggle", () => {if (!element("demo-backup").open) closeBackup();});

  element("demo-net-tariff").append(EnergyNetTariff.createView(document, {
    idPrefix:"windows-net-tariff", classes:{card:"card detail", input:"tariff-input", note:"comfort-note"}
  }));

  function applySimpleView() {
    if (simple && !moreRequested) closeBackup();
    element("demo-main").setAttribute("data-simple", String(simple));
    element("demo-simple").setAttribute("aria-pressed", String(simple));
    element("demo-simple").textContent = simple ? "Alle Details anzeigen" : "Einfach anzeigen";
    element("demo-house-stats").hidden = simple;
    element("demo-consumption").hidden = simple && !chartRequested;
    element("demo-chart-toggle").hidden = !simple;
    element("demo-chart-toggle").setAttribute("aria-expanded", String(chartRequested));
    element("demo-chart-toggle").textContent = chartRequested ? "Verlauf ausblenden" : "Verlauf ansehen";
    element("demo-more").hidden = simple && !moreRequested;
    element("demo-more-toggle").hidden = !simple;
    element("demo-more-toggle").setAttribute("aria-expanded", String(moreRequested));
    element("demo-more-toggle").textContent = moreRequested ? "Weitere Funktionen ausblenden" : "Weitere Funktionen anzeigen";
  }
  element("demo-simple").addEventListener("click", () => {
    simple = !simple;
    chartRequested = moreRequested = false;
    element("demo-agent").open = !simple;
    applySimpleView();
  });
  element("demo-chart-toggle").addEventListener("click", () => { chartRequested = !chartRequested; applySimpleView(); });
  element("demo-more-toggle").addEventListener("click", () => { moreRequested = !moreRequested; applySimpleView(); });
  applySimpleView();

  function experimentPhase(phase) {
    element("demo-experiment-intro").hidden = phase !== "intro";
    element("demo-experiment-plan").hidden = phase !== "plan";
    element("demo-experiment-result").hidden = phase !== "result";
  }
  function resetExperiment(message = "") {
    experimentPhase("intro");
    element("demo-experiment-status").textContent = message;
    element("demo-experiment-outcome").textContent = "";
    element("demo-experiment-description").textContent = "";
    element("demo-experiment-metrics").hidden = true;
    for (const id of ["before", "after", "before-dates", "after-dates"]) element("demo-experiment-" + id).textContent = "";
  }
  function experimentPlan() {
    if (!activeDay) return;
    resetExperiment();
    experimentPhase("plan");
    element("demo-experiment-plan-title").focus();
  }
  element("demo-experiment-open").addEventListener("click", experimentPlan);
  element("demo-experiment-back").addEventListener("click", experimentPlan);
  element("demo-experiment-cancel").addEventListener("click", () => {
    resetExperiment("Beispielversuch beendet. Deine Haushaltsdaten wurden nicht verändert.");
    element("demo-experiment-open").focus();
  });
  element("demo-experiment-close").addEventListener("click", () => {
    resetExperiment();
    element("demo-briefing-title").focus();
  });
  const periodDate = date => shortDate.format(new Date(date + "T12:00:00Z"));
  const period = (start, end) => periodDate(start) + " bis " + periodDate(end);
  element("demo-experiment-start").addEventListener("click", () => {
    if (!activeDay || element("demo-experiment-plan").hidden) return;
    try {
      if (!comfortHistory?.length || comfortHistory.some(day => day.demo !== true)) throw new Error("Example history required");
      const result = EnergyComfort.experiment({days: comfortHistory, startDate: comfortStartDate, now: comfortNow});
      if (typeof result?.title !== "string" || typeof result?.text !== "string") throw new Error("Comparison unavailable");
      const available = result.status === "available";
      if (available && (result.demo !== true || !Number.isFinite(result.baselineKwh) || !Number.isFinite(result.observationKwh))) throw new Error("Example comparison required");
      element("demo-experiment-outcome").textContent = result.title;
      element("demo-experiment-description").textContent = result.text;
      element("demo-experiment-metrics").hidden = !available;
      if (available) {
        element("demo-experiment-before").textContent = numberFormat.format(result.baselineKwh) + " kWh je Nacht";
        element("demo-experiment-after").textContent = numberFormat.format(result.observationKwh) + " kWh je Nacht";
        element("demo-experiment-before-dates").textContent = period(result.baselineStartDate, result.baselineEndDate);
        element("demo-experiment-after-dates").textContent = period(result.startDate, result.endDate);
      }
      element("demo-experiment-status").textContent = "Beispielvergleich berechnet. Es wurden keine Geräte gesteuert.";
      experimentPhase("result");
      element("demo-experiment-result-title").focus();
    } catch {
      element("demo-experiment-status").textContent = "Der Beispielvergleich konnte nicht berechnet werden. Du kannst abbrechen und das Beispiel neu laden.";
      element("demo-experiment-metrics").hidden = true;
    }
  });

  function showComfort(day, referenceDay) {
    comfortHistory = comfortStartDate = comfortNow = null;
    try {
      const fixture = EnergyComfort.exampleHistory(day.end);
      if (!Array.isArray(fixture.days) || fixture.days.length !== 14 || fixture.days.some(item => item.demo !== true)) throw new Error("Example history required");
      // Keep every visible occurrence of the current day and previous weekday consistent.
      comfortHistory = fixture.days.map(item => item.date === day.date ? day : item.date === referenceDay.date ? referenceDay : item);
      comfortStartDate = fixture.startDate;
      comfortNow = day.end;
      const briefing = EnergyComfort.briefing({day, days: comfortHistory, agentEnabled: true, now: comfortNow});
      if (!Array.isArray(briefing.items) || briefing.items.length !== 3 || briefing.items.some(item => typeof item.title !== "string" || typeof item.text !== "string")) throw new Error("Briefing unavailable");
      showHints(element("demo-briefing"), briefing.items);
    } catch {
      comfortHistory = comfortStartDate = comfortNow = null;
      showHints(element("demo-briefing"), [{title: "Kurzübersicht derzeit nicht verfügbar", text: "Du kannst die Beispieldaten weiterhin im Tagesverlauf und unter Energie-Agent ansehen."}]);
    }
  }

  function showConnectionError() {
    const error = element("demo-connect-error");
    error.textContent = "Die Verfügbarkeit konnte nicht geprüft werden. Wähle deinen Netzbetreiber erneut oder sieh dir das Beispiel an. Es wurde keine Verbindung hergestellt.";
    error.hidden = false;
  }

  function fillChoices(select, choices, selected) {
    select.replaceChildren();
    for (const choice of choices) {
      const option = document.createElement("option");
      option.value = choice.id;
      option.textContent = choice.label;
      select.append(option);
    }
    select.value = choices.some(choice => choice.id === selected) ? selected : choices[0].id;
  }

  function listOperators() {
    const result = EnergyMeterCatalog.searchOperators({regionId: regionChoice.value});
    fillChoices(operatorChoice, result.choices, operatorChoice.value || "unknown");
  }

  function showConnectionSelection() {
    element("demo-connect-selection").hidden = false;
    element("demo-connect-result").hidden = true;
    element("demo-connect-error").hidden = true;
  }

  function showOverview(visible) {
    for (const id of ["demo-heading", "demo-status", "demo-data-panel", "demo-actions"]) {
      element(id).hidden = !visible;
    }
    const showExampleData = visible && activeDay !== null;
    element("demo-usage").hidden = !showExampleData;
    element("demo-results").hidden = !showExampleData;
  }

  function leaveConnection() {
    connection.hidden = true;
    showOverview(true);
    openConnection.focus();
  }

  openConnection.addEventListener("click", () => {
    closeBackup();
    if (!wall.hidden) leaveWall();
    showOverview(false);
    connection.hidden = false;
    showConnectionSelection();
    try {
      if (!connectionInitialized) {
        fillChoices(regionChoice, EnergyMeterCatalog.regions(), "all");
        listOperators();
        connectionInitialized = true;
      }
      checkConnection.disabled = false;
    } catch {
      checkConnection.disabled = true;
      showConnectionError();
    }
    element("demo-connect-title").focus();
  });
  regionChoice.addEventListener("change", () => {
    showConnectionSelection();
    try {
      listOperators();
      checkConnection.disabled = false;
    } catch {
      checkConnection.disabled = true;
      showConnectionError();
    }
  });
  operatorChoice.addEventListener("change", showConnectionSelection);
  checkConnection.addEventListener("click", () => {
    if (connection.hidden || checkConnection.disabled) return;
    showConnectionSelection();
    try {
      const result = EnergyMeterCatalog.checkAvailability({operatorId: operatorChoice.value, platform: "windows-demo", apiAvailable: false});
      // This installed demo must never turn a catalog response into a live connection.
      if (result.connectionConfirmed !== false || result.canImport !== false || result.portalUrl !== null || !["choose", "demo"].includes(result.nextAction)) throw new Error("Demo-only result required");
      element("demo-connect-chosen").textContent = result.operatorLabel;
      element("demo-connect-result-title").textContent = result.title;
      element("demo-connect-description").textContent = result.description;
      element("demo-connect-checked").textContent = "Mitgelieferter Informationsstand · " + result.verifiedAt + ". Keine Prüfung deines Anschlusses oder Zugangs.";
      element("demo-connect-back").textContent = result.nextAction === "choose" ? "Netzbetreiber auswählen" : "Auswahl ändern";
      element("demo-connect-selection").hidden = true;
      element("demo-connect-result").hidden = false;
      element("demo-connect-result-title").focus();
    } catch {
      showConnectionError();
    }
  });
  element("demo-connect-back").addEventListener("click", () => {
    showConnectionSelection();
    operatorChoice.focus();
  });
  element("demo-connect-close").addEventListener("click", leaveConnection);
  element("demo-connect-example").addEventListener("click", leaveConnection);

  function displayFlow() {
    const sample = EnergieFlowDemo.sample(wallIndex);
    element("demo-wall-time").textContent = sample.time;
    element("demo-wall-consumption").textContent = numberFormat.format(sample.consumptionW) + " W";
    element("demo-wall-production").textContent = numberFormat.format(sample.productionW) + " W";
    element("demo-wall-use").setAttribute("data-active", String(sample.consumptionW > 0));
    element("demo-wall-pv").setAttribute("data-active", String(sample.productionW > 0));
    const historicalKwh = wallHistory.get(sample.time);
    element("demo-wall-history").textContent = historicalKwh == null ? "–" : numberFormat.format(historicalKwh) + " kWh";
  }

  function advanceFlow() {
    wallIndex = (wallIndex + 1) % 96;
    displayFlow();
  }

  function syncFlowPlayback() {
    window.clearInterval(wallTimer);
    wallTimer = null;
    const running = !wall.hidden && !wallPaused && !document.hidden;
    wall.setAttribute("data-running", String(running));
    pauseWall.textContent = wallPaused ? "Simulation fortsetzen" : "Simulation pausieren";
    if (running) wallTimer = window.setInterval(advanceFlow, 6000);
  }

  function leaveWall() {
    wall.hidden = true;
    wallPaused = true;
    syncFlowPlayback();
    showOverview(true);
    openWall.focus();
  }

  openWall.addEventListener("click", () => {
    if (!activeDay || !connection.hidden) return;
    closeBackup();
    wallIndex = 48;
    wallPaused = reducedMotion.matches;
    displayFlow();
    showOverview(false);
    wall.hidden = false;
    syncFlowPlayback();
    closeWall.focus();
  });
  closeWall.addEventListener("click", leaveWall);
  pauseWall.addEventListener("click", () => {
    wallPaused = !wallPaused;
    syncFlowPlayback();
  });
  element("demo-wall-next").addEventListener("click", () => {
    wallPaused = true;
    advanceFlow();
    syncFlowPlayback();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !wall.hidden) leaveWall();
    else if (event.key === "Escape" && !connection.hidden) leaveConnection();
  });
  document.addEventListener("visibilitychange", syncFlowPlayback);
  window.addEventListener("pagehide", () => {
    closeBackup();
    wallPaused = true;
    syncFlowPlayback();
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      wallPaused = true;
      syncFlowPlayback();
    }
  });

  const slider = element("demo-scrub");
  let plottedSlots = [];
  let plottedTimes = timeFormat;
  let chartCeiling = 1;
  let peakIndex = 0;

  function readInterval() {
    const index = Number(slider.value);
    const slot = plottedSlots[index];
    if (!slot) return;
    const time = plottedTimes.format(slot.start);
    const amount = slot.kwh === null ? "Wert fehlt" : numberFormat.format(slot.kwh) + " kWh";
    const x = (index + 0.5) * 960 / plottedSlots.length;
    element("demo-crosshair").setAttribute("x1", x);
    element("demo-crosshair").setAttribute("x2", x);
    const point = element("demo-point");
    point.setAttribute("visibility", slot.kwh === null ? "hidden" : "visible");
    const y = 180 * (1 - slot.kwh / chartCeiling);
    point.setAttribute("x1", x);
    point.setAttribute("x2", x);
    point.setAttribute("y1", y);
    point.setAttribute("y2", y + .001);
    element("demo-selection").textContent = time + " · " + amount;
    slider.setAttribute("aria-valuetext", time + ", " + amount);
  }
  slider.addEventListener("input", readInterval);
  element("demo-show-peak").addEventListener("click", () => {
    chartRequested = true;
    applySimpleView();
    slider.value = peakIndex;
    readInterval();
    slider.focus();
  });

  function drawChart(slots, times, peakStart, referenceSlots) {
    const svg = element("demo-chart-data");
    svg.replaceChildren();
    const peak = Math.max(...slots.map(slot => slot.kwh), ...referenceSlots.map(slot => slot.kwh));
    const ceiling = Math.max(.1, Math.ceil(peak * 10) / 10);
    const width = 960 / slots.length;
    const x = index => Math.round(index * width * 100) / 100;
    function append(tag, attributes) {
      const item = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
      svg.append(item);
    }
    const yLabels = element("demo-y-labels");
    yLabels.replaceChildren();
    for (let tick = 0; tick <= 3; tick++) {
      append("line", { x1: 0, x2: 960, y1: tick * 60, y2: tick * 60, class: "grid-line" });
      const label = document.createElement("span");
      label.textContent = numberFormat.format(ceiling * (3 - tick) / 3);
      yLabels.append(label);
    }
    // At a missing interval the line breaks; each horizontal step spans exactly 15 minutes.
    function drawSeries(values, lineClass, fill) {
      let trace = "", first = 0;
      for (let i = 0; i <= values.length; i++) {
        const value = values[i]?.kwh;
        if (value == null) {
          if (trace) {
            if (fill) append("path", {class: "area", d: trace + " V180 H" + x(first) + " Z"});
            append("path", {class: lineClass, d: trace});
            trace = "";
          }
          continue;
        }
        const y = Math.round((180 - value / ceiling * 180) * 100) / 100;
        if (!trace) first = i;
        trace += trace ? " V" + y : "M" + x(i) + " " + y;
        trace += " H" + x(i + 1);
      }
    }
    drawSeries(slots, "curve", true);
    drawSeries(referenceSlots, "reference-curve", false);
    const xLabels = element("demo-x-labels");
    xLabels.replaceChildren();
    for (let tick = 0; tick <= 4; tick++) {
      const label = document.createElement("span");
      label.className = "at-" + tick;
      label.textContent = tick === 4 ? "24:00" : timeFormat.format(slots[slots.length * tick / 4].start);
      xLabels.append(label);
    }
    plottedSlots = slots;
    plottedTimes = times;
    chartCeiling = ceiling;
    peakIndex = Math.max(0, slots.findIndex(slot => slot.start === peakStart));
    slider.max = slots.length - 1;
    slider.value = peakIndex;
    readInterval();
  }

  function showHints(list, insights) {
    list.replaceChildren();
    for (const hint of insights) {
      const item = document.createElement("li");
      const heading = document.createElement("h3");
      const text = document.createElement("p");
      heading.textContent = hint.title;
      text.textContent = hint.text;
      item.append(heading, text);
      list.append(item);
    }
  }

  function showExample(day, referenceDay) {
    if (day?.demo !== true || referenceDay?.demo !== true) throw new Error("Beispieldaten erwartet.");
    const summary = EnergyAgentPort.local(day, { referenceDay });
    wallHistory = EnergieFlowDemo.historyByTime(summary.slots);
    const times = summary.expectedIntervals === 100 ? winterChangeTime : timeFormat;
    element("demo-day").textContent = dayFormat.format(day.start);
    element("demo-data-state").textContent = "Erfundene Werte für " + dayFormat.format(day.start) + ". " + summary.receivedIntervals + " von " + summary.expectedIntervals + " Viertelstunden vorhanden. Keine Live-Messung.";
    element("demo-amount").textContent = metricFormat.format(summary.totalKwh);
    element("demo-coverage").textContent = summary.receivedIntervals + " von " + summary.expectedIntervals + " Werten";
    element("demo-peak").textContent = metricFormat.format(summary.peakKw);
    element("demo-peak-time").textContent = times.format(summary.peakStart) + " Uhr · 15-Minuten-Mittel";
    const comparison = summary.comparison;
    const available = comparison.status === "available";
    const percent = comparison.percentageChange;
    element("demo-change").textContent = available && percent !== null
      ? (percent > 0 ? "+" : "") + metricFormat.format(percent) + " %" : "–";
    element("demo-change-note").hidden = !available || percent === null;
    element("demo-reference").textContent = available ? metricFormat.format(comparison.referenceTotalKwh) + " kWh" : "–";
    element("demo-compare-note").textContent = available ? shortDate.format(new Date(comparison.referenceDate + "T12:00:00Z"))
      : (comparison.status === "different-duration" ? "Zeitumstellung · Vergleich entfällt" : "Kein Vergleich verfügbar");
    element("demo-reference-legend").hidden = !available;
    const referenceSlots = available ? EnergyDayAnalysis.summarize(referenceDay).slots : [];
    drawChart(summary.slots, times, summary.peakStart, referenceSlots);
    showHints(element("demo-tips"), summary.insights);
    showComfort(day, referenceDay);
    element("demo-rows").replaceChildren();
    for (const slot of summary.slots) {
      const row = document.createElement("tr");
      const time = document.createElement("th");
      time.scope = "row";
      time.textContent = times.format(slot.start);
      const amount = document.createElement("td");
      amount.textContent = numberFormat.format(slot.kwh);
      row.append(time, amount);
      element("demo-rows").append(row);
    }
  }

  const refresh = element("demo-refresh");
  const status = element("demo-status");
  const extraButton = element("demo-extra");
  const extraStatus = element("demo-extra-status");
  const extraHints = element("demo-extra-tips");

  async function tryExtraAgent() {
    const day = activeDay;
    if (!day || extraButton.disabled) return;
    extraButton.disabled = true;
    extraStatus.textContent = "Die Beispielantwort wird vorbereitet.";
    extraHints.replaceChildren();
    try {
      const { insights } = await EnergyWienerNetzeDemo.createTestAgent().analyze(day, {confirmed: true});
      if (day !== activeDay) return;
      showHints(extraHints, insights);
      extraStatus.textContent = "Simulierte Antwort des Zusatzagenten";
    } catch {
      if (day === activeDay) extraStatus.textContent = "Die Beispielantwort konnte nicht geladen werden. Bitte versuche es noch einmal.";
    } finally {
      if (day === activeDay) extraButton.disabled = false;
    }
  }

  async function loadExample() {
    closeBackup();
    if (!wall.hidden) leaveWall();
    openWall.disabled = true;
    activeDay = null;
    showOverview(connection.hidden);
    comfortHistory = comfortStartDate = comfortNow = null;
    resetExperiment();
    extraButton.disabled = true;
    extraHints.replaceChildren();
    extraStatus.textContent = "";
    refresh.disabled = true;
    status.setAttribute("data-ready", "false");
    status.textContent = "Beispielwerte werden geladen.";
    element("demo-data-state").textContent = "Erfundene Verbrauchswerte werden vorbereitet. Dein Zähler wird nicht abgefragt.";
    try {
      const { day, referenceDay } = await EnergyWienerNetzeDemo.create({runtime: "windows-demo"}).readYesterday();
      showExample(day, referenceDay);
      activeDay = day;
      showOverview(connection.hidden);
      openWall.disabled = false;
      extraButton.disabled = false;
      status.setAttribute("data-ready", "true");
      status.textContent = "Beispiel geladen. Die Hinweise des Energie-Agenten sind bereit.";
    } catch {
      element("demo-day").textContent = "";
      element("demo-data-state").textContent = "Die Beispieldaten sind derzeit nicht verfügbar. Du kannst sie neu laden.";
      status.setAttribute("data-ready", "false");
      status.textContent = "Das Beispiel konnte nicht geladen werden. Wähle „Beispieltag neu laden“, um es erneut zu versuchen.";
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.addEventListener("click", loadExample);
  extraButton.addEventListener("click", tryExtraAgent);
  loadExample();
})();
