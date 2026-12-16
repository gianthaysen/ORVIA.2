/* ORVIA · v8-468 — Gians Woche vom 14.12.2026 in der echten App: Plan und Dashboard
   node supabase/tests/plan_week_v468_e2e_test.mjs */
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
await ctx.addInitScript(() => { const T = new Date('2026-12-16T21:00:00+01:00').getTime() - Date.now(), D = Date; const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + T)) : new D(D.now() + T).toString(); };
  N.now = () => D.now() + T; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N;
  localStorage.setItem('orvia_profile_v1', JSON.stringify({ v: 3, name: 'Test', sex: 'm', age: 22, heightCm: 180, weightKg: 75, primaryGoal: 'half_marathon', detailMode: 'profi', uiDetail: 'profi', constraintsAcknowledgedAt: '2026-12-01T00:00:00Z',
    weekPlan: [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }, { id: 'm2', t: 'Gym', l: 'Oberkörper', d: '45 min' }], [{ id: 'd1', t: 'Rad', l: 'Easy Z2', d: '60 min' }], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [{ id: 'x1', t: 'Schwimmen', l: 'Technik', d: '~900 m' }], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []],
    sports: [{ sportId: 'running', role: 'primary', level: 'beginner', sessionsPerWeek: 4, includeInPlan: true, activeInApp: true }, { sportId: 'gym', role: 'secondary', level: 'intermediate', sessionsPerWeek: 3, includeInPlan: true, activeInApp: true }],
    goals: [{ id: 'g1', category: 'half_marathon', title: 'Halbmarathon', status: 'active', priority: 1, targetDate: '2027-05-09', targetValue: 7800, unit: 's', metricType: 'time' }] }));
  const M = { sleepMin: 399, sleepQ: 9, feel: 10, doms: 0, rhr: 59, bb: 70, hrvMs: 40, knee: 0, ill: false }; localStorage.setItem('gian_checkins_v2', JSON.stringify({ _v: 4, '2026-12-16': { date: '2026-12-16', morning: M } })); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900);
await pg.evaluate(() => { document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} });
const r = await pg.evaluate(async () => { ORVIA.user = { id: 'u1' }; window.gmLevel = () => 'p';
  const wk = activeWeekPlan(), monday = wk[0].find(u => u.t === 'Laufen') || null, plan = wk.map((d, i) => d.filter(u => u.t === 'Laufen').map(u => ({ i, kind: unitKind(u), km: runUnitKm(u, 0), id: u.id }))).flat();
  const hard = plan.find(p => p.kind === 'interval' || p.kind === 'tempo'), day = dkey(hard.i - 2), occ = 'po:' + day + ':' + hard.id;
  /* so lag es in Gians Konto: lockerer Lauf am Tag der Intervalle, automatisch dort verknuepft */
  ORVIA.activityStore.mergeServerActivities([{ id: 'r1', source: 'garmin', source_record_id: 'g1', sport_id: 'running', started_at: dkey(Math.min(hard.i - 2, 0)) + 'T08:00:00Z', duration_seconds: 2005, status: 'completed', summary: { distance_m: 3900, avg_hr: 128 }, metrics: { plannedSessionId: occ, planLinkCorrection: { toOccurrenceId: occ, method: 'auto', reason: 'auto_same_day' }, ext: { fields: { hrTimeInZone_1: 700, hrTimeInZone_2: 1100, hrTimeInZone_3: 150, hrTimeInZone_4: 0, hrTimeInZone_5: 0 } } } }]);
  const before = ORVIA.activityStore.planLinkOf(ORVIA.activityStore.listActivities()[0]); const run = ORVIA.planAutoLink.run(); const after = ORVIA.activityStore.planLinkOf(ORVIA.activityStore.listActivities()[0]); const again = ORVIA.planAutoLink.run();
  const kindOf = o => (planActualResolveForDates([...Array(7)].map((_, i) => dkey(i - 2))).unitInfo[o] || {}).kind;
  invalidateDecision(); _runWeekMemo = null; showTab('plan'); await new Promise(x => setTimeout(x, 400)); return { plan, before: kindOf(before), after: after && kindOf(after), again: again.applied, t: document.getElementById('tab-plan').innerText, d: (x => x && { st: x.dayState, tr: x.triggers })(getDecision()) }; });
ok('P1 kein geplanter Lauf unter 3 km, Long Run der laengste', r.plan.length > 1 && r.plan.every(p => p.km == null || p.km >= 3) && r.plan.filter(p => p.km != null).length >= 2 && r.plan.filter(p => p.kind === 'long').every(l => r.plan.every(p => p === l || p.km <= l.km)), r.plan.map(p => p.kind + ' ' + p.km).join(', '));
ok('P2 v8-469: Zuordnung am selben Tag bleibt, die Karte nennt ihn lockerer als geplant', r.before === r.after && /lockerer als geplant/.test(r.t), r.before + ' → ' + r.after); ok('P3 zweiter Durchlauf aendert nichts', r.again === 0, r.again);
ok('P4 Plan ohne Fuelltext', !/Zuordnung hoch|Schattenbetrieb|VERALTET|current_performance|Belastungsprofil der Einheit/i.test(r.t));
ok('P5 kein erfundener Lastsprung nach vier freien Tagen', r.d && !r.d.tr.some(t => /Lastsprung/.test(t.title)), JSON.stringify(r.d));
if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '-plan.png', fullPage: true });
const h = await pg.evaluate(async () => { showTab('heute'); renderDay(); await new Promise(x => setTimeout(x, 500)); return document.getElementById('tab-heute').innerText; });
ok('P6 Dashboard ohne Wiederholungen', !/Zuletzt geändert|Entscheidungs-Log|Empfehlung anpassen/i.test(h)); const f = await pg.evaluate(async () => { const b = document.getElementById('navPlus'); window.scrollTo(0, 600); await new Promise(x => setTimeout(x, 900)); const a = b.classList.contains('fab-away') && +getComputedStyle(b).opacity < 0.1; window.scrollTo(0, 300); await new Promise(x => setTimeout(x, 900)); return [a, +getComputedStyle(b).opacity < 0.9]; });
ok('P7 Plus-Knopf weicht beim Runterscrollen und kommt zurueck', f[0] === true && f[1] === false, f.join());
if (process.env.SHOT) { await pg.evaluate(() => window.scrollTo(0, 0)); await pg.screenshot({ path: process.env.SHOT + '-heute.png', fullPage: true }); }
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
