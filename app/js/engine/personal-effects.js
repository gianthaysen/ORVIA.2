/* ============================================================
   ORVIA · engine/personal-effects (v8-485) — persoenliche Zusammenhaenge, SCHATTENBETRIEB
   Sucht in den eigenen Daten, ob auf bestimmte Trainingstage ein anderer Folgetag folgt. Beeinflusst keinen Plan.

   1 VERGLEICH   je Woche: Folgetage NACH solchen Tagen gegen die uebrigen Folgetage DERSELBEN Woche. Damit fallen Trainingsfortschritt, Jahreszeit
                 und Wochenform heraus, und eine Woche zaehlt als EINE Beobachtung (Tage einer Woche sind nicht unabhaengig).
   2 HINWEIS     Vorzeichen-Wechsel-Test ueber die Wochen, geteilt durch die Zahl aller geprueften Fragen (Bonferroni).
   3 PRUEFUNG    Ein Hinweis wird mit Datum festgehalten. Geprueft wird er nur an Wochen DANACH, genau einmal, nach einer VORHER festgelegten Zahl von
                 Wochen (aus Groesse und Streuung des Hinweises fuer 80 % Erkennung, mindestens 6). Ergebnis: 'confirmed' oder 'refuted', endgueltig.
   4 GRENZE      guard(): Persoenliches darf eine Regelgrenze nur verschaerfen, nie lockern; bei Sperre oder abgeschaltet gilt die Regel.

   Ein Zusammenhang ist keine Ursache. 'weekday': liegt fast alles auf demselben Wochentag, ist er vom Wochentag nicht zu trennen.
   'overlap': fallen die Tage zu mindestens 60 % mit einer anderen Art von Tagen zusammen, ist nicht zu sagen, welche davon es war.
   PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'personal-effects@1', core = function () { return O.evidenceCore; };
  /* Fragen stehen fest: keine nachtraegliche Suche. run = ueberdurchschnittlich langer Lauf gegen uebrige LAUFtage, sonst gegen alle uebrigen Tage */
  var ASK = [['long_run', 'feel', 1], ['legs', 'feel', 1], ['hard', 'feel', 1], ['double', 'feel', 1], ['long_run', 'pain', 1], ['legs', 'pain', 1], ['hard', 'pain', 1], ['double', 'pain', 1], ['legs', 'feel', 2], ['hard', 'feel', 2]].map(function (a) { return { id: a.join('.'), x: a[0], y: a[1], lag: a[2] }; });
  var MIN_WEEKS = 6, ALPHA = 0.05;
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
  var monday = function (d) { var t = Math.floor(Date.parse(d + 'T12:00:00Z') / 864e5); return t - ((t + 3) % 7); };   /* 1970-01-01 war ein Donnerstag */

  /* rows: { datum:{ runKm, legSets, hardMin, units, feel, pain } } → Belastung je Tag: true | false | null (unbekannt) */
  function runsOf(rows) { return Object.keys(rows).filter(function (d) { return rows[d].runKm > 0; }).sort().map(function (d) { return { d: d, n: Date.parse(d + 'T12:00:00Z') / 864e5, km: rows[d].runKm }; }); }
  function exposed(rows, day, x, runs) {
    var r = rows[day]; if (!r) return null;
    if (x === 'long_run') { if (!(r.runKm > 0)) return null; var n = Date.parse(day + 'T12:00:00Z') / 864e5, past = (runs || runsOf(rows)).filter(function (q) { return q.n < n && q.n >= n - 84; }).map(function (q) { return q.km; }).sort(function (a, b) { return a - b; }); if (past.length < 8) return null; return r.runKm >= past[Math.floor(past.length * 0.75)]; }   /* Vergleichswert nur aus der Zeit davor */
    if (x === 'legs') return r.legSets == null ? null : r.legSets > 0; if (x === 'hard') return r.hardMin == null ? null : r.hardMin >= 5; if (x === 'double') return r.units == null ? null : r.units >= 2; return null;
  }
  /* → [{ week (Montag als Tageszahl), v }] und Anteil des haeufigsten Wochentags */
  function weekly(rows, q, from, to) {
    var W = {}, wd = [0, 0, 0, 0, 0, 0, 0], nx = 0, runs = q.x === 'long_run' ? runsOf(rows) : null; Object.keys(rows).sort().forEach(function (d) {
      if ((from && d <= from) || (to && core().shift(d, q.lag) > to)) return; var y = rows[core().shift(d, q.lag)], v = y ? num(y[q.y]) : null, e = v == null ? null : exposed(rows, d, q.x, runs); if (v == null || e == null) return;
      var k = monday(d), w = W[k] = W[k] || { a: [], b: [] }; (e ? w.a : w.b).push(v); if (e) { nx++; wd[(Math.floor(Date.parse(d + 'T12:00:00Z') / 864e5) + 3) % 7]++; }
    });
    var avg = function (l) { return l.reduce(function (a, b) { return a + b; }, 0) / l.length; };
    return { list: Object.keys(W).map(Number).sort(function (a, b) { return a - b; }).filter(function (k) { return W[k].a.length && W[k].b.length; }).map(function (k) { return { week: k, v: avg(W[k].a) - avg(W[k].b) }; }), days: nx, weekday: nx ? Math.max.apply(null, wd) / nx : null };
  }
  /* found: frueher festgehaltene Befunde { id:{ day, need, dir, state } } · → { results:[...], news:[neue festzuhaltende Befunde] } */
  function study(i) {
    var rows = i.rows || {}, T = i.today, F = i.found || {}, res = [], news = [];
    ASK.forEach(function (q) {
      var f = F[q.id], w = weekly(rows, q, i.since || null, T), v = w.list.map(function (x) { return x.v; }), n = v.length, mean = n ? v.reduce(function (a, b) { return a + b; }, 0) / n : null, sd = n > 1 ? Math.sqrt(v.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (n - 1)) : 0;
      /* Der aufwendige Test nur, wo er ueberhaupt unter die Schwelle kommen kann (t ueber 2,2) */
      var t = !f && n >= MIN_WEEKS && mean && Math.abs(mean) * Math.sqrt(n) >= 2.2 * sd ? core().flip(v) : { mean: mean, p: 1 }, r = { id: q.id, x: q.x, y: q.y, lag: q.lag, weeks: v.length, days: w.days, effect: t.mean == null ? null : Math.round(t.mean * 100) / 100, weekday: w.weekday != null && w.weekday >= 0.8, state: v.length < MIN_WEEKS ? 'too_few' : 'none' };
      if (f) { r.state = f.state; r.since = f.day; r.need = f.need; r.effect = f.effect; }
      if (f && f.state === 'hint') {
        var nw = weekly(rows, q, f.day, T).list.filter(function (x) { return x.week > monday(f.day); }).slice(0, f.need); r.fresh = nw.length;
        if (nw.length >= f.need) { var t2 = core().flip(nw.map(function (x) { return x.v; })), ok = t2.p < ALPHA && (t2.mean > 0 ? 1 : -1) === f.dir; r.state = ok ? 'confirmed' : 'refuted'; r.effect = Math.round(t2.mean * 100) / 100; news.push({ id: q.id, day: T, state: r.state, dir: f.dir, need: f.need, effect: r.effect, p: Math.round(t2.p * 1000) / 1000, n: nw.length }); }
      } else if (!f && v.length >= MIN_WEEKS && t.p < ALPHA / ASK.length) {
        var need = Math.max(MIN_WEEKS, Math.ceil(Math.pow(2.8 * sd / (t.mean * 0.7), 2)));   /* 2,8 = 1,96 + 0,84; erste Befunde sind meist zu gross, deshalb mit 70 % gerechnet */
        r.state = 'hint'; r.need = need; r.fresh = 0; news.push({ id: q.id, day: T, state: 'hint', dir: t.mean > 0 ? 1 : -1, need: need, effect: r.effect, p: Math.round(t.p * 10000) / 10000, n: v.length });
      }
      res.push(r);
    });
    /* Ueberlappung: fallen zwei Arten von Tagen meist zusammen, laesst sich nicht sagen, welche es war */
    var days = Object.keys(rows), X = {}; ['long_run', 'legs', 'hard', 'double'].forEach(function (x) { var runs = runsOf(rows); X[x] = days.filter(function (d) { return exposed(rows, d, x, runs) === true; }); });
    res.forEach(function (r) { r.overlap = Object.keys(X).filter(function (o) { if (o === r.x || X[r.x].length < 4) return false; var set = {}; X[o].forEach(function (d) { set[d] = 1; }); return X[r.x].filter(function (d) { return set[d]; }).length / X[r.x].length >= 0.6; }); });
    return { version: VERSION, asked: ASK.length, results: res, news: news };
  }
  /* Erwartete Abweichung des Folgetags: der groesste bestaetigte Zusammenhang, der zutrifft. Keine Summe, sonst zaehlten ueberlappende doppelt. null = nichts bestaetigt */
  function dayEffect(rows, day, found, y) { var s = null; ASK.forEach(function (q) { var f = (found || {})[q.id]; if (!f || f.state !== 'confirmed' || q.y !== y) return; var e = exposed(rows, core().shift(day, 1 - q.lag), q.x); if (e == null) return; var v = e ? f.effect : 0; if (s == null || Math.abs(v) > Math.abs(s)) s = v; }); return s; }
  /* Obergrenze, die gelten wuerde. c: { enabled, lock }. Nie hoeher als die Regel. */
  function guard(rule, personal, c) { var r = num(rule), p = num(personal); if (r == null) return { value: null, by: 'rule' }; if (!c || c.enabled !== true || c.lock || p == null || p < 0 || p >= r) return { value: r, by: 'rule' }; return { value: p, by: 'personal' }; }

  var api = { VERSION: VERSION, ASK: ASK, MIN_WEEKS: MIN_WEEKS, exposed: exposed, weekly: weekly, study: study, dayEffect: dayEffect, guard: guard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; O.personalEffects = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
