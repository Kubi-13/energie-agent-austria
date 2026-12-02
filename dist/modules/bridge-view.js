// A local demonstration of two devices, not a radio driver or a credential store.
(() => {
  "use strict";
  const number = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 3});
  const clock = new Intl.DateTimeFormat("de-AT", {timeZone:"Europe/Vienna",hour:"2-digit",minute:"2-digit"});
  const dateTime = new Intl.DateTimeFormat("de-AT", {timeZone:"Europe/Vienna",dateStyle:"short",timeStyle:"short"});
  const imageTypes = new Set(["image/jpeg","image/png","image/webp"]);
  const quartersLabel = count => count+" "+(count === 1 ? "Viertelstunde" : "Viertelstunden");
  function node(tag, text, className) {
    const result = document.createElement(tag);
    if (text !== undefined) result.textContent = text;
    if (className) result.className = className;
    return result;
  }
  function button(text, action, primary = false) {
    const result = node("button",text,primary ? "eb-button eb-primary" : "eb-button");
    result.type="button";
    result.addEventListener("click",action);
    return result;
  }
  function title(text, id) {const result=node("h2",text);if (id) result.id=id;return result;}
  function field(text, control) {const label=node("label",text,"eb-label");label.htmlFor=control.id;return label;}
  function detail(text) {const result=node("details");result.append(node("summary",text));return result;}
  function errorText(error) {
    const messages={
      400:"Die Verbindungskarte oder Eingabe passt nicht zu dieser Simulation. Bitte verwende eine neue Demokarte.",
      403:"Öffne die Simulation über ihre lokale Adresse und versuche es erneut.",
      404:"Simulation noch nicht gestartet. Öffne unten die Hilfe für die vorbereitende Person.",
      409:"Diese Aktion ist gerade nicht möglich. Prüfe unten, ob beide Geräte eingeschaltet und miteinander verbunden sind.",
      410:"Die Karte oder Bestätigung ist abgelaufen oder bereits verwendet. Bitte beginne diesen Schritt noch einmal.",
      426:"Zum Test auf einem anderen Gerät braucht die Wohnungsbox eine sicher vorbereitete HTTPS-Adresse.",
      503:"Simulation noch nicht gestartet. Öffne unten die Hilfe für die vorbereitende Person."
    };
    return messages[error?.status] || "Die Simulation antwortet gerade nicht. Prüfe, ob ihr lokaler Server läuft, und tippe auf „Erneut versuchen“.";
  }

  function mount(container, {client,onClose} = {}) {
    if (!client || typeof client.status !== "function" || typeof client.action !== "function") throw Error("Der Simulationszugang fehlt.");
    let active=true, busy=false, reading=false, requestId=0, state=null;
    let card=null, selected=client.invitation || null, eraseConfirmation=null, imageUrl=null;
    let lastGraph="", lastPhase="", erasing=false, retentionDirty=false;
    let invitationError=Boolean(client.invitationError);
    const controls=[];
    const root=node("section",undefined,"bridge-app");
    const header=node("header",undefined,"eb-header");
    const brand=node("div",undefined,"eb-brand");
    brand.append(node("span","Energie Agent Austria"),node("h1","Vom Keller aufs Tablet"));
    const leave=button("Zur App zurück",() => {if (!busy) onClose?.();});
    header.append(brand,leave);
    const banner=node("p",undefined,"eb-demo");
    banner.append(node("strong","Simulation – keine echten Messwerte"),node("span","Du probierst zwei virtuelle Geräte aus. Es wird keine echte Lesestation verbunden. Die Testdaten bleiben nur im Arbeitsspeicher des lokalen Servers."));
    const introduction=node("p","Die Kellerstation sammelt. Die Wohnungsbox empfängt. Dein Tablet zeigt den Verbrauch.","eb-intro");
    const steps=node("ol",undefined,"eb-steps");
    const stepItems=["Wohnungsbox bereit","Karte verwenden","Verbrauch ansehen"].map((text,index) => {
      const item=node("li");item.append(node("span",String(index+1)),node("strong",text));steps.append(item);return item;
    });
    const feedback=node("p","Simulation wird geöffnet …","eb-feedback");feedback.id="bridge-status";feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");
    const retry=button("Erneut versuchen",() => {void refresh(true);});retry.hidden=true;
    const content=node("div",undefined,"eb-layout");
    const main=node("div",undefined,"eb-main");
    const pairing=node("section",undefined,"eb-card");
    const pairHeading=title("Wohnungsbox bereit","bridge-pair-heading");pairHeading.tabIndex=-1;
    const pairIntro=node("p","Für diesen Test erhältst du eine Verbindungskarte. Danach bestätigst du, dass die beiden virtuellen Geräte zusammengehören.");
    const createCard=button("Verbindungskarte anzeigen",() => {void issueCard();},true);createCard.id="bridge-create-card";
    const cardArea=node("div",undefined,"eb-card-area");cardArea.hidden=true;
    const qrImage=node("img");qrImage.alt="QR-Code für die Kopplung der simulierten Kellerstation mit der Wohnungsbox";qrImage.width=260;qrImage.height=260;
    const qrNote=node("p","Diese Demokarte gilt 15 Minuten. Für einen Test am selben Bildschirm verwende die Schaltfläche darunter.","eb-hint");
    const useCard=button("Demokarte verwenden",() => {if (card) {selected=card.invitation;paint();pairHeading.focus();}},true);useCard.id="bridge-use-card";
    const newCard=button("Neue Demokarte",() => {void issueCard();});
    const cardActions=node("div",undefined,"eb-actions");cardActions.append(useCard,newCard);
    cardArea.append(qrImage,qrNote,cardActions);
    const scanDetail=detail("Ich möchte einen QR-Code fotografieren");
    const photo=node("input");photo.type="file";photo.id="bridge-qr-photo";photo.accept="image/jpeg,image/png,image/webp";photo.setAttribute("capture","environment");
    const scanButton=button("QR-Code fotografieren",() => {
      if (busy) return;
      if (typeof globalThis.BarcodeDetector !== "function") {
        feedback.textContent="Dieser Browser kann QR-Fotos nicht auslesen. "+(card ? "Tippe für den Test auf „Demokarte verwenden“." : "Tippe auf „Verbindungskarte anzeigen“ und danach auf „Demokarte verwenden“.");
        return;
      }
      photo.click();
    });scanButton.id="bridge-scan-card";
    photo.className="eb-file-input";photo.tabIndex=-1;
    const scanHint=node("p","Das Foto wird nur auf diesem Gerät ausgewertet. Für diesen Test kannst du stattdessen „Demokarte verwenden“ wählen.","eb-hint");
    scanDetail.append(scanButton,photo,scanHint);
    const confirmation=node("div",undefined,"eb-confirm");confirmation.hidden=true;
    confirmation.append(node("p","Die Karte ist eingelesen. Verbinde jetzt die simulierte Kellerstation mit der Wohnungsbox."));
    const confirmPair=button("Geräte verbinden",() => {void pairDevices();},true);confirmPair.id="bridge-confirm-pair";
    const cancelPair=button("Andere Karte verwenden",() => {selected=null;paint();});
    const confirmActions=node("div",undefined,"eb-actions");confirmActions.append(confirmPair,cancelPair);confirmation.append(confirmActions);
    pairing.append(pairHeading,pairIntro,createCard,cardArea,scanDetail,confirmation);

    const dashboard=node("section",undefined,"eb-card");dashboard.hidden=true;
    dashboard.append(title("Dein Verbrauch im Test"));
    const meterNote=node("p","Beispielhaushalt · alle Werte sind erfunden","eb-hint");
    const metrics=node("div",undefined,"eb-metrics");
    const total=node("strong","0 kWh");total.id="bridge-total";
    const rowCount=node("span","Noch keine Viertelstunde angekommen");rowCount.id="bridge-row-count";
    const metric=node("div");metric.append(node("span","In der Wohnungsbox angekommen"),total,rowCount);metrics.append(metric);
    const timeLabel=node("p",undefined,"eb-time");timeLabel.id="bridge-time";
    const delivery=node("p",undefined,"eb-hint");delivery.id="bridge-last-delivery";
    const graph=node("div",undefined,"eb-graph");graph.id="bridge-graph";
    const advance=button("Nächste Viertelstunde ansehen",() => {void act("advance",{quarters:1},"Eine Viertelstunde wurde simuliert.");},true);advance.id="bridge-advance";
    const link=button("Verbindung unterbrechen",() => {void act("link",{up:!state?.linkUp},state?.linkUp ? "Die Verbindung ist im Test unterbrochen." : "Die Verbindung ist wieder eingeschaltet. Sobald beide Geräte laufen, werden gepufferte Werte nachgeholt.");});link.id="bridge-link";
    const actionRow=node("div",undefined,"eb-actions");actionRow.append(advance,link);
    const readingsDetail=detail("Messwerte als Liste ansehen");
    const table=node("table",undefined,"eb-table");const caption=node("caption","Zuletzt in der Wohnungsbox empfangene Viertelstunden");
    const thead=node("thead");const headerRow=node("tr");
    for (const text of ["Beginn","Verbrauch"]) {const th=node("th",text);th.scope="col";headerRow.append(th);}thead.append(headerRow);
    const tbody=node("tbody");table.append(caption,thead,tbody);readingsDetail.append(table);
    dashboard.append(meterNote,metrics,timeLabel,delivery,graph,actionRow,readingsDetail);

    const eraseResult=node("section",undefined,"eb-card");eraseResult.hidden=true;
    const eraseTitle=title("Löschung wartet auf Kellerstation");
    const eraseMessage=node("p");
    const restart=button("Simulation neu beginnen",() => {void restartSimulation();},true);restart.id="bridge-restart";
    eraseResult.append(eraseTitle,eraseMessage,restart);
    main.append(pairing,dashboard,eraseResult);

    const aside=node("aside",undefined,"eb-card eb-devices");aside.append(title("So kommen die Werte an"));
    const deviceList=node("ol");
    const basementStatus=node("span","Wird geprüft …");basementStatus.id="bridge-basement-status";
    const hubStatus=node("span","Wird geprüft …");hubStatus.id="bridge-hub-status";
    const tabletStatus=node("span","Lokale Testanzeige");
    for (const [label,description,status] of [["Kellerstation","Liest und speichert am Zähler",basementStatus],["Wohnungsbox","Empfängt die Messwerte",hubStatus],["Dein Tablet","Zeigt den Verbrauch",tabletStatus]]) {
      const item=node("li");item.append(node("strong",label),node("small",description),status);deviceList.append(item);
    }
    const pathStatus=node("p",undefined,"eb-link-status");pathStatus.id="bridge-link-status";
    const pending=node("p",undefined,"eb-hint");pending.id="bridge-pending";
    aside.append(deviceList,pathStatus,pending);
    content.append(main,aside);

    const testing=detail("Weitere Situationen ausprobieren");testing.className="eb-testing";
    const testingIntro=node("p","Diese Schalter betreffen ausschließlich die Simulation. Bei echten Geräten übernimmt später eine vorbereitete Verbindung den laufenden Betrieb.");
    const powerActions=node("div",undefined,"eb-actions");
    const basementPower=button("Kellerstation ausschalten",() => {void act("power",{device:"basement",on:!state?.basement.powered});});basementPower.id="bridge-basement-power";
    const hubPower=button("Wohnungsbox ausschalten",() => {void act("power",{device:"hub",on:!state?.hub.powered});});hubPower.id="bridge-hub-power";
    const day=button("Einen Tag vorspulen",() => {void act("advance",{quarters:96},"Ein Tag wurde simuliert. Ausgeschaltete Kellerstationen erzeugen keine Messwerte.");});day.id="bridge-day";
    powerActions.append(basementPower,hubPower,day);
    const retention=node("select");retention.id="bridge-retention";
    for (const days of [30,90,365]) {const option=node("option",days+" Tage"+(days===90 ? " (empfohlen)" : ""));option.value=String(days);retention.append(option);}retention.value="90";
    retention.addEventListener("change",() => {retentionDirty=true;});
    const retentionAction=button("Speicherdauer übernehmen",() => {void saveRetention();});retentionAction.id="bridge-retention-save";
    const retentionHint=node("p","Eine kürzere Frist entfernt ältere Simulationswerte. Bei getrennter Verbindung übernimmt die Kellerstation die Änderung, sobald sie wieder erreichbar ist.","eb-hint");
    const policyStatus=node("p");policyStatus.id="bridge-policy-status";
    const eraseButton=button("Simulationsdaten löschen …",() => {void prepareErasure();});eraseButton.id="bridge-erase";
    const erasePanel=node("section",undefined,"eb-erase-panel");erasePanel.hidden=true;
    erasePanel.append(title("Simulationsdaten auf beiden Geräten löschen?"),node("p","Die Wohnungsbox und die Kellerstation sollen ihre Testdaten entfernen und die Aufzeichnung beenden. Ist die Kellerstation nicht erreichbar, bleibt der Auftrag offen. Sie kann bis zur nächsten Verbindung weiter aufzeichnen."));
    const eraseLabel=node("label",undefined,"eb-check");const eraseAgree=node("input");eraseAgree.type="checkbox";eraseAgree.id="bridge-erase-agree";
    eraseLabel.append(eraseAgree,node("span","Ich möchte die Simulationsdaten auf beiden Geräten löschen."));
    const eraseConfirm=button("Auf beiden Geräten löschen",() => {void confirmErasure();});eraseConfirm.id="bridge-erase-confirm";eraseConfirm.disabled=true;
    const eraseCancel=button("Abbrechen",() => {eraseConfirmation=null;erasePanel.hidden=true;feedback.textContent="Löschung abgebrochen. Die Simulationsdaten bleiben erhalten.";paintControls();eraseButton.focus();});
    eraseAgree.addEventListener("change",() => {eraseConfirm.disabled=busy || !eraseAgree.checked;});
    const eraseActions=node("div",undefined,"eb-actions");eraseActions.append(eraseConfirm,eraseCancel);erasePanel.append(eraseLabel,eraseActions);
    testing.append(testingIntro,powerActions,field("Wie lange bleiben die Simulationswerte?",retention),retention,retentionAction,retentionHint,policyStatus,eraseButton,erasePanel);
    const helper=detail("Hilfe für die vorbereitende Person");helper.className="eb-helper";
    helper.append(node("p","Öffne unter Windows die Datei Start-Simulation.cmd. Alternativ kann die vorbereitende Person den folgenden Befehl verwenden. Die Simulation verwendet weder den echten Zählpunkt noch die Zugangsdaten deiner Lesestation."),node("code","python3 start.py --simulate-bridge --port 8844 --open"),node("p","Die Simulation öffnet sich auf diesem Rechner. Für einen Test auf einem zweiten Gerät ist eine vertrauenswürdig vorbereitete HTTPS-Adresse im privaten Heimnetz nötig. Eine localhost-Adresse auf einer Karte funktioniert nur auf demselben Rechner."),node("p","Die Funkübertragung, Geräteverschlüsselung und echte AM550-Hardware sind hier nicht implementiert. Diese Ansicht prüft Kopplung, Datenfluss und Fehlerfälle. Auch ein ausgeschaltetes virtuelles Gerät lässt sich hier wieder einschalten."));
    root.append(header,banner,introduction,steps,feedback,retry,content,testing,helper);
    container.replaceChildren(root);
    controls.push(leave,createCard,useCard,newCard,scanButton,photo,confirmPair,cancelPair,advance,link,basementPower,hubPower,day,retention,retentionAction,eraseButton,eraseAgree,eraseConfirm,eraseCancel,restart,retry);

    function releaseImage() {if (imageUrl) URL.revokeObjectURL(imageUrl);imageUrl=null;qrImage.removeAttribute("src");}
    function clearCard() {card=null;selected=null;releaseImage();}
    function setBusy(value) {busy=value;for (const control of controls) control.disabled=value;paintControls();}
    function paintControls() {
      if (busy) return;
      const complete=state?.deletion.state === "complete";
      const waiting=state?.deletion.state === "waiting";
      createCard.disabled=!state || !state.hub.powered || complete || waiting;
      newCard.disabled=createCard.disabled;
      confirmPair.disabled=!state || !selected || !state.hub.powered || !state.basement.powered || !state.linkUp || complete || waiting;
      advance.disabled=!state || !state.paired || complete || waiting;
      day.disabled=advance.disabled;
      link.disabled=!state || complete;
      basementPower.disabled=hubPower.disabled=!state || complete;
      retention.disabled=retentionAction.disabled=!state || !state.hub.powered || waiting || complete;
      eraseButton.disabled=!state || !state.hub.powered || waiting || complete;
      eraseAgree.disabled=!eraseConfirmation;
      eraseConfirm.disabled=!eraseConfirmation || !eraseAgree.checked;
      restart.disabled=!state || waiting;
    }
    function paintGraph(rows) {
      const shown=rows.slice(-12);
      const signature=JSON.stringify(shown);
      if (lastGraph === signature) return;
      lastGraph=signature;
      tbody.replaceChildren();
      for (const row of shown) {
        const tr=node("tr");tr.append(node("td",dateTime.format(row.time)),node("td",number.format(row.kwh)+" kWh"));tbody.append(tr);
      }
      if (!shown.length) {graph.replaceChildren(node("p","Noch keine Messwerte angekommen. Tippe auf „Nächste Viertelstunde ansehen“.","eb-empty"));return;}
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 660 170");svg.setAttribute("role","img");svg.setAttribute("aria-label","Simulierter Verbrauch: "+quartersLabel(shown.length)+". Die genauen Werte stehen in der Messwertliste.");
      const max=Math.max(.001,...shown.map(row=>row.kwh));const width=640/shown.length;
      shown.forEach((row,index) => {
        const rect=document.createElementNS(svg.namespaceURI,"rect");const height=row.kwh/max*125;
        for (const [key,value] of Object.entries({x:10+index*width,y:140-height,width:Math.max(3,width-8),height:Math.max(1,height),rx:3,class:"eb-bar"})) rect.setAttribute(key,String(value));
        const label=document.createElementNS(svg.namespaceURI,"title");label.textContent=clock.format(row.time)+": "+number.format(row.kwh)+" kWh";rect.append(label);svg.append(rect);
      });
      const ends=node("div",undefined,"eb-graph-ticks");ends.append(node("span",clock.format(shown[0].time)),node("span",clock.format(shown[shown.length-1].time)));
      graph.replaceChildren(svg,ends,node("p","Je Balken eine empfangene Viertelstunde. Zeiten ohne Messwert bleiben in der Liste erkennbar.","eb-hint"));
    }
    function paint() {
      if (!active) return;
      if (!state) {paintControls();return;}
      const phase=state.deletion.state !== "none" ? "erased" : state.paired ? "paired" : selected ? "confirm" : card ? "card" : "start";
      const phaseChanged=phase !== lastPhase;lastPhase=phase;
      const deleted=state.deletion.state !== "none";
      pairing.hidden=state.paired || deleted;
      dashboard.hidden=!state.paired || deleted;
      eraseResult.hidden=!deleted;
      for (let i=0;i<stepItems.length;i++) {
        const current=phase === "start" ? 0 : phase === "card" || phase === "confirm" ? 1 : 2;
        stepItems[i].classList.toggle("eb-step-done",i<current);
        if (i===current) stepItems[i].setAttribute("aria-current","step");else stepItems[i].removeAttribute("aria-current");
      }
      pairHeading.textContent=phase === "start" ? "Wohnungsbox bereit" : phase === "confirm" ? "Deine Geräte verbinden" : "Deine Verbindungskarte";
      pairIntro.hidden=phase !== "start";
      createCard.hidden=phase !== "start";
      cardArea.hidden=phase !== "card";
      scanDetail.hidden=phase === "confirm";
      confirmation.hidden=phase !== "confirm";
      if (phaseChanged && phase === "paired") {clearCard();feedback.textContent="Die simulierten Geräte sind verbunden. Jetzt kannst du deinen ersten Messwert ausprobieren.";}
      basementStatus.textContent=state.deletion.basementConfirmed ? "Testdaten gelöscht" : !state.basement.powered ? "Ausgeschaltet" : state.deletion.state === "waiting" ? "Löschung wartet auf Verbindung" : "Eingeschaltet · "+quartersLabel(state.basement.rows)+" gespeichert";
      hubStatus.textContent=state.deletion.hubConfirmed ? "Testdaten gelöscht" : !state.hub.powered ? "Ausgeschaltet" : state.paired ? "Verbunden · "+quartersLabel(state.hub.rows.length)+" empfangen" : "Bereit zur Kopplung";
      const connected=state.paired && state.linkUp && state.basement.powered && state.hub.powered && !deleted;
      pathStatus.textContent=state.deletion.state === "waiting" ? "Löschung wartet auf Kellerstation" : deleted ? "Aufzeichnung beendet" : !state.paired ? "Noch nicht gekoppelt" : connected ? "Keller und Wohnung verbunden" : "Verbindung unterbrochen";
      pathStatus.classList.toggle("eb-connected",connected);
      pending.textContent=deleted ? "" : state.pendingRows ? quartersLabel(state.pendingRows)+(state.pendingRows === 1 ? " wartet" : " warten")+" in der Kellerstation auf die Übertragung." : state.paired ? "Keine Messwerte warten auf die Übertragung." : "Kopple die virtuellen Geräte mit der Demokarte.";
      total.textContent=number.format(state.hub.rows.reduce((sum,row)=>sum+row.kwh,0))+" kWh";
      rowCount.textContent=state.hub.rows.length ? quartersLabel(state.hub.rows.length)+" angekommen" : "Noch keine Viertelstunde angekommen";
      timeLabel.textContent="Simulationszeit: "+dateTime.format(state.now)+" Uhr";
      delivery.textContent=(state.lastDelivery === null ? "Noch keine Übertragung." : "Letzte Übertragung in der Simulation: "+dateTime.format(state.lastDelivery)+" Uhr.") + (!state.hub.powered ? " Die ausgeschaltete Wohnungsbox empfängt gerade keine neuen Werte." : "");
      paintGraph(state.hub.rows);
      link.textContent=state.linkUp ? "Verbindung unterbrechen" : "Verbindung wiederherstellen";
      basementPower.textContent=state.basement.powered ? "Kellerstation ausschalten" : "Kellerstation einschalten";
      hubPower.textContent=state.hub.powered ? "Wohnungsbox ausschalten" : "Wohnungsbox einschalten";
      if (!retentionDirty) retention.value=String(state.hub.retentionDays);
      policyStatus.textContent=state.policyPending ? "Die Wohnungsbox verwendet "+state.hub.retentionDays+" Tage. Die Kellerstation übernimmt diese Frist bei der nächsten Verbindung." : "Beide Geräte verwenden "+state.hub.retentionDays+" Tage.";
      eraseTitle.textContent=state.deletion.state === "waiting" ? "Löschung wartet auf Kellerstation" : "Simulationsdaten auf beiden Geräten gelöscht";
      eraseMessage.textContent=state.deletion.state === "waiting" ? "Die Wohnungsbox ist bereinigt. Stelle die Verbindung wieder her und schalte beide virtuellen Geräte ein. Erst wenn die Kellerstation die Löschung bestätigt, ist der Vorgang abgeschlossen." : "Beide virtuellen Geräte haben die Löschung bestätigt. Die Kopplung ist aufgehoben. Für einen weiteren Test kannst du die Simulation neu beginnen.";
      restart.hidden=state.deletion.state !== "complete";
      if (deleted) {erasePanel.hidden=true;eraseConfirmation=null;clearCard();}
      if (state.deletion.state === "waiting") {
        // Recovery controls must remain reachable without understanding the test menu.
        if (link.parentElement !== eraseResult) eraseResult.append(link,basementPower,hubPower);
      } else {
        if (link.parentElement !== actionRow) actionRow.append(link);
        if (basementPower.parentElement !== powerActions) powerActions.prepend(basementPower,hubPower);
      }
      paintControls();
    }
    function accept(snapshot) {
      if (state && (snapshot.sequence < state.sequence || (state.paired && !snapshot.paired && snapshot.deletion.state === "none"))) retentionDirty=false;
      state=snapshot;retry.hidden=true;paint();
    }
    async function refresh(announce=false) {
      if (!active || busy || reading) return;
      reading=true;
      const ticket=++requestId;
      if (announce) feedback.textContent="Verbindung zur Simulation wird geprüft …";
      try {
        const snapshot=await client.status();
        if (!active || busy || ticket !== requestId) return;
        accept(snapshot);
        if (announce && !snapshot.paired && snapshot.deletion.state === "none") feedback.textContent="Die Wohnungsbox ist für den Test bereit.";
        if (invitationError) {feedback.textContent="Diese Verbindungskarte konnte nicht verwendet werden. Bitte lasse dir eine neue Demokarte anzeigen.";invitationError=false;}
      } catch (error) {
        if (!active || busy || ticket !== requestId) return;
        feedback.textContent=errorText(error);retry.hidden=false;
      } finally {reading=false;}
    }
    async function act(action,fields={},message="") {
      if (!active || busy) return null;
      ++requestId;setBusy(true);feedback.textContent="Einen Moment …";
      try {
        const result=await client.action(action,fields);
        if (!active) return null;
        accept(result.status || result);
        if (message) feedback.textContent=message;
        else feedback.textContent="Der Testzustand wurde aktualisiert.";
        return result;
      } catch (error) {
        if (active) {feedback.textContent=errorText(error);retry.hidden=false;}
        return null;
      } finally {if (active) setBusy(false);}
    }
    async function issueCard() {
      const result=await act("invite");
      if (!active || !result) return;
      clearCard();card=result;
      imageUrl=URL.createObjectURL(new Blob([result.qrSvg],{type:"image/svg+xml"}));qrImage.src=imageUrl;
      feedback.textContent="Die Demokarte ist bereit. Verwende sie hier oder fotografiere sie mit einem weiteren vorbereiteten Gerät.";
      paint();pairHeading.focus();
    }
    async function pairDevices() {
      if (!selected) return;
      const result=await act("pair",{invitation:selected},"Die simulierten Geräte sind verbunden. Tippe auf „Nächste Viertelstunde ansehen“.");
      if (result) {clearCard();paint();advance.focus();}
    }
    async function prepareErasure() {
      const result=await act("erase-prepare");
      if (!active || !result) return;
      eraseConfirmation=result.confirmation;eraseAgree.checked=false;erasePanel.hidden=false;eraseConfirm.disabled=true;
      paintControls();
      feedback.textContent="Die Löschung ist vorbereitet. Es wurde noch nichts gelöscht.";eraseAgree.focus();
    }
    async function saveRetention() {
      const result=await act("retention",{days:Number(retention.value)},"Die neue Speicherdauer wurde an die Wohnungsbox übergeben.");
      if (active && result) {retentionDirty=false;paint();}
    }
    async function confirmErasure() {
      if (!eraseConfirmation || !eraseAgree.checked || erasing) return;
      erasing=true;
      try {
        const result=await act("erase",{confirmation:eraseConfirmation});
        if (!active) return;
        if (result) {eraseConfirmation=null;erasePanel.hidden=true;feedback.textContent=result.deletion.state === "complete" ? "Beide Geräte haben die Löschung bestätigt." : "Die Löschung ist noch nicht abgeschlossen. Die Kellerstation muss wieder erreichbar sein.";}
        else {eraseConfirmation=null;erasePanel.hidden=true;feedback.textContent+=" Bei einer abgelaufenen Bestätigung starte „Simulationsdaten löschen …“ erneut.";paintControls();}
      } finally {erasing=false;}
    }
    async function restartSimulation() {
      const result=await act("restart",{},"Die Simulation wurde neu begonnen. Verwende eine neue Demokarte.");
      if (result) {clearCard();eraseConfirmation=null;erasePanel.hidden=true;retentionDirty=false;lastGraph="";paint();createCard.focus();}
    }
    photo.addEventListener("change",async () => {
      const file=photo.files?.[0];photo.value="";
      if (!file || busy || !active) return;
      const fallback=() => card ? "Tippe für den Test auf „Demokarte verwenden“." : "Tippe auf „Verbindungskarte anzeigen“ und danach auf „Demokarte verwenden“.";
      if (typeof globalThis.BarcodeDetector !== "function") {feedback.textContent="Dieser Browser kann QR-Fotos nicht auslesen. "+fallback();return;}
      if (!imageTypes.has(file.type) || !file.size || file.size>12*1024*1024) {feedback.textContent="Bitte ein JPEG-, PNG- oder WebP-Foto mit höchstens 12 MB wählen.";return;}
      ++requestId;setBusy(true);
      try {
        const detector=new globalThis.BarcodeDetector({formats:["qr_code"]});
        const codes=await detector.detect(file);
        if (!active) return;
        const tokens=new Set();
        for (const code of codes) {try {tokens.add(client.parseInvitation(code.rawValue));} catch {}}
        if (tokens.size !== 1) throw Error();
        selected=[...tokens][0];feedback.textContent="Die Demokarte wurde erkannt. Bestätige jetzt die Verbindung.";paint();pairHeading.focus();
      } catch {if (active) feedback.textContent="Keine eindeutige Demokarte dieser Wohnungsbox erkannt. Fotografiere nur den QR-Code. "+fallback();}
      finally {if (active) setBusy(false);}
    });
    const visible=() => {if (!document.hidden) void refresh();};
    document.addEventListener("visibilitychange",visible);
    const timer=setInterval(() => {if (!document.hidden) void refresh();},3000);
    setBusy(false);void refresh(true);
    return Object.freeze({destroy() {
      if (!active) return;
      active=false;++requestId;clearInterval(timer);document.removeEventListener("visibilitychange",visible);releaseImage();
      selected=card=eraseConfirmation=null;container.replaceChildren();
    }});
  }
  globalThis.EnergyBridgeView=Object.freeze({mount});
})();
