# Verschlüsselte Sicherung · Prüfstand 0.17.13

Stand: 4. Dezember 2026. Entwicklungstest mit ausschließlich erfundenen Daten. Kein unabhängiger Gegenaudit und keine Freigabe für echte Portal- oder KI-Zugänge. Es wurden weder Benutzergeräte bedient noch persönliche Profile geöffnet.

## Ergebnis und Umfang

Die Sicherung und bestätigte Wiederherstellung sind implementiert. Die Browser-Tagesansicht überträgt einen validierten Haushalt, die Android-Testhülle ausschließlich ihre getrennten Anschlussangaben. Die Windows-Demo und der Übungsmodus arbeiten nur mit Beispieldateien. Android-Altprofile bleiben ausgeschlossen. [Bedienung und genaue Plattformgrenzen](SICHERUNG.md)

Zum Öffnen sind Datei und zufälliger Rettungscode erforderlich. AES-GCM schützt Inhalt und gebundene Metadaten; HKDF leitet den Dateischlüssel aus dem 160-Bit-Code ab. Vor jeder Änderung wird der Inhalt begrenzt, validiert und angezeigt. Eine Bestätigung gilt einmalig, höchstens fünf Minuten und nur für den zuvor geprüften Zielzustand. Beim Wiederherstellen gilt erneut die 30-Tage-Frist für Messtage. [Format und Kryptotests](BACKUP-KRYPTO.md)

## Beobachtete Prüfungen

| Prüfung | Beobachtung | Grenze |
| --- | --- | --- |
| JavaScript-Regressionssuite | 536 Tests bestanden, keine übersprungen. Einschließlich Kryptografie, Gerätewechsel, Bestätigung, Löschung, verspätete Antworten und bisheriger Sicherheits-/Lasttests. | Lokale Softwaretests mit künstlichen Daten. |
| Python-Regressionssuite | 189 Tests ausgeführt: 186 bestanden, drei übersprungen. | Zwei Symlink-Prüfungen wegen Windows-Berechtigungen und eine POSIX-Dateirechte-Prüfung nicht ausgeführt. |
| Zwei getrennte Geräte-Kontexte | Echte verschlüsselte Datei auf A erstellt, auf B geprüft und erst nach Bestätigung gespeichert; gleiche Daten und lokale Agent-Auswertung nach Kaltstart. | JavaScript-Kontexte mit verschiedenen Ursprüngen, keine physischen Geräte. |
| Browserablauf Chromium | Eigener synthetischer Haushalt mit sieben Tagen exportiert, in neuem Browserprofil wiederhergestellt, erneut gesperrt/geöffnet. Falscher Code und Vorschau verändern den Speicher nicht. Verlorener Passkey durch neuen virtuellen Authenticator ersetzt. | Chromium mit virtuellem CTAP2.1/PRF-Gerät; kein Windows Hello oder realer Passkey-Anbieter. |
| Android-Oberfläche im Browser | Anschlussdatei zwischen zwei getrennten Ansichten übertragen. Bestätigung vor Schreibzugriff; Übung berechnet den entschlüsselten Verbrauch und lässt den Anschluss unverändert. Kein Aufruf der alten Profilbrücke. | Native Datei- und Speicherbrücken ausdrücklich simuliert. |
| WebKit-Tabletoberfläche | Echte Kryptografie, Dateidownload, Dateiauswahl und Übungswiederherstellung in zwei getrennten Kontexten bei 820 px bestanden. Externe Anfragen durch Testrouten gesperrt. | Windows-WebKit, kein iPadOS. Offline-Emulation war aus: Sie blockiert in dieser Engine sogar `new Blob(...).text()` mit `NotReadableError`. Alle Testressourcen kamen aus lokalen Dateien. |
| Windows-Beispielseite | Tatsächlicher Dateidownload über `file://`, Wiederherstellung von sieben Beispieltagen, Abweisung einer eigenen Haushaltssicherung. Keine Profilablage gelesen. | Headless Chrome, keine neue MSI-Installation oder Startmenüprüfung. |
| Android-Hosttests | 19 JVM-Tests bestanden, einschließlich Dateigröße, Format, ungültigem UTF-8, blockierendem Lesen und Abbruch. | Kein Android-Laufzeittest; Dateianbieter und Betriebssystem-KeyStore nicht damit abgenommen. |
| Android-Paket | APK 0.17.13-test / Versionscode 17013 gebaut; Signatur mit lokalem Testzertifikat geprüft. | Kein Herausgeberzertifikat, keine Installation und kein Update auf einem Gerät. |

Die gemeinsame Browsersuite enthält sieben Szenarien: fünf mit Chromium im Offline-Testmodus und zwei mit WebKit bei gesperrten externen Testrouten. Es wurden dort keine externen oder API-Anfragen beobachtet. Das ist kein Mitschnitt des gesamten Betriebssystemverkehrs. Der separate Windows-Dateiseitentest prüft denselben Unterschied ausdrücklich.

## Gefundene und behobene Probleme

1. **Veraltete Bestätigung nach Zurückändern:** Ein Haushalt konnte geändert und anschließend auf denselben Inhalt zurückgesetzt werden. Der frühere reine Inhaltsvergleich erkannte das nicht. Eine monotone Speicherrevision bindet nun auch diese Änderungen; Android-Anschlussdaten haben denselben Schutz im synchronen Speicheradapter.
2. **Teildatei am gesperrten Einstieg:** Eine Datei nur mit Anschlussangaben darf ein verschlüsseltes Altprofil nicht durch einen leeren Haushalt ersetzen. Der Wiederherstellungsweg für einen verlorenen Passkey akzeptiert deshalb ausschließlich vollständige Haushaltssicherungen. Anschlussdateien lassen sich im bereits geöffneten Browserprofil importieren; ein abweichender gebundener Zählpunkt wird abgewiesen.
3. **Abbruch während geschützter Speicherung:** Die Autorisierung wird vor einer wartenden Wiederherstellung und nochmals nach der Verschlüsselung geprüft. Bei Abbruch bleibt die bisherige dauerhafte Hülle bestehen; der geänderte Zwischenstand wird verworfen und das Profil geschlossen.

Ein zusätzlicher Dateiauswahltest hält die ausgewählte Datei bis zum abgeschlossenen Lesen verfügbar und verhindert, dass eine verspätete Antwort eine neue Auswahl löscht. Die gesonderte WebKit-Diagnose belegt die oben beschriebene Testmodusgrenze; es wurde kein Netzwerk-Fallback in die Anwendung eingebaut.

## Reproduzieren

- `node --test tests/*.test.cjs` verwendet auch lokale Wegwerfserver; die Umgebung muss Loopback-Verbindungen zulassen.
- `node tests/backup-flow.browser.cjs` benötigt Playwright und Chromium; mit gesetztem `PLAYWRIGHT_BROWSERS_PATH` prüft es zusätzlich die vorhandene WebKit-Testengine. `EAA_SCREENSHOT_DIR` ist optional. Der Test verwendet nur lokale Ressourcen über abgefangene Beispieladressen.
- `node tests/windows-backup.browser.cjs` prüft die lokale Windows-Beispielseite und echte Download-Dateien.
- `android/tests/run-tests.ps1` prüft native Hilfsklassen auf der Host-JVM. Der APK-Build erfolgt mit `scripts/build_android.py`; seine Ausgabe dokumentiert Testsignatur, Version und SHA-256.

## Noch auf Geräten nachzuweisen

- Android: System-Dateiauswahl in einem lokalen Ordner, Speichern mit erneutem Lesen, Abbruch, Speicherknappheit, App-Neustart und tatsächliche Dateiübertragung auf ein zweites Testgerät. Bei Fehler kann eine unvollständige verschlüsselte Datei zurückbleiben; die App löscht keine fremden Dateien.
- Browser: reale Passkey-Bestätigung und Wiederherstellung auf unterstützten Geräten; Downloads und nicht synchronisierte lokale Ordner tatsächlich kontrollieren. Ein OS-Cloudordner oder synchronisierter Passkey wird nicht allein durch den Verzicht auf eine App-Cloud deaktiviert.
- iPadOS, unabhängiger Gegenaudit und Betriebssystem-Netzwerkmitschnitt. Ein zweiter gleichzeitig gültiger Passkey, QR-Geräteabgleich und echte Netzbetreiber-Zugänge gehören weiterhin nicht zu diesem Nachweis.

Die alte Installation und der Rettungscode sollten erst nach erfolgreicher Prüfung des wiederhergestellten Testprofils verworfen werden. Die App löscht externe Sicherungsdateien nicht automatisch; deren Aufbewahrung liegt außerhalb der laufenden Messtage-Löschfrist.
