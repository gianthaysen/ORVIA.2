/* ============================================================
   ORVIA · engine/run-week-model — Laufumfang der Woche und seine Verteilung (v8-463)

   BEFUND (16.12.2026): Calc.weekKmTarget ist eine feste Tabelle nach Tagen bis zum Rennen
   (22 km bis zwoelf Wochen vorher, hoechstens 40). 5 km und Marathon bekamen denselben Umfang,
   wer schon 30 km lief, sollte auf 22 zurueck. Die Einheiten trugen eigene feste Strecken
   (8/9/10 km) und ergaben nie das Wochenziel (Metaanalyse F06/F08).

   DIESES MODELL geht von dem aus, was gelaufen WURDE:
     Basis     Mittel der besten drei der letzten vier ABGESCHLOSSENEN Wochen (eine Krankheits-
               oder Entlastungswoche zieht sie nicht herunter; zwei schon). Ohne Laeufe: START.
     v8-483    BEFUND der Langzeitsimulation (52 Wochen, gesunde Athleten, 93 % erledigt): der Umfang SCHRUMPFTE. Ein Mittel aus drei Wochen liegt im
               Aufbau immer hinter der letzten, jede Entlastung warf einen Schritt zurueck, eine ausgefallene Einheit senkte die Basis dauerhaft,
               und nach Urlaub oder Rennen blieb der Umfang fuer Monate auf dem Rest stehen. Jetzt:
                 Aufbau ab 20 km   staerkste der letzten vier Wochen, hoechstens 10 % ueber der zweitstaerksten (ein Ausreisser traegt nichts)
                 Rueckkehr         Niveau = Mittel der dritt- und viertstaerksten der letzten 16 Wochen: mindestens drei Wochen muessen es belegen [Heuristik] — nur ohne Beschwerden und nach guter Reaktion;
                                   limit() laesst weiter hoechstens +3 km je Woche zu
                 ohne Termin       dieses Niveau wird gehalten, kaufmaennisch gerundet (Abrunden frass 25 % im Jahr)
     Aufbau    gleichmaessig von der Basis zum Zielumfang (PEAK je Distanz und Stand), der vier
               Wochen vor dem Rennen erreicht wird — je Woche hoechstens STEP. Reicht die Zeit
               nicht, wird der Zielumfang eben nicht erreicht; die Steigerung bleibt begrenzt.
     Entlastung ab 20 km Basis jede vierte Woche 75 %, vom Renndatum aus gezaehlt.
     Taper     letzte drei Wochen nach TAPER. Wer mehr laeuft als PEAK, wird nicht gekuerzt.
     Verteilung Long Run hoechstens LONG_SHARE der Woche und nie ueber dem Kandidaten aus
               long-run-progression; jede andere Einheit hoechstens 75 % des Long Runs.
               Die Summe der Einheiten IST das Wochenziel: passen mehr Kilometer nicht in die
               geplanten Einheiten, sinkt das Ziel, nicht die Vorsicht.
     Mindestmass 3 km je Lauf (v8-468). Seit v8-471 sinkt dafuer die Zahl der Laeufe, nie steigt der Umfang.
     Vor Rennen ab 15 km (v8-476) bekommt der lange Lauf ab 7 km je Woche die Haelfte, die uebrigen ab 2 km.
     Unter 10 km (v8-475, Gian): lieber kurz und oefter — ab 2 km je Lauf, hoechstens drei Laeufe, gleichmaessig
               verteilt und mit moeglichst viel Abstand. 4,5 km sind 2,5 + 2 statt einmal 4,5.

   PEAK, START, STEP, TAPER und die Anteile sind PRODUKTREGELN in verbreiteter Groessenordnung,
   keine Messgroessen und keine individuelle medizinische Empfehlung.

   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  var VERSION = 'run-week-model@9';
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
  var DELOAD = 0.75, DELOAD_FROM = 20, MIN_RUN = 3, SHORT_WEEK = 10, SHORT_RUN = 2, SHORT_N = 3, SECOND_MAX = 0.75;
  var WEIGHT = { interval: 1.4, tempo: 1.4 };

  function _num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function _half(x) { return Math.round(x * 2) / 2; }
  function _floorHalf(x) { return Math.floor(x * 2 + 1e-9) / 2; }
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
    var long = (i.longKm || []).slice(0, 16).map(function (v) { return _num(v) || 0; }).sort(function (a, b) { return b - a; }), lvl = long.length >= 8 ? (long[2] + long[3]) / 2 : null;
    /* Nur wer gerade laeuft: nach zwei leeren Wochen bleibt die vorsichtige Basis (V5), der Rueckweg beginnt mit der ersten gelaufenen Woche. */
    var running = Math.max(_num(hist[0]) || 0, _num(hist[1]) || 0) > 0;
    if (running && top.length >= 2 && Math.max(top[0], lvl || 0) >= DELOAD_FROM) base = Math.max(base, Math.min(top[0], top[1] * 1.1));
    if (running && lvl >= DELOAD_FROM && i.grow === 'normal') base = Math.max(base, lvl);
    var basis = 'measured', maxRaw = max, base0 = base;
    if (base < START[level] * 0.5) { base = START[level] / (1 + STEP[level]); max = Math.max(max, base); basis = 'start'; }
    var ahead = Math.max(0, Math.round(_num(i.ahead) || 0));
    var cls = _class(i.raceKm), peak = cls ? Math.max(PEAK[cls][level], base) : base;
    /* v8-473 (Gian, 16.12.: keine erzwungene Mindeststeigerung). Unter 20 km gilt EIN relativer Zielwert auf das zuletzt
       Gelaufene: staerkere der letzten zwei Wochen × (1 + STEP). Gerechnet wird ungerundet, geplant in halben Kilometern
       ABGERUNDET. Was die Rundung verschluckt, wird nachgeholt, sobald es einen halben Kilometer ergibt (carry): die Kurve
       bleibt damit immer unter Start × (1 + STEP)^Wochen. START gilt nur noch ohne jede Laufhistorie. */
    var ch = (i.chain && i.chain.length ? i.chain : hist).map(function (v) { return _num(v) || 0; }), last = Math.max(ch[0] || 0, ch[1] || 0), small = null;
    if (maxRaw > 0 && Math.max(base0, last) < DELOAD_FROM) {
      if (last > 0) {
        var s = STEP[level], carry = 0, low = Infinity;
        for (var j = 1; j <= Math.min(ch.length, 8); j++) { low = Math.min(low, ch[j - 1]); if (low < ch[j - 1] * 0.97 || !(ch[j - 1] > 0)) break; carry = Math.max(carry, ch[j - 1] * Math.pow(1 + s, j)); }
        small = { grow: Math.max(last * (1 + s), Math.min(carry, last + 0.5)), last: last };
        /* v8-476 (Gian, 17.12.): bei kleinem Umfang absolute Schritte — aber nur nach guter Reaktion (i.grow === 'normal').
           Prozente allein fuehren von 4 km in 13 Wochen auf 10,5 km. Die Einzeldistanz bleibt getrennt begrenzt. */
        if (i.grow === 'normal') small.grow = Math.max(small.grow, last + (last < 10 ? 1 : 1.5));
      } else small = { grow: Math.min(6, Math.max.apply(null, ch.slice(0, 8))), last: 0 };   /* nach Pause: nie mehr als davor, hoechstens 6 km */
    }
    var out = { version: VERSION, km: null, base: Math.round(base * 10) / 10, basis: basis, peakKm: cls ? PEAK[cls][level] : null, level: level, phase: 'hold' };
    /* Halten: zum eigenen Niveau hin, nie darueber. Kleine Umfaenge hoechstens einen Schritt je Woche. */
    var hold = function () { if (!small) return Math.round(lvl != null && i.grow === 'normal' ? lvl : base); if (!(small.last > 0) || lvl == null) return _half(small.last || small.grow); return _half(small.last >= lvl ? lvl : Math.min(lvl, small.grow)); };
    var w0 = _num(i.weeksToRace), step = STEP[level];
    if (w0 == null) { out.km = hold(); return out; }
    var w = w0 - ahead;
    if (w < 1) { out.km = 0; out.phase = 'past'; return out; }
    /* v8-471: Entlastung erst ab 20 km Basis — eine 9-km-Woche auf 6 zu kuerzen entlastet nichts, es bremst nur den Aufbau. */
    var isDeload = function (wk) { return small ? (i.grow === 'normal' && small.last >= 12 && wk > 4 && wk % 4 === 1) : base >= DELOAD_FROM && wk > 4 && wk % 4 === 1; };
    /* Schritte zaehlen nur Aufbauwochen: nach einer Entlastung geht es EINEN Schritt weiter, nicht zwei. */
    var steps = function (n) { var c = 0; for (var k = 0; k <= n; k++) if (w0 - k > 3 && !isDeload(w0 - k)) c++; return c; };
    var N = steps(Math.max(0, w0 - 4));
    var ramp = function (c) { return N > 0 ? Math.min(base + (peak - base) * c / N, base * Math.pow(1 + step, c)) : base; };
    var v;
    if (w <= 3) {
      v = (small ? small.last || small.grow : N > 0 ? ramp(N) : max) * ((cls && cls > 12) ? TAPER.long : TAPER.short)[w]; out.phase = 'taper';
    } else if (isDeload(w)) {
      v = small ? small.last * 0.8 : Math.max(base, ramp(steps(ahead))) * DELOAD; out.phase = 'deload';
    } else {
      v = ramp(steps(ahead)); out.phase = cls ? 'build' : 'hold';
      if (small) v = cls ? Math.min(small.grow, Math.max(peak, small.last)) : hold(); else if (!cls) v = hold();
    }
    out.exactKm = Math.round(v * 100) / 100;
    out.km = small || v > base ? _floorHalf(v) : Math.round(v);   /* v8-483: beim Steigern nie aufrunden, sonst wurden aus 8 % gut 9 % */
    return out;
  }

  /* allocate({ weekKm, longKm, runs:[{ id, kind }] }) → { weekKm, longKm, byId } — Summe = weekKm */
  function allocate(input) {
    var W = input.weekKm, runs = (input.runs || []).filter(function (r) { return r && r.kind !== 'race'; });
    var out = { weekKm: W, longKm: null, byId: {} };
    if (!(W > 0) || !runs.length) return out;
    var longs = runs.filter(function (r) { return r.kind === 'long'; }), long = longs[0] || null;
    var rest = runs.filter(function (r) { return r !== long; });
    var minRun = Math.min(_num(input.minRun) || MIN_RUN, Math.floor(W / runs.length * 2) / 2);   /* kleine Wochen: lieber kurze Laeufe als mehr als das Ziel */
    var cap = _num(input.longKm) > 0 ? input.longKm : W, L = 0;
    if (long) {
      L = rest.length ? Math.min(cap, W * (runs.length >= 4 && W >= DELOAD_FROM ? 0.45 : 0.5), W - minRun * rest.length) : Math.min(cap, W);
      L = Math.max(_half(L), minRun);
    }
    var sumW = rest.reduce(function (a, r) { return a + (WEIGHT[r.kind] || 1); }, 0), used = L;
    /* Zwei Laeufe: der zweite darf so lang sein wie der erste. Mit 75 % blieb die Woche unter ihrem Ziel und der Aufbau stehen (v8-472). */
    var maxOther = _half(long ? Math.max(minRun, rest.length === 1 && W < DELOAD_FROM ? L : L * SECOND_MAX) : cap);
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

  /* v8-471 · LETZTES WORT ZUM UMFANG. v8-469/470 hoben eine kleine Woche ueber das Mindestmass je Lauf wieder ueber die
     vorher entschiedene Grenze (4 × 10 km ⇒ 13 km samt neuer Intensitaet). Jetzt gilt: maxKm ist die Obergrenze, die
     Summe der Einheiten liegt IMMER darunter. Passt das Mindestmass nicht, faellt ein Lauf weg — nie steigt die Summe.
       limit({ weeksKm:[letzte, vorletzte, …], held }) → km   hoechstens STEP_KM ueber der staerkeren der letzten ZWEI Wochen,
                    mindestens CAP_MIN. Vier Wochen waren zu lang: nach zwei Wochen Pause galt noch der alte Stand.
                    held (neue Intensitaet, Beschwerden): kein Zuwachs, mindestens ein kurzer Lauf
       distribute({ maxKm, longCapKm, maxRuns, runs:[{ id, kind, approved }] }) → { weekKm, longKm, byId, drop:[ids] }
     Reihenfolge: Rennen, Long Run, ein lockerer Lauf, freigegebener harter Lauf, weitere lockere. */
  var STEP_KM = 3, CAP_MIN = 6;
  function limit(input) {
    var i = input || {}, base = Math.max.apply(null, [0].concat((i.weeksKm || []).slice(0, 2).map(function (v) { return _num(v) || 0; })));
    /* v8-483: nach einer Woche, die weniger als halb so gross war wie die davor, wird nicht zugleich gesteigert (Ausfall ist kein Aufbau). */
    var w0 = _num((i.weeksKm || [])[0]) || 0, w1 = _num((i.weeksKm || [])[1]) || 0, step = w1 > 0 && w0 < w1 * 0.5 ? 0 : STEP_KM;
    return i.held ? Math.max(MIN_RUN, base) : Math.max(CAP_MIN, base + step);
  }
  function order(runs) {
    var easy = 0;
    return (runs || []).filter(Boolean).map(function (r, n) { var k = r.kind === 'race' ? 0 : r.kind === 'long' ? 1 : (r.kind === 'interval' || r.kind === 'tempo') ? (r.approved ? 3 : 5) : (easy++ ? 4 : 2); return { r: r, n: n, k: k }; })
      .sort(function (a, b) { return a.k - b.k || a.n - b.n; }).map(function (x) { return x.r; });
  }
  /* Tagesabstand ueber die Wochengrenze: nach dem Long Run jeweils der Lauf, der am weitesten von den gewaehlten liegt. */
  function spread(runs) {
    var rest = runs.slice(), out = rest.length ? [rest.shift()] : [];
    while (rest.length) {
      var best = 0, gap = -1;
      rest.forEach(function (r, n) { var g = Math.min.apply(null, out.map(function (o) { var d = Math.abs((o.di || 0) - (r.di || 0)); return Math.min(d, 7 - d); })); if (g > gap) { gap = g; best = n; } });
      out.push(rest.splice(best, 1)[0]);
    }
    return out;
  }
  function distribute(input) {
    var i = input || {}, T = _floorHalf(Math.max(0, _num(i.maxKm) || 0)), all = (i.runs || []).filter(Boolean), runs = order(all.filter(function (r) { return r.kind !== 'race'; }));
    var soft = !runs.some(function (r) { return r.approved; }), small = soft && T < SHORT_WEEK, lf = !!i.longFirst && T >= 7 && T < DELOAD_FROM;   /* v8-476: vor langen Rennen waechst zuerst der lange Lauf, die uebrigen bleiben kurz */
    if (soft && T < DELOAD_FROM && runs.every(function (r) { return _num(r.di) != null; })) runs = spread(runs);
    var k = Math.min(runs.length, Math.floor(T / (_num(i.minRun) || (small || lf ? SHORT_RUN : MIN_RUN))), small ? SHORT_N : 9);   /* minRun 2: Rest einer laufenden Woche — kuerzer statt gestrichen */ if (!k && T >= 2 && runs.length) k = 1;
    if (_num(i.maxRuns) != null) k = Math.min(k, Math.max(0, i.maxRuns));
    var keep = runs.slice(0, k), out = { weekKm: 0, longKm: null, byId: {}, drop: runs.slice(k).map(function (r) { return r.id; }) };
    if (!k) return out;
    var lc = _num(i.longCapKm) > 0 ? i.longCapKm : T, a = allocate({ weekKm: T, longKm: lc, runs: keep, minRun: lf ? SHORT_RUN : null }), ids = keep.map(function (r) { return r.id; });
    keep.forEach(function (r) { out.byId[r.id] = Math.min(a.byId[r.id] || 0, _floorHalf(Math.max(2, lc))); });
    var sum = function () { return ids.reduce(function (x, id) { return x + out.byId[id]; }, 0); };
    /* Rundung auf halbe Kilometer darf die Grenze nicht reissen. */
    for (var g = 0; g < 40 && sum() > T + 1e-9; g++) { var big = ids.slice().sort(function (x, y) { return out.byId[y] - out.byId[x]; })[0]; out.byId[big] -= 0.5; }
    out.weekKm = Math.round(sum() * 10) / 10;
    keep.forEach(function (r) { if (r.kind === 'long') out.longKm = out.byId[r.id]; });
    return out;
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

  var api = { VERSION: VERSION, PEAK: PEAK, START: START, STEP: STEP, TAPER: TAPER, volume: volume, allocate: allocate, limit: limit, order: order, distribute: distribute, intervalParts: intervalParts, tempoParts: tempoParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.runWeekModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
