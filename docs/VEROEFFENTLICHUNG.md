# Veröffentlichung der Windows-Demo

Zum Tag `v0.17.1-alpha.3` gehören der geprüfte Installer `Energie-Agent-Austria-0.17.1-Windows-Demo-x64.msi` und die dazugehörige `.msi.sha256`-Datei. GitHub erzeugt zusätzlich die Quellarchive aus dem Tag. Die [Release-Notizen](ALPHA-0.17.1-alpha.3.md) beschreiben Installation, Beispieldaten und Prüfsumme. Die [frühere Quellcode-Alpha](https://github.com/Kubi-13/energie-agent-austria/releases/tag/v0.17.1-alpha.2) ist weiterhin abrufbar.

## Freigabe und Nachvollziehbarkeit

1. Die Dateien in `release-files.txt`, den vollständigen Git-Baum des Tags und seine erreichbare Historie auf private Daten, Zugangsdaten, Rechte an Drittinhalten und versehentlich enthaltene Binärpakete prüfen. MIT gilt für die Projektbeiträge. Mitgelieferte Hinweise zu Drittbestandteilen bleiben erhalten.
2. In einem frischen Checkout die vorhandenen Python- und JavaScript-Prüfungen sowie `python -B scripts/check_release.py` ausführen. Die öffentliche Startsuite enthält defensive Regressionen mit künstlichen Daten. Interne Versuche sind im [Sicherheitsbericht](SECURITY-REVIEW.md) mit ihrem jeweiligen Umfang dokumentiert.
3. Die GitHub-Testergebnisse am exakten Tag für Windows, Linux und macOS prüfen. Nach erfolgreicher Testmatrix die [Release-Notizen](ALPHA-0.17.1-alpha.3.md), das lokal geprüfte MSI und seine Prüfsummendatei als Entwurf für ein GitHub-Pre-release hinterlegen.
4. Tag, Pre-release-Kennzeichnung, Dateinamen und SHA-256 im Entwurf prüfen. Anschließend veröffentlichen, beide Dateien ohne Anmeldung herunterladen und die Prüfsumme des öffentlichen MSI mit dem lokalen Testpaket vergleichen. Für Sicherheitshinweise gibt es den [vertraulichen Meldeweg](../SECURITY.md).

## Umfang der App

Das Windows-Paket enthält die lokale Beispielseite, ihre Anzeige- und Rechenmodule, ein Symbol, die Anleitung und die MIT-Lizenz. Die acht installierten Dateien sind in der [Paketliste](../windows/demo-payload.txt) aufgeführt. Die Demo erzeugt ihren Beispieltag auf dem Gerät. Der Portalprototyp gehört zum Entwicklungsquellcode und wird beim Bau des Windows-Pakets ausgeschlossen.
