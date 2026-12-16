/* ORVIA · v8-463 — Zwei Geraete, ein Konto: kein Stand ueberschreibt den anderen.
   Faehrt das ECHTE sync.js zweimal (zwei localStorage, eine Cloud mit updated_at-Trigger).
   node supabase/tests/sync_two_devices_v463_test.mjs */
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const JS = [path.join(HERE, '..', '..', 'app', 'js'), path.join(HERE, '..', '..', 'js')].find(p => fs.existsSync(path.join(p, 'sync.js')));
let pass = 0, fail = 0; const ok = (n, c, i) => { console.log((c ? '✅' : '❌') + ' ' + n + (i != null ? '  — ' + i : '')); c ? pass++ : fail++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const DK = 'gian_checkins_v2', PK = 'orvia_profile_v1';
/* jsonb sortiert Objektschluessel; updated_at setzt der Trigger */
function cloud() {
  const C = { row: null, n: 0, writes: 0, hook: null };
  const bump = () => new Date(1.7e12 + (++C.n) * 1000).toISOString();
  C.sb = { from: () => {
    let op = 'select', body = null; const f = {};
    const run = async () => {
      if (C.hook) { const h = C.hook; C.hook = null; await h(op); }
      if (C.fail) return { data: null, error: { message: 'netz' } };
      if (op === 'select') return { data: C.row ? JSON.parse(JSON.stringify(C.row)) : null, error: null };
      if (op === 'insert') { if (C.row) return { data: null, error: { code: '23505' } }; C.row = JSON.parse(JSON.stringify(body)); }
      if (op === 'update') { if (!C.row || (f.updated_at && f.updated_at !== C.row.updated_at)) return { data: [], error: null }; Object.assign(C.row, JSON.parse(JSON.stringify(body))); }
      C.row.updated_at = bump(); C.writes++; return { data: [{ updated_at: C.row.updated_at }], error: null };
    };
    const q = { select: () => q, eq: (k, v) => { f[k] = v; return q; }, update: b => { op = 'update'; body = b; return q; }, insert: b => { op = 'insert'; body = b; return q; },
      upsert: b => { op = 'update'; body = b; return q; }, maybeSingle: () => run(), then: (a, b) => run().then(a, b) };
    return q;
  } };
  C.db = () => JSON.parse(C.row.data.keys[DK]); C.prof = () => JSON.parse(C.row.data.keys[PK]);
  return C;
}
function device(C, id, init) {
  const m = new Map(Object.entries(Object.assign({ orvia_device: id }, init)));
  const ls = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, key: i => [...m.keys()][i], get length() { return m.size; } };
  const D = { ls, m };
  D.boot = () => {
    const w = { localStorage: ls, navigator: { onLine: true }, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, Promise, Date, JSON, Math, addEventListener() {}, document: { getElementById: () => null, querySelector: () => null, createElement: () => ({}), body: {} },
      isDay: k => /^\d{4}-\d\d-\d\d$/.test(k), load: () => JSON.parse(ls.getItem(DK) || '{}'), loadProfile: () => JSON.parse(ls.getItem(PK) || 'null') };
    w.window = w; w.ORVIA = { sb: C.sb, user: { id: 'U' } }; vm.createContext(w);
    for (const f of ['sync-merge.js', 'sync.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), w, { filename: f });
    D.w = w; return D;
  };
  D.db = () => JSON.parse(ls.getItem(DK) || '{}'); D.prof = () => JSON.parse(ls.getItem(PK) || '{}');
  D.edit = fn => { const d = D.db(); fn(d); ls.setItem(DK, JSON.stringify(d)); ls.setItem('orvia_local_dirty', '1'); };
  D.editP = fn => { const d = D.prof(); fn(d); ls.setItem(PK, JSON.stringify(d)); ls.setItem('orvia_local_dirty', '1'); };
  D.start = () => D.w.orviaSyncStart(); D.push = () => D.w.orviaFlushSync(); D.state = () => D.w.ORVIA.syncState; D.dirty = () => ls.getItem('orvia_local_dirty') === '1';
  return D;
}
const P0 = { v: 3, name: 'G', equipment: ['a'], recovery: { x: 1 }, goals: [{ id: 'g1' }], _sectionMeta: { goals: { updatedAt: '2026-12-01T00:00:00Z' } } };
const seed = () => ({ [DK]: JSON.stringify({ _v: 4, '2026-12-14': { date: '2026-12-14', morning: { ts: 1, feel: 5 } } }), [PK]: JSON.stringify(P0) });
async function pair() { const C = cloud(); const A = device(C, 'A', seed()).boot(); await A.start(); const B = device(C, 'B', seed()).boot(); await B.start(); return { C, A, B }; }

{ /* A: der gemeldete Fall */
  const { C, A, B } = await pair();
  A.edit(d => { d['2026-12-15'] = { date: '2026-12-15', eve: { ts: 10, prot: 140 } }; }); await A.push();
  B.edit(d => { d['2026-12-14'].eve = { ts: 9, note: 'Mac' }; }); B.boot(); await B.start();
  ok('A1 Tag des anderen Geraets bleibt in der Cloud', !!C.db()['2026-12-15'], Object.keys(C.db()).join(','));
  ok('A2 eigene Aenderung ist ebenfalls oben', C.db()['2026-12-14'].eve && C.db()['2026-12-14'].eve.note === 'Mac');
  ok('A3 der Mac zeigt beides', !!B.db()['2026-12-15'] && B.db()['2026-12-14'].eve.note === 'Mac');
  ok('A4 Status synchronisiert, nichts offen', B.state() === 'synced' && !B.dirty());
  await A.start(); ok('A5 iPhone bekommt die Mac-Aenderung beim naechsten Abgleich', A.db()['2026-12-14'].eve.note === 'Mac');
}
{ /* B: laufende App (Speichern, kein Start) */
  const { C, A, B } = await pair();
  A.edit(d => { d['2026-12-15'] = { date: '2026-12-15', morning: { ts: 5 } }; }); await A.push();
  B.edit(d => { d['2026-12-16'] = { date: '2026-12-16', morning: { ts: 6 } }; }); await B.push();
  ok('B1 auch das Speichern in der offenen App ueberschreibt nicht', !!C.db()['2026-12-15'] && !!C.db()['2026-12-16']);
}
{ /* C: derselbe Tag auf beiden Geraeten */
  const { C, A, B } = await pair();
  A.edit(d => { d['2026-12-14'].eve = { ts: 20, prot: 150 }; d['2026-12-14'].sessions = { _ts: 20, Laufen: { dist: 8 } }; }); await A.push();
  B.edit(d => { d['2026-12-14'].eve = { ts: 30, note: 'spaeter' }; d['2026-12-14'].sessions = { _ts: 5, Gym: { dur: 60 } }; }); await B.push();
  const d = C.db()['2026-12-14'];
  ok('C1 Abend: neuerer Stand gilt, Protein des aelteren bleibt', d.eve.note === 'spaeter' && d.eve.prot === 150 && d.eve.ts === 30, JSON.stringify(d.eve));
  ok('C2 Einheiten beider Geraete bleiben', !!d.sessions.Laufen && !!d.sessions.Gym);
  ok('C3 Morgen unveraendert', d.morning.feel === 5);
}
{ /* D: Loeschen bleibt Loeschen */
  const { C, A, B } = await pair();
  A.edit(d => { delete d['2026-12-14']; }); await A.push();
  B.edit(d => { d['2026-12-16'] = { date: '2026-12-16', morning: { ts: 6 } }; }); await B.push();
  ok('D1 auf A geloeschter Tag kommt durch B nicht zurueck', !C.db()['2026-12-14'] && !!C.db()['2026-12-16']);
}
{ /* E: Profil */
  const { C, A, B } = await pair();
  A.editP(p => { p.equipment = ['a', 'b']; p.goals = [{ id: 'g1' }, { id: 'g2' }]; p._sectionMeta = { goals: { updatedAt: '2026-12-15T00:00:00Z' } }; }); await A.push();
  B.editP(p => { p.recovery = { x: 2 }; }); await B.push();
  const p = C.prof();
  ok('E1 verschiedene Profilfelder: beide Aenderungen bleiben', p.equipment.length === 2 && p.recovery.x === 2);
  ok('E2 Ziele wandern mit ihrem Zeitstempel', p.goals.length === 2 && p._sectionMeta.goals.updatedAt === '2026-12-15T00:00:00Z');
}
{ /* F: Gleichzeitigkeit und Abbrueche */
  const { C, A, B } = await pair();
  A.edit(d => { d['2026-12-15'] = { date: '2026-12-15', morning: { ts: 5 } }; });
  B.edit(d => { d['2026-12-16'] = { date: '2026-12-16', morning: { ts: 6 } }; });
  await Promise.all([A.push(), B.push()]);
  ok('F1 gleichzeitiges Schreiben: beide Tage in der Cloud', !!C.db()['2026-12-15'] && !!C.db()['2026-12-16']);
  let during = false; C.hook = async () => { A.edit(d => { d['2026-12-17'] = { date: '2026-12-17', morning: { ts: 7 } }; }); during = true; };
  A.edit(d => { d['2026-12-13'] = { date: '2026-12-13', morning: { ts: 1 } }; }); await A.push();
  ok('F2 Eingabe waehrend des Schreibens geht mit hoch', during && !!C.db()['2026-12-17'] && !A.dirty());
  /* Antwort verloren: geschrieben, aber updated_at nie gespeichert (iOS beendet die App) */
  const seen = A.ls.getItem('orvia_sync_seen'), base = A.ls.getItem('orvia_sync_base');
  A.edit(d => { d['2026-12-12'] = { date: '2026-12-12', morning: { ts: 1 } }; }); await A.push();
  A.ls.setItem('orvia_sync_seen', seen); A.ls.setItem('orvia_sync_base', base); A.ls.setItem('orvia_local_dirty', '1'); A.boot(); await A.start();
  ok('F3 verlorene Antwort: kein Duplikat, kein Verlust, synchronisiert', A.state() === 'synced' && !!C.db()['2026-12-12'] && !!C.db()['2026-12-17']);
  C.fail = true; A.edit(d => { d['2026-12-11'] = { date: '2026-12-11', morning: { ts: 1 } }; }); await A.push();
  ok('F4 Netzfehler: Status Fehler, Aenderung bleibt offen', A.state() === 'error' && A.dirty() && !!A.db()['2026-12-11']);
  C.fail = false; await A.start(); ok('F5 naechster Versuch holt es nach', !!C.db()['2026-12-11'] && !A.dirty());
}
{ /* G: erster Start nach dem Update (kein Boden) */
  const { C, A } = await pair(); A.edit(d => { delete d['2026-12-14']; d['2026-12-15'] = { date: '2026-12-15', morning: { ts: 5 } }; }); await A.push();
  const B = device(C, 'B', Object.assign(seed(), { orvia_sync_rev: '1' })).boot(); await B.start();
  ok('G1 ohne offene Aenderung gilt der neuere Cloud-Stand vollstaendig', !B.db()['2026-12-14'] && !!B.db()['2026-12-15']);
  const D = device(C, 'D', Object.assign(seed(), { orvia_sync_rev: '1', orvia_local_dirty: '1' })).boot(); await D.start();
  ok('G2 mit offener Aenderung wird vereinigt, nichts gilt als geloescht', !!D.db()['2026-12-14'] && !!D.db()['2026-12-15']);
}
{ /* H: Ruhe */
  const { C, A } = await pair(); const w = C.writes; A.boot(); await A.start(); await A.start();
  ok('H1 unveraendert: Start schreibt nichts', C.writes === w && A.state() === 'synced');
  const E = device(C, 'E', {}).boot(); await E.start(); ok('H2 neues leeres Geraet laedt den Cloud-Stand', !!E.db()['2026-12-14']);
  const n = cloud(); const F = device(n, 'F', seed()).boot(); await F.start(); ok('H3 leere Cloud: erster Stand wird angelegt', !!n.db()['2026-12-14']);
}
console.log('\nErgebnis: ' + pass + ' bestanden, ' + fail + ' fehlgeschlagen'); process.exit(fail ? 1 : 0);
