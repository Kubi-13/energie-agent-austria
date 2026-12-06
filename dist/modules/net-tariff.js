/* Reference rates for Austrian net areas, not a customer's bill or energy tariff.
   SNE-V 2018 § 5 Abs. 1 Z 6 lit. a–n, row bb, version from 1 April 2026. */
(() => {
  "use strict";
  const validFrom = "2026-04-01";
  const validThrough = "2026-12-31";
  const source = "SNE-V 2018 § 5, BGBl. II Nr. 305/2025";
  const areas = Object.freeze([
    ["burgenland", "Burgenland", 8.46, 6.77],
    ["graz", "Graz", 5.17, 4.14],
    ["innsbruck", "Innsbruck", 8.03, 6.42],
    ["kaernten", "Kärnten", 9.67, 7.74],
    ["klagenfurt", "Klagenfurt", 6.90, 5.52],
    ["kleinwalsertal", "Kleinwalsertal", 17.73, 14.18],
    ["linz", "Linz", 5.57, 4.46],
    ["niederoesterreich", "Niederösterreich", 8.79, 7.03],
    ["oberoesterreich", "Oberösterreich", 6.29, 5.03],
    ["salzburg", "Salzburg", 6.59, 5.27],
    ["steiermark", "Steiermark", 8.82, 7.06],
    ["tirol", "Tirol", 6.81, 5.45],
    ["vorarlberg", "Vorarlberg", 4.96, 3.97],
    ["wien", "Wien", 6.98, 5.58]
  ].map(([id, label, workCt, summerCt]) => Object.freeze({id, label, workCt, summerCt})));

  function lookup(areaId, date) {
    const area = areas.find(candidate => candidate.id === areaId);
    if (!area || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < validFrom || date > validThrough) return null;
    const day = new Date(date + "T12:00:00Z");
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null;
    return {area:area.label, validFrom, validThrough, source, baseEurosPerYear:54,
      workCt:area.workCt, summerCt:date <= "2026-09-30" ? area.summerCt : null};
  }

  function createView(document, {idPrefix, classes}) {
    const node = (tag, text, className) => {
      const element = document.createElement(tag);
      if (text) element.textContent = text;
      if (className) element.className = className;
      return element;
    };
    const view = node("details", "", classes.card + " tariff-lookup");
    view.id = idPrefix;
    const areaLabel = node("label", "Netzgebiet laut Rechnung");
    const areaInput = node("select", "", classes.input);
    areaInput.id = idPrefix + "-area";
    areaLabel.htmlFor = areaInput.id;
    for (const {id, label} of [{id:"", label:"Bitte wählen"}, ...areas]) {
      const option = node("option", label);
      option.value = id;
      areaInput.append(option);
    }
    const dateLabel = node("label", "Stichtag");
    const dateInput = node("input", "", classes.input);
    dateInput.id = idPrefix + "-date";
    dateInput.type = "date";
    dateInput.value = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Vienna", year:"numeric", month:"2-digit", day:"2-digit"}).format(Date.now());
    dateLabel.htmlFor = dateInput.id;
    const fields = node("div", "", "tariff-fields");
    fields.append(areaLabel, areaInput, dateLabel, dateInput);
    const result = node("p", "", classes.note);
    result.id = idPrefix + "-result";
    result.setAttribute("role", "status");
    const format = new Intl.NumberFormat("de-AT", {minimumFractionDigits:2, maximumFractionDigits:2});
    const render = () => {
      if (!areaInput.value || !dateInput.value) {
        result.textContent = "Wähle dein Netzgebiet und das Datum.";
        return;
      }
      const rates = lookup(areaInput.value, dateInput.value);
      if (!rates) {
        result.textContent = "Für diese Auswahl ist kein geprüfter Satz hinterlegt. Schau bitte auf dein Preisblatt.";
        return;
      }
      const parts = [rates.area + " · " + format.format(rates.workCt) + " ct/kWh Netznutzung und "
        + format.format(rates.baseEurosPerYear) + " € Grundpreis pro Jahr, jeweils ohne Umsatzsteuer."];
      if (rates.summerCt !== null) parts.push("Von 10 bis 16 Uhr gilt bei erfüllten Voraussetzungen der Sommertarif von " + format.format(rates.summerCt)
        + " ct/kWh. Dafür sind ausgelesene Messwerte nötig. Der betreffenden erneuerbaren Energiegemeinschaft zugeordnete Mengen sind ausgenommen.");
      result.textContent = parts.join(" ");
    };
    areaInput.addEventListener("change", render);
    dateInput.addEventListener("change", render);
    view.append(node("summary", "Netztarif nachsehen"),
      node("p", "Netznutzung für Haushalte auf Netzebene 7 ohne gemessene Leistung. Stromlieferung, Netzverluste, Messentgelt und Abgaben stehen gesondert auf der Rechnung.", classes.note),
      fields, result, node("p", "Quelle: " + source + " · enthalten vom 1. April bis 31. Dezember 2026.", classes.note));
    render();
    return view;
  }

  globalThis.EnergyNetTariff = Object.freeze({lookup, createView});
})();
