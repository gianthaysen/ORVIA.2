/* ORVIA · KI · Zielentwurf mit dem vorhandenen Planer prüfen und speichern
   Die Phasen und die erste Woche rechnet der Planer der App. Für die Vorschau wird das Profil kurz ausgetauscht und danach exakt wiederhergestellt. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{};if(typeof document==='undefined')return;
  function M(){return O.profileModel;}
  var ROLLE={haupt:1,neben:2,lang:4};
  function eingabe(g){return {title:g.titel,category:g.kategorie,description:'',priority:ROLLE[g.rolle]||2,timeHorizon:g.horizont==='open'?(g.datum?'mid':'open'):g.horizont,targetDate:g.datum||null,sports:g.sport==='triathlon'?['swimming','cycling','running']:g.sport?[g.sport]:[],targetValue:g.wert!=null&&(g.einheit==='s'||g.einheit==='W')?g.wert:null,unit:g.einheit==='s'?'s':g.einheit||null,metricType:g.messart||null,
    categoryData:Object.assign({ort:g.ort||null,quelle:'gespraech',wunsch:g.zitat},g.operator?{zielOperator:g.operator}:{},g.jahr&&!g.datum?{wunschjahr:g.jahr}:{},!g.stuetzt&&g.wert!=null?{zielwert:g.wert,zieleinheit:g.einheit}:{})};}
  function aktive(){return listGoals().filter(function(g){return g.status==='active';});}
  /** Rollen vorschlagen und die eine Frage finden, die den Plan wirklich ändert */
  function ordne(L){
    var da=aktive(),haupt=da.filter(function(g){return g.priority===1;})[0]||null,mitTermin=L.filter(function(g){return g.datum;});
    L.forEach(function(g){var t=O.kiZiel.treffer(g,da);g.bestand=t?t.id:null;if(!g.rolle)g.rolle=t?({1:'haupt',2:'neben',3:'neben',4:'lang'})[t.priority]:(!g.datum&&g.horizont==='long'||g.kategorie==='ironman'&&!g.datum)?'lang':(!haupt&&g===mitTermin[0])||(!haupt&&!mitTermin.length&&g===L[0])?'haupt':'neben';});
    var krumm=L.filter(function(g){return g.zeitUnklar;})[0];if(krumm)return {art:'zeit',ziel:krumm,text:'„'+krumm.zeitUnklar.roh+'“ ist keine eindeutige Zeit, eine Stunde hat 60 Minuten. Welche Zielzeit meinst du?',wahl:krumm.zeitUnklar.wahl.concat([['Ohne Zielzeit','ohne']])};
    var fehltDatum=L.filter(function(g){return g.offen.indexOf('datum')>=0&&!g.datum&&!g.ohneTermin;})[0];if(fehltDatum)return {art:'datum',ziel:fehltDatum,text:(fehltDatum.monat?'An welchem Tag im '+O.kiSprache.MONATE[fehltDatum.monat-1].replace(/^./,function(c){return c.toUpperCase();}):'Wann')+' ist der '+fehltDatum.name+'?',wahl:[['Noch kein Termin','ohne']]};
    var neu=mitTermin.filter(function(g){return !g.bestand&&!g.rolleFest;})[0],hd=haupt&&(haupt.targetDate||null);
    if(neu&&haupt&&L.every(function(g){return g.bestand!==haupt.id;})&&(!hd||Math.abs(Date.parse(hd)-Date.parse(neu.datum))<112*864e5))return {art:'vorrang',ziel:neu,haupt:haupt,text:'Welches Ziel soll Vorrang haben, wenn sich die Vorbereitungen überschneiden?',wahl:[[neu.name+(neu.ort?' '+neu.ort:''),'neu'],[haupt.title,'alt']]};
    return null;
  }
  function mitEntwurf(L,f){                     /* Profil austauschen, rechnen, wiederherstellen */
    var sicher={},felder=['goals','primaryGoal','primaryGoalLabel','secondaryGoals','raceDate','hmTargetMin','updatedAt','planImpact','weekPlan','_planWishes','performance'],speichern=root.saveProfile;
    felder.forEach(function(k){sicher[k]=Object.prototype.hasOwnProperty.call(PROFILE,k)?JSON.stringify(PROFILE[k]):undefined;});
    root.saveProfile=function(){};try{PROFILE.goals=setze(JSON.parse(JSON.stringify(listGoals())),L);applyLegacyProjection();try{_runWeekMemo=null;_goalCache=null;}catch(e){}return f();}
    finally{felder.forEach(function(k){if(sicher[k]===undefined)delete PROFILE[k];else PROFILE[k]=JSON.parse(sicher[k]);});root.saveProfile=speichern;try{_runWeekMemo=null;_goalCache=null;}catch(e){}}
  }
  function setze(Z,L){L.forEach(function(g){var e=eingabe(g);if(g.rolle==='haupt')Z=Z.map(function(x){return x.status==='active'&&x.priority===1&&x.id!==g.bestand?Object.assign({},x,{priority:2}):x;});
    if(g.bestand)Z=M().updateGoal(Z,g.bestand,patch(Z,g,e));else{e.id=g.id;Z=M().addGoal(Z,e);}});return Z;}
  function patch(Z,g,e){var alt=Z.filter(function(x){return x.id===g.bestand;})[0]||{},p={priority:e.priority,categoryData:Object.assign({},alt.categoryData,e.categoryData)};if(e.targetDate)p.targetDate=e.targetDate;if(e.targetValue!=null){p.targetValue=e.targetValue;p.metricType=e.metricType;p.unit=e.unit;}if(e.targetDate||e.targetValue!=null)p.title=e.title;return p;}
  function unterschied(g){if(!g.bestand)return null;var a=aktive().filter(function(x){return x.id===g.bestand;})[0];if(!a)return null;var o=[];if(g.datum&&a.targetDate!==g.datum)o.push('Termin: '+(a.targetDate?O.kiSprache.datumText(a.targetDate):'offen')+' → '+O.kiSprache.datumText(g.datum));if(g.einheit==='s'&&a.targetValue!==g.wert)o.push('Zielzeit: '+(a.targetValue?O.kiZiel.hms(a.targetValue):'offen')+' → '+(g.operator==='<'?'unter ':'')+O.kiZiel.hms(g.wert));if(a.priority!==ROLLE[g.rolle])o.push('Rang: '+(a.priority===1?'Hauptziel':'Nebenziel')+' → '+(g.rolle==='haupt'?'Hauptziel':'Nebenziel'));return {titel:a.title,aenderungen:o};}
  function leistung(){try{var p=O.performanceResolver.resolveAll(PROFILE,{today:todayStr(),activities:O.activityStore.listActivities()});return p&&p.sports&&p.sports.running||null;}catch(e){return null;}}
  /** Was ist belegt, was ist Wunsch, was ist Prognose, was deckt der Plan ab? */
  function lage(g){
    var o={wunsch:g.titel,stand:null,prognose:null,offen:[]},km={half_marathon:21.0975,marathon:42.195,'10k':10,'5k':5}[g.kategorie];if(!km){o.offen.push(g.stuetzt?'Für dieses Ziel rechnet ORVIA noch keine Prognose.':'Dieses Ziel speichere ich als Entwurf mit deinem Wortlaut. Der Planer leitet daraus noch kein Training ab.');return o;}
    var p=leistung();if(!p||p.ok!==true){o.offen.push('Für eine Prognose fehlt ein aktueller Wettkampf oder ein Testlauf. Aus deiner Wunschzeit leite ich keine Trainingsbereiche ab.');return o;}
    var v=gmGoalForecastView(p,{distanceKm:km,targetMin:g.einheit==='s'?g.wert/60:null},null);if(!v||!v.ok){o.offen.push('Deine vorhandenen Läufe reichen für eine Prognose über diese Distanz noch nicht aus.');return o;}
    var h=function(m){return O.kiZiel.hms(Math.round(m)*60);};o.prognose={von:h(v.optimistic),mitte:h(v.realistic),bis:h(v.cautious),erreichbar:v.reachable||null};var q=p.path||p.source||{};o.stand={text:q.label||q.detail||'letzte belastbare Leistung aus deinen Läufen',datum:q.date||p.asOf||null};return o;
  }
  /** Phasen, Meilensteine und erste Woche, vom Planer mit dem Entwurf gerechnet */
  function pruefe(L){
    return mitEntwurf(L,function(){var s=null,w=null,G=null,o={phasen:[],woche:null,umfang:null,fehlt:[]};
      try{s=gmSeasonNow();}catch(e){}if(s)o.phasen=s.phases.map(function(p){return {name:p.n,von:p.from||null,bis:p.to||null,text:p.d||'',jetzt:!!p.on};});
      try{w=gmPlanForOffset(1);}catch(e){}if(w&&w.days&&w.days.some(function(d){return d.length;})){var off=1,k=O.kiPlan.kontext(off);o.woche={tage:k.tage,woche:k.woche,minuten:Math.round(O.kiWoche.summe(k,k.tage)),k:k};}
      try{G=gmRaceGap();if(G)o.umfang={wochen:G.weeks,spitze:G.peakKm,lang:G.longKm,ueblich:G.needKm,ueblichLang:G.needLong,ok:G.ok&&!G.late};}catch(e){}
      if(!(PROFILE.sports||[]).length)o.fehlt.push('Welche Sportarten du trainieren willst');var c=O.profileModel.effectiveTrainingConfig(PROFILE);if(!(c.availableDayIdx||[]).length)o.fehlt.push('An welchen Tagen du Zeit hast');if(!o.phasen.length&&L.some(function(g){return g.rolle==='haupt';}))o.fehlt.push('Ein Termin für dein Hauptziel');return o;});
  }
  /** Ziele speichern, wahlweise mit bestätigter erster Woche. Gelingt ganz oder gar nicht. */
  function speichere(L,o){
    var da=listGoals(),vor=JSON.stringify(da),imp=JSON.stringify(PROFILE.planImpact||null);
    if(L.every(function(g){return g.id&&da.some(function(x){return x.id===g.id;});}))return Promise.resolve({ok:true,schon:true});
    try{commitGoals(setze(JSON.parse(vor),L),'add');}catch(e){PROFILE.goals=JSON.parse(vor);try{_profileSave(['goals']);}catch(x){}return Promise.resolve({ok:false,grund:'ziel'});}
    var zurueck=function(g){PROFILE.goals=JSON.parse(vor);PROFILE.planImpact=JSON.parse(imp)||undefined;_profileSave(['goals']);O.kiPlan.neuZeichnen(1);return {ok:false,grund:g};};
    var liegt=null;try{liegt=JSON.parse(localStorage.getItem('orvia_profile_v1')||'null');}catch(e){}if(!liegt||!(liegt.goals||[]).length)return Promise.resolve(zurueck('speicher_voll'));
    if(!o||!o.plan){PROFILE.planImpact=M().bundlePlanImpact(PROFILE.planImpact,'Ziel im Gespräch gespeichert, Plan unverändert',['primaryGoal']);PROFILE.planImpact.userDecision='keep';PROFILE.planImpact.pending=false;saveProfile();return Promise.resolve({ok:true});}
    return Promise.resolve().then(function(){try{_runWeekMemo=null;_goalCache=null;}catch(e){}var k=O.kiPlan.kontext(1),r=O.kiWoche.plane(Object.assign({},k,{vorgaben:{},long:null})),z=O.kiGespraech.beginne(k.woche);
      var v=r.varianten[0]||{tage:k.tage,aenderungen:[]};v={tage:k.tage,aenderungen:[]};return O.kiPlan.uebernimm(z,v,k,'ziel-'+L.map(function(g){return g.id;}).join('+'));}).then(function(r){if(!r.ok)return zurueck(r.grund);if(PROFILE.planImpact)PROFILE.planImpact.pending=false;saveProfile();return {ok:true,plan:true};},function(e){console.warn('[ORVIA] Zielübernahme',e);return zurueck('plan');});
  }
  /** „Bin ich noch auf Kurs?“ Nur was belegt ist. */
  function kurs(){
    var g=O.kiEinheit.hauptziel();if(!g)return {saetze:['Du hast noch kein Hauptziel. Leg eines an, dann kann ich den Kurs beurteilen.'],offen:[]};var S=[],F=[];
    if(g.wochen!=null)S.push('Bis zu deinem Ziel „'+g.titel+'“ sind es noch '+g.wochen+(g.wochen===1?' Woche.':' Wochen.'));
    try{var H=_trainHistory(),w=H&&H.weeksKm||[];if(w.length>=4){var a=(w[0]+w[1]+w[2]+w[3])/4,b=w.slice(4,8),c=b.length===4?(b[0]+b[1]+b[2]+b[3])/4:null;S.push('In den letzten vier Wochen bist du im Schnitt '+fmtDe(Math.round(a*10)/10)+' km gelaufen'+(c!=null?', in den vier Wochen davor '+fmtDe(Math.round(c*10)/10)+' km':'')+'.');}}catch(e){}
    try{var G=gmRaceGap();if(G)S.push('Der Plan führt auf bis zu '+fmtDe(G.peakKm)+' km pro Woche und einen langen Lauf von '+fmtDe(G.longKm)+' km.'+(G.ok&&!G.late?'':' Üblich für diese Distanz sind '+fmtDe(G.needKm)+' km und '+fmtDe(G.needLong)+' km.'));}catch(e){}
    var z=(listGoals().filter(function(x){return x.id===g.id;})[0]||{}),l=lage({kategorie:z.category,titel:z.title,einheit:z.targetValue?'s':null,wert:z.targetValue,stuetzt:true});if(l.prognose)S.push('Deine aktuelle Prognose liegt zwischen '+l.prognose.von+' und '+l.prognose.bis+'.');F=F.concat(l.offen);F.push('Eine Erfolgswahrscheinlichkeit nenne ich nicht. Dafür gibt es keine belastbare Grundlage.');return {saetze:S,offen:F,ziel:g};
  }
  O.kiZielweg={ordne:ordne,pruefe:pruefe,speichere:speichere,unterschied:unterschied,lage:lage,kurs:kurs,eingabe:eingabe};
})(window);
