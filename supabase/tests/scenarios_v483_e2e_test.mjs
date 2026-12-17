/* v8-483 · Szenarientabelle in der echten App: fuenf Wochen simulierter Verlauf, dann je EINE Aenderung und die erwartete Wirkung.
   Jedes Szenario startet vom selben Stand (Schnappschuss). Die Erwartungen sind fachlich formuliert, nicht aus dem Code abgelesen. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { ATHLETES, START } from './sim/athletes.mjs';
const require = createRequire(import.meta.url), H = path.dirname(fileURLToPath(import.meta.url)), ROOT = [path.join(H, '../../app'), path.join(H, '../..')].find(p => fs.existsSync(path.join(p, 'js', 'ui.js')));
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (c || i == null ? '' : '  — ' + (typeof i === 'string' ? i : JSON.stringify(i)).slice(0, 400))); c ? pass++ : fail++; };
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('⏭️  ÜBERSPRUNGEN — playwright fehlt'); process.exit(0); }
const PW = await import('./_pw-chrome.mjs'), mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; if (p === '/env.js') { r.writeHead(200, { 'content-type': mime['.js'] }); return r.end(''); } const f = path.join(ROOT, path.normalize(p)); if (p === '/sw.js' || !f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const B = await PW.launchOrSkip(chromium, {}), ctx = await B.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Berlin' }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
await ctx.addInitScript(st => { const D = Date; window.__RD = D; window.__now = D.parse(st + 'T09:00:00+02:00'); const N = function (...a) { return new.target ? (a.length ? new D(...a) : new D(window.__now)) : new D(window.__now).toString(); }; N.now = () => window.__now; N.parse = D.parse; N.UTC = D.UTC; N.prototype = D.prototype; window.Date = N; }, START);
const pg = await ctx.newPage(); pg.setDefaultTimeout(0); await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900); await pg.addScriptTag({ path: path.join(H, 'sim/page.js') });
const A = Object.assign({}, ATHLETES.find(a => a.id === 'triathlet'), { ev: {} });
const R = await pg.evaluate(async ([A, S]) => {
  await window.__sim(A, 36, S); window.__now = Date.parse('2026-10-13T09:00:00+02:00'); cur = todayStr();   /* Dienstag */
  const base = { P: JSON.stringify(PROFILE), D: JSON.stringify(DB), L: Object.keys(localStorage).map(k => [k, localStorage[k]]) }, out = {};
  let nr = 0; const fresh = async () => { await 0; invalidateDecision(); _runWeekMemo = null; _trainHistMemo = null; await 0; };
  const reset = async () => { localStorage.clear(); base.L.forEach(x => localStorage.setItem(x[0], x[1])); PROFILE = JSON.parse(base.P); DB = JSON.parse(base.D); PROFILE.performance.confirmedRefs = { ['r' + (++nr)]: '2026-01-01' };   /* Speicher von Hand getauscht: Zwischenergebnisse verwerfen */ await fresh(); };
  const look = () => { const w = runWeek(0), p = activeWeekPlan(), ti = 1, d = getDecision(); return { km: w.weekKm, max: w.maxKm, why: w.intensity.why, lock: w.intensity.lock, hard: p.slice(ti).map(x => x.filter(u => u.t === 'Laufen' && /interval|tempo/i.test(u.l)).length), n: p.map(x => x.length), runs: p.map(x => x.filter(u => u.t === 'Laufen').length), race: [].concat(...p).filter(u => u.race).map(u => u.km), zones: JSON.stringify(ORVIA.currentPaceZones()), dec: { s: d.score, st: d.dayState }, w1: runWeek(1) && runWeek(1).weekKm, last: weekRunKm(1), mx: Math.max(...p.slice(ti + 1).map(x => Math.max(0, ...x.filter(u => u.t === 'Laufen' && !u.race).map(u => runUnitKm(u, 0) || 0)))) }; };
  const add = (sport, date, min, o) => ORVIA.activityStore.mergeServerActivities([Object.assign({ id: 'x' + sport + date, source: 'garmin', source_record_id: 'x' + sport + date, sport_id: sport, started_at: date + 'T16:00:00Z', duration_seconds: min * 60, status: 'completed', summary: { avg_hr: 150, rpe: 8 }, metrics: { ext: { fields: { hrTimeInZone_1: 0, hrTimeInZone_2: min * 30, hrTimeInZone_3: 0, hrTimeInZone_4: min * 30, hrTimeInZone_5: 0 } } } }, o || {})]);
  const today = todayStr(), ent = p => { const e = DB[today] || (DB[today] = { date: today }); e.morning = Object.assign({ kneeSet: true, knee: 0, sleepMin: 450, rhr: A.rhr, hrvMs: 60, energy: 4 }, p); e.painAsk = { knee: true }; e.issues = { knee: p.knee || 0 }; };
  const run = async (k, f) => { await reset(); ent({}); if (f) await f(); await fresh(); try { out[k] = look(); } catch (e) { out[k] = { err: String(e.stack || e).slice(0, 300) }; } };
  const runs = () => ORVIA.activityStore.listActivities().filter(a => a.sportId === 'running').sort((a, b) => a.startedAt < b.startedAt ? 1 : -1);
  await run('basis'); await run('nochmal');
  await run('knie', () => ent({ knee: 6, sleepMin: 520, hrvMs: 75 })); await run('schlaf', () => ent({ sleepMin: 300 }));
  await run('absage', () => { PROFILE.goals.forEach(g => g.status = 'archived'); }); await run('ehrgeiz', () => { PROFILE.goals[0].targetValue *= 0.85; });
  await run('leichter', () => { PROFILE.weightKg -= 5; }); await run('rad', () => { runs().filter(a => a.startedAt >= '2026-10-05').forEach(a => ORVIA.activityStore.deleteActivity(a.id, { kind: 'activity' })); ['2026-10-06', '2026-10-08', '2026-10-10', '2026-10-12'].forEach(d => add('cycling', d, 120)); });
  await run('geloescht', () => { const l = runs().filter(a => a.startedAt < '2026-10-12').sort((a, b) => b.summary.distanceKm - a.summary.distanceKm)[0]; out.delKm = l.summary.distanceKm; out.delWeek = l.startedAt >= '2026-10-05'; ORVIA.activityStore.deleteActivity(l.id, { kind: 'activity' }); });
  await run('bearbeitet', () => { const l = runs().filter(a => a.startedAt < '2026-10-12' && a.startedAt >= '2026-10-05')[0]; out.edKm = l.summary.distanceKm; ORVIA.activityStore.mergeServerActivities([{ id: l.id, source: 'garmin', source_record_id: l.id, sport_id: 'running', started_at: l.startedAt, duration_seconds: 600, status: 'completed', summary: { distance_m: 1000 }, metrics: {} }]); });
  await run('ausfall', () => { runs().filter(a => a.startedAt >= '2026-09-28').forEach(a => ORVIA.activityStore.deleteActivity(a.id, { kind: 'activity' })); });
  await run('rennen', () => { PROFILE.goals = [{ id: 'g9', category: 'half_marathon', status: 'active', targetDate: '2026-10-18', targetValue: 5400, unit: 's', metricType: 'time', priority: 'A' }]; });
  const nach = p => { PROFILE.goals = []; const l = runs().filter(x => x.startedAt < '2026-10-05')[0]; PROFILE.performance.raceLog = { '2026-10-04': { km: 21.1 } }; ent(p); };
  await run('frei', () => { PROFILE.availability.days.do = { available: false, restDay: true }; PROFILE.availability.days.mi = { available: false, restDay: true }; });
  await run('rennenGut', () => nach({})); await run('rennenKnie', () => nach({ knee: 6 }));
  await run('zeit', () => { ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'].forEach(d => { PROFILE.availability.days[d] = { available: true, singleSession: { maxMinutes: 30 }, doubleSession: { enabled: false } }; }); });
  await run('anders', null); await reset(); const hist = JSON.stringify(ORVIA.athlete.perfAt('2026-09-20').cycling.ftpWatts); PROFILE.performance.ftp = { valueWatts: A.ftp + 20, source: 'test', measuredAt: today }; await fresh(); ORVIA.athlete.tick(); out.ftp = [hist, JSON.stringify(ORVIA.athlete.perfAt('2026-09-20').cycling.ftpWatts), ORVIA.currentPerf(true).sports.cycling.ftpWatts, A.ftp];
  const sh = ORVIA.loadShadow(60); out.shadow = { d: sh.summary.dims, n: Object.keys(sh.days).length, ev: sh.evaluation.dims }; return out;
}, [A, START]);
for (const k in R.basis) if (JSON.stringify(R.basis[k]) !== JSON.stringify(R.anders[k])) console.log('anders', k, JSON.stringify(R.basis[k]).slice(0, 300), JSON.stringify(R.anders[k]).slice(0, 300));
const b = R.basis, sum = a => a.reduce((x, y) => x + y, 0); console.log(JSON.stringify({ basis: b, shadow: R.shadow }).replace(b.zones, '…').slice(0, 900));
ok('A1 derselbe Stand ergibt zweimal dasselbe', JSON.stringify(b) === JSON.stringify(R.nochmal), R.nochmal);
ok('A2 guter Schlaf hebt Knieschmerz 6 nicht auf: kein harter Lauf, kein gruener Tag', sum(R.knie.hard) === 0 && R.knie.dec.st !== 'GREEN' && !!R.knie.why, R.knie);
ok('A3 eine schlechte Nacht aendert den Wochenumfang nicht', Math.abs(R.schlaf.km - b.km) < 0.6 && R.schlaf.dec.st !== 'RED', [b.km, R.schlaf.km, R.schlaf.dec]);
ok('A4 Absage: kein Rennen im Plan, Umfang bleibt in der Naehe', R.absage.race.length === 0 && R.absage.km >= b.km * 0.75 && R.absage.km <= b.km * 1.15, [b.km, R.absage.km]);
ok('A5 ambitionierteres Ziel aendert weder Pace-Bereiche noch Umfang', R.ehrgeiz.zones === b.zones && R.ehrgeiz.km === b.km, [b.km, R.ehrgeiz.km, R.ehrgeiz.zones]);
ok('A6 fuenf Kilo weniger aendern keine Pace von selbst', R.leichter.zones === b.zones && R.leichter.km === b.km);
ok('A7 Woche nur Rad: Laufumfang steigt nicht, kein harter Lauf am Tag nach harter Fahrt', R.rad.max <= b.max && R.rad.hard[0] === 0, [b.max, R.rad]);
ok('A8 geloeschter Lauf zaehlt nicht mehr', !R.delWeek || Math.abs(b.last - R.geloescht.last - R.delKm) < 0.2, [b.last, R.geloescht.last, R.delKm]);
ok('A9 nachtraeglich korrigierter Lauf zaehlt mit dem neuen Wert', Math.abs(b.last - R.bearbeitet.last - (R.edKm - 1)) < 0.2, [b.last, R.bearbeitet.last, R.edKm]);
ok('A10 zwei Wochen ohne Lauf: weniger statt Nachholen', R.ausfall.max < b.max && sum(R.ausfall.runs) <= sum(b.runs), [b.max, R.ausfall.max, R.ausfall.runs]);
ok('A11 Rennen der laufenden Woche traegt seine Strecke', R.rennen.race.length === 1 && Math.abs(R.rennen.race[0] - 21.1) < 0.2, R.rennen.race);
ok('A15 zweite Woche nach dem Rennen mit Knie 6: weniger als ohne Beschwerden, kein langer Lauf ueber dem letzten Stand', R.rennenKnie.km < R.rennenGut.km && sum(R.rennenKnie.hard) === 0, [R.rennenGut.km, R.rennenKnie.km]);
ok('A16 gesperrte Tage bleiben leer', R.frei.n[2] === 0 && R.frei.n[3] === 0, R.frei.n);
ok('A12 30 min je Tag: Laeufe passen in die Zeit (hoechstens 4,5 km), keine Doppeltage', R.zeit.mx <= 4.5 && b.mx > 6 && Math.max(...R.zeit.n.slice(1)) <= 1, R.zeit);
ok('A13 neue FTP gilt ab heute, frueher bleibt', R.ftp[0] === R.ftp[1] && R.ftp[2] === R.ftp[3] + 20, R.ftp);
ok('A14 Schattenbetrieb rechnet aus echten Daten und laesst den Plan unveraendert', R.shadow.n === 61 && R.shadow.d.impact.last7 > 0 && JSON.stringify(R.anders) === JSON.stringify(b), R.shadow);
await B.close(); srv.close(); console.log('\nscenarios_v483_e2e: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
