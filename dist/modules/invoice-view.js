/* Local invoice review. Recognition is a proposal; only an explicit confirmation may save it. */
(() => {
  "use strict";
  const METER = /^AT[0-9]{11}[0-9A-Z]{20}$/;
  const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(id, text, action, primary = false) {
    const el = node("button", text, "ed-button" + (primary ? " ed-primary" : ""));
    el.type = "button";el.id = id;el.addEventListener("click", action);
    return el;
  }
  function mount(container, options = {}) {
    const {service, capture, onSaved, onClose, initialSetup, initialAction, proposal, onPhase, storageMode = "memory"} = options;
    const recognize = options.recognize || globalThis.EnergyInvoiceOcr?.recognize;
    const parse = options.parse || globalThis.EnergyInvoiceParser?.parse;
    const maxBytes = options.maxBytes || 20 * 1024 * 1024;
    const operators = options.operators || globalThis.EnergyMeterCatalog?.operators?.();
    if (!container || typeof service?.saveInvoiceSetup !== "function" || typeof recognize !== "function" || typeof parse !== "function" ||
        !Number.isSafeInteger(maxBytes) || maxBytes < 1 || !Array.isArray(operators) || operators.length > 250 ||
        operators.some(item => typeof item?.id !== "string" || !/^[a-z0-9-]{1,64}$/.test(item.id) || typeof item.label !== "string") ||
        !operators.some(item => item.id === "other")) throw new Error("Die Rechnungserkennung ist in dieser Ansicht nicht verfügbar.");
    const operatorMap = new Map(operators.map(item => [item.id, item.label]));
    operatorMap.delete("unknown");
    let active = true, generation = 0, request = null, phase = "ready", stored = null;
    let clearOpen = false, publishedPhase = null;
    const root = node("section", undefined, "ed-card ei-app");
    root.id = "invoice-view";
    const title = node("h2", "Stromrechnung übernehmen");
    title.id = "invoice-title";title.tabIndex = -1;
    root.setAttribute("aria-labelledby", title.id);
    const intro = node("p", "Fotografiere die Stelle mit Stromzählpunkt und Netzbetreiber. Die Erkennung läuft auf diesem Gerät. Prüfe danach beide Angaben mit deiner Rechnung.");
    const privacy = node("p", ["android","android-household","android-household-memory"].includes(storageMode) ? "Die Aufnahme wird kurz im geschützten App-Zwischenspeicher verarbeitet und danach entfernt. Die Erkennung läuft lokal. Es wird kein Foto hochgeladen oder dauerhaft in der App gespeichert. Bankdaten, Adresse und übriger Rechnungstext werden nicht übernommen." : "Die App verarbeitet das Bild im Arbeitsspeicher und lädt es nicht hoch. Sie speichert kein Rechnungsfoto. Eine bereits in deiner Galerie vorhandene Aufnahme bleibt dort. Bankdaten, Adresse und übriger Rechnungstext werden nicht übernommen.", "ed-note");
    const privacyDetails = node("details", undefined, "ei-privacy");
    privacyDetails.append(node("summary", "Dein Foto bleibt auf diesem Gerät"), privacy);
    const status = node("p", undefined, "ed-status");
    status.id = "invoice-status";status.setAttribute("role", "status");status.setAttribute("aria-live", "polite");status.setAttribute("aria-atomic", "true");
    const savedCard = node("div", undefined, "ei-saved");
    savedCard.id = "invoice-saved";
    const savedTitle = node("h3", "Bestätigte Anschlussangaben");
    const savedMeter = node("p"), savedOperator = node("p");
    savedMeter.id = "invoice-saved-meter";savedOperator.id = "invoice-saved-operator";
    savedCard.append(savedTitle, savedMeter, savedOperator);
    const chooser = node("div", undefined, "ei-chooser");
    chooser.id = "invoice-choose";
    const cameraInput = node("input"), fileInput = node("input");
    for (const [input, id] of [[cameraInput, "invoice-camera-input"], [fileInput, "invoice-file-input"]]) {
      input.id = id;input.type = "file";input.accept = "image/jpeg,image/png,image/webp";input.hidden = true;
      input.addEventListener("change", () => {
        if (!active || phase !== "ready") {input.value = "";return;}
        const files = input.files;
        const file = files?.length === 1 ? files[0] : null;
        input.value = "";
        if (file) void readImage(file);
      });
    }
    cameraInput.setAttribute("capture", "environment");
    const camera = button("invoice-capture", "Rechnung fotografieren", () => {void chooseImage("camera");}, true);
    const file = button("invoice-file", "Bild auswählen", () => {void chooseImage("file");});
    const chooseActions = node("div", undefined, "ed-actions");
    chooseActions.append(camera, file);
    chooser.append(chooseActions, cameraInput, fileInput, node("p", "Eine gut lesbare Aufnahme als JPG, PNG oder WebP reicht. Für weitere Angaben brauchst du die Rechnung nicht zu fotografieren.", "ed-note"));
    const busyPanel = node("div");
    busyPanel.id = "invoice-recognizing";
    const abort = button("invoice-cancel", "Erkennung abbrechen", () => {if (active && ["capturing", "recognizing"].includes(phase)) reset("Die Erkennung wurde abgebrochen. Es wurde nichts gespeichert.");});
    busyPanel.append(node("p", "Bitte kurz warten. Du kannst diesen Schritt jederzeit abbrechen."), abort);
    const review = node("section");
    review.id = "invoice-review";
    const reviewTitle = node("h3", "Bitte mit deiner Rechnung vergleichen");
    reviewTitle.id = "invoice-review-title";reviewTitle.tabIndex = -1;
    const warnings = node("ul", undefined, "ei-warnings");
    warnings.id = "invoice-ambiguities";
    const candidateField = node("div", undefined, "ed-field");
    const candidateLabel = node("label", "Mehrere Stromzählpunkte erkannt – welchen meinst du?");
    const candidateSelect = node("select", undefined, "ed-input");
    candidateSelect.id = "invoice-meter-candidate";candidateLabel.htmlFor = candidateSelect.id;
    candidateField.append(candidateLabel, candidateSelect);
    const meterField = node("div", undefined, "ed-field");
    const meterLabel = node("label", "Dein Stromzählpunkt");
    const meter = node("input", undefined, "ed-input");
    meter.id = "invoice-meter";meter.type = "text";meter.maxLength = 33;meter.autocomplete = "off";meter.spellcheck = false;
    meter.setAttribute("autocapitalize", "characters");meterLabel.htmlFor = meter.id;
    const meterNote = node("p", "33 Zeichen: AT, danach 11 Ziffern und 20 weitere Zeichen. Nicht mit Zählernummer, Kundennummer oder Gaszählpunkt verwechseln. Buchstaben und Ziffern werden nicht automatisch vertauscht.", "ed-note");
    meterNote.id = "invoice-meter-note";
    const meterFull = node("p", undefined, "ei-meter-full");meterFull.id = "invoice-meter-full";
    meter.setAttribute("aria-describedby", meterFull.id + " " + meterNote.id);
    const meterHelp = node("details");meterHelp.append(node("summary", "Wo steht der richtige Zählpunkt?"), meterNote);
    meterField.append(meterLabel, meter, meterFull, meterHelp);
    const operatorField = node("div", undefined, "ed-field");
    const operatorLabel = node("label", "Dein Netzbetreiber");
    const operator = node("select", undefined, "ed-input");
    operator.id = "invoice-operator";operatorLabel.htmlFor = operator.id;
    const unknown = node("option", "Bitte selbst prüfen und auswählen");unknown.value = "unknown";
    operator.append(unknown, ...Array.from(operatorMap, ([id, label]) => {const option = node("option", label);option.value = id;return option;}));
    operator.value = "unknown";
    operatorField.append(operatorLabel, operator, node("p", "Der Netzbetreiber kann eine andere Firma als dein Stromanbieter sein. Ist er nicht in der Liste, wähle „Ein anderer Netzbetreiber“.", "ed-note"));
    const confirmLabel = node("label", undefined, "el-check");
    const confirm = node("input");confirm.type = "checkbox";confirm.id = "invoice-confirm";
    confirmLabel.append(confirm, node("span", "Ich habe Stromzählpunkt und Netzbetreiber mit der Rechnung verglichen."));
    const validation = node("p", undefined, "ed-note");validation.id = "invoice-validation";
    const storage = node("p", storageMode === "android" ? "Gespeichert werden nur diese zwei Angaben in der getrennten, verschlüsselten Anschlussvorbereitung dieser App." : storageMode === "android-household" ? "Gespeichert werden nur diese zwei Angaben mit deiner eigenen, verschlüsselten Übersicht in dieser App." : storageMode === "profile" ? "Gespeichert werden nur diese zwei Angaben mit deiner lokalen Übersicht und deren bestehender Speicherwahl." : "Diese zwei Angaben bleiben nur für die aktuelle Sitzung. Dauerhaft gespeichert wird erst nach deiner Speicherfreigabe.", "ed-note");
    const save = button("invoice-save", "Angaben speichern", () => {void saveReview();}, true);
    save.setAttribute("aria-describedby", validation.id);
    const retry = button("invoice-new", "Anderes Foto verwenden", () => {if (active && phase === "review") reset("Die ungespeicherten Vorschläge wurden verworfen.");});
    const reviewActions = node("div", undefined, "ed-actions");reviewActions.append(save, retry);
    review.append(reviewTitle, warnings, candidateField, meterField, operatorField, confirmLabel, validation, storage, reviewActions);
    const finish = button("invoice-done", "Fertig", close, true);
    const back = button("invoice-back", "Zurück", close);
    const clear = button("invoice-clear", "Anschlussangaben entfernen", () => {if (active && stored && ["ready", "saved"].includes(phase)) {clearOpen = true;paint();clearTitle.focus();}});
    const clearPanel = node("div", undefined, "ed-erase");clearPanel.id = "invoice-clear-confirmation";
    const clearTitle = node("h3", "Diese Anschlussangaben entfernen?");clearTitle.tabIndex = -1;
    const keep = button("invoice-keep", "Behalten", () => {if (active && phase !== "clearing") {clearOpen = false;paint();clear.focus();}});
    const confirmClear = button("invoice-confirm-clear", "Ja, Angaben entfernen", () => {void clearSetup();});
    const clearActions = node("div", undefined, "ed-actions");clearActions.append(keep, confirmClear);
    clearPanel.append(clearTitle, node("p", "Nur diese Anschlussvorbereitung wird entfernt. Verbrauchswerte, Verträge und ein vorhandener Lesezugang bleiben davon getrennt."), clearActions);
    const footer = node("div", undefined, "ed-actions");footer.append(finish, back, clear);
    root.append(title, intro, privacyDetails, status, savedCard, chooser, busyPanel, review, clearPanel, footer);
    container.append(root);

    function setupFrom(value) {
      const setup = value && Object.prototype.hasOwnProperty.call(value, "invoiceSetup") ? value.invoiceSetup : value;
      if (setup === null || setup === undefined) return null;
      if (typeof setup !== "object" || !METER.test(setup.meterId || "") || !operatorMap.has(setup.operatorId)) throw new Error("invalid-setup");
      return {meterId: setup.meterId, operatorId: setup.operatorId};
    }
    function cancelWork() {generation++;request?.abort();request = null;cameraInput.value = "";fileInput.value = "";}
    function clearDraft() {meter.value = "";operator.value = "unknown";confirm.checked = false;warnings.replaceChildren();candidateSelect.replaceChildren();candidateField.hidden = true;}
    function reset(message = "") {
      if (!active || ["saving", "clearing"].includes(phase)) return;
      cancelWork();clearDraft();clearOpen = false;phase = "ready";status.textContent = message;paint();camera.focus();
    }
    function close() {
      if (!active || ["saving", "clearing"].includes(phase)) return;
      cancelWork();clearDraft();
      if (typeof onClose === "function") onClose();else reset();
    }
    function edited() {confirm.checked = false;paint();}
    meter.addEventListener("input", edited);operator.addEventListener("change", edited);
    candidateSelect.addEventListener("change", () => {if (active && phase === "review") {meter.value = candidateSelect.value;edited();}});
    confirm.addEventListener("change", paint);
    function paint() {
      if (!active) return;
      const mutating = ["saving", "clearing"].includes(phase), working = ["loading", "capturing", "recognizing"].includes(phase);
      root.setAttribute("aria-busy", String(mutating || working));
      intro.hidden = phase !== "ready";
      chooser.hidden = phase !== "ready" || clearOpen;
      busyPanel.hidden = !["capturing", "recognizing"].includes(phase);
      review.hidden = !["review", "saving"].includes(phase);
      savedCard.hidden = !stored || !["ready", "saved", "clearing"].includes(phase);
      savedMeter.textContent = stored ? "Stromzählpunkt: " + stored.meterId : "";
      savedOperator.textContent = stored ? "Netzbetreiber: " + operatorMap.get(stored.operatorId) : "";
      const validMeter = METER.test(meter.value), validOperator = operatorMap.has(operator.value);
      meterFull.hidden = !validMeter;
      meterFull.textContent = validMeter ? "Alle 33 Zeichen zum Vergleichen: " + meter.value.slice(0,2) + " " + meter.value.slice(2,8) + " " + meter.value.slice(8,13) + " " + meter.value.slice(13).match(/.{1,5}/g).join(" ") : "";
      validation.textContent = !validMeter ? "Bitte trage den vollständigen Stromzählpunkt in Großbuchstaben ein." : !validOperator ? "Bitte wähle den Netzbetreiber selbst aus." : !confirm.checked ? "Bitte vergleiche beide Angaben mit der Rechnung und setze das Häkchen." : "Geprüft – du kannst die Angaben jetzt speichern.";
      save.disabled = phase !== "review" || !validMeter || !validOperator || !confirm.checked;
      for (const el of [meter, operator, candidateSelect, confirm, retry]) el.disabled = phase !== "review";
      camera.disabled = file.disabled = phase !== "ready";
      back.disabled = mutating;back.hidden = phase === "saved";
      finish.hidden = phase !== "saved";finish.disabled = mutating;
      clear.hidden = !stored || !["ready", "saved"].includes(phase) || clearOpen || typeof service.clearInvoiceSetup !== "function";
      clearPanel.hidden = !clearOpen;
      keep.disabled = confirmClear.disabled = mutating;
      // A host may label its surrounding wizard without receiving any invoice
      // fields. This notification never grants permission to save or delete.
      if (phase !== publishedPhase && ["ready","loading","capturing","recognizing","review","saving","saved","clearing","blocked"].includes(phase)) {
        publishedPhase = phase;
        if (typeof onPhase === "function") {try {onPhase(phase);} catch (_) { /* A host label cannot bypass the invoice confirmation. */ }}
      }
    }
    async function chooseImage(mode) {
      if (!active || phase !== "ready") return;
      if (typeof capture !== "function") {(mode === "camera" ? cameraInput : fileInput).click();return;}
      cancelWork();request = new AbortController();const id = generation, signal = request.signal;
      phase = "capturing";status.textContent = "Wähle die Aufnahme auf deinem Gerät.";paint();
      try {
        const image = await capture({mode, signal});
        if (!active || id !== generation || signal.aborted) return;
        phase = "ready";
        if (image) await readImage(image);else reset("Kein Bild ausgewählt. Es wurde nichts gespeichert.");
      } catch (_) {if (active && id === generation) reset("Das Bild konnte nicht übernommen werden. Bitte versuche es erneut.");}
    }
    async function readImage(image) {
      if (!active || phase !== "ready") return;
      if (!image || !TYPES.has(image.type) || !Number.isSafeInteger(image.size) || image.size <= 0 || image.size > maxBytes) {
        reset("Bitte wähle ein JPG-, PNG- oder WebP-Bild bis " + Math.floor(maxBytes / (1024 * 1024)) + " MB.");return;
      }
      cancelWork();clearDraft();request = new AbortController();const id = generation, signal = request.signal;
      phase = "recognizing";status.textContent = "Die Rechnung wird auf diesem Gerät gelesen …";paint();
      try {
        let recognized = await recognize(image, {signal});
        if (!active || id !== generation || signal.aborted) return;
        if (!recognized || typeof recognized.text !== "string" || recognized.text.length > 60000) throw new Error("invalid-recognition");
        const parsed = parse(recognized.text, {confidence: recognized.confidence});
        recognized = null;
        if (!parsed || !Array.isArray(parsed.meterCandidates) || !Array.isArray(parsed.operatorCandidates) || !Array.isArray(parsed.warnings) || parsed.meterCandidates.length > 20 || parsed.operatorCandidates.length > 250 || parsed.warnings.length > 20 ||
            parsed.meterCandidates.some(item => !METER.test(item?.value || "")) || parsed.operatorCandidates.some(item => !operatorMap.has(item?.id)) || parsed.warnings.some(item => typeof item !== "string" || item.length > 500)) throw new Error("invalid-proposal");
        meter.value = parsed.meterCandidates.length === 1 ? parsed.meterCandidates[0].value : "";
        operator.value = parsed.operatorCandidates.length === 1 ? parsed.operatorCandidates[0].id : "unknown";
        warnings.replaceChildren(...parsed.warnings.map(text => node("li", text)));
        if (parsed.meterCandidates.length > 1) {
          const placeholder = node("option", "Bitte auf der Rechnung prüfen und auswählen");placeholder.value = "";
          candidateSelect.replaceChildren(placeholder, ...parsed.meterCandidates.map(item => {const option = node("option", item.value);option.value = item.value;return option;}));
          candidateSelect.value = "";candidateField.hidden = false;
        }
        if (parsed.operatorCandidates.length > 1) warnings.append(node("li", "Mehrere Betreiberhinweise erkannt. Bitte den Netzbetreiber auf der Rechnung prüfen und selbst auswählen."));
        // The parser already explains an absent identifier. Do not duplicate its
        // warning before the editable fields, especially on a small phone.
        if (!parsed.meterCandidates.length && !parsed.warnings.some(text => /(?:Strom)?zählpunkt.*(?:nicht|Kein)|Kein.*(?:Strom)?zählpunkt/i.test(text))) warnings.append(node("li", "Zählpunkt nicht erkannt. Verwende ein schärferes Foto der Zählpunktzeile oder trage ihn nach."));
        phase = "review";request = null;
        status.textContent = !parsed.meterCandidates.length
          ? "Der Stromzählpunkt wurde noch nicht erkannt. Verwende ein schärferes Foto der Zählpunktzeile oder trage ihn nach. Es wurde nichts gespeichert."
          : parsed.meterCandidates.length > 1
            ? "Mehrere mögliche Stromzählpunkte erkannt. Wähle den richtigen aus und vergleiche ihn mit der Rechnung. Es wurde noch nichts gespeichert."
            : "Die Vorschläge sind bereit. Es wurde noch nichts gespeichert.";
        paint();reviewTitle.focus();
      } catch (_) {if (active && id === generation) reset("Die Rechnung konnte nicht sicher gelesen werden. Bitte verwende eine andere, gut lesbare Aufnahme.");}
      finally {image = null;}
    }
    async function saveReview() {
      if (!active || phase !== "review" || !confirm.checked || !METER.test(meter.value) || !operatorMap.has(operator.value)) return;
      const fields = {meterId: meter.value, operatorId: operator.value, confirmed: true};
      const id = ++generation;phase = "saving";status.textContent = "Die geprüften Angaben werden gespeichert …";paint();
      try {
        const result = await service.saveInvoiceSetup(fields);
        if (!active || id !== generation) return;
        const next = setupFrom(result);
        if (!next || next.meterId !== fields.meterId || next.operatorId !== fields.operatorId) throw new Error("save-not-confirmed");
        stored = next;clearDraft();phase = "saved";status.textContent = "Deine bestätigten Anschlussangaben wurden übernommen. Dadurch ist noch kein Zähler verbunden.";paint();savedTitle.tabIndex = -1;savedTitle.focus();
        if (typeof onSaved === "function") {try {onSaved(result);} catch (_) { /* The acknowledged save remains successful if the host view must refresh. */ }}
      } catch (_) {if (active && id === generation) {phase = "review";confirm.checked = false;status.textContent = "Das Speichern konnte nicht bestätigt werden. Bitte prüfe die Angaben erneut; eine erfolgreiche Übernahme wird nicht behauptet.";paint();}}
    }
    async function clearSetup() {
      if (!active || !stored || !clearOpen || typeof service.clearInvoiceSetup !== "function" || !["ready", "saved"].includes(phase)) return;
      cancelWork();clearDraft();const id = generation;phase = "clearing";status.textContent = "Die Anschlussangaben werden entfernt …";paint();
      try {
        const result = await service.clearInvoiceSetup();
        if (!active || id !== generation) return;
        if (setupFrom(result) !== null) throw new Error("clear-not-confirmed");
        stored = null;clearOpen = false;phase = "ready";status.textContent = "Die Anschlussangaben wurden entfernt.";paint();camera.focus();
        if (typeof onSaved === "function") {try {onSaved(result);} catch (_) { /* The acknowledged deletion remains successful if the host view must refresh. */ }}
      } catch (_) {if (active && id === generation) {phase = "ready";clearOpen = false;status.textContent = "Das Entfernen konnte nicht bestätigt werden. Bitte versuche es erneut.";paint();}}
    }
    async function load() {
      const id = ++generation;phase = "loading";status.textContent = "Die Anschlussvorbereitung wird geöffnet …";paint();
      try {
        const value = initialSetup !== undefined ? initialSetup : typeof service.readInvoiceSetup === "function" ? await service.readInvoiceSetup() : null;
        if (!active || id !== generation) return;
        stored = setupFrom(value);phase = "ready";status.textContent = "";paint();title.focus();
        if (initialAction === "manual") {
          meter.value = METER.test(proposal?.meterId || "") ? proposal.meterId : stored?.meterId || "";
          operator.value = operatorMap.has(proposal?.operatorId) ? proposal.operatorId : stored?.operatorId || "unknown";
          phase = "review";confirm.checked = false;paint();reviewTitle.focus();
        } else if (["camera", "file"].includes(initialAction) && typeof capture === "function") {
          void chooseImage(initialAction);
        }
      } catch (_) {if (active && id === generation) {phase = "blocked";status.textContent = "Die vorhandenen Anschlussangaben konnten nicht sicher geöffnet werden. Bitte gehe zurück und versuche es später erneut.";paint();}}
    }
    clearDraft();void load();
    return Object.freeze({reset, destroy() {
      if (!active) return;
      active = false;cancelWork();clearDraft();stored = null;savedMeter.textContent = "";savedOperator.textContent = "";root.remove();
    }});
  }
  function mountContract(container, {capture, current = {}, onApply, onClose, applyLabel = "Ausgewählte Angaben ins Formular", closeLabel = "Zurück zum Vertrag"} = {}) {
    const recognize = globalThis.EnergyInvoiceOcr?.recognize;
    const parse = globalThis.EnergyInvoiceParser?.parseContract;
    if (!container || [recognize, parse, onApply, onClose].some(call => typeof call !== "function")) throw new Error("contract-ocr-unavailable");
    const labels = {supplier: "Stromanbieter", tariff: "Tarif", networkOperator: "Netzbetreiber", contractNumber: "Vertragsnummer"};
    let active = true;
    let pending = null;
    let selections = [];
    const root = node("section", undefined, "ed-card ei-app");
    root.id = "contract-ocr-view";
    const title = node("h2", "Vertrag oder Stromrechnung scannen");
    title.id = "contract-ocr-title";title.tabIndex = -1;
    root.setAttribute("aria-labelledby", title.id);
    const status = node("p", undefined, "ed-status");
    status.id = "contract-ocr-status";status.setAttribute("role", "status");
    const review = node("fieldset");
    review.id = "contract-ocr-review";review.hidden = true;
    const proposals = node("div");
    review.append(node("legend", "Vorschläge prüfen"), proposals);
    const nativeCapture = typeof capture === "function";
    const pickers = {};
    const take = button("contract-ocr-camera", "Dokument fotografieren", () => selectImage("camera"), true);
    const choose = button("contract-ocr-file", "Bild auswählen", () => selectImage("file"));
    const apply = button("contract-ocr-apply", applyLabel, () => {
      if (!active || pending || apply.disabled) return;
      onApply(Object.fromEntries(selections.filter(({check}) => check.checked).map(({key, value}) => [key, value])));
    }, true);
    apply.hidden = true;apply.disabled = true;
    const cancel = button("contract-ocr-close", closeLabel, onClose);
    const actions = node("div", undefined, "ed-actions");
    actions.append(apply, cancel);
    const sources = node("div", undefined, "ed-actions");
    sources.append(take, choose);
    if (!nativeCapture) for (const mode of ["camera", "file"]) {
      const input = node("input");input.id = "contract-ocr-input-" + mode;
      input.type = "file";input.accept = "image/jpeg,image/png,image/webp";input.hidden = true;
      if (mode === "camera") input.setAttribute("capture", "environment");
      input.addEventListener("change", () => {
        const image = input.files?.length === 1 ? input.files[0] : null;
        input.value = "";
        if (image) void read(mode, image);
      });
      pickers[mode] = input;sources.append(input);
    }
    root.append(title, node("p", "Die Texterkennung läuft auf deinem Gerät. Prüfe die erkannten Angaben vor dem Übernehmen."), sources, status, review, actions);
    container.append(root);
    function clearReview() {
      selections = [];proposals.replaceChildren();review.hidden = true;apply.hidden = true;apply.disabled = true;
    }
    function selectImage(mode) {
      if (!active || pending) return;
      if (nativeCapture) void read(mode);
      else pickers[mode].click();
    }
    async function read(mode, selectedImage) {
      if (!active || pending) return;
      const request = new AbortController();
      pending = request;
      const options = {signal: request.signal};
      clearReview();take.disabled = choose.disabled = true;
      status.textContent = "Wähle ein Bild oder mache ein Foto.";
      try {
        const image = nativeCapture ? await capture({mode, ...options}) : selectedImage;
        if (!active || pending !== request) return;
        if (!image) {status.textContent = "Es wurde kein Bild ausgewählt.";return;}
        status.textContent = "Der Text wird auf diesem Gerät erkannt …";
        const recognized = await recognize(image, options);
        if (!active || pending !== request) return;
        const fields = parse(recognized.text);
        for (const [key, label] of Object.entries(labels)) {
          const value = fields[key];
          if (!value) continue;
          const item = node("label", undefined, "el-check");
          const check = node("input");check.type = "checkbox";check.id = "contract-ocr-" + key;
          const previous = current[key];
          const differs = Boolean(previous && previous !== value);
          check.checked = !differs && recognized.confidence >= .8;
          check.addEventListener("change", () => {apply.disabled = !selections.some(entry => entry.check.checked);});
          item.append(check, node("span", label + ": " + value + (differs ? " (bisher: " + previous + ")" : "")));
          selections.push({key, value, check});proposals.append(item);
        }
        review.hidden = apply.hidden = selections.length === 0;
        apply.disabled = !selections.some(entry => entry.check.checked);
        status.textContent = selections.length === 0 ? "Keine eindeutigen Vertragsangaben gefunden. Wähle einen besser lesbaren Ausschnitt oder trage die Daten von Hand ein." : "Vergleiche die Vorschläge mit dem Dokument. Wähle die Angaben aus, die ins Formular übernommen werden sollen.";
        if (selections.length) selections[0].check.focus();
      } catch (_) {
        if (active && pending === request) status.textContent = "Das Bild konnte nicht gelesen werden. Versuche ein anderes Foto oder trage die Angaben von Hand ein.";
      } finally {
        if (active && pending === request) {pending = null;take.disabled = choose.disabled = false;}
      }
    }
    return Object.freeze({focus(options) {title.focus(options);}, destroy() {
      if (!active) return;
      active = false;pending?.abort();pending = null;clearReview();root.remove();
    }});
  }
  globalThis.EnergyInvoiceView = Object.freeze({mount, mountContract});
})();
