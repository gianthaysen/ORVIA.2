/* Alte Vorhersagen nachrechnen (v8-485):  node app/tools/replay-forecasts.mjs <orvia-aufzeichnung-….json>
   Liest die in der App gesicherte Aufzeichnung und rechnet jede Vorhersage mit GENAU der Fassung nach, die sie gemacht hat: A mit der eingefrorenen
   Startfassung, B mit den Modulen des damaligen Builds aus Git. Veraendert nichts. Die Datei enthaelt Trainingsdaten und gehoert nicht ins Repo. */
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { freeze } from './gen-frozen.mjs';
const x = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), git = a => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 26 }), cache = {}; let bad = 0;
function core(build) {
  if (cache[build] !== undefined) return cache[build]; const c = git(['log', '--format=%H', '--reverse', '-S"orvia-' + build + '"', '--', 'app/index.html']).trim().split('\n').filter(Boolean)[0]; if (!c) return (cache[build] = null);
  globalThis.ORVIA = { frozen: {} }; (0, eval)(freeze(c, 'alt', ['app/js/engine/evidence-core.js'])); const alt = globalThis.ORVIA.frozen.alt.make({}, {}); (0, eval)(git(['show', c + ':app/js/baseline/A-v8-481.js'])); return (cache[build] = { c: c.slice(0, 8), alt, A: globalThis.ORVIA.frozen['A-v8-481'] });
}
const sum = {}; for (const e of x.entries.filter(e => e.kind === 'forecast' && e.key.startsWith('run|'))) {
  const k = core(e.build), s = sum[e.build] = sum[e.build] || { commit: k && k.c, gleich: 0, anders: 0, ohneZustand: 0, ohneFassung: 0 }; if (!k) { s.ohneFassung++; continue; } const E = k.alt.evidenceCore, st = e.body.state; if (st.acts.some(a => !x.states[a])) { s.ohneZustand++; continue; }
  const r = E.predictTimes({ state: st, acts: x.states, kms: e.body.kms, frozen: k.A, past: [], results: [] }); if (E.canon(r.A) === E.canon(e.body.models.A) && E.canon(r.B) === E.canon(e.body.models.B)) s.gleich++; else { s.anders++; bad++; }
}
console.table(sum); process.exit(bad ? 1 : 0);
