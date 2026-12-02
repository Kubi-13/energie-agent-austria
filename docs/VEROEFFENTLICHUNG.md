# Erste Veröffentlichung auf GitHub

Die lokale Vorbereitung verwendet Version **0.17.0**. Die erste Veröffentlichung soll als **Pre-release / Alpha** erscheinen: quelloffener privater Prototyp mit Android-Testpaket und gesonderter Browser-/Python-Version. Dieses Dokument erzeugt kein Repository und veröffentlicht keine Daten.

## Vorbereitet

- MIT-Lizenz, deutsche Projektübersicht, Bedienungsanleitung und Architektur.
- Hinweise zu Datenschutz, Sicherheitsmeldungen und Beiträgen.
- Workflow für automatische Python- und JavaScript-Prüfungen auf drei Betriebssystemen. Eine konfigurierte Testmatrix ist noch kein erfolgreicher GitHub-CI-Lauf.
- Auf vollständige Commit-IDs festgelegte GitHub Actions mit Leserechten.
- Eine explizite öffentliche Dateiliste in `release-files.txt`.
- Erstellung eines Quellcode-ZIP mit SHA-256-Prüfsumme.
- Vier Bereiche: Übersicht, Vertrag, schaltbarer lokaler Energie-Agent sowie Daten & Verbindung. Das offizielle Portal öffnet getrennt; sein Link erteilt der App keine Leseberechtigung.
- Eigenständig startendes **Android-Test-APK** mit gebündelter Oberfläche, ohne Python-Rechner. Es besitzt keine Internetberechtigung und keinen direkten Wiener-Netze-Messwertabruf. Das Portal öffnet nach Antippen im externen Browser. [Android-Umfang und Nachweise](ANDROID.md)
- Getrenntes Beispieldiagramm und lokaler Vorwochenvergleich: vollständige, bestätigte Tageswerte gleicher Dauer und desselben Haushalts sind erforderlich. Der künstliche Vergleichstag bleibt vom eigenen Datenbestand getrennt; ein externer Agent ist nicht verbunden.
- Freiwilliger lokaler Speicher, 30-Tage-Bereinigung der Messwerte und bestätigte Löschung. Android verwendet eine verschlüsselte Profildatei mit Android-Keystore-Schlüssel. Der separate Browserspeicher ist nicht zusätzlich verschlüsselt. Vertragsangaben und Einstellungen bleiben bis zur eigenen Änderung beziehungsweise Löschung.
- Browser-/PWA-Version mit öffentlicher Offline-App-Hülle ohne persönliche API-Antworten im Cache. **Start.cmd** startet diesen lokalen Modus, **Start-API.cmd** bewusst das experimentelle Python-API-Backend am selben Ursprung. Ein gesondert genehmigter Zugang kann geprüfte Tageswerte in die Browserhistorie übernehmen; ein echter Anbieterabruf ist nicht bestätigt.
- Die Browserübersicht fragt beim Öffnen keine API-Sitzung ab und aktualisiert Messwerte auf Anforderung. Lokale Daten und eine im aktuellen App-Lauf bekannte API-Sitzung werden gemeinsam zum Löschen angeboten; Teilfehler werden nicht als vollständiger Erfolg bestätigt. JSON-Export gibt es nur in der Browser-Version.
- [Datenschutzkonzept](DATENSCHUTZ-KONZEPT.md) mit umgesetzten Maßnahmen und offenen Aufgaben für einen betreuten Betrieb; kein pauschales Konformitätsversprechen.

Frühere Direktablesungs-, Lesestations- und Keller-/Wohnungsbox-Versuche bleiben als getrennte historische Betriebsarten im Quellpaket. Linux-Dienstvorlage, QR-Kopplung und Stationsgeräteverwaltung gehören zu diesen Versuchen, nicht zum heutigen Android- oder Browser-Standardstart. Sie sind keine Voraussetzung für die lokale App und kein belegter Feldbetrieb am AM550.

Das Quellpaket enthält ausschließlich Dateien aus der Freigabeliste. Einstellungen, Zugangsdaten, Zählerschlüssel, Zertifikate, Datenbanken, `*.cred`-Dateien, private QR-Kopplungskarten, echte Verträge und lokale Browserprofile gehören nicht hinein. Auch Android-Testsignierschlüssel, APK-Dateien, SDK, Emulatorabbilder und Laufzeitprotokolle werden nicht in das Quellarchiv aufgenommen. Die zusätzliche Mustersuche erkennt einige gebräuchliche Geheimnisformate, aber nicht jede Art privater Daten. Neue Dateien vor dem Hinzufügen zur Liste prüfen.

## Vor dem ersten öffentlichen Push

1. GitHub-Konto oder Organisation und Repositoryname festlegen. Vorschlag: `energie-agent-austria`.
2. Lizenz, Copyrightzeile und die enthaltenen eigenen Beiträge prüfen. Fremden Code nur mit nachvollziehbaren Rechten und Hinweisen ergänzen.
3. `git diff --cached --stat` und die vorgemerkten Dateien ansehen. Commit-Autor und E-Mail-Adresse bewusst wählen; sie werden in der öffentlichen Historie sichtbar.
4. Die untenstehenden Prüfungen ausführen. Echte Verträge, Fotos und Testprotokolle nicht in Issues oder Commits hochladen.
5. Ein leeres GitHub-Repository anlegen, den geprüften lokalen Stand committen und dieses Repository als `origin` hinterlegen. Keine weiteren Haushaltsordner hochladen.
6. Die GitHub-Testmatrix vollständig laufen lassen und Fehler vor dem Release beheben. Der lokale Windows-Testlauf bestätigt keine Linux-/macOS-Ausführung.
7. **Private vulnerability reporting** aktivieren und den vertraulichen Meldeweg in `SECURITY.md` kontrollieren. GitHub stellt diese Einstellung am Repository bereit; eine Markdown-Datei aktiviert sie nicht. [GitHub-Anleitung](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)
8. Den Hauptzweig nach Möglichkeit mit erforderlichen Tests und einer Review-Regel schützen. Das benötigt Repositoryeinstellungen; die Workflowdatei allein richtet diesen Schutz nicht ein.

Ein öffentlicher Quellcode-Alpha-Release ist vor dem Feldtest möglich, wenn die Einschränkungen sichtbar bleiben. Das Android-Testpaket ist vorhanden und wurde in isolierten Android-16-Handy- und -Tablet-Emulatoren installiert. Das ist keine Abnahme auf physischen Geräten, mit TalkBack oder für verlässlichen Alltagsbetrieb. Der Wochenvergleich wurde mit künstlichen Werten geprüft; daraus folgt keine echte Wiener-Netze-Anbindung.

Für echte Vortagswerte fehlen weiterhin ein genehmigter Testzugang, offizielle Schnittstellenunterlagen, die Bestätigung der Anmelde- und Nutzungsbedingungen sowie der durchgängige Test tatsächlicher Antworten. Ein normaler Portalzugang genügt dafür nicht. Die native Android-Anbindung ist noch zu implementieren; sie wird durch Eintragen von Zugangsdaten nicht automatisch verfügbar. Die vorhandene API-Integration gilt ausschließlich für die experimentelle Browser-/Python-Version. [API-Voraussetzungen](WIENER-NETZE-API.md)

Vor einem betreuten Marktangebot müssen Verantwortliche und Kontakt, konkrete Rechtsgrundlagen, Speicherfristen, Widerruf und Löschung einschließlich eigener Sicherungen sowie der Umgang mit Betroffenenanfragen feststehen. Support und Fernwartung wären eigene Datenverarbeitungen. Die vorhandenen lokalen Fristen und Löschfunktionen entfernen keine Anbieterbestände, heruntergeladenen Sicherungen oder Daten anderer Geräte. Die MIT-Lizenz bestätigt keine DSGVO-Konformität. Für die historischen Stationsversuche gelten zusätzliche eigene Feldtest- und Löschgrenzen.

## Paket erstellen und prüfen

```text
node --test
python -B -m unittest discover -s tests
python -B scripts/check_release.py
python -B scripts/build_release.py
```

Die Ausgabe liegt unter `artifacts/Energie-Agent-Austria-0.17.0.zip` mit zugehöriger `.zip.sha256`-Datei. Ein bereits vorhandenes, abweichendes Paket wird nicht überschrieben; dafür einen neuen Ausgabeordner mit `--output-dir` wählen. Nach jeder Änderung am freizugebenden Quellstand muss das Archiv neu erzeugt und geprüft werden. Archivpfade, Zeitstempel und Textzeilenenden werden vereinheitlicht. Bei gleicher Python-/Kompressionsumgebung liefern identische Dateien identische ZIP-Bytes. Die Prüfsumme erkennt eine veränderte Datei; sie ist keine Herausgebersignatur.

Im entpackten Archiv `python -B scripts/check_release.py` wiederholen und **Start.cmd** für die lokale Browserübersicht starten. Für den API-Start das bisherige Startfenster beenden und **Start-API.cmd** verwenden; ohne genehmigten echten Zugang bleibt der durchgängige Test synthetisch. Anschließend den tatsächlich geprüften Commit als `v0.17.0` markieren und auf GitHub ein **Pre-release** mit Quell-ZIP und Prüfsumme erstellen.

Das Android-Testpaket wird separat nach [ANDROID.md](ANDROID.md) gebaut. Bei seiner Veröffentlichung zusätzlich **`Last-Manager-Android-0.17.0-test.apk`** und dessen `.apk.sha256` bereitstellen, ausdrücklich als **Test-APK / Alpha**. Der Build prüft Paketumfang, Ausrichtung und lokale Testsignatur; diese Signatur ist kein Play-Store-Veröffentlichungsschlüssel. Den privaten Testschlüssel weder hochladen noch dem Quellarchiv beilegen. Ein anderes lokal erzeugtes Schlüsselpaar ermöglicht kein signaturgleiches Update einer vorhandenen Installation.

GitHub Pages stellt kein API-Backend und keine lokale Zählerverbindung bereit und wird nicht automatisch aktiviert. Die erste Browser-Auslieferung benötigt einen lokalen Dateiserver oder eine vertrauenswürdige HTTPS-Adresse. Das Android-Testpaket bündelt seine Oberfläche und benötigt diesen Server nicht; einen eigenen Internet-Messwertabruf erhält es dadurch nicht.

Die belegten Nachweise im Release-Text versionsgenau angeben: **182 JavaScript-Tests** und der neue Beispielvergleich auf beiden Emulatorprofilen gehören zu 0.17. Am **3. Dezember 2026** bestanden für den unveränderten Stand zusätzlich **138 Python-Tests bei drei übersprungenen Tests** sowie **elf native Instrumentierungsprüfungen** auf der bestätigten installierten 0.17-App im Handy-Emulator; Testdatenbereinigung und Entfernung des Zusatzpakets wurden bestätigt. Die breiteren Layout-/Rotationsprüfungen stammen aus 0.16, die sichtbare Speicher-/Löschbedienung aus 0.15; diese UI-Prüfungen wurden dabei nicht wiederholt. Die Details stehen in [ANDROID.md](ANDROID.md) und der [Sicherheitsprüfung](SECURITY-REVIEW.md).

## Entwurf für den Release-Text

> Energie Agent Austria 0.17.0 ist ein kostenloser Open-Source-Prototyp für die private Verbrauchsübersicht, zunächst für Wien. Das eigenständig startende Android-Testpaket bietet Übersicht, Vertragsdaten, einen schaltbaren lokalen Agenten und Datenverwaltung. Neu ist der Vergleich mit demselben Wochentag der Vorwoche, nur bei vollständigen, bestätigten Tageswerten gleicher Dauer. Das getrennte Beispiel und dieser Vergleich funktionieren ohne Zugang; freiwillige Android-Speicherung ist verschlüsselt. Das APK enthält noch keinen Wiener-Netze-Abruf. Der Portal-Link überträgt keine Messwerte. Eine gesonderte Browser-/Python-Version bereitet den genehmigten API-Zugang vor; ein echter Haushaltsabruf wurde noch nicht bestätigt. 182 JavaScript-Tests bestanden, Installation und Beispielvergleich wurden in isolierten Android-16-Handy- und -Tablet-Emulatoren geprüft. Physische Geräte und TalkBack bleiben ungeprüft. Ein externer KI-Dienst ist nicht verbunden. Dies ist eine Alpha, kein Play-Store-Produkt und keine DSGVO-Zertifizierung.

Bei der Veröffentlichung die tatsächlichen CI-Ergebnisse und gegebenenfalls bekannte Fehler ergänzen. Keine bestandenen Prüfungen oder unterstützten Geräte behaupten, die noch nicht überprüft wurden.
