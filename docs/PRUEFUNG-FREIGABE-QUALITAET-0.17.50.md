# Prüfung: Freigabe und Messwertqualität 0.17.50

## Ergebnis und Umfang

Der lokale Beispielumfang ist am eingefrorenen Quellstand und im gebauten Android-Testpaket geprüft. Die dreistufige Übung führt durch Anschluss, Freigabe und Übersicht; anschließend bleiben Agent und verschlüsselte Sicherung erreichbar. Eine echte Zustimmung beim Netzbetreiber, ein EDA-Transport oder ein Cloud-Dienst werden damit nicht eingerichtet.

Android-Paket: `Energie-Agent-Austria-Android-0.17.50-test.apk`, Kennung `at.energieagent.austria.test`, Versionscode **17050**. SHA-256: `3ecc0362850ab975b1646164677f60caaccf41c2500508bc2af6844f2dfd2807`. Das Paket trägt das lokale Testzertifikat, keine öffentliche Herausgebersignatur. Es besitzt weiterhin keine Android-INTERNET-Berechtigung. Installation dieser Testkennung nur auf einem getrennten Testgerät; eine vorhandene Installation derselben Kennung nicht unbesehen ersetzen.

## Selbst ausgeführte Prüfungen

| Prüfung | Beobachtung | Grenze |
| --- | --- | --- |
| Vollständige JavaScript-Regression | **790/790 bestanden**, einschließlich lokaler Angriffs- und Lastfälle. | Node/V8 und synthetische Dienste, kein Beweis allgemeiner Fehlerfreiheit. |
| Native JVM-Logik | **150 PASS-Prüfungen**, darunter Qualität, verschlüsselter Transfer, Abbruch, Speicherfehler und pausierte Wiederherstellung. | Teile verwenden synthetische Ablagen; ergänzt den Emulatornachweis. |
| Build-, Freigabe- und Server-Isolation | **38 bestanden, 1 übersprungen** von 39 Python-Prüfungen. | Windows erlaubte in dieser Sitzung keine symbolischen Links für den einen Pfadtest. |
| Geführte Handyoberfläche | **9 Offline-Browserabläufe bestanden**, 360 × 705 und große Schrift, echte Android-Boot-/DOM-Dateien und WebCrypto. Warten, Ablehnung, Abbruch, Timeout, Zurück, Widerruf, Ablauf und fehlgeschlagene Trennung geprüft. | Desktop-Chromium, native Ports und Dateiauswahl simuliert; keine physische Bedienabnahme. |
| Bestehende Abläufe | Drei weitere Browser-Suiten zu Unterbrechungen, Rechnungsscan und Zählerfotos bestanden. | OCR beziehungsweise native Foto-/PDF-Ports dieser Browserfälle teilweise simuliert. |
| Gebautes Android-Paket | **35 native Prüfungen bestanden** auf einem neuen, leeren Android-16/API-36-x86_64-Emulator. Installierte Asset-Liste, realer WebView, Keystore/Dateiablage, Legacy-Canaries, Einstieg, Freigabeübung, Historie und Wiederöffnen geprüft; Testinstrumentierung danach entfernt. | Keine physischen Geräte, keine echte Kamera-/SAF-Bedienung, keine Langzeit-/Akkusparabnahme. |
| Zusätzliche Qualitätslast | **2.421 synthetische Szenarien** mit 2.952 Auswertungen; 92/96/100 Viertelstunden, jede Lückenposition, 300 Qualitätskorrekturzyklen, manipulierte Accessors und Zusatzagent-Grenzen: 0 Fehler. | Getrennter RAM-Test, nicht zu den 790 Tests addieren. Kein Betriebssystem-Netzwerkmitschnitt. |

Die Teilbereichsprüfungen überschneiden sich mit der Gesamtsuite und werden nicht zu einer künstlichen Gesamtsumme zusammengezählt. Frühere Berichte gelten weiterhin nur für ihre ausdrücklich genannten Pakete. Der aktuelle Emulator wurde mit eigener ADB-Verbindung, leerem Datenträger, ausgeschaltetem WLAN/Mobilfunk und blockiertem externem Proxy/DNS gestartet. Ein angeschlossenes privates Handy oder vorhandene Profile wurden nicht verwendet.

## Geprüfte Schutzentscheidungen

- Ein Häkchen bestätigt die Beispielangaben; erst eine passende Antwort des synthetischen Freigabeadapters führt weiter. Anfragekennung, Generation, Abbruch, Ablauf und Wiederholung verhindern die Übernahme verspäteter Antworten. Es gibt keinen gespeicherten echten Freigabestatus.
- Eine künftige Portaladresse muss eine ausdrücklich zugelassene HTTPS-Origin erfüllen. Die jetzige reine Prüffunktion öffnet keine Adresse. Echte Weiterleitungen und der Systembrowser müssen mit dem später zugelassenen Provider gesondert geprüft werden.
- `measured`, `substitute`, `provisional` und `unknown` bleiben durch Validatoren, Historie, CSV und verschlüsselte Sicherung erhalten. Wiener `VAL` bleibt gemessen; nicht belegte Zuordnungen wie `EST` werden nicht willkürlich zu L2 oder L3 erklärt.
- Vollständigkeit und Qualität stehen getrennt. Lücken bleiben Lücken. Bei nicht vollständig gemessenen Tagen erscheinen keine sicheren Spitzen-, Nacht- oder Sparhinweise. L3 und unbekannte Qualität liefern keinen Kostenbetrag. L2-Beträge bleiben eine ausdrücklich begrenzte Schätzung.
- Der simulierte Zusatzagent bekommt weiterhin höchstens genau drei Angaben und nur nach bewusstem Start bei vollständig gemessenen Tagen. Ungeeignete Tage werden bereits vor dem Adapteraufruf abgewiesen. Es gibt keinen angeschlossenen externen KI-Dienst.
- Eigene Profile, Demo, Zugänge und Cloud werden nicht zusammengeführt. Test-Altprofile blieben unverändert. Rechnungsscan, Vertragsreiter, Hausgrafik, österreichische Auswahl und Sicherungswege sind erhalten.

## Bereinigung und während der Prüfung korrigierte Punkte

`Start-Handy.cmd` führte in die ältere LAN-/Stationsoberfläche; `Start-Privater-Test.cmd` startete einen nicht für echte Zugangsdaten freigegebenen Portalprototyp. Beide Direktstarter und ihre Freigabelisteneinträge wurden entfernt. Aktuelle Anleitungen verweisen auf **Start.cmd** und die Android-Willkommensseite. Historische Berichte, Pakete, Profile, Schlüssel sowie nachvollziehbare Prototyp- und Regressionstests wurden nicht gelöscht. Übrige Stations-/Bridge-Entwicklermodi bleiben ausdrücklich historische Forschungswege und werden von `--local` getrennt.

Die Überprüfung fand eine falsche Erfolgsbestätigung bei fehlgeschlagener Beispieltrennung. Diese meldet jetzt die ausstehende Bestätigung und bietet einen erneuten Versuch an. Die neuen Android-Dateifreigaben wurden mit der Asset-Liste abgeglichen. Eine ältere Testannahme zur sichtbaren Kostenschätzung bei unbekannter Qualität wurde an die absichtliche Sperre angepasst. Abschließende Prüfungen bestanden nach diesen Korrekturen.

## Vor echten Daten und öffentlicher Freigabe offen

Dieser Bericht ist eine interne Entwicklungsprüfung und keine unabhängige Zertifizierung oder pauschale DSGVO-/Rechtsfreigabe. Echte Betreiber-/EDA-Zulassung, zulässige native Anmeldung ohne ausgeliefertes gemeinsames Geheimnis, verbindliche Fristen einschließlich Sicherung/Export, konkrete Datenschutzrollen und Information bleiben vor dem Echtpilot zu klären. Kürzere verbindliche Fristen gehen den Beispielgrenzen vor. Eine künftige Cloud-Ausgabe braucht eigene Kennungen, Speicher, Schlüssel, Verträge und Abnahmen; diese Version richtet keine Cloud ein.

Österreichweite automatische Messwertversorgung, iPadOS/macOS/Linux-Laufzeitnachweise, dauerhafte Herausgebersignierung, unabhängiger Paket-Gegenaudit, Barrierefreiheit mit älteren Menschen und Updates auf einem zweiten physischen Gerät sind mit dieser Etappe nicht belegt. Ein lokaler Datenbestand kann später direkt beim zugelassenen Betreiber aktualisiert werden; eine eigene Cloud ist dafür nicht automatisch erforderlich. Neue Messwerte ohne irgendeinen Datenweg sind weiterhin unmöglich.

[Fachlicher Ablauf](FREIGABE-UND-QUALITAET.md) · [Verbindliche Ziele](PROJEKTZIEL.md) · [Plattformen](PLATTFORMEN.md) · [Datenschutz-Pilotplan](PILOT-DATENSCHUTZ.md)
