/* Public compatibility information, not an authorization or connection registry.
   No network, credentials, meter identifiers, persistence or device discovery.
   Official model lists checked 2026-12-03; a documented model is not a hardware test. */
(() => {
  "use strict";
  const verifiedAt="2026-12-03";
  function freeze(value) {
    if(value && typeof value==="object") { for(const child of Object.values(value))freeze(child);Object.freeze(value); }
    return value;
  }
  const unknownModel={id:"unknown",label:"Modell weiß ich nicht",kind:"unknown"};
  const directory=globalThis.EnergyOperatorDirectory;
  const regionOptions=freeze([
    {id:"all",label:"Alle Bundesländer"},{id:"burgenland",label:"Burgenland"},{id:"kaernten",label:"Kärnten"},
    {id:"niederoesterreich",label:"Niederösterreich"},{id:"oberoesterreich",label:"Oberösterreich"},
    {id:"salzburg",label:"Salzburg"},{id:"steiermark",label:"Steiermark"},{id:"tirol",label:"Tirol"},
    {id:"vorarlberg",label:"Vorarlberg"},{id:"wien",label:"Wien"}
  ]);
  // Positive regional hints only; a missing region never excludes a company.
  // Each hint must have an operator source in docs/BETREIBERVERZEICHNIS.md.
  const hints=new Map((directory?.entries||[]).map(entry=>[entry.id,entry]));
  const platforms=["browser","android","windows-private","windows-demo"];
  const definitions=freeze([
    {id:"unknown",label:"Netzbetreiber weiß ich noch nicht",documentationUrl:null,models:[]},
    {id:"wienernetze",label:"Wiener Netze",documentationUrl:"https://www.wienernetze.at/de/smart-meter-bedienung",models:[
      {id:"iskraemeco-am550",label:"Iskraemeco AM550",kind:"meter"},
      {id:"landis-gyr-e450",label:"Landis+Gyr E450",kind:"meter"},
      {id:"siemens-im150",label:"Siemens IM150",kind:"meter"},
      {id:"siemens-im350",label:"Siemens IM350",kind:"meter"},
      {id:"kaifa-ma309mh4lat7",label:"KAIFA MA309MH4LAT7",kind:"meter"},
      {id:"landis-gyr-e570",label:"Landis+Gyr E570 (Messwandlerzähler)",kind:"transformer-meter"}
    ]},
    {id:"netz-noe",label:"Netz Niederösterreich",documentationUrl:"https://netz-noe.at/services/smart-meter-portal",models:[
      {id:"sagemcom-s210",label:"Sagemcom S210",kind:"meter"},
      {id:"sagemcom-t210-d",label:"Sagemcom T210-D",kind:"meter"},
      {id:"kaifa-ma110m",label:"Kaifa MA110M",kind:"meter"},
      {id:"kaifa-ma309m",label:"Kaifa MA309M",kind:"meter"}
    ]},
    {id:"other",label:"Ein anderer Netzbetreiber",documentationUrl:null,models:[]}
  ]);
  const byId=new Map(definitions.map(value=>[value.id,value]));
  for(const entry of directory?.entries || []) {
    if(!byId.has(entry.id))byId.set(entry.id,freeze({...entry,documentationUrl:entry.sourceUrl,models:[]}));
  }
  function failure() { const error=new Error("Bitte Netzbetreiber und Zählermodell aus der angebotenen Liste wählen.");error.code="invalid-meter-selection";throw error; }
  function operator(id) { if(typeof id!=="string"||!byId.has(id))failure();return byId.get(id); }
  function operators() { return freeze([byId.get("unknown"),...Array.from(byId.values()).filter(value=>!["unknown","other"].includes(value.id)).sort((a,b)=>a.label.localeCompare(b.label,"de-AT")),byId.get("other")].map(({id,label})=>({id,label}))); }
  function models(id) { return freeze([unknownModel,...operator(id).models].map(value=>({...value}))); }
  function regions() { if(!directory)failure();return regionOptions; }
  function fold(value) { return value.toLocaleLowerCase("de-AT").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim(); }
  function searchOperators(options={}) {
    if(!directory||!options||typeof options!=="object"||Array.isArray(options))failure();
    const descriptors=Object.getOwnPropertyDescriptors(options);
    if(Reflect.ownKeys(descriptors).some(key=>typeof key!=="string"||!["query","regionId"].includes(key)||!Object.hasOwn(descriptors[key],"value")))failure();
    const query=descriptors.query?descriptors.query.value:"",regionId=descriptors.regionId?descriptors.regionId.value:"all";
    if(typeof query!=="string"||query.length>80||typeof regionId!=="string")failure();
    const region=regionOptions.find(value=>value.id===regionId);if(!region)failure();
    const parts=fold(query).split(" ").filter(Boolean);
    const groupAbbreviations=new Set(["evn","ikb","kng","vkw","evk","eww"]);
    const matches=Array.from(byId.values()).filter(value=>!["unknown","other"].includes(value.id)).filter(value=>{
      const text=fold([value.label,...(hints.get(value.id)?.aliases||[])].join(" "));
      const words=text.split(" ");
      return parts.every(part=>part.length<3||groupAbbreviations.has(part)?words.includes(part):text.includes(part));
    });
    const preferred=value=>regionId!=="all" && hints.get(value.id)?.regions.includes(regionId)?1:0;
    matches.sort((a,b)=>preferred(b)-preferred(a)||a.label.localeCompare(b.label,"de-AT"));
    return freeze({choices:[byId.get("unknown"),...matches,byId.get("other")].map(({id,label})=>({id,label})),
      matchedCount:matches.length,prioritizedCount:matches.filter(preferred).length,regionLabel:region.label,complete:false});
  }
  // This checks bundled UI capabilities. It never contacts an operator or
  // grants access. apiAvailable only means the host can open separate setup.
  // That setup remains responsible for authorization and actual backend state.
  function checkAvailability(options={}) {
    if(!options||typeof options!=="object"||Array.isArray(options))failure();
    const descriptors=Object.getOwnPropertyDescriptors(options);
    if(Reflect.ownKeys(descriptors).some(key=>typeof key!=="string"||!["operatorId","platform","apiAvailable"].includes(key)||!Object.hasOwn(descriptors[key],"value")))failure();
    const operatorId=descriptors.operatorId?descriptors.operatorId.value:"unknown",platform=descriptors.platform?descriptors.platform.value:"browser",apiAvailable=descriptors.apiAvailable?descriptors.apiAvailable.value:false;
    if(!platforms.includes(platform)||typeof apiAvailable!=="boolean")failure();
    const selectedOperator=operator(operatorId);
    let status="planned",title="Anbindung noch in Vorbereitung",description="Für "+selectedOperator.label+" ist der automatische Abruf in dieser App noch in Vorbereitung. Du kannst jetzt den Beispielhaushalt mit erfundenen Daten ansehen.",nextAction="demo";
    if(operatorId==="unknown") {
      status="unknown";title="Deinen Netzbetreiber finden";
      description="Du findest den Netzbetreiber auf deiner Netzrechnung. Wähle seinen Namen aus der Liste. Zum Kennenlernen kannst du direkt den Beispielhaushalt öffnen.";nextAction="choose";
    }else if(operatorId==="other") {
      description="Dein Netzbetreiber steht noch nicht in dieser Auswahl. Seine Anbindung muss gesondert geprüft werden. Du kannst jetzt den Beispielhaushalt mit erfundenen Daten ansehen.";
    }else if(operatorId==="wienernetze") {
      if(platform==="browser"&&apiAvailable) {
        status="experimental";title="Experimentelle Einrichtung möglich";nextAction="api";
        description="Diese Browseransicht kann die gesonderte Wiener-Netze-API-Einrichtung öffnen. Dort werden Zugang und Verbindung erst geprüft. Ein genehmigter API-Zugang ist erforderlich. Ein echter Haushaltsabruf ist noch nicht bestätigt.";
      }else {
        status="demo-only";title="Hier kannst du das Beispiel ansehen";
        description="Diese App-Ansicht bietet den Wiener-Netze-Abruf noch nicht an. Der Beispielhaushalt zeigt dir Verbrauch und Hinweise des lokalen Agenten mit erfundenen Daten.";
      }
    }
    return freeze({operatorId,operatorLabel:selectedOperator.label,platform,status,title,description,nextAction,portalUrl:null,
      verifiedAt:directory?.checkedAt||verifiedAt,checkKind:"bundled-app-capabilities",connectionConfirmed:false,canImport:false});
  }
  function assess(selection={}) {
    if(!selection||typeof selection!=="object"||Array.isArray(selection))failure();
    const descriptors=Object.getOwnPropertyDescriptors(selection);
    if(Reflect.ownKeys(descriptors).some(key=>typeof key!=="string"||!["operatorId","modelId","platform","apiAvailable"].includes(key)||!Object.hasOwn(descriptors[key],"value")))failure();
    const operatorId=descriptors.operatorId?descriptors.operatorId.value:"unknown",modelId=descriptors.modelId?descriptors.modelId.value:"unknown",platform=descriptors.platform?descriptors.platform.value:"browser",apiAvailable=descriptors.apiAvailable?descriptors.apiAvailable.value:false;
    if(!platforms.includes(platform)||typeof apiAvailable!=="boolean")failure();
    const availability=checkAvailability({operatorId,platform,apiAvailable});
    const selectedOperator=operator(operatorId),model=models(operatorId).find(value=>value.id===modelId);
    if(!model)failure();
    const routes=[];
    let summary="Den Netzbetreiber findest du auf deiner Netzrechnung. Er ist nicht immer dein Stromanbieter. Deine bestehende Verbindung wird durch diese Auswahl nicht verändert.";
    if(operatorId==="wienernetze") {
      summary="Für Werte aus dem Wiener-Netze-Portal zählt dein Zählpunkt. Das genaue Zählermodell brauchst du dafür nicht einzugeben. Die folgenden Wege haben unterschiedliche Voraussetzungen.";
      routes.push({id:"wienernetze.portal",title:"Im offiziellen Webportal nachsehen",statusLabel:"Externe Webseite",description:"Du meldest dich direkt bei Wiener Netze an. Dieser Link zeigt deine Werte im Portal; er überträgt sie nicht in die App.",action:"portal"});
      routes.push({id:"wienernetze.experimentalapi",title:"Wiener-Netze-API einrichten",statusLabel:availability.title,description:availability.description,action:availability.nextAction==="api"?"api":null});
      routes.push({id:"wienernetze.private-portal-test",title:"Mit normalem Portalzugang erproben",statusLabel:"Gesonderter privater Windows-11-Test",description:"Dort meldest du dich selbst an, prüfst deinen Zählpunkt und bestätigst die Übernahme des Vortags. Der Versuch wurde mit künstlichen Daten geprüft; echter Abruf und Anbieterfreigabe bleiben offen. Er verbindet kein Handy und keine dauerhafte Historie.",action:null});
      routes.push({id:"wienernetze.local-interface",title:"Direkt am Zähler lesen",statusLabel:"Hier noch nicht verbunden",description:"Dafür werden eine freigeschaltete Kundenschnittstelle, ein passendes Lesegerät und ein erreichbarer Übertragungsweg benötigt. Die Modellauswahl allein empfängt keine neuen Werte. Die bisherigen getrennten Prototypen sind noch nicht am echten Gerät bestätigt.",action:null});
    }else if(operatorId==="netz-noe") {
      summary="Die Modelle sind in den offiziellen Unterlagen von Netz Niederösterreich beschrieben. Eine Datenverbindung dieses Betreibers ist in Energie Agent Austria noch nicht eingerichtet.";
      routes.push({id:"netz-noe.portal",title:"Netz Niederösterreich",statusLabel:"Anbindung noch offen",description:"Für diesen Betreiber gibt es hier noch keinen bestätigten Messwertabruf. Wiener-Netze-Zugangsdaten passen nicht dazu. Die lokale Beispielansicht kannst du bereits ausprobieren.",action:null});
    }else if(operatorId==="other") {
      summary="Weitere Netzbetreiber sollen schrittweise eigene, geprüfte Anbindungen erhalten. Ein bisher nicht aufgeführter Zähler wird nicht automatisch wie ein Wiener-Netze-Zähler behandelt.";
    }else if(operatorId!=="unknown") {
      summary=selectedOperator.label+" ist in der Verbindungshilfe aufgeführt. Für diesen Betreiber ist hier noch kein Messwertabruf verbunden.";
      routes.push({id:operatorId+".unavailable",title:"Messwerte in dieser App",statusLabel:"Anbindung noch offen",description:"Die Auswahl ist eine Orientierungshilfe. Prüfe den Netzbetreiber auf deiner Netzrechnung. Du kannst bereits das getrennte Beispiel und den lokalen Agenten ausprobieren. Es werden keine Zugangsdaten verlangt und keine Wiener-Netze-Verbindung als Ersatz eingerichtet.",action:null});
    }
    const modelNote=model.kind==="transformer-meter"?"Dies ist ein Messwandlerzähler. Die offizielle Modellnennung bestätigt noch keine Verbindung mit dieser App.":modelId==="unknown"?"Du kannst das Modell zunächst unbekannt lassen. Für eine spätere Direktablesung muss die konkrete Schnittstelle geprüft werden.":"Dieses Modell ist offiziell dokumentiert. Das ist noch kein Nachweis einer funktionierenden Verbindung mit dieser App.";
    return freeze({operatorId,modelId,platform,operatorLabel:selectedOperator.label,modelLabel:model.label,summary,modelNote,routes,
      verifiedAt,documentationUrl:selectedOperator.documentationUrl,connectionConfirmed:false});
  }
  globalThis.EnergyMeterCatalog=Object.freeze({operators,models,assess,regions,searchOperators,checkAvailability});
})();
