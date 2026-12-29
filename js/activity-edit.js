/* ============================================================
   ORVIA · activity-edit (v8-492) — Aktivitaet bearbeiten, rein (kein DOM, kein Speicher, kein Netz).

   Grundlage ist activity-effective: Quellwert bleibt erhalten, die Korrektur steht in metrics.corrections,
   das kanonische Feld traegt den wirksamen Wert. Dieses Modul ergaenzt nur:
     fieldsFor(a)            welche Angaben an dieser Aktivitaet aenderbar sind, mit Quellwert, wirksamem Wert, Verlauf
     parseInput(a, key, raw) Eingabe der Oberflaeche → gespeicherter Wert (Dauer in s, Strecke in m, Zeitpunkt ISO)
     apply(a, changes, meta) mehrere Aenderungen als EIN Schritt; change.value == null = auf den Quellwert zuruecksetzen
     restoreAll(a)           alle Korrekturen zuruecknehmen
     preview(before, after, all, opts)  was sich an Tag, Wochenumfang und Tageslast aendert — vor dem Speichern

   Was dieses Modul NICHT tut: Server-Sitzungen aendern, Garmin-Daten ueberschreiben, eine zweite Aktivitaet anlegen.
   Historische Entscheidungen und Vorhersagen der Messgrundlage bleiben unveraendert, weil sie ihren Datenstand selbst
   gespeichert haben (evidence-log); die Korrektur wirkt nur auf das, was ab jetzt berechnet wird.
   ============================================================ */
(function (root) {
  'use strict';
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  function E() { if (O.activityEffective) return O.activityEffective; try { return typeof require === 'function' ? require('./activity-effective.js') : null; } catch (e) { return null; } }
  function C() { return O.activityConfig || null; }
  function num(v) { if (v == null || v === '') return null; var n = typeof v === 'number' ? v : /^\s*[+-]?\d+([.,]\d+)?\s*$/.test(String(v)) ? parseFloat(String(v).replace(',', '.')) : NaN; return isFinite(n) ? n : null; }
  /* Reihenfolge in der Oberflaeche: erst was den Inhalt bestimmt, dann Messwerte, dann Ausschluesse. */
  var ORDER = ['sport', 'kind', 'title', 'start', 'duration', 'distance', 'pool', 'environment', 'rpe', 'hrExcluded', 'loadExcluded'];
  var METER_SPORTS = { swimming: 1, rowing: 1 };

  function fieldsFor(a) {
    var e = E(); if (!e || !a) return [];
    return ORDER.filter(function (k) { return e.metricKeys().indexOf(k) >= 0 && e.isEditable(a, k); }).map(function (k) {
      var d = e.metricDef(k, a), r = e.resolveMetric(a, k);
      return { key: k, type: d.type, unit: d.unit, min: d.min, max: d.max, maxLen: d.maxLen, options: d.options,
        source: r.sourceValue, value: r.effectiveValue, corrected: r.corrected, correctedAt: r.correctedAt, history: r.history || [] };
    });
  }

  /* Dauer: "1:05" (h:mm), "65" (min) oder "1:05:30". Strecke: km (Schwimmen/Rudern: m). Start: "YYYY-MM-DDTHH:MM" Ortszeit des Geraets. */
  function parseInput(a, key, raw) {
    if (raw == null || raw === '') return { ok: false, error: 'empty' };
    var s = String(raw).trim();
    if (key === 'duration') {
      var m = s.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/), sec = null;
      if (m) sec = (+m[1]) * 3600 + (+m[2]) * 60 + (m[3] ? +m[3] : 0);
      else if (num(s) != null) sec = Math.round(num(s) * 60);
      return sec != null && sec > 0 ? { ok: true, value: sec } : { ok: false, error: 'invalid_value' };
    }
    if (key === 'distance') { var x = num(s); if (x == null || x <= 0) return { ok: false, error: 'invalid_value' }; return { ok: true, value: METER_SPORTS[a && a.sportId] ? Math.round(x) : Math.round(x * 1000) }; }
    if (key === 'start') { var t = new Date(s); return isFinite(t.getTime()) ? { ok: true, value: t.toISOString() } : { ok: false, error: 'invalid_value' }; }
    if (key === 'rpe' || key === 'pool') { var n = num(s); return n != null ? { ok: true, value: n } : { ok: false, error: 'invalid_value' }; }
    if (key === 'hrExcluded' || key === 'loadExcluded') return { ok: true, value: s === 'true' || s === '1' || s === 'on' };
    return { ok: true, value: s };
  }

  /* changes: [{ key, value }] (value null/undefined = zuruecksetzen). Alles oder nichts: ein ungueltiger Wert verwirft den
     ganzen Schritt, damit nie eine halbe Bearbeitung gespeichert wird. Gleicher Zeitpunkt fuer alle Aenderungen. */
  function apply(a, changes, meta) {
    var e = E(); if (!e) return { ok: false, errors: { _: 'unavailable' } };
    if (!a || typeof a !== 'object') return { ok: false, errors: { _: 'no_activity' } };
    var at = (meta && meta.at) || new Date().toISOString(), cur = a, errors = {}, changed = [];
    /* Sportart zuerst: die Art der Einheit (runType …) haengt von ihr ab. */
    var list = (Array.isArray(changes) ? changes : []).slice().sort(function (p, q) { return (p.key === 'sport' ? 0 : 1) - (q.key === 'sport' ? 0 : 1); });
    for (var i = 0; i < list.length; i++) {
      var c = list[i]; if (!c || !c.key) continue;
      if (!e.isEditable(cur, c.key)) { errors[c.key] = 'not_editable'; continue; }
      var r = (c.value == null) ? e.clearManual(cur, c.key, { at: at }) : e.setManual(cur, c.key, c.value, { at: at, method: 'manual' });
      if (!r.ok) { errors[c.key] = r.error || 'invalid_value'; continue; }
      if (!r.unchanged) { cur = r.activity; changed.push(c.key); }
    }
    if (Object.keys(errors).length) return { ok: false, errors: errors, activity: a };
    return { ok: true, activity: cur, changed: changed, errors: {} };
  }
  function restoreAll(a, meta) {
    var e = E(); if (!e || !a) return { ok: false, errors: { _: 'unavailable' } };
    var ks = e.metricKeys().filter(function (k) { return e.isCorrected(a, k); });
    return apply(a, ks.map(function (k) { return { key: k, value: null }; }), meta);
  }

  /* ---- Vorschau ---- */
  function dayOf(a, tz) { var c = C(); try { return c && c.dayOfActLocal ? c.dayOfActLocal(a, tz) : String(a.startedAt || '').slice(0, 10); } catch (e) { return String(a.startedAt || '').slice(0, 10); } }
  function monday(d) { var t = new Date(d + 'T12:00:00Z'), w = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - w); return t.toISOString().slice(0, 10); }
  function kmOf(a) { var s = a && a.summary || {}; if (num(s.distanceKm) != null) return num(s.distanceKm); if (num(s.distanceM) != null) return num(s.distanceM) / 1000; return 0; }
  function same(a, b) { return !!a && !!b && ((a.id && a.id === b.id) || (a.clientRecordId && a.clientRecordId === b.clientRecordId)); }
  /* Laufumfang einer Woche, wie die Planung ihn zaehlt: ohne „nicht in die Belastung" genommene Einheiten. */
  function weekRunKm(list, wk, tz) {
    var s = 0; list.forEach(function (x) { if (!x || x.loadExcluded === true || x.sportId !== 'running' || x.deletedAt) return; var d = dayOf(x, tz); if (d >= wk && d <= addDays(wk, 6)) s += kmOf(x); });
    return Math.round(s * 10) / 10;
  }
  function addDays(d, n) { var t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function dayLoad(list, d, tz) {
    var c = C(); if (!c || !c.dailyLoadUnits) return null;
    var acts = list.filter(function (x) { return x && !x.deletedAt && dayOf(x, tz) === d; });
    try { var r = c.dailyLoadUnits(acts, {}); return r && r.load != null ? Math.round(r.load) : 0; } catch (e) { return null; }
  }
  function preview(before, after, all, opts) {
    var tz = opts && opts.timeZone, list = Array.isArray(all) ? all.filter(function (x) { return !same(x, before); }) : [];
    var lb = list.concat([before]), la = list.concat([after]);
    var d0 = dayOf(before, tz), d1 = dayOf(after, tz), w0 = monday(d0), w1 = monday(d1), out = { day: { from: d0, to: d1, moved: d0 !== d1 }, items: [] };
    var runInvolved = before.sportId === 'running' || after.sportId === 'running';
    if (runInvolved) {
      out.weekKm = { week: w1, from: weekRunKm(lb, w1, tz), to: weekRunKm(la, w1, tz) };
      if (w0 !== w1) out.oldWeekKm = { week: w0, from: weekRunKm(lb, w0, tz), to: weekRunKm(la, w0, tz) };
    }
    out.load = { day: d1, from: dayLoad(lb, d1, tz), to: dayLoad(la, d1, tz) };
    if (d0 !== d1) out.oldDayLoad = { day: d0, from: dayLoad(lb, d0, tz), to: dayLoad(la, d0, tz) };
    var r0 = isRace(before), r1 = isRace(after); if (r0 !== r1) out.race = { from: r0, to: r1 };
    out.changed = !!(out.day.moved || (out.weekKm && out.weekKm.from !== out.weekKm.to) || (out.oldWeekKm && out.oldWeekKm.from !== out.oldWeekKm.to) || out.load.from !== out.load.to || out.race || (out.oldDayLoad && out.oldDayLoad.from !== out.oldDayLoad.to));
    return out;
  }
  function isRace(a) { var m = (a && a.metrics) || {}; return Object.keys(m).some(function (k) { return /Type$/.test(k) && (m[k] === 'race' || m[k] === 'tournament' || m[k] === 'competition'); }) || m.runType === 'race'; }

  var api = { VERSION: 'activity-edit@1', ORDER: ORDER.slice(), fieldsFor: fieldsFor, parseInput: parseInput, apply: apply, restoreAll: restoreAll, preview: preview, isRace: isRace };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.activityEdit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
