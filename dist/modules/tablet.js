(() => {
  "use strict";

  const quarter = 900000;
  const number = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const wattsFormat = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 0});
  const clock = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit", hourCycle: "h23"});
  const date = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", weekday: "long", day: "numeric", month: "long", year: "numeric"});
  const shortDate = new Intl.DateTimeFormat("de-AT", {timeZone: "Europe/Vienna", day: "numeric", month: "numeric", year: "numeric"});
  const statusText = {
    online: "Station verbunden", connecting: "Verbindung wird aufgebaut", "meter-offline": "Zähler antwortet nicht",
    unreachable: "Station nicht erreichbar", unpaired: "Keine Station gekoppelt", waiting: "Warten auf Zählerdaten"
  };

  function instant(value) {
    if (typeof value === "number") return value;
    return value instanceof Date ? value.getTime() : typeof value === "string" ? Date.parse(value) : NaN;
  }

  function currentPower(state, now) {
    const {live, connection, demo} = state;
    if ((!demo && connection !== "online") || !live || !Number.isFinite(live.watts) || live.watts < 0) return null;
    const age = now - instant(live.time);
    return age >= 0 && age <= 40000 ? live.watts : null;
  }

  function summarize(rows, now, selection) {
    const {dayKey, nextKey, slotsFor} = globalThis.EnergyReport;
    const key = nextKey(dayKey(now), selection === "yesterday" ? -1 : 0);
    const slots = slotsFor(key, new Map());
    const start = slots[0].time;
    for (const row of rows) {
      const index = (row.time - start) / quarter;
      if (Number.isInteger(index) && slots[index] && row.time + quarter <= now && Number.isFinite(row.kwh) && row.kwh >= 0) slots[index].kwh = row.kwh;
    }
    const recorded = slots.filter(slot => slot.kwh !== undefined);
    const due = slots.filter(slot => slot.time + quarter <= now).length;
    return {slots, recorded: recorded.length, due, total: recorded.reduce((sum, slot) => sum + slot.kwh, 0)};
  }

  function bars(summary) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 720 110");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const width = 720 / summary.slots.length;
    const peak = Math.max(0, ...summary.slots.map(slot => slot.kwh || 0));
    summary.slots.slice(0, summary.due).forEach(({kwh}, i) => {
      const missing = kwh === undefined;
      const height = missing ? 110 : Math.max(2, peak ? kwh / peak * 106 : 2);
      const rect = document.createElementNS(svg.namespaceURI, "rect");
      for (const [key, value] of Object.entries({x: i * width, y: 110 - height, width: width * .8, height, class: missing ? "tt-gap" : "tt-bar"})) rect.setAttribute(key, value);
      svg.append(rect);
    });
    return svg;
  }

  function wakeControl(button, status) {
    if (!navigator.wakeLock?.request) return () => {};
    button.hidden = false;
    let wanted = false;
    let pending = null;
    let held = null;
    function release() {
      pending = null;
      const previous = held;
      held = null;
      if (previous) void previous.release().catch(() => {});
    }
    async function acquire() {
      if (!wanted || document.hidden || pending || held) return;
      const request = {};
      pending = request;
      status.textContent = "Bildschirm wird wach gehalten, sobald das Gerät zustimmt.";
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (pending !== request) {
          await lock.release();
          return;
        }
        held = lock;
        status.textContent = "Der Bildschirm bleibt wach.";
        lock.addEventListener("release", () => {
          if (held !== lock) return;
          held = null;
          status.textContent = "Das Gerät hat das Wachhalten unterbrochen.";
        }, {once:true});
      } catch {
        if (pending !== request) return;
        wanted = false;
        button.setAttribute("aria-pressed", "false");
        status.textContent = "Das Gerät konnte den Bildschirm nicht wach halten. Versuche es erneut.";
      } finally {
        if (pending === request) pending = null;
      }
    }
    function visibility() {
      if (document.hidden) {
        release();
        if (wanted) status.textContent = "Wachhalten pausiert.";
      } else void acquire();
    }
    button.onclick = () => {
      wanted = !wanted;
      button.setAttribute("aria-pressed", String(wanted));
      if (wanted) void acquire();
      else {release(); status.textContent = "Wachhalten ausgeschaltet.";}
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      wanted = false;
      button.onclick = null;
      document.removeEventListener("visibilitychange", visibility);
      release();
    };
  }

  function mount(container, {onReport, onSetup} = {}) {
    const root = document.createElement("section");
    root.className = "tt-board";
    root.setAttribute("aria-label", "Verbrauchsanzeige");
    root.innerHTML = `
      <header class="tt-header"><div><h1>Stromverbrauch</h1><p data-tablet-date></p></div><strong data-tablet-demo hidden>Beispielanzeige</strong></header>
      <div class="tt-modes" role="group" aria-label="Messwerte anzeigen">
        <button type="button" data-tablet-mode="interval" aria-pressed="true">15-Minuten-Werte</button>
        <button type="button" data-tablet-mode="live" aria-pressed="false">Live-Werte</button>
      </div>
      <div class="tt-metrics">
        <section class="tt-now" data-tablet-live-panel hidden><h2>Netzbezug jetzt</h2><p class="tt-reading"><strong data-tablet-watts>–</strong> <span>Watt</span></p><p data-tablet-power-note></p></section>
        <section class="tt-total" data-tablet-energy-panel><h2 data-tablet-energy-title>Netzbezug heute</h2><p class="tt-reading"><strong data-tablet-energy>–</strong> <span>kWh</span></p><p data-tablet-coverage></p></section>
      </div>
      <section class="tt-history" data-tablet-history><div class="tt-history-head"><div><h2>Tagesverlauf</h2><p data-tablet-chart-date></p></div><div class="tt-days" role="group" aria-label="Angezeigter Tag"><button type="button" data-tablet-day="today">Heute</button><button type="button" data-tablet-day="yesterday">Gestern</button></div></div>
        <p data-tablet-scale></p><div data-tablet-chart></div><div data-tablet-axis aria-hidden="true"></div>
        <p class="tt-legend"><span data-tablet-period-label></span><span>Messwert fehlt</span></p>
      </section>
      <footer class="tt-footer"><div><strong data-tablet-status role="status"></strong><p data-tablet-last></p><span data-tablet-wake-status role="status"></span></div><nav aria-label="Verbrauchsanzeige"><button type="button" data-tablet-wake hidden aria-pressed="false">Bildschirm wach halten</button><button type="button" data-tablet-report>Bericht öffnen</button><button type="button" data-tablet-setup>Einrichtung</button></nav></footer>`;
    container.replaceChildren(root);
    const find = name => root.querySelector("[data-tablet-" + name + "]");
    const stopWake = wakeControl(find("wake"), find("wake-status"));
    const set = (name, value) => {const node = find(name); if (node.textContent !== value) node.textContent = value;};
    let mode = "interval", selection = "today", state = {}, previousRows, cachedKey, cachedDue, active = true;
    const modeButtons = root.querySelectorAll("[data-tablet-mode]");
    for (const btn of modeButtons) btn.onclick = () => {
      mode = btn.dataset.tabletMode;
      const live = mode === "live";
      find("live-panel").hidden = !live;
      find("energy-panel").hidden = live;
      find("history").hidden = live;
      for (const item of modeButtons) item.setAttribute("aria-pressed", String(item === btn));
      render();
    };
    function render() {
      if (!active) return;
      const now = state.now == null ? Date.now() : instant(state.now);
      const demo = Boolean(state.demo);
      root.classList.toggle("tt-example", demo);
      root.classList.toggle("tt-yesterday", selection === "yesterday");
      find("demo").hidden = !demo;
      set("setup", demo ? "Eigenen Haushalt verbinden" : "Verbindung einrichten");
      const power = currentPower(state, now);
      set("watts", power === null ? "–" : wattsFormat.format(power));
      set("power-note", power === null ? "Kein aktueller Leistungswert. Live-Werte brauchen eine verbundene Lesestation und ein frisches Signal vom Zähler." : (demo ? "Beispielwert um " : "Am Zähler gemessen um ") + clock.format(instant(state.live.time)));
      set("date", date.format(now));
      const connection = state.connection || "unpaired";
      set("status", demo ? "Beispieldaten" : statusText[connection] || "Verbindung unbekannt");
      find("status").dataset.connected = String(!demo && connection === "online");
      const seen = instant(state.lastSeen);
      set("last", Number.isFinite(seen) ? "Letzter Stand · " + shortDate.format(seen) + ", " + clock.format(seen) + " Uhr" : demo ? "Beispielwoche · Ortszeit Wien" : "Noch kein Stationskontakt");
      if (mode === "live") return;
      const cache = globalThis.EnergyReport.dayKey(now) + selection;
      const due = Math.floor(now / quarter);
      if (cache === cachedKey && due === cachedDue && state.rows === previousRows) return;
      cachedKey = cache; cachedDue = due; previousRows = state.rows;
      const summary = summarize(state.rows || [], now, selection);
      set("energy-title", "Netzbezug " + (selection === "today" ? "heute" : "gestern"));
      set("period-label", (selection === "today" ? "Heute" : "Vortag") + " · je Viertelstunde");
      set("energy", summary.recorded ? number.format(summary.total) : "–");
      const missing = summary.due - summary.recorded;
      set("coverage", !summary.recorded ? "Keine Viertelstundenwerte" : missing ? "Teilsumme · " + missing + (missing === 1 ? " Messwert fehlt" : " Messwerte fehlen") : summary.due === summary.slots.length ? "Ganzer Tag erfasst" : "Bis " + clock.format(summary.slots[summary.due - 1].time + quarter) + " Uhr erfasst");
      set("chart-date", date.format(summary.slots[0].time));
      set("scale", summary.recorded ? "Höchster Wert · " + number.format(Math.max(...summary.slots.map(s => s.kwh || 0))) + " kWh" : "Keine Messwerte für diesen Tag");
      for (const btn of root.querySelectorAll("[data-tablet-day]")) btn.setAttribute("aria-pressed", String(btn.dataset.tabletDay === selection));
      find("chart").replaceChildren(bars(summary));
      const axis = find("axis");
      axis.replaceChildren();
      for (const [i, slot] of summary.slots.entries()) {
        const hour = clock.format(slot.time);
        if (!["00:00", "06:00", "12:00", "18:00"].includes(hour)) continue;
        const label = document.createElement("span");
        label.textContent = hour;
        label.style.left = (100 * i / summary.slots.length) + "%";
        axis.append(label);
      }
      const end = document.createElement("span"); end.textContent = "24:00"; axis.append(end);
    }
    for (const btn of root.querySelectorAll("[data-tablet-day]")) btn.onclick = () => {selection = btn.dataset.tabletDay; render();};
    find("report").onclick = () => onReport?.();
    find("setup").onclick = () => onSetup?.();
    render();
    const timer = setInterval(render, 1000);
    return {update(next) {state = next; render();}, destroy() {active = false; stopWake(); clearInterval(timer); root.remove();}};
  }

  globalThis.EnergyTablet = {mount, currentPower, summarize};
  if (typeof module !== "undefined" && module.exports) module.exports.wakeControl = wakeControl;
})();
