/* ============================================================
   ORVIA · engine/garmin-sets (v8-488) — Garmin-Krafteinheit → Uebungen und Saetze

   Quelle ist der vorhandene Zusatzabruf metrics.ext.exercise_sets (Worker, get_activity_exercise_sets). Ergebnis ist derselbe
   workoutSnapshot wie bei einem ORVIA-Workout: Kraftprofil, Muskelvolumen und Aktivitaetsseite lesen ihn ohne Sonderweg.

   REGELN
     • Aktiver Satz und Pause werden nie vermischt: nur setType ACTIVE ist ein Satz, REST ist die Pause DANACH, alles andere wird gezaehlt, nicht gedeutet.
     • Fehlt Gewicht oder Wiederholung, bleibt der Wert null (unbekannt). Eine 0 von Garmin beim Gewicht heisst „nichts eingetragen“:
       bei Koerpergewichtsuebungen ist das Koerpergewicht, sonst unbekannt — nie 0 kg.
     • Einheit: belegt fuer DIESE Quelle (Garmin Connect, exerciseSets.weight): Rohwert ÷ 1000 = kg (Gramm). Beleg: scripts/satztest.py am 18.12.2026,
       49 Saetze aus fuenf Einheiten, Garmin Connect und Uhrdatei stimmten ueberein (SOURCE_UNIT). o.unit === false schaltet das ab (Gewicht bleibt leer).
       Passt eine Antwort nicht in das Gramm-Muster (Gewicht unter 0,5 kg), gilt die Einheit fuer DIESE Antwort als offen.
     • Pruefung je Satz (check), nach echten Daten vom 18.12.2026:
         - Dauer: die Uhr misst vom Druecken bis zum naechsten Druecken. Unter 5 s = nachgetragen, ueber 180 s = Pause steckt mit drin. Beides: Dauer unbekannt,
           nie 0 und nie die Rohzahl. Die Dauer fliesst in keine Rechnung.
         - Satz ohne Wiederholungen direkt (≤ 15 s) vor einem Satz derselben Uebung mit demselben Gewicht und mit Wiederholungen: EIN Satz (zusammengefuehrt).
         - Satz ohne Wiederholungen sonst: unvollstaendig, nicht gewertet.
         - zwei gleiche Saetze (Uebung, Gewicht, Wiederholungen), beide unter 5 s, weniger als 15 s auseinander: der zweite ist vielleicht doppelt. Nicht gewertet,
           bis der Nutzer ihn bestaetigt (edits[id].ok). Kann einen echten Satz zurueckhalten — das ist gewollt: lieber ein Satz zu wenig als einer zu viel.
         - mehr als 50 Wiederholungen oder mehr als 300 kg: unplausibel, nicht gewertet.
         - Uebung: UNKNOWN, nur Kategorie ohne Namen (z. B. „FLYE/“) oder Erkennungssicherheit unter 90 %: unbekannt, solange der Nutzer sie nicht zuordnet.
         - Klimmzuege und andere Koerpergewichtsuebungen mit Gewicht: das Gewicht ist ZUSATZgewicht (load 'added'). Das Koerpergewicht rechnet
           strength-profile dazu; hier wird nie addiert. 0 kg bei einer Gewichtsuebung heisst „nichts eingetragen“, nicht 0 kg.
       Bestaetigt der Nutzer einen Satz (edits[id].ok), zaehlt er trotz Hinweis. Ausnahme: unplausible Werte muss er korrigieren.
     • Auswertung: toSnapshot enthaelt nur vollstaendig geklaerte Saetze (Uebung, Wiederholungen, Last). Der Rest wird nur angezeigt.
     • Uebung: zuerst die eigene Zuordnung des Nutzers, dann eine feste Tabelle gleichbedeutender Namen. Nie nach Aehnlichkeit geraten.
     • Eigene Korrekturen haengen am Zeitstempel des Satzes und gewinnen immer, auch nach erneutem Abgleich.
   REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var VERSION = 'garmin-sets@3', SOURCE_UNIT = 1000, DUR_MIN = 5, DUR_MAX = 180, JOIN_S = 15, MIN_PROB = 90, MAX_REPS = 50, MAX_KG = 300;
  /* Garmin-Name (FIT-Katalog) → [ORVIA-Slug | null, deutscher Name]. Ein Slug steht nur, wo dieselbe Uebung gemeint ist. */
  var T = {
    'pull_up/pull_up': ['pullup', 'Klimmzüge'], 'pull_up/wide_grip_pull_up': ['pullup', 'Klimmzüge weit'], 'pull_up/weighted_pull_up': ['pullup', 'Klimmzüge mit Zusatzgewicht'],
    'pull_up/chin_up': ['chinup', 'Klimmzüge Untergriff'], 'pull_up/weighted_chin_up': ['chinup', 'Klimmzüge Untergriff mit Zusatzgewicht'], 'pull_up/neutral_grip_pull_up': [null, 'Klimmzüge neutral'],
    'pull_up/band_assisted_pull_up': [null, 'Klimmzüge mit Band'], 'pull_up/banded_pull_ups': [null, 'Klimmzüge mit Band'], 'pull_up/band_assisted_chin_up': [null, 'Klimmzüge Untergriff mit Band'],
    'pull_up/lat_pulldown': ['lat_pulldown', 'Latzug'], 'pull_up/wide_grip_lat_pulldown': ['lat_pulldown', 'Latzug weit'], 'pull_up/close_grip_lat_pulldown': [null, 'Latzug eng'], 'pull_up/reverse_grip_pulldown': [null, 'Latzug Untergriff'],
    'pull_up/straight_arm_pulldown': ['straight_arm_pulldown', 'Überzug am Kabel'],
    'row/row': ['row', 'Rudern'], 'row/barbell_row': ['barbell_row', 'Langhantelrudern'], 'row/bent_over_row_with_barbell': ['barbell_row', 'Langhantelrudern'], 'row/dumbbell_row': ['db_row', 'Kurzhantelrudern'],
    'row/bent_over_row_with_dumbell': ['db_row', 'Kurzhantelrudern'], 'row/seated_cable_row': ['cable_row', 'Rudern am Kabel'], 'row/chest_supported_dumbbell_row': ['chest_supported_row', 'Rudern brustgestützt'],
    'row/t_bar_row': [null, 'T-Bar-Rudern'], 'row/face_pull': ['face_pull', 'Face Pulls'], 'row/inverted_row': [null, 'Rudern im Hang'],
    'flye/incline_reverse_flye': ['reverse_fly', 'Reverse Fly'], 'flye/cable_crossover': ['cable_fly', 'Fly am Kabel'], 'flye/dumbbell_flye': [null, 'Fly Kurzhantel'], 'flye/incline_dumbbell_flye': [null, 'Fly Kurzhantel schräg'],
    'lateral_raise/seated_rear_lateral_raise': ['reverse_fly', 'Reverse Fly sitzend'], 'lateral_raise/bent_over_lateral_raise': ['reverse_fly', 'Reverse Fly vorgebeugt'],
    'lateral_raise/dumbbell_lateral_raise': [null, 'Seitheben'], 'lateral_raise/seated_lateral_raise': [null, 'Seitheben sitzend'], 'lateral_raise/one_arm_cable_lateral_raise': ['cable_lateral_raise', 'Seitheben am Kabel'], 'lateral_raise/front_raise': [null, 'Frontheben'],
    'curl/barbell_biceps_curl': ['barbell_curl', 'Langhantel-Curls'], 'curl/dumbbell_biceps_curl': ['db_curl', 'Kurzhantel-Curls'], 'curl/standing_dumbbell_biceps_curl': ['db_curl', 'Kurzhantel-Curls'], 'curl/seated_dumbbell_biceps_curl': ['db_curl', 'Kurzhantel-Curls sitzend'],
    'curl/dumbbell_hammer_curl': ['hammer_curl', 'Hammercurls'], 'curl/cable_hammer_curl': ['hammer_curl', 'Hammercurls am Kabel'], 'curl/incline_dumbbell_biceps_curl': ['incline_curl', 'Schrägbank-Curls'], 'curl/cable_biceps_curl': [null, 'Bizepscurls am Kabel'],
    'curl/ez_bar_preacher_curl': [null, 'Preacher Curls'], 'curl/standing_ez_bar_biceps_curl': [null, 'SZ-Curls'],
    'bench_press/barbell_bench_press': ['bench_press', 'Bankdrücken'], 'bench_press/dumbbell_bench_press': ['db_bench_press', 'Kurzhantel-Bankdrücken'], 'bench_press/incline_dumbbell_bench_press': ['db_incline_press', 'Schrägbankdrücken Kurzhantel'], 'bench_press/incline_barbell_bench_press': [null, 'Schrägbankdrücken'],
    'push_up/push_up': ['pushup', 'Liegestütze'], 'shoulder_press/barbell_shoulder_press': ['overhead_press', 'Schulterdrücken'], 'shoulder_press/dumbbell_shoulder_press': ['db_shoulder_press', 'Schulterdrücken Kurzhantel'], 'shoulder_press/seated_dumbbell_shoulder_press': ['db_shoulder_press', 'Schulterdrücken Kurzhantel sitzend'],
    'triceps_extension/triceps_pressdown': [null, 'Trizepsdrücken am Kabel'], 'triceps_extension/rope_pressdown': [null, 'Trizepsdrücken am Seil'], 'triceps_extension/body_weight_dip': [null, 'Dips'], 'triceps_extension/weighted_dip': [null, 'Dips mit Zusatzgewicht'],
    'squat/squat': ['squat', 'Kniebeuge'], 'squat/barbell_back_squat': ['squat', 'Kniebeuge'], 'squat/barbell_front_squat': ['front_squat', 'Frontkniebeuge'], 'squat/leg_press': ['leg_press', 'Beinpresse'], 'squat/barbell_hack_squat': [null, 'Hackenschmidt-Kniebeuge'], 'squat/goblet_squat': [null, 'Goblet Squat'], 'squat/step_up': ['step_up', 'Step-ups'],
    'deadlift/barbell_deadlift': ['deadlift', 'Kreuzheben'], 'deadlift/romanian_deadlift': ['romanian_deadlift', 'Rumänisches Kreuzheben'], 'leg_curl/leg_curl': ['leg_curl', 'Beinbeuger'], 'crunch/leg_extensions': [null, 'Beinstrecker'],
    'hip_raise/barbell_hip_thrust_with_bench': ['hip_thrust', 'Hip Thrust'], 'hip_raise/barbell_hip_thrust_on_floor': ['glute_bridge', 'Glute Bridge'], 'lunge/walking_lunge': ['walking_lunge', 'Ausfallschritte gehend'], 'lunge/lunge': [null, 'Ausfallschritte'], 'lunge/dumbbell_bulgarian_split_squat': [null, 'Bulgarian Split Squat'],
    'calf_raise/standing_calf_raise': ['standing_calf_raise', 'Wadenheben stehend'], 'calf_raise/seated_calf_raise': ['seated_calf_raise', 'Wadenheben sitzend'], 'shrug/barbell_shrug': [null, 'Shrugs'], 'shrug/dumbbell_shrug': [null, 'Shrugs Kurzhantel'],
    'plank/plank': [null, 'Plank'], 'plank/side_plank': [null, 'Seitstütz'], 'crunch/crunch': [null, 'Crunches'], 'core/russian_twist': [null, 'Russian Twist'], 'leg_raise/hanging_leg_raise': [null, 'Beinheben im Hang']
  };
  var CAT = { pull_up: 'Klimmzug/Latzug', row: 'Rudern', curl: 'Curls', flye: 'Fly', lateral_raise: 'Seitheben', shrug: 'Shrugs', triceps_extension: 'Trizeps', calf_raise: 'Wadenheben', shoulder_press: 'Schulterdrücken', bench_press: 'Bankdrücken', leg_curl: 'Beinbeuger', hip_raise: 'Hüftstreckung', deadlift: 'Kreuzheben', squat: 'Kniebeuge', lunge: 'Ausfallschritt', push_up: 'Liegestütze', hyperextension: 'Rückenstrecker', plank: 'Plank', crunch: 'Crunches', core: 'Rumpf', hip_stability: 'Hüftstabilität', leg_raise: 'Beinheben', cardio: 'Cardio', warm_up: 'Aufwärmen', total_body: 'Ganzkörper', carry: 'Carry', chop: 'Chop', olympic_lift: 'Gewichtheben', plyo: 'Sprünge', sit_up: 'Sit-ups', hip_swing: 'Hüftschwung' };
  var BW = /^(pull_up\/(?!.*(pulldown|pullover))|push_up\/|plank\/|crunch\/(?!.*(cable|leg_extensions))|core\/|leg_raise\/|sit_up\/|hip_stability\/|row\/(.*inverted|ring_row)|triceps_extension\/.*dip|lateral_raise\/(muscle_up|bar_muscle_up))/;
  var ASSIST = /(band_assisted|banded_pull|assisted)/, SINGLE = /(one_arm|single_arm|one_leg|single_leg|one_legged|alternating)/;
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, low = function (s) { return String(s == null ? '' : s).toLowerCase(); };
  var ms = function (s) { if (num(s) != null) return s; var t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(String(s || '')) ? s : s + 'Z'); return isFinite(t) ? t : null; };

  function list(raw) { var l = Array.isArray(raw) ? raw : raw && Array.isArray(raw.exerciseSets) ? raw.exerciseSets : null; return l ? l.filter(function (x) { return x && typeof x === 'object'; }) : null; }
  function exerciseOf(s) { var e = (Array.isArray(s.exercises) ? s.exercises : []).filter(function (x) { return x && x.category && low(x.category) !== 'unknown'; }).sort(function (a, b) { return (num(b.probability) || 0) - (num(a.probability) || 0); })[0]; return e ? { category: low(e.category), name: e.name ? low(e.name) : null, probability: num(e.probability) } : null; }
  /* Wie sicher ist die Uebung? 'unknown' | 'category_only' | 'uncertain' | 'named' */
  function exState(g) { return !g ? 'unknown' : g.probability != null && g.probability < MIN_PROB ? 'uncertain' : !g.name ? 'category_only' : 'named'; }
  function pretty(x) { if (!x) return 'Übung unbekannt'; var t = x.name && T[x.category + '/' + x.name]; if (t) return t[1]; return x.name ? x.name.replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }) : (CAT[x.category] || x.category.replace(/_/g, ' ')); }

  /* parse(raw, { map, edits }) — map: { 'pull_up/lat_pulldown': { exerciseId, slug, name, muscles, movementPattern } }, edits: { <Zeitstempel ms>: { kg, reps, key, drop } } */
  function parse(raw, o) {
    o = o || {}; var L = list(raw); if (!L) return { ok: false, reason: 'no_sets' };
    L = L.map(function (s, i) { return { s: s, i: num(s.messageIndex) != null ? s.messageIndex : i, t: ms(s.startTime) }; }).sort(function (a, b) { return a.t != null && b.t != null && a.t !== b.t ? a.t - b.t : a.i - b.i; });
    var seen = {}, kinds = { active: 0, rest: 0, other: 0, back2back: 0 }, anyKg = L.some(function (x) { return num(x.s.weight) > 0; }), odd = L.some(function (x) { var w = num(x.s.weight); return w > 0 && w < 500; }), unit = o.unit === false ? null : (o.unit === 1000 || o.unit == null) && !odd ? 1000 : null, lastType = null;
    var map = o.map || {}, edits = o.edits || {}, out = [], byKey = {}, prev = null, seq = [];
    L.forEach(function (x) {
      var s = x.s, type = String(s.setType || '').toUpperCase(), id = x.t != null ? String(x.t) : 'i' + x.i;
      if (type === 'REST') { kinds.rest++; lastType = 'REST'; if (prev && num(s.duration) != null) prev.restS = Math.round((prev.restS || 0) + s.duration); return; }
      if (type !== 'ACTIVE') { kinds.other++; lastType = type; return; } if (lastType === 'ACTIVE') kinds.back2back++; lastType = 'ACTIVE';
      if (seen[id]) return; seen[id] = 1; kinds.active++;
      var g = exerciseOf(s), gk = g ? g.category + '/' + (g.name || '') : 'unknown/', e = edits[id] || {}, xs = e.key ? 'named' : exState(g), key = e.key || (xs === 'uncertain' ? 'uncertain/' + gk : gk), own = map[key], t = xs === 'named' ? T[key] : null, bw = BW.test(key), assist = ASSIST.test(key);
      var w = num(s.weight), kg = null, src = 'unknown';
      if (w > 0 && unit) { kg = Math.round(w / unit * 100) / 100; src = 'garmin'; } else if (w > 0) src = 'unit_open'; else if (bw) src = 'bodyweight';
      var reps = num(s.repetitionCount); if (!(reps > 0)) reps = null;
      if (num(e.kg) != null) { kg = e.kg; src = 'manual'; } if (num(e.reps) != null) reps = e.reps;
      var E = byKey[key]; if (!E) { E = byKey[key] = { key: key, garmin: g, exercise: own ? 'own' : xs, name: own && own.name || (e.key ? pretty({ category: key.split('/')[0], name: key.split('/')[1] || null }) : pretty(g)), slug: own ? own.slug || null : t ? t[0] : null, exerciseId: own && own.exerciseId || null, muscles: own && own.muscles || null, movementPattern: own && own.movementPattern || null, known: !!(own || (t && t[0])), load: bw && !assist ? 'added' : assist ? 'assisted' : 'external', mapped: own ? 'own' : t && t[0] ? 'table' : 'none', bodyweight: bw, assisted: assist, singleSide: SINGLE.test(key), sets: [] }; out.push(E); }
      var d = num(s.duration), dur = d == null ? 'unknown' : d < DUR_MIN ? 'logged_later' : d > DUR_MAX ? 'includes_rest' : 'measured';
      var cur = { id: id, setNumber: E.sets.length + 1, reps: reps, kg: kg, kgFrom: src, raw: w > 0 ? w : null, durationS: dur === 'measured' ? Math.round(d) : null, durFrom: dur, rawDurationS: d, restS: null, startedAt: x.t != null ? new Date(x.t).toISOString() : null, dropped: e.drop === true, edited: !!edits[id], confirmed: e.ok === true, order: kinds.active, probability: g ? g.probability : null, check: 'ok', t: x.t };
      /* Bruchstueck: der vorige Satz derselben Uebung und desselben Rohgewichts hatte keine Wiederholungen und liegt hoechstens 15 s (Pause eingeschlossen) davor */
      var p0 = prev, gap = p0 && p0.t != null && x.t != null ? (x.t - p0.t) / 1000 - (num(p0.rawDurationS) || 0) : null;
      if (p0 && p0.key === key && p0.reps == null && reps != null && p0.raw === cur.raw && gap != null && gap <= JOIN_S && !p0.edited) { p0.reps = reps; p0.check = 'joined'; p0.joined = id; if (p0.durFrom !== 'measured' && dur === 'measured') { p0.durationS = cur.durationS; p0.durFrom = dur; } prev = p0; return; }
      if (p0 && p0.key === key && reps != null && p0.reps === reps && p0.raw === cur.raw && p0.durFrom === 'logged_later' && dur === 'logged_later' && gap != null && gap < JOIN_S) cur.check = 'maybe_duplicate';
      if (reps != null && reps > MAX_REPS || kg != null && kg > MAX_KG) cur.check = 'implausible';
      if (dur === 'includes_rest') cur.restIn = true;
      cur.key = key; prev = cur; E.sets.push(cur); seq.push(key);
    });
    if (!kinds.active) return { ok: false, reason: 'no_active_sets', counts: kinds };
    out.forEach(function (E) { E.sets.forEach(function (q, j) { q.setNumber = j + 1; if (q.reps == null && q.check === 'ok') q.check = 'no_reps'; if (q.restIn) q.restS = null; delete q.t; delete q.key; delete q.restIn; }); });
    /* Supersatz nur als Vermutung: zwei Uebungen im direkten Wechsel, mindestens A B A B. */
    for (var i = 0; i + 3 < seq.length; i++) if (seq[i] !== seq[i + 1] && seq[i] === seq[i + 2] && seq[i + 1] === seq[i + 3]) { byKey[seq[i]].supersetWith = seq[i + 1]; byKey[seq[i + 1]].supersetWith = seq[i]; }
    return { ok: true, version: VERSION, exercises: out, counts: kinds, unitOpen: anyKg && !unit, unitFrom: unit ? (o.unit === 1000 ? 'user' : 'source') : odd ? 'odd_response' : o.unit === false ? 'off' : null, checks: checks(out), missing: { kg: cnt(out, function (s, e) { return s.kg == null && s.kgFrom !== 'bodyweight'; }), reps: cnt(out, function (s) { return s.reps == null; }), exercise: out.filter(function (e) { return !e.known; }).length }, mark: mark(L, map, edits, unit) };
  }
  /* Vergleich mit Garmin Connect: pairs [{ raw, kg }]. Belegt erst bei zwei verschiedenen Gewichten ab 5 kg, die ALLE auf ÷ 1000 passen. */
  function unitCheck(pairs) {
    var g = (pairs || []).filter(function (p) { return p && num(p.raw) > 0 && num(p.kg) >= 5; }), bad = g.filter(function (p) { return Math.abs(p.raw / 1000 - p.kg) > 0.06 + 0.002 * p.kg; });
    if (bad.length) return { ok: false, reason: 'mismatch', bad: bad }; var d = {}; g.forEach(function (p) { d[Math.round(p.kg * 2)] = 1; });
    return Object.keys(d).length >= 2 ? { ok: true, unit: 1000, n: g.length } : { ok: false, reason: 'need_more', n: g.length };
  }
  function checks(ex) { var c = {}; ex.forEach(function (e) { e.sets.forEach(function (s) { c[s.check] = (c[s.check] || 0) + 1; var k = 'dur_' + s.durFrom; c[k] = (c[k] || 0) + 1; }); }); return c; }
  /* Zaehlt der Satz fuer Kraftprofil und Belastung? Unplausibel nie (erst korrigieren), sonst Hinweise nur nach Bestaetigung. */
  function counts(s) { if (s.dropped || s.reps == null) return false; if (s.check === 'implausible') return false; return s.check === 'ok' || s.check === 'joined' || s.confirmed; }
  function cnt(ex, f) { return ex.reduce(function (n, e) { return n + e.sets.filter(function (s) { return !s.dropped && f(s, e); }).length; }, 0); }
  function mark(L, map, edits, unit) { var s = JSON.stringify([VERSION, L.map(function (x) { return [x.t, x.s.setType, x.s.repetitionCount, x.s.weight, x.s.duration, (x.s.exercises || []).map(function (e) { return [e.category, e.name, e.probability]; })]; }), map, edits, unit]), h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + s.length; }

  /* Form von activity-store.snapshotExercises. Assistierte Saetze tragen kein Gewicht (die Hilfe ist keine Last), das steht in der Notiz. */
  function toSnapshot(p) {
    if (!p || !p.ok) return null;
    var klar = function (s) { return counts(s) && (s.kg != null || s.kgFrom === 'bodyweight'); };
    return p.exercises.filter(function (e) { return e.known; }).map(function (e, i) {
      return { order: i, exerciseId: e.exerciseId, exerciseNameSnapshot: e.name, slug: e.slug, baseSlug: e.slug, movementPattern: e.movementPattern, muscles: e.muscles, supersetGroup: null, garminKey: e.key,
        sets: (e.assisted ? e.sets.filter(counts) : e.sets.filter(klar)).map(function (s, j) { return { setNumber: j + 1, setType: 'working', weight: e.assisted ? null : s.kg, reps: s.reps, rir: null, rpe: null, completed: true, note: e.assisted ? 'mit Unterstützung' : e.load === 'added' && s.kg ? 'Zusatzgewicht' : null, loadKind: e.load, durationS: s.durationS, restS: s.restS, garminSet: s.id }; }) };
    }).filter(function (e) { return e.sets.length; });
  }
  var api = { VERSION: VERSION, TABLE: T, SOURCE_UNIT: SOURCE_UNIT, parse: parse, toSnapshot: toSnapshot, unitCheck: unitCheck, counts: counts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.garminSets = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
