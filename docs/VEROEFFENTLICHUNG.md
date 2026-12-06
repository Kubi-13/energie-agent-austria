# Veröffentlichung und eindeutige Paketstände

> **Sicherheitsnachtrag 0.17.66:** Der automatische Windows-Herausgebersignierweg ist derzeit hart gesperrt. Historische Signieranleitungen darunter erteilen keine Freigabe und funktionieren nicht als Override. Ein signerprivater Workspace, überprüfte Vorfahren/DACLs, Dateikustodie und Payloadattestation sind vorher neu abzunehmen. Der öffentliche Windows-Installer bleibt zurückgezogen. [Befunde und Maßnahmen](PRUEFUNG-DAYBREAK-0.17.66.md).

Stand: 5. Dezember 2026. **Arbeitsstand 0.17.43**; der aktuelle lokal geprüfte Android-Paketstand ist **0.17.43-test / 17043** im isolierten Emulator. Der [Nachweis](PRUEFUNG-ANDROID-API-0.17.43.md) benennt Paket und Grenzen. Frühere Originaldateien und Prüfsummen bleiben unverändert. Eine öffentliche Freigabe wurde nicht durchgeführt. [Veröffentlichungsplan mit Aufgaben](VEROEFFENTLICHUNGSPLAN.md)

## Aktueller Freigabestand

| Gegenstand | Belegter Stand | Offene Freigabeaufgabe |
| --- | --- | --- |
| Android-Test-APK .40 | Lokale Testsignatur; Gerätewechsel im isolierten Emulator mit einer vom Galaxy S22 erzeugten erfundenen Fotosicherung geprüft. 32 Paketprüfungen bestanden. | Kein verifizierter Herausgeber und keine öffentliche Produktfreigabe. .41 muss neu gebaut und geprüft werden. |
| Android-Herausgeber | `releases/identities/android-publisher.sha256` enthält `UNCONFIGURED`. | Langfristigen Signierer und Wiederherstellung seines Schlüssels festlegen; öffentlichen Fingerabdruck unabhängig bestätigen. |
| Android-App-Bundle / Play | Für den .40-Nachweis kein AAB-Bau und kein Play-Test belegt. | Eigenen Bundle-Bau, Signierung, ausgelieferte APKs und Updateweg im vorgesehenen Testkanal prüfen. |
| Windows | Früherer öffentlicher Installer zurückgezogen. Historischer Installation-/Updatenachweis 0.17.1 → 0.17.2. | Neuer signierter Installer, Installation, Startmenüstart, Update und Deinstallation auf Windows 11 fehlen für den aktuellen Stand. |
| Quellarchiv | .40: 372 Dateien, Vergleich der 39 eingebetteten Android-App-Dateien bestanden. | Für .41 Freigabeliste, Archiv, Prüfsummen, Lizenzhinweise und Start aus dem entpackten Archiv neu prüfen. |
| Weitere Plattformen | Browserprüfungen und ältere versionsbezogene Vorbelege. | Aktuelle reale iPad-/iPhone-, Ubuntu-, macOS- und weitere Android-Prüfungen getrennt dokumentieren. |

Die Paket- und Gerätebelege zu .40 stehen in der lokalen Auditmappe, Dokument **09 Gerätewechsel im Android-Emulator** und **Prüfprotokolle**. Der physische Galaxy-S22-Test gehört zu **.38**. Browserreferenzen sind Simulationen mit nachgebildeten nativen Hosts; sie ersetzen diese Gerätebelege nicht. Echte Portal-, Cloud- oder KI-Zugänge wurden damit nicht freigegeben. [Plattformmatrix](PLATTFORMEN.md)

## Versionen und Originaldateien festhalten

1. Im zentralen Freigabe-Checkout die vorhandenen Registereinträge übernehmen. Jeweils nur eine Freigabe bearbeiten. `python -B scripts/release_identity.py` zeigt die Kennungen. Für geänderte Paketbytes eine neue freie Version verwenden; `VERSION`, Anzeigen, Dateiname und Release-Notizen müssen zusammenpassen.
2. Windows behält innerhalb seiner Produktfamilie den UpgradeCode und erhält für eine neue Version einen neuen ProductCode. Android verwendet einen zur Version passenden steigenden versionCode; .40 trägt **17040**. Test-App und öffentliche App bleiben getrennte Paketfamilien.
3. Die Buildwege binden die fertigen Paketbytes an `releases/identities/<Version>-<Plattform>.sha256` mit den Familien `windows`, `android` und `android-test`. Eine bereits gebundene Ausgabe nicht unter derselben Kennung verändern. Zum erneuten Bereitstellen das geprüfte Original verwenden.
4. Registerdateien in Git und `release-files.txt` übernehmen. Mehrere Rechner benötigen einen gemeinsamen seriellen Freigabelauf. Eine lokale `.write-lock` koordiniert nur ihren Checkout; vor dem Aufheben einer liegen gebliebenen Sperre den vorherigen Lauf und seine Kandidaten prüfen.

## Signierung vorbereiten

**Android:** Für eine direkt verteilte öffentliche APK einen langfristigen Signierschlüssel außerhalb des Projekts verwalten. Ausschließlich den unabhängig bestätigten SHA-256-Fingerabdruck seines öffentlichen Zertifikats in `releases/identities/android-publisher.sha256` eintragen. `UNCONFIGURED` bleibt bis dahin eine bewusste Freigabesperre. Keystore und Passwort werden nicht in Git, Quellarchive oder Auditmappen aufgenommen. Der Build fragt das Passwort verdeckt ab. [Buildparameter](../android/README.md) · [Android-App-Signierung](https://developer.android.com/studio/publish/app-signing)

Die Test-App verwendet `at.energieagent.austria.test`, die öffentliche App `at.energieagent.austria`. Sie besitzen getrennte App-Daten. Eine öffentliche App neben der Test-App ist kein nachgewiesenes Update derselben Installation. Einen späteren Signiererwechsel einschließlich Datenmigration gesondert planen und testen.

**Windows:** Ein vorgesehenes Code-Signing-Zertifikat, seinen öffentlichen Fingerabdruck und das Microsoft-SignTool auf dem Freigaberechner prüfen. Der Release-Bau ist vorbereitet:

```powershell
python -B scripts/build_windows.py --release --sign-thumbprint "<40 Hex-Zeichen>" --signtool "<absoluter Pfad zu signtool.exe>"
```

Der Build prüft den gewählten Signierer, die Vertrauenskette und den Zeitstempel. Ein unsignierter Bau kann dieselbe Versionsnummer bereits für die Produktfamilie binden. Daher den vorgesehenen Freigabeweg vor dem Paketbau festlegen und genau das spätere Originalpaket testen. [Microsoft SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool)

## Vor einer öffentlichen Alpha

1. Den freizugebenden Git-Baum und seine erreichbare Historie auf private Daten, Zugangsdaten, Rechte an Bildern und Drittbestandteilen sowie versehentliche Binärpakete prüfen. MIT gilt für die Projektbeiträge; Lizenz- und Herkunftshinweise der Drittbestandteile erhalten.
2. Aus frischem Checkout und entpacktem Quellarchiv die passenden JavaScript-, Python-, JVM- und Browserprüfungen sowie `python -B scripts/check_release.py` ausführen. Übersprungene Prüfungen, Fehler und Umgebungsgrenzen ausdrücklich protokollieren.
3. Genau die vorgesehenen Installationspakete auf den ausgewiesenen Zielsystemen testen: Erstinstallation, Start, Update, Altprofil, Sicherung, Wiederherstellung, Löschung und Offline-Verhalten. Historische Nachweise nicht auf neue Paketbytes übertragen.
4. Datenschutzangaben, Hilfetexte, Lizenzhinweise, Support-/Sicherheitsmeldeweg und die offenen Rechts-/Storefragen aus dem Veröffentlichungsplan für den tatsächlich angebotenen Funktionsumfang abarbeiten. Ein bestandener Beispieltest ist keine rechtliche oder sicherheitstechnische Zertifizierung.
5. Quellstand, Originalpakete, Signaturen, Prüfsummen, genaue Testumgebungen und Release-Notizen zusammen archivieren. Im Entwurf Version, Alpha-Kennzeichnung, Dateien und bekannte Grenzen prüfen. Nach Veröffentlichung den öffentlichen Download ohne Anmeldung abrufen und dessen Hash mit dem getesteten Original vergleichen. [Vertraulicher Meldeweg](../SECURITY.md)

## Historische Belege

Der Windows-Gastnachweis **0.17.1 → 0.17.2** gilt ausschließlich für die archivierten damaligen MSI-Dateien. Die frühere [Quellcode-Alpha](https://github.com/Kubi-13/energie-agent-austria/releases/tag/v0.17.1-alpha.2) ist kein aktueller App-Download. Der damalige Entwicklungsstand .18 und seine [lokalen Tests](LOKALER-TEST-0.17.18.md) bleiben historische Unterlagen. [Updatebericht](UPDATE-PRUEFUNG.md)
