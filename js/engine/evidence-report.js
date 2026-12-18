/* ============================================================
   ORVIA · engine/evidence-report (v8-485) — Auswertung des Gedaechtnisses fuer die Seite „Wie gut liegt ORVIA?“
   build({ entries, states, today, effects, frozen }) → Befunde. Keine Gesamtnote, keine Prozentzahl ohne Nenner, unter sechs Faellen kein Urteil.
   Vier Dinge bleiben getrennt: Vorhersage (traf sie zu?) · Umsetzung (wurde der Plan gemacht?) · Entwicklung (wurdest du schneller?) ·
   Wirkung (lag es am Plan?) — Letzteres laesst sich ohne Vergleichsgruppe nicht beantworten und steht deshalb nirgends als Ergebnis.
   PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'evidence-report@1', C = function () { return O.evidenceCore; }, GROUPS = ['N', 'A', 'B', 'C', 'shown'];
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };

  function runPart(i) {
    var E = C(), P = E.pairTimes(E.forecasts(i.entries), E.results(i.entries)), rows = P.rows, by = {}; GROUPS.forEach(function (g) { by[g] = E.metrics(rows.filter(function (r) { return r.m[g]; }).map(function (r) { return { act: r.act, pred: r.m[g].mid, lo: r.m[g].lo, hi: r.m[g].hi }; }), true); });
    return { results: E.results(i.entries).filter(function (r) { return E.RANK[r.src] >= 3; }).length, rows: rows, skipped: P.skipped, by: by, software: E.compare(rows, 'A', 'B', true), personal: E.compare(rows, 'B', 'C', true), naive: E.compare(rows, 'N', 'B', true) };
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
    i.entries.forEach(function (e) { if (e.kind !== 'decision' || !e.body.units) return; var by = {}; e.body.units.forEach(function (u) { if (u.date >= e.day) (by[u.date] = by[u.date] || []).push(u); });
      /* Es zaehlt, was morgens dastand: der erste Stand des Tages, sonst der letzte davor. Spaetere Staende kennen das Training schon. */
      Object.keys(by).forEach(function (d) { var o = days[d], own = e.day === d; if (!o || (own ? !o.own || e.made_at < o.at : !o.own && e.made_at >= o.at)) days[d] = { at: e.made_at, own: own, u: by[d] }; }); });
    Object.keys(days).filter(function (d) { return d < i.today; }).forEach(function (d) { var a = acts[d]; if (!a || !a.done) { open++; return; } var n = a.done.length, p = days[d].u.length; if (!p) { if (n) extra++; else rest++; return; } if (!n) none++; else if (n < p) part++; else kept++; });
    var ch = i.entries.filter(function (e) { return e.kind === 'choice'; }).length, gr = {}; i.entries.forEach(function (e) { if (e.kind === 'decision' && e.body.basis && e.body.basis.why) gr[e.body.basis.why] = (gr[e.body.basis.why] || 0) + 1; });
    return { days: kept + part + none + extra + rest + open, kept: kept, part: part, none: none, extra: extra, rest: rest, unknown: open, choices: ch, reasons: gr };
  }
  /* Sportliche Entwicklung: nur echte Ergebnisse derselben Distanz */
  function sportPart(i) { var by = {}; C().results(i.entries).filter(function (r) { return C().RANK[r.src] >= 3; }).sort(function (a, b) { return a.day < b.day ? -1 : 1; }).forEach(function (r) { var k = Math.round(r.km); (by[k] = by[k] || []).push(r); }); return Object.keys(by).filter(function (k) { return by[k].length >= 2; }).map(function (k) { var l = by[k], f = l[0], z = l[l.length - 1]; return { km: +k, n: l.length, from: f.day, to: z.day, first: f.min, last: z.min, change: z.min / f.min - 1 }; }); }
  /* Was fehlt, damit sich mehr pruefen laesst */
  function gaps(i, r, d) { var g = []; if (r.results < C().MIN_PAIRS) g.push({ id: 'results', have: r.results, need: C().MIN_PAIRS }); var f = d.feel; if (f.cases + f.missing >= 14 && f.missing / (f.cases + f.missing) > 0.3) g.push({ id: 'feel', have: f.cases, need: f.cases + f.missing }); if (!(i.ftpTests >= 2)) g.push({ id: 'ftp', have: i.ftpTests || 0, need: 2 }); if (i.noStream > 0) g.push({ id: 'stream', have: i.noStream, need: i.runs }); return g; }
  /* Laesst sich jede Vorhersage nachrechnen? A immer (eingefroren), B nur mit derselben Fassung der Rechenmodule. */
  function replay(i) {
    var E = C(), n = 0, same = 0, bad = [], lost = 0, other = 0; E.forecasts(i.entries).forEach(function (f) { var s = f.body.state; if (!s) return; n++; if ((s.acts || []).some(function (id) { return !i.states[id]; })) { lost++; return; } var r = E.predictTimes({ state: s, acts: i.states, kms: f.body.kms, frozen: i.frozen, past: [], results: [] }), ok = E.canon(r.A) === E.canon(f.body.models.A); if (f.body.v !== i.v) other++; else ok = ok && E.canon(r.B) === E.canon(f.body.models.B); if (ok) same++; else bad.push(f.key); });
    return { n: n, same: same, different: bad, missing: lost, otherVersion: other };
  }
  function build(i) { var r = runPart(i), d = dayPart(i), n = {}; i.entries.forEach(function (e) { n[e.kind] = (n[e.kind] || 0) + 1; }); return { version: VERSION, since: i.entries.length ? i.entries.reduce(function (m, e) { var d = String(e.made_at).slice(0, 10); return d < m ? d : m; }, '9999') : null, counts: n, run: r, day: d, advice: advicePart(i), sport: sportPart(i), effects: i.effects || null, gaps: gaps(i, r, d) }; }
  var api = { VERSION: VERSION, build: build, replay: replay }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.evidenceReport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
