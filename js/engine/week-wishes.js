/* ============================================================
   ORVIA · engine/week-wishes (v8-482) — persoenliche Wunschtage auf den fertigen Wochenaufbau anwenden

   BEFUND (Gian, 17.12.2026): Der Long Run lag immer samstags. Der Designer wertet Samstag und Sonntag gleich und nimmt bei Gleichstand
   die zuerst gepruefte Kombination; eine Einstellung dafuer gab es nicht. Designer und Policy bleiben unveraendert (Vergleichsbasis).

   apply(days, { wishes:[{ what, days:[0..6], fixed }], off:{i:1}, cap:[7], maxMin:[7], minutes(it) }) → { days, unmet:[{ what, days, why:[…] }], moved }
     what    'long' | 'hard' | 'Laufen' | 'Rad' | 'Schwimmen' | 'Gym' | 'legs'
     fixed   feste Vorgabe wiegt mehr als ein Wunsch; KEINE von beiden hebt eine Belastungsregel auf.
     Verschoben wird nur, wenn danach keine Regel oefter verletzt ist als vorher. Die Woche ist ein Ring: Sonntag grenzt an Montag.
   Regeln (dieselben wie im Designer): 48 h zwischen harten Laeufen · keine Beinkraft am Tag eines harten Laufs und am Tag davor · keine drei
   Lauftage in Folge · nie zweimal dieselbe Sportart oder zwei harte Einheiten am Tag · freie Tage · Einheiten je Tag · Zeit je Tag · Muskelkonflikte.
   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA, W = { off: 5000, cap: 4000, same: 3000, two: 3000, gap: 2000, legs: 1500, chain: 1500, time: 800, muscle: 60 };
  function D() { return O.weekPlanDesigner; }
  function is(it, what) { var d = D(); return what === 'long' ? d.isLong(it) : what === 'hard' ? it.t === 'Laufen' && d.isHard(it) && !d.isLong(it) : what === 'legs' ? it.t === 'Gym' && d.isLegHeavy(it) : it.t === what; }
  function rules(w, o) {
    var d = D(), LP = O.loadProfile, v = { off: 0, cap: 0, same: 0, two: 0, gap: 0, legs: 0, chain: 0, time: 0, muscle: 0 };
    var hard = w.map(function (x) { return x.some(function (it) { return it.t === 'Laufen' && (d.isHard(it) || d.isLong(it)); }); }), run = w.map(function (x) { return x.some(function (it) { return it.t === 'Laufen'; }); });
    for (var i = 0; i < 7; i++) {
      var n = (i + 1) % 7, x = w[i];
      if (x.length && o.off && o.off[i]) v.off += x.length;
      if (o.cap && x.length > o.cap[i]) v.cap += x.length - o.cap[i];
      if (hard[i] && hard[n]) v.gap++;
      if (run[i] && run[n] && run[(i + 2) % 7]) v.chain++;
      if (x.some(function (it) { return is(it, 'legs'); }) && (hard[i] || hard[n])) v.legs++;
      if (o.maxMin && o.maxMin[i] > 0 && o.minutes && x.length && x.reduce(function (s, it) { return s + (o.minutes(it) || 0); }, 0) > o.maxMin[i]) v.time++;
      for (var a = 0; a < x.length; a++) for (var b = a + 1; b < x.length; b++) { if (x[a].t === x[b].t) v.same++; if (d.isHard(x[a]) && d.isHard(x[b])) v.two++; if (LP && LP.conflictBetween(x[a], x[b], 0).conflict) v.muscle++; }
      if (LP) x.forEach(function (p) { w[n].forEach(function (q) { if (LP.conflictBetween(p, q, 24).conflict) v.muscle++; }); });
    }
    return v;
  }
  function met(w, x) { var all = [], hit = 0; w.forEach(function (d, i) { d.forEach(function (it) { if (is(it, x.what)) { all.push(i); if (x.days.indexOf(i) >= 0) hit++; } }); }); return all.length ? { n: Math.min(all.length, x.days.length), hit: Math.min(hit, x.days.length) } : null; }
  function cost(v) { return Object.keys(W).reduce(function (s, k) { return s + W[k] * v[k]; }, 0); }
  function score(w, o, base, push) {
    var s = cost(rules(w, o)); o.wishes.forEach(function (x, i) { var m = met(w, x); if (m) s += (m.n - m.hit) * (push === i ? 1e6 : push != null && x.fixed ? 1e5 : x.fixed ? 400 : x.what === 'long' ? 220 : 150); });
    /* Weich: Rad oder Schwimmen nicht auf den Tag eines harten oder langen Laufs, und kein leerer Tag, solange woanders zwei Einheiten liegen. */
    var d = D(), two = w.filter(function (x) { return x.length > 1; }).length, empty = w.filter(function (x, i) { return !x.length && !(o.off && o.off[i]); }).length;
    s += Math.min(two, empty) * 30 + w.filter(function (x) { return x.some(function (it) { return it.t === 'Laufen' && (d.isHard(it) || d.isLong(it)); }) && x.some(function (it) { return it.t === 'Rad' || it.t === 'Schwimmen'; }); }).length * 45;
    return s + base.reduce(function (n, d, i) { return n + d.filter(function (it) { return w[i].indexOf(it) < 0; }).length; }, 0) * 3;
  }
  function steps(w) {
    var out = [], a, b;
    for (a = 0; a < 7; a++) w[a].forEach(function (it, j) { for (b = 0; b < 7; b++) if (b !== a) { var m = w.map(function (d) { return d.slice(); }); m[a].splice(j, 1); m[b].push(it); out.push(m); } });
    for (a = 0; a < 7; a++) for (b = a + 1; b < 7; b++) { w[a].forEach(function (p, j) { w[b].forEach(function (q, k) { if (p.t === q.t && p.l === q.l) return; var m = w.map(function (d) { return d.slice(); }); m[a][j] = q; m[b][k] = p; out.push(m); }); }); if (w[a].length || w[b].length) { var t = w.map(function (d) { return d.slice(); }); t[a] = w[b].slice(); t[b] = w[a].slice(); out.push(t); } }
    return out;
  }
  function search(base, o, push) {
    var key = function (w) { return w.map(function (d) { return d.map(function (it) { return it.t + it.l; }).sort().join('+'); }).join('|'); };
    var best = base, bs = score(base, o, base, push), beam = [{ w: base, s: bs }], seen = {}; seen[key(base)] = 1;
    for (var r = 0; r < 6; r++) {
      var next = []; beam.forEach(function (x) { steps(x.w).forEach(function (m) { var k = key(m); if (seen[k]) return; seen[k] = 1; next.push({ w: m, s: score(m, o, base, push) }); }); });
      next.sort(function (p, q) { return p.s - q.s; }); beam = next.slice(0, 12); if (!beam.length) break;
      if (beam[0].s < bs) { best = beam[0].w; bs = beam[0].s; } else if (r > 2) break;
    }
    return best;
  }
  function apply(days, o) {
    o = Object.assign({}, o, { wishes: (o && o.wishes || []).filter(function (x) { return x && x.days && x.days.length; }) });
    var base = (days || []).map(function (d) { return (d || []).slice(); }); if (base.length !== 7 || !D()) return { days: days, unmet: [], moved: 0 };
    var v0 = rules(base, o); if (!o.wishes.length && !v0.time && !v0.cap) return { days: days, unmet: [], moved: 0 };
    var w = search(base, o), v1 = rules(w, o), worse = Object.keys(W).filter(function (k) { return v1[k] > v0[k]; });
    if (worse.length && cost(v1) >= cost(v0)) { w = base; v1 = v0; }
    var unmet = []; o.wishes.forEach(function (x, i) {
      var m = met(w, x); if (!m || m.hit >= m.n) return;
      var f = search(w, o, i), vf = rules(f, o), why = Object.keys(W).filter(function (k) { return vf[k] > v1[k]; }); 
      if (!why.length) {   /* Kein Regelgrund: uebernehmen, solange kein anderer Wunsch dafuer verloren geht. */
        var lost = o.wishes.some(function (y, j) { var p = met(w, y), q = met(f, y); return j !== i && p && q && q.hit < p.hit; }), mf = met(f, x);
        if (!lost && mf.hit > m.hit) { w = f; v1 = vf; if (mf.hit >= mf.n) return; why = ['other_wish']; } else why = ['other_wish'];
      }
      unmet.push({ what: x.what, days: x.days.slice(), fixed: !!x.fixed, why: why });
    });
    if (v1.time) unmet.push({ what: 'time', days: base.map(function (_, i) { return i; }).filter(function (i) { return o.maxMin && o.maxMin[i] > 0 && w[i].reduce(function (s, it) { return s + (o.minutes(it) || 0); }, 0) > o.maxMin[i]; }), why: ['time'] });
    return { days: w, unmet: unmet, moved: base.reduce(function (n, d, i) { return n + d.filter(function (it) { return w[i].indexOf(it) < 0; }).length; }, 0), rules: v1 };
  }
  /* Was spraeche gegen einen von Hand verschobenen Tag? Gleiche Regeln, gleiche Gruende. */
  function check(days, o) { var v = rules((days || []).map(function (d) { return (d || []).slice(); }), o || {}); return Object.keys(W).filter(function (k) { return v[k] > 0; }); }
  var api = { VERSION: 'week-wishes@1', apply: apply, check: check, rules: rules };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.weekWishes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
