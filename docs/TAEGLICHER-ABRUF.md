# Tägliche Abrufe vorbereiten

**Aktueller Stand 0.17.45:** Android hat nun eine eigene verschlüsselte Beispielhistorie und persistente tägliche Systemaufgabe. Die folgenden älteren RAM-Koordinatorabschnitte bleiben historisch; ein echter Providerzugang ist weiterhin gesperrt. [Android-Ablauf](ANDROID-HISTORIE.md) · [Prüfung](PRUEFUNG-HISTORIE-0.17.45.md).


Arbeitsstand: 0.17.44, 5. Dezember 2026. Dieser Schritt bereitet den Ablauf **mit erfundenen Daten** vor. Er aktiviert weder einen echten Betreiberzugang noch einen Android-Hintergrunddienst.

## Zweck

Ein Haushalt soll nach einer erteilten Freigabe seine verfügbaren Werte automatisch wiederfinden. Das schließt fehlendes Internet, verspätete Daten, eine abgelaufene Anmeldung, einen App-Neustart und den Widerruf ein. Der neue kleine Koordinator trennt diese Ablaufregeln von einem späteren echten Netzwerkadapter.

## Begrenzter Beispielumfang

`daily-read.js` ist ein lokales Rechenmodul mit austauschbarer Uhr und Lese-/Übergabefunktion. Es besitzt keine Timer, Netzwerkfunktion, Geheimnisspeicherung oder native Schreibrechte. Es darf zunächst ausschließlich die Quelle **example** starten, nach ausdrücklicher Bestätigung. Echte Zählpunktkennungen und Betreiberquellen werden abgewiesen.

Eine bewusste Prüfung mit `tick({online:true})` bearbeitet höchstens sieben fällige Wiener Kalendertage. Die Reihenfolge beginnt beim Vortag. Derselbe vollständige Tag wird in der laufenden Beispielsitzung einmal übernommen. Nach Unterbrechungen ist das Nachholen auf das eingestellte Fenster begrenzt. Das ist keine Zusage, beliebig alte Verbrauchsdaten abzurufen.

Bei fehlender Verbindung findet kein Leseaufruf statt. Leere Antworten erzeugen keinen Nullverbrauch. Teilweise gelieferte Tage behalten ihre Lücken und können nach einer begrenzten Wartezeit erneut geprüft werden. Vervollständigte Tage ersetzen im Beispiel den vorhandenen Eintrag desselben Datums. Wiederholungen erhalten eine wachsende, begrenzte Wartezeit. Eine fehlende Freigabe verlangt einen neuen bestätigten Start. Beenden widerruft den lokalen Ablauf; spätere Antworten dürfen keine Übergabe mehr auslösen.

Der Status enthält ausschließlich den Ablaufzustand, die erledigten Datumsangaben, deren Anzahl und den nächsten möglichen Versuch. Zugangsdaten oder Bild-/Vertragsinhalte gehören nicht hinein. Die Beispielintegration hält ihre Ergebnisse ausschließlich im Arbeitsspeicher und übergibt sie bei Bedarf an den vorhandenen lokalen Agenten.

## Was damit noch offen bleibt

- Ein offiziell freigegebener realer Betreiberadapter mit bestätigter Anmeldeart, Leserechten und Transport.
- Dauerhaft geschützte, mit dem einen Haushalt verknüpfte Abrufstände und Zugangstoken, einschließlich Schema-/Updatepfad.
- Ein vom Android-System geeigneter Ausführungsweg für Hintergrundarbeit. Ein Timer in einer geöffneten Webseite ist kein belegter Abruf bei geschlossener App.
- Atomare beziehungsweise sauber bestätigte Übernahme in die native Historie, Abbruch während eines echten Speicherzugriffs und endgültige Löschung.
- Nachgelieferte Korrekturen bereits vollständiger Tage nach den Regeln des konkreten Betreibers. Der vorbereitete Beispielablauf behandelt vollständige Tage innerhalb der Sitzung als erledigt.
- Physische Geräte-, Akku-, Langzeit- und Netzwerkmitschnitttests des tatsächlichen Anschlusses.

Die [Anschluss-Checkliste](WIENER-NETZE-ANSCHLUSS-CHECKLISTE.md) beschreibt die noch fehlenden Unterlagen. Der [Veröffentlichungsplan](VEROEFFENTLICHUNGSPLAN.md) unterscheidet die Beispielvorbereitung und die spätere Freigabe für echte Haushalte.

## Archivierter lokaler Nachweis für 0.17.41

Der gezielte Hauptsatz besteht mit 377 JavaScript-, 27 Python-, 44 Host-JVM- und vier Browserprüfungen. Ein Python-Test für symbolische Links ist wegen fehlendem Windows-Recht übersprungen. Hinzu kommen sieben erfolgreiche Prüfungen des geänderten lokalen Dateiservers auf `127.0.0.1`. Insgesamt sind das **459 bestandene Prüfungen und ein übersprungener Fall**. Die 43 gezielten Prüfungen von Tagesanalyse, Agent, Koordinator und Beispielintegration sind bereits im JavaScript-Hauptsatz enthalten und werden nicht erneut addiert.

Geprüft sind unter anderem 92/100 Viertelstunden bei Zeitumstellung, eine 30-Tage-Unterbrechung mit höchstens sieben nachgeholten Tagen, leere Tage, Teilstand und Vervollständigung, Wiederholungen, Widerruf, Offline-Wechsel und verspätete Antworten. Die Ablaufprüfungen sperren Transport und native beziehungsweise Browser-Profilspeicherung; es gab dort keine Zugriffsversuche. Die Demo-Factory bietet nur eine flüchtige Historie und liest keine Fotos oder vorhandenen Haushalte.

Die Paketregression erkannte zunächst einen fehlenden Eintrag der neuen JavaScript-Datei in der nativen Android-Dateipolicy sowie eine noch alte Windows-Testdateiliste. Beide sind abgeglichen; der vollständige gezielte Hauptsatz besteht danach. Die native Policy erlaubt ausschließlich die neue lokale Programmdatei zusätzlich. Android erhält keine Netzwerkberechtigung oder neue externe URL.

Der Browsernachweis verwendet echte gebündelte HTML-/JavaScript-Dateien und Kryptografie, aber simulierte native Hosts und Dateiauswahl. Es wurde für diesen Schritt kein neues APK installiert, kein physisches Gerät verwendet und kein echter Betreiberzugang aufgerufen. Der letzte Android-Gerätenachweis bleibt 0.17.40. Der Code-Review ist eine interne begrenzte Entwicklungsprüfung und kein unabhängiger Gegenaudit.

## Ergänzung 0.17.42

Der Beispielkoordinator bleibt unverändert. Der korrigierte Python-Anschluss und seine Übergabe an den lokalen JavaScript-Agenten erhalten einen getrennten [synthetischen Nachweis](PRUEFUNG-WIENER-NETZE-0.17.42.md). Das aktiviert weder einen echten Android-Adapter noch einen Hintergrunddienst.

Der native Android-Beispielanschluss ab 0.17.43 besitzt eine getrennte Sitzung und einen bestätigten Zählpunkt. Er ist weiterhin kein Timer- oder Hintergrunddienst und verwendet den täglichen Beispielkoordinator nicht als echten Providertransport. [Android-Anschluss](ANDROID-WIENER-NETZE.md).

## Android-Kette 0.17.44

Der native Beispielanschluss ist jetzt an diesen Koordinator angeschlossen. Nach Bestätigung liest `readDayExample` nur das erlaubte Siebentagefenster. `wienernetze-platform.js` hält geprüfte Tages-/Referenzpaare, und `local-service.js` stellt diese Tage in Übersicht und lokaler Auswertung bereit. Die Abfrage wird bewusst in der offenen Demo ausgelöst. Kein Timer, kein Android-Hintergrundauftrag und keine echte Anbieteranfrage. Ein optionaler getrennter Testzugangsspeicher wird nicht in den Koordinator oder Haushalt kopiert.
