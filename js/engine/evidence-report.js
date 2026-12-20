/* ============================================================
   ORVIA · engine/evidence-report (v8-485) — Auswertung des Gedaechtnisses fuer die Seite „Wie gut liegt ORVIA?“
   build({ entries, states, today, effects, frozen }) → Befunde. Keine Gesamtnote, keine Prozentzahl ohne Nenner, unter sechs Faellen kein Urteil.
   Vier Dinge bleiben getrennt: Vorhersage (traf sie zu?) · Umsetzung (wurde der Plan gemacht?) · Entwicklung (wurdest du schneller?) ·
   Wirkung (lag es am Plan?) — Letzteres laesst sich ohne Vergleichsgruppe nicht beantworten und steht deshalb nirgends als Ergebnis.
   PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'evidence-report@1', C = function () { return O.evidenceCore; }, GROUPS = ['N', 'A', 'B', 'C', 'E', 'shown'];
  var tie = function (a, b) { var x = JSON.stringify(a, Object.keys(a || {}).sort()), y = JSON.stringify(b, Object.keys(b || {}).sort()); return x < y ? -1 : x > y ? 1 : 0; };   /* v8-492: gleiche Sortierschluessel ergeben auf jedem Geraet dieselbe Reihenfolge (vorher lieferte der Vergleich bei Gleichstand fuer beide Richtungen dasselbe Vorzeichen: das Ergebnis hing von der Sortierroutine des Browsers ab) */
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };

  /* Gegenueberstellung je Strecke, Abstand und Beleg. Nur Fallzahl und mittlere Abweichung, kein Urteil: nach dem Aufteilen sind es fast immer zu wenige. */
  function cuts(rows) {
    var C0 = { km: function (r) { return r.km < 7.5 ? '5' : r.km < 15 ? '10' : r.km < 30 ? '21' : '42'; }, lead: function (r) { return r.lead <= 7 ? '0-7' : r.lead <= 28 ? '8-28' : '29+'; }, basis: function (r) { return !r.srcB ? 'none' : /hard_workout|long_run/.test(r.srcB) ? 'training' : 'result'; } }, out = {};
    Object.keys(C0).forEach(function (c) { out[c] = {}; rows.forEach(function (r) { var k = C0[c](r), q = out[c][k] = out[c][k] || { n: 0 }; q.n++; GROUPS.forEach(function (g) { if (r.m[g]) (q[g] = q[g] || []).push(Math.abs(r.m[g].mid / r.act - 1)); }); }); Object.keys(out[c]).forEach(function (k) { GROUPS.forEach(function (g) { var l = out[c][k][g]; if (l) out[c][k][g] = { n: l.length, mae: Math.round(l.reduce(function (a, b) { return a + b; }, 0) / l.length * 10000) / 10000 }; }); }); }); return out;
  }
  /* FEHLERANALYSE je Ergebnis: welche bekannten Schwachpunkte lagen bei dieser Vorhersage vor? Merkmale, keine Ursachen. Damit nicht nur bei Fehlern gesucht
     wird, zaehlt marks jedes Merkmal bei Treffern UND bei Fehlern. Liegt die Abweichung in der ueblichen Schwankung eines Rennens, gibt es nichts zu erklaeren.
     noise: 80-%-Schwankung 2,4 % bis 12 km, 3,8 % darueber (wie performance-blend) · old: Beleg aelter als 90 Tage · lead: ueber 28 Tage vorher [HEURISTIK] */
  function marksOf(r, b) {
    var E = C(), s = b.state || {}, B = (b.models || {}).B || {}, m = [], k = Object.keys(s.need || {}).filter(function (q) { return Math.abs(+q / r.km - 1) <= 0.03; })[0], nd = k ? s.need[k] : null;
    if (/hard_workout|long_run/.test(r.srcB || '')) m.push('training'); if (B.refDate && E.diff(B.refDate, r.day) > 90) m.push('old'); if (r.lead > 28) m.push('lead'); if (s.refs && s.refs.length < 2) m.push('single');
    if (nd && nd[0] > 0 && nd[1] > 0 && Math.min(Math.max.apply(null, (s.weeks || []).slice(0, 4).concat(0)) / nd[0], (s.long || 0) / nd[1]) < 0.75) m.push('thin'); return m;
  }
  function explain(rows, entries) {
    var by = {}, sum = {}; entries.forEach(function (e) { if (e.kind === 'forecast') by[e.id] = e.body; }); rows.forEach(function (r) { if (!r.m.B || !by[r.pred]) return; var p = Math.abs(Math.log(r.act / r.m.B.mid)), ok = p <= 1.2816 * (r.km > 12 ? 0.03 : 0.019); r.marks = marksOf(r, by[r.pred]); r.noise = ok; r.marks.forEach(function (k) { var q = sum[k] = sum[k] || { hit: 0, miss: 0 }; q[ok ? 'hit' : 'miss']++; }); }); return sum;
  }
  function runPart(i) {
    var E = C(), P = E.pairTimes(E.forecasts(i.entries), E.results(i.entries)), rows = P.rows, by = {}, marks = explain(rows, i.entries); GROUPS.forEach(function (g) { by[g] = E.metrics(rows.filter(function (r) { return r.m[g]; }).map(function (r) { return { act: r.act, pred: r.m[g].mid, lo: r.m[g].lo, hi: r.m[g].hi }; }), true); });
    return { results: E.results(i.entries).filter(function (r) { return E.RANK[r.src] >= 3; }).length, rows: rows, skipped: P.skipped, by: by, software: E.compare(rows, 'A', 'B', true), personal: E.compare(rows, 'B', 'C', true), naive: E.compare(rows, 'N', 'B', true), blend: E.compare(rows, 'B', 'E', true), blendNaive: E.compare(rows, 'N', 'E', true), cuts: cuts(rows), marks: marks, proof: { server: rows.filter(function (r) { return r.proof === 'server'; }).length, late: rows.filter(function (r) { return r.proof === 'late'; }).length, device: rows.filter(function (r) { return r.proof === 'device'; }).length }, provenB: E.metrics(rows.filter(function (r) { return r.m.B && r.proof === 'server'; }).map(function (r) { return { act: r.act, pred: r.m.B.mid, lo: r.m.B.lo, hi: r.m.B.hi }; }), true) };
  }
  function dayPart(i) {
    var E = C(), out = {}, act = {}; E.effective(i.entries).forEach(function (x) { if (x.key.slice(0, 4) === 'day|') act[x.day] = x.body; });
    var fc = {}; i.entries.forEach(function (e) { if (e.kind !== 'forecast' || e.key.slice(0, 4) !== 'day|' || !(e.day < e.due)) return; if (!fc[e.due] || fc[e.due].made_at < e.made_at) fc[e.due] = e; });   /* je Zieltag die letzte Vorhersage, die VOR dem Tag entstand */
    ['feel', 'pain'].forEach(function (y) {
      var rows = [], gap = 0; Object.keys(fc).sort().forEach(function (d) { var b = fc[d].body[y], v = act[d] ? num(act[d][y]) : null; if (!b || d > i.today) return; if (v == null) { gap++; return; } var r = { day: d, act: v, m: {} }; ['N', 'C'].forEach(function (g) { if (num(b[g]) != null) r.m[g] = { mid: b[g] }; }); rows.push(r); });
      out[y] = { cases: rows.length, missing: gap, N: E.metrics(rows.filter(function (r) { return r.m.N; }).map(function (r) { return { act: r.act, pred: r.m.N.mid }; })), C: E.metrics(rows.filter(function (r) { return r.m.C; }).map(function (r) { return { act: r.act, pred: r.m.C.mid }; })), personal: E.compare(rows, 'N', 'C', false, 7) };
    });
    return out;
  }
  /* Empfehlungen: was war vorgesehen, was wurde gemacht, was laesst sich ueberhaupt pruefen */
  function advicePart(i) {
    var E = C(), days = {}, acts = {}, kept = 0, part = 0, none = 0, extra = 0, open = 0, rest = 0; E.effective(i.entries).forEach(function (x) { if (x.key.slice(0, 4) === 'day|') acts[x.day] = x.body; });
    var adopted = 0; i.entries.forEach(function (e) { if (e.kind !== 'decision' || !e.body.units) return; if (e.body.adopted) { adopted++; return; }   /* v8-492: uebernommene Altstaende zaehlen nicht als Umsetzungsbeleg */ var by = E.planDays(e); e.body.units.forEach(function (u) { if (u.date >= e.day) (by[u.date] = by[u.date] || []).push(u); });
      /* Es zaehlt, was morgens dastand: der erste Stand des Tages, sonst der letzte davor. Spaetere Staende kennen das Training schon. */
      Object.keys(by).forEach(function (d) { var o = days[d], own = e.day === d; if (!o || (own ? !o.own || e.made_at < o.at || (e.made_at === o.at && String(e.id) < String(o.id)) : !o.own && (e.made_at > o.at || (e.made_at === o.at && String(e.id) > String(o.id))))) days[d] = { at: e.made_at, id: e.id, own: own, u: by[d] };   /* v8-492: gleicher Zeitpunkt → nach Kennung, sonst entschied die Reihenfolge der Eintraege */ }); });
    Object.keys(days).filter(function (d) { return d < i.today; }).forEach(function (d) { var a = acts[d]; if (!a || !a.done) { open++; return; } var n = a.done.length, p = days[d].u.length; if (!p) { if (n) extra++; else rest++; return; } if (!n) none++; else if (n < p) part++; else kept++; });
    var ch = i.entries.filter(function (e) { return e.kind === 'choice'; }).length, gr = {}; i.entries.forEach(function (e) { if (e.kind === 'decision' && e.body.basis && e.body.basis.why) gr[e.body.basis.why] = (gr[e.body.basis.why] || 0) + 1; });
    return { days: kept + part + none + extra + rest + open, kept: kept, part: part, none: none, extra: extra, rest: rest, unknown: open, choices: ch, reasons: gr, adopted: adopted };
  }
  /* Sportliche Entwicklung: nur echte Ergebnisse derselben Distanz */
  function sportPart(i) { var by = {}; C().results(i.entries).filter(function (r) { return C().RANK[r.src] >= 3; }).sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : tie(a, b); }).forEach(function (r) { var k = Math.round(r.km); (by[k] = by[k] || []).push(r); }); return Object.keys(by).filter(function (k) { return by[k].length >= 2; }).map(function (k) { var l = by[k], f = l[0], z = l[l.length - 1]; return { km: +k, n: l.length, from: f.day, to: z.day, first: f.min, last: z.min, change: z.min / f.min - 1 }; }); }
  /* Was fehlt, damit sich mehr pruefen laesst */
  function gaps(i, r, d) { var g = []; if (r.results < C().MIN_PAIRS) g.push({ id: 'results', have: r.results, need: C().MIN_PAIRS }); var f = d.feel; if (f.cases + f.missing >= 14 && f.missing / (f.cases + f.missing) > 0.3) g.push({ id: 'feel', have: f.cases, need: f.cases + f.missing }); if (!(i.ftpTests >= 2)) g.push({ id: 'ftp', have: i.ftpTests || 0, need: 2 }); if (i.noStream > 0) g.push({ id: 'stream', have: i.noStream, need: i.runs }); return g; }
  /* Laesst sich jede Vorhersage nachrechnen? A immer (eingefroren), B nur mit derselben Fassung der Rechenmodule. */
  function replay(i) {
    var E = C(), n = 0, same = 0, bad = [], lost = 0, other = 0; E.forecasts(i.entries).forEach(function (f) { var s = f.body.state; if (!s) return; n++; if ((s.acts || []).some(function (id) { return !i.states[id]; })) { lost++; return; } var r = E.predictTimes({ state: s, acts: i.states, kms: f.body.kms, frozen: i.frozen, past: [], results: [] }), ok = E.canon(r.A) === E.canon(f.body.models.A); if (f.body.v !== i.v) other++; else ok = ok && E.canon(r.B) === E.canon(f.body.models.B) && (!f.body.models.E || E.canon(r.E) === E.canon(f.body.models.E)); if (ok) same++; else bad.push(f.key); });
    return { n: n, same: same, different: bad, missing: lost, otherVersion: other };
  }
  function build(i) { var r = runPart(i), d = dayPart(i), n = {}; i.entries.forEach(function (e) { n[e.kind] = (n[e.kind] || 0) + 1; }); return { version: VERSION, since: i.entries.length ? i.entries.reduce(function (m, e) { var d = String(e.made_at).slice(0, 10); return d < m ? d : m; }, '9999') : null, counts: n, run: r, day: d, advice: advicePart(i), sport: sportPart(i), effects: i.effects || null, gaps: gaps(i, r, d) }; }
  var api = { VERSION: VERSION, build: build, replay: replay, _cuts: function (rows) { return cuts(rows); } };   /* _cuts nur fuer Tests der Grenzen (v8-489) */ if (typeof module !== 'undefined' && module.exports) module.exports = api; O.evidenceReport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
