/* Extension boundary; no external provider or network transport is bundled. */
(() => {
  "use strict";
  const amounts = new Intl.NumberFormat("de-AT", {maximumFractionDigits: 2});
  const dates = new Intl.DateTimeFormat("de-AT", {timeZone:"Europe/Vienna", dateStyle:"long"});
  function comparisonHint(comparison) {
    const title = "Vergleich zur Vorwoche";
    const reference = comparison.referenceDate ? dates.format(new Date(comparison.referenceDate + "T12:00:00Z")) : "passenden Vergleichstag";
    const unavailable = {
      "missing-reference": "Für den Vergleich fehlt noch der " + reference + " in deiner lokalen Historie. Der Vergleich erscheint, sobald beide Tage vorhanden sind.",
      "incomplete": "Für diesen Vergleich müssen beide Tage vollständig vorliegen. Mindestens einem Tag fehlen Viertelstundenwerte; daraus wird kein Mehr- oder Minderverbrauch berechnet.",
      "unknown-quality": "Die Messqualität ist für mindestens einen der beiden Tage nicht vollständig bestätigt. Deshalb gibt es noch keinen Verbrauchsvergleich.",
      "different-duration": "Die beiden Tage sind wegen der Zeitumstellung unterschiedlich lang. Deshalb wird ihr Tagesverbrauch hier nicht direkt verglichen."
    };
    if (comparison.status !== "available") return {title, text: unavailable[comparison.status] || "Für diesen Tag liegt kein sicher vergleichbarer Tag der Vorwoche vor."};
    const {currentTotalKwh, referenceTotalKwh, deltaKwh, percentageChange} = comparison;
    const values = "An diesem Tag waren es " + amounts.format(currentTotalKwh) + " kWh, am " + reference + " waren es " + amounts.format(referenceTotalKwh) + " kWh. ";
    if (Math.abs(deltaKwh) < 0.005) return {title, text: values + "Das ist ungefähr gleich viel. Ein einzelner Vergleich belegt noch keinen längerfristigen Verlauf."};
    const percent = percentageChange === null ? "" : " (" + amounts.format(Math.abs(percentageChange)) + " %)";
    const change = amounts.format(Math.abs(deltaKwh)) + " kWh" + percent + (deltaKwh > 0 ? " mehr" : " weniger");
    const note = referenceTotalKwh === 0 ? " Bei null kWh am Vergleichstag ist keine Prozentangabe möglich." : "";
    return {title, text: values + "Das sind " + change + "." + note + " War dein Tagesablauf ähnlich? Unterschiedliche Nutzung oder Wetter können den Verbrauch beeinflussen; die Ursache lässt sich daraus allein nicht bestimmen."};
  }
  function local(day,{enabled=true,priceCt=null,referenceDay=null}={}) {
    const result=EnergyDayAnalysis.summarize(day,priceCt);
    result.comparison=EnergyDayAnalysis.comparePreviousWeek(day,referenceDay);
    if(enabled)result.insights.splice(1,0,comparisonHint(result.comparison));
    if(!enabled)result.insights=[];
    return result;
  }
  function createExternal(adapter=null) {
    if(adapter!==null && (typeof adapter!=="function"))throw new Error("Der Analyse-Anschluss ist ungültig.");
    return Object.freeze({available:adapter!==null,
      async analyze(day,{confirmed=false}={}) {
        if(!adapter)throw new Error("Es ist kein externer Agent eingerichtet.");
        if(confirmed!==true)throw new Error("Die Datenübertragung muss für diese Auswertung ausdrücklich bestätigt werden.");
        const summary=EnergyDayAnalysis.summarize(day);
        // The deliberately small payload has no quality metadata. Do not send
        // estimates or gaps as though they described a measured daily pattern.
        if(!summary.qualitySummary.usableForPatternAdvice)throw new Error("Für den Zusatzagenten ist ein vollständiger gemessener Tag erforderlich. Ersatzwerte, vorläufige Werte und Lücken werden nicht übertragen.");
        const payload={totalKwh:summary.totalKwh,receivedIntervals:summary.receivedIntervals,
          expectedIntervals:summary.expectedIntervals};
        let response;
        try { response=await adapter(Object.freeze(payload)); }
        catch { throw new Error("Der externe Agent konnte die Auswertung nicht abschließen."); }
        if(!response || !Array.isArray(response.insights) || response.insights.length>8)throw new Error("Die Agent-Antwort ist nicht lesbar.");
        return {insights:response.insights.map(item=>{
          if(!item || typeof item.title!=="string" || item.title.length>100 || typeof item.text!=="string" || item.text.length>700)throw new Error("Die Agent-Antwort ist nicht lesbar.");
          return {title:item.title,text:item.text};
        })};
      }
    });
  }
  globalThis.EnergyAgentPort=Object.freeze({local,createExternal});
})();
