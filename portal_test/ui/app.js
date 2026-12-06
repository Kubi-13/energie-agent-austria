'use strict';
(()=>{
  let token=location.hash.slice(1);history.replaceState(null,'',location.pathname);
  const $=id=>document.getElementById(id);
  const contractFields=['supplier','tariff','networkOperator','contractNumber','validFrom','validUntil'];
  const panelIds=['history-panel','contract-panel','agent-panel','storage-panel'];
  const settingsControls=['history-day','agent-enabled','price','save-settings','save-contract','remember',...contractFields.map(name=>'contract-'+name)];
  let busy=false,clearing=false,sequence=0,selection=null,historyData=null,simulation=false,contractDirty=false,priceDirty=false,eraseOpen=false;
  const validToken=value=>typeof value==='string'&&value.length===43&&/^[-_A-Za-z0-9]{43}$/.test(value);
  const validDate=value=>typeof value==='string'&&value.length===10&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
  const dateLabel=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?new Intl.DateTimeFormat('de-AT',{dateStyle:'long',timeZone:'Europe/Vienna'}).format(new Date(value+'T12:00:00Z')):'Noch kein Messtag';
  const known=(texts,key)=>Object.hasOwn(texts,key)?texts[key]:null;
  const messages={
    ready:'Bereit. Du kannst vorhandene lokale Werte ansehen oder das Portal öffnen.',
    opening:'Das gesonderte Portalfenster wird geöffnet …',
    login:'Melde dich im Portal selbst an. Öffne dort deine Verbrauchsansicht und kehre hierher zurück.',
    detecting:'Dein ausgewählter Zählpunkt wird geprüft …',
    'selection-ready':'Vergleiche den Zählpunkt unten mit dem Portal. Übernimm erst danach die Vortagswerte.',
    reading:'Vortag wird gelesen …',
    loaded:'Die Übersicht zeigt den ausgewählten Messtag. Vergleiche übernommene Werte mit dem Portal und beachte mögliche Datenlücken.',
    error:'Keine neuen Werte übernommen. Prüfe deine Anmeldung und öffne im Portal die Verbrauchsansicht. Bei zusätzlichen Sicherheitsabfragen oder geändertem Datenformat stoppt der Test.'
  };
  const simulationMessages={
    ready:'Probiere das Beispiel in drei Schritten aus. Tippe zuerst auf „Beispiel starten“. Du brauchst keine Zugangsdaten.',
    opening:'Das Beispiel wird vorbereitet …',
    login:'Das Beispiel ist bereit. Tippe jetzt auf „Beispiel-Zählpunkt prüfen“. Es wurde kein Portal geöffnet.',
    detecting:'Der erfundene Beispiel-Zählpunkt wird geprüft …',
    'selection-ready':'Die angezeigte Nummer ist erfunden. Tippe jetzt auf „Beispielwerte anzeigen“.',
    reading:'Die erfundenen Beispielwerte werden geladen …',
    loaded:'Du siehst jetzt erfundene Beispielwerte und die Hinweise des lokalen Agenten.',
    error:'Die Beispielwerte konnten nicht angezeigt werden. Tippe erneut auf „Beispiel starten“. Eine Anmeldung ist nicht nötig.'
  };
  const errors={
    'cleanup-failed':'Lokale Daten oder die Portal-Sitzung konnten nicht vollständig bereinigt werden. Der Abschluss wurde nicht bestätigt. Bitte versuche es erneut.',
    'selection-required':'Bitte zuerst auf „Meinen Zählpunkt prüfen“ tippen. Danach kannst du deinen Zählpunkt bestätigen.',
    'selection-expired':'Die Zählpunktprüfung ist abgelaufen. Bitte auf „Meinen Zählpunkt prüfen“ tippen und erneut vergleichen.',
    'selection-changed':'Der erkannte Zählpunkt passt nicht zur bestätigten Auswahl oder zur lokalen Historie. Es wurden keine neuen Werte übernommen. Bitte den gewünschten Zählpunkt im Portal öffnen und erneut prüfen.',
    'invalid-selection':'Diese Auswahl ist nicht mehr gültig. Bitte wähle den Verbrauchstag erneut oder prüfe deinen Zählpunkt nochmals.',
    'history-closed':'Die lokale Historie ist geschlossen. Bitte starte die Anwendung erneut.',
    'history-busy':'Die lokale Historie wird gerade verwendet. Bitte kurz warten und erneut versuchen.',
    'history-cleanup-failed':'Die lokalen Daten oder die Portal-Sitzung konnten nicht vollständig entfernt werden. Eine vollständige Löschung wurde nicht bestätigt. Bitte versuche es erneut.',
    'storage-unavailable':'Speichern oder Löschen auf diesem Rechner ist fehlgeschlagen. Eine dauerhafte Änderung wurde nicht bestätigt. Bereits vorhandene Dateien können noch bestehen.',
    'history-failed':'Die lokale Historie konnte nicht sicher gelesen oder geändert werden. Bitte starte die Anwendung erneut.',
    'household-mismatch':'Dieser Zählpunkt passt nicht zu deiner lokalen Historie. Die Werte werden nicht vermischt. Wähle im Portal den bisher verwendeten Zählpunkt.',
    'invalid-settings':'Bitte prüfe den Energiepreis. Er darf zwischen 0 und 1.000 Cent/kWh liegen. Du kannst das Feld auch leer lassen.',
    'invalid-contract':'Bitte prüfe deine Vertragsangaben und die Datumsfelder.'
  };
  const simulationErrors={
    'cleanup-failed':'Die Simulationssitzung konnte nicht vollständig beendet werden. Bitte versuche es erneut.',
    'selection-required':'Bitte zuerst auf „Beispiel-Zählpunkt prüfen“ tippen. Danach kannst du die Beispielwerte anzeigen.',
    'selection-expired':'Die Beispielprüfung ist abgelaufen. Bitte erneut auf „Beispiel-Zählpunkt prüfen“ tippen.',
    'selection-changed':'Die Beispielauswahl ist nicht mehr aktuell. Bitte erneut auf „Beispiel-Zählpunkt prüfen“ tippen.',
    'invalid-selection':'Diese Beispielauswahl ist nicht mehr gültig. Bitte erneut auf „Beispiel-Zählpunkt prüfen“ tippen.',
    'history-cleanup-failed':'Die Simulationswerte konnten nicht vollständig entfernt werden. Bitte versuche es erneut.',
    'household-mismatch':'Die Beispielauswahl passt nicht. Bitte erneut auf „Beispiel-Zählpunkt prüfen“ tippen.'
  };
  const messageText=key=>known(simulation?simulationMessages:messages,key);
  const errorText=key=>simulation?(known(simulationErrors,key)||(known(errors,key)?simulationMessages.error:null)):known(errors,key);
  function showModeText(){
    const texts=[
      ['page-title','Deinen Verbrauch kennenlernen','Deinen Vortag übernehmen'],
      ['step-open-title','1. Beispiel starten','1. Selbst anmelden'],
      ['step-open-description','Du probierst die App mit erfundenen Daten. Es öffnet sich kein Portal. Du brauchst keine Zugangsdaten.','Öffne dein gesondertes Portalfenster und melde dich dort selbst an. Wähle deinen Zählpunkt und öffne seine Verbrauchsansicht. Dieses Programm fragt kein Passwort ab.'],
      ['open','Beispiel starten','Wiener-Netze-Portal öffnen'],
      ['step-detect-title','2. Beispiel-Zählpunkt prüfen','2. Deinen Zählpunkt prüfen'],
      ['step-detect-description','Tippe auf den Knopf. Danach erscheint eine erfundene Zählpunktnummer. Du brauchst nichts einzutippen.','Kehre nach der Anmeldung hierher zurück. Tippe auf den Knopf: Der Test lädt deine Verbrauchsansicht im Portal neu und zeigt den dort ausgewählten Zählpunkt. Du brauchst keine Nummer einzutippen. Internet ist dafür nötig.'],
      ['detect','Beispiel-Zählpunkt prüfen','Meinen Zählpunkt prüfen'],
      ['step-read-title','3. Beispielwerte anzeigen','3. Bestätigen und Werte übernehmen'],
      ['step-read-description','Die angezeigte Zählpunktnummer ist erfunden. Jetzt kannst du den Beispielverbrauch und die Hinweise des Agenten ansehen.','Vergleiche die gesamte Zählpunktnummer mit der Verbrauchsansicht im Portal. Passt sie nicht, wähle im Portal den richtigen Zählpunkt und wiederhole Schritt 2.'],
      ['selection-label','Erfundener Zählpunkt für dieses Beispiel:','Dieser Zählpunkt wurde erkannt:'],
      ['read','Beispielwerte anzeigen','Das ist mein Zähler – Vortag übernehmen'],
      ['read-note','Nach Schritt 2 wird der Knopf freigegeben. Erst dein Klick startet die Auswertung der Beispielwerte.','Der Knopf wird erst nach der Prüfung freigegeben. Ohne deine Bestätigung werden keine Vortagswerte in die Auswertung übernommen.'],
      ['session-note','Du siehst ausschließlich erfundene Werte. Eine Anmeldung bei Wiener Netze ist für diese Simulation nicht nötig.','Der Portal-Sitzungsschlüssel wird nur für den Abruf im Arbeitsspeicher gehalten. Die Portal-Anmeldung kann mehr Rechte als nur Lesen haben. Bei abgelaufener Anmeldung oder zusätzlicher Sicherheitsabfrage stoppt der Test.'],
      ['close','Simulation beenden','Test beenden'],
      ['close-description','„Simulation beenden“ beendet dieses Beispiel. Persönliche gespeicherte Daten werden nicht verändert. Nach 45 Minuten endet der Test automatisch.','„Test beenden“ schließt das Portalfenster und beendet die Anwendung. Gemerkte lokale Daten bleiben erhalten. Nach 45 Minuten endet der Test automatisch. Bei einem Absturz können temporäre Browserdateien zurückbleiben.']
    ];
    for(const [id,example,portal] of texts){const element=$(id);if(element)element.textContent=simulation?example:portal;}
  }
  function eraseSelection(){
    selection=null;$('selection-panel').hidden=true;
    $('selection-meter').replaceChildren();$('selection-expiry').replaceChildren();
  }
  function eraseResult(){
    $('result').hidden=true;
    for(const id of ['date','meter','total','coverage','chart','rows','insights','cost','provenance','agent-output-status'])$(id).replaceChildren();
    $('cost').hidden=true;$('cost-note').hidden=true;
  }
  function eraseHistory(){
    historyData=null;contractDirty=false;priceDirty=false;
    for(const id of panelIds)$(id).hidden=true;
    $('history-day').replaceChildren();$('history-empty').replaceChildren();
    $('remember').checked=false;$('agent-enabled').checked=false;$('price').value='';
    $('storage-status').replaceChildren();$('agent-status').replaceChildren();
    for(const field of contractFields)$('contract-'+field).value='';
  }
  function eraseView(){eraseSelection();eraseResult();eraseHistory();}
  function selectionValid(value){return !!value&&validToken(value.id)&&typeof value.meter==='string'&&value.meter.length===33&&/^AT[0-9A-Z]{31}$/.test(value.meter)&&Number.isSafeInteger(value.expiresAt)&&value.expiresAt>Date.now();}
  function controls(){
    const disabled=!validToken(token);
    // Server snapshots may already be stale. HTTP 409 remains the server's
    // concurrency boundary; only our own pending operation locks these controls.
    for(const id of ['open','detect'])$(id).disabled=disabled||busy||clearing;
    $('read').disabled=disabled||busy||clearing||!selectionValid(selection);
    for(const id of ['clear','close','confirm-clear','cancel-clear'])$(id).disabled=disabled||clearing;
    for(const id of settingsControls)$(id).disabled=disabled||busy||clearing||simulation||!historyData;
    $('history-day').disabled=$('history-day').disabled||!historyData?.days?.length;
    $('remember').disabled=$('remember').disabled||historyData?.storageAvailable!==true;
    $('clear-panel').hidden=!eraseOpen;
    $('clear').hidden=eraseOpen;
    $('clear').textContent=simulation?'Simulationswerte und Sitzung entfernen':'Alle lokalen Daten und Portal-Sitzung entfernen';
    $('clear-title').textContent=simulation?'Die Simulationswerte wirklich entfernen?':'Alle lokalen App-Daten wirklich löschen?';
    $('clear-description').textContent=simulation?'Es werden nur die erfundenen Testwerte und die Simulationssitzung entfernt. Deine persönlichen gespeicherten Daten werden nicht angefasst.':'Dabei werden Verlauf, Vertragsangaben, Zählpunkt, Einstellungen und die gespeicherte lokale Kopie dieser Anwendung entfernt. Die Portal-Sitzung wird geschlossen. Dein Konto und deine Daten bei Wiener Netze bleiben bestehen. Selbst angelegte Sicherungsdateien musst du selbst löschen.';
    $('confirm-clear').textContent=simulation?'Ja, Simulationswerte entfernen':'Ja, alle lokalen Daten entfernen';
  }
  function showHistory(state){
    simulation=state.simulation===true;
    if(simulation||!state.history){eraseHistory();return;}
    const value=state.history;
    if(!Array.isArray(value.days)||value.days.length>32||value.days.some(date=>!validDate(date))||new Set(value.days).size!==value.days.length||
        !(value.selectedDate===null||(validDate(value.selectedDate)&&value.days.includes(value.selectedDate)))||
        typeof value.remembered!=='boolean'||typeof value.storageAvailable!=='boolean'||!['memory','saved','unavailable'].includes(value.storageStatus)||
        !value.settings||value.settings.retentionDays!==30||typeof value.settings.agentEnabled!=='boolean'||
        !(value.settings.priceCt===null||(Number.isFinite(value.settings.priceCt)&&value.settings.priceCt>=0&&value.settings.priceCt<=1000))||
        !value.contract||contractFields.some(field=>typeof value.contract[field]!=='string'||value.contract[field].length>200))throw new Error('invalid-history');
    historyData=value;
    for(const id of panelIds)$(id).hidden=false;
    $('history-day').replaceChildren();
    for(const date of value.days){const option=document.createElement('option');option.value=date;option.textContent=dateLabel(date);$('history-day').append(option);}
    $('history-day').value=value.selectedDate||'';
    $('history-empty').textContent=value.days.length?'Wähle einen bereits übernommenen Tag. Dafür wird das Portal nicht abgefragt.':'Noch keine eigenen Verbrauchstage vorhanden. Übernimm zuerst den Vortag über die drei Schritte oben.';
    $('remember').checked=value.remembered===true;
    $('agent-enabled').checked=value.settings.agentEnabled;
    if(!priceDirty)$('price').value=value.settings.priceCt===null?'':String(value.settings.priceCt);
    if(!contractDirty)for(const field of contractFields)$('contract-'+field).value=typeof value.contract[field]==='string'?value.contract[field]:'';
    $('agent-status').textContent=value.settings.agentEnabled?'Der lokale Agent ist eingeschaltet. Er berechnet Hinweise aus den vorhandenen Werten auf diesem Rechner.':'Der lokale Agent ist ausgeschaltet. Diagramm und Verbrauchssumme bleiben verfügbar.';
    $('storage-status').textContent=value.storageStatus==='unavailable'?errors['storage-unavailable']:value.storageAvailable!==true?
      'Dauerhafte Speicherung ist hier nicht verfügbar. Die Daten bleiben nur für diese Sitzung. Diese App legt keine Sicherung beim Anbieter an.':
      value.remembered===true&&value.storageStatus==='saved'?'Auf diesem Rechner gespeichert. Beim nächsten Start kannst du diese lokale Historie wieder öffnen. Es gibt keine eigene Cloud.':
      'Nur für diese Sitzung. Erst wenn du „Auf diesem Rechner merken“ einschaltest, wird eine dauerhafte lokale Kopie angelegt.';
  }
  function show(state){
    showHistory(state);
    showModeText();
    eraseSelection();
    if(state.phase==='selection-ready'&&!state.error&&selectionValid(state.selection)){
      selection={id:state.selection.id,meter:state.selection.meter,expiresAt:state.selection.expiresAt};
      $('selection-panel').hidden=false;$('selection-meter').textContent=selection.meter;
      $('selection-expiry').textContent='Diese Prüfung gilt bis '+new Intl.DateTimeFormat('de-AT',{hour:'2-digit',minute:'2-digit'}).format(selection.expiresAt)+(simulation?' Uhr. Danach bitte erneut auf „Beispiel-Zählpunkt prüfen“ tippen.':' Uhr. Danach bitte erneut prüfen.');
    }
    $('status').textContent=errorText(state.error)||messageText(state.phase)||'Bitte warten …';
    if(state.phase==='selection-ready'&&!state.error&&!selection)$('status').textContent=errorText('selection-expired');
    if(historyData?.storageStatus==='unavailable')$('status').textContent=errors['storage-unavailable'];
    $('mode').textContent=simulation?'SIMULATION – nur erfundene Werte, keine Portalverbindung und keine Speicherung persönlicher Daten':'Privater Windows-Test · Portalverfahren noch nicht mit deinem Konto bestätigt';
    if(!state.day){eraseResult();return;}
    const price=simulation?null:historyData?.settings.priceCt??null;
    const enabled=simulation||historyData?.settings.agentEnabled!==false;
    const report=EnergyDayAnalysis.summarize(state.day,price);
    $('result').hidden=false;
    $('date').textContent='Verbrauch am '+dateLabel(state.day.date);
    $('meter').textContent=simulation?'Erfundener Zählpunkt für die Simulation.':state.meterSuffix?'Übernommener Zählpunkt endet auf '+state.meterSuffix+' – bitte mit dem Portal vergleichen.':'Für diesen Tag ist keine Zählpunktanzeige verfügbar.';
    $('total').textContent=report.totalKwh===null?'Keine Werte':report.totalKwh.toLocaleString('de-AT',{maximumFractionDigits:3})+' kWh';
    $('coverage').textContent=report.receivedIntervals+' von '+report.expectedIntervals+' Viertelstunden vorhanden. '+(report.complete?'Alle Intervalle vorhanden.':'Die Summe ist unvollständig.');
    $('provenance').textContent=simulation?'Erfundene Beispielwerte.':'Private Portalübernahme · Die Messqualität ist nicht bestätigt. Die Anzahl vorhandener Viertelstunden bestätigt nicht die Richtigkeit der Werte.';
    if(!simulation&&Number.isSafeInteger(historyData?.provenance?.receivedAt))$('provenance').textContent+=' Übernommen am '+new Intl.DateTimeFormat('de-AT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Vienna'}).format(historyData.provenance.receivedAt)+' Uhr.';
    $('cost').hidden=!Number.isFinite(report.estimatedCostEur);
    $('cost-note').hidden=$('cost').hidden;
    $('cost').textContent=$('cost').hidden?'':'Grob geschätzter Energieanteil: '+new Intl.NumberFormat('de-AT',{style:'currency',currency:'EUR'}).format(report.estimatedCostEur);
    $('agent-output-status').textContent=enabled?'Hinweise des lokalen Agenten':'Der lokale Agent ist ausgeschaltet.';
    $('chart').replaceChildren();$('rows').replaceChildren();$('insights').replaceChildren();
    const max=Math.max(.001,...report.slots.map(row=>row.kwh||0));
    for(const row of report.slots){
      const bar=document.createElement('span');bar.className=row.kwh===null?'gap':'';bar.style.height=(row.kwh===null?0:row.kwh/max*100)+'%';$('chart').append(bar);
      const tr=document.createElement('tr');
      for(const text of [new Intl.DateTimeFormat('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit',timeZoneName:'shortOffset'}).format(row.start),row.kwh===null?'Wert fehlt':row.kwh.toLocaleString('de-AT',{maximumFractionDigits:4})+' kWh']){
        const td=document.createElement('td');td.textContent=text;tr.append(td);
      }
      $('rows').append(tr);
    }
    if(enabled)for(const hint of report.insights){const li=document.createElement('li');li.textContent=hint.title+': '+hint.text;$('insights').append(li);}
  }
  function readPrice(){return $('price').value===''?null:Number($('price').value);}
  function restoreControls(){if(historyData)showHistory({simulation:false,history:historyData});}
  async function act(action,providedBody){
    const removing=action==='clear'||action==='close';
    if(clearing||(busy&&!removing)||!validToken(token))return;
    if(['history-day','settings','contract','remember'].includes(action)&&(simulation||!historyData))return;
    if(action==='remember'&&historyData.storageAvailable!==true)return;
    const body=action==='read'&&selectionValid(selection)?{selectionId:selection.id}:providedBody||{};
    if(action==='read'&&!body.selectionId){
      $('status').textContent=errorText(selection?'selection-expired':'selection-required');eraseSelection();controls();return;
    }
    const current=++sequence;
    if(removing){
      clearing=true;eraseOpen=false;eraseView();
      $('status').textContent=simulation?(action==='close'?'Die Simulation wird beendet …':'Die Simulationswerte und die Simulationssitzung werden entfernt …'):
        action==='close'?'Die Portal-Sitzung wird geschlossen. Gemerkte lokale Daten bleiben erhalten …':'Alle lokalen Daten und die Portal-Sitzung werden entfernt …';
    }else if(['open','detect','read'].includes(action))eraseSelection();
    busy=true;controls();
    if(action==='open')$('status').textContent=messageText('opening');
    if(action==='detect')$('status').textContent=messageText('detecting');
    if(action==='read')$('status').textContent=messageText('reading');
    if(['history-day','settings','contract','remember'].includes(action))$('status').textContent='Die lokale Übersicht wird aktualisiert …';
    try{
      const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-EAA-Session':token},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error'});
      const state=await response.json();
      if(current!==sequence)return;
      if(!response.ok){
        eraseSelection();
        if(removing)eraseView();
        else if(Object.hasOwn(state,'history')&&Object.hasOwn(state,'day')){
          // A failed mutation may carry newer authoritative storage state.
          // Never keep a previous "saved" view or drafts from a revoked store.
          contractDirty=false;priceDirty=false;
          try{show(state);}catch{eraseView();}
        }else if(['history-failed','history-closed','history-cleanup-failed','storage-unavailable'].includes(state.error))eraseView();
        else restoreControls();
        $('status').textContent=errorText(state.error)||(response.status===429?'Bitte eine Minute warten, bevor du erneut prüfst oder abrufst.':response.status===409?'Ein Vorgang läuft noch. Bitte kurz warten und dann erneut versuchen.':simulation?'Anfrage abgelehnt. Bitte die Simulation neu starten.':'Anfrage abgelehnt. Bitte den privaten Test neu starten.');
        return;
      }
      if(removing&&state.error){$('status').textContent=errorText(state.error)||errorText('history-cleanup-failed');return;}
      if(!state.error){
        if(action==='contract')contractDirty=false;
        if(action==='settings'&&body.priceCt===readPrice())priceDirty=false;
      }
      if(action==='close'){
        token='';$('status').textContent=simulation?'Die Simulation wird beendet. Persönliche gespeicherte Daten wurden nicht verändert.':'Die Portal-Sitzung wird geschlossen und die Anwendung beendet. Gemerkte lokale Daten bleiben auf diesem Rechner erhalten.';return;
      }
      show(state);
      if(!state.error&&historyData?.storageStatus!=='unavailable'){
        if(action==='clear')$('status').textContent=simulation?'Die Simulationswerte und die Simulationssitzung wurden entfernt. Persönliche gespeicherte Daten wurden nicht angefasst.':'Alle lokalen App-Daten und die Portal-Sitzung wurden entfernt. Dein Konto bei Wiener Netze bleibt bestehen.';
        if(action==='contract')$('status').textContent='Die Vertragsangaben wurden lokal übernommen.';
        if(action==='settings')$('status').textContent='Die Einstellungen wurden für die lokale Auswertung übernommen.';
        if(action==='history-day')$('status').textContent='Der ausgewählte lokale Verbrauchstag wird angezeigt. Es wurde keine Portalabfrage gestartet.';
        if(action==='remember')$('status').textContent=body.remember===true&&historyData?.remembered===true&&historyData.storageStatus==='saved'?'Die lokale Speicherwahl ist eingeschaltet. Die Daten sind auf diesem Rechner gespeichert.':
          body.remember===false&&historyData?.remembered===false&&historyData.storageStatus==='memory'?'Die dauerhafte lokale Kopie wurde entfernt. Die Daten bleiben nur für diese Sitzung erhalten.':'Die gewünschte Speicheränderung wurde nicht bestätigt. Bitte beachte den Speicherstatus unten.';
      }
    }catch{
      if(current===sequence){restoreControls();$('status').textContent='Der lokale Test ist nicht erreichbar oder seine Antwort konnte nicht sicher gelesen werden. Dieser Schritt wurde nicht als erfolgreich bestätigt.';}
    }finally{if(current===sequence){busy=false;clearing=false;controls();}}
  }
  for(const id of ['open','detect','read','close'])$(id).addEventListener('click',()=>act(id));
  $('clear').addEventListener('click',()=>{
    if(clearing||!validToken(token))return;
    eraseOpen=true;controls();$('clear-title').focus?.();
  });
  $('cancel-clear').addEventListener('click',()=>{if(clearing)return;eraseOpen=false;controls();$('clear').focus?.();});
  $('confirm-clear').addEventListener('click',()=>{if(eraseOpen)void act('clear');});
  $('history-day').addEventListener('change',()=>act('history-day',{date:$('history-day').value}));
  $('remember').addEventListener('change',()=>act('remember',{remember:$('remember').checked}));
  $('agent-enabled').addEventListener('change',()=>act('settings',{agentEnabled:$('agent-enabled').checked,priceCt:historyData?.settings.priceCt??null}));
  $('price').addEventListener('input',()=>{priceDirty=true;});
  $('price-form').addEventListener('submit',event=>{
    event.preventDefault();
    if(busy||simulation||!historyData||$('price-form').reportValidity?.()===false)return;
    const priceCt=readPrice();
    if(priceCt!==null&&(!Number.isFinite(priceCt)||priceCt<0||priceCt>1000)){$('status').textContent=errors['invalid-settings'];return;}
    void act('settings',{agentEnabled:historyData.settings.agentEnabled,priceCt});
  });
  for(const field of contractFields)$('contract-'+field).addEventListener('input',()=>{contractDirty=true;});
  $('contract-form').addEventListener('submit',event=>{
    event.preventDefault();
    if(busy||simulation||!historyData||$('contract-form').reportValidity?.()===false)return;
    const body=Object.fromEntries(contractFields.map(field=>[field,$('contract-'+field).value.trim()]));
    void act('contract',body);
  });
  if(validToken(token))act('status');else{$('status').textContent='Dieser Portal-Prototyp ist kein freigegebener App-Einstieg. Für die lokale App Start.cmd verwenden.';controls();}
})();
