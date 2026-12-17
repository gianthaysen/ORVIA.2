/* ============================================================
   ORVIA · engine/load-dimensions (v8-484) — sechs getrennte Belastungen, SCHATTENBETRIEB
   Dieses Modul beeinflusst keinen Plan, keine Freigabe und keine Anzeige. Es rechnet mit, damit sich spaeter pruefen laesst, ob
   getrennte Belastungen Befinden und Beschwerden besser vorhersagen als die heutige Tageslast.

     cardio      { min, hardMin }    Minuten und harte Minuten (Puls ueber der Grenze) je Tag, ALLE Ausdauersportarten
     impact      { km, min }         gelaufene Kilometer; andere Stosssportarten in Minuten. Rad und Schwimmen: 0, das ist bekannt, nicht unbekannt
     muscle      { sets:{gruppe:n}, enduranceMin:{gruppe:min} }   Arbeitssaetze (direkt 1, indirekt 0,5) und Ausdauerminuten je tragender
                                     Muskelgruppe. ZWEI Einheiten, die NICHT ineinander umgerechnet werden — dafuer gibt es keinen Beleg
     neuro       { nearFailure, fastRuns }  Saetze mit hoechstens 1 in Reserve, Einheiten mit harten Intervallen: gezaehlt, nicht gewichtet
     subjective  { srpe }            RPE × Minuten, nur wo die RPE eingetragen ist
     pain        { max }             hoechster gemeldeter Wert

   Jeder Wert traegt seine Herkunft: 'measured' | 'estimated' | 'partial' | 'unknown'. Unbekannt ist null, nie 0.
   KEINE Gesamtsumme und KEIN erfundener Grenzwert: verglichen wird nur mit den eigenen vier Wochen davor („hoeher als jede davon“).
   Muskelzuordnung: load-profile (Ausdauer, tragend ab LOCAL_CONFLICT, ohne Intensitaetsfaktor) und gym-volume (Kraft) — keine zweite Tabelle.
   PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'load-dimensions@1', DIMS = ['cardio', 'impact', 'legs', 'neuro', 'subjective'];
  var LEGS = ['quads', 'hamstrings', 'glutes', 'calves'], ENDU = { running: 1, cycling: 1, swimming: 1, rowing: 1, hiking: 1, walking: 1, triathlon: 1 }, IMPACT = { football: 1, basketball: 1, handball: 1, tennis: 1, padel: 1, volleyball: 1, athletics: 1 };
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, r1 = function (v) { return v == null ? null : Math.round(v * 10) / 10; };
  var shift = function (d, n) { return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); };
  var basis = function (known, all) { return !all ? 'measured' : known === all ? 'measured' : known ? 'partial' : 'unknown'; };

  /* day({ units:[{ sportId, minutes, distKm, rpe, hard:{knownMin,hardMin,basis}, title, sets:[{muscles:{g:coeff}, n, nearFailure, effortKnown}]|null }], pain }) */
  function day(input) {
    var i = input || {}, us = (i.units || []).filter(Boolean), LP = i.loadProfile || O.loadProfile, o = {};
    var c = { min: 0, hardMin: 0 }, nMin = 0, nHard = 0, nE = 0, est = false, im = { km: 0, min: 0 }, iAll = 0, iKnown = 0, sets = {}, em = {}, gAll = 0, gKnown = 0, near = 0, effAll = 0, effKnown = 0, fast = 0, s = 0, sK = 0;
    us.forEach(function (u) {
      var m = num(u.minutes), km = num(u.distKm);
      if (ENDU[u.sportId]) {
        nE++; if (m != null) { c.min += m; nMin++; }
        var h = u.hard; if (h && h.knownMin > 0) { c.hardMin += h.hardMin; nHard++; if (!/^hr_(stream|zones)/.test(String(h.basis))) est = true; if (h.hardMin >= 5 && /interval/i.test(String(u.title || ''))) fast++; }
        try { var mu = LP && LP.profileOf ? LP.profileOf({ sportId: u.sportId, t: u.sportId, l: 'intervalle' }).muscles : {}; Object.keys(mu).forEach(function (g) { if (mu[g] >= (LP.LOCAL_CONFLICT || 0.6) && m != null) em[g] = (em[g] || 0) + m; }); } catch (e) { }
      }
      if (u.sportId === 'running') { iAll++; if (km != null) { im.km += km; iKnown++; } } else if (IMPACT[u.sportId]) { iAll++; if (m != null) { im.min += m; iKnown++; } }
      if (u.sportId === 'gym') { gAll++; if (Array.isArray(u.sets) && u.sets.length) { gKnown++; u.sets.forEach(function (x) { Object.keys(x.muscles || {}).forEach(function (g) { sets[g] = (sets[g] || 0) + x.n * x.muscles[g]; }); effAll += x.n; effKnown += x.effortKnown || 0; near += x.nearFailure || 0; }); } }
      if (num(u.rpe) > 0 && m > 0) { s += u.rpe * m; sK++; }
    });
    Object.keys(sets).forEach(function (g) { sets[g] = r1(sets[g]); });
    o.cardio = { min: nE && !nMin ? null : Math.round(c.min), hardMin: nE && !nHard ? null : Math.round(c.hardMin), basis: nHard === nE ? (est ? 'estimated' : 'measured') : basis(nHard, nE) };
    o.impact = { km: iAll && !iKnown ? null : r1(im.km), min: im.min, basis: basis(iKnown, iAll) };
    o.muscle = { sets: gAll && !gKnown ? null : sets, enduranceMin: em, basis: gAll ? basis(gKnown, gAll) : 'measured' };
    o.neuro = { nearFailure: effAll && !effKnown ? null : gAll && !gKnown ? null : near, fastRuns: fast, basis: gAll && !gKnown ? 'unknown' : basis(effKnown, effAll) };
    o.subjective = { srpe: us.length && !sK ? null : Math.round(s), basis: basis(sK, us.length) };
    o.pain = { max: num(i.pain), basis: num(i.pain) == null ? 'unknown' : 'measured' };
    return o;
  }
  /* Eine Zahl je Dimension und Tag, fuer Verlauf und Pruefung. legs = Beinsaetze (staerkste Gruppe), nicht die Summe. */
  function scalar(d, k) {
    if (!d) return null; if (k === 'cardio') return d.cardio.min; if (k === 'impact') return d.impact.km; if (k === 'subjective') return d.subjective.srpe; if (k === 'neuro') return d.neuro.nearFailure == null ? null : d.neuro.nearFailure + d.neuro.fastRuns;
    return d.muscle.sets == null ? null : LEGS.reduce(function (m, g) { return Math.max(m, d.muscle.sets[g] || 0); }, 0);
  }
  /* summary({ today, days:{datum:day()} }) → je Dimension letzte sieben Tage gegen die vier Wochen davor.
     state: 'unknown' (Luecken), 'no_history', 'usual', 'above_all' (hoeher als jede der vier Wochen), 'below_all' */
  function summary(input) {
    var i = input || {}, out = { version: VERSION, shadow: true, dims: {} };
    DIMS.forEach(function (k) {
      var wk = [0, 1, 2, 3, 4].map(function (w) { var s = 0, miss = 0, seen = 0; for (var d = 0; d < 7; d++) { var x = (i.days || {})[shift(i.today, -(w * 7 + d))]; if (!x) continue; seen++; var v = scalar(x, k); if (v == null) miss++; else s += v; } return { sum: r1(s), miss: miss, seen: seen }; });
      var old = wk.slice(1).filter(function (w) { return w.seen === 7 && !w.miss; }).map(function (w) { return w.sum; }), n = wk[0], st = n.miss || n.seen < 7 ? 'unknown' : old.length < 3 ? 'no_history' : n.sum > Math.max.apply(null, old) ? 'above_all' : n.sum < Math.min.apply(null, old) ? 'below_all' : 'usual';
      out.dims[k] = { last7: n.sum, missing: n.miss, weeks: wk.slice(1).map(function (w) { return w.miss ? null : w.sum; }), state: st };
    });
    return out;
  }
  function ranks(a) { var s = a.map(function (v, n) { return { v: v, n: n }; }).sort(function (x, y) { return x.v - y.v; }), r = []; for (var i = 0; i < s.length;) { var j = i; while (j + 1 < s.length && s[j + 1].v === s[i].v) j++; for (var k = i; k <= j; k++) r[s[k].n] = (i + j) / 2; i = j + 1; } return r; }
  function spearman(a, b) { var x = ranks(a), y = ranks(b), n = a.length, mx = (n - 1) / 2, sxy = 0, sx = 0, sy = 0; for (var i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - mx); sx += Math.pow(x[i] - mx, 2); sy += Math.pow(y[i] - mx, 2); } return sx && sy ? sxy / Math.sqrt(sx * sy) : null; }
  /* evaluate({ days, outcome:{datum:wert} }) — haengt der Wert eines Tages mit dem Befinden am FOLGETAG zusammen? Vergleichsmassstab ist die
     heutige Tageslast (subjective). Unter MIN_N Paaren gibt es keine Aussage. Ein Zusammenhang ist keine Ursache. */
  var MIN_N = 30;
  function evaluate(input) {
    var i = input || {}, out = {};
    DIMS.forEach(function (k) { var a = [], b = []; Object.keys(i.days || {}).sort().forEach(function (d) { var v = scalar(i.days[d], k), y = num((i.outcome || {})[shift(d, 1)]); if (v != null && y != null) { a.push(v); b.push(y); } }); out[k] = { n: a.length, rho: a.length >= MIN_N ? (function (r) { return r == null ? null : Math.round(r * 100) / 100; })(spearman(a, b)) : null }; });
    return { version: VERSION, minN: MIN_N, dims: out };
  }
  var api = { VERSION: VERSION, DIMS: DIMS, day: day, scalar: scalar, summary: summary, evaluate: evaluate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; O.loadDimensions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
