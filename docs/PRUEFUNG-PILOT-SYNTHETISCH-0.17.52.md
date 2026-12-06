# Synthetischer Android-Pilot 0.17.52: Nachweise und Grenzen

Stand: 6. Dezember 2026. **Lokal geprüfte Beispieldaten für Wien und Niederösterreich; keine Freigabe für echte Netzdaten.** Kaltstart-, Transfer- und physische Handybelege sind für den nachstehend abgegrenzten Umfang abgeglichen.

## Paketstand

Android-Testpaket: `Energie-Agent-Austria-Android-0.17.52-test.apk`, App-Kennung `at.energieagent.austria.test`, Version `0.17.52-test`, Versionscode `17052`.

SHA-256: `380f99559258f7d15ebffc40a8511802aa337b0a124127ff9eb0c853a4fe0b81`.

Das Paket ist mit dem lokalen Testzertifikat signiert und im Versionsregister eindeutig an diese Paketbytes gebunden. Das ist keine öffentliche Herausgebersignatur. Die Demo besitzt weiterhin keine INTERNET-Berechtigung; die WebView blockiert externe Netzlast. Bestehende Haushaltsinstallationen dürfen für einen Test nicht unbesehen ersetzt werden. Die unten beschriebenen Geräteversuche verwenden getrennte Wegwerf-Testsysteme und erfundene Daten.

## Was ergänzt wurde

Die Demo besitzt jetzt zwei feste Beispielbereiche: Wiener Netze mit den bisherigen zwei erfundenen Zählpunkten und Netz Niederösterreich mit genau einem erfundenen Zählpunkt. Beide führen von Bestätigung über sieben Beispieltage und lokale Agentenauswertung zu einmaliger Speicherung oder bewusst eingeschalteter täglicher Beispielaktualisierung und verschlüsselter Sicherung.

NÖ erhält eine eigene native kanonische Datenquelle, Historiedatei, Keystore-Kennung und Job-ID. Es wird kein Wiener API-Format als NÖ-Antwort verwendet. Die Beispielbereiche bekommen keinen Adapter zum eigenen Haushaltsprofil. Bereichswechsel beenden alte Oberflächenaufträge und RAM-Verbindungen. Ein fehlender NÖ-Sicherungsanschluss führt nicht ersatzweise in die Wiener Historie oder eine Haushaltssicherung.

Das portable Sicherungsformat bleibt V1 innerhalb der bisherigen V3-Nutzlast. Der Zielbereich wird erst nach strikter Prüfung aus der festen Beispielzählpunktliste abgeleitet. Die bisherigen Wiener Sicherungsbytes bleiben im festen Vergleichsfall unverändert. Fristen, Nutzlasthash, Zielrevision, Generation und Bereich binden Vorschau und Bestätigung; eine Wiederherstellung erteilt keine neue tägliche Zustimmung.

## Abgeglichene Prüfungen

| Prüfung | Beobachtetes Ergebnis | Aussagegrenze |
| --- | --- | --- |
| JavaScript-Gesamtsuite | 826 von 826 bestanden. | Lokale Fach-/UI-/Speichergrenzen und Angriffs-/Isolationsfälle; kein echter Providerabruf. |
| Abschließender UI-Kopietext-Nachlauf | 94 von 94 bestanden. | Wiederholung einer enthaltenen Teilmenge nach neutralerem Löschtext; nicht als zusätzliche unabhängige Gesamtabdeckung addieren. |
| Native JVM-Suite | 174 Prüfungen bestanden, darunter neun neue Job-Konkurrenzprüfungen. | JVM-Speicher und Executor sind kein Android-Keystore oder tatsächlich abgelaufener JobScheduler-Tag. |
| Python | 38 bestanden, eine von 39 übersprungen. | Der Symlink-Pfadtest benötigt eine in der Sitzung fehlende Windows-Berechtigung. |
| Android-16/API-36-Baseline | 35 native Prüfungen auf dem isolierten Emulator bestanden; Aufräumprüfung bestätigt. | Tatsächlich installierte App und Brücken einschließlich bestehender Wiener Abläufe; kein physisches Handy oder OEM-Energiespartest. |
| Neue Offline-Browserabläufe | Neun neue Wien-/NÖ-Fälle bestanden; zusätzlich neun Wiener Regressionen und sechs Anschlussprüfungen. | Tatsächliche Boot-/DOM-/CSS-Dateien und WebCrypto, native Ports und Jobs im Browser simuliert. Überlappt die übrigen Suiten. |
| Native NÖ-Daten gegen JS-Grenze | Drei Kalenderfälle mit 92, 96 und 100 Viertelstunden bestehen den tatsächlichen JS-Historienparser und die V3-Sicherungsnormalisierung. | Tatsächlicher nativer Generator, Sitzung und Historienkern mit RAM-Speicher; der zusätzliche JVM-Probeserializer ist nicht Androids `JSONObject`. |

Die neuen Browserfälle prüfen insbesondere Auswahlwechsel, lokale Agentenauswertung, einmaliges Speichern, verschlüsselte Übertragung, Wiederherstellung über die Willkommensseite, erhaltene abweichende Mengen und Qualitätsangaben, Abbruch, große Schrift, verspätete Antwort und fehlenden NÖ-Sicherungsanschluss. Getterfallen und fremde Zählpunkte werden zurückgewiesen. Eigene Profile und externe App-Anfragen bleiben in den instrumentierten Kontexten unberührt. Ein Test ohne App-Netzaufrufe ist kein Betriebssystem-Netzwerkmitschnitt.

## Tatsächlicher NÖ-Sicherungswechsel zwischen zwei Emulatoren

| Rolle | Ergebnis | Beobachtet |
| --- | --- | --- |
| Isolierter Quell-Emulator | Vier Prüfungen bestanden, Transferergebnis PASS. | Tatsächliche MainActivity, sieben gespeicherte NÖ-Beispieltage, tatsächliche gebündelte WebCrypto-Sicherung und native Historie. Eine Messlücke wurde ausdrücklich im eigenen Testbestand vorbereitet. Die tägliche Beispielaktualisierung ist an der Quelle eingeschaltet. |
| Getrennter leerer Ziel-Emulator | Fünf Prüfungen bestanden, Transferergebnis PASS. | Tatsächliche Vorschau und native Wiederherstellung; derselbe portable Inhalt mit sieben Tagen und einer Lücke. Ziel bleibt pausiert und hat keinen täglichen Job. Wiederholte Übernahme derselben Datei verändert den bestätigten Zielbestand nicht erneut. |

Die Portabilitätsprüfsummen von Quelle und Ziel stimmen überein. Unterschiedliche neue Verschlüsselungsbytes sind dokumentiert, beweisen für sich allein aber kein unterschiedliches Schlüsselmaterial. Native Historienablage und Keystore laufen tatsächlich auf Android. Ausschließlich der private Test-Dateiauswahldialog und Dateispeicherdialog sind ersetzt; der normale Android-Dateidialog und manuelle Berührungen sind dadurch nicht geprüft. Rettungscode und Sicherungsdateien werden nicht in öffentliche Prüfunterlagen übernommen. Es wurden weder Cloud noch reale Portal-/API-Dienste benutzt.

Nach einem tatsächlichen Prozessstopp bestanden Quelle und Ziel jeweils einen weiteren nativen Prüfblock. Die regulär erneut geöffnete NÖ-Übersicht zeigt sieben gespeicherte Tage und den vorbereiteten lückenhaften Tag mit 17,81 kWh. Die ursprünglichen verschlüsselten Historienbytes, Generationen und portablen Inhalte bleiben unverändert. Nur der bewusst geöffnete Quellbereich stellt seine zuvor genehmigte Aufgabe wieder her; das Ziel bleibt pausiert. Wiederholte Sicherungsübernahme verändert den Bestand nicht. Beide Testbestände wurden anschließend nach ihren Besitznachweisen bereinigt, einschließlich Datei, Schlüssel und Aufgabe; Testinstrumentierung, eigene Emulatoren und eigene ADB-Server sind beendet. Die zwei temporären Host-Transferdateien wurden ebenfalls nach Pfad- und Hashprüfung entfernt.

## Physisches Handy: getrennte Vorführung

Auf einem Samsung Galaxy S22 (SM-S901B, Android 16) wurde eine neue getrennte Vorführungskennung `at.energieagent.austria.vorfuehrung.v01752` verwendet. Ihre Version lautet 0.17.52-vorfuehrung / 17052, APK-SHA-256 `8e275eb7c78aa5862f7e18b2cd95f9dc8ef3b3e21b67c44f92bd2981370e59c3`. Gegenüber dem oben genannten Test-APK unterscheidet sich die Nutzlast ausschließlich im Manifest mit eigener Kennung und Beschriftung; DEX, Ressourcen und Assets sind identisch. Dies ist ein getrennt zugeordnetes Testpaket, kein identischer APK-Hash.

Beide geführten Abläufe bestanden: Willkommen → Beispielauswahl → Bestätigung → nachgestellte Freigabe → Übersicht → freiwilliger lokaler Agent → einmalig sieben Beispieltage speichern → verschlüsselte Sicherungsvorschau. NÖ zeigte 18 kWh, Wien 24 kWh für den nativen Beispieltagesfall. Die Vorschau bezeichnet jeweils den passenden Betreiber. Es wurde keine Sicherungsdatei auf dem Handy gespeichert oder an Dritte übertragen und kein Rettungscode exportiert.

Zusätzlich bestand der tatsächliche Prozessneustart des NÖ-Beispiels auf diesem Handy: Die Willkommensseite erscheint erneut; nach bewusster Auswahl und Bestätigung zeigt die Oberfläche genau sieben gespeicherte Beispieltage, ausgeschaltete tägliche Aktualisierung und den gespeicherten Tageswert. Das ist kein physischer Gerätewechsel. Die Wiederherstellung einschließlich falschem Code, manipuliertem Inhalt und Bestätigung ist durch den getrennten Zwei-Emulator-Nachweis abgedeckt.

Die Bedienung erfolgte mit einem zeitlich begrenzten, auf dieses eigene Paket und feste Steuerelemente beschränkten Testcontroller. Er verweigert Betrieb bei Gerätesperre, lässt Fensterschutz und Screenshot-Sperre bestehen und stellt das nur für seine Activity gesetzte Wachhalteflag wieder zurück. Das beweist weder manuelle Berührbarkeit sämtlicher Elemente, TalkBack noch den Android-Dateidialog. Eine anfangs fehlende Navigation vom Agenten zur Sicherung und ein zu streng auf die reine Zahl statt auf die vollständige Beschriftung prüfender Zähler waren Fehler der Testskripte; nach Korrektur bestanden die Abläufe. Frühere Fehlversuche bleiben in der lokalen Prüfchronik erhalten. Vorhandene Haushaltsprofile wurden nicht geöffnet, geändert oder gelöscht; die ursprüngliche Test-App bleibt bei 0.17.38 / 17038.

## Gefundener und korrigierter Ablaufkonflikt

Die interne Gegenprüfung fand, dass der frühere einzelne JobService-Slot einen gleichzeitig eintreffenden zweiten Beispieljob überspringen konnte. Ein fester Koordinator nimmt jetzt je Bereich einen Auftrag an; ein einzelner Worker mit begrenzter Warteschlange führt beide nacheinander aus. Stop und tatsächlicher Abschluss sind gegeneinander abgesichert. Ein vorübergehend durch eine Vordergrundspeicherung belegter Historienkern löst nur für denselben weiterhin eingeschalteten Bereich und dieselbe gültige Generation einen Wiederholungsversuch aus.

Neun neue JVM-Prüfungen einschließlich blockierter Quelle, wartendem zweitem Bereich, Stop vor dem tatsächlichen Abschluss, veralteter Generation und Zerstörung bestanden. Die Gegenprüfung wiederholte sie erfolgreich und verglich die endgültigen Dateihashes. Der tatsächliche zeitliche Android-Schedulerverlauf bleibt eine eigene Geräteabnahme.

## Beschleunigter 14-Tage-Versuch

Der kanonische Modellversuch simuliert für Wien und Niederösterreich jeweils 14 Wiener Messtage vom 19. Oktober bis 1. November 2026 einschließlich Zeitumstellung: 1.348 Viertelstunden pro Szenario. Offlinezeiten und Nachholen, Duplikate, L3 → L2 → gemessen bei unveränderter Menge, Abbruch und verspätete Antwort, simulierter Zugangsablauf, fehlender Tag und vorsichtige Agentenhinweise sind enthalten. Sechs Testgruppen bestanden. Ergänzend prüft die tatsächliche native NÖ-Historienengine beschleunigte Kalendertage mit verschlüsseltem JVM-Testbestand.

Das sind **keine 14 real abgewarteten Betriebstage**, keine echte OAuth-Erneuerung und kein Hersteller-NÖ-Antwortformat. Der allgemeine Modellversuch weist keine nativen Android-Hintergrundaufrufe nach. Native Speicher-, App- und Transferbelege sind deshalb oben gesondert ausgewiesen.

## Belege und offene Freigaben

Die lokale Auditmappe enthält unter `output/Android-Pilot-0.17.52` unter anderem `js-tests.log`, `ui-neutral-erase-copy-test.txt`, `python-tests-final.log`, `native-jobs-final-tests.log`, `native-jobs-evidence.json`, `native-baseline.log`, `UI-Browser/Ergebnis.json`, `noe-transfer-source-result.json`, `noe-transfer-target-result.json`, `Scope-Probe/Ergebnis.json`, `Gegenpruefung-Scope.md` und `Synthetischer-Pilot-14Tage.json`. Lokale Belegdateien, Wegwerf-Gerätezustände und generierte Binärdateien gehören nicht zum öffentlichen Quellarchiv. Ihre bloße Existenz ersetzt keine Zuordnung zum tatsächlich geprüften Paket.

Der Wiener-Netze-Anwendungsstatus ist nach vorliegender Nutzerrückmeldung weiterhin **INACTIVE**. Zulässige echte Android-Anmeldung und HTTPS-Transport, echter getrennter Zugangsspeicher, reale eigene Historie und Hintergrundabrufe sowie tatsächliche Zugangsfristen und Widerruf sind damit nicht freigegeben. Für Netz NÖ fehlt weiterhin ein eigener belegter zugelassener automatischer Datenweg. Eine Auswahl von Betreiber oder Zählermodell schaltet keinen Echtzugang frei.

Das [vollständige Android-Pilotziel](ANDROID-PILOT.md) bleibt bestehen. Physische Geräte-/Update-/Energiespar-/Netzwerkmitschnittabnahme, berechtigter kleiner Echtpilot und öffentlicher Herausgeber-/Verteilungsweg sind gesonderte Schritte. Dieser Stand bestätigt weder Windows-/iPad-/Linux-Installation von 0.17.52 noch eine allgemeine österreichweite Echtbetriebs- oder Rechtsfreigabe. Cloud bleibt ein getrenntes Vorhaben mit getrennten Datensätzen.
