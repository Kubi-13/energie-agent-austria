# Architektur

## Ziel der weiteren Entwicklung

Das [verbindliche Projektziel](PROJEKTZIEL.md) sieht **einen eigenen Zähler pro Nutzer** vor. Unterschiedliche Nutzer konfigurieren dieselbe Anwendung passend zu ihrem Netzbetreiber, Zählermodell, Vertrag und Betriebssystem. Eine Mehrhaushaltsverwaltung wird nicht eingeführt.

Die Zielabdeckung umfasst alle neun österreichischen Bundesländer einschließlich kleiner und städtischer Stromnetzbetreiber. Die Betreiberauflösung ist ein eigener Schritt vor dem Datenzugang: Die implementierte Offline-Suche verwendet Firmennamen und freiwillige Bundesland-Sortierung; die Bestätigung tatsächlicher Anschlussdaten bleibt ein weiterer Schritt. Sie erteilt keine Berechtigung und löst keine Messwertabfrage aus. Betreiber und Bundesland bilden keine Eins-zu-eins-Zuordnung; Konzern- und Lieferantennamen sind lediglich Suchhilfen. GPS-, IP- oder WLAN-Standort darf den bestätigten Anschluss nicht ersetzen oder automatisch ändern. Der heutige Katalog enthält noch keine flächendeckende Auflösung.

`operator-directory.js` enthält die öffentlichen Firmennamen und Quellkennungen als unveränderliche Daten. `meter-catalog.js` ergänzt belegte regionale Hinweise, begrenzte Namenssuche und die bisher eingeordneten Zählermodelle. Verzeichnis-ID, EC-Nummer und persönliche Zählpunktnummer bleiben getrennt. Regionale Hinweise priorisieren ausschließlich; Namen/Region erteilen keine Rechte in `source-registry.js`. Die zwei bisherigen Betreiber-IDs bleiben stabil. [Quellen, Abgleich und Aktualisierungsgrenzen](BETREIBERVERZEICHNIS.md)

Für die Erweiterung sind Zählerprotokoll, Betreiberzugang und Plattform getrennte Module: Ein Datenadapter liefert geprüfte Werte des bestätigten Zählpunkts an den gemeinsamen Fachkern; plattformspezifische Adapter übernehmen sichere Ablage, Berechtigungen und Lebenszyklus. Der optionale Agent verarbeitet dieselben geprüften Werte. Ein vorbereiteter Adapter gilt erst nach einem dokumentierten durchgängigen Test als unterstützte Verbindung. Die folgenden Abschnitte beschreiben den bisherigen implementierten Stand, nicht bereits die vollständige Zielabdeckung.

## Erweiterungsgrenze für offizielle APIs

Das zusätzliche [API-Projektziel](PROJEKTZIEL.md#weiteres-projektziel-offizielle-netzbetreiber-apis-anschließen) baut auf der vorhandenen Trennung der Datenquellen auf. Geplant ist je Betreiber ein Adapter für offizielle Anmeldung, erlaubte Leseanfragen und die Normalisierung seiner Antworten. Er liefert Messwerte mit Herkunft und bestätigter Zählpunktbindung an die gemeinsame Prüfung, lokale Speicherung und optionale Analyse. Betreiberkennung, API-Version, Fähigkeiten, unterstützte Plattformen und nachgewiesener Teststatus gehören zum Adaptervertrag; unbekannte Kombinationen bleiben geschlossen.

`source-registry.js` bietet die reine Lesegrenze `isAuthorized`, `listDates` und `getDay`, validiert Tageswerte und trennt Beispiel, Anbieter und externen Portal-Link. Die Quellenliste ist fest; sie lädt weder Plugins noch beliebige Endpunkte nach. Die neue `providerDefinition(id)` enthält eingefrorene Metadaten zu Betreiber, internem Adaptervertrag, API-Version, Messwertmodell, Auflösung, Lieferverzögerung, Laufzeit und Teststatus. `null` bei der API-Version bedeutet unbestätigt; der Wiener-Netze-Teststatus bleibt synthetisch.

Service und Speicher prüfen Anbieterkennungen jetzt über diese gemeinsame feste Policy statt über eigene Wiener-Netze-Sonderfälle. Gespeicherte Herkunft bleibt unabhängig von installierten Adaptern und aktuellen Freigaben lesbar; Format und Speicherkennungen bleiben unverändert. `create(adapters, {runtime})` weist Anbieteradapter in nicht freigegebenen Laufzeitumgebungen zurück. Android startet ausdrücklich mit `runtime: "android"` und ohne Anbieteradapter.

Vor und nach jeder asynchronen Anbieteroperation prüft die Registry Vorgangsgeneration und Freigabe. `invalidatePending(sourceId?)` verwirft laufende Vorgänge je Quelle oder insgesamt. Core-Löschung und Invalidierung sowie neue Sitzungsstände, Zugangsverlust und Beenden der Browserintegration verwenden diese Grenze. Ein verworfener alter Abruf kann weder einen neuen blockieren noch dessen Sperre aufheben. Das ersetzt keine Abmeldung oder Netzwerkabbruchfunktion beim Betreiber. [Adaptervertrag, Verantwortlichkeiten und Erweiterungsweg](NETZBETREIBER-ADAPTER.md)

Dies ist **noch kein allgemeines API-Anmeldesystem**. Der experimentelle Wiener-Netze-Weg in der Browser-/Python-Version und die Android-Hülle ohne Netzwerkadapter müssen für echte neue Anbieter gesondert erweitert und geprüft werden.

Der künftige Verbindungsablauf trennt **nicht verbunden**, **Freigabe erforderlich**, **Zählpunkt bestätigen**, **verbunden**, **erneut anmelden** und **vorübergehend nicht erreichbar** von bereits lokal vorhandenen Messwerten. Widerruf und Löschung müssen laufende Vorgänge ungültig machen. Transport, Tokenablage, Hintergrundabruf und Betriebssystemberechtigungen bleiben Plattformaufgaben; die WebView erhält keinen freien Netzwerkzugriff allein durch einen Katalogeintrag.

Konkrete Login-Protokolle, Antwortfelder oder Endpunkte werden erst anhand freigegebener Anbieterunterlagen festgelegt. Es gibt keine Annahme eines universellen österreichischen API-Formats. Die heutige Tageslesegrenze kann als gemeinsamer Kern weiterverwendet werden; automatische Synchronisierung, Korrekturen und weitere Auflösungen benötigen eigene Implementierung und Nachweise. [Offene Arbeiten](ROADMAP.md)

## Lokale Basis mit austauschbaren Datenquellen

Stand 0.17.1 trennt fachliche Messwerte, lokale Speicherung, Quellenzugriff und Darstellung. Zwei Auslieferungen nutzen denselben lokalen Kern: Browser/PWA mit Python-Host und eine eigenständige Android-Test-APK mit gebündelter Oberfläche und nativem Speicheradapter. Die APK benötigt auf dem Gerät keinen Rechner oder Server, hat aber keine `INTERNET`-Berechtigung und keinen API-Zugang.

Im Browser liefert `start.py --local --port 8846` die Oberfläche `dist/day.html` ohne API-Backend. Die dortige Integration kann geprüfte API-Tageswerte in dieselbe Historie übernehmen, führt aber beim Aufbau und beim Lesen lokaler Zustände keine Anfragen aus. `Start-API.cmd` startet ausdrücklich das API-Backend unter demselben Ursprung; erst der bewusste Einrichtungsschritt spricht es an. Das folgende Diagramm beschreibt diesen Browser-/Python-Weg.

```mermaid
flowchart LR
    view["local-view.js: lokale Übersicht"] --> integration["day-integration.js: Sitzung und Datenübernahme"]
    integration --> service["local-service.js: Anwendungsablauf"]
    integration -->|"bewusster Abruf"| client["day-client.js: eigener API-Server"]
    service --> registry["source-registry.js: Fähigkeiten und Lesezugriff"]
    service --> store["local-store.js: geprüftes Datenmodell"]
    service --> agent["agent-port.js: lokale Analyse, optionaler externer Anschluss"]
    agent --> analysis["day-analysis.js: Berechnung und Hinweise"]
    store --> ram["Arbeitsspeicher, Standard"]
    boot["day-boot.js"] --> platform["browser-platform.js: exklusive Speicherfreigabe"]
    platform -->|"freigegebener Speicheradapter"| store
    store --> browser["Browserspeicher, freiwillig"]
    registry --> demo["Getrenntes Beispiel"]
    registry --> provider["Geprüfter Tag der aktiven API-Sitzung"]
    view -->|"bewusster externer Link"| portal["Offizielles Wiener-Netze-Portal"]
```

Das externe Portal ist eine eigene Webseite. Sein Öffnen erteilt der App keine Berechtigung und bestätigt keine Anmeldung. Deshalb bleiben Portal-Link, lokale Historie und verbundene Messdatenquelle verschiedene Zustände. Die eigene Historie ist im Standardablauf zunächst leer. Ein Beispiel wird nie automatisch zum eigenen Haushalt.

## Module

Die neue [Verbindungshilfe](KOMPATIBILITAET.md) verwendet `meter-catalog.js` als rein lokale Informationsquelle. Modellkatalog und Autorisierung bleiben getrennt: Die Auswahl aktiviert keinen Adapter und schreibt nicht in das persönliche Datenmodell. Unbekannte Betreiber werden nicht automatisch Wiener Netze zugeordnet. Die bestätigte `meterId` des einen eigenen Zählpunkts bleibt im vorhandenen Version-1-Modell nach Ablauf aller Messwerte erhalten; nur die ausdrückliche Löschung löst diese Bindung. Das verhindert unbemerkte Zählerwechsel nach der 30-Tage-Frist.

| Datei | Aufgabe |
| --- | --- |
| `dist/modules/day-analysis.js` | Viertelstunden und Wiener Tagesgrenzen prüfen; Summen, Lücken, grobe Energiepreisschätzung und erklärbare Hinweise berechnen. Ohne Netzwerk oder Speicherung. |
| `dist/modules/local-store.js` | Datenmodell mit Versionsnummer prüfen, erlaubte Felder begrenzen, Fristen anwenden sowie Speicheradapter für Arbeitsspeicher und Browser bereitstellen. |
| `dist/modules/browser-platform.js` | Für die gesamte App-Sitzung exklusiven Browser-Speicherzugriff über Web Locks halten; ohne Sperre ausschließlich den Betrieb ohne dauerhaften Speicher ermöglichen. |
| `dist/modules/local-service.js` | Eigene Historie, Tagesauswahl, Beispiel, Vertrag, Agentenschalter, Einstellungen, Speicherwahl, Export und Löschung koordinieren; geprüfte Quellenantworten mit Zählpunktbindung übernehmen. |
| `dist/modules/day-integration.js` | Explizite API-Aufrufe serialisieren, Client-Antworten prüfen, aktive Sitzung flüchtig halten und freigegebene Tage über Registry und Service übernehmen; bekannte Serversitzung und lokale Löschung koordinieren. |
| `dist/modules/agent-port.js` | Lokale Hinweise schaltbar berechnen; eine getrennte, derzeit unverbundene Schnittstelle für ausdrücklich bestätigte externe Auswertungen bereitstellen. |
| `dist/modules/source-registry.js` | Feste Quellen und ihre Fähigkeiten beschreiben; bereitgestellte Leseadapter mit einer einheitlichen Schnittstelle ansprechen. Enthält selbst keinen Login, Transport oder Geheimnisspeicher. |
| `dist/modules/local-view.js` | Die vier Bereiche Übersicht, Vertrag, Agent sowie Daten & Verbindung darstellen; eigene Angaben und Beispielzustand trennen. |
| `dist/modules/day-boot.js` | Standardmäßig die lokale Ansicht mit Integration starten; die technische API-Einrichtung nur bei bewusstem Einstieg oder ausdrücklichem `?view=api` öffnen. Beim Verlassen Ansicht, Integrationszustand und Speicherfreigabe beenden. |
| `dist/local.webmanifest`, `dist/local-sw.js`, `dist/local-pwa.js` | Eigenständige PWA-Beschreibung und Offline-Dateien der lokalen Ansicht. Keine Speicherung von Messwerten oder API-Antworten im Service Worker. |
| `start.py` | Öffentliche App-Dateien aus einer Freigabeliste ausliefern; nur `--wienernetze` aktiviert das API-Backend. Beide lokalen Startdateien öffnen zunächst die Vier-Bereich-Ansicht auf Port 8846. Ältere Stationsmodi bleiben getrennt. |
| `android/web/day.html`, `android-boot.js` | Den gemeinsamen lokalen Service und die Oberfläche aus dem APK starten; ohne API-Client, Integration oder Service Worker. Die Quellenregistry enthält keinen angebundenen Messwertanbieter. |
| `android/web/android-platform.js` | Den nativen Speicher über die begrenzten Bridge-Methoden `read`, `write`, `remove` ansprechen; keine Rückfalllösung mit unverschlüsseltem Browserspeicher. |
| `android/src/at/energieagent/austria/` | Gebündelte Inhalte in der System-WebView bereitstellen; Navigation begrenzen und die optionale Speicherung mit AES-GCM, Android Keystore, AtomicFile und einer prozessweiten Speicherfreigabe umsetzen. |
| `scripts/build_android.py` | Mit bereits installiertem SDK/JDK die lokale Test-APK bauen, Testsignatur und Paketdateien prüfen. Keine Installation oder Veröffentlichung auslösen. |

Der Android-Speicheradapter ist implementiert und die Test-APK wurde im Emulator installiert und gestartet. Ein Android-Anbieteradapter und ein iOS-Plattformadapter sind nicht implementiert. Die APK verwendet dieselbe Browseroberfläche innerhalb der System-WebView und bleibt eine Testversion ohne Alltagsfreigabe. [Android-Teststand](ANDROID.md)

Die Android-orientierte Darstellung ab 0.14 verwendet dunkle Karten, eine hervorgehobene kWh-Summe, ein grünes Tagesdiagramm und die untere Navigation **Übersicht / Vertrag / Agent / Daten**. Der Bereich **Daten** trägt weiterhin die vollständige Überschrift **Daten & Verbindung**. Darstellung und Anordnung liegen in `local-view.js` und `day.css`; die eigene Illustration `local-home.svg` gehört zu den öffentlichen App-Dateien. Die Darstellung führt keine neue Datenquelle ein. Ab 0.15 ersetzt die Android-Hülle den Browser-Speicheradapter; fachliche Berechnung und freiwillige Speicherwahl bleiben gemeinsam.

## Eigenständige Android-Testhülle

`MainActivity` lädt ausschließlich die freigegebenen Dateien aus dem APK unter einem festen internen HTTPS-Ursprung. Diese Adresse erzeugt keinen Netzverkehr. Die WebView erlaubt weder fremde Dokumente noch Datei-/Content-Zugriffe, Frames, Popups, Downloads oder Service Worker. Der feste Wiener-Netze-Portal-Link darf nach einer Nutzergeste einen externen Browser öffnen. Dessen Internetzugang ist getrennt von der App; er übergibt keine Anmeldung oder Werte zurück.

`EnergyAndroidPlatform.acquire()` liefert den Speicheradapter für denselben `EnergyLocalStore` und `EnergyLocalService` wie im Browser. Die Bridge nimmt keine Dateipfade oder URLs an und bestätigt Speicheroperationen mit begrenzten JSON-Antworten. Die Java-Klasse `StoreLease` hält genau einen Besitzer pro App-Prozess; Widerruf, Lesen, Schreiben und Löschen teilen dieselbe Sperre. Beim Beenden oder Rendererfehler wird die Bridge vor dem Zerstören der WebView widerrufen. Ein bloßer Hintergrundwechsel beendet den RAM-Zustand nicht automatisch.

Die APK blendet API-Einrichtung und Dateiexport aus. Ohne angeschlossene Messquelle bleibt die eigene Verbrauchsübersicht leer. Die getrennte Beispielansicht kann Diagramm und lokalen Agenten zeigen; sie ist kein erfolgreicher Haushaltsabruf. [Native Grenzen und Prüfungen](../android/README.md)

## Quellenfähigkeiten statt angenommener Verbindung

`EnergySourceRegistry.create(adapters)` bietet `listSources()`, `describe(id)`, `listDates(id)` und `getDay(id, date)`. Der Aufrufer sieht, ob ein Leseadapter für die Quelle vorhanden ist. Das ist noch kein Verbindungsnachweis: Vor dem Lesen aus einem experimentellen API-Adapter muss zusätzlich eine gültige Autorisierung bestätigt werden.

| Quellen-ID | Bedeutung |
| --- | --- |
| `local.history` | Bereits vorhandene lokale Messhistorie. Kein Netzbetreiberabruf. |
| `example` | Künstliche Daten; Herkunft und Beispielstatus bleiben erhalten. |
| `wienernetze.portal` | Link zur offiziellen externen Webseite; liefert keine Messwerte an die App. |
| `wienernetze.experimentalapi` | Im Browser-/Python-Modus: liest ausschließlich den validierten Tageszustand der ausdrücklich eingerichteten API-Sitzung. In der APK nicht angeschlossen. Kein Live-Test mit einem echten Zugang bestätigt. |

Ein Leseergebnis enthält entweder keinen Tag oder einen geprüften Tagesdatensatz mit Quellenkennung, Quellentyp und Experimentstatus. `null` bedeutet keine gelieferten Daten und erzeugt keinen gespeicherten Nullverbrauch. Provider-Antworten müssen außerdem den zugehörigen Zählpunkt ausweisen; Werte verschiedener Haushalte dürfen nicht durch eine freie Beschriftung vermischt werden. Fremde Felder und Zugangsdaten werden nicht in die lokale Historie übernommen. Ein eingebauter Adapter und eine positiv geprüfte Antwort sind noch keine Zusicherung der späteren Verfügbarkeit des Anbieters.

## Browser-/Python-Modus: API-Sitzung und lokale Historie

`EnergyDayIntegration.create({client, store, clock})` stellt einen umschlossenen Client für die technische Einrichtungsansicht und einen Service für die lokale Oberfläche bereit. Der Start ruft weder `status` noch `session` auf. Beim bewussten Öffnen der Einrichtung darf eine vorhandene Serversitzung geprüft werden. `connect`, Zählpunktauswahl und Abruf bleiben ausdrückliche Schritte. Zugangsdaten werden an den Client weitergereicht, aber nicht im lokalen Datenmodell gehalten.

Jede persönliche Client-Antwort wird mit dem gemeinsamen Snapshot-Schema geprüft. Ein bestätigter Zählpunkt muss gültig sein und zur bestehenden Historie passen. Bei einem Konflikt bleibt die Übernahme gesperrt; die bekannte Serververbindung kann dennoch beendet werden. Demo-Markierungen werden zurückgewiesen, bevor echte Historie aufgebaut wird. Für einen gelieferten Tag liest der Service den freigegebenen Registry-Adapter und prüft Zählpunkt, Quellenkennung, Datum und Datenmodell erneut.

Die lokale Oberfläche bietet `sync()` über **Vortag aktualisieren** an. Letzte Abfrage, nächster erlaubter Abruf und tatsächlich vorhandener Messtag sind getrennte Informationen. Sie hat keinen automatischen Messwertabruf. Die bewusst geöffnete technische API-Ansicht behält ihre regelmäßigen Prüfungen bei sichtbarer Ansicht; die serverseitige Abfragebegrenzung gilt weiterhin.

Sitzungszustand und Frist liegen nur im RAM. Nach Neuladen gilt die lokale Historie als nicht verbunden, bis die Einrichtung bewusst wieder geöffnet wird. Beim Ablauf oder Verlust der API-Sitzung bleibt eine zuvor gespeicherte Historie bis zu ihrer eigenen Frist nutzbar. Das Beenden einer Ansicht verwirft den Integrationszustand und späte Antworten, beendet aber nicht automatisch einen noch laufenden Python-Server.

## Fachliches Messwertmodell

Ein Tag enthält Datum, Zeitzone `Europe/Vienna`, Beginn und Ende als Zeitpunkte, erwartete und tatsächlich vorhandene Viertelstunden sowie die einzelnen Intervalle. Die Menge eines Intervalls ist Energie in kWh. Daraus berechnete kW sind der Mittelwert über dieses Intervall, keine aktuelle Leistung am Zähler.

Ein Wiener Kalendertag kann 92, 96 oder 100 Viertelstunden haben. Die gemeinsame Prüflogik akzeptiert keine widersprüchlichen Tagesgrenzen, ungültigen Mengen oder doppelt gezählten Intervalle. Fehlende Messwerte bleiben Lücken; eine leere Reihe ergibt keinen Nullverbrauch. Ein einzelner Zählerstand oder eine Tagessumme wird nicht in erfundene Viertelstunden aufgeteilt.

Der lokale Agent verwendet Regeln und dieselben geprüften Messwerte wie das Diagramm. `EnergyAgentPort.local(day, {enabled, priceCt, referenceDay})` unterdrückt bei ausgeschaltetem Agenten die Hinweise; die Auswertung für Diagramm und Summen bleibt verfügbar. Die Standardeinstellung ist eingeschaltet, der Beispielmodus hat einen getrennten Schalterzustand. Ein optionaler Energie-Arbeitspreis ergibt nur eine entsprechend begrenzte Schätzung.

Ab 0.17 wählt `local-service.js` den Referenztag exakt sieben Wiener Kalenderdaten vor dem ausgewählten Tag aus derselben validierten Haushaltshistorie. `comparePreviousWeek()` ist eine reine Rechenfunktion: Nur vollständige Tage mit bestätigter Messqualität, gleicher Tagesdauer und passender Beispielherkunft ergeben Zahlen. Die Haushaltstrennung bleibt Aufgabe des Speichers und Quellenadapters. Fehlende oder ungeeignete Referenzen erhalten einen Status statt einer erfundenen Null. Bei null kWh am Referenztag gibt es keine Prozentzahl. Der Vergleich wird nicht separat gespeichert, verlängert keine Frist und wird nicht in den externen Agent-Payload aufgenommen. Das Beispiel erzeugt eine eigene künstliche Referenz im RAM.

## Vorbereitete externe Agentenschnittstelle

`EnergyAgentPort.createExternal(adapter)` enthält keinen Anbieter und keinen Netzwerktransport. Ohne bewusst übergebenen Adapter ist die Funktion nicht verfügbar. `analyze(day, {confirmed, priceCt})` verlangt für jeden Aufruf exakt `confirmed === true`; die aktuelle Oberfläche bietet keinen aktiven externen Agenten an.

Ein späterer Adapter erhält ausschließlich Tagesaggregate: Datum und Zeitzone, Verbrauchssumme, Vollständigkeit und Anzahl der Intervalle, den höchsten Viertelstunden-Leistungsmittelwert sowie den optionalen Energiepreis. Zählpunkt, Vertragsfelder, Zugangsdaten und einzelne Rohintervalle werden nicht weitergereicht. Die Rückgabe ist auf begrenzte Texthinweise beschränkt und enthält keine ausführbaren Geräteaktionen. Auch Aggregate können personenbezogen sein; eine spätere Anbieterintegration benötigt eigene Datenschutzinformationen und eine verständliche Bestätigung der konkreten Übertragung. Die programmatische Grenze ersetzt diese Bedienung nicht.

## Lokales Datenmodell und Speicheradapter

Das Modell mit `version: 1` besteht aus `meterId`, `settings`, `contract` und `entries`. Ein Eintrag hält Quellenkennung, Empfangszeit und geprüften Tag zusammen. Erlaubte Einstellungen sind die feste Aufbewahrung von 30 Tagen, ein optionaler Preis und `agentEnabled`. Der Vertrag enthält `supplier`, `tariff`, `networkOperator`, `contractNumber`, `validFrom` und `validUntil`; Wiener Netze ist lediglich der voreingestellte Netzbetreiber. Datums- und Textfelder werden geprüft. Die Angaben sind keine Vertragsprüfung oder Anbieteränderung. Geheimnisse, unbekannte Felder und Beispielwerte gehören nicht in dieses persönliche Modell.

Der Standard ist der Arbeitsspeicher. Erst die ausdrückliche Speicherwahl nutzt den jeweiligen dauerhaften Speicheradapter. Im Browser wird der eigene Schlüssel `at.energieagent.local.v1` verwendet; unter Android die verschlüsselte private Profildatei. Eine bereits erteilte Speicherwahl kann beim erneuten Öffnen wieder aufgenommen werden. Die Datenbestände beider Auslieferungen sind getrennt und werden nicht automatisch migriert.

`EnergyBrowserPlatform.acquire()` hält über Web Locks eine exklusive Freigabe für die gesamte laufende App-Sitzung im selben Browser-Speicherbereich. Erst innerhalb dieser Freigabe wird ein dauerhafter Browseradapter ausgegeben. Ein zweites App-Fenster oder ein Browser ohne geeignete Web-Locks-Unterstützung bekommt keinen Lese-, Schreib- oder Löschzugriff auf diesen Speicher und kann im Arbeitsspeicher beziehungsweise mit dem Beispiel weiterarbeiten. `close()` sperrt den ausgegebenen Adapter sofort und gibt danach die Sperre frei. Das koordiniert kooperierende App-Fenster; es schützt nicht vor fremdem Code mit Zugriff auf denselben Ursprung.

Unter Android verschlüsselt `EncryptedStore` die gespeicherten Angaben mit AES-256-GCM und jeweils frischem IV. Der Schlüssel liegt im Android Keystore, die Datei `household-v1.enc` im privaten `noBackupFilesDir`. `AtomicFile` und die native Speicherfreigabe begrenzen Schreibrennen. Fehlender Schlüssel, beschädigte Daten oder ein unvollständiger Schreibvorgang führen zu einem sichtbaren Fehler und werden nicht still überschrieben. Die App verlangt keine zusätzliche PIN oder Biometrie für jeden Schlüsselzugriff; hardwaregestützte Schlüssel werden nicht pauschal zugesagt. Backup und Geräteübertragung sind in der Android-Konfiguration ausgeschlossen; Verhalten auf physischen Geräten bleibt zu prüfen.

Die gemeinsame Frist berücksichtigt das Alter der Messperiode und der empfangenen Antwort. Ein erneuter Abruf macht einen alten Messtag nicht unbegrenzt aufbewahrbar. Beim Laden und während der Verwendung werden veraltete Einträge entfernt. Eine geschlossene oder vom Betriebssystem angehaltene App kann keine zeitgenaue Löschung garantieren. Ein Speicherfehler muss sichtbar bleiben und darf nicht als erfolgreiche Speicherung oder Löschung ausgegeben werden.

Die 30-Tage-Regel gilt nur für Messwerte. Vertragsangaben, Energiepreis und Agenteneinstellung bleiben bei gewählter Speicherung bis zur Änderung oder ausdrücklichen Löschung erhalten. Ohne Speicherwahl endet ihre Verfügbarkeit mit der laufenden Ansicht.

`localStorage` ist kein eigener verschlüsselter Tresor. Der Zugriff auf ein entsperrtes Browserprofil kann Zugriff auf gespeicherte Daten erlauben. Die Daten bleiben getrennt nach App-Ursprung, Browser und Gerät; daraus entsteht keine automatische Gerätesynchronisation. Details und Löschumfang stehen in [PRIVACY.md](../PRIVACY.md).

## Export, Löschung und verspätete Antworten

Der JSON-Export der Browserauslieferung umfasst nur das geprüfte eigene lokale Datenmodell. Eine Benutzeroberfläche zum Wiederherstellen ist noch nicht implementiert; der Export ist deshalb kein vollständiges Wiederherstellungsverfahren. Beispiel und API-Geheimnisse sind ausgeschlossen. Die Android-Testhülle stellt noch keinen Dateiexport bereit.

Das Löschen betrifft Messwerte, Vertragsangaben und Einstellungen des jeweiligen lokalen Datenbestands. Ein laufender Lesevorgang darf nach bestätigter Löschung nicht unbemerkt dieselben Daten wieder eintragen; die Anwendung verwirft veraltete Ergebnisse über ihre Vorgangskennung und Speicherrevision. Im Browser bleibt der nicht personenbezogene Schlüssel `at.energieagent.local.v1.deletion` als Löschmarkierung gegen veraltete Schreibzustände erhalten. Zusammen mit der exklusiven Speicherfreigabe verhindert dies Schreibrennen zwischen kooperierenden App-Fenstern.

Die Android-Löschung entfernt und überprüft zuerst die verschlüsselte Datei einschließlich ihrer Dateigenerationen, danach den Keystore-Schlüssel. Ein Fehler wird nicht als vollständiger Erfolg bestätigt. Die native Speicherfreigabe verhindert Zugriffe eines widerrufenen Besitzers; sie verwendet keine Browser-Löschmarkierung. Die Entfernung ist keine Zusicherung einer forensischen Überschreibung physischer Flash-Zellen.

Die Browser-/Python-Integration merkt sich vor authentifizierten Aufrufen, dass eine Serververbindung entstanden sein kann. Eine Löschung invalidiert zuerst ausstehende Übernahmen, wartet auf bereits angestoßene Aufrufe und versucht anschließend, eine im aktuellen Lauf bekannte API-Sitzung serverseitig zu beenden sowie den lokalen Bestand zu löschen. Scheitert einer der Schritte, kann der andere bereits abgeschlossen sein; `deletion-incomplete` bestätigt deshalb keinen Gesamterfolg. Auch die Löschaktion der technischen API-Ansicht umfasst die verbundene lokale Historie, Vertrag und Einstellungen. Eine nach Neuladen ungeprüfte frühere Serversitzung ist bewusst nicht als global gelöscht zugesichert. In der Offline-APK existiert diese API-Sitzung nicht.

Provider-Konten, exportierte Dateien, andere Geräte und ältere Stationsdateien haben eigene Datenorte und werden nicht pauschal als mitgelöscht ausgewiesen. Insbesondere wird der Arbeitsspeicher einer anderen offline laufenden Instanz nicht durch eine Fernlöschung augenblicklich entfernt. Ein solches Versprechen ist nicht Teil dieses Modells.

## Gemeinsame Historie im privaten Windows-Test

Der installierte öffentliche Einstieg `EnergieAgentAustria.exe` ist ein nativer C++-Prozess. Er prüft und hält den internen `EnergieAgentAustria.Launcher.exe`, verwirft CLR-Startüberschreibungen und startet ihn mit festem Pfad und eigener Umgebung. Erst der verwaltete Helfer prüft die übrigen Paketdateien und startet das Backend. Die getrennte Stufe verhindert den nachgewiesenen AppDomainManager-Angriff vor C#-`Main`; ein direkt gestarteter interner Helfer umgeht diese Stufe. Alleinige Startpunkte sind deshalb der öffentliche Einstieg und seine Startmenü-Verknüpfungen. Die noch fehlende Herausgebersignatur und ein kompromittiertes Benutzerkonto bleiben außerhalb dieses Schutzversprechens. [Nachweise](SECURITY-REVIEW.md)

`portal_test/history-service.cjs` verbindet den vorhandenen begrenzten Portalreader über die feste Quelle `wienernetze.privateportal` mit Registry, Service und Store. Der Adapter ist ausschließlich für `windows-private` freigegeben. Die einmalige Bestätigung umfasst Konto-ID, vollständigen Zählpunkt und Vortag; Konto-ID und temporäre Freigabe werden nicht gespeichert. Der bestätigte eine Zählpunkt bleibt an die Historie gebunden. Private Portalwerte tragen unbestätigte Messqualität; Simulationen öffnen keinen persönlichen Speicheradapter.

Die getrennte Windows-Oberfläche bietet Tagesauswahl, freiwillige Vertragsfelder, Agentenschalter und Preisangabe. Der installierte Start kann `portal_test/windows-history.cjs` als synchronen Speicherport verwenden; der Quellcode-Start bleibt im RAM. Der Port spricht ausschließlich den fest gebündelten `EnergieAgentAustria.History.exe` über lokale Standard-Pipes an. Der Hilfsprozess verwendet DPAPI CurrentUser und den über Windows ermittelten festen LocalAppData-Pfad. Er akzeptiert keine frei wählbaren Produktpfade. Pro Aufruf gilt ein Zeitlimit von fünf Sekunden; der lokale Backendprozess wartet synchron. Es gibt keine periodischen Statusabfragen.

Der native Speicher begrenzt Dateigrößen, lehnt verlinkte Pfade ab und verwendet eine exklusive Dateisperre sowie revisionsgebundene atomare Ersetzung. Eine Löschung ersetzt den verschlüsselten Bestand durch eine neue technische Markierung ohne fachliche Daten; so kann ein älteres Fenster die gelöschte Generation nicht unbemerkt zurückschreiben. Schließen invalidiert laufende Übernahmen und beendet den Portalreader, erhält aber gemerkte Historie. Bestätigtes Löschen versucht Portalbereinigung und Historienlöschung auch dann beide, wenn ein Teil scheitert. Ein Speicherwechsel während einer HTTP-Statusabfrage wird als feste Fehlerantwort ohne alte Daten behandelt. [Adaptervertrag](NETZBETREIBER-ADAPTER.md) · [Native Speicherung und Prüfgrenzen](WINDOWS-INSTALLER.md)

## PWA, Auslieferung und Prüfgrenze

Die lokalen PWA-Dateien halten ausschließlich öffentliche Programmdateien für die Offline-Nutzung vor. Dieser Cache ersetzt nicht die freiwillige Speicherung persönlicher Messwerte. Initiales Laden und Updates benötigen eine Verbindung zum Bereitstellungsort; bereits vollständig geladene lokale Funktionen können offline laufen. Das externe Portal bleibt eine Internetfunktion.

Der Python-Start ist ein statischer Bereitstellungsweg für den Rechnertest; eine HTTPS-Bereitstellung kann die mobile PWA ermöglichen. Die Android-Test-APK bündelt dagegen die nötigen Dateien und verwendet keinen Python-Host auf dem Gerät. Ihr lokaler Build prüft Assets, Ausrichtung und Testsignatur; diese Signatur ist keine Veröffentlichungssignatur. Eine iOS-IPA und garantierte Hintergrundabfrage sind nicht implementiert. [Plattformen](PLATTFORMEN.md) · [Android-Auslieferung](ANDROID.md)

`wienernetze.py`, `day-client.js` und `day-view.js` bilden weiterhin eine experimentelle API-Anbindung, jetzt mit geprüfter Übergabe an dieselbe lokale Historie. Ihre künstlichen Test- und Demowerte werden nicht als echte Haushaltswerte eingeführt. Direktablesung und Zwei-Geräte-Simulation bleiben getrennte frühere Versuche. [API-Teststand](WIENER-NETZE-API.md) · [Lesestation](VORBEREITETE-STATION.md) · [Simulation](KELLER-WOHNUNGSBOX.md)

Auf dem isolierten Android-16-/API-36-Emulator wurden Installation, Start, Beispiel, Agentenschalter, Rotation sowie das freiwillige Speichern einer erfundenen Vertragsangabe, Wiederöffnen und bestätigte Löschung über die Oberfläche geprüft. Elf native Instrumentierungsprüfungen bestätigen den geprüften Keystore-/AtomicFile-/Bridge-Ablauf einschließlich Testdatenbereinigung. Sie ersetzen weder den vollständigen Activity-Lebenszyklustest noch physische Geräteprüfungen. [Prüfprotokoll und Grenzen](ANDROID.md)

Die tatsächliche Betreiberfreigabe, Datenqualität, physische Handys und Tablets, maximale Schriftvergrößerung und Bildschirmleser müssen separat bestätigt werden. Speicherfristen und Schutzmaßnahmen sind technische Eigenschaften der Alpha und keine pauschale DSGVO-Zertifizierung.
