const {test} = require("node:test");
const assert = require("node:assert/strict");
const api = require("../dist/modules/contract.js");

test("lokale Vertragsfelder und ausdrücklich brutto ausgewiesener Energiepreis", () => {
  const meter = "AT12345612345ABCDEFGHIJKLMNOPQRST";
  const {record, warnings} = api.parseText([
    "Stromlieferant: Beispiel", "Tarifname: Fix", "Vertrags-Nr.: V-01",
    "Zählpunktbezeichnung: " + meter, "Lieferbeginn: 29.2.2024",
    "Vertragsende: 30/9/2026", "Energie-Arbeitspreis (inkl. 20 % USt): 0,18795 €/kWh",
    "Netznutzungsentgelt: 2 ct/kWh", "Grundpreis brutto: 4 €/Monat"
  ].join("\r\n"));
  assert.deepEqual(record, {supplier:"Beispiel", tariff:"Fix", contractNumber:"V-01", meter,
    validFrom:"2024-02-29", validUntil:"2026-09-30", priceCt:18.795});
  assert.deepEqual(warnings, []);
  assert.deepEqual(api.parseJSON(api.serialize(record)).record, record);
});

test("unsichere und fachfremde Zahlen werden zur Prüfung zurückgestellt", () => {
  for (const text of [
    "Arbeitspreis netto: 12 ct/kWh", "Energiepreis: 0.12 EUR/kWh",
    "Energiepreis: 16 ct/kWh zzgl. USt", "Einspeisetarif brutto: 12 ct/kWh",
    "Netz-Arbeitspreis brutto: 5 ct/kWh", "Monatskosten brutto: 12 EUR",
    "Netzgebühren\nArbeitspreis brutto: 12 ct/kWh", "Einspeisung\nArbeitspreis brutto: 8 ct/kWh",
    "Grundpreis brutto: 4 EUR/Monat", "Teilbetrag brutto: 10 EUR",
    "Arbeitspreis brutto: 12 ct/kWh\nTarif: dynamisch",
    "Arbeitspreis brutto: 12 ct/kWh\nRabatt: 2 ct/kWh",
    "Arbeitspreis brutto: 12 ct/kWh\nArbeitspreis brutto: 16 ct/kWh",
    "Arbeitspreis brutto: 12 ct/kWh\nNT: 8 ct/kWh", "Energiepreis brutto Staffel 1: 9 ct/kWh",
    "Energiepreis brutto: 0,18 €/MWh", "Energiepreis brutto: 1.234,56 ct/kWh"
  ]) {
    const result = api.parseText("Lieferant: Beispiel\n" + text);
    assert.equal(result.record.priceCt, null, text);
    assert.ok(result.warnings.length, text);
  }
  assert.equal(api.parseText("Arbeitspreis: 0,12 EUR/kWh brutto").record.priceCt, 12);
  assert.equal(api.parseText("Energiepreis brutto: 0 ct/kWh").record.priceCt, 0);
});

test("unterschiedliche Angaben, ungültige Daten und Zählpunkte bleiben offen", () => {
  const result = api.parseText("Lieferbeginn: 29.02.2025\nZählpunkt: AT99\nTarif: A\nTarif: B");
  assert.equal(result.record.validFrom, "");
  assert.equal(result.record.meter, "");
  assert.equal(result.record.tariff, "");
  assert.ok(result.warnings.length >= 3);
  assert.throws(() => api.validate(result.record));
  assert.equal(api.validate({validUntil:"2028-02-29"}).validUntil, "2028-02-29");
  assert.throws(() => api.validate({validUntil:"2026-13-01"}));
  assert.throws(() => api.validate({validFrom:"01.03.2026",validUntil:"28.02.2026"}));
});

test("Austauschformat validiert Typen, Grenzen, Schema und Version", () => {
  const payload = JSON.parse(api.serialize({supplier:" Beispiel "}));
  assert.equal(payload.contract.supplier, "Beispiel");
  for (const input of [{...payload, version:"1"}, {...payload, schema:"anderes"}, {...payload, extra:true},
    {...payload, contract:{supplier:4}}, {...payload, contract:{priceCt:"12"}}, {...payload, contract:{priceCtNet:4}},
    {...payload, contract:{}}, {...payload, contract:{meter:"AT123"}}]) {
    assert.throws(() => api.parseJSON(JSON.stringify(input)));
  }
  assert.throws(() => api.parseText("a".repeat(1024 * 1024 + 1)));
  assert.throws(() => api.parseJSON("[]"));
});

test("Preisblatt erkennt eindeutige Überschriften und lässt monatliche Optionspreise offen", () => {
  const text = [
    "Beispiel Vertrieb GmbH & Co KG | Markt-", "platz 1 | 1000 Ort | FN 123456x",
    "Informations-", "und", "Preisblatt", "Privatkund*innen", "gültig", "für Verträge",
    "mit", "Vertragsbeginn", "im", "Dezember", "2026",
    "Strom MUSTER Aktiv", "Unser Angebot für Verbraucher",
    "Energiepreis netto²", "Energiepreis brutto³", "Grundpreis", "in EUR/Jahr", "50,00", "60,00",
    "Verbrauchspreis 100% Öko", "in Cent/kWh", "20,00", "24,00",
    "mit Aufpreis Option Plus in Cent/kWh", "21,00", "25,20",
    "Die Verbrauchspreise unterliegen einer monatlichen Preisanpassung.",
    "Produkt und Produktkategorie", "Produkt:", "MUSTER"
  ].join("\n");
  const {record, warnings} = api.parseText(text);
  assert.equal(record.supplier, "Beispiel Vertrieb GmbH & Co KG");
  assert.equal(record.tariff, "Strom MUSTER Aktiv");
  assert.equal(record.priceCt, null);
  assert.equal(record.validFrom, "");
  assert.equal(record.validUntil, "");
  assert.ok(warnings.some(w => w.includes("Tarifoption")));
  assert.ok(warnings.some(w => w.includes("Gültigkeitsende")));
  const competing = api.parseText(text + "\nAndere Firma AG | Platz 2 | FN 456789x\nStrom ZWEI\nUnser Angebot für Gewerbe");
  assert.equal(competing.record.supplier, "");
  assert.equal(competing.record.tariff, "");
  assert.equal(api.parseText("Strom MUSTER Aktiv\nUnser Angebot für Verbraucher").record.tariff, "");
});
