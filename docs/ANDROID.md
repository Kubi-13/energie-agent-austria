# Android-Testversion 0.17.1

Der Android-Quellstand ergänzt die gemeinsame Oberfläche um eine eigenständige App-Hülle. Das Paket heißt **`Energie-Agent-Austria-Android-0.17.1-test.apk`** und erscheint auf dem Gerät als **Energie Agent Austria**. Es ist kein Play-Store-Produkt und noch keine für den Alltag freigegebene Version.

Die Oberfläche und ihre Rechenmodule werden in das APK eingebunden. Für den Start auf dem Handy oder Tablet sind weder Python noch ein laufender Rechner oder ein Webserver nötig. Die App verwendet die System-WebView des Geräts; die Programmdateien kommen aus dem Paket.

## Was dieser Teststand kann

- Vier Bereiche: **Übersicht**, **Vertrag**, **Agent** und **Daten**.
- **Verbindungsmöglichkeiten prüfen:** Netzbetreiber und optionales Zählermodell auswählen, auch mit „Modell weiß ich nicht“. Unter **Netzbetreiber finden** stehen eine lokale Namenssuche und alle neun Bundesländer als freiwillige Sortierhilfe bereit. Die Hilfe beschreibt verfügbare Wege und deren Grenzen; sie verbindet noch keinen Zähler. [Kompatibilitätsübersicht](KOMPATIBILITAET.md)
- Optionale Vertragsangaben sowie ein- und ausschaltbare lokale Rechenhinweise.
- Lokaler Vergleich mit demselben Wochentag genau sieben Kalendertage zuvor, wenn beide Tage vollständig, von bestätigter Messqualität und gleich lang sind. Ohne echte Datenquelle ist dies in der Android-Testversion nur im getrennten Beispiel nutzbar.
- Eine ausdrücklich gekennzeichnete Beispielansicht ohne echte Haushaltswerte.
- Navigation mit gemessenem Platzbedarf für große Schrift; ein Reiterwechsel führt zur Überschrift der gewählten Ansicht.
- Freiwilliges Speichern im privaten App-Speicher: verschlüsselte Profildatei, Schlüssel im Android Keystore.
- Lokale Daten entfernen; Messwerte unterliegen der gemeinsamen 30-Tage-Regel bei der nächsten Nutzung. Die Bindung an den bestätigten eigenen Zählpunkt, Vertragsangaben, Preis und Agent-Einstellung bleiben bis zur Löschung bestehen.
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

## Aktueller Arbeitsstand: gemeinsame Quellenbeschreibung mit privatem Windows-Pfad

Am 3. Dezember 2026 wurde das APK nach Ergänzung der festen Quelle `wienernetze.privateportal` erneut gebaut und im eigenen Android-16-/API-36-Handy-Emulator installiert. Diese Quelle ist ausschließlich für `windows-private` freigegeben; Android erhält dadurch weder einen Portaladapter noch Internetrechte.

Das installierte APK stimmt mit SHA-256 `516319e3bfed71d0be8901e303a5e0c6a47fd8d0e0420074ca6aa18bbc41286b` überein. Alle **14 nativen Instrumentierungsprüfungen** bestanden unter WebView `133.0.6943.137`; Testdatenbereinigung und Entfernung des Zusatzpakets sind bestätigt. Bericht: `artifacts/android-native-smoke-3dgukap4/result.txt`. Die Prüfung umfasst den nativen Speicher und Registry/Core/Store in einer isolierten WebView mit künstlichen RAM-Daten. Sichtbare App-Bedienung, MainActivity-Lebenszyklen, echte Anbieterantworten und physische Geräte wurden dabei nicht erneut geprüft. Im gemeinsamen Projektstand bestanden 325 JavaScript-Tests; diese Zahl ist kein Nachweis einer Android-Portalverbindung.

## Vorheriger Arbeitsstand: gemeinsame Anbietergrenze am 3. Dezember 2026

Service und Speicher verwenden jetzt dieselbe feste Quellenpolicy. Herkunftsprüfung bleibt von aktueller Anmeldung getrennt; die Android-Hülle startet ausdrücklich ohne Anbieteradapter in der Laufzeitumgebung `android`. Eine gemeinsame Registry prüft Freigaben vor und nach Antworten und verwirft veraltete Vorgänge. Das bereitet weitere offizielle APIs vor, implementiert aber keinen Android-Transport oder neuen Anbieterzugang. [Adaptervertrag](NETZBETREIBER-ADAPTER.md)

**290 JavaScript-Tests und vier Android-Buildtests bestanden.** Der eigene Chrome-Ablauf mit einer künstlichen gespeicherten Historie bestätigte Wiederöffnung, Vertragsangaben, den gespeicherten Agentenschalter sowie Löschung und erneute Öffnung. Es gab keine API-Anfragen, externen Anfragen oder Seitenfehler; bei 390 Pixel Breite entstand kein horizontaler Überlauf. Dieser Browserlauf ist keine Android-Bedienprüfung.

Das aktuelle Test-APK wurde gebaut und auf `emulator-5560` installiert. Der separat bestätigte installierte SHA-256 lautet `bcb62f458e1eef7d20758f5d9737b0c3554830b8d3a7ead6249ff67cd6937937`. Unter Android 16/API 36 und WebView `133.0.6943.137` bestanden **14 native Instrumentierungsprüfungen**. Die neue Prüfung führt Registry, Service und Speicher mit künstlichen RAM-Daten in einer isolierten WebView aus: unbekannte beziehungsweise nicht unterstützte Anschlüsse bleiben gesperrt, alte Historie bleibt offline lesbar, widerrufene oder ersetzte Abrufe gelangen nicht in die Historie, ein frischer freigegebener Testabruf gelingt anschließend. Die native Speicherprüfung und geprüfte Testdatenlöschung bestanden erneut; das Zusatzpaket wurde entfernt. Bericht: `artifacts/android-native-smoke-bc5dov5z/result.txt`.

Die isolierte WebView startet keine MainActivity und bindet keine NativeBridge ein. Sichtbare App-Bedienung, Activity-Lebenszyklen, echte Betreiberantworten und physische Geräte wurden dabei nicht geprüft. Die App hat weiterhin keine Internetberechtigung. [Genaue Testgrenzen](../android/instrumentation/README.md)

## Vorheriger ergänzender Teststand: österreichweite Suchhilfe am 3. Dezember 2026

Der damalige Test prüfte die freiwillige Bundesland-Sortierung, die lokale Namenssuche und den neutralen Start. Die öffentliche Quellalpha enthält eine verkleinerte Auswahl mit drei unabhängig belegten Netzbetreibern. Die folgenden APK-Prüfwerte und Emulatorergebnisse gehören zum früheren Arbeitsstand. [Quellen der öffentlichen Alpha](BETREIBERVERZEICHNIS.md)

**276 JavaScript-Tests, fünf Python-Tests des lokalen Servers, vier Android-Buildtests und 14 Java-Tests der nativen Kernklassen bestanden.** Der eigene Chrome-Test bestätigte EVN-Suche, freiwillige Bundesland-Sortierung ohne Ausschluss, keine automatische Erstwahl, erfolglose Suche mit erreichbarer anderer Auswahl, unveränderte Vertragsdaten und Wiederöffnung. Bei 390 Pixel Breite entstand kein horizontaler Überlauf. Es gab keine JavaScript-Seitenfehler, keine zusätzliche Speicherung durch die Suche, keine API-Aufrufe aus der Suche und keine externen Anfragen. Es wurden nur künstliche Angaben verwendet; externe Browseranfragen waren blockiert. Die Wiederverbindungszustände sind durch UI-Regressionstests mit kontrollierter Integration geprüft, nicht durch einen echten Portalzugang.

Das aktuelle APK ist gebaut, einschließlich Prüfung seiner Paketdateien, Ausrichtung und Testsignatur. SHA-256: `095bb0d04cf010ee114533ceec81141eb88cb589a6c36e0f677feb1e07dd73cf`. Das zusätzliche öffentliche Verzeichnis ist in der nativen Dateifreigabe enthalten. Es gibt keine neuen Berechtigungen, externe Ziele oder Bridge-Funktionen.

Dieses Paket wurde anschließend auf dem bestätigten Handy-Emulator `emulator-5560` installiert; der dortige APK-Prüfwert stimmt überein. Unter Android 16/API 36 mit WebView `133.0.6943.137` bestanden **13 native Instrumentierungsprüfungen**. Sie bestätigen Speicher-/Schlüsselverhalten, Bridge-Vertrag, Testdatenlöschung und jetzt auch die tatsächliche Ausführung beider Katalogmodule in einer isolierten WebView. Unerlaubte lokale Scriptpfade wurden blockiert, eine erlaubte Kontrollanforderung gelang. Das Zusatzpaket wurde wieder entfernt; Bericht: `artifacts/android-native-smoke-z0r01t7h/result.txt`.

Die Test-WebView verwendet ein festes Dokument und die installierte URL-Policy, **nicht MainActivity oder deren Oberfläche**. Sichtbare Bedienung, Activity-Lebenszyklen und der vollständige JavaScript-zu-NativeBridge-Pfad wurden dabei nicht erneut geprüft. Physische Geräte und echte Verbrauchswerte bleiben unbestätigt. [Genauer Prüfumfang](../android/instrumentation/README.md)

## Vorheriger ergänzender Teststand: Verbindungshilfe am 3. Dezember 2026

Die noch unveröffentlichte Erweiterung von 0.17.1 enthält den lokalen Modellkatalog und die Verbindungshilfe. Die Liste erteilt keine Berechtigung und bestätigt keine Gerätekompatibilität. Technische Wege sind zunächst eingeklappt; ihr Status bleibt sichtbar. Die Zählpunktbindung überdauert den Ablauf alter Messwerte. Für einen anderen eigenen Zähler ist zuerst die ausdrückliche Löschung erforderlich.

**266 JavaScript-Tests, fünf Python-Tests des lokalen App-Servers, vier Android-Buildtests und 14 Java-Tests der nativen Kernklassen bestanden.** Die Java-Tests laufen auf dem Rechner; sie ersetzen keine Android-Instrumentierung. Der ergänzende Chrome-Test verwendete ausschließlich erfundene Angaben: Betreiberwechsel setzt die Modellwahl zurück, Auswahl verändert weder Vertrag noch dauerhaften Speicher und löst keine API-Abfrage aus. Aufklappen, Beispiel, Rückkehr und Neustart funktionierten; bei 390 Pixel Breite gab es keinen horizontalen Überlauf und keine JavaScript-Seitenfehler. Externe Anfragen waren gesperrt und wurden nicht ausgelöst.

Das damalige APK wurde mit den vorhandenen Werkzeugen gebaut; Paketdateien, Ausrichtung und Testsignatur wurden geprüft. SHA-256: `e0b02176ca8752b65e7c5396771a81dc8215a2c9da1e4c991454963b09d133b8`. Die native Dateifreigabe enthält das neue Katalogmodul; ein zusätzlicher Test vergleicht ihre gesamte Liste mit den tatsächlich gebündelten Dateien. Es gibt weiterhin keine Internetberechtigung und nur das bisherige externe Portalziel.

**Dieses ergänzte Paket wurde noch nicht auf Android installiert oder im Emulator ausgeführt.** Der Chrome-Test ist eine Prüfung der gemeinsamen Oberfläche, keine Android-Simulation. Die älteren Gerätesimulationen unten gelten nur für die dort angegebenen Stände. Echter Messwertabruf, physische Geräte und weitere Plattformauslieferungen bleiben offen.

## Namens- und Farbupdate 0.17.1

Die App heißt einschließlich Android-App-Symbol **Energie Agent Austria**. Schaltflächen, Navigation, Diagramme und Blitz-Symbol verwenden dezente violette Akzente. Paketkennung, vorhandener Testsignaturschlüssel und Speicherkennungen bleiben gleich; das Paket kann die bisherige Testinstallation aktualisieren. Ein enger Android-Launcher kann den vollständigen Namen in seiner Symbolbeschriftung automatisch abkürzen.

Am **3. Dezember 2026** bestanden alle **182 JavaScript-Tests**, die **drei Android-Buildtests** und die Freigabeprüfung für 165 Quelldateien. APK-Signatur, Ausrichtung, Assets und vollständiges App-Label wurden geprüft. SHA-256 des neuen APK: `d8c43ce4fd17997bca819aa89f4031c703263976113ffd3e4d1d1ec87a3fa22c`.

Auf dem bestätigten Handy-Emulator `emulator-5560` wurde das Update mit `install -r` erfolgreich installiert; anschließend meldete die App **0.17.1-test / versionCode 17001**. Sichtbar geprüft: violettes Launcher-Symbol mit aktualisierter Beschriftung, Startseite mit vollständigem Namen, neue Agentenüberschrift und violettes Beispieldiagramm mit 96 Viertelstunden. Der Test verwendete nur Beispieldaten. Tablet, große Schrift, TalkBack sowie Speicher-/Löschabläufe wurden für dieses kosmetische Update nicht erneut geprüft; ältere Nachweise bleiben unten ihrer jeweiligen Version zugeordnet.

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

Der Buildweg erstellt das APK und eine zugehörige Datei **`Energie-Agent-Austria-Android-0.17.1-test.apk.sha256`**. Er prüft Ausrichtung, Testsignatur und die vorgesehenen Paketdateien. Ein erfolgreicher Werkzeuglauf ist dennoch kein Installationstest. Das Skript installiert nichts auf einem Gerät und veröffentlicht nichts.

Das Paket verwendet die Kennung **`at.energieagent.austria.test`**. WebView-Debugging ist ausgeschaltet. Signiert wird mit einem lokal erzeugten **Testschlüssel**, nicht mit einem Veröffentlichungsschlüssel. Die Schlüsseldatei unter `private/android-test-signing.p12` gehört weder in Git noch in das öffentliche Quellpaket. Unterschiedliche lokale Testschlüssel können nicht als identische Update-Signatur behandelt werden.

## Manuell auf einem Testgerät prüfen

1. Das selbst gebaute beziehungsweise aus der bekannten Projektquelle erhaltene APK und die zugehörige Prüfsumme verwenden. Die erwartete Datei heißt `Energie-Agent-Austria-Android-0.17.1-test.apk`.
2. Die Datei auf das eigene Testgerät übertragen und dort öffnen. Nur den nachvollziehbaren Android-Installationsablauf für diese konkrete Datei verwenden. Das Projekt installiert nichts automatisch und schaltet keine Geräteschutzfunktion ab.
3. **Energie Agent Austria** öffnen und zunächst **Mit Beispiel ausprobieren** wählen. Das Beispiel muss auch ohne Verbindung sichtbar bleiben und deutlich als Beispiel bezeichnet sein.
4. Anschließend auf dem Testgerät Start nach App-Neustart, freiwilliges Merken, Löschung, große Schrift, Bildschirmleser und den externen Portal-Link prüfen. Eine blockierte Installation oder andere Fehlermeldungen vor der weiteren Nutzung klären; Schutzfunktionen nicht pauschal deaktivieren.

Diese Schritte sind eine noch auszuführende Geräteliste, kein Prüfprotokoll. Für reale Haushaltsdaten fehlen weiterhin ein erlaubter Android-Datenzugang und dessen durchgängige Prüfung.

Der Projektquelltext einschließlich der App-Hülle steht unter der [MIT-Lizenz](../LICENSE). Android SDK, JDK und andere separat installierte Werkzeuge behalten ihre eigenen Lizenzbedingungen.
