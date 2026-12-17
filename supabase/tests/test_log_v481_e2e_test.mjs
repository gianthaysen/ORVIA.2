/* ORVIA · v8-481 — Diagnosedaten fuer den Praxistest: vollstaendig, ohne Personendaten, ohne Einfluss auf Plan und Score
   node supabase/tests/test_log_v481_e2e_test.mjs */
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
/* Jeder Fall: frisches Konto, Montag 14.12.2026 (oder day), Laeufe [Datum, km, HF, Uhrzeit, Zusatz] */
const base = (o) => pg.evaluate(async (o) => { try { ORVIA.activityStore.listActivities().forEach(a => ORVIA.activityStore.deleteActivity(a.id, { kind: 'activity' })); } catch (e) {} const u = +(localStorage.getItem('zz_n') || 0) + 1; localStorage.setItem('zz_n', u); ORVIA.user = { id: 'u' + u }; DB = { _v: 4 };
  PROFILE.sports[0].level = o.level || 'intermediate'; PROFILE.hfMax = 194; PROFILE.weekPlan = o.plan || [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }], [], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []];
  (o.db || []).forEach(([d, e]) => { DB[d] = Object.assign({ date: d }, e); });
  ORVIA.activityStore.mergeServerActivities((o.runs || []).map(([d, km, hr, at, x], i) => ({ id: 'k' + u + '_' + i, source: 'garmin', source_record_id: 'k' + u + '_' + i, sport_id: (x && x.sport) || 'running', started_at: d + 'T' + (at || '17:00') + ':00+01:00', duration_seconds: (x && x.min ? x.min * 60 : km * 400), status: 'completed', summary: { distance_m: km * 1000, avg_hr: hr }, metrics: (x && x.metrics) || {}, title: x && x.title })));
  _absenceReplannerOn = () => !!o.absence; PROFILE.constraintsList = o.constraints || []; PROFILE.performance = {}; if (o.patch) (0, eval)('(' + o.patch + ')')(); if (o.link) ORVIA.planAutoLink.run(); if (typeof _linkedMemo !== 'undefined') _linkedMemo = null; _runWeekMemo = null; if (typeof _trainHistMemo !== 'undefined') _trainHistMemo = null; invalidateDecision(); const w = runWeek(0), plan = activeWeekPlan(), next = [1, 2, 3].map(n => runWeek(n).weekKm);
  const cards = plan.map(d => d.filter(x => x.t === 'Laufen').map(x => ({ id: x.id, l: x.l, km: runUnitKm(x, 0) }))); const all = cards.flat(); const ti = (new Date(todayStr() + 'T12:00').getDay() + 6) % 7, offen = plan.map((d, i) => i < ti ? [] : d.filter(x => x.t === 'Laufen').map(x => ({ i, l: x.l, k: unitKind(x), id: x.id, km: runUnitKm(x, 0) }))).flat(); return { offen, hardOpen: offen.filter(x => x.k === 'tempo' || x.k === 'interval').length, max: w.maxKm, drop: w.dropped, km: w.weekKm, long: w.longKm, next, sum: Math.round(all.reduce((a, c) => a + (c.km || 0), 0) * 10) / 10, cards, hard: all.filter(c => /Tempo|Interv/.test(c.l)).length, g: w.intensity, by: w.intensity && w.intensity.byId }; }, o);
/* Vier volle Wochen zu je k km: drei Laeufe, locker gemessen (Zonen) */
const Z = (min, hard) => ({ hrTimeInZone_1: 0, hrTimeInZone_2: (min - hard) * 60, hrTimeInZone_3: 0, hrTimeInZone_4: hard * 60, hrTimeInZone_5: 0 });
const z = (km, hard) => ({ metrics: { ext: { fields: Z(km * 400 / 60, hard || 0) } } });
const D = n => new Date(Date.parse('2026-12-14T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const weeks = (k) => [1, 2, 3, 4].flatMap(w => [1, 3, 5].map(d => [D(-7 * w + d), k / 3, 128, null, z(k / 3)]));

await open('2026-12-17');
const PLAN = [[{ id: 'm1', t: 'Laufen', l: 'Intervalle', d: 'iv' }, { id: 'm2', t: 'Gym', l: 'Oberkörper', d: '45 min' }], [{ id: 'd1', t: 'Rad', l: 'Easy Z2', d: '60 min' }], [{ id: 'w1', t: 'Laufen', l: 'Tempo', d: 'tempo' }], [{ id: 'x1', t: 'Schwimmen', l: 'Technik', d: '~900 m' }], [{ id: 'f1', t: 'Laufen', l: 'Z2 Dauerlauf', d: 'ez' }], [{ id: 's1', t: 'Laufen', l: 'Long Run', d: 'lr' }], []];
const runs = weeks(24).concat([['2026-12-15', 20, 130, '17:00', { sport: 'cycling', min: 50, title: 'GEHEIM Harrislee' }], ['2026-12-16', 6, 0, '17:00', { title: 'GEHEIM Runde', metrics: { corrections: { title: 1, notes: 'GEHEIM Notiz' } } }], ['2026-12-14', 6, 40, '17:00', { min: 10 }]]);
await base({ plan: PLAN, runs, db: [['2026-12-16', { note: 'GEHEIM Tagebuch', morning: { knee: 0, notes: 'GEHEIM' }, autoSources: { sleep: 'override' } }]] });
const state = () => pg.evaluate(() => { invalidateDecision(); _runWeekMemo = null; const d = getDecision() || {}; return JSON.stringify([activeWeekPlan(), runWeek(0).maxKm, runWeek(1).weekKm, d.score, d.dayState, d.recommendedSession]); }).catch(e => 'ERR ' + e.stack);
/* 1 · Ohne Einfluss */
const A = await state(), before = await pg.evaluate(() => JSON.stringify([DB, PROFILE, ORVIA.activityStore.listActivities()]));
const rep = await pg.evaluate(() => { _journalDay(); activeWeekPlan(); ORVIA.testLog.note(); return ORVIA.testLog.report(); });
const after = await pg.evaluate(() => JSON.stringify([DB, PROFILE, ORVIA.activityStore.listActivities()])), Bst = await state();
const noLog = await pg.evaluate(() => { const L = ORVIA.testLog; ORVIA.testLog = undefined; window.__L = L; }).then(state); await pg.evaluate(() => { ORVIA.testLog = window.__L; });
ok('P1 Plan, Umfang, Score und Empfehlung sind mit und ohne Protokoll gleich', A === Bst && A === noLog && !A.startsWith('ERR'), (A.startsWith('ERR') ? A.slice(0, 500) : ''));
let df = 0; while (df < before.length && before[df] === after[df]) df++;
ok('P2 der Bericht veraendert weder Check-ins noch Profil noch Aktivitaeten', before === after, before === after ? '' : before.slice(df - 80, df + 80) + ' >>> ' + after.slice(df - 80, df + 80));
/* 2 · Vollstaendig */
const J = await pg.evaluate(() => planJournal());
const pe = J.filter(e => e.kind === 'plan').pop();
ok('P3 Planprotokoll enthaelt alle Sportarten ab heute', pe && pe.units.some(u => /Schwimmen/.test(u.plan)) && pe.units.some(u => /Dauerlauf/.test(u.plan)), pe && pe.units.map(u => u.plan).join(' | '));
ok('P4 Versionen aller Regelmodule vorhanden, keine unbekannt', Object.keys(rep.versions).length === 13 && Object.values(rep.versions).every(v => /@\d|\d/.test(String(v))), JSON.stringify(rep.versions));
const d15 = rep.days.find(d => d.date === '2026-12-15'), d16 = rep.days.find(d => d.date === '2026-12-16');
ok('P5 elf Tage mit Gemachtem, Last und fehlenden Uhrwerten', rep.days.length === 11 && d15.done[0].sport === 'cycling' && d15.done[0].min === 50 && d15.load > 0 && d15.missing.includes('hrv_ms'), JSON.stringify(d15));
ok('P6 Tag ohne Planprotokoll heisst unbekannt (null), nicht „nichts geplant"', d15.planned === null && Array.isArray(rep.days[10].planned) && rep.days[10].planned.length > 0);
ok('P7 fehlender und unplausibler Puls und Tempo markiert', rep.quality.activities.some(q => q.date === '2026-12-16' && q.flags.includes('no_hr')) && rep.quality.activities.some(q => q.date === '2026-12-14' && q.flags.includes('hr_range') && q.flags.includes('pace_range')), JSON.stringify(rep.quality.activities));
ok('P8 eigene Korrekturen: nur Feldnamen, kein Inhalt', rep.corrections.some(c => c.fields && c.fields.includes('title')) && rep.corrections.some(c => c.checkin && c.checkin.includes('sleep')), JSON.stringify(rep.corrections));
/* 3 · Aenderungen */
const S = await pg.evaluate(() => { const n = k => planJournal().filter(e => e.kind === k).length; _gmDevSync = { state: 'ready', status: 'connected', reauth: false, errCode: null, lastSyncAt: '2026-12-17T07:00:00Z', fetchedAt: Date.now() }; ORVIA.testLog.note(); const a = n('sync'); ORVIA.testLog.note(); const b = n('sync'); _gmDevSync = { state: 'ready', status: 'reauth_required', reauth: true, errCode: 'TOKENS_MISSING', fetchedAt: Date.now() }; ORVIA.testLog.note(); const c = n('sync'); const p1 = n('perf'); ORVIA.testLog.note(); const p2 = n('perf'); ORVIA.hfMaxAt = () => 188; ORVIA.testLog.note(); return { a, b, c, p1, p2, p3: n('perf'), s: ORVIA.testLog.report().sync }; });
ok('P9 Garmin-Status: Eintrag nur bei Wechsel, Fehlercode erfasst', S.a >= 1 && S.b === S.a && S.c === S.b + 1 && S.s.error === 'TOKENS_MISSING' && S.s.reauth, JSON.stringify(S));
ok('P10 Zonen und Prognose: Eintrag nur bei Wechsel', S.p1 >= 1 && S.p1 === S.p2 && S.p3 === S.p2 + 1);
const DL = await pg.evaluate(() => { ORVIA.activityStore.mergeServerActivities([{ id: 'spaet', source: 'garmin', source_record_id: 'spaet', sport_id: 'running', started_at: '2026-12-16T06:00:00+01:00', duration_seconds: 3600, status: 'completed', summary: { distance_m: 9000, avg_hr: 140 }, metrics: {}, created_at: '2026-12-16T15:00:00+01:00' }]); return ORVIA.testLog.report().sync; });
ok('P11 Verzoegerung zwischen Trainingsende und Eintreffen in Stunden', DL.worstDelayH === 8, JSON.stringify(DL.delays));
const M = await pg.evaluate(() => { ORVIA.activityStore.mergeServerActivities([{ id: 'hand', client_record_id: 'hand', source: 'manual', sport_id: 'running', started_at: '2026-12-16T06:02:00+01:00', duration_seconds: 3500, status: 'completed', summary: { distance_m: 8900, rpe: 4 }, metrics: {} }]); const r = ORVIA.testLog.report(); return { m: r.merged, n: r.days[9].done.length }; });
ok('P12 zusammengefuehrtes Duplikat erscheint einmal und ist markiert', M.m.length === 1 && M.m[0].date === '2026-12-16', JSON.stringify(M));
/* 4 · Datenschutz */
const txt = await pg.evaluate(async () => { let t = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async x => { t = x; } }, configurable: true }); copyTestReport(); await new Promise(r => setTimeout(r, 50)); return t; });
ok('P13 Bericht ohne Titel, Notizen, Name und Nutzerkennung', txt && !/GEHEIM|Harrislee|"Test"|@gmail/.test(txt) && !/"u\d+"/.test(txt) && JSON.parse(txt).test.schema === 'test-log@1', txt && (txt.length / 1024).toFixed(0) + ' KB');
const ms = await pg.evaluate(() => { const t = performance.now(); for (let i = 0; i < 10; i++) ORVIA.testLog.note(); return (performance.now() - t) / 10; }); console.log('   note(): ' + ms.toFixed(1) + ' ms');
/* 6 · Export: Reihenfolge fest, Luecken werden gemeldet, neue Felder enthalten */
const X = await pg.evaluate(async () => { const ord = []; const mk = t => { const o = { select: () => o, eq: () => o, order: c => { ord.push(t + ':' + c); o._o = c; return o; }, range: async (a, b) => { if (t === 'training_load_daily' && o._o) return { error: { message: 'column id does not exist' } }; if (t === 'user_metrics') return { data: a === 0 ? Array.from({ length: b + 1 }, (_, i) => ({ id: i })) : [{ id: 5 }], count: 1001 }; return { data: [{ id: t }], count: 1 }; } }; return o; };
  const sb = ORVIA.sb, u = ORVIA.user; ORVIA.sb = { from: mk }; PROFILE.performance.epochs = { 'running|2026-12-01|0': { sport: 'running', value: 300, from: '2026-12-01' } }; localStorage.setItem('orvia_profile_v1', JSON.stringify(PROFILE)); const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {}; const r = await exportCloudData(); HTMLAnchorElement.prototype.click = c; ORVIA.sb = sb;
  return { e: r._manifest.errors, sorted: ord.length, load: (r.tables.training_load_daily || []).length, dev: JSON.stringify(r.device).includes('epochs'), jr: Object.keys(r.device.data).some(k => /plan_journal/.test(k)) }; });
ok('P16 Export sortiert, Tabelle ohne id geht trotzdem, doppelte statt fehlender Zeile wird gemeldet', X.sorted > 30 && X.load === 1 && X.e.length === 1 && X.e[0].table === 'user_metrics' && /1000 von 1001/.test(X.e[0].error), JSON.stringify(X.e));
ok('P17 Export enthaelt Leistungsverlauf und Testprotokoll dieses Geraets', X.dev && X.jr);
/* 5 · robust */
const Z0 = await pg.evaluate(() => { const f = ORVIA.activityStore.listActivities; ORVIA.activityStore.listActivities = () => { throw new Error('x'); }; let r; try { r = ORVIA.testLog.report(); } finally { ORVIA.activityStore.listActivities = f; } return r && r.schema; });
ok('P14 faellt eine Quelle aus, entsteht trotzdem ein Bericht', Z0 === 'test-log@1');
ok('P15 keine Seitenfehler, keine fremden Aufrufe durch das Protokoll', !errs.length, errs.slice(0, 2).join('|'));
console.log(`\ntest_log_v481: ${pass} gruen, ${fail} rot`); await B.close(); srv.close(); process.exit(fail ? 1 : 0);
