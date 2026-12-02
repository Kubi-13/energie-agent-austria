# Änderungsprotokoll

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
