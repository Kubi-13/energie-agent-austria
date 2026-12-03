# Mitwirken

Für einen ersten Beitrag kannst du die Beispielwohnung öffnen, einen Fehler mit fiktiven Daten nachstellen oder einen unklaren Schritt in der Anleitung verbessern.

## Lokal entwickeln

Du brauchst Python 3.11 oder neuer für die Vorschau und die Station sowie Node.js 24 LTS für die JavaScript-Tests. Starte im Projektordner eine Vorschau mit Beispieldaten.

```sh
python -B start.py --local --port 8846 --open
```

Unter macOS und Linux heißt der Python-Befehl häufig `python3`. Die Browserdateien in `dist/` kannst du direkt bearbeiten und die Seite anschließend neu laden. Ergänze neue öffentlich benötigte App-Dateien in `PUBLIC_FILES` in `start.py`. Änderst du eine Datei der Offline-Oberfläche, aktualisiere auch die Kennung `RELEASE` in `dist/sw.js`. Neue offline benötigte Dateien gehören dort in die Liste `shell`.

## Änderungen prüfen

```sh
node --test
python -B -m unittest discover -s tests
python -B scripts/check_release.py
```

Beide Testsuiten lassen sich ohne angeschlossenen Zähler ausführen. Der HTTPS-Test erzeugt ein temporäres Zertifikat mit OpenSSL und wird übersprungen, wenn das Programm fehlt. Neue öffentliche Dateien nach Prüfung in `release-files.txt` aufnehmen; die Releaseprüfung gleicht diese Liste mit den Git-Dateien ab. Bei einer Änderung am Leser nenne Netzgebiet, Zählermodell und welche Prüfung du durchgeführt hast, etwa mit einem synthetischen Telegramm oder am physischen Anschluss.

## Issue oder Pull Request erstellen

- **Fehler melden.** Nenne Projektversion, Betriebssystem und gegebenenfalls Browser. Beschreibe das erwartete und das beobachtete Verhalten so, dass jemand es mit der Beispielwohnung oder einer kleinen fiktiven Eingabe nachvollziehen kann.
- **Haushaltsdaten schützen.** Verwende in Issues, Screenshots, Protokollen und Testdateien ausschließlich fiktive Haushaltsdaten. Echte Zählpunkte, Rohtelegramme, Lastprofile, Vertragsunterlagen, Verbindungscodes und private Schlüssel gehören weder ins Issue noch in einen Commit.
- **Änderung einreichen.** Fasse einen zusammenhängenden Beitrag in einem Pull Request zusammen. Erkläre, was sich für die Nutzerinnen und Nutzer ändert, und nenne die ausgeführten Tests. Ergänze bei behobenen Fehlern nach Möglichkeit einen passenden Prüffall.

Die Modulübersicht zeigt, wo du eine Änderung ansetzen kannst. [Architektur](docs/ARCHITECTURE.md)
