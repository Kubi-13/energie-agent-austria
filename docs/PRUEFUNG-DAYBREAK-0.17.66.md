# Daybreak und lokale Maßnahmen 0.17.66

7. Dezember 2026. Der zusätzlich beauftragte Daybreak-Cloudscan maximaler Prüftiefe untersuchte den öffentlichen Commit `bca8d0319582c5768d770fe37a518dbd7a65d538` / 0.17.64. Er ist abgeschlossen und meldet fünf Befunde: einen hohen, drei mittlere und einen niedrigen. Die drei Originalartefakte wurden lokal mit ihren Dienstdigests abgeglichen; keine Ausgabewarnung. Der Lauf war rein statisch, ohne ausgeführte Exploits, Geräte-, Betreiber-, Signier- oder Netzwerkprüfungen. Er ist kein vollständiger Scan der abweichenden 0.17.66.

## Maßnahmen und Grenzen

| Befund | Auswirkung und Voraussetzung | Maßnahme |
| --- | --- | --- |
| Hoch: Windows-Signier-Staging | Ein anderer schreibberechtigter Principal am frei gewählten Staging-Vorfahren kann die Datei vor SignTool ersetzen. Diese ACL-Voraussetzung wurde am privaten Rechner nicht behauptet oder durch eine echte Signierung geprüft. | CLI, direkter Builder und PowerShell-Einstieg verweigern Herausgebersignierung vor Source-, Tool-, Zertifikat- oder Ledgerzugriff. Kein Override. Dies ist eine Stilllegung, keine fertige sichere Signierarchitektur. |
| Mittel: TLS-Annahmeschleife | Eine unvollständige Verhandlung kann den gemeinsamen Listener blockieren. | Roher Listener; TLS erst im begrenzten Worker, mit Handshake- und Gesamtfrist. Eigener Loopback-Vorher-/Nachherbeleg. |
| Mittel: serielle Herkunft | CRC, encryption-only und Hash der öffentlichen Kennung authentisieren keinen Absender; Daten konnten die archivierte Historie erreichen. | Alle solchen Liveprofile werden vor I/O verweigert. Parser bleiben Offline-Hilfen, kein Freischaltparameter. Ausdrücklich nicht authentisierte Adapter erzeugen keine Collector-Datei und schreiben keine neuen Werte. |
| Mittel: gemeinsamer Fehlerzähler | Eine LAN-Gegenstelle kann auch gültige Anmeldungen, Kopplung und Datenschutzfunktionen aussperren. | Gültige Rechte zuerst prüfen; ungültige Versuche begrenzt nach tatsächlicher Socket-IP und Familie sowie globalem Invalid-Überlastschutz zählen. Kein Vertrauen in X-Forwarded-For. |
| Niedrig: Android-Sicherungsübergabe | Große ausgewählte Dateien und vorgelagerte Fotoarchive erzeugen vor Authentisierung mehrere vollständige Speicherkopien. | Frühe Größen-/Headroom-Zulassung vor Lesen, Kopieren und Serialisieren, höchstens 8 MiB auf Android, klare Ressourcenmeldung und erneuter Versuch. Dateien und Profile bleiben vollständig erhalten. |

## Tatsächliche Nachweise

Die lokale Nachprüfung verwendet ausschließlich eigene temporäre Dateien, erfundene Daten, RAM-Ablagen und Loopback-Testlistener. Kein vorhandener Haushalt, Heimnetzgerät, echter Netzbetreiberzugang oder Signierschlüssel wurde benutzt. Ältere 0.17.64/0.17.65-Pakete werden nicht überschrieben.

- Windows: Die Sperre wird vor gefährdeten Operationen geprüft. Zertifikate und SignTool kommen nicht zum Einsatz. Unsigned-Demo, Versionseinmaligkeit und Wiederherstellung bleiben eigene Testfälle.
- TLS/Anmeldung: Ein wartender TLS-Client und ein Fehleransturm wurden am eigenen Loopback nachgestellt. Gültige Lese-, Sitzungs-, Kopplungs-, Datenschutz- und Löschvorgänge bleiben möglich. Unter vollständiger Ressourcenüberlastung können neue legitime Verbindungen weiterhin abgewiesen werden; keine allgemeine DoS-Immunität.
- Seriell: Der unveränderte Reader aus 0.17.65 übernimmt im künstlichen Vorherlauf ein nicht authentisiertes 1-kWh-Intervall. Danach wird der Live-Einstieg vor Portzugriff verweigert. 1.000 abgewiesene Quellenversuche ändern keine vorhandenen RAM-Zeilen. Die Maßnahme ist keine neu erfundene Authentisierung.
- Android: Die Ciphertext-Formatspezifikation bleibt bis 32 MiB erhalten, insbesondere im Browser/Desktop. Android-Datei-/WebView-Übergaben erlauben vorläufig höchstens 8 MiB und bei wenig Speicher weniger. Ein großes Fotoarchiv wird vollständig abgewiesen, niemals gekürzt. Diese Grenze kann auch ältere gültige große Android-Sicherungen betreffen. Ein geprüfter Streamingpfad für solche Archive ist offen.

Die Android-Keystore-/Heap-/Prozessprüfung auf einem echten getrennten Gerät, ein Betriebssystem-Netzwerkmitschnitt und ein neuer externer Scan dieser abweichenden Ausgabe bleiben gesonderte Abnahmen. Die ursprünglichen Befunde werden nicht automatisch im Daybreak-Dienst geschlossen. Konkrete Paket-, Test- und Commitnachweise werden in der lokalen Auditmappe getrennt geführt; ein Musterscan oder erfolgreicher Einzeltest ist keine allgemeine Sicherheitsgarantie.

## Vor Echtbetrieb

Die App bleibt ohne INTERNET-Berechtigung bei Beispieldaten. Offizielle native Anmeldung, echte Netzwerk-Factory, reale Historie und tägliche Jobs benötigen den bestätigten Anbieterweg und Gerätetests. Die Application wurde zuletzt weiterhin als INACTIVE gemeldet. Die Windows-Herausgebersignierung benötigt vor Wiederfreigabe einen privaten Workspace, DACL-/Ancestor-Vertrauen, Dateikustodie und endgültige Paketattestation. Serielle Echtprofile benötigen authentisierte Herkunft oder einen neu geprüften Datenweg. Große Android-Fotosicherungen benötigen die sichere Streaming-Erweiterung.

[Android-Vorbereitung](PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md) · [Plattformnachprüfung](PRUEFUNG-QUELLFREIGABE-0.17.65.md) · [Pilotplan](ANDROID-PILOT.md) · [Datenschutz](PILOT-DATENSCHUTZ.md)
