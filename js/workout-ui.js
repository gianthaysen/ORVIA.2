/* ============================================================
   ORVIA · workout-ui — Live-Workout-Oberfläche (Phase 4.2b)
   Mobil-first. Nutzt AUSSCHLIESSLICH window.ORVIA.workoutStore (keine Supabase-Logik hier).
   Einstieg auf „Heute" (#workoutEntry) + Vollbild-Overlay (#workoutOverlay) für die aktive Einheit.
   Readiness-Zeile ist nur Kontext; der gespeicherte Morgen-Score wird NIE verändert.
   ============================================================ */
(function () {
  window.ORVIA = window.ORVIA || {};
  const O = window.ORVIA;
  const SET_TYPE_DE = { warmup: 'Aufwärmsatz', working: 'Arbeitssatz', top_set: 'Top-Satz', backoff: 'Back-off', dropset: 'Drop-Satz', rest_pause: 'Rest-Pause', myo_reps: 'Myo-Reps', amrap: 'AMRAP', technique: 'Technik', test: 'Test' };
  let _tick = null, _busy = false;

  function WS() { return O.workoutStore; }
  /* B-13: nutzersichtbare Texte ueber t() (locales/de.js); ohne i18n-Modul bleibt der Key sichtbar. */
  function T(k, p) { try { if (O.i18n && typeof O.i18n.t === 'function') return O.i18n.t(k, p); } catch (e) {} return String(k); }
  /* Phase B (Gym-Strang): Haken fuer workout-gym.js — fehlt die Datei, rendert alles wie bisher. */
  function GY() { return O.workoutGym || null; }
  function gy(fn) { const g = GY(); if (!g || typeof g[fn] !== 'function') return ''; try { return g[fn].apply(g, Array.prototype.slice.call(arguments, 1)) || ''; } catch (e) { return ''; } }
  function st() { return WS() ? WS().state() : { session: null, exercises: [] }; }
  function esc(s) { return (typeof window.esc === 'function') ? window.esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function toastIt(m) { if (typeof toast === 'function') toast(m); }
  // Technische Fehler NIE roh anzeigen — auf verständliche deutsche Meldungen mappen (Konsole behält Detail).
  function humanErr(error) {
    if (!error) return '' + T('wo.err.generic') + '';
    try { console.error('[ORVIA workout]', error); } catch (e) {}
    const s = (String(error.code || '') + ' ' + String(error.message || '')).toLowerCase();
    if (error.code === 'active_exists' || /23505|one_active/.test(s)) return '' + T('wo.err.activeExists') + '';
    if (/42501|row-level security|permission denied|rls/.test(s)) return '' + T('wo.err.auth') + '';
    /* v8-354: fehlende Migration ist KEIN „bitte erneut versuchen" — Wiederholen hilft nie.
       PostgREST meldet unbekannte Spalten als PGRST204 „Could not find the 'x' column ...
       in the schema cache". Das muss als das benannt werden, was es ist. */
    if (/pgrst204|schema cache|could not find the .* column/.test(s)) return '' + T('wo.err.schema') + '';
    if (/network|fetch|timeout|offline|verbindung/.test(s)) return '' + T('wo.err.offline') + '';
    if (/foreign key|23503|fk/.test(s)) return '' + T('wo.err.fk') + '';
    if (/validation/.test(s)) return error.message || '' + T('wo.err.validation') + '';
    return '' + T('wo.err.generic') + '';
  }
  /* R1.5 · Nutzermodus aus dem KANONISCHEN Primärsport-Level (gleiche Quelle wie
     userLevel()). Vorher: nur Legacy PROFILE.level (Default 'fortgeschritten' ⇒ jeder
     Beginner galt als Pro) und im Fehlerfall true. Jetzt: fehlend/Fehler ⇒ false. */
  function isPro() {
    try {
      var pm = O.profileModel;
      var k = (pm && typeof pm.primarySportLevel === 'function') ? pm.primarySportLevel(typeof PROFILE !== 'undefined' ? PROFILE : null) : null;
      return k === 'advanced' || k === 'competitive';
    } catch (e) { return false; }
  }
  function fmtSet(s) { const w = s.weight != null ? s.weight + ' kg' : '–'; const r = s.reps != null ? ' × ' + s.reps : ''; const rir = s.rir != null ? ' @ RIR ' + s.rir : (s.rpe != null ? ' @ RPE ' + s.rpe : ''); return w + r + rir; }
  // Kanonische Dauer-Anzeige aus der Session (started/finished bevorzugt, sonst duration_min).
  // Unbekannt → „' + T('wo.durationMissing') + '", unplausibel (z. B. über Nacht aktiv) → markiert. NIE still „0 min".
  function durationLabel(s) {
    const AN = O.activityNormalize;
    /* v8-445: Hat der Nutzer die Dauer dieser Einheit korrigiert, gilt der wirksame Wert
       der zugehoerigen Aktivitaet — nicht die Differenz der Zeitstempel (Quellwert). */
    try {
      const E = O.activityEffective, AS = O.activityStore;
      const act = (E && AS && s && s.id && AS.getActivityBySource) ? AS.getActivityBySource('orvia_workout', s.id) : null;
      if (AN && act && E.isCorrected(act, 'duration')) return AN.fmtDurationSeconds(E.getEffectiveMetric(act, 'duration'));
    } catch (_) {}
    if (AN) { const n = AN.normalizeWorkoutSession(s); return AN.fmtDurationSeconds(n.durationSeconds); }
    return s && s.duration_min != null ? s.duration_min + ' min' : '' + T('wo.durationMissing') + '';
  }

  // ---- Kompakte Vorschau auf „Heute" (KEINE separate Live-Workout-Karte mehr) ----
  O.workoutUI = {};
  /* ==========================================================================
     Phase 1 · KF-001/KF-002 — Einstieg „' + T('wo.hub.start') + '".

     Vorher suchte diese Funktion `.tabbar button[data-tab="training"]`. Diesen
     Button gibt es in index.html NICHT (die Tabbar fuehrt heute/plan/akt/dash/
     mehr). Der Handler lief also ins Leere, lieferte undefined, und
     runAction meldete trotzdem Erfolg — der Hero-CTA und die wichtigste
     Quick-Action taten nichts, ohne Fehler, ohne Toast.

     Kanonischer Einstieg ist jetzt das GM-Start-Sheet (gmOpenStartSheet,
     js/ui.js). Der Legacy-Tab bleibt als erster Zweig erhalten, falls er in
     einer aelteren Fassung doch existiert.

     E-14: Kernaktionen melden ihren FACHLICHEN Endzustand, nicht nur, ob ein
     Handler aufgeloest werden konnte.
     ========================================================================== */
  function openTrainingTab() {
    try {
      const b = document.querySelector('.tabbar button[data-tab="training"]');
      if (b) { b.click(); return { ok: true, outcome: 'training_tab_opened' }; }
    } catch (e) {}
    try {
      const g = (typeof window !== 'undefined') ? window.gmOpenStartSheet : null;
      if (typeof g === 'function') {
        g();
        const sh = document.getElementById('detailSheet');
        const open = !!(sh && sh.classList.contains('on'));
        return open ? { ok: true, outcome: 'start_sheet_opened' }
                    : { ok: false, reason: 'start_sheet_did_not_open' };
      }
    } catch (e) {
      return { ok: false, reason: 'start_sheet_threw' };
    }
    return { ok: false, reason: 'no_training_entry_point' };
  }
  O.workoutUI.openTrainingTab = openTrainingTab;

  /* Phase 1 · KF-003 — Wiedereinstieg in ein LAUFENDES Workout.

     Vorher zeigte die Aktion „' + T('wo.opt.resume') + '" auf denselben (toten)
     Entry-Point wie „' + T('wo.hub.start') + '". Wer das Live-Overlay schloss, hatte
     keinen sichtbaren Weg zurueck: alle Wiedereinstiege lagen in
     #todaySummary (styles.css, display:none) und im Tab #tab-training
     (kein Tabbar-Button).

     Bewusst SYNCHRON: die Aktion erscheint nur, wenn buildContext()
     activeWorkout meldet (quick-actions.js) — und das liest denselben
     In-Memory-Store. Eine aktive Session liegt an dieser Stelle also bereits
     vor; ein await wuerde den fachlichen Endzustand nur unpruefbar machen.
     Fuer den nicht-hydrierten Fall gibt es weiterhin openFromToday(). */
  O.workoutUI.resumeActiveSync = function () {
    let s = null;
    try { s = st().session; } catch (e) {}
    if (!(s && s.status === 'active')) {
      try { ensureActiveWorkoutLoaded(); } catch (e) {}   // Hydrierung anstossen, nicht abwarten
      return { ok: false, reason: 'no_active_workout' };
    }
    try { O.workoutUI.open(); } catch (e) { return { ok: false, reason: 'open_threw' }; }
    const ov = document.getElementById('workoutOverlay');
    if (!ov) return { ok: false, reason: 'overlay_missing' };
    return ov.classList.contains('hide')
      ? { ok: false, reason: 'overlay_stayed_hidden' }
      : { ok: true, outcome: 'workout_overlay_opened' };
  };

  // Entscheidet je nach Zustand: aktiv → Overlay direkt; sonst Start-Sheet.
  O.workoutUI.openFromToday = async function () {
    const res = await O.workoutUI.ensureActiveWorkoutLoaded();
    if (res.active) return O.workoutUI.resumeActiveSync();
    return openTrainingTab();
  };
  function overlayFlagKey() { return 'orvia_wo_overlay_' + ((O.user && O.user.id) || 'x'); }

  // Eine schlanke Statuszeile INNERHALB der bestehenden „Training heute"-Karte (keine eigene Karte).
  function statusRow(main, sub, kind) {
    return '<div class="wo-status' + (kind ? ' ' + kind : '') + '" role="button" tabindex="0" aria-label="' + T('wo.openTraining') + '" onclick="ORVIA.workoutUI.openFromToday()">' +
      '<span class="pic"><svg class="ic"><use href="#i-dumbbell"/></svg></span>' +
      '<span class="wo-prev-txt"><span class="wo-prev-main">' + main + '</span><span class="wo-prev-sub">' + sub + '</span></span>' +
      '<span class="pchev">›</span></div>';
  }
  // Heutige erfasste Einheiten aus dem lokalen Tagesspeicher (DB[heute].sessions) — EINE Quelle,
  // identisch mit „Training erfassen" (tab-akt) und Insights. Kompakte, schreibgeschützte Liste.
  function todaysLogged() {
    try {
      const k = (typeof todayStr === 'function') ? todayStr() : null;
      const e = (typeof DB !== 'undefined' && DB && k) ? DB[k] : null;
      const ses = e && e.sessions; if (!ses) return [];
      return Object.keys(ses).filter(t => t !== '_ts').map(t => {
        const d = ses[t] || {}; const bits = [];
        if (d.dist != null) bits.push(t === 'Schwimmen' ? d.dist + ' m' : d.dist + ' km');
        if (d.dur != null) bits.push(d.dur + ' min');
        if (d.rpe != null) bits.push('RPE ' + d.rpe);
        return { type: t, sub: bits.join(' · ') };
      });
    } catch (e) { return []; }
  }
  // Planerfüllung für HEUTE: geplante Sportarten (Wochenplan) vs. tatsächlich absolvierte.
  function planFulfillmentToday(logged) {
    // I3b.1 FAIL-CLOSED: ausschließlich der kanonische Resolver-Adapter (SSOT). KEIN Rückfall
    // auf Tag+Sport/planStatus. Fehlt oder wirft der Adapter ⇒ ehrlich 'nicht bestimmbar'.
    try {
      if (typeof planActualToday === 'function') return planActualToday();
    } catch (e) {}
    return { key: 'unbestimmt', label: '' + T('wo.notAssessable') + '', assessable: false };
  }
  // Heute-Seite: EINE kompakte Tageszusammenfassung + genau zwei Wege (Starten / Erfassen).
  O.workoutUI.renderEntry = function () {
    try { O.workoutUI.renderResumeBanner && O.workoutUI.renderResumeBanner(); } catch (e) {}
    const host = document.getElementById('todaySummary'); if (!host) return;
    const s = st().session; const active = s && s.status === 'active';
    const logged = todaysLogged();
    const fk = planFulfillmentToday(logged);
    let inner = '<div class="card"><h2><svg class="ic"><use href="#i-dumbbell"/></svg>' + T('wo.today.title') + '' +
      (fk && fk.label ? ' <span class="pf-chip pf-' + fk.key + '">' + esc(fk.label) + '</span>' : '') + '</h2>';
    if (active) inner += statusRow(T('wo.today.runningWith') + esc(s.sport || 'Training'), '' + T('common.resume') + '', 'live');
    if (logged.length) inner += '<div class="tsum-list">' + logged.map(a => '<div class="tsum-row"><span class="tsum-name">' + esc(a.type) + '</span><span class="tsum-sub">' + esc(a.sub || '') + '</span></div>').join('') + '</div>';
    if (!active && !logged.length) inner += '<p class="muted" style="margin:2px 0 12px">' + T('wo.today.none') + '</p>';
    inner += '<div class="tsum-actions"><button class="btn" onclick="ORVIA.workoutUI.openTrainingTab()">' + T('wo.hub.start') + '</button>' +
      '<button class="btn sec" onclick="ORVIA.workoutUI.openCapture()">Training erfassen</button></div></div>';
    host.innerHTML = inner;
  };
  // „Training erfassen" → Aktivität-Tab (manuell eintragen / importieren) — derselbe Datenfluss.
  O.workoutUI.openCapture = function () { try { showTab('akt'); } catch (e) {} };

  /* P0 2026-08-05: Sichtbarer Wiedereinstieg auf dem Heute-Tab (#resumeBanner).
     Vorher war der einzige ' + T('common.resume') + '-Einstieg der versteckte Legacy-Host
     #todaySummary — nach App-Neustart musste man Training → ' + T('wo.tiles.gym') + '
     antippen, um das im Hintergrund laufende Workout wiederzufinden.
     Der Banner erscheint NUR bei aktiver/pausierter Session (sonst leer,
     keine Strukturaenderung im Normalzustand). */
  O.workoutUI.renderResumeBanner = function () {
    const host = document.getElementById('resumeBanner'); if (!host) return;
    const s = st().session;
    const activeish = s && (s.status === 'active' || s.status === 'paused');
    if (!activeish) { if (host.innerHTML) host.innerHTML = ''; return; }
    const mins = hubMinutes(s);
    const paused = !!s.paused_at;
    const retro = !!st().retroPaused;
    const sub = retro
      ? '' + T('wo.resume.pausedNote') + ''
      : (paused ? T('wo.resume.pausedMin', { min: mins }) : T('wo.resume.runningMin', { min: mins }));
    host.innerHTML = '<div class="card resume-banner" role="button" tabindex="0" ' +
      'onclick="ORVIA.workoutUI.resumeActiveSync()" onkeydown="if(event.key===\'Enter\')ORVIA.workoutUI.resumeActiveSync()">' +
      '<span class="rb-ic"><svg class="ic"><use href="#i-dumbbell"/></svg></span>' +
      '<span class="rb-b"><b>' + esc(s.sport || 'Training') + '' + T('wo.resume.stillRunning') + '</b><span>' + esc(sub) + '</span></span>' +
      '<span class="rb-cta">' + T('common.resume') + '</span></div>';
  };
  /* Boot-Hydrierung: aktives Workout beim App-Start laden und den Einstieg zeigen —
     nicht erst, wenn der Nutzer zufaellig den Training-Tab oeffnet. */
  try {
    if (typeof window !== 'undefined') {
      window.addEventListener('load', function () {
        setTimeout(function () {
          ensureActiveWorkoutLoaded().then(function () {
            try { O.workoutUI.renderResumeBanner(); } catch (e) {}
            try { O.workoutUI.renderEntry(); } catch (e) {}
          });
        }, 900);
      });
      window.addEventListener('orvia:activity-updated', function () { try { O.workoutUI.renderResumeBanner(); } catch (e) {} });
    }
  } catch (e) {}

  // ---- Zentraler Trainings-Hub (Tab „Training") ----
  // Single-Flight-Hydrierung: lokaler Store ⇄ Supabase werden zusammengeführt, KEINE parallelen Restores.
  let _hydratePromise = null;
  async function ensureActiveWorkoutLoaded() {
    const s = st().session;
    if (s && s.status === 'active') return { active: true, session: s };
    if (_hydratePromise) return _hydratePromise;
    _hydratePromise = (async () => {
      try { if (WS()) await WS().restoreActiveWorkout(); } catch (e) {}
      const cur = st().session;
      return { active: !!(cur && cur.status === 'active'), session: cur || null };
    })();
    try { return await _hydratePromise; } finally { _hydratePromise = null; }
  }
  O.workoutUI.ensureActiveWorkoutLoaded = ensureActiveWorkoutLoaded;

  function hubMinutes(s) {
    if (!s || !s.started_at) return 0;
    let pausedMs = (s.total_paused_seconds || 0) * 1000;
    if (s.paused_at) pausedMs += Math.max(0, Date.now() - new Date(s.paused_at).getTime());
    return Math.max(0, Math.floor((Date.now() - new Date(s.started_at).getTime() - pausedMs) / 60000));
  }
  const HUB_NAV =
    '<div class="hub-row" onclick="ORVIA.workoutUI.browseExercises()"><span class="pic"><svg class="ic"><use href="#i-list"/></svg></span><span class="hub-row-txt"><b>' + T('wo.hub.lib') + '</b><small>' + T('wo.hub.libSub') + '</small></span><span class="pchev">›</span></div>' +
    '<div class="hub-row" onclick="ORVIA.workoutUI.openCapture()"><span class="pic"><svg class="ic"><use href="#i-pulse"/></svg></span><span class="hub-row-txt"><b>Training erfassen</b><small>Manuell eintragen oder importieren</small></span><span class="pchev">›</span></div>';
  function hubTail() { return '<div class="hub-nav">' + HUB_NAV + '</div><div class="card"><h2><svg class="ic"><use href="#i-clock"/></svg>Verlauf</h2><div id="workoutHistory"></div></div>'; }

  function _renderHubActive(host) {
    const s = st().session; const exs = st().exercises || []; const prog = WS().progress();
    const mins = hubMinutes(s);
    const sub = mins + T('wo.hub.minutesSep') + (prog.kind === 'sets' ? (prog.completed + '/' + prog.planned + T('wo.sets')) : (exs.length + T('wo.exercises')));
    // Verwaiste Session (>12h, kein offenes Overlay): klar als „altes Workout" kennzeichnen.
    const startedMs = s.started_at ? new Date(s.started_at).getTime() : Date.now();
    const orphan = (Date.now() - startedMs) > 12 * 3600 * 1000;
    const tag = orphan ? '' + T('wo.hub.orphan') + '' : '' + T('wo.hub.running') + '';
    let main = '<div class="hub-hero live"><div class="hub-hero-tag">' + tag + '</div><div class="hub-hero-title">' + esc(s.sport || 'Training') + '</div>' +
      '<div class="hub-hero-sub">' + (orphan ? T('wo.hub.startedAgoMin', { min: mins }) : sub) + '</div>' +
      '<button class="btn cta" onclick="ORVIA.workoutUI.open()"><span class="cta-txt"><span class="cta-main">' + T('common.resume') + '</span></span></button>' +
      '<button class="hub-discard" onclick="ORVIA.workoutUI.discardActive()">' + (orphan ? '' + T('wo.hub.endStuck') + '' : '' + T('wo.hub.discard') + '') + '</button>' +
      (orphan ? '<button class="hub-discard" onclick="ORVIA.workoutUI._optDelete()">' + T('wo.deleteForever') + '</button>' : '') +
      '</div>';
    host.innerHTML = main + hubTail(); renderHistory();
  }
  // Schnellstart-Kacheln DYNAMISCH aus der Nutzer-Sportauswahl (keine feste Fünferliste).
  // v8-312: 'ball' ergaenzt — siehe activity.js SPRITE_ICONS-Kommentar, identische Lücke
  // fuer Fussball-Nutzer hier (Hub-Schnellstart fiel bisher auf 'pulse' zurück).
  const HUB_SPRITE = { run: 1, bike: 1, swim: 1, dumbbell: 1, stretch: 1, ball: 1, pulse: 1 };
  function hubIcon(sportId) { const ic = (O.activityConfig && O.activityConfig.sportIcon) ? O.activityConfig.sportIcon(sportId) : 'pulse'; return HUB_SPRITE[ic] ? ic : 'pulse'; }
  function _quickTilesHTML() {
    let tiles = [];
    try {
      const sel = (typeof _userSportsSelection === 'function') ? _userSportsSelection() : null;
      if (O.activityConfig && O.activityConfig.userSportTiles) tiles = O.activityConfig.userSportTiles(sel);
    } catch (e) {}
    if (!tiles || tiles.length <= 1) {
      // Fallback ohne Auswahl: Katalog-Standard (immer noch nicht hart in Render gemischt).
      tiles = [{ sportId: 'gym', label: '' + T('wo.tiles.gym') + '' }, { sportId: 'running', label: 'Laufen' }, { sportId: 'other', label: '' + T('wo.tiles.more') + '', isMore: true }];
    }
    // 4d.1: Bei mehr als vier aktiven Sportarten nur die vier wichtigsten direkt, Rest unter „' + T('wo.tiles.all') + '".
    var real = tiles.filter(t => !t.isMore), more = tiles.filter(t => t.isMore);
    if (real.length > 4) { real = real.slice(0, 4); if (!more.length) more = [{ sportId: 'other', label: '' + T('wo.tiles.more') + '', isMore: true }]; more = [{ sportId: 'all', label: '' + T('wo.tiles.all') + '', isAll: true }].concat(more); }
    return real.concat(more).map(t => '<button class="hub-q q3" onclick="' + (t.isAll ? 'ORVIA.workoutUI.openTrainingTab()' : 'ORVIA.workoutUI.startSport(\'' + esc(t.label).replace(/'/g, '') + '\')') + '"><svg class="ic"><use href="#i-' + hubIcon(t.sportId) + '"/></svg><span>' + esc(t.label) + '</span></button>').join('');
  }
  function _renderHubIdle(host) {
    const main = '<div class="hub-hero"><div class="hub-hero-tag">' + T('wo.hub.start') + '</div><div class="hub-hero-sub">' + T('wo.hub.startSub') + '</div>' +
      '<div class="hub-quick">' + _quickTilesHTML() + '</div></div>';
    host.innerHTML = main + hubTail(); renderHistory();
  }
  O.workoutUI.renderHub = function () {
    const host = document.getElementById('trainingHub'); if (!host) return;
    // PERF-INSTRUMENTIERUNG (Audit 2026-07-15): ensureActiveWorkoutLoaded() re-hydriert bei
    // JEDEM Öffnen des Training-Tabs neu, wenn kein Workout aktiv ist (kein "bereits geprüft"-Cache).
    var P = O.perf || { now: function () { return Date.now(); }, mark: function () {} };
    var _t0 = P.now();
    // Wenn Store schon aktiv: sofort. Sonst Ladezustand zeigen und hydrieren (kein falsches „' + T('wo.hub.start') + '").
    if (st().session && st().session.status === 'active') { _renderHubActive(host); P.mark('workoutUI.renderHub (session already active, sync)', _t0); return; }
    host.innerHTML = '<div class="hub-hero"><div class="hub-hero-tag">Training</div><div class="hub-hero-sub">Workout wird geladen …</div><div class="hub-skel"></div></div>';
    ensureActiveWorkoutLoaded().then(res => {
      P.mark('workoutUI.renderHub: ensureActiveWorkoutLoaded (re-runs every tab open)', _t0);
      const h = document.getElementById('trainingHub'); if (!h) return;
      if (res.active) _renderHubActive(h); else _renderHubIdle(h);
    });
  };
  O.workoutUI._openActivity = function () { try { showTab('akt'); } catch (e) {} };
  // Nach Workout-Abschluss den Trainings-Verlauf ohne App-Reload aktualisieren (neutrales Event).
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('orvia:activity-updated', function () { try { if (document.getElementById('workoutHistory')) renderHistory(); } catch (e) {} });
  }

  async function renderHistory() {
    const h = document.getElementById('workoutHistory'); if (!h || !O.repos || !O.repos.workout) return;
    const r = await O.repos.workout.listSessions();
    if (!r.success) { h.innerHTML = '<p class="muted">' + T('wo.hist.offline') + '</p>'; return; }
    const rows = (r.data || []).filter(s => s.status !== 'legacy').slice(0, 10);
    if (!rows.length) { h.innerHTML = '<p class="muted">Noch keine Workouts.</p>'; return; }
    h.innerHTML = rows.map(s => {
      const date = esc(s.local_date) + ' · ' + esc(s.sport || 'Training');
      // Aktive Session: antippbar → bestehendes Workout fortsetzen (kein neuer Insert).
      if (s.status === 'active') {
        return '<div class="wo-hist wo-hist-active" role="button" tabindex="0" onclick="ORVIA.workoutUI.resumeActive()"><span>' + date +
          '</span><span class="wo-badge wo-active">aktiv</span><span class="wo-hist-go">' + T('common.resume') + ' ›</span></div>';
      }
      // Abgeschlossen: antippbar → schreibgeschützte Detailansicht (NIE als aktiv in den Store laden).
      if (s.status === 'completed') {
        return '<div class="wo-hist wo-hist-done" role="button" tabindex="0" onclick="ORVIA.workoutUI.openDetails(\'' + s.id + '\')"><span>' + date +
          '</span><span class="wo-badge wo-completed">Fertig · ' + esc(durationLabel(s)) + '</span><span class="wo-hist-go">Details ›</span></div>';
      }
      // Abgebrochen/Übersprungen: nur Status, NICHT fortsetzbar.
      const label = { aborted: 'Abgebrochen', cancelled: 'Abgebrochen', skipped: 'Übersprungen', planned: 'Geplant' }[s.status] || s.status;
      return '<div class="wo-hist"><span>' + date + '</span><span class="wo-badge wo-' + esc(s.status) + '">' + esc(label) + '</span>' +
        '<span class="muted">' + esc(durationLabel(s)) + '</span></div>';
    }).join('');
  }
  // Schreibgeschützte Detailansicht einer abgeschlossenen Session (kein Laden als aktives Workout).
  // Detailansicht. Ladereihenfolge (Inkrement 2A): 1) lokaler Snapshot → 2) Supabase-Tree
  // → 3) allgemeine Activity-Daten → 4) kontrollierter Fehler. Auflösung NUR über stabile ID.
  function detSheet(headHTML, bodyHTML, sessionId) {
    var del = sessionId ? '<button class="wo-sheet-btn danger" onclick="ORVIA.workoutUI.deleteWorkout(\'' + esc(sessionId) + '\')">' + T('wo.det.delete') + '</button>' : '';
    openSheet('<h3 class="wo-sheet-t">' + T('wo.det.title') + '</h3>' + headHTML + '<div class="wo-det-body">' + bodyHTML + '</div>' + del + '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI.closeSheet()">' + T('common.close') + '</button>');
  }
  // ' + T('wo.det.delete') + ' (Session +' + T('wo.exercises') + ' +' + T('wo.sets') + ' + Activity) — Bestätigung, offline-fest über Tombstone.
  O.workoutUI.deleteWorkout = async function (sessionId) {
    const okc = await O.workoutUI._confirmSheet('' + T('wo.det.deleteQ') + '', '' + T('wo.det.deleteBody') + '', '' + T('wo.deleteForever') + '', '' + T('common.cancel') + '', true);
    if (!okc) return;
    try {
      const AS = O.activityStore;
      if (AS) {
        // lokalen Activity-Datensatz (falls vorhanden) + Tombstone (kind=workout) anlegen.
        const local = AS.getActivityBySource ? AS.getActivityBySource('orvia_workout', sessionId) : null;
        AS.deleteActivity((local && (local.clientRecordId || local.id)) || sessionId,
          local || { source: 'orvia_workout', workoutSessionId: sessionId, sourceRecordId: sessionId, id: null });
      }
      // Legacy-DB-Spiegel dieser Session entfernen.
      try { if (typeof _removeLegacyFor === 'function') _removeLegacyFor({ workoutSessionId: sessionId, source: 'orvia_workout', sourceRecordId: sessionId }); } catch (e) {}
    } catch (e) { try { console.error('[ORVIA workout] lokales Workout-' + T('common.delete') + '', e); } catch (_) {} }
    closeSheet();
    // Statistiken/Verläufe sofort aktualisieren + Server-Löschung (RPC) anstoßen.
    try { if (window.dispatchEvent) window.dispatchEvent(new CustomEvent('orvia:activity-updated', { detail: { deleted: true } })); } catch (e) {}
    try { if (O.activitySync) O.activitySync.flushPendingActivities(); } catch (e) {}
    try { renderHistory(); } catch (e) {}
    toastIt('' + T('wo.det.deleted') + '');
  };
  function detHead(dateLabel, sport, durLabel, rpe) {
    return '<div class="wo-det-head">' + esc(dateLabel || '') + ' · ' + esc(sport || 'Training') +
      '<div class="muted">' + esc(durLabel) + (rpe != null ? ' · RPE ' + rpe : '') + '</div></div>';
  }
  function detSummary(sum) {
    if (!sum) return '';
    const parts = [];
    if (sum.exerciseCount != null) parts.push(sum.exerciseCount + '' + T('wo.exercises') + '');
    if (sum.workingSetCount != null) parts.push(sum.workingSetCount + '' + T('wo.det.workingSets') + '');
    if (sum.totalVolumeKg != null) parts.push('Volumen ' + sum.totalVolumeKg + ' kg');
    if (sum.avgRir != null) parts.push('Ø RIR ' + sum.avgRir);
    return parts.length ? '<div class="wo-det-sum muted">' + esc(parts.join(' · ')) + '</div>' : '';
  }
  // Übungsblöcke aus Snapshot (clientseitig) ODER Tree (Supabase) rendern.
  function detExercises(exercises, nameOf) {
    return (exercises || []).map(ex => {
      const name = nameOf(ex);
      const sets = (ex.sets || []).map((st2, i) => '<div class="wo-det-set"><span>Satz ' + (st2.set_number != null ? st2.set_number : (st2.setNumber != null ? st2.setNumber : i + 1)) + '</span><span>' + esc(fmtSet(st2)) + '</span></div>').join('');
      return '<div class="wo-det-ex"><div class="wo-det-exname">' + esc(name) + '</div>' + (sets || '<div class="muted">' + T('wo.det.noSets') + '</div>') + '</div>';
    }).join('');
  }
  O.workoutUI.openDetails = function (sessionId, canonicalId) {
    // AD1b-Adapter: eigener Workout-Sheet-Renderer retired. Auflösung auf die kanonische
    // Activity-ID (über getActivityBySource), dann der EINE Detailrenderer. Der lokale
    // Satz-/Übungsblock erscheint dort über das View-Model (getWorkoutDetailsForActivity).
    var au = O.activityUI; if (!au || !au.openActivityDetail) return;
    var id = canonicalId || null;
    if (!id) { try { var AS = O.activityStore; var act = AS && AS.getActivityBySource && AS.getActivityBySource('orvia_workout', sessionId); id = act && (act.clientRecordId || act.id); } catch (e) {} }
    if (typeof gmOpenActivityPage === 'function' && document.getElementById('gmActPage') && typeof _resolveActivityAny === 'function' && _resolveActivityAny(id || sessionId)) { gmOpenActivityPage(id || sessionId); return; }   /* v8-476: eine Aktivitaetsseite */
    return au.openActivityDetail(id || sessionId, 'training');
  };
  // Aktive Session (auch wenn nur serverseitig bekannt) hydrieren und Overlay öffnen.
  O.workoutUI.resumeActive = async function () {
    const res = await ensureActiveWorkoutLoaded();
    if (res.active) O.workoutUI.open(); else { toastIt('' + T('wo.noActive') + ''); O.workoutUI.renderHub(); }
  };
  // Ein-Klick-Verwerfen: beendet die (ggf. festhängende) aktive Session, damit neu gestartet werden kann.
  O.workoutUI.discardActive = async function () {
    const okc = await O.workoutUI._confirmSheet('' + T('wo.stuck.endQ') + '', '' + T('wo.stuck.endBody') + '', '' + T('common.end') + '', '' + T('common.back') + '', true);
    if (!okc) return;
    await ensureActiveWorkoutLoaded();              // sicherstellen, dass der Store die Session kennt
    const r = await WS().cancelWorkout('aborted', 'stale_session_recovery');
    if (!r.success) { try { console.error('[discard]', r.error); } catch (e) {} toastIt('Workout konnte nicht beendet werden. Fehlercode: ' + ((r.error && r.error.code) || 'unbekannt')); return; }
    toastIt('Workout beendet — du kannst neu starten.');
    O.workoutUI.renderHub();
  };

  // Übungsbibliothek nur durchstöbern (ohne aktives Workout) — kein Einfügen erzwingen.
  O.workoutUI.browseExercises = function () {
    const active = st().session && st().session.status === 'active';
    if (active) { O.workoutUI.pickExercise(); return; }
    O.workoutUI.pickExercise(function () { O.workoutUI.closePicker(); toastIt('' + T('wo.startFirst') + ''); });
  };
  O.workoutUI.startSport = async function (sport, opts) {
    if (_busy) return; _busy = true; O.workoutUI._liveDist = null; O.workoutUI._intervals = null; O.workoutUI._ivIdx = 0; O.workoutUI._laps = 0;
    // F1+: geplante Sollwerte (Struktur/Label) in die aktive Einheit übernehmen und anzeigen.
    O.workoutUI._planNote = (opts && opts.planNote) || null;
    O.workoutUI._planLabel = (opts && opts.planLabel) || null;
    // Erst hydrieren: existiert (auch serverseitig) eine aktive Session → diese öffnen statt neu anlegen.
    const ex = await ensureActiveWorkoutLoaded();
    if (ex.active) { _busy = false; O.workoutUI._planNote = null; O.workoutUI._planLabel = null; toastIt('' + T('wo.err.activeExists') + ''); O.workoutUI.open(); return; }
    // Batch 2b/2d: Occurrence-ID + unveränderlicher Plan-Snapshot an die Session durchreichen.
    const r = await WS().startFreeWorkout({ sport: sport || 'Gym', plannedSessionId: (opts && opts.plannedSessionId) || null, planSnapshot: (opts && opts.planSnapshot) || null, sessionType: (opts && opts.plannedSessionId) ? 'planned' : null }); _busy = false;
    if (!r.success) { if (r.error && r.error.code === 'active_exists') { toastIt('' + T('wo.err.activeExists') + ''); O.workoutUI.open(); } else toastIt(humanErr(r.error)); return; }
    if (r.sync_status === 'pending') toastIt('' + T('wo.startedOffline') + '');
    /* v8-323 (K2, Gians Vorgabe): eine teilweise misslungene Uebernahme der
       geplanten Uebungen darf KEIN stiller Erfolg sein. applyPlannedExercises
       liefert {planned, applied, failed}; failed>0 wird sichtbar gemeldet. */
    const pa = r.data && r.data.plannedApplied;
    if (pa && pa.failed > 0) {
      toastIt(pa.applied > 0
        ? T('wo.planned.partial', { applied: pa.applied, planned: pa.planned, failed: pa.failed })
        : T('wo.planned.none', { planned: pa.planned }));
    }
    O.workoutUI.open();
  };

  O.workoutUI.startFree = async function () {
    if (_busy) return; _busy = true;
    const r = await WS().startFreeWorkout({ sport: 'Gym' }); _busy = false;
    if (!r.success) { if (r.error && r.error.code === 'active_exists') { toastIt('' + T('wo.err.activeExists') + ''); O.workoutUI.open(); } else toastIt(humanErr(r.error)); return; }
    if (r.sync_status === 'pending') toastIt('' + T('wo.startedOffline') + '');
    O.workoutUI.open();
  };

  O.workoutUI.open = function () { const ov = document.getElementById('workoutOverlay'); if (!ov) return; ov.classList.remove('hide'); try { localStorage.setItem(overlayFlagKey(), '1'); } catch (e) {} renderOverlay(); startElapsed(); };
  O.workoutUI.close = function () { const ov = document.getElementById('workoutOverlay'); if (ov) ov.classList.add('hide'); try { localStorage.removeItem(overlayFlagKey()); } catch (e) {} O.workoutUI._planNote = null; O.workoutUI._planLabel = null; O.workoutUI._intervals = null; O.workoutUI._ivIdx = 0; O.workoutUI._laps = 0; stopElapsed(); if (typeof renderDay === 'function') renderDay(); const th = document.getElementById('tab-training'); if (th && !th.classList.contains('hide') && O.workoutUI.renderHub) O.workoutUI.renderHub(); };

  // ---- Restore beim Laden / nach Login ----
  // NUR Hintergrund-Hydrierung. Das Overlay öffnet NIE automatisch (auch nicht nach Reload) —
  // ausschließlich durch bewusstes Tippen auf „' + T('common.resume') + '". App startet immer auf Home.
  O.workoutUI.tryRestore = async function () {
    if (!WS()) return;
    try { await WS().restoreActiveWorkout(); } catch (error) { try { console.error('[workout restore]', error); } catch (e) {} }
    try { localStorage.removeItem(overlayFlagKey()); } catch (e) {}
    O.workoutUI.renderEntry();
    const hub = document.getElementById('trainingHub');
    if (hub && O.workoutUI.renderHub) O.workoutUI.renderHub();
  };

  // ---- Overlay ----
  function startElapsed() { stopElapsed(); _tick = setInterval(function () { const el = document.getElementById('woElapsed'); const big = document.getElementById('woElapsedBig'); const t = document.getElementById('woTimer'); const v = elapsedStr(); if (el) el.textContent = v; if (big) big.textContent = v; tickTimer(t); }, 1000); }
  function stopElapsed() { if (_tick) { clearInterval(_tick); _tick = null; } }
  // Verstrichene Workout-Zeit ABZÜGLICH Pausen (echte aktive Dauer).
  function elapsedStr() {
    const s = st().session; if (!s || !s.started_at) return '0:00';
    let pausedMs = (s.total_paused_seconds || 0) * 1000;
    if (s.paused_at) pausedMs += Math.max(0, Date.now() - new Date(s.paused_at).getTime());
    const sec = Math.max(0, Math.floor((Date.now() - new Date(s.started_at).getTime() - pausedMs) / 1000));
    const m = Math.floor(sec / 60); return m + ':' + String(sec % 60).padStart(2, '0');
  }
  function elapsedSec() {
    const s = st().session; if (!s || !s.started_at) return 0;
    let pausedMs = (s.total_paused_seconds || 0) * 1000;
    if (s.paused_at) pausedMs += Math.max(0, Date.now() - new Date(s.paused_at).getTime());
    return Math.max(0, Math.floor((Date.now() - new Date(s.started_at).getTime() - pausedMs) / 1000));
  }
  // Timer aus absolutem endAt im Store (reload-fest, +15s bleibt erhalten); Ablauf feuert genau einmal.
  function tickTimer(el) {
    const tm = st().timer; if (!el || !tm || !tm.running) return;
    const rem = WS().restRemaining(); el.textContent = rem + 's';
    if (rem <= 0) { tm.running = false; tm.endAt = null; try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) {} renderOverlay(); }
  }

  /* v8-395 · ehrlicher Leerzustand des Kraft-Players.
     Vorher stand dort immer nur „Noch keine Uebung." — auch dann, wenn die
     Einheit als GEPLANT gestartet wurde. Der Player sagte also „Geplant" und
     „0/0 Uebungen" und bot keinerlei Erklaerung; das wirkt wie ein Defekt,
     obwohl der Plan schlicht keine strukturierte Vorgabe traegt (nur Text in
     item.d). Die Unterscheidung kommt ausschliesslich aus den Daten der
     Session — nichts wird geraten. */
  function emptyState(session) {
    const s = session || {};
    const snap = s.planned_session_snapshot || s.plannedSessionSnapshot || null;
    const planned = !!(s.planned_session_id || s.plannedSessionId || snap);
    const pex = (snap && Array.isArray(snap.plannedExercises)) ? snap.plannedExercises : [];
    if (!planned) return { kind: 'free', text: T('wo.empty'), plan: null };
    if (pex.length) return { kind: 'planned_failed', text: T('wo.empty.plannedFailed', { count: pex.length }), plan: null, count: pex.length };
    return { kind: 'planned_text', text: T('wo.empty.plannedText'), plan: planTextOf(session) };
  }
  /* Der Plantext ueberlebt einen Reload nur im Snapshot: _planNote wird beim
     Schliessen geleert. Beide Quellen, Laufzeit zuerst. */
  function planTextOf(session) {
    if (O.workoutUI._planNote) return null;   // steht bereits im wo-plan-Block
    const snap = (session && (session.planned_session_snapshot || session.plannedSessionSnapshot)) || null;
    const t = snap && (snap.d || snap.l);
    return t ? String(t) : null;
  }
  O.workoutUI._emptyState = emptyState;

  function renderOverlay() {
    const ov = document.getElementById('workoutOverlay'); if (!ov || ov.classList.contains('hide')) return;
    const S = st(); const session = S.session;
    if (!session) { ov.classList.add('hide'); return; }
    const exs = S.exercises || []; const idx = Math.min(S.currentIndex || 0, Math.max(0, exs.length - 1));
    const cur = exs[idx] || null;
    const prog = WS().progress();
    const dec = (function () { try { return (typeof getDecision === 'function') ? getDecision() : null; } catch (e) { return null; } })();

    const setBased = isSetBased(session.sport);
    let html = '<div class="wo-wrap">';
    // Header (Untertitel je Modus)
    const sub = setBased
      ? '<span id="woElapsed">' + elapsedStr() + '</span> · ' + (prog.kind === 'sets' ? (prog.completed + '/' + prog.planned + '' + T('wo.sets') + '') : ((prog.completed || 0) + '/' + (prog.total || 0) + '' + T('wo.exercises') + ''))
      : '<span id="woElapsed">' + elapsedStr() + '</span> · ' + T('wo.duration.mode') + '';
    html += '<div class="wo-head"><div><div class="wo-name">' + esc(session.sport || 'Training') + '</div><div class="wo-sub">' + sub + '</div></div>' +
      '<div class="wo-headbtns"><button class="wo-icbtn" onclick="ORVIA.workoutUI.finish()">' + T('common.end') + '</button><button class="wo-icbtn sec" onclick="ORVIA.workoutUI.menu()">⋯</button></div></div>';
    if (dec) html += '<div class="wo-ready">' + T('wo.ready.label') + ' <b>' + (dec.score != null ? dec.score : '–') + '</b> · ' + esc(dec.statusText || '') + ' <span class="muted">' + T('wo.ready.ctx') + '</span></div>';
    if (WS().isPaused()) html += '<div class="wo-paused">' + T('wo.paused.note') + '<button class="wo-link" onclick="ORVIA.workoutUI.resume()">' + T('common.resume') + '</button></div>';
    // F1+: Plan-Sollwerte für die heutige Einheit (aus dem Plan übernommen).
    if (O.workoutUI._planNote) html += '<div class="wo-plan"><span class="wo-plan-h">' + T('wo.plan.today') + '' + (O.workoutUI._planLabel ? ' · ' + esc(O.workoutUI._planLabel) : '') + '</span><span class="wo-plan-b">' + esc(O.workoutUI._planNote) + '</span></div>';

    if (!setBased) {
      // ---- Dauer-/Distanz-Live-Modus (Laufen/Rad/Schwimmen/Mobility) — KEINE' + T('wo.exercises') + '/Sätze ----
      const distSport = isDistanceSport(session.sport);
      html += '<div class="wo-cur wo-duration"><div class="wo-dur-big" id="woElapsedBig">' + elapsedStr() + '</div><div class="muted" style="text-align:center">' + T('wo.duration.active') + '</div>';
      if (session.sport === 'Schwimmen') {
        html += swimPanelHTML();
      } else if (distSport) {
        const unit = 'km';
        html += '<div class="wo-inrow" style="margin-top:14px"><label>Distanz (' + unit + ')<input type="number" inputmode="decimal" id="woLiveDist" value="' + (O.workoutUI._liveDist != null ? O.workoutUI._liveDist : '') + '" placeholder="z. B. 8" oninput="ORVIA.workoutUI._setLiveDist(this.value)"></label></div>';
        html += '<p class="note" style="text-align:left">' + T('wo.guided.distance') + '</p>';
      } else {
        html += '<p class="note" style="text-align:left;margin-top:14px">' + T('wo.guided.duration') + '</p>';
      }
      html += '</div>';
      if (session.sport === 'Laufen') html += intervalPanelHTML();   // Lauf-Intervall-Detailmodus
      html += '<div class="wo-foot"><button class="wo-fbtn" onclick="ORVIA.workoutUI.menu()">Optionen</button>' +
        '<button class="wo-fbtn primary" onclick="ORVIA.workoutUI.finish()">Training beenden</button></div>';
      html += '</div>';
      ov.innerHTML = html;
      return;
    }

    // ---- Gym: Satz-/Übungsmodus ----
    if (exs.length) html += '<div class="wo-exnav">' + exs.map((e, i) => '<button class="wo-exchip ' + (i === idx ? 'on' : '') + '" onclick="ORVIA.workoutUI.goEx(' + i + ')">' + (i + 1) + gy('chipBadge', exs, i) + '</button>').join('') + '</div>';
    if (!cur) {
      const es = emptyState(session);
      html += '<div class="wo-empty ' + es.kind + '"><p>' + esc(es.text) + '</p>' +
        (es.plan ? '<p class="wo-empty-plan">' + esc(es.plan) + '</p>' : '') +
        '<button class="btn" onclick="ORVIA.workoutUI.pickExercise()">' + T('wo.addExercise') + '</button></div>';
    } else {
      const exName = (cur.exercise && cur.exercise.name) || 'Übung';
      const we = cur.workoutExercise;
      html += '<div class="wo-cur"><div class="wo-cur-top"><div class="wo-exname">' + esc(exName) + '</div>' +
        '<div class="wo-exact">' + gy('exerciseActionsHTML', idx) + '<button class="wo-link" onclick="ORVIA.workoutUI.replaceExercise(' + idx + ')">' + T('wo.ex.replace') + '</button><button class="wo-link danger" onclick="ORVIA.workoutUI.removeExercise(' + idx + ')">' + T('common.remove') + '</button></div></div>' +
        '<div class="wo-last" id="woLast">' + T('wo.last.loading') + '</div><div class="wo-suggest" id="woSuggest"></div>' +
        (we.planned_sets ? '<div class="muted">' + T('wo.target.prefix') + '' + we.planned_sets + '' + T('wo.sets') + '' + (we.min_reps ? ' · ' + we.min_reps + '–' + (we.max_reps || we.min_reps) + '' + T('wo.reps') + '' : '') + (we.target_rir != null ? ' · RIR ' + we.target_rir : '') + '</div>' : '');
      html += '<div class="wo-sets">' + (cur.sets || []).map((s, si) =>
        '<div class="wo-set ' + (s.completed ? 'done' : '') + '"><span class="wo-setn">' + (s.set_number || si + 1) + '</span>' +
        '<span class="wo-settype">' + esc(SET_TYPE_DE[s.set_type] || 'Satz') + '</span>' +
        '<span class="wo-setval">' + esc(fmtSet(s)) + '</span>' +
        '<button class="wo-mini" onclick="ORVIA.workoutUI.editSet(' + idx + ',' + si + ')">✎</button>' +
        '<button class="wo-mini danger" onclick="ORVIA.workoutUI.delSet(' + idx + ',' + si + ')">🗑</button></div>').join('') + '</div>';
      html += setInputHTML(cur);
      const tm = S.timer || {};
      html += '<div class="wo-timer"><span>' + T('wo.timer.rest') + '</span> <b id="woTimer">' + (tm.running ? WS().restRemaining() + 's' : '–') + '</b>' +
        '<button class="wo-mini" onclick="ORVIA.workoutUI.timerAdd()">+15s</button><button class="wo-mini" onclick="ORVIA.workoutUI.timerSkip()">' + T('wo.timer.skip') + '</button></div>';
    }
    html += '<div class="wo-foot"><button class="wo-fbtn" onclick="ORVIA.workoutUI.pickExercise()">' + T('wo.foot.addExercise') + '</button>' +
      '<button class="wo-fbtn" onclick="ORVIA.workoutUI.goEx(' + (idx + 1) + ')">' + T('wo.foot.next') + '</button>' +
      '<button class="wo-fbtn primary" onclick="ORVIA.workoutUI.finish()">' + T('wo.foot.finish') + '</button></div>';
    html += '</div>';
    ov.innerHTML = html;
    if (cur) loadLast(cur);
  }
  function isSetBased(sport) { return (sport === 'Gym' || (sport || '').toLowerCase() === 'gym' || (sport || '').toLowerCase() === 'krafttraining'); }
  function isDistanceSport(sport) { return ['Laufen', 'Rad', 'Schwimmen'].indexOf(sport) >= 0; }
  O.workoutUI._setLiveDist = function (v) { const n = parseFloat(String(v).replace(',', '.')); O.workoutUI._liveDist = isNaN(n) ? null : n; };

  // ---- Schwimm-Detailmodus: Bahnen-Zähler → Distanz (m) + Pace/100m, kein Sensor ----
  function swimPanelHTML() {
    const pool = O.workoutUI._poolLen || 25;
    const laps = O.workoutUI._laps || 0;
    const distM = laps * pool;
    O.workoutUI._liveDist = distM;   // Meter, fließt in Abschluss/SSOT
    const paceSec = (typeof Calc !== 'undefined' && Calc.swimPace100) ? Calc.swimPace100(distM, elapsedSec()) : null;
    const paceTxt = paceSec ? (typeof Calc !== 'undefined' && Calc.fmtPace ? Calc.fmtPace(paceSec) : Math.round(paceSec) + 's') + ' /100m' : '–';
    const poolChip = (v) => '<button class="wo-fchip ' + (pool === v ? 'on' : '') + '" onclick="ORVIA.workoutUI.setPool(' + v + ')">' + v + ' m</button>';
    return '<div class="wo-swim">' +
      '<div class="wo-fchips" style="padding:8px 0">' + poolChip(25) + poolChip(50) + '</div>' +
      '<div class="wo-swim-dist">' + distM + ' m <span class="muted">(' + laps + ' Bahnen)</span></div>' +
      '<div class="muted" style="text-align:center;margin-bottom:10px">Pace ' + paceTxt + '</div>' +
      '<div class="wo-swim-btns"><button class="wo-fbtn" onclick="ORVIA.workoutUI.swimLap(-1)">– Bahn</button>' +
      '<button class="wo-fbtn primary" onclick="ORVIA.workoutUI.swimLap(1)">+ Bahn</button></div>' +
      '<p class="note" style="text-align:left">' + T('wo.swim.note') + '</p></div>';
  }
  O.workoutUI.setPool = function (v) { O.workoutUI._poolLen = v; renderOverlay(); };
  O.workoutUI.swimLap = function (d) { O.workoutUI._laps = Math.max(0, (O.workoutUI._laps || 0) + d); renderOverlay(); };

  // ---- Lauf-Intervall-Detailmodus (geführter Timer, kein GPS) ----
  function intervalPanelHTML() {
    const iv = O.workoutUI._intervals;
    if (!iv || !iv.length) {
      return '<div class="wo-iv"><button class="btn sec" onclick="ORVIA.workoutUI.openIntervalBuilder()">Intervalle planen</button></div>';
    }
    const cur = O.workoutUI._ivIdx || 0; const step = iv[cur] || iv[iv.length - 1];
    const running = st().timer && st().timer.running;
    const remTxt = running ? WS().restRemaining() + 's' : (step ? Math.round(step.seconds) + 's' : '–');
    const last = cur >= iv.length - 1;
    let h = '<div class="wo-iv"><div class="wo-iv-cur wo-iv-' + step.kind + '"><div class="wo-iv-lab">' + esc(step.label) + '</div>' +
      '<div class="wo-iv-time" id="woTimer">' + remTxt + '</div>' +
      '<button class="btn cta" onclick="ORVIA.workoutUI.nextInterval()"><span class="cta-txt"><span class="cta-main">' + (last ? '' + T('wo.iv.finish') + '' : '' + T('wo.iv.next') + '') + '</span></span></button></div>';
    h += '<div class="wo-iv-list">' + iv.map((s, i) => '<div class="wo-iv-row ' + (i === cur ? 'on' : (i < cur ? 'done' : '')) + '"><span>' + esc(s.label) + '</span><span class="muted">' + Math.round(s.seconds) + 's</span></div>').join('') + '</div></div>';
    return h;
  }
  O.workoutUI.openIntervalBuilder = function () {
    openSheet('<h3 class="wo-sheet-t">Intervalle planen</h3>' +
      '<div class="wo-inrow"><label>Warm-up (min)<input type="number" inputmode="numeric" id="ivWu" value="10"></label>' +
      '<label>Cool-down (min)<input type="number" inputmode="numeric" id="ivCd" value="10"></label></div>' +
      '<div class="wo-inrow"><label>Wiederh.<input type="number" inputmode="numeric" id="ivReps" value="6"></label>' +
      '<label>Belastung (s)<input type="number" inputmode="numeric" id="ivWork" value="180"></label>' +
      '<label>Erholung (s)<input type="number" inputmode="numeric" id="ivRec" value="120"></label></div>' +
      '<button class="wo-sheet-btn primary" onclick="ORVIA.workoutUI.applyIntervals()">' + T('wo.iv.apply') + '</button>' +
      '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI.closeSheet()">' + T('common.back') + '</button>');
  };
  function _ivNum(id) { const e = document.getElementById(id); return e ? +e.value : 0; }
  O.workoutUI.applyIntervals = function () {
    if (typeof Calc === 'undefined' || !Calc.buildIntervals) { closeSheet(); return; }
    const steps = Calc.buildIntervals({ warmupMin: _ivNum('ivWu'), reps: _ivNum('ivReps'), workSec: _ivNum('ivWork'), recoverSec: _ivNum('ivRec'), cooldownMin: _ivNum('ivCd') });
    O.workoutUI._intervals = steps; O.workoutUI._ivIdx = 0;
    closeSheet();
    if (steps.length) WS().startRestTimer(steps[0].seconds);
    renderOverlay();
  };
  O.workoutUI.nextInterval = function () {
    const iv = O.workoutUI._intervals; if (!iv || !iv.length) return;
    let i = (O.workoutUI._ivIdx || 0) + 1;
    if (i >= iv.length) { O.workoutUI._intervals = null; O.workoutUI._ivIdx = 0; WS().skipRest(); toastIt('Intervalle abgeschlossen'); renderOverlay(); return; }
    O.workoutUI._ivIdx = i; WS().startRestTimer(iv[i].seconds); renderOverlay();
  };

  function setInputHTML(cur) {
    const pro = isPro();
    return '<div class="wo-input"><div class="wo-inrow">' +
      '<label>kg<input type="number" inputmode="decimal" id="wiW" placeholder="' + (cur.sets && cur.sets.length ? (cur.sets[cur.sets.length - 1].weight ?? '') : '') + '"></label>' +
      '<label>Wdh<input type="number" inputmode="numeric" id="wiR" placeholder="' + (cur.workoutExercise.min_reps || '') + '"></label>' +
      /* v8-483: die Reserve stand nur im Profi-Modus. Ohne sie steigt das Gewicht nie. Leer lassen bleibt erlaubt. */
      '<label>' + esc(T('wo.set.reserve')) + '<input type="number" inputmode="numeric" min="0" max="10" id="wiRir" placeholder="–"></label></div>' +
      (pro ? '<div class="wo-inrow"><label>Typ<select id="wiType">' + Object.keys(SET_TYPE_DE).map(k => '<option value="' + k + '"' + (k === 'working' ? ' selected' : '') + '>' + SET_TYPE_DE[k] + '</option>').join('') + '</select></label></div>' : '') +
      (gy('platesButtonHTML') ? '<div class="wo-inrow wo-tools">' + gy('platesButtonHTML') + '</div>' : '') +
      '<button class="btn cta wo-savebtn" onclick="ORVIA.workoutUI.saveSet()"><span class="cta-txt"><span class="cta-main">' + T('wo.set.save') + '</span></span></button></div>';
  }

  async function loadLast(cur) {
    const el = document.getElementById('woLast'); if (!el) return;
    const exId = cur.workoutExercise.exercise_id; if (!exId) { el.textContent = ''; return; }
    const r = await WS().getPreviousPerformance(exId);
    if (!r || !r.success || !r.data) { el.innerHTML = '<span class="muted">' + T('wo.last.none') + '</span>'; return; }
    el.innerHTML = '<div class="muted">' + T('wo.last.prefix') + '' + esc(r.data.date) + '):</div>' + (r.data.sets || []).map(s => esc(fmtSet(s))).join('<br>');
    gy('renderSuggestion', cur, r.data);   /* B-08: satzgenauer Vorschlag (fail-open) */
  }

  // ---- Aktionen ----
  function num(id) { const e = document.getElementById(id); if (!e || e.value === '') return null; const n = +e.value; return isNaN(n) ? null : n; }
  O.workoutUI.saveSet = async function () {
    if (_busy) return; _busy = true;
    const S = st(); const idx = S.currentIndex || 0;
    const set = { setType: (document.getElementById('wiType') && document.getElementById('wiType').value) || 'working', weight: num('wiW'), reps: num('wiR'), rir: num('wiRir'), completed: true };
    const r = await WS().addSet(idx, set); _busy = false;
    if (!r.success) { toastIt(humanErr(r.error)); return; }
    if (r.sync_status === 'pending') toastIt('Offline gespeichert ⏳');
    // Pausentimer aus Plan-/letzter Pausenzeit
    const we = (st().exercises[idx] || {}).workoutExercise || {}; const rest = we.rest_seconds || 90;
    WS().startRestTimer(rest);
    gy('afterSetSaved', idx);              /* B-05: im Superset zur Partner-Uebung (fail-open) */
    renderOverlay();
  };
  O.workoutUI.editSet = function (ei, si) {
    const s = (st().exercises[ei] || {}).sets[si]; if (!s) return;
    openSheet('<h3 class="wo-sheet-t">' + T('wo.set.edit') + '</h3>' +
      '<div class="wo-inrow"><label>kg<input type="number" inputmode="decimal" id="woEditW" value="' + (s.weight != null ? s.weight : '') + '"></label>' +
      '<label>Wdh<input type="number" inputmode="numeric" id="woEditR" value="' + (s.reps != null ? s.reps : '') + '"></label></div>' +
      '<button class="wo-sheet-btn primary" onclick="ORVIA.workoutUI._saveEdit(' + ei + ',' + si + ')">' + T('common.save') + '</button>' +
      '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI.closeSheet()">' + T('common.back') + '</button>');
  };
  O.workoutUI._saveEdit = async function (ei, si) {
    const w = document.getElementById('woEditW'), rr = document.getElementById('woEditR');
    const patch = { weight: (w && w.value !== '') ? +w.value : null, reps: (rr && rr.value !== '') ? +rr.value : null };
    const r = await WS().updateSet(ei, si, patch);
    if (!r.success) { toastIt(humanErr(r.error)); return; }
    O.workoutUI.closeSheet(); renderOverlay();
  };
  O.workoutUI.delSet = async function (ei, si) {
    const s = (st().exercises[ei] || {}).sets[si]; if (!s) return;
    if (s.completed) { const okc = await O.workoutUI._confirmSheet('' + T('wo.set.deleteQ') + '', '' + T('wo.set.deleteBody') + '', '' + T('common.delete') + '', '' + T('common.back') + '', true); if (!okc) return; }
    const r = await WS().deleteSet(ei, si);
    if (!r.success) { toastIt(humanErr(r.error)); return; }
    if (r.sync_status === 'pending') toastIt('' + T('wo.set.deletePending') + '');
    renderOverlay();
  };
  O.workoutUI.goEx = function (i) { const exs = st().exercises; if (i >= exs.length) { O.workoutUI.pickExercise(); return; } WS().setCurrentExercise(Math.max(0, i)); renderOverlay(); };
  O.workoutUI.timerAdd = function () { WS().addRestTime(15); renderOverlay(); };
  O.workoutUI.timerSkip = function () { WS().skipRest(); renderOverlay(); };

  O.workoutUI.removeExercise = async function (idx) {
    const e = st().exercises[idx]; if (!e) return;
    if ((e.sets || []).length) { const okc = await O.workoutUI._confirmSheet('' + T('wo.ex.removeQ') + '', '' + T('wo.ex.removeBody') + '', '' + T('common.remove') + '', '' + T('common.back') + '', true); if (!okc) return; }
    const r = await WS().removeExercise(idx); if (!r.success) toastIt(humanErr(r.error)); else renderOverlay();
  };
  O.workoutUI.replaceExercise = function (idx) { O.workoutUI.pickExercise(function (exId) { WS().replaceExercise(idx, exId, true).then(() => renderOverlay()); }); };

  // ---- Bottom-Sheet-System (ersetzt native prompt()/confirm()) ----
  function _sheetEl() { let el = document.getElementById('woSheet'); if (!el) { el = document.createElement('div'); el.id = 'woSheet'; el.className = 'wo-sheet-bg hide'; document.body.appendChild(el); } return el; }
  function openSheet(html) { const el = _sheetEl(); el.innerHTML = '<div class="wo-sheet" role="dialog" aria-modal="true">' + html + '</div>'; el.classList.remove('hide'); el.onclick = function (e) { if (e.target === el) closeSheet(); }; }
  function closeSheet() { const el = document.getElementById('woSheet'); if (el) { el.classList.add('hide'); el.innerHTML = ''; } }
  O.workoutUI.closeSheet = closeSheet;
  O.workoutUI._openSheet = openSheet; O.workoutUI._render = renderOverlay; O.workoutUI._humanErr = humanErr;
  function confirmSheet(title, body, confirmLabel, cancelLabel, danger) {
    return new Promise(resolve => {
      openSheet('<h3 class="wo-sheet-t">' + esc(title) + '</h3>' + (body ? '<p class="wo-sheet-p">' + esc(body) + '</p>' : '') +
        '<button class="wo-sheet-btn ' + (danger ? 'danger' : 'primary') + '" id="woSheetOk">' + esc(confirmLabel) + '</button>' +
        '<button class="wo-sheet-btn ghost" id="woSheetCancel">' + esc(cancelLabel || '' + T('common.back') + '') + '</button>');
      const ok = document.getElementById('woSheetOk'), cx = document.getElementById('woSheetCancel');
      if (ok) ok.onclick = () => { closeSheet(); resolve(true); };
      if (cx) cx.onclick = () => { closeSheet(); resolve(false); };
    });
  }
  O.workoutUI._confirmSheet = confirmSheet;

  // RPE-Abschluss-Sheet (optional, kein nativer Prompt). Server bestätigt vor dem ' + T('common.close') + '.
  let _finishing = false;
  O.workoutUI.finish = function () {
    O.workoutUI._rpe = null;
    // Sport vor dem ' + T('common.end') + ' merken (Store leert die Session danach); Distanzfeld für Distanzsportarten.
    const sp = (st().session && st().session.sport) || null;
    O.workoutUI._finishSport = sp;
    const distSport = isDistanceSport(sp);
    const unit = sp === 'Schwimmen' ? 'm' : 'km';
    const live = (function () { const el = document.getElementById('woLiveDist'); if (el && el.value !== '') return el.value; return O.workoutUI._liveDist != null ? O.workoutUI._liveDist : ''; })();
    const grid = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => '<button class="wo-rpe" data-n="' + n + '" onclick="ORVIA.workoutUI._rpePick(' + n + ')">' + n + '</button>').join('');
    openSheet('<h3 class="wo-sheet-t">Training beenden</h3>' +
      (distSport ? '<div class="wo-inrow" style="margin-bottom:8px"><label>Distanz (' + unit + ')<input type="number" inputmode="decimal" id="woFinishDist" value="' + live + '" placeholder="z. B. 8"></label></div>' : '') +
      '<p class="wo-sheet-p">Wie anstrengend war die Einheit? (optional)</p>' +
      '<div class="wo-rpe-grid">' + grid + '</div><div class="wo-rpe-hint">1 = sehr leicht · 10 = maximal</div>' +
      '<button class="wo-sheet-btn primary" id="woFinishBtn" onclick="ORVIA.workoutUI._doFinish(false)">Training beenden</button>' +
      '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI._doFinish(true)">Ohne Bewertung beenden</button>' +
      '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI.closeSheet()">' + T('common.back') + '</button>');
  };
  O.workoutUI._rpePick = function (n) { O.workoutUI._rpe = n; try { document.querySelectorAll('#woSheet .wo-rpe').forEach(b => b.classList.toggle('on', +b.dataset.n === n)); } catch (e) {} };
  O.workoutUI._doFinish = async function (noRpe) {
    if (_finishing) return; _finishing = true;
    const rpe = noRpe ? null : (O.workoutUI._rpe != null ? O.workoutUI._rpe : null);
    const btn = document.getElementById('woFinishBtn'); const all = document.querySelectorAll('#woSheet .wo-sheet-btn');
    all.forEach(b => b.disabled = true); if (btn) btn.textContent = '' + T('common.save') + '…';
    const r = await WS().finishWorkout({ sessionRpe: rpe });
    _finishing = false;
    if (!r.success) { all.forEach(b => b.disabled = false); if (btn) btn.textContent = 'Training beenden'; try { console.error('[finish]', r.error); } catch (e) {} toastIt('Training konnte nicht beendet werden. Fehlercode: ' + ((r.error && r.error.code) || 'unbekannt')); return; }
    // Distanz aus dem Abschluss-Sheet (oder Live-Eingabe) übernehmen.
    let distKm = null; { const de = document.getElementById('woFinishDist'); if (de && de.value !== '') { const n = parseFloat(String(de.value).replace(',', '.')); if (!isNaN(n)) distKm = n; } else if (O.workoutUI._liveDist != null) distKm = O.workoutUI._liveDist; }
    recordLiveToActivity(r.data, distKm);   // SSOT: in die lokale Aktivitätsquelle übernehmen (Insights/Plan/Heute)
    O.workoutUI._liveDist = null; O.workoutUI._finishSport = null;
    closeSheet();
    const ls = r.data && r.data.loadStatus;
    toastIt('' + T('wo.finished') + '' + (ls === 'load_error' ? '' + T('wo.finishedNoLoad') + '' : ''));
    O.workoutUI.close();
  };
  // Single Source of Truth: abgeschlossenes Live-Training in DB[heute].sessions spiegeln,
  // damit Insights/Wochenplan/Streaks/Heute es zählen. Marker für spätere Import-Dedup (F3).
  function recordLiveToActivity(d, distKm) {
    if (!d || !d.completed) return;
    try {
      if (typeof entry !== 'function' || typeof todayStr !== 'function') return;
      /* R1.1: kanonisches Mapping statt Whitelist-Kollaps — die Sportidentität
         (sportId) bleibt durch Tagesprojektion/Verlauf/Load erhalten. */
      const AC = O.activityConfig;
      const map = (AC && typeof AC.legacySessionKey === 'function') ? AC.legacySessionKey(d.sport) : null;
      const type = map ? map.key : (String(d.sport || '').trim() || 'Aktivität');
      const e = entry(todayStr()); e.sessions = e.sessions || {};
      const existing = e.sessions[type] || {};
      const merged = Object.assign({}, existing, {
        dur: d.durationMin != null ? d.durationMin : existing.dur,
        rpe: d.sessionRpe != null ? d.sessionRpe : existing.rpe,
        source: 'live', sportId: (map && map.sportId) || existing.sportId || null,
        workoutSessionId: d.sessionId || existing.workoutSessionId || null,
        clientSessionId: d.clientSessionId || existing.clientSessionId || null
      });
      if (distKm != null && distKm > 0) merged.dist = (type === 'Schwimmen') ? Math.round(distKm) : distKm; // Schwimmen in Metern
      e.sessions[type] = merged; e.sessions._ts = Date.now();
      // savePost() löscht Session-Keys, die nicht in activeTypes sind — neuen Key schützen.
      try { if (typeof activeTypes !== 'undefined' && activeTypes && activeTypes.add) activeTypes.add(type); } catch (_) {}
      if (typeof save === 'function') save();
    } catch (e) { try { console.error('[ssot record]', e); } catch (_) {} }
  }
  /* v8-445: Der Tagesblock spiegelt ein Workout mit seiner Dauer (dur, Minuten). Nach einer
     manuellen Korrektur (oder ihrer Ruecknahme) wird der Spiegel auf den WIRKSAMEN Wert der
     Aktivitaet gebracht — sonst zeigen Bereiche, die den Tagesblock lesen, weiter den alten.
     Ohne Argument: alle korrigierten Workouts nachziehen (nach einem Abgleich). */
  O.workoutUI.syncDurationMirror = function (activity) {
    let changed = 0;
    try {
      if (typeof DB === 'undefined' || !DB) return 0;
      const E = O.activityEffective, AS = O.activityStore;
      if (!E) return 0;
      const acts = activity ? [activity] : ((AS && AS.listActivities) ? AS.listActivities({ includeLinked: true }).filter(function (a) { return E.isCorrected(a, 'duration'); }) : []);
      if (!acts.length) return 0;
      const want = {};
      acts.forEach(function (a) {
        if (!a || a.durationSeconds == null) return;
        const min = Math.round(a.durationSeconds / 60);
        [a.workoutSessionId, a.sourceRecordId, a.clientRecordId, a.id].forEach(function (k) { if (k) want[String(k)] = min; });
      });
      Object.keys(DB).forEach(function (day) {
        const e = DB[day]; if (!e || !e.sessions) return;
        Object.keys(e.sessions).forEach(function (t) {
          if (t === '_ts') return;
          const ses = e.sessions[t]; if (!ses || typeof ses !== 'object') return;
          const refs = [ses.workoutSessionId, ses.clientSessionId, ses.canonicalActivityId];
          for (let i = 0; i < refs.length; i++) {
            const r = refs[i];
            if (r && Object.prototype.hasOwnProperty.call(want, String(r))) {
              if (ses.dur !== want[String(r)]) { e.sessions[t] = Object.assign({}, ses, { dur: want[String(r)] }); e.sessions._ts = Date.now(); changed++; }
              return;
            }
          }
        });
      });
      if (changed && typeof save === 'function') save();
    } catch (e) { try { console.error('[duration mirror]', e); } catch (_) {} }
    return changed;
  };
  try { if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('orvia:activities-pulled', function () { O.workoutUI.syncDurationMirror(); }); } catch (_) {}
  O.workoutUI.resume = function () { WS().resumeWorkout(); renderOverlay(); };

  // Optionen-Sheet (ersetzt Zahlen-Prompt). Destruktive Aktionen mit zweiter Bestätigung.
  O.workoutUI.menu = function () {
    const paused = WS().isPaused();
    openSheet('<h3 class="wo-sheet-t">Trainings-Optionen</h3>' +
      '<button class="wo-sheet-btn" onclick="ORVIA.workoutUI._optPause()">' + (paused ? '' + T('wo.opt.resume') + '' : '' + T('wo.opt.pause') + '') + '</button>' +
      '<button class="wo-sheet-btn" onclick="ORVIA.workoutUI._optAbort()">' + T('wo.abort.confirm') + ' (im Verlauf behalten)</button>' +
      '<button class="wo-sheet-btn danger" onclick="ORVIA.workoutUI._optDelete()">' + T('wo.opt.discardDelete') + '</button>' +
      '<button class="wo-sheet-btn ghost" onclick="ORVIA.workoutUI.closeSheet()">' + T('common.close') + '</button>');
  };
  O.workoutUI._optPause = function () { const paused = WS().isPaused(); if (paused) { WS().resumeWorkout(); toastIt('Fortgesetzt'); } else { WS().pauseWorkout(); toastIt('Pausiert – Dauer steht still'); } closeSheet(); renderOverlay(); };
  O.workoutUI._optAbort = async function () {
    const okc = await confirmSheet('' + T('wo.abort.q') + '', '' + T('wo.abort.body') + '', '' + T('wo.abort.confirm') + '', '' + T('wo.abort.cancel') + '', true);
    if (!okc) return;
    const r = await WS().cancelWorkout('aborted', 'abgebrochen');
    if (!r.success) { try { console.error('[abort]', r.error); } catch (e) {} toastIt('Workout konnte nicht beendet werden. Fehlercode: ' + ((r.error && r.error.code) || 'unbekannt')); return; }
    toastIt('Workout abgebrochen'); O.workoutUI.close();
  };
  O.workoutUI._optDelete = async function () {
    const okc = await confirmSheet('' + T('wo.discard.q') + '', '' + T('wo.discard.body') + '', '' + T('wo.hub.discard') + '', '' + T('wo.abort.cancel') + '', true);
    if (!okc) return;
    const r = await WS().cancelWorkout('delete');
    if (!r.success) { try { console.error('[delete]', r.error); } catch (e) {} toastIt('Workout konnte nicht beendet werden. Fehlercode: ' + ((r.error && r.error.code) || 'unbekannt')); return; }
    toastIt('' + T('wo.det.deleted') + ''); O.workoutUI.close();
  };

  // ---- Übungsauswahl (Redesign: Safe-Area, Sticky-Header, Filter, deutsche Labels) ----
  const TD = function () { return O.trainingDomain || null; };
  function movePattern(e) { return e.movementPattern || e.movement_pattern || null; }
  function moveLabel(e) { const td = TD(); const k = movePattern(e); return td && td.labelMovement ? td.labelMovement(k) : (k || ''); }
  function groupOf(e) { const td = TD(); return td && td.groupOfMovement ? td.groupOfMovement(movePattern(e)) : null; }

  O.workoutUI.pickExercise = async function (cb) {
    const ov = document.getElementById('workoutPicker'); if (!ov) return;
    ov.classList.remove('hide');
    const groups = (TD() && TD().MUSCLE_GROUPS_DE) || [];
    const chips = '<button class="wo-fchip on" data-g="" onclick="ORVIA.workoutUI._setFilter(this,\'\')">Alle</button>' +
      groups.map(g => '<button class="wo-fchip" data-g="' + g.key + '" onclick="ORVIA.workoutUI._setFilter(this,\'' + g.key + '\')">' + esc(g.label) + '</button>').join('');
    ov.innerHTML =
      '<div class="wo-pick">' +
      '<div class="wo-pick-head"><button class="wo-pick-back" aria-label="' + T('common.back') + '" onclick="ORVIA.workoutUI.closePicker()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>' +
      '<div class="wo-pick-title">' + T('wo.pick.title') + '</div></div>' +
      '<div class="wo-pick-search"><input id="woSearch" inputmode="search" autocomplete="off" placeholder="' + T('wo.pick.searchPh') + '" aria-label="' + T('wo.pick.search') + '" oninput="ORVIA.workoutUI._filter()"></div>' +
      '<div class="wo-fchips">' + chips + '</div>' +
      '<div id="woPickList" class="wo-pick-list" role="list"></div></div>';
    O.workoutUI._cb = cb || null; O.workoutUI._group = '';
    const r = O.repos && O.repos.exercise ? await O.repos.exercise.list() : { success: false };
    O.workoutUI._all = (r.success ? r.data : []) || [];
    O.workoutUI._filter();
    const si = document.getElementById('woSearch'); if (si) { try { si.focus(); } catch (e) {} }
  };
  O.workoutUI._setFilter = function (btn, g) {
    O.workoutUI._group = g || '';
    try { document.querySelectorAll('#workoutPicker .wo-fchip').forEach(b => b.classList.toggle('on', b === btn)); } catch (e) {}
    O.workoutUI._filter();
  };
  function recentExercises() { try { return JSON.parse(localStorage.getItem('orvia_recent_ex_' + ((O.user && O.user.id) || 'x')) || '[]'); } catch (e) { return []; } }
  function pushRecentExercise(id) { try { const k = 'orvia_recent_ex_' + ((O.user && O.user.id) || 'x'); let a = recentExercises().filter(x => x !== id); a.unshift(id); a = a.slice(0, 12); localStorage.setItem(k, JSON.stringify(a)); } catch (e) {} }
  function matchesQuery(e, q) {
    if (!q) return true;
    if ((e.name || '').toLowerCase().indexOf(q) >= 0) return true;
    const al = e.aliases || []; for (let i = 0; i < al.length; i++) { if (String(al[i]).toLowerCase().indexOf(q) >= 0) return true; }
    return false;
  }
  O.workoutUI._filter = function () {
    const q = (document.getElementById('woSearch') && document.getElementById('woSearch').value || '').toLowerCase().trim();
    const g = O.workoutUI._group || '';
    let list = (O.workoutUI._all || []).filter(e => matchesQuery(e, q) && (!g || groupOf(e) === g));
    // Zuletzt verwendete zuerst, dann alphabetisch (kein stilles Abschneiden der Trefferliste).
    const recent = recentExercises();
    list.sort((a, b) => {
      const ra = recent.indexOf(a.id), rb = recent.indexOf(b.id);
      if (ra !== rb) { if (ra < 0) return 1; if (rb < 0) return -1; return ra - rb; }
      return (a.name || '').localeCompare(b.name || '', 'de');
    });
    const el = document.getElementById('woPickList'); if (!el) return;
    const CAP = 200; const shown = list.slice(0, CAP);
    const head = '<div class="wo-pick-count">' + T('wo.pick.count', { count: list.length }) + '</div>';
    /* S2b-1: ohne Suchbegriff nach Basisbewegung gruppieren (0047: baseSlug). Eine Zeile je
       Basisbewegung, Varianten ausklappbar; genau eine Variante ⇒ direkt waehlbar. „Zuletzt" oben. */
    const td = TD();
    /* S2b-2: Eigene Uebung anlegen (immer erreichbar) + Stift an eigenen Uebungen */
    const newRow = '<button class="wo-pickitem wo-newex" role="listitem" onclick="ORVIA.workoutUI.newCustomExercise()"><span class="wo-pi-txt"><span class="wo-pi-main">+ ' + T('cx.titel') + '</span><span class="wo-pi-meta">' + T('cx.picker_sub') + '</span></span></button>';
    const own = e => (e.isSystem === false ? '<button type="button" class="wo-pi-edit" aria-label="' + T('cx.titel_bearbeiten') + '" onclick="ORVIA.workoutUI.editCustomExercise(\'' + e.id + '\')">✎</button>' : '');
    const wrap = (e, inner) => (e.isSystem === false ? '<div class="wo-pickrow">' + inner + own(e) + '</div>' : inner);
    if (!q && shown.length && shown.some(e => e.baseSlug)) {
      const byBase = {}, order = [];
      shown.forEach(e => { const k = e.baseSlug || ('_' + e.id); if (!byBase[k]) { byBase[k] = []; order.push(k); } byBase[k].push(e); });
      order.sort((a, b) => { const la = a[0] === '_' ? byBase[a][0].name : (td && td.labelBase ? td.labelBase(a) : a), lb = b[0] === '_' ? byBase[b][0].name : (td && td.labelBase ? td.labelBase(b) : b); return String(la).localeCompare(String(lb), 'de'); });
      const openBase = O.workoutUI._openBase || '';
      const item = e => { const vl = td && td.labelVariant ? td.labelVariant(e.variant) : ''; const meta = [vl || moveLabel(e)].filter(Boolean).join(' · ') + (e.isSystem === false ? ' · eigen' : '');
        return wrap(e, '<button class="wo-pickitem wo-variant" role="listitem" onclick="ORVIA.workoutUI.choose(\'' + e.id + '\')"><span class="wo-pi-txt"><span class="wo-pi-main">' + esc(e.name) + '</span><span class="wo-pi-meta">' + esc(meta) + '</span></span></button>'); };
      const recentRows = recent.map(id => shown.find(e => e.id === id)).filter(Boolean).slice(0, 6);
      let html = head + newRow;
      if (recentRows.length) html += '<div class="wo-pick-sect">' + T('wo.pick.recent') + '</div>' + recentRows.map(item).join('');
      html += '<div class="wo-pick-sect">' + T('wo.pick.bases', { n: order.length }) + '</div>';
      html += order.map(k => {
        const vs = byBase[k].slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'));
        if (vs.length === 1) return item(vs[0]);
        const label = k[0] === '_' ? vs[0].name : (td && td.labelBase ? td.labelBase(k) : k);
        const open = openBase === k;
        return '<button class="wo-pickitem wo-base' + (open ? ' on' : '') + '" role="listitem" aria-expanded="' + open + '" onclick="ORVIA.workoutUI._toggleBase(\'' + esc(k) + '\')"><span class="wo-pi-txt"><span class="wo-pi-main">' + esc(label) + '</span><span class="wo-pi-meta">' + esc(T('wo.pick.variants', { count: vs.length, n: vs.length })) + '</span></span><span class="wo-pi-chev">' + (open ? '▾' : '▸') + '</span></button>' + (open ? '<div class="wo-variants">' + vs.map(item).join('') + '</div>' : '');
      }).join('');
      el.innerHTML = html; return;
    }
    el.innerHTML = shown.length ? head + newRow + shown.map(e => {
      const recentTag = recent.indexOf(e.id) >= 0 ? ' · zuletzt' : '';
      const vl = td && td.labelVariant ? td.labelVariant(e.variant) : '';
      const meta = [moveLabel(e), vl].filter(Boolean).join(' · ') + (e.isSystem === false ? ' · eigen' : '') + recentTag;
      return wrap(e, '<button class="wo-pickitem" role="listitem" onclick="ORVIA.workoutUI.choose(\'' + e.id + '\')"><span class="wo-pi-txt"><span class="wo-pi-main">' + esc(e.name) + '</span><span class="wo-pi-meta">' + esc(meta) + '</span></span><span class="pchev">›</span></button>');
    }).join('') + (list.length > CAP ? '<p class="muted" style="padding:12px 2px">' + T('wo.pick.narrow') + '</p>' : '') : newRow + '<p class="muted" style="padding:16px">' + T('wo.pick.none') + '</p>';
  };
  O.workoutUI._toggleBase = function (k) { O.workoutUI._openBase = (O.workoutUI._openBase === k) ? '' : k; O.workoutUI._filter(); };
  O.workoutUI.choose = async function (exId) {
    const ex = (O.workoutUI._all || []).find(e => e.id === exId) || null;
    pushRecentExercise(exId);
    O.workoutUI.closePicker();
    if (O.workoutUI._cb) { const cb = O.workoutUI._cb; O.workoutUI._cb = null; cb(exId); return; }
    const r = await WS().addExercise(exId, { plannedSets: 3, exercise: ex, restSeconds: 90 });
    if (!r.success) { try { console.error('[addExercise]', r.error); } catch (e) {} toastIt(humanErr(r.error) + ' (Code: ' + ((r.error && r.error.code) || 'unbekannt') + ')'); return; }
    renderOverlay();
  };
  O.workoutUI.closePicker = function () { const ov = document.getElementById('workoutPicker'); if (ov) ov.classList.add('hide'); };
  // ESC schließt Picker (Desktop/Tastatur).
  try { document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { const ov = document.getElementById('workoutPicker'); if (ov && !ov.classList.contains('hide')) O.workoutUI.closePicker(); } }); } catch (e) {}
})();
