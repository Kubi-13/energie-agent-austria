(() => {
  "use strict";

  // The fragment never goes into a request URL. Remove it before any UI opens;
  // only the explicit confirmation below may pass it to the station client.
  let invitation = null;
  let pending = false;
  function capture() {
    if (!location.hash.startsWith("#koppeln=")) return pending;
    const match = /^#koppeln=([0-9a-f]{32})$/.exec(location.hash);
    history.replaceState(null, "", location.href.split("#")[0] + "#koppeln");
    // A second scan must not silently swap the invitation being confirmed.
    if (!pending && !document.getElementById("energy-prepared-dialog")) {
      invitation = match ? match[1] : null;
      pending = true;
    }
    return pending;
  }
  capture();
  if (location.hash === "#koppeln") pending = true;

  function node(tag, text, className) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    if (className) result.className = className;
    return result;
  }
  function button(label, action, primary = false) {
    const result = node("button", label, primary ? "es-primary" : "es-secondary");
    result.type = "button";
    result.addEventListener("click", action);
    return result;
  }
  function errorText(error) {
    const messages = {
      401: "Diese Verbindungskarte ist nicht mehr gültig. Bitte die helfende Person um eine neue Karte und scanne sie erneut.",
      409: "Diese Verbindung kann so nicht übernommen werden. Deine bisherigen Angaben bleiben erhalten. Bitte lass die Station und die Zuordnung zum Haushalt von der helfenden Person prüfen.",
      410: "Diese Verbindungskarte ist abgelaufen oder schon verwendet. Bitte die helfende Person um eine neue Karte und scanne sie erneut.",
      426: "Die Verbindung ist noch nicht sicher vorbereitet. Bitte lass die Station und das Tablet von der helfenden Person prüfen.",
      429: "Es gab zu viele Verbindungsversuche. Bitte warte eine Minute und versuche es noch einmal.",
      503: "Die Station ist noch nicht bereit. Bitte lass sie von der helfenden Person prüfen."
    };
    return messages[error?.status] || "Die Station antwortet gerade nicht. Prüfe, ob sie eingeschaltet ist und das Tablet im selben WLAN ist. Versuche es danach noch einmal.";
  }
  function open({onConfirm, onClose} = {}) {
    if (!pending || document.getElementById("energy-prepared-dialog")) return;
    const opener = document.activeElement;
    const dialog = node("dialog");
    dialog.id = "energy-prepared-dialog";
    dialog.className = "energy-setup-modal";
    dialog.setAttribute("aria-labelledby", "energy-prepared-title");
    const shell = node("div", undefined, "es-shell");
    const title = node("h2", "Dein Tablet verbinden");
    title.id = "energy-prepared-title";
    title.tabIndex = -1;
    const status = node("p");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    let working = false, succeeded = false;
    const finish = () => {
      if (working) return;
      invitation = null;
      pending = false;
      dialog.close();
    };
    const close = button("Schließen", finish);
    const top = node("div", undefined, "es-top");
    top.append(node("span", "Deine Lesestation"), close);
    shell.append(top, title);
    if (invitation) {
      shell.append(node("p", "Die Karte ist eingelesen. Bestätige, dass dieses Tablet deinen Stromverbrauch anzeigen darf."));
      const label = node("label", undefined, "es-remember");
      const remember = node("input");
      remember.type = "checkbox";
      remember.id = "prepared-remember";
      remember.checked = false;
      const description = node("span");
      description.append(node("strong", "Auf diesem Tablet merken"), node("span", "Speichert Zugang und Verbrauchsdaten. Beim nächsten Öffnen bist du wieder verbunden. Ohne Häkchen brauchst du nach dem Neuladen oder Schließen eine neue Karte."));
      label.append(remember, description);
      shell.append(label);
      const confirm = button("Dieses Tablet verbinden", async () => {
        if (working || !invitation) return;
        working = true;
        confirm.disabled = close.disabled = remember.disabled = true;
        status.textContent = "Das Tablet wird verbunden …";
        try {
          if (typeof onConfirm !== "function") throw Error();
          await onConfirm({invitation, remember: remember.checked});
          succeeded = true;
          working = false;
          finish();
        } catch (error) {
          status.textContent = errorText(error);
          working = false;
          confirm.disabled = close.disabled = remember.disabled = false;
          confirm.focus();
        }
      }, true);
      shell.append(confirm, status);
      const detail = node("details");
      detail.append(node("summary", "Welche Station wird verbunden?"), node("p", location.host), node("p", "Verwende nur die Karte, die für deine Lesestation vorbereitet wurde. Deine Messwerte bleiben im eigenen Haushalt."));
      shell.append(detail);
    } else {
      status.textContent = "Die Verbindungskarte fehlt oder ist unvollständig. Bitte scanne den QR-Code auf der aktuellen Karte mit der Kamera deines Tablets. Wenn das nicht hilft, bitte die helfende Person um eine neue Karte.";
      shell.append(status);
    }
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      finish();
    });
    dialog.addEventListener("close", () => {
      invitation = null;
      pending = false;
      dialog.remove();
      if (opener?.isConnected && !succeeded) opener.focus();
      if (!succeeded) onClose?.();
    }, {once: true});
    dialog.append(shell);
    document.body.append(dialog);
    dialog.showModal();
    title.focus();
  }
  globalThis.EnergyPrepared = Object.freeze({capture, hasPending: () => pending, open});
})();
