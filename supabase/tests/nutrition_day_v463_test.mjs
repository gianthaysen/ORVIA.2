/* ORVIA · v8-463 — Ernaehrung am laufenden Tag
   K  Kalorienziel: Geraete-Zwischenstand ist kein Tagesumsatz     T  Tagestyp aus dem Plan (F04)
   P  Protein: kein Eintrag ist kein verfehltes Ziel (F05)
   node supabase/tests/nutrition_day_v463_test.mjs */
import { existsSync, readFileSync } from 'node:fs'; import vm from 'node:vm'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const H = dirname(fileURLToPath(import.meta.url)); const JS = [join(H, '..', '..', 'app', 'js'), join(H, '..', '..', 'js')].find(p => existsSync(join(p, 'nutrition.js')));
const R = f => readFileSync(join(JS, f), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const DAY = '2026-12-16'; let hm = '12:00', plan = [], state = 'GREEN';
const sb = { Date, Math, Object, Array, Number, JSON, isFinite, isNaN, parseInt, parseFloat, String, console: { log() {}, warn() {}, error() {} }, escH: String };
sb.window = sb; sb.globalThis = sb; sb.ORVIA = { i18n: { t: (k, p) => k + (p ? JSON.stringify(p) : '') } };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
sb.orviaNowMs = () => new Date(DAY + 'T' + hm).getTime(); sb.todayStr = d => iso(d || new Date(sb.orviaNowMs())); sb.dkey = o => { const d = new Date(DAY + 'T12:00'); d.setDate(d.getDate() + o); return iso(d); };
sb.PROFILE = { weightKg: 72, heightCm: 180, age: 22, sex: 'm', nutrition: {} }; sb.DB = {};
sb.activeWeekPlan = () => { const w = [[], [], [], [], [], [], []]; w[2] = plan; return w; };
sb.unitKind = u => u.k || 'easy'; sb.getDecision = () => ({ dayState: state });
vm.createContext(sb); for (const f of ['metrics/energy-expenditure-resolver.js', 'calc.js', 'nutrition.js', 'insights.js']) vm.runInContext(R(f), sb, { filename: f });
const prov = (total, rest, act) => { const m = v => ({ value: v, source: 'automatic', stale: false, metricDate: DAY }); sb._metricsResolved = { date: DAY, resolved: Object.assign({ total_kcal_provider: m(total) }, rest ? { resting_kcal: m(rest) } : {}, act ? { active_kcal: m(act) } : {}) }; };
const at = (t, total, rest) => { hm = t; prov(total, rest); return sb.nutToday().kcal; };
/* ruhiger Tag: 2.201 kcal, gleichmaessig */
const quiet = ['00:30', '06:00', '08:00', '12:00', '18:00', '23:30'].map(t => { const [h, m] = t.split(':').map(Number), f = (h * 60 + m) / 1440; return at(t, Math.round(2201 * f), Math.round(1740 * f)); });
ok('K1 ruhiger Tag: Ziel bleibt ueber den Tag gleich (±30 kcal), statt morgens auf den Grundumsatz zu fallen', quiet.every(k => Math.abs(k - 2201) <= 30), quiet.join(' · '));
ok('K2 Trainingstag: nach 700 kcal Training bis 12 Uhr steigt das Ziel entsprechend', Math.abs(at('12:00', 1100 + 700, 870) - 2901) <= 30, at('12:00', 1800, 870));
ok('K3 Anbieter meldet Grundumsatz schon fuer den ganzen Tag: nicht doppelt gezaehlt', Math.abs(at('08:00', 1740 + 60, 1740) - 2000) <= 60, at('08:00', 1800, 1740));
ok('K4 Tagesende: der gemessene Wert gilt', at('23:59', 2700, 1740) <= 2705 && at('23:59', 2700, 1740) >= 2700);
hm = '18:00'; prov(500, 435); sb._metricsResolved.providers = [{ last_sync_at: new Date(DAY + 'T06:00').toISOString() }];
ok('K5 alter Geraete-Stand (6 Uhr) um 18 Uhr: hochgerechnet ab 6 Uhr', Math.abs(sb.nutToday().kcal - 2150) <= 40, sb.nutToday().kcal);
sb._metricsResolved = null; hm = '08:00';
/* Tagestyp */
const T = (p, s, st) => { plan = p; state = st || 'GREEN'; sb.DB = { [DAY]: { sessions: s } }; return sb.dayTypeToday(); };
const run = k => ({ t: 'Laufen', k });
ok('T1 geplante Intervalle → Qualitaetstag (vorher Ruhetag)', T([run('interval')]) === 'quality');
ok('T2 geplanter Long Run → long; Kraft → strength; lockerer Lauf → easy', T([run('long')]) === 'long' && T([{ t: 'Gym' }]) === 'strength' && T([run('easy')]) === 'easy');
ok('T3 nichts geplant, nichts getan → Ruhetag', T([]) === 'rest');
ok('T4 Erledigtes gewinnt: Intervalle geplant, locker gelaufen → easy', T([run('interval')], { Laufen: { dist: 6, rpe: 3 } }) === 'easy');
ok('T5 Tagesentscheidung „Ersetzen": keine Vorbereitung auf die harte Einheit', T([run('interval')], null, 'ORANGE') === 'easy');
sb.pauseFor = () => ({ reason: 'Urlaub' }); ok('T6 Pause: Ruhetag', T([run('long')]) === 'rest'); delete sb.pauseFor;
/* Protein */
const P = vals => { sb.DB = {}; vals.forEach((v, i) => { sb.DB[sb.dkey(-i)] = { eve: v == null ? {} : { prot: v } }; }); return sb.nutWeekly(); };
let w = P([null, null, null, null, null, null, null]);
ok('P1 ohne Eintraege: keine Aussage, keine 0/7', w.loggedDays === 0 && sb.insProtein() === null && /keine_eintraege/.test(sb.nutProteinWeekText(w)));
w = P([60, null, 70]); ok('P2 zwei erfasste Tage reichen nicht fuer „selten"', sb.insProtein() === null && /"x":0,"y":2/.test(sb.nutProteinWeekText(w)));
P([60, 60, 70, 60, 150]); ok('P3 fuenf erfasste, einer getroffen: Hinweis mit richtigem Nenner', /"days":1,"logged":5/.test((sb.insProtein() || {}).reason || ''));
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
