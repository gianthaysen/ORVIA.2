/* ORVIA · Werte in den Räumen (v8-543)
   Liefert je Raum genau das, was am Gegenstand steht: Leitwert, Verlauf, nächste Aktion. Gelesen wird nur aus den vorhandenen
   Messwerten, Einheiten und Einträgen. Nichts wird ergänzt, geglättet oder hochgerechnet. Fehlt etwas, steht das da.
   Zeichnen übernimmt js/basecamp/werte.js, die Wege js/weg.js. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var TAG=864e5,AUSDAUER=['running','cycling','swimming','triathlon','rowing','hiking','walking'];
  /* ---- reine Rechenteile, einzeln geprüft */
  function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function plus(s,n){var d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return iso(d);}
  function montag(s){var d=new Date(s+'T12:00');return plus(s,-((d.getDay()+6)%7));}
  /* n abgeschlossene Wochen plus laufende Woche. Wochen vor der ersten Einheit fehlen, Wochen ohne Einheit danach sind Ruhewochen.
     Einheiten ohne Dauer machen eine Woche unvollständig, sie werden nicht geschätzt. */
  function wochen(liste,heute,n,sport){
    var jetzt=montag(heute),W={},erste=null;
    (liste||[]).forEach(function(a){if(!a||a.status!=='completed')return;var s=a.sportId,t=String(a.startedAt||'').slice(0,10);if(!t||t>heute)return;if(sport?s!==sport:AUSDAUER.indexOf(s)<0)return;
      var m=montag(t),w=W[m]||(W[m]={sek:0,n:0,ohne:0,sport:{}}),d=+a.durationSeconds;if(erste===null||m<erste)erste=m;w.n++;if(d>0){w.sek+=d;w.sport[s]=(w.sport[s]||0)+d;}else w.ohne++;});
    var o=[];for(var i=n;i>=0;i--){var k=plus(jetzt,-7*i),w=W[k];o.push({von:k,bis:plus(k,6),laeuft:i===0,min:erste===null||k<erste?null:Math.round((w?w.sek:0)/60),einheiten:w?w.n:0,ohneDauer:w?w.ohne:0,sport:w?w.sport:{}});}
    return o;}
  root.ORVIA.raumwerte={wochen:wochen,montag:montag,plus:plus};
  if(typeof document==='undefined')return;
  var KZ=root.ORVIA.kennzahl||{},NAME={running:'Laufen',cycling:'Radfahren',swimming:'Schwimmen',gym:'Kraft',triathlon:'Triathlon',rowing:'Rudern',hiking:'Wandern',walking:'Gehen'};
  function dauer(m){m=Math.round(m);var h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+r+' min':''):r+' min';}
  function tag(d,jahr){return new Date(d+'T12:00').toLocaleDateString('de-DE',jahr||d.slice(0,4)!==todayStr().slice(0,4)?{day:'numeric',month:'short',year:'numeric'}:{day:'numeric',month:'short'});}
  function wann(d){var t=todayStr();return d===t?'heute':d===plus(t,-1)?'gestern':tag(d);}
  /* „heute · gemessen": Zeit und Herkunft gehören zusammen */
  function mit(t,id){var h=KZ.herkunft?KZ.herkunft(gm(id)):'';return t&&h?t+' · '+h:t;}
  function gm(id){try{return gmMetric(id);}catch(e){return null;}}
  function reihe(id,tage){return KZ.reihe?KZ.reihe(id,tage).then(function(p){var ab=KZ.tagzahl(todayStr())-tage+1;return p.filter(function(x){return x[0]>=ab;});}):Promise.resolve([]);}
  function einheiten(){try{return listActivitiesUnified(2000)||[];}catch(e){return [];}}
  function zahl(v,s){return v==null?'—':(+v).toLocaleString('de-DE',{maximumFractionDigits:s||0});}
  function zahl1(v){return (+v).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1});}
  function kurz(id,name,einheit,ziel){var m=gm(id);return {name:name,wert:m&&m.value!=null?zahl(m.value):'—',einheit:einheit,wann:m&&m.metricDate?wann(m.metricDate):'',datum:m&&m.metricDate||'',ziel:ziel};}
  /* Nebenwerte ohne Messung stehen als Satz darunter, nicht als Striche */
  function da(L){var f=L.filter(function(x){return x.wert==='—';}).map(function(x){return x.name;});return {neben:L.filter(function(x){return x.wert!=='—';}),hinweis:f.length?f.join(' und ')+': noch keine Messung':''};}
  function verlauf(id,tage,o){return reihe(id,tage).then(function(p){var m=null;if(!p.length){m=gm(id);if(m&&m.value!=null){var t=m.metricDate||todayStr();p=[[KZ.tagzahl(t),+m.value,t]];o.alt=true;}}
      var l=p[p.length-1],e=p[0],d=l&&p.length>1?l[1]-e[1]:null;
      return {id:id,punkte:p,letzter:l||null,delta:d==null?'':(d>0?'+':d<0?'−':'±')+KZ.zahl(id,Math.abs(d))+' seit '+tag(e[2])};});}
  function jaehrlich(n){return n>=365?'12 Monate':n>=180?'6 Monate':n>=90?'3 Monate':n+' Tage';}
  var LEER={vo2max_running:'Noch keine Schätzung. Deine Uhr liefert sie nach einigen Läufen mit Puls.',vo2max_cycling:'Noch keine Schätzung. Sie braucht Fahrten mit Leistungsmesser und Puls.',hrv_ms:'Noch keine Nachtwerte vorhanden.',body_battery:'Noch kein Wert von deiner Uhr.',sleep_duration_min:'Noch keine Nacht aufgezeichnet.'};
  function kurve(id,tage,o){return verlauf(id,tage,o).then(function(v){return Object.assign({wert:v.letzter?KZ.zahl(id,v.letzter[1]):'—',delta:v.delta,datum:v.letzter?v.letzter[2]:'',wann:v.letzter?(o.nacht?mit(v.letzter[2]===todayStr()?'letzte Nacht':'Nacht auf '+tag(v.letzter[2]),id):mit(wann(v.letzter[2]),id)):'',leer:v.letzter?'':LEER[id]||'Noch keine Messung vorhanden.',graf:v.punkte.length>1?{art:'linie',id:id,p:v.punkte,tage:tage}:null},o);});}
  /* ---------------------------------------------------------------- je Raum */
  var zeit={},sportfilter='';
  function ausdauer(){
    var A=einheiten(),w=wochen(A,todayStr(),8,sportfilter||null),v=w.slice(0,8),l=v[7],k=v[6],da=v.filter(function(x){return x.min!=null;}),S={};
    A.forEach(function(a){if(a&&a.status==='completed'&&AUSDAUER.indexOf(a.sportId)>=0)S[a.sportId]=1;});var arten=AUSDAUER.filter(function(s){return S[s];});
    var d=l.min!=null&&k.min!=null?l.min-k.min:null,hat=da.length>0;
    return {name:'Trainingszeit',wert:hat?dauer(l.min||0):'—',delta:d==null?'':(d>0?'+':d<0?'−':'±')+dauer(Math.abs(d))+' zur Vorwoche',wann:hat?tag(l.von)+' bis '+tag(l.bis):'',
      leer:hat?'':'Nach deiner ersten vollen Trainingswoche steht hier dein Umfang.',graf:hat?{art:'wochen',w:v}:null,
      hinweis:[w[8].min?'Diese Woche bisher '+dauer(w[8].min):'',l.ohneDauer?l.ohneDauer+(l.ohneDauer>1?' Einheiten':' Einheit')+' ohne Dauer nicht mitgezählt':''].filter(Boolean).join(' · '),
      filter:arten.length>1?[{id:'',name:'Alle',an:!sportfilter}].concat(arten.map(function(s){return {id:s,name:NAME[s],an:sportfilter===s};})):null,
      los:{text:'Gesamtanalyse öffnen',ziel:'gesamt-ausdauer',weg:true}};}
  function bibliothek(o){
    var w=(o.woche|0),t=todayStr(),von=plus(montag(t),-7*(1+w)),bis=plus(von,6),G={},L=einheiten().filter(function(a){var d=String(a&&a.startedAt||'').slice(0,10);return a&&a.status==='completed'&&d>=von&&d<=bis;});
    L.forEach(function(a){var g=G[a.sportId]||(G[a.sportId]={sek:0,ohne:0,l:[]});if(+a.durationSeconds>0)g.sek+=+a.durationSeconds;else g.ohne++;g.l.push(a);});
    return {art:'archiv',name:tag(von)+' bis '+tag(bis),woche:w,zeilen:Object.keys(G).sort(function(a,b){return G[b].sek-G[a].sek;}).map(function(s){return {id:s,name:NAME[s]||s,wert:G[s].sek?dauer(G[s].sek/60):'ohne Dauer',einheiten:G[s].l.map(function(a){var vm={};try{vm=activityDetailViewModel(a)||{};}catch(e){}return {id:a.clientRecordId||a.id,titel:vm.title||NAME[s]||s,wann:new Date(String(a.startedAt).slice(0,10)+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'short'}),wert:+a.durationSeconds>0?dauer(a.durationSeconds/60):''};})};}),
      leer:L.length?'':'Keine Einheit in dieser Woche.',los:{text:'Alle Aktivitäten',ziel:'verlauf',weg:true},zweit:{text:'Erfolge · Bestzeiten',ziel:'rekorde'}};}
  /* Küche: Übersicht aller fünf Werte, dahinter je Wert Tagesstand, Ziel, Abstand, letzter Eintrag und Verlauf.
     Antippen öffnet immer die Ansicht. Erst „Eigene Menge" öffnet eine Eingabe. */
  function essen(){var E=ORVIA.ernaehrung,Z=E.ziele(),d=todayStr();return {art:'essen',name:'Heute',zeilen:Object.keys(E.ART).map(function(a){var s=E.stand(d,a,Z),e=E.ART[a].e;return {id:a,name:E.ART[a].t,wert:s.summe==null?'':E.text(a,s.summe)+' '+e,ziel:s.ziel==null?'':E.text(a,s.ziel)+' '+e,anteil:s.summe!=null&&s.ziel?Math.min(1,s.summe/s.ziel):null};}),
    hinweis:Z.energie==null?'Für ein Tagesziel fehlen Gewicht, Größe oder Alter im Profil.':'',los:{text:'Wasser hinzufügen',ziel:'wasser-neu'},zweit:{text:'Ziele anpassen',ziel:'ernaehrung-ziele'}};}
  function naehr(a){var E=ORVIA.ernaehrung,A=E.ART[a],n=zeit['n_'+a]||30,s=E.stand(todayStr(),a),R=E.reihe(a,n),P=R.filter(function(x){return x.v!=null;}).map(function(x){return [KZ.tagzahl(x.tag),x.v/A.f,x.tag];}),offen=n-P.length;
    return {art:'naehr',naehr:a,name:s.summe==null?A.t:'Heute',wert:s.summe==null?'—':E.text(a,s.summe),einheit:s.summe==null?'':A.e,datum:todayStr(),ziel:s.summe==null?'':a+'-verlauf',leer:s.summe==null?'Heute noch kein Eintrag.':'',delta:E.restText(s),letzter:s.summe==null?'':E.letzterText(s),
      graf:P.length>1?{art:'linie',id:a,p:P,tage:n,farbe:a==='wasser'?'kalt':'',luecke:1.5,fmt:function(v){return E.text(a,Math.round(v*A.f));},einheit:A.e}:null,grafname:P.length>1?'Verlauf'+(offen?' · '+offen+(offen===1?' Tag':' Tage')+' ohne Eintrag':''):'',verlaufleer:P.length>1?'':'Ab zwei eingetragenen Tagen entsteht hier ein Verlauf.',
      spannen:[[7,'7 Tage'],[30,'30 Tage'],[90,'3 Monate']].map(function(x){return {n:x[0],name:x[1],an:x[0]===n};}),schnell:A.schnell.map(function(m){return {m:m,name:'+ '+m+' '+(a==='wasser'?'ml':A.e)};}),
      los:{text:'Eigene Menge',ziel:a+'-neu'},zweit:{text:'Summe korrigieren',ziel:a+'-summe'},dritt:{text:'Verlauf',ziel:a+'-verlauf'}};}
  var RAUM={
    galerie:{titel:'Performance Lab',sichten:[['rad','Rad'],['laufen','Laufen'],['ausdauer','Ausdauer']],
      hole:function(o){if(o.sicht==='ausdauer')return ausdauer();var r=o.sicht==='rad',id=r?'vo2max_cycling':'vo2max_running',n=zeit[id]||180;
        return kurve(id,n,Object.assign({name:r?'VO₂max Radfahren':'VO₂max Laufen',einheit:'ml/kg/min',ziel:r?'vo2rad-verlauf':'vo2lauf-verlauf',grafname:'Verlauf · '+jaehrlich(n),
          los:{text:'Verlauf und Quelle',ziel:r?'vo2rad-verlauf':'vo2lauf-verlauf'}},da(r?[kurz('cycling_ftp','FTP','W','leistung'),kurz('acute_load','Trainingslast','','last')]:[kurz('acute_load','Trainingslast','','last'),kurz('endurance_score','Ausdauerwert','','ausdauerwert')])));}},
    kueche:{titel:'Ernährung',sichten:[['alles','Übersicht'],['wasser','Flüssigkeit'],['protein','Protein'],['energie','Energie'],['kh','Kohlenhydrate'],['fett','Fett']],hole:function(o){return o.sicht==='alles'?essen():naehr(o.sicht);}},
    bad:{titel:'Gewicht',hole:function(){var R=ORVIA.gewicht&&ORVIA.gewicht.reihe?ORVIA.gewicht.reihe():[],t=todayStr(),l=R[R.length-1],ab=plus(t,-89),S=R.filter(function(e){return e.date>=ab;}),P;if(l&&!S.length)S=[l];
        P=S.map(function(e){return [KZ.tagzahl(e.date),e.kg,e.date];});var d0=l&&P.length>1?Math.round((l.kg-P[0][1])*10)/10:null;
        return {name:l&&l.date!==t?'Letzte Messung':'Gewicht',wert:l?zahl1(l.kg):'—',einheit:l?'kg':'',delta:d0==null?'':(d0>0?'+':d0<0?'−':'±')+zahl(Math.abs(d0),1)+' kg seit '+tag(P[0][2]),wann:l?wann(l.date):'',quelle:l?ORVIA.gewicht.quelle[l.source]:'',ziel:l?'gewicht-verlauf':'',leer:l?'':'Noch kein Gewicht erfasst.',
          graf:P.length?{art:'linie',id:'gewicht',p:P,tage:90,farbe:'kalt',einheit:'kg'}:null,grafname:P.length>1?'Verlauf · 3 Monate':'',los:{text:'Gewicht eintragen',ziel:'gewicht-neu'},zweit:l?{text:'Verlauf',ziel:'gewicht-verlauf'}:null,dritt:{text:'Körperanalyse',ziel:'gesamt-koerper',weg:true}};}},
    wohnen:{titel:'Energie',mitte:true,hole:function(){var m=gm('body_battery'),v=m&&m.value!=null?+m.value:null;return {art:'bogen',name:'Body Battery',wert:v==null?'—':zahl(v),datum:m&&m.metricDate||'',wann:v==null?'':mit(wann(m.metricDate||todayStr()),'body_battery'),ziel:'batterie',anteil:v==null?null:Math.max(0,Math.min(1,v/100)),leer:v==null?LEER.body_battery:'',neben:da([kurz('stress_avg','Stress','','stress'),kurz('training_readiness','Bereitschaft','','bereitschaft')]).neben,los:{text:'Erholung · Sauna',ziel:'erholung',weg:true},zweit:{text:'Verlauf',ziel:'batterie'}};}},
    schlafen:{titel:'Schlaf',mitte:true,hole:function(){var m=gm('sleep_duration_min'),d=m&&m.metricDate,s=function(x){var q=gm('sleep_'+x+'_min');return q&&q.metricDate===d&&q.value!=null?+q.value:null;},P={deep:s('deep'),light:s('light'),rem:s('rem'),awake:s('awake')};
        var o={art:'nacht',datum:d||'',name:'Schlafdauer',wert:m&&m.value!=null?KZ.zahl('sleep_duration_min',+m.value):'—',wann:d?mit(d===todayStr()?'letzte Nacht':'Nacht auf '+tag(d),'sleep_duration_min'):'',ziel:'schlaf-verlauf',phasen:P,stufen:null,leer:m&&m.value!=null?'':LEER.sleep_duration_min,neben:da([kurz('hrv_ms','HRV','ms','hrv'),kurz('resting_hr','Ruhepuls','bpm','ruhepuls')]).neben,los:{text:'Nacht im Detail',ziel:'schlaf-verlauf'}};
        if(!d||typeof gmSeriesFetch!=='function')return o;return Promise.race([gmSeriesFetch('sleep_stages',d,d),new Promise(function(r){setTimeout(function(){r(null);},2500);})]).then(function(z){var q=(z||[]).filter(function(x){return x.metric_date===d;})[0];if(q&&Array.isArray(q.points)&&q.points.length)o.stufen=q.points;return o;}).catch(function(){return o;});}},
    sauna:{titel:'Erholung',mitte:true,hole:function(){return kurve('hrv_ms',7,Object.assign({name:'HRV',einheit:'ms',ziel:'hrv',grafname:'Verlauf · 7 Nächte',nacht:true,los:{text:'Energie ansehen',ziel:'energie',weg:true},zweit:{text:'Gesamtanalyse öffnen',ziel:'gesamt-erholung',weg:true}},da([kurz('resting_hr','Ruhepuls','bpm','ruhepuls'),kurz('sleep_score','Schlafwert','','schlaf-verlauf')])));}},
    bibliothek:{titel:'Archiv',hole:bibliothek}
  };
  /** hole(ort, {sicht, woche}) → Beschreibung der Anzeige. Wirft nie, Fehler stehen als Text im Ergebnis. */
  root.ORVIA.raumwerte.hole=function(ort,o){var R=RAUM[ort];if(!R)return Promise.resolve(null);o=o||{};var s=R.sichten?(R.sichten.some(function(x){return x[0]===o.sicht;})?o.sicht:R.sichten[0][0]):null;
    var kopf={ort:ort,titel:R.titel,mitte:!!R.mitte,sicht:s,sichten:R.sichten?R.sichten.map(function(x){return {id:x[0],name:x[1]};}):null};
    return Promise.resolve().then(function(){return R.hole({sicht:s,woche:o.woche||0});}).then(function(m){return Object.assign(kopf,m);}).catch(function(e){try{console.error('[Raumwerte]',e);}catch(_){}return Object.assign(kopf,{fehler:true,leer:'Die Werte konnten nicht geladen werden.'});});};
  root.ORVIA.raumwerte.titel=function(ort){return RAUM[ort]?RAUM[ort].titel:'';};
  root.ORVIA.raumwerte.spanne=function(ort,sicht,tage){if(ort==='kueche'){zeit['n_'+sicht]=tage;return;}zeit[sicht==='rad'?'vo2max_cycling':'vo2max_running']=tage;};
  root.ORVIA.raumwerte.sport=function(s){sportfilter=s||'';};
  root.ORVIA.raumwerte.leere=function(){zeit={};sportfilter='';};
  root.ORVIA.raumwerte.text={dauer:dauer,tag:tag,wann:wann,jaehrlich:jaehrlich};
})(typeof window!=='undefined'?window:globalThis);
