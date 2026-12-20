/* ============================================================
   ORVIA · engine/performance-blend (v8-487) — Modell E: ALLE Rennen und Tests gemeinsam, SCHATTENBETRIEB
   Anlass: B waehlt EINE Referenz und rechnet sie nach Riegel um. Damit ist B rechnerisch fast dasselbe wie die einfache Hochrechnung D und kann sie kaum
   schlagen; die uebrigen Ergebnisse bleiben ungenutzt. E gewichtet jedes Ergebnis nach seiner Unsicherheit (1/Varianz):

     Varianz = Rennschwankung² + Formaenderung² × Monate + (Exponent-Unsicherheit × |ln(Zielstrecke/Strecke)|)²
     Mittelwert der ln-Zeiten, umgerechnet mit Riegel 1,06; Umfangsaufschlag wie B (athlete-model.raceTime)

   Rennschwankung   1,9 % bis 12 km, 3 % darueber         Hopkins & Hewson 2001 (schnellstes Viertel 1,2–1,9 bzw. 2,6–4,2 %)
   Formaenderung    1,7 % je Wurzel-Monat                 aus den Produktspannen 2–5 % je 12 Wochen (goal-feasibility); HEURISTIK
   Exponent         0,03                                  HEURISTIK; Riegel-Exponenten einzelner Laeufer streuen etwa von 1,01 bis 1,15
   Nur Rennen und Tests. Hartes Training ist eine Untergrenze und wird nicht gemittelt. Unter zwei Ergebnissen: null (dann gibt es nichts zu mischen).
   mode 'best' (Modell G): nur das EINE Ergebnis mit der kleinsten Unsicherheit fuer diese Strecke, statt wie B das, dessen Dauer 60 min am naechsten liegt.
   refs[].form: Formfaktor seit dem Ergebnis (Tempo bei gleichem Puls damals/heute), kleiner als 1 = schneller geworden (Modell H).
   Aendert keine Zone, keinen Plan und keine Anzeige. PUR.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'performance-blend@1', P = { shortCv: 0.019, longCv: 0.03, drift: 0.017, exp: 0.03, riegel: 1.06, maxDays: 540 };
  function cv(km, p) { return km > 12 ? p.longCv : p.shortCv; }
  /* i: { refs:[{ km, min, date }], day, km, ready (0–1), raceTime:fn(pace, km, ready) , p? } → { mid, lo, hi, n, sd } | null  (80-%-Bereich) */
  function predict(i) {
    var p = Object.assign({}, P, i.p || {}), T = Date.parse(i.day + 'T12:00:00Z') / 864e5, l = (i.refs || []).map(function (r) { return { km: +r.km, min: +r.min * (r.form > 0 ? r.form : 1), age: T - Date.parse(r.date + 'T12:00:00Z') / 864e5 }; }).filter(function (r) { return r.km > 0 && r.min > 0 && r.age >= 0 && r.age <= p.maxDays; }); if (!l.length || (i.mode !== 'best' && l.length < 2)) return null;
    l.forEach(function (r) { var q = Math.abs(Math.log(i.km / r.km)); r.v = Math.pow(cv(r.km, p), 2) + p.drift * p.drift * r.age / 30 + Math.pow(p.exp * q, 2); }); if (i.mode === 'best') l = [l.reduce(function (a, b) { return b.v < a.v ? b : a; })];
    var w = 0, s = 0; l.forEach(function (r) { var v = r.v; w += 1 / v; s += (Math.log(r.min) + p.riegel * Math.log(i.km / r.km)) / v; });
    var ln = s / w, t = Math.exp(ln), f = i.surcharge > 0 ? i.surcharge : 1, sd = Math.sqrt(1 / w + Math.pow(cv(i.km, p), 2)); return { mid: t * f, lo: t * f * Math.exp(-1.2816 * sd), hi: t * f * Math.exp(1.2816 * sd), n: l.length, sd: sd };
  }
  var api = { VERSION: VERSION, P: P, predict: predict }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.performanceBlend = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
