/* ============================================================
   ORVIA · strength_progression — B-08
   ------------------------------------------------------------
   Band 1 verlangt: „Progressionsvorschlag je Satz; definierte Regelfälle
   (Steigerung, Stagnation, Deload) als Tests grün."

   Geprueft:
     A. Doppelte Progression — Obergrenze erreicht ⇒ Gewicht hoch, Wdh. zurueck
     B. Anstrengung deckelt: RIR 0 oder fehlende RIR ⇒ KEINE Steigerung
     C. Unter dem Bereich ⇒ Reduktion; innerhalb ⇒ halten + 1 Wdh.
     D. Stagnation ⇒ Deload, und erst ab dem Schwellwert
     E. Satzgenau: Saetze derselben Uebung koennen verschieden entscheiden
     F. Datenlücke ≠ Wert · Determinismus · Ladbarkeit (Vielfaches des Inkrements)

   node supabase/tests/strength_progression_test.mjs
   ============================================================ */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const _flat = join(HERE, '..', '..');
const APP = ([_flat, join(_flat, 'app'), join(_flat, '..', 'app')]
  .find(p => existsSync(join(p, 'js', 'engine', 'strength-progression.js'))) || _flat);
const P = require(join(APP, 'js/engine/strength-progression.js'));

let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i ? '  — ' + i : '')); c ? pass++ : fail++; };
const S = o => P.suggestSet(o);
const sess = (...sets) => ({ sets: sets.map((s, i) => Object.assign({ setNumber: i + 1 }, s)) });

console.log('\nA · Doppelte Progression');
{
  const r = S({ weight: 60, reps: 10, rir: 2 });
  ok('A1 Obergrenze + Reserve → Gewicht hoch', r.action === 'increase' && r.weight === 62.5, r.weight + '/' + r.action);
  ok('A2 … und Wiederholungen auf die Untergrenze zurück', r.reps === 6, String(r.reps));
  ok('A3 Grund benannt', r.reason === 'range_topped', r.reason);
  const r2 = S({ weight: 60, reps: 12, rir: 3, repRange: { min: 8, max: 12 }, increment: 5 });
  ok('A4 eigener Bereich und eigenes Inkrement werden geachtet',
    r2.weight === 65 && r2.reps === 8, r2.weight + ' x' + r2.reps);
  ok('A5 über der Obergrenze zählt wie erreicht', S({ weight: 60, reps: 14, rir: 2 }).action === 'increase');
}

console.log('\nB · Anstrengung deckelt die Steigerung');
{
  const r0 = S({ weight: 60, reps: 10, rir: 0 });
  ok('B1 RIR 0 → KEINE Steigerung, halten', r0.action === 'hold' && r0.weight === 60 && r0.reason === 'effort_capped', r0.reason);
  const ru = S({ weight: 60, reps: 10 });
  ok('B2 fehlende RIR → nicht raten, halten', ru.action === 'hold' && ru.reason === 'rir_unknown', ru.reason);
  ok('B3 RIR 1 reicht für die Steigerung', S({ weight: 60, reps: 10, rir: 1 }).action === 'increase');
}

console.log('\nC · Unterhalb und innerhalb des Bereichs');
{
  const u = S({ weight: 60, reps: 4, rir: 0 });
  ok('C1 unter der Untergrenze → Gewicht runter', u.action === 'reduce' && u.weight === 57.5 && u.reason === 'below_range', u.weight + '');
  ok('C2 … auf die Untergrenze der Wiederholungen', u.reps === 6);
  const w = S({ weight: 60, reps: 8, rir: 2 });
  ok('C3 innerhalb → Gewicht halten, eine Wdh. mehr', w.action === 'hold' && w.weight === 60 && w.reps === 9, w.reps + '');
  ok('C4 eine Wdh. mehr überschreitet die Obergrenze nie',
    S({ weight: 60, reps: 9, rir: 2, repRange: { min: 6, max: 10 } }).reps === 10);
  ok('C5 Gewicht wird nie negativ', S({ weight: 1, reps: 2, rir: 0 }).weight >= 0);
}

console.log('\nD · Stagnation und Deload');
{
  /* v8-483: rir 2 → 1. Mit zwei Wiederholungen Reserve gibt es keinen Grund zu reduzieren (siehe G). */
  const d = S({ weight: 60, reps: 8, rir: 1, stagnant: true });
  ok('D1 Stagnation → Deload', d.action === 'deload' && d.reason === 'stagnation');
  ok('D2 Deload ist konservativ (−10 %, naechste ladbare Stufe)', d.weight === 55, String(d.weight));
  /* v8-483: UMGEKEHRT. „Stagnation schlaegt die Steigerung“ war der bestaetigte Fehler: drei gute Einheiten am oberen Rand ergaben −10 %. */
  ok('D3 am oberen Rand gibt es keine Stagnation', S({ weight: 60, reps: 10, rir: 3, stagnant: true }).action === 'increase');

  const gleich = { weight: 60, reps: 8, rir: 2 };
  const h3 = [sess(gleich), sess(gleich), sess(gleich)];
  ok('D4 drei gleiche Einheiten → stagniert', P.isStagnant(h3, 1) === true);
  ok('D5 zwei gleiche Einheiten → NOCH KEINE Aussage', P.isStagnant(h3.slice(0, 2), 1) === false);
  const h3b = [sess(gleich), sess({ weight: 60, reps: 9, rir: 2 }), sess(gleich)];
  ok('D6 eine Änderung dazwischen → nicht stagniert', P.isStagnant(h3b, 1) === false);
  ok('D7 eigener Schwellwert wird geachtet', P.isStagnant(h3.slice(0, 2), 1, 2) === true);
  ok('D8 fehlende Werte gelten nicht als Stagnation',
    P.isStagnant([sess({ reps: 8 }), sess({ reps: 8 }), sess({ reps: 8 })], 1) === false);
}

console.log('\nE · Satzgenau — der Kern von B-08');
{
  const r = P.suggest({ history: [sess(
    { weight: 60, reps: 10, rir: 2 },       /* Satz 1: steigern */
    { weight: 60, reps: 8, rir: 1 },        /* Satz 2: halten   */
    { weight: 60, reps: 4, rir: 0 })] });   /* Satz 3: reduzieren */
  ok('E1 drei Sätze, drei verschiedene Entscheidungen',
    r.perSet.map(s => s.action).join(',') === 'increase,hold,reduce', r.perSet.map(s => s.action).join(','));
  ok('E2 Satznummern bleiben erhalten', r.perSet.map(s => s.setNumber).join(',') === '1,2,3');
  /* Stagnation wird JE SATZNUMMER bestimmt, nicht für die ganze Übung. */
  const g = { weight: 60, reps: 8, rir: 1 };
  const hist = [sess(g, { weight: 60, reps: 8, rir: 2 }), sess(g, { weight: 60, reps: 9, rir: 2 }), sess(g, { weight: 60, reps: 10, rir: 2 })];
  const r2 = P.suggest({ history: hist });
  ok('E3 stagnierender Satz 1 → Deload, fortschreitender Satz 2 nicht',
    r2.perSet[0].action === 'deload' && r2.perSet[1].action !== 'deload',
    r2.perSet.map(s => s.action).join(','));
}

console.log('\nF · Datenlücke, Ladbarkeit, Determinismus');
{
  ok('F1 fehlendes Gewicht → keine Empfehlung', S({ reps: 8, rir: 2 }).action === 'none' && S({ reps: 8 }).reason === 'no_data');
  ok('F2 fehlende Wiederholungen → keine Empfehlung', S({ weight: 60 }).reason === 'no_data');
  ok('F3 unsinniger Bereich → range_invalid', S({ weight: 60, reps: 8, repRange: { min: 10, max: 5 } }).reason === 'range_invalid');
  ok('F4 leere Historie → no_history', P.suggest({ history: [] }).reason === 'no_history');
  ok('F5 ohne Argumente kein Wurf', P.suggest().reason === 'no_history' && S().reason === 'no_data');
  /* Jede Empfehlung muss ein Vielfaches des Inkrements sein — sonst nicht ladbar. */
  const alle = [S({ weight: 61.3, reps: 10, rir: 2 }), S({ weight: 61.3, reps: 4, rir: 0 }), S({ weight: 61.3, reps: 8, rir: 1, stagnant: true })];
  ok('F6 jede geänderte Last ist ein Vielfaches von 2,5',
    alle.every(x => x.weight == null || Math.abs(Math.round(x.weight / 2.5) * 2.5 - x.weight) < 1e-9),
    alle.map(x => x.weight).join(','));
  const a = JSON.stringify(P.suggest({ history: [sess({ weight: 60, reps: 10, rir: 2 })] }));
  ok('F7 deterministisch', a === JSON.stringify(P.suggest({ history: [sess({ weight: 60, reps: 10, rir: 2 })] })));
}

console.log('\nG · v8-483: bestaetigte Fehler und neue Regeln');
{
  const R = { min: 8, max: 12 }, H = (n, x) => Array.from({ length: n }, (_, i) => Object.assign({ date: '2026-12-0' + (1 + i * 3) }, sess(x))), one = o => P.suggest(Object.assign({ repRange: R, today: '2026-12-10' }, o)), f = o => one(o).perSet[0];
  ok('G1 dreimal 55 × 12 ohne Reserve-Angabe → halten, nie reduzieren', f({ history: H(3, { weight: 55, reps: 12 }) }).weight === 55 && one({ history: H(3, { weight: 55, reps: 12 }) }).notes.includes('effort_missing'));
  ok('G2 dreimal 55 × 12 mit 3 in Reserve → 57,5 × 8', f({ history: H(3, { weight: 55, reps: 12, rir: 3 }) }).weight === 57.5);
  ok('G3 dreimal 2,5 × 10 → nie 0 kg', f({ history: H(3, { weight: 2.5, reps: 10, rir: 0 }) }).weight === 2.5);
  ok('G4 Stillstand im Bereich ohne Reserve-Angabe → keine Reduktion aus fehlenden Daten', f({ history: H(3, { weight: 55, reps: 10 }) }).action === 'hold');
  ok('G5 RPE 8 zaehlt wie zwei in Reserve, RPE 5 wie unbekannt', f({ history: H(1, { weight: 55, reps: 12, rpe: 8 }) }).action === 'increase' && f({ history: H(1, { weight: 55, reps: 12, rpe: 5 }) }).reason === 'rir_unknown');
  const dip = [Object.assign({ date: '2026-12-01' }, sess({ weight: 55, reps: 10, rir: 2 })), Object.assign({ date: '2026-12-04' }, sess({ weight: 55, reps: 7, rir: 0 }))];
  ok('G6 ein schwacher Tag → Gewicht halten, der zweite → eine Stufe runter', f({ history: dip }).weight === 55 && f({ history: dip.concat([Object.assign({ date: '2026-12-07' }, sess({ weight: 55, reps: 7, rir: 0 }))]) }).weight === 52.5);
  ok('G7 Kurzhantel 14/16 → Schritt 2 aus der Historie', f({ history: [Object.assign({ date: '2026-12-01' }, sess({ weight: 14, reps: 12, rir: 2 })), Object.assign({ date: '2026-12-04' }, sess({ weight: 16, reps: 14, rir: 2 }))] }).weight === 18);
  ok('G8 Sprung ueber 10 % → erst mehr Wiederholungen', f({ history: H(1, { weight: 10, reps: 12, rir: 2 }) }).reason === 'step_large' && f({ history: H(1, { weight: 10, reps: 14, rir: 2 }) }).weight === 12.5);
  ok('G9 Klimmzug ohne Gewicht: Wdh, dann Zusatzgewicht', f({ kind: 'bodyweight', history: H(1, { reps: 9, rir: 2 }) }).reps === 10 && f({ kind: 'bodyweight', history: H(1, { reps: 12, rir: 2 }) }).weight === 2.5);
  ok('G10 unterstuetzt: besser = weniger Hilfe', f({ kind: 'assisted', history: H(1, { weight: 20, reps: 12, rir: 2 }) }).weight === 17.5 && f({ kind: 'assisted', history: H(1, { weight: 20, reps: 6, rir: 0 }) }).weight === 22.5);
  ok('G11 Pause 25 Tage −10 %, 70 Tage −20 %, 10 Tage nichts', P.suggest({ repRange: R, today: '2026-12-26', history: H(1, { weight: 100, reps: 10, rir: 2 }) }).perSet[0].weight === 90 && P.suggest({ repRange: R, today: '2027-02-09', history: H(1, { weight: 100, reps: 10, rir: 2 }) }).perSet[0].weight === 80 && f({ history: H(1, { weight: 100, reps: 10, rir: 2 }) }).weight === 100);
  ok('G12 Stillstand bei mehr Ausdauer → halten', f({ endurance: 'up', history: H(3, { weight: 55, reps: 10, rir: 1 }) }).reason === 'endurance' && f({ history: H(3, { weight: 55, reps: 10, rir: 1 }) }).action === 'deload');
  ok('G13 eigene Vorgaben gewinnen', f({ prefs: { hold: true }, history: H(1, { weight: 55, reps: 12, rir: 3 }) }).weight === 55 && f({ prefs: { step: 5 }, history: H(1, { weight: 57.5, reps: 12, rir: 3 }) }).weight === 62.5);
  ok('G14 Abfall im letzten Satz wird benannt', one({ history: [Object.assign({ date: '2026-12-01' }, sess({ weight: 55, reps: 12, rir: 1 }, { weight: 55, reps: 8, rir: 0 }))] }).notes.includes('set_fatigue'));
  /* Unabhaengige Probe: ein simulierter Sportler mit echtem Maximum, das der Vorschlag nie sieht. 40 Einheiten, ohne Deckel, ohne Spirale. */
  let cap = 80, w = 50, reps = 8, hist = [], worst = 0, lo = 1e9; for (let i = 0; i < 40; i++) { const can = Math.floor(30 * (cap / w - 1)), done = Math.min(reps, Math.max(1, can)); hist.push(Object.assign({ date: new Date(Date.UTC(2026, 0, 5 + i * 4)).toISOString().slice(0, 10) }, sess({ weight: w, reps: done, rir: Math.max(0, Math.min(5, can - done)) }))); cap *= 1.003; const n = P.suggest({ repRange: R, history: hist.slice(-6), today: new Date(Date.UTC(2026, 0, 9 + i * 4)).toISOString().slice(0, 10) }).perSet[0]; worst = Math.max(worst, n.weight / w); w = n.weight; reps = n.reps; lo = Math.min(lo, w); }
  ok('G15 40 Einheiten: Gewicht folgt der Leistung, kein Absturz, kein Sprung ueber 10 %', lo >= 47.5 && w >= 55 && w <= cap / (1 + 8 / 30) + 2.5 && worst <= 1.1, w + ' kg bei Maximum ' + cap.toFixed(1));
}

console.log('\n' + '─'.repeat(60));
console.log('strength_progression: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail === 0 ? 0 : 1);
