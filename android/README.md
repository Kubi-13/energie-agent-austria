# Android-Testhülle

## Aktuelle private Pilotkorrektur 0.17.69

`--pilot` bleibt ein getrenntes lokales Vorbereitungspaket `at.energieagent.austria.pilot`, ohne INTERNET und mit gesperrtem Anbieterzugang. Die aktuelle Kontoverknüpfung ist nicht bestätigt. Echte Schlüssel werden noch nicht eingegeben.

Der native Sicherungsrundlauf von 0.17.68 wurde nach sechs von zehn Prüfgruppen abgebrochen: Androids legitimer Alias des privaten NoBackup-Ordners wurde abgelehnt und ein leeres Wiederherstellungsziel blieb gesperrt. Kein Überschreiben beobachtet; die eigene Testablage wurde nachweislich bereinigt. 0.17.68 bleibt als Diagnosebeleg unverändert. 0.17.69 besitzt eine neue Paketidentität. Am neuen APK sind die native Basisprüfung (10 Gruppen), der Archiv-Rundlauf (10 Gruppen) und die leere native Oberfläche (4 Gruppen) im isolierten Emulator bestanden. Erfundene native Datensätze wurden nach Prozessende und eigenem Emulatorneustart mit neuer PID und unveränderten Ciphertextprüfsummen wieder geöffnet; eigene Testbereinigung bestätigt. Ein unabhängiger Gegenaudit, physische Geräte-/SAF-Bedienprüfung sowie echter TLS-/Anbieter-/Jobbetrieb bleiben offen.

[Prüfstand 0.17.69](../docs/PRUEFUNG-PILOT-0.17.69.md) · [Nächste Schritte](../docs/API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md)

## Historische Pilotvorbereitung 0.17.68

`--pilot` baut das getrennte Paket `at.energieagent.austria.pilot` mit nativer Einrichtung, eigener verschlüsselter API-Historie und Verlaufssicherung. Kontoverknüpfung und aktuelles Anmeldeprofil sind noch unbestätigt: Die Richtlinie bleibt fest gesperrt, das APK hat keine INTERNET-Berechtigung. Die drei persönlichen Zugangsfelder werden noch nicht freigegeben. Keine vorhandene Test-App oder ihr Profil wird dadurch ersetzt. [Stand und nächste Schritte](../docs/API-PILOT-0.17.68-NAECHSTE-SCHRITTE.md) · [Prüfung](../docs/PRUEFUNG-PILOT-0.17.68.md).

Die folgenden Versionsabschnitte dokumentieren frühere Entwicklungsschritte und ihre damaligen Nachweise.

## Vollständiger neuer Haushalt ab 0.17.14

Die Beispielansicht bleibt der Start. **Daten → Eigene Übersicht öffnen** öffnet einen getrennten Haushalt mit Verbrauchstagen, Vertrag, Einstellungen und Anschlussangaben. Seine Speicherung ist freiwillig; vollständige verschlüsselte Sicherungen sind mit der Browser-Tagesansicht austauschbar. `HouseholdHost` verwendet ausschließlich `household-v2.enc` und `energie-household-v2`; `HouseholdLease` serialisiert Änderungen mit Revision und Besitzerprüfung. Die frühere `NativeBridge` bleibt ungebunden. Es gibt keine automatische Migration aus Haushalts- oder Anschlussaltbeständen. [Anleitung](../docs/SICHERUNG.md) · [Prüfung](../docs/PRUEFUNG-ANDROID-HAUSHALT-0.17.14.md)

## Zählercode und Fotoablage ab 0.17.35

Die Startseite bietet **Lokal auf diesem Gerät** und **Mit Beispieldaten ausprobieren** getrennt an. Im lokalen Stromanschluss-Schritt können QR-/Strichcodes aus einer Kameraaufnahme oder einem gewählten Bild erkannt werden. Jede Übernahme und das dauerhafte Speichern eines Zählerfotos verlangen eigene Bestätigungen. Die neue AES-GCM-Fotoablage ist vom Haushalt und Altprofil getrennt. Der PDF-Export ist ausdrücklich, lokal und unverschlüsselt. Ab 0.17.36 enthält die verschlüsselte Haushaltssicherung auch diese Fotos; beim Wiederherstellen werden vorhandene Bilder erhalten und gleiche Kopien übersprungen. Fotos bleiben nach ausdrücklicher Bestätigung dauerhaft verschlüsselt, auch wenn Haushaltsangaben nur in der Sitzung geöffnet werden. [Vollständiger Ablauf](../docs/ZAEHLERFOTOS.md).

## Rechnungsfoto in 0.17.11

Unter **Daten → Rechnung übernehmen** gibt es eine getrennte Anschlussvorbereitung mit eigener Kamera und lokaler OCR. Nur die bestätigten Felder Zählpunkt/Netzbetreiber gelangen in den separaten verschlüsselten Speicher. CAMERA wird erst bei Nutzung angefragt; INTERNET und allgemeine Speicherrechte bleiben ausgeschlossen. Das alte Haushaltsprofil bleibt ungebunden. Kompilierung und Hosttests ersetzen den noch offenen Kamera-/WebView-/Keystore-Gerätetest nicht. [Details](../docs/RECHNUNGSFOTO.md).

Diese Hülle öffnet auf Handy oder Tablet die **Stromübersicht**. Sie zeigt den Beispielverbrauch des Wiener Vortags und die einzelnen Viertelstunden auf einer Kurve. Der Ablauf funktioniert im Flugmodus. Der lokale Agent vergleicht den Tagesverbrauch bei passenden Tagen mit der Vorwoche. Im Bereich **Agent** lässt sich zusätzlich eine simulierte KI-Antwort mit einem eigenen öffentlichen Testschlüssel anfordern. Beide Beispielschlüssel sind fest im Demo-Modul hinterlegt. Die Beispieltage und die Zusatzantwort werden nur im Arbeitsspeicher gehalten.

Die Test-App fordert keine Internet-, Konto- oder allgemeinen Speicherberechtigungen an. Kamera wird nur für die bewusste Rechnungsaufnahme angefragt; Sicherungsdateien werden über die begrenzte System-Dateiauswahl gewählt. Ein Klick auf das Wiener-Netze-Portal öffnet dessen feste Adresse im externen Browser. Der Abruf neuer eigener Messwerte in die App erfordert einen getrennten, für den jeweiligen Haushalt freigegebenen Anschluss.

`scripts/build_android.py` baut die Demo mit einem bereits installierten JDK, Android-SDK 36 und Build Tools 36.0.0. Die App startet mit `at.energieagent.austria.MainActivity` und benötigt mindestens Android 8.0 (API 26).

## Test- und Veröffentlichungssignatur

| Build | App-ID | Versionsname | Signatur |
|---|---|---|---|
| Standard für lokale Tests | `at.energieagent.austria.test` | `<VERSION>-test` | Vorhandener lokaler Testschlüssel. Auf einem neuen Buildrechner wird bei Bedarf ein neuer Testschlüssel angelegt. |
| `--release` für die öffentliche Demo | `at.energieagent.austria` | `<VERSION>` | Vom Herausgeber bereitgestelltes Zertifikat mit geprüftem SHA-256-Fingerabdruck. |

Die beiden App-IDs können getrennt auf demselben Gerät installiert sein. Für den Altprofiltest 17001 → 17002 werden die ursprünglich geprüften APK mit der Test-ID und demselben Testzertifikat benötigt. Eine öffentliche Demo hat eine eigene Datenablage. Ein späteres Update dieser öffentlichen Demo erfordert wiederum ihre Signieridentität und einen höheren Versionscode.

Für einen künftigen öffentlichen Build:

1. Die nächste unverbrauchte Projektversion in `VERSION` festlegen. Beide Buildwege prüfen das Versionsregister und binden jede Version ihrer App-ID an genau ein Paket. Der numerische Android-Code wird aus der Projektversion berechnet, beispielsweise 17003 für 0.17.3.
2. Einen dauerhaften PKCS12-Signierschlüssel mit gesicherter Wiederherstellung außerhalb der Projektmappe bereitstellen. Der Build verwendet denselben Passwortschutz für den Keystore und den privaten Schlüsseleintrag. Den SHA-256-Fingerabdruck des autorisierten Zertifikats über einen vertrauenswürdigen, vom Build unabhängigen Weg bestätigen. Den bestätigten öffentlichen Fingerabdruck in `releases/identities/android-publisher.sha256` eintragen und die Änderung prüfen und versionieren. Bis zur Einrichtung ist die öffentliche Signierung gesperrt.
3. Im Projektordner den Befehl ausführen und die Platzhalter ersetzen. Das Passwort wird im Terminal verdeckt abgefragt. Für einen nichtinteraktiven Build kann ein Secret-Manager `EAA_ANDROID_STORE_PASSWORD` in der Umgebung des Prozesses bereitstellen.

   ```powershell
   python scripts/build_android.py --sdk "<Android-SDK>" --jdk "<JDK>" --output-dir artifacts --release --keystore "<externer Keystore.p12>" --key-alias "<Freigabealias>" --cert-sha256 "<bestätigter SHA-256-Fingerabdruck>"
   ```

4. Der Build kontrolliert mit `apksigner` die Signatur und den Zertifikatsfingerabdruck und liest mit `aapt2` App-ID, Versionscode und Versionsname aus dem fertigen Paket. Das geprüfte APK und seine Paketprüfsumme erscheinen im Ausgabeordner. Die Veröffentlichung erfolgt anschließend in einem eigenen Freigabeschritt.

## Grenzen zwischen Oberfläche und Gerät

Die WebView lädt die mitgelieferten Ressourcen unter `https://appassets.androidplatform.net/day.html`. Die lokale Dateiliste in `ContentPolicy` begrenzt die erreichbaren Dateien. Die Activity bindet ausschließlich den neuen revisionierten `HouseholdHost` für v2-Haushaltsdaten ein; die frühere `NativeBridge` bleibt ungebunden. Dateizugriff, Netzwerkzugriff aus der WebView, Downloads und Popups sind gesperrt.

## Profil und Lebenszyklus

Die Beispielsitzung bleibt im Arbeitsspeicher. Seit 0.17.14 öffnet die bewusste Aktion **Eigene Übersicht öffnen** zusätzlich den getrennten v2-Haushalt; dauerhaft gespeichert wird erst nach ausdrücklicher Speicherwahl. Die App eröffnet keine Speicherverbindung oder Keystore-Sitzung zum alten v1-Haushaltsprofil und migriert es nicht. Frühere verschlüsselte Profile bleiben bei einem Update erhalten. Die Legacy-v1-Klassen dienen weiterhin den getrennt gekennzeichneten technischen Prüfungen; die aktive v2-Kette hat ihre eigene Instrumentierungsabdeckung.

Das Manifest schließt Backup und Gerätetransfer aus. `FLAG_SECURE` schützt die gewöhnliche Bildschirmaufnahme und Vorschau. Die Mindestversion und die Bedienung auf physischen Geräten sind gesondert zu prüfen.

## Prüfungen

`android/tests/run-tests.ps1` kompiliert und prüft `EncryptedStore`, `StoreLease` und `ContentPolicy` mit einem lokalen JDK. Die Tests verwenden kontrollierbare Speicher- und Schlüsseladapter und prüfen insbesondere Integrität, Fehler beim Löschen, Nichtüberschreiben beschädigter Datensätze sowie Widerruf und konkurrierenden Besitzerwechsel. Sie benötigen weder Android-SDK noch Netzwerk und prüfen **nicht** Android Keystore, AtomicFile auf einem Gerät, WebView oder die Benutzeroberfläche.

`android/instrumentation/run.py` kompiliert standardmäßig ausschließlich die Instrumentierung ohne Schlüssel-/Gerätezugriff. Erst `--build-signed` oder `--run-disposable-emulator` nutzt den lokalen Testsignaturschlüssel. Der Emulatorlauf verlangt ein ausdrücklich leeres Wegwerfziel, die exakte erwartete Appversion und das Fehlen aller v1-/v2-/Rechnungsstores samt Aliassen. Die Basisfixture enthält 25 Fälle mit aktiver HouseholdStorage-v2-/HouseholdBridge-/CAS-Abdeckung, synthetischer v1-Canary und echten JS-Bridge-Aufrufen aus einer isolierten WebView; die 14 Legacy-/Katalogfälle bleiben erhalten. Der gesonderte Opt-in `--include-main-activity` ergänzt drei Fälle mit echter MainActivity, installiertem Dokument/Adapter und `finish()`/Activity-Neustart. Keine UI-Klicks, Screenshots oder WebView-Debugging. Ältere 14-PASS-Berichte belegen v2 nicht. Nachweise, sichere Befehle und offene Bedien-/SAF-/Gerätefälle stehen in [instrumentation/README.md](instrumentation/README.md).

Die Abnahme auf einem physischen Android-Gerät umfasst Installation und Update mit künstlichem Altprofil, Start im Flugmodus, Beispielabruf, Agent, erneutes Öffnen, große Schrift und Bedienung mit TalkBack. Der Zustand des Altprofils muss vor und nach dem Durchgang übereinstimmen.

## Offizielle Grundlagen

- [Lokale Inhalte in einer WebView](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)
- [Sicherheitsgrenzen nativer JavaScript-Bridges](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges)
- [Android Keystore](https://developer.android.com/privacy-and-security/keystore)
- [Backup und Gerätetransfer](https://developer.android.com/identity/data/autobackup)
- [AtomicFile und notwendige eigene Synchronisierung](https://developer.android.com/reference/android/util/AtomicFile)
