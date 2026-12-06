# Wiener-Netze-Anschluss lokal prüfen

Stand: 5. Dezember 2026. **Quellstand 0.17.42 Alpha.** Geprüft wurde der korrigierte Python-Anschluss mit erfundenen Antworten sowie dessen Übergabe an die vorhandene lokale JavaScript-Auswertung. Es fand kein echter Betreiberabruf statt. Die native Android-App bleibt ohne INTERNET-Berechtigung; für 0.17.42 wurde durch diese Prüfung kein APK oder MSI gebaut oder auf einem Gerät installiert.

## Ergebnis

**112 ausgewählte Regressionstests bestanden:** 29 Python-Tests und 83 JavaScript-Tests. Darin enthalten sind sieben neue Python-Tests für Stammdaten und Serviceabläufe sowie sechs neue Tests für die Übergabe vom Python-Service an den lokalen JavaScript-Agenten. Wiederholungen und die zusätzlichen internen Codeprüfungen werden nicht nochmals zur Zahl 112 addiert.

Zusätzlich bestanden fünf Paketregressionen; ein weiterer Symlink-Test wurde wegen des fehlenden Windows-Rechts übersprungen. Die Freigabeliste umfasst 380 öffentliche Dateien und besteht die Prüfung auf lokale Links und Offline-Dateien. Die übersprungene Prüfung wird nicht als bestanden gezählt.

Der Feldnamenskonflikt ist im geprüften Modulumfang behoben: Stammdaten mit `zaehlpunktnummer` werden angenommen, der bisherige Alias `zaehlpunkt` bleibt lesbar. Beide Felder müssen bei gemeinsamer Belegung unabhängig gültig und identisch sein. Das Messwertmodell verwendet weiterhin sein eigenes Feld `zaehlpunkt`.

## Geprüfte Abläufe

| Fall | Beobachtetes Ergebnis |
| --- | --- |
| Einzelobjekt, Liste, begrenzter `$rootArray`-Wrapper | Gültige Kennungen werden normalisiert. Der Wrapper muss exakt diese eine Eigenschaft mit einer Liste enthalten. Seine tatsächliche Verwendung beim Anbieter bleibt unbestätigt. |
| Ungültige, widersprüchliche oder doppelte Kennungen | Keine Übernahme; der Adapter meldet einen festen Schemafehler. Auch ein ungültiges zweites Aliasfeld wird nicht still übergangen. |
| Mengenlimit und Hüllenverwechslung | Das gemeinsame Zählpunktlimit gilt in allen angenommenen Formen. Zusätzliche Wrapperfelder, verschachtelte Wrapper und falsche Typen werden abgewiesen. |
| Personenbezogene Stammdaten | Die erfundene Antwort enthält Adress-, Geräte- und weitere Metadaten. Nur Kennung und maskiertes Label verlassen den Zählpunktparser. |
| Vollständiger Serviceablauf | Künstlich verbinden, bei mehreren Punkten ausdrücklich einen auswählen, Vortag abrufen, Ergebnis lesen, trennen. Ein Abruf ohne Auswahl und eine abgemeldete Sitzung werden abgewiesen. |
| Wiener Kalendertag | Normale Tage mit 96 sowie Zeitumstellungstage mit 92 und 100 Viertelstunden bleiben vollständig und werden korrekt ausgewertet. |
| Lücken und geschätzte Qualität | Fehlende Messwerte bleiben Lücken. EST wird im unveränderten Tagesmodell als unbekannte Qualität behandelt; daraus entsteht kein bestätigter Vorwochenvergleich. |
| Lokaler Agent | Der tatsächlich normalisierte Python-Tag erreicht die echte JavaScript-Berechnung. Summe, Preisschätzung, deaktivierter Agent, Vorwochenvergleich und ungleiche Tagesdauer sind geprüft. |
| Optionaler Zusatzagent | Ohne bewusste Bestätigung kein Adapteraufruf. Die künstliche Übergabe enthält ausschließlich Tagesverbrauch sowie vorhandene und erwartete Viertelstunden; keinen Preis, Zählpunkt, Vertrag oder Zugang. Es ist kein echter KI-Dienst verbunden. |
| HTTP-Grenze | Die vorhandenen lokalen Tests prüfen Sitzungscookie, Herkunft/Host, fehlende Berechtigung und Modustrennung ausschließlich über Loopback mit einem künstlichen Provider. |

Die Wh-Umrechnung und OBIS-Wahl stammen aus dem bestehenden Adapterprofil. Erfolgreiche Tests mit diesen selbst erstellten Werten bestätigen keine undokumentierte Einheit, Richtung oder Datumsgrenze des echten Anbieters. Eine spätere explizite EST-Kennzeichnung und die Behandlung von Anbieter-Korrekturen bleiben eigene Aufgaben.

## Ausführung und Nachweisgrenzen

```text
python -B -m unittest discover -s tests -p test_wienernetze.py -v
node --test tests/day-analysis.test.cjs tests/agent-port.test.cjs tests/daily-read.test.cjs tests/daily-read-flow.test.cjs tests/wienernetze-demo.test.cjs tests/wienernetze-service-flow.test.cjs tests/portal-history.test.cjs tests/windows-demo.test.cjs
python -B scripts/check_release.py
```

Python und Node müssen installiert sein. Optional legt `EAA_TEST_PYTHON` den Python-Pfad für die sprachübergreifenden Tests fest. Es werden ausschließlich neu erfundene Testzugänge und In-Memory-Dienste verwendet. Die neuen Python-Tests sperren HTTPS; die Python-Unterprozesse des JavaScript-Ablauftests blockieren Netzwerk- und DNS-Versuche. Das JavaScript-Rechenumfeld besitzt keine nutzbare Netzwerk- oder Profilablage.

Beim lokalen Erstlauf blockierte die Ausführungsumgebung vier vorhandene Loopback-Tests mit Windows-Socketfehler 10013. Der vollständige Python-Lauf wurde danach mit einer zusätzlichen Sperre für alle Ziele außer Loopback wiederholt: **29 bestanden, 21 Loopback-Verbindungen, kein Versuch zu einem anderen Ziel**. Dies ist eine Prüfung des Testprozesses, kein Mitschnitt des gesamten Betriebssystemverkehrs. Der erste Lauf bleibt in den getrennten lokalen Belegen erhalten.

Die Testdateien sind Teil des öffentlichen Quellarchivs. Lokale Rohprotokolle und Ergebnis-JSON liegen getrennt vom öffentlichen Paket. Private Portaldateien, echte Zugangsdaten, native Haushaltsablagen und angeschlossene Geräte wurden nicht für diese Tests verwendet.

Ein unabhängiger interner Agent prüfte den Code und die neuen Tests statisch und meldete im begrenzten Diff keine konkreten Befunde. Das ist kein externer Gegenaudit und keine allgemeine Sicherheitsfreigabe.

## Nächste Freigabestufen

Vor einem echten Versuch sind das verbindliche Token-/Headerprofil, die tatsächlichen Antwortformen, Einheiten/OBIS und Zeitgrenzen zu bestätigen. Vor einer öffentlichen nativen App kommen individuelle Haushaltsfreigaben, getrennte geschützte Zugangsspeicher, Widerruf, Android-Transport und Hintergrundarbeit sowie Geräte-, Update-, Datenschutz- und Betriebsabnahmen hinzu. Die verbindlichen Etappen API-1 bis API-8 stehen im [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md).

Die MIT-Lizenz des eigenen Codes ist von den Anbieterbedingungen und der Freigabe der API getrennt. Der bestandene Beispielablauf beweist weder Live-Kompatibilität noch einen für beliebig viele Haushalte zulässigen Zugang.
