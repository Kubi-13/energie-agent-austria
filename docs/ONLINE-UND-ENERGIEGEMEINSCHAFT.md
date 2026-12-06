# Modulgrenzen für Online-Konto und Energiegemeinschaft

Die Android-Startseite hat zwei unabhängig aufklappbare Einstiege. Beide sind als geplant gekennzeichnet und zeigen reine lokale Informationen. Es gibt keine Eingabefelder, keine Anfrage an einen Server und keine Freigabe von Daten. Die Android-Testversion bleibt ohne INTERNET-Berechtigung.

## Online-Konto

- Zuständig für Identität, Anmelden, Abmelden, Kontaktadresse und Wiederherstellung eines Online-Kontos. Ein späterer Adapter für den gewählten Identitätsdienst wird getrennt von der lokalen Haushaltsablage eingebunden.
- Geplanter Ablauf **Passwort vergessen?**: E-Mail-Adresse eingeben und eine neutrale Rückmeldung erhalten. Der Identitätsdienst begrenzt Anfragen und verschickt einen kurz gültigen Link zur einmaligen Verwendung. Nach erfolgreicher Zurücksetzung werden bisherige Sitzungen widerrufen. Links, Codes und Kennwörter gehören weder in App-Protokolle noch in lokale Sicherungen.
- Cloud-Speicherung ist eine gesonderte Entscheidung. Eine Anmeldung allein lädt keine bereits gespeicherten Messwerte, Zählpunkte, Verträge oder Sicherungen hoch. Die Speicher- und Freigabeentscheidung muss vor der ersten Übertragung sichtbar und widerrufbar sein.

## Energiegemeinschaft

- Eigenes Modul für die Verbindung mit einer künftigen Energiegemeinschaft. Sein Adapter übernimmt je nach System Einladung, Mitgliedschaft, Status und Beenden der Freigabe. Die lokale Geräteablage und das Online-Konto sind davon getrennt.
- Geplanter Ablauf: Einladung prüfen, Gemeinschaft und Datenempfänger anzeigen, benötigte Daten und Zeitraum nennen, bewusst bestätigen. Später muss die Person ihre aktiven Freigaben sehen und beenden können. Das Modul erhält nur die für diese Freigabe vorgesehenen Daten.
- „P2P“ benennt hier den geplanten Anwendungsbereich. Wie Daten transportiert werden und welche Betreiber- oder Gemeinschaftsschnittstelle eingesetzt wird, bleibt bis zur konkreten Anbindung offen. Es gibt noch keine Peer-Verbindung, Markttransaktion oder Abrechnung. Eine Kopplung zwischen Handy und Tablet wäre eine eigene Funktion.

Vor der Aktivierung werden die Schnittstellen, das Berechtigungsmodell und der Datenfluss mit Beispieldaten getestet. Die lokalen Wege und der Demoeinstieg sollen auch bei einer Störung eines Online-Moduls erreichbar bleiben.

## Österreich 2027 und 2028

Geprüft am 4. Dezember 2026. **Daten → Strom teilen** zeigt den Unterschied zwischen gesetzlichen Fristen und dem technischen Zeitplan.

| Grundlage | Umsetzung für Energie Agent Austria |
|---|---|
| Seit 1. Oktober 2026 gelten ElWG §§ 66–72. § 68 erlaubt gemeinsame Energienutzung zusätzlich zum bestehenden Liefervertrag. Für P2P ist der Vertrag der Beteiligten maßgeblich; eine EEG oder BEG ist ein eigener Weg. | Die App unterscheidet die Teilnahmearten. Ein künftiger Assistent erfasst Anlagen und Zählpunkte, die vereinbarte statische oder dynamische Aufteilung sowie Beginn, Änderungen und Ende. Meldungen gehen an den Netzbetreiber über den vorgesehenen Weg. [ElWG § 68](https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=20013066&Paragraf=68) · [ElWG § 70](https://ris.bka.gv.at/eli/bgbl/i/2025/91/P70/NOR40273985) |
| Die Koordinationsstelle nennt April 2027 als voraussichtlichen Termin für Betreibergrenzen überschreitende Abläufe. | Die App kennzeichnet den Termin als Planung. Vor Aktivierung muss der konkrete Zugang der beteiligten Betreiber bestätigt sein. [Koordinationsstelle: FAQ](https://energiegemeinschaften.gv.at/faqs-zum-elwg/) |
| § 9 SNE-G-V gilt ab 1. Jänner 2027. Reduktionen betreffen die zugeordnete Energie im Nahebereich. § 70 Abs. 6 definiert diesen anhand des Netzes. Der Netzbetreiber gibt binnen 14 Tagen Auskunft zum Netzanschluss. | Keine Prognose von Ersparnis aus Postleitzahl oder Anbietername. Eine spätere Berechnung braucht den bestätigten Nahebereich, die tatsächlich zugeordneten Viertelstundenwerte und die gültige Tarifverordnung. [SNE-G-V § 9](https://www.ris.bka.gv.at/Dokumente/Bundesnormen/NOR40281087/NOR40281087.html) · [ElWG § 70](https://ris.bka.gv.at/eli/bgbl/i/2025/91/P70/NOR40273985) |
| § 71 regelt Messung, Zuordnung und Datenaustausch. Pro Anlage sind bis zu fünf Teilnahmen möglich. Bis 1. April 2028 muss die Zuordnung samt Teilnahmefaktoren mehrmals täglich anpassbar sein. | Eine künftige Anbindung muss den vom Netzbetreiber bestätigten Stand und Gültigkeitszeitpunkt darstellen. Abrechnungswerte bleiben von Simulationen getrennt. Geplante Änderungen zählen erst nach Bestätigung durch die zuständige Schnittstelle. [ElWG § 71](https://ris.bka.gv.at/eli/bgbl/i/2025/91/P71/NOR40273986) |

Der Abruf von Messwerten richtet sich nach dem Zugang für den konkreten Zählpunkt. Die Android-App öffnet das von Wiener Netze verlinkte API-Portal auf ausdrückliches Antippen im Browser. Das ist der Weg zur offiziellen Schnittstelle, der Android-Testbuild verarbeitet noch keine Zugangsdaten. Ein externer Zusatzagent benötigt einen eigenen, getrennt geprüften Zugang. [Wiener Netze: Smart Meter-Webportal](https://www.wienernetze.at/de/smart-meter-webportal) · [ElWG § 58](https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=20013066&Paragraf=58)
