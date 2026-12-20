/* ============================================================
   ORVIA · engine/strength-progression — B-08 (satzgenaue Progression)

   WOFÜR. `progression@9` entscheidet ueber die WOCHENLAST (Umfang, Deload,
   Taper). Es sagt nichts darueber, ob im naechsten Krafttraining 60 oder 62,5 kg
   auf der Stange liegen. Genau diese Luecke schliesst dieses Modul — und zwar
   PRO SATZ, nicht pro Uebung: Satz 1 kann steigen, waehrend Satz 3 haelt.

   VERFAHREN: DOPPELTE PROGRESSION. Erst Wiederholungen bis zur Obergrenze des
   Zielbereichs steigern, dann Gewicht erhoehen und Wiederholungen auf die
   Untergrenze zuruecksetzen. Das ist das im Krafttraining am breitesten
   belegte, robusteste Schema fuer Fortgeschrittene und braucht keine
   1RM-Schaetzung — die waere aus Trainingssaetzen ohnehin unsicher.

   ANSTRENGUNG DECKELT DIE STEIGERUNG. Wurde die Obergrenze nur mit RIR 0
   erreicht (nichts mehr in Reserve), wird NICHT gesteigert. Sonst empfiehlt
   das Modul eine Erhoehung genau dann, wenn der Satz schon am Limit lief —
   der sicherste Weg in Fehlversuche und Technikverlust. Fehlt die RIR-Angabe,
   wird sie NICHT geraten: dann gilt die Steigerung als unbelegt und der Satz
   haelt (`rir_unknown`) — dieselbe Regel wie in progression@9: „Historie kann
   eine Steigerung nicht begruenden — sie kann sie nur verhindern."

   STAGNATION IST EIN BEFUND, KEIN FEHLER. Bleiben Gewicht UND Wiederholungen
   ueber mehrere Einheiten unveraendert, empfiehlt das Modul eine Reduktion
   (Deload). v8-483, BESTAETIGTER FEHLER: wer den Rat „halten“ dreimal befolgte
   (3 × 55 kg × 12 am oberen Rand), bekam 47,5 kg. Reduziert wird jetzt nur noch
     · unterhalb der Obergrenze (am oberen Rand gibt es keinen Stillstand),
     · mit eingetragener Anstrengung und hoechstens 1 in Reserve,
     · nicht, wenn gerade der Ausdauerumfang gestiegen ist.

   v8-483 AUSSERDEM. [H] = Heuristik von ORVIA, [P] = Praxisempfehlung:
     Anstrengung  RIR, sonst Satz-RPE (10 − RPE, nur RPE 6–10)
     Schritt      eigener Wert > aus der Historie abgelesen > 2,5 kg (dann Hinweis)
     grosser Schritt (> 10 %)  erst 2 Wiederholungen ueber die Obergrenze [P, ACSM 2009: 2–10 %]
     schwacher Tag   war dasselbe Gewicht vorher geschafft, wird einmal gehalten [H]
     Pause        ab 21 Tagen −10 %, ab 56 Tagen −20 % [H]
     Koerpergewicht  erst Wiederholungen, dann Zusatzgewicht; unterstuetzt: Schritt = weniger Hilfe
     Uebersteuerung  prefs.hold / prefs.step gewinnen immer

   REIN & DETERMINISTISCH. Kein DOM, kein Date, kein Zufall. Ganzzahl-
   Arithmetik in Hundertsteln gegen Gleitkommadrift (2,5 / 1,25 kg).
   „Datenluecke != Wert": fehlt Gewicht oder Wiederholung, gibt es KEINE
   Empfehlung fuer diesen Satz, sondern `no_data`.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {};
  var VERSION = 'strength-progression@3';
  /* v8-492 · Mindestreserve vor einer Steigerung, einstellbar je Uebung: 1 (bisheriger Standard) oder 2 Wiederholungen.
     Keine der beiden Einstellungen ist pauschal besser; 2 steigert seltener und laesst mehr Abstand zum Muskelversagen. */
  var MIN_RIR_CHOICES = [1, 2], DEFAULT_MIN_RIR = 1;
  function minRirOf(v) { return MIN_RIR_CHOICES.indexOf(v) >= 0 ? v : DEFAULT_MIN_RIR; }

  var DEFAULT_RANGE = { min: 6, max: 10 };
  var DEFAULT_INCREMENT = 2.5;          /* kleinste sinnvolle Laststufe (kg) */
  var DEFAULT_STAGNATION = 3;           /* Einheiten ohne Fortschritt bis Deload */
  var DELOAD_FACTOR = 0.9;              /* -10 %, konservativ und ueblich */
  var LARGE_STEP = 0.10, EXTRA_REPS = 2;
  var BREAK_DAYS = 21, LONG_BREAK_DAYS = 56, LONG_BREAK_FACTOR = 0.8;

  function _num(x) { return (typeof x === 'number' && isFinite(x)) ? x : null; }
  function _c(x) { return Math.round(x * 100); }
  function _r2(x) { return Math.round(x * 100) / 100; }
  function _day(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; }

  /* Reserve: eingetragene RIR, sonst aus der Satz-RPE. Unter RPE 6 ist die Umrechnung bedeutungslos. */
  function rirOf(s) {
    var r = _num(s && s.rir); if (r != null && r >= 0) return r;
    var p = _num(s && s.rpe); return p != null && p >= 6 && p <= 10 ? _r2(10 - p) : null;
  }

  /* Auf ein Vielfaches des Inkrements ABRUNDEN — nie mehr empfehlen, als
     ladbar ist (dieselbe Haltung wie im Scheibenrechner, B-07). */
  function _toStep(kg, increment) {
    var i = _c(increment); if (i <= 0) return _r2(kg);
    return _r2((Math.floor(_c(kg) / i) * i) / 100);
  }
  /* Ist die Schrittweite bekannt (eigener Wert, Historie), wird vom GENUTZTEN Gewicht aus gezaehlt: eine Maschine mit 5-kg-Schritten kann bei 7,5 beginnen. */
  function _up(w, inc, known) { return known ? _r2(w + inc) : _toStep(w + inc, inc); }
  /* Auf −x %, mindestens eine Stufe, nie auf 0: naechstgelegene Stufe statt Abrunden (55 kg wurden sonst −14 %). */
  function _down(w, factor, inc, known) {
    var n = Math.max(1, Math.round((w - w * factor) / inc)), v = known ? _r2(w - n * inc) : _r2(Math.round(_c(w - n * inc) / _c(inc)) * inc);
    if (v >= w) v = _r2(v - inc);
    return v > 0 ? v : null;
  }

  /* stepOf(history, pref) → { step, from:'user'|'history'|'default' }
     Aus der Historie nur, wenn mindestens drei verschiedene Gewichte benutzt wurden — oder zwei, die nicht auf dem 2,5er-Raster liegen
     (Kurzhanteln 14/16). Sonst waere jeder Aufwaermsprung eine „Stufe“. */
  function stepOf(history, pref) {
    if (_num(pref) != null && pref > 0) return { step: _r2(pref), from: 'user' };
    var seen = {}; (Array.isArray(history) ? history : []).forEach(function (h) { ((h && h.sets) || []).forEach(function (x) { var w = _num(x && x.weight); if (w > 0) seen[_c(w)] = 1; }); });
    var ws = Object.keys(seen).map(Number).sort(function (a, b) { return a - b; }), off = ws.some(function (w) { return w % 250 !== 0; });
    if (ws.length >= 3 || (ws.length === 2 && off)) {
      var d = Infinity; for (var i = 1; i < ws.length; i++) d = Math.min(d, ws[i] - ws[i - 1]);
      if (d >= 50 && d <= 1000) return { step: d / 100, from: 'history' };
    }
    return { step: DEFAULT_INCREMENT, from: 'default' };
  }

  /* Ein Satz, eine Empfehlung. */
  function suggestSet(opts) {
    var o = opts || {};
    var range = o.repRange || DEFAULT_RANGE, kind = o.kind || 'loaded', known = o.stepKnown === true;
    var min = _num(range.min), max = _num(range.max);
    var inc = _num(o.increment); if (inc == null || inc <= 0) inc = DEFAULT_INCREMENT;
    var w = _num(o.weight), reps = _num(o.reps), rir = rirOf(o), need = minRirOf(o.minRir);

    var base = { setNumber: o.setNumber != null ? o.setNumber : null,
      weight: null, reps: null, action: null, reason: null };
    var out = function (weight, r, action, reason) { return Object.assign(base, { weight: weight == null ? null : _r2(weight), reps: r, action: action, reason: reason }); };

    if (min == null || max == null || min > max) return Object.assign(base, { action: 'none', reason: 'range_invalid' });
    var bw = kind === 'bodyweight' && !(w > 0);
    if (reps == null || (w == null && !bw))      return Object.assign(base, { action: 'none', reason: 'no_data' });
    if (o.hold === true) return out(bw ? null : w, reps, 'hold', 'user_hold');
    /* Unterstuetzt: das Gewicht ist Hilfe. Mehr Leistung = weniger Hilfe. */
    var asst = kind === 'assisted';
    var lighter = function (f) { return asst ? _r2(w + inc) : _down(w, f, inc, known); };

    var gap = _num(o.breakDays);
    if (gap != null && gap >= BREAK_DAYS) {
      var lng = gap >= LONG_BREAK_DAYS;
      if (bw) return out(null, Math.max(1, Math.round(reps * (lng ? LONG_BREAK_FACTOR : DELOAD_FACTOR))), 'reduce', lng ? 'break_long' : 'break');
      var bk = lighter(lng ? LONG_BREAK_FACTOR : DELOAD_FACTOR);
      return out(bk == null ? w : bk, min, 'reduce', lng ? 'break_long' : 'break');
    }

    if (reps >= max) {
      if (rir == null) return out(bw ? null : w, max, 'hold', 'rir_unknown');
      if (rir < 1)     return out(bw ? null : w, max, 'hold', 'effort_capped');
      if (rir < need)  return out(bw ? null : w, max, 'hold', 'reserve_short');   /* v8-492: eingestellte Mindestreserve nicht erreicht */
      /* v8-492 · Gruende gegen MEHR Last, die nicht in den Wiederholungen stehen. Nur wenn sie angegeben sind; nichts wird geraten. */
      if (_num(o.pain) != null && o.pain > 0) return out(bw ? null : w, max, 'hold', 'set_pain');          /* Schmerz im Satz angegeben */
      if (o.techniqueOk === false) return out(bw ? null : w, max, 'hold', 'technique');                    /* Technik als unsauber markiert */
      if (o.dayState === 'RED' || o.dayState === 'ORANGE') return out(bw ? null : w, max, 'hold', 'day_reduced');   /* Tagesentscheidung sagt reduzieren/aussetzen [H] */
      if (bw) return out(inc, min, 'increase', 'add_load');
      if (asst) return w > 0 ? out(Math.max(0, w - inc), min, 'increase', 'less_help') : out(0, max, 'hold', 'no_help_left');
      var next = _up(w, inc, known);
      /* Sprung ueber 10 %: erst EXTRA_REPS ueber die Obergrenze, dann steigern. */
      if (w > 0 && (next - w) / w > LARGE_STEP + 1e-9 && reps < max + EXTRA_REPS) return out(w, Math.min(max + EXTRA_REPS, reps + 1), 'hold', 'step_large');
      return out(next, min, 'increase', 'range_topped');
    }

    if (o.stagnant === true) {
      if (bw) return out(null, reps, 'hold', 'plateau_bw');
      if (o.endurance === 'up') return out(w, reps, 'hold', 'endurance');
      if (rir != null && rir < 2) { var dl = lighter(DELOAD_FACTOR); return dl == null ? out(w, min, 'hold', 'min_load') : out(dl, min, 'deload', 'stagnation'); }
      if (rir != null) return out(w, reps + 1, 'hold', 'reserve_left');   /* da war noch etwas drin: kein Grund zu reduzieren */
    }

    if (reps < min) {
      if (bw) return out(null, reps + 1, 'hold', 'below_range_bw');
      if (o.proven === true) return out(w, min, 'hold', o.endurance === 'up' ? 'endurance' : 'single_low');
      if (asst) return out(w + inc, min, 'reduce', 'below_range');
      var lo = known ? _r2(w - inc) : _toStep(Math.max(0, w - inc), inc);
      return lo > 0 ? out(lo, min, 'reduce', 'below_range') : out(w, min, 'hold', 'min_load');
    }

    /* Innerhalb des Bereichs: Gewicht halten, eine Wiederholung mehr. Am Limit (RIR 0) wiederholen statt draufsatteln. */
    if (rir != null && rir < 1) return out(bw ? null : w, reps, 'hold', 'within_range_limit');
    return out(bw ? null : w, Math.min(max, reps + 1), 'hold', 'within_range');
  }

  function _setsOf(history, sn) {
    return (Array.isArray(history) ? history : []).map(function (s) {
      return ((s && Array.isArray(s.sets)) ? s.sets : []).filter(function (x) { return x && x.setNumber === sn; })[0] || null; });
  }

  /* Stagnation ueber die Historie: Gewicht UND Wiederholungen unveraendert in
     den letzten `n` Einheiten (je Satznummer betrachtet). Weniger als `n`
     Einheiten ⇒ keine Aussage (false), nicht „stagniert". opts.max: am oberen
     Rand ist Gleichheit kein Stillstand, sondern befolgter Rat. */
  function isStagnant(history, setNumber, n, opts) {
    var q = opts || {}, k = (typeof n === 'number' && n > 1) ? Math.trunc(n) : DEFAULT_STAGNATION;
    var vals = _setsOf(history, setNumber).filter(Boolean).slice(-k);
    if (vals.length < k) return false;
    var w0 = _num(vals[0].weight), r0 = _num(vals[0].reps);
    if ((w0 == null && !q.bodyweight) || r0 == null) return false;
    if (_num(q.max) != null && r0 >= q.max) return false;
    return vals.every(function (v) { return _num(v.weight) === w0 && _num(v.reps) === r0; });
  }

  /* Ganze Uebung: letzte Einheit als Grundlage, alles Weitere je Satznummer.
     → { version, perSet, reason, step, stepFrom, breakDays, notes:[codes] } */
  function suggest(opts) {
    var o = opts || {}, pf = o.prefs || {};
    var hist = Array.isArray(o.history) ? o.history.filter(function (s) { return s && Array.isArray(s.sets); }) : [];
    var base = { version: VERSION, perSet: [], reason: null, step: null, stepFrom: null, breakDays: null, notes: [], minRir: minRirOf(pf.minRir) };
    if (!hist.length) return Object.assign(base, { reason: 'no_history' });

    var last = hist[hist.length - 1];
    if (!last.sets.length) return Object.assign(base, { reason: 'no_sets' });

    var range = o.repRange || DEFAULT_RANGE, kind = o.kind || 'loaded', bw = kind === 'bodyweight';
    var st = _num(o.increment) > 0 ? { step: o.increment, from: 'given' } : stepOf(hist, pf.step), known = st.from === 'user' || st.from === 'history';
    var t = _day(o.today), l = _day(last.date), gap = t != null && l != null && t >= l ? t - l : null;

    var perSet = last.sets.map(function (s) {
      var sn = s && s.setNumber != null ? s.setNumber : null, w = _num(s && s.weight);
      var prev = sn == null ? null : _setsOf(hist.slice(0, -1), sn).filter(Boolean).slice(-1)[0] || null;
      var proven = !!(prev && w != null && (kind === 'assisted' ? _num(prev.weight) <= w : _num(prev.weight) >= w) && _num(prev.reps) >= range.min);
      return suggestSet({ setNumber: sn, weight: w, reps: s && s.reps, rir: s && s.rir, rpe: s && s.rpe, minRir: pf.minRir, pain: s && s.pain, techniqueOk: s && s.techniqueOk, dayState: o.dayState || null,
        repRange: range, increment: st.step, stepKnown: known, kind: kind, hold: pf.hold === true, breakDays: gap, endurance: o.endurance || null, proven: proven,
        stagnant: sn == null ? false : isStagnant(hist, sn, o.stagnationSessions, { max: range.max, bodyweight: bw }) });
    });

    var notes = [], s1 = last.sets[0], sN = last.sets[last.sets.length - 1];
    if (last.sets.every(function (s) { return rirOf(s) == null; })) notes.push('effort_missing');
    if (st.from === 'default' && perSet.some(function (p) { return p.action === 'increase' || p.reason === 'step_large'; })) notes.push('step_assumed');
    /* Ermuedung in der Einheit: gleiches Gewicht, letzter Satz mindestens 30 % weniger Wiederholungen [H]. Nur ein Hinweis auf die Pause. */
    if (last.sets.length >= 2 && _num(s1.weight) === _num(sN.weight) && _num(s1.reps) > 0 && _num(sN.reps) != null && sN.reps <= s1.reps * 0.7) notes.push('set_fatigue');
    /* Zweimal hintereinander weniger Wiederholungen bei gleichem oder kleinerem Gewicht. */
    var tops = _setsOf(hist, 1).filter(Boolean).slice(-3), worse = function (a, b) { return _num(a.reps) != null && _num(b.reps) != null && b.reps < a.reps && (_num(b.weight) || 0) <= (_num(a.weight) || 0); };
    if (tops.length === 3 && worse(tops[0], tops[1]) && worse(tops[1], tops[2])) {
      notes.push(o.endurance === 'up' ? 'decline_endurance' : 'decline');
      /* nach zwei Rueckschritten wird nicht zugleich mehr verlangt */
      perSet.forEach(function (p) { if (p.reason === 'within_range') { p.reason = 'after_decline'; p.reps = Math.max(range.min, p.reps - 1); } });
    }
    return Object.assign(base, { perSet: perSet, step: st.step, stepFrom: st.from, breakDays: gap, notes: notes });
  }

  var api = { VERSION: VERSION, DEFAULT_RANGE: DEFAULT_RANGE, DEFAULT_INCREMENT: DEFAULT_INCREMENT,
    DEFAULT_STAGNATION: DEFAULT_STAGNATION, DELOAD_FACTOR: DELOAD_FACTOR, BREAK_DAYS: BREAK_DAYS, LONG_BREAK_DAYS: LONG_BREAK_DAYS, rirOf: rirOf, stepOf: stepOf,
    suggestSet: suggestSet, isStagnant: isStagnant, suggest: suggest, MIN_RIR_CHOICES: MIN_RIR_CHOICES, DEFAULT_MIN_RIR: DEFAULT_MIN_RIR, minRirOf: minRirOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.strengthProgression = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
