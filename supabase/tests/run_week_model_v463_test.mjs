/* ORVIA · v8-463 — Laufumfang: Historie + Distanz + Stand statt fester Tabelle (B1, F06, F08)
   node supabase/tests/run_week_model_v463_test.mjs */
import { existsSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const H = dirname(fileURLToPath(import.meta.url)); const APP = [join(H, '..', '..', 'app'), join(H, '..', '..')].find(p => existsSync(join(p, 'js', 'engine')));
const M = require(join(APP, 'js/engine/run-week-model.js'));
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const DIST = [5, 10, 21.0975, 42.195], LV = ['beginner', 'intermediate', 'advanced', 'competitive'];
const season = (o, n) => Array.from({ length: n }, (_, a) => M.volume(Object.assign({ level: 'intermediate', weeksToRace: n, ahead: a }, o)));
const peaks = DIST.map(d => Math.max(...season({ weeksKm: [30, 30, 30, 30], raceKm: d }, 30).map(v => v.km)));
ok('V1 Zielumfang waechst mit der Distanz', peaks[0] < peaks[1] && peaks[1] < peaks[2] && peaks[2] < peaks[3], peaks.join(' < '));
ok('V2 wer 30 km laeuft, startet nicht bei 22', M.volume({ level: 'intermediate', weeksKm: [30, 30, 30, 30], raceKm: 42.195, weeksToRace: 38 }).km >= 30);
let worst = 0, badTaper = 0, neg = 0;
for (const d of DIST) for (const l of LV) for (const b of [0, 8, 15, 30, 50, 80]) for (const n of [1, 2, 3, 4, 6, 10, 20, 40]) {
  const s = season({ level: l, weeksKm: [b, b, b, b], raceKm: d }, n); let hi = Math.max(b, s[0].base);
  s.forEach(v => { if (!(v.km > 0)) neg++; if (v.phase === 'build') { worst = Math.max(worst, (v.km - 1) / hi); hi = Math.max(hi, v.km); } });
  const t = s.filter(v => v.phase === 'taper'); if (t.length > 1 && t[t.length - 1].km >= t[0].km) badTaper++; }
ok('V3 nie mehr als 10 % ueber die bisher hoechste Woche (alle Distanzen/Staende/Historien)', worst <= 1.101, worst.toFixed(3));
ok('V4 Taper sinkt immer bis zur Rennwoche; nirgends 0 oder negativ', badTaper === 0 && neg === 0);
ok('V5 eine ausgefallene Woche senkt die Basis nicht, zwei schon', M.volume({ weeksKm: [0, 40, 40, 40] }).base === 40 && M.volume({ weeksKm: [0, 0, 40, 40] }).base < 30);
ok('V6 unbekannte Woche: keine Zahl (unbekannt ist nicht null Kilometer)', M.volume({ weeksKm: [30, null, 30, 30], raceKm: 10, weeksToRace: 9 }) === null);
ok('V7 ohne Laeufe: kleiner Startumfang', LV.every(l => M.volume({ level: l, weeksKm: [0, 0, 0, 0], raceKm: 42.195, weeksToRace: 30 }).km <= 12));
ok('V8 mehr als der Zielumfang wird nicht gekuerzt', M.volume({ weeksKm: [60, 60, 60, 60], raceKm: 5, weeksToRace: 12 }).km === 60);
ok('V9 nach dem Rennen 0', M.volume({ weeksKm: [30, 30, 30, 30], raceKm: 10, weeksToRace: 2, ahead: 2 }).km === 0);
let sumBad = 0, over = 0, shareBad = 0, secBad = 0; const K = ['easy', 'interval', 'tempo', 'long'];
for (let W = 4; W <= 90; W++) for (let n = 1; n <= 6; n++) for (const L of [5, 12, 20, 32]) for (const withLong of [true, false]) {
  const runs = Array.from({ length: n }, (_, i) => ({ id: 'r' + i, kind: withLong && i === 0 ? 'long' : K[i % 3] })); const a = M.allocate({ weekKm: W, longKm: L, runs });
  const s = Object.values(a.byId).reduce((x, y) => x + y, 0); if (Math.abs(s - a.weekKm) > 0.01 || Object.keys(a.byId).length !== n) sumBad++;
  if (a.weekKm > W + 0.5 * n) over++; if (withLong && (a.longKm > L + 0.25 || (n > 1 && a.longKm > W * 0.5 + 0.5 && a.longKm > 3))) shareBad++;
  if (withLong && Object.entries(a.byId).some(([k, v]) => k !== 'r0' && v > Math.max(3, a.longKm * (Object.keys(a.byId).length === 2 && a.weekKm < 20 ? 1 : 0.75) + 0.25))) secBad++; }
ok('A1 Summe der Einheiten = Wochenziel', sumBad === 0, sumBad); ok('A2 Verteilung liegt nie (ausser Rundung) ueber dem Umfang', over === 0, over);
ok('A3 Long Run ≤ Kandidat und ≤ halbe Woche', shareBad === 0, shareBad); ok('A4 uebrige Laeufe ≤ 75 % des Long Runs (bei zwei Laeufen unter 20 km: hoechstens gleich lang)', secBad === 0, secBad);
ok('A5 Renntag zaehlt nicht als Trainingslauf', M.allocate({ weekKm: 12, longKm: 8, runs: [{ id: 'x', kind: 'race' }, { id: 'y', kind: 'easy' }] }).byId.x === undefined);
let parts = 0; for (let km = 3; km <= 20; km += .5) { const i = M.intervalParts(km), t = M.tempoParts(km); if (Math.abs(i.warmKm + i.coolKm + i.reps * .8 + (i.reps - 1) * .4 - km) > .11 || Math.abs(t.warmKm + t.mainKm + t.coolKm - km) > .11 || i.reps > 6) parts++; }
ok('A6 Abschnitte einer Intervall-/Tempoeinheit ergeben ihre Strecke', parts === 0, parts);
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
