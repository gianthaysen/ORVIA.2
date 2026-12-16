/* ============================================================
   ORVIA · feature-flags — serverseitiger Schaltkanal (Phase 8.4)

   WOFÜR: Das Canary-Gate verlangt, dass die Engine SERVERSEITIG abschaltbar ist.
   Ein Flag im localStorage erfüllt das nicht — es ließe sich aus der Ferne weder
   prüfen noch zurücknehmen. Dieses Modul liest die Schaltung aus Supabase
   (Migration 0031, Tabelle user_feature_flags).

   HÄRTESTE REGEL — FAIL-CLOSED: Der Standard ist AUS. Aktiviert wird NUR bei einer
   ausdrücklich gelesenen Zeile mit enabled === true. Jeder andere Ausgang — kein
   Nutzer, kein Netz, Tabelle fehlt, Abfrage schlägt fehl, Antwort unlesbar — führt
   zu AUS. Ein Fehler darf niemals ein Feature einschalten.

   WARUM DER CLIENT NICHT SCHREIBEN DARF: Die Tabelle hat bewusst keine
   Schreib-Policy für `authenticated`. Könnte der Client selbst aktivieren, wäre die
   serverseitige Kontrolle wertlos. Dieses Modul bietet deshalb KEINE set-Funktion.

   CACHE: Der gelesene Zustand gilt für die Sitzung (TTL 5 min). Das ist bewusst:
   ein Flag, das mitten in einer Nutzung umspringt, würde die Oberfläche in einen
   halb umgeschalteten Zustand bringen. Ein Abschalten greift damit spätestens beim
   nächsten Start oder nach der TTL — nie später.

   Kein DOM. Ohne Supabase-Client ist alles AUS.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;

  var VERSION = 'feature-flags@6';   // v8-463: STANDARD_ON behaelt die letzte Serverantwort, Erneuerung vor Ablauf
  var TABLE = 'user_feature_flags';
  var TTL_MS = 5 * 60 * 1000;

  /* Bekannte Flags — identisch zum CHECK-Constraint in Migration 0031. Ein hier
     unbekannter Name wird NICHT abgefragt, sondern gilt sofort als aus; sonst
     wäre ein Tippfehler nicht von „bewusst nicht aktiviert" zu unterscheiden. */
  var KNOWN = ['engine_v2_plan', 'engine_v2_readiness', 'canary_diagnostics',
    /* v8-293: Schalter der Beobachtungs-Sammlung — faellt erst nach gruenem
       Live-Test (0034 erweitert den CHECK-Constraint identisch). */
    'prediction_observer',
    /* B-01 (0039): Planung liest das kanonische Hauptziel statt goalOf()-Legacy.
       Quelle tauschen, Form behalten — siehe ui.js goalOf(). */
    'goal_plan_input',
    /* B-09 (0040): Krankheit/Verletzung/verpasste Kernreize im gelesenen Plan. */
    'absence_replanner',
    /* v8-448A (0051): Athlete Performance Ledger. Standard AUS (keine Zeile = aus); die Module
       sind noch nicht ausgeliefert — das Flag allein schaltet nichts ein. */
    'performance_ledger'];

  /* v8-463 · STANDARD-AN-SCHALTER. Befund 16.12.2026: isEnabled() meldete nach TTL_MS „aus",
     nachgeladen wurde aber nur beim Start. Nach fuenf Minuten verschwanden damit im Wochenplan
     die Anpassung bei Krankheit/Verletzung und das Hauptziel — ein kranker Nutzer sah wieder
     Kraft und Long Run. Fuer Canary-Schalter (Engine v2 …) ist „unbestaetigt = aus" die sichere
     Richtung. Fuer diese beiden ist es die UNSICHERE: sie sind per Migration 0042/0046 der
     Normalbetrieb, aus heisst „Schutz weg". Deshalb gilt hier die LETZTE AUSDRUECKLICHE
     Serverantwort desselben Nutzers — ueber Ablauf, Funkloch, Abfragefehler und Neustart
     hinweg. Ausgeschaltet wird nur durch eine Serverantwort (auch: Zeile fehlt) oder den
     Notschalter. Ohne je gelesene Antwort bleibt auch hier alles aus. */
  var STANDARD_ON = ['goal_plan_input', 'absence_replanner'];
  var REFRESH_MS = 4 * 60 * 1000;   /* kuerzer als TTL_MS: ein gelesener Wert laeuft in der offenen App nicht ab */
  var LS_PREFIX = 'orvia_flags_confirmed_';
  var _confirmed = { uid: null, flags: {} };

  function _loadConfirmed(uid) {
    if (!uid) return {};
    if (_confirmed.uid === uid) return _confirmed.flags;
    var f = {};
    try { var o = JSON.parse(localStorage.getItem(LS_PREFIX + uid) || 'null'); STANDARD_ON.forEach(function (k) { if (o && o[k] === true) f[k] = true; }); } catch (e) { /* kein Speicher ⇒ nichts bestaetigt */ }
    _confirmed = { uid: uid, flags: f };
    return f;
  }
  function _storeConfirmed(uid, flags) {
    _confirmed = { uid: uid, flags: flags };
    try { if (uid) localStorage.setItem(LS_PREFIX + uid, JSON.stringify(flags)); } catch (e) { /* gilt dann nur fuer diese Sitzung */ }
  }

  /* state: flag -> { enabled, at, source, reason, cohort } */
  var _state = {};
  var _inflight = null;

  function _now() {
    try { if (O.clock && typeof O.clock.now === 'function') return O.clock.now(); } catch (e) {}
    return Date.now();
  }
  function _uid() { try { return (O.user && O.user.id) || null; } catch (e) { return null; } }

  function _standardOn(flag) {
    var s = _state[flag];
    if (s && s.source === 'kill_switch') return false;
    if (s && s.source === 'test') return s.enabled === true;
    if (s && (s.source === 'server' || s.source === 'server_no_row') && s.uid === _uid()) return s.enabled === true;
    return _loadConfirmed(_uid())[flag] === true;
  }

  /* Synchroner Lesezugriff — das ist der Weg, den die Oberfläche nimmt.
     Liefert IMMER einen Wert; ohne belastbare Information ist er false. */
  function isEnabled(flag) {
    if (KNOWN.indexOf(flag) < 0) return false;
    if (STANDARD_ON.indexOf(flag) >= 0) return _standardOn(flag);
    var s = _state[flag];
    if (!s) return false;
    if (s.enabled !== true) return false;
    /* Abgelaufener Eintrag zählt nicht mehr als Beleg. */
    if (_now() - s.at > TTL_MS) return false;
    return true;
  }

  /* Ausführliche Auskunft für Diagnose und Gate-Auswertung. */
  function describe(flag) {
    var s = _state[flag] || null;
    return {
      flag: flag,
      known: KNOWN.indexOf(flag) >= 0,
      enabled: isEnabled(flag),
      source: s ? s.source : 'never_loaded',
      reason: s ? (s.reason || null) : null,
      cohort: s ? (s.cohort || null) : null,
      ageMs: s ? (_now() - s.at) : null,
      stale: s ? (_now() - s.at > TTL_MS) : true,
      version: VERSION
    };
  }
  function snapshot() {
    var out = {};
    KNOWN.forEach(function (f) { out[f] = describe(f); });
    return out;
  }

  /* Alle bekannten Flags EINMAL laden. Mehrfachaufrufe teilen sich die laufende
     Abfrage (kein Anfragensturm beim Start). */
  function refresh(opts) {
    opts = opts || {};
    if (_inflight && !opts.force) return _inflight;
    var uid = _uid();
    var sb = O.sb || null;
    /* Ohne Nutzer oder ohne Client: sicherer Zustand, ohne Netzaufruf. */
    if (!uid || !sb || typeof sb.from !== 'function') {
      KNOWN.forEach(function (f) { _state[f] = { enabled: false, at: _now(), source: 'no_client_or_user' }; });
      return Promise.resolve({ ok: false, reason: 'no_client_or_user', flags: snapshot() });
    }
    var online = true; try { online = navigator.onLine !== false; } catch (e) {}
    if (!online) {
      /* Offline NICHT den letzten bekannten Zustand verlängern: sonst bliebe ein
         serverseitig abgeschaltetes Feature lokal weiter an. */
      KNOWN.forEach(function (f) { _state[f] = { enabled: false, at: _now(), source: 'offline' }; });
      return Promise.resolve({ ok: false, reason: 'offline', flags: snapshot() });
    }
    _inflight = Promise.resolve()
      .then(function () { return sb.from(TABLE).select('flag,enabled,reason,cohort').eq('user_id', uid); })
      .then(function (res) {
        var rows = (res && res.data) || null;
        if (res && res.error) throw res.error;
        var byFlag = {};
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          if (!r || KNOWN.indexOf(r.flag) < 0) return;
          byFlag[r.flag] = r;
        });
        KNOWN.forEach(function (f) {
          var r = byFlag[f];
          _state[f] = {
            /* Nur ein ausdrückliches true zählt. Fehlende Zeile ⇒ aus. */
            enabled: !!(r && r.enabled === true),
            uid: uid,
            at: _now(),
            source: r ? 'server' : 'server_no_row',
            reason: r ? r.reason : null,
            cohort: r ? r.cohort : null
          };
        });
        var conf = {}; STANDARD_ON.forEach(function (f) { if (_state[f].enabled) conf[f] = true; });
        _storeConfirmed(uid, conf);
        return { ok: true, reason: null, flags: snapshot() };
      })
      .catch(function (e) {
        /* Fehler ⇒ AUS. Auch wenn vorher etwas an war: ein nicht bestätigter
           Zustand ist kein Beleg. */
        KNOWN.forEach(function (f) { _state[f] = { enabled: false, at: _now(), source: 'error' }; });
        return { ok: false, reason: 'query_failed', detail: String((e && e.message) || e), flags: snapshot() };
      })
      .then(function (r) { _inflight = null; return r; });
    return _inflight;
  }

  /* Sofortiges Abschalten ohne Serverabfrage — für Notfall/Rollback aus der Konsole.
     Es gibt bewusst KEIN Gegenstück zum Einschalten. */
  function killSwitch() {
    KNOWN.forEach(function (f) { _state[f] = { enabled: false, at: _now(), source: 'kill_switch' }; });
    _storeConfirmed(_uid(), {});
    return snapshot();
  }

  /* Beim Start und nach der Anmeldung einmal laden. Fehler bleiben folgenlos,
     weil der sichere Zustand ohnehin AUS ist. */
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('orvia:auth-ready', function () { try { refresh({ force: true }); } catch (e) {} });
    try { setTimeout(function () { try { refresh(); } catch (e) {} }, 1800); } catch (e) {}
    /* v8-463: gelesene Werte VOR Ablauf erneuern — in der offenen App alle vier Minuten, beim
       Zurueckkehren und bei neuem Netz sofort, wenn der Stand alt ist. Der Notschalter bleibt
       bis zum Neustart gezogen. */
    var _renew = function () {
      try {
        if (!_uid() || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
        var s = _state[KNOWN[0]];
        if (s && (s.source === 'kill_switch' || (s.source === 'server' || s.source === 'server_no_row') && _now() - s.at < REFRESH_MS - 5000)) return;
        refresh();
      } catch (e) { /* naechster Takt versucht es erneut */ }
    };
    try { var _iv = setInterval(_renew, REFRESH_MS); if (_iv && typeof _iv.unref === 'function') _iv.unref(); } catch (e) { /* ohne Timer: Erneuerung beim Zurueckkehren */ }
    window.addEventListener('online', _renew);
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', _renew);
  }

  var api = { VERSION: VERSION, TABLE: TABLE, KNOWN: KNOWN, STANDARD_ON: STANDARD_ON, TTL_MS: TTL_MS, REFRESH_MS: REFRESH_MS,
    isEnabled: isEnabled, describe: describe, snapshot: snapshot,
    refresh: refresh, killSwitch: killSwitch,
    /* nur für Tests: Zustand direkt setzen. Trägt den Namen, der klarmacht,
       dass das kein produktiver Weg ist. */
    _setForTest: function (flag, enabled, source) {
      _state[flag] = { enabled: enabled === true, at: _now(), source: source || 'test' };
      return snapshot();
    } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.featureFlags = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
