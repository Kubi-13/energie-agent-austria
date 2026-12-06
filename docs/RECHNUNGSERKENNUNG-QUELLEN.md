# Quellen und Grenzen der lokalen Rechnungserkennung

Quellenprüfung am 4. Dezember 2026. Dieses Modul verarbeitet bereits erkannten Text im Arbeitsspeicher. Es führt selbst keine Texterkennung aus, öffnet keine Datei und fordert keine Verbindung oder Berechtigung an.

## Zählpunktformat

Die E-Control definiert in den **TOR Messwesen Version 2.0**, gültig seit 15. Juli 2026, Abschnitt 4.3 auf Seite 13, einen Aufbau mit 33 Zeichen. Für Österreich beginnt die Bezeichnung mit `AT`. Es folgen sechs Ziffern für die Netzbetreibernummer, fünf Ziffern für das Postleitzahlfeld und zwanzig Zeichen aus Großbuchstaben A–Z und Ziffern 0–9. Die Bezeichnung bleibt bei einem Zählertausch, einer Änderung der Postleitzahl und gesellschaftsrechtlichen Änderungen beim Netzbetreiber bestehen. [Aktuelle TOR Messwesen V2.0](https://www.e-control.at/documents/1785851/1811582/TOR-Messwesen-V2punkt0.pdf/286a5c8c-37c1-0c62-d634-d2a0c34c7fa3?t=1784104736923)

Für **Gas** ist ebenfalls ein Format aus `AT`, sechs Ziffern, fünf Ziffern und zwanzig alphanumerischen Zeichen dokumentiert. Das Zeichenformat allein unterscheidet die Sparten daher nicht. [E-Control, Sonstige Marktregeln Gas, Kapitel 4, Abschnitt 2.1.1, Stand Oktober 2019](https://www.e-control.at/documents/1785851/1811582/2019-07-25%2BSoMaGa_4_Datenformate%2Bf%C3%BCr%2BZ%C3%A4hlerwerte_MRV_201910.pdf/85d6b06c-3662-b128-0748-3924ce7c9f49?t=1564408560568)

Die App prüft deshalb lediglich das Muster `^AT[0-9]{11}[A-Z0-9]{20}$`. Sie bestimmt aus dem enthaltenen Netzcode weder den aktuellen Betreiber noch einen berechtigten Anschluss. Zuordnung, Eigentum und Zugriff können aus Rechnungstext nicht nachgewiesen werden.

## Konservative Verarbeitung

- Maximal 60.000 Zeichen Text und höchstens 20 unterschiedliche Zählpunktkandidaten. Zu große Eingaben liefern keine Vorschläge. Weitere Treffer nach dem zwanzigsten lösen eine sichtbare Warnung aus.
- Anerkannt werden eine zusammenhängende Bezeichnung oder vier vollständig erkennbare Segmente mit 2/6/5/20 Zeichen. Zwischen diesen Segmenten werden wenige Leerzeichen, Punkte, Bindestriche oder Zeilenumbrüche toleriert. Dies ist eine Komfortregel der App.
- Kleinschreibung wird vereinheitlicht. Verwechslungen wie `O`/`0` oder `I`/`1` werden niemals repariert. Buchstaben in den ersten elf Stellen nach `AT` führen zur Ablehnung. Im letzten Abschnitt können solche Buchstaben gültig sein und müssen mit der Rechnung verglichen werden.
- Eine österreichische IBAN mit 20 Zeichen passt nicht zum Zählpunktformat. Beschriftete Bankfelder werden zusätzlich ausgeschlossen. Beliebige Nummern und Nachbarfelder werden nicht zusammengefügt.
- Ein klarer Gasabschnitt wird für Stromvorschläge ausgelassen. Bei unklarer oder gemischter Sparte bleibt der Hinweis ausdrücklich unsicher. Abschnittsüberschriften und Textanordnung sind nur Hinweise und ersetzen den Vergleich mit der Rechnung nicht.
- Wiederholte identische Bezeichnungen werden zusammengefasst. Bei mehreren verschiedenen Bezeichnungen muss die Person einen Stromzählpunkt ausdrücklich auswählen.

## Netzbetreiber und Lieferant

Die bekannte Auswahl stammt aus dem [Betreiberverzeichnis](BETREIBERVERZEICHNIS.md). Ein vollständiger Betreibername neben einer ausdrücklichen Netzbetreiberangabe wird vor bloßen Namensnennungen und Konzernnamen eingeordnet. Ein Lieferant oder Konzernname wie EVN, Kelag oder TIWAG bestätigt den Netzbetreiber des Haushalts nicht. Auch ein explizit beschrifteter Treffer bleibt ein unbestätigter Vorschlag.

## Schnittstelle und Datenminimierung

`EnergyInvoiceParser.parse(text, {confidence})` liefert ausschließlich die Felder `meterCandidates`, `operatorCandidates` und `warnings`. `confidence` ist optional und muss gegebenenfalls eine endliche Zahl von 0 bis 1 sein. Unter 0,8 erscheint eine zusätzliche Warnung. Diese Schwelle ist eine Vorsichtsregel der App und kein Zuverlässigkeitsnachweis für einzelne Zeichen.

Alle Kandidaten enthalten `uncertain:true`. Die Gründe und Warnungen stammen aus festen App-Texten. Die Ausgabe enthält keine Rechnungsausschnitte, Adresse, Bankverbindung, Vertragsnummer, Preise oder fremde URL. Ungültige Eingaben liefern leere Kandidatenlisten und einen sicheren Hinweis. Das Ergebnis ist tief eingefroren. Der Parser legt keinen Rohtext dauerhaft ab.

Die spätere Oberfläche muss Stromzählpunkt und Betreiber vor dem Speichern ausdrücklich bestätigen lassen. Die Bestätigung ersetzt weder die Freigabe eines Datenanbieters noch eine Verbindung. Tests verwenden ausschließlich erfundene Rechnungsfragmente. Die Parserprüfung belegt keine Erkennungsqualität einer Kamera oder eines OCR-Modells und keine Prüfung persönlicher Rechnungen.
