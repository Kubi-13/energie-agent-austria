# Android-Simulation unter Windows 11

## Ergänzung 0.17.1: Name und Violettton

Am **3. Dezember 2026** wurde `Energie-Agent-Austria-Android-0.17.1-test.apk` erfolgreich als Update auf dem bestätigten Handy-Emulator `emulator-5560` installiert. Die Paketprüfung meldete **versionCode 17001 / 0.17.1-test**. Launcher-Symbol und App-Name, Startseite, Agentenüberschrift und Beispieldiagramm wurden sichtbar geprüft. Der vollständige Name lautet **Energie Agent Austria**; der enge Launcher kürzt ihn am Symbol automatisch ab. Die App blieb mit geöffnetem violettem Beispieldiagramm sichtbar.

182 JavaScript-Tests, drei Android-Buildtests und die Freigabeprüfung bestanden. APK-SHA-256: `d8c43ce4fd17997bca819aa89f4031c703263976113ffd3e4d1d1ec87a3fa22c`. Keine neue Tablet-, Großschrift-, Speicher-/Lösch- oder native Instrumentierungsprüfung. Die bisherigen Emulatornamen und historischen APK-Dateinamen bleiben in diesem Protokoll erhalten, damit frühere Prüfungen nachvollziehbar bleiben.

## Ergänzung 0.17: lokaler Wochenvergleich

Das Paket `Last-Manager-Android-0.17.0-test.apk` wurde auf beiden vorhandenen Emulatoren erfolgreich aktualisiert. Die Kaltstarts meldeten `ok`: Phone 817 ms, Tablet 1073 ms. Seine SHA-256-Prüfsumme lautet `7f2884e257e0d0ebf57f4414fbea444b60c2edc984f6603bb82ef31b7b97d0e3`.

Über die Oberfläche bestätigt: Auf dem Phone bei 100 % Schrift öffnete **Mit Beispiel ausprobieren → Agent** den Wochenvergleich. Am 1. Dezember standen 7,56 kWh den künstlichen Werten vom 24. November mit gerundet 6,05 kWh gegenüber; die Anzeige nannte 1,51 kWh beziehungsweise 25 % mehr. Der Agent ließ sich ausschalten und wieder aktivieren. Auf dem Tablet im Hochformat bei 200 % Schrift war derselbe Vergleich lesbar. Beide Tage sind erfundene Beispiele; es wurden keine echten Haushaltswerte geladen.

182 JavaScript-Tests bestanden. Am **3. Dezember 2026** bestand zusätzlich der Python-Lauf für den unveränderten 0.17-Stand: **141 Tests, davon 138 bestanden und drei unter Windows übersprungen**. Der lokale Bericht liegt in `artifacts/tests-017-python.txt`.

Ebenfalls am **3. Dezember 2026** wurde auf `emulator-5560` die installierte Version mit `dumpsys` als **`0.17.0-test`, versionCode `17000`** und das Ziel mit `ro.kernel.qemu=1` als Emulator bestätigt. Alle **11 nativen Instrumentierungsprüfungen** bestanden; der Runner meldete `nativeSmokeResult=PASS` und `CLEANUP verified` und entfernte das zusätzliche Testpaket erfolgreich. Der lokale Bericht liegt in `artifacts/android-native-smoke-wijtx_5a/result.txt`. Paket und Produktcode wurden dafür nicht geändert. [Prüfumfang](../android/instrumentation/README.md)

Dieser ergänzende Lauf prüfte native Speicherung und deren Fehlerfälle, **keine sichtbare Speicher-/Löschbedienung, Bildschirmtastatur, Rotation oder Activity-Lebenszyklen**. Dafür gelten weiterhin die nachfolgenden UI-Nachweise aus 0.16 und 0.15.

Dieser Ablauf beschreibt die getrennte Testumgebung für **Energie Agent Austria**. **0.16.0-test** wurde auf Phone und Tablet installiert und mit Systemschriftgröße bis **200 %** sichtbar geprüft. Die Speicher-/Löschabläufe und die elf nativen Instrumentierungsprüfungen sind separat als Nachweise der **Basisversion 0.15.0-test** dokumentiert; sie wurden für 0.16 nicht erneut ausgeführt. TalkBack, physische Geräte und echter Messwertabruf bleiben offen. [Android-Paket und Build](ANDROID.md)

## Mit 0.16.0-test bestätigt

Der finale Prüfstand **preflight016b** wurde unverändert auf `emulator-5560` und `emulator-5562` installiert. Alle **13 gebündelten App-Assets** wurden als bytegleich mit dem aktuellen Quellstand geprüft. Seine SHA-256-Prüfsumme lautet:

```text
1ca15add63e8c5bda9b4a9c58444b665f223bdd89858ce0e7acc95250c723c20
```

- **Phone:** `am start -W` meldete `COLD`, Status `ok`, **826 ms**. Bei **200 % Systemschrift** blieben die vier Navigationsbeschriftungen im **2×2-Raster** lesbar. Nach einem Bereichswechsel war die Bereichsüberschrift sichtbar; die aufklappbaren Angaben zur Datenquelle standen darunter. Der Versionsfuß stand am Inhaltsende oberhalb der Navigation.
- **Tablet:** `am start -W` meldete für **preflight016b** `COLD`, Status `ok`, **838 ms**.
- Die Tablet-Sichtprüfungen im Querformat bei **100 % Systemschrift** fanden am vorherigen 0.16-Prüfstand **preflight016a** statt: Beispiel mit **7,56 kWh, 96 Intervallen und Diagramm**, Bereichsüberschrift nach einem Wechsel und unmittelbare Bestätigung nach Übernahme von Vertragsangaben. Der anschließende Stand **preflight016b** änderte ausschließlich die CSS-Anpassung für Ansichten bis 460 Pixel Breite; diese 100-%-Abläufe wurden dabei nicht erneut als eigene Prüfung ausgeführt.
- Auf dem Tablet blieben bei **200 % Systemschrift im Quer- und Hochformat** alle vier Navigationsbeschriftungen lesbar. Bereichsüberschrift nach Wechsel, Beispielansicht sowie Ein- und Ausschalten des Agenten wurden sichtbar geprüft.

Zum Abschluss wurde das Phone auf `font_scale=1.0` zurückgestellt und erneut geöffnet. In dieser Standardansicht waren die vier Navigationsbereiche sowie Portal- und Beispielknopf lesbar sichtbar. Das Tablet blieb für den Vergleich auf `font_scale=2.0`. Diese Sichtprüfungen ersetzen weder TalkBack-Tests noch eine allgemeine Barrierefreiheits- oder Gerätefreigabe. Die elf nativen Instrumentierungsprüfungen wurden **nicht nochmals für 0.16 ausgeführt**; ihr Nachweis bleibt der folgende 0.15-Basislauf.

Während der beschriebenen 0.16-UI-Prüfungen wurde kein sichtbarer Absturz der Energie-Agent-Austria-App beobachtet. Für den 0.16-Testzeitraum **ab 23:18 Uhr** enthielten die geprüften Protokolle beider Emulatoren keine Fatal-/Crash-Einträge; die App-Exit-Historie zeigte nur erwartete Paketupdates beziehungsweise manuelle Force-Stops. Der Crash-Puffer des Tablets war leer. Der Phone-Puffer enthält jedoch einen älteren Absturz von **`org.chromium.webview_shell` um 23:09:29** nach dem Portal-Link-Test mit 0.15 und vor den 0.16-Prüfungen. Dieser Eintrag gehört zum externen AOSP-Testbrowser, nicht zum Paket `at.energieagent.austria.test`. Der Portalaufruf wurde deshalb **nicht bis zur vollständigen Nutzung im Browser bestätigt**. Das ist eine bekannte Grenze dieser Testumgebung; ein pauschal leerer Crash-Puffer für beide Geräte wird nicht behauptet.

## Mit Basisversion 0.15.0-test bestätigt und noch offen

- Das APK wurde gebaut; Ausrichtung, Testsignatur und die 13 vorgesehenen App-Assets wurden geprüft.
- Auf Windows 11 mit **WHPX** startete **Android 16 AOSP, API 36, x86_64**, mit Pixel-7-Profil. `sys.boot_completed` lieferte `1`, `adb install` meldete `Success`.
- `am start -W` meldete einen Kaltstart (`Cold`) mit Status `ok` bei **1113 ms**. Die verwendete **System-WebView war 133.0.6943.137**.
- Über die Oberfläche bestätigt: Start aus dem Android-Launcher, leere Übersicht und Datenbereich, Beispiel mit **7,56 kWh und 96 Intervallen**, Agent aus/an sowie Hoch- und Querformat.
- Alle **11 nativen Instrumentierungsprüfungen** für unter anderem AndroidStorage, Keystore, AtomicFile, NativeBridge und Assets bestanden. `CLEANUP verified` bestätigte die Bereinigung; die zusätzliche Instrumentation-APK wurde deinstalliert. Die Ziel-App blieb installiert; Produktionscode und App-Manifest wurden nicht geändert. [Prüfumfang und Wiederholung](../android/instrumentation/README.md)
- Über die sichtbare Bildschirmtastatur wurde **Test** als Stromanbieter eingegeben und übernommen. Formular und Navigation blieben oberhalb der Tastatur erreichbar. Nach **Auf diesem Gerät merken** zeigte die App verschlüsselten Speicher an; nach Prozessstopp und Kaltstart war die Angabe wieder vorhanden.
- **Lokale Daten entfernen** wurde über die Oberfläche bestätigt und als erfolgreich gemeldet. Nach erneutem Prozessstopp und Kaltstart war das Anbieterfeld leer. Dieser Ablauf verwendete nur eine erfundene Vertragsangabe; kein Messwert- oder Diagrammdatensatz wurde gespeichert.
- Der externe Portal-Link-Test mit 0.15 führte später zu dem oben eingeordneten Absturz des AOSP-Testbrowsers; ein vollständig erfolgreicher Portalablauf ist daher nicht nachgewiesen. Die Prüfung mit 200 % Systemschrift folgte erst mit 0.16; TalkBack, physische Geräte und echter Messwertabruf bleiben offen.
- Zusätzlich wurde ein getrenntes virtuelles **Pixel Tablet** mit **2560×1600 Pixeln bei 320 dpi** eingerichtet. Das AVD **LastManager_API36_Tablet** bootete auf Port **5562** erfolgreich (`sys.boot_completed=1`); die unveränderte **0.15.0-test**-APK wurde mit `Success` installiert. Bei diesem ersten 0.15-Setup wurde die Tablet-App noch nicht über die Oberfläche geprüft. Die hier aufgeführten 0.15-Bedienungs- und Instrumentierungsnachweise stammen vom Phone; die späteren Tablet-UI-Prüfungen sind oben bei 0.16 dokumentiert.

Die anfängliche Meldung `window crop is outside captured monitor` bei der Fensteraufnahme wurde gelöst: Mit **Windows+Umschalt+Pfeil links** wurde das aktive Emulatorfenster auf den anderen Monitor verschoben. Danach war die oben beschriebene Sichtprüfung möglich. Das Problem der Aufnahme auf mehreren Monitoren behindert die Sichtprüfung nicht mehr.

## Vorhandene Umgebung

Die folgenden Pfade liegen neben dem Projektordner im Arbeitsverzeichnis:

```text
Arbeitsverzeichnis/
  energie-agent-austria/
  android-simulation-sdk/
  android-simulation-state/avd/LastManager_API36_Phone.avd/
  android-simulation-state/avd/LastManager_API36_Tablet.avd/
```

Beide AVDs verwenden Emulator **37.3.10**, `platform-tools/adb.exe` und das vorhandene **Android-16-AOSP-Image, API 36, default/x86_64**. Sie teilen die SDK-Komponenten, haben aber getrennte AVD-Datenordner und getrennte App-Speicher. Es ist kein Google-/Play-Store-Image und kein Cloudkonto erforderlich.

| Umgebung | AVD | ADB-Ziel | Display | Bestätigter Stand |
| --- | --- | --- | --- | --- |
| Phone | `LastManager_API36_Phone` | `emulator-5560` | Pixel 7, 1080×2400, 420 dpi | 0.17: Wochenvergleich bei 100 %, am 03.12. zusätzlich 11 native Prüfungen; frühere UI-Nachweise: 0.16 große Schrift, 0.15 Speicher-/Löschbedienung |
| Tablet | `LastManager_API36_Tablet` | `emulator-5562` | Pixel Tablet, 2560×1600, 320 dpi | 0.17: Wochenvergleich bei 200 % im Hochformat; 0.16: UI bei 100 % sowie 200 % im Quer-/Hochformat |

Das Tablet wurde mit den bereits vorhandenen Komponenten angelegt; dafür wurden keine zusätzlichen Pakete heruntergeladen und keine Lizenz erneut angenommen. Phone und Tablet können nebeneinander laufen, sofern genügend Arbeitsspeicher verfügbar ist. Jeder ADB-Befehl muss sein Ziel ausdrücklich mit `-s` nennen. Gleicher App-Paketname bedeutet nicht gemeinsamen Datenspeicher.

Die SDK-Lizenz wurde bei dieser Vorbereitung nach ausdrücklicher Nutzerwahl angenommen. Wer eine eigene Umgebung neu einrichtet, muss die zugehörigen Lizenzbedingungen selbst prüfen und im SDK Manager selbst annehmen. Keine automatischen `yes`-Pipelines verwenden und keine Annahme aus dieser Anleitung übernehmen. Das isolierte Runtime-SDK enthält derzeit keine ausführbaren Command-Line-Tools unter `cmdline-tools/latest` und keine Build-Platforms/Build-Tools; die folgenden Schritte setzen die vorhandene Umgebung voraus.

## 1. PowerShell vorbereiten

PowerShell im Projektordner **energie-agent-austria** öffnen. Dieser Block setzt die Verzeichnisse nur für das aktuelle Terminal; vorhandene Android-Studio- oder Benutzerprofile werden nicht umgestellt.

```powershell
$simulationWorkspace = Split-Path -Parent (Get-Location).Path
$simulationSdk = Join-Path $simulationWorkspace 'android-simulation-sdk'
$simulationState = Join-Path $simulationWorkspace 'android-simulation-state'
$simulationEmulator = Join-Path $simulationSdk 'emulator\emulator.exe'
$simulationAdb = Join-Path $simulationSdk 'platform-tools\adb.exe'

$env:ANDROID_HOME = $simulationSdk
$env:ANDROID_SDK_ROOT = $simulationSdk
$env:ANDROID_USER_HOME = $simulationState
$env:ANDROID_EMULATOR_HOME = $simulationState
$env:ANDROID_AVD_HOME = Join-Path $simulationState 'avd'

Test-Path -LiteralPath $simulationEmulator
Test-Path -LiteralPath $simulationAdb
& $simulationEmulator -list-avds
& $simulationEmulator -accel-check
```

Die beiden Pfadprüfungen müssen `True` liefern und die AVD-Liste muss das gewünschte AVD enthalten: `LastManager_API36_Phone` beziehungsweise `LastManager_API36_Tablet`. Fehlende Virtualisierungsunterstützung oder belegte Ports zuerst klären; diese Anleitung verändert keine Windows-Sicherheits- oder Virtualisierungseinstellungen.

## 2. Emulator starten

Nur eine Instanz dieses AVD verwenden. Der direkte Aufruf bleibt im ersten PowerShell-Fenster aktiv und öffnet die Emulatoroberfläche:

```powershell
& $simulationEmulator -avd LastManager_API36_Phone -port 5560 -no-audio -camera-back none -camera-front none -no-metrics -no-snapshot -gpu software -no-boot-anim
```

In einem zweiten PowerShell-Fenster ebenfalls den Projektordner öffnen und den Variablenblock aus Schritt 1 ausführen. Anschließend:

```powershell
& $simulationAdb -s emulator-5560 wait-for-device
& $simulationAdb -s emulator-5560 shell getprop sys.boot_completed
```

Erst fortfahren, wenn die zweite Abfrage `1` ausgibt. Falls nötig, diese Abfrage später wiederholen. Die bloße ADB-Erreichbarkeit bestätigt noch keinen fertigen Android-Start. `-no-snapshot` verhindert das Laden und Speichern von Emulator-Snapshots; vorhandene App-Testdaten werden dadurch nicht gelöscht.

Optional das vorhandene **Tablet** in einem eigenen PowerShell-Fenster starten; keine zweite Instanz desselben AVD starten und nicht den Phone-Port verwenden:

```powershell
& $simulationEmulator -avd LastManager_API36_Tablet -port 5562 -no-audio -camera-back none -camera-front none -no-metrics -no-snapshot -gpu software -no-boot-anim
```

Den Tablet-Start im zweiten Terminal gezielt prüfen:

```powershell
& $simulationAdb -s emulator-5562 wait-for-device
& $simulationAdb -s emulator-5562 shell getprop sys.boot_completed
& $simulationAdb -s emulator-5562 shell wm size
& $simulationAdb -s emulator-5562 shell wm density
```

Im bestätigten Lauf meldete das Tablet `1`, `Physical size: 2560x1600` und `Physical density: 320`. Sein Fenstertitel lautet **Android Emulator - LastManager_API36_Tablet:5562**. Diese Befehle prüfen den Emulatorstart; die App wird erst im nächsten Schritt geöffnet.

## 3. Test-APK installieren und App öffnen

Das APK muss zuvor mit einem vollständigen **Build-SDK** vorbereitet werden. Das isolierte Runtime-SDK oben reicht hierfür derzeit nicht aus. Der geprüfte Buildaufruf im Projekt lautet:

```text
python -B scripts/build_android.py --sdk <Build-SDK> --jdk <JDK> --output-dir <Ausgabeordner>
```

Benötigt werden Platform 36, Build-Tools 36.0.0 und JDK 17 oder neuer; die Build-Vorbereitung verwendet JDK 21. Der Ausgabeordner liegt außerhalb des Projekts oder unter `artifacts`. Details zur lokalen Testsignatur und Prüfsumme stehen in [ANDROID.md](ANDROID.md). Der Build installiert nichts automatisch.

Im zweiten PowerShell-Fenster den tatsächlichen APK-Dateipfad eingeben. Alle folgenden Gerätebefehle nennen ausdrücklich den Emulator und richten sich nicht an ein angeschlossenes Handy:

```powershell
$simulationApk = Read-Host 'Vollständiger Pfad zu Last-Manager-Android-0.16.0-test.apk'
if (-not (Test-Path -LiteralPath $simulationApk -PathType Leaf)) { throw 'APK-Datei nicht gefunden.' }
Get-FileHash -LiteralPath $simulationApk -Algorithm SHA256
& $simulationAdb -s emulator-5560 install -r $simulationApk
if ($LASTEXITCODE -ne 0) { throw 'Installation fehlgeschlagen; vorhandene App nicht als neuen Teststand starten.' }
& $simulationAdb -s emulator-5560 shell am start -W -n 'at.energieagent.austria.test/at.energieagent.austria.MainActivity'
```

Die Prüfsumme mit der zum APK gehörenden `.sha256`-Datei vergleichen. Installation und App-Start einzeln auf Fehlermeldungen prüfen. `install -r` erhält vorhandene Testdaten bei einem passenden Update; ein Signaturfehler ist kein Anlass, Daten ungefragt zu löschen oder Geräteschutz abzuschalten.

Optional dieselbe zuvor geprüfte APK auf dem **Tablet** installieren. Der eigene Serial verhindert, dass die parallele Phone-Installation verändert wird:

```powershell
& $simulationAdb -s emulator-5562 install -r $simulationApk
if ($LASTEXITCODE -ne 0) { throw 'Tablet-Installation fehlgeschlagen.' }
& $simulationAdb -s emulator-5562 shell pm path at.energieagent.austria.test
```

Für einen anschließenden Tablet-UI-Test die App gezielt öffnen:

```powershell
& $simulationAdb -s emulator-5562 shell am start -W -n 'at.energieagent.austria.test/at.energieagent.austria.MainActivity'
```

Die ausgeführten Tablet-Läufe mit 0.15 und 0.16 sind oben getrennt dokumentiert. Diese optionalen Befehle dienen der Wiederholung; Installation und erfolgreicher Kaltstart allein bestätigen noch keine bestandene UI-Prüfung.

## 4. Nur getrennte Beispieldaten verwenden

- Start ohne echte Messwerte prüfen; **Mit Beispiel ausprobieren** muss klar als Beispiel erkennbar bleiben.
- Die vier Bereiche öffnen, den lokalen Agenten aus-/einschalten und große Schrift beziehungsweise die Bildschirmtastatur prüfen.
- Für den Vertrag ausschließlich erfundene Angaben verwenden. Keine realen Zählpunkte, API-Schlüssel, Portal-Passwörter oder Haushaltsdateien in den Emulator übernehmen.
- Freiwilliges Merken, App-Neustart und **Lokale Daten entfernen** mit erfundenen Angaben prüfen. Ein erneuter Start allein darf nicht als erfolgreiche Löschung gewertet werden.
- Den Portal-Link nur bewusst öffnen. Falls im AOSP-Image kein Browser eingerichtet ist, die Rückmeldung prüfen; ein Cloudkonto ist für diesen Test nicht erforderlich. Der Portal-Link importiert keine Messwerte.

SDK, AVD-Dateien, Emulatorprotokolle und Testsignierschlüssel bleiben außerhalb des öffentlichen Quellpakets. Der AVD-Datenordner kann die gespeicherten Testangaben enthalten; deshalb auch dort keine echten Haushaltsdaten verwenden.

Falls beim Antippen eines Eingabefelds keine Bildschirmtastatur erscheint: Im geprüften AVD stand `show_ime_with_hard_keyboard` zunächst auf `0`. Die folgende Änderung auf `1` erlaubte die Bildschirmtastatur trotz erkannter Hardwaretastatur. Sie betrifft ausschließlich den genannten Emulator; eine App-Codeänderung war nicht nötig:

```powershell
& $simulationAdb -s emulator-5560 shell settings get secure show_ime_with_hard_keyboard
& $simulationAdb -s emulator-5560 shell settings put secure show_ime_with_hard_keyboard 1
```

Danach das Eingabefeld erneut antippen und die Bildschirmtastatur sichtbar prüfen. Diese Einstellung ist nur eine Hilfe für die isolierte Testumgebung, keine Voraussetzung für die Nutzung auf einem echten Handy.

Die Systemschriftgröße lässt sich für jeden Emulator getrennt prüfen und auf **200 %** setzen. Nur die Befehle für das gewünschte Ziel ausführen:

```powershell
& $simulationAdb -s emulator-5560 shell settings get system font_scale
& $simulationAdb -s emulator-5560 shell settings put system font_scale 2.0
& $simulationAdb -s emulator-5562 shell settings get system font_scale
& $simulationAdb -s emulator-5562 shell settings put system font_scale 2.0
```

Danach Bereichswechsel, Navigation, Überschriften, Formular und Tastatur sichtbar prüfen. Zum gezielten Zurücksetzen auf **100 %**:

```powershell
& $simulationAdb -s emulator-5560 shell settings put system font_scale 1.0
& $simulationAdb -s emulator-5562 shell settings put system font_scale 1.0
```

Diese Befehle verändern die Systemeinstellung des jeweils genannten Emulators, nicht die App-Version. Im dokumentierten Abschlusszustand waren beide Emulatoren noch auf **200 %** eingestellt; die Rücksetzbefehle sind optional und wurden dafür nicht ausgeführt.

## 5. App und Emulator beenden

Nur die Test-App stoppen; ihre gespeicherten Testdaten bleiben dabei erhalten:

```powershell
& $simulationAdb -s emulator-5560 shell am force-stop at.energieagent.austria.test
```

Den Emulator gezielt beenden:

```powershell
& $simulationAdb -s emulator-5560 emu kill
```

Es wird kein globales `adb kill-server` benötigt. Andere Geräte oder Emulatoren sollen unberührt bleiben. Für einen weiteren Test dieselben getrennten Pfade und dasselbe AVD verwenden.

Für das **Tablet** gelten stattdessen die folgenden gezielten Befehle; sie stoppen weder Phone-App noch Phone-Emulator:

```powershell
& $simulationAdb -s emulator-5562 shell am force-stop at.energieagent.austria.test
& $simulationAdb -s emulator-5562 emu kill
```

## Grenzen

Der Emulator kann Bedienung, lokale Speicherung und Fehlerfälle unter dem gewählten Android-Image prüfen. Er ersetzt keine Tests auf einem physischen Handy oder Tablet: Hardware-Keystore, Herstelleranpassungen, Sperrbildschirm, Stromsparverhalten, Touchbedienung und unterschiedliche WebView-Versionen können abweichen. Ein Emulatorerfolg bestätigt weder echte Wiener-Netze-Daten noch eine allgemeine Gerätefreigabe. Die Android-Testversion besitzt weiterhin keinen direkten API-Abruf und keinen angeschlossenen externen KI-Dienst.
