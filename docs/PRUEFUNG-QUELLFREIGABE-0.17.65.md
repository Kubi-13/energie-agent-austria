# Quellfreigabe 0.17.65: plattformübergreifende Testpfade

7. Dezember 2026. Ergänzung zur [nativen Android-Vorbereitung 0.17.64](PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md).

Nach dem Upload des vollständig neuen Entwicklungsstands bestand der GitHub-Lauf für 0.17.64 auf Ubuntu. Windows/Python 3.14 und macOS/Python 3.14 wiesen Fehler in eigenen temporären Build-/OCR-Testvorlagen nach. Unter Windows kann TEMP einen kurzen 8.3-Namen liefern; unter macOS kann `/var` auf `/private/var` zeigen. Der Produktionsschutz verweigerte solche uneindeutigen Pfade absichtlich, bevor die jeweilige gültige Testvorlage ihre eigentlichen Prüfungen erreichte.

Die Korrektur betrifft ausschließlich die beiden Testdateien `test_windows_build.py` und `test_invoice_assets.py`: Eigene bereits vorhandene temporäre Wurzeln werden vor dem Aufbau der Testdaten kanonisiert. Produktionsprogramme, Pfad-/Symlink-, Byte-/Hash- und Signaturprüfungen bleiben unverändert. Fehler beim Windows-Testaufbau erhalten zusätzlich die bereits aufgezeichnete Diagnose in ihrer Assertion.

Neue Pakete erhalten 0.17.65 statt einer Änderung der versiegelten 0.17.64. Sämtliche nativen Android-Anwendungsklassen bleiben bytegleich zum Quellstand 0.17.64. Die sichtbare Version und Cachekennungen sind auf 0.17.65 angehoben. Die App besitzt weiterhin keine INTERNET-Berechtigung; echte Anmeldung, Netzwerk-Factory, reale Historie und Jobs bleiben gesondert abzunehmen.

Die lokale Beispiel-/Last-/Grenzprüfung 0.17.64 und deren konkrete Vorher-/Nachherbelege bleiben erhalten. Die korrigierten Testvorlagen sind lokal erneut zu prüfen; der nächste GitHub-Lauf muss Windows und macOS tatsächlich bestätigen. Ein erfolgreicher Windows-Hostlauf wird nicht als macOS-Nachweis bezeichnet.

Daybreak untersucht auf ausdrücklichen Wunsch mit maximaler Prüftiefe den öffentlichen Commit `bca8d0319582c5768d770fe37a518dbd7a65d538` / 0.17.64. Der Scan hatte beim Erstellen dieser Ergänzung noch kein Ergebnis. Er ist kein vollständiger Scan der abweichenden Ausgabe 0.17.65. Die neue Paket- und Commitzuordnung sowie spätere CI-/Daybreak-Ergebnisse werden in der lokalen Auditmappe getrennt ergänzt.

Es wurden keine privaten Profile, Zugangsdaten oder Geräte verwendet. Kein Windows-Installer wird neu bereitgestellt. Test-APK, öffentliche Quellen und persönliche Auditbelege bleiben getrennt.
