# Verbindliches Projektziel

> **Sicherheitsstand 7. Dezember 2026, 0.17.66:** Die separat beauftragte native Android-Vorbereitung und lokale Prüfung wurden fortgeführt. Der statische Daybreak-Scan von 0.17.64 ist abgeschlossen; Korrekturen und sichere Stilllegungen werden in 0.17.66 getrennt nachgeprüft. Ein echter Pilot hat nicht begonnen. [Befunde, Kompatibilitätsgrenzen und offene Abnahmen](PRUEFUNG-DAYBREAK-0.17.66.md). Für größere Android-Fotosicherungen bleibt ein vor Vollkopien geschützter Streamingpfad vor einer Wiederfreigabe oberhalb der vorläufigen 8-MiB-/Headroom-Grenze erforderlich. Vollständigkeit darf nicht durch stilles Auslassen von Fotos erreicht werden.

> **Planergänzung vom 6. Dezember 2026:** Das übergeordnete Arbeitsziel ist pausiert. Die folgenden Ergänzungen dokumentieren spätere Arbeit und eine Pilotvorbereitung; sie starten weder Entwicklung noch echte Abrufe. Version 0.17.63 und ihre vorhandenen Pakete bleiben unverändert. Die Application wurde erneut als INACTIVE beziehungsweise ohne neue Antwort bestätigt.

## Späteres Projektziel: digitale Rechnungen und bedarfsgerechtes OCR-Training

Der Nutzer möchte zunächst echte, bereits digital versandte Rechnungen sammeln. Die Rechnungserfassung soll künftig digitale Originale lokal bevorzugen: vorhandenen PDF-Text begrenzt und sicher auslesen, bei reinen Bild-PDFs oder Fotos die lokale OCR verwenden und sämtliche Vorschläge vor der Speicherung bestätigen lassen. Die aktuelle Android-Version verarbeitet Rechnungsbilder; ein fertiger PDF-Textimport wird damit nicht behauptet.

Für dieses spätere Ziel gelten folgende Abnahmen:

1. **Sammlung mit geklärtem Zweck:** Private Originale bleiben getrennt von Quellcode, GitHub, öffentlichen Beispielen und weitergegebenen Auditunterlagen. Herkunft, zulässige Verwendung, Zugriffsberechtigung und Löschweg werden festgehalten. Bei fremden Rechnungen wird die konkrete Berechtigung vor Übernahme geklärt. Eine private Messwertfreigabe erlaubt kein Rechnungstraining.
2. **Digitale Originale zuerst:** Vorhandenen Text erhalten und die benötigten Felder daraus auswerten. Digitale Zustellung bedeutet nicht automatisch vorhandenen Text. PDF-Skripte, eingebettete Programme und externe Ressourcen werden nicht ausgeführt; Größen-, Seiten-, Zeit- und Abbruchgrenzen gehören zur späteren Abnahme. Eine PDF-Bibliothek und ihre Lizenz sind vor der Integration gesondert zu prüfen.
3. **Prüfvorlagen ohne private Inhalte:** Für wiederholbare Projektprüfungen möglichst neu erzeugte Layoutvorlagen mit erfundenen Daten verwenden. Eine bloße schwarze Fläche über PDF-Text ist keine geprüfte Anonymisierung. Sichtbare Angaben, Textschichten, Codes, Anhänge und Metadaten müssen vor Weitergabe gemeinsam beurteilt werden. Originalsammlung und freigegebener Testkorpus bleiben getrennt.
4. **OCR-Training später und nur bei belegtem Nutzen:** Erst einen ausreichend vielfältigen Prüfbestand und sichere Bildaufbereitung aufbauen. Trainings- und Testvorlagen nach Ausgangsrechnung, Layout und Identifikatoren trennen. Nur geklärte Datensatz-/Modelllizenzen nutzen; keine automatischen Uploads oder Modelltrainings aus privaten Rechnungen oder Verbrauchswerten. Ein trainiertes Modell wird erst nach genauer Kennungserkennung, falschen Vorschlägen, sicherer Ablehnung, Laufzeit, Speicherbedarf und Geräteprüfungen übernommen. Ein Modelltausch darf vorhandene Hash- und Größenprüfungen nicht umgehen.

Dies ist eine spätere Erweiterung. Die Korrektur des Inline-Parserfalls in 0.17.63 und ihre begrenzten Benchmarks bleiben davon getrennte vorhandene Nachweise; sie beweisen keine allgemeine Rechnungserkennung oder Trainingsfreigabe.

## Vollständiger Android-Pilot in sechs verbindlichen Abnahmen

**Privater Einstieg nach Freigabe:** Der Nutzer hat angeboten, seinen eigenen berechtigten Zählpunkt für den ersten Versuch zur Verfügung zu stellen. Es wurde hier keine echte Zählpunktnummer oder Berechtigung übernommen. Die erste geplante Etappe umfasst sieben Kalendertage mit genau einem Haushalt und einem Zählpunkt; sie ersetzt das bestehende 14-Tage-Ziel und die spätere eigenständige NÖ-Abnahme nicht. Bis zum tatsächlich zugelassenen Datenweg und abgenommenen Echtpaket bleibt der automatische Start gesperrt. Rechnungsentwicklung, Modelltraining und privater Verbrauchspilot sind unterschiedliche Zwecke.

Am 6. Dezember 2026 hat der Nutzer die sechs Schritte Anschlussfähigkeit, echter Android-Anschluss, eigene Historie mit täglichen Abrufen, vollständige Fristdurchsetzung, physische Android-Alltagsprüfung und kleiner berechtigter Echtpilot als aktives Ziel festgelegt und auf **Wien sowie Niederösterreich** erweitert. Alle sechs bleiben erforderlich. 0.17.51 beginnt mit dem örtlichen Anschlusscheck; reine Nutzerhinweise oder ein erfolgreicher Beispielablauf schließen das Gesamtziel nicht ab. Der Nutzer meldet weiterhin INACTIVE beziehungsweise keine neue Antwort zur Wiener Application; ein freigegebener eigener Netz-NÖ-Weg ist nicht belegt. Der [verbindliche Pilotplan und seine offenen Nachweise](ANDROID-PILOT.md) führen jeden Schritt getrennt. Lokale Daten und Cloud bleiben getrennt, echte Zugänge werden nicht vorgetäuscht.

Energie Agent Austria ist ein MIT-lizenziertes Softwareprojekt für Haushalte in Österreich. Alle erhalten dieselbe Anwendung. Beispiele werden aus erfundenen Werten erzeugt. Eine spätere freigegebene Zähleranbindung richtet jeder Haushalt freiwillig in seiner eigenen Installation ein.

## Verbindliche Erweiterung: österreichweit, lokal und mit verständlicher Datenfreigabe

Stand: **6. Dezember 2026, Vorbereitung 0.17.50**. Die Umsetzung und ihre Nachweise werden getrennt geführt. Der neue Freigabe-Assistent und die Qualitätsanzeige werden zuerst ausschließlich mit erfundenen Daten geprüft. Sie führen keine echte EDA-Registrierung, Portal-Freigabe oder Verbrauchsabfrage aus. Der bisherige Paketnachweis 0.17.49 gilt nur für die dort bezeichneten Dateien.

**Die Richtung bleibt eine lokale App für alle österreichischen Netzgebiete.** Die Erweiterung erfolgt schrittweise je geprüftem Betreiber und Datenweg. Ein gemeinsames Fachmodell soll die Oberfläche einfach halten; weder die Betreiberliste noch öffentlich zugängliche Prozessdokumentation ergeben bereits eine flächendeckend berechtigte Messwertverbindung.

Für die neue Etappe gelten zusätzlich diese Ziele:

1. **Kurzer Freigabe-Assistent:** Anschluss prüfen → Zweck und Datenumfang erklären → beim zuständigen Betreiber freigeben → bestätigten Zählpunkt und Antwort prüfen. Die lokale Übung bleibt sichtbar als Beispiel gekennzeichnet. Ein Klick, ein QR-Code oder ein zurückkehrender Browser ist noch keine Freigabe. Erst eine authentisch geprüfte, passende Antwort darf später einen tatsächlichen Zugang aktivieren. Der Haushalt benötigt keine eigene Marktpartnerregistrierung für diesen App-Ablauf.
2. **Aktuelle österreichische Prozessfassung verwenden:** Der Plan orientiert sich an den seit 5. Oktober 2026 gültigen CM-Prozessen, insbesondere CM_REQ_ONL01.50 und CM_REQ_OFF01.50. Die nationale Praxis vom 20. Februar 2026 bleibt fachliches Prüfmaterial, ersetzt aber keine neuere Prozessfassung. Der historische QR-Prozess CM_REQ_OFF_QR01.30 läuft am 1. Jänner 2027 aus; ohne belegten Nachfolger wird er kein zugesagter App-Zugangsweg. EDA-Transport, Marktrolle und Teilnahmebedingungen sind weiterhin gesondert zu klären. Der öffentliche Dokumentationskatalog ist keine Messwert-API.
3. **Messwertqualität einfach anzeigen:** L1 bedeutet gemessen, L2 einen als verlässlich bewerteten Ersatzwert und L3 einen vorläufigen beziehungsweise unzuverlässigen Ersatzwert. Eine fehlende Qualitätsangabe bleibt unbekannt. Vollständigkeit und Qualität werden getrennt angezeigt. Ein vollständiger Tag aus Ersatzwerten gilt nicht als vollständig gemessener Tagesverlauf.
4. **Agent mit erkennbaren Grenzen:** Aus Ersatzwerten oder unbekannter Qualität werden keine sicheren Aussagen über Lastspitzen, Nachtverbrauch, konkrete Geräte oder Sparversuche abgeleitet. Spätere Änderungen der Qualität müssen auch bei gleichbleibenden kWh übernommen werden. Fehlende Werte werden nicht null, Tageswerte nicht zu erfundenen Viertelstunden und Gemeinschaftszuordnungen nicht zu zusätzlichem Haushaltsverbrauch.
5. **Tatsächliche Rechte und Fristen gehen vor:** Messzeitraum, Ende des Datenzugangs und Löschfrist sind unterschiedliche Angaben. Eine verbindlich kürzere Speicher- oder Löschvorgabe hat Vorrang vor den bislang für die Beispielhistorie verwendeten 30 Tagen. Vor echten Daten werden Fristquelle, lokale Durchsetzung und Folgen für Exporte, Cache und Sicherungen geprüft. Eine Sicherungsdatei darf keine abgelaufenen Rechte erneuern.
6. **Cloud bleibt eine getrennte mögliche Ausgabe:** Andere App-/Paketkennungen, Ursprünge, Datenbanken, Schlüssel, Konten, Hintergrundaufgaben und Datensätze. Ein vorhandenes lokales Profil, Fotos, Verträge und Historien werden weder hochgeladen noch automatisch migriert. Wiederverwendbar bleibt nur geeigneter zustandsloser Fachcode. Eine spätere freiwillige Übernahme benötigt einen eigenen nachvollziehbaren Auftrag und eine eigene Freigabe.
7. **Altlasten gezielt stilllegen:** Veraltete Startwege und widersprüchliche aktuelle Anleitungen werden anhand ihrer Referenzen geprüft und aus dem normalen Einrichtungsweg genommen. Funktionsfähige Module und Regressionstests werden nicht pauschal gelöscht. Frühere signierte oder testsignierte Pakete, Quellarchive, Prüfberichte und Belege bleiben unverändert als historische Nachweise erhalten; persönliche Bestände und Signierschlüssel gehören nicht zur Bereinigung.

Die [fachliche Einordnung und Freigabegrenzen](FREIGABE-UND-QUALITAET.md) beschreibt diese Etappe. Dies ist eine technische und organisatorische Zielsetzung, keine Bestätigung der materiellen Rechtskonformität, universeller Betreiberzulassung oder eines Sicherheitszertifikats.

Der experimentelle Portalweg wird mit künstlichen Daten geprüft. Vor der Nutzung mit echten Zugangsdaten müssen die offenen Fragen zum Anmeldeweg, zur Speicherung, zur Löschung und zu den Berechtigungen geklärt sein. [Kriterien für die Sicherheitsfreigabe](SICHERHEITSFREIGABE.md)

## Weiteres verbindliches Projektziel: API-taugliche Anwendung für viele Haushalte

**Energie Agent Austria soll eine API-taugliche Anwendung für viele österreichische Haushalte werden. Jeder Haushalt verbindet seinen einen bestätigten Zähler mit einem eigenen berechtigten Zugang und kann den lokalen Agenten freiwillig einschalten.** Der erste Erprobungsumfang ist Android mit Wiener Netze. Die Unterstützung aller neun Bundesländer einschließlich kleiner Netzgebiete sowie Android, iOS/iPadOS, Windows, macOS und Linux bleibt unverändert das Gesamtziel.

Stand: 6. Dezember 2026, **Vorbereitung 0.17.50, weiterhin ausschließlich Beispielbetrieb**. Getrennte Historiensicherung, Freigabe-Übung und Qualitätsmodell erweitern den lokalen Beispielumfang; konkrete Geräte- und Paketnachweise bleiben versionsgebunden. Seit 5. Dezember liegen API-Unterlagen vor: eine Anleitung vom 3. November 2022, eine Postman-Sammlung sowie OpenAPI- und RAML-Exporte zu `WN_SMART_METER_API` 1.0. Die Anleitung beschreibt die supportgestützte Verknüpfung eines privaten Zugangs und getrennte Client-ID/Client-Secret; Postman zeigt `client_credentials`. Die Exporte widersprechen sich unter anderem bei OAuth-Verfahren, Headern und Tokenübergabe. Ein für öffentlich verteilte native Clients genehmigter Weg ohne gemeinsames eingebettetes Geheimnis, insbesondere PKCE, ist damit noch nicht belegt. Es wird weder eine fertige Android-Verbindung noch das Fehlen der API behauptet. [Einordnung und offener Anschluss](WIENER-NETZE-API.md)

Für dieses zusätzliche Ziel gelten die folgenden verbindlichen Abnahmen:

1. **Zugang pro Haushalt:** Für die konkrete API-Version ist ein zulässiges Anmeldeprofil für öffentliche native Apps dokumentiert und genehmigt. Es benennt Clienttyp, Tokenübergabe, Leserechte, Ablauf, Erneuerung und Widerruf. Private Client-Credentials bleiben ein getrennter privater Weg. Ein gemeinsames Client-Secret oder anderer vertraulicher gemeinsamer Schlüssel wird nicht mit APK, Quellcode oder Beispielen ausgeliefert. Zwei erfundene Haushalte können in Tests weder die Werte noch die Berechtigung des anderen übernehmen; Freigabe, Widerruf und Kontowechsel beenden alte Aufträge.
2. **Nachvollziehbare Werte:** Ein begrenzter Normalisierer prüft Schema, Zählpunkt, Einheiten, OBIS-Register, Qualität, Zeitstempel und Wiener Kalendertag. Tests decken 92, 96 und 100 Viertelstunden, fehlende Werte, Schätzwerte, doppelte Antworten und nachgelieferte Korrekturen ab. Fehlende Werte werden nicht zu null, ein berichtigter Tag wird nicht zum alten Verbrauch addiert und Tageswerte oder Zählerstände werden nicht als Viertelstunden ausgegeben. Unbestätigte Bedeutungen aus den Unterlagen bleiben ausdrücklich offen.
3. **Getrennte geschützte Ablagen:** Zugangsdaten und Token liegen getrennt von Messwerten, Verträgen und Fotos. Schlüsselwechsel, Token-Erneuerung, Sicherung, Wiederherstellung und Löschung werden einschließlich Teilfehlern geprüft. Zugangsschlüssel gehören nicht in Haushaltssicherungen oder Fehlerberichte. Ein Import verbindet den Zählerzugang nicht automatisch neu.
4. **Android im Alltag:** Transport und Betriebssystem-Hintergrundarbeit berücksichtigen fehlendes Internet, Neustart, Akkusparen, begrenztes Nachholen, Anbieterlimits und begrenzte Wiederholungen. Abbruch, Widerruf und Löschung verhindern alte Übernahmen. Gemessen werden tatsächliche Jobs, Anfragen und Wiederholungen; ein offenes Display ersetzt keinen Nachweis.
5. **Stufenweise Freigabe für viele Nutzer:** Zuerst werden Fake-Transport und erfundene Haushalte geprüft, danach ein gezielter genehmigter Livepilot. Der Umfang wird erst nach seinen Nachweisen erweitert. Es gibt keine gemeinsame Entwicklerberechtigung für alle Haushalte. Serverseitige Infrastruktur kommt nur hinzu, wenn sie für das genehmigte Verfahren erforderlich beziehungsweise ausdrücklich gewählt, transparent beschrieben und separat freigegeben ist; sie wird nicht stillschweigend eingeführt.
6. **Bedienung, Verteilung und Betreuung:** Ältere Menschen durchlaufen Einrichtung, Alltag und Fehlerfälle auf physischen Geräten mit großer Schrift und Bildschirmleser. Ein zweites physisches Gerät prüft Gerätewechsel und Updates. Signierung, öffentliche App-ID, Datenschutz, Sicherheitskontakt, datensparsame Hilfe und ein gepflegter Updateweg werden am tatsächlich weiterzugebenden Paket abgenommen. Eine Pilotfreigabe ist keine pauschale öffentliche Freigabe.

Die [messbaren Etappen im Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md#etappen-für-eine-api-taugliche-anwendung-mit-vielen-haushalten) konkretisieren diese Kriterien. Die bestehenden sechs Veröffentlichungsziele und alle bisherigen Schutzanforderungen bleiben bestehen. Die MIT-Lizenz betrifft den eigenen Code; die Unterlagen begründen keine pauschale API-Nutzungs-, Lizenz- oder DSGVO-Zusage.

## Weiteres verbindliches Projektziel: sechs Schritte zur Veröffentlichung

Am 5. Dezember 2026 hat der Nutzer die sechs folgenden Punkte als zusätzliches zukünftiges Projektziel bestätigt und die schrittweise Weiterarbeit beauftragt. Sie ergänzen alle bisherigen Ziele. Auf die vorbereitenden Stände 0.17.41/0.17.42 folgen die native Beispielkette und Historie. **0.17.46** ergänzt deren getrennte Sicherung. Frühere Handy-, Emulator- und Paketnachweise behalten jeweils ihren ausdrücklich genannten Stand; eine neue Versionsnummer überträgt sie nicht auf neuen Code.

**Ziel ist ein verlässlicher, einfacher Gesamtweg: Installieren → Rechnung scannen → Anschluss bestätigen → Datenzugang freigeben → Verbrauch ansehen → lokalen Agenten bei Bedarf einschalten → sichern und wiederherstellen.** Die Daten bleiben unter Kontrolle des Haushalts. Regelmäßige Wartung, nachvollziehbare Fehlerbehandlung und geprüfte Aktualisierungen gehören zum Ziel; Fehlerfreiheit oder absolute Sicherheit werden nicht versprochen.

| Bestätigtes Ziel | Abnahmekriterium | Tatsächlicher Stand und nächste Arbeit |
| --- | --- | --- |
| **1. Echte Verbindung** | Wiener Netze ist auf Android vollständig angeschlossen: zulässige Freigabe, bewusste Auswahl eines Zählpunkts, geschützter Zugang sowie ein berechtigter echter Abruf bis zur lokalen Auswertung. Einheiten, Datumsgrenzen, Datenlücken und Widerruf sind geprüft. | Modulare Lesegrenze und künstliche Antworten sind vorhanden. Die Android-Test-App hat keinen Betreibertransport. API-Anleitung von 2022, Postman und Exporte liegen jetzt vor; die private supportgestützte Verknüpfung ist beschrieben. Anmeldeprofil und Freigabe für öffentliche native Apps sowie Exportwidersprüche bleiben zu klären. [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md). |
| **2. Alltag ohne Nacharbeit** | Tägliche Übernahme, Nachholen nach fehlendem Internet, begrenzte Wiederholungen und Neustarts funktionieren auf der freigegebenen Plattform. Bei abgelaufener Freigabe oder fehlenden Werten ist genau der nächste mögliche Schritt erkennbar. Löschung und Widerruf stoppen ausstehende Aufträge. | Der Koordinator und seit 0.17.45 eine getrennte gespeicherte Beispielhistorie mit täglicher Android-Systemaufgabe sind begrenzt implementiert. Android bestimmt deren Zeitpunkt; es gibt keinen echten Providerabruf. Physischer Langzeit-/Akkusparbetrieb und echte Freigabeabläufe bleiben offen. [Umfang](ANDROID-HISTORIE.md). |
| **3. Bedienung abnehmen** | Ältere Testpersonen durchlaufen den Gesamtweg auf verschiedenen Handys und Tablets. TalkBack, große Schrift, verständliche Warnungen, Kamerabbruch und Wiederaufnahme werden geprüft; beobachtete Hindernisse werden behoben. | Begrenzte echte Handy-, Emulator- und Browserprüfungen liegen vor. Sie ersetzen keine vollständige Abnahme mit älteren Menschen und Bildschirmleser. |
| **4. Datenverlust verhindern** | Sicherung, Wiederherstellung und Versionsupdate werden auf einem zweiten **physischen** Android-Handy mit erfundenem Haushalt geprüft. Speicherfehler, unterbrochene Übernahme und Wiederholung dürfen weder einen falschen Erfolg melden noch vorhandene Daten unbemerkt löschen. | Fotosicherung ist in 0.17.38 auf dem Galaxy S22, ihr Wechsel auf ein leeres emuliertes Ziel in 0.17.40 geprüft. 0.17.46 ergänzt die getrennte Historiensicherung ohne Schlüssel oder Jobs; neue Ziele bleiben pausiert. Deren eigene paketgenaue Nachweise sowie ein zweites physisches Ziel sind getrennte Abnahmen. |
| **5. Veröffentlichung** | Langfristige Signieridentität, gesicherte Schlüsselaufbewahrung, öffentliche App-ID, eindeutige Paketversion, geprüfter Updatepfad und das gewählte Play-Store-Paket sind fertig. Getestet wird genau das zur Weitergabe vorgesehene Paket. | Der Buildweg für eine getrennte öffentliche App-ID ist vorbereitet. Der Herausgeberfingerabdruck ist noch nicht eingerichtet; der aktuelle Android-Teststand bleibt lokal testsigniert und unveröffentlicht. Play-Store-Auslieferung ist offen. |
| **6. Betreuung und Unterlagen** | Anleitung, tatsächliche Plattform- und Datenabdeckung, Datenschutzinformationen, datensparsame Fehlerberichte und ein erreichbarer Sicherheitsmeldeweg passen zum freigegebenen Paket. Der Haushalt kann Speicherung, Löschung und die Grenzen einer Hilfeleistung verstehen. | Der Dokumentstand wird zuerst bereinigt. Sicherheits- und Datenschutzgrundlagen bestehen, sind aber für den konkreten Veröffentlichungsumfang zu vervollständigen. Es gibt keine automatische Übermittlung von Diagnose- oder Haushaltsdaten. |

Als erste klar begrenzte Freigabe wird **Android, ein eigener Zähler, Wiener Netze und ein freiwilliger lokaler Agent** vorgeschlagen. Das ist eine Reihenfolge für die Erprobung. Das Gesamtziel bleibt die Unterstützung aller neun Bundesländer, ihrer Netzgebiete sowie Android, iOS/iPadOS, Windows, macOS und Linux. Nicht geprüfte Betreiber und Plattformen bleiben als offen erkennbar.

Die nächsten Arbeiten erfolgen ohne echte Zugangsdaten: Die jetzt vorhandenen API-Unterlagen werden ihrem Datum und ihrer Aussagekraft zugeordnet, Widersprüche bleiben markiert und der Normalisierer sowie Abruffehler werden mit erfundenen Antworten geprüft. Für den echten Anschluss braucht es weiterhin ein bestätigtes zulässiges Anmeldeprofil und später einen ausdrücklich vereinbarten echten Test. Schlüssel oder Passwörter gehören nicht in den Chat, in Git, in Beispiele oder in Prüfberichte. Eine Anfrage an den Anbieter wird ohne ausdrücklichen Sendeauftrag nicht versandt.

Der [Veröffentlichungsplan mit Etappen und Nachweisen](VEROEFFENTLICHUNGSPLAN.md) ist die aktuelle Arbeitsgrundlage. Frühere datierte Meilensteine bleiben als Verlauf erhalten und gelten nicht pauschal als noch offen oder heute bereits abgeschlossen.

<a id="nächster-meilenstein-begrenzter-privater-windows-test"></a>

## Historischer Meilenstein: begrenzter privater Windows-Test

Die folgenden Anforderungen stammen aus der früheren Windows-Erprobung. Die aktuelle Reihenfolge und der aktuelle Status stehen im Veröffentlichungsplan oben.

Für die Erprobung des Anmeldewegs mit künstlichen Daten gelten die folgenden Arbeitspunkte.

1. **Anmeldeweg:** Die Verarbeitung sensibler Browserdaten minimieren und Abbruch, Auswahlbindung sowie Sitzungsbereinigung prüfen. Die erforderliche unabhängige Beurteilung bleibt von internen Entwicklungsprüfungen getrennt. Ein gewöhnliches Portaltoken ist keine nachgewiesene Nur-Lesen-Berechtigung.
2. **Erlaubter Zugang:** Klären, unter welchen Bedingungen Wiener Netze den lokalen automatisierten Abruf nach persönlicher Anmeldung gestattet. Ein normales Portal-Konto allein belegt diese Freigabe nicht. Eine Anfrage darf vorbereitet, aber ohne ausdrücklichen Sendeauftrag nicht versandt werden.
3. **Laufzeit und Paket:** Angekündigte Sicherheitskorrekturen nach tatsächlicher Veröffentlichung bewerten, relevante Updates übernehmen und das verwendete Testpaket prüfen. Das geplante Veröffentlichungsdatum ersetzt keinen verfügbaren Patch oder Freigabenachweis.
4. **Beispielablauf:** Start, Zählpunktprüfung, ausdrückliche Bestätigung, Diagramm und lokale Hinweise, abgebrochene und bestätigte Löschung, verspätete Antworten und Beenden durchgängig mit künstlichen Daten prüfen. Technische Browserintegration und sichtbare Bedienung des installierten Windows-Fensters erhalten getrennte Nachweise.

Nach ausreichender Bewertung dieser Voraussetzungen ist der erste echte Versuch auf einen bestätigten eigenen Zählpunkt und einen Vortag ohne dauerhafte Speicherung zu begrenzen. Die Anmeldung übernimmt ausschließlich der Nutzer. Format und Übereinstimmung echter Portalwerte werden bei diesem kontrollierten Versuch geprüft; ein bereits erfolgreich abgeschlossener echter Abruf ist keine zirkuläre Vorbedingung dafür. Breite Plattformabdeckung und eine öffentliche Herausgebersignatur sind eigene Veröffentlichungsanforderungen, keine pauschalen technischen Vorbedingungen für einen lokalen, selbst gebauten privaten Versuch.

## Zusätzliches Projektziel im bestätigten Wortlaut

**Eine App für gängige Smartmeter-Modelle und die wichtigsten Betriebssysteme. Jeder Nutzer verbindet seinen einen Zähler und kann den Agenten für Verbrauchshinweise einschalten.**

Dieses Ziel ergänzt das bestehende Vorhaben einer veröffentlichbaren Open-Source-Anwendung. Es ersetzt weder die bisherigen Anforderungen an Sicherheit und einfache Bedienung noch den Ausgangspunkt Österreich/Wien.

## Weiteres Projektziel: flächendeckend in Österreich

**Energie Agent Austria soll alle neun österreichischen Bundesländer flächendeckend abdecken. Jeder Nutzer richtet die App für seinen einen Zähler und den am Anschluss zuständigen Netzbetreiber ein; die App führt ihn zum passenden, tatsächlich unterstützten Datenzugang.**

Das umfasst **Burgenland, Kärnten, Niederösterreich, Oberösterreich, Salzburg, Steiermark, Tirol, Vorarlberg und Wien**, einschließlich regionaler, städtischer und kleiner lokaler Stromnetzbetreiber. Wien bleibt der erste Erprobungsort, begrenzt aber nicht den endgültigen Funktionsumfang. Die Auslieferung darf schrittweise erfolgen; fehlende Anbindungen bleiben offen dokumentierte Arbeit am Gesamtziel.

Maßgeblich ist der **Anschlussort des Zählers**. Der aktuelle Standort des Handys, dessen WLAN, IP-Adresse oder Mobilfunknetz bestimmt nicht den zuständigen Netzbetreiber. Eine verpflichtende GPS-Freigabe oder dauerhafte Standortverfolgung gehört nicht zur Einrichtung. Bundesland, Ort oder Postleitzahl dürfen die Suche eingrenzen; eine eindeutige Zuordnung wird daraus nicht pauschal abgeleitet. Bereits bekannte Betreiber können unmittelbar ausgewählt werden. Die App bestätigt den Betreiber anhand der Angaben zum Anschluss, der Netzrechnung beziehungsweise eines berechtigten Betreiberzugangs und lässt den Nutzer seinen Zählpunkt bewusst bestätigen.

Es gibt keine feste Zuordnung „ein Bundesland = ein Netzbetreiber“. Betreiber können über Landesgrenzen tätig sein; innerhalb eines Landes müssen auch kleinere Netzgebiete auffindbar bleiben. Stromlieferant, Unternehmensgruppe und Netzbetreiber werden getrennt geführt. Beispielsweise gehört Netz Niederösterreich zur EVN-Gruppe; die Angabe „EVN“ allein ersetzt keine Prüfung des eigenen Netzbetreibers. Offizielle Grundlagen: [E-Control zur Abgrenzung der Netzgebiete](https://www.e-control.at/en/newsletter-2/2025/-/asset_publisher/Pe2KqnYyWR4d/content/die-wichtigsten-fragen-und-antworten-zu-den-netzentgelten), [Netz Niederösterreich](https://netz-noe.at/unternehmen/ueber-uns).

Die Betreiberübersicht wird mit nachvollziehbarer Quelle und Prüfdatum gepflegt. Bekannte Marken- oder Gruppennamen sollen beim Finden helfen, dürfen aber keine automatische Anmeldung oder Datenfreigabe auslösen. Bei mehreren Treffern, unbekanntem Betreiber oder fehlender Anbindung erklärt die App den nächsten möglichen Schritt; sie wählt weder ungefragt den größten Betreiber noch Wiener Netze als Ersatz.

**Abnahme des österreichweiten Ziels:** Eine bloße Bundesland- oder Betreiberliste genügt nicht. Die Abdeckung muss je Bundesland und tatsächlichem Netzgebiet nachvollziehbar sein und mit einem aktuellen offiziellen Betreiberverzeichnis abgeglichen werden. Für die jeweiligen Betreiber, gängigen Zählermodelle und angekündigten Plattformen müssen Einrichtung, berechtigter Messwertabruf, Speicherung, Agent und Löschung durchgängig nachgewiesen sein. Fehlende Zugangsfreigaben, regionale Betreiber oder ungeprüfte Kombinationen zählen als Lücken und dürfen nicht als flächendeckend funktionsfähig beworben werden. Der aktuelle eingeschränkte Stand steht in der [Kompatibilitätsübersicht](KOMPATIBILITAET.md).

Die Zuordnungsprüfung muss insbesondere ein Handy fern vom eigenen Anschluss, kleine lokale Betreiber, mehrdeutige Ortsangaben und Netzgebiete über Landesgrenzen abdecken. Ein Wechsel des Stromlieferanten darf weder Netzbetreiber noch Zählpunkt ungefragt ändern. Diese Prüfungen sind Anforderungen an die geplante Erweiterung und noch keine bestandenen Tests.

## Weiteres Projektziel: offizielle Netzbetreiber-APIs anschließen

**Die App soll eine modulare Verbindungsschnittstelle für freigegebene APIs österreichischer Netzbetreiber erhalten, zum Beispiel Wiener Netze. Ein geprüfter Betreiberadapter übernimmt die Messwerte des bestätigten eigenen Zählpunkts in die gemeinsame lokale Verbrauchshistorie; der optionale Agent kann diese Werte anschließend auswerten.**

Das ist eine Erweiterungsanforderung, keine Zusage, dass ein bestimmter Betreiber eine API entwickelt, wann sie verfügbar wird oder dass die App bereits mit ihr verbunden ist. Offizielle Dokumentation, Nutzungsfreigabe, benötigte Berechtigungen und tatsächliche Antworten bestimmen die Umsetzung. Der bestehende experimentelle Wiener-Netze-Zugang ist ein eigener Teststand und kein Nachweis für eine künftige Schnittstelle.

Für jeden Betreiber bleiben Anmeldung, Transport und Übersetzung seiner Daten in einem eigenen Adapter. Verbrauchsübersicht, Vertragsangaben, lokaler Speicher und Agent verwenden das gemeinsame geprüfte Messwertmodell. Neue Anbieter sollen dadurch ohne einen vollständigen Umbau der App hinzukommen. API-Version, unterstützte Plattformen, Auflösung, Verzögerung, Zugangsbedingungen und Prüfstatus müssen nachvollziehbar sein.

Der angestrebte Ablauf lautet **Netzbetreiber auswählen → offiziellen Zugang freigeben → eigenen Zählpunkt bestätigen → Werte abrufen → Agent bei Bedarf einschalten**. Eine Anmeldung über den offiziellen Anbieter wird bevorzugt, sofern dessen Schnittstelle diesen Ablauf unterstützt. Ältere Menschen sollen keine technischen Schlüssel verwalten müssen, wenn der Anbieter einen geeigneten Freigabeweg anbietet. Ein normaler Portalzugang wird nicht ohne Prüfung als API-Berechtigung behandelt.

Für die Umsetzung gelten folgende Abnahmekriterien:

- Nur erforderlicher Lesezugriff; keine Tarifänderung oder Gerätesteuerung durch den Messwertadapter. Offizielle Verbindungsziele und unterstützte Schnittstellenversionen werden im geprüften App-Code festgelegt. Eine frei eingetragene URL oder ein Verzeichniseintrag aktiviert keinen Datenzugang.
- Freigabe, Sitzungsablauf, Widerruf und erneute Anmeldung erhalten verständliche Abläufe. Passwörter werden nicht von der App gespeichert; erforderliche Zugangstoken werden getrennt von Messwerten nach den Möglichkeiten der jeweiligen Plattform geschützt. Vertrauliche gemeinsame Betreiber-Schlüssel gehören nicht in App-Pakete oder ein öffentliches Repository.
- Messwerte müssen zum bestätigten einen Zählpunkt gehören. Einheiten, Zeitzone, Zeitumstellung, Datenlücken, Messqualität, doppelte Antworten und nachträgliche Korrekturen werden geprüft. Import und Wiederholung dürfen keine doppelten Verbräuche erzeugen. Eine Antwort nach Widerruf oder Löschung darf keine Daten zurückbringen.
- Abrufrhythmus, Hintergrundarbeit und Wartezeiten richten sich nach Anbieter und Betriebssystem. Die App zeigt Messtag und letzten erfolgreichen Abruf getrennt; ältere gespeicherte Werte bleiben offline nutzbar. Neue API-Werte benötigen eine Internetverbindung zum Betreiber, jedoch keine verpflichtende eigene Cloud.
- Eine Betreiber-Lesefreigabe erlaubt keine automatische Übertragung an einen externen Agenten. Die lokale Analyse bleibt unabhängig vom Anbieteradapter und freiwillig.
- Vor einer Freigabe als unterstützte Verbindung sind Vertragstests mit künstlichen Antworten sowie ein berechtigter durchgängiger Test echter Antworten auf den angekündigten Plattformen erforderlich. Bis dahin steht der Adapter sichtbar auf **geplant** oder **mit Testdaten geprüft**.

Die Vorbereitung einer gemeinsamen Schnittstelle erfüllt dieses zusätzliche Ziel noch nicht. Der vollständige Anschluss eines Betreibers umfasst auch den für Nutzer verständlichen Freigabe-, Fehler- und Löschablauf. [Architektur](ARCHITECTURE.md) und [Roadmap](ROADMAP.md) unterscheiden Vorbereitung und geprüften Betrieb.

## Eine Anwendung für unterschiedliche Nutzer und Zähler

**Energie Agent Austria soll eine fertige, veröffentlichbare, kostenlose Open-Source-Anwendung unter MIT-Lizenz werden. Jeder Nutzer verbindet seinen einen Stromzähler mit der App, sieht seinen Verbrauch und kann einen Agenten zur Beratung hinzuziehen.**

Die Anwendung soll gängige Smartmeter-Modelle und die wichtigsten Betriebssysteme schrittweise in ganz Österreich abdecken. Ausgangspunkt ist Wien, einschließlich des Wiener Iskraemeco AM550; alle neun Bundesländer und ihre Stromnetzgebiete gehören zum Gesamtziel. Sie wird nicht auf Zugangsdaten, Geräte, Verträge oder Einstellungen einer einzelnen Person zugeschnitten.

Pro Installation ist ein Zähler vorgesehen. Netzbetreiber, Verbindung, freiwillige Vertragsangaben und Agentenwahl gehören zu den Einstellungen des jeweiligen Haushalts. Veröffentlichte Programmdateien, Tests und Demo enthalten ausschließlich künstliche Beispieldaten, soweit sie Haushaltsdaten zeigen.

## Einfacher Ablauf

1. **App installieren und öffnen.** Ohne verpflichtendes zentrales App-Konto; ein getrenntes Beispiel steht zum Ausprobieren bereit.
2. **Eigenen Zähler verbinden.** Zuständigen Netzbetreiber am Anschluss direkt auswählen oder mit Bundesland/Ort als Suchhilfe finden; gegebenenfalls Modell angeben. Die App zeigt den tatsächlichen Unterstützungsstatus, bietet nur passende verfügbare Verbindungswege an und führt durch notwendige Freigaben. Der Handy-Standort ist keine Voraussetzung.
3. **Zählpunkt bestätigen.** Der Nutzer erkennt und bestätigt seinen einen Zähler. Eine Verbindung darf nicht stillschweigend den ersten gefundenen Zählpunkt übernehmen.
4. **Verbrauch ansehen.** Messdatum, Zeitpunkt des letzten Abrufs, Verzögerungen und Lücken sind verständlich sichtbar. Bei einer geeigneten freigegebenen Verbindung erfolgt die Übernahme automatisch im unterstützten Rhythmus.
5. **Agent bei Bedarf einschalten.** Er erklärt vorhandene Messwerte und gibt nachvollziehbare Vorschläge. Vertragsdaten und Preise sind freiwillig; fehlende Angaben werden nicht erfunden.

Die Bedienung soll auch ohne technisches Vorwissen möglich sein. Große Schrift, Bildschirmleser, verständliche Rückmeldungen und eine erreichbare Löschfunktion gehören zur Abnahme.

## Smartmeter-Unterstützung

Zählermodell, Netzbetreiber und Datenzugang werden getrennt behandelt. Dasselbe Modell kann je nach Betreiber eine andere Freischaltung oder Schnittstelle benötigen. Ein Betreiberzugang kann umgekehrt Daten mehrerer Modelle im selben Format bereitstellen.

- Ein gemeinsamer fachlicher Kern prüft Messwerte, Zeitstempel, Einheiten, Herkunft und Zählpunktbindung.
- Austauschbare Adapter übernehmen die jeweiligen Betreiberzugänge oder lokalen Zählerschnittstellen.
- Eine Kompatibilitätsübersicht benennt Modell beziehungsweise Modellfamilie, Betreiber, Verbindungsweg, Voraussetzungen, Plattform und Testnachweis. Der Status lautet beispielsweise **geplant**, **mit Testdaten geprüft** oder **im angegebenen Umfang mit echten Daten geprüft**.
- Ein Eintrag in dieser Übersicht oder ein funktionierender Decoder allein bedeutet noch keine einsatzbereite Verbindung. Für jede freigegebene Kombination muss der vollständige Ablauf funktionieren.
- Neue Werte benötigen einen erreichbaren Datenzugang. Eine App kann fehlende Funkschnittstellen, Freigaben oder ein gegebenenfalls nötiges Lesegerät nicht durch Programmcode ersetzen. Solche Voraussetzungen werden vor der Einrichtung erklärt.

Vorerst liegt der Schwerpunkt auf Viertelstundenwerten des Vortags. Neue Adapter dürfen später aktuellere Werte liefern; die Oberfläche muss deren tatsächliche zeitliche Auflösung und Verzögerung korrekt darstellen. Ein externer Portal-Link allein ist keine Datenanbindung. Der private Windows-Portaltest bleibt experimentell, bis Zugangsweg, Zulässigkeit, Zuverlässigkeit und echter Datenabruf geklärt beziehungsweise geprüft sind.

## Betriebssysteme

Zielplattformen sind **Android, iOS/iPadOS, Windows, macOS und Linux**. Android-Handys und -Tablets bleiben der mobile Schwerpunkt; der vorhandene Windows-11-Testweg wird parallel weiterentwickelt. Die übrigen Plattformen folgen mit eigenen nachgewiesenen Installations- und Betriebswegen.

Oberfläche, Messwertmodell und lokale Agentenlogik sollen gemeinsam nutzbar bleiben. Speicherung, Schlüsselverwaltung, Berechtigungen, Installation, Updates und Hintergrundarbeit erhalten jeweils passende Plattformadapter. Eine responsive Webseite oder ein erfolgreicher Build ersetzt keine Plattformprüfung. Mindestversionen und Funktionsunterschiede müssen ausdrücklich angegeben werden.

Den aktuellen, noch eingeschränkten Umfang beschreibt [PLATTFORMEN.md](PLATTFORMEN.md). Diese Zielplattformen sind keine Behauptung, dass heute alle Auslieferungen fertig sind.

## Daten und Agent

- Verbrauch, Vertragsangaben und Einstellungen bleiben standardmäßig lokal. Keine verpflichtende eigene Cloud und keine eingebetteten persönlichen Zugangsdaten.
- Jeder Abruf und jede Auswertung bleiben an den bestätigten eigenen Zählpunkt gebunden. Ein Zählerwechsel darf frühere Daten nicht mit einem anderen Haushalt vermischen.
- Anmeldung und Messwerthistorie haben getrennte Lebenszyklen. Geheimnisse gehören weder in Vertragsdaten noch in Exporte, Diagnoseberichte oder Beispielprofile.
- Der lokale Agent ist optional und erklärt, worauf seine Hinweise beruhen. Fehlende Messwerte, unbekannte Preise oder unbestätigte Qualität dürfen nicht zu scheinbar sicheren Empfehlungen führen.
- Ein späterer externer Agent benötigt eine getrennte bewusste Freigabe und transparente Angaben zum übertragenen Datenumfang. Eine Leseberechtigung beim Netzbetreiber erlaubt nicht automatisch die Weitergabe an einen KI-Dienst.
- Für die Einrichtung soll jeder Haushalt den Zählerzugang und den Zugang zu seinem optionalen KI-Anbieter unabhängig hinzufügen oder entfernen können. Persönliche API-Schlüssel werden einmalig im jeweiligen Bereich eingegeben, sofern der Anbieter diesen Zugangsweg für Endkundengeräte unterstützt. Der eingebaute Agent arbeitet ohne Schlüssel.
- Speicherfristen, Export und vollständige Löschung im angegebenen lokalen Umfang werden verständlich angeboten und überprüft. Fehler werden sichtbar; verspätete Antworten dürfen gelöschte Werte nicht zurückbringen.

## Bequeme Einrichtung und Nutzung in ganz Österreich

Die folgenden Komfortfunktionen ergänzen das verbindliche Projektziel. Sie werden modular umgesetzt. Ein dokumentiertes Ziel ist noch keine verfügbare Funktion. Der Verbindungsassistent ist der erste Umsetzungsschritt in 0.17.9.

Mit 0.17.10 sind die Drei-Aussagen-Übersicht, die Einfachansicht und ein begleiteter Nachtverbrauchsversuch hinzugekommen. Die Abnahme mit älteren Menschen und auf echten Geräten bleibt offen. Die Rechnungserkennung ist mit 0.17.11 als lokale, bestätigungspflichtige Anschlussvorbereitung implementiert; Android-Gerätetests bleiben offen. Mit 0.17.13 sind verschlüsselte Offline-Sicherung und bestätigte Wiederherstellung in begrenztem Umfang implementiert: Browser-Haushaltsprofil, getrennte Android-Anschlussangaben und Windows-Beispielübung. Vertrauenspersonen-Hilfe, tatsächliche Gerätekopplung, ein zweiter Passkey am vorhandenen Profil, Vorlesen und Erinnerungen bleiben geplante Erweiterungen. [Komfortfunktionen](KOMFORT.md) · [Sicherungsumfang und Grenzen](SICHERUNG.md)

| Ziel | Nutzen und Abnahmekriterium |
| --- | --- |
| Geführte Betreiberwahl und Verfügbarkeitsprüfung | Betreiber am Anschluss wählen, unterstützten Datenweg prüfen, genau einen passenden nächsten Schritt erhalten. Bundesland dient nur als Sortierhilfe. Unbekannte Betreiber und nicht unterstützte Zugänge führen zu verständlicher Hilfe. Die Prüfung unterscheidet den gebündelten App-Funktionsstand von tatsächlich bestätigter Verbindung, Berechtigung und Datenlieferung. Sie fragt vorher keine Geheimnisse ab. |
| Einrichtung später fortsetzen | Der aktuelle Schritt kann verlassen und wieder geöffnet werden. Für eine spätere Fortsetzung nach App-Neustart sollen nur ausdrücklich bestätigte Angaben im gewählten geschützten Speicher bleiben. Nach Versions- oder Betreiberwechsel wird die Verfügbarkeit erneut geprüft. Auswahl allein erteilt keine Freigabe und ändert keinen Vertrag. In 0.17.9 bleibt die Auswahl nur in der laufenden Ansicht erhalten. |
| Netzrechnung fotografieren | Die lokale Texterkennung ab 0.17.11 schlägt Netzbetreiber und Zählpunkt vor. Sie zeigt unsichere Angaben und verlangt Bestätigung, bevor das eigene Profil geändert wird. Keine heimliche Dokumentübertragung. Abnahme mit erfundenen Rechnungen verschiedener Betreiber, unlesbaren Bildern und verwechslungsfähigen Lieferantennamen. |
| Verständlicher Tages- und Wochenbericht | Höchstens drei wesentliche Hinweise mit Messdatum, Datenvollständigkeit und nachvollziehbarem Vergleich. Fehlende Werte werden nicht erfunden. Optionale Vorlesefunktion nur mit klar benannter Datenverarbeitung. Tests mit lückenhaften Tagen, Zeitumstellung und verschiedenen Schriftgrößen. |
| Kleine Sparversuche begleiten | Ein Haushalt kann eine freiwillige Änderung über einen festgelegten Zeitraum beobachten. Ausgangszeitraum, Vergleichbarkeit und mögliche andere Ursachen werden sichtbar. Der Agent behauptet aus dem Gesamtverbrauch weder ein sicher erkanntes Einzelgerät noch eine bewiesene Einsparursache. |
| Vertrauensperson hilft bei der Einrichtung | Eine ausdrücklich eingeladene Person erhält zeitlich und sachlich begrenzte Hilfe-Berechtigungen, die jederzeit widerrufbar sind. Der Haushalt sieht Umfang und Ende der Freigabe. Keine Weitergabe von Passwörtern. Abnahme umfasst Widerruf, Ablauf und parallele Sitzungen mit erfundenen Daten. |
| Handy und Tablet per QR-Code koppeln | Beide eigenen Geräte bestätigen eine kurze Kopplung. Der QR-Code enthält keine dauerhaften Zugangsdaten. Verschlüsselte Übertragung, Ablauf und Schutz vor erneuter Verwendung werden geprüft. Die Anzeige unterscheidet einmalige Kopie von laufendem Abgleich und nennt den letzten Abgleich. Ein lokaler Weg setzt gegenseitige Erreichbarkeit voraus. |
| Sicherer Gerätewechsel und Wiederherstellung | Ab 0.17.13 verschlüsselte Datei mit getrenntem Rettungscode, Vorschau und ausdrücklicher Bestätigung im dokumentierten Plattformumfang. Browser-Haushaltsprofile können mit einem neuen Passkey geschützt wiederhergestellt werden. Ab 0.17.14 unterstützt die bewusst geöffnete neue Android-Haushaltsübersicht auch Verbrauchstage, Vertrag und Einstellungen; vollständige Haushaltssicherungen sind mit der Browser-Tagesansicht austauschbar. Altprofile werden weder geöffnet noch migriert. Die Windows-Demo übt nur mit Beispieldaten. Ein zweiter Passkey am bestehenden Profil sowie die Abnahme auf frischen physischen Geräten bleiben offen. Verlust eines Geräts oder Schlüssels darf nicht durch einen ungeschützten Ersatzweg umgangen werden. |
| Einfach anzeigen und gezielt erinnern | Große Bedienelemente, lesbare Zahlen, Beschriftungen zusätzlich zu Farben und eine übersichtliche Daueransicht. Erinnerungen sind freiwillig, begrenzt und führen zu einer konkreten Handlung. Abnahme mit Tastatur, Bildschirmleser, 200 % Schrift und älteren Testpersonen auf Handy und Tablet. |

Diese Funktionen bleiben an den einen bestätigten Zähler gebunden. Eine Identitätsanmeldung, ein Passkey oder eine Hilfe-Freigabe ersetzt keine Leseberechtigung des Netzbetreibers. Für die spätere Anmeldung mit ID Austria oder EUDI gelten die gesonderten [Anmeldeanforderungen](ANMELDUNG.md).

## Historischer Umsetzungsstand der acht Komfortpunkte: 0.17.14

Stand 0.17.14: Rechnungsfoto mit Bestätigung, Prüfung der in der App verfügbaren Datenwege vor einer Anmeldung, Drei-Aussagen-Übersicht und Nachtverbrauchsversuch sind implementiert. Die Einfachansicht ist teilweise umgesetzt; Vorlesen und gezielte Erinnerungen fehlen. Verschlüsselte Sicherung und Wiederherstellung sind jetzt im [begrenzten Plattformumfang](SICHERUNG.md) implementiert und mit erfundenen Daten getestet. Ein zweiter Passkey am bestehenden Profil, physische Gerätewechsel und die Abnahme mit älteren Menschen stehen weiter aus. Vertrauenspersonen-Hilfe und tatsächlicher QR-Abgleich zwischen Handy und Tablet bleiben offen.

Die ältere Kellerstation-/Wohnungsbox-Simulation ist kein Nachweis der gewünschten Handy-/Tablet-Kopplung. Eine gespeicherte Anschlussvorbereitung ersetzt weder den vollständigen Einrichtungsfortschritt noch eine Netzbetreiber-Freigabe. Die aktuelle iPad-Prüfung betrifft die gemeinsame Web-Oberfläche in Desktop-Browser-Engines; eine native iPadOS-App und echte Gerätetests bleiben offen.

## Wann das Veröffentlichungsziel erreicht ist

Vor dem ersten Pilotbetrieb mit eigenen Daten gelten drei Anforderungen. Die Einrichtung führt von Rechnung oder Betreiberauswahl zu einer ausdrücklichen Bestätigung und zeigt bestätigte Angaben nach dem Neustart wieder an. Dauerhaft gemerkte Profile erfordern App-Verschlüsselung, und eine neue Android-Rechnungsaufnahme darf kein unverschlüsseltes temporäres Foto erzeugen. Netzgebiet und Stichtag bleiben die Grundlage für den optionalen Tarifnachschlag. Fehlende geprüfte Tarife werden als fehlend angezeigt. Für Betreiberzugang, Zusatzagent und mögliche Änderungen am Vertriebsmodell gilt der [Pilotplan für Datenschutz und Freigabe](PILOT-DATENSCHUTZ.md).

Eine Alpha oder ein erzeugter Installer erfüllt das Ziel noch nicht. Für die jeweils angekündigte Version müssen folgende Nachweise vorliegen:

1. **Eigenständige Einrichtung:** Verschiedene Nutzer können ihren einen Zähler mit eigenen Angaben einrichten, ohne Entwicklerzugänge oder Änderungen am Quellcode.
2. **Echte Daten:** Mindestens der angekündigte erste Verbindungsweg ist mit berechtigten echten Daten durchgängig geprüft. Weitere Modelle und Plattformen erhalten ihren tatsächlichen Unterstützungsstatus; Simulationen bleiben gekennzeichnet.
3. **Alltag und Fehlerfälle:** Erststart, Anmeldung, Abruf, Speicherung, Wiederöffnung, Auswertung, Verbindungsabbruch, Sitzungsablauf, Zählerwechsel und Löschung funktionieren im dokumentierten Umfang. Tests berücksichtigen Datenlücken und Zeitumstellung.
4. **Plattformnachweise:** Installation, Update, Datenübernahme aus älteren App-Versionen und Deinstallation sind auf den freigegebenen Systemen geprüft. Mobile Bedienung und Speicherung werden auch auf realen Geräten getestet.
5. **Sicherheit und Datenschutz:** Datenfluss, Speicherorte, Berechtigungen, Schlüsselverwaltung und Löschgrenzen sind dokumentiert und geprüft. Eigene lokale Angriffstests, Abhängigkeitsprüfung und ein Verfahren für Sicherheitsmeldungen und Updates gehören dazu. Rechtliche Pflichten werden für den tatsächlichen Veröffentlichungsumfang geprüft; es gibt kein pauschales Sicherheits- oder DSGVO-Zertifikat durch diese Zielbeschreibung.
6. **Nachvollziehbare Veröffentlichung:** MIT-Lizenz, Drittanbieter-Lizenzen, Bauanleitung, verständliche Nutzerhilfe, Versionsangabe, Paketprüfsummen und geeignete Herausgebersignaturen sind vorhanden. Private Daten und Geheimnisse gelangen nicht ins Repository oder in Installationspakete.
7. **Nachgewiesene österreichweite Abdeckung:** Für das vollständige Gesamtziel gelten zusätzlich die oben genannten Nachweise für alle neun Bundesländer einschließlich lokaler Netzbetreiber. Einzelne erfolgreiche Betreiberzugänge oder neun Beispiele erfüllen die flächendeckende Abdeckung noch nicht.

Die österreichweite Netzgebietsabdeckung sowie die breite Modell- und Plattformabdeckung bleiben das Gesamtziel. Einzelne geprüfte Auslieferungen sind nachvollziehbare Zwischenschritte, keine stillschweigende Verkleinerung dieses Ziels. Aktuelle Arbeiten und offene Nachweise stehen in der [Roadmap](ROADMAP.md).

## Fortschritt 5. Dezember 2026 · 0.17.44

Autorisierte Etappen: nativen Beispielabruf, bestätigten Zähler, Tageskoordinator, geprüfte RAM-Historie und lokalen Agenten verbinden; einen getrennten verschlüsselten Zugangsspeicher mit ausschließlich intern erzeugten Testgeheimnissen bauen. Der Speicher erhält eine eigene Datei und Keystore-Namensräume. Eigene Haushalte, Sicherungen und Fotoablagen enthalten diese Geheimnisse nicht. Tests erfolgen nur mit erfundenen Daten in einem neuen leeren Android-Emulator. Die abgeschlossenen Nachweise und Grenzen stehen im zugeordneten Prüfbericht.

## Fortschritt 0.17.45 · Historie und Android-Hintergrund

Dauerhafte getrennte AES-GCM-/Keystore-Beispielhistorie, feste Frist von 30 Tagen für alle Beispielmesswerte, ausdrückliche Freigabe und persistente tägliche Android-Aufgabe sind umgesetzt. Offline, Nachholen, Generation/Abbruch, Prozess- und Gastneustart sowie Löschen sind im beschriebenen Beispielumfang lokal geprüft. [Ablauf](ANDROID-HISTORIE.md) und [zugeordneter Nachweis](PRUEFUNG-HISTORIE-0.17.45.md). Für zukünftige echte Daten haben verbindliche kürzere Fristen Vorrang; die 30 Tage sind keine pauschale rechtliche Erlaubnis. Die Freigabestufen für echten API-Betrieb sind dadurch nicht abgeschlossen. Physische Geräte/OEM-Langzeitbetrieb, Einbindung in eine künftige Sicherung der echten API-Historie und die reale Konto-/Transportabnahme bleiben eigene nächste Schritte.

## Fortschritt 0.17.46 · Getrennte Historiensicherung

Die verschlüsselte Beispielhistorie erhält einen eigenen Sicherungstyp mit Datei, getrenntem Rettungscode, Vorschau und ausdrücklicher Übernahme. Er enthält nur einen festen Beispielzähler und vorhandene Tages-/Vergleichswerte. Haushalt, Vertrag, Fotos, Zugangsdaten, Geräte-Schlüssel, Jobs und Freigaben bleiben außerhalb. Ein neues Ziel beginnt pausiert; eine exakt identische Wiederholung erhält dessen lokale tägliche Einstellung. Die Implementierung ist in der [Historiensicherungsanleitung](ANDROID-HISTORIENSICHERUNG.md) abgegrenzt.

**Abnahme dieser Etappe:** Zwei leere isolierte Android-Ziele verwenden ausschließlich erfundene Werte. Datei und Code, falscher Code, beschädigte Datei, Abbruch, erneutes Öffnen, Zielkonflikt und Wiederholung ohne Duplikate werden getrennt geprüft. Tages- und Vergleichswerte halten 30 Wiener Kalendertage ein; fehlende Werte und Qualitätsangaben bleiben erhalten. Beim Export bleibt die Ausgangsautomatik unverändert, nach neuer Übernahme die Zielautomatik ausgeschaltet. Alte Antworten, eine veränderte Nutzlast oder Zielrevision sowie abgelaufene Vorschauen dürfen keine neue Übernahme bestätigen. Die Nachweise werden dem tatsächlichen Paket zugeordnet; dies ist weder eine Freigabe für echte API-Daten noch ein Ersatz für den zweiten physischen Gerätewechsel.

## Fortschritt 0.17.47 · Einfacher Ablauf und Unterbrechungen

Drei klare Einrichtungs-Schritte, freiwilliger Vertrag mit Rechnungsscan zuerst, einfache Agentenansicht, direkter Historienexport und verständliche Wiederanläufe sind im lokalen Beispielumfang umgesetzt. Unbestätigte Entwürfe erhalten keinen neuen dauerhaften Speicher. Nach einem vollständigen Schließen werden ausschließlich bewusst gespeicherte eigene Angaben nach explizitem Öffnen geladen. Fehler und unklarer Schreibabschluss führen nicht zu einer falschen Speicher- oder Löschbestätigung.

760 JavaScript-, 133 JVM-, 12 Android-Paket- und acht Runnerprüfungen, 34 Browserfälle sowie 35 native Basis- und fünf neue native Unterbrechungsfälle bestanden. Wiederholungen nicht addieren; [genauer Umfang](PRUEFUNG-ABLAUF-0.17.47.md). Echte Altprofile und Zugänge wurden nicht verwendet. Weitere Abnahmeziele: ältere Testpersonen, TalkBack/große Schrift, zweites physisches Android-Gerät, OEM-Energiesparen/Doze im längeren Betrieb, öffentliche Signierung/Updatepfad und bestätigter echter API-Pilot. Die bisherigen österreichweiten und plattformübergreifenden Ziele bleiben erhalten.


## Vorheriger Abnahmeschritt: 0.17.49 und API-Freigabe

Rechnungserkennung bei harmlosen OCR-Leerzeichen, kurze Handyabläufe, geführte Demo und einmaliges Speichern bereits geladener Beispieltage werden getrennt geprüft. Einmaliges Speichern darf keine neuen täglichen Jobs freigeben. Vorhandene Haushalte bleiben beim separaten Gerätetest unberührt. Der vollständige Weg nach der API-Freigabe ist in [API-NACH-FREIGABE.md](API-NACH-FREIGABE.md) festgehalten; Demo-Erfolge sind keine Freigabe für Echtbetrieb.
