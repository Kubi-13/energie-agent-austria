# Android-Haushaltssicherung 0.17.14 – Entwicklungsprüfung

Stand: 4. Dezember 2026. Nur erfundene Daten, lokale Tests und isolierte Browserkontexte. Keine Installation auf einem Benutzergerät, keine echten Zugänge, keine Veröffentlichung. Dieser Bericht ist keine unabhängige Sicherheitszertifizierung.

## Implementierter Umfang

Die bewusst geöffnete **Eigene Übersicht** unterstützt Verbrauchstage mit Viertelstundenwerten, Vertragsdaten, Strompreis, Agent-/Anzeigeeinstellungen, Sparversuch und Anschlussangaben. Derselbe validierte Haushalt ist verschlüsselt zwischen Browser und neuer Android-Übersicht übertragbar. API-Zugänge und Passkeys werden nicht übertragen. Bestehende Daten werden nur nach entschlüsselter Vorschau und Bestätigung ersetzt; eine ältere Anschlussdatei ergänzt ausschließlich die dazu passenden Anschlussangaben.

Android startet weiterhin im Beispiel. Erst **Daten → Eigene Übersicht öffnen** liest den neuen Haushalt. Es wird keine automatische Migration aus Altprofilen vorgenommen. Die dauerhafte Speicherung ist freiwillig; auf einem leeren Gerät bleiben wiederhergestellte Werte zunächst im Arbeitsspeicher, bis **Auf diesem Gerät merken** gewählt wird. Die UI weist darauf hin und fragt vor dem Verlassen einer ungespeicherten Sitzung nach. Auch das Abschalten der Speicherung verlangt eine Rückfrage.

## Nachweise

| Prüfung | Beobachtung | Grenze |
| --- | --- | --- |
| Gesamte JavaScript-Regression | 557 bestanden, keine übersprungen. | Modultests, synthetische Fixtures und lokale Wegwerfserver. |
| Python-Regression | 190 ausgeführt: 187 bestanden, drei übersprungen. | Zwei Symlink-Prüfungen wegen Windows-Rechten und eine POSIX-Dateirechte-Prüfung nicht ausgeführt. |
| Host-JVM | 31 bestanden, davon zwölf neue `HouseholdLease`-Fälle. | Echte Java-AES-GCM-Logik mit Testdatenträgern/-schlüsseln, keine Android-Keystore-Laufzeit. |
| Neuer Android-Gerätewechsel | Zehn gezielte Tests mit echter Backup-WebCrypto und zwei getrennten Android-JavaScript-Kontexten. Vollständige Daten, persistenter Neustart und gleiche lokale Agent-Auswertung geprüft. | Native Speicherbrücken sind ausdrücklich simuliert. |
| Browserablauf | Zehn Szenarien bestanden, davon drei neue für den vollständigen Android-Haushalt. Eine Browser-Sicherung wurde übernommen, Vertrag und Preis über die Android-Oberfläche geändert, neu gesichert und auf einem zweiten Android-Kontext bestätigt wiederhergestellt. Ein frischer Kontext lud die kopierte native Testablage erneut. | Acht Chromium-Szenarien im Offline-Testmodus; zwei WebKit-Szenarien mit lokal abgefangenen Ressourcen und blockierten externen Routen. Kein physisches Gerät. |
| Rechnungserkennungs-UI | Fünf bestehende Browserabläufe bestanden. | OCR und native Aufnahme sind dort Test-Fixtures; keine erneute Kameraprüfung. |
| Android-Quellen | Alle 18 Javaquellen gegen API 36 kompiliert. Test-APK 0.17.14-test / Versionscode 17014 gebaut und Signatur geprüft. | Lokales Testzertifikat, kein Herausgeberzertifikat; keine Installation/Updateprüfung dieser Version. |

Die vollständigen Protokolle gehören zur lokalen Testmappe. `tests/android-household-device.test.cjs`, `tests/android-household-platform.test.cjs`, `tests/android-household-boot.test.cjs` und die erweiterten Browser-/UI-Tests sind im Quellpaket enthalten. `tests/backup-flow.browser.cjs` verwendet keine echten Portal- oder KI-Dienste. Beobachtete externe/API-Anfragen in den Browserszenarien: null. Das ist kein Mitschnitt des Betriebssystemverkehrs.

Die alte WebKit-Grenze bleibt ausdrücklich bestehen: Unter Windows verhindert dessen Offline-Emulation selbst das Lesen eines neu erzeugten lokalen Blob. Deshalb sind die beiden WebKit-Szenarien mit gesperrten externen Routen, aber ohne diesen Emulationsschalter ausgeführt. Es gibt keinen Netzwerk-Fallback in der Anwendung und daraus folgt keine iPadOS-Gerätefreigabe.

## Schutz vor Veränderung von Altprofilen

- `HouseholdStorage` besitzt einen festen neuen Dateinamen `household-v2.enc` im von Android vom Backup ausgeschlossenen App-Verzeichnis und den eigenen Keystore-Alias `energie-household-v2`.
- Frühere `household-v1.enc`-Dateien, deren Alias `last-manager-private-v1` und die separate Anschlussablage werden vom neuen Haushaltsweg nicht geöffnet oder migriert. Der allgemeine alte `NativeBridge`-Zugang bleibt ungebunden.
- In den Gerätewechsel-Tests werfen alte Speicher-/Schlüsselzugriffe sofort einen Fehler. Synthetische Altbestände bleiben bytegleich; ihre Zugriffs- und Schlüsselzähler bleiben null. In der Browserprüfung blieb eine getrennte ältere Anschlussvorbereitung ebenfalls unverändert und ungelesen.
- Die native Brücke nimmt keine Pfade, fremden Schlüsselaliasnamen oder URLs entgegen. Internet- und allgemeine Speicherberechtigungen wurden nicht hinzugefügt.

Der Dateiname allein ist kein vollständiger Gerätenachweis. Vor einer öffentlichen Freigabe müssen dieselben Aussagen an echten APK-Installationen und den tatsächlichen Android-Datei-/Keystore-Implementierungen nachgetestet werden.

## Fehler- und Bestätigungsfälle

Geprüft sind falscher Rettungscode, veränderte Datei, unerlaubte Felder, befristete und widerrufene Bestätigung, Abbruch, Speicherfrist, anderer Zählpunkt bei Teilimport, zwischenzeitliche Änderung samt Zurückändern, Besitzerwechsel sowie Schreib-/Löschfehler. Der Beispielimport bleibt im Arbeitsspeicher und wird nicht in eine echte Übersicht umgedeutet.

Native Änderungen vergleichen die zuvor gelesene Revision unter derselben Sperre wie der Schreibvorgang. Die Revision steigt vor jedem zugelassenen Schreib-/Löschversuch, auch bei anschließendem I/O-Fehler. Ein alter Bestätigungszustand bleibt dadurch nicht gültig. Erfolgreiches Schreiben/Löschen verlangt eine Kontrolle durch erneutes Lesen. Bei einem Fehler in dieser Kontrolle kann ein Schreibvorgang bereits dauerhaft erfolgt sein; die Oberfläche verlangt deshalb erneutes Prüfen und behauptet keine unveränderte Datei.

Korrupte neue Daten werden nicht automatisch überschrieben oder durch ein leeres Profil ersetzt. Ihre ausdrücklich bestätigte Löschung bleibt möglich. Eine alte Sicherungsdatei wird beim Import erneut auf die 30-Tage-Frist geprüft; die Datei außerhalb der App wird dabei nicht verändert oder automatisch gelöscht.

## Vor Nutzung auf echten Geräten offen

1. Update des passenden gleich signierten APK auf einem Wegwerf-Android-Gerät mit synthetischem Altprofil; Start, neue Übersicht, Neustart und Rückkehr zur Demo kontrollieren. Alte Dateien und Schlüssel müssen unverändert bleiben.
2. Datei tatsächlich über lokalen Ordner oder USB zwischen zwei Android-Geräten übertragen; System-Dateiauswahl, volle Ablage, Prozessabbruch und realen Android Keystore prüfen. Datei und Rettungscode getrennt halten.
3. Echten Betriebssystem-Netzwerkmitschnitt und unabhängigen Gegenaudit durchführen. Bestehende Windows-Updatenachweise anderer Versionen und frühere Android-Emulatortests gelten nicht automatisch für dieses APK.
