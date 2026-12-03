/* Read-only data-source boundary. No transport, storage, credentials or DOM. */
(function (root) {
  "use strict";

  const definitions = Object.freeze([
    Object.freeze({id: "local.history", label: "Gespeicherte Messwerte", kind: "local", network: false,
      authorization: "none", status: "local", experimental: false}),
    Object.freeze({id: "example", label: "Beispiel ansehen", kind: "demo", network: false,
      authorization: "none", status: "demo", experimental: false}),
    Object.freeze({id: "wienernetze.experimentalapi", label: "Wiener Netze – API vorbereiten", kind: "provider", network: true,
      authorization: "required", status: "setup-required", experimental: true,
      providerMeta: Object.freeze({operatorId: "wienernetze", adapterContractVersion: 1, providerApiVersion: null,
        measurementModel: "electricity-import-day.v1", intervalMinutes: 15, delivery: "previous-day-delayed",
        supportedRuntimes: Object.freeze(["browser"]), testStatus: "synthetic"})}),
    Object.freeze({id: "wienernetze.privateportal", label: "Wiener Netze – privater Portaltest", kind: "provider", network: true,
      authorization: "required", status: "confirmation-required", experimental: true,
      providerMeta: Object.freeze({operatorId: "wienernetze", adapterContractVersion: 1, providerApiVersion: null,
        measurementModel: "electricity-import-day.v1", intervalMinutes: 15, delivery: "previous-day-delayed",
        supportedRuntimes: Object.freeze(["windows-private"]), testStatus: "synthetic"})}),
    Object.freeze({id: "wienernetze.portal", label: "Wiener-Netze-Portal öffnen", kind: "external", network: true,
      authorization: "unavailable", status: "external-only", experimental: false,
      url: "https://smartmeter-web.wienernetze.at/"})
  ]);
  const byId = new Map(definitions.map(value => [value.id, value]));
  const runtimes = Object.freeze(["browser", "android", "windows-private"]);
  const adapterKeys = ["getDay", "listDates", "isAuthorized"];
  const dayKeys = ["date", "timeZone", "start", "end", "expectedIntervals", "intervals", "receivedIntervals", "missingIntervals", "complete", "demo"];
  const rowKeys = ["start", "end", "kwh", "quality"];
  const messages = Object.freeze({
    "unknown-source": "Diese Datenquelle ist nicht vorgesehen.",
    "invalid-adapter": "Diese Datenquelle ist noch nicht richtig eingerichtet.",
    "request-cancelled": "Die Abfrage wurde nach einer Änderung der Freigabe verworfen.",
    "source-read-unavailable": "Diese Quelle kann keine Messwerte an die App übergeben.",
    "source-unavailable": "Die Datenquelle ist gerade nicht erreichbar.",
    "authorization-required": "Für diesen Zugriff fehlt noch die Freigabe der Datenquelle.",
    "invalid-date": "Bitte einen gültigen Verbrauchstag auswählen.",
    "invalid-date-list": "Die verfügbaren Verbrauchstage sind nicht verlässlich lesbar.",
    "invalid-day": "Die Tageswerte sind nicht verlässlich lesbar.",
    "invalid-provenance": "Beispieldaten und persönliche Messwerte müssen getrennt bleiben."
  });
  const ownedErrors = new WeakMap();
  function failure(code) {
    const error = new Error(messages[code]);
    error.code = code;
    ownedErrors.set(error, code);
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
  // Static persistence policy, independent of installed adapters, active grants or
  // runtime availability. A retained source ID is provenance, never authorization.
  function providerDefinition(id) {
    const source = definition(id);
    if (source.kind !== "provider") throw failure("source-read-unavailable");
    return source;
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

  function create(adapters = {}, options = {}) {
    if (!adapters || typeof adapters !== "object" || Array.isArray(adapters)) throw failure("invalid-adapter");
    if (!record(options, ["runtime"], [])) throw failure("invalid-adapter");
    if (!Object.hasOwn(options, "runtime") && "runtime" in options) throw failure("invalid-adapter");
    const runtime = Object.hasOwn(options, "runtime") ? options.runtime : "browser";
    if (!runtimes.includes(runtime)) throw failure("invalid-adapter");
    const installed = new Map();
    let generation = 0;
    const sourceGenerations = new Map();
    for (const id of Reflect.ownKeys(adapters)) {
      const source = definition(id);
      const descriptor = Object.getOwnPropertyDescriptor(adapters, id);
      if (!Object.hasOwn(descriptor, "value")) throw failure("invalid-adapter");
      const adapter = descriptor.value;
      const required = source.authorization === "required" ? adapterKeys : ["getDay", "listDates"];
      if (source.kind === "external" || (source.kind === "provider" && !source.providerMeta.supportedRuntimes.includes(runtime)) ||
          !record(adapter, adapterKeys, required) ||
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
        ...(source.providerMeta ? {providerMeta: source.providerMeta} : {}),
        ...(source.url ? {url: source.url} : {}),
        capabilities: Object.freeze({network: source.network, canReadMeasurements: available,
          canWriteProvider: false, authorization: source.authorization})});
    }
    async function read(id, operation) {
      const source = definition(id);
      const adapter = installed.get(id);
      if (!adapter || source.kind === "external") throw failure("source-read-unavailable");
      const currentGeneration = generation, sourceGeneration = sourceGenerations.get(id) || 0;
      function current() {
        if (generation !== currentGeneration || (sourceGenerations.get(id) || 0) !== sourceGeneration) throw failure("request-cancelled");
      }
      try {
        current();
        if (source.authorization === "required") {
          const authorized = await adapter.isAuthorized();
          current();
          if (authorized !== true) throw failure("authorization-required");
        }
        current();
        const result = await operation(adapter, source, current);
        current();
        if (source.authorization === "required") {
          const authorized = await adapter.isAuthorized();
          current();
          if (authorized !== true) throw failure("authorization-required");
        }
        current();
        return result;
      } catch (error) {
        current();
        // Adapter errors can contain account names, endpoint URLs or secrets.
        // Keep the original internal code private: an adapter may have caught and
        // changed an earlier registry Error. Never forward that mutable object.
        if (ownedErrors.has(error)) throw failure(ownedErrors.get(error));
        throw failure("source-unavailable");
      }
    }
    async function listDates(id) {
      return read(id, async (adapter, source, current) => {
        current();
        const values = await adapter.listDates();
        current();
        if (!Array.isArray(values) || values.length > 366 || Array.from(values).some(value => !validDate(value)) ||
            new Set(values).size !== values.length) throw failure("invalid-date-list");
        return values.slice().sort().reverse();
      });
    }
    async function getDay(id, date) {
      definition(id);
      if (!validDate(date)) throw failure("invalid-date");
      return read(id, async (adapter, source, current) => {
        current();
        const value = await adapter.getDay(date);
        current();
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
    function invalidatePending(id) {
      if (id === undefined) { generation++; return; }
      definition(id);
      sourceGenerations.set(id, (sourceGenerations.get(id) || 0) + 1);
    }
    return Object.freeze({listSources: () => Object.freeze(definitions.map(source => describe(source.id))),
      describe, listDates, getDay, invalidatePending});
  }

  root.EnergySourceRegistry = Object.freeze({create, providerDefinition});
})(globalThis);
