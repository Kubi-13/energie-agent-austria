# Android: Verbrauchstage sichern und auf ein neues Gerät übernehmen

> **Android-Nachtrag 0.17.66:** Datei- und Fotoarchivübergaben sind vorläufig auf höchstens 8 MiB und bei wenig Arbeitsspeicher weniger begrenzt. Größere gültige Sicherungen werden vollständig und verständlich abgewiesen; Dateien und Fotos bleiben erhalten. Browser/Desktop behalten das 32-MiB-Format. Eine sichere Streaming-Erweiterung ist offen. [Umfang und Nachtests](PRUEFUNG-DAYBREAK-0.17.66.md).


Arbeitsstand **0.17.47**, 5. Dezember 2026. Diese Funktion betrifft ausschließlich die getrennt gespeicherte **Beispielhistorie**. Sie verbindet keinen echten Zähler und benötigt keinen Netzbetreiberzugang. Die Haushaltssicherung mit Vertrag und optionalen Zählerfotos bleibt ein anderer Sicherungstyp.

## Auf dem bisherigen Gerät

1. Öffne **Mit Beispieldaten ausprobieren**. Unter **Daten & Verbindung** wählst und bestätigst du den Beispielzähler, dessen Verlauf auf diesem Gerät gespeichert ist.
2. Öffne **Beispielhistorie auf diesem Gerät → Verbrauchstage sichern**. Die Sicherung startet direkt; prüfe, wie viele Beispieltage enthalten sind.
3. Schreibe den vollständigen **Rettungscode mit neun Gruppen** auf und bewahre ihn getrennt von der Datei auf. Die letzten zwei Gruppen tippst du zur Kontrolle ein.
4. Speichere die verschlüsselte Datei an einem lokalen Ort. Mit **Gespeicherte Sicherung prüfen** kannst du Datei und Code anschließend testen, ohne etwas zu übernehmen.

Die Sicherung schaltet die tägliche Aufgabe des bisherigen Geräts nicht aus. Ohne gespeicherten Verlauf gibt es keine Verbrauchstage zum Sichern. Eine gewöhnliche Haushalts-Beispielübung ist kein Ersatz für diese Historiensicherung.

## Auf dem neuen Android-Gerät: drei Schritte

1. **Datei:** Übertrage die Datei zum Beispiel per USB-Kabel oder unterstütztem USB-Stick. Wähle auf der Startseite **Gerät wechseln · Sicherung öffnen** und dann die Datei.
2. **Code:** Gib alle neun Gruppen des Rettungscodes ein und wähle **Datei prüfen**. Ein falscher Code oder eine beschädigte Datei übernimmt nichts.
3. **Prüfen und übernehmen:** Die Vorschau zeigt **gespeicherte Beispieltage**, das maskierte Ende des Beispielzählers und gegebenenfalls abgelaufene Tage. Bestätige **Diese Beispieltage verschlüsselt auf diesem Gerät speichern** und wähle **Verbrauchstage übernehmen**. Danach öffnet **Verbrauchstage ansehen** die Übersicht und den optionalen lokalen Agenten.

Die bestätigten Tage werden im getrennten Historienbereich dauerhaft verschlüsselt gespeichert. **Die tägliche Aktualisierung ist auf einem neuen Ziel ausgeschaltet.** Sie wird nicht durch die Sicherungsdatei erlaubt. Wenn du sie später möchtest, bestätige unter **Daten & Verbindung** denselben Beispielzähler und wähle bewusst **Speichern und täglich aktualisieren**.

Der Gerätewechsel öffnet für diese Datei keinen früheren Haushalt, keine Anschlussablage und keine Fotosammlung. Er übernimmt auch keine Haushalts-Speicherwahl. Die Bestätigung für die Verbrauchstage ist die bewusste Entscheidung, diese Tage verschlüsselt zu speichern.

## Was in dieser Datei steckt

| Enthalten | Nicht enthalten |
| --- | --- |
| Einer der zwei festen erfundenen Beispielzähler | Echte Zählpunkte oder echte API-Verbrauchswerte |
| Vorhandene Viertelstunden, ihre Messzeitpunkte und ihr Qualitätsstatus | Portalpasswörter, API-Schlüssel, Client-Secrets, Token oder Geräte-Schlüssel |
| Vorhandene Tages- und zugehörige Vorwochenwerte | Verträge, Preise, Einstellungen des Haushalts oder Zählerfotos |
| Feste Kennzeichnung als Beispiel mit 30-Tage-Frist | Freigaben, Android-Aufträge, Generationen, Abruf-/Erfolgszeitpunkte oder Wiederholungsstatus |

Das portable Format heißt intern `consumption-history`, Version 1 im verschlüsselten Sicherungskörper der Version 3. Es enthält nur `version`, `mode`, `retentionDays`, `meterId` und `pairs`. Eine Sammelsicherung mit Haushalt und Fotos entsteht dadurch nicht. Prüfe den Inhalt in der Vorschau; der Dateiname allein unterscheidet die Sicherungstypen nicht zuverlässig.

## Vorhandene Daten und ältere Tage

- **Leeres Ziel:** Die geprüften Tage werden mit einer neuen lokalen Generation übernommen. Die tägliche Aufgabe bleibt aus. Ein schon eingeschalteter, aber leerer Historienbereich gilt nicht als frei ersetzbares Ziel.
- **Exakt gleiche vorhandene Tage:** Es wird nichts doppelt gespeichert. Die eigene tägliche Einstellung des Zielgeräts bleibt unverändert; eine dort bereits eingeschaltete Aufgabe wird weder ausgeschaltet noch neu freigegeben.
- **Abweichender vorhandener Verlauf:** Es wird nichts überschrieben oder vermischt, auch nicht bei einem anderen Beispielzähler. Prüfe zuerst, welchen Verlauf du behalten möchtest. Eine Löschung wäre eine getrennte bewusste Aktion.
- **30-Tage-Frist:** Es zählen Wiener Kalendertage. Auch Vorwochenwerte dürfen nicht älter sein. Ältere Haupttage werden als abgelaufen ausgewiesen; ältere Vergleichswerte entfallen. Eine ausschließlich abgelaufene oder leere Datei speichert nichts.
- **Lücken und Qualität:** Fehlende Viertelstunden bleiben fehlend. Unvollständige Tage und unbestätigte Messqualität bleiben erkennbar. Ein fehlender Vergleich wird nicht durch einen erfundenen Nullwert ersetzt. Die Wiener Zeitumstellung mit 92 oder 100 Viertelstunden bleibt erhalten.

Ändert sich der Zielverlauf zwischen Vorschau und Bestätigung, läuft die Vorschau ab oder wechselt der Wiener Kalendertag, musst du die Datei erneut prüfen. Eine Übernahme darf dann nicht mit unbemerkt geänderten Zahlen fortgesetzt werden.

## Schutz und bekannte Grenzen

Die Datei nutzt die vorhandene Verschlüsselung mit getrenntem Rettungscode. Auf dem Ziel schreibt der native Android-Adapter ausschließlich in die eigene Historienablage und verschlüsselt dort mit dem lokalen Android-Keystore-Schlüssel. Der Schlüssel des bisherigen Geräts wird nicht übertragen. Der native Adapter prüft Nutzlast, Zielrevision, Besitzer, Zeitgrenze und Bestätigung nochmals; eine Oberfläche allein erteilt keine Schreibberechtigung.

Vor einem bereits begonnenen atomaren Schreibvorgang wirkt ein Abbruch ohne Übernahme. Hat Android das atomare Schreiben schon begonnen, kann der pausierte Verlauf trotz anschließendem Abbruch oder Fehler bestehen bleiben. Dann meldet die App keinen bestätigten Erfolg. Öffne den Verlauf und prüfe den Stand, bevor du erneut übernimmst; die App versucht kein unsicheres Zurückrollen.

Mit **Beispielhistorie löschen** entfernst du diesen Verlauf und seine tägliche Aufgabe. Haushaltsprofil, Fotos und Testzugang besitzen andere Löschaktionen. Bereits gespeicherte Sicherungsdateien, Kopien und Papierzettel bleiben außerhalb dieser Löschung. Die 30-Tage-Bereinigung des App-Speichers entfernt keine exportierten Dateien; nicht mehr benötigte Sicherungen löschst du selbst.

Die App lädt die Datei nicht in eine Cloud. Wähle für den cloudfreien Ablauf einen nicht synchronisierten lokalen Speicherort; ein Dateianbieter wie OneDrive, Google Drive oder iCloud kann unabhängig von der App synchronisieren. Datei und Code werden nicht automatisch zwischen Geräten übertragen.

Die native Wiederherstellung dieses Typs gehört zur aktuellen Android-Testapp. Browser, Windows-Demo und iPad erhalten dadurch keinen nativen Historien- oder Hintergrundadapter. Echte API-Daten, physischer Gerätewechsel, Hersteller-/Akkusparverhalten und öffentliche Auslieferung bleiben eigene Abnahmen. Paket- und Testnachweise werden versionsgenau getrennt geführt; diese Anleitung ist kein Sicherheitszertifikat.

[Alle Sicherungstypen](SICHERUNG.md) · [Gespeicherte Historie und tägliche Aufgabe](ANDROID-HISTORIE.md) · [Kryptoverfahren](BACKUP-KRYPTO.md)
