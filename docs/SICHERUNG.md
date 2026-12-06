# Sicherung und Gerätewechsel

Ab 0.17.13 kannst du eine verschlüsselte Datei aufbewahren. Seit 0.17.14 unterstützt auch die installierte Android-App eine eigene vollständige Haushaltsübersicht, getrennt vom früheren Altprofil. Seit 0.17.15 sind **Sicherung prüfen** und **Sicherung wiederherstellen** getrennte Abläufe. Zum Öffnen brauchst du **die Datei und ihren Rettungscode**. Die App lädt beides nicht in eine Cloud hoch. Du kannst den Ablauf zuerst mit erfundenen Daten üben.

## Einfacher Einstieg ab 0.17.47

Unter **Daten & Verbindung → Sichern oder Gerät wechseln** öffnet sich der passende Bereich. Die Hauptaktionen sind Sichern und Gerätewechsel; **Sicherung prüfen** und eine gegebenenfalls verfügbare Übung stehen unter **Weitere Möglichkeiten**. Die kontextuelle Aktion **Verbrauchstage sichern** startet den Historienexport ohne zweiten gleichen Klick. Vorschau, Rettungscode und Sicherheitsbestätigungen bleiben erforderlich.

## Android-Beispielhistorie getrennt sichern

Ab Arbeitsstand **0.17.46** gibt es neben der Haushaltssicherung einen eigenen Typ für gespeicherte **Beispiel-Verbrauchstage**. Öffne in der Beispielansicht unter **Daten & Verbindung → Beispielhistorie auf diesem Gerät** die Aktion **Verbrauchstage sichern**. Der weitere Weg mit Datei und getrenntem Rettungscode bleibt gleich. Auf dem neuen Android-Gerät wählst du **Gerät wechseln · Sicherung öffnen**, gibst den Code ein und bestätigst **Verbrauchstage übernehmen**.

Die Datei enthält ausschließlich den festen Beispielzähler und vorhandene Tages-/Vergleichswerte. **Keine Verträge, Zählerfotos, Zugangsschlüssel oder täglichen Aufträge.** Die übernommenen Tage liegen verschlüsselt im eigenen Historienbereich; eine neue Übernahme startet mit ausgeschalteter täglicher Aktualisierung. Dafür gibt es keine zusätzliche Haushalts-Speicherwahl. Eine reine Übung mit einer Haushalts-Beispieldatei bleibt dagegen flüchtig. Die Vorschau unterscheidet diese Sicherungstypen.

Es gelten erneut 30 Wiener Kalendertage für alle Messwerte. Ältere Werte entfallen, Lücken bleiben erhalten. Identische Daten werden nicht doppelt gespeichert; eine abweichende vorhandene Historie wird nicht überschrieben. Das ist noch keine Sicherung echter API-Werte. [Kurze Anleitung und Grenzen](ANDROID-HISTORIENSICHERUNG.md).

## Zuerst mit Beispieldaten üben

**Neu ab 0.17.36 auf Android:** Die Haushaltssicherung nimmt auch die bestätigte Zählerfotosammlung mit. Vor dem Speichern und Wiederherstellen zeigt sie deren Anzahl. Die Wiederherstellung erhält vorhandene Fotos und ergänzt fehlende Kopien nach deiner Bestätigung. Übernommene Fotos werden dauerhaft verschlüsselt abgelegt, auch bei einer Haushaltssitzung ohne dauerhafte Speicherung. Die reine Beispielübung liest keine persönlichen Fotos. Eine Sicherung mit Fotos kann derzeit in der aktuellen Android-App wiederhergestellt werden. Ältere Sicherungen ohne Fotos bleiben lesbar. [Umfang, Fehlerfälle und Grenzen](ZAEHLERFOTOS.md).

1. Öffne **Daten** beziehungsweise **Daten & Verbindung**.
2. Wähle **Sichern oder Gerät wechseln**, **Weitere Möglichkeiten** und dann gegebenenfalls **Mit Beispieldaten üben**. In einer reinen Beispielansicht heißt die Aktion **Beispielsicherung erstellen**. In der Windows-Demo heißt der Einstieg **Sicherung mit Beispieldaten üben**.
3. Folge den Schritten zum Speichern und Wiederherstellen unten. Die Übung zeigt danach die Zahl der übernommenen Beispieltage und den Verbrauch des letzten Tags. Sie liest und verändert keinen eigenen Haushalt und speichert keinen neuen Haushalt dauerhaft.

## Eine Sicherung erstellen

**In der aktuellen Android-App:** Wähle auf der Startseite **Lokal auf diesem Gerät** und öffne deine eigene Übersicht. Eine vorhandene Haushaltssicherung öffnest du direkt über **Gerät wechseln · Sicherung öffnen**. Die App liest dafür kein früheres Android-Altprofil. Die getrennte Beispielansicht hat einen eigenen Sicherungsumfang.

1. Öffne unter **Daten → Sicherung öffnen** die Aktion **Sicherung erstellen**. Prüfe, welchen Inhalt die App sichern möchte.
2. Schreibe den angezeigten **Rettungscode mit allen neun Gruppen** auf Papier. Bewahre den Zettel getrennt von der Datei auf. Für jede neu erstellte Sicherung entsteht ein neuer Code.
3. Tippe die **letzten zwei Gruppen** zur Kontrolle ein. Bestätige, dass du den Code getrennt aufbewahrst.
4. Wähle **Verschlüsselte Datei speichern**. Verwende einen lokalen Ordner oder einen geeigneten USB-Stick. Die Datei heißt `Energie-Agent-Austria-Sicherung.eaa-backup`; das Gerät kann eine Nummer anfügen.
5. Wähle **Gespeicherte Sicherung prüfen**. Wähle die wirklich gespeicherte Datei neu aus und gib den Code vom Zettel ein. Die App entschlüsselt und prüft sie, ohne ein Profil zu lesen oder zu verändern. Bei derselben Datei bestätigt sie auch die Übereinstimmung mit der soeben erstellten Sicherung. Bei einer anderen Datei erklärt sie den Unterschied. Der Browser meldet vor dieser Prüfung weiterhin nur **Download angefordert**.

**Sicherung prüfen** funktioniert auch später unabhängig von einer Übernahme. Der Vergleich mit einer zuvor erstellten Datei ist nur verfügbar, solange der zugehörige Sicherungsdialog geöffnet bleibt. Weder Vorschautoken noch eine Übernahmebestätigung entstehen bei dieser Probe. Für die spätere Wiederherstellung wählst du den eigenen Ablauf und bestätigst dort ausdrücklich den Inhalt.

Die Datei allein reicht nicht zum Öffnen. Ohne passenden Code kann die App sie nicht entschlüsseln. Solange du das alte Profil noch öffnen kannst, kannst du eine neue Sicherung mit einem neuen Code erstellen.

## Auf dem neuen Gerät wiederherstellen

**Ab 0.17.39 auf Android:** Auf der Startseite führt **Gerät wechseln · Sicherung öffnen** direkt zu drei Schritten: Datei, Rettungscode und geprüfte Übernahme. Ein Umweg über Demo oder Anschlussangaben entfällt. Lange Erklärungen stehen unter **Mehr erfahren**. Bestätigung, Warnung vor dem Ersetzen vorhandener Angaben und bewusste Speicherwahl bleiben bestehen. [Kurze Anleitung](GERAETEWECHSEL.md).

1. Übertrage die Datei auf das neue Gerät, zum Beispiel per USB-Kabel oder einem unterstützten USB-Stick. Halte den getrennt aufbewahrten Code bereit.
2. Wähle auf der Android-Startseite **Gerät wechseln · Sicherung öffnen**. Der Assistent öffnet direkt **1 von 3 · Datei**. Tippe auf **Sicherungsdatei auswählen**. Wenn die eigene Übersicht schon geöffnet ist, wähle **Daten → Sicherung öffnen → Sicherung wiederherstellen**. Im Browser findest du die Sicherung unter **Daten**. Für einen verlorenen Passkey gibt es den unten beschriebenen Startseitenweg.
3. Gib alle neun Gruppen des Rettungscodes ein und wähle **Datei prüfen**. Leerzeichen und Bindestriche sind erlaubt. Prüfe insbesondere ähnlich aussehende Zeichen auf deinem Zettel.
4. Lies die Vorschau: Art der Sicherung, Datum, Anzahl der Tage und gegebenenfalls das Ende des Zählpunkts. Vorhandene Daten werden erst nach deiner ausdrücklichen Bestätigung ersetzt. Verschiedene Haushalte werden nicht zu einer gemeinsamen Historie zusammengelegt.
5. Bestätige die angezeigte Übernahme und wähle **Jetzt wiederherstellen**. Prüfe danach deine Angaben und den letzten Verbrauchstag. Behalte das alte Gerät und die Sicherung, bis diese Prüfung abgeschlossen ist.
6. Falls die übernommene eigene **Haushaltsübersicht** noch nicht dauerhaft gespeichert wird, fragt der Assistent **Auf diesem Gerät behalten?** Wähle bewusst **Nur für diese Sitzung** oder **Auf diesem Gerät merken**. Die Abschlussmeldung nennt die Speicherwahl. Auf einem neuen Android-Gerät ist dauerhafte Haushaltsablage zunächst ausgeschaltet. Erst deine Entscheidung speichert die neue Übersicht verschlüsselt auf dem Gerät. Eine reine Haushalts-Beispielübung und ein vorübergehender Browsermodus bieten kein dauerhaftes Speichern an. Die getrennte Historiensicherung wird bereits mit **Verbrauchstage übernehmen** bewusst verschlüsselt gespeichert; ihre tägliche Aktualisierung bleibt ausgeschaltet.

In der eigenen Android-Übersicht und im bereits geöffneten Browser-Tagesprofil bleibt die bisherige Speicherwahl bestehen. Ohne Speicherwahl bleiben die übernommenen Angaben in dieser Sitzung. Beim Wechsel zur Android-Beispielansicht und beim Zurückgehen fragt die App nach, bevor du die vorübergehende Sitzung oder unübernommene Vertrags- und Preisänderungen verlässt. Wähle **Hier bleiben**, um deine Eingaben zu übernehmen. Ein schon mit Passkey geschütztes Browserprofil bleibt geschützt. Du kannst diesen Browser-Passkey-Schutz auch nachträglich einrichten.

Bei verlorenem Passkey bietet die Browser-Startseite einen eigenen Einstieg **Sicherung wiederherstellen**. Dieser Weg ist für eine vollständige Haushaltssicherung vorgesehen und richtet nach Datei- und Codeprüfung einen **neuen Passkey** ein. Bestätige dafür die Geräteabfragen. Ein alter Passkey wird nicht aus der Datei wiederhergestellt. Ein Browser und Passkey-Anbieter mit der Verschlüsselungsfunktion PRF sind hierfür erforderlich. [Anmeldung und Passkey](ANMELDUNG.md)

## Was in welcher Ausgabe möglich ist

| Ausgabe | Umfang der Sicherung |
| --- | --- |
| Lokale Browser-Tagesansicht | Eigener Zählpunkt, bestätigte Anschlussangaben, Vertrag, Einstellungen und noch vorhandene Verbrauchstage. Wiederherstellung in ein unterstütztes Browser-Tagesprofil oder die neue eigene Android-Übersicht. |
| Android: **Eigene Übersicht öffnen** | Seit 0.17.14 vollständiges neues Haushaltsprofil mit Zählpunkt, Anschlussangaben, Vertrag, Einstellungen und vorhandenen Verbrauchstagen. Eine Haushaltssicherung kann zwischen dieser Übersicht und der Browser-Tagesansicht übertragen werden. Das getrennte Android-Altprofil wird weder geöffnet noch mitgesichert oder ersetzt. |
| Android: ursprüngliche Beispielansicht | Getrennte Anschlussvorbereitung aus der Rechnung: Zählpunkt und Netzbetreiber. Ihre Sicherung enthält keine vollständige Haushaltshistorie. Zusätzlich kann mit einer erfundenen Beispielsicherung geübt werden. |
| Android: getrennte gespeicherte Beispielhistorie, ab 0.17.46 | Eigener Typ **Verbrauchstage sichern**: ein fester Beispielzähler und vorhandene Tages-/Vergleichswerte. Neue Übernahme dauerhaft verschlüsselt, tägliche Aktualisierung ausgeschaltet. Keine Haushaltsdaten, Verträge, Fotos, Schlüssel oder Jobs. Wiederherstellung benötigt den aktuellen nativen Android-Historienadapter; Windows-Demo, iPad und Browser erhalten dadurch keinen solchen Speicher. |
| Windows-Demo | Ausschließlich verschlüsselte Beispieldateien und deren Wiederherstellungsübung. Eine Sicherung eines eigenen Haushalts wird abgewiesen. |

Eine vollständige Browser-Haushaltssicherung übernimmst du unter Android ausschließlich in **Eigene Übersicht öffnen**. Die ursprüngliche Beispielansicht nimmt sie weiterhin nicht an. Es gibt keine automatische Übernahme aus dem alten Android-Haushaltsprofil und keine automatische Vermischung mit der getrennten Anschlussvorbereitung.

Eine ältere Android-Sicherung ausschließlich der Anschlussangaben kannst du in ein **bereits geöffnetes Browser-Tagesprofil oder die neue eigene Android-Übersicht** übernehmen. Vertrag und Verlauf bleiben dabei erhalten. Bei einem anderen bereits gebundenen Zählpunkt wird diese Übernahme abgewiesen. Die Datei kann auch weiterhin im ursprünglichen Bereich der getrennten Anschlussvorbereitung verwendet werden. Der Browser-Startseitenweg für einen verlorenen Passkey verlangt dagegen eine vollständige Haushaltssicherung.

## Was getrennt bleibt

- **Anmeldungen:** Portalpasswörter, API-Schlüssel, Sitzungen und Passkeys gehören nicht zur Sicherung. Eine wiederhergestellte Zählpunktnummer erteilt keine Leseberechtigung. Verbindungen zu Netzbetreiber und Zusatzagent richtest du bei Bedarf getrennt neu ein.
- **Tägliche Aufgabe:** Die getrennte Android-Historiensicherung enthält weder Aufträge noch Freigaben oder Wiederholungsstatus. Ein neues Ziel bleibt pausiert. Nur bei bereits exakt gleichen Tagen bleibt die eigene tägliche Einstellung des Zielgeräts unverändert.
- **Speicherfrist:** Die App wendet beim Wiederherstellen erneut ihre feste Frist von 30 Tagen auf Verbrauchstage an. Ältere Messtage werden nicht zurückgeholt. Vertrag, Einstellungen und die Zählpunktbindung bleiben im unterstützten Haushaltsumfang erhalten.
- **Eigene Cloud-Synchronisation:** Ein Ordner in OneDrive, iCloud, Google Drive oder einer anderen Sicherung kann die Datei unabhängig von dieser App hochladen. Für einen Ablauf ohne Cloud musst du einen nicht synchronisierten Speicherort wählen. Auch die Synchronisation eines Passkeys durch dessen Anbieter ist eine getrennte Einstellung.
- **Löschen:** Die App löscht keine von dir abgelegten Sicherungsdateien, Kopien oder Papierzettel. Entferne nicht mehr benötigte Dateien an ihrem Speicherort. Nach einem Android-Schreibfehler kann eine leere oder unvollständige verschlüsselte Datei zurückbleiben. Prüfe den Ordner, entferne diese Datei und speichere erneut; ein Fehler ist keine bestätigte Sicherung.

Der bisherige Gerätewechseltest verwendet getrennte Software-Testumgebungen, echte Verschlüsselung und ausschließlich erfundene Daten. Für den neuen Android-Haushalt sind vollständige Wiederherstellung, erneutes Öffnen, lokale Agent-Auswertung und Konflikte beim Speichern in getrennten JavaScript-Umgebungen geprüft; der native Revisionsschutz wurde auf der Host-JVM getestet. Das ersetzt keine Abnahme von Android Keystore und Dateiverhalten auf physischen Geräten oder von iPadOS. Das Hinzufügen eines zweiten Passkeys zu einem bestehenden Browserprofil ist weiterhin offen. [Kryptoverfahren und Prüfgrenzen](BACKUP-KRYPTO.md)
