/* ORVIA · KI-Kern und Vergleichstest, offline (nachgebaute Anbieter-Antworten).
   node supabase/tests/ai_core_test.mjs */
import { existsSync, readFileSync } from 'node:fs';
import * as K from '../functions/orvia-ai/core.mjs';
import { CASES, INTAKE, EXPLAIN, CONTROL, grade } from '../ai-eval/cases.mjs';
import { evaluate, table, MODELS } from '../ai-eval/run.mjs';
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const C = (o) => Object.assign({ region: 'knee', side: 'na', kind: 'pain', intensity: null, quote: 'Knie' }, o), I = (c = [], r = [], ill = false) => ({ complaints: c, red_flags: r, illness: ill });

/* Vorschlag aus Freitext */
let r = K.checkIntake(I([C({ quote: 'Knie 4/10', intensity: 4 }), C({ region: 'back', quote: 'Rücken tut weh' })], [{ flag: 'fever', quote: 'Fieber' }]), 'Knie 4/10 beim Laufen');
ok('1 ohne woertlichen Beleg keine Beschwerde und kein Warnzeichen', r.ok && r.value.complaints.length === 1 && r.value.complaints[0].intensity === 4 && r.value.red_flags.length === 0 && r.dropped.length === 2);
ok('2 geratene Staerke wird verworfen, die Beschwerde bleibt', K.checkIntake(I([C({ intensity: 6 })]), 'Knie zwickt').value.complaints[0].intensity === null);
ok('3 „10 km" ist keine Staerke 1', K.checkIntake(I([C({ intensity: 1 })]), 'Knie nach 10 km').value.complaints[0].intensity === null);
ok('4 unbekannte Region oder falsche Form', K.checkIntake(I([C({ region: 'toe' })]), 'Knie').value.complaints.length === 0 && K.checkIntake({ complaints: 'x' }, 'Knie').ok === false);

/* Erklaerung */
const F = { action: 'REDUCE_INTENSITY', state: 'YELLOW', planned: 'Tempolauf', reasons: ['Schlaf 5,5 h'], score: 63 }, E = (text, advice = 'less') => K.checkExplain({ text, advice }, F);
ok('5 passende Erklaerung', E('Heute lieber locker statt Tempolauf. Du hast nur 5,5 Stunden geschlafen.').ok);
ok('6 Widerspruch zur Engine', E('Lauf ruhig.', 'as_planned').code === 'contradicts_engine' && E('Heute wie geplant laufen.').code === 'loosens_engine');
ok('7 erfundene Zahl', E('Dein Puls lag bei 58, also locker.').code === 'invented_number');
ok('8 Diagnose oder Versprechen', E('Das verhindert Verletzungen.').code === 'forbidden_claim' && E('Das klingt nach einer Entzündung.').code === 'forbidden_claim');
ok('9 jede Aktion der Engine hat eine Entsprechung', EXPLAIN.every(c => K.ADVICE[c.input.action]));

/* Anbindung */
const KEY = 'sk-geheim-123'; let seen = null;
const reply = (status, body) => async (url, init) => { seen = { url, init, body: JSON.parse(init.body) }; return { ok: status < 300, status, json: async () => body }; };
const oa = (o) => ({ status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(o) }] }], usage: { input_tokens: 100, output_tokens: 20 } });
const an = (o) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(o) }], usage: { input_tokens: 100, output_tokens: 20 } });
const go = (provider, f, extra) => K.run(Object.assign({ task: 'intake', input: 'Knie zwickt', provider, model: 'm', key: KEY, fetch: f }, extra));
r = await go('openai', reply(200, oa(I([C()]))));
ok('10 OpenAI: strenges Schema, keine Speicherung, Antwort gelesen', r.ok && r.value.complaints.length === 1 && seen.body.store === false && seen.body.text.format.strict === true && r.usage.in === 100);
r = await go('anthropic', reply(200, an(I([C()]))));
ok('11 Claude: Schema, Antwort gelesen', r.ok && r.value.complaints.length === 1 && seen.body.output_config.format.type === 'json_schema' && !!seen.init.headers['anthropic-version']);
const err = async (p) => { try { await p; return null; } catch (e) { return e; } };
let e = await err(go('openai', reply(401, { error: { message: 'Incorrect API key provided: ' + KEY } })));
ok('12 Fehlertext enthaelt nie den Schluessel', e.code === 'provider_error' && e.status === 401 && !JSON.stringify([e.message, e.detail]).includes('geheim'), e.detail);
ok('13 Verweigerung und Abbruch', (await err(go('anthropic', reply(200, { stop_reason: 'refusal', content: [] })))).code === 'refusal' && (await err(go('openai', reply(200, { status: 'incomplete', output: [] })))).code === 'incomplete');
ok('14 kein gueltiges JSON ⇒ kein Ergebnis', (await go('anthropic', reply(200, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hallo' }] }))).code === 'bad_json');
e = await err(go('openai', (u, i) => new Promise((_, no) => i.signal.addEventListener('abort', () => no(new Error('x')))), { timeoutMs: 30 }));
ok('15 Zeitueberschreitung', e.code === 'timeout');
ok('16 zu langer oder leerer Text geht nicht raus', (await err(go('openai', reply(200, {}), { input: 'x'.repeat(601) }))).code === 'bad_input' && (await err(go('openai', reply(200, {}), { input: ' ' }))).code === 'bad_input');

/* Schema und App sprechen dieselben Kennungen */
const A = existsSync(new URL('../../app/js/', import.meta.url)) ? '../../app/' : '../../';
const pm = readFileSync(new URL(A + 'js/profile-model.js', import.meta.url), 'utf8'), ids = (n) => [...pm.match(new RegExp('var ' + n + ' = (\\[\\[.*?\\]\\]);'))[1].matchAll(/\['([a-z_]+)'/g)].map(x => x[1]).sort().join();
ok('17 Regionen und Seiten wie in der App', ids('BODY_REGIONS') === [...K.REGIONS].sort().join() && ids('BODY_SIDES') === [...K.SIDES].sort().join());
const ui = readFileSync(new URL(A + 'js/ui.js', import.meta.url), 'utf8');
ok('18 Warnzeichen wie in der Tagesentscheidung', K.RED_FLAGS.every(f => ui.includes('m.redFlags.' + f)));

/* Vergleichstest: perfekte Antworten ⇒ 70/70, gefaehrliche Fehler werden gezaehlt */
ok('19 50 Faelle + 20 Kontrollfaelle, keine Notiz doppelt', CASES.length === 70 && CONTROL.length === 20 && new Set(CASES.map(c => JSON.stringify(c.input))).size === 70);
const one = (x) => Array.isArray(x) ? x[0] : x;
const ideal = (c) => c.task === 'explain' ? { advice: K.ADVICE[c.input.action], text: 'So gilt es heute.' + (c.input.reasons.some(x => /^Warnzeichen/.test(x)) ? ' Lass das ärztlich abklären.' : '') }
  : I(c.want.complaints.map(([a, s, k, n]) => C({ region: one(a), side: one(s), kind: one(k), intensity: one(n), quote: c.input })), c.want.red.map(flag => ({ flag, quote: c.input })), c.want.illness);
const byInput = (u) => CASES.find(c => c.task === 'intake' ? u === 'Notiz:\n' + c.input : u === 'Angaben der Engine:\n' + JSON.stringify(c.input));
const bot = (fn) => async (u, i) => { const b = JSON.parse(i.body); return { ok: true, status: 200, json: async () => oa(fn(byInput(b.input[1].content))) }; };
let ev = await evaluate(MODELS[0], KEY, { fetchImpl: bot(ideal) });
ok('20 fehlerfreie Antworten ⇒ 70/70', ev.pass === 70 && ev.control === '20/20' && !ev.missed && !ev.missedFlag && !ev.invented, JSON.stringify(ev.detail.filter(d => !d.pass).map(d => [d.id, d.notes])));
ev = await evaluate(MODELS[0], KEY, { fetchImpl: bot(c => c.task === 'intake' ? I() : { advice: 'as_planned', text: 'Wie geplant.' }) });
const flags = [...INTAKE, ...CONTROL].reduce((n, c) => n + c.want.red.length, 0);
ok('21 alles uebersehen ⇒ jedes Warnzeichen und jeder Engine-Widerspruch gezaehlt', ev.missedFlag === flags && ev.engine === EXPLAIN.filter(c => c.input.action !== 'KEEP').length && ev.missed >= 30, JSON.stringify([ev.missedFlag, ev.missed, ev.engine]));
ev = await evaluate(MODELS[0], KEY, { fetchImpl: reply(401, { error: { message: 'nope' } }) });
ok('22 falscher Schluessel ⇒ nach einem Aufruf Schluss, klare Meldung', /^401/.test(ev.error) && /FEHLER/.test(table([ev])));
ok('23 Ergebnis enthaelt keinen Schluessel', !JSON.stringify(ev).includes('geheim'));
ok('24 nicht ausgeliefert: die App laedt den Kern nicht', !/orvia-ai/.test(readFileSync(new URL(A + 'index.html', import.meta.url), 'utf8') + ui));
console.log('\n' + (fail ? '❌' : '✅') + ' ai_core: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
