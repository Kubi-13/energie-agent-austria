(() => {
  "use strict";

  const meterApi = typeof module !== "undefined" && module.exports ? require("./meter.js") : globalThis.EnergyMeter;
  const schema = "at.energieagent.stromvertrag";
  const empty = { supplier: "", tariff: "", contractNumber: "", meter: "", validFrom: "", validUntil: "", priceCt: null };
  const labels = {
    supplier: "energielieferant|stromlieferant|lieferant|stromanbieter|anbieter|energieversorger",
    tariff: "tarif(?:name|bezeichnung)?|produkt(?:name|bezeichnung)?",
    contractNumber: "vertrags(?:nummer|[- .]?nr\\.?)",
    meter: "zählpunkt(?:bezeichnung|nummer)?",
    validFrom: "gültig (?:ab|von)|vertragsbeginn|lieferbeginn|lieferung ab",
    validUntil: "gültig bis|vertragsende|lieferende"
  };
  const matchers = Object.entries(labels).map(([field, label]) => [field, new RegExp("^(?:" + label + ")(?:\\s*[:=]\\s*|\\s+)(.+)$", "i")]);
  const names = {supplier:"Lieferant", tariff:"Tarif", contractNumber:"Vertragsnummer", meter:"Zählpunkt", validFrom:"Vertragsbeginn", validUntil:"Vertragsende"};
  const control = /[\u0000-\u001f\u007f-\u009f]/;
  const priceLimit = 100000;
  const priceWarning = "Bitte den Brutto-Energiearbeitspreis in ct/kWh anhand des Vertrags prüfen und gegebenenfalls ergänzen.";

  function checkText(text) {
    if (typeof text !== "string" || text.length > 1024 * 1024 || !text.trim()) throw new Error("Bitte eine nicht leere Vertragsdatei mit höchstens 1 MiB Text wählen.");
  }

  function date(value) {
    if (!value) return "";
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const local = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(value);
    const [year, month, day] = iso ? iso.slice(1).map(Number) : local ? [Number(local[4]), Number(local[3]), Number(local[1])] : [];
    const test = new Date(Date.UTC(year, month - 1, day));
    if (year < 1000 || test.getUTCFullYear() !== year || test.getUTCMonth() !== month - 1 || test.getUTCDate() !== day) throw new Error("Bitte ein gültiges Datum eingeben.");
    return test.toISOString().slice(0, 10);
  }

  function fieldValue(key, value) {
    if (key === "priceCt") {
      if (value === null || (Number.isFinite(value) && value >= 0 && value <= priceLimit)) return value;
      throw new Error("Bitte einen gültigen Brutto-Energiearbeitspreis in ct/kWh eingeben.");
    }
    if (typeof value !== "string" || value.length > 250 || control.test(value)) throw new Error("Ungültige Eingabe für " + names[key] + ".");
    const text = value.trim();
    if (key === "meter" && text) return meterApi.normalize(text);
    if (key === "validFrom" || key === "validUntil") return date(text);
    return text;
  }

  function object(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function validate(record) {
    if (!object(record) || Object.keys(record).some(key => !Object.hasOwn(empty, key))) throw new Error("Unbekanntes Vertragsformat.");
    const normalized = {...empty};
    for (const key of Object.keys(record)) normalized[key] = fieldValue(key, record[key]);
    if (Object.keys(empty).every(key => normalized[key] === empty[key])) throw new Error("Keine Vertragsangaben erkannt. Bitte die Angaben manuell ergänzen.");
    if (normalized.validFrom && normalized.validUntil && normalized.validUntil < normalized.validFrom) throw new Error("Das Vertragsende liegt vor dem Vertragsbeginn.");
    return normalized;
  }

  function serialize(record) {
    return JSON.stringify({schema, version: 1, contract: validate(record)}, null, 2);
  }

  function parseJSON(text) {
    checkText(text);
    let data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw new Error("Die Datei enthält kein gültiges JSON."); }
    if (!object(data) || data.schema !== schema) throw new Error("Unbekanntes JSON-Schema für Stromverträge.");
    if (data.version !== 1) throw new Error("Diese Vertragsversion wird nicht unterstützt.");
    if (Object.keys(data).length !== 3 || !object(data.contract)) throw new Error("Ungültiger Aufbau der Vertragsdatei.");
    return {record: validate(data.contract), warnings: []};
  }

  const energyLabel = "(?:energie[ -]?arbeitspreis|arbeitspreis(?:[ -]energie)?|energiepreis)";
  const gross = "(?:brutto|inkl(?:usive)?\\.?\\s*(?:20\\s*%\\s*)?(?:u\\.?st\\.?|mwst\\.?|umsatzsteuer|mehrwertsteuer))";
  const grossMarker = "(?:\\(\\s*" + gross + "\\s*\\)|" + gross + ")";
  const unit = "(ct|cent|c|€|eur)\\s*\\/\\s*kwh";
  const number = "(\\d{1,5}(?:[.,]\\d{1,6})?)";
  const priceLine = new RegExp("^" + energyLabel + "\\s*[:=]?\\s*(?:" + grossMarker + "\\s*[:=]?\\s*)?" + number + "\\s*" + unit + "(?:\\s*" + grossMarker + ")?$", "i");
  const explicitGross = new RegExp(grossMarker, "i");
  const complexPrice = /rabatt|bonus|gutschrift|staffel|dynamisch|spotpreis|börsenpreis|indexiert|hochtarif|niedertarif|nachtstrom|tagstrom|\b(?:HT|NT)\b/i;
  const otherCharge = /^(?:netz(?:nutzungs|verlust|arbeits)?(?:entgelt|preis|kosten)|grund(?:gebühr|preis)|einspeise(?:tarif|preis|vergütung)|teilbetrag|monatskosten)\b/i;
  const otherSection = /\b(?:netz(?:entgelte?|gebühren|kosten|nutzung|dienstleistungen)|einspeis(?:ung|etarif|evertrag|evergütung)|gas(?:lieferung|preis|tarif)?|erdgas|fernwärme)\b/i;
  const monthlyChange = /\bmonatlich(?:e[nrsm]?)?\s+(?:preis[-\s]*anpassung|(?:angepasst|neu berechnet|variabel)|wechselnd(?:e[nrsm]?)?\s+preise?)\b/i;

  function priceSheetFields(lines, seen) {
    if (!lines.some(line => /^(?:Informations- und )?Preisblatt$/i.test(line))) return;
    const suppliers = new Set();
    const tariffs = new Set();
    for (let i = 0; i < lines.length; i++) {
      // Imprint line with a legal name, address separator and company-register entry.
      const company = /^([\p{Lu}][\p{L}\p{N}& .'-]{1,95}\s(?:GmbH(?:\s*&\s*Co\.?\s*KG)?|AG|KG))\s*\|/u.exec(lines[i]);
      if (company && /\bFN\s+\d{1,8}\s*[a-z]\b/i.test(lines.slice(i, i + 8).join(" "))) suppliers.add(company[1]);
      if (/^Strom [\p{Lu}\d][\p{L}\p{N} .+&-]{1,78}$/u.test(lines[i]) && /^Unser Angebot\b/i.test(lines[i + 1] || "")) {
        tariffs.add(lines[i]);
      }
    }
    if (!seen.has("supplier") && suppliers.size) seen.set("supplier", suppliers);
    if (!seen.has("tariff") && tariffs.size) seen.set("tariff", tariffs);
  }

  function parseText(text) {
    checkText(text);
    const record = {...empty};
    const warnings = new Set();
    const seen = new Map();
    const prices = [];
    const lines = text.split(/\r\n|[\r\n\f]/).map(line => line.trim().replace(/[\t\u00a0\u202f ]+/g, " ")).filter(Boolean);
    const monthly = monthlyChange.test(text);
    const priceTable = lines.some(line => /^Energiepreis netto\s*[²\d*]*$/i.test(line)) &&
      lines.some(line => /^Energiepreis brutto\s*[³\d*]*$/i.test(line));
    let ambiguous = complexPrice.test(text) || monthly || priceTable;
    for (const line of lines) {
      // Generic “Arbeitspreis” can also belong to a grid, gas or feed-in section.
      if (otherSection.test(line) && !/\d\s*(?:ct|cent|€|eur)/i.test(line)) ambiguous = true;
      for (const [key, matcher] of matchers) {
        const match = matcher.exec(line);
        if (!match) continue;
        // Combined headings such as “Produkt und Produktkategorie” contain no value.
        if (/^(?:und|oder)\b/i.test(match[1])) continue;
        if (!seen.has(key)) seen.set(key, new Set());
        try { seen.get(key).add(fieldValue(key, match[1])); }
        catch { seen.get(key).add(null); }
        break;
      }
      if (otherCharge.test(line)) continue;
      const match = priceLine.exec(line);
      if (match && explicitGross.test(line)) {
        const amount = Number(match[1].replace(",", "."));
        prices.push(/^(?:€|eur)$/i.test(match[2]) ? Number((amount * 100).toFixed(6)) : amount);
      } else if (/(?:arbeitspreis|energiepreis|(?:ct|cent|c|€|eur)\s*\/\s*kwh)/i.test(line)) ambiguous = true;
    }
    priceSheetFields(lines, seen);
    for (const [key, values] of seen) {
      if (values.size === 1 && !values.has(null)) record[key] = values.values().next().value;
      else warnings.add(names[key] + " bitte im Vertrag prüfen.");
    }
    if (!ambiguous && prices.length === 1 && prices[0] <= priceLimit) record.priceCt = prices[0];
    else {
      if (priceTable) warnings.add("Die Tabelle enthält Netto- und Bruttopreise. Prüfe den Brutto-Verbrauchspreis in ct/kWh für deine gebuchte Tarifoption.");
      else warnings.add(priceWarning);
      if (monthly) warnings.add("Der Verbrauchspreis kann sich monatlich ändern. Prüfe auch das Gültigkeitsende des Preises, bevor du ihn übernimmst.");
    }
    if (record.validFrom && record.validUntil && record.validUntil < record.validFrom) {
      record.validUntil = "";
      warnings.add("Das erkannte Vertragsende liegt vor dem Vertragsbeginn. Bitte prüfen.");
    }
    if (Object.keys(empty).every(key => record[key] === empty[key])) {
      warnings.add("Keine eindeutigen Vertragsangaben erkannt. Bitte die Felder manuell ergänzen.");
    }
    return {record, warnings: [...warnings]};
  }

  const api = Object.freeze({parseText, parseJSON, validate, serialize});
  globalThis.EnergyContract = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
