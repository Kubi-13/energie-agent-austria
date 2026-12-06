# Zählermodelle und Verbindungswege

Stand: 6. Dezember 2026. **Vorbereitung 0.17.50**. Die neue Etappe betrifft einen lokalen Freigabe-Assistenten und die Anzeige der Messwertqualität mit Beispieldaten. Der vorherige Paketstand 0.17.49 und ältere Geräteprüfungen gelten ausschließlich für ihre jeweiligen Dateien und Nachweise. Die App hilft bei der Einrichtung eines eigenen Zählers. Ein Eintrag im Katalog bestätigt noch keinen automatischen Messwertabruf. Ein lokaler Probeablauf erteilt keine echte Betreiber- oder EDA-Freigabe.

## Aktueller Nachweis

| Bereich | Tatsächlich vorhanden oder geprüft | Grenze |
| --- | --- | --- |
| Betreiber und Lieferanten | 117 Netzbetreibereinträge und 60 Lieferanten/Marken; lokale Suche und Hinweise für alle neun Bundesländer. Katalogstand 04.12.2026. | Kein vollständiges oder laufend aktualisiertes Verzeichnis; kein Nachweis einer Messwertanbindung. |
| Rechnung und Zählercode | Lokale Rechnungserkennung sowie bestätigte Übernahme von Angaben. Android kann zusätzlich einen Zählercode scannen und Fotos verschlüsselt ablegen. | Nicht jeder Gerätecode enthält den Zählpunkt. Ein bestätigter Code empfängt noch keine Messwerte. |
| Android 0.17.40 | Gerätewechsel mit erfundener Fotosicherung im getrennten Emulatorziel geprüft, einschließlich falschem Code, Bestätigung, erneutem Import und Prozessneustart. | Kein realer Zähler und kein zweites physisches Handy geprüft. |
| Physisches Android-Handy | Fotosicherung und Wiederherstellung auf dem Galaxy S22 mit 0.17.38 geprüft. Diese Beispieldatei wurde für den .40-Emulatortest verwendet. | Versionsbezogener Vorbeleg, keine allgemeine Freigabe aller Android-Geräte. |
| Freigabe und Qualität, Vorbereitung 0.17.50 | Lokale Übung des Freigabewegs sowie L1/L2/L3/ unbekannte Qualität im gemeinsamen Fachmodell. | Keine echte EDA-Verbindung, keine Betreiberfreigabe und kein daraus abgeleiteter neuer Geräte-/Echtbetriebsnachweis. [Grenzen und Abnahme](FREIGABE-UND-QUALITAET.md). |
| Echte Verbrauchswerte | Separate Adaptergrenzen und experimenteller Wiener-Netze-Weg in der Browser-/Python-Version vorhanden. | Kein produktiver Messwertzugang durch die native Android-Test-App; keine flächige Österreich-Freigabe. |

Die lokalen Paket- und Gerätebelege stehen in der Auditmappe, Dokument **09 Gerätewechsel im Android-Emulator** und dessen **Prüfprotokolle**. [Gerätewechsel](GERAETEWECHSEL.md) · [Plattformstand](PLATTFORMEN.md) · [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md)

## Österreichweite Zielabdeckung

Die App soll künftig Betreiber in allen neun Bundesländern abdecken. Von den 117 Katalogeinträgen besitzen 20 regionale Hinweise; weitere 97 Einträge ergänzen die Namenssuche. Für Wiener Netze und Netz Niederösterreich stehen Modellunterlagen zur Orientierung zur Verfügung. Neue Messwerte erfordern für jeden Datenweg eine gesondert geprüfte Verbindung.

Die Einträge stammen aus Angaben der Betreiber. Das Bundesland dient als freiwillige Sortierhilfe. Der Name auf der Netzrechnung bestimmt die Auswahl. Die Suche läuft lokal. [Quellen der Betreiberliste](BETREIBERVERZEICHNIS.md) · [Projektziel](PROJEKTZIEL.md)

## In der Verbindungshilfe enthalten

| Netzbetreiber | Offiziell dokumentierte Modelle | Stand in dieser App |
| --- | --- | --- |
| Wiener Netze | Iskraemeco AM550; Landis+Gyr E450; Siemens IM150 und IM350; KAIFA MA309MH4LAT7; Landis+Gyr E570 als Messwandlerzähler | Modellliste und getrennte Hinweise zu Portal, experimentellem API-Zugang, privatem Windows-Test und lokaler Schnittstelle. Keine dadurch bestätigte Hardwareverbindung. |
| Netz Niederösterreich | Sagemcom S210 und T210-D; Kaifa MA110M und MA309M | Modellliste zur Orientierung; kein Messwertadapter verbunden. |
| Energieversorgung Kleinwalsertal | Modell kann unbekannt bleiben | Derzeit keine geprüfte Messwertanbindung. |
| Netz Burgenland, Kärnten Netz, Netz Oberösterreich, Salzburg Netz, Energienetze Steiermark, TINETZ, Vorarlberg Netz | Modell kann unbekannt bleiben | Betreiberwahl und lokaler Verfügbarkeitsstatus; noch kein Datenadapter in dieser App. |
| Anderer oder noch unbekannter Betreiber | Keine Vermutung über Modell oder Schnittstelle | Kein automatischer Rückfall auf Wiener-Netze-Zugänge. |

Die Modellangaben wurden im Projekt zuletzt am **3. Dezember 2026** anhand der [Bedienungsunterlagen von Wiener Netze](https://www.wienernetze.at/de/smart-meter-bedienung) und der [Smart-Meter-Übersicht von Netz Niederösterreich](https://netz-noe.at/services/smart-meter-portal) dokumentiert. Sie wurden bei dieser Dokumentationsbereinigung nicht erneut extern geprüft. Die Listen belegen weder eine Verbreitungsrangfolge noch erfolgreiche Messwerttests mit unserer Software. Der E570 wird ausdrücklich als Messwandlerzähler geführt.

## Bedienung

Von der Willkommensseite **Lokal auf diesem Gerät** wählen. Im Bereich **Vertrag** beginnt die Anschlussvorbereitung mit dem Rechnungsscan; unter **Daten** lässt sich der Anschluss erneut prüfen. Netzbetreiber und erkannten Zählpunkt bewusst bestätigen. Die Verbindungshilfe bietet lokale Namenssuche und die freiwillige Auswahl eines Bundeslands. Das Bundesland sortiert belegte Betreiber nach vorne; andere bleiben auswählbar. Nach einer Änderung der Suchfelder muss der Betreiber neu ausgewählt werden. **Modell weiß ich nicht** ist zulässig. Der Netzbetreiber ist nicht zwingend der Stromanbieter; der Name steht üblicherweise auf der Netzrechnung.

Die Suche dient der Orientierung und startet weder Anmeldung noch Messwertübertragung. Suchtext und Bundesland bleiben in der geöffneten Ansicht. Beim Betreiberwechsel wird die Modellwahl zurückgesetzt. Bereits bestätigte Anschlussangaben können beim Wiederöffnen wieder angezeigt werden. Fehlt eine bestätigte Zuordnung, wird kein Netzbetreiber aus einem Beispiel übernommen. Eine bloße Suchauswahl ändert keinen gespeicherten Vertrag; neue Angaben benötigen ihre eigene Bestätigung.

Das Ergebnis nennt einen nächsten Schritt. Es beschreibt den mitgelieferten App-Funktionsstand und bestätigt keinen Live-Status beim Netzbetreiber. Technische Erklärungen und der Wiener Portalweg stehen unter **Weitere Verbindungsmöglichkeiten verstehen**. In der Android-Testhülle führt ausschließlich der fest vorgegebene Wiener-Netze-Portal-Link in den externen Browser. Die historische Windows-Demo bietet nur das Beispiel an. Die technische API-Einrichtung ist nur in einer dafür vorbereiteten Browseransicht erreichbar; eine vorbereitete Verbindungsanzeige ist noch kein aktiver Abruf.

Die neue Freigabe-Übung ist ein weiterer vorbereitender Schritt. Für einen späteren echten Zugang müssen Zweck, Umfang, Fristen, bestätigter Zählpunkt und authentische Betreiberantwort zusammenpassen. Die öffentlichen ebUtilities-Kataloge liefern technische Dokumentation, keine privaten Verbrauchsdaten. Ein Zählerfoto, eine OCR-Erkennung oder ein Geräte-QR-Code ersetzt diesen Zugang nicht. [Freigabe und Messwertqualität](FREIGABE-UND-QUALITAET.md)

## Unterschiedliche Datenwege

- **Portal ansehen:** Externe Webseite des Betreibers. Der bestehende Wiener-Netze-Link zeigt dort Daten, überträgt sie aber nicht in die App.
- **API-Zugang:** Gesondert freigegebene Verbindung. Der vorhandene Wiener-Netze-Test in der Browser-/Python-Version ist experimentell und nicht mit einem echten Haushalt bestätigt. Ein unbekanntes Modell blockiert diesen betreiberbezogenen Weg nicht; die konkrete Zählpunkt- und Zugangsprüfung bleibt erforderlich.
- **Privater Windows-Portaltest:** Eigenständiger Versuch mit manueller Anmeldung und ausdrücklicher Zählpunktbestätigung. Keine Verbindung zur Android-Historie; bislang mit künstlichen Daten geprüft.
- **Lokale Kundenschnittstelle:** Erfordert die zum tatsächlichen Gerät passende Schnittstelle, Freischaltung, Übertragung und gegebenenfalls zusätzliche Lesehardware. Modellangaben allein ermöglichen keinen Empfang. Frühere getrennte Decoder-/Stationsprototypen sind keine freigegebenen Geräteanbindungen dieser Oberfläche.

## Prüfstand und technische Erweiterung

Für **0.17.40** bestanden im gezielten Host-Regressionssatz 303 JavaScript-, 26 Python-, 44 JVM- und vier Browserprüfungen. Ein Python-Symlinktest wurde mangels Windows-Recht übersprungen. Vier zusätzliche Browser-Szenarien prüfen den späteren Sicherungsabbruch bei 100 % und 200 % Schrift. Native Hosts und Dateiauswahl sind in diesen Browserprüfungen simuliert. Der tatsächliche Emulatornachweis steht getrennt in Dokument 09 der Auditmappe. Das bestätigt keine echte Messwertanbindung.

**Historisch:** Der Oberflächenlauf 0.17.9 prüfte Betreiberwechsel, unbekanntes Modell und unveränderte Vertragsdaten mit künstlichen Daten im Browser. Er war kein Android-Gerätetest. Die älteren Abschnitte in [ANDROID.md](ANDROID.md) gelten jeweils nur für die dort genannte Version.

`dist/modules/meter-catalog.js` enthält ausschließlich geprüfte öffentliche Modellangaben und die Einordnung der vorhandenen Wege. Es besitzt keinen Netzwerkzugriff, Geheimnisspeicher oder Zugang zu persönlichen Zählpunktnummern. `source-registry.js` bleibt die getrennte Grenze für tatsächlich angeschlossene Messwertadapter. Die Aufnahme eines Modells in den Katalog darf dort keine Berechtigung erteilen oder eine Quelle automatisch verbinden.

Weitere Anbindungen benötigen eigene Prüfung von Betreiberfreigabe, Datenformat, Einheiten, Zeitstempeln, Zählpunktbindung und Plattformverhalten. Anschließend wird ihr genauer Testumfang veröffentlicht. Die vollständige Zielabdeckung bleibt offen; [Projektziel](PROJEKTZIEL.md), [Architektur](ARCHITECTURE.md) und [Plattformstand](PLATTFORMEN.md) gelten weiterhin.

Der MAKO-**DeviceType** beschreibt Gerätekategorie beziehungsweise Konfiguration; er ist keine Liste von Marken oder Herstellermodellen. IME garantiert weder Echtzeit noch tägliche Übertragung. IMS-Tageswerte dürfen nicht als 96 gemessene Viertelstunden erscheinen. IMN, NONSMART, DSZ und andere Kategorien benötigen die tatsächlich gelieferte Auflösung und den passenden berechtigten Datenweg. Ein Feld zur Fernabschaltfähigkeit ermächtigt unsere App zu keiner Steuerung.
