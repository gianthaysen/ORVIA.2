/* ORVIA · profile_reach (v8-489) — Erreichbarkeit: was das alte Profil erreichte, muss das neue (v14) auch erreichen
   node supabase/tests/profile_reach_v489_e2e_test.mjs */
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
await ctx.addInitScript(() => { window.__ms = 0; const T = new Date((localStorage.getItem('zz_now') || '2026-12-17') + 'T09:00:00+01:00').getTime() - Date.now(), D = Date; const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + T + window.__ms)) : new D(D.now() + T + window.__ms).toString(); };
  N.now = () => D.now() + T + window.__ms; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N;
  if (localStorage.getItem('zz_init')) return; localStorage.setItem('zz_init', '1'); localStorage.setItem('orvia_profile_v1', JSON.stringify({ v: 3, name: 'Test', sex: 'm', age: 22, heightCm: 180, weightKg: 75, primaryGoal: 'half_marathon', detailMode: 'profi', uiDetail: 'profi', constraintsAcknowledgedAt: '2026-12-01T00:00:00Z',
    weekPlan: [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }, { id: 'm2', t: 'Gym', l: 'Oberkörper', d: '45 min' }], [{ id: 'd1', t: 'Rad', l: 'Easy Z2', d: '60 min' }], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [{ id: 'x1', t: 'Schwimmen', l: 'Technik', d: '~900 m' }], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []],
    sports: [{ sportId: 'running', role: 'primary', level: 'beginner', sessionsPerWeek: 4, includeInPlan: true, activeInApp: true }, { sportId: 'gym', role: 'secondary', level: 'intermediate', sessionsPerWeek: 3, includeInPlan: true, activeInApp: true }],
    issues: ['hip'], goals: [{ id: 'g1', motivation: 'Fuer mich', category: 'half_marathon', title: 'Halbmarathon', status: 'active', priority: 1, targetDate: '2027-04-11', targetValue: 7800, unit: 's', metricType: 'time' }] }));
  localStorage.setItem('gian_checkins_v2', JSON.stringify({ _v: 4, '2026-12-02': { date: '2026-12-02', issues: { hip: 3 }, morning: { knee: 0, ill: false, sleepMin: 420 } } })); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
const url = 'http://127.0.0.1:' + srv.address().port + '/';
const open = async (day) => { await pg.goto(url, { waitUntil: 'load' }); if (day) { await pg.evaluate(d => localStorage.setItem('zz_now', d), day); await pg.goto(url, { waitUntil: 'load' }); } await pg.waitForTimeout(900);
  await pg.evaluate(() => { ORVIA.user = { id: 'u1' }; window.gmLevel = () => 'p'; document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} }); };
await open('2026-12-17');
/* Ziele aus einem Stueck HTML: Unterseiten (gmOpenProfPage) und alle anderen aufgerufenen Funktionen */
const crawl = () => pg.evaluate(() => {
  const calls = h => { const d = document.createElement('div'); d.innerHTML = h; const out = []; d.querySelectorAll('[onclick]').forEach(e => { const c = e.getAttribute('onclick'); for (const m of c.matchAll(/gmOpenProfPage\(\\?'(\w+)/g)) out.push('route:' + m[1]); for (const m of c.replace(/event\.stopPropagation\(\);?/g, '').matchAll(/(?:^|[;\s(])((?:[A-Za-z_$][\w$]*\.)*[A-Za-z_$][\w$]*)\(/g)) if (m[1] !== 'gmOpenProfPage') out.push('fn:' + m[1]); }); return out; };
  const seen = {}, routes = {}, q = [], add = (l, from) => l.forEach(x => { if (seen[x]) return; seen[x] = from; if (x.startsWith('route:')) q.push(x.slice(6)); });
  const views = {}; const host = document.getElementById('gmProf'), PV = ORVIA.screens.profileV14;
  const run = (name, roots) => { for (const k in seen) delete seen[k]; q.length = 0; roots.forEach(([h, f]) => add(calls(h), f)); while (q.length) { const r = q.shift(); if (routes[r] === undefined) routes[r] = !!GM_PROF_ROUTES[r]; if (!GM_PROF_ROUTES[r]) continue; let h = ''; try { _gmProfRoute = null; h = GM_PROF_ROUTES[r](); } catch (e) { h = ''; seen['err:' + r] = String(e).slice(0, 120); } add(calls(h), r); } views[name] = Object.assign({}, seen); };
  const v14 = ['ueber', 'ziele', 'leistung'].map(t => { PV.setTab(t); renderGMProfile(); return [host.innerHTML, 'v14:' + t]; });
  run('neu', v14);
  ORVIA.screens.profileV14 = null; renderGMProfile(); const old = host.innerHTML; ORVIA.screens.profileV14 = PV; run('alt', [[old, 'alt']]);
  return { views, routes: Object.keys(GM_PROF_ROUTES) };
});
const c = await crawl(), N = c.views.neu, A = c.views.alt, miss = Object.keys(A).filter(k => !(k in N) && !k.startsWith('err:'));
/* Nicht aus dem Profil verlinkt, mit Grund: dailyGoals ist ein Platzhalter ohne Bedienung (seit Phase 1b), strength oeffnet der Profil-Editor,
   performanceLedger haengt an der Funktion recordsBridge und steht dann auf der Seite Bestzeiten. Kommt eine Route dazu, muss sie hier begruendet werden. */
const OK_OHNE = ['dailyGoals', 'strength', 'performanceLedger'], unreached = c.routes.filter(r => !('route:' + r in N) && !OK_OHNE.includes(r));
ok('N1 alles, was das alte Profil erreichte, erreicht auch das neue', !miss.length, JSON.stringify(miss.map(k => k + ' <- ' + A[k])));
ok('N2 jede Unterseite ist aus dem Profil erreichbar (Ausnahmen begruendet)', !unreached.length, unreached.join(', '));
ok('N3 keine Unterseite wirft beim Zeichnen', !Object.keys(N).some(k => k.startsWith('err:')), JSON.stringify(Object.keys(N).filter(k => k.startsWith('err:')).map(k => k + ' ' + N[k])));
const fns = Object.keys(N).filter(k => k.startsWith('fn:')).map(k => k.slice(3)), gone = await pg.evaluate(l => l.filter(n => { try { return typeof n.split('.').reduce((o, k) => o[k], window) !== 'function'; } catch (e) { return true; } }), fns);
ok('N4 jede in einem Knopf aufgerufene Funktion existiert', !gone.length, gone.join(', '));
/* Echte Bedienung: Profil, Reiter Leistung, Karte, Auswertung, zurueck */
for (const w of [320, 390]) { await pg.setViewportSize({ width: w, height: 800 });
  await pg.evaluate(() => { localStorage.setItem('orvia_prof_tab', 'ueber'); showTab('heute'); document.body.classList.remove('profile-open'); document.documentElement.classList.remove('orvia-gated'); }); await pg.locator('[data-tab="mehr"][aria-label="Profil"]').first().click(); await pg.waitForTimeout(300); await pg.click('.seg-btn[data-tab="leistung"]'); await pg.waitForSelector('.pvev-card', { timeout: 4000 });
  await pg.waitForFunction(() => !/—/.test(document.querySelector('.pvev-card .pvev-stats b').textContent), null, { timeout: 4000 }).catch(() => { });
  const card = await pg.evaluate(() => { const e = document.querySelector('.pvev-card'); const r = e.getBoundingClientRect(); return { t: e.textContent, w: r.width, over: e.scrollWidth > e.clientWidth + 1, vis: r.width > 0 && getComputedStyle(e).display !== 'none', role: e.getAttribute('role'), tab: e.tabIndex }; });
  ok('N5 (' + w + ' px) Reiter Leistung zeigt die Karte mit Zahlen, ohne Ueberlauf, per Tastatur erreichbar', card.vis && !card.over && /Wie gut liegt ORVIA\?/.test(card.t) && /Vorhersagen/.test(card.t) && card.role === 'button' && card.tab === 0 && !/undefined|NaN|ev\.[a-z_]/.test(card.t), JSON.stringify(card));
  await pg.click('.pvev-card'); await pg.waitForFunction(() => document.getElementById('gmProfPage').classList.contains('on') && /Wie gut liegt ORVIA\?/.test(document.getElementById('gmProfPage').textContent), null, { timeout: 5000 }).catch(() => { });
  const page = await pg.evaluate(() => { const p = document.getElementById('gmProfPage'); return { on: p.classList.contains('on'), route: _gmProfRoute, t: p.textContent.slice(0, 400) }; });
  ok('N6 (' + w + ' px) Tippen oeffnet „Wie gut liegt ORVIA?“', page.on && page.route === 'evidence' && !/undefined|NaN/.test(page.t), JSON.stringify(page));
  await pg.evaluate(() => gmCloseProfPage()); await pg.waitForTimeout(200); const back = await pg.evaluate(() => ({ on: document.getElementById('gmProfPage').classList.contains('on'), tab: localStorage.getItem('orvia_prof_tab') }));
  ok('N7 (' + w + ' px) zurueck landet wieder im Reiter Leistung', !back.on && back.tab === 'leistung', JSON.stringify(back)); }
await pg.evaluate(() => { _gmProfRoute = null; }); await pg.focus('.pvev-card'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300); ok('N8 Eingabetaste oeffnet die Seite', await pg.evaluate(() => _gmProfRoute === 'evidence'));
ok('N9 keine Seitenfehler', !errs.length, errs.join(' | ').slice(0, 400));
if (process.env.SHOT) { await pg.evaluate(() => { gmCloseProfPage(); localStorage.setItem('orvia_prof_tab','leistung'); renderGMProfile(); document.querySelector('.pvev-card').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT }); }
console.log('\nprofile_reach_v489_e2e: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); await B.close(); srv.close(); process.exit(fail ? 1 : 0);
