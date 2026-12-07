# Nächster Schritt für den Wiener-Netze-Anschluss

> **7. Dezember 2026:** Der Nutzer meldet die API-Freigabe. Die Application muss daher nicht erneut als INACTIVE behandelt werden. Umfang und aktuelles Anmeldeprofil werden als nächster Schritt abgeglichen. Android 0.17.67 ist noch kein ausführbarer Echtanschluss. Siehe [aktuellen Plan und To-do-Liste](PILOTPLAN-NACH-API-FREIGABE.md); ältere Angaben unten bleiben datiert erhalten.

Stand: 5. Dezember 2026, Arbeitsstand 0.17.43. Die technische Dokumentation zu **WN_SMART_METER_API 1.0** liegt vor. Ein privater Kontoverknüpfungsweg wird darin beschrieben. Der [native Android-Beispielanschluss](ANDROID-WIENER-NETZE.md) ist vorbereitet. Ein echter Android-Abruf und eine Freigabe für eine öffentlich verteilte App sind damit noch nicht nachgewiesen.

OpenAPI, Swagger, RAML, die Postman-Sammlung und die Anleitung vom 3. November 2022 sind ausgewertet. Das praktische Postman-Beispiel verwendet `client_credentials` bei `log.wien`, danach Bearer-Token und `x-Gateway-APIKey` gegen `https://api.wstw.at/gateway/WN_SMART_METER_API/1.0`. Die Exporte widersprechen sich bei Grant, Scope, API-Key-Header, AND/OR-Sicherheit und GET-Body. Ein verbindliches Request-Profil und ein für öffentliche native Apps zulässiger Zugang bleiben zu klären. Die Originaldateien werden nicht in dieses öffentliche Quellarchiv übernommen.

Quellen, am 5. Dezember 2026 geprüft: [Wiener Netze zum Webportal und zur Kund*innen-API](https://www.wienernetze.at/smart-meter-webportal), [offizielles Entwicklerportal](https://api-portal.wienerstadtwerke.at/portal/).

## Was wir als Nächstes brauchen

API-Name und Version sind bekannt; benötigt werden jetzt die verbleibenden Bestätigungen. Passwörter, API-Schlüssel, Client-Secrets, Kundennummern und echte Zählpunkte gehören nicht in einen Chat, ein GitHub-Issue oder das Quellarchiv. Für eine Statusmeldung genügen Angaben wie „Anwendung angelegt“ oder „Verknüpfung bestätigt“.

| Benötigte Angabe | Wofür sie erforderlich ist |
| --- | --- |
| Verbindliches Request- und Antwortprofil zu Version 1.0 | Exportwidersprüche klären; tatsächliche Listenform und Token-/Headerkombination bestätigen. |
| Erlaubtes Anmeldeverfahren für eine verteilte Android-App | Die Anmeldung sicher umsetzen. Ein gemeinsames vertrauliches Entwicklergeheimnis kann in einer ausgelieferten App nicht geheim bleiben. |
| Umfang der bestehenden Freigabe | Persönlichen Testzugang und Zulässigkeit für weitere Haushalte beziehungsweise eine veröffentlichte Open-Source-App unterscheiden. |
| Bestätigung, Auswahl und Widerruf je Zählpunkt | Jeder Haushalt gibt ausschließlich den eigenen Zähler frei und kann den Abruf beenden. |
| Zulässige HTTPS-Ziele, Leserechte, Tokenablauf und Erneuerung | Eine begrenzte Verbindung mit verständlicher erneuter Anmeldung bauen. |
| Abruflimits, Zeit der Bereitstellung und Regeln für Nachfragen | Den täglichen Abruf und schonende Wiederholungen planen. |
| Vollständig anonymisierte Antworten, Einheiten/OBIS und Zeitgrenzen | `zaehlpunktnummer` für Stammdaten ist lokal berichtigt; `$rootArray` bleibt eine unbestätigte Exportform. Die PDF nennt Datumsformat, Viertelstunden und VAL/EST, aber keine vollständigen Zeit-/Einheitenregeln. |
| Vorhandene Testumgebung | Den vollständigen Ablauf vor einem echten Haushaltsversuch erproben. |

## Kurzer Anfragetext

Dieser Text ist vorbereitet und wurde nicht versandt. Eine Anfrage erfolgt erst durch den Auftraggeber oder nach einem ausdrücklichen Sendeauftrag.

> Guten Tag,
>
> für unser kostenloses MIT-Open-Source-Projekt „Energie Agent Austria“ liegt eine Freigabemitteilung zur Smart-Meter-API vor. Wir möchten zunächst eine Android-Anwendung entwickeln, in der ein Haushalt seinen eigenen Stromzählpunkt bestätigt und Verbrauchswerte zur lokalen Auswertung freigibt.
>
> Die Unterlagen zu WN_SMART_METER_API 1.0 liegen vor. Bitte bestätigen Sie den aktuellen persönlichen Kontoverknüpfungsweg und das verbindliche Token-, Header- und Antwortprofil. Die Exporte unterscheiden sich darin; eine vollständig anonymisierte Beispielantwort wäre hilfreich.
>
> Welches Anmelde- und Freigabeverfahren ist für eine öffentlich verteilte native App vorgesehen? Unterstützen Sie Public Clients mit Authorization Code und PKCE? Falls nur individuelle Client-Credentials vorgesehen sind: Welcher sichere Zugang je Nutzer oder Installation ist zulässig? Welche Leserechte, Ablauffristen, Widerrufsmöglichkeiten und Abruflimits gelten? Deckt die vorhandene Freigabe auch weitere Haushalte ab oder ist dafür ein zusätzlicher Antrag nötig? Ein gemeinsames Secret soll nicht verteilt werden.
>
> Gibt es eine Testumgebung? Welche Regeln gelten für Viertelstundenwerte, Datenlücken und nachträgliche Korrekturen?
>
> Bitte bestätigen Sie außerdem die Vorgaben für lokale Aufbewahrung, Export und verschlüsselte Sicherungen sowie die Bedingungen für einen unabhängig unter MIT entwickelten Client. Bitte übermitteln Sie keine persönlichen Zugangsdaten in einer ungeschützten Nachricht.
>
> Vielen Dank.

## Was wir danach selbst erledigen

Für die persönliche Verknüpfung beschreibt die Anleitung: Unter **Manage applications** eine vorhandene passende Application verwenden oder für **PROD → WN_SMART_METER_API (1.0)** anlegen. Nach Bereitschaft der Anwendung verlangt die Supportvorlage Application-ID, Application-Name und die E-Mail-Adresse des Smart-Meter-Kontos. Diese persönlichen Felder ergänzt der Nutzer nur in seiner eigenen Nachricht an den offiziellen Support. Application-ID und API-Schlüssel sind unterschiedliche Angaben. Aktuelle Menüs und den eigenen Freigabestatus bestätigen; es wird keine Bearbeitungszeit zugesagt und kein Antrag automatisch versandt.

1. Dokumentation und Freigabeumfang abgleichen; erlaubte Verbindungsziele und Rechte festlegen.
2. Künstliche Antworten in Vertragstests übernehmen, einschließlich Fehlern und Zeitumstellung.
3. Anmeldung, geschützte Zugangsspeicherung, Widerruf und Abruf unter Android entwickeln. Die bisherige Offline-Testapp erhält durch diese Checkliste keine zusätzlichen Rechte.
4. Erst danach einen begleiteten Versuch mit einem ausdrücklich bestätigten eigenen Zählpunkt vorbereiten. Die persönliche Anmeldung übernimmt der Nutzer.
5. Den echten Wertvergleich zum Portal und den vollständigen Fehler-/Löschablauf dokumentieren, bevor die Verbindung als unterstützt erscheint.

Der [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) hält die übrigen Etappen fest. Die [lokale Prüfung 0.17.42](PRUEFUNG-WIENER-NETZE-0.17.42.md) beweist ausschließlich den künstlichen Ablauf, nicht die tatsächliche Anbieterfreigabe oder Live-Kompatibilität.
