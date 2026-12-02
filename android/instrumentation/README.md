# Native Android-Speicherprüfung

Dieser Test ergänzt die Host-JVM-Tests um echte Android-Ausführung. Er prüft die Klassen aus der **bereits installierten Test-App** über ein separates, gleich signiertes Instrumentation-APK. Die App muss `at.energieagent.austria.test` heißen und mit dem vorhandenen lokalen Schlüssel aus `private/android-test-signing.p12` signiert sein. Am App-Manifest, an Berechtigungen und am Produktionscode wird nichts geändert.

Der Runner ist ausschließlich für einen wegwerfbaren, leeren Emulator bestimmt. Das Starten von Instrumentation beendet einen gegebenenfalls laufenden App-Prozess; ungespeicherte Bildschirmzustände können dadurch verloren gehen. Während des Tests darf niemand die App bedienen. Vor jeder Mutation prüft der Runner, dass weder die Haushaltsdatei noch deren Dateigenerationen oder der App-Keystore-Schlüssel vorhanden sind. Andernfalls bricht er ab, ohne diese Daten zu löschen. Es werden nur feste Testzeichenketten verwendet. Abschließend werden die erzeugten Dateien und der erzeugte Schlüssel gelöscht und die Abwesenheit überprüft. Das zusätzliche Instrumentation-Paket wird danach deinstalliert; die Ziel-App bleibt installiert.

## Umfang

Die elf Prüfungen decken folgende Bereiche ab:

- Installierte Berechtigungen, deaktiviertes Backup/Debugging, tatsächlich gebündelte Assets und URL-Allowlist.
- Leeres Lesen ohne Erzeugung einer Datendatei oder eines Schlüssels.
- AES-GCM mit echtem Android-Keystore-Schlüssel, nicht exportierbarem Schlüsselmaterial und erneutem Öffnen der Datei.
- Frischer IV bei erneutem Speichern.
- Wiederherstellung aus einer tatsächlichen AtomicFile-Backupgeneration.
- Ablehnung manipulierter Daten ohne stilles Überschreiben und Wiederverwendung erst nach ausdrücklicher Löschung.
- Ablehnung bei fehlendem Keystore-Schlüssel ohne stilles Erzeugen eines Ersatzschlüssels.
- Ablehnung einer unvollständigen ersten AtomicFile-Schreibgeneration.
- Größenbegrenzung beim Lesen einer tatsächlich zu großen Datei.
- Tatsächliche NativeBridge-JSON-Antworten, genau drei exponierte Methoden und Widerruf alter Besitzer.
- Abschließende Löschung sämtlicher Dateigenerationen und des Schlüssels.

Die Tests steuern keine Oberfläche und starten keine Activity. Damit prüfen sie insbesondere **nicht** die MainActivity-Lebenszyklen, den vollständigen JavaScript-zu-WebView-Aufrufpfad, reale Stromdaten, physische Geräte, Hardware-Keystore-Eigenschaften, OEM-Backupverhalten oder eine forensische Datenlöschung. Der Keystore eines Emulators ist kein Nachweis für hardwaregestützte Schlüssel auf einem echten Telefon.

## Ausführen

Ein lokal installiertes JDK 21 und Android-SDK mit Plattform/Build-Tools 36 sind erforderlich; es werden keine Bibliotheken oder Buildwerkzeuge heruntergeladen. Build ohne Installation:

```powershell
python android/instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8'
```

Build und ausdrücklich freigegebener Emulatorlauf, mit der passenden lokalen ADB-Datei und dem konkreten Emulatornamen:

```powershell
python android/instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8' --run-disposable-emulator --adb 'C:\Pfad\zum\Android-SDK\platform-tools\adb.exe' --serial emulator-5560
```

Der Host-Runner verweigert physische Geräte anhand des Serial-Formats und der Emulator-Systemeigenschaft; der Android-Runner prüft zusätzlich Emulator-Hardwarekennung, Zielpaket und die ausdrückliche Testfreigabe. Ein anderer ADB-Server-Port kann mit `--adb-port` angegeben werden. Ein erfolgreicher ADB-Prozess-Exit allein zählt nicht als Testerfolg: Der Runner verlangt zusätzlich `nativeSmokeResult=PASS` und `CLEANUP verified`.

Builddateien, Test-APK und `result.txt` liegen ausschließlich im ignorierten Verzeichnis `artifacts/android-native-smoke-…`. Es wird kein vorhandener ADB-Server beendet und keine Ziel-App gelöscht oder neu installiert.

## Durchgeführte Läufe

Am **3. Dezember 2026** wurde die unveränderte installierte App auf `emulator-5560` vor der Prüfung mit `dumpsys` als **`0.17.0-test`, versionCode `17000`** bestätigt; `ro.kernel.qemu=1` bestätigte das Emulatorziel. Alle **11 Prüfungen** bestanden erneut. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11` und `CLEANUP verified`; anschließend wurde das zusätzliche Instrumentation-Paket erfolgreich entfernt. Der lokale Originalbericht liegt in `artifacts/android-native-smoke-wijtx_5a/result.txt` (kein Release-Artefakt). Die Ziel-App und der Produktcode wurden dafür nicht geändert. Das ist keine neue Prüfung der sichtbaren Speicher-/Löschbedienung, Rotation oder Activity-Lebenszyklen.

Auf dem isolierten AOSP-Emulator `emulator-5560` mit Android 16/API 36 und der installierten App `0.15.0-test` bestanden alle **11 Prüfungen**. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11`, `CLEANUP verified` und anschließend die erfolgreiche Deinstallation des zusätzlichen Testpakets. Der lokale Originalbericht dieses Laufs liegt in `artifacts/android-native-smoke-hde11kqy/result.txt` (kein Release-Artefakt).

Offizielle Grundlagen: [Instrumentation](https://developer.android.com/reference/android/app/Instrumentation) und [instrumentierte Tests über die Kommandozeile](https://developer.android.com/studio/test/command-line).
