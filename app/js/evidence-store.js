/* ============================================================
   ORVIA · evidence-store (v8-485) — dauerhafter Speicher des Entscheidungs- und Prognosegedaechtnisses

   Geraet: IndexedDB `orvia_evidence`, jede Zeile traegt die Konto-Kennung, gelesen wird nur das angemeldete Konto.
   Server: Migration 0055 (evidence_states, evidence_entries, evidence_resets). Fehlt sie, sammelt das Geraet weiter und fragt erst beim naechsten
   Start wieder. Es gibt nur Anfuegen: gleiche Pruefsumme = derselbe Eintrag, deshalb sind Wiederholung, zweites Geraet und Wiederherstellung
   ungefaehrlich. Jede gelesene Zeile wird gegen ihre Pruefsumme geprueft; Veraendertes wird ausgeschlossen und gezaehlt, nie still benutzt.
   ============================================================ */
(function () {
  var O = window.ORVIA = window.ORVIA || {}, NAME = 'orvia_evidence', C = function () { return O.evidenceCore; }, uid = function () { return (O.user && O.user.id) || null; };
  var mem = { uid: null, E: {}, S: {}, bad: 0, volatile: false, ready: null }, state = { phase: 'idle', at: null, error: null }, busy = null, noTable = false, TIMEOUT = 45000;
  /* v8-486: eine Anfrage, die nie antwortet, blockierte den Abgleich bis zum Neustart der App */
  function lim(p) { return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('timeout')); }, O.evidenceStore._timeout || TIMEOUT); Promise.resolve(p).then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); }); }
  function idb() { return new Promise(function (res, rej) { var r = indexedDB.open(NAME, 1); r.onupgradeneeded = function () { r.result.createObjectStore('items', { keyPath: 'k' }).createIndex('uid', 'uid'); r.result.createObjectStore('meta', { keyPath: 'uid' }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.onblocked = function () { rej(new Error('blocked')); }; }); }
  function tx(store, mode, fn) { return idb().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction(store, mode), out = fn(t.objectStore(store)); t.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : undefined); }; t.onerror = t.onabort = function () { db.close(); rej(t.error); }; }); }); }
  function entryId(e) { return C().idOf(e.kind, e.key, { day: e.day, due: e.due || null, prev: e.prev || null, build: e.build, body: e.body }); }
  function stateId(body) { return C().idOf('state', 'act', body); }
  function intact(t, x) { try { return x.id === (t === 'state' ? stateId(x.body) : entryId(x)); } catch (_) { return false; } }
  function take(t, x, synced) { if (!x || !intact(t, x)) { mem.bad++; return false; } var m = t === 'state' ? mem.S : mem.E, o = m[x.id]; if (o && (o.synced || !synced)) { if (synced && x.received_at) o.received_at = o.received_at || x.received_at; return false; } m[x.id] = Object.assign({}, x, { synced: !!synced }); return true; }

  /* Konto laden. Wechselt das Konto, wird der Speicher im Arbeitsspeicher zuerst geleert. */
  function open() {
    var u = uid(); if (!u) return Promise.resolve(false); if (mem.uid === u && mem.ready) return mem.ready;
    mem = { uid: u, E: {}, S: {}, bad: 0, volatile: false, ready: null }; state = { phase: 'idle', at: null, error: null }; var mine = mem;
    return (mine.ready = tx('items', 'readonly', function (s) { return s.index('uid').getAll(IDBKeyRange.only(u)); }).then(function (l) { if (mem !== mine) return false; (l || []).forEach(function (r) { if (r.uid === u) take(r.t, r.x, r.synced); }); return true; }, function () { mine.volatile = true; return true; }));
  }
  function persist(list) { var u = mem.uid, m = mem; if (m.volatile || !list.length) return Promise.resolve(); return tx('items', 'readwrite', function (s) { list.forEach(function (q) { s.put({ k: u + '|' + q.t + '|' + q.x.id, uid: u, t: q.t, synced: !!q.x.synced, x: q.x }); }); }).catch(function () { m.volatile = true; }); }
  /* Anfuegen. rows: { states:[body], entries:[{ kind, key, day, due, prev, body, made_at? }] } → Zahl neuer Eintraege. Bestehendes wird nie ueberschrieben. */
  function append(rows) {
    if (!mem.uid || mem.uid !== uid()) return 0; var now = new Date().toISOString(), fresh = [], n = 0, b = typeof _buildNo === 'function' ? _buildNo() : '?';
    (rows.states || []).forEach(function (s) { var x = { id: stateId(s), made_at: now, body: JSON.parse(JSON.stringify(s)) }; if (take('state', x)) fresh.push({ t: 'state', x: mem.S[x.id] }); });
    (rows.entries || []).forEach(function (e) { var x = { kind: e.kind, key: e.key, day: e.day, due: e.due || null, prev: e.prev || null, build: e.build || b, body: JSON.parse(JSON.stringify(e.body)), made_at: e.made_at || now }; x.id = entryId(x); if (take('entry', x)) { fresh.push({ t: 'entry', x: mem.E[x.id] }); n++; } });
    persist(fresh); return n;
  }
  function entries() { return Object.keys(mem.E).map(function (k) { return mem.E[k]; }).sort(function (a, b) { return a.made_at < b.made_at ? -1 : a.made_at > b.made_at ? 1 : a.id < b.id ? -1 : 1; }); }
  function states() { var o = {}; Object.keys(mem.S).forEach(function (k) { o[k] = mem.S[k].body; }); return o; }

  function missing(e) { return /PGRST205|42P01|schema cache|does not exist/i.test(String((e && (e.code || '')) + ' ' + (e && e.message || ''))); }
  function forget(upTo, all) {
    var gone = [], keep = {}, again = [], now = new Date().toISOString(); Object.keys(mem.E).forEach(function (k) { if (all || Date.parse(mem.E[k].made_at) <= upTo) { delete mem.E[k]; gone.push('entry|' + k); } else (((mem.E[k].body.state || {}).acts) || []).forEach(function (a) { keep[a] = 1; }); });
    Object.keys(mem.S).forEach(function (k) { if (!keep[k]) { delete mem.S[k]; gone.push('state|' + k); } else if (!mem.S[k].synced) { mem.S[k].made_at = now; again.push({ t: 'state', x: mem.S[k] }); } });
    var u = mem.uid; return (mem.volatile || !gone.length ? Promise.resolve() : tx('items', 'readwrite', function (s) { gone.forEach(function (k) { s.delete(u + '|' + k); }); }).catch(function () { })).then(function () { return persist(again); });
  }
  async function meta(u, patch) { try { var m = (await tx('meta', 'readonly', function (s) { return s.get(u); })) || { uid: u }; if (patch) { m = Object.assign(m, patch); await tx('meta', 'readwrite', function (s) { s.put(m); }); } return m; } catch (_) { return Object.assign({ uid: u }, patch || {}); } }

  /* Abgleich: Loeschmarke lesen → Neues holen → Fehlendes senden → zaehlen. Bricht ein Schritt ab, geht es beim naechsten Mal dort weiter. */
  function sync(force) {
    if (busy) return busy; if (noTable && !force) return Promise.resolve(state); return (busy = run().catch(function (e) { state = { phase: 'error', at: state.at, error: String(e && e.message || e).slice(0, 120) }; return state; }).finally(function () { busy = null; }));
  }
  async function run() {
    await open(); var sb = O.sb, u = uid(), m = mem, same = function () { return uid() === u && mem === m; }; if (!sb || !sb.from || !u || !same()) return state; if (navigator.onLine === false) return (state = { phase: 'offline', at: state.at, error: null });
    var chk = function (r) { if (!r || typeof r !== 'object') throw new Error('bad_answer'); if (r.error) { if (missing(r.error)) { noTable = true; var e = new Error('no_table'); throw e; } throw new Error(r.error.message || 'query'); } return r; }, info = await meta(u);
    try {
      var rs = chk(await lim(sb.from('evidence_resets').select('up_to').eq('user_id', u))).data || []; if (!same()) return state;
      if (rs[0] && rs[0].up_to !== info.reset) { await forget(Date.parse(rs[0].up_to)); info = await meta(u, { reset: rs[0].up_to, cursor: null }); }
      var back = async function (table, t, cols) { var from = info.cursor ? new Date(Date.parse(info.cursor) - 6e5).toISOString() : null, max = null, pos = 0; for (;;) { var q = sb.from(table).select(cols).eq('user_id', u); if (from) q = q.gte('received_at', from); var l = chk(await lim(q.order('received_at', { ascending: true }).order('id', { ascending: true }).range(pos, pos + 499))).data || []; if (!same()) return null; var f = []; l.forEach(function (x) { max = x.received_at; if (take(t, x, true)) f.push({ t: t, x: (t === 'state' ? m.S : m.E)[x.id] }); else if ((t === 'state' ? m.S : m.E)[x.id] && !(t === 'state' ? m.S : m.E)[x.id].synced) { } }); await persist(f); if (l.length < 500) return max; pos += 500; } };
      await back('evidence_states', 'state', 'id,made_at,body,received_at'); var cur = await back('evidence_entries', 'entry', 'id,kind,key,day,due,prev,build,body,made_at,received_at'); if (!same()) return state; if (cur) info = await meta(u, { cursor: cur });
      /* Serverstand kleiner als das, was als gesendet gilt (z. B. aeltere Sicherung eingespielt): alles noch einmal anbieten */
      for (var tb of [['evidence_states', m.S], ['evidence_entries', m.E]]) { var c = chk(await lim(sb.from(tb[0]).select('id', { count: 'exact', head: true }).eq('user_id', u))).count, done = Object.keys(tb[1]).filter(function (k) { return tb[1][k].synced; }); if (!same()) return state; if (typeof c === 'number' && c < done.length) done.forEach(function (k) { tb[1][k].synced = false; }); }
      for (var p of [['evidence_states', 'state', m.S], ['evidence_entries', 'entry', m.E]]) {
        var open_ = Object.keys(p[2]).filter(function (k) { return !p[2][k].synced; }), size = p[1] === 'state' ? 25 : 100;
        for (var i = 0; i < open_.length; i += size) { var part = open_.slice(i, i + size), rows = part.map(function (k) { var x = Object.assign({}, p[2][k], { user_id: u }); delete x.synced; delete x.received_at; return x; }); chk(await lim(sb.from(p[0]).upsert(rows, { onConflict: 'user_id,id', ignoreDuplicates: true }))); if (!same()) return state; part.forEach(function (k) { if (p[2][k]) p[2][k].synced = true; }); await persist(part.filter(function (k) { return p[2][k]; }).map(function (k) { return { t: p[1], x: p[2][k] }; })); }
      }
      noTable = false; return (state = { phase: 'ok', at: new Date().toISOString(), error: null });
    } catch (e) { if (e.message === 'no_table') return (state = { phase: 'no_table', at: state.at, error: null }); throw e; }
  }
  /* Alles loeschen: zuerst auf dem Server (wenn es die Tabellen gibt), dann hier. Scheitert der Server, bleibt alles stehen. */
  async function wipe() {
    await open(); if (busy) { try { await busy; } catch (_) { } } var u = uid(); if (!u) return { ok: false, code: 'no_session' }; var sb = O.sb;
    if (sb && sb.rpc) { var r = await lim(sb.rpc('orvia_evidence_delete', { p_up_to: null })).catch(function () { return { error: { code: 'timeout' } }; }); if (r.error && !/PGRST202/.test(r.error.code || '') && !missing(r.error)) return { ok: false, code: 'server' }; if (!r.error) { var m = await lim(sb.from('evidence_resets').select('up_to').eq('user_id', u)).catch(function () { return {}; }); await meta(u, { cursor: null, reset: m && m.data && m.data[0] ? m.data[0].up_to : null }); } }
    if (uid() !== u) return { ok: false, code: 'no_session' }; await forget(0, true); return { ok: true };
  }
  /* Dieses Geraet raeumen: nach einer Kontoloeschung alles, nach dem Abmelden nur, was der Server schon hat (Ungesendetes ginge sonst verloren). */
  async function dropLocal(u, all) {
    if (!u) return 0; var n = 0; try { var l = await tx('items', 'readonly', function (s) { return s.index('uid').getAll(IDBKeyRange.only(u)); }), gone = (l || []).filter(function (r) { return all || r.synced; }); n = gone.length; await tx('items', 'readwrite', function (s) { gone.forEach(function (r) { s.delete(r.k); }); }); await tx('meta', 'readwrite', function (s) { s.delete(u); }); } catch (_) { }
    if (mem.uid === u) mem = { uid: null, E: {}, S: {}, bad: 0, volatile: false, ready: null }; return n;
  }
  O.evidenceStore = { dropLocal: dropLocal, open: open, append: append, entries: entries, states: states, sync: sync, wipe: wipe, entryId: entryId, status: function () { var l = entries(), o = l.filter(function (x) { return !x.synced; }).length; return Object.assign({ entries: l.length, states: Object.keys(mem.S).length, open: o, altered: mem.bad, volatile: mem.volatile, uid: mem.uid }, state); }, _reset: function () { mem = { uid: null, E: {}, S: {}, bad: 0, volatile: false, ready: null }; noTable = false; busy = null; } };
  try { window.addEventListener('online', function () { sync(); }); } catch (_) { }
})();
