# ZXing Core

Version 3.5.4, bezogen am 5. Dezember 2026 aus dem offiziellen Maven-Central-Artefakt `com.google.zxing:core:3.5.4`.

Die unveränderte Bibliothek liest und erzeugt Barcodes lokal. Energie Agent Austria verwendet sie für die Codes auf einem ausgewählten Zählerbild. Es wird keine Scanner-App benötigt und der Build lädt keine Komponenten nach.

`manifest.json` nennt Herkunft und SHA-256-Prüfsummen. `scripts/build_android.py` prüft die vier gebündelten Originaldateien vor dem Kompilieren. Das JAR verwendet Java-8-Bytecode. Der Android-Build kompiliert dagegen und übernimmt es durch D8 in die DEX-Datei. Die APK enthält außerdem `META-INF/ZXING-LICENSE.txt` und `META-INF/ZXING-NOTICE.txt`.

`LICENSE.txt` und `NOTICE.txt` sind die unveränderten Hinweise aus dem zugehörigen Upstream-Tag. Der Hinweistext des Gesamtprojekts nennt auch Komponenten anderer ZXing-Module. Verwendet wird hier allein Core, das laut beiliegender POM keine Laufzeitabhängigkeiten deklariert.

Die MIT-Lizenz von Energie Agent Austria gilt für den eigenen Projektcode. Für ZXing gilt Apache-2.0.
