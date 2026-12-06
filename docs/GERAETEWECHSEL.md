# Gerätewechsel auf Android

> **Android-Nachtrag 0.17.66:** Datei- und Fotoarchivübergaben sind vorläufig auf höchstens 8 MiB und bei wenig Arbeitsspeicher weniger begrenzt. Größere gültige Sicherungen werden vollständig und verständlich abgewiesen; Dateien und Fotos bleiben erhalten. Browser/Desktop behalten das 32-MiB-Format. Eine sichere Streaming-Erweiterung ist offen. [Umfang und Nachtests](PRUEFUNG-DAYBREAK-0.17.66.md).


Stand: lokaler Teststand 0.17.40, 5. Dezember 2026.

Halte die verschlüsselte `.eaa-backup`-Datei und ihren getrennt aufbewahrten Rettungscode bereit. Übertrage die Datei beispielsweise per USB auf das neue Gerät.

1. Auf der Startseite **Gerät wechseln · Sicherung öffnen** wählen. **Sicherungsdatei auswählen** öffnet die lokale Dateiauswahl.
2. Den vollständigen Rettungscode eingeben und **Datei prüfen** wählen. Der Code bleibt standardmäßig verdeckt. **Andere Datei** und **Abbrechen** bleiben erreichbar.
3. Die angezeigte Anzahl von Fotos und vorhandenen Verbrauchstagen prüfen. Bei einem vorhandenen Haushalt bleibt die Warnung vor dessen Ersetzung sichtbar. Erst das Häkchen und **Jetzt wiederherstellen** übernehmen die Angaben. Bestehende Fotos bleiben erhalten; identische Kopien werden übersprungen.

Danach entscheidest du ausdrücklich, ob Haushaltsangaben auf diesem Gerät gespeichert werden sollen. Die bestätigten Fotos bleiben unabhängig davon verschlüsselt in der Fotoablage. **Übersicht öffnen** beendet den Ablauf. Ein unbestätigter Fototeil wird weiterhin als **Fotos noch prüfen** angezeigt und lässt sich erneut übernehmen.

Die drei Seiten zeigen jeweils die nächste wesentliche Handlung. **Mehr erfahren** enthält zusätzliche Erklärungen zu Dateiformat, Rettungscode, lokalen Speicherorten und getrennt neu einzurichtenden Datenzugängen. Diese Informationen werden nicht vor jedem Schritt wiederholt.

Vor einer Bestätigung wird ein vorhandener Haushalt im Wiederherstellungsmodus nur im Arbeitsspeicher normalisiert und um abgelaufene Messtage bereinigt. Sein gespeicherter Stand bleibt dabei unverändert. Erfolgreiches ausdrückliches Speichern, Wiederherstellen oder Löschen beendet diesen Aufschub. Auch beim späteren normalen Öffnen gelten wieder die normalen Speicherfristen. Abbrechen beendet die geöffnete Sitzung; verspätete Ergebnisse einer alten Sitzung dürfen keine neue Sitzung schließen oder verändern.

Die Sicherung enthält keine Portalpasswörter, Passkeys oder Geräteschlüssel. Fotosicherungen benötigen die aktuelle native Android-App. Die reine Beispielübung und ältere Sicherungen bleiben getrennt unterstützt. [Sicherungsumfang und Grenzen](ZAEHLERFOTOS.md) · [Kryptoverfahren](BACKUP-KRYPTO.md)

Der tatsächliche Test einer vom Galaxy S22 erzeugten Beispieldatei in einem frisch angelegten Android-Emulator wird separat in der Desktop-Mappe dokumentiert. Browserbilder belegen nur das dort beschriebene Layout; sie ersetzen den Android-Laufzeitnachweis nicht.

Nach einer erfolgreichen Übernahme bleibt die eigene Sitzung auch dann offen, wenn du später unter **Daten** erneut eine Sicherung öffnest und abbrichst. Nur der Abbruch der ersten, noch unbestätigten Wiederherstellung führt zurück zur Startseite.
