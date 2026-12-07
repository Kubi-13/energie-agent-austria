# Android-Pilot: sechs verbindliche Abnahmen

> **Aktueller Status, 7. Dezember 2026:** API-Freigabe vom Nutzer gemeldet; frühere INACTIVE- und Pausenangaben sind historische Stände. Der [neue Ablaufplan](PILOTPLAN-NACH-API-FREIGABE.md) beschreibt den Weg vom aktuellen 0.17.67 bis zum privaten Ein-Zähler-Pilot. Technische Abnahmen und echter Pilot bleiben offen; diese Aktualisierung startet keinen Abruf.

> **Sicherheitsnachtrag 0.17.66:** TLS- und Anmeldegrenzen des Python-Hosts sind gehärtet, alte nicht authentisierte serielle Liveprofile und Windows-Herausgebersignierung gesperrt. Android-Sicherungsübergaben erhalten vorläufig eine Ressourcenbegrenzung. Die sechs Echtabnahmen bleiben offen; es gab keinen echten Betreiberabruf oder neuen Gerätetest. [Nachweise und Grenzen](PRUEFUNG-DAYBREAK-0.17.66.md).

> **Neue beauftragte Vorbereitung 0.17.64, 6. Dezember 2026:** Native Transport-/JSON-/Zugangsspeicherbausteine sowie die interne simulierte Abrufkette sind ergänzt und lokal geprüft. Eine verspätete Speicherung nach Sitzungsschluss ist korrigiert. Diese Arbeit ist keine Wiederaufnahme eines automatischen Echtpiloten; der offizielle Zugang, echte Netzwerk-/Anmeldepfad und die sechs Abnahmen bleiben offen. [Umfang, Fehler und Nachtests](PRUEFUNG-ANDROID-ANSCHLUSS-0.17.64.md).

Stand: 6. Dezember 2026. Das übergeordnete Arbeitsziel ist derzeit pausiert und umfasst weiterhin alle sechs Schritte bis zum berechtigten Echtpilot. Eine bestandene Beispielprüfung schließt weder den echten Anschluss noch den Pilot ab. Die lokale Ausgabe und eine mögliche Cloud-Ausgabe bleiben getrennt.

## Geplanter privater Einstieg mit einem eigenen Zählpunkt

Der Nutzer bietet seinen eigenen berechtigten Zählpunkt für einen späteren ersten Versuch an. Die Application wurde erneut als **INACTIVE / keine neue Antwort** bestätigt. Der automatische Pilot hat nicht begonnen. Die aktuelle Android-Version 0.17.63 enthält weiterhin keine INTERNET-Berechtigung; Transport, Zugangsspeicher und Jobs bedienen Beispiele. Ein eigener Zählpunkt und eine spätere ACTIVE-Anzeige allein ersetzen die technische Abnahme nicht.

Vor einem Start müssen die folgenden Grenzen tatsächlich geprüft sein:

- Ein offiziell zugelassener Datenweg und das konkrete Anmeldeprofil sind bestätigt. Zählpunkt, Einheit, Register, Qualität, Zeitbezug und tatsächlich verfügbare Tages-/Viertelstundenwerte sind bekannt. Geheimnisse werden ausschließlich in der vorgesehenen geschützten Geräteeingabe erfasst.
- Ein eigenes Pilotpaket trennt reale Daten, Zugangsspeicher und Jobs von Beispielen und vorhandenen Haushalten. HTTPS, Fristen, Erneuerung, Widerruf, Nachlieferungen und sichere Fehlerberichte sind mit künstlichen Antworten geprüft. Es enthält keine gemeinsame vertrauliche Entwicklerberechtigung.
- Daten bleiben lokal verschlüsselt. Der lokale Agent arbeitet ohne externen Dienst; der Zusatzagent bleibt ausgeschaltet. Rechnungen und Messwerte werden weder für Training noch für Support-Uploads weiterverwendet. Aufbewahrung, Export, Sicherung und Abschlusslöschung sind vorher beschrieben und getestet.
- Die ersten gelieferten Werte werden für denselben abgeschlossenen Zeitraum mit dem offiziellen Portal verglichen. Datenlücken bleiben Lücken; eine nicht bestätigte Einheit oder Registerbedeutung sperrt die fachliche Übernahme. Abweichungen werden geklärt statt still korrigiert.

### Erste Etappe: sieben Kalendertage nach bestandenem Einstieg

| Zeitpunkt | Vorgang und Nachweis |
| --- | --- |
| Tag 0 | Einen Zählpunkt bewusst bestätigen, minimalen Zeitraum abrufen und Datenherkunft sowie Werte mit dem offiziellen Portal abgleichen. Erst nach Übereinstimmung täglichen Betrieb aktivieren. |
| Tag 1–3 | Täglich denselben abgeschlossenen Messzeitraum vergleichen: Tagesmenge, vorhandene Intervalle, Qualität, Lieferverzögerung und Korrekturen. Nur begrenzte Statusdaten protokollieren; keine Zugangsdaten oder privaten Messreihen in öffentliche Unterlagen aufnehmen. |
| Tag 4 | Kontrollierte Offlinezeit und Neustart prüfen. Nachholen bleibt begrenzt, ohne Duplikate oder Vermischung mit Beispielen. Das Gerät bleibt für andere Haushaltsprofile unverändert. |
| Tag 5 | Verschlüsselte Sicherung und Wiederherstellung in getrennter Testinstallation prüfen. Wiederherstellung erneuert keine abgelaufenen Rechte und meldet nicht automatisch neu an. |
| Tag 6 | Widerruf/Abmelden prüfen: keine neuen Übernahmen oder unberechtigten Erneuerungen, auch bei verspäteten Antworten. |
| Tag 7 | Pilotdaten im vereinbarten Umfang löschen, Abschlussprüfung dokumentieren und offene Abweichungen bewerten. Eine Verlängerung oder Aufnahme anderer Haushalte ist ein eigener nächster Schritt. |

Dies ist ein Plan, kein bereits laufender Job und keine 14-Tage-Abnahme. Die vollständige Dauerprüfung und beide Netzgebiete bleiben erforderlich. Solange Zugang oder echte App-Anbindung fehlen, wäre ein getrennt beauftragter lokaler Test einer selbst heruntergeladenen Portaldatei möglich. Er ist ausdrücklich kein automatischer API-Pilot.

[Späteres Rechnungs- und OCR-Ziel](PROJEKTZIEL.md#späteres-projektziel-digitale-rechnungen-und-bedarfsgerechtes-ocr-training) · [Datenschutzgrenzen](PILOT-DATENSCHUTZ.md) · [Offene Anbindung](API-NACH-FREIGABE.md)

## Aktuelle Zwischenetappe: synthetischer Pilot Wien und Niederösterreich

Der Nutzer hat für seine Abwesenheit die Vorbereitung und Prüfung mit ausschließlich synthetischen Daten sowie einen anschließenden Handytest beauftragt. 0.17.51 bereitete die Anschlussprüfung vor und legte den fehlenden vollständigen NÖ-Verbrauchshistorienpfad offen. 0.17.52 ergänzt diesen als ausdrücklich fiktiven, getrennten Beispielpfad einschließlich App-Sicherung und Wiederherstellung. Dessen tatsächliche Paket-, Emulator- und Handybelege werden getrennt geführt. Ein gemeinsames Fachmodell wird dabei getestet; ein echtes NÖ-API-Antwortformat wird nicht erfunden.

Alle sechs nachstehenden Echtbetriebsschritte bleiben erhalten. Sie gelten erst nach ihren tatsächlichen Nachweisen als abgeschlossen. Ein beschleunigter 14-Tage-Test bedeutet keine 14 real verstrichenen Tage, und die Beispielzustimmung ersetzt keine Betreiberfreigabe.

## Umfang des ersten Piloten

Der Nutzer hat den Pilotumfang auf **Wien und Niederösterreich** erweitert: Wiener Netze und Netz Niederösterreich werden mit jeweils einem berechtigten Anschluss und einem bestätigten Zählpunkt pro Installation auf Android geprüft. Beginn mit dem zuerst tatsächlich zugelassenen Weg; Pilotbereitschaft für beide Regionen erst nach beiden Nachweisen. Der lokale Agent bleibt freiwillig. Viertelstunden werden nur verwendet, wenn Zählerkonfiguration, tatsächlich gelieferte Daten und Freigabe sie erlauben. Andere Netzgebiete bleiben sichtbar mit ihrem tatsächlichen Unterstützungsstand; kein anderer Betreiber wird über den Wiener Anschluss behandelt. Ein Stromlieferant wie EVN ist nicht automatisch der zuständige Netzbetreiber.

Der Nutzer bestätigte am 6. Dezember 2026 zum Wiener Zugang: **Application weiterhin INACTIVE oder keine neue Antwort**. Für Netz Niederösterreich liegt hier kein belegter freigegebener nativer Datenzugang vor. Der aktuelle Android-Betrieb nimmt keine echten Zugangsdaten an. Vorhandene Beispiel-Zugänge und Jobs sind kein Ersatz für einen echten Anschluss.

| Schritt | Erforderliches Ergebnis | Aktueller Stand und belastbarer Nachweis |
| --- | --- | --- |
| **1. Anschlussfähigkeit prüfen** | Betreiber und bestätigten Zählpunkt zu tatsächlich verfügbaren Tages-/Viertelstundenwerten sowie Übertragungsverzögerung zuordnen. | 0.17.51 bereitet die lokale Prüfung vor. Optional angegebene Konfiguration, Portalauflösung und Lieferhäufigkeit sind eigene unbestätigte Hinweise; sie erteilen keine Rechte und belegen keine echte Lieferung. Die aktuelle Verbindung bleibt offen. Eine belegte Providerantwort steht aus. |
| **2. Echten Android-Anschluss bauen** | Zulässige Anmeldung, begrenzten HTTPS-Abruf, getrennten echten Zugangsspeicher, Erneuerung und Widerruf durchgängig prüfen. | Offen. Öffentliche Session-Konstruktoren, Zugangsspeicher und Jobs bedienen bisher ausdrücklich Beispiele. Eine aktivierte Application allein bestätigt weder einen erlaubten öffentlichen nativen Client noch das vollständige Tokenprofil. |
| **3. Eigene Historie anbinden** | Berechtigte echte Werte nach Zählpunktbestätigung samt Einheit, Register, Qualität und Korrekturen in eigene Historie übernehmen; echte Hintergrundabrufe und Nachholen. | Beispiel- und lokale Speicher-/Auswertungsbausteine vorhanden. Eigener Android-Haushalt erhält noch keinen echten Provideradapter. Echter Quellenvertrag, reale Historien-/Jobgrenze und deren Abnahme fehlen. |
| **4. Fristen vollständig durchsetzen** | Zugangsdauer, Messzeitraum und Löschfrist getrennt behandeln; Sicherung, Wiederherstellung und verspätete Antworten berücksichtigen. | Beispielgrenzen und sichere Abbruchbausteine vorhanden. Bindende echte Fristquelle sowie deren vollständige Durchsetzung für reale Daten einschließlich Export/Sicherung offen. Eine Nutzerangabe ersetzt keine Fristvorgabe des zugelassenen Zugangs. |
| **5. Android-Alltag prüfen** | Netzausfall, Neustart, Akkusparen, Speicherfehler, Gerätewechsel und kontrollierten Netzwerkmitschnitt am echten Umfang bestehen. | Frühere Beispielbelege bleiben paketgebunden. Echte neue Abrufkette zunächst mit zwei erfundenen Haushalten und Angriffsfällen testen, anschließend auf physischen Geräten samt Datenverkehr und Updatepfad abnehmen. |
| **6. Kleinen Echtpilot durchführen** | Vorschlag: zunächst 14 Tage mit berechtigten Daten eines Haushalts, täglichem Portalvergleich und dokumentierter Sicherung, Widerruf und Löschung. | Noch nicht begonnen. Aufnahme weiterer Haushalte erst nach belegtem ersten Ablauf, konkreten Datenschutzinformationen und vereinbarter Betreuung. Ein Pilot ist keine Massenfreigabe. |

## Einfacher Anschlusscheck in 0.17.51

Die Zähleridentität kommt aus den bewusst bestätigten eigenen Anschlussangaben; die Prüfung zeigt keine neue Freigabe an. Das Modell ist vom Datenweg getrennt. „AM550“ sagt alleine weder aus, welche Konfiguration aktiv ist, noch wann ein Betreiber die Werte liefert.

- **IME:** Viertelstunden können grundsätzlich in Frage kommen; tatsächliche Portal-/Zugangsverfügbarkeit und Lieferhäufigkeit müssen passen. Monatliche Lieferung ist kein täglicher Vortagsabruf.
- **IMS:** Tageswerte nicht in Viertelstunden umrechnen. Eine widersprechende Viertelstundenangabe verlangt eine erneute Prüfung.
- **DSZ / NONSMART:** Keinen normalen Viertelstundenabruf versprechen. Fehlende Kommunikation beweist nicht automatisch einen bestimmten Gerätedefekt.
- **LPZ / PAUSCHAL:** Eigene fachliche Einordnung und Freigabe erforderlich; nicht stillschweigend wie ein Haushalts-IME behandeln.
- **Unbekannt:** Keine technischen Kenntnisse erzwingen. Die App benennt die offene Frage; Rechnungsscan, bestehende Übersicht und Beispiel bleiben nutzbar.

Zusätzliche Hinweise zum Anschluss bleiben in dieser Etappe in der laufenden Ansicht. Es wird kein neuer unverschlüsselter Entwurf angelegt. Nach Schließen beginnt die zusätzliche Einschätzung wieder unbekannt; bewusst gespeicherte Anschlussangaben behalten ihren bisherigen geschützten Speicherweg. Bestätigte eigene Angaben, reine Hinweise, Beispieldaten und später belegte Providerdaten bleiben unterschiedliche Zustände.

## Reihenfolge nach der externen Bestätigung

1. Verbindliches privates beziehungsweise öffentliches natives Anmeldeprofil schriftlich zuordnen: erlaubte Nutzung, Token-/API-Key-Header, Endpunkte, Ablauf/Erneuerung, Widerruf, Quoten und Daten-/Löschfristen. Die widersprüchlichen Exporte nicht anhand einer Vermutung auflösen.
2. Geschützten nativen Transport und eigenen Zugangsspeicher außerhalb der WebView bauen. Feste Zieladressen, System-TLS ohne unsichere Ausnahmen, Größen-/Zeitlimits, gesperrte Fremdweiterleitungen und geheimnisfreie Fehlerberichte. Keine gemeinsame vertrauliche Client-Berechtigung im veröffentlichten APK.
3. Echte eigene Daten und Aufgaben an bestätigte Freigabe und Quellenprofil binden. Beispiele erhalten dadurch weder Zugriff auf den Haushalt noch stillschweigend neue Netzrechte. Korrekturen ersetzen ihren Zeitraum; fehlende Werte bleiben Lücken.
4. Fristen und Widerruf mit Verspätungen und Wiederherstellungen angreifen; nach dem Ende keine neuen unberechtigten Übernahmen. Bereits ausgelagerte Dateien lassen sich nicht heimlich zurückrufen.
5. Den gesamten neuen Paketstand unabhängig prüfen und erst danach den vereinbarten echten Versuch starten. Auf dem physischen Gerät gibt der Nutzer Geheimnisse ausschließlich am vorgesehenen geschützten Ort selbst ein; sie gehören nicht in Chat, Quellcode, Screenshots oder Auditmappe.

EDA und die direkte persönliche Wiener-Netze-API sind unterschiedliche Anschlusswege. Für EDA sind Rolle, Registrierung und Nachrichtenanbindung separat zuzulassen. Es wird weder eine EDA-Marktrolle für jeden Haushalt verlangt noch eine eigene Cloud stillschweigend eingeführt.

## Was eine spätere Abnahme beweisen muss

Zu jedem Schritt gehören Paketprüfsumme, verwendetes Gerät/System, Datenherkunft, tatsächlich ausgeführte Fälle, festgestellte Fehler und Prüfgrenzen. Ein green Test, eine Dokumentationsdatei oder eine positive lokale Simulation beweist keinen echten Datenzugang. Unbestätigte Schritte bleiben offen, auch wenn andere Teile schon funktionieren.

[Anschluss und Qualität](FREIGABE-UND-QUALITAET.md) · [API nach Freigabe](API-NACH-FREIGABE.md) · [Projektziele](PROJEKTZIEL.md) · [Datenschutz-Pilotplan](PILOT-DATENSCHUTZ.md)
