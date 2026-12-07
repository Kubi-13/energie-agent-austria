# Verschlüsselte private API-Verlaufssicherung

Native Vorbereitung. Die Engine verwendet nur vorgegebene Daten im Arbeitsspeicher. Sie liest keine bestehenden Profile, schreibt keine Dateien und verbindet keinen Anbieter. Dateiauswahl, Speicherprüfung, Anzeige der erkannten Tage, ausdrückliche Zählpunktbestätigung und vollständige Speichertransaktion gehören zur gesonderten nativen Oberfläche.

## Format und Kompatibilität

Dateiendung: `.eaa-api-history`.

Das äußere Format entspricht unverändert [EAA-BACKUP-1](BACKUP-KRYPTO.md): kanonisches kompaktes ASCII-JSON mit festgelegter Feldreihenfolge, HKDF-SHA256, AES-256-GCM mit 128-Bit-Tag, 32 zufälligen Salt-Bytes und 12 zufälligen IV-Bytes. HKDF-Info und authentisierte Metadaten stimmen mit `dist/modules/backup-crypto.js` überein. Die Ableitung verwendet keine vom Dateiinhalte bestimmbaren Rechenparameter.

Der generische bisherige Kryptobaustein kann diese äußere Verschlüsselung öffnen. **Die bisherige Haushalt-/Fotosicherung ist damit nicht automatisch mit dem neuen Nutzinhalt kompatibel.** Der eigene authentisierte Inhalt lautet:

```json
{"format":"EAA-PRIVATE-API-HISTORY","version":1,"history":{"version":1,"mode":"real","meterId":"BESTAETIGTER_ZAEHLPUNKT","retentionDays":30,"days":[]}}
```

Der Beispielwert für `meterId` beschreibt das Feld und ist kein gültiger importierbarer Zählpunkt. Tatsächlich gelten das vorhandene native Zählpunktformat und ausschließlich vollständig validierte REAL-Tagesdaten.

Es gibt keinen Klartext-Ersatzweg. Andere Nutzinhaltarten und Versionen, doppelte Felder, unbekannte Felder, doppelte Tage, Beispielmodus und Zugangsdaten werden verworfen. Ein falscher formal gültiger Code und eine fehlgeschlagene GCM-Authentisierung liefern denselben festen Öffnungsfehler. Vor der vollständigen Authentisierung und Datenprüfung wird kein Teilinhalt zurückgegeben.

## Rettungscode und Grenzen

- 20 kryptografisch zufällige Bytes ergeben 160 Bit Entropie. Dazu kommen vier Base32-Prüfzeichen; Darstellung: neun Gruppen mit je vier Zeichen.
- Format, Alphabet, Prüfsummenpräfix und Groß-/Kleinschreibungsverhalten entsprechen der vorhandenen Sicherung. Zeichen wie O und I werden nicht geraten oder automatisch ausgetauscht.
- Die Engine erzeugt keinen menschlichen Passwortersatz und keinen mitgelieferten gemeinsamen Schlüssel. Der Code gehört getrennt von der Datei aufbewahrt und nicht in Protokolle oder Berichte.
- Höchstens 30 Tage und 100 Viertelstunden je Tag; Datenlücken und Qualitätsangaben bleiben erhalten.
- Höchstens 1 MiB Klartext. Zusätzlich gelten die vorhandene native JSON-Grenze und feste Cipher-/Base64-Grenzen. Der dadurch zulässige Rahmen liegt unter 1,4 MiB; Eingaben werden spätestens bei 8 MiB vollständig abgewiesen. Die strengere Schema-/Rahmengrenze wird vor einer Schlüsselableitung geprüft.
- Vor dem Verschlüsseln prüft derselbe Decoder, ob die Datei später wieder lesbar wäre. Ausschließlich der authentisierte private Sicherungsinhalt verwendet einen fest begrenzten Skalenbereich bis 400, damit alle positiven nativen Double-Werte einschließlich `Double.MIN_VALUE` erhalten bleiben. Die normale API-Grenze von 100 und alle anderen Ressourcenbudgets bleiben bestehen. Eine von null verschiedene Dezimalzahl, die bei der nativen Double-Darstellung auf null unterlaufen würde, wird vollständig abgewiesen. Zum Erreichen der Grenzen werden keine Werte gekürzt oder weggelassen.
- Die Oberfläche muss ihre Android-Speicherzulassung vor dem Einlesen anwenden. Die Engine ist kein Streamingformat und kein Nachweis unter tatsächlichem Android-Speicherdruck.
- Keine Fotos, Verträge, Anmeldung, API-Schlüssel, Tokens, Gerätekennung, Speicherprofil-ID, Jobgeneration oder automatische Abruffreigabe im Inhalt.

Die Engine prüft alle enthaltenen Tagesstrukturen und entfernt keine alten Tage. Die Wiederherstellungsansicht muss abgelaufene beziehungsweise für das Ziel unzulässige Zeiträume vor der Bestätigung erkennen und transparent behandeln. Erst die bestätigte Zieltransaktion entscheidet über ihre erlaubte Übernahme; sie darf keine stillen Teilimporte erzeugen. Eine wiederhergestellte Historie bleibt pausiert und enthält keinen Anbieterzugang.

## Native Schnittstelle

`PilotHistoryBackup.createRecoveryCode()` liefert `char[]`. `validateRecoveryCode(char[])` prüft Format und Prüfsumme. `encrypt(Map<String,Object>, char[])` liefert die verschlüsselte Datei als `byte[]`; `decrypt(byte[], char[])` liefert ausschließlich die validierte portable Historie. `Failure.code()` liefert feste Fehlerkategorien. Die Engine verändert keine übergebenen Arrays oder Quellmodelle.

Ein großer Ver-/Entschlüsselungsvorgang läuft gleichzeitig. Veränderbare eigene Code-, Schlüssel-, Klartext- und Zwischenpuffer werden nach Verwendung überschrieben. Java-Zeichenketten des entschlüsselten JSON, interne JCE-Kopien und Betriebssystemspeicher lassen sich dadurch nicht zuverlässig physisch löschen. GCM bestätigt keine Herausgeberidentität; wer Datei und Code hat, kann einen anderen gültigen Inhalt herstellen. Die strikte Datenprüfung und Zählpunktbestätigung bleiben notwendig.

## Nachweise und Grenzen

`PilotHistoryBackupTest` prüft unter anderem 30 vollständige Tage, das unabhängige Node-HKDF/AES-GCM-Testvektorformat, falsche Codes, Manipulation, Salt/IV-Wechsel, striktes Format, unbekannte und geheime Felder, gemischten Modus, Abbruch durch Datenfehler, parallele Vorgänge sowie pausierte Übernahme in eine frische RAM-Historie. Der vorhandene JavaScript-Kryptobaustein hat zusätzlich eine nativ erzeugte künstliche Datei geöffnet. Diese Nachweise belegen keine vollständige Foto-/Haushaltskompatibilität, keinen SAF-Dialog, kein Android-Keystore-Verhalten und keinen physischen Gerätewechsel.
