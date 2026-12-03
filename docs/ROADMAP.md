# Roadmap

## Weiteres Projektziel: künftige offizielle Betreiber-APIs

Die verbindliche Ergänzung ist in [PROJEKTZIEL.md](PROJEKTZIEL.md#weiteres-projektziel-offizielle-netzbetreiber-apis-anschließen) festgehalten. Bestehende Übersicht, lokale Speicherung und Agent sollen Werte neuer Betreiberadapter weiterverwenden können. Das setzt keine zugesagte API-Entwicklung eines Netzbetreibers voraus.

- [x] Erste gemeinsame Lesegrenze für Viertelstunden-Tageswerte festgelegt: feste Betreiber-/Versions-/Laufzeitmetadaten, gemeinsame Quellenpolicy in Service und Speicher, Freigabeprüfung vor/nach Abruf und Invalidierung alter Vorgänge. [Implementierter Vertrag und Grenzen](NETZBETREIBER-ADAPTER.md)
- [ ] Für jeden konkreten Anschluss offizielle Dokumentation, zulässigen Freigabeweg und erforderliche Leseberechtigungen prüfen; erste Erprobung weiterhin Wiener Netze.
- [ ] Verständlichen Ablauf für offizielle Anmeldung, Bestätigung des einen Zählpunkts, erneute Freigabe und Widerruf umsetzen; Tokenablage und Transport pro Plattform absichern.
- [ ] Berechtigten Abruf und Wiederholungen in die lokale Historie integrieren: Datenlücken, Zeitumstellung, Korrekturen, Anbieterlimits und Unterbrechungen berücksichtigen. Keine Datenrückkehr nach Löschung.
- [ ] Adapter zunächst mit künstlichen Antworten testen, danach mit freigegebenen echten Antworten auf den angekündigten Plattformen. Erst danach als funktionierende Verbindung ausweisen.

Die vorhandene Lesegrenze ist eine Grundlage, kein abgeschlossener offizieller Anschluss. Neue API-Daten erfordern Internet zum Betreiber; gespeicherte Daten und der lokale Agent bleiben ohne eigene Cloud nutzbar.

Die Quellenregistry ist dafür erweitert. Browser-/Python-API-Test und privater Windows-Portaltest verwenden getrennte experimentelle Adapter und den gemeinsamen Historienkern. Android erhält dadurch keinen Anbietertransport. Weitere Antwortformate und Auflösungen benötigen eigene Versionen und Prüfungen.

## Verbindliche Richtung

Das [Projektziel](PROJEKTZIEL.md) ist eine veröffentlichbare MIT-Anwendung für gängige Smartmeter und die wichtigsten Betriebssysteme. Jeder Nutzer verbindet **einen eigenen Zähler** mit seinen eigenen Einstellungen und kann den Agenten zuschalten. Eine Mehrhaushaltsverwaltung ist nicht vorgesehen; der irrtümlich angesetzte Umbau wurde vor Dateiänderungen gestoppt.

Die Erweiterungen betreffen passende **Zähler- und Verbindungsadapter** für den eigenen Zähler. Modell, Betreiber, Zugangsvoraussetzungen und Teststatus sind jetzt in der [Kompatibilitätsübersicht](KOMPATIBILITAET.md) und einer lokalen Verbindungshilfe getrennt erfasst. Als Nächstes folgen ein bestätigter durchgängiger Datenweg und die Plattformabnahmen. Android und Windows bilden die vorhandenen Ausgangspunkte; iOS/iPadOS, macOS und Linux bleiben Teil des Gesamtziels. Die folgenden Alpha-Nachweise sind noch keine Produktfreigabe.

**Weitere verbindliche Abdeckung:** Alle neun österreichischen Bundesländer und ihre Stromnetzgebiete, einschließlich regionaler und städtischer Betreiber. Dafür braucht es ein gepflegtes Betreiberverzeichnis, eine einfache Suche anhand des Anschlusses und eigene geprüfte Datenadapter. Bundesland oder Postleitzahl helfen bei der Suche, ersetzen aber keine Betreiberbestätigung; verpflichtende Handy-Ortung ist nicht vorgesehen. Die bestehende Auswahl für Wiener Netze und Netz Niederösterreich ist erst der Ausgangspunkt. Eine Liste mit neun großen Unternehmen erfüllt die flächendeckende Abdeckung nicht.

Die öffentliche Alpha enthält drei anhand eigener Betreiberunterlagen zusammengestellte Einträge. Weitere regionale Betreiber können mit ihren eigenen Quellen ergänzt werden. Für jeden künftigen Messwertzugang werden Einrichtung, Umfang und Teststand separat dokumentiert. [Verzeichnis und Quellen](BETREIBERVERZEICHNIS.md)

## Stand 0.17.1 (Alpha)

Vor einem echten Portaltest gilt die [dokumentierte Sicherheitsbedingung](SICHERHEITSFREIGABE.md). Der zusätzliche native Windows-Einstieg behebt den nachgewiesenen CLR-Startangriff; 13 Regressionstests und der Installationslebenszyklus des neuen Pakets bestanden. Der Produktionsspeicherpfad wurde getrennt mit künstlichen Daten geprüft. Unabhängiges Audit, Herausgebersignatur und Beurteilung der Portalberechtigung bleiben offen; eine Zusage „99 % sicher“ wird nicht getroffen.

Zusätzlich besteht ein gesonderter privater Windows-Portaltest mit ausdrücklicher Zählpunktbestätigung und MSI-Paket. Die Windows-Oberfläche bietet jetzt Verlauf, Vertragsangaben, Agentenschalter und freiwillige Speicherung mit DPAPI für das aktuelle Windows-Benutzerkonto. Ein isolierter Test mit künstlichen Daten bestätigt Übernahme, Wiederöffnung und beständige bestätigte Löschung über den tatsächlichen nativen Speicher. Das frühere Installerpaket wurde auf dem vorhandenen Windows-11-Rechner im getrennten Testordner installiert, repariert und deinstalliert; der versionsgenaue Nachweis steht in der Windows-Dokumentation. Herausgebersignatur, echter Portalabruf, Versionsupgrade und Prüfung auf frischen Systemen bleiben offen. [Windows-Prüfnachweise](WINDOWS-INSTALLER.md)

Die App hat eine gemeinsame lokale Oberfläche und Rechenbasis für Browser sowie eine gebaute Android-Testhülle mit gebündelten Dateien. Das Test-APK arbeitet ohne Python auf dem Gerät und wurde in isolierten Android-16-/API-36-Emulatoren für Handy und Tablet installiert und geprüft. Version 0.16 verbessert Navigation und Reiterwechsel für große Schrift; ausgewählte Ansichten bei 200 % sind bestätigt. Installation und Funktion auf einem physischen Handy oder Tablet sind noch nicht bestätigt. [Android-Teststand](ANDROID.md)

Der normale Einstieg braucht keinen API-Zugang. Das offizielle Wiener-Netze-Portal bleibt ein externer Link ohne Datenübernahme. Nur in der Browser-/Python-Version kann der bewusst eingerichtete, experimentelle API-Zugang geprüfte Tageswerte in dieselbe lokale Historie übernehmen. Die Android-Testversion hat keine `INTERNET`-Berechtigung und keinen direkten API-Abruf. Ein echter freigegebener Haushaltsabruf ist weiterhin nicht bestätigt.

| Baustein | Aktueller Zweck |
| --- | --- |
| Lokale Oberfläche | Vier Bereiche: Übersicht, Vertrag, Agent sowie Daten & Verbindung; externe Portalansicht und Beispiel klar trennen. Die Navigation passt sich an gemessene Beschriftungen an, Reiterwechsel führen zur Überschrift, Vertragsrückmeldungen stehen beim Übernehmen-Knopf. |
| Vertragsübersicht | Anbieter/Firma, Tarif, Netzbetreiber und freiwillige Vertragsfelder lokal pflegen; keine automatische Vertragsprüfung. |
| Auswertung | Tatsächliche Viertelstunden prüfen, Lücken berücksichtigen und Hinweise lokal berechnen. Ab 0.17 den ausgewählten Tag mit genau sieben Kalendertagen zuvor vergleichen: beide Tage vollständig, bestätigte Messqualität, gleiche Dauer und derselbe Haushalt. |
| Agent | Lokale Hinweise einschließlich Vorwochenvergleich ein-/ausschalten. Der Beispielvergleich bleibt getrennt; externe Schnittstelle und Datenumfang bleiben unverändert, kein Anbieter verbunden. |
| Speicherung | Browser: freiwilliger Speicher mit exklusivem Zugriff, JSON-Export und Löschung. Android-Testhülle: freiwillige verschlüsselte Profildatei mit Keystore-Schlüssel, ohne Dateiexport oder Browserdaten-Migration. Messwerte sind befristet, Vertragsangaben bleiben bis zur eigenen Löschung. |
| Quellenmodell | Sichtbar machen, ob eine Quelle Daten liefert, nur ein Beispiel zeigt oder eine fremde Webseite öffnet. |
| Verbindungshilfe | Netzbetreiber und optionales Modell auswählen; bekannte Voraussetzungen und tatsächlichen Stand der Datenwege anzeigen. Auswahl bleibt flüchtig und erteilt keine Berechtigung. |
| Plattformbasis | Browser/PWA und Android-Test-APK verwenden dieselben lokalen Rechenmodule. Android bündelt die Oberfläche für System-WebView; eigenständiger Start ohne Rechner ist im Emulator bestätigt. Keine native iOS-App und keine bestätigte Freigabe für physische Android-Geräte. |
| API-Integration | Browser-/Python-Test: geprüfte Tageswerte mit Zählpunktbindung in lokaler Historie und Agent; manueller Vortagsabruf, eigener Sitzungsstatus und gemeinsame Löschung bekannter Datenorte. Gesonderte Freigabe erforderlich, kein bestätigter Live-Betrieb. Android-Zugang noch unverbunden. |

Mit 0.17 sind Installation und Kaltstart auf beiden Emulatorprofilen sowie der Beispielvergleich am Handy bei 100 % und am Tablet im Hochformat bei 200 % Schriftgröße bestätigt. Der Agent-Schalter blendet die Hinweise aus und wieder ein. Die 182 JavaScript-Tests bestanden. Am 3. Dezember 2026 bestanden zusätzlich 138 Python-Tests bei drei übersprungenen Tests sowie alle elf nativen Instrumentierungsprüfungen auf der bestätigten installierten 0.17-App im Handy-Emulator; die Bereinigung der Testdaten wurde bestätigt. Die breiteren Navigations- und Rotationsprüfungen stammen aus 0.16, die sichtbare Speicher-/Löschbedienung aus 0.15; diese UI-Prüfungen wurden dabei nicht wiederholt. Die Ergebnisse ersetzen keine Prüfung auf echten Handys und Tablets, mit TalkBack oder mit einem Wiener-Netze-Zugang.

## Die nächsten kleinen Schritte

1. **Bedienung mit älteren Menschen prüfen.** Insbesondere Portal-Link und API-Zugang, Startmoduswechsel, letzter Abruf gegenüber Messtag, gespeicherte Historie ohne aktive Sitzung und unvollständige Löschung verständlich machen.
2. **Den erlaubten Datenzugang vereinfachen.** Prüfen, ob eine offizielle Betreiber-Anmeldung mit Freigabe für diese App möglich ist. Der heutige API-Test braucht gesondert ausgestellte Zugangsdaten; ein HTTPS-Link allein genügt nicht.
3. **Eine echte Quelle durchgängig erproben.** Berechtigten Testzugang, tatsächliches Antwortformat, Einheiten, Zeitstempel, Datenqualität und Nutzungsbedingungen überprüfen. Keine Geheimnisse oder Haushaltsdaten in Tests und Git übernehmen.
4. **Android-Geräte und Zugänglichkeit prüfen.** Die bestätigten Emulatorabläufe einschließlich 200 % Schriftgröße auf einem physischen Handy und Tablet wiederholen. TalkBack, weitere Anzeige- und Vergrößerungseinstellungen, Gerätesperre, minimale unterstützte Android-/WebView-Version und das vollständige Laden des externen Portalziels bleiben gesonderte Prüfungen. Danach iOS sowie Windows, macOS und Linux separat prüfen. Das Testpaket ist kein Play-Store-Produkt.
5. **Native Speicherung auf physischen Geräten abnehmen.** Keystore, AtomicFile und Bridge sind implementiert und im Emulator geprüft. Auf echten Geräten bleiben Neustart, beschädigte Daten, Speicherfehler, Löschung und ausgeschlossene Gerätesicherung zu bestätigen. Export, Gerätewechsel und Wiederherstellung bleiben eigene offene Funktionen. Ein iOS-Keychain-Adapter ist noch zu entwickeln; der Browserstand bleibt davon getrennt.
6. **Abruf und Hintergrundarbeit separat umsetzen.** Betriebssystemgrenzen, ausstehende Berechtigungen, fehlendes Internet und erneute Anmeldung berücksichtigen. Keine Zusicherung allein durch ein dauerhaft eingeschaltetes Display.
7. **Einen externen Agenten nur bewusst ergänzen.** Falls gewünscht, Anbieter und Datenverarbeitung prüfen, konkrete Übertragungen pro Auswertung bestätigen lassen und die vorhandene Schnittstelle mit ausschließlich notwendigen Tagesaggregaten nutzen. Eine Netzbetreiber-Leseberechtigung erteilt keine Freigabe für KI-Datenübertragungen.

## Vor einem breiten Angebot

- Plattformtests und den Stand der jeweiligen Datenquelle veröffentlichen.
- Datenschutzinformationen für den konkreten Betrieb, Speicherfristen, Sicherungen und Löschverfahren überprüfen. Keine pauschale DSGVO-Zertifizierung behaupten.
- Sichere Bereitstellung der statischen App, Updateverfahren und Herkunft der Installationspakete festlegen.
- Zugänglichkeit einschließlich Bildschirmleser und großer Schrift sowie verständliche Fehlerfälle prüfen.
- Eine optionale Vertragseinlesung und Kostenrechnung erst mit klar ausgewiesenen Preisbestandteilen erweitern.

Die Erweiterung auf die Stromnetzbetreiber aller neun Bundesländer ist verpflichtender Teil des Gesamtziels. Zusätzliche Zählerhardware und automatische Gerätesteuerung bleiben getrennte Vorhaben. Die lokale Plattformbasis kann früher erprobt werden; das bestätigt noch keine österreichweite Betriebsbereitschaft.
