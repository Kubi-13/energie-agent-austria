/* Guided offline backup. Views never retain keys, plaintext or previews after disposal. */
(() => {
  "use strict";
  const FILE_NAME = "Energie-Agent-Austria-Sicherung.eaa-backup";
  const MAX_FILE = 32 * 1024 * 1024, MAX_TEXT = 20 * 1024 * 1024;
  const RESOURCE_MESSAGE = "Diese Sicherung ist für die Android-App zu groß oder der Arbeitsspeicher reicht nicht. Öffne größere Sicherungen im lokalen Browser am Computer. Deine gespeicherten Daten bleiben unverändert.";
  const resourceFailure = error => {
    try {const field=error&&typeof error==="object"?Object.getOwnPropertyDescriptor(error,"code"):null;return field&&Object.hasOwn(field,"value")&&field.value==="backup-resource-limit";}
    catch (_) {return false;}
  };
  const cleanCode = value => String(value).replace(/[ \t\r\n\u00a0-]/g, "").toUpperCase();
  const codeShape = /^[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{36}$/;
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function button(id, text, action, primary = false) {
    const el = node("button", text, "ed-button" + (primary ? " ed-primary" : ""));
    el.type = "button";el.id = id;el.addEventListener("click", action);return el;
  }
  function saveFailure(error, stage) {
    let code;
    try {
      const field = error && typeof error === "object" ? Object.getOwnPropertyDescriptor(error, "code") : null;
      if (field && Object.hasOwn(field, "value") && typeof field.value === "string") code = field.value;
    } catch (_) { /* Only fixed messages may be exposed. */ }
    if (code === "backup-resource-limit") return RESOURCE_MESSAGE + (stage === "file" ? " Prüfe deinen Speicherort, bevor du es erneut versuchst." : " Es wurde noch keine Datei gespeichert.");
    if (stage === "encrypt") {
      if (code === "backup-unavailable") return "Die Datei konnte auf diesem Gerät nicht verschlüsselt werden. Schließe die Sicherung und starte sie erneut. Es wurde noch keine Datei gespeichert.";
      if (code === "backup-invalid-code") return "Der Rettungscode konnte nicht geprüft werden. Gehe zurück und erstelle eine neue Sicherung mit einem neuen Rettungscode. Es wurde noch keine Datei gespeichert.";
      if (code === "backup-invalid-data") return "Die Daten konnten nicht für die Verschlüsselung vorbereitet werden. Gehe zurück und erstelle die Sicherung erneut. Es wurde noch keine Datei gespeichert.";
      if (code === "backup-busy") return "Eine Verschlüsselung läuft bereits. Warte kurz und versuche das Speichern dann erneut.";
    }
    if (stage === "file" && code === "backup-file-unavailable") return "Die verschlüsselte Datei konnte nicht sicher gespeichert werden. Wähle einen lokalen Ordner auf diesem Gerät. Prüfe dort auch, ob eine unvollständige Sicherungsdatei angelegt wurde.";
    return "Das Speichern konnte nicht bestätigt werden. Prüfe deinen Speicherort, bevor du es erneut versuchst.";
  }
  function summary(value) {
    const hasPhotoFields = value && (Object.hasOwn(value, "photoCount") || Object.hasOwn(value, "hasPhotoArchive"));
    const photoCount = hasPhotoFields ? value.photoCount : 0, hasPhotoArchive = hasPhotoFields ? value.hasPhotoArchive : false;
    if (!value || !["household", "invoice-setup", "consumption-history"].includes(value.kind) || typeof value.example !== "boolean" ||
        !Number.isSafeInteger(value.createdAt) || value.createdAt < 0 || value.createdAt > 4102444800000 ||
        !Number.isInteger(value.dayCount) || value.dayCount < 0 || value.dayCount > 32 ||
        !Number.isInteger(value.expiredDays) || value.expiredDays < 0 || value.expiredDays > 32 ||
        typeof value.hasContract !== "boolean" || typeof value.replacesExisting !== "boolean" ||
        !Number.isInteger(photoCount) || photoCount < 0 || photoCount > 20 || typeof hasPhotoArchive !== "boolean" ||
        (!hasPhotoArchive && photoCount !== 0) || (hasPhotoArchive && value.kind !== "household") || (value.example && photoCount > 0) ||
        !(value.meterLabel === null || (typeof value.meterLabel === "string" && value.meterLabel.length <= 80 && /^[A-Z0-9*… .-]*$/.test(value.meterLabel)))) throw new Error("invalid-backup-summary");
    const history=value.kind === "consumption-history";
    const profileField=history?Object.getOwnPropertyDescriptor(value,"exampleProfileId"):null;
    if(profileField&&!Object.hasOwn(profileField,"value"))throw new Error("invalid-backup-summary");
    const exampleProfileId=profileField?profileField.value:"wienernetze";
    if(history&&!["wienernetze","netz-noe"].includes(exampleProfileId))throw new Error("invalid-backup-summary");
    if (history && (!value.example || value.dayCount>30 || value.expiredDays>30 || value.hasContract || value.replacesExisting || photoCount || hasPhotoArchive ||
      value.paused!==undefined&&typeof value.paused!=="boolean" || value.alreadyPresent!==undefined&&typeof value.alreadyPresent!=="boolean")) throw new Error("invalid-backup-summary");
    return {kind:value.kind,example:value.example,createdAt:value.createdAt,dayCount:value.dayCount,
      expiredDays:value.expiredDays,meterLabel:value.meterLabel,hasContract:value.hasContract,replacesExisting:value.replacesExisting,photoCount,hasPhotoArchive,
      ...(history?{paused:value.paused,alreadyPresent:value.alreadyPresent,exampleProfileId}:{})};
  }
  function mount(container, options = {}) {
    const {port, files, onClose, onRestored, onRememberRestored, onOpenHousehold} = options;
    const crypt = options.crypto || globalThis.EnergyBackupCrypto;
    if (!container || !port || !["household", "invoice-setup", "example", "history"].includes(port.mode) ||
        ["prepare", "inspect", "preview", "commit", "discard"].some(name => typeof port[name] !== "function") ||
        !crypt || ["createCode", "validateCode", "seal", "open"].some(name => typeof crypt[name] !== "function") ||
        (files && ["open", "save"].some(name => typeof files[name] !== "function"))) throw new Error("Sicherung ist in dieser Ansicht nicht verfügbar.");
    const formatLimit = Number.isSafeInteger(crypt.maxFileBytes) ? Math.min(MAX_FILE, crypt.maxFileBytes) : MAX_FILE;
    const limit = files && Number.isSafeInteger(files.maxFileBytes) && files.maxFileBytes > 0 ? Math.min(formatLimit,files.maxFileBytes) : formatLimit;
    const compact = options.restoreOnly === true && port.mode === "household";
    const canOpenHousehold = port.mode === "invoice-setup" && typeof onOpenHousehold === "function";
    let active = true, generation = 0, request = null, phase = "choice", preparedText = null, rescueCode = null;
    let encryptedText = null, previewId = null, preparedSummary = null, previewSummary = null, browseGeneration = -1;
    let purpose = "restore", savedFingerprint = null, completionText = "", completionScope = "Die Angaben", storageUncertain = false, completionPhotosPending = false, completionExample = false, completionHistory = false, unlockError = null;
    const downloads = new Map();
    const root = node("section", undefined, "ed-card eb-app" + (compact ? " eb-compact" : ""));root.id = "backup-view";
    if (compact) root.setAttribute("data-restore-only", "true");
    const heading = node(compact ? "h1" : "h2", compact ? "Gerät wechseln" : "Sichern oder Gerät wechseln");heading.id = "backup-title";heading.tabIndex = -1;root.setAttribute("aria-labelledby", heading.id);
    const step = node("p", "", "eb-step");step.id = "backup-step";
    const status = node("p", "", "ed-status");status.id = "backup-status";status.setAttribute("role", "status");status.setAttribute("aria-live", "polite");status.setAttribute("aria-atomic", "true");
    const privacy = node("details", undefined, "eb-privacy");
    privacy.id = "backup-help";
    privacy.append(node("summary", compact ? "Mehr erfahren" : "Ohne Cloud – was brauche ich?"), node("p", "Du brauchst die verschlüsselte Sicherungsdatei und den getrennt aufbewahrten Rettungscode. Ohne den Code kann die App die Datei nicht öffnen. Deine Passkeys und Zugangsschlüssel werden nicht mitgesichert."), node("p", "Wähle einen lokalen Ordner oder einen USB-Stick. Die App lädt nichts hoch. Ein vom Betriebssystem synchronisierter Ordner kann Dateien trotzdem in eine Cloud kopieren."));

    const choice = node("div");choice.id = "backup-choice";
    const scope = node("p", options.restoreOnly === true ? "Wähle deine verschlüsselte Sicherungsdatei. Erst deine Bestätigung übernimmt die geprüften Angaben." : port.mode === "history" ? "Sichere deine gespeicherten Beispieltage. Verträge, Fotos und Zugangsschlüssel gehören nicht zu dieser Datei. Auf einem neuen Gerät bleibt die tägliche Aktualisierung ausgeschaltet." : port.mode === "invoice-setup" ? "Hier sicherst du deine bestätigten Anschlussangaben. Verbrauchswerte aus einem alten Profil gehören nicht zu dieser Sicherung." : port.mode === "example" ? "Hier übst du mit erfundenen Daten. Deine eigenen Daten bleiben davon getrennt." : "Sichere deine lokalen Verbrauchswerte, Vertragsangaben und Einstellungen. Die Vorschau zeigt dir auch, ob Zählerfotos enthalten sind. Auf einem neuen Gerät kannst du die Sicherung wiederherstellen.");
    const create = button("backup-create", port.mode === "history" ? "Verbrauchstage sichern" : port.mode === "example" ? "Beispieldaten sichern" : canOpenHousehold ? "Anschlussangaben sichern" : "Sicherung erstellen", () => {void startExport(port.mode === "example");}, true);create.hidden = options.restoreOnly === true;
    const restore = button("backup-restore", canOpenHousehold ? "Anschlussangaben übernehmen" : "Gerät wechseln", startImport);
    const verify = button("backup-verify", "Sicherung prüfen", startVerification);
    const practice = button("backup-practice", "Mit Beispieldaten üben", () => {void startExport(true);});practice.hidden = ["example","history"].includes(port.mode) || options.restoreOnly === true;
    const ownRestore = button("backup-own-restore", "Haushaltssicherung wiederherstellen", () => {
      if (!active || phase !== "choice" || !canOpenHousehold) return;
      cancelWork();clearSensitive();onOpenHousehold();
    });
    ownRestore.hidden = !canOpenHousehold;
    const choices = node("div", undefined, "ed-actions");choices.append(create, restore, ownRestore);
    const more = node("details", undefined, "eb-privacy");more.id = "backup-more";
    const moreActions = node("div", undefined, "ed-actions");moreActions.append(verify, practice);
    more.append(node("summary", "Weitere Möglichkeiten"), moreActions);
    choice.append(scope, choices, more);

    const preparing = node("div");preparing.id = "backup-working";
    preparing.append(node("p", "Bitte kurz warten. Die Verarbeitung bleibt auf diesem Gerät."));
    const cancel = button("backup-cancel", "Vorgang abbrechen", () => reset("Der Vorgang wurde beendet. Die Daten dieser Ansicht wurden nicht ersetzt."));
    preparing.append(cancel);

    const exportPanel = node("section");exportPanel.id = "backup-export";
    const exportTitle = node("h3", "Rettungscode aufbewahren");exportTitle.id = "backup-export-title";exportTitle.tabIndex = -1;
    const exportSummary = node("div", undefined, "eb-summary");exportSummary.id = "backup-export-summary";
    const rescue = node("output", "", "eb-code");rescue.id = "backup-rescue-code";rescue.setAttribute("aria-label", "Rettungscode zum Abschreiben");
    const suffixField = node("div", undefined, "ed-field");
    const suffixLabel = node("label", "Tippe die letzten zwei Gruppen noch einmal ein");
    const suffix = node("input", undefined, "ed-input");suffix.type = "text";suffix.id = "backup-code-check";suffix.maxLength = 24;suffix.autocomplete = "off";suffix.spellcheck = false;suffix.setAttribute("autocapitalize", "characters");suffixLabel.htmlFor = suffix.id;
    const suffixHint = node("p", "So prüfen wir, ob du den Code vollständig übernommen hast.", "ed-note");suffixHint.id = "backup-code-check-hint";suffix.setAttribute("aria-describedby", suffixHint.id);suffixField.append(suffixLabel, suffix, suffixHint);
    const keptLabel = node("label", undefined, "el-check"), kept = node("input");kept.id = "backup-code-kept";kept.type = "checkbox";
    keptLabel.append(kept, node("span", "Ich habe den Rettungscode getrennt von der Sicherungsdatei aufbewahrt."));
    const exportHint = node("p", "", "ed-note");exportHint.id = "backup-export-hint";
    const save = button("backup-save", "Verschlüsselte Datei speichern", () => {void saveBackup();}, true);
    save.setAttribute("aria-describedby", exportHint.id);
    exportPanel.append(exportTitle, exportSummary, node("p", "Schreibe diese neun Gruppen auf Papier ab. Bewahre den Code getrennt von der Datei auf."), rescue, suffixField, keptLabel, exportHint, save);

    const importPanel = node("section");importPanel.id = "backup-import";
    const importTitle = node(compact ? "h2" : "h3", compact ? "Deine Sicherung" : "Sicherungsdatei auswählen");importTitle.id = "backup-import-title";importTitle.tabIndex = -1;
    const fileInput = node("input");fileInput.id = "backup-file-input";fileInput.type = "file";fileInput.accept = ".eaa-backup";fileInput.hidden = true;
    const chooseFile = button("backup-file", "Sicherungsdatei auswählen", () => {void chooseBackup();}, true);
    importPanel.append(importTitle, node("p", compact ? "Halte die Datei und ihren Rettungscode bereit." : "Wähle die Datei „Energie-Agent-Austria-Sicherung.eaa-backup“. Sie kann auch eine zusätzliche Nummer im Dateinamen haben."), fileInput, chooseFile);
    if (compact) privacy.append(node("p", "Die Datei endet auf .eaa-backup. Ihr Name kann eine zusätzliche Nummer enthalten. Gleiche Fotos werden bei der Übernahme übersprungen. Zugänge zum Netzbetreiber richtest du später getrennt ein."));

    const unlockPanel = node("section");unlockPanel.id = "backup-unlock";
    const unlockTitle = node(compact ? "h2" : "h3", "Rettungscode eingeben");unlockTitle.id = "backup-unlock-title";unlockTitle.tabIndex = -1;
    const unlockField = node("div", undefined, "ed-field"), unlockLabel = node("label", "Dein Rettungscode");
    const entered = node("input", undefined, "ed-input");entered.id = "backup-unlock-code";entered.type = "password";entered.maxLength = 128;entered.autocomplete = "off";entered.spellcheck = false;entered.setAttribute("autocapitalize", "characters");unlockLabel.htmlFor = entered.id;
    const unlockHint = node("p", "", "ed-note");unlockHint.id = "backup-unlock-hint";unlockHint.setAttribute("aria-live", "polite");unlockHint.setAttribute("aria-atomic", "true");entered.setAttribute("aria-describedby", unlockHint.id);
    unlockField.append(unlockLabel, entered, unlockHint);
    const showLabel = node("label", undefined, "el-check"), showCode = node("input");showCode.type = "checkbox";showCode.id = "backup-show-code";showLabel.append(showCode, node("span", "Code anzeigen"));
    const enteredEcho = node("output", "", "eb-code");enteredEcho.id = "backup-entered-code";enteredEcho.hidden = true;
    const unlock = button("backup-open", "Datei prüfen", () => {void openBackup();}, true);
    const otherFile = button("backup-other-file", compact ? "Andere Datei" : "Andere Datei wählen", () => startImport(purpose));
    if (compact) {unlockLabel.className = "eb-visually-hidden";otherFile.className += " eb-secondary";}
    const unlockActions = node("div", undefined, "ed-actions");unlockActions.append(unlock, otherFile);
    unlockPanel.append(unlockTitle, node("p", compact ? "Gib alle neun Gruppen vom Zettel ein." : "Die neun Gruppen findest du auf deinem aufbewahrten Zettel. Leerzeichen und Bindestriche sind erlaubt."), unlockField, showLabel, enteredEcho, unlockActions);

    const review = node("section");review.id = "backup-review";
    const reviewTitle = node(compact ? "h2" : "h3", compact ? "Prüfen und übernehmen" : "Diese Angaben wiederherstellen?");reviewTitle.id = "backup-review-title";reviewTitle.tabIndex = -1;
    const reviewSummary = node("div", undefined, "eb-summary");reviewSummary.id = "backup-review-summary";
    const replaceNote = node("p", "", "eb-replace");replaceNote.id = "backup-replace-note";
    const confirmLabel = node("label", undefined, "el-check"), confirm = node("input");confirm.type = "checkbox";confirm.id = "backup-confirm";
    const confirmText = node("span");confirmLabel.append(confirm, confirmText);
    const commit = button("backup-commit", "Jetzt wiederherstellen", () => {void commitBackup();}, true);
    review.append(reviewTitle, reviewSummary, replaceNote, confirmLabel, commit);

    const storage = node("section");storage.id = "backup-storage";
    const storageTitle = node(compact ? "h2" : "h3", compact ? "Angaben behalten?" : "Auf diesem Gerät behalten?");storageTitle.id = "backup-storage-title";storageTitle.tabIndex = -1;
    const storageExplanation = compact ? "Deine Haushaltsangaben bleiben bisher nur für diese Sitzung." : "Die geprüften Haushaltsangaben wurden übernommen. Sie bleiben bisher nur in dieser Sitzung. Du entscheidest jetzt, ob die App sie auf diesem Gerät speichern soll.";
    const storageText = node("p", storageExplanation);storageText.id = "backup-storage-text";
    const sessionOnly = button("backup-session-only", "Nur für diese Sitzung", () => finishStorage(false));
    const remember = button("backup-remember", "Auf diesem Gerät merken", () => {void rememberRestored();}, true);
    const storageActions = node("div", undefined, "ed-actions");storageActions.append(remember, sessionOnly);
    storage.append(storageTitle, storageText, storageActions);

    const done = node("section");done.id = "backup-done";
    const doneTitle = node(compact ? "h2" : "h3", "");doneTitle.id = "backup-done-title";doneTitle.tabIndex = -1;
    const doneText = node("p", "");doneText.id = "backup-done-text";
    const doneSummary = node("div", undefined, "eb-summary");doneSummary.id = "backup-done-summary";
    const testRestore = button("backup-test-restore", "Gespeicherte Sicherung prüfen", startVerification, true);
    const again = button("backup-again", compact ? "Andere Sicherung öffnen" : "Zur Auswahl", () => reset());
    const doneActions = node("div", undefined, "ed-actions");doneActions.append(testRestore, again);
    done.append(doneTitle, doneText, doneSummary, doneActions);
    const back = button("backup-back", "Zurück", close);
    if (compact) root.append(heading, step, status, choice, preparing, exportPanel, importPanel, unlockPanel, review, storage, done, back, privacy);
    else root.append(heading, step, privacy, status, choice, preparing, exportPanel, importPanel, unlockPanel, review, storage, done, back);
    container.append(root);

    function discard(id) {
      if (typeof id !== "string" || id.length > 200) return;
      try { Promise.resolve(port.discard(id)).catch(() => {}); } catch {}
    }
    function cancelWork() {
      generation++;request?.abort();request = null;browseGeneration = -1;
      const previous = previewId;previewId = null;discard(previous);
    }
    function clearSensitive() {
      preparedText = rescueCode = encryptedText = preparedSummary = previewSummary = null;
      unlockError = null;
      rescue.textContent = enteredEcho.textContent = "";suffix.value = entered.value = fileInput.value = "";
      kept.checked = confirm.checked = showCode.checked = false;entered.type = "password";
      exportSummary.replaceChildren();reviewSummary.replaceChildren();doneSummary.replaceChildren();
      completionText = "";
      completionScope = "Die Angaben";
      completionPhotosPending = false;
      completionExample = false;
      completionHistory = false;
      storageText.textContent = storageExplanation;
      storageUncertain = false;sessionOnly.textContent = "Nur für diese Sitzung";
    }
    function reset(message = "") {
      if (!active || ["saving", "committing", "remembering"].includes(phase)) return;
      if (compact) {cancelWork();clearSensitive();phase = "choice";startImport();if (message) status.textContent = message;return;}
      cancelWork();clearSensitive();phase = "choice";status.textContent = message;paint();heading.focus();
    }
    function close() {
      if (!active || ["saving", "committing", "remembering"].includes(phase)) return;
      cancelWork();clearSensitive();
      if (typeof onClose === "function") onClose();else reset();
    }
    function begin(next) {
      if (compact) privacy.open = false;
      more.open = false;
      cancelWork();request = new AbortController();phase = next;paint();
      return {id:generation,signal:request.signal};
    }
    function current(task) {return active && task.id === generation && !task.signal.aborted;}
    function describe(value, target) {
      const rows = [];
      if (value.kind === "consumption-history") {
        rows.push(node("p",value.exampleProfileId==="netz-noe"?"Beispiel: Netz Niederösterreich":"Beispiel: Wiener Netze"));
        rows.push(node("p",value.dayCount+" gespeicherte Beispieltage","eb-example"));
        if(value.meterLabel)rows.push(node("p","Beispielzähler "+value.meterLabel));
        rows.push(node("p",value.alreadyPresent===true ? "Gleiche Tage sind bereits vorhanden. Die tägliche Einstellung dieses Geräts bleibt unverändert." : "Tägliche Aktualisierung auf neuem Gerät ausgeschaltet."),
          node("p","Keine Verträge, Fotos oder Zugangsschlüssel enthalten."),node("p","Ältere Tages- und Vergleichswerte werden nicht übernommen."));
        if(value.expiredDays)rows.push(node("p",value.expiredDays+" ältere Verbrauchstage sind abgelaufen."));
        target.replaceChildren(...rows);return;
      }
      if (compact) {
        if (value.example) rows.push(node("p", "Beispiel · nur zum Üben", "eb-example"));
        if (value.meterLabel) rows.push(node("p", "Zählpunkt " + value.meterLabel));
        if (value.kind === "household") {
          const photos = value.photoCount === 1 ? "1 Zählerfoto" : value.photoCount ? value.photoCount + " Zählerfotos" : "Keine Zählerfotos";
          rows.push(node("p", photos + (value.dayCount ? " · " + value.dayCount + (value.dayCount === 1 ? " Verbrauchstag" : " Verbrauchstage") : !value.hasContract ? " · Einstellungen" : ""), "eb-summary-count"));
          if (value.hasContract) rows.push(node("p", "Vertrag und Einstellungen"));
        } else rows.push(node("p", value.meterLabel ? "Zählpunkt und Netzbetreiber" : "Keine Anschlussangaben"));
        if (value.expiredDays) rows.push(node("p", value.expiredDays + " ältere Verbrauchstage sind abgelaufen."));
        target.replaceChildren(...rows);return;
      }
      rows.push(node("p", value.example ? "Erfundene Beispieldaten – nur zum Üben" : value.kind === "invoice-setup" ? "Deine Anschlussvorbereitung" : "Deine lokale Übersicht"));
      const date = new Intl.DateTimeFormat("de-AT", {day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Vienna"}).format(new Date(value.createdAt));
      rows.push(node("p", "Sicherung vom " + date));
      if (value.meterLabel) rows.push(node("p", "Zählpunkt: " + value.meterLabel));
      if (value.kind === "household") rows.push(node("p", value.dayCount === 1 ? "1 Verbrauchstag enthalten" : value.dayCount + " Verbrauchstage enthalten"), node("p", value.hasContract ? "Vertragsangaben enthalten" : "Keine Vertragsangaben enthalten"));
      else rows.push(node("p", value.meterLabel ? "Zählpunkt und Netzbetreiber enthalten. Keine Verbrauchswerte und kein Altprofil." : "Keine Anschlussangaben enthalten. Keine Verbrauchswerte und kein Altprofil."));
      if (value.kind === "household") rows.push(node("p", "Einstellungen enthalten"));
      if (value.kind === "household") rows.push(node("p", value.photoCount === 1 ? "1 Zählerfoto enthalten" : value.photoCount + " Zählerfotos enthalten"));
      if (value.photoCount > 0) rows.push(node("p", "Fotos und Zählerangaben liegen gemeinsam in dieser verschlüsselten Sicherung."));
      if (value.expiredDays) rows.push(node("p", value.expiredDays + " ältere Verbrauchstage sind abgelaufen und werden nicht wiederhergestellt."));
      target.replaceChildren(...rows);
    }
    function paint() {
      if (!active) return;
      const busy = ["preparing", "reading", "decrypting", "saving", "committing", "remembering"].includes(phase);
      root.setAttribute("aria-busy", String(busy));
      step.textContent = ({choice:"",preparing:"Sicherung vorbereiten",export:"1. Rettungscode aufbewahren",saving:"2. Datei speichern",import:"1. Datei auswählen",reading:"Datei wird gelesen",unlock:"2. Rettungscode eingeben",decrypting:"Datei wird geprüft",review:"3. Inhalte bestätigen",committing:"Wiederherstellung läuft",storage:"4. Speichern auf diesem Gerät",remembering:"Speichern auf diesem Gerät",done:""})[phase] || "";
      if (compact) step.textContent = ({import:"1 von 3 · Datei",reading:"1 von 3 · Datei",unlock:"2 von 3 · Code",decrypting:"2 von 3 · Code",review:"3 von 3 · Prüfen",committing:"3 von 3 · Übernehmen",storage:"Übernommen",remembering:"Speichern",done:"Fertig"})[phase] || "";
      choice.hidden = phase !== "choice";preparing.hidden = !busy;exportPanel.hidden = !["export", "saving"].includes(phase);
      importPanel.hidden = phase !== "import";unlockPanel.hidden = !["unlock", "decrypting"].includes(phase);
      review.hidden = !["review", "committing"].includes(phase);done.hidden = phase !== "done";
      storage.hidden = !["storage", "remembering"].includes(phase);
      sessionOnly.disabled = remember.disabled = phase !== "storage";
      const correct = rescueCode && cleanCode(suffix.value) === cleanCode(rescueCode).slice(-8);
      save.disabled = phase !== "export" || !kept.checked || !correct;
      exportHint.textContent = !correct ? "Gib die letzten zwei Gruppen ein. Erst dann kannst du die Datei speichern." : !kept.checked ? "Bestätige noch, dass du den Code getrennt aufbewahrst." : "Der Code ist geprüft. Jetzt kannst du die Datei speichern.";
      suffix.disabled = kept.disabled = phase !== "export";
      entered.disabled = showCode.disabled = otherFile.disabled = phase !== "unlock";
      entered.type = showCode.checked ? "text" : "password";
      enteredEcho.hidden = !showCode.checked || phase !== "unlock";
      enteredEcho.textContent = showCode.checked && phase === "unlock" ? (cleanCode(entered.value).match(/.{1,4}/g) || []).join(" ") : "";
      unlock.disabled = phase !== "unlock" || !codeShape.test(cleanCode(entered.value));
      unlockHint.textContent = unlockError ? unlockError.message : !entered.value ? "Gib den Rettungscode von deinem Zettel ein." : codeShape.test(cleanCode(entered.value)) ? "Der Code ist vollständig. Wähle „Datei prüfen“." : "Prüfe die neun Gruppen mit je vier Zeichen. Leerzeichen und Bindestriche sind erlaubt.";
      if (unlockError) entered.setAttribute("aria-invalid", String(unlockError.invalid));else entered.removeAttribute("aria-invalid");
      if (unlockError?.invalid) entered.setAttribute("aria-errormessage", unlockHint.id);else entered.removeAttribute("aria-errormessage");
      const emptyHistory=previewSummary?.kind==="consumption-history"&&previewSummary.dayCount===0;
      confirm.disabled = phase !== "review" || emptyHistory;commit.disabled = phase !== "review" || !confirm.checked || emptyHistory;
      back.disabled = cancel.disabled = ["saving", "committing", "remembering"].includes(phase);
      testRestore.hidden = done.getAttribute("data-exported") !== "true";
      if (compact) {
        again.hidden = !completionPhotosPending;
        again.textContent = "Fotos erneut übernehmen";
        back.textContent = phase === "done" ? completionHistory ? "Verbrauchstage ansehen" : completionExample ? "Zur Startseite" : "Übersicht öffnen" : ["storage", "remembering"].includes(phase) ? "Später entscheiden" : "Abbrechen";
        back.className = "ed-button" + (phase === "done" ? " ed-primary" : " eb-secondary");
      }
      if (!compact) back.textContent=phase==="done"&&completionHistory?"Verbrauchstage ansehen":"Zurück";
    }
    async function startExport(example) {
      if (!active || phase !== "choice" || options.restoreOnly === true) return;
      clearSensitive();const task = begin("preparing");status.textContent = "Die Sicherung wird auf diesem Gerät vorbereitet …";
      try {
        const prepared = await port.prepare({example:Boolean(example)});
        if (!current(task)) return;
        if (typeof prepared?.text !== "string" || !prepared.text.length || prepared.text.length > MAX_TEXT) throw new Error("invalid-backup-payload");
        if (files && Number.isSafeInteger(files.maxPlaintextBytes) && files.maxPlaintextBytes > 0 &&
            (prepared.text.length > files.maxPlaintextBytes || new TextEncoder().encode(prepared.text).byteLength > files.maxPlaintextBytes))
          throw Object.assign(new Error("backup-resource-limit"),{code:"backup-resource-limit"});
        const checked = summary(prepared.summary);
        if (port.mode === "history" ? checked.kind!=="consumption-history"||!checked.example : checked.example !== Boolean(example) || (port.mode === "example" && !checked.example)) throw new Error("invalid-backup-scope");
        const code = await crypt.createCode({signal:task.signal});
        if (!current(task)) return;
        if (typeof code !== "string" || !codeShape.test(cleanCode(code))) throw new Error("invalid-backup-code");
        preparedText = prepared.text;preparedSummary = checked;rescueCode = code;
        rescue.textContent = cleanCode(code).match(/.{4}/g).join(" ");describe(checked, exportSummary);
        request = null;phase = "export";status.textContent = "Es wurde noch keine Sicherungsdatei gespeichert.";paint();exportTitle.focus();
      } catch (failure) {
        if (!current(task)) return;
        let code;
        try {
          const field = failure && typeof failure === "object" ? Object.getOwnPropertyDescriptor(failure, "code") : null;
          if (field && Object.hasOwn(field, "value") && typeof field.value === "string") code = field.value;
        } catch (_) { /* Never read an error getter or show raw diagnostics. */ }
        reset(code === "backup-resource-limit" ? RESOURCE_MESSAGE : port.mode === "history" && code === "history-backup-empty"
          ? "Noch keine Verbrauchstage gespeichert. Schließe die Sicherung und speichere zuerst den Verlauf unter „Beispielhistorie auf diesem Gerät“."
          : "Die Sicherung konnte nicht vorbereitet werden. Deine Daten wurden nicht verändert.");
      }
    }
    function revoke(url) {
      const timer = downloads.get(url);if (timer !== undefined) clearTimeout(timer);
      downloads.delete(url);try {URL.revokeObjectURL(url);} catch {}
    }
    async function browserSave(text) {
      const blob = new Blob([text], {type:"application/octet-stream"});
      if (blob.size > limit) throw new Error("oversized-backup");
      const url = URL.createObjectURL(blob);
      try {
        const link = node("a");link.href = url;link.download = FILE_NAME;link.hidden = true;root.append(link);
        try {link.click();} finally {link.remove();}
        downloads.set(url, setTimeout(() => revoke(url), 30000));
        return {downloadRequested:true};
      } catch (error) {revoke(url);throw error;}
    }
    async function saveBackup() {
      if (!active || phase !== "export" || !kept.checked || !rescueCode || cleanCode(suffix.value) !== cleanCode(rescueCode).slice(-8)) return;
      const task = begin("saving");status.textContent = "Die Datei wird verschlüsselt …";
      let stage = "encrypt";
      try {
        const encrypted = await crypt.seal(preparedText, rescueCode, {signal:task.signal});
        if (!current(task)) return;
        if (typeof encrypted !== "string") throw new Error("invalid-backup-file");
        if (encrypted.length > limit) throw Object.assign(new Error("backup-resource-limit"),{code:"backup-resource-limit"});
        stage = "file";
        const result = await (files ? files.save(encrypted, {signal:task.signal}) : browserSave(encrypted));
        if (!current(task)) return;
        if (result?.cancelled === true) {phase = "export";request = null;status.textContent = "Speichern abgebrochen. Wähle „Verschlüsselte Datei speichern“, um einen lokalen Speicherort auszuwählen.";paint();save.focus();return;}
        if (result?.saved !== true && result?.downloadRequested !== true) throw new Error("unconfirmed-backup-save");
        const example = preparedSummary.example,history = preparedSummary.kind==="consumption-history";
        // Keep only a digest of the encrypted file for the optional read-back.
        // The rescue code and plaintext are cleared before the hash completes.
        clearSensitive();
        const digest = await fingerprint(encrypted);
        if (!current(task)) return;
        savedFingerprint = digest;request = null;phase = "done";done.setAttribute("data-exported", "true");
        doneTitle.textContent = result.saved === true ? "Sicherungsdatei gespeichert" : "Download angefordert";
        doneText.textContent = result.saved === true ? "Bewahre die Datei und den Rettungscode getrennt auf. Wähle die gespeicherte Datei jetzt noch einmal aus und prüfe sie mit deinem aufbewahrten Code. Dabei wird nichts wiederhergestellt." : "Prüfe in deinen Downloads, ob die Datei gespeichert wurde. Die App kann das im Browser nicht feststellen. Wähle die Datei danach zum Prüfen neu aus. Dabei wird nichts wiederhergestellt. Bewahre Datei und Rettungscode getrennt auf.";
        if (history) doneText.textContent += " Diese Datei enthält gespeicherte erfundene Verbrauchstage. Sie werden getrennt von deinen Haushaltsdaten wiederhergestellt; die tägliche Aktualisierung wird auf einem neuen Gerät nicht eingeschaltet.";
        else if (example) doneText.textContent += " Diese Datei enthält nur erfundene Daten. Beim Wiederherstellen wird ausschließlich die Übung geöffnet.";
        status.textContent = "";paint();doneTitle.focus();
      } catch (failure) {if (current(task)) {request = null;phase = "export";status.textContent = saveFailure(failure, stage);paint();}}
    }
    async function fingerprint(text) {
      try {
        const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
        return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
      } catch (_) {return null;}
    }
    function startVerification() {startImport("verify");}
    function startImport(next = "restore") {
      if (!active || !["choice", "done", "unlock"].includes(phase)) return;
      cancelWork();clearSensitive();purpose = next === "verify" ? "verify" : "restore";phase = "import";
      importTitle.textContent = compact ? "Deine Sicherung" : purpose === "verify" ? "Gespeicherte Datei zum Prüfen auswählen" : "Sicherungsdatei auswählen";
      status.textContent = compact ? "" : purpose === "verify" ? "Nur prüfen: Deine Datei wird gelesen und entschlüsselt. Deine gespeicherten Angaben werden weder geöffnet noch verändert." : "Es wird noch nichts geändert.";
      paint();importTitle.focus();
    }
    async function chooseBackup() {
      if (!active || phase !== "import") return;
      if (!files) {browseGeneration = generation;fileInput.value = "";fileInput.click();return;}
      const task = begin("reading");status.textContent = "Wähle die Sicherungsdatei auf diesem Gerät.";
      try {
        const text = await files.open({signal:task.signal});
        if (!current(task)) return;
        if (text === null) {request = null;phase = "import";status.textContent = "Keine Datei ausgewählt. Wähle „Sicherungsdatei auswählen“, um weiterzumachen.";paint();chooseFile.focus();return;}
        acceptEncrypted(text, task);
      } catch (failure) {if (current(task)) {request = null;phase = "import";status.textContent = resourceFailure(failure) ? RESOURCE_MESSAGE : "Die Datei konnte nicht gelesen werden. Wähle die Sicherungsdatei erneut aus.";paint();chooseFile.focus();}}
    }
    function acceptEncrypted(text, task) {
      if (!current(task)) return;
      if (typeof text !== "string" || !text.length || text.length > limit) throw new Error("invalid-backup-file");
      encryptedText = text;request = null;phase = "unlock";status.textContent = compact ? "" : "Die Datei ist ausgewählt. Deine Daten wurden nicht verändert.";paint();unlockTitle.focus();
    }
    fileInput.addEventListener("change", () => {
      if (!active || phase !== "import" || browseGeneration !== generation) {
        if (phase !== "reading") fileInput.value = "";
        return;
      }
      const selected = fileInput.files, file = selected?.length === 1 ? selected[0] : null;
      if (!file) {fileInput.value = "";status.textContent = "Keine Datei ausgewählt. Wähle „Sicherungsdatei auswählen“, um weiterzumachen.";chooseFile.focus();return;}
      if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > limit || typeof file.text !== "function" || typeof file.name !== "string" || !/\.eaa-backup$/i.test(file.name)) {
        fileInput.value = "";status.textContent = "Bitte wähle eine Sicherungsdatei mit der Endung .eaa-backup bis " + Math.floor(limit / 1024 / 1024) + " MiB.";return;
      }
      const task = begin("reading");status.textContent = "Die Datei wird auf diesem Gerät gelesen …";
      // Keep the selected File attached until reading finishes, so native-backed
      // picker lifetime does not depend on an early reset. Clear only this generation.
      Promise.resolve().then(() => current(task) ? file.text() : null).then(text => {if (current(task)) acceptEncrypted(text, task);}).catch(() => {
        if (current(task)) {request = null;phase = "import";status.textContent = "Die Sicherungsdatei konnte nicht gelesen werden. Wähle sie erneut aus.";paint();chooseFile.focus();}
      }).finally(() => {
        if (active && task.id === generation) fileInput.value = "";
      });
    });
    fileInput.addEventListener("cancel", () => {
      if (!active || phase !== "import" || browseGeneration !== generation) return;
      fileInput.value = "";
      status.textContent = "Keine Datei ausgewählt. Wähle „Sicherungsdatei auswählen“, um weiterzumachen.";
      chooseFile.focus();
    });
    async function openBackup() {
      if (!active || phase !== "unlock" || !encryptedText || !codeShape.test(cleanCode(entered.value))) return;
      unlockError = null;
      let code = entered.value;entered.value = enteredEcho.textContent = "";showCode.checked = false;
      const task = begin("decrypting");status.textContent = "Die Sicherung wird auf diesem Gerät geprüft …";
      let candidate = null;
      try {
        if (await crypt.validateCode(code, {signal:task.signal}) !== true) throw new Error("invalid-backup-code");
        if (!current(task)) return;
        let text = await crypt.open(encryptedText, code, {signal:task.signal});code = null;
        if (!current(task)) return;
        if (typeof text !== "string" || !text.length || text.length > MAX_TEXT) throw new Error("invalid-backup-payload");
        if (purpose === "verify") {
          const inspected = await port.inspect(text, {signal:task.signal});text = null;
          if (!current(task)) return;
          const checked = summary(inspected?.summary);
          const selectedFingerprint = savedFingerprint ? await fingerprint(encryptedText) : null;
          if (!current(task)) return;
          clearSensitive();request = null;phase = "done";done.removeAttribute("data-exported");
          const matched = savedFingerprint && selectedFingerprint ? savedFingerprint === selectedFingerprint : null;
          doneTitle.textContent = matched === false ? "Andere Sicherungsdatei geprüft" : "Sicherung erfolgreich geprüft";
          doneText.textContent = matched === false ? "Diese Datei lässt sich mit deinem Rettungscode öffnen und enthält gültige Sicherungsdaten. Sie ist jedoch eine andere Datei als die soeben erstellte Sicherung. Die soeben erstellte Datei wurde damit noch nicht geprüft." : matched === true ? "Die neu ausgewählte Datei stimmt mit der soeben erstellten Sicherung überein. Dein aufbewahrter Rettungscode öffnet sie, und die enthaltenen Angaben sind gültig." : "Die ausgewählte Datei lässt sich mit deinem Rettungscode öffnen und enthält gültige Sicherungsdaten. Ein Vergleich mit einer zuvor erstellten Datei ist hier nicht verfügbar.";
          doneText.textContent += " Es wurde nichts übernommen. Deine gespeicherten Angaben wurden nicht geöffnet oder verändert.";
          describe(checked, doneSummary);status.textContent = "";paint();doneTitle.focus();return;
        }
        candidate = await port.preview(text);text = null;
        if (!current(task)) {discard(candidate?.id);return;}
        if (typeof candidate?.id !== "string" || !/^[a-f0-9]{32}$/.test(candidate.id)) throw new Error("invalid-backup-preview");
        const checked = summary(candidate.summary);
        if (port.mode === "example" && !checked.example) throw new Error("invalid-backup-scope");
        previewId = candidate.id;previewSummary = checked;encryptedText = null;request = null;phase = "review";
        describe(checked, reviewSummary);
        replaceNote.textContent = checked.example ? "Nur die Übung wird wiederhergestellt. Deine eigenen Daten bleiben unverändert." : checked.replacesExisting ? (checked.kind === "invoice-setup" ? "Die hier vorhandenen Anschlussangaben werden ersetzt. Eine Datenverbindung wird dadurch nicht eingerichtet." : "Die hier gespeicherte Übersicht wird durch diese Sicherung ersetzt. Die beiden Datenbestände werden nicht vermischt.") : "Die geprüften Angaben werden in diese Ansicht übernommen. Eine Datenverbindung wird dadurch nicht eingerichtet.";
        confirmText.textContent = checked.example ? "Ich möchte die Wiederherstellung mit diesen Beispieldaten ausprobieren." : checked.replacesExisting ? "Ich möchte die hier gespeicherten Angaben durch diese Sicherung ersetzen." : "Ich möchte diese geprüften Angaben wiederherstellen.";
        if (checked.photoCount > 0) {
          replaceNote.textContent += " Vorhandene Zählerfotos bleiben erhalten. Die Fotos aus dieser Sicherung werden ergänzt. Bereits vorhandene identische Fotos werden übersprungen. Die übernommenen Fotos bleiben verschlüsselt auf diesem Gerät, auch wenn du die Übersicht nur für diese Sitzung nutzt.";
          confirmText.textContent += checked.photoCount === 1 ? " Das enthaltene Zählerfoto darf verschlüsselt auf diesem Gerät gespeichert werden." : " Die " + checked.photoCount + " enthaltenen Zählerfotos dürfen verschlüsselt auf diesem Gerät gespeichert werden.";
        }
        if (compact) {
          replaceNote.textContent = checked.example ? "Dies ist eine Übung. Eigene Daten bleiben unverändert."
            : checked.replacesExisting ? (checked.kind === "invoice-setup" ? "Vorhandene Anschlussangaben werden ersetzt." : "Vorhandene Haushaltsangaben werden ersetzt.") : "";
          if (!checked.example && checked.photoCount > 0) replaceNote.textContent += (replaceNote.textContent ? " " : "") + "Vorhandene Fotos bleiben erhalten.";
          replaceNote.hidden = !replaceNote.textContent;
          confirmText.textContent = checked.example ? "Dieses Beispiel wiederherstellen." : checked.replacesExisting ? "Vorhandene Angaben ersetzen." : "Angaben übernehmen.";
          if (checked.photoCount > 0) confirmText.textContent += checked.photoCount === 1 ? " Foto dauerhaft verschlüsselt speichern." : " " + checked.photoCount + " Fotos dauerhaft verschlüsselt speichern.";
        }
        commit.textContent = checked.example ? "Übung wiederherstellen" : "Jetzt wiederherstellen";
        if (checked.kind === "consumption-history") {
          replaceNote.hidden=false;
          replaceNote.textContent=checked.alreadyPresent ? "Gleiche Beispieltage sind bereits vorhanden. Die tägliche Einstellung dieses Geräts bleibt unverändert." : "Nur diese Beispieltage werden verschlüsselt gespeichert. Deine Haushaltsdaten bleiben unverändert. Die tägliche Aktualisierung bleibt auf einem neuen Gerät ausgeschaltet.";
          confirmText.textContent="Diese Beispieltage verschlüsselt auf diesem Gerät speichern.";
          commit.textContent="Verbrauchstage übernehmen";
          if(checked.dayCount===0){replaceNote.textContent="Keine aktuellen Verbrauchstage zum Übernehmen. Es wird nichts gespeichert.";confirmText.textContent="Wähle eine neuere Sicherungsdatei.";}
        }
        status.textContent = compact ? "" : "Die Datei wurde geprüft. Erst deine Bestätigung übernimmt die Angaben.";paint();reviewTitle.focus();
      } catch (failure) {
        code = null;
        discard(candidate?.id);
        if (!current(task)) return;
        if (canOpenHousehold && failure?.code === "backup-scope-unavailable") {
          reset("Datei und Rettungscode sind gültig. Diese Sicherung gehört zu deiner eigenen Übersicht. Wähle „Haushaltssicherung wiederherstellen“ und öffne dort dieselbe Datei erneut.");
          ownRestore.focus();
          return;
        }
        if (failure?.code === "backup-photos-unavailable") {
          request = null;phase = "unlock";
          status.textContent = "Diese Sicherung enthält Zählerfotos. Öffne sie mit einer aktuellen Android-Version von Energie Agent Austria, die Fotos wiederherstellen kann. Deine Daten wurden nicht verändert.";
          unlockError = {message:"Zählerfotos benötigen eine aktuelle Android-App.",invalid:false};
          paint();entered.focus();return;
        }
        request = null;phase = "unlock";status.textContent = "Die Sicherung konnte nicht geöffnet werden. Gib den Rettungscode von deinem Zettel erneut ein. Deine Daten wurden nicht verändert.";
        unlockError = {message:"Öffnen nicht möglich. Prüfe Datei und Rettungscode.",invalid:true};paint();entered.focus();
      }
    }
    async function commitBackup() {
      if (!active || phase !== "review" || !confirm.checked || !previewId || !previewSummary) return;
      // Do not discard the accepted preview when opening this commit operation.
      request?.abort();request = new AbortController();generation++;const task = {id:generation,signal:request.signal};
      const id = previewId, restoredSummary = previewSummary, example = restoredSummary.example;previewId = null;phase = "committing";status.textContent = "Die geprüften Angaben werden übernommen …";paint();
      try {
        const result = await port.commit(id, {confirmed:true,signal:task.signal});
        if (!current(task)) return;
        const photos = result?.photos;
        const photosConfirmed = photos && Number.isInteger(photos.imported) && photos.imported >= 0 && photos.imported <= 20 &&
          Number.isInteger(photos.skipped) && photos.skipped >= 0 && photos.skipped <= 20 &&
          Number.isInteger(photos.total) && photos.total >= photos.imported && photos.total <= 20 &&
          photos.imported + photos.skipped === restoredSummary.photoCount;
        const photosPending = !example && (result?.photosPending === true || (restoredSummary.photoCount > 0 && !photosConfirmed));
        let photoCompletion = photosPending ? " Die Wiederherstellung der Zählerfotos konnte noch nicht vollständig bestätigt werden. Öffne dieselbe Sicherung erneut, um die Fotos noch einmal zu übernehmen. Vorhandene Fotos bleiben erhalten."
          : !example && restoredSummary.photoCount > 0 ? " Zählerfotos: " + photos.imported + " ergänzt, " + photos.skipped + " bereits vorhanden. Die übernommenen Fotos sind verschlüsselt auf diesem Gerät gespeichert."
          : "";
        if (compact) photoCompletion = photosPending ? " Fotos noch prüfen. Öffne dieselbe Sicherung erneut. Vorhandene Fotos bleiben erhalten."
          : !example && restoredSummary.photoCount > 0 ? " Zählerfotos: " + photos.imported + " ergänzt, " + photos.skipped + " bereits vorhanden. Die Fotos sind dauerhaft verschlüsselt gespeichert." : "";
        clearSensitive();request = null;phase = "done";done.removeAttribute("data-exported");
        completionPhotosPending = photosPending;
        completionExample = example;
        if (restoredSummary.kind === "consumption-history") {
          if((result?.exampleProfileId||"wienernetze")!==restoredSummary.exampleProfileId)throw new Error("invalid-history-result");
          if (result?.kind!=="consumption-history"||typeof result.restored!=="boolean"||typeof result.paused!=="boolean"||
            !Number.isInteger(result.imported)||!Number.isInteger(result.skipped)||result.imported<0||result.skipped<0||result.imported+result.skipped>30) throw new Error("invalid-history-result");
          completionHistory=result.restored;
          doneTitle.textContent=result.restored ? result.alreadyPresent ? "Verbrauchstage bereits vorhanden" : "Verbrauchstage übernommen" : "Keine aktuellen Verbrauchstage enthalten";
          doneText.textContent=result.restored ? result.imported+" Beispieltage ergänzt, "+result.skipped+" bereits vorhanden. Die Verbrauchstage liegen verschlüsselt auf diesem Gerät. "+(result.alreadyPresent ? "Die tägliche Einstellung dieses Geräts bleibt unverändert." : "Die tägliche Aktualisierung ist ausgeschaltet. Du kannst sie später bewusst einschalten.") : "Alle enthaltenen Verbrauchstage sind abgelaufen oder die Datei ist leer. Es wurde nichts gespeichert.";
          doneText.textContent+=" Ältere Tages- und Vergleichswerte werden nicht übernommen. Haushaltsdaten, Verträge und Zählerfotos bleiben unverändert.";
          status.textContent="";paint();doneTitle.focus();
          if(typeof onRestored==="function"){try{Promise.resolve(onRestored(result)).catch(()=>{});}catch{}}
          return;
        }
        doneTitle.textContent = example ? "Übung gelungen" : photosPending ? "Übersicht übernommen · Fotos noch prüfen" : "Wiederherstellung abgeschlossen";
        doneText.textContent = example ? "Die Beispieldaten wurden in der getrennten Übung wiederhergestellt. Deine eigenen Daten wurden nicht verändert." : "Die Haushaltsangaben wurden in dieser Ansicht wiederhergestellt. Zugänge zu Netzbetreibern und Zusatzagenten richtest du bei Bedarf getrennt neu ein.";
        if (example && Number.isInteger(result?.dayCount) && result.dayCount >= 0 && result.dayCount <= 32) {
          doneText.textContent += " " + result.dayCount + " Verbrauchstage wurden aus der Datei übernommen. Die Übung bleibt nur für diese Sitzung und wird nicht gespeichert.";
          const sample = result.practice;
          if (sample && typeof sample.date === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(sample.date) &&
              Number.isFinite(sample.totalKwh) && sample.totalKwh >= 0 && sample.totalKwh <= 1000000000 &&
              Number.isInteger(sample.receivedIntervals) && sample.receivedIntervals >= 0 && sample.receivedIntervals <= 100 &&
              [92,96,100].includes(sample.expectedIntervals) && sample.receivedIntervals <= sample.expectedIntervals) {
            const date = new Date(sample.date + "T12:00:00Z");
            if (Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === sample.date) {
              const label = new Intl.DateTimeFormat("de-AT",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Vienna"}).format(date);
              doneText.textContent += " Letzter ausgewerteter Beispieltag: " + label + ", " + new Intl.NumberFormat("de-AT",{maximumFractionDigits:2}).format(sample.totalKwh) + " kWh. Vorhanden: " + sample.receivedIntervals + " von " + sample.expectedIntervals + " Viertelstunden.";
            }
          }
        }
        if (!example) {
          const count = Number.isInteger(result?.dayCount) && result.dayCount >= 0 && result.dayCount <= 32 ? result.dayCount : restoredSummary.dayCount;
          const expired = Number.isInteger(result?.expiredDays) && result.expiredDays >= 0 && result.expiredDays <= 32 ? result.expiredDays : restoredSummary.expiredDays;
          doneText.textContent += restoredSummary.kind === "invoice-setup" ? (restoredSummary.meterLabel ? " Übernommen wurden die Anschlussangaben: Zählpunkt und Netzbetreiber. Diese Datei enthält keine Verbrauchstage." : " Die Anschlussvorbereitung aus der Datei wurde übernommen. Es waren keine Anschlussangaben und keine Verbrauchstage enthalten.") : " Übernommen wurde die lokale Übersicht mit " + count + (count === 1 ? " Verbrauchstag" : " Verbrauchstagen") + (restoredSummary.hasContract ? ", Vertragsangaben und Einstellungen." : " und Einstellungen. Es waren keine Vertragsangaben enthalten.");
          if (expired) doneText.textContent += " " + expired + " ältere Verbrauchstage waren abgelaufen und wurden nicht übernommen.";
          if (compact) doneText.textContent = (restoredSummary.kind === "invoice-setup" ? "Anschlussangaben übernommen." : count ? count + (count === 1 ? " Verbrauchstag" : " Verbrauchstage") + (restoredSummary.hasContract ? ", Vertrag und Einstellungen übernommen." : " und Einstellungen übernommen.") : restoredSummary.hasContract ? "Vertrag und Einstellungen übernommen." : "Einstellungen übernommen.") + (expired ? " " + expired + " ältere Verbrauchstage sind abgelaufen." : "");
          doneText.textContent += photoCompletion;
          storageText.textContent = storageExplanation + photoCompletion;
          completionText = doneText.textContent;
          completionScope = restoredSummary.photoCount > 0 ? "Die Haushaltsangaben" : "Die Angaben";
          doneText.textContent += compact ? result?.remembered === true ? " Haushaltsangaben auf diesem Gerät gespeichert." : result?.remembered === false ? " Haushaltsangaben nur für diese Sitzung." : " Dauerhafte Haushaltsablage unbestätigt. Bitte prüfe die Speichereinstellung."
            : result?.remembered === true ? " " + completionScope + " sind auf diesem Gerät gespeichert." : result?.remembered === false ? " " + completionScope + " bleiben nur in dieser Sitzung. Beim Schließen können sie verloren gehen." : " Ob die Haushaltsangaben dauerhaft gespeichert wurden, konnte nicht bestätigt werden. Prüfe die Speichereinstellung in deiner Übersicht.";
          if (result?.remembered === false && restoredSummary.kind === "household" && typeof onRememberRestored === "function") phase = "storage";
        }
        status.textContent = "";paint();doneTitle.focus();
        if (typeof onRestored === "function") {try {Promise.resolve(onRestored(result)).catch(() => {});} catch {}}
        if (phase === "storage") storageTitle.focus();
      } catch (_) {
        discard(id);
        if (current(task)) {clearSensitive();request = null;phase = "choice";status.textContent = "Die Wiederherstellung konnte nicht bestätigt werden. Öffne deine Übersicht und prüfe den Stand, bevor du es erneut versuchst.";paint();heading.focus();}
      }
    }
    function finishStorage(remembered) {
      if (!active || !["storage", "remembering"].includes(phase)) return;
      request = null;phase = "done";
      doneText.textContent = completionText + (remembered ? " " + completionScope + " sind auf diesem Gerät gespeichert." : storageUncertain ? " Die dauerhafte Speicherung der Haushaltsangaben ist weiterhin unbestätigt. Prüfe die Speichereinstellung in deiner Übersicht, bevor du die App schließt." : " Du hast „Nur für diese Sitzung“ gewählt. " + completionScope + " wurden nicht dauerhaft gespeichert und können beim Schließen verloren gehen.");
      if (compact) doneText.textContent = completionText + (remembered ? " Haushaltsangaben auf diesem Gerät gespeichert." : storageUncertain ? " Dauerhafte Haushaltsablage unbestätigt. Bitte prüfe die Speichereinstellung." : " Haushaltsangaben nur für diese Sitzung.");
      completionText = "";status.textContent = "";paint();doneTitle.focus();
    }
    async function rememberRestored() {
      if (!active || phase !== "storage" || typeof onRememberRestored !== "function" || port.mode === "example") return;
      const task = begin("remembering");storageUncertain = true;status.textContent = "Die wiederhergestellten Angaben werden auf diesem Gerät gespeichert …";
      try {
        const result = await onRememberRestored({signal:task.signal,isActive:() => current(task)});
        if (!current(task)) return;
        if (result?.remembered !== true || result?.storageStatus === "unavailable") throw new Error("unconfirmed-storage");
        finishStorage(true);
      } catch (_) {
        if (current(task)) {request = null;phase = "storage";sessionOnly.textContent = "Ohne weiteren Speicherversuch abschließen";status.textContent = "Das dauerhafte Speichern konnte nicht bestätigt werden. Die Wiederherstellung wurde bereits übernommen. Prüfe deine Speichereinstellung in der Übersicht, bevor du die App schließt.";paint();storageTitle.focus();}
      }
    }
    entered.addEventListener("input", () => {if (unlockError) status.textContent = "";unlockError = null;paint();});
    for (const [el, event] of [[suffix,"input"],[kept,"change"],[showCode,"change"],[confirm,"change"]]) el.addEventListener(event, paint);
    if (options.restoreOnly === true) startImport();
    else if (options.autoCreate === true && port.mode === "history") {
      // Only a deliberate external history-export action opts into this path.
      // Mounting another scope or a neutral recovery entrance never reads data.
      void startExport(false);
    } else {paint();heading.focus();}
    return Object.freeze({requestClose:close,destroy() {
      if (!active) return;
      active = false;cancelWork();clearSensitive();
      savedFingerprint = null;
      for (const url of [...downloads.keys()]) revoke(url);
      root.remove();
    }});
  }
  globalThis.EnergyBackupView = Object.freeze({mount});
})();
