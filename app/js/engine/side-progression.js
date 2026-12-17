/* ============================================================
   ORVIA · engine/side-progression (v8-476) — Umfang von Schwimmen und Rad neben dem Laufen

   BEFUND (Gian, 17.12.2026): „Schwimmen ist immer 900 Meter" — Nebensportarten trugen bis in den Sommer feste Texte.

   target({ sport, base, last, n, phases:[Phase je Woche 0..n], runFirst }) → Menge (m bzw. min) | null
     base   Menge aus dem Plan
     last   Mittel je Einheit der juengsten ABGESCHLOSSENEN Woche mit dieser Sportart (hoechstens drei Wochen alt), sonst null
     Aufbau 5 % auf das, was wirklich gemacht wurde. Nichts gemacht ⇒ keine Steigerung. Weniger gemacht ⇒ von dort weiter.
     Jede vierte Woche 80 %, im Taper 70 %, nach einem Wettkampf 60 %.
     runFirst: hat das Laufziel Vorrang, waechst das Rad nur jede zweite Woche — nicht alle Sportarten gleichzeitig.
   Weil nur abgeschlossene Wochen zaehlen, aendert ein wiederholter Abgleich derselben Aktivitaet nichts.
   Alle Zahlen sind PRODUKTREGELN, keine Messgroessen. REIN: kein DOM, keine Uhr, kein Speicher.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var STEP = 1.05, CAP = { swimming: 2500, cycling: 120 }, ROUND = { swimming: 50, cycling: 5 };
  function target(i) {
    var s = i && i.sport, b = i && +i.base; if (!CAP[s] || !(b > 0)) return null;
    var cap = Math.max(b, CAP[s]), v = b, ph = i.phases || [], n = Math.max(0, i.n || 0);
    if (i.last > 0) v = Math.max(b * 0.6, Math.min(cap, i.last * STEP));
    cap = Math.min(cap, Math.max(b, v * 1.5));   /* Vorschau: hoechstens die Haelfte mehr als heute, alles Weitere muss erst stattfinden */
    for (var k = 1; k <= n; k++) {
      if (ph[k] === 'taper' || ph[k] === 'recovery' || k % 4 === 3) continue;
      if (s === 'cycling' && i.runFirst && k % 2) continue;
      v = Math.min(cap, v * STEP);
    }
    var f = ph[n] === 'taper' ? 0.7 : ph[n] === 'recovery' ? 0.6 : n % 4 === 3 ? 0.8 : 1, r = ROUND[s];
    return Math.max(r, Math.round(v * f / r) * r);
  }
  var api = { VERSION: 'side-progression@1', target: target };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.sideProgression = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
