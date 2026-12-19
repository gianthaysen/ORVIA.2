/* ORVIA · evidence_sim (v8-485) — 16 Wochen in der echten App mit allen Stoerfaellen gedraengt. Der volle Lauf (12 und 24 Monate):
   node supabase/tests/sim/evidence.mjs hm 52   ·   node supabase/tests/sim/evidence.mjs triathlet 104 */
import { createRequire } from 'node:module'; try { createRequire(import.meta.url)('playwright'); } catch (e) { console.log('⏭️  ÜBERSPRUNGEN — playwright fehlt'); process.exit(2); }
const { evidenceRun, judge } = await import('./sim/evidence.mjs'); let fail = 0, n = 0; for (const [t, c, i] of judge(await evidenceRun('hm', 16))) { console.log((c ? '✅ ' : '❌ ') + t + (c ? '' : '  — ' + JSON.stringify(i || null).slice(0, 500))); n++; if (!c) fail++; }
console.log('\nevidence_sim_v485_e2e: ' + (n - fail) + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
