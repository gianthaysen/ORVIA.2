/* ============================================================
   ORVIA · Aktivitaet bearbeiten — Oberflaeche (v8-492)
   Logik und Regeln: js/activity-edit.js und js/activity-effective.js. Hier nur Darstellung und Eingabe.
   Einstieg: gmOpenActivityEditSheet(aid) aus der Aktivitaetsseite. Gespeichert wird ueber activityStore.editActivity
   (ein Schreibvorgang, dieselbe Aktivitaet, Abgleich als „pending"). Dauer einer ORVIA-Krafteinheit laeuft weiter ueber
   workoutStore.correctFinishedDuration, weil dort auch Server-Sitzung und Tageslast nachgezogen werden.
   ============================================================ */
(function (root) {
  'use strict';
  var O = root.ORVIA = root.ORVIA || {};
  function T(k, p) { return (typeof root._uiT === 'function') ? root._uiT(k, p) : (O.i18n && O.i18n.t ? O.i18n.t(k, p) : k); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function AE() { return O.activityEdit; }
  function ST() { return O.activityStore; }
  function CFG() { return O.activityConfig; }
  var _aid = null, _t = null;

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDur(sec) { if (sec == null) return ''; var m = Math.round(sec / 60); return Math.floor(m / 60) + ':' + two(m % 60); }
  function meterSport(a) { return a && (a.sportId === 'swimming' || a.sportId === 'rowing'); }
  function fmtDist(a, m) { if (m == null) return ''; return meterSport(a) ? String(Math.round(m)) : String(Math.round(m / 10) / 100).replace('.', ','); }
  function fmtLocal(iso) { if (!iso) return ''; var d = new Date(iso); if (!isFinite(d.getTime())) return ''; return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes()); }
  function optLabel(a, key, v) {
    var c = CFG(); if (v == null || v === '') return '–';
    if (key === 'sport') return c && c.sportLabel ? c.sportLabel(v) : v;
    if (key === 'kind') { var f = kindKey(a); return c && c.enumLabel && f ? c.enumLabel(f, v, a.sportId) : v; }
    if (key === 'environment') return c && c.enumLabel ? c.enumLabel('environment', v, a.sportId) : v;
    return v;
  }
  function kindKey(a) { var c = CFG(); if (!c || !c.formSchemaForSport) return null; var fs = c.formSchemaForSport(a.sportId).fields || []; for (var i = 0; i < fs.length; i++) if (fs[i].type === 'enum' && /Type$|^sessionKind$/.test(fs[i].key)) return fs[i].key; return null; }
  function show(a, f, v) {
    if (v == null) return '–';
    if (f.key === 'duration') return fmtDur(v);
    if (f.key === 'distance') return fmtDist(a, v) + (meterSport(a) ? ' m' : ' km');
    if (f.key === 'start') { var d = new Date(v); return isFinite(d.getTime()) ? d.toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : '–'; }
    if (f.type === 'bool') return v ? T('ae.ja') : T('ae.nein');
    if (f.type === 'enum') return optLabel(a, f.key, v);
    if (f.key === 'pool') return v + ' m';
    return String(v);
  }
  function inputFor(a, f) {
    var id = 'aeF_' + f.key, d = 'aeE_' + f.key, common = ' id="' + id + '" aria-describedby="' + d + '" oninput="gmActEditPreview()" onchange="gmActEditPreview()"';
    var v = f.value;
    if (f.type === 'enum') return '<select class="ae-in"' + common + '>' + (f.options || []).map(function (o) { return '<option value="' + esc(o) + '"' + (o === v ? ' selected' : '') + '>' + esc(optLabel(a, f.key, o)) + '</option>'; }).join('') + (v == null ? '<option value="" selected>–</option>' : '') + '</select>';
    if (f.type === 'bool') return '<input type="checkbox" class="ae-chk"' + common + (v ? ' checked' : '') + '>';
    if (f.key === 'start') return '<input type="datetime-local" class="ae-in"' + common + ' value="' + esc(fmtLocal(v)) + '">';
    if (f.key === 'duration') return '<input type="text" class="ae-in" inputmode="numeric" placeholder="h:mm"' + common + ' value="' + esc(fmtDur(v)) + '">';
    if (f.key === 'distance') return '<input type="text" class="ae-in" inputmode="decimal"' + common + ' value="' + esc(fmtDist(a, v)) + '"><span class="ae-u">' + (meterSport(a) ? 'm' : 'km') + '</span>';
    if (f.type === 'num') return '<input type="text" class="ae-in" inputmode="decimal"' + common + ' value="' + esc(v == null ? '' : String(v).replace('.', ',')) + '">';
    return '<input type="text" class="ae-in" maxlength="' + (f.maxLen || 80) + '"' + common + ' value="' + esc(v == null ? '' : v) + '">';
  }
  function fieldHtml(a, f) {
    var q = esc(String(_aid));
    var src = f.corrected
      ? '<div class="ae-src"><span class="ae-badge">' + esc(T('ae.korrigiert')) + '</span> ' + esc(T('ae.original', { v: show(a, f, f.source) })) +
        ' · <button type="button" class="ae-link" onclick="gmActEditReset(\'' + q + '\',\'' + f.key + '\')">' + esc(T('ae.original_wiederherstellen')) + '</button></div>'
      : '';
    var hist = f.history && f.history.length
      ? '<details class="ae-hist"><summary>' + esc(T('ae.verlauf', { n: f.history.length })) + '</summary><ul>' + f.history.slice().reverse().map(function (h) {
        var when = h.at ? new Date(h.at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '';
        return '<li>' + esc(show(a, f, h.v)) + ' <span class="muted">' + esc(when) + (h.method === 'overwritten' ? ' · ' + T('ae.anderes_geraet') : '') + '</span></li>';
      }).join('') + '</ul></details>' : '';
    return '<div class="ae-f' + (f.corrected ? ' is-corr' : '') + '"><label for="aeF_' + f.key + '">' + esc(T('ae.f_' + f.key)) + '</label><div class="ae-row">' + inputFor(a, f) + '</div>' +
      '<div class="ae-err" id="aeE_' + f.key + '" role="alert" hidden></div>' + src + hist + '</div>';
  }

  function current() { var st = ST(); return st && _aid ? st.getActivityById(_aid) : null; }
  /* Eingaben lesen → Liste geaenderter Angaben. Fehler je Feld; leer bei Pflichtwerten = Fehler, nicht „zuruecksetzen". */
  function collect(a) {
    var ae = AE(), changes = [], errors = {};
    ae.fieldsFor(a).forEach(function (f) {
      var el = document.getElementById('aeF_' + f.key); if (!el) return;
      var raw = f.type === 'bool' ? (el.checked ? 'true' : 'false') : el.value;
      if (f.type !== 'bool' && raw === '') { if (f.value != null && f.key !== 'title') errors[f.key] = 'empty'; return; }
      var p = ae.parseInput(a, f.key, raw);
      if (!p.ok) { errors[f.key] = p.error; return; }
      var same = f.key === 'duration' ? Math.round(p.value / 60) === Math.round((f.value || 0) / 60)
        : f.key === 'distance' ? Math.abs(p.value - (f.value || 0)) < (meterSport(a) ? 1 : 10)
        : f.key === 'start' ? fmtLocal(p.value) === fmtLocal(f.value)
        : p.value === f.value;
      if (!same) changes.push({ key: f.key, value: p.value });
    });
    return { changes: changes, errors: errors };
  }
  function showErrors(errs) {
    document.querySelectorAll('.ae-err').forEach(function (e) { e.hidden = true; e.textContent = ''; });
    document.querySelectorAll('.ae-in,.ae-chk').forEach(function (e) { e.removeAttribute('aria-invalid'); });
    var first = null;
    Object.keys(errs || {}).forEach(function (k) {
      var e = document.getElementById('aeE_' + k), i = document.getElementById('aeF_' + k);
      if (e) { e.hidden = false; e.textContent = T('ae.err_' + errs[k]) === 'ae.err_' + errs[k] ? T('ae.err_invalid_value') : T('ae.err_' + errs[k]); }
      if (i) { var group=i.closest && i.closest('details'); if(group) group.open=true; i.setAttribute('aria-invalid', 'true'); if (!first) first = i; }
    });
    return first;
  }
  function previewHtml(p) {
    if (!p) return '';
    var rows = [];
    if (p.day.moved) rows.push(T('ae.p_tag', { a: p.day.from, b: p.day.to }));
    if (p.weekKm && p.weekKm.from !== p.weekKm.to) rows.push(T('ae.p_woche', { a: String(p.weekKm.from).replace('.', ','), b: String(p.weekKm.to).replace('.', ',') }));
    if (p.oldWeekKm && p.oldWeekKm.from !== p.oldWeekKm.to) rows.push(T('ae.p_woche_alt', { a: String(p.oldWeekKm.from).replace('.', ','), b: String(p.oldWeekKm.to).replace('.', ',') }));
    if (p.load && p.load.from !== p.load.to && p.load.from != null && p.load.to != null) rows.push(T('ae.p_last', { a: p.load.from, b: p.load.to }));
    if (p.oldDayLoad && p.oldDayLoad.from !== p.oldDayLoad.to && p.oldDayLoad.from != null) rows.push(T('ae.p_last_alt', { a: p.oldDayLoad.from, b: p.oldDayLoad.to }));
    if (p.race) rows.push(p.race.to ? T('ae.p_wettkampf_an') : T('ae.p_wettkampf_aus'));
    if (!rows.length) return '<div class="ae-prev muted">' + esc(T('ae.p_nichts')) + '</div>';
    return '<div class="ae-prev"><b>' + esc(T('ae.p_titel')) + '</b><ul>' + rows.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul><div class="muted">' + esc(T('ae.p_hinweis')) + '</div></div>';
  }

  root.gmOpenActivityEditSheet = function (aid) {
    var sh = document.getElementById('detailSheet'), ae = AE(), st = ST();
    var a = st && st.getActivityById ? st.getActivityById(aid) : null;
    if (!sh || !ae || !a) { if (typeof root.toast === 'function') root.toast(T('ae.nicht_verfuegbar')); return; }
    _aid = a.clientRecordId || a.id;
    var fs = ae.fieldsFor(a), anyCorr = fs.some(function (f) { return f.corrected; });
    var mode=typeof uiDetailMode==='function'?uiDetailMode():'fortgeschritten';
    var more=[], main=[];
    fs.forEach(function(f){
      var extra = mode!=='profi' && !f.corrected && (f.type==='bool' || (f.key==='kind' && !f.value && /gym|strength/i.test(a.sportId)) || (mode==='anfaenger' && ['environment'].indexOf(f.key)>=0));
      (extra?more:main).push(fieldHtml(a,f));
    });
    var q = esc(String(_aid));
    sh.innerHTML = '<div class="grab"></div><div class="sh-head"><div><h3 id="aeTitle">' + esc(T('ae.titel')) + '</h3><div class="sh-sub">' + esc(T('ae.sub')) + '</div></div></div>' +
      (fs.length ? '<form class="ae-form" role="group" aria-labelledby="aeTitle" onsubmit="event.preventDefault();gmActEditSave()">' + main.join('') + (more.length?'<details class="ov-extra"><summary>Weitere Angaben</summary>'+more.join('')+'</details>':'') + '</form>'
        : '<div class="mini-note">' + esc(T('ae.leer')) + '</div>') +
      '<div id="aePrev" aria-live="polite"></div>' +
      (anyCorr ? '<button type="button" class="cta wide-ghost" style="width:100%;margin:8px 0" onclick="gmActEditRestoreAll(\'' + q + '\')">' + esc(T('ae.alle_original')) + '</button>' : '') +
      '<div class="sheet-cta"><button class="sec" onclick="gmCloseSheets()">' + esc(T('ui.abbrechen')) + '</button><button class="prim" id="aeSave" onclick="gmActEditSave()"' + (fs.length ? '' : ' disabled') + '>' + esc(T('ui.speichern')) + '</button></div>';
    if (typeof root.gmOpenSheet === 'function') root.gmOpenSheet('detailSheet');
    root.gmActEditPreview();
  };
  root.gmActEditPreview = function () {
    clearTimeout(_t);
    _t = setTimeout(function () {
      var a = current(), ae = AE(), box = document.getElementById('aePrev'); if (!a || !ae || !box) return;
      var c = collect(a); showErrors(c.errors);
      if (!c.changes.length) { box.innerHTML = ''; return; }
      var r = ae.apply(a, c.changes); if (!r.ok) { showErrors(r.errors); box.innerHTML = ''; return; }
      var tz = CFG() && CFG().tzNow ? CFG().tzNow() : undefined;
      box.innerHTML = previewHtml(ae.preview(a, r.activity, ST().listActivities(), { timeZone: tz }));
    }, 120);
  };
  function after(aid, msg) {
    try { if (typeof root.gmCloseSheets === 'function') root.gmCloseSheets(); } catch (e) {}
    try { if (O.activitySync && O.activitySync.flushPendingActivities) O.activitySync.flushPendingActivities(); } catch (e) {}
    try { root.dispatchEvent(new CustomEvent('orvia:activity-updated', { detail: { edited: true, id: aid } })); } catch (e) {}
    try { if (typeof root.gmOpenActivityPage === 'function') root.gmOpenActivityPage(aid); } catch (e) {}
    try { if (typeof root.renderAkt === 'function') root.renderAkt(); } catch (e) {}
    if (msg && typeof root.toast === 'function') root.toast(msg);
  }
  var _busy = false;
  root.gmActEditSave = function () {
    if (_busy) return;   /* Doppeltipp */
    var a = current(), ae = AE(), st = ST(); if (!a || !ae || !st) return;
    var c = collect(a), f = showErrors(c.errors); if (f) { try { f.focus(); } catch (e) {} return; }
    if (!c.changes.length) { if (typeof root.gmCloseSheets === 'function') root.gmCloseSheets(); return; }
    var aid = _aid, durOrvia = (a.source === 'orvia_workout' || a.source === 'live') ? c.changes.filter(function (x) { return x.key === 'duration'; })[0] : null;
    var rest = c.changes.filter(function (x) { return x !== durOrvia; });
    _busy = true; var btn = document.getElementById('aeSave'); if (btn) btn.disabled = true;
    var r = rest.length ? st.editActivity(aid, rest) : { ok: true };
    if (!r.ok) { _busy = false; if (btn) btn.disabled = false; var ff = showErrors(r.errors); if (ff) try { ff.focus(); } catch (e) {} else if (typeof root.toast === 'function') root.toast(T('ae.err_speichern')); return; }
    if (durOrvia && O.workoutStore && O.workoutStore.correctFinishedDuration) {
      O.workoutStore.correctFinishedDuration(aid, Math.round(durOrvia.value / 60)).then(function (x) { _busy = false; after(aid, x && x.success ? T('ae.gespeichert') : T('ae.err_dauer')); });
      return;
    }
    _busy = false; after(aid, T('ae.gespeichert'));
  };
  root.gmActEditReset = function (aid, key) {
    var st = ST(); if (!st) return;
    var a = st.getActivityById(aid);
    if (key === 'duration' && a && (a.source === 'orvia_workout' || a.source === 'live') && O.workoutStore && O.workoutStore.correctFinishedDuration) {
      O.workoutStore.correctFinishedDuration(aid, null).then(function () { after(aid, T('ae.zurueckgesetzt')); root.gmOpenActivityEditSheet(aid); }); return;
    }
    var r = st.editActivity(aid, [{ key: key, value: null }]);
    if (!r.ok) { if (typeof root.toast === 'function') root.toast(T('ae.err_speichern')); return; }
    after(aid, T('ae.zurueckgesetzt')); root.gmOpenActivityEditSheet(aid);
  };
  root.gmActEditRestoreAll = function (aid) {
    var st = ST(); if (!st) return;
    var a = st.getActivityById(aid);
    if (typeof root.confirm === 'function' && !root.confirm(T('ae.alle_original_frage'))) return;
    var orviaDur = a && (a.source === 'orvia_workout' || a.source === 'live') && O.activityEffective && O.activityEffective.isCorrected(a, 'duration');
    var r = st.editActivity(aid, null, { restoreAll: true });
    if (!r.ok) { if (typeof root.toast === 'function') root.toast(T('ae.err_speichern')); return; }
    if (orviaDur && O.workoutStore && O.workoutStore.correctFinishedDuration) { O.workoutStore.correctFinishedDuration(aid, null).then(function () { after(aid, T('ae.alle_wiederhergestellt')); }); return; }
    after(aid, T('ae.alle_wiederhergestellt'));
  };
  O.activityEditSheet = { open: root.gmOpenActivityEditSheet, _collect: collect, _previewHtml: previewHtml };
})(typeof window !== 'undefined' ? window : globalThis);
