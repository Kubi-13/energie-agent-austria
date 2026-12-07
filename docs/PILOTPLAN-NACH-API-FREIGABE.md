# Von der API-Freigabe zum privaten Android-Pilot

**Fortschreibung 0.17.68, 7. Dezember 2026:** Die Entwicklung wurde danach ausdrücklich wieder aufgenommen. Die vorgelegte PROD-Anwendung zeigt LIVE; eine persönliche Smart-Meter-Kontoverknüpfung ist weiterhin unbestätigt. Native Implementierung und Prüfungen laufen unter geschlossenem Zugang und ohne INTERNET-Berechtigung. Der heutige Arbeitsstand und die nächsten Schritte stehen in [der aktuellen Übersicht](API-PILOT-0.17.68-NAECHSTE-SCHRITTE.md) und [im Prüfbericht](PRUEFUNG-PILOT-0.17.68.md). Die folgenden Aussagen „heute“ und „aktuell“ beziehen sich auf die vorausgegangene Planungsrunde mit Ausgangsstand 0.17.67, nicht auf den danach weiterentwickelten Prüfstand.

Stand: **7. Dezember 2026** · geprüfter Ausgangsstand **0.17.67**.

Der Nutzer hat heute die API-Freigabe gemeldet. Die frühere Meldung INACTIVE ist damit als aktueller Nutzerstatus überholt. Die Mitteilung, ihre technischen Bedingungen und ihr Umfang wurden in dieser Planungsrunde noch nicht eingesehen. Die Freigabe ist kein bereits bestandener App-Abruf. Heute wurden Unterlagen und Code gelesen und dieser Plan erstellt; keine neuen Angriffstests, Geräteinstallationen, echten Zugänge oder Abrufe ausgeführt.

## Was der letzte Audit tatsächlich bedeutet

Daybreak untersuchte **0.17.64**, statisch und mit maximaler Prüftiefe. Der Lauf begann am 6. Dezember und endete am 7. Dezember 2026 um 00:29 Uhr Wiener Zeit. Der daraus entstandene aktuelle Stand ist **0.17.67**, Commit `45ec3c07725d56637080e4e5edf046eb2aa0821c`.

| Befund | Behandlung im aktuellen Stand | Noch offen |
| --- | --- | --- |
| Hoch: Datei vor Windows-Signierung austauschbar | Automatische Herausgebersignierung vollständig gesperrt. | Sicherer Signierarbeitsplatz und Paketprüfung; keine fertige Signierlösung. Für den Android-Einzelpilot kein benötigter Pfad. |
| Mittel: TLS-Annahme blockierbar | Begrenzte Worker und Zeitgrenzen; lokal nachgetestet. | Reale Betriebsabnahme bei Nutzung dieses Python-Dienstes. Der geplante direkte Android-Anschluss benötigt keinen lokalen Server. |
| Mittel: serielle Echtwerte ohne gesicherte Herkunft | Alter serieller Live-Einstieg vor Portzugriff gesperrt. | Authentisierter Datenweg vor einer Wiederfreigabe; kein benötigter Pfad des API-Piloten. |
| Mittel: globale Anmeldesperre durch Fehlversuche | Gültige Rechte zuerst, getrennte begrenzte Fehlerzähler; lokal nachgetestet. | Weitere Betriebsabnahme für später genutzte lokale Dienste. |
| Niedrig: Android-Sicherungen überlasten Speicher | Frühe Ressourcenprüfung; höchstens 8 MiB, bei wenig Speicher weniger. | Physischer Android-Speicherdrucktest und sicherer Streamingpfad für größere Archive. Zu große Dateien werden vollständig abgewiesen, keine Fotos still weggelassen. |

Alle fünf Befunde wurden lokal behandelt. **Ein neuer externer Scan von 0.17.67 fehlt; die ursprünglichen Daybreak-Befunde sind im Dienst nicht als geschlossen markiert.** Es gibt keine pauschale Sicherheits- oder DSGVO-Freigabe.

Der dokumentierte letzte Lauf meldet 892 bestandene JavaScript-Tests, 249 bestandene Python-Tests und vier übersprungene Tests sowie 264 native PASS-Zeilen unterschiedlicher Testgruppen. Windows-, macOS- und Ubuntu-CI waren erfolgreich. Das belegt die jeweiligen Tests, keinen echten Android-API-Betrieb. Das aktuelle Paket wurde in dieser Prüfserie nicht neu auf ein Gerät installiert.

## Der technische Ausgangspunkt

- Die Android-App hat weiterhin keine INTERNET-Berechtigung.
- `WienerNetzePilotConnector.production()` und `WienerNetzeHttpsTransport.production()` sperren weiterhin mit `api-approval-required`.
- Vorbereitete HTTPS-, Decoder- und verschlüsselte Zugangsspeicherbausteine sind vorhanden. Die aktive App, Historie und täglichen Jobs verwenden bisher Beispiele.
- Echte native Anmeldung, Netzwerk-Factory, reale Historien-/Jobanbindung und deren Android-Gerätenachweise sind offen.
- Ein API-Schlüssel allein ersetzt weder die dokumentierte Token-Anmeldung noch die Zuordnung zum berechtigten Zählpunkt.

## Umfang der ersten Etappe

**Ein Android-Gerät, ein vom Nutzer bestätigter eigener Wiener-Netze-Zählpunkt, nur Lesen und lokale Auswertung.** Internet dient dem direkten Anbieterabruf; eine eigene Cloud ist nicht vorgesehen. Bereits übernommene Daten sollen offline lesbar bleiben. Neue API-Werte benötigen Internet. Kein Portal-Scraping, kein externer KI-Dienst, keine Rechnungs- oder Messdaten für Training. Beispiele, Pilotdaten und bestehende Profile bleiben getrennt.

Der Stromlieferant ist vom Netzbetreiber zu unterscheiden: Eine VERBUND-Rechnung ändert nicht automatisch den für den Anschluss zuständigen Wiener-Netze-Datenweg. Eine OCR-Erkennung erteilt keine Datenberechtigung. Zählpunkt und Nutzungsrechte werden über den tatsächlichen Anbieterzugang bestätigt.

Die sieben Schritte sind geplante Arbeit, keine bereits erfolgte Freigabe:

| Nr. | To-do und Zuständigkeit | Fertig, wenn … |
| --- | --- | --- |
| **1 · Jetzt** | **Freigabe und Technik abgleichen.** Gemeinsam: Freigabe für konkrete Application/API-Version, Kontoverknüpfung und privaten Umfang bestätigen. Programmierung: vorhandene Exporte mit aktuellem Grant, Token-Endpunkt, Headern, Leserechten, Ablauf/Widerruf, Abruflimits, Zeit-/Einheitenregeln abgleichen. | Ein verbindlicher Schnittstellenvertrag liegt vor; Widersprüche aus den bisherigen Exporten sind entschieden. Persönlichen Pilot und öffentliche Verteilung getrennt bewertet. Keine Schlüssel im Chat. |
| **2** | **Eigenes Android-Pilotpaket und sichere Anmeldung.** Programmierung: eigene App-Kennung, Speicher, Keystore-Bereiche und Jobs; neue eindeutige Version. Nur die genehmigte Anmeldung implementieren. Nutzer gibt später selbst am Gerät frei. | Bestandsprofile unverändert; Zugang nur im nativen geschützten Speicher, weder in WebView noch Protokollen, Export oder Sicherung. Kein gemeinsames Client-Secret in APK/Quellcode. |
| **3** | **Abruf bis Agent vollständig anschließen.** Programmierung: echte native HTTPS-Factory, feste Anbieterziele, vertrauenswürdige System-TLS-Prüfung, keine beliebigen Weiterleitungen oder LAN-Ziele. Danach Zählpunktbindung, echte verschlüsselte Historie und begrenzte tägliche Jobs/Nachholen. | Erlaubte Antworten kommen korrekt bis zur lokalen Auswertung; 92/96/100 Viertelstunden, Wh/kWh, Register, Qualität, Lücken und Korrekturen stimmen. Fremde oder unklare Daten werden abgewiesen. |
| **4 · Vor echten Daten** | **Neuen Pilotstand mit erfundenen Daten abnehmen.** Programmierung und getrennte Sicherheitsprüfung: Stress-/Fehlertests, zwei erfundene Haushalte, ungültiges TLS, fremde Ziele, manipulierte Antworten, Rechteentzug und verspätete Antworten. Danach physisches Android: Keystore, Prozessende, Neustart, Akkusparen, Offlinezeit, Speicherknappheit, vollständige Sicherung und Löschung. | Keine Vermischung, keine Geheimnisse in Logs/Backups; kein Zugriff auf fremde Ziele. Kontrollierter Betriebssystem-Netzwerkmitschnitt, Paket- und Versionsnachweis und neuer externer Quellscan der API-Änderungen bewertet. Kritische offene Befunde sperren den Erstabruf. |
| **5 · Erstabruf** | **Gemeinsam einen abgeschlossenen Tag lesen.** Nutzer meldet sich selbst an, bestätigt genau einen Zählpunkt und startet den Abruf. Programmierung prüft lokal gegen denselben Zeitraum im offiziellen Portal. | Zählpunkt, Datum, Einheit/Register, Tagesmenge, Intervallzahl und Qualität passen. Bei fehlenden oder widersprüchlichen Angaben kein automatischer Dauerbetrieb. |
| **6 · Alltag** | **Sieben Tage begrenzt erproben.** Nutzer sieht täglich kurz nach; Programmierung wertet datensparsame Prüfnotizen aus. | Portalvergleich, Offline-/Neustartfall, Sicherung, Rechteentzug und Abschlusslöschung dokumentiert; keine offenen schweren Fehler. Danach Entscheidung über Verlängerung. |
| **7 · Danach** | **Weitere Haushalte und Veröffentlichung getrennt vorbereiten.** Vollständige geplante 14-Tage-Abnahme, zweites physisches Gerät, dauerhafte Android-Signieridentität, Updatepfad, Hilfe, Datenschutz, Meldeweg und Nutzungsrechte prüfen. | Freizugebendes Paket unabhängig bewertet. Für Netz Niederösterreich und weitere Betreiber gibt es jeweils einen eigenen genehmigten und getesteten Datenweg. iPadOS/Windows/Linux werden separat abgenommen. |

### Entscheidung beim Anmeldeverfahren

Wenn Wiener Netze öffentliche native Anmeldung unterstützt, wird genau dieses genehmigte Verfahren verwendet. Bei OAuth über den Systembrowser gehören PKCE und Rücksprungprüfung zum passenden Sicherheitsprofil. Die vorhandenen Unterlagen belegen diesen Anbieterweg bisher nicht.

Falls nur individuelle Client-Credentials vorgesehen sind, klären wir deren zulässige Nutzung je privatem Nutzer/Gerät und schützen sie nativ. Ein individueller privater Zugang wird nicht zum gemeinsamen Massenzugang. Ist für die gewünschte Verteilung ein vertraulicher Server zwingend, entsteht daraus keine heimliche Cloud: Der lokale Weg braucht dann eine gesonderte Entscheidung oder eine andere genehmigte Lösung.

Ein mit allen APKs ausgeliefertes gemeinsames Secret kann nicht als vertraulich gelten. Siehe [RFC 8252, Abschnitt 8.5](https://www.rfc-editor.org/rfc/rfc8252#section-8.5). Unterstützte Anmeldeverfahren und Bedingungen entscheidet die konkrete Anbieterfreigabe, nicht dieser Standard allein.

### Der geplante einfache Ablauf in der App

Willkommen → Lokal starten → Wiener Netze wählen → offiziellen Zugang freigeben → eigenen Zählpunkt bestätigen → ersten verfügbaren abgeschlossenen Tag prüfen → Verbrauchsübersicht → lokalen Agenten freiwillig einschalten → tägliche Aktualisierung bewusst aktivieren → verschlüsselte Sicherung.

Die Übersicht zeigt dauerhaft Datenherkunft, tatsächlich vorhandenen Messtag, letzte erfolgreiche Aktualisierung und Datenlücken. Eine Bildschirm-Hausgrafik darf nicht den Eindruck tatsächlich gemessener PV-/Batterieflüsse erwecken, wenn diese nur simuliert sind. Für diesen API-Piloten versprechen wir keine Livewerte und keine exakte tägliche Abrufuhrzeit unter Android-Akkusparen.

### Die erste Woche beginnt erst nach bestandenem Erstabruf

| Zeitpunkt | Geplante Prüfung |
| --- | --- |
| Tag 0 | Bewusst freigegebener einzelner Tag; Vergleich mit Portal; erst dann tägliche Aktualisierung einschalten. |
| Tag 1–3 | Tagesverbrauch, Intervalle, Qualitätsangaben, tatsächliche Lieferverzögerung und Berichtigungen vergleichen. |
| Tag 4 | Kontrollierte Offlinezeit und Neustart; begrenzt nachholen, keine doppelten Werte. |
| Tag 5 | Vollständige verschlüsselte Sicherung; Wiederherstellung in getrennter Testinstallation; keine automatische Übernahme von Zugängen. |
| Tag 6 | Abmelden/Widerruf; keine neuen Abrufe, keine verspätete Speicherung und keine unberechtigte Erneuerung. |
| Tag 7 | Abschluss prüfen, vereinbarte Pilotkopien löschen und Fortsetzung entscheiden. Keine automatische Pilotverlängerung. |

## Daten- und Abbruchregeln vor Start

- Zweck: eigener Verbrauch und freiwillige lokale Hinweise. Keine Weitergabe an externen Agenten, eigene Cloud oder Training.
- Echte Messreihen und Rechnungen bleiben im privaten Gerät beziehungsweise bewusst gewählten verschlüsselten Backup; nicht in GitHub oder öffentlicher Auditmappe. Prüfberichte enthalten nur notwendige Statusangaben.
- Berechtigungsdauer, Aufbewahrung und Löschung einschließlich Export-/Backupkopien werden vor Start mit den aktuellen konkreten Anbieterbedingungen abgeglichen. Die allgemeinen Portalbedingungen waren am 7. Dezember im Web-Lesewerkzeug nicht lesbar; daraus wird keine aktuelle rechtliche Bestätigung abgeleitet. Bereits angenommene Fristen dürfen nicht ungeprüft übertragen werden.
- Abbruch bei falscher Zählpunktzuordnung, unbekannter Einheit, Datenvermischung, Geheimnis in Protokoll/Export, fremdem Netzwerkziel oder Speicherung nach Widerruf. Keine automatische Reparatur durch Übernahme unklarer Werte. Das Löschen lokaler Daten löscht nicht pauschal das offizielle Anbieter-Konto; Anbieterwiderruf und lokale Löschung sind getrennt zu bestätigen.
- Der aktuelle 8-MiB-Android-Backuplimit wird vor der Dateiauswahl erklärt und am Gerät getestet. Ein Archiv wird vollständig wiederhergestellt oder abgewiesen; keine stillen Teilimporte.

## Wann der Nutzer benötigt wird

1. **Nach Durchsicht dieses Plans:** Freigabeumfang und offizielle aktuelle Anmeldebeschreibung klären. Es reichen zunächst nicht geheime Status-/Verfahrensangaben oder offizielle technische Links; keine Schlüssel, Tokens, Passwörter oder Zählpunktnummern im Chat.
2. **Beim physischen Gerätetest:** Testgerät entsperren und erforderliche Android-Dialoge selbst bestätigen, ausschließlich mit Beispielen.
3. **Nach technischer Abnahme:** Offizielle Anmeldung und eigenen Zählpunkt persönlich am Gerät bestätigen; anschließend die kurze Wochenkontrolle.

## Grundlage und Nachweise

- [Dokumentierter Abschluss 0.17.67](PRUEFUNG-QUELLFREIGABE-0.17.67.md) und [Daybreak-Maßnahmen](PRUEFUNG-DAYBREAK-0.17.66.md).
- `output/android-api-0.17.67/final-status.json`: paketbezogene lokale Nachweise, keine neue Prüfung dieser Planungsrunde.
- `android/AndroidManifest.xml`; `WienerNetzePilotConnector.java`; `WienerNetzeHttpsTransport.java`; `MainActivity.java`; `ExampleHistoryController.java`: gelesener tatsächlicher Android-Einstieg.
- [Wiener Netze: Smart-Meter-Webportal](https://www.wienernetze.at/smart-meter-webportal): offizieller Verweis auf Kund*innen-API, Portal und Datenexport; am 7. Dezember 2026 geprüft. Die öffentliche Seite bestätigt nicht die persönliche Freigabe.
- [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md), [bisheriger Pilotplan](ANDROID-PILOT.md) und [Datenschutzplanung](PILOT-DATENSCHUTZ.md). Frühere datierte INACTIVE-Meldungen sind historische Nachweise.

**Nächste Arbeit nach der Planung: Schritt 1. Kein echter Abruf oder Anmeldedialog wurde heute gestartet.**
