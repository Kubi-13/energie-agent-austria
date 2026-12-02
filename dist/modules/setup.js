(() => {
  "use strict";

  const steps = [
    ["Das brauchst du", "Einen passenden Lesekopf für deinen Wiener AM550, einen eingeschalteten Rechner und dein WLAN zu Hause. Der Lesekopf ist ein kleines Gerät, das außen am Zähler sitzt.", "Der Rechner sammelt die Werte. Das Tablet zeigt sie an. Eine Kamera oder die Zählernummer allein genügt dafür nicht."],
    ["Bei Wiener Netze freischalten", "Öffne das Smart-Meter-Portal der Wiener Netze und melde dich dort an.", "Wähle „Anlagen & Verträge“ → „Anlagendaten“ → deinen Zählpunkt → „Bearbeiten“. Schalte die Kundenschnittstelle ein und speichere.", "Dort findest du auch den Sicherheitsschlüssel. Er wird später verdeckt am Stationsrechner eingegeben. Gib ihn nicht in diese Anleitung ein und verschicke ihn nicht."],
    ["Lesekopf anschließen", "Setze den passenden Lesekopf außen auf das optische Fenster deines AM550. In der Geräteanleitung ist diese Stelle mit Nummer 5 markiert.", "Verbinde den USB-Lesekopf mit dem Rechner. Das Zählergehäuse bleibt geschlossen."],
    ["Station am Rechner starten", "Hier ist einmalig Unterstützung sinnvoll: Eine helfende Person richtet die sichere Verbindung zwischen Rechner und Tablet ein.", "Öffne danach am Windows-Rechner Start-Tablet.cmd. Das Wiener AM550-Profil ist vorausgewählt. Folge den Fragen am Rechner. Dort werden auch Zählpunkt und Sicherheitsschlüssel eingegeben.", "Lass den Rechner eingeschaltet und wach. Bei einer Sicherheitswarnung im Browser bitte anhalten und die Verbindung prüfen lassen."],
    ["Am Tablet verbinden", "Verbinde das Tablet mit demselben WLAN wie den Rechner. Öffne dort die HTTPS-Adresse, die der Stationsrechner anzeigt.", "Tippe auf „Mit Station verbinden“. Gib den Verbindungscode mit zwölf Zeichen vom Rechner ein. „Auf diesem Gerät merken“ ist freiwillig.", "Bei durchgehendem Empfang kommt die erste volle Viertelstunde nach etwa 15 bis 30 Minuten. Frühere Zeiten vor Beginn der Aufzeichnung bleiben leer."]
  ];
  const checklist = [
    "Passenden optischen Lesekopf für den Wiener AM550, Rechner und WLAN bereitlegen.",
    "Kundenschnittstelle im Wiener-Netze-Portal aktivieren.",
    "Lesekopf am optischen Fenster anbringen und per USB verbinden.",
    "Station lokal einrichten, HTTPS-Zertifikat prüfen und Vertrauen am Tablet einrichten.",
    "Tablet im selben WLAN koppeln und den ersten Messwert abwarten."
  ];
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function button(label, action, primary = false) {
    const node = element("button", label, primary ? "es-primary" : "es-secondary");
    node.type = "button";
    node.addEventListener("click", action);
    return node;
  }
  function resource(label, href) {
    const link = element("a", label + " (neuer Tab)");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  }
  function disclosure(label) {
    const box = element("details");
    box.append(element("summary", label));
    return box;
  }
  let resumeAt = 0;
  function open({ onConnect, onClose } = {}) {
    if (document.getElementById("energy-setup-dialog")) return;
    const opener = document.activeElement;
    const dialog = element("dialog");
    dialog.id = "energy-setup-dialog";
    dialog.className = "energy-setup-modal";
    dialog.setAttribute("aria-labelledby", "energy-setup-title");
    let page = resumeAt;
    let connecting = false;
    function finish(pair = false) {
      connecting = pair;
      resumeAt = pair ? 0 : page;
      dialog.close();
    }
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      finish();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      if (connecting) onConnect?.();
      else onClose?.();
    }, { once: true });
    function render() {
      const shell = element("div", undefined, "es-shell");
      const header = element("div", undefined, "es-top");
      header.append(element("span", page ? "Vorbereitung · Schritt " + page + " von 5" : "Wiener AM550"), button("Schließen", () => finish()));
      const heading = element("h2", page ? steps[page - 1][0] : "Nur noch dein Tablet");
      heading.id = "energy-setup-title";
      heading.tabIndex = -1;
      shell.append(header, heading);
      const copy = page ? steps[page - 1].slice(1) : ["Mit einer vorbereiteten Lesestation bedienst du nur dein Tablet. Die Station bleibt beim Zähler eingeschaltet."];
      for (const paragraph of copy) shell.append(element("p", paragraph));
      if (!page) {
        const simple = element("ol", undefined, "es-simple-steps");
        for (const [title, text] of [
          ["WLAN verbinden", "Verbinde dein Tablet mit deinem Heim-WLAN. Die Lesestation muss mit demselben Heimnetz verbunden sein."],
          ["Karte scannen", "Öffne die Tablet-Kamera. Scanne deine Verbindungskarte und tippe auf den Link."],
          ["Einmal bestätigen", "Wähle bei Bedarf „Auf diesem Tablet merken“ und tippe auf „Dieses Tablet verbinden“."]
        ]) {
          const item = element("li");
          item.append(element("strong", title), element("span", text));
          simple.append(item);
        }
        shell.append(simple);
        const noCard = disclosure("Ich habe noch keine vorbereitete Station oder Karte");
        noCard.append(element("p", "Bitte eine vertraute Person, die Lesestation einmalig vorzubereiten. Sie kümmert sich um den Anschluss am Zähler und um die sichere Verbindung. Danach bekommst du eine Verbindungskarte. Eine Karte allein ersetzt die Lesestation nicht."));
        shell.append(noCard);
        const noWifi = disclosure("Mein Zähler ist außerhalb des WLANs");
        noWifi.append(
          element("p", "Der Zähler braucht selbst kein WLAN. Der Lesekopf liest ihn vor Ort. Die Lesestation muss die Werte danach zu deinem Tablet übertragen können."),
          element("p", "Bitte eine vertraute Person, die Station beim Zähler mit deinem Heimnetz zu verbinden. Wenn möglich, verwendet sie ein Netzwerkkabel zum Router. Sonst muss sie vor Ort eine passende Verbindung vorbereiten und prüfen."),
          element("p", "Danach bleibt dein Tablet wie gewohnt im Heim-WLAN. Ein QR-Code allein überbrückt die Entfernung nicht. Ohne Verbindung sammelt eine eingeschaltete Station weiter; neue Werte siehst du erst, wenn sie wieder erreichbar ist.")
        );
        shell.append(noWifi);
        const phoneFirst = disclosure("Ich habe zuerst mit dem Handy gescannt");
        phoneFirst.append(
          element("p", "Dein Handy muss nicht eingeschaltet bleiben. Handy und Tablet verbinden sich jeweils direkt mit der Lesestation."),
          element("p", "Hast du den Link am Handy nur geöffnet, aber die Verbindung noch nicht bestätigt? Scanne die noch gültige Karte mit der Tablet-Kamera und bestätige dort."),
          element("p", "Ist das Handy bereits verbunden? Bitte um eine neue Verbindungskarte für das Tablet. Scanne diese mit der Tablet-Kamera und wähle bei Bedarf „Auf diesem Tablet merken“. Jede Karte gilt für ein Gerät und 15 Minuten.")
        );
        shell.append(phoneFirst);
      }
      if (page === 2) shell.append(resource("Wiener-Netze-Portal öffnen", "https://smartmeter-web.wienernetze.at/"));
      if (page === 3) shell.append(resource("Geräteanleitung öffnen", "https://www.wienernetze.at/o/document/ex124_sm_anleitung_iskrameco_de_v4_bf"));
      if (page === 1) {
        const detail = disclosure("Ich habe noch keinen Lesekopf");
        detail.append(element("p", "Bitte eine vertraute Person, einen passenden optischen USB-Lesekopf nach IEC 62056-21 für den Wiener AM550 mit dir vorzubereiten. Ohne ihn kann die App noch keine echten Werte empfangen. Die Beispielwohnung kannst du schon ansehen."));
        shell.append(detail);
      }
      if (page === 4) {
        const detail = disclosure("Technische Hinweise für die helfende Person");
        detail.append(element("p", "Python 3.11 oder neuer verwenden. Für die Station ein HTTPS-Zertifikat mit passendem Namen oder privater IP vorbereiten, dessen Aussteller dem Tablet bekannt ist. Zertifikat und privaten Schlüssel geschützt außerhalb des Projektordners aufbewahren. Beim ersten Start von Start-Tablet.cmd die Pfade angeben. Auf macOS/Linux lautet der Startbefehl python3 start.py --tablet. Keine Zertifikatswarnung umgehen."));
        shell.append(detail);
      }
      const actions = element("div", undefined, "es-actions");
      const go = n => { page = n; render(); };
      if (!page) {
        const code = disclosure("Ich habe einen Verbindungscode statt einer Karte");
        code.append(button("Verbindungscode eingeben", () => finish(true)));
        shell.append(code);
      } else {
        actions.append(page === 5 ? button("Mit Station verbinden", () => finish(true), true) : button("Weiter", () => go(page + 1), true), button("Zurück", () => go(page - 1)), button("Später weitermachen", () => finish()));
      }
      const help = disclosure("Checkliste für helfende Person");
      if (!page) help.append(button("Station vorbereiten: Schritt für Schritt", () => go(1)));
      const list = element("ul");
      for (const item of checklist) list.append(element("li", item));
      help.append(list);
      if (navigator.clipboard?.writeText) {
        const status = element("span");
        status.setAttribute("role", "status");
        help.append(button("Checkliste kopieren", async () => {
          try {
            await navigator.clipboard.writeText(checklist.join("\n"));
            status.textContent = "Checkliste kopiert.";
          } catch {
            status.textContent = "Du kannst die Checkliste markieren und selbst kopieren.";
          }
        }), status);
      }
      shell.append(actions, help);
      if (!page) shell.append(element("small", "Einmalig verbinden. Danach die App öffnen und den Verbrauch ansehen. Der Feldtest mit einem echten AM550 steht noch aus."));
      dialog.replaceChildren(shell);
      if (dialog.open) { dialog.scrollTop = 0; heading.focus(); }
    }
    render();
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector("h2").focus();
  }
  window.EnergySetup = { open };
})();
