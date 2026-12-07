# Änderungsprotokoll

## 0.17.69 Alpha · native Alias-Korrektur und begrenzte Emulatornachweise

- Neue Version statt Überschreiben von 0.17.68: Dessen nativer Sicherungsrundlauf stoppte nach sechs von zehn Prüfgruppen. Ein legitimer Android-Systemalias des privaten NoBackup-Ordners ließ ein leeres Wiederherstellungsziel fälschlich gesperrt. Kein Überschreiben beobachtet; Testbereinigung nachgewiesen.
- Gezielt kanonisierter, vom Android-Kontext gelieferter privater Speicherbereich ist die Korrekturrichtung. Freie Pfade, fremde Profile, Symlinks und belegte Ziele werden dadurch nicht freigegeben. Die konkrete Korrektur wurde separat im neuen Paket nachgetestet.
- Native Basisprüfung (10 Gruppen), vollständiger Archiv-Rundlauf (10 Gruppen) und leere native Oberfläche (4 Gruppen) im isolierten Emulator am neuen APK bestanden. Die 24 Gruppen sind unterschiedliche Nachweise, keine pauschale Komplettabnahme. Zusätzlich erfundene native Datensätze nach Prozessende und Emulatorneustart mit neuer PID und unveränderten Ciphertextprüfsummen wieder geöffnet und eigene Testablage bestätigt bereinigt; kein echter Job-/Anbieterbetrieb. Physisches Gerät, SAF-Bedienung, echte TLS-/Anbieterverbindung und externer Gegenaudit bleiben offen. Alte Host-/JVM-Nachweise werden nicht umetikettiert.
- Anbieterprofil weiterhin unbestätigt; private `.pilot`-Vorbereitung ohne INTERNET und mit fest geschlossener Kontoprofil-Policy. [Prüfung](docs/PRUEFUNG-PILOT-0.17.69.md) · [To-do](docs/API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md).

## 0.17.68 Alpha · Pilotvorbereitung, Abnahmen offen

- Getrennte native Android-Pilotarchitektur für individuellen Zugang, feste HTTPS-Ziele und bestätigten einzelnen Zählpunkt. Gateway-OAuth und persönliche Smart-Meter-Verknüpfung bleiben getrennt; der reale Account-Gate bleibt gesperrt und `.pilot` ohne INTERNET.
- REAL-Verbrauchshistorie, begrenzte tägliche Jobs, lokaler Hinweisagent und Viertelstundengrafik vorbereiten; Beispiele und bestehende Profile bleiben getrennt.
- Eigenen authentisierten Nutzinhalt für verschlüsselte API-Verlaufssicherung ergänzen. Das vorhandene EAA-BACKUP-1-Kryptoformat bleibt erhalten; keine automatische Haushalt-/Foto-, Anmelde- oder Freigabeübernahme. Der feste erweiterte Zahlenbereich gilt nur für private Sicherungsinhalte, nicht für den normalen API-Decoder.
- Synthetische Funktions-, Fehler- und Benchmarkprüfungen ergänzen. Paketgebundene Native-/Emulatornachweise und neuer unabhängiger Audit sind vorläufig offen und werden erst nach Auswertung gesondert dokumentiert. [Nächste Schritte](docs/API-PILOT-0.17.68-NAECHSTE-SCHRITTE.md).

## 0.17.67 Alpha

- Kleine Android-Bestätigungen von der Großtransferreserve ausnehmen; eine unklare Rückmeldung nach einer bestätigten Fotoänderung verspricht keine unveränderten Daten. Umfangreiche Transfers bleiben begrenzt.

- Zeitabhängige CI-Annahme im TLS-Überlasttest ersetzt: begrenzt auf tatsächlich leeren Verbindungstracker und freie Workerplätze warten, dann genau eine gültige Anfrage. Kein Retry und keine Änderung am Produktivcode.
- Nachweise mit absichtlich verzögerten Workern und zehn getrennten Wiederholungen. Neue Paketidentität statt Überschreiben des bereits erzeugten Standes 0.17.66. [Zuordnung](docs/PRUEFUNG-QUELLFREIGABE-0.17.67.md).

## 0.17.66 Alpha

- Statischen Daybreak-Scan von 0.17.64 getrennt ausgewertet. Windows-Herausgebersignierweg ohne Override stillgelegt, bis privater Workspace und Dateikustodie abgenommen sind. Keine vorhandene Paketdatei überschrieben.
- Python-TLS erst in begrenzten Workern aushandeln; ungültige Anfragen können gültige Berechtigungen nicht mehr über einen gemeinsamen Fehlerzähler aussperren.
- Archivierte serielle Liveprofile ohne authentisierte Herkunft vor I/O gesperrt; Offline-Decoder bleiben prüfbar.
- Android-Sicherungs-/Fotoarchivübergaben vorläufig auf höchstens 8 MiB beziehungsweise weniger bei knappen Ressourcen begrenzt, mit klarer vollständiger Ablehnung statt Auslassen oder Löschen von Fotos. Desktop-/Browserformat weiterhin bis 32 MiB.
- [Befunde, Nachweise und Grenzen](docs/PRUEFUNG-DAYBREAK-0.17.66.md). Kein erneut abgeschlossener externer Scan dieser Ausgabe.

## 0.17.65 Alpha

- Eigene temporäre Testverzeichnisse auf Windows und macOS vor der Verwendung kanonisieren. Damit prüfen die Build-/OCR-Fixtures auch bei 8.3-Pfaden beziehungsweise `/var`-Alias die beabsichtigten Inhalte. Der produktive Pfad-/Symlinkschutz wird nicht abgeschwächt.
- Neue Paketversion statt Überschreiben des bereits erzeugten Standes 0.17.64. Die nativen Android-Anwendungsklassen bleiben unverändert; echte Anmeldung und Netzwerkzugriff bleiben gesperrt.
- Der zusätzliche Daybreak-Cloudscan maximaler Prüftiefe ist ausdrücklich an Commit `bca8d0319582c5768d770fe37a518dbd7a65d538` / 0.17.64 gebunden. Ein laufender Scan wird nicht als Freigabe der neueren Ausgabe ausgegeben. [Prüfung und Zuordnung](docs/PRUEFUNG-QUELLFREIGABE-0.17.65.md).

## 0.17.64 Alpha

- Nativen Wiener-Netze-Transport als gesperrte Vorbereitung ergänzt: feste GET-Ziele, begrenzte Header/UTF-8/JSON-Antworten, Abbruch und getrennte, verschlüsselte Zugangsablage. Kein produktiver Socket-/Anmeldepfad und weiterhin keine Android-INTERNET-Berechtigung; die sichtbare App verwendet Beispiele.
- Verspätete Wiener Abrufantworten können nach Sitzungsschluss nicht mehr in die Beispielhistorie schreiben. Speicher ohne einen passenden Abbruchvertrag verweigern diesen Schreibweg.
- Synthetische Prüfungen durchlaufen den Transportcode, strenge JSON-Auswertung, verschlüsselten Zugang und vorhandene Tages-/Historienvalidierung. Last, Fehlerantworten, fremde Kontexte, manipulierte Daten, Fristen und simulierte unerlaubte Ziele sind Bestandteil der Prüfung.
- Digitale Originalrechnungen vor einem späteren OCR-Training als Projektziel dokumentiert. [Prüfumfang und offene Grenzen](docs/PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md).

## 0.17.58 Alpha

- Ungültige interne Abbruchsignale können den Import nicht mehr dauerhaft belegen. Auch fehlerhafte Listenermethoden verhindern die Bereinigung nicht; ein neuer Import bleibt möglich.
- Keine Zwei-Minuten-Frist während der menschlichen Bildauswahl. Der native und Frontend-Watchdog starten erst bei aktiver Bildübernahme; alte oder wiederholte Verarbeitungssignale verlängern sie nicht.
- Blockierende Provider-/MIME-Prüfungen laufen im begrenzten Hintergrundworker. Lokale Provider-, URI-, Berechtigungs-, Byte- und Pixelgrenzen sowie Abbruch und der getrennte OCR-Watchdog bleiben erhalten.
- „Vorhandenes Bild auswählen“ steht direkt in der Android-Ersteinrichtung und öffnet die Dateiauswahl ohne Kameraumweg. Bestätigung bleibt vor dem Speichern erforderlich.
- Der native OCR-Kern und vorhandene Speicherformate bleiben unverändert. [Prüfumfang und Nachweise](docs/PRUEFUNG-BILDIMPORT-0.17.58.md).
- Der bereits gebundene interne Kandidat 0.17.57 wurde vor dem Handytest durch diese neue Version ersetzt und nicht öffentlich weitergegeben.

## 0.17.56 Alpha

- Alten nativen OCR-Kern ersetzt: selbst gebauter Tesseract 5.5.5 und Leptonica 1.87.0 mit sieben offiziellen Sicherheits-Backports. Tatsächliche Laufzeitversionen und reproduzierte JS-/WASM-Bytes werden geprüft.
- Kleine eigene C-Schnittstelle für festes Rohmodell und begrenzte RGBA-Pixel. Keine nativen Bildcodecs, kein allgemeines Dateisystem, keine freien Konfigurations- oder Sprachmodellfunktionen; WASM-Linearspeicher maximal 256 MiB.
- Quell-/Patch-/Werkzeugpins, Offline-Buildwerkzeug, vollständige Lizenzen und Runtime-Lock aufgenommen. Vendor-Veröffentlichung prüft die komplette neue Dateimenge vor dem Wechsel.
- Vorhandene Haushalte, Sicherungsformate und Zugangsspeicher bleiben unverändert. Prüfung nur mit erfundenen Daten, keine echte API- oder öffentliche Sicherheitsfreigabe. [Nachweise](docs/PRUEFUNG-NATIVER-OCR-0.17.56.md).

## 0.17.55 Alpha

- Eigener enger OCR-Worker statt allgemeinem Tesseract.js-Worker. Nur festes deutsches RAW-Sprachmodell und frisch erzeugte, begrenzte RGBA-Pixel gelangen in den unveränderten Core; keine Modell-, Datei- oder URLfunktion für Benutzer.
- Modell und WebAssembly werden vor Nutzung nach Länge und SHA256 geprüft. Komprimierte Bilder und gzip-Sprachdaten entfallen im nativen Erkennungspfad. Unbenutzter Worker und seine zusätzlichen npm-Laufzeitbestandteile werden nicht mehr mitgeliefert.
- Ungültige Abbruchsignale können den OCR-Lock nicht mehr dauerhaft belegen. Worker-Antworten sind streng an Auftrag und Aktion gebunden, Deserialisierungsfehler werden behandelt und Diagnosen auf feste Fehlercodes begrenzt.
- Keine Änderung bestehender Haushalte, Sicherungsformate oder Zugangsspeicher. Diese Eingangsbegrenzung behauptet keinen nativen Sicherheits-Patch des älteren Core-WASM.

## 0.17.54 Alpha

- Kurzer Fehlerhinweis direkt am Rettungscodefeld, damit er auch bei geöffneter Tastatur über der unteren Navigation lesbar bleibt. Die ausführliche Erklärung bleibt zusätzlich im Statusbereich erhalten.
- Keine Änderung des Sicherungsformats oder der nativen Speicherung. Die vollständige Haushaltssicherung und die getrennte NÖ-Historie werden weiterhin ausdrücklich bestätigt.

## 0.17.53 Alpha

- Ein Fehler beim Entschlüsseln erscheint auch unmittelbar am Rettungscodefeld und bleibt bis zur Korrektur oder einem neuen Versuch erhalten. Die Fehlermeldung ist mit dem Eingabefeld verknüpft; ein Foto-Kompatibilitätsproblem erklärt keinen gültigen Code für ungültig.
- Kleine Handyansichten und geöffnete Bildschirmtastaturen verdrängen die Erklärung dadurch nicht mehr allein in einen oberen Statusbereich. Speicherung und Wiederherstellung behalten ihre ausdrücklichen Bestätigungen.
- Keine Änderung des Sicherungsformats, der nativen Zugangsspeicher oder der bestehenden Profile. Frühere Pakete bleiben unverändert; echte Betreiberzugänge bleiben gesondert freizugeben.

## 0.17.52 Alpha

- Zweites ausdrücklich synthetisches Beispielprofil für Netz Niederösterreich im bestehenden Android-Demoguide. Eigene feste Kennung, kanonische Beispieltage ohne Wiener API-Parser, verschlüsselte Ablage, Schlüsselalias und Job-ID.
- Profilgebundene Sicherung und Wiederherstellung ohne freie Betreiber-/Pfadangaben. Alte Wiener v3-Sicherungen und ihr kanonischer Klartext bleiben unverändert lesbar; eigene Haushalte, Rechnungen und Fotos bleiben getrennt.
- Die Willkommensseite liest und repariert keine Beispielhistorien. Ein bewusst geöffnetes Beispielprofil gleicht nur seine eigene zuvor freigegebene Automatik ab.
- Beschleunigte Beispielprüfungen ersetzen keinen echten Betreiberzugang, keine real verstrichenen 14 Tage und keine vollständige Abnahme des Echtpiloten. Cloud bleibt getrennt.

## 0.17.51 Alpha

- Anschlusscheck im bestehenden Verbindungsassistenten: freiwillige Hinweise zu Konfiguration, angebotenen Werten und Übermittlung getrennt von tatsächlicher Freigabe und Verbindung. Keine neuen Haushaltsspeicherfelder oder unverschlüsselten Entwürfe.
- Tageswerte werden nicht zu Viertelstunden, monatliche Bereitstellung nicht zum täglichen Vortagsabruf und eine Modellangabe nicht zum Echtzeitnachweis. Unbekannte und widersprüchliche Angaben bleiben verständlich offen.
- Das vollständige aktive Android-Pilotziel bleibt in sechs Abnahmen dokumentiert. Die Application ist nach Nutzerrückmeldung weiterhin INACTIVE beziehungsweise ohne neue Antwort. Echte Anmeldung, Transport, eigene reale Abrufkette und Livepilot bleiben eigene offene Schritte; die Cloud bleibt getrennt. [Pilotplan](docs/ANDROID-PILOT.md).

## 0.17.50 Alpha

- Einfache, klar getrennte Offline-Freigabeübung mit Beispiel-Zählpunkt, bewusstem Bestätigen, wartender Antwort, Ablehnung, Abbruch, Ablauf und Widerruf. Keine echte Portal- oder EDA-Freigabe und kein neuer Netzwerkzugang.
- Messwertqualität L1/gemessen, L2/Ersatzwert, L3/vorläufig und unbekannt bleibt von Vollständigkeit getrennt sichtbar und in Historie, CSV und verschlüsselter Sicherung erhalten. Qualitätskorrekturen mit unveränderter kWh werden übernommen.
- Keine scheinbar sicheren Spitzen-, Nacht- oder Sparhinweise bei Lücken und nicht gemessenen Werten. Kein Kostenbetrag aus L3 oder unbekannter Qualität; der optionale Zusatzagent erhält solche Tage nicht.
- Alte Direktstarter `Start-Handy.cmd` und `Start-Privater-Test.cmd` entfernt; `Start.cmd` öffnet die aktuelle lokale App. Historische Prototypen und ihre Prüfnachweise bleiben ausdrücklich abgegrenzt.
- Österreichweite, lokale Entwicklung und eine mögliche Cloud-Ausgabe bleiben getrennte Ziele mit eigenen Daten-, Schlüssel- und Freigabegrenzen. Rechtliche und echte Betreiberabnahmen bleiben vor dem Echtbetrieb offen. [Umfang und Grenzen](docs/FREIGABE-UND-QUALITAET.md).

## 0.17.47 Alpha

- Drei Einrichtungs-Schritte und ein freiwilliger Vertrag; die OCR-Prüfung zählt als Bestätigung ohne erneuten gleichen Klick. Erweiterte Online-/P2P-Informationen bleiben erreichbar.
- Einfacher Agent mit zunächst einem Hinweis, direkter Historienexport und aufgeräumter Sicherungseinstieg mit verständlichen Fehlern. Keine neuen Speicherformate oder Berechtigungen.
- Speicherwahl nach Fehler wieder abwählbar, unklarer Schreibabschluss ehrlich benannt. Unverändertes kanonisches Laden vermeidet neue Schreibvorgänge; Fristenbereinigung bleibt wirksam.
- Unterbrechungen und Fehlversuche in Browser und installierter Android-App mit ausschließlich erfundenen Daten geprüft. [Nachweise](docs/PRUEFUNG-ABLAUF-0.17.47.md).

## 0.17.46 Alpha

- Die getrennte gespeicherte Android-Beispielhistorie erhält einen eigenen verschlüsselten Sicherungstyp mit Vorschau, Rettungscode und bestätigter Übernahme. Verbrauchstage, Vergleichswerte, Qualität und Lücken bleiben erhalten; Zugangsdaten, Geräteschlüssel und tägliche Freigaben werden nicht übertragen.
- Der Willkommens-Gerätewechsel erkennt den Sicherungstyp vor jedem Haushaltszugriff. Neue Ziele bleiben pausiert; abweichende vorhandene Verläufe werden nicht überschrieben und identische Wiederholungen schreiben nicht erneut.
- Native Importprüfung bindet die Bestätigung an Nutzlast, Zielrevision, Besitzer, Vorschaufrist und Wiener Kalendertag. Die 30-Tage-Frist gilt auch für Vergleichswerte.
- Zwei getrennte Wegwerf-Androidgeräte prüfen tatsächliche WebCrypto-/Keystore-Sicherung, Fehlversuche, Profiltrennung, Wiederholung und Prozessneustart mit Beispieldaten. Echte API-Zugänge und INTERNET bleiben gesperrt. [Prüfumfang und Grenzen](docs/PRUEFUNG-HISTORIENSICHERUNG-0.17.46.md).

## 0.17.43 Alpha

- Android erhält einen getrennten nativen Wiener-Netze-Beispielanschluss mit begrenzter Datenprüfung und ausdrücklicher Zählpunktauswahl. Ein dreistufiger Assistent übergibt die künstlichen Ergebnisse an die bestehende Übersicht und den lokalen Agenten.
- Native und JavaScript-Sitzungen widerrufen alte Besitzer und verspätete Ergebnisse. Ein erteilter nativer Begin-Token wird auch bei sofortigem oder reentrantem Schließen gezielt beendet. Ein fehlgeschlagener Demo-Aufbau kehrt zur Willkommensseite zurück.
- Die Android-Demo liest frühere Anschlussangaben erst nach bewusstem Klick unter Daten, zeigt dort nur die gekürzte Zählpunktkennung und übernimmt sie nicht in die Beispielübersicht.
- Neue JVM-, JavaScript-, Browser- und optionale MainActivity-Instrumentierungsfälle prüfen diese Grenzen. Das Manifest enthält weiterhin kein INTERNET; echte Schlüsselablage, Anmeldung und Hintergrundabrufe sind weitere Etappen.

## 0.17.42 Alpha

- Der Wiener-Netze-Anschluss verarbeitet `zaehlpunktnummer` und den bisherigen Alias `zaehlpunkt`. Bei doppelten, ungültigen oder widersprüchlichen Kennungen wird keine Auswahl übernommen. Ein streng begrenzter `$rootArray`-Wrapper wird neben Listen und Einzelobjekten unterstützt; seine tatsächliche Verwendung beim Anbieter bleibt unbestätigt.
- Synthetische Vertragstests prüfen Zählpunktformen, Metadatensparsamkeit und Fehlergrenzen. Ein plattformübergreifender Python-/JavaScript-Test führt den künstlichen Abruf bis zur lokalen Agentenauswertung, einschließlich Zeitumstellung, Lücken und unbestätigter Qualität.
- Die inzwischen vorliegenden API-Unterlagen sind eingeordnet. Der persönliche Support-Verknüpfungsweg und die offenen Bedingungen für öffentliche native Apps werden getrennt geführt. Ein verbindliches Ziel mit Abnahmekriterien beschreibt die weiteren Schritte bis zum API-Betrieb für viele Haushalte.
- Echte Zugänge, Tokenverfahren, Android-Netzberechtigungen und historische Pakete bleiben durch diesen lokalen Schritt unverändert.

## 0.17.41 Alpha

- Die sechs zusätzlichen Ziele für einen verlässlichen öffentlichen Alltagseinsatz erhalten einen verbindlichen Etappen- und Abnahmeplan. Plattform- und Freigabeunterlagen trennen den aktuellen Quellstand von historischen Paketnachweisen.
- Ein begrenzter lokaler Beispielkoordinator bereitet tägliche Abrufe und das Nachholen fehlender Tage vor, mit Offline-Status, Wartezeiten, Zeitumstellung und Widerruf verspäteter Antworten. Echte Betreiberzugänge und Android-Hintergrundarbeit bleiben separate Aufgaben.
- Für den Wiener-Netze-Anschluss sind die noch fehlenden technischen Unterlagen und ein nicht versandter Anfragetext festgehalten. Die vorhandene Freigabemitteilung ersetzt keine API-Spezifikation.

## 0.17.40 Alpha

- Ein späterer Abbruch einer Sicherung nach dem Gerätewechsel bewahrt die eigene Haushaltssitzung. Der direkte Rückweg zur Startseite gilt für die noch unbestätigte erste Wiederherstellung.
- Zwei zusätzliche Ablaufprüfungen decken erneutes Öffnen, Abbrechen und Android-Zurück mit wiederhergestellten Sitzungsdaten ab.

## 0.17.39 Alpha

- Der Android-Gerätewechsel startet direkt mit drei ruhigen Schritten: Datei, Rettungscode und geprüfte Übernahme. Zusatzinformationen sind einklappbar; die Speicherwahl bleibt ausdrücklich.
- Der Abbruch führt sicher zur Startseite, ein abgeschlossener Import zur eigenen Übersicht. Bestätigungs- und Teilfehlerhinweise bleiben sichtbar.
- Unbestätigte Wiederherstellung normalisiert vorhandene Haushaltsdaten nur im Arbeitsspeicher; ein verspäteter Fehler einer alten Sitzung beeinflusst keine neuere Sitzung.

## 0.17.38 Alpha

- Die native Sicherungsdateiprüfung scannt große Fotodateien begrenzt und linear. Verschlüsselungs- und Dateifehler erhalten getrennte verständliche Meldungen.

## 0.17.37 Alpha

- Android-Fotoimporte koordinieren den Speicher auch über Activity-Wechsel hinweg; große Sicherungsantworten erhalten eine begrenzte Fehlerbehandlung bei Speichermangel.

## 0.17.36 Alpha

- Android-Haushaltssicherungen enthalten jetzt auch die verschlüsselt abgelegten Zählerfotos und ihre Metadaten. Alte Sicherungen bleiben lesbar.
- Die Wiederherstellung zeigt den Fotoumfang vor der Bestätigung, prüft Kapazität und Bestand, ergänzt neue Fotos und überspringt vorhandene Kopien. Ein unbestätigter Fototeil wird ausdrücklich angezeigt.

## 0.17.35 Alpha

- Android-Ersteinrichtung blendet den neuen Zählerscan auch im zweiten Einrichtungsschritt sichtbar ein. 0.17.34 bleibt ein separat gekennzeichnetes lokales Prüfpaket.

## 0.17.34 Alpha

- Android erhält im Stromanschluss-Assistenten eine lokale Erkennung von QR- und Strichcodes mit Bestätigung erkannter Anschlussangaben.
- Zählerfotos können nach Bestätigung verschlüsselt auf dem Gerät aufbewahrt und als ausgewählter PDF-Beleg exportiert werden.

## 0.17.33 Alpha

- Die Übersicht zeigt Tagesverbrauch, Messintervalle, Datenstand und Energiegemeinschaft in dieser Reihenfolge.
- Der Vertrag beginnt mit dem lokalen Rechnungsscan. Die manuelle Eingabe ist in der erweiterten Ansicht verfügbar.
- Die Anschluss- und Vertragsauswahl enthält getrennte österreichische Verzeichnisse für Netz und Lieferung.

## 0.17.32 Alpha

- Beim Wechsel von der einfachen zur erweiterten Ansicht erscheinen die ergänzenden Hinweise wieder.

## 0.17.31 Alpha

- Die erweiterte Datenansicht exportiert eigene Viertelstundenwerte aus einem gewählten Zeitraum als lokale CSV.
- Ein einzelner Einstieg führt in der einfachen Ansicht vom Beispiel oder der leeren Übersicht zu den eigenen Daten oder zur Einrichtung.

## 0.17.30 Alpha

- Die Android-Übersicht verwendet auch im Liniendiagramm dieselben Datumsfarben wie die übrigen Verbrauchsdiagramme.

## 0.17.29 Alpha

- Diagramme kennzeichnen den Vortag grün und den heutigen Verlauf hortensienblau. Momentanleistung und Verbrauchsanzeige stehen in Weiß.

## 0.17.28 Alpha

- Die Tabletansicht einer Lesestation lässt zwischen Live-Netzbezug in Watt und abgeschlossenen Viertelstunden in kWh wechseln. Die Tagesansicht erklärt unter **Daten**, welche Messwerte dort zur Verfügung stehen.

## 0.17.27 Alpha

- Die Daueransicht zeigt die simulierten Stromflüsse von PV-Anlage, Haushalt, Batteriespeicher und Netz. Die vier Kacheln erklären den jeweiligen Stromfluss. Uhrzeit und Speicher lassen sich für den Vergleich umstellen.

## 0.17.26 Alpha

- Die Android-Oberfläche verwendet ein dunkles Violett-Grün-Farbschema mit weißer Schrift. Violette und grüne Diagrammlinien bleiben durch ihre Linienform unterscheidbar.

## 0.17.25 Alpha

- Neue Android-Profile und die Demo öffnen in der einfachen Ansicht. Am unteren Ende jedes Bereichs lassen sich Simulation, API, Netztarife, P2P und zusätzliche Vertragsfelder über **Erweiterte Ansicht** einblenden.

## 0.17.24 Alpha

- Die Android-Ersteinrichtung zeigt drei Schritte: Vertrag, Stromanschluss und Speicherwahl. Vertrag und Anschluss lassen sich später ergänzen. Nach dem Speichern führt der lokale Einstieg direkt zur eigenen Übersicht.

## 0.17.23 Alpha

- Die lokale Android-Ersteinrichtung beginnt beim Vertragsscan und führt danach zur Anschlussvorbereitung. Der Datenstand steht in der Verbrauchsübersicht.
- Der Agent bietet eine interaktive PV-Simulation und getrennte Hinweise für einen Netzbetreiber-Zugang und einen Zusatzagenten.
- Unter **Daten** erklärt die App P2P und Energiegemeinschaften mit den geprüften Fristen und Hinweisen zu Netzentgelten.

## 0.17.22 Alpha

- Android bietet im Reiter **Vertrag** eine lokale Texterkennung für Fotos. Erkannte Vertragsfelder lassen sich auswählen, im Formular prüfen und anschließend bewusst speichern.

## 0.17.21 Alpha

- Die Android-Übersicht zeigt das Haus mit Garten, Photovoltaik und Batteriespeicher direkt beim Verbrauch. Die Daueransicht zeigt weiterhin die simulierten Stromflüsse.
- Der Reiter **Vertrag** ist auch in der Android-Demo sichtbar. Er zeigt erfundene Angaben und führt bei Bedarf zur getrennten lokalen Vertragsansicht.

## 0.17.20 Alpha

- Die Android-Startseite bietet den lokalen Einstieg, die Demo und den direkten Weg zur verschlüsselten Sicherung. Online-Konto, Passwort-Hilfe und Energiegemeinschaft sind als geplante Möglichkeiten sichtbar.

## 0.17.19 Alpha

- Android öffnet beim Start eine Willkommensseite. Von dort geht es zur Einrichtung oder bewusst in die Verbrauchsübersicht mit Beispieldaten.

## 0.17.18 Alpha

- Die Android-Einrichtung zeigt bestätigte Anschlussangaben beim Neustart und führt zu Rechnung oder manueller Auswahl.
- Die Suchhilfe enthält 20 Netzbetreiber. Der optionale Tarifnachschlag zeigt belegte Werte für 14 Netzgebiete vom 1. April bis 31. Dezember 2026.
- Browser und PWA speichern neue Haushaltsprofile dauerhaft nur mit App-Verschlüsselung. Die Browser-Sitzung ohne Passkey arbeitet im RAM.
- Die eigene Android-Kamera übergibt das Bild zur lokalen Texterkennung im Arbeitsspeicher.
- Der Pilotplan beschreibt Verantwortlichkeit, sichere Datenfreigabe und die Prüfung der CRA-Ausnahme im vorgesehenen Betriebsmodell.

## 0.17.16 Alpha

- Beispielsicherungen enthalten sieben aufeinanderfolgende Wiener Kalendertage, auch bei der Zeitumstellung.
- Android erklärt den richtigen Einstieg für eine Haushaltssicherung und schützt offene Entwürfe beim Verlassen der eigenen Übersicht.
- Der Nachtversuch wertet den Starttag nicht als Nacht nach der Änderung.
- Windows zeigt den Tagesverbrauch weiter oben und hält das Diagramm bei großer Schrift lesbar.

## 0.17.15 Alpha

- Ein dauerhaft sichtbarer Datenstand nennt Beispielbetrieb oder eigenen Messtag, Alter und Vollständigkeit; eine vorhandene Historie wird nicht mit einer aktiven Verbindung verwechselt. Die Auswahl älterer Tage bleibt korrekt erhalten.
- Die neu ausgewählte verschlüsselte Sicherungsdatei lässt sich mit dem Rettungscode getrennt prüfen: Entschlüsselung und Modellprüfung ohne Profilzugriff, Vorschautoken oder Übernahme. Beim direkten Prüfen nach dem Speichern wird die Datei mit dem Fingerabdruck der erstellten Sicherung verglichen.
- Der Gerätewechsel führt durch Datei, Code, Inhaltsbestätigung und ausdrückliche Speicherwahl. Unbestätigte, verspätete oder nach zwischenzeitlichen Änderungen eingehende Speicherentscheidungen werden verworfen. Ein Prüfergebnis erteilt keine Zustimmung zur Wiederherstellung.
- Vertragsfelder und Modellgrenze sind auf 200 Zeichen abgestimmt; die Grenze und Fehler werden verständlich erklärt. Windows zeigt den Beispiel-Datenstand samt Datum ausdrücklich an.
- Native Instrumentierung für Household-v2, Keystore, AtomicFile, CAS und echte JS-Bridge ergänzt. Leerer Wegwerf-Emulator wird vor jeder Mutation geprüft; Altprofil-Canaries sind ausschließlich neu erzeugte Testdaten. Kein automatischer Zugriff auf Nutzergeräte. [Lokaler Test](docs/LOKALER-TEST-0.17.15.md)

## 0.17.14 Alpha

- Android erhält eine bewusst geöffnete eigene Haushaltsübersicht mit separater verschlüsselter Ablage und eigenem Keystore-Schlüssel. Der Start und die Beispielansicht lesen weiterhin keine eigenen oder älteren Haushaltsprofile; es gibt keine automatische Migration.
- Die verschlüsselte Android-Haushaltssicherung enthält nun Verbrauchstage, Vertragsdaten, Einstellungen und bestätigte Anschlussangaben. Vollständige Sicherungen sind zwischen Browser und neuer Android-Übersicht austauschbar; die 30-Tage-Speicherfrist wird bei der Wiederherstellung erneut angewandt.
- Native Schreib- und Löschvorgänge prüfen die Speicherrevision; veraltete Besitzer, zwischenzeitliche Änderungen und Fehler entwerten frühere Bestätigungen. Das Abschalten dauerhafter Speicherung und das Verlassen einer ungespeicherten eigenen Sitzung verlangen eine Rückfrage.
- Gerätewechsel zuerst mit erfundenen Haushalten und echter Dateiverschlüsselung geprüft, einschließlich Vertrags-/Preisänderung über die Oberfläche und erneuter lokaler Agent-Auswertung. Keine Cloud-Verbindung oder automatische neue Messwertquelle ergänzt. Physische Android-Keystore-, Datei- und Updatetests bleiben offen. [Anleitung](docs/SICHERUNG.md)

## 0.17.13 Alpha

- Geführte verschlüsselte Sicherung mit zufälligem Rettungscode, eigener Dateiauswahl, Vorschau und Bestätigung vor der Wiederherstellung. Unverschlüsselter JSON-Download der Tagesansicht durch das neue Format ersetzt.
- Browser-Tagesprofil und separate Android-Anschlussvorbereitung haben ausdrücklich verschiedene Sicherungsumfänge. Demo-Wiederherstellung verändert keinen persönlichen Haushalt und berechnet ihren Verbrauch aus den entschlüsselten Beispieldaten. Windows-Beispielseite bietet dieselbe Übung.
- Bei verlorenem Browser-Passkey lässt sich eine vollständige Haushaltssicherung mit einem neuen Passkey schützen. Ein zweiter gleichzeitig gültiger Passkey ist weiterhin offen. Teilweise Anschlussdateien dürfen am gesperrten Einstieg keine vorhandene Historie ersetzen.
- Bestätigungen sind befristet und an den Zustand des Zielprofils gebunden. Auch Änderungen mit anschließendem Zurückändern, Abbruch beim Verschlüsseln und verspätete Datenantworten werden berücksichtigt.
- Offline-Gerätewechsel mit erfundenen Daten, echten Kryptofunktionen und getrennten Browserprofilen geprüft. Native Android-Dateidialoge, physische Geräte, reale Passkey-Anbieter und iPadOS bleiben gesonderte Nachtests. [Anleitung](docs/SICHERUNG.md) · [Kryptografie und Grenzen](docs/BACKUP-KRYPTO.md)

## 0.17.12 Alpha

- Lastprüfung der Rechnungserkennung: wiederholte Normalisierung derselben langen OCR-Zeile beseitigt; begrenzte Kandidatenauswahl und Bestätigungspflicht bleiben erhalten.
- Reproduzierbare lokale Angriffs-/Lastsimulationen und Tablet-Browsertests ergänzt. Keine Freigabe für native iPadOS-Nutzung oder echte Kamera abgeleitet.
- Umsetzungsstand der acht Komfortziele und Android-Anschlussvorbereitung in der Dokumentation berichtigt.

## 0.17.11 Alpha

- Stromrechnung lokal fotografieren oder als JPG/PNG/WebP auswählen; gebündelte Offline-OCR mit Prüfung und ausdrücklicher Bestätigung vor der Übernahme von Zählpunkt und Netzbetreiber.
- Separate Anschlussvorbereitung statt automatischer Profil-/Zählerbindung. Android erhält eine eigene Kamera und einen getrennten verschlüsselten Speicher ohne Zugriff auf Altprofile.
- Bildgrenzen, Abbruch, Worker-Zeitlimit und Löschung der temporären Aufnahme; keine Cloud-OCR. Gerätetests bleiben offen. [Ablauf, Speicher und Grenzen](docs/RECHNUNGSFOTO.md).

## 0.17.10 · Einfache Übersicht und begleiteter Nachtverbrauchsversuch

- Drei Aussagen zeigen den gewählten Verbrauchstag, einen echten Vergleich zweier Siebentageszeiträume und einen lokalen Hinweis. Fehlende Messwerte, unbestätigte Qualität und unterschiedlich lange Zeiträume durch die Zeitumstellung verhindern irreführende Vergleiche.
- **Einfach anzeigen** bietet größere Schrift und einen bei Bedarf erreichbaren Verlauf. Die Browser-Haushaltsansicht speichert die Wahl nur im bereits gewählten Profilspeicher; eigenständige Demos behalten sie ausschließlich für die Sitzung.
- Der freiwillige Nachtverbrauchsversuch vergleicht 00–05 Uhr an sieben vollständigen Tagen davor und sieben Tagen danach. Persönlicher Start erst mit vollständiger Vorherwoche. Im Beispiel wird ein eigener erfundener Zeitraum durchgespielt. Ein Mitternachtswechsel zwischen Prüfung und Startdatum ist durch eine Regression abgesichert.
- Start und Beenden eines geschützten persönlichen Versuchs verwenden dieselbe verschlüsselte Commit-Grenze wie andere Profiländerungen. Es werden nur Art und Startdatum gespeichert; keine zusätzliche Messwerthistorie, keine neue Übertragung an den Zusatzagenten. [Bedienung und Grenzen](docs/KOMFORT.md)

## 0.17.9 · Verbindungsassistent für österreichische Netzbetreiber

- Ein geführter Ablauf verbindet Betreiberwahl, bewusste Prüfung der in dieser App verfügbaren Datenwege und einen verständlichen nächsten Schritt. Die Prüfung arbeitet mit dem gebündelten Funktionsstand und baut selbst keine Verbindung zum Netzbetreiber auf.
- Die Auswahl berücksichtigt Betreiber aus allen neun Bundesländern sowie unbekannte und weitere lokale Betreiber. Quellen und Prüfdatum stehen im Betreiberverzeichnis. Eine Listung bedeutet noch keine fertige Datenanbindung.
- Windows-Beispielseite und gemeinsame Android-/Browser-Oberfläche verwenden dieselbe Prüfung. Die nativen Demos bleiben bei Beispieldaten. Die Auswahl im Assistenten verändert kein Haushaltsprofil.
- Weitere vereinfachende Funktionen sind als Projektziele mit Abnahmekriterien festgehalten. [Ziele](docs/PROJEKTZIEL.md#bequeme-einrichtung-und-nutzung-in-ganz-österreich)

## 0.17.8 · Freiwilliger Passkey für das lokale Browserprofil

- Die Browser-Tagesansicht kann ein lokales Haushaltsprofil nach Bestätigung mit einem PRF-fähigen Passkey verschlüsselt speichern und entsperren. [Anmeldung und Gerätegrenzen](docs/ANMELDUNG.md)
- ID Austria und die EUDI-Wallet sind mögliche spätere Dienste für ein separates Online-Konto. Die Beispieldemos benötigen weiterhin kein Konto.

## 0.17.7 · Daueransicht für Verbrauch und Erzeugung

- Die Stromübersicht öffnet auf Wunsch eine Daueransicht mit dem Hausmotiv. Im Dach spiegelt sich die Sonne auf den Photovoltaikmodulen.
- Die lokale Simulation zeigt Verbrauch in Weiß und Erzeugung in Grün. Lila kennzeichnet den Verbrauch in der entsprechenden Viertelstunde des Vortags. Die Animation lässt sich pausieren.

## 0.17.6 · Photovoltaik und Batteriespeicher in der Hausansicht

- Die Illustration zeigt Photovoltaikmodule auf dem Dach und einen Batteriespeicher mit sichtbarem Anschlusskabel im Garten. Zahlen und Kurven zeigen weiterhin den Stromverbrauch.

## 0.17.5 · Haus und Garten in der Stromübersicht

- Auf Windows und Android stehen die Verbrauchswerte auf einer eigens für die App gestalteten Hausansicht. Die Illustration wird vom Gerät geladen. Violett bezeichnet den gewählten Beispieltag, Grün den Vergleich mit der Vorwoche.

## 0.17.4 · Verbrauchsübersicht für Windows und Android

- Die Offline-Demo zeigt den Tagesverbrauch und die violette Viertelstundenkurve des Beispielhaushalts zusammen. Die Hinweise des Energie-Agenten sind von dort erreichbar.

## 0.17.3 · Vorbereitung der signierten Demo

- Eigene Freigabesignierung und gemeinsames Versionsregister für Windows und Android vorbereitet. Für Android ist 17003 der nächste Versionscode.
- Der frühere Windows-Download 0.17.1 wurde zurückgezogen. Die Geräteanleitung verwendet die archivierten Originalpakete für den Nachtest von 0.17.2. [Gerätetests](docs/UPDATE-PRUEFUNG.md)

## 0.17.2 · Lokaler Korrekturstand der Offline-Demos

- Die Android-Demo arbeitet unabhängig vom gespeicherten Haushaltsprofil. Vertragsbearbeitung und Profillöschung sind im Demo-Einstieg entfernt.
- Der freiwillige Zusatzagent verwendet nur Tagesverbrauch und zwei Intervallanzahlen. Die Oberfläche nennt die drei Angaben vor dem Aufruf.
- Der neue Windows-ProductCode und der Android-Versionscode 17002 unterscheiden die Korrektur von 0.17.1. [Befunde, Prüfungen und offene Punkte](docs/SECURITY-REVIEW.md)

## v0.17.1-alpha.3 · Windows-Demo

Der Installer für Windows 11 x64 öffnet einen fest erzeugten Beispieltag mit 96 Viertelstundenwerten im Standardbrowser. Auch die Agentenhinweise bezeichnen die 7,56 kWh als Verbrauch des Beispielhaushalts. Das unsignierte Paket installiert acht Dateien, funktioniert offline und enthält keinen Portalzugang. [Release-Notizen](docs/ALPHA-0.17.1-alpha.3.md)

## Noch unveröffentlicht · Begrenzter Portalzugriff und geprüfter Beispielablauf

- Während der manuellen Anmeldung bleibt der Portal-Tab ohne Debugging-Anbindung. Erst beim bewussten Abruf erfasst ein enger Fetch-Filter Anfragen an den festen Messwert-Endpunkt; die allgemeine Netzwerkbeobachtung entfällt. Abschaltung, Freigabe/Abbruch pausierter Requests und Trennen der Tab-Anbindung werden geprüft. Rohe verbrauchte Protokollpuffer werden überschrieben; sensible Header eines passenden Requests und JavaScript-Zeichenketten bleiben ausdrücklich dokumentierte Grenzen.
- Einen bei der Gegenprüfung reproduzierten Abbruchfehler behoben: Löschen wartet das Ende des laufenden Abrufs ab, bevor es dessen Browserkontext entfernt. Ein ignoriertes Abbruchsignal kann die Bereinigung nicht endlos aufhalten. Anschließendes erneutes Öffnen und späte Antworten sind durch eine Regression abgesichert.
- 61 fokussierte Prüfungen und alle 341 JavaScript-Tests bestanden. Reale lokale Chromium-Fixtures bestätigen den engen Filter einschließlich verbleibender POST-/Header-Grenze. Vier Headless-Browserszenarien prüfen den vollständigen Beispielablauf sowie Vertrag, Agent, Speicherwahl, Wiederöffnung und Löschung mit einem künstlichen Adapter. Drei Screenshots wurden visuell geprüft. Keine echten Portalzugänge; kein Ersatz für unabhängiges Audit oder die sichtbare Bedienung eines installierten Windows-Fensters. [Nachweise und Grenzen](docs/SECURITY-REVIEW.md#anmeldeweg-eingegrenzt-und-beispielablauf-geprüft-3-dezember-2026)
- Die vier Voraussetzungen vor einem begrenzten privaten Versuch sind im Projektziel festgehalten. Eine sachliche Anfrage zum erlaubten Datenweg ist vorbereitet, aber nicht versandt. Die Node-Sicherheitsbewertung und die Betreiberklärung bleiben offen.

## Noch unveröffentlicht · Verständliche Windows-Simulation

- Die Simulation erklärt jetzt „Beispiel starten → Beispiel-Zählpunkt prüfen → Beispielwerte anzeigen“. Überschriften, Knöpfe, Status- und Fehlermeldungen fordern dort keine echte Anmeldung mehr an. Vor der ersten Statusantwort stehen neutrale Vorbereitungstexte. Reale Portalaktionen und Datenverarbeitung bleiben getrennt und unverändert.
- Alle 328 bestehenden JavaScript-Tests erneut bestanden. Das neue Windows-Paket wurde im eigenen Testordner installiert, repariert und deinstalliert, jeweils Exit 0. Der öffentliche native Starter führte die Simulation aus und beendete sich mit Exit 0; das eigene temporäre Browserprofil wurde entfernt und kein Historienordner angelegt.
- Die sichtbare Bedienfolge ist nicht bestätigt: Computer Use konnte die Browseradresse nicht zuverlässig bestimmen und stoppte vor Screenshot und Klicks. Die Start- und Bereinigungsnachweise sind keine erfolgreiche Vorführung. [Paketgenauer Prüfumfang](docs/WINDOWS-INSTALLER.md)

## Noch unveröffentlicht · Verlässlicher Abschluss des Portalversuchs

- Ein fehlgeschlagener Abschluss der Browserbeobachtung darf keine erfolgreiche Zählpunktauswahl oder Messwertübernahme melden. Beide finalen Abschaltschritte weisen nun Fehler zurück, beenden die Protokollverbindung und lösen die Sperren zuverlässig.
- Drei zusätzliche Regressionen mit künstlichen Daten, 21 fokussierte Browsertests und alle 328 JavaScript-Tests bestanden. Keine echte Anmeldung oder neue Android-Funktion. [Befund und Prüfumfang](docs/SECURITY-REVIEW.md#browserabschluss-korrigiert-3-dezember-2026)

## Noch unveröffentlicht · Abgleich der Windows-Abhängigkeiten

- Gebündelte Laufzeit und Systemabhängigkeiten getrennt inventarisiert und mit offiziellen Node-Sicherheitsmeldungen abgeglichen. Der datierte offene Freigabepunkt und das Vorgehen nach tatsächlicher Veröffentlichung einer Korrektur stehen in der [Sicherheitsfreigabe](docs/SICHERHEITSFREIGABE.md#abgleich-der-laufzeit-am-3-dezember-2026).
- Der Laufzeitabgleich selbst ändert keine App-Funktion; die getrennte Abschlusskorrektur steht oben. Keine echten Portalzugriffe. Paketintegrität und bestandene Funktionstests werden ausdrücklich von der noch offenen Abhängigkeitsbewertung unterschieden.

## Noch unveröffentlicht · Sicherheitsprüfung vor echten Zugangsdaten

- Sicherheitsfreigabe dokumentiert: vorerst ausschließlich künstliche Tests, kein belegbares „99 % sicher“ und kein freigegebener echter Portalversuch.
- Tatsächlichen .NET-Startangriff vor `Main` reproduziert. Ein neuer nativer Einstieg prüft den internen Starter und dessen Umgebung vor dem CLR-Start; zusätzliche DLLs und Startkonfigurationen verhindern den Start. Alle 13 zugehörigen Regressionstests bestanden.
- Python-Gesamtlauf: 170 Fälle, davon 167 bestanden und drei übersprungen. Neues unsigniertes MSI mit 25 Dateien installiert, repariert und deinstalliert, jeweils Exit 0. MSVC-/STL-Lizenzhinweise ergänzt.
- Speicherung, Wiederöffnung, konkurrierende Revisionen und Löschung mit 62 überwachten Aufrufen des Produktionsadapters am tatsächlichen Windows-Speicherort geprüft; ausschließlich künstliche Daten, kein Browser oder Portal. Vorhandene Elternordner erhalten, eigener Testbestand entfernt.
- Grenzen des Browserprotokolls klargestellt: rohe CDP-Nachrichten können Anmeldedaten kurzzeitig im Node-RAM enthalten. Keine eigene dauerhafte Passwortablage ist kein Beleg dafür, dass solche Daten niemals verarbeitet werden. [Prüfnachweise und offene Punkte](docs/SICHERHEITSFREIGABE.md)

## Noch unveröffentlicht · lokale Historie im Windows-Portaltest

- Bestätigte private Portalwerte verwenden jetzt den gemeinsamen Historienkern mit fester Ein-Zähler-Bindung und eigener experimenteller Herkunft. Portal-Konto-ID und Sitzungsschlüssel bleiben außerhalb der gespeicherten Daten; die Messqualität bleibt unbestätigt.
- Windows-Oberfläche mit Tagesauswahl, freiwilligen Vertragsangaben, Agentenschalter und Preis. Der installierte Test bietet freiwillige native DPAPI-Speicherung für das aktuelle Windows-Benutzerkonto. Schließen bewahrt gemerkte Daten; Abwählen entfernt die dauerhafte Kopie; vollständige lokale Löschung braucht eine Bestätigung.
- Begrenzter nativer Speicher mit atomarer Ersetzung, Revisionsprüfung und technischem Löschmarker verhindert unbemerkte Rückkehr alter Dateigenerationen. Die Simulation öffnet keinen persönlichen Speicher. Fehler bei konkurrierenden Speicheränderungen bleiben feste HTTP-Fehler und zeigen keinen veralteten Speichererfolg.
- 325 JavaScript-Tests bestanden. Der Python-Lauf umfasste 155 Fälle: 152 bestanden, drei übersprungen. 14 native Windows-Speichertests bestanden; ein zusätzlicher Symlink-Fall wurde wegen fehlender Berechtigung übersprungen. Der durchgängige lokale Browserablauf mit tatsächlichem DPAPI-Speicher bestätigt Wiederöffnung und beständige Löschung künstlicher Daten, ohne externe Anfragen.
- Neues Windows-MSI gebaut, im getrennten Testordner installiert, nach fehlendem Speicher-Hilfsprozess repariert und deinstalliert: jeweils Exit 0; alle 22 Paketdateien und Startmenüeinträge geprüft. Unsignierter Teststand, kein echter Betreiberabruf. [Windows-Nachweise und Grenzen](docs/WINDOWS-INSTALLER.md)
- Aktualisiertes Android-Testpaket mit derselben festen Quellenbeschreibung gebaut und auf dem eigenen Android-16-Emulator installiert; alle 14 nativen Instrumentierungsprüfungen bestanden. Android erhält keinen Portaltransport und keine zusätzliche Internetberechtigung. Sichtbare Bedienung wurde dabei nicht erneut geprüft.

## Noch unveröffentlicht · gemeinsame Anbietergrenze

- Feste Anbieterdefinition mit interner Vertragsversion, unbestätigter offizieller API-Version, Messwertmodell, Verzögerung, Laufzeit- und Teststatus. Core und Historie verwenden dieselbe Quellenpolicy; gespeicherte Werte bleiben ohne aktive Anmeldung lesbar. Keine neuen Anbieter, Endpunkte, Datenfelder in der Historie oder Android-Netzwerkrechte.
- Freigabeprüfung vor und nach Anbieterantworten sowie Invalidierung bei Sitzungswechsel, Widerruf, Löschung und Beenden. Ein alter Abruf darf weder Daten zurückbringen noch einen neuen Abruf blockieren oder dessen Sperre aufheben. Veränderte, erneut geworfene interne Fehler werden neu aus sicheren Fehlercodes erzeugt.
- 290 JavaScript-Tests und vier Android-Buildtests bestanden. Der isolierte Chrome-Ablauf mit künstlicher Historie bestätigt Wiederöffnung, Vertrag, gespeicherten Agentenschalter und dauerhafte bestätigte Löschung ohne API- oder externe Anfragen. [Umfang der Adaptergrenze](docs/NETZBETREIBER-ADAPTER.md)
- Neues Test-APK gebaut, im Android-16-Emulator installiert und per Prüfsumme bestätigt; 14 Instrumentierungsprüfungen einschließlich der neuen Anbietergrenze in einer isolierten WebView bestanden. Testdaten und Zusatzpaket wurden entfernt. Keine erneute sichtbare Android-Bedienprüfung oder echte Betreiberabfrage.

## Noch unveröffentlicht · österreichweite Betreibersuche

- Lokale Suche über drei direkt belegte Betreiber mit freiwilliger Bundesland-Auswahl. Die Suche funktioniert offline. [Quellen der öffentlichen Alpha](docs/BETREIBERVERZEICHNIS.md)
- Neutrale Startseite und leeres Netzbetreiberfeld für neue Verträge. Fremde Betreiber erhalten keinen Wiener-Netze-Zugang als Ersatz. Bestehende Wiener-Netze-Sitzungen behalten ihren klar bezeichneten Fortsetzungsweg bei Ablauf, falschem Zählpunkt oder ausstehender Auswahl.
- 276 JavaScript-Tests, fünf lokale Servertests, vier Android-Buildtests und 14 native Java-Kerntests bestanden. Browserablauf mit künstlichen Angaben geprüft, neues Test-APK gebaut und im Android-16-Emulator installiert. 13 native Instrumentierungsprüfungen bestätigen Speicherverhalten und die Katalogmodule in einer isolierten WebView samt blockierten unerlaubten Scriptpfaden. Keine erneute sichtbare UI-Prüfung; die Firmeneinträge schaffen keine zusätzlichen Messwertverbindungen.
- Weiteres Projektziel festgehalten: künftige offizielle Netzbetreiber-APIs über eigene geprüfte Adapter mit der lokalen Historie und dem optionalen Agenten verbinden. Verfügbarkeit, Freigaben und echte Verbindungstests bleiben Voraussetzungen.

## Noch unveröffentlicht · modulare Verbindungshilfe

- Netzbetreiber und optionales Zählermodell in der lokalen Übersicht prüfen; Modellangaben, tatsächlicher Datenzugang und Plattformfähigkeit bleiben getrennt. Offiziell dokumentierte Wiener-Netze- und Netz-Niederösterreich-Modelle sind enthalten, ohne daraus eine getestete App-Verbindung abzuleiten.
- Die Auswahl bleibt flüchtig, ändert keine Vertragsdaten und startet keine Abfrage. Die Android-Testhülle bekommt keine zusätzliche Internetberechtigung und keine neuen externen Ziele.
- Die bestätigte Bindung an den einen eigenen Zählpunkt bleibt bestehen, wenn ältere Messwerte ablaufen. Erst die ausdrückliche Löschung erlaubt eine neue Zuordnung; kein Mehrhaushaltsumbau.
- Technische Verbindungswege bei Bedarf aufklappen; der Verfügbarkeitsstatus bleibt sichtbar. 266 JavaScript-Tests, fünf lokale Servertests, vier Android-Buildtests und 14 native Java-Kerntests bestanden. Browserablauf mit künstlichen Angaben geprüft und Android-Test-APK gebaut; diese Erweiterung noch nicht im Android-Emulator ausgeführt. [Prüfumfang](docs/ANDROID.md)

## Noch unveröffentlicht · privater Windows-Portaltest

- Windows-MSI tatsächlich im getrennten Testordner installiert, repariert und deinstalliert: jeweils Exit 0. Nach Reparatur stimmen alle 15 Paketdateien; nach Deinstallation sind Programmdateien, Verknüpfungen und Installationsort-Registrierung entfernt. Paketfremde und private künstliche Testdateien bleiben erhalten. Prüfung auf frischen Systemen, Versionsupgrade und echter Portalabruf bleiben offen.

- Ein-Zähler-Ablauf mit ausdrücklicher Bestätigung: selbst anmelden, erkannten Zählpunkt prüfen, anschließend Vortagswerte übernehmen. Die kurze, einmal verwendbare Bestätigung ist an Konto und vollständigen Zählpunkt gebunden; ein Wechsel im Portal führt zum Abbruch. Keine Mehrhaushaltsverwaltung.

- Windows-11-MSI mit persönlicher Installation, Startmenü-Verknüpfungen, nativem Starter und violettem Symbol. MIT-Lizenz und vollständige Lizenzhinweise der gebündelten offiziellen Node-Laufzeit werden mitinstalliert. Kein Administratorzwang, Autostart oder Dienst.
- Installierte Browserprofile liegen getrennt unter LocalAppData; Dateihashes, kontrollierte Startargumente und bereinigte Interpreter-/TLS-Umgebung schützen den Start. Öffentliche Herausgebersignatur und echter Portalabruf bleiben offen. [Windows-Installer](docs/WINDOWS-INSTALLER.md)

- Getrennter Start über `Start-Privater-Test.cmd`: selbst im temporären Portalfenster anmelden und anschließend den Vortag bewusst übernehmen. Keine Passwortablage, eigene Cloud oder dauerhafte Messwerthistorie. Der vorhandene Android-Teststand wird dadurch nicht verbunden.
- Begrenzter Portal-Leseadapter, Prüfung von Zählpunkt, Einheiten, Intervallen und Wiener Zeitumstellung; lokale Verbrauchsanzeige und Agent-Hinweise. Echtabruf und Anbieterfreigabe sind noch nicht bestätigt.
- Angriffstests ausschließlich gegen eigene lokale Testinstanzen und künstliche Daten. Abgesichert wurden insbesondere fehlerhafte Sitzungskennungen, konkurrierende Lösch-/Öffnungsvorgänge sowie erneute Anmeldung während des Lesens. [Ablauf und Sicherheitsgrenzen](docs/PRIVATER-PORTALTEST.md)

## 0.17.1 · 3. Dezember 2026

- Einheitlicher Produktname **Energie Agent Austria** in der Oberfläche, den Web-App-Titeln und beim Android-App-Symbol. Neue APK-Dateien tragen denselben Namen.
- Dezente violette Akzente für Schaltflächen, Navigation, Diagramme und Android-Symbol; Warnungen und Fehler behalten ihre eigenen Signalfarben.
- Angepasster Zeilenumbruch für den längeren App-Namen. Browser-Offlinedateien erhalten eine neue Cache-Version.
- Bestehende Android-Paketkennung, Signatur und Speicherkennungen bleiben erhalten, damit das Update die bisherige Installation weiterverwendet. Messwertzugang und Rechenfunktionen ändern sich nicht; EEG-/P2P-Funktionen wurden nicht ergänzt.
- 182 JavaScript-Tests, drei Android-Buildtests und Freigabeprüfung bestanden. Test-APK erfolgreich auf dem vorhandenen Handy-Emulator aktualisiert; Launcher-Symbol, App-Name, Startseite, Agentenüberschrift und Beispieldiagramm sichtbar geprüft. Frühere Tablet-/Großschrift- und Speicherprüfungen wurden nicht wiederholt.

## 0.17.0 · 2. Dezember 2026

- Der lokale Agent vergleicht den ausgewählten Verbrauchstag mit demselben Wochentag genau sieben Kalendertage zuvor. Er verwendet nur vorhandene Werte desselben Haushalts; fehlende Referenzdaten, unvollständige Tage und unbestätigte Messqualität werden erklärt.
- Unterschiedlich lange Tage bei der Zeitumstellung werden nicht direkt verglichen. Echte null kWh bleiben Messwerte; bei null als Vergleichsbasis entfällt die Prozentangabe. Ein einzelner Vergleich wird nicht als Ursache oder längerfristiger Verlauf ausgegeben.
- Die Beispielansicht verwendet einen eigenen künstlichen Vergleichstag mit 80 % der Beispielwerte. Agent aus/an gilt auch für den Vergleich; Beispiele gelangen weder in die eigene Historie noch in den Export.
- Der Vergleich verändert keine Speicherfrist, erzeugt keinen zusätzlichen Anbieterabruf und erweitert keine externe Agent-Übertragung. Die Anleitung trennt den Android-Speicher und das Test-APK jetzt ausdrücklich vom Browser-/Python-Betrieb.
- Alle 182 JavaScript-Tests bestanden. Das neue APK wurde auf Handy- und Tablet-Emulatoren installiert und kalt gestartet; Beispielvergleich und Agent-Schalter wurden am Handy bei 100 %, der Vergleich am Tablet im Hochformat bei 200 % Schriftgröße geprüft.
- Ergänzende Prüfung am **3. Dezember 2026**, ohne neue Version oder Produktänderung: **138 Python-Tests bestanden, drei wurden übersprungen; elf native Instrumentierungsprüfungen bestanden** auf der bestätigten installierten 0.17-App im Handy-Emulator. Keystore-/AtomicFile-/Bridge-Prüfung und Bereinigung der Testdateien samt Schlüssel waren erfolgreich; das Zusatzpaket wurde entfernt. Die sichtbare Speicher-/Löschbedienung und Rotation wurden dabei nicht wiederholt.

## 0.16.0 · 2. Dezember 2026

- Die untere Navigation passt ihre Spaltenzahl an die tatsächlich gemessenen Beschriftungen an. Ihr gemessener Platzbedarf hält Inhalte auch bei vergrößerter Schrift oberhalb der Leiste erreichbar; Beobachter und Platzreservierung werden beim Beenden der Ansicht aufgeräumt.
- Ein bewusster Reiterwechsel setzt Fokus und Scrollposition auf die Überschrift. Gewöhnliche Aktualisierungen verschieben die Ansicht nicht. Die leere Übersicht zeigt ihre nächsten Schritte vor der Illustration; Quelldetails können auf eine eigene Zeile umbrechen.
- Die Rückmeldung zur Vertragsübernahme steht direkt beim zugehörigen Knopf, ohne eine zweite Live-Ansage auszulösen.
- Das Test-APK wurde auf Android-16-Handy- und -Tablet-Emulatoren installiert und kalt gestartet. Geprüfte Ansichten bei 200 % Schriftgröße zeigen lesbare Navigation, erreichbare Inhalte und den Seitenanfang nach Reiterwechsel. Physische Geräte und TalkBack bleiben ungeprüft.
- 169 JavaScript-Tests bestanden. Der Python-Lauf umfasste 141 Tests: 138 bestanden, drei wurden unter Windows übersprungen. Die elf nativen Instrumentierungsprüfungen stammen aus 0.15 und wurden für 0.16 nicht erneut ausgeführt.
- Datenquellen, Speicherregeln und Berechtigungen bleiben unverändert. Die Dokumentation trennt aktuelle Emulatornachweise, frühere native Speicherprüfungen und weiterhin offene Gerätetests.

## 0.15.0 · 2. Dezember 2026

- Eigenständig baubare Android-Testhülle mit gebündelter Oberfläche und lokalem Agenten. Für ihren Start wird kein Python-Rechner benötigt. Sie enthält keinen direkten Wiener-Netze-Abruf und keine Internetberechtigung; der Portal-Link öffnet einen getrennten Browser.
- Freiwillige verschlüsselte App-Ablage mit AES-GCM und Android Keystore, ausgeschlossene Gerätesicherungen, überprüfte Löschung und Sperre veralteter App-Instanzen. Der Browserstand behält seinen gesonderten bisherigen Speicher.
- Eigener Android-Einstieg mit passenden Speicherhinweisen und gesperrten, noch nicht verbundenen API-/Exportfunktionen. Große Systemschrift sowie Systemleisten und Bildschirmtastatur werden im nativen Rahmen berücksichtigt.
- Lokaler Build mit vorhandenen Android-SDK-/JDK-Werkzeugen, fest begrenztem Dateipaket und eigener Testsignatur. Die Signatur, ZIP-Ausrichtung und Paketdateien werden vor der Ausgabe geprüft. Testschlüssel und erzeugte APK-Dateien gehören nicht in das Quellpaket.
- Zusätzliche Tests für den JavaScript-Speicheradapter, den Buildumfang und den nativen Verschlüsselungs-/Besitzwechselkern. Ein Werkzeug- oder JVM-Test ersetzt keinen Android-Laufzeittest oder echten Anbieterabruf.
- Test-APK im isolierten Android-16-AOSP-Emulator auf Windows 11 installiert und geprüft: Beispiel, Agent-Schalter, Ausrichtung, Bildschirmtastatur, Vertragsangabe, freiwilliges Merken, Wiederladen nach Prozessende sowie bestätigte Löschung ohne Wiederkehr nach Neustart. Elf zusätzliche native Instrumentierungstests bestanden. Physische Geräte und echter Anbieterabruf bleiben ungeprüft; der Emulatorablauf ist dokumentiert.

## 0.14.0 · 2. Dezember 2026

- Android-orientierte dunkle Oberfläche mit Karten, großer kWh-Anzeige und grünem Tagesdiagramm. Die vier Bereiche Übersicht, Vertrag, Agent und Daten sind über eine untere Navigation erreichbar.
- Eigene Wiener Hausillustration und eigene Navigationssymbole. Die gewünschte HomeWizard-Anmutung dient als Gestaltungsreferenz; fremde Logos, Screenshots und Grafikdateien werden nicht übernommen.
- Verbindungsdetails sind aufklappbar; Beispiel, eigener Messtag und Datenlücken bleiben erkennbar. Aussehen und Anordnung ändern keine Zugriffsrechte, Datenquellen, Speicherwahl oder Löschregeln.
- Diagrammzeiten stehen als lesbarer Text unter der Grafik; kleine Ansichten zeigen drei Zeitmarken. Browserprüfung bei 320, 390 und 800 Pixel Breite mit Beispieltag, Agent, Vertragsfeldern und Speichereinstellungen; kein seitliches Überlaufen in den geprüften Ansichten.
- Weiterhin Browser/PWA mit lokalem Python-Host, keine native Android-APK. Echte Wiener-Netze-Abfragen und physische Android-/iOS-Geräte bleiben ungeprüft.

## 0.13.0 · 2. Dezember 2026

- Der experimentelle Wiener-Netze-Zugang und die lokale Übersicht verwenden dieselbe geprüfte Tageshistorie. Nach ausdrücklicher Einrichtung können gelieferte Werte über das Quellenregister in Diagramm, Kostenschätzung und lokalen Agenten gelangen.
- Die Übersicht zeigt Lesestatus, letzte Abfrage und neuesten vorhandenen Messtag getrennt. „Vortag aktualisieren“ ist nur mit aktivem Zugang verfügbar und beachtet die nächste zulässige Abrufzeit. Der lokale Einstieg selbst fragt keine Sitzung oder Messwerte ab.
- Ein eigener `Start-API.cmd` startet den späteren API-Betrieb auf derselben lokalen Adresse wie `Start.cmd`; so bleibt das Browserprofil erhalten. Der normale lokale Server muss vor dem Moduswechsel beendet werden. Eine Anbieterfreigabe ersetzt dieser Start nicht.
- Gemeinsame Löschung der lokalen Historie und einer im aktuellen App-Lauf bekannten API-Sitzung, mit sichtbaren Teilfehlern und Schutz gegen verspätete Antworten. Fremde Zählpunkte, abgelaufene Sitzungen und Demo-Datensätze dürfen keine falsche Übernahme auslösen.
- Durchgehender Browser-Test mit einem isolierten Testserver und ausschließlich synthetischen Daten: Abruf, Übernahme in die lokale Übersicht, Energiepreis-Schätzung und Agentenschalter. Externer Netzwerkzugriff war für diesen Testserver gesperrt. Echte Wiener-Netze-Antworten und physische Mobilgeräte bleiben ungeprüft.

## 0.12.0 · 2. Dezember 2026

- Neuer lokaler Einstieg ohne API-Einrichtung: Übersicht, Vertrag, Agent sowie Daten & Verbindung. Das offizielle Wiener-Netze-Portal bleibt der Weg zu echten Werten, solange kein freigegebener Lesezugang verbunden ist. Ein Portalbesuch meldet die App nicht an.
- Freiwillige Vertragsangaben mit Stromanbieter, Tarif und Netzbetreiber sowie optionalem Energiepreis. Speicherung zunächst nur in der Sitzung; dauerhaftes Merken ist eine ausdrückliche Wahl. Verbrauchswerte werden nach 30 Tagen bei der nächsten Nutzung bereinigt, lokale Daten lassen sich bestätigt entfernen.
- Plattformunabhängiger Kern mit getrennten Schnittstellen für Datenquellen, Speicher und Analyse. Browser-Schreibzugriff ist auf eine offene App-Sitzung begrenzt, damit eine zweite Seite gelöschte Daten nicht zurückschreiben kann.
- Lokaler Energie-Agent mit Ein-/Ausschalter und eigener Beispielansicht. Ein externer Agent ist noch nicht angebunden; seine vorbereitete Schnittstelle verlangt eine Freigabe je Aufruf und übergibt ausschließlich Tagesaggregate.
- Eigene Offline-App-Hülle mit öffentlichen Dateien; persönliche API-Antworten werden nicht zwischengespeichert. `Start.cmd` startet den isolierten lokalen Modus, der keine API-Zugangsdaten oder Stationsdateien lädt.
- Browser-Bedienung und Offline-Neuladen lokal geprüft. Echte Wiener-Netze-Abfragen, physische Android-/iOS-Geräte und native Installationspakete bleiben ungeprüft beziehungsweise offen.

## 0.11.0 · 2. Dezember 2026

- Neuer Standardstart für Wiener-Netze-Vortagsdaten: Zugang vorbereiten, Zählpunkt wählen, gestrigen Verbrauch ansehen. Eine gesonderte Beispielansicht funktioniert ohne API-Zugang.
- Unabhängig implementierter Adapter für den genehmigten Wiener-Netze-API-Zugang. Client-ID, Client-Secret und API-Key werden ausschließlich im Arbeitsspeicher gehalten; persönliche Abfragen benötigen eine lokale Browser-Sitzung.
- Lokale Auswertung mit Verbrauchssumme, Viertelstunden-Durchschnitt, Nachtverbrauch und optionaler Arbeitspreis-Schätzung. Lücken, unbekannte Qualität und 23-/25-Stunden-Tage bleiben erkennbar.
- Regelmäßige Prüfung während der geöffneten Ansicht, begrenzte Abfragehäufigkeit und bestätigte Löschung des lokalen Zugangs einschließlich Tagesdaten. Keine genaue 24-Stunden-Verfügbarkeit oder Hintergrundausführung bei geschlossener App versprochen.
- Der Abruf mit einem echten freigegebenen Haushaltszugang und physische Android-/iOS-Geräte sind noch nicht getestet. Dieser Stand ist eine lokale Python-/Browser-Alpha, noch keine eigenständig installierbare Android-App.

## 0.10.0 · 2. Dezember 2026

- Eigener Start für die cloudfreie Simulation einer Kellerstation und Wohnungsbox, getrennt von echten Haushalten und Stationsdaten.
- Einfacher Ablauf mit lokal erzeugter Demokarte, befristeter QR-Einladung, Bestätigung und Viertelstunden-Diagramm.
- Unabhängige Gerätespeicher und austauschbare Transportgrenze mit Nachrichten und Empfangsbestätigungen. Unterbrochene Übertragung puffert Werte und liefert sie anschließend ohne doppelte Einträge nach.
- Aufbewahrungsfristen und Löschung auf beiden virtuellen Geräten; eine unerreichbare Kellerstation bleibt als ausstehend sichtbar.
- Simulierte Werte liegen ausschließlich im Arbeitsspeicher. Funkhardware, dauerhafte Gerätespeicherung und ein abgesichertes Funkprotokoll sind noch nicht implementiert oder getestet.

## 0.9.0 · 2. Dezember 2026

- Automatische Aufbewahrung der Messwerte: 30, 90 oder 365 Tage, Standard 90. Station und geöffnete App bereinigen selbstständig.
- Einfache zweistufige Löschung auf diesem Gerät oder zusätzlich auf der Lesestation: Erfassung stoppen, Stationszugänge sperren und verwaltete Haushaltsdateien entfernen.
- Erreichbare Geräte erkennen eine zurückgesetzte Station; Offlinegeräte, externe Schlüssel und eigene Sicherungen werden als getrennte Schritte erklärt.
- Einrichtungshilfe für Zähler außerhalb des WLANs und eine eigene QR-Kopplung am Tablet nach Verwendung am Handy.

## 0.8.0 (Alpha)

- **Gerätezugang getrennt speichern.** HTTPS-Sitzungen mit Secure-/HttpOnly-/SameSite-Cookie ersetzen gemerkte Zugangscodes im Profilspeicher. Eine ausdrückliche Umstellung behält den Haushalt; alte QR-Zugänge werden nach Bestätigung des Cookies widerrufen.
- **Lokale Daten kontrollieren.** Eine Positivliste begrenzt gespeicherte Felder. Zählpunkt und Historie bleiben abrufbar. Datenexport ohne Zugangscodes, Abmelden, lokales Löschen und Handy-/Tablet-Startansicht sind verfügbar.
- **Geräte widerrufen.** Einzelne gemerkte Geräte lassen sich auf der Station auflisten und sperren. Sitzungen laufen nach 30 Tagen ohne Nutzung ab; abgelaufene Sitzungs- und Einladungsmetadaten werden bei der nächsten Speicheroperation entfernt.
- **Datenschutz prüfen.** Das Konzept dokumentiert Zweck, Speicherorte, bestehende Schutzmaßnahmen und offene rechtliche/technische Freigabepunkte. Keine pauschale DSGVO-Konformitäts- oder native Android-Keystore-Zusage.

## 0.7.0 (Alpha)

- **Tablet mit QR verbinden.** Die native Kamera öffnet eine lokal erzeugte Verbindungskarte. Erst nach Bestätigung koppelt die App und öffnet die Tabletansicht; der Zählpunkt kommt von der Station. Speichern bleibt freiwillig.
- **Begrenzte Einladung.** 15 Minuten gültig, ein Tablet pro Karte, getrennte zufällige Tablet-Zugänge und lokale Widerrufsmöglichkeit. Ein verlorener Antwortversuch kann mit demselben Zugang wiederholt werden. Die Station speichert nur die Prüfsummen dieser Zugänge.
- **Dauerstation vorbereiten.** Linux-Dienstvorlage, geschützte systemd-Credentials und Start ohne Terminaleingaben. Technische Einrichtung im Helferbereich; der Alltagsablauf braucht nur das Tablet. Echter AM550, Linux-Systemstart und physische iOS-/Android-Geräte sind noch vor Ort zu testen.

## 0.6.0 (Alpha)

- **Geführte AM550-Einrichtung.** Ein eigener Dialog führt durch Vorbereitung, Freischaltung im Wiener-Netze-Portal, Lesekopf, Stationsstart und Tabletverbindung. Jeder Schritt hat kurze Texte, große Schaltflächen und einen Rückweg.
- **Unterstützung vor Ort.** Eine generische Checkliste lässt sich kopieren. Technische Informationen stehen aufklappbar bei der Einrichtung; der Dialog fragt keine Schlüssel ab. Er merkt sich den Schritt nur bis zum Neuladen.
- **Anschluss an den bestehenden Ablauf.** Eine bereits vorbereitete Station führt direkt zur Eingabe des Verbindungscodes. Die Anleitung markiert keine Verbindung als erfolgreich, bevor tatsächlich Daten vorliegen.

## 0.5.1 (Alpha)

- **Neue Version sichtbar machen.** Die App weist auf eine bereitstehende Aktualisierung hin und prüft beim Wiederöffnen des Fensters auf neue Versionen. Eine offene Sitzung wird nicht ungefragt neu geladen. Ohne Speicherwahl bleiben Eingaben weiterhin nur in der Sitzung.
- **Alte Seiten erkennen.** Eine lange geöffnete, zwischengespeicherte Version kann noch den früheren Pflichtschritt „Messwerte und Agent“ zeigen. Die aktuelle Oberfläche erlaubt den direkten Zugang zur Übersicht ohne Messdatei.

## 0.5.0 (Alpha)

Dieser Eintrag dokumentiert den Funktionsstand des lokalen Prototyps.

- **Einstieg.** Ein Stationscode ordnet den Zählpunkt zu. Die Übersicht kann schon vor dem ersten Messwert geöffnet werden. Für die Erkundung gibt es eine getrennte Beispielwohnung.
- **Lesestation.** Die Python-Station liest ein konfiguriertes Zählerprofil am seriellen Anschluss und speichert vollständige Viertelstunden je Zählpunkt in SQLite. Sie zeichnet bei geschlossenem Browser weiter auf.
- **Zugriff im Heimnetz.** Station und Browser verlangen für Kopplung und Messwertabruf über das WLAN HTTPS. Ohne TLS startet `--station` standardmäßig auf dem Stationsrechner. Die frühere Option `--allow-lan-http` ist entfallen.
- **Öffentliche Dateien.** Der Server liefert nur die ausdrücklich freigegebenen App-Dateien aus. Alle Startvarianten lesen Zertifikatskette und privaten TLS-Schlüssel ausschließlich von Pfaden außerhalb von `dist/`.
- **Anzeige und Bericht.** Die Tabletansicht zeigt die aktuelle Bezugsleistung bei verfügbarem Messwert und den Tagesbezug. Im Wochenbericht lassen sich Verbrauch, Lücken und lokale Hinweise nachvollziehen.
- **Verträge und Kosten.** Unterstützte Text-PDFs, Text und Vertrags-JSON lassen sich lokal prüfen und übernehmen. Der Bericht schätzt die Energiekosten anhand bestätigter Preise und ihrer Gültigkeit.
- **Prüfdaten.** Selbst erzeugte synthetische Telegramme ersetzen die übernommenen Gerätebeispiele einschließlich des E450-Mitschnitts. Der Test am physischen Anschluss steht aus.

Die nächsten Prüfungen und offenen Funktionen stehen in der [Roadmap](docs/ROADMAP.md).
