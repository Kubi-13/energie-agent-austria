# Lokale Angriffs-, Last- und Tabletprüfung · 0.17.12

Stand: 4. Dezember 2026. Nur erfundene Daten, isolierte Browserkontexte und lokale Testserver. Keine echten Portal-/KI-Zugänge, keine Veröffentlichung und keine Installation auf einem Benutzergerät.

## Stand der acht Komfortpunkte

| Funktion | Stand |
| --- | --- |
| Rechnung fotografieren, lokal erkennen und bestätigen | Implementiert; physische Kamera-/Gerätetests offen. |
| Vor Anmeldung zeigen, was funktioniert | Implementiert; prüft den eingebauten Funktionsstand, keine echte Betreiber-Verfügbarkeit. |
| Drei verständliche Aussagen | Implementiert; ausgewählter Tag, ganze Wochen und lokaler Hinweis. |
| Begleiteter Sparversuch | Implementiert für Nachtverbrauch; kein Beweis einer kausalen Einsparung. |
| Vertrauensperson hilft | Offen. |
| Handy und Tablet per QR koppeln | Offen; die ältere Stationssimulation ist kein Geräteabgleich. |
| Wiederherstellung und zweiter Passkey | Offen. |
| Einfachansicht, Vorlesen und Erinnerungen | Teilweise: Einfachansicht vorhanden, Vorlesen/Erinnerungen offen. |

Deshalb wurde die bedingt gewünschte native iPad-Erweiterung nicht als fertige Plattform ausgegeben. Die vorhandene Web-Oberfläche wurde stattdessen in Tabletformaten geprüft. Diese Prüfung ersetzt keine native iPadOS-App.

## Gefundener und korrigierter Befund

**Verfügbarkeit/Leistung:** Der Parser normalisierte dieselbe lange OCR-Zeile wiederholt. Ein gültiger Maximaltext mit sehr vielen Zählpunkten konnte die synchrone Auswertung auf dem Test-PC etwa 0,6 Sekunden beanspruchen. Das ist bei schwächeren Geräten eine relevante Bediengrenze, kein beobachteter Datenabfluss.

In 0.17.12 werden normalisierte Zeilen und Beschriftungspositionen wiederverwendet; die Kandidatensuche endet begrenzt. Die Unterscheidung von Gas-/Bank-/Stromangaben, Prüfung und Bestätigung bleiben erhalten. 16 Parserregressionen sowie der Vergleich von 1.000 synthetischen Unicode-/Beschriftungskontexten bestanden.

Identische lokale Vorher-/Nachherformen: wiederholte Zählpunkte **609,99 → 5,97 ms**, unterschiedliche **603,46 → 1,78 ms**. Das sind Beobachtungen dieses Windows-Rechners, keine Leistungszusage für ein Handy oder Tablet.

## Ergebnisse

| Prüfung | Beobachtung |
| --- | --- |
| JavaScript-Regressionssuite | 470/470 bestanden. |
| Zusätzliche Angriffs-/Lastsimulation | 6/6 Szenarien: 1.600 mutierte OCR-Texte, 200 abgewiesene Speichermanipulationen, 60 Lösch-/Spätantwort-Rennen und 40 Abläufe mit 30 Tagen/2.880 Viertelstunden. |
| Agentenfreigabe | 240 Aufrufe; 180 ohne gültige Bestätigung abgewiesen, 60 bestätigte Aufrufe eines lokalen Testadapters mit genau drei Tagesaggregaten. Kein echter KI-Dienst. |
| Echte OCR-Last | Sechs ungültige Bild-/URL-Eingaben vor Workerstart abgewiesen. Von 16 gleichzeitigen Aufträgen einer angenommen, 15 kontrolliert zurückgewiesen. Zwölf serielle Erkennungen, acht Abbrüche sowie fehlendes Sprachmodell und anschließende Wiederholung geprüft. Höchstens ein eigener Worker aktiv; nach Ende keiner. Kein Nachweis vollständiger Speicherleckfreiheit. |
| Bedienablauf | Fünf isolierte Browserfälle mit gezieltem OCR-Testadapter: Sitzungsspeicher, freiwilliges Merken, geschütztes Passkey-Profil, gesperrte Browserdemo, getrennter Android-JS-Adapter. |
| Tabletformat | Acht Fälle in Chromium und WebKit, insgesamt 40 Layoutprüfungen in Hoch-/Querformat bei 100/200 % Schrift. Echte gebündelte OCR mit derselben synthetischen Bilddatei in beiden Engines, bewusste Bestätigung und Löschung geprüft. |
| Python | 48 bestanden, ein Symlink-Test wegen fehlender Windows-Berechtigung übersprungen; insgesamt 49 Fälle. |
| Native Kernlogik | 17 Host-JVM-Tests bestanden. Kein Android-Runtime-Gerätetest. |
| Android | Neues lokal testsigniertes APK, VersionCode 17012. Keine Herausgeber-/Storefreigabe daraus ableiten. |

Die Logiktests beobachteten keine Umgehung der geprüften Bestätigungs-, Haushalts- oder Löschgrenzen. Unter paralleler Testlast benötigte ein kompletter 30-Tage-Zyklus aus mehreren Aktionen bis zu 800,57 ms; die gespeicherte Größe blieb stabil. Dieser Ablauf wurde nicht optimiert und benötigt eigene Messungen auf schwächeren Geräten.

## iPad- und Netzgrenzen

Die Browser liefen unter Windows, mit Touch-Eingaben und Tabletformaten. Playwright-WebKit ist keine echte Safari-/iPadOS-Instanz; die Werkzeuge beschreiben diese Abgrenzung selbst. [Playwright: Browser](https://playwright.dev/docs/browsers#webkit)

Windows-WebKit verweigerte in dieser Testumgebung eine bereits offline gestartete Navigation vor dem lokalen Antwortadapter. Eine minimale leere Testseite zeigte dasselbe Verhalten. Deshalb wurden seine App-Dateien zunächst ausschließlich durch lokale Testantworten geliefert und anschließend offline geschaltet. Chromium lief von Beginn an im Offline-Modus. Kein externer App-/API-Aufruf wurde beobachtet; es gab keinen Mitschnitt des Betriebssystemverkehrs.

Unterschiedlich gerasterte künstliche Schriftbilder lieferten unterschiedliche OCR-Ergebnisse. Der erfolgreiche Vergleich mit identischer PNG bestätigt nicht die Erkennungsqualität beliebiger Rechnungen. Die Pflicht zur Prüfung bleibt bestehen.

Offen sind echte iPad-/Android-Geräte, Kamera, Fotoauswahl, Passkey/PRF auf dem Gerät, VoiceOver/TalkBack, niedriger Arbeitsspeicher, realer Home-Bildschirm-/PWA-Cache-Neustart sowie ein Betriebssystem-Netzwerkmitschnitt. Der Test ist kein vollständiger Penetrationstest oder Sicherheitszertifikat.

## Wiederholung

Mit lokal vorhandenem Node und Playwright:

```text
node --test tests/security-load.test.cjs
node tests/ocr-load.browser.cjs
node tests/ipad.browser.cjs
node tests/invoice-flow.browser.cjs
```

`EAA_SECURITY_REPORT=1` schreibt den Bericht der Logiksimulation in `output/Angriff-Last-<VERSION>/`. Der Tablet-Test verwendet einen vorhandenen Playwright-WebKit-Browser, andernfalls wird dessen Fehlen ausdrücklich ausgewiesen. `PLAYWRIGHT_BROWSERS_PATH` kann auf einen isolierten Testbrowserordner zeigen. Das Produktionspaket enthält diese Testbrowser nicht. Quellen, Testfälle und Berichte bleiben von echten Rechnungen und Zugängen getrennt.
