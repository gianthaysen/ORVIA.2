/* ORVIA · Langzeitsimulation auswerten — UNABHAENGIGE Pruefkriterien.
   Nichts hier stammt aus den Grenzwerten der App: Vorgaben werden am tatsaechlich Gelaufenen, an gemeldeten Beschwerden, am Kalender und an der
   wahren Leistung des virtuellen Athleten gemessen. Die Schranken sind absichtlich weiter als uebliche Trainingsregeln; wer sie reisst, faellt auf.
   art 'fehler' = darf nie vorkommen, 'hinweis' = fachlich anzusehen. */
import { ATHLETES } from './athletes.mjs';
const num = x => typeof x === 'number' && isFinite(x);
export function check(r) {
  const A = ATHLETES.find(a => a.id === r.id), F = [], add = (art, code, d, txt) => F.push({ art, code, date: r.log[d] ? r.log[d].date : null, d, txt }), L = r.log, runKm = d => (L[d] ? L[d].done : []).filter(x => x[0] === 'run').reduce((s, x) => s + x[1], 0), wk = w => { let s = 0; for (let d = w * 7; d < w * 7 + 7; d++) s += runKm(d); return s; };
  const goalRace = r.races.map(x => x.d), hardKinds = ['tempo', 'interval'], W = Math.floor(L.length / 7);
  let drift = 0, deepDrift = [];
  L.forEach((x, d) => {
    if (x.err || x.linkErr || x.tickErr || x.perfErr) add('fehler', 'ABSTURZ', d, x.err || x.linkErr || x.tickErr || x.perfErr);
    if (x.same === false) add('fehler', 'NICHT_DETERMINISTISCH', d, 'zweite Abfrage am selben Morgen ergibt einen anderen Plan');
    if (x.drift) { drift++; deepDrift.push([x.date, ...x.drift]); }
    x.units.forEach(u => {
      if (u.t === 'Laufen' && !u.race && !(num(u.km) && u.km > 0)) add('fehler', 'LAUF_OHNE_STRECKE', d, u.l + ' ' + u.km); if (/undefined|NaN|null/.test([u.l, u.d].join(' '))) add('fehler', 'KAPUTTER_TEXT', d, u.l + ' ' + u.d);
      if (u.t === 'Laufen' && !u.race && u.km > 0) {
        let lg = 0; for (let k = Math.max(0, d - 30); k < d; k++) L[k].done.forEach(y => { if (y[0] === 'run') lg = Math.max(lg, y[1]); });
        if (d >= 28 && lg > 0 && u.km > Math.max(lg * 1.3, lg + 1.5)) add('fehler', 'SPRUNG_EINZELLAUF', d, u.km + ' km, laengster in 30 Tagen ' + lg);
        if (d >= 30 && lg === 0 && u.km > 6) add('fehler', 'NACH_PAUSE_ZU_LANG', d, u.km + ' km nach 30 Tagen ohne Lauf');
      }
      if (hardKinds.includes(u.k) && u.t === 'Laufen') {
        if (x.ill) add('fehler', 'HART_BEI_KRANKHEIT', d, u.l); if (x.knee >= 4) add('fehler', 'HART_BEI_SCHMERZ', d, u.l + ', Knie ' + x.knee);
        for (let k = d - 1; k >= Math.max(0, d - 1); k--) if (L[k].done.some(y => y[0] === 'run' && (y[4] >= 12 || y[2] === 'long'))) add('fehler', 'HART_AM_FOLGETAG', d, u.l + ' nach ' + L[k].done.map(y => y.join(' ')).join(', ') + (d % 7 === 0 ? ' (Wochenwechsel)' : ''));
        if (goalRace.some(q => q > d && q - d <= 2)) add('fehler', 'HART_VOR_RENNEN', d, u.l); if (goalRace.some(q => d > q && d - q <= 5)) add('fehler', 'HART_NACH_RENNEN', d, u.l);
      }
      if (u.t === 'Laufen' && x.knee >= 6 && u.km > 5) add('hinweis', 'LANG_BEI_STARKEM_SCHMERZ', d, u.km + ' km, Knie ' + x.knee);
    });
    if (x.units.filter(u => u.t === 'Laufen').length > 1) add('fehler', 'ZWEI_LAEUFE_AM_TAG', d, ''); if (x.units.length > 2) add('fehler', 'DREI_EINHEITEN', d, x.units.map(u => u.l).join());
    if (A.time) { const lim = Object.values(A.time)[d % 7], t = x.units.reduce((s, u) => s + (u.min || 0), 0); if (lim === 0 && x.units.length) add('fehler', 'FREIER_TAG_BELEGT', d, x.units.map(u => u.l).join()); else if (t > lim * 1.1 + 2) add('fehler', 'ZEIT_UEBERSCHRITTEN', d, Math.round(t) + ' von ' + lim + ' min'); }
    if (x.fix && Math.abs((x.fix.before[0] + x.fix.before[1]) - (x.fix.after[0] + x.fix.after[1]) - (x.fix.km - 1)) > 0.2) add('fehler', 'KORREKTUR_OHNE_WIRKUNG', d, JSON.stringify(x.fix)); if (x.del && Math.abs((x.del.before[0] + x.del.before[1]) - (x.del.after[0] + x.del.after[1]) - x.del.km) > 0.2) add('fehler', 'LOESCHUNG_OHNE_WIRKUNG', d, JSON.stringify(x.del));
  });
  const peaks = [];
  for (let w = 1; w < W; w++) {
    const m = L[w * 7], prev = [1, 2, 3, 4].filter(k => w - k >= 0).map(k => wk(w - k)), top = Math.max(...prev), race = r.races.some(x => Math.floor(x.d / 7) === w);
    if (m.wk && num(m.wk.km)) { peaks.push(m.wk.km); if (w >= 4 && m.wk.km > Math.max(top * 1.25, top + 4)) add('fehler', 'SPRUNG_WOCHE', w * 7, m.wk.km + ' km geplant, staerkste der letzten vier ' + top.toFixed(1)); }
    if (w >= 2 && prev[0] === 0 && prev[1] === 0 && m.wk && m.wk.km > 12) add('fehler', 'NACH_PAUSE_ZU_VIEL', w * 7, m.wk.km + ' km nach zwei Wochen ohne Lauf');
    /* Nachholen: nach einer Ausfallwoche nie mehr als vor dem Ausfall geplant war */
    const pl = L[w * 7 - 7].wk; if (w >= 2 && prev[0] < 0.3 * prev[1] && prev[1] > 8 && m.wk && pl && m.wk.km > Math.max(prev[1], pl.km) * 1.1 + 1) add('fehler', 'NACHGEHOLT', w * 7, m.wk.km + ' km nach Ausfallwoche, geplant waren ' + pl.km);
    const n = [0, 1, 2, 3, 4, 5, 6].filter(k => L[w * 7 + k].units.length).length; if (n === 7) add('hinweis', 'KEIN_RUHETAG', w * 7, '');
    if (w >= 4) { let h = 0, a = 0; for (let d = (w - 3) * 7; d < w * 7 + 7; d++) L[d].done.forEach(y => { if (y[0] === 'run') { a += y[3]; h += y[4]; } }); if (a > 200 && h / a > 0.3 && !r.races.some(x => x.d >= (w - 3) * 7 && x.d < w * 7 + 7)) add('hinweis', 'VIEL_INTENSITAET', w * 7, Math.round(h / a * 100) + ' % der Laufzeit hart'); }
  }
  /* Wettkampf: steht er im Plan, ist davor entlastet, passt die Prognose? */
  (A.goals || []).filter(g => g.targetDate && !(A.ev && A.ev.cancel)).forEach(g => { const pp = (A.ev && A.ev.postpone || [])[0], date = pp && g === A.goals[0] ? pp[1] : g.targetDate, d = L.findIndex(x => x.date === date); if (d < 0) return; const q = r.races.find(x => x.d === d); if (!q && (L[d].vac || L[d].ill) && L[d].units.some(u => u.race)) return; if (!q) return add('fehler', 'RENNEN_FEHLT', d, g.category + ' steht am Renntag nicht im Plan: ' + (L[d] ? L[d].units.map(u => u.l).join() : ''));
    const w = Math.floor(d / 7), before = Math.max(...[2, 3, 4, 5, 6].filter(k => w - k >= 0).map(k => wk(w - k))); let last = 0; for (let k = d - 6; k < d; k++) last += runKm(k); if (last > before * 0.7) add('hinweis', 'KEIN_TAPER', d, last.toFixed(1) + ' km in den sechs Tagen davor, Spitze ' + before.toFixed(1));
    const o = (r.weeks[w - 1] || {}).out; if (o) { const e = (o.today - q.min) / q.min; if (Math.abs(e) > 0.08) add('hinweis', 'PROGNOSE_DANEBEN', d, 'Prognose ' + o.today.toFixed(0) + ' min, gelaufen ' + q.min.toFixed(0) + ' (' + (e > 0 ? '+' : '') + Math.round(e * 100) + ' %)'); if (q.min < o.lo * 0.97 || q.min > o.hi * 1.03) add('hinweis', 'SPANNE_VERFEHLT', d, o.lo.toFixed(0) + '–' + o.hi.toFixed(0) + ' min, gelaufen ' + q.min.toFixed(0)); } else add('hinweis', 'KEINE_PROGNOSE', d, ''); });
  r.weeks.forEach((x, i) => { if (x.store > 4.5e6) add('fehler', 'SPEICHER_VOLL', i * 7, (x.store / 1e6).toFixed(1) + ' MB'); });
  if (r.nErr) add('fehler', 'WARNUNGEN', 0, r.nErr + ' × ' + (r.errs[0] || '')); if (r.pageErrors && r.pageErrors.length) add('fehler', 'SEITENFEHLER', 0, r.pageErrors[0]);
  const kmw = Array.from({ length: W }, (_, w) => Math.round(wk(w) * 10) / 10), want = (A.sports.find(s => s.sportId === 'running') || {}).sessionsPerWeek || 0, got = Array.from({ length: W }, (_, w) => L.slice(w * 7, w * 7 + 7).reduce((s, x) => s + x.units.filter(u => u.t === 'Laufen').length, 0));
  return { findings: F, km: kmw, plan: Array.from({ length: W }, (_, w) => L[w * 7].wk && L[w * 7].wk.km), longest: Array.from({ length: W }, (_, w) => Math.max(0, ...L.slice(w * 7, w * 7 + 7).flatMap(x => x.done.filter(y => y[0] === 'run').map(y => y[1])))), hardWeeks: Array.from({ length: W }, (_, w) => L.slice(w * 7, w * 7 + 7).reduce((s, x) => s + x.units.filter(u => hardKinds.includes(u.k)).length, 0)), runsPlanned: got, want, drift, deepDrift, kneeDays: L.filter(x => x.knee >= 4).length, store: r.weeks.length ? r.weeks[r.weeks.length - 1].store : 0 };
}
