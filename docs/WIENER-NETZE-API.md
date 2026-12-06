# Wiener-Netze-API für die private Vortagsanalyse

## Aktueller nächster Schritt · 5. Dezember 2026

**Ergänzung 0.17.43:** Der Android-Beispielanschluss hat jetzt einen eigenen nativen Sitzungskern und einen geführten Assistenten. Er verarbeitet nur erfundene Zählpunkte und Tage; eine echte Provideranmeldung oder Schlüsselablage wird nicht angeboten. [Android-Einrichtung und Testgrenzen](ANDROID-WIENER-NETZE.md). Der nachstehende .42-Nachweis bleibt als vorheriger Python-Schritt erhalten.

**Arbeitsstand 0.17.42:** Die Unterlagen zu `WN_SMART_METER_API` Version 1.0 liegen inzwischen vor: OpenAPI, Swagger, RAML, eine Postman-Sammlung, die Anleitung vom 3. November 2022 und eine leere Support-Anfragevorlage. Die Originaldateien und ihre Beispielinhalte sind nicht Teil unseres MIT-Quellarchivs. Die drei Exporte widersprechen sich teilweise beim OAuth-Verfahren, den Headern und einem zusätzlichen GET-Body. Das Postman-Beispiel zeigt `client_credentials` am Token-Endpunkt von `log.wien`, danach Bearer-Token und `x-Gateway-APIKey` für den Messdatenzugang. Dies ersetzt keinen echten Abruf oder die Freigabe für weitere Haushalte.

Der bisherige Python-Anschluss liest jetzt das dokumentierte Stammdatenfeld **zaehlpunktnummer** und weiterhin den bisherigen Alias **zaehlpunkt**. Sind beide vorhanden, müssen beide gültig und identisch sein. Unterstützt werden Einzelobjekte, Listen sowie ein Wrapper mit genau dem Feld `$rootArray` und einer Liste. Der Wrapper ist eine begrenzte Kompatibilitätsoption für die Exportdarstellung, kein nachgewiesenes Serverformat. Duplikate, Mengenüberschreitungen und widersprüchliche Hüllen werden abgewiesen. Zurückgegeben werden nur Kennung und maskiertes Label; Adress- und Gerätedaten werden nicht übernommen. Das separate Messwertmodell behält `zaehlpunkt`.

Die Anleitung beschreibt einen persönlichen Weg: Application für **PROD / WN_SMART_METER_API 1.0** erstellen oder eine vorhandene verwenden, anschließend die Verknüpfung mit dem Smart-Meter-Konto beim offiziellen Support anfordern. Die leere Vorlage fragt nach Application-ID, Application-Name und der Portal-E-Mail-Adresse. Nach Bestätigung beschreibt die ältere Anleitung den Abruf von Client-ID und Client-Secret im Smart-Meter-Businessportal unter **Anlagendaten → Vertragsverbindung hinzufügen/entfernen → API**. Aktuelle Menüs und Freigabeumfang müssen bestätigt werden. Es wurde keine Nachricht versandt.

Ein gemeinsames Client-Secret wird nicht in eine veröffentlichte App eingebaut. Ein für öffentliche native Clients zugelassener Anmeldeweg mit PKCE ist bislang nicht belegt. Persönlicher Testzugang und Zulässigkeit für viele Haushalte bleiben getrennte Etappen. Die [aktuelle Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) und der [verbindliche Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) nennen die offenen Abnahmen. Die native Android-App hat weiterhin keine INTERNET-Berechtigung und ruft keine echten Werte ab.

Der [lokale Nachweis für 0.17.42](PRUEFUNG-WIENER-NETZE-0.17.42.md) beschreibt den vollständig künstlichen Abruf bis zur Auswertung durch den lokalen Agenten. Die tägliche Ablaufsteuerung wird weiterhin getrennt [mit Beispieldaten vorbereitet](TAEGLICHER-ABRUF.md).

## Historischer Python-Einrichtungsstand

Der folgende Abschnitt beschreibt den älteren experimentellen Zugang. Er ist keine aktuelle technische Spezifikation und keine Freigabe für echte Haushaltsdaten. Für aktuelle Speichergrenzen gelten [PRIVACY.md](../PRIVACY.md) und die neueren Sicherheitsunterlagen; insbesondere ist die nachfolgend erwähnte unverschlüsselte Browserablage kein freigegebener Pilotweg.

Stand: 3. Dezember 2026 · Version 0.17.0 (Alpha)

Diese Anleitung betrifft den experimentellen API-Zugang innerhalb der lokalen App. **Start-API.cmd** beziehungsweise `python -B start.py --wienernetze --port 8846 --open` aktiviert das nötige Python-Backend und öffnet zunächst dieselbe Übersicht wie **Start.cmd**. Erst unter **Daten & Verbindung** wird die API-Einrichtung bewusst geöffnet. Der normale Start mit `--local` enthält kein aktives API-Backend. Ein vorhandener Portalzugang oder ein Klick auf den Portal-Link erteilt dieser App keine Leseberechtigung.

Diese Einrichtung gilt für das Python-Backend. Im lokalen Entwicklungsstand für Windows und Android lässt sich der Vortagsabruf bis zu den Agentenhinweisen mit Beispieldaten ausprobieren. Der optionale simulierte Zusatzagent nutzt einen zweiten Testschlüssel. Der Portal-Link auf Android öffnet den externen Browser. [Plattformadapter](NETZBETREIBER-ADAPTER.md)

## Portalzugang und API-Zugang sind zwei Schritte

Wenn du deine Werte bereits im Smart-Meter-Webportal lesen kannst, funktioniert der persönliche Portalzugang. Daraus folgt noch keine Freigabe für automatische Programmabfragen. Wiener Netze verlinken auf ihrer eigenen Webseite eine **Kund*innen-API** zum Entwicklerportal der Wiener Stadtwerke. [Offizielle Portalbeschreibung](https://www.wienernetze.at/smart-meter-webportal)

Unsere App ist für eine gesondert genehmigte Anwendung mit **Client-ID**, **Client-Secret** und **API-Key** vorbereitet. Das normale Portalpasswort und der Kundenschnittstellenschlüssel des Zählers gehören nicht in diese Felder. Für diesen Projektstand liegen keine echten API-Zugangsdaten vor; ein erfolgreicher Live-Abruf ist daher noch nicht nachgewiesen.

Für das Projekt wurde eine erteilte Freigabe gemeldet. Zur technischen Umsetzung gehören die Dokumentation der freigegebenen API-Version, die zulässige Anmeldeart für verteilte Apps und der Umfang der Freigabe je Haushalt. Für die Prüfung dieser Angaben reichen Unterlagen ohne Zugangsdaten. [API-Entwicklerportal](https://api-portal.wienerstadtwerke.at/)

## Datenfreigabe an berechtigte Dritte

Eine weitere offizielle Anleitung von 2024 beschreibt Anfragen anderer Marktteilnehmer, etwa Energieberater: Kund*innen können sie im Portal unter **Zustimmungen → Datenfreigaben** annehmen, ablehnen und später beenden. Für historische Lastprofildaten muss das Viertelstundenintervall aktiviert sein. [Wiener-Netze-Anleitung, Seiten 4–6](https://www.wienernetze.at/o/document/sm_anleitung_datenfreigabe_energiegemeinschaften_kompakt_v3)

Das ist ein Ansatz für eine einfachere Kundenfreigabe, aber kein belegter Zugang für diese App. Offen bleiben die Zulassung des Empfängers, die technische Übertragung und die Möglichkeit einer rein lokalen Android-Lösung. Die Anleitung dokumentiert weder eine native OAuth-Anmeldung noch einen Abruf-Endpunkt. Die App erzeugt deshalb keine solche Anfrage und zeigt diesen Weg nicht als verfügbare Verbindung an.

## Einmalige Vorbereitung mit einer helfenden Person

1. Öffne das [API-Entwicklerportal der Wiener Stadtwerke](https://api-portal.wienerstadtwerke.at/) und prüfe dort die aktuelle Registrierung und Dokumentation.
2. Kläre zuerst im dort vorgesehenen Supportverfahren, welche Smart-Meter-API für deinen privaten Anwendungsfall verfügbar ist. `WN_SMART_METER_API` ist die Bezeichnung aus unserem bisherigen Integrationsstand, kein aktuell öffentlich bestätigter Katalogtreffer.
3. Für eine verfügbare API beschreibt die offizielle FAQ den Antrag über **API-Gallery → API → Schloss-Symbol**, mit Auswahl der Stage sowie Name und Beschreibung der Anwendung. Der fachliche Ansprechpartner genehmigt oder lehnt den Antrag ab. Warte auf die Freigabe.
4. Kläre, wie die genehmigte Anwendung mit deinem eigenen Smart-Meter-Portalzugang und deinen Zählpunkten verknüpft wird.
5. Übernimm erst nach bestätigtem Verfahren die für diese Anwendung ausgestellten Zugangsdaten in die lokale App. Teile sie nicht öffentlich.

Das in der Entwicklerportal-FAQ beschriebene Single Sign-on ist für Mitarbeiter*innen der Wiener Stadtwerke vorgesehen. Es belegt keine Anmeldung einer privaten Drittanbieter-App über das normale Smart-Meter-Kundenkonto. [Offizielle API-FAQ](https://api-portal.wienerstadtwerke.at/portal/pages/faq)

Die detaillierte Zuordnung „API-Key in der genehmigten Anwendung, Client-ID und Client-Secret nach Kontoverknüpfung in den Businessportal-Einstellungen“ ist in der [Einrichtungsbeschreibung eines unabhängigen API-Client-Projekts](https://github.com/tschoerk/Wiener-Netze-Smart-Meter-API#first-steps) beschrieben. Sie ist keine verbindliche Anleitung des Betreibers. Bezeichnungen, Verfügbarkeit und Freigabeweg müssen mit den aktuellen Angaben des Entwicklerportals abgeglichen werden. Eine feste Bearbeitungszeit oder Freigabe für jede private Anwendung wird hier nicht zugesagt.

Die App beantragt nichts im Namen der Nutzer und umgeht keine Freigabe. Bis zur Genehmigung bleibt **Mit Beispiel ausprobieren** nutzbar. Es ist nicht erforderlich, CSV-Dateien zu erstellen.

Ein persönlich genehmigter API-Zugang ist kein Nachweis, dass derselbe Schlüssel in einer veröffentlichten App für beliebig viele Haushalte verwendet werden darf. Die Freigabe einer verteilten Open-Source-App muss gesondert geklärt werden; ein gemeinsames Geheimnis wird nicht in APK oder Quellcode eingebaut.

## In der App einrichten und auswerten

1. Das bisherige lokale Startfenster mit **Strg+C** beenden. Dann **Start-API.cmd** öffnen. Auf macOS/Linux kann eine helfende Person `python3 -B start.py --wienernetze --port 8846 --open` verwenden. Beide Starts nutzen dieselbe App-Adresse; damit bleibt die freiwillige Browserhistorie erhalten. Ein früherer Test auf Port 8845 hat einen eigenen Speicherbereich.
2. **Daten & Verbindung → Für die Einrichtung: experimenteller API-Zugang → Experimentellen API-Zugang öffnen** wählen. Das prüft bei laufendem Backend bewusst eine eventuell vorhandene lokale Sitzung. Der reine Start der Übersicht tut das nicht.
3. Die drei genehmigten Zugangsdaten eintragen und **Zugang prüfen** wählen. Falls nötig den eigenen Zählpunkt auswählen und **Diesen Zählpunkt verwenden** bestätigen. Ein vorhandener Tag und der folgende Vortagsabruf werden nur nach Daten- und Zählpunktprüfung übernommen.
4. **Zur Übersicht** wählen. Tageswerte erscheinen in der lokalen Historie, im Diagramm, in der begrenzten Energiepreisschätzung und beim eingeschalteten lokalen Agenten.
5. Für neue Daten **Vortag aktualisieren** wählen. Die Übersicht zeigt den letzten Abruf, den tatsächlich vorhandenen Messtag und gegebenenfalls den frühesten nächsten Abruf. Es gibt dort keine automatische Hintergrundabfrage. Solange die technische API-Ansicht sichtbar geöffnet bleibt, behält sie ihre regelmäßige Aktualisierung bei.

Ein anderer Zählpunkt wird nicht mit einer vorhandenen Historie vermischt. Eine leere Antwort erzeugt keinen erfundenen Nullverbrauch. Wird die API-Sitzung ungültig, bleiben bereits lokal gespeicherte Tage innerhalb ihrer Speicherfrist verfügbar. Nach dem Neuladen wird eine frühere Sitzung nicht automatisch geprüft; dafür die Einrichtung erneut bewusst öffnen. Nach Serverneustart oder Sitzungsablauf ist die Eingabe des API-Zugangs erneut nötig. Der Entwicklerlink `/day.html?view=api` öffnet die technische Ansicht unmittelbar und ist nicht der normale Startpfad.

## Was „Vortag“ bedeutet

Wiener Netze beschreiben beim Viertelstunden-Opt-in eine Messung und Speicherung alle 15 Minuten sowie eine tägliche Übertragung. Die Werte werden am Folgetag im Portal angezeigt. Das Messintervall ist also kürzer als der Übertragungsrhythmus. [Offizielle Smart-Meter-Information](https://www.wienernetze.at/smart-meter)

Für die App folgt daraus: Internet ist für neue API-Daten notwendig; eine garantierte Bereitstellung genau nach 24 Stunden gibt es hier nicht. Fehlen Daten, wartet die App oder kennzeichnet den Tag als unvollständig. Die Anzeige verwendet Wiener Ortszeit und berücksichtigt 23-, 24- und 25-Stunden-Tage. Ein fehlender Wert wird nicht als null ergänzt. Die App zeigt keine Live-Leistung und benötigt kein zusätzliches Gerät am Zähler.

## Technischer Teststand

Der Adapter in `wienernetze.py` wurde eigenständig mit der Python-Standardbibliothek geschrieben. Öffentlich erkennbare Protokollinformationen wurden als Integrationsgrundlage verwendet; fremder Clientcode ist keine Laufzeitabhängigkeit. Protokollkompatibilität und Anbieterfreigabe sind getrennte Fragen.

**Voraussetzung für einen echten Test:** eine ausdrückliche Freigabe für den konkreten privaten Anwendungsfall und dazu passende offizielle Schnittstellenunterlagen. Noch benötigt werden:

| Benötigter Beleg | Gegenwärtige Annahme des Adapters |
| --- | --- |
| API-Version/OpenAPI-Datei und Anmeldeschema | `client_credentials` am logwien-Token-Endpunkt plus `x-Gateway-APIKey`; API-Pfad `WN_SMART_METER_API/1.0`. |
| Dokumentierte Zählpunktzuordnung und Listenantwort einschließlich Pagination | `zaehlpunkte?resultType=ALL` liefert die berechtigten Zählpunkte. |
| Messwertschema mit Beispielen für vollständige, fehlende und berichtigte Werte | `QUARTER_HOUR`, `zeitVon`/`zeitBis`, Wh/kWh, Bezugsregister `1-1:1.9.0` oder `1-0:1.9.0`, Qualität `VAL`. |
| Bedeutung der Datumsgrenzen, Zeitzone und Zeitumstellung | Angrenzende Tage werden mit angefragt; gespeichert wird nur der Wiener Vortag. |
| API-Bereitstellungszeiten, Abrufquoten und Verhalten bei Limits | Die eigene Stundensperre ist eine Produktbegrenzung, keine bestätigte Anbieterquote. |
| Freigabe für private beziehungsweise verteilte mobile Nutzung | Eine Freigabe für eine einzelne Anwendung wird nicht auf andere Haushalte übertragen. |

Für eine einfache Android-Anmeldung ist zusätzlich konkret zu fragen: Unterstützt diese API **öffentliche native Clients mit Authorization Code und PKCE**, registrierter Rücksprungadresse, reinen Messdaten-Leserechten, Kundenfreigabe sowie Erneuerung und Widerruf von Tokens? Eine solche delegierte Anmeldung ist in den bisher geprüften offiziellen öffentlichen Quellen nicht dokumentiert. Die allgemeine Verknüpfung teilnehmender Dienste bei [logwien](https://www.wienernetze.at/logwien) ersetzt diesen Beleg nicht. Der bestehende Adapter implementiert diesen Ablauf nicht. Für native OAuth-Anmeldungen beschreibt [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html) den externen Browser und PKCE; ein gemeinsam mit der App ausgeliefertes Secret gilt nicht als vertraulich.

Künstliche Antworten in automatisierten Tests können diese Anbieterprüfung nicht ersetzen. Bei unbekannten oder unbrauchbaren Daten muss die Anwendung einen erklärten Fehler zeigen, statt daraus scheinbar richtige Verbrauchswerte zu berechnen.

## Datenhaltung und Anbieterbedingungen

Der Python-API-Prozess hält Zugangsdaten, Zugriffstoken, Zählpunktliste und zuletzt geladenen Tag nur im Arbeitsspeicher. Die Zugangsdaten werden bei der bewussten Eingabe aus dem Browser dorthin übertragen, aber weder im lokalen Datenmodell noch in dessen Export gespeichert. Nach Verbindungsende, Sitzungsablauf oder Serverneustart müssen sie erneut eingegeben werden. Die lokale API-Sitzung endet spätestens nach 30 Tagen ohne Verlängerung durch Nutzung.

Geprüfte Tageswerte können seit 0.13 zusätzlich in die lokale Browserhistorie übernommen werden. Ohne Speicherwahl bleibt diese im RAM; **Auf diesem Gerät merken** erlaubt eine unverschlüsselte Speicherung im Browserprofil. Messwerte sind auf 30 Tage begrenzt, Vertragsangaben und Einstellungen bleiben bis zur eigenen Änderung oder Löschung. Die App übernimmt jeweils den Vortag in Wien. Die Provider-Abfrage umfasst zur sicheren Abdeckung der Tagesgrenzen auch angrenzende Datumsgrenzen; zusätzliche Randintervalle werden nach der Prüfung verworfen.

Die bestätigte Löschaktion entfernt lokale Historie, Vertrag und Einstellungen und beendet eine im aktuellen App-Lauf bekannte API-Sitzung. Nach einem Neuladen noch nicht geprüfte frühere Serversitzungen sind nicht pauschal eingeschlossen. Scheitert der Serverkontakt oder die Browserlöschung, wird keine vollständige Löschung bestätigt; einzelne Schritte können bereits erfolgt sein. Dann die Löschung wiederholen und bei unerreichbarem Server zusätzlich das lokale Startfenster beenden. Der Serverneustart allein löscht keine Browserhistorie. Konto, API-Freigabe und Messwerte beim Anbieter sowie heruntergeladene Sicherungen bleiben eigene Datenorte. [Speicherorte und Grenzen](../PRIVACY.md)

Die öffentlichen [Nutzungsbedingungen des API-Portals](https://api-portal.wienerstadtwerke.at/portal/pages/terms) wurden bei der Browserprüfung gelesen. Für die Planung relevant, hier zusammengefasst:

- Zugangsdaten und Tokens sind dem jeweiligen Nutzer vorbehalten; eine Weitergabe benötigt ausdrückliche Zustimmung.
- Inhalte dürfen nur im für die Funktion nötigen Umfang und Zeitraum gespeichert werden. Gespeicherte Inhalte sind mindestens alle 30 Tage zu löschen; bei Widerruf oder Beendigung sind sämtliche Kopien sofort zu löschen.
- Zugriffs- und Nutzungsrechte dürfen ohne vorherige Zustimmung nicht unterlizenziert werden.

Vor echtem Betrieb ist deshalb zu klären, wie die konkrete API einen Widerruf mitteilt und wie lokale Offlinekopien sowie exportierte Sicherungen behandelt werden müssen. Die bestehende 30-Tage-Grenze und lokale Löschfunktion belegen noch keine vollständige Umsetzung dieser Anforderungen. Maßgeblich bleiben die für die konkrete Freigabe geltenden Bedingungen; diese Zusammenfassung ist keine Rechtssicherheits- oder DSGVO-Zusage.

Die [FAQ des API-Portals](https://api-portal.wienerstadtwerke.at/portal/pages/faq), die freigegebene API-Dokumentation und die Mitteilung des Anbieters bleiben für die tatsächliche Einrichtung maßgeblich. Die MIT-Lizenz dieses Projekts betrifft den eigenen Softwarecode, nicht die API-Freigabe oder die personenbezogenen Messdaten.

## Quellen und offene Verifikation

| Quelle | Wofür sie verwendet wird |
| --- | --- |
| [Wiener Netze: Smart Meter](https://www.wienernetze.at/smart-meter) | Viertelstunden-Erfassung, tägliche Übertragung, Folgetagsanzeige. |
| [Wiener Netze: Smart-Meter-Webportal](https://www.wienernetze.at/smart-meter-webportal) | Offizieller Verweis auf Kund*innen-API und Portalzugang. |
| [Wiener Stadtwerke: Entwicklerportal](https://api-portal.wienerstadtwerke.at/) | Zuständiger Zugang für Anwendung und API-Dokumentation; konkrete Freigabe noch ausstehend. |
| [Wiener Stadtwerke: API-FAQ](https://api-portal.wienerstadtwerke.at/portal/pages/faq) | Öffentlich gelesener Antragsweg mit fachlicher Genehmigung; Mitarbeiter-SSO ist kein privater App-Login. |
| [Wiener Stadtwerke: API-Nutzungsbedingungen](https://api-portal.wienerstadtwerke.at/portal/pages/terms) | Öffentlich gelesene Vorgaben zu Zugangsdaten, Speicherung, Löschung und Nutzungsrechten; konkrete Freigabe weiter zu prüfen. |
| [Unabhängiger API-Client](https://github.com/tschoerk/Wiener-Netze-Smart-Meter-API) | Nachvollziehbare öffentliche Integrationshinweise; keine Zusage des Betreibers. |

Die vorhandene native Android-Test-App kann den fachlichen Quellenadapter später aufnehmen, sobald Zugang und Verfahren belegt sind. Provideranmeldung, Speicherung von API-Zugangsdaten und zuverlässige Hintergrundabfragen gehören zu einem gesonderten, noch nicht implementierten Schritt.
