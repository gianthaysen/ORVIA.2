/* ============================================================
   ORVIA · engine/decision-ledger (v8-487) — was wurde empfohlen, was wurde daraus? Auswertung, SCHATTENBETRIEB
   Liest nur Eintraege aus evidence-store. FUENF FRAGEN bleiben getrennt und werden nie verrechnet:
     rechnung       stimmt die Rechnung?            → nicht hier: das pruefen die automatischen Tests
     prognose       traf die Vorhersage zu?         → evidence-report (Rennen, Tests, Folgetag)
     durchfuehrung  wurde die Empfehlung umgesetzt? → status()
     reaktion       wie ging es danach?             → Beschwerden und Befinden in den zwei Tagen danach, als Beobachtung
     wirkung        lag es an der Empfehlung?       → 'not_assessable': ohne Vergleich zweier Wege bei derselben Person nicht zu beantworten
   Fehlende Daten heissen 'unknown', nie 'nicht gemacht'. PUR.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'decision-ledger@1', TOL = 0.15, C = function () { return O.evidenceCore; };   /* ±15 % der Strecke gilt als umgesetzt [HEURISTIK] */
  var CATS = { volume: 'umfang', load: 'umfang', gap: 'wiedereinstieg', absence: 'wiedereinstieg', below_10: 'intensitaet', not_stable: 'intensitaet', already_hard: 'intensitaet', easy_share: 'intensitaet', pain_lock: 'schutz', pain_recent: 'schutz', reaction: 'schutz', illness: 'schutz', recovery: 'rennerholung', taper: 'taper', deload: 'entlastung' };
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, avg = function (l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; };
  function sportOf(u) { var s = String(u.shown || u.plan || ''); return /^Gym\b/.test(s) ? 'gym' : /^Rad\b/.test(s) ? 'cycling' : /^Schwimmen\b/.test(s) ? 'swimming' : /^(Mobilit|Stretch|Ruhe)/.test(s) ? null : 'running'; }
  /* Tag: geplante gegen gemachte Einheiten → [{ sport, status:'followed'|'changed'|'skipped'|'replaced'|'added'|'unknown', ratio }] */
  function status(units, done) {
    var us = (units || []).map(function (u) { return { u: u, sport: sportOf(u) }; }).filter(function (x) { return x.sport; }); if (!done) return us.map(function (x) { return { sport: x.sport, status: 'unknown', ratio: null, u: x.u }; });
    var pool = done.slice(), out = us.map(function (x) { var k = -1, best = Infinity; pool.forEach(function (d, i) { if (d.s !== x.sport) return; var q = x.u.km > 0 && d.km > 0 ? Math.abs(Math.log(d.km / x.u.km)) : 0; if (q < best) { best = q; k = i; } }); if (k < 0) return { sport: x.sport, status: 'skipped', ratio: null, u: x.u }; var d = pool.splice(k, 1)[0], r = x.u.km > 0 && d.km > 0 ? d.km / x.u.km : null; return { sport: x.sport, status: r == null || Math.abs(r - 1) <= TOL + 1e-9 ? 'followed' : 'changed', ratio: r == null ? null : Math.round(r * 100) / 100, dose: r != null, u: x.u }; });
    pool.forEach(function (d) { var s = out.filter(function (x) { return x.status === 'skipped'; })[0]; if (s) { s.status = 'replaced'; s.by = d.s; } else out.push({ sport: d.s, status: 'added', ratio: null }); }); return out;
  }
  function days(entries) { var o = {}; C().effective(entries).forEach(function (x) { if (x.key.slice(0, 4) === 'day|') o[x.day] = x.body; }); return o; }
  /* Plan, wie er morgens dastand (erster Stand des Tages, sonst der letzte davor) */
  function plans(entries) { var P = {}; entries.forEach(function (e) { if (e.kind !== 'decision' || !e.body.units) return; var by = C().planDays(e); e.body.units.forEach(function (u) { if (u.date >= e.day) (by[u.date] = by[u.date] || []).push(u); }); Object.keys(by).forEach(function (d) { var o = P[d], own = e.day === d; if (!o || (own ? !o.own || e.made_at < o.at : !o.own && e.made_at >= o.at)) P[d] = { at: e.made_at, own: own, u: by[d], basis: e.body.basis || {}, week: e.key.split('|')[1] }; }); }); return P; }
  function build(i) {
    var P = plans(i.entries), A = days(i.entries), E = C(), T = i.today, cat = {}, row = function (k) { return (cat[k] = cat[k] || { n: 0, followed: 0, changed: 0, skipped: 0, replaced: 0, unknown: 0, painKnown: 0, painUp: 0, feel: [] }); };
    Object.keys(P).sort().forEach(function (d) { if (d >= T) return; var st = status(P[d].u, A[d] && A[d].done || null), p0 = A[d] ? num(A[d].pain) : null, next = [1, 2].map(function (k) { var x = A[E.shift(d, k)]; return x ? num(x.pain) : null; }).filter(function (v) { return v != null; }), f = A[E.shift(d, 1)];
      st.forEach(function (x) { if (x.status === 'added') { row('zusaetzlich').n++; return; } var why = x.u.why && CATS[x.u.why] || (x.u.plan && x.u.shown && x.u.plan !== x.u.shown ? 'sonstige_anpassung' : 'unveraendert'), r = row(why); r.n++; r[x.status]++; if (p0 != null && next.length) { r.painKnown++; if (Math.max.apply(null, next) > p0) r.painUp++; } if (f && num(f.feel) != null) r.feel.push(f.feel); }); });
    Object.keys(cat).forEach(function (k) { var r = cat[k], known = r.n - r.unknown; r.followedShare = known ? C().wilson(r.followed, known) : null; r.feel = r.feel.length >= 6 ? Math.round(avg(r.feel) * 10) / 10 : null; r.effect = 'not_assessable'; });
    /* Wochen: geplante gegen gelaufene Kilometer, erster Stand der Woche */
    var W = {}; i.entries.forEach(function (e) { if (e.kind !== 'decision' || e.key.slice(0, 5) !== 'plan|') return; var w = e.key.slice(5); if (!W[w] || e.made_at < W[w].made_at) W[w] = e; });
    var weeks = Object.keys(W).sort().filter(function (w) { return E.shift(w, 6) < T && W[w].day <= E.shift(w, 1); }).map(function (w) { var b = W[w].body.basis || {}, km = 0, seen = 0, pain = []; for (var d = 0; d < 7; d++) { var a = A[E.shift(w, d)]; if (!a) continue; seen++; (a.done || []).forEach(function (q) { if (q.s === 'running') km += q.km || 0; }); if (num(a.pain) != null) pain.push(a.pain); } var last = (b.weeksKm || [])[0]; return { week: w, plan: num(b.maxKm), done: Math.round(km * 10) / 10, last: num(last), phase: b.phase || null, why: b.why || null, days: seen, pain: pain.length ? Math.max.apply(null, pain) : null }; });
    var wk = weeks.filter(function (w) { return w.plan > 0 && w.days >= 5; });
    /* Kraft: vorgeschlagene gegen gemachte Saetze */
    var L = {}, lifts = { n: 0, reached: 0, below: 0, above: 0, notTaken: 0 }; C().effective(i.entries).forEach(function (x) { if (x.key.slice(0, 5) === 'lift|') L[x.key] = x.body; }); i.entries.forEach(function (e) { if (e.kind !== 'decision' || e.key.slice(0, 5) !== 'lift|' || !L[e.key]) return; var s = (e.body.sets || [])[0], a = (L[e.key].sets || [])[0]; if (!s || !a || s.reps == null) return; lifts.n++; if (s.w != null && a.w !== s.w) lifts.notTaken++; else if (a.reps > s.reps) lifts.above++; else if (a.reps === s.reps) lifts.reached++; else lifts.below++; });
    return { version: VERSION, categories: cat, weeks: weeks, volume: { n: wk.length, ratio: C().median(wk.map(function (w) { return w.done / w.plan; })), within: wk.filter(function (w) { return Math.abs(w.done / w.plan - 1) <= TOL + 1e-9; }).length }, moves: i.entries.filter(function (e) { return e.kind === 'choice'; }).length, lifts: lifts, effect: 'not_assessable' };
  }
  var api = { VERSION: VERSION, TOL: TOL, sportOf: sportOf, status: status, build: build }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.decisionLedger = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
