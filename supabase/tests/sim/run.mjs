/* ORVIA · Langzeitsimulation ausfuehren:  node supabase/tests/sim/run.mjs [athlet,athlet|alle] [Wochen=52] [Ausgabeordner] */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { ATHLETES, START } from './athletes.mjs';
const require = createRequire(import.meta.url), H = path.dirname(fileURLToPath(import.meta.url)), ROOT = process.env.ORVIA_SIM_APP || [path.join(H, '../../../app'), path.join(H, '../../..')].find(p => fs.existsSync(path.join(p, 'js', 'ui.js')));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
export async function simulate(ids, weeks, o = {}) {   /* o.page(pg, A): vor dem Lauf, o.after(pg, A, r): danach, o.mod(A): Athlet anpassen */
  const { chromium } = require('playwright'), PW = await import('../_pw-chrome.mjs');
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; if (p === '/env.js') { r.writeHead(200, { 'content-type': mime['.js'] }); return r.end(''); } const f = path.join(ROOT, path.normalize(p)); if (p === '/sw.js' || !f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const B = await PW.launchOrSkip(chromium, {}), out = [];
  for (const A0 of ATHLETES.filter(a => ids === 'alle' || ids.includes(a.id))) { const A = o.mod ? o.mod(JSON.parse(JSON.stringify(A0))) : A0;
    const ctx = await B.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ctx.addInitScript(st => { const D = Date; window.__RD = D; window.__now = D.parse(st + 'T09:00:00+02:00'); const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(window.__now)) : new D(window.__now).toString(); }; N.now = () => window.__now; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N; }, START);
    const pg = await ctx.newPage(), perr = []; pg.on('pageerror', e => perr.push(e.message)); pg.setDefaultTimeout(0); await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900);
    await pg.addScriptTag({ path: path.join(H, 'page.js') }); if (o.page) await o.page(pg, A); const t = Date.now(), r = await pg.evaluate(([a, n, s]) => window.__sim(a, n, s), [A, weeks * 7, START]); r.ms = Date.now() - t; r.pageErrors = perr; if (o.after) r.extra = await o.after(pg, A, r); out.push(r); await ctx.close();
  }
  await B.close(); srv.close(); return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ids = process.argv[2] && process.argv[2] !== 'alle' ? process.argv[2].split(',') : 'alle', dir = process.argv[4] || '/tmp/orvia-sim'; fs.mkdirSync(dir, { recursive: true });
  for (const r of await simulate(ids, +(process.argv[3] || 52))) { fs.writeFileSync(path.join(dir, r.id + '.json'), JSON.stringify(r)); console.log(r.id, r.log.length + ' Tage', r.ms + ' ms', 'Warnungen ' + r.nErr, 'Seitenfehler ' + r.pageErrors.length); }
}
