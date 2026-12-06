# Kameradrehung, Hintergrundwechsel und Aufnahmefrist 0.17.61

6. Dezember 2026. Nur neue getrennte Android-Testkennungen, eine gedruckte BEISPIEL-Rechnung und begrenzte eigene Statusbelege. Vorhandene Profile bleiben außerhalb des Zugriffs.

## Bestätigter Vorschaufehler

Im physischen Nachtest von 0.17.60 erkannte die Aufnahme den vollständigen erfundenen Zählpunkt und Wiener Netze richtig. Der Nutzer meldete jedoch eine verdrehte oder gestreckte Querformatvorschau. Die Statusspur belegt Displaydrehung 90 Grad, eine Vorschaufläche von 2007 mal 442 Pixeln und eine unveränderte Identitätsmatrix; das ausgewählte JPEG hatte 1920 mal 1440 Pixel. Damit war die Vorschau nicht zuverlässig an Ausrichtung und Seitenverhältnis angepasst.

0.17.61 bettet die Vorschau zentriert mit proportionalen Rändern ein. Preview und JPEG werden bevorzugt mit gleichem Seitenverhältnis innerhalb der unveränderten Pixelgrenzen ausgewählt. Die Matrix korrigiert Displaydrehung und Streckung; eine bereits von TextureView berücksichtigte Sensororientierung wird nicht doppelt gedreht. Größen-, Konfigurations- und Displayereignisse aktualisieren das Bild, einschließlich 180-Grad-Wechseln ohne Größenänderung. Bei fehlendem gemeinsamen Verhältnis bleibt ein begrenzter Ausweichfall mit einer ausdrücklichen Randnotiz. [Android: Kameravorschau](https://developer.android.com/media/camera/camera2/camera-preview), [Android: veränderliche Vorschauflächen](https://developer.android.com/codelabs/android-camera2-preview).

Die tatsächliche Geometrieklasse wird in 14 Hostfällen mit allen vier Sensor- und Displaydrehungen, Seitenverhältnis, sichtbaren Ecken, einheitlicher Pixelskalierung, Größenwahl und ungültigen Werten geprüft. Eine weitere lesende Prüfung wiederholt diese Fälle und kontrolliert die Integration. Mathematik und API-Kompilierung ersetzen die sichtbare Abnahme auf dem Handy nicht.

## Unterbrechungen und reale Zeitgrenze

Die Aufnahme-, Fehler-, Abbruch- und Übergabelogik aus 0.17.60 bleibt unverändert. Die aktive 30-Sekunden-Grenze beginnt erst mit dem angenommenen Auslösen. Das Ausrichten und eine noch ausstehende Berechtigung haben diese Frist nicht. Ein Hintergrundwechsel beendet den Kameraauftrag bewusst; danach wird kein Foto automatisch übernommen.

Der Baseline-Gerätetest stellt einen fehlenden Bild-Callback gezielt her: Nur im frischen eigenen Scanner wird vor dem manuellen Auslösen dessen ImageReader-Listener entfernt. Weder Pixel noch Bilder werden gelesen oder eingespeist. Der unveränderte Produktions-Owner wechselt nach dem tatsächlichen Auslösen von ACTIVE zu TIMED_OUT. Im Baseline-Lauf wurde die Fehlermeldung rund 30,263 Sekunden nach dem Touch-UP beobachtet. Die Abtastung beträgt etwa 200 Millisekunden. Das ist keine künstlich vorgespulte Uhr, aber auch kein Nachweis eines blockierten Treibers.

Nach dem Timeout bleibt das eigene Kamerafenster mit klarer Fehlermeldung und gesperrtem Auslöser sichtbar. Die Kamera-/Session-/Reader-Referenzen werden freigegeben und das Schließen angefordert. Das ist kein unabhängiger Nachweis, wann native Ressourcen vollständig geschlossen sind. Die anfordernde Bildbrücke bleibt bis zum bewussten Abbrechen ausstehend; erst danach wird ihre Freigabe geprüft. Eine neue Aufnahme muss wieder funktionieren. Weil beim hergestellten Fehler der Bild-Callback fehlt, belegt dieser Lauf nicht die Verarbeitung eines tatsächlich verspätet eintreffenden JPEG-Callbacks.

## Belegarten und Isolation

Angeforderte Activity-Ausrichtung, physische Handydrehung und erzwungene Activity-Neuerstellung sind unterschiedliche Tests. Ebenso werden ein vom Helfer angeforderter eigener Hintergrundwechsel und eine vom Nutzer gedrückte Home-Taste getrennt ausgewiesen. Die konkrete Durchführung, sichtbare Vorschauabnahme, Paketprüfsummen und Wiederholungsnachweise stehen in der zugehörigen Desktop-Ergänzung.

Der begrenzte Testhelfer protokolliert nur eigene Instanzen, feste Ereignisse, Matrix-/Maßwerte und boolesche Zustände. Er verändert keine globale Drehungseinstellung, liest keine Kameraframes, Rohtexte, Tokens oder URIs und erteilt keine Android-Berechtigung. Tatsächliche Fotos und Kamerafreigaben bleiben manuell. Laufzeitbeobachter und gezielte Fehlerbeeinflussung werden ausgewiesen, weil sie das Timing beeinflussen können. FLAG_SECURE und Gerätesperre bleiben erhalten.

Nur neue, zuvor nicht vorhandene App-IDs mit frischem Speicher sind zulässig. Keine Altinstallation wird geöffnet oder aktualisiert. Nach dem Test werden ausschließlich die zwei neuen, identitäts- und hashgeprüften Testpakete entfernt. Metadatenvergleich vorhandener Apps wird nicht als vollständiger Profil-Bytevergleich ausgegeben. Kein echter Betreiber-/KI-Zugang, Betriebssystem-Netzwerkmitschnitt, allgemeiner Hardware- oder Sicherheitsnachweis und keine Veröffentlichung durch diesen Test.

## Abschluss des begrenzten Nachtests

Auf dem Galaxy S22 mit Android 16 wurden die korrigierte Hoch-/Querformatvorschau und eine tatsächliche 180-Grad-Aufnahme vom Nutzer als aufrecht und unverzerrt bestätigt. Die beiden aufgenommenen BEISPIEL-Bilder ergaben den vollständigen erwarteten Zählpunkt und Wiener Netze. Die Spur belegt Displaydrehungen 90 und 180 Grad beim manuellen Auslösen. Angeforderter Hoch-/Querformatwechsel hielt dieselbe Kamera-Activity; die tatsächlichen Vorschauflächen betrugen 972 mal 1296 beziehungsweise 589 mal 442 Pixel mit angepasster Matrix.

Der kontrollierte Wechsel der eigenen laufenden Kamera in den Hintergrund und zurück brach den Auftrag sicher ab und gab die Anfrage frei. Ein zusätzlich versuchter manueller Home-Test war nicht als Hintergrundtest der aktiven Kamera verwertbar, weil zuerst die App-Abbrechen-Taste gedrückt wurde. Diese Abgrenzung bleibt im Bericht sichtbar.

Der kontrolliert fehlende Bild-Callback löste in 0.17.61 die unveränderte Produktionsfrist aus. Die erste Timeoutbeobachtung lag 30,469 Sekunden nach Touch-UP, mit etwa 200 Millisekunden Abtastung und zusätzlicher Android-Dispatch-/Bearbeitungszeit. Der Nutzer empfand den angehaltenen Fehlerbildschirm als aufgehängt; die feste Statusabfrage antwortete und bestätigte die vorgesehene Fehlermeldung. Abbrechen und die neue erfolgreiche Aufnahme wurden anschließend geprüft. Eine Verständlichkeitsbeobachtung ist damit dokumentiert; daraus wird kein allgemeiner Bedienungsnachweis abgeleitet.

Alle Vorschläge blieben unbestätigt und Speichern gesperrt. Die neun fest geprüften eigenen Profildateien waren abwesend. Beide neuen Testpakete wurden nach Prüfung der installierten Hashes entfernt; sechs vorhandene Apps behielten Version und UID, ihre Inhalte wurden nicht geöffnet. 881 JavaScript-Prüfungen, 229 Python-Fälle plus vier Auslassungen und 217 JVM-PASS-Zeilen bestanden. Die 14 Geometrie- und 19 Aufnahme-Ownerfälle sind Teilmengen. Der sichtbare Befund ist auf dieses Gerät und die dokumentierten Bedingungen beschränkt.
