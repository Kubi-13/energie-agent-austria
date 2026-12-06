# Zwei Gerätetests für die Demo 0.17.2

Für den **Windows-Test** kannst du deine bereits aktualisierte Windows-11-VM verwenden. Für den **Android-Test** brauchst du ein separates Handy oder Tablet ab Android 8, auf dem die Test-App noch kein persönliches Profil enthält. Für beide Tests reichen Beispieldaten. Eine Anmeldung ist nicht nötig.

## Windows · Öffnet das Startmenü die installierte Demo?

1. Öffne deine Windows-11-VM. Trenne im VirtualBox-Fenster unter **Geräte → Netzwerk** den Netzwerkadapter der VM. Melde dich im Gast mit demselben Testbenutzer an, der den bestandenen Updatetest durchgeführt hat.
2. Prüfe im Gast die Version. Drücke **Windows-Taste + R**, gib `appwiz.cpl` ein und drücke die Eingabetaste. Unter **Programme und Features** sollte **Energie Agent Austria Demo** einmal mit Version **0.17.2** aufscheinen. Schließe dieses Fenster. Schließe auch eventuell offene Demoseiten im Browser.
3. Öffne **Start → Alle Apps** (je nach Windows-Version **Alle**). Gehe zu **E**, öffne gegebenenfalls den Ordner **Energie Agent Austria Demo** und klicke dort auf **Energie Agent Austria Demo**. So prüfst du genau die vom MSI installierte Verknüpfung.
4. Im Browser muss **Ein Tag im Beispielhaushalt** erscheinen. Prüfe, ob das Diagramm und die Hinweise sichtbar sind. Klicke **Beispieltag neu laden**. Erwartet wird **Beispiel geladen. Die Hinweise des Energie-Agenten sind bereit.** In der Adresszeile ist eine lokale Datei mit der Endung `EnergieAgentAustriaDemo/windows/demo/index.html` erkennbar. Ein Loginfenster oder eine Website wäre ein abweichendes Ergebnis.
5. Notiere Datum, Version, ob eine Browserauswahl nötig war und ob die Seite nach dem Klick funktioniert hat. Zwei Belege genügen: ein Bild des Eintrags unter **Alle Apps** und ein Bild der geöffneten Demo. Im VirtualBox-Menü **Anzeige** findest du die Funktion für ein Bildschirmfoto. Im abgelegten Beleg kannst du Benutzername und Pfad ausblenden. Bei einem Fehler genügt der Wortlaut der Meldung. Das erwartete Ergebnis ist kein Ersatz für die eigene Beobachtung.

**Falls du auch das Update wiederholen möchtest:** Beginne mit einem frischen, vom Netz getrennten Windows-11-x64-Testgast oder einer Kopie eines sauberen Sicherungspunkts. Binde aus der Auditmappe `Pruef-CD/EAA-Windows11-Updatetest.iso` als optisches Laufwerk ein. Öffne im Gast **Dieser PC → EAA_AUDIT → START.CMD**. Warte auf **BESTANDEN**. Mit **E** und der Eingabetaste kommst du zum Gastbericht `Windows11-Ergebnis.json`. Danach führe die Schritte 2 bis 5 oben durch. Auf der bereits aktualisierten VM kannst du direkt das Startmenü prüfen. Das CD-Skript erwartet für seinen Installationslauf einen leeren Ausgangszustand.

## Android · Bleibt ein altes Testprofil beim Update verborgen?

### Die beiden richtigen Dateien bereitlegen

Die Auditmappe enthält das neue APK. Das passende alte APK befindet sich im lokalen Buildarchiv des Projekts. Mehrere ältere Testpakete heißen gleich. Für diesen Vergleich sind die **vollständigen Dateiprüfsummen** entscheidend.

| Prüfstand | Datei relativ zum lokalen Projektordner | SHA-256 der Datei |
|---|---|---|
| Vorher · 0.17.1-test / 17001 | `artifacts/wiener-beispiel-android/Energie-Agent-Austria-Android-0.17.1-test.apk` | `9228853fe46d5432033323ea5c2e96cdb06cd368b962f59ab8b3d1b4e4694e47` |
| Nachher · 0.17.2-test / 17002 | `artifacts/android-0.17.2-gegenaudit/Energie-Agent-Austria-Android-0.17.2-test.apk` | `343a8cd885d5b50e292d01094121d51f0e887ab8e1c8ad071bc2da5b408f8c6d` |

Die Dateihashes lassen sich in PowerShell mit `Get-FileHash -LiteralPath 'Pfad zur APK'` anzeigen. Beide Originale tragen die Paketkennung `at.energieagent.austria.test`. Die Android-Signaturprüfung mit `apksigner verify --verbose --print-certs` hat für beide Signaturverfahren v2/v3 und denselben Zertifikatsfingerabdruck bestätigt: `44ee9fc0f6c8d57d3b73589cb78c1e63e25ad93b105e8dce64b89d4965b6a2f8` (SHA-256). Diese Pfade gehören zum lokalen Buildarchiv. Wenn das Alt-APK mit passender Prüfsumme fehlt, bleibt der historische Updateversuch offen.

### Auf dem Testgerät

1. Kopiere beide APK per USB in den Ordner **Downloads** des Testgeräts. Dafür genügt **Dateiübertragung**. Ein Entwicklerzugang ist nicht erforderlich. Schalte danach **Flugmodus** ein und kontrolliere, dass **WLAN** aus ist.
2. Öffne in der Dateien-App unter **Downloads** zuerst die Datei mit **0.17.1-test** im Namen und tippe **Installieren**. Falls Android eine Erlaubnis für APK aus dieser Quelle verlangt, gilt sie für die verwendete Dateien-App. Falls das Testgerät die Installation sperrt oder bereits eine unbekannte Installation enthält, halte an.
3. Öffne die alte App. Bleibe in der lokalen Übersicht. Unter **Daten & Verbindung → Speichern und Einstellungen** schalte **Auf diesem Gerät merken** ein. Unter **Vertrag** trage als Stromanbieter **Prüfhaushalt Nord**, als Vertragsnummer **AUDIT-4711** ein und tippe **Vertragsdaten übernehmen**. Als freiwilligen Strompreis kannst du **37** Cent je kWh eintragen und **Strompreis übernehmen** wählen.
4. Prüfe, ob das Profil wirklich gespeichert wurde. Unter **Android-Einstellungen → Apps → Energie Agent Austria** wähle **Beenden erzwingen** (auf manchen Geräten **Stopp erzwingen**). Öffne die App über ihr Symbol. Unter **Vertrag** müssen die erfundenen Angaben noch sichtbar sein. Notiere die Marker und das Ergebnis. Lass **Auf diesem Gerät merken** eingeschaltet.
5. Öffne im selben Benutzerprofil die Datei mit **0.17.2-test**. Android sollte ein **Update** anbieten. Bestätige **Aktualisieren**. Falls Android die Aktualisierung verweigert, notiere die Meldung und beende den Versuch. Eine Deinstallation oder **Speicherinhalt löschen** würde das Testprofil entfernen und den Vergleich ungültig machen. In der App-Info sollte jetzt **0.17.2-test** stehen.
6. Öffne die aktualisierte App. Zu Beginn wird **Noch keine Messwerte** erwartet. Gehe durch **Übersicht**, **Agent** und **Daten & Verbindung**. Achte auf die beiden Marker, den alten Preis und auf Bedienelemente für den alten Vertrag oder seinen Speicher. Nichts davon darf erscheinen.
7. Wähle **Beispiel für gestern abrufen**. Prüfe das Diagramm und die lokalen Hinweise unter **Agent**. Tippe erst dann auf **Zusatzagent mit Testschlüssel ausprobieren** und prüfe die Beispielantwort. Gehe über **Übersicht → Zur Startseite** zurück. Prüfe erneut die sichtbaren Bereiche. Beende die App wie in Schritt 4 vollständig, öffne sie wieder und kontrolliere nochmals die leere Startansicht und die Abwesenheit der Marker.
8. Notiere Gerätemodell, Android-Version, beide App-Versionen und das Ergebnis pro Station. Falls Bildschirmfotos in dieser App gesperrt sind, genügt eine schriftliche Notiz. Wenn du der Dateien-App für den Test die Installation erlaubt hast, kannst du diese Berechtigung danach in den Android-Einstellungen wieder entziehen.

**Was der Handtest belegt.** Ein vor dem Update nach einem Neustart sichtbares Testprofil war vorhanden. Nach dem Update waren die Marker in den genannten Ansichten sichtbar oder verborgen, je nach Beobachtung. Die neue Demo hat keine Funktion, mit der man den alten Datenbestand auslesen könnte. Eine leere Ansicht beweist daher weder Löschung noch bytegleichen Erhalt. Für den technischen Nachweis auf dem physischen Gerät müsste eine dafür geeignete, für dieses Gerät freigegebene Prüfhilfe die Prüfsummen der verschlüsselten Profildatei und des entschlüsselten Inhalts vor dem Update, danach vor dem ersten Start und nach dem Kaltstart vergleichen. Der frühere Emulatorbericht enthält diesen Vergleich. Sein Testwerkzeug ist auf den Wegwerf-Emulator beschränkt. Der Handtest erzeugt keine eigenen alten Messtage.

### Notiz für den Gegenaudit

| Prüfung | Hier die tatsächliche Beobachtung eintragen |
|---|---|
| Windows · Datum, Gastversion, installierte App-Version | |
| Windows · Klick im Startmenü, Browser, Überschrift, Diagramm nach Neuladen | |
| Android · Datum, Gerätemodell, Android-Version, App-Version vorher/nachher | |
| Android · Marker vor dem Update nach Neustart sichtbar | |
| Android · Marker nach Update beim Start / im Beispiel / nach Verlassen / nach Kaltstart | |
| Android · Lokaler Agent, anschließend ausdrücklich gestarteter Zusatzagent | |
| Android · technischer Vorher/Nachher-Vergleich des Altprofils auf diesem Gerät | Offen, solange keine eigenen Prüfsummen vorliegen. |
