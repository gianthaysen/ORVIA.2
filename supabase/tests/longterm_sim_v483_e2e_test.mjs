/* v8-483 · Langzeitsimulation als Regression: 20 Wochen in der echten App, zwei Athleten. Der volle Lauf (zehn Athleten, 52 Wochen) ist
   node supabase/tests/sim/run.mjs alle 52 — dauert rund zehn Minuten und gehoert vor jede Aenderung an Umfang, Intensitaet oder Erholung. */
try { createRequire(import.meta.url)('playwright'); } catch (e) { console.log('⏭️  ÜBERSPRUNGEN — playwright fehlt'); process.exit(0); }
import { createRequire } from 'node:module'; import { simulate } from './sim/run.mjs'; import { check } from './sim/check.mjs';
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (c || i == null ? '' : '  — ' + JSON.stringify(i).slice(0, 500))); c ? pass++ : fail++; };
const rs = await simulate(['schicht', 'zeit'], 20);
for (const r of rs) {
  const c = check(r), bad = c.findings.filter(x => x.art === 'fehler'), dr = r.log.filter(x => x.drift);
  ok(r.id + ': keine Regelverletzung in 20 Wochen', bad.length === 0, bad.slice(0, 4)); ok(r.id + ': keine Abstuerze', r.pageErrors.length === 0 && r.nErr === 0, [r.pageErrors, r.errs]);
  ok(r.id + ': der Umfang schrumpft nicht (hoechster Plan der Wochen 9–13 gegen 1–3, vor dem Ausfall)', Math.max(...c.plan.slice(8, 13)) >= Math.max(...c.plan.slice(0, 3)) * 0.9, c.plan);
  /* Ueber Nacht darf sich nur etwas aendern, wenn der Vortag anders lief als geplant. Die ART der Einheit bleibt. */
  const kind = j => JSON.parse(j).map(u => u[0] + u[1]).join(), other = dr.filter(x => kind(x.drift[0]) !== kind(x.drift[1])); ok(r.id + ': die Einheit von morgen ist morgen noch dieselbe (hoechstens 2 Wechsel in 140 Tagen)', other.length <= 2, other.map(x => [x.date, x.drift]));
}
console.log('\nlongterm_sim_v483_e2e: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
