# Wiener-Netze-Anschluss auf Android vorbereiten

**Aktiver Pilotplan ab 0.17.51:** Der [sechsstufige Android-Pilot](ANDROID-PILOT.md) beginnt mit der lokalen Anschlussprüfung. Konfiguration, im Portal angebotene Werte und Übermittlung sind zunächst unbestätigte eigene Hinweise. Alle nachfolgenden historischen Beschreibungen von Session, Zugang und täglichen Jobs betreffen Beispiele; der echte Transport und seine Verbindung zum eigenen Haushalt bleiben offen. Die Nutzer-Application ist am 6. Dezember 2026 weiterhin INACTIVE beziehungsweise ohne neue Antwort. Das aktuelle Paket erhält dadurch keine neue Internetberechtigung.

**Erweiterung 0.17.45:** Die bisherigen neun Beispielmethoden werden um vier feste Historienaktionen ergänzt. Ein freiwilliger getrennter verschlüsselter Verlauf und eine tägliche Android-Systemaufgabe sind nur für Beispiele aktivierbar. Die folgenden .44-Grenzen zu flüchtigen Messwerten/Hintergrundarbeit sind historisch. [Aktueller Ablauf und Grenzen](ANDROID-HISTORIE.md).


Arbeitsstand 0.17.44, 5. Dezember 2026. Dieser Schritt verbindet einen nativen Android-Anschlusskern mit der Beispieloberfläche. **Er arbeitet ausschließlich mit erfundenen Daten.** Das APK hat weiterhin keine INTERNET-Berechtigung. Ein echter Anmeldeweg, die Annahme tatsächlicher Zugangsdaten und automatische Hintergrundabrufe sind damit nicht freigeschaltet.

## Einfacher Ablauf

1. Auf der Willkommensseite **Mit Beispieldaten ausprobieren** wählen.
2. Unter **Daten & Verbindung** die Karte **Wiener-Netze-Anschluss ausprobieren** öffnen und **Mit Beispiel verbinden** antippen.
3. Einen der zwei erfundenen Beispielzähler wählen, das Bestätigungsfeld aktivieren und **Beispielzähler bestätigen** wählen.
4. **Beispielwerte laden** wählen. Die App holt bis zu sieben Beispieltage nach. Anschließend die Verbrauchsübersicht oder den lokalen Agenten öffnen; gelesene Tage lassen sich auswählen.
5. Unter Daten **Beispiel trennen** wählen oder die Demo verlassen. Bereits angezeigte Zahlen bleiben klar Beispieldaten; die native Sitzung wird beendet.

Es gibt hier kein Passwort-, API-Schlüssel- oder Portal-Anmeldefeld. Ein Scan wird nicht als Verbrauchsverbindung ausgegeben. Die eigene lokale Einrichtung, Rechnungserkennung, Verträge, Fotos und Sicherungen bleiben getrennt verfügbar.

Die Demo liest früher bestätigte Anschlussangaben nicht mehr automatisch. Diese bleiben unter Daten nach **Früher vorbereiteten Anschluss ansehen** bewusst erreichbar und werden dort maskiert angezeigt. Ihre Anzeige verbindet keinen Zähler und setzt keinen Betreiber für den Beispielabruf voraus. Der Neustart eines eigenen lokalen Haushalts behält seinen bisherigen geschützten Ablauf.

## Getrennte Module

| Baustein | Verantwortung und Begrenzung |
| --- | --- |
| `WienerNetzeSession.java` | Nativer Sitzungskern mit austauschbarer Uhr und Transportgrenze. Der öffentliche Standardkonstruktor erzeugt ausschließlich den eingebauten Fake-Transport; es gibt keine Eingabe für echte Schlüssel oder beliebige Ziele. |
| `WienerNetzeBridge.java` | Neun feste Beispielaktionen: starten, bestätigen, Vortag oder begrenzten Tag lesen, trennen sowie Testzugang-Status, Speichern, Erneuern und Löschen. Nur begrenzte Ergebnisse oder feste Fehlercodes verlassen die Bridge. |
| `wienernetze-platform.js` | Prüft native Antworten auf genaue Felder, Größen, Tagesgrenzen, Beispielherkunft und passenden Zählpunkt. Die bestätigten Ergebniskopien bleiben in einer begrenzten flüchtigen Historie. Der vorhandene Tageskoordinator steuert höchstens sieben Tage, Lücken und begrenzte Wiederholungen. |
| `android-boot.js` | Übergibt diese Fähigkeit nur der Demo. Die eigene Haushaltsansicht erhält keinen API-Adapter. Fehlgeschlagener Aufbau kehrt mit einer festen Meldung zur Willkommensseite zurück. |
| `local-view.js` | Drei übersichtliche Einrichtungsschritte, ausdrückliche Zählerbestätigung, Abbruch und Trennen. Die bestehende Demo-Auswertung nutzt anschließend die geprüften Ergebnisse. |

Der Sitzungskern erzeugt eine neue flüchtige Sitzungskennung. Nur ein Zählpunkt aus der zuvor geprüften Liste kann bestätigt werden. Neue Besitzer, Abbruch und Trennung invalidieren alte Anfragen. Ein physischer Transportauftrag bleibt bis zu seinem tatsächlichen Ende belegt, auch wenn zwischenzeitlich eine Activity oder ein Besitzer ersetzt wurde. Dadurch werden alte Antworten und überlappende Aufträge nicht als neue Ergebnisse übernommen.

Die Zählpunktprüfung unterstützt das dokumentierte Stammdatenfeld `zaehlpunktnummer` und den bisherigen Alias `zaehlpunkt`. Beide müssen bei Doppelbelegung gültig und identisch sein. Top-Level-Liste, Einzelobjekt und ein Wrapper mit genau `$rootArray` werden begrenzt verarbeitet. Die tatsächliche Listenform des Anbieters bleibt zu bestätigen. Adresse und Gerätedaten werden nicht ausgegeben.

Messwerte tragen ausdrücklich `demo:true`. Wiener Tage mit 92, 96 und 100 Viertelstunden, Wh/kWh-Umrechnung, fehlende Werte und unbestätigte Qualität werden geprüft. Die verwendeten Einheiten und Bezugsregister sind ein **unbestätigtes Beispielprofil**, kein Beleg für den tatsächlichen Anschluss. EST bleibt vorläufig als unbekannte Qualität behandelt; aus fehlenden oder unbestätigten Werten entsteht kein bestätigter Verbrauchsvergleich.

## Schutz und Datenhaltung

- Beispielverbindung und Ergebniskopien bleiben im RAM. Es gibt keinen Eintrag der Zugangswerte in Sicherungen oder Haushaltsprofilen.
- Optional kann nach ausdrücklichem Antippen ein intern erzeugter **Testzugang** gespeichert werden. Es gibt keine Eingabe echter Zugangsdaten. `ExampleAccessVault` verschlüsselt den getrennten kleinen Datensatz mit AES-256-GCM; Android Keystore schützt den nicht exportierbaren Schlüssel. Die Datei liegt ausschließlich unter `getNoBackupFilesDir()/wienernetze-example-access-v1.enc`. Eigene Schlüssel tragen das Präfix `energie-wn-example-access-v1-`; Haushalts-/Rechnungs-/Fotoablagen werden nicht geöffnet.
- Beim erstmaligen Speichern und beim Erneuern werden ein neuer kryptografischer Schlüssel und IV erzeugt. Ein erneutes Speichern desselben vorhandenen Zugangs ist idempotent. Die Schlüsselkennung und Formatversion werden mitauthentifiziert. Atomare Speicherung und Rücklesen müssen vor einer Erfolgsmeldung gelingen. Beschädigung, fehlender Schlüssel, fremder Beispielzähler und Schreibfehler werden abgewiesen.
- **Beispiel trennen** und Beenden widerrufen die Sitzung. Ein bewusst gespeicherter Testzugang bleibt erhalten, bis **Testzugang löschen** bestätigt wurde. Beim erneuten Start muss der Beispielzähler erneut gewählt und bestätigt werden. Löschen prüft alle eigenen Dateigenerationen und Schlüssel; Fehler werden nicht als Erfolg ausgegeben.
- Eine schon begonnene atomare Speicherung kann beim Schließen bereits geschrieben sein. Die geschlossene Sitzung zeigt anschließend keinen Erfolg. Es gibt keinen riskanten Rückbau auf Verdacht; nach erneutem Start wird der tatsächliche geschützte Stand geprüft. Eine nachfolgende Löschung wartet auf den alten Auftrag und verhindert Wiederauferstehen.
- Die WebView erhält nur die feste Bridge am gebündelten App-Dokument. URL-Allowlist, CSP, gesperrte Frames sowie deaktivierte Datei-, Inhalts- und Netzwerkzugriffe bleiben bestehen.
- Die native Brücke akzeptiert keine Anmeldedaten oder Transport-URL. Die bestehende Kamera-Berechtigung ist die einzige App-Berechtigung; INTERNET bleibt abwesend.
- Der lokale Agent rechnet auf dem Gerät. Der optionale Zusatzagent bleibt eine getrennte Simulation und verlangt weiterhin bewusste Bestätigung.
- Beenden verwirft erreichbare Sitzungs- und Ergebnisreferenzen. Eine physische Löschung aller RAM-Kopien wird nicht versprochen.

## Nachweise und Grenzen

Die JVM-Tests prüfen die native Zustandsmaschine, Datennormalisierung und Nebenläufigkeit. Die JavaScript-Tests prüfen die Bridgegrenze und den Einstieg. Browserprüfungen verwenden die tatsächlichen Android-HTML-/CSS-/Boot-Dateien mit erfundenen Native-Antworten; sie sind kein Android-Runtime-Beweis. Ein separater Instrumentierungslauf kann das tatsächlich gebaute APK auf einem neuen leeren AOSP-Emulator prüfen. Aktuelle Ergebnisse und Paketprüfsummen werden im jeweils zugehörigen lokalen Prüfbericht festgehalten.

Die aktuelle Instrumentierungsfixture erwartet mit MainActivity-Opt-in **34** Prüfungen einschließlich des nativen Beispielassistenten und des neuen Zugangsspeichers. Der Basislauf umfasst 30. Ältere PASS-Nachweise mit 29 oder weniger Fällen belegen diesen neuen Umfang nicht.

Der [konkrete Nachweis für 0.17.43](PRUEFUNG-ANDROID-API-0.17.43.md) enthält das tatsächlich geprüfte APK, seine Prüfsumme, alle Prüfebenen und die bereinigten Zwischenbefunde. Der isolierte Android-Lauf mit 29 Prüfungen ist bestanden.

Keine Simulation belegt Anbieterberechtigungen, den erlaubten öffentlichen Client, TLS des späteren Providers, echten Schlüsselwechsel, Android-Hintergrundbetrieb oder ein Verhalten auf allen physischen Geräten.

## Wann der Nutzer benötigt wird

Vor einem echten Anschluss muss der Betreiber das verbindliche Token-/Headerprofil, das tatsächliche Antwortformat und die Bedingungen für eine öffentlich verteilte native App bestätigen. Die vorhandene Dokumentation beschreibt einen privaten Client-Credentials-Weg; PKCE und ein öffentlicher nativer Anmeldeweg sind noch nicht belegt.

Der Nutzer übernimmt Application-Erstellung und Kontoverknüpfung im offiziellen Portal-/Supportverfahren. Für die weitere Abstimmung reicht ein Status oder eine technische Antwort ohne Geheimnisse. Passwörter, Client-Secrets und Tokens gehören nicht in Chat, Quellcode, Screenshots oder Testberichte. Die [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) und die Etappen API-1 bis API-8 im [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) bleiben maßgeblich.

## Ergänzung 0.17.44

Die Abrufkette lautet: bewusste Zählerbestätigung → nativer Datumspfad → vorhandener Tageskoordinator → strikt geprüfte RAM-Historie → Übersicht und lokaler Agent. Ein Klick holt höchstens sieben Wiener Tage; derselbe Tag wird ersetzt statt doppelt addiert. Ohne Verbindung werden keine Werte erfunden; Teilstände behalten ihre Lücken. Ein OS-Hintergrunddienst oder dauerhafte Messwertdatenbank ist damit noch nicht gebaut. Der Testzugang ist ein eigener, optional dauerhafter Beispielspeicher. Ein Werks-/Profilbackup enthält ihn nicht.

Der [Nachweis 0.17.44](PRUEFUNG-ABRUFKETTE-0.17.44.md) ordnet das aktuelle APK den 34 bestandenen nativen Prüfungen und den übrigen lokalen Prüfebenen zu. Der Nachweis 0.17.43 oben bleibt historisch.
