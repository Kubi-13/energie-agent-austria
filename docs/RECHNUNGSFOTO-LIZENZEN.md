# Rechnungserkennung: Herkunft, Lizenzen und Prüfgrenzen

Stand: 6. Dezember 2026, **0.17.56 Alpha**. Der alte native OCR-Kern ist ersetzt. Historische Berichte und Pakete bis 0.17.55 bleiben unverändert.

## Tatsächlich gebaute Laufzeit

Die App verwendet selbst gebauten **Tesseract 5.5.5** mit **Leptonica 1.87.0 und sieben offiziellen Sicherheits-Backports**. Beide Versionen wurden von der ausgeführten Engine abgefragt. Die eigene C++-Brücke und der enge JavaScript-Worker sind MIT-lizenziert. Native Bibliotheken, Compilerlaufzeit und Modell behalten ihre jeweiligen Lizenzen.

| Datei unter `dist/vendor/invoice-ocr/` | Herkunft | Lizenz |
| --- | --- | --- |
| `eaa-ocr-core.js` | Eigenbau mit Emscripten 4.0.15, 36.335 Bytes | Eigene Brücke MIT, Emscripten laut Sammlung |
| `eaa-ocr-core.wasm` | Gepinnte native Quellen und Backports, 1.905.620 Bytes | Tesseract Apache-2.0, Leptonica BSD-2-Clause, Compilerlaufzeit laut Sammlung |
| `deu.traineddata` | Begrenzt entpacktes deutsches Integer-Tessdata-Best-Modell, 2.070.514 Bytes | Apache-2.0; npm-MIT-Metadaten lizenzieren das Modell nicht um |
| `CORE-LICENSE.txt` | Originaler vollständiger Tesseract-5.5.5-Lizenztext | Apache-2.0 |
| `TESSERACT-LICENSE.txt` | Beibehaltener vollständiger Apache-Text | Ergänzender Modell-Lizenzhinweis |
| `THIRD-PARTY-NOTICES.txt` | Vollständige Modell-, native und konservativ beibehaltene Compilerlaufzeit-Lizenztexte | Jeweilige Originalbedingungen |

JavaScript-SHA256: `21b5566e589aacd9187b4faade902f8c222c85815a78927aabf91f54d726447e`.
WASM-SHA256: `02ff1c53edd2946628eac7bb47b7752fd1b3e6ecf889d74611e21ee97383dfe4`.
Modell-SHA256: `a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03`.

Manifestformat 3 bindet die Runtime an [Quell-Lock](../native/ocr/sources.lock.json), [Runtime-Lock](../native/ocr/runtime-lock.json), Brücke, Lizenz und Artefaktbytes. Nur das feste Sprachmodell kommt noch aus einem npm-Archiv. Es gibt keine Installations-Hooks oder automatischen Downloads.

Primärquellen: [Tesseract 5.5.5](https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.5), [Leptonica 1.87.0](https://github.com/DanBloomberg/leptonica/tree/1.87.0), [Tessdata-Best-Lizenz](https://github.com/tesseract-ocr/tessdata_best/blob/main/LICENSE). Die sieben Originalpatches samt offiziellen URLs, Hashes und Vorher-/Nachher-Dateihashes liegen im Quell-Lock. Ein Dokumentationshunk wird ausdrücklich ausgelassen; alle vorgesehenen Codehunks werden ohne Fuzz angewendet. Lokal verifizierte Herausgebersignaturen der Quellarchive werden nicht behauptet.

## Verkleinerte native Eingangsfläche

PNG, JPEG, GIF, TIFF, WebP, OpenJPEG und zlib sind beim nativen Build deaktiviert. Ebenso entfallen CLI, Training, OpenMP, Grafik, Archiv- und Curl-Unterstützung. Die Brücke erhält ausschließlich begrenzte rohe RGBA-Pixel und das feste, vor Nutzung hashgeprüfte Rohmodell. Sie exponiert keine allgemeine Dateisystem-, Konfigurations- oder Sprachmodellfunktion. Der Modell-FileReader lehnt jeden Dateizugriff ab.

Der Browser dekodiert das Benutzerbild vor der Verkleinerung. Dieser getrennte Bilddecoder bleibt eine zu aktualisierende Abhängigkeit des Betriebssystems/WebViews. Die Beschränkung auf 256 MiB betrifft ausschließlich den linearen WASM-Speicher, nicht den gesamten Browserprozess. Der äußere Worker-Watchdog bleibt erforderlich. Die allgemeine Loader-Vorlage enthält Fallback-Code; die App übergibt das bereits geprüfte WASM unmittelbar und erlaubt keine alternativen Ressourcen.

Die alten `tesseract-core-lstm.js` und `.wasm` werden nicht mehr mitgeliefert. Das Vendor-Werkzeug entfernt bekannte Altdateien nur bei bestätigtem Hash und bricht bei fremden oder veränderten Einträgen ab. Es prüft sämtliche Eingaben vor der Änderung, publiziert einen vollständig zurückgelesenen Staging-Ordner und behandelt Wechsel-/Rückwechselfehler ausdrücklich.

## Reproduktion und Nachweise

Die [Buildanleitung](../native/ocr/README.md) beschreibt den vollständig lokalen Build mit gepinnten Archiven und portablem Werkzeugbestand. Der Builder lädt nichts herunter und verändert keine globalen Einstellungen. Das neue Arbeitsverzeichnis muss leer beziehungsweise neu sein. Die archivierten Originalquellen gehören zur Nachbaubeschaffung; SDK und Arbeitsverzeichnisse gehören nicht in die App.

Zwei getrennte Release-Builds und ein Linklauf mit der öffentlichen Brücke liefern identische JavaScript- und WASM-Bytes. Linkmaps sind wegen Arbeitsverzeichnispfaden nicht bytegleich. Die Prüfmappe enthält Konfigurations-, Build- und Laufnachweise; tatsächlicher Betrieb ist von reinen Versionsmetadaten unterschieden. Details stehen im [Prüfbericht 0.17.56](PRUEFUNG-NATIVER-OCR-0.17.56.md).

Ein zusätzlicher spezialisierter Test manipulierter interner Binärstrukturen wurde vom automatischen Sicherheitsfilter blockiert und bleibt offen. Normale Beispieldaten, Integritätsabwehr vor Ausführung und ein ASan-/UBSan-Lauf sind andere Nachweise. Daraus folgen weder vollständige Schwachstellenfreiheit noch eine allgemeine CVE-, Datenschutz- oder Echtpilotfreigabe.
