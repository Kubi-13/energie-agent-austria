# Sicherheitsgrenzen der lokalen Instrumentierung

Diese Fixture ist ausschließlich für einen neu angelegten, wegwerfbaren Android-Emulator mit erfundenen Daten vorgesehen. Sie darf nicht gegen einen bestehenden privaten Emulator, ein Telefon oder ein Tablet gestartet werden. Ein passender Serialname allein beweist keine Wegwerfumgebung; deren neue AVD-/Datenablage muss vor dem Aufruf vom ausführenden Prüfer bestätigt sein.

## Standard ohne Android-Zugriff

`run.py --sdk … --jdk …` kompiliert nur. Es prüft weder Geräte noch Signierschlüssel und signiert/installiert nichts. Jeder Lauf erhält ein eigenes Ausgabeverzeichnis; vorherige Ergebnisse werden nicht gelöscht. `--build-signed` ist die ausdrückliche Wahl zur Nutzung des vorhandenen lokalen Testsignierschlüssels. `--run-disposable-emulator` umfasst Signierung, Installation des Zusatzpakets und dessen spätere Deinstallation.

## Vor jeder Testmutation

1. Der Host verlangt expliziten ADB-Pfad, Emulator-Serial, gültigen Server-Port und exakte erwartete Testversion. Nicht-Emulator-Seriennummern scheitern vor Build und Gerätezugriff. Die Systemeigenschaft muss `ro.kernel.qemu=1` lauten; die Ziel-Test-App muss schon installiert sein. Der Host ersetzt kein bereits vorhandenes Instrumentation-Paket.
2. Android verlangt `confirmDisposable=yes`, ranchu/goldfish-Hardware, Ziel-ID `at.energieagent.austria.test` und den exakten Versionsnamen. Falsche Werte brechen vor jeder Store-Öffnung ab.
3. Die kanonische No-Backup-Ablage muss unter dem privaten Appverzeichnis liegen. Es dürfen weder `household-v1.enc`, `household-v2.enc`, `invoice-setup-v1.enc` noch deren `.bak`-/`.new`-Generationen bestehen. Abweichende kanonische Pfade werden abgewiesen. Die drei Aliase `last-manager-private-v1`, `energie-household-v2`, `energie-invoice-setup-v1` müssen fehlen.
4. Erst nach allen diesen Prüfungen werden Storeadapter geöffnet und die Verantwortung für ausschließlich eigene synthetische Testdaten übernommen. Der v2-Test wiederholt die vollständige Leereprüfung. Ein Guardfehler führt zu keiner Bereinigung bestehender Storedateien oder Aliase.

Die Fixture darf bei einem Guardfehler **nicht** durch `pm clear`, Deinstallation der Ziel-App, Aliaslöschung oder Dateilöschung passend gemacht werden. Ein anderer, nachweislich neuer Wegwerfemulator ist erforderlich. Das Instrumentierungsstarten selbst beendet einen eventuell laufenden Zielprozess; deshalb muss das Ziel schon vor dem Start als wegwerfbar gelten.

## Synthetische Altprofil-Canary und Fehlerfälle

Nach vollständiger Leere erzeugt der Test selbst einen festen v1-Datensatz. Während der v2-Fälle müssen dessen Ciphertext, Schlüssel und synthetischer Klartext unverändert bleiben. Es wird niemals nach echten Altprofilen gesucht oder deren Inhalt gelesen. Im Basislauf bleibt der Rechnungsstore abwesend.

Schlüsselverlust, manipulierte Ciphertexte, unvollständige Generationen, eine übergroße Datei und ein nichtleerer `.new`-Blocker werden nur im zuvor leeren, jetzt testeigenen v2-Store erzeugt. Der Blocker wird über genau einen festen Marker und seinen leeren Elternordner aufgeräumt; kein rekursives Löschen, Glob oder Löschen von Appdaten. Diese Fälle simulieren keine Stromunterbrechung und beweisen keine physische Datenträgerzuverlässigkeit.

## Ergebnis und Cleanup

Vor WebView-Abbau werden die testgebundenen nativen Besitzer widerrufen. Eigene v2- und v1-Daten werden über ihre Storeadapter entfernt. Im Basislauf ist ein vorhandener Rechnungsstore ein Fehler. Alle drei Storegruppen und Aliase müssen danach fehlen. Ein Cleanupfehler verhindert PASS und bleibt im Rohbericht sichtbar. Nach Host-Timeout ist Cleanup **nicht** bestätigt; die isolierte Testumgebung darf dann nicht als leer/freigegeben gelten.

Der Host akzeptiert ausschließlich die Kombination `nativeSmokeResult=PASS`, `passed=25`, `V2 CLEANUP verified` und `CLEANUP verified`. Er entfernt nur das in diesem Lauf neu installierte Zusatzpaket. Er beendet keinen vorhandenen ADB-Server und löscht/installiert die Ziel-App nicht. Eine anschließende Entsorgung des eigens angelegten Emulators ist ein gesonderter Arbeitsschritt des Prüfers.

Der zusätzliche Schalter `--include-main-activity` ist nur zusammen mit dem ausdrücklichen Emulatorlauf zulässig. Nach dem Cleanup der Basisserie muss die vollständige Leereprüfung erneut bestehen. Erst dann entsteht eine neue eigene Canary. Der Opt-in startet und beendet die reale MainActivity und führt feste JavaScript-Prüfungen und programmatische UI-Aktionen mit synthetischem Inhalt aus. Für den Wiederanlauf der Einrichtung prüft die Fixture zusätzlich direkt vor dem Speichern der erfundenen Anschlussdaten, dass Rechnungsdateien und Rechnungsalias fehlen. Erst nach dieser Prüfung übernimmt sie die Aufräumverantwortung für diese Daten. Sie schließt die Activity und löscht den selbst erzeugten Datensatz mit seinem Storeadapter auch nach einem Testfehler. Keine Touchgesten, Datei-/Kamera-/SAF-Dialoge, Screenshots oder Prozessbeendigung. Für diesen Modus verlangt der Host exakt `passed=28` sowie `MAIN ACTIVITY CLEANUP verified`.

Protokolle enthalten feste Testnamen, Status, öffentliche Android-/WebView-/Appversionen und Paketpfade des Builds. Profilinhalte, Schlüsselmaterial, Screenshots und rohe Produktfehlermeldungen werden nicht erfasst. Der v2-JavaScript-Test gibt ausschließlich boolesche Resultate zurück.
