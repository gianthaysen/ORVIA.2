/* ============================================================
   ORVIA · test-log (v8-481) — Diagnosedaten fuer den Praxistest. LIEST NUR, entscheidet nichts.
   Ergaenzt plan-journal um das, was bisher fehlte: alle Sportarten im Planprotokoll, Zonen und Prognose, Garmin-Abgleich,
   zusammengefuehrte Duplikate, fehlende und verworfene Messwerte, eigene Korrekturen, geplant gegen gemacht, Regelversionen.
   Bleibt auf diesem Geraet und verlaesst es nur ueber „Bericht kopieren“ oder den Export. Keine Namen, Orte, Strecken, Notizen,
   E-Mail oder Nutzerkennung; Aktivitaeten tragen nur eine laufende Nummer.
   ============================================================ */
(function () {
  var O = window.ORVIA = window.ORVIA || {}, DAYS = 10;
  var safe = function (f, d) { try { return f(); } catch (_) { return d === undefined ? null : d; } };
  var r1 = function (x) { return typeof x === 'number' && isFinite(x) ? Math.round(x * 10) / 10 : null; };
  var tz = function () { return safe(function () { return O.activityConfig.tzNow(); }) || undefined; };
  function acts() { var st = O.activityStore, z = tz(), lo = dkey(-DAYS); return (st && st.listActivities ? st.listActivities() : []).filter(function (a) { return a && !(st.isTombstoned && st.isTombstoned(a)); }).map(function (a) { return { a: a, d: O.activityConfig.dayOfActLocal(a, z) }; }).filter(function (x) { return x.d >= lo && x.d <= todayStr(); }).sort(function (p, q) { return String(p.a.startedAt) < String(q.a.startedAt) ? -1 : 1; }); }

  /* Fassung jeder Regel, die Plan, Score oder Prognose beeinflusst. */
  function versions() {
    var out = {}; ['intensityGate', 'runWeekModel', 'sideProgression', 'raceRecovery', 'athleteModel', 'performanceResolver', 'performanceZones', 'weekPlanDesigner', 'weekPlanPolicy', 'loadProfile', 'absenceReplanner', 'planAutoLink', 'planJournal'].forEach(function (k) { var m = O[k]; if (m) out[k] = m.VERSION || m.version || '?'; }); return out;
  }
  function perf() {
    var p = safe(function () { return O.currentPerf(true).sports; }), r = p && p.running, S = safe(function () { return PROFILE.performance; }, {}) || {}, x = r && r.ok ? safe(function () { return O.athlete.outlook(goalOf(), r); }) : null;
    var rng = function (v) { return v ? [r1(v.lo), r1(v.mid), r1(v.hi)] : null; };
    return { running: r && r.ok ? { thresholdSecKm: r1(r.thresholdPaceSecPerKm), confidence: r.confidence, source: r.reference && r.reference.source, refDate: r.reference && r.reference.date, easy: r.zones && r.zones.easy ? [Math.round(r.zones.easy.loSecPerKm), Math.round(r.zones.easy.hiSecPerKm)] : null } : { none: (r && r.reason) || true },
      ftp: p && p.cycling && p.cycling.ok ? p.cycling.ftpWatts : null, css: p && p.swimming && p.swimming.ok ? p.swimming.cssSecPer100 : null, lthr: safe(function () { return O.lthrAt(todayStr()); }), hfMax: safe(function () { return O.hfMaxAt(todayStr()); }),
      today: x ? rng(x.today) : null, race: x ? rng(x.race) : null, form: x ? x.trend.status : null, block: x ? x.block : null, pending: ((r && r.pending) || []).map(function (q) { return { km: r1(q.distanceKm), min: r1(q.durationMin), date: q.date }; }),
      epochs: Object.keys(S.epochs || {}).map(function (k) { var e = S.epochs[k]; return { sport: e.sport, value: e.value, from: e.from, made: e.made || null, why: e.why }; }), forecasts: Object.keys(S.forecastLog || {}).map(function (k) { return S.forecastLog[k]; }).slice(-6) };
  }
  /* Nur bei Aenderung ein Eintrag im Protokoll (plan-journal vergleicht). */
  function note() {
    safe(function () { var p = perf(), r = p.running; _journalAdd({ kind: 'perf', t: new Date().toISOString(), build: _buildNo(), week: 'perf', day: JSON.stringify([r.thresholdSecKm || null, r.source || null, r.easy || null, p.ftp, p.css, p.lthr, p.hfMax, p.today && Math.round(p.today[1]), p.race && Math.round(p.race[1]), p.form, p.block, p.pending.length]), basis: { why: null } }); });
    safe(function () { var s = _gmDevSync; if (s && s.state !== 'loading' && s.state !== 'idle') _journalAdd({ kind: 'sync', t: new Date().toISOString(), build: _buildNo(), week: 'sync', day: [s.state, s.status || '', s.reauth ? 'reauth' : '', s.errCode || ''].join('|'), basis: { why: null } }); });
  }
  function sync(list) {
    var s = safe(function () { return _gmDevSync; }) || {}, late = list.filter(function (x) { return x.a.importedAt && x.a.source !== 'manual'; }).map(function (x) { var end = Date.parse(x.a.startedAt) + (x.a.durationSeconds || 0) * 1000; return { date: x.d, sport: x.a.sportId, hours: r1((Date.parse(x.a.importedAt) - end) / 36e5) }; });
    return { state: s.state || null, status: s.status || null, reauth: !!s.reauth, error: s.errCode || null, lastSyncAt: s.lastSyncAt || null, delays: late, worstDelayH: late.length ? Math.max.apply(null, late.map(function (x) { return x.hours; })) : null };
  }
  function corrections(list) {
    var out = [], lo = dkey(-DAYS); list.forEach(function (x, i) { var m = x.a.metrics || {}, f = Object.keys(m.corrections || {}).concat(m.durationCorrection ? ['duration'] : [], m.planLinkCorrection ? ['planLink'] : [], m.keepSeparate ? ['keepSeparate'] : []); if (f.length) out.push({ n: i + 1, date: x.d, fields: f }); });
    Object.keys(DB).filter(function (k) { return /^\d{4}-/.test(k) && k >= lo; }).forEach(function (k) { var s = DB[k].autoSources || (DB[k].morning && DB[k].morning.autoSources) || {}, f = Object.keys(s).filter(function (q) { return s[q] === 'override'; }); if (f.length) out.push({ date: k, checkin: f }); });
    var c = safe(function () { return Object.keys(PROFILE.performance.confirmedRefs || {}).length; }, 0); if (c) out.push({ confirmedPerformances: c }); return out;
  }
  /* Je Tag: urspruenglicher Plan, zuletzt gezeigte Fassung, Gemachtes, Last, Empfehlung, fehlende Uhrwerte. */
  function days(list) {
    var J = planJournal(), plans = J.filter(function (e) { return e.kind === 'plan'; }), loads = safe(function () { return allLoads().loads; }, []) || [], out = [];
    for (var i = -DAYS; i <= 0; i++) {
      var d = dkey(i), units = null; plans.forEach(function (e) { if (new Date(e.t).toLocaleDateString('sv-SE') <= d) { var u = e.units.filter(function (q) { return q.date === d; }); if (u.length || (e.week <= d && units)) units = u; } });
      var w = safe(function () { return dayWatch(d); }, {}) || {}, dec = J.filter(function (e) { return e.kind === 'day' && e.week === d; }), done = list.filter(function (x) { return x.d === d; });
      out.push({ date: d, planned: units ? units.map(function (u) { return { plan: u.plan, shown: u.shown, kind: u.kind || null, km: u.km, d: u.d || null, why: u.why || null }; }) : null,
        done: done.map(function (x) { var s = x.a.summary || {}; return { sport: x.a.sportId, min: x.a.durationSeconds ? Math.round(x.a.durationSeconds / 60) : null, km: r1(s.distanceKm) || (s.distanceM ? r1(s.distanceM / 1000) : null), avgHr: s.avgHr || null, linked: !!safe(function () { return O.activityStore.planLinkOf(x.a); }), merged: !!x.a.twinKeys }; }),
        load: loads[loads.length - 1 + i] == null ? null : Math.round(loads[loads.length - 1 + i]), advice: dec.map(function (e) { return e.day; }), reasons: dec.length ? (dec[dec.length - 1].reasons || []) : [],
        missing: ['hrv_ms', 'sleep_score', 'sleep_duration_min', 'resting_hr', 'body_battery', 'stress_avg'].filter(function (k) { return w[k] == null; }) });
    }
    return out;
  }
  function quality(list) {
    var sk = safe(function () { return O.athlete.observations('running').skip; }, {}) || {}, bad = [];
    list.forEach(function (x, i) { var s = x.a.summary || {}, f = [], m = x.a.metrics || {}, km = s.distanceKm, min = (x.a.durationSeconds || 0) / 60; if (!(min > 0)) f.push('no_duration'); if (x.a.source !== 'manual' && x.a.sportId !== 'gym' && !(s.avgHr > 0)) f.push('no_hr'); if (s.avgHr && (s.avgHr < 60 || s.avgHr > 215)) f.push('hr_range'); if (x.a.sportId === 'running') { if (!(km > 0)) f.push('no_distance'); else if (min > 0 && (min / km < 2.6 || min / km > 15)) f.push('pace_range'); if (x.a.source !== 'manual' && !(m.streams && m.streams.heart_rate)) f.push('no_hr_stream'); } if (f.length) bad.push({ n: i + 1, date: x.d, sport: x.a.sportId, flags: f }); });
    return { activities: bad, notComparable: sk };
  }
  function report() {
    var l = safe(acts, []) || [];
    return { schema: 'test-log@1', versions: versions(), days: safe(function () { return days(l); }, []), perf: safe(perf), sync: safe(function () { return sync(l); }), merged: l.filter(function (x) { return x.a.twinKeys; }).map(function (x) { return { date: x.d, sport: x.a.sportId }; }), quality: safe(function () { return quality(l); }), corrections: safe(function () { return corrections(l); }, []) };
  }
  O.testLog = { VERSION: 'test-log@1', note: note, report: report };
})();
