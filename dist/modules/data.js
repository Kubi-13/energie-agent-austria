// Energy at the meter is measured per interval in kWh. All stored times are UTC instants.
(() => {
  "use strict";

  const intervalMs = 15 * 60 * 1000;
  const maxCsvCharacters = 8 * 1024 * 1024;
  const maxIntervals = 150_000;

  function parseTime(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::00(?:\.0{1,3})?)?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
    if (!match) return NaN;
    const [, year, month, day, hour, minute, zone] = match;
    const calendar = new Date(Date.UTC(+year, +month - 1, +day));
    if (calendar.getUTCFullYear() !== +year || calendar.getUTCMonth() + 1 !== +month || calendar.getUTCDate() !== +day) return NaN;
    if (+hour > 23 || +minute > 59 || +minute % 15 !== 0) return NaN;
    if (zone.length > 1 && (+zone.slice(1, 3) > 14 || +zone.slice(4) > 59 || (+zone.slice(1, 3) === 14 && +zone.slice(4) !== 0))) return NaN;
    return Date.parse(value);
  }

  // The format has two single-line fields. Numeric fields may be quoted, e.g. "0,125".
  function cells(line, separator) {
    const fields = [];
    let start = 0;
    let quoted = false;
    for (let i = 0; i <= line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      if ((line[i] === separator && !quoted) || i === line.length) {
        const field = line.slice(start, i).trim();
        fields.push(/^"[^"]*"$/.test(field) ? field.slice(1, -1).trim() : field);
        start = i + 1;
      }
    }
    return fields;
  }

  function validateReading(reading, label) {
    if (!reading || !Number.isSafeInteger(reading.time) || reading.time % intervalMs !== 0 || !Number.isFinite(new Date(reading.time).valueOf())) {
      throw new Error(label + " benötigt einen Viertelstundenbeginn mit Zeitzone, z. B. 2026-11-23T08:15:00+01:00.");
    }
    // Upper bound keeps implausible input from overflowing subsequent cost calculations.
    if (!Number.isFinite(reading.kwh) || reading.kwh < 0 || reading.kwh > 1e9) {
      throw new Error(label + " enthält einen ungültigen Verbrauch. Erwartet werden 0 bis 1 Milliarde kWh je Viertelstunde.");
    }
  }

  function addReading(map, reading, label) {
    validateReading(reading, label);
    const previous = map.get(reading.time);
    if (previous !== undefined && previous.kwh !== reading.kwh) {
      throw new Error(label + " enthält für denselben Zeitpunkt einen widersprüchlichen Verbrauch.");
    }
    if (!previous) map.set(reading.time, reading);
    if (map.size > maxIntervals) throw new Error("Bitte den Import auf höchstens 150.000 Viertelstunden begrenzen.");
  }

  function sortedReadings(map) {
    return Array.from(map.values()).sort((a, b) => a.time - b.time);
  }

  function parseCSV(text) {
    if (typeof text !== "string" || text.length > maxCsvCharacters) {
      throw new Error("Bitte eine CSV-Datei mit höchstens 8 MB verwenden.");
    }
    const lines = text.replace(/^\uFEFF/, "").trim().split(/\r\n|\n|\r/);
    const separator = [";", ",", "\t"].find(candidate => {
      const header = cells(lines[0], candidate).map(value => value.toLowerCase());
      return header.length === 2 && header[0] === "zeitpunkt" && header[1] === "kwh";
    });
    if (!separator) throw new Error("Die erste CSV-Zeile muss die Spalten zeitpunkt und kwh enthalten (z. B. zeitpunkt;kwh).");
    const readings = new Map();
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const label = "Zeile " + (i + 1);
      const values = cells(lines[i], separator);
      if (values.length !== 2) throw new Error(label + " muss genau zwei Felder enthalten.");
      const rawKwh = values[1];
      const kwh = /^\d+(?:[.,]\d+)?$/.test(rawKwh) ? Number(rawKwh.replace(",", ".")) : NaN;
      addReading(readings, { time: parseTime(values[0]), kwh }, label);
    }
    if (readings.size === 0) throw new Error("Die CSV-Datei enthält keine Viertelstundenwerte.");
    return sortedReadings(readings);
  }

  function exampleData() {
    const start = Date.parse("2026-11-23T00:00:00+01:00");
    return Array.from({ length: 7 * 96 }, (_, index) => {
      const day = Math.floor(index / 96);
      const hour = (index % 96) / 4;
      const morning = day < 5 ? 7 : 9;
      const wave = (peak, width, height) => height * Math.exp(-(((hour - peak) / width) ** 2));
      const background = 0.17 + 0.07 * (1 + Math.cos(index * 2.3));
      const evening = wave(18.5 + (day % 3) / 4, 1.6, 1.75);
      const eveningLoad = day % 2 === 0 && hour >= 18 && hour < 19.5 ? 3.2 : 0;
      const kw = background + wave(morning, 0.85, 1.33) + wave(12.5, 1.1, day < 5 ? 0.6 : 1.4) + evening + eveningLoad;
      return { time: start + index * intervalMs, kwh: Math.round(kw * 250) / 1000 };
    });
  }

  function validSetting(value, label) {
    if (value != null && (!Number.isFinite(value) || value < 0 || value > 1e9)) throw new Error("Bitte " + label + " als gültige Zahl ab null angeben.");
  }

  function analyze(rows, { priceCt = null, limitKw = null } = {}) {
    validSetting(priceCt, "den Arbeitspreis");
    validSetting(limitKw, "die Vergleichsleistung");
    const readings = new Map();
    for (const row of rows) addReading(readings, row, "Der Messwert");
    const sorted = sortedReadings(readings);
    const result = { totalKwh: 0, cost: null, peakKw: 0, peakTime: null, above: 0, missing: 0, count: sorted.length };
    let previousTime;
    for (const row of sorted) {
      const kw = row.kwh * 4;
      result.totalKwh += row.kwh;
      if (result.peakTime === null || kw > result.peakKw) {
        result.peakKw = kw;
        result.peakTime = row.time;
      }
      if (limitKw !== null && kw > limitKw) result.above++;
      if (previousTime !== undefined) result.missing += (row.time - previousTime) / intervalMs - 1;
      previousTime = row.time;
    }
    if (priceCt !== null) result.cost = result.totalKwh * priceCt / 100;
    return result;
  }

  const api = Object.freeze({ parseCSV, exampleData, analyze });
  globalThis.EnergyData = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
