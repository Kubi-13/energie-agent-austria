# Anschlussprüfung 0.17.51: Nachweise und Grenzen

Stand: 6. Dezember 2026. **Zwischenstand im aktiven Android-Pilotziel**, keine abgeschlossene Echtbetriebsfreigabe und noch kein vollständiger synthetischer NÖ-Verbrauchshistorienadapter.

Das gebaute Android-Testpaket trägt Kennung `at.energieagent.austria.test`, Version `0.17.51-test`, Versionscode `17051`. SHA-256: `8f5cb996651cd10d1f1386004334a7c8f03a6bc3c44ab6c6a823d2ead364647d`. Lokales Testzertifikat, keine öffentliche Herausgebersignatur. Weiterhin keine INTERNET-Berechtigung. Keine bestehende private Test-App dieser Kennung unbesehen ersetzen.

## Beobachtet

- **809/809 JavaScript-Tests bestanden.** Vollständige lokale Suite mit Loopback-Begrenzung, einschließlich Anschlussmodell, Angriffs-/Isolationsfällen und neuem beschleunigtem synthetischem Pilot.
- **150 native JVM-Prüfungen bestanden.** Keine neue reale Zugangsspeicherung oder Transportbehauptung aus diesen Prüfungen.
- **38 Python-Prüfungen bestanden, 1 übersprungen** von 39. In der Sitzung fehlte die Windows-Berechtigung zum Erzeugen symbolischer Links für einen Pfadtest.
- **6 neue Offline-Browserfälle** für tatsächliche Android-Boot-/DOM-/CSS-Dateien bestanden: Wien, Netz NÖ, tägliche/monatliche Hinweise, unbekanntes Modell, Widersprüche, Betreiberwechsel, kalter Neuaufbau, unveränderte Profile und Demo-Isolation. Primäraktionen waren bei 360 × 705 und großer Schrift sichtbar, mindestens 44 px hoch und frei von der festen Navigation. Ein entdeckter horizontaler Textüberlauf wurde korrigiert.
- **9 Demo-Browserregressionsfälle bestanden.** Diese überlappen frühere Abläufe und werden nicht zu einer künstlichen Gesamttestzahl addiert. Native Ports sind im Browser simuliert.
- **35 native Prüfungen auf dem neu erstellten Android-16/API-36-Emulator bestanden**, einschließlich tatsächlicher MainActivity, installierter Webdateien, nativer Verschlüsselung, Profil-Canaries, Anschlussprüfung und Freigabeübung. Der neue Anschlussfall prüft freiwillige Hinweise, widersprüchliches IMS/Viertelstunden, monatliche Lieferung, Wechsel Wien → Netz NÖ → Wien ohne Übernahme der falschen Zählpunktzuordnung und ohne Profil-Schreibvorgang. Testinstrumentierung danach entfernt.

Die Hinweise sind weder Autorisierung noch automatisch beobachtete Fähigkeiten. Der neue reine Fachbaustein führt keine Netzwerk- oder Speicheraufrufe aus; Zählpunktkennungen werden nicht in dessen Ergebnis oder Fehlertext wiederholt. Eine Auswahl kann keine Verbindung, Imports oder Livewerte aktivieren. Zusätzliche Angaben bleiben in der Sitzung. Die eigene bestätigte Anschlussvorbereitung behält ihren bestehenden geschützten Speicherweg.

## Beschleunigter synthetischer Pilot

Fünf zusätzliche Testgruppen verwenden je einen frischen RAM-/VM-Kontext für Wien und Niederösterreich. Je Szenario werden 14 Wiener Messtage vom 19. Oktober bis 1. November 2026 einschließlich des 100-Viertelstunden-Tages simuliert: 1.348 Viertelstunden, 46 Abrufaufrufe, 28 Übergaben und 17 unterschiedliche RAM-Revisionen. Offlinezeiten, Nachholen, Duplikate, L3 → L2 → gemessen bei gleicher Menge, Abbruch, verspätete Antwort, simulierter Zugangsablauf, fehlender Tag und vorsichtiger Agent sind enthalten. Beobachtet: keine Netzwerk-, Speicher- oder Timeraufrufe im instrumentierten Fachkontext.

Die Tage werden **beschleunigt simuliert**, nicht 14 reale Tage beobachtet. Als Datenquelle dient ausschließlich der generische Beispielpfad `example`. Keine Wiener API wird als NÖ-Quelle ausgegeben, und es wird kein tatsächliches NÖ-Antwortformat behauptet.

WebCrypto-Rundläufe weisen manipulierte Dateien und falsche Codes zurück. Die bestehende Wiener Beispielhistorien-DTO überträgt 14 Tage. Für NÖ sind Anschlussangaben und generisch verschlüsselte Beispieltage geprüft; **eine vollständige NÖ-Verbrauchshistorien-DTO samt nativer App-Wiederherstellung ist damit nicht implementiert oder belegt**. Dieser Befund ist eine konkrete weitere Aufgabe, keine bestandene Abnahme des vollständigen NÖ-Piloten.

## Weiterhin offen

Echter Android-Transport und zulässige Anmeldung, echter eigener Zugangsspeicher, reale eigene Historie/Jobs, verbindliche tatsächliche Fristen, physische Geräte-/Netzwerkmitschnitt-/Updateabnahmen und berechtigter Echtpilot bleiben Teil des [vollständigen sechs Schritte umfassenden Ziels](ANDROID-PILOT.md). Die Application ist nach Nutzerrückmeldung weiterhin INACTIVE beziehungsweise ohne neue Antwort. Netz NÖ benötigt einen eigenen belegten zugelassenen Datenweg. Der neue Anschlusscheck allein schließt diese Aufgaben nicht ab.

Eine physische Prüfung erhält gesonderte, paketgebundene Belege in der lokalen Auditmappe. Emulatorbelege werden nicht als Handy-, Kamera-, OEM-Energiespar- oder Betriebssystem-Netzwerkmitschnitt ausgegeben. Die Cloud bleibt getrennt; keine Konten, Verträge, Betreiberabrufe oder Cloud-Dienste wurden durch diese Etappe eingerichtet.
