# Lokale Datenfreigabe und Messwertqualität

Stand: **6. Dezember 2026 · Vorbereitung 0.17.50**. Dieses Dokument trennt die neue lokale Beispielübung, den fachlichen Zielablauf und offene Voraussetzungen für echte Daten. Die zugehörigen Prüfberichte benennen die tatsächlich getesteten Dateien. Es gibt weiterhin keine flächendeckend verbundene österreichische Messwertanbindung.

## Der einfache Weg für den Haushalt

1. **Anschluss prüfen.** Rechnung fotografieren oder einen vorhandenen Anschluss öffnen. Die App schlägt Zählpunkt und Netzbetreiber vor. Du bestätigst die Angaben. Eine zusätzliche Modellangabe bleibt freiwillig, soweit der Datenweg sie nicht benötigt.
2. **Freigabe verstehen.** Die App erklärt, welche Verbrauchswerte sie erhalten soll, wofür und wie lange. Der lokale Agent bleibt freiwillig. Diese Zustimmung umfasst weder Vertragsänderungen noch Fernsteuerung, externe KI oder Cloud-Nutzung.
3. **Beim Netzbetreiber bestätigen.** In einem später zugelassenen echten Verfahren öffnet sich die offizielle Freigabe im Systembrowser. Ein Passwort wird im offiziellen Portal eingegeben. Die App darf einen geöffneten oder zurückkehrenden Browser nicht als Zustimmung auslegen.
4. **Bestätigung abwarten.** Erst eine geprüfte positive Antwort für denselben Haushalt, Zählpunkt, Zweck und Zeitraum macht den echten Datenweg verfügbar. Abbruch, Ablehnung, Ablauf und Widerruf zeigen einen verständlichen nächsten Schritt. Bereits gespeicherte Werte sind keine neue Datenlieferung.
5. **Verbrauch mit Qualität ansehen.** Messtag, letzter Abruf, fehlende Werte und Qualitätsangabe bleiben erkennbar. Ein Vollständigkeitssymbol ersetzt keine Qualitätsangabe.

**Was 0.17.50 davon übt:** Eine lokal gekennzeichnete Freigabe mit erfundenen Daten. Es werden keine echten Freigaben erteilt, Portalkonten verbunden oder EDA-Nachrichten versandt. Der normale eigene Haushalt und Beispielansichten bleiben getrennt. Ein QR-Code am Smartmeter hilft gegebenenfalls bei der Identifikation; er überträgt damit noch keine Verbrauchswerte und erteilt keine Leseberechtigung.

## Gemessen, ersetzt oder noch unklar

| Kennung | Verständliche Bedeutung | Grenze der Auswertung |
| --- | --- | --- |
| **L1 · gemessen** | Der Wert stammt aus einer Messung. Auch gemessene Werte können später berichtigt werden. | Für Aussagen über einen Tagesverlauf müssen zusätzlich Zeitraster, Vollständigkeit und Vergleichbarkeit passen. |
| **L2 · Ersatzwert** | Ein verlässlich bewerteter Ersatzwert, der auch abrechnungsrelevant sein kann. | Eine passende Tagesmenge beweist nicht den tatsächlichen Zeitpunkt einer Lastspitze oder eines Nachtverbrauchs. |
| **L3 · vorläufig** | Ein vorläufiger beziehungsweise unzuverlässiger Ersatzwert. | Keine verlässliche Kosten-, Einspar- oder Lastspitzenaussage. |
| **Unbekannt** | Es liegt keine belegte Qualitätsangabe vor. | Nicht als gemessen behandeln. Ein alter Datensatz erhält durch ein App-Update keine höhere Qualität. |

Im Fachmodell entsprechen diese Stufen `measured`, `substitute`, `provisional` und `unknown`. Importierte offizielle Kennungen dürfen nur anhand einer geprüften Fassung übersetzt werden. Unbekannte Kennungen werden nicht stillschweigend freigegeben.

Die Auswertung prüft Qualität und Vollständigkeit getrennt. Bei Ersatzwerten oder unbekannter Qualität unterbleiben sichere Aussagen über Lastspitzen, Nachtverbrauch und Sparversuche. Ein mit L2 berechneter Betrag muss als Schätzung erkennbar bleiben. Bei L3 oder unbekannter Qualität ist keine verlässliche Kostenschätzung vorgesehen. Eine gleichbleibende kWh-Zahl mit neuer Qualität ist eine inhaltliche Korrektur und darf nicht als identisches Duplikat verschwinden.

Die Datenhaltung muss außerdem Register, Richtung, Einheit, Intervall und Herkunft erhalten. Ein Tageswert wird nicht in erfundene Viertelstunden zerlegt; eine Lücke ist nicht null. Bezug, Produktion, Restnetzbezug und zugeordnete Energie einer Energiegemeinschaft bleiben getrennt. Beispielsweise sind P.01 und G.01 keine beliebig addierbaren Gesamtverbräuche. Die Codesammlung von 2020 ist kein vollständiger aktueller Freigabekatalog.

## Welche österreichischen Unterlagen gelten wofür?

Die Fachrecherche und die vom Nutzer übergebenen PDFs wurden am **5. Dezember 2026** zugeordnet. Sie sind Quellenmaterial mit unterschiedlichem Stand, keine rechtliche Freigabe dieser App.

| Unterlage oder Prozess | Verwendung im Projekt | Nicht daraus ableiten |
| --- | --- | --- |
| Nationale Praxis AT, Version 1.2 vom 20.02.2026 | Zielrollen, Einwilligung, Datenfluss und Begriffe prüfen. | Ältere dort genannte CM-Versionen ersetzen keine später gültigen Prozessfassungen. Ein REST-Beispiel der EU-Referenzspalte ist kein österreichweiter Smartphone-Zugang. |
| [CM_REQ_ONL01.50](https://www.ebutilities.at/prozesse/724) und [CM_REQ_OFF01.50](https://www.ebutilities.at/prozesse/725), gültig ab 05.10.2026 | Vorlage für spätere bestätigte Online-/andere Freigabewege, jeweils mit zugelassenem Transport und Marktrolle. Eine Online-Anfrage kann nach dem beschriebenen Prozess zunächst ohne Zählpunkt beginnen. | Keine automatische EDA-Teilnahme oder berechtigte Übertragung allein durch Prozesskenntnis. „Offline-Freigabe“ bedeutet nicht, dass die App neue Portalwerte ohne Datenübertragung erhält. |
| [CM_REQ_OFF_QR01.30](https://www.ebutilities.at/prozesse/552) | Historischer Prozess mit dokumentiertem Ende am 01.01.2027, 00:00 Uhr Europe/Vienna. | Kein dauerhaft zugesagter App-QR-Freigabeweg ohne bestätigten Nachfolger. |
| [CR_MSG03.30](https://www.ebutilities.at/prozesse/729), ConsumptionRecord | Modell für berechtigt zugestellte Energiedaten und deren Qualitäts-/Registerangaben. | Keine freie Messwertabfrage über den öffentlichen Prozesskatalog. |
| DeviceType 202610 | Geräteart und Konfiguration einordnen. IME kann tägliche oder monatliche Übertragung haben; IMS liefert Tageswerte. | Keine Marke-/Modellliste, keine Echtzeitgarantie, keine Steuerungsberechtigung. |
| Ersatzwertbildung, Finalversion 15.02.2024, darin gültig ab 07.10.2024 | L1/L2/L3, unsichere zeitliche Verteilung und spätere Qualitätskorrekturen berücksichtigen. | Keine ungeprüfte Übernahme alter Fristangaben als für jede Veröffentlichung 2026/2027 gültiges Recht. |

Die zentrale Registrierung von Marktrollen wird laut der zugeordneten Recherche seit 5. Oktober 2026 über [ebUtilities](https://www.ebutilities.at/) in Zusammenarbeit mit [EDA](https://www.eda.at/) geführt. Eine mögliche Rolle des Projektbetreibers, Teilnahmebedingungen, Kosten und Transport sind vor einer tatsächlichen EDA-Anbindung zu klären. Der normale Haushalt soll für die App keine eigene technische Marktrolle beantragen müssen. Öffentliche Kataloge enthalten Dokumentationsmetadaten, keine privaten Zählerdaten.

Weitere Verfahren werden nur bei belegter Notwendigkeit hinzugefügt. Insbesondere begründet die Existenz einer Stammdatenanfrage keine Berechtigung als Endkundendienstleister. Ein geregelter späterer Nachabruf fehlender Perioden ist an bestehende Freigaben, Prozessfristen und Anbieterlimits gebunden; hektische Hintergrundwiederholungen sind kein Ersatz.

## Voraussetzungen vor einem echten Freigabeweg

- Ein für die konkrete Ausgabe zugelassener Datenzugang: Marktrolle oder direkter Betreiberzugang, Nutzungsbedingungen, Anmeldeverfahren, Leseumfang und Kosten sind geklärt. Ein privates API-Client-Secret wird nicht als gemeinsames Geheimnis an alle Nutzer verteilt.
- Eine gegebenenfalls gelieferte `PortalApprovalURL` wird nur nach geprüfter Herkunft über eine ausdrücklich zugelassene HTTPS-Adresse im Systembrowser geöffnet. Keine frei eingegebene URL, WebView-Anmeldung oder Protokollierung von Zugangscodes. Vor dem echten Einbau werden URL-Prüfung, Weiterleitungen, Ablauf, wiederholte Antworten und falsche Zählpunktzuordnungen angegriffen und geprüft.
- Anfrage, Antwort und Freigabe sind an Nutzer, Zählpunkt, Zweck und Laufzeit gebunden. Ein gespeicherter Probe-Status kann keine echte Autorisierung herstellen. Alte Antworten nach Widerruf, Wechsel oder Löschung bleiben wirkungslos.
- Messzeitraum, Ende des Datenzugangs und verbindliche Löschfrist sind getrennte Felder. Ein früheres Ende einer Pflichtfrist geht den 30 Tagen der Beispielhistorie vor. Auswirkung auf Cache, Export, Sicherung und Wiederherstellung ist zu prüfen; ausgelagerte Kopien können von der App nicht heimlich zurückgerufen werden.
- Datenschutzrollen, Rechtsgrundlage, Informationspflichten, Betroffenenrechte und Datenweitergabe werden für den tatsächlichen Umfang beurteilt. Eine Freigabe beim Netzbetreiber ersetzt keine Zustimmung zur externen KI und keine vollständige Datenschutzprüfung.
- Der konkrete Betreiberweg wird zuerst mit erfundenen Daten und danach in einem vereinbarten, berechtigten Pilot geprüft. Breite Plattform- oder Österreich-Abdeckung wird nur nach ihren jeweiligen Nachweisen zugesagt.

## Lokale Ausgabe und Cloud bleiben getrennt

Die lokale Ausgabe speichert und analysiert auf dem Gerät. Eine später zugelassene direkte Abfrage beim Betreiber kann Internet benötigen; sie setzt keine eigene Cloud voraus. Der aktuelle Android-Teststand besitzt keinen echten Providertransport.

Eine mögliche Cloud-Ausgabe bekommt eigene App-/Paketkennungen, Ursprünge, Konten, Datenspeicher, Schlüssel und Hintergrundaufgaben. Lokale Haushalte, Vertragsdaten, Fotos, Historien und Sicherungen werden weder geteilt noch automatisch hochgeladen oder migriert. Wiederverwendbarer zustandsloser Fachcode ist von persönlichen Datensätzen zu unterscheiden. Neue Cloud-Verträge, Einwilligungen und Fristen wären ein eigener Arbeitsschritt; mit 0.17.50 wird kein Cloud-Dienst eingerichtet.

## Vor der Weitergabe offen

Die Beispielprüfung belegt ausschließlich ihre beschriebenen Szenarien und Pakete. Echte Betreiber-/EDA-Teilnahme, verbindliche Fristabbildung für reale Daten, rechtliche Beurteilung des tatsächlichen Angebots, unabhängige Sicherheitsprüfung, Langzeitbetrieb, zweite physische Geräte und breite Plattformnachweise bleiben eigene Abnahmen. Die aktuelle Etappe darf als lokal geprüfte Alpha mit Beispieldaten bezeichnet werden, sobald deren konkrete Prüfungen bestanden sind; sie ist keine pauschale Echtbetriebsfreigabe.

[Verbindliche Ziele](PROJEKTZIEL.md) · [Kompatibilität](KOMPATIBILITAET.md) · [Plattformen](PLATTFORMEN.md) · [Datenschutz-Pilotplan](PILOT-DATENSCHUTZ.md)
