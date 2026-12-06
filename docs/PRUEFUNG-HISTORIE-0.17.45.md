# Lokale Android-Prüfung: Historie und Hintergrundaufgaben 0.17.45

Stand: 5. Dezember 2026. **Ausschließlich erfundene Daten, keine echten Zugangsdaten, kein Providertransport und keine Cloud.** Interne Entwicklungsprüfung mit zusätzlichem getrenntem Code-Review. Kein externer Gegenaudit und keine Freigabe für echte Haushaltszugänge.

## Paket und Zuordnung

APK `Energie-Agent-Austria-Android-0.17.45-test.apk`, App-ID `at.energieagent.austria.test`, versionName `0.17.45-test`, versionCode `17045`. SHA256: `84c41c127163a2d0002de47a48af6e6e281eb95d88b48daf19800694e3be5a5d`.

Das Paket ist lokal testsigniert, Zertifikat-SHA256 `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8`. Keine öffentliche Herausgebersignatur. Die installierten Bytes wurden zurückgelesen und stimmen zum Build. Alle 41 gebündelten Web-Assets sind bytegleich zur vorbereiteten Android-Quelle; eine reproduzierbare Java-/DEX-Übersetzung ist dadurch nicht bewiesen.

Das kompilierte Manifest enthält nur CAMERA, ACCESS_NETWORK_STATE und RECEIVE_BOOT_COMPLETED. INTERNET bleibt abwesend. Der neue exportierte JobService verlangt die Android-Systemberechtigung BIND_JOB_SERVICE. Debugging und OS-Backup bleiben deaktiviert.

## Ergebnisse nach Ebene

| Ebene | Ergebnis | Umfang |
| --- | --- | --- |
| Gesamter JavaScript-Satz | 709 bestanden, 65 Dateien | Bestehende Abläufe, neue Historie, Agent, Abbruch, Profil-/Schlüsselgrenzen. Nur Loopback-TCP/DNS erlaubt. |
| Host-JVM | 115 bestanden | 87 bisherige Fälle, 18 neue Historienfälle und 10 Sitzungs-/Historiengrenzen. |
| Android-Paketkontrolle | 12 bestanden | Bundle, Berechtigungen und Build-/Signiergrenzen. |
| Runner-Schutz | 8 bestanden | Nur ausdrücklich freigegebene leere Emulatorziele; alte 34er-Berichte reichen für den neuen MainActivity-Umfang nicht. |
| Offline-Browserabläufe | 8 bestanden | Fünf bestehende Anschluss-/Testzugangsfälle und drei neue Historienfälle mit tatsächlichem Android-Boot-/Ansichtscode und synthetischen Native-Antworten. |
| Installierte App | 35 bestanden | Echter Keystore, AtomicFile, WebView und fünf MainActivity-Fälle; neu: sieben Tage speichern, erneut öffnen, ausschalten und bestätigt löschen. |
| Getrennte native Historienfixture | 6 bestanden | Lazy-Start, echte Planung, AES-256-GCM/Keystore, Wiederöffnen, Zählertrennung, Scope-Abbruch, Manipulation, Schlüsselverlust, Completion-/Pause-Reihenfolge und Löschung. |
| Zusätzliche Host-Policy | 19 bestanden | Wiederholungs- und Stop-Regeln mit Android-SDK-Stubs; kein eigener Runtime-Beweis. |

Die Archiv-/Freigabeprüfungen und Wiederholungen aus dem frisch entpackten Quellarchiv stehen gesondert in den lokalen Belegen. Wiederholte Teilprüfungen werden nicht erneut addiert.

## Tatsächlich ausgeführte Systemphasen

1. Ein neuer leerer AOSP-x86_64-Emulator erhielt das geprüfte APK. API 36, WebView `com.android.webview 133.0.6943.137`. Vor Installation war das Testpaket abwesend. Flugmodus aktiv, WLAN und mobile Daten aus. Physisches Handy und bestehende Profile wurden nicht angefasst.
2. Nach erfolgreicher Bereinigung des 35er- und des 6er-Laufs wurde bewusst ein Beispieltag mit täglicher Aufgabe gespeichert. Die Aufgabe hat 24 Stunden Periode, 6 Stunden Flexfenster, 15 Minuten anfängliches exponentielles Backoff und persistiert über Neustarts. Ihre Extras enthalten ausschließlich eine zufällige Generation, keinen Zählpunkt, keine Werte oder Schlüssel.
3. Die echte Systemaufgabe wurde offline gezielt ausgelöst. Der vorhandene eine Tag blieb erhalten; Status offline, kein neuer Erfolg und keine zusätzlichen Messwerte. Die Aufgabe blieb geplant.
4. Nach `am force-stop` war keine Ziel-PID mehr vorhanden. MainActivity-Start und anschließende Prüfung hatten andere PIDs. Dieselbe verschlüsselte Datei war lesbar und die Aufgabe wieder abgeglichen.
5. Ein tatsächlicher Gastneustart änderte die Kernel-Boot-ID. Noch vor einem MainActivity-Start war die gespeicherte Aufgabe vorhanden. Generation, Ciphertext und der eine Tag blieben erhalten; der Keystore konnte wieder entschlüsseln.
6. Im eigenen Emulator wurde ein künstlich verfügbarer Netzstatus hergestellt: virtuelles AndroidWifi verbunden, Captive-Portal-Prüfung deaktiviert. DNS und Proxy des Emulators blieben blockiert; die App besitzt weiterhin kein INTERNET. Für den gezielten zweiten Lauf wurde der Beispielauftrag neu bestätigt. Die echte Systemaufgabe übernahm sieben lokal erzeugte Tage, setzte Status updated und speicherte den Erfolgszeitpunkt. Das war kein Test eines echten Internets oder Providers.
7. Explizites Löschen entfernte alle eigenen Dateigenerationen, den eigenen Schlüssel und die Aufgabe. Die Systemabfrage fand anschließend keine Aufgabe mehr. Die jeweilige Testinstrumentierung wurde deinstalliert, Netz-Testeinstellungen zurückgesetzt und nur dieser Emulator samt eigenem ADB-Server beendet.

Die 24-Stunden-Periode wurde nicht in Echtzeit abgewartet. Die Systemläufe wurden gezielt ausgelöst; Retryzeiten, lange Offlinefolgen und Zeitumstellungen wurden zusätzlich mit austauschbarer Uhr geprüft. Die erneute Beispielbestätigung vor dem Online-Lauf ist ausdrücklich kein Nachweis einer natürlich abgewarteten 15-Minuten-Wiederholung.

## Gefundene und bereinigte Punkte

- **Abbruch vor dem Speichern:** Eine widerrufene Vordergrundsitzung konnte eine wartende Mutation noch an Planung oder Speicherung übergeben. Kooperative Scope-Prüfungen laufen nun nach wartendem Lesen und unmittelbar vor Planung, Schreiben oder Löschen. Bestehende genehmigte Hintergrundarbeit bleibt beim Activity-Ende erlaubt. Der zusätzliche Repro vergleicht drei alte und drei korrigierte Fälle. Bereits gestartete atomare I/O kann abgeschlossen sein; es gibt keinen unsicheren Rückbau auf Verdacht und keine späte Erfolgsmeldung an die alte Sitzung.
- **Ein Tag in mehreren Rollen:** Die bisherige kurze Fake-Kurve unterschied aktuellen und Referenztag künstlich. Bei längerer Historie wäre derselbe Tag widersprüchlich geworden. Die Quelle ist nun datumsstabil. Der Kern führt genau eine kanonische Version pro Datum und überträgt Korrekturen auch in Referenzen; widersprüchliche gespeicherte Versionen werden abgewiesen.
- **Aufbewahrung:** Alle Messwerte unterliegen 30 Tagen, einschließlich Referenzen. Alte Referenzen werden null, nicht um sieben Tage länger aufbewahrt. Der Agent meldet den fehlenden Vergleich. Uhr-Rücksprung löscht keine scheinbar zukünftigen Werte.
- **Wiederholungen und Abschluss:** Offline-/Retryzustände werden an den Systemauftrag zurückgemeldet. Eligibility und Completion sind gegenüber Pause, Neueinrichtung und Löschung serialisiert. Alte Generationen können keine gelöschten Werte zurückschreiben.

Ein Zwischenlauf scheiterte ausschließlich an einer verschatteten Latch-Variablen in einer neuen Host-Testfixture; die korrigierte Fixture besteht. Der erste künstliche Onlineversuch war noch nicht mit AndroidWifi verbunden und blieb korrekt offline. Der Hostdetektor hatte eine Netz-Anforderung statt einer aktiven Verbindung gelesen. Der korrigierte Versuchsaufbau prüft die tatsächliche aktive Netzwerkkennung. Vorläufe bleiben getrennt dokumentiert und sind keine bestandenen Online-Nachweise.

## Grenzen und weiterer Projektfortschritt

AES-GCM/Keystore und Systemplanung sind auf diesem Emulator nachgewiesen; Hardware-Keystore, physische Geräte, OEM-Energiesparen, Doze-Langzeitbetrieb und mehrere Android-Versionen bleiben offen. Bei SDK 26–30 fordert ein systembedingter Verbindungsabbruch während eines laufenden Jobs konservativ keine unmittelbare Wiederholung an; gegebenenfalls erfolgt der nächste periodische Lauf. Keine garantierte Uhrzeit. [Android JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder).

Die tägliche Aufgabe läuft nur nach ausdrücklichem Einschalten. Die getrennte Beispielhistorie ist kein Bestandteil der bisherigen Haushaltssicherung. Echte API-Anmeldung, Transport, Accountwiderruf und reale Datenkorrekturen bleiben gesperrt beziehungsweise gesondert abzunehmen. Die Application bleibt laut letztem Nutzerstand INACTIVE, Ursache ungeklärt. Der lokale Agent braucht keinen externen KI-Schlüssel. Native Windows-/iPad-Hintergrundaufgaben wurden hier nicht ergänzt. Ein Betriebssystem-Netzwerkmitschnitt fand nicht statt.

Die Rohbelege und die beiden genau zugeordneten Instrumentierungs-APKs liegen in der Desktop-Prüfmappe. Das erste gehört zum 35er-Lauf, das zweite zu den sechs Historienfällen und den Systemphasen. Sie sind interne Prüfwerkzeuge für Wegwerfgeräte, keine Verbraucherpakete. SHA256 belegt Integrität, nicht Herausgeberherkunft oder Fehlerfreiheit.
