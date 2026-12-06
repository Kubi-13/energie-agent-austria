# Android-Historiensicherung und Gerätewechsel 0.17.46

Stand: 5. Dezember 2026. Interne Entwicklungsprüfung mit zusätzlichem getrenntem Code-Review. Ausschließlich erfundene Daten auf zwei eigens angelegten Android-Emulatoren. Keine Cloud, echten Zugangsdaten, Providerabfragen oder Zugriffe auf bestehende Nutzerprofile. Kein externer Gegenaudit und keine Freigabe für echte API-Zugänge.

## Paket und Herkunft

App-ID `at.energieagent.austria.test`, versionName `0.17.46-test`, versionCode `17046`. APK `Energie-Agent-Austria-Android-0.17.46-test.apk`, SHA256 `b0318b0b05371dcb6e16d1cccc16e14e3388b275ab2a0767ce316bf80e26f536`.

Lokal testsigniert; Zertifikat-SHA256 `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8`. Keine öffentliche Herausgebersignatur und kein Storepaket. Die auf beiden Geräten installierten APK-Bytes stimmen mit dem Build überein. Alle 42 vorbereiteten Web-Assets stimmen byteweise mit dem Paket überein; eine reproduzierbare Java-/DEX-Übersetzung ist dadurch nicht bewiesen. Manifest weiterhin ohne INTERNET; nur CAMERA, ACCESS_NETWORK_STATE und RECEIVE_BOOT_COMPLETED.

## Geprüfter Funktionsumfang

Die getrennte Android-Beispielhistorie erhält einen eigenen Sicherungstyp. Die verschlüsselte Datei verwendet weiterhin `EAA-BACKUP-1` mit HKDF-SHA256/AES-256-GCM und einem erzeugten Rettungscode. Der innere Typ ist Version 3, `consumption-history`; die bisherigen Haushalts-/Foto-Sicherungen bleiben andere Typen. Es werden Tages- und vorhandene Vergleichswerte, Qualitätsangaben und Lücken übertragen. Die 30-Tage-Frist gilt auch für Vergleiche. Keine Zugangsdaten, Geräteschlüssel, Jobfreigaben, Generationen oder Laufzeit-/Retryzustände werden exportiert.

Die Vorschau ist an Nutzungsbereich, Nutzlast, Zielrevision, höchstens fünf Minuten und dasselbe Wiener Kalenderdatum gebunden. Der Commit verwendet die ursprüngliche Vorschau. Ein neues Ziel erhält eine eigene Generation, seinen lokalen Keystore-Schlüssel und pausierte Historie ohne Systemauftrag. Ein abweichender vorhandener Verlauf wird nicht überschrieben; eine identische Wiederholung schreibt nicht erneut und verändert vorhandene lokale Freigaben nicht. Vollständig abgelaufene Dateien können nicht übernommen werden. Bereits gestartete atomare I/O kann trotz gleichzeitigem Sitzungsende abgeschlossen sein; die alte Sitzung erhält keinen verspäteten Erfolg und es erfolgt kein unsicherer Rückbau.

## Ergebnisse nach Ebene

| Ebene | Ergebnis | Einordnung |
| --- | --- | --- |
| Gesamter JavaScript-Satz | 741 bestanden, 67 Dateien | Bestehende Abläufe und neue Daten-/Port-/Adaptergrenzen; nur Loopback-TCP/DNS erlaubt. |
| Host-JVM | 133 bestanden | Einschließlich 18 neuer Lease-/Importprüfungen, synthetische Speicher und austauschbare Uhr. |
| Android-Paketkontrolle | 12 bestanden | Bundle, Berechtigungen und Build-/Signiergrenzen. |
| Runner-Schutz | 8 bestanden | Explizite Testziele und vollständige Ergebnisnachweise erforderlich. |
| Browser | 4 neue und 23 bestehende Fälle bestanden | Tatsächlicher Boot-/Ansichtscode mit synthetischen nativen Antworten; kein Android-Gerätebeweis. Wiederholte Teilprüfungen nicht addiert. |
| Installierte App | 35 bestanden | Echter Keystore, AtomicFile, WebView und MainActivity; eigene Testdaten danach entfernt. |
| Quelle | 4 bestanden | Tatsächliche UI, sieben Tage, bewusst vorbereitete Messlücke, tatsächliche WebCrypto-Sicherung, lokale Aktualisierungsfreigabe bleibt aktiv. |
| Ziel | 5 bestanden | Fehlercode, Manipulation, Vorschau/Abbruch, bestätigter Import und identische Wiederholung; separat angelegtes verschlüsseltes Testprofil unverändert. |
| Prozessneustart | Je 1 auf Quelle und Ziel bestanden | Tatsächlicher Prozessstart mit neuen PIDs; unveränderte Historie und Ciphertext, Ziel weiterhin pausiert. |
| Bereinigung | Auf beiden Geräten verifiziert | Nur nachgewiesen eigene Dateien, Schlüssel, Jobs und Testprofil entfernt; Instrumentierung deinstalliert, eigene Emulatoren/ADB-Server beendet. |
| Quellpakettests | 5 bestanden, 1 übersprungen | Symlink-Erzeugung auf Windows nicht erlaubt. Archivprüfung und Wiederholungen aus dem entpackten Archiv sind gesonderte Belege. |

## Tatsächlicher Zwei-Geräte-Ablauf

Zwei neue AOSP-x86_64-Testgeräte, Android API 36, getrennte AVD-Verzeichnisse und ADB-Server. Vor Installation war das Testpaket jeweils abwesend. Flugmodus aktiv, WLAN/mobile Daten aus; zusätzlich DNS/Proxy auf unbrauchbare lokale Ziele begrenzt. Kein angeschlossenes Handy wurde verwendet.

Auf der Quelle wurde über MainActivity und die Beispielansicht bewusst eine siebentägige Historie aktiviert. Die Fixture entfernte anschließend genau ein Intervall aus ausschließlich ihrem eigenen Zustand und validierte die resultierenden Tages-/Referenzangaben. Diese Lücke ist Testvorbereitung, keine Änderung des Produktgenerators. Der tatsächliche Sicherungsknopf und die gebündelte WebCrypto-Verschlüsselung erstellten die Datei. Nur Dateiauswahl und Dateispeicherung wurden durch eine private Testdatei ersetzt.

Nur verschlüsselte Datei und Rettungscode wurden zum zweiten Emulator übertragen. Der Eigentumsnachweis der Quelle wurde ausdrücklich nicht übertragen. Der Code blieb in privaten Fixture-Dateien beziehungsweise kurzzeitig in einem ignorierten lokalen Transferordner, nie in Ergebnisprotokollen, öffentlichem Quellarchiv oder Desktop-Mappe. Die lokale Codekopie wurde nach erfolgreichem Import entfernt; keine Zusage forensischen Überschreibens.

Auf dem Ziel legte die Fixture ein neues erfundenes verschlüsseltes Haushalts-Testprofil als Wächter an. Haushalt-, Rechnungs- und Foto-Bridge wurden vor dem Willkommens-Gerätewechsel durch zählende Verbotsobjekte ersetzt. Falscher Rettungscode, verändertes Chiffrat, Vorschau, gesperrter Bestätigungsknopf und Abbruch erzeugten weder Historie noch Schlüssel oder Auftrag. Der bestätigte Import erhielt sieben identische Tage und eine Messlücke. Der portable Inhalt und die verschlüsselte Transferdatei stimmen per SHA256 mit der Quelle überein. Das Wächterprofil blieb bytegleich, ohne Aufrufe der drei Profilablagen. Das ist ein Nachweis mit einem neu erzeugten Testprofil, kein Zugriffstest an echten Altprofilen.

Die neue lokale Historie verwendete einen nicht exportierbaren AES-256-Keystore-Schlüssel; lesbare Nutzlastmarker wurden im Chiffrat nicht gefunden. Die unterschiedlichen lokalen Ciphertexte allein beweisen keine unterschiedlichen Schlüsselmaterialien. Der Import blieb pausiert und ohne Job. Übersicht und lokaler Agent verwendeten danach die importierten Werte. Eine identische Wiederholung änderte weder Ciphertext noch Generation oder Freigabe.

Nach `am force-stop` war keine Ziel-PID vorhanden; MainActivity und Verifikation starteten mit neuen PIDs. Beide Geräte konnten dieselbe Historie erneut entschlüsseln. Quelle behielt ihre freigegebene Aufgabe, Ziel blieb ohne Aufgabe. Anschließend erfolgte die geprüfte Bereinigung ausschließlich der eigenen Testdaten.

## Reviewkorrekturen und Vorläufe

- Ein erneutes Planen unmittelbar beim Commit hätte die Vorschaufrist beziehungsweise den Tageswechsel neu bestätigt. Entfernt; der ursprüngliche Plan bleibt verbindlich. Mitternacht und abgelaufene Vorschau werden ohne Schreiben abgewiesen.
- Direkte JavaScript-Objekte wurden vor dem Sortieren auf primitive Zahlen geprüft, damit keine benutzerdefinierte numerische Objektumwandlung ausgeführt wird. Zusätzliche Härtung der Modulgrenze; aus dem geparsten Dateiformat nicht als ausführbarer Code erreichbar.
- Die erste Gerätefixture verlangte fälschlich FLAG_TEST_ONLY. Das Verbraucher-Testpaket verwendet stattdessen eigene App-ID/Version und lokales Zertifikat. Die Fixture prüft jetzt zusätzlich dessen festgelegten öffentlichen Fingerabdruck; der Vorlauf wurde ohne Produktmutation abgewiesen.
- Eine weitere Fixture ersetzte die Dateischnittstelle zu spät, nachdem die Demo diese bereits übernommen hatte. Der Exportnachweis wartete deshalb auf die falsche Schnittstelle. Eigene Daten wurden verifiziert bereinigt; die korrigierte Fixture setzt sie vor dem Einstieg. Produkt unverändert. Vorprotokolle sind getrennt aufbewahrt und zählen nicht als bestandene Gerätewechsel.

Zusätzlich 29 selbst ausgeführte Review-Teilprüfungen, nicht nochmals zu den 741 Tests addiert. Der Reviewbericht trennt RAM-/Quellcodeprüfung von Gerätebelegen.

## Zuordnung der Prüfwerkzeuge und Grenzen

Die interne Instrumentierung für den 35er-Lauf hat SHA256 `05c8b26a79bb0655af9c30b104c623b1a3392916ed08c28d41080330be7ef89f`. Die endgültige Transfer-/Neustart-/Bereinigungsfixture hat SHA256 `ddea50489002923e8ce06854cc781b721e9ef53c24bfd3c48c2c140a49797e29`. Beide sind Wegwerf-Prüfwerkzeuge, keine Verbraucherupdates. Exakte APKs und Rohbelege liegen in der zugehörigen lokalen Prüfmappe.

Kein Test echter Android-Dateiauswahldialoge oder Berührungseingaben, zweiter physischer Geräte, Hardware-Keystores, OEM-Energiesparen, App-Updates oder Betriebssystem-Netzwerkmitschnitte in diesem Auftrag. Kein neuer 24-Stunden-Dauerlauf oder vollständiger Gastneustart; frühere 0.17.45-Belege bleiben historisch. Keine Erweiterung nativer Windows-/iPad-Speicher in diesem Schritt. Eine Sicherungsdatei wird an einen vom Nutzer gewählten Ort geschrieben; die App kann nicht garantieren, dass dessen Dateianbieter selbst cloudfrei arbeitet. Für cloudfreien Gebrauch einen lokalen Speicherort wählen und den Code getrennt aufbewahren. Externe Kopien löscht die App nicht.

Die echte Wiener-Netze-Application ist laut letztem Nutzerstand INACTIVE; echte Konto-/Transportabnahme und ein bestätigter öffentlicher Anmeldeweg bleiben offen. SHA256 belegt Integrität, nicht Herausgeberherkunft oder Fehlerfreiheit. [Anleitung und Formatgrenzen](ANDROID-HISTORIENSICHERUNG.md).
