# Einfache Übersicht und Nachtverbrauchsversuch

Entwicklungsstand 0.17.10. Die Funktionen laufen lokal in der Browser-App und in den Oberflächen der Android-/Windows-Beispieldemos. Ein neuer APK-/MSI-Gerätetest ist damit noch nicht bestätigt.

## Drei verständliche Aussagen

Die Übersicht nennt den gewählten Messtag mit Verbrauch und vorhandenen Viertelstunden. Der zweite Hinweis vergleicht sieben aufeinanderfolgende Tage bis zu diesem Messtag mit den sieben Tagen davor. Das ist ein eigener Wochenvergleich; die Kurve des einzelnen Vorwochentags bleibt davon getrennt. Der dritte Hinweis stammt vom optionalen lokalen Agenten.

Für den Wochenvergleich müssen beide Zeiträume vollständig vorliegen, gemessen und gleich lang sein. Fehlende Werte werden nicht zu null. Bei Zeitumstellung, unbestätigter Qualität oder fehlenden Tagen erscheint ein verständlicher Grund. Die App behauptet weder aktuelle Live-Werte noch sicher erkannte Einzelgeräte.

## Einfach anzeigen

**Einfach anzeigen** im Kopfbereich einschalten. Die Schrift wird größer; der Verlauf ist über **Verlauf ansehen** erreichbar. In der Windows-Demo öffnet **Weitere Funktionen anzeigen** zusätzliche Einzelheiten. Zum normalen Umfang denselben Schalter wieder ausschalten beziehungsweise **Alle Details anzeigen** wählen.

Im Agent-Reiter der Browser-/Android-Oberfläche bleiben die ausführlichen Hinweise hinter **Weitere Hinweise ansehen** und die Anleitung hinter **So läuft der Versuch** erreichbar. Start, Ergebnis und Beenden stehen davor. Bewusst geöffnete Erklärungen bleiben beim Wechsel zwischen Bereichen erhalten.

Im Browser-Haushalt gilt die vorhandene Speicherwahl. Ist das Profil mit Passkey geschützt, wird auch die Anzeigeeinstellung darin verschlüsselt. In den eigenständigen Demos endet die Wahl mit dem Schließen oder Neuladen. Große Schrift ersetzt noch keinen Test mit älteren Personen, TalkBack oder anderen Bildschirmlesern.

## Ein kleiner Versuch mit dem Agenten

1. **Agent** öffnen. In der Windows-Demo steht die Versuchskarte direkt in der Übersicht.
2. Die Beschreibung zu **Nachtverbrauch senken** lesen. Es geht um den Zeitraum 00–05 Uhr und um eine freiwillige Änderung der eigenen Nutzung. Die App schaltet nichts automatisch.
3. Im Beispiel **Sparversuch mit Beispiel ausprobieren** wählen und die angebotene Berechnung starten. Vierzehn erfundene Tage zeigen den Ablauf, ohne zwei Wochen warten zu müssen.
4. In der eigenen Übersicht ist der Start erst möglich, wenn die sieben vergangenen Tage vollständig mit bestätigter Messqualität vorliegen. Die App nennt die vorhandene Anzahl. Die erste Beobachtungsnacht beginnt am nächsten österreichischen Kalendertag um 00:00 Uhr. Der Tag, an dem du den Versuch startest, bleibt außerhalb des Vergleichs. Der Agent wartet auf die sieben vollständigen Beobachtungstage, auch wenn die dazugehörigen Werte später eintreffen. Neue Messwerte müssen aus einem bereits berechtigten Datenzugang kommen.
5. Das Ergebnis nennt den durchschnittlichen Nachtverbrauch davor und danach. Unterschiede können auch andere Ursachen haben. Es ist kein Beweis, dass eine bestimmte Maßnahme die Veränderung ausgelöst hat.
6. Einen persönlichen Versuch bei Bedarf beenden und die Rückfrage bestätigen. Gespeicherte Messwerte und Vertrag bleiben erhalten. Bei ausgeschaltetem Agenten wird der Plan nicht ausgewertet, kann aber beendet werden.

Der Beispieldatensatz stimmt an den beiden sichtbaren Kurventagen mit dem vorhandenen Beispielpaar überein. Alle zusätzlichen Tage sind ebenfalls erfunden. Die Demo zeigt nie den Versuch eines vorhandenen Android-Altprofils.

## Speicher und Modulgrenzen

`comfort-analysis.js` berechnet die drei Aussagen und den Vergleich ohne Netzwerk, Speicher oder Zugangsdaten. Die Service-Schicht übergibt ausschließlich Tage aus demselben geprüften Haushalt beziehungsweise dem getrennten Beispiel.

Die vorhandene Profilstruktur wird um die optionalen Einstellungen `simpleView` und `nightTrial` ergänzt. Alte Profile werden mit `false` beziehungsweise `null` eingelesen. Im Versuchsplan stehen nur `kind: night-use` und das Datum, an dem er gestartet wurde. Bei bestehenden eigenen Versuchen gilt ebenfalls die korrigierte erste Beobachtungsnacht am Folgetag. Das kann das Ergebnisdatum um einen Tag verschieben. Weder Vergleichsergebnisse noch zusätzliche Baseline-Messwerte werden dauerhaft kopiert. Wenn Messwerte nach ihrer Speicherfrist entfallen, kann ein älterer Versuch nicht mehr vollständig berechnet werden. Der Plan kann separat beendet oder mit dem Profil gelöscht werden.

Ältere App-Versionen kennen diese zusätzlichen Felder nicht. Ein Rückwechsel ist deshalb kein zugesicherter Wiederherstellungsweg. Die alte strikte Profilprüfung darf den neuen Stand als nicht lesbar ablehnen. Sie darf ihn nicht durch ein leeres Profil ersetzen. Ein unterstützter Export-/Wiederherstellungsablauf bleibt ein eigenes Projektziel.

Start und Beenden verwenden im Passkey-Profil dieselbe verschlüsselte Schreibwarteschlange wie Vertragsänderungen. Ein Speicherfehler wird nicht als erfolgreicher Vorgang bestätigt. Sperren und Löschen verwerfen verspätete Änderungen. Der Versuchsstart bindet Datenprüfung und Startdatum an denselben Zeitpunkt, auch bei einem Wiener Mitternachtswechsel.

## Noch geplante Komfortfunktionen

Rechnungsfoto und lokale Texterkennung, begrenzte Hilfe einer Vertrauensperson, QR-Kopplung von Handy und Tablet, geführte verschlüsselte Wiederherstellung, ein zweiter Passkey, Vorlesen und gezielte Erinnerungen sind in diesem Stand noch nicht enthalten. Die verbindlichen Anforderungen stehen in [PROJEKTZIEL.md](PROJEKTZIEL.md), der Umsetzungsstand in [ROADMAP.md](ROADMAP.md).
