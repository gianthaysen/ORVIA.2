/* ============================================================
   ORVIA · engine/time-fit (v8-482) — die Woche in die verfuegbare Zeit je Tag einpassen

   BEFUND (Gian, 17.12.2026): Die Zeit je Wochentag steht im Profil, wurde aber nur zusammen mit Wunschtagen geprueft und nur gemeldet.

   fit(days, { limit:[7], kind(it), minutes(it), shorten(it, min), lock:{i:1}, off:{i:1}, cap:[7], phase, worse(a, b) }) → { days, notes }
     limit 0/null = unbekannt, dann wird NICHTS angepasst. minutes null = Dauer unbekannt, die Einheit bleibt und wird gemeldet.
     worse(vorher, nachher) true = die Lage verletzt eine Belastungsregel haeufiger; dann wird nicht dorthin verschoben.

   REIHENFOLGE (Produktregel, keine Studienzahl)
     1 Nebeneinheit kuerzen bis zum Mindestumfang   2 Nebeneinheit auf einen Tag mit Zeit verschieben   3 Nebeneinheit streichen
     4 Schluesseleinheit verschieben, wenn sie sonst mehr als ein Viertel verliert   5 Schluesseleinheit kuerzen   6 lockere Ersatzeinheit
   Rennen bleiben unberuehrt. Ausgefallenes wird nicht nachgeholt. Vergangenes und Erledigtes (lock) bleibt.
   Aufwaermen ist im Mindestumfang enthalten: gekuerzt wird der Hauptteil, weil sich der Ablauf immer aus dem neuen Umfang ergibt.
   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  /*            Rang  Mindestminuten */
  var K = { race: [100, 999], long: [90, 60], hard: [80, 35], bike_hard: [60, 45], easy: [50, 20], swim: [45, 20], gym_leg: [40, 25], gym: [35, 20], bike: [30, 30], mob: [10, 10], other: [20, 15] };
  function rank(k, phase) { var r = (K[k] || K.other)[0]; return /^gym/.test(k) && (phase === 'taper' || phase === 'recovery') ? 15 : r; }
  function key(k) { return k === 'race' || k === 'long' || k === 'hard'; }
  function fit(days, o) {
    var w = days.map(function (d) { return (d || []).slice(); }), notes = [], src = [], min = function (it) { var m = o.minutes(it); return m > 0 ? m : 0; }, tot = function (i) { return w[i].reduce(function (s, it) { return s + min(it); }, 0); };
    var say = function (i, it, how, from, to, x) { notes.push(Object.assign({ day: i, id: it.id, label: it.l, sport: it.t, how: how, from: from, to: to, limit: o.limit[i] }, x)); };
    var put = function (i, it, n, how, x) { var f = min(it), s = o.shorten(it, n); s.fit = Object.assign({ how: how, from: f, to: min(s), limit: o.limit[i] }, x); w[i][w[i].indexOf(it)] = s; return s; };
    function move(i, it) {
      var best = null; for (var j = 0; j < 7; j++) {
        if (j === i || (o.lock && o.lock[j]) || (o.off && o.off[j]) || (o.cap && w[j].length >= o.cap[j]) || w[j].some(function (x) { return x.t === it.t || o.kind(x) === 'race'; })) continue;
        if (o.limit[j] > 0 && tot(j) + min(it) > o.limit[j]) continue;
        var n = w.map(function (d) { return d.slice(); }); n[i].splice(n[i].indexOf(it), 1); n[j].push(it); if (o.worse && o.worse(w, n)) continue;
        var s = w[j].length * 10 + Math.abs(j - i); if (!best || s < best.s) best = { s: s, j: j };
      }
      if (!best) return false; w[i].splice(w[i].indexOf(it), 1); var m = Object.assign({}, it, { fit: { how: 'moved', from: min(it), to: min(it), day: i, limit: o.limit[i] } }); w[best.j].push(m); say(i, it, 'moved', min(it), min(it), { to_day: best.j }); return true;
    }
    for (var i = 0; i < 7; i++) {
      if (!(o.limit[i] > 0) || (o.lock && o.lock[i]) || !w[i].length) continue; var L = o.limit[i], guard = 0;
      w[i].forEach(function (it) { if (o.minutes(it) == null && o.kind(it) !== 'race') say(i, it, 'unknown', null, null); });
      var side = function () { return w[i].filter(function (it) { return !key(o.kind(it)) && min(it) > 0; }).sort(function (a, b) { return rank(o.kind(a), o.phase) - rank(o.kind(b), o.phase); }); };
      var main = function () { return w[i].filter(function (it) { var k = o.kind(it); return key(k) && k !== 'race' && min(it) > 0; })[0]; };
      /* 1 kuerzen */
      var S = side(), need = tot(i) - L; if (need <= 0) continue;
      var room = S.reduce(function (n, it) { return n + Math.max(0, min(it) - K[o.kind(it)][1]); }, 0);
      if (room >= need) { S.forEach(function (it) { if (need <= 0) return; var m = min(it), c = Math.min(need, m - K[o.kind(it)][1]); if (c <= 0) return; var s = put(i, it, m - c, 'short'); need -= m - min(s); say(i, it, 'short', m, min(s)); }); if (tot(i) <= L) continue; }
      /* 2, 3 verschieben oder streichen, niedrigster Rang zuerst; die letzte Einheit des Tages wird nicht gestrichen */
      while (tot(i) > L && guard++ < 6) {
        S = side(); if (!S.length || w[i].length < 2) break; var x = S[0]; if (move(i, x)) continue; var rest = tot(i) - min(x), fl = K[o.kind(x)][1];
        if (L - rest >= fl) { var m0 = min(x), s0 = put(i, x, L - rest, 'short'); say(i, x, 'short', m0, min(s0)); break; }
        w[i].splice(w[i].indexOf(x), 1); say(i, x, 'dropped', min(x), 0);
      }
      /* 4, 5, 6 letzte oder Schluesseleinheit */
for (guard = 0; tot(i) > L && guard < 4; guard++) {
      var it = main() || side()[0]; if (!it) { say(i, w[i][0], 'race', tot(i), tot(i)); break; }
      var free = L - (tot(i) - min(it)), full = min(it), fk = K[o.kind(it)][1], lost = free < full * 0.75;
      if ((free < fk || (lost && key(o.kind(it)))) && move(i, it)) continue;   /* eine Nebeneinheit bleibt gekuerzt, damit der Tag nicht leer wird */
      if (free >= fk) { var s1 = put(i, it, free, 'short', { key: key(o.kind(it)) }); say(i, it, 'short', full, min(s1), { key: key(o.kind(it)) }); continue; }
      if (free < 10) { w[i].splice(w[i].indexOf(it), 1); say(i, it, 'dropped', full, 0, { key: key(o.kind(it)) }); continue; }
      var alt = it.t === 'Laufen' && free >= 20 ? o.shorten(Object.assign({}, it, { l: o.easyLabel || 'Z2 Dauerlauf', d: 'ez', kind: 'easy' }), free) : Object.assign({}, it, { t: 'Mobilität', l: 'Mobility', d: Math.min(20, Math.floor(free / 5) * 5) + ' min', kind: 'mob', plannedExercises: undefined });
      alt.fit = { how: 'alt', from: full, to: o.minutes(alt), limit: L, insteadOf: it.l }; w[i][w[i].indexOf(it)] = alt; say(i, it, 'alt', full, o.minutes(alt), { alt: alt.l, key: key(o.kind(it)) });
      }
    }
    return { days: w, notes: notes };
  }
  /* Kraft: erst hintere Uebungen auf zwei Saetze, dann hintere Uebungen streichen. Die ersten zwei bleiben. est(list) liefert Minuten. */
  function trimGym(list, target, est) {
    var l = (list || []).map(function (e) { return Object.assign({}, e); }), i; if (!l.length || !(est(l) > target)) return l;
    for (i = l.length - 1; i >= 0 && est(l) > target; i--) while (l[i].sets > 2 && est(l) > target) l[i].sets--;
    while (l.length > 2 && est(l) > target) l.pop(); return l;
  }
  var api = { VERSION: 'time-fit@1', fit: fit, trimGym: trimGym, RANK: K, mindest: function (k) { return (K[k] || K.other)[1]; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.timeFit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
