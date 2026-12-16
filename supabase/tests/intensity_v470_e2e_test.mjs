/* ORVIA · v8-470 — Intensitaet in der echten App: Plan, Begruendung, Frage am Folgetag, Tageswechsel
   node supabase/tests/intensity_v470_e2e_test.mjs */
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
await ctx.addInitScript(() => { const T = new Date((localStorage.getItem('zz_now') || '2026-12-17') + 'T09:00:00+01:00').getTime() - Date.now(), D = Date; const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + T)) : new D(D.now() + T).toString(); };
  N.now = () => D.now() + T; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N;
  if (localStorage.getItem('zz_init')) return; localStorage.setItem('zz_init', '1'); localStorage.setItem('orvia_profile_v1', JSON.stringify({ v: 3, name: 'Test', sex: 'm', age: 22, heightCm: 180, weightKg: 75, primaryGoal: 'half_marathon', detailMode: 'profi', uiDetail: 'profi', constraintsAcknowledgedAt: '2026-12-01T00:00:00Z',
    weekPlan: [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }, { id: 'm2', t: 'Gym', l: 'Oberkörper', d: '45 min' }], [{ id: 'd1', t: 'Rad', l: 'Easy Z2', d: '60 min' }], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [{ id: 'x1', t: 'Schwimmen', l: 'Technik', d: '~900 m' }], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []],
    sports: [{ sportId: 'running', role: 'primary', level: 'beginner', sessionsPerWeek: 4, includeInPlan: true, activeInApp: true }, { sportId: 'gym', role: 'secondary', level: 'intermediate', sessionsPerWeek: 3, includeInPlan: true, activeInApp: true }],
    issues: ['hip'], goals: [{ id: 'g1', motivation: 'Fuer mich', category: 'half_marathon', title: 'Halbmarathon', status: 'active', priority: 1, targetDate: '2027-05-09', targetValue: 7800, unit: 's', metricType: 'time' }] }));
  localStorage.setItem('gian_checkins_v2', JSON.stringify({ _v: 4, '2026-12-02': { date: '2026-12-02', issues: { hip: 3 }, morning: { knee: 0, ill: false, sleepMin: 420 } } })); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
const url = 'http://127.0.0.1:' + srv.address().port + '/';
const open = async (day) => { await pg.goto(url, { waitUntil: 'load' }); if (day) { await pg.evaluate(d => localStorage.setItem('zz_now', d), day); await pg.goto(url, { waitUntil: 'load' }); } await pg.waitForTimeout(900);
  await pg.evaluate(() => { ORVIA.user = { id: 'u1' }; window.gmLevel = () => 'p'; document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} }); };
const runs = (list) => pg.evaluate((list) => { ORVIA.activityStore.mergeServerActivities(list.map(([d, km, hr], i) => ({ id: 'r' + d, source: 'garmin', source_record_id: 'r' + d, sport_id: 'running', started_at: d + 'T16:00:00Z', duration_seconds: km * 480, status: 'completed', summary: { distance_m: km * 1000, avg_hr: hr || 128 }, metrics: {} }))); ORVIA.planAutoLink.run(); _runWeekMemo = null; _trainHistMemo = null; invalidateDecision(); }, list);
const plan = () => pg.evaluate(async () => { _runWeekMemo = null; _trainHistMemo = null; invalidateDecision(); showTab('plan'); await new Promise(x => setTimeout(x, 400)); const w = runWeek(0);
  return { u: activeWeekPlan().map(d => d.filter(u => u.insteadOf || u.t === 'Laufen').map(u => u.t + ':' + u.l)), k: w.intensity && { max: w.intensity.maxHard, why: w.intensity.why, hard: w.intensity.hard, cap: w.intensity.capacityKm, hold: w.intensity.holdVolume, lock: w.intensity.lock }, km: w.weekKm, long: w.longKm, t: document.getElementById('tab-plan').innerText, stored: JSON.stringify(PROFILE.weekPlan).includes('Adjusted') }; });
await open('2026-12-17');
await runs([['2026-12-16', 3.9], ['2026-12-09', 4], ['2026-12-02', 4], ['2026-11-25', 3]]);
const a = await plan();
ok('P1 Gians Woche: kein harter Lauf mehr, App sagt warum', a.k.hard === 0 && a.k.why === 'below_10' && /Diese Woche kein harter Lauf/.test(a.t) && /unter 10 km/i.test(a.t), JSON.stringify(a.k)); ok('P2 gespeicherter Plan unveraendert', !a.stored);
ok('P3 Freitag Ersatz, Samstag langer Lauf hoechstens +1 km', /^(Rad|Mobilit)/.test(a.u[4][0]) && (a.u[5][0] === 'Laufen:Long Run' ? a.long <= 5 : /^(Rad|Mobilit)/.test(a.u[5][0])), JSON.stringify(a.u) + ' ' + a.long);
const q = await pg.evaluate(async () => { showTab('heute'); renderDay(); await new Promise(x => setTimeout(x, 300)); return document.getElementById('runReaction').innerText; });
ok('R1 am Tag nach dem Lauf genau eine Frage', /Lauf gestern/.test(q) && /Nichts/.test(q), q.replace(/\n/g, ' '));
if (process.env.SHOT) { await pg.evaluate(() => { document.getElementById('runReaction').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT + '-frage.png' }); await plan(); await pg.evaluate(() => window.scrollTo(0, 0)); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT + '-plan.png' }); await pg.evaluate(() => { document.querySelector('.ig-card').open = true; document.querySelector('.ig-card').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(200); await pg.screenshot({ path: process.env.SHOT + '-detail.png' }); }
const r1 = await pg.evaluate(() => { answerRunReaction(0, null); return { v: DB[todayStr()].runReaction.v, gone: document.getElementById('runReaction').style.display === 'none', m: !!(DB[todayStr()].morning) }; });
ok('R2 Antwort gespeichert, Frage weg, kein Check-in erfunden', r1.v === 0 && r1.gone && !r1.m);
await open('2026-12-18'); const f = await plan();
ok('T1 Freitag bleibt am Freitag der Ersatz (Fehler aus v8-469)', f.u[4][0] === a.u[4][0], a.u[4][0] + ' → ' + f.u[4][0]);
await open('2026-12-19'); const s = await plan();
ok('T2 Samstag: gestern zeigt weiter, was gestern galt', s.u[4][0] === a.u[4][0] && s.u[5][0] === a.u[5][0], JSON.stringify(s.u));
/* Mittlerer Umfang: eine harte Einheit, nicht neben Beintraining */
await open('2026-12-14'); await runs(['2026-12-12', '2026-12-10', '2026-12-08', '2026-12-05', '2026-12-03', '2026-12-01', '2026-11-28', '2026-11-26', '2026-11-24', '2026-11-21', '2026-11-19', '2026-11-17'].map(d => [d, 5]));
const m = await plan(); ok('M1 rund 15 km: genau ein harter Lauf, als Tempo', m.k.max === 1 && m.k.hard === 1 && m.u.flat().filter(x => /Tempo|Intervalle/.test(x)).length === 1, JSON.stringify(m.k) + JSON.stringify(m.u));
const mx = await pg.evaluate(() => Math.max(...[1, 2, 3, 4].map(weekRunKm))); ok('M2 neue Intensitaet: Umfang steigt nicht mit', m.k.hold && m.km <= mx, m.km + ' von ' + mx);
const h = await pg.evaluate(() => { for (const n of [3, 5]) { entry(dkey(-n)).morning = { knee: 4 }; } return 1; }); const kn = await plan();
ok('K1 wiederkehrendes Knie sperrt alle harten Laeufe', kn.k.lock && kn.k.lock.region === 'knee' && !kn.u.flat().some(x => /Tempo|Intervalle/.test(x)) && /Knie/.test(kn.t), JSON.stringify(kn.k));
const kq = await pg.evaluate(async () => { showTab('heute'); renderDay(); const t = document.getElementById('runReaction').innerText; answerRunReaction(0, 'knee'); return { t, v: DB[todayStr()].morning.knee, gone: document.getElementById('runReaction').style.display === 'none' }; });
ok('K2 App fragt taeglich nach dem Knie und speichert die Antwort', /Knie: wie ist es heute/.test(kq.t) && kq.v === 0 && kq.gone, JSON.stringify(kq));
const ti = await pg.evaluate(() => { const t = performance.now(); for (let i = 0; i < 20; i++) { _runWeekMemo = null; _trainHistMemo = null; activeWeekPlan(); } return (performance.now() - t) / 20; }); ok('S1 Rechenzeit je Wochenplan unter 40 ms', ti < 40, ti.toFixed(1) + ' ms');
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
