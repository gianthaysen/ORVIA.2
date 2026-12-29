# Eine Welt: Heute, Plan, Aktivitäten, Basecamp

Stand: v8-542 (Entwicklungsstand).

| Seite | Bühne | Datei |
|---|---|---|
| Heute, Plan, Analyse | Berg mit Haus | `js/summit.js`, `js/gipfelpfad.js` |
| Aktivitäten | See, gleicher Berg vom Ufer | `js/see.js` |
| Basecamp | Haus innen | `js/basecamp/` |

## Wechsel

`js/weg.js` steuert alle Wechsel. Bewegt werden nur `transform` und `opacity`. Eine neue Eingabe übernimmt die gerade sichtbare Lage.
Berg und See zeigen denselben Gipfel. Ihre Lage zueinander steht in `SEEBLICK`. Während der Fahrt liegen beide Gipfel aufeinander.
Wer die Kamera in `summit.js` oder die Seebilder ändert, muss `SEEBLICK` neu bestimmen.
Bei „Bewegung reduzieren“ wird nur überblendet. Stockt die Grafik, endet der Wechsel nach spätestens gut drei Sekunden auf der Zielseite.

Haus und Landschaft verbindet ein Motiv: Leuchte, Rahmen oder Kante im Raum trifft auf Gipfel, Grat oder Ufer (`draussen` in `welt.json`, `ankerDraussen` in `weg.js`). Dauer je Raum 570 bis 660 ms.
Heute ↔ Plan 520 ms, Heute ↔ Aktivitäten 610 ms, Plan ↔ Aktivitäten 650 ms.

## See

Drei Ebenen: Grundbild in voller Auflösung, darüber nur Wellen und Spiegelung, darüber die Strecke als Vektor. Bei Last werden nur die Wellen gröber.
`aufWasser` legt die ganze Strecke proportional in die freie Fläche `SICHER`. Lücken im GPS bleiben offen.
Wer die Seebilder ändert, muss `SICHER` neu bestimmen.

## Ziele

`ORVIA.weg.zu(id, {von, datum, aktivitaet, einheit})` öffnet jedes Ziel, auch aus Mitteilungen. Unbekannte Ziele werden verworfen.

## Startseite

`js/heute.js` speichert Auswahl und Reihenfolge je Konto und Stufe unter `orvia_heute_<konto>_<stufe>`.
Die frühere Anordnung (`orvia_gm_mods_*`) wird übernommen und bleibt erhalten.

## Karten

`js/karten.js` zieht alle Karten von unten: Griff, Wischen, Schwung, Tastatur. Ungespeicherte Eingaben schließen nicht durch Wischen.
