/* ============================================================
   ORVIA · engine/season-plan (v8-487) — Saison ueber mehrere Wettkaempfe und Sportarten, rollierend, SCHATTENBETRIEB
   build(i) → { weeks:[{ n, monday, phase, goal, km, longKm, minutes:{ running, cycling, swimming, gym }, total, cut }], goals:[{ id, verdict, … }], notes }
     i: { today, level, weeksKm:[letzte, …], longest30, gap (return-model), runsPerWeek, sessions:{ running, cycling, swimming, gym }, hours (verfuegbar je Woche),
          paceSec (Schwelle heute) , perfSure ('strong'|'moderate'|…), blocked, goals:[{ id, sport:'running'|'triathlon', km, date, targetMin }] }
   LAUFUMFANG kommt Woche fuer Woche aus run-week-model (dieselben Grenzen wie im Plan), der Einstieg wahlweise aus der alten Regel oder return-model.
   PHASEN rueckwaerts vom Termin: Rennwoche, Tapering (2, ab 15 km 3 Wochen), Spitze 4, Aufbau 8, davor Basis; nach jedem Rennen Erholung nach race-recovery.
   ANTEILE der anderen Sportarten je Phase: MIX. Das sind PRODUKTREGELN ohne Studienbeleg [HEURISTIK]; sie sagen nur, worauf der Schwerpunkt liegt.
   ZIELZEIT aendert nichts am Plan. Sie wird nur gegen das geprueft, was die heutige Leistung und die uebliche Entwicklung hergeben. Ohne Leistungsbeleg: 'unknown'.
   Die Woche ist nie laenger als die verfuegbare Zeit: gekuerzt wird zuerst Rad, dann Kraft, dann Schwimmen, zuletzt Laufen. PUR.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'season-plan@1', DAY = 864e5;
  var tie = function (a, b) { var x = JSON.stringify(a, Object.keys(a || {}).sort()), y = JSON.stringify(b, Object.keys(b || {}).sort()); return x < y ? -1 : x > y ? 1 : 0; };   /* v8-492: gleiche Sortierschluessel ergeben auf jedem Geraet dieselbe Reihenfolge (vorher lieferte der Vergleich bei Gleichstand fuer beide Richtungen dasselbe Vorzeichen: das Ergebnis hing von der Sortierroutine des Browsers ab) */
  /* Anteil an der ueblichen Wochenzeit je Sportart */
  var MIX = { running: { base: { cycling: 1, swimming: 1, gym: 1 }, build: { cycling: 0.8, swimming: 1, gym: 0.85 }, peak: { cycling: 0.6, swimming: 0.8, gym: 0.6 }, taper: { cycling: 0.4, swimming: 0.6, gym: 0.35 }, race: { cycling: 0.2, swimming: 0.4, gym: 0 }, recovery: { cycling: 0.5, swimming: 1, gym: 0.5 }, free: { cycling: 1, swimming: 1, gym: 1 } },
    triathlon: { base: { cycling: 1.2, swimming: 1.5, gym: 0.8 }, build: { cycling: 1.6, swimming: 1.8, gym: 0.5 }, peak: { cycling: 1.9, swimming: 1.8, gym: 0.35 }, taper: { cycling: 0.9, swimming: 1, gym: 0.2 }, race: { cycling: 0.3, swimming: 0.4, gym: 0 }, recovery: { cycling: 0.5, swimming: 0.8, gym: 0.5 }, free: { cycling: 1, swimming: 1, gym: 1 } } };
  var MIN_PER = { cycling: 60, swimming: 45, gym: 60 }, CUT = ['cycling', 'gym', 'swimming', 'running'], TRI_RUN = 0.35, EASY = 1.28;   /* TRI_RUN: in der Triathlonzeit hoechstens 35 % der Wochenzeit Laufen; lockeres Tempo ≈ 1,28 × Schwellenpace fuer die Zeitrechnung [HEURISTIK] */
  var T = function (d) { return Date.parse(d + 'T12:00:00Z'); }, iso = function (t) { return new Date(t).toISOString().slice(0, 10); }, mondayOf = function (d) { var t = T(d); return t - ((Math.floor(t / DAY) + 3) % 7) * DAY; }, half = function (v) { return Math.floor(v * 2 + 1e-9) / 2; };
  function phaseFor(weeksTo, km) { var tp = km > 12 ? 3 : 2; return weeksTo === 0 ? 'race' : weeksTo < tp ? 'taper' : weeksTo < tp + 4 ? 'peak' : weeksTo < tp + 12 ? 'build' : 'base'; }
  function build(i) {
    var RW = O.runWeekModel, RR = O.raceRecovery, RM = O.returnModel, AM = O.athleteModel, m0 = mondayOf(i.today), G = (i.goals || []).filter(function (g) { return g && g.date >= i.today && g.km > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : tie(a, b); }), notes = [], out = { version: VERSION, shadow: true, weeks: [], goals: [], notes: notes }; if (!RW || !G.length) { out.notes.push('no_goal'); return out; }
    var gw = G.map(function (g) { return Math.round((mondayOf(g.date) - m0) / (7 * DAY)); }), N = Math.min(120, gw[gw.length - 1] + 3), hist = (i.weeksKm || []).slice(), ret = i.returnPath || null, pace = i.paceSec > 0 ? i.paceSec : null, rec = null, longest = i.longest30 || 0, longs = [];
    for (var w = 0; w <= N; w++) {
      var k = -1; for (var q = 0; q < G.length; q++) if (gw[q] >= w) { k = q; break; } var g = k >= 0 ? G[k] : null, to = g ? gw[k] - w : null, ph = g ? phaseFor(to, g.km) : 'free', tri = (g && g.sport === 'triathlon');
      var back = null; for (q = 0; q < G.length; q++) if (w > gw[q] && w - gw[q] <= 4) back = { g: G[q], n: w - gw[q] }; if (back && RR) { var p = RR.plan({ km: back.g.sport === 'triathlon' ? 42 : back.g.km, minutes: back.g.sport === 'triathlon' ? 600 : null, longKm: longest }); rec = p && back.n <= 4 && p.weeks[back.n - 1] < 1 ? p.weeks[back.n - 1] : null; if (rec != null && ph !== 'race' && ph !== 'taper') ph = 'recovery'; } else rec = null;
      var v = RW.volume({ level: i.level, weeksKm: hist.slice(0, 4), raceKm: g ? g.km : null, weeksToRace: g ? to + 1 : null, ahead: 0, chain: hist, grow: i.blocked ? 'hold' : 'normal', longKm: hist }), km = v ? v.km : 0, cap = RW.limit ? RW.limit({ weeksKm: hist.slice(0, 4), held: !!i.blocked }) : Infinity;
      km = Math.min(km || 0, cap); if (ret && w < ret.length) km = Math.max(0, ret[w]); if (rec != null) { var pk = Math.max.apply(null, hist.slice(back.n, back.n + 6).concat(0)); km = Math.min(km, half(pk * rec)); } if (i.blocked && w < 2) km = Math.min(km, hist[0] || 0);
      if (ph === 'race' && !tri) km = Math.min(km, half(Math.max.apply(null, hist.slice(0, 4).concat(0)) * 0.4)); var lc = g && km > 0 && O.longRunProgression ? O.longRunProgression.candidate({ level: i.level, longest28Km: longest > 0 ? longest : null, raceKm: g.km, weeksToRace: Math.max(1, to + 1) }).km : null, lg = km > 0 ? half(Math.min(km * 0.5, lc > 0 ? lc : Math.max(longest * 1.1, 3))) : 0; longs.unshift(lg); longest = Math.max.apply(null, longs.slice(0, 4).concat(w < 4 ? i.longest30 || 0 : 0));
      if (tri && ph !== 'race' && i.hours > 0) { var mx = half(i.hours * 60 * TRI_RUN * 60 / ((pace || 360) * EASY)); if (km > mx) { km = mx; lg = Math.min(lg, half(km * 0.5)); } }
      var mix = (MIX[tri ? 'triathlon' : 'running'][ph]) || MIX.running.free, s = i.sessions || {}, min = { running: Math.round(km * (pace || 360) * EASY / 60) }; ['cycling', 'swimming', 'gym'].forEach(function (x) { min[x] = Math.round((s[x] || 0) * MIN_PER[x] * (mix[x] == null ? 1 : mix[x])); });
      var tot = min.running + min.cycling + min.swimming + min.gym, lim = i.hours > 0 ? i.hours * 60 : Infinity, cut = {}; if (tot > lim) {
        /* erst bis 60 % der anderen Sportarten; reicht das nicht: beim Lauf-Ziel den Rest der anderen und zuletzt Laufen, beim Triathlon alle im gleichen Verhaeltnis */
        var take = function (x, d) { d = Math.min(min[x], Math.ceil(d)); min[x] -= d; tot -= d; if (d) cut[x] = (cut[x] || 0) + d; }, others = CUT.slice(0, 3);
        others.forEach(function (x) { if (tot > lim) take(x, Math.min(min[x] * 0.6, tot - lim)); }); if (tot > lim && tri) { var fq = lim / tot; CUT.forEach(function (x) { if (tot > lim) take(x, min[x] * (1 - fq)); }); } else if (tot > lim) CUT.forEach(function (x) { if (tot > lim) take(x, tot - lim); });
        if (cut.running) { km = half(min.running * 60 / ((pace || 360) * EASY)); lg = Math.min(lg, half(km * 0.5)); longs[0] = lg; }
      }
      out.weeks.push({ n: w, monday: iso(m0 + w * 7 * DAY), phase: ph, goal: g ? g.id : null, weeksTo: to, km: km, longKm: lg, minutes: min, total: Math.round(tot), cut: Object.keys(cut).length ? cut : null }); hist.unshift(km);
    }
    out.goals = G.map(function (g, x) { return judge(g, gw[x], out.weeks, i, AM); }); return out;
  }
  /* Zielzeit gegen Leistung: benoetigte Schwelle, uebliche Entwicklung bis dahin (athlete-model.project) */
  function judge(g, w, weeks, i, AM) {
    var r = { id: g.id, date: g.date, km: g.km, targetMin: g.targetMin || null, peakKm: 0, longKm: 0, verdict: 'unknown', why: [] }; weeks.slice(Math.max(0, w - 12), w).forEach(function (x) { r.peakKm = Math.max(r.peakKm, x.km); r.longKm = Math.max(r.longKm, x.longKm); });
    (i.weeksKm || []).slice(0, Math.max(0, 12 - w)).forEach(function (v) { r.peakKm = Math.max(r.peakKm, Math.round(v * 10) / 10); }); if (w <= 8) r.longKm = Math.max(r.longKm, i.longest30 || 0);   /* schon Gelaufenes zaehlt mit, sobald der Termin naeher als zwoelf Wochen ist */
    var need = ((O.calcNeed || {})[g.km]) || { 5: [15, 8], 10: [20, 12], 21.0975: [35, 16], 42.195: [50, 28] }[g.km] || (g.km > 30 ? [50, 28] : g.km > 15 ? [35, 16] : [20, 12]); r.ready = AM ? Math.round(AM.ready(r.peakKm, need[0], r.longKm, need[1]) * 100) / 100 : null; if (r.ready != null && r.ready < 0.75) r.why.push('preparation_short');
    if (g.sport === 'triathlon') { r.why.push('no_triathlon_time_model'); return r; } if (!(i.paceSec > 0) || !AM || i.perfSure === 'unknown') { r.why.push('no_performance'); return r; }
    var pr = AM.project({ pace: i.paceSec, level: i.level, weeks: weeks.slice(0, w + 1).map(function (x) { return { km: x.km, phase: x.phase === 'race' ? 'taper' : x.phase }; }), adherence: i.adherence == null ? 0.8 : i.adherence, response: 1, blocked: !!i.blocked, bandPct: i.perfSure === 'strong' ? 4 : 6 }), z = pr[pr.length - 1], sp = AM.raceSpread(g.km), t = function (p) { return Math.round(AM.raceTime(p, g.km, r.ready) * 10) / 10; };
    r.now = t(i.paceSec); r.mid = t(z.mid); r.lo = t(z.lo * (1 - sp)); r.hi = t(z.hi * (1 + sp)); if (!(g.targetMin > 0)) { r.verdict = 'no_target'; return r; }
    r.gain = Math.round((1 - g.targetMin / r.now) * 1000) / 10;   /* noetige Verbesserung gegen heute in Prozent */
    r.verdict = g.targetMin >= r.mid ? 'likely' : g.targetMin >= r.lo ? 'possible' : 'beyond'; return r;
  }
  /* Was aendert ein neues Ziel oder eine Unterbrechung? Vergleich Woche fuer Woche. */
  function diff(a, b) { var B = {}, ch = [], sum = 0; b.weeks.forEach(function (w) { B[w.monday] = w; }); a.weeks.forEach(function (w) { var x = B[w.monday]; if (!x) return; if (x.phase !== w.phase || Math.abs(x.km - w.km) >= 1) ch.push({ monday: w.monday, phase: [w.phase, x.phase], km: [w.km, x.km] }); sum += x.km - w.km; }); return { changed: ch.length, first: ch.length ? ch[0].monday : null, last: ch.length ? ch[ch.length - 1].monday : null, km: Math.round(sum), weeks: ch, goals: b.goals.map(function (g) { var o = a.goals.filter(function (q) { return q.id === g.id; })[0]; return { id: g.id, verdict: [o ? o.verdict : null, g.verdict], mid: [o ? o.mid : null, g.mid], peakKm: [o ? o.peakKm : null, g.peakKm] }; }) }; }
  var api = { VERSION: VERSION, MIX: MIX, phaseFor: phaseFor, build: build, diff: diff }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.seasonPlan = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
