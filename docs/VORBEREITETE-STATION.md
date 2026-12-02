# Vorbereitete Lesestation für den Wiener AM550

Im Alltag genügt das Tablet: QR-Code mit seiner normalen Kamera öffnen, Verbindung bestätigen, Verbrauch sehen. Eine kleine, dauerhaft eingeschaltete Linux-Station bleibt am Lesekopf und sammelt unabhängig vom Tablet. Ein ausgeschaltetes Tablet unterbricht die Aufzeichnung nicht. Nach einem Stationsneustart übernimmt ein eingerichteter Systemdienst den Start und den Zugriff auf den geschützten Zählerschlüssel.

Diese Anleitung richtet sich an die Person, die die Station vorbereitet. Sie ist kein zusätzlicher Einrichtungsbogen für ältere Nutzer. Die Software liefert einen Prototyp und eine Dienstvorlage; eine fertig ausgelieferte, am echten AM550 erprobte Hardware gibt es damit noch nicht. Der Feldtest mit echtem Wiener AM550, Stromausfall, Netzwerkunterbrechung sowie Android- und iPad-Tablets steht aus.

## Was vor der Übergabe erledigt sein muss

- Ein geeigneter optischer Lesekopf sitzt außen am AM550; der Zähler wird nicht geöffnet. Seine Kundenschnittstelle ist bei Wiener Netze aktiviert.
- Die Station hat Strom, einen erreichbaren seriellen Anschluss und Verbindung zum Heimnetz. WLAN-Empfang am Zählerplatz vor Ort prüfen; das Tablet und die Station müssen einander im Netz erreichen können.
- Linux, Python ab 3.11 und systemd ab 250 sind vorhanden. Diese Vorlage richtet keinen Computer und kein WLAN automatisch ein.
- Die Station erhält eine feste private IPv4-Adresse, etwa durch eine DHCP-Reservierung. Der gewählte lokale DNS-Name muss auf diese Adresse zeigen.
- Das HTTPS-Zertifikat passt zum verwendeten Namen oder zur IP-Adresse und wird vom Tablet bereits als vertrauenswürdig erkannt. Diese Prüfung gehört zur einmaligen Vorbereitung. Ein QR-Code ersetzt keine Zertifikatsprüfung. Keine Browserwarnung umgehen. Eine Vertrauensänderung am Tablet muss die besitzende Person selbst oder eine ausdrücklich beauftragte Person vornehmen.
- Stationsbetrieb, Zertifikatserneuerung und Wiederherstellung sind einer vertrauten betreuenden Person zugeordnet. Ein abgelaufenes Zertifikat darf nicht durch Abschalten von HTTPS umgangen werden.

## Zähler im Keller oder außerhalb der WLAN-Reichweite

Die lokale Verbindung hat zwei getrennte Strecken: **AM550 → optischer Lesekopf → Station** und **Station → Heimnetz → Tablet**. Das Zähler-WLAN ist dafür keine Voraussetzung. Die Station muss aber einen erreichbaren Weg in dasselbe private Netz wie das Tablet haben; ein QR-Code oder eine Zählpunktnummer überbrückt keine Funklücke.

Wenn eine passende Leitung verlegt werden kann, ist ein Ethernet-Anschluss der Station an den Heimrouter die erste zu prüfende Möglichkeit. Andernfalls muss die betreuende Person die örtlich passende Netzwerkverbindung planen und zuverlässig erproben. Reichweite, Stromversorgung, Router-Isolation und die Erreichbarkeit aus dem Tablet-WLAN gehören zur Standortprüfung. Keine beliebig lange passive USB-Verlängerung voraussetzen. Eingriffe in Zähleranlage oder gemeinsame Gebäudetechnik sind kein Einrichtungsschritt dieser App.

Die Station kann bei fehlender Tablet-Verbindung lokal weiter sammeln. Nach Wiederverbindung liefert sie die noch innerhalb ihrer Aufbewahrungsfrist vorhandenen Intervalle nach. Der unterstützte Betrieb verwendet das private Heimnetz; die Vorlage richtet weder Mobilfunk noch VPN, Handy-Weiterleitung oder Internetfreigaben ein. Die [Wiener-Netze-Unterlagen](https://www.wienernetze.at/smart-meter-kundenschnittstelle) beschreiben den Infrarotadapter und ordnen die Übertragung ab dem Adapter dem eigenen Kundennetz zu.

## Station vorbereiten

Die folgenden Pfade sind Beispiele für eine vom Helfer verwaltete Linux-Station. Das Dienstkonto heißt `energie-agent`, die unveränderten Programmdateien liegen unter `/opt/energie-agent-austria`. Das Konto braucht Zugriff auf genau den verwendeten seriellen Anschluss. Die dafür zuständige Gruppe heißt auf manchen Distributionen `dialout`; diese Zuordnung vor Ort prüfen.

1. Ein eingeschränktes Dienstkonto vorbereiten. Den Datenordner `/var/lib/energie-agent-austria` mit Eigentümer `energie-agent` und Modus `0700` anlegen. Den Ordner `/etc/energie-agent-austria` mit Eigentümer `root` und Modus `0700` anlegen. Programmdateien sollen durch das Dienstkonto nicht veränderbar sein.
2. Unter dem Dienstkonto die vorhandene lokale Einrichtung einmal ausführen. Sie fragt Zählpunkt und Kundenschlüssel im Terminal ab; der Schlüssel wird verdeckt eingegeben. Der Aufruf enthält keine Schlüssel:

   ```sh
   sudo -u energie-agent env XDG_DATA_HOME=/var/lib python3 -B /opt/energie-agent-austria/start.py --station
   ```

   Nach erfolgreicher Zuordnung die Station mit Strg+C beenden. Im geschützten Datenordner liegt die Konfiguration. Noch keine Portweiterleitung und keine Freigabe ins Internet anlegen.
3. Den AM550-Schlüssel auf genau dieser Station für den unbeaufsichtigten Dienst verschlüsseln:

   ```sh
   sudo python3 -B /opt/energie-agent-austria/station_service.py encrypt-key --output /var/lib/energie-agent-austria/am550-key.cred
   ```

   Der Helfer fragt verdeckt nach dem Schlüssel. Er gibt ihn über eine Pipe an `systemd-creds` weiter, nicht als Befehlsargument und nicht als Umgebungsvariable. Es entsteht ausschließlich eine neue verschlüsselte Datei. Der Helfer überschreibt keine vorhandene Datei. Der private Datenordner muss bereits wie in Schritt 1 vorbereitet sein. Die verschlüsselte Quelldatei bleibt nur für root lesbar; das Dienstkonto kann sie beim Zurücksetzen als Eintrag in seinem eigenen Datenordner entfernen. Die Entschlüsselung ist an den Stationsrechner und seine Systemkonfiguration gebunden; eine Kopie der Datei allein ist kein vollständiger Wiederherstellungsplan. [systemd-creds-Dokumentation](https://www.freedesktop.org/software/systemd/man/latest/systemd-creds.html)
4. Die vorbereitete Zertifikatskette als `/etc/energie-agent-austria/station-cert.pem` und den privaten TLS-Schlüssel als `/etc/energie-agent-austria/station-tls-key.pem` ablegen. Der private Schlüssel darf nur für root lesbar sein. TLS- und Zählerschlüssel gehören weder in den Projektordner noch in GitHub, QR-Karten oder Supportnachrichten.
5. Die [Dienstvorlage](../deploy/energie-agent.service.example) prüfen und unter `/etc/systemd/system/energie-agent.service` ablegen. Adresse, DNS-Name und `DeviceAllow` müssen zum Standort passen. Bei einem anderen Anschluss als `/dev/ttyUSB0` auch die Einschränkung anpassen. `LoadCredentialEncrypted` verweist auf die Datei im App-Datenordner; `ENERGIE_MANAGED_CREDENTIAL=1` kennzeichnet diese verwaltete Ablage. Das Kennzeichen nicht bei einem weiterhin extern unter `/etc` abgelegten Zählerschlüssel setzen. Die Vorlage enthält absichtlich keine automatische Geräteerkennung im laufenden Dienst.
6. Erst auf der vorbereiteten Station den Dienst prüfen und aktivieren:

   ```sh
   sudo systemd-analyze verify /etc/systemd/system/energie-agent.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now energie-agent.service
   sudo systemctl status energie-agent.service
   ```

   Die App installiert oder aktiviert diesen Dienst nicht selbst. Ohne Konfiguration, feste private Adresse, TLS oder gültiges Credential beendet sich `--prepared` ohne Rückfragen. Die Dienstvorlage versucht einen fehlgeschlagenen Start nach zehn Sekunden erneut, etwa wenn die Netzwerkadresse beim Hochfahren noch nicht verfügbar ist.

Der Dienst erhält den Schlüssel über `LoadCredentialEncrypted=am550-key:…`. systemd entschlüsselt ihn für das Dienstkonto und stellt ihn unter `CREDENTIALS_DIRECTORY` lesbar bereit. Unsere Software liest ausschließlich `am550-key`, akzeptiert nur den erwarteten Schlüsselumfang und verwirft Links, unzulässige Dateitypen und unsichere Dateirechte. Administratoren und ein kompromittierter Stationsprozess können trotzdem Zugriff erhalten; die verschlüsselte Ablage ersetzt keine gepflegte und geschützte Station. [systemd.exec: Credentials](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#Credentials)

## Tablet über QR-Code übergeben

Nach der Vorbereitung erzeugt die helfende Person eine kurz gültige Kopplungskarte auf der Station. Der Befehl muss unter demselben Dienstkonto und mit demselben Datenordner laufen:

```sh
sudo -u energie-agent env XDG_DATA_HOME=/var/lib python3 -B /opt/energie-agent-austria/pairing.py --base-url https://energie-station.home.arpa:8765/ --output /var/lib/energie-agent-austria/kopplung.html
```

Die HTTPS-Adresse ist die vorher geprüfte Adresse dieser Station. Die Karte enthält eine Einladung zur Kopplung, keinen Zählerschlüssel. Sie ist nur für diese Übergabe bestimmt, für einen Tablet-Zugang einlösbar und nach 15 Minuten abgelaufen. Zeige sie der besitzenden Person unmittelbar zur Einrichtung; veröffentliche sie nicht. Für ein weiteres Tablet oder eine abgelaufene Einladung muss eine neue Karte erstellt werden. Eine neue Karte ersetzt die bisherige Einladung.

Wurde die Karte zuerst mit einem Handy geöffnet, aber noch nicht bestätigt, kann die gültige Einladung noch am Tablet verwendet werden. Hat das Handy die Kopplung bestätigt, braucht das Tablet eine eigene neue Karte. Eine Kopplung wird nicht vom Handy weitergereicht. Beide Geräte sprechen anschließend selbstständig mit der Station; das Handy muss dafür nicht in der Nähe bleiben.

Vorhandene Dateien werden nicht überschrieben. Verwende für die nächste Karte beispielsweise `/var/lib/energie-agent-austria/kopplung-2.html`. Alte Karten bleiben private Dateien, auch nach Ablauf; verwalte und lösche sie am jeweiligen Speicherort. Der lokale QR-Generator unterstützt höchstens 106 ASCII-Zeichen für den vollständigen Link einschließlich Einladung. Verwende deshalb einen kurzen Stationsnamen. Bei zu langer Adresse wird keine Karte erstellt; die Anleitung verlangt dann eine kürzere Adresse.

Für eine unterbrochene Antwort kann dieselbe noch geöffnete Tabletseite den Versuch bis zum Ablauf wiederholen. Dabei muss sie genau denselben zufälligen 256-Bit-Tablet-Zugang verwenden. Ein zweites Tablet oder ein neuer Zugang kann eine bereits eingelöste Einladung nicht übernehmen. Die Station hält die Zugangswerte als SHA-256-Prüfwerte vor. Bis zu acht QR-Zugänge pro Zählerzuordnung sind möglich, auch nur vorübergehend verwendete Zugänge zählen dazu.

Für die Person am Tablet bleiben drei Schritte:

1. Die normale Tablet-Kamera auf die Kopplungskarte richten und den erkannten Link öffnen.
2. **Dieses Tablet verbinden** bestätigen. **Auf diesem Tablet merken** ist eine sichtbare, freiwillige Wahl; ohne Merken gilt die Verbindung nur für die aktuelle Sitzung und später wird eine neue Kopplungskarte benötigt.
3. **Verbrauch ansehen.** Nach der Kopplung erscheint die Tabletansicht. Die Station sammelt weiter, auch wenn die Anzeige geschlossen wird.

Erste vollständige Viertelstunden entstehen erst nach kontinuierlichem echtem Empfang. Die Software ergänzt keine erfundene Vergangenheit. Ein verwendeter oder abgelaufener QR-Code soll eine verständliche Meldung zeigen, nicht zur technischen Einrichtung zurückführen. Fehlt auf einem Tablet die Kamera-Linkerkennung, öffnet eine vertraute Person den Link der Karte dort; der normale Betrieb benötigt danach weder Kamera noch Rechnerbedienung.

## Zugänge widerrufen

Wenn ein Tablet verloren geht oder die acht Zugänge belegt sind, kann die betreuende Person alle QR-Zugänge und die aktuelle Einladung unter dem Stationskonto entfernen:

```sh
sudo -u energie-agent env XDG_DATA_HOME=/var/lib python3 -B /opt/energie-agent-austria/pairing.py --revoke-tablets
```

Der manuelle zwölfstellige Stationscode bleibt dabei gültig. Gemerkte Browser-Sitzungen lassen sich mit `pairing.py --list-tablets` auflisten und mit `pairing.py --revoke-tablet ID` anhand ihrer öffentlichen zwölfstelligen Geräte-ID einzeln widerrufen. Für einen Widerruf aller Zugänge müssen gewünschte Tablets anschließend mit neuen Karten verbunden werden. Der Widerruf entfernt keine Messhistorie und keine bereits gespeicherten Browserdaten.

Der bisherige Befehl `start.py --forget-reader` entfernt nach Beenden der Station die Leserzuordnung und widerruft Zugänge; die Messhistorie bleibt dabei bestehen. Für die vollständige Rücksetzung der verwalteten Haushaltsdaten verwende den folgenden Ablauf.

## Aufbewahrung und Außerbetriebnahme

Die Station bewahrt einzelne Messintervalle standardmäßig 90 Tage auf. In **Lokale Daten → Wie lange bleiben meine Messwerte?** lassen sich 30, 90 oder 365 Tage wählen. Eine kürzere Frist entfernt ältere Werte unmittelbar, eine spätere Verlängerung bringt sie nicht zurück. Der laufende Server bereinigt auch bei geschlossenem Tablet. Nach einem ausgeschalteten Zeitraum wird beim Start bereinigt.

Für die Außerbetriebnahme wählt die besitzende Person **Lokale Daten → Haushalt löschen … → Gerät und Lesestation** und bestätigt **Endgültig löschen**. Die App stoppt die Aufzeichnung und entfernt ihre verwalteten Haushaltsdaten, einschließlich aller Historien in diesem Datenordner, Zählerzuordnung, Gerätezugängen und der neuen verwalteten verschlüsselten Schlüsseldatei. Ein Rücksetzmarker ohne Haushaltsdaten bleibt absichtlich bestehen. Er verhindert die automatische Wiederaufnahme der Messung.

Beim vorbereiteten Linux-Dienst bleibt danach ein Abschluss durch die betreuende Person erforderlich:

1. Andere noch verwendete Handys oder Tablets zunächst an der zurückgesetzten Station öffnen, damit sie den Rücksetzstatus erhalten. Für weiterhin ausgeschaltete Geräte die Websitedaten später am Gerät entfernen. Ein ausgeschaltetes Gerät lässt sich nicht unmittelbar fernlöschen.
2. Den Dienst anschließend beenden und für eine Außerbetriebnahme deaktivieren:

   ```sh
   sudo systemctl disable --now energie-agent.service
   ```

   Erst mit dem Ende des Dienstes gibt systemd das temporäre Credential-Verzeichnis frei. Die App kann dieses vom Betriebssystem bereitgestellte Verzeichnis nicht selbst entfernen.
3. Falls die App eine unterbrochene Löschung meldet, nach dem gestoppten Dienst unter demselben Stationskonto abschließen:

   ```sh
   sudo -u energie-agent env XDG_DATA_HOME=/var/lib python3 -B /opt/energie-agent-austria/start.py --finish-erasure
   ```

   Der Befehl benötigt einen bereits vorhandenen Rücksetzmarker und eine Bestätigung mit `LOESCHEN` im Terminal. Er entfernt nur die bekannten App-Haushaltsdateien und lässt den Marker bestehen. Er ist ein Helferwerkzeug für Fehlerfälle; die ältere Person muss ihn nicht bedienen.
4. Bei einer älteren Installation den externen AM550-Schlüssel, beispielsweise `/etc/energie-agent-austria/am550-key.cred`, am tatsächlich verwendeten Ort entfernen. Externe TLS-Dateien, private Kopplungskarten, Downloads und Sicherungskopien ebenfalls anhand der Standortdokumentation behandeln. Die App meldet solche Grenzen ausdrücklich und löscht keine beliebigen fremden Dateien.

Soll dieselbe Station später bewusst neu eingerichtet werden, zuerst sicherstellen, dass die alte Aufzeichnung beendet und eine begonnene Löschung abgeschlossen ist. Danach die Einrichtung unter dem Dienstkonto ausdrücklich mit `start.py --setup-reader` starten. Erst ein erfolgreicher physischer Zählertest hebt den Rücksetzmarker auf. Den verwalteten Schlüssel und die Dienstkonfiguration anschließend wie oben neu vorbereiten und prüfen. Ein bloßer Neustart des alten Dienstes hebt die Rücksetzung nicht auf.

Die logische Löschung ist keine Garantie gegen Rekonstruktion aus Flash-Blöcken, Dateisystem-Snapshots oder externen Sicherungen. Vor Weitergabe der Hardware das zum Betriebssystem und Datenträger passende Löschverfahren durchführen. Der [Datenschutzhinweis](../PRIVACY.md) nennt alle Speicherorte und Grenzen.

## Vor der Übergabe prüfen

- Empfang und Messwertzuordnung am wirklichen AM550 bestätigen; erst dann als funktionierende Station übergeben.
- Tablet schließen und erneut öffnen: mit ausdrücklich gewähltem Merken muss die Verbindung wieder verfügbar sein.
- Station kontrolliert neu starten: Dienst, Schlüssel und Historie müssen ohne Eingabe am Terminal wieder bereitstehen.
- Verbindung kurz unterbrechen: fehlende Werte bleiben als Lücke sichtbar; der Empfang soll sich erholen.
- Kopplungskarte nach Benutzung erneut öffnen: dieselbe Einladung darf kein weiteres Gerät koppeln.
- Standortadresse und Zertifikat nach einem Routerneustart prüfen. Ein geändertes WLAN oder ein Stationswechsel braucht erneut Unterstützung.

Diese Vor-Ort-Prüfung wurde hier noch nicht ausgeführt. Die automatisierten Tests prüfen die Softwarepfade mit künstlichen Werten. Änderungen an Betriebssystem, Zertifikaten und Dienstkonfiguration bleiben bewusst Teil der betreuten Vorbereitung.
