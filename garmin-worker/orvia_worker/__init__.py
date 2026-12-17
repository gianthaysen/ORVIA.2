"""ORVIA Garmin-Sync-Worker.

Importiert bewusst KEINE Settings beim Paket-Import (import-safe für Tests).
"""

# v8-447.1 · Stand des Workers. Erscheint im Healthcheck, damit sich von aussen pruefen
# laesst, WELCHER Stand ausgerollt ist (vorher antwortete /healthz nur {"ok": true}).
# Bei jeder Worker-Aenderung, die ausgerollt wird, anheben.
# v8-447.2 · Gate-Abschluss: Herkunfts-Backfill fuer unvollstaendige Bloecke, Bedeutungspruefung
# aus der vollstaendigen Antwort, gezielter Neuabruf (DETAIL_REFETCH_RESOLUTION, Standard AUS).
# v8-447.3 · Herkunft: Status, Metadaten-Backfill aus der Liste (PROVENANCE_BACKFILL, Standard AUS),
# Neupruefung der Bedeutung (DETAIL_REFETCH_SEMANTICS, Standard AUS).
# v8-449.1 · aktive Zeit: Strecken-Bestwerte zusaetzlich auf der Timer-Achse (best_efforts.distance_active),
# gezielter Neuabruf (DETAIL_REFETCH_ACTIVE, Standard AUS). Bestehende Felder unveraendert.
# v8-452 · Zusatzabrufe fuer bereits geladene Aktivitaeten nachholen (DETAIL_REFETCH_EXTRAS, Standard AUS) — z. B.
# Runden/Bahnen beim Beckenschwimmen, nur wenn DETAIL_EXTRAS sie einschaltet. Bestehende Felder unveraendert.
# v8-452.1 · Zusatzabrufe je Sportart eingrenzbar (DETAIL_EXTRAS_SPORTS); Runden anderer Quelle werden nie ersetzt.
# v8-454 · Lauf-/Radfelder je Runde (Kadenz, Leistung, Workout-Schritt); Intervall-Abruf (typed_splits) nur Laufen.
# v8-476 · Endurance, Hill Score, Running Tolerance: richtige Abrufform; Schwellentempo in 10 m/s umgerechnet.
# v8-480 · Aktivitaeten sieben Tage zurueck (spaet hochgeladen), nachtraegliche Garmin-Korrekturen, gleichzeitige Abgleiche.
# v8-480.1 · Freigegebene App-Adressen (ALLOWED_ORIGINS) unabhaengig von der Schreibweise, beim Start protokolliert.
WORKER_BUILD = "v8-480.1"

__all__ = ["WORKER_BUILD"]
