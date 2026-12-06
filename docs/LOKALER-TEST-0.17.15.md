# Version 0.17.15 lokal ausprobieren

Dieser Teststand ist eine **Alpha mit MIT-Lizenz**. Beginne mit erfundenen Daten auf einem Testgerät. Du brauchst weder einen Netzbetreiberzugang noch einen API-Schlüssel. Die App richtet keine echte Messwertverbindung ein. Die Hinweise des lokalen Agenten brauchen keine Cloud.

## 1. Übersicht ansehen

1. Öffne die App. Sie beginnt mit **Beispieldaten**. Der Datenstand nennt den Messtag und erklärt, dass dies keine Live-Messung ist.
2. Öffne den Verlauf und wähle einen anderen vorhandenen Tag. Datum und Werte müssen zusammen wechseln. Fehlende Viertelstunden werden ausdrücklich genannt.
3. Öffne **Agent** und lies den lokalen Hinweis. Der optionale Zusatzagent bleibt eine getrennte, ausdrücklich gestartete Simulation.

## 2. Sicherung erstellen und prüfen

1. Öffne **Daten → Sicherung öffnen**. In der Windows-Datei-Demo öffne **Sicherung mit Beispieldaten üben**.
2. Erstelle eine **Beispielsicherung**. Schreibe den Rettungscode auf und bestätige die letzten zwei Gruppen.
3. Speichere die Datei in einem lokalen Ordner. Wähle keinen synchronisierten Cloud-Ordner.
4. Wähle **Gespeicherte Sicherung prüfen**. Wähle die wirklich gespeicherte Datei neu aus und gib den Code vom Zettel ein.
5. Erwartet: **Sicherung erfolgreich geprüft** und die Angaben zum Inhalt. Die App liest oder verändert dafür kein Haushaltsprofil. Bei einer anderen Datei wird der Unterschied ausdrücklich angezeigt. Diese Prüfung ist noch keine Wiederherstellung.

Du kannst später auch **Sicherung prüfen** auswählen. Ohne den noch vorhandenen Vergleichswert kann die App die Datei entschlüsseln und ihren Inhalt prüfen, aber nicht behaupten, es sei die zuvor gespeicherte Datei.

## 3. Gerätewechsel zunächst üben

1. Übertrage nur die Beispieldatei auf ein zweites Testgerät, etwa per USB. Halte den Code getrennt bereit.
2. Öffne dort die Sicherung und wähle **Sicherung wiederherstellen**.
3. Wähle die Datei, gib den Code ein und prüfe Datum, Inhalt und Zahl der Tage.
4. Bestätige erst danach die Übernahme. Die Übung mit Beispieldaten schreibt keinen persönlichen Haushalt.
5. Prüfe die Abschlussmeldung. Bei einem eigenen Testhaushalt bietet der Assistent anschließend **Nur für diese Sitzung** oder **Auf diesem Gerät merken** an, soweit der gewählte Plattformmodus Speicherung unterstützt. Bereits gewählte dauerhafte Speicherung bleibt erhalten. Die Speicherwahl erfolgt erst nach der bestätigten Wiederherstellung.

Für eine vollständige eigene Android-Testübersicht zuerst **Daten → Eigene Übersicht öffnen** wählen. Nur hier können Verbrauchstage, Vertrag, Einstellungen und Anschlussangaben gemeinsam übernommen werden. Das frühere Android-Altprofil wird nicht automatisch geöffnet oder migriert. Für echte persönliche Daten sind die noch offenen Geräteprüfungen im Prüfbericht zu beachten.

## Lokale Pakete

- **Windows-Datei-Demo:** Im bereitgestellten Testordner **Windows-Demo/START-Demo.cmd** oder **windows/demo/index.html** öffnen. Dafür ist kein Python nötig. Sie bleibt eine Beispieldemo; eigene Haushalte werden nicht wiederhergestellt. Das getrennte Prüfen einer bewusst ausgewählten Datei bleibt schreibfrei.
- **Windows-MSI:** Ausschließlich in einer eigenen Windows-11-Test-VM installieren. Es enthält dieselbe lokale Beispieldemo und braucht kein zusätzliches Python. Ein unsignierter lokaler Testinstaller ist nicht als vertrauenswürdig signierter öffentlicher Download auszugeben.
- **Android-Test-APK:** Nur auf einem Wegwerf-Emulator oder eigenen Testgerät installieren. Bei einem bereits vorhandenen gleichnamigen Testpaket nicht deinstallieren, Speicher löschen oder unbekannte Altprofile überschreiben. Für den ersten Versuch ein leeres Ziel verwenden. Die Test-App trägt die separate Kennung `at.energieagent.austria.test` und Versionscode 17015.
- **iPad:** WebKit-Prüfungen auf Windows sind kein iPad-Gerätetest. Die lokale Web-App muss zusätzlich in Safari auf einem tatsächlichen Test-iPad geprüft werden.

## Vor einer öffentlichen Freigabe

1. Genau die ausgelieferten Paketbytes mit SHA-256 und eindeutiger Version archivieren; Testsignatur und Herausgebersignatur unterscheiden.
2. Tatsächliche Android-MainActivity, Dateidialoge, Kamera, Hintergrund-/Prozesswechsel und Geräteübertragung mit künstlichen Altprofilen prüfen. Die native Instrumentierung deckt nur ihren dokumentierten Teilumfang ab.
3. Windows-MSI in der VM neu installieren, aus dem Startmenü öffnen und von einem vorgesehenen Vorgänger direkt aktualisieren. Historische Nachweise gelten nur für ihre damaligen Pakete.
4. Reale Zugänge, externe KI-Datenübertragung und zusätzliche Plattformen gesondert prüfen. Ein bestandener Beispielablauf ist dafür keine Freigabe.

Diese Anleitung ist ein erwarteter Ablauf, kein behauptetes Testergebnis. Die tatsächlichen Resultate stehen im beigelegten **Prüfbericht 0.17.15**. [Sicherung im Detail](SICHERUNG.md) · [Freigabeprozess](VEROEFFENTLICHUNG.md) · [Native Testgrenzen](../android/instrumentation/README.md)
