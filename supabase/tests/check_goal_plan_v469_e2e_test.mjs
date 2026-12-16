/* ORVIA · v8-469 — Zielzeit, Zuordnung am selben Tag, Umfang in Schritten, Check-in aus der Uhr
   node supabase/tests/check_goal_plan_v469_e2e_test.mjs */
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
    issues: ['hip'], goals: [{ id: 'g1', motivation: 'Fuer mich', category: 'half_marathon', title: 'Halbmarathon', status: 'active', priority: 1, targetDate: '2027-05-09', targetValue: 7800, unit: 's', metricType: 'time' }] }));
  localStorage.setItem('gian_checkins_v2', JSON.stringify({ _v: 4, '2026-12-02': { date: '2026-12-02', issues: { hip: 3 }, morning: { knee: 0, ill: false, sleepMin: 420 } } })); });
const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
await pg.goto('http://127.0.0.1:' + srv.address().port + '/', { waitUntil: 'load' }); await pg.waitForTimeout(900);
await pg.evaluate(() => { document.documentElement.classList.remove('orvia-gated'); document.querySelectorAll('.orvia-gate').forEach(e => e.remove()); try { gmStoryClose(); } catch (e) {} });
/* 1 · Zielzeit */
const G = (list) => pg.evaluate(async (list) => { const out = {}; const wait = ms => new Promise(x => setTimeout(x, ms)); const cur = () => listGoals().find(g => g.id === 'g1');
  for (const [v, how] of list) { PROFILE.goals.find(g => g.id === 'g1').targetValue = 7800; openGoalEditor('g1'); for (let i = 0; i < 3; i++) gwNext(); const el = document.getElementById('gw_tgt_time'); el.value = v; gwTimePreview(); const prev = document.getElementById('gw_time_prev').textContent;
    const st = window._gw.step; if (how === 'save') gwSave(); else { for (let i = 0; i < 3; i++) gwNext(); if (window._gw.step !== st) gwSave(); } await wait(60);
    const err = (document.getElementById('gw_time_err') || {}).textContent || ''; out[v + '|' + how] = { v: cur().targetValue, m: cur().motivation, prev, err, stay: window._gw && document.getElementById('gw_tgt_time') ? window._gw.step : null }; _closeM('_goalEd'); document.querySelectorAll('.orvia-sheet-backdrop').forEach(e => e.remove()); document.body.style.overflow = ''; await wait(20); }
  return out; }, list);
const forms = ['1:50', '1:50 h', '1h50', '1 Std 50 min', '1:50:00', '1,50', '15000', 'unter 1:50'];
const g = await G(forms.map(f => [f, 'save']).concat([['1:50', 'weiter'], ['abc', 'save'], ['abc', 'weiter']]));
ok('G1 alle Schreibweisen von 1:50 werden als 1:50:00 gespeichert', forms.every(f => g[f + '|save'].v === 6600), forms.map(f => f + '=' + g[f + '|save'].v).join(', '));
ok('G2 Weg ueber alle sieben Schritte speichert ebenso', g['1:50|weiter'].v === 6600);
ok('G3 Unlesbares loescht die alte Zeit nicht und sagt es', ['abc|save', 'abc|weiter'].every(k => g[k].v === 7800 && g[k].err && g[k].stay === 3), JSON.stringify(g['abc|save']));
ok('G4 Vorschau zeigt, was gespeichert wird', /1:50/.test(g['1:50|save'].prev) && /\/km/.test(g['1:50|save'].prev), g['1:50|save'].prev);
ok('G5 Motivation geht beim Bearbeiten nicht verloren', g['1:50|save'].m === 'Fuer mich');
const tri = await pg.evaluate(() => [['10:30', 'ironman'], ['2:30', 'triathlon'], ['1:50', 'half_marathon'], ['45:00', 'run_10k']].map(x => ORVIA.performanceInput.parseGoalTime(x[0], x[1]).seconds));
ok('G6 Ironman 10:30 und Triathlon 2:30 sind Stunden', tri[0] === 37800 && tri[1] === 9000 && tri[2] === 6600 && tri[3] === 2700, tri.join());
const clean = () => pg.evaluate(() => { [...document.body.children].forEach(e => { const c = getComputedStyle(e); if (c.position === 'fixed' && +c.zIndex > 100 && e.offsetHeight > 700) e.style.display = 'none'; }); });
/* 2 · Zuordnung + 3 · Umfang: Gians Lauf vom Mittwoch lag beim Montag */
const p = await pg.evaluate(async () => { ORVIA.user = { id: 'u1' }; window.gmLevel = () => 'p'; const run = (id, d, km, m) => ({ id, source: 'garmin', source_record_id: id, sport_id: 'running', started_at: d + 'T16:00:00Z', duration_seconds: km * 514, status: 'completed', summary: { distance_m: km * 1000, avg_hr: 128 }, metrics: m || {} });
  const mon = activeWeekPlan()[0].find(u => u.t === 'Laufen') || { id: 'm1' }, occ = 'po:2026-12-14:' + mon.id;
  ORVIA.activityStore.mergeServerActivities([run('r1', '2026-12-16', 3.9, { plannedSessionId: occ, planLinkCorrection: { toOccurrenceId: occ, method: 'auto', reason: 'auto_same_week' } }), run('o1', '2026-12-09', 4), run('o2', '2026-12-02', 4), run('o3', '2026-11-25', 3)]);
  _runWeekMemo = null; const a1 = ORVIA.planAutoLink.run(); const link = () => ORVIA.activityStore.planLinkOf(ORVIA.activityStore.getActivityById('r1')); const after = link(); const again = ORVIA.planAutoLink.run();
  _runWeekMemo = null; invalidateDecision(); const km = [0, 1, 2, 3].map(n => { const w = runWeek(n); return { km: w.weekKm, n: Object.keys(w.byId).length, drop: (w.dropped || []).length }; });
  const wk = activeWeekPlan(), wk1 = gmPlanForOffset(1).days; showTab('plan'); await new Promise(x => setTimeout(x, 500));
  return { before: occ, after, again: again.applied, km, hist: [1, 2, 3, 4].map(weekRunKm), days: wk.map(d => d.map(u => u.t + ' ' + u.l + (u.volumeAdjusted ? '*' : '') + (runUnitKm(u, 0) != null ? ' ' + runUnitKm(u, 0) : ''))), next: wk1.map(d => d.map(u => u.t + (u.volumeAdjusted ? '*' : ''))), stored: JSON.stringify(PROFILE.weekPlan || '').includes('volumeAdjusted'), t: document.getElementById('tab-plan').innerText }; }).catch(e => ({ e: String(e) }));
ok('Z1 GIANS FALL: der Lauf vom Mittwoch haengt nicht mehr am Montag', !p.e && !/2026-12-14/.test(p.after || '') && (p.after == null || /2026-12-16/.test(p.after)), p.e || p.before + ' → ' + p.after); ok('Z2 zweiter Durchlauf aendert nichts', p.again === 0);
const wed = p.t && p.t.slice(p.t.search(/Mi[^\n]*16\.12/), p.t.search(/Do[^\n]*17\.12/)), mo = p.t && p.t.slice(p.t.search(/Mo[^\n]*14\.12/), p.t.search(/Di[^\n]*15\.12/));
ok('Z3 die 3,9 km stehen beim Mittwoch, nicht beim Montag', /3,9 km/.test(wed) && !/3,9 km/.test(mo), (wed || '').replace(/\n/g, ' ').slice(0, 260));
ok('U1 Umfang steigt schrittweise statt zu springen', p.km && p.km[0].km <= 7.5 && p.km.every((w, i) => !i || w.km - p.km[i - 1].km <= 3.5), JSON.stringify(p.km) + ' Historie ' + JSON.stringify(p.hist));
ok('U2 weggefallene Laeufe sind ersetzt, nichts davon gespeichert', p.days && p.days.flat().some(x => /\*/.test(x)) && !p.stored, JSON.stringify(p.days));
ok('U3 Vergangenes und Heute bleiben unberuehrt', p.days && !p.days.slice(0, 3).flat().some(x => /\*/.test(x)));
if (process.env.SHOT) await clean(), await pg.screenshot({ path: process.env.SHOT + '-plan.png', fullPage: true });
const hero = await pg.evaluate(() => { showTab('heute'); renderDay(); return [gmTodayDoneLabel(), /Tempo starten/.test(document.getElementById('tab-heute').innerText)]; });
ok('Z4 erledigte Einheit: Startseite laedt nicht mehr zum Start ein', hero[0] === 'Tempo' && !hero[1], hero.join());
/* 4 · Check-in */
const c = await pg.evaluate(async () => { const rows = [], add = (d, t, v) => rows.push({ id: d + t, metric_type: t, metric_date: d, measured_at: d + 'T06:00:00Z', source_type: 'garmin', validity: 'valid', is_manual_override: false, [typeof v === 'string' ? 'value_text' : 'value_numeric']: v });
  for (let n = 0; n < 30; n++) { const k = dkey(-n); add(k, 'sleep_duration_min', 399); add(k, 'sleep_score', n ? 80 : 74); add(k, 'resting_hr', 59); add(k, 'hrv_ms', 40); add(k, 'hrv_status', 'unbalanced'); add(k, 'body_battery', 70); add(k, 'stress_avg', n === 1 ? 41 : n ? 25 : 9); }
  ORVIA.repos.metrics.listRecent = async () => ({ success: true, data: rows }); await ORVIA.watchDay.refresh({ force: true }); invalidateDecision(); showTab('heute'); renderDay(); await new Promise(x => setTimeout(x, 400)); const q = document.getElementById('morningForm');
  toggleCheckinCard(); const closed = q.innerText, inputs = q.querySelectorAll('input,.chip').length, ctx = recoveryCtx(todayStr()).stressAvg, m = dayMorning(todayStr()), s0 = getDecision().score; const shot1 = 1;
  return { closed, inputs, ctx, stress: m.stress, sq: m.sleepQ, parts: getDecision()._r.parts.map(p => p[0]), s0 }; });
ok('C1 geschlossen: nur Uhrwerte, kein Regler, kein Chip', c.inputs === 0 && /Schlaf-Score/.test(c.closed) && /74/.test(c.closed) && !/Hüfte|Warnzeichen|Befinden|Beine|Muskel|Schlafqualität/.test(c.closed), c.inputs + ' · ' + c.closed.replace(/\n/g, ' '));
ok('C2 Stress = Durchschnitt von gestern, in Anzeige und Rechnung', c.ctx === 41 && c.stress === 'Med' && /Ø 41/.test(c.closed), c.ctx + ' ' + c.stress);
ok('C3 Schlafqualitaet = Schlaf-Score, zaehlt nur einmal', c.sq === 7.4 && c.parts.includes('Schlaf-Score (Gerät)') && !c.parts.includes('Schlafgefühl'), c.parts.join(','));
if (process.env.SHOT) { await clean(); await pg.evaluate(() => document.getElementById('checkinCard').scrollIntoView()); await pg.waitForTimeout(400); await pg.screenshot({ path: process.env.SHOT + '-ci1.png' }); }
const o = await pg.evaluate(async () => { ciToggleReport(); await new Promise(x => setTimeout(x, 100)); const q = document.getElementById('morningForm'); const t = q.innerText, red = !!document.getElementById('m_redFlags') || /Brustschmerz|Brust/.test(q.textContent); return { t, red, hip: /Hüfte/.test(t) }; });
ok('C4 offen: Krankheit, Schmerz, Warnzeichen erreichbar — aber keine Huefte nach zwei Wochen ohne Schmerz', o.red && /Krank/.test(o.t) && /Schmerz an einer Stelle/.test(o.t) && !o.hip, o.t.replace(/\n/g, ' ').slice(0, 300));
if (process.env.SHOT) { await pg.waitForTimeout(300); await pg.screenshot({ path: process.env.SHOT + '-ci2.png', fullPage: true }); }
const s = await pg.evaluate(async () => { logIssue('hip', 6); closeSupp(); window._ciOpen = true; renderMorning(); const shown = /Hüfte/.test(document.getElementById('morningForm').innerText); saveMorning(); await new Promise(x => setTimeout(x, 300)); invalidateDecision(); const d = getDecision(), e = entry(todayStr()); return { shown, v: e.issues.hip, st: d.dayState, sc: d.score, closed: !window._ciOpen }; });
ok('C5 gemeldete Huefte bleibt gespeichert und wirkt', s.shown && s.v === 6 && s.closed && (s.st !== 'GREEN' || s.sc < c.s0), c.s0 + ' → ' + s.sc + ' ' + s.st);
const nw = await pg.evaluate(() => { ORVIA.user = { id: 'u9' }; invalidateDecision(); renderMorning(); return document.getElementById('morningForm').querySelectorAll('input,.chip').length; });
ok('C6 ohne Uhrdaten bleibt das volle Formular', nw > 5, nw);
ok('E1 keine Seitenfehler', errs.length === 0, errs.slice(0, 2).join(' | '));
await B.close(); srv.close(); console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
