/* ============================================================
   ORVIA · engine/intensity-gate — wann ein Lauf hart sein darf (v8-470)

   VORGABE (Gian, 16.12.2026): dynamische, individuelle Steuerung. Die App entscheidet selbst, wann
   eine geplante harte Laufeinheit keinen Sinn ergibt, und passt sie an.

   TRAGFAEHIGER UMFANG = Mittel der letzten drei ABGESCHLOSSENEN Wochen (alles Gelaufene, auch Ungeplantes).
     unter 10 km   keine harte Laufeinheit
     unter 20 km   hoechstens eine, und erst nach zwei stabilen Wochen
     ab 20 km      weiterhin eine. Eine zweite NUR, wenn jede Pruefung in _second() besteht.
   SPERREN       wiederkehrende oder frische Beschwerden an Huefte/Knie/Schienbein/Sprunggelenk/Fuss,
                 schlechte Reaktion am Tag nach einem Lauf, zu wenig lockeres Laufen (80 %), zu viele
                 andere harte Einheiten.
   ABSTAND       48 h zwischen harten Laeufen, 72 h bei kleinem Umfang, Einsteigern und nach Rennen — gerechnet vom ENDE
                 des harten Laufs bis zur ueblichen fruehen Startzeit. Nach schwerem Beintraining oder harter Radeinheit 36 h.
   DATENLAGE     Ein Durchschnittspuls stuft keinen Lauf ein; ein auffaellig hoher haelt nur den Abstand (maybe).
   UMFANG        Wird Intensitaet neu eingefuehrt, steigt in derselben Woche der Umfang nicht.
   LONG RUN      mehr als 10 % ueber dem laengsten Lauf der letzten 30 Tage nur nach bestandener Pruefung.

   Die Schwellen sind PRODUKTREGELN in verbreiteter Groessenordnung, keine Messgroessen und keine
   Diagnose. Unbekanntes sperrt die ZWEITE harte Einheit, nie die erste; es wird nie als „gut" gezaehlt.

   REIN: kein DOM, keine Uhr, kein Speicher. Alle Daten sind lokale Kalendertage (ISO).
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA, VERSION = 'intensity-gate@7';
  var LOWER = { knee: 1, hip: 1, shin: 1, ankle: 1, foot: 1, thigh: 1, lower_leg: 1 };   /* v8-472: Oberschenkel (ITBS) und Unterschenkel fehlten */
  var KM_NONE = 10, KM_ONE = 20, EASY_MIN = 0.8, CLEAR_DAYS = 7, CLEAR_CHECKS = 2;
  var HARD = { interval: 1, tempo: 1 };

  function _n(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function day(iso) { return Math.floor(Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') / 864e5); }
  function _avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }

  /* Beschwerden je Region. pain: [{ date, region, v }], v 0–10, GESAMTE Historie. constraints: [{ region }] = aktiv.
     v8-471: Zustand statt Fenster. Eine Sperre beginnt, wenn Beschwerden innerhalb von 28 Tagen wiederkehren, und endet
     NUR durch die Freigabe: zwei gute Rueckmeldungen an verschiedenen Tagen UND sieben Tage seit der letzten Beschwerde.
     Schweigen und verstrichene Zeit heben nichts auf. Nach der Freigabe sperrt innerhalb von 28 Tagen schon EIN Wert ab 3. */
  function complaints(input) {
    var t = day(input.today), by = {}, out = { lock: null, recent: null, anyIn28: false };
    (input.pain || []).forEach(function (p) {
      if (!p || !LOWER[p.region] || _n(p.v) == null) return;
      var d = day(p.date); if (!(d <= t)) return;
      (by[p.region] = by[p.region] || {})[d] = Math.max((by[p.region][d] || 0), p.v);
    });
    Object.keys(by).forEach(function (r) {
      var ds = Object.keys(by[r]).map(Number).sort(function (a, b) { return a - b; }), v = function (d) { return by[r][d]; };
      var locked = false, last = null, clear = 0, freed = null, from = -Infinity;
      ds.forEach(function (d) {
        if (v(d) >= 2) {
          var win = ds.filter(function (x) { return x > from && x <= d && d - x <= 27; });
          if (win.filter(function (x) { return v(x) >= 3; }).length >= 2 || win.filter(function (x) { return v(x) >= 2; }).length >= 3 || (freed != null && d - freed <= 27 && v(d) >= 3)) locked = true;
          last = d; clear = 0;
        } else if (v(d) <= 1 && locked) {
          clear++;
          if (clear >= CLEAR_CHECKS && d - last >= CLEAR_DAYS) { locked = false; freed = d; from = d; }
        }
      });
      /* Beide guten Meldungen liegen vor, es fehlten nur noch ruhige Tage. */
      if (locked && clear >= CLEAR_CHECKS && t - last >= CLEAR_DAYS) locked = false;
      if (ds.some(function (d) { return t - d <= 27 && v(d) >= 2; })) out.anyIn28 = true;
      if (locked) {
        var l = { region: r, kind: 'recurring', clear: Math.min(clear, CLEAR_CHECKS), clearNeed: CLEAR_CHECKS, daysLeft: Math.max(0, CLEAR_DAYS - (t - last)) };
        out.anyIn28 = true; if (!out.lock || l.daysLeft > out.lock.daysLeft) out.lock = l;
      }
      if (ds.some(function (d) { return (v(d) >= 3 && t - d <= 3) || (v(d) >= 5 && t - d <= 7); })) out.recent = out.recent || { region: r };
    });
    (input.constraints || []).forEach(function (c) { if (c && (LOWER[c.region] || c.force)) { out.anyIn28 = true; if (!out.lock) out.lock = { region: c.region, label: c.label || null, kind: 'active' }; } });
    return out;
  }

  /* Reaktion am Folgetag je Lauf der letzten 14 Tage: { bad, known, lastBad } — nur Gemeldetes zaehlt als bekannt. */
  function reactions(input) {
    var t = day(input.today), pain = {}, res = { bad: null, byRun: {} };
    (input.pain || []).forEach(function (p) { if (p && LOWER[p.region] && _n(p.v) != null) { var d = day(p.date); (pain[d] = pain[d] || {})[p.region] = p.v; } });
    var told = {}; (input.reactions || []).forEach(function (r) { if (r && _n(r.v) != null) told[day(r.date)] = r.v; });   /* date = Tag der Meldung */
    (input.done || []).forEach(function (r) {
      if (!r || !r.date) return; var d = day(r.date); if (d >= t || t - d > 14) return;
      var worst = null, rise = 0;
      [d + 1, d + 2].forEach(function (q) {   /* v8-472: bis 48 h — Reizungen melden sich oft erst am zweiten Tag */
        if (q > t) return; var next = pain[q];
        if (next) Object.keys(next).forEach(function (k) { worst = Math.max(worst || 0, next[k]); rise = Math.max(rise, next[k] - ((pain[d] && pain[d][k]) || 0)); });
        if (told[q] != null) worst = Math.max(worst || 0, told[q]);
      });
      var bad = worst != null && (worst >= 3 || rise >= 2);
      res.byRun[r.date] = worst == null ? null : bad ? 'bad' : 'ok';
      if (bad && t - d <= 8) res.bad = r.date;
    });
    return res;
  }

  /* Anteil lockerer Laufzeit — nur aus GEMESSENER Zeit. ok = belastbar: mindestens zwei Laeufe und 60 % der Laufzeit gemessen.
     Ohne ok sperrt die 80-%-Regel nichts (sie gibt aber auch keine zweite harte Einheit frei). */
  function easyShare(done, today, days) {
    var t = day(today), k = 0, h = 0, n = 0, all = 0, b = {};
    (done || []).forEach(function (r) { if (!r || !r.date) return; var d = day(r.date); if (d > t || t - d >= days) return; all += r.minutes || 0; if (!(r.knownMin > 0)) return; k += r.knownMin; h += Math.min(r.knownMin, r.hardMin || 0); n++; b[r.basis || '?'] = (b[r.basis || '?'] || 0) + r.knownMin; });
    var cov = all > 0 ? Math.min(1, k / all) : 0;
    return { share: k > 0 ? Math.round((1 - h / k) * 100) / 100 : null, knownMin: k, hardMin: h, runs: n, coverage: Math.round(cov * 100) / 100, ok: n >= 2 && cov >= 0.6, basis: Object.keys(b).sort(function (x, y) { return b[y] - b[x]; })[0] || null };
  }

  /* Darf der laengste Lauf ueber die 10-%-Grenze? { capKm, over10, ok, why } */
  function longRun(input) {
    var L = _n(input.longest30), want = _n(input.wantKm), a = Math.max(0, input.ahead || 0);
    if (!(L > 0) || !(want > 0)) return { capKm: want, over10: false, ok: true, why: null };
    var soft = L * Math.pow(1.1, a + 1), hard = Math.max(soft, L + 1 + a), g = input.gate || {}, why = null;
    if (g.lock || g.recentPain) why = 'pain'; else if (g.badReaction) why = 'reaction'; else if ((g.runs14 || 0) < 2) why = 'few_runs';
    if (why) return { capKm: Math.min(want, L), over10: want > soft, ok: false, why: why };
    return { capKm: Math.min(want, hard), over10: Math.min(want, hard) > soft + 0.01, ok: true, why: null };
  }

  function chooseKind(c) {
    /* Nach Pause, bei kleinem Umfang oder Beschwerden in den letzten vier Wochen: Tempo statt Intervalle. */
    if (c.cautious || c.anyPain) return 'tempo';
    var km = _n(c.raceKm), w = _n(c.weeksToRace);
    if (km != null && km <= 6) return (w != null && w > 12) ? 'tempo' : 'interval';
    if (km != null && km <= 12) return (w != null && w <= 12 && w % 2 === 0) ? 'interval' : 'tempo';
    return (w != null && w <= 12 && w > 6 && w % 3 === 0) ? 'interval' : 'tempo';   /* HM/Marathon: Schwelle traegt das Ziel */
  }

  /* decide({ today, ahead, weeksKm:[letzte, vorletzte …], level, raceKm, weeksToRace, phase,
       runs:[{ id, kind, date, minutes, hardMin:{tempo,interval}, open }]   Laeufe der betrachteten Woche
       others:[{ date, type:'legs'|'bike'|'swim', done, endH }]             harte Einheiten (geplant + absolviert)
       done:[{ date, km, minutes, knownMin, hardMin, basis, hard, maybe, race, endH }]  alle Laeufe der letzten 30 Tage; endH = Ende in Stunden ab 0 Uhr
       startHour   uebliche fruehe Startzeit geplanter Laeufe (sonst 6 Uhr)
       pain, constraints, reactions })
     → { maxHard, capacityKm, cautious, why, lock, second:[…], byId:{ id:{ kind, why, moved } }, holdVolume, easy } */
  function decide(input) {
    var i = input || {}, t = day(i.today), weeks = (i.weeksKm || []).filter(function (v) { return _n(v) != null; });
    var cap = weeks.length ? _avg(weeks.slice(0, 3)) : 0, done = (i.done || []).filter(function (r) { return r && r.date && day(r.date) <= t; });
    var C = complaints(i), R = reactions(i), E = easyShare(done, i.today, 28), W = easyShare(done, i.today, 14);
    var best = weeks.length > 3 ? Math.max.apply(null, weeks.slice(3)) : 0;
    var stable = weeks.length >= 2 && weeks[0] >= KM_NONE * 0.8 && weeks[1] >= KM_NONE * 0.8;
    var reentry = !stable || (best > 0 && cap < best * 0.5);
    var cautious = cap < KM_ONE || i.level === 'beginner' || reentry;
    var runs14 = done.filter(function (r) { return t - day(r.date) <= 14; }).length;
    var out = { version: VERSION, capacityKm: Math.round(cap * 10) / 10, reentry: reentry, cautious: cautious, lock: C.lock, recentPain: !!C.recent, badReaction: R.bad, runs14: runs14,
      easy: E, maxHard: 0, why: null, second: [], byId: {}, holdVolume: false };
    var open = (i.runs || []).filter(function (r) { return r && r.open; }), planned = open.filter(function (r) { return HARD[r.kind]; });

    if (C.lock) out.why = 'pain_lock';
    else if (C.recent) out.why = 'pain_recent';
    else if (R.bad) out.why = 'reaction';
    else if (i.illness && i.illness.active) out.why = 'illness';
    else if (i.phase === 'recovery') out.why = 'recovery';   /* v8-478: nach dem Wettkampf nichts Hartes */
    else if (i.loadSpike) out.why = 'load';   /* Lastsprung ueber ALLE Sportarten (Calc.loadWindow, Schwelle der Tagesentscheidung) */
    else if (cap < KM_NONE) out.why = 'below_10';
    else if (!stable) out.why = 'not_stable';
    else {
      out.maxHard = 1;
      if (cap >= KM_ONE) { out.second = _second(i, { weeks: weeks, C: C, R: R, E: E, done: done, reentry: reentry, t: t }); if (!out.second.length) out.maxHard = 2; }
    }
    var others = (i.others || []).filter(function (o) { return o && o.date; }).map(function (o) { return { d: day(o.date), type: o.type, done: !!o.done, endH: o.endH, maybe: !!o.maybe }; });
    var illUntil = i.illness && i.illness.until ? day(i.illness.until) : null, quietUntil = i.quietUntil ? day(i.quietUntil) : null;
    var wk = open.length ? (function () { var d = day(open[0].date), m = d - ((d + 3) % 7); return [m, m + 6]; })() : [t, t];   /* 1970-01-01 war Donnerstag */
    var seen = {}, total = others.filter(function (o) { var k = o.d + o.type; if (o.maybe || o.d < wk[0] || o.d > wk[1] || seen[k]) return false; return (seen[k] = true); }).length;   /* geplant UND absolviert = eine */
    /* v8-471: Stunden statt Kalendertage. Fehlt die Uhrzeit, gilt fuer Absolviertes der spaeteste Zeitpunkt (Mitternacht). */
    var endOf = function (o, d) { return _n(o.endH) != null ? d * 24 + o.endH : (d + 1) * 24; }, hard0 = _n(i.startHour) != null ? i.startHour : 6, startOf = function (d) { return d * 24 + hard0; };
    var hardDone = done.filter(function (r) { return r.hard || r.race || r.maybe; }).map(function (r) { return { d: day(r.date), race: !!r.race, sure: !!(r.hard || r.race), end: endOf(r, day(r.date)) }; });
    /* Was diese Woche schon hart GELAUFEN wurde, zaehlt — auch ungeplant. */
    /* v8-471: auch HEUTE Gelaufenes, sofort. Eine zugeordnete, erledigte Einheit ist nicht mehr offen — nichts zaehlt doppelt. */
    var used = hardDone.filter(function (r) { return r.sure && r.d >= wk[0] && r.d <= wk[1]; }).length;
    var left = out.maxHard - used, note = out.why || (left <= 0 ? 'already_hard' : null);
    if (!note && total >= (cap < KM_ONE ? 3 : 4)) { left = 0; note = 'other_load'; }

    var taken = [];
    var fits = function (d) {
      var need = function (race) { return (cautious || race) ? 72 : 48; };
      if (hardDone.some(function (h) { return startOf(d) - h.end < need(h.race); })) return 'gap';
      if (taken.some(function (h) { return Math.abs(d - h.d) * 24 < need(false); })) return 'gap';
      if (others.some(function (o) {
        if (o.done) return startOf(d) >= o.d * 24 && startOf(d) - endOf(o, o.d) < (o.type === 'swim' ? 12 : 36);
        return o.type === 'swim' ? o.d === d : (o.d === d || o.d === d - 1);
      })) return 'other_near';
      return null;
    };
    /* 80 %: Fenster = letzte 14 Tage plus der Rest der Woche. */
    var planMin = open.reduce(function (a, r) { return a + (r.minutes || 0); }, 0), budget = W.ok ? (1 - EASY_MIN) * (W.knownMin + planMin) - W.hardMin : (1 - EASY_MIN) * planMin;   /* zu wenig Messdaten: nur der Plan selbst zaehlt */
    var kind1 = chooseKind({ cautious: cautious, anyPain: C.anyIn28, raceKm: i.raceKm, weeksToRace: i.weeksToRace });
    var give = function (r, moved) {
      if (left <= 0) return note || 'max';
      if (r.fixed) return 'illness';                                            /* von Krankheit/Verletzung gelockert: nie wieder verschaerfen */
      if (illUntil != null && day(r.date) <= illUntil) return 'illness';
      if (quietUntil != null && day(r.date) <= quietUntil) return 'recovery';   /* v8-480: Pause endet an einem Tag, nicht am Wochenende */
      var f = fits(day(r.date)); if (f) return f;
      var k = taken.length ? (taken[0].kind === 'tempo' && !cautious && !C.anyIn28 ? 'interval' : 'tempo') : kind1;
      var hm = (r.hardMin && r.hardMin[k]) || 0;
      if (hm > budget + 0.5) return 'easy_share';
      budget -= hm; left--; taken.push({ d: day(r.date), kind: k, mine: 1 }); if (left <= 0) note = 'max';
      out.byId[r.id] = { kind: k, why: moved ? 'moved' : (k !== r.kind ? 'kind' : null), from: r.kind }; return null;
    };
    var denied = [];
    planned.slice().sort(function (a, b) { return day(a.date) - day(b.date); }).forEach(function (r) { var w = give(r, false); if (w) { denied.push(w); out.byId[r.id] = { kind: 'easy', why: w, from: r.kind }; } });
    /* Nur der TAG passte nicht: auf einen lockeren Lauf der Woche legen, der passt. */
    if (denied.some(function (w) { return w === 'gap' || w === 'other_near'; }) && left > 0 && !taken.length)
      open.filter(function (r) { return r.kind === 'easy'; }).some(function (r) { return give(r, true) === null; });
    out.hard = taken.length;
    out.holdVolume = cautious && taken.length > 0 && !hardDone.some(function (h) { return h.sure && t - h.d <= 14; });
    if (!out.why && denied.length) out.why = denied[0];
    return out;
  }

  /* Zweite harte Einheit: Liste der Gruende DAGEGEN, leer = freigegeben. */
  function _second(i, x) {
    var no = [];
    if (x.weeks.length < 4 || x.weeks.slice(0, 4).some(function (v) { return v < KM_ONE * 0.75; })) no.push('weeks');
    if (x.reentry) no.push('reentry');
    if (i.level !== 'intermediate' && i.level !== 'advanced' && i.level !== 'competitive') no.push('level');
    if (i.phase !== 'build') no.push('phase');
    if ((i.runs || []).length < 4) no.push('runs');
    if (x.C.anyIn28) no.push('pain');
    if (!x.E.ok || x.E.runs < 4 || x.E.share < EASY_MIN) no.push('easy_share');
    var h = x.done.filter(function (r) { return r.hard && day(r.date) <= x.t; }).sort(function (a, b) { return day(b.date) - day(a.date); })[0];
    if (!h || x.R.byRun[h.date] !== 'ok') no.push('reaction');
    return no;
  }

  /* collect({ today, byDay:{ISO:[Aktivitaeten]}, db, unitsOf, heavyLegs, debriefs, constraints }) — alles, was zaehlt, aus
     ABSOLVIERTEM (auch Ungeplantem). unitsOf = activity-config.dailyLoadUnits (ein Abgleich fuer Uhr und Handeintrag). */
  function collect(input) {
    var i = input || {}, t = day(i.today), db = i.db || {}, acts = i.byDay || {}, iso = function (d) { return new Date(d * 864e5 + 432e5).toISOString().slice(0, 10); };
    var ti = (t + 3) % 7, H = { done: [], others: [], pain: [], reactions: [], constraints: [], weeksKm: [], weeksN: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], nowKm: 0, runDays: [], longest30: 0, paceMin: null };
    var starts = [], hourOf = i.hourOf || function () { return null; };
    /* Ende in Stunden ab 0 Uhr des Starttags (ueber Mitternacht > 24), null ohne Uhrzeit. */
    var clock = function (u) { var h = u && u.startedAt ? hourOf(u.startedAt) : null; return h == null ? null : { start: h, end: h + (u.durationSeconds > 0 ? u.durationSeconds / 3600 : (u.minutes || 60) / 60) }; };
    var wk = [], pm = 0, pk = 0; for (var w = 0; w < 16; w++) wk.push(0);
    for (var n = 0; n <= ti + 112; n++) {
      var d = iso(t - n), e = (db[d] && typeof db[d] === 'object') ? db[d] : null, ses = (e && e.sessions) || null, km = 0, us = [];
      if (acts[d] || ses) { try { us = i.unitsOf(acts[d] || [], ses || {}).units || []; } catch (x) { us = []; } }
      var race = !!(ses && ses.Laufen && ses.Laufen.sub === 'Wettkampf') || (acts[d] || []).some(function (a) { return a && a.sportId === 'running' && a.metrics && a.metrics.runType === 'race'; });   /* v8-479: auch von Hand eingetragen, auch auf dem zweiten Geraet */
      us.forEach(function (u) {
        if (u.sportId === 'running') {
          if (!(u.distKm > 0) && !(u.minutes > 0)) return;
          /* v8-472: zaehlt nicht fuer Grenzen — derselbe Lauf aus zweiter Quelle und Unmoegliches (schneller als 2:30/km: meist eine Radfahrt). */
          if (u.kind === 'legacy_session' && u.ambiguity === 'possible_duplicate') return;
          if (u.distKm >= 1 && u.minutes > 0 && u.minutes / u.distKm < 2.5) { H.implausible = (H.implausible || 0) + 1; return; }
          km += u.distKm > 0 ? u.distKm : 0;
          if (n > 30) return;
          var q = u.runIntensity || {}, c = clock(u); if (c) starts.push(c.start);
          H.done.push({ date: d, km: u.distKm || 0, minutes: u.minutes || 0, knownMin: q.knownMin || 0, hardMin: q.hardMin || 0, basis: q.basis || null, race: race, endH: c ? c.end : null,
            /* ab 10 harten Minuten — oder ab 5, wenn sie mindestens ein Viertel des Laufs sind: ein kurzer Tempolauf (3 km)
               hat nur rund 7 harte Minuten und fiel sonst aus der Wochenzaehlung (v8-472) */
            hard: race || (q.knownMin > 0 && (q.hardMin >= 10 || (q.hardMin >= 5 && q.hardMin >= q.knownMin * 0.25))) || u.rpe >= 8, conflict: !!q.conflict, maybe: !race && (u.rpe >= 7 || (!(q.knownMin > 0) && q.est != null && q.est >= 0.5)) });
          if (u.distKm > H.longest30) H.longest30 = u.distKm;
          if (u.distKm > 0 && u.minutes > 0) { pk += u.distKm; pm += u.minutes; }
        } else if (n <= 9 && (u.sportId === 'cycling' || u.sportId === 'swimming') && u.intensityHard) { var co = clock(u); H.others.push({ date: d, type: u.sportId === 'cycling' ? 'bike' : 'swim', done: true, endH: co ? co.end : null }); }
      });
      if (km > 0 && n <= ti + 84) H.runDays.push(d);
      if (n <= ti) H.nowKm += km;
      if (km > 0 && n > ti) { var wn = Math.floor((n - ti - 1) / 7); if (wn < 12) H.weeksN[wn]++; }
      if (n > ti) { var wi = Math.floor((n - ti - 1) / 7); if (wi < 16) wk[wi] += km; }
      if (n <= 9) {
        /* Beine: aus Fokus, protokollierten Uebungen oder Titel. Anstrengend (RPE ab 7) ohne jede Angabe ⇒ vorsichtshalber ja (maybe). */
        var g = ses && ses.Gym, legs = false, known = false, LEG = /bein|leg ?(day|press|ext|curl)|squat|unterk|kniebeuge|ausfallschritt|lunge|kreuzheben|deadlift|hip ?thrust|waden|calf/i;
        var sub = g && Array.isArray(g.sub) ? g.sub : (g && g.sub ? [g.sub] : []), ga = (acts[d] || []).filter(function (a) { return a && a.sportId === 'gym'; });
        if (sub.length) known = true;
        try { legs = !!(g && ((i.heavyLegs && i.heavyLegs(g)) || (sub.indexOf('Ganzkörper') >= 0 && (g.rpe || 0) >= 7))); } catch (x2) { }
        ga.forEach(function (a) {
          var sn = Array.isArray(a.workoutSnapshot) ? a.workoutSnapshot : [];
          if (sn.length) { known = true; var sets = 0; sn.forEach(function (x4) { if (x4 && LEG.test(String(x4.exerciseNameSnapshot || ''))) sets += (x4.sets || []).length; }); if (sets >= 6) legs = true; }
          else { var ti2 = String(a.title || (a.summary && a.summary.name) || ''); if (LEG.test(ti2)) { known = true; legs = true; } else if (/ober|push|pull|brust|rücken|arme|core/i.test(ti2)) known = true;
            else {   /* v8-483: die Uhr nennt nur „Krafttraining“. Ist die Einheit einer geplanten zugeordnet, gilt deren Schwerpunkt — sonst strich jeder Oberkoerpertag den harten Lauf am Folgetag. */
              var pl = ''; try { pl = String((i.linkOf && i.linkOf(a)) || '').split(':').pop(); } catch (x5) { }
              if (/ober|push|pull|brust|rücken|arme|core/i.test(pl)) known = true; else if (/ganzk/i.test(pl) || LEG.test(pl)) { known = true; if (!/leicht/i.test(pl)) legs = true; }
            } }
        });
        var maybeLegs = !legs && !known && us.some(function (u) { return u.sportId === 'gym' && u.rpe >= 7; });
        if (legs || maybeLegs) { var gl = (acts[d] || []).filter(function (a) { return a && a.sportId === 'gym'; }).map(clock).filter(Boolean).map(function (x3) { return x3.end; }); H.others.push({ date: d, type: 'legs', done: true, maybe: maybeLegs, endH: gl.length ? Math.max.apply(null, gl) : null }); }
      }
      if (e && n <= 30 && e.runReaction && e.runReaction.v != null) H.reactions.push({ date: d, v: +e.runReaction.v });
    }
    /* Beschwerden aus der GANZEN Historie: eine Sperre darf nicht aus dem Fenster fallen. */
    Object.keys(db).forEach(function (d) {
      var e = /^\d{4}-\d\d-\d\d$/.test(d) && day(d) <= t && db[d] && typeof db[d] === 'object' ? db[d] : null;
      if (e) {
        /* Je Region der HOECHSTE gemeldete Wert des Tages. Eine 0 zaehlt nur, wenn sie bewusst gegeben wurde —
           ein unberuehrter Regler ist keine Beschwerdefreiheit. */
        var ask = (e.painAsk && typeof e.painAsk === 'object') ? e.painAsk : {}, mo = (e.morning && typeof e.morning === 'object') ? e.morning : {}, is = (e.issues && typeof e.issues === 'object') ? e.issues : {};
        ['knee', 'hip', 'shin', 'ankle', 'foot'].forEach(function (r) {
          var vs = []; if (is[r] != null) vs.push(+is[r]); if (r === 'knee' && mo.knee != null) vs.push(+mo.knee);
          vs = vs.filter(function (v) { return isFinite(v) && (v > 0 || ask[r] || (r === 'knee' && mo.kneeSet)); });
          if (vs.length) H.pain.push({ date: d, region: r, v: Math.max.apply(null, vs) });
        });
      }
    });
    /* Schmerz aus der Rueckmeldung zu einem Lauf zaehlt wie eine schlechte Reaktion am Folgetag. */
    (i.debriefs || []).forEach(function (r) { var m = r && r.pain && String(r.id || r.key || '').match(/(\d{4}-\d{2}-\d{2})/); if (m && H.runDays.indexOf(m[1]) >= 0) H.reactions.push({ date: iso(day(m[1]) + 1), v: 3 }); });
    /* Nur Beschwerden, die das Laufen betreffen. Automatisch angelegte ohne Staerke fuehrt das Protokoll. */
    H.constraints = (i.constraints || []).filter(function (c) { return c && c.status === 'active' && ((c.intensity != null && +c.intensity >= 3) || c.currentlyTrainable === false || (c.affectedActivities || []).indexOf('running') >= 0); }).map(function (c) { return { region: c.bodyRegion }; });
    H.weeksLong = wk.map(function (x) { return Math.round(x * 10) / 10; }); H.weeksKm = H.weeksLong.slice(0, 12);   /* v8-483: 16 Wochen fuer das eigene Niveau */
    /* Uebliche fruehe Startzeit: 25. Perzentil der letzten 30 Tage, ab drei Laeufen. */
    if (starts.length >= 3) { starts.sort(function (a, b) { return a - b; }); H.startHour = starts[Math.floor((starts.length - 1) * 0.25)]; } else H.startHour = null;
    H.paceMin = pk > 3 ? Math.max(4, Math.min(10, pm / pk)) : null;
    return H;
  }

  var api = { VERSION: VERSION, KM_NONE: KM_NONE, KM_ONE: KM_ONE, LOWER: LOWER, collect: collect, complaints: complaints, reactions: reactions, easyShare: easyShare, longRun: longRun, chooseKind: chooseKind, decide: decide };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.intensityGate = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
