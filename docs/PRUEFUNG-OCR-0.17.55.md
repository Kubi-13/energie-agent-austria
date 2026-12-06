# OCR-Sicherheitsgrenze · 0.17.55 Alpha

Stand: 6. Dezember 2026. Nur erfundene Rechnungen, lokale Testabläufe und getrennte Testsysteme. Keine realen Zugänge, keine Cloud und kein Zugriff auf bestehende Haushaltsprofile.

## Festgestellter Stand und Änderung

Der bisherige Core aus `tesseract.js-core` 7.0.0 enthält tatsächlich die native Versionskennung **5.1.0-288-g2a9c1**. Eine Quell-VERSION-Datei mit 5.3.0 ist kein Beweis für einen neueren ausgelieferten Kern. Kein passender neuerer gepatchter Core-WASM-Release wurde belegt. Ein Paketname oder ein blindes npm-`latest` ersetzt keine Binärzuordnung.

0.17.55 verwendet deshalb einen eigenen engen MIT-Worker statt des allgemeinen Tesseract.js-Workers. Dessen zusätzliche neun npm-Laufzeitpakete werden nicht mehr mitgeliefert. Der native Core bleibt unverändert: Es wird **kein nativer Patch** der unten genannten CVEs behauptet.

- Das deutsche Modell wird beim Build aus einem vollständig SHA512-geprüften Archiv begrenzt entpackt. Im Betrieb gibt es keinen gzip-Modellparser oder Modellcache. Die tatsächlich an die Engine übergebenen RAW-Bytes werden vor dem Schreiben ins flüchtige Worker-Dateisystem auf exakte Länge und SHA256 geprüft.
- Die tatsächlichen WASM-Bytes werden vor der Kompilierung auf exakte Länge und SHA256 geprüft und anschließend ohne erneuten Abruf verwendet. Die unveränderte lokale JavaScript-Glue-Datei gehört wie der eigene Worker zur vertrauenswürdigen, beim Build festgelegten Paketnutzlast. Es gibt keine scheinbare Integritätszusage durch „prüfen und anschließend andere Bytes erneut laden“.
- Die Browser-/WebView-Bildgrenze dekodiert nur begrenzte PNG/JPEG/WebP-Dateien. Frische Canvas-Pixel, höchstens vier Millionen Pixel und 3.200 Pixel Seitenlänge, werden als RGBA übergeben. Die Engine erhält weder die ursprünglichen komprimierten Bildbytes noch eine neu komprimierte Bilddatei. Native `SetImage(pointer,width,height,4,stride)` ersetzt `pixReadMem`.
- Fünf feste Schritte, feste Sprache/Optionen, strikte Nachrichtenhüllen, eine laufende Erkennung, Abbruch und 90-Sekunden-Zeitgrenze bleiben erhalten. Keine allgemeinen Datei-, Modell-, Konfigurations- oder URLbefehle. Workerdiagnosen verlassen die Grenze nur als fester Fehlercode.
- Ungültige AbortSignal-Ersatzobjekte können den Adapter nicht mehr dauerhaft blockieren. Deserialisierungsfehler sowie passende, aber ungültige Workerantworten brechen geschlossen ab. Fremde und verspätete Antworten können keinen aktuellen Auftrag abschließen.

## Herkunft und feste Bytes

| Bestandteil | Bytes | SHA256 |
| --- | ---: | --- |
| Unveränderte Core-Glue `tesseract-core-lstm.js` | 89.261 | `6510efc4e8b45c5465df30679b9911ffe0071cd2ee982fa064e6f5136ef2de85` |
| Unverändertes Core-WASM | 2.855.361 | `66b17df6e20c5329a17ffa9c202a47eaa3e32500b253d4c7f38e7f2bc01457c3` |
| Festes entpacktes deutsches Modell | 2.070.514 | `a1b72cc25753eac167edfef5af4448a8dc34973503a2265c34c84520f896eb03` |

Die Herkunft, Originalarchive, Transformation und alle sechs Vendor-Dateihashes stehen im Manifestformat 2 unter `dist/vendor/invoice-ocr/manifest.json`. Das Vendorwerkzeug prüft alle Eingaben und die gepflegten Lizenzhinweise vor der Veröffentlichung eines neuen Dateisatzes. Unbekannte/geänderte Altdateien werden nicht als vermeintlicher Ballast entfernt. Die vollständigen nativen und Modell-Lizenzhinweise bleiben erhalten; [Lizenz- und Herkunftsdokumentation](RECHNUNGSFOTO-LIZENZEN.md).

## Einordnung der drei Hinweise

| Hinweis | Voraussetzung laut Quelle | Maßnahme im vorgesehenen App-Pfad | Grenze |
| --- | --- | --- | --- |
| CVE-2026-73067, DAWG-Modellloader | Präparierte traineddata-Datei | Kein Modellimport; exaktes festes Modell vor `Init` kryptografisch geprüft | Keine Behauptung, dass alter nativer Loader allgemein gepatcht ist |
| CVE-2026-119340, Modell-Matrixdimensionen | Präpariertes Sprachmodell | Dieselbe feste, größen- und hashgeprüfte Modellgrenze | Neue Sprachen/Modelle benötigen eine neue Prüfung |
| CVE-2022-37434, zlib | Betroffene Implementierung und `inflateGetHeader` bei präpariertem gzip-Header | Kein komprimiertes Modell und keine kodierte Bilddatei an der nativen Eingangsgrenze; nur geprüftes RAW-Modell und RGBA | Kein vollständiger interner WASM-Aufrufgraph und kein pauschaler Ausschluss sämtlicher Bilddecoder-/Enginefehler |

Quellen: [Tesseract DAWG-Advisory](https://github.com/tesseract-ocr/tesseract/security/advisories/GHSA-x3vq-7rr7-5x3h), [Tesseract Matrix-Advisory](https://github.com/tesseract-ocr/tesseract/security/advisories/GHSA-6xhq-wvww-6xfg), [zlib-Advisory](https://github.com/advisories/GHSA-cfmr-vrgj-vqwv), [zlib-Fix 1.2.13](https://github.com/madler/zlib/releases/tag/v1.2.13), [Core-Release](https://github.com/naptha/tesseract.js-core/tree/v7.0.0).

## Prüfbelege und verbleibende Grenzen

Die Paket- und Laufnachweise werden versionsgebunden in der lokalen Prüfmappe `OCR-Sicherheit-0.17.55` geführt. Echte Offline-OCR mit erfundenem Zählpunkt, Vertragsbestätigung, unveränderter künstlicher Rechnung, vier Varianten, Abbruch und Last wurde geprüft. Manipulierte WASM-/Modellbytes werden separat vor Kompilierung beziehungsweise vor Modellschreiben und Initialisierung angegriffen. Node-VM-Prüfungen mit künstlicher Engine und echte Browser-WASM-Läufe sind getrennte Nachweise.

Die vollständigen Hostläufe bestehen: **863 JavaScript-Prüfungen, 204 Python-Prüfungen plus drei ausdrücklich ausgelassene Fälle und 172 JVM-Einzelprüfungen**. Darin enthalten sind 26 neue Worker-, 16 Adapter- und zwölf Vendorfälle; Teilmengen werden nicht zusätzlich gezählt. Zwei echte Offline-Browser-Manipulationsfälle weisen veränderte WASM- beziehungsweise Modellbytes vor Nutzung ab. Echte OCR der unveränderten künstlichen Rechnung und fünf Varianten einschließlich 4000×2250, zwölf serielle Erkennungen, 16 parallele Anfragen, acht Abbrüche sowie Fehler/Wiederanlauf bestehen.

Im eigens neu angelegten leeren Android-16-/API-36-Gast mit WebView 133.0.6943.137 bestehen **35 native Prüfungen** einschließlich echter installierter MainActivity, Vertragsansicht und OCR-Worker. Nur die Bildquelle wird durch künstliche Canvasdaten ersetzt. Der native Bericht bestätigt die Bereinigung seiner eigenen Teststores. Das physische Handy und vorhandene Profile werden nicht als Testmaterial verwendet. Ein Emulator ist kein Hardware-Keystore-, Kamera-, SAF- oder manueller Touch-Nachweis am physischen Handy. Ein Offline-Browserlauf ist kein Betriebssystem-Netzwerkmitschnitt.

Geprüfte Standard-Test-APK: **0.17.55-test / 17055**, SHA256 `cf543894a68093eae755621934003979eff10e9dec4cc58f2a541a3b28175bf9`, lokales Testzertifikat. Die tatsächlich im Gast installierten APK-Bytes wurden erneut dieser Prüfsumme zugeordnet. Dies ist keine dauerhafte öffentliche Herausgebersignatur und kein Update-Test mit Altprofil. Quellarchiv-/Desktopkopie-Hashes und abschließende Emulatorbereinigung stehen in der zugehörigen Prüfmappe; keine Veröffentlichung und kein neuer Windows-Installer.

Der Browserbilddecoder kann bis 40 Millionen Quellpixel verarbeiten und nicht synchron abgebrochen werden. Ein fester maximaler Prozess-RAM-Verbrauch wird nicht zugesichert. Worker-Abbruch und Einzellaufbegrenzung sind keine vollständige Speichersicherheitsprüfung aller Browser- und nativen Komponenten. Modell-/WASM-Pinning schützt nicht bei bereits beliebiger Skriptausführung im vertrauenswürdigen App-Code oder vollständig manipuliertem APK.

Dieser Nachweis gibt weder einen echten Anbieterzugang noch die sechs [Echtpilot-Abnahmen](ANDROID-PILOT.md) frei. [Stand des vorigen Sicherungswegs](PRUEFUNG-HANDYSICHERUNG-0.17.54.md) bleibt historisch; bestehende Profile und Sicherungsformate werden durch die OCR-Änderung nicht migriert.
