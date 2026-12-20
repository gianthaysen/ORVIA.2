/* ============================================================
   ORVIA · evidence-log (v8-485) — schreibt das Gedaechtnis: Empfehlungen, Vorhersagen, Ergebnisse, Korrekturen
   LIEST die App und fuegt an evidence-store an. Aendert nie Plan, Freigabe, Prognose oder Profil (Test evidence_shadow_v485).
     decision    jede Aenderung von Wochenplan, Tagesurteil und Leistungsbild (dieselben Ereignisse wie plan-journal, ohne dessen 400er-Grenze)
     forecast    run|Tag  Zeiten ueber 5, 10, 21,1, 42,2 km und die Zieldistanz, vier Modelle; woechentlich, bei neuem Leistungsbeleg und vor dem Rennen
                 day|Tag  Befinden und Beschwerden des naechsten Tages
     outcome     result|…  Rennen, Test, eingetragene Bestzeit    day|Tag  was gemacht wurde, Befinden, Beschwerden
     correction  derselbe Schluessel, neuer Inhalt; der Ersteintrag bleibt      choice  eigene Planaenderung      finding  persoenlicher Zusammenhang
   Keine Namen, Orte, Strecken, Notizen.
   ============================================================ */
(function () {
  var O = window.ORVIA = window.ORVIA || {}, FROZEN = 'A-v8-481', S = function () { return O.evidenceStore; }, E = function () { return O.evidenceCore; };
  var safe = function (f, d) { try { return f(); } catch (_) { return d === undefined ? null : d; } }, n1 = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 10) / 10 : null; };
  var prof = function () { return (typeof PROFILE !== 'undefined' && PROFILE) || {}; }, setting = function () { return (prof().performance || {}).learning || {}; }, on = function () { return setting().off !== true; };
  function frozen() { return (O.frozen || {})[FROZEN] || null; }
  function rules() { var v = {}; ['evidenceCore', 'performanceResolver', 'performanceZones', 'athleteModel', 'evidence', 'runWeekModel', 'intensityGate', 'raceRecovery', 'strengthProgression', 'personalEffects', 'loadDimensions', 'performanceBlend', 'returnModel', 'recoveryForecast', 'weaknessScan', 'seasonPlan'].forEach(function (k) { v[k] = O[k] && O[k].VERSION || null; }); return v; }
  function modelKey() { var r = rules(); return [r.evidenceCore, r.performanceResolver, r.performanceZones, r.athleteModel].join(' '); }

  /* plan-journal-Eintrag → decision */
  function ofJournal(e) { var b = {}; Object.keys(e).forEach(function (k) { if (['t', 'build', 'week', 'kind', 'changes'].indexOf(k) < 0) b[k] = e[k]; }); var d = e.kind === 'day' ? e.week : new Date(e.t).toLocaleDateString('sv-SE'); return { kind: 'decision', key: e.kind + '|' + e.week, day: d, made_at: e.t, build: e.build || '?', body: b }; }
  function scope() {
    var id = O.user && O.user.id;
    return id && (O.journalScopeFor ? O.journalScopeFor(id) : id);
  }
  function note(e) {
    var own = scope(); if (!own) return;
    if (!e || e.kind === 'sync' || !S()) return; var x = ofJournal(e); if (e.kind === 'day') x.body.missing = safe(function () { var w = dayWatch(todayStr()); return ['hrv_ms', 'sleep_score', 'sleep_duration_min', 'resting_hr', 'body_battery'].filter(function (k) { return w[k] == null; }); });
    var u = O.user && O.user.id; S().open().then(function (ok) { if (ok && O.user && O.user.id === u && scope() === own) safe(function () { adopt(e.t); S().append({ entries: [x] }); }); });
  }
  /* Altes Protokoll dieses Geraets einmalig uebernehmen. Die Zeit ist die damalige, die Kennzeichnung sagt, dass es vorher nicht gegen Aenderung geschuetzt war. */
  function adopt(before) { var k = 'orvia_evidence_adopted_' + O.user.id; if (localStorage.getItem(k)) return 0; var l = safe(function () { return planJournal(); }, []) || []; var n = S().append({ entries: l.filter(function (e) { return e && e.t && e.week && e.kind !== 'sync' && (!before || e.t < before); }).map(function (e) { var x = ofJournal(e); x.body.adopted = true; return x; }) }); localStorage.setItem(k, new Date().toISOString()); return n; }

  /* Kraftvorschlag, wie er angezeigt wurde; was daraus wurde, steht in der Historie der naechsten Einheit */
  function lift(k, day, res, hist) {
    if (!S() || !res || !res.perSet) return; var u = O.user && O.user.id, sets = res.perSet.filter(function (p) { return p.reps != null; }).map(function (p) { return { w: p.weight == null ? null : p.weight, reps: p.reps, a: p.action }; }), past = (hist || []).slice();
    var own = scope(); if (!own) return; S().open().then(function (ok) { if (!ok || !O.user || O.user.id !== u || scope() !== own) return; safe(function () { var es = S().entries(), key = 'lift|' + k + '|' + day, rows = []; if (sets.length && !es.some(function (e) { return e.key === key && e.kind === 'decision'; })) rows.push({ kind: 'decision', key: key, day: day, body: { sets: sets } });
      past.forEach(function (h) { var q = 'lift|' + k + '|' + h.date; if (h.date < day && es.some(function (e) { return e.key === q && e.kind === 'decision'; }) && !es.some(function (e) { return e.key === q && e.kind === 'outcome'; })) rows.push({ kind: 'outcome', key: q, day: h.date, body: { sets: (h.sets || []).map(function (z) { return { w: z.weight, reps: z.reps, rir: z.rir }; }) } }); }); if (rows.length) S().append({ entries: rows }); }); });
  }
  var cache = {};
  function activities() {
    var st = O.activityStore, tz = safe(function () { return O.profileStore.effectiveTimezone(); }) || 'UTC', lo = E().shift(todayStr(), -400);
    return (st.listActivities() || []).filter(function (a) { return a && (!a.status || a.status === 'completed') && !(st.isTombstoned && st.isTombstoned(a)); }).map(function (a) {
      var d = O.activityConfig.dayOfActLocal(a, tz); if (!d || d < lo) return null; var hx = safe(function () { return O.hfMaxAt(d); }), lt = safe(function () { return O.lthrAt(d); }), ill = !!safe(function () { return DB[d].morning.ill; });
      var s = a.summary || {}, m = a.metrics || {}, sig = [a.id, a.updatedAt, a.durationSeconds, s.distanceKm, s.distanceM, s.avgHr, s.rpe, m.runType, m.streams && m.streams.time && m.streams.time.length, hx, lt, ill, d].join('|'), c = cache[a.id]; if (!c || c.sig !== sig) { var b = E().compactActivity(a, { day: d, hrMax: hx, lthr: lt, ill: ill }); c = cache[a.id] = { sig: sig, b: b, id: null }; }
      return { a: a, d: d, c: c };
    }).filter(Boolean);
  }
  /* Nur, was die Rechenmodule lesen */
  function pbs() { return ((prof().performance || {}).personalBests || []).filter(function (b) { return b && (b.sportId || 'running') === 'running'; }).map(function (b) { return { sportId: 'running', distance: b.distance, time: b.time, timeSeconds: b.timeSeconds, context: b.context, source: b.source, measuredAt: b.measuredAt, confirmed: b.confirmed === true, extra: b.extra && b.extra.activityId ? { activityId: 'x' } : undefined }; }); }
  function tests() { return ((prof().performance || {}).tests || []).filter(function (t) { return t && (t.sportId || 'running') === 'running'; }).map(function (t) { var o = {}; Object.keys(t).forEach(function (k) { if (!/note|name|title|comment|text|place|location/i.test(k)) o[k] = t[k]; }); return o; }); }

  /* Renntage aus Zielen und Rennprotokoll, nur bis heute */
  function raceDays() { var D = { run_5k: 5, run_10k: 10, half_marathon: 21.0975, marathon: 42.195 }, R = {}, T = todayStr(), L = (prof().performance || {}).raceLog || {}; (prof().goals || []).forEach(function (g) { if (g && D[g.category] && g.targetDate && g.targetDate <= T) R[g.targetDate] = { km: D[g.category] }; }); Object.keys(L).forEach(function (d) { if (d <= T && L[d] && L[d].km > 0 && !R[d]) R[d] = { km: L[d].km }; }); return R; }
  function results(list) {
    /* Ein Rennen ist, was als Wettkampf markiert ist ODER am Zieltag ueber die Zieldistanz gelaufen wurde (−2 bis +5 %: die Uhr misst selten genau) */
    var RR = raceDays(), sure = function (x) { return (prof().goals || []).some(function (g) { return g && g.result && g.result.confirmedAt && g.result.date === x.d; }); };
    var out = []; list.forEach(function (x) { var b = x.c.b, gk = RR[x.d] && RR[x.d].km, goalRun = b.s === 'running' && gk && b.km >= gk * 0.98 && b.km <= gk * 1.05; if (b.s === 'running' && (b.race || goalRun) && b.km > 0 && b.sec > 0) out.push({ key: 'result|' + String(x.a.startedAt).slice(0, 16), day: x.d, body: { src: b.race || sure(x) ? 'race' : 'unconfirmed', km: goalRun ? gk : b.km, min: Math.round(b.sec / 6) / 10, start: x.a.startedAt } }); });
    var R = O.performanceResolver, P = prof(), only = { sports: P.sports, performance: { personalBests: ((P.performance || {}).personalBests || []).filter(function (b) { return b && b.source !== 'activity'; }), tests: (P.performance || {}).tests || [] } };
    (safe(function () { return R.runningInput(only, { today: todayStr(), activities: [] }); }) || { races: [] }).races.concat((safe(function () { return R.runningInput(only, { today: todayStr(), activities: [] }); }) || { pending: [] }).pending || []).forEach(function (r) { if (!r.date || !(r.distanceKm > 0) || out.some(function (o) { return o.day === r.date; })) return; out.push({ key: 'result|hand|' + r.date + '|' + Math.round(r.distanceKm * 10) / 10, day: r.date, body: { src: r.kind === 'race' ? 'race' : 'test', hand: true, km: Math.round(r.distanceKm * 1000) / 1000, min: Math.round(r.durationMin * 10) / 10 } }); });
    return out;
  }
  function days(list) {
    var T = todayStr(), out = []; for (var i = 1; i <= 14; i++) {
      var d = E().shift(T, -i), e = DB[d] || {}, done = list.filter(function (x) { return x.d === d; }).sort(function (p, q) { var x = String(p.a.startedAt), y = String(q.a.startedAt); return x < y ? -1 : x > y ? 1 : String(p.a.id) < String(q.a.id) ? -1 : String(p.a.id) > String(q.a.id) ? 1 : 0; })   /* v8-492: gleiche Startzeit → nach Kennung, sonst bekaeme derselbe Tag auf zwei Geraeten zwei verschiedene Eintraege */.map(function (x) { var b = x.c.b, o = { s: b.s, min: Math.round(b.sec / 60) }; if (b.km) o.km = b.km; if (b.hr) o.hr = b.hr; var r = safe(function () { return DB[d].trainRpe[x.a.id].v; }); if (r == null) r = b.rpe; if (r != null) o.rpe = r; return o; });
      var feel = e.testFeel && e.testFeel.v != null ? e.testFeel.v : (e.morning && e.morning.feel != null ? +e.morning.feel : null), pain = safe(function () { return _painOfDay(d); }); if (!done.length && feel == null && pain == null && !DB[d]) continue;
      out.push({ key: 'day|' + d, day: d, body: { done: done, feel: feel, pain: pain, ill: !!(e.morning && e.morning.ill) } });
    } return out;
  }
  /* Neu → outcome, anders als der letzte Stand → correction. Verschwundene Ergebnisse nur dann streichen, wenn der geladene Bestand
     nachweislich so weit zurueckreicht (die App laedt nicht immer alles). Taucht es wieder auf, entsteht die naechste Korrektur. */
  function settle(list, now) {
    var known = {}; S().entries().forEach(function (e) { if (e.kind === 'outcome' || e.kind === 'correction') { var k = known[e.key]; if (!k || k.made_at <= e.made_at) known[e.key] = e; } });
    var rows = [], seen = {}; now.forEach(function (o) { seen[o.key] = 1; var k = known[o.key]; if (!k) rows.push({ kind: 'outcome', key: o.key, day: o.day, body: o.body }); else if (E().canon(k.body) !== E().canon(o.body)) rows.push({ kind: 'correction', key: o.key, day: o.day, prev: k.id, body: o.body }); });
    var have = {}; list.forEach(function (x) { have['result|' + String(x.a.startedAt).slice(0, 16)] = 1; }); var oldest = list.reduce(function (m, x) { var t = String(x.a.startedAt).slice(0, 16); return t < m ? t : m; }, '9999'), pbList = (prof().performance || {}).personalBests;
    Object.keys(known).forEach(function (k) { if (k.slice(0, 7) !== 'result|' || seen[k] || known[k].body.void) return; var hand = k.slice(0, 12) === 'result|hand|'; if (hand ? (Array.isArray(pbList) && O.profileStore) : have[k] || oldest < k.slice(7)) rows.push({ kind: 'correction', key: k, day: known[k].day, prev: known[k].id, body: { void: true } }); });
    return rows;
  }
  function found() { var f = {}, since = setting().since || null; S().entries().forEach(function (e) { if (e.kind === 'finding' && e.key.slice(0, 7) === 'effect|' && (!since || e.day > since)) f[e.body.id] = e.body; }); return f; }
  function rowsOf(list) {
    var L = safe(function () { return O.loadShadow(730); }), n = {}, out = {}; if (!L) return out; list.forEach(function (x) { n[x.d] = (n[x.d] || 0) + 1; });
    Object.keys(L.days).forEach(function (d) { if (d > todayStr()) return; var q = L.days[d], e = DB[d] || {}; out[d] = { runKm: q.impact.km, legSets: O.loadDimensions.scalar(q, 'legs'), hardMin: q.cardio.hardMin, units: n[d] || 0, feel: e.testFeel && e.testFeel.v != null ? +e.testFeel.v : (e.morning && e.morning.feel != null ? +e.morning.feel : null), pain: safe(function () { return _painOfDay(d); }), srpe: q.subjective.srpe, sleep: e.morning && +e.morning.sleepMin > 0 ? +e.morning.sleepMin : null, hrv: e.morning && +e.morning.hrvMs > 0 ? +e.morning.hrvMs : null }; });
    /* long: Lauf im obersten Viertel der eigenen letzten zwoelf Wochen */ Object.keys(out).forEach(function (d) { out[d].long = out[d].runKm > 0 && O.personalEffects ? O.personalEffects.exposed(out, d, 'long_run') === true : false; }); return out;
  }
  function needOf(kms) { var o = {}; kms.forEach(function (km) { var w = 0; for (var q = 0; q <= 20; q++) w = Math.max(w, Calc.goalWeekKmNeed(q * 7, km) || 0); var k = Object.keys(GM_LONG_NEED).sort(function (a, b) { return Math.abs(a - km) - Math.abs(b - km); })[0]; o[km] = [w, GM_LONG_NEED[k]]; }); return o; }
  /* Rennen und Tests der letzten 18 Monate mit Formfaktor: Tempo bei gleichem Puls damals gegen heute, gedaempft (0,7) und auf 12 % begrenzt wie im Leistungsverlauf */
  function formRefs() {
    var T = todayStr(), ob = safe(function () { return O.athlete.observations('running').list.filter(function (o) { return o.q === 'high'; }); }, []) || [], med = function (a, b) { var l = ob.filter(function (o) { return o.date >= a && o.date <= b; }).map(function (o) { return o.v; }); return l.length >= 3 ? E().median(l) : null; }, now = med(E().shift(T, -28), T);
    return E().results(S().entries()).filter(function (r) { return E().RANK[r.src] >= 3 && r.day < T && E().diff(r.day, T) <= 540; }).map(function (r) { var b = E().shift(r.day, 14), t = med(E().shift(r.day, -28), b > T ? T : b), q = now && t ? Math.max(-0.12, Math.min(0.12, (now / t - 1) * 0.7)) : 0; return { km: r.km, min: r.min, date: r.day, form: Math.round(10000 / (1 + q)) / 10000 }; });
  }
  function forecastRun(list) {
    var T = todayStr(), cand = list.filter(function (x) { return E().isCandidate(x.c.b) && x.d <= T; }), st = {}, ids = []; cand.forEach(function (x) { if (!x.c.id) x.c.id = E().idOf('state', 'act', x.c.b); if (!st[x.c.id]) { st[x.c.id] = x.c.b; ids.push(x.c.id); } }); ids.sort();
    var g = safe(function () { return goalOf(); }), gk = g && isRunDistanceGoal(g) && g.distanceKm > 0 ? g.distanceKm : null, kms = [5, 10, 21.1, 42.2]; if (gk && !kms.some(function (k) { return Math.abs(k / gk - 1) < 0.01; })) kms.push(gk);
    var H = _trainHistory() || {}, perf = prof().performance || {}, c = {}; Object.keys(perf.confirmedRefs || {}).sort().forEach(function (k) { c[k] = perf.confirmedRefs[k]; });
    var state = { day: T, hrMax: safe(function () { return O.hfMaxAt(T); }) || null, lthr: safe(function () { return O.lthrAt(T); }) || null, level: safe(function () { return _runLevel(); }) || null, pbs: pbs(), tests: tests(), confirmed: c, races: raceDays(), weeks: (H.weeksKm || []).slice(0, 4).map(n1), long: n1(_longestRunKm(28)) || 0, need: needOf(kms), acts: ids, refs: formRefs(), pace: safe(function () { return n1(O.currentPerf(true).sports.running.thresholdPaceSecPerKm); }) };
    var basis = E().sha256(E().canon([state.hrMax, state.lthr, state.level, state.pbs, state.tests, state.confirmed, state.races, state.refs.map(function (r) { return [r.date, r.km, r.min]; }), ids])).slice(0, 16), last = S().entries().filter(function (e) { return e.kind === 'forecast' && e.key.slice(0, 4) === 'run|'; }).pop(), toRace = g && g.raceDate ? E().diff(T, g.raceDate) : 99;
    if (last && last.body.basis === basis && E().diff(last.day, T) < 7 && !(toRace >= 0 && toRace <= 1 && last.day !== T)) return null;
    var all = S().entries(), since = setting().since || null, models = E().predictTimes({ state: state, acts: st, kms: kms, frozen: frozen(), past: E().pastOf(all, T, since), results: E().results(all), personal: on() }), shown = null;
    if (gk) safe(function () { var x = O.athlete.outlook(g, O.currentPerf(true).sports.running); if (x && x.today) { shown = { times: {} }; shown.times[gk] = { mid: n1(x.today.mid), lo: n1(x.today.lo), hi: n1(x.today.hi) }; } });
    return { states: ids.map(function (k) { return st[k]; }), entry: { kind: 'forecast', key: 'run|' + T, day: T, due: E().shift(T, 35), body: { basis: basis, v: modelKey(), rules: rules(), kms: kms, state: state, models: models, shown: shown } } };
  }
  function forecastDay(rows, F) {
    var T = todayStr(), out = {}, any = false; [['feel', 1, 10], ['pain', 0, 10]].forEach(function (q) { var l = Object.keys(rows).map(function (d) { return { day: d, y: rows[d][q[0]] }; }), p = E().predictDay(l, T, on() ? O.personalEffects.dayEffect(rows, T, F, q[0]) : null, q[1], q[2]); if (p.N != null) { out[q[0]] = p; any = true; } }); var rf = O.recoveryForecast && out.feel ? safe(function () { return O.recoveryForecast.predict(rows, T); }) : null; if (rf) { out.feel.gestern = rf.gestern; out.feel.faust = rf.faust; out.feel.modell = rf.modell; } return any ? { kind: 'forecast', key: 'day|' + T, day: T, due: E().shift(T, 1), body: out } : null;
  }
  function choices() { var m = prof().weekPlanMeta; return m && m.at && (m.source === 'manual_edit' || m.source === 'reset') ? [{ kind: 'choice', key: 'plan|' + m.at, day: String(m.at).slice(0, 10), made_at: m.at, body: { source: m.source } }] : []; }

  /* Einmal je Datenstand. Ergebnisse ZUERST festhalten, dann vorhersagen: so kann eine Vorhersage nie ein Ergebnis desselben Durchlaufs vorwegnehmen,
     und C lernt nur aus Ergebnissen frueherer Tage (pastOf filtert auf < heute). */
  var key = null, rowsMemo = null, list0 = function () { return (_trainHistory() || {}).nowKm || 0; };
  function capture() {
    if (!scope() || !S() || !E() || !O.user || !O.user.id || !O.activityStore || !O.performanceResolver) return 0; var T = todayStr(), e0 = DB[T] || {}, k = [O.user.id, T, _storeRev(), JSON.stringify([e0.testFeel, e0.morning && e0.morning.feel, e0.issues, prof().weekPlanMeta, setting()]), list0()].join('|'); if (k === key) return 0;
    var list = activities(), n = adopt(); n += S().append({ entries: settle(list, results(list).concat(days(list))).concat(choices()) });
    var r = forecastRun(list); if (r) n += S().append({ states: r.states, entries: [r.entry] });
    rowsMemo = rowsOf(list); var F = found(), sk = 'orvia_evidence_study_' + O.user.id, due = localStorage.getItem(sk); if (on() && O.personalEffects && (!due || E().diff(due, T) >= 7)) { var st = O.personalEffects.study({ rows: rowsMemo, today: T, since: setting().since || null, found: F }); n += S().append({ entries: st.news.map(function (x) { return { kind: 'finding', key: 'effect|' + x.id, day: T, body: x }; }) }); localStorage.setItem(sk, T); F = found(); }
    var f = forecastDay(rowsMemo, F); if (f) n += S().append({ entries: [f] }); if (O.shadowLab) n += S().append({ entries: safe(function () { return O.shadowLab.capture(list, rowsMemo); }, []) || [] }); key = k; return n;
  }
  var timer = null;
  function tick() {
    var own = scope(); if (!own || (timer && timer.owner === own)) return;
    var task = timer = { owner: own };
    setTimeout(function () {
      if (timer !== task) return;
      timer = null;
      if (scope() !== own) return;
      S().open().then(function (ok) {
        if (!ok || scope() !== own) return;
        var n = safe(capture, 0);
        if (scope() === own && (n || S().status().phase === 'idle')) S().sync();
      });
    }, 1500);
  }
  function report() {
    var list = activities(), rows = rowsOf(list), runs = list.filter(function (x) { return x.a.sportId === 'running' && x.d >= E().shift(todayStr(), -56); }), es = S().entries(), F = found();
    var rep = O.evidenceReport.build({ entries: es, states: S().states(), today: todayStr(), effects: on() ? O.personalEffects.study({ rows: rows, today: todayStr(), since: setting().since || null, found: F }) : null, frozen: frozen(), v: modelKey(), runs: runs.length, noStream: runs.filter(function (x) { return !((x.a.metrics || {}).streams || {}).heart_rate; }).length, ftpTests: es.filter(function (e) { return e.kind === 'outcome' && /^result\|ftp/.test(e.key); }).length }); rep.lab = O.shadowLab ? O.shadowLab.report(list, rows) : null; return rep;
  }
  function replay() { return O.evidenceReport.replay({ entries: S().entries(), states: S().states(), frozen: frozen(), v: modelKey() }); }
  /* Personalisierung aus/ein, Gelerntes zuruecksetzen. Die Aufzeichnung bleibt: sie ist der Nachweis. */
  function setLearning(p) { var P = prof(); P.performance = P.performance || {}; P.performance.learning = Object.assign({}, P.performance.learning, p, { at: new Date().toISOString() }); key = null; if (typeof saveProfile === 'function') saveProfile(); }
  O.evidenceLog = { activities: activities, rows: function () { return rowsOf(activities()); }, lift: lift, note: note, tick: tick, capture: capture, report: report, replay: replay, isOn: on, setOff: function (v) { setLearning({ off: !!v }); }, resetLearned: function () { setLearning({ since: todayStr() }); }, exportAll: function () { if (!O.user || !O.user.id || (O.evidenceStore.status().uid !== O.user.id)) return null; return { schema: 'evidence@1', at: new Date().toISOString(), entries: S().entries(), states: S().states() }; },
    /* v8-494: owner = Konto, das den Dialog geoeffnet hat. Geraeumt wird nur dessen Journal, nie das des inzwischen angemeldeten Kontos. */
    wipe: function (owner) { return S().wipe(owner).then(function (r) { if (r.ok && r.code !== 'server_only' && owner && O.user && O.user.id === owner) { try { localStorage.removeItem(PLAN_JOURNAL_KEY + '_' + owner); localStorage.setItem('orvia_evidence_adopted_' + owner, new Date().toISOString()); } catch (_) { } key = null; } return r; }); }, FROZEN: FROZEN };
})();
