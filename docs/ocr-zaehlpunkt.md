# Zählpunkt aus dem lokal erkannten Rechnungstext

Version 0.17.63 erweitert die Auswertung eines eng begrenzten Rechnungslayouts. Die OCR kann eine vollständige Zählpunktbezeichnung mit einem zusätzlichen Wortabstand lesen. Stand sie unter einem eigenen Zählpunktlabel, konnte die App sie bereits erkennen. Stand dieselbe vollständige Kennung mit solchem Abstand direkt neben dem Label, wurde sie bisher verworfen.

Die neue Regel akzeptiert genau eine vollständige Kennung auf derselben ganzen Zeile nach einem alleinigen bekannten Zählpunktlabel und Doppelpunkt. Sie entfernt höchstens fünf harmlose Wortzwischenräume: Leerzeichen, Tabulator, geschütztes oder schmales geschütztes Leerzeichen. Danach müssen exakt die 33 bereits vorhandenen Literalzeichen dem bisherigen österreichischen Format entsprechen. Weitere Felder auf der Zeile sind unzulässig. Strom-/Gaskontext, Bankausschluss und Mehrdeutigkeit bleiben wirksam. Mehrere verschiedene passende Kennungen bleiben getrennte unbestätigte Vorschläge.

Es werden keine fehlenden Stellen ergänzt, O/0 oder I/1 ersetzt, freie Zeilen verbunden oder Bank-/Kundennummern zu einem Zählpunkt zusammengesetzt. Die Normalisierung wird mit einem Hinweis auf vereinheitlichte Trennzeichen angezeigt. Nutzer müssen weiterhin Zählpunkt und Netzbetreiber vergleichen und ausdrücklich bestätigen; es entsteht dadurch keine Freigabe und keine automatische Speicherung.

## Nachweis und Grenzen

Ein eingefrorener Bildbenchmark mit echter gebündelter Offline-OCR reproduziert den alten Fehler mit erfundenen Daten: Die OCR liefert eine vollständige Kennung mit innerem Leerzeichen direkt nach „Stromzaehlpunkt:“, Version 0.17.62 zeigt nur den Betreiber. Nach der Änderung wird auch die unveränderte Kennung als Vorschlag erkannt. Die rohen OCR-Texte aller 14 Vergleichsbilder waren vor und nach der Änderung bytegleich. Die Verbesserung stammt damit aus der Textauswertung. OCR-Worker, WebAssembly-Kern und Sprachmodell bleiben unverändert.

Im getrennten Zusatzkorpus verbessern sich vollständig erkannte Kennungen von einem auf zwei Fälle. Der vorher festgelegte schwierigere Hauptkorpus bleibt bei sieben von elf vorhandenen Kennungen; eine weitere Vorlage ohne Kennung bleibt leer. Im Vergleich traten keine unerwarteten Zählpunktvorschläge auf. Dies ist ein begrenzter technischer Korpus mit gezielten Problemfällen, keine repräsentative Genauigkeitsmessung für alle Rechnungen. Schräglage, starke Unschärfe, tatsächliche Zeichenfehler und frei aufgebrochene Kennungen werden damit nicht repariert.

Die erste unvollständige Handyaufnahme aus dem Test zu 0.17.62 wurde nicht gesichert. Diese reproduzierte Fehlerklasse erklärt deshalb nicht nachträglich die Ursache genau dieser Aufnahme. Für die physische Abnahme von 0.17.63 sind mehrere manuelle Aufnahmen ausschließlich erfundener Vorlagen in einer neuen getrennten Test-App vorgesehen. Bestehende Haushaltsprofile bleiben dabei außerhalb des Tests.
