# Android-Anschluss 0.17.64: simulierte Prüfung

6. Dezember 2026. Nur erfundene API-Antworten, Tokens und Zählpunkte. Keine vorhandene Geräteinstallation, kein Haushaltsprofil, kein Produktivdienst und kein Heimnetz wurden für diese Prüfungen geöffnet. Ein erfolgreicher simulierter Zugriff ist kein echter Datenzugang.

## Ergebnis und Umfang

Die native Vorbereitung enthält jetzt einen begrenzten GET-Transport für die im Projekt dokumentierte Wiener-Netze-API, eine strenge JSON-Auswertung, einen eigenen verschlüsselten Pilot-Zugangsspeicher und eine interne Verbindung dieser Bausteine mit der vorhandenen Tages- und Historienauswertung. Dieselbe Transportlogik wird mit künstlichen `HttpsURLConnection`-Antworten getestet.

**Die ausgelieferte App bleibt offline und bei Beispielen.** Keine INTERNET-Berechtigung, kein produktiver Verbindungsaufbau und keine neue Zugangseingabe in der WebView. `production()` verweigert den Start mit `api-approval-required`. Die neue interne Vorbereitung ist nicht als echte Verbindung in der Oberfläche freigeschaltet. Der Nutzer meldet seine Application weiterhin als INACTIVE.

Es gibt absichtlich noch keine produktive DNS-/Socket-Factory, keine offizielle native Anmeldung und keinen echten Token-Endpunkt. Ein bloßer DNS-Vorabtest mit anschließend unabhängiger Namensauflösung wäre kein sicherer Schutz gegen eine geänderte Zielauflösung. Diese spätere Grenze muss einschließlich TLS, Proxy-/Cookieverhalten, Gesamtfrist und Betriebssystemprüfung gesondert umgesetzt und abgenommen werden. Authentifizierung, Quoten, Freigaben, Datumsgrenzen, Einheiten/Register und Qualitätscodes sind vor echtem Betrieb mit dem freigegebenen Anbieterprofil abzugleichen.

## Implementierte Grenzen

- Fest erzeugte GET-Anfragen an `https://api.wstw.at/gateway/WN_SMART_METER_API/1.0/`. Kein frei eingabefähiger Host, Pfad, Redirect oder URL-Import. URLs in Antwortfeldern werden nicht besucht.
- Maximal 1 MiB Antwort, begrenzte Header, strenges UTF-8, keine Kompression und keine mehrdeutige Antwortlänge. Pro Transport ein aktiver Abruf. Teilfristen und kooperative Gesamtfrist begrenzen den simulierten Transport. Ein späterer DNS-/Factory-Aufruf braucht eine eigene wirksame Zeitgrenze.
- JSON: begrenzte Tiefe, Knotenzahl, Zeichenketten und Zahlen; doppelte Schlüssel, ungültige Unicode-Paare und angehängte Inhalte werden abgewiesen. Keine Ausführung von Text, Skripten oder Pfaden.
- Eigener Pilot-Vault mit AES-256-GCM, zufälligem IV und authentifiziertem Versions-/Profilheader. Eigener Android-Keystore-Namensraum und feste Datei unter `noBackupFilesDir` je Profil. Bestehende Beispiel-/Haushalts-/Fotoablagen werden nicht geöffnet. Secrets erscheinen weder in JavaScript-Antworten noch Fehlerursachen oder Backups.
- Ein bestätigter Zählpunkt, eine Speicherinstanz und eine aktuelle Zugangsgeneration binden jeden Abruf. Widerruf, Rotation und Schließen entwerten alte Ergebnisse. Rotation darf das bestätigte Freigabeende nicht verlängern. Lokale maximale Zeitgrenzen sind vorsichtige Produktgrenzen, keine behaupteten Wiener-Netze-Vorgaben.
- Die Gesamtkette durchläuft Transport, JSON-Decoder, Tagesvalidierung und vorhandenen Historienkern. 92, 96 und 100 Viertelstunden sowie sichtbare Lücken werden geprüft. Dieser Pfad bleibt ausdrücklich eine Simulation.

## Gefundene und korrigierte Fehler

| Kennung | Herkunft und Auswirkung | Korrektur und Nachweis |
| --- | --- | --- |
| R-01, Mittel | Vorhandener Wiener Beispielpfad: Ein geschlossener Abruf meldete Abbruch, schrieb aber noch ein Tagespaar. | Sitzungs-/Zählpunktbindung bis zum Commit weiterreichen; Speicher ohne passenden Vertrag verweigern den Schreibweg. Unabhängiger RAM-Versuch mit dem tatsächlichen Historienkern: vorher ein Schreiben, danach null. |
| R-02, Mittel im neuen Stand | Ein falscher Profilkontext konnte im zunächst gemeinsamen Pilotbackend nicht lesen, aber die gemeinsame Ablage löschen. Keine bisher ausgelieferte Funktion betroffen. | Eigener Dateiname und Schlüsselpräfix je Profil sowie Besitzerprüfung vor Löschung. Synthetische Regression erhält das fremde Backend. |
| R-03, Mittel im neuen Stand | Tokenrotation konnte ursprünglich das zuvor bestätigte Freigabeende erweitern. | Verlängerung bei Rotation abweisen; ein neuer Zeitraum verlangt eine bewusste neue Freigabe. |
| R-04, Niedrig im neuen Stand | Mehrdeutiges Antwortframing wurde zunächst akzeptiert. | Gleichzeitige Content-Length-/Transfer-Encoding-Angaben und weitere widersprüchliche Header abweisen. Erst rote, anschließend grüne Regression. |
| R-05, Niedrig im neuen Stand | Fehler beim Verbindungsabbau konnten interne Fehlermeldungen ausgeben und die Abrufsperre belegt lassen. | Bereinigung und Ticketfreigabe auch bei einer Abbauausnahme durchführen; feste Fehlercodes ohne ursprünglichen Text. Regression prüft auch den folgenden erfolgreichen Abruf. |

Die Schweregrade beschreiben diesen lokalen Prüfkontext. Die neuen Vorbereitungsfehler waren keine erreichbare echte API-Funktion und kein belegter Zugriff auf ein bestehendes privates Profil.

## Wiederholbare lokale Tests

`android/tests/run-tests.ps1` enthält die zusätzlichen JVM-Prüfungen. Kein neuer nativer Test öffnet echte Sockets oder benötigt Zugangsdaten. Die Android-spezifische Keystore-/Dateisystemhülle wird mit dem APK kompiliert; ihre reale Ausführung und Prozessunterbrechung benötigen ein getrenntes Android-Testsystem.

- Transport: 27 Testgruppen einschließlich 2.000 gemischter simulierter Anfragen, Statusfehlern, Weiterleitungen, Zeit-/Bytegrenzen und Bereinigungsfehlern.
- JSON: 10.000 deterministisch erzeugte fehlerhafte Eingaben, 1.000 gültige Wiederholungen und gezielte Struktur-/Unicode-/Zahlengrenzen.
- Pilot-Vault: 14 Testgruppen mit Korruption, Versionsfehlern, Profil-/Zählpunktverwechslung, Ablauf, Rückwärtsuhr, Rollback, Widerruf und Speicherfehlern. 1.000 Rotationen sowie 800 konkurrierende Änderungsversuche prüfen begrenzte Zustände und alte Berechtigungen.
- Gesamtkette: 200 vollständige Abruf-/JSON-/Tagesvalidierungs-/Historienzyklen sowie Sommer-/Winterzeit, fehlende Intervalle, fremder Zählpunkt, unklare Einheit, manipuliertes JSON, Widerruf während einer Antwort und fremde Sitzung.

Dies sind Wiederholungs- und Grenztests auf dem Windows-Host, keine Kapazitätszusage für ein Handy, keine mehrtägige Android-Prüfung und kein Betriebssystem-Netzwerkmitschnitt. Gefährliche Ziele wie Router-, Link-local- oder Dateiadressen bleiben Zeichenketten beziehungsweise simulierte Weiterleitungsziele. Es wurde kein Zugriff auf solche Ziele versucht. Ältere Regressionstests verwenden nur ihre lokalen Testserver.

Die Gesamtrückprüfung bestand mit 884 JavaScript-Tests, 230 erfolgreichen Python-Tests und vier ausdrücklich übersprungenen Prüfungen sowie 263 nativen PASS-Zeilen. PASS-Zeilen verschiedener Testprogramme sind keine einheitliche Zahl einzelner Assertions. Die Android-Test-APK wurde mit Versionscode 17064 kompiliert und lokal testsigniert; sie wurde in diesem Auftrag auf keinem Gerät installiert. Die erste Ausführung älterer Testserver-/Buildtests war durch Sandbox-Beschränkungen gesperrt; nach erlaubter lokaler Wiederholung bestanden die genannten Suiten. Die blockierten Erstprotokolle bleiben getrennt erhalten.

## Daybreak und Veröffentlichung

Daybreak wurde auf ausdrücklichen Wunsch geprüft. Der Dienst meldete Zugriff und erkannte das öffentliche Repository `Kubi-13/energie-agent-austria`. Die eigenständige Red-Team-Funktion meldete noch `request_access`. Hier ist kein nativer Daybreak-Scan-Kontext beziehungsweise Startwerkzeug gebunden; es wurde kein Daybreak-Prüfurteil erzeugt. Die vorliegenden lokalen Tests und Quellreviews werden deshalb nicht als abgeschlossener Daybreak-Scan bezeichnet. Ein späterer Cloudlauf muss den tatsächlich hochgeladenen Commit prüfen und dessen Revision im Ergebnis nennen.

Für GitHub wird nur die geprüfte öffentliche Freigabeliste verwendet. Private Originalrechnungen, Rohmesswerte, Zugänge, Signierschlüssel und lokale Arbeits-/Testverzeichnisse bleiben ausgeschlossen. Das APK ist eine lokale testsignierte Alpha, kein Play-Store-Release und keine zertifizierte Sicherheitsfreigabe.

## Vor einem echten Pilot weiterhin offen

1. Application aktivieren und das offiziell zulässige native Authentifizierungsprofil einschließlich Verteilung an mehrere Haushalte bestätigen; kein gemeinsames vertrauliches Entwicklersecret im APK.
2. Systembrowser-/Rücksprung- oder anderen ausdrücklich erlaubten Anmeldeweg sowie echte Netzwerk-Factory und Tokenlebensdauer/Erneuerung/Widerruf umsetzen. Ein Refresh- oder PKCE-Verfahren wird nicht erfunden.
3. Echte Daten, Speicher und Hintergrundjobs ausdrücklich vom Beispielpfad trennen; echten Quellenvertrag und Datenqualität bestätigen.
4. Gesamtkette auf einem separaten Android-Gerät mit kontrolliertem Datenverkehr und erfundenen Zugängen prüfen; danach den berechtigten einzelnen Anschluss mit Portalvergleich starten.

[Verbindlicher Pilotplan](ANDROID-PILOT.md) · [Offene Anbieterabnahme](API-NACH-FREIGABE.md) · [Datenschutz](PILOT-DATENSCHUTZ.md) · [Projektziele](PROJEKTZIEL.md)
