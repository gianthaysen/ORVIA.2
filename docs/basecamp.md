# Basecamp in ORVIA

Stand: v8-541 (Entwicklungsstand). Neun Räume, zehn Gegenstände, drei Tageszeiten.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `js/weg.js` | Hotbar, alle Wechsel zwischen den Bühnen, Ziele (`ZIELE`), Zurück |
| `js/basecamp/basecamp.js` | Beschriftungen, Raumwahl, Karten, „Alle Bereiche“ |
| `js/basecamp/raum.js` | Darstellung in WebGL 2, Gesten, Gehen, Flammen, Lichtfokus |
| `js/basecamp/medaillen.js` | Medaillenwand aus den echten Erfolgen |
| `assets/basecamp/welt.json` | Räume, Gegenstände, Wegpunkte, Tageszeiten |
| `assets/basecamp/v2/<raum>/raum.bin` | Tiefe (1024 × 512, halbe Genauigkeit) und Maske der Gegenstände |
| `assets/basecamp/v2/<raum>/<licht>/klein.webp` | Sofortbild 1536 × 768 |
| `assets/basecamp/v2/<raum>/<licht>/voll.bin` | 6144 × 3072 in acht WebP-Kacheln |
| `assets/basecamp/v2/kacheln/` | Bildausschnitte für die Kacheln auf Heute |

Die alte Bildansicht (`js/basecamp.js`, Bilder direkt in `assets/basecamp/`, `basecamp-preview.html`, `basecamp-test.mjs`) wird nicht geladen. Nicht wieder einbinden.
Trainingslogik, Garmin, Anmeldung und Datenhaltung sind nicht berührt. Das Haus liest nur die vorhandenen Erfolge für die Medaillenwand.
Persönliche Werte stehen nie in den Bildern. Medaillen und Beschriftungen entstehen erst auf dem Gerät.

## Bewegung

- Jeder Raum ist von jedem Raum erreichbar. Ein neues Ziel während des Gehens lenkt aus der sichtbaren Lage um.
- Beim Gehen blendet die Ansicht zwischen zwei Standpunkten über. Beide werden über ihre Tiefe räumlich versetzt. Verdeckte Stellen sind kurz weich.
- `wegpunkte` führen um Wände und Decken herum, zum Beispiel zur Galerie.
- Die Kontur um Gegenstände gibt es nicht mehr. Ein gewählter Gegenstand bleibt hell, der Raum tritt zurück.

## Raum ändern oder ergänzen

Quelle ist `basecamp-541.blend`. Die Skripte liegen im Quellpaket, nicht in diesem Repository.

1. Szene ändern, Standpunkt in `raum.json` eintragen.
2. `ids.py raum`, danach `nacht4.sh raum`. Vorhandene Ergebnisse werden übersprungen.
3. `bake.py assets/basecamp/v2 gold,tag,nacht raum 6144`, `kacheln.py`, `mkwelt2.py assets/basecamp`.
4. Neues Ziel: eine Zeile in `ZIELE` in `js/weg.js`.
5. `REV` in `sw.js` neu berechnen, sonst sehen Nutzer den alten Stand.

## Grenzen

- Eigene Morgenbilder fehlen, morgens erscheint das Tagbild.
- Vor den Fenstern liegt immer Winter. Vor dem Frühjahr werden Bilder je Jahreszeit gebraucht.
- Man steht an festen Punkten. Freies Gehen bräuchte eine stark vereinfachte 3D-Szene.
