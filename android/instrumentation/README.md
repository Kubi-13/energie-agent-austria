# Native Android-Speicher- und Katalogprüfung

## Aktueller Umfang 0.17.45

Der Basislauf bleibt bei 30, der MainActivity-Opt-in verlangt jetzt 35 Prüfungen einschließlich gespeicherter Beispieltage, Activity-Neustart, Ausschalten und Löschen. Die neue `ExampleHistoryInstrumentation` ist eine getrennte ausdrücklich freigegebene Fixture mit sechs Fällen und Seed-/Check-/Rearm-/Clear-Phasen für ausschließlich eigene Testdaten. Prozess-/Gastreboot und gezielte Systemläufe werden außerhalb des 35er-Laufs dokumentiert. [0.17.45-Prüfbericht](../../docs/PRUEFUNG-HISTORIE-0.17.45.md). Historische Zahlen darunter gelten nur für die genannten Pakete.


## Aktueller Umfang 0.17.44

Der Basislauf verlangt 30 Prüfungen, der MainActivity-Opt-in 34. Neu sind fünf installierte Keystore-/AtomicFile-Fälle für den getrennten Testzugang. Die MainActivity-Kette prüft sieben Tage, Tagwahl, lokalen Agenten sowie bewusstes Speichern, Activity-Neustart und bestätigtes Entfernen. Der isolierte aktuelle Lauf ist bestanden; [Zuordnung und Grenzen](../../docs/PRUEFUNG-ABRUFKETTE-0.17.44.md). Frühere Zahlen und Läufe im folgenden Verlauf sind historische Nachweise.

Die Eingangsprüfung verweigert jetzt auch eine vorhandene `wienernetze-example-access-v1.enc` samt Generationen oder eigene Zugangsschlüssel. Die neue Fixture startet deshalb nur auf dem für diesen Lauf neu angelegten leeren Emulator. Kein Altprofil ist Testmaterial.


Diese Fixture bereitet echte Android-Ausführung ergänzend zu den Host-JVM-Tests vor. Der Standardaufruf kompiliert ausschließlich Javaquellen mit dem lokalen SDK/JDK: keine Schlüsseldatei, Signierung, Installation oder Geräteabfrage. Erst `--build-signed` oder `--run-disposable-emulator` erzeugt mit dem vorhandenen lokalen Testschlüssel ein Instrumentation-APK. Der Android-Lauf prüft Klassen aus der **bereits installierten Test-App** `at.energieagent.austria.test`, die mit derselben Testidentität signiert sein muss. `--expected-version` bindet ihn an die ausdrücklich gewählte installierte Version. App-Manifest, Berechtigungen und Produktionscode bleiben unverändert.

Der Runner ist ausschließlich für einen ausdrücklich freigegebenen, wegwerfbaren, leeren Emulator bestimmt. Das Starten von Instrumentation beendet einen gegebenenfalls laufenden App-Prozess. Während des Tests darf niemand die App bedienen. **Vor jeder Testserie und vor dem ersten Store-Öffnen müssen alle drei bekannten Stores einschließlich `.bak`/`.new` und alle drei Aliase fehlen.** Bei Bestand bricht der Test ohne Bestandslöschung ab. Aufgeräumt werden ausschließlich die nach diesen Prüfungen selbst erzeugten synthetischen Daten. Ein vorhandenes Instrumentation-Paket wird weder ersetzt noch entfernt. Einzelheiten: [RUNNER-SAFETY.md](RUNNER-SAFETY.md).

## Native Erweiterung für 0.17.43

Die Basisfixture enthält **25 Prüfungen**: 14 erhaltene Legacy-/Katalogprüfungen und 11 neue v2-Prüfungen. `--include-main-activity` ergänzt nach deren Cleanup vier echte MainActivity-Fälle, insgesamt **29**. Ältere PASS-Berichte mit 11/13/14 Fällen belegen ausschließlich ihre damaligen v1-/Katalogstände.

Die neuen Fälle verwenden die installierten `HouseholdStorage`, `HouseholdBridge`, `HouseholdLease` und `EncryptedStore`:

- Leeres v2-Lesen erzeugt weder Datei noch Schlüssel. Eine erst nach vollständiger Leere angelegte synthetische v1-Canary bleibt während aller v2-Fälle bytegleich und mit demselben Schlüssel lesbar; v2 übernimmt ihren Inhalt nicht. Der Rechnungsstore bleibt abwesend.
- Echter Android-Keystore, AES-GCM, nicht exportierbares Schlüsselmaterial, frische Nonce und erneutes Store-Öffnen; echte AtomicFile-Backupwiederherstellung.
- Beschädigter Ciphertext, Schlüsselverlust, erste unvollständige `.new`-Generation und übergroße Datei werden ohne stilles Überschreiben abgewiesen. Beschädigter Inhalt lässt sich nur mit aktueller Revision ausdrücklich löschen.
- Exakter Bridgevertrag `read/0`, `write/2`, `remove/1`; veraltete Bestätigungen, zwei konkurrierende Schreiber derselben Revision, ersetzte Besitzer und `close()` können keinen Zustand wiederbeleben.
- Ein testeigener nichtleerer `.new`-Ordner provoziert reale Dateisystemfehler beim Schreiben und Löschen. Fehler invalidieren die alte Bestätigung; fehlgeschlagene Ciphertextlöschung behält den Schlüssel. Das ist keine Datenträger-voll-, fsync-, Stromausfall- oder OEM-Prüfung.
- Eine isolierte echte WebView ruft die installierte HouseholdBridge aus JavaScript auf, prüft CAS, Löschen, Besitzerwechsel und Widerruf. Nur boolesche Prüfergebnisse verlassen JavaScript; kein Profiltext wird protokolliert. Chromium darf eine automatisch erzeugte Nebenanfrage ausschließlich als exaktes lokales `GET /favicon.ico` ohne Hauptframe stellen; auch diese wird lokal mit 403 abgewehrt und getrennt gezählt. Alle anderen unerwarteten lokalen, externen, Hauptframe- oder Nicht-GET-Anfragen führen zum Fehler. Das feste leere Testdokument ersetzt weder MainActivity noch die installierte Benutzeroberfläche.
- Eigenes v2-Cleanup lässt die synthetische v1-Canary unverändert. Anschließend werden ausschließlich beide selbst erzeugten Stores entfernt und die Abwesenheit aller bekannten Generationen und Aliase überprüft.

Ein erfolgreicher Lauf verlangt `nativeSmokeResult=PASS`, `passed=25`, `V2 CLEANUP verified` und `CLEANUP verified`. Die genaue Grenze zwischen Host-, Instrumentierungs- und noch offenen Activity-/Gerätenachweisen steht in [DEVICE-TEST-MATRIX.md](DEVICE-TEST-MATRIX.md).

## Separater MainActivity-Opt-in

Nur mit `--run-disposable-emulator --include-main-activity` startet die Fixture nach den 25 Basistests die echte installierte MainActivity. Nach erneut bestätigter vollständiger Leere erzeugt sie eine eigene synthetische v1-Canary. Sie lässt den produktiven WebViewClient unverändert, lädt das echte `day.html`, prüft die WebView-Sperren und führt den installierten `EnergyAndroidHousehold`-Adapter über echtes JavaScript zu HouseholdBridge und v2 aus. Der ausschließlich synthetische neue Haushalt wird bewusst gespeichert. Explizite JavaScript-`pagehide`-/`pageshow`-Ereignisse dürfen ihn nicht verändern. Nach echtem Activity-`finish()` und erneutem `startActivitySync()` muss er über den installierten Adapter wieder lesbar sein; der alte native Besitzer bleibt widerrufen. Zum Schluss wird v2 ausdrücklich gelöscht und die unveränderte Canary geprüft und aufgeräumt.

Dieser Opt-in verlangt `passed=29` und zusätzlich `MAIN ACTIVITY CLEANUP verified`. Er bestätigt künstliche Anschlussdaten programmatisch in der installierten Oberfläche, prüft nach dem Activity-Neustart die maskierte Startanzeige und die vorausgewählten Angaben und räumt den Testdatensatz wieder auf. Die Fixture prüft außerdem das Verwerfen künstlicher Kameradaten beim Schließen der Activity. Sie öffnet keine Datei-, Kamera- oder SAF-Dialoge und beendet keinen Prozess. Echte Touchbedienung, OS-Hintergrund, Rotation, Prozessneustart und SAF bleiben separate Abnahmen.

## Erhaltene Legacy- und Katalogabdeckung

Die 14 Prüfungen decken folgende Bereiche ab:

- Installierte Berechtigungen, deaktiviertes Backup/Debugging, tatsächlich gebündelte Assets und URL-Allowlist.
- Leeres Lesen ohne Erzeugung einer Datendatei oder eines Schlüssels.
- Der Katalogtest führt die installierten Betreiber- und Modellmodule in einer isolierten WebView aus. Er prüft die 117 gebündelten Katalogeinträge mit regionalen Hinweisen für alle neun Bundesländer, die weiterhin unvollständige Auswahl, EVN- und Umlautsuche sowie Android-Berechtigungen für Messwertzugänge. Die Region sortiert passende Einträge nach vorne und lässt alle anderen auswählbar.
- Die lokale Verfügbarkeitsprüfung bleibt unter Android auch bei einem gesetzten API-Hostflag auf Beispielbetrieb beschränkt. Für Wiener Netze wird `demo-only`, für unbekannte Betreiber `unknown` erwartet. Sämtliche Betreiber liefern `canImport:false` und `connectionConfirmed:false`. Ungültige IDs, unechte boolesche Werte und Getter werden abgewiesen. Der Ressourcen-Handler zählt unerwartete Anfragen und verlangt nach der Katalogprüfung null solcher Anfragen. Die WebView blockiert zusätzlich jeden Netzwerktransport. Dies ist kein Mitschnitt des Betriebssystemverkehrs.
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

Die 25 Basistests steuern keine Oberfläche und starten keine Activity. Die Katalog-WebView verwendet ein festes Testdokument, lädt die beiden Katalogmodule sowie Analyse, Registry, Service und Speicher unverändert aus dem installierten Bundle über die installierte URL-Policy und liefert ausschließlich boolesche Prüfergebnisse. Sie bindet keine NativeBridge ein und liest weder echte Haushaltswerte noch die App-Oberfläche. Für die Quellenrennen verwendet sie ausdrücklich einen künstlichen Browseradapter ohne Transport und den reinen RAM-Speicheradapter; die Android-Sperre wird separat geprüft. Netzwerk, Datei-/Contentzugriff, DOM-Speicher, Cookies und Debugging bleiben deaktiviert. Die WebViews werden anschließend zerstört; öffentliche Android-/WebView-Versionen stehen im Bericht.

Die Basistests prüfen insbesondere **nicht** den MainActivity-Requesthandler oder die installierte UI-Adapterkette. Der gesonderte MainActivity-Opt-in führt das echte Hauptdokument mit produktivem Handler und Haushaltsadapter aus und prüft `finish()`/Activity-Neustart; er ist keine vollständige Requesthandler-Angriffsprüfung. Beide Modi prüfen **nicht** sichtbare Bedienung, OS-Hintergrund-/Rotationsabläufe, echte Prozessneustarts, SAF-Provider, reale Stromdaten, physische Geräte, Hardware-Keystore-Eigenschaften, OEM-Backupverhalten oder eine forensische Datenlöschung. Der Keystore eines Emulators ist kein Nachweis für hardwaregestützte Schlüssel auf einem echten Telefon.

## Ausführen

Ein lokal installiertes JDK 21 und Android-SDK mit Plattform 36 sind erforderlich; es werden keine Bibliotheken oder Buildwerkzeuge heruntergeladen. Standard: ausschließlich kompilieren, ohne Signierung/Schlüssel-/Gerätezugriff:

```powershell
python android/instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8'
```

Für ein signiertes Test-APK ohne Installation zusätzlich `--build-signed` setzen (benötigt Build-Tools 36.0.0 und den vorhandenen lokalen Testschlüssel). Build und ausdrücklich freigegebener Emulatorlauf, mit lokaler ADB-Datei, konkretem neuen Wegwerfemulator und exakter Appversion:

```powershell
python android/instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8' --run-disposable-emulator --adb '<lokale-adb.exe>' --serial '<neuer-emulator-Serial>' --adb-port 5048 --expected-version 0.17.15-test
```

Der Host-Runner verweigert physische Geräte anhand des Serial-Formats und der Emulator-Systemeigenschaft; der Android-Runner prüft zusätzlich Emulator-Hardwarekennung, Zielpaket, Version und die ausdrückliche Testfreigabe. Der Host beendet keinen vorhandenen ADB-Server. Ein erfolgreicher ADB-Prozess-Exit allein zählt nicht als Testerfolg.

Builddateien, Test-APK und `result.txt` liegen in einem neuen Verzeichnis `artifacts/android-native-smoke-…`; ein anderer Ausgabeordner lässt sich über `--output-directory` festlegen. Der Runner löscht oder installiert die Ziel-App nicht. `python -m unittest discover -s android/instrumentation -p test_runner.py -v` prüft seine Host-Sicherheitsgrenzen mit gemockten Subprozessen, ohne Android-Zugriff.

## Durchgeführte Läufe

Am **4. Dezember 2026** bestanden auf dem neu angelegten, getrennten Wegwerfemulator `emulator-5580` mit eigenem AVD-Verzeichnis und ADB-Port 5048 alle **28 aktuellen Prüfungen** einschließlich MainActivity-Opt-in. Der Android-Bericht bestätigt `0.17.15-test`, Code `17015`, Android API 36 und `com.android.webview 133.0.6943.137`. Er meldet `nativeSmokeResult=PASS`, `passed=29`, `V2 CLEANUP verified`, `MAIN ACTIVITY CLEANUP verified` und `CLEANUP verified`; das Zusatzpaket wurde danach erfolgreich entfernt. Es wurden ausschließlich selbst erzeugte synthetische v1-/v2-Daten verwendet. Rohbericht: `output/Releasevorbereitung-0.17.15/Native/android-native-smoke-xyo1ej1_/result.txt`; Hostprotokoll: `output/Releasevorbereitung-0.17.15/Android-Native-Final.log`. Die SHA-256 des tatsächlich installierten Produkt-Test-APK wurde mit `fef1190aa8f6843ee029a9ce702967587bbf5b2b773f8c13e79a8862d76d4f74` bestätigt und stimmt mit dem bereitgestellten APK überein. `output/Releasevorbereitung-0.17.15/Android-Geraetenachweis.json` dokumentiert außerdem Flugmodus `1`, den neuen AVD und das entfernte Zusatzpaket. Emulator und sein separater ADB-Server wurden anschließend beendet. Dies war kein Netzwerk-Paketmitschnitt. Die oben beschriebenen Grenzen insbesondere für SAF, UI-Klickabläufe, OS-Hintergrund/Rotation, Prozessneustarts und Hardware bleiben bestehen.

Vor diesem erfolgreichen Lauf wurden zwei reine Fixtureprobleme korrigiert: Android 36 liefert für `pm path` eines nicht installierten Zusatzpakets Exit 1; der Runner verwendet deshalb die erfolgreiche leere Antwort von `pm list packages --user 0`. Die erste isolierte JS-Bridge-Fixture zählte außerdem die von ihrem eigenen `loadDataWithBaseURL` erzeugte `data:`-Hauptdokumentanfrage als unerwartet. Feste Diagnosecodes belegten die Anfrageklasse; sie war kein Produktangriff und kein nachgewiesener Produktfehler. Die endgültige Fixture lädt ihr festes HTTPS-Testdokument über einen exakten lokalen GET-/Hauptframe-Handler und verlangt genau zwei Dokumentladungen. Unbekannte Anfragen bleiben Fehler; eine etwaige exakte lokale Favicon-Nebenanfrage wird separat gezählt und ebenfalls mit 403 blockiert. Die vorherigen Fehlberichte mit `FAIL after 14` und bestätigtem Cleanup bleiben als Diagnosehistorie erhalten und gelten nicht als bestandene Gesamtläufe. Für diese Korrekturen wurde kein Produkt-Java geändert.

Am selben Tag wurden alle fünf aktuellen Instrumentierungsquellen erfolgreich gegen `android-36/android.jar` kompiliert; alle **31 Host-JVM-Prüfungen** und **8 Host-Runner-Sicherheitstests** bestanden. Protokolle: `output/Releasevorbereitung-0.17.15/Native/`. Diese Compile-/Hostphase verwendete keine Signierschlüssel und führte selbst weder Instrumentierung noch MainActivity aus; ihr Ergebnis ist vom anschließenden echten Android-Lauf getrennt.

Am **4. Dezember 2026** wurde die Fixture für den erweiterten Katalog und `checkAvailability` aktualisiert. Beide Instrumentation-Javaquellen wurden mit dem vorhandenen JDK 21 gegen `android-36/android.jar` erfolgreich kompiliert. Es erschienen nur Warnungen zu Java-8-Zielversion und veralteten Android-APIs. Das exakt eingebettete boolesche Katalog-Prüfskript bestand zusätzlich in einer Host-Node-VM mit gesperrten I/O-Ersatzfunktionen und null Aufrufen dieser Funktionen. Dafür wurden keine Schlüssel, Geräte oder Emulatoren verwendet. Das ist noch keine Android-Ausführung. Die untenstehenden älteren Emulatorberichte gelten für die damaligen APKs. Sie belegen diese neue Fixture noch nicht. Eine erneute native Ausführung mit dem aktualisierten APK steht aus.

Am **3. Dezember 2026** wurde das APK mit gemeinsamer Anbietergrenze auf dem bestätigten Handy-Emulator `emulator-5560` aktualisiert. Der installierte APK-Inhalt wurde separat über SHA-256 bestätigt: `bcb62f458e1eef7d20758f5d9737b0c3554830b8d3a7ead6249ff67cd6937937`. Alle **14 Prüfungen** bestanden unter Android 16/API 36 und `com.android.webview 133.0.6943.137`, einschließlich der neuen Registry-/Service-/Speicherprüfung. Der Bericht meldet `nativeSmokeResult=PASS`, `passed=14` und `CLEANUP verified`; das Zusatzpaket wurde erfolgreich entfernt. Originalbericht: `artifacts/android-native-smoke-bc5dov5z/result.txt` (lokal, kein Release-Artefakt). Sichtbare Bedienung und MainActivity wurden dabei nicht geprüft.

Am **3. Dezember 2026** wurde das aktuelle APK mit österreichweiter Betreibersuche im bestätigten `emulator-5560` (`LastManager_API36_Phone`, Android 16/API 36) mit `install -r` aktualisiert. Der installierte APK-Inhalt wurde separat über SHA-256 bestätigt: `095bb0d04cf010ee114533ceec81141eb88cb589a6c36e0f677feb1e07dd73cf`. Alle **13 Prüfungen** bestanden unter `com.android.webview 133.0.6943.137`; der Bericht meldet `nativeSmokeResult=PASS`, `passed=13` und `CLEANUP verified`. Das zusätzliche Testpaket wurde erfolgreich entfernt. Originalbericht: `artifacts/android-native-smoke-z0r01t7h/result.txt` (lokal, kein Release-Artefakt). Die Produkt-APK wurde für die Testergänzung nicht verändert. Dieser Lauf belegt die oben beschriebene isolierte Modulausführung und Speicherprüfung, keine erneute sichtbare App-Vorführung.

Am **3. Dezember 2026** wurde die unveränderte installierte App auf `emulator-5560` vor der Prüfung mit `dumpsys` als **`0.17.0-test`, versionCode `17000`** bestätigt; `ro.kernel.qemu=1` bestätigte das Emulatorziel. Alle **11 Prüfungen** bestanden erneut. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11` und `CLEANUP verified`; anschließend wurde das zusätzliche Instrumentation-Paket erfolgreich entfernt. Der lokale Originalbericht liegt in `artifacts/android-native-smoke-wijtx_5a/result.txt` (kein Release-Artefakt). Die Ziel-App und der Produktcode wurden dafür nicht geändert. Das ist keine neue Prüfung der sichtbaren Speicher-/Löschbedienung, Rotation oder Activity-Lebenszyklen.

Auf dem isolierten AOSP-Emulator `emulator-5560` mit Android 16/API 36 und der installierten App `0.15.0-test` bestanden alle **11 Prüfungen**. Der Runner meldete `nativeSmokeResult=PASS`, `passed=11`, `CLEANUP verified` und anschließend die erfolgreiche Deinstallation des zusätzlichen Testpakets. Der lokale Originalbericht dieses Laufs liegt in `artifacts/android-native-smoke-hde11kqy/result.txt` (kein Release-Artefakt).

Offizielle Grundlagen: [Instrumentation](https://developer.android.com/reference/android/app/Instrumentation) und [instrumentierte Tests über die Kommandozeile](https://developer.android.com/studio/test/command-line).

## Wiener-Netze-Beispielanschluss ab 0.17.43

Der vierte MainActivity-Fall startet den eingebauten nativen Beispielanschluss in der tatsächlichen App. Er bestätigt einen erfundenen Zählpunkt, lädt Viertelstundenwerte, prüft Übersicht und lokalen Agenten sowie Widerruf und Neustart ohne fortbestehende Beispielsitzung. Frühere Anschlussangaben werden in der Demo nur nach bewusstem Klick gelesen und dort maskiert. Der vollständige Opt-in verlangt jetzt 29 Prüfungen; ältere 28er-Berichte belegen diesen neuen Fall nicht. Reale Zugangsdaten, Provider-Netzwerk und Hintergrundarbeit bleiben außerhalb dieses Tests. [Modulgrenzen](../../docs/ANDROID-WIENER-NETZE.md).

## Getrennter Prozessneustartnachweis 0.17.44

`WienerNetzePersistenceInstrumentation` ist eine zweite, ausschließlich testseitige Instrumentierung. Sie hat kein Default-Programm und verlangt `mode=seed|verify`, `confirmDisposable=yes` und exakt `expectedVersion=0.17.44-test`. Seed verlangt vollständig leere feste Haushalts-/Zugangsspeicher. Verify akzeptiert Löschverantwortung erst nach passender `expectedCiphertextSha256`, überprüfter Fake-Identität und fremden, unveränderten Speicherbereichen. Ein Hostskript muss den eigenen Emulator unabhängig bestätigen und zwischen den Aufrufen tatsächliches force-stop sowie PID-Wechsel belegen. Dies gehört nicht zum Standard-34er-Lauf und darf nicht auf ein vorhandenes Haushaltsprofil angewandt werden. Ergebnis und Grenzen: [0.17.44-Prüfbericht](../../docs/PRUEFUNG-ABRUFKETTE-0.17.44.md).
