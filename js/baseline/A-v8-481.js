/* ERZEUGT von app/tools/gen-frozen.mjs — NICHT BEARBEITEN. Eingefrorene Rechenmodule v8-481. Nur Vergleich, nie Trainingsentscheidung. */
(function (root) {
  var make = function (ORVIA, DB, window, document, localStorage, PROFILE, module) {
    var globalThis = { ORVIA: ORVIA };
/* ==== app/js/engine/evidence.js ==== */
/* ============================================================
   ORVIA · evidence — Herkunftsvertrag der Engine (Bauplan Stufe 0b)

   WOFÜR: Ohne einen gemeinsamen Vertrag erfindet jedes Modul seine eigene
   Sicherheitsangabe. Dann steht auf EINEM Bildschirm „stark", „gemessen" und
   „hoch" nebeneinander und bedeutet dreimal etwas anderes. Ab hier trägt jeder
   entscheidungsrelevante Wert dieselbe Hülle: Wert + woher + wann + wie sicher.

   ZWEI GETRENNTE ACHSEN — das ist die zentrale Entwurfsentscheidung:

     evidence   unknown < weak < moderate < strong     (wie belastbar?)
     freshness  unknown | fresh | current | stale      (wie alt?)

   Ein starker Beleg von vor einem Jahr bleibt ein STARKER Beleg — nur ein
   alter. Beides in eine Zahl zu falten vernichtet Information: „mittel" könnte
   dann eine frische Selbstauskunft oder ein alter Wettkampf sein, und die
   beiden verlangen völlig verschiedene Reaktionen (einmal messen lassen,
   einmal nachtesten). Deshalb senkt Alterung `evidence` NIE automatisch.
   Wer trotzdem einen einzelnen Entscheidungswert braucht, ruft effective() —
   das Ergebnis ist ausdrücklich als abgeleitet gekennzeichnet und überschreibt
   die Rohachsen nicht.

   DRITTE FRAGE, DIE KEINE DER BEIDEN ACHSEN BEANTWORTET: „Darf dieser Wert den
   aktuellen Plan steuern?" Das ist nicht dasselbe wie „hat einen Beleg". Ein
   Wettkampf von vor zwanzig Jahren bleibt ein starker Beleg — als historische
   Aussage; als Grundlage heutiger Intensitaetszonen ist er unbrauchbar.
   usability() beantwortet genau das und nichts anderes.

   VIER STUFEN, ORDINAL — KEINE PROZENTZAHL: Es gibt keine Rechnung, die aus
   „10-km-Wettkampf vor 18 Tagen" seriös „78 %" macht. Eine Prozentzahl
   behauptet eine Genauigkeit, die die Herleitung nicht hat. Vier Stufen sind
   das, was sich verteidigen lässt.

   ALTER IST RELATIV, NICHT ABSOLUT: Ein Wettkampfergebnis altert anders als
   eine Schmerzangabe. Deshalb bringt jede Quelle ihr eigenes `staleAfter` mit,
   und `freshness` misst das Alter GEGEN diese Grenze. Genau deshalb reichen
   drei Zustände: die quellenspezifische Kenntnis steckt in der Schwelle, nicht
   im Etikett. Die Feinheit „wie weit darüber" bleibt als Zahl `ageRatio`
   erhalten — dort, wo sie gebraucht wird (Prognoseband), rechnet man mit ihr
   und nicht mit einem Etikett.

   MIGRATION STATT PARALLELBETRIEB: performance-zones sprach bisher
   measured/derived/estimated/none. Zwei Taxonomien nebeneinander sind ein
   garantierter Widerspruch. fromLegacy() bildet ab, toLegacy() existiert NUR,
   damit der Test die Verlustfreiheit in beide Richtungen prüfen kann — im
   Produktivcode wird das alte Vokabular entfernt, nicht ergänzt.

   ABGRENZUNG zu js/metrics/source-contract.js: Das ist die Messwertschicht
   (Gewicht, HFmax, Geräteabgleich) mit eigenem, gewachsenem Vokabular. Sie
   wird hier NICHT umgeschrieben — das wäre Aufwand ohne Nutzen und ein
   Regressionsrisiko in einem Bereich, der nichts plant. Sie betritt die Engine
   ausschließlich über fromSourceContract(). Eine Brücke, keine zweite Sprache.

   Kein DOM, keine Uhr, kein Zufall, kein Storage. `today` kommt herein.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;

  var VERSION = 'evidence@2';

  /* Ordinal — die Reihenfolge IST der Vertrag. */
  var LEVELS = ['unknown', 'weak', 'moderate', 'strong'];
  var FRESHNESS = ['unknown', 'fresh', 'current', 'stale'];

  /* Welche Quelle wie belastbar ist. Bewusst konservativ: Im Zweifel die
     niedrigere Stufe — eine zu hoch angesetzte Evidenz führt dazu, dass die
     Engine handelt, wo sie hätte fragen sollen. */
  var SOURCE_EVIDENCE = {
    race_result: 'strong',     // Wettkampf unter Wettkampfbedingungen
    test: 'strong',            // Protokoll absichtlich ausgefahren
    medical: 'strong',         // ärztlich dokumentiert (Constraints)
    device: 'moderate',        // Gerätemessung ohne Protokollkontrolle
    workout_derived: 'moderate', // harte Einheit — systematisch unter Wettkampfform
    checkin_trend: 'moderate', // wiederholte Check-ins mit erkennbarem Verlauf
    self_report: 'weak',       // Selbstauskunft, Zielzeit, Schätzung
    user_checkin: 'weak',      // einzelne Selbstauskunft
    default: 'unknown'         // Vorbelegung ist KEIN Beleg
  };

  /* Nach wie vielen Tagen ein Wert seine Aussagekraft verliert. Die Spreizung
     ist der eigentliche Inhalt: Eine Schmerzangabe von gestern sagt etwas, eine
     von vor drei Monaten nicht mehr; bei einem Wettkampfergebnis ist es
     umgekehrt. [A] — Erfahrungswerte, keine Messgrößen. */
  var STALE_AFTER = {
    race_result: 180,
    test: 120,
    medical: 180,
    device: 30,
    workout_derived: 60,
    checkin_trend: 21,
    self_report: 90,
    user_checkin: 14,
    default: 30
  };

  /* Klartext für die Oberfläche — eine Quelle für die Benennung, damit nicht
     drei Bildschirme drei Wörter für dasselbe zeigen. */
  var LEVEL_LABEL = { unknown: 'unbekannt', weak: 'schwach', moderate: 'mittel', strong: 'stark' };
  var FRESH_LABEL = { unknown: 'ohne Datum', fresh: 'frisch', current: 'aktuell', stale: 'veraltet' };
  var SOURCE_LABEL = {
    race_result: 'Wettkampf', test: 'Test', medical: 'ärztlich dokumentiert',
    device: 'Gerät', workout_derived: 'harte Einheit', checkin_trend: 'Verlauf aus Check-ins',
    self_report: 'Selbstauskunft', user_checkin: 'Check-in', default: 'Vorbelegung'
  };

  /* Kurzform auf den Plankarten. Identisch zur bisherigen Auszeichnung, damit
     die Oberfläche eine Skala behält und nicht zwei. */
  var MARKER = { strong: '', moderate: '≈', weak: '~', unknown: '—' };

  function rank(level) { var i = LEVELS.indexOf(level); return i < 0 ? 0 : i; }
  function isLevel(x) { return LEVELS.indexOf(x) >= 0; }

  /* Ein abgeleiteter Wert kann nie stärker sein als seine schwächste Eingabe.
     Das ist der Grund, warum es diese Funktion gibt: Ohne sie rechnet irgendwann
     jemand aus einer starken und einer schwachen Größe ein starkes Ergebnis. */
  function weakest(levels) {
    var arr = Array.isArray(levels) ? levels : [];
    if (!arr.length) return 'unknown';
    var lo = 'strong', i;
    for (i = 0; i < arr.length; i++) {
      var l = isLevel(arr[i]) ? arr[i] : 'unknown';
      if (rank(l) < rank(lo)) lo = l;
    }
    return lo;
  }

  function _days(fromIso, toIso) {
    try {
      var a = Date.parse(String(fromIso).slice(0, 10) + 'T12:00:00Z');
      var b = Date.parse(String(toIso).slice(0, 10) + 'T12:00:00Z');
      if (isNaN(a) || isNaN(b)) return null;
      return Math.round((b - a) / 86400000);
    } catch (e) { return null; }
  }

  /* Alter GEGEN die quellenspezifische Grenze.
       ≤ 50 % der Grenze  → fresh
       ≤ 100 %            → current
       darüber            → stale
     Ohne Datum: unknown — NICHT „frisch". Ein fehlendes Datum ist keine
     Bestätigung von Aktualität (Bauplan-Regel 3). */
  function freshnessOf(measuredAt, today, staleAfter) {
    var lim = (typeof staleAfter === 'number' && staleAfter > 0) ? staleAfter : STALE_AFTER.default;
    if (!measuredAt || !today) return { freshness: 'unknown', ageDays: null, ageRatio: null, staleAfter: lim };
    var d = _days(measuredAt, today);
    if (d == null) return { freshness: 'unknown', ageDays: null, ageRatio: null, staleAfter: lim };
    /* Ein Datum in der Zukunft ist ein Datenfehler, kein besonders frischer
       Wert — es wird auf 0 geklemmt und nicht belohnt. */
    if (d < 0) d = 0;
    var ratio = d / lim;
    return {
      freshness: ratio <= 0.5 ? 'fresh' : ratio <= 1 ? 'current' : 'stale',
      ageDays: d, ageRatio: Math.round(ratio * 100) / 100, staleAfter: lim
    };
  }

  /* ---- Die Hülle ----
     Liefert IMMER ein vollständiges Objekt. Eine unbekannte Quelle ergibt
     evidence 'unknown' — sie wird nicht geraten (Bauplan-Regel 2). */
  function make(opts) {
    var o = opts || {};
    var src = o.source || 'default';
    var known = Object.prototype.hasOwnProperty.call(SOURCE_EVIDENCE, src);
    var lim = (typeof o.staleAfter === 'number' && o.staleAfter > 0)
      ? o.staleAfter : (known ? STALE_AFTER[src] : STALE_AFTER.default);
    var f = freshnessOf(o.measuredAt, o.today, lim);

    /* Eine ausdrücklich übergebene Stufe darf die Quellentabelle überschreiben
       (z. B. ein Test, der abgebrochen wurde), aber nur mit einem gültigen Wert.
       Ein Tippfehler soll nicht still zu 'strong' werden. */
    var ev = isLevel(o.evidence) ? o.evidence : (known ? SOURCE_EVIDENCE[src] : 'unknown');

    return {
      value: o.value === undefined ? null : o.value,
      source: src,
      sourceId: o.sourceId || null,
      measuredAt: o.measuredAt || null,
      method: o.method || null,
      evidence: ev,
      staleAfter: lim,
      freshness: f.freshness,
      ageDays: f.ageDays,
      ageRatio: f.ageRatio
    };
  }

  /* ---- Abgeleitete Gesamtsicht ----
     NUR für Konsumenten, die genau einen Entscheidungswert brauchen. Sie
     überschreibt nichts; `evidence` und `freshness` bleiben unberührt.
     Regel: veraltet zieht um eine Stufe herunter, fehlendes Datum ebenfalls —
     aber nie unter 'weak', solange überhaupt ein Beleg existiert. Ein alter
     Wettkampf ist schwächer als ein frischer, aber immer noch besser als eine
     Vermutung. */
  function effective(hull) {
    var h = hull || {};
    var base = isLevel(h.evidence) ? h.evidence : 'unknown';
    if (base === 'unknown') return { level: 'unknown', derivedFrom: 'no_evidence' };
    if (h.freshness === 'stale' || h.freshness === 'unknown') {
      var lowered = LEVELS[Math.max(1, rank(base) - 1)];
      return { level: lowered, derivedFrom: h.freshness === 'stale' ? 'aged_out' : 'no_date' };
    }
    return { level: base, derivedFrom: 'current' };
  }

  /* ---- Verwendbarkeit ----
     „Hat einen Beleg" und „darf den aktuellen Plan steuern" sind NICHT dasselbe.
     Ein Wettkampf von vor zwanzig Jahren ist unverändert ein starker Beleg —
     als historische Aussage. Als Grundlage heutiger Intensitätszonen ist er
     unbrauchbar. effective() kann diese Frage nicht beantworten, weil es nur
     eine Stufe herabsetzt und bei 'weak' aufhört; ohne eine eigene Achse bliebe
     jeder beliebig alte Wert planungswirksam.

       decision_eligible  darf Zonen, Progression und Vorgaben steuern
       informational      wird angezeigt und eingeordnet, steuert aber nichts
       retest_required    war einmal planungsfähig und ist es nicht mehr —
                          hier lohnt sich ein neuer Test, weil eine gute Quelle
                          existiert und nur veraltet ist

     Die Schwelle ist ein Vielfaches der quellenspezifischen Haltbarkeit, nicht
     eine feste Tageszahl: Eine Schmerzangabe ist nach Wochen unbrauchbar, ein
     Wettkampfergebnis erst nach Jahren. */
  var USABILITY_LIMIT = 3;      // ab dem Dreifachen der Haltbarkeit: nicht mehr steuernd [A]

  function usability(hull) {
    var h = hull || {};
    var ev = isLevel(h.evidence) ? h.evidence : 'unknown';
    if (ev === 'unknown') return { usability: 'informational', reason: 'no_evidence' };
    /* Ohne Datum lässt sich Verderb nicht ausschließen. Fail-closed: anzeigen ja,
       steuern nein. */
    if (h.ageRatio == null) return { usability: 'informational', reason: 'no_date' };
    if (h.ageRatio <= 1) return { usability: 'decision_eligible', reason: 'current' };
    if (h.ageRatio <= USABILITY_LIMIT) return { usability: 'decision_eligible', reason: 'aging_within_tolerance' };
    /* Über der Grenze: Eine starke Quelle rechtfertigt einen Nachtest, eine
       schwache nicht — dort wäre „teste nach" ein leerer Rat. */
    return { usability: rank(ev) >= rank('moderate') ? 'retest_required' : 'informational',
      reason: 'aged_out', ageRatio: h.ageRatio };
  }

  /* Breite eines Prognosebands. Rechnet mit ageRatio statt mit einem Etikett:
     Ein Wert 10 % über der Grenze ist nicht dasselbe wie einer, der dreimal so
     alt ist wie erlaubt. Ohne Beleg gibt es KEIN Band, sondern null — eine
     Prognose ohne Grundlage wäre eine erfundene Zahl. */
  function bandFor(hull) {
    var h = hull || {};
    var base = h.evidence === 'strong' ? .03 : h.evidence === 'moderate' ? .05 : h.evidence === 'weak' ? .08 : null;
    if (base == null) return null;
    var extra = 0;
    if (h.ageRatio == null) extra = .02;                     // Datum fehlt
    else if (h.ageRatio > 1) extra = Math.min(.06, (h.ageRatio - 1) * .04);
    return Math.round((base + extra) * 1000) / 1000;
  }

  /* ---- Migration ----
     measured→strong · derived→moderate · estimated→weak · none→unknown.
     Bijektiv über diese vier Werte; toLegacy() existiert nur für den
     Verlustfreiheits-Test, nicht für den Produktivpfad. */
  var LEGACY_IN = { measured: 'strong', derived: 'moderate', estimated: 'weak', none: 'unknown' };
  var LEGACY_OUT = { strong: 'measured', moderate: 'derived', weak: 'estimated', unknown: 'none' };
  function fromLegacy(x) { return Object.prototype.hasOwnProperty.call(LEGACY_IN, x) ? LEGACY_IN[x] : 'unknown'; }
  function toLegacy(x) { return Object.prototype.hasOwnProperty.call(LEGACY_OUT, x) ? LEGACY_OUT[x] : 'none'; }

  /* Brücke aus der Messwertschicht (js/metrics/source-contract.js). Deren
     Vokabular bleibt dort; hier kommt es nur übersetzt an. */
  var METRIC_QUALITY = { measured: 'moderate', reported: 'weak', estimated: 'weak' };
  var METRIC_SOURCE = {
    measured_validated: 'strong', device_sync: 'moderate',
    profile_manual: 'weak', derived_estimate: 'weak'
  };
  function fromSourceContract(x) {
    if (Object.prototype.hasOwnProperty.call(METRIC_SOURCE, x)) return METRIC_SOURCE[x];
    if (Object.prototype.hasOwnProperty.call(METRIC_QUALITY, x)) return METRIC_QUALITY[x];
    return 'unknown';
  }

  function marker(level) {
    return Object.prototype.hasOwnProperty.call(MARKER, level) ? MARKER[level] : MARKER.unknown;
  }

  /* Die verbindliche Anzeigezeile. Eine Funktion, damit nicht drei Bildschirme
     drei Formulierungen erfinden.
       „Beleg: stark · Quelle: Wettkampf · Alter: 18 Tage · Status: aktuell" */
  function describe(hull) {
    var h = hull || {};
    var parts = ['Beleg: ' + (LEVEL_LABEL[h.evidence] || LEVEL_LABEL.unknown)];
    parts.push('Quelle: ' + (SOURCE_LABEL[h.source] || SOURCE_LABEL.default));
    if (h.ageDays != null) parts.push('Alter: ' + h.ageDays + (h.ageDays === 1 ? ' Tag' : ' Tage'));
    parts.push('Status: ' + (FRESH_LABEL[h.freshness] || FRESH_LABEL.unknown));
    return parts.join(' · ');
  }

  var api = {
    VERSION: VERSION,
    LEVELS: LEVELS, FRESHNESS: FRESHNESS,
    SOURCE_EVIDENCE: SOURCE_EVIDENCE, STALE_AFTER: STALE_AFTER,
    LEVEL_LABEL: LEVEL_LABEL, FRESH_LABEL: FRESH_LABEL, SOURCE_LABEL: SOURCE_LABEL,
    MARKER: MARKER,
    USABILITY_LIMIT: USABILITY_LIMIT,
    make: make, freshnessOf: freshnessOf, effective: effective, usability: usability, bandFor: bandFor,
    rank: rank, isLevel: isLevel, weakest: weakest,
    fromLegacy: fromLegacy, toLegacy: toLegacy, fromSourceContract: fromSourceContract,
    marker: marker, describe: describe
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.evidence = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ==== app/js/engine/performance-zones.js ==== */
/* ============================================================
   ORVIA · engine/performance-zones — Ebene 2: was kann dieser Körper abrufen?

   DER ENGPASS, DEN DIESES MODUL SCHLIESST:
   Im Plan stand bei jeder Laufeinheit „—". Nicht weil die Anzeige fehlte, sondern
   weil die Zahl nicht existierte. Ohne Schwellenwert gibt es keine Zielpace, keine
   Zonen, keine Wochenkilometer, keine Zielprognose und keine Tagesziele — all das
   sind Ableitungen aus EINER Größe, die bisher nirgends bestimmt wurde.

   WAS EINE REFERENZLEISTUNG IST: eine Distanz mit einer Zeit, die der Athlet
   wirklich gelaufen ist. Daraus lässt sich über die Riegel-Beziehung auf andere
   Distanzen schließen (`calc.js:riegel`, Exponent 1.06) und daraus wiederum das
   vollständige Zonenmodell ableiten (`calc.js:paceZones`). Beide Rechnungen sind
   im Projekt vorhanden und geprüft — dieses Modul liefert ihnen die EINGABE und
   sagt, wie belastbar sie ist.

   DIE KONFIDENZ IST DER EIGENTLICHE INHALT. Eine Zielpace aus einem echten
   10-km-Wettkampf von letzter Woche ist etwas völlig anderes als eine aus einem
   Trainingslauf von vor acht Monaten — auch wenn beide dieselbe Zahl ergeben.
   Wer diesen Unterschied nicht mitführt, baut aus einer Schätzung eine Vorgabe.
   Deshalb trägt jede abgeleitete Größe hier ihre Herkunft und ihr Alter mit:

     strong     Wettkampf oder ausdrücklicher Test          → volle Aussagekraft
     moderate   harter Trainingslauf (Tempo/Intervall/Long)  → belastbar, aber
                                                               tendenziell zu langsam
     weak       aus Profilangaben (Zielzeit, Selbsteinschätzung) → NUR Startpunkt
     unknown    keine verwertbare Referenz                   → KEINE Zonen

   MIGRATION (2026-08-07, Bauplan Stufe 0b): Dieses Modul sprach bisher
   measured/derived/estimated/none. Ab jetzt gilt ausschliesslich die vierstufige
   Skala aus js/engine/evidence.js — strong/moderate/weak/unknown — damit nicht
   zwei Taxonomien nebeneinander stehen und auf einem Bildschirm „stark" und
   „gemessen" dasselbe meinen, aber verschieden aussehen. Das alte Vokabular ist
   ENTFERNT, nicht ergaenzt.

   ALTER ist ab 0b relativ zur quellenspezifischen Grenze (`staleAfter`), nicht
   in festen Tagesschwellen: Ein Wettkampfergebnis altert anders als eine
   Selbstauskunft. Die Feinheit steckt in `ageRatio`, nicht in einem Etikett.

   `unknown` liefert bewusst kein Ergebnis statt eines vorsichtigen Schätzwerts. Ein
   erfundener Zonenbereich sieht genauso aus wie ein gemessener und wäre damit
   gefährlicher als das ehrliche „—", das er ersetzt.

   ALTERUNG: Leistung ist verderblich. Eine Referenz älter als ein halbes Jahr
   verliert an Aussagekraft, nach einem Jahr gilt sie nur noch als Anhaltspunkt.
   Das wird nicht weggerundet, sondern als `freshness` + `ageRatio` mitgeführt.

   PUR: keine Uhr aus dem System (das Bezugsdatum kommt herein), kein Zufall,
   kein DOM, kein Storage.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  var VERSION = 'performance-zones@5';

  /* Herkunftsvertrag (0b). In Node liegt er nicht auf globalThis, deshalb der
     require-Zweig — ohne ihn wuerde das Modul still auf eigene Schwellen
     zurueckfallen und damit genau den Parallelbetrieb erzeugen, den 0b beendet. */
  var EV = O.evidence || (typeof require === 'function' ? (function () {
    try { return require('./evidence.js'); } catch (e) { return null; } })() : null);

  var HM_KM = 21.0975;
  /* Riegel-Exponent — identisch zu calc.js, damit Plan und Analyse nicht
     auseinanderlaufen. 1.06 ist der etablierte Wert für Laufdistanzen. */
  var RIEGEL = 1.06;

  var CONFIDENCE_ORDER = ['unknown', 'weak', 'moderate', 'strong'];

  /* Wie stark eine Referenz zählt. Ein Wettkampf schlägt jeden Trainingslauf,
     auch einen schnelleren — im Wettkampf wird ausbelastet, im Training nicht. */
  var SOURCE_WEIGHT = { race: 100, test: 90, hard_workout: 60, long_run: 40, self_report: 20 };

  /* Distanzen unter 1,5 km und über 50 km sind für die Riegel-Umrechnung auf
     Halbmarathon zu weit weg — sie werden nicht verworfen, aber abgewertet. */
  function _distanceTrust(km) {
    if (!(km > 0)) return 0;
    if (km < 1.5) return .5;
    if (km > 50) return .6;
    if (km >= 3 && km <= 30) return 1;
    return .85;
  }

  function _daysBetween(aIso, bIso) {
    try {
      var a = Date.parse(String(aIso).slice(0, 10) + 'T12:00:00Z');
      var b = Date.parse(String(bIso).slice(0, 10) + 'T12:00:00Z');
      if (isNaN(a) || isNaN(b)) return null;
      return Math.round((b - a) / 86400000);
    } catch (e) { return null; }
  }
  /* Alterung: 0 Tage = 1.0, halbes Jahr ≈ 0.75, ein Jahr ≈ 0.5, danach fallend. */
  function _freshness(days) {
    if (days == null || days < 0) return .5;
    if (days <= 30) return 1;
    if (days <= 180) return 1 - (days - 30) * (0.25 / 150);
    if (days <= 365) return .75 - (days - 180) * (0.25 / 185);
    return Math.max(.25, .5 - (days - 365) * 0.0005);
  }

  function _riegel(distKm, durMin, targetKm) {
    if (!(distKm > 0) || !(durMin > 0) || !(targetKm > 0)) return null;
    return durMin * Math.pow(targetKm / distKm, RIEGEL);
  }

  /* ---- Referenzen einsammeln ----
     Eingaben (alle optional):
       races:       [{distanceKm, durationMin, date, kind:'race'|'test'}]
       workouts:    [{distanceKm, durationMin, date, type:'interval'|'tempo'|'long'|'easy'}]
       bests:       [{distanceKm, durationMin, date}]   (run-bests / Segmentbestzeiten)
       goalTarget:  {distanceKm, targetMin}             (Zielzeit — NUR weak)
       today:       ISO-Datum als Bezugspunkt (Pflicht für die Alterung) */
  function collectReferences(input) {
    var i = input || {};
    var today = i.today || null;
    var out = [];

    function add(distanceKm, durationMin, date, source) {
      if (!(distanceKm > 0) || !(durationMin > 0)) return;
      var ageDays = (today && date) ? _daysBetween(date, today) : null;
      out.push({
        distanceKm: distanceKm, durationMin: durationMin, date: date || null,
        source: source, ageDays: ageDays,
        weight: (SOURCE_WEIGHT[source] || 10) * _distanceTrust(distanceKm) * _freshness(ageDays)
      });
    }

    (Array.isArray(i.races) ? i.races : []).forEach(function (r) {
      add(r.distanceKm, r.durationMin, r.date, r.kind === 'test' ? 'test' : 'race');
    });
    (Array.isArray(i.bests) ? i.bests : []).forEach(function (b) {
      /* Bestzeiten aus dem Training sind KEINE Wettkämpfe — sie entstehen oft in
         einem Tempolauf und liegen dadurch systematisch über der Wettkampfform. */
      add(b.distanceKm, b.durationMin, b.date, 'hard_workout');
    });
    (Array.isArray(i.workouts) ? i.workouts : []).forEach(function (wk) {
      var t = String(wk.type || '').toLowerCase();
      if (t === 'interval' || t === 'tempo') add(wk.distanceKm, wk.durationMin, wk.date, 'hard_workout');
      else if (t === 'long') add(wk.distanceKm, wk.durationMin, wk.date, 'long_run');
      /* Lockere Dauerläufe sagen über die Leistungsfähigkeit nichts aus und
         werden bewusst NICHT als Referenz verwendet. */
    });
    if (i.goalTarget && i.goalTarget.distanceKm > 0 && i.goalTarget.targetMin > 0) {
      add(i.goalTarget.distanceKm, i.goalTarget.targetMin, null, 'self_report');
    }
    return out.sort(function (a, b) { return b.weight - a.weight; });
  }

  /* Quelle -> Belegstufe. Dieselbe Skala wie evidence.js; die Zuordnung bleibt
     hier, weil die Quellnamen dieses Moduls (race/hard_workout/long_run) seine
     eigenen sind und nicht in den Querschnittsvertrag gehoeren. */
  function _confidenceOf(ref) {
    if (!ref) return 'unknown';
    if (ref.source === 'race' || ref.source === 'test') return 'strong';
    if (ref.source === 'hard_workout' || ref.source === 'long_run') return 'moderate';
    return 'weak';
  }
  /* Wie schnell eine Referenz dieser Herkunft ihre Aussagekraft verliert. */
  function _staleAfterOf(ref) {
    var src = ref && ref.source;
    if (!EV) return 180;
    if (src === 'race' || src === 'test') return EV.STALE_AFTER.race_result;
    if (src === 'hard_workout' || src === 'long_run') return EV.STALE_AFTER.workout_derived;
    return EV.STALE_AFTER.self_report;
  }
  /* Alter relativ zur Grenze — liefert {freshness, ageRatio}. Ohne evidence.js
     ehrlich 'unknown' statt einer nachgebauten Ersatzrechnung. */
  function _ageOf(ref) {
    if (!EV || !ref || ref.ageDays == null) return { freshness: 'unknown', ageRatio: null };
    var lim = _staleAfterOf(ref), ratio = ref.ageDays / lim;
    return { freshness: ratio <= 0.5 ? 'fresh' : ratio <= 1 ? 'current' : 'stale',
      ageRatio: Math.round(ratio * 100) / 100 };
  }

  /* Referenzwahl (v3, 13.09.2026): Unter den vergleichbar belastbaren Referenzen
     (Gewicht >= 80 % der besten) gewinnt NICHT die frischeste, sondern die, deren
     Dauer der 60-Minuten-Belastung am naechsten liegt. Grund: Schwelle und Zonen
     sind ueber das Stundentempo definiert; ein 5-km-Segment (Faktor 2,5 Extrapolation)
     oder ein 2:20-Halbmarathon (Faktor 0,4) verzerren beide. Beispiel Gian: 5 km 23:34,
     10 km 54:30, HM 2:20 innerhalb von fuenf Wochen — die alte Regel nahm den HM
     (7 Tage juenger) und lieferte 6:22/km; der 10er liefert 5:29/km, die Selbst-
     einschaetzung des Athleten (5:20–5:30). Ausserhalb der 80-%-Gruppe bleibt
     die Gewichtsreihenfolge (Wettkampf > Test > harter Lauf, Frische) massgeblich. */
  function _pickReference(refs) {
    if (!refs || !refs.length) return null;
    var top = refs[0].weight || 0, pool = refs.filter(function (r) { return (r.weight || 0) >= top * 0.8 && r.durationMin > 0; });
    /* v8-477: Eine neuere Leistung auf aehnlicher Distanz (±25 %) ersetzt die aeltere, wenn sie schneller ist oder die alte ueber
       120 Tage zurueckliegt. Vorher gewann z. B. ein altes 54:30 ueber 10 km gegen ein neues 51:00, nur weil es naeher an 60 min liegt. */
    var full = function (r) { return r.source === 'race' || r.source === 'test'; }, eq = function (r) { return _riegel(r.distanceKm, r.durationMin, 10); };
    pool = pool.filter(function (a) { return !pool.some(function (b) { return b !== a && full(b) && a.date && b.date && b.date > a.date && Math.abs(b.distanceKm / a.distanceKm - 1) <= 0.25 && (eq(b) <= eq(a) || (a.ageDays || 0) - (b.ageDays || 0) > 120); }); });
    if (pool.length < 2) return pool[0] || refs[0];
    return pool.reduce(function (a, b) { return Math.abs(Math.log(b.durationMin / 60)) < Math.abs(Math.log(a.durationMin / 60)) ? b : a; });
  }

  /* ---- Hauptfunktion ----
     Liefert das vollständige Leistungsbild oder ehrlich `none`. */
  function resolve(input) {
    var refs = collectReferences(input);
    if (!refs.length) {
      return { ok: false, sportId: 'running', confidence: 'unknown', reason: 'no_reference',
        detail: 'Keine verwertbare Referenzleistung — ohne sie gibt es keine Zonen, nur Schätzungen.',
        path: diagnosticPathFor('running', (input || {}).level),
        availableTests: testsFor('running', (input || {}).level),
        version: VERSION, references: [] };
    }
    var best = _pickReference(refs);
    var conf = _confidenceOf(best);

    /* Halbmarathon-Äquivalent als gemeinsame Bezugsgröße: Es ist die Zielgröße
       des Nutzers und liegt distanzmäßig zwischen Schwelle und Long Run. */
    var hmMin = _riegel(best.distanceKm, best.durationMin, HM_KM);
    /* Schwellenpace ≈ 1-Stunden-Renntempo. Ueber Riegel auf die Distanz
       umgerechnet, die der Athlet in ~60 min laufen wuerde. */
    var hourKm = _solveHourDistance(best.distanceKm, best.durationMin);
    var thresholdPaceSec = hourKm > 0 ? Math.round(3600 / hourKm) : null;

    /* Zonen: dieselbe Rechnung wie in calc.js (dort geprüft), hier über das
       HM-Äquivalent gespeist, damit alle Zonen aus EINER Quelle stammen. */
    var zones = _zonesFrom(HM_KM, hmMin);

    /* Zweitmeinung: Streuung über die besten Referenzen. Liegen sie weit
       auseinander, ist das Bild unsicher — das gehört sichtbar gemacht. */
    var equivalents = refs.slice(0, 5).map(function (r) {
      return { source: r.source, ageDays: r.ageDays, hmMin: _riegel(r.distanceKm, r.durationMin, HM_KM) };
    }).filter(function (x) { return x.hmMin > 0; });
    var spread = null;
    if (equivalents.length > 1) {
      var vals = equivalents.map(function (x) { return x.hmMin; });
      spread = Math.round((Math.max.apply(null, vals) - Math.min.apply(null, vals)) * 10) / 10;
    }

    return {
      ok: true, version: VERSION,
      confidence: conf,
      /* Alter der zugrunde liegenden Referenz — die Zahl, die am ehesten
         erklärt, warum eine Vorgabe nicht mehr passt. */
      ageDays: best.ageDays,
      freshness: _ageOf(best).freshness,
      ageRatio: _ageOf(best).ageRatio,
      staleAfter: _staleAfterOf(best),
      reference: { distanceKm: best.distanceKm, durationMin: best.durationMin,
        date: best.date, source: best.source },
      halfMarathonEquivalentMin: hmMin != null ? Math.round(hmMin * 10) / 10 : null,
      thresholdPaceSecPerKm: thresholdPaceSec,
      zones: zones,
      agreement: { count: equivalents.length, spreadMin: spread,
        note: spread != null && spread > 8
          ? 'Die Referenzen weichen deutlich voneinander ab — das Bild ist unsicher.' : null },
      references: refs.slice(0, 8)
    };
  }

  /* Distanz, die in 60 min gelaufen würde — Umkehrung der Riegel-Beziehung.
     Iterativ, weil die Gleichung nicht geschlossen lösbar ist; 40 Schritte
     Bisektion sind bei dieser Größenordnung deutlich genauer als nötig. */
  function _solveHourDistance(distKm, durMin) {
    if (!(distKm > 0) || !(durMin > 0)) return 0;
    var lo = 1, hi = 60;
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2;
      var t = _riegel(distKm, durMin, mid);
      if (t > 60) hi = mid; else lo = mid;
    }
    return Math.round(((lo + hi) / 2) * 1000) / 1000;
  }

  /* Zonenmodell — Struktur identisch zu calc.js:paceZones, hier ohne DOM und
     ohne globale Abhängigkeit, damit es auch im Test und im Worker läuft. */
  function _zonesFrom(distanceKm, targetMin) {
    if (!(distanceKm > 0) || !(targetMin > 0)) return null;
    var rt = function (d) { return targetMin * Math.pow(d / distanceKm, RIEGEL); };
    var pp = function (d) { return rt(d) * 60 / d; };
    var p3 = pp(3), p5 = pp(5), p10 = pp(10), pHM = pp(HM_KM), pM = pp(42.195), pMile = pp(1.609);
    var Z = [
      ['recovery', 'Recovery', pM + 70, pM + 108],
      ['easy', 'Easy / Z2', pM + 46, pM + 78],
      ['long', 'Long Run', pM + 46, pM + 78],   /* v8-468: nie schneller als der lockere Lauf */
      ['marathon', 'Marathon', pM - 6, pM + 10],
      ['half', 'Halbmarathon', pHM - 6, pHM + 8],
      ['threshold', 'Tempo / Schwelle', p10, pHM],
      ['tenk', '10 km', p10 - 5, p10 + 7],
      ['fivek', '5 km', p5 - 5, p5 + 6],
      ['vo2', 'Intervall (VO2)', p3, p5],
      ['strides', 'Strides', pMile - 14, pMile + 4]
    ];
    var out = {};
    Z.forEach(function (z) {
      out[z[0]] = { key: z[0], label: z[1],
        loSecPerKm: Math.round(Math.min(z[2], z[3])), hiSecPerKm: Math.round(Math.max(z[2], z[3])) };
    });
    return out;
  }

  /* ---- Vorgabe für eine Planeinheit ----
     Aus „Z2 Dauerlauf" wird „45 min @ 5:40–6:05/km" — oder ehrlich nichts. */
  var UNIT_ZONE = { 'z2 dauerlauf': 'easy', 'easy z2': 'easy', 'dauerlauf': 'easy',
    'long run': 'long', 'tempo': 'threshold', 'schwelle': 'threshold',
    'intervalle': 'vo2', 'recovery': 'recovery', 'strides': 'strides',
    'wettkampf': 'half' };

  function paceForUnit(unit, perf) {
    if (!unit || unit.t !== 'Laufen') return null;
    if (!perf || !perf.ok || !perf.zones) {
      return { ok: false, reason: 'no_performance_data',
        /* Der Grund gehört mitgeliefert, damit die Oberfläche erklären kann,
           WARUM dort nichts steht — „—" ohne Grund ist die schlechteste Antwort. */
        hint: 'Für Pace-Vorgaben fehlt eine Referenzleistung (Wettkampf oder Test).' };
    }
    var l = String(unit.l || '').toLowerCase();
    var key = null;
    Object.keys(UNIT_ZONE).forEach(function (k) { if (!key && l.indexOf(k) >= 0) key = UNIT_ZONE[k]; });
    if (!key) return { ok: false, reason: 'unit_type_unknown', hint: 'Einheitstyp ohne hinterlegte Zone.' };
    var z = perf.zones[key];
    if (!z) return { ok: false, reason: 'zone_missing' };
    return { ok: true, zone: key, label: z.label,
      loSecPerKm: z.loSecPerKm, hiSecPerKm: z.hiSecPerKm,
      text: fmtPace(z.loSecPerKm) + '–' + fmtPace(z.hiSecPerKm) + '/km',
      confidence: perf.confidence, freshness: perf.freshness, ageRatio: perf.ageRatio };
  }

  function fmtPace(secPerKm) {
    if (!(secPerKm > 0)) return '—';
    var m = Math.floor(secPerKm / 60), s = Math.round(secPerKm % 60);
    if (s === 60) { m++; s = 0; }
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* Zielprognose: erreichbare Zeit auf der Zieldistanz — als Korridor, nie als
     einzelne Zahl. Die Breite folgt aus Konfidenz und Alter der Referenz, nicht
     aus einem festen Prozentsatz. */
  function forecast(perf, targetDistanceKm) {
    if (!perf || !perf.ok || !(targetDistanceKm > 0)) return { ok: false, reason: 'no_performance_data' };
    var base = _riegel(perf.reference.distanceKm, perf.reference.durationMin, targetDistanceKm);
    if (!(base > 0)) return { ok: false, reason: 'not_computable' };
    /* Breite aus Belegstufe UND Alter. Ab 0b stetig ueber ageRatio statt in
       Stufen: Ein Wert 10 % ueber der Grenze ist nicht dasselbe wie einer, der
       dreimal so alt ist wie erlaubt. evidence.bandFor() ist die eine Rechnung
       dafuer; ohne das Modul bleibt der konservative Ersatzwert. */
    var band = null;
    if (EV) band = EV.bandFor({ evidence: perf.confidence, ageRatio: perf.ageRatio });
    if (band == null) band = perf.confidence === 'strong' ? .03 : perf.confidence === 'moderate' ? .05 : .08;
    if (perf.agreement && perf.agreement.spreadMin > 8) band += .02;
    return { ok: true,
      optimisticMin: Math.round(base * (1 - band) * 10) / 10,
      realisticMin: Math.round(base * 10) / 10,
      cautiousMin: Math.round(base * (1 + band) * 10) / 10,
      bandPct: Math.round(band * 1000) / 10,
      confidence: perf.confidence, freshness: perf.freshness, ageRatio: perf.ageRatio,
      basis: perf.reference };
  }


  /* ============================================================
     SPORTARTÜBERGREIFEND (2026-08-06, Nutzerbefund)

       „Das muss ja nicht nur fürs Laufen sein — ich will auch Radfahren und
        Schwimmen trainieren. Und wenn man das alles nicht weiß, dann muss man
        einmal eine Grundaktivität machen, und daran rechnet die App das aus."

     Beide Punkte sind der Kern eines Einstiegs, nicht ein Zusatz. Wer mit einer
     Sportart anfängt, hat per Definition keine Wettkämpfe — und ohne Referenz
     liefert dieses Modul bewusst NICHTS. Ein Anfänger bekäme also dauerhaft „—",
     was genau falsch herum ist: Er braucht die Orientierung am dringendsten.

     Die Lösung ist ein EINSTIEGSTEST je Sportart. Er ist kein Wettkampf, aber
     eine echte Messung — und liefert damit belastbare Zonen statt Schätzwerte.

     JEDE SPORTART HAT IHRE EIGENE PHYSIOLOGIE UND IHRE EIGENE EINHEIT:
       Laufen     Riegel-Beziehung über Distanzen · Pace in sec/km
       Radfahren  FTP (Schwellenleistung) · Watt, Zonen als % FTP (Coggan)
       Schwimmen  CSS (Critical Swim Speed) aus 400 m und 200 m · sec/100 m

     Eine gemeinsame Formel für alle drei gibt es nicht — Radfahren kennt keine
     „Pace" (Wind und Steigung machen Geschwindigkeit unbrauchbar), Schwimmen
     keine Riegel-Beziehung. Deshalb drei Modelle mit einer gemeinsamen
     Schnittstelle, nicht ein Modell mit Sonderfällen.
     ============================================================ */

  /* Einstiegstests — das, was der Nutzer „Grundaktivität" nennt. Jeder Test ist
     so gewählt, dass er ohne Vorwissen und ohne Wettkampf durchführbar ist. */
  var TEST_PROTOCOLS = {
    running: [
      { id: 'cooper12', label: '12-Minuten-Test (Cooper)', level: 'anfaenger',
        howto: '12 Minuten so weit wie möglich laufen, gleichmäßig eingeteilt. Vorher 10 min locker einlaufen.',
        needs: ['distanceKm'], durationMin: 12, confidence: 'strong' },
      { id: 'tt30', label: '30-Minuten-Zeitfahren', level: 'fortgeschritten',
        howto: '30 Minuten maximal gleichmäßig schnell. Die Durchschnittspace der letzten 20 Minuten entspricht etwa der Schwelle.',
        needs: ['distanceKm'], durationMin: 30, confidence: 'strong' },
      { id: 'test5k', label: '5-km-Test', level: 'fortgeschritten',
        howto: '5 km so schnell wie möglich, am besten auf flacher Strecke oder Bahn.',
        needs: ['durationMin'], distanceKm: 5, confidence: 'strong' }
    ],
    cycling: [
      { id: 'ftp20', label: '20-Minuten-FTP-Test', level: 'fortgeschritten',
        howto: '20 Minuten maximal gleichmäßige Leistung nach gutem Einfahren. FTP = 95 % der Durchschnittsleistung.',
        needs: ['avgWatts'], durationMin: 20, confidence: 'strong' },
      { id: 'ftp8', label: '2×8-Minuten-Test', level: 'anfaenger',
        howto: 'Zweimal 8 Minuten maximal, dazwischen 10 min locker. FTP = 90 % des besseren Intervalls.',
        needs: ['avgWatts'], durationMin: 8, confidence: 'strong' },
      { id: 'hr_threshold', label: 'Schwellen-Herzfrequenz (ohne Powermeter)', level: 'anfaenger',
        howto: '30 Minuten gleichmäßig hart fahren. Die durchschnittliche Herzfrequenz der letzten 20 Minuten ist die Schwellen-HF.',
        needs: ['avgHr'], durationMin: 30, confidence: 'moderate' }
    ],
    swimming: [
      { id: 'css400_200', label: 'CSS-Test (400 m + 200 m)', level: 'anfaenger',
        howto: '400 m zügig, danach vollständig erholen (mindestens 5 min), dann 200 m zügig. Beide Zeiten notieren.',
        needs: ['t400Sec', 't200Sec'], confidence: 'strong' },
      { id: 'swim_tt', label: '10-Minuten-Test', level: 'anfaenger',
        howto: '10 Minuten am Stück schwimmen, so weit wie möglich. Distanz in Metern notieren.',
        needs: ['distanceM'], durationMin: 10, confidence: 'moderate' }
    ]
  };

  /* ---- Radfahren: FTP-Modell (Coggan-Zonen als % der Schwellenleistung) ---- */
  var CYCLING_ZONES = [
    ['recovery', 'Recovery', 0, .55], ['easy', 'Grundlage / Z2', .56, .75],
    ['tempo', 'Tempo', .76, .90], ['threshold', 'Schwelle', .91, 1.05],
    ['vo2', 'VO2max', 1.06, 1.20], ['anaerobic', 'Anaerob', 1.21, 1.50]
  ];
  function _cyclingFrom(ftpWatts) {
    if (!(ftpWatts > 0)) return null;
    var out = {};
    CYCLING_ZONES.forEach(function (z) {
      out[z[0]] = { key: z[0], label: z[1], unit: 'W',
        loWatts: Math.round(ftpWatts * z[2]), hiWatts: Math.round(ftpWatts * z[3]) };
    });
    return out;
  }

  /* ---- Schwimmen: CSS-Modell ----
     CSS = Geschwindigkeit an der Dauerleistungsgrenze, aus zwei Zeiten über
     verschiedene Distanzen. Die Formel ist die Steigung der Strecke-Zeit-Geraden:
       CSS [m/s] = (400 - 200) / (t400 - t200)
     Zonen als Zuschlag/Abschlag auf die CSS-Pace je 100 m. */
  function _cssFromTests(t400Sec, t200Sec) {
    if (!(t400Sec > 0) || !(t200Sec > 0) || !(t400Sec > t200Sec)) return null;
    var mps = (400 - 200) / (t400Sec - t200Sec);
    if (!(mps > 0)) return null;
    return Math.round((100 / mps) * 10) / 10;          // sec pro 100 m
  }
  var SWIM_ZONES = [
    ['recovery', 'Locker / Technik', 12, 20], ['easy', 'Grundlage', 6, 12],
    ['tempo', 'Tempo', 2, 6], ['threshold', 'Schwelle (CSS)', -2, 2],
    ['vo2', 'VO2max', -8, -3]
  ];
  function _swimmingFrom(cssSecPer100) {
    if (!(cssSecPer100 > 0)) return null;
    var out = {};
    SWIM_ZONES.forEach(function (z) {
      out[z[0]] = { key: z[0], label: z[1], unit: 'sec/100m',
        loSecPer100: Math.round(cssSecPer100 + Math.min(z[2], z[3])),
        hiSecPer100: Math.round(cssSecPer100 + Math.max(z[2], z[3])) };
    });
    return out;
  }

  /* ---- Einstiegstest auswerten ---- */
  function fromTest(sportId, test) {
    var t = test || {};
    var sport = String(sportId || '').toLowerCase();
    if (sport === 'running') {
      if (t.id === 'cooper12' && t.distanceKm > 0) return { distanceKm: t.distanceKm, durationMin: 12, source: 'test' };
      if (t.id === 'tt30' && t.distanceKm > 0) return { distanceKm: t.distanceKm, durationMin: 30, source: 'test' };
      if (t.id === 'test5k' && t.durationMin > 0) return { distanceKm: 5, durationMin: t.durationMin, source: 'test' };
      return null;
    }
    if (sport === 'cycling') {
      /* Die Faktoren sind Standardwerte der Trainingslehre: aus 20 Minuten
         maximal ergibt sich die Stundenleistung mit rund 95 %, aus 8 Minuten
         mit rund 90 %. Sie sind hier sichtbar, damit sie prüfbar bleiben. */
      if (t.id === 'ftp20' && t.avgWatts > 0) return { ftpWatts: Math.round(t.avgWatts * 0.95), source: 'test' };
      if (t.id === 'ftp8' && t.avgWatts > 0) return { ftpWatts: Math.round(t.avgWatts * 0.90), source: 'test' };
      if (t.id === 'hr_threshold' && t.avgHr > 0) return { thresholdHr: Math.round(t.avgHr), source: 'test_hr' };
      return null;
    }
    if (sport === 'swimming') {
      if (t.id === 'css400_200') { var css = _cssFromTests(t.t400Sec, t.t200Sec); return css ? { cssSecPer100: css, source: 'test' } : null; }
      if (t.id === 'swim_tt' && t.distanceM > 0) {
        /* 10-Minuten-Distanz ≈ etwas über CSS; konservativ 3 % Abschlag, damit
           die abgeleiteten Vorgaben eher zu locker als zu hart ausfallen. */
        var sec100 = (600 / t.distanceM) * 100;
        return { cssSecPer100: Math.round(sec100 * 1.03 * 10) / 10, source: 'test_estimate' };
      }
      return null;
    }
    return null;
  }

  /* ---- Gemeinsame Schnittstelle über alle Sportarten ----
     resolveFor('cycling', {today, test:{id:'ftp20', avgWatts:263}, ftpWatts, ...}) */
  function resolveFor(sportId, input) {
    var sport = String(sportId || 'running').toLowerCase();
    var i = input || {};
    if (sport === 'running') return resolve(i);

    var direct = i.test ? fromTest(sport, i.test) : null;
    var testDate = (i.test && i.test.date) || i.date || null;
    var ageDays = (i.today && testDate) ? _daysBetween(testDate, i.today) : null;
    /* Rad und Schwimmen: FTP und CSS altern langsamer als eine Selbstauskunft,
       aber schneller als ein Wettkampfergebnis — Grenze aus evidence.js. */
    var _lim = EV ? EV.STALE_AFTER.test : 120;
    var _ratio = ageDays == null ? null : Math.round((ageDays / _lim) * 100) / 100;
    var stale = _ratio == null ? 'unknown' : _ratio <= 0.5 ? 'fresh' : _ratio <= 1 ? 'current' : 'stale';

    if (sport === 'cycling') {
      var ftp = (direct && direct.ftpWatts) || i.ftpWatts || null;
      var thr = (direct && direct.thresholdHr) || i.thresholdHr || null;
      if (!ftp && !thr) {
        return { ok: false, sportId: sport, confidence: 'unknown', reason: 'no_reference',
          detail: 'Für Radfahren fehlt FTP oder Schwellen-Herzfrequenz.',
          path: diagnosticPathFor('cycling', i.level),
          availableTests: testsFor('cycling', i.level), version: VERSION };
      }
      return { ok: true, sportId: sport, version: VERSION,
        /* Ohne Powermeter ist die HF-Ableitung belastbar, aber nicht so genau
           wie eine Leistungsmessung — das gehört in die Konfidenz, nicht in
           eine Fußnote. */
        confidence: ftp ? (direct ? 'strong' : 'weak') : 'moderate',
        ageDays: ageDays, freshness: stale, ageRatio: _ratio, staleAfter: _lim,
        ftpWatts: ftp || null, thresholdHr: thr || null,
        zones: ftp ? _cyclingFrom(ftp) : null,
        hrZones: thr ? _hrZonesFrom(thr) : null,
        reference: direct || { ftpWatts: ftp, thresholdHr: thr, source: 'profile' } };
    }
    if (sport === 'swimming') {
      var css = (direct && direct.cssSecPer100) || i.cssSecPer100 || null;
      if (!css) {
        return { ok: false, sportId: sport, confidence: 'unknown', reason: 'no_reference',
          detail: 'Für Schwimmen fehlt ein CSS-Wert (400 m + 200 m Test).',
          path: diagnosticPathFor('swimming', i.level),
          availableTests: testsFor('swimming', i.level), version: VERSION };
      }
      return { ok: true, sportId: sport, version: VERSION,
        confidence: (direct && direct.source === 'test') ? 'strong' : (direct ? 'moderate' : 'weak'),
        ageDays: ageDays, freshness: stale, ageRatio: _ratio, staleAfter: _lim,
        cssSecPer100: css, zones: _swimmingFrom(css),
        reference: direct || { cssSecPer100: css, source: 'profile' } };
    }
    return { ok: false, sportId: sport, confidence: 'unknown', reason: 'sport_not_modelled',
      detail: 'Für diese Sportart gibt es noch kein Leistungsmodell.', version: VERSION };
  }

  /* HF-Zonen aus der Schwellen-Herzfrequenz (Friel-Modell, % der Schwellen-HF). */
  var HR_ZONES = [
    ['recovery', 'Recovery', 0, .81], ['easy', 'Grundlage / Z2', .81, .89],
    ['tempo', 'Tempo', .90, .93], ['threshold', 'Schwelle', .94, 1.00],
    ['vo2', 'VO2max', 1.00, 1.06]
  ];
  function _hrZonesFrom(thresholdHr) {
    if (!(thresholdHr > 0)) return null;
    var out = {};
    HR_ZONES.forEach(function (z) {
      out[z[0]] = { key: z[0], label: z[1], unit: 'bpm',
        loBpm: Math.round(thresholdHr * z[2]), hiBpm: Math.round(thresholdHr * z[3]) };
    });
    return out;
  }

  /* ============================================================
     LEISTUNGSSTAND STEUERT DEN DIAGNOSTIK-WEG (2026-08-06, Nutzerbefund)

       „Wenn Du bei dem Sportlevel Anfänger hast, dann machst Du das, und bei
        Fortgeschritten anders, und bei wettkampforientiert kannst Du dann
        Wettkampfpace eingeben."

     Genau richtig — und es ist mehr als eine Sortierfrage. Die drei Stufen
     brauchen verschiedene WEGE, nicht denselben Weg in anderer Reihenfolge:

       beginner      Ein Test, der ohne Vorwissen funktioniert und niemanden
                     abschreckt. Ein 20-Minuten-FTP-Test als erste Begegnung mit
                     dem Rad ist der sichere Weg, die Sportart wieder aufzugeben.
       intermediate  Die genaueren Protokolle sind zumutbar und liefern
                     belastbarere Werte.
       competitive   Wer Wettkämpfe bestreitet, hat die beste denkbare Referenz
                     bereits: die Wettkampfleistung. Ihn zuerst nach einem Test
                     zu fragen, wäre unsinnig — der Wettkampf ist genauer als
                     jeder Test, weil dort wirklich ausbelastet wird.

     DAS LEVEL IST PRO SPORTART. Beim Laufen fortgeschritten und beim Schwimmen
     Anfänger zu sein ist der Normalfall, nicht die Ausnahme — deshalb wird das
     Level je Sportart aus `PROFILE.sports[].fields.level` gelesen und nie global.

     Die Bezeichnungen im Profil sind je Sportart unterschiedlich gewachsen
     (Laufen/Rad: „Einsteiger · fortgeschritten · ambitioniert · Wettkampf",
     Schwimmen: „Anfänger · fortgeschritten · erfahren"). Sie werden hier auf
     drei kanonische Stufen abgebildet, statt an jeder Auswertungsstelle erneut
     geraten zu werden.
     ============================================================ */
  var LEVELS = ['beginner', 'intermediate', 'competitive'];
  var LEVEL_MAP = {
    'einsteiger': 'beginner', 'anfaenger': 'beginner', 'anfänger': 'beginner', 'beginner': 'beginner',
    'fortgeschritten': 'intermediate', 'erfahren': 'intermediate', 'intermediate': 'intermediate',
    'ambitioniert': 'competitive', 'wettkampf': 'competitive', 'profi': 'competitive', 'competitive': 'competitive'
  };
  function normalizeLevel(raw) {
    var k = String(raw == null ? '' : raw).toLowerCase().trim();
    return LEVEL_MAP[k] || null;      /* unbekannt ⇒ null, nicht geraten */
  }
  /* Level einer Sportart aus dem Profil. Ohne Angabe: beginner — die
     vorsichtige Annahme, weil ein zu leichter Test niemandem schadet, ein zu
     harter aber schon. */
  function levelForSport(profile, sportId) {
    try {
      var sports = (profile && profile.sports) || [];
      for (var i = 0; i < sports.length; i++) {
        var sp = sports[i];
        if (!sp || String(sp.sportId || '').toLowerCase() !== String(sportId || '').toLowerCase()) continue;
        var lv = normalizeLevel((sp.fields && sp.fields.level) || sp.level);
        if (lv) return lv;
      }
      var top = normalizeLevel(profile && profile.level);
      if (top) return top;
    } catch (e) {}
    return 'beginner';
  }

  /* Welchen WEG schlägt die App diesem Nutzer für diese Sportart vor? */
  function diagnosticPathFor(sportId, level) {
    var sport = String(sportId || '').toLowerCase();
    var lv = normalizeLevel(level) || 'beginner';
    var list = TEST_PROTOCOLS[sport] || [];
    if (lv === 'competitive') {
      return { level: lv, primary: 'race_result',
        prompt: sport === 'swimming' ? 'Trag deine letzte Wettkampfzeit ein (Distanz + Zeit).'
          : 'Trag dein letztes Wettkampfergebnis ein (Distanz + Zeit) — genauer als jeder Test.',
        tests: list, note: 'Ein Test ist möglich, aber der Wettkampf ist die bessere Referenz.' };
    }
    var wanted = lv === 'beginner' ? 'anfaenger' : 'fortgeschritten';
    var primaryTests = list.filter(function (t) { return t.level === wanted; });
    var rest = list.filter(function (t) { return t.level !== wanted; });
    return { level: lv, primary: 'test',
      prompt: lv === 'beginner'
        ? 'Mach einmal diesen Test — daraus rechnet die App deine Bereiche aus.'
        : 'Für genauere Bereiche eignet sich eines dieser Protokolle.',
      tests: primaryTests.concat(rest),
      note: lv === 'beginner' ? 'Kein Wettkampf nötig. Der Test reicht als Start.' : null };
  }

  /* Welche Tests kann dieser Nutzer jetzt machen — passend zum Leistungsstand. */
  function testsFor(sportId, level) {
    return diagnosticPathFor(sportId, level).tests;
  }

  /* Vorgabe für eine Einheit — jetzt über alle Sportarten. */
  var SPORT_OF_LABEL = { 'laufen': 'running', 'rad': 'cycling', 'radfahren': 'cycling', 'schwimmen': 'swimming' };
  function targetForUnit(unit, perfBySport) {
    if (!unit) return null;
    var sport = SPORT_OF_LABEL[String(unit.t || '').toLowerCase()] || null;
    if (!sport) return null;
    var perf = perfBySport && perfBySport[sport];
    if (!perf || !perf.ok || !perf.zones) {
      return { ok: false, sportId: sport, reason: 'no_performance_data',
        hint: 'Für ' + (unit.t || 'diese Sportart') + ' fehlt eine Referenzleistung.',
        availableTests: (perf && perf.availableTests) || testsFor(sport, 'anfaenger') };
    }
    if (sport === 'running') return paceForUnit(unit, perf);
    var l = String(unit.l || '').toLowerCase();
    var key = /interval/.test(l) ? 'vo2' : /tempo|schwelle|z3/.test(l) ? 'tempo'
      : /long/.test(l) ? 'easy' : /recovery|regener/.test(l) ? 'recovery'
      : /technik/.test(l) ? 'recovery' : 'easy';
    var z = perf.zones[key];
    if (!z) return { ok: false, sportId: sport, reason: 'zone_missing' };
    var text = sport === 'cycling' ? (z.loWatts + '–' + z.hiWatts + ' W')
      : (fmtPace(z.loSecPer100) + '–' + fmtPace(z.hiSecPer100) + '/100m');
    return { ok: true, sportId: sport, zone: key, label: z.label, text: text,
      confidence: perf.confidence, freshness: perf.freshness, ageRatio: perf.ageRatio };
  }

  var api = { VERSION: VERSION, HM_KM: HM_KM, RIEGEL: RIEGEL,
    CONFIDENCE_ORDER: CONFIDENCE_ORDER.slice(), SOURCE_WEIGHT: SOURCE_WEIGHT,
    collectReferences: collectReferences, resolve: resolve,
    paceForUnit: paceForUnit, forecast: forecast, fmtPace: fmtPace,
    TEST_PROTOCOLS: TEST_PROTOCOLS, resolveFor: resolveFor, fromTest: fromTest,
    testsFor: testsFor, targetForUnit: targetForUnit,
    LEVELS: LEVELS.slice(), normalizeLevel: normalizeLevel,
    levelForSport: levelForSport, diagnosticPathFor: diagnosticPathFor,
    _zonesFrom: _zonesFrom, _solveHourDistance: _solveHourDistance, _pickReference: _pickReference };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.performanceZones = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ==== app/js/engine/performance-resolver.js ==== */
/* ============================================================
   ORVIA · engine/performance-resolver — vom PROFIL zu den Leistungszonen

   `performance-zones.js` rechnet, kennt aber das Profil nicht: Es bekommt
   Referenzleistungen hereingereicht. Dieses Modul ist die fehlende Verbindung —
   es liest ALLES, was der Nutzer eingegeben hat, und macht daraus die Eingabe
   für jede Sportart. Vorgabe des Nutzers: „Bezieh dich immer auf das komplette
   Benutzerprofil, was so eingeht, was man eingibt."

   GELESEN WERDEN (und zwar alle, nicht eine Auswahl):
     performance.personalBests[]        Bestzeiten mit Distanz, Zeit, Datum
     sports[].fields.targetTime         Zielzeit → nur `estimated`, nie mehr
     sports[].fields.raceDate/distance  Zielwettkampf als Kontext
     sports[].fields.ftp                FTP aus dem Radprofil
     sports[].fields.pace100            Schwimm-Pace je 100 m
     sports[].fields.level              Leistungsstand → steuert den Testweg
     performance.tests[]                durchgeführte Einstiegstests
     Aktivitäten                        harte Läufe als abgeleitete Referenz

   WARUM ALLE QUELLEN UND NICHT DIE BESTE: Weil „die beste" erst nach dem
   Einsammeln feststeht. Ein Wettkampf von vor acht Monaten kann schlechter sein
   als ein Test von letzter Woche — die Gewichtung aus Quelle, Distanz und Alter
   entscheidet das in performance-zones, nicht eine Vorauswahl hier.

   WAS DIESES MODUL NICHT TUT: raten. Fehlt für eine Sportart jede Referenz,
   liefert es für diese Sportart `ok:false` samt passendem Testvorschlag — und
   für die anderen trotzdem echte Zonen. Kein Alles-oder-nichts.

   Liest das Profil, schreibt nichts. Das Bezugsdatum kommt herein.
   ============================================================ */
(function (root) {
  root.ORVIA = root.ORVIA || {};
  var O = root.ORVIA;
  /* @3 (v8-390): runningInput liest Distanz, Dauer und Datum jetzt auch in der
     kanonischen Activity-Form (summary.distanceKm, durationSeconds, startedAt). Vorher
     verwarf der Guard jede echte Aktivitaet und der Beleg 'harte Laeufe' war im
     Produktivpfad immer leer — die Leistungszonen stuetzten sich nur auf Tests und
     Zielzeit. Verhaltensaenderung, also neue Version. */
  var VERSION = 'performance-resolver@7';

  /* Distanzangaben aus dem Profil sind Freitext („10 km", „half_marathon",
     „400m"). Sie werden hier EINMAL gedeutet, statt an jeder Auswertungsstelle
     erneut. Unbekanntes ergibt null und wird verworfen — nicht geschätzt. */
  var NAMED_KM = { '5k': 5, '5km': 5, '10k': 10, '10km': 10, 'halbmarathon': 21.0975,
    'half_marathon': 21.0975, 'hm': 21.0975, 'marathon': 42.195, 'zehner': 10, 'fuenfer': 5 };
  function distanceKmOf(raw) {
    if (raw == null) return null;
    if (typeof raw === 'number') return raw > 0 ? raw : null;
    var s = String(raw).toLowerCase().replace(',', '.').trim();
    var named = NAMED_KM[s.replace(/[\s_-]/g, '')];
    if (named) return named;
    var m = s.match(/([\d.]+)\s*(km|k|m)\b/);
    if (m) { var n = parseFloat(m[1]); if (!(n > 0)) return null; return m[2] === 'm' ? n / 1000 : n; }
    var plain = parseFloat(s);
    return plain > 0 ? plain : null;
  }
  /* Zeitangaben — und hier liegt eine Falle, die beim Testen aufgefallen ist:
     „1:50" als Zielzeit fuer einen Halbmarathon meint 1 Stunde 50 Minuten,
     „48:30" fuer 10 km dagegen 48 Minuten 30 Sekunden. Dieselbe Schreibweise,
     zwei Bedeutungen. Die erste Fassung las beides als Minuten:Sekunden und
     machte aus 1:50 → 1,8 Minuten — eine Halbmarathon-Zielzeit von unter zwei
     Minuten, die dann brav in Zonen umgerechnet worden waere.

     Aufgeloest wird das NICHT ueber die Groesse der Zahlen (fehleranfaellig),
     sondern ueber Plausibilitaet: Bei bekannter Distanz gewinnt die Lesart, die
     eine realistische Pace ergibt (2–15 min/km). Bleiben beide plausibel oder
     ist keine Distanz bekannt, entscheidet die konservative Regel — bei einem
     ersten Wert unter 10 ist Stunden:Minuten gemeint. */
  var PACE_MIN = 2, PACE_MAX = 15;
  function minutesOf(raw, distanceKm) {
    if (raw == null) return null;
    if (typeof raw === 'number') return raw > 0 ? raw : null;
    var s = String(raw).trim();
    var parts = s.split(':').map(function (x) { return parseFloat(x); });
    if (parts.some(isNaN)) return null;
    if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
    if (parts.length !== 2) return parts[0] > 0 ? parts[0] : null;

    var asMinSec = parts[0] + parts[1] / 60;      // 48:30 → 48,5 min
    var asHourMin = parts[0] * 60 + parts[1];     // 1:50  → 110 min
    if (distanceKm > 0) {
      var pA = asMinSec / distanceKm, pB = asHourMin / distanceKm;
      var okA = pA >= PACE_MIN && pA <= PACE_MAX, okB = pB >= PACE_MIN && pB <= PACE_MAX;
      if (okA && !okB) return asMinSec;
      if (okB && !okA) return asHourMin;
    }
    return parts[0] < 10 ? asHourMin : asMinSec;
  }
  function _sportEntry(profile, sportId) {
    var sports = (profile && profile.sports) || [];
    for (var i = 0; i < sports.length; i++) {
      if (sports[i] && String(sports[i].sportId || '').toLowerCase() === sportId) return sports[i];
    }
    return null;
  }
  function _fields(entry) { return (entry && (entry.fields || entry)) || {}; }

  /* ---- Laufreferenzen aus dem gesamten Profil ---- */
  function _isRace(a) { var m = (a && a.metrics) || {}; return m.runType === 'race' || (a && a.runType === 'race'); }
  /* Hart als Ganzes: mittlerer Puls ab 85 % HFmax (bzw. 95 % des Schwellenpulses), oder die halbe Dauer ueber 85 % HFmax im Verlauf,
     ohne Puls nur mit RPE ab 8. Produktregel. Ohne Angabe: kein Beleg. */
  function _wasHard(a, o, needSec) {
    var sm = a.summary || {}, day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || null), hx = o.hrMax || null, lt = null;
    try { if (!hx && O.hfMaxAt) hx = O.hfMaxAt(day) || null; if (!hx && O.sourceContract) hx = (O.sourceContract.hfMax(o.profile) || {}).value || null; } catch (e) {}
    try { lt = O.lthrAt ? O.lthrAt(day) : null; } catch (e) {}
    var avg = sm.avgHr != null ? sm.avgHr : a.avgHr, rpe = sm.rpe != null ? sm.rpe : a.rpe, km = sm.distanceKm || a.distanceKm || 0, up = sm.elevationM || 0;
    /* v8-480: hoher Puls allein genuegt nicht. Gegenbelege: leicht empfunden, viele Hoehenmeter, Laufband, krank, lange Unterbrechungen. */
    if (rpe > 0 && rpe <= 5) return false;
    if (km > 0 && up / (km * 1000) > 0.015) return false;
    if (/treadmill|indoor_running|laufband/i.test(String((a.metrics && a.metrics.garmin && a.metrics.garmin.type_key) || '') + ' ' + String(sm.name || a.title || ''))) return false;
    try { if (typeof DB !== 'undefined' && DB && DB[day] && DB[day].morning && DB[day].morning.ill) return false; } catch (e) {}
    var st0 = a.metrics && a.metrics.streams && a.metrics.streams.time; if (Array.isArray(st0) && st0.length > 10) { var gap = 0; for (var g = 1; g < st0.length; g++) if (st0[g] - st0[g - 1] > 45) gap += st0[g] - st0[g - 1]; if (gap > (a.durationSeconds || st0[st0.length - 1]) * 0.1) return false; }
    if (avg > 40 && (hx > 100 || lt > 100)) {
      if (hx > 100 && avg > hx * 1.03) return false;   /* unmoeglich: Messfehler */
      if (avg >= (lt > 100 ? Math.min(lt * 0.95, hx > 100 ? hx * 0.88 : Infinity) : hx * 0.85)) return true;
    }
    var st = (a.metrics && a.metrics.streams) || null;
    if (st && hx > 100 && Array.isArray(st.time) && Array.isArray(st.heart_rate) && st.time.length === st.heart_rate.length) {
      var h = 0; for (var i = 1; i < st.time.length; i++) { var dt = st.time[i] - st.time[i - 1]; if (dt > 0 && dt <= 30 && st.heart_rate[i] >= hx * 0.85 && st.heart_rate[i] <= hx * 1.06) h += dt; }
      return h >= needSec * 0.5;
    }
    return !(avg > 40) && rpe >= 8;
  }
  /* v8-480 · PLAUSIBILITAET, bevor eine Leistung Zonen aendert.
       schneller als rund Weltklasse                                  → verworfen (GPS- oder Tippfehler)
       aus einer Aktivitaet, ueber 6 % schneller als alles andere     → wartet, bis eine zweite Leistung (3 %) sie stuetzt
       von Hand, ueber 12 % schneller als jedes andere Rennen         → wartet auf Bestaetigung (confirmedRefs)
       harter Lauf, ueber 6 % langsamer als eine Leistung der letzten 180 Tage → kein Beleg (Hitze, Muedigkeit, nicht ausbelastet) */
  function _plausible(races, workouts, today, okRefs) {
    var eq = function (r) { return r.durationMin * Math.pow(10 / r.distanceKm, 1.06); }, key = function (r) { return [r.date || '', Math.round(r.distanceKm * 10) / 10, Math.round(r.durationMin * 60)].join('|'); };
    var age = function (r) { return r.date && today ? (Date.parse(today) - Date.parse(r.date)) / 864e5 : 999; }, pending = [], all = races.concat(workouts).filter(function (r) { return eq(r) >= 26; });
    var keep = function (r, train) {
      if (eq(r) < 26) return false; if (r.confirmed || okRefs[key(r)]) return true;
      var oth = all.filter(function (x) { return x !== r && (train || r.auto || races.indexOf(x) >= 0) && !(x.date === r.date && Math.abs(x.distanceKm - r.distanceKm) < 0.6) && age(x) <= 400; }); if (!oth.length) return true;
      /* Ueber verschiedene Distanzen ist der Abfall individuell (Exponent 1,06 bis 1,25): verglichen wird mit dem jeweils noch Moeglichen. */
      var fast = function (x) { return x.durationMin * Math.pow(r.distanceKm / x.distanceKm, r.distanceKm < x.distanceKm ? 1.25 : 1.06); }, slow = function (x) { return x.durationMin * Math.pow(r.distanceKm / x.distanceKm, r.distanceKm < x.distanceKm ? 1.06 : 1.25); };
      var lim = train || r.auto ? 0.94 : 0.88;
      if (r.durationMin < Math.min.apply(null, oth.map(fast)) * lim) { pending.push({ distanceKm: r.distanceKm, durationMin: r.durationMin, date: r.date, key: key(r) }); return false; }
      if (train) { var rec = oth.filter(function (x) { return age(x) <= 180; }).map(slow); if (rec.length && r.durationMin > Math.min.apply(null, rec) * 1.06) return false; }
      return true;
    };
    /* Zwei auffaellige Leistungen stuetzen sich gegenseitig: dann ist base schon schnell genug und beide zaehlen. */
    var R1 = races.filter(function (r) { return keep(r, false); }), W1 = workouts.filter(function (r) { return keep(r, true); });
    return { races: R1, workouts: W1, pending: pending };
  }
  function runningInput(profile, opts) {
    var o = Object.assign({ profile: profile }, opts || {}), byId = {};
    (Array.isArray(o.activities) ? o.activities : []).forEach(function (a) { if (a) [a.id, a.clientRecordId, a.sourceRecordId].forEach(function (k) { if (k) byId[String(k)] = a; }); });
    var races = [], workouts = [], goalTarget = null;

    var pbs = (profile && profile.performance && profile.performance.personalBests) || [];
    (Array.isArray(pbs) ? pbs : []).forEach(function (b) {
      if (!b) return;
      var sid = String(b.sportId || 'running').toLowerCase();
      if (sid && sid !== 'running') return;
      var km = distanceKmOf(b.distance);
      var min = b.timeSeconds > 0 ? b.timeSeconds / 60 : minutesOf(b.time, km);
      if (!(km > 0) || !(min > 0)) return;
      /* Bestzeit im Wettkampfkontext ist ein Wettkampf; sonst ein Test. Der
         Unterschied ist nicht kosmetisch — er bestimmt die Konfidenz. */
      var ctx = String(b.context || '').toLowerCase();
      /* v8-479: aus einer Aktivitaet gemessene Bestzeiten sind nur dann ein Test, wenn der Lauf dort wirklich hart war. Die schnellsten
         10 km eines lockeren Laufs sind eine Bestzeit, aber kein Leistungsbeleg. Ist die Aktivitaet nicht auffindbar: schwaecherer Beleg. */
      if (b.source === 'activity' && !/wettkampf|race|rennen/.test(ctx)) {
        var act = b.extra && byId[String(b.extra.activityId)];
        if (act && _isRace(act)) ctx = 'wettkampf';
        else if (act && !_wasHard(act, o, min * 60)) return;
        else if (!act) { workouts.push({ distanceKm: km, durationMin: min, date: b.measuredAt || null, type: 'tempo' }); return; }
      }
      races.push({ distanceKm: km, durationMin: min, date: b.measuredAt || null, auto: b.source === 'activity', confirmed: b.confirmed === true,
        kind: /wettkampf|race|rennen/.test(ctx) ? 'race' : 'test' });
    });

    /* Ausdrücklich durchgeführte Einstiegstests. */
    var tests = (profile && profile.performance && profile.performance.tests) || [];
    (Array.isArray(tests) ? tests : []).forEach(function (t) {
      if (!t || String(t.sportId || 'running').toLowerCase() !== 'running') return;
      var conv = O.performanceZones && O.performanceZones.fromTest ? O.performanceZones.fromTest('running', t) : null;
      if (conv && conv.distanceKm > 0 && conv.durationMin > 0) {
        races.push({ distanceKm: conv.distanceKm, durationMin: conv.durationMin, date: t.date || null, kind: 'test' });
      }
    });

    /* Harte Läufe aus den Aktivitäten — abgeleitet, nie gemessen.

       v8-390 (P0): Dieser Block las Distanz, Dauer und Datum AUSSCHLIESSLICH in der
       Legacy-/Testform (a.distanceKm, a.durationMin/durationSec, a.date/localDate). Die
       KANONISCHEN Aktivitäten aus activityStore.listActivities() — genau die, die ui.js
       hier hereinreicht - tragen Distanz unter summary.distanceKm, die Dauer als
       durationSeconds und das Datum als startedAt. Folge: km und min blieben null, der
       Guard verwarf JEDE echte Aktivität, und workouts war im Produktivpfad immer leer.
       Die Leistungszonen stützten sich damit nur auf Tests und die Zielzeit; die
       „harten Läufe" waren eine Rubrik ohne Inhalt.
       Dieselbe Fehlerklasse wie im capacity-adapter (sportId vs. sport, P0 2026-08-06)
       und in load-history (durationSeconds/startedAt, v8-389). Kanonisch zuerst,
       Legacy-/Testform als Rückfall — nichts erfunden, nur beide Namen gelesen. */
    (Array.isArray(o.activities) ? o.activities : []).forEach(function (a) {
      if (!a) return;
      var sid = String(a.sportId || a.sport || '').toLowerCase();
      if (sid && sid.indexOf('run') < 0 && sid !== 'running' && sid !== 'laufen') return;
      var sum = (a.summary && typeof a.summary === 'object') ? a.summary : {};
      var km = sum.distanceKm != null ? sum.distanceKm
        : (sum.distanceM > 0 ? sum.distanceM / 1000
          : (a.distanceKm != null ? a.distanceKm : (a.distanceM > 0 ? a.distanceM / 1000 : null)));
      var min = a.durationSeconds > 0 ? a.durationSeconds / 60
        : (a.durationMin != null ? a.durationMin : (a.durationSec > 0 ? a.durationSec / 60 : null));
      if (!(km > 0) || !(min > 0)) return;
      var day = a.startedAt ? String(a.startedAt).slice(0, 10) : (a.date || a.localDate || null);
      if (_isRace(a)) { races.push({ distanceKm: km, durationMin: min, date: day, kind: 'race' }); return; }
      /* v8-479: die Anstrengung entscheidet, nicht der Name. Derselbe lockere 10er ergab als „Long Run“ oder „Tempo“ eine Prognose
         und als „Easy“ keine. Beleg ist nur ein Lauf, der als Ganzes hart war. */
      if (min >= 15 && _wasHard(a, o, min * 60)) workouts.push({ distanceKm: km, durationMin: min, date: day, type: 'tempo' });
    });

    var sane = _plausible(races, workouts, o.today, (profile && profile.performance && profile.performance.confirmedRefs) || {}); races = sane.races; workouts = sane.workouts;

    /* Zielzeit — der schwächste Beleg, aber besser als gar keiner. */
    var run = _fields(_sportEntry(profile, 'running'));
    var tKm = distanceKmOf(run.distance) || distanceKmOf((profile && profile.primaryGoal) || null);
    var tMin = minutesOf(run.targetTime, tKm);
    if (tKm > 0 && tMin > 0) goalTarget = { distanceKm: tKm, targetMin: tMin };

    return { today: o.today || null, races: races, workouts: workouts, goalTarget: goalTarget, pending: sane.pending,
      level: run.level || (profile && profile.level) || null };
  }

  /* ---- Rad und Schwimmen ---- */
  function cyclingInput(profile, opts) {
    var o = opts || {}, f = _fields(_sportEntry(profile, 'cycling'));
    var tests = ((profile && profile.performance && profile.performance.tests) || [])
      .filter(function (t) { return t && String(t.sportId || '').toLowerCase() === 'cycling'; });
    var latest = tests.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0] || null;
    var ftp = null; var n = parseFloat(f.ftp); if (n > 0) ftp = n;
    return { today: o.today || null, test: latest, ftpWatts: ftp,
      thresholdHr: parseFloat(f.thresholdHr) > 0 ? parseFloat(f.thresholdHr) : null,
      level: f.level || null };
  }
  function swimmingInput(profile, opts) {
    var o = opts || {}, f = _fields(_sportEntry(profile, 'swimming'));
    var tests = ((profile && profile.performance && profile.performance.tests) || [])
      .filter(function (t) { return t && String(t.sportId || '').toLowerCase() === 'swimming'; });
    var latest = tests.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); })[0] || null;
    /* pace100 im Profil ist eine TRAININGS-Pace, keine Schwelle — als CSS
       verwendet wäre sie systematisch zu langsam. Sie zählt daher nur, wenn
       kein Test vorliegt, und wird in performance-zones als `estimated`
       geführt (kein `test`-Objekt ⇒ direct === null). */
    var css = null; var p = O.performanceZones ? null : null;
    var pace = f.pace100 != null ? String(f.pace100) : '';
    var mm = pace.match(/(\d+):(\d{1,2})/);
    if (mm) css = parseInt(mm[1], 10) * 60 + parseInt(mm[2], 10);
    return { today: o.today || null, test: latest, cssSecPer100: css, level: f.level || null };
  }

  /* v8-477 · LEISTUNGSVERLAUF: hat das Athletenmodell seit der letzten Messung eine Aenderung erkannt (adj), gilt dieser Stand.
     o.at = Stichtag: frueher absolvierte Einheiten werden mit dem damals gueltigen Wert gezeigt. Eine neue Messung ersetzt ihn. */
  function _applyEpochs(out, epochs, o) {
    var AM = O.athleteModel, PZ = O.performanceZones; if (!AM || !epochs || !o.today) return;
    var day = o.at || o.today, age = function (e) { return Math.max(0, Math.round((Date.parse(o.today + 'T12:00Z') - Date.parse(e.from + 'T12:00Z')) / 864e5)); };
    ['running', 'cycling', 'swimming'].forEach(function (s) {
      var e = AM.at(epochs, s, day), now = AM.at(epochs, s, o.today), x;
      if (!e && now && day < o.today) { out.sports[s] = { ok: false, sportId: s, confidence: 'unknown', reason: 'before_first_value', version: VERSION, references: [] }; return; }   /* damals war noch nichts bekannt */
      if (!e || (!e.adj && e === now)) return;
      var rf = out.sports[s] && out.sports[s].confidence === 'strong' && out.sports[s].reference; if (e === now && rf && rf.date && rf.date > e.from) return;   /* eben eingetragene Messung geht vor */
      if (s === 'running') x = PZ.resolve({ today: o.today, races: [{ distanceKm: 3600 / e.value, durationMin: 60, date: e.from, kind: 'test' }] });
      else x = PZ.resolveFor(s, s === 'cycling' ? { today: o.today, date: e.from, ftpWatts: e.value, thresholdHr: (out.sports[s] || {}).thresholdHr } : { today: o.today, date: e.from, cssSecPer100: e.value });
      if (!x || !x.ok) return;
      if (s === 'running') x.pending = (out.sports[s] || {}).pending || [];
      x.confidence = e.adj ? 'moderate' : (out.sports[s] || {}).confidence || 'moderate'; x.ageDays = age(e); x.epoch = { value: e.value, from: e.from, why: e.why };
      if (e.adj && x.reference) x.reference.source = e.why === 'watch' ? 'watch' : 'trend';
      if (s === 'running') { x.references = (out.sports[s] || {}).references || x.references; x.agreement = (out.sports[s] || {}).agreement || null; }
      out.sports[s] = x;
    });
  }

  /* ---- Alles auf einmal: das Leistungsbild des Nutzers ---- */
  function resolveAll(profile, opts) {
    var o = Object.assign({}, opts || {});
    /* Alle Aufrufer sehen dieselben Laeufe, auch wenn sie keine mitgeben. */
    if (!Array.isArray(o.activities)) { try { o.activities = O.activityStore && O.activityStore.listActivities ? O.activityStore.listActivities() : []; } catch (e) { o.activities = []; } }
    var PZ = O.performanceZones;
    if (!PZ) return { ok: false, reason: 'performance_zones_missing', version: VERSION, sports: {} };
    var out = { ok: true, version: VERSION, sports: {} };
    /* v8-478: die Wunschzeit ist kein Leistungsbeleg. Ohne Rennen, Test oder harten Lauf ist die Leistung unbekannt. */
    var _ri = runningInput(profile, o), _pend = _ri.pending; out.sports.running = PZ.resolve(Object.assign(_ri, { goalTarget: null }));
    out.sports.cycling = PZ.resolveFor('cycling', cyclingInput(profile, o));
    out.sports.swimming = PZ.resolveFor('swimming', swimmingInput(profile, o));
    out.sports.running.pending = _pend;
    _applyEpochs(out, (profile && profile.performance && profile.performance.epochs) || null, o);
    /* Übersicht: wofür gibt es Zonen, wofür nicht — und was fehlt jeweils. */
    out.summary = ['running', 'cycling', 'swimming'].map(function (s) {
      var r = out.sports[s];
      return { sportId: s, ok: !!r.ok, confidence: r.confidence,
        /* 0b: freshness/ageRatio statt staleness — eine Skala fuer die ganze
           Engine, gemessen gegen die quellenspezifische Grenze. */
        freshness: r.ok ? r.freshness : null,
        ageRatio: r.ok ? r.ageRatio : null,
        missing: r.ok ? null : (r.path ? r.path.prompt : r.detail) };
    });
    out.anyOk = out.summary.some(function (x) { return x.ok; });
    return out;
  }

  var api = { VERSION: VERSION, resolveAll: resolveAll,
    runningInput: runningInput, cyclingInput: cyclingInput, swimmingInput: swimmingInput,
    distanceKmOf: distanceKmOf, minutesOf: minutesOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  O.performanceResolver = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ==== app/js/engine/athlete-model.js ==== */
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
  var VERSION = 'athlete-model@2';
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
      var l = (i.watch || []).filter(function (x) { return x && x.value > 0 && x.date && x.date <= T && day(T) - day(x.date) <= 60; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }), z = l[l.length - 1]; if (!z) return null;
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
    var l = Object.keys(log || {}).map(function (k) { return log[k]; }).filter(function (f) { return f && f.sport === sport && f.due <= today; }).sort(function (a, b) { return a.due < b.due ? -1 : 1; }), n = 0, inside = 0, last = null, prev = null, ga = 0, ge = 0, m = 0;
    l.forEach(function (f) {
      var v = measured(f.due); if (!(v > 0)) return; n++;
      var ok = v >= f.lo - 0.05 && v <= f.hi + 0.05; if (ok) inside++;
      last = { due: f.due, ok: ok, dir: ok ? 'inside' : v < f.lo ? 'better' : 'worse', value: Math.round(v * 10) / 10, mid: f.mid };
      if (f.from > 0 && f.mid > 0 && (prev == null || day(f.due) - prev >= 28)) { prev = day(f.due); m++; ga += f.from / v - 1; ge += f.from / f.mid - 1; }
    });
    return { done: n, inside: inside, response: m >= 3 && ge > 0 ? Math.round(Math.max(0, Math.min(1.3, (ga + 0.02) / (ge + 0.02))) * 100) / 100 : null, last: last };
  }

  var api = { VERSION: VERSION, BLOCK_RATE: BLOCK_RATE, MIN_N: MIN_N, GAP_DAYS: GAP_DAYS, refHr: refHr, efficiency: efficiency, trend: trend, at: at, sorted: sorted, advance: advance, raceTime: raceTime, fade: fade, ready: ready, project: project, check: check, _iso: iso };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ORVIA.athleteModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

    return ORVIA;
  };
  var O = root.ORVIA = root.ORVIA || {}; O.frozen = O.frozen || {};
  O.frozen["A-v8-481"] = { meta: {"name":"A-v8-481","build":"v8-481","files":[{"file":"app/js/engine/evidence.js","sha256":"b561bcac2f89f3519cce8c8353b30e7cfd30129adcca3a268ae7d4eb5b5cf0cf"},{"file":"app/js/engine/performance-zones.js","sha256":"eb0bd4a993d61b11765a09b666fe6614108d49c340e7e345023afa3ac4bf022a"},{"file":"app/js/engine/performance-resolver.js","sha256":"3ce82433aaed1e818d8f994220e9b4d0e3e5ad75282d71b7a45ef46af26e6fd6"},{"file":"app/js/engine/athlete-model.js","sha256":"55f33b0b08bea9dc7096d76452d730def15f3930e68a3d70887e35e13cc9887f"}]}, make: function (env, db) { return make(env || {}, db || {}); } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
