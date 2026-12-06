# Energie Agent Austria 0.17.18 lokal testen

Für den ersten Durchgang verwende erfundene Daten auf einem leeren Testgerät oder in einem Emulator. Die Beispiele benötigen kein Konto und keine Zugangsdaten.

1. **Android** öffnet die Beispielübersicht. Über **Eigene Werte einrichten** kommst du zur Vorbereitung. Wähle eine erfundene Rechnung oder gib Netzbetreiber und Zählpunkt manuell ein. Prüfe beides vor der Bestätigung. Nach dem Wiederöffnen zeigt die App die bestätigten Angaben wieder an.
2. **Netztarif nachsehen** im Bereich **Daten** öffnet den optionalen Tarifnachschlag. Wähle das Netzgebiet laut Rechnung und einen Stichtag. Mit Wien und dem 1. Juli 2026 siehst du den Standard- und Sommer-Arbeitspreis. Bei einem Datum ohne hinterlegten amtlichen Satz erscheint ein Hinweis. Die Quelle ist [SNE-V 2018 § 5, Netzebene 7, nicht gemessene Leistung](https://ris.bka.gv.at/eli/bgbl/ii/2017/398/P5/NOR40273644).
3. **Sicherung öffnen** erlaubt eine verschlüsselte Übungsdatei. Bewahre den Rettungscode getrennt auf. Prüfe die gespeicherte Datei und probiere anschließend die bestätigte Wiederherstellung.
4. **Windows** startet in der Testmappe über `Windows-Demo/START-Demo.cmd`. Im Beispiel kannst du Verbindungshilfe, Tarife und Sicherung ohne Python ausprobieren. Das unsignierte Windows-MSI gehört in eine eigene Test-VM.

Im eigenständigen Browser-/PWA-Modus bleiben Haushaltsdaten ohne Passkey in der Sitzung. Die dauerhafte Speicherung nutzt einen Passkey mit unterstützter Verschlüsselungsfunktion. Externe Sicherungsdateien und ältere Bestände werden getrennt verwaltet.

Die Android-Test-App hat die Kennung `at.energieagent.austria.test` und Versionscode 17018. Der beigelegte Prüfbericht nennt die tatsächlich geprüften Abläufe.
