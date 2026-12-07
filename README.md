# Energie Agent Austria

**Aktueller Korrekturstand 0.17.69:** Der native Android-Sicherungsrundlauf von 0.17.68 brach nach sechs von zehn Prüfgruppen ab: Ein legitimer Android-Systemalias des privaten Speicherordners wurde zu streng abgelehnt. Ein leeres Wiederherstellungsziel blieb dadurch fälschlich gesperrt; es wurde nichts überschrieben, die Testbereinigung ist nachgewiesen. Die Korrektur wurde in 0.17.69 am neuen APK wiederholt: native Basisprüfung 10 Gruppen, Archiv-Rundlauf 10 Gruppen und leere native Oberfläche 4 Gruppen bestanden. Erfundene native Datensätze wurden außerdem nach Prozessende und eigenem Emulatorneustart mit neuer PID und unveränderten Ciphertextprüfsummen wieder geöffnet. Das sind getrennte Emulatornachweise; physische Geräte-, SAF-Bedien- und echte TLS-/Anbieter-/Jobtests bleiben offen. [Prüfung und offene Nachtests](docs/PRUEFUNG-PILOT-0.17.69.md) · [Nächste Schritte](docs/API-PILOT-0.17.69-NAECHSTE-SCHRITTE.md).

Das getrennte Pilotpaket bleibt ohne INTERNET und mit geschlossener Kontoprofil-Policy. PROD LIVE bestätigt noch nicht die persönliche Smart-Meter-Kontoverknüpfung. **Kein gestarteter Echtpilot und keine allgemeine Sicherheitsfreigabe.** Ältere Versionsabschnitte darunter sind historische Nachweise.

**Archivierter Prüfstand 0.17.67:** Nach dem abgeschlossenen statischen Daybreak-Scan von 0.17.64 sind TLS-Annahme und Fehlerbegrenzung gehärtet, unsichere serielle Livewege und der noch nicht abgenommene Windows-Herausgebersignierweg gesperrt. Android-Sicherungsübergaben erhalten eine vorläufige Ressourcenbegrenzung. Die native Wiener-Netze-Vorbereitung bleibt ohne INTERNET-Berechtigung bei Beispieldaten. [Befunde, Maßnahmen und offene Grenzen](docs/PRUEFUNG-DAYBREAK-0.17.66.md). Ein neuer externer Scan und die echte Android-Geräteabnahme dieser abweichenden Ausgabe stehen aus.

**Prüfstand 0.17.67:** Zeitabhängige Überlast-Testannahme durch begrenzte Zustandsprüfung ersetzt, ohne Produktivgrenzen zu ändern. [Nachtrag](docs/PRUEFUNG-QUELLFREIGABE-0.17.67.md).

**Quellfreigabe 0.17.65:** Plattformübergreifende temporäre Testpfade korrigiert, ohne den produktiven Pfadschutz zu ändern. Native Android-Klassen unverändert zu 0.17.64. [Nachtrag und Scan-Zuordnung](docs/PRUEFUNG-QUELLFREIGABE-0.17.65.md).

**Neu in 0.17.11:** [Stromrechnung lokal erkennen](docs/RECHNUNGSFOTO.md): Foto → Zählpunkt und Netzbetreiber prüfen → selbst bestätigen. Android-Testapp und lokale Browser-App; kein automatischer Portalzugang. Die Windows-Beispieldemo bleibt getrennt. Gebündelte OCR-Komponenten haben eigene Drittanbieter-Lizenzen.

**Kostenlose Open-Source-Software für Haushalte in Österreich. Entwicklungsstand 0.17.69 · Alpha · MIT-Lizenz.** Die App wertet vorhandene Viertelstundenwerte aus und gibt auf Wunsch lokale Hinweise. Jede Installation erhält dieselben Programmdateien. Für die Demo erzeugt das Programm erfundene Verbrauchstage.

**Archivierte private Pilot-Vorbereitung 0.17.68:** Eigene App-Kennung, native persönliche Zugangseingabe, begrenzte Token-/HTTPS-Kette, getrennte verschlüsselte Historie und tägliche Jobbausteine sind ergänzt. Die Entwickler-Anwendung wurde als LIVE gemeldet; der individuelle Smart-Meter-Kontozugang ist noch nicht bestätigt. Beide APK-Varianten bleiben ohne INTERNET-Berechtigung; der echte Anschluss ist gesperrt. Die neuen Tests und Geräteabnahmen sind eigene Nachweise und noch keine öffentliche API-Freigabe. [Ablauf und offene Schritte](docs/PILOTPLAN-NACH-API-FREIGABE.md).

**Archivierter Fotosicherungs-Gerätewechsel: 0.17.40-test.** Die verschlüsselte Samsung-Beispielsicherung mit Zählerfoto wurde auf einem getrennten Android-16-Emulator wiederhergestellt, nach Prozessneustart geöffnet und erneut gesichert. Bildbytes und Metadaten blieben erhalten. Ein späterer Sicherungsabbruch bewahrt die eigene Sitzung. Neue Quellstände erhalten eigene Prüfungen; ältere Gerätebelege gelten nur für das dort bezeichnete Paket. [Android-Nachweise](docs/ANDROID.md) · [Gerätewechsel in drei Schritten](docs/GERAETEWECHSEL.md)

## Windows-Demo ausprobieren

Der öffentliche MSI-Download 0.17.1 wurde zurückgezogen. Im lokalen Projekt lässt sich die [Beispielseite](windows/demo/index.html) direkt im Browser öffnen.

Unter **Daueransicht öffnen** erscheint das Haus mit Photovoltaikanlage und Außenspeicher. Weiß zeigt den simulierten Stromverbrauch in Watt, Grün die simulierte Erzeugung in Watt. Lila zeigt den Verbrauch der entsprechenden Viertelstunde des Vortags in kWh. Die Animation lässt sich pausieren. Bild und Simulation sind im Programm enthalten. [Hausgrafik](dist/hausgarten.png)

Die installierte Demo funktioniert offline und benötigt weder ein Konto noch Python. Die Prüfungen der installierten 0.17.2 und der künftige Signierablauf sind gesondert beschrieben. [Gerätetests](docs/UPDATE-PRUEFUNG.md) · [Signierung und Versionierung](docs/VEROEFFENTLICHUNG.md)

## Projekt und Entwicklung

**Im lokalen Entwicklungsstand für Windows und Android** lässt sich der Wiener-Netze-Abruf vom Beispieltag bis zum Diagramm und zu den Hinweisen auf dem Gerät ausprobieren. Der Beispieltag folgt dem gestrigen Datum in Wien. Ein optionaler Zusatzagent lässt sich mit einem separaten Testschlüssel ebenfalls offline ausprobieren. Die Testfassungen benötigen keine persönlichen Schlüssel. [Schritte zum Wiener Pilotbetrieb und zur Österreich-Abdeckung](docs/ROADMAP.md)

Der experimentelle Portalzugang wird mit künstlichen Daten geprüft. Für eine Nutzung mit echten Zugangsdaten steht die Sicherheitsfreigabe aus. [Freigabepunkte und offene Risiken](docs/SICHERHEITSFREIGABE.md)

**Projektziel:** Eine veröffentlichbare App für gängige Smartmeter und Android, iOS/iPadOS, Windows, macOS sowie Linux, flächendeckend in allen neun österreichischen Bundesländern einschließlich lokaler Stromnetzbetreiber. Jeder Nutzer verbindet seinen einen Zähler über den am Anschluss zuständigen Betreiber und kann einen Agenten zur Beratung einschalten. Die Einrichtung soll ohne verpflichtende Handy-Ortung funktionieren. Zähleranbindungen und Plattformen werden modular ergänzt und einzeln geprüft; die heutige Alpha deckt dieses Ziel noch nicht vollständig ab. [Verbindliches Projektziel und Abnahmekriterien](docs/PROJEKTZIEL.md)

Die App erhält eine gemeinsame lokale Basis für Handy, Tablet und Rechner. Oberfläche, Auswertung, Speicherung und Datenquellen sind getrennte Module. Der normale Start benötigt keinen API-Schlüssel und fragt keine Verbrauchsdaten im Internet ab.

**Weiteres Projektziel:** Künftige offizielle Netzbetreiber-APIs, etwa von Wiener Netze, sollen über eigene geprüfte Anschlussmodule hinzukommen. Nach Freigabe und Bestätigung des eigenen Zählpunkts sollen sie Messwerte in dieselbe lokale Historie für Übersicht und optionalen Agenten übernehmen. Verfügbarkeit und Bedingungen hängen vom jeweiligen Betreiber ab; eine vorbereitete Schnittstelle ist noch keine funktionierende Verbindung. [Anforderungen und Abnahme](docs/PROJEKTZIEL.md#weiteres-projektziel-offizielle-netzbetreiber-apis-anschließen)

Die erste [gemeinsame Adaptergrenze](docs/NETZBETREIBER-ADAPTER.md) ist implementiert: feste Quellenbeschreibung, einheitliche Herkunftsprüfung in Speicher und Auswertung sowie Verwerfen verspäteter Antworten nach Freigabewechsel. Neue produktive Anbieter oder Android-Internetabrufe sind damit noch nicht ergänzt.

Die eigene Android-Übersicht bietet die Bereiche **Übersicht**, **Vertrag**, **Agent** und **Daten & Verbindung**. Die Startseite trennt lokale Einrichtung, Beispiel und Gerätewechsel. Rechnungsscan und bestätigte Zählerfotoablage arbeiten lokal; das Beispiel besitzt keinen Zugriff auf die native eigene Fotosammlung.

Die **Android-Testhülle mit gebündelter Oberfläche** arbeitet ohne Python oder laufenden Rechner. Der Android-Versionscode wird zentral aus der Projektversion abgeleitet; der konkrete Paketstand steht bei den Android-Nachweisen. Der native Beispielanschluss besitzt eigene Host-, Browser- und Emulatorbelege; diese ersetzen keine physische Geräte- oder Providerprüfung. Der unabhängige Gegenaudit der archivierten 0.17.2 und die neueren internen Entwicklungsprüfungen bleiben getrennt. Neue Nachweise beziehen sich jeweils nur auf die ausdrücklich genannte Paketprüfsumme. [Testnachweise und Installation](docs/ANDROID.md)

**Eigene Verbrauchswerte kannst du über den angebotenen Link im offiziellen Wiener-Netze-Webportal ansehen. Der Link überträgt keine Daten in diese App.** Die Android-Testversion öffnet dafür den externen Browser und enthält noch keinen automatischen Messwertabruf. In der Browser-/Python-Version gibt es für einen bereits genehmigten Wiener-Netze-API-Zugang einen experimentellen Ablauf: Geprüfte Tageswerte werden in die lokale Historie übernommen und dort ausgewertet. Der normale Portalzugang genügt dafür nicht. Ohne eingerichtete Quelle bleibt die eigene Historie leer; ein klar getrenntes Beispiel ist sofort nutzbar. Ein Abruf mit einem echten Haushaltszugang wurde noch nicht bestätigt.

## Browser-Version lokal starten

Für den eigenen Haushalt gibt es in der lokalen Browser-App einen freiwilligen Passkey-Schutz. Damit lässt sich das auf diesem Gerät gespeicherte Tagesprofil verschlüsseln und wieder öffnen. Die Beispieldaten sind ohne Anmeldung zugänglich. [Passkey einrichten und Grenzen der Alpha](docs/ANMELDUNG.md)

Der getrennte private Windows-Portaltest ist archivierter Entwicklungscode. Sein Direktstarter und der alte Handy-/LAN-Starter wurden entfernt, damit sie nicht mit der lokalen App verwechselt werden. Für den App-Start nur **Start.cmd** verwenden. Für echte Portal-Zugangsdaten steht die Sicherheitsfreigabe aus. [Prüfstand des Portaltests](docs/PRIVATER-PORTALTEST.md)

1. Das vollständige Projekt herunterladen und entpacken.
2. Unter Windows **Start.cmd** doppelklicken. Alternativ im Projektordner `python -B start.py --local --port 8846 --open` ausführen; auf macOS/Linux gegebenenfalls `python3` verwenden. Dafür wird Python 3.11 oder neuer benötigt.
3. Im Browser **Beispiel ausprobieren** oder die eigene Übersicht öffnen. Unter **Daten & Verbindung** den Netzbetreiber auswählen und den Unterstützungsstatus ansehen. In Android erfolgt die Wahl zwischen lokaler Einrichtung, Beispiel und Gerätewechsel bereits auf der Willkommensseite.

Für die lokale Oberfläche sind keine zusätzlichen Python-Pakete und kein JavaScript-Build erforderlich. Python liefert beim Rechnerstart die öffentlichen App-Dateien aus; die lokale Auswertung und Datenhaltung erfolgen im Browser.

Dieser Startweg verwendet die **Browser-App mit PWA-Grundlage**. Wird sie einmal über vertrauenswürdiges HTTPS oder auf dem Rechner über localhost vollständig für die Offline-Nutzung geladen, können die App, Beispiele und bereits lokal vorhandene Daten ohne Serverkontakt verfügbar bleiben. Der Browser kann gespeicherte App-Dateien entfernen; Offline-Verfügbarkeit muss am konkreten Gerät geprüft werden. Die Android-Testhülle bündelt dieselbe Oberfläche und lokale Rechenlogik direkt im APK; sie benötigt diesen Python-Start nicht. Der externe Wiener-Netze-Portalzugang benötigt Internet. [Plattformen und Installation](docs/PLATTFORMEN.md)

## Funktionsumfang der Browser-App

Ab 0.17.10 stehen drei verständliche Aussagen zum gewählten Messtag, zwei vollständigen Wochen und einem lokalen Hinweis im Vordergrund. **Einfach anzeigen** vergrößert die Schrift und macht den Verlauf bei Bedarf zugänglich. Unter **Agent** lässt sich ein Nachtverbrauchsversuch begleiten. Für einen eigenen Versuch müssen sieben vollständige gemessene Vortage vorhanden sein; anschließend werden sieben weitere Tage beobachtet. In den Demos lässt sich der Vergleich mit 14 erfundenen Tagen sofort ausprobieren. [Ablauf, Speicherung und Grenzen](docs/KOMFORT.md)

Der Verbindungsassistent führt durch **Netzbetreiber auswählen → Möglichkeiten prüfen → nächster Schritt**. Die Auswahl enthält Betreiber aus allen neun Bundesländern. Das Bundesland dient freiwillig als Sortierhilfe. Für unbekannte und weitere lokale Betreiber gibt es eigene Optionen. Die Prüfung verwendet den gebündelten App-Funktionsstand und kontaktiert keinen Betreiber. Eine Auswahl verbindet keinen Zähler und verändert kein Haushaltsprofil. Windows- und Android-Demos führen weiterhin zu Beispieldaten. [Modelle und mögliche Datenwege](docs/KOMPATIBILITAET.md) · [Quellen und Umfang der Betreiberliste](docs/BETREIBERVERZEICHNIS.md)

Weitere vereinfachende Funktionen, darunter Rechnungserkennung, QR-Kopplung von Handy und Tablet sowie sichere Wiederherstellung, sind mit Abnahmekriterien als [Projektziele](docs/PROJEKTZIEL.md#bequeme-einrichtung-und-nutzung-in-ganz-österreich) festgehalten.

- Vier Bereiche: **Übersicht**, **Vertrag**, **Agent** und **Daten**. Der letzte Bereich öffnet **Daten & Verbindung**; eigene Daten, Beispiel und externes Portal bleiben getrennt.
- Freiwillige Angaben zu Stromanbieter/Firma, Tarif, Netzbetreiber, Vertragsnummer und Laufzeit; dadurch wird kein Vertrag abgeschlossen oder geändert.
- Gemeinsame Auswertungslogik für tatsächliche Viertelstundenwerte, mit Datenlücken und Wiener Zeitumstellung.
- In der Browser-/Python-Version: bewusste API-Einrichtung und anschließend **Vortag aktualisieren**; letzter Abruf und vorhandener Messtag werden getrennt angezeigt. Kein automatischer Hintergrundabruf. In der Android-Testversion ist dieser Zugang noch nicht verbunden.
- Ein- und ausschaltbare lokale Verbrauchshinweise ohne Übermittlung an einen KI-Dienst. Ein externer Agent ist noch nicht angeschlossen.
- Vergleich mit genau sieben Kalendertagen zuvor, sobald beide Tage vollständig mit bestätigter Messqualität und gleicher Dauer vorliegen. Fehlende Werte werden nicht als null Verbrauch behandelt; das Beispiel verwendet einen getrennten erfundenen Vergleichstag.
- Freiwilliges Speichern auf diesem Gerät; ohne diese Wahl bleiben Angaben nur in der laufenden Ansicht.
- Eigene lokale Daten entfernen; verschlüsselte Sicherung und geführte Wiederherstellung unterstützen den Gerätewechsel. Die jeweiligen Plattform- und Paketnachweise stehen in der [Sicherungsanleitung](docs/SICHERUNG.md).
- Android: gespeicherte **Beispielhistorie** separat sichern und bestätigt wiederherstellen. Höchstens 30 Wiener Kalendertage bleiben erhalten; Lücken werden nicht aufgefüllt. Eine neue Übernahme startet pausiert und enthält weder Zugangsschlüssel noch Hintergrundaufträge. Die Haushaltssicherung mit optionalen Zählerfotos bleibt ein anderer Sicherungstyp.
- Begrenzte lokale Historie mit höchstens 30 Tagen; Bereinigung bei Nutzung und Wiederöffnen.
- Vorbereitete Datenquellen mit sichtbaren Fähigkeiten: Ein externer Link gilt nicht als verbundene Messquelle, ein Beispiel nicht als echter Haushalt.

Es gibt keine automatische Erfassung allein durch das Installieren der App. Die Alpha enthält keinen heimlichen Portalabruf, keine automatische Gerätesteuerung und keine gesicherte Geräteerkennung aus dem Gesamtverbrauch. Aus Summen oder Zählerständen werden keine Viertelstunden erfunden. Eine grobe Schätzung zum eingegebenen Energiepreis ist keine vollständige Stromrechnung.

Die 30-Tage-Frist der Browser-App betrifft Messwerte. Freiwillig gespeicherte Vertragsangaben und Einstellungen bleiben dort bis zur Änderung oder Löschung erhalten. Die Android-Beispielansicht bleibt standardmäßig flüchtig. Erst eine bewusste Auswahl speichert ihre getrennte verschlüsselte Historie; das öffnet kein Haushaltsprofil. Für diese Historie gelten 30 Tage auch für Vergleichswerte. Heruntergeladene Sicherungsdateien löscht der Nutzer getrennt. [Datenschutz](PRIVACY.md)

## Anleitung und Entwicklung

- [Einfacher Ablauf](docs/ANLEITUNG.md)
- [Android gemeinsam einrichten und Gerät wechseln](docs/ANLEITUNG-HILFSPERSON.md)
- [Geplante Module für Online-Konto und Energiegemeinschaft](docs/ONLINE-UND-ENERGIEGEMEINSCHAFT.md)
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

Automatisierte Prüfungen mit künstlichen Daten ersetzen keinen Test auf einem echten Android-Tablet, iPhone oder iPad. Der Android-Buildweg und sein lokaler Testschlüssel sind in [ANDROID.md](docs/ANDROID.md) beschrieben. Eine native iOS-App ist nicht umgesetzt. Die tägliche Android-Beispielaufgabe ist begrenzt implementiert; echter Providerabruf und langfristige Hersteller-/Akkusparprüfungen bleiben offen.

## Freigegebenen API-Zugang erproben

Dieser Abschnitt gilt für die Browser-/Python-Version, nicht für das Android-Testpaket.

Mit einer helfenden Person das laufende Startfenster zuerst mit **Strg+C** beenden und anschließend **Start-API.cmd** öffnen. Alternativ: `python -B start.py --wienernetze --port 8846 --open`. Beide Starts verwenden denselben Ursprung und damit denselben freiwilligen Browserspeicher. Unter **Daten & Verbindung → Für die Einrichtung: experimenteller API-Zugang** wird der Zugang bewusst geöffnet. Client-ID, Client-Secret und API-Key benötigen eine gesonderte Freigabe. Sie werden nicht in der lokalen Historie gespeichert. [Einrichtung und Testgrenzen](docs/WIENER-NETZE-API.md)

Nach dem Neuladen gilt eine gespeicherte Historie nicht als aktiver Lesezugang. Die noch laufende API-Sitzung wird erst beim bewussten Öffnen der Einrichtung geprüft. Bereits gespeicherte Werte bleiben innerhalb ihrer Frist nutzbar. Eine bestätigte Löschung entfernt lokale Daten und beendet eine im aktuellen App-Lauf bekannte API-Sitzung; Teilfehler werden als unvollständige Löschung angezeigt.

## Frühere Hardware-Versuche

Auch die frühere Direktablesung (`--preview` für ihre Beispieloberfläche) und die künstliche Zwei-Geräte-Simulation (`--simulate-bridge --port 8844`) bleiben getrennt verfügbar. Sie sind keine Voraussetzung für die lokale App. [Vorbereitete Lesestation](docs/VORBEREITETE-STATION.md) · [Keller-/Wohnungsbox-Simulation](docs/KELLER-WOHNUNGSBOX.md)

## Lizenz und Unabhängigkeit

Der Projektcode steht unter der [MIT-Lizenz](LICENSE). Nutzung, Änderung und Weitergabe sind unter ihren Bedingungen möglich, auch kommerziell. Das Projekt selbst wird kostenlos bereitgestellt. Die Softwarelizenz ersetzt keine Freigabe und keine Nutzungsbedingungen fremder Datenquellen.

Energie Agent Austria ist ein unabhängiges Projekt. Es besteht keine Verbindung zu Wiener Netze, Wien Energie, Iskraemeco oder HomeWizard. Genannte Produktnamen beschreiben vorgesehene Schnittstellen und bisherige Versuche.
