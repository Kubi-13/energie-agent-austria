# Windows-Installer für Energie Agent Austria

## Beispieldaten unter Windows 11 x64 ansehen

1. Für den lokalen Audit verwende die anhand ihrer Prüfsumme identifizierte MSI-Datei aus der Auditmappe. Wenn die Demo in der Test-VM bereits auf 0.17.2 aktualisiert wurde, fahre mit dem Startmenütest fort. Der öffentliche Installer 0.17.1 wurde zurückgezogen. [Schritt-für-Schritt-Anleitung](UPDATE-PRUEFUNG.md)
2. Öffne im Startmenü **Energie Agent Austria Demo**. Der für HTML-Dateien eingestellte Browser zeigt sofort einen erfundenen Tag mit 96 Viertelstundenwerten. Falls Windows nach einer App zum Öffnen fragt, wähle deinen Browser.
3. Lies die lokale Auswertung unter dem Diagramm. Zum Beenden schließt du den Tab. Unter **Einstellungen → Apps → Installierte Apps → Energie Agent Austria Demo** kannst du die Demo wieder entfernen.

Die Demo benötigt einen Browser mit JavaScript und funktioniert offline. Alle für die Anzeige nötigen Dateien liegen im Installationsordner des Benutzers. Das Paket enthält keinen Portaladapter, keinen Passwortdialog und keinen Dienst. Für die Benutzung brauchst du weder Python noch Node.js.

### Paket lokal bauen

Öffne die [lokale Stromübersicht](../windows/demo/index.html) im Browser. Wähle auf der violetten Tageskurve einen Zeitpunkt, um den Verbrauch dieser Viertelstunde zu sehen. **Neu laden** lädt den Beispieltag erneut. Unter dem Diagramm stehen die lokalen Hinweise. In **Zusätzlichen KI-Agenten ausprobieren** kannst du auf deinem Rechner eine zweite simulierte Auswertung anfordern.

Im Offline-Test des gepackten Entwicklungsstands zeigte Chrome am 3. Dezember 2026 für den Wiener Vortag 96 Viertelstunden, 7,56 kWh und vier lokale Hinweise. Ein Klick auf den Zusatzagenten ergab eine simulierte Antwort. Nach erneutem Laden standen wieder genau 96 Werte im Diagramm. Die Browserprüfung erfasste null externe Seitenanfragen.

Der Build-Rechner braucht Python ab 3.11, Windows PowerShell, Windows Installer, `makecab` und das Microsoft-Orca-Schemapaket aus dem Windows SDK. Führe im Projektordner folgenden Befehl aus.

```powershell
py -3 -B scripts/build_windows.py
```

Das lokale MSI liegt anschließend unter `output/windows-demo/<VERSION>/`. Dieser Build belegt die Windows-Versionsnummer im Register dieses Checkouts. Für einen freizugebenden Stand direkt den signierten Build im Freigabe-Checkout erstellen. [Signierung und Versionierung](VEROEFFENTLICHUNG.md)

### Lokaler Test am 3. Dezember 2026

Am 3. Dezember 2026 bestand das direkte Update in einer vom Netzwerk getrennten Windows-11-x64-VM (Build 26200). Windows Installer installierte zuerst die veröffentlichte Alpha 0.17.1 (SHA-256 `1357da2d6998e91d3380f4844a1e406dc9f77e1b83fdd67da262d2a92e492692`) und anschließend das unsignierte MSI 0.17.2 (SHA-256 `cf8491d2448dd73d9d211bc20b77332a501b7f25adc070a24388ead8e538ecef`). Beide Aufrufe lieferten Exitcode 0.

Nach jedem Schritt war genau eine Version der Produktfamilie installiert. Alle acht Dateien von 0.17.1 und alle zehn Dateien von 0.17.2 stimmten mit dem jeweiligen Paketinventar überein. Die Startmenü-Verknüpfung verwies jeweils auf `windows/demo/index.html`. Der aus dem Datenbild dekodierte Gastbericht `Windows11-Ergebnis.json` hat SHA-256 `cc31a7fdc6be5f58a6f9d5af57449a250491d573897c9d734fbc6d25d9a8b823`.

Der Installationstest verwendete das MSI mit SHA-256 `a8ac8e3d10b013dd4410b9c98ef50cea348241fe0e11dd2c4872fbc3c53867fb`. Auf Windows 11 ließ es sich für einen Benutzer installieren, über die angelegte Verknüpfung öffnen und wieder deinstallieren. Python und Node.js standen beim Start über den Suchpfad nicht zur Verfügung.

Im Offline-Test mit Chrome zeigte die installierte Seite 96 Viertelstundenwerte, insgesamt 7,56 kWh und vier Agentenhinweise. Ein zusätzlich übergebener Portalparameter zeigte denselben Beispieltag. In beiden Durchläufen wurden keine Anmeldefelder, externen Anfragen oder WebSockets beobachtet.

Der Installer für `v0.17.1-alpha.3` wurde auf Windows 11 ebenfalls installiert und deinstalliert. Die Startmenü-Verknüpfung verwies auf die installierte lokale Seite. Im isolierten Offline-Chrome zeigte diese Seite 96 Viertelstundenwerte und vier Agentenhinweise. Die Seite öffnete keine Eingabefelder und stellte keine Netzwerkanfragen. Die SHA-256-Prüfsumme des damals getesteten MSI ist `1357da2d6998e91d3380f4844a1e406dc9f77e1b83fdd67da262d2a92e492692`.

<details>
<summary>Archiv der früheren privaten Portaltest-Pakete</summary>

Die folgenden Anleitungen, Dateinamen und Prüfergebnisse beziehen sich auf die damaligen Entwicklerpakete mit Portalzugang.

Stand: 3. Dezember 2026 · Version 0.17.1 · privater Test für Windows 11 x64.

**Aktuelle Freigabe: ausschließlich künstliche Tests. Keine echten Zugangsdaten eingeben und keinen echten Portalversuch starten.** Die im [Sicherheitsgate vor echten Zugangsdaten](SICHERHEITSFREIGABE.md) beschriebene Freigabe wurde noch nicht erteilt. Eine Zusage „99 % sicher“ ist durch die bisherigen Prüfungen nicht begründbar.

Der spätere [Abgleich der Laufzeit mit offiziellen Sicherheitsmeldungen](SICHERHEITSFREIGABE.md#abgleich-der-laufzeit-am-3-dezember-2026) ergänzt die unten beschriebenen Pakettests. Vor einem echten Anmeldetest stehen die dort festgehaltene Laufzeitbewertung und gegebenenfalls ein aktualisiertes, erneut geprüftes Paket aus. Ein erfolgreich installierter oder signierter Build überspringt diese Prüfung nicht.

Der aktuelle unveröffentlichte, unsignierte Testbuild begrenzt die Beobachtung auf den Messwert-Endpunkt und bindet den Portal-Tab erst für Erkennung oder Abruf an. Ein Fehler beim gleichzeitigen Löschen und Abrufen ist korrigiert. Alle 341 JavaScript-Tests bestehen; Installation, Reparatur und Deinstallation des neuen Pakets sind bestätigt. Der vollständige Beispielablauf wurde zusätzlich im Headless-Browser mit künstlichen Readern geprüft und anhand von Screenshots visuell kontrolliert. Das ist keine Bedienabnahme des installierten Windows-Fensters. Der tatsächliche Simulationsprozessabschluss und die Produktprofilbereinigung wurden beim früheren, unten getrennt beschriebenen Paket geprüft. Ein echter Portalabruf bleibt unbestätigt.

Das Paket installiert einen nativen Windows-Starter mit violettem Symbol und die lokale Browseroberfläche des privaten Portaltests. Die Node.js-Laufzeit wird mitgeliefert; Python, eine separate Node-Installation und ein laufendes Entwicklerfenster sind zum Benutzen nicht nötig. Ein installiertes Chrome oder Edge bleibt Voraussetzung. Der Installer verbindet weder die Android-App noch eine freigegebene Wiener-Netze-API.

## Installation und Benutzung

1. Für einen internen Test mit künstlichen Daten ist das Paket `output/windows-0.17.1-login-boundary/Energie-Agent-Austria-0.17.1-x64-test.msi` vorbereitet. Die MIT-Lizenz wird im Installationsfenster angezeigt. Ältere Pakete derselben Versionsnummer haben einen anderen Prüfstand; das aktuelle Paket wird zusätzlich durch seine unten angegebene SHA-256-Prüfsumme identifiziert.
2. **Installieren** wählen. Das Programm wird nur für das aktuelle Windows-Benutzerkonto eingerichtet; keine Administratorrechte, keine Dienste, keine Autostarts und keine Firewallfreigaben.
3. Im Startmenü **Mit Beispieldaten ausprobieren** verwenden. Dieser Einstieg öffnet die getrennte Simulation; ihre Texte und Schaltflächen führen ohne Portal-Anmeldung durch die Beispieldaten. Keine echten Vertrags- oder Zugangsdaten für die derzeitigen Tests verwenden.

Unterstützter Programmeinstieg ist der native Starter `EnergieAgentAustria.exe`, den die Startmenü-Verknüpfungen verwenden. `EnergieAgentAustria.Launcher.exe` und `EnergieAgentAustria.History.exe` sind interne verwaltete Komponenten und dürfen nicht als alternative Programmeinstiege direkt gestartet werden. Ein direkter Start des verwalteten Starters umgeht den vorgeschalteten Schutz vor beeinflusster CLR-Initialisierung.

### Erst nach ausdrücklicher Freigabe des Portalwegs

Der folgende Ablauf beschreibt eine mögliche spätere Nutzung; **aktuell nicht ausführen**. Erst nach dokumentierter Freigabe des tatsächlich verwendeten Pakets wäre vorgesehen: **Wiener-Netze-Portal öffnen**, selbst anmelden und die Verbrauchsansicht öffnen; anschließend **Meinen Zählpunkt prüfen**, die vollständige Nummer vergleichen und **Das ist mein Zähler – Vortag übernehmen** bestätigen. [Geplanter Ablauf und Grenzen](PRIVATER-PORTALTEST.md)

Übernommene Tage sind unter **Verbrauchstag auswählen** erreichbar. Vertragsfelder und Agenteneinstellungen sind freiwillig. **Auf diesem Rechner merken** aktiviert die dauerhafte lokale Kopie; ohne diese Wahl bleiben Daten in der laufenden Sitzung. Diese Funktionen sind derzeit ausschließlich mit künstlichen Daten geprüft.

Der Installer ist offline nutzbar. Die spätere Portal-Anmeldung und ein Messwertabruf benötigen Internet. Die Auswertung verwendet lokale Rechenregeln. Es gibt keinen Projektserver, keine eigene Cloud und keinen externen KI-Dienst. Ein erfolgreicher Simulationslauf bestätigt noch keinen echten Portalzugang und keine Anbieterfreigabe.

Das private Testpaket ist zunächst **ohne Herausgebersignatur**. Windows-Sicherheitswarnungen nicht durch Abschalten von SmartScreen, Virenschutz oder Zertifikatsprüfung umgehen. Die SHA-256-Datei erkennt Veränderungen nur gegenüber einer vertrauenswürdig erhaltenen Vergleichssumme; sie ersetzt keine Herausgebersignatur. Eine Veröffentlichung für breite Nutzung setzt die noch fehlende vertrauenswürdige Codesignatur und weitere Freigabeprüfungen voraus.

## Speicherorte und Deinstallation

| Zweck | Standardort und Verhalten |
| --- | --- |
| Programmdateien | `%LOCALAPPDATA%\Programs\EnergieAgentAustria`; mitgelieferte Laufzeit und statische Oberfläche |
| Temporäre Portalprofile | `%LOCALAPPDATA%\EnergieAgentAustria\portal-test\run-*`; getrennt vom Programm und vom normalen Browserprofil |
| Verlauf ohne Speicherwahl | Messwerte, Zählpunkt, Vertragsfelder und Einstellungen nur im Arbeitsspeicher der laufenden Testansicht |
| Freiwillig gespeicherter Verlauf | `%LOCALAPPDATA%\EnergieAgentAustria\history\household.bin`; geprüftes Datenmodell mit DPAPI CurrentUser verschlüsselt, getrennt von Browserprofil und Programmdateien |
| Technische Speicherdateien | `household.bin.new` enthält bei unterbrochenem Schreiben ausschließlich einen verschlüsselten Container; `household.bin.lock` koordiniert Dateizugriffe. Nach Löschung bleibt in `household.bin` nur eine 44-Byte-Löschmarkierung ohne persönliche Inhalte. |
| Anmeldedaten und Browserprotokoll | Kein Passwortspeicher und kein Auslesen von Passwortfeldern. Rohe CDP-Nachrichten können trotzdem Cookies oder POST-Inhalte vorübergehend im Node-Arbeitsspeicher enthalten; deshalb keine Zusage, solche Inhalte würden niemals verarbeitet. Echte Anmeldungen sind derzeit nicht freigegeben. |
| Startmenü | Persönliche Verknüpfungen für App und Simulation |

**Test beenden** schließt den Test und entfernt sein eigenes temporäres Browserprofil. Ausdrücklich gemerkte lokale Daten bleiben erhalten, auch beim automatischen Beenden nach 45 Minuten. Beim nächsten Start können sie ohne erneute Portal-Anmeldung angezeigt werden; neue Portalwerte erfordern eine neue Anmeldung. Ein Absturz kann Browserreste hinterlassen; private Browserfenster garantieren keine physische Überschreibung von RAM, SSD oder Auslagerungsdateien. Der normale Quellcode-Starter verwendet weiterhin `private/portal-test` im Projekt und bietet keine native dauerhafte Speicherwahl.

**Auf diesem Rechner merken** auszuschalten entfernt die dauerhafte Kopie und behält die aktuelle Sitzung im RAM. **Alle lokalen Daten und Portal-Sitzung entfernen → Ja, alle lokalen Daten entfernen** entfernt zusätzlich die laufenden fachlichen Daten und schließt die Portal-Sitzung. Technische Löschmarkierung und Sperrdatei bleiben ohne persönliche Inhalte bestehen. Ein Fehler wird nicht als vollständige Löschung bestätigt. Die Simulation öffnet diesen persönlichen Speicher überhaupt nicht; ihre Löschaktion betrifft ausschließlich erfundene Daten.

Die feste Messwertfrist beträgt 30 Tage und wird bei Nutzung durchgesetzt. Bei ausgeschalteter oder angehaltener Anwendung erfolgt keine Löschung; überfällige Werte werden bei der nächsten Nutzung entfernt. Zählpunktbindung, freiwillige Vertragsangaben, Energiepreis und Agentenschalter bleiben bis zur Änderung oder ausdrücklichen Löschung erhalten. Portal-Konto-ID, Cookies, Passwörter und Sitzungsschlüssel werden nicht im Verlauf gespeichert.

Vor Reparatur, Aktualisierung und Deinstallation zuerst **Test beenden**. Sollen auch gemerkte persönliche Daten entfernt werden, vorher die ausdrückliche Löschung in der App bestätigen und deren Ergebnis prüfen. Anschließend unter **Windows → Einstellungen → Apps → Installierte Apps → Energie Agent Austria → Deinstallieren** entfernen. Der Installer entfernt seine Programmdateien, persönlichen Verknüpfungen und Registrierungen. Private Datenordner werden bewusst nicht rekursiv gelöscht. Für verbliebene temporäre Portalprofile zuerst alle Testfenster schließen und anschließend ausschließlich den eigenen `run-*`-Ordner entfernen, bei Unsicherheit mit einer helfenden Person. Beim Netzbetreiber werden dadurch keine Daten gelöscht und nicht alle Anbietersitzungen widerrufen. Eigene Sicherungskopien sind getrennt zu behandeln.

## Technische Schutzmaßnahmen

- Der native C++-Starter läuft vor der CLR und erstellt für den verwalteten Starter einen bereinigten Umgebungsblock. Dazu gehören die Präfixe `COR_`, `CORECLR_`, `COMPLUS_`, `DOTNET_`, `APPDOMAIN_MANAGER_` sowie Interpreter-, Debug-, TLS- und Proxy-Übersteuerungen. Ein entsprechender Filter erst innerhalb von C#-`Main` käme für den nachgewiesenen CLR-Startangriff zu spät. Der weitere Start bleibt ohne Shell-Befehle, über feste absolute Pfade und mit `asInvoker`; eine Benutzersperre koordiniert reguläre gleichzeitige App-Starts.
- Der SHA-256-Wert von `EnergieAgentAustria.Launcher.exe` ist im nativen Starter einkompiliert. Das geprüfte Dateihandle bleibt während der Laufzeit des verwalteten Kindes geöffnet und verweigert Schreiben und Löschen. Auch die geprüfte Verzeichniskette bleibt gegen Löschen oder Umbenennen gepinnt. Der verwaltete Starter prüft anschließend die übrigen Paketdateien anhand seiner eingebetteten Hashes.
- Der native Starter weist vorhandene `.dll`- und `.exe.config`-Einträge im Programmhauptordner vor dem CLR-Start ab. Seine PE-Ladeeinstellung `/DEPENDENTLOADFLAG:0x800` begrenzt die Suche nach nativen Abhängigkeiten auf Windows-System32. Diese Maßnahmen sichern den vorgesehenen Einstieg; die Prüfung des Hauptordners ist keine dauerhafte Zugriffssperre gegen andere Programme desselben Benutzers.
- Die Windows-KnownFolder-Angabe bestimmt den persönlichen lokalen Datenort. UNC-Pfade, relative Pfade und erkannte Dateiverknüpfungen werden abgewiesen. Die Bereinigung temporärer Portalprofile ist auf ein eigenes direktes `run-*`-Verzeichnis begrenzt. Der Speicherhelfer verwendet ausschließlich seine festen Dateien im getrennten `history`-Ordner, ohne rekursive Löschung oder durch Nutzer übergebene Pfade.
- Der verwaltete Windows-Speicherhelfer verwendet `ProtectedData` mit `DataProtectionScope.CurrentUser`. Nur verschlüsselte Nutzdaten werden auf die Platte geschrieben; eine Revision über den gesamten Container, eine exklusive Dateisperre und atomare Ersetzung verhindern konkurrierendes Überschreiben durch kooperierende App-Instanzen. Beschädigte Daten und liegengebliebene Zwischendateien werden nicht automatisch überschrieben oder wiederhergestellt. Ausdrückliche Löschung setzt eine neue technische Revision. [Microsoft: DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata?view=netframework-4.8.1)
- Der Node-Adapter startet den fest vorgegebenen Speicherhelfer ohne Shell und ohne sichtbares Zusatzfenster. Das begrenzte Binärprotokoll läuft über stdin/stdout, mit höchstens 2 MiB Nutzdaten und fünf Sekunden Aufrufzeitlimit. Dieser Übergangsadapter arbeitet synchron und blockiert dabei die Backend-Ereignisschleife; er gehört nicht in einen periodischen Abfragepfad. Eine asynchrone Umsetzung bleibt ein getrennter Folgeschritt.
- Die Portal-Schutzmaßnahmen bleiben erhalten: temporärer Browser, bewusster Lesestart, kein offener Browser-Debugging-Port, Loopback-Steuerung mit zufälliger Sitzung, Host-/Origin-Prüfung, restriktive Content Security Policy, erlaubte feste HTTPS-Ziele, gültige Zertifikate und Größen-/Zeitgrenzen. Der neue enge Fetch-Filter erfasst keine gewöhnlichen Login-Anfragen anderer Endpunkte; erkannte Navigation aus dem Portal oder Fehler des gezielten Abrufs führen zum Abbruch. Er ist kein vollständiger Hintergrund-Anmeldemonitor.
- Die Auswertung des Browserprotokolls übernimmt nur vorgesehene Messwertfelder. Bereits rohe CDP-Nachrichten in der Pipe können jedoch Cookies oder POST-Inhalte kurzzeitig im Node-RAM enthalten. Das spätere Verwerfen solcher Felder beweist nicht, dass die Bytes nie im Prozessspeicher waren. Eine normale Portalberechtigung kann außerdem mehr als Lesen erlauben; der Client kann diese Rechte beim Anbieter nicht einschränken. Diese Grenzen bleiben Teil des offenen Sicherheitsgates.
- Das MSI verwendet Standardaktionen mit Rücknahme bei Fehlern. Es enthält keine benutzerdefinierten Installationsskripte, Dienste, geplanten Aufgaben oder Maschinenrichtlinien. Fremde Dateien werden beim Entfernen nicht durch Wildcards oder rekursive Verzeichnislöschung beseitigt.
- Es gibt keine automatische Aktualisierung. Sicherheitsupdates der mitgelieferten Laufzeit müssen als neu geprüftes und für die Veröffentlichung signiertes Paket bereitgestellt werden. Betriebssystem und Browser werden über ihre normalen Updatewege aktuell gehalten.

### Grenzen: keine absolute Sicherheit

Die beschriebenen Maßnahmen begründen weder absolute Sicherheit noch eine Prozentzusage. Schadsoftware mit denselben Benutzerrechten kann den unsignierten Starter ersetzen oder eine verwaltete Komponente direkt starten; ein kompromittiertes Betriebssystem, Administratorzugriff oder eine entsperrte Sitzung bleiben zusätzliche Risiken. Bestandene interne Tests sind kein unabhängiges Audit und keine allgemeine DSGVO-Zertifizierung. Die Freigabe für echte Zugangsdaten bleibt gesperrt, bis der vorgesehene Umfang einschließlich verbleibender Befunde und Portalberechtigungen entsprechend dem [Sicherheitsgate](SICHERHEITSFREIGABE.md) bewertet wurde. [Datenschutz](../PRIVACY.md) · [Sicherheit melden](../SECURITY.md)

## Lizenz und Build

Der Projektcode, Installerquellen und Windows-Starter stehen unter der unveränderten [MIT-Lizenz](../LICENSE). Das Paket installiert diese als `LICENSE`. Die vollständige Lizenzdatei des offiziellen Node.js-Archivs wird unverändert als `THIRD-PARTY-NOTICES.txt` mitgeliefert; sie enthält auch die Lizenzen der eingebetteten Drittkomponenten. Für den nativen Starter werden zusätzlich [NATIVE-NOTICES.txt](../windows/NATIVE-NOTICES.txt) und die vollständige [Microsoft-STL-Lizenz](../windows/licenses/MSVC-STL-LICENSE.txt) mitgeliefert. Die STL-Lizenz ist Apache 2.0 mit LLVM-Ausnahme. Rechte an Microsoft-Buildwerkzeugen und Laufzeitkomponenten ergeben sich aus den jeweils geltenden Anbieterbedingungen; die Projekt-MIT-Lizenz ersetzt diese nicht. Vor Veröffentlichung von Binärpaketen bleibt die zugehörige Lizenzprüfung erforderlich.

Für den Build werden Windows 11 x64, Python 3.11 oder neuer, der vorhandene .NET-Framework-C#-Compiler, installierte **Microsoft C++ Build Tools für x64** und das **Windows SDK** einschließlich nativer Bibliotheken, Ressourcenwerkzeuge und Windows-Installer-Schemadaten benötigt. Das Skript findet die vorhandene MSVC-Werkzeugkette über `vswhere`; es lädt weder Compiler noch SDK nach. Der native Starter wird als C++17-Release mit statischer Laufzeit (`/MT`) gebaut. Windows Installer COM und `makecab` erstellen das Paket lokal. Der Build ist nachvollziehbar, aber wegen Paket-GUID, Compiler- und Signaturzeitpunkten nicht als bitidentisch reproduzierbar zugesichert.

```text
python -B scripts/build_windows.py --download-runtime
```

Nur diese ausdrückliche Downloadoption holt das fest angegebene offizielle Node.js-Archiv beim ersten Build. Danach kann ohne Option aus dem geprüften lokalen Cache gebaut werden. Standard ist Node.js **24.23.0 x64**; der SHA-256-Wert ist im Buildskript festgelegt. Zusätzlich muss Windows die OpenJS-Foundation-Authenticode-Signatur von `node.exe` als gültig bestätigen. Die eingebettete Laufzeit der Entwicklungsumgebung wird nicht kopiert. Das Build-Inventar dokumentiert Paket- und Dateihashes, Runtimeversion, Lizenzdateien und Signaturstatus. [Offizielle Node-Veröffentlichungen](https://nodejs.org/dist/latest-v24.x/)

Für eine weitere Ausgabe einen neuen Unterordner angeben:

```text
python -B scripts/build_windows.py --output-dir output/windows-private-build
```

Ein vorhandenes Installerpaket wird nicht überschrieben. `--sign-thumbprint` zusammen mit `--signtool` kann einen bereits vorhandenen vertrauenswürdigen Codesignaturschlüssel im persönlichen Windows-Zertifikatsspeicher verwenden. Es werden keine Zertifikate erzeugt, keine Stammzertifikate installiert und keine privaten Schlüssel ins Projekt kopiert. Launcher und MSI werden mit SHA-256 signiert und geprüft; wenn die angeforderte Signatur scheitert, wird kein fertiges MSI an den Ausgabepfad gestellt. Der Zeitstempeldienst wird nur bei diesem ausdrücklich gewählten Signierbuild kontaktiert. [Microsoft-Signaturwerkzeug](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool)

## Prüfumfang

### Aktueller nativer Programmstart und Sicherheitsprüfstand

Für den nativen Starter bestanden **13 Tests**. Der zusätzliche CLR-Startangriff wurde in einer isolierten Fixture vor dem vorgeschalteten Starter tatsächlich ausgeführt und nach dessen Einsatz blockiert. Die Prüfungen umfassen außerdem bereinigte Startvariablen, gehaltene Datei-/Verzeichnishandles, fehlende oder manipulierte verwaltete Programmdateien sowie unerlaubte `.dll`-/`.exe.config`-Einträge. Die System32-Ladeeinstellung `0x800` wurde geprüft. Die Testquellen stehen in `tests/test_windows_native_launcher.py`; es wurden dafür keine echten Portalzugänge verwendet.

Der letzte Python-Lauf umfasste **170 Fälle: 167 bestanden, drei übersprungen**, dokumentiert in `output/security-gate-python-tests.log`. Nach der Browserabschlusskorrektur und den angepassten Simulationstexten bestanden erneut **328 von 328 JavaScript-Tests** ohne übersprungene Fälle (`output/windows-simulation-flow-js-tests.log`). Für die Änderung der Simulationstexte wurden keine neuen Tests hinzugefügt. Python, nativer Starter und Speicherhelfer wurden bei diesen begrenzten JavaScript-Änderungen nicht verändert; ihre Einzeltests wurden nicht erneut ausgeführt. Das sind Prüfungen konkreter Eigenschaften, kein Nachweis einer allgemeinen Angriffswahrscheinlichkeit oder einer Freigabe für Anmeldedaten.

Für den **nativen Speicherbaustein** bestanden 14 Tests mit echten DPAPI-Aufrufen und ausschließlich künstlichen Daten. Ein optionaler Symlink-Fall wurde mangels Windows-Berechtigung übersprungen. Produktions- und Testhelfer wurden getrennt kompiliert; der Produktionshelfer enthält keinen Testpfad-Konstruktor. Rundlauf und Wiederöffnung, Manipulation, Revisionen, Löschung, konkurrierende Sperren, unvollständiges Schreiben, Größenlimits und das Binärprotokoll sind geprüft. Ein Fremdbenutzer-Test steht noch aus. Aufruf: `windows/tests/run-history-tests.ps1`; mit `-BuildOnly` wird ausschließlich gebaut.

### Produktionsspeicherpfad separat geprüft am 3. Dezember 2026

Der unveränderte gebündelte Produktionshelfer wurde am tatsächlichen Windows-KnownFolder-Pfad unter dem aktuellen Benutzerkonto geprüft. Vorab fehlte der `history`-Ordner; der bereits bestehende übergeordnete Appordner samt Portalprofilbereich wurde erhalten. Der Test beanspruchte ausschließlich den neuen Historienordner, verwendete künstliche Werte und den Defaultadapter ohne Austausch der Helper-Aufruffunktion.

Vier getrennte Node-Prozesse prüften Schreiben, Wiederöffnung, das Zurückweisen veralteter Schreibrevisionen und bestätigte Löschung mit anschließender Leerprüfung. Alle vier Phasen bestanden, mit insgesamt **62 bewachten Adapteroperationen**. Die eigenen technischen Testdateien und der leere Historienordner wurden danach entfernt; der vorhandene Elternordner blieb erhalten. Es liefen weder Launcher noch installierter `main.cjs`-Einstieg, Browser oder Portal. Dieser Nachweis ergänzt den Oberflächentest und ersetzt ihn nicht.

Ergebnis: `output/production-history-smoke-19f818743a6b4ed39b8cda02513e0614/result.json`. Geprüfter Helper-SHA-256: `13482b99be7286f5be98a7b2e487bbfb2f9848a3280f67f658ce3da75c463c4c`, aus dem damaligen Paket mit MSI-SHA-256 `b0a63828ad2808135db44de901a7e7fe2e35deb5f2899024b505f4ec90edbd9f`. Der Lauf ist ausdrücklich kein Nachweis des inzwischen ergänzten nativen Starters oder eines echten Portalabrufs.

### Historie und Oberfläche vor dem Starterwechsel, geprüft am 3. Dezember 2026

Für diesen damaligen Historienstand bestanden **325 von 325 JavaScript-Fällen**, ohne übersprungene Tests. Der damalige Python-Lauf umfasste **155 Fälle: 152 bestanden, drei übersprungen**. Die lokalen Protokolle liegen unter `output/windows-history-js-tests.log` und `output/windows-history-python-tests.log`; der neuere Python-Prüfstand ist oben gesondert genannt.

Chrome ohne sichtbares Fenster prüfte die tatsächliche Oberfläche bei 390 × 844 Pixeln zusammen mit dem Node-Backend, echten nativen Prozess-Pipes und Windows-DPAPI. Eine künstliche Portalantwort wurde übernommen; Vertragsangaben, ausgeschalteter Agent und ausdrücklich aktivierte Speicherung wurden nach einem Backend-Neustart wiederhergestellt. Die Historie blieb ohne Portalabruf lesbar. Schließen erhielt die gespeicherten Angaben; bestätigte Löschung und erneuter Neustart ergaben einen leeren Bestand. Es wurden keine unverschlüsselten Nutzdaten auf der Platte, keine externen Anfragen und keine Seitenfehler festgestellt.

Der Fixture-Host verwendet denselben nativen Speichercode in einem ausschließlich dafür angelegten Testordner. Der feste produktive KnownFolder-Speicherort wurde dabei nicht mit persönlichen Daten geöffnet. Die Portalantwort war künstlich; ein echter Wiener-Netze-Abruf bleibt unbestätigt. Der abschließende Lauf nach der letzten Anpassung der Speicherfehleranzeige ist unter `output/windows-history-e2e-05d26497b279448b9a93a5e77ae2b1df/result.json` dokumentiert. Die 62 nativen Aufrufe benötigten auf dem Testrechner zusammen 3608 ms; das ist eine Messung dieses Ablaufs und keine allgemeine Leistungszusage.

### Aktuelles MSI: begrenzte Browserbeobachtung

Das aktuelle **unveröffentlichte und unsignierte** Paket liegt unter `output/windows-0.17.1-login-boundary/Energie-Agent-Austria-0.17.1-x64-test.msi`, SHA-256 `553042a8e5645c9246d2091aeb1d7a79581fec3f2bc1fe1002e615d0330de941`. Es enthält den eingegrenzten Anmelde-/Abrufweg, die korrigierte Abbruchreihenfolge und die bisherigen verständlichen Simulationstexte. Die Laufzeit bleibt Node 24.23.0; die angekündigte Sicherheitsbewertung ist dadurch nicht erledigt.

Installation, Reparatur und Deinstallation am 3. Dezember endeten mit **0/0/0**. Alle 25 installierten Dateien und beide Startmenü-Verknüpfungen wurden geprüft. Der native Starter-Selbsttest lieferte 0, nach Entfernen eines eigenen Test-Paketbestandteils 1 und nach Reparatur erneut 0. Deinstallation entfernte Paketdateien, Registrierung und Verknüpfungen; fremde/private künstliche Kontrolldateien blieben unverändert und wurden anschließend ausschließlich vom Test selbst bereinigt. Ergebnis: `output/windows-lifecycle-9129595e125a471f8f5eb29d709f41f6/result.json`. Dieser Lauf öffnete keinen Browser und keinen persönlichen Verbrauchsspeicher.

Der getrennte Headless-Durchgang und die Chromium-Protokollfixtures sind in [SECURITY-REVIEW.md](SECURITY-REVIEW.md#anmeldeweg-eingegrenzt-und-beispielablauf-geprüft-3-dezember-2026) dokumentiert. Sie ersetzen keinen neu beobachteten installierten Fensterlauf. Frühere Pakete bleiben unten mit ihrem jeweiligen Umfang aufgeführt.

Der Paketabgleich bestätigte die genaue Menge und alle Hashes der **25 Payload-Dateien**, **19 bytegleiche Quellkopien** einschließlich der installierten Hilfe und die MSI-Prüfsumme. Nachweis: `output/windows-0.17.1-login-boundary/source-match.json`.

### Früheres MSI: Simulation ohne Portal-Anmeldung

Das frühere **unveröffentlichte und unsignierte** Paket liegt unter `output/windows-0.17.1-simulation-flow/Energie-Agent-Austria-0.17.1-x64-test.msi`, SHA-256 `30d5595006ce4f2e5650b03b3237f1a0f148e28c3b60906893059ac8d4f5285b`. Es wurde am 3. Dezember 2026 nach Anpassung der Simulationstexte gebaut; die 328 bestehenden JavaScript-Tests bestanden erneut. Die Simulation fordert nicht mehr zu einer echten Portal-Anmeldung auf.

Der abschließende Paket-/Quellcodeabgleich bestand: alle **25 Payload-Dateihashes und die genaue Dateimenge** wurden geprüft, **19 Quellkopien** stimmten bytegenau mit dem Projektstand überein und die MSI-Prüfsumme wurde bestätigt. Nachweis: `output/windows-0.17.1-simulation-flow/source-match.json`.

| Prüfung | Beobachtetes Ergebnis für das aktuelle Simulationspaket |
| --- | --- |
| Persönliche Installation im vorhandenen Windows-Konto | Exit 0; 25 installierte Paketdateien und Startmenü-Verknüpfungen geprüft; Starter-Selbsttest Exit 0. |
| Gezielt fehlender Speicherhelfer | Nach Entfernen von `EnergieAgentAustria.History.exe` endet der Starter-Selbsttest mit Exit 1. |
| Reparatur | Exit 0; Starter-Selbsttest wieder Exit 0. |
| Installierter Simulationseinstieg | Der öffentliche native Starter wurde ausschließlich mit `--simulation` gestartet. Er endete nach 124,17 Sekunden mit Exit 0. |
| Temporäres Profil und persönlicher Speicher | Das eigene `run-*`-Profil wurde durch die Anwendung entfernt; die Namen der vorher vorhandenen Profile blieben unverändert. Der produktive Historienordner fehlte vor und nach dem Test. |
| Deinstallation | Exit 0; Paketdateien, Verknüpfungen und Registrierungen entfernt; abschließender Produktstatus `-1` (nicht installiert). |
| Fremde und private Testdateien | Eigens angelegte paketfremde und private Kontroll-Dateien blieben erhalten. |
| Paketintegrität im Lebenszyklus | MSI-Prüfsumme nach dem Ablauf unverändert. |

Der maßgebliche Ergebnisbericht ist `output/windows-ui-lifecycle-4385ec693b7448ce96014e716170309e/result.json`. Geprüft wurden ausschließlich künstliche Daten. Der Test startete keine echte Portalroute und öffnete keinen persönlichen Historienbestand; ein zusätzlicher Datenspeichertest fand nicht statt. Der erfolgreiche Abschluss belegt Start, Prozessabschluss, Profilbereinigung und Installationslebenszyklus dieses konkreten Pakets.

**Keine sichtbare Bedienprüfung:** Computer-Use erkannte einen Fenstertitel. Die anschließende Abfrage `get_window_state` wurde vom Werkzeug abgebrochen, weil es die Browser-URL nicht sicher verifizieren konnte. Es gab keine Klicks, Screenshots oder Nachweise angezeigter Diagramme. Die anschließende Rücknahme der Testnebenwirkungen ist vom Bedienungstest getrennt; der Ergebnisstatus `passed` ist kein Nachweis des sichtbaren App-Ablaufs oder einer betätigten Schaltfläche **Test beenden**.

Eine neue ICE-Prüfung, ein unabhängiges Audit, Herausgebersignatur, Abnahme auf einem frischen Windows-System, Tests unter zusätzlichen Benutzerkonten, interaktiver Installationsdialog, Versionsupgrade und echter Portalabruf bleiben offen. Das Testprodukt blieb anschließend nicht installiert. Der Laufzeitstand ist weiterhin Gegenstand der offenen Sicherheitsbewertung; bestandene Pakettests erteilen keine Freigabe für echte Zugangsdaten.

### Vorheriger Build mit korrigiertem Browserabschluss

Das vorherige **unveröffentlichte und unsignierte** Paket liegt unter `output/windows-0.17.1-portal-cleanup/Energie-Agent-Austria-0.17.1-x64-test.msi`, SHA-256 `9afc1ee4ed114853d85ffc453935273b4f5b44fd266aa6263ef3d7d4f6300e9b`. Es wurde am 3. Dezember 2026 nach den 328 bestandenen JavaScript-Tests gebaut (`output/portal-cleanup-js-tests.log`). Der öffentliche native Starter bestand seinen Datei-Selbsttest. Alle 25 Payload-Dateien stimmen mit dem Build-Inventar überein; 19 Quellkopien sind byteidentisch mit dem damaligen Projektstand. Ergebnis: `output/windows-0.17.1-portal-cleanup/source-match.json`.

Dieser frühere Build wurde nicht installiert; sein eigener Installationslebenszyklus und eine sichtbare Bedienprüfung sind damit nicht belegt. Installerlogik, nativer Starter und Speicherhelfer wurden für diese Korrektur nicht geändert. Die Nachweise bleiben nach Paket-Hash abgegrenzt.

### Früheres MSI mit nativem Starter und Installationslebenszyklus

Das vorherige **unveröffentlichte und unsignierte** Paket liegt unter `output/windows-0.17.1-native-start/Energie-Agent-Austria-0.17.1-x64-test.msi`. Seine SHA-256-Prüfsumme ist `33b31d6db472b6b1254a5a7b6976aa86b46c97c6c9cd1c624d6848f42beefe24`. Es bleibt ein interner Alpha-Testbuild derselben Versionsnummer. Ein Versionsupgrade oder ein Upgrade zwischen unterschiedlichen 0.17.1-Testpaketen wurde nicht geprüft.

| Prüfung | Beobachtetes Ergebnis für das Paket mit nativem Starter |
| --- | --- |
| Persönliche Installation im vorhandenen Windows-Konto | Exit 0; 25 installierte Paketdateien und Startmenü-Verknüpfungen geprüft; Starter-Selbsttest Exit 0. |
| Gezielt fehlende Paketdatei | Starter-Selbsttest Exit 1. |
| Reparatur | Exit 0; Starter-Selbsttest wieder Exit 0. |
| Deinstallation | Exit 0; Paketdateien, Verknüpfungen und Registrierungen entfernt; abschließender Produktstatus `-1` (nicht installiert). |
| Fremde und private Testdateien | Eigens angelegte paketfremde und private Kontroll-Dateien blieben erhalten. |
| Paketintegrität im Lebenszyklus | MSI-Prüfsumme nach dem Ablauf unverändert. |

Der Lebenszyklusnachweis liegt unter `output/windows-lifecycle-0c8ce296fbd7420189b98cb696f36b12/result.json`. Der abschließende Paket-/Quellcodeabgleich bestand ebenfalls: alle **25 Payload-Dateihashes und die genaue Dateimenge** wurden geprüft, **19 Quellkopien** stimmten bytegenau überein und die MSI-Prüfsumme wurde bestätigt. Die unveränderte mitgelieferte `README.txt` war eingeschlossen. Dieser Nachweis steht in `output/windows-0.17.1-native-start/source-match.json`; die tatsächlich installierten Dateien sind zusätzlich durch den getrennten Lebenszyklustest belegt.

Für dieses Paket ist keine neue ICE-Prüfung belegt. Ein unabhängiges Audit, Herausgebersignatur, Abnahme auf einem frischen Windows-System, Tests unter zusätzlichen Benutzerkonten, interaktiver Installationsdialog, Versionsupgrade und echter Portalabruf bleiben offen. Das Testprodukt blieb anschließend nicht installiert. Eine Freigabe für echte Zugangsdaten wurde weiterhin nicht erteilt.

### Früheres Historienpaket ohne nativen Vorstarter

Das frühere unsignierte Paket liegt unter `output/windows-0.17.1-local-history-final/Energie-Agent-Austria-0.17.1-x64-test.msi`. Seine SHA-256-Prüfsumme ist `b0a63828ad2808135db44de901a7e7fe2e35deb5f2899024b505f4ec90edbd9f`. Es bleibt ein historischer privater Alpha-Testbuild derselben Versionsnummer; ein Upgrade zwischen unterschiedlichen 0.17.1-Testpaketen wurde nicht geprüft. Die folgende Tabelle belegt ausschließlich diesen älteren Paketstand.

| Prüfung | Beobachtetes Ergebnis für das Historienpaket |
| --- | --- |
| Persönliche Installation im vorhandenen Windows-Konto | Exit 0; alle 22 Paketdateien und die Startmenü-Verknüpfungen geprüft; Starter-Selbsttest Exit 0. |
| Fehlender nativer Speicherhelfer | Nach gezieltem Entfernen von `EnergieAgentAustria.History.exe` endet der Starter-Selbsttest mit Exit 1. |
| Reparatur | Exit 0; alle 22 Dateihashes stimmen wieder; Starter-Selbsttest Exit 0. |
| Deinstallation | Exit 0; alle Paketdateien, Verknüpfungen und Registrierungen entfernt; abschließender Produktstatus `-1` (nicht installiert). |
| Fremde und private Testdateien | Eigens angelegte paketfremde und private Kontroll-Dateien blieben erhalten. |
| Paketintegrität | MSI-Prüfsumme nach dem Ablauf unverändert. |

Der lokale Nachweis liegt unter `output/windows-lifecycle-48b11dc3a20f4c76a32db89268ef5e55/result.json`. Ein abschließender Abgleich bestätigte die 22 Paketdateien und die zugehörigen Projektquellen einschließlich der mitgelieferten Anleitung als byteidentisch zum geprüften Build. Es wurden ausschließlich eigene Testdateien und ein getrenntes Installationsverzeichnis verwendet. Eine neue eigenständige ICE-Prüfung dieses Historienpakets ist nicht belegt; die nachfolgend erwähnte ICE-Prüfung gehört zum früheren Paket. Tests auf einem frischen Windows-System, unter zusätzlichen Benutzerkonten, mit dem interaktiven Installationsdialog und bei einem Versionsupgrade bleiben offen. Das Testprodukt blieb anschließend nicht installiert.

### Früheres Paket ohne dauerhafte Historie

Die folgenden Nachweise betreffen das **frühere Paket ohne dauerhafte Historie**. Der Testbuild vom 3. Dezember 2026 mit Zählpunktbestätigung liegt lokal unter `output/windows-0.17.1-confirmed-meter/Energie-Agent-Austria-0.17.1-x64-test.msi`. Seine SHA-256-Prüfsumme ist `98babe0ec73e4f69cfa4d1b848cd769432bdf8424312f976ea2183ba772b453a`. Er bleibt ein unveröffentlichter Testbuild derselben Alpha-Version und ist nicht als geprüftes Upgrade über ein anderes 0.17.1-Testpaket ausgewiesen.

Für diesen Stand bestanden 254 JavaScript-Tests und 13 Windows-Bau-/Pakettests. Der damalige verwaltete Starter bestand seinen Dateiintegritäts-Selbsttest; die eigene Oberfläche wurde mit künstlichen Daten in Chrome geprüft. Installation, Reparatur und Deinstallation dieses konkreten MSI wurden anschließend im unten beschriebenen Umfang bestätigt. Echter Portalabruf, Versionsupgrade, Herausgebersignatur und öffentliche Freigabe fehlen weiterhin.

Die anschließende unabhängige Paketprüfung dieses früheren Pakets verglich alle 15 eingebetteten Dateien mit dem Inventar und dem Build-Verzeichnis sowie elf Dateien zusätzlich mit den damaligen Projektquellen. Die Microsoft-ICE-Prüfung meldete keine Fehler und ausschließlich 15 erwartete ICE91-Hinweise zur persönlichen Installation. Die temporäre Validator-Registrierung wurde entfernt; der MSI-Hash blieb unverändert. Diese Datenbank- und Inhaltsprüfung installiert das Paket nicht und ersetzt keinen Installationstest.

### Früherer Installationslebenszyklus ohne Historie am 3. Dezember 2026

Auf dem vorhandenen Windows-11-Rechner wurde das Paket nach bestätigter Abwesenheit einer registrierten Vorversion in ein neues, getrenntes Testverzeichnis installiert. Es wurden weder ein reales Portal geöffnet noch private Verbrauchsdaten verwendet.

| Prüfung | Beobachtetes Ergebnis |
| --- | --- |
| Persönliche Installation, unbeaufsichtigt ohne Neustart | Exit 0; Produkt registriert; alle 15 Paketdateien stimmen mit dem Inventar überein. |
| Startmenü | Beide Verknüpfungen zeigen auf den installierten Starter; nur die Beispielverknüpfung enthält `--simulation`. |
| Starter nach Installation | `--self-test` endet mit Exit 0. |
| Fehlende Programmdatei | Nach gezieltem Entfernen der zuvor geprüften `portal_test/ui/app.js` endet der Selbsttest mit Exit 1; der Portaltest startet nicht. |
| Reparatur | `msiexec /famus <ProductCode> /qn /norestart` ohne erneutes `INSTALLDIR` endet mit Exit 0. Alle 15 Dateien stimmen wieder; Selbsttest Exit 0. |
| Deinstallation | `msiexec /x <ProductCode> /qn /norestart` ohne erneutes `INSTALLDIR` endet mit Exit 0. Alle Paketdateien, Verknüpfungen und die Installationsort-Registrierung sind entfernt; Produktstatus unbekannt/nicht installiert. |
| Erhalt fremder Dateien | Eine eigens angelegte, paketfremde Testdatei im Programmordner und eine künstliche Datei im getrennten lokalen Datenverzeichnis bleiben unverändert. Danach wurden ausschließlich diese eigenen Testdateien entfernt. |
| Paketintegrität | MSI-Prüfsumme nach dem Ablauf unverändert. Kein Neustart angefordert. |

Die lokalen Rohprotokolle und das Ergebnis liegen unter `output/windows-lifecycle-13a241bcdf0e416dabac69013d07df24/`; sie gehören nicht ins öffentliche Quellpaket. Ein erster Durchlauf wurde wegen eines Fehlers in der Ergebnisbehandlung des Prüfskripts abgebrochen und automatisch wieder deinstalliert; der dokumentierte Wiederholungslauf bestand vollständig. Am MSI wurde dafür nichts verändert.

Dieser Test bestätigt den Ablauf im vorhandenen Benutzerkonto mit einem ausdrücklich gewählten Testverzeichnis. Er ersetzt keine Abnahme auf einem frischen Windows-System, unter zusätzlichen Benutzerkonten, mit dem interaktiven Installationsdialog oder beim Upgrade zwischen verschiedenen Versionen. Das Testprodukt ist anschließend nicht installiert geblieben.

Die Tests verwenden künstliche Daten. Geprüft werden Laufzeitpfade, Junction-Angriffe, beschädigte und fehlende Programmdateien, unzulässige Startargumente, Archivpfad-Manipulationen, festgelegte Dateiauswahl sowie tatsächliche MSI-Datenbankinhalte. Zusätzlich wird der bekannte lokale Angriffstestbestand mit der offiziellen gebündelten Node-Version ausgeführt. Die Installerprüfung und der reale Installations-/Deinstallationsablauf werden getrennt von diesen Komponententests dokumentiert. Ein Sicherheitszertifikat wird daraus nicht abgeleitet.

</details>
