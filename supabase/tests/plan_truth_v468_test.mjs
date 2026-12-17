/* ORVIA · v8-468 — Gians Befunde vom 16.12.: 2-km-Laeufe, falsche Zuordnung, erfundener Lastsprung
   node supabase/tests/plan_truth_v468_test.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const H = path.dirname(fileURLToPath(import.meta.url));
const ROOT = [path.join(H, '..', '..', 'app'), path.join(H, '..', '..')].find(p => fs.existsSync(path.join(p, 'js', 'plan-auto-link.js')));
globalThis.window = globalThis; globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.todayStr = d => (d || new Date('2026-12-16T12:00')).toLocaleDateString('sv');
const J = f => require(path.join(ROOT, 'js', f)); for (const f of ['training-domain.js', 'activity-effective.js', 'activity-normalize.js']) J(f);
J('activity-config.js'); J('plan-auto-link.js'); const M = J('engine/run-week-model.js'), PZ = J('engine/performance-zones.js'); let Calc = J('calc.js'); if (!Calc.loadWindow) Calc = globalThis.Calc; const AL = globalThis.ORVIA.planAutoLink, F = J('checkin-field-resolver.js');
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const runs = ['interval', 'tempo', 'easy', 'long'].map(k => ({ id: k, kind: k }));
const a = M.distribute({ maxKm: 8, longCapKm: 5, runs });
ok('K1 v8-475: 8-km-Woche mit vier Laeufen ⇒ drei kurze Laeufe ab 2 km, Summe bleibt 8', Object.keys(a.byId).length === 3 && Object.values(a.byId).every(v => v >= 2) && a.byId.long >= a.byId.easy && a.weekKm === 8 && a.drop.length === 1, JSON.stringify(a));
ok('K2 Obergrenze haelt fuer jede Kombination', [...Array(60)].every((_, i) => [1, 2, 3, 4, 5, 6].every(n => [2, 4, 9, 30].every(lc => { const r = M.distribute({ maxKm: i / 2, longCapKm: lc, runs: runs.concat([{ id: 'e2', kind: 'easy' }, { id: 'e3', kind: 'easy' }]).slice(-n) }), s = Object.values(r.byId).reduce((x, y) => x + y, 0); return s <= i / 2 + 1e-9 && Math.abs(s - r.weekKm) < 0.06 && (r.longKm || 0) <= lc + 1e-9 && Object.values(r.byId).every(v => v >= 2); }))));
ok('K3 groessere Wochen: alle vier Laeufe, Summe 30', (r => r.drop.length === 0 && r.weekKm === 30)(M.distribute({ maxKm: 30, longCapKm: 14, runs: runs.map(r => ({ ...r, approved: true })) })));
ok('K3 Taper und groessere Wochen unveraendert', M.allocate({ weekKm: 8, longKm: 4, runs }).weekKm <= 8 && JSON.stringify(M.allocate({ weekKm: 30, longKm: 14, runs, floor: true }).byId) === JSON.stringify(M.allocate({ weekKm: 30, longKm: 14, runs }).byId));
const z = Calc.paceZones(21.0975, 130), gz = k => z.find(x => x.k === k); ok('K4 Long Run nie schneller als der lockere Lauf', gz('Long Run').lo >= gz('Easy').lo && gz('Long Run').hi >= gz('Easy').hi);

const run = (min, zones, km, hr) => ({ durationSeconds: min * 60, summary: { distanceKm: km, avgHr: hr }, metrics: zones ? { hrZoneS: zones } : {} });
ok('Z1 33 min in Z1/Z2 = locker', AL.effortOf(run(33, [600, 1200, 180, 0, 0], 3.9), 193) === 'easy'); ok('Z2 12 min in Z4/Z5 = hart', AL.effortOf(run(45, [300, 900, 780, 500, 220], 8), 193) === 'hard');
ok('Z3 ohne Herzfrequenz entscheidet nur eine deutlich langsame Pace', AL.effortOf(run(33, null, 3.9), 193, 450) === 'easy' && AL.effortOf(run(30, null, 4.5), 193, 450) === null && AL.effortOf(run(33, null, 3.9), 193, null) === null);
const U = [['mo', 'interval', '14'], ['mi', 'tempo', '16'], ['fr', 'easy', '18'], ['sa', 'long', '19']].map(x => ({ occurrenceId: x[0], kind: x[1], sportId: 'running', localDate: '2026-12-' + x[2], km: x[1] === 'long' ? 8 : 3 }));
const act = (o) => Object.assign({ id: 'a', sportId: 'running', localDate: '2026-12-14', km: 3.9 }, o); const dec = o => (AL.decide({ activities: [act(o)], units: U })[0] || {}).occurrenceId;
ok('Z4 v8-469: der Lauf bleibt an seinem Tag, auch wenn die Art nicht passt', dec({ effort: 'easy' }) === 'mo', dec({ effort: 'easy' }));
ok('Z5 harter Lauf erfuellt die Intervalle', dec({ effort: 'hard' }) === 'mo'); ok('Z6 unbekannte Intensitaet: wie bisher', dec({ effort: null }) === 'mo');
ok('Z7 4 km sind kein 8-km-Long-Run', !AL.fits(act({}), U[3]) && AL.fits(act({ km: 7 }), U[3])); ok('Z8 kein Plan an dem Tag: keine Zuordnung; zwei Laeufe am Tag: der passende gewinnt', dec({ localDate: '2026-12-15' }) === undefined && AL.decide({ activities: [act({ effort: 'easy' })], units: [U[0], { occurrenceId: 'ez', kind: 'easy', sportId: 'running', localDate: '2026-12-14', km: 3 }] })[0].occurrenceId === 'ez');
ok('Z9 andere Sportarten unberuehrt', AL.fits({ sportId: 'gym', effort: 'easy' }, { kind: 'interval' }));

const L = (arr) => { const o = Array(42).fill(0); arr.forEach((v, i) => { o[42 - arr.length + i] = v; }); return o; }; const spike = (loads, known) => Calc.evaluateLoadAndInterference({ loads: Calc.loadWindow(loads, known) }, {}).loadSpike;
ok('L1 GIANS FALL: vier freie Tage, dann drei normale — ohne Historie kein Alarm', !spike(L([0, 0, 0, 0, 200, 300, 250])));
const habit = Array(42).fill(0).map((_, i) => [260, 300, 250, 0, 0, 280, 0][i % 7]); ok('L2 gewohnter Wochenrhythmus loest an keinem Tag aus', [...Array(7)].every((_, s) => !spike(habit.slice(0, 35 + s + 0 || 42))), '');
const jump = habit.slice(); jump[39] = 620; jump[40] = 640; jump[41] = 600; ok('L3 echter Sprung wird erkannt', spike(jump)); const kn = Array(42).fill(true); kn[38] = false; ok('L4 Luecke in den letzten sieben Tagen: keine Aussage', !spike(jump, kn));
const D = l => Calc.buildTrainingDecision({ checkin: { readiness: 90, pain: 0 }, components: { recovery: 90 }, loads: l, plannedToday: { t: 'Laufen', l: 'Tempo', kind: 'tempo' } });
ok('L5 Zustand und Text folgen derselben Regel', D(Object.assign({}, Calc.loadWindow(jump), {})).dayState === 'ORANGE' && D(Calc.loadWindow(habit)).dayState === 'GREEN' && /letzten 4 Wochen/.test(D(Calc.loadWindow(jump)).triggers.map(t => t.detail).join()));
ok('L6 alte Einheit ohne Dauer sperrt Gruen nicht mehr, eine aktuelle schon', D({ acuteAssessable: false, missingness: { unknownDays: 3, acuteUnknownDays: 0, estimatedLoad: 100 } }).dayState === 'GREEN' && D({ acuteAssessable: false, missingness: { unknownDays: 1, acuteUnknownDays: 1, estimatedLoad: 100 } }).dayState === 'YELLOW');
ok('H1 „unausgeglichene" HRV heisst nicht „Low"', F.resolveCheckinFields([{ key: 'hrv', kind: 'chipsText', autoUnit: 'text', metricId: 'hrv_status', autoMaxAgeDays: 0 }], { hrv_status: { source: 'automatic', valueText: 'UNBALANCED', metricDate: '2026-12-16' } }, { today: '2026-12-16' }).hrv.text === 'Unausgeglichen');
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
