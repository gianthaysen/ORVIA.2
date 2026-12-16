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
  const today = iso(t), H = G.collect({ today, byDay, db, unitsOf: AC.dailyLoadUnits, heavyLegs: g => Array.isArray(g.sub) && g.sub.includes('Beine') && (g.rpe ?? 5) >= 7 }), pc = H.paceMin || 6.5;
  const run = (id, kind, k, km) => ({ id, kind, date: iso(t + k * 864e5), open: true, minutes: km * pc, hardMin: { interval: M.intervalParts(km).reps * 0.8 * pc * 0.85, tempo: M.tempoParts(km).mainKm * pc * 0.88 } });
  const w = Math.max(6, H.weeksKm[0]), g = G.decide({ today, level: arg('level') || 'intermediate', raceKm: 21.1, weeksToRace: 16, phase: 'build', runs: [run('iv', 'interval', 1, w / 4), run('te', 'tempo', 3, w / 4), run('ez', 'easy', 4, w / 4), run('lr', 'long', 6, w / 3)], ...H });
  const lr = G.longRun({ longest30: H.longest30, wantKm: H.longest30 * 1.2, gate: g }), hard = Object.values(g.byId).filter(x => x.kind !== 'easy'), y = hard.length ? 'frei' : (g.why || '?');
  n++; if (hard.length) allowed++; why[y] = (why[y] || 0) + 1;
  console.log(today, 'km', H.weeksKm.slice(0, 4).join('/').padEnd(20), 'Ø', String(g.capacityKm).padEnd(5), 'locker', g.easy.share == null ? ' ?  ' : g.easy.share.toFixed(2), 'hart', (hard.map(x => x.kind).join('+') || '–').padEnd(9), y, g.lock ? '(' + g.lock.region + ')' : '', '| Long', H.longest30.toFixed(1), '→', (lr.capKm || 0).toFixed(1), lr.ok ? '' : lr.why);
  if (g.capacityKm < 10 && hard.length) err.push(today + ' hart unter 10 km'); if (g.capacityKm < 20 && hard.length > 1) err.push(today + ' zwei unter 20 km'); if (g.lock && hard.length) err.push(today + ' hart trotz Sperre');
  if (hard.length > 1 && g.second.length) err.push(today + ' zweite ohne Freigabe'); if (lr.capKm > Math.max(H.longest30 * 1.1, H.longest30 + 1) + 0.01) err.push(today + ' Long Run zu weit');
}
console.log('\n' + n + ' Wochen, davon ' + allowed + ' mit hartem Lauf ·', JSON.stringify(why)); console.log(err.length ? '❌ ' + err.join(' | ') : '✅ keine Regel verletzt'); process.exit(err.length ? 1 : 0);
