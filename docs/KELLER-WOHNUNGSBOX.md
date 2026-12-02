# Kellerstation und Wohnungsbox ausprobieren

Diese Erweiterung ist eine **lokale Simulation**. Zwei getrennte Geräte werden im Arbeitsspeicher eines Simulationsservers nachgebildet. Die Zahlen sind künstliche Viertelstundenwerte. Es werden weder ein echter AM550 noch Funkmodule angesprochen; die bestehenden Haushaltsdaten werden nicht als Quelle verwendet.

## Das Modell

```mermaid
flowchart LR
    meter["Künstliche Messwerte"] --> cellar["Virtuelle Kellerstation"]
    cellar -->|"Simulierter Transport"| hub["Virtuelle Wohnungsbox"]
    hub -->|"Lokale Browseranfragen"| tablet["Tablet-Oberfläche"]
```

Die Kellerstation erfasst Werte und behält sie vorübergehend. Die Wohnungsbox speichert empfangene Werte, bestätigt die Übernahme und stellt sie der Anzeige bereit. Im vorgesehenen Datenweg spricht das Tablet nur mit der Wohnungsbox. Die Testoberfläche zeigt zusätzlich den künstlichen Zustand beider Geräte, damit Ausfälle und ausstehende Bestätigungen nachvollziehbar sind. Das Handy ist keine dauerhafte Zwischenstation. Eine Unterbrechung der Übertragung soll die laufende Erfassung nicht automatisch unterbrechen.

## Lokal starten

Unter Windows **Start-Simulation.cmd** doppelklicken. Die Simulation öffnet sich im Browser. Alternativ startet eine helfende Person sie ausdrücklich getrennt vom echten Stationsbetrieb mit:

```text
python -B start.py --simulate-bridge --open --port 8844
```

Danach die angezeigte lokale Adresse öffnen. Auf macOS oder Linux kann der Python-Befehl `python3` heißen. Der Rechner benötigt Python 3.11 oder neuer. Ein gewöhnlicher Vorschau- oder Stationsstart schaltet die Simulations-API nicht ein.

Dieser Start bindet nur an den eigenen Rechner. `127.0.0.1` ist von einem anderen Tablet aus nicht erreichbar. Für einen Test mit zwei wirklichen Geräten muss eine helfende Person vorher die private Netzwerkadresse und vertrauenswürdiges HTTPS vorbereiten. Die Simulation richtet weder WLAN noch Zertifikatsvertrauen ein und verlangt keine Cloud. Keine Zertifikatswarnung umgehen.

## Ohne Einstellungen ausprobieren

1. **Verbindungskarte anzeigen** wählen. Die virtuelle Wohnungsbox erstellt eine kurz gültige Einladung.
2. **Demokarte verwenden** tippen, wenn du alles auf diesem Gerät ausprobieren möchtest. Dafür ist keine Kamera nötig. Alternativ lässt sich über **QR-Code fotografieren** eine Karte von einem anderen Bildschirm einlesen, sofern der Browser die Erkennung unterstützt.
3. **Geräte verbinden** ausdrücklich bestätigen. Danach siehst du den Zustand von Kellerstation, Wohnungsbox und Anzeige.
4. **Nächste Viertelstunde ansehen** erzeugt ein weiteres künstliches Messintervall. Es muss nicht 15 Minuten gewartet werden.

Ein tatsächlich gescannter QR-Code muss zur selben laufenden Simulation gehören. Die Einladung ist 15 Minuten nach Erstellung gültig. Ein fremder Link wird nicht als neue Serveradresse übernommen.

Die Karte ist keine dauerhafte Zugangskarte für eine echte Station. Das Öffnen des Links allein bestätigt die Kopplung noch nicht. Nach einem Neustart des Simulationsservers sind seine Karten und alle simulierten Werte verworfen.

Mit **Verbindung unterbrechen** lässt sich ein ausgefallener Übertragungsweg ausprobieren. Erzeuge danach weitere Viertelstunden: Die Kellerstation sammelt, die Wohnungsbox erhält keine neuen Werte. **Verbindung wiederherstellen** holt noch vorhandene, zulässige Intervalle nach. Wiederholte Übertragungen dürfen dieselbe Viertelstunde nicht doppelt zählen.

Unter **Weitere Situationen ausprobieren** lassen sich die beiden virtuellen Geräte aus- und einschalten sowie die Speicherfrist ändern. Bei ausgeschalteter Kellerstation entstehen keine neuen Messwerte. Fehlende Zeiträume werden nicht als Nullverbrauch ergänzt. Nach abgeschlossener Löschung startet **Simulation neu beginnen** einen neuen künstlichen Durchgang.

## Aufbewahrung und Löschen

Die Simulation verwendet die Auswahl 30, 90 oder 365 Tage, standardmäßig 90 Tage. Die Frist gilt für Messwerte; eine Verlängerung bringt bereits gelöschte Werte nicht zurück. Der Zeitpunkt der Simulation und der tatsächliche Zeitpunkt auf dem Computer sind getrennte Größen. Alte Intervalle werden bei Simulationsaktionen oder Statusabfragen auf eingeschalteten virtuellen Geräten entfernt; ein ausgeschaltetes Gerät holt dies beim simulierten Einschalten nach. Eine geänderte Frist erreicht eine getrennte Kellerstation erst bei der nächsten Verbindung und bleibt bis zu ihrer Bestätigung als ausstehend erkennbar.

**Simulationsdaten löschen …** behandelt Kellerstation und Wohnungsbox als getrennte Speicher. Bestätige erst **Ich möchte die Simulationsdaten auf beiden Geräten löschen.** und dann **Auf beiden Geräten löschen**. Die kurze Bestätigung verfällt nach 120 Sekunden; danach muss der Vorgang neu vorbereitet werden.

Ist die Kellerstation bei einem Löschauftrag nicht erreichbar, zeigt die App **Löschung wartet auf Kellerstation**. Sie bestätigt noch keine vollständige Löschung. Eine unerreichbare Kellerstation kann bis zum nächsten Kontakt weiter sammeln. Erst wenn beide virtuellen Geräte die Löschung verarbeitet und bestätigt haben, erscheint **Simulationsdaten auf beiden Geräten gelöscht**. Bei einem Neustart des Servers endet die gesamte Sitzung ohnehin, weil nichts dauerhaft gespeichert wird.

## Grenzen der Simulation

- Kein realer Zählerschlüssel, keine echte Zählpunktzuordnung und keine echten Vertragsdaten.
- Keine Verbindung zu einem Funkchip, kein Reichweitentest und kein nachgewiesener Empfang durch Kellerdecken.
- Kein Nachweis für Funkverschlüsselung oder sichere Gerätehardware. Die simulierte Paarung ersetzt keine gegenseitige kryptografische Geräteauthentifizierung.
- Keine dauerhafte Speicherung. Die Simulation zeigt das Verhalten getrennter Puffer, nicht deren Widerstand gegen Stromausfall oder beschädigte Datenträger.
- Die Simulationsbedienung ist ein gemeinsamer Testzustand des gestarteten Servers. Wer diese lokale Testoberfläche erreicht, darf mit den künstlichen Daten experimentieren. Sie ist keine Benutzerverwaltung für echte Haushalte.

## Modulgrenzen und Teststeuerung

| Modul | Aufgabe |
| --- | --- |
| `bridge.py` / `DeviceStore` | Je ein eigener Puffer für Kellerstation und Wohnungsbox; keine echten Zählerdaten und keine Dateien. |
| `bridge.py` / `BridgeMessage`, `Acknowledgement` | Versionierte Nachrichten und passende Bestätigungen für Intervalle, Friständerungen und Löschung. Dies sind Modellobjekte, keine kryptografischen Nachweise. |
| `bridge.py` / `SimulatedTransport` | Prüft mit `can_exchange` die simulierte Erreichbarkeit und übergibt mit `exchange` eine Nachricht an den virtuellen Empfänger. Kein Funkprotokoll. |
| `bridge.py` / `BridgeSimulation` | Orchestriert virtuelle Zeit, Karten, Kopplung, Nachholung, Speicherfrist und Löschbestätigungen. |
| `start.py` | Aktiviert den Modus ausschließlich per `--simulate-bridge` und stellt die lokale API bereit. |
| `dist/bridge.html`, `dist/modules/bridge-client.js`, `dist/modules/bridge-view.js` | Getrennte Testoberfläche, eingeschränkter Client für denselben Ursprung und zugängliche Bedienung. |

`GET /api/bridge/status` liest den künstlichen Zustand. `POST /api/bridge/action` nimmt nur bekannte Aktionen mit streng geprüften Feldern entgegen. Die API ist im gewöhnlichen Stationsbetrieb nicht aktiv. Die Oberfläche verändert den eigenen Haushalt nicht über `/api/reader/*`.

Zeitfortschritte erzeugen höchstens 96 Viertelstunden je Aktion. Die simulierte Zeit wird ausdrücklich weitergeschaltet; es läuft kein beschleunigter Dauerbetrieb im Hintergrund. Nachholung übernimmt Datensätze anhand ihrer Identität einmalig. Nur eine passende Bestätigung schließt eine Übertragung ab; bei einer fehlenden Löschbestätigung bleibt der Auftrag offen. Wiederholte Nachrichten dürfen weder Werte doppelt zählen noch einen falschen Löschabschluss vortäuschen. Die Modellgrenzen dienen den Tests und sind kein Nachweis für ein störsicheres Übertragungsprotokoll.

## Anschluss späterer Hardware

Die Trennung bleibt bestehen: Messquelle, Kellerpuffer, Transport, Wohnungsbox und Anzeige haben eigene Aufgaben. Ein späterer Transportadapter soll kompakte Messdatensätze und Bestätigungen übertragen. Seine Implementierung darf keine frei übergebenen Netzwerkadressen oder Befehle aus einem QR-Code ausführen.

Vor echtem Betrieb sind insbesondere erforderlich:

- Individuelle Geräteidentitäten und Schlüssel pro Set, gegenseitige Geräteprüfung sowie authentifizierte Verschlüsselung mit einer geprüften Bibliothek.
- Schutz gegen wiederholte oder veränderte Nachrichten, auch nach Neustarts; Nachrichtenidentitäten und Zähler müssen dafür dauerhaft und zuverlässig verwaltet werden.
- Begrenzte, ausdrücklich bestätigte Kopplung mit Widerruf, sicherer Schlüsselwechsel und signierte Geräteupdates.
- Durchgesetzte Speicherfristen auf beiden Geräten, bestätigte Löschung beider Speicher und eine verständliche Anzeige für noch ausstehende Bestätigungen.
- Nachweis der realen Stromversorgung, Empfangsqualität, Funkparameter, sicheren HTTPS-Verbindung und Wiederherstellung nach Strom- oder Verbindungsverlust.

Ein QR-Code vermittelt die Zuordnung und die Einladung. Er ersetzt weder den physikalischen Übertragungsweg noch die Prüfung, ob eine konkrete Funkverbindung am Standort funktioniert.

[Bedienungsanleitung](ANLEITUNG.md) · [Architektur](ARCHITECTURE.md) · [Datenschutzkonzept](DATENSCHUTZ-KONZEPT.md)
