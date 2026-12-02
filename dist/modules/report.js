/* The report reads the local dataset. All times shown refer to Austria. */
(() => {
  "use strict";

  const quarter = 15 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  const zone = "Europe/Vienna";
  const svgNS = "http://www.w3.org/2000/svg";
  const keyFormat = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
  });
  const shortDay = new Intl.DateTimeFormat("de-AT", {
    timeZone: zone, day: "numeric", month: "short", year: "numeric"
  });
  const timeFormat = new Intl.DateTimeFormat("de-AT", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const preciseTime = new Intl.DateTimeFormat("de-AT", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "shortOffset"
  });
  const money = new Intl.NumberFormat("de-AT", {style: "currency", currency: "EUR"});
  const number = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 2});
  const energyNumber = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const sourceNames = {demo: "Beispieldaten", csv: "CSV-Import", manual: "Eigene Eingabe", mixed: "Mehrere Datenquellen", reader: "Direktablesung · aus Zählerständen berechnete Viertelstunden"};

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function svgElement(tag, attributes, text) {
    const node = document.createElementNS(svgNS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function startOfDay(key) {
    // Vienna is ahead of UTC. Look for its first quarter hour on this civil day
    // rather than assuming that a day around a clock change lasts 24 hours.
    const utc = Date.parse(key + "T00:00:00Z");
    for (let t = utc - 3 * 3600000; t <= utc; t += quarter) {
      if (keyFormat.format(t) === key) return t;
    }
    throw new Error("Der gewählte Tag liegt außerhalb des unterstützten Zeitbereichs.");
  }

  function nextKey(key, offset) {
    const utcNoon = Date.parse(key + "T12:00:00Z");
    return new Date(utcNoon + offset * day).toISOString().slice(0, 10);
  }

  function slotsFor(key, byTime) {
    const start = startOfDay(key);
    const end = startOfDay(nextKey(key, 1));
    const slots = [];
    for (let time = start; time < end; time += quarter) slots.push({time, kwh: byTime.get(time)});
    return slots;
  }

  function metric(label, value, note) {
    const box = element("div", undefined, "ea-metric");
    box.append(element("dt", label), element("dd", value), element("dd", note, "ea-note"));
    return box;
  }

  function yScale(peak) {
    if (peak <= 0) return 1;
    const step = 10 ** Math.floor(Math.log10(peak));
    return Math.ceil(peak / step * 2) / 2 * step;
  }

  function drawChart(slots, limit, compact) {
    const width = compact ? 330 : 720;
    const height = compact ? 184 : 220;
    const left = compact ? 40 : 48, right = 12, top = 18, bottom = 36;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const floor = top + plotHeight;
    const bin = plotWidth / slots.length;
    const peak = Math.max(0, ...slots.map(s => (s.kwh || 0) * 4));
    const ceiling = yScale(peak);
    const y = kw => floor - kw / ceiling * plotHeight;
    const chart = svgElement("svg", {
      viewBox: "0 0 " + width + " " + height, role: "img", class: "ea-chart",
      "aria-label": "Mittlere Bezugsleistung in kW je Viertelstunde. Einzelwerte stehen in der Messwerttabelle."
    });
    for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
      const ordinate = y(ceiling * ratio);
      chart.append(svgElement("line", {x1: left, x2: width - right, y1: ordinate, y2: ordinate, class: "ea-gridline"}));
      chart.append(svgElement("text", {x: left - 7, y: ordinate + 4, "text-anchor": "end"}, number.format(ceiling * ratio)));
    }
    slots.forEach(({time, kwh}, i) => {
      const x = left + bin * i;
      const clock = timeFormat.format(time);
      if (["00:00", "06:00", "12:00", "18:00"].includes(clock)) {
        chart.append(svgElement("text", {x, y: floor + 22, "text-anchor": "middle"}, clock));
      }
      const gap = kwh === undefined;
      const ordinate = gap ? top : y(kwh * 4);
      const bar = svgElement("rect", {
        x, y: ordinate, width: Math.max(bin - 1, 1), height: Math.max(floor - ordinate, 0),
        class: gap ? "ea-gap" : "ea-bar", rx: 1
      });
      bar.append(svgElement("title", {}, preciseTime.format(time) + " · " +
        (gap ? "Wert fehlt" : number.format(kwh * 4) + " kW im Mittel")));
      chart.append(bar);
    });
    chart.append(svgElement("text", {x: width - right, y: floor + 22, "text-anchor": "end"}, "24:00"));
    if (limit > 0 && limit <= ceiling) {
      chart.append(svgElement("line", {
        x1: left, x2: width - right, y1: y(limit), y2: y(limit), class: "ea-limit-line"
      }));
    }
    return chart;
  }

  function tableFor(slots) {
    const details = element("details", undefined, "ea-table");
    details.append(element("summary", "Einzelne Messwerte ansehen"));
    const scroll = element("div", undefined, "ea-table-scroll");
    const table = element("table");
    table.setAttribute("aria-label", "Messwerte am gewählten Tag");
    const header = table.createTHead().insertRow();
    for (const name of ["Beginn (Ortszeit)", "Netzbezug", "Ø Leistung"]) {
      const cell = element("th", name);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    for (const {time, kwh} of slots) {
      const row = body.insertRow();
      row.insertCell().textContent = preciseTime.format(time);
      row.insertCell().textContent = kwh === undefined ? "Wert fehlt" : energyNumber.format(kwh) + " kWh";
      row.insertCell().textContent = kwh === undefined ? "–" : number.format(kwh * 4) + " kW";
    }
    scroll.append(table);
    details.append(scroll);
    return details;
  }

  function dailyView(byTime, first, last, limitKw) {
    const box = element("section", undefined, "ea-panel");
    const head = element("div", undefined, "ea-chart-head");
    const heading = element("h3", "Tagesverlauf");
    const label = element("label", "Tag auswählen", "ea-date-label");
    const picker = element("input");
    picker.type = "date";
    picker.min = keyFormat.format(first);
    picker.max = keyFormat.format(last);
    picker.value = picker.max;
    label.append(picker);
    head.append(heading, label);
    const content = element("div");
    const refresh = () => {
      if (!picker.validity.valid || !picker.value) {
        content.replaceChildren(element("p", "Wähle einen Tag im Zeitraum deiner Messwerte."));
        return;
      }
      const slots = slotsFor(picker.value, byTime);
      const present = slots.filter(s => s.kwh !== undefined);
      const energy = present.reduce((sum, s) => sum + s.kwh, 0);
      const description = element("p", present.length + " von " + slots.length +
        " Viertelstunden erfasst" + (present.length ? " · " + energyNumber.format(energy) + " kWh erfasst" : ""), "ea-note");
      const legend = element("ul", undefined, "ea-legend");
      legend.append(element("li", "Ø Leistung in kW", "ea-legend-power"));
      if (present.length !== slots.length) legend.append(element("li", "Wert fehlt", "ea-legend-gap"));
      const ceiling = yScale(Math.max(0, ...present.map(s => s.kwh * 4)));
      if (limitKw > 0 && limitKw <= ceiling) {
        legend.append(element("li", "Zielgrenze " + number.format(limitKw) + " kW", "ea-legend-limit"));
      }
      const compact = globalThis.matchMedia?.("(max-width: 38rem)").matches ?? false;
      content.replaceChildren(description, legend, drawChart(slots, limitKw, compact), tableFor(slots));
    };
    picker.addEventListener("change", refresh);
    refresh();
    box.append(head, content);
    return box;
  }

  function agentView(stats, limitKw) {
    const box = element("section", undefined, "ea-panel");
    box.append(element("h3", "Hinweise deines Energie-Agenten"));
    const list = element("ul", undefined, "ea-insights");
    if (limitKw == null) {
      list.append(element("li", "Lege eine Zielgrenze für die Leistung fest. Dann kannst du prüfen, wie oft dein Haushalt sie überschreitet."));
    } else if (stats.above > 0) {
      list.append(element("li", "In " + stats.above + (stats.above === 1 ? " Viertelstunde" : " Viertelstunden") +
        " lag die mittlere Leistung über deinem Ziel von " + number.format(limitKw) +
        " kW. Prüfe, welche verschiebbaren Verbraucher rund um " + timeFormat.format(stats.peakTime) +
        " Uhr am " + shortDay.format(stats.peakTime) + " gleichzeitig liefen. Probiere einen zeitversetzten Start."));
    } else {
      list.append(element("li", "Alle erfassten Viertelstunden lagen bei oder unter deiner Zielgrenze von " +
        number.format(limitKw) + " kW. Vergleiche morgen, ob sich die höchste Last verändert hat."));
    }
    if (stats.missing > 0) {
      const gap = stats.missing === 1 ? "fehlt eine Viertelstunde" : "fehlen " + stats.missing + " Viertelstunden";
      list.append(element("li", "Zwischen erstem und letztem Messwert " + gap +
        ". Die Verbrauchssumme umfasst die vorhandenen Werte."));
    }
    box.append(list);
    return box;
  }

  function render(container, state) {
    const rows = state.rows.slice().sort((a, b) => a.time - b.time);
    container.replaceChildren();
    if (!rows.length) {
      container.append(element("p", "Füge Viertelstundenwerte hinzu, um deinen Verbrauch auszuwerten."));
      return;
    }
    const first = rows[0].time;
    const last = rows[rows.length - 1].time;
    const stats = globalThis.EnergyData.analyze(rows, state.settings);
    const contracts = EnergyContractCost.schedule(state.contracts || [], state.meter);
    const estimate = contracts.length ? EnergyContractCost.estimate(rows, contracts) : null;
    const cost = estimate ? estimate.cost : stats.cost;
    let costTitle = "Variable Energiekosten";
    let costNote = stats.cost === null ? "Arbeitspreis ergänzen" :
      number.format(state.settings.priceCt) + " ct/kWh · nur Arbeitspreis";
    if (estimate) {
      if (estimate.covered > 0 && estimate.covered < rows.length) costTitle = "Variable Energiekosten · Teilsumme";
      costNote = estimate.covered === rows.length ? "Vertragspreise brutto · nur Energie-Arbeitspreis" :
        estimate.covered + " von " + rows.length + " Viertelstunden mit gültigem Vertragspreis";
    }
    const byTime = new Map(rows.map(row => [row.time, row.kwh]));
    const report = element("div", undefined, "ea-report");
    const source = sourceNames[state.source] || "Lokale Messwerte";
    const period = shortDay.format(first) === shortDay.format(last)
      ? shortDay.format(first) : shortDay.format(first) + " – " + shortDay.format(last);
    report.append(element("p", source + " · " + period + " · Ortszeit Wien", "ea-period"));
    const metrics = element("dl", undefined, "ea-metrics");
    metrics.append(
      metric("Netzbezug gesamt", number.format(stats.totalKwh) + " kWh",
        stats.count === 1 ? "1 erfasste Viertelstunde" : stats.count + " erfasste Viertelstunden"),
      metric("Höchste Ø Leistung", number.format(stats.peakKw) + " kW",
        shortDay.format(stats.peakTime) + " · " + preciseTime.format(stats.peakTime)),
      metric(costTitle, cost === null ? "–" : money.format(cost), costNote)
    );
    report.append(metrics, dailyView(byTime, first, last, state.settings.limitKw));
    if (state.agent) report.append(agentView(stats, state.settings.limitKw));
    container.append(report);
  }

  globalThis.EnergyReport = {render, nextKey, slotsFor, dayKey: time => keyFormat.format(time)};
})();
