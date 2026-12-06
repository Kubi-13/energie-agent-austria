# Nachweismatrix Android 0.17.15

Bezug: Audit 0.17.14, `GAP-NATIVE-01`. Die alte v1-Fixture belegt den aktiven v2-Pfad nicht. Die neue Fixture ergänzt reale Android-Speicher- und JS-Bridge-Prüfungen; ein Compile-PASS oder Hosttest allein ist kein Android-Laufzeitnachweis.

**Nachgewiesener Lauf 04.12.2026:** Auf einem neu angelegten API-36-Wegwerfemulator bestanden 28/28 Fälle mit `0.17.15-test`/17015 einschließlich MainActivity-Opt-in und allen drei Cleanupmarkern. Damit sind die unten als vorbereitete v2-/Bridge-/MainActivity-Fälle beschriebenen Prüfungen in diesem Emulatorlauf tatsächlich ausgeführt. Rohbericht: `output/Releasevorbereitung-0.17.15/Native/android-native-smoke-xyo1ej1_/result.txt`. Die gesonderte vollständige Geräte-/SAF-/UI-Abnahme bleibt offen.

| Grenze | Vorbereiteter Nachweis | Aussage und verbleibende Grenze |
|---|---|---|
| Verschlüsselung, CAS, Lease-Owner | 31 vorhandene Host-JVM-Tests | Logik mit kontrollierten Speicher-/Schlüsseladaptern; keine Android-Implementierung |
| Runner-Sicherheit | 8 Hosttests mit gemockten Subprozessen | Compile-only-Default, frühe Sperren, kein Paketüberschreiben, strenge PASS-/Cleanupwertung und MainActivity-Opt-in-Gate; kein tatsächlicher ADB-Lauf |
| Aktiver v2-Store | `HouseholdV2Smoke`: reale installierte HouseholdStorage/EncryptedStore | Nach Ausführung: Android Keystore, AtomicFile, Store-reopen, frische Nonce, Nichtüberschreiben bei Fehlern |
| CAS und Lifecycle der Bridge | `HouseholdV2Smoke`: reale HouseholdBridge/HouseholdLease | Nach Ausführung: genau ein Gewinner derselben Revision, ersetzte/geschlossene Besitzer blockiert; kein Activity-Lifecycle |
| JS zu Native | `HouseholdWebViewSmoke`: isoliertes festes Testdokument, echte `addJavascriptInterface`-Aufrufe | Nach Ausführung: JS → HouseholdBridge → v2 einschließlich CAS und Widerruf; keine installierte MainActivity/UI-Adapterkette |
| Altbestandstrennung | Vollständiger Leereguard, danach selbst erzeugte feste v1-Canary | Nach Ausführung: v2 ignoriert und verändert diese synthetische Canary nicht; keine Aussage über ein reales Nutzeraltprofil |
| Schreib-/Löschfehler | Testeigener nichtleerer `.new`-Ordner | Reale Filesystem-Ablehnung und Revision-/Key-Retention; kein Stromverlust, volles Dateisystem oder fehlerhaftes Hardware-fsync |
| MainActivity/Dokument/Adapter | Separater `--include-main-activity`-Opt-in, drei zusätzliche Fälle | Nach Ausführung: echtes Dokument und Handler, installierter JS-Adapter, `finish()`/neue Activity, alter Besitzer widerrufen, synthetische Canary erhalten. Ab 0.17.16 prüft die Fixture auch den nativen Zurück-Callback mit einem ungespeicherten Entwurf und programmatisch ausgelösten Bedienelementen. Berührungsgeste, Prozessneustarts, OS-Hintergrund und Rotation erfordern eigene Versuche. |
| MainActivity UI-Bedienung | Separater kontrollierter Test unten erforderlich | Kein vollständiger sichtbarer Ablauf durch die Fixture |
| SAF/Dateioperationen | Separater kontrollierter Test unten erforderlich | Host-Policy/Reader-Tests ersetzen den Android-Systemprovider nicht |
| Physisches Gerät/OEM | Separater kontrollierter Test erforderlich | Emulator belegt weder Hardware-Keystore, Kamera, OEM-Backup noch TalkBack-/Schrift-Bedienbarkeit |

## Gesonderte MainActivity-/SAF-Abnahme

Die Basisinstrumentierung startet keine Activity. Der separate Opt-in startet die echte MainActivity und prüft deren echtes Dokument, produktiven WebViewClient, installierten JS-Haushaltsadapter sowie `finish()`/erneuten Activity-Start. Die zusätzlich ausgelösten JS-`pagehide`-/`pageshow`-Ereignisse werden ausdrücklich als synthetisch ausgewiesen. Damit werden weder Prozessneustarts noch OS-Hintergrund, Rotation oder SAF-Lifecycle behauptet. Für die vollständige Abnahme unten müssen die echte gebündelte Oberfläche und der echte Android-Task-/SAF-Ablauf beobachtet werden; MainActivity, WebViewClient und UI-Adapter dürfen nicht ersetzt werden.

Voraussetzungen: ausschließlich neuer eigener Emulator oder ausdrücklich freigegebenes leeres Testgerät, nur feste synthetische Profile/Sicherungen, dokumentierte APK-SHA256 und Version, keine privaten Appprofile, keine Konten. Bei unerwartetem Bestand abbrechen. Für Altprofil-Updatefälle einen gesonderten neuen Emulator nutzen, dessen synthetische Canary selbst erzeugt und vorher dokumentiert wurde.

| Reihenfolge | Aktion mit echter MainActivity | Zu beobachtendes Ergebnis |
|---|---|---|
| 1 | Kaltstart mit leerem Store und Flugmodus | Beispielansicht erscheint, keine v1-Migration, kein selbsttätiges dauerhaftes Speichern |
| 2 | Eigene Übersicht über die sichtbare UI öffnen, synthetische Einstellungen/Vertrag/Tag eingeben | Wechsel/Übersichten korrekt; erst explizites Aktivieren der Speicherung erzeugt v2 |
| 3 | Explizit speichern, Activity beenden, Prozess beenden, neu starten | Synthetische v2-Daten über UI wieder verfügbar; v1-Canary bytegleich, Rechnung getrennt |
| 4 | Speichervorschau öffnen, Haushalt danach ändern, alte Bestätigung auslösen | Kein stilles Überschreiben der Änderung; neue Vorschau/Bestätigung erforderlich |
| 5 | Hintergrund/Vordergrund und Konfigurationswechsel während Vorschau | Zustand und Bestätigung konsistent; nach Ownerwechsel keine veralteten Bridge-Schreibzugriffe |
| 6 | Lokale verschlüsselte Sicherung über echten System-Dateidialog speichern und wieder öffnen | Export-Rücklesen, Passphrase, Vorschau und expliziter Import funktionieren; Hash/Format stimmen |
| 7 | Picker abbrechen; danach erneuten Picker öffnen; App während offenem Picker schließen | Kein späteres Ergebnis darf alte Vorschau/Haushalt ersetzen oder einen neuen Besitzer beeinflussen |
| 8 | Synthetischer langsamer/fehlerhafter lokaler Provider; Öffnen/Lesen/Schreiben/Schließen blockieren oder werfen | Timeout/Abbruch sichtbar; keine Wiederbelebung nach `pause`, `close`, neuer Anfrage oder Prozessneustart |
| 9 | Provider ohne Grant, fremde URI, nichtleere Exportdatei, übergroße/ungültige Sicherung | Ablehnung ohne Überschreiben vorhandener Datei/Haushaltsdaten; keine persistente URI-Freigabe |
| 10 | Explizit aktuellen v2-Haushalt löschen, schließen und neu starten | Leerzustand bleibt leer; alle v2-Generationen und Alias fehlen; synthetische v1-/Rechnungsdaten bleiben unverändert |
| 11 | Mindest-API 26 und modernes API; große Schrift/TalkBack; Hardwaregerät | Keine abgeschnittenen Aktionen; klare Speicher-/Backupstatus; Schlüssel-/Backup-/Kameraverhalten separat belegt |

Nur vollständig beobachtete Fälle mit Rohprotokoll, installierter Paketidentität und dokumentiertem Cleanup zählen als bestanden. Ausstehende Fälle bleiben offen; frühere Emulatorberichte oder ein bloßer Appstart dürfen sie nicht ersetzen.
