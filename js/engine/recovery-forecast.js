/* ============================================================
   ORVIA · engine/recovery-forecast (v8-487) — Wie fuehle ich mich morgen? Vier Verfahren im Vergleich, SCHATTENBETRIEB
     median     Median der letzten 28 Tage (Massstab)          gestern    derselbe Wert wie heute
     faust      Median, minus 1 nach harter, langer oder Bein-Einheit [HEURISTIK]
     modell     lineare Regression mit Daempfung (Ridge) auf standardisierte Werte des Vortags, gelernt NUR aus der Zeit davor, je Woche neu
   Das Modell zaehlt nur, wenn es die EINFACHEN Verfahren schlaegt: Vergleich in Wochenbloecken (evidence-core.compare). Unter 60 Tagen keine Aussage.
   Merkmale: heutiges Befinden, sRPE, harte Minuten, Laufkilometer, Beinsaetze, Schlaf, HRV. Fehlendes wird mit dem eigenen Mittel gefuellt und gezaehlt, nie als 0.
   sRPE enthaelt die Minuten bereits: die Merkmale ueberlappen. Deshalb werden die Gewichte NICHT als Ursachen angezeigt. PUR.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'recovery-forecast@1', X = ['feel', 'srpe', 'hardMin', 'runKm', 'legSets', 'sleep', 'hrv'], MIN = 60, LAMBDA = 20, C = function () { return O.evidenceCore; };
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, cut = function (v) { return Math.max(1, Math.min(10, v)); };
  function solve(A, b) { var n = b.length, i, j, k, f; for (i = 0; i < n; i++) { for (k = i, j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[k][i])) k = j; var t = A[i]; A[i] = A[k]; A[k] = t; t = b[i]; b[i] = b[k]; b[k] = t; for (j = i + 1; j < n; j++) { f = A[j][i] / A[i][i]; for (k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; } } for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k]; b[i] /= A[i][i]; } return b; }
  /* Paare (Tag → Folgetag) bis einschliesslich Folgetag <= upTo */
  function pairs(rows, upTo) { return Object.keys(rows).sort().filter(function (d) { return C().shift(d, 1) <= upTo; }).map(function (d) { var n = rows[C().shift(d, 1)]; return { d: d, r: rows[d], y: n ? num(n.feel) : null }; }).filter(function (p) { return p.y != null; }); }
  function fit(ps) {
    if (ps.length < MIN) return null; var mu = {}, sd = {}; X.forEach(function (x) { var v = ps.map(function (p) { return num(p.r[x]); }).filter(function (q) { return q != null; }), m = v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : 0; mu[x] = m; sd[x] = v.length > 10 ? Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / v.length) : 0; });
    var use = X.filter(function (x) { return sd[x] > 1e-9; }), my = ps.reduce(function (a, p) { return a + p.y; }, 0) / ps.length, k = use.length, A = use.map(function () { return new Array(k).fill(0); }), b = new Array(k).fill(0), z = function (r) { return use.map(function (x) { var v = num(r[x]); return v == null ? 0 : (v - mu[x]) / sd[x]; }); };
    ps.forEach(function (p) { var q = z(p.r); for (var i = 0; i < k; i++) { b[i] += q[i] * (p.y - my); for (var j = 0; j < k; j++) A[i][j] += q[i] * q[j]; } }); for (var i = 0; i < k; i++) A[i][i] += LAMBDA; var w = k ? solve(A, b) : []; return { n: ps.length, f: function (r) { var q = z(r); return cut(my + q.reduce(function (a, v, i) { return a + v * w[i]; }, 0)); } };
  }
  function simple(rows, day) { var l = []; for (var i = 0; i < 28; i++) { var r = rows[C().shift(day, -i)]; if (r && num(r.feel) != null) l.push(r.feel); } var m = l.length ? C().median(l) : null, t = rows[day] || {}, load = (t.hardMin >= 5) || (t.legSets > 0) || (t.long === true); return { median: m, gestern: num(t.feel), faust: m == null ? null : cut(m - (load ? 1 : 0)) }; }
  /* Vorhersage fuer den Folgetag von day */
  function predict(rows, day) { var s = simple(rows, day), m = rows[day] ? fit(pairs(rows, day)) : null; s.modell = m ? Math.round(m.f(rows[day]) * 100) / 100 : null; s.n = m ? m.n : 0; return s; }
  /* Rueckrechnung: jeder Tag nur mit dem, was bis dahin bekannt war */
  function walk(rows) {
    var ks = Object.keys(rows).sort(), out = [], m = null, at = null; ks.forEach(function (d) { var n = rows[C().shift(d, 1)]; if (!n || num(n.feel) == null) return; if (!at || C().diff(at, d) >= 7) { m = fit(pairs(rows, d)); at = d; } var s = simple(rows, d), r = { day: C().shift(d, 1), act: n.feel, m: {} }; ['median', 'gestern', 'faust'].forEach(function (k) { if (s[k] != null) r.m[k] = { mid: s[k] }; }); if (m) r.m.modell = { mid: m.f(rows[d]) }; if (r.m.median) out.push(r); });
    var both = out.filter(function (r) { return r.m.modell && r.m.gestern; }), res = { days: out.length, compared: both.length, mae: {} }; ['median', 'gestern', 'faust', 'modell'].forEach(function (k) { var x = C().metrics(both.map(function (r) { return { act: r.act, pred: r.m[k].mid }; })); res.mae[k] = x.n ? x.mae : null; }); var best = ['median', 'gestern', 'faust'].sort(function (a, b) { return (res.mae[a] == null ? 9 : res.mae[a]) - (res.mae[b] == null ? 9 : res.mae[b]); })[0]; res.best = best; res.verdict = C().compare(both, best, 'modell', false, 7); return res;
  }
  /* Wie lange bis zum ueblichen Befinden? Tage nach harten, langen oder Bein-Einheiten, bis der Median der 28 Tage DAVOR wieder erreicht ist (hoechstens 5). */
  function daysToUsual(rows, kind) { var l = []; Object.keys(rows).sort().forEach(function (d) { var t = rows[d]; if (!(kind === 'hard' ? t.hardMin >= 5 : kind === 'legs' ? t.legSets > 0 : t.long === true)) return; var m = simple(rows, C().shift(d, -1)).median; if (m == null) return; for (var k = 1; k <= 5; k++) { var r = rows[C().shift(d, k)]; if (!r || num(r.feel) == null) return; if (r.feel >= m) { l.push(k); return; } } l.push(6); }); return { n: l.length, median: l.length >= 6 ? C().median(l) : null, censored: l.filter(function (v) { return v === 6; }).length }; }
  var api = { VERSION: VERSION, FEATURES: X, MIN: MIN, predict: predict, walk: walk, daysToUsual: daysToUsual }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.recoveryForecast = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
