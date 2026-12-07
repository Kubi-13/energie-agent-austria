# Roadmap

> **Aktueller Stand, 7. Dezember 2026, 0.17.69:** Die in Android 0.17.68 nachgewiesene Wiederherstellungssperre bei legitimem NoBackup-Systemalias ist in 0.17.69 korrigiert und im nativen Rundlauf wiederholt. 0.17.68 stoppte nach sechs von zehn Prüfgruppen; kein Überschreiben beobachtet, Testbereinigung nachgewiesen. Für das neue APK 0.17.69 sind native Basisprüfung (10 Gruppen), Archiv-Rundlauf (10 Gruppen) und leere native Oberfläche (4 Gruppen) im isolierten Emulator bestanden. Zusätzlich bestehen getrennte Belege für Wiederöffnen erfundener nativer Daten nach Prozessende und Emulatorneustart mit neuer PID und unveränderten Ciphertextprüfsummen samt eigener Bereinigung. Physische Geräte-/SAF-Bedienung, echter TLS-/Anbieter-/Jobbetrieb und externer Gegenaudit bleiben gesondert offen. Danach folgen unabhängiger Audit und – erst mit bestätigtem Anbieterprofil – echte Daten. PROD LIVE ist keine Bestätigung der persönlichen Kontoverknüpfung. Account-Gate bleibt geschlossen, `.pilot` ohne INTERNET. [To-do](API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md) · [Prüfung](PRUEFUNG-PILOT-0.17.69.md) · [Support-Kopiertext](WIENER-NETZE-KONTOVERKNUEPFUNG-ANFRAGE.md).
>
> Frühere INACTIVE-/Pausenangaben und Prüfstände bleiben historische Nachweise; sie sind keine aktuelle Statusmeldung oder Fertigfreigabe.

## Historischer Planstand vom 6. Dezember: Android-Pilot in sechs Abnahmen

Stand: **6. Dezember 2026 · Vorbereitung 0.17.51**. Die Anschlussprüfung beginnt mit einer einfachen Trennung von Betreiber/Zählpunkt, Konfiguration, angebotenen Werten und Übermittlung. Zusätzliche Angaben bleiben unbestätigte Sitzungshinweise. Die Application ist nach Nutzerrückmeldung weiterhin INACTIVE beziehungsweise ohne neue Antwort. Der [vollständige Pilotplan](ANDROID-PILOT.md) hält alle sechs Schritte und ihre Nachweise offen: Anschlussfähigkeit → echter geschützter Android-Zugang → eigene reale Historie/Jobs → Fristen → physische Alltagsprüfung → berechtigter kleiner Echtpilot. Eine lokale Beispielprüfung verkürzt dieses Ziel nicht. Die Cloud bleibt getrennt.

## Vorherige Etappe: lokale Freigabe und Messwertqualität 0.17.50

Stand: **6. Dezember 2026 · Vorbereitung 0.17.50**. Die neue Etappe bleibt bei erfundenen Daten, ohne echte Portalzugänge, EDA-Nachrichten oder Cloud-Dienst. Frühere Prüfungen bleiben an ihre Version und Paketprüfsumme gebunden.

1. **Kurzen Freigabeweg üben:** Anschluss prüfen, Zweck und Umfang verstehen, Bestätigung abwarten. Die Beispielübung darf keinen echten Zugang aktivieren. Grundlage für den späteren Anschluss sind die aktuellen CM-Prozesse ab 5. Oktober 2026, nicht ältere Fassungen aus der nationalen Praxis vom Februar.
2. **Qualität und Vollständigkeit trennen:** L1/gemessen, L2/Ersatzwert, L3/vorläufig und unbekannt anzeigen. Unsichere Daten führen nicht zu sicheren Lastspitzen-, Nachtverbrauchs- oder Sparversuchsbehauptungen. Korrekturen der Qualität bleiben auch ohne Änderung der kWh wirksam.
3. **Lokale Wege aufräumen und prüfen:** Den alten Handy-Starter und den nicht freigegebenen privaten Portalstarter aus dem aktuellen Quellpaket zurückziehen. Regressionstests und getrennte Stationsprototypen werden nicht blind gelöscht. Der Standardstart bleibt die lokale Oberfläche.
4. **Gültige Rechte und Fristen vor echtem Betrieb bestätigen:** Messzeitraum, Ende des Datenzugangs und Löschfrist gesondert abbilden. Die bislang implementierten 30 Tage gelten für die Beispielhistorie; verbindliche kürzere Vorgaben haben bei echten Daten Vorrang, auch bei Cache und Wiederherstellung. Der alte QR-Prozess mit Ende 1. Jänner 2027 wird ohne belegten Nachfolger nicht zugesagt.
5. **Betreiber schrittweise anschließen:** Geeignete Marktrolle beziehungsweise direkter API-Zugang, zulässige Anmeldung, Transport, Kosten und Rechte klären; erst dann genehmigten Livepilot planen. Der öffentliche ebUtilities-Katalog liefert keine privaten Messwerte. Haushalte benötigen keine eigene technische Marktpartnerregistrierung für die App.
6. **Weitergabe gesondert abnehmen:** Paketprüfungen, unabhängige Sicherheit, reale Alltagstests, zweites physisches Gerät, Barrierefreiheit, Herausgebersignatur und konkrete Datenschutzinformationen bleiben Freigabeschritte. Die lokale Ausgabe und eine mögliche Cloud-Ausgabe behalten getrennte Kennungen, Speicher, Schlüssel und Datensätze; kein automatischer Upload lokaler Profile.

[Verbindliche Ziele](PROJEKTZIEL.md) · [Fachliche Einordnung und Freigabegrenzen](FREIGABE-UND-QUALITAET.md) · [Plattformstand](PLATTFORMEN.md)

## Historische Reihenfolge ab Arbeitsstand 0.17.46

Die folgenden Angaben dokumentieren den damaligen Stand. „Aktuell“ und „nächster Schritt“ beziehen sich in diesem Abschnitt auf 0.17.46. Die 30-Tage-Angaben betreffen den dort geprüften Beispielumfang; sie erlauben keine längere Speicherung entgegen einer verbindlichen tatsächlichen Frist. Die heutige Reihenfolge steht oben.

**Aktuell 0.17.46:** Die getrennte Android-Beispielhistorie erhält einen eigenen verschlüsselten Sicherungs- und Gerätewechselweg mit ausdrücklicher Bestätigung. Neue Ziele starten pausiert; Zugangsdaten, Jobs, Haushaltsprofil und Fotos werden nicht mitgenommen. 30 Wiener Kalendertage gelten für alle Messwerte, Datenlücken bleiben erhalten. Die Implementierung ist beschrieben; ihre paketgenauen Prüf- und Gerätenachweise werden getrennt geführt. [Historiensicherung und Grenzen](ANDROID-HISTORIENSICHERUNG.md).

**Vorheriger Stand 0.17.45:** Die verschlüsselte Android-Beispielhistorie und tägliche Systemaufgabe sind im isolierten Emulator einschließlich Offline, Prozess- und Gastneustart geprüft. Dieser [Nachweis](PRUEFUNG-HISTORIE-0.17.45.md) bleibt auf 0.17.45 begrenzt. Reale API-Freigaben, ein zweites physisches Ziel, OEM-/Doze-Langzeitbetrieb und Sicherung einer zukünftigen echten API-Historie bleiben offen. Die folgenden älteren Ergänzungen dokumentieren den Verlauf.


**Ergänzung 0.17.44:** Die Android-Abrufkette ist mit erfundenen Daten verbunden. Maximal sieben Haupttage samt Vorwochenreferenzen bleiben flüchtig auswählbar. Der freiwillige getrennte Keystore-/AES-GCM-Testzugangsspeicher ist vorbereitet; echte Geheimnisse werden nicht angenommen. Hintergrunddienst und dauerhafte Messwerthistorie bleiben eigenständige nächste Schritte. Die PROD-Application bleibt laut Nutzer INACTIVE.

Stand: 5. Dezember 2026. Das [verbindliche Ziel einer API-tauglichen Anwendung für viele Haushalte](PROJEKTZIEL.md#weiteres-verbindliches-projektziel-api-taugliche-anwendung-für-viele-haushalte) ergänzt die sechs bestätigten Veröffentlichungsziele. Der [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) nennt messbare Abnahme, vorhandene Nachweise und Grenzen. Die folgende Liste ist die aktuelle Reihenfolge; ältere Versionsabschnitte darunter dokumentieren den Verlauf. Arbeitsstand 0.17.46 erweitert weiterhin nur den Beispielbetrieb und ist keine Echtbetriebsfreigabe.

1. **Vorhandene API-Unterlagen zuordnen – in Arbeit.** Anleitung vom 3. November 2022, Postman-Sammlung und OpenAPI-/RAML-Exporte zu `WN_SMART_METER_API` 1.0 sind jetzt vorhanden. Die Anleitung beschreibt eine private supportgestützte Verknüpfung, Postman `client_credentials`. Der für viele Haushalte genehmigte native Anmeldeweg ohne gemeinsames eingebettetes Secret ist damit noch nicht belegt. Grant-, Header- und Tokenwidersprüche werden nach der [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) geklärt. Abnahme: API-Version, Clienttyp, Leserechte, Ablauf, Erneuerung und Widerruf sind eindeutig dokumentiert; keine Nachricht wird automatisch versandt.
2. **Normalisierung und Alltag mit Beispielen prüfen – begrenzt umgesetzt.** Auf den Koordinator aus 0.17.41 folgen die native Beispielkette, die getrennte dauerhafte Historie und tägliche Android-Aufgabe bis 0.17.45. 0.17.46 ergänzt deren eigene Sicherung. Schemas, Qualität, Lücken, Korrekturen, Zeitumstellung, Wiederholung und verspätete Antworten werden mit erfundenen Werten geprüft. Das ist noch kein echter Transport; die Bedeutung realer Einheiten/OBIS-Antworten und Anbieterlimits bleibt gesondert abzunehmen. Abnahme: keine Vermischung, keine Duplikate oder erfundenen Nullwerte und keine Datenrückkehr nach Widerruf oder Löschung.
3. **Öffentlichen Android-Zugang und sichere Ablagen bauen – geplant.** Erst nach dem genehmigten Anmeldeprofil: individueller Zugang und Bestätigung des einen Zählpunkts; Token und Messwerte getrennt schützen. Private Client-Credentials bleiben getrennt. Abnahme: zwei erfundene Haushalte können weder Werte noch Freigaben tauschen; Kontowechsel, Schlüsselwechsel, Sicherung und Löschung bestehen ihre Fehlerfälle. Serverseitige Infrastruktur kommt nur bei bestätigtem Bedarf und transparenter eigener Freigabe hinzu.
4. **Android-Alltag und kontrollierten Livepilot abnehmen – geplant.** Geeignete Hintergrundarbeit mit Neustart, Akkusparen, Offline-Nachholen, Anbieterlimits und begrenzten Wiederholungen prüfen. Danach ein ausdrücklich vereinbarter genehmigter Livepilot mit einem bestätigten Zählpunkt und Vergleich zum Portal. Abnahme: Datum, Einheiten, Qualität und Lücken stimmen; Ablauf, Widerruf und Kontowechsel stoppen alte Zugänge. Der lokale Agent bleibt freiwillig und benötigt keinen KI-Schlüssel.
5. **Bedienung und Datenverlustschutz abnehmen – teilweise nachgewiesen.** Den Gesamtweg mit älteren Menschen, TalkBack und verschiedenen Geräten prüfen. Zunächst den neuen separaten Historienwechsel zwischen zwei leeren Android-Testzielen abnehmen: Datei/Code, Abbruch, Konflikt, Wiederholung ohne Duplikate, erhaltene Lücken und ausgeschaltete Zielautomatik. Paketbelege müssen genau diesen Stand nennen. Danach Historien- und schon emuliert geprüften Fotosicherungswechsel auf einem zweiten physischen Handy wiederholen; Speicherfehler und Update zusätzlich prüfen. Kein echter Altbestand wird als Testmaterial verwendet.
6. **Öffentliche Pakete und Betreuung freigeben – geplant.** Langfristige Signatur, öffentliche App-ID, Versionsregister, Updatepfad und das gewählte Store-Paket fertigstellen. Anleitung, Datenschutz, freiwillige datensparsame Fehlerberichte und Sicherheitskontakt am endgültigen Paket abnehmen. Erst danach diesen konkreten Umfang weitergeben.

Der erste enge Erprobungsumfang des neuen Ziels ist **Android, Wiener Netze, ein bestätigter Zähler und der optionale lokale Agent**. Alle neun österreichischen Bundesländer und Android, iOS/iPadOS, Windows, macOS und Linux bleiben das Gesamtziel. Eine Berechtigung wird je Haushalt eingerichtet, nicht als gemeinsamer Entwicklerzugang verteilt. Weitere Betreiber werden mit denselben Kriterien angeschlossen. Online-Konto, P2P, Vertrauenspersonen-Hilfe, Gerätekopplung und externe KI bleiben getrennte Erweiterungen und sind keine heimlich aktivierten Datenwege. Die MIT-Lizenz des eigenen Codes ist keine Nutzungsfreigabe der API und keine Datenschutz-Zertifizierung.

### Bereits nachgewiesen und weiter offen

| Nachweis | Belegt | Grenze |
| --- | --- | --- |
| Android 0.17.38, Galaxy S22 | Fotosicherung, bestätigte Wiederherstellung, falscher Code, erneuter Import ohne Duplikat und Öffnen nach Prozessneustart; nur erfundener Inhalt. | Ausgangs- und Zielgerät waren dasselbe physische Handy. |
| Android 0.17.40, frischer isolierter Emulator | Drei Schritte beim Gerätewechsel, ausdrückliche Bestätigung, Fotoübernahme, späterer Abbruch ohne Sitzungsverlust, Kaltstart, Erkennen identischer Fotos sowie neue Sicherung mit unveränderten Bildbytes. | Zweites Gerät war emuliert; kein zweites physisches Handy und kein echter Betreiberabruf. |
| Quellarchive 0.17.38 und 0.17.40 | Paket- und Archivprüfsummen, Freigabeprüfung des 0.17.38-Archivs sowie Gleichheit aller 39 gebündelten Android-App-Dateien mit dem jeweils vorbereiteten Quellinhalt. | Kein Nachweis bitidentischer DEX-Übersetzung und keine öffentliche Herausgeberidentität. 0.17.40 hat 32 dokumentierte Paketprüfungen bestanden. |
| Arbeitsstand 0.17.41 | Neue schrittweise Vorbereitung. | Kein daraus abgeleiteter neuer Geräte-, Store- oder Echtbetriebsnachweis. |
| Arbeitsstand 0.17.42 | Neue API-Planung auf Grundlage der jetzt vorliegenden Unterlagen; Normalisierung und Fake-Transport in Vorbereitung. | Noch keine fertige Android-API-Verbindung, kein neuer Livepilot und kein neuer Gerätenachweis. |
| Android 0.17.45 | Getrennte gespeicherte Beispielhistorie und tägliche Aufgabe im beschriebenen isolierten Emulatorumfang. [Zugeordneter Bericht](PRUEFUNG-HISTORIE-0.17.45.md). | Ausschließlich erfundene Werte; keine physische Langzeit- oder Providerfreigabe. |
| Arbeitsstand 0.17.46 | Implementierter eigener Sicherungsweg der Beispielhistorie, getrennt von Haushalt und Fotos. [Umfang](ANDROID-HISTORIENSICHERUNG.md). | Dessen eigene Tests und Pakete werden getrennt zugeordnet. Frühere Fotosicherungs- und .45-Historiennachweise werden nicht auf die neue Version übertragen. |

Die genauen Berichte und Paketkennungen sind im [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md#vorhandene-nachweise) verlinkt. Frühere Quell-, Browser- und Pakettests bestätigen nur ihren angegebenen Stand.

## Historischer Entwicklungsverlauf

Die folgenden Versionsabschnitte und damaligen nächsten Schritte sind historische Aufzeichnungen. Aktuelle offene Aufgaben werden aus der Liste oben abgeleitet, nicht aus alten Aussagen wie „physisches Handy noch ungeprüft“.

## Android-Haushaltssicherung 0.17.14

Die neue Android-Übersicht unterstützt vollständige Haushaltssicherungen mit Verbrauchstagen, Vertrag, Einstellungen und Anschlussangaben. Sie öffnet ihren eigenen verschlüsselten Speicher erst nach einer bewussten Aktion; Altprofile und frühere Anschlussablagen werden nicht migriert. Browser- und neue Android-Haushalte verwenden dasselbe Sicherungsformat. Der Gerätewechsel ist mit erfundenen Daten simuliert, die Abnahme auf physischen Geräten steht noch aus. [Anleitung](SICHERUNG.md)

## Verschlüsselte Sicherung 0.17.13

Die geführte Offline-Sicherung und bestätigte Wiederherstellung sind im dokumentierten Umfang implementiert: eigenes Tagesprofil im Browser, getrennte bestätigte Anschlussangaben in der installierten Android-App und eine reine Beispielübung in der Windows-Demo. Eine Datei mit Rettungscode ermöglicht die Wiederherstellung mit neuem Passkey; Passkeys und Zugangsschlüssel werden nicht mitgesichert. In diesem älteren Stand 0.17.13 wurde eine vollständige Browser-Haushaltssicherung in der Android-App noch nicht unterstützt. Android-Anschlussangaben können im geöffneten Browser-Tagesprofil übernommen werden, soweit sie zu dessen Zählpunkt passen. [Anleitung und Grenzen](SICHERUNG.md)

Gerätewechsel mit erfundenen Daten und echter Kryptografie wurde zwischen getrennten JavaScript-Kontexten geprüft. Ein zusätzlicher Passkey am bestehenden Profil, physische Android-/iPad-Übertragungen sowie die Bedienabnahme mit älteren Menschen bleiben offen. Die Tests sind keine allgemeine Sicherheits- oder Plattformfreigabe.

## Prüfung 0.17.12

Lokale Angriffs-/Lastsimulationen fanden eine korrigierte Parser-Verlangsamung. Die vorhandene Web-Oberfläche wurde in Chromium und WebKit im Tabletformat geprüft; keine native iPadOS-App oder Gerätefreigabe. [Ergebnisse und offene Nachweise](PRUEFUNG-0.17.12.md).

## Neuer Stand 0.17.11

Lokale Rechnungserkennung mit bestätigungspflichtigen Vorschlägen ist für die lokale Browser-App und Android implementiert. Die separate Anschlussvorbereitung ersetzt keine Leseberechtigung. Echte Android-Kamera-/WebView-/Keystore-Tests und Rechnungsvarianten bleiben offen. [Umfang und Nachtests](RECHNUNGSFOTO.md).

## Verbindungsassistent und nächste Komfortfunktionen

Die [ergänzten Projektziele mit Abnahme](PROJEKTZIEL.md#bequeme-einrichtung-und-nutzung-in-ganz-österreich) sind verbindlicher Teil der weiteren Entwicklung. Stand 0.17.9 ist der erste Schritt umgesetzt. Der Assistent prüft lokal den in der App enthaltenen Funktionsstand. Eine Online-Prüfung beim Betreiber oder ein erfolgreicher echter Abruf wird dadurch nicht nachgewiesen.

- [x] Netzbetreiber wählen, verfügbare App-Datenwege bewusst prüfen und passenden nächsten Schritt erhalten. Auswahl bleibt in der laufenden Ansicht, ohne das Haushaltsprofil zu ändern.
- [x] Betreiber aus allen neun Bundesländern mit nachvollziehbaren Quellen anbieten. Unbekannte und weitere lokale Betreiber berücksichtigen. Keine Behauptung vollständiger österreichweiter Datenabdeckung.
- [ ] Gesamte Einrichtung nach App-Neustart fortsetzen. Bestätigte Rechnungsangaben sind seit 0.17.11 speicherbar; der vollständige Assistentenfortschritt ist noch offen.
- [x] Netzrechnung auf dem Gerät erkennen und gefundene Angaben bestätigen lassen (0.17.11); physische Android-/iPad-Tests bleiben offen.
- [x] Drei Aussagen zum gewählten Tag, zwei ganzen Wochen und einem lokalen Hinweis ergänzen (0.17.10).
- [x] Nachtverbrauchsversuch mit sieben Tagen davor/danach, Datengüteprüfung und ausdrücklichem Start/Beenden ergänzen (0.17.10).
- [ ] Zeitlich begrenzte, widerrufbare Hilfe durch eine Vertrauensperson ermöglichen.
- [ ] Handy/Tablet mit beidseitig bestätigtem QR-Code verschlüsselt koppeln.
- [x] Verschlüsselte Datei mit getrenntem Rettungscode, Vorschau und bestätigter Wiederherstellung im begrenzten Browser-/Android-/Windows-Umfang implementieren (0.17.13); Gerätewechsel zunächst mit erfundenen Daten prüfen.
- [ ] Einen zweiten geeigneten Passkey zu einem bestehenden Profil hinzufügen und Wiederherstellung auf physischen Geräten mit älteren Menschen abnehmen.
- [x] Einfachansicht mit größerer Schrift und zuschaltbarem Verlauf ergänzen (0.17.10).
- [ ] Einfachansicht und Sparversuch mit älteren Menschen auf echten Geräten und mit Bildschirmleser abnehmen; Vorlesen und gezielte Erinnerungen ergänzen.

Für den persönlichen Zugang unterstützt die lokale Browser-Tagesansicht einen freiwilligen Passkey. Für eine spätere Online-Anmeldung mit ID Austria und EUDI-Wallet sind Registrierung, eine getrennte serverseitige Prüfung und ein Verfahren zur sicheren Kontoverknüpfung vorgesehen. [Anmeldung und Voraussetzungen](ANMELDUNG.md)

## Vom Wiener Pilotbetrieb zur App für Haushalte in Österreich

1. **Beispiel ausprobieren.** In den lokalen Windows- und Android-Testfassungen einen erfundenen Vortag abrufen, den Verlauf ansehen und den lokalen Agenten lesen. Auf Wunsch lässt sich ein Zusatzagent mit einem zweiten, mitgelieferten Testschlüssel ausprobieren. Beide Beispielzugänge arbeiten auf dem Gerät.
2. **Die erteilte Wiener Freigabe umsetzen.** Anhand der Unterlagen zur konkreten Freigabe den Anmeldeweg, den Umfang der Leserechte je Zählpunkt, Widerruf, Abruflimits und die Zulässigkeit für verteilte Windows- und Android-Apps klären. Wiener Netze führt eine Kund*innen-API auf. Die erste Pilotversion sollte eine Person durch Betreiberwahl, offizielle Freigabe und Bestätigung ihres Zählpunkts führen. Falls der Anbieter persönliche Leseschlüssel ausstellt, genügt im vorgesehenen Bedienablauf eine einmalige Eingabe. [Wiener Netze](https://www.wienernetze.at/smart-meter-webportal)
3. **Zwei Zugänge getrennt verwalten.** Der lokale Agent funktioniert sofort. Einen externen Agenten kann der Haushalt später freiwillig über seinen Anbieter und dessen eigenen Schlüssel hinzufügen. Vor einer Übertragung Empfänger und Umfang der Tageszusammenfassung anzeigen und die Entscheidung für diesen Abruf einholen. Die beiden Zugänge einzeln entfernen können. Persönliche Schlüssel auf Windows benutzergebunden schützen und unter Android mit einem Schlüssel aus dem Android Keystore verschlüsseln. Ein gemeinsames Entwicklergeheimnis lässt sich in einer öffentlich verteilten App nicht vertraulich halten. [RFC 8252, Abschnitt 8.5](https://www.rfc-editor.org/rfc/rfc8252.html#section-8.5)
4. **In Wien mit Haushalten erproben.** Bei einem bestätigten Zählpunkt einen Vortag im Portal und in der App vergleichen. Auf einem Windows-Rechner und einem Android-Gerät auch verspätete Lieferungen, leere Tage, abgelaufene Freigabe und Löschung prüfen. Für den Alltag danach den täglichen Abruf mit begrenzten Wiederholungen und sichtbarem Datum der letzten erfolgreichen Übernahme ergänzen. Menschen ohne technisches Vorwissen sollen die Einrichtung und das Abschalten beider Zugänge selbstständig schaffen.
5. **Einen zweiten Netzbetreiber anschließen.** Dieselben Abnahmekriterien für einen weiteren Betreiber anwenden. In der Betreiberübersicht pro Netzgebiet ausweisen, wo echte Werte geprüft wurden. Danach weitere Betreiber bis zur Abdeckung aller neun Bundesländer ergänzen. Für ein österreichweites Angebot als registrierter Energiedienstleister ist die Datenfreigabe über EDA mit Zustimmung und Widerruf je Haushalt eine zusätzliche Option. Diese Entscheidung betrifft auch den Betrieb einer eigenen Anbindung und den Umgang mit Haushaltsdaten. [EDA für Energiedienstleister](https://www.eda.at/energiedienstleister)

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

Der Entwicklungsstand 0.17.9 erweitert die anhand eigener Betreiberunterlagen zusammengestellte Auswahl auf Betreiber aus allen neun Bundesländern. Weitere regionale Betreiber können mit ihren eigenen Quellen ergänzt werden. Für jeden künftigen Messwertzugang werden Einrichtung, Umfang und Teststand separat dokumentiert. [Verzeichnis und Quellen](BETREIBERVERZEICHNIS.md)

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

## Historische nächste Schritte aus der Alpha 0.17.1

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

## Abgeschlossener Beispielschritt 0.17.47

Einrichtung und Sicherung wurden verkürzt, Unterbrechungen sowie Fehlversuche geprüft und Speicherunsicherheit sichtbar gemacht. [Anleitung](ANLEITUNG.md) und [versionsgenaue Nachweise](PRUEFUNG-ABLAUF-0.17.47.md). Die nächste Bedienabnahme erfolgt mit älteren Testpersonen und physischen Android-Geräten einschließlich TalkBack, großer Schrift und Hersteller-Energiesparen. Ein echter API-Pilot und öffentlicher Updatepfad bleiben getrennte Etappen.
