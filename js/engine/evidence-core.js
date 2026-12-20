/* ============================================================
   ORVIA · engine/evidence-core (v8-485) — MESSGRUNDLAGE: wie gut liegt ORVIA?
   Beeinflusst keinen Plan, keine Freigabe und keine Prognose in der App.

   1 ZUSTAND      compactActivity / snapshot / inflate. Was ein Modell gesehen hat, wird als eigener Zustand mit Pruefsumme festgehalten. Eine spaeter
                  korrigierte Aktivitaet bekommt einen NEUEN Zustand, der alte bleibt: jede alte Prognose laesst sich nachrechnen.
   2 MODELLE      N  naiver Massstab (letztes Ergebnis hochgerechnet bzw. Median der letzten 28 Tage)
                  A  eingefrorene Startfassung v8-481 (js/baseline)    B  heutige Fassung ohne persoenliche Kalibrierung
                  E  alle Ergebnisse gewichtet und um die Formentwicklung berichtigt (performance-blend)
                  C  B plus persoenliche Korrektur aus bereits GEPRUEFTEN eigenen Ergebnissen
                  Alle rechnen mit demselben Zustand. C lernt nur aus Ergebnissen, die vor dem Tag der Prognose lagen.
   3 ERGEBNISSE   Aussagekraft je Quelle: race > test > comparable > subjective. 'unconfirmed' = am Wettkampftag ueber die Zieldistanz gelaufen, aber nicht als
                  Wettkampf bestaetigt: koennte hartes Training sein und prueft deshalb nichts. 'estimate' (eigene Schaetzung) prueft NIE etwas.
   4 METRIKEN     Fehler, Schieflage, Abdeckung der Spannen, unabhaengige Beobachtungen. Ein Rennen ist EINE Beobachtung, egal wie viele Prognosen es gab.

   Grenzen: Verglichen wird die Leistungsschaetzung aus Rennen, Tests und harten Laeufen. Der laufende Leistungsverlauf der App (Epochen) steckt in
   keinem der Modelle; was die App tatsaechlich anzeigte, steht als 'shown' daneben. Ein eingetretenes Ergebnis belegt keine Ursache.
   PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'evidence-core@2';
  var tie = function (a, b) { var x = JSON.stringify(a, Object.keys(a || {}).sort()), y = JSON.stringify(b, Object.keys(b || {}).sort()); return x < y ? -1 : x > y ? 1 : 0; };   /* v8-492: gleiche Sortierschluessel ergeben auf jedem Geraet dieselbe Reihenfolge (vorher lieferte der Vergleich bei Gleichstand fuer beide Richtungen dasselbe Vorzeichen: das Ergebnis hing von der Sortierroutine des Browsers ab) */
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, rd = function (v, n) { var f = Math.pow(10, n || 0); return v == null ? null : Math.round(v * f) / f; };
  var dnum = function (d) { return Math.floor(Date.parse(d + 'T12:00:00Z') / 864e5); }, diff = function (a, b) { return dnum(b) - dnum(a); }, shift = function (d, n) { return new Date((dnum(d) + n) * 864e5).toISOString().slice(0, 10); };

  /* ---------- Pruefsumme ---------- */
  function canon(x) { if (x === undefined || typeof x === 'function') return 'null'; if (x === null || typeof x !== 'object') return JSON.stringify(x); if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']'; return '{' + Object.keys(x).filter(function (k) { return x[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}'; }
  var K = null;
  function sha256(str) {
    var i, j, s = unescape(encodeURIComponent(str)), l = s.length, w = [], H = [], bits = l * 8;
    if (!K) { K = []; var p = 2, frac = function (v) { return ((v - Math.floor(v)) * 4294967296) | 0; }; K.h = []; while (K.length < 64) { var pr = true; for (i = 2; i * i <= p; i++) if (p % i === 0) { pr = false; break; } if (pr) { if (K.h.length < 8) K.h.push(frac(Math.pow(p, 0.5))); K.push(frac(Math.pow(p, 1 / 3))); } p++; } }
    H = K.h.slice(); var n = ((l + 8) >> 6) + 1, M = new Array(n * 16); for (i = 0; i < n * 16; i++) M[i] = 0; for (i = 0; i < l; i++) M[i >> 2] |= s.charCodeAt(i) << (24 - (i % 4) * 8); M[l >> 2] |= 0x80 << (24 - (l % 4) * 8); M[n * 16 - 1] = bits | 0; M[n * 16 - 2] = Math.floor(bits / 4294967296);
    var R = function (x, c) { return (x >>> c) | (x << (32 - c)); };
    for (i = 0; i < n; i++) { var a = H.slice(); for (j = 0; j < 64; j++) { if (j < 16) w[j] = M[i * 16 + j] | 0; else { var x = w[j - 15], y = w[j - 2]; w[j] = (w[j - 16] + (R(x, 7) ^ R(x, 18) ^ (x >>> 3)) + w[j - 7] + (R(y, 17) ^ R(y, 19) ^ (y >>> 10))) | 0; }
      var t1 = (a[7] + (R(a[4], 6) ^ R(a[4], 11) ^ R(a[4], 25)) + ((a[4] & a[5]) ^ (~a[4] & a[6])) + K[j] + w[j]) | 0, t2 = ((R(a[0], 2) ^ R(a[0], 13) ^ R(a[0], 22)) + ((a[0] & a[1]) ^ (a[0] & a[2]) ^ (a[1] & a[2]))) | 0; a = [(t1 + t2) | 0, a[0], a[1], a[2], (a[3] + t1) | 0, a[4], a[5], a[6]]; }
      for (j = 0; j < 8; j++) H[j] = (H[j] + a[j]) | 0; }
    return H.map(function (v) { return ('00000000' + (v >>> 0).toString(16)).slice(-8); }).join('');
  }
  function idOf(kind, key, body) { return sha256(kind + '\n' + key + '\n' + canon(body)).slice(0, 32); }

  /* ---------- Zustand ---------- */
  /* Nur Messwerte. Keine Namen, Orte, Strecken, Notizen. c: { day, hrMax, lthr, ill } — hrMax und lthr, die an DIESEM Tag galten */
  function compactActivity(a, c) {
    var s = a.summary || {}, m = a.metrics || {}, st = m.streams || {}, g = (m.garmin && m.garmin.type_key) || '', o = { v: 1, d: c.day, s: a.sportId, sec: Math.round(a.durationSeconds || 0) };
    var put = function (k, v) { if (v != null && v !== false) o[k] = v; };
    put('km', rd(num(s.distanceKm) != null ? s.distanceKm : num(s.distanceM) != null ? s.distanceM / 1000 : null, 3)); put('hr', rd(num(s.avgHr))); put('rpe', num(s.rpe)); put('up', rd(num(s.elevationM))); put('w', rd(num(s.avgPowerW)));
    put('race', m.runType === 'race' || a.runType === 'race' ? 1 : null); put('tm', /treadmill|indoor_running|laufband/i.test(g + ' ' + String(s.name || a.title || '')) ? 1 : null); put('ill', c.ill ? 1 : null); if (a.sportId === 'running') { put('hx', rd(num(c.hrMax))); put('lt', rd(num(c.lthr))); }
    var T = st.time, H = st.heart_rate, D = st.distance, hx = c.hrMax;
    if (a.sportId === 'running' && o.sec >= 900 && hx > 100 && Array.isArray(T) && Array.isArray(H) && Array.isArray(D) && T.length >= 20 && T.length === H.length && T.length === D.length) {
      var hot = 0; for (var i = 1; i < T.length; i++) if (H[i] >= hx * 0.82) hot += Math.min(30, T[i] - T[i - 1]);
      if (hot >= 420) {   /* nur Kandidaten fuer einen Leistungsbeleg: sieben Minuten ueber 82 % */
        var t = [T[0]], h = [rd(H[0])], x = [rd(D[0], 2)], last = 0; for (i = 1; i < T.length; i++) { var nx = i + 1 < T.length ? T[i + 1] : Infinity; if (nx - T[last] > 30 || i === T.length - 1) { t.push(T[i]); h.push(rd(H[i])); x.push(rd(D[i], 2)); last = i; } }
        o.st = { t: t.map(function (v, n) { return n ? v - t[n - 1] : v; }), h: h, x: x.map(function (v, n) { return n ? rd(v - x[n - 1], 2) : v; }) };
      }
    }
    return o;
  }
  function inflate(o, id) {
    var sum = { distanceKm: o.km != null ? o.km : null, avgHr: o.hr != null ? o.hr : null, rpe: o.rpe != null ? o.rpe : null, elevationM: o.up || 0, avgPowerW: o.w != null ? o.w : null }, m = {}; if (o.race) m.runType = 'race'; if (o.tm) m.garmin = { type_key: 'treadmill_running' };
    if (o.st) { var cum = function (l) { var s = 0; return l.map(function (v) { s += v; return Math.round(s * 100) / 100; }); }; m.streams = { time: cum(o.st.t), heart_rate: o.st.h.slice(), distance: cum(o.st.x) }; }
    return { id: id, sportId: o.s, startedAt: o.d + 'T12:00:00Z', durationSeconds: o.sec, status: 'completed', summary: sum, metrics: m };
  }
  /* Traegt diese Einheit zur Leistungsschaetzung bei? Weit gefasst, damit keine Fassung etwas vermisst. */
  function isCandidate(o) { var hrMax = o.hx || 0; return o.s === 'running' && !(o.ill && !o.race) && (o.race === 1 || !!o.st || (o.hr || 0) >= (o.lt || 999) * 0.95 || (o.rpe || 0) >= 8 || (hrMax > 100 && (o.hr || 0) >= hrMax * 0.8)); }

  /* ---------- Modelle: Zeit ueber eine Distanz, wenn jetzt gelaufen ---------- */
  /* state: { day, hrMax, lthr, level, pbs, tests, confirmed, races:{ datum:{km} }, weeks:[km], long, need:{km:[wochenkm, lang]}, acts:[id] } · acts: { id: compact } */
  function env(state, acts) { var by = {}; (state.acts || []).forEach(function (id) { var a = (acts || {})[id]; if (a) by[a.d] = a; }); return { hfMaxAt: function (d) { return (by[d] && by[d].hx) || state.hrMax || null; }, lthrAt: function (d) { return (by[d] ? by[d].lt : state.lthr) || null; } }; }
  function perfWith(mods, state, acts) {
    var list = (state.acts || []).map(function (id) { return acts[id] ? inflate(acts[id], id) : null; }).filter(Boolean);
    var prof = { level: state.level || null, sports: [{ sportId: 'running', level: state.level || null, fields: { level: state.level || null } }], performance: { personalBests: state.pbs || [], tests: state.tests || [], confirmedRefs: state.confirmed || {}, raceLog: state.races || {} } };
    return mods.performanceResolver.resolveAll(prof, { today: state.day, hrMax: state.hrMax || null, activities: list }).sports.running;
  }
  function timesOf(mods, state, acts, kms, oneSided) {
    var r = null; try { r = perfWith(mods, state, acts); } catch (e) { return { ok: false, why: 'error' }; } if (!r || !r.ok || !(r.thresholdPaceSecPerKm > 0)) return { ok: false, why: r && r.reason || 'no_evidence' };
    var band = (r.confidence === 'strong' ? 4 : r.confidence === 'moderate' ? 5 : 8) + (r.ageRatio > 1 ? 2 : 0), src = r.reference && r.reference.source, training = /hard_workout|long_run/.test(src || ''), out = {};
    kms.forEach(function (km) { var nd = (state.need || {})[km] || [0, 0], q = mods.athleteModel.ready(Math.max.apply(null, (state.weeks || []).slice(0, 4).concat(0)), nd[0], state.long || 0, nd[1]), u = mods.athleteModel.raceSpread ? Math.sqrt(Math.pow(band / 200, 2) + Math.pow(mods.athleteModel.raceSpread(km), 2)) : band / 200, f = function (p) { return rd(mods.athleteModel.raceTime(p, km, q, null), 2); }, p = r.thresholdPaceSecPerKm;
      out[km] = { mid: f(p), lo: oneSided && training ? null : f(p * (1 - u)), hi: f(p * (1 + u)) }; });
    return { ok: true, src: src || null, refDate: r.reference && r.reference.date || null, conf: r.confidence, times: out };
  }
  /* Laufende Module mit festgehaltenen Werten rechnen lassen: Pulswerte der App werden fuer diesen einen Aufruf ersetzt und danach zurueckgesetzt. */
  function withEnv(state, acts, fn) { var h = O.hfMaxAt, l = O.lthrAt, e = env(state, acts); O.hfMaxAt = e.hfMaxAt; O.lthrAt = e.lthrAt; try { return fn(); } finally { O.hfMaxAt = h; O.lthrAt = l; } }

  /* Persoenliche Korrektur: wie weit lagen GEPRUEFTE Vorhersagen von B daneben? Wenige Ergebnisse wirken wenig (Faktor n/(n+2), Heuristik).
     past: [{ day, act, pred }] — nur Eintraege vor state.day werden gelesen. */
  var PRIOR = 2;
  function bias(past, day) {
    var l = (past || []).filter(function (p) { return p && p.day < day && p.act > 0 && p.pred > 0; }), n = l.length; if (!n) return { n: 0, f: 1, sd: null };
    var e = l.map(function (p) { return Math.log(p.act / p.pred); }), m = e.reduce(function (a, b) { return a + b; }, 0) / n, v = n > 1 ? e.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / (n - 1) : null;
    return { n: n, f: Math.exp(m * n / (n + PRIOR)), sd: v == null ? null : Math.sqrt(v), used: l.map(function (p) { return p.key; }).filter(Boolean) };
  }
  function riegel(min, a, b) { return min * Math.pow(b / a, 1.06); }
  /* → { N, A, B, C } je { ok, why?, times:{ km:{ lo, mid, hi } } } */
  function predictTimes(i) {
    var s = i.state, kms = i.kms, acts = i.acts || {}, out = {}, res = (i.results || []).filter(function (r) { return r.day < s.day && r.km > 0 && r.min > 0; }).sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : tie(a, b); })[0];
    out.N = res ? { ok: true, src: 'last_result', refDate: res.day, times: kms.reduce(function (o, km) { o[km] = { mid: rd(riegel(res.min, res.km, km), 2), lo: null, hi: null }; return o; }, {}) } : { ok: false, why: 'no_result_yet' };
    out.A = i.frozen ? timesOf(i.frozen.make(env(s, acts), {}), s, acts, kms, false) : { ok: false, why: 'module_missing' };
    out.B = withEnv(s, acts, function () { return timesOf(O, s, acts, kms, true); });
    /* Nur Gleiches mit Gleichem: Vorhersagen aus hartem Training liegen systematisch zu langsam (Untergrenze), solche aus Rennen und Tests nicht. */
    var cls = out.B.ok ? CLS(out.B.src) : null, b = bias((i.past || []).filter(function (p) { return !p.cls || p.cls === cls; }), s.day);
    out.C = i.personal === false ? { ok: false, why: 'off' } : !out.B.ok ? { ok: false, why: out.B.why } : !b.n ? { ok: false, why: 'no_checked_result' } : { ok: true, src: out.B.src, n: b.n, factor: rd(b.f, 4), used: b.used, times: kms.reduce(function (o, km) { var t = out.B.times[km], w = b.sd != null && b.n >= 3 ? Math.max(0.02, 2 * b.sd * Math.sqrt(1 + 1 / b.n)) : null, mid = t.mid * b.f; o[km] = { mid: rd(mid, 2), lo: w ? rd(mid * (1 - w), 2) : null, hi: w ? rd(mid * (1 + w), 2) : null }; return o; }, {}) };
    /* E: refs mit Formfaktor liegen fest im Zustand, damit die Rechnung wiederholbar ist */
    var BL = O.performanceBlend, er = (s.refs || []).filter(function (r) { return r.date < s.day; }); out.E = BL && er.length ? { ok: true, n: er.length, times: kms.reduce(function (o, km) { var nd = (s.need || {})[km] || [0, 0], am = O.athleteModel, q = am.ready(Math.max.apply(null, (s.weeks || []).slice(0, 4).concat(0)), nd[0], s.long || 0, nd[1]), p = BL.predict({ refs: er, day: s.day, km: km, mode: er.length < 2 ? 'best' : null, surcharge: s.pace > 0 ? am.raceTime(s.pace, km, q) / am.raceTime(s.pace, km, 1) : 1 }); o[km] = p ? { mid: rd(p.mid, 2), lo: rd(p.lo, 2), hi: rd(p.hi, 2) } : { mid: null, lo: null, hi: null }; return o; }, {}) } : { ok: false, why: 'no_result_yet' };
    return out;
  }
  function median(l) { var s = l.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  /* Folgetag: rows [{ day, y }] der letzten Tage, effect = Summe ABGESICHERTER persoenlicher Zusammenhaenge (personal-effects) oder null */
  function predictDay(rows, day, effect, lo, hi) {
    var l = (rows || []).filter(function (r) { return num(r.y) != null && r.day <= day && diff(r.day, day) < 28; }), m = median(l.map(function (r) { return r.y; })), cut = function (v) { return rd(Math.max(lo, Math.min(hi, v)), 2); };
    return { N: m == null ? null : cut(m), C: m == null || effect == null ? null : cut(m + effect), n: l.length };
  }

  /* ---------- Ergebnisse ---------- */
  var RANK = { race: 4, test: 3, comparable: 2, unconfirmed: 2, subjective: 1, estimate: 0 };
  /* preds: [{ key, day, due, at, body:{ models, shown } }] · obs: [{ key, day, at, src, km, min }] → Paare. Je Beobachtung und Modell gilt die juengste
     Vorhersage, die VORHER gemacht wurde (Zeitpunkt, sonst Vortag) und deren Pruefzeitraum den Tag enthaelt. Distanz ±3 %. */
  function pairTimes(preds, obs) {
    var out = [], seen = {}, skip = { estimate: 0, no_prediction: 0, distance: 0 };
    (obs || []).slice().sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : tie(a, b); }).forEach(function (o) {
      if (!(RANK[o.src] >= 3)) { skip.estimate++; return; } var dk = o.day + '|' + Math.round(o.km); if (seen[dk]) return; seen[dk] = 1;
      var fits = (preds || []).filter(function (p) { return p.due >= o.day && (p.at && o.at ? Date.parse(p.at) < Date.parse(o.at) : p.day < o.day); }).sort(function (a, b) { return a.day < b.day ? 1 : a.day > b.day ? -1 : String(a.at) < String(b.at) ? 1 : String(a.at) > String(b.at) ? -1 : tie(a, b); }); if (!fits.length) { skip.no_prediction++; return; }
      var row = { key: o.key, day: o.day, src: o.src, km: o.km, act: o.min, lead: null, m: {} }, any = false;
      var read = function (p, g) { var ms = p.body.models || {}, x = g === 'shown' ? p.body.shown : ms[g]; if (!x || x.ok === false || !x.times) return null; var k = Object.keys(x.times).filter(function (q) { return Math.abs(+q / o.km - 1) <= 0.03; })[0]; if (!k) return null; var t = x.times[k], f; if (!(t.mid > 0)) return null; f = Math.pow(o.km / +k, 1.06); return { mid: t.mid * f, lo: t.lo == null ? null : t.lo * f, hi: t.hi == null ? null : t.hi * f }; };
      ['N', 'A', 'B', 'C', 'E', 'shown'].forEach(function (g) { var v = read(fits[0], g); if (v) { row.m[g] = v; any = true; } });
      row.srcB = ((fits[0].body.models || {}).B || {}).src || null; row.pred = fits[0].key; row.proof = proofOf(fits[0], o); row.lead = diff(fits[0].day, o.day); if (!any) { skip.distance++; return; } out.push(row);
    });
    return { rows: out, skipped: skip };
  }

  /* Gueltiger Stand je Ergebnis: Ersteintrag plus spaetere Korrekturen. first = was zuerst da stand, fixed = wie oft korrigiert. */
  function effective(entries) {
    var by = {}; (entries || []).filter(function (e) { return e.kind === 'outcome' || e.kind === 'correction'; }).forEach(function (e) { var x = by[e.key], at = e.made_at; if (!x) { by[e.key] = { key: e.key, id: e.id, day: e.day, at: at, seen: e.received_at || at, body: e.body, first: e.body, fixed: 0, t: at }; return; } if (at < x.seen) x.seen = at; if (at > x.t) { x.body = e.body; x.day = e.day; x.id = e.id; x.t = at; x.fixed++; } else { x.first = e.body; x.fixed++; } });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return !x.body.void; });
  }
  function results(entries) { return effective(entries).filter(function (x) { return x.key.slice(0, 7) === 'result|'; }).map(function (x) { return { key: x.key, day: x.day, at: x.body.start || null, src: x.body.src, km: x.body.km, min: x.body.min, fixed: x.fixed }; }); }
  /* Tage, ueber die dieser Planstand etwas sagt: heute bis Sonntag. Ohne Einheit heisst das „frei geplant“, nicht „nicht erfasst“ (bis v8-486 fehlten freie Tage ganz) */
  function planDays(e) { var o = {}, m = String(e.key).split('|')[1]; if (/^\d{4}-\d\d-\d\d$/.test(m || '')) for (var i = 0; i < 7; i++) { var d = shift(m, i); if (d >= e.day) o[d] = []; } return o; }
  /* v8-492: Nachtraeglich uebernommene Eintraege (body.adopted) sind nie eine Vorhersage. seen = Eingang beim Server (received_at, setzt nur der Server). */
  function forecasts(entries) { return (entries || []).filter(function (e) { return e.kind === 'forecast' && e.key.slice(0, 4) === 'run|' && !(e.body && e.body.adopted); }).map(function (e) { return { key: e.id, day: e.day, due: e.due, at: e.made_at, seen: e.received_at || null, body: e.body }; }); }
  /* Beleg einer Vorhersage gegenueber dem Ergebnis: server = lag nachweislich vor dem Ereignis beim Server · late = erst danach angekommen (z. B. offline),
     nur die Geraeteuhr verbuergt die Reihenfolge · device = noch nicht beim Server. Gezaehlt wird jede; getrennt ausgewiesen, damit niemand Nachgereichtes fuer Vorhersage haelt. */
  function proofOf(p, o) { if (!p.seen) return 'device'; var t = o.at ? Date.parse(o.at) : Date.parse(o.day + 'T00:00:00Z'); return Date.parse(p.seen) < t ? 'server' : 'late'; }
  /* Gepruefte Vorhersagen von B bis vor diesem Tag — einzige Lerngrundlage von C. since: Zuruecksetzung durch den Nutzer */
  var CLS = function (src) { return src == null ? null : /hard_workout|long_run/.test(src) ? 'training' : 'result'; };
  function pastOf(entries, day, since) { return pairTimes(forecasts(entries), results(entries)).rows.filter(function (r) { return r.day < day && (!since || r.day > since) && r.m.B; }).map(function (r) { return { day: r.day, act: r.act, pred: r.m.B.mid, key: r.key, cls: CLS(r.srcB) }; }); }

  /* ---------- Metriken ---------- */
  function wilson(k, n) { if (!n) return null; var z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [rd((c - h) / d, 2), rd((c + h) / d, 2)]; }
  /* score = Interval Score fuer 80-%-Bereiche: Breite + 2/0,2 × Abstand, wenn daneben. Kleiner ist besser. Ein breiterer Bereich gewinnt nur, wenn er genug
     Treffer bringt; Abdeckung allein zaehlt nie als Verbesserung. */
  /* pairs: [{ act, pred, lo, hi }] in zeitlicher Reihenfolge, rel = relative Fehler */
  function metrics(pairs, rel) {
    var l = (pairs || []).filter(function (p) { return num(p.act) != null && num(p.pred) != null; }), n = l.length; if (!n) return { n: 0 };
    var e = l.map(function (p) { return rel ? p.pred / p.act - 1 : p.pred - p.act; }), abs = e.map(Math.abs), avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    var two = l.filter(function (p) { return num(p.lo) != null && num(p.hi) != null; }), hit = two.filter(function (p) { return p.act >= p.lo && p.act <= p.hi; }).length, m = avg(e), r1 = 0, v = 0; for (var i = 0; i < n; i++) { v += (e[i] - m) * (e[i] - m); if (i) r1 += (e[i] - m) * (e[i - 1] - m); } r1 = n >= 8 && v > 0 ? Math.max(0, Math.min(0.95, r1 / v)) : 0;
    return { n: n, nEff: Math.max(1, Math.round(n * (1 - r1) / (1 + r1))), mae: rd(avg(abs), 4), medae: rd(median(abs), 4), bias: rd(m, 4), maeAbs: rd(avg(l.map(function (p) { return Math.abs(p.pred - p.act); })), 2), intervals: two.length, inside: hit, coverage: wilson(hit, two.length), score: two.length ? rd(avg(two.map(function (p) { var u = rel ? p.act : 1; return (p.hi - p.lo + 10 * (Math.max(0, p.lo - p.act) + Math.max(0, p.act - p.hi))) / u; })), 4) : null, width: two.length ? rd(avg(two.map(function (p) { return (p.hi - p.lo) / (rel ? p.act : 1); })), 4) : null };
  }
  /* Ist Modell b genauer als a? Nur Faelle, in denen BEIDE eine Aussage machten. Vorzeichen-Wechsel-Test, exakt bis 12 Faelle, darueber 4096 feste Ziehungen.
     Unter sechs Faellen kann dieser Test rechnerisch nie unter 5 % kommen (2 × 0,5^5 = 6,3 %): dann gibt es keine Aussage. Abhaengige Tageswerte werden
     vorher zu Wochen gemittelt (block). */
  var MIN_PAIRS = 6;
  function compare(rows, a, b, rel, block) {
    var d = (rows || []).filter(function (r) { return r.m[a] && r.m[b] && num(r.act) != null; }).map(function (r) { var f = function (g) { return Math.abs(rel ? r.m[g].mid / r.act - 1 : r.m[g].mid - r.act); }; return { day: r.day, v: f(a) - f(b) }; }), n0 = d.length;
    if (block) { var w = {}; d.forEach(function (x) { var k = Math.floor(dnum(x.day) / block); (w[k] = w[k] || []).push(x.v); }); d = Object.keys(w).map(function (k) { return { v: w[k].reduce(function (p, q) { return p + q; }, 0) / w[k].length }; }); }
    var t = flip(d.map(function (x) { return x.v; })), n = d.length; if (n < MIN_PAIRS) return { n: n, cases: n0, gain: rd(t.mean, 4), p: null, verdict: 'too_few', need: MIN_PAIRS };
    return { n: n, cases: n0, gain: rd(t.mean, 4), p: rd(t.p, 3), verdict: t.p < 0.05 ? (t.mean > 0 ? 'better' : 'worse') : 'unclear' };
  }
  /* Vorzeichen-Wechsel-Test: ist der Mittelwert der Differenzen von 0 verschieden? */
  function flip(v) {
    var n = v.length, more = 0, tot = 0, i, k, s; if (!n) return { n: 0, mean: null, p: null }; var m = v.reduce(function (a, b) { return a + b; }, 0) / n, t0 = Math.abs(m) - 1e-12;
    if (n <= 12) for (i = 0; i < 1 << n; i++) { s = 0; for (k = 0; k < n; k++) s += (i >> k) & 1 ? v[k] : -v[k]; tot++; if (Math.abs(s / n) >= t0) more++; }
    else { var z = 12345; more = tot = 1; for (i = 0; i < 4095; i++) { s = 0; for (k = 0; k < n; k++) { z = (z * 16807) % 2147483647; s += z > 1073741823 ? v[k] : -v[k]; } tot++; if (Math.abs(s / n) >= t0) more++; } }
    return { n: n, mean: m, p: more / tot };
  }

  var api = { proofOf: proofOf, VERSION: VERSION, RANK: RANK, MIN_PAIRS: MIN_PAIRS, canon: canon, sha256: sha256, idOf: idOf, compactActivity: compactActivity, inflate: inflate, isCandidate: isCandidate, predictTimes: predictTimes, predictDay: predictDay, bias: bias, effective: effective, results: results, forecasts: forecasts, planDays: planDays, pastOf: pastOf, pairTimes: pairTimes, metrics: metrics, compare: compare, flip: flip, wilson: wilson, median: median, diff: diff, shift: shift };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; O.evidenceCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
