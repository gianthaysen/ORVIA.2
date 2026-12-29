/* ORVIA · Heute als Baukasten (v8-543)
   Die Tagesform steht immer ganz oben und ist nicht veränderbar. Alle anderen Karten lassen sich verschieben, ausblenden und ergänzen.
   Die vorhandenen Karten werden nicht umgebaut: Reihenfolge und Sichtbarkeit liegen in einem eigenen Stil,
   der jedes Neuzeichnen durch Abgleich, Tageswechsel oder Darstellungsstufe übersteht.
   Gespeichert wird je Konto und Stufe nur auf diesem Gerät. Die bisherige Anordnung wird übernommen, nicht gelöscht. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* ---- reine Rechenteile, einzeln geprüft */
  var FEST=['tagesform','empfehlung','training','woche','checkin','batterie','werkzeuge'];
  function saeubern(liste,bekannt){var s={},o=[];(Array.isArray(liste)?liste:[]).forEach(function(x){if(typeof x==='string'&&bekannt[x]&&!s[x]){s[x]=1;o.push(x);}});return o;}
  /* alte Liste (nur Module) → neue Liste (alles). neu: Karten, die einmalig dazukommen */
  function uebernehmen(alt,bekannt,neu){var o=FEST.concat(Array.isArray(alt)?alt:[]);(neu||[]).forEach(function(p){if(o.indexOf(p[0])<0){var i=o.indexOf(p[1]);o.splice(i<0?o.length:i+1,0,p[0]);}});return saeubern(o,bekannt);}
  function versetzt(liste,id,vor){var o=liste.filter(function(x){return x!==id;}),i=vor==null?o.length:o.indexOf(vor);o.splice(i<0?o.length:i,0,id);return o;}
  /* Tagesform: immer die erste Karte, egal was gespeichert ist */
  function oben(liste){return ['tagesform'].concat(liste.filter(function(x){return x!=='tagesform';}));}
  root.ORVIA.heute={FEST:FEST,oben:oben,saeubern:saeubern,uebernehmen:uebernehmen,versetzt:versetzt};
  if(typeof document==='undefined'||typeof root.renderModules!=='function')return;
  var tab=document.getElementById('tab-heute');if(!tab)return;
  var ruhig=root.matchMedia('(prefers-reduced-motion: reduce)');
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  /* ---------------------------------------------------------------- Karten im Bestand */
  var STELLE={tagesform:'#command .hero-top',empfehlung:'#command .hero .reco',training:'#command .orb-training',woche:'#sun-home',werkzeuge:'#pl-today',batterie:'#command .batt',checkin:'#checkinCompact,#checkinCard'};
  var NAME={tagesform:['Tagesform','Bereitschaft auf einen Blick','Heute'],empfehlung:['Empfehlung','Was heute sinnvoll ist','Heute'],training:['Heutiges Training','Einheit ansehen und starten','Heute'],woche:['Deine Woche','Sieben Tage im Überblick','Heute'],checkin:['Morgen-Check-in','Schlaf, Gefühl, Beschwerden','Heute'],batterie:['Body Battery','Energie über den Tag','Erholung'],werkzeuge:['Rückblick und Werkzeuge','Wochenrückblick, Rechner, Ziele','Übersicht']};
  /* neue Kacheln. m: Kennzahl mit Verlauf · bild: Platz im Haus · ziel: Kennung aus js/weg.js */
  var KACHEL={
    vo2lauf:{t:'VO₂max Laufen',d:'Aktueller Wert und Verlauf',m:'vo2max_running',g:'Leistung',n:180},vo2rad:{t:'VO₂max Radfahren',d:'Aktueller Wert und Verlauf',m:'vo2max_cycling',g:'Leistung',n:180},
    ftp:{t:'FTP Radfahren',d:'Schwellenleistung',m:'cycling_ftp',e:' W',ziel:'leistung',g:'Leistung',n:180},
    hrv:{t:'HRV',d:'Nachtwert und Verlauf',m:'hrv_ms',g:'Erholung',n:14},ruhepuls:{t:'Ruhepuls',d:'Nachtwert und Verlauf',m:'resting_hr',g:'Erholung',n:14},schlaf:{t:'Schlaf',d:'Dauer der letzten Nacht',m:'sleep_duration_min',g:'Erholung',n:14},stress2:{t:'Stress',d:'Tagesmittel',m:'stress_avg',ziel:'stress',g:'Erholung',n:14},
    bereitschaft2:{t:'Readiness',d:'Trainingsbereitschaft von Garmin',m:'training_readiness',ziel:'bereitschaft',g:'Erholung',n:14},belastung2:{t:'Trainingsbelastung',d:'Akute Belastung und Verlauf',m:'acute_load',ziel:'last',g:'Leistung',n:30},
    gewicht2:{t:'Gewicht',d:'Letzter Eintrag und Verlauf',hole:gewicht,ziel:'gewicht',g:'Körper'},protein:{t:'Protein',d:'Heute eingetragen, mit Tagesziel',hole:protein,ziel:'protein-neu',g:'Körper'},wasser:{t:'Flüssigkeit',d:'Heute eingetragen',hole:wasser,ziel:'wasser-neu',g:'Körper'},
    aktivitaeten:{t:'Aktivitäten',d:'Deine letzte Einheit',hole:letzte,ziel:'aktivitaeten',g:'Übersicht'},labor:{t:'Performance Lab',d:'VO₂max, FTP und Ausdauer',bild:'galerie',ziel:'lab',g:'Basecamp'},meilensteine:{t:'Meilensteine',d:'Deine nächsten Stufen',bild:'medaillen',ziel:'meilensteine',g:'Basecamp'},
    analyse:{t:'Analyse',d:'Entwicklung und Zusammenhänge',bild:'wohnen',ziel:'analyse',g:'Basecamp'},lab:{t:'Galerie',d:'Performance Lab und Erfolge',bild:'galerie',ziel:'lab',raum:'galerie',g:'Basecamp'},erholung:{t:'Wohnen',d:'Energie',bild:'sofa',ziel:'energie',raum:'wohnen',g:'Basecamp'},
    bibliothek:{t:'Bibliothek',d:'Archiv',bild:'bibliothek',ziel:'archiv',raum:'bibliothek',g:'Basecamp'},medaillen:{t:'Medaillen',d:'Deine Erfolge',bild:'medaillen',ziel:'medaillen',g:'Basecamp'},rekorde:{t:'Bestzeiten',d:'Persönliche Rekorde',bild:'medaillen',ziel:'rekorde',g:'Basecamp'},
    kueche:{t:'Küche',d:'Ernährung',bild:'kueche',ziel:'ernaehrung',raum:'kueche',g:'Basecamp'},schlafen:{t:'Schlafzimmer',d:'Schlaf',bild:'schlafen',ziel:'schlaf',raum:'schlafen',g:'Basecamp'},bad:{t:'Bad',d:'Gewicht',bild:'bad',ziel:'gewicht',raum:'bad',g:'Basecamp'},sauna:{t:'Sauna',d:'Erholung',bild:'sauna',ziel:'erholung',raum:'sauna',g:'Basecamp'},
    garmin:{t:'Garmin und Geräte',d:'Verbindung und Abgleich',bild:'arbeit',ziel:'garmin',g:'Basecamp'}
  };
  /* Selbst eingetragene Werte. Fehlt etwas, steht das da: nichts wird geschätzt. */
  function vom(d){return d===todayStr()?'heute':new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short'});}
  function gewicht(){var R=ORVIA.gewicht&&ORVIA.gewicht.reihe?ORVIA.gewicht.reihe():[],l=R[R.length-1];return l?{w:wert('gewicht',l.kg!=null?l.kg:l.value,' kg'),stand:vom(l.date),kurve:R.slice(-30).map(function(e){return +(e.kg!=null?e.kg:e.value);})}:{leer:'Noch kein Gewicht'};}
  function abendwert(k){var e=(DB[todayStr()]||{}).eve||{},v=e[k];return v!=null&&v!==''&&isFinite(v)?+v:null;}
  function protein(){var v=abendwert('prot'),t=null;try{t=nutToday();}catch(e){}var z=t&&t.protein?+t.protein:null;return {w:v!=null?wert('protein',v,' g'):null,leer:'Noch nichts eingetragen',stand:z?'Ziel '+fmtDe(z)+' g':'heute',anteil:v!=null&&z?v/z:null};}
  function wasser(){var v=abendwert('hydL');return {w:v!=null?wert('wasser',v,' l'):null,leer:'Noch nichts eingetragen',stand:'heute'};}
  function letzte(){var a=null,V=null;try{a=(listActivitiesUnified(1)||[])[0];V=a&&activityDetailViewModel(a);}catch(e){}if(!a)return {leer:'Noch keine Einheit'};var m=a.summary||a,km=m.distanceKm!=null?+m.distanceKm:m.distance_m!=null?m.distance_m/1000:null,T=(V&&(V.sportLabel||V.title))||'',D=(V&&V.date)||String(a.startedAt||a.date||'').slice(0,10);
    return {w:km?wert('km',Math.round(km*10)/10,' km'):V&&V.durationLabel?'<span class="hk-lang">'+esc(V.durationLabel)+'</span>':null,leer:T||'Einheit',stand:[T,D?vom(D):''].filter(Boolean).join(' · ')};}
  var GRUPPE={readinessPro:'Heute',recovery:'Erholung',loadPro:'Leistung',loadSimple:'Leistung',vitals:'Erholung',vitalsFull:'Erholung',stress:'Erholung',activity:'Heute',activitySimple:'Heute',next:'Heute',nextSimple:'Heute',contrib:'Leistung',goal:'Übersicht',goalSimple:'Übersicht',sleepSimple:'Erholung',pain:'Körper',nutrition:'Körper',evening:'Körper',supplements:'Körper'};
  var FOLGE=['Heute','Erholung','Leistung','Körper','Übersicht','Basecamp'];
  Object.keys(KACHEL).forEach(function(k){var x=KACHEL[k];ALLMOD[k]={t:x.t,d:x.d,lvl:1,neu:1};GM_REND[k]=function(){return kachel(k,x);};});
  /* Ziel im Haus für vorhandene Karten. Kein Eintrag: Karte öffnet wie bisher. */
  var WEG={sleepSimple:'schlaf',vitals:'hrv',vitalsFull:'hrv',stress:'stress',loadSimple:'last',loadPro:'last',nutrition:'ernaehrung',batterie:'batterie',hrv_ms:'hrv',resting_hr:'ruhepuls',vo2max_running:'vo2lauf',vo2max_cycling:'vo2rad',sleep_deep_min:'schlaf',sleep_rem_min:'schlaf'};
  var HALB={recovery:1,activity:1};Object.keys(KACHEL).forEach(function(k){HALB[k]=1;});
  var bekannt={};FEST.forEach(function(k){bekannt[k]=1;});
  /* Kennzahl-Karten aus der bisherigen Verwaltung (GM_EXTRA) bleiben wählbar */
  var DOPPELT={training_readiness:1,hrv_ms:1,resting_hr:1,vo2max_running:1,vo2max_cycling:1};   /* als neue Kachel vorhanden. Bereits gewählte bleiben stehen */
  function alle(){var o=FEST.slice();try{(LEVELMOD[gmLevel()]||[]).concat(gmLevel()==='a'?['recovery']:[],typeof GM_EXTRA!=='undefined'?GM_EXTRA:[]).forEach(function(k){if(o.indexOf(k)<0&&ALLMOD[k]&&!DOPPELT[k])o.push(k);});}catch(e){}Object.keys(KACHEL).forEach(function(k){o.push(k);});return o;}
  function istBekannt(){var b={};Object.keys(ALLMOD).forEach(function(k){b[k]=1;});FEST.forEach(function(k){b[k]=1;});return b;}
  function titel(k){return NAME[k]?NAME[k][0]:(ALLMOD[k]||{}).t||k;}
  function unter(k){return NAME[k]?NAME[k][1]:(ALLMOD[k]||{}).d||'';}
  function gruppe(k){return NAME[k]?NAME[k][2]:KACHEL[k]?KACHEL[k].g:GRUPPE[k]||'Erholung';}
  /* ---------------------------------------------------------------- Speicher */
  function konto(){return (ORVIA.user&&ORVIA.user.id)||'lokal';}
  function schluessel(){return 'orvia_heute_'+konto()+'_'+gmLevel();}
  var altModules=root.gmModules,altSave=root.gmSaveModules,entwurf=null;
  function standard(){return uebernehmen(LEVELMOD[gmLevel()],istBekannt(),[['analyse','woche'],['medaillen','analyse']]);}
  function liste(){
    if(entwurf)return entwurf;
    try{var r=localStorage.getItem(schluessel());if(r){var j=JSON.parse(r);if(j&&Array.isArray(j.an))return oben(saeubern(j.an,istBekannt()));}}catch(e){}
    var alt=null;try{alt=altModules();}catch(e){}
    return oben(uebernehmen(alt,istBekannt(),[['analyse','woche'],['medaillen','analyse']]));
  }
  function sichere(l){
    l=oben(saeubern(l,istBekannt()));try{localStorage.setItem(schluessel(),JSON.stringify({v:1,an:l}));}catch(e){return false;}
    try{altSave(l.filter(function(k){return ALLMOD[k]&&!ALLMOD[k].neu;}));}catch(e){}   /* ältere Fassung der App findet weiterhin ihre eigene Liste */
    return true;
  }
  root.gmModules=function(){return liste().filter(function(k){return !!ALLMOD[k];});};
  root.gmSaveModules=function(a){var fest=liste().filter(function(k){return !ALLMOD[k];});sichere(fest.concat(a));stil();};
  Object.keys(GM_REND).forEach(function(k){var f=GM_REND[k];if(f._hm)return;GM_REND[k]=function(d){var h='';try{h=f(d);}catch(e){console.error('[Heute]',k,e);}return h?'<div class="hm'+(HALB[k]?' hm-halb':'')+(k==='recovery'||k==='activity'?' hm-paar':'')+'" data-mod="'+k+'">'+h+'</div>':'';};GM_REND[k]._hm=1;});
  /* ---------------------------------------------------------------- Kacheln */
  function kurve(w){
    if(!w||w.length<3)return '';var a=Math.min.apply(null,w),b=Math.max.apply(null,w),s=Math.max(b-a,Math.abs(b)*.02,.001),n=w.length-1;
    var p=w.map(function(v,i){return [(i/n*100).toFixed(1),(27-(v-a)/s*22).toFixed(1)];});
    return '<svg class="hk-kurve" viewBox="-2 0 104 32" preserveAspectRatio="none" aria-hidden="true"><path d="M'+p.map(function(q){return q.join(' ');}).join('L')+'"/></svg><i class="hk-punkt" style="top:'+(p[n][1]/32*100)+'%"></i>';
  }
  function wert(id,v,e){if(v==null)return null;if(id==='sleep_duration_min'){return Math.floor(v/60)+'<small> h </small>'+String(Math.round(v%60)).padStart(2,'0')+'<small> min</small>';}var n=typeof fmtDe==='function'?fmtDe(v):v;return esc(n)+(e?'<small>'+esc(e)+'</small>':'');}
  function bildlicht(){try{var p=ORVIA.summit.state.env.period;return p==='nacht'?'nacht':p==='abend'?'gold':'tag';}catch(e){return 'gold';}}
  function kachel(k,x){
    if(x.bild){
      var zusatz='';if(k==='medaillen'){try{var a=gmAchievements();if(a&&a.medals.length)zusatz=a.medals.length===1?'1 Medaille':a.medals.length+' Medaillen';}catch(e){}}
      return '<button type="button" class="hk hk-raum" data-kachel="'+k+'"><img src="assets/basecamp/v3/kacheln/'+x.bild+'-'+bildlicht()+'.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()"><span><b>'+esc(x.t)+'</b><small>'+esc(zusatz||x.d)+'</small></span></button>';
    }
    if(x.hole){var o={};try{o=x.hole()||{};}catch(e){}return '<button type="button" class="hk hk-wert" data-kachel="'+k+'"><b>'+esc(x.t)+'</b>'+(o.w?'<strong>'+o.w+'</strong>':'<em>'+esc(o.leer||'Keine Angabe')+'</em>')+'<div class="hk-lauf">'+(o.kurve?kurve(o.kurve):o.anteil!=null?'<i class="hk-balken"><i style="width:'+Math.round(Math.min(1,o.anteil)*100)+'%"></i></i>':'')+'</div><small>'+esc(o.stand||x.d)+'</small></button>';}
    var r=null,s=null;try{r=gmMetric(x.m);s=gmMetricSeries(x.m,x.n)||gmMetricSeries(x.m,14);}catch(e){}
    var def=(typeof GM_METRIC_DEFS!=='undefined'&&GM_METRIC_DEFS[x.m])||{},w=wert(x.m,r&&r.value,x.e!=null?x.e:(def.unit||'')),stand='';
    if(r&&r.metricDate){stand=r.metricDate===todayStr()?'heute':new Date(r.metricDate+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short'});var hk=ORVIA.kennzahl&&ORVIA.kennzahl.herkunft?ORVIA.kennzahl.herkunft(r):'';if(hk)stand+=' · '+hk;}
    return '<button type="button" class="hk hk-wert" data-kachel="'+k+'"><b>'+esc(x.t)+'</b>'+(w?'<strong>'+w+'</strong>':'<em>Noch keine Messung</em>')+'<div class="hk-lauf">'+(s?kurve(s.values.slice(-30)):'')+'</div><small>'+esc(stand||x.d)+'</small></button>';
  }
  /* ---------------------------------------------------------------- Reihenfolge als Stil */
  var st=document.createElement('style');st.id='heute-folge';document.head.appendChild(st);
  function stil(){
    var l=liste(),css='',i=0;l.forEach(function(k){var o=k==='tagesform'?2:20+(i++)*2;css+=(STELLE[k]?STELLE[k].split(',').map(function(s){return '#tab-heute '+s;}).join(','):'#tab-heute [data-mod="'+k+'"]')+'{order:'+o+'}';});
    FEST.forEach(function(k){if(l.indexOf(k)<0&&k!=='empfehlung')css+=STELLE[k].split(',').map(function(s){return '#tab-heute '+s;}).join(',')+'{display:none!important}';});
    css+='#tab-heute #command .orb-training{--da:1}';st.textContent=css;
  }
  var malen=root.renderModules;
  root.renderModules=function(){var r=malen.apply(this,arguments);tab.classList.toggle('hm-heutig',typeof cur==='undefined'||cur===todayStr());beschrifte();return r;};
  function beschrifte(){                                    /* fest eingebaute Karten bekommen dieselbe Kennung wie Module */
    Object.keys(STELLE).forEach(function(k){tab.querySelectorAll(STELLE[k].split(',').map(function(s){return '#tab-heute '+s;}).join(',')).forEach(function(e){if(e.dataset.mod!==k){e.dataset.mod=k;e.classList.add('hm-fest');}});});
    var a=tab.querySelector('#modules>.addmod');if(a&&!a.dataset.neu){a.dataset.neu='1';a.removeAttribute('onclick');a.setAttribute('role','button');a.tabIndex=0;a.innerHTML='<span>Startseite anpassen</span>';
      /* Eintragen: die Schnellaktionen, die früher hinter dem Plus der Leiste lagen */
      var t=document.createElement('button');t.type='button';t.className='eintragen';t.textContent='Eintragen';t.onclick=function(e){e.stopPropagation();gmOpenQA();};a.parentNode.insertBefore(t,a);}
    if(bearbeitet)markiere();
  }
  tab.classList.add('hm-seite');stil();
  new MutationObserver(beschrifte).observe(document.getElementById('command'),{childList:true,subtree:true});
  /* ---------------------------------------------------------------- Öffnen: Kachel → Ort im Haus */
  var IM_HAUS='orvia_heute_haus';function imHaus(){try{return localStorage.getItem(IM_HAUS)!=='0';}catch(e){return true;}}
  function weg(id,o){if(!ORVIA.weg)return false;o=o||{};o.von='heute';o.direkt=!imHaus();ORVIA.weg.zu(id,o);return true;}
  tab.addEventListener('click',function(e){
    if(performance.now()-gezogen<350){e.preventDefault();e.stopPropagation();return;}
    if(bearbeitet){var w=e.target.closest('.hm-weg');if(w){e.stopPropagation();e.preventDefault();return ausblenden(w.closest('[data-mod]').dataset.mod);}if(e.target.closest('[data-mod]')){e.preventDefault();e.stopPropagation();}return;}
    var add=e.target.closest('.addmod[data-neu]');if(add){e.stopPropagation();return beginne();}
    var k=e.target.closest('[data-kachel]');if(k){e.stopPropagation();var x=KACHEL[k.dataset.kachel];if(x.raum)return weg(x.ziel,{ort:x.raum,nurOrt:true});return weg(x.ziel||{vo2max_running:'vo2lauf',vo2max_cycling:'vo2rad',hrv_ms:'hrv',resting_hr:'ruhepuls',sleep_duration_min:'schlaf',stress_avg:'stress'}[x.m],x.objekt?{objekt:x.objekt}:{});}
    if(!imHaus())return;var m=e.target.closest('[data-mod]');if(!m)return;var id=m.dataset.mod,ziel=WEG[id];
    if(id==='recovery'){var c=e.target.closest('.kcard');if(c)ziel=c===m.querySelector('.kcard')?'schlaf':'erholung';}
    if(!ziel||e.target.closest('.orb-toggle,.ctitle[role=button],a,input,select,[data-direkt]'))return;var innen=e.target.closest('button');if(innen&&m.contains(innen)&&!/tap|trend-day/.test(innen.className))return;
    if(!e.target.closest('.tap,.trend-day'))return;e.preventDefault();e.stopPropagation();weg(ziel);
  },true);
  tab.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.addmod[data-neu]')){e.preventDefault();beginne();}
    if(!bearbeitet)return;var m=e.target.closest&&e.target.closest('[data-mod]');if(!m)return;var d={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key];if(d){e.preventDefault();e.stopPropagation();schiebe(m.dataset.mod,d);var n=tab.querySelector('[data-mod="'+m.dataset.mod+'"]');if(n){n.tabIndex=0;n.focus();}}
    if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();ausblenden(m.dataset.mod);}},true);
  /* ---------------------------------------------------------------- Bearbeiten */
  var bearbeitet=false,vorher=null,rueck=[],gezogen=-1e9,leiste=null;
  function sag(t){var a=document.getElementById('hm-ansage');if(!a){a=document.createElement('div');a.id='hm-ansage';a.setAttribute('aria-live','polite');a.className='nur-vorlesen';document.body.appendChild(a);}a.textContent=t;}
  function markiere(){tab.querySelectorAll('[data-mod]').forEach(function(e){if(e.id==='checkinCard'||e.dataset.mod==='tagesform')return;if(!e.querySelector(':scope>.hm-weg')&&e.dataset.mod!=='empfehlung'&&e.dataset.mod!=='tagesform'){var b=document.createElement('button');b.type='button';b.className='hm-weg';b.setAttribute('aria-label',titel(e.dataset.mod)+' ausblenden');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12h10"/></svg>';e.appendChild(b);}e.setAttribute('aria-roledescription','verschiebbare Karte');});}
  function beginne(){
    if(bearbeitet)return;if(typeof cur!=='undefined'&&cur!==todayStr())return;bearbeitet=true;vorher=liste().slice();entwurf=vorher.slice();rueck=[];document.documentElement.classList.add('hm-an');
    leiste=document.createElement('div');leiste.className='hm-leiste';leiste.setAttribute('role','toolbar');leiste.setAttribute('aria-label','Startseite anpassen');
    leiste.innerHTML='<button type="button" data-hm="ab">Abbrechen</button><span><button type="button" data-hm="rueck" aria-label="Rückgängig" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H15a5 5 0 0 1 0 10H9M9 7l3-3M9 7l3 3"/></svg></button><button type="button" data-hm="neu" aria-label="Karte hinzufügen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button></span><button type="button" class="hm-fertig" data-hm="ok">Fertig</button>';
    leiste.onclick=function(e){var b=e.target.closest('[data-hm]');if(!b)return;({ab:abbrechen,ok:fertig,neu:katalog,rueck:zurueck})[b.dataset.hm]();};document.body.appendChild(leiste);beschrifte();sag('Bearbeiten. Karten gedrückt halten und verschieben. Mit Pfeiltasten umordnen.');
  }
  function ende(){bearbeitet=false;entwurf=null;rueck=[];document.documentElement.classList.remove('hm-an');if(leiste)leiste.remove();leiste=null;tab.querySelectorAll('.hm-weg').forEach(function(b){b.remove();});stil();root.renderModules();}
  function fertig(){if(!bearbeitet)return;sichere(entwurf);ende();sag('Anordnung gespeichert.');}
  function abbrechen(){if(!bearbeitet)return;entwurf=null;ende();sag('Änderungen verworfen.');}
  function setze(l,merken){if(merken!==false)rueck.push(entwurf.slice());entwurf=oben(l);stil();if(leiste)leiste.querySelector('[data-hm=rueck]').disabled=!rueck.length;}
  function zurueck(){if(!rueck.length)return;var l=rueck.pop();mitFluss(function(){setze(l,false);root.renderModules();});}
  function ausblenden(k){if(k==='tagesform')return;mitFluss(function(){setze(entwurf.filter(function(x){return x!==k;}));root.renderModules();});sag(titel(k)+' ausgeblendet.');}
  function schiebe(k,d){var arbeitet=!!entwurf,l=(arbeitet?entwurf:liste()).slice(),i=l.indexOf(k),j=i+d;if(k==='tagesform'||i<0||j<1||j>=l.length)return;l.splice(i,1);l.splice(j,0,k);if(arbeitet)mitFluss(function(){setze(l);});else{sichere(l);stil();root.renderModules();}sag(titel(k)+' an Stelle '+(j+1)+'.');}
  /* Ausweichen: alte Lagen merken, neu ordnen, weich an die neue Lage führen */
  function lagen(ohne){var o=[];tab.querySelectorAll('[data-mod]').forEach(function(e){if(e.offsetParent!==null&&e.dataset.mod!==ohne)o.push([e.dataset.mod,e.id,e.getBoundingClientRect()]);});return o;}
  function mitFluss(f,ohne){if(ruhig.matches)return f();var a=lagen(ohne);f();a.forEach(function(x){var e=x[1]?document.getElementById(x[1]):tab.querySelector('[data-mod="'+x[0]+'"]');if(!e||e.offsetParent===null)return;var b=e.getBoundingClientRect(),dx=x[2].left-b.left,dy=x[2].top-b.top;if(e._fl){e._fl.cancel();b=e.getBoundingClientRect();dx=x[2].left-b.left;dy=x[2].top-b.top;}if(Math.abs(dx)+Math.abs(dy)<1)return;e._fl=e.animate([{transform:'translate3d('+dx+'px,'+dy+'px,0)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});});}
  /* ---------------------------------------------------------------- Halten und Ziehen */
  var h=null;
  function hole(k){return tab.querySelector('[data-mod="'+k+'"]:not(#checkinCard)');}
  function halten(t,e){
    if(h||tab.classList.contains('hide')||document.querySelector('.sheet.on,.orvia-sheet,dialog[open]'))return;var m=e.target.closest&&e.target.closest('#tab-heute [data-mod]');if(!m||m.id==='checkinCard'||m.dataset.mod==='tagesform'||e.target.closest('input,textarea,select,.hm-weg'))return;if(typeof cur!=='undefined'&&cur!==todayStr())return;
    h={k:m.dataset.mod,x:t.clientX,y:t.clientY,sx:t.clientX,sy:t.clientY,an:false,id:t.identifier!=null?t.identifier:-1,uhr:setTimeout(heben,bearbeitet?170:520)};m.classList.add('hm-druck');
  }
  function heben(){
    if(!h)return;beginne();var e=hole(h.k);if(!e){h=null;return;}var r=e.getBoundingClientRect();h.an=true;h.dx=h.x-r.left;h.dy=h.y-r.top;h.vor=entwurf.slice();h.start=h.vor.slice();try{navigator.vibrate&&navigator.vibrate(12);}catch(_){}try{ORVIA.nativ&&ORVIA.nativ.haptik('hebt');}catch(_){}
    e.classList.remove('hm-druck');e.classList.add('hm-hebt');folge();h.lauf=requestAnimationFrame(rand);
  }
  function folge(){var e=hole(h.k);if(!e)return;if(!e.classList.contains('hm-hebt'))e.classList.add('hm-hebt');e.style.transform='none';if(e._fl)e._fl.cancel();var r=e.getBoundingClientRect();e.style.transform='translate3d('+(h.x-h.dx-r.left).toFixed(1)+'px,'+(h.y-h.dy-r.top).toFixed(1)+'px,0) scale(1.03)';}
  function platz(){                                         /* Einfügestelle: Karte unter dem Finger */
    var b=null,vor=null;var L=entwurf.filter(function(k){return k!==h.k;});
    for(var i=0;i<L.length;i++){var e=hole(L[i]);if(!e||e.offsetParent===null)continue;var t=e._fl;var r=e.getBoundingClientRect();if(h.y>=r.top&&h.y<=r.bottom&&h.x>=r.left-6&&h.x<=r.right+6){var halb=e.classList.contains('hm-halb')&&!e.classList.contains('hm-paar');b=L[i];vor=halb?h.x<(r.left+r.right)/2:h.y<(r.top+r.bottom)/2;if(t&&t.playState==='running')return;break;}}
    if(!b)return;var j=L.indexOf(b),ziel=vor?b:(L[j+1]||null),neu=oben(versetzt(entwurf,h.k,ziel));if(neu.join()===entwurf.join())return;
    var self=h.k;mitFluss(function(){entwurf=neu;stil();},self);folge();
  }
  function rand(){if(!h||!h.an)return;var o=110,u=innerHeight-130,v=h.y<o?-(o-h.y)/7:h.y>u?(h.y-u)/7:0;if(v){var a=scrollY;scrollBy(0,Math.max(-16,Math.min(16,v)));if(scrollY!==a){folge();platz();}}h.lauf=requestAnimationFrame(rand);}
  function bewegt(t){if(!h)return false;h.x=t.clientX;h.y=t.clientY;if(!h.an){if(Math.hypot(h.x-h.sx,h.y-h.sy)>9)loslassen(true);return false;}folge();platz();return true;}
  function loslassen(ab){
    if(!h)return;var q=h;h=null;clearTimeout(q.uhr);cancelAnimationFrame(q.lauf);tab.querySelectorAll('.hm-druck').forEach(function(x){x.classList.remove('hm-druck');});if(!q.an)return;gezogen=performance.now();
    if(ab===2){mitFluss(function(){entwurf=q.start;stil();},q.k);}else if(entwurf.join()!==q.start.join()){rueck.push(q.start);if(leiste)leiste.querySelector('[data-hm=rueck]').disabled=false;}
    var e=hole(q.k);if(!e)return;var von=e.style.transform;e.style.transform='';e.classList.remove('hm-hebt');if(!ruhig.matches&&von)e.animate([{transform:von,zIndex:5},{transform:'none',zIndex:5}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});sag(titel(q.k)+' an Stelle '+(entwurf.indexOf(q.k)+1)+' abgelegt.');
  }
  tab.addEventListener('touchstart',function(e){if(e.touches.length>1)return loslassen(2);halten(e.touches[0],e);},{passive:true});
  document.addEventListener('touchmove',function(e){if(h&&bewegt(e.touches[0])&&e.cancelable)e.preventDefault();},{passive:false});
  document.addEventListener('touchend',function(){loslassen();},{passive:true});document.addEventListener('touchcancel',function(){loslassen(2);},{passive:true});
  tab.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse'&&!e.button)halten(e,e);});document.addEventListener('pointermove',function(e){if(e.pointerType==='mouse')bewegt(e);});document.addEventListener('pointerup',function(e){if(e.pointerType==='mouse')loslassen();});
  tab.addEventListener('contextmenu',function(e){if(h||bearbeitet)e.preventDefault();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&bearbeitet&&!document.querySelector('.sheet.on')){if(h)loslassen(2);else abbrechen();}});
  root.addEventListener('orvia:seite',function(e){if(bearbeitet&&e.detail.seite!=='heute')fertig();});
  root.addEventListener('orvia:konto',function(){if(bearbeitet){entwurf=null;ende();}stil();});
  /* ---------------------------------------------------------------- Katalog: hinzufügen, ausblenden, Pfeile für Tastatur und VoiceOver */
  function katalog(){root.gmRenderMM();gmOpenSheet('mmSheet');}
  root.gmOpenMM=function(){beginne();katalog();};
  root.gmRenderMM=function(){
    var sh=document.getElementById('mmSheet');if(!sh)return;var l=liste(),off=alle().filter(function(k){return l.indexOf(k)<0;}),y=sh.scrollTop,auf=sh.classList.contains('on');
    function zeile(k,an,i){return '<div class="mm-item" data-k="'+k+'"><div class="mm-b"><div class="mm-t">'+esc(titel(k))+'</div><div class="mm-d">'+esc(unter(k))+'</div></div>'+(k==='tagesform'?'<span class="mm-fest">Immer oben</span></div>':(an?'<div class="mm-order"><button type="button" data-d="-1" aria-label="'+esc(titel(k))+' nach oben"'+(i>1?'':' disabled')+'>▲</button><button type="button" data-d="1" aria-label="'+esc(titel(k))+' nach unten"'+(i<l.length-1?'':' disabled')+'>▼</button></div>':'')+(k==='empfehlung'?'':'<button type="button" class="sw'+(an?' on':'')+'" role="switch" aria-checked="'+an+'" aria-label="'+esc(titel(k))+'"></button>')+'</div>');}
    var g={};off.forEach(function(k){(g[gruppe(k)]=g[gruppe(k)]||[]).push(k);});
    sh.innerHTML='<div class="grab"></div><h3>Karten für Heute</h3><div class="sh-sub">Füge Karten hinzu oder ändere die Reihenfolge.</div><label class="hm-schalter"><span>Karten im Basecamp öffnen<small>Kurzer Weg durchs Haus. Aus: Werte öffnen sofort.</small></span><button type="button" class="sw'+(imHaus()?' on':'')+'" role="switch" aria-checked="'+imHaus()+'" data-haus aria-label="Karten im Basecamp öffnen"></button></label>'+
      '<div class="sectlabel">Auf der Startseite</div>'+(l.length?l.map(function(k,i){return zeile(k,true,i);}).join(''):'<p class="hm-leer">Deine Startseite ist leer. Wähle unten eine Karte.</p>')+
      FOLGE.filter(function(x){return g[x];}).map(function(x){return '<div class="sectlabel">'+x+'</div>'+g[x].map(function(k){return zeile(k,false,-1);}).join('');}).join('')+
      '<div class="sheet-cta"><button type="button" class="sec" data-std>Standard wiederherstellen</button><button type="button" class="prim" data-zu>Fertig</button></div>';
    if(auf)sh.scrollTop=y;
    sh.onclick=function(e){
      var b=e.target.closest('button');if(!b)return;if(b.dataset.haus!=null){try{localStorage.setItem(IM_HAUS,imHaus()?'0':'1');}catch(_){}return root.gmRenderMM();}
      if(b.dataset.zu!=null){gmCloseSheets();return;}
      if(b.dataset.std!=null){if(bearbeitet)setze(standard());else{var davor=liste().slice();sichere(standard());rueckweg('Startseite zurückgesetzt',function(){sichere(davor);stil();root.renderModules();root.gmRenderMM();});}stil();root.renderModules();return root.gmRenderMM();}
      var k=b.closest('[data-k]');if(!k)return;k=k.dataset.k;if(b.dataset.d){schiebe(k,+b.dataset.d);root.gmRenderMM();var f=sh.querySelector('[data-k="'+k+'"] [data-d="'+b.dataset.d+'"]');if(f&&!f.disabled)f.focus();return;}
      var a=liste().slice(),i=a.indexOf(k);if(i>=0)a.splice(i,1);else a.push(k);if(bearbeitet)setze(a);else{sichere(a);stil();}root.renderModules();root.gmRenderMM();var s=sh.querySelector('[data-k="'+k+'"] .sw');if(s)s.focus();sag(titel(k)+(i>=0?' ausgeblendet.':' hinzugefügt.'));
    };
  };
  /* Außerhalb des Bearbeitens lässt sich ein Zurücksetzen noch acht Sekunden lang zurücknehmen */
  function rueckweg(t,f){var a=document.querySelector('.hm-rueck');if(a)a.remove();a=document.createElement('div');a.className='hm-rueck';a.setAttribute('role','status');a.innerHTML='<span>'+esc(t)+'</span><button type="button">Rückgängig</button>';a.querySelector('button').onclick=function(){a.remove();f();sag('Rückgängig gemacht.');};document.body.appendChild(a);setTimeout(function(){a.remove();},8000);}
  root.gmMMDone=function(){gmCloseSheets();};root.gmToggleMod=function(k){if(k==='tagesform')return;var a=liste().slice(),i=a.indexOf(k);if(i>=0)a.splice(i,1);else a.push(k);sichere(a);stil();root.renderModules();};
  root.addEventListener('orvia:hydration-end',stil);
  var api=ORVIA.heute;api.liste=liste;api.standard=standard;api.beginne=beginne;api.fertig=fertig;api.abbrechen=abbrechen;api.setze=function(l){sichere(l);stil();root.renderModules();};Object.defineProperty(api,'bearbeitet',{get:function(){return bearbeitet;}});
  try{root.renderModules();}catch(e){}
})(typeof window!=='undefined'?window:globalThis);
