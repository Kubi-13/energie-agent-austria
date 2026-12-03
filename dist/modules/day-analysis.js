/* Local, explainable calculations. No network, storage or external AI service. */
(function (root) {
  "use strict";
  const QUARTER = 15 * 60 * 1000;
  const zone = "Europe/Vienna";
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });
  function parts(time) {
    return Object.fromEntries(formatter.formatToParts(time).filter(p => p.type !== "literal").map(p => [p.type, p.value]));
  }
  function calendar(time) {
    const p = parts(time);
    return p.year + "-" + p.month + "-" + p.day;
  }
  function utcDate(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Ungültiger Verbrauchstag.");
    const value = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== date) throw new Error("Ungültiger Verbrauchstag.");
    return value;
  }
  function midnight(date) {
    const target = utcDate(date);
    let value = target;
    for (let i = 0; i < 3; i++) {
      const p = parts(value);
      const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
      value += target - wall;
    }
    return value;
  }
  function bounds(date) {
    const next = new Date(utcDate(date) + 86400000).toISOString().slice(0, 10);
    const start = midnight(date), end = midnight(next);
    return {start, end, expectedIntervals: (end - start) / QUARTER};
  }
  function yesterday(now = Date.now()) {
    return new Date(utcDate(calendar(now)) - 86400000).toISOString().slice(0, 10);
  }
  function previousWeekDate(date) {
    // Calendar arithmetic keeps the weekday across Vienna's 23/25-hour days.
    const previous = new Date(utcDate(date) - 7 * 86400000).toISOString().slice(0, 10);
    utcDate(previous);
    return previous;
  }
  const decimal = value => value.toLocaleString("de-AT", {maximumFractionDigits: 2});
  function summarize(day, priceCt = null) {
    if (!day || day.timeZone !== zone || !Array.isArray(day.intervals)) throw new Error("Die Tageswerte sind nicht lesbar.");
    const b = bounds(day.date);
    if (day.start !== b.start || day.end !== b.end || day.expectedIntervals !== b.expectedIntervals) throw new Error("Die Tagesgrenzen passen nicht zu Wien.");
    const map = new Map();
    for (const row of day.intervals) {
      if (!row || !Number.isSafeInteger(row.start) || row.start < b.start || row.start >= b.end ||
          (row.start - b.start) % QUARTER !== 0 || row.end !== row.start + QUARTER ||
          typeof row.kwh !== "number" || !Number.isFinite(row.kwh) || row.kwh < 0 || row.kwh > 1000000 ||
          !["measured", "unknown"].includes(row.quality) || map.has(row.start)) {
        throw new Error("Die Viertelstundenwerte sind unvollständig beschrieben oder widersprüchlich.");
      }
      map.set(row.start, {start: row.start, end: row.end, kwh: row.kwh, quality: row.quality});
    }
    const received = map.size, missing = b.expectedIntervals - received;
    if (day.receivedIntervals !== received || day.missingIntervals !== missing || day.complete !== (missing === 0)) throw new Error("Die Anzahl der Tageswerte stimmt nicht überein.");
    const slots = [];
    for (let start = b.start; start < b.end; start += QUARTER) slots.push(map.get(start) || {start, end: start + QUARTER, kwh: null, quality: null});
    const totalKwh = received ? [...map.values()].reduce((sum, row) => sum + row.kwh, 0) : null;
    const peak = received ? [...map.values()].reduce((best, row) => !best || row.kwh > best.kwh ? row : best, null) : null;
    const insights = [];
    if (!received) insights.push({title: "Noch keine Werte", text: "Für diesen Tag liegen noch keine Viertelstundenwerte vor. Die App versucht es bei der nächsten Aktualisierung erneut."});
    else if (missing) insights.push({title: "Es fehlen noch Werte", text: missing + " Viertelstunden fehlen. Die Summe zeigt nur die vorhandenen Werte und ist noch kein vollständiger Tagesverbrauch."});
    else {
      const subject = day.demo === true ? "Der Verbrauch im Beispielhaushalt" : "Der Tagesverbrauch";
      insights.push({title: "Der Tag ist vollständig", text: "Alle " + received + " Viertelstunden sind vorhanden. " + subject + " beträgt " + decimal(totalKwh) + " kWh."});
    }
    if (peak) {
      const time = new Intl.DateTimeFormat("de-AT", {timeZone: zone, hour: "2-digit", minute: "2-digit", timeZoneName: "shortOffset"}).format(peak.start);
      insights.push({title: "Höchster Viertelstunden-Durchschnitt", text: "Ab " + time + " waren es " + decimal(peak.kwh * 4) + " kW im Durchschnitt. Einzelne Leistungsspitzen und Geräte lassen sich daraus nicht erkennen."});
    }
    const night = slots.filter(row => +parts(row.start).hour < 5);
    if (received && night.length && night.every(row => row.kwh !== null)) {
      const nightKwh = night.reduce((sum, row) => sum + row.kwh, 0);
      insights.push({title: "Ein Blick auf die Nacht", text: "Zwischen 00:00 und 05:00 Uhr waren es " + decimal(nightKwh) + " kWh. Prüfe bei Bedarf, welche Geräte in dieser Zeit eingeschaltet sein müssen. Aus dem Gesamtzähler lässt sich kein bestimmtes Gerät bestimmen."});
    }
    const unknownQuality = [...map.values()].some(row => row.quality === "unknown");
    if (unknownQuality) insights.push({title: "Qualität prüfen", text: "Bei einzelnen Werten ist die Messqualität nicht bestätigt. Die Auswertung ist vorläufig."});
    const validPrice = typeof priceCt === "number" && Number.isFinite(priceCt) && priceCt >= 0 && priceCt <= 1000;
    return {date: day.date, ...b, slots, totalKwh, receivedIntervals: received, missingIntervals: missing, complete: missing === 0,
      peakKw: peak ? peak.kwh * 4 : null, peakStart: peak ? peak.start : null,
      estimatedCostEur: received && validPrice ? totalKwh * priceCt / 100 : null, insights};
  }
  function example(now = Date.now()) {
    const date = yesterday(now), b = bounds(date), intervals = [];
    for (let start = b.start; start < b.end; start += QUARTER) {
      const p = parts(start), hour = +p.hour + +p.minute / 60;
      const kwh = 0.035 + (hour >= 6 && hour < 8 ? 0.11 : 0) + (hour >= 17 && hour < 20 ? 0.23 : 0) + (hour >= 12 && hour < 13 ? 0.14 : 0);
      intervals.push({start, end: start + QUARTER, kwh: Math.round(kwh * 1000) / 1000, quality: "measured"});
    }
    return {date, timeZone: zone, ...b, intervals, complete: true, receivedIntervals: intervals.length, missingIntervals: 0, demo: true};
  }
  function comparePreviousWeek(day, referenceDay = null) {
    let referenceDate = null;
    const unavailable = status => ({status, referenceDate, currentTotalKwh: null, referenceTotalKwh: null, deltaKwh: null, percentageChange: null});
    const validProvenance = value => Object.hasOwn(value, "demo") ? typeof value.demo === "boolean" : value.demo === undefined;
    let current, reference;
    try {
      referenceDate = previousWeekDate(day?.date);
      current = summarize(day);
      if (!validProvenance(day)) return unavailable("invalid-data");
      if (referenceDay === null) return unavailable("missing-reference");
      reference = summarize(referenceDay);
      if (!validProvenance(referenceDay)) return unavailable("invalid-data");
    } catch (_) {
      return unavailable("invalid-data");
    }
    if (reference.date !== referenceDate) return unavailable("wrong-reference");
    if ((day.demo === true) !== (referenceDay.demo === true)) return unavailable("provenance-mismatch");
    if (!current.complete || !reference.complete) return unavailable("incomplete");
    if (current.slots.some(row => row.quality !== "measured") || reference.slots.some(row => row.quality !== "measured")) return unavailable("unknown-quality");
    if (current.end - current.start !== reference.end - reference.start) return unavailable("different-duration");
    const deltaKwh = current.totalKwh - reference.totalKwh;
    const percentage = reference.totalKwh > 0 ? deltaKwh / reference.totalKwh * 100 : null;
    return {status: "available", referenceDate, currentTotalKwh: current.totalKwh, referenceTotalKwh: reference.totalKwh,
      deltaKwh, percentageChange: Number.isFinite(percentage) ? percentage : null};
  }
  root.EnergyDayAnalysis = Object.freeze({summarize, example, yesterday, bounds, previousWeekDate, comparePreviousWeek});
})(globalThis);
