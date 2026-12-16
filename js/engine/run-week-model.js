/* ============================================================
   ORVIA · engine/run-week-model — Laufumfang der Woche und seine Verteilung (v8-463)

   BEFUND (16.12.2026): Calc.weekKmTarget ist eine feste Tabelle nach Tagen bis zum Rennen
   (22 km bis zwoelf Wochen vorher, hoechstens 40). 5 km und Marathon bekamen denselben Umfang,
   wer schon 30 km lief, sollte auf 22 zurueck. Die Einheiten trugen eigene feste Strecken
   (8/9/10 km) und ergaben nie das Wochenziel (Metaanalyse F06/F08).

   DIESES MODELL geht von dem aus, was gelaufen WURDE:
     Basis     Mittel der besten drei der letzten vier ABGESCHLOSSENEN Wochen (eine Krankheits-
               oder Entlastungswoche zieht sie nicht herunter; zwei schon). Ohne Laeufe: START.
     Aufbau    gleichmaessig von der Basis zum Zielumfang (PEAK je Distanz und Stand), der vier
               Wochen vor dem Rennen erreicht wird — je Woche hoechstens STEP. Reicht die Zeit
               nicht, wird der Zielumfang eben nicht erreicht; die Steigerung bleibt begrenzt.
     Entlastung jede vierte Woche 75 %, vom Renndatum aus gezaehlt.
     Taper     letzte drei Wochen nach TAPER. Wer mehr laeuft als PEAK, wird nicht gekuerzt.
     Verteilung Long Run hoechstens LONG_SHARE der Woche und nie ueber dem Kandidaten aus
               long-run-progression; jede andere Einheit hoechstens 75 % des Long Runs.
               Die Summe der Einheiten IST das Wochenziel: passen mehr Kilometer nicht in die
               geplanten Einheiten, sinkt das Ziel, nicht die Vorsicht.
     Mindestmass (v8-468, Gians Befund 16.12.: vier Laeufe zu je 2 km, auch der Long Run):
               3 km je Lauf, 4 km der Long Run — dafuer steigt eine zu kleine Woche auf hoechstens
               FLOOR_MAX (plus Rundung auf halbe Kilometer). Nicht im Taper. Absolute Zugabe: wenige Minuten je Einheit.

   PEAK, START, STEP, TAPER und die Anteile sind PRODUKTREGELN in verbreiteter Groessenordnung,
   keine Messgroessen und keine individuelle medizinische Empfehlung.

   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  var VERSION = 'run-week-model@3';
  var LEVELS = ['beginner', 'intermediate', 'advanced', 'competitive'];
  var PEAK = {
    5:       { beginner: 25, intermediate: 35, advanced: 45, competitive: 60 },
    10:      { beginner: 30, intermediate: 40, advanced: 50, competitive: 70 },
    21.0975: { beginner: 35, intermediate: 45, advanced: 55, competitive: 75 },
    42.195:  { beginner: 45, intermediate: 60, advanced: 70, competitive: 90 }
  };
  var START = { beginner: 8, intermediate: 12, advanced: 12, competitive: 12 };
  var STEP = { beginner: 0.06, intermediate: 0.08, advanced: 0.08, competitive: 0.10 };
  var TAPER = { short: { 3: 1, 2: 0.8, 1: 0.5 }, long: { 3: 0.85, 2: 0.65, 1: 0.4 } };
  var DELOAD = 0.75, MIN_RUN = 3, MIN_LONG = 4, FLOOR_MAX = 13, SECOND_MAX = 0.75;
  var WEIGHT = { interval: 1.4, tempo: 1.4 };

  function _num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function _half(x) { return Math.round(x * 2) / 2; }
  function _level(x) { return LEVELS.indexOf(x) >= 0 ? x : 'intermediate'; }
  function _class(km) {
    var best = null;
    Object.keys(PEAK).map(Number).forEach(function (k) { if (best == null || Math.abs(k - km) < Math.abs(best - km)) best = k; });
    return (km > 0 && Math.abs(best - km) <= best * 0.15) ? best : null;
  }

  /* volume({ level, weeksKm:[letzte, vorletzte, …], raceKm, weeksToRace, ahead })
       weeksToRace: 1 = Rennwoche, null = kein Datum. ahead: 0 = diese Woche.
     → { km, base, basis:'measured'|'start', peakKm, phase:'build'|'deload'|'taper'|'hold'|'past' } | null */
  function volume(input) {
    var i = input || {}, level = _level(i.level);
    var hist = (i.weeksKm || []).slice(0, 4);
    if (!hist.length || hist.some(function (v) { return _num(v) == null || v < 0; })) return null;   /* unbekannt ist nicht null Kilometer */
    var top = hist.slice().sort(function (a, b) { return b - a; }), max = top[0];
    var used = top.slice(0, 3), base = used.reduce(function (a, b) { return a + b; }, 0) / used.length;
    var basis = 'measured';
    if (base < START[level] * 0.5) { base = START[level] / (1 + STEP[level]); max = Math.max(max, base); basis = 'start'; }
    var ahead = Math.max(0, Math.round(_num(i.ahead) || 0));
    var cls = _class(i.raceKm), peak = cls ? Math.max(PEAK[cls][level], base) : base;
    var out = { version: VERSION, km: null, base: Math.round(base * 10) / 10, basis: basis, peakKm: cls ? PEAK[cls][level] : null, level: level, phase: 'hold' };
    var w0 = _num(i.weeksToRace), step = STEP[level];
    if (w0 == null) { out.km = Math.round(base); return out; }
    var w = w0 - ahead;
    if (w < 1) { out.km = 0; out.phase = 'past'; return out; }
    var isDeload = function (wk) { return wk > 4 && wk % 4 === 1; };
    /* Schritte zaehlen nur Aufbauwochen: nach einer Entlastung geht es EINEN Schritt weiter, nicht zwei. */
    var steps = function (n) { var c = 0; for (var k = 0; k <= n; k++) if (w0 - k > 3 && !isDeload(w0 - k)) c++; return c; };
    var N = steps(Math.max(0, w0 - 4));
    var ramp = function (c) { return N > 0 ? Math.min(base + (peak - base) * c / N, base * Math.pow(1 + step, c)) : base; };
    var v;
    if (w <= 3) {
      v = (N > 0 ? ramp(N) : max) * ((cls && cls > 12) ? TAPER.long : TAPER.short)[w]; out.phase = 'taper';
    } else if (isDeload(w)) {
      v = Math.max(base, ramp(steps(ahead))) * DELOAD; out.phase = 'deload';
    } else {
      v = ramp(steps(ahead)); out.phase = cls ? 'build' : 'hold';
    }
    out.km = Math.round(v);
    return out;
  }

  /* allocate({ weekKm, longKm, runs:[{ id, kind }] }) → { weekKm, longKm, byId } — Summe = weekKm */
  function allocate(input) {
    var W = input.weekKm, runs = (input.runs || []).filter(function (r) { return r && r.kind !== 'race'; });
    var out = { weekKm: W, longKm: null, byId: {} };
    if (!(W > 0) || !runs.length) return out;
    var longs = runs.filter(function (r) { return r.kind === 'long'; }), long = longs[0] || null;
    var rest = runs.filter(function (r) { return r !== long; });
    if (input.floor) {
      var need = rest.length * MIN_RUN + (long ? MIN_LONG : 0);
      if (W < need) { W = Math.max(W, Math.min(need, FLOOR_MAX)); out.floored = W > input.weekKm; }
    }
    var minRun = Math.min(MIN_RUN, Math.floor(W / runs.length * 2) / 2);   /* kleine Wochen: lieber kurze Laeufe als mehr als das Ziel */
    var cap = _num(input.longKm) > 0 ? input.longKm : W, L = 0;
    if (out.floored) cap = Math.max(cap, MIN_LONG);
    if (long) {
      L = rest.length ? Math.min(cap, W * (runs.length >= 4 ? 0.45 : 0.5), W - minRun * rest.length) : Math.min(cap, W);
      L = Math.max(_half(L), minRun);
    }
    var sumW = rest.reduce(function (a, r) { return a + (WEIGHT[r.kind] || 1); }, 0), used = L;
    var maxOther = _half(long ? Math.max(minRun, L * SECOND_MAX) : cap);
    /* erst die Einheiten mit hoeherem Anteil; was eine Obergrenze abschneidet, geht an die uebrigen */
    rest.slice().sort(function (a, b) { return (WEIGHT[b.kind] || 1) - (WEIGHT[a.kind] || 1); }).forEach(function (r) {
      var g = WEIGHT[r.kind] || 1, km = _half(Math.max(0, W - used) * g / sumW);
      km = Math.max(minRun, Math.min(maxOther, km));
      out.byId[r.id] = km; used += km; sumW -= g;
    });
    if (long) { out.byId[long.id] = L; out.longKm = L; }
    out.weekKm = Math.round(used * 10) / 10;
    return out;
  }

  /* v8-469 · SCHRITTWEISE STATT SPRUNG (Gian, 16.12.: 4 km je Woche, der Plan stand bei 13).
     Das Mindestmass je Lauf hob eine kleine Woche sofort auf 13 km. Jetzt steigt die Woche
     hoechstens um STEP_KM ueber die staerkste der letzten vier; was nicht hineinpasst, wird
     NICHT gekuerzt, sondern faellt als Lauf weg (Reihenfolge KEEP) und wird im Plan durch
     gelenkschonende Ausdauer ersetzt. Absolute Grenze statt Prozent: bei 4 km sind 8 % nichts.
     fit({ recentMaxKm, ahead, weekKm, runs:[{id,kind}] }) → null (passt) | { capKm, keep:[ids], drop:[ids] } */
  var STEP_KM = 3, CAP_MIN = 6, KEEP = { race: 0, long: 1, easy: 2, tempo: 3, interval: 4 };
  function fit(input) {
    var i = input || {}, runs = (i.runs || []).filter(Boolean), rm = _num(i.recentMaxKm), ahead = Math.max(0, _num(i.ahead) || 0);
    if (rm == null || runs.length < 2) return null;
    var cap = Math.max(CAP_MIN, rm + STEP_KM) + STEP_KM * ahead, need = Math.max(_num(i.weekKm) || 0, runs.length * MIN_RUN + 1);
    if (need <= cap || need > FLOOR_MAX + 5) return null;
    var k = Math.max(1, Math.floor(cap / MIN_RUN));
    if (k >= runs.length) return null;
    var sorted = runs.map(function (r, n) { return { r: r, n: n }; }).sort(function (a, b) { return ((KEEP[a.r.kind] != null ? KEEP[a.r.kind] : 2) - (KEEP[b.r.kind] != null ? KEEP[b.r.kind] : 2)) || a.n - b.n; });
    return { capKm: Math.round(cap * 2) / 2, keep: sorted.slice(0, k).map(function (x) { return x.r.id; }), drop: sorted.slice(k).map(function (x) { return x.r.id; }) };
  }

  /* Aufbau einer Qualitaetseinheit aus ihrer Gesamtstrecke — Teile ergeben wieder km. */
  function intervalParts(km) {
    var reps = Math.max(2, Math.min(6, Math.floor((km - 2.9) / 1.2)));
    var core = reps * 0.8 + (reps - 1) * 0.4, easy = Math.max(1, km - core);
    return { reps: reps, warmKm: Math.round(easy * 5.5) / 10, coolKm: Math.round((easy - Math.round(easy * 5.5) / 10) * 10) / 10 };
  }
  function tempoParts(km) {
    var main = _half(Math.max(1, Math.min(8, km * 0.5))), easy = km - main, warm = _half(easy * 0.5);
    return { mainKm: main, warmKm: warm, coolKm: Math.round((easy - warm) * 10) / 10 };
  }

  var api = { VERSION: VERSION, PEAK: PEAK, START: START, STEP: STEP, TAPER: TAPER, volume: volume, allocate: allocate, fit: fit, intervalParts: intervalParts, tempoParts: tempoParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.runWeekModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
