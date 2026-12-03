# Deine lokale Verbrauchs-App

[Zur Projektübersicht](../README.md)

Du kannst die App ohne Konto und ohne API-Schlüssel kennenlernen. Eigene Daten, Beispiel und Wiener-Netze-Portal bleiben sichtbar getrennt.

Ab Version 0.14 zeigt die für Android gestaltete Oberfläche dunkle Karten, einen großen kWh-Wert und ein grünes Verbrauchsdiagramm. Über die Navigation am unteren Rand wechselst du zwischen vier Bereichen. **Daten** öffnet den Bereich **Daten & Verbindung**. Die neue Gestaltung ändert die Einrichtung und deine Speicherwahl nicht.

| Bereich | Was du dort findest |
| --- | --- |
| **Übersicht** | Portal-Link, Beispiel und vorhandene lokale Verbrauchswerte. |
| **Vertrag** | Anbieter, Tarif, Netzbetreiber und freiwillige Vertragsangaben. |
| **Agent** | Lokale Hinweise, den Vergleich zur Vorwoche und den Ein-/Aus-Schalter. |
| **Daten** | Öffnet **Daten & Verbindung** mit Speicherwahl und Löschung. Export und experimenteller API-Zugang sind derzeit nur in der Browser-/Python-Version verfügbar. |

## 1. Die App öffnen

**Android-Testversion:** Nach Installation des Testpakets **Energie Agent Austria** öffnen. Auf dem Handy oder Tablet ist dafür kein laufender Rechner und kein Python nötig. Das Paket ist noch kein Play-Store-Produkt. Installation und Testgrenzen stehen in [ANDROID.md](ANDROID.md).

**Browser-Version:** Zum Testen auf einem Rechner mit Python 3.11 oder neuer unter Windows **Start.cmd** öffnen. Auf macOS oder Linux kann eine helfende Person im Projektordner `python3 -B start.py --local --port 8846 --open` starten. Auf einem anderen Handy oder Tablet wird diese Browser-Version über eine vertrauenswürdige HTTPS-Adresse geladen. Ein öffentliches Installationsangebot ist mit dem Quellcodepaket noch nicht automatisch eingerichtet. [Plattformen und Installation](PLATTFORMEN.md)

## 2. Die eigenen Werte im offiziellen Portal ansehen

Unter **Verbindungsmöglichkeiten prüfen** kannst du deinen Netzbetreiber und bei Bedarf dein Zählermodell wählen. Falls du Hilfe brauchst, öffne **Netzbetreiber finden**: Gib den Namen von deiner Netzrechnung ein oder wähle das Bundesland deines Anschlusses. Das Bundesland ordnet mögliche Betreiber nach vorne; du wählst deinen Betreiber selbst aus. Auch „EVN“ ist als Suchhinweis möglich. Prüfe trotzdem den Namen auf deiner Netzrechnung. **Modell weiß ich nicht** ist erlaubt. Die Hilfe zeigt, welche Wege vorbereitet sind und was dafür noch fehlt. Technische Einzelheiten lassen sich aufklappen. Diese Auswahl allein verbindet keinen Zähler und ändert deine Vertragsangaben nicht.

Wenn dein Netzbetreiber **Wiener Netze** ist, wähle ihn aus und tippe auf **Wiener-Netze-Portal öffnen**. Es öffnet sich die echte Webseite unter `https://smartmeter-web.wienernetze.at/`. Melde dich dort mit deinem bestehenden Zugang an. Für andere Betreiber zeigt die App den jeweiligen Stand der Anbindung; ein Wiener-Netze-Zugang wird nicht als Ersatz verwendet.

**Die Werte siehst du vorerst im Portal.** Die lokale App erhält durch das Öffnen des Links keine Verbrauchsdaten und erfährt nicht, ob deine Anmeldung erfolgreich war. Dein Portalpasswort wird nicht in unserer App eingegeben.

Eine geschützte Internetverbindung ist der sichere Weg zur Webseite. Für die Übernahme in die lokale Historie braucht unsere App zusätzlich einen erlaubten Datenzugang. Ein Hinweis auf eine vorbereitete Datenquelle bedeutet deshalb noch nicht „verbunden“.

## 3. Das Beispiel ausprobieren

Tippe auf **Mit Beispiel ausprobieren**. Die Ansicht zeigt erfundene Viertelstunden und daraus berechnete Hinweise, ab 0.17 auch einen erfundenen Vergleichstag aus der Vorwoche. So kannst du Diagramm und Agent ausprobieren, ohne Zugangsdaten einzugeben. **Zur lokalen Übersicht** beendet das Beispiel. Die Beispielwerte werden nicht als eigene Messwerte gespeichert oder in deine Historie übernommen.

Der Agent erklärt den angezeigten Verbrauch anhand fester Regeln direkt auf deinem Gerät. Er erkennt keine einzelnen Geräte sicher und schaltet nichts ein oder aus. Bei echten Daten müssen fehlende Viertelstunden als Lücken sichtbar bleiben. Die App erfindet keine Messung aus einer Tagessumme.

Die große Zahl zeigt den Verbrauch des angegebenen Messtages, keine aktuelle Leistung. Über **Details** beim Datenstatus siehst du die Angaben zur Verbindung und zum letzten Abruf. Ohne eigene Werte bleibt die Anzeige leer; die Hausillustration ist kein Nachweis einer verbundenen Messquelle.

## Eigene Tageswerte in die App übernehmen

Dieser Schritt gilt ausschließlich für die **Browser-/Python-Version mit bereits genehmigtem API-Zugang** und ist noch ein Experiment. In der Android-Testversion ist dieser Abruf nicht angeschlossen. Wenn du bisher nur deine Werte im Wiener-Netze-Portal lesen kannst, nutze zunächst den Portal-Link und das Beispiel. Dein normales Portalpasswort gehört nicht in die API-Felder. [Wie der gesonderte Zugang vorbereitet wird](WIENER-NETZE-API.md)

1. Lass eine helfende Person das noch laufende Startfenster mit **Strg+C** beenden und **Start-API.cmd** öffnen. Deine freiwillig gespeicherten Angaben bleiben bei gleicher Browseradresse erhalten.
2. Öffne **Daten & Verbindung → Für die Einrichtung: experimenteller API-Zugang → Experimentellen API-Zugang öffnen**.
3. Gib die genehmigten Zugangsdaten ein und wähle **Zugang prüfen**. Falls mehrere Zählpunkte erscheinen, wähle deinen eigenen und **Diesen Zählpunkt verwenden**. Bei der Einrichtung wird anschließend der Vortag abgefragt.
4. Mit **Zur Übersicht** kommst du zurück. Geprüfte Tageswerte stehen dort in derselben Historie, im Diagramm und für den lokalen Agenten bereit.
5. Für einen späteren Abruf tippe auf **Vortag aktualisieren**. Zeigt die App eine Wartezeit, wird der Knopf erst danach wieder freigegeben.

**Letzte Abfrage** sagt, wann zuletzt abgefragt wurde. **Neuester vorhandener Messtag** sagt, zu welchem Tag Werte vorliegen. Neue Daten können länger als einen Tag brauchen; fehlende Viertelstunden bleiben Lücken. Die lokale Übersicht führt keine automatische Hintergrundabfrage durch. Die technische Einrichtungsansicht prüft dagegen bei sichtbarer Ansicht auch regelmäßig auf neue Werte.

Nach Schließen oder Neuladen kann **Lokale Historie · kein aktiver Lesezugang** erscheinen. Deine gespeicherten Werte sind weiterhin da. Öffne die Einrichtung bewusst erneut, um eine noch laufende Sitzung zu prüfen. Nach einem Neustart des lokalen Programms oder Ablauf der Sitzung müssen die API-Daten erneut eingegeben werden. Ein fremder Zählpunkt wird nicht mit deiner Historie vermischt. Ein erfolgreicher Versuch mit echten Haushaltszugangsdaten steht für diese Alpha noch aus.

## Deinen Vertrag übersichtlich ablegen

1. Öffne **Vertrag**.
2. Trage bei Bedarf **Stromanbieter / Firma**, **Tarifname** und **Netzbetreiber** ein. Wiener Netze ist vorbelegt; prüfe, ob das für deinen Anschluss stimmt.
3. **Vertragsnummer**, **Vertragsbeginn** und **Vertragsende** sind freiwillig und dürfen leer bleiben.
4. Tippe auf **Vertragsdaten übernehmen**.

Diese Angaben dienen deiner Übersicht. Die App schließt keinen Vertrag ab, ändert keine Anbietervereinbarung und prüft nicht automatisch, ob dein Tarif noch gültig ist. Dauerhaft bleiben die Angaben nur bei gewähltem **Auf diesem Gerät merken**. Die 30-Tage-Messwertfrist löscht deinen Vertrag nicht; du kannst Angaben bearbeiten oder die lokalen Daten selbst entfernen. Im Beispiel bleibt dein eigener Vertrag ausgeblendet.

Unter **Strompreis für eine grobe Schätzung** kannst du den **Energie-Arbeitspreis in Cent/kWh** eingeben und **Strompreis übernehmen** wählen. Lass das Feld leer, wenn du den Preis nicht kennst. Die Schätzung umfasst nur diesen Energiepreis und vorhandene Verbrauchswerte, keine vollständige Rechnung mit Netzgebühren, Abgaben, Steuern und Grundpreis.

## Den Agenten ein- oder ausschalten

Öffne **Agent** und ändere **Lokalen Energie-Agenten einschalten**. Der Schalter ist anfangs eingeschaltet. Ausgeschaltet werden keine Agentenhinweise angezeigt; vorhandene Verbrauchswerte und das Diagramm bleiben verfügbar. Im Beispiel gilt eine eigene Einstellung, die deine echte Auswahl nicht verändert.

Unter **Vergleich zur Vorwoche** siehst du, ob der angezeigte Tag mehr oder weniger Verbrauch hatte als derselbe Wochentag genau eine Woche zuvor. Die App nennt das Vergleichsdatum. Dafür müssen beide Tage aus deiner eigenen lokalen Historie vollständig vorliegen, bestätigte Messqualität haben und gleich lang sein. Fehlen passende Werte oder unterscheiden sich die Tageslängen durch die Zeitumstellung, erklärt die App das und berechnet keinen Unterschied. Sie sucht keinen beliebigen Ersatztermin und ruft für diesen Vergleich keine zusätzlichen Werte ab.

Gemessene **0 kWh** sind gültig; fehlende Werte sind keine Nullwerte. Bei 0 kWh am Vergleichstag ist keine Prozentänderung möglich. Der Vergleich allein erklärt nicht, warum sich dein Verbrauch geändert hat. Im Beispiel ist der Vergleichstag erfunden und hat 80 % der Beispielwerte. Mit ausgeschaltetem Agenten verschwindet auch dieser Hinweis.

Der lokale Agent rechnet auf deinem Gerät. **Externer Agent noch nicht verfügbar** ist absichtlich nicht bedienbar: Es ist kein externer KI-Dienst verbunden. Eine spätere Erweiterung soll eine Datenübertragung für jede Auswertung ausdrücklich bestätigen lassen. Der heutige Ein-/Aus-Schalter gibt keine Daten an einen solchen Dienst frei.

## Auf diesem Gerät speichern

Öffne **Daten & Verbindung → Speichern und Einstellungen → Auf diesem Gerät merken**. Die Wahl ist freiwillig. Ohne diese Wahl bleiben deine Angaben nur in der laufenden Ansicht. Bei aktivierter Speicherung können vorhandene eigene Daten nach dem Schließen wieder geöffnet werden, solange der jeweilige App- oder Browserspeicher erhalten bleibt. Wenn du das Merken wieder ausschaltest, entfernt die App ihre gespeicherte Kopie; die geöffnete Ansicht kann die Angaben noch für diese Sitzung zeigen.

Im aktuellen Stand gilt eine Frist von höchstens **30 Tagen** für Messwerte. Die App prüft die Frist während der Nutzung und beim Wiederöffnen. Eine geschlossene App kann nicht zu einer garantierten Uhrzeit Daten entfernen. Werden ältere Werte entfernt, bringt eine spätere Änderung oder erneutes Öffnen sie nicht zurück.

Die Zuordnung zu deinem bestätigten Zählpunkt bleibt wie deine Vertragsangaben und Einstellungen bis zur ausdrücklichen Löschung erhalten. So übernimmt die App auch bei leerer Historie nicht unbemerkt Werte eines anderen Zählers. **Lokale Daten entfernen** löscht auch diese Zuordnung.

**Android-Testversion:** Freiwillig gespeicherte Daten liegen verschlüsselt im privaten App-Speicher; der Schlüssel liegt im Android Keystore. Eine zusätzliche Biometriesperre gibt es nicht. Ein entsperrtes Gerät kann die Angaben weiterhin anzeigen.

**Browser-Version:** Der Speicher gehört zu diesem Browser und dieser App-Adresse und ist nicht zusätzlich durch den Android-Keystore verschlüsselt. Benutze für das Speichern nur ein App-Fenster. Ist bereits eines geöffnet oder unterstützt der Browser die benötigte Sperrfunktion nicht, arbeitet ein weiteres Fenster ohne Zugriff auf den dauerhaften Speicher.

Ein anderes Handy, Tablet, Browserprofil oder eine andere App-Adresse hat einen eigenen Datenbestand. Auch Android-Testpaket und Browser teilen ihre Daten nicht. Verwende die Gerätesperre und speichere persönliche Daten nur auf einem geeigneten eigenen Gerät. Der Wochenvergleich verlängert die 30-Tage-Messwertfrist nicht; ein abgelaufener Vergleichstag wird nicht verborgen aufbewahrt.

## Daten herunterladen und löschen

Nur in der **Browser-Version** erscheint bei vorhandener eigener Messhistorie unter **Daten & Verbindung** im Einstellungsbereich **Lokale Sicherung herunterladen**. Damit erhältst du die lokalen App-Daten einschließlich Vertragsangaben und Einstellungen als JSON-Datei. Der Download ist freiwillig und kein notwendiger Schritt zum normalen Lesen im Wiener-Netze-Portal. Die Datei ist unverschlüsselt und enthält keine Portalpasswörter oder API-Geheimnisse. Enthaltene Messwerte, Zählpunkt- und Vertragsangaben können trotzdem persönlich sein. Die Android-Testversion hat noch keinen Dateiexport.

Eine Oberfläche zum Wiedereinlesen dieser Datei ist noch nicht vorhanden. Der Download ist deshalb noch keine vollständige Wiederherstellungsfunktion und kein automatischer Gerätewechsel. Beispielwerte werden nicht als eigene Daten exportiert.

Zum Löschen wähle **Lokale Daten entfernen**, lies den beschriebenen Umfang und bestätige mit **Ja, lokale Daten entfernen**. **Abbrechen** behält die Daten bei. Warte auf die Rückmeldung; ein Speicherfehler wird nicht als erfolgreiche Löschung bestätigt.

Die Löschfunktion entfernt die von dieser App verwalteten eigenen Messwerte, Vertragsangaben und Einstellungen. In der Android-Testversion umfasst dies auch ihre verschlüsselte Profildatei und deren Schlüssel.

In der **Browser-/API-Version** wird eine in diesem App-Lauf bekannte API-Verbindung ebenfalls beendet. Nach einem Neuladen noch nicht geprüfte Serversitzungen sind damit nicht als beendet bestätigt. Bei **unvollständiger Löschung** können lokale Daten oder die API-Sitzung noch vorhanden sein: Versuche es erneut und beende bei nicht erreichbarem API-Server zusätzlich das lokale Startfenster. Das Beenden des Servers allein löscht keine gespeicherte Browserhistorie. Eine technische Löschmarkierung ohne persönliche Angaben verhindert dort veraltete Schreibvorgänge.

Die Funktion löscht keine Daten bei Wiener Netze, auf anderen Geräten oder in bereits heruntergeladenen Sicherungen. Eine andere offline geöffnete App-Kopie verliert ihren Arbeitsspeicher nicht augenblicklich durch diese Aktion. Ältere Lesestationsdaten haben einen eigenen Löschumfang. [Datenorte und Löschung](../PRIVACY.md)

## Was ohne Internet geht

Die **Android-Testversion** enthält die Programmdateien im APK und kann das Beispiel sowie gespeicherte Angaben ohne Internet öffnen. Die **Browser-Version** braucht zuvor eine erfolgreiche Offline-Vorbereitung. Das Wiener-Netze-Portal benötigt eine Verbindung; offline erscheinen keine neuen Netzbetreiberwerte. Ein Vergleich bereits vorhandener passender Tage wird lokal berechnet.

Das Tablet muss für die Anzeige nicht dauerhaft eingeschaltet bleiben. Weder Browser-App noch Android-Testpaket garantieren eine Hintergrundaufzeichnung bei geschlossener App. Eine native iOS-App ist nicht vorhanden.

## Häufige Fragen

| Situation | Erklärung |
| --- | --- |
| Im Wiener-Netze-Portal sind Werte, hier ist meine Historie leer. | Der Portal-Link überträgt keine Daten. Der experimentelle API-Zugang ist nur in der Browser-/Python-Version vorhanden und braucht eine gesonderte Freigabe. |
| Meine Historie ist sichtbar, aber der Zugang nicht verbunden. | Gespeicherte Daten beweisen keine aktive Sitzung. Öffne die API-Einrichtung bewusst erneut; die Historie bleibt bis zum Ablauf ihrer Speicherfrist verfügbar. |
| Ein anderer Zählpunkt wird gemeldet. | Die Übernahme ist zum Schutz deiner Historie gesperrt. Prüfe den gewählten Zählpunkt mit der helfenden Person. |
| Ich sehe ein Diagramm mit Beispielwerten. | Die Zahlen sind erfunden und gehören nicht zu deinem Haushalt. |
| Der Vergleich zur Vorwoche fehlt. | Dafür müssen genau passende, vollständige und bestätigte Tageswerte gleicher Dauer vorliegen. Prüfe auch, ob der lokale Agent eingeschaltet ist. |
| Nach dem Schließen sind Angaben weg. | Ohne freiwillige Speicherung bleibt nur die laufende Ansicht. Auch der Browser kann gespeicherte Websitedaten entfernen. |
| Am Tablet fehlen die Daten vom Handy. | Beide Geräte speichern getrennt. Es gibt keine automatische Gerätekopplung oder Cloud-Synchronisation. |
| Das Speichern ist in diesem Fenster nicht verfügbar. | Verwende das zuerst geöffnete App-Fenster. Mehrere Fenster können den dauerhaften Speicher nicht gleichzeitig verwalten. |
| Meine Vertragsangaben sind nach 30 Tagen noch da. | Die Frist betrifft Messwerte. Vertragsangaben und Einstellungen bleiben bis zu deiner Änderung oder Löschung. |
| Die Browser-App startet ohne Internet nicht. | Die Offline-Dateien wurden noch nicht vollständig vorbereitet oder vom Browser entfernt. Öffne die vertrauenswürdige App-Adresse erneut mit Verbindung. Das Android-Testpaket enthält seine Programmdateien bereits. |
| Die App fragt im technischen Bereich nach API-Angaben. | Dieser experimentelle Zugang ist nur für das Übernehmen eigener Messwerte nötig. Lokale Oberfläche, Beispiel und Portal-Link funktionieren ohne ihn. |
