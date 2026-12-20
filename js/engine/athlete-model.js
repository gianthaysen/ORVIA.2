/* ============================================================
   ORVIA · engine/athlete-model (v8-477) — was der Athlet heute kann, wie es sich entwickelt, was am Renntag moeglich ist

   AUFTRAG (Gian, 17.12.2026): Leistung automatisch erkennen, Zonen mit Gueltigkeit fuehren, Entwicklung simulieren und
   mit der Wirklichkeit abgleichen. Einfaches, nachvollziehbares Modell; keine erfundenen Steigerungen.

   1 BEOBACHTEN  efficiency(): Tempo (Rad: Watt) bei gleichem Puls. Nur vergleichbare Teile eines Laufs: nach 6 Minuten, 5-Minuten-
                 Bloecke ohne Pausen, Puls im lockeren bis mittleren Bereich, flach. Umgerechnet auf den eigenen Bezugspuls.
                 Ohne Pulsverlauf zaehlt der Schnitt nur als Hinweis (q = 'low'): er veraendert nie eine Zone.
   2 ERKENNEN    trend(): letzte 28 Tage gegen den Stand der gueltigen Epoche (bzw. die 12 Wochen davor). Je mindestens drei
                 Einheiten, Aenderung ueber 2 % UND ueber dem eigenen Rauschen, zwei Drittel auf derselben Seite.
   3 FUEHREN     advance(): EPOCHEN. Jede traegt Wert, Beginn, Grund und Beleg. Alte werden nie geaendert; at(date) liefert den
                 damals gueltigen Wert. Neue Epoche nur bei Rennen/Test, bestaetigter Uhr-Messung oder erkanntem Trend
                 (70 % der Aenderung, hoechstens 4 %, hoechstens alle 21 Tage).
   4 SIMULIEREN  project(): drei Verlaeufe. Grundlage sind die Spannen je 12 Wochen aus goal-feasibility, gewichtet mit geplantem
                 Umfang × bisheriger Umsetzung × eigener bisheriger Antwort. Vorsichtig heisst: kein Zuwachs. Bei Beschwerden,
                 Krankheit oder Pause gibt es nirgends einen Zuwachs. Geplantes zaehlt NIE als absolviert.
   5 ABGLEICHEN  check(): jede Vier-Wochen-Prognose wird spaeter mit dem gemessenen Stand verglichen; daraus entsteht response.

   raceTime(): Riegel mit einem Aufschlag, wenn Wochenumfang und laengster Lauf fuer die Distanz nicht reichen.
   Alle Schwellen sind PRODUKTREGELN, keine Messgroessen und keine medizinische Aussage. REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var tie = function (a, b) { var x = JSON.stringify(a, Object.keys(a || {}).sort()), y = JSON.stringify(b, Object.keys(b || {}).sort()); return x < y ? -1 : x > y ? 1 : 0; };   /* v8-492: gleiche Sortierschluessel ergeben auf jedem Geraet dieselbe Reihenfolge (vorher lieferte der Vergleich bei Gleichstand fuer beide Richtungen dasselbe Vorzeichen: das Ergebnis hing von der Sortierroutine des Browsers ab) */
  var VERSION = 'athlete-model@3';
  var WARM = 360, BLOCK = 300, MIN_N = 3, MIN_CHANGE = 0.02, DAMP = 0.7, MAX_STEP = 0.04, GAP_DAYS = 21, HR_BAND = 15;
  var RIEGEL = 1.06, ENDURANCE = 0.06;
  /* Prozent Schwellenleistung je 12 Wochen normalen, steigenden Trainings — dieselben Spannen wie goal-feasibility. */
  var BLOCK_RATE = { beginner: [5, 15], intermediate: [2, 5], advanced: [1, 3], competitive: [1, 3] };

  function num(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function day(iso) { return Math.floor(Date.parse(String(iso).slice(0, 10) + 'T12:00:00Z') / 864e5); }
  function iso(d) { return new Date(d * 864e5).toISOString().slice(0, 10); }
  function med(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function mad(a) { var m = med(a); return 1.4826 * med(a.map(function (x) { return Math.abs(x - m); })); }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  function refHr(c) { return Math.round(c.rest + 0.72 * (c.max - c.rest)); }
  /* a: { date, sport, durSec, streams:{time,heart_rate,distance|speed,power}, avgHr, distM, elevM, indoor } · c: { max, rest } */
  function efficiency(a, c) {
    if (!a || !c || !(c.max > 120) || !(c.rest > 25) || c.max - c.rest < 60) return { skip: 'no_hr_reference' };
    var R = refHr(c), H0 = c.rest, bike = a.sport === 'cycling', s = a.streams || {}, t = s.time, h = s.heart_rate, x = bike ? s.power : (s.distance || null), v = !bike && !x ? s.speed : null;
    if (a.indoor && !bike) return { skip: 'treadmill' };
    if (!(a.durSec >= 900)) return { skip: 'too_short' };
    if (!bike && a.distM > 0 && a.elevM > 0 && a.elevM / a.distM > 0.012) return { skip: 'hilly' };
    var norm = function (val, hr) { return val * (R - H0) / (hr - H0); };
    if (Array.isArray(t) && Array.isArray(h) && t.length === h.length && t.length >= 20 && (x || v)) {
      var src = x || v, B = {}, i;
      for (i = 1; i < t.length; i++) {
        var dt = t[i] - t[i - 1]; if (t[i - 1] < WARM || !(dt > 0)) continue;
        var k = Math.floor((t[i - 1] - WARM) / BLOCK), b = B[k] = B[k] || { s: 0, hr: 0, y: 0, bad: false };
        if (dt > 30) { b.bad = true; continue; }
        var hr = num(h[i]), y = bike || v ? num(src[i]) : (num(src[i]) != null && num(src[i - 1]) != null ? src[i] - src[i - 1] : null);
        if (hr == null || hr < 60 || hr > c.max * 1.06 || y == null || y < 0) continue;
        b.s += dt; b.hr += hr * dt; b.y += bike || v ? y * dt : y;
      }
      var vals = [], hrs = [];
      Object.keys(B).forEach(function (k) {
        var b = B[k]; if (b.bad || b.s < BLOCK * 0.8) return; var H = b.hr / b.s, Y = b.y / b.s;
        if (Math.abs(H - R) > HR_BAND || !(bike ? Y > 40 : Y > 1.6 && Y < 6.5)) return; vals.push(norm(Y, H)); hrs.push(H);
      });
      if (vals.length < 2) return { skip: 'not_comparable' };
      var half = vals.length >= 6 ? vals.length >> 1 : 0;
      return { date: a.date, v: r3(med(vals)), q: 'high', min: vals.length * 5, hr: Math.round(med(hrs)), drift: half ? r3(med(vals.slice(half)) / med(vals.slice(0, half)) - 1) : null };
    }
    var y0 = bike ? num(a.avgPower) : (a.distM > 0 ? a.distM / a.durSec : null);
    if (y0 && a.avgHr > 60 && Math.abs(a.avgHr - R) <= HR_BAND) return { date: a.date, v: r3(norm(y0, a.avgHr)), q: 'low', min: Math.round(a.durSec / 60), hr: Math.round(a.avgHr), drift: null };
    return { skip: a.avgHr > 60 ? 'not_comparable' : 'no_hr' };
  }

  /* obs:[{date,v,q}] · o:{ today, eff (Stand der Epoche) , since } → { status:'improved'|'declined'|'stable'|'unknown', change, n, nBase, noise, confident } */
  function trend(obs, o) {
    var T = day(o.today), list = (obs || []).filter(function (x) { return x && x.v > 0; }), hi = list.filter(function (x) { return x.q === 'high'; }), use = hi.length >= MIN_N ? hi : list, conf = use === hi;
    var rec = use.filter(function (x) { var a = T - day(x.date); return a >= 0 && a < 28 && (!o.since || x.date > o.since); }), base = use.filter(function (x) { var a = T - day(x.date); return a >= 28 && a < 112; });
    var out = { status: 'unknown', change: null, n: rec.length, nBase: base.length, noise: null, confident: false, now: rec.length >= MIN_N ? r3(med(rec.map(function (x) { return x.v; }))) : null };
    var bv = num(o.eff), bn = 0;
    if (bv == null) { if (base.length < MIN_N) return out; var b = base.map(function (x) { return x.v; }); bv = med(b); bn = mad(b) / bv / Math.sqrt(b.length); }
    if (rec.length < MIN_N) return out;
    var r = rec.map(function (x) { return x.v; }), m = med(r), ch = m / bv - 1, no = Math.sqrt(Math.pow(mad(r) / m / Math.sqrt(r.length), 2) + bn * bn);
    var side = r.filter(function (x) { return ch > 0 ? x > bv : x < bv; }).length / r.length;
    out.change = r3(ch); out.noise = r3(no); out.confident = conf;
    out.status = Math.abs(ch) >= Math.max(MIN_CHANGE, 1.5 * no) && side >= 2 / 3 ? (ch > 0 ? 'improved' : 'declined') : 'stable';
    return out;
  }

  function sorted(E, sport) { return (Array.isArray(E) ? E : Object.keys(E || {}).map(function (k) { return E[k]; })).filter(function (e) { return e && e.sport === sport && e.from && e.value > 0; }).sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : (a.seq || 0) - (b.seq || 0); }); }
  /* Gueltiger Wert an einem Tag. Vor der ersten Epoche war nichts bekannt: null, nie der spaetere Wert (v8-478). */
  function at(E, sport, date) { var l = sorted(E, sport), r = null; l.forEach(function (e) { if (e.from <= date) r = e; }); return r; }

  /* i: { sport, today, epochs, ref:{value,date,strong}, watch:[{value,date}], obs, faster:'low'|'high' } → neue Epoche | null
     faster 'low' = kleiner ist besser (Pace), 'high' = groesser ist besser (Watt). */
  function advance(i) {
    var T = i.today, cur = at(i.epochs, i.sport, T), ref = i.ref, low = i.faster !== 'high', obs = i.obs || [];
    /* ref = Datum und Wert der zugrunde liegenden Messung (erkennt Korrekturen), adj = Wert weicht von der Messung ab, c = Pulsbezug von eff */
    var src = ref && ref.value > 0 ? [ref.date || '', Math.round(ref.value * 10) / 10] : (cur && cur.ref) || null;
    var mk = function (value, from, why, x) { return Object.assign({ sport: i.sport, value: Math.round(value * 10) / 10, from: from, made: T, why: why, eff: null, ref: (why === 'test' || why === 'reference' || !cur ? src : cur.ref) || null, adj: why === 'anchor' ? !!(cur && cur.adj) : why !== 'test' && why !== 'reference', c: i.c || null }, x || {}); };
    var effAround = function (d) { var D = day(d), l = obs.filter(function (o) { return o.q === 'high' && Math.abs(day(o.date) - D) <= 28; }); return l.length >= MIN_N ? r3(med(l.map(function (o) { return o.v; }))) : null; };
    if (!cur) return ref && ref.value > 0 ? mk(ref.value, ref.date || T, ref.strong ? 'test' : 'reference', { eff: ref.date ? effAround(ref.date) : null, q: ref.strong ? 'strong' : 'moderate' }) : lastWatch(null);
    if (ref && ref.strong && ref.value > 0 && ref.date && ref.date > cur.from && Math.abs(ref.value / cur.value - 1) > 0.001) return mk(ref.value, ref.date, 'test', { eff: effAround(ref.date), q: 'strong' });
    /* Selbst geaendert: dieselbe Messung mit anderem Wert, oder ein Wert, den nur der Athlet eintraegt (FTP, CSS). Gilt ab heute. */
    if (src && cur.ref && ref && ref.value > 0 && Math.abs(src[1] / cur.ref[1] - 1) > 0.002 && (src[0] === cur.ref[0] || ref.manual)) return mk(ref.value, T, ref.strong ? 'test' : 'reference', { q: ref.strong ? 'strong' : 'moderate', seq: (cur.seq || 0) + 1 });
    var fresh = (cur.why === 'test' || cur.why === 'reference') && day(T) - day(cur.from) < 42;
    if (!fresh) { var w = lastWatch(cur); if (w) return w; }
    if (day(T) - day(cur.made && cur.made > cur.from ? cur.made : cur.from) < GAP_DAYS) return null;
    if (cur.eff == null) {   /* Bezugspunkt fehlt: erst festhalten, ab dann vergleichen. Der Wert bleibt. */
      var t0 = trend(obs, { today: T }); return t0.now && obs.filter(function (o) { return o.q === 'high' && day(T) - day(o.date) < 28; }).length >= MIN_N ? mk(cur.value, T, 'anchor', { eff: t0.now, q: 'moderate', seq: (cur.seq || 0) + 1 }) : null;
    }
    /* v8-478: jede weitere Anpassung braucht eigene Belege. Laeufe, die schon in die letzte Anpassung eingingen, zaehlen nicht noch einmal. */
    var t = trend(obs, { today: T, eff: cur.eff, since: cur.why === 'test' || cur.why === 'reference' ? cur.from : cur.made }); if (!t.confident || (t.status !== 'improved' && t.status !== 'declined')) return null;
    var step = Math.max(-MAX_STEP, Math.min(MAX_STEP, t.change * DAMP));
    return mk(low ? cur.value / (1 + step) : cur.value * (1 + step), T, t.status, { eff: r3(cur.eff * (1 + step / DAMP)), q: 'moderate', change: r3(step), n: t.n, seq: (cur.seq || 0) + 1 });

    /* Uhr: erst wenn zwei Messungen im Abstand von mindestens sieben Tagen zusammenpassen. */
    function lastWatch(c) {
      var l = (i.watch || []).filter(function (x) { return x && x.value > 0 && x.date && x.date <= T && day(T) - day(x.date) <= 60; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : tie(a, b); }), z = l[l.length - 1]; if (!z) return null;
      var ok = l.some(function (x) { return day(z.date) - day(x.date) >= 7 && Math.abs(x.value / z.value - 1) <= 0.02; }); if (!ok) return null;
      if (!c) return mk(z.value, z.date, 'watch', { q: 'moderate', eff: effAround(z.date) });
      var ch = z.value / c.value - 1; if (z.date <= c.from || Math.abs(ch) < MIN_CHANGE || Math.abs(ch) > 0.15 || day(T) - day(c.made || c.from) < GAP_DAYS) return null;
      return mk(c.value * (1 + Math.max(-MAX_STEP, Math.min(MAX_STEP, ch))), z.date > c.from ? z.date : T, 'watch', { q: 'moderate', eff: effAround(z.date), seq: (c.seq || 0) + 1 });
    }
  }

  /* Eigener Abfall ueber die Distanz: zwei echte Leistungen (kurz 3–12 km, lang ab 15 km) hoechstens 120 Tage auseinander. */
  function fade(refs) {
    var l = (refs || []).filter(function (r) { return r && r.date && (r.source === 'race' || r.source === 'test') && r.durationMin > 0; }), best = null;
    l.forEach(function (a) { l.forEach(function (b) {
      if (!(a.distanceKm >= 3 && a.distanceKm <= 12 && b.distanceKm >= 15) || Math.abs(day(a.date) - day(b.date)) > 120) return;
      var e = Math.log(b.durationMin / a.durationMin) / Math.log(b.distanceKm / a.distanceKm); if (e < 1 || e > 1.35) return;
      if (!best || b.date > best.date || (b.date === best.date && a.distanceKm > best.short)) best = { e: Math.round(e * 1000) / 1000, date: b.date, short: a.distanceKm, long: b.distanceKm, longMin: b.durationMin };
    }); }); return best;
  }
  /* Zeit in Minuten. ready 0–1: wie viel der ueblichen Vorbereitung fuer die Distanz da ist.
     own = { e, ready } eigener Exponent (fade) und Vorbereitung damals: gleich gut vorbereitet ⇒ gleicher Abfall, besser ⇒ weniger. */
  function raceTime(pace, km, ready, own) {
    if (!(pace > 0) || !(km > 0)) return null; var D = 3600 / pace, q = 1 - Math.max(0, Math.min(1, ready == null ? 1 : ready)), add = ENDURANCE * q;
    if (own && own.e > RIEGEL) add = Math.max(add, Math.min(0.22, own.e - RIEGEL) * Math.min(1, q / (1 - Math.min(0.9, own.ready == null ? 0.33 : own.ready))));
    var e = RIEGEL + (km > D ? add : 0);
    return 60 * Math.pow(km / D, e);
  }
  /* v8-485 · Streuung des EINZELNEN Rennens (Anteil, halbe Spanne fuer 8 von 10 Ergebnissen). Hopkins & Hewson 2001: dieselben Laeufer schwanken von
     Rennen zu Rennen um 1,2–1,9 % (Strassen- und Querfeldeinlauf) bzw. 2,6–4,2 % (Halbmarathon, Marathon), und das im SCHNELLSTEN Viertel; langsamere staerker.
     Ausgangsrennen und Zielrennen schwanken beide: 1,28 × Wurzel 2 × 1,9 % = 3,4 % bzw. × 2,7 % = 4,9 %. Vorher hiess die Spanne ±2 % und traf in der
     Langzeitpruefung nur 6 von 21 Ergebnissen. */
  function raceSpread(km) { return km > 12 ? 0.049 : 0.034; }
  function ready(peakKm, needKm, longKm, needLong) { var f = function (a, b) { return b > 0 ? Math.max(0, Math.min(1, (a || 0) / b)) : 1; }; return Math.min(f(peakKm, needKm), f(longKm, needLong)); }

  /* p: { pace, level, weeks:[{km,phase}], adherence 0–1, response 0–1.3, blocked, declined, bandPct } → je Woche { lo, mid, hi } (Pace; lo = guenstig) */
  function project(p) {
    if (!(p && p.pace > 0)) return null;
    var rate = BLOCK_RATE[p.level] || BLOCK_RATE.intermediate, adh = p.adherence == null ? 0.5 : Math.max(0, Math.min(1, p.adherence)), resp = p.response == null ? 1 : Math.max(0, Math.min(1.3, p.response));
    var a = 0, b = 0, c = 0, base = (p.bandPct || 5) / 100;
    return (p.weeks || []).map(function (w, n) {
      var dose = w.phase === 'taper' || w.phase === 'recovery' ? 0 : Math.min(1, (w.km || 0) / 25) * (w.phase === 'deload' ? 0.5 : 1);
      if (n > 0 && !(p.blocked && n <= 4)) { a += rate[1] / 1200 * dose * Math.max(adh, 0.8) * Math.max(resp, 0.8); b += rate[0] / 1200 * dose * adh * resp; }
      if (n > 0 && (p.declined || p.blocked) && n <= 8) c += 0.0025;
      var u = base * 0.5 + 0.002 * n;   /* die Unsicherheit waechst mit dem Abstand */
      return { n: n, lo: p.pace / (1 + a + u), mid: p.pace / (1 + b), hi: p.pace * (1 + c + u) };
    });
  }

  /* log:{ key:{ sport, made, due, from, lo, mid, hi } } · measured(due) = gemessener Stand am Stichtag oder null
     response: eigener Zuwachs im Verhaeltnis zum erwarteten, mit 2 % Vorwissen gedaempft und erst ab drei getrennten Zeitraeumen. */
  function check(log, sport, today, measured) {
    var l = Object.keys(log || {}).map(function (k) { return log[k]; }).filter(function (f) { return f && f.sport === sport && f.due <= today; }).sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : tie(a, b); }), n = 0, inside = 0, last = null, prev = null, ga = 0, ge = 0, m = 0;
    l.forEach(function (f) {
      var v = measured(f.due); if (!(v > 0)) return; n++;
      var ok = v >= f.lo - 0.05 && v <= f.hi + 0.05; if (ok) inside++;
      last = { due: f.due, ok: ok, dir: ok ? 'inside' : v < f.lo ? 'better' : 'worse', value: Math.round(v * 10) / 10, mid: f.mid };
      if (f.from > 0 && f.mid > 0 && (prev == null || day(f.due) - prev >= 28)) { prev = day(f.due); m++; ga += f.from / v - 1; ge += f.from / f.mid - 1; }
    });
    return { done: n, inside: inside, response: m >= 3 && ge > 0 ? Math.round(Math.max(0, Math.min(1.3, (ga + 0.02) / (ge + 0.02))) * 100) / 100 : null, last: last };
  }

  var api = { VERSION: VERSION, BLOCK_RATE: BLOCK_RATE, MIN_N: MIN_N, GAP_DAYS: GAP_DAYS, refHr: refHr, efficiency: efficiency, trend: trend, at: at, sorted: sorted, advance: advance, raceTime: raceTime, raceSpread: raceSpread, fade: fade, ready: ready, project: project, check: check, _iso: iso };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.athleteModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
