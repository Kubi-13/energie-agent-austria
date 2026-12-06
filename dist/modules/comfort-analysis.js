/* Local explanations and an optional night-use observation. No I/O or identity data. */
(() => {
  "use strict";
  const MAX_DAYS=32, REQUIRED=7, QUARTER=900000, ZONE="Europe/Vienna";
  const DAY_FIELDS=["date","timeZone","start","end","expectedIntervals","intervals","complete","receivedIntervals","missingIntervals","demo"];
  const ROW_FIELDS=["start","end","kwh","quality"];
  const hourFormat=new Intl.DateTimeFormat("en-GB",{timeZone:ZONE,hour:"2-digit",hourCycle:"h23"});
  const number=value=>value.toLocaleString("de-AT",{maximumFractionDigits:2});
  const label=date=>date.split("-").reverse().join(".");
  const freeze=value=>{if(value&&typeof value==="object"){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
  function fail(code="invalid-data"){throw Object.assign(new Error("Die Verbrauchsdaten sind für diesen Vergleich nicht geeignet."),{code});}
  function record(value,allowed){
    if(!value||typeof value!=="object"||Array.isArray(value))fail();
    const descriptors=Object.getOwnPropertyDescriptors(value),result={};
    for(const key of Reflect.ownKeys(descriptors)){
      if(typeof key!=="string"||!allowed.includes(key)||!Object.hasOwn(descriptors[key],"value"))fail();
      result[key]=descriptors[key].value;
    }
    return result;
  }
  function array(value,max){
    if(!Array.isArray(value))fail();
    const descriptors=Object.getOwnPropertyDescriptors(value),length=descriptors.length.value;
    if(length>max)fail();
    const result=[];
    for(let i=0;i<length;i++){const field=descriptors[String(i)];if(!field||!Object.hasOwn(field,"value"))fail();result.push(field.value);}
    return result;
  }
  function date(value){
    if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail();
    EnergyDayAnalysis.bounds(value);return value;
  }
  function shift(value,offset){return date(new Date(Date.parse(date(value)+"T12:00:00Z")+offset*86400000).toISOString().slice(0,10));}
  function clock(value){if(typeof value!=="number"||!Number.isSafeInteger(value)||!Number.isFinite(new Date(value).getTime()))fail();return value;}
  function readDay(value){
    const input=record(value,DAY_FIELDS);
    if(Object.hasOwn(input,"demo")&&typeof input.demo!=="boolean")fail();
    const source={};for(const field of DAY_FIELDS)if(field!=="intervals"&&field!=="demo")source[field]=input[field];
    source.intervals=array(input.intervals,100).map(value=>{
      const row=record(value,ROW_FIELDS);
      if(!Number.isSafeInteger(row.start)||!Number.isSafeInteger(row.end)||typeof row.kwh!=="number"||!Number.isFinite(row.kwh))fail();
      return {start:row.start,end:row.end,kwh:row.kwh,quality:row.quality};
    }).sort((a,b)=>a.start-b.start);
    source.demo=input.demo===true;
    const summary=EnergyDayAnalysis.summarize(source);
    const night=summary.slots.filter(row=>Number(hourFormat.format(row.start))<5);
    return {day:source,summary,demo:source.demo,complete:summary.complete,
      measured:summary.qualitySummary.usableForPatternAdvice,
      duration:summary.end-summary.start,nightDuration:night.length*QUARTER,
      nightKwh:night.every(row=>row.kwh!==null)?night.reduce((sum,row)=>sum+row.kwh,0):null};
  }
  function history(values,selected=null){
    const map=new Map();
    for(const value of array(values,MAX_DAYS)){
      const read=readDay(value);if(map.has(read.day.date))fail("duplicate-days");map.set(read.day.date,read);
    }
    if(selected){
      const previous=map.get(selected.day.date);
      if(previous&&JSON.stringify(previous.day)!==JSON.stringify(selected.day))fail();
      if(!previous&&map.size>=MAX_DAYS)fail();map.set(selected.day.date,selected);
    }
    if(new Set([...map.values()].map(value=>value.demo)).size>1)fail("provenance-mismatch");
    return map;
  }
  function empty(status,unit,startDate=null,baselineEndDate=startDate?shift(startDate,-1):null){
    const endDate=startDate?shift(startDate,6):null,baselineStartDate=baselineEndDate?shift(baselineEndDate,-6):null;
    return {status,baselineCount:0,observationCount:0,requiredCount:REQUIRED,baselineKwh:null,observationKwh:null,deltaKwh:null,percentageChange:null,
      startDate,endDate,baselineStartDate,baselineEndDate,unit,demo:null};
  }
  function comparison(map,startDate,now,night=false,baselineEndDate){
    const result=empty("missing-data",night?"kWh / Nacht (Durchschnitt)":"kWh / 7 Tage",startDate,baselineEndDate);
    const periods=[[],[]];let incomplete=false,unknown=false;
    for(let offset=-7;offset<7;offset++){
      const read=map.get(offset<0?shift(result.baselineEndDate,offset+1):shift(startDate,offset));
      if(!read||read.summary.end>now)continue;
      if(!read.complete){incomplete=true;continue;}
      if(!read.measured){unknown=true;continue;}
      periods[offset<0?0:1].push(read);
    }
    result.baselineCount=periods[0].length;result.observationCount=periods[1].length;
    result.demo=map.size?[...map.values()][0].demo:null;
    if(incomplete)result.status="incomplete";
    else if(unknown)result.status="unknown-quality";
    else if(EnergyDayAnalysis.bounds(result.endDate).end>now)result.status="collecting";
    else if(result.baselineCount===REQUIRED&&result.observationCount===REQUIRED){
      const duration=part=>part.reduce((sum,read)=>sum+(night?read.nightDuration:read.duration),0);
      // Calendar weeks and night windows can have different lengths around DST.
      // Comparing their energy directly would imply a change that may be only time.
      if(duration(periods[0])!==duration(periods[1]))result.status="different-duration";
      else{
        const total=part=>part.reduce((sum,read)=>sum+(night?read.nightKwh:read.summary.totalKwh),0)/(night?REQUIRED:1);
        result.status="available";result.baselineKwh=total(periods[0]);result.observationKwh=total(periods[1]);
        result.deltaKwh=result.observationKwh-result.baselineKwh;
        const percent=result.baselineKwh>0?result.deltaKwh/result.baselineKwh*100:null;
        result.percentageChange=Number.isFinite(percent)?percent:null;
      }
    }
    return result;
  }
  function reason(status){
    return ({"invalid-data":"Die Daten sind nicht eindeutig lesbar.","duplicate-days":"Für denselben Tag liegen mehrere Datensätze vor.",
      "provenance-mismatch":"Beispieldaten und eigene Werte müssen getrennt ausgewertet werden.",
      incomplete:"Mindestens ein Tag ist noch unvollständig.","unknown-quality":"Die Messqualität ist noch nicht bei allen Werten bestätigt.",
      "different-duration":"Die Zeiträume sind wegen der Zeitumstellung unterschiedlich lang. Deshalb wird keine Änderung berechnet.",
      collecting:"Der Beobachtungszeitraum ist noch nicht vollständig vergangen.","missing-data":"Es fehlen vollständige, bestätigte Tageswerte."})[status]||"Es liegen noch keine passenden Werte vor.";
  }
  function change(result,unit){
    if(result.deltaKwh===0)return "Die Differenz beträgt 0 "+unit+".";
    return "Das sind "+number(Math.abs(result.deltaKwh))+" "+unit+(result.deltaKwh<0?" weniger":" mehr")+".";
  }
  function weekItem(result){
    if(result.status==="available")return {id:"week",title:"Zwei ganze Wochen im Vergleich",text:
      label(result.startDate)+"–"+label(result.endDate)+": "+number(result.observationKwh)+" kWh insgesamt. "+
      label(result.baselineStartDate)+"–"+label(result.baselineEndDate)+": "+number(result.baselineKwh)+" kWh insgesamt. "+change(result,"kWh")+
      (result.demo?" Alle Werte sind erfunden.":"")};
    return {id:"week",title:"Wochenvergleich noch offen",text:reason(result.status)+" Benötigt werden je 7 vollständige gemessene Tage. Vorher: "+result.baselineCount+"/7. Gewählter Zeitraum: "+result.observationCount+"/7."};
  }
  function briefing(options={}){
    let selected=null,week=empty("missing-data","kWh / 7 Tage"),agentEnabled=true,now;
    try{
      const input=record(options,["day","days","agentEnabled","now"]);
      agentEnabled=input.agentEnabled===undefined?true:input.agentEnabled;if(typeof agentEnabled!=="boolean")fail();
      now=clock(input.now===undefined?Date.now():input.now);
      selected=input.day===undefined||input.day===null?null:readDay(input.day);
      const map=history(input.days===undefined?[]:input.days,selected);
      if(selected)week=comparison(map,shift(selected.day.date,-6),now);
    }catch(error){week=empty(error?.code||"invalid-data","kWh / 7 Tage");}
    let dayItem={id:"day",title:"Dein ausgewählter Verbrauchstag",text:"Wähle einen gespeicherten Tag oder öffne den Beispielhaushalt."};
    if(selected){
      const summary=selected.summary;
      dayItem={id:"day",title:label(summary.date)+(selected.demo?" · Beispieldaten":""),text:
        summary.totalKwh===null?"Für diesen Tag liegen noch keine Werte vor.":
          (summary.complete?"Tagesverbrauch: ":"Summe der vorhandenen Werte: ")+number(summary.totalKwh)+" kWh. "+summary.receivedIntervals+" von "+summary.expectedIntervals+" Viertelstunden vorhanden."+
          (!selected.measured&&summary.complete?" "+({substitute:"Ersatzwerte enthalten; ihr zeitlicher Verlauf ist geschätzt.",provisional:"Vorläufige Werte enthalten; sie können noch ersetzt werden.",unknown:"Die Messqualität ist noch unbestätigt.",mixed:"Unterschiedliche Messqualitäten enthalten; siehe die Qualitätsangaben zu den Werten."})[summary.qualitySummary.status]:"")+
          (summary.end>now?" Dieser Tag ist noch nicht abgeschlossen.":"")};
    }else if(week.status==="invalid-data")dayItem.text="Die Tageswerte können derzeit nicht sicher ausgewertet werden.";
    let hint={id:"hint",title:"Ein kleiner nächster Schritt",text:"Sobald ein vollständiger gemessener Tag vorliegt, kann der lokale Agent einen Hinweis geben."};
    if(!agentEnabled)hint={id:"hint",title:"Lokaler Agent ausgeschaltet",text:"Du entscheidest in den Einstellungen, ob du Hinweise zum Verbrauch sehen möchtest."};
    else if(selected?.complete&&selected.measured&&selected.summary.end<=now&&!["invalid-data","provenance-mismatch","duplicate-days"].includes(week.status)){
      hint.text="Von 00:00 bis 05:00 Uhr waren es "+number(selected.nightKwh)+" kWh"+(selected.demo?" im erfundenen Beispiel":"")+". Schau nach, was nachts eingeschaltet bleibt. Notwendige Geräte sollen weiterlaufen. Der Gesamtzähler erkennt keine einzelnen Geräte.";
    }
    return freeze({items:[dayItem,weekItem(week),hint],week});
  }
  function experiment(options={}){
    let result=empty("not-started","kWh / Nacht (Durchschnitt)"),startsNextNight=false;
    try{
      const input=record(options,["days","startDate","now","startsNextNight"]),now=clock(input.now===undefined?Date.now():input.now);
      if(input.startsNextNight!==undefined&&typeof input.startsNextNight!=="boolean")fail();
      startsNextNight=input.startsNextNight===true;
      if(input.startDate!==null&&input.startDate!==undefined){
        const planDate=date(input.startDate),startDate=startsNextNight?shift(planDate,1):planDate;
        // The day on which a household starts the plan can contain an already
        // elapsed night. Keep it out of both periods, including in older plans.
        result=comparison(history(input.days===undefined?[]:input.days),startDate,now,true,shift(planDate,-1));
      }
    }catch(error){result=empty(error?.code||"invalid-data","kWh / Nacht (Durchschnitt)");}
    let title="Nachtverbrauch beobachten",text="Beginne bewusst einen Versuch. Verglichen werden die 7 Tage vor Beginn mit den 7 Tagen ab Beginn, jeweils von 00:00 bis 05:00 Uhr.";
    if(result.status==="available"){
      title=result.demo?"Erfundener Nachtvergleich abgeschlossen":"Nachtvergleich abgeschlossen";
      text="Vorher ("+label(result.baselineStartDate)+"–"+label(result.baselineEndDate)+"): durchschnittlich "+number(result.baselineKwh)+" kWh pro Nacht. Ab Beginn ("+label(result.startDate)+"–"+label(result.endDate)+"): "+number(result.observationKwh)+" kWh pro Nacht. "+change(result,"kWh pro Nacht")+
        " Das zeigt einen Unterschied im Zeitraum, keinen bewiesenen Effekt einer Maßnahme. Einzelne Geräte und eine garantierte Ersparnis lassen sich daraus nicht ableiten."+(result.demo?" Alle Werte sind erfunden.":"");
    }else if(result.status!=="not-started"){
      title=result.status==="collecting"?"Wir sammeln die nächsten Nächte":"Nachtvergleich noch offen";
      const scheduled=startsNextNight&&result.startDate?" Erste Beobachtungsnacht: "+label(result.startDate)+" ab 00:00 Uhr.":"";
      text=reason(result.status)+scheduled+" Vollständige gemessene Tage vorher: "+result.baselineCount+"/7. Ab Beginn: "+result.observationCount+"/7. Für den Vergleich zählen pro Tag die Messwerte von 00:00 bis 05:00 Uhr.";
    }
    return freeze({...result,title,text});
  }
  function exampleHistory(now=Date.now()){
    now=clock(now);const endDate=EnergyDayAnalysis.yesterday(now),startDate=shift(endDate,-6),days=[];
    for(let offset=-13;offset<=0;offset++){
      const target=shift(endDate,offset),day=EnergyDayAnalysis.example(EnergyDayAnalysis.bounds(target).end);
      if(offset<-6)for(const row of day.intervals)if(Number(hourFormat.format(row.start))<5)row.kwh=Math.round(row.kwh*1.5*1000000)/1000000;
      days.push(day);
    }
    return freeze({days,startDate,endDate});
  }
  globalThis.EnergyComfort=Object.freeze({briefing,experiment,exampleHistory});
})();
