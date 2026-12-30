/* ============================================================
   ORVIA · training-tools (v8-482) — Garmin-Saetze, FTP und Watt, Wunschtage
   Rechnung in engine/{garmin-sets,bike-power,week-wishes,session-dose}; hier nur Laden, Speichern und Anzeige.
   Gespeichert wird je Thema an EINER Stelle: Saetze im workoutSnapshot der Aktivitaet, eigene Korrekturen in metrics.corrections.sets,
   Zuordnungen in PROFILE.garminExercises, Vorlagen in PROFILE.gymTemplates, FTP in PROFILE.performance.ftp, Wunschtage in PROFILE.planWishes.
   ============================================================ */
(function () {
  var O = window.ORVIA = window.ORVIA || {}, T = function (k, p) { return _uiT('ui.tt_' + k, p); }, E = function (s) { return gmEsc(String(s == null ? '' : s)); };
  var save = function () { if (typeof saveProfile === 'function') saveProfile(); }, $ = function (id) { return document.getElementById(id); };
  var LINES = [['Laufen', 'Laufen'], ['Rad', 'Rad'], ['Schwimmen', 'Schwimmen'], ['Gym', 'Kraft']], MAX_FETCH = 12, DAYS = 180;

  /* ---------- Garmin-Saetze ---------- */
  var raw = {}, busy = false;   /* Rohantwort nur im Arbeitsspeicher */
  function map() { return PROFILE.garminExercises || {}; }
  /* Gewichtseinheit: fuer Garmin Connect belegt (Gramm, satztest 18.12.2026), garmin-sets rechnet sie selbst um. unitOff schaltet das ab.
     Auswertung bleibt eine Freigabe des Nutzers (use). Ohne sie zeigt ORVIA die Saetze nur an; auch mit ihr zaehlen nur gepruefte Saetze (garmin-sets.counts). */
  function gate() { return PROFILE && PROFILE.garminSets || {}; }
  function unit() { var g = gate(); return g.unit === 1000 ? 1000 : g.unitOff ? false : null; }
  function edits(a) { var c = a.metrics && a.metrics.corrections && a.metrics.corrections.sets; return c && c.edits || {}; }
  function parsed(a) { var r = raw[a.id]; return r && r.sets ? O.garminSets.parse(r.sets, { map: map(), edits: edits(a), unit: unit() }) : null; }
  function store(a, p) { if (!p || !p.ok || !gate().use || !p.unitFrom || a.linkedActivityId || (a.garminSets && a.garminSets.mark === p.mark)) return false; return O.activityStore.setGarminSets(a.id, O.garminSets.toSnapshot(p), { mark: p.mark, missing: p.missing, at: new Date().toISOString() }).ok; }
  function load(a) {
    if (raw[a.id] && raw[a.id].done) return Promise.resolve(raw[a.id]); var repo = O.repos && O.repos.activity; if (!repo || !repo.fetchExt) return Promise.resolve(null);
    return Promise.resolve(repo.fetchExt(a.id)).then(function (r) { if (!r || !r.success) return null; return keep(a.id, r.data && r.data.ext); }).catch(function () { return null; });
  }
  function open(a) { return a && a.source === 'garmin' && a.sportId === 'gym' && a.id && !a.linkedActivityId && !(O.activityStore.isTombstoned && O.activityStore.isTombstoned(a)); }
  function keep(id, x) { x = x || {}; return raw[id] = { done: true, sets: x.exercise_sets || null, state: x.extras && x.extras.exercise_sets || null, summary: x.list && x.list.summarizedExerciseSets || null }; }
  /* Aus der Listenantwort des Abgleichs, ohne weiteren Abruf. */
  function take(rows) { var n = 0; rows.forEach(function (r) { if (!r || r.source !== 'garmin' || r.sport_id !== 'gym' || !r.metrics || !r.metrics.ext) return; keep(r.id, r.metrics.ext); var a = find(r.id); if (a && open(a) && store(a, parsed(a))) n++; }); return n; }
  /* Im Hintergrund: hoechstens zwoelf Abrufe je Lauf, neueste zuerst. Die letzten sieben Tage werden taeglich neu verglichen (Garmin-Korrekturen). */
  function sync() {
    if (busy || !gate().use || !O.activityStore || !O.garminSets || !O.user || navigator.onLine === false) return Promise.resolve(0); busy = true; var t = Date.now(), n = 0;
    var L = O.activityStore.listActivities().filter(function (a) { if (!open(a) || t - Date.parse(a.startedAt) > DAYS * 864e5) return false; var g = a.garminSets; return !g || (t - Date.parse(a.startedAt) < 7 * 864e5 && t - Date.parse(g.at) > 864e5); }).sort(function (p, q) { return String(p.startedAt) < String(q.startedAt) ? 1 : -1; }).slice(0, MAX_FETCH);
    return L.reduce(function (p, a) { return p.then(function () { delete raw[a.id]; return load(a); }).then(function () { if (store(a, parsed(a))) n++; }); }, Promise.resolve()).then(function () { busy = false; return n; }, function () { busy = false; return n; });
  }
  function again(aid) { var a = find(aid); if (a) store(a, parsed(a)); if (typeof gmActRedrawKeep === 'function') gmActRedrawKeep(); }
  function find(aid) { return O.activityStore.listActivities().filter(function (x) { return x.id === aid || x.clientRecordId === aid; })[0] || null; }
  function setText(s) { var w = s.kg != null ? fmtDe(s.kg) + ' kg' : s.kgFrom === 'bodyweight' ? T('koerper') : s.raw != null ? T('kg_roh', { r: fmtDe(s.raw) }) : T('kg_fehlt'); return w + ' <span class="gs-x">×</span> ' + (s.reps != null ? s.reps : T('wdh_fehlt')); }
  /* Anzeige auf der Aktivitaetsseite. null = nicht zustaendig, dann bleibt die bisherige Anzeige. */
  function gymHtml(a) {
    if (!a || a.source !== 'garmin' || a.sportId !== 'gym' || !O.garminSets) return null; var r = raw[a.id];
    if (!r) { load(a).then(function (x) { if (!x) return; store(find(a.id) || a, parsed(a)); gmActRedrawKeep(); }); return a.workoutSnapshot && a.workoutSnapshot.length ? null : '<p class="muted">' + E(T('laden')) + '</p>'; }
    var p = parsed(a), id = E(a.id);
    if (!p || !p.ok) {
      var S = Array.isArray(r.summary) ? r.summary : [], h = S.map(function (x) { var q = O.garminSets.parse([{ setType: 'ACTIVE', exercises: [{ category: x.category, name: x.subCategory || x.name || null }] }]); return '<div class="gymset-row tt-sum"><b>' + E(q.ok ? q.exercises[0].name : x.category) + '</b><span>' + E([x.sets != null ? T('n_saetze', { n: x.sets }) : null, x.reps != null ? x.reps + ' ' + T('wdh') : null].filter(Boolean).join(' · ')) + '</span></div>'; }).join('');
      return h + '<p class="muted" style="margin-top:10px">' + E(T(r.state === 'empty' ? 'leer' : r.state === 'failed' ? 'fehler' : 'aus')) + '</p>';
    }
    var m = p.missing, w = [ m.exercise ? T('x_uebung', { n: m.exercise }) : null, m.kg ? T('x_kg', { n: m.kg }) : null, m.reps ? T('x_wdh', { n: m.reps }) : null].filter(Boolean);
    return p.exercises.map(function (e) {
      var rows = e.sets.map(function (s, i) { return '<button type="button" class="gymset-row tt-set' + (s.dropped ? ' tt-off' : '') + '" onclick="ORVIA.trainingTools.editSet(\'' + id + '\',\'' + s.id + '\')"><span>' + E(T('satz', { n: i + 1 })) + '</span><strong>' + setText(s) + '</strong><em>' + E([s.durationS ? s.durationS + ' s' : null, s.restS ? T('pause', { s: gmAaClock(s.restS) }) : null, s.check !== 'ok' ? T('c_' + s.check) : null, s.confirmed ? T('bestaetigt') : null, s.edited ? T('geaendert') : null].filter(Boolean).join(' · ')) + '</em></button>'; }).join('');
      var sup = e.supersetWith ? p.exercises.filter(function (x) { return x.key === e.supersetWith; })[0] : null;
      return '<div class="gymex"><div class="gymex-head"><b>' + E(e.name) + '</b><span>' + E([e.assisted ? T('hilfe') : null, e.singleSide ? T('seite') : null, sup ? T('supersatz', { n: sup.name }) : null].filter(Boolean).join(' · ')) + '</span></div>' + rows + (e.known ? '' : '<button type="button" class="btn sec tt-as" onclick="ORVIA.trainingTools.assign(\'' + id + '\',\'' + E(e.key) + '\')">' + E(T('zuordnen')) + '</button>') + '</div>';
    }).join('') + gateHtml(p, id) + (w.length ? '<p class="muted" style="margin-top:10px">' + E(w.join(' · ')) + '</p>' : '') + '<button type="button" class="btn sec" style="margin-top:12px" onclick="ORVIA.trainingTools.template(\'' + id + '\')">' + E(T('vorlage')) + '</button>';
  }
  function gateHtml(p, id) {
    var b = function (f, k, s) { return '<button type="button" class="btn' + (s ? ' sec' : '') + ' tt-as" onclick="ORVIA.trainingTools.' + f + '(\'' + id + '\')">' + E(T(k)) + '</button>'; }, t = function (k) { return '<p class="muted" style="margin-top:10px">' + E(T(k)) + '</p>'; };
    if (p.unitOpen) return t(p.unitFrom === 'odd_response' ? 'einheit_abweichend' : 'einheit_offen') + b('checkUnit', 'einheit_pruefen'); if (!p.unitFrom) return '';
    return gate().use ? t('aus_an') + b('useSets', 'aus_stop', 1) : t('aus_aus') + b('useSets', 'aus_start');
  }
  /* Einheit belegen: der Nutzer liest die kg in Garmin Connect ab, ORVIA prueft den Faktor. Ein einziger Widerspruch verhindert die Freigabe. */
  function checkUnit(aid) {
    var a = find(aid), p = a && parsed(a), seen = {}, L = []; if (!p || !p.ok) return; p.exercises.forEach(function (e) { e.sets.forEach(function (s, i) { if (s.raw != null && !s.edited && !seen[s.raw] && L.length < 4) { seen[s.raw] = 1; L.push({ raw: s.raw, l: e.name + ', ' + T('satz', { n: i + 1 }) }); } }); });
    openSheet({ id: '_ttUnit', title: E(T('einheit_pruefen')), body: '<p class="muted">' + E(T('einheit_t')) + '</p>' + L.map(function (x, i) { return '<div class="gm-field"><label for="tt_u' + i + '">' + E(x.l + ' (' + T('roh', { r: fmtDe(x.raw) }) + ')') + '</label><input id="tt_u' + i + '" inputmode="decimal" placeholder="kg"></div>'; }).join('') + '<p class="ob2-err" id="tt_er" role="alert"></p>', actions: '<button class="btn" id="tt_ok">' + E(T('speichern')) + '</button>' });
    $('tt_ok').onclick = function () {
      var P = L.map(function (x, i) { var v = $('tt_u' + i).value.trim().replace(',', '.'); return v === '' ? null : { raw: x.raw, kg: Number(v) }; }).filter(Boolean), all = (gate().pairs || []).concat(P), r = O.garminSets.unitCheck(all);
      if (!r.ok && r.reason === 'mismatch') { $('tt_er').textContent = T('einheit_falsch', { r: fmtDe(r.bad[0].raw), k: fmtDe(r.bad[0].kg) }); return; }
      PROFILE.garminSets = Object.assign({}, gate(), { pairs: all.slice(-12) }, r.ok ? { unit: 1000, unitAt: todayStr() } : {}); save(); if (!r.ok) { $('tt_er').textContent = T('einheit_mehr'); return; } _closeM('_ttUnit'); toast(T('einheit_ok')); again(aid);
    };
  }
  function useSets(aid) {
    var on = !gate().use; PROFILE.garminSets = Object.assign({}, gate(), { use: on, useAt: todayStr() }); save();
    O.activityStore.listActivities().forEach(function (a) { if (!on && a.garminSets) O.activityStore.setGarminSets(a.id, null, null); else if (on && raw[a.id]) store(a, parsed(a)); }); again(aid);
  }
  function lib(cb) { gmExLibEnsure(function (L) { cb(Object.keys(L || {}).map(function (k) { return { exerciseId: k, name: L[k].name, slug: L[k].slug || null, movementPattern: L[k].movementPattern || L[k].movement_pattern || null }; }).filter(function (x) { return x.name; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); })); }); }
  function assign(aid, key) {
    var done = false; lib(function (L) { if (done) return; done = true;
      openSheet({ id: '_ttMap', title: E(T('zuordnen')), body: '<p class="muted">' + E(T('zuordnen_t')) + '</p><div class="gm-field"><label for="tt_ex">' + E(T('uebung')) + '</label><select id="tt_ex"><option value="">' + E(T('waehlen')) + '</option>' + L.map(function (x) { return '<option value="' + E(x.exerciseId) + '">' + E(x.name) + '</option>'; }).join('') + '</select></div>' + (L.length ? '' : '<p class="muted">' + E(T('bib_fehlt')) + '</p>'),
        actions: '<button class="btn" id="tt_ok">' + E(T('speichern')) + '</button>' });
      $('tt_ok').onclick = function () { var x = L.filter(function (y) { return y.exerciseId === $('tt_ex').value; })[0]; if (!x) return; PROFILE.garminExercises = Object.assign({}, map()); PROFILE.garminExercises[key] = x; save(); _closeM('_ttMap'); Object.keys(raw).forEach(function (i) { var a = find(i); if (a) store(a, parsed(a)); }); again(aid); };
    });
  }
  function editSet(aid, sid) {
    var a = find(aid), p = a && parsed(a), s = null, e = null; if (!p || !p.ok) return; p.exercises.forEach(function (x) { x.sets.forEach(function (y) { if (y.id === sid) { s = y; e = x; } }); }); if (!s) return;
    openSheet({ id: '_ttSet', title: E(e.name), body: '<div class="gm-field"><label for="tt_kg">' + E(T('gewicht')) + '</label><input id="tt_kg" inputmode="decimal" value="' + (s.kg != null ? fmtDe(s.kg) : '') + '"></div><div class="gm-field"><label for="tt_re">' + E(T('wiederholungen')) + '</label><input id="tt_re" inputmode="numeric" value="' + (s.reps != null ? s.reps : '') + '"></div>' + (s.check === 'maybe_duplicate' ? '<label class="tt-chk"><input type="checkbox" id="tt_okc"' + (s.confirmed ? ' checked' : '') + '> ' + E(T('echt')) + '</label>' : '') + '<label class="tt-chk"><input type="checkbox" id="tt_dr"' + (s.dropped ? ' checked' : '') + '> ' + E(T('nicht_werten')) + '</label><p class="muted">' + E(T('korrektur_t')) + '</p><p class="ob2-err" id="tt_er" role="alert"></p>',
      actions: '<button class="btn" id="tt_ok">' + E(T('speichern')) + '</button>' + (s.edited ? '<button class="btn sec" id="tt_un">' + E(T('zurueck')) + '</button>' : '') });
    var put = function (v) { var x = Object.assign({}, edits(a)); if (v) x[sid] = v; else delete x[sid]; O.activityStore.setSetEdits(aid, x); _closeM('_ttSet'); again(aid); try { O.activitySync && O.activitySync.flushPendingActivities(); } catch (_) { } };
    var n = function (id) { var v = $(id).value.trim().replace(',', '.'); return v === '' ? null : Number(v); };
    $('tt_ok').onclick = function () { var k = n('tt_kg'), r = n('tt_re'); if ((k != null && !(k >= 0 && k <= 500)) || (r != null && !(r >= 1 && r <= 200 && r % 1 === 0))) { $('tt_er').textContent = T('wert_falsch'); return; } var v = {}; if (k != null && k !== s.kg) v.kg = k; if (r != null && r !== s.reps) v.reps = r; if ($('tt_dr').checked) v.drop = true; if ($('tt_okc') && $('tt_okc').checked && !v.drop) v.ok = true; var o = edits(a)[sid] || {}; if (k != null && v.kg == null && o.kg != null) v.kg = o.kg; if (r != null && v.reps == null && o.reps != null) v.reps = o.reps; put(Object.keys(v).length ? v : null); };
    if ($('tt_un')) $('tt_un').onclick = function () { put(null); };
  }
  /* Vorlage aus einer absolvierten Einheit. Uebernommen wird nur Belegtes: Uebung, Satzzahl, Spanne der Wiederholungen, zuletzt bewegtes Gewicht. */
  function templateOf(a) {
    var p = parsed(a); if (!p || !p.ok) return null; var skip = [], ex = [];
    p.exercises.forEach(function (e) { var S = e.sets.filter(O.garminSets.counts); if (!S.length) return; var id = e.exerciseId; if (!id && e.slug && typeof _gmExLib !== 'undefined' && _gmExLib) id = Object.keys(_gmExLib).filter(function (k) { return _gmExLib[k].slug === e.slug; })[0] || null; if (!id) { skip.push(e.name); return; }
      var r = S.map(function (s) { return s.reps; }).filter(function (x) { return x != null; }), k = S.map(function (s) { return s.kg; }).filter(function (x) { return x != null; }); ex.push({ exerciseId: id, name: e.name, sets: S.length, minReps: r.length ? Math.min.apply(null, r) : null, maxReps: r.length ? Math.max.apply(null, r) : null, targetWeightKg: k.length && !e.assisted ? k[k.length - 1] : null, targetRir: null }); });
    return { exercises: ex, skipped: skip };
  }
  function template(aid) {
    var a = find(aid); gmExLibEnsure(function () { if ($('tt_nm')) return; var t = a && templateOf(a); if (!t) return;
      openSheet({ id: '_ttTpl', title: E(T('vorlage')), body: '<div class="gm-field"><label for="tt_nm">' + E(T('name')) + '</label><input id="tt_nm" maxlength="40" value="' + E((a.title || '').slice(0, 40) || 'Pull') + '"></div>' + t.exercises.map(function (e) { return '<div class="gymset-row tt-sum"><b>' + E(e.name) + '</b><span>' + E(e.sets + ' × ' + (e.minReps == null ? '?' : e.minReps === e.maxReps ? e.minReps : e.minReps + '–' + e.maxReps) + (e.targetWeightKg != null ? ' · ' + fmtDe(e.targetWeightKg) + ' kg' : '')) + '</span></div>'; }).join('') + (t.skipped.length ? '<p class="muted">' + E(T('vorlage_fehlt', { l: t.skipped.join(', ') })) + '</p>' : '') + '<p class="muted">' + E(T('vorlage_t')) + '</p>',
        actions: t.exercises.length ? '<button class="btn" id="tt_ok">' + E(T('speichern')) + '</button>' : '' });
      if ($('tt_ok')) $('tt_ok').onclick = function () { var n = $('tt_nm').value.trim(); if (!n) return; var L = (PROFILE.gymTemplates || []).filter(function (x) { return x.name.toLowerCase() !== n.toLowerCase(); }); L.push({ id: 'gt' + Date.now().toString(36), name: n, exercises: t.exercises, from: a.id, at: todayStr() }); PROFILE.gymTemplates = L.slice(-20); save(); _closeM('_ttTpl'); toast(T('vorlage_ok')); };
    });
  }
  function templateOptions(di, ii) { var L = PROFILE && PROFILE.gymTemplates || []; return L.length ? '<div class="pe-ex-add"><select aria-label="' + E(T('vorlage_nehmen')) + '" onchange="ORVIA.trainingTools.useTemplate(' + di + ',' + ii + ',this.value)"><option value="">' + E(T('vorlage_nehmen')) + '</option>' + L.map(function (x) { return '<option value="' + E(x.id) + '">' + E(x.name) + '</option>'; }).join('') + '</select></div>' : ''; }
  function useTemplate(di, ii, id) { var t = (PROFILE.gymTemplates || []).filter(function (x) { return x.id === id; })[0]; if (!t) return; var l = []; t.exercises.forEach(function (e) { var r = O.strengthPlan.insertExercise(l, { exerciseId: e.exerciseId, sets: e.sets, minReps: e.minReps, maxReps: e.maxReps, targetWeightKg: e.targetWeightKg }); if (r.ok) l = r.exercises; }); _peCommit(di, ii, l); renderPlanEditor(); }

  /* ---------- FTP und Watt ---------- */
  function ftpNow(place, date) {
    /* Vergangene Einheit: der DAMALS gueltige Wert, sonst keiner. Eine neue FTP schreibt die Vergangenheit nicht um. */
    if (date && date < todayStr()) { var h = null; try { h = O.athleteModel.at(PROFILE.performance.epochs, 'cycling', date); } catch (_) { } return h && h.value > 0 && h.from <= date ? { w: Math.round(h.value), source: 'verlauf', date: h.from, place: null } : null; }
    var f = PROFILE && PROFILE.performance && PROFILE.performance.ftp || {}, c = null; try { c = O.currentPerf(true).sports.cycling; } catch (_) { }
    var sep = place === 'indoor' ? f.indoorWatts : place === 'outdoor' ? f.outdoorWatts : null; if (sep > 0) return { w: sep, source: f.source || 'manual', date: f.measuredAt || null, place: place };
    return c && c.ok && c.ftpWatts > 0 ? { w: c.ftpWatts, source: c.reference && c.reference.source === 'test' ? 'test' : f.valueWatts > 0 ? f.source || 'manual' : 'profile', date: c.reference && c.reference.date || f.measuredAt || null, place: null } : null;
  }
  function weight() { try { var w = PROFILE.performance && PROFILE.performance.body && PROFILE.performance.body.weight; return +(w && w.value) || +PROFILE.weightKg || null; } catch (_) { return null; } }
  function indoor() { return PROFILE.planWishes && PROFILE.planWishes.bikePlace === 'outdoor' ? 'outdoor' : 'indoor'; }
  function bikePlan(it, total, date) {
    if (!it || it.t !== 'Rad' || !O.bikePower) return null; var iv = /(\d+)\s*[×x]\s*(\d+)\s*min/.exec(String(it.d || '')), k = iv ? 'hard' : it.kind === 'bike_recovery' ? 'recovery' : it.kind === 'bike_long' ? 'long' : 'easy', f = ftpNow(indoor(), date);
    if (!iv && (it.kind === 'bike_hard' || !(total > 0))) return null; var p = O.bikePower.plan({ minutes: total, kind: k, reps: iv && +iv[1], repMin: iv && +iv[2], ftp: f && f.w }); if (p) p.from = f; return p;
  }
  function graph(p) {
    var F = O.bikePower.flat(p), W = 320, H = 92, x = 0, top = 125; var y = function (v) { return H - Math.min(v, top) / top * H; };
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="tt-g" role="img" aria-label="' + E(T('verlauf')) + '"><line x1="0" x2="' + W + '" y1="' + y(100) + '" y2="' + y(100) + '" class="tt-ftp"/>' + F.map(function (s) { var w = s.min / p.total * W, a = s.ramp ? s.lo : (s.lo + s.hi) / 2, b = s.ramp ? s.hi : a, r = '<polygon class="' + (Math.max(s.lo, s.hi) > 90 ? 'tt-h' : 'tt-e') + '" points="' + [x, H, x, y(a).toFixed(1), (x + w - 1).toFixed(1), y(b).toFixed(1), (x + w - 1).toFixed(1), H].join(' ') + '"/>'; x += w; return r; }).join('') + '</svg>';
  }
  function bikeHtml(it, total, ref, date) {
    var p = bikePlan(it, total, date); if (!p) return null; var row = function (s, n) { var lo = Math.min(s.lo, s.hi), hi = Math.max(s.lo, s.hi); return '<div><b>' + E((n > 1 ? n + ' × ' : '') + s.min + ' min') + '</b><span>' + E(T('b_' + s.k)) + '<br><small>' + E([p.watts ? (s.ramp ? s.loW + ' → ' + s.hiW : s.loW + '–' + s.hiW) + ' W' : T('anstr', { r: s.rpe }), p.watts ? (s.ramp ? s.lo + ' → ' + s.hi : lo + '–' + hi) + ' % FTP' : null, s.cad ? s.cad + ' U/min' : null].filter(Boolean).join(' · ')) + '</small></span></div>'; };
    var f = p.from, h = '<div class="coach-card"><h3>' + E(_uiT('ui.so_ablauf')) + '</h3>' + graph(p) + '<div class="so-l">' + p.steps.map(function (s) { return row(s, s.reps) + (s.rest ? row(s.rest, s.reps - 1) : ''); }).join('') + '</div></div>';
    h += '<div class="mini-note" style="margin:0 18px 14px">' + icon('info', 'xs') + '<div>' + E(p.watts ? T('ftp_basis', { w: f.w, s: T('q_' + f.source), d: f.date ? f.date.split('-').reverse().join('.') : T('datum_fehlt') }) + ' ' + T('zw_mitte') : T(date && date < todayStr() ? 'ftp_damals' : 'ftp_ohne')) + '</div></div>';
    return h + '<div class="tt-acts"><button type="button" class="btn sec" onclick="ORVIA.trainingTools.ftp()">' + E(T(p.watts ? 'ftp_aendern' : 'ftp_neu')) + '</button>' + (p.watts ? '<button type="button" class="btn sec" onclick="ORVIA.trainingTools.zwift(' + ref + ')">' + E(T('zwift')) + '</button>' : '') + '</div>';
  }
  var last = {}; function remember(it, total, date) { var k = Object.keys(last).length + 1; last[k] = { it: it, total: total, date: date }; return k; }
  function zwift(k) { var x = last[k], p = x && bikePlan(x.it, x.total, x.date); if (!p) return; var n = 'ORVIA ' + x.it.l + ' ' + p.total + ' min', b = new Blob([O.bikePower.zwo(p, n, T('zwift_t', { w: p.ftp }))], { type: 'application/xml' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = n.replace(/[^\wäöüÄÖÜß .-]/g, '').replace(/\s+/g, '-') + '.zwo'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); toast(T('zwift_ok')); }
  function ftp() {
    var P = PROFILE.performance = PROFILE.performance || {}, f = P.ftp || {}, n = ftpNow(), kg = weight(), g = null; try { var m = gmMetric('ftp_watts'); if (m && m.value >= 60) g = m; } catch (_) { }
    var L = Object.keys(P.epochs || {}).map(function (k) { return P.epochs[k]; }).filter(function (e) { return e.sport === 'cycling'; }).sort(function (a, b) { return a.from < b.from ? 1 : -1; }).slice(0, 8), src = ['zwift', 'garmin', 'test', 'manual'], cur = src.indexOf(f.source) >= 0 ? f.source : 'manual', i = function (id, l, v, t) { return '<div class="gm-field"><label for="' + id + '">' + E(l) + '</label><input id="' + id + '" type="' + (t || 'number') + '" value="' + E(v == null ? '' : v) + '"></div>'; };
    openSheet({ id: '_ttFtp', title: 'FTP', body: (n ? '<div class="week-progress"><div class="wp"><b>' + n.w + ' W</b><span>FTP</span></div>' + (kg ? '<div class="wp"><b>' + fmtDe(O.bikePower.wkg(n.w, kg)) + '</b><span>W/kg</span></div>' : '') + '</div>' : '<p class="muted">' + E(T('ftp_ohne')) + '</p>') +
      (g ? '<button type="button" class="btn sec" id="tt_ga">' + E(T('ftp_garmin', { w: Math.round(g.value), d: String(g.metricDate || '').split('-').reverse().join('.') })) + '</button>' : '') + i('tt_w', T('ftp_w'), f.valueWatts != null ? f.valueWatts : n && n.w) + i('tt_d', T('ftp_d'), f.measuredAt || todayStr(), 'date') +
      '<div class="gm-field"><label>' + E(T('ftp_q')) + '</label>' + segHTML('tt_q', src.map(function (s) { return [s, T('q_' + s)]; }), cur) + '</div>' + i('tt_i', T('ftp_i'), f.indoorWatts) + i('tt_o', T('ftp_o'), f.outdoorWatts) + '<p class="muted">' + E(T('ftp_t')) + '</p>' + (L.length ? '<div class="sectlabel" style="padding-left:0">' + E(T('ftp_h')) + '</div>' + L.map(function (e) { return '<div class="ci-w"><span>' + E(e.from.split('-').reverse().join('.')) + '</span><b>' + Math.round(e.value) + ' W</b></div>'; }).join('') : '') + '<p class="ob2-err" id="tt_er" role="alert"></p>',
      actions: '<button class="btn" id="tt_ok">' + E(T('speichern')) + '</button>' });
    if ($('tt_ga')) $('tt_ga').onclick = function () { $('tt_w').value = Math.round(g.value); if (g.metricDate) $('tt_d').value = g.metricDate; var b = document.querySelector('#tt_q [data-v="garmin"]'); if (b) b.click(); };
    $('tt_ok').onclick = function () { var v = function (id) { var x = $(id).value.trim(); return x === '' ? null : Math.round(Number(x)); }, w = v('tt_w'), a = v('tt_i'), o = v('tt_o'); if ([w, a, o].some(function (x) { return x != null && !(x >= 60 && x <= 600); }) || (w == null && (a != null || o != null)) || $('tt_d').value > todayStr()) { $('tt_er').textContent = T('ftp_falsch'); return; }
      P.ftp = { value: w, unit: 'W', sportId: 'cycling', source: _segVal('tt_q') || 'manual', measuredAt: w != null ? $('tt_d').value || todayStr() : null, valueWatts: w, wattsPerKg: null, indoorWatts: a, outdoorWatts: o }; save(); try { O.athlete.tick(); } catch (_) { } _closeM('_ttFtp'); toast(T('gespeichert')); if (typeof gmCloseSessionPage === 'function') gmCloseSessionPage(); if (typeof renderWeekPlan === 'function') renderWeekPlan(); };
  }

  /* ---------- Wunschtage ---------- */
  var WHAT = ['long', 'hard', 'Laufen', 'Rad', 'Schwimmen', 'Gym', 'legs'];
  function wishes() { return (PROFILE && PROFILE.planWishes && PROFILE.planWishes.items || []).filter(function (x) { return x && WHAT.indexOf(x.what) >= 0 && Array.isArray(x.days) && x.days.length; }); }
  function ctx(cfg) {
    cfg = cfg || {}; var off = {}, dbl = cfg.doubleAllowedDayIdx || [], av = cfg.availableDayIdx || [], days = PROFILE.availability && PROFILE.availability.days || {}, W = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'] /* Schluessel des Profils; v8-482 suchte „monday“ und fand nie eine Zeit */; (cfg.restDayIdx || []).concat(cfg.preferredRestDayIdx || []).forEach(function (i) { off[i] = 1; }); if (av.length) for (var i = 0; i < 7; i++) if (av.indexOf(i) < 0) off[i] = 1;
    return { wishes: wishes(), off: off, cap: W.map(function (_, i) { return off[i] ? 0 : cfg.doublesKnown ? (dbl.indexOf(i) >= 0 ? 2 : 1) : 2; }),
      maxMin: W.map(function (d, i) { var x = days[d] || {}, s = x.singleSession || {}, b = x.doubleSession || {}; return b.enabled ? (b.sessions || []).reduce(function (n, y) { return n == null || !(y && y.maxMinutes > 0) ? null : n + y.maxMinutes; }, 0) || 0 : +s.maxMinutes || 0; }),
      minutes: function (it) { var m = /(\d+)\s*min/.exec(String(it.d || '')); if (m) return +m[1]; if (it.t === 'Laufen') { var k = null; try { k = runUnitKm(it, 0); } catch (_) { } var z = null; try { z = O.currentPaceZones(); } catch (_) { } var e = (z || []).filter(function (q) { return q.k === 'Easy'; })[0]; return k && e ? Math.round(k * (e.lo + e.hi) / 2 / 60) : null; } return null; } };
  }
  function arrange(days, cfg) { try { if (!O.weekWishes) return days; var c = ctx(cfg); if (!c.wishes.length) { if (PROFILE) delete PROFILE._planWishes; return days; } var r = O.weekWishes.apply(days, c); PROFILE._planWishes = { unmet: r.unmet }; return r.days; } catch (e) { console.warn('[ORVIA] Wunschtage', e); return days; } }
  var DN = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], dn = function (l) { return l.map(function (i) { return DN[i]; }).join(', '); };
  function why(u) { return T(u.what === 'time' ? 'zeit' : 'nicht', { w: T('w_' + u.what), d: dn(u.days), g: u.why.map(function (k) { return T('g_' + k); }).join(', ') }); }
  function unmetHtml() { var U = PROFILE && PROFILE._planWishes && PROFILE._planWishes.unmet || []; U = U.filter(function (u) { return u.what !== 'time'; }); return U.length ? '<div class="mini-note" style="margin:0 18px 12px">' + icon('info', 'xs') + '<div>' + U.map(function (u) { return E(why(u)); }).join('<br>') + '</div></div>' : ''; }
  function wish() {
    var S = {}; wishes().forEach(function (x) { S[x.what] = { days: x.days.slice(), fixed: !!x.fixed }; });
    openSheet({ id: '_ttW', title: E(T('wunsch')), body: '<p class="muted">' + E(T('wunsch_t')) + '</p>' + WHAT.map(function (w) { var c = S[w] || { days: [] }; return '<div class="gm-field tt-w" data-w="' + w + '"><label>' + E(T('w_' + w)) + '</label><div class="gm-chips">' + DN.map(function (d, i) { return '<button type="button" class="gm-chip' + (c.days.indexOf(i) >= 0 ? ' on' : '') + '" aria-pressed="' + (c.days.indexOf(i) >= 0) + '" data-d="' + i + '">' + d + '</button>'; }).join('') + '</div><label class="tt-chk"><input type="checkbox"' + (c.fixed ? ' checked' : '') + '> ' + E(T('fest')) + '</label></div>'; }).join('') +
      '<div class="gm-field"><label>' + E(T('rad_ort')) + '</label>' + segHTML('tt_pl', [['indoor', T('indoor')], ['outdoor', T('outdoor')]], indoor()) + '</div><p class="muted">' + E(T('wunsch_mehr')) + '</p>', actions: '<button class="btn" id="tt_ok">' + E(T('wunsch_ok')) + '</button><button class="btn sec" id="tt_av">' + E(T('verfuegbar')) + '</button>' });
    window._ttW.querySelectorAll('.tt-w .gm-chip').forEach(function (b) { b.onclick = function () { var on = b.classList.toggle('on'); b.setAttribute('aria-pressed', on); }; });
    $('tt_av').onclick = function () { _closeM('_ttW'); openAvailabilityEditor(); };
    $('tt_ok').onclick = function () {
      var it = []; window._ttW.querySelectorAll('.tt-w').forEach(function (r) { var d = [].map.call(r.querySelectorAll('.gm-chip.on'), function (b) { return +b.dataset.d; }); if (d.length) it.push({ what: r.dataset.w, days: d, fixed: r.querySelector('input').checked }); });
      PROFILE.planWishes = { v: 1, items: it, bikePlace: _segVal('tt_pl') || 'indoor' }; var cfg = null; try { cfg = O.profileModel.effectiveTrainingConfig(PROFILE); } catch (_) { }
      /* Der Grundplan wird umgeordnet, nicht neu erfunden: gleiche Einheiten, gleiche Kennungen, derselbe Speicherweg wie der Editor. */
      save(); _closeM('_ttW'); if (typeof gmCloseSheets === 'function') gmCloseSheets(); if (it.length) { _planEdit = arrange(JSON.parse(JSON.stringify(rawWeekPlan())), cfg); savePlanEdit(); } else renderWeekPlan(); var U = PROFILE._planWishes && PROFILE._planWishes.unmet || []; toast(T(it.length && U.length ? 'wunsch_teil' : 'gespeichert'));
    };
  }
  /* ---------- Zeit je Tag ---------- */
  var fitNotes = {};
  function easyPace() { try { var e = (O.currentPaceZones() || []).filter(function (q) { return q.k === 'Easy'; })[0]; if (e) return (e.lo + e.hi) / 2; } catch (_) { }
    /* Noch keine Leistung bekannt: das eigene mittlere Tempo der letzten 30 Tage, sonst unbekannt (v8-483) */
    try { var H = _trainHistory(), q = ((H && H.done) || []).filter(function (r) { return !r.hard && !r.race && r.km >= 2 && r.minutes > 0; }).map(function (r) { return r.minutes * 60 / r.km; }).sort(function (a, b) { return a - b; });
      /* Nur lockere Laeufe: ein Schnitt mit Tempolaeufen liess den langen Lauf 10 bis 25 % laenger dauern als erlaubt. */
      return q.length >= 3 ? q[Math.floor(q.length / 2)] : H && H.paceMin > 0 ? H.paceMin * 60 : null; } catch (_) { return null; } }
  var SWIM = 150;   /* s je 100 m, Annahme ohne CSS */
  function swimPace() { try { var s = O.currentPerf(true).sports.swimming; return s && s.ok && s.cssSecPer100 > 0 ? Math.round(s.cssSecPer100 * 1.15) : SWIM; } catch (_) { return SWIM; } }
  function iv(it) { var m = /(\d+)\s*[×x]\s*(\d+)\s*min/.exec(String(it.d || '')); return m ? { n: +m[1], m: +m[2] } : null; }
  function kindOf(it) { if (it.race) return 'race'; var k = unitKind(it), D = O.weekPlanDesigner; return k === 'interval' || k === 'tempo' ? 'hard' : k === 'bike' ? (iv(it) || it.kind === 'bike_hard' ? 'bike_hard' : 'bike') : k === 'gym' ? (D && D.isLegHeavy(it) ? 'gym_leg' : 'gym') : k; }
  function minutesOf(it, off) {
    if (it.race) return null; if (it.dauer > 0) return it.dauer; if (it.t === 'Laufen') { var k = runUnitKm(it, off), p = easyPace(); return k > 0 && p ? Math.round(k * p / 60) : null; }
    var v = it.t === 'Rad' && iv(it); if (v) return 25 + v.n * v.m + (v.n - 1) * v.m; if (it.t === 'Schwimmen') { var m = /(\d{3,5})\s*m\b/.exec(String(it.d || '').replace(/(\d)\.(\d{3})/g, '$1$2')); return m ? Math.round(m[1] * swimPace() / 6000) + 5 : null; }
    var d = /(\d+)\s*min/.exec(String(it.d || '')); return d && !/\d\s*[–-]\s*\d+\s*(h|min)/.test(it.d) ? +d[1] : null;
  }
  function shorten(it, n, off) {
    if (it.dauer > 0) { var A = it.ablauf, F = A ? A.reduce(function (x, y) { return x + y.n * (y.reps || 1); }, 0) - n : 0, o0 = Object.assign({}, it, { dauer: n, d: n + ' min' });
      /* Gekuerzt wird der laengste Abschnitt. Bleibt davon zu wenig, entfaellt der Ablauf statt falsch zu stehen. */
      if (A) { var g = A.reduce(function (b, x, i) { return x.n * (x.reps || 1) > A[b].n * (A[b].reps || 1) ? i : b; }, 0); if ((A[g].reps || 1) === 1 && A[g].n - F >= 10) o0.ablauf = A.map(function (x, i) { return i === g ? Object.assign({}, x, { n: x.n - F }) : x; }); else delete o0.ablauf; } return o0; }
    if (it.t === 'Laufen') return Object.assign({}, it, { fitKm: Math.max(1, Math.floor(n * 60 / easyPace() * 10) / 10) });
    if (it.t === 'Schwimmen') return Object.assign({}, it, { d: '~' + Math.max(200, Math.floor((n - 5) * 6000 / swimPace() / 50) * 50) + ' m' });
    var v = it.t === 'Rad' && iv(it); if (v) { var r = Math.floor((n - 25 + v.m) / (2 * v.m)); return r >= 2 ? Object.assign({}, it, { d: r + '×' + v.m + ' min' }) : Object.assign({}, it, { l: 'Easy Z2', d: n + ' min', kind: 'bike' }); }
    var o = Object.assign({}, it, { d: n + ' min' }); if (it.t === 'Gym' && it.plannedExercises && it.plannedExercises.length) o.plannedExercises = O.timeFit.trimGym(it.plannedExercises, n - 5, O.strengthPlan.estimateDurationMin); return o;
  }
  function fitWeek(days, off, ti, w, done) {
    try {
      delete fitNotes[off]; if (!O.timeFit || !O.weekWishes || !Array.isArray(days) || days.length !== 7) return days; var cfg = O.profileModel.effectiveTrainingConfig(PROFILE), c = ctx(cfg), X = PROFILE.timeDays || {}, lock = {}, limit = c.maxMin.map(function (m, i) { var k = dkey(i - ti + 7 * off); return X[k] != null ? X[k] : m; }), KG = O.kiPlan && O.kiPlan.grenzen(off); if (KG) limit = limit.map(function (m, i) { return KG[i] != null ? KG[i] : m; });
      if (off === 0) for (var i = 0; i <= ti; i++) { var k = dkey(i - ti); if (i < ti || (days[i] || []).some(function (it) { return it && done && done['po:' + k + ':' + it.id]; })) lock[i] = 1; }
      if (!limit.some(function (x) { return x > 0; })) return days; var W = { off: 5000, cap: 4000, same: 3000, two: 3000, gap: 2000, legs: 1500, chain: 1500 };
      var r = O.timeFit.fit(days, { limit: limit, lock: lock, off: c.off, cap: c.cap, phase: w && w.phase, kind: kindOf, minutes: function (it) { return minutesOf(it, off); }, shorten: function (it, n) { return shorten(it, n, off); }, easyLabel: _uiT('ui.z2_dauerlauf'),
        worse: function (a, b) { var x = O.weekWishes.rules(a, c), y = O.weekWishes.rules(b, c); return Object.keys(W).some(function (k) { return y[k] > x[k]; }); } });
      fitNotes[off] = r.notes; return r.notes.length ? r.days : days;
    } catch (e) { console.warn('[ORVIA] Tageszeit', e); return days; }
  }
  function fitLine(n) { return T('f_' + n.how, { d: DN[n.day], l: n.label, a: n.from, b: n.to, m: n.limit, z: n.to_day != null ? DN[n.to_day] : '', x: n.alt || '' }) + (n.key && n.how !== 'moved' ? ' ' + T('f_key') : ''); }
  function fitHtml(off) { var N = fitNotes[off] || []; return N.length ? '<div class="mini-note" style="margin:0 18px 12px">' + icon('info', 'xs') + '<div>' + N.map(function (n) { return E(fitLine(n)); }).join('<br>') + '</div></div>' : ''; }
  function fitUnitHtml(it, date) {
    if (!date || date < todayStr() || it.race) return ''; var f = it.fit;
    return (f ? '<div class="mini-note" style="margin:0 18px 14px">' + icon('info', 'xs') + '<div>' + E(T('u_' + f.how, { a: f.from, b: f.to, m: f.limit, d: f.day != null ? DN[f.day] : '', x: f.insteadOf || '' }) + (f.key ? ' ' + T('f_key') : '')) + '</div></div>' : '') + '<div class="tt-acts"><button type="button" class="btn sec" onclick="ORVIA.trainingTools.dayTime(\'' + E(date) + '\')">' + E(T('zeit_tag')) + '</button></div>';
  }
  function dayTime(date) {
    var X = PROFILE.timeDays || {}, cur = X[date];
    openSheet({ id: '_ttDay', title: E(T('zeit_tag')), body: '<p class="muted">' + E(T('zeit_t')) + '</p><div class="gm-field"><label for="tt_m">' + E(T('zeit_min')) + '</label><input id="tt_m" inputmode="numeric" value="' + (cur > 0 ? cur : '') + '"></div><p class="ob2-err" id="tt_er" role="alert"></p>',
      actions: '<button class="btn" id="tt_ok">' + E(T('zeit_ok')) + '</button><button class="btn sec" id="tt_fr">' + E(T('zeit_frei')) + '</button><button class="btn sec" id="tt_ed">' + E(T('zeit_selbst')) + '</button>' });
    var put = function (v) { var o = {}, old = dkey(-14); Object.keys(X).forEach(function (k) { if (k >= old) o[k] = X[k]; }); if (v == null) delete o[date]; else o[date] = v; PROFILE.timeDays = o; save(); _closeM('_ttDay'); if (typeof gmCloseSessionPage === 'function') gmCloseSessionPage(); try { invalidateDecision(); } catch (_) { } renderWeekPlan(); try { renderPlan(); } catch (_) { } toast(T('gespeichert')); };
    $('tt_ok').onclick = function () { var v = $('tt_m').value.trim(), n = Number(v); if (v !== '' && !(n >= 10 && n <= 600)) { $('tt_er').textContent = T('zeit_falsch'); return; } put(v === '' ? null : Math.round(n)); };
    $('tt_fr').onclick = function () { put(0); }; $('tt_ed').onclick = function () { _closeM('_ttDay'); if (typeof gmCloseSessionPage === 'function') gmCloseSessionPage(); openPlanEditor(); };
  }
  /* Hinweis im Plan-Editor, wenn eine von Hand gewaehlte Lage gegen eine Belastungsregel steht. Nichts wird verboten. */
  function editNote(plan) { try { var c = ctx(O.profileModel.effectiveTrainingConfig(PROFILE)), k = O.weekWishes.check(plan, c).filter(function (x) { return x !== 'muscle'; }); return k.length ? '<div class="mini-note" role="status">' + icon('info', 'xs') + '<div>' + E(T('verschoben', { g: k.map(function (x) { return T('g_' + x); }).join(', ') })) + '</div></div>' : ''; } catch (_) { return ''; } }

  O.trainingTools = { VERSION: 'training-tools@3', checkUnit: checkUnit, useSets: useSets, fitWeek: fitWeek, fitHtml: fitHtml, fitUnitHtml: fitUnitHtml, dayTime: dayTime, take: take, sync: sync, gymHtml: gymHtml, assign: assign, editSet: editSet, template: template, templateOf: templateOf, templateOptions: templateOptions, useTemplate: useTemplate, ftp: ftp, ftpNow: ftpNow, bikePlan: bikePlan, bikeHtml: bikeHtml, remember: remember, zwift: zwift, wish: wish, arrange: arrange, unmetHtml: unmetHtml, editNote: editNote, _raw: raw, _minuten: minutesOf, _kuerzen: shorten, _art: kindOf, _ctx: ctx, _tempo: easyPace };
})();
