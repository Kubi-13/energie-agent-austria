# Getrennte native Pilotprüfung – zuerst lesen

Diese Fixture ist ausschließlich für **eine neu angelegte leere Android-Emulatorinstanz** und das getrennte Paket **`at.energieagent.austria.pilot`** bestimmt. Das Auditpaket heißt `at.energieagent.austria.pilot.audit`. Sie darf weder auf dem Handy noch auf einem vorhandenen Haushaltsprofil ausgeführt werden.

Der aktuelle Prüfgegenstand muss weiterhin **ohne INTERNET-Berechtigung** und mit **gesperrtem `PilotConnectionPolicy.accountProfileConfirmed()`** gebaut sein. Der Test ist eine native Speicherprüfung vor der tatsächlichen API-Aktivierung. Er schaltet die Policy nicht frei und sendet keine Anfrage an einen Anbieter.

## Was tatsächlich geprüft wird

- Exaktes installiertes APK: SHA-256, Paket, Versionsname, Versionscode und die fest bekannte lokale Testsignatur. Die Signatur ist keine öffentliche Herausgebersignatur.
- Tatsächlicher Android-Keystore: nicht exportierbare AES-256-Schlüssel, verschlüsselte Dateien im privaten `noBackupFilesDir`, frische Nonces, erneutes Öffnen.
- Synthetischer individueller Zugang und getrennte Real-Modus-Historie mit erfundenem Zählpunkt und erfundenen Viertelstunden. Der Real-Modus prüft die Trennung zum Beispielpfad; die Werte sind weiterhin erfunden.
- Manipulierter Ciphertext, verlorener eigener Testschlüssel, abgelaufene Testanmeldung und versuchte Vermischung von Zählpunkten beziehungsweise Demo/Real-Modus werden ohne stilles Überschreiben abgewiesen.
- Die installierte native Verbindungssteuerung verweigert wegen der geschlossenen Policy auch mit gespeicherten Testangaben den echten Anschluss.
- `seed` und `check` können nach einer separat vorgenommenen Prozessbeendigung oder einem Emulator-Neustart beweisen, dass dieselben Testdaten unverändert wieder lesbar sind.
- `api-archive-roundtrip` prüft zusätzlich die native API-Historiensicherung mit echten Android-Keystore-Schlüsseln, aber weiterhin ausschließlich erfundenen Daten.
- `ui-empty` öffnet die beiden nativen Pilotseiten ohne Daten und prüft Leermeldung, Produktions-Pollingcallback, tatsächlichen Activity-Wechsel und Rückkehr sowie gesperrte Zugangsfelder.

Der Basistest verlangt **zehn Prüfergebnisse** sowie `nativePilotResult=PASS` und `cleanup=verified`. Das ist keine Prüfung der sichtbaren Bedienung, kein Mitschnitt des Betriebssystemverkehrs, kein physischer Geräte- oder Hardware-Keystore-Nachweis und kein echter API-Abruf. Ein Emulator-Keystore gilt nicht als Hardwareattestation.

## Eingangs- und Löschgrenzen

Vor einem ersten Store-Öffnen müssen die bekannte individuelle Pilot-Anmeldedatei samt `.bak`/`.new`, der eigene feste Historien-Testprofilpfad, der reguläre Pilot-Historienpfad und bekannte Haushalts-/Beispielstores sowie deren geprüfte Aliasnamen fehlen. Vorhandene private Jobs oder ein vorhandener Besitzmarker führen ebenfalls zum Abbruch. Die Fixture liest keine bestehenden Datensätze, um daraus Testmaterial zu machen.

Der Basistest und der Prozesswechsel benutzen das feste, ausschließlich für sie reservierte Profil `f17a0000000000000000000000000001`. Nur `api-archive-roundtrip` darf nach denselben Leereprüfungen im selben frischen Emulator vorübergehend das reguläre Pilot-Historienprofil `00000000000000000000000000000001` mit eigenen Testwerten befüllen. Vorhandene Dateien oder Schlüssel dieses Profils werden niemals dafür übernommen oder entfernt. Der Test legt vor dem ersten Schreiben exklusiv einen Besitzmarker `eaa-pilot-audit-ownership-v1.json` an. Nur im selben Lauf bewiesene eigene Testartefakte werden automatisch aufgeräumt. Die Dateinamen und Keystore-Aliase sind fest; es gibt keine globale Aliaslöschung, Verzeichnissuche nach privaten Unterlagen oder rekursive Bereinigung.

Eine spätere Prüfung/Löschung beibehaltener Testdaten verlangt den ursprünglichen Besitz-Token und die drei ursprünglichen SHA-256-Nachweise für Anmeldung, Historie und Marker aus `seed-receipt.json`. Bei Widerspruch wird nichts bereinigt. Auch `cleanup` bestätigt vor dem Entfernen die erfundenen Testinhalte; ein dafür verwendeter historischer Testzeitpunkt ist keine Erneuerung einer echten Berechtigung. Ein Fehler oder Prozessabbruch kann absichtlich sichtbare eigene Testreste hinterlassen. Sie dürfen nicht durch pauschales Löschen anderer App-Daten entfernt werden.

## 1. Quellen und Hostschutz prüfen

Die beigefügten Python- und Javaquellen vor der Ausführung lesen. Die Hostprüfungen benutzen nur temporäre erfundene Dateien und gemockte Paketwerkzeuge:

```powershell
python -B -m unittest discover -s android/pilot-instrumentation -p test_runner.py -v
```

## 2. Nur kompilieren

Der Standardaufruf greift weder auf einen Signierschlüssel noch auf ADB oder ein Android-Gerät zu. Lokales JDK 21, SDK-Plattform 36; keine Downloads oder Lizenzannahme:

```powershell
python -B android/pilot-instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8'
```

## 3. Audit-APK getrennt bauen

Nur dieser ausdrücklich gewählte Modus benutzt den vorhandenen lokalen, absichtlich nicht produktiven Testschlüssel unter `private/android-test-signing.p12`. Die feste geprüfte Zertifikatprüfsumme ist `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8`. Keine Herausgebersignierung und keine Geräteinstallation:

```powershell
python -B android/pilot-instrumentation/run.py --sdk 'C:\Program Files (x86)\Android\android-sdk' --jdk 'C:\Program Files\Android\openjdk\jdk-21.0.8' --build-signed
```

Das neue Ausgabeunterverzeichnis enthält `pilot-audit.apk`, dessen SHA-256-Datei und das Kompilierprotokoll. Prüfsumme und Quellstand vor dem nächsten Schritt unabhängig abgleichen. Der Lauf baut ein Audit-APK nicht heimlich neu.

## 4. Einmaligen Basistest ausdrücklich starten

Voraussetzungen, vom Betreiber separat herzustellen:

1. Frischer Wegwerfemulator; keine privaten Konten, Dateien oder Altprofile. Während der Prüfung keine App-Bedienung.
2. Eigener bereits laufender ADB-Server an einem ausdrücklich ausgewählten Port, etwa 5048. Der normale Port 5037 wird verweigert. Der Runner beendet keinen Server und fragt keine allgemeine Geräteliste ab.
3. Das geprüfte `.pilot`-APK ist bereits installiert. Der Runner installiert oder ersetzt die Ziel-App nicht. Instrumentation beendet möglicherweise einen gerade laufenden Zielprozess; deshalb nur diese leere Testinstanz verwenden.
4. Das Auditpaket ist noch nicht installiert. Ein vorhandenes Auditpaket wird niemals ersetzt oder automatisch entfernt.
5. Exakte APK-Dateien, Versionsangaben und unabhängig abgeglichene SHA-256-Werte stehen fest. Platzhalter im folgenden Beispiel durch diese **nicht geheimen** Paketdaten ersetzen.

```powershell
$eaaPilotArgs = @(
  '--sdk', 'C:\Program Files (x86)\Android\android-sdk',
  '--jdk', 'C:\Program Files\Android\openjdk\jdk-21.0.8',
  '--run-disposable-emulator', '--ack-disposable-empty-emulator',
  '--adb', '<lokale-adb.exe>', '--adb-port', '5048', '--serial', '<emulator-Serial>',
  '--target-apk', '<geprueftes-pilot.apk>', '--audit-apk', '<geprueftes-pilot-audit.apk>',
  '--expected-target-sha256', '<64-kleine-Hexzeichen>',
  '--expected-audit-sha256', '<64-kleine-Hexzeichen>',
  '--expected-version', '0.17.68-pilot-preparation', '--expected-version-code', '17068'
)
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase tests
```

Der Runner gleicht auch das vom Emulator gelesene installierte APK mit der freigegebenen lokalen Paketprüfsumme ab. Nur das anschließend selbst installierte Auditpaket wird im `finally`-Pfad wieder deinstalliert. Die Ziel-App bleibt installiert. Erfolg verlangt die erwartete Fallzahl und nachgewiesene Entfernung eigener Dateien und Aliase, nicht nur einen ADB-Exitcode.

## 5. Native Historien-Sicherung getrennt prüfen

Nach `tests` und dessen nachgewiesener Bereinigung kann mit **demselben unveränderten Ziel- und Audit-APK** der zusätzliche Test folgen. Dafür muss `--baseline-summary` auf genau die `run-summary.json` dieses bestandenen Zehn-Fälle-Basistests zeigen. Eine falsche Fallzahl, unbestätigte Bereinigung, doppelte JSON-Felder oder andere Pakethashes werden vor einer ADB-Verbindung abgewiesen. Auch hier darf während der Prüfung niemand die Ziel-App bedienen.

```powershell
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase api-archive-roundtrip --baseline-summary '<Basistest-Unterverzeichnis>\run-summary.json'
```

Dieser neue Modus verlangt **zehn zusätzliche Prüfergebnisse** und `cleanup=verified`:

1. Das reguläre Pilot-Historienprofil, Zugang und Jobs fehlen vor jedem Testschreiben. Ein exklusiver Besitzmarker schützt die neue Quelle.
2. Erfundenen Tagesverlauf mit einem tatsächlichen, nicht exportierbaren Android-AES-256-Schlüssel speichern.
3. `PilotLocalArchive.snapshot()` exportiert genau die Historie, ohne Ciphertext, Quellenrevision oder Quelle zu verändern.
4. `PilotHistoryBackup` verschlüsselt und entschlüsselt mit dem generierten Test-Rettungscode und dem getrennten Format für API-Historien. Zugang und Abruffreigabe sind nicht Teil der Sicherung.
5. Wiederherstellung auf das noch befüllte Quellprofil wird ohne Überschreiben verweigert.
6. Erst nach erneutem Besitznachweis werden ausschließlich die eigene Testquelle und deren Schlüssel entfernt.
7. Vorschau, vollständiger Zählpunkt und ausdrückliche Bestätigung sind vor dem ersten Zielschreiben erforderlich.
8. Die frische Wiederherstellung liefert exakt denselben Tagesverlauf, bleibt pausiert und hat weder Anmeldung noch Jobs. Der neue Zielschlüssel kann den entfernten Quellciphertext nicht öffnen.
9. Eine zweite Wiederherstellung auf das nun befüllte Ziel wird abgewiesen.
10. Schließen des Archivs verändert keine gespeicherten Werte und beendet keine Quelle. Anschließend werden alle eigenen Artefakte und Schlüssel nachweislich entfernt.

Dies ist eine native Export-/Krypto-/Speicherprüfung im selben frischen Emulator nach Entfernung der eigenen Quelle. Sie belegt weder einen Wechsel zwischen zwei physischen Geräten noch das Antippen eines Android-Dateidialogs oder einen tatsächlichen SAF-Dateiexport. Die vorhandenen reinen I/O-Tests und eine spätere sichtbare Dateidialogprüfung sind getrennte Nachweise. Ein bestehender Haushalt ist kein zulässiges Testziel.

Die Diagnose im leeren Ziel prüft zusätzlich ausschließlich die Wahrheitswerte `parentCanonicalSame` und `childCanonicalSame`. Damit lassen sich Android-Systemaliase erkennen, ohne einen privaten Dateipfad auszugeben. Fehler liefern feste Schrittkennungen, bekannte Fehlerkategorien und ausschließlich freigegebene native Fehlercodes. Ausnahme-Meldungen und Stapelspuren werden nicht ausgegeben. Ein solcher Diagnosefehler wird nicht als bestandene Wiederherstellung gewertet.

Eine ergänzende Hostreproduktion steht unter `host/at/energieagent/austria/pilotaudit/PilotArchiveFixtureHostTest.java`. Sie wird zusammen mit `PilotFailureDiagnostics.java` gegen die bereits kompilierten reinen Android-Domänenklassen aus `android/tests/.build` kompiliert. Vier Gruppen prüfen die datensparsame Fehlerdiagnose, echte Methodensignaturen und die vollständige reflektierte Export-/Bestätigungs-/Wiederherstellungskette mit Speicherattrappen. Sie kann keine Android-Dateisystemaliase oder Keystore-Eigenschaften nachweisen und gehört nicht in das Ziel-APK.

## 6. Leere native Oberfläche und Rückkehr prüfen

Ebenfalls nach derselben vollständig bereinigten Baseline:

```powershell
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase ui-empty --baseline-summary '<Basistest-Unterverzeichnis>\run-summary.json'
```

Der Modus verlangt **vier eigene Prüfergebnisse** und `cleanup=verified`. Er öffnet `PilotHistoryActivity` und erwartet „Noch keine gespeicherten Verbrauchswerte.“ ohne Fehlermeldung oder Löschvorschlag. Er führt den tatsächlichen Produktions-Pollingcallback beschleunigt aus, öffnet danach die gesperrte `PilotSetupActivity` und prüft, dass die gestoppte Historienseite ihre Inhalte entfernt. Alle drei Zugangsfelder sowie Speichern und Verbindungsprüfung müssen deaktiviert sein. Nach Schließen der Einrichtung muss die Historie erneut korrekt laden. Die eigenen Activities werden am Ende geschlossen; es entstehen keine Zugangsdaten, Historien oder Jobs.

Die Fixture baut keine Produktionshooks ein und verändert weder private Felder noch Zeitgeber. Nur der vorhandene Pollingcallback wird ohne 60 Sekunden Wartezeit direkt auf dem Hauptthread aufgerufen. Damit sind Activity-Stop/Resume und der Callbackpfad geprüft; ein künstlich blockierter Langzeit-Lesevorgang oder eine deterministische Nebenläufigkeitsrace werden damit nicht behauptet. Hier wird weder ein Anbieter geöffnet noch ein Passwort eingegeben.

## 7. Prozesswechsel getrennt nachweisen

Nach einem bestandenen Basistest sind dessen Testdaten bereits entfernt. Danach:

```powershell
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase seed
```

Dieser Modus behält ausschließlich eigene erfundene, verschlüsselte Testdatensätze bei. Er liefert `seed-receipt.json` in einem neuen lokalen Prüfunterverzeichnis. Dieses Dokument enthält nur Testbesitznachweise, Paketdaten, Ciphertextprüfsummen und Prozess-ID; keine echten Schlüssel und keine Rohmessreihen.

Nun beendet der Bediener außerhalb dieses Runners ausdrücklich nur den Testprozess `at.energieagent.austria.pilot` oder startet ausschließlich den Wegwerfemulator neu. Keine Telefon- oder Haushaltsinstanz benutzen. Anschließend:

```powershell
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase check --seed-receipt '<urspruengliche-seed-receipt.json>' --require-new-process
```

`check` verändert die Ciphertexte nicht. `--require-new-process` verlangt eine von der ursprünglichen Seed-Prozess-ID verschiedene tatsächliche Android-Prozess-ID. Ein neuer Javaobjekt-/Activity-Aufruf allein reicht nicht. Ohne diesen Schalter ist der Lauf nur eine erneute native Leseprüfung.

Zum Abschluss derselben Testdaten:

```powershell
python -B android/pilot-instrumentation/run.py @eaaPilotArgs --phase cleanup --seed-receipt '<urspruengliche-seed-receipt.json>'
```

Nicht erneut `seed` auf beibehaltene Daten ausführen. Dafür ist der Modus ausdrücklich gesperrt. Die ursprüngliche Seed-Datei unverändert bewahren; sie wird durch einen Check nicht ersetzt.

## Ergebnisunterlagen und offene Grenzen

Jeder Lauf erhält ein neues Unterverzeichnis `artifacts/android-pilot-audit-run-…` mit dem tatsächlich installierten Paketabzug, `result.txt` und `run-summary.json`. Der Seed erhält zusätzlich seinen Besitznachweis. Ein erfolgreicher Quellcompile beziehungsweise Hosttest bedeutet noch keinen bestandenen Emulatorlauf. Signaturherkunft, Paketintegrität, native Funktion und physischer Sicherheitsnachweis sind getrennte Aussagen.

Der Runner führt keine Veröffentlichung, Übermittlung an Dritte, echte Authentisierung, tatsächliche Prozessbeendigung, Emulator-Neustart oder allgemeine Datenlöschung durch. Für den späteren internetfähigen Pilot muss eine neue passende Prüfung einschließlich tatsächlicher Netzwerkziele, Widerruf, Hintergrundverhalten und physischen Gerätenachweisen vorbereitet werden.
