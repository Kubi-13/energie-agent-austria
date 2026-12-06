/* Meter-code proposals and an explicitly retained local photo collection. */
(() => {
  "use strict";
  const METER = /^AT[0-9]{11}[0-9A-Z]{20}$/;
  const SERIAL = /^(?=.*[0-9])[A-Z0-9][A-Z0-9-]{3,63}$/;
  const MAX_IMAGE = 4 * 1024 * 1024;

  function classifyCodes(value) {
    if (!value || !Array.isArray(value.codes) || value.codes.length > 16) return {kind:"unsupported",candidates:[]};
    const candidates = new Map();
    for (const code of value.codes) {
      if (typeof code?.text !== "string" || code.text.length > 4096) continue;
      const text = code.text.trim().toUpperCase();
      if (METER.test(text)) candidates.set("meter:" + text, {kind:"meter-point",value:text});
      else if (!text.startsWith("AT") && SERIAL.test(text)) candidates.set("serial:" + text, {kind:"serial",value:text});
    }
    const choices = [...candidates.values()];
    return {kind:choices.length === 1 ? choices[0].kind : choices.length > 1 ? "multiple" : value.codes.length ? "unsupported" : "none",candidates:choices};
  }
  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function mount(container, options = {}) {
    const {capture,port,onClose,onConfirmSetup,initialSetup=null,initialAction="scan"} = options;
    const operators = options.operators || globalThis.EnergyMeterCatalog?.operators?.();
    if (!container || typeof capture !== "function" || !port || ["decode","list","load","save","remove","pdf"].some(name=>typeof port[name] !== "function") ||
        typeof onClose !== "function" || !Array.isArray(operators) || operators.length > 250 ||
        operators.some(entry=>typeof entry?.id !== "string" || !/^[a-z0-9-]{1,64}$/.test(entry.id) || typeof entry.label !== "string" || entry.label.length > 200)) throw new Error("meter-documents-unavailable");
    let active=true, request=null, busy=false, mutating=false, image=null, previewUrl=null, selected=null, removeOpen=false, pdfOpen=false;
    let entries=[], candidates=[], codeMode=initialAction !== "documents", draft=false;
    const controls=[];
    const root=node("section",undefined,"ed-card emd-app");root.id="meter-documents-view";
    const title=node("h2",codeMode?"Code am Zähler scannen":"Zählerfoto und Unterlagen");
    title.id="meter-documents-title";title.tabIndex=-1;root.setAttribute("aria-labelledby",title.id);
    const status=node("p",undefined,"ed-status");status.id="meter-documents-status";status.setAttribute("role","status");status.setAttribute("aria-atomic","true");
    function button(id,text,action,primary=false,registered=true) {
      const element=node("button",text,"ed-button"+(primary?" ed-primary":""));element.type="button";element.id=id;
      element.addEventListener("click",action);if (registered) controls.push(element);return element;
    }
    const captureActions=node("div",undefined,"ed-actions");
    const camera=button("meter-documents-camera",codeMode?"Code fotografieren":"Zähler fotografieren",()=>{void choose("camera");},true);
    const file=button("meter-documents-file","Bild auswählen",()=>{void choose("file");});
    captureActions.append(camera,file);
    const mode=button("meter-documents-mode",codeMode?"Nur ein Zählerfoto aufbewahren":"Code im Foto erkennen",()=>{
      if (!active || busy) return;
      codeMode=!codeMode;title.textContent=codeMode?"Code am Zähler scannen":"Zählerfoto und Unterlagen";
      camera.textContent=codeMode?"Code fotografieren":"Zähler fotografieren";
      mode.textContent=codeMode?"Nur ein Zählerfoto aufbewahren":"Code im Foto erkennen";
      if (codeMode && image) void decodeImage();
    });
    const imageView=node("img");imageView.id="meter-documents-preview";imageView.alt="Vorschau des ausgewählten Zählers";
    imageView.style.maxWidth="100%";imageView.style.maxHeight="360px";imageView.style.objectFit="contain";imageView.hidden=true;
    const proposal=node("section");proposal.id="meter-documents-proposal";proposal.hidden=true;
    const proposalText=node("p");proposalText.id="meter-documents-code-result";
    const choiceField=node("div",undefined,"ed-field");choiceField.hidden=true;
    const choiceLabel=node("label","Mehrere Angaben gefunden");choiceLabel.htmlFor="meter-documents-code-choice";
    const choice=node("select",undefined,"ed-input");choice.id="meter-documents-code-choice";controls.push(choice);choiceField.append(choiceLabel,choice);
    choice.addEventListener("change",()=>{
      if (choice.value === "") return;
      const candidate=candidates[Number(choice.value)];
      if (candidate) applyCandidate(candidate);
    });
    proposal.append(proposalText,choiceField);
    const form=node("section");form.id="meter-documents-fields";form.hidden=true;
    form.append(node("h3","Zählerangaben prüfen"));
    function field(id,labelText,maxLength) {
      const wrap=node("div",undefined,"ed-field"),label=node("label",labelText),input=node("input",undefined,"ed-input");
      input.id=id;input.type="text";input.maxLength=maxLength;input.autocomplete="off";label.htmlFor=id;
      input.addEventListener("input",resetConfirmations);controls.push(input);wrap.append(label,input);form.append(wrap);return input;
    }
    const meter=field("meter-documents-meter","Stromzählpunkt, falls bekannt",33);
    const serial=field("meter-documents-serial","Zählernummer am Gerät",64);
    const model=field("meter-documents-model","Zählermodell, falls bekannt",100);
    const operatorWrap=node("div",undefined,"ed-field"),operatorLabel=node("label","Netzbetreiber, falls bekannt"),operator=node("select",undefined,"ed-input");
    operator.id="meter-documents-operator";operatorLabel.htmlFor=operator.id;
    const empty=node("option","Bitte wählen");empty.value="";operator.append(empty);
    for (const entry of operators.filter(entry=>entry.id !== "unknown")) {
      const option=node("option",entry.label);option.value=entry.id;operator.append(option);
    }
    operator.addEventListener("change",resetConfirmations);controls.push(operator);operatorWrap.append(operatorLabel,operator);form.append(operatorWrap);
    const setupLabel=node("label",undefined,"el-check"),setupCheck=node("input");setupCheck.type="checkbox";setupCheck.id="meter-documents-confirm-setup";
    setupLabel.append(setupCheck,node("span","Ich habe den vollständigen Stromzählpunkt und den Netzbetreiber geprüft."));controls.push(setupCheck);
    const useSetup=button("meter-documents-use-setup","Zählpunkt übernehmen",()=>{void confirmSetup();},true);
    setupCheck.addEventListener("change",paint);
    const setupActions=node("div",undefined,"ed-actions");setupActions.append(useSetup);
    const setupNote=node("p","Eine Zählernummer bezeichnet das Gerät. Den Stromzählpunkt findest du auch auf deiner Rechnung. Die Übernahme bereitet den Anschluss vor.","ed-note");
    form.append(setupNote,setupLabel,setupActions);
    const keepLabel=node("label",undefined,"el-check"),keepCheck=node("input");keepCheck.type="checkbox";keepCheck.id="meter-documents-confirm-photo";
    keepLabel.append(keepCheck,node("span","Dieses Foto mit den geprüften Zählerangaben verschlüsselt auf diesem Gerät behalten."));controls.push(keepCheck);keepCheck.addEventListener("change",paint);
    const save=button("meter-documents-save","Zählerfoto verschlüsselt speichern",()=>{void savePhoto();},true);
    const saveActions=node("div",undefined,"ed-actions");saveActions.append(save);
    form.append(keepLabel,node("p","Das Foto bleibt auch nach dem Ende dieser Sitzung in der Dokumentenablage. Du kannst es dort löschen. Mit „Sicherung und Gerätewechsel“ sicherst du es zusammen mit deinen Angaben.","ed-note"),saveActions);
    const archive=node("section");archive.id="meter-documents-archive";
    const archiveTitle=node("h3","Meine Zählerfotos");archiveTitle.id="meter-documents-archive-title";archiveTitle.tabIndex=-1;
    const list=node("div");list.id="meter-documents-list";
    const refresh=button("meter-documents-refresh","Fotos anzeigen",()=>{void listPhotos();});
    archive.append(archiveTitle,refresh,list);
    const record=node("section");record.id="meter-documents-record";record.hidden=true;
    const recordTitle=node("h3","Gespeichertes Zählerfoto");recordTitle.id="meter-documents-record-title";recordTitle.tabIndex=-1;
    const recordDetails=node("dl",undefined,"el-contract-sample");recordDetails.id="meter-documents-record-details";
    const exportButton=button("meter-documents-pdf-preview","PDF für den Elektriker vorbereiten",()=>{
      if (!active || busy || !selected) return;
      pdfOpen=true;removeOpen=false;paint();pdfTitle.focus();
    },true);
    const deleteButton=button("meter-documents-delete","Dieses Zählerfoto löschen",()=>{
      if (!active || busy || !selected) return;
      removeOpen=true;pdfOpen=false;paint();removeTitle.focus();
    });
    const recordActions=node("div",undefined,"ed-actions");recordActions.append(exportButton,deleteButton);record.append(recordTitle,recordDetails,recordActions);
    const pdfPanel=node("section");pdfPanel.id="meter-documents-pdf";pdfPanel.hidden=true;
    const pdfTitle=node("h3","Diese Angaben kommen in das PDF");pdfTitle.id="meter-documents-pdf-title";pdfTitle.tabIndex=-1;
    const pdfDescription=node("p");pdfDescription.id="meter-documents-pdf-description";
    const pdfSave=button("meter-documents-pdf-save","PDF auf diesem Gerät speichern",()=>{void exportPdf();},true);
    const pdfCancel=button("meter-documents-pdf-cancel","Zurück zum Foto",()=>{pdfOpen=false;paint();recordTitle.focus();});
    const pdfActions=node("div",undefined,"ed-actions");pdfActions.append(pdfSave,pdfCancel);
    pdfPanel.append(pdfTitle,pdfDescription,node("p","Das PDF enthält das ausgewählte Foto, Aufnahmedatum und die unten angezeigten Zählerangaben. Es ist unverschlüsselt. Wähle einen lokalen Ordner. Danach kannst du die Datei selbst weitergeben.","ed-note"),pdfActions);
    const removePanel=node("section",undefined,"ed-erase");removePanel.id="meter-documents-remove-confirm";removePanel.hidden=true;
    const removeTitle=node("h3","Dieses Foto wirklich löschen?");removeTitle.tabIndex=-1;
    const removeYes=button("meter-documents-remove-yes","Ja, dieses Foto löschen",()=>{void removePhoto();});
    const removeNo=button("meter-documents-remove-no","Foto behalten",()=>{removeOpen=false;paint();deleteButton.focus();});
    const removeActions=node("div",undefined,"ed-actions");removeActions.append(removeYes,removeNo);removePanel.append(removeTitle,node("p","Die verschlüsselte Kopie in dieser App wird entfernt. Bereits exportierte Dateien verwaltest du an ihrem Speicherort."),removeActions);
    const close=button("meter-documents-close","Zurück zum Stromanschluss",requestClose);
    root.append(title,node("p","Fotografiere den Code oder deinen Zähler. Prüfe danach, welche Angaben zu deinem Stromanschluss gehören."),captureActions,mode,status,imageView,proposal,form,record,pdfPanel,removePanel,archive,close);
    container.append(root);
    function isCurrent(signal) {return active && request?.signal === signal && !signal.aborted;}
    function resetConfirmations() {setupCheck.checked=false;keepCheck.checked=false;paint();}
    function draftFields() {
      const values={meterId:meter.value.trim().toUpperCase() || null,serialNumber:serial.value.trim().toUpperCase() || null,operatorId:operator.value || null,model:model.value.trim() || null};
      const valid=(!values.meterId || METER.test(values.meterId)) && (!values.serialNumber || SERIAL.test(values.serialNumber)) &&
        (!values.model || values.model.length <= 100 && !/[\x00-\x1f\x7f]/.test(values.model)) && Boolean(values.meterId || values.serialNumber);
      return {values,valid};
    }
    function paint() {
      if (!active) return;
      for (const control of controls) control.disabled=busy;
      for (const control of list.children) if (control.tagName === "BUTTON") control.disabled=busy;
      root.setAttribute("aria-busy",String(busy));
      const {values,valid}=draftFields();
      form.hidden=!draft;
      setupLabel.hidden=typeof onConfirmSetup !== "function";
      setupActions.hidden=typeof onConfirmSetup !== "function";
      useSetup.disabled=busy || !setupCheck.checked || !METER.test(values.meterId || "") || !values.operatorId;
      save.disabled=busy || !draft || !image || !keepCheck.checked || !valid;
      record.hidden=!selected;
      pdfPanel.hidden=!pdfOpen || !selected;
      removePanel.hidden=!removeOpen || !selected;
      close.disabled=busy && mutating;
    }
    async function work(callback, mutation=false, failureText="Der Schritt konnte nicht abgeschlossen werden. Bitte versuche es erneut.") {
      if (!active || busy) return;
      const task=new AbortController();request=task;busy=true;mutating=mutation;paint();
      try {await callback(task.signal);}
      catch (_) {if (isCurrent(task.signal)) status.textContent=failureText;}
      finally {if (request === task) {request=null;busy=false;mutating=false;paint();}}
    }
    function clearImage() {
      image=null;imageView.removeAttribute("src");imageView.hidden=true;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl=null;
    }
    function showPreview(blob) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl=URL.createObjectURL(blob);imageView.src=previewUrl;imageView.hidden=false;
    }
    async function imageText(blob,signal) {
      if (!blob || blob.type !== "image/jpeg" || !Number.isSafeInteger(blob.size) || blob.size < 4 || blob.size > MAX_IMAGE) throw new Error("invalid-image");
      const bytes=new Uint8Array(await blob.arrayBuffer());
      if (!isCurrent(signal)) {bytes.fill(0);return null;}
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {bytes.fill(0);throw new Error("invalid-image");}
      let binary="";
      for (let offset=0;offset<bytes.length;offset+=8192) binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
      bytes.fill(0);return "data:image/jpeg;base64,"+btoa(binary);
    }
    function jpegBlob(value) {
      if (typeof value !== "string" || value.length > 874000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error("invalid-image");
      const binary=atob(value.slice(23)),bytes=Uint8Array.from(binary,character=>character.charCodeAt(0));
      try {return new Blob([bytes],{type:"image/jpeg"});} finally {bytes.fill(0);}
    }
    function seedDraft() {
      const setup=initialSetup;
      meter.value=typeof setup?.meterId === "string" && METER.test(setup.meterId)?setup.meterId:"";
      operator.value=operators.some(entry=>entry.id === setup?.operatorId)?setup.operatorId:"";
      serial.value="";model.value="";resetConfirmations();
    }
    function applyCandidate(candidate) {
      if (candidate.kind === "meter-point") meter.value=candidate.value;
      else serial.value=candidate.value;
      resetConfirmations();
    }
    async function recognize(signal) {
      const result=await port.decode(image,{signal});
      if (!isCurrent(signal)) return;
      const decoded=classifyCodes(result);candidates=decoded.candidates;
      choiceField.hidden=decoded.kind !== "multiple";
      choice.replaceChildren();
      if (decoded.kind === "multiple") {
        const prompt=node("option","Bitte eine Angabe prüfen und auswählen");prompt.value="";choice.append(prompt);
        candidates.forEach((candidate,index)=>{const entry=node("option",(candidate.kind === "meter-point"?"Zählpunkt: ":"Zählernummer: ")+candidate.value);entry.value=String(index);choice.append(entry);});
      } else if (candidates.length === 1) applyCandidate(candidates[0]);
      proposalText.textContent=decoded.kind === "meter-point"?"Vollständiger Zählpunkt erkannt. Prüfe die Stromzuordnung und den Netzbetreiber."
        :decoded.kind === "serial"?"Eine mögliche Zählernummer wurde erkannt. Vergleiche sie mit der Beschriftung am Gerät."
        :decoded.kind === "multiple"?"Mehrere mögliche Angaben gefunden. Wähle ausdrücklich, welche zu deinem Zähler gehört."
        :decoded.kind === "none"?"Kein lesbarer Code gefunden. Versuche ein schärferes Foto oder übernimm die Zählernummer vom Gerät."
        :"Dieser Code enthält keine unterstützte Zählerangabe. Du kannst das Foto trotzdem für deine Unterlagen prüfen.";
      proposal.hidden=false;status.textContent="Der Code wurde lokal geprüft. Es wurde noch nichts gespeichert.";
    }
    async function decodeImage() {await work(async signal=>{if (image) await recognize(signal);});}
    async function choose(source) {
      await work(async signal=>{
        status.textContent="Wähle ein Zählerbild auf diesem Gerät.";
        const blob=await capture({mode:source,signal,purpose:"meter"});
        if (!isCurrent(signal)) return;
        if (!blob) {status.textContent="Kein Bild übernommen.";return;}
        const text=await imageText(blob,signal);
        if (!isCurrent(signal) || !text) return;
        clearImage();selected=null;removeOpen=pdfOpen=false;draft=true;image=text;
        seedDraft();showPreview(blob);proposal.hidden=true;
        status.textContent="Prüfe das Foto und die Angaben. Es wurde noch nichts gespeichert.";
        if (codeMode) await recognize(signal);
      });
    }
    async function confirmSetup() {
      const {values}=draftFields();
      if (!setupCheck.checked || !METER.test(values.meterId || "") || !values.operatorId || typeof onConfirmSetup !== "function") return;
      await work(async signal=>{
        await onConfirmSetup({meterId:values.meterId,operatorId:values.operatorId},{signal});
        if (!isCurrent(signal)) return;
        setupCheck.checked=false;status.textContent="Der bestätigte Zählpunkt wurde in den Stromanschluss übernommen. Das Foto kannst du gesondert aufbewahren.";
      },true);
    }
    function renderList() {
      list.replaceChildren();
      if (!entries.length) {list.append(node("p","Noch keine Zählerfotos gespeichert.","ed-note"));return;}
      for (const entry of entries) {
        const label=new Intl.DateTimeFormat("de-AT",{dateStyle:"medium"}).format(entry.createdAt)+" · "+(entry.serialNumber || entry.meterId || "Zählerfoto");
        const action=button("meter-document-"+entry.id,label,()=>{void openPhoto(entry.id);},false,false);action.disabled=busy;list.append(action);
      }
    }
    async function listPhotos() {
      await work(async signal=>{
        const result=await port.list({signal});
        if (!isCurrent(signal)) return;
        entries=result;renderList();status.textContent=entries.length?"Wähle das gewünschte Zählerfoto.":"Noch keine Zählerfotos gespeichert.";
      });
    }
    async function presentPhoto(id,signal) {
      const value=await port.load(id,{signal});
      if (!isCurrent(signal)) return;
      clearImage();selected={...value};delete selected.image;draft=false;proposal.hidden=true;removeOpen=pdfOpen=false;
      showPreview(jpegBlob(value.image));
      const operatorName=operators.find(entry=>entry.id === selected.operatorId)?.label;
      const rows=[["Aufgenommen",new Intl.DateTimeFormat("de-AT",{dateStyle:"medium",timeStyle:"short"}).format(selected.createdAt)],
        ["Zählpunkt",selected.meterId],["Zählernummer",selected.serialNumber],["Netzbetreiber",operatorName || selected.operatorId],["Modell",selected.model]];
      recordDetails.replaceChildren(...rows.filter(([,value])=>value).flatMap(([label,value])=>[node("dt",label),node("dd",value)]));
      pdfDescription.textContent=rows.filter(([,value])=>value).map(([label,value])=>label+" — "+value).join("\n");
      status.textContent="Das verschlüsselt gespeicherte Zählerfoto ist geöffnet.";recordTitle.focus();
    }
    async function openPhoto(id) {await work(signal=>presentPhoto(id,signal));}
    async function savePhoto() {
      const {values,valid}=draftFields();
      if (!draft || !image || !keepCheck.checked || !valid) return;
      await work(async signal=>{
        const record=await port.save({image,...values,confirmed:true},{signal});
        if (!isCurrent(signal)) return;
        keepCheck.checked=false;image=null;
        const result=await port.list({signal});
        if (!isCurrent(signal)) return;
        entries=result;renderList();await presentPhoto(record.id,signal);
        if (isCurrent(signal)) status.textContent="Zählerfoto verschlüsselt gespeichert und erneut geöffnet.";
      },true);
    }
    async function removePhoto() {
      if (!removeOpen || !selected) return;
      const id=selected.id;
      await work(async signal=>{
        await port.remove(id,{signal});
        if (!isCurrent(signal)) return;
        selected=null;removeOpen=false;clearImage();
        const result=await port.list({signal});
        if (!isCurrent(signal)) return;
        entries=result;renderList();status.textContent="Das ausgewählte Zählerfoto wurde aus dieser App gelöscht.";archiveTitle.focus();
      },true);
    }
    async function exportPdf() {
      if (!pdfOpen || !selected) return;
      const id=selected.id;
      await work(async signal=>{
        const result=await port.pdf(id,{signal});
        if (!isCurrent(signal)) return;
        status.textContent=result.saved?"PDF-Datei gespeichert. Du kannst die ausgewählte Datei selbst weitergeben.":"PDF-Speichern abgebrochen.";
        if (result.saved) pdfOpen=false;
      },true,"Das PDF konnte nicht sicher gespeichert werden. Falls eine leere oder unvollständige PDF-Datei angelegt wurde, entferne sie im gewählten Ordner.");
    }
    function requestClose() {
      if (!active || busy && mutating) return;
      request?.abort();onClose();
    }
    function destroy() {
      if (!active) return;
      active=false;request?.abort();request=null;clearImage();entries=[];candidates=[];selected=null;
      meter.value=serial.value=model.value="";operator.value="";root.remove();
    }
    paint();
    if (initialAction === "documents") void listPhotos();
    return Object.freeze({focus(settings){title.focus(settings);},requestClose,destroy});
  }
  globalThis.EnergyMeterDocumentsView=Object.freeze({mount,classifyCodes});
})();
