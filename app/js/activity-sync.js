/* ============================================================
   ORVIA · activity-sync — Outbox-Flush lokaler Aktivitäten → Supabase (Inkrement 2B, AKTIV).
   Idempotent: Workout-Activities via RPC orvia_upsert_activity_from_session (nur mit echter
   Server-Session-uuid); manuelle Activities via activityRepository.upsertManual. Erfolgreiche
   werden lokal via activityStore.markSynced auf Server-Identität gehoben. Offline = No-Op.
   activity_identity_conflict bleibt FEHLER (kein synced). Single-Flight gegen parallele Flushes.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  function online() { try { return navigator.onLine; } catch (e) { return true; } }

  var _flushing = false;     // Single-Flight-Mutex
  var _rerun = false;        // falls während eines Flushes ein weiterer angefordert wird
  /* v8-423: Rueckzug je Datensatz nach Fehlschlag (1 → 2 → 4 … max. 30 Minuten). Ein
     dauerhaft abgelehnter Datensatz (z. B. Identitaetskonflikt) darf nicht bei jedem
     Flush erneut gegen den Server laufen — Gians Konsole 2.10.: Hunderte 400er. */
  var _backoff = {};         // clientRecordId -> { n, until }
  /* v8-424: Schluessel in activities.metrics, die der CLIENT fuehrt (alles andere gehoert
     der Quelle — Worker bzw. aufzeichnendes Geraet — und wird nie von hier ueberschrieben). */
  var OWNED_METRIC_KEYS = ['plannedSessionId', 'planLinkCorrection', 'durationCorrection', 'corrections'];   /* v8-445: + corrections (Quelle / manuell / wirksam) */
  var ADDITIVE_METRIC_KEYS = ['corrections'];   /* nie implizit loeschen — siehe activityRepository.updateFields */
  function _isConflict(r) { return !!(r && r.error && /identity_conflict/.test(String(r.error.code) + String(r.error.message))); }
  function _sourceSeconds(a) {
    var E = O.activityEffective;
    if (!E || !a || !a.metrics || !(a.metrics.corrections || a.metrics.durationCorrection)) return null;
    var r = E.resolveMetric(a, 'duration');
    return r.sourceValue != null ? r.sourceValue : null;
  }
  function _ownedPatch(a) {
    var p = { metrics: a.metrics || {} };
    /* v8-445: Die Serverspalte ist der QUELLWERT, die Korrektur steht in metrics. Bis v8-444
       schrieb dieser Weg den korrigierten Wert in die Spalte, der Workout-Weg (RPC) rechnete
       sie aus den Zeitstempeln zurueck — zwei Bedeutungen fuer eine Spalte. Jetzt eine: Quelle. */
    var sv = _sourceSeconds(a);
    if (sv != null) p.duration_seconds = sv;
    return p;
  }
  var _isUuid = function (v) { return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v); };
  function _blocked(crid, now) { var b = crid && _backoff[crid]; return !!(b && b.until > now); }
  function _noteFail(crid, now) { if (!crid) return; var b = _backoff[crid] || { n: 0, until: 0 }; b.n += 1; b.until = now + Math.min(60000 * Math.pow(2, b.n - 1), 30 * 60000); _backoff[crid] = b; }
  function _noteOk(crid) { if (crid) delete _backoff[crid]; }

  async function flushPendingActivities() {
    var store = O.activityStore, repo = O.repos && O.repos.activity;
    if (!store || !repo) return { ok: false, error: 'unavailable', pushed: 0 };
    if (!online()) return { ok: false, error: 'offline', pushed: 0, remaining: store.pendingActivities().length };
    if (_flushing) { _rerun = true; return { ok: true, busy: true, pushed: 0 }; }   // kein paralleler Flush
    _flushing = true;
    var pushed = 0, failed = 0, skipped = 0, conflicts = 0, deleted = 0;
    try {
      // 0) Zuerst Löschungen (Tombstones) synchronisieren, damit nichts erneut hochgepusht wird.
      var dels = store.pendingDeletes();
      for (var d = 0; d < dels.length; d++) {
        var t = dels[d];
        try {
          var dr;
          if (t.kind === 'workout' && t.workoutSessionId) dr = await repo.deleteWorkout(t.workoutSessionId);
          else if (t.serverId) dr = await repo.deleteActivity(t.serverId);
          else { store.removeTombstone(t.clientRecordId); continue; }   // nur lokal → nichts am Server
          if (dr && dr.success) { store.removeTombstone(t.clientRecordId); deleted++; }
          else failed++;
        } catch (e) { failed++; }
      }
      var pending = store.pendingActivities();
      var nowMs = Date.now(), deferred = 0;
      for (var i = 0; i < pending.length; i++) {
        var a = pending[i];
        if (_blocked(a.clientRecordId, nowMs)) { deferred++; continue; }
        try {
          var r;
          if (a.source === 'orvia_workout') {
            if (!a.workoutSessionId) { skipped++; continue; }       // nur echte Server-Session-uuid pushen
            r = await repo.upsertFromSession(a.workoutSessionId, a.summary || {}, a.metrics || {}, a.clientRecordId || null);
            if (r && r.success && a.sportId === 'gym') _autolinkSoon();   // v8-462: Uhr-Aufzeichnung ggf. nachtraeglich koppeln
            /* v8-423/424: Workout eines ANDEREN Geraets (fremde client_record_id ⇒
               activity_identity_conflict). Jenes Geraet bleibt Quelle fuer Inhalt und
               Summary; von hier werden nur die lokal gefuehrten Zuordnungsfelder
               nachgetragen — ueber die Server-id, gemerged in den Serverstand. */
            if (!(r && r.success) && _isConflict(r) && _isUuid(a.id) && repo.updateFields) {
              r = await repo.updateFields(a.id, _ownedPatch(a), { metricsMerge: { ownedKeys: OWNED_METRIC_KEYS, additiveKeys: ADDITIVE_METRIC_KEYS, localWins: false } });
            }
          } else if (a.source === 'manual' || a.source === 'import') {
            r = await repo.upsertManual(serverRowFromLocal(a));
          } else if (_isUuid(a.id) && repo.updateFields) {
            /* Server-Quelle (Garmin-Worker u. a.): nie neu anlegen, nie metrics ersetzen —
               nur die lokal gefuehrten Felder in den aktuellen Serverstand mergen. */
            r = await repo.updateFields(a.id, _ownedPatch(a), { metricsMerge: { ownedKeys: OWNED_METRIC_KEYS, additiveKeys: ADDITIVE_METRIC_KEYS, localWins: false } });
          } else { skipped++; continue; }                            // legacy_local wird NICHT gepusht
          if (r && r.success) { store.markSynced(a.clientRecordId, r.data && r.data.id); _noteOk(a.clientRecordId); pushed++; }
          else { failed++; _noteFail(a.clientRecordId, nowMs); if (_isConflict(r)) conflicts++; }
        } catch (e) { failed++; _noteFail(a.clientRecordId, nowMs); }
      }
    } finally { _flushing = false; }
    var res = { ok: failed === 0, pushed: pushed, deleted: deleted, failed: failed, skipped: skipped, deferred: deferred, conflicts: conflicts, remaining: store.pendingActivities().length, remainingDeletes: store.pendingDeletes().length };
    /* v8-423: Nachlauf GENAU EINMAL. Vorher wurde flushPendingActivities() hier zweimal
       aufgerufen (einmal fuer die .then-Pruefung, einmal real) — der zweite Aufruf traf
       auf den laufenden ersten, setzte _rerun erneut, und der Flush lief endlos, solange
       ein Datensatz pending blieb. */
    if (_rerun && online()) { _rerun = false; return flushPendingActivities(); }   // Fehlschlaege sind jetzt im Rueckzug ⇒ endet
    _rerun = false;
    return res;
  }

  // Lokale manuelle Activity → Server-Row (RLS-geschützter Upsert; user_id setzt repoBase via stampUser).
  function serverRowFromLocal(a) {
    return {
      client_record_id: a.clientRecordId, sport_id: a.sportId, source: a.source || 'manual',
      source_record_id: a.sourceRecordId, started_at: a.startedAt, ended_at: a.endedAt,
      duration_seconds: (_sourceSeconds(a) != null ? _sourceSeconds(a) : a.durationSeconds), status: a.status || 'completed',   /* v8-445: Spalte = Quellwert */
      summary: a.summary || {}, metrics: a.metrics || {}
    };
  }

  /* Ziel-SSOT/Analytics (2026-07-18): PULL-Pfad — Server-Aktivitäten (Garmin-
     Worker, andere Geräte) in den lokalen Store holen. Vorher war dieses Modul
     reine Outbox: synchronisierte Läufe erreichten den Client nie und fehlten
     in Prognose (buildGoal/runsWindow) und Insights. Single-Flight + 5-Minuten-
     Throttle; nach neuen Datensätzen Goal-Cache invalidieren + Event. */
  var _pulling = false, _pulledAt = 0;
  async function pullServerActivities(opts) {
    opts = opts || {};
    var store = O.activityStore, repo = O.repos && O.repos.activity;
    if (!store || !store.mergeServerActivities || !repo || !repo.list) return { ok: false, error: 'unavailable' };
    if (!online() || !(O.user && O.user.id)) return { ok: false, error: 'offline_or_no_user' };
    if (_pulling) return { ok: true, busy: true };
    if (!opts.force && Date.now() - _pulledAt < 5 * 60 * 1000) return { ok: true, throttled: true };
    _pulling = true;
    try {
      var r = await repo.list({ limit: opts.limit || 200 });
      if (!r || !r.success) return { ok: false, error: (r && r.error && r.error.code) || 'list_failed' };
      var res = store.mergeServerActivities(r.data || []);
      try { if (O.trainingTools) O.trainingTools.take(r.data || []); } catch (e) { console.warn('[ORVIA] Garmin-Saetze', e); }   /* v8-482: Saetze liegen schon in der Antwort */
      _pulledAt = Date.now();
      if (res.merged || res.updated) {
        try { if (typeof window !== 'undefined' && window.orviaGoalCacheInvalidate) window.orviaGoalCacheInvalidate(); } catch (e) {}
        try { if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('orvia:activities-pulled', { detail: res })); } catch (e) {}
      }
      return { ok: true, merged: res.merged, updated: res.updated, skipped: res.skipped };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    } finally { _pulling = false; }
  }

  /* v8-462 (0054): Kraft-Kopplung nachholen. Der Garmin-Worker koppelt nur beim Import der
     Uhr-Aufzeichnung; lag sie VOR dem Workout in der Cloud, blieben beide getrennt. Nach jedem
     hochgeladenen Kraft-Workout (entprellt) fragt die App den Server, der nach der Regel aus 0048
     koppelt (≤ 20 min Startabstand, Ueberlappung) und vom Nutzer geloeste Paare in Ruhe laesst.
     Wurde gekoppelt, wird die Liste frisch geholt. Fehler (z. B. 0054 fehlt) sind folgenlos. */
  var _autolinkTimer = null;
  function _autolinkSoon() {
    if (_autolinkTimer) return;
    try {
      _autolinkTimer = setTimeout(async function () {
        _autolinkTimer = null;
        var repo = O.repos && O.repos.activity;
        if (!repo || !repo.autolinkRecent || !online()) return;
        try {
          var r = await repo.autolinkRecent(48);
          if (r && r.success && Array.isArray(r.data) && r.data.length) await pullServerActivities({ force: true });
        } catch (e) {}
      }, 1500);
    } catch (e) { _autolinkTimer = null; }
  }

  // Auto-Trigger: online-Event + verzögerter Start-Flush (nach Auth), wenn ein Nutzer vorhanden ist.
  function _autoFlush() { try { if (O.user && O.user.id) { flushPendingActivities(); pullServerActivities(); } } catch (e) {} }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', _autoFlush);
    window.addEventListener('orvia:auth-ready', _autoFlush);   // falls Auth ein solches Event feuert
    try { setTimeout(_autoFlush, 1500); } catch (e) {}          // App-Start nach Auth-Init (defensiv)
  }

  O.activitySync = { flushPendingActivities: flushPendingActivities, pullServerActivities: pullServerActivities, _autoFlush: _autoFlush, _autolinkSoon: _autolinkSoon, _backoffReset: function () { _backoff = {}; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = O.activitySync;
})(typeof globalThis !== 'undefined' ? globalThis : this);
