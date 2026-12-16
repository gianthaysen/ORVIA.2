/* ORVIA · v8-463 — Standard-an-Schalter laufen nicht ab (Krankheits- und Zielanpassung im Plan).
   Befund: fuenf Minuten nach dem Laden meldete isEnabled() „aus", der Wochenplan eines kranken
   Nutzers zeigte wieder Kraft und Long Run.   node supabase/tests/flags_standard_on_v463_test.mjs */
import { existsSync, readFileSync } from 'node:fs'; import vm from 'node:vm'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url)); const APP = [join(H, '..', '..', 'app'), join(H, '..', '..')].find(p => existsSync(join(p, 'js', 'engine')));
const SRC = readFileSync(join(APP, 'js/engine/feature-flags.js'), 'utf8');
let pass = 0, fail = 0; const ok = (n, c) => { console.log((c ? '✅' : '❌') + ' ' + n); c ? pass++ : fail++; };
const store = new Map(); const S = 'absence_replanner', G = 'goal_plan_input', C = 'engine_v2_plan';
function boot(uid, answer) {
  const E = { now: 1e12, iv: null, l: {}, calls: 0, answer, online: true };
  const w = { console, Promise, JSON, setTimeout: () => 0, setInterval: f => { E.iv = f; return 1; }, navigator: { get onLine() { return E.online; } }, addEventListener: (t, f) => { E.l[t] = f; },
    document: { visibilityState: 'visible', addEventListener: (t, f) => { E.l[t] = f; } }, localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v) } };
  w.window = w; w.ORVIA = { clock: { now: () => E.now }, user: uid ? { id: uid } : null, sb: { from: () => ({ select: () => ({ eq: async () => { E.calls++; return E.answer(); } }) }) } };
  vm.createContext(w); vm.runInContext(SRC, w); E.F = w.ORVIA.featureFlags; E.O = w.ORVIA; return E;
}
const on = () => ({ data: [S, G, C].map(f => ({ flag: f, enabled: true })) }); const err = () => ({ data: null, error: new Error('x') });
let A = boot('U', on);
ok('A1 ohne je gelesene Antwort ist alles aus', !A.F.isEnabled(S) && !A.F.isEnabled(C));
await A.F.refresh({ force: true }); A.now += 6 * 60e3;
ok('A2 nach 6 Minuten: Krankheits- und Zielanpassung weiter an', A.F.isEnabled(S) && A.F.isEnabled(G));
ok('A3 nach 6 Minuten ohne Erneuerung: Canary-Schalter aus wie bisher', !A.F.isEnabled(C));
A.iv(); await new Promise(r => setTimeout(r, 5)); ok('A4 der Takt erneuert: Canary-Schalter wieder belegt an', A.F.isEnabled(C) && A.calls === 2);
A.now += 60e3; A.l.visibilitychange(); ok('A5 frischer Stand: Zurueckkehren fragt nicht erneut', A.calls === 2);
A.online = false; await A.F.refresh({ force: true }); ok('A6 Funkloch: Schutz bleibt, Canary aus', A.F.isEnabled(S) && !A.F.isEnabled(C));
A.online = true; A.answer = err; await A.F.refresh({ force: true }); ok('A7 Abfragefehler: Schutz bleibt, Canary aus', A.F.isEnabled(S) && !A.F.isEnabled(C));
let B = boot('U', err); ok('B1 Neustart ohne Netz: letzte Serverantwort gilt', B.F.isEnabled(S) && !B.F.isEnabled(C));
let X = boot('V', err); ok('B2 anderes Konto auf demselben Geraet erbt nichts', !X.F.isEnabled(S));
B.O.user = { id: 'V' }; ok('B3 Kontowechsel in der Sitzung: ebenso', !B.F.isEnabled(S));
B.O.user = { id: 'U' }; B.answer = () => ({ data: [{ flag: S, enabled: false }, { flag: G, enabled: true }] }); await B.F.refresh({ force: true });
ok('C1 ausdrueckliches Aus vom Server schaltet ab', !B.F.isEnabled(S) && B.F.isEnabled(G));
B = boot('U', err); ok('C2 … auch nach Neustart ohne Netz', !B.F.isEnabled(S) && B.F.isEnabled(G));
B.answer = () => ({ data: [] }); await B.F.refresh({ force: true }); ok('C3 geloeschte Zeile schaltet ab', !B.F.isEnabled(G));
B.answer = on; await B.F.refresh({ force: true }); B.F.killSwitch(); B.now += 10 * 60e3; B.iv(); await new Promise(r => setTimeout(r, 5));
ok('C4 Notschalter schaltet alles ab; der Takt schaltet nicht wieder ein', !B.F.isEnabled(S) && !B.F.isEnabled(C));
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
