# Einfacher Ablauf und Unterbrechungen 0.17.47

5. Dezember 2026. Interne Entwicklungsprüfung mit zusätzlichem getrenntem Code-Review. Ausschließlich erfundene Daten und ein neu angelegter leerer Android-Emulator. Keine bestehenden Kundenprofile, echten Zugangsdaten, Providerabfragen oder Cloud. Kein externer Gegenaudit und keine Freigabe für echte API-Zugänge.

## Paket und Herkunft

`Energie-Agent-Austria-Android-0.17.47-test.apk`, App-ID `at.energieagent.austria.test`, versionName `0.17.47-test`, versionCode `17047`. SHA256 `6f7d07b1eaac31fbbd877cc490f012356f9bbba4fab2f6718366dce4b2883a68`.

Lokal testsigniert, Zertifikat-SHA256 `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8`. Keine bestätigte öffentliche Herausgebersignatur und kein Storepaket. Installierte APK-Bytes wurden zurückgelesen und stimmen mit dem Build überein. Alle 42 vorbereiteten Web-Assets stimmen byteweise mit dem APK überein; eine bitidentische Java-/DEX-Übersetzung ist dadurch nicht bewiesen. Manifest weiterhin ohne INTERNET, mit CAMERA, ACCESS_NETWORK_STATE und RECEIVE_BOOT_COMPLETED.

## Was vereinfacht wurde

- Startseite mit drei aktiven Wegen. Geplante Online-/P2P-Optionen bleiben unter der zunächst ausgeschalteten erweiterten Ansicht erhalten.
- Einrichtung: Anschluss erfassen, Angaben bestätigen, Übersicht öffnen. Der Vertrag ist freiwillig und später erreichbar; Rechnungsscan bleibt im Reiter Vertrag zuerst, manuelle Eingabe erweitert. Österreichische Betreiber-/Lieferantenlisten wurden nicht entfernt.
- Die ausdrückliche OCR-Prüfung zählt als zweiter Schritt. Nach deren Bestätigung entfällt die erneute Bestätigung derselben Angaben. Wer den Anschluss überspringt, bekommt eine eigene verständliche Zusammenfassung.
- Ein Speicherhäkchen und eine Hauptaktion öffnen die Übersicht. Ohne ausdrückliche Speicherentscheidung entsteht kein neuer dauerhafter Haushalt. Nur bereits bewusst gespeicherte eigene Angaben werden nach erneutem Lokal-Klick geladen; nicht automatisch auf der Startseite und niemals aus der getrennten Altprofil- oder Rechnungsvorbereitung.
- Einfacher Agent mit zunächst einem Hinweis und einer Aktion. Weitere Erklärungen bleiben erreichbar. Fehlende Messwerte werden nicht ergänzt; deren bereits vorhandene Ausblendung bleibt erhalten. Der Datenstatus nennt den tatsächlichen Bereich und die verfügbare Aktualität.
- Allgemeiner Sicherungseinstieg mit zwei Hauptaktionen und aufklappbaren weiteren Möglichkeiten. Kontextuelles Verbrauchstage-Sichern startet direkt, ohne zweiten gleichen Klick. Historien- und Haushaltsdateien bleiben getrennt; die Vorschau und alle nötigen Übernahme-/Löschbestätigungen bleiben.
- Fehler nennen einen passenden nächsten Schritt. Ein leerer Verlauf wird ausdrücklich als noch nicht gespeichert erklärt. Unveränderte bestätigte Daten werden beim Öffnen nicht erneut geschrieben; erforderliche Fristenbereinigung bleibt wirksam.

Es gibt keinen neuen Entwurfs- oder Schlüsselspeicher und keine Änderung der Sicherungsformate oder Kryptoverfahren. Eine kurze Unterbrechung kann den Arbeitsspeicher erhalten. Nach vollständigem Prozessende bleiben ausschließlich ausdrücklich gespeicherte Angaben erhalten. Rettungscodes und geöffnete Vorschauen werden nicht für einen Neustart abgelegt.

## Ergebnisse nach Ebene

| Ebene | Ergebnis | Umfang |
| --- | --- | --- |
| Gesamter JavaScript-Satz | 760 bestanden, 67 Dateien | Bestehende Abläufe und 19 zusätzliche Fälle. Prozessguard lässt nur Loopback-TCP/DNS zu. |
| Host-JVM | 133 bestanden | Unveränderte native Speicher-, Sitzungs-, Historien- und Backup-Leaseregeln. Kein Android-Runtime-Beweis. |
| Android-Paketkontrolle | 12 bestanden | Bundle, Berechtigungen und Build-/Signiergrenzen. |
| Runner-Schutz | 8 bestanden | Explizite Testziele und vollständige Ergebnisnachweise. |
| Neue Browserabläufe | 5 bestanden | Tatsächlicher Boot-/Ansichtscode und WebCrypto, synthetische Native-/Kamera-/OCR-/Dateischnittstellen. |
| Bestehende Browserabläufe | 29 bestanden | Backup 10, Fotos 5, Historiensicherung 4, Zählerdokumente 2, Historie 3, Wiener-Netze-Beispiel 3 und Testzugang 2. |
| Installierte Android-App | 35 bestanden | Echter Keystore, AtomicFile, WebView und fünf MainActivity-Fälle einschließlich neuer Einrichtung, Speicherwahl, erneutem Öffnen und historischer Profiltrennung. |
| Neue native Unterbrechungsfixture | 5 bestanden | Echte MainActivity, WebCrypto und neue verschlüsselte v2-Ablage; Kamera/OCR und Dateiübergabe ausdrücklich simuliert. |
| Quellpakettests | 5 bestanden, 1 übersprungen | Symlink-Erzeugung wegen Windows-Rechten nicht möglich. Freigabe und Wiederholungen aus dem offiziellen Quellarchiv sind separat belegt. |

Gezielte Teilprüfungen und unabhängige RAM-Repros sind enthalten beziehungsweise gesondert abgegrenzt; Wiederholungen werden nicht als zusätzliche einzigartige Fälle addiert. Rohbelege und Reviewberichte liegen in der zugehörigen lokalen Prüfmappe.

## Beobachtete Unterbrechungen und Fehlversuche

Die neue Browserfixture prüft drei sichtbare Startwege, optionale Einrichtung, Kameraabbruch und eine verspätete Kameraantwort, ungültigen Zählpunkt mit Korrektur, ausdrücklich gewählte Speicherung, synthetischen Wiederanlauf, falschen Rettungscode, verändertes Chiffrat, Dateiauswahlabbruch und abgebrochene Vorschau. Die eingebettete OCR-Prüfung zeigt den zweiten Schritt, ohne eine zweite inhaltlich gleiche Bestätigung zu verlangen. Sichtbarkeitswechsel erhalten den noch offenen RAM-Schritt und seine Eingaben. Zählende Verbotsobjekte verhindern Zugriffe auf fiktive Altprofil-/Rechnungsvorbereitungsablagen. Beobachtet: keine externen App-Anfragen. Kein Betriebssystem-Netzwerkmitschnitt.

Ein neuer AOSP-x86_64-Emulator, Android 16/API 36, mit eigenem AVD-Verzeichnis und ADB-Server wurde vor Installation als leer nachgewiesen. Flugmodus aktiv, WLAN/mobile Daten aus; DNS/Proxy zusätzlich auf lokale unbrauchbare Ziele begrenzt. Ein angeschlossenes Handy wurde nicht benutzt.

Die fünf zusätzlichen nativen Fälle prüfen: Startseite ohne geschützte Datenspeicher; abgebrochene und verspätete Kameraantwort ohne OCR-/Speichereffekt; fehlerhafte Rechnungskorrektur mit wirkungsloser unbestätigter Speicherung; echten verschlüsselten Haushalt erst nach Speicherhäkchen; Schließen und erneutes Erzeugen der Activity mit Willkommensseite und bewusstem Wiederöffnen; anschließend falschen Code, Manipulation und Vorschauabbruch gegen genau diesen neu erzeugten Testhaushalt. Der verschlüsselte Dateistand bleibt bei Wiederöffnen und Fehlversuchen unverändert. Der Keystore-Schlüssel ist nicht exportierbar; die erfundene Zählpunktkennung erscheint nicht lesbar im Chiffrat. Das ist keine Prüfung eines fremden echten Altprofils.

Beide nativen Läufe melden verifizierte Bereinigung ihrer eigenen geschützten Testablagen. Instrumentierung anschließend entfernt und nur eigener Emulator/ADB-Server beendet. Keine forensische Überschreibung des Gastdateisystems behauptet. Die Activity wurde tatsächlich neu erzeugt; ein neuer vollständiger Prozess-/Gastneustart oder 24-Stunden-Dauerlauf wurde in diesem Schritt nicht geprüft. Frühere versionsgebundene Belege bleiben historisch.

## Gefundene und bereinigte Punkte

1. **Speicherwahl blockiert:** Nach einem fehlgeschlagenen Speicherversuch blieb das gesetzte Häkchen deaktiviert. Die Hauptaktion konnte dadurch nicht mehr ohne Zurückgehen fortsetzen. Das Häkchen bleibt abwählbar. Kein automatischer Löschversuch und keine falsche Speicherbestätigung.
2. **Unklarer Schreibabschluss:** Ein Fehler kann nach bereits dauerhaft abgeschlossenem Schreiben auftreten. Die frühere Meldung, es sei nichts überschrieben, war dafür zu stark. Einrichtung und Übersicht benennen jetzt, dass bereits Angaben auf dem Gerät liegen können und nach erneutem Öffnen geprüft werden müssen. Ein RAM-Repro schreibt tatsächlich in den simulierten Speicher und wirft erst danach einen Rückmeldefehler; die Kopie bleibt erhalten, Löschzähler null.
3. **Doppelte Bestätigung:** Die bereits bestätigte OCR-Übernahme führte noch zu einer zweiten gleichen Bestätigung. Ein optionaler auf feste Phasen begrenzter Ansichtscallback kennzeichnet die eingebettete Prüfung. Er überträgt keine erkannten Felder und erlaubt kein Speichern. Callbackfehler umgehen die ausdrückliche Bestätigung nicht.
4. **Unnötige Schreibvorgänge:** Laden schrieb auch unverändertes kanonisches JSON erneut. Jetzt wird nur eine tatsächliche Normalisierung oder Fristenbereinigung zurückgeschrieben. Gezielt geprüft: unverändertes Öffnen null Schreibvorgänge, notwendige Bereinigung weiterhin ein Schreibvorgang, Wiederherstellungsvorschau weiterhin schreibfrei.

Weitere Vorläufe betreffen die Testumgebung: Die erste vollständige Node-Ausführung wurde für lokale TCP-Verbindungen blockiert; nach Korrektur der DOM-Testdoppel und der inzwischen schreibfreien Ladeerwartung erfolgte die vollständige Wiederholung mit weiterhin gesperrten externen Zielen. Die ältere native Backupfixture öffnete eine Haushalt-Übungsdatei im jetzt auf Historie begrenzten Demo-Bereich. Diese Datei wurde korrekt abgewiesen. Die korrigierte Fixture benutzt den neutralen Gerätewechsel; das Produkt-APK blieb unverändert. Vorprotokolle sind getrennt aufbewahrt und zählen nicht als bestandene Gesamtläufe.

## Prüfwerkzeuge und Grenzen

Der endgültige 35er-Lauf verwendet Instrumentierungs-APK SHA256 `2fb1a83f0a566a2d151590cb14ce251129d7181fffd2300eca84506c7b8989b1`. Die fünf neuen nativen Unterbrechungsfälle verwenden SHA256 `aa17a7cf6b136b33057280f6203f191241414bef575ae9826bc9060079404029`. Beide sind interne Werkzeuge für ausdrücklich leere Wegwerf-Testgeräte, keine Verbraucherupdates. Exakte APKs sind den Rohbelegen zugeordnet. Die Quellen der fünf neuen Fälle enthalten zusätzliche Paket-, Versions-, Testzertifikats-, Emulator- und Leerzustandsprüfungen.

Die Tests bedienen tatsächliche Ansichten per DOM; sie beweisen keine Touchbedienung oder vollständige Barrierefreiheit. Kameraaufnahme, OCR und Android-Dateiauswahldialoge der neuen Gerätefixture sind ersetzt. Physische Geräte, TalkBack, große Schrift mit älteren Testpersonen, OEM-/Doze-Langzeitbetrieb, aktuelle Plattformupdates und öffentlicher Updatepfad bleiben eigene Abnahmen. Die native Historiensicherung wurde hier nicht nochmals zwischen zwei Android-Geräten übertragen; ihr 0.17.46-Nachweis bleibt getrennt.

Echte Wiener-Netze-Anmeldung, produktiver Transport und öffentliche API-Freigabe bleiben gesperrt beziehungsweise gesondert zu prüfen. Die Application war laut letztem Nutzerstand INACTIVE. Kein neuer Windows-Installer und keine native iPad-Erweiterung in diesem Schritt. SHA256 belegt Integrität, nicht Herausgeberherkunft oder Fehlerfreiheit. [Einfache Anleitung](ANLEITUNG.md) · [Mit Hilfsperson](ANLEITUNG-HILFSPERSON.md).
