# Veröffentlichung der MIT-Quellcode-Alpha

Tag für diese Ausgabe ist `v0.17.1-alpha.1`. Die [Release-Notizen](ALPHA-0.17.1.md) erklären den lokalen Beispielstart. Als eigene Release-Dateien sind ausschließlich das Quellarchiv und seine SHA-256-Prüfsumme vorgesehen. GitHub erzeugt zusätzlich seine Standardarchive aus dem getaggten Git-Baum.

## Freigabe und Nachvollziehbarkeit

1. Die Dateien in `release-files.txt`, den vollständigen Git-Baum des Tags und seine erreichbare Historie auf private Daten, Zugangsdaten, Rechte an Drittinhalten und versehentlich enthaltene Binärpakete prüfen. MIT gilt für die Projektbeiträge. Mitgelieferte Hinweise zu Drittbestandteilen bleiben erhalten.
2. In einem frischen Checkout die vorhandenen Python- und JavaScript-Prüfungen sowie `python -B scripts/check_release.py` ausführen. Die öffentliche Startsuite enthält defensive Regressionen mit künstlichen Daten. Interne Versuche sind im [Sicherheitsbericht](SECURITY-REVIEW.md) mit ihrem jeweiligen Umfang dokumentiert.
3. Die GitHub-Testmatrix muss am Tag für Linux, Windows und macOS bestehen. Der anschließende Release-Job baut das Archiv mittels `scripts/build_release.py`, prüft dessen SHA-256-Datei und legt das Pre-release mit den zwei vorgesehenen Dateien an. Bei einer fehlgeschlagenen Plattformprüfung erfolgt keine Freigabe durch diesen Job.
4. Release-Seite und Download ohne Anmeldung kontrollieren. Für Sicherheitshinweise den [vertraulichen Meldeweg](../SECURITY.md) im öffentlichen Repository einrichten und auf Erreichbarkeit prüfen. Ausschließlich künstliche Daten für Meldungen verwenden.

## Umfang der App

Der lokale Agent kann den Beispielverbrauch auswerten. Viertelstundenwerte aus einem echten Wiener-Netze-Haushalt sind noch nicht durchgängig bestätigt. Die im Quellcode enthaltenen Experimente sind Entwicklungsmaterial. Die Veröffentlichungsdateien enthalten weder einen Windows-Installer noch ein Android-APK. Die detaillierten Bedingungen für einen privaten Versuch mit echten Daten stehen in der [Sicherheitsfreigabe](SICHERHEITSFREIGABE.md).
