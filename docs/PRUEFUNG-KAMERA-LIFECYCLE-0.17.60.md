# Kameraablauf und zusätzliche Activity-Öffnungen 0.17.60

6. Dezember 2026. Nur neue getrennte Testkennungen und erfundene Rechnungsdaten. Vorhandene Profile bleiben außerhalb des Zugriffs.

## Historischer Befund und Nachweisgrenze

Der Papiertest 0.17.59 zeigte sechs Kamera-Activities bei vier verarbeiteten Fotos. Die zwei zusätzlichen Instanzen lagen vor der ersten und letzten erfolgreichen Aufnahme. Die damaligen Summenzähler enthalten weder einzelne Abbruchgründe noch eine Startspur. Daraus kann nachträglich keine bestimmte Nutzeraktion, Drehung oder Berechtigungsfolge als Ursache bewiesen werden. Eine Activity-Instanz ist außerdem kein Beweis eines erfolgreichen Kamera-Hardwarestarts. Die vier tatsächlichen OCR-Ergebnisse belegen ihre Bildübernahme unabhängig vom alten Hilfszähler.

## Reproduzierte Korrekturen

Die echte native Bildbrücke wird in einer Host-JVM mit begrenzten Android-Fakes ausgeführt. Der gebundene Quellstand 0.17.59 besteht fünf von zwölf hergestellten Zustandsfolgen. Doppelte native Bestätigung, doppelte beziehungsweise unerwartete Berechtigungsergebnisse und leere Berechtigungsergebnisse können den laufenden Aufnahme-/Dateivorgang stören. Diese Folgen sind kontrollierte Tests, keine behaupteten tatsächlichen Android-Callbacks im historischen Lauf.

0.17.60 beansprucht den Startschritt einmalig und verarbeitet ein Berechtigungsergebnis nur bei wirklich ausstehender Anfrage. Ein zweiter Start kann den vorhandenen Vorgang nicht ersetzen. Alle zwölf Hostfolgen bestehen mit dem korrigierten Produktionscode. Es werden dabei keine Betriebssystemrechte erteilt, Kameras geöffnet oder Provider-/Dateidaten gelesen.

Ein Aufnahmefehler oder Sequenzabbruch hatte zuvor keinen Callback für die Oberfläche. Wenn dabei kein JPEG ankommt, bleibt die Aufnahmetaste deaktiviert, ohne einen eindeutigen Fehler zu erklären. Die Kamera behandelt diese Rückmeldungen jetzt ausdrücklich. Ein einzelner aktiver Aufnahmeversuch erhält eine 30-Sekunden-Grenze. Sie beginnt erst beim angenommenen Auslösen, nie beim Ausrichten oder beim Berechtigungsdialog. Der tatsächliche Owner wird in einer JVM auf konkurrierende Fertigstellung, Abbruch, Timeout und fehlerhafte Planung geprüft. Ein Handler-Timeout erzwingt nicht das sofortige Beenden eines blockierten Treibers oder Decoders.

Die fertigen Bildbytes werden weiterhin außerhalb des UI-Threads bereinigt. Ihre Übergabe und RESULT_OK werden nun gemeinsam auf dem Lifecycle-Thread bestätigt. Pause, Abbruch oder Timeout vor diesem Schritt verwerfen das späte Ergebnis und leeren dessen Puffer. Die Kamera startet keinen Ersatzversuch automatisch. Feste, nicht persistierte interne Zustandsnamen beschreiben den Abbruchgrund; sie enthalten weder Foto, Kennung noch Zugangsdaten.

## Physischer Nachtest

Die konkrete Durchführung, Paketprüfsummen und Ergebnisse stehen in der zugehörigen Desktop-Ergänzung. Ein begrenzter Testhelfer unterscheidet pro Activity-Instanz Startanforderung, Lifecycle, Oberflächenwechsel, bewusste Abbrüche und erfolgreiche Übergabe. Er liest keine Kameraframes, Tokens, URIs oder Rechnungstexte. Die Kamerafreigabe und tatsächliche Aufnahme bleiben manuell. Erzwungene Activity-Neuerstellung und doppelte Buttonaufrufe werden als hergestellte Tests ausgewiesen.

Nur neue App-IDs mit frischem UID sind zulässig; Programmdateien der installierten Testkopie werden an die Standard-APK gebunden. FLAG_SECURE, Gerätesperre und fehlende Internetberechtigung bleiben erhalten. Nur die beiden neuen, hashgeprüften Testpakete werden entfernt. Die vorher vorhandenen Apps werden nicht geöffnet, aktualisiert oder für einen Profil-Bytevergleich gelesen.

## Verbleibende Grenzen

Die historische Ursache der zwei alten Öffnungen bleibt ohne damals vorhandene Einzelspur unbewiesen. Neue kontrollierte Abbrüche oder erfolgreiche Nachtests dürfen diesen fehlenden Beleg nicht ersetzen. Eine passende Benutzerführung und feste Abbruchspur erlauben künftig eine genauere Zuordnung. Kein allgemeiner Hardware-, Geräte-, Sicherheits- oder Echtbetriebnachweis; keine echten Betreiber- oder KI-Zugänge.
