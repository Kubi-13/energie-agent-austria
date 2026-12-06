# Mein Tagesprofil mit einem Passkey schützen

Im lokalen Browserprofil lassen sich Vertrag, Preis, Einstellungen und gespeicherte Verbrauchstage gemeinsam verschlüsseln. Ein Passkey öffnet dieses eine Profil. Für die Beispiele und die Windows- und Android-Demo brauchst du kein Konto. Die Oberfläche im Android-Browser und die separat installierte Android-Demo sind verschiedene Ausgaben.

Mit **Nur für diese Sitzung** arbeitest du ohne Passkey. Beim Schließen oder Neuladen gehen die Eingaben aus dieser Sitzung verloren. Wenn du sie später weiterverwenden möchtest, kannst du eine verschlüsselte Sicherungsdatei mit getrenntem Rettungscode erstellen. Für dauerhafte Speicherung im Browser brauchst du einen Passkey mit PRF-Unterstützung.

## Einrichten und wieder öffnen

1. Starte die lokale Browser-App mit **Start.cmd**. Für Passkeys am Rechner eignet sich **localhost**. Bei unverändertem Standardport lautet die Adresse `http://localhost:8846/day.html`. Auf einem Tablet im WLAN brauchst du den festen DNS-Namen des Servers und vertrauenswürdiges HTTPS.
2. Wähle **Passkey einrichten**. Liegt an dieser Adresse bereits ein gültiger Haushalt, heißt die Schaltfläche **Haushalt mit Passkey schützen**. Bestätige die Einrichtung und das erste Öffnen im Dialog deines Geräts. Erst wenn das gelingt, ersetzt die App die gespeicherte Kopie durch die verschlüsselte Fassung.
3. Wähle beim nächsten Besuch **Mit Passkey öffnen**. Verwende dieselbe Adresse und dasselbe Browserprofil. Für diesen Schutz müssen Browser und Passkey-Anbieter die WebAuthn-Erweiterung **PRF** unterstützen.
4. Mit **Haushalt sperren** schließt du das Profil. Beim Wechsel in einen anderen Tab sperrt sich die geöffnete geschützte Ansicht ebenfalls. Auf dem gemeinsam genutzten Tablet kann weiterhin **Beispiel ohne Anmeldung ansehen** gewählt werden.

Ein Browserstand aus einer früheren Version kann noch lesbare Daten enthalten. **Haushalt mit Passkey schützen** ersetzt die alte Kopie erst nach erfolgreicher Prüfung und Verschlüsselung. Die Beispieldaten und eine neue Sitzung öffnen diesen Haushalt nicht. Unter **Älteren Browserstand entfernen** kannst du die alte Kopie ausdrücklich löschen.

Beim Wechsel von einem älteren Stand schließe die bisher geöffneten App-Tabs und starte die aktualisierte App neu.

**Wichtig vor der Einrichtung:** Bei Verlust des Passkeys oder beim Löschen der Websitedaten brauchst du eine vorher erstellte Sicherung, um das Tagesprofil wiederherzustellen. Es gibt keine zentrale Datenkopie und keinen Passwort-Reset. Unter **Daten → Sicherung öffnen** erstellt die App ab 0.17.13 eine verschlüsselte `.eaa-backup`-Datei mit einem getrennt aufzubewahrenden Rettungscode aus neun Gruppen. Prüfe die gespeicherte Datei zunächst zur Probe. Früher heruntergeladene lesbare JSON-Dateien werden dadurch nicht nachträglich verschlüsselt. Bei einem Wechsel von `127.0.0.1` auf `localhost` oder zu einem anderen Port zeigt der Browser einen anderen Speicherbereich. Vorhandene Haushaltsdaten findest du unter ihrer bisherigen Adresse.

## Gerät oder Passkey wechseln

Mit einer vollständigen Haushaltssicherung und ihrem Rettungscode kannst du auf der Browser-Startseite **Sicherung wiederherstellen** wählen. Prüfe die Datei und bestätige den Inhalt. Danach richtet die App einen neuen geeigneten Passkey ein; erst nach dessen erfolgreicher Einrichtung wird die geschützte Kopie gespeichert. Dieser Ablauf benötigt den alten Passkey nicht. Er überträgt weder das alte Passkey-Geheimnis noch Portal- oder API-Zugänge. Eine abgebrochene Einrichtung ersetzt das vorhandene Profil nicht.

In einem bereits geöffneten Tagesprofil steht die Wiederherstellung auch unter **Daten → Sicherung öffnen** zur Verfügung. Dort bleibt der vorhandene Passkey-Schutz beziehungsweise die bisherige Speicherwahl bestehen. Eine Sicherung ausschließlich der Android-Anschlussangaben wird in diesem geöffneten Profil geprüft und ändert weder Vertrag noch Verbrauchshistorie; sie ist keine vollständige Wiederherstellung eines verlorenen Tagesprofils. [Einfache Anleitung, Plattformumfang und Löschgrenzen](SICHERUNG.md)

Das Hinzufügen eines zweiten Passkeys zu demselben bestehenden Profil ist noch nicht implementiert. Eine Wiederherstellung mit neuem Passkey ersetzt diese Funktion nicht.

## Was der Passkey schützt

Der Passkey-Anbieter bestätigt die lokale Benutzerprüfung. Die App leitet aus dem Ergebnis von WebAuthn PRF mit HKDF einen Schlüssel ab und verschlüsselt mit AES-GCM. Sie prüft beim Öffnen, ob der verschlüsselte Inhalt unverändert ist. Der Schlüssel für das geöffnete Profil ist nur während der Sitzung im Arbeitsspeicher verfügbar. Auf dem entsperrten Bildschirm sind die Daten lesbar. Ein kompromittierter Browser, schädlicher Code unter derselben App-Adresse und bereits heruntergeladene Exporte liegen außerhalb dieses Schutzes. [WebAuthn-Standard und PRF](https://www.w3.org/TR/webauthn-3/#prf-extension)

Der Schutz betrifft die lokale Browser-Tagesansicht. Die separate Stationsoberfläche, persönliche Dateien und Anmeldungen im Netzbetreiberportal haben eigene Zugriffsregeln. Das geschützte Tagesprofil öffnet keine Verbindung zur Netzbetreiber-API. Der getrennte private API-Versuch ist in der Browser-Tagesansicht auf eine Sitzung im Arbeitsspeicher begrenzt. Auch eine Person mit gültiger ID Austria müsste die Berechtigung für einen bestimmten Zählpunkt gesondert vom Netzbetreiber erhalten.

## Prüfstand der Alpha

Im Offline-Test mit Chromium 158, einem virtuellen CTAP2.1-Authenticator und erfundenen Vertragsdaten gelang der Durchlauf von der Einrichtung über Speichern und Sperren bis zum erneuten Öffnen. Auch das Umstellen eines bestehenden synthetischen Profils und das anschließende Entfernen des geschützten Haushalts wurden im Browser geprüft. Ein veränderter verschlüsselter Datensatz ließ sich nicht öffnen. Ein Authenticator ohne PRF führte zu keiner gespeicherten Passkey-Verknüpfung. Es wurden weder ein persönlicher Gerätepasskey noch ein Behördenkonto verwendet. Die Prüfung mit Windows Hello, mobilen Passkey-Anbietern und physischen Sicherheitsschlüsseln steht noch aus.

## Wie später ein Online-Konto hinzukommen kann

| Zugang | Vorgesehene Aufgabe | Voraussetzung |
|---|---|---|
| Passkey für ein Online-Konto | Anmeldung mit einer zufälligen internen Konto-ID und einer vom Server verifizierten WebAuthn-Signatur | Feste HTTPS-Domain, registrierter öffentlicher Schlüssel, einmalige serverseitige Challenge und geprüfte Sitzung |
| ID Austria | Freiwillige Anmeldung über OpenID Connect | Den Betreiber und die Anwendung als Service Provider registrieren. Die Referenzumgebung testen und nur die benötigten Attribute konfigurieren. [Offizielle Registrierung](https://www.id-austria.gv.at/de/unternehmen-service-provider/service-provider-werden/registrierung) · [OIDC-Anbindung](https://www.id-austria.gv.at/de/developer/anbinden/anbindung-mit-openid-connect) |
| EUDI-Wallet | Freiwilliger, zweckgebundener Identitätsnachweis | Als vertrauender Dienst registrieren, benötigte Attribute festlegen und den Wallet-Nachweis einschließlich Aussteller, Gültigkeit und Sitzungsbindung prüfen. [Information der EU-Kommission](https://ec.europa.eu/digital-building-blocks/sites/spaces/EUDIGITALIDENTITYWALLET/pages/713526976/FAQ) |

Ein späterer Server ordnet verifizierte Nachweise einer internen Konto-ID zu. Eine zusätzliche Anmeldemethode darf erst nach erneuter Bestätigung im bereits angemeldeten Konto und Prüfung des neuen Nachweises verknüpft werden. Gleiche Namen, E-Mail-Adressen oder Zählpunktangaben führen keine Konten zusammen. Weder ein ID-Token noch eine Ausweisnummer taugt als Schlüssel für die lokale Datei. Die Freigabe von Zählerdaten und die Einwilligung in einen Zusatzagenten bleiben eigenständige Entscheidungen. Für diese Architektur wird keine Blockchain benötigt.
