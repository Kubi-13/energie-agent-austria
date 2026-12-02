# Android-Testversion 0.17.0

Der Android-Quellstand ergänzt die gemeinsame Oberfläche um eine eigenständige App-Hülle. Das Paket heißt **`Last-Manager-Android-0.17.0-test.apk`** und erscheint auf dem Gerät als **Last Manager (Test)**. Es ist kein Play-Store-Produkt und noch keine für den Alltag freigegebene Version.

Die Oberfläche und ihre Rechenmodule werden in das APK eingebunden. Für den Start auf dem Handy oder Tablet sind weder Python noch ein laufender Rechner oder ein Webserver nötig. Die App verwendet die System-WebView des Geräts; die Programmdateien kommen aus dem Paket.

## Was dieser Teststand kann

- Vier Bereiche: **Übersicht**, **Vertrag**, **Agent** und **Daten**.
- Optionale Vertragsangaben sowie ein- und ausschaltbare lokale Rechenhinweise.
- Lokaler Vergleich mit demselben Wochentag genau sieben Kalendertage zuvor, wenn beide Tage vollständig, von bestätigter Messqualität und gleich lang sind. Ohne echte Datenquelle ist dies in der Android-Testversion nur im getrennten Beispiel nutzbar.
- Eine ausdrücklich gekennzeichnete Beispielansicht ohne echte Haushaltswerte.
- Navigation mit gemessenem Platzbedarf für große Schrift; ein Reiterwechsel führt zur Überschrift der gewählten Ansicht.
- Freiwilliges Speichern im privaten App-Speicher: verschlüsselte Profildatei, Schlüssel im Android Keystore.
- Lokale Daten entfernen; Messwerte unterliegen der gemeinsamen 30-Tage-Regel bei der nächsten Nutzung. Vertragsangaben, Preis und Agent-Einstellung bleiben bis zur Löschung bestehen.
- Das offizielle Wiener-Netze-Webportal nach ausdrücklichem Antippen im externen Browser öffnen.

**Der automatische Wiener-Netze-Abruf ist in dieser Android-Testversion noch nicht verbunden.** Das Paket besitzt keine `INTERNET`-Berechtigung und enthält keinen direkten API-Zugang oder Python-API-Server. Eine Portal-Anmeldung übergibt keine Werte oder Zugangsdaten an die App. Eigene Messwerte werden nicht erfunden; ohne angebundene Quelle bleibt die eigene Verbrauchsübersicht leer.

Es gibt keinen nativen JSON-Dateiexport, keine automatische Übernahme vorhandener Browserdaten, keine Geräte-Synchronisierung und kein Cloud-Backup. Ein externer KI-Anbieter ist nicht angeschlossen. Die APK-Version und die Browser-/PWA-Version verwenden getrennte Speicher, auch auf demselben Gerät.

## Speicherung und Grenzen

**Auf diesem Gerät merken** bleibt zunächst ausgeschaltet. Ohne diese Wahl liegen eigene Angaben nur im Arbeitsspeicher der laufenden Ansicht. Bei gewählter Speicherung wird eine AES/GCM-verschlüsselte Datei im privaten `noBackup`-App-Verzeichnis verwendet; der Schlüssel liegt im Android Keystore. Eine zusätzliche Biometrie-Abfrage ist nicht vorgesehen. Wer ein entsperrtes Gerät benutzt, kann angezeigte Angaben weiterhin sehen.

Die Android-Konfiguration schließt Cloud-Backup und Geräteübertragung für diese App aus. Das Verhalten von Keystore, WebView und Gerätesicherung muss noch auf realen Geräten geprüft werden. Daraus folgt kein allgemeines Sicherheits- oder DSGVO-Zertifikat. [Datenschutz](../PRIVACY.md) · [Sicherheit](../SECURITY.md)

## Voraussetzungen

- Android **8.0 / API 26** oder neuer.
- Eine aktuelle, mit dem Gerät kompatible **Android System WebView**.
- Für den externen Portalzugang ein Browser und Internetzugang; die lokale Beispielansicht braucht beides nicht.

Die Mindestversion ist eine technische Zielvorgabe, keine bestätigte Gerätefreigabe. Eine Installation auf einem physischen Handy oder Tablet wurde für diesen Stand noch nicht nachgewiesen.

## Wochenvergleich ab 0.17

Unter **Agent** erscheint **Vergleich zur Vorwoche**. Der Vergleich verwendet den ausgewählten Tag und ausschließlich den passenden vorhandenen Tag derselben lokalen Haushaltshistorie. Fehlende Intervalle, unbestätigte Messqualität oder unterschiedliche Tageslängen bei der Zeitumstellung verhindern einen Zahlenvergleich. Gemessene null kWh sind gültig; bei null kWh am Vergleichstag wird keine Prozentänderung berechnet.

Das Beispiel erzeugt seinen eigenen Vergleichstag mit 80 % der Beispielwerte. An einem normalen 24-Stunden-Tag sind das 7,56 gegenüber 6,048 kWh, also 1,512 kWh beziehungsweise 25 % mehr; die Oberfläche rundet die kWh-Anzeige. Das sind erfundene Werte, keine Aussage über deinen Haushalt. Der Agent-Schalter blendet auch diesen Hinweis aus. Speicherung, 30-Tage-Frist und externe Datenübertragungen ändern sich dadurch nicht.

## Bestätigter Teststand 0.17

Alle **182 JavaScript-Tests** bestanden. Das Testpaket aus Build `017a` wurde in beiden Android-16-Emulatoren erfolgreich installiert und kalt gestartet: Status `ok`, **817 ms** im Handyprofil und **1073 ms** im Tabletprofil. Das sind einzelne Emulator-Messungen. Die APK-Prüfsumme lautet `7f2884e257e0d0ebf57f4414fbea444b60c2edc984f6603bb82ef31b7b97d0e3` (SHA-256).

Im Handyprofil bei **100 % Schriftgröße** zeigte **Beispiel → Agent** den Verbrauch von 7,56 kWh gegenüber 6,05 kWh am 24. November, also **1,51 kWh beziehungsweise 25 % mehr**. Ausschalten entfernte die Hinweise; Einschalten zeigte sie erneut. Derselbe Vergleich war im Tabletprofil bei **200 % Schriftgröße im Hochformat** lesbar. Dafür wurden ausschließlich Beispielwerte verwendet.

Am **3. Dezember 2026** wurde der unveränderte 0.17-Stand zusätzlich geprüft: Der Python-Lauf umfasste **141 Tests: 138 bestanden, drei wurden unter Windows übersprungen**. Der lokale Bericht liegt unter `artifacts/tests-017-python.txt` und gehört nicht zum Quellpaket.

Auf `emulator-5560` wurde die installierte Version vor der nativen Prüfung als **`0.17.0-test`, versionCode `17000`** bestätigt; `ro.kernel.qemu=1` kennzeichnete das Emulatorziel. Alle **11 nativen Instrumentierungsprüfungen** bestanden mit `nativeSmokeResult=PASS` und `CLEANUP verified`. Das zusätzliche Testpaket wurde danach erfolgreich entfernt. Der Bericht liegt unter `artifacts/android-native-smoke-wijtx_5a/result.txt`. Geprüft wurden unter anderem Keystore, AtomicFile, NativeBridge und die Entfernung der erzeugten Testdateien samt Schlüssel. [Prüfumfang](../android/instrumentation/README.md)

Das Paket und der Produktcode blieben unverändert. **Die sichtbare Speicher-/Löschbedienung, Bildschirmtastatur und Rotation wurden dabei nicht erneut geprüft.** Ihre früheren UI-Nachweise folgen in den Abschnitten zu 0.16 und 0.15. Instrumentierung ersetzt keine UI- oder Activity-Lifecycle-Prüfung; echte Wiener-Netze-Abfragen, TalkBack und physische Geräte bleiben ungeprüft.

## Bestätigter Teststand 0.16

Getestet wurde in isolierten **Android-16-AOSP-Emulatoren, API 36, x86_64**, für Handy und Tablet unter Windows 11 mit WHPX. Die System-WebView meldete **133.0.6943.137**. Das finale Testpaket aus Build `016b` wurde installiert und mit `am start -W` kalt gestartet: Status `ok`, **826 ms** im Handyprofil und **838 ms** im Tabletprofil. Das sind einzelne Emulator-Messungen, kein Leistungsversprechen für reale Geräte. Alle **13 gebündelten Web-Ressourcen** dieses Pakets wurden bytegenau mit dem damaligen 0.16-Quellstand verglichen und stimmten überein.

| Ansicht | Beobachtetes Ergebnis |
| --- | --- |
| Handy, 100 % Schriftgröße | Abschließende Startansicht mit vier Navigationsbeschriftungen sowie Portal- und Beispielknopf sichtbar. |
| Handy, 200 % Schriftgröße | Lesbare Navigation in zwei Reihen mit je zwei Schaltflächen; Überschrift nach Reiterwechsel sichtbar. Die Quelldetails können unter die Quellenbezeichnung umbrechen, der letzte Seiteninhalt bleibt oberhalb der Navigation erreichbar. |
| Tablet, 100 %, Querformat | Beispieltag mit **7,56 kWh und 96 Intervallen**, Diagramm und Vertragsrückmeldung direkt beim Übernehmen-Knopf geprüft. Dieser Ablauf wurde mit `016a` geprüft; `016b` änderte anschließend ausschließlich CSS für Ansichten bis 460 Pixel Breite. |
| Tablet, 200 %, Hoch- und Querformat | Vier lesbare Navigationsschaltflächen, sichtbare Überschrift nach Reiterwechsel, Beispielansicht sowie Agent aus/an geprüft. |

**169 JavaScript-Tests** bestanden. Der Python-Lauf umfasste **141 Tests: 138 bestanden, drei wurden unter Windows übersprungen**. Die neuen UI-Regressionstests prüfen unter anderem Fokus und Scrollposition bei Reiterwechseln, unveränderte Position bei gewöhnlichen Aktualisierungen, die Spaltenanpassung und das Aufräumen der Größenbeobachter. Sie simulieren Geometrie; die Tabelle beschreibt die ergänzenden sichtbaren Emulatorprüfungen.

Für den abgegrenzten 0.16-Testzeitraum ab 23:18 Uhr am 2. Dezember 2026 enthielten die ausgewerteten Protokolle beider Emulatoren keine Fatal-/Crash-Einträge. Die App-Exit-Historie zeigte erwartete Paketupdates beziehungsweise manuelles Beenden. Ein älterer Absturz im Handy-Protokoll gehörte zum externen AOSP-Testbrowser `org.chromium.webview_shell` nach einem Portal-Aufruf, nicht zur App. Das erfolgreiche Laden des Portalziels im externen Browser ist weiterhin nicht bestätigt.

## Vorherige Speicher- und Native-Prüfungen aus 0.15

Die unveränderte native Speicherbasis wurde mit 0.15 geprüft. Alle **11 nativen Instrumentierungsprüfungen** bestanden; **sie wurden für 0.16 nicht erneut ausgeführt**. Sie prüfen unter anderem AndroidStorage, Android Keystore, AtomicFile, NativeBridge und die gebündelten Assets. Der Runner bestätigte die Bereinigung mit `CLEANUP verified`; die zusätzliche Instrumentation-APK wurde deinstalliert. Diese Prüfungen steuern keine Oberfläche und ersetzen keinen vollständigen Test des JavaScript-/WebView-Aufrufpfads. [Umfang und Wiederholung der nativen Prüfungen](../android/instrumentation/README.md)

Mit 0.15 wurde auch der Vertragsablauf über die Oberfläche geprüft: Mit der Bildschirmtastatur wurde **Test** als Stromanbieter eingegeben und übernommen. Formular und Navigation blieben oberhalb der Tastatur erreichbar. Nach freiwilligem Merken zeigte die App den verschlüsselten Speicher an; nach Prozessstopp und Kaltstart war **Test** wieder vorhanden. Anschließend wurden die lokalen Daten über die Oberfläche mit Bestätigung gelöscht. Nach erneutem Prozessstopp und Kaltstart war das Anbieterfeld leer. Gespeichert wurde nur diese erfundene Vertragsangabe, kein Messwert- oder Diagrammdatensatz.

## Grenzen der Nachweise

Die geprüften Ansichten bei 200 % Schriftgröße belegen keine vollständige Barrierefreiheit und keine Prüfung sämtlicher Anzeige- oder Vergrößerungseinstellungen. TalkBack, physische Handys und Tablets, die minimale unterstützte Android-/WebView-Version und ein echter Wiener-Netze-Messwertabruf bleiben ungeprüft. Der Teststand benötigt weiterhin eine Abnahme auf den vorgesehenen Geräten. [Reproduzierbarer Emulatorablauf und Grenzen](ANDROID-SIMULATION.md)

## Test-APK selbst bauen

Für die Vorbereitung am Rechner werden Python 3.11 oder neuer, ein installiertes Android SDK mit **Platform 36** und **Build-Tools 36.0.0** sowie **JDK 17 oder neuer** benötigt. Die lokale Build-Vorbereitung verwendet JDK 21. Das Buildskript lädt diese Werkzeuge nicht herunter und akzeptiert keine SDK-Lizenzen automatisch.

Im Projektordner:

```text
python -B scripts/build_android.py --sdk <SDK> --jdk <JDK> --output-dir <Ausgabeordner>
```

Die Platzhalter durch die eigenen Verzeichnisse ersetzen. Der Ausgabeordner muss außerhalb des Projektordners oder unter dessen `artifacts`-Verzeichnis liegen. Ein bereits vorhandenes gleichnamiges APK wird nicht überschrieben; dafür einen neuen Ausgabeordner wählen.

Der Buildweg erstellt das APK und eine zugehörige Datei **`Last-Manager-Android-0.17.0-test.apk.sha256`**. Er prüft Ausrichtung, Testsignatur und die vorgesehenen Paketdateien. Ein erfolgreicher Werkzeuglauf ist dennoch kein Installationstest. Das Skript installiert nichts auf einem Gerät und veröffentlicht nichts.

Das Paket verwendet die Kennung **`at.energieagent.austria.test`**. WebView-Debugging ist ausgeschaltet. Signiert wird mit einem lokal erzeugten **Testschlüssel**, nicht mit einem Veröffentlichungsschlüssel. Die Schlüsseldatei unter `private/android-test-signing.p12` gehört weder in Git noch in das öffentliche Quellpaket. Unterschiedliche lokale Testschlüssel können nicht als identische Update-Signatur behandelt werden.

## Manuell auf einem Testgerät prüfen

1. Das selbst gebaute beziehungsweise aus der bekannten Projektquelle erhaltene APK und die zugehörige Prüfsumme verwenden. Die erwartete Datei heißt `Last-Manager-Android-0.17.0-test.apk`.
2. Die Datei auf das eigene Testgerät übertragen und dort öffnen. Nur den nachvollziehbaren Android-Installationsablauf für diese konkrete Datei verwenden. Das Projekt installiert nichts automatisch und schaltet keine Geräteschutzfunktion ab.
3. **Last Manager (Test)** öffnen und zunächst **Mit Beispiel ausprobieren** wählen. Das Beispiel muss auch ohne Verbindung sichtbar bleiben und deutlich als Beispiel bezeichnet sein.
4. Anschließend auf dem Testgerät Start nach App-Neustart, freiwilliges Merken, Löschung, große Schrift, Bildschirmleser und den externen Portal-Link prüfen. Eine blockierte Installation oder andere Fehlermeldungen vor der weiteren Nutzung klären; Schutzfunktionen nicht pauschal deaktivieren.

Diese Schritte sind eine noch auszuführende Geräteliste, kein Prüfprotokoll. Für reale Haushaltsdaten fehlen weiterhin ein erlaubter Android-Datenzugang und dessen durchgängige Prüfung.

Der Projektquelltext einschließlich der App-Hülle steht unter der [MIT-Lizenz](../LICENSE). Android SDK, JDK und andere separat installierte Werkzeuge behalten ihre eigenen Lizenzbedingungen.
