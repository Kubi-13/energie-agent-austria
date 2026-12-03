/* Short operator directory compiled from each operator's own public information.
   Region and model references are documented in docs/BETREIBERVERZEICHNIS.md. */
(() => {
  "use strict";
  const entries = [
    {
      id: "wienernetze",
      label: "Wiener Netze",
      sourceUrl: "https://www.wienernetze.at/de/smart-meter-bedienung"
    },
    {
      id: "netz-noe",
      label: "Netz Niederösterreich",
      sourceUrl: "https://netz-noe.at/services/smart-meter-portal"
    },
    {
      id: "evk",
      label: "Energieversorgung Kleinwalsertal",
      sourceUrl: "https://www.evk.at/unternehmen/versorgungsgebiet/"
    }
  ];
  globalThis.EnergyOperatorDirectory = Object.freeze({
    checkedAt: "2026-12-03",
    complete: false,
    entries: Object.freeze(entries.map(entry => Object.freeze(entry)))
  });
})();
