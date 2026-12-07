# Nach der Wiener-Netze-Freigabe

> **Aktueller Status, 7. Dezember 2026:** Der Nutzer hat die API-Freigabe gemeldet. Frühere INACTIVE-Meldungen weiter unten sind historische Stände. Das Android-Paket 0.17.67 bleibt ohne echten Abrufpfad; Freigabeumfang, Anmeldeprofil und Geräteabnahmen sind offen. Maßgeblich für die nächsten Schritte ist der [neue Pilotplan](PILOTPLAN-NACH-API-FREIGABE.md). Es wurde noch kein Echtabruf gestartet.

> **Ergänzung 0.17.64, 6. Dezember 2026:** Nativer begrenzter API-Transport, strenger JSON-Decoder, getrennter verschlüsselter Pilot-Vault und interne simulierte Gesamtkette sind vorbereitet. Die App besitzt weiterhin keine INTERNET-Berechtigung. Produktiv-Factory, offizielle native Anmeldung, echter Historien-/Jobpfad und deren Geräteabnahme bleiben offen. Die Application ist weiterhin INACTIVE. [Prüfung und Grenzen](PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md).

Stand: 5. Dezember 2026, Vorbereitung für 0.17.49. Die folgenden Punkte sind offene Abnahmeschritte. Eine Portal-Application mit Status ACTIVE belegt noch keinen funktionierenden Verbrauchsabruf unserer App.

## Was heute funktioniert

Einrichtung, Bestätigung, lokale Auswertung, verschlüsselte Beispielhistorie und Sicherung werden mit erfundenen Daten geprüft. Der getrennte Zugangsspeicher wird bislang mit Testwerten erprobt. Die Android-Test-App hat weiterhin keine INTERNET-Berechtigung. Sie meldet sich nicht bei Wiener Netze an. „Einmalig speichern“ speichert bereits geladene Beispieltage; es ist keine Freigabe für tägliche Abrufe.

## Schritte zum ersten echten Pilotbetrieb

1. **Zugang und Freigabe abgleichen.** ACTIVE-Status, API-Version, technische Dokumentation, zulässige Nutzung und persönliche Datenberechtigung bestätigen. Prüfen, ob die Freigabe nur den privaten Pilot oder eine verteilte Open-Source-App umfasst. Wiener-Netze-Zugang und freiwilliger Zusatzagent behalten getrennte Berechtigungen. Keine Schlüssel in Chat, Quellcode, Screenshots oder Auditmappe übertragen.
2. **Offiziellen Anmeldeweg festlegen.** Das tatsächlich unterstützte Anmeldeverfahren, Scopes, Redirect-Adressen, Token-Erneuerung, Widerruf, API-Key-Header, Quoten und Fehlercodes prüfen. Eine öffentlich ausgelieferte App kann ein gemeinsames fest eingebautes Client-Secret nicht geheim halten. Anmeldung über den Systembrowser und Authorization Code mit PKCE sind für öffentliche native Clients der Standard, müssen aber vom konkreten Anbieter unterstützt sein. Wenn das nicht möglich ist, braucht es eine ausdrücklich freigegebene Alternative. Keine automatische Cloud-Einführung und keine Passwortabfrage durch eine nachgebaute Portalseite.
3. **Echten Anschluss ergänzen.** Native HTTPS-Übertragung mit begrenzten Zieladressen, Zeit- und Größenlimits bauen. Echte Token und API-Schlüssel getrennt mit Keystore schützen, nicht an JavaScript, Protokolle oder Sicherungen geben. Erneuerung, Abmelden, Widerruf und vollständige Löschung prüfen. Die bestehende Demo erhält dadurch nicht stillschweigend Netzrechte.
4. **Zählpunkt und Daten prüfen.** Nutzer bestätigt seinen tatsächlich berechtigten Zählpunkt. Einheiten, Qualitätskennzeichen, Nachlieferungen, korrigierte Werte und Sommer-/Winterzeit mit 92, 96 oder 100 Viertelstunden testen. Keine fehlenden Werte als Nullverbrauch darstellen.
5. **Kleinen echten Test durchführen.** Mehrere Tage mit dem offiziellen Portal vergleichen. Falsche Zuordnung, abgelaufenen Zugang, Offlinezeiten, Neustart, Unterbrechung, Sicherung und Löschung testen. Einen kontrollierten Netzwerkmitschnitt sowie die Abwesenheit von Geheimnissen in Protokollen belegen. Erst danach weitere freiwillige Haushalte aufnehmen.
6. **Öffentliche Ausgabe abnehmen.** Dauerhafte Herausgebersignatur und App-Kennung, Updatepfad, Datenschutzhinweise, Sicherheitsmeldeweg, verständliche Einwilligungen sowie Bedienung mit älteren Menschen und TalkBack abschließen. Weitere österreichische Netzbetreiber benötigen jeweils einen eigenen geprüften Adapter und zulässigen Datenzugang.

## Wann Hilfe vom Nutzer nötig ist

Zunächst genügt der Status der Application und gegebenenfalls ein offizieller Dokumentationslink. Für den ersten echten Pilot meldet sich der Nutzer selbst beim offiziellen Anbieter an. Zugangsdaten bleiben auf seinem Gerät. Ein erfolgreicher Beispieltest ersetzt diesen Nachweis nicht.

## Primärquellen

- Wiener Netze beschreibt Export und Kunden-API im [Smart-Meter-Webportal](https://www.wienernetze.at/smart-meter-webportal). Das ist keine Bestätigung unserer individuellen Freigabe.
- [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252) beschreibt Systembrowser und Grenzen eingebauter Geheimnisse in nativen Apps, insbesondere Abschnitte 8.5 und 8.12.
- [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700) verlangt PKCE für öffentliche Clients mit Authorization Code; die Unterstützung muss mit dem Anbieter abgeglichen werden.
