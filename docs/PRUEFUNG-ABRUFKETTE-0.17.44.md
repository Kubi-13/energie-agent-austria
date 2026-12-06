# Lokale Prüfung der Abrufkette und des Testzugangsspeichers 0.17.44

Stand: 5. Dezember 2026. **Beispielbetrieb unter Android.** Keine echten Zugangsdaten, keine Cloud, kein Aufruf von Wiener Netze und keine Veröffentlichung. Interne Entwicklungsprüfung mit zusätzlichem getrenntem Code-Review; kein unabhängiger externer Gegenaudit und keine Freigabe für echte Haushaltszugänge.

## Zugeordnetes Produktpaket

- App-ID `at.energieagent.austria.test`, Version `0.17.44-test`, versionCode `17044`.
- APK `Energie-Agent-Austria-Android-0.17.44-test.apk`, SHA256 `853138119463bc04d2becf70182a799efccfa5ff18ba392570b86f1218870854`.
- Lokales Testzertifikat, SHA256 `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8`. Keine öffentliche Herausgebersignatur.
- Installierte APK-Bytes stimmen zur Builddatei. Alle **41** gebündelten Web-Assets stimmen byteweise zur vorbereiteten Android-Quelle. Das belegt keine reproduzierbare Übersetzung von Java nach DEX.
- Kompiliertes Manifest: ausschließlich CAMERA, keine INTERNET-Berechtigung, kein Debugging und kein OS-Backup.

## Ergebnisse nach Ebene

| Ebene | Ergebnis | Was das belegt |
| --- | --- | --- |
| Vollständiger JavaScript-Regressionssatz | **700 bestanden**, 64 Testdateien | Quelle, Agent, Historie, Abbruch, Speicher-/Sicherungsgrenzen und übrige bestehende Abläufe. Testprozess ausschließlich Loopback-TCP/DNS. |
| Host-JVM | **87 bestanden** | 44 bisherige Speicher-/Importfälle, 29 native Sitzungstests und 14 neue RAM-Kryptospeicherfälle. Keine Android-Hardwareaussage. |
| Python Android-Paketprüfung | **12 bestanden** | Bundle, Berechtigungen, Signiergrenzen und aktuelle Asset-Allowlist. |
| Python Quellpaketprüfung | **5 bestanden, 1 übersprungen** | Pfad-/Privatdateigrenzen, unveränderliche Pakete, Lizenzen und deterministische Archive. Windows erlaubte den Symlinkversuch nicht. |
| Instrumentierungsrunner | **8 bestanden** | Physische oder nicht ausdrücklich freigegebene Ziele werden verweigert; alte Testumfänge reichen nicht. |
| Browserabläufe | **5 bestanden** | Tatsächliche Android-Boot-/Ansichts-/Koordinatorkette mit künstlichen Native-Antworten, Offline-Browser, null Profil- und Providerzugriffe in den Standardfällen. |
| Installiertes Android-APK | **34 bestanden** | Echter Android-Keystore, AtomicFile, WebView und MainActivity; sieben Haupttage, Tagwahl, lokaler Agent, Testzugang speichern, Activity erneut öffnen und bestätigt entfernen. |

Wiederholte Teilprüfungen zählen nicht erneut zu diesen Zahlen. Aus dem Quellarchiv wiederholte Prüfungen werden gesondert abgelegt.

## Beobachteter Datenweg und Schutz

Nach ausdrücklicher Zählerbestätigung führt der native Datumspfad durch den vorhandenen Tageskoordinator zur begrenzten RAM-Historie und zum lokalen Agenten. Sieben Haupttage mit zugehöriger Vorwochenreferenz sind erlaubt. Wiener Zeitumstellung, unvollständige Tage, erneute Vervollständigung und Ersetzen statt Doppelzählung werden geprüft. Besitzerwechsel, Abbruch und spätes Antworten können keinen neuen Haushalt befüllen.

`ExampleAccessVault` nimmt keine echten Schlüssel an. Es erzeugt strikt markierte Testwerte und hält sie getrennt in `wienernetze-example-access-v1.enc` unter `getNoBackupFilesDir()`. AES-256-GCM authentifiziert Inhalt, Format und Schlüsselkennung. Android Keystore schützt den eigenen Schlüssel. Die Bridge gibt nur begrenzte Zustands-/Sitzungsmetadaten aus; generierte Testgeheimnisse erreichen weder WebView noch Haushalt, Vertrag, Fotoexport oder Sicherung.

Der native Lauf bestätigt nicht exportierbare AES-256-Schlüssel, verschlüsselte Bytes ohne die geprüften Klartextmarker, frische Schlüssel und Nonces bei Erneuerung sowie Entfernen alter eigener Aliasse. Falscher Zähler, manipulierte Datei und verlorener Schlüssel werden ohne stilles Überschreiben abgewiesen. Explizites Entfernen beseitigt eigene Datei-, Backup- und New-Generationen sowie eigene verwaiste Schlüssel. Andere Speicher bleiben getrennt. Lösch- und Schreibfehler werden in den Hosttests injiziert.

Eine bereits begonnene atomare Speicherung kann beim Schließen bereits geschrieben sein. Die geschlossene Sitzung meldet keinen späten Erfolg; sie löscht keine möglicherweise benötigten Wiederherstellungsschlüssel auf Verdacht. Die neue Sitzung prüft den tatsächlichen geschützten Stand. Trennen löscht keinen bewusst gespeicherten Testzugang; dafür gibt es einen eigenen Bestätigungsschritt.

## Gefundene und bereinigte Punkte

1. Bei lange offener Demo blieben abgelaufene Tage im Cache. `hasDay`, `readCached` und `history` begrenzen nun auch beim Lesen das aktuelle Fenster; Tests prüfen einen und acht Tage Zeitfortschritt sowie Widerruf innerhalb der Uhrfunktion.
2. Die erste Android-Kompilierung erkannte eine nicht öffentliche SDK-Konstante für das Verzeichnisöffnen. Die Implementierung verwendet verfügbare SDK-Konstanten und prüft den geöffneten Deskriptor mit `fstat`/`S_ISDIR`, bevor das Verzeichnis synchronisiert wird. Das finale APK kompiliert und besteht die echte Speicherprüfung.
3. Lösch- und Trenntexte benennen den gesondert erhaltenen Testzugang. Eigene Altprofile werden durch den neuen Demo-Speicher nicht geöffnet oder verändert.

Ein zusätzlicher Getter-Hinweis betrifft einen absichtlich eingespritzten ausführbaren Quellenadapter: Dieser ist eine vertrauenswürdige Codegrenze, keine Schnittstelle für unbekanntes JSON. Native Antwortdaten bleiben strikt geprüft. Es wurde daraus keine öffentlich erreichbare Schwachstelle oder Sicherheitsgarantie abgeleitet.

Der erste Node-Aufruf scheiterte vor Testbeginn an der Windows-Pfadnotation des Testschutzes. Der nächste Zwischenlauf bestand 698 Fälle; nach Cachekorrektur besteht der finale Satz mit 700 Fällen. Diese Vorläufe werden in den lokalen Belegen getrennt gehalten.

## Grenzen und nächste Schritte

Der neue leere AOSP-x86_64-Emulator verwendet Android API 36 und WebView `com.android.webview 133.0.6943.137`. Flugmodus ist aktiv, WLAN und mobile Daten sind aus. Es gibt keinen Mitschnitt des gesamten Betriebssystemverkehrs, keinen Test eines physischen Handys, keine neue native Windows-/iPad-Ablage und keine Hardware-Keystore-Zertifizierung.

Die 34er-Instrumentierung prüft Activity-Ende und erneutes Öffnen über programmatische DOM-Bedienung. Sie ist kein Gesten-, Bildschirmleser-, OS-Background-, SAF- oder Prozesskillnachweis. Ein zusätzlicher Prozessneustartnachweis wird ausdrücklich getrennt dokumentiert, falls durchgeführt.

Application-Aktivierung, persönliche Kontoverknüpfung, erlaubter öffentlicher Anmeldeweg, echtes Token-/Headerprofil, TLS und Anbieterlimits bleiben außerhalb dieser Demo. Ebenso offen: dauerhafte Messwerthistorie, Android-Hintergrundarbeit, echte Datenkorrekturen, Abnahme auf physischen Geräten und durch ältere Testpersonen. Es wurde kein echter Zugang durch ein eingebettetes gemeinsames Geheimnis ersetzt.

## Zusätzlicher tatsächlicher Prozessneustart

Der getrennte Seed-/Verify-Lauf ist ebenfalls bestanden. Die eigens dafür erzeugte Testdatei wurde zunächst gespeichert und ihr Ciphertext gehasht. Nach `am force-stop` war keine Ziel-PID mehr vorhanden. Der Start der MainActivity erhielt eine andere PID. Eine weitere Instrumentierung in nochmals neuem Prozess las denselben geschützten Fake-Datensatz mit identischem Ciphertext; anschließend wurden sämtliche eigenen Dateigenerationen und Schlüssel entfernt. Die drei protokollierten PIDs sind 3078, 3108 und 3202. Die finale Testfixture schützt zusätzlich vorhandene Fotoablagen vor einer Löschübernahme.

Dies sind zwei ausdrücklich getrennte Phasen, keine zusätzlichen Fälle im 34er-Bericht. Das zugehörige Zusatz-APK hat SHA256 `05ba2ef028403890fdce61fc44487ee5daa919ad6a5c97d45601e9e345c053e6`. Der Quellstand enthält diese gesonderte Instrumentierung; sie verlangt den festgelegten Modus, Wegwerfziel, Version und beim Verify die zuvor ermittelte Ciphertext-Prüfsumme. Eine falsche Prüfsumme erteilt keine Löschberechtigung. Der Vorlauf vor dem ergänzten Foto-Guard bleibt historisch getrennt.

Der Test belegt Persistenz des erfundenen Zugangs bei Prozessneustart. Er ist kein Nachweis für Hintergrundabrufe, Hardware-Keystore oder verlorene Geräte. Nach erfolgreicher Bereinigung wurde das jeweilige Zusatzpaket entfernt und ausschließlich der eigene Emulator samt getrenntem ADB-Server beendet.
