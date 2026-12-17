/* ============================================================
   ORVIA · engine/plan-journal — Protokoll automatischer Planaenderungen (v8-473, persoenlicher Testbetrieb)

   Haelt fest, WAS die App an der laufenden Woche geaendert hat und WORAUF sie sich stuetzte. Ein Eintrag entsteht nur,
   wenn sich Plan oder Urteil wirklich aendern — nicht bei jedem Bildaufbau.

     next(log, snap) → { log, added }   log: Array (neueste zuletzt), snap: { t, build, week, units:[{ date, id, plan, shown, km, why }], basis }
   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var MAX = 400;
  function _sig(s) { return JSON.stringify([s.week, s.units, s.basis && s.basis.why, s.basis && s.basis.lock, s.basis && s.basis.maxKm, s.day || null]); }
  function next(log, snap) {
    var L = Array.isArray(log) ? log : [], prev = null;
    if (!snap || !snap.week) return { log: L, added: false };
    for (var i = L.length - 1; i >= 0; i--) if (L[i].kind === snap.kind && L[i].week === snap.week) { prev = L[i]; break; }
    if (prev && _sig(prev) === _sig(snap)) return { log: L, added: false };
    var ch = [];
    if (snap.units) {
      var p = {}; ((prev && prev.units) || []).forEach(function (u) { p[u.date + u.id] = u; });
      snap.units.forEach(function (u) { var o = p[u.date + u.id]; if (o) { if (o.shown !== u.shown || o.km !== u.km || (o.d !== undefined && (o.d || null) !== (u.d || null))) ch.push({ date: u.date, from: o.shown + (o.km != null ? ' ' + o.km + ' km' : ''), to: u.shown + (u.km != null ? ' ' + u.km + ' km' : ''), why: u.why || null }); delete p[u.date + u.id]; } else if (!prev && u.plan !== u.shown) ch.push({ date: u.date, from: u.plan, to: u.shown + (u.km != null ? ' ' + u.km + ' km' : ''), why: u.why || null }); });
      Object.keys(p).forEach(function (k) { ch.push({ date: p[k].date, from: p[k].shown, to: null, why: null }); });
    }
    var e = Object.assign({}, snap, { changes: ch }), out = L.concat([e]);
    return { log: out.length > MAX ? out.slice(out.length - MAX) : out, added: true };
  }
  /* outcomes({ today, sessions:[{ id, date, start, sport, min, km, paceSec, avgHr, rpe }], daily:{ ISO:{ feel, pain } }, log }) → je Einheit:
     beide Score-Fassungen VOR dem Training, Befinden, Anstrengung, Schmerz davor und die hoechste Meldung der zwei Tage danach.
     null heisst „nicht gemeldet", nie 0. complete: alles da und das 48-h-Fenster ist vorbei. */
  function _plus(iso, n) { return new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function outcomes(i) {
    var D = i.daily || {}, days = (i.log || []).filter(function (e) { return e && e.kind === 'day' && e.basis && e.basis.readiness != null; });
    var pain = function (k) { return D[k] && D[k].pain != null ? D[k].pain : null; };
    return (i.sessions || []).map(function (s) {
      var own = days.filter(function (e) { return e.week === s.date; }), before = own.filter(function (e) { return s.start && Date.parse(e.t) <= Date.parse(s.start); });
      var sc = before.length ? before[before.length - 1] : null, d1 = pain(_plus(s.date, 1)), d2 = pain(_plus(s.date, 2)), over = _plus(s.date, 2) <= i.today;
      var feel = D[s.date] && D[s.date].feel != null ? D[s.date].feel : null;
      return Object.assign({}, s, { scoreBefore: sc ? sc.basis.readiness : null, groupedBefore: sc ? sc.basis.grouped : null, feel: feel, feelFrom: feel != null ? D[s.date].feelFrom || null : null,
        pain0: pain(s.date), pain24: d1, pain48: d2, painMax48: d1 == null && d2 == null ? null : Math.max(d1 || 0, d2 || 0), window: over ? 'closed' : 'open',
        complete: over && sc != null && feel != null && s.rpe != null && d1 != null && d2 != null });
    });
  }
  var api = { VERSION: 'plan-journal@3', MAX: MAX, next: next, outcomes: outcomes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.planJournal = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
