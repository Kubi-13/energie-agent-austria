# Energie Agent Austria 0.17.69: die nächsten Schritte

7. Dezember 2026. **Die lokale Alias-Korrektur ist im Emulator nachgeprüft. Weitere Abnahmen bleiben offen. Noch keine echten Daten eingeben.**

## Was passiert ist

Der vollständige Android-Test von 0.17.68 stoppte nach sechs von zehn Prüfgruppen. Die App lehnte ein leeres Ziel für die Wiederherstellung ab, weil Android den privaten Speicherordner über einen gültigen Systemalias bereitstellt. Es wurde nichts überschrieben; die erfundenen Testdaten sind bereinigt. Die neue Version **0.17.69** besitzt dafür eine eigene Paketidentität. Native Basisprüfung (10 Gruppen), Archiv-Rundlauf (10 Gruppen) und leere native Oberfläche (4 Gruppen) sind im isolierten Emulator bestanden. Diese unterschiedlichen Nachweise ersetzen keine Komplettabnahme. Das alte APK wird nicht ersetzt oder nachträglich als bestanden bezeichnet.

## To-do in Reihenfolge

1. **Ordnerkorrektur abgenommen im begrenzten Emulatorumfang.** Der [Korrekturumfang und die drei nativen Nachweise](PRUEFUNG-PILOT-0.17.69.md) sind festgehalten. Alte APKs und Diagnosen bleiben unverändert.
2. **Verbleibende Alltagsprüfungen abschließen.** Erfundene native Daten wurden nach beendetem Prozess und nach eigenem Emulatorneustart mit neuer PID und unveränderten Ciphertextprüfsummen wieder geöffnet; die Testablage wurde bereinigt. Als Nächstes die sichtbare Dateiauswahl, Rettungscodeeingabe, Abbruch und Wiederherstellung auf getrennten physischen Testgeräten üben. Echte tägliche Abrufe sind damit nicht geprüft. Funktions-/Lastberichte nach der Korrektur eindeutig zuordnen. Der bestandene native Archiv-Rundlauf ersetzt diese Bedien- und Gerätetests nicht.
3. **Prüfstand festschreiben und unabhängig prüfen.** Quellstand, beide APKs und Prüfberichte eindeutig mit SHA256 zuordnen. Der neue Gegenaudit bewertet die tatsächlichen Pakete. JVM-Tests, Emulator, physisches Handy und Quellprüfung bleiben unterschiedliche Nachweise. Schwere offene Befunde sperren echte Daten.
4. **Persönlichen Anbieterzugang bestätigen.** Du klärst mit dem offiziellen Support die Kontoverknüpfung und das aktuell zulässige individuelle Anmeldeverfahren. Die [Anfrage zum Kopieren](WIENER-NETZE-KONTOVERKNUEPFUNG-ANFRAGE.md) wurde nicht versandt. Keine Schlüssel oder Passwörter im Chat senden.
5. **Technische Antwort abgleichen.** Token-Ziel, Grant, notwendige Zugänge, Leserechte, Ablauf/Widerruf, Abruflimits und Nutzungsbedingungen prüfen. Erst ein gesondert geprüftes neues Paket darf den freigegebenen echten Datenweg öffnen.
6. **Einen echten Tag vergleichen, danach sieben Tage erproben.** Persönliche Anmeldung nur am Gerät, genau einen berechtigten Zählpunkt bestätigen und einen abgeschlossenen Tag mit dem offiziellen Portal vergleichen. Erst danach tägliche Abrufe, Offlinezeit, Neustart, Sicherung und Widerruf begleiten. Andere Haushalte, Netzgebiete und Plattformen erhalten eigene Abnahmen.

**Was dein LIVE-Status bedeutet:** Die Entwickler-Anwendung ist aktiv. Die Verknüpfung mit deinem persönlichen Smart-Meter-Konto ist damit noch nicht bestätigt. Gateway-OAuth-Felder sind nicht automatisch die separat beschriebenen Smart-Meter-Zugangsdaten. Ein API-Key allein genügt dem bisher dokumentierten Verfahren nicht.

`.pilot` bleibt ohne INTERNET und der Anbieterzugang im Code gesperrt. Lokale Daten, Sicherungen und Agent bleiben ohne eigene Cloud. **Stopp bei** fremdem Zählpunkt, Teilimport, unklaren Einheiten, geheimen Angaben in Protokollen/Sicherungen oder Speicherung nach Widerruf.
