/* ORVIA · KI · Briefing vor einer Einheit
   Erklärt eine geplante Einheit aus dem, was im Plan steht: Aufbau, Zweck, Lage in der Woche. Was fehlt, wird benannt.
   baue(q) → {id, revision, kopf, saetze:[...], aufbau:[{text,menge}], warum:[...], achten:[{text,herkunft}], geaendert:[...], luecken:[...]}
     q: {occ, revision, einheit, art, minuten, geschaetzt, ablauf:[{k,n,u,reps,text}]|null, einheitText, zweck, ziel, phase, davor, danach, ziele:{puls,watt,rpe}, tagesform, rueck, aenderung, zeit}
   REIN: kein DOM, keine Uhr, kein Speicher. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var ZWECK={easy:'Die Einheit dient deiner Grundlagenausdauer.',long:'Der lange Lauf gewöhnt dich an die Dauer deines Ziels.',tempo:'Du übst, ein zügiges Tempo gleichmäßig zu halten.',interval:'Kurze schnelle Abschnitte setzen einen Reiz für deine maximale Sauerstoffaufnahme.',bike:'Lockeres Radfahren bringt Ausdauer mit wenig Belastung für die Beine.',bike_hard:'Kräftige Abschnitte setzen einen Reiz für deine Leistung auf dem Rad.',swim:'Schwimmen schult Technik und Ausdauer und entlastet die Beine.',gym:'Krafttraining stabilisiert und ergänzt dein Ausdauertraining.',gym_leg:'Beinkraft macht dich belastbarer und ökonomischer.',mob:'Beweglichkeit und Erholung stehen im Vordergrund.',race:'Heute ist Wettkampf.'};
  var RUF={easy:'Du solltest dich unterhalten können. Lauf lieber zu langsam als zu schnell.',long:'Beginne bewusst ruhig. Trinken und Verpflegung vorher einplanen.',tempo:'Zügig, aber kontrolliert. Das letzte Drittel soll noch gleichmäßig gelingen.',interval:'Alle Wiederholungen ähnlich schnell. In den Pausen wirklich locker werden.',bike:'Lockerer Tritt mit wenig Druck. Lange Anstiege sparsam angehen.',bike_hard:'Halte die Leistung über alle Abschnitte ähnlich.',swim:'Ruhige Wasserlage vor Tempo. Pausen am Rand gehören dazu.',gym:'Saubere Ausführung vor Gewicht. Aufwärmsätze zählen nicht als Arbeitssätze.',gym_leg:'Saubere Ausführung vor Gewicht. Ein schwerer Beintag direkt vor einem harten Lauf ist ungünstig.',mob:'Ohne Anstrengung, ruhig atmen.',race:'Vertraute Ausrüstung und vertraute Verpflegung.'};
  function de(n){return (Math.round(n*100)/100).toLocaleString('de-DE');}
  function menge(s){var u=s.u==='km'&&s.n<1?[Math.round(s.n*1000),'m']:[s.n,s.u];return (s.reps>1?s.reps+' × ':'')+de(u[0])+' '+u[1];}
  function summe(L,u){return L.reduce(function(a,s){return a+(s.u===u?s.n*(s.reps||1):0);},0);}
  function baue(q){
    var e=q.einheit,k=q.art,L=[],A=(q.ablauf||[]).map(function(s){return {text:s.text,menge:menge(s),k:s.k,n:s.n,u:s.u,reps:s.reps||1};}),S=[],w=[],a=[],g=[],kopf=(q.umfang?q.umfang+' ':'')+e.l;
    /* Ablauf nur zeigen, wenn er zum Umfang passt */
    if(A.length&&q.minuten&&A.every(function(s){return s.u==='min';})){var sm=summe(q.ablauf,'min');if(Math.abs(sm-q.minuten)>.5&&!q.geschaetzt){L.push('Die Abschnitte ergeben '+de(sm)+' Minuten, geplant sind '+de(q.minuten)+'. Bitte prüf die Einheit im Plan.');A=[];}}
    var wann=q.heute?'Heute':q.wann;
    var kurz={Laufen:{easy:'lockeres Laufen',long:'ein langer Lauf',tempo:'ein Tempolauf',interval:'Intervalle'}[k]||e.l,Rad:k==='bike_hard'?'Intervalle auf dem Rad':'lockeres Radfahren',Schwimmen:'Schwimmen',Gym:'Krafttraining','Mobilität':'Mobilität'}[e.t]||e.l;
    var mehrzahl=!!q.minuten&&!q.geschaetzt||/km$|m$/.test(q.umfang||'');
    S.push(wann+(e.race?' ist dein Wettkampf.':q.umfang?' steh'+(mehrzahl?'en ':'t ')+(q.umfang.replace(/ min$/,' Minuten'))+' '+kurz+' an.':' steht '+kurz+' an.'));
    if(A.length===3&&A.every(function(s){return s.reps===1;})&&A[0].u===A[1].u&&A[1].u===A[2].u){var tu={Laufen:'läufst',Rad:'fährst',Schwimmen:'schwimmst'}[e.t]||'machst';S.push('Du beginnst mit '+A[0].menge.replace(/ min$/,' Minuten')+' '+({Laufen:'Einlaufen',Rad:'Einfahren',Schwimmen:'Einschwimmen'}[e.t]||'Aufwärmen')+', '+tu+' '+A[1].menge.replace(/ min$/,' Minuten')+' '+(k==='tempo'?'zügig':'gleichmäßig')+' und lässt die letzten '+A[2].menge.replace(/ min$/,' Minuten')+' ruhig ausklingen.');}
    else if(A.length>1)S.push('Aufbau: '+A.map(function(s){return s.menge+' '+s.text;}).join(', ')+'.');
    var z=q.zweck?'Die Einheit dient '+(/^(dein|der|dem|zur|zum)/i.test(q.zweck)?q.zweck:'deiner '+q.zweck)+'.':ZWECK[k]||null;if(z)S.push(z);
    if(!A.length&&!e.race)L.push('Im Plan steht kein genauer Ablauf, nur der Umfang.');
    /* Warum gerade jetzt */
    if(q.ziel)w.push('Ziel: '+q.ziel.titel+(q.ziel.wochen!=null?', noch '+q.ziel.wochen+(q.ziel.wochen===1?' Woche':' Wochen'):'')+'.');
    if(q.phase)w.push('Phase: '+q.phase+'.');if(q.davor)w.push('Davor: '+q.davor.wann+' '+q.davor.titel+(q.davor.hart?' (fordernd)':'')+'.');if(q.danach)w.push('Danach: '+q.danach.wann+' '+q.danach.titel+(q.danach.hart?' (fordernd)':'')+'.');
    if((k==='easy'||k==='bike'||k==='swim')&&(q.davor&&q.davor.hart||q.danach&&q.danach.hart))w.push('Deshalb locker: Rund um '+(q.danach&&q.danach.hart?'„'+q.danach.titel+'“':'„'+q.davor.titel+'“')+' brauchst du frische Beine.');
    /* Worauf achten: höchstens zwei Hinweise, dazu vorhandene Zielbereiche mit Herkunft */
    if(RUF[k]&&!q.rufAus)a.push({text:RUF[k],herkunft:null});
    var Z=q.ziele||{};if(Z.rpe)a.push({text:'Anstrengung '+Z.rpe+' von 10',herkunft:'Vorgabe der Einheit'});if(Z.puls)a.push({text:'Puls '+Z.puls+(/bpm/.test(Z.puls)?'':' bpm'),herkunft:Z.pulsQuelle||'berechnet'});if(Z.watt)a.push({text:'Leistung '+Z.watt+' W',herkunft:Z.wattQuelle||'berechnet'});
    if(!Z.puls&&!Z.watt&&(e.t==='Laufen'||e.t==='Rad'))L.push('Kein Zielbereich für '+(e.t==='Rad'?'Leistung':'Puls')+': Dafür fehlt eine aktuelle Messung.');
    /* Was hat sich geändert */
    if(q.aenderung)g.push(q.aenderung);if(e.gekuerzt)g.push('Gekürzt von '+Math.round(e.gekuerzt.von)+' auf '+Math.round(e.gekuerzt.auf)+' Minuten, weil du an diesem Tag nicht mehr Zeit hast.');if(e.intensityAdjusted&&e.insteadOf)g.push('Leichter als geplant: ursprünglich „'+e.insteadOf+'“.');if(e.absenceAdjusted)g.push('Wegen deiner Angaben zu Krankheit oder Beschwerden angepasst.');
    if(q.tagesform)a.push({text:q.tagesform.text,herkunft:q.tagesform.herkunft});if(q.rueck)a.push({text:q.rueck,herkunft:'deine letzte Rückmeldung'});
    if(q.zeit!=null)g.push('Verfügbare Zeit an diesem Tag: '+q.zeit+' Minuten.');
    return {id:q.occ,revision:q.revision,kopf:kopf,saetze:S,aufbau:A,warum:w,achten:a.slice(0,5),geaendert:g,luecken:L,umfang:q.umfang||null};
  }
  root.ORVIA.kiBriefing={baue:baue,ZWECK:ZWECK};if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiBriefing;
})(typeof globalThis!=='undefined'?globalThis:this);
