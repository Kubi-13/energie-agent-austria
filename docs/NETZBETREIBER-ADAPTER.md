# Gemeinsame Grenze für Netzbetreiber-Adapter

Diese interne App-Schnittstelle bereitet das [API-Projektziel](PROJEKTZIEL.md#weiteres-projektziel-offizielle-netzbetreiber-apis-anschließen) vor. Sie beschreibt keine offizielle Betreiber-API und schaltet keine neue Verbindung frei. Vorhandene Testwege sind `wienernetze.experimentalapi` in der Browser-/Python-Version und `wienernetze.privateportal` im privaten Windows-Test. Bei beiden ist der Abruf mit einem echten Haushalt nicht bestätigt.

## Feste Quellenbeschreibung

`dist/modules/source-registry.js` führt die zugelassenen Quellen im App-Code. `EnergySourceRegistry.providerDefinition(sourceId)` liefert ausschließlich eine bekannte Anbieterdefinition; Beispiel, lokale Historie, Portal-Link und unbekannte Kennungen werden dort abgewiesen. Es gibt keine Benutzerfunktion zum Registrieren fremder URLs oder Skripte. Das öffentliche Firmenverzeichnis erteilt keine Leseberechtigung.

Die eingefrorenen `providerMeta`-Angaben trennen Betreiberkennung, interne Adaptervertragsversion, gegebenenfalls bekannte offizielle API-Version, Messwertmodell, Auflösung, Lieferverzögerung, unterstützte Laufzeitumgebungen und Prüfstatus. `providerApiVersion: null` bedeutet, dass diese Version nicht bestätigt ist. `testStatus: "synthetic"` bezeichnet Prüfungen mit künstlichen Antworten. Beide Angaben dürfen nicht als offizielle Freigabe dargestellt werden.

Der bisherige Vertrag heißt `electricity-import-day.v1`: Strombezug in kWh, Viertelstundenwerte und kalendarische Tagesgrenzen in `Europe/Vienna`. Tage können wegen der Zeitumstellung 92, 96 oder 100 Intervalle enthalten. Unvollständige Tage behalten ihre Lücken und Qualitätsangaben; fehlende Werte werden nicht zu null. Einspeisung, andere Auflösungen und beliebige Zeitzonen sind dadurch noch nicht unterstützt.

## Leseadapter einbinden

`EnergySourceRegistry.create(adapters, {runtime})` nimmt nur Adapter für feste Quellen an. Die Laufzeitumgebungen heißen `browser`, `android`, `windows-demo` und `windows-private`. Der Browser ist die Vorgabe. Die Registry akzeptiert `wienernetze.experimentalapi` ausschließlich im Browser und `wienernetze.privateportal` ausschließlich im privaten Windows-Test.

Die öffentlichen Plattformen erproben den Ablauf im lokalen Entwicklungsstand mit `EnergyWienerNetzeDemo.create({runtime}).readYesterday()`. Ihr Leseadapter arbeitet unter der Quellenkennung `example`. Der Vortag in Wiener Zeit und der Vergleichstag der Vorwoche durchlaufen die gemeinsame Tagesprüfung und erreichen den lokalen Agenten ausdrücklich als Beispiel. Eine freiwillige zweite Aktion ruft über `EnergyAgentPort.createExternal` einen simulierten Zusatzagenten im Arbeitsspeicher auf. Dafür gibt es einen eigenen öffentlichen Testschlüssel. Die regulären Autorisierungswege für Betreiber und KI-Dienst müssen jeweils mit dem konkreten Anbieter umgesetzt werden.

Ein Anbieteradapter bietet genau diese drei Funktionen:

| Funktion | Ergebnis und Verantwortung |
| --- | --- |
| `isAuthorized()` | `true` nur bei aktuell gültiger lokaler Lesefreigabe; keine Anmeldung oder Berechtigung aus einem Portal-Link ableiten. |
| `listDates()` | Höchstens 366 verschiedene gültige Kalenderdaten als `YYYY-MM-DD`; die Registry sortiert sie absteigend. |
| `getDay(date)` | `{meterId, day}` für den angefragten Tag oder `null`, wenn kein Tag vorliegt. Die tatsächliche Zählpunktkennung muss mit der bewusst bestätigten Kennung übereinstimmen. |

Transport, Anbieteranmeldung, freigegebene HTTPS-Ziele, Zeitlimits, Antwortgrößen, Anbieterlimits und geschützte Tokenablage liegen beim jeweiligen Plattform-/Betreiberadapter. Diese Funktionen sind keine Sicherheitsumgebung für fremden JavaScript-Code. Der Adapter gehört zum geprüften App-Code; echte Autorisierung muss auch beim Anbieter beziehungsweise Gateway gelten. Die Registry enthält keine Zugangsdaten und führt selbst keine Netzwerkanfragen aus.

## Widerruf und verspätete Antworten

Die Registry prüft die Freigabe vor und nach jedem Anbieterabruf. Zusätzlich merkt sie sich die lokale Vorgangsgeneration und prüft diese nach jeder asynchronen Grenze. `registry.invalidatePending(sourceId)` verwirft laufende Vorgänge dieser Quelle; ohne Argument werden alle laufenden Vorgänge ungültig. Auch eine noch laufende Freigabeprüfung darf danach keinen Abruf mehr beginnen.

**Ein Adapterverantwortlicher muss vor einem Freigabewechsel, Widerruf oder Austausch der Sitzung die zugehörigen laufenden Vorgänge invalidieren.** Das gilt auch, wenn danach derselbe Zählpunkt erneut freigegeben wird: Ein zwischenzeitliches `false`, das vor der Antwort wieder zu `true` wird, lässt sich an einem Wahrheitswert allein nicht erkennen. Die vorhandene Browserintegration invalidiert beim Annehmen eines neuen Sitzungsstands, beim Verlust des Zugangs, beim Löschen und beim Beenden. Der gemeinsame Service leitet seine Invalidierung ebenfalls an die Registry weiter.

Invalidierung verwirft die lokale Antwortannahme. Sie beendet nicht automatisch einen bereits laufenden Netzwerkrequest und widerruft keinen Zugang beim Betreiber. Dafür braucht jeder konkrete Anschluss einen eigenen Abmelde-/Widerrufsweg. Fehlerdetails eines Adapters gelangen nicht unverändert in die Oberfläche; die Registry verwendet feste öffentliche Fehlermeldungen.

## Historie und Agent bleiben gemeinsam

Der Service und der Speicher verwenden dieselbe feste Quellenbeschreibung anstelle einer eigenen Wiener-Netze-Sonderregel. Zur Prüfung bereits gespeicherter Herkunft sind weder ein installierter Adapter noch eine aktuelle Anmeldung erforderlich. Eine Android-App ohne aktiven Anbieteranschluss darf deshalb weiterhin gültige lokal gespeicherte Historie lesen. Fehlt die Quellenpolicy oder ist die Herkunft unbekannt, werden vorhandene Messwerte nicht stillschweigend neu zugeordnet oder überschrieben.

Vor einer Übernahme prüft der Service Quelle, bestätigten einen Zählpunkt und angefragten Tag. Eine Korrektur ersetzt den bereits gespeicherten Tag, statt ihn zu addieren. Änderungen oder Löschung während eines Abrufs verhindern eine spätere Übernahme. Der lokale Agent verwendet anschließend dieselben validierten Tage; eine externe Agent-Freigabe ist davon getrennt. Das bestehende Speicherformat bleibt Version 1; Zugangstoken und Adaptermetadaten werden nicht in die Messwerthistorie aufgenommen.

## Einen weiteren Betreiber ergänzen

1. Offizielle Unterlagen, zulässigen Freigabeweg, Schnittstellenversion und benötigte Leserechte prüfen.
2. Eine eindeutige feste Quelle samt ehrlichem Prüfstatus im Code ergänzen. Historische Kennungen müssen beim späteren Umbau weiter lesbar bleiben oder ausdrücklich migriert werden.
3. Plattformtransport und Anmeldung implementieren. Modell, Einheiten, Zeitstempel, Datenqualität und Zählpunkt aus den tatsächlichen Antworten normalisieren; keinen unbekannten Anbieter als Wiener Netze behandeln.
4. Lesefreigabewechsel, Widerruf, Wiederanmeldung, Datenkorrekturen, Anbieterlimits, fehlende Antworten und Löschung testen. Künstliche Adapter bleiben in Tests und werden nicht als produktive Verbindung ausgeliefert.
5. Den durchgängigen Ablauf mit berechtigten echten Antworten auf den angekündigten Plattformen prüfen. Erst dann die konkrete Kombination als funktionierend ausweisen.

Android hat weiterhin keine Internetberechtigung und keinen Anbietertransport. Der private Windows-Portaltest verwendet jetzt den gemeinsamen Historienkern, bleibt aber eine getrennte experimentelle Erprobung und keine offizielle API.

## Privater Windows-Test

`portal_test/history-service.cjs` bindet eine einmalige bestätigte Auswahl an den vorhandenen Portalreader. Konto-ID und Freigabe bleiben nur für den laufenden Abruf im Speicher. Vor dem Messwertabruf werden Zählpunkt und Speicherstand erneut geprüft; die Freigabe bleibt bis nach der letzten Registry-Prüfung gültig und wird anschließend verworfen. Ein anderer Zählpunkt wird vor dem Messwertabruf abgewiesen, solange die Historie an den bisherigen Zähler gebunden ist.

Der Reader muss das ursprüngliche strikte Tagesmodell liefern. Zusätzliche Felder, Beispielmarkierungen und eine behauptete bestätigte Messqualität werden zurückgewiesen. Dieser Testweg speichert ausschließlich `quality: "unknown"`; vorhandene Intervalle belegen keine geprüfte Messqualität. Gespeichert werden Herkunft und Abrufzeit, niemals Portal-Konto-ID, Passwort oder Token.

Der synchrone Speicherport passt zum bestehenden Commit-Vertrag des gemeinsamen Stores. Unter Windows ruft er einen fest eingebauten lokalen Hilfsprozess über Pipes auf; jeder Aufruf hat ein Zeitlimit von fünf Sekunden. Diese Aufrufe blockieren kurzzeitig den lokalen Node-Backendprozess, erfolgen aber nicht durch periodische Statusabfragen. Ein späterer asynchroner Speicher benötigt eine ausdrückliche Anpassung des Store-Vertrags. [Speicherung und Löschgrenzen](WINDOWS-INSTALLER.md)
