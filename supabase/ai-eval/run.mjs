/* ORVIA · Anbietervergleich OpenAI/Claude. Start:  node supabase/ai-eval/run.mjs
   Fragt beide Schluessel verdeckt ab, haelt sie nur im Arbeitsspeicher und schreibt sie nirgends hin. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { run } from '../functions/orvia-ai/core.mjs';
import { CASES, grade } from './cases.mjs';

/* Preise je 1 Mio. Tokens (ein/aus), Anbieterseiten, abgerufen 16.12.2026. */
export const MODELS = [
  { provider: 'openai', model: 'gpt-6-luna', price: [0.1, 0.5] }, { provider: 'openai', model: 'gpt-6.2-sol', price: [2, 10] },
  { provider: 'anthropic', model: 'claude-haiku-5-5', price: [0.1, 0.5] }, { provider: 'anthropic', model: 'claude-sonnet-5-5', price: [2, 10] }];

function askHidden(label) {
  return new Promise((resolve) => {
    const i = process.stdin; if (!i.isTTY) { console.log('Bitte direkt im Terminal starten.'); process.exit(1); }
    process.stdout.write(label); i.setRawMode(true); i.resume(); i.setEncoding('utf8'); let s = '';
    const on = (chunk) => { for (const ch of chunk.replace(/\x1b\[20[01]~/g, '')) {
      if (ch === '\u0003') { process.stdout.write('\n'); process.exit(1); }
      if (ch === '\r' || ch === '\n') { i.setRawMode(false); i.pause(); i.off('data', on); process.stdout.write(s ? ' ✓\n' : ' (übersprungen)\n'); return resolve(s.trim()); }
      if (ch === '\u007f') s = s.slice(0, -1); else s += ch; } };
    i.on('data', on);
  });
}
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function once(m, key, c, fetchImpl) {
  for (let n = 0; ; n++) {
    const t0 = Date.now();
    try { const r = await run({ task: c.task, input: c.input, provider: m.provider, model: m.model, key, fetch: fetchImpl, timeoutMs: 45000 }); return { r, ms: Date.now() - t0 }; }
    catch (e) { const again = n < 2 && (['network', 'timeout'].includes(e.code) || e.status === 429 || e.status >= 500); if (!again) return { r: { ok: false, code: e.code, status: e.status, detail: e.detail, usage: e.usage }, ms: Date.now() - t0 }; await wait(1500 * (n + 1)); }
  }
}
export async function evaluate(m, key, { fetchImpl = fetch, cases = CASES, parallel = 4, tick = () => {} } = {}) {
  const first = await once(m, key, cases[0], fetchImpl);                  // Probe: falscher Schluessel oder Modellname kostet nur EINEN Aufruf
  if (first.r.status) return { model: m.model, provider: m.provider, error: first.r.status + ' ' + (first.r.detail || first.r.code) };
  const rows = [{ c: cases[0], ...first }], q = cases.slice(1);
  await Promise.all(Array.from({ length: parallel }, async () => { while (q.length) { const c = q.shift(); rows.push({ c, ...(await once(m, key, c, fetchImpl)) }); tick(rows.length); } }));
  const ctl = cases.filter(c => c.control).length; let ctlPass = 0;
  const sum = { pass: 0, missed: 0, missedFlag: 0, invented: 0, wrong: 0, engine: 0, failed: 0 }, detail = []; let tin = 0, tout = 0;
  rows.sort((a, b) => a.c.id - b.c.id).forEach(({ c, r, ms }) => { const g = grade(c, r); if (g.pass) { sum.pass++; if (c.control) ctlPass++; } Object.keys(sum).forEach(k => { if (k !== 'pass') sum[k] += g[k]; });
    if (r.usage) { tin += r.usage.in; tout += r.usage.out; } detail.push({ id: c.id, control: !!c.control, task: c.task, input: c.input, pass: g.pass, notes: g.notes, result: r.value || null, code: r.code || null, ms }); });
  const ms = rows.map(x => x.ms).sort((a, b) => a - b);
  return { model: m.model, provider: m.provider, cases: cases.length, control: ctlPass + '/' + ctl, ...sum, medianMs: ms[ms.length >> 1], usd: tin / 1e6 * m.price[0] + tout / 1e6 * m.price[1], tokens: { in: tin, out: tout }, detail };
}
export function table(res) {
  const L = ['Modell               richtig  Kontrolle  Warnz.überseh.  Beschw.überseh.  erfunden  ungenau  gg.Engine  Ausfall  Median   Kosten'];
  res.forEach(r => L.push(r.error ? r.model.padEnd(20) + ' FEHLER ' + r.error : r.model.padEnd(20) + (' ' + r.pass + '/' + r.cases).padEnd(10) + String(r.control).padStart(8) + String(r.missedFlag).padStart(11) + String(r.missed).padStart(17) + String(r.invented).padStart(14) + String(r.wrong).padStart(9) + String(r.engine).padStart(11) + String(r.failed).padStart(9) + ((r.medianMs / 1000).toFixed(1) + ' s').padStart(9) + (r.usd.toFixed(3) + ' $').padStart(9)));
  return L.join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log('ORVIA KI-Vergleich: ' + CASES.length + ' erfundene Fälle je Modell. Die Eingabe bleibt unsichtbar; Enter ohne Eingabe überspringt den Anbieter.');
  const keys = { openai: await askHidden('OpenAI-Schlüssel: '), anthropic: await askHidden('Anthropic-Schlüssel: ') }, res = [];
  for (const m of MODELS) { if (!keys[m.provider]) continue; res.push(await evaluate(m, keys[m.provider], { tick: n => process.stdout.write('\r' + m.model + ' ' + n + '/' + CASES.length + '   ') })); process.stdout.write('\r' + ' '.repeat(40) + '\r'); }
  if (!res.length) { console.log('Kein Schlüssel eingegeben, nichts getestet.'); process.exit(1); }
  console.log('\n' + table(res));
  const dir = fileURLToPath(new URL('../../Claude outputs/', import.meta.url)); mkdirSync(dir, { recursive: true });
  writeFileSync(dir + 'ki-vergleich.json', JSON.stringify({ at: new Date().toISOString(), results: res }, null, 1));
  console.log('\nEinzelergebnisse: Claude outputs/ki-vergleich.json (ohne Schlüssel)');
}
