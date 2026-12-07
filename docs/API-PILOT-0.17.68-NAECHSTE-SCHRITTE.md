# Energie Agent Austria 0.17.68: die nächsten Schritte

> **Historischer Stand 0.17.68:** Der native Wiederherstellungsrundlauf scheiterte später nach sechs von zehn Prüfgruppen am legitimen Android-NoBackup-Systemalias. Kein Überschreiben beobachtet, Testbereinigung nachgewiesen. Weiterführung mit neuer Paketidentität: [Prüfung 0.17.69](PRUEFUNG-PILOT-0.17.69.md) und [nächste Schritte](API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md). Die älteren Angaben unten bleiben als damaliger Stand erhalten.

Stand: 7. Dezember 2026. **Private Android-Vorbereitung, noch kein echter Verbrauchsabruf.**

## Was jetzt vorhanden ist

- Ein getrennter Android-Pilotbereich mit nativer Zugangseingabe, ausdrücklicher Zählpunktbestätigung und getrennten verschlüsselten Speichern.
- Vorbereitete Abrufkette bis zur Verbrauchshistorie, Viertelstundengrafik und freiwilligen lokalen Auswertung.
- Tägliche Jobs mit begrenztem Nachholen, Fehlerbehandlung und Abbruch bei fehlender Berechtigung.
- Verschlüsselte Verlaufssicherung mit Rettungscode und Wiederherstellung ohne automatische Anmeldung oder Abruffreigabe. Fotos und Verträge gehören nicht zu diesem Sicherungstyp.
- Lokale JVM-/Browserprüfungen und ein synthetischer Kettenbenchmark. Das belegt keine tatsächliche Android-Leistung, keinen echten Anbieterabruf und keinen fertigen öffentlichen Dienst.

## Der Zugang: eine wichtige Unterscheidung

Die PROD-Anwendung im Entwicklerportal wird als **LIVE** angezeigt. Dort sind Gateway-OAuth-Felder vorhanden. **Eine Verknüpfung mit dem persönlichen Smart-Meter-Konto und dazu passende persönliche Smart-Meter-Client-Credentials sind noch nicht bestätigt.** Gateway-Felder werden deshalb nicht ungeprüft beim anderen Anmeldedienst eingesetzt.

Die Pilotfreigabe bleibt im Code gesperrt; das Paket `.pilot` besitzt keine INTERNET-Berechtigung. Ein API-Key allein wird nicht als vollständiger Zugang versprochen. Die [vorbereitete Support-Anfrage](WIENER-NETZE-KONTOVERKNUEPFUNG-ANFRAGE.md) wurde nicht versandt.

## To-do in Reihenfolge

1. **Anbieterweg bestätigen.** Du klärst mit dem offiziellen Support die Kontoverknüpfung und das aktuell erlaubte persönliche Anmeldeverfahren. Keine Schlüssel oder Passwörter im Chat senden.
2. **Technische Vorgaben abgleichen.** Ich gleiche Token-Endpunkt, Grant, notwendige Zugänge, Leserechte, Ablauf/Widerruf, Abruflimits und Datenformat mit der Antwort ab. Private Nutzung und öffentliche Verteilung bleiben getrennte Fragen.
3. **Geräteprüfung abschließen.** Emulator und danach ein getrenntes physisches Testgerät prüfen Einrichtung, Prozessende, Offlinezeit, Sicherung und Wiederherstellung mit Beispielen. Bestehende Profile bleiben unberührt.
4. **Neue unabhängige Prüfung.** Nach vollständigen Funktionstests und Benchmark folgt der neue externe Audit des genauen Quellstands. Emulator- und Daybreak-Nachweise sind in dieser Übersicht noch offen. Schwere offene Befunde sperren echte Daten.
5. **Ersten echten Tag gemeinsam prüfen.** Erst nach den Abnahmen: neue geprüfte Pilotversion, persönliche Anmeldung am Gerät, genau einen berechtigten Zählpunkt bestätigen und einen abgeschlossenen Tag mit dem offiziellen Portal vergleichen.
6. **Sieben Tage begrenzt erproben.** Vergleich, Neustart/Offlinezeit, Sicherung, Widerruf und Löschung dokumentieren. Weitere Haushalte, 14-Tage-Abnahme, andere Netzbetreiber und Veröffentlichung folgen als eigene Etappen.

**Stopp bei:** falschem Zählpunkt, unklaren Einheiten, vermischten Daten, Geheimnissen in Protokollen/Sicherungen, fremden Netzwerkzielen oder Speicherung nach Widerruf. Daten und lokaler Agent bleiben ohne eigene Cloud.
