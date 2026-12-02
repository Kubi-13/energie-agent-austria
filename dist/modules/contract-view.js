(() => {
  "use strict";

  function add(parent, tag, content, className) {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }

  function button(parent, label, action, primary = false) {
    const node = add(parent, "button", label, primary ? "primary" : "secondary");
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }

  function open({ records, meter = "", remember = false, demo = false, onSave, onRemove, onClose }) {
    if (document.getElementById("energy-contract-dialog")) return;
    const opener = document.activeElement;
    const dialog = add(document.body, "dialog");
    dialog.id = "energy-contract-dialog";
    dialog.setAttribute("aria-labelledby", "contract-heading");
    let dirty = false;
    let generation = 0;
    let stopWorker;
    let pendingMeter = false;
    let importedMeter = "";
    let selected = null;
    const api = globalThis.EnergyContract;
    const title = add(dialog, "h2");
    title.id = "contract-heading";
    title.tabIndex = -1;
    const body = add(dialog, "div");
    const error = add(dialog, "p", "", "error");
    error.setAttribute("role", "alert");
    const footer = add(dialog, "div", undefined, "actions");
    const closeButton = button(footer, "Schließen", requestClose);
    const urls = new Set();

    function stopRead() {
      generation++;
      if (stopWorker) stopWorker();
    }
    function reset(heading) {
      stopRead();
      title.textContent = heading;
      body.replaceChildren();
      error.textContent = "";
      dirty = pendingMeter = false;
      importedMeter = "";
      selected = null;
      dialog.scrollTop = 0;
      title.focus();
    }
    function canDiscard() {
      return !dirty || window.confirm("Ungespeicherte Eingaben verwerfen?");
    }
    function requestClose() {
      if (!canDiscard()) return false;
      dialog.close();
      return true;
    }
    // Let the hash router request dismissal through the same draft guard.
    dialog.requestContractClose = requestClose;
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      requestClose();
    });
    dialog.addEventListener("close", () => {
      stopRead();
      for (const url of urls) URL.revokeObjectURL(url);
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      onClose?.();
    }, { once: true });

    function exportRecord(record) {
      const url = URL.createObjectURL(new Blob([api.serialize(record)], { type: "application/json" }));
      urls.add(url);
      const link = add(dialog, "a");
      link.download = "stromvertrag.json";
      link.href = url;
      link.click();
      link.remove();
      setTimeout(() => { if (urls.delete(url)) URL.revokeObjectURL(url); }, 1000);
    }

    function pdfText(buffer) {
      return new Promise((resolve, reject) => {
        const worker = new Worker(new URL("modules/contract-pdf.js", document.baseURI));
        const finish = (text, problem) => {
          clearTimeout(timer);
          worker.terminate();
          stopWorker = null;
          if (problem) reject(new Error(problem));
          else resolve(text);
        };
        const timer = setTimeout(() => finish(null, "Das Lesen der PDF dauert zu lange. Bitte füge den Vertragstext ein."), 8000);
        stopWorker = () => finish(null, "Einlesen beendet.");
        worker.onmessage = ({ data }) => {
          if (typeof data?.text === "string" && data.text.trim()) finish(data.text);
          else finish(null, data?.error || "Kein Vertragstext gefunden. Du kannst die Daten per Hand eingeben.");
        };
        worker.onerror = () => finish(null, "Die PDF konnte nicht gelesen werden. Bitte füge den Vertragstext ein.");
        try { worker.postMessage(buffer, [buffer]); }
        catch (problem) { finish(null, problem.message); }
      });
    }

    function overview() {
      reset("Meine Stromverträge");
      closeButton.textContent = "Schließen";
      const actions = add(body, "div", undefined, "actions");
      button(actions, "Vertrag importieren", importPage, true);
      button(actions, "Von Hand eingeben", () => editor({ meter }));
      button(actions, "Beispieltext ausprobieren", () => {
        try {
          const sample = ["Anbieter: Musterstrom (fiktiv)", "Tarif: Beispiel Fix", "Vertragsnummer: BEISPIEL-01", "Gültig ab: 01.01.2026", "Arbeitspreis brutto: 18,50 ct/kWh"].join("\n");
          const parsed = api.parseText(sample);
          editor(parsed.record, null, ["Fiktives Beispiel. Ersetze die Beispieldaten durch die Angaben deines Vertrags.", ...parsed.warnings], true, sample);
        } catch (problem) { error.textContent = problem.message; }
      });
      const list = add(body, "section");
      add(list, "h3", "Gespeicherte Verträge");
      if (!records.length) add(list, "p", "Es ist noch kein Vertrag gespeichert.");
      records.forEach((record, index) => {
        const item = add(list, "article", undefined, "contract-row");
        add(item, "h4", [record.supplier, record.tariff].filter(Boolean).join(" · ") || "Vertrag " + (index + 1));
        if (record.contractNumber) add(item, "p", "Vertragsnummer " + record.contractNumber);
        if (record.validFrom) add(item, "p", "Gültig ab " + record.validFrom.split("-").reverse().join("."));
        const buttons = add(item, "div", undefined, "actions");
        button(buttons, "Bearbeiten", () => editor(record, index));
        button(buttons, "JSON herunterladen", () => {
          try { exportRecord(record); }
          catch (problem) { error.textContent = problem.message; }
        });
        button(buttons, "Entfernen", () => {
          if (!window.confirm("Diesen Vertrag aus den gespeicherten Verträgen entfernen?")) return;
          try { onRemove(index); dialog.close(); }
          catch (problem) { error.textContent = problem.message; }
        });
      });
    }

    function importPage() {
      reset("Vertrag importieren");
      add(body, "p", "Wähle eine lokale Datei oder füge den Vertragstext ein. Danach kannst du alle erkannten Angaben prüfen.");
      const label = add(body, "label", "Datei auswählen", "field");
      const file = add(body, "input");
      file.id = label.htmlFor = "contract-file";
      file.type = "file";
      file.accept = ".pdf,.txt,.json";
      add(body, "p", "PDF mit auswählbarem Text (bis 8 MiB), UTF-8-Textdatei oder exportierter JSON-Vertrag (bis 1 MiB).", "hint");
      const textLabel = add(body, "label", "Vertragstext einfügen", "field");
      const paste = add(body, "textarea");
      paste.id = textLabel.htmlFor = "contract-paste";
      paste.maxLength = 1024 * 1024;
      const status = add(body, "p", "", "status");
      status.setAttribute("role", "status");
      paste.addEventListener("input", () => { stopRead(); dirty = true; status.textContent = ""; });
      const actions = add(body, "div", undefined, "actions");
      button(actions, "Text prüfen", () => {
        stopRead();
        status.textContent = "";
        try {
          if (!paste.value.trim()) throw new Error("Füge zuerst deinen Vertragstext ein.");
          const parsed = api.parseText(paste.value);
          editor(parsed.record, null, parsed.warnings, true, paste.value);
        } catch (problem) { error.textContent = problem.message; }
      }, true);
      button(actions, "Zurück", () => { if (canDiscard()) overview(); });
      file.addEventListener("change", async () => {
        stopRead();
        const token = generation;
        const chosen = file.files[0];
        if (!chosen) return;
        error.textContent = "";
        status.textContent = "Datei wird gelesen …";
        try {
          const ext = chosen.name.split(".").pop().toLowerCase();
          if (!["pdf", "txt", "json"].includes(ext)) throw new Error("Bitte wähle eine PDF-, TXT- oder JSON-Datei.");
          if (!chosen.size || chosen.size > (ext === "pdf" ? 8 : 1) * 1024 * 1024) throw new Error("Die Datei ist leer oder zu groß.");
          const buffer = await chosen.arrayBuffer();
          if (generation !== token) return;
          let content;
          if (ext === "pdf") content = await pdfText(buffer);
          else {
            try { content = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
            catch { throw new Error("Bitte speichere die Textdatei mit der Zeichenkodierung UTF-8."); }
          }
          if (generation !== token) return;
          if (content.length > 1024 * 1024) throw new Error("Der Vertragstext ist zu lang. Füge nur die Seite mit den Vertragsdaten ein.");
          const parsed = ext === "json" ? api.parseJSON(content) : api.parseText(content);
          editor(parsed.record, null, parsed.warnings, true, ext === "json" ? "" : content);
        } catch (problem) {
          if (generation === token) { error.textContent = problem.message; status.textContent = ""; file.value = ""; }
        }
      });
    }

    function editor(record, index = null, warnings = [], imported = false, source = "") {
      reset(imported ? "Import prüfen" : index === null ? "Vertrag eingeben" : "Vertrag bearbeiten");
      selected = index;
      dirty = imported;
      if (imported) add(body, "p", "Prüfe die Angaben anhand deines Vertrags. Mit „Vertrag speichern“ übernimmst du sie.");
      if (source) {
        const details = add(body, "details");
        add(details, "summary", "Ausgelesenen Vertragstext ansehen");
        add(details, "pre", source.slice(0, 240000), "contract-source");
        if (source.length > 240000) add(details, "p", "Die Vorschau zeigt die ersten 240.000 Zeichen. Den vollständigen Text findest du in deinem Originalvertrag.", "hint");
      }
      if (warnings.length) {
        const notice = add(body, "div", undefined, "notice");
        add(notice, "strong", "Hinweise zum Import");
        const list = add(notice, "ul");
        for (const message of warnings) add(list, "li", message);
      }
      const form = add(body, "form");
      const grid = add(form, "div", undefined, "contract-fields");
      const inputs = {};
      for (const [key, caption, type] of [
        ["supplier", "Anbieter", "text"], ["tariff", "Tarif", "text"],
        ["contractNumber", "Vertragsnummer", "text"], ["meter", "Zählpunktbezeichnung", "text"],
        ["validFrom", "Gültig ab", "date"], ["validUntil", "Gültig bis", "date"],
        ["priceCt", "Arbeitspreis brutto (Cent pro kWh)", "text"]
      ]) {
        const wrapper = add(grid, "div");
        const label = add(wrapper, "label", caption, "field");
        const input = add(wrapper, "input");
        input.type = type;
        input.name = key;
        input.id = label.htmlFor = "contract-" + key;
        input.value = record[key] ?? "";
        if (key === "priceCt") input.inputMode = "decimal";
        inputs[key] = input;
      }
      add(form, "p", "Für einen Arbeitspreis ist „Gültig ab“ erforderlich. Ohne Preis kannst du die Vertragsdaten auch ohne Datum speichern.", "hint");
      add(form, "p", "Ein gespeicherter Vertrag mit Datum und Preis legt den Arbeitspreis ab diesem Tag nach Wiener Ortszeit fest. Die Kostenschätzung umfasst keine Grund- oder Netzgebühren.", "hint");
      let consent;
      if (demo) add(form, "p", "Im Beispielhaushalt bleiben deine Änderungen für diese Sitzung und sind vom eigenen Haushalt getrennt.");
      else if (remember) add(form, "p", "Dieser Haushalt wird auf diesem Gerät gespeichert. Mit „Vertrag speichern“ werden auch die bestätigten Vertragsdaten auf diesem Gerät gemerkt.");
      else {
        const consentLabel = add(form, "label", undefined, "check");
        consent = add(consentLabel, "input");
        consent.type = "checkbox";
        consent.name = "remember";
        add(consentLabel, "span", "Haushaltsprofil auf diesem Gerät merken");
        add(form, "p", "Mit Häkchen werden bestätigte Vertragsfelder, Messwerte und ein vorhandener Stationscode auf diesem Gerät gespeichert. Ohne Häkchen bleiben die Daten nur in dieser Sitzung.", "hint");
      }
      const warning = add(form, "div", undefined, "notice");
      warning.setAttribute("role", "status");
      importedMeter = record.meter || "";
      pendingMeter = Boolean(meter && importedMeter && importedMeter !== meter);
      function checkMeter() {
        const value = inputs.meter.value.trim();
        let normalized = value;
        try { normalized = globalThis.EnergyMeter.normalize(value); } catch { /* Validation on save. */ }
        const mismatch = meter && normalized !== meter && (value || pendingMeter);
        warning.hidden = !mismatch;
        warning.textContent = mismatch ? "Dieser Zählpunkt passt nicht zum aktiven Haushalt (" + meter + "). Prüfe den Originalvertrag. Zum Speichern muss der Zählpunkt zum Haushalt passen." : "";
      }
      checkMeter();
      form.addEventListener("input", () => { dirty = true; error.textContent = ""; checkMeter(); });
      const actions = add(form, "div", undefined, "actions");
      const save = add(actions, "button", "Vertrag speichern", "primary");
      save.type = "submit";
      button(actions, "Abbrechen", () => { if (canDiscard()) overview(); });
      form.addEventListener("submit", event => {
        event.preventDefault();
        try {
          checkMeter();
          if (!warning.hidden) { inputs.meter.focus(); throw new Error("Bitte korrigiere die Zählpunktbezeichnung."); }
          const draft = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
          if (draft.priceCt !== "" && !draft.validFrom) {
            inputs.validFrom.focus();
            throw new Error("Gib an, ab welchem Tag der Arbeitspreis gilt.");
          }
          if (draft.priceCt && !/^\d+(?:[.,]\d+)?$/.test(draft.priceCt)) {
            inputs.priceCt.focus();
            throw new Error("Gib den Brutto-Arbeitspreis als Zahl in Cent pro kWh ein, zum Beispiel 18,50.");
          }
          draft.priceCt = draft.priceCt === "" ? null : Number(draft.priceCt.replace(",", "."));
          const validated = api.validate(draft);
          onSave(validated, selected, { remember: !demo && Boolean(remember || consent?.checked) });
          dirty = false;
          dialog.close();
        } catch (problem) { error.textContent = problem.message; }
      });
    }
    overview();
    dialog.showModal();
    title.focus();
  }
  globalThis.EnergyContractView = Object.freeze({ open });
})();
