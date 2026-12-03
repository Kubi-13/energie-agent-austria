# Android-Testhülle

Diese Hülle startet die gebündelte lokale Oberfläche ohne Rechner oder Server. Sie enthält keinen Wiener-Netze-Client und fordert keine Internet-, Kamera-, Konto- oder Speicherberechtigung an. Beispielverbrauch bleibt ein Beispiel. Ein Klick auf das Wiener-Netze-Portal öffnet dessen feste Adresse in einer externen Browser-App; dadurch erhält Energie Agent Austria keinen Zugang zu Messdaten.

`scripts/build_android.py` baut die Test-APK mit einem bereits installierten JDK und Android-SDK ohne Gradle oder Bibliotheksdownloads. Manifest-Paket: `at.energieagent.austria.test`; Launcher: `at.energieagent.austria.MainActivity`. Mindestversion: Android 8.0/API 26. Erforderlich ist eine für das Gerät aktuelle Android-System-WebView-Version. Der Build vergibt Versionsname und Versionscode. Die lokale Testsignatur ist keine Veröffentlichungssignatur.

## Grenzen zwischen Oberfläche und Gerät

Die WebView lädt ausschließlich `https://appassets.androidplatform.net/day.html`. `ContentPolicy` erlaubt genau die gebündelten Dateien aus `assets/www`. Abweichende URLs, Methoden, Query-Strings und Pfadvarianten werden abgewiesen. Die Dokumentadresse darf nur das Hauptdokument sein; andere Dateien dürfen kein Hauptdokument sein. Alle nicht bedienten Requests erhalten eine lokale 403-Antwort. Dateizugriff, Content-Provider-Zugriff, Netzwerk, Popups, Downloads, Service Worker und Web-Berechtigungen sind gesperrt. CSP erlaubt keine Frames und keine Verbindungen. Fremde Webseiten werden nie in der mit der Bridge verbundenen WebView geladen.

`EnergyAndroidHost` bietet drei synchrone JavaScript-Methoden ohne Pfad- oder URL-Parameter:

| Methode | Erfolgsantwort als JSON-String |
| --- | --- |
| `read()` | `{"ok":true,"value":null}` oder `{"ok":true,"value":"…"}` |
| `write(text)` | `{"ok":true}` |
| `remove()` | `{"ok":true}` |

Bei Fehlern wird ausschließlich `{"ok":false}` geliefert. Keine Ausnahme, kein Dateipfad und kein Schlüssel wird weitergegeben. Text ist auf 1.200.000 UTF-16-Codeeinheiten begrenzt; das bestehende JavaScript-Modell validiert die fachliche Struktur. Die native Bridge ersetzt diese Modellvalidierung nicht.

## Ablage und Löschung

Die Oberfläche schreibt erst nach der ausdrücklichen Speicherwahl. `EncryptedStore` verschlüsselt den Datentext mit AES-256-GCM und jeweils neuem 96-Bit-IV. Der Schlüssel liegt im Android Keystore; die authentifizierte, versionierte Hülle liegt als `household-v1.enc` im privaten `noBackupFilesDir`. Es gibt keinen Klartext-Dateicache. `AtomicFile` und eine native prozessweite Sperre schützen vor überlappenden Schreibvorgängen. Die Implementierung prüft den Abschluss eines Schreibvorgangs durch erneutes Lesen. Der Keystore-Schlüssel verlangt keine zusätzliche PIN oder Biometrie bei jeder App-Nutzung.

Ein fehlender Schlüssel, eine beschädigte Datei oder ein Lesefehler dürfen beim nächsten Speichern nicht still überschrieben werden. Erst eine ausdrückliche Löschung erlaubt die Wiederverwendung. Die Löschung entfernt zuerst alle Dateigenerationen, prüft deren Abwesenheit und entfernt anschließend den Schlüssel. Jeder Fehler bleibt sichtbar und die Löschung kann erneut versucht werden. Dies ist keine Zusicherung einer forensischen Überschreibung physischer Flash-Zellen.

`StoreLease` hält genau einen nativen Besitzer pro App-Prozess. Die Übernahme durch eine neue Bridge und der Widerruf beim Schließen erfolgen unter derselben Sperre wie alle Speicheroperationen. Eine alte Activity kann nach einer Löschung durch den neuen Besitzer keine Daten wiederherstellen. `singleTask` und behandelte Konfigurationswechsel vermeiden zusätzliche App-Instanzen. Die App speichert keine WebView-Formularzustände. Beim Beenden oder bei einem Rendererfehler wird die Bridge widerrufen und die WebView zerstört. Ein bloßer Wechsel in den Hintergrund beendet die Sitzung nicht; Android kann den Prozess später selbst beenden.

Backup und Gerätetransfer werden im Manifest und in beiden XML-Regelsätzen deaktiviert; die Datendatei liegt zusätzlich außerhalb des Android-Backupbereichs. `FLAG_SECURE` sperrt gewöhnliche Screenshots und schützt die Vorschau zuletzt verwendeter Apps. Diese technischen Maßnahmen ersetzen weder eine Gerätesperre noch aktuelle Betriebssystemupdates und sind keine Datenschutz-Zertifizierung.

## Prüfungen

`android/tests/run-tests.ps1` kompiliert und prüft `EncryptedStore`, `StoreLease` und `ContentPolicy` mit einem lokalen JDK. Die Tests verwenden kontrollierbare Speicher- und Schlüsseladapter und prüfen insbesondere Integrität, Fehler beim Löschen, Nichtüberschreiben beschädigter Datensätze sowie Widerruf und konkurrierenden Besitzerwechsel. Sie benötigen weder Android-SDK noch Netzwerk und prüfen **nicht** Android Keystore, AtomicFile auf einem Gerät, WebView oder die Benutzeroberfläche.

`android/instrumentation/run.py` baut dagegen ein separates Instrumentation-Test-APK für einen ausdrücklich freigegebenen, leeren Android-Emulator. Es verwendet die bereits installierten App-Klassen und den vorhandenen lokalen Testsignaturschlüssel; die eigentliche App wird nicht geändert. Ohne `--run-disposable-emulator` wird nur gebaut. Der Runner startet keine Activity und verwendet keine UI-Automation, Screenshots oder WebView-Debugging. Zusätzlich zu Speicher und Bridge führt eine isolierte WebView die installierten Suchmodule und die gemeinsame Anbietergrenze mit festen RAM-Daten aus und prüft erlaubte beziehungsweise gesperrte lokale Scriptpfade. Das ersetzt keine Bedienprüfung der App. Einzelheiten und die 14 bestandenen Emulatorprüfungen stehen in [instrumentation/README.md](instrumentation/README.md).

Vor einer Freigabe auf einem echten Android-Gerät zu prüfen: Start im Flugmodus; Beispiel- und echte Daten getrennt; Speichern nach Zustimmung und Wiederöffnung; Löschen und Wiederöffnung; Prozessende während eines Schreibvorgangs; Rotation; große Systemschrift; Tastatur und Systemleisten; externer Portalaufruf; Rückkehr aus dem Browser; aktuelle und minimale unterstützte Android-/WebView-Versionen. Ein erfolgreicher APK-Build ist kein Ersatz für diese Tests.

## Offizielle Grundlagen

- [Lokale Inhalte in einer WebView](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)
- [Sicherheitsgrenzen nativer JavaScript-Bridges](https://developer.android.com/privacy-and-security/risks/insecure-webview-native-bridges)
- [Android Keystore](https://developer.android.com/privacy-and-security/keystore)
- [Backup und Gerätetransfer](https://developer.android.com/identity/data/autobackup)
- [AtomicFile und notwendige eigene Synchronisierung](https://developer.android.com/reference/android/util/AtomicFile)
