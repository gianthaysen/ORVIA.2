/* ============================================================
   ORVIA · engine/plan-journal — Protokoll automatischer Planaenderungen (v8-473, persoenlicher Testbetrieb)

   Haelt fest, WAS die App an der laufenden Woche geaendert hat und WORAUF sie sich stuetzte. Ein Eintrag entsteht nur,
   wenn sich Plan oder Urteil wirklich aendern — nicht bei jedem Bildaufbau.

     next(log, snap) → { log, added }   log: Array (neueste zuletzt), snap: { t, build, week, units:[{ date, id, plan, shown, km, why }], basis }
   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var MAX = 200;
  function _sig(s) { return JSON.stringify([s.week, s.units, s.basis && s.basis.why, s.basis && s.basis.lock, s.basis && s.basis.maxKm, s.day || null]); }
  function next(log, snap) {
    var L = Array.isArray(log) ? log : [], prev = null;
    if (!snap || !snap.week) return { log: L, added: false };
    for (var i = L.length - 1; i >= 0; i--) if (L[i].kind === snap.kind && L[i].week === snap.week) { prev = L[i]; break; }
    if (prev && _sig(prev) === _sig(snap)) return { log: L, added: false };
    var ch = [];
    if (snap.units) {
      var p = {}; ((prev && prev.units) || []).forEach(function (u) { p[u.date + u.id] = u; });
      snap.units.forEach(function (u) { var o = p[u.date + u.id]; if (o) { if (o.shown !== u.shown || o.km !== u.km) ch.push({ date: u.date, from: o.shown + (o.km != null ? ' ' + o.km + ' km' : ''), to: u.shown + (u.km != null ? ' ' + u.km + ' km' : ''), why: u.why || null }); delete p[u.date + u.id]; } else if (!prev && u.plan !== u.shown) ch.push({ date: u.date, from: u.plan, to: u.shown + (u.km != null ? ' ' + u.km + ' km' : ''), why: u.why || null }); });
      Object.keys(p).forEach(function (k) { ch.push({ date: p[k].date, from: p[k].shown, to: null, why: null }); });
    }
    var e = Object.assign({}, snap, { changes: ch }), out = L.concat([e]);
    return { log: out.length > MAX ? out.slice(out.length - MAX) : out, added: true };
  }
  var api = { VERSION: 'plan-journal@1', MAX: MAX, next: next };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.planJournal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
