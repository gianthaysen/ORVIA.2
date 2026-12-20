/* ============================================================
   ORVIA · engine/return-model (v8-487) — Wiedereinstieg ins Laufen nach einer Unterbrechung, SCHATTENBETRIEB
   Alternative zur festen Regel „nach zwei leeren Wochen hoechstens 6 km“. Die 6 km sind dort der WOCHENumfang, nicht ein einzelner Lauf.
   Solange Gian nichts anderes entscheidet, gilt im Plan nur die alte Regel; dieses Modul rechnet daneben.

   1 GRUND     Was war los? Fehlende Daten sind KEINE Pause: laeuft die Uhr-Uebertragung nicht, wird gefragt statt gekuerzt.
   2 NIVEAU    Wochenumfang vor der Unterbrechung: kleinerer Wert aus „Mittel der besten drei der letzten vier“ und „Mittel der dritt- und
               viertstaerksten der letzten 16“. Ein Ausreisser traegt damit nichts.
   3 ANTEIL    je nach Dauer, linear dazwischen: 6 Tage 100 %, 14 Tage 70 %, 28 Tage 50 %, 56 Tage 35 %, 84 Tage 20 %      [HEURISTIK, kein Beleg fuer die Zahlen]
               unregelmaessig vorher (weniger als 8 von 12 Wochen gelaufen) −10 Prozentpunkte                              [HEURISTIK]
               Krankheit: ein Viertel weniger, dazu kein harter Lauf in den ersten zwei Wochen                              [HEURISTIK]
               Rad/Schwimmen mindestens 70 % der gewohnten Ausdauerminuten: +10 Punkte, nie mehr                            [HEURISTIK]
   4 EINZELLAUF hoechstens der laengste Lauf der letzten 30 Tage × Anteil; liegt keiner vor, hoechstens ein Drittel der Woche
   5 RUECKWEG  linear zum alten Niveau in so vielen Wochen, wie die Pause dauerte (mindestens zwei, nach Krankheit doppelt so lang), nur nach guter Reaktion
   Beschwerden: keine Kilometerzahl. Es gilt die Rueckkehr-Leiter (return-ladder) mit ihren Kriterien.

   BELEGLAGE (PubMed-Kurzfassungen): Mujika 2000 — Ausdauer sinkt schon in unter vier Wochen, bei kuerzer Trainierten langsamer. Feely 2022 — Pausen ab
   sieben Tagen gingen mit 5–8 % langsameren Marathonzeiten einher. White 2003 — 50 % Rad statt Laufen ueber fuenf Wochen hielt die Ausdauer etwa (11 Laeuferinnen).
   Keine davon nennt einen sicheren Einstiegsumfang. PUR: keine Uhr, kein DOM, kein Speicher.
   ============================================================ */
(function (root) {
  var O = root.ORVIA = root.ORVIA || {}, VERSION = 'return-model@1', CURVE = [[6, 1], [14, 0.7], [28, 0.5], [56, 0.35], [84, 0.2]], RULE_KM = 6;
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; }, half = function (v) { return Math.floor(v * 2 + 1e-9) / 2; }, avg = function (l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0; }, desc = function (l) { return l.slice().sort(function (a, b) { return b - a; }); };

  /* gap: { days, deviceDays (Tage der Luecke mit Uhrwerten: Schlaf, Puls …), otherActs (andere Aktivitaeten in der Luecke), syncError, ill, pain, vacation,
            syncWorks: gestern oder heute kamen Uhrwerte an. Garmin liefert beim naechsten Abgleich nach; fehlt der Lauf dann noch, gab es keinen. }
     deviceDays null = es gab auch VOR der Luecke keine Uhrwerte: ihr Fehlen sagt dann nichts. */
  function cause(g) {
    var d = num(g.days) || 0; if (g.pain) return 'pain'; if (g.ill) return 'illness'; if (g.vacation) return 'vacation'; if (g.otherActs > 0) return 'cross_training';
    if (g.syncError || (!g.syncWorks && num(g.deviceDays) != null && d > 0 && g.deviceDays / d < 0.5)) return 'no_data';   /* keine Aktivitaet UND kaum Uhrwerte: wahrscheinlich fehlt die Uebertragung */
    return num(g.deviceDays) == null ? 'unknown' : 'break';   /* Uhrwerte kommen an, Laeufe nicht: wirkliche Pause */
  }
  function share(days) { if (days <= CURVE[0][0]) return 1; for (var i = 1; i < CURVE.length; i++) if (days <= CURVE[i][0]) { var a = CURVE[i - 1], b = CURVE[i]; return a[1] + (b[1] - a[1]) * (days - a[0]) / (b[0] - a[0]); } return CURVE[CURVE.length - 1][1]; }
  /* i: { before:[Wochenkilometer VOR der Luecke, juengste zuerst], longest30, runsPerWeek, gap, enduranceMinBefore, enduranceMinGap, lastReaction:'ok'|'bad'|null }
     → { action:'continue'|'resume'|'ladder'|'ask'|'start', weekKm, longKm, runs, path:[km …], hardFromWeek, level, cause, why:[…], rule:{ weekKm }, sure:'mittel'|'niedrig' } */
  function decide(i) {
    var g = i.gap || {}, B = (i.before || []).map(function (v) { return num(v) || 0; }), d = num(g.days) || 0, c = cause(g), w = [], out = { version: VERSION, shadow: true, cause: c, gapDays: d, weekKm: null, longKm: null, runs: null, path: null, hardFromWeek: null, level: null, why: w, rule: null, sure: 'niedrig' };
    var m8 = Math.max.apply(null, B.slice(0, 8).concat(0)); out.rule = { weekKm: d >= 14 ? Math.min(RULE_KM, m8) : null };
    var lv4 = avg(desc(B.slice(0, 4)).slice(0, 3)), s16 = desc(B.slice(0, 16)), lv16 = s16.length >= 8 ? (s16[2] + s16[3]) / 2 : lv4, L = Math.min(lv4, lv16), ran = B.slice(0, 12).filter(function (v) { return v > 0; }).length; out.level = half(L);
    if (c === 'no_data') { out.action = 'ask'; w.push('no_data'); return out; }
    if (c === 'pain') { out.action = 'ladder'; w.push('pain'); return out; }
    if (!(L >= 1)) { out.action = 'start'; w.push('no_history'); return out; }
    if (d <= 6) { out.action = 'continue'; out.weekKm = half(L); out.path = [out.weekKm]; w.push('short'); return out; }
    var f = share(d); w.push('gap'); if (B.length >= 12 && ran < 8) { f -= 0.1; w.push('irregular'); } if (c === 'cross_training' && i.enduranceMinBefore > 0 && i.enduranceMinGap >= i.enduranceMinBefore * 0.7) { f += 0.1; w.push('cross'); } if (c === 'illness') { f *= 0.75; w.push('ill'); }
    f = Math.max(0.15, Math.min(1, f)); if (i.lastReaction === 'bad') { f = Math.min(f, 0.5); w.push('reaction'); }
    var km = Math.max(Math.min(2, half(L)), half(L * f)), n = Math.max(2, Math.ceil(d / 7)) * (c === 'illness' ? 2 : 1), lg = num(i.longest30) > 0 ? i.longest30 * f : km / 3;
    out.action = 'resume'; out.weekKm = km; var rp = Math.max(1, num(i.runsPerWeek) || 3), l0 = Math.max(Math.min(2, km), half(Math.min(lg, km * 0.5)));
    /* Zahl der Laeufe so, dass kein Lauf laenger wird als erlaubt; reicht die gewohnte Zahl nicht, sinkt die Woche, nicht die Vorsicht */
    out.runs = Math.min(rp, Math.max(1, Math.ceil(km / l0 - 1e-9))); out.longKm = l0; if (out.runs * l0 < km) { km = half(out.runs * l0); out.weekKm = km; w.push('run_cap'); }
    out.path = []; for (var k = 0; k <= n; k++) out.path.push(half(km + (Math.max(L, km) - km) * k / n)); out.hardFromWeek = c === 'illness' || d >= 28 ? 3 : 2; out.sure = c === 'unknown' ? 'niedrig' : 'mittel'; if (c === 'unknown') w.push('unknown');
    return out;
  }
  var api = { VERSION: VERSION, CURVE: CURVE, RULE_KM: RULE_KM, cause: cause, share: share, decide: decide }; if (typeof module !== 'undefined' && module.exports) module.exports = api; O.returnModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
