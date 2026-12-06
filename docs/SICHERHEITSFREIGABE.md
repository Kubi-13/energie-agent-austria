# Sicherheit vor echten Zugangsdaten

## Einordnung für den nächsten Veröffentlichungsschritt

Stand 5. Dezember 2026: Die nachfolgenden historischen Start-/Portalprüfungen betreffen ihren jeweils genannten Paketstand. Der aktuelle Android-Gerätewechsel ist in 0.17.40 mit erfundener Samsung-Fotosicherung auf einem getrennten Android-Emulator nachgewiesen; der neue Arbeitsstand bereitet zusätzliche Abläufe vor. Das ist keine Freigabe des experimentellen Portalverfahrens. Die übergebenen unabhängigen Gegenaudits der früheren Demo-Pakete und interne neue Agentenprüfungen sind getrennte Nachweise. Für den späteren echten Android-Anschluss fehlen noch die freigegebene technische API-Dokumentation und dessen eigene Implementierung und Abnahme. [Verbindlicher Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) · [API-Unterlagen](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md).

Stand: 3. Dezember 2026. **Für die Nutzung des experimentellen Portalzugangs mit echten Zugangsdaten steht die Sicherheitsfreigabe aus.** Die bisherigen Prüfungen verwenden künstliche Daten.

Eine Anzahl bestandener Tests ist kein Maß für die Wahrscheinlichkeit eines Angriffs. Ein funktionierender Installer, Verschlüsselung oder eine MIT-Lizenz bestätigt auch keine allgemeine Sicherheit oder DSGVO-Konformität. Die folgenden Grenzen und Nachweise gelten für den jeweiligen geprüften Paketstand; spätere Änderungen benötigen eine erneute Bewertung ihres betroffenen Umfangs.

## Was geschützt werden muss

- Portal-Anmeldung und die während eines bewussten Abrufs verwendete Berechtigung. Die eigene Oberfläche fragt kein Portalpasswort ab und legt es nicht ab. Der experimentelle Browsertransport kann dennoch rohe Protokollnachrichten mit Anmeldedaten im RAM verarbeiten; diese Grenze ist unten beschrieben. Zugangsdaten dürfen nicht an unbekannte Ziele gelangen.
- Zählpunkt, Verbrauchsverlauf und freiwillige Vertragsangaben. Andere Haushalte, Beispiele und verspätete Antworten dürfen den eigenen Bestand nicht verändern.
- Speicherwahl und Löschung. Ein Fehler oder eine konkurrierende Instanz darf weder eine nicht erfolgte Speicherung bestätigen noch gelöschte Werte unbemerkt zurückbringen.
- Programmherkunft und Start. Der vorgesehene Einstieg muss geprüfte Programmdateien verwenden und darf keine zusätzlichen Laufzeitmodule aus manipulierten Startvariablen laden.

Geprüft werden insbesondere fremde Webseiten gegen den lokalen Server, manipulierte Antworten, falsche Sitzungen, unterbrochene Schreibvorgänge, parallele Zugriffe, veränderte Programmdateien und beeinflusste Startumgebungen. Bereits kompromittierte Betriebssysteme, Schadsoftware mit denselben Benutzerrechten, Administratorzugriff und ein unbeaufsichtigt entsperrtes Gerät bleiben eigenständige Risiken. Der lokale Dateischutz bildet keine zusätzliche Berechtigungsgrenze zwischen Anwendungen desselben Windows-Kontos.

## Freigabepunkte und derzeitiger Stand

| Punkt | Vorhandener Nachweis | Was noch fehlt |
| --- | --- | --- |
| Begrenzter lokaler Server | Sitzungs-, Host-/Origin-, CSRF-, Größen-, Race- und UI-Fehlertests mit künstlichen Daten | Unabhängige Prüfung der vollständigen ausgelieferten Anwendung |
| Begrenzung und Abschluss der Browserbeobachtung | Enger Fetch-Filter, Anbindung nur während Erkennung/Abruf, geprüfte Abschaltung und Detach; zusätzlicher Abbruchfehler korrigiert. 34 Browsertests und insgesamt 341 JavaScript-Tests bestanden; reale Chromium-Fixtures prüfen Filter und Ereignisreihenfolge mit künstlichen lokalen Anfragen | Synthetische Prüfungen ersetzen weder unabhängiges Audit noch echten Portaltest. Siehe [aktuellen Prüfbefund](SECURITY-REVIEW.md#anmeldeweg-eingegrenzt-und-beispielablauf-geprüft-3-dezember-2026). |
| Speicherung und Löschung | Tatsächliche DPAPI-/Keystore-Prüfungen; zusätzlich 62 überwachte Adapteraufrufe am produktiven Windows-KnownFolder mit ausschließlich künstlichen Daten, Wiederöffnung, Revisionskonflikten und Löschung | Zusätzliche Betriebssystem-/Benutzerkonstellationen, vollständiger installierter Bedienablauf am Produktionspfad und physische Android-Geräte |
| Windows-Start | Startangriff reproduziert und durch vorgeschalteten nativen Einstieg behoben; 13 Regressionstests bestanden; neues Paket mit 25 Dateien installiert, repariert und deinstalliert | Weitergehende unabhängige Prüfung und vertrauenswürdige Herausgebersignatur; kein Schutzversprechen gegen Schadsoftware mit denselben Benutzerrechten |
| Installierter Simulationslauf | Öffentlicher nativer Einstieg startete die Simulation und endete mit Exit 0; eigenes temporäres Profil entfernt, Historie blieb abwesend | Die sichtbare Bedienprüfung wurde vor Screenshot und Klicks gestoppt, weil Computer Use die Browseradresse nicht zuverlässig bestimmen konnte. Diagramm, Schrittfolge und Schließknopf sind dadurch nicht visuell bestätigt. |
| Gerenderter Beispielablauf | Neuer eigenständiger Headless-Browsertest: vier vollständige Szenarien einschließlich Bestätigung, Diagramm, Hinweisen, Löschdialog, Abbruch, verspäteten Antworten, Vertrag, Agent, Speicherwahl und Wiederöffnung. Drei Screenshots visuell geprüft; keine externen Seitenanfragen oder persönlichen Speicherzugriffe | Der zusätzliche Speicheradapter ist künstlich; dieser Nachweis ersetzt keine neue DPAPI-Abnahme oder Bedienung eines installierten Windows-Fensters. |
| Programmherkunft | Lokale Paketprüfsummen und Dateihashes; gebündelte Node-Laufzeit mit geprüfter Herausgebersignatur | Vertrauenswürdige Herausgebersignatur der App sowie nachvollziehbarer sicherer Veröffentlichungs- und Aktualisierungsweg |
| Laufzeiten und Abhängigkeiten | Festgelegte Node-Version und gültige Herausgebersignatur; offizielle Sicherheitsmeldungen am 3. Dezember geprüft | Angekündigtes Node-Sicherheitsupdate und dessen Detailbewertung stehen aus; Browser-, Windows- und .NET-Patchstände sind nicht vollständig geprüft. Siehe den datierten Abgleich unten. |
| Portalberechtigung | Feste Leseziele, HTTPS-Zertifikatsprüfung, keine selbst ausgeführte Anmeldung, keine Passwortablage | Unabhängige Beurteilung dieses Portalverfahrens und seiner Berechtigungen; zulässiger Zugangsweg und aktuelles Betreiberprotokoll |
| Schutzumfang der Portal-Anmeldung | Der eigene Client bietet nur einen begrenzten Messwert-GET | Ein normales Portaltoken kann weitergehende Rechte haben. Der Client kann diese beim Anbieter nicht auf Nur-Lesen reduzieren. Eine offizielle eingeschränkte Lesefreigabe ist nicht belegt. |
| Browserprotokoll im Arbeitsspeicher | Portal-Tab während manueller Anmeldung nicht angebunden; enger Fetch-Filter statt allgemeiner Network-Beobachtung; keine eigene Passwort-/Cookieablage oder Protokollmitschnitte | Ein passendes Paket kann weiterhin Header und einen unerwarteten POST-Inhalt enthalten. Gewöhnliche Login-Anfragen anderer Endpunkte werden nicht erfasst; „Zugangsdaten verlassen niemals den Browserprozess“ wäre trotzdem falsch. Das Verfahren braucht eine unabhängige Prüfung. |
| Unabhängige Sicherheitsprüfung | Interne Quellprüfung und lokale Angriffstests | Ein unabhängiges Audit ist nicht erfolgt. Zusätzliche Agentenprüfungen innerhalb derselben Entwicklung sind kein externes Audit. |

Vor einem echten privaten Anmeldetest müssen mindestens die offenen Befunde im vorgesehenen Start- und Anmeldeweg bewertet und relevante Korrekturen am tatsächlich verwendeten Paket bestätigt sein. Bekannte kritische oder schwerwiegende ausnutzbare Fehler im freizugebenden Umfang dürfen nicht offenbleiben. Die verbleibenden Berechtigungs- und Systemrisiken müssen verständlich erklärt sein; eine bloße Testzahl oder Prozentangabe hebt diese Bedingung nicht auf. Die anschließende Anmeldung führt ausschließlich der Nutzer selbst aus.

Die Tabelle enthält auch Anforderungen an die spätere Veröffentlichung. Für einen begrenzten privaten Versuch mit selbst gebautem und per Hash identifiziertem Paket sind eine öffentliche Herausgebersignatur, sämtliche Zielplattformen oder alle österreichischen Betreiber keine pauschalen technischen Vorbedingungen. Der aktuelle Meilenstein und seine vier konkreten Voraussetzungen stehen im [Projektziel](PROJEKTZIEL.md#nächster-meilenstein-begrenzter-privater-windows-test).

Eine breite öffentliche Freigabe erfordert darüber hinaus den belegten Datenweg, reale Plattformprüfungen, ein Sicherheitsmelde- und Updateverfahren und die für den konkreten Betrieb erforderliche Datenschutzprüfung. Quellcode zur Prüfung und ausdrücklich begrenzte Simulationen sind davon zu unterscheiden.

## Nachgewiesener Startbefund

Der bisherige `windows/Launcher.cs` läuft unter .NET Framework. `APPDOMAIN_MANAGER_ASM` und `APPDOMAIN_MANAGER_TYPE` können bereits vor `Main` zusätzlichen verwalteten Code aktivieren. In einer isolierten Fixture blieben Starter und geprüftes Nutzdatenfile unverändert; der künstliche Zusatzcode lief trotzdem vor der Dateiprüfung. Das benötigt Kontrolle über die Startumgebung und eine ladbare Assembly, zeigt keine Rechteausweitung und ist kein Nachweis eines Angriffs auf diesen Rechner.

Ein Filter innerhalb von C#-`Main` käme dafür zu spät. Der neue native Einstieg `EnergieAgentAustria.exe` wirkt deshalb vor dem Start der verwalteten Laufzeit: Er startet ausschließlich den per Hash geprüften internen `EnergieAgentAustria.Launcher.exe`, hält dessen Datei gegen Änderung und löscht Laufzeit-Overrides aus dem ausdrücklich zusammengestellten Umgebungsblock. Zusätzliche DLLs oder `*.exe.config` im Programmhauptordner verhindern den Start. [Microsoft: AppDomainManager](https://learn.microsoft.com/en-us/dotnet/api/system.appdomainmanager?view=netframework-4.8.1) · [Microsoft: CreateProcessW](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw)

Alle 13 Tests dieses Einstiegs bestanden, darunter der tatsächliche CLR-Angriff mit und ohne nativen Schutz, manipulierte Dateien, zusätzliche Konfiguration, umgeleitete Pfade und gehaltene Dateisperren. Der vollständige Python-Lauf umfasste 170 Fälle: 167 bestanden, drei wurden übersprungen. Diese Ergebnisse beheben den beschriebenen Befund; sie ersetzen weder eine unabhängige Prüfung noch die noch fehlende Freigabe des Portalverfahrens.

## Abgleich der Laufzeit am 3. Dezember 2026

Das geprüfte Windows-Paket bündelt **Node.js 24.23.0 x64**. Der [offizielle Downloadindex der 24er-Reihe](https://nodejs.org/dist/latest-v24.x/) führt derzeit diese Version vom 30. November. Die [Ankündigung vom 2. Dezember](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) nennt jedoch Sicherheitskorrekturen auch für 24.x mit höchster Schwere **HIGH**, vorgesehen am oder kurz nach dem **9. Dezember 2026**. Details und eine korrigierte Version sind im geprüften Stand noch nicht veröffentlicht. Das ist kein nachgewiesener Exploit dieser App und keine Grundlage, ihre Betroffenheit auszuschließen.

Für die Freigabe bleibt deshalb die tatsächliche Veröffentlichung samt Detailbewertung offen. Anschließend sind eine geeignete korrigierte Version, ihr offizieller Archivhash und ihre Herausgebersignatur zu prüfen, der Build gezielt zu aktualisieren und die betroffenen Tests am neuen Paket auszuführen. Das Kalenderdatum allein erfüllt diese Bedingung nicht; es wurde weder ein zukünftiger Patch behauptet noch eine ungeprüfte Ersatzlaufzeit eingebaut.

Die lokale Inventur unterscheidet folgende Bestandteile:

| Bestandteil | Auslieferung und derzeitige Grenze |
| --- | --- |
| Node.js | Gebündeltes `node.exe` mit zugehöriger vollständiger Lizenzdatei; Hash und Signatur geprüft. Das ist noch kein vollständiger Schwachstellenabgleich aller eingebetteten Komponenten. |
| Nativer Windows-Starter | Eigener C++-Code mit statisch eingebundener MSVC-Laufzeit; Werkzeugketten- und Laufzeitprüfung sowie nachvollziehbare Erneuerung bleiben Teil der Freigabe. |
| Verwalteter Starter und Speicherhelfer | Eigene C#-Programme; verwenden das vorhandene Windows-.NET-Framework. Dessen aktuelle Betriebssystemupdates sind durch den Pakettest nicht belegt. |
| Chrome oder Edge | Wird vom System verwendet und nicht mitgeliefert. Am 3. Dezember wurde die vorhandene Chrome-Datei als Version **158.0.8127.108** mit gültiger Signatur geprüft; das entspricht dem [offiziellen Stable-Update vom 1. Dezember](https://chromereleases.googleblog.com/2026/12/stable-channel-update-for-desktop.html). Dies ist ein datierter Versionsabgleich, kein dauerhafter automatischer Patchschutz oder Audit sämtlicher Browserfunktionen. Edge wurde nicht erneut geprüft. |
| Windows 11 | Systembibliotheken und DPAPI werden verwendet. Die erfolgreiche lokale Funktionsprüfung ist kein vollständiger Audit des Rechners. |

Dieser Abgleich gilt für das Windows-Paket. Er ist weder ein Audit des Betriebssystems noch eine aktuelle Sicherheitsfreigabe von Android/WebView oder anderen Zielplattformen. Bestehende Testpakete bleiben als datierte interne Prüfarbeitsstände erhalten; sie werden nicht durch die neue Bewertung rückwirkend als freigegeben bezeichnet.

Die technischen Einzelprüfungen und ihre Grenzen stehen in [SECURITY-REVIEW.md](SECURITY-REVIEW.md), die Speicherorte in [PRIVACY.md](../PRIVACY.md). Dieses Dokument ist eine nachvollziehbare Freigabegrundlage, kein Sicherheitszertifikat.

## Vorbereitete Anfrage zum erlaubten Datenweg

Dieser Entwurf wurde **nicht versandt**. Er enthält keine persönlichen Kennungen oder Zugangsdaten. Die [Nutzungsbedingungen der Wiener Netze](https://www.wienernetze.at/de/nutzungsbedingungen) wurden am 3. Dezember 2026 geprüft; daraus wurde keine ausdrückliche Freigabe des experimentellen Portalverfahrens abgeleitet.

**Betreff: Privater lokaler Abruf eigener Smart-Meter-Verbrauchswerte**

Guten Tag,

ich möchte meine eigenen Verbrauchswerte vom Vortag mit der lokalen Open-Source-Anwendung „Energie Agent Austria“ auswerten. Die Anmeldung würde ich selbst im offiziellen Smart-Meter-Portal vornehmen. Die Anwendung soll anschließend ausschließlich die Messwerte meines ausdrücklich bestätigten Zählpunkts lesen, keine Konto- oder Vertragsänderungen ausführen und keine Daten an eine Projektcloud oder einen KI-Dienst übertragen. Sie würde keinen eigenen Passwortspeicher führen, beim experimentellen Abruf aber vorübergehend die Berechtigung der bestehenden Portalsitzung verarbeiten.

Ist eine solche lokale automatisierte Übernahme über das Portal für die private Nutzung zulässig? Welche Bedingungen und Abrufgrenzen gelten dafür? Falls dafür ausschließlich die Kund*innen-API vorgesehen ist: Gibt es einen dokumentierten Freigabeweg für private Nutzer einer quelloffenen Desktop-/Mobil-App mit auf Lesen beschränkten Berechtigungen sowie Testdaten oder eine Testumgebung ohne echte Haushaltskonten?

Vielen Dank für Ihre Auskunft.

Diese Klärung betrifft zunächst den privaten Versuch. Eine spätere öffentliche Verteilung und weitere Netzbetreiber benötigen jeweils eine eigene Bewertung des vorgesehenen Zugangswegs.
