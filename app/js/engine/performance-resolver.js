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
  var VERSION = 'performance-resolver@6';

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
  function _wasHard(a, o, needSec) {
    var sm = a.summary || {}, day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || null), hx = o.hrMax || null, lt = null;
    try { if (!hx && O.hfMaxAt) hx = O.hfMaxAt(day) || null; if (!hx && O.sourceContract) hx = (O.sourceContract.hfMax(o.profile) || {}).value || null; } catch (e) {}
    try { lt = O.lthrAt ? O.lthrAt(day) : null; } catch (e) {}
    var avg = sm.avgHr != null ? sm.avgHr : a.avgHr, rpe = sm.rpe != null ? sm.rpe : a.rpe;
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
  function runningInput(profile, opts) {
    var o = Object.assign({ profile: profile }, opts || {}), byId = {};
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
      races.push({ distanceKm: km, durationMin: min, date: b.measuredAt || null,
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
      /* v8-479: die Anstrengung entscheidet, nicht der Name. Derselbe lockere 10er ergab als „Long Run“ oder „Tempo“ eine Prognose
         und als „Easy“ keine. Beleg ist nur ein Lauf, der als Ganzes hart war. */
      if (min >= 15 && _wasHard(a, o, min * 60)) workouts.push({ distanceKm: km, durationMin: min, date: day, type: 'tempo' });
    });

    /* Zielzeit — der schwächste Beleg, aber besser als gar keiner. */
    var run = _fields(_sportEntry(profile, 'running'));
    var tKm = distanceKmOf(run.distance) || distanceKmOf((profile && profile.primaryGoal) || null);
    var tMin = minutesOf(run.targetTime, tKm);
    if (tKm > 0 && tMin > 0) goalTarget = { distanceKm: tKm, targetMin: tMin };

    return { today: o.today || null, races: races, workouts: workouts, goalTarget: goalTarget,
      level: run.level || (profile && profile.level) || null };
  }

  /* ---- Rad und Schwimmen ---- */
  function cyclingInput(profile, opts) {
    var o = opts || {}, f = _fields(_sportEntry(profile, 'cycling'));
    var tests = ((profile && profile.performance && profile.performance.tests) || [])
      .filter(function (t) { return t && String(t.sportId || '').toLowerCase() === 'cycling'; });
    var latest = tests.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0] || null;
    var ftp = null; var n = parseFloat(f.ftp); if (n > 0) ftp = n;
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
    out.sports.running = PZ.resolve(Object.assign(runningInput(profile, o), { goalTarget: null }));
    out.sports.cycling = PZ.resolveFor('cycling', cyclingInput(profile, o));
    out.sports.swimming = PZ.resolveFor('swimming', swimmingInput(profile, o));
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
