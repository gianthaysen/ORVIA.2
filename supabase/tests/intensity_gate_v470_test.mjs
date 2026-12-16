/* ORVIA · v8-470 — intensity-gate: jede Regel aus Gians Vorgabe vom 16.12.2026 einzeln
   node supabase/tests/intensity_gate_v470_test.mjs */
import { existsSync } from 'node:fs'; import { createRequire } from 'node:module';
const R = createRequire(import.meta.url), A = existsSync(new URL('../../js/', import.meta.url)) ? '../../' : '../../app/';
R(A + 'js/engine/intensity-gate.js'); const G = globalThis.ORVIA.intensityGate;
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null && i !== '' ? '  — ' + i : '')); c ? pass++ : fail++; };
const T = '2026-12-14'; /* Montag */ const D = n => new Date(Date.parse(T + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const U = (id, kind, n, o) => Object.assign({ id, kind, date: D(n), open: true, minutes: 40, hardMin: { tempo: 10, interval: 10 } }, o);
const WK = [U('iv', 'interval', 1), U('ez', 'easy', 3), U('te', 'tempo', 4), U('lr', 'long', 6)];
const easyRuns = [2, 4, 6, 9, 11, 13, 16, 18, 20, 23].map(n => ({ date: D(-n), km: 6, minutes: 40, knownMin: 40, hardMin: 0, hard: false }));
const dec = o => G.decide(Object.assign({ today: T, weeksKm: [15, 14, 13, 13, 12], level: 'intermediate', raceKm: 21.1, weeksToRace: 20, phase: 'build', runs: WK, others: [], done: easyRuns, pain: [], constraints: [], reactions: [] }, o));
const hard = r => Object.entries(r.byId).filter(x => x[1].kind !== 'easy').map(x => x[0]);

ok('A1 unter 10 km: nichts Hartes', hard(dec({ weeksKm: [9, 10, 10, 10] })).length === 0 && dec({ weeksKm: [9, 10, 10] }).why === 'below_10');
ok('A2 Gians Stand 4/4/3/0: nichts Hartes, Grund genannt', dec({ weeksKm: [4, 4, 3, 0] }).why === 'below_10' && dec({ weeksKm: [4, 4, 3, 0] }).byId.iv.kind === 'easy');
ok('A3 10–20 km: genau eine', hard(dec({})).length === 1 && dec({}).maxHard === 1, hard(dec({})).join());
ok('A4 10 km im Mittel, aber letzte Woche 3 km: noch nicht', dec({ weeksKm: [3, 20, 12] }).why === 'not_stable');
const big = { weeksKm: [26, 25, 24, 24, 23], done: easyRuns.map((r, i) => i === 2 ? Object.assign({}, r, { hard: true, hardMin: 10 }) : r), reactions: [{ date: D(-5), v: 0 }] };
ok('B1 ab 20 km allein keine zweite', dec({ weeksKm: [26, 25, 24, 24] }).maxHard === 1 && dec({ weeksKm: [26, 25, 24, 24] }).second.includes('reaction'));
ok('B2 zweite nur, wenn ALLE Pruefungen bestehen', dec(big).maxHard === 2 && hard(dec(big)).length === 2, JSON.stringify(dec(big).second) + ' ' + hard(dec(big)));
for (const [n, o, k] of [['Einsteiger', { level: 'beginner' }, 'level'], ['Entlastungswoche', { phase: 'deload' }, 'phase'], ['Schmerz vor drei Wochen', { pain: [{ date: D(-20), region: 'knee', v: 2 }] }, 'pain'], ['Lockeranteil unbekannt', { done: big.done.map(r => ({ ...r, knownMin: 0, hardMin: 0 })) }, 'easy_share'], ['nur drei Wochen', { weeksKm: [26, 25, 24, 8] }, 'weeks']])
  ok('B3 keine zweite: ' + n, dec({ ...big, ...o }).maxHard === 1 && dec({ ...big, ...o }).second.includes(k));
ok('C1 kleiner Umfang: Tempo statt Intervalle', dec({}).byId.iv.kind === 'tempo' && dec({}).byId.iv.why === 'kind');
const ck = o => G.chooseKind({ cautious: false, anyPain: false, ...o });
ok('C2 Ziel und Phase entscheiden', ck({ raceKm: 5, weeksToRace: 8 }) === 'interval' && ck({ raceKm: 5, weeksToRace: 20 }) === 'tempo' && ck({ raceKm: 21.1, weeksToRace: 20 }) === 'tempo' && ck({ raceKm: 21.1, weeksToRace: 9 }) === 'interval' && ck({ raceKm: 5, weeksToRace: 8, anyPain: true }) === 'tempo');
ok('D1 80 %: zu harte Laeufe zuletzt sperren', dec({ done: easyRuns.map(r => ({ ...r, hardMin: 20 })) }).byId.iv.why === 'easy_share' || dec({ done: easyRuns.map(r => ({ ...r, hardMin: 20 })) }).byId.te.why === 'easy_share');
ok('D2 Anteil stimmt, Unbekanntes zaehlt nicht mit', G.easyShare([{ date: T, knownMin: 80, hardMin: 16 }, { date: T, knownMin: 0, minutes: 60 }], T, 28).share === 0.8);
const hd = n => easyRuns.concat([{ date: D(-n), km: 5, minutes: 30, knownMin: 30, hardMin: 6, hard: true }]);
ok('E1 72 h bei kleinem Umfang: hart am So ⇒ Di gesperrt, spaeter erlaubt', dec({ done: hd(1) }).byId.iv.kind === 'easy' && dec({ done: hd(1) }).byId.iv.why === 'gap' && hard(dec({ done: hd(1) })).join() === 'te');
const two = dec({ ...big, runs: [U('a', 'interval', 1), U('b', 'tempo', 2), U('c', 'easy', 4), U('d', 'long', 6)] });
ok('E2 48 h bei grossem Umfang: zwei Tage hintereinander nie', hard(two).join() === 'a' && two.byId.b.why === 'gap', JSON.stringify(two.byId));
ok('E3 Ungeplant hart gelaufen zaehlt diese Woche', (() => { const r = dec({ today: D(2), done: easyRuns.concat([{ date: D(0), km: 5, minutes: 30, knownMin: 30, hardMin: 12, hard: true }]), runs: [U('x', 'tempo', 5)] }); return r.byId.x.why === 'already_hard'; })());
ok('F1 Beintraining am Vortag: nicht hart, auf passenden Tag gelegt', (() => { const r = dec({ runs: [U('te', 'tempo', 2), U('ez', 'easy', 4), U('lr', 'long', 6)], others: [{ date: D(1), type: 'legs' }] }); return r.byId.te.why === 'other_near' && r.byId.ez.kind === 'tempo' && r.byId.ez.why === 'moved'; })());
ok('F2 harte Radeinheit am Vortag und hartes Schwimmen am selben Tag sperren', dec({ runs: [U('te', 'tempo', 2)], others: [{ date: D(1), type: 'bike' }] }).byId.te.why === 'other_near' && dec({ runs: [U('te', 'tempo', 2)], others: [{ date: D(2), type: 'swim' }] }).byId.te.why === 'other_near');
ok('F3 drei andere harte Einheiten: keine harte Laufeinheit', dec({ runs: [U('te', 'tempo', 6)], others: [{ date: D(0), type: 'legs' }, { date: D(2), type: 'bike' }, { date: D(3), type: 'legs' }] }).byId.te.why === 'other_load');
const knee = (...x) => x.map(([n, v]) => ({ date: D(n), region: 'knee', v }));
ok('G1 Knie wiederkehrend: gesperrt', dec({ pain: knee([-12, 4], [-9, 3]) }).why === 'pain_lock' && hard(dec({ pain: knee([-12, 4], [-9, 3]) })).length === 0);
ok('G2 Schweigen hebt die Sperre nicht auf, zwei gute Rueckmeldungen nach sieben Tagen schon', dec({ pain: knee([-12, 4], [-9, 3], [-2, 0]) }).why === 'pain_lock' && dec({ pain: knee([-12, 4], [-9, 3], [-2, 0], [-1, 1]) }).why !== 'pain_lock');
ok('G3 gute Meldungen zu frueh: noch gesperrt', dec({ pain: knee([-6, 4], [-4, 3], [-2, 0], [-1, 0]) }).lock.daysLeft === 3);
ok('G4 einmaliges leichtes Ziehen sperrt nicht; frische 3/10 schon', dec({ pain: knee([-10, 2]) }).maxHard === 1 && dec({ pain: knee([-1, 3]) }).why === 'pain_recent');
ok('G5 Schulter sperrt keine Laeufe, eingetragene Kniebeschwerde schon', dec({ pain: [{ date: D(-2), region: 'shoulder', v: 7 }], constraints: [{ region: 'shoulder' }] }).maxHard === 1 && dec({ constraints: [{ region: 'knee' }] }).why === 'pain_lock');
ok('H1 Folgetag schlecht: gesperrt', dec({ pain: knee([-2, 0], [-1, 2]) }).why === 'reaction' && dec({ reactions: [{ date: D(-1), v: 5 }] }).why === 'reaction');
ok('H2 Folgetag gut: frei', dec({ reactions: [{ date: D(-1), v: 0 }] }).maxHard === 1);
ok('I1 neue Intensitaet haelt den Umfang, gewohnte nicht', dec({}).holdVolume === true && dec({ done: hd(8) }).holdVolume === false);
const lr = (o, g) => G.longRun({ longest30: 10, wantKm: 12, gate: { runs14: 4, ...g }, ...o });
ok('J1 ueber 10 %: nur nach Pruefung', lr().ok && lr().capKm === 11 && lr({}, { lock: {} }).capKm === 10 && lr({}, { badReaction: 'x' }).capKm === 10 && lr({}, { runs14: 1 }).why === 'few_runs');
ok('J2 kleine Strecke: hoechstens +1 km', lr({ longest30: 4 }).capKm === 5 && lr({ longest30: 4 }).over10 === true);
ok('K1 kaputte Eingaben werfen nicht und geben nichts frei', G.decide({ today: T }).maxHard === 0 && G.decide({ today: T, weeksKm: [null], runs: [null], done: [null], pain: [null, {}] }).maxHard === 0);
const inp = { pain: knee([-3, 1]), done: easyRuns }; const before = JSON.stringify(inp); dec(inp); ok('K2 Eingaben bleiben unveraendert, Ergebnis wiederholbar', JSON.stringify(inp) === before && JSON.stringify(dec(inp)) === JSON.stringify(dec(inp)));
/* v8-472 · Einstufung je Lauf */
R(A + 'js/activity-normalize.js'); R(A + 'js/activity-config.js'); const RI = globalThis.ORVIA.activityConfig.runIntensity, zn = h => [0, 2400 - h * 60, 0, h * 60, 0], x = (r, c) => RI(Object.assign({ durSec: 2400 }, r), Object.assign({ hrMax: 194 }, c));
ok('W1 Puls locker, Anstrengung 8: Widerspruch, Lockeranteil unbekannt', x({ zones: zn(0), rpe: 8 }).conflict === true && x({ zones: zn(0), rpe: 8 }).knownMin === 0); ok('W2 Puls locker, Anstrengung 4: locker gemessen', x({ zones: zn(0), rpe: 4 }).knownMin === 40 && !x({ zones: zn(0), rpe: 4 }).conflict);
ok('W3 Puls hart, Anstrengung 2: bleibt hart', x({ zones: zn(20), rpe: 2 }).hardMin === 20); ok('W4 Durchschnittspuls allein misst nie', [100, 155, 156, 190].every(h => x({ avgHr: h }).knownMin === 0)); ok('W5 unplausible Schwelle faellt auf HFmax zurueck', x({ dist: { 134: 2400 } }, { lthr: 110 }).basis === 'hr_stream_hrmax' && x({ dist: { 134: 2400 } }, { lthr: 175 }).basis === 'hr_stream_lthr');
ok('W6 ohne alles: unbekannt, nicht locker', x({}).knownMin === 0 && x({}).quality === 'none' && RI({}, {}) === null);
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
