const test = require("node:test");
const assert = require("node:assert/strict");
const { normalize, scan } = require("../dist/modules/meter.js");

const printed = "AT.000000.00000.0TESTZAEHLPUNKT00001";
const canonical = "AT000000000000TESTZAEHLPUNKT00001";

test("behält alle führenden Nullen und alphanumerischen Zeichen aus der Druckform", () => {
  assert.equal(normalize(printed), canonical);
  assert.equal(normalize(printed.toLowerCase().replaceAll(".", " ")), canonical);
  assert.equal(normalize(canonical), canonical);
});

test("weist Zählerseriennummern, falsche Feldlängen und ungültige Zeichen zurück", () => {
  for (const invalid of ["12345678", printed.replace("000000", "00OO00"), printed + "9", printed.slice(1), printed.replace("TEST", "T/ST")]) {
    assert.throws(() => normalize(invalid), /33-stellige/);
  }
});

test("fordert bei fehlender Browserunterstützung manuelle Eingabe an", async () => {
  await assert.rejects(() => scan(null), /Stationscode.*Zählpunktbezeichnung/);
});

test("extrahiert einen Code aus Nutzdaten, lehnt mehrdeutige Scans ab", async (t) => {
  const testCodes = [];
  class Detector {
    async detect() { return testCodes; }
  }
  t.after(() => { delete globalThis.BarcodeDetector; });
  globalThis.BarcodeDetector = Detector;
  const file = new Blob(["test"], { type: "image/png" });
  testCodes.push({ rawValue: "ZP: " + printed }, { rawValue: "S/N 1234" });
  assert.equal(await scan(file), canonical);
  testCodes.push({ rawValue: canonical.replace("TEST", "TESU") });
  await assert.rejects(() => scan(file), /Mehrere Zählpunkte/);
  await assert.rejects(() => scan(new Blob(["<svg/>"], { type: "image/svg+xml" })), /Foto/);
});

test("erklärt die Kopplung, wenn die Bilderkennung des Browsers fehlschlägt", async (t) => {
  t.after(() => { delete globalThis.BarcodeDetector; });
  globalThis.BarcodeDetector = class {
    async detect() { throw new Error("reader unavailable"); }
  };
  await assert.rejects(() => scan(new Blob(["test"], { type: "image/png" })), /Stationscode.*Zählpunktbezeichnung/);
});
