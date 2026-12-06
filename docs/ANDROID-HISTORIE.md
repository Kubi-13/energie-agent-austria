# Gespeicherte Beispielhistorie und tägliche Android-Aufgabe

Arbeitsstand 0.17.46, 5. Dezember 2026. Die tägliche Beispielaufgabe stammt aus 0.17.45; neu ist ihre getrennte [Historiensicherung](ANDROID-HISTORIENSICHERUNG.md). Nur erfundene Verbrauchswerte. Keine echten Zugangsdaten, keine Cloud und keine Anfrage an einen Netzbetreiber. Der Wiener-Netze-Echtzugang bleibt gesperrt. Frühere Prüfberichte gelten jeweils nur für ihr bezeichnetes Paket.

## Einfacher Ablauf

1. Auf der Willkommensseite „Mit Beispieldaten ausprobieren“ öffnen.
2. Unter „Daten & Verbindung“ den Wiener-Netze-Beispielanschluss öffnen, einen erfundenen Zähler wählen und bestätigen.
3. „Beispielhistorie auf diesem Gerät“ öffnen und „Speichern und täglich aktualisieren“ wählen. Diese Aktion speichert den bestätigten Beispielverlauf und erlaubt die tägliche Beispielaufgabe. Ohne diese Auswahl oder die bewusst bestätigte Wiederherstellung einer Historiensicherung bleibt die Demo flüchtig.
4. In der Übersicht den Verbrauchsverlauf öffnen und einen gespeicherten Tag auswählen. Der lokale Agent verwendet dieselben geprüften Werte.
5. Nach erneutem Öffnen denselben Beispielzähler bestätigen. Sein gespeicherter Verlauf wird geladen. Ein anderer Beispielzähler erhält diesen Verlauf nicht.

„Tägliche Aktualisierung ausschalten“ bewahrt den gespeicherten Verlauf und stoppt neue Hintergrundübernahmen. „Beispielhistorie löschen“ fragt nach und entfernt ausschließlich diesen getrennten Verlauf samt Schlüssel und eigener Hintergrundaufgabe. Haushaltsprofil, Verträge, Fotos und Testzugang haben eigene Speicherbereiche. Ein App-Ende schaltet eine bewusst erlaubte Hintergrundaufgabe nicht aus.

## Was täglich bedeutet

Die App meldet eine wiederkehrende Aufgabe beim Android JobScheduler an: 24 Stunden mit einem flexiblen Ausführungsfenster. Android entscheidet über den tatsächlichen Zeitpunkt. Bei fehlender Verbindung, Energiesparregeln oder Systembegrenzungen kann der Lauf später erfolgen; eine feste Uhrzeit wird nicht versprochen. [Android JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder).

Ohne Verbindung entstehen keine neuen Hintergrundmesswerte. Nach Rückkehr werden höchstens sieben verfügbare Vortage nachgeholt. Ältere Lücken werden nicht durch Nullwerte gefüllt. Doppelte Tage werden ersetzt statt addiert. Unvollständige Tage behalten ihren Datenstatus. Der vorhandene Stand bleibt auch nach App-Prozessneustart erhalten.

Nach „Beenden erzwingen“ kann Android Aufgaben unterdrücken, bis die App wieder geöffnet wird. Beim erneuten Start gleicht die App ihren eigenen Auftrag mit der gespeicherten Freigabe ab. Gerätehersteller können zusätzlich einschränken. Echte Langzeit-, Akkuspar- und Herstellerprüfungen bleiben eigene Abnahmen.

## Aufbewahrung und Verschlüsselung

Die feste Testfrist beträgt 30 Wiener Kalendertage. Das gilt auch für Vorwochenreferenzen: Ist ein Vergleichstag älter, wird er entfernt; der Agent meldet den fehlenden Vergleich. Bereinigt wird beim nächsten Öffnen oder Hintergrundlauf. Bei ausgeschaltetem Gerät oder durch Android blockierter Ausführung ist keine Löschung zu einer garantierten Sekunde möglich.

Die getrennte Datei `example-consumption-history-v1.enc` liegt im privaten NoBackup-Verzeichnis. AES-256-GCM schützt Inhalt und Änderungen; der eigene Schlüssel liegt unter `energie-example-history-v1` im Android Keystore. Abruffreigabe, Generation und Status werden zusammen mit dem Verlauf verschlüsselt gespeichert. Die eigene Haushaltsablage und der Testzugangsspeicher werden dafür nicht geöffnet.

Ein beschädigter Datensatz oder fehlender Schlüssel wird nicht still überschrieben. Atomare Speicherung und Rücklesen müssen vor einer Bestätigung gelingen. Eine Generationskennung und Abbruchprüfung verhindern, dass alte Abrufe nach Ausschalten, Löschen oder erneutem Einrichten Werte zurückschreiben. Die OS-Aufgabe erhält ausschließlich eine zufällige Generationskennung; weder Zählpunkt noch Werte oder Geheimnisse stehen in ihren Extras.

Die Android-Haushaltssicherung enthält diesen getrennten Beispielverlauf nicht. Ab 0.17.46 bietet **Verbrauchstage sichern** dafür eine eigene verschlüsselte Datei mit getrenntem Rettungscode. Sie enthält nur Beispielzähler und vorhandene Tages-/Vergleichswerte. Verträge, Fotos, Zugangsdaten, Freigaben, Generationen und Android-Aufträge werden nicht mitgenommen.

Auf dem neuen Android-Gerät führt **Gerät wechseln · Sicherung öffnen** durch Datei, Code und Bestätigung. Neue Übernahmen bleiben **pausiert**; erst die bewusste Aktion **Speichern und täglich aktualisieren** erlaubt dort neue Beispielübernahmen. Eine identische Wiederholung schreibt nichts und erhält die tägliche Einstellung des Zielgeräts. Abweichende vorhandene Verläufe werden nicht ersetzt oder vermischt. [Ablauf, Konflikte und Löschgrenzen](ANDROID-HISTORIENSICHERUNG.md).

Ein Gerätewechsel mit realer dauerhafter API-Historie braucht später einen ausdrücklich geprüften Sicherungsweg. Echte API-Daten dürfen nicht einfach durch Umschalten des Testprofils aktiviert werden.

## Berechtigungen und Grenzen

Für Netzstatus und über Neustarts gespeicherte Aufgaben kommen die normalen Android-Berechtigungen ACCESS_NETWORK_STATE und RECEIVE_BOOT_COMPLETED hinzu. Der JobService ist nur über die Systemberechtigung BIND_JOB_SERVICE erreichbar. INTERNET bleibt abwesend; ein vorhandenes WLAN wird in diesem Test nur als Netzstatus verwendet, während der eingebaute Fake-Transport Werte lokal erzeugt. [Android JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder).

Die bisherigen Kamera-, WebView-, Backup- und Dateigrenzen bleiben bestehen. Diese Erweiterung ist Android-spezifisch. Sie ist kein nativer Windows-/iPad-Hintergrunddienst, keine Echtzeitmessung, keine echte Kontofreigabe und keine Aussage über Hardware-Keystore auf jedem Gerät.


## Einmalig speichern ab 0.17.49

Nach dem Laden eines bestätigten Beispielzählpunkts können die bereits geladenen maximal sieben Tagpaare einmalig verschlüsselt gespeichert werden. Dafür ist keine tägliche Hintergrundfreigabe nötig. Eine neue Historie bleibt pausiert und erzeugt keinen Systemauftrag. Vorhandene tägliche Freigaben werden durch einmaliges Speichern nicht neu erteilt oder entzogen; die Oberfläche zeigt deren bestehenden Status. Ein fremder Beispielzähler ersetzt keine vorhandene Historie. Fehler und Abbruch dürfen keinen Teilerfolg hinterlassen. Die Funktion verarbeitet ausschließlich Beispieldaten, keine echten Wiener-Netze-Werte.

Die Android-Startseite führt auf Wunsch durch Beispielanschluss, bewusste Bestätigung und Übersicht. Danach folgen Agent und Sicherung. Der Assistent öffnet weder ein persönliches Haushaltsprofil noch die Kamera; der echte lokale Rechnungsscan bleibt ein getrennter Einstieg.
