# Plattformen, Installation und Offline-Nutzung

Version 0.17.1 verwendet eine gemeinsame Oberfläche und lokale Rechenmodule. Die lokale Übersicht gibt es als Browser-/PWA-Version und als Android-Testhülle mit direkt im APK gebündelter Oberfläche. Zusätzlich existiert ein gesonderter Windows-11-MSI-Test für die manuelle Portal-Anmeldung und die Übernahme eines bestätigten Zählpunkts. Die Android-Testversion benötigt auf dem Gerät weder Python noch einen laufenden Rechner. Eine native iOS-App ist nicht vorhanden. Die vollständige Zielabdeckung steht im [Projektziel](PROJEKTZIEL.md).

## Aktueller Umfang

| Plattform | Vorgesehene Nutzung | Noch zu prüfen beziehungsweise umzusetzen |
| --- | --- | --- |
| Android-Handy und -Tablet: Test-APK | Eigenständige App-Hülle ab Android 8 / API 26 mit aktueller kompatibler System-WebView; gebündelte Offline-Oberfläche und optionale verschlüsselte Profildatei mit Android-Keystore-Schlüssel. Installation und ausgewählte Ansichten bei 200 % Schriftgröße sind in Android-16-Handy-/Tablet-Emulatoren bestätigt. | Physische Geräte, TalkBack, Speicher-/Löschverhalten auf echten Geräten, echter Messwertzugang und Hintergrundarbeit. Kein Play-Store-Produkt. |
| Android-Handy und -Tablet: Browser/PWA | Browser und PWA nach Bereitstellung über vertrauenswürdiges HTTPS. | Tests auf realen Geräten; Browserspeicher bleibt getrennt vom APK und ist nicht zusätzlich durch dessen Keystore verschlüsselt. |
| iPhone und iPad | Browser und gegebenenfalls zum Home-Bildschirm hinzugefügte Web-App. | Tests auf realen Geräten, native iOS-App und plattformspezifische Datenhaltung. |
| Windows | Lokaler Browserstart der Übersicht mit Python oder bereitgestellte HTTPS-App; PWA je nach Browser. Zusätzlich eigener [Windows-11-MSI-Test](WINDOWS-INSTALLER.md) mit nativem Starter, gebündeltem Node und gesondertem Portaltest. Gemeinsamer Historienkern mit freiwilliger DPAPI-Speicherung, Vertragsfeldern und Agentenschalter; Installation, Reparatur und Deinstallation des früheren Testpakets bestätigt. | MSI noch unsigniert; echte Daten, frische Windows-Systeme, weitere Benutzerkonten und Versionsupgrades prüfen. Keine Verbindung zur Android-App. Die jeweils geprüfte Paketfassung steht in der Windows-Dokumentation. |
| macOS | Lokaler Browserstart mit Python oder bereitgestellte HTTPS-App; Web-App je nach Browser und System. | Kein natives macOS-Paket. |
| Linux | Lokaler Browserstart mit Python oder bereitgestellte HTTPS-App; PWA je nach Browser. | Keine distributionsspezifischen Pakete. |

Die Tabelle beschreibt die gemeinsame technische Basis, keine bereits erfolgte Abnahme aller Geräte. Ein responsiver Bildschirmtest ersetzt keinen Test auf der jeweiligen Plattform.

Die gemeinsame lokale Übersicht bleibt auf den vorgesehenen Plattformen gleich aufgebaut: **Übersicht**, **Vertrag**, **Agent** und **Daten & Verbindung**. Der Agentenschalter betrifft die lokalen Rechenhinweise. Der zusätzliche Windows-Portaltest hat derzeit eine gesonderte Oberfläche aus Anmeldung, Zählpunktbestätigung und Auswertung; er ersetzt diese gemeinsame Übersicht noch nicht. Ein externer KI-Dienst ist derzeit auf keiner Plattform verbunden. Die verfügbaren Datenzugänge und Speicherfunktionen unterscheiden sich; eine Oberfläche allein liefert noch keine echten Messwerte.

## Android-Testpaket

Vorgesehener Dateiname: **`Energie-Agent-Austria-Android-0.17.1-test.apk`**. Das Paket heißt auf dem Gerät **Energie Agent Austria** und verwendet die Kennung `at.energieagent.austria.test`. Es wird lokal mit einem Testschlüssel signiert; WebView-Debugging ist ausgeschaltet. Es enthält keine `INTERNET`-Berechtigung, keinen Python-Laufzeitserver und keinen direkten Wiener-Netze-API-Zugang. Der Portal-Link wird nach ausdrücklichem Antippen im externen Browser geöffnet.

Beispielansicht, Vertragsangaben und lokale Rechenhinweise stehen ohne Internet bereit. Das Paket verwendet keine automatische Browserdaten-Migration, keinen nativen JSON-Export, keine Gerätesynchronisierung und kein Cloud-Backup. Installation und Kaltstart wurden über ADB in isolierten Android-16-Handy- und -Tablet-Emulatoren bestätigt. Version 0.16 wurde dort auch mit 200 % Schriftgröße geprüft; der sichtbare Speicher-/Löschablauf wurde mit 0.15 bestätigt. Die elf nativen Instrumentierungsprüfungen bestanden am **3. Dezember 2026** erneut auf der unveränderten installierten **0.17-App** im Handy-Emulator, einschließlich bestätigter Testdatenbereinigung. Das war keine erneute UI- oder Rotationsprüfung. Physische Geräte und TalkBack bleiben ungeprüft. Den genauen Umfang, die Versionszuordnung und Buildvoraussetzungen beschreibt [ANDROID.md](ANDROID.md).

## Auf dem Rechner ausprobieren

Python 3.11 oder neuer installieren und das vollständige Projekt entpacken. Unter Windows **Start.cmd** öffnen; alternativ:

```text
python -B start.py --local --port 8846 --open
```

Auf macOS/Linux gegebenenfalls `python3` verwenden. Der Rechner liefert dabei öffentliche App-Dateien an den Browser. Der lokale Standardmodus benötigt keinen Messdatenserver und keinen API-Zugang. `127.0.0.1` beziehungsweise `localhost` bezeichnet immer das gerade verwendete Gerät und ist keine Tablet-Adresse.

Für einen genehmigten API-Zugang gibt es **Start-API.cmd** beziehungsweise `python -B start.py --wienernetze --port 8846 --open`. Vor dem Wechsel das bisherige Startfenster mit **Strg+C** beenden. Beide Varianten verwenden denselben Port, damit dieselbe Browseradresse auf dieselbe freiwillige Historie zugreift. Zwei Server können diesen Port nicht gleichzeitig verwenden. Ein früherer Test auf Port 8845 besitzt einen anderen Browserspeicher; die App überträgt ihn nicht automatisch.

## Browser-/PWA-Version am Handy oder Tablet öffnen

Für die erstmalige Bereitstellung der Browser-/PWA-Version auf einem anderen Gerät braucht es eine vertrauenswürdige HTTPS-Adresse der App. Sie kann statische App-Dateien bereitstellen; persönliche Messwerte müssen dafür nicht auf den Server hochgeladen werden. Dieses Repository veröffentlicht durch seinen Download noch keine solche Adresse und richtet kein Zertifikatsvertrauen auf dem Tablet ein. Das gebündelte Android-Testpaket benötigt diesen Bereitstellungsweg nicht.

Die öffentliche statische App allein stellt keinen Wiener-Netze-API-Zugang bereit. Für neue API-Werte ist zusätzlich der bewusst gestartete Python-API-Modus am selben Ursprung nötig; die Verbindung eines anderen Geräts zu ihm erfordert vertrauenswürdiges HTTPS. Ein direkter, eigenständiger API-Betrieb nur auf Android oder iOS ist noch nicht umgesetzt. [API-Einrichtung](WIENER-NETZE-API.md)

Nach dem Öffnen bieten geeignete Browser eine Installation beziehungsweise **Zum Home-Bildschirm hinzufügen** an. Unter Android liegt dies häufig im Browsermenü; auf iPhone/iPad kann Safari die Web-App zum Home-Bildschirm hinzufügen. Desktop-Browser wie Chrome und Edge bieten bei geeigneten Apps eine Installationsoption in der Adressleiste. Die genauen Menünamen unterscheiden sich. [Browserdokumentation zur PWA-Installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)

## Browser: Offline und Datenspeicherung sind verschiedene Dinge

Die Offline-Vorbereitung speichert die öffentlichen Programmdateien. Erst die gesonderte freiwillige Speicherwahl merkt eigene App-Daten. Beide Speicher können vom Browser oder durch das Löschen von Websitedaten entfernt werden.

Dauerhafter Zugriff auf persönliche App-Daten setzt zusätzlich die unterstützte Web-Locks-Sperre voraus. Die App hält diese Sperre für ein Fenster während seiner gesamten Sitzung. Weitere offene App-Fenster oder Browser ohne diese Funktion arbeiten ohne Zugriff auf den dauerhaften Speicher. Verwende für deine gespeicherten Daten das zuerst geöffnete App-Fenster. Diese Regel verhindert konkurrierende Schreib- und Löschvorgänge zwischen den App-Fenstern; sie ist keine zusätzliche Datenverschlüsselung.

Für den Offline-Mechanismus wird ein sicherer Browserkontext benötigt: HTTPS oder eine lokale Rechneradresse wie localhost. Eine unverschlüsselte Adresse eines anderen Geräts im WLAN bietet diese Voraussetzung normalerweise nicht. [Service-Worker-Dokumentation](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API)

Nach vollständiger Vorbereitung können vorhandene lokale Daten und Beispiele ohne laufenden Python-Server dargestellt werden. Das muss am konkreten Gerät durch erneutes Öffnen ohne Verbindung geprüft werden. Neue Daten aus dem offiziellen Portal kommen dadurch nicht hinzu. Der Portal-Link und freigegebene Netzbetreiberabrufe brauchen Internet. Die lokale Übersicht aktualisiert den Vortag nur auf Anforderung. Nach einem Neuladen prüft sie keine frühere API-Sitzung automatisch; gespeicherte Historie und aktiver Lesezugang bleiben getrennte Zustände.

## Gerätewechsel und Grenzen

Handy, Tablet, verschiedene Browser und das Android-Testpaket verwenden getrennte Speicher. Auch eine andere Browseradresse oder ein anderer Port kann einen anderen Speicherbereich bedeuten. Der JSON-Export der Browser-Version erlaubt das Aufbewahren vorhandener eigener Daten; ein Wiedereinlesen über die Oberfläche ist noch nicht umgesetzt. Im Android-Testpaket ist kein Dateiexport verfügbar. Die Alpha synchronisiert Geräte nicht automatisch. [Bedienung und Export](ANLEITUNG.md)

In der Browser-/API-Version entfernt eine bestätigte Löschung den lokalen persönlichen Datenbestand und beendet eine im aktuellen App-Lauf bekannte API-Sitzung am erreichbaren Server. Teilfehler müssen vor einer vollständigen Bestätigung behoben werden. Nach einem Neuladen ungeprüfte frühere Sitzungen sind nicht pauschal eingeschlossen. Die Aktion überträgt keinen Löschbefehl an andere Geräte oder eine offline laufende Instanz. Eine technische Markierung ohne persönliche Angaben bleibt gegen veraltete Schreibzustände erhalten. Vertragsangaben und Einstellungen werden gezielt mitgelöscht; sie unterliegen zuvor nicht der 30-Tage-Messwertfrist.

Die Android-Testversion entfernt bei bestätigter Löschung ihren eigenen lokalen Bestand einschließlich der von ihr gespeicherten verschlüsselten Profildatei. Sie verändert damit weder das Anbieterportal noch Browserprofile. Ihr Android-Keystore-Adapter ist vom unverschlüsselten Browserprofil getrennt und noch auf echten Geräten zu prüfen. Ein iOS-Keychain-Adapter fehlt weiterhin.

Weder PWA noch Android-Testpaket versprechen einen dauerhaften Timer oder Messdatenabruf bei geschlossener App. Eine erfolgreiche Paketkompilierung oder ein Startbildschirm-Symbol ist dafür kein Nachweis. [Android-Umfang und Grenzen](ANDROID.md)
