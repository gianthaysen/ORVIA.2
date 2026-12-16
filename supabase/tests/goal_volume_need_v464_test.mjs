/* ORVIA · v8-464 — Die Zielbewertung misst den Umfang am BEDARF des Ziels, nicht am persoenlichen Wochenziel.
   Rot auf 8c0f4a6: dort lag das „Soll" bei 12 km/Woche nahe 12 km, das Volumen-Veto konnte nie greifen.
   node supabase/tests/goal_volume_need_v464_test.mjs */
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const A = existsSync(new URL('../../js/', import.meta.url)) ? '../../' : '../../app/';
const Calc = createRequire(import.meta.url)(fileURLToPath(new URL(A + 'js/calc.js', import.meta.url)));
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const N = Calc.goalWeekKmNeed, HM = 21.0975, M = 42.195;
ok('1 Halbmarathon wie die bisherige Tabelle', [12, 10, 8, 6, 4, 3, 2, 1].map(w => N(w * 7, HM)).join() === '22,26,30,34,37,40,32,22');
ok('2 Bedarf steigt mit der Distanz', N(21, 5) < N(21, 10) && N(21, 10) < N(21, HM) && N(21, HM) < N(21, M));
ok('3 ohne Datum/Distanz kein Absturz, nach dem Rennen 0', N(NaN, null) === 22 && N(undefined, HM) === 22 && N(-1, HM) === 0);
/* Das persoenliche Ziel darf den Bedarf nicht veraendern. */
Calc.setRunWeekProvider(() => ({ weekKm: 13, longKm: 5 }));
ok('4 unabhaengig vom angemeldeten Wochenziel', Calc.weekKmTarget(55, 0) === 13 && N(55, M) === 41, N(55, M));
const runs = Array.from({ length: 10 }, (_, i) => ({ dist: 8, dur: 44, sub: i % 3 ? 'Easy Z2' : 'Tempo' }));
const veto = avg => Calc.goalEngine(runs, { daysToRace: 55, targetMin: 240, distanceKm: M, avg4WeekKm: avg, targetWeekKm: N(55, M), lrMax28: 30, trackingWeeks: 8, loadConfidence: 'not_assessable' }).vetos.some(v => /Volumen/.test(v));
ok('5 12 km/Woche acht Wochen vor dem Marathon ⇒ Volumen-Warnung', veto(12) === true);
ok('6 45 km/Woche ⇒ keine', veto(45) === false);
const src = ['js/ui.js', 'js/goal-detail.js'].map(f => readFileSync(new URL(A + f, import.meta.url), 'utf8')).join('\n');
ok('7 alle drei Leser der Zielbewertung nutzen den Bedarf', (src.match(/goalWeekKmNeed\(/g) || []).length === 3 && !/targetWeekKm:\s*(C|Calc)\.weekKmTarget/.test(src));
console.log('\n' + (fail ? '❌' : '✅') + ' goal_volume_need_v464: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
