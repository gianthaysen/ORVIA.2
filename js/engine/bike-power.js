/* ============================================================
   ORVIA · engine/bike-power (v8-482) — Radeinheit in Abschnitte mit Dauer, % FTP, Watt und Trittfrequenz

   plan({ minutes, kind, reps, repMin, ftp }) → { total, steps:[{ k, min, lo, hi, loW, hiW, rpe, cad, ramp }], watts } | null
     kind   'recovery' | 'easy' | 'long' | 'hard'
     VERTRAG  Summe der Abschnitte = Dauer der Einheit. Ohne FTP gibt es KEINE Watt (loW/hiW null), nur % FTP-freie Steuerung ueber Anstrengung.
   Bereiche liegen in den Coggan-Zonen aus performance-zones (Grundlage 56–75 %, Schwelle 91–105 %). Auf- und Abwaermen, Dauer und Trittfrequenz
   sind PRODUKTREGELN. REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var P = { recovery: [45, 55, '2–3', '85–95'], easy: [60, 70, '3–4', '80–95'], long: [58, 68, '3–4', '80–95'] };
  function st(k, min, lo, hi, rpe, cad, ramp, reps) { return { k: k, min: min, lo: lo, hi: hi, rpe: rpe, cad: cad || null, ramp: !!ramp, reps: reps || 1 }; }
  function rep(m) { return m >= 12 ? [88, 94, '7'] : m >= 8 ? [95, 100, '8'] : m >= 5 ? [100, 106, '8–9'] : [106, 115, '9']; }
  function plan(i) {
    i = i || {}; var T = Math.round(+i.minutes || 0), s;
    if (i.kind === 'hard') {
      var n = +i.reps, m = +i.repMin; if (!(n > 0 && m > 0)) return null; var w = rep(m);
      s = [st('warm', 10, 45, 65, '2–3', '85–95', 1), st('build', 5, 65, 80, '4–5', '85–95', 1)]; s.push(Object.assign(st('rep', m, w[0], w[1], w[2], '85–100', 0, n), { rest: n > 1 ? st('rest', m, 50, 60, '2–3', '85–95') : null })); s.push(st('cool', 10, 55, 40, '2', null, 1));
    } else {
      var p = P[i.kind] || P.easy; if (!(T > 0)) return null;
      if (T < 25) s = [st('main', T, p[0], p[1], p[2], p[3])];
      else { var a = T >= 90 ? 10 : 5, b = i.kind === 'recovery' ? 0 : 5; s = [st('warm', a, 45, 55, '2', '85–95', 1)]; if (b) s.push(st('build', b, 55, p[0], '3', '85–95', 1)); s.push(st('main', T - a - b - 5, p[0], p[1], p[2], p[3])); s.push(st('cool', 5, 50, 40, '1–2', null, 1)); }
    }
    var f = +i.ftp > 0 ? +i.ftp : null, W = function (x) { if (!x) return x; x.aimW = f ? Math.round(f * (x.lo + x.hi) / 200) : null; x.loW = f ? Math.round(f * x.lo / 100) : null; x.hiW = f ? Math.round(f * x.hi / 100) : null; if (x.rest) W(x.rest); return x; };
    s.forEach(W); return { total: flat({ steps: s }).reduce(function (n, x) { return n + x.min; }, 0), steps: s, watts: !!f, ftp: f };
  }
  /* In Fahrreihenfolge, Wiederholungen ausgeschrieben. */
  function flat(p) { var o = []; p.steps.forEach(function (x) { for (var r = 0; r < x.reps; r++) { o.push(x); if (x.rest && r < x.reps - 1) o.push(x.rest); } }); return o; }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[<>&"']/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]; }); }, fr = function (p) { return String(Math.round(p * 100) / 10000); };   /* 97,5 % muss 0.975 bleiben, zwei Stellen rundeten auf 0.97 */
  /* Zwift-Datei. Die Leistung steht relativ zur FTP: Zwift rechnet mit der DORT hinterlegten FTP. */
  function zwo(p, name, text) {
    var L = p.steps.map(function (x) {
      var d = x.min * 60;
      if (x.reps > 1) return '    <IntervalsT Repeat="' + (x.reps - 1) + '" OnDuration="' + d + '" OffDuration="' + x.rest.min * 60 + '" OnPower="' + fr((x.lo + x.hi) / 2) + '" OffPower="' + fr((x.rest.lo + x.rest.hi) / 2) + '"/>\n    <SteadyState Duration="' + d + '" Power="' + fr((x.lo + x.hi) / 2) + '"/>';   /* Zwift haengt an jede Wiederholung eine Pause: die letzte steht deshalb einzeln */
      if (x.k === 'cool') return '    <Cooldown Duration="' + d + '" PowerLow="' + fr(x.lo) + '" PowerHigh="' + fr(x.hi) + '"/>';
      if (x.k === 'warm') return '    <Warmup Duration="' + d + '" PowerLow="' + fr(x.lo) + '" PowerHigh="' + fr(x.hi) + '"/>';
      if (x.ramp) return '    <Ramp Duration="' + d + '" PowerLow="' + fr(x.lo) + '" PowerHigh="' + fr(x.hi) + '"/>';
      return '    <SteadyState Duration="' + d + '" Power="' + fr((x.lo + x.hi) / 2) + '"/>'; });
    return '<?xml version="1.0" encoding="UTF-8"?>\n<workout_file>\n  <author>ORVIA</author>\n  <name>' + esc(name) + '</name>\n  <description>' + esc(text) + '</description>\n  <sportType>bike</sportType>\n  <tags/>\n  <workout>\n' + L.join('\n') + '\n  </workout>\n</workout_file>\n';
  }
  function wkg(w, kg) { return w > 0 && kg > 0 ? Math.round(w / kg * 100) / 100 : null; }
  var api = { VERSION: 'bike-power@2', plan: plan, flat: flat, zwo: zwo, wkg: wkg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.bikePower = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
