# Basecamp in ORVIA

Stand: Teststand auf Basis von v8-537. Standardmäßig AUS.

- Einschalten auf einem Gerät: App-Adresse mit `?basecamp=1` öffnen. Ausschalten: `?basecamp=0`.
- Aus bedeutet: gleiche Oberfläche wie v8-537, geladen wird nur `js/basecamp-eintrag.js`.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `js/basecamp-eintrag.js` | Schalter, Hotbar, Zuordnung Ziel → vorhandene App-Funktion |
| `js/basecamp/basecamp.js` | Beschriftungen, Karten, Wege, Liste „Alle Bereiche“ |
| `js/basecamp/raum.js` | Darstellung in WebGL 2, Gesten, Gehen, Flammen |
| `assets/basecamp/welt.json` | Räume, Gegenstände, Wege, Tageszeiten |
| `assets/basecamp/<raum>/raum.bin` | Tiefe (512 × 256, halbe Genauigkeit) und Maske der Gegenstände (PNG) |
| `assets/basecamp/<raum>/<licht>/klein.webp` | Sofortbild 1280 × 640 |
| `assets/basecamp/<raum>/<licht>/voll.bin` | 5120 × 2560 in acht WebP-Kacheln |

Die Bildansicht aus v8-537 (`js/basecamp.js`, Bilder direkt in `assets/basecamp/`) bleibt unverändert und ist ohne Schalter weiter aktiv.

Geändert wurden an der bestehenden App nur eine Skriptzeile in `index.html` und die Dateiliste in `sw.js`.
Trainingslogik, Garmin, Anmeldung und Datenhaltung sind nicht berührt. Das Basecamp liest keine Trainingswerte.

## Warum 360°-Bilder statt Live-3D

Das Gebäude hat etwa 2,65 Mio. Dreiecke. Holz, Marmor und Stoff sind in Blender berechnet und stehen nicht in den GLB-Dateien.
Für Live-3D müsste das Haus stark vereinfacht und jede Fläche in Texturen gebacken werden. Licht und Spiegelungen wären trotzdem schwächer.
Mit 360°-Bildern bleibt beim Umsehen das Blender-Bild erhalten. Grenze: Man steht an festen Punkten. Zwischen ihnen bewegt sich die Kamera
über die gespeicherte Tiefe, dabei sind kurzzeitig Kanten sichtbar.

## Helligkeit und Blickrichtung (v8-539)

- `heben` in `welt.json` hebt je Tageszeit nur die Schatten an (0 = Originalbild). Die Bilder selbst bleiben unverändert.
- `blick` ist der Startblick. Beim Gehen schaut die Kamera auf den Gegenstand des Zielraums, der am ehesten in Laufrichtung liegt.

## Neuen Raum ergänzen

1. Raum in `scene.py` / `innen2.py` bauen, Standpunkt in `raum.json` eintragen (Augenhöhe z = 2,36 bis 2,40).
2. `ids.py raum`, `pano.py raum=… pass=L`, je Tageszeit `pano.py raum=… pass=gold|nacht|tag` und `bgp.mjs raum:licht`.
3. `bake.py assets/basecamp gold,nacht,tag raum`, danach `mkwelt.py`. Dort Name, Wege und sichtbare Gegenstände eintragen.
4. Neues Ziel: eine Zeile in `ZIELE` in `js/basecamp-eintrag.js`.

Schlafzimmer (7) und Sauna (8) sind in `welt.json` als `geplant` vorbemerkt und werden nicht angezeigt.

## Offen

- Eigene Morgenbilder fehlen, morgens erscheint das Tagbild.
- Nur Winterlandschaft. Vor dem Frühjahr werden Bilder je Jahreszeit gebraucht.
- Community erscheint erst in der Hotbar, wenn es die Funktion gibt.
