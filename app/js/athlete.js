/* ============================================================
   ORVIA · athlete (v8-477) — Anbindung von engine/athlete-model: Daten sammeln, Verlauf fuehren, Karte zeichnen
   Gespeichert wird nur Abgeleitetes: PROFILE.performance.epochs (Leistungswerte mit Gueltigkeit), .forecastLog (Prognosen zum
   spaeteren Abgleich), .watchLog (Schwellenwerte der Uhr mit Datum). Schluessel je Eintrag, damit zwei Geraete sich ergaenzen.
   Geplante Einheiten werden nirgends als Aktivitaet geschrieben. Beschwerden, Krankheit und Umfang regeln weiter intensity-gate
   und run-week-model — dieses Modul liest deren Wochen und aendert sie nie.
   ============================================================ */
(function () {
  var O = window.ORVIA = window.ORVIA || {}, M = function () { return O.athleteModel; };
  var P = function () { return (typeof PROFILE !== 'undefined' && PROFILE) || null; };
  var addD = function (d, n) { return new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10); };
  var diff = function (a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); };
  function perfStore() { var p = P(); if (!p) return null; p.performance = p.performance || {}; return p.performance; }

  /* Pulsbezug: bleibt innerhalb einer Reihe gleich, sonst waeren alte und neue Werte nicht vergleichbar. */
  function refs(sport) {
    var e = perfStore(), cur = e && e.epochs ? M().at(e.epochs, sport, todayStr()) : null; if (cur && cur.c && cur.c.max) return cur.c;
    var max = null, rest = null; try { var h = O.sourceContract.hfMax(P()); max = h && h.value; } catch (_) { }
    try { rest = P().rhrBaseline || (gmMetric('resting_hr') || {}).value || null; } catch (_) { }
    return max > 120 && rest > 25 ? { max: Math.round(max), rest: Math.round(rest) } : null;
  }
  var _obs = null;
  function observations(sport) {
    var c = refs(sport), key = _storeRev() + '|' + todayStr() + '|' + JSON.stringify(c); if (_obs && _obs.key === key && _obs[sport]) return _obs[sport];
    if (!_obs || _obs.key !== key) _obs = { key: key };
    var out = [], skip = {}, st = O.activityStore, tz = 'UTC', from = addD(todayStr(), -400); try { tz = O.profileStore.effectiveTimezone() || tz; } catch (_) { }
    (st && st.listActivities ? st.listActivities() : []).forEach(function (a) {
      if (!a || a.sportId !== sport || (a.status && a.status !== 'completed') || (st.isTombstoned && st.isTombstoned(a))) return;
      var d = O.activityConfig.dayOfActLocal(a, tz); if (!d || d < from || d > todayStr()) return; var s = a.summary || {}, m = a.metrics || {};
      if (DB[d] && DB[d].morning && DB[d].morning.ill) { skip.ill = (skip.ill || 0) + 1; return; }   /* krank: Puls nicht vergleichbar */
      var r = M().efficiency({ date: d, sport: sport, durSec: a.durationSeconds || 0, streams: m.streams || null, avgHr: s.avgHr, distM: s.distanceM || (s.distanceKm || 0) * 1000, elevM: s.elevationM, avgPower: s.avgPowerW,
        indoor: /treadmill|indoor_running|laufband/i.test(String((m.garmin && m.garmin.type_key) || '') + ' ' + String(s.name || a.title || '')) }, c || {});
      if (r.v) out.push(r); else skip[r.skip] = (skip[r.skip] || 0) + 1;
    });
    out.sort(function (x, y) { return x.date < y.date ? -1 : 1; }); return (_obs[sport] = { list: out, skip: skip, c: c });
  }

  /* Schwellenwerte der Uhr mit Datum merken (hoechstens 24 je Art). */
  function noteWatch(S, id) {
    var m = null; try { m = gmMetric(id); } catch (_) { } if (!m || !(m.value > 0) || !m.metricDate) return false;
    S.watchLog = S.watchLog || {}; var k = id + '|' + m.metricDate; if (S.watchLog[k]) return false; S.watchLog[k] = { id: id, date: m.metricDate, value: Math.round(m.value * 10) / 10 };
    var l = Object.keys(S.watchLog).filter(function (x) { return S.watchLog[x].id === id; }).sort(); while (l.length > 24) delete S.watchLog[l.shift()]; return true;
  }
  function watch(S, id) { return Object.keys(S.watchLog || {}).map(function (k) { return S.watchLog[k]; }).filter(function (x) { return x && x.id === id; }); }
  function put(S, e) { S.epochs = S.epochs || {}; S.epochs[e.sport + '|' + e.from + '|' + (e.seq || 0)] = e; }

  /* Einmal je Datenstand: Verlauf fortschreiben. Derselbe Datenstand ergibt beim zweiten Mal nichts Neues. */
  var _tickKey = null;
  function tick() {
    try {
      var S = perfStore(), gk = ''; try { gk = _runGoals().map(function (g) { return g.raceDate; }).join() + (O.sourceContract.hfMax(P()) || {}).value; } catch (_) { } if (!S || !M() || !O.performanceResolver || !O.user || !O.user.id) return false;
      var key = [O.user.id, _storeRev(), todayStr(), gk, perfKey(), (gmMetric('lactate_threshold_pace') || {}).metricDate].join('|'); if (key === _tickKey) return false;
      var T = todayStr(), ch = noteWatch(S, 'lactate_threshold_pace'); ch = noteWatch(S, 'lactate_threshold_hr') || ch; ch = noteRaces(S, T) || ch;
      var hx = null; try { hx = hfNow(); } catch (_) { } var h0 = M().at(S.epochs, 'hfmax', T); if (hx && (!h0 || h0.value !== hx.value)) { put(S, { sport: 'hfmax', value: hx.value, from: h0 ? T : hx.from, made: T, why: 'profile', open: !h0 && hx.open, before: h0 ? null : hx.before }); ch = true; }
      /* ohne Verlauf, also die reine Messung */
      var raw = O.performanceResolver.resolveAll(Object.assign({}, P(), { performance: Object.assign({}, S, { epochs: null }) }), { today: T, activities: O.activityStore.listActivities() }).sports;
      var ref = { running: raw.running.ok && raw.running.reference.source !== 'self_report' ? { value: raw.running.thresholdPaceSecPerKm, date: raw.running.reference.date, strong: raw.running.confidence === 'strong' } : null,
        cycling: raw.cycling.ok && raw.cycling.ftpWatts ? { value: raw.cycling.ftpWatts, date: raw.cycling.confidence === 'strong' ? O.performanceResolver.cyclingInput(P(), { today: T }).test.date : null, strong: raw.cycling.confidence === 'strong', manual: true } : null,
        swimming: raw.swimming.ok ? { value: raw.swimming.cssSecPer100, date: raw.swimming.confidence === 'strong' ? O.performanceResolver.swimmingInput(P(), { today: T }).test.date : null, strong: raw.swimming.confidence === 'strong', manual: true } : null };
      ['running', 'cycling', 'swimming'].forEach(function (sp) {
        for (var i = 0; i < 3; i++) {
          var o = sp === 'swimming' ? { list: [], c: null } : observations(sp);
          var n = M().advance({ sport: sp, today: T, epochs: S.epochs, ref: ref[sp], watch: sp === 'running' ? watch(S, 'lactate_threshold_pace') : [], obs: o.list, c: o.c, faster: sp === 'cycling' ? 'high' : 'low' });
          if (!n) break; put(S, n); ch = true;
        }
      });
      /* Schwellenpuls: gilt ab dem Tag der Messung, kleine Schwankungen (unter 3) zaehlen nicht. */
      watch(S, 'lactate_threshold_hr').sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (w) {
        var c = M().at(S.epochs, 'lthr', w.date), first = !c; if (!(w.value > 100 && w.value < 210) || (!first && (w.date <= c.from || Math.abs(w.value - c.value) < 3))) return;
        put(S, { sport: 'lthr', value: w.value, from: w.date, made: T, why: 'watch' }); ch = true;
      });
      _tickKey = key;
      if (logForecast(S, T)) ch = true;
      if (ch) { if (typeof _trainHistMemo !== 'undefined') _trainHistMemo = null; if (typeof saveProfile === 'function') saveProfile(); }
      return ch;
    } catch (e) { console.warn('[ORVIA] Leistungsverlauf nicht fortgeschrieben', e); return false; }
  }
  /* Schwellenpuls, der an diesem Tag galt; null = kein Verlauf. Aelter als 180 Tage: lieber HFmax (dieselbe Regel wie bisher). */
  O.lthrAt = function (date) { try { var S = (P() || {}).performance, d = date || todayStr(); if (S && S.epochs && M().sorted(S.epochs, 'lthr').length) { var e = M().at(S.epochs, 'lthr', d); return e && diff(e.from, d) <= 180 ? e.value : null; }
    return O.lthrBpm && (!O.lthrFrom || d >= O.lthrFrom) ? O.lthrBpm : null; } catch (_) { return null; } };   /* vor der ersten Messung: unbekannt, dann gilt HFmax */
  /* v8-479: HFmax gilt ab dem Tag, an dem sie eingetragen oder gemessen wurde. Davor die Schaetzung aus dem Alter, sonst unbekannt (null).
     undefined = kein Profil, dann entscheidet der Aufrufer. */
  function hfNow() { var r = O.sourceContract.hfMax(P()); if (!r || !(r.value > 120)) return null; var est = r.source === 'derived_estimate', a = P().age, u = String(r.updatedAt || '').slice(0, 10), T = todayStr();
    return { value: r.value, open: est, from: est ? T : (/^\d{4}-\d\d-\d\d$/.test(u) && u <= T ? u : T), before: est ? null : (a > 0 ? Math.round(208 - 0.7 * a) : null) }; }
  O.hfMaxAt = function (date) { try { if (!P() || !date) return undefined; var S = P().performance || {}, l = S.epochs ? M().sorted(S.epochs, 'hfmax') : [], f = l[0] || hfNow(); if (!f) return undefined;
    var e = l.length ? M().at(S.epochs, 'hfmax', date) : (date >= f.from ? f : null); return e ? e.value : f.open ? f.value : (f.before || null); } catch (_) { return undefined; } };
  /* Rennen merken (14 Tage vorher bis 21 Tage danach). Verschobene kuenftige Termine verschwinden, vergangene bleiben. */
  function noteRaces(S, T) {
    var L = S.raceLog = S.raceLog || {}, c = false, g = _runGoals(), on = {}; g.forEach(function (x) { on[x.raceDate] = 1; var a = diff(T, x.raceDate); if (a <= 14 && a >= -21 && !L[x.raceDate]) { L[x.raceDate] = { date: x.raceDate, km: x.distanceKm }; c = true; } });
    Object.keys(L).forEach(function (d) { if (d > T && !on[d]) { delete L[d]; c = true; } }); return c;
  }

  /* Stand an einem Tag aus den Laeufen der 28 Tage davor — ungeglaettet, nur mit drei belastbaren Laeufen. */
  function measuredAt(S, d) {
    var e = M().at(S.epochs, 'running', d), l = observations('running').list.filter(function (o) { var a = diff(o.date, d); return o.q === 'high' && a >= 0 && a < 28; }); if (!e || !(e.eff > 0) || l.length < M().MIN_N) return null;
    var v = l.map(function (o) { return o.v; }).sort(function (a, b) { return a - b; }), m = v[v.length >> 1]; return e.value * e.eff / m;
  }

  /* Alles fuer die Karte. Liest die geplanten Wochen (runWeek), schreibt nichts. */
  function outlook(goal, runPerf) {
    var S = perfStore(), A = M(); if (!S || !A || !goal || !(goal.distanceKm > 0) || !runPerf || !runPerf.ok || !(runPerf.thresholdPaceSecPerKm > 0)) return null;
    var T = todayStr(), km = goal.distanceKm, H = _trainHistory(), ob = observations('running'), cur = A.at(S.epochs, 'running', T), pace = runPerf.epoch ? runPerf.epoch.value : runPerf.thresholdPaceSecPerKm;
    var tr = A.trend(ob.list, { today: T, eff: cur && cur.eff }), own = A.fade(runPerf.references), N = goal.raceDate && goal.raceDate >= T ? _weekOffOf(goal.raceDate) : null, weeks = [], pk = 0, lg = 0;
    if (N != null && N > 60) N = null;
    for (var i = 0; i <= (N == null ? 12 : N); i++) { var w = runWeek(i); weeks.push({ km: (w && w.weekKm) || 0, phase: w && w.phase }); pk = Math.max(pk, (w && w.weekKm) || 0); lg = Math.max(lg, (w && w.longKm) || 0); }
    var need = 0; for (var q = 0; q <= 20; q++) need = Math.max(need, Calc.goalWeekKmNeed(q * 7, km) || 0); var nl = GM_LONG_NEED[Object.keys(GM_LONG_NEED).sort(function (a, b) { return Math.abs(a - km) - Math.abs(b - km); })[0]];
    var wk = (H && H.weeksKm) || [], long = _longestRunKm(28) || 0, plan = Math.max(1, ((runWeek(0) || {}).count) || 3), adh = [0, 1, 2, 3].reduce(function (s, x) { return s + Math.min(1, ((H && H.weeksN[x]) || 0) / plan); }, 0) / 4;
    var G = O.intensityGate, C = H && G && G.complaints ? G.complaints({ today: T, pain: H.pain, constraints: H.constraints }) : null, ill = _illnessNow(), last = H && H.runDays.length ? H.runDays.slice().sort().pop() : null, gap = last ? diff(last, T) : 99;
    var block = ill ? 'ill' : C && (C.lock || C.recent) ? 'pain' : gap > 14 ? 'pause' : null;
    var ck = A.check(S.forecastLog, 'running', T, function (d) { return measuredAt(S, d); });
    var band = runPerf.confidence === 'strong' ? 4 : runPerf.confidence === 'moderate' ? 5 : 8; if (runPerf.ageRatio > 1) band += 2; if (tr.status === 'unknown' || !tr.confident) band += 2; if (gap > 14) band += 2;
    var pr = A.project({ pace: pace, level: _runLevel(), weeks: weeks, adherence: adh, response: ck.response, blocked: !!block, declined: tr.confident && tr.status === 'declined', bandPct: band });
    var now = A.ready(Math.max.apply(null, wk.slice(0, 4).concat(0)), need, long, nl), end = A.ready(Math.max(Math.max.apply(null, wk.slice(0, 4).concat(0)), pk * Math.max(adh, 0.5)), need, Math.max(long, lg * Math.max(adh, 0.5)), nl), best = A.ready(pk, need, lg, nl), z = pr[pr.length - 1];
    if (own) { var kd = {}, tz = 'UTC'; try { tz = O.profileStore.effectiveTimezone() || tz; } catch (_) { }   /* Vorbereitung in den acht Wochen vor dem damaligen Rennen */
      O.activityStore.listActivities().forEach(function (a) { var d = a && a.sportId === 'running' && a.summary && O.activityConfig.dayOfActLocal(a, tz), b = d ? diff(d, own.date) : 0; if (b > 0 && b <= 56) kd[d] = Math.max(kd[d] || 0, a.summary.distanceKm || 0); });
      var ds = Object.keys(kd); if (ds.length >= 4) { var ww = [0, 0, 0, 0, 0, 0, 0, 0], ll = 0; ds.forEach(function (d) { ww[Math.floor((diff(d, own.date) - 1) / 7)] += kd[d]; ll = Math.max(ll, kd[d]); }); own.ready = A.ready(Math.max.apply(null, ww), need, ll, nl); } }
    var rt = function (p, r) { return A.raceTime(p, km, r, own); }, u0 = band / 200, u = Math.sqrt(u0 * u0 + Math.pow(A.raceSpread(km), 2)), ux = u - u0;   /* v8-485: Unsicherheit der Form UND Tagesform des einzelnen Rennens */
    return { km: km, target: goal.targetMin || null, date: N != null ? goal.raceDate : null, pace: pace, weeks: weeks, proj: pr, trend: tr, obs: ob, epoch: cur, block: block, adherence: adh, check: ck, own: own, floor: !!(runPerf.reference && /hard_workout|long_run/.test(runPerf.reference.source)), band: band, gapDays: gap,
      today: { mid: rt(pace, now), lo: rt(pace * (1 - u), now), hi: rt(pace * (1 + u), now) }, race: N != null ? { mid: rt(z.mid, end), lo: rt(z.lo * (1 - ux), best), hi: rt(z.hi * (1 + ux), Math.min(now, end)) } : null, ready: { now: now, end: end } };
  }
  /* Woechentlich eine Vier-Wochen-Prognose ablegen; verglichen wird sie erst, wenn der Stichtag vorbei ist. */
  function logForecast(S, T) {
    var g = null; try { g = goalOf(); } catch (_) { } if (!g || !isRunDistanceGoal(g) || !S.epochs || !O.athleteModel.at(S.epochs, 'running', T)) return false;
    S.forecastLog = S.forecastLog || {}; var ks = Object.keys(S.forecastLog).sort(), l = ks.length ? S.forecastLog[ks[ks.length - 1]] : null; if (l && diff(l.made, T) < 7) return false; if (!measuredAt(S, T)) return false;
    var perf = O.performanceResolver.resolveAll(P(), { today: T, activities: O.activityStore.listActivities() }).sports.running, x = outlook(g, perf), f = x && x.proj[4]; if (!f) return false;
    var r = function (v) { return Math.round(v * 10) / 10; }, m0 = measuredAt(S, T), k = m0 / x.pace; S.forecastLog[T] = { sport: 'running', made: T, due: addD(T, 28), from: r(m0), lo: r(f.lo * k), mid: r(f.mid * k), hi: r(f.hi * k) };
    while (ks.length > 51) delete S.forecastLog[ks.shift()]; return true;
  }

  /* Inhalt, nicht Laenge: 54:30 → 50:00 ist gleich lang und muss trotzdem sofort wirken (v8-479). */
  function perfKey() { var p = P() || {}, S = p.performance || {}; return JSON.stringify([S.personalBests || 0, S.tests || 0, S.epochs || 0, S.confirmedRefs || 0, S.raceLog || 0, S.ftp || 0 /* v8-483: eine neue FTP wirkte erst nach der naechsten Aktivitaet */, (p.sports || []).map(function (s) { return [s.sportId, s.level, s.fields || 0, s.ftp, s.thresholdHr, s.pace100]; })]); }
  /* Aktuelles Leistungsbild, ueberall dasselbe: nicht das vom letzten Zeichnen des Plans. */
  var _cp = null, _cpBusy = false;
  O.currentPerf = function (passive) {   /* passive (v8-481): nur lesen, Leistungsverlauf nicht fortschreiben */
    try { if (!passive && !_cpBusy) { _cpBusy = true; try { tick(); } finally { _cpBusy = false; } }
      var key = [_storeRev(), todayStr(), perfKey()].join('|'); if (_cp && _cp.key === key) return _cp.v; _cp = { key: key, v: O.performanceResolver.resolveAll(P(), { today: todayStr(), activities: O.activityStore.listActivities() }) }; return _cp.v; } catch (_) { return null; }
  };
  /* Trainingszonen aus der gemessenen Leistung (Form wie Calc.paceZones). null = keine Messung, dann keine Pace. */
  var _pz = null;
  O.currentPaceZones = function () {
    try { var all = O.currentPerf(), r = all && all.sports.running; if (!r) return null; if (_pz && _pz.r === r) return _pz.v; _pz = { r: r, v: r && r.ok && r.halfMarathonEquivalentMin > 0 ? Calc.paceZones(21.0975, r.halfMarathonEquivalentMin) : null }; return _pz.v; } catch (_) { return null; }
  };

  var t = function (k, v) { return gmEsc(_uiT('ui.' + k, v)); }, hm = function (min) { return gmGoalForecastMin(min); }, pc = function (s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, dm = function (d) { return d.slice(8) + '.' + d.slice(5, 7) + '.'; };
  function chart(x) {
    var T = todayStr(), back = 84, f = x.proj, n = f.length - 1, W = 320, H = 132, L = 34, R = 8, top = 8, bot = 20, tot = back + n * 7, X = function (d) { return Math.round((L + (d + back) / tot * (W - L - R)) * 10) / 10; };
    var S = perfStore(), E = M().sorted(S.epochs, 'running'), pts = x.epoch && x.epoch.eff ? x.obs.list.filter(function (o) { return o.q === 'high' && diff(o.date, T) <= back; }).map(function (o) { return { d: -diff(o.date, T), p: x.epoch.value * x.epoch.eff / o.v }; }) : [];
    var ys = [f[0].mid, f[n].lo, f[n].hi, f[0].lo, f[0].hi].concat(pts.map(function (p) { return p.p; }), E.filter(function (e) { return diff(e.from, T) <= back; }).map(function (e) { return e.value; })), lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), pad = (hi - lo) * 0.08 + 2; lo -= pad; hi += pad;
    var Y = function (p) { return Math.round((top + (p - lo) / (hi - lo) * (H - top - bot)) * 10) / 10; }, line = [], v = M().at(S.epochs, 'running', addD(T, -back)) || { value: x.pace }, pv = v.value;
    line.push([X(-back), Y(pv)]); E.forEach(function (e) { var d = -diff(e.from, T); if (d > -back && d <= 0) { line.push([X(d), Y(pv)]); pv = e.value; line.push([X(d), Y(pv)]); } }); line.push([X(0), Y(pv)]);
    var J = function (a) { return a.map(function (p) { return p.join(','); }).join(' '); }, F = function (k) { return f.map(function (w) { return [X(w.n * 7), Y(w[k])]; }); };
    var grid = [lo + pad, (lo + hi) / 2, hi - pad].map(function (p) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(p) + '" y2="' + Y(p) + '" class="am-g"/><text x="' + (L - 5) + '" y="' + (Y(p) + 3.5) + '" text-anchor="end">' + pc(p) + '</text>'; }).join('');
    return '<svg class="am-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + t('am_aria', { a: pc(x.pace), b: pc(f[n].lo), c: pc(f[n].hi) }) + '">' + grid + '<polygon class="am-band" points="' + J(F('lo').concat(F('hi').reverse())) + '"/><line class="am-now" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + top + '" y2="' + (H - bot) + '"/>' +
      pts.map(function (p) { return '<circle class="am-dot" cx="' + X(p.d) + '" cy="' + Y(p.p) + '" r="2.5"/>'; }).join('') + '<polyline class="am-line" points="' + J(line) + '"/><polyline class="am-mid" points="' + J(F('mid')) + '"/>' +
      '<text x="' + L + '" y="' + (H - 5) + '">' + dm(addD(T, -back)) + '</text><text x="' + X(0) + '" y="' + (H - 5) + '" text-anchor="middle">' + t('am_heute') + '</text><text x="' + (W - R) + '" y="' + (H - 5) + '" text-anchor="end">' + dm(x.date || addD(T, n * 7)) + '</text></svg>';
  }
  /* Karte „Leistung": heute, zum Termin, Wunsch — drei verschiedene Dinge, nie vermischt. */
  function card(goal, runPerf, extra) {
    var x = null; try { x = outlook(goal, runPerf); } catch (e) { console.warn('[ORVIA] Leistungsausblick', e); } if (!x || !x.proj || !(x.today.mid > 0)) return '';
    var row = function (l, b, s, c) { return '<div class="am-r' + (c ? ' ' + c : '') + '"><span>' + l + '</span><b>' + b + '</b><small>' + s + '</small></div>'; }, tr = M().trend(x.obs.list, { today: todayStr() }), sp = function (a) { return t('am_spanne', { a: hm(a.lo), b: hm(a.hi) }); };
    var wish = x.target ? row(t('am_wunsch'), gmEsc(hm(x.target)), x.race ? t(x.target >= x.race.mid ? 'am_w_drin' : x.target >= x.race.lo ? 'am_w_rand' : 'am_w_weit') : '') : '';
    var nh = x.obs.list.filter(function (o) { return o.q === 'high' && diff(o.date, todayStr()) < 28; }).length, weak = tr.status !== 'unknown' && !tr.confident, form = weak ? t('am_f_hinweis', { n: Math.min(nh, M().MIN_N), m: M().MIN_N }) : tr.status === 'unknown' ? t('am_f_unknown', { n: Math.min(nh, M().MIN_N), m: M().MIN_N }) : t('am_f_' + tr.status, { p: fmtDe(Math.abs(Math.round(tr.change * 1000) / 10)), n: tr.n }), unsure = x.gapDays > 14 ? 'pause' : tr.status === 'unknown' || weak || !x.obs.c ? 'wenig' : runPerf.ageRatio > 1 ? 'alt' : null;
    var E = M().sorted(perfStore().epochs, 'running').filter(function (e) { return e.why !== 'anchor'; }).slice(-5).reverse(), ck = x.check;
    var det = [t('am_d_heute', { p: pc(x.pace) }), x.own ? t('am_d_eigen', { a: fmtDe(x.own.short), b: fmtDe(Math.round(x.own.long * 10) / 10) }) : t('am_d_ausdauer'), t('am_d_termin'), ck.done ? t('am_d_check', { n: ck.done, k: ck.inside }) : t('am_d_check0')];
    return '<div class="card am-card"><div class="ctitle"><div class="l">' + t('am_titel', { km: fmtDe(Math.round(x.km * 10) / 10) }) + '</div></div><div class="am-t">' + row(t('am_heute_l'), gmEsc(hm(x.today.mid)), sp(x.today)) + (x.race ? row(t('am_termin_l', { d: dm(x.date) }), gmEsc(hm(x.race.mid)), sp(x.race), 'am-hi') : '') + wish + '</div>' +
      '<div class="am-c">' + t('am_chart') + '</div>' + chart(x) + '<div class="am-k"><span><i class="k1"></i>' + t('am_k_mess') + '</span><span><i class="k2"></i>' + t('am_k_prog') + '</span><span><i class="k3"></i>' + t('am_k_span') + '</span></div>' +
      (runPerf.pending || []).slice(0, 1).map(function (q) { return '<div class="am-s am-b">' + t('ref_offen', { km: fmtDe(Math.round(q.distanceKm * 10) / 10), t: gmFmtSecHMS(q.durationMin * 60), d: q.date ? dm(q.date) : '—' }) + ' <span class="edit" role="button" tabindex="0" data-ref="' + gmEsc(q.key) + '" onclick="ORVIA.athlete.confirmRef(this.dataset.ref)" onkeydown="if(event.key===\'Enter\')this.click()">' + t('ref_ok') + '</span></div>'; }).join('') + (x.floor ? '<div class="am-s">' + t('am_floor') + '</div>' : '') + '<div class="am-s"><b>' + t('am_form') + '</b> ' + form + '</div>' + (x.block ? '<div class="am-s am-b">' + t('am_block_' + x.block) + '</div>' : '') + (unsure && x.block !== 'pause' ? '<div class="am-s">' + t('am_unsicher_' + unsure) + '</div>' : '') + (extra || '') +
      '<details class="fc-more"><summary>' + t('so_rechnung') + '</summary><div>' + det.map(function (s) { return '<p>' + s + '</p>'; }).join('') + (E.length ? '<p><b>' + t('am_verlauf') + '</b></p>' + E.map(function (e) { return '<p>' + t('am_ab', { d: dm(e.from) + e.from.slice(2, 4), p: pc(e.value), w: _uiT('ui.am_why_' + e.why) }) + '</p>'; }).join('') : '') + '</div></details></div>';
  }
  /* Vorlaeufiger Bereich der Schwellenpace in Planwoche n — nur Text, keine Vorgabe. */
  function weekPace(n) {
    try { var g = goalOf(), cp = O.currentPerf(), rp = cp && cp.sports.running, x = isRunDistanceGoal(g) ? outlook(g, rp) : null, w = x && x.proj[n]; return w ? { a: pc(w.lo), b: pc(w.hi) } : null; } catch (_) { return null; }
  }
  /* Leistungsbild, das an einem Tag galt — fuer bereits Absolviertes. */
  function perfAt(date) { try { return O.performanceResolver.resolveAll(P(), { today: todayStr(), at: date, activities: O.activityStore.listActivities() }).sports; } catch (_) { return null; } }

  function confirmRef(k) { var S = perfStore(); if (!S || !k) return; S.confirmedRefs = S.confirmedRefs || {}; S.confirmedRefs[k] = todayStr(); if (typeof saveProfile === 'function') saveProfile(); _tickKey = null; try { renderGMPlan(); } catch (_) { } }

  O.athlete = { confirmRef: confirmRef, tick: tick, outlook: outlook, card: card, observations: observations, perfAt: perfAt, weekPace: weekPace, measuredAt: function (d) { return measuredAt(perfStore(), d); } };

  /* v8-484 · SCHATTENBETRIEB der getrennten Belastungen (engine/load-dimensions). Liest nur, speichert nichts, wird von keiner Planung und
     keiner Ansicht aufgerufen. In der Konsole: ORVIA.loadShadow() → { days, summary, evaluation }. */
  O.loadShadow = function (back) {
    var L = O.loadDimensions, AC = O.activityConfig, GV = O.gymVolume, SP = O.strengthProgression, st = O.activityStore; if (!L || !AC || !st) return null;
    var tz = 'UTC', T = todayStr(), by = {}, days = {}, feel = {}; try { tz = O.profileStore.effectiveTimezone() || tz; } catch (_) { }
    st.listActivities().forEach(function (a) { if (!a || (st.isTombstoned && st.isTombstoned(a)) || (a.status && a.status !== 'completed')) return; var d = AC.dayOfActLocal(a, tz); if (d) (by[d] = by[d] || []).push(a); });
    for (var n = back || 120; n >= 0; n--) {
      var d = addD(T, -n), e = DB[d] || {}, gym = (by[d] || []).filter(function (a) { return a.sportId === 'gym'; }), u = [];
      AC.dailyLoadUnits(by[d] || [], e.sessions || {}).units.forEach(function (x) {
        if (x.kind === 'legacy_session' && x.ambiguity === 'possible_duplicate') return;
        var sets = null; if (x.sportId === 'gym') { var a = gym.shift(), ex = a && Array.isArray(a.workoutSnapshot) && a.workoutSnapshot.length ? a.workoutSnapshot : null; if (ex && GV && GV.musclesFor) { sets = []; ex.forEach(function (q) { var m = GV.musclesFor(q), ok = (q.sets || []).filter(GV.isCountable), c = {}; if (!m) return; Object.keys(m).forEach(function (g) { c[g] = GV.coeffOf(m[g]); }); var R = ok.map(function (s) { return SP && SP.rirOf ? SP.rirOf(s) : null; }); sets.push({ muscles: c, n: ok.length, effortKnown: R.filter(function (v) { return v != null; }).length, nearFailure: R.filter(function (v) { return v != null && v <= 1; }).length }); }); } }
        u.push({ sportId: x.sportId, minutes: x.minutes, distKm: x.distKm, rpe: x.rpeSource === 'measured' || x.loadBasis === 'srpe_measured' ? x.rpe : null, hard: x.runIntensity || x.cardioIntensity || null, title: x.title || '', sets: sets }); });
      var P0 = [e.morning && e.morning.knee].concat(Object.keys(e.issues || {}).map(function (k) { return e.issues[k]; })).map(Number).filter(function (v) { return v > 0; });
      days[d] = L.day({ units: u, pain: P0.length ? Math.max.apply(null, P0) : null }); feel[d] = e.testFeel && e.testFeel.v != null ? +e.testFeel.v : null;
    }
    return { shadow: true, days: days, summary: L.summary({ today: T, days: days }), evaluation: L.evaluate({ days: days, outcome: feel }) };
  };
})();
