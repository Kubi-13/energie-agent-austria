(() => {
  "use strict";

  // TOR Stromzähler 4.1: AT, operator (6), postal code (5), local identifier (20).
  const identifier = /^(AT)[.\s-]?(\d{6})[.\s-]?(\d{5})[.\s-]?([a-z0-9]{20})$/i;
  const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  const maxBytes = 12 * 1024 * 1024;

  function normalize(text) {
    const match = typeof text === "string" && identifier.exec(text.trim());
    if (!match) {
      throw new Error("Gib die 33-stellige Zählpunktbezeichnung deiner Stromrechnung ein. Sie beginnt mit AT, gefolgt von 11 Ziffern und 20 Buchstaben oder Ziffern.");
    }
    return match.slice(1).join("").toUpperCase();
  }

  function collectIdentifiers(barcodes) {
    const found = new Set();
    const pattern = /(?:^|[^a-z0-9])(AT[.\s-]?\d{6}[.\s-]?\d{5}[.\s-]?[a-z0-9]{20})(?![a-z0-9])/gi;
    for (const { rawValue } of barcodes) {
      if (typeof rawValue !== "string") continue;
      for (const match of rawValue.matchAll(pattern)) found.add(normalize(match[1]));
    }
    return found;
  }

  async function scan(file) {
    if (typeof globalThis.BarcodeDetector !== "function") {
      throw new Error("Der Fotoscan ist auf diesem Gerät nicht verfügbar. Verwende den Stationscode oder gib die Zählpunktbezeichnung ein.");
    }
    if (!(file instanceof Blob) || !imageTypes.has(file.type) || file.size === 0 || file.size > maxBytes) {
      throw new Error("Wähle ein JPEG-, PNG- oder WebP-Foto mit höchstens 12 MB.");
    }
    let codes;
    try {
      codes = await new globalThis.BarcodeDetector().detect(file);
    } catch {
      throw new Error("Das Foto konnte nicht gelesen werden. Verwende den Stationscode oder gib die Zählpunktbezeichnung ein.");
    }
    const found = collectIdentifiers(codes);
    if (found.size > 1) {
      throw new Error("Mehrere Zählpunkte erkannt. Wähle einen Bildausschnitt mit genau einem Code oder gib die Bezeichnung ein.");
    }
    if (!found.size) {
      throw new Error("Kein Zählpunktcode erkannt. Wähle einen Bildausschnitt mit dem QR-Code oder gib die Zählpunktbezeichnung ein.");
    }
    return found.values().next().value;
  }

  const api = Object.freeze({ normalize, scan });
  globalThis.EnergyMeter = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
