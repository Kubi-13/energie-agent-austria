/* Offline rehearsal for the native apps. The two public sample keys have no value outside this module. */
(() => {
  "use strict";
  const sampleKeys = Object.freeze({meter: "BEISPIEL-ZAEHLER", agent: "BEISPIEL-AGENT"});
  const numbers = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 2});

  function create({runtime = "windows-demo", now = Date.now, testKey = sampleKeys.meter} = {}) {
    if (testKey !== sampleKeys.meter || !["android", "windows-demo"].includes(runtime)) {
      throw new Error("Für den Beispielabruf wird der Zähler-Testschlüssel benötigt.");
    }
    async function readYesterday() {
      // Capture a single Vienna calendar day even if a refresh crosses midnight.
      const {day, referenceDay} = EnergyDayAnalysis.examplePair(now());
      const samples = new Map([[day.date, day], [referenceDay.date, referenceDay]]);
      const reader = {
        listDates: async () => [...samples.keys()],
        getDay: async date => samples.get(date) ?? null
      };
      const registry = EnergySourceRegistry.create({example: reader}, {runtime});
      async function sample(date) {
        const receipt = await registry.getDay("example", date);
        // The registry puts provenance on the receipt. The local agent also needs it on the day.
        if (receipt?.kind !== "demo") throw new Error("Dieser Beispieltag fehlt.");
        return {...receipt.day, demo: true};
      }
      const [current, previous] = await Promise.all([sample(day.date), sample(referenceDay.date)]);
      return {day: current, referenceDay: previous};
    }
    return Object.freeze({readYesterday});
  }

  function createTestAgent({testKey = sampleKeys.agent} = {}) {
    if (testKey !== sampleKeys.agent) throw new Error("Für den Zusatzagenten wird der Agenten-Testschlüssel benötigt.");
    // Exercise the same consent check and limited payload used by the external agent port, entirely in memory.
    const port = EnergyAgentPort.createExternal(async summary => {
      const text = summary.totalKwh === null
        ? "Die Tageszusammenfassung enthält noch keine Verbrauchswerte."
        : "Die Tageszusammenfassung enthält " + summary.receivedIntervals + " von " + summary.expectedIntervals
          + " Viertelstunden und insgesamt " + numbers.format(summary.totalKwh) + " kWh.";
      return {insights: [{title: "Beispielauswertung des Zusatzagenten", text}]};
    });
    async function analyze(day, options) {
      if (day?.demo !== true) throw new Error("Der Zusatzagent im Beispiel benötigt einen Beispieltag.");
      return port.analyze(day, options);
    }
    return Object.freeze({analyze});
  }

  function createDailyRead(options = {}) {
    const allowed = ["runtime", "now", "testKey", "maxCatchUpDays"];
    if (!options || typeof options !== "object" || Array.isArray(options)) throw new Error("Die lokale Abrufübung ist nicht richtig eingerichtet.");
    const descriptors = Object.getOwnPropertyDescriptors(options), config = Object.create(null);
    for (const key of Reflect.ownKeys(descriptors)) {
      if (!allowed.includes(key) || !Object.hasOwn(descriptors[key], "value")) throw new Error("Die lokale Abrufübung ist nicht richtig eingerichtet.");
      config[key] = descriptors[key].value;
    }
    const {runtime = "android", now = Date.now, testKey = sampleKeys.meter, maxCatchUpDays = 7} = config;
    // Validate the same public example identity as the ordinary native demo.
    // Construction never starts a read or grants access to a household.
    create({runtime, now, testKey});
    if (typeof globalThis.EnergyDailyRead?.create !== "function") throw new Error("Die lokale Abrufübung ist nicht verfügbar.");
    const days = new Map();
    function prune() {
      const current = now();
      for (const date of days.keys()) {
        const age = EnergyDayAnalysis.daysAgo(date, current);
        if (age < 1 || age > maxCatchUpDays) days.delete(date);
      }
    }
    const coordinator = EnergyDailyRead.create({clock: now, maxCatchUpDays,
      async readDay(date, {signal}) {
        if (signal.aborted) return null;
        const day = EnergyDayAnalysis.exampleForDate(date);
        const registry = EnergySourceRegistry.create({example: {
          listDates: async () => [date],
          getDay: async requested => requested === date ? day : null
        }}, {runtime});
        const receipt = await registry.getDay("example", date);
        if (receipt?.kind !== "demo") throw new Error("Der Beispieltag ist nicht verfügbar.");
        return {...receipt.day, demo: true};
      },
      onDay(day, {signal}) {
        if (signal.aborted) return;
        prune();
        days.set(day.date, day);
      }
    });
    return Object.freeze({
      start(options) {const state = coordinator.start(options);days.clear();return state;},
      tick: options => coordinator.tick(options),
      snapshot: () => coordinator.snapshot(),
      stop() {const state = coordinator.stop();days.clear();return state;},
      history() {prune();return [...days.values()].sort((a,b) => a.date.localeCompare(b.date)).map(day => JSON.parse(JSON.stringify(day)));}
    });
  }

  globalThis.EnergyWienerNetzeDemo = Object.freeze({create, createTestAgent, createDailyRead});
})();
