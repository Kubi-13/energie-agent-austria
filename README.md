# Energie Agent Austria

**Kostenlose, quelloffene Verbrauchs-App für den eigenen Haushalt. Version 0.17.0 · Alpha.**

Die App erhält eine gemeinsame lokale Basis für Handy, Tablet und Rechner. Oberfläche, Auswertung, Speicherung und Datenquellen sind getrennte Module. Der normale Start benötigt keinen API-Schlüssel und fragt keine Verbrauchsdaten im Internet ab.

Die Oberfläche ist auf Android-Handys und -Tablets ausgerichtet: dunkle Karten, eine große Verbrauchsanzeige in kWh, ein grünes Tagesdiagramm und vier Bereiche in der unteren Navigation. Die Gestaltung verwendet eigene Symbole und eine eigene Wiener Hausillustration; Logos, Screenshots und Grafikdateien anderer Apps werden nicht übernommen.

Die **Android-Testhülle mit gebündelter Oberfläche** arbeitet ohne Python oder laufenden Rechner. Das aktuelle Paket heißt **`Last-Manager-Android-0.17.0-test.apk`**, App-Name **Last Manager (Test)**. Version 0.17 ergänzt den lokalen Vergleich mit demselben Wochentag der Vorwoche. Dieser Vergleich wurde im Android-16-Handy-Emulator bei 100 % und im Tablet-Emulator bei 200 % Schriftgröße geprüft. Physische Geräte, TalkBack und echter Messwertabruf bleiben ungeprüft. Dies ist kein Play-Store-Produkt. [Genaue Testnachweise und Installation](docs/ANDROID.md)

**Eigene Verbrauchswerte kannst du über den angebotenen Link im offiziellen Wiener-Netze-Webportal ansehen. Der Link überträgt keine Daten in diese App.** Die Android-Testversion öffnet dafür den externen Browser und enthält noch keinen automatischen Messwertabruf. In der Browser-/Python-Version gibt es für einen bereits genehmigten Wiener-Netze-API-Zugang einen experimentellen Ablauf: Geprüfte Tageswerte werden in die lokale Historie übernommen und dort ausgewertet. Der normale Portalzugang genügt dafür nicht. Ohne eingerichtete Quelle bleibt die eigene Historie leer; ein klar getrenntes Beispiel ist sofort nutzbar. Ein Abruf mit einem echten Haushaltszugang wurde noch nicht bestätigt.

## Browser-Version lokal starten

1. Das vollständige Projekt herunterladen und entpacken.
2. Unter Windows **Start.cmd** doppelklicken. Alternativ im Projektordner `python -B start.py --local --port 8846 --open` ausführen; auf macOS/Linux gegebenenfalls `python3` verwenden. Dafür wird Python 3.11 oder neuer benötigt.
3. **Mit Beispiel ausprobieren** oder **Mein Wiener-Netze-Webportal öffnen** wählen.

Für die lokale Oberfläche sind keine zusätzlichen Python-Pakete und kein JavaScript-Build erforderlich. Python liefert beim Rechnerstart die öffentlichen App-Dateien aus; die lokale Auswertung und Datenhaltung erfolgen im Browser.

Dieser Startweg verwendet die **Browser-App mit PWA-Grundlage**. Wird sie einmal über vertrauenswürdiges HTTPS oder auf dem Rechner über localhost vollständig für die Offline-Nutzung geladen, können die App, Beispiele und bereits lokal vorhandene Daten ohne Serverkontakt verfügbar bleiben. Der Browser kann gespeicherte App-Dateien entfernen; Offline-Verfügbarkeit muss am konkreten Gerät geprüft werden. Die Android-Testhülle bündelt dieselbe Oberfläche und lokale Rechenlogik direkt im APK; sie benötigt diesen Python-Start nicht. Der externe Wiener-Netze-Portalzugang benötigt Internet. [Plattformen und Installation](docs/PLATTFORMEN.md)

## Funktionsumfang und Grenzen

- Vier Bereiche: **Übersicht**, **Vertrag**, **Agent** und **Daten**. Der letzte Bereich öffnet **Daten & Verbindung**; eigene Daten, Beispiel und externes Portal bleiben getrennt.
- Freiwillige Angaben zu Stromanbieter/Firma, Tarif, Netzbetreiber, Vertragsnummer und Laufzeit; dadurch wird kein Vertrag abgeschlossen oder geändert.
- Gemeinsame Auswertungslogik für tatsächliche Viertelstundenwerte, mit Datenlücken und Wiener Zeitumstellung.
- In der Browser-/Python-Version: bewusste API-Einrichtung und anschließend **Vortag aktualisieren**; letzter Abruf und vorhandener Messtag werden getrennt angezeigt. Kein automatischer Hintergrundabruf. In der Android-Testversion ist dieser Zugang noch nicht verbunden.
- Ein- und ausschaltbare lokale Verbrauchshinweise ohne Übermittlung an einen KI-Dienst. Ein externer Agent ist noch nicht angeschlossen.
- Vergleich mit genau sieben Kalendertagen zuvor, sobald beide Tage vollständig mit bestätigter Messqualität und gleicher Dauer vorliegen. Fehlende Werte werden nicht als null Verbrauch behandelt; das Beispiel verwendet einen getrennten erfundenen Vergleichstag.
- Freiwilliges Speichern auf diesem Gerät; ohne diese Wahl bleiben Angaben nur in der laufenden Ansicht.
- Eigene lokale Daten entfernen; JSON-Export gibt es derzeit nur in der Browser-Version. Eine Wiederherstellungsoberfläche und nativer Android-Dateiexport sind noch nicht vorhanden.
- Begrenzte lokale Historie mit höchstens 30 Tagen; Bereinigung bei Nutzung und Wiederöffnen.
- Vorbereitete Datenquellen mit sichtbaren Fähigkeiten: Ein externer Link gilt nicht als verbundene Messquelle, ein Beispiel nicht als echter Haushalt.

Es gibt keine automatische Erfassung allein durch das Installieren der App. Die Alpha enthält keinen heimlichen Portalabruf, keine automatische Gerätesteuerung und keine gesicherte Geräteerkennung aus dem Gesamtverbrauch. Aus Summen oder Zählerständen werden keine Viertelstunden erfunden. Eine grobe Schätzung zum eingegebenen Energiepreis ist keine vollständige Stromrechnung.

Die 30-Tage-Frist betrifft Messwerte. Freiwillig gespeicherte Vertragsangaben und Einstellungen bleiben bis zur eigenen Änderung beziehungsweise Löschung erhalten. Der Browserspeicher ist nicht zusätzlich verschlüsselt und auf ein App-Fenster je Speicherbereich begrenzt; weitere Fenster und Browser ohne die benötigte Sperrfunktion arbeiten nur im Arbeitsspeicher. Die Android-Testhülle verwendet bei freiwilliger Speicherung eine verschlüsselte Datei im privaten App-Speicher mit Schlüssel im Android Keystore. Handy, Tablet, Browser und APK teilen ihre Daten nicht automatisch. Es gibt keinen Browserdaten-Import oder Cloud-Backup in der Android-Testversion. Diese technischen Maßnahmen sind kein pauschales DSGVO-Konformitätsversprechen. [Datenschutz](PRIVACY.md)

## Anleitung und Entwicklung

- [Einfacher Ablauf](docs/ANLEITUNG.md)
- [Android-Testpaket selbst bauen und prüfen](docs/ANDROID.md)
- [Isolierte Android-Simulation unter Windows 11](docs/ANDROID-SIMULATION.md)
- [Plattformen, Offline-Nutzung und Installation](docs/PLATTFORMEN.md)
- [Architektur](docs/ARCHITECTURE.md) und [nächste Schritte](docs/ROADMAP.md)
- [Datenschutzkonzept](docs/DATENSCHUTZ-KONZEPT.md) und [Sicherheit melden](SECURITY.md)
- [Mitentwickeln](CONTRIBUTING.md), [Änderungen](CHANGELOG.md) und [GitHub-Veröffentlichung](docs/VEROEFFENTLICHUNG.md)

Zum Entwickeln zusätzlich **Node.js 24 LTS** verwenden:

```text
node --test
python -B -m unittest discover -s tests
python -B scripts/check_release.py
python -B scripts/build_release.py
```

Automatisierte Prüfungen mit künstlichen Daten ersetzen keinen Test auf einem echten Android-Tablet, iPhone oder iPad. Der Android-Buildweg und sein lokaler Testschlüssel sind in [ANDROID.md](docs/ANDROID.md) beschrieben. Eine native iOS-App und zuverlässige Hintergrundarbeit sind nicht umgesetzt.

## Freigegebenen API-Zugang erproben

Dieser Abschnitt gilt für die Browser-/Python-Version, nicht für das Android-Testpaket.

Mit einer helfenden Person das laufende Startfenster zuerst mit **Strg+C** beenden und anschließend **Start-API.cmd** öffnen. Alternativ: `python -B start.py --wienernetze --port 8846 --open`. Beide Starts verwenden denselben Ursprung und damit denselben freiwilligen Browserspeicher. Unter **Daten & Verbindung → Für die Einrichtung: experimenteller API-Zugang** wird der Zugang bewusst geöffnet. Client-ID, Client-Secret und API-Key benötigen eine gesonderte Freigabe. Sie werden nicht in der lokalen Historie gespeichert. [Einrichtung und Testgrenzen](docs/WIENER-NETZE-API.md)

Nach dem Neuladen gilt eine gespeicherte Historie nicht als aktiver Lesezugang. Die noch laufende API-Sitzung wird erst beim bewussten Öffnen der Einrichtung geprüft. Bereits gespeicherte Werte bleiben innerhalb ihrer Frist nutzbar. Eine bestätigte Löschung entfernt lokale Daten und beendet eine im aktuellen App-Lauf bekannte API-Sitzung; Teilfehler werden als unvollständige Löschung angezeigt.

## Frühere Hardware-Versuche

Auch die frühere Direktablesung (`--preview` für ihre Beispieloberfläche) und die künstliche Zwei-Geräte-Simulation (`--simulate-bridge --port 8844`) bleiben getrennt verfügbar. Sie sind keine Voraussetzung für die lokale App. [Vorbereitete Lesestation](docs/VORBEREITETE-STATION.md) · [Keller-/Wohnungsbox-Simulation](docs/KELLER-WOHNUNGSBOX.md)

## Lizenz und Unabhängigkeit

Der Projektcode steht unter der [MIT-Lizenz](LICENSE). Nutzung, Änderung und Weitergabe sind unter ihren Bedingungen möglich, auch kommerziell. Das Projekt selbst wird kostenlos bereitgestellt. Die Softwarelizenz ersetzt keine Freigabe und keine Nutzungsbedingungen fremder Datenquellen.

Energie Agent Austria ist ein unabhängiges Projekt. Es besteht keine Verbindung zu Wiener Netze, Wien Energie, Iskraemeco oder HomeWizard. Genannte Produktnamen beschreiben vorgesehene Schnittstellen und bisherige Versuche.
