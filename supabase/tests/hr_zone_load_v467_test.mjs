/* ORVIA · v8-467 — Trainingslast aus Herzfrequenzzonen statt Dauer × 5
   node supabase/tests/hr_zone_load_v467_test.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const H = path.dirname(fileURLToPath(import.meta.url));
const ROOT = [path.join(H, '..', '..', 'app'), path.join(H, '..', '..')].find(p => fs.existsSync(path.join(p, 'js', 'activity-config.js')));
const ls = {}; globalThis.window = globalThis; globalThis.localStorage = { getItem: k => k in ls ? ls[k] : null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
const J = f => require(path.join(ROOT, 'js', f));
for (const f of ['training-domain.js', 'activity-effective.js', 'activity-normalize.js']) J(f);
const SC = J('metrics/source-contract.js'); globalThis.ORVIA.sourceContract = globalThis.ORVIA.sourceContract || SC;
J('activity-config.js'); J('activity-store.js'); const AC = globalThis.ORVIA.activityConfig, ST = globalThis.ORVIA.activityStore; const Calc = J('calc.js').buildTrainingDecision ? J('calc.js') : globalThis.Calc;
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
let id = 0; const act = (sport, min, z, o = {}) => ({ id: 'a' + (++id), source: 'garmin', sourceRecordId: 's' + id, sportId: sport, startedAt: (o.day || '2026-12-15') + 'T08:00:00Z', durationSeconds: min * 60, summary: Object.assign({}, o.hr ? { avgHr: o.hr } : {}, o.rpe ? { rpe: o.rpe } : {}), metrics: z ? { hrZoneS: z } : {} });
const U = (...a) => AC.dailyLoadUnits(a, {}); const easy = [300, 2280, 120, 0, 0], iv = [200, 700, 600, 800, 400];

const e = U(act('running', 45, easy)), i = U(act('running', 45, iv));
ok('Z1 45 min Intervalle zaehlen deutlich mehr als 45 min locker', i.load > e.load * 1.6, e.load + ' / ' + i.load);
ok('Z2 Zonen als Grundlage ausgewiesen, kein RPE erfunden', e.units[0].loadBasis === 'hr_zones' && e.units[0].rpe === null && e.units[0].loadUnit === 'est_load_au' && e.estimatedLoad === e.load && e.measuredLoad === 0);
ok('Z3 nur Z2 = 3 je Minute, nur Z5 = 9', U(act('running', 60, [0, 3600, 0, 0, 0])).load === 180 && U(act('running', 60, [0, 0, 0, 0, 3600])).load === 540);
ok('Z4 eigenes RPE geht vor', U(act('running', 45, easy, { rpe: 8 })).load === 360 && U(act('running', 45, easy, { rpe: 8 })).hrLoad === 0);
ok('Z5 Intervalle gelten als harte Einheit, locker nicht', i.units[0].intensityHard && i.units[0].hardDay && !e.units[0].intensityHard);
ok('Z6 Kraft und Mobilitaet bleiben bei der Pauschale', U(act('gym', 60, easy)).load === 300 && U(act('mobility', 30, easy)).load === 60);
ok('Z7 Zeit unter Zone 1 zaehlt leicht', U(act('running', 60, [0, 1800, 0, 0, 0])).load === 120);
ok('Z8 Zonen mit zu wenig Abdeckung zaehlen nicht', U(act('running', 60, [0, 300, 0, 0, 0])).units[0].loadBasis === 'duration_default_intensity');
ok('Z9 kaputte Zonen: Pauschale', U(act('running', 60, [0, null, 0, 0, 0])).load === 300 && U(act('running', 60, [1, 2])).load === 300);
globalThis.PROFILE = { age: 22 };
ok('H1 ohne Zonen: mittlere Herzfrequenz gegen HFmax (193)', (u => u.loadBasis === 'hr_average' && u.hrIntensity === 4)(U(act('running', 60, null, { hr: 135 })).units[0]));
globalThis.PROFILE = null; ok('H2 ohne HFmax: Pauschale', U(act('running', 60, null, { hr: 135 })).load === 300); globalThis.PROFILE = { age: 22 };
/* echte, anonymisierte Garmin-Einheiten: beide Wege muessen dasselbe sagen */
const fx = JSON.parse(fs.readFileSync(path.join(H, 'fixtures', 'run_ride_capture_v454.json'), 'utf8')); let n = 0, worst = 0;
Object.keys(fx).forEach(k => { const f = fx[k] && fx[k].metrics && fx[k].metrics.ext && fx[k].metrics.ext.fields; if (!f || f.hrTimeInZone_1 == null || !f.averageHR) return;
  const sp = k.split('__')[0], a = { durationSeconds: f.duration, metrics: { ext: { fields: f } }, summary: { avgHr: f.averageHR } }, x = AC.hrIntensity(a, sp, 193), y = AC.hrIntensity({ durationSeconds: f.duration, summary: a.summary }, sp, 193); n++; worst = Math.max(worst, Math.abs(x.intensity - y.intensity)); console.log('   ' + k + ': Zonen ' + x.intensity + ', Mittel ' + y.intensity); });
ok('H3 echte Einheiten: Zonen und Mittelwert hoechstens 1 Punkt auseinander', n >= 4 && worst <= 1, n + ' Einheiten, groesste Abweichung ' + worst.toFixed(1));

const rec = { id: 'srv1', source: 'garmin', source_record_id: 'g1', sport_id: 'running', started_at: '2026-12-15T08:00:00Z', duration_seconds: 2700, status: 'completed', summary: {}, metrics: { ext: { fields: { hrTimeInZone_1: 300.4, hrTimeInZone_2: 2280, hrTimeInZone_3: 120, hrTimeInZone_4: 0, hrTimeInZone_5: 0, steps: 1 } } } };
globalThis.ORVIA.user = { id: 'u1' }; ST.mergeServerActivities([rec]); let s = ST.listActivities()[0];
ok('S1 Speicher behaelt nur die fuenf Zonenzeiten, nicht den Rohblock', s && JSON.stringify(s.metrics.hrZoneS) === '[300,2280,120,0,0]' && !s.metrics.ext, JSON.stringify(s && s.metrics));
ST.mergeServerActivities([Object.assign({}, rec, { metrics: { splits: [] } })]); s = ST.listActivities()[0]; ok('S2 Abruf ohne Rohblock loescht sie nicht', s.metrics.hrZoneS && s.metrics.hrZoneS.length === 5);

const D = k => '2026-12-' + String(16 - k).padStart(2, '0'); const week = [1, 3, 5].map(k => act('running', 45, easy, { day: D(k) }));
const ser = AC.dailyLoadSeries(week, {}, { days: 28, endDay: D(0) });
ok('T1 Tagesreihe: Herzfrequenz-Last ist bewertbar, aber nicht „gemessen"', ser.assessedLoads[26] === e.load && ser.measuredLoads[26] === 0 && ser.acuteAssessable === false && ser.completeness.acuteFlatDays === 0);
const mix = AC.dailyLoadSeries(week.concat([act('running', 45, null, { day: D(2) })]), {}, { days: 28, endDay: D(0) }); ok('T2 Einheit ohne Herzfrequenz bleibt als Pauschale erkennbar', mix.completeness.acuteFlatDays === 1 && mix.assessedLoads[25] === 0 && mix.loads[25] === 225);
const dec = c => Calc.buildTrainingDecision({ checkin: { readiness: 90, pain: 0 }, components: { recovery: 90 }, loads: { load3: 50, load7: 50, acuteAssessable: false, missingness: c } });
const a1 = dec(ser.completeness), a2 = dec(mix.completeness); ok('T3 Hinweistext nennt die Quelle', a1.readinessReasons.some(x => /aus der Herzfrequenz/.test(x)) && !a1.readinessReasons.some(x => /RPE fehlt/.test(x)) && a2.readinessReasons.some(x => /RPE fehlt/.test(x)));
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
