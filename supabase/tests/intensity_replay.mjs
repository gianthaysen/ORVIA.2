/* ORVIA · v8-470 — Regeln gegen die EIGENE Trainingshistorie (kein Suite-Test: braucht private Exporte, die nie ins Repo gehoeren)
   node supabase/tests/intensity_replay.mjs <orvia-export.json> [garmin-Activities.csv] [--hfmax=194] [--level=intermediate]
   Spielt jede Woche so durch, als haette die App am Montag entschieden: nur Daten VOR dem Tag, Vorlage Di Intervalle, Do Tempo, Fr locker, So lang. */
import fs, { existsSync } from 'node:fs'; import { createRequire } from 'node:module';
const R = createRequire(import.meta.url), A = existsSync(new URL('../../js/', import.meta.url)) ? '../../' : '../../app/';
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1], files = process.argv.slice(2).filter(a => !a.startsWith('--'));
const hf = +(arg('hfmax') || 0); globalThis.PROFILE = { hfMax: hf }; globalThis.window = globalThis;
const norm = v => ({ Laufen: 'running', Rad: 'cycling', Gym: 'gym', Schwimmen: 'swimming' })[v] || v;
globalThis.ORVIA = { sourceContract: { hfMax: () => ({ value: hf || null }) }, trainingDomain: { normSport: norm, normSportStrict: norm } };
for (const f of ['activity-normalize', 'activity-config', 'engine/run-week-model', 'engine/intensity-gate']) R(A + 'js/' + f + '.js');
const AC = ORVIA.activityConfig, G = ORVIA.intensityGate, M = ORVIA.runWeekModel, db = JSON.parse(fs.readFileSync(files[0], 'utf8')), byDay = {};
if (files[1]) {
  const L = fs.readFileSync(files[1], 'utf8').replace(/^﻿/, '').trim().split('\n').map(l => l.match(/("([^"]*)"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '')));
  const h = L[0], c = n => h.indexOf(n), S = { Laufen: 'running', Radfahren: 'cycling', Rennradfahren: 'cycling', Krafttraining: 'gym', Freiwasserschwimmen: 'swimming' };
  for (const r of L.slice(1)) { const sp = S[r[c('Aktivitätstyp')]]; if (!sp) continue; const d = r[c('Datum')].slice(0, 10), t = r[c('Zeit')].replace(',', '.').split(':').map(Number), hr = +r[c('Ø Herzfrequenz')] || null;
    (byDay[d] = byDay[d] || []).push({ id: r[c('Datum')], sportId: sp, source: 'garmin', durationSeconds: t[0] * 3600 + t[1] * 60 + t[2], startedAt: r[c('Datum')].replace(' ', 'T') + 'Z', summary: { avgHr: hr, distanceKm: sp === 'running' || sp === 'cycling' ? parseFloat(r[c('Distanz')].replace(',', '.')) : null }, metrics: {} }); }
  /* Uhr und Handeintrag desselben Tages: die Uhr gewinnt */
  for (const d in byDay) if (db[d] && db[d].sessions) for (const [k, s] of [['Laufen', 'running'], ['Rad', 'cycling'], ['Schwimmen', 'swimming']]) if (byDay[d].some(a => a.sportId === s) && db[d].sessions[k]) db[d].sessions[k] = db[d].sessions[k].sub === 'Wettkampf' ? { sub: 'Wettkampf' } : null;
}
const days = Object.keys(db).concat(Object.keys(byDay)).filter(d => /^\d{4}-/.test(d)).sort(), iso = t => new Date(t).toISOString().slice(0, 10);
const t0 = Date.parse(days[0] + 'T12:00:00Z'), t1 = Date.parse(days[days.length - 1] + 'T12:00:00Z'), err = [], why = {}; let n = 0, allowed = 0;
for (let t = t0 + 21 * 864e5; t <= t1; t += 864e5) if (new Date(t).getUTCDay() === 1) {
  /* v8-472: Planung am Montagmorgen — der Montag selbst und alles Spaetere ist noch unbekannt. Vorher flossen Laeufe und Meldungen
     des Montags ein (Look-ahead). Geschnitten wird VOR dem Einsammeln, nicht nur im Modul. */
  const today = iso(t), cut = o => Object.fromEntries(Object.entries(o).filter(([d]) => d < today)), H = G.collect({ today, byDay: cut(byDay), db: cut(db), unitsOf: AC.dailyLoadUnits, hourOf: h => { const m = String(h).match(/T(\d\d):(\d\d)/); return m ? +m[1] + +m[2] / 60 : null; }, heavyLegs: g => Array.isArray(g.sub) && g.sub.includes('Beine') && (g.rpe ?? 5) >= 7 }), pc = H.paceMin || 6.5;
  { const F = G.collect({ today: iso(t - 864e5), byDay, db, unitsOf: AC.dailyLoadUnits }), K = G.collect({ today: iso(t - 864e5), byDay: cut(byDay), db: cut(db), unitsOf: AC.dailyLoadUnits }); if (JSON.stringify(F) !== JSON.stringify(K)) err.push(today + ' Zukunft sickert durch'); }
  const run = (id, kind, k, km) => ({ id, kind, date: iso(t + k * 864e5), open: true, minutes: km * pc, hardMin: { interval: M.intervalParts(km).reps * 0.8 * pc * 0.85, tempo: M.tempoParts(km).mainKm * pc * 0.88 } });
  /* wie ui.js runWeek: Umfang → Grenze → Intensitaet → endgueltige Verteilung */
  const lv = arg('level') || 'intermediate', vol = M.volume({ level: lv, weeksKm: H.weeksKm.slice(0, 4), raceKm: 21.0975, weeksToRace: 16, ahead: 0 }), rm = Math.max(...H.weeksKm.slice(0, 2));
  let max = Math.min(vol.km, M.limit({ weeksKm: H.weeksKm })); const w = max, g = G.decide({ today, level: arg('level') || 'intermediate', raceKm: 21.1, weeksToRace: 16, phase: vol.phase, startHour: H.startHour, runs: [run('iv', 'interval', 1, w / 4), run('te', 'tempo', 3, w / 4), run('ez', 'easy', 4, w / 4), run('lr', 'long', 6, w / 3)], ...H });
  const lr = G.longRun({ longest30: H.longest30, wantKm: H.longest30 * 1.2, gate: g }), hard = Object.values(g.byId).filter(x => x.kind !== 'easy'), y = hard.length ? 'frei' : (g.why || '?');
  if (g.holdVolume || g.lock || g.recentPain || g.badReaction) max = Math.min(max, M.limit({ weeksKm: H.weeksKm, held: true }));
  const runs = [['iv', 'interval'], ['te', 'tempo'], ['ez', 'easy'], ['lr', 'long']].map(([id, k]) => ({ id, kind: g.byId[id] ? g.byId[id].kind : k, approved: !!(g.byId[id] && g.byId[id].kind !== 'easy') })), P = M.distribute({ maxKm: max, longCapKm: Math.min(lr.capKm || 5, g.holdVolume && H.longest30 >= 3 ? H.longest30 : 99), maxRuns: Math.max(2, Math.max(...H.weeksN.slice(0, 2)) + 1), runs });
  const sum = Object.values(P.byId).reduce((a, b) => a + b, 0), inPlan = runs.filter(r => r.approved && P.byId[r.id]).length;
  if (Math.abs(sum - P.weekKm) > 0.05) err.push(today + ' Summe ≠ Anzeige'); if (P.weekKm > Math.max(6, rm + 3) + 0.01) err.push(today + ' Umfang ' + P.weekKm + ' ueber Grenze'); if (g.holdVolume && P.weekKm > rm + 0.01) err.push(today + ' Umfang trotz neuer Intensitaet erhoeht');
  if ((g.lock || g.recentPain) && P.weekKm > Math.max(3, rm) + 0.01) err.push(today + ' Umfang trotz Beschwerden erhoeht');
  if (P.longKm > (lr.capKm || 5) + 0.01) err.push(today + ' Long Run ueber Pruefung');
  n++; if (hard.length) allowed++; why[y] = (why[y] || 0) + 1;
  console.log(today, 'km', H.weeksKm.slice(0, 4).join('/').padEnd(20), 'Ø', String(g.capacityKm).padEnd(5), 'locker', g.easy.share == null ? ' ?  ' : g.easy.share.toFixed(2), 'hart', (hard.map(x => x.kind).join('+') || '–').padEnd(9), y, g.lock ? '(' + g.lock.region + ')' : '', '| Long', H.longest30.toFixed(1), '→', (lr.capKm || 0).toFixed(1), lr.ok ? '' : lr.why, '| Plan', P.weekKm, 'km =', runs.filter(r => P.byId[r.id]).map(r => ({ easy: 'L', tempo: 'T', interval: 'I', long: 'Lang' })[r.kind] + ' ' + P.byId[r.id]).join(' + '), '| Messbasis', Math.round(g.easy.coverage * 100) + ' %', g.easy.basis || '');
  if (g.capacityKm < 10 && hard.length) err.push(today + ' hart unter 10 km'); if (g.capacityKm < 20 && hard.length > 1) err.push(today + ' zwei unter 20 km'); if (g.lock && hard.length) err.push(today + ' hart trotz Sperre');
  if (hard.length > 1 && g.second.length) err.push(today + ' zweite ohne Freigabe'); if (lr.capKm > Math.max(H.longest30 * 1.1, H.longest30 + 1) + 0.01) err.push(today + ' Long Run zu weit');
}
console.log('\n' + n + ' Wochen, davon ' + allowed + ' mit hartem Lauf ·', JSON.stringify(why)); console.log(err.length ? '❌ ' + err.join(' | ') : '✅ keine Regel verletzt'); process.exit(err.length ? 1 : 0);
