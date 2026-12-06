# Zählercode und Zählerfotos auf Android

Stand: 5. Dezember 2026, lokaler Teststand 0.17.40. Kein öffentlicher Release.

## So funktioniert es

1. Auf der Startseite **Lokal** wählen. Im Schritt **Stromanschluss vorbereiten** oder später unter **Daten** auf **Code am Zähler scannen** tippen.
2. **Code fotografieren** oder **Bild auswählen** wählen. Die Erkennung läuft auf diesem Gerät. Die App öffnet keine Adresse aus einem Code.
3. Die Angaben vergleichen. Ein vollständiger österreichischer Stromzählpunkt beginnt mit AT und hat 33 Zeichen. Eine erkannte Zählernummer bezeichnet nur das Gerät. Der Code kann je nach Betreiber ganz andere Angaben enthalten. Ein fehlender Zählpunkt lässt sich über den Rechnungsscan ergänzen.
4. Netzbetreiber auswählen und den geprüften vollständigen Zählpunkt ausdrücklich bestätigen. **Zählpunkt übernehmen** bereitet den Anschluss vor. Dadurch werden noch keine Verbrauchswerte abgerufen.
5. Wer das Foto behalten möchte, bestätigt das gesondert und tippt auf **Zählerfoto verschlüsselt speichern**. Ohne diesen Schritt bleibt das ausgewählte Bild nur im Arbeitsspeicher der App.
6. Unter **Zählerfoto und Unterlagen** ein gespeichertes Foto auswählen. **PDF für den Elektriker vorbereiten** zeigt die enthaltenen Angaben. Erst **PDF auf diesem Gerät speichern** öffnet die lokale Dateiauswahl. Es wird nichts an einen Elektriker versendet.

## Speicherung und Grenzen

Die Android-App speichert bis zu 20 Fotos mit jeweils höchstens 640 KiB als neu kodierte JPEG-Bilder. EXIF-Daten und ursprüngliche Dateinamen werden nicht in die Sammlung übernommen. Foto und Metadaten liegen gemeinsam AES-256-GCM-verschlüsselt im privaten Android-Verzeichnis `noBackup/meter-documents-v1`. Der separate Schlüssel `energie-meter-documents-v1` liegt im Android Keystore. Er befindet sich weder im Quellcode noch in einer exportierten Datei. Jeder Schreibvorgang verwendet eine neue Zufallsnonce und wird zurückgelesen. Beschädigte Einträge werden als Fehler gemeldet und nicht automatisch ersetzt.

Der Zählpunkt im Haushalt folgt dessen Speicherwahl. Die ausdrücklich bestätigte Fotoablage bleibt unabhängig davon dauerhaft auf diesem Gerät. Vorhandene Haushaltsprofile werden durch das bloße Scannen und Anzeigen nicht gespeichert oder gelöscht. Ein abweichender, bereits gebundener Zählpunkt wird nicht still ersetzt.

**Die verschlüsselte Android-Haushaltssicherung enthält ab 0.17.36 auch die Fotosammlung.** Unter **Daten → Sicherung öffnen → Sicherung erstellen** zeigt die App die enthaltene Fotoanzahl. Datei und getrennten Rettungscode aufbewahren. Beim Wiederherstellen werden vorhandene Fotos erhalten und gleiche Kopien übersprungen. Übernommene Fotos bleiben verschlüsselt auf dem Gerät, auch wenn die Haushaltsangaben nur für die Sitzung geöffnet werden. Ältere Sicherungen bleiben lesbar; Fotosicherungen benötigen die neue Android-Version. Ohne eine Sicherung samt Code sind App-Fotos bei Deinstallation oder verlorenem Geräteschlüssel nicht wiederherstellbar.

Die Sicherung enthält bis zu 20 Fotos mit je höchstens 640 KiB und ist insgesamt auf 32 MiB begrenzt. Vor dem Übernehmen werden Format, Bilder und Kapazität geprüft. Haushalt und Fotoablage haben getrennte Schreibvorgänge. Kann der Fototeil anschließend nicht vollständig bestätigt werden, meldet die App dies ausdrücklich. Dieselbe Datei lässt sich erneut öffnen; vorhandene Fotos werden dabei nicht überschrieben. Nach einem Prozessabbruch können bereits ergänzte Fotos erhalten bleiben und bei der Wiederholung erkannt werden.

Das exportierte PDF ist unverschlüsselt und enthält nur das ausgewählte Foto, dessen Speicherdatum und die zuvor angezeigten Zählerangaben. Andere Vertrags-, Verbrauchs- und Zugangsdaten werden nicht ergänzt. Die App lässt nur lokale Android-Systemanbieter zu, prüft leere Zieldateien und liest die geschriebenen Bytes zur Kontrolle zurück. Bei Abbruch oder Schreibfehler kann eine leere oder unvollständige Datei im gewählten Ordner verbleiben. Diese dort prüfen und bei Bedarf löschen. Exportierte Dateien fallen anschließend unter die Verwaltung des Nutzers und des gewählten Speicherorts.

**Dieses Zählerfoto löschen** fragt vor der Einzellöschung nach. **Lokale Daten entfernen** fragt vor der vollständigen Löschung und entfernt auch die Fotosammlung samt separatem Schlüssel. Bereits exportierte PDFs werden dabei nicht entfernt. Eine Kameraaufnahme verlangt die Android-Kamerafreigabe. Die App erhält keinen allgemeinen Zugriff auf die Galerie.

Diese erste Umsetzung betrifft die native Android-Testapp. Browser, Windows und iPad erhalten dadurch noch keine verschlüsselte Fotosammlung. Die Codeerkennung ist keine Zusage, jeden herstellerspezifischen Code einem Zählpunkt zuordnen zu können. Automatisches Auslesen eines Smartmeters oder ein API-Zugang wird durch einen Codescan nicht hergestellt.

## Technische Prüfung

Die gezielten UI- und Schnittstellentests prüfen getrennte Bestätigungen, Bearbeitungen nach einer Bestätigung, ungültige Daten, mehrdeutige Codes, nicht ausführbare URL-Inhalte, Abbruch, verspätete Antworten und PDF-Fehler. JVM-Tests prüfen die Speicher- und Metadatenregeln. Der tatsächliche Handytest und seine Grenzen sind separat in der Desktop-Mappe dokumentiert. Ein Hosttest ersetzt weder einen Android-Keystore-Test noch die optische Prüfung der Kamera.

Die lokale Barcode-Erkennung verwendet die fest geprüfte Bibliothek ZXing Core 3.5.4. Ihre Apache-2.0-Lizenz und Herkunft sind unter `android/vendor/zxing-core` beigefügt. Die MIT-Lizenz des eigenen Projekts bleibt bestehen.
