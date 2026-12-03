# Native Android-Speicher- und Katalogprüfung

Dieser Test ergänzt die Host-JVM-Tests um echte Android-Ausführung. Er prüft die Klassen aus der **bereits installierten Test-App** über ein separates, gleich signiertes Instrumentation-APK. Die App muss `at.energieagent.austria.test` heißen und mit dem vorhandenen lokalen Schlüssel aus `private/android-test-signing.p12` signiert sein. Am App-Manifest, an Berechtigungen und am Produktionscode wird nichts geändert.

Der Runner ist ausschließlich für einen wegwerfbaren, leeren Emulator bestimmt. Das Starten von Instrumentation beendet einen gegebenenfalls laufenden App-Prozess; ungespeicherte Bildschirmzustände können dadurch verloren gehen. Während des Tests darf niemand die App bedienen. Vor jeder Mutation prüft der Runner, dass weder die Haushaltsdatei noch deren Dateigenerationen oder der App-Keystore-Schlüssel vorhanden sind. Andernfalls bricht er ab, ohne diese Daten zu löschen. Es werden nur feste Testzeichenketten verwendet. Abschließend werden die erzeugten Dateien und der erzeugte Schlüssel gelöscht und die Abwesenheit überprüft. Das zusätzliche Instrumentation-Paket wird danach deinstalliert; die Ziel-App bleibt installiert.

## Umfang

Die 14 Prüfungen decken folgende Bereiche ab:

- Installierte Berechtigungen, deaktiviertes Backup/Debugging, tatsächlich gebündelte Assets und URL-Allowlist.
- Leeres Lesen ohne Erzeugung einer Datendatei oder eines Schlüssels.
- Der Katalogtest führt die installierten Betreiber- und Modellmodule in einer isolierten WebView aus. Er prüft drei Quellen, die Suche über alle neun Bundesländer, Regionen ohne bekannte Einträge, EVN- und Umlautsuche sowie Android-Berechtigungen für Messwertzugänge.
- Anforderung verbotener lokaler Scriptpfade und eines Pfads mit Query: Die installierte `ContentPolicy` verweigert sie, die Test-WebView erhält lokale 403-Antworten und meldet Ladefehler. Eine erlaubte Kontrollanforderung wird erfolgreich ausgeführt.
- Tatsächliche Ausführung von Registry, Service und Speicher im Arbeitsspeicher der Test-WebView: unveränderliche Anbieterdefinition, gesperrte Android-/Windows-Adapter, trotzdem lesbare Offline-Historie, verworfene Antworten nach Widerruf beziehungsweise erneuter Freigabe und anschließend erfolgreicher neuer Abruf desselben synthetischen Zählpunkts.
- AES-GCM mit echtem Android-Keystore-Schlüssel, nicht exportierbarem Schlüsselmaterial und erneutem Öffnen der Datei.
- Frischer IV bei erneutem Speichern.
- Wiederherstellung aus einer tatsächlichen AtomicFile-Backupgeneration.
- Ablehnung manipulierter Daten ohne stilles Überschreiben und Wiederverwendung erst nach ausdrücklicher Löschung.
- Ablehnung bei fehlendem Keystore-Schlüssel ohne stilles Erzeugen eines Ersatzschlüssels.
- Ablehnung einer unvollständigen ersten AtomicFile-Schreibgeneration.
- Größenbegrenzung beim Lesen einer tatsächlich zu großen Datei.
- Tatsächliche NativeBridge-JSON-Antworten, genau drei exponierte Methoden und Widerruf alter Besitzer.
- Abschließende Löschung sämtlicher Dateigenerationen und des Schlüssels.

Die Tests steuern keine Oberfläche und starten keine Activity. Der isolierte WebView-Test verwendet ein festes Testdokument, lädt die beiden Katalogmodule sowie Analyse, Registry, Service und Speicher unverändert aus dem installierten Bundle über die installierte URL-Policy und liefert ausschließlich boolesche Prüfergebnisse. Er bindet keine NativeBridge ein und liest weder echte Haushaltswerte noch die App-Oberfläche. Für die Quellenrennen verwendet er ausdrücklich einen künstlichen Browseradapter ohne Transport und den reinen RAM-Speicheradapter; die Android-Sperre wird separat geprüft. Netzwerk, Datei-/Contentzugriff, DOM-Speicher, Cookies und Debugging bleiben deaktiviert. Die WebView wird anschließend zerstört; öffentliche Android-/WebView-Versionen stehen im Bericht.

Damit prüfen die Tests insbesondere **nicht** den MainActivity-Requesthandler, sichtbare Bedienung oder Activity-Lebenszyklen, den vollständigen JavaScript-zu-NativeBridge-Aufrufpfad, reale Stromdaten, physische Geräte, Hardware-Keystore-Eigenschaften, OEM-Backupverhalten oder eine forensische Datenlöschung. Der Keystore eines Emulators ist kein Nachweis für hardwaregestützte Schlüssel auf einem echten Telefon.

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

Am **3. Dezember 2026** wurde das APK mit gemeinsamer Anbietergrenze auf dem bestätigten Handy-Emulator `emulator-5560` aktualisiert. Der installierte APK-Inhalt wurde separat über SHA-256 bestätigt: `bcb62f458e1eef7d20758f5d9737b0c3554830b8d3a7ead6249ff67cd6937937`. Alle **14 Prüfungen** bestanden unter Android 16/API 36 und `com.android.webview 133.0.6943.137`, einschließlich der neuen Registry-/Service-/Speicherprüfung. Der Bericht meldet `nativeSmokeResult=PASS`, `passed=14` und `CLEANUP verified`; das Zusatzpaket wurde erfolgreich entfernt. Originalbericht: `artifacts/android-native-smoke-bc5dov5z/result.txt` (lokal, kein Release-Artefakt). Sichtbare Bedienung und MainActivity wurden dabei nicht geprüft.

Am **3. Dezember 2026** wurde das aktuelle APK mit österreichweiter Betreibersuche im bestätigten `emulator-5560` (`LastManager_API36_Phone`, Android 16/API 36) mit `install -r` aktualisiert. Der installierte APK-Inhalt wurde separat über SHA-256 bestätigt: `095bb0d04cf010ee114533ceec81141eb88cb589a6c36e0f677feb1e07dd73cf`. Alle **13 Prüfungen** bestanden unter `com.android.webview 133.0.6943.137`; der Bericht meldet `nativeSmokeResult=PASS`, `passed=13` und `CLEANUP verified`. Das zusätzliche Testpaket wurde erfolgreich entfernt. Originalbericht: `artifacts/android-native-smoke-z0r01t7h/result.txt` (lokal, kein Release-Artefakt). Die Produkt-APK wurde für die Testergänzung nicht verändert. Dieser Lauf belegt die oben beschriebene isolierte Modulausführung und Speicherprüfung, keine erneute sichtbare App-Vorführung.

Am **3. Dezember 2026** wurde die unveränderte installierte App auf `emulator-5560` vor der Prüfung mit `dumpsys` als **`0.17.0-test`, versionCode `17000`** bestätigt; `ro.kernel.qemu=1` bestätigte das Emulatorziel. Alle **11 Prüfungen** bestanden erneut. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11` und `CLEANUP verified`; anschließend wurde das zusätzliche Instrumentation-Paket erfolgreich entfernt. Der lokale Originalbericht liegt in `artifacts/android-native-smoke-wijtx_5a/result.txt` (kein Release-Artefakt). Die Ziel-App und der Produktcode wurden dafür nicht geändert. Das ist keine neue Prüfung der sichtbaren Speicher-/Löschbedienung, Rotation oder Activity-Lebenszyklen.

Auf dem isolierten AOSP-Emulator `emulator-5560` mit Android 16/API 36 und der installierten App `0.15.0-test` bestanden alle **11 Prüfungen**. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11`, `CLEANUP verified` und anschließend die erfolgreiche Deinstallation des zusätzlichen Testpakets. Der lokale Originalbericht dieses Laufs liegt in `artifacts/android-native-smoke-hde11kqy/result.txt` (kein Release-Artefakt).

Offizielle Grundlagen: [Instrumentation](https://developer.android.com/reference/android/app/Instrumentation) und [instrumentierte Tests über die Kommandozeile](https://developer.android.com/studio/test/command-line).
