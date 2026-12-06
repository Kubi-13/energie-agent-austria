/* Local preparation from unverified household hints. No authority, transport,
   meter discovery or persistent state; device configuration is not a model. */
(() => {
  "use strict";
  const keys = ["operatorId", "meterId", "deviceType", "portalInterval", "deliveryFrequency"];
  const deviceLabels = Object.freeze({unknown:"Noch unbekannt", IME:"IME · Viertelstunden-Konfiguration", IMS:"IMS · Tageswerte-Konfiguration", DSZ:"DSZ · eingeschränkter Datenumfang", NONSMART:"NONSMART · Datenübertragung ungeklärt", LPZ:"LPZ · gesonderter Messfall", PAUSCHAL:"PAUSCHAL · pauschaler Anschluss"});
  const intervals = Object.freeze({unknown:"Noch nicht bestätigt", day:"Tageswerte im Portal angegeben", "quarter-hour":"Viertelstunden im Portal angegeben"});
  const deliveries = Object.freeze({unknown:"Noch nicht bestätigt", day:"Tägliche Bereitstellung angegeben", month:"Monatliche Bereitstellung angegeben"});
  const operatorLabels = new Map([["unknown", "Netzbetreiber noch unbekannt"], ["other", "Ein anderer Netzbetreiber"]]);
  for (const entry of globalThis.EnergyOperatorDirectory?.entries || []) operatorLabels.set(entry.id, entry.label);
  function failure() {
    const error = new Error("Bitte nur die angebotenen Anschlussangaben verwenden. Es wurde keine Verbindung hergestellt.");
    error.code = "invalid-connection-readiness";
    throw error;
  }
  function frozen(value) {
    if (value && typeof value === "object") {
      for (const child of Object.values(value)) frozen(child);
      Object.freeze(value);
    }
    return value;
  }
  function assess(selection = {}) {
    if (!selection || typeof selection !== "object" || Array.isArray(selection)) failure();
    const prototype = Object.getPrototypeOf(selection);
    if (prototype !== null && Object.getPrototypeOf(prototype) !== null) failure();
    const descriptors = Object.getOwnPropertyDescriptors(selection);
    if (Reflect.ownKeys(descriptors).some(key => typeof key !== "string" || !keys.includes(key) || !Object.hasOwn(descriptors[key], "value"))) failure();
    const option = (key, fallback) => Object.hasOwn(descriptors, key) ? descriptors[key].value : fallback;
    const operatorId = option("operatorId", "unknown"), meterId = option("meterId", null);
    const deviceType = option("deviceType", "unknown"), portalInterval = option("portalInterval", "unknown"), deliveryFrequency = option("deliveryFrequency", "unknown");
    if (typeof operatorId !== "string" || !operatorLabels.has(operatorId) ||
        !(meterId === null || typeof meterId === "string" && /^AT[0-9]{11}[A-Z0-9]{20}$/.test(meterId)) ||
        typeof deviceType !== "string" || !Object.hasOwn(deviceLabels, deviceType) ||
        typeof portalInterval !== "string" || !Object.hasOwn(intervals, portalInterval) ||
        typeof deliveryFrequency !== "string" || !Object.hasOwn(deliveries, deliveryFrequency)) failure();

    const warnings = [];
    let conflict = false;
    if (deviceType === "IMS" && portalInterval === "quarter-hour") {
      conflict = true;
      warnings.push("IMS steht für Tageswerte. Die angegebene Viertelstundenansicht passt dazu nicht; bitte die aktuelle Einstellung beim Netzbetreiber prüfen.");
    }
    if (deviceType === "DSZ" && portalInterval !== "unknown") {
      conflict = true;
      warnings.push("DSZ hat einen eingeschränkten Datenumfang. Eine normale Tages- oder Viertelstundenhistorie ist damit nicht bestätigt; bitte die tatsächliche Datenart prüfen.");
    }
    if (deviceType === "NONSMART" && portalInterval === "quarter-hour") {
      conflict = true;
      warnings.push("Die Angabe NONSMART bestätigt keine automatische Viertelstundenlieferung. Bitte die aktuelle Einstellung und die im Portal angebotene Datenart prüfen.");
    }
    if (deviceType === "PAUSCHAL" && portalInterval !== "unknown") {
      conflict = true;
      warnings.push("Ein pauschaler Anschluss ist keine bestätigte gemessene Tages- oder Viertelstundenreihe. Bitte die tatsächlich bereitgestellte Datenart prüfen.");
    }
    if (deviceType === "IME" && portalInterval === "unknown") warnings.push("IME kann Viertelstundenwerte bereitstellen. Ob sie für diesen Anschluss tatsächlich angeboten und freigegeben sind, ist noch offen.");
    if (deviceType === "IMS" && portalInterval !== "quarter-hour") warnings.push("Aus Tageswerten erzeugt die App keine erfundene Viertelstundenkurve.");
    if (deviceType === "NONSMART") warnings.push("Fehlende Werte allein beweisen weder einen fehlenden Smartmeter noch einen defekten Zähler. Die tatsächliche Übertragung ist zu klären.");
    if (deviceType === "LPZ") warnings.push("LPZ wird als eigener Messfall geprüft. Die Auswahl wird nicht automatisch wie ein üblicher Haushalts-Smartmeter behandelt.");
    if (deliveryFrequency === "month") warnings.push("Eine monatliche Übermittlung liefert nicht automatisch jeden Vortag. Messintervall und Übertragung sind verschiedene Angaben.");
    if (deliveryFrequency === "day") warnings.push("Eine tägliche Bereitstellung ist keine feste Abrufzeit und keine Echtzeitanzeige. Die tatsächliche Verzögerung muss der Datenzugang bestätigen.");
    if (operatorId === "other") warnings.push("Für einen anderen Netzbetreiber wird kein Wiener-Netze-Zugang als Ersatz eingerichtet. Sein Datenweg ist gesondert zu prüfen.");

    let status, title, summary, nextAction;
    if (operatorId === "unknown") {
      status = "needs-operator"; title = "Netzbetreiber noch prüfen"; nextAction = "choose-operator";
      summary = "Den Netzbetreiber findest du auf deiner Netzrechnung. Er ist nicht immer dein Stromanbieter.";
    } else if (meterId === null) {
      status = "needs-meter"; title = "Zählpunkt noch bestätigen"; nextAction = "confirm-meter";
      summary = "Bestätige deinen Zählpunkt nach dem Rechnungsscan oder der Eingabe. Ein Zählerfoto allein verbindet noch keinen Verbrauch.";
    } else if (conflict) {
      status = "conflicting-details"; title = "Angaben passen noch nicht zusammen"; nextAction = "verify-details";
      summary = "Bitte die aktuelle Zählereinstellung und die angebotenen Portalwerte prüfen. Daraus wird noch keine Verbindung oder Datenreihe abgeleitet.";
    } else if (["DSZ", "NONSMART", "LPZ", "PAUSCHAL"].includes(deviceType)) {
      status = "limited-data"; title = "Datenumfang gesondert prüfen"; nextAction = "verify-details";
      summary = "Für diese Angabe ist eine normale tägliche Viertelstundenlieferung nicht bestätigt. Nur tatsächlich bereitgestellte Werte dürfen später übernommen werden.";
    } else if (operatorId === "other" || portalInterval === "unknown" || deliveryFrequency === "unknown") {
      status = "needs-details"; title = "Verfügbare Werte noch prüfen"; nextAction = "check-portal";
      summary = "Wenn du es weißt, gib an, welche Werte und welche Bereitstellung dein Netzbetreiber anbietet. „Weiß ich nicht“ ist in Ordnung; das Zählermodell allein entscheidet es nicht.";
    } else {
      status = "prepared"; title = "Angaben für den Anschluss vorbereitet"; nextAction = "await-approved-access";
      summary = "Deine Angaben sind vorbereitet. Der tatsächliche Datenumfang und die Leseberechtigung müssen noch durch einen zugelassenen Datenzugang bestätigt werden.";
    }
    return frozen({status, title, summary, nextAction, operatorLabel:operatorLabels.get(operatorId), meterPresent:meterId !== null,
      deviceType, deviceTypeLabel:deviceLabels[deviceType], portalInterval,
      intervalLabel:conflict ? "Widersprüchliche Angaben" : intervals[portalInterval],
      deliveryFrequency, deliveryLabel:deliveries[deliveryFrequency], warnings,
      connectionConfirmed:false, canImport:false, canReadLive:false, evidence:"user-hints"});
  }
  globalThis.EnergyConnectionReadiness = Object.freeze({assess});
})();
