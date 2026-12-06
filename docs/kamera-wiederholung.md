# Kameraaufnahme erneut versuchen

Ab Android-Testversion 0.17.62 zeigt ein fehlgeschlagener Kameraversuch eine eigene Fehleransicht. Ein deckender Hinweis ersetzt das letzte Vorschaubild; der deaktivierte Auslöser verschwindet. Die Meldung erklärt, dass nichts gespeichert wurde. **Erneut versuchen** öffnet eine neue Kameraaufnahme. **Abbrechen** führt zur Bildauswahl zurück. Im erfolgreichen Ablauf bleiben Erkennung, Vergleich und ausdrückliche Speicherbestätigung getrennte Schritte.

Die Kamera wartet erst nach dem Antippen von **Foto aufnehmen** höchstens 30 Sekunden auf die Aufnahme. Für das Ausrichten des Bildes läuft keine Frist. Die Fehleransicht beendet eine Aufnahme, setzt deren Zustandsautomat aber nicht zurück. Auch ein später fertiggestelltes altes Bild darf deshalb nicht in einen neuen Versuch gelangen.

## Grenzen zwischen den Versuchen

- Die alte private Kamera-Activity gibt ausschließlich ein intern gebundenes Wiederholungsergebnis zurück und beendet sich. Die Bridge prüft den noch ausstehenden Anfragecode und das aktuelle Ticket, bevor sie einen neuen Versuch startet.
- Jeder Versuch erhält ein frisches prozessinternes Ticket, eine neue Activity, einen neuen Bildleser und einen neuen Aufnahmezustand. Rechnung oder Zählerfoto bleibt derselbe gewählte Zweck.
- Anfragecodes werden innerhalb einer Bridge-Instanz nicht wiederverwendet: zuerst 7382, danach 16384 bis 16638. Dieser Bereich ist von Dateiauswahl, Kamerafreigabe, Sicherung und PDF-Ausgabe getrennt. Nach 256 Versuchen wird ohne Überlauf abgelehnt.
- Wiederholte alte Ergebnisse verändern den neueren Auftrag nicht. Ist der Auftrag bereits abgebrochen, bestätigt die Rückkehr der noch ausstehenden Activity nur dessen Ende und startet keine Kamera.
- Die Kameraberechtigung wird erneut geprüft. Die Oberfläche bleibt gegen Bildschirmaufnahmen geschützt; es werden keine neuen Berechtigungen oder Netzwerkwege eingeführt.

## Prüfungen

`tests/test_invoice_camera_bridge.py` kompiliert die echte Bridge und den echten Ticketbesitzer mit begrenzten Android-Fakes. Die ergänzenden Fälle prüfen neue Tickets, alte Ergebnisse, doppelte Wiederholung, Abbruch während der Rückkehr, Berechtigungsentzug, unterschiedliche Aufnahmezwecke, erfolgreiche und abgebrochene neue Ergebnisse sowie den begrenzten kollisionsfreien Codebereich. Die Fakes sind kein Nachweis nativen Android-Timings oder einer bedienbaren Kameraoberfläche.

Ein physischer Nachtest verwendet ausschließlich eine erfundene Papierrechnung und eine frische App-Kennung. Dabei wird nur die Bildbenachrichtigung der ersten eigenen Kamera absichtlich unterbrochen; die echte Produktionsfrist bleibt bestehen. Nach der Armierung darf das Prüfwerkzeug keine Tasten mehr bedienen. Der Mensch löst aus, bedient die Wiederholungstaste und nimmt das neue Foto auf. Die Sichtprüfung, Berührungsdaten, neue Activity und erfolgreiche ungespeicherte Testvorschläge werden gemeinsam beurteilt. Vorhandene Haushaltsprofile bleiben außerhalb dieses Tests.
