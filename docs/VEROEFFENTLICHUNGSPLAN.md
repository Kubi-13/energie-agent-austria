# Schritt für Schritt zur Veröffentlichung

Stand: 5. Dezember 2026. **Arbeitsstand 0.17.45, lokal geprüft.** Letzter nachgewiesener Android-Paket- und Emulatorstand: **0.17.45-test** mit verschlüsselter Beispielhistorie und täglicher Systemaufgabe. Auf dem physischen Galaxy S22 ist der hier beschriebene Fotosicherungsnachweis dem Paket **0.17.38-test** zugeordnet. Die Nachweise werden nicht auf einen späteren Arbeitsstand übertragen.

Der Nutzer hat die sechs nachstehenden Punkte als weiteres verbindliches Projektziel bestätigt und die schrittweise Weiterarbeit beauftragt. Sie ergänzen das [Gesamtziel](PROJEKTZIEL.md), ohne dessen österreichweite oder plattformübergreifende Abdeckung zu verkleinern.

Zusätzlich ist die **API-taugliche Anwendung für viele österreichische Haushalte** verbindliches Ziel: individuelle Berechtigungen für jeweils einen bestätigten Zähler, Beginn mit Android und Wiener Netze, freiwilliger lokaler Agent. Der folgende Etappenplan konkretisiert den Weg von den jetzt vorhandenen Unterlagen über Simulation und genehmigten Pilot bis zur öffentlichen Weitergabe. Alle neun Bundesländer und die wichtigen Betriebssysteme bleiben das Gesamtziel.

## Etappen für eine API-taugliche Anwendung mit vielen Haushalten

### Ausgangspunkt der Unterlagen

Seit dem 5. Dezember 2026 liegen die Anleitung vom **3. November 2022**, eine Postman-Sammlung und OpenAPI-/RAML-Exporte zu **`WN_SMART_METER_API` 1.0** vor. Die Anleitung beschreibt auf Seite 8 eine supportgestützte private Verknüpfung und getrennte Client-ID/Client-Secret. Postman zeigt einen Tokenabruf mit `client_credentials` sowie Bearer und `x-Gateway-APIKey` beim Messwertabruf. Auf Seite 10 nennt die Anleitung Datumsangaben `YYYY-MM-DD`, `QUARTER_HOUR`, `DAY`, `METER_READ` sowie `VAL` und `EST` als tatsächliche beziehungsweise geschätzte/berechnete Werte.

Diese Belege haben unterschiedliche Aussagekraft. Die Exporte widersprechen sich bei den angebotenen OAuth-Grants, der Kombination von Sicherheitsverfahren, Headern und der Übergabe eines zusätzlichen Tokens. Die Anleitung ist datiert; die Postman-Sammlung belegt einen beschriebenen privaten Ablauf, keinen genehmigten öffentlichen Android-Client und keinen hier durchgeführten echten Abruf. PKCE und ein Betrieb ohne gemeinsam ausgeliefertes Secret sind für die öffentliche native App noch nicht bestätigt. Offene Widersprüche werden nicht durch Vermutungen im Code ersetzt. [Einordnung der Unterlagen](WIENER-NETZE-API.md) · [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md)

| Etappe | Prüffähiges Ergebnis und Abnahme | Stand am 5. Dezember 2026 |
| --- | --- | --- |
| **API-1 · Genehmigtes Anmeldeprofil** | Für die benannte API-Version sind Clienttyp, erlaubtes Verfahren, Tokenübergabe, Client-Authentifizierung, minimale Leserechte, Ablauf, Erneuerung und Widerruf schriftlich zugeordnet. Wenn Authorization Code mit PKCE vorgesehen ist, sind Redirect-URI und konkrete Unterstützung bestätigt. APK und Quellarchiv enthalten kein gemeinsames vertrauliches Secret. Der private Client-Credentials-Ablauf bleibt davon getrennt. | Private Verknüpfung beschrieben; Unterlagen vorhanden. Öffentliches natives Profil und Exportwidersprüche offen. |
| **API-2 · Ein Haushalt, ein bestätigter Zähler** | Zwei erfundene Haushalte A und B besitzen getrennte Berechtigungen. Die Testmatrix weist fremden Zählpunkt, vertauschtes Token, abgebrochene Freigabe und Kontowechsel ab. Ein Wechsel beendet alte Jobs und verhindert Übernahmen aus dem vorherigen Haushalt. Nutzer sehen Umfang und Ende ihrer Freigabe und können sie widerrufen. | Gemeinsame Zählpunkt- und Quellenprüfung vorhanden. Neuer öffentlicher Anmelde- und Kontowechselablauf geplant. |
| **API-3 · Normalisierung der Messwerte** | Begrenzte Schemas prüfen Antwortgröße, Zählpunkt, Zeitstempel, Einheit, OBIS-Register und Qualität. Fixtures bestehen für Wiener Tage mit 92/96/100 Viertelstunden, unsortierte oder doppelte Zeilen, fehlende Werte, `VAL`, `EST`, ungültige Einheiten und falsche Register. Korrekturen ersetzen ihren vorherigen Stand ohne Verbrauch zu verdoppeln. `DAY` und `METER_READ` werden nicht als Viertelstunden übernommen. UTC-Offset, Datumsgrenzen und noch unbestätigte Bedeutungen werden vor Echtbetrieb geklärt. | Feldzuordnung korrigiert und synthetischer Service-/Agentenweg in 0.17.42 geprüft. Anbietersemantik und Korrekturen weiterhin offen; kein Live-Nachweis. |
| **API-4 · Geschützte Ablagen und Lebenszyklus** | Token und Zugangsschlüssel liegen getrennt von Messwerten, Verträgen und Fotos. Wiederherstellung exportiert keine Zugangsdaten und fordert bei Bedarf eine neue Freigabe. Tests prüfen Schlüsselwechsel, Token-Erneuerung, Kontowechsel, Löschung und unterbrochene Schreibvorgänge; Teilfehler bleiben sichtbar. Fotos und Metadaten werden nur nach Bestätigung übernommen. | Lokale verschlüsselte Android-Ablage und Sicherung im vorhandenen Umfang implementiert und begrenzt geprüft. Echte Tokenablage, Rotation und Kontolebenszyklus offen. |
| **API-5 · Android-Transport und Alltag** | Ein für Android geeigneter Ausführungsweg wird mit Neustart, Prozessende, Akkusparen, Offlinezeit, begrenztem Nachholen und erneuter Freigabe geprüft. Anfragen und Wiederholungen sind gezählt und beachten bestätigte Anbieterlimits. Es gibt keine parallele Abfrageflut; Timeout, Abbruch, Löschung und Widerruf verhindern verspätete Übernahmen. Akku- und Langzeittest haben einen dokumentierten Ablauf und messbare Ergebnisse. | Flüchtiger Beispielkoordinator aus 0.17.41 vorhanden. Echter Transport, dauerhafte Abrufstände und Betriebssystem-Hintergrundarbeit offen. |
| **API-6 · Fake-Transport vor Livepilot** | Zuerst bestehen die Haushalts-, Daten- und Fehlerfälle ohne Netzwerk und ohne echte Schlüssel. Danach wird genau ein genehmigter echter Pilot ausdrücklich vereinbart. Dessen Bericht benennt Paket, API-Version, bestätigten Zählpunktumfang sowie Übereinstimmung von Datum, Einheiten, Qualitätsmerkmalen und Summen mit dem Portal. Ablauf, Widerruf und Wiederanmeldung werden getrennt geprüft. | Künstliche Prüfungen bestehen im jeweils angegebenen Modulumfang. Kein neuer echter Betreiberabruf oder Livepilot erfolgt. |
| **API-7 · Verteilung an viele Haushalte** | Jede Installation erhält ausschließlich die für ihren Haushalt erlaubte Berechtigung. Es gibt keinen gemeinsam verteilten Entwicklerschlüssel. Vor der Lastsimulation werden die Zahl erfundener Haushalte, paralleler Abrufe und die erlaubten Anfragen je Haushalt festgelegt; der Bericht weist die eingehaltenen Grenzen und voneinander unabhängige Fehler nach. Falls das genehmigte Verfahren eine serverseitige Komponente benötigt, werden deren Betreiber, Datenfluss, Speicherfristen, Schutz, Kapazitätsgrenzen und Ausfallverhalten vorab transparent freigegeben. Ohne diese Entscheidung wird keine Projektcloud eingeführt. | Architekturziel. Eine private Freigabe oder erfolgreiche Simulation ist keine Freigabe für beliebig viele Haushalte. |
| **API-8 · Bedienung und öffentliche Freigabe** | Ältere Testpersonen durchlaufen den Gesamtweg auf physischen Geräten mit TalkBack und großer Schrift. Ein zweites physisches Handy prüft Sicherung, Wiederherstellung und Updates. Das signierte öffentliche Paket besitzt eindeutige Version und App-ID; Anleitung, Datenschutz, freiwillige datensparsame Fehlerberichte, Sicherheitskontakt und Updateweg passen genau dazu. Offene schwere Fehler verhindern die Freigabe des betroffenen Umfangs. | Begrenzte .38-Handy- und .40-Emulatornachweise vorhanden. Gesamtabnahme, öffentliche Signierung, Betreuung und breite Weitergabe offen. |

Eine Etappe ist erst mit ihrem überprüfbaren Ergebnis abgeschlossen. **Vorbereitung → Simulation → genehmigter Pilot → öffentliche Weitergabe** sind getrennte Freigabestufen. Jede nennt Paketstand, Plattform, Datenweg, offene Punkte und Beleg. Eine erfüllte Pilotbedingung schaltet nicht automatisch andere Betreiber, Plattformen oder externe KI frei. Die MIT-Lizenz des eigenen Codes ersetzt weder API-Nutzungsrechte noch die Datenschutzprüfung des tatsächlichen Angebots.

## Was zuerst veröffentlicht werden soll

Der erste klar begrenzte Erprobungsumfang ist: **Android, ein bestätigter eigener Zähler, Wiener Netze und ein freiwilliger lokaler Agent.** Ein Haushalt soll den folgenden Weg ohne Entwicklerwissen bewältigen:

**Installieren → Rechnung scannen → Anschluss bestätigen → Datenzugang freigeben → Verbrauch ansehen → Agent bei Bedarf einschalten → sichern und wiederherstellen.**

Ein Rechnungsscan erkennt Anschlussangaben; er verbindet keinen Zähler. Die Verbindung ist erst eingerichtet, wenn ein zugelassener Datenweg nach der Freigabe echte Werte des bestätigten Zählpunkts liefert. Dieser Teil ist in der Android-Test-App noch nicht vorhanden. Bis dahin bleiben Beispiele, lokale Vorbereitung und Gerätewechsel ausdrücklich als solche nutzbar.

Das Ziel sind Daten unter Kontrolle des Haushalts, verständliche Entscheidungen und regelmäßige Wartung. Eine fehlerfreie oder absolut sichere Anwendung wird nicht versprochen. Eine MIT-Lizenz, Verschlüsselung oder bestandene Simulation ist keine allgemeine Sicherheitsfreigabe.

## Die sechs bestätigten Ziele und ihre Abnahme

### 1. Echte Verbindung

Wiener Netze soll vollständig auf Android angeschlossen werden. Dazu gehören die zulässige Freigabe, die Auswahl eines Zählpunkts, ein geschützter Zugang und echte Verbrauchswerte bis zur lokalen Auswertung.

**Erledigt:** Gemeinsames Messwertmodell, eine getrennte Lesegrenze und Prüfung künstlicher Antworten. Betreiberwahl und Rechnungserkennung bereiten den Anschluss vor.

**Offen:** Betreibertransport und offizielle Anmeldung auf Android. Die Kund*innen-API ist offiziell verlinkt und die oben genannten technischen Unterlagen liegen jetzt vor. Sie beschreiben einen privaten Client-Credentials-Weg; das genehmigte Profil für eine öffentlich verteilte native App ohne gemeinsames eingebettetes Secret ist noch nicht belegt. Exportwidersprüche sowie aktuelle Regeln zu Token, Zeitgrenzen und Limits bleiben zu klären. Es wird nicht behauptet, die API existiere nicht.

**Abnahme:** Die freigegebene API-Version und der erlaubte Anmeldeweg sind belegt. Ein Haushalt bestätigt seinen eigenen Zählpunkt. Ein berechtigter echter Vortag wird hinsichtlich Datum, Zeitumstellung, Einheiten, Qualität und Lücken mit dem Portal verglichen. Widerruf und Ablauf beenden den Zugang. Keine Tarifänderung oder Gerätesteuerung wird ausgelöst.

Nächste Voraussetzung: Die vorhandenen Unterlagen nach der [Wiener-Netze-Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) zuordnen und die offenen Punkte des öffentlichen Anmeldeprofils bestätigen lassen. Passwörter, Client-Secrets und API-Schlüssel werden nicht im Chat angefordert oder in das Repository aufgenommen. Eine Anfrage wird vorbereitet, aber ohne ausdrücklichen Sendeauftrag nicht versandt.

### 2. Alltag ohne Nacharbeit

Der Haushalt soll nicht jeden Tag technische Schritte wiederholen müssen. Fehlendes Internet, verspätete Werte und eine abgelaufene Freigabe sollen verständlich behandelt werden.

**Erledigt:** Vorhandene lokale Werte können ausgewertet werden. Datum, Datenquelle und Lücken werden vom Messwertmodell unterschieden.

**Als erster Teil umgesetzt:** Ein begrenzter Abrufkoordinator und eine flüchtige Beispielintegration behandeln fällige Tage, Wartezeiten, Wiederholungen, Widerruf und Abbruch. Die gezielten lokalen Prüfungen in 0.17.41 bestehen; [Umfang und Ergebnisse](TAEGLICHER-ABRUF.md). Das ist ein internes Vorbereitungsmodul; noch kein in die Oberfläche eingebundener automatischer Abruf und kein Android-Hintergrunddienst. Echte Daten, dauerhafte Abrufstände und Betriebssystem-Hintergrundarbeit bleiben offen.

**Abnahme:** Ein Tag wird im erlaubten Rhythmus abgeholt. Nach einer Unterbrechung werden fehlende Tage im zulässigen Umfang nachgeholt, ohne Duplikate oder erfundene Nullwerte. Wiederholungen sind begrenzt und beachten bestätigte Anbieterlimits. Neustart, Verbindungsfehler und abgelaufene Freigaben zeigen den nächsten Schritt. Nach Löschung oder Widerruf darf eine alte Antwort keine Werte zurückbringen. Tests berücksichtigen die Grenzen der Android-Hintergrundarbeit; ein eingeschaltetes Display gilt nicht als Abrufnachweis.

### 3. Bedienung abnehmen

Ältere Menschen sollen die Einrichtung und den normalen Alltag ohne Fachwissen bewältigen können.

**Erledigt:** Die Android-App hat eine Willkommensseite mit getrennten lokalen und Beispielwegen. Der Gerätewechsel führt in drei sichtbaren Schritten durch Datei, Rettungscode und Bestätigung. Erklärungen sind gezielt aufklappbar. Begrenzte Handy-, Emulator- und Browserabläufe wurden geprüft.

**Offen:** Eine durchgängige beobachtete Abnahme mit älteren Testpersonen, TalkBack, großer Schrift und verschiedenen Handys und Tablets. Die bereits vorhandenen Prüfungen sind keine vollständige Barrierefreiheitsabnahme.

**Abnahme:** Testpersonen schaffen den Gesamtweg und finden nach Abbruch oder Neustart zurück. Sie verstehen Beispiel gegenüber eigenen Daten, Messdatum gegenüber Abrufzeit, eine fehlende Verbindung und die Speicherentscheidung. Schriftvergrößerung verdeckt keine Handlung; TalkBack erreicht Felder, Status und Bestätigung in sinnvoller Reihenfolge. Beobachtete Schwierigkeiten werden vor der jeweiligen Freigabe behoben.

### 4. Datenverlust verhindern

Ein Gerätewechsel oder Update soll vorhandene Daten erhalten. Eine fehlgeschlagene Übernahme darf keinen vollständigen Erfolg anzeigen.

**Erledigt:** In 0.17.38 ist die Fotosicherung auf dem Galaxy S22 einschließlich Wiederherstellung und Prozessneustart mit erfundenem Inhalt geprüft. In 0.17.40 ist der Wechsel dieser Datei auf ein leeres emuliertes Android-Ziel mit eigener Ablage geprüft. Das Ziel erzeugte danach eine neue Sicherung mit denselben Bildbytes und Metadaten. Ein Fehler im späteren Abbruch aus 0.17.39 wurde in 0.17.40 behoben und nachgetestet.

**Offen:** Ein zweites **physisches** Handy mit eigener Schlüsselablage, Updates mit erfundenem bestehenden Haushalt, voller Speicher und unterbrochene Schreibvorgänge am Gerät. Der emulierte Gerätewechsel ersetzt diese Prüfung nicht. Echte bestehende Haushaltsprofile werden nicht als Testdaten verwendet.

**Abnahme:** Datei und Rettungscode reichen auf dem zweiten physischen Gerät für den bestätigten Import. Fotoanzahl, Bildinhalt, Zuordnung, Vertrag, Einstellungen und vorhandene Verbrauchstage stimmen im angekündigten Umfang überein. Falsche Codes und veränderte Dateien werden abgewiesen. Wiederholung erzeugt keine identischen Foto-Duplikate. Bei getrennten Haushalts- und Fotoschreibvorgängen bleibt ein Teilfehler sichtbar und wiederholbar. Vorhandene Daten werden nicht vor einer ausdrücklichen Bestätigung ersetzt. Auch das tatsächliche Updatepaket wird geprüft.

Fotos werden nach der ausdrücklichen Fotobestätigung dauerhaft verschlüsselt übernommen. Das ist unabhängig davon, ob die Haushaltsangaben nur für die Sitzung oder dauerhaft gewählt werden. Dieser Unterschied muss sichtbar bleiben.

### 5. Veröffentlichung

Installationen und Updates sollen von einem nachvollziehbaren Herausgeber stammen und eindeutig zu einer geprüften Version gehören.

**Erledigt:** Versionsregister, Paketprüfsummen und getrennte Buildwege für Test- und öffentliche Android-App sind vorbereitet. Die alten getesteten Pakete bleiben als datierte Originale erhalten.

**Offen:** Langfristige Herausgebersignatur und gesicherte Schlüsselaufbewahrung. Der öffentliche Android-Herausgeberfingerabdruck ist noch nicht eingerichtet. Die geprüfte Test-App heißt technisch `at.energieagent.austria.test`; die vorbereitete öffentliche App-ID ist `at.energieagent.austria`. Ein öffentlicher Store-Build und dessen Auslieferungsweg sind noch nicht abgenommen.

**Abnahme:** Der Herausgeber bestätigt seine langfristige Signieridentität und hält eine geschützte Wiederherstellung bereit. App-ID und Versionscode passen zum vorgesehenen Vertriebsweg. Der Wechsel zwischen Test-App und öffentlicher App wird verständlich erklärt; getrennte App-Daten gelten nicht als automatische Migration. Das gewählte Play-Store-Paket sowie Installation und Update werden mit genau den weiterzugebenden Bytes geprüft. Windows benötigt einen eigenen Signatur- und Aktualisierungsnachweis, wenn es mitveröffentlicht wird. [Build und Signierung](VEROEFFENTLICHUNG.md)

### 6. Betreuung und Unterlagen

Der Haushalt soll bei Fragen und Fehlern wissen, was er selbst tun kann und welche Hilfe verfügbar ist.

**Erledigt:** Es gibt Anleitungen, ein Sicherheitsmeldeverfahren und Grundlagen für Datenschutz sowie Speicher- und Löschgrenzen. Die jüngsten Geräteprüfungen liegen als gesonderte Belege vor.

**Aktualisiert in 0.17.41:** Die aktuellen Einstiege, Plattformtabellen, Betreiberübersicht und Freigabeunterlagen trennen den Quellstand vom letzten tatsächlich getesteten Android-Paket 0.17.40. Historische Berichte bleiben mit ihrer Version erkennbar. Für das spätere echte Angebot müssen Verantwortlichkeiten, Datenschutzinformationen und Betreuung konkretisiert werden.

**Abnahme:** Ein verständlicher Einstieg erklärt Installation, Einrichtung, Datenquelle, Agent, Sicherung, Wiederherstellung und Löschung. Tatsächliche Betreiber- und Plattformabdeckung stehen dabei. Für den gewählten Betrieb sind Verantwortlichkeiten, Datenschutzinformationen und erreichbarer Sicherheitskontakt festgelegt. Fehlerberichte sind freiwillig, vor der Weitergabe einsehbar und standardmäßig ohne Zählpunkt, Vertragsnummer, Foto, Schlüssel oder Rohmessreihe. Es gibt keinen heimlichen Diagnoseversand. Wartungs- und Aktualisierungsweg sind dokumentiert. [Pilotplan für Datenschutz](PILOT-DATENSCHUTZ.md) · [Sicherheit melden](../SECURITY.md)

## Die nächsten kleinen Etappen

| Etappe | Jetzt erlaubt und sinnvoll | Wann abgeschlossen? |
| --- | --- | --- |
| A. Dokumentstand | Die veralteten Start-, Plattform-, Betreiber- und Freigabeangaben bereinigen. Den Arbeitsstand von den tatsächlich getesteten Paketen trennen. | Die aktuellen Einstiege führen in derselben Reihenfolge durch die App; keine aktuelle Überschrift behauptet ungeprüfte Geräte- oder API-Unterstützung. |
| B. Abrufablauf mit Beispielen | Den Abrufkoordinator ohne Geheimnisse und ohne Netzwerktransport vorbereiten. Vollständige, verspätete, fehlende und korrigierte Antworten sowie Neustart, Abbruch und Widerruf simulieren. | Die begrenzten Regeln und ihre Tests bestehen. Bericht und Oberfläche behaupten dadurch weder einen echten Abruf noch einen Betriebssystem-Hintergrunddienst. |
| C. Anschlussunterlagen | Die jetzt vorliegende Anleitung von 2022, Postman und Exporte zuordnen, ihre Widersprüche markieren und das öffentliche native Anmeldeprofil bestätigen lassen. | Die für eine öffentliche native App geltenden Verfahren und Rechte sind eindeutig dokumentiert. Eine Freigabe für einen einzelnen privaten Zugang wird nicht auf alle Haushalte übertragen. |
| D. Kontrollierter echter Pilot | Erst nach Etappe C und gezielter Sicherheitsbewertung einen ausdrücklich vereinbarten echten Versuch vorbereiten. | Ein bestätigter Zählpunkt liefert nachvollziehbare Werte; Fehler, Ablauf und Widerruf funktionieren im freigegebenen Umfang. |
| E. Breite Weitergabe | Bedienabnahme, zweites physisches Gerät, signierte Pakete und Hilfeunterlagen zusammenführen. | Die sechs Veröffentlichungsziele und die API-Etappen sind für den angekündigten Umfang nachgewiesen. Fehlende Betreiber und Systeme bleiben offen benannt. |

Die Entwicklung kann mit dem Abgleich der vorhandenen Unterlagen sowie Normalisierung und Fake-Transport ohne echte Konten weitergehen. Mitwirkung wird gezielt dort benötigt, wo eine verbindliche Verfahrensbestätigung, eine spätere persönliche Anmeldung, ein zweites physisches Testgerät oder die Herausgebersignatur notwendig ist. Es werden nicht vorsorglich weitere Konten oder Geheimnisse angefordert.

## Vorhandene Nachweise

Die nachstehenden Belege wurden für diesen Plan gelesen. Sie sind datierte Entwicklungsnachweise mit erfundenen Inhalten und keine neue Wiederholung der Geräteprüfung.

| Stand | Tatsächlicher Nachweis | Genaue Grenze |
| --- | --- | --- |
| 0.17.38-test, physisches Galaxy S22 | Fotosicherung, bestätigter Import, falscher Code, Wiederholung, Foto nach Prozessneustart. Die Datei enthält ein erfundenes Foto, Einstellungen, keine Verbrauchstage und keinen Vertrag. | Dasselbe Handy war Ausgang und Ziel. Kein zweites physisches Gerät und kein echter Datenzugang. |
| 0.17.38, Quellarchiv | Archiv mit 368 Dateien, Freigabeprüfung aus dem extrahierten Archiv und Abgleich aller 39 gebündelten Android-App-Dateien. | Der Assetvergleich beweist keine bitidentische DEX-Übersetzung. Testsignatur ist keine öffentliche Herausgeberidentität. |
| 0.17.40-test, isolierter frischer Android-Emulator | Datei aus dem S22 auf eine neue Zielinstallation übertragen, drei Schritte, Bestätigung, erster und späterer Abbruch, falscher Code, Kaltstart, Erkennen identischer Fotos, Foto öffnen und neue Fotosicherung am Ziel. Die Bildbytes und Metadaten stimmen überein. | Zweites Gerät ist emuliert. Kein physischer Schlüssel-Hardwarenachweis, kein voller Datenträger, kein echter Betreiberabruf und kein Betriebssystem-Netzwerkmitschnitt. |
| 0.17.40, Paket und Quellarchiv | 32 dokumentierte Paketprüfungen; 372 Archivdateien; alle 39 Android-App-Dateien entsprechen dem aus dem Quellarchiv vorbereiteten Inhalt. Der gezielte Hauptsatz dokumentiert 377 bestandene Prüfungen und einen übersprungenen Python-Symlinktest; zusätzliche Browsernachtests behandeln den späteren Abbruch. | Browsernachweise mit simulierten nativen Hosts werden von echten Emulatorbelegen getrennt. Das Paket ist lokal testsigniert und fordert kein INTERNET an. |
| Arbeitsstand 0.17.41 | Aktualisierte Planung und Beispiel-Abrufmodul. 459 gezielte lokale Prüfungen bestanden, ein Symlinktest übersprungen; genaue Aufteilung unter **Täglicher Abruf**. | Kein neuer APK-, Geräte-, Store- oder Echtbetriebsnachweis. Die Browserprüfungen bilden native Hosts nach. |
| Arbeitsstand 0.17.42 | Neues verbindliches Ziel für viele Haushalte; die jetzt vorliegenden API-Unterlagen sind als Grundlage und mit ihren Grenzen eingeordnet. API-Normalisierung und Fake-Transport in Vorbereitung. | Keine fertige Android-API-Verbindung, kein neuer Livepilot und kein neuer Gerätenachweis. |

Die lokale Prüfmappe enthält die Originalpakete, Prüfsummen und Berichte. Die lokale Arbeitskopie enthält die 0.17.40-Paketprüfung `APK-Quellarchiv-Pruefung.json`, den `Emulator-Geraetewechsel-Ergebnis.json` und den `Geraetewechsel-Bildvergleich.json` unter `output/Geraetewechsel-0.17.40/Pruefprotokolle`. Dieser Prüfmaterialordner ist nicht Bestandteil des öffentlichen Quellarchivs. Die Desktop-Mappe hält diese Berichte mit den damaligen Originalpaketen bereit. Paket- und Berichtsprüfsummen sind jeweils gemeinsam aufzubewahren.

## Was noch keine echte Verbindung ist

- **Rechnung und Zählercode:** lokale Erkennung mit Bestätigung; keine dadurch erteilte Leseberechtigung.
- **Betreiberliste:** Orientierung und Unterstützungsstatus; keine flächendeckende Datenanbindung.
- **Lokaler Agent:** vorhandene Rechenlogik für vorhandene lokale Werte, ohne externen KI-Dienst. Ein Beispiel bleibt als erfunden erkennbar.
- **Zusatzagent:** begrenzte Beispielschnittstelle mit bewusstem Testaufruf. Ein echter externer Dienst ist nicht angeschlossen und braucht eine eigene Prüfung von Empfänger und Datenverarbeitung.
- **Online-Konto, Passwort vergessen und P2P:** geplante, getrennte Module. Keine aktive Cloud-Anmeldung, Peer-Verbindung, Mitgliedschaft oder Abrechnung. Sie müssen für eine klar abgegrenzte lokale Alpha nicht fertiggebaut werden.
- **Weitere Systeme:** Gemeinsame Webmodule sind eine Grundlage. Sie ersetzen keine native iOS-App und keinen eigenen iPad-, Windows-, macOS- oder Linux-Nachweis des jeweiligen angekündigten Umfangs.

Alle neun Bundesländer einschließlich kleiner Netzgebiete bleiben verbindlicher Teil des Gesamtziels. Weitere Betreiber und Plattformen werden nach dem ersten nachgewiesenen Weg mit denselben Anforderungen ergänzt. [Kompatibilität](KOMPATIBILITAET.md) · [Plattformen](PLATTFORMEN.md) · [Roadmap](ROADMAP.md)

## Ergänzung Android-Beispielanschluss 0.17.43

Der native Sitzungskern und der dreistufige Beispielassistent sind mit Fake-Transport bis zum lokalen Agenten geprüft; das installierte Test-APK besteht den isolierten Android-Lauf mit 29 Prüfungen. Standard-Demos lesen frühere Anschlussdaten nicht mehr automatisch. Dies ergänzt API-2, API-3 und API-6 im künstlichen Umfang, schließt aber keine Etappe für echte Zugänge ab. Individuelle echte Tokenablage, Providertransport, genehmigter öffentlicher Client und Hintergrundarbeit bleiben offen. [Paket und Prüfebenen](PRUEFUNG-ANDROID-API-0.17.43.md).

## Fortschritt 0.17.44 · Abrufkette und Testzugang

Die nativen Beispielabrufe sind an den begrenzten Tageskoordinator und die auswählbare RAM-Historie angeschlossen. Der optionale native Zugangsspeicher ist getrennt von Haushalt und Sicherungen und akzeptiert ausschließlich intern erzeugte erfundene Datensätze. Echte Zugangsdaten bleiben gesperrt. Dies bereitet API-2/3/6 weiter vor; keine Freigabestufe für Echtbetrieb wird dadurch abgeschlossen. Automatischer Hintergrundabruf, dauerhafte Messwerthistorie, echte Konto-/Transportintegration und physische Geräteabnahme bleiben offen. Die Application wurde laut Nutzer angelegt und bleibt INACTIVE; die Ursache ist nicht bestätigt.

Die interne Abnahme von 0.17.44 umfasst 700 JavaScript-, 87 JVM-, fünf Browserabläufe und 34 native Android-Prüfungen; Paket- und Runnerkontrollen sind separat dokumentiert. [Aktueller Nachweis](PRUEFUNG-ABRUFKETTE-0.17.44.md).

## Fortschritt 0.17.45 · täglicher Beispielbetrieb

Die im Wartezeitplan beauftragte dauerhafte Android-Beispielhistorie und OS-Hintergrundplanung sind im begrenzten Umfang abgeschlossen: 30 Tage einschließlich Referenzen, bestätigtes Einschalten, Offline/Nachholen, persistente Generation, Zeitumstellung, Abbruch, Prozess-/Gastneustart sowie Ausschalten/Löschen. 35 App- und sechs getrennte native Historienfälle bestehen; Systemphasen sind gesondert dokumentiert. [Prüfbericht](PRUEFUNG-HISTORIE-0.17.45.md). Kein Abschluss einer echten API-Freigabe. Die nächste Abnahme betrifft tatsächliche Testgeräte/Android-Versionen, OEM-/Doze-Verhalten, Bedienung und einen später genehmigten echten Pilot.
