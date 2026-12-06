# Nativer OCR-Kern 0.17.56 – lokaler Prüfumfang

6. Dezember 2026. Nur erfundene Rechnungen, neue Browserkontexte und ein eigens leer angelegter Android-Gast. Kein Zugriff auf bestehende Haushaltsprofile, reale Rechnungen, Portalzugänge oder das physische Handy. Keine Migration von Profilen, Schlüsseln oder Sicherungsformaten.

## Änderung und Herkunft

Der bisher ausgeführte native Stand `5.1.0-288-g2a9c1` ist ersetzt. Die neue Engine meldet tatsächlich **Tesseract 5.5.5** und **leptonica-1.87.0**. Der Leptonica-Release wurde um sieben offizielle Backports ergänzt: Bytearraygrenze, kleine Kantenbilder, horizontale Verschiebung, Raster-Clipping, Punktarraygrenze, Kantensampling und JP2-Dimensionen. JP2 wird zusätzlich nicht in den Runtimebuild aufgenommen. Genaue Commits und Vorher-/Nachherhashes stehen im [Quell-Lock](../native/ocr/sources.lock.json); [Buildanleitung](../native/ocr/README.md) und [Lizenzsammlung](RECHNUNGSFOTO-LIZENZEN.md) gehören zum Quellpaket.

[Tesseract 5.5.5](https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.5) enthält aktuelle Modellloader-Korrekturen. Die App erlaubt weiterhin keinen Modellimport: ausschließlich das feste deutsche Modell mit exakter Länge und SHA256 darf die Memory-Init-Schnittstelle erreichen. Der FileReader lehnt andere Ressourcen ab. Native Bilddecoder, zlib, Training, CLI, OpenMP, Curl und allgemeine Dateisystem-API sind deaktiviert. Die vorherige Browser-Bilddekodierung bleibt ein gesonderter Pfad.

## Build und ausgeführte Belege

- Zwei unabhängige Release-Builds sowie der Linklauf mit der öffentlichen C++-Brücke erzeugen bytegleiches JavaScript und WASM. Quellarchive wurden über normales TLS bezogen, Originalpatches ohne Fuzz angewendet. Kein lokal verifiziertes Quellsignatururteil; Herkunft und Hashintegrität werden getrennt bewertet.
- Release-WASM: 1.905.620 Bytes, SHA256 `02ff1c53edd2946628eac7bb47b7752fd1b3e6ecf889d74611e21ee97383dfe4`. JavaScript: 36.335 Bytes, SHA256 `21b5566e589aacd9187b4faade902f8c222c85815a78927aabf91f54d726447e`.
- Normale native Funktionsprüfung: weißes Bild ohne Treffer und erfundene Rechnung mit richtigem Betreiber und vollständigem Testzählpunkt; Konfidenz 93. Tatsächliche Versionen abgefragt; keine allgemeine FS-API exponiert.
- Zusätzlicher instrumentierter ASan-/UBSan-Build erkennt dieselben harmlosen Bilder ohne protokollierte Sanitizerdiagnose. Er hat bewusst andere Bytes und Speichergrenzen und wird nicht in der App ausgeliefert.
- Zwei Browser-Integritätsfälle verändern jeweils ein Bit des lokalen WASM beziehungsweise Modells. Die App lehnt beide vor deren nativer Nutzung ab. Das ist kein Test manipulierter interner nativer Strukturen.

Die versionsgebundene Desktop-Prüfmappe enthält Abschlusszahlen, Paketidentitäten, Rohprotokolle, Quellarchivkontrolle und Android-Ergebnisse. Paketprüfsummen werden außerhalb des Quellarchivs versiegelt, damit kein selbstreferenzieller Archivhash entsteht.

## Abschluss der Regression

Die vollständigen Hostläufe bestehen: **869 JavaScript-Prüfungen, 228 Python-Prüfungen plus vier ausgelassene Fälle und 172 JVM-Einzelprüfungen**. Die Python-Auslassungen betreffen drei fehlende Windows-Symlinkrechte und einen POSIX-Rechtetest. Darin enthalten sind unter anderem 32 Worker-, 16 Adapter-, 23 Asset-/Vendor- und zwölf erfolgreiche Native-Builder-Tests; Teilmengen werden nicht doppelt gezählt.

Echte Offline-OCR besteht mit der unveränderten erfundenen Testrechnung und fünf weiteren Varianten einschließlich 4000×2250. Explizite Bestätigung, sechs Eingabefehler-/Wiederanlauffälle, zwölf serielle Erkennungen, 16 parallele Anfragen und acht Abbrüche bestehen. Maximal ein OCR-Worker ist gleichzeitig aktiv; in diesem Hostlauf beträgt der Median rund 1,08 Sekunden. Das ist kein Geschwindigkeitsversprechen für andere Geräte. Zwei echte Hashabwehrfälle lehnen abweichende WASM-/Modellbytes vor nativer Verwendung ab. Die beobachteten App-Anfragen bleiben lokal, der Browserkontext ist offline; ein Betriebssystem-Mitschnitt wurde nicht durchgeführt.

Im neuen Android-16-/API-36-Gast mit WebView 133.0.6943.137 bestehen **35 native Prüfungen** einschließlich installierter MainActivity, Vertragsansicht und tatsächlich gebündelter OCR. Ausschließlich die Bildquelle ist durch eine künstliche Rechnung ersetzt. Die im Gast installierten APK-Bytes stimmen mit der Standard-Test-APK **0.17.56-test / 17056** überein: SHA256 `1dbe5ba648663c6a4f924b4555c6ae90bc717f082667b3a7f75ab6dad55eec00`. Das Paket hat weiterhin kein Internetrecht und trägt ausschließlich ein lokales Testzertifikat. Dies ist kein Update- oder Altprofiltest am physischen Handy.

Ein weiterer Agent prüfte den Code und Paketbindungen lesend und wiederholte 48 Worker-/Adaptertests: keine neue konkrete Lücke bestätigt. Da dieser Agent zuvor an Tests und Vendor-Werkzeug mitgearbeitet hat, wird dies als zusätzliche interne Durchsicht, nicht als extern unabhängiger Audit ausgewiesen.

Die Archivkontrolle fand eine Zeilenumbruch-Normalisierung im neuen hashgebundenen Quell-Lock. Der Archivbau und Git-Attribute erhalten jetzt sämtliche native/ocr-Dateien bytegenau; eine neue Regression prüft Locks, Originalpatches und Lizenzen. Der erste Archivkandidat wird nicht weitergegeben.

## Grenzen und offene Nachtests

Ein zusätzlicher spezialisierter Test manipulierter interner Binärstrukturen wurde vom automatischen Sicherheitsfilter blockiert und bleibt offen. Die normalen Funktions-, Hashabwehr- und Sanitizerläufe ersetzen weder diesen Test noch umfassendes Fuzzing oder einen unabhängigen Penetrationstest. Es wird keine vollständige CVE-Freiheit behauptet.

Maximal 256 MiB beziehen sich nur auf linearen Release-WASM-Speicher. Ein Gesamtprozess-RAM-Limit und synchron abbrechbare Browser-Bilddecoder werden nicht zugesichert. Die kooperative native Zeitgrenze ersetzt nicht den äußeren 90-Sekunden-Workerabbruch. OCR kann falsch lesen: jede erkannte Angabe bleibt bis zur ausdrücklichen Nutzerbestätigung ein Vorschlag.

Android-Emulator, Offline-Browserkontext und beobachtete App-Anfragen sind kein physischer Kamera-/Hardware-Keystore-Test und kein Betriebssystem-Netzwerkmitschnitt. Vor öffentlicher Freigabe bleiben reale Geräte-/Kameratests, Betriebssystem-/WebView-Aktualität und ein unabhängiger Nachtest erforderlich. Die lokale Testsignatur ist keine öffentliche Herausgebersignatur. Die sechs [Echtpilot-Abnahmen](ANDROID-PILOT.md) einschließlich echter Betreiberfreigabe bleiben offen. Frühere Pakete und Auditmappe 0.17.55 bleiben historische, unveränderte Nachweise.
