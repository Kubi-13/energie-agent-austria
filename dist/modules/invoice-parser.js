/* Local OCR-text candidates, never a connection or a verified household identity.
   Format source: E-Control TOR Messwesen V2.0, section 4.3 (2026-07-15).
   No I/O, source text retention, bank details, addresses, prices or URLs in output. */
(() => {
  "use strict";
  const MAX_TEXT=60000,MAX_CANDIDATES=20;
  const METER=/^AT[0-9]{11}[A-Z0-9]{20}$/;
  const MESSAGES=Object.freeze({
    invalid:"Der Rechnungstext kann nicht sicher verarbeitet werden.",
    tooLarge:"Der Rechnungstext ist zu lang. Bitte verwende einen kleineren Rechnungsausschnitt.",
    lowConfidence:"Die Texterkennung ist unsicher. Bitte vergleiche jede Zählpunktstelle mit der Rechnung.",
    confirmation:"Die Erkennung liefert Vorschläge. Vergleiche Stromzählpunkt und Netzbetreiber mit deiner Rechnung und bestätige beide selbst.",
    noMeter:"Der Stromzählpunkt ist noch nicht sicher erkannt. Wähle ein schärferes Foto nur von der Zählpunktzeile oder trage ihn nach.",
    noOperator:"Kein Netzbetreiber aus der bekannten Auswahl erkannt. Wähle ihn anhand deiner Netzrechnung.",
    multipleMeters:"Mehrere mögliche Zählpunkte gefunden. Wähle ausdrücklich den Stromzählpunkt für diesen Haushalt.",
    multipleOperators:"Mehrere mögliche Netzbetreiber gefunden. Die Namen allein bestimmen deinen Anschluss nicht.",
    gas:"Ein Gaszählpunkt wurde ausgelassen. Strom und Gas können gleich aufgebaute Zählpunktnummern haben.",
    mixedEnergy:"Die Sparte ist nicht eindeutig. Übernimm ausschließlich deinen Stromzählpunkt.",
    spacing:"Trennzeichen oder Kleinschreibung wurden vereinheitlicht. Verwechselbare Buchstaben und Ziffern wurden nicht ersetzt.",
    bank:"Eine Bankangabe wurde ausgelassen.",
    limit:"Es wurden zu viele mögliche Zählpunkte gefunden. Bitte verwende einen kleineren Rechnungsausschnitt.",
    directory:"Das lokale Netzbetreiberverzeichnis ist nicht verfügbar. Der Netzbetreiber muss manuell gewählt werden."
  });
  const freeze=value=>{if(value&&typeof value==="object"){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
  const foldRaw=value=>value.toLocaleLowerCase("de-AT").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ");
  const fold=value=>foldRaw(value).trim();
  const has=(text,term)=>(" "+text+" ").includes(" "+term+" ");
  const meterLabel=/\b(?:strom)?zaehlpunkt(?:nummer|bezeichnung|snummer|nr)?\b/;
  const standaloneMeterLabel=/^(?:strom )?(?:strom)?zaehlpunkt(?:nummer|bezeichnung|snummer|nr)?$/;
  const bankLabel=/\b(?:iban|bic|bankverbindung|kontonummer)\b/;
  const contextLabels=new RegExp("("+meterLabel.source+")|("+bankLabel.source+")","g");
  const endingLabel=new RegExp("(?:("+meterLabel.source+")|("+bankLabel.source+"))$");
  const networkLabel=/\b(?:stromnetzbetreiber|verteilnetzbetreiber|netzbetreiber(?:in)?)\b/;
  function empty(message){return freeze({meterCandidates:[],operatorCandidates:[],warnings:[message]});}
  function validOptions(options){
    if(!options||typeof options!=="object"||Array.isArray(options))return null;
    const descriptors=Object.getOwnPropertyDescriptors(options);
    if(Reflect.ownKeys(descriptors).some(key=>key!=="confidence"||!Object.hasOwn(descriptors[key],"value")))return null;
    const confidence=descriptors.confidence?.value;
    if(confidence!==undefined&&(typeof confidence!=="number"||!Number.isFinite(confidence)||confidence<0||confidence>1))return null;
    return {confidence};
  }
  function energy(value){
    const electricity=/\b(?:strom(?:rechnung|abrechnung|bezug|zaehlpunkt(?:nummer|bezeichnung)?)?|elektrizitaet)\b/.test(value);
    const gas=/\b(?:gas(?:rechnung|abrechnung|bezug|netz|verbrauch|zaehlpunkt(?:nummer|bezeichnung)?)?|erdgas)\b/.test(value);
    return electricity&&gas?"mixed":electricity?"electricity":gas?"gas":"unknown";
  }
  function heading(value){
    if(/^(?:(?:jahres|teil)\s*)?(?:strom|gas|erdgas)(?:rechnung|abrechnung)?\b/.test(value)||/^(?:jahres)?(?:rechnung|abrechnung)\s+(?:fuer\s+)?(?:strom|gas|erdgas)\b/.test(value)||/^(?:sparte|energieart)\b/.test(value))return energy(value);
    return "unknown";
  }
  function parse(text,options={}){
    const config=validOptions(options);
    if(typeof text!=="string"||!config)return empty(MESSAGES.invalid);
    if(text.length>MAX_TEXT)return empty(MESSAGES.tooLarge);
    const warnings=new Set([MESSAGES.confirmation]);
    if(config.confidence!==undefined&&config.confidence<.8)warnings.add(MESSAGES.lowConfidence);
    const lines=[];let offset=0,section="unknown";
    for(const raw of text.split(/\r?\n/)){
      // Fold each row once. A single long OCR row can contain thousands of
      // candidates; repeating normalization for each one would be quadratic.
      const folded=fold(raw),kind=energy(folded),currentHeading=heading(folded);
      if(currentHeading!=="unknown")section=currentHeading;
      const meterEnds=[],bankEnds=[];
      for(const match of folded.matchAll(contextLabels))(match[1]?meterEnds:bankEnds).push(match.index+match[0].length);
      lines.push({text:raw,folded,kind,meterEnds,bankEnds,hasMeter:meterEnds.length>0,hasBank:bankEnds.length>0,
        start:offset,end:offset+raw.length,section,scans:[]});
      offset+=raw.length+(text[offset+raw.length]==="\r"?2:1);
    }
    function lineAt(index){
      let low=0,high=lines.length-1;
      while(low<high){const mid=Math.ceil((low+high)/2);if(lines[mid].start<=index)low=mid;else high=mid-1;}
      return low;
    }
    function prefixContext(row,position,formIndex){
      const scan=row.scans[formIndex]||(row.scans[formIndex]={offset:0,length:0,space:false});
      // Each form arrives in source order. Normalize each original fragment only
      // once, keeping a cursor into the already folded row. Collapsed whitespace
      // and Unicode expansion must not make raw/folded offsets interchangeable.
      let fragment=foldRaw(row.text.slice(scan.offset,position));
      if(!scan.length)fragment=fragment.trimStart();
      else if(scan.space&&fragment.startsWith(" "))fragment=fragment.slice(1);
      if(fragment){scan.length+=fragment.length;scan.space=fragment.endsWith(" ");}
      scan.offset=position;
      const length=scan.length-(scan.space?1:0);
      function lastBefore(ends){
        let low=0,high=ends.length;
        while(low<high){const mid=(low+high)>>>1;if(ends[mid]<=length)low=mid+1;else high=mid;}
        return low?ends[low-1]:-1;
      }
      let lastMeter=lastBefore(row.meterEnds),lastBank=lastBefore(row.bankEnds);
      // The former prefix-only rule treats its end as a word boundary. Preserve
      // this even if a combining mark disappears immediately before AT... and
      // the full folded row joins the label to that identifier. This temporary
      // label must not incorrectly persist for the next candidate on the row.
      const ending=endingLabel.exec(row.folded.slice(Math.max(0,length-40),length));
      if(ending){if(ending[1])lastMeter=length;else lastBank=length;}
      return {hasMeter:lastMeter>=0,lastBank:lastBank>lastMeter};
    }
    const meters=new Map();let overflow=false;
    // Continuous or four complete 2/6/5/20 segments. OCR can insert a harmless
    // word gap inside a long number: accept that only for a complete identifier
    // row directly below an unambiguous standalone meter heading, or as the
    // entire value after that heading on the same row. Never join separate
    // rows, account fields, punctuation or guessed O/0 and I/1 glyphs.
    const forms=[/AT[0-9]{11}[A-Z0-9]{20}/gi,/AT[ \t.\-\r\n]{1,3}[0-9]{6}[ \t.\-\r\n]{1,3}[0-9]{5}[ \t.\-\r\n]{1,3}[A-Z0-9]{20}/gi,/^[ \t]*AT(?:[A-Z0-9]+)?(?:[ \t]+[A-Z0-9]+){1,5}[ \t]*$/gim,/^([ \t]*[^:\r\n]{1,60}:[ \t\u00a0\u202f]*)(AT(?:[A-Z0-9]+)?(?:[ \t\u00a0\u202f]+[A-Z0-9]+){1,5})[ \t\u00a0\u202f]*$/gim];
    scanMeters:for(const [formIndex,pattern] of forms.entries())for(const match of text.matchAll(pattern)){
      const source=formIndex===3?match[2]:match[0];
      const begin=match.index+(formIndex===3?match[1].length:0),end=begin+source.length;
      if((begin&&/[\p{L}\p{N}_]/u.test(text[begin-1]))||(/[\p{L}\p{N}_]/u.test(text[end]||"")))continue;
      const value=source.replace(/[ \t.\-\r\n\u00a0\u202f]/g,"").toUpperCase();if(!METER.test(value))continue;
      const rowIndex=lineAt(begin),row=lines[rowIndex],lastRow=lines[lineAt(end-1)];
      let explicitOcrHeading=null;
      if(formIndex===3){
        // The complete prefix must be just one known meter label. A label
        // elsewhere on a row must not authorize joining unrelated fields.
        const label=fold(match[1].slice(0,match[1].lastIndexOf(":")));
        if(!standaloneMeterLabel.test(label)||row!==lastRow||row.hasBank||row.meterEnds.length!==1)continue;
        const words=source.split(/[ \t\u00a0\u202f]+/);
        if(words.some(word=>/^(?:IBAN|BIC|KUNDENNUMMER|VERTRAGSNUMMER|RECHNUNGSNUMMER|GAS|ERDGAS)$/i.test(word)))continue;
      }
      if(formIndex===2){
        // At most two empty OCR rows may separate the heading and this one row.
        // Already folded rows keep this check linear even for hostile long text.
        for(let index=rowIndex-1;index>=Math.max(0,rowIndex-3);index--){
          if(!lines[index].folded)continue;
          if(standaloneMeterLabel.test(lines[index].folded)&&!lines[index].hasBank)explicitOcrHeading=lines[index];
          break;
        }
        if(!explicitOcrHeading||row!==lastRow)continue;
      }
      const prefix=prefixContext(row,begin-row.start,formIndex),previous=rowIndex>0?lines[rowIndex-1]:null;
      if(prefix.lastBank||(!prefix.hasMeter&&(row.hasBank||(previous?.hasBank&&!previous.hasMeter)))){warnings.add(MESSAGES.bank);continue;}
      let kind=row.kind;
      if(lastRow!==row){
        if(kind==="unknown")kind=lastRow.kind;
        else if(lastRow.kind!=="unknown"&&lastRow.kind!==kind)kind="mixed";
      }
      if(kind==="unknown"&&explicitOcrHeading&&explicitOcrHeading.kind!=="unknown")kind=explicitOcrHeading.kind;
      if(kind==="unknown"&&previous?.hasMeter)kind=previous.kind;
      if(kind==="unknown")kind=row.section;
      if(kind==="gas"){warnings.add(MESSAGES.gas);continue;}
      if(kind!=="electricity")warnings.add(MESSAGES.mixedEnergy);
      if(source!==value)warnings.add(MESSAGES.spacing);
      const reason=kind==="electricity"?"Im Stromabschnitt erkannt. Bitte jede Stelle mit der Rechnung vergleichen.":"Passendes Zählpunktformat erkannt. Bitte prüfen, dass dies dein Stromzählpunkt ist.";
      if(!meters.has(value)){
        if(meters.size>=MAX_CANDIDATES){overflow=true;break scanMeters;}
        meters.set(value,{value,uncertain:true,reason});
      }
    }
    const operators=new Map(),directory=globalThis.EnergyOperatorDirectory;
    if(!directory||!Array.isArray(directory.entries))warnings.add(MESSAGES.directory);
    else for(const entry of directory.entries){
      // Canonical names outrank familiar supplier/group aliases. Even an explicit
      // OCR label remains a proposal and cannot identify the household on its own.
      const full=fold(entry.label),short=fold(entry.label.replace(/\s*\([^)]*\)/g,"").split(/[–—]/)[0]);
      const canonical=[...new Set([full,short])].filter(Boolean),aliases=(entry.aliases||[]).map(fold);
      let best=null;
      for(let index=0;index<lines.length;index++){
        const content=lines[index].folded,named=canonical.some(name=>has(content,name)),aliased=aliases.some(name=>has(content,name));
        if(!named&&!aliased)continue;
        const explicit=canonical.some(name=>new RegExp(networkLabel.source+"(?:\\s+ist)?\\s+"+name+"(?: |$)").test(content))||
          (index>0&&/^(?:stromnetzbetreiber|verteilnetzbetreiber|netzbetreiber(?:in)?)$/.test(lines[index-1].folded));
        const rank=named?(explicit?3:2):1;
        const reason=!named?"Nur ein bekannter Konzern- oder Suchname erkannt. Bitte den genauen Netzbetreiber auf der Netzrechnung prüfen.":explicit?"Neben der Angabe Netzbetreiber erkannt. Bitte mit deiner Netzrechnung vergleichen.":"Der Betreibername steht im Dokument. Seine Rolle für deinen Anschluss muss noch bestätigt werden.";
        if(!best||rank>best.rank)best={id:entry.id,label:entry.label,uncertain:true,reason,rank};
      }
      if(best)operators.set(entry.id,best);
    }
    if(!meters.size)warnings.add(MESSAGES.noMeter);
    if(meters.size>1)warnings.add(MESSAGES.multipleMeters);
    if(!operators.size)warnings.add(MESSAGES.noOperator);
    if(operators.size>1)warnings.add(MESSAGES.multipleOperators);
    if(overflow)warnings.add(MESSAGES.limit);
    return freeze({meterCandidates:[...meters.values()],operatorCandidates:[...operators.values()].sort((a,b)=>b.rank-a.rank||a.label.localeCompare(b.label,"de-AT")).map(({rank,...value})=>value),warnings:[...warnings]});
  }
  const contractLabels = [
    ["supplier", /^(?:stromanbieter|stromlieferant|energielieferant|energieversorger)$/i],
    ["tariff", /^(?:stromtarif|tarif(?:name|bezeichnung)?|produktname)$/i],
    ["networkOperator", /^(?:stromnetzbetreiber|verteilnetzbetreiber|netzbetreiber)$/i],
    ["contractNumber", /^vertrags(?:nummer|[- .]?nr\.?)$/i]
  ];
  function parseContract(text) {
    if (typeof text !== "string" || text.length > MAX_TEXT) return {};
    const candidates = new Map();
    for (const raw of text.split(/\r\n|[\r\n]/)) {
      const separator = raw.indexOf(":");
      if (separator <= 0 || separator > 45) continue;
      const label = raw.slice(0, separator).trim();
      const key = contractLabels.find(([, pattern]) => pattern.test(label))?.[0];
      if (!key) continue;
      const value = raw.slice(separator + 1).trim().replace(/[ \t\u00a0\u202f]+/g, " ");
      const format = key === "contractNumber" ? /^[\p{L}\d][\p{L}\d._\/ -]{0,59}$/u : /^[\p{L}\d][\p{L}\d &'’.()+\/-]{0,119}$/u;
      const unrelated = /\b(?:IBAN|BIC|Bankverbindung|Adresse|Kundennummer|E-Mail)\b|(?:^|\s)[A-Z]{2}\s*\d{2}\s*(?:[A-Z0-9]\s*){11,30}(?:\s|$)/i;
      const previous = candidates.get(key);
      candidates.set(key, format.test(value) && !unrelated.test(value) && (previous === undefined || previous === value) ? value : null);
    }
    return Object.fromEntries([...candidates].filter(([, value]) => value !== null));
  }
  globalThis.EnergyInvoiceParser=Object.freeze({parse, parseContract});
})();
