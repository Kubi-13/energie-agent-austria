# Zählermodelle und Verbindungswege

Stand: 3. Dezember 2026. Ziel ist eine App für gängige Smartmeter mit einem eigenen Zähler pro Nutzer. Diese Übersicht trennt offizielle Modellunterlagen von einer tatsächlich geprüften Verbindung mit Energie Agent Austria.

## Österreichweite Zielabdeckung

Die App soll künftig Betreiber in allen neun Bundesländern abdecken. Die öffentliche Alpha enthält drei belegte Betreiber. Für Wiener Netze und Netz Niederösterreich stehen Modellunterlagen zur Verfügung. Neue Messwerte erfordern eine gesondert geprüfte Verbindung.

Die Einträge stammen aus Angaben der Betreiber. Das Bundesland dient als freiwillige Sortierhilfe. Der Name auf der Netzrechnung bestimmt die Auswahl. Die Suche läuft lokal. [Quellen der Betreiberliste](BETREIBERVERZEICHNIS.md) · [Projektziel](PROJEKTZIEL.md)

## In der Verbindungshilfe enthalten

| Netzbetreiber | Offiziell dokumentierte Modelle | Stand in dieser App |
| --- | --- | --- |
| Wiener Netze | Iskraemeco AM550; Landis+Gyr E450; Siemens IM150 und IM350; KAIFA MA309MH4LAT7; Landis+Gyr E570 als Messwandlerzähler | Modellliste und getrennte Hinweise zu Portal, experimentellem API-Zugang, privatem Windows-Test und lokaler Schnittstelle. Keine dadurch bestätigte Hardwareverbindung. |
| Netz Niederösterreich | Sagemcom S210 und T210-D; Kaifa MA110M und MA309M | Modellliste zur Orientierung; kein Messwertadapter verbunden. |
| Energieversorgung Kleinwalsertal | Modell kann unbekannt bleiben | Derzeit keine geprüfte Messwertanbindung. |
| Anderer oder noch unbekannter Betreiber | Keine Vermutung über Modell oder Schnittstelle | Kein automatischer Rückfall auf Wiener-Netze-Zugänge. |

Die Modelle stammen aus den öffentlich zugänglichen [Bedienungsunterlagen von Wiener Netze](https://www.wienernetze.at/de/smart-meter-bedienung) und der [Smart-Meter-Übersicht von Netz Niederösterreich](https://netz-noe.at/services/smart-meter-portal), geprüft am angegebenen Stand. Diese Listen belegen weder eine Verbreitungsrangfolge noch erfolgreiche Tests mit unserer Software. Der E570 wird ausdrücklich als Messwandlerzähler geführt.

## Bedienung

In der lokalen Übersicht **Verbindungsmöglichkeiten prüfen** öffnen, den Netzbetreiber auswählen und das Modell bei Bedarf angeben. **Netzbetreiber finden** bietet zusätzlich eine Namenssuche und die freiwillige Auswahl eines Bundeslands. Das Bundesland sortiert belegte Betreiber nach vorne; andere bleiben auswählbar. Nach einer Änderung der Suchfelder muss der Betreiber neu ausgewählt werden. **Modell weiß ich nicht** ist zulässig. Der Netzbetreiber ist nicht zwingend der Stromanbieter; der Name steht üblicherweise auf der Netzrechnung.

Die Auswahl dient der Orientierung und bleibt einschließlich Suchtext und Bundesland nur in dieser geöffneten Ansicht. Sie ändert keine Vertragsdaten, startet keine Anmeldung und überträgt keine Messwerte. Beim Betreiberwechsel wird die Modellwahl zurückgesetzt, damit keine unpassende Kombination stehen bleibt. Ein neues Öffnen beginnt wieder ohne vorausgewählten Betreiber. Neue Vertragsformulare bleiben beim Netzbetreiber ebenfalls leer; bereits gespeicherte Vertragsangaben werden erhalten.

Der Portalweg bleibt unmittelbar sichtbar. Die weiteren Wege zeigen zuerst ihren Titel und Verfügbarkeitsstatus; technische Erklärungen und eine gegebenenfalls angebotene API-Aktion werden erst durch Antippen aufgeklappt. In der Android-Testhülle führt weiterhin ausschließlich der fest vorgegebene Wiener-Netze-Portal-Link in den externen Browser. Es wurden weder zusätzliche externe Ziele noch eine Internetberechtigung hinzugefügt. Die technische API-Einrichtung ist nur in der dafür vorbereiteten Browserauslieferung erreichbar.

## Unterschiedliche Datenwege

- **Portal ansehen:** Externe Webseite des Betreibers. Der bestehende Wiener-Netze-Link zeigt dort Daten, überträgt sie aber nicht in die App.
- **API-Zugang:** Gesondert freigegebene Verbindung. Der vorhandene Wiener-Netze-Test in der Browser-/Python-Version ist experimentell und nicht mit einem echten Haushalt bestätigt. Ein unbekanntes Modell blockiert diesen betreiberbezogenen Weg nicht; die konkrete Zählpunkt- und Zugangsprüfung bleibt erforderlich.
- **Privater Windows-Portaltest:** Eigenständiger Versuch mit manueller Anmeldung und ausdrücklicher Zählpunktbestätigung. Keine Verbindung zur Android-Historie; bislang mit künstlichen Daten geprüft.
- **Lokale Kundenschnittstelle:** Erfordert die zum tatsächlichen Gerät passende Schnittstelle, Freischaltung, Übertragung und gegebenenfalls zusätzliche Lesehardware. Modellangaben allein ermöglichen keinen Empfang. Frühere getrennte Decoder-/Stationsprototypen sind keine freigegebenen Geräteanbindungen dieser Oberfläche.

## Technische Erweiterung

Die gemeinsame Oberfläche ist mit künstlichen Daten in Chrome bei Tablet- und Handybreite geprüft. Betreiberwechsel, unbekanntes Modell, unveränderte Vertragsdaten, flüchtige Auswahl und fehlender automatischer Netzzugriff sind zusätzlich automatisiert geprüft. Das Android-Paket wurde gebaut; für diese Erweiterung gibt es noch keinen neuen Emulator- oder Hardwarelauf. [Genauer Teststand](ANDROID.md)

`dist/modules/meter-catalog.js` enthält ausschließlich geprüfte öffentliche Modellangaben und die Einordnung der vorhandenen Wege. Es besitzt keinen Netzwerkzugriff, Geheimnisspeicher oder Zugang zu persönlichen Zählpunktnummern. `source-registry.js` bleibt die getrennte Grenze für tatsächlich angeschlossene Messwertadapter. Die Aufnahme eines Modells in den Katalog darf dort keine Berechtigung erteilen oder eine Quelle automatisch verbinden.

Weitere Anbindungen benötigen eigene Prüfung von Betreiberfreigabe, Datenformat, Einheiten, Zeitstempeln, Zählpunktbindung und Plattformverhalten. Anschließend wird ihr genauer Testumfang veröffentlicht. Die vollständige Zielabdeckung bleibt offen; [Projektziel](PROJEKTZIEL.md), [Architektur](ARCHITECTURE.md) und [Plattformstand](PLATTFORMEN.md) gelten weiterhin.
