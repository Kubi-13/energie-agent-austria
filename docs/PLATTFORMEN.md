# Plattformen, Installation und Offline-Nutzung

Stand: 6. Dezember 2026. **Vorbereitung 0.17.50**. Freigabe-Assistent und Qualitätsanzeige werden zuerst lokal mit Beispieldaten geprüft. Prüfergebnisse sind immer an das konkrete Paket und Testsystem gebunden. Der vorherige Android-Paketstand ist 0.17.49; dessen Nachweise werden nicht automatisch auf 0.17.50 übertragen. Frühere Windows-/Ubuntu-Belege gelten für die dort genannten Versionen.

## Aktueller Plattformstand

| Plattform | Vorhanden und belegt | Vor öffentlicher Freigabe offen |
| --- | --- | --- |
| Android: native App | Gebündelte lokale Oberfläche ab Android 8 / API 26; Keystore-Speicher, Rechnungserkennung und Beispielhistorie. Neue Prüfungen sind an Version und Paketprüfsumme gebunden. | Weitere Handys/Tablets, minimale Android-/WebView-Version, TalkBack, Speicherfehler, Altprofil-Update, dauerhafte Herausgebersignatur und Store-Freigabe. |
| Android: Browser/PWA | Gemeinsame lokale Oberfläche; Browserprüfungen mit simulierten Geräte- und Dateischnittstellen. | Reale Installation, Offline-Neustart und Browser-/Passkey-Anbieter. Browser- und APK-Speicher bleiben getrennt. |
| iPad und iPhone | Responsive Browseroberfläche und simulierte Tabletbreiten; keine native iOS-App. | Realer Nachweis für Installation, Offline-Start, Kamera, Dateiauswahl, Passkey und Wiederherstellung. Android-Fotoablage dort nicht verfügbar. |
| Windows 11 | Lokale Browser-App aus Quellcode. Historischer MSI-Installations-/Updatenachweis 0.17.1 auf 0.17.2. | Kein aktueller freigegebener Installer. Der frühere öffentliche Download wurde zurückgezogen. |
| Linux | Quellcode-Start mit Python und Browser vorgesehen; ältere Ubuntu-/PWA-Prüfungen sind versionsbezogene Vorbelege. | Aktuelles Quellarchiv auf Ubuntu samt Installation und Offline-Neustart erneut abnehmen. Kein distributionsspezifisches Paket. |
| macOS | Quellcode-Start mit Python und Browser vorgesehen. | Aktueller realer Gerätenachweis und natives Paket fehlen. |

APK- und Quellarchiv-Abgleich der eingebetteten App-Dateien beweist keine identische Java-/DEX-Übersetzung. [Gerätewechsel](GERAETEWECHSEL.md) · [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) · [API-Freigabe](API-NACH-FREIGABE.md)

## Android ohne Rechner starten

Das vorherige Testpaket heißt **`Energie-Agent-Austria-Android-0.17.49-test.apk`**, die App **Energie Agent Austria** und die Paketkennung `at.energieagent.austria.test`. Für 0.17.50 ist der entsprechend neue Paketstand samt eigener Prüfsumme und Ergebnis maßgeblich; die Nummer allein belegt keine Prüfung. Testpakete sind lokal testsigniert und keine Play-Store-Produkte. Ein Android-App-Bundle und dessen Play-Test liegen für diese Nachweise noch nicht vor. Der öffentliche Herausgeberfingerabdruck steht weiterhin auf `UNCONFIGURED`.

Die App benötigt auf dem Gerät weder Python noch einen laufenden Rechner. Die Startseite bietet **Lokal auf diesem Gerät**, **Mit Beispieldaten ausprobieren** und **Gerät wechseln · Sicherung öffnen**. Online-Konto und P2P bleiben vorbereitete Erweiterungen. Beispiel und eigener Haushalt bleiben getrennt.

Der neue Freigabe-Assistent übt nur die spätere Zustimmung mit erfundenen Daten. Er registriert keinen Marktpartner, sendet keine EDA-Nachricht und startet keine echte Portal-Anmeldung. Der lokale Agent berücksichtigt die Qualität vorhandener Werte; unbekannte Qualität wird nicht zu gemessenen Werten hochgestuft. [Funktionsgrenzen](FREIGABE-UND-QUALITAET.md)

Der Android-Teststand fordert **CAMERA**, **ACCESS_NETWORK_STATE** und **RECEIVE_BOOT_COMPLETED** an, hat keine **INTERNET**-Berechtigung und deaktiviert WebView-Debugging, Klartextverkehr und Android-Cloudsicherung. Der Portal-Link kann nach Antippen einen externen Browser öffnen; dadurch gelangen keine Portalwerte in die App. Echte automatische Netzbetreiberabrufe sind nicht angeschlossen; tägliche Jobs verarbeiten ausschließlich die ausdrücklich aktivierte Beispielhistorie. Neue Pakete benötigen ihre eigene Manifestprüfung.

Eigene Haushaltsangaben bleiben zunächst in der Sitzung. **Auf diesem Gerät merken** speichert sie im getrennten verschlüsselten App-Speicher mit Android-Keystore-Schlüssel. Bestätigte Zählerfotos besitzen eine eigene verschlüsselte Ablage und bleiben auch bei einer Haushaltssitzung ohne dauerhafte Speicherung erhalten. Wer das entsperrte Gerät nutzt, kann angezeigte Angaben lesen. [Sicherung](SICHERUNG.md) · [Fotos](ZAEHLERFOTOS.md)

## Quellcode am Rechner ausprobieren

Python 3.11 oder neuer installieren und das vollständige Quellarchiv entpacken. Unter Windows **Start.cmd** öffnen; alternativ:

```text
python -B start.py --local --port 8846 --open
```

Auf macOS/Linux gegebenenfalls `python3` verwenden. Der lokale Standardmodus benötigt keinen API-Zugang. `localhost` und `127.0.0.1` bezeichnen das gerade verwendete Gerät, nicht ein anderes Tablet.

Der gesonderte experimentelle API-Modus verwendet **Start-API.cmd**. Vor einem Moduswechsel das laufende Startfenster mit **Strg+C** beenden. Derselbe Browser und dieselbe App-Adresse sind für vorhandene lokale Daten nötig. Andere Ports oder der Wechsel zwischen `localhost` und `127.0.0.1` führen zu getrennten Speicherbereichen. Dieser API-Versuch ist kein bestätigter produktiver Zugang. [API-Einrichtung](WIENER-NETZE-API.md)

## Browser/PWA und Offline-Start

Auf einem anderen Handy oder Tablet braucht die Browser-App eine vertrauenswürdige HTTPS-Adresse. Der Quellcodedownload richtet weder diese Bereitstellung noch das Zertifikatsvertrauen ein. Die statischen Programmdateien benötigen keine persönlichen Messwerte auf dem Server. Ein eigener API-Dienst ist davon getrennt.

Geeignete Browser bieten **App installieren** oder **Zum Home-Bildschirm hinzufügen**. Das ist eine vorgesehene Nutzung, kein Nachweis erfolgreicher Installation auf iPadOS. Die Offline-Vorbereitung speichert öffentliche App-Dateien; persönliche Daten benötigen eine eigene Speicherentscheidung. Browser oder Nutzer können beide Speicher wieder entfernen.

Dauerhafte eigene Browserprofile sind an den verschlüsselnden Passkey-Modus mit PRF-Unterstützung gebunden. Ohne geeigneten Passkey wird nur für die Sitzung gearbeitet. Weitere Fenster dürfen den dauerhaften Haushalt nicht gleichzeitig verwalten. Die Browserprüfung mit virtuellem Authenticator ersetzt keine Abnahme von Windows Hello, Safari oder mobilen Passkey-Anbietern. [Anmeldung](ANMELDUNG.md)

Installation und erneutes Öffnen ohne Verbindung müssen am konkreten Zielgerät geprüft werden. Vorhandene lokale Daten können dann angezeigt werden; neue Portalwerte entstehen dadurch nicht. Weder Browser-App noch Android-Testpaket garantieren Timer oder Hintergrundabruf bei geschlossener App.

**Lokal** beschreibt Datenhaltung und Auswertung auf dem Gerät. Eine künftig freigegebene direkte Netzbetreiber-Verbindung kann Internet benötigen, ohne eine eigene Cloud einzuführen. Eine mögliche Cloud-Ausgabe bleibt ausdrücklich getrennt: eigene App-IDs, Ursprünge, Datenablagen und Schlüssel, kein automatisches Hochladen oder Teilen lokaler Datensätze. Die aktuelle Vorbereitung baut keinen Cloud-Dienst.

## Gerätewechsel und Löschgrenzen

Die verschlüsselte **`.eaa-backup`-Datei** mit getrenntem Rettungscode dient der Wiederherstellung. Android unterstützt Haushalt und Zählerfotos; die native Fotoübernahme ist für den .40-Emulatorlauf belegt. Browser und iPad besitzen diese Android-Fotoablage nicht. Es gibt keine automatische Cloud- oder Gerätesynchronisation. [Einfacher Ablauf](GERAETEWECHSEL.md) · [Plattformumfang der Sicherung](SICHERUNG.md)

Eine bestätigte Löschung entfernt den jeweils angegebenen lokalen Bestand. Heruntergeladene Sicherungen, andere Geräte und Betreiberkonten müssen getrennt behandelt werden. Ein aktueller Test mit einem echten Altprofil auf einem zweiten physischen Gerät steht aus. [Datenorte und Löschung](../PRIVACY.md)

## Historische Nachweise

- **Android .38, Galaxy S22:** Fotosicherung, falscher Code, Wiederherstellung und erneutes Öffnen nach Prozessneustart mit erfundenem Foto. Quelle: Dokument 08 der Auditmappe. Kein .40-Update-/Altprofilnachweis auf diesem Handy.
- **Windows 0.17.1 → 0.17.2:** Installation und Update im isolierten Windows-11-Gast. Dieser Nachweis gehört ausschließlich zu den damaligen MSI-Dateien. [Historischer Updatebericht](UPDATE-PRUEFUNG.md)
- Frühere Browser-, Ubuntu- und Androidläufe gelten für die in ihren Berichten bezeichneten Pakete. Alte Versionsangaben sind keine aktuellen Plattformfreigaben.
