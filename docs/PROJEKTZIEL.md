# Verbindliches Projektziel

Stand: 3. Dezember 2026. Diese Festlegung ergänzt das ursprüngliche Projektziel und berücksichtigt die ausdrückliche Korrektur des Nutzers.

**Aktuelle Voraussetzung vor einem echten Portaltest:** Der Nutzer verlangt zuerst eine sehr hohe Sicherheit („99 %“). Ein solcher Prozentwert ist nicht seriös zugesichert. Deshalb werden zunächst ausschließlich künstliche Daten verwendet und konkrete Angriffswege, Paketstart, Speicherung und Löschung geprüft. Der aktuelle Portalweg ist noch nicht für echte Zugangsdaten freigegeben. Die nachvollziehbaren Freigabepunkte und offenen Risiken stehen in [SICHERHEITSFREIGABE.md](SICHERHEITSFREIGABE.md); bestandene Komponententests ersetzen weder die Gesamtprüfung noch ein unabhängiges Audit.

## Nächster Meilenstein: begrenzter privater Windows-Test

Der am 3. Dezember ergänzte Auftrag lautet: Den Anmeldeweg weiter absichern und den vollständigen Ablauf mit künstlichen Daten prüfen, bevor echte Portal-Zugangsdaten eingesetzt werden. Dafür gelten vier konkrete Arbeitspunkte:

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

**Die App soll eine modulare Verbindungsschnittstelle für künftige freigegebene APIs österreichischer Netzbetreiber erhalten, zum Beispiel Wiener Netze. Ein geprüfter Betreiberadapter übernimmt die Messwerte des bestätigten eigenen Zählpunkts in die gemeinsame lokale Verbrauchshistorie; der optionale Agent kann diese Werte anschließend auswerten.**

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

Mit dem persönlichen Profil sind die Einstellungen für den eigenen Zähler gemeint: Netzbetreiber, Datenverbindung, Stromanbieter, Vertrag und Agentenwahl. Eine Mehrhaushaltsverwaltung mit mehreren Profilen innerhalb derselben App ist kein Teil dieses Ziels. Der irrtümlich dafür angesetzte Umbau wurde vor Dateiänderungen gestoppt.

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
- Speicherfristen, Export und vollständige Löschung im angegebenen lokalen Umfang werden verständlich angeboten und überprüft. Fehler werden sichtbar; verspätete Antworten dürfen gelöschte Werte nicht zurückbringen.

## Wann das Veröffentlichungsziel erreicht ist

Eine Alpha oder ein erzeugter Installer erfüllt das Ziel noch nicht. Für die jeweils angekündigte Version müssen folgende Nachweise vorliegen:

1. **Eigenständige Einrichtung:** Verschiedene Nutzer können ihren einen Zähler mit eigenen Angaben einrichten, ohne Entwicklerzugänge oder Änderungen am Quellcode.
2. **Echte Daten:** Mindestens der angekündigte erste Verbindungsweg ist mit berechtigten echten Daten durchgängig geprüft. Weitere Modelle und Plattformen erhalten ihren tatsächlichen Unterstützungsstatus; Simulationen bleiben gekennzeichnet.
3. **Alltag und Fehlerfälle:** Erststart, Anmeldung, Abruf, Speicherung, Wiederöffnung, Auswertung, Verbindungsabbruch, Sitzungsablauf, Zählerwechsel und Löschung funktionieren im dokumentierten Umfang. Tests berücksichtigen Datenlücken und Zeitumstellung.
4. **Plattformnachweise:** Installation, Update, Datenübernahme aus älteren App-Versionen und Deinstallation sind auf den freigegebenen Systemen geprüft. Mobile Bedienung und Speicherung werden auch auf realen Geräten getestet.
5. **Sicherheit und Datenschutz:** Datenfluss, Speicherorte, Berechtigungen, Schlüsselverwaltung und Löschgrenzen sind dokumentiert und geprüft. Eigene lokale Angriffstests, Abhängigkeitsprüfung und ein Verfahren für Sicherheitsmeldungen und Updates gehören dazu. Rechtliche Pflichten werden für den tatsächlichen Veröffentlichungsumfang geprüft; es gibt kein pauschales Sicherheits- oder DSGVO-Zertifikat durch diese Zielbeschreibung.
6. **Nachvollziehbare Veröffentlichung:** MIT-Lizenz, Drittanbieter-Lizenzen, Bauanleitung, verständliche Nutzerhilfe, Versionsangabe, Paketprüfsummen und geeignete Herausgebersignaturen sind vorhanden. Private Daten und Geheimnisse gelangen nicht ins Repository oder in Installationspakete.
7. **Nachgewiesene österreichweite Abdeckung:** Für das vollständige Gesamtziel gelten zusätzlich die oben genannten Nachweise für alle neun Bundesländer einschließlich lokaler Netzbetreiber. Einzelne erfolgreiche Betreiberzugänge oder neun Beispiele erfüllen die flächendeckende Abdeckung noch nicht.

Die österreichweite Netzgebietsabdeckung sowie die breite Modell- und Plattformabdeckung bleiben das Gesamtziel. Einzelne geprüfte Auslieferungen sind nachvollziehbare Zwischenschritte, keine stillschweigende Verkleinerung dieses Ziels. Aktuelle Arbeiten und offene Nachweise stehen in der [Roadmap](ROADMAP.md).
