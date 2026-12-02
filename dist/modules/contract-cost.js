(() => {
  "use strict";

  const quarter = 15 * 60 * 1000;
  const day = 24 * 60 * 60 * 1000;
  const viennaDay = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit"
  });

  function isoDay(text) {
    if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const time = Date.parse(text + "T00:00:00Z");
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === text;
  }

  function schedule(contracts, meter) {
    return contracts.filter(contract =>
      contract && (!contract.meter || contract.meter === meter) &&
      isoDay(contract.validFrom) &&
      (!contract.validUntil || (isoDay(contract.validUntil) && contract.validUntil >= contract.validFrom))
    ).sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  }

  // Find the first measured quarter of this day, or the first after its end.
  // Local midnight may have a different UTC offset at each boundary.
  function boundary(key, after) {
    const utc = Date.parse(key + "T00:00:00Z") + (after ? day : 0);
    let low = utc / quarter - 48;
    let high = utc / quarter + 48;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      const onDate = viennaDay.format(mid * quarter) === key;
      if (onDate === after) low = mid;
      else high = mid;
    }
    return high * quarter;
  }

  function estimate(rows, contracts) {
    if (!contracts.length) return {cost: null, covered: 0};
    const periods = contracts.map(contract => ({
      start: boundary(contract.validFrom, false),
      end: contract.validUntil ? boundary(contract.validUntil, true) : Infinity,
      price: contract.priceCt
    }));
    let cents = 0;
    let covered = 0;
    for (const {time, kwh} of rows) {
      if (!Number.isSafeInteger(time) || time % quarter !== 0 || !Number.isFinite(kwh) || kwh < 0) continue;
      let low = 0;
      let high = periods.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (periods[mid].start <= time) low = mid + 1;
        else high = mid;
      }
      const period = periods[low - 1];
      if (period && time < period.end && Number.isFinite(period.price) && period.price >= 0) {
        cents += kwh * period.price;
        covered++;
      }
    }
    return {cost: covered ? cents / 100 : null, covered};
  }

  const api = Object.freeze({schedule, estimate});
  globalThis.EnergyContractCost = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
