# Mitteilungen in ORVIA

Stand: v8-541 (Entwicklungsstand).

| Datei | Aufgabe |
|---|---|
| `js/mitteilungen-regeln.js` | Kategorien, Planung, Ruhezeit, Tagesgrenze, Bündelung. Ohne DOM, einzeln geprüft |
| `js/mitteilungen.js` | Zentrale, Banner in der App, Einstellungen, Ereignisse aus ORVIA |
| `js/nativ.js` | Nachrichten zwischen Weboberfläche und iPhone-App |
| `tools/mitteilungen.test.mjs` | 54 Prüfungen der Regeln |
| `tools/push/` | Entwurf für Push vom Server mit Testanbieter. Nicht ausgeliefert, nicht aktiv |

## Zwei Arten

- **Termin:** wird vorab auf dem iPhone geplant und erscheint auch bei geschlossener App.
- **Ereignis:** entsteht, wenn ORVIA beim Öffnen neue Daten abgleicht. Es erscheint als Banner in der App und in der Zentrale. Auf dem Sperrbildschirm bei geschlossener App ginge das nur mit Push vom Server.

## Kategorien

| Kategorie | Art | Vorgabe | Auslöser | Entfällt, wenn | Öffnet |
|---|---|---|---|---|---|
| Morgenübersicht | Termin | aus | Uhrzeit | abgeschaltet | Heute |
| Morgen-Check-in | Termin | aus | Uhrzeit | Check-in ausgefüllt | Check-in |
| Tagesabschluss | Termin | aus | Uhrzeit | nichts mehr offen | Abend-Check-in |
| Trainingserinnerung | Termin | sofort | Trainingszeit minus Vorlauf | Einheit erledigt, abgesagt oder verschoben | Plan, Tag |
| Planänderung | Ereignis | in der App | Sportart, Titel oder Umfang geändert | Tag vorbei | Plan, Tag |
| Nachbesprechung | Ereignis | in der App | Einheit ohne Rückmeldung | Rückmeldung vorhanden | Einheit |
| Neue Aktivität | Ereignis | in der App | Import | schon bekannt | Einheit |
| Trainingsziel | Termin | in der App | 7 und 1 Tag vorher | Ziel geändert | Plan |
| Wettkampf | Termin | sofort | 7 Tage, 1 Tag, am Morgen | Datum geändert | Plan |
| Bestzeit und Medaille | Ereignis | in der App | neuer Erfolg der letzten 14 Tage | schon bekannt | Medaillen |
| Leistungsentwicklung | Ereignis | in der App | belastbare Änderung VO₂max oder FTP | – | Kennzahl |
| Belastung und Erholung | Ereignis | in der App | Status der Trainingslast ändert sich | – | Trainingslast |
| Schlaf und HRV | Ereignis | aus | neue Nachtwerte | – | Schlaf |
| Body Battery und Stress | Ereignis | aus | neue Tageswerte | – | Body Battery |
| Ernährung und Trinken | Termin | aus | Uhrzeit | abgeschaltet | Ernährung |
| Wochenrückblick | Termin | aus | Wochentag und Uhrzeit | abgeschaltet | Analyse |
| Garmin | Ereignis | in der App | Neuanmeldung nötig, Abgleich gestört | wieder verbunden | Garmin |
| Offline | Ereignis | in der App | Änderung über 10 Minuten nicht übertragen | übertragen | Konto |
| Konto und Geräte | Ereignis | inaktiv | braucht eine Meldung vom Server | – | Konto |
| Neues in ORVIA | Ereignis | in der App | einmal je Fassung | schon gesehen | Heute |

## Regeln

- Ruhezeit 22 bis 7 Uhr und höchstens drei Hinweise am Tag sind voreingestellt. Trainingserinnerung und Wettkampf zählen nicht zur Tagesgrenze.
- Während eines Trainings, in offenen Dialogen und bei ungespeicherten Eingaben erscheint kein Banner.
- Ein Import, eine Bestzeit und eine Medaille aus derselben Einheit ergeben eine Meldung.
- Der erste Abgleich merkt sich nur den Bestand. Alte Erfolge lösen nichts aus.
- „Diskrete Vorschau“ ist an: Auf dem Sperrbildschirm steht nur, dass es eine neue Mitteilung gibt.
- Abmelden und Kontowechsel löschen Planung, Zähler und offene Ziele des alten Kontos.
- iOS fragt erst nach dem Tipp auf „Mitteilungen erlauben“.

## Push vom Server

Nötig sind ein bezahltes Apple-Entwicklerkonto, die Push-Berechtigung im Projekt und ein Dienst mit dem Schlüssel.
`tools/push/anbieter.mjs` legt Nachricht, Geräteverzeichnis, Wiederholung und Ausmusterung fest. `node tools/push/vertrag.test.mjs` prüft das mit einem Testanbieter, der nichts zustellt.


## Stand v8-544

**Behobene Fehler**

1. Das Tageslimit zählt gezeigte und geplante Hinweise gemeinsam. Gezeigtes steht je Konto in `merk.buch` und übersteht einen Neustart; iOS meldet zusätzlich, was noch in der Mitteilungszentrale liegt.
2. Wettkampferinnerungen haben den höchsten Rang. Weder das Tageslimit noch die Obergrenze von 48 geplanten Hinweisen verdrängt sie.
3. Jede Einheit mit eigener Uhrzeit bekommt eine eigene Erinnerung. Einheiten ohne Uhrzeit teilen sich eine zur üblichen Trainingszeit. Uhrzeiten trägst du auf der Einheitenseite oder in den Mitteilungseinstellungen ein, für einen Tag oder für jeden Wochentag.
4. „Heute auslassen" wird je Tag, Konto und Einheit gespeichert, in der App und auf der iPhone-Seite. Neuplanung und Abgleich ändern daran nichts. Auf der Einheitenseite lässt es sich zurücknehmen.

**Grenze:** Uhrzeiten und Auslassungen liegen je Konto auf diesem Gerät. Ein Abgleich zwischen Geräten braucht ein zusätzliches Feld auf dem Server und damit eine Datenbankänderung.

**Was nur mit externen Voraussetzungen geht**

| Funktion | Voraussetzung |
|---|---|
| Push vom Server (neue Garmin-Daten bei geschlossener App, Verbindungsfehler) | bezahltes Apple-Entwicklerkonto, APNs-Schlüssel (.p8), Push-Berechtigung im App-Target |
| Versand | Serverfunktion mit geheimem Schlüssel, Tabelle für Gerätekennungen mit Zugriffsregeln je Konto |
| Zustellung auf dem Gerät belegen | echtes iPhone |

Vorbereitet und mit Vertragstests geprüft ist die Serverseite in `tools/push/`. Sie wurde nie mit Apple verbunden.
