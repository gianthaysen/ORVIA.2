/* ============================================================
   ORVIA · engine/session-dose (v8-482) — EINE Quelle fuer die Anstrengung einer geplanten Einheit

   BEFUND (Gian, 17.12.2026): „leicht“ stand nur im Titel einer Krafteinheit. Karte, Uebungsvorgaben und Dauer blieben unveraendert, die
   Anstrengung war fuer jede Krafteinheit fest 7–8. Getrennt gefuehrt werden jetzt:
     setRpe   Anstrengung EINES Satzes            rir       Wiederholungen in Reserve
     session  Anstrengung der GANZEN Einheit      volume    Anteil der Saetze
     legs     Belastung fuer die Beine            next      was am Folgetag geht
   Die Zahlen sind PRODUKTREGELN (Gians Vorgabe vom 17.12.2026 fuer „leicht“), keine individuell geprueften Grenzwerte.
   gym(it) / effort(it, kind) / ease(exercises)   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var RUN = { interval: '8–9', tempo: '7', easy: '3–4', long: '3–4', mob: '1–2' };
  function isEasyGym(it) { return !!it && it.t === 'Gym' && (it.dose === 'easy' || /leicht/i.test(String(it.l || ''))); }
  function isLeg(it) { return it && (it.kind === 'gym_leg' || /bein|ganzk|squat|leg|unterk|kniebeuge/i.test(String(it.l || ''))); }
  function gym(it) {
    return isEasyGym(it) ? { level: 'easy', setRpe: '5–6', rir: '4–5', session: '3–4', volume: 0.5, reps: '10–15', sets: '1–2', failure: false, legs: isLeg(it) ? 'low' : 'none' }
      : { level: 'normal', setRpe: '7–8', rir: '2–3', session: '6–7', volume: 1, reps: null, sets: null, failure: false, legs: isLeg(it) ? 'high' : 'none' };
  }
  /* Session-RPE je Einheit — fuer Karte, Vorgabe und Protokoll dieselbe Zahl. */
  function effort(it, kind) {
    if (!it || it.race) return null; if (kind === 'gym') return gym(it).session;
    if (kind === 'swim') return /techn/i.test(it.l || '') ? '3–4' : '4–5';
    if (kind === 'bike') return it.kind === 'bike_hard' || /interval/i.test(it.l || '') ? '8' : it.kind === 'bike_recovery' ? '2–3' : '3–4';
    return RUN[kind] || null;
  }
  /* Uebungsvorgaben einer leichten Einheit: halbe Saetze (mindestens einer), mindestens 4 in Reserve, kein Zielgewicht ueber dem bisherigen.
     Das Zielgewicht wird nicht umgerechnet (kein belegter Faktor), sondern weggelassen: die Reserve bestimmt die Last. */
  function ease(list) { return (list || []).map(function (e) { var o = Object.assign({}, e, { sets: Math.max(1, Math.ceil((e.sets || 1) / 2)), targetRir: Math.max(4, e.targetRir || 0), targetWeightKg: null }); return o; }); }
  /* Titel, Art, Dauer und Uebungen in Einklang bringen. raw: gespeicherter Plan, dort ist „· leicht“ ein Rest einer voruebergehenden Anpassung. */
  function align(it, raw) {
    if (!it || typeof it !== 'object') return it; var l = String(it.l || '');
    if (raw && it.t === 'Gym' && / · leicht$/.test(l)) { var o = Object.assign({}, it, { l: l.replace(/( · leicht)+$/, '') }); delete o.eased; delete o.dose; return o; }
    if (it.t === 'Laufen' && /^z2|dauerlauf|recovery/i.test(l) && (it.kind === 'interval' || it.kind === 'tempo' || it.kind === 'long')) return Object.assign({}, it, { kind: 'easy' });
    if (it.t === 'Rad' && /easy|z2|locker/i.test(l) && (it.kind === 'bike_hard' || /[×x]/.test(String(it.d || '')))) return Object.assign({}, it, { kind: 'bike', d: /[×x]/.test(String(it.d || '')) ? '45 min' : it.d });
    if (!raw && isEasyGym(it) && it.dose !== 'easy') {
      var m = /(\d+)\s*min/.exec(String(it.d || '')), p = { dose: 'easy' }; if (m) p.d = Math.max(15, Math.round(+m[1] * 2 / 3 / 5) * 5) + ' min';
      if (Array.isArray(it.plannedExercises) && it.plannedExercises.length) p.plannedExercises = ease(it.plannedExercises); return Object.assign({}, it, p);
    }
    return it;
  }
  function alignPlan(plan, raw) { if (!Array.isArray(plan)) return plan; var hit = false, out = plan.map(function (d) { return Array.isArray(d) ? d.map(function (it) { var n = align(it, raw); if (n !== it) hit = true; return n; }) : d; }); return hit ? out : plan; }
  var api = { VERSION: 'session-dose@1', gym: gym, effort: effort, ease: ease, align: align, alignPlan: alignPlan, isEasyGym: isEasyGym };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.sessionDose = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
