/* ORVIA · v8-471 — Regressionen aus der unabhaengigen Pruefung von v8-470, ueber die echte App nachgestellt
   node supabase/tests/intensity_v471_e2e_test.mjs */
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
/* Jeder Fall: frisches Konto, Montag 14.12.2026 (oder day), Laeufe [Datum, km, HF, Uhrzeit, Zusatz] */
const base = (o) => pg.evaluate(async (o) => { try { ORVIA.activityStore.listActivities().forEach(a => ORVIA.activityStore.deleteActivity(a.id, { kind: 'activity' })); } catch (e) {} const u = +(localStorage.getItem('zz_n') || 0) + 1; localStorage.setItem('zz_n', u); ORVIA.user = { id: 'u' + u }; DB = { _v: 4 };
  PROFILE.sports[0].level = o.level || 'intermediate'; PROFILE.hfMax = 194; PROFILE.weekPlan = o.plan || [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }], [], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []];
  (o.db || []).forEach(([d, e]) => { DB[d] = Object.assign({ date: d }, e); });
  ORVIA.activityStore.mergeServerActivities((o.runs || []).map(([d, km, hr, at, x], i) => ({ id: 'k' + u + '_' + i, source: 'garmin', source_record_id: 'k' + u + '_' + i, sport_id: (x && x.sport) || 'running', started_at: d + 'T' + (at || '17:00') + ':00+01:00', duration_seconds: (x && x.min ? x.min * 60 : km * 400), status: 'completed', summary: { distance_m: km * 1000, avg_hr: hr }, metrics: (x && x.metrics) || {}, title: x && x.title })));
  if (o.link) ORVIA.planAutoLink.run(); if (typeof _linkedMemo !== 'undefined') _linkedMemo = null; _runWeekMemo = null; if (typeof _trainHistMemo !== 'undefined') _trainHistMemo = null; invalidateDecision(); const w = runWeek(0), plan = activeWeekPlan(), next = [1, 2, 3].map(n => runWeek(n).weekKm);
  const cards = plan.map(d => d.filter(x => x.t === 'Laufen').map(x => ({ id: x.id, l: x.l, km: runUnitKm(x, 0) }))); const all = cards.flat(); return { km: w.weekKm, long: w.longKm, next, sum: Math.round(all.reduce((a, c) => a + (c.km || 0), 0) * 10) / 10, cards, hard: all.filter(c => /Tempo|Interv/.test(c.l)).length, g: w.intensity, by: w.intensity && w.intensity.byId }; }, o);
/* Vier volle Wochen zu je k km: drei Laeufe, locker gemessen (Zonen) */
const Z = (min, hard) => ({ hrTimeInZone_1: 0, hrTimeInZone_2: (min - hard) * 60, hrTimeInZone_3: 0, hrTimeInZone_4: hard * 60, hrTimeInZone_5: 0 });
const z = (km, hard) => ({ metrics: { ext: { fields: Z(km * 400 / 60, hard || 0) } } });
const D = n => new Date(Date.parse('2026-12-14T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weeks = (k) => [1, 2, 3, 4].flatMap(w => [1, 3, 5].map(d => [D(-7 * w + d), k / 3, 128, null, z(k / 3)]));
await open('2026-12-14');
/* 1 · Umfang */
for (const k of [4, 9, 10, 11, 12, 15, 25]) { const r = await base({ runs: weeks(k) }); const lim = r.hard ? k : Math.max(6, k + 3);
  ok('U' + k + ' vier Wochen zu ' + k + ' km: hoechstens ' + lim + ' km, Anzeige = Summe der Karten', r.km <= lim + 0.05 && Math.abs(r.sum - r.km) < 0.05 && r.next.every((x, i) => x <= (i ? r.next[i - 1] : Math.max(r.km, k)) + 3.05), r.km + ' km, Karten ' + r.sum + ', hart ' + r.hard + ', danach ' + r.next.join('/')); }
const l1 = await base({ runs: weeks(9).map(r => [r[0], r[1], r[2], r[3], r[4]]) }); ok('U-L Long Run hoechstens +1 km ueber dem laengsten (3 km)', l1.long <= 4, l1.long);
const pz = await base({ runs: [[D(-24), 5, 128], [D(-22), 5, 128], [D(-20), 5, 128], [D(-17), 5, 128]] }); ok('U-P zwei Wochen Pause: Wiedereinstieg bei hoechstens 6 km statt altem Stand', pz.km <= 6, pz.km);
const wb = await base({ runs: weeks(12), db: [[D(-1), { issues: { hip: 5 } }]] }); ok('U-B Beschwerden: kein Umfangszuwachs', wb.km <= 12 && wb.hard === 0, wb.km);
/* 2 · Intensitaetsbestimmung */
const avg = async hr => (await base({ runs: weeks(12).map(r => [r[0], r[1], hr]) })); const sc = []; for (let h = 146; h <= 160; h += 2) sc.push(await avg(h)); const a5 = sc[0], a6 = sc[7], uq = new Set(sc.map(r => r.hard + '/' + r.g.easy.share));
ok('I1 Durchschnittspuls 146 bis 160: Entscheidung kippt nicht', uq.size === 1, [...uq].join(' , '));
ok('I2 Durchschnittspuls allein ergibt keinen gemessenen Lockeranteil', a5.g.easy.share == null && a6.g.easy.share == null, a5.g.easy.share + ' / ' + a6.g.easy.share);
const half = await base({ runs: weeks(12).map(r => [r[0], r[1], 128, null, { metrics: { ext: { fields: Z(r[1] * 400 / 60 * 0.6, 0) } } }]) }); ok('I3 nicht gemessene Zeit bleibt unbekannt', half.g.easy.knownMin < 0.65 * 4 * 12 * 400 / 60, half.g.easy.knownMin);
const st = (hr) => { const t = [], h = []; for (let i = 0; i <= 1600; i += 10) { t.push(i); h.push(hr(i)); } return { metrics: { streams: { time: t, heart_rate: h } } }; };
const sr = await base({ runs: weeks(12).map(r => [r[0], r[1], 158, null, st(i => i < 800 ? 140 : 176)]) }); ok('I4 Herzfrequenzverlauf wird gemessen, nicht gemittelt', Math.abs(sr.g.easy.share - 0.5) < 0.03 && sr.g.easy.basis === 'hr_stream_hrmax', sr.g.easy.share + ' ' + sr.g.easy.basis);
await pg.evaluate(() => { window._metricsResolved = { date: todayStr(), resolved: { lactate_threshold_hr: { value: 180, metricDate: '2026-10-01' } } }; }); const lt = await base({ runs: weeks(12).map(r => [r[0], r[1], 158, null, st(() => 158)]) }); ok('I5 eigene Schwelle schlaegt HFmax (158 ist bei Schwelle 180 locker)', lt.g.easy.share === 1 && lt.g.easy.basis === 'hr_stream_lthr', lt.g.easy.share + ' ' + lt.g.easy.basis);
await pg.evaluate(() => { window._metricsResolved = null; });
ok('I6 zu wenig gemessen: 80-%-Regel entscheidet nicht, Karte sagt es', (await base({ runs: weeks(12).map((r, i) => i ? [r[0], r[1], 165] : [r[0], r[1], 165, null, z(r[1], 20)]) })).g.easy.ok === false);
/* 3 · heute schon hart gelaufen */
await open('2026-12-16');
const PL = [[], [], [{ id: 'w1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [], [], [{ id: 's1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], []];
const h = await base({ plan: PL, runs: weeks(15).concat([[D(2), 5, 170, '07:00', z(5, 14)]]) }); ok('H1 heute ungeplant hart gelaufen: Samstag sofort nicht mehr hart', h.by.s1.kind === 'easy', JSON.stringify(h.by));
const PT = PL.map(d => d.slice()); PT[2] = [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }]; const h2 = await base({ plan: PT, link: true, runs: weeks(15).concat([[D(2), 5, 170, '07:00', z(5, 14)]]) }); ok('H2 zugeordnet: zaehlt einmal, Samstag gesperrt', h2.by.s1.kind === 'easy' && !h2.by.w1, JSON.stringify(h2.by));
/* 4 · Beschwerden */
const old = await base({ runs: weeks(15), db: [['2026-10-01', { morning: { knee: 4 } }], ['2026-10-03', { morning: { knee: 5 } }]] }); ok('B1 Sperre faellt nicht durch Zeitablauf', old.g.lock && old.g.lock.region === 'knee' && Object.values(old.by).every(x => x.kind === 'easy'), JSON.stringify(old.g.lock));
const one = await base({ runs: weeks(15), db: [['2026-10-01', { morning: { knee: 4 } }], ['2026-10-03', { morning: { knee: 5 } }], ['2026-12-10', { morning: { knee: 0 }, painAsk: { knee: 1 } }]] }); ok('B2 eine gute Rueckmeldung reicht nicht', !!one.g.lock);
const two = await base({ runs: weeks(15), db: [['2026-10-01', { morning: { knee: 4 } }], ['2026-10-03', { morning: { knee: 5 } }], ['2026-12-10', { morning: { knee: 0 }, painAsk: { knee: 1 } }], ['2026-12-11', { morning: { knee: 1 } }]] }); ok('B3 zwei gute Rueckmeldungen heben sie auf', !two.g.lock);
/* 5 · Regeneration nach Uhrzeit */
await open('2026-12-15');
const big = [1, 2, 3, 4].flatMap(w => [0, 1, 3, 5].map(d => [D(-7 * w + d), 7, 128, '07:00', z(7, w === 2 && d === 5 ? 12 : 0)]));
const P2 = [[], [], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], [{ id: 'q1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }]];
await open('2026-12-14'); const P3 = P2.map(() => []); P3[1] = P2[2]; P3[5] = P2[5]; P3[3] = P2[4];
const so = await base({ plan: P3, runs: big.concat([[D(-1), 7, 165, '20:15', z(7, 15)]]) }); ok('R1 So 20:15 hart → Di morgens sind keine 48 h', so.by.w1.kind === 'easy', JSON.stringify(so.by));
const fr = await base({ plan: P3, runs: big.concat([[D(-1), 7, 165, '06:00', z(7, 15)]]) }); ok('R2 So 06:00 hart → Di 07:00 sind ueber 48 h: erlaubt', fr.by.w1.kind !== 'easy', JSON.stringify(fr.by));
const nt = await base({ plan: P3, runs: big, db: [[D(-1), { sessions: { Laufen: { dist: 7, dur: 45, rpe: 9 } } }]] }); ok('R3 ohne Uhrzeit: spaetester Zeitpunkt angenommen', nt.by.w1.kind === 'easy', JSON.stringify(nt.by));
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
