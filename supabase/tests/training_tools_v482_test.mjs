/* ORVIA · v8-482 — reine Module: Garmin-Saetze, Dosis, Radwatt, Wunschtage
   node supabase/tests/training_tools_v482_test.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), H = path.dirname(fileURLToPath(import.meta.url));
const ROOT = [path.join(H, '..', '..', 'app'), path.join(H, '..', '..')].find(p => fs.existsSync(path.join(p, 'index.html')) && fs.existsSync(path.join(p, 'js', 'ui.js')));
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null && i !== '' ? '  — ' + i : '')); c ? pass++ : fail++; };
global.window = globalThis; for (const f of ['training-domain', 'engine/load-profile', 'engine/week-plan-designer', 'engine/session-dose', 'engine/garmin-sets', 'engine/bike-power', 'engine/week-wishes']) require(path.join(ROOT, 'js', f + '.js'));
const G = ORVIA.garminSets, S = ORVIA.sessionDose, B = ORVIA.bikePower, W = ORVIA.weekWishes;

/* Pull-Training wie beschrieben: elf Saetze, dazwischen Pausen, unsortiert geliefert */
let t = Date.parse('2026-12-14T17:00:00Z'), mi = 0; const raw = [], A = (c, n, reps, g) => { raw.push({ setType: 'ACTIVE', startTime: new Date(t).toISOString().slice(0, 21), duration: 40, repetitionCount: reps, weight: g, messageIndex: mi++, exercises: [{ category: c, name: n, probability: 99 }] }); t += 4e4; raw.push({ setType: 'REST', startTime: new Date(t).toISOString().slice(0, 21), duration: 90, repetitionCount: 0, weight: 0, messageIndex: mi++, exercises: [] }); t += 9e4; };
[10, 9, 8].forEach(r => A('PULL_UP', 'LAT_PULLDOWN', r, 55000)); [10, 10, 9].forEach(r => A('ROW', 'SEATED_CABLE_ROW', r, 50000)); A('PULL_UP', 'PULL_UP', 8, 0); A('CURL', 'DUMBBELL_HAMMER_CURL', 12, 0); A('CURL', 'DUMBBELL_HAMMER_CURL', 0, 12000); A('ROW', 'T_BAR_ROW', 10, 40000); A('PULL_UP', 'BAND_ASSISTED_PULL_UP', 8, 20000);
const p = G.parse({ exerciseSets: raw.slice().reverse() }), by = k => p.exercises.find(e => e.key === k);
ok('S1 elf Saetze, elf Pausen, nichts verwechselt', p.ok && p.counts.active === 11 && p.counts.rest === 11 && p.exercises.reduce((n, e) => n + e.sets.length, 0) === 11, JSON.stringify(p.counts));
ok('S2 Reihenfolge, Gewicht in kg, Wiederholungen, Dauer und Pause je Satz', JSON.stringify(by('pull_up/lat_pulldown').sets.map(s => [s.reps, s.kg, s.durationS, s.restS])) === '[[10,55,40,90],[9,55,40,90],[8,55,40,90]]');
ok('S3 fehlende Werte sind unbekannt, nie 0', by('curl/dumbbell_hammer_curl').sets[0].kg === null && by('curl/dumbbell_hammer_curl').sets[1].reps === null && p.missing.kg === 1 && p.missing.reps === 1);
ok('S4 Koerpergewicht und Unterstuetzung getrennt', by('pull_up/pull_up').sets[0].kgFrom === 'bodyweight' && by('pull_up/band_assisted_pull_up').assisted && G.toSnapshot(p).find(e => /band/.test(e.garminKey)).sets[0].weight === null);
ok('S5 unbekannte Uebung bleibt unzugeordnet, eigene Zuordnung greift', !by('row/t_bar_row').known && G.parse(raw, { map: { 'row/t_bar_row': { exerciseId: 'X', name: 'T-Bar' } } }).exercises.find(e => e.key === 'row/t_bar_row').exerciseId === 'X');
const id = by('pull_up/lat_pulldown').sets[1].id, q = G.parse(raw.concat(raw), { edits: { [id]: { kg: 57.5 } } }), qs = q.exercises[0].sets;
ok('S6 doppelte Lieferung ergibt keine Duplikate, eigene Korrektur gewinnt', q.counts.active === 11 && qs[1].kg === 57.5 && qs[0].kg === 55);
ok('S7 gleicher Inhalt, gleicher Fingerabdruck; Garmin-Korrektur aendert ihn', G.parse(raw).mark === p.mark && G.parse(raw.map((x, i) => i ? x : Object.assign({}, x, { repetitionCount: 11 }))).mark !== p.mark);
ok('S8 unklare Einheit: kein geratenes Gewicht', (u => u.unitUnclear && u.exercises[0].sets[0].kg === null)(G.parse([{ setType: 'ACTIVE', weight: 55, repetitionCount: 8, exercises: [{ category: 'ROW', name: 'ROW' }] }])));
ok('S9 Muell und Leeres brechen nichts', [null, {}, [], [null, 3], { exerciseSets: [{ setType: 'REST' }] }].every(x => G.parse(x).ok === false) && G.toSnapshot(null) === null);

const L = { id: 'a', t: 'Gym', l: 'Beine · leicht', d: '45 min', plannedExercises: [{ exerciseId: 'x', sets: 4, minReps: 5, maxReps: 8, targetWeightKg: 80, targetRir: 2 }] }, e = S.align(L), e2 = S.align(e);
ok('D1 leicht aendert Dauer, Saetze, Reserve und Anstrengung gemeinsam', e.d === '30 min' && e.plannedExercises[0].sets === 2 && e.plannedExercises[0].targetRir === 4 && e.plannedExercises[0].targetWeightKg === null && S.effort(e, 'gym') === '3–4' && S.gym(e).setRpe === '5–6' && S.gym(e).rir === '4–5', JSON.stringify(e));
ok('D2 zweimal angewandt bleibt gleich, Eingabe unveraendert', e2 === e && L.d === '45 min' && L.plannedExercises[0].sets === 4);
ok('D3 normale Krafteinheit: Satz 7–8, ganze Einheit getrennt davon', S.gym({ t: 'Gym', l: 'Beine' }).setRpe === '7–8' && S.effort({ t: 'Gym', l: 'Beine' }, 'gym') === '6–7');
ok('D4 gespeicherter Rest „· leicht“ faellt aus dem Grundplan, selbst gewaehltes „leicht“ bleibt', S.align({ t: 'Gym', l: 'Ganzkörper · leicht · leicht', d: '45 min' }, true).l === 'Ganzkörper' && S.align({ t: 'Gym', l: 'Leichte Kraft' }, true).l === 'Leichte Kraft');
ok('D5 herabgestufter Lauf und Rad verlieren die harte Art', S.align({ t: 'Laufen', l: 'Z2 Dauerlauf', kind: 'interval' }).kind === 'easy' && S.align({ t: 'Rad', l: 'Easy Z2', kind: 'bike_hard', d: '4×8 min' }).d === '45 min');

const sum = (m, k) => B.plan({ minutes: m, kind: k, ftp: 160 }).total; let good = true; for (const k of ['recovery', 'easy', 'long']) for (let m = 10; m <= 240; m += 5) if (sum(m, k) !== m) good = false;
ok('R1 Summe der Abschnitte = Dauer, 10 bis 240 min', good);
const b = B.plan({ minutes: 45, kind: 'easy', ftp: 160 }), n = B.plan({ minutes: 45, kind: 'easy' });
ok('R2 160 W: lockerer Hauptteil 96–112 W', b.steps[2].loW === 96 && b.steps[2].hiW === 112 && b.steps[2].lo === 60, JSON.stringify(b.steps.map(s => [s.k, s.min, s.loW, s.hiW])));
ok('R3 ohne FTP keine Watt', !n.watts && B.flat(n).every(s => s.loW === null && s.hiW === null && s.rpe) && B.plan({ minutes: 45, kind: 'easy', ftp: NaN }).watts === false);
const z = B.zwo(B.plan({ kind: 'hard', reps: 4, repMin: 8, ftp: 160 }), 'A & <B>', 't'), dur = [...z.matchAll(/Repeat="(\d+)" OnDuration="(\d+)" OffDuration="(\d+)"/g)].reduce((a, m) => a + m[1] * (+m[2] + +m[3]), 0) + [...z.matchAll(/ Duration="(\d+)"/g)].reduce((a, m) => a + +m[1], 0);
ok('R4 Zwift-Datei: gleiche Gesamtdauer, Namen maskiert', dur / 60 === B.plan({ kind: 'hard', reps: 4, repMin: 8, ftp: 160 }).total && /A &amp; &lt;B&gt;/.test(z), dur / 60 + ' min');

const U = [['Laufen', 'Intervalle', 'iv'], ['Laufen', 'Z2 Dauerlauf', 'ez'], ['Laufen', 'Long Run', 'lr'], ['Rad', 'Easy Z2', '60 min'], ['Rad', 'Easy Z2', '45 min'], ['Schwimmen', 'Technik', '~900 m'], ['Gym', 'Oberkörper', '45 min'], ['Gym', 'Ganzkörper', '45 min'], ['Gym', 'Oberkörper B', '45 min']].map((x, i) => ({ id: 'u' + i, t: x[0], l: x[1], d: x[2] }));
const o = { off: { 3: 1 }, cap: [2, 2, 2, 0, 2, 2, 2] }, w0 = ORVIA.weekPlanDesigner.designWeek(U.map(x => Object.assign({}, x)), { restDayIdx: [3], doubleAllowedDayIdx: [0, 1, 2, 4, 5, 6], minRestDays: 0 }).days, at = (w, r) => w.findIndex(d => d.some(x => r.test(x.l))), ids = w => w.flat().map(x => x.id).sort().join();
ok('W1 Befund: ohne Wunsch liegt der lange Lauf am Samstag, sonntags Rad', at(w0, /Long/) === 5 && w0[6].some(x => x.t === 'Rad'));
const r = W.apply(w0, Object.assign({ wishes: [{ what: 'long', days: [6] }, { what: 'hard', days: [1] }] }, o));
ok('W2 langer Lauf am Sonntag, harter am Dienstag, kein Regelverstoss', at(r.days, /Long/) === 6 && at(r.days, /Interv/) === 1 && !W.check(r.days, o).filter(k => k !== 'muscle').length && !r.unmet.length, JSON.stringify(W.check(r.days, o)));
ok('W3 gleiche Einheiten, Donnerstag frei, Eingabe unveraendert', ids(r.days) === ids(w0) && !r.days[3].length && at(w0, /Long/) === 5);
const r3 = W.apply(w0, Object.assign({ wishes: [{ what: 'long', days: [6], fixed: true }, { what: 'hard', days: [0], fixed: true }] }, o));
ok('W4 langer Lauf So und harter Lauf Mo: Wochenwechsel wird erkannt und begruendet, nicht erzwungen', r3.unmet.length >= 1 && r3.unmet.some(u => u.why.includes('gap') || u.why.includes('other_wish')) && !W.check(r3.days, o).includes('gap'), JSON.stringify(r3.unmet));
ok('W5 Wunsch auf einem freien Tag wird nicht erfuellt und begruendet', (x => x.unmet[0].why.includes('off') && !x.days[3].length)(W.apply(w0, Object.assign({ wishes: [{ what: 'Rad', days: [3] }] }, o))));
const tm = W.apply(w0, Object.assign({ wishes: [{ what: 'long', days: [6] }], maxMin: [0, 0, 0, 0, 0, 0, 60], minutes: x => /Long/.test(x.l) ? 110 : 45 }, o));
ok('W6 Zeit am Tag reicht nicht: gemeldet', tm.unmet.some(u => u.why.includes('time')), JSON.stringify(tm.unmet));
console.log('\n' + pass + ' ✅ / ' + fail + ' ❌'); process.exit(fail ? 1 : 0);
