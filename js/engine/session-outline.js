/* ============================================================
   ORVIA · engine/session-outline (v8-475) — Ablauf einer geplanten Einheit aus ihrem Umfang

   BEFUND (Gian, 17.12.2026): „900 m Schwimmen" zeigte 4 × 25 m ein und 2 × 25 m aus, das Rad 40 min
   einen festen Text. Der Ablauf passte nie zum Umfang.

   outline({ sport, kind, label, text, km, parts }) → { total, unit, steps:[{ k, n, u, reps }] } | null
     VERTRAG: Die Summe der Schritte IST der Umfang. Laesst er sich nicht lesen („2–3 h", „Pendeln"),
     kommt null — dann zeigt die Oberflaeche nur den Umfang, keinen erfundenen Ablauf.
   k ist ein Schluessel fuer den Text (locales: ui.so_<k>). REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  function step(k, n, u, reps) { return { k: k, n: n, u: u, reps: reps || 1 }; }
  function sum(s) { return Math.round(s.reduce(function (a, x) { return a + x.n * x.reps; }, 0) * 10) / 10; }
  function minutes(t) { var s = String(t || ''); if (/\d\s*[–-]\s*\d+\s*(h|min)/.test(s) || /[×x]/.test(s)) return null; var m = /(\d+)\s*min/.exec(s); return m ? +m[1] : null; }
  function meters(t) { var m = /(\d{3,5})\s*m\b/.exec(String(t || '').replace(/(\d)\.(\d{3})/g, '$1$2')); return m ? +m[1] : null; }

  function swim(M, tech) {
    if (!(M >= 200)) return null;
    M = Math.round(M / 50) * 50;
    var warm = Math.max(50, Math.round(M * 0.2 / 50) * 50), cool = Math.max(50, Math.round(M * 0.1 / 50) * 50), rest = M - warm - cool, s = [], t = 0;
    if (tech) { var n = Math.max(2, Math.floor(rest * 0.5 / 50)); t = n * 50; s.push(step('swim_tech', 50, 'm', n)); }
    var main = rest - t, len = !tech && main >= 800 ? 200 : 100, r = Math.floor(main / len);
    if (r > 0) s.push(step('swim_main', len, 'm', r));
    warm += main - r * len;
    return [step('swim_warm', warm, 'm')].concat(s, [step('swim_cool', cool, 'm')]);
  }
  function timed(T, warmK, mainK, coolK) {
    if (!(T > 0)) return null;
    if (T < 25) return [step(mainK, T, 'min')];
    var w = T >= 60 ? 10 : 5; return [step(warmK, w, 'min'), step(mainK, T - w - 5, 'min'), step(coolK, 5, 'min')];
  }
  function run(kind, km, p) {
    if (!(km > 0)) return null;
    if (kind === 'interval' && p && p.reps) return [step('run_warm', p.warmKm, 'km'), step('run_rep', 0.8, 'km', p.reps), step('run_jog', 0.4, 'km', p.reps - 1), step('run_cool', p.coolKm, 'km')];
    if (kind === 'tempo' && p && p.mainKm) return [step('run_warm', p.warmKm, 'km'), step('run_tempo', p.mainKm, 'km'), step('run_cool', p.coolKm, 'km')];
    return [step('run_easy', km, 'km')];
  }
  function outline(i) {
    i = i || {}; var s = null, d = String(i.text || '');
    if (i.sport === 'swimming') s = swim(meters(d), /techn/i.test(i.label || ''));
    else if (i.sport === 'cycling') { var iv = /(\d+)\s*[×x]\s*(\d+)\s*min/.exec(d); s = iv ? [step('bike_warm', 15, 'min'), step('bike_rep', +iv[2], 'min', +iv[1]), step('bike_easy', +iv[2], 'min', +iv[1] - 1), step('bike_cool', 10, 'min')] : timed(minutes(d), 'bike_warm', 'bike_main', 'bike_cool'); }
    else if (i.sport === 'gym') s = timed(minutes(d), 'gym_warm', 'gym_main', 'gym_cool');
    else if (i.sport === 'mobility') { var m = minutes(d); s = m ? [step('mob', m, 'min')] : null; }
    else if (i.sport === 'running') s = run(i.kind, i.km, i.parts);
    if (!s) return null;
    s = s.filter(function (x) { return x.n > 0 && x.reps > 0; });
    return { total: sum(s), unit: s[0].u, steps: s };
  }
  var api = { VERSION: 'session-outline@1', outline: outline };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.sessionOutline = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
