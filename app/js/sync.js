/* ============================================================
   ORVIA · Cloud-Sync  (Phase 1)
   Verlustfreier JSONB-Snapshot des App-Status ↔ Supabase (Tabelle app_state).
   Strategie (v8-463): Schreiben nur auf den Stand, den dieses Geraet zuletzt gesehen hat
   (updated_at als Bedingung). Hat ein anderes Geraet inzwischen geschrieben, wird dessen
   Stand geladen, zusammengefuehrt (sync-merge.js) und erst dann geschrieben.
   Funktioniert nur, wenn auth.js einen Client + Session gesetzt hat (window.ORVIA.sb/user).
   ============================================================ */
(function () {
  window.ORVIA = window.ORVIA || {};
  const O = window.ORVIA;
  O.syncState = O.syncState || 'local';

  const KEYS = ['gian_checkins_v2', 'orvia_profile_v1', 'orvia_consent'];
  const DB_KEY = 'gian_checkins_v2';
  let pushTimer = null;

  function deviceId() {
    try {
      let d = localStorage.getItem('orvia_device');
      if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : 'd' + Date.now() + Math.random()); localStorage.setItem('orvia_device', d); }
      return d;
    } catch (e) { return 'unknown'; }
  }

  function snapshot() {
    const out = { schema: 1, keys: {}, savedAt: Date.now() };
    KEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v != null) out.keys[k] = v; } catch (e) {} });
    return out;
  }

  function applySnapshot(data) {
    if (!data || !data.keys) return;
    Object.keys(data.keys).forEach(k => { try { localStorage.setItem(k, data.keys[k]); } catch (e) {} });
    try { if (typeof load === 'function') DB = load(); } catch (e) {}
    try { if (typeof loadProfile === 'function') { const p = loadProfile(); if (p) PROFILE = p; } } catch (e) {}
    markClean();
    rerender();
  }

  function rerender() {
    /* v8-428: in der Start-Hydration zeichnet der Abschluss-Refresh (auth-ready) einmal
       mit dem fertigen Stand — hier kein Zwischenstand des Dashboards. */
    var _hyd = !!(window.ORVIA && window.ORVIA.hydrating);
    try { if (!_hyd && typeof renderDay === 'function') renderDay(); } catch (e) {}
    try { if (typeof renderProfileScreen === 'function') renderProfileScreen(); } catch (e) {}
    try { if (typeof renderAccountCard === 'function') renderAccountCard(); } catch (e) {}
  }

  function countLocalDays() {
    try {
      const raw = localStorage.getItem(DB_KEY); if (!raw) return 0;
      const d = JSON.parse(raw);
      return Object.keys(d).filter(k => (typeof isDay === 'function' ? isDay(k) : /^\d{4}-\d{2}-\d{2}$/.test(k))).length;
    } catch (e) { return 0; }
  }

  /* ---- Sync-Status-Anzeige ---- */
  const LABELS = {
    local:   ['Lokaler Modus',        'muted'],
    synced:  ['Synchronisiert',       'ok'],
    pending: ['Sync läuft …',         'warn'],
    error:   ['Sync-Fehler',          'err'],
    offline: ['Offline – lokal',      'warn']
  };
  function setState(s, msg) {
    O.syncState = s;
    const el = document.getElementById('syncBadge');
    if (el) { const m = LABELS[s] || LABELS.local; el.textContent = msg || m[0]; el.className = 'syncbadge ' + m[1]; }
    try { if (typeof renderAccountCard === 'function') renderAccountCard(); } catch (e) {}
  }
  window.orviaSetSyncState = setState;
  window.orviaSyncState = () => O.syncState;

  /* ---- Push (debounced, an save() gehängt) ---- */
  function markRev(r) { try { if (r != null) localStorage.setItem('orvia_sync_rev', String(r)); } catch (e) {} }
  /* GM7.6 Cloud-Autoload: 'orvia_local_dirty' markiert lokale Aenderungen seit dem letzten
     bestaetigten Sync-Punkt. Nur damit kann start() beim naechsten Login unterscheiden
     zwischen 'nichts Offenes -> Cloud automatisch laden' und 'lokal hat Vorrang -> zuerst
     sichern'. Wird bei jedem Save gesetzt (schedulePush) und erst nach einem BESTAETIGTEN
     push()/pull() wieder geloescht. */
  function markDirty() { try { localStorage.setItem('orvia_local_dirty', '1'); } catch (e) {} }
  function markClean() { try { localStorage.removeItem('orvia_local_dirty'); } catch (e) {} }
  function isLocalDirty() { try { return localStorage.getItem('orvia_local_dirty') === '1'; } catch (e) { return false; } }
  window.orviaIsLocalDirty = isLocalDirty;

  /* ---- Gemeinsamer Stand (v8-463) ----
     seen: updated_at der Cloud-Zeile, auf der der lokale Stand aufbaut.
     base: Pruefsummen dieses Standes (Boden des Dreiwege-Abgleichs). */
  const SEEN_KEY = 'orvia_sync_seen', BASE_KEY = 'orvia_sync_base';
  let mem = null;                              // Fassung im Speicher: traegt auch bei vollem localStorage
  function readCommon(uid) {
    if (mem) return mem.uid === uid && mem.at ? mem : null;
    try { const c = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null'); return c && c.uid === uid ? c : null; } catch (e) { return null; }
  }
  function readBase() { if (mem) return mem.base; try { return JSON.parse(localStorage.getItem(BASE_KEY) || 'null'); } catch (e) { return null; } }
  function markCommon(uid, at, keys) {
    mem = { uid: uid, at: at || null, base: O.syncMerge.fingerprint(keys) };
    try {
      localStorage.removeItem(SEEN_KEY);       // nie ein neuer Boden mit altem Stand oder umgekehrt
      localStorage.setItem(BASE_KEY, JSON.stringify(mem.base));
      if (at) localStorage.setItem(SEEN_KEY, JSON.stringify({ uid: uid, at: at }));
    } catch (e) { console.warn('[ORVIA sync] gemeinsamer Stand nicht gespeichert', e && e.name); }
  }
  function forgetCommon() { mem = null; try { localStorage.removeItem(SEEN_KEY); localStorage.removeItem(BASE_KEY); } catch (e) {} }
  function sameKeys(a, b) { return KEYS.every(k => (a[k] == null ? null : a[k]) === (b[k] == null ? null : b[k])); }

  async function readRemote(sb, u) {
    const { data, error } = await sb.from('app_state').select('data,updated_at,device_id').eq('user_id', u.id).maybeSingle();
    if (error) throw error;
    return data || null;
  }
  /* Cloud-Stand in den lokalen einarbeiten. Liest lokal erst JETZT (nicht vor dem Netzabruf),
     damit eine Eingabe waehrend des Ladens nicht verloren geht. */
  function mergeRemote(u, remote) {
    try { if (typeof flushAuto === 'function') flushAuto(); } catch (e) { console.warn('[ORVIA sync] flushAuto', e); }
    const rkeys = (remote && remote.data && remote.data.keys) || {};
    const local = snapshot().keys;
    let base = readCommon(u.id) ? readBase() : null;
    /* Erster Lauf nach dem Update (noch kein Boden): ohne offene lokale Aenderung ist der
       lokale Stand selbst der Boden — der neuere Cloud-Stand gilt dann vollstaendig. */
    let knownRev = 0; try { knownRev = Number(localStorage.getItem('orvia_sync_rev') || 0) || 0; } catch (e) {}
    if (!base && !isLocalDirty() && Number((remote.data && remote.data.savedAt) || 0) > knownRev) base = O.syncMerge.fingerprint(local);
    const merged = O.syncMerge.mergeKeys(local, rkeys, base);
    /* Boden = der Cloud-Stand, den wir jetzt enthalten. */
    const changed = !sameKeys(merged, local);
    if (changed) applySnapshot({ keys: merged });
    markCommon(u.id, remote.updated_at, rkeys);
    markDirty();                               // erst der folgende Schreibvorgang macht sauber
    return changed;
  }

  /* Schreiben mit Bedingung. Liefert true, wenn DIESER Stand jetzt in der Cloud liegt. */
  async function writeSnapshot(sb, u, snap, seenAt) {
    const row = { data: snap, device_id: deviceId(), updated_at: new Date().toISOString() };
    const q = seenAt
      ? sb.from('app_state').update(row).eq('user_id', u.id).eq('updated_at', seenAt).select('updated_at')
      : sb.from('app_state').insert(Object.assign({ user_id: u.id }, row)).select('updated_at');
    const { data, error } = await q;
    if (error) { if (!seenAt && error.code === '23505') return false; throw error; }   // 23505: Zeile existiert bereits
    const hit = Array.isArray(data) ? data[0] : data;
    if (!hit) return false;
    markCommon(u.id, hit.updated_at, snap.keys);
    return true;
  }

  let pushChain = null;
  /* Ein Schreibvorgang zur Zeit; ein weiterer Aufruf haengt sich EINMAL an. */
  function push() {
    if (pushChain) { pushChain.again = true; return pushChain.p; }
    const c = pushChain = { again: false };
    c.p = (async () => {
      try { let r = await _push(); while (c.again) { c.again = false; r = await _push(); } return r; }
      finally { pushChain = null; }
    })();
    return c.p;
  }
  async function _push() {
    const sb = O.sb, u = O.user;
    if (!sb || !u) { setState('local'); return false; }
    if (!navigator.onLine) { setState('offline'); return false; }
    setState('pending');
    try {
      for (let i = 0; i < 4; i++) {
        const common = readCommon(u.id);
        let done = false, snap = null;
        if (common || i > 0) {
          snap = snapshot();
          done = await writeSnapshot(sb, u, snap, common ? common.at : null);
        }
        if (done) {
          if (O.user !== u && (!O.user || O.user.id !== u.id)) return false;   // inzwischen abgemeldet
          markRev(snap.savedAt);
          /* Waehrend des Schreibens Geaendertes bleibt offen und geht mit dem naechsten Lauf. */
          if (sameKeys(snapshot().keys, snap.keys)) markClean(); else if (pushChain) pushChain.again = true;
          // Eigentümer der lokalen Daten festschreiben → verhindert, dass beim nächsten
          // Login eines ANDEREN Nutzers diese Daten in dessen Konto gepusht werden.
          try { localStorage.setItem('orvia_data_owner', u.id); } catch (e) {}
          setState('synced');
          return true;
        }
        const remote = await readRemote(sb, u);
        if (!O.user || O.user.id !== u.id) return false;
        if (remote) mergeRemote(u, remote);
        else forgetCommon();        // Zeile geloescht ⇒ neu anlegen
      }
      throw new Error('sync_contention');
    } catch (e) { console.error('[ORVIA sync] push', e); setState('error'); return false; }
  }
  function schedulePush() {
    markDirty();
    if (!O.sb || !O.user) return;
    clearTimeout(pushTimer); setState('pending');
    pushTimer = setTimeout(push, 1500);
  }
  window.orviaSchedulePush = schedulePush;
  window.ORVIA_onSave = schedulePush;       // wird von data.js save() aufgerufen

  /* ---- Start: Pull + ggf. Migrationsdialog ---- */
  // Beim Kontowechsel ALLE nutzerbezogenen Keys löschen (außer geräte-/flow-weite),
  // damit keine fremden Daten in ein anderes Konto gelangen.
  /* DATENVERLUST-FIX (2026-08-06, gemeldet als „die Sätze verschwinden, wenn ich die App
     neulade / die Dateien austausche").

     BEFUND: Diese Funktion löschte JEDEN localStorage-Key mit dem Präfix `orvia_` —
     also auch `orvia_activities_<NUTZER-ID>`, in dem die Übungs- und Satzdetails
     abgeschlossener Workouts liegen (workoutSnapshot). Die Sätze existieren dort
     zunächst NUR lokal; serverseitig liegen sie in eigenen Tabellen, die dieser
     Datensatz nicht mitführt. Wurde der Pfad ausgelöst, waren sie unwiederbringlich
     weg, während die Aktivität selbst später vom Server zurückkam — genau das Bild
     „Aktivität da, Sätze fehlen".

     Ausgelöst wird der Pfad von applyUserScope bei JEDEM Start, sobald
     `orvia_active_user` oder `orvia_data_owner` nicht zur aktuellen Nutzer-ID passt.
     Das kann auch ohne echten Kontowechsel passieren: `orvia_data_owner` wird nur in
     bestimmten Zweigen gesetzt, und `clearLocalUserData` löscht ihn selbst mit —
     ein einmal entstandener Mismatch überlebt damit Reloads.

     FIX: Der Zweck bleibt unverändert — FREMDE Daten dürfen nie in ein anderes Konto
     gelangen. Aber Keys, die die ID des GERADE ANGEMELDETEN Nutzers tragen, gehören
     per Konstruktion diesem Nutzer und werden verschont. Alles ohne erkennbare
     Zuordnung wird weiterhin gelöscht (fail-safe in Richtung Datenschutz).
     Belegt in supabase/tests/sets_survive_reload_test.mjs. */
  function clearLocalUserData(currentUserId) {
    mem = null;
    var keep = { orvia_device: 1, orvia_active_user: 1, orvia_onboard_pending: 1 };
    var mine = currentUserId ? String(currentUserId) : null;
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || keep[k]) continue;
        /* Nutzergebundener Key des AKTUELLEN Kontos (…_<uid>) ⇒ behalten. */
        if (mine && k.length > mine.length + 1 && k.slice(-(mine.length + 1)) === '_' + mine) continue;
        if (k.indexOf('orvia_') === 0 || k === 'gian_checkins_v2') del.push(k);
      }
      del.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    } catch (e) {}
    try { if (typeof load === 'function') DB = load(); } catch (e) {}
    try { PROFILE = null; if (typeof ensureProfile === 'function') ensureProfile(); } catch (e) {}
    // Profil-Mapped-Felder (user_profiles) zusätzlich neutralisieren — kein Fremd-Default sichtbar.
    try { if (window.ORVIA && window.ORVIA.profileStore) window.ORVIA.profileStore.clear(); } catch (e) {}
    // Tagesentscheidungs-Cache leeren — der Key ist nur das Datum, sonst könnte beim Kontowechsel
    // (gleicher Tag) der Score/die Entscheidung des vorherigen Nutzers sichtbar bleiben.
    try { if (typeof invalidateDecision === 'function') invalidateDecision(); } catch (e) {}
    // Phase-3-Caches (Readiness-Verlauf + Baseline-Status) des vorherigen Nutzers leeren.
    try { if (window.ORVIA) { window.ORVIA.readinessHistory = {}; window.ORVIA.baselineState = { status: 'insufficient', validDays: 0, perMetric: {} }; } } catch (e) {}
    // Phase-4.2: aktive Live-Workout-Kopie + State des vorherigen Nutzers leeren (kein Fremddaten-Übertrag).
    try { if (window.ORVIA && window.ORVIA.workoutStore) window.ORVIA.workoutStore.clearForUserSwitch(); } catch (e) {}
  }
  // Bind the in-memory journal to a data scope, independently of the current auth user.
  var journalScope = null;
  O.journalScopeFor = function (id) {
    if (!id) return null;
    try {
      var owner = localStorage.getItem('orvia_data_owner'), active = localStorage.getItem('orvia_active_user');
      if ((owner && owner !== id) || (active && active !== id)) return null;
      if (journalScope === null && !owner && !active) journalScope = { id: id };
      return journalScope && journalScope.id === id ? journalScope : null;
    } catch (_) { return null; }
  };
  function applyUserScope(userId) {
    journalScope = false;
    try {
      var prev = localStorage.getItem('orvia_active_user');
      var owner = localStorage.getItem('orvia_data_owner');
      // Bei aktivem Nutzerwechsel ODER fremdem Daten-Eigentümer (z.B. fehlender
      // active_user nach iOS-Eviction): lokale Daten löschen, bevor irgendetwas rendert/synct.
      if ((prev && prev !== userId) || (owner && owner !== userId)) clearLocalUserData(userId);
      localStorage.setItem('orvia_active_user', userId);
      /* Den Eigentuemer direkt mitschreiben. Vorher konnte er fehlen (er wurde nur
         gesetzt, wenn bereits Tagesdaten existierten) — ein fehlender Eintrag fuehrte
         beim naechsten Start erneut in den Loeschpfad. */
      if (userId) localStorage.setItem('orvia_data_owner', userId);
      if (userId) journalScope = { id: userId };
    } catch (e) {}
  }
  window.orviaClearLocal = clearLocalUserData;
  window.orviaApplyUserScope = applyUserScope;

  async function start() {
    const sb = O.sb, u = O.user;
    if (!sb || !u) return;
    if (start._busy) return;   // INCIDENT-FIX: Doppelaufruf (getSession + SIGNED_IN) erzeugte gestapelte Dialoge
    start._busy = true;
    try { return await _startInner(sb, u); } finally { start._busy = false; }
  }
  async function _startInner(sb, u) {
    setState('pending');
    // Lokal leer ⇒ Cloud uebernehmen. Sonst: Cloud-Stand laden, zusammenfuehren, dann
    // schreiben (nie umgekehrt). Ein Dialog erscheint nur, wenn das Zusammenfuehren
    // technisch scheitert — nie routinemaessig beim Start.
    if (countLocalDays() > 0) {
      var owner = null; try { owner = localStorage.getItem('orvia_data_owner'); } catch (e) {}
      if (owner && owner !== u.id) {
        // Fremde lokale Daten — NIEMALS in dieses Konto pushen. Löschen, dann Cloud laden.
        // Die auf u.id lautenden Keys gehoeren diesem Konto und bleiben (2026-08-06).
        clearLocalUserData(u.id);
      } else {
        try { localStorage.setItem('orvia_data_owner', u.id); } catch (e) {}
        /* Eigene, neuere oder fremde Cloud-Staende muessen hier nicht mehr unterschieden
           werden (frueher: device_id + knownRev): push() schreibt nur auf den zuletzt
           gesehenen Stand und fuehrt sonst zusammen. Ohne offene lokale Aenderung genuegt
           Laden — der Dreiwege-Abgleich uebernimmt dann genau die Cloud-Aenderungen. */
        let remote0 = null;
        try { remote0 = await readRemote(sb, u); }
        catch (e) {
          // offline/Fehler → lokal weiterarbeiten, kein Datenverlust; naechster Online-Trigger versucht erneut.
          setState(navigator.onLine ? 'error' : 'offline');
          return;
        }
        if (!O.user || O.user.id !== u.id) return;
        const common = readCommon(u.id);
        const remoteHas0 = remote0 && remote0.data && remote0.data.keys && remote0.data.keys[DB_KEY];
        if (remoteHas0 && (!common || common.at !== remote0.updated_at)) {
          try { mergeRemote(u, remote0); }
          catch (e) { console.error('[ORVIA sync] auto-merge', e); syncErrorPrompt(); return; }
          if (sameKeys(snapshot().keys, remote0.data.keys)) { markClean(); markRev(String(remote0.data.savedAt || '')); setState('synced'); return; }
        } else if (common && remoteHas0 && JSON.stringify(O.syncMerge.fingerprint(snapshot().keys)) === JSON.stringify(readBase())) { markClean(); setState('synced'); return; }
        await push();
        return;
      }
    }
    let remote = null;
    try {
      remote = await readRemote(sb, u);
    } catch (e) { console.error('[ORVIA sync] pull', e); setState('error'); return; }
    const remoteHas = remote && remote.data && remote.data.keys && remote.data.keys[DB_KEY];
    if (remoteHas) { applySnapshot(remote.data); markCommon(u.id, remote.updated_at, remote.data.keys); markRev(String(remote.data.savedAt || '')); setState('synced'); return; }
    setState('synced');
  }
  window.orviaSyncStart = start;
  // Sofortiger Push (ohne Debounce) — beim App-Schließen/Backgrounden aufrufen.
  window.orviaFlushSync = function () { try { clearTimeout(pushTimer); } catch (e) {} if (O.sb && O.user && navigator.onLine) return push(); };

  /* ---- Fehleranzeige: automatisches Zusammenfuehren technisch fehlgeschlagen ----
     Kein Routine-Dialog beim Start. Dieser Dialog erscheint NUR, wenn das Zusammenfuehren
     technisch scheitert — lokale Daten bleiben in jedem Fall
     unangetastet, es wird nichts blind ueberschrieben. */
  function syncErrorPrompt() {
    // SINGLETON — ein zweiter Aufruf ersetzt den Dialog, statt ihn zu stapeln.
    if (window._orviaSyncErrModal) { try { window._orviaSyncErrModal.remove(); } catch (e) {} window._orviaSyncErrModal = null; }
    setState('error', 'Sync-Fehler');
    const wrap = document.createElement('div');
    wrap.className = 'orvia-modal-bg';
    wrap.innerHTML =
      '<div class="orvia-modal">' +
        '<div class="om-ic">⚠</div>' +
        '<h3>Automatisches Zusammenführen nicht möglich</h3>' +
        '<p>Deine lokalen Daten bleiben unverändert und sicher. Der automatische Abgleich mit der Cloud ist gerade technisch fehlgeschlagen (z. B. Netzwerk).</p>' +
        '<button class="btn" id="oeRetry">Erneut versuchen</button>' +
        '<button class="btn sec" id="oeDismiss" style="margin-top:10px">Später — lokal weiterarbeiten</button>' +
      '</div>';
    document.body.appendChild(wrap);
    window._orviaSyncErrModal = wrap;
    const close = () => { try { wrap.remove(); } catch (e) {} window._orviaSyncErrModal = null; };
    wrap.querySelector('#oeRetry').onclick = () => { close(); start(); };
    wrap.querySelector('#oeDismiss').onclick = () => { close(); setState('error'); };
  }

  /* ---- Netzstatus ---- */
  // Voller Abgleich statt Blind-Push: nach einer Offline-Phase koennte die Cloud von einem
  // anderen Geraet aus neuer sein — start() prueft das, statt blind zu pushen.
  window.addEventListener('online',  () => { if (O.sb && O.user) start(); });
  window.addEventListener('offline', () => { if (O.sb && O.user) setState('offline'); });
})();
