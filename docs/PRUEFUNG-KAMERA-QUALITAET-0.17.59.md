# Kamerascan bei schwierigen Aufnahmen 0.17.59

6. Dezember 2026. Nur erfundene Rechnungsdaten; bestehende Profile bleiben außerhalb des Tests.

## Korrektur

Version 0.17.58 meldete auch ohne erkannten Zählpunkt „Die Vorschläge sind bereit“. Warnungen und Speichersperre waren vorhanden, aber die Erfolgssprache war irreführend. Version 0.17.59 erklärt bei fehlendem Zählpunkt, dass eine schärfere Aufnahme oder manuelle Ergänzung erforderlich ist. Bei mehreren Kandidaten verlangt sie die ausdrückliche Auswahl. Erkennung, Parser, Konfidenzschwellen und Bestätigungsschutz bleiben unverändert. Die frühere signierte Version wird nicht überschrieben.

Alle erkannten Angaben sind Vorschläge. Eine formal gültige Zählpunktnummer und die mittlere Textkonfidenz beweisen nicht, dass jede Ziffer stimmt. Deshalb bleibt der Vergleich mit der Rechnung erforderlich. Keine automatische Speicherung oder Berechtigung am Zählpunkt.

## Reproduzierbare Bildprüfung

Zehn feste Bildvarianten derselben künstlichen Rechnung wurden mit dem gebündelten OCR-WASM, Parser und der echten Scan-Oberfläche geprüft: Original, Verdunkelung, Kontrastminderung, affine Schräglage, Drehung und mehrere Unschärfestufen. Die exakten Transformationen und Quellhashes stehen im externen Ergebnisprotokoll. Die Bildvarianten wurden zwischen 0.17.58 und 0.17.59 bytegleich verwendet.

In beiden Versionen wurden fünf Varianten mit richtigem erfundenem Zählpunkt und Wiener Netze erkannt; fünf ergaben keine Kandidaten. Keine falsche formal gültige Kennung in diesen zehn Fällen. In 0.17.59 zeigen alle fünf fehlenden Erkennungen den korrigierten Status. In allen zehn Fällen waren Bestätigung und Speichern aus, es gab keinen Speicheraufruf, keinen Browser-Speicherinhalt und keine externe App-Anfrage. Das ist keine statistische OCR-Genauigkeitsquote und kein Betriebssystem-Netzwerkmitschnitt.

## Physischer Nachtest und Paketbindung

Der zusätzliche Papierrechnungstest wird auf einem physischen Galaxy S22 in einer vorher nicht vorhandenen App-ID mit eigenem UID ausgeführt. Eine Manifest-Kopie der Standard-Test-APK muss dieselben DEX-, Ressourcen- und Assetbytes besitzen. Ein zeitweiliger begrenzter Testhelfer darf feste Status-/Lifecycle-Werte lesen, jedoch weder Bilder einspeisen noch Felder ausfüllen, Kamerafreigaben erteilen, auslösen oder Vorschläge bestätigen beziehungsweise speichern. FLAG_SECURE und Gerätesperre bleiben erhalten. Nur die beiden neuen Testpakete dürfen nach Hashprüfung entfernt werden.

Die konkreten manuellen Bedingungen, beobachteten Ergebnisse und Paketprüfsummen werden im versionsgebundenen Desktop-Bericht festgehalten. Wenig Licht, Schräglage und Unschärfe sind dabei Nutzerbedingungen ohne gemessenen Luxwert, Winkel oder Fokuswert. Automatische Bildtransformationen werden getrennt von tatsächlichen Kamerafotos ausgewiesen. Die Aufnahme selbst wird nicht in die Auditmappe exportiert.

## Grenzen

Keine echten Rechnungen, Portalzugänge, Schlüssel, Cloud oder Altprofile. Keine allgemeine Garantie für alle Lichtverhältnisse, Rechnungen, Kameras oder Betriebssysteme. Bei schlechter Vorlage ist eine verständliche Ablehnung mit neuer Aufnahmemöglichkeit das sichere Ergebnis. Blockierte Kameratreiber, Pause/Rotation und der separate Watchdog der kamerainternen JPEG-Bereinigung vor RESULT_OK benötigen weitere Tests. Ein interner Funktionsnachweis ist keine unabhängige Sicherheitszertifizierung oder Freigabe des Echtbetriebs.
