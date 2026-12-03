Energie Agent Austria – privater Windows-Test

Sicherheitsprüfung noch nicht abgeschlossen: vorerst nur die getrennte Simulation
mit Beispieldaten verwenden. Diese Fassung ist nicht für echte Portal-Zugangsdaten
freigegeben. Eine Aussage „99 % sicher“ oder ein unabhängiges Audit liegt nicht vor.
Die folgende Portal-Anleitung gilt erst nach einer gesonderten Freigabe des Tests.

1. Im Startmenü „Energie Agent Austria“ öffnen.
2. „Wiener-Netze-Portal öffnen“ wählen und selbst anmelden.
3. Im Portal den Zählpunkt und seine Verbrauchsansicht öffnen.
4. Zum Testfenster zurückkehren: „Meinen Zählpunkt prüfen“ wählen.
5. Die angezeigte Zählpunktnummer mit dem Portal vergleichen. Nur wenn sie stimmt,
   „Das ist mein Zähler – Vortag übernehmen“ wählen. Keine Nummer abtippen.
6. Anschließend Datum und Verbrauch mit dem Portal vergleichen.
7. Wenn gewünscht, Vertragsangaben eintragen und den lokalen Agenten einschalten.
   Mit „Verbrauchstag auswählen“ bereits übernommene Tage ansehen.
8. Soll der Verlauf nach dem Schließen wieder da sein, „Auf diesem Rechner merken“
   einschalten. Ohne diese Wahl bleiben Angaben nur für die laufende Sitzung.

Die Zählpunktbestätigung gilt fünf Minuten und für einen Abruf. Ändert sich
der Zählpunkt im Portal, werden keine Werte übernommen. Dann erneut prüfen.

Dies ist eine private Alpha-Testversion. Ein echter Portalabruf mit deinem Konto
ist noch nicht bestätigt. Das Verfahren ist keine offiziell freigegebene API.
Eine tägliche unbeaufsichtigte Anmeldung wird nicht eingerichtet.

Während deiner manuellen Anmeldung bleibt die Beobachtung des Portal-Tabs aus.
Erst die ausdrücklich gestartete Prüfung oder Übernahme erfasst Anfragen an den
festgelegten Messwert-Endpunkt. Dabei können Sitzungsschlüssel und weitere Header
kurzzeitig im Arbeitsspeicher der App liegen; sie werden nicht im Verlauf gespeichert.
Der normale Portalzugang ist kein vom Anbieter nachgewiesener reiner Lesezugang.
Nach dem Abruf wird die Beobachtung wieder beendet. Diese Begrenzung ersetzt keine
unabhängige Sicherheitsprüfung oder Freigabe durch den Betreiber.

Keine eigene Cloud und kein Passwortspeicher. Bei eingeschaltetem Merken werden
Verlauf, bestätigter Zählpunkt, Vertragsangaben und Agenteneinstellungen auf diesem
Rechner verschlüsselt gespeichert. Der Windows-Schutz DPAPI verwendet das aktuelle
Windows-Benutzerkonto; du musst kein zusätzliches Passwort eingeben. Die Daten
liegen getrennt vom Browserprofil unter
%LOCALAPPDATA%\EnergieAgentAustria\history.
Portal-Passwörter, Kontokennung und Sitzungsschlüssel gehören nicht in diesen Verlauf.
Internet ist für das offizielle Portal erforderlich. Chrome oder Edge muss
installiert sein. Der Installer installiert keinen Browser und keinen Dienst.
Die lokale Auswertung verwendet Regeln und sendet nichts an einen KI-Anbieter.

„Test beenden“ schließt den Test und entfernt sein temporäres Browserprofil.
Gemerkte lokale Daten bleiben erhalten. Nach 45 Minuten endet der Test automatisch;
auch dabei bleibt der gemerkte Verlauf erhalten. Für neue Portalwerte ist eine
neue Anmeldung nötig. Gespeicherte Tage lassen sich ohne Portal-Anmeldung ansehen.

„Auf diesem Rechner merken“ wieder auszuschalten entfernt die dauerhafte Kopie.
Die laufende Ansicht bleibt bis zum Beenden erhalten. Für das vollständige Leeren
„Alle lokalen Daten und Portal-Sitzung entfernen“ und anschließend
„Ja, alle lokalen Daten entfernen“ wählen. Erst die Erfolgsmeldung bestätigt die
Löschung. Sie entfernt Verlauf, Vertrag, Zählpunkt und Einstellungen und schließt
die Portal-Sitzung. Eine kleine technische Löschmarkierung und eine Sperrdatei
ohne persönliche Inhalte bleiben bestehen. Dein Konto bei Wiener Netze und dort
gespeicherte Werte werden nicht gelöscht. Eigene Sicherungskopien bleiben getrennt.

Messwerte werden nach 30 Tagen bei der nächsten Nutzung entfernt. Ist die App
geschlossen, kann sie nicht löschen. Vertragsangaben, Zählpunkt und Einstellungen
bleiben bis zu deiner Änderung oder ausdrücklichen Löschung erhalten.

„Mit Beispieldaten ausprobieren“ öffnet den persönlichen Verlauf nicht und kann
ihn weder ändern noch löschen.

Nach Abstürzen können temporäre Browserreste unter
%LOCALAPPDATA%\EnergieAgentAustria\portal-test verbleiben. Das ist keine Garantie
gegen Spuren in RAM, Auslagerungsdateien oder Betriebssystem-Sicherungen.
Wer dein entsperrtes Windows-Konto benutzt, kann angezeigte Angaben sehen. Der
Speicherschutz schützt nicht vor Schadsoftware oder Administratorzugriff.

Windows → Einstellungen → Apps → Installierte Apps → Energie Agent Austria
ermöglicht die Deinstallation. Sie entfernt Programmdateien und Verknüpfungen.
Private Daten werden nicht ungefragt gelöscht. Wenn auch der gemerkte Verlauf weg
soll, zuerst die oben beschriebene bestätigte Löschung ausführen und danach den
Test beenden. Verbliebene temporäre Testordner nur nach Ende aller Testfenster und
bei Unsicherheit mit einer helfenden Person entfernen.

Der native Speicherbaustein wurde mit künstlichen Daten geprüft: 14 Tests bestanden;
eine zusätzliche Dateiverknüpfungsprüfung war mangels Windows-Berechtigung nicht
ausführbar. Oberfläche, Wiederöffnung und Löschung wurden ebenfalls mit künstlichen
Daten im isolierten Testordner geprüft. Echte Portalwerte, der persönliche
Produktionsspeicher und andere Windows-Benutzerkonten bleiben separat zu prüfen.

Die MIT-Lizenz in LICENSE erlaubt Nutzung und Weitergabe des Projektcodes und
enthält einen Gewährleistungsausschluss. Sie ersetzt keine Anbieterfreigabe,
Datenschutzprüfung oder gesetzlich unabdingbaren Pflichten. Die mitgelieferte
Node.js-Laufzeit und ihre Komponenten haben die in THIRD-PARTY-NOTICES.txt
enthaltenen eigenen Lizenzbedingungen.
Der native Windows-Starter hat zusätzliche Bibliothekshinweise unter
windows/NATIVE-NOTICES.txt. Deren Lizenzbedingungen bleiben getrennt von MIT.

Der vorgesehene Einstieg ist EnergieAgentAustria.exe beziehungsweise die
Startmenü-Verknüpfung. Er prüft den nachfolgenden Programmteil und bereinigt
Laufzeit-Startvariablen vor dem .NET-Start. Den internen Programmteil
EnergieAgentAustria.Launcher.exe nicht als alternativen Einstieg verwenden.

Dieses private Testpaket ist ohne Herausgebersignatur. Windows-Sicherheitswarnungen
nicht deaktivieren oder Schutzsoftware ausschalten. Für eine öffentliche
Veröffentlichung sind eine vertrauenswürdige Codesignatur und weitere Prüfungen
vorgesehen. Kein externes Sicherheitsaudit und keine DSGVO-Zertifizierung.
