/* ORVIA · v8-466 — der Morgen aus der Uhr: reine Regeln (app/js/watch-day.js)
   node supabase/tests/watch_day_v466_test.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const H = path.dirname(fileURLToPath(import.meta.url));
const ROOT = [path.join(H, '..', '..', 'app'), path.join(H, '..', '..')].find(p => fs.existsSync(path.join(p, 'js', 'watch-day.js')));
const J = f => require(path.join(ROOT, 'js', f)); const REG = J('metrics/metric-registry.js'), RES = J('metrics/metric-resolver.js'), W = J('watch-day.js');
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const T = '2026-12-16', Y = '2026-12-15', V = '2026-12-14';
const row = (d, t, v, x) => Object.assign({ id: d + t + v, metric_type: t, metric_date: d, measured_at: d + 'T06:00:00Z', source_type: 'garmin', validity: 'valid', is_manual_override: false }, typeof v === 'string' ? { value_text: v } : { value_numeric: v }, x);
const full = { sleep_duration_min: 430, resting_hr: 50, hrv_ms: 62, hrv_status: 'unbalanced', body_battery: 80, sleep_score: 82 };

const d = W.fromEntries([row(T, 'sleep_duration_min', 430), row(Y, 'sleep_duration_min', 400), row(T, 'hrv_status', 'BALANCED'), row(T, 'steps', 9000), row(T, 'resting_hr', 50, { validity: 'invalid' }), null], RES, REG);
ok('R1 je Tag getrennt, ungueltige und fremde Werte raus', d[T].sleep_duration_min === 430 && d[Y].sleep_duration_min === 400 && d[T].hrv_status === 'BALANCED' && d[T].steps === undefined && d[T].resting_hr === undefined, JSON.stringify(d));
ok('R2 leere/kaputte Eingabe', JSON.stringify(W.fromEntries(null, RES, REG)) === '{}');
ok('G1 ohne Uhr und ohne Check-in: nichts', W.effective({}, {}, T) === null);
ok('G2 Ruhepuls + Body Battery allein reichen nicht', W.morningFrom({ resting_hr: 50, body_battery: 80 }) === null);
ok('G3 nur Schlaf reicht nicht', W.morningFrom({ sleep_duration_min: 430 }) === null);
ok('G4 Schlaf + Ruhepuls reichen', !!W.morningFrom({ sleep_duration_min: 430, resting_hr: 50 }));
ok('G5 gestrige Uhrwerte gelten nicht als heute', W.effective({}, { [Y]: full }, T) === null);
const a = W.effective({}, { [T]: full }, T);
ok('U1 Score-Grundlage ohne Check-in', a.morning._watchOnly && a.morning.sleepMin === 430 && a.morning.hrvMs === 62 && a.morning.hrv === 'Unbalanced');
ok('U2 nichts erfunden: Schmerz, Befinden, Krankheit fehlen', !('knee' in a.morning) && !('feel' in a.morning) && !('ill' in a.morning) && a.carry === null);
const db = { [T]: { morning: { sleepMin: 450, feel: 4, knee: 5, rhr: 60, autoSources: { rhr: 'override' } }, issues: { hip: 6 } } }, before = JSON.stringify(db);
const b = W.effective(db, { [T]: full }, T);
ok('M1 Uhr schlaegt geschaetzten Schlaf', b.morning.sleepMin === 430); ok('M2 bewusste Korrektur schlaegt die Uhr', b.morning.rhr === 60);
ok('M3 Angaben kommen dazu', b.morning.feel === 4 && b.morning.knee === 5 && b.issues.hip === 6 && !b.morning._watchOnly); ok('M4 gespeicherter Check-in unveraendert', JSON.stringify(db) === before);
ok('M5 Check-in ohne Uhr bleibt wie frueher', W.effective(db, {}, T).morning.sleepMin === 450);
const c1 = W.effective({ [Y]: { morning: { knee: 6, ill: true, redFlags: { chestPain: true } }, issues: { hip: 4 } } }, { [T]: full }, T);
ok('C1 Meldung von gestern gilt weiter', c1.morning.knee === 6 && c1.morning.ill === true && c1.morning.redFlags.chestPain && c1.issues.hip === 4 && c1.carry.days === 1);
ok('C2 neuer Check-in hebt sie auf', W.effective({ [Y]: { morning: { knee: 6 } }, [T]: { morning: { knee: 0 } } }, { [T]: full }, T).morning.knee === 0);
ok('C3 beschwerdefreier Check-in gestern hebt vorgestern auf', W.effective({ [V]: { morning: { knee: 6 } }, [Y]: { morning: { knee: 0 } } }, { [T]: full }, T).carry === null);
ok('C4 nach drei Tagen keine Uebernahme', W.effective({ '2026-12-13': { morning: { knee: 6 } } }, { [T]: full }, T).carry === null);
ok('C5 leichte Beschwerden (<3) werden nicht uebernommen', W.effective({ [Y]: { morning: { knee: 2 } } }, { [T]: full }, T).carry === null);
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
