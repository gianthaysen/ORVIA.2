/* ============================================================
   ORVIA · plan-auto-link — automatische Zuordnung Aktivitaet → Plan-Einheit (v8-420)
   ------------------------------------------------------------
   Gians Entscheidung 28.09.: „Das sollte automatisch passieren und aenderbar
   sein, falls es nicht passt." Der Plan-Ist-Resolver (I3b) bleibt unveraendert
   fail-closed: er verknuepft NIE ueber Tag+Sport. Dieses Modul trifft die
   Zuordnung STATTDESSEN als persistierte, protokollierte Korrektur
   (planLinkCorrection, method 'auto') — sichtbar, synchronisiert, jederzeit
   ueber „aendern" oder „loesen" korrigierbar. Eine vom Nutzer geloeste
   Verknuepfung wird nie automatisch neu gesetzt.

   REGEL (decide, rein): je unverknuepfter Aktivitaet, chronologisch —
   Kandidaten = offene Plan-Einheiten derselben Sportart in derselben Woche
   (Mo–So), die noch keine Aktivitaet tragen. Gewaehlt wird die naechste am
   Tag (Abstand 0 zuerst), bei Gleichstand die FRUEHERE (nachgeholt schlaegt
   vorgezogen). Keine Sportart ('other') ⇒ keine Zuordnung.
   v8-469 (Gians Entscheidung 16.12., ersetzt „naechste am Tag / nachgeholt"): NUR DERSELBE
   TAG. Der Lauf vom Mittwoch stand beim Montag. Eine Einheit ohne Plan an ihrem Tag
   bleibt unverknuepft und erscheint dort als „Zusaetzlich". Passt die Art nicht
   (locker statt Tempo), zaehlt sie trotzdem fuer ihren Tag — die Karte sagt es dazu.
   Von mehreren Einheiten eines Tages gewinnt die passende. Alles Weitere unten gilt
   nur noch fuer diese Auswahl.
   v8-468 (Gians Befund 16.12.: 3,9 km in 8:34/km galten als „Intervalle erledigt"):
   beim Laufen muss die Art passen. Ein nachweislich lockerer Lauf erfuellt weder
   Intervalle noch Tempo, ein deutlich zu kurzer keinen Long Run (fits). Er geht an den
   naechsten passenden Lauf der Woche, sonst bleibt er ohne Zuordnung. Ohne Nachweis
   (keine Herzfrequenz, keine Pace-Zone) gilt die alte Regel. Fruehere AUTOMATISCHE
   Fehlzuordnungen werden korrigiert, Zuordnungen des Nutzers nie.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {};
  var VERSION = 'plan-auto-link@8';
  var WEEKS_BACK = 8, NEU_TAGE = 3;

  function _iso(d) { return (typeof root.todayStr === 'function') ? root.todayStr(d) : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function weekOf(dateIso) {
    var d = new Date(dateIso + 'T12:00'); var wd = (d.getDay() + 6) % 7; var mon = new Date(d); mon.setDate(d.getDate() - wd);
    var out = []; for (var i = 0; i < 7; i++) { var x = new Date(mon); x.setDate(mon.getDate() + i); out.push(_iso(x)); }
    return out;
  }
  function dayIdx(iso) { return Math.round(new Date(iso + 'T12:00').getTime() / 864e5); }

  /* Nachweisbare Intensitaet eines Laufs: 'easy' | 'hard' | null (unbekannt). */
  function effortOf(a, hrMax, easyLoSec) {
    var C = O.activityConfig, h = (C && C.hrIntensity && a) ? C.hrIntensity(a, 'running', hrMax) : null;
    if (h) {
      if (h.hardSeconds != null ? (h.hardSeconds >= 600 || h.intensity >= 6) : h.intensity >= 7) return 'hard';
      if (h.hardSeconds != null ? (h.hardSeconds < 240 && h.intensity < 5) : h.intensity < 5) return 'easy';
      return null;
    }
    var s = (a && a.summary) || {}, km = s.distanceKm > 0 ? s.distanceKm : (s.distanceM > 0 ? s.distanceM / 1000 : null);
    /* Nur Pace: erst ab der langsamen Haelfte des lockeren Bereichs „locker" — Intervalle haben Trabpausen. */
    return (km && a.durationSeconds > 0 && easyLoSec > 0 && a.durationSeconds / km >= easyLoSec + 16) ? 'easy' : null;
  }
  function refs() {
    var hrMax = null, easyLo = null;
    try { var P = root.PROFILE || (typeof PROFILE !== 'undefined' ? PROFILE : null), m = O.sourceContract && O.sourceContract.hfMax ? O.sourceContract.hfMax(P) : null; hrMax = m ? m.value : null; } catch (e) {}
    try { var z = O.currentPaceZones ? O.currentPaceZones() : null,   /* v8-478: gemessene Leistung, nicht die Wunschzeit */
      e2 = z && z.filter(function (x) { return x.k === 'Easy'; })[0]; easyLo = e2 ? e2.lo : null; } catch (e) {}
    return { hrMax: hrMax, easyLo: easyLo };
  }
  /* false = passt nachweislich nicht. act.effort, act.km; unit.kind, unit.km */
  function fits(act, unit) {
    if (!act || !unit || act.sportId !== 'running' || !unit.kind) return true;
    if ((unit.kind === 'interval' || unit.kind === 'tempo') && act.effort === 'easy') return false;
    if (unit.kind === 'long' && act.km > 0 && unit.km > 0 && act.km < unit.km * 0.6) return false;
    return true;
  }

  /* decide({ activities:[{id, sportId, localDate}], units:[{occurrenceId, sportId, localDate}] })
     → [{ activityId, occurrenceId, reason }] */
  function decide(input) {
    var acts = ((input && input.activities) || []).filter(function (a) { return a && a.id && a.sportId && a.sportId !== 'other' && a.localDate; })
      .slice().sort(function (x, y) { var kx = x.localDate + '|' + (x.startedAt || ''), ky = y.localDate + '|' + (y.startedAt || ''); return kx < ky ? -1 : kx > ky ? 1 : 0; });
    var units = ((input && input.units) || []).filter(function (u) { return u && u.occurrenceId && u.sportId && u.localDate; });
    /* v8-545: Zugeordnet wird nur, was in BEIDE Richtungen eindeutig ist. Unpassendes scheidet vorher aus.
       Passen zwei Einheiten zu einem Planpunkt oder zwei Planpunkte zu einer Einheit, bleibt es offen und die App fragt. */
    var out = [], passt = function (a, u) { return u.sportId === a.sportId && u.localDate === a.localDate && fits(a, u); };
    acts.forEach(function (a) {
      var U = units.filter(function (u) { return passt(a, u); }); if (U.length !== 1) return;
      if (acts.filter(function (b) { return passt(b, U[0]); }).length !== 1) return;
      out.push({ activityId: a.id, occurrenceId: U[0].occurrenceId, reason: 'auto_same_day' });
    });
    return out;
  }

  var _running = false;
  /* run(): liest Store + Resolver, wendet decide() als Korrektur an. Idempotent. */
  function run(opts) {
    var o = opts || {};
    if (_running) return { ok: false, code: 'busy' };
    var store = O.activityStore, cfg = O.activityConfig;
    if (!store || !store.listActivities || !store.linkActivityToPlan || typeof root.planActualResolveForDates !== 'function') return { ok: false, code: 'unavailable' };
    _running = true;
    try {
      var tz = (O.profileStore && O.profileStore.effectiveTimezone) ? O.profileStore.effectiveTimezone() : 'UTC';
      var norm = (typeof root._planActualNorm === 'function') ? root._planActualNorm : function (x) { return x; };
      var today = (typeof root.todayStr === 'function') ? root.todayStr() : _iso(new Date());
      var minDate = _iso(new Date(new Date(today + 'T12:00').getTime() - WEEKS_BACK * 7 * 864e5));
      /* v8-421: Serverseitig geladene Einheiten (anderes Geraet), die den lokalen
         Store noch nicht erreicht haben, zuerst lokal sicherstellen — sonst sieht
         die Zuordnung sie nicht (Gians Befund 28.09.). Nur Einfuegen, nie Ueberschreiben. */
      if (typeof O.activityServerCache === 'function') {
        try {
          var _srv = O.activityServerCache() || [];
          if (_srv.length) {
            if (store.ensureLocalMany) store.ensureLocalMany(_srv);   /* v8-428: EIN Lese-/Schreibvorgang statt einer je Einheit */
            else if (store.ensureLocal) _srv.forEach(function (sa) { if (sa && sa.id) store.ensureLocal(sa); });
          }
        } catch (e) {}
      }
      /* v8-422 (Gians Befund 1.10.): eine VERWAISTE Zuordnung — plannedSessionId zeigt
         auf eine Occurrence, die der heutige Plan nicht mehr kennt (generierte psg:-IDs
         wandern bei Planaenderung/Verfuegbarkeits-Umbau) — zaehlt nirgends und blockierte
         bisher die automatische Zuordnung („schon verknuepft"). Sie wird wie unverknuepft
         behandelt und protokolliert neu zugeordnet (fromOccurrenceId bleibt erhalten). */
      var acts = [], linked = [], _rf = refs(), hrMax = _rf.hrMax, easyLo = _rf.easyLo;
      (store.listActivities() || []).forEach(function (a) {
        if (!a || (store.isTombstoned && store.isTombstoned(a))) return;
        var c = a.metrics && a.metrics.planLinkCorrection;
        if (c && (c.reason === 'user_unlinked')) return;   /* Nutzerentscheidung respektieren */
        var ld = (cfg && cfg.dayOfActLocal) ? cfg.dayOfActLocal(a, tz) : String(a.startedAt || '').slice(0, 10);
        if (!ld || ld < minDate || ld > today) return;
        var rec = { id: a.id || a.clientRecordId, sportId: norm(a.sportId), localDate: ld, startedAt: a.startedAt || '' };
        if (rec.sportId === 'running') {
          rec.effort = effortOf(a, hrMax, easyLo); rec.km = (a.summary && a.summary.distanceKm > 0) ? a.summary.distanceKm : null;
        }
        rec.auto = !!(c && c.method === 'auto');
        var cur = store.planLinkOf(a);
        if (cur) linked.push({ act: rec, occ: cur }); else acts.push(rec);
      });
      if (!acts.length && !linked.length) return { ok: true, applied: 0, decisions: [], dangling: 0 };
      var dates = {}; acts.concat(linked.map(function (l) { return l.act; })).forEach(function (a) { weekOf(a.localDate).forEach(function (d) { dates[d] = 1; }); });
      var res = root.planActualResolveForDates(Object.keys(dates).sort()) || {};
      var known = {}; (res.results || []).forEach(function (r) { if (r && r.plannedSessionId) known[r.plannedSessionId] = 1; });
      /* v8-424: Wochen, deren Plan noch laedt, werden NICHT angefasst — weder neu
         zugeordnet noch als verwaist gewertet (sonst wuerde gegen die vorlaeufige
         Struktur verknuepft und nach dem Laden wieder umgehaengt). Der Lauf wird
         durch 'orvia:week-plan-loaded' erneut angestossen. */
      var pend = res.planPendingDates || {}; var pendWeek = function (d) { return weekOf(d).some(function (x) { return pend[x]; }); };
      var deferred = 0;
      acts = acts.filter(function (a) { if (pendWeek(a.localDate)) { deferred++; return false; } return true; });
      var dangling = 0, info = res.unitInfo || {};
      var unitOf = function (occ) { return info[occ] || {}; };
      linked.forEach(function (l) { if (pendWeek(l.act.localDate)) { deferred++; return; } if (!known[l.occ]) { l.act.dangling = true; acts.push(l.act); dangling++; }
        else if (l.act.auto && String(l.occ).slice(0, 3) === 'po:' && String(l.occ).slice(3, 13) !== l.act.localDate) { l.act.mismatch = l.occ; acts.push(l.act); } });
      if (!acts.length) return { ok: true, applied: 0, decisions: [], dangling: 0, deferred: deferred };
      /* Fehlzuordnung zuerst loesen: ihre Einheit ist damit wieder frei. */
      var freed = {};
      /* v8-545: Kommt später eine zweite passende Einheit dazu, ist die frühere automatische Wahl nicht mehr eindeutig. Dann wird sie gelöst und
         die App fragt. Nur frische Tage (kein Umbau der Vergangenheit), nie bei bestätigten Zuordnungen. */
      var frisch = _iso(new Date(new Date(today + 'T12:00').getTime() - NEU_TAGE * 864e5));
      linked.forEach(function (l) {
        if (!l.act.auto || l.act.mismatch || l.act.dangling || l.act.localDate < frisch || !store.unlinkActivityFromPlan) return;
        var u = Object.assign({ occurrenceId: l.occ }, unitOf(l.occ));
        var zweite = acts.some(function (a) { return a !== l.act && !a.mismatch && a.localDate === l.act.localDate && a.sportId === l.act.sportId && fits(a, u); });
        if (!zweite) return;
        var g = store.unlinkActivityFromPlan(l.act.id, l.occ, { reason: 'auto_ambiguous', method: 'auto' });
        if (g && g.ok) { freed[l.occ] = 1; l.act.mehrdeutig = true; }
      });
      linked.forEach(function (l) { if (l.act.mehrdeutig) acts.push(l.act); });
      acts.forEach(function (a) { if (a.mismatch && store.unlinkActivityFromPlan) { var u = store.unlinkActivityFromPlan(a.id, a.mismatch, { reason: 'auto_mismatch', method: 'auto' }); if (u && u.ok) freed[a.mismatch] = 1; } });
      var units = (res.results || []).filter(function (r) { return r && r.plannedSessionId && (r.state !== 'completed' || freed[r.plannedSessionId]) && r.planned; })
        .map(function (r) { var i = unitOf(r.plannedSessionId); return { occurrenceId: r.plannedSessionId, sportId: r.planned.sportId, localDate: r.planned.localDate, kind: i.kind || null, km: i.km || null }; });
      var decisions = decide({ activities: acts, units: units });
      var byId = {}; acts.forEach(function (a) { byId[a.id] = a; });
      decisions.forEach(function (d) { if (byId[d.activityId] && byId[d.activityId].dangling) d.reason = d.reason + '_relinked'; });
      var applied = 0;
      if (decisions.length && store.linkManyToPlan) {          /* v8-428: ein Schreibvorgang fuer alle */
        var _lm = store.linkManyToPlan(decisions, { method: 'auto' });
        applied = (_lm && _lm.applied) || 0;
      } else {
        decisions.forEach(function (d) {
          var r = store.linkActivityToPlan(d.activityId, d.occurrenceId, { reason: d.reason, method: 'auto' });
          if (r && r.ok && r.code === 'linked') applied++;
        });
      }
      applied += Object.keys(freed).length;
      if (applied && !o.silent) {
        try { if (O.activitySync && O.activitySync.flushPendingActivities) O.activitySync.flushPendingActivities(); } catch (e) {}
        try { if (root.dispatchEvent && typeof CustomEvent === 'function') root.dispatchEvent(new CustomEvent('orvia:activity-updated', { detail: { autoLinked: applied } })); } catch (e) {}
      }
      return { ok: true, applied: applied, decisions: decisions, dangling: dangling, deferred: deferred };
    } catch (e) { return { ok: false, code: 'error', error: String(e && e.message || e) }; }
    finally { _running = false; }
  }

  /* Ausloeser: nach Sync-Pull, nach Aktivitaets-Aenderungen (nicht nach eigenem Lauf), einmal beim Start. */
  var _t = null;
  function schedule() { if (O.hydrating) return; if (_t) clearTimeout(_t); _t = setTimeout(function () { _t = null; run(); }, 400); }   /* waehrend der Start-Hydration nie (v8-428) */
  if (typeof root.addEventListener === 'function') {
    root.addEventListener('orvia:activities-pulled', schedule);
    root.addEventListener('orvia:week-plan-loaded', schedule);   /* v8-424 */
    root.addEventListener('orvia:activity-updated', function (ev) { if (ev && ev.detail && ev.detail.autoLinked) return; schedule(); });
    /* v8-428: nicht mehr 2,5 s nach dem Laden (mitten in der Start-Hydration — der Lauf
       parst den Aktivitaetsspeicher und rechnet den Plan-Ist-Abgleich fuer bis zu acht
       Wochen), sondern NACH dem Start: wenn die Anmeldekette fertig ist. Rueckfall nach
       12 s fuer den Fall, dass das Signal ausbleibt (offline, bereits angemeldet). */
    var _started = false;
    var _first = function () { if (_started) return; _started = true; setTimeout(function () { run(); }, 600); };
    root.addEventListener('orvia:auth-ready', _first);
    root.addEventListener('load', function () { setTimeout(_first, 12000); });
  }

  /* v8-425 · Diagnose fuer die Konsole: ORVIA.planAutoLink.debug() — zeigt je Woche
     (diese + zwei zurueck) die Herkunft des Plans, die Einheiten samt id und Zustand
     sowie jede Aktivitaet mit ihrer Zuordnung. Reine Leseansicht, aendert nichts.
     Zweimal hintereinander lag die Ursache woanders als hergeleitet — damit laesst
     sich der echte Zustand auf dem Geraet ablesen statt zu raten. */
  function debug() {
    var out = { version: VERSION, today: null, weeks: [] };
    try {
      var store = O.activityStore, cfg = O.activityConfig;
      var tz = (O.profileStore && O.profileStore.effectiveTimezone) ? O.profileStore.effectiveTimezone() : 'UTC';
      var today = (typeof root.todayStr === 'function') ? root.todayStr() : _iso(new Date()); out.today = today;
      for (var w = 0; w >= -2; w--) {
        var d = new Date(today + 'T12:00'); d.setDate(d.getDate() + w * 7);
        var dates = weekOf(_iso(d));
        var sel = (typeof root.gmPlanForOffset === 'function') ? root.gmPlanForOffset(w) : null;
        var res = (typeof root.planActualResolveForDates === 'function') ? (root.planActualResolveForDates(dates) || {}) : {};
        var known = {}; (res.results || []).forEach(function (r) { if (r && r.plannedSessionId) known[r.plannedSessionId] = r.state; });
        var wk = { offset: w, from: dates[0], to: dates[6], provenance: sel ? sel.provenance : null, pending: Object.keys(res.planPendingDates || {}).length > 0, units: [], activities: [] };
        (sel && sel.days || []).forEach(function (day, i) { (day || []).forEach(function (it) { var occ = it && it.id ? ('po:' + dates[i] + ':' + it.id) : null; wk.units.push({ date: dates[i], t: it && it.t, l: it && it.l, id: (it && it.id) || null, state: occ ? (known[occ] || 'nicht im Resolver') : 'OHNE id' }); }); });
        (store && store.listActivities ? store.listActivities() : []).forEach(function (a) {
          var ld = (cfg && cfg.dayOfActLocal) ? cfg.dayOfActLocal(a, tz) : String(a.startedAt || '').slice(0, 10);
          if (dates.indexOf(ld) < 0) return;
          var link = store.planLinkOf ? store.planLinkOf(a) : null; var c = (a.metrics && a.metrics.planLinkCorrection) || null;
          wk.activities.push({ date: ld, sport: a.sportId, source: a.source, link: link, linkKnown: link ? (link in known) : null, reason: c ? c.reason : null, sync: a.syncStatus });
        });
        out.weeks.push(wk);
      }
    } catch (e) { out.error = String(e && e.message || e); }
    return out;
  }

  O.planAutoLink = { VERSION: VERSION, effortOf: effortOf, refs: refs, fits: fits, decide: decide, run: run, weekOf: weekOf, debug: debug };
})(typeof window !== 'undefined' ? window : globalThis);
