# Android-Handysicherung 0.17.54: Nachweise und Grenzen

Stand: 6. Dezember 2026. **Prüfung mit vollständig erfundenen Daten auf einem Samsung Galaxy S22, ergänzt durch lokale Quell- und Browserprüfungen. Keine Freigabe für echte Netzbetreiberdaten.** Die einzelnen Versionen und Prüfgegenstände werden nachstehend getrennt ausgewiesen.

## Paket und Aussageumfang

Das neue reguläre Android-Testpaket 0.17.54 hat nach Zuordnung des Hauptprüfers die SHA-256-Prüfsumme:

```text
4b61da483913e01c2a0f626c4b5b542cb4223106b7d528b3c78ff0575b603e4b
```

Physische Prüfungen verwenden jeweils frische, getrennte Manifestklone mit eigener App-Kennung und eigener Android-UID. Der geprüfte 0.17.54-Klon heißt `at.energieagent.austria.audit.saf.v01754`, Version `0.17.54-audit` / 17054, APK-SHA-256 `ca75009f0446fe8c3ff0aebd5607cddd992029834eb4a1537e18d68fd45d00a4`. Gegenüber dem regulären Testpaket unterscheidet sich die Nutzlast ausschließlich im Manifest; DEX, Ressourcen und Assets sind identisch. Beide physischen Sicherungsrundläufe dieser Version sind abgeschlossen. Das lokale Testzertifikat ist kein öffentlicher Herausgebernachweis.

Die Sicherung der Wien-/NÖ-Beispielhistorie enthält Verbrauchstage und deren Vergleichstage. Sie enthält keine Vertragsangaben, Zählerfotos oder Zugangsdaten. Die vollständige Haushaltssicherung verwendet dagegen den getrennten Haushaltsweg und kann Verbrauchswerte, Vertragsangaben, Einstellungen und Fotos enthalten. Für dessen Prüfung sind sämtliche Inhalte ebenfalls erfunden; die interne Einstufung `example:false` bezeichnet nur diesen Haushaltsweg und macht die Testdaten nicht zu echten Kundendaten.

## Physisch beobachtete Sicherungsabläufe

| Prüfgegenstand | Beobachtetes Ergebnis | Beleg und Grenze |
| --- | --- | --- |
| 0.17.52-audit, NÖ-Beispielhistorie | Bestanden: sieben gespeicherte Beispieltage über den tatsächlichen Android-Dateidialog gespeichert und erneut geöffnet. Schreiben und Rücklesen wurden von der App bestätigt. Nach gezieltem Löschen des eigenen Testbestands wurden sieben Tage ausdrücklich wiederhergestellt. Die tägliche Aktualisierung blieb ausgeschaltet. Falscher Code führte zu keiner Übernahme. | `output/Android-Handy-Sicherung-0.17.52/Handy/Revision3/noe-saf-roundtrip-result.json`; isolierte Kennung `at.energieagent.austria.audit.saf.v01752`, Galaxy S22 / Android 16. Kein zweites physisches Gerät; kein manueller TalkBack-Test; der physische Vorschauabbruch ist in diesem Nachweis nicht geprüft. |
| 0.17.53-audit, vollständiger erfundener Haushalt | Bestanden: sieben Verbrauchstage, ein künstlich erzeugtes Foto, Vertrag, bestätigte Anschlussangaben und Einstellungen gesichert; den durch Quellhashes zugeordneten eigenen Testbestand geleert; anschließend über den tatsächlichen Dateidialog und nach ausdrücklicher Bestätigung wiederhergestellt. Preis 27,5 ct/kWh und einfache Ansicht blieben erhalten. | `output/Android-Handy-Sicherung-0.17.53/Handy/household-saf-roundtrip-result.json` und `household-restored-proof.json`; isolierte Kennung `at.energieagent.austria.audit.saf.v01753`. Haushalt inhaltlich identisch; Foto inhaltlich identisch nach Ausschluss seiner neu vergebenen lokalen ID. Kein Gerätewechsel zwischen zwei physischen Handys. |
| 0.17.54-audit, vollständiger Haushalt | Bestanden: reguläre Vertrags-/Agent-/Sicherungsansicht, tatsächlicher Android-Dateidialog, Quellbestand nach Besitz- und Ciphertexthashprüfung geleert, bestätigte Wiederherstellung von sieben Verbrauchstagen, Vertrag, Einstellungen, bestätigtem Anschluss und einem künstlich erzeugten Foto. Alle Inhalte stimmen mit der Quelle überein; nur die interne Foto-ID darf neu sein. Speicherung wurde nochmals ausdrücklich gewählt. | `output/Android-Handy-Sicherung-0.17.54/Handy/household-saf-roundtrip-result.json` und `household-restored-proof.json`. Tatsächliche Android-Keystore-Ablagen, System-Dateidialoge ohne Testersatz und native Touch-Ereignisse. Ein physisches Gerät mit isoliertem App-Speicher, kein Zweitgerätewechsel. |
| 0.17.54-audit, NÖ-Beispielhistorie | Bestanden: geführte Einrichtung, 18 kWh Beispieltag, lokaler Agent, sieben Tage einmal gespeichert, über tatsächliche System-Dateidialoge gesichert und geöffnet. Nur die eigene NÖ-Testhistorie geleert und nach Bestätigung mit sieben Tagen wiederhergestellt; tägliche Aktualisierung aus. Der zuvor wiederhergestellte getrennte Testhaushalt und sein Foto blieben einschließlich beider verschlüsselter Dateihashes unverändert. | `noe-saf-roundtrip-result.json`, `noe-native-restored-count.json`, `noe-native-restored-paused.json` und `household-after-noe-proof.json` im selben Handy-Ausgabeordner. Der in einfacher Ansicht absichtlich verborgene Datumswähler wurde nicht als Messkriterium verwendet; die reguläre native Historienanzeige lieferte den Nachweis. |

Bei den bestandenen physischen Rundläufen wurden `ACTION_CREATE_DOCUMENT` und `ACTION_OPEN_DOCUMENT` tatsächlich benutzt. Der System-Dateidialog wurde nicht durch einen Test-Dateilieferanten ersetzt. Die Steuerung verwendete native MotionEvents für festgelegte App-Schaltflächen und eingegrenzte Accessibility-Aktionen im ausdrücklich ausgewählten System-Dokumentpicker; sie ist kein unbeaufsichtigter Bedienungstest durch ältere Menschen. Bei der 0.17.52-Probe ist die bestätigte Dateiauswahl durch den Nutzer ausdrücklich im Beleg vermerkt.

Die Wiederherstellung erfolgte erst nach Inhaltsprüfung und bewusster Bestätigung. Im Haushaltsweg wurde die Entscheidung zur Speicherung auf dem Gerät ausdrücklich geprüft. Das künstliche Foto wurde in der nativen verschlüsselten Fotoablage wiederhergestellt. Die unterschiedlichen Verschlüsselungsbytes vor und nach der Wiederherstellung sind mit demselben Inhalt vereinbar; sie beweisen für sich allein keine unterschiedliche Qualität oder Unabhängigkeit des Schlüsselmaterials.

## Fehleranzeige bei falschem Rettungscode

Beim physischen NÖ-Ablauf von 0.17.52 wurde ein Bedienungsfehler beobachtet: Die Fehlermeldung stand oberhalb des sichtbaren Ausschnitts, während das fokussierte Codefeld nur den gewöhnlichen Eingabehinweis zeigte. 0.17.53 ergänzt deshalb einen beständigen Hinweis unmittelbar am Codefeld, eine zugeordnete Fehlermeldung für Hilfstechniken und `aria-invalid`. Eine neue Eingabe oder ein neuer Vorgang entfernt den alten Fehler; das Umschalten von „Code anzeigen“ verdrängt ihn nicht.

Der physische 0.17.53-Beleg mit tatsächlicher Bildschirmtastatur zeigt bei 360 × 411 CSS-Pixeln einen Hinweis von y = 215,828 bis ungefähr y = 365,568. Er liegt damit innerhalb des sichtbaren 411-Pixel-Ausschnitts. **Die geprüfte kompakte Wiederherstellungsansicht hatte keine sichtbare Reiternavigation. Eine Überdeckung der letzten Hinweiszeile durch eine solche Navigation ist für diese Ansicht nicht nachgewiesen.** Die Unterkante überschreitet lediglich die konservative Grenze y = 351, die vorsorglich 60 Pixel für eine mögliche untere Navigation freihält. Die Annahme eines vorhandenen Navigationsbalkens in einem Prüfskript ist von einem Produktfehler zu unterscheiden.

0.17.54 verkürzt deshalb vorsorglich nur die Hinweise am Eingabefeld für normale und minimale Ansichten. Der ausführliche globale Status bleibt erhalten:

- Allgemein: „Öffnen nicht möglich. Prüfe Datei und Rettungscode.“ Dabei gilt `aria-invalid=true`; eine Übernahme findet nicht statt.
- Foto-Kompatibilität: „Zählerfotos benötigen eine aktuelle Android-App.“ Dabei gilt `aria-invalid=false`, damit ein gültiger Code nicht fälschlich als Ursache bezeichnet wird.

Die Texte enthalten keine Zugangsdaten, Rettungscodes, Dateiinhalte oder ungefilterten technischen Fehlermeldungen. Ein Entschlüsselungsfehler wird nicht als Beweis für einen bestimmten Verursacher ausgegeben.

## Lokale Prüfungen für 0.17.54

| Prüfung | Ergebnis | Aussagegrenze |
| --- | --- | --- |
| Gesamte JavaScript-Suite | 829 von 829 bestanden; keine übersprungenen Fälle. | `output/Android-Handy-Sicherung-0.17.54/js-tests.log`. Keine echte API-Verbindung oder allgemeine Plattformfreigabe. |
| Sicherungsoberfläche | 44 von 44 bestanden; keine übersprungenen Fälle. | `backup-view-tests.log` im selben Ausgabeordner. Die Fälle sind in der Gesamtsuite enthalten und werden nicht als zusätzliche unabhängige Gesamtzahl addiert. |
| Kleine Browseransicht | Vier von vier bestanden: normale/minimale Ansicht jeweils mit allgemeinem Entschlüsselungsfehler und Foto-Kompatibilitätsfehler. | Tatsächliche `backup-view.js` und `day.css`, synthetische Datei-/Krypto-Ports, 360 × 411 Pixel. Der vollständige Hinweis muss oberhalb y = 351 liegen. Das simuliert knappen Platz einschließlich 60 Pixel Reserve, nicht die tatsächliche Android-Tastatur oder einen System-Dateidialog. |
| Produkt-Freeze und reproduzierbare Probe | Beide zugeordneten Quellprüfsummen stimmen; Testprotokoll, Browserergebnis und Probe sind separat gehasht. | `backup-inline-error-freeze.json`, `backup-inline-error-mobile-result.json` und `backup-inline-error-mobile.cjs` im selben Ausgabeordner. Die zwei Produkt-/Testdateien wurden nach ihrem Freeze nicht verändert. |
| Gezielte Python-Prüfung | Auch für 0.17.54 neu ausgeführt: 39 Fälle, 38 bestanden, ein Skip wegen fehlender Windows-Symlinkberechtigung. | `output/Android-Handy-Sicherung-0.17.54/python-targeted.log`. Paket-/Asset-/Versions-/QR-Prüfungen und eigener Loopback-Dateiserver; keine allgemeine Windows-MSI-Freigabe. |
| Breiter Python-Lauf | Nicht bestanden: 180 Tests, 24 Errors, ein Failure, vier Skips. | `output/Android-Handy-Sicherung-0.17.53/python-tests.log` und `Python-Pruefgrenzen.md`. Socket-Zugriffsverweigerungen, nicht startender OpenSSL-Prüfaufbau, PowerShell-Blockaden und eine nicht anlegbare Junction verhindern Teile der Prüfungen. Daraus folgt weder eine Produktfreigabe noch ein nachgewiesener neuer Android-Fehler. |

Die vier 0.17.54-Browserfälle prüfen außerdem Fokus, Feldzuordnung, bleibenden Fehler beim Anzeigen des Codes, Zurücksetzen durch Eingabe, fehlende automatische Übernahme und fehlende externe App-Anfragen. Alle vollständigen Hinweisunterkanten liegen im Browsernachweis unter y = 222 und damit oberhalb der reservierten Grenze. Das ist kein Betriebssystem-Netzwerkmitschnitt.

Der zusätzliche physische Fehlerhinweis-Nachtest bestand bei tatsächlich geöffneter Samsung-Tastatur und 360 × 411 CSS-Pixeln. Der kurze Hinweis liegt von y = 216,16 bis y = 276,06 und vollständig oberhalb der konservativ reservierten unteren 60 Pixel. Die geprüfte kompakte Wiederherstellungsansicht zeigt selbst keine Tab-Leiste. Der falsche Testcode ermöglichte keine Übernahme; der richtige Code führte zunächst zur Vorschau mit deaktivierter Übernahmeschaltfläche, bis die Bestätigung gesetzt war. Beleg: `Handy/physical-inline-error-result.json` sowie die redigierten Bildschirmstruktur-Beobachtungen.

Die frühere Teststeuerung musste an die tatsächlichen System-IDs und Dateizeilen des Samsung-Dokumentpickers angepasst werden. Weitere Fehlversuche beruhten auf Testannahmen zu ausgeblendeten Schaltflächen, Text statt einer nackten Zahl, einer im Minimalmodus versteckten Datumswahl sowie einer nicht vorhandenen Tab-Leiste in der kompakten Ansicht. Diese Schritte werden getrennt von Produktfehlern dokumentiert. Die produktbezogene Korrektur betrifft den fehlenden feldnahen Fehlerhinweis und dessen kurze Fassung. Keine Schutzsperre des Handys oder der Screenshot-Schutz wurde dafür abgeschaltet; ein einmaliger, auf die eigene Vordergrund-App begrenzter Zurück-Tastendruck schloss bei der 0.17.52-Prüfung die Bildschirmtastatur.

## Schutz bestehender Daten und verbleibende Schritte

Die Tests arbeiten in getrennten Manifestklonen und ihren eigenen UID-gebundenen Speichern. Vorhandene Haushaltsprofile werden nicht über deren Profilbrücken geöffnet, verändert oder gelöscht. Die Metadaten der ursprünglichen App 0.17.38 werden getrennt verglichen. **Es wird kein Vorher-/Nachher-Bytevergleich der originalen privaten Profilspeicher behauptet**, da diese Speicher nicht für einen solchen Vergleich geöffnet wurden. Interne Rettungscodes und vollständige Sicherungsdateien werden nicht als öffentliche Prüfbelege veröffentlicht.

Folgende Nachweise bleiben ausdrücklich offen:

- Selbstständiger vollständiger Ablauf mit älteren Menschen, TalkBack, verschiedenen Schriftgrößen und tatsächlicher Fingerbedienung.
- Sicherung und Wiederherstellung auf einem zweiten physischen Android-Gerät sowie Hersteller-, Speicher- und Updatebesonderheiten.
- Über reale Zeit abgelaufene tägliche Hintergrundläufe mit Doze/Akkusparen, Offlinezeiten und Wiederanlauf; ein beschleunigter 14-Kalendertage-Test ersetzt das nicht.
- Vollständiger Betriebssystem-Netzwerkmitschnitt und ein geprüfter echter HTTPS-/Anmeldeweg mit Erneuerung und Widerruf.
- Dauerhafte öffentliche Signieridentität, nachgewiesener Updatepfad und unabhängige Prüfung der tatsächlich zur Verteilung bestimmten Pakete.

Die sechs Schritte des [Android-Pilotziels](ANDROID-PILOT.md) bleiben für den Echtbetrieb bestehen: bestätigte Anschlussfähigkeit, echter geschützter Anschluss, eigene berechtigte Verbrauchshistorie, vollständig durchgesetzte Zugangs-/Löschfristen, Android-Alltagsprüfung und ein tatsächlich durchgeführter kleiner Echtpilot. Die Wiener-Netze-Application ist weiterhin als `INACTIVE` dokumentiert. Für Netz Niederösterreich ist hier ebenfalls kein freigegebener echter Transport nachgewiesen. Dieser Bericht erteilt keine pauschale österreichweite Funktions-, Sicherheits- oder Rechtsfreigabe. Cloud bleibt ein getrenntes Vorhaben mit getrennten Datensätzen.
