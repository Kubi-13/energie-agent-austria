(() => {
  "use strict";
  const dayFormat = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", dateStyle: "full" });
  const timeFormat = new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const numberFormat = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 3 });
  const element = id => document.getElementById(id);

  function drawChart(slots) {
    const svg = element("demo-chart");
    const left = 43, right = 630, top = 14, bottom = 179;
    const peak = Math.max(...slots.map(slot => slot.kwh));
    const ceiling = Math.ceil(peak * 10) / 10;
    const width = (right - left) / slots.length;
    function append(tag, attributes, label) {
      const item = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
      if (label !== undefined) item.textContent = label;
      svg.append(item);
      return item;
    }
    for (let tick = 0; tick <= 2; tick++) {
      const y = bottom - (bottom - top) * tick / 2;
      append("line", { x1: left, x2: right, y1: y, y2: y });
      append("text", { x: left - 6, y: y + 5, "text-anchor": "end" }, numberFormat.format(ceiling * tick / 2));
    }
    slots.forEach((slot, index) => {
      const height = slot.kwh / ceiling * (bottom - top);
      const bar = append("rect", { x: left + index * width, y: bottom - height, width: width - 1, height });
      const tip = document.createElementNS("http://www.w3.org/2000/svg", "title");
      tip.textContent = timeFormat.format(slot.start) + " Uhr · " + numberFormat.format(slot.kwh) + " kWh";
      bar.append(tip);
    });
    for (let tick = 0; tick <= 4; tick++) {
      const label = tick === 4 ? "24:00" : timeFormat.format(slots[slots.length * tick / 4].start);
      const anchor = tick === 0 ? "start" : tick === 4 ? "end" : "middle";
      append("text", { x: left + (right - left) * tick / 4, y: 205, "text-anchor": anchor }, label);
    }
  }

  function showExample() {
    // Both generator inputs are fixed. The preview always compares the same two sample weekdays.
    const day = EnergyDayAnalysis.example(Date.UTC(2026, 11, 2, 12));
    const referenceDay = EnergyDayAnalysis.example(Date.UTC(2026, 10, 25, 12));
    const summary = EnergyAgentPort.local(day, { referenceDay });
    element("demo-day").textContent = dayFormat.format(day.start);
    element("demo-total").textContent = numberFormat.format(summary.totalKwh) + " kWh";
    drawChart(summary.slots);
    for (const hint of summary.insights) {
      const item = document.createElement("li");
      const heading = document.createElement("h3");
      const text = document.createElement("p");
      heading.textContent = hint.title;
      text.textContent = hint.text;
      item.append(heading, text);
      element("demo-tips").append(item);
    }
    for (const slot of summary.slots) {
      const row = document.createElement("tr");
      const time = document.createElement("th");
      time.scope = "row";
      time.textContent = timeFormat.format(slot.start);
      const amount = document.createElement("td");
      amount.textContent = numberFormat.format(slot.kwh);
      row.append(time, amount);
      element("demo-rows").append(row);
    }
    element("demo-results").hidden = false;
    element("demo-status").hidden = true;
  }

  try {
    showExample();
  } catch {
    element("demo-status").textContent = "Die Beispielansicht konnte nicht geladen werden. Öffne sie erneut über das Startmenü.";
  }
})();
