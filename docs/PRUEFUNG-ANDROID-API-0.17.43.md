# Android-Beispielanschluss 0.17.43 prüfen

Stand: 5. Dezember 2026. **Der native Beispielanschluss ist im geprüften Android-Emulatorablauf bestanden.** Es wurden keine echten Zugangsdaten oder Betreiberanfragen verwendet. Der zulässige echte Anmeldeweg und die öffentliche API-Nutzung bleiben offen.

## Paket und Herkunft des Nachweises

| Angabe | Geprüfter Stand |
| --- | --- |
| App | Energie Agent Austria, Test-App-ID `at.energieagent.austria.test` |
| Version | `0.17.43-test`, Android-Versionscode `17043` |
| APK SHA-256 | `9f2932283f0cb956419c5b21cb9ddcdb93b2c28b75dd2bb0b9f7db125f1baf8c` |
| Signierung | Vorhandene lokale Testidentität, keine öffentliche Herausgebersignatur. APK-v2/v3-Signatur geprüft. |
| App-Dateien | Alle 41 gebündelten Oberflächendateien stimmen bytegenau mit den vorbereiteten Quelldateien überein. Das beweist keine bitidentische Java-zu-DEX-Reproduktion. |
| Installierter Stand | APK nach dem Emulatorlauf zurückgelesen; seine Prüfsumme stimmt mit dem gebauten Paket überein. |
| Manifest | Kompiliertes APK verlangt ausschließlich CAMERA. INTERNET bleibt abwesend. |
| Laufzeit | Neuer leerer AOSP-x86_64-Emulator, Android API 36; WebView `com.android.webview 133.0.6943.137`. |

## Ergebnisse getrennt nach Prüfebene

| Ebene | Ergebnis | Umfang |
| --- | --- | --- |
| JavaScript-Regressionssatz | **688 bestanden**, keine übersprungen | Vollständiger Satz `tests/*.test.cjs`, einschließlich Adapter, Einstieg, Haushalt, Sicherung und lokalen Servergrenzen. TCP/DNS-Ziele des Testprozesses sind auf Loopback begrenzt; Provider sind künstlich. |
| Host-JVM | **63 bestanden** | 44 vorhandene Speicher-/Importfälle und 19 neue native Sitzungstests, einschließlich Identitätsprüfung und konkurrierender Besitzer. Kein Android-Runtime-Beweis. |
| Python-Paketprüfungen | **12 bestanden** | Berechtigungen, Bundle-Allowlist, feste Bridgeoberfläche und vollständige Asset-Erwartung der Instrumentierungsfixture. |
| Runner-Schutz | **8 bestanden** | Instrumentierung ohne ausdrückliches Wegwerfziel verweigert; alte 25er-/28er-Nachweise genügen nicht für den neuen MainActivity-Umfang. |
| Browserabläufe | **3 bestanden** | Tatsächliche Android-HTML/CSS/Boot/Oberfläche mit erfundenem Host: vollständiger Tag, Lücken/unbekannte Qualität sowie bewusstes Lesen früherer Anschlussangaben. Kein nativer Runtime- oder TLS-Beweis. |
| Installierte Android-App | **29 bestanden** | Echter Keystore, AtomicFile, WebView und vier MainActivity-Fälle, darunter der neue native Anschlussassistent. |

Wiederholte Teilprüfungen werden nicht erneut als zusätzliche Tests gezählt. Die Zahlen werden nach Ebenen angegeben; Browser und Emulator ersetzen keinen physischen Geräteversuch.

## Beobachteter Android-Ablauf

Die Fixture startet die tatsächlich installierte MainActivity, öffnet die Demo, beginnt die native Beispielverbindung und verlangt die Wahl samt ausdrücklicher Bestätigung eines erfundenen Zählpunkts. Anschließend kommen dessen Viertelstundenwerte aus dem eingebauten nativen Fake-Transport in die vorhandene Verbrauchsübersicht und den echten lokalen Agenten. Ablesen vor Bestätigung ist gesperrt.

Nach Activity-Ende weist die alte Native-Bridge weitere Starts ab. Ein erneuter App-Start enthält keine fortbestehende native Beispielsitzung. Bei den Datenprüfungen sind sowohl kanonisches `zaehlpunktnummer` als auch der kontrollierte Alias `zaehlpunkt`, verschiedene begrenzte Hüllen und widersprüchliche Identitäten berücksichtigt.

Wiener Tage mit 92, 96 und 100 Viertelstunden, Wh/kWh-Umrechnung, fehlende Werte und unbestätigte Qualität sind auf den ausgewiesenen Ebenen geprüft. Die im Fake verwendeten Einheiten und OBIS-Codes bleiben ein unbestätigtes Profil. EST wird weiterhin als unbekannte Qualität behandelt.

## Gefundene und korrigierte Fehler

1. **Ausgegebenes natives Sitzungstoken bei sofortigem Schließen:** Die JS-Lease kannte den bereits ausgegebenen Token vor ihrer ersten Promise-Fortsetzung noch nicht. Sie erfasst ihn jetzt vor dem ersten Yield und widerruft exakt diese Ressource auch nach reentrantem Schließen oder Besitzerwechsel. Fünf zuvor rote Regressionsfälle bestehen; eine neue Sitzung mit anderem Token bleibt erhalten.
2. **Leere Oberfläche bei fehlgeschlagenem Demo-Aufbau:** Der Einstieg räumt nach Fehlern auf und zeigt die Willkommensseite mit einer festen Wiederholungsmeldung. Zwei neue Bootfälle prüfen den Fehler und den erneuten Versuch ohne Profilzugriff.
3. **Automatisches Lesen früher vorbereiteter Anschlussangaben:** Die Demo öffnet diese separate private Ablage nicht mehr beim Start. Erst ein bewusster Datenreiter-Klick liest sie; die Kennung bleibt maskiert und wird nicht in die Beispielübersicht übernommen. Standardfälle haben null private Speicherzugriffe; zwei unmittelbare Klicks lösen im gesonderten Fall genau einen Read aus.

Die begrenzte unabhängige interne Quellprüfung fand die beiden Lifecycle-/Einstiegsfehler und bestätigte deren Korrektur im Nachreview. Die fehlenden Laufzeit- und Providerabnahmen werden dadurch nicht ersetzt; es ist kein externer Gegenaudit.

## Testumgebung und Zwischenläufe

Alle Testdaten sind erfunden. Der Emulator wurde für diese Aufgabe neu erstellt und bekam einen eigenen ADB-Port. Vor Installation war die Test-App abwesend. Flugmodus war gesetzt, WLAN und mobile Daten waren abgeschaltet. Es wurde kein physisches Handy bedient. Ein Mitschnitt des gesamten Betriebssystemverkehrs fand nicht statt.

Der erste breite JavaScript-Lauf stieß bei lokalen Serverfällen auf die Socket-Sperre der Umgebung. Die Wiederholung mit ausschließlich zulässigen Loopback-Zielen besteht vollständig. Ein alter Boot-Test erwartete die ursprüngliche direkte Beispielquelle; der Fallback ohne native Fähigkeit bleibt kompatibel.

Die erste native Fixture erwartete noch eine ältere Bundle-Dateiliste und einen Katalog mit 20 statt der vorhandenen 117 Einträge. Weitere ältere MainActivity-Schritte erwarteten den früheren Gerätewechsel-Auswahlbildschirm. Die Fixture wurde an die tatsächlichen Assets und heutigen Wege angepasst, ohne App- oder Katalogdaten dafür zu ändern. Sie prüft nun den direkten Wiederherstellungseinstieg und die bewusste getrennte Demo-Sicherungsübung. Frühere fehlgeschlagene Läufe bleiben als getrennte Belege erhalten.

Im finalen Android-Lauf sind **V2 CLEANUP verified**, **MAIN ACTIVITY CLEANUP verified** und **CLEANUP verified** bestätigt. Der Instrumentierungsrunner entfernte sein eigenes Paket. Der taskgebundene Emulator und sein ADB-Server wurden anschließend beendet. Die Test-App bleibt ausschließlich im wegwerfbaren Emulatorprofil; vorhandene Emulator- und Haushaltsprofile wurden nicht getestet oder geändert.

## Weitere Abnahmen

Ein echter Schlüsselcontainer, Provider-TLS, endgültiges Token-/Headerprofil, öffentlich zugelassener Clienttyp, individuelle Haushaltsfreigabe, Rotation/Widerruf im echten Dienst und zuverlässige Android-Hintergrundarbeit sind nicht Bestandteil dieses Nachweises. Ebenso offen bleiben physische Geräte, TalkBack-/Seniorenabnahme, öffentlicher Herausgeberschlüssel, Store-Veröffentlichung und spätere Anbieteränderungen.

Ein geeigneter privater Pilotzugang setzt eine Application im Entwicklerportal und die bestätigte Support-Kontoverknüpfung voraus. Diese Demo beantragt oder versendet nichts. Siehe [Android-Anschluss](ANDROID-WIENER-NETZE.md), [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) und [API-Etappenplan](VEROEFFENTLICHUNGSPLAN.md).
