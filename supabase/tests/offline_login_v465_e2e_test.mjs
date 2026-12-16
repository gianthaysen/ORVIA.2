/* ORVIA · v8-465 — Ohne Netz bleibt man angemeldet, und lokale Daten bleiben liegen.
   Befund Gian 16.12.2026 (iPhone, Flugmodus): die App zeigt das Anmeldefenster.
   Echtes index.html, echte supabase-js-Bibliothek, nachgebauter Server.
   node supabase/tests/offline_login_v465_e2e_test.mjs [appRoot-absolut] */
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('⏭️  ÜBERSPRUNGEN — Playwright fehlt; Anmeldung ohne Netz NICHT geprueft'); process.exit(2); }
const { launchOrSkip } = await import('./_pw-chrome.mjs');
const APP = process.argv[2] || [fileURLToPath(new URL('../../', import.meta.url)), fileURLToPath(new URL('../../app/', import.meta.url))].find(p => existsSync(join(p, 'js/ui.js')) && existsSync(join(p, 'index.html')));
let pass = 0, fail = 0;
const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const ENV = "window.ORVIA_ENV={SUPABASE_URL:'https://testref.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_0123456789012345678901234567890'};";
const server = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/env.js') { r.writeHead(200, { 'content-type': MIME['.js'] }); return r.end(ENV); }
  const f = join(APP, normalize(p)); if (!existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL0 = 'http://127.0.0.1:' + server.address().port + '/index.html';
const browser = await launchOrSkip(chromium, process.env.ORVIA_CHROME ? { executablePath: process.env.ORVIA_CHROME } : {});
const UID = '11111111-1111-4111-8111-111111111111', USER = { id: UID, email: 't@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const sess = sec => { const exp = Math.floor(Date.now() / 1000) + sec; return { access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp, role: 'authenticated' }) + '.c2ln', refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: USER }; };

/* Eine „Installation": Server-Zustand S, online angemeldet, danach ein nur lokaler Eintrag. */
async function install({ first = true } = {}) {
  const S = { net: 'ok', active: true, hits: [] };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const q = r.request(), u = new URL(q.url());
    if (u.host !== 'testref.supabase.co' || S.net === 'down') return r.abort('internetdisconnected');
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': q.headers()['access-control-request-headers'] || '*' };
    const send = (status, body) => r.fulfill({ status, headers: h, contentType: 'application/json', body: JSON.stringify(body) });
    if (q.method() === 'OPTIONS') return send(200, {});
    S.hits.push(q.method() + ' ' + u.pathname);
    if (S.net === '500' || (S.net === 'rest500' && u.pathname.startsWith('/rest/'))) return send(503, { message: 'upstream' });
    if (u.pathname === '/auth/v1/token') return S.revoked ? send(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }) : send(200, sess(3600));
    if (u.pathname === '/auth/v1/user') return send(200, USER);
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: h });
    if (u.pathname === '/rest/v1/profiles') return send(200, [{ user_id: UID, email: USER.email, role: 'tester', is_active: S.active, name: 'T' }]);
    if (u.pathname === '/rest/v1/app_state') {   /* eine Zeile, bedingtes Schreiben wie in sync.js */
      if (q.method() === 'GET') return send(200, S.row ? [S.row] : []);
      const b = JSON.parse(q.postData()), seen = u.searchParams.get('updated_at');
      if (q.method() === 'PATCH' && (!S.row || seen !== 'eq.' + S.row.updated_at)) return send(200, []);
      S.row = Object.assign({}, S.row, b); return send(200, [{ updated_at: S.row.updated_at }]);
    }
    return send(q.method() === 'GET' ? 200 : 201, []);
  });
  const open = async (online = true, wait = 2500) => {
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e)));
    await page.addInitScript(on => { window.__on = on; Object.defineProperty(navigator, 'onLine', { get: () => window.__on, configurable: true }); }, online);
    await page.goto(URL0, { waitUntil: 'load' }); await page.waitForTimeout(wait); return page;
  };
  const p0 = await open();
  await p0.evaluate(s => localStorage.setItem('sb-testref-auth-token', JSON.stringify(s)), sess(3600));
  if (first) { await p0.reload({ waitUntil: 'load' }); await p0.waitForTimeout(2500); }
  await p0.evaluate(() => { entry(todayStr()).morning = { sleepMin: 450, sleepQ: 8, feel: 8, note: 'nur lokal' }; save(); });
  const st0 = await state(p0); await p0.close();
  return { S, ctx, open, st0, expire: async () => { const p = await ctx.newPage(); await p.goto(URL0.replace('index.html', 'manifest.webmanifest')); await p.evaluate(s => localStorage.setItem('sb-testref-auth-token', JSON.stringify(s)), sess(-7200)); await p.close(); } };
}
const state = p => p.evaluate(() => ({ gate: document.documentElement.classList.contains('orvia-gated'), user: (window.ORVIA.user && ORVIA.user.id) || null, token: !!localStorage.getItem('sb-testref-auth-token'),
  local: /nur lokal/.test(localStorage.getItem('gian_checkins_v2') || ''), sync: typeof orviaSyncState === 'function' ? orviaSyncState() : null, hyd: !!ORVIA.hydrating, msg: ((document.querySelector('.og-err,#ogErr') || {}).textContent || '').trim() }));
const inApp = s => !s.gate && s.user === UID, J = s => JSON.stringify(s);

{ const A = await install(); ok('0 Aufbau: online angemeldet', inApp(A.st0) && A.st0.local, J(A.st0));
  A.S.net = 'down'; let p = await A.open(false); let s = await state(p);
  ok('1 Flugmodus, Sitzung gueltig ⇒ angemeldet, Daten da, Anzeige „offline"', inApp(s) && s.local && s.token && s.sync === 'offline' && !s.hyd, J(s));
  await p.evaluate(() => { entry(todayStr()).eve = { note: 'offline erfasst' }; save(); });
  /* Netz kommt zurueck, ohne Neustart */
  A.S.net = 'ok'; A.S.hits.length = 0; await p.evaluate(() => { window.__on = true; window.dispatchEvent(new Event('online')); }); await p.waitForTimeout(3500); s = await state(p);
  ok('2 Netz zurueck ⇒ Zugang am Server bestaetigt, offline Erfasstes liegt danach in der Cloud', inApp(s) && A.S.hits.includes('GET /rest/v1/profiles') && A.S.hits.some(h => /daily_checkins/.test(h)) && s.sync === 'synced' && /offline erfasst/.test(JSON.stringify(A.S.row)) && await p.evaluate(() => /offline erfasst/.test(localStorage.getItem('gian_checkins_v2'))), J(s));
  ok('2b keine Laufzeitfehler', p.errs.length === 0, p.errs.join(' | ')); await p.close(); await A.ctx.close(); }

{ const A = await install(); await A.expire(); A.S.net = 'down'; const p = await A.open(false), s = await state(p);
  ok('3 Flugmodus, Sitzung seit zwei Stunden abgelaufen ⇒ angemeldet, ohne Wartezeit', inApp(s) && s.local && s.token, J(s)); await p.close();
  A.S.net = 'ok'; const q = await A.open(true); const t = await state(q); ok('3b danach online ⇒ normal angemeldet', inApp(t) && t.local, J(t)); await A.ctx.close(); }

{ const A = await install(); A.S.net = 'down'; let p = await A.open(true, 7000), s = await state(p);
  ok('4 Geraet meldet „online", Netz traegt aber nicht ⇒ angemeldet, Daten da', inApp(s) && s.local && s.token, J(s)); await p.close();
  A.S.net = '500'; p = await A.open(true, 12000); s = await state(p);
  ok('5 Server antwortet mit 503 ⇒ keine Abmeldung, kein Loeschen', inApp(s) && s.local && s.token, J(s)); await A.ctx.close(); }

{ const A = await install(); A.S.net = 'rest500'; const p = await A.open(true, 12000), s = await state(p);
  ok('5b nur die Datenbank faellt aus (Abmelden ginge) ⇒ trotzdem keine Abmeldung, nichts geloescht', inApp(s) && s.local && s.token && !A.S.hits.some(h => /logout/.test(h)), J(s)); await A.ctx.close(); }

{ const A = await install(); await A.expire(); A.S.net = 'down'; const p = await A.open(false); A.S.net = 'ok'; A.S.active = false;
  await p.evaluate(() => { window.__on = true; window.dispatchEvent(new Event('online')); }); await p.waitForTimeout(3500); const s = await state(p);
  ok('6 Zugang inzwischen gesperrt ⇒ beim naechsten Netzkontakt wird abgemeldet', s.gate && !s.user && !s.token, J(s)); await p.close();
  A.S.net = 'down'; const q = await A.open(false), t = await state(q); ok('6b … und bleibt offline gesperrt', t.gate && !t.user, J(t)); await A.ctx.close(); }

{ const A = await install(); await A.expire(); A.S.revoked = true; const p = await A.open(true, 3500), s = await state(p);
  ok('7 Sitzung am Server widerrufen ⇒ Anmeldefenster (unveraendert)', s.gate && !s.user, J(s)); await A.ctx.close(); }

{ const A = await install(); let p = await A.open(true); await p.evaluate(() => orviaLogout()).catch(() => {}); await p.waitForTimeout(2500); await p.close();
  A.S.net = 'down'; p = await A.open(false); const s = await state(p); ok('8 selbst abgemeldet ⇒ offline kein Zugang', s.gate && !s.user && !s.token, J(s)); await A.ctx.close(); }

{ const A = await install({ first: false }); A.S.net = 'down'; const p = await A.open(false), s = await state(p);
  ok('9 Zugang nie bestaetigt ⇒ offline kein Zugang, aber Sitzung und Daten bleiben', s.gate && !s.user && s.token && s.local && /Verbindung/.test(s.msg), J(s)); await A.ctx.close(); }

await browser.close(); server.close();
console.log('\n' + (fail ? '❌' : '✅') + ' offline_login_v465_e2e: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
process.exit(fail ? 1 : 0);
