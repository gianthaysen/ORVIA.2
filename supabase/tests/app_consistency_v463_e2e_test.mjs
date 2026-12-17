/* ORVIA · v8-463 — die echte App (index.html): Start, Plan, Analyse sagen dasselbe
   S Startreihenfolge  K Krankheit bleibt im Plan  W eine Wochenzaehlung, Einheiten = Wochenziel
   D vier Distanzen, vier Umfaenge  A Anzeige  F keine fremden Server beim Start
   node supabase/tests/app_consistency_v463_e2e_test.mjs */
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
/* feste Uhr: Mittwoch, 16.12.2026 */
await ctx.addInitScript(() => { const T = new Date('2026-12-16T09:00:00+01:00').getTime() - Date.now(), D = Date; const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + T)) : new D(D.now() + T).toString(); };
  N.now = () => D.now() + T; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N;
  if (localStorage.getItem('orvia_profile_v1')) return; const d = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.toLocaleDateString('sv'); };
  localStorage.setItem('orvia_profile_v1', JSON.stringify({ v: 3, name: 'Test', sex: 'm', age: 22, heightCm: 180, weightKg: 72, primaryGoal: 'marathon',
    sports: [{ sportId: 'running', role: 'primary', level: 'intermediate', sessionsPerWeek: 4, includeInPlan: true, activeInApp: true }, { sportId: 'gym', role: 'secondary', level: 'intermediate', sessionsPerWeek: 2, includeInPlan: true, activeInApp: true }],
    goals: [{ id: 'g1', category: 'marathon', title: 'Marathon', status: 'active', priority: 1, targetDate: '2027-04-18', targetValue: 12600, unit: 's', metricType: 'time' }], constraintsAcknowledgedAt: '2026-12-01T00:00:00Z' }));
  const db = { _v: 4 }; for (let n = 0; n < 42; n++) { const k = d(n), w = new Date(k + 'T12:00').getDay(), e = { date: k, morning: { sleepMin: 444, sleepQ: 7, feel: 7, doms: 2, stress: 'Low', weight: 72 } };
    if (n && [2, 4, 6].includes(w)) e.sessions = { Laufen: { dist: w === 6 ? 14 : 8, dur: w === 6 ? 84 : 48, rpe: 4 } }; else if (n && [1, 5].includes(w)) e.sessions = { Gym: { dur: 60, rpe: 6 } }; db[k] = e; }
  localStorage.setItem('gian_checkins_v2', JSON.stringify(db)); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900); const startHosts = foreign.slice();
await pg.evaluate(() => { document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} });
const word = () => pg.evaluate(() => (document.getElementById('tab-heute').textContent.match(/GRÜN|GELB|ORANGE|ROT/) || [])[0]);
const s1 = await word(), d1 = await pg.evaluate(() => { const d = getDecision(); return d.dayState + '|' + d.recommendedSession.label; });
await pg.evaluate(() => showTab('plan')); await pg.evaluate(() => showTab('heute')); await pg.waitForTimeout(300);
const s2 = await word(), d2 = await pg.evaluate(() => { const d = getDecision(); return d.dayState + '|' + d.recommendedSession.label; });
ok('S1 Tagesentscheidung beim Start = nach Tabwechsel', s1 && s1 === s2 && d1 === d2, s1 + ' ' + d1 + ' / ' + s2 + ' ' + d2);
const k = await pg.evaluate(() => { const F = ORVIA.featureFlags, txt = () => activeWeekPlan().map(d => d.map(u => u.l).join('+')).join('|'), healthy = txt(); let off = 0; const c = ORVIA.clock || {}; ORVIA.user = { id: 'u' };
  ORVIA.clock = Object.assign({}, c, { now: () => Date.now() + off }); ORVIA.sb = { from: () => ({ select: () => ({ eq: async () => ({ data: [{ flag: 'absence_replanner', enabled: true }, { flag: 'goal_plan_input', enabled: true }] }) }) }) };
  return F.refresh({ force: true }).then(() => { [0, -1].forEach(n => { DB[dkey(n)].morning.ill = true; }); _runWeekMemo = null; const easyKm = () => { _runWeekMemo = null; return Object.assign({}, runWeek(0).byId); };
    const a = txt(), ka = easyKm(); off = 6 * 60e3; const b = txt(); [0, -1].forEach(n => { DB[dkey(n)].morning.ill = false; }); const kb = easyKm(); delete ORVIA.sb; ORVIA.user = null; off = 0; return { healthy, a, b, ka, kb }; }); });
ok('K1 Krankheit aendert den Wochenplan', k.a !== k.healthy, k.a); ok('K2 … und nach 6 Minuten unveraendert', k.a === k.b, k.b);
ok('K3 faellt der Long Run weg, werden die uebrigen Laeufe nicht laenger', Object.keys(k.ka).every(id => k.kb[id] == null || k.ka[id] <= k.kb[id]), JSON.stringify(k.ka) + ' / ' + JSON.stringify(k.kb));
const w = await pg.evaluate(() => { _runWeekMemo = null; showTab('plan'); const t = document.getElementById('tab-plan').innerText, km = [...document.querySelectorAll('#tab-plan .session-main p')].map(p => (p.innerText.match(/^Laufen · ([\d,]+) km/) || [])[1]).filter(Boolean).map(x => +x.replace(',', '.'));
  const back = document.querySelector('#tab-plan [aria-label="Woche zurück"] .ic-flip'); return { km, done: weekRunKm(0) || 0, offen: activeWeekPlan().flatMap((d, i) => i >= (new Date().getDay() + 6) % 7 ? d.filter(u => u.t === 'Laufen').map(u => runUnitKm(u, 0) || 0) : []).reduce((a, b) => a + b, 0), goal: runWeek(0).goalKm, ziel: +String((t.match(/Ziel ([\d,]+)/) || [])[1]).replace(',', '.'), plan: gmSeasonNow().weekIndex + ' / ' + gmSeasonNow().totalWeeks, flip: back && getComputedStyle(back).transform }; });
/* v8-475 (Gian): Verpasstes wird nicht nachgeholt, senkt aber auch nicht das angezeigte Ziel. */
ok('W1 v8-475: Wochenziel ist das Ziel der Woche, Gelaufenes + Offenes liegt nie darueber', w.km.length >= 1 && Math.abs(w.ziel - Math.max(w.goal, w.done + w.offen)) <= 1 && w.done + w.offen <= w.ziel + 1, w.done + ' + ' + w.offen + ' = ' + w.ziel);
await pg.evaluate(() => showTab('heute')); await pg.waitForTimeout(200); const ht = await pg.evaluate(() => document.getElementById('tab-heute').innerText);
ok('W2 Dashboard zaehlt wie der Plan', ht.includes('Woche ' + w.plan) && !/ \/ 25\b/.test(ht), w.plan);
const d = await pg.evaluate(() => ['run_5k', 'run_10k', 'half_marathon', 'marathon'].map(c => { PROFILE.goals[0].category = c; return Math.max(...[...Array(18)].map((_, i) => { _runWeekMemo = null; return Calc.weekKmTarget(123, i); })); }));
ok('D1 Spitzenwoche waechst mit der Zieldistanz', d[0] < d[1] && d[1] < d[2] && d[2] < d[3], d.join(' < '));
await pg.evaluate(() => { PROFILE.goals[0].category = 'marathon'; _runWeekMemo = null; showTab('dash'); }); await pg.waitForTimeout(300); const an = await pg.evaluate(() => document.getElementById('tab-dash').innerText);
ok('A1 Analyse zeigt keine HTML-Zeichen', !/<\/?[a-z]+>/i.test(an), (an.match(/<.{0,20}/) || [''])[0]); ok('A2 ohne Protein-Eintraege keine Mangelaussage', !/Protein-Ziel triffst du selten/.test(an) && /keine Einträge/.test(ht));
ok('A3 „Woche zurück" zeigt nach links', /matrix\(-1/.test(w.flip || ''), w.flip);
const s = await pg.evaluate(() => { activeWeekPlan(); showTab('plan'); const it = activeWeekPlan()[1][0]; openUnit(1, 0, dkey(-1)); const t = document.getElementById('gmPage').innerText; return { km: fmtDe(runUnitKm(it, 0)) + ' km', t }; });
ok('A4 Einheitenseite nennt dieselben Kilometer und einen passenden Aufbau', s.t.includes(s.km) && /\d × 800 m/.test(s.t), s.km);
ok('F1 beim Start keine Anfrage an fremde Server', startHosts.length === 0, [...new Set(startHosts)].join(','));
ok('F2 Bibliotheken und Schrift geladen', await pg.evaluate(async () => { await document.fonts.load('600 16px Inter'); return typeof Chart === 'function' && typeof supabase.createClient === 'function' && document.fonts.check('600 16px Inter') && [...document.fonts].some(f => f.family.includes('Inter') && f.status === 'loaded'); }));
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
