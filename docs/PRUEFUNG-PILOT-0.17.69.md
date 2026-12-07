# Private Android-Pilotkorrektur 0.17.69

7. Dezember 2026. **Alias-Korrektur und begrenzte native Emulatorwiederholung bestanden; kein gestarteter Echtpilot.**

## Anlass und Auswirkung

Im vollständigen nativen Sicherungsrundlauf von **0.17.68** wurden sechs von zehn Prüfgruppen erreicht. Danach wurde die Wiederherstellung in einen leeren privaten Zielbereich abgelehnt. Die Ursache ist bestätigt: Android liefert den legitimen NoBackup-Systemordner über einen Alias; dessen absoluter und kanonischer Pfad unterscheiden sich. Die bisherige Gleichheitsprüfung behandelte diesen Systemalias wie einen unzulässigen Pfad.

Das ist ein echter Android-Fehler, den bestandene JVM-Speicherporttests nicht ausgeschlossen haben. Im beobachteten Test wurde nichts überschrieben; die Bereinigung der ausschließlich erfundenen Testdaten ist nachgewiesen. Die verbleibenden Gruppen waren damit nicht erfolgreich vollständig abgenommen. **0.17.68 bleibt unverändert als Diagnosepaket erhalten.**

[Vorbereitung und Vorbelege 0.17.68](PRUEFUNG-PILOT-0.17.68.md). Deren Host-, JVM-, Browser- und Benchmarknachweise bleiben an ihren tatsächlichen Quell-/Paketstand gebunden; sie sind keine bestandene Paketabnahme von 0.17.69.

## Korrekturumfang und Paketgrenze

Die Korrektur betrifft den vom Android-Kontext gelieferten privaten Speicherbereich in [PilotLocalArchive](../android/src/at/energieagent/austria/PilotLocalArchive.java). Der zulässige, vom Android-Kontext gelieferte Systemwurzelpfad wird vor der weiteren Verwendung kanonisch zugeordnet. Dies darf keine freien Dateipfade, fremden Profile, Dateisymlinks oder bereits belegten Wiederherstellungsziele zulassen. Eigentumsprüfung, ausdrückliche Zählpunktbestätigung und vollständige Ablehnung vor einem Teilimport bleiben erforderlich.

0.17.69 besitzt eine **neue** APK-Identität; kein bestehendes APK oder früherer Nachweis wurde überschrieben. Zielpaket ist `at.energieagent.austria.pilot`, versionCode `17069`.

| Paket | SHA256 |
|---|---|
| Ziel-APK 0.17.69 | `4ea330628b53db36356306f615f7173b76c4ae734aff22743d09eba1266b102c` |
| Zugeordnetes Prüf-/Instrumentierungs-APK | `c6db7dc9f43733f7b518d7cdfd8a5f5ee53a24f0edf524f2edf10ef01b330cc4` |

## Tatsächlich wiederholte native Nachweise

Alle folgenden Prüfungen liefen mit erfundenen Daten im isolierten Android-Emulator. Die Verzeichnisnamen beziehen sich auf die gesondert gelieferte Prüfmappe, nicht auf zusätzliche Programmdateien.

| Prüfung | Beobachtung | Nachweisverzeichnis |
|---|---|---|
| Native Basisprüfung | 10 Prüfgruppen bestanden. | `artifacts/pilot-native-0.17.69/android-pilot-audit-run-zdhj6slh` |
| Verschlüsselter Archiv-Rundlauf | Alle 10 Prüfgruppen bestanden; der frühere Aliasfall blockiert das leere Ziel nicht mehr. | `artifacts/pilot-native-0.17.69/android-pilot-audit-run-e5cpas0b` |
| Leere native Oberfläche/Lebenszyklus | 4 Prüfgruppen bestanden. | `artifacts/pilot-native-0.17.69/android-pilot-audit-run-onc7y6d1` |

**24 unterschiedliche Prüfgruppen sind keine pauschale Komplettabnahme.** Die Basis- und Archivprüfungen üben native Speicher-/Keystore-/Verschlüsselungsbausteine am zugeordneten APK. Der Archiv-Rundlauf ist keine manuelle Bedienprüfung des Android-Dateidialogs. Eine leere native Oberfläche belegt keine eingerichtete Verbrauchsübersicht, keinen echten Netzabruf und keinen vollständigen Kameraablauf.

Der gesonderte native Rundlauf überprüft unter anderem die geforderte vollständige Bestätigung vor der Wiederherstellung, Ablehnung belegter/falscher Ziele, pausierten Zielzustand sowie fehlende Anmelde-/Jobübernahme. Vorhandene produktive Profile wurden nicht als Testgrundlage verwendet. Native Emulator-Keystorebelege sind weder eine Hardwareattestation noch ein physischer Handytest.

## Neue Host- und Regressionsnachweise 0.17.69

Die folgenden neuen Läufe gehören zum Korrekturstand; sie werden nicht aus 0.17.68 übernommen. Die lokalen Ergebnisdateien werden in der Prüfmappe dem Bereich `output/pilot-0.17.69` zugeordnet.

| Prüfung | Beobachtung |
|---|---|
| Python | 255 Tests insgesamt: 251 bestanden, 4 übersprungen. |
| JavaScript | 892 Tests bestanden. |
| JVM | Alle 34 Testprogramme bestanden. |
| Browser | Alle 20 neuen Abläufe ohne Wiederholungsfehler bestanden; jeweils getrennte Kontexte und ausschließlich Simulationen. |

Der gesonderte **reine Hostbenchmark** mit 64 MiB JVM-Heap bestand sieben Funktionsgruppen, fünf Aufwärm- und 200 gemessene synthetische Pipelines: Median 6,5952 ms, P95 20,8766 ms, Maximum 86,9964 ms. Der größte abgetastete Heapstand betrug 40,853 MiB. Das ist keine RSS-/native Gesamtspeichermessung und keine Android-, Datenträger-, Funk- oder echte TLS-/Anbieterleistung.

## Weitere Nachweise weiterhin getrennt

- Die endgültige Quellarchiv-/Commitzuordnung bleibt abschließend festzuschreiben; die neuen Regressionen stehen oben. Ältere Prüfberichte bleiben davon getrennte Vorbelege.
- Getrenntes Wiederöffnen nach `am force-stop` und nach eigenem Emulatorneustart: bestanden. Beide Prüfbelege verlangen eine neue tatsächliche Prozesskennung und unveränderte Login-/Historien-Ciphertextprüfsummen. Das bestätigt die erfundenen nativen Datensätze, keine echten Hintergrundjobs oder Anbieterabrufe.

| Neustartetappe | Beobachtung | Nachweisverzeichnis in `artifacts/pilot-native-0.17.69` |
|---|---|---|
| Eigene synthetische Ausgangsdaten anlegen | Seed mit Eigentumsbeleg gespeichert. | `android-pilot-audit-run-tc2cmeyv` |
| Prozess beenden und separat wieder öffnen | Check bestanden, neue PID und unveränderte Ciphertexte. | `android-pilot-audit-run-yt42l6x8` |
| Emulator neu starten und separat wieder öffnen | Check bestanden, neue PID und unveränderte Ciphertexte. | `android-pilot-audit-run-fc7pgpp8` |
| Eigene Testablage bereinigen | Cleanup bestätigt. | `android-pilot-audit-run-foliq0w1` |

- Sichtbare SAF-Bedienung, geöffnete echte Verlaufsgrafik, vollständiger Gerätewechsel auf einem zweiten physischen Gerät und OEM-/Doze-Alltag: offen.
- Tatsächliche TLS-/DNS-Verbindung und Provider-Antworten: nicht mit dem absichtlich netzlosen APK geprüft. Künstliche Transporttests sind davon getrennt.
- Neuer unabhängiger Gegenaudit des festgeschriebenen Korrekturstands: offen.


## Anbieterzugang bleibt geschlossen

PROD LIVE im Entwicklerportal ist bekannt. Die persönliche Smart-Meter-Kontoverknüpfung und das aktuell zulässige individuelle Anmeldeprofil sind weiterhin unbestätigt. Gateway-OAuth-Felder werden nicht ungeprüft beim anderen Anmeldedienst eingesetzt. Ein API-Key allein wird nicht als vollständiger Zugang versprochen.

Die private Pilotvorbereitung bleibt **ohne INTERNET** und mit fest geschlossener Kontoprofil-Policy. Keine echten Zugangsdaten, produktiven Dienste oder fremden Profile gehören zu diesen Tests. Kein laufender Cloudscan, allgemeiner Datenschutzkonformitätsnachweis oder Sicherheitsprozentsatz wird behauptet.

[Nächste Schritte 0.17.69](API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md) · [allgemeine Support-Anfrage](WIENER-NETZE-KONTOVERKNUEPFUNG-ANFRAGE.md)
