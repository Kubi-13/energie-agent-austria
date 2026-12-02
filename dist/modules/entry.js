// Manual readings belong to Europe/Vienna, even when the phone uses another zone.
(() => {
  "use strict";
  const data = typeof module !== "undefined" && module.exports ? require("./data.js") : globalThis.EnergyData;
  const intervalMs = 15 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  let groups = 0;

  function localMinute(time) {
    const parts = Object.fromEntries(clock.formatToParts(time).map(part => [part.type, part.value]));
    return parts.year + "-" + parts.month + "-" + parts.day + "T" + parts.hour + ":" + parts.minute;
  }

  function possibleTimes(date, time) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(time)) {
      throw new Error("Wähle ein Datum und einen Intervallbeginn zur Minute 00, 15, 30 oder 45.");
    }
    const wall = date + "T" + time;
    const naive = Date.parse(wall + ":00Z");
    if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0, 16) !== wall) {
      throw new Error("Bitte das Datum prüfen.");
    }
    // Both sides of a clock change may use different offsets. Only keep instants
    // that round-trip to the exact wall time entered by the user.
    const offsets = [-36, 36].map(hours => {
      const sample = naive + hours * hourMs;
      return Date.parse(localMinute(sample) + ":00Z") - sample;
    });
    const candidates = Array.from(new Set(offsets), offset => naive - offset)
      .filter(candidate => localMinute(candidate) === wall).sort((a, b) => a - b);
    if (!candidates.length) throw new Error("Diese Uhrzeit entfällt bei der Zeitumstellung in Österreich. Bitte einen anderen Beginn wählen.");
    return candidates;
  }

  function readingFor(date, time, occurrence, rawKwh) {
    const candidates = possibleTimes(date, time);
    if (candidates.length > 1 && !["first", "second"].includes(occurrence)) {
      throw new Error("Diese Uhrzeit kommt zweimal vor. Wähle Sommerzeit oder Winterzeit.");
    }
    const instant = candidates.length > 1 && occurrence === "second" ? candidates[1] : candidates[0];
    const amount = rawKwh.trim();
    if (!/^\d+(?:[.,]\d+)?$/.test(amount)) throw new Error("Bitte den Netzbezug in kWh eingeben, etwa 0,35.");
    try {
      return data.parseCSV("zeitpunkt;kwh\n" + new Date(instant).toISOString() + ";" + amount)[0];
    } catch {
      throw new Error("Bitte die eingegebene Menge in kWh prüfen.");
    }
  }

  function mount(container, onRows) {
    const dom = container.ownerDocument;
    const group = dom.createElement("div");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Messwert eingeben");
    const prefix = "single-reading-" + (++groups) + "-";
    function field(parent, key, labelText, element) {
      const label = dom.createElement("label");
      label.className = "field";
      element.id = prefix + key;
      label.htmlFor = element.id;
      label.textContent = labelText;
      parent.append(label, element);
      return element;
    }
    const date = field(group, "date", "Datum", dom.createElement("input"));
    date.type = "date";
    const time = field(group, "time", "Beginn der Viertelstunde (Ortszeit Wien)", dom.createElement("input"));
    time.type = "time";
    time.step = "900";
    const repeated = dom.createElement("div");
    group.append(repeated);
    const occurrence = field(repeated, "occurrence", "Welcher Zeitpunkt ist gemeint?", dom.createElement("select"));
    for (const [value, label] of [["", "Bitte auswählen"], ["first", "Erstes Mal · Sommerzeit"], ["second", "Zweites Mal · Winterzeit"]]) {
      const option = dom.createElement("option");
      option.value = value;
      option.textContent = label;
      occurrence.append(option);
    }
    const amount = field(group, "kwh", "Netzbezug in diesen 15 Minuten (kWh)", dom.createElement("input"));
    amount.type = "text";
    amount.inputMode = "decimal";
    amount.placeholder = "z. B. 0,35";
    amount.maxLength = 24;
    const actions = dom.createElement("div");
    actions.className = "actions";
    const add = dom.createElement("button");
    add.type = "button";
    add.className = "secondary";
    add.textContent = "Messwert hinzufügen";
    actions.append(add);
    const message = dom.createElement("p");
    message.className = "hint";
    message.setAttribute("role", "status");
    group.append(actions, message);
    container.replaceChildren(group);

    function updateClock() {
      repeated.hidden = true;
      occurrence.value = "";
      message.textContent = "";
      if (!date.value || !time.value) return;
      try {
        repeated.hidden = possibleTimes(date.value, time.value).length < 2;
      } catch (error) {
        message.textContent = error.message;
      }
    }
    function setInstant(instant) {
      [date.value, time.value] = localMinute(instant).split("T");
      updateClock();
    }
    date.addEventListener("input", updateClock);
    time.addEventListener("input", updateClock);
    setInstant(Math.floor(Date.now() / intervalMs) * intervalMs - intervalMs);

    function save() {
      try {
        const row = readingFor(date.value, time.value, occurrence.value, amount.value);
        onRows([row]);
        const label = time.value;
        setInstant(row.time + intervalMs);
        amount.value = "";
        message.textContent = "Messwert für " + label + " Uhr übernommen. Die nächste Viertelstunde ist eingestellt.";
      } catch (error) {
        message.textContent = error.message;
      }
    }
    add.addEventListener("click", save);
    amount.addEventListener("keydown", event => {
      if (event.key === "Enter") { event.preventDefault(); save(); }
    });
  }

  globalThis.EnergyEntry = Object.freeze({ mount });
  if (typeof module !== "undefined" && module.exports) module.exports = { mount, possibleTimes, readingFor };
})();
