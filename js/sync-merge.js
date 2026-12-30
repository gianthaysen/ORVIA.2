/* ============================================================
   ORVIA · sync-merge — zwei Staende des App-Schnappschusses zusammenfuehren (v8-463)

   BEFUND (16.12.2026, nachgestellt): Hatte ein Geraet eine offene lokale Aenderung und die
   Cloud einen neueren Stand von einem ANDEREN Geraet, schrieb sync.js den kompletten eigenen
   Stand in die Cloud und las ihn zurueck. Der Tag des anderen Geraets war weg, der Status
   hiess „Synchronisiert".

   VERFAHREN: Dreiwege-Abgleich. Der Boden („base") sind Pruefsummen je Tag bzw. je Profilfeld
   vom letzten gemeinsamen Stand — nicht der Stand selbst (der Speicher waere sonst doppelt belegt).
     nur eine Seite hat geaendert (oder geloescht)  ⇒ diese Seite gilt
     beide haben geaendert                          ⇒ Abschnitt fuer Abschnitt, neuerer Zeitstempel
     kein Boden bekannt (erster Lauf)               ⇒ nichts gilt als geloescht, es wird vereinigt
   Im Zweifel bleibt ein Wert erhalten.

   Profil: Abschnitte mit eigener Tabelle (Sportarten, Verfuegbarkeit, Ziele, Beschwerden) wandern
   immer ZUSAMMEN mit ihrem Zeitstempel in _sectionMeta — profile-store entscheidet danach.

   REIN: kein DOM, kein Speicher, keine Uhr, veraendert die Eingaben nicht.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  var VERSION = 'sync-merge@1';
  var DB_KEY = 'gian_checkins_v2', PROFILE_KEY = 'orvia_profile_v1';
  var DAY = /^\d{4}-\d{2}-\d{2}$/;
  var SECTION_FIELD = { sports: 'sports', availability: 'availability', goals: 'goals', constraints: 'constraintsList' };

  function _obj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function _has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function _keys(a, b) { var m = {}; Object.keys(a).concat(Object.keys(b)).forEach(function (k) { m[k] = 1; }); return Object.keys(m); }
  function _clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  /* Feldreihenfolge darf keinen Unterschied machen: Postgres jsonb sortiert Schluessel um. */
  function stable(x) {
    if (Array.isArray(x)) return '[' + x.map(function (v) { return stable(v === undefined ? null : v); }).join(',') + ']';
    if (_obj(x)) return '{' + Object.keys(x).filter(function (k) { return x[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(x[k]); }).join(',') + '}';
    return JSON.stringify(x === undefined ? null : x);
  }
  function hash(x) {
    var s = stable(x), a = 0x811c9dc5, b = 5381;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; }
    return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
  }
  function _parse(s) { try { var o = JSON.parse(s); return _obj(o) ? o : null; } catch (e) { return null; } }
  function _ts(x) { return (_obj(x) && typeof (x.ts || x._ts) === 'number') ? (x.ts || x._ts) : 0; }

  /* Neuerer Stand gewinnt; Felder, die NUR der aeltere kennt, bleiben erhalten. */
  function _overlay(older, newer) { return Object.assign({}, _clone(older), _clone(newer)); }
  function _union(a, b) {
    var seen = {}, out = [];
    a.concat(b).forEach(function (x) { var h = stable(x); if (!seen[h]) { seen[h] = 1; out.push(_clone(x)); } });
    return out;
  }
  function _dayTs(d) { var m = 0; Object.keys(d).forEach(function (k) { m = Math.max(m, _ts(d[k])); }); return m; }

  function mergeDay(l, r) {
    if (!_obj(l)) return _clone(_obj(r) ? r : l);
    if (!_obj(r)) return _clone(l);
    var remoteNewer = _dayTs(r) > _dayTs(l), out = {};
    _keys(l, r).forEach(function (k) {
      if (!_has(r, k)) { out[k] = _clone(l[k]); return; }
      if (!_has(l, k) || stable(l[k]) === stable(r[k])) { out[k] = _clone(r[k]); return; }
      var a = l[k], b = r[k];
      if (Array.isArray(a) && Array.isArray(b)) { out[k] = _union(a, b); return; }
      if (_obj(a) && _obj(b)) {
        var ta = _ts(a), tb = _ts(b), rn = ta === tb ? remoteNewer : tb > ta;
        out[k] = rn ? _overlay(a, b) : _overlay(b, a);
        return;
      }
      out[k] = _clone(remoteNewer ? b : a);
    });
    /* v8-545: Einzelne Mengen (Protein, Flüssigkeit …) sind ein Protokoll. Zusätze beider Geräte bleiben, die Tagessumme folgt daraus. */
    if (_obj(l.nahrung) || _obj(r.nahrung)) { try { out = (O.ernaehrung || require('./ernaehrung.js')).mische(l, r, out); } catch (e) { /* ohne Modul bleibt der bisherige Abgleich */ } }
    return out;
  }

  /* Ein Eintrag (Tag/Feld) im Dreiwege-Abgleich. base: Pruefsumme | undefined (gab es nicht) | null-Boden */
  function _pick(l, r, k, base, conflict) {
    var hl = _has(l, k) ? hash(l[k]) : undefined, hr = _has(r, k) ? hash(r[k]) : undefined;
    if (hl === hr) return { v: l[k], del: hl === undefined };
    if (base) {
      var hb = base[k];
      if (hl === hb) return { v: r[k], del: hr === undefined };
      if (hr === hb) return { v: l[k], del: hl === undefined };
    }
    if (hl === undefined) return { v: r[k] };
    if (hr === undefined) return { v: l[k] };
    return { v: conflict(l[k], r[k]) };
  }
  function _merge(l, r, base, conflictFor) {
    var out = {};
    _keys(l, r).forEach(function (k) { var p = _pick(l, r, k, base, conflictFor(k)); if (!p.del) out[k] = _clone(p.v); });
    return out;
  }

  function mergeDb(l, r, base) {
    return _merge(l, r, base, function (k) {
      if (DAY.test(k)) return mergeDay;
      if (k === '_lastBackup' || k === '_v') return function (a, b) { return Math.max(+a || 0, +b || 0); };
      return function (a, b) { return (Array.isArray(a) && Array.isArray(b)) ? _union(a, b) : a; };
    });
  }

  function mergeProfile(l, r, base) {
    var lm = _obj(l._sectionMeta) ? l._sectionMeta : {}, rm = _obj(r._sectionMeta) ? r._sectionMeta : {};
    var at = function (m, s) { var t = Date.parse((m[s] && m[s].updatedAt) || ''); return isNaN(t) ? 0 : t; };
    var out = _merge(l, r, base, function () { return function (a, b) { return (_obj(a) && _obj(b)) ? _overlay(b, a) : a; }; });
    if (_obj(l._sectionMeta) || _obj(r._sectionMeta)) {
      var meta = {};
      _keys(lm, rm).forEach(function (s) { meta[s] = _clone(at(rm, s) > at(lm, s) ? rm[s] : (lm[s] || rm[s])); });
      out._sectionMeta = meta;
    }
    Object.keys(SECTION_FIELD).forEach(function (s) {
      var f = SECTION_FIELD[s];
      if (!at(lm, s) && !at(rm, s)) return;
      var src = at(rm, s) > at(lm, s) ? r : l, other = src === l ? r : l;
      if (_has(src, f)) out[f] = _clone(src[f]); else if (_has(other, f)) out[f] = _clone(other[f]); else delete out[f];
    });
    /* v8-477: Leistungsverlauf ist ein Protokoll — Eintraege beider Geraete bleiben, bei gleichem Schluessel gewinnt der lokale. */
    ['epochs', 'forecastLog', 'watchLog', 'raceLog', 'confirmedRefs'].forEach(function (k) {
      var a = _obj(l.performance) && l.performance[k], b = _obj(r.performance) && r.performance[k]; if (!_obj(a) || !_obj(b)) return;
      out.performance = _obj(out.performance) ? out.performance : {}; out.performance[k] = _clone(Object.assign({}, b, a));
    });
    return out;
  }

  /* base(keys) — Pruefsummen des gemeinsamen Standes, klein genug fuer localStorage */
  function fingerprint(keys) {
    var f = {};
    Object.keys(keys || {}).forEach(function (k) {
      var o = (k === DB_KEY || k === PROFILE_KEY) ? _parse(keys[k]) : null;
      if (o) { f[k] = {}; Object.keys(o).forEach(function (x) { f[k][x] = hash(o[x]); }); } else f[k] = hash(keys[k]);
    });
    return f;
  }

  /* mergeKeys(lokal, cloud, base|null) → Schluessel/Text wie im Schnappschuss */
  function mergeKeys(local, remote, base) {
    local = local || {}; remote = remote || {};
    var out = {};
    _keys(local, remote).forEach(function (k) {
      var l = local[k], r = remote[k];
      if (l == null) { out[k] = r; return; }
      if (r == null || l === r) { out[k] = l; return; }
      var lo = _parse(l), ro = _parse(r), b = (base && base[k] != null) ? base[k] : null;
      if (k === DB_KEY || k === PROFILE_KEY) {
        if (!ro) { out[k] = l; return; }          /* unlesbare Cloud-Daten ersetzen nie lokale */
        if (!lo) { out[k] = r; return; }
        out[k] = JSON.stringify((k === DB_KEY ? mergeDb : mergeProfile)(lo, ro, _obj(b) ? b : null));
        return;
      }
      out[k] = (b && hash(l) === b) ? r : l;
    });
    return out;
  }

  var api = { VERSION: VERSION, hash: hash, fingerprint: fingerprint, mergeDay: mergeDay, mergeDb: mergeDb, mergeProfile: mergeProfile, mergeKeys: mergeKeys };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.syncMerge = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
