# Reproduzierbarer nativer OCR-Kern

Diese Dateien bauen den eigenen schmalen `EAAOcrCore` aus festgelegten öffentlichen Quellen. Der Builder lädt nichts herunter, installiert nichts und aktiviert kein SDK. Er benötigt vorhandene lokale Werkzeuge und Quellarchive. Das Ergebnis ist ein portables WebAssembly-Modul; die hier festgelegte Werkzeugkette läuft unter Windows.

Die Brücke ist MIT-lizenziert. Tesseract bleibt Apache-2.0, Leptonica BSD-2-Clause; Compiler-Runtime-Anteile behalten ihre Lizenzen. Die Texte stehen unter `licenses/`, ihre Herkunft und Hashes in `licenses/sources.json`. Diese Liste ist kein behauptetes vollständiges binäres SBOM; der fertige Build zeichnet Quellen, Patches, Konfiguration und Artefakte zusätzlich auf. Build-Werkzeuge wie CMake, Ninja, Node und GNU patch sind keine App-Laufzeitabhängigkeiten.

## Quellen und Patches

`sources.lock.json` enthält zwei Originalarchive mit vollständigen Commit- und SHA256-Pins:

- Tesseract **5.5.5**, Commit `4292f6890aa86ef64eba32090358f40f69dd6d28`.
- Leptonica **1.87.0**, Commit `13275a278eb55b5746e33f95fbf5a2c8f604b3ab`, plus sieben festgelegte offizielle Backports.

Die Originalpatches unter `patches/` bleiben vollständig erhalten. Bei genau einem Patch wird ausschließlich der Diff für `version-notes.html` nicht angewendet. Der Lock nennt sowohl Original- als auch Code-only-Hash, Vor-/Nachhashes aller geänderten Dateien und die kompletten Quellenbaumhashes. Alle Backports werden nur in eine neue eigene Sourcekopie mit `--fuzz=0` angewendet. Die Ausgangsarchive und vorhandene Sourcebäume werden nicht verändert.

Die Archive können anhand der `archiveUrl`-Angaben separat beschafft werden. Sie müssen unter den im Lock festgelegten `archiveFile`-Namen in einem lokalen Ordner liegen. Der Builder prüft ihre Größe und SHA256 vor jeder weiteren Verwendung. Commit-/Archivpins sind keine hier behauptete lokale GPG-Signaturprüfung.

## Lokale Werkzeuge

Benötigt werden Python 3.10 oder neuer sowie die festgelegten Windows-Binärdateien: Emscripten **4.0.15**, CMake **3.31.10**, Ninja **1.13.1**, Node **24.22.3** und das dokumentierte GNU-patch-Programm. Release-/Build-ID und tatsächlich geprüfte Werkzeugdateihashes stehen im Lock. Der Emsdk-Ordner muss `upstream/emscripten/` und `upstream/bin/` enthalten. Keine `latest`-Aliase verwenden.

Die offizielle Emscripten-Build-ID ist `b412b6307e541b93dd93f01b61181e15c17302ec`. Der Lock dokumentiert die URL und den beobachteten Archivhash getrennt von einer unabhängigen Publisher-Signatur; eine solche wurde für dieses Compilerarchiv nicht behauptet. CMake und Ninja wurden zusätzlich gegen ihre veröffentlichten Prüfsummen abgeglichen. Der Builder benutzt die bereits lokal bereitgestellten Werkzeuge; er führt weder Paketinstallationshooks noch SDK-Aktivierung aus.

## Bauen

Das Arbeitsverzeichnis muss **neu**, absolut und außerhalb der Eingabeordner liegen; sein Elternordner muss bereits existieren. Verknüpfungen/Junctions werden abgewiesen. Leerzeichen werden unterstützt. Shell-/CMake-Metazeichen in lokalen Pfaden sind bewusst nicht unterstützt. Bei einem Fehler bleiben ausschließlich die eigenen neuen Arbeitsdateien für die Diagnose zurück; es gibt kein automatisches Wiederaufnehmen, Überschreiben oder breites Löschen.

```powershell
python scripts/build_ocr_core.py `
  --archives 'C:\BuildInputs\ocr-sources' `
  --sdk 'C:\BuildTools\emsdk' `
  --cmake 'C:\BuildTools\cmake\bin\cmake.exe' `
  --ninja 'C:\BuildTools\ninja\ninja.exe' `
  --node 'C:\BuildTools\node\node.exe' `
  --patch-tool 'C:\Program Files\Git\usr\bin\patch.exe' `
  --work-dir 'C:\Builds\EAA OCR 56' `
  --jobs 4
```

Alle Argumente sind lokale Pfade; das Beispiel ersetzt keine Hashprüfung der Werkzeuge. Vor dem Anlegen des Arbeitsverzeichnisses werden Archive, Werkzeuge, Brücke und alle Patches geprüft. Erst dann erzeugt der Builder die eigenen Quellenkopien, Konfiguration, Cache- und Temporärordner. SDK, Originalarchive und Benutzerprofile bleiben unverändert. Bekannte Aktivierungs-/Compiler-/Node-/Python-Overrides werden nicht geerbt. Die Python-Cache-Suche wird auf einen neuen eigenen Cachepfad gelegt. `SOURCE_DATE_EPOCH` ist fest **1795651200**; Quell- und Buildpfade werden mit einzeln gequoteten Prefix-Map-Flags ersetzt.

## Umfang des Kerns

Der Build deaktiviert zlib, PNG, JPEG, GIF, TIFF, WebP, OpenJPEG, curl, archive, OpenMP/OpenCL, Trainingstools und den Legacy-OCR-Enginepfad. Konfigurationsheader werden vor dem Link geprüft. Er enthält keine Embind-Oberfläche und keine exponierte JavaScript-Dateisystem-API. Nur die schmale C-Brücke und malloc/free sind öffentliche native Funktionen. `SetImage` erhält ausschließlich rohe RGBA-Pixel; Memory-Init benutzt das feste deutsche Modell und einen immer ablehnenden FileReader. Modellhashprüfung und äußerer Worker-Watchdog bleiben Aufgabe des App-Adapters.

Das reguläre WASM hat 32 MiB anfänglichen und maximal 256 MiB linearen Speicher. Das ist keine Garantie für maximalen Gesamtprozess-RAM oder jede Phase der Erkennungsdauer. Die Brücke begrenzt Bildabmessungen und Ausgabe, bereinigt eigene Puffer und gibt feste Statuswerte zurück.

## Nachweise und Grenzen

`eaa-ocr-core.js`, `eaa-ocr-core.wasm`, Linkmap, `commands.json`, Konfigurationsheader und `build-result.json` entstehen ausschließlich im neuen Arbeitsverzeichnis. Der Ergebnisbericht enthält Eingabe-/Patch-/Brücken-/Compiler-/Konfigurations-/Artefakthashes sowie den Vergleich mit den festgelegten funktional geprüften Referenzbytes. Abweichende Runtimebytes werden nicht als bestandene Reproduktion oder Freigabe ausgegeben; sie benötigen eine neue Prüfung. Die erwarteten Versionen sind keine allein durch den Build beobachtete Laufzeitbestätigung. Tatsächlicher Browser-/Android-Betrieb und Lizenz-/Symbolprüfung sind gesonderte Abnahmen.

Harmlose Unitfixtures für Vorprüfung, Containment, Konfiguration und Pfadquotierung:

```powershell
python -m unittest -v tests.test_native_ocr_build
```

Diese Tests verwenden keine echten Rechnungen, Zugangsdaten, Modelleingriffsmuster oder manipulierten nativen Binärstrukturen. Bestehende Haushaltsprofile werden weder geöffnet noch geändert. `runtime-lock.json` ordnet das freigegebene App-Runtimepaket gesondert zu; der Source-Lock und dieser Builder ersetzen keine neue Paket- und Funktionsabnahme.
