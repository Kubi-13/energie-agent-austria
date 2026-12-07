# Prüfstand 0.17.67: Zustandsprüfung und kleine Antworten

7. Dezember 2026. Die [Sicherheitsmaßnahmen 0.17.66](PRUEFUNG-DAYBREAK-0.17.66.md) bleiben erhalten. Der Python-Produktivcode und gemeinsame Auswertungsmodule sind unverändert. Die Android-Ressourcenzulassung erhält zusätzlich die unten beschriebene Korrektur kleiner Bestätigungsantworten.

Der zusätzliche GitHub-Lauf von 0.17.66 bestand auf macOS. Windows und Ubuntu meldeten einen Fehler im neuen Überlasttest: Er wartete pauschal 0,4 Sekunden bei künstlich auf 0,3 Sekunden verkürztem TLS-Handshakebudget. Unter wechselnder Hostauslastung war die Freigabe der vorher erzeugten Testverbindungen noch nicht immer abgeschlossen beziehungsweise das Budget für den anschließenden gültigen Handshake zu knapp. Die Produktionsgrenzen wurden dadurch nicht als fehlerhaft nachgewiesen.

Die Testvorlage wartet jetzt mit einer monotonen Frist von höchstens fünf Sekunden auf einen leeren Verbindungstracker und tatsächlich freie Workerplätze. Probeweise belegte Plätze werden vollständig freigegeben. Danach gelten das normale Handshakebudget von drei Sekunden und ein dazu passendes Clientbudget. Es wird genau eine gültige Anfrage gesendet, ohne Retry. Es werden weder Produktionszustand gelöscht noch Sperren umgangen.

Lokal bestanden alle 15 zugehörigen Prüfungen regulär sowie mit absichtlich um 0,55 Sekunden verzögerten Überlast-Workern. Der betroffene Test bestand außerdem in zehn unabhängigen Durchläufen. Der neue plattformübergreifende CI-Lauf bleibt der maßgebliche zusätzliche Nachweis. Die Pakete erhalten 0.17.67/17067 statt Änderungen an 0.17.66.

Eine zusätzliche Quellprüfung fand eine Ecke nach bereits bestätigten Fotoänderungen: Die Großtransferreserve konnte bei knappem Speicher auch eine winzige Bestätigungsantwort abweisen. Ressourcenmeldungen durften danach nicht pauschal unveränderte gespeicherte Daten versprechen. Kleine konservativ geschätzte Antworten bis 8 KiB dürfen jetzt unabhängig von der Großtransferreserve zurückgegeben werden; die Grenze für umfangreiche Daten bleibt erhalten. Bei einer unsicheren Antwort fordert die Meldung zum erneuten Öffnen und Prüfen des gespeicherten Zustands auf. Ein tatsächlicher Android-OOM nach Commit wurde nicht ausgeführt oder behauptet. Die Korrektur betrifft genau BackupTransferBudget.java, MeterDocumentsBridge.java und den Android-Fotodokumentadapter samt Regressionen.

Der ursprüngliche Daybreak-Scan untersucht weiterhin ausschließlich Commit `bca8d0319582c5768d770fe37a518dbd7a65d538` / 0.17.64. Die danach vorgenommenen lokalen Korrekturen und sicheren Stilllegungen sind kein abgeschlossener externer Nachscan von 0.17.67. Echte Android-Keystore-/Heap-/Prozessprüfungen, große Fotosicherungen oberhalb der vorläufigen Zulassung und der reale Betreiberanschluss bleiben offen.

[Android-Pilot](ANDROID-PILOT.md) · [Nativer Anschluss und Grenzen](PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md) · [Datenschutz](PILOT-DATENSCHUTZ.md)
