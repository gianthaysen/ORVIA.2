# Basecamp in ORVIA

Stand: v8-544 (Entwicklungsstand). Der Abschnitt „Echte Geometrie“ ersetzt die ältere Beschreibung der Bewegung, wo beide sich widersprechen. Neun Räume, zehn Gegenstände, drei Tageszeiten.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `js/weg.js` | Hotbar, alle Wechsel zwischen den Bühnen, Ziele (`ZIELE`), Zurück |
| `js/basecamp/basecamp.js` | Raumname mit Raumwahl, Ansichten, Beschriftungen, Karten, „Alle Bereiche“ |
| `js/basecamp/werte.js` | Freie Messwerte und Diagramme am Gegenstand |
| `js/raumwerte.js` | Liest je Raum die vorhandenen Werte, rechnet Wochen, ergänzt nichts |
| `js/formular.js` | Vorhandene Check-in-Formulare in einer Karte, Schließen behält den alten Stand |
| `js/wind.js` | Ein Wind für Berg, See, Terrasse und Fenster |
| `js/basecamp/raum.js` | Darstellung in WebGL 2, Gesten, direkter Wechsel, Türschritt, Flammen, Schnee, Dampf |
| `js/basecamp/medaillen.js` | Medaillenwand aus den echten Erfolgen |
| `assets/basecamp/welt.json` | Räume, Ankunftsblick, Gegenstände, Motive, Dauern, Luft je Raum |
| `assets/basecamp/v3/<raum>/raum.bin` | Tiefe (1024 × 512, halbe Genauigkeit) und Maske der Gegenstände |
| `assets/basecamp/v3/<raum>/<licht>/klein.webp` | Sofortbild 1536 × 768 |
| `assets/basecamp/v3/<raum>/<licht>/voll.bin` | 6144 × 3072 in acht WebP-Kacheln |
| `assets/basecamp/v3/kacheln/` | Bildausschnitte für die Kacheln auf Heute |

Die alte Bildansicht (`js/basecamp.js`, Bilder direkt in `assets/basecamp/`, `basecamp-preview.html`, `basecamp-test.mjs`) wird nicht geladen. Nicht wieder einbinden.
Trainingslogik, Garmin, Anmeldung und Datenhaltung sind nicht berührt. Das Haus liest nur die vorhandenen Erfolge für die Medaillenwand.
Persönliche Werte stehen nie in den Bildern. Medaillen und Beschriftungen entstehen erst auf dem Gerät.

## Bewegung

Zwei getrennte Wege in `raum.js`:

- `geh(ort)` wechselt direkt. Ein Motiv im alten Bild (`motive`) trifft an derselben Bildstelle auf ein Motiv im neuen. Welche Motive und wie lange, steht je Paar in `wechsel`. Kein Zwischenraum wird geladen oder gemeldet.
- `geh(ort, {tuer: true})` geht durch genau eine Tür in den Nachbarraum.

Regeln:

- Jede Wahl zählt `nr` hoch. Ältere Ladevorgänge ändern danach nichts mehr.
- Umkehren läuft aus der sichtbaren Lage zurück. Ein drittes Ziel beginnt mit dem letzten sichtbaren Bild (`stand`).
- Nach 250 ms Ladezeit erscheint ein Hinweis. Lädt ein Raum nicht, bietet eine Karte „Erneut versuchen“ und die Werte ohne Raum an.
- Dieselbe Strecke innerhalb von zwei Sekunden dauert 220 ms, bei „Bewegung reduzieren“ 140 ms.
- `takt` ist der eine Zeitwert für Kamera, Licht und Beschriftung. Alte Werte gehen in den ersten 18 Prozent, neue kommen in den letzten 22.

## Ziele

`ZIELE` in `js/weg.js` sagt je Ziel, wie es erscheint: `raum` (Werte am Gegenstand, `sicht` wählt die Ansicht), `karte` (über dem Raum), `profil` (Systemseite über dem Raum) oder `seite` (verlässt das Haus). `ersatz` gilt ohne Grafik.
Radfahren und Laufen haben getrennte VO₂max-Werte. Ausdauer zeigt acht abgeschlossene Wochen, die laufende Woche steht einzeln.

## Luft

`luft` in `welt.json`: Schnee vor dem Glas auf der Terrasse, sonst nur hinter den Scheiben, Dampf an einer Stelle in Küche und Sauna, Beschlag am Glasrand im Bad. Schlafzimmer und Performance Lab bleiben ruhig.
Schnee fällt nur, wenn es auch am Berg schneit. `frei` hält Schrift und Werte frei. Bei Last sinkt erst die Zahl der Flocken, danach ruht die Luft.

## Raum ändern oder ergänzen

Quelle ist `basecamp.blend`. Die Skripte liegen im Quellpaket, nicht in diesem Repository.

1. Szene ändern, Standpunkt in `raum.json` eintragen.
2. `ids.py raum`, danach `nacht4.sh raum`. Vorhandene Ergebnisse werden übersprungen.
3. `bake.py assets/basecamp/v3 gold,tag,nacht raum 6144`, `kacheln.py`, `mkwelt2.py assets/basecamp`, `mkwelt3.py assets/basecamp`.
4. Geänderte Raumbilder brauchen einen neuen Ordnernamen, sonst zeigt der Zwischenspeicher das alte Bild. Für einen einzelnen Raum genügt ein Eintrag in `bilder` in `welt.json` (zum Beispiel `terrasse` → `terrasse-2`). Für alle Räume: `ordner` in `welt.json` und `RAUM` in `sw.js`.
5. Neues Ziel: eine Zeile in `ZIELE` in `js/weg.js`.
6. `REV` in `sw.js` neu berechnen, sonst sehen Nutzer den alten Stand.

## Haus von außen

`assets/summit/haus-<jahr>-<zeit>.webp` ist dasselbe Haus, in Blender aus der Kamera der App gerechnet (`aussen.py`, `aussenbake.py`). Der Landschaftsrenderer setzt es als Fläche in die Szene, einfache Körper werfen Schatten und Spiegelung.
Wer Standort oder Kamera ändert (`CAMP`, `HS`, `VIEW.haus`), muss die acht Bilder neu rechnen.

## Fensterblick

Cycles würfelt bei Glas die Deckung je Bildpunkt. Das war das Korn in den Fenstern bis v8-541. `bake.py` erkennt diesen Zufall und mittelt ihn, Kanten bleiben scharf.

## Grenzen

- Eigene Morgenbilder fehlen, morgens erscheint das Tagbild.
- Vor den Fenstern liegt immer Winter. Vor dem Frühjahr werden Bilder je Jahreszeit gebraucht.
- Man steht an festen Punkten. Freies Gehen bräuchte eine stark vereinfachte 3D-Szene.

## Echte Geometrie in der Bewegung (v8-544)

**Entscheidung:** In Ruhe zeigt die App das fertig berechnete Raumbild, in der Bewegung die echte Hausgeometrie, auf die dieselben Raumbilder projiziert sind. Reines Echtzeit-3D (eigener Prototyp) wurde verglichen und nicht übernommen: gleiche Perspektive, aber fleckigeres Licht auf Holz, dunklere Metalle und Gläser. Übernommen ist daraus die Geometrie.

| Datei | Aufgabe |
|---|---|
| `js/basecamp/haus.js` | Haus innen (`Haus`) und in der Landschaft (`HausAussen`) |
| `js/basecamp/meshopt.js` | Entpacker für `haus.bin` |
| `assets/basecamp/v3/haus-1/haus.bin` | 362.227 Dreiecke, 3,8 MB |
| `assets/basecamp/v3/haus-1/ersatz-<licht>.webp` | Farben für Flächen, die kein Raumbild sieht |
| `assets/flug/v4` | Landschaft ohne Haus, dazu Hausausschnitte. Die Maße in `HAUS` (`js/flug.js`) gehören zu genau diesen Bildern |

- Fehlt eine Datei oder ist sie beschädigt, fliegt die Kamera mit der Technik aus v8-543.
- Vor der ersten Fahrt müssen Tiefenwürfel entstehen, eine Seite je Bild. Bis dahin gilt die alte Technik. Nach einer Pause lädt schon der Anflug die Farben nach (`vorHaus`).
- Unter der Wasserlinie (z = −1,86 m) endet das Haus, dort spiegelt der See.
- Verlässt man das Basecamp mitten im Flug, endet der Flug (`halt`). Im Hintergrund hält er nur an.
