/* A fictional household's demand and rooftop generation, sampled on a 24-hour demo clock. */
(() => {
  "use strict";
  const viennaClock = new Intl.DateTimeFormat("de-AT", {
    timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });

  function sample(index = 48) {
    if (!Number.isInteger(index) || index < 0 || index >= 96) {
      throw new RangeError("Die Beispielzeit muss in diesem Tag liegen.");
    }
    const hour = index / 4;
    const time = String(Math.floor(hour)).padStart(2, "0") + ":" + String((index % 4) * 15).padStart(2, "0");
    const cooking = (hour >= 7 && hour < 8) || (hour >= 12 && hour < 13) || (hour >= 18 && hour < 19);
    const consumptionW = 170 + (index % 3) * 15 + (cooking ? 650 : 0);
    const daylight = hour > 7 && hour < 17 ? Math.sin(Math.PI * (hour - 7) / 10) : 0;
    return {time, consumptionW, productionW: Math.round(2150 * daylight)};
  }

  function historyByTime(slots) {
    // The sample clock has no UTC offset. A repeated local quarter has no unique comparison.
    const readings = new Map();
    for (const slot of slots) {
      const time = viennaClock.format(slot.start);
      const measured = slot.quality === "measured" && Number.isFinite(slot.kwh) && slot.kwh >= 0;
      readings.set(time, !readings.has(time) && measured ? slot.kwh : null);
    }
    return readings;
  }

  function simulateShift(shiftToSun) {
    const slots = Array.from({length: 96}, (_, index) => {
      const base = sample(index);
      // Move the fictional one-hour load from 18:00 to 13:00, keeping its energy constant.
      const difference = !shiftToSun ? 0 : index >= 72 && index < 76 ? -650 : index >= 52 && index < 56 ? 650 : 0;
      const consumptionW = base.consumptionW + difference;
      return {...base, consumptionW, gridW: Math.max(0, consumptionW - base.productionW)};
    });
    const gridKwh = slots.reduce((total, point) => total + point.gridW, 0) / 4000;
    return {slots, gridKwh};
  }

  function modelHouse(withBattery) {
    const capacityWh = withBattery ? 4800 : 0;
    const reserveWh = capacityWh / 10;
    const quarterHours = 0.25;
    const efficiency = 0.95;
    let remainingWh = reserveWh;
    return Object.freeze(Array.from({length: 96}, (_, index) => {
      const base = sample(index);
      const directW = Math.min(base.productionW, base.consumptionW);
      const surplusW = base.productionW - directW;
      const shortfallW = base.consumptionW - directW;
      const chargeW = Math.min(surplusW, 1000, Math.floor(Math.max(0, capacityWh - remainingWh) / (quarterHours * efficiency)));
      const dischargeW = Math.min(shortfallW, 900, Math.floor(Math.max(0, remainingWh - reserveWh) * efficiency / quarterHours));
      const batteryWh = remainingWh;
      remainingWh += quarterHours * (chargeW * efficiency - dischargeW / efficiency);
      return Object.freeze({...base, directW, chargeW, dischargeW, batteryWh, batteryEndWh: remainingWh, capacityWh,
        gridImportW: shortfallW - dischargeW, gridExportW: surplusW - chargeW});
    }));
  }

  const withStorage = modelHouse(true);
  const withoutStorage = modelHouse(false);
  function flow(index, withBattery = true) {
    if (!Number.isInteger(index) || index < 0 || index >= 96) throw new RangeError("Die Beispielzeit muss in diesem Tag liegen.");
    return (withBattery ? withStorage : withoutStorage)[index];
  }

  globalThis.EnergieFlowDemo = Object.freeze({sample, historyByTime, simulateShift, flow});
})();
