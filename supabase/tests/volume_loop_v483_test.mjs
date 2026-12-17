/* v8-483 · Geschlossener Kreis ueber 40 Wochen: geplant → gelaufen → naechster Plan. Die Pruefgrenzen stammen NICHT aus dem Modell:
   wer fast alles erledigt, darf nicht schrumpfen; nach Urlaub muss der alte Stand wiederkommen; nie mehr als +3 km oder 10 % ueber die Spitze. */
import { createRequire } from 'node:module'; import { existsSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const R = createRequire(import.meta.url), H = dirname(fileURLToPath(import.meta.url)), F = join(H, '..', '..'), APP = [F, join(F, 'app')].find(p => existsSync(join(p, 'js/engine/run-week-model.js')));
const M = R(join(APP, 'js/engine/run-week-model.js')); let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function loop(o) {
  const r = rng(o.seed || 7), past = Array.from({ length: 16 }, () => o.start), plan = [];   /* past[0] = letzte Woche */
  for (let w = 0; w < o.weeks; w++) {
    const v = M.volume({ level: 'intermediate', weeksKm: past.slice(0, 4), longKm: past.slice(0, 16), chain: past.slice(), raceKm: o.raceKm || null, weeksToRace: o.race ? o.race - w : null, ahead: 0, grow: o.grow ? o.grow(w) : 'normal' });
    const km = Math.min(v.km, M.limit({ weeksKm: past })), off = (o.off || []).includes(w); let done = 0; for (let u = 0; u < 4; u++) if (!off && r() < (o.rate || 0.93)) done += km / 4 * (0.95 + r() * 0.1);
    plan.push(km); past.unshift(Math.round(done * 10) / 10);
  }
  return { plan, done: past.slice(0, o.weeks).reverse() };
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
for (const seed of [3, 7, 19, 41]) {
  const a = loop({ start: 30, weeks: 40, seed }); ok('L1 ohne Ziel, 93 % erledigt: der Umfang bleibt (±15 %) · Saat ' + seed, avg(a.plan.slice(30)) > 25.5 && avg(a.plan.slice(30)) < 34.5, a.plan.join(' '));
  const b = loop({ start: 40, weeks: 25, race: 28, raceKm: 21.0975, seed }); ok('L2 HM-Aufbau: spaeter nie unter dem Start · Saat ' + seed, Math.max(...b.plan.slice(12)) >= 40, b.plan.join(' '));
  const c = loop({ start: 26, weeks: 30, off: [8, 9], seed }); ok('L3 zwei Wochen Urlaub: nach acht Wochen wieder auf 85 % · Saat ' + seed, Math.max(...c.plan.slice(10, 19)) >= 22, c.plan.join(' '));
  ok('L4 nach dem Urlaub in Schritten, nicht auf einen Schlag · Saat ' + seed, c.plan[10] <= 6 && c.plan.slice(10, 19).every((v, i, l) => !i || v <= Math.max(...c.done.slice(8 + i, 10 + i)) + 3.01), c.plan.slice(8, 19).join(' '));
}
const s = loop({ start: 8, weeks: 40, rate: 1, seed: 5 }); ok('L5 kleiner Umfang wird nicht weggerundet', avg(s.plan.slice(30)) >= 7.5, s.plan.join(' '));
const t = loop({ start: 30, weeks: 20, off: [4, 5], grow: () => 'slow', seed: 5 }); ok('L6 bei Beschwerden/schlechter Reaktion kein Rueckweg auf das alte Niveau', Math.max(...t.plan.slice(6, 12)) < 24, t.plan.join(' '));
const u = loop({ start: 30, weeks: 24, race: 28, raceKm: 42.195, seed: 11, rate: 1 }), hi = u.done.map((_, i) => Math.max(30, ...u.done.slice(0, i))); ok('L7 nie mehr als 10 % ueber der bisher hoechsten Woche', u.plan.every((v, i) => v <= hi[i] * 1.101 + 0.5), u.plan.join(' '));
ok('L8 nach einer Ausfallwoche keine Steigerung, sonst hoechstens +3', M.limit({ weeksKm: [4.6, 15.5] }) === 15.5 && M.limit({ weeksKm: [14, 15.5] }) === 18.5 && M.limit({ weeksKm: [0, 0] }) === 6);
console.log('\nvolume_loop_v483: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
