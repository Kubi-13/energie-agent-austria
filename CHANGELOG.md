# Änderungsprotokoll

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
