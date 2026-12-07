# Private Android-Pilotvorbereitung 0.17.68

> **Historischer Stand 0.17.68:** Der native Wiederherstellungsrundlauf scheiterte später nach sechs von zehn Prüfgruppen am legitimen Android-NoBackup-Systemalias. Kein Überschreiben beobachtet, Testbereinigung nachgewiesen. Weiterführung mit neuer Paketidentität: [Prüfung 0.17.69](PRUEFUNG-PILOT-0.17.69.md) und [nächste Schritte](API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md). Die älteren Angaben unten bleiben als damaliger Stand erhalten.

7. Dezember 2026. **Entwicklungs- und Prüfstand; kein gestarteter Echtpilot.**

Die Nutzerunterlagen zeigen die Anwendung „Energie Agent Austria Pilot“ mit Phase PROD und Status LIVE. API-Key und OAuth-Felder sind verdeckt; keine echten Schlüssel wurden gelesen, eingegeben oder in Tests verwendet. Der Nutzer bestätigte anschließend, dass bislang nur die LIVE-Anzeige und OAuth-Felder im Entwicklerportal bekannt sind. Die Verknüpfung zum persönlichen Smart-Meter-Konto und die separat beschriebenen Smart-Meter-Client-Credentials sind noch nicht bestätigt.

Die vorhandene Anleitung von 2022 beschreibt eine supportgestützte Kontoverknüpfung. Das Postman-Beispiel benutzt `client_credentials` am festen log.wien-Endpunkt. Die neuen Gateway-OAuth-URLs im Portal werden damit nicht gleichgesetzt. Es gibt keinen geratenen Fallback und keine Annahme eines zweiten OAuth-Tokens. Ein einzelner API-Key genügt diesem dokumentierten Anmeldeprofil nicht. Ein gemeinsames Client-Secret wird nicht ausgeliefert.

## Eingebaute Bausteine

- Eigenes privates Paket `at.energieagent.austria.pilot`; Beispielpaket und bestehende Profile bleiben getrennt. Das Pilotpaket erhält eine eigene Versionsfamilie im Register.
- Native Einrichtung mit drei persönlichen Feldern, ausdrücklich bestätigtem Zählpunkt und freiwilliger Speicherung. Zugangsdaten bleiben außerhalb von JavaScript, WebView und Sicherungen.
- Individueller Login: eigener AES-GCM-/Android-Keystore-Bereich unter `noBackupFilesDir`; 30 Tage sind ein App-Bestätigungsfenster, keine behauptete Anbieterfreigabedauer. Eine reine RAM-Anmeldung ist enger begrenzt.
- Begrenzte Token- und HTTPS-Verarbeitung. Feste Ziele, Adressbindung, Plattform-Zertifikats- und Hostnamenprüfung, mindestens TLS 1.2, keine Proxys, Cookies, Weiterleitungen oder Verbindungswiederverwendung.
- Strenger JSON-/Messwertvertrag, echte Zählpunktbindung, Wh/kWh, Qualitätsangaben, Datenlücken und 92/96/100 Viertelstunden. Beispiele werden nicht zu echten Tagen umetikettiert.
- Getrennte verschlüsselte Historie mit Korrekturen und begrenztem Nachholen. Wiederherstellung portabler Historie bleibt pausiert und stellt keine Zugangsdaten wieder her.
- Eigene tägliche Android-Jobbausteine mit generationengebundener Zustimmung, begrenzten Wiederholungen und endgültiger Pausierung bei nicht vorübergehenden Fehlern. Android darf den Ausführungszeitpunkt verschieben.
- Lokale Hinweise und native Viertelstunden-Grafik; unvollständige Tage heißen Teilmenge, fehlende Werte werden nicht zu Nullverbrauch.

**Die Netzwerkfreigabe bleibt geschlossen:** `PilotConnectionPolicy.accountProfileConfirmed()` ist fest `false`; beide APK-Varianten besitzen weiterhin keine INTERNET-Berechtigung. Kein Intent, Import, JavaScript-Aufruf oder UI-Häkchen kann dies ändern. Ein späterer internetfähiger Stand benötigt ein neues geprüftes Paket nach bestätigtem Anbieterprofil. Die vorhandenen älteren öffentlichen Production-Einstiege bleiben gesperrt.

## Bisherige lokale Nachweise

Die folgende Liste beschreibt die laufend erfassten Nachweise. Abschließende Paketprüfsummen, Android-Ausführungen und ein externer Scan werden separat zugeordnet; deren Vorbereitung wird nicht als erfolgreicher Test ausgegeben.

- 892 aktuelle JavaScript-Tests bestanden. Der lokale Aufruf wurde ausdrücklich auf die heutigen `tests/*.test.cjs` begrenzt. Ein erster zu breit suchender Lauf erfasste zusätzlich archivierte Kopien im Ausgabeordner und wurde beendet; dessen Diagnoselog wird getrennt aufbewahrt.
- Python: 253 Tests, davon 249 bestanden und vier übersprungen. Loopback-Tests liefen außerhalb der Netzwerksandbox mit eigenen Testservern. Die anfängliche Sandbox-Verweigerung lokaler Sockets ist als Umgebungsdiagnose getrennt erhalten.
- 20 Browserabläufe ausgeführt: 19 sofort bestanden. Der Status-Test hatte nach Aktivierung der einfachen Ansicht irrtümlich die dort ausgeblendete manuelle Vertragsmaske ausgefüllt. Der Test wurde korrigiert, seine bisherigen Sicherheitsprüfungen blieben erhalten. Wiederholung auf 320/412/820 Pixeln und 100/200 Prozent Schrift bestanden. Keine Produktänderung zur Aufweichung der einfachen Ansicht.
- Token-, Transport-, Daten-, Historien-, Login-, Job- und Auswertungsgrenzen haben eigene JVM-Tests mit künstlichen Verbindungen und RAM-Ablagen. Ein getrenntes Gegenlesen fand weitere Lebenszyklus- und Planungsrennen; sie werden vor Aktivierung korrigiert und gezielt nachgetestet.
- Historienlasttest: 30 verschlüsselte Tage, 1.000 Korrekturen, 1.000 Fremdzählpunktversuche, 10.000 fehlerhafte Eingaben und 200 verspätete Antworten nach Pausierung.
- Gesamtkette: sieben Funktionsgruppen, 200 gemessene Durchläufe und fünf Aufwärmdurchläufe; künstliches HTTPS → Anmeldung → Bestätigung → echte Normalisierung → AES-GCM-Historie → lokaler Agent → pausierte Wiederherstellung in neuem Profil. Auch mit 64 MiB JVM-Heap bestanden. Das sind Hostmessungen, keine Funk-, TLS-, Datenträger- oder Handygeschwindigkeiten.

## Getrennte Android-Abnahme

Die neue [Pilot-Instrumentierung](../android/pilot-instrumentation/README.md) prüft ausschließlich einen frischen Wegwerfemulator und die fest bezeichneten `.pilot`-/`.pilot.audit`-Pakete. Paketprüfsummen, Testsignatur, fehlende INTERNET-Berechtigung und geschlossene Policy sind Voraussetzungen. Vorhandene Profile oder Schlüssel führen zum Abbruch. Die Fixture erzeugt nur erfundene Daten in ihrem bewiesenen eigenen Bereich.

Kompilierung und zehn Host-Zulassungstests sind bestanden. Die tatsächliche Android-Ausführung ist separat zu dokumentieren. Eine Emulator-Keystore-Prüfung ist keine Hardwareattestation und kein physischer Handytest. Seed/Check/Cleanup mit unveränderten Ciphertextprüfsummen ist vom bloßen erneuten Aufruf eines Javaobjekts zu unterscheiden.

Die portable Historienprüfung ist außerdem **keine** Abnahme des vollständigen äußeren `.eaa-backup`-Fotoarchivformats oder seiner Bedienung. Dessen Anbindung an die neue private Historie und die Gerätewechselprüfung bleiben eigene Arbeitsschritte. Bestehende Haushalts-/Fotosicherungen werden nicht verändert.

## Vor echten Daten offen

1. Persönliche Kontoverknüpfung und aktuelle konkrete Token-/Header-/Antwortregeln bestätigen; Speicherung, Widerruf, Quoten und private Nutzung mit den Anbieterbedingungen abgleichen.
2. Endgültigen Quell-/Paketstand nach Funktionstests und Benchmark festschreiben und extern unabhängig scannen; Befunde tatsächlich lesen und behandeln.
3. Native sichtbare Einrichtung, vollständige Sicherung und Wiederherstellung, Prozess-/Neustartfälle, Speicherknappheit und kontrollierten Netzwerkverkehr am dafür vorgesehenen Paket abnehmen.
4. Erst danach bewusste persönliche Anmeldung am Gerät und ein bestätigter eigener Zählpunkt, kleinster abgeschlossener Zeitraum und Portalvergleich. Ein Sieben-Tage-Pilot beginnt erst nach bestandenem Einstieg. Weitere Haushalte, Netzgebiete und Plattformen brauchen eigene Nachweise.

[Pilotplan](PILOTPLAN-NACH-API-FREIGABE.md) · [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) · [ursprünglicher Daybreak-Befundstand](PRUEFUNG-DAYBREAK-0.17.66.md)
