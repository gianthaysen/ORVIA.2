/* ============================================================
   ORVIA · achievements — GEMESSENE Meilensteine und Medaillen

   VERTRAG:
     • Jeder Wert entsteht durch reine Arithmetik ueber ECHTE, abgeschlossene
       Aktivitaeten (die vereinheitlichte kanonische Liste). Nichts wird
       geschaetzt, hochgerechnet oder erfunden.
     • Eine Stufe gilt als ERREICHT, wenn eine konkrete Aktivitaet bzw. ein
       konkreter Zeitraum sie belegt — mit Datum. Nicht erreichte Stufen
       zeigen den gemessenen Ist-Wert und den naechsten Schwellwert.
     • Fortschrittsbalken zeigen ausschliesslich gemessenen Ist/Soll-Quotient.
     • Ohne auswertbare Daten liefert das Modul leere Listen — die Oberflaeche
       zeigt dann weiterhin den ehrlichen Leerzustand.

   Kein DOM, kein Store, kein Supabase — reine Funktionen, in node testbar.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;

  function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  function normSport(v) {
    try { if (O.trainingDomain && O.trainingDomain.normSport) return O.trainingDomain.normSport(v); } catch (e) {}
    return String(v == null ? '' : v).toLowerCase();
  }
  function distanceKm(a) {
    var s = (a && a.summary) || {};
    var m = num(s.distance_m) != null ? num(s.distance_m) : num(s.distanceM);
    if (m != null) return m / 1000;
    return num(s.distanceKm);
  }
  function dayOf(a) { return (a && a.startedAt) ? String(a.startedAt).slice(0, 10) : null; }
  /* ISO-Wochenschluessel (Montag) — rein aus dem Datum, keine Zeitzonenmagie:
     der Kalendertag der Aktivitaet zaehlt. */
  function weekKey(day) {
    var d = new Date(day + 'T12:00:00');
    if (isNaN(d.getTime())) return null;
    var wd = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - wd);
    return d.toISOString().slice(0, 10);
  }

  /* Die Leitern. Schwellwerte sind sportlich uebliche Marken — sie bewerten
     nichts, sie markieren nur, WELCHE gemessene Groesse wann belegt wurde. */
  var LADDERS = [
    { id: 'run_longest', label: 'Längster Lauf', unit: ' km', icon: 'run',
      steps: [5, 10, 15, 21.1, 25, 30, 42.2],
      metric: 'maxSingle', sport: 'running' },
    { id: 'run_week_km', label: 'Lauf-Wochenumfang', unit: ' km', icon: 'activity',
      steps: [20, 30, 40, 50, 60, 80],
      metric: 'maxWeekSum', sport: 'running' },
    { id: 'ride_longest', label: 'Längste Radeinheit', unit: ' km', icon: 'activity',
      steps: [30, 50, 80, 100, 150],
      metric: 'maxSingle', sport: 'cycling' },
    { id: 'sessions_total', label: 'Einheiten gesamt', unit: '', icon: 'bolt',
      steps: [10, 25, 50, 100, 250, 500],
      metric: 'count', sport: null },
    { id: 'week_streak', label: 'Konstanz (Wochen in Folge ≥ 3 Einheiten)', unit: ' Wo.', icon: 'calendar',
      steps: [2, 4, 8, 12, 26],
      metric: 'weekStreak', sport: null },
    /* Ergaenzung 2026-08-05 (Nutzerwunsch „ein, zwei mehr Meilensteine").
       Alle vier folgen demselben Vertrag wie die bestehenden: gemessene Groessen aus
       ECHTEN abgeschlossenen Aktivitaeten, Schwellen sind sportlich uebliche Marken,
       nichts wird geschaetzt. Bewusst gewaehlt, weil sie die bisherigen Luecken
       schliessen — kumulierte Distanz (bisher nur Einzelbestleistung), Radumfang
       (bisher nur laengste Fahrt) und Schwimmen (bisher gar nicht, obwohl es fuer
       das langfristige Triathlon-/Ironman-Ziel die dritte Disziplin ist). */
    { id: 'run_total_km', label: 'Laufkilometer gesamt', unit: ' km', icon: 'run',
      steps: [50, 100, 250, 500, 1000, 2500],
      metric: 'sumAll', sport: 'running' },
    { id: 'ride_week_km', label: 'Rad-Wochenumfang', unit: ' km', icon: 'activity',
      steps: [50, 80, 120, 180, 250],
      metric: 'maxWeekSum', sport: 'cycling' },
    { id: 'swim_longest', label: 'Längste Schwimmeinheit', unit: ' km', icon: 'activity',
      steps: [0.4, 0.75, 1, 1.9, 3.8],
      metric: 'maxSingle', sport: 'swimming' },
    { id: 'gym_sessions', label: 'Krafteinheiten', unit: '', icon: 'dumbbell',
      steps: [10, 25, 50, 100, 200],
      metric: 'countSport', sport: 'gym' },
    /* v8-545 (Auftrag 30.12.): weitere Stufen aus derselben Logik. Kennungen sind dauerhaft, Schwellen übliche Marken. */
    { id: 'ride_total_km', label: 'Radkilometer gesamt', unit: ' km', icon: 'activity',
      steps: [250, 500, 1000, 2500, 5000], metric: 'sumAll', sport: 'cycling' },
    { id: 'swim_total_km', label: 'Schwimmkilometer gesamt', unit: ' km', icon: 'activity',
      steps: [5, 10, 25, 50, 100], metric: 'sumAll', sport: 'swimming' },
    { id: 'active_weeks', label: 'Aktive Wochen', unit: ' Wo.', icon: 'calendar',
      steps: [4, 12, 26, 52, 104], metric: 'activeWeeks', sport: null },
    { id: 'tri_weeks', label: 'Wochen mit Laufen, Rad und Schwimmen', unit: ' Wo.', icon: 'calendar',
      steps: [1, 4, 12, 26], metric: 'triWeeks', sport: null },
    { id: 'strength_gain', label: 'Kraftfortschritt bei derselben Übung', unit: ' %', icon: 'dumbbell',
      steps: [10, 25, 50, 100], metric: 'strengthGain', sport: 'gym' }
  ];
  /* Bedingung in Worten, sichtbar an der Medaille */
  var BEDINGUNG = {
    maxSingle: 'Eine einzelne abgeschlossene Einheit mit mindestens dieser gemessenen Distanz.',
    maxWeekSum: 'Gemessene Distanzen einer Kalenderwoche (Montag bis Sonntag) zusammen.',
    count: 'Abgeschlossene Einheiten aller Sportarten.', countSport: 'Abgeschlossene Einheiten dieser Sportart.',
    weekStreak: 'Wochen in Folge mit mindestens drei abgeschlossenen Einheiten.',
    sumAll: 'Alle gemessenen Distanzen dieser Sportart zusammen.',
    activeWeeks: 'Kalenderwochen mit mindestens einer abgeschlossenen Einheit.',
    triWeeks: 'Kalenderwochen mit mindestens je einer Einheit Laufen, Radfahren und Schwimmen.',
    strengthGain: 'Schwerster Arbeitssatz mit mindestens fünf Wiederholungen, verglichen mit deinem ersten bei derselben Übung und Ausführung. Aufwärmsätze zählen nicht.'
  };
  LADDERS.forEach(function (l) { l.bedingung = BEDINGUNG[l.metric]; });
  /* Kraft: nur dieselbe Übung und Ausführung, nur echte Sätze mit Gewicht. Ergibt je Tag die bisher größte Steigerung in Prozent.
     Der Ausgangswert ist der erste Trainingstag der Übung. Körpergewichtsübungen ohne Zusatzlast lassen sich so nicht vergleichen und fehlen. */
  function strengthMarks(acts) {
    var erst = {}, best = 0, marks = [];
    acts.filter(function (a) { return normSport(a.sportId) === 'gym' && Array.isArray(a.workoutSnapshot); })
      .slice().sort(function (a, b) { return String(a.startedAt) < String(b.startedAt) ? -1 : 1; }).forEach(function (a) {
        var tag = {};
        a.workoutSnapshot.forEach(function (u) {
          if (!u) return; var n = u.exerciseId || u.id || u.name || u.exerciseName; if (!n) return;
          var k = [n, u.variant || '', u.equipment || ''].join('|');
          (u.sets || []).forEach(function (s) {
            if (!s || s.done === false || s.warmup || /warm/i.test(s.type || s.setType || '')) return;
            var kg = num(s.weightKg) != null ? num(s.weightKg) : num(s.weight), w = num(s.reps);
            if (kg > 0 && kg < 600 && w >= 5 && !(tag[k] >= kg)) tag[k] = kg;
          });
        });
        var d = dayOf(a);
        Object.keys(tag).forEach(function (k) {
          if (!erst[k]) { erst[k] = { kg: tag[k], day: d }; return; }
          if (erst[k].day === d) { erst[k].kg = Math.max(erst[k].kg, tag[k]); return; }   /* zwei Einheiten am ersten Tag: der schwerere Satz ist der Anfang */
          var p = Math.floor((tag[k] / erst[k].kg - 1) * 100 + 1e-6);
          if (p > best) { best = p; marks.push({ day: d, v: p, id: a.id || a.clientRecordId || null }); }
        });
      });
    return { value: best, marks: marks };
  }

  /* activities: vereinheitlichte kanonische Liste (Server > lokal > Legacy,
     bereits dedupliziert). Nur abgeschlossene Einheiten zaehlen. */
  function computeAchievements(activities, opts) {
    opts = opts || {};
    /* v8-448B · Leistungsregister (engine/records-bridge.js): ist es an und geladen, zaehlen fuer Distanzen NUR
       freigegebene Werte — Einzelbestwerte nur in der Kontextklasse standard (kein Laufband-„laengster Lauf",
       keine Rolle als laengste Radeinheit), Summen in jeder Klasse. Flag aus: unveraendert. */
    var B = O.recordsBridge;
    var distOf = typeof opts.distanceOf === 'function' ? opts.distanceOf
      : (B && typeof B.mode === 'function' && B.mode() === 'on' ? B.distanceOf : null);
    var acts = (Array.isArray(activities) ? activities : []).filter(function (a) {
      return a && (!a.status || a.status === 'completed') && dayOf(a);
    });
    var per = {};   /* sport -> [{day, km}] */
    var weeks = {}; /* weekKey -> {count, kmBySport} */
    acts.forEach(function (a) {
      var sp = normSport(a.sportId);
      var day = dayOf(a);
      var km = distanceKm(a), kmSum = km;
      if (distOf) { var dd = distOf(a); if (dd && dd.handled) { km = dd.single; kmSum = dd.sum; if (dd.day) day = dd.day; } }
      (per[sp] = per[sp] || []).push({ day: day, km: km, kmSum: kmSum, id: a.id || a.clientRecordId || null });
      var wk = weekKey(day);
      if (wk) {
        var w = weeks[wk] = weeks[wk] || { count: 0, km: {}, sp: {} };
        w.count++; w.sp[sp] = 1;
        if (kmSum != null) w.km[sp] = (w.km[sp] || 0) + kmSum;
      }
    });

    function measure(l) {
      if (l.metric === 'activeWeeks' || l.metric === 'triWeeks') {
        var wl = Object.keys(weeks).sort().filter(function (k) { var s = weeks[k].sp; return l.metric === 'activeWeeks' || (s.running && s.cycling && s.swimming); });
        return { value: wl.length, dateForStep: function (s) { return wl.length >= s ? wl[s - 1] : null; } };
      }
      if (l.metric === 'strengthGain') {
        var sg = strengthMarks(acts), hit = function (s) { for (var i = 0; i < sg.marks.length; i++) if (sg.marks[i].v >= s) return sg.marks[i]; return null; };
        return { value: sg.value, dateForStep: function (s) { var h = hit(s); return h && h.day; }, belegForStep: function (s) { var h = hit(s); return h && h.id; } };
      }
      if (l.metric === 'count') {
        /* Datum der Stufe = Tag der n-ten Einheit (chronologisch). */
        var days = acts.map(dayOf).sort();
        return { value: days.length, dateForStep: function (s) { return days.length >= s ? days[s - 1] : null; } };
      }
      /* Kumulierte Distanz einer Sportart. Datum einer Stufe = Tag, an dem die Summe
         sie ERSTMALS erreicht hat (chronologisch aufsummiert, keine Rueckdatierung). */
      if (l.metric === 'sumAll') {
        var rows2 = (per[l.sport] || []).filter(function (x) { return x.kmSum != null; })
          .slice().sort(function (a, b) { return a.day < b.day ? -1 : 1; });
        var run2 = 0, marks = [];
        rows2.forEach(function (x) { run2 += x.kmSum; marks.push({ day: x.day, sum: run2, id: x.id }); });
        return { value: Math.round(run2 * 10) / 10,
          dateForStep: function (s) {
            for (var i = 0; i < marks.length; i++) if (marks[i].sum + 1e-9 >= s) return marks[i].day;
            return null;
          }, belegForStep: function (s) { for (var i = 0; i < marks.length; i++) if (marks[i].sum + 1e-9 >= s) return marks[i].id; return null; } };
      }
      /* Einheitenzahl EINER Sportart (das bestehende 'count' zaehlt sportuebergreifend). */
      if (l.metric === 'countSport') {
        var days2 = (per[l.sport] || []).map(function (x) { return x.day; }).sort();
        return { value: days2.length, dateForStep: function (s) { return days2.length >= s ? days2[s - 1] : null; } };
      }
      if (l.metric === 'maxSingle') {
        var list = (per[l.sport] || []).filter(function (x) { return x.km != null; });
        var best = null;
        list.forEach(function (x) { if (!best || x.km > best.km) best = x; });
        var sorted = list.slice().sort(function (a, b) { return a.day < b.day ? -1 : 1; });
        return { value: best ? Math.round(best.km * 10) / 10 : 0,
          dateForStep: function (s) {
            for (var i = 0; i < sorted.length; i++) if (sorted[i].km + 1e-9 >= s) return sorted[i].day;
            return null;
          }, belegForStep: function (s) { for (var i = 0; i < sorted.length; i++) if (sorted[i].km + 1e-9 >= s) return sorted[i].id; return null; } };
      }
      if (l.metric === 'maxWeekSum') {
        var rows = Object.keys(weeks).sort().map(function (wk) { return { wk: wk, km: weeks[wk].km[l.sport] || 0 }; });
        var mx = 0; rows.forEach(function (r) { if (r.km > mx) mx = r.km; });
        return { value: Math.round(mx * 10) / 10,
          dateForStep: function (s) {
            for (var i = 0; i < rows.length; i++) if (rows[i].km + 1e-9 >= s) return rows[i].wk;
            return null;
          } };
      }
      if (l.metric === 'weekStreak') {
        var keys = Object.keys(weeks).sort();
        var bestRun = 0, cur = 0, prev = null, bestEnd = null, curEnd = null;
        var stepEnd = {};   /* laenge -> Wochenschluessel, an dem diese Serienlaenge ERSTMALS stand */
        keys.forEach(function (wk) {
          var qualifies = weeks[wk].count >= 3;
          var contiguous = prev != null && (new Date(wk) - new Date(prev)) === 7 * 86400000;
          if (qualifies) { cur = (contiguous && cur > 0) ? cur + 1 : 1; curEnd = wk;
            if (!stepEnd[cur]) stepEnd[cur] = wk;
            if (cur > bestRun) { bestRun = cur; bestEnd = curEnd; } }
          else cur = 0;
          prev = wk;
        });
        return { value: bestRun, dateForStep: function (s) { return stepEnd[s] || (bestRun >= s ? bestEnd : null); } };
      }
      return { value: 0, dateForStep: function () { return null; } };
    }

    var milestones = [], medals = [];
    LADDERS.forEach(function (l) {
      var m = measure(l);
      var next = null, achieved = [];
      l.steps.forEach(function (s) {
        if (m.value + 1e-9 >= s) achieved.push({ step: s, date: m.dateForStep(s), beleg: m.belegForStep ? m.belegForStep(s) : null });
        else if (next == null) next = s;
      });
      var last = achieved.length ? achieved[achieved.length - 1] : null;
      milestones.push({
        id: l.id, label: l.label, unit: l.unit, icon: l.icon,
        current: m.value, next: next, lastAchieved: last,
        progress: next != null ? Math.max(0, Math.min(100, Math.round(m.value / next * 100))) : 100,
        done: next == null && achieved.length > 0,
        assessable: m.value > 0 || acts.length > 0
      });
      achieved.forEach(function (a2) {
        medals.push({ ladderId: l.id, icon: l.icon, label: l.label,
          step: a2.step, unit: l.unit, date: a2.date, beleg: a2.beleg, bedingung: l.bedingung, woche: /[wW]eek/.test(l.metric),
          next: l.steps[l.steps.indexOf(a2.step) + 1] || null, current: m.value,
          title: l.label + ': ' + (a2.step % 1 ? a2.step.toFixed(1).replace('.', ',') : a2.step) + l.unit });
      });
    });
    /* Neueste Medaille zuerst; Meilensteine: angefangene (mit echtem Ist) zuerst,
       danach nach Naehe zur naechsten Stufe. */
    medals.sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
    milestones.sort(function (a, b) {
      if ((b.current > 0) !== (a.current > 0)) return (b.current > 0) ? 1 : -1;
      return (b.progress - a.progress);
    });
    return { milestones: milestones, medals: medals,
      activityCount: acts.length, source: distOf ? 'ledger' : 'activities',
      provenance: distOf ? 'Aus dem Leistungsregister: nur geprüfte Distanzen, Einzelbestwerte ohne Laufband/Rolle.'
        : 'Gemessen aus deinen abgeschlossenen Aktivitäten — reine Arithmetik, keine Schätzung.' };
  }

  var api = { LADDERS: LADDERS, computeAchievements: computeAchievements, weekKey: weekKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.achievements = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
