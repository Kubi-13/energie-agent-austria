# Stromrechnung auf dem Gerät erkennen · 0.17.58 Alpha

## Bedienung

1. In der lokalen Einrichtung den Stromanschluss vorbereiten oder im Reiter **Vertrag** den Rechnungsscan öffnen.
2. **Rechnung fotografieren** oder direkt **Vorhandenes Bild auswählen** antippen. Fotografiere die Stelle mit Stromzählpunkt und Netzbetreiber bei gutem Licht, möglichst gerade und scharf. Bei einer Bildauswahl den lokalen Android-Ordner beziehungsweise die Galerie verwenden.
3. Die App erkennt den Text lokal. Prüfe Zählpunkt und Netzbetreiber mit der Rechnung. Bei mehreren Treffern wähle den richtigen Stromzählpunkt. Unsichere oder fehlende Angaben lassen sich korrigieren.
4. **Ich habe Stromzählpunkt und Netzbetreiber mit der Rechnung verglichen** bestätigen. Erst **Angaben speichern** übernimmt diese beiden Felder.
5. Unter demselben Menü lassen sich die Anschlussangaben wieder anzeigen oder nach Rückfrage entfernen.

Das bereitet einen Anschluss vor. Es meldet niemanden bei einem Netzbetreiber an, stellt keinen Datenzugang her und startet keinen Verbrauchsabruf. Ein Zählpunkt ist kein Passwort und kein Beweis einer Zugriffsberechtigung. Der bisherige Verfügbarkeitsassistent bleibt maßgeblich.

## Plattformen und Speicher

- **Android-Testapp:** Eigene In-App-Kamera; Berechtigung erst beim Fotografieren. Alternativ ein Bild über erlaubte lokale Android-Dokumentanbieter auswählen. Die neue Anschlussvorbereitung wird getrennt vom alten Haushaltsprofil mit Android Keystore/AES-GCM gespeichert. Kein Internetrecht. Die Ansicht mit erfundenen Messwerten bleibt davon getrennt. Das alte Profil wird weder gelesen noch geändert.
- **Lokale Browser-App:** Start über `Start.cmd`; die Aufnahmeauswahl hängt vom Browser und Gerät ab. Am PC kann ein vorhandenes JPG, PNG oder WebP gewählt werden. Ohne Speicherfreigabe bleiben die Angaben für die Sitzung. Bei einem geschützten Profil nutzt die App dessen vorhandene Verschlüsselung. Der ausdrücklich gewählte ältere, unverschlüsselte Speicher bleibt unverschlüsselt; Rechnungserkennung macht ihn nicht nachträglich sicherer. Die reine Browser-Beispielansicht übernimmt keine eigenen Rechnungen.
- **Windows-MSI/portable Beispieldemo:** Diese eigenständige Dateiansicht enthält weiterhin ausschließlich Beispiele. Der neue Fotoablauf gehört zur lokalen Browser-App und zur Android-Testapp. Er wurde nicht als scheinbar funktionierende Fotoaktion in den bisherigen Installer eingebaut.

Die App übernimmt keine Adresse, IBAN, Preise, Vertragsnummern, Bilder oder vollständigen OCR-Texte in das Profil. Browser und Android verarbeiten die neue Aufnahme im Arbeitsspeicher. Die Android-Kamera übergibt das verkleinerte Bild einmalig an den laufenden Aufnahmevorgang. Ein Abbruch oder eine Beendigung des App-Prozesses verwirft den Vorgang. Beim Start des Fotomoduls werden verbliebene appinterne Kameradateien aus älteren Versionen entfernt. Die Bildauswahl liest ein bereits vorhandenes Foto. Dessen Original bleibt am gewählten Speicherort.

Die Anschlussangaben bleiben bis zur bewussten Entfernung beziehungsweise vollständigen Profillöschung erhalten; die Frist für Messwerte wird nicht auf diese Einrichtungseinstellung angewendet. Android speichert die eigene Anschlussvorbereitung außerhalb von Backups. Bei der Browser-App ist sie Bestandteil des gewählten lokalen Profils und dessen bewusst erzeugtem Export.

Die Lizenzen und verifizierten Quellen der gebündelten OCR stehen in [RECHNUNGSFOTO-LIZENZEN.md](RECHNUNGSFOTO-LIZENZEN.md).

## Erkennung und Grenzen

Für Hinweise, Berechtigungsdialog, Fotografieren und die Android-Dateiauswahl läuft keine kurze Gesamtfrist. Abbrechen bleibt möglich; ein Prozessende verwirft den Vorgang. Es wird höchstens eine Auswahl gehalten, ohne vorab einen Lesestream oder Bildpixel zu laden. Erst nach Androids erfolgreicher Rückgabe startet die begrenzte Verarbeitungsphase: maximal 120 Sekunden für Providerprüfung und Bildübernahme. Ein korreliertes Verarbeitungssignal startet auch den Frontend-Watchdog genau einmal; wiederholte oder alte Signale verlängern die Frist nicht. Die anschließende OCR behält ihre eigene 90-Sekunden-Grenze. [Änderung und Nachtest 0.17.58](PRUEFUNG-BILDIMPORT-0.17.58.md).

Ein eigener enger Worker, selbst gebauter Tesseract 5.5.5 mit Leptonica 1.87.0 und sieben offiziellen Sicherheits-Backports sowie ein festes deutsches Sprachmodell werden mitgeliefert. Der ältere native Core wurde ersetzt; native Bildcodecs und allgemeine Dateisystemfunktionen sind deaktiviert. Es gibt keinen CDN-Abruf und keinen Cloud-OCR-Dienst. Modell und tatsächlich verwendete WebAssembly-Bytes werden vor Nutzung nach Länge und SHA256 geprüft. Es gibt keinen importierbaren Modellpfad und keinen Sprachmodell-IndexedDB-Cache. Der Adapter beendet den Worker auch beim Abbruch während der Initialisierung. Öffentliche Programm-/Modelldateien dürfen im Offline-Shellcache liegen; Rechnungen und Ergebnisse niemals. [Sicherheitsnachweis und Grenzen](PRUEFUNG-NATIVER-OCR-0.17.56.md).

Erlaubt sind einzelne JPG-, PNG- und WebP-Bilder bis 20 MiB und 40 Millionen Bildpunkten. Vor OCR wird auf höchstens vier Millionen Bildpunkte und 3.200 Pixel Seitenlänge verkleinert. Nur frisch erzeugte rohe Canvas-Pixel gelangen in den nativen Kern; keine komprimierte Bilddatei. PDF, SVG und HEIC sind nicht Bestandteil dieses Ablaufs. Fehlerhafte Eingaben, überlange Texte und unbekannte Betreiberkennungen werden abgewiesen. Die Erkennung endet spätestens nach 90 Sekunden; bereits gestartete Browser-Bilddecoder können technisch nur bis zu ihrer Rückkehr verworfen werden. Ein fester maximaler Prozess-RAM-Verbrauch wird nicht zugesichert.

Die OCR ist fehlbar. Gerade lange Folgen gleicher Ziffern, Schatten, Schräglage oder unscharfe Fotos können falsche oder fehlende Treffer erzeugen. Das wurde auch an synthetischen Testbildern beobachtet. Ein guter allgemeiner OCR-Konfidenzwert beweist keine richtige Zählpunktnummer. Deshalb sind **alle** Ergebnisse unbestätigte Vorschläge. O/0 und I/1 werden nicht still ersetzt. Gaszählpunkte haben ebenfalls eine passende Form und müssen anhand des Rechnungskontexts unterschieden werden. Stromlieferant und Netzbetreiber können verschiedene Firmen sein. Eine lokal bestandene Formatprüfung ist keine externe Betreiberbestätigung.

Die Formatquellen und die Abgrenzung von Strom/Gas sind in [RECHNUNGSERKENNUNG-QUELLEN.md](RECHNUNGSERKENNUNG-QUELLEN.md) dokumentiert.

## Prüfung und verbleibende Freigaben

- `node --test tests/invoice-parser.test.cjs tests/invoice-store.test.cjs tests/invoice-view.test.cjs tests/invoice-ocr.test.cjs tests/invoice-platform.test.cjs`: Parser, Bestätigung, getrennte Ablage, Abbruch, Eingabegrenzen und Fehlerpfade.
- `node tests/invoice-ocr.browser.cjs`: echte gebündelte OCR im isolierten Browser mit erfundener Rechnung, Netzmodus offline, erfasste Browser-Anfragen, Initialisierungsabbruch und ungültige Bilder. Benötigt lokal installiertes Playwright und Chromium/Chrome. Kein Betriebssystem-Netzwerkmitschnitt.
- `node tests/invoice-flow.browser.cjs`: Bedienablauf mit gezielt simuliertem OCR-Ergebnis; getrennt vom echten OCR-Test ausweisen.
- Android: JVM-Tests prüfen die einmalige Übergabe und das Verwerfen vorbereiteter Bilddaten. Eine Instrumentierungsprüfung kann das Verwerfen beim Schließen der gestarteten Activity mit künstlichen Bytes prüfen. Fotografieren, Betriebssystemberechtigungen und OCR im echten WebView erfordern einen getrennten Gerätetest.

Vor öffentlicher Freigabe auf mindestens einem echten Android-Gerät: Kamera erlauben/ablehnen, Quer-/Hochformat, unscharfes Foto, Abbruch, Prozessende, erneuter Start, mehrere Zählpunkte, bestehendes Altprofil und explizite Löschung testen. Erkennungsqualität an erfundenen Rechnungen verschiedener Layouts prüfen. Auch den realen WebView-Worker-/WASM-Pfad ohne Netz und einen Betriebssystem-Netzwerkmitschnitt nachweisen. Der neue Code ist keine Übertragung des früheren 0.17.2-Auditurteils und keine Sicherheitszertifizierung.
