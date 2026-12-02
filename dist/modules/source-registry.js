/* Read-only data-source boundary. No transport, storage, credentials or DOM. */
(function (root) {
  "use strict";

  const definitions = Object.freeze([
    Object.freeze({id: "local.history", label: "Gespeicherte Messwerte", kind: "local", network: false,
      authorization: "none", status: "local", experimental: false}),
    Object.freeze({id: "example", label: "Beispiel ansehen", kind: "demo", network: false,
      authorization: "none", status: "demo", experimental: false}),
    Object.freeze({id: "wienernetze.experimentalapi", label: "Wiener Netze – API vorbereiten", kind: "provider", network: true,
      authorization: "required", status: "setup-required", experimental: true}),
    Object.freeze({id: "wienernetze.portal", label: "Wiener-Netze-Portal öffnen", kind: "external", network: true,
      authorization: "unavailable", status: "external-only", experimental: false,
      url: "https://smartmeter-web.wienernetze.at/"})
  ]);
  const byId = new Map(definitions.map(value => [value.id, value]));
  const adapterKeys = ["getDay", "listDates", "isAuthorized"];
  const dayKeys = ["date", "timeZone", "start", "end", "expectedIntervals", "intervals", "receivedIntervals", "missingIntervals", "complete", "demo"];
  const rowKeys = ["start", "end", "kwh", "quality"];
  const messages = Object.freeze({
    "unknown-source": "Diese Datenquelle ist nicht vorgesehen.",
    "invalid-adapter": "Diese Datenquelle ist noch nicht richtig eingerichtet.",
    "source-read-unavailable": "Diese Quelle kann keine Messwerte an die App übergeben.",
    "source-unavailable": "Die Datenquelle ist gerade nicht erreichbar.",
    "authorization-required": "Für diesen Zugriff fehlt noch die Freigabe der Datenquelle.",
    "invalid-date": "Bitte einen gültigen Verbrauchstag auswählen.",
    "invalid-date-list": "Die verfügbaren Verbrauchstage sind nicht verlässlich lesbar.",
    "invalid-day": "Die Tageswerte sind nicht verlässlich lesbar.",
    "invalid-provenance": "Beispieldaten und persönliche Messwerte müssen getrennt bleiben."
  });
  const ownedErrors = new WeakSet();
  function failure(code) {
    const error = new Error(messages[code]);
    error.code = code;
    ownedErrors.add(error);
    return error;
  }
  function record(value, allowed, required = allowed) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const keys = Reflect.ownKeys(value);
    return keys.every(key => typeof key === "string" && allowed.includes(key) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), "value")) &&
      required.every(key => Object.hasOwn(value, key));
  }
  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = Date.parse(value + "T00:00:00Z");
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
  }
  function definition(id) {
    if (typeof id !== "string" || !byId.has(id)) throw failure("unknown-source");
    return byId.get(id);
  }
  function normalizeDay(value, source, requestedDate) {
    if (!record(value, dayKeys, dayKeys.filter(key => key !== "demo"))) throw failure("invalid-day");
    // A provider/local adapter cannot turn a marked example into real history.
    // An example adapter must deliberately mark its generated input as demo.
    if ((source.kind === "demo" && value.demo !== true) ||
        (source.kind !== "demo" && Object.hasOwn(value, "demo") && value.demo !== false)) {
      throw failure("invalid-provenance");
    }
    if (value.date !== requestedDate || !Array.isArray(value.intervals) || value.intervals.length > 100) throw failure("invalid-day");
    const intervals = value.intervals.map(row => {
      if (!record(row, rowKeys)) throw failure("invalid-day");
      return {start: row.start, end: row.end, kwh: row.kwh, quality: row.quality};
    });
    const day = {date: value.date, timeZone: value.timeZone, start: value.start, end: value.end,
      expectedIntervals: value.expectedIntervals, intervals, receivedIntervals: value.receivedIntervals,
      missingIntervals: value.missingIntervals, complete: value.complete};
    try {
      if (!root.EnergyDayAnalysis || typeof root.EnergyDayAnalysis.summarize !== "function") throw new Error();
      root.EnergyDayAnalysis.summarize(day);
    } catch (_) { throw failure("invalid-day"); }
    // Strip every metadata field. Provenance lives only in the outer envelope,
    // created by this registry from the chosen source, never copied from a row.
    day.intervals.sort((a, b) => a.start - b.start);
    return day;
  }

  function create(adapters = {}) {
    if (!adapters || typeof adapters !== "object" || Array.isArray(adapters)) throw failure("invalid-adapter");
    const installed = new Map();
    for (const id of Reflect.ownKeys(adapters)) {
      const source = definition(id);
      const descriptor = Object.getOwnPropertyDescriptor(adapters, id);
      if (!Object.hasOwn(descriptor, "value")) throw failure("invalid-adapter");
      const adapter = descriptor.value;
      const required = source.authorization === "required" ? adapterKeys : ["getDay", "listDates"];
      if (source.kind === "external" || !record(adapter, adapterKeys, required) ||
          typeof adapter.getDay !== "function" || typeof adapter.listDates !== "function" ||
          (Object.hasOwn(adapter, "isAuthorized") && typeof adapter.isAuthorized !== "function") ||
          (source.authorization === "required" && typeof adapter.isAuthorized !== "function")) {
        throw failure("invalid-adapter");
      }
      // Capture only read functions. Later mutations of the adapter cannot add a
      // write operation to this public interface. Backend authorization remains
      // mandatory; this browser-side boundary is not a security sandbox.
      installed.set(id, Object.freeze({getDay: adapter.getDay.bind(adapter), listDates: adapter.listDates.bind(adapter),
        isAuthorized: adapter.isAuthorized ? adapter.isAuthorized.bind(adapter) : null}));
    }

    function describe(id) {
      const source = definition(id);
      const available = installed.has(id);
      return Object.freeze({id: source.id, label: source.label, kind: source.kind,
        status: source.status, experimental: source.experimental, available,
        ...(source.url ? {url: source.url} : {}),
        capabilities: Object.freeze({network: source.network, canReadMeasurements: available,
          canWriteProvider: false, authorization: source.authorization})});
    }
    async function read(id, operation) {
      const source = definition(id);
      const adapter = installed.get(id);
      if (!adapter || source.kind === "external") throw failure("source-read-unavailable");
      try {
        if (source.authorization === "required" && await adapter.isAuthorized() !== true) throw failure("authorization-required");
        return await operation(adapter, source);
      } catch (error) {
        // Adapter errors can contain account names, endpoint URLs or secrets.
        // Only errors constructed here are safe to expose to presentation code.
        if (ownedErrors.has(error)) throw error;
        throw failure("source-unavailable");
      }
    }
    async function listDates(id) {
      return read(id, async adapter => {
        const values = await adapter.listDates();
        if (!Array.isArray(values) || values.length > 366 || Array.from(values).some(value => !validDate(value)) ||
            new Set(values).size !== values.length) throw failure("invalid-date-list");
        return values.slice().sort().reverse();
      });
    }
    async function getDay(id, date) {
      definition(id);
      if (!validDate(date)) throw failure("invalid-date");
      return read(id, async (adapter, source) => {
        const value = await adapter.getDay(date);
        if (value === null) return null; // No made-up empty day or zero consumption.
        let meterId = null, payload = value;
        if (source.kind === "provider") {
          if (!record(value, ["meterId", "day"]) || typeof value.meterId !== "string" ||
              !/^AT[0-9A-Z]{31}$/.test(value.meterId)) throw failure("invalid-provenance");
          meterId = value.meterId;
          payload = value.day;
        }
        const day = normalizeDay(payload, source, date);
        return {sourceId: source.id, kind: source.kind, experimental: source.experimental, meterId, day};
      });
    }
    return Object.freeze({listSources: () => Object.freeze(definitions.map(source => describe(source.id))),
      describe, listDates, getDay});
  }

  root.EnergySourceRegistry = Object.freeze({create});
})(globalThis);
