/* ORVIA · v8-466 — die echte App: Score aus Uhrdaten ohne Check-in, Angaben kommen dazu
   node supabase/tests/watch_score_v466_e2e_test.mjs */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const H = path.dirname(fileURLToPath(import.meta.url));
const ROOT = [path.join(H, '..', '..', 'app'), path.join(H, '..', '..')].find(p => fs.existsSync(path.join(p, 'index.html')) && fs.existsSync(path.join(p, 'js', 'ui.js')));
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('⏭️  ÜBERSPRUNGEN — Playwright fehlt'); process.exit(2); }
const PW = await import('./_pw-chrome.mjs');
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null && i !== '' ? '  — ' + i : '')); c ? pass++ : fail++; };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; if (p === '/env.js') { r.writeHead(200, { 'content-type': mime['.js'] }); return r.end(''); }
  const f = path.join(ROOT, path.normalize(p)); if (p === '/sw.js' || !f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const B = await PW.launchOrSkip(chromium, {});
const ctx = await B.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' }); const foreign = [];
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { foreign.push(new URL(r.request().url()).host); return r.abort(); });
await ctx.addInitScript(() => { const T = new Date('2026-12-16T09:00:00+01:00').getTime() - Date.now(), D = Date; const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + T)) : new D(D.now() + T).toString(); };
  N.now = () => D.now() + T; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N;
  localStorage.setItem('orvia_profile_v1', JSON.stringify({ v: 3, name: 'Test', sex: 'm', age: 22, heightCm: 180, weightKg: 72, primaryGoal: 'marathon', constraintsAcknowledgedAt: '2026-12-01T00:00:00Z',
    sports: [{ sportId: 'running', role: 'primary', level: 'intermediate', sessionsPerWeek: 4, includeInPlan: true, activeInApp: true }], goals: [] }));
  localStorage.setItem('gian_checkins_v2', JSON.stringify({ _v: 4 })); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900);
await pg.evaluate(() => { document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} });
/* Server-Antwort der Metriktabelle: 30 Naechte, kein einziger Check-in */
const setup = (o) => pg.evaluate(async (o) => { const rows = [], add = (d, t, v) => rows.push({ id: d + t, metric_type: t, metric_date: d, measured_at: d + 'T06:00:00Z', source_type: 'garmin', validity: 'valid', is_manual_override: false, [typeof v === 'string' ? 'value_text' : 'value_numeric']: v });
  for (let n = o.from || 0; n < 30; n++) { const k = dkey(-n), j = n % 3, t = n === 0 ? o.today || {} : {}; add(k, 'sleep_duration_min', t.sleep || 440 + j * 5); add(k, 'sleep_score', t.score || 82); add(k, 'sleep_deep_min', 80); add(k, 'sleep_rem_min', 95); add(k, 'sleep_need_min', 450);
    add(k, 'resting_hr', t.rhr || 49 + j); add(k, 'hrv_ms', t.hrv || 60 + j * 2); add(k, 'body_battery', t.bb || 82); add(k, 'stress_avg', t.stress || 24); add(k, 'respiration_avg', t.resp || 13 + j * .2); }
  ORVIA.user = { id: 'u1' }; ORVIA.repos.metrics.listRecent = async () => ({ success: true, data: rows }); const r = await ORVIA.watchDay.refresh({ force: true }); invalidateDecision(); renderDay(); await new Promise(r => setTimeout(r, 400)); return r; }, o || {});
const read = () => pg.evaluate(() => { invalidateDecision(); const d = getDecision(); return d && { s: d.score, r: d._r.score, st: d.dayState, parts: d._r.parts.map(p => p[0]), b: d.basis, why: d.readinessReasons, ex: d.subscores.execution.value }; });
ok('N1 ohne Uhr und Check-in kein Score', await read() === null);
await setup({ from: 1 }); ok('N2 nur Werte bis gestern: noch kein heutiger Score', await read() === null);
ok('N3 … gestern hat trotzdem einen Score', await pg.evaluate(() => readinessOf(dkey(-1)) > 0));
await setup(); const good = await read(); const ht = await pg.evaluate(() => document.getElementById('tab-heute').innerText);
ok('W1 Score ohne Check-in', good && good.s > 0 && good.b.watchOnly, JSON.stringify(good));
ok('W2 HRV, Schlaf, Ruhepuls, Stress, Body Battery, Atmung rechnen mit', ['HRV', 'Schlaf-Score (Gerät)', 'Schlaf-Konto', 'Ruhepuls', 'Stress', 'Body Battery', 'Atemfrequenz'].every(x => good.parts.includes(x)), good.parts.join(','));
ok('W3 Schmerz und Befinden nicht erfunden', !good.parts.includes('Schmerz') && !good.parts.includes('Befinden') && good.why.some(x => /nicht angegeben/.test(x)));
ok('W4 Anzeige nennt die Quelle und die Zahl', /Score aus deiner Uhr/.test(ht) && ht.includes(String(good.s)) && !/Wartet auf Uhrdaten/.test(ht));
ok('W5 kein Check-in angelegt', await pg.evaluate(() => !Object.keys(DB).some(k => DB[k] && DB[k].morning)));
ok('W6 jeder der letzten 14 Tage hat einen Score', await pg.evaluate(() => [...Array(14)].every((_, i) => readinessOf(dkey(-i)) > 0)));
await setup({ today: { sleep: 290, score: 45, rhr: 60, hrv: 38, bb: 35, stress: 55, resp: 16 } }); const bad = await read();
ok('V1 schlechte Nacht senkt Score und Tagesentscheidung', bad.s < good.s - 20 && bad.st !== 'GREEN', good.s + ' ' + good.st + ' → ' + bad.s + ' ' + bad.st);
ok('V2 vergangene Tage aendern sich durch heute nicht', await pg.evaluate(() => Calc.readiness(dayMorning(dkey(-3)), recoveryCtx(dkey(-3))).parts.find(p => p[0] === 'Schlaf-Score (Gerät)')[1] === 82));
await setup(); const add = await pg.evaluate(() => { entry(todayStr()).morning = { knee: 6, feel: 4, ill: false }; invalidateDecision(); const d = getDecision(); return { s: d.score, st: d.dayState, parts: d._r.parts.map(p => p[0]), w: d.basis.watchOnly }; });
ok('Z1 Schmerz und Befinden werden zusaetzlich eingerechnet', add.s < good.s && add.st !== 'GREEN' && add.parts.includes('Schmerz') && add.parts.includes('Befinden') && add.parts.includes('HRV') && !add.w, good.s + ' → ' + add.s + ' ' + add.st);
const ill = await pg.evaluate(() => { delete DB[todayStr()]; entry(dkey(-1)).morning = { knee: 0, ill: true }; invalidateDecision(); renderDay(); const d = getDecision(); return { st: d.dayState, t: document.getElementById('checkinCompact').innerText }; });
ok('Z2 gestern krank, heute kein Check-in: kein gruenes Licht, sichtbar begruendet', ill.st !== 'GREEN' && /von gestern gilt weiter/.test(ill.t), ill.st + ' ' + ill.t);
const other = await pg.evaluate(() => { ORVIA.user = { id: 'u2' }; invalidateDecision(); DB = { _v: 4 }; return getDecision(); }); ok('K1 anderes Konto sieht keine Werte', other === null);
const off = await pg.evaluate(async () => { ORVIA.user = { id: 'u1' }; ORVIA.repos.metrics.listRecent = async () => ({ success: false }); await ORVIA.watchDay.refresh({ force: true }); invalidateDecision(); return getDecision().score; }); ok('O1 ohne Netz bleibt der geladene Score', off === good.s, off);
if (process.env.SHOT) { await pg.evaluate(() => renderDay()); await pg.waitForTimeout(400); await pg.evaluate(() => document.querySelectorAll('.orvia-gate,.auth-overlay').forEach(e => e.remove())); await pg.screenshot({ path: process.env.SHOT }); }
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
