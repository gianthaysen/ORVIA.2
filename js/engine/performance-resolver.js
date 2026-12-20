/* ============================================================
   ORVIA · engine/performance-resolver — vom PROFIL zu den Leistungszonen

   `performance-zones.js` rechnet, kennt aber das Profil nicht: Es bekommt
   Referenzleistungen hereingereicht. Dieses Modul ist die fehlende Verbindung —
   es liest ALLES, was der Nutzer eingegeben hat, und macht daraus die Eingabe
   für jede Sportart. Vorgabe des Nutzers: „Bezieh dich immer auf das komplette
   Benutzerprofil, was so eingeht, was man eingibt."

   GELESEN WERDEN (und zwar alle, nicht eine Auswahl):
     performance.personalBests[]        Bestzeiten mit Distanz, Zeit, Datum
     sports[].fields.targetTime         Zielzeit → nur `estimated`, nie mehr
     sports[].fields.raceDate/distance  Zielwettkampf als Kontext
     sports[].fields.ftp                FTP aus dem Radprofil
     sports[].fields.pace100            Schwimm-Pace je 100 m
     sports[].fields.level              Leistungsstand → steuert den Testweg
     performance.tests[]                durchgeführte Einstiegstests
     Aktivitäten                        harte Läufe als abgeleitete Referenz

   WARUM ALLE QUELLEN UND NICHT DIE BESTE: Weil „die beste" erst nach dem
   Einsammeln feststeht. Ein Wettkampf von vor acht Monaten kann schlechter sein
   als ein Test von letzter Woche — die Gewichtung aus Quelle, Distanz und Alter
   entscheidet das in performance-zones, nicht eine Vorauswahl hier.

   WAS DIESES MODUL NICHT TUT: raten. Fehlt für eine Sportart jede Referenz,
   liefert es für diese Sportart `ok:false` samt passendem Testvorschlag — und
   für die anderen trotzdem echte Zonen. Kein Alles-oder-nichts.

   Liest das Profil, schreibt nichts. Das Bezugsdatum kommt herein.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  /* @3 (v8-390): runningInput liest Distanz, Dauer und Datum jetzt auch in der
     kanonischen Activity-Form (summary.distanceKm, durationSeconds, startedAt). Vorher
     verwarf der Guard jede echte Aktivitaet und der Beleg 'harte Laeufe' war im
     Produktivpfad immer leer — die Leistungszonen stuetzten sich nur auf Tests und
     Zielzeit. Verhaltensaenderung, also neue Version. */
  var VERSION = 'performance-resolver@11';

  /* Distanzangaben aus dem Profil sind Freitext („10 km", „half_marathon",
     „400m"). Sie werden hier EINMAL gedeutet, statt an jeder Auswertungsstelle
     erneut. Unbekanntes ergibt null und wird verworfen — nicht geschätzt. */
  var NAMED_KM = { '5k': 5, '5km': 5, '10k': 10, '10km': 10, 'halbmarathon': 21.0975,
    'half_marathon': 21.0975, 'hm': 21.0975, 'marathon': 42.195, 'zehner': 10, 'fuenfer': 5 };
  function distanceKmOf(raw) {
    if (raw == null) return null;
    if (typeof raw === 'number') return raw > 0 ? raw : null;
    var s = String(raw).toLowerCase().replace(',', '.').trim();
    var named = NAMED_KM[s.replace(/[\s_-]/g, '')];
    if (named) return named;
    var m = s.match(/([\d.]+)\s*(km|k|m)\b/);
    if (m) { var n = parseFloat(m[1]); if (!(n > 0)) return null; return m[2] === 'm' ? n / 1000 : n; }
    var plain = parseFloat(s);
    return plain > 0 ? plain : null;
  }
  /* Zeitangaben — und hier liegt eine Falle, die beim Testen aufgefallen ist:
     „1:50" als Zielzeit fuer einen Halbmarathon meint 1 Stunde 50 Minuten,
     „48:30" fuer 10 km dagegen 48 Minuten 30 Sekunden. Dieselbe Schreibweise,
     zwei Bedeutungen. Die erste Fassung las beides als Minuten:Sekunden und
     machte aus 1:50 → 1,8 Minuten — eine Halbmarathon-Zielzeit von unter zwei
     Minuten, die dann brav in Zonen umgerechnet worden waere.

     Aufgeloest wird das NICHT ueber die Groesse der Zahlen (fehleranfaellig),
     sondern ueber Plausibilitaet: Bei bekannter Distanz gewinnt die Lesart, die
     eine realistische Pace ergibt (2–15 min/km). Bleiben beide plausibel oder
     ist keine Distanz bekannt, entscheidet die konservative Regel — bei einem
     ersten Wert unter 10 ist Stunden:Minuten gemeint. */
  var PACE_MIN = 2, PACE_MAX = 15;
  function minutesOf(raw, distanceKm) {
    if (raw == null) return null;
    if (typeof raw === 'number') return raw > 0 ? raw : null;
    var s = String(raw).trim();
    var parts = s.split(':').map(function (x) { return parseFloat(x); });
    if (parts.some(isNaN)) return null;
    if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
    if (parts.length !== 2) return parts[0] > 0 ? parts[0] : null;

    var asMinSec = parts[0] + parts[1] / 60;      // 48:30 → 48,5 min
    var asHourMin = parts[0] * 60 + parts[1];     // 1:50  → 110 min
    if (distanceKm > 0) {
      var pA = asMinSec / distanceKm, pB = asHourMin / distanceKm;
      var okA = pA >= PACE_MIN && pA <= PACE_MAX, okB = pB >= PACE_MIN && pB <= PACE_MAX;
      if (okA && !okB) return asMinSec;
      if (okB && !okA) return asHourMin;
    }
    return parts[0] < 10 ? asHourMin : asMinSec;
  }
  function _sportEntry(profile, sportId) {
    var sports = (profile && profile.sports) || [];
    for (var i = 0; i < sports.length; i++) {
      if (sports[i] && String(sports[i].sportId || '').toLowerCase() === sportId) return sports[i];
    }
    return null;
  }
  function _fields(entry) { return (entry && (entry.fields || entry)) || {}; }

  /* ---- Laufreferenzen aus dem gesamten Profil ---- */
  function _isRace(a) { var m = (a && a.metrics) || {}; return m.runType === 'race' || (a && a.runType === 'race'); }
  /* Hart als Ganzes: mittlerer Puls ab 85 % HFmax (bzw. 95 % des Schwellenpulses), oder die halbe Dauer ueber 85 % HFmax im Verlauf,
     ohne Puls nur mit RPE ab 8. Produktregel. Ohne Angabe: kein Beleg. */
  /* v8-483 · Der harte ABSCHNITT eines Laufs statt des ganzen Laufs. Ein Tempolauf mit Ein- und Auslaufen ergab als Ganzes eine Schwelle,
     die 12 bis 17 % zu langsam war (Langzeitsimulation). Laengster Block ab 85 % der Hoechstherzfrequenz, Unterbrechung bis 60 s erlaubt,
     mindestens 15 min. Er bleibt ein Trainingsbeleg, also eine Untergrenze der Leistung. → { km, min } | null (kein Verlauf, zu kurz) */
  function _hardBlock(a, o) {
    var st = (a.metrics && a.metrics.streams) || {}, T = st.time, H = st.heart_rate, D = st.distance, hx = o.hrMax || null, day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || null);
    try { if (!hx && O.hfMaxAt) hx = O.hfMaxAt(day) || null; if (!hx && O.sourceContract) hx = (O.sourceContract.hfMax(o.profile) || {}).value || null; } catch (e) {}
    if (!(hx > 100) || !Array.isArray(T) || !Array.isArray(H) || !Array.isArray(D) || T.length < 20 || T.length !== H.length || T.length !== D.length) return null;
    /* Distanz kommt in m oder km: an der Gesamtstrecke erkannt, nicht angenommen. Passt beides nicht, gibt es keinen Beleg. */
    var tot = (a.summary && a.summary.distanceKm) || a.distanceKm, end = D[D.length - 1], f = tot > 0 && Math.abs(end / 1000 / tot - 1) < 0.1 ? 0.001 : tot > 0 && Math.abs(end / tot - 1) < 0.1 ? 1 : null; if (!f) return null;
    var best = null, s0 = -1, last = -1;
    for (var i = 0; i < T.length; i++) {
      if (H[i] >= hx * 0.85 && H[i] <= hx * 1.06) { if (s0 < 0 || T[i] - T[last] > 60) s0 = i; last = i; if (D[i] > D[s0] && (!best || T[i] - T[s0] > best.sec)) best = { sec: T[i] - T[s0], km: (D[i] - D[s0]) * f }; }
    }
    return best && best.sec >= 900 && best.km >= 2 ? { km: Math.round(best.km * 100) / 100, min: best.sec / 60 } : null;
  }
  function _wasHard(a, o, needSec) {
    var sm = a.summary || {}, day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || null), hx = o.hrMax || null, lt = null;
    try { if (!hx && O.hfMaxAt) hx = O.hfMaxAt(day) || null; if (!hx && O.sourceContract) hx = (O.sourceContract.hfMax(o.profile) || {}).value || null; } catch (e) {}
    try { lt = O.lthrAt ? O.lthrAt(day) : null; } catch (e) {}
    var avg = sm.avgHr != null ? sm.avgHr : a.avgHr, rpe = sm.rpe != null ? sm.rpe : a.rpe, km = sm.distanceKm || a.distanceKm || 0, up = sm.elevationM || 0;
    /* v8-480: hoher Puls allein genuegt nicht. Gegenbelege: leicht empfunden, viele Hoehenmeter, Laufband, krank, lange Unterbrechungen. */
    if (rpe > 0 && rpe <= 5) return false;
    if (km > 0 && up / (km * 1000) > 0.015) return false;
    if (/treadmill|indoor_running|laufband/i.test(String((a.metrics && a.metrics.garmin && a.metrics.garmin.type_key) || '') + ' ' + String(sm.name || a.title || ''))) return false;
    try { if (typeof DB !== 'undefined' && DB && DB[day] && DB[day].morning && DB[day].morning.ill) return false; } catch (e) {}
    var st0 = a.metrics && a.metrics.streams && a.metrics.streams.time; if (Array.isArray(st0) && st0.length > 10) { var gap = 0; for (var g = 1; g < st0.length; g++) if (st0[g] - st0[g - 1] > 45) gap += st0[g] - st0[g - 1]; if (gap > (a.durationSeconds || st0[st0.length - 1]) * 0.1) return false; }
    if (avg > 40 && (hx > 100 || lt > 100)) {
      if (hx > 100 && avg > hx * 1.03) return false;   /* unmoeglich: Messfehler */
      if (avg >= (lt > 100 ? Math.min(lt * 0.95, hx > 100 ? hx * 0.88 : Infinity) : hx * 0.85)) return true;
    }
    var st = (a.metrics && a.metrics.streams) || null;
    if (st && hx > 100 && Array.isArray(st.time) && Array.isArray(st.heart_rate) && st.time.length === st.heart_rate.length) {
      var h = 0; for (var i = 1; i < st.time.length; i++) { var dt = st.time[i] - st.time[i - 1]; if (dt > 0 && dt <= 30 && st.heart_rate[i] >= hx * 0.85 && st.heart_rate[i] <= hx * 1.06) h += dt; }
      return h >= needSec * 0.5;
    }
    return !(avg > 40) && rpe >= 8;
  }
  /* v8-480 · PLAUSIBILITAET, bevor eine Leistung Zonen aendert.
       schneller als rund Weltklasse                                  → verworfen (GPS- oder Tippfehler)
       aus einer Aktivitaet, ueber 6 % schneller als alles andere     → wartet, bis eine zweite Leistung (3 %) sie stuetzt
       von Hand, ueber 12 % schneller als jedes andere Rennen         → wartet auf Bestaetigung (confirmedRefs)
       harter Lauf, ueber 6 % langsamer als eine Leistung der letzten 180 Tage → kein Beleg (Hitze, Muedigkeit, nicht ausbelastet) */
  function _plausible(races, workouts, today, okRefs) {
    var eq = function (r) { return r.durationMin * Math.pow(10 / r.distanceKm, 1.06); }, key = function (r) { return [r.date || '', Math.round(r.distanceKm * 10) / 10, Math.round(r.durationMin * 60)].join('|'); };
    var age = function (r) { return r.date && today ? (Date.parse(today) - Date.parse(r.date)) / 864e5 : 999; }, pending = [], all = races.concat(workouts).filter(function (r) { return eq(r) >= 26; });
    var keep = function (r, train) {
      if (eq(r) < 26) return false; if (r.confirmed || okRefs[key(r)]) return true;
      var oth = all.filter(function (x) { return x !== r && (train || r.auto || races.indexOf(x) >= 0) && !(x.date === r.date && Math.abs(x.distanceKm - r.distanceKm) < 0.6) && age(x) <= 400; }); if (!oth.length) return true;
      /* Ueber verschiedene Distanzen ist der Abfall individuell (Exponent 1,06 bis 1,25): verglichen wird mit dem jeweils noch Moeglichen. */
      var fast = function (x) { return x.durationMin * Math.pow(r.distanceKm / x.distanceKm, r.distanceKm < x.distanceKm ? 1.25 : 1.06); }, slow = function (x) { return x.durationMin * Math.pow(r.distanceKm / x.distanceKm, r.distanceKm < x.distanceKm ? 1.06 : 1.25); };
      var lim = train || r.auto ? 0.94 : 0.88;
      if (r.durationMin < Math.min.apply(null, oth.map(fast)) * lim) { pending.push({ distanceKm: r.distanceKm, durationMin: r.durationMin, date: r.date, key: key(r) }); return false; }
      /* v8-487: ein hartes Training am (verschobenen) Wettkampftag sieht aus wie das Rennen. Ohne Bestaetigung zaehlt es nur, wenn es nicht
         deutlich langsamer ist als andere Leistungen der letzten 180 Tage: eine schnelle Zeit belegt Leistung auch ohne Startnummer, eine langsame beweist nichts. */
      if (train || r.unmarked) { var rec = oth.filter(function (x) { return age(x) <= 180; }).map(slow); if (rec.length && r.durationMin > Math.min.apply(null, rec) * 1.06) return false; }
      return true;
    };
    /* Zwei auffaellige Leistungen stuetzen sich gegenseitig: dann ist base schon schnell genug und beide zaehlen. */
    var R1 = races.filter(function (r) { return keep(r, false); }), W1 = workouts.filter(function (r) { return keep(r, true); });
    return { races: R1, workouts: W1, pending: pending };
  }
  function runningInput(profile, opts) {
    var o = Object.assign({ profile: profile }, opts || {}), byId = {};
    /* v8-485 · Das eigene Rennen zaehlt auch ohne die Markierung „Wettkampf“: am Zieltag, Zieldistanz (−2 bis +5 % wegen der GPS-Messung) und als
       Ganzes hart. Vorher galt es nur als harter Trainingslauf, also als schwacher Beleg. Gewertet wird die amtliche Distanz, nicht die der Uhr. */
    var RD = {}, KM = { run_5k: 5, run_10k: 10, half_marathon: 21.0975, marathon: 42.195 }; ((profile && profile.goals) || []).forEach(function (g) { if (g && KM[g.category] && /^\d{4}-\d\d-\d\d$/.test(String(g.targetDate))) RD[g.targetDate] = KM[g.category]; });
    var RL = (profile && profile.performance && profile.performance.raceLog) || {}; Object.keys(RL).forEach(function (d) { if (RL[d] && RL[d].km > 0 && !RD[d]) RD[d] = RL[d].km; });
    (Array.isArray(o.activities) ? o.activities : []).forEach(function (a) { if (a) [a.id, a.clientRecordId, a.sourceRecordId].forEach(function (k) { if (k) byId[String(k)] = a; }); });
    var races = [], workouts = [], goalTarget = null;

    var pbs = (profile && profile.performance && profile.performance.personalBests) || [];
    (Array.isArray(pbs) ? pbs : []).forEach(function (b) {
      if (!b) return;
      var sid = String(b.sportId || 'running').toLowerCase();
      if (sid && sid !== 'running') return;
      var km = distanceKmOf(b.distance);
      var min = b.timeSeconds > 0 ? b.timeSeconds / 60 : minutesOf(b.time, km);
      if (!(km > 0) || !(min > 0)) return;
      /* Bestzeit im Wettkampfkontext ist ein Wettkampf; sonst ein Test. Der
         Unterschied ist nicht kosmetisch — er bestimmt die Konfidenz. */
      var ctx = String(b.context || '').toLowerCase();
      /* v8-479: aus einer Aktivitaet gemessene Bestzeiten sind nur dann ein Test, wenn der Lauf dort wirklich hart war. Die schnellsten
         10 km eines lockeren Laufs sind eine Bestzeit, aber kein Leistungsbeleg. Ist die Aktivitaet nicht auffindbar: schwaecherer Beleg. */
      if (b.source === 'activity' && !/wettkampf|race|rennen/.test(ctx)) {
        var act = b.extra && byId[String(b.extra.activityId)];
        if (act && _isRace(act)) ctx = 'wettkampf';
        else if (act && !_wasHard(act, o, min * 60)) return;
        else if (!act) { workouts.push({ distanceKm: km, durationMin: min, date: b.measuredAt || null, type: 'tempo' }); return; }
      }
      races.push({ distanceKm: km, durationMin: min, date: b.measuredAt || null, auto: b.source === 'activity', confirmed: b.confirmed === true,
        kind: /wettkampf|race|rennen/.test(ctx) ? 'race' : 'test' });
    });

    /* Ausdrücklich durchgeführte Einstiegstests. */
    var tests = (profile && profile.performance && profile.performance.tests) || [];
    (Array.isArray(tests) ? tests : []).forEach(function (t) {
      if (!t || String(t.sportId || 'running').toLowerCase() !== 'running') return;
      var conv = O.performanceZones && O.performanceZones.fromTest ? O.performanceZones.fromTest('running', t) : null;
      if (conv && conv.distanceKm > 0 && conv.durationMin > 0) {
        races.push({ distanceKm: conv.distanceKm, durationMin: conv.durationMin, date: t.date || null, kind: 'test' });
      }
    });

    /* Harte Läufe aus den Aktivitäten — abgeleitet, nie gemessen.

       v8-390 (P0): Dieser Block las Distanz, Dauer und Datum AUSSCHLIESSLICH in der
       Legacy-/Testform (a.distanceKm, a.durationMin/durationSec, a.date/localDate). Die
       KANONISCHEN Aktivitäten aus activityStore.listActivities() — genau die, die ui.js
       hier hereinreicht - tragen Distanz unter summary.distanceKm, die Dauer als
       durationSeconds und das Datum als startedAt. Folge: km und min blieben null, der
       Guard verwarf JEDE echte Aktivität, und workouts war im Produktivpfad immer leer.
       Die Leistungszonen stützten sich damit nur auf Tests und die Zielzeit; die
       „harten Läufe" waren eine Rubrik ohne Inhalt.
       Dieselbe Fehlerklasse wie im capacity-adapter (sportId vs. sport, P0 2026-08-06)
       und in load-history (durationSeconds/startedAt, v8-389). Kanonisch zuerst,
       Legacy-/Testform als Rückfall — nichts erfunden, nur beide Namen gelesen. */
    (Array.isArray(o.activities) ? o.activities : []).forEach(function (a) {
      if (!a) return;
      var sid = String(a.sportId || a.sport || '').toLowerCase();
      if (sid && sid.indexOf('run') < 0 && sid !== 'running' && sid !== 'laufen') return;
      var sum = (a.summary && typeof a.summary === 'object') ? a.summary : {};
      var km = sum.distanceKm != null ? sum.distanceKm
        : (sum.distanceM > 0 ? sum.distanceM / 1000
          : (a.distanceKm != null ? a.distanceKm : (a.distanceM > 0 ? a.distanceM / 1000 : null)));
      var min = a.durationSeconds > 0 ? a.durationSeconds / 60
        : (a.durationMin != null ? a.durationMin : (a.durationSec > 0 ? a.durationSec / 60 : null));
      if (!(km > 0) || !(min > 0)) return;
      var day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || a.localDate || null);
      if (_isRace(a)) { races.push({ distanceKm: km, durationMin: min, date: day, kind: 'race' }); return; }
      if (RD[day] && km >= RD[day] * 0.98 && km <= RD[day] * 1.05 && _wasHard(a, o, min * 60)) { races.push({ distanceKm: RD[day], durationMin: min, date: day, kind: 'race', unmarked: true, auto: true }); return; }   /* v8-487: unbestaetigt — siehe keep() */
      /* v8-479: die Anstrengung entscheidet, nicht der Name. Derselbe lockere 10er ergab als „Long Run“ oder „Tempo“ eine Prognose
         und als „Easy“ keine. Beleg ist nur ein Lauf, der als Ganzes hart war. */
      if (min >= 15 && _wasHard(a, o, min * 60)) { var hb = _hardBlock(a, o); workouts.push({ distanceKm: hb ? hb.km : km, durationMin: hb ? hb.min : min, date: day, type: 'tempo' }); }
    });

    var sane = _plausible(races, workouts, o.today, (profile && profile.performance && profile.performance.confirmedRefs) || {}); races = sane.races; workouts = sane.workouts;

    /* Zielzeit — der schwächste Beleg, aber besser als gar keiner. */
    var run = _fields(_sportEntry(profile, 'running'));
    var tKm = distanceKmOf(run.distance) || distanceKmOf((profile && profile.primaryGoal) || null);
    var tMin = minutesOf(run.targetTime, tKm);
    if (tKm > 0 && tMin > 0) goalTarget = { distanceKm: tKm, targetMin: tMin };

    return { today: o.today || null, races: races, workouts: workouts, goalTarget: goalTarget, pending: sane.pending,
      level: run.level || (profile && profile.level) || null };
  }

  /* ---- Rad und Schwimmen ---- */
  function cyclingInput(profile, opts) {
    var o = opts || {}, f = _fields(_sportEntry(profile, 'cycling'));
    var tests = ((profile && profile.performance && profile.performance.tests) || [])
      .filter(function (t) { return t && String(t.sportId || '').toLowerCase() === 'cycling'; });
    var latest = tests.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0] || null;
    /* v8-482: die im Profil unter Ausdauerwerte gespeicherte FTP hatte keinen Leser und blieb wirkungslos. Sie gilt vor dem alten Sportfeld. */
    var ftp = null, own = profile && profile.performance && profile.performance.ftp; var n = parseFloat(own && own.valueWatts) || parseFloat(f.ftp); if (n > 0) ftp = n;
    return { today: o.today || null, test: latest, ftpWatts: ftp,
      thresholdHr: parseFloat(f.thresholdHr) > 0 ? parseFloat(f.thresholdHr) : null,
      level: f.level || null };
  }
  function swimmingInput(profile, opts) {
    var o = opts || {}, f = _fields(_sportEntry(profile, 'swimming'));
    var tests = ((profile && profile.performance && profile.performance.tests) || [])
      .filter(function (t) { return t && String(t.sportId || '').toLowerCase() === 'swimming'; });
    var latest = tests.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0] || null;
    /* pace100 im Profil ist eine TRAININGS-Pace, keine Schwelle — als CSS
       verwendet wäre sie systematisch zu langsam. Sie zählt daher nur, wenn
       kein Test vorliegt, und wird in performance-zones als `estimated`
       geführt (kein `test`-Objekt ⇒ direct === null). */
    var css = null; var p = O.performanceZones ? null : null;
    var pace = f.pace100 != null ? String(f.pace100) : '';
    var mm = pace.match(/(\d+):(\d{1,2})/);
    if (mm) css = parseInt(mm[1], 10) * 60 + parseInt(mm[2], 10);
    return { today: o.today || null, test: latest, cssSecPer100: css, level: f.level || null };
  }

  /* v8-477 · LEISTUNGSVERLAUF: hat das Athletenmodell seit der letzten Messung eine Aenderung erkannt (adj), gilt dieser Stand.
     o.at = Stichtag: frueher absolvierte Einheiten werden mit dem damals gueltigen Wert gezeigt. Eine neue Messung ersetzt ihn. */
  function _applyEpochs(out, epochs, o) {
    var AM = O.athleteModel, PZ = O.performanceZones; if (!AM || !epochs || !o.today) return;
    var day = o.at || o.today, age = function (e) { return Math.max(0, Math.round((Date.parse(o.today + 'T12:00Z') - Date.parse(e.from + 'T12:00Z')) / 864e5)); };
    ['running', 'cycling', 'swimming'].forEach(function (s) {
      var e = AM.at(epochs, s, day), now = AM.at(epochs, s, o.today), x;
      if (!e && now && day < o.today) { out.sports[s] = { ok: false, sportId: s, confidence: 'unknown', reason: 'before_first_value', version: VERSION, references: [] }; return; }   /* damals war noch nichts bekannt */
      if (!e || (!e.adj && e === now)) return;
      var rf = out.sports[s] && out.sports[s].confidence === 'strong' && out.sports[s].reference; if (e === now && rf && rf.date && rf.date > e.from) return;   /* eben eingetragene Messung geht vor */
      if (s === 'running') x = PZ.resolve({ today: o.today, races: [{ distanceKm: 3600 / e.value, durationMin: 60, date: e.from, kind: 'test' }] });
      else x = PZ.resolveFor(s, s === 'cycling' ? { today: o.today, date: e.from, ftpWatts: e.value, thresholdHr: (out.sports[s] || {}).thresholdHr } : { today: o.today, date: e.from, cssSecPer100: e.value });
      if (!x || !x.ok) return;
      if (s === 'running') x.pending = (out.sports[s] || {}).pending || [];
      x.confidence = e.adj ? 'moderate' : (out.sports[s] || {}).confidence || 'moderate'; x.ageDays = age(e); x.epoch = { value: e.value, from: e.from, why: e.why };
      if (e.adj && x.reference) x.reference.source = e.why === 'watch' ? 'watch' : 'trend';
      if (s === 'running') { x.references = (out.sports[s] || {}).references || x.references; x.agreement = (out.sports[s] || {}).agreement || null; }
      out.sports[s] = x;
    });
  }

  /* ---- Alles auf einmal: das Leistungsbild des Nutzers ---- */
  function resolveAll(profile, opts) {
    var o = Object.assign({}, opts || {});
    /* Alle Aufrufer sehen dieselben Laeufe, auch wenn sie keine mitgeben. */
    if (!Array.isArray(o.activities)) { try { o.activities = O.activityStore && O.activityStore.listActivities ? O.activityStore.listActivities() : []; } catch (e) { o.activities = []; } }
    var PZ = O.performanceZones;
    if (!PZ) return { ok: false, reason: 'performance_zones_missing', version: VERSION, sports: {} };
    var out = { ok: true, version: VERSION, sports: {} };
    /* v8-478: die Wunschzeit ist kein Leistungsbeleg. Ohne Rennen, Test oder harten Lauf ist die Leistung unbekannt. */
    var _ri = runningInput(profile, o), _pend = _ri.pending; out.sports.running = PZ.resolve(Object.assign(_ri, { goalTarget: null }));
    out.sports.cycling = PZ.resolveFor('cycling', cyclingInput(profile, o));
    out.sports.swimming = PZ.resolveFor('swimming', swimmingInput(profile, o));
    out.sports.running.pending = _pend;
    _applyEpochs(out, (profile && profile.performance && profile.performance.epochs) || null, o);
    /* Übersicht: wofür gibt es Zonen, wofür nicht — und was fehlt jeweils. */
    out.summary = ['running', 'cycling', 'swimming'].map(function (s) {
      var r = out.sports[s];
      return { sportId: s, ok: !!r.ok, confidence: r.confidence,
        /* 0b: freshness/ageRatio statt staleness — eine Skala fuer die ganze
           Engine, gemessen gegen die quellenspezifische Grenze. */
        freshness: r.ok ? r.freshness : null,
        ageRatio: r.ok ? r.ageRatio : null,
        missing: r.ok ? null : (r.path ? r.path.prompt : r.detail) };
    });
    out.anyOk = out.summary.some(function (x) { return x.ok; });
    return out;
  }

  var api = { VERSION: VERSION, resolveAll: resolveAll,
    runningInput: runningInput, cyclingInput: cyclingInput, swimmingInput: swimmingInput,
    distanceKmOf: distanceKmOf, minutesOf: minutesOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.performanceResolver = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
