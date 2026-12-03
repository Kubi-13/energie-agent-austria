# Energie Agent Austria

**Kostenlose Open-Source-Software für Haushalte in Österreich. Version 0.17.1 · Alpha · MIT-Lizenz.** Die App wertet den Stromverbrauch in Viertelstunden aus und gibt auf Wunsch lokale Hinweise. Jede Installation erhält dieselben Programmdateien. Für die Demo erzeugt das Programm einen erfundenen Beispieltag.

## Windows-Demo ausprobieren

1. Lade den [Installer für Windows 11 x64](https://github.com/Kubi-13/energie-agent-austria/releases/download/v0.17.1-alpha.3/Energie-Agent-Austria-0.17.1-Windows-Demo-x64.msi) herunter. Die Alpha hat keine Herausgebersignatur.
2. Öffne die MSI-Datei und wähle **Installieren**.
3. Öffne im Startmenü **Energie Agent Austria Demo**. Der Browser zeigt 96 erfundene Viertelstundenwerte mit insgesamt 7,56 kWh und vier Hinweisen des lokalen Agenten.

Die installierte Demo funktioniert offline und benötigt weder ein Konto noch Python. Sie enthält ausschließlich die Beispielauswertung und keine Verbindung zum Wiener-Netze-Portal. [Release und SHA-256-Prüfsumme](https://github.com/Kubi-13/energie-agent-austria/releases/tag/v0.17.1-alpha.3) · [Installationsanleitung](docs/WINDOWS-INSTALLER.md)

## Projekt und Entwicklung

Der experimentelle Portalzugang wird mit künstlichen Daten geprüft. Für eine Nutzung mit echten Zugangsdaten steht die Sicherheitsfreigabe aus. [Freigabepunkte und offene Risiken](docs/SICHERHEITSFREIGABE.md)

**Projektziel:** Eine veröffentlichbare App für gängige Smartmeter und Android, iOS/iPadOS, Windows, macOS sowie Linux, flächendeckend in allen neun österreichischen Bundesländern einschließlich lokaler Stromnetzbetreiber. Jeder Nutzer verbindet seinen einen Zähler über den am Anschluss zuständigen Betreiber und kann einen Agenten zur Beratung einschalten. Die Einrichtung soll ohne verpflichtende Handy-Ortung funktionieren. Zähleranbindungen und Plattformen werden modular ergänzt und einzeln geprüft; die heutige Alpha deckt dieses Ziel noch nicht vollständig ab. [Verbindliches Projektziel und Abnahmekriterien](docs/PROJEKTZIEL.md)

Die App erhält eine gemeinsame lokale Basis für Handy, Tablet und Rechner. Oberfläche, Auswertung, Speicherung und Datenquellen sind getrennte Module. Der normale Start benötigt keinen API-Schlüssel und fragt keine Verbrauchsdaten im Internet ab.

**Weiteres Projektziel:** Künftige offizielle Netzbetreiber-APIs, etwa von Wiener Netze, sollen über eigene geprüfte Anschlussmodule hinzukommen. Nach Freigabe und Bestätigung des eigenen Zählpunkts sollen sie Messwerte in dieselbe lokale Historie für Übersicht und optionalen Agenten übernehmen. Verfügbarkeit und Bedingungen hängen vom jeweiligen Betreiber ab; eine vorbereitete Schnittstelle ist noch keine funktionierende Verbindung. [Anforderungen und Abnahme](docs/PROJEKTZIEL.md#weiteres-projektziel-offizielle-netzbetreiber-apis-anschließen)

Die erste [gemeinsame Adaptergrenze](docs/NETZBETREIBER-ADAPTER.md) ist implementiert: feste Quellenbeschreibung, einheitliche Herkunftsprüfung in Speicher und Auswertung sowie Verwerfen verspäteter Antworten nach Freigabewechsel. Neue produktive Anbieter oder Android-Internetabrufe sind damit noch nicht ergänzt.

Die Oberfläche ist auf Android-Handys und -Tablets ausgerichtet: dunkle Karten, eine große Verbrauchsanzeige in kWh, ein grünes Tagesdiagramm und vier Bereiche in der unteren Navigation. Die Gestaltung verwendet eigene Symbole und eine eigene Wiener Hausillustration; Logos, Screenshots und Grafikdateien anderer Apps werden nicht übernommen.

Die **Android-Testhülle mit gebündelter Oberfläche** arbeitet ohne Python oder laufenden Rechner. Das aktuelle Paket heißt **`Energie-Agent-Austria-Android-0.17.1-test.apk`**, App-Name **Energie Agent Austria**. Version 0.17.1 vereinheitlicht den Namen einschließlich Android-App-Symbol und verwendet dezente violette Akzente. Der Wochenvergleich aus 0.17.0 wurde im Android-16-Handy-Emulator bei 100 % und im Tablet-Emulator bei 200 % Schriftgröße geprüft. Physische Geräte, TalkBack und echter Messwertabruf bleiben ungeprüft. Dies ist kein Play-Store-Produkt. [Genaue Testnachweise und Installation](docs/ANDROID.md)

**Eigene Verbrauchswerte kannst du über den angebotenen Link im offiziellen Wiener-Netze-Webportal ansehen. Der Link überträgt keine Daten in diese App.** Die Android-Testversion öffnet dafür den externen Browser und enthält noch keinen automatischen Messwertabruf. In der Browser-/Python-Version gibt es für einen bereits genehmigten Wiener-Netze-API-Zugang einen experimentellen Ablauf: Geprüfte Tageswerte werden in die lokale Historie übernommen und dort ausgewertet. Der normale Portalzugang genügt dafür nicht. Ohne eingerichtete Quelle bleibt die eigene Historie leer; ein klar getrenntes Beispiel ist sofort nutzbar. Ein Abruf mit einem echten Haushaltszugang wurde noch nicht bestätigt.

## Browser-Version lokal starten

Der getrennte private Windows-Portaltest ist Entwicklungscode. Für echte Portal-Zugangsdaten steht die Sicherheitsfreigabe aus. [Prüfstand des Portaltests](docs/PRIVATER-PORTALTEST.md)

1. Das vollständige Projekt herunterladen und entpacken.
2. Unter Windows **Start.cmd** doppelklicken. Alternativ im Projektordner `python -B start.py --local --port 8846 --open` ausführen; auf macOS/Linux gegebenenfalls `python3` verwenden. Dafür wird Python 3.11 oder neuer benötigt.
3. **Mit Beispiel ausprobieren** oder **Verbindungsmöglichkeiten prüfen** wählen. Dort den eigenen Netzbetreiber auswählen; bei Wiener Netze wird der externe Portal-Link angeboten.

Für die lokale Oberfläche sind keine zusätzlichen Python-Pakete und kein JavaScript-Build erforderlich. Python liefert beim Rechnerstart die öffentlichen App-Dateien aus; die lokale Auswertung und Datenhaltung erfolgen im Browser.

Dieser Startweg verwendet die **Browser-App mit PWA-Grundlage**. Wird sie einmal über vertrauenswürdiges HTTPS oder auf dem Rechner über localhost vollständig für die Offline-Nutzung geladen, können die App, Beispiele und bereits lokal vorhandene Daten ohne Serverkontakt verfügbar bleiben. Der Browser kann gespeicherte App-Dateien entfernen; Offline-Verfügbarkeit muss am konkreten Gerät geprüft werden. Die Android-Testhülle bündelt dieselbe Oberfläche und lokale Rechenlogik direkt im APK; sie benötigt diesen Python-Start nicht. Der externe Wiener-Netze-Portalzugang benötigt Internet. [Plattformen und Installation](docs/PLATTFORMEN.md)

## Funktionsumfang und Grenzen

Die Verbindungshilfe der Alpha kennt Wiener Netze, Netz Niederösterreich und Energieversorgung Kleinwalsertal. Alle neun Bundesländer können freiwillig als Sortierhilfe gewählt werden. Für andere Betreiber gibt es die Auswahl „Ein anderer Netzbetreiber“. Die Modellwahl dient zur Orientierung. [Modelle und mögliche Datenwege](docs/KOMPATIBILITAET.md) · [Quellen der Betreiberliste](docs/BETREIBERVERZEICHNIS.md)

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
