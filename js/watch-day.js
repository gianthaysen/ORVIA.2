/* ============================================================
   ORVIA · watch-day — der Morgen aus der Uhr (v8-466)
   Gians Vorgabe (16.12.2026): Grundlage der Tagesentscheidung sind IMMER die
   Uhrdaten; ein Score entsteht auch ohne Check-in. Angaben im Check-in
   (Schmerz, Krankheit, Befinden …) werden zusaetzlich eingerechnet.

   Regeln
   1. Es wird NIE ein Check-in erfunden oder gespeichert. Uhrwerte liegen in
      einem eigenen Zwischenspeicher je Konto und Kalendertag.
   2. Gemessene Felder: Uhr vor Handeingabe. Ausnahme: im Check-in bewusst
      korrigiert (autoSources[feld]==='override').
   3. Ohne Mindestgrundlage (HRV oder Schlaf, zusammen mindestens zwei
      Morgenwerte) gibt es keinen Score aus der Uhr.
   4. Fehlende Beschwerden sind UNBEKANNT, nicht null. Eine Meldung der letzten
      zwei Tage gilt weiter, bis ein neuer Check-in sie ersetzt.
   5. Garmins Sammelwerte (Training Readiness, Erholungszeit) gehen nicht in den
      Score ein: sie bestehen aus denselben Messungen und wuerden doppelt zaehlen.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;

  var METRICS = ['sleep_duration_min', 'sleep_score', 'sleep_need_min', 'sleep_deep_min', 'sleep_rem_min',
    'resting_hr', 'hrv_ms', 'hrv_status', 'body_battery', 'stress_avg', 'respiration_avg',
    'training_readiness', 'recovery_time_h'];
  var FIELDS = { sleepMin: 'sleep_duration_min', rhr: 'resting_hr', bb: 'body_battery', hrvMs: 'hrv_ms', hrv: 'hrv_status' };
  var HRV = { balanced: 'Balanced', unbalanced: 'Unbalanced', low: 'Low', poor: 'Poor' };
  var DAYS = 35, CARRY_DAYS = 2, REFRESH_MS = 10 * 60000;

  function shift(date, n) {
    var d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function has(v) { return v != null && v !== ''; }

  /* Rohzeilen → {datum:{metrik:wert}}. Auswahl je Tag ueber den kanonischen
     Resolver (Quellenrang, Handkorrektur) — keine zweite Vorrangregel. */
  function fromEntries(rows, resolver, registry) {
    var by = {}, out = {};
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      var e = resolver.normalizeEntry(r, registry);
      if (!e || !e.metricDate || METRICS.indexOf(e.metricType) < 0) return;
      var d = by[e.metricDate] = by[e.metricDate] || {};
      (d[e.metricType] = d[e.metricType] || []).push(r);
    });
    Object.keys(by).forEach(function (date) {
      Object.keys(by[date]).forEach(function (id) {
        var r = resolver.resolveMetric(id, by[date][id], { today: date, registry: registry });
        if (!r) return;
        var v = r.value != null ? r.value : r.valueText;
        if (has(v)) (out[date] = out[date] || {})[id] = v;
      });
    });
    return out;
  }

  /* Uhrwerte eines Tages in Check-in-Feldern; null ohne Mindestgrundlage. */
  function morningFrom(day) {
    if (!day) return null;
    var m = {}, n = 0;
    Object.keys(FIELDS).forEach(function (k) {
      var v = day[FIELDS[k]];
      if (k === 'hrv') { v = v != null ? HRV[String(v).trim().toLowerCase()] : null; }
      else if (typeof v !== 'number' || !isFinite(v) || v <= 0) v = null;
      else v = Math.round(v);
      if (v != null) m[k] = v;
    });
    ['sleepMin', 'rhr', 'bb'].forEach(function (k) { if (m[k] != null) n++; });
    if (m.hrvMs != null || m.hrv != null) n++;
    if (n < 2 || (m.sleepMin == null && m.hrvMs == null && m.hrv == null)) return null;
    return m;
  }

  /* Uhr als Grundlage, Check-in obendrauf. Mutiert nichts. */
  function merge(manual, day) {
    var w = morningFrom(day);
    if (!manual && !w) return null;
    if (!manual) return Object.assign({ _watchOnly: true, _watch: Object.keys(w) }, w);
    var m = Object.assign({}, manual);
    if (!w) return m;
    var src = manual.autoSources || {}, used = [];
    Object.keys(w).forEach(function (k) { if (src[k] !== 'override') { m[k] = w[k]; used.push(k); } });
    m._watch = used;
    return m;
  }

  /* Letzte Beschwerde-Meldung der vergangenen CARRY_DAYS Tage, solange kein
     neuer Check-in vorliegt. Verschaerft nur, entlastet nie. */
  function carryFrom(db, date) {
    for (var i = 1; i <= CARRY_DAYS; i++) {
      var d = shift(date, -i), e = db && db[d];
      if (!e || !e.morning) continue;
      var m = e.morning, c = { date: d, days: i, issues: {} }, any = false;
      if (typeof m.knee === 'number' && m.knee >= 3) { c.knee = m.knee; any = true; }
      Object.keys(e.issues || {}).forEach(function (k) {
        var v = e.issues[k]; if (typeof v === 'number' && v >= 3) { c.issues[k] = v; any = true; }
      });
      if (m.ill) { c.ill = true; any = true; }
      var rf = {}; Object.keys(m.redFlags || {}).forEach(function (k) { if (m.redFlags[k] === true) rf[k] = true; });
      if (Object.keys(rf).length) { c.redFlags = rf; any = true; }
      return any ? c : null; /* juengster Check-in entscheidet */
    }
    return null;
  }

  /* Wirksamer Morgen eines Tages: {morning, issues, carry} oder null. */
  function effective(db, days, date) {
    var e = (db && db[date]) || {};
    var m = merge(e.morning || null, days && days[date]);
    if (!m) return null;
    /* v8-469: Schlafqualitaet = Garmins Schlaf-Score, Stress = Tagesschnitt des Vortags.
       Beides ersetzt die fruehere Selbsteinschaetzung, sobald die Uhr den Wert liefert. */
    var wd = days && days[date], wy = days && days[shift(date, -1)];
    if (wd && typeof wd.sleep_score === 'number') { m.sleepQ = Math.max(1, Math.round(wd.sleep_score) / 10); m._sleepQWatch = true; }
    if (wy && typeof wy.stress_avg === 'number') m.stress = wy.stress_avg >= 51 ? 'High' : wy.stress_avg >= 36 ? 'Med' : 'Low';
    var issues = Object.assign({}, e.issues || {}), carry = null;
    if (m._watchOnly) {
      carry = carryFrom(db, date);
      if (carry) {
        if (carry.knee != null) m.knee = carry.knee;
        if (carry.ill) m.ill = true;
        if (carry.redFlags) m.redFlags = carry.redFlags;
        Object.keys(carry.issues).forEach(function (k) { if (issues[k] == null) issues[k] = carry.issues[k]; });
      }
    }
    return { morning: m, issues: issues, carry: carry };
  }

  /* ---------- Zwischenspeicher + Laden ---------- */
  var mem = null, busy = null, follow = null, lastTry = 0, lastUser = null;
  function uid() { return (O.user && O.user.id) ? String(O.user.id) : null; }
  function key(u) { return 'orvia_watch_days_v1_' + u; }
  function days() {
    var u = uid(); if (!u) return {};
    if (mem && mem.uid === u) return mem.days;
    var d = {};
    try { var t = root.localStorage.getItem(key(u)); if (t) d = JSON.parse(t).days || {}; } catch (e) { d = {}; }
    mem = { uid: u, days: d };
    return d;
  }
  function today() { return (typeof root.todayStr === 'function') ? root.todayStr() : new Date().toISOString().slice(0, 10); }

  async function refresh(opts) {
    var u = uid(), repo = O.repos && O.repos.metrics;
    if (!u || !repo || !O.metricResolver) return { success: false, changed: false };
    if (lastUser !== u) { lastUser = u; lastTry = 0; busy = follow = null; }
    if (busy) {
      if (!opts?.force) return busy;
      // Coalesce forced refreshes, but read again after the older snapshot.
      if (!follow) {
        var queued = busy.then(function () {
          if (follow !== queued || uid() !== u) return { success: false, changed: false };
          follow = null;
          return refresh({force:true});
        });
        follow = queued;
      }
      return follow;
    }
    if (!(opts && opts.force) && Date.now() - lastTry < REFRESH_MS) return { success: true, changed: false, throttled: true };
    lastTry = Date.now();
    busy = Promise.resolve().then(async function () {
      try {
        var r = await repo.listRecent(DAYS, METRICS);
        if (!r || !r.success || uid() !== u) { if (uid() === u) lastTry = Date.now() - REFRESH_MS + 60000; return { success: false, changed: false }; }
        var next = fromEntries(r.data, O.metricResolver, O.metricRegistry);
        var changed = JSON.stringify(next) !== JSON.stringify(days());
        mem = { uid: u, days: next };
        try { root.gmApplySyncLine?.(); } catch (_) {}
        if (changed) {
          try { root.localStorage.setItem(key(u), JSON.stringify({ v: 1, days: next })); } catch (e) { /* voll: Speicher im RAM genuegt */ }
          try { if (typeof root.invalidateDecision === 'function') root.invalidateDecision(); } catch (e) {}
          try { if (O.uiRefresh && O.uiRefresh.schedule) O.uiRefresh.schedule([], { protectInput: true }); } catch (e) {}
        }
        return { success: true, changed: changed };
      } catch (e) { return { success: false, changed: false }; }
      finally { if (lastUser === u) busy = null; }
    });
    return busy;
  }

  O.watchDay = {
    METRICS: METRICS, fromEntries: fromEntries, morningFrom: morningFrom, merge: merge, carryFrom: carryFrom,
    effective: effective, days: days, day: function (d) { return days()[d] || null; },
    effectiveFor: function (db, date) { return effective(db, days(), date); }, refresh: refresh
  };
  if (root.addEventListener && root.document) {
    // Only after account verification and scope selection. Keep the final decision gated.
    var early = null;
    root.addEventListener('orvia:hydration-start', function () {
      early = { user: uid(), request: refresh({ force: true }) };
    });
    root.addEventListener('orvia:auth-ready', function () {
      var pending = early;
      early = null;
      if (!pending || pending.user !== uid()) return refresh({ force: true });
      pending.request.then(function (result) {
        if (!result.success && pending.user === uid()) refresh({ force: true });
      });
    });
    function resume(force) {
      if (root.document.hidden || !uid() || O.hydrating) return;
      root.gmDeviceSyncRefresh?.(force);
      if (!force && Date.now()-lastTry < 60000) return;
      refresh({ force: true });
      root.gmPrimeWideResolve?.(true);
    }
    root.addEventListener('online', function () { resume(true); });
    root.addEventListener('pageshow', function (e) { if (e.persisted) resume(true); });
    root.document.addEventListener('visibilitychange', function () { resume(false); });
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = O.watchDay;
})(typeof window !== 'undefined' ? window : globalThis);
