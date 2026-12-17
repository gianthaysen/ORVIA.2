/* ============================================================
   ORVIA · engine/race-recovery (v8-480) — wie lange nach einem Wettkampf nichts Hartes und weniger Umfang

   Vorher galt fuer jedes Rennen dasselbe: zwei Wochen, ob 5 km oder Marathon. Jetzt zaehlen Dauer, Anstrengung und Vorbereitung.
   plan({ km, minutes, avgHr, hrMax, rpe, longKm }) → { quietDays, weeks:[Anteil am frueheren Umfang je Woche], effort, why:[…] }
     Dauer (Minuten, sonst aus der Distanz)   bis 35: 4 Tage · bis 70: 7 · bis 105: 10 · bis 180: 14 · bis 330: 21 · darueber 28
     locker gelaufen (Puls unter 80 % HFmax und RPE hoechstens 6)   × 0,6
     laengster Lauf davor unter 60 % der Renndistanz (ab 15 km)      × 1,25, hoechstens 28
   Beschwerden, schlechte Rueckmeldung, Krankheit und Muedigkeit verlaengern die Pause ueber intensity-gate, unabhaengig hiervon.
   PRODUKTREGELN, keine Messgroessen. REIN: kein DOM, keine Uhr.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var STEPS = [[35, 4], [70, 7], [105, 10], [180, 14], [330, 21], [Infinity, 28]];
  function plan(r) {
    r = r || {}; var km = r.km > 0 ? r.km : null, min = r.minutes > 0 ? r.minutes : km ? km * 6 : null, why = []; if (!min) return null;
    var q = STEPS.filter(function (s) { return min <= s[0]; })[0][1]; why.push('duration');
    var share = r.avgHr > 60 && r.hrMax > 100 ? r.avgHr / r.hrMax : null, easy = (share != null && share < 0.8 && !(r.rpe > 6)) || (share == null && r.rpe > 0 && r.rpe <= 4);
    if (easy) { q *= 0.6; why.push('easy'); }
    if (km >= 15 && r.longKm >= 0 && r.longKm < km * 0.6) { q *= 1.25; why.push('underprepared'); }
    q = Math.min(28, Math.max(3, Math.round(q)));
    var w = q >= 21 ? [0.4, 0.6, 0.8, q > 24 ? 0.9 : 1] : q >= 14 ? [0.5, 0.75, q > 16 ? 0.9 : 1, 1] : q >= 10 ? [0.6, 0.85, 1, 1] : q >= 6 ? [0.75, 1, 1, 1] : [0.9, 1, 1, 1];
    return { quietDays: q, weeks: w, effort: easy ? 'easy' : 'full', why: why };
  }
  var api = { VERSION: 'race-recovery@1', plan: plan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.raceRecovery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
