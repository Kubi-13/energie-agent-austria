# Verschlüsselte lokale Sicherung: Format und Prüfgrenzen

Das Modul `dist/modules/backup-crypto.js` verpackt bereits geprüften Text. Es besitzt keinen Netzwerkzugang, keinen Dateidialog, keinen Speicheradapter und keine Konto-/Passkey-Anbindung. Die erlaubten Haushaltsfelder, Beispieldaten-Trennung, Vorschau, Bestätigung und atomare Wiederherstellung sind Aufgaben der darüberliegenden App-Module.

## Rettungscode und Schlüssel

`createCode()` erzeugt mit `crypto.getRandomValues` 20 zufällige Bytes, also 160 Bit. Sie werden verlustfrei als 32 Zeichen im Alphabet `0123456789ABCDEFGHJKMNPQRSTVWXYZ` dargestellt. Vier zusätzliche Zeichen aus SHA-256 dienen als Tippfehlerprüfung. Die Anzeige besitzt neun Gruppen zu je vier Zeichen, getrennt durch Bindestriche. Die Prüfziffern erhöhen die Schlüsselentropie nicht und sind kein Passwort-Härtungsverfahren.

Der Code wird nicht in die Sicherungsdatei geschrieben. Er darf nicht als vom Nutzer frei gewähltes Passwort behandelt werden. `validateCode()` prüft nur Struktur und Tippfehlerprüfung, nicht die Herkunft oder Zufälligkeit eines von außen gelieferten Codes. Der reguläre App-Ablauf muss deshalb den Code erzeugen und zur getrennten Aufbewahrung zeigen.

Zur Eingabe sind Groß-/Kleinschreibung, ASCII-Leerzeichen, Tabulatoren, Zeilenumbrüche, geschützte Leerzeichen und Bindestriche zulässig. Andere Zeichen werden nicht still ersetzt. O/0 und I/1 werden ausdrücklich nicht automatisch umgedeutet.

Aus dem zufälligen Code werden mit HKDF-SHA-256, einem jeweils neuen zufälligen 32-Byte-Salt und einem festen App-/Formatkontext ein nicht exportierbarer AES-256-GCM-Schlüssel abgeleitet. Pro Datei entstehen zusätzlich ein neues zufälliges 12-Byte-IV und ein 128-Bit-Authentisierungstag. Der Ableitungskontext lautet exakt:

```text
Energie Agent Austria | portable backup | v1 | HKDF-SHA256 | AES-256-GCM
```

Das verwendet die standardisierten WebCrypto-Operationen für [HKDF](https://www.w3.org/TR/webcrypto-2/#hkdf) und [AES-GCM](https://www.w3.org/TR/webcrypto-2/#aes-gcm). NIST beschreibt GCM als authentisierte Verschlüsselung mit zusätzlichen authentisierten Daten; hier werden 96-Bit-IV und 128-Bit-Tag verwendet. [NIST SP 800-38D](https://csrc.nist.gov/pubs/sp/800/38/d/final)

Der 256-Bit-Ausgabeschlüssel macht aus einem 160-Bit-Rettungscode keine 256 Bit Entropie. Die Sicherheit hängt auch von Zufallsquelle, Browser-/Betriebssystemimplementierung und sicherer Aufbewahrung des Codes ab.

## Dateiformat 1

Präfix `EAA-BACKUP-1:` direkt vor einem kompakten ASCII-JSON-Objekt. Kein BOM, kein Zeilenumbruch, keine zusätzlichen Felder. Reihenfolge:

```text
format, version, kdf, cipher, salt, iv, data
```

Die festen Werte sind `EAA-BACKUP`, `1`, `HKDF-SHA256` und `AES-256-GCM`. `salt`, `iv` und `data` verwenden kanonisches Base64url ohne Padding. `data` enthält den Chiffretext mit angehängtem GCM-Tag. Die zusätzlichen authentisierten Daten sind der UTF-8-Text von:

```text
JSON.stringify([format, version, kdf, cipher, salt, iv])
```

In der Datei stehen keine Klartext-Haushaltsangaben, Gerätekennung, Passkey-ID, Schlüssel oder Zugangstokens. Alle Nutzdaten müssen innerhalb des Chiffretexts liegen. Der Code ist absichtlich weder an den bisherigen Ursprung noch an einen alten Passkey gebunden, damit er auf einem neuen Gerät funktioniert. Die App muss den wiederhergestellten Haushalt dort separat schützen; ein altes Passkey-Geheimnis wird nicht kopiert.

Das Format wird strikt geprüft. Doppelte JSON-Schlüssel, abweichende Algorithmen, zusätzliche Felder, nicht kanonische Base64-Darstellungen oder handveränderte Formatierung werden vor einer Schlüsselableitung abgewiesen. Das ist eine Datei der App, kein allgemeines Austauschformat für frei editiertes JSON.

## Grenzen und Verhalten

- Ab 0.17.36 höchstens 20 MiB UTF-16-Codeeinheiten beziehungsweise 23 MiB UTF-8-Klartextbytes; höchstens 32 MiB für die ASCII-Sicherungsdatei. Der Haushalt bleibt separat auf 1.200.000 Zeichen begrenzt. Der streng geprüfte v2-Inhalt kann zusätzlich höchstens 20 JPEG-Fotos mit je 640 KiB und begrenzte Foto-Metadaten enthalten. Das verschlüsselte äußere Format bleibt v1; ältere Nutzdaten-v1-Dateien bleiben lesbar. Ungültige Unicode-Surrogate werden nicht still umgeschrieben.
- Ein großer Ver-/Entschlüsselungsvorgang gleichzeitig. Die Sperre bleibt auch nach Abbruch bestehen, bis die bereits gestartete WebCrypto-Operation zurückgekehrt ist. Der Browser stellt dafür keine echte Unterbrechung der nativen Kryptoberechnung bereit. Nach einem Abbruch gibt das Modul kein Ergebnis mehr zurück.
- Eigene veränderbare Bytearrays mit Code-/Klartext-/Zwischendaten werden nach Verwendung überschrieben. JavaScript-Zeichenketten, interne Engine-Kopien, Betriebssystemspeicher und Flashblöcke lassen sich dadurch nicht zuverlässig überschreiben; es wird keine sichere physische Löschung behauptet.
- Fehlertexte sind fest vorgegeben. Ein anderer formal gültiger Code und eine fehlgeschlagene GCM-Prüfung liefern denselben sicheren Öffnungsfehler. Es wird dabei kein Teilklartext freigegeben.
- Die Datei braucht zusammen mit dem Code kein altes Gerät und keinen Cloud-Dienst. Wer **Datei und Code** besitzt, kann den Inhalt lesen und eine gültig verschlüsselte andere Datei herstellen. GCM bestätigt keine Herausgeberidentität. Eine begrenzte, validierte und bestätigte Wiederherstellung bleibt notwendig.
- Verlust beider Zugriffsmöglichkeiten wird nicht durch einen ungeschützten Ersatzweg umgangen. Bei verlorenem Code und fehlendem Zugriff auf das alte Profil kann die App die Datei nicht entschlüsseln.

## Tests

`node --test tests/backup-crypto.test.cjs` verwendet echte lokale WebCrypto-Operationen mit erfundenen Daten. Geprüft werden Code-/Tippfehlerbehandlung, Verlustfreiheit der 160 Zufallsbits, unabhängige Herkunft beim Öffnen, Interoperabilität mit dem getrennten Node-Cipher-API, neue Salts/IVs, falscher Code, manipulierte Metadaten/Chiffretexte, kanonisches Format, Maximalgröße, sichere Fehler, Abbruch und Wiederverwendung nach Fehlern.

Diese Tests prüfen das eigene Format und dessen Aufruf der Kryptobibliothek. Sie sind kein unabhängiger Krypto-Audit, keine Zertifizierung der Browserimplementierung und kein Nachweis eines vollständigen Gerätewechsels auf physischer Hardware. Die App- und Gerätetests müssen Speicherung, Dateidialoge, Anzeige, Bestätigung und Datenübernahme gesondert belegen.

`node --test tests/backup-device.test.cjs` ergänzt zehn Integrationstests mit zwei getrennten JavaScript-Kontexten, verschiedenen App-Ursprüngen und getrennten lokalen Speichern. Der übertragene Inhalt ist dabei eine echte AES-GCM-Sicherungsdatei mit erfundenem Haushalt. Der neue Kontext öffnet sie mit dem Rettungscode und übernimmt den Haushalt erst nach einmaliger ausdrücklicher Bestätigung. Kaltstart, gespeicherte Einstellungen und gleiche lokale Agent-Auswertung werden geprüft. Die Tests verwerfen falsche Codes, veränderte Dateien, unerlaubte Datenfelder, einen anderen Rechnungszählpunkt sowie veraltete oder widerrufene Bestätigungen. Ein Beispielimport berührt keinen Haushaltsspeicher; die 30-Tage-Aufbewahrung wird auch bei einer alten Datei angewandt.

Im Übungsablauf wird der neueste entschlüsselte Beispieltag im Arbeitsspeicher mit `EnergyDayAnalysis.summarize` ausgewertet. Das Ergebnis enthält nur Datum, Tagesverbrauch sowie vorhandene und erwartete Viertelstunden. Der Test verändert einen erfundenen Messwert vor dem erneuten Verschlüsseln und verlangt das dazu passende andere Ergebnis; ein fest eingeblendetes Erfolgsergebnis genügt nicht. Die Übung legt dennoch keine dauerhafte Haushaltskopie an und ersetzt nicht den Test einer echten Profilwiederherstellung.

Beim Review wurde eine fehlende Änderungsbindung gefunden: Eine zwischenzeitliche Profiländerung mit anschließendem Zurückändern konnte denselben früheren Bestätigungszustand ergeben. Der korrigierte Haushaltsadapter bindet die Bestätigung zusätzlich an eine monotone Speicherrevision. Der entsprechende Test muss auch diesen Ablauf abweisen. Weitere Tests halten eine Wiederherstellung künstlich in einer Warteschlange zurück und widerrufen sie vor dem tatsächlichen Service-Aufruf; sie prüfen außerdem, dass eine späte Messwertantwort nach dem Wiederherstellen verworfen wird. Schreibfehler lassen den bisherigen dauerhaften und im Arbeitsspeicher gehaltenen Haushalt erhalten.

Beobachteter Stand dieser beiden Testsuiten am 4. Dezember 2026: zehn Kryptotests und zehn Gerätewechseltests bestanden. Der Gerätewechsel ist ein Test der JavaScript-Module, kein Nachweis von Android-/iPad-Dateiauswahldialogen, physischem Gerätetransfer, Betriebssystem-Netzwerkmitschnitt oder einer echten Passkey-Bestätigung. Diese Grenzen gelten unabhängig davon, ob andere Tests der Anwendung ebenfalls bestanden sind.
