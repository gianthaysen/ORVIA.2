# Eine Welt: Heute, Plan, Aktivitäten, Basecamp

Stand: v8-543 (Entwicklungsstand).

| Seite | Bühne | Datei |
|---|---|---|
| Heute, Plan, Analyse | Berg mit Haus | `js/summit.js`, `js/gipfelpfad.js` |
| Aktivitäten | See, gleicher Berg vom Ufer | `js/see.js` |
| Basecamp | Haus innen | `js/basecamp/` |

## Wechsel: eine Kamera in einer Welt

Alle Orte liegen im selben Koordinatensystem: Meter, Ursprung ist die Hausmitte (x Osten, y Norden, z oben).

| Strecke | Datei | Verfahren |
|---|---|---|
| Heute, Plan, Analyse ↔ Aktivitäten, Haus | `js/flug.js` | Gerechnete Ansichten H, M, A, C, B, S liegen auf ihrer eigenen Tiefe (`assets/flug/v3`). Die Kamera fliegt auf festen Bahnen hindurch |
| Raum ↔ Raum | `js/basecamp/raum.js` | Jeder Raum ist ein Rundbild mit Tiefe. Der Weg führt durch Türen, Halle und Treppe |
| Heute ↔ Plan | `js/summit.js` | Eine Kamera im selben Bergbild |

`js/weg.js` (`fluege`) steuert Inhalte und Ankunft. Alte Inhalte lösen sich in den ersten 120 ms, neue erscheinen ab 80 Prozent der Strecke.
Eine neue Auswahl übernimmt Ort, Richtung und Tempo der laufenden Fahrt. Die Zeit zählt höchstens 40 ms je Bild, ein Ruckler verkürzt also nie den Weg.

Dauer: Heute → Aktivitäten 1,32 s, Plan → Aktivitäten 1,36 s, Heute → Basecamp 1,49 s, Heute → Plan 1,05 s, Räume 0,7 bis 1,54 s, Raum → draußen höchstens 1,81 s.

Spiegelung: Auf offenem Wasser steht in der Tiefe die Entfernung des Spiegelbilds, nicht die der Wasserfläche. Nur so passen die Spiegelungen zweier Ansichten zusammen.
`welt.json`: `stationen` (Rundbild ohne eigenen Raum, zurzeit `luft` in der Hallenmitte), `flugpunkte` (Bahn), `durch` (Türöffnungen), `umweg` (Strecken, die über eine Station führen).

Rückfall: Bei „Bewegung reduzieren“, ohne WebGL 2, solange Bilder laden und im Sommer (Ansichten fehlen noch, `DA` in `flug.js`) gelten die kurzen Übergänge.

## See

Drei Ebenen: Grundbild in voller Auflösung, darüber nur Wellen und Spiegelung, darüber die Strecke als Vektor. Bei Last werden nur die Wellen gröber.
`aufWasser` legt die ganze Strecke proportional in die freie Fläche `SICHER`. Lücken im GPS bleiben offen.
Wer die Seebilder ändert, muss `SICHER` neu bestimmen.

## Ziele

`ORVIA.weg.zu(id, {von, datum, aktivitaet, einheit})` öffnet jedes Ziel, auch aus Mitteilungen. Unbekannte Ziele werden verworfen.

Räume öffnen immer frei (`{ort, nurOrt:true}`). Nur ein ausdrücklich gewähltes Ziel öffnet Werte.
Suche, Liste und Gegenstände nutzen dieselben Kennungen (`ZIELE` in `weg.js`, Suchwörter in `worte`).

## Gewicht

`js/gewicht.js` liest Morgenwerte und `PROFILE.performance.weightHistory`. Am selben Tag gilt der Morgenwert.
Gespeichert wird in `weightHistory`. Gibt es an dem Tag schon einen Morgenwert, ändert sich nur dieser. Ein Check-in wird nie angelegt oder abgeschlossen.
Die automatische Kalorienberechnung (`nutWeightSeries`) nutzt weiterhin nur Morgenwerte.

## Startseite

Die Tagesform steht immer oben und lässt sich weder verschieben noch ausblenden.

`js/heute.js` speichert Auswahl und Reihenfolge je Konto und Stufe unter `orvia_heute_<konto>_<stufe>`.
Die frühere Anordnung (`orvia_gm_mods_*`) wird übernommen und bleibt erhalten.

## Karten

`js/karten.js` zieht alle Karten von unten: Griff, Wischen, Schwung, Tastatur. Ungespeicherte Eingaben schließen nicht durch Wischen.
