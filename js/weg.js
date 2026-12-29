/* ORVIA · Wege (v8-541)
   Eine Zielsteuerung für Hotbar, Wischen, Haus, Module, „Alle Bereiche", Mitteilungen und Zurück.
   Vier Bühnen in einer Welt: Heute und Plan (Landschaft, js/summit.js), Aktivitäten (See, js/see.js), Basecamp (js/basecamp).
   Jeder Wechsel bewegt nur transform und opacity, startet aus der sichtbaren Zwischenlage und ist jederzeit umlenkbar.
   Diese Datei liest und schreibt keine Trainings-, Garmin- oder Profildaten. Sie ruft vorhandene Öffnen-Funktionen auf. */
(function(){
  'use strict';
  try{localStorage.removeItem('orvia.basecamp');}catch(e){}
  var wrap=document.querySelector('.tabwrap');if(!wrap||typeof window.showTab!=='function')return;
  window.ORVIA=window.ORVIA||{};
  var html=document.documentElement,ruhig=matchMedia('(prefers-reduced-motion: reduce)');
  function $(i){return document.getElementById(i);}
  function knopf(n){return wrap.querySelector('button[data-tab="'+n+'"]');}
  function melde(e){try{console.error('[Wege]',e);}catch(_){}}
  /* ---------------------------------------------------------------- Hotbar: Heute · Plan · Aktivitäten · Basecamp */
  var b=document.createElement('button');b.type='button';b.dataset.tab='basis';b.setAttribute('aria-label','Basecamp');
  b.innerHTML='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12.5 12 5l9.5 7.5M5 10.8V19h14v-8.2M10 19v-5.2h4V19"/></svg><span class="tl">Basecamp</span>';
  wrap.insertBefore(b,knopf('dash'));
  ['dash','mehr'].forEach(function(n){var x=knopf(n);if(x){x.style.display='none';x.tabIndex=-1;x.setAttribute('aria-hidden','true');}});
  [['heute','Heute'],['akt','Aktivitäten']].forEach(function(p){var x=knopf(p[0]);if(x){x.setAttribute('aria-label',p[1]);var l=x.querySelector('.tl');if(l)l.textContent=p[1];}});
  try{var W=ORVIA.tabSwipe.ORDER;W.splice(0,W.length,'heute','plan','akt','basis');}catch(e){}
  var pane=document.createElement('div');pane.id='tab-basis';pane.className='hide noswipe';pane.setAttribute('data-noswipe','');document.body.appendChild(pane);
  var modul=null,app=null,offen=false,seite='heute';
  function licht(){try{return ORVIA.summit.state.env.period;}catch(e){var h=new Date().getHours();return h<6||h>=20?'nacht':h<9?'morgen':h<16?'tag':'abend';}}
  function markiere(){                                       /* Analyse und Profil gehören in der Hotbar zum Basecamp */
    var d=knopf('dash'),m=knopf('mehr'),hier=fahrt?fahrt.nach==='basis'||fahrt.nach==='dash':offen||(d&&d.classList.contains('on'))||(m&&m.classList.contains('on'));
    if(b.classList.contains('on')!==!!hier){b.classList.toggle('on',!!hier);if(hier)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');window.dispatchEvent(new Event('resize'));}
    try{window.dispatchEvent(new CustomEvent('orvia:seite',{detail:{seite:seite,leiste:hier?'basis':seite}}));}catch(e){}
  }
  /* ---------------------------------------------------------------- Bühnen */
  var S=ORVIA.summit,SEE=ORVIA.see;
  function welt(){return html.dataset.orbit==='0'&&html.dataset.theme!=='light';}
  var BUEHNE={heute:'berg',plan:'berg',dash:'berg',akt:'see',basis:'haus'};
  var B={
    berg:{el:S&&S.layer,an:function(v){if(S&&S.layer)S.layer.classList.toggle('halten',v);}},
    see:{el:SEE&&SEE.el,an:function(v){SEE&&SEE.zeige(v);}},
    haus:{el:pane,an:function(v){pane.classList.toggle('hide',!v);document.body.classList.toggle('basecamp-an',v&&!fahrt);if(!v&&app&&!offen)app.aus();}}
  };
  function haus(){try{var h=S.hausLage();if(h)return [h.x/innerWidth,h.y/innerHeight];}catch(e){}return [.16,.5];}
  /* Blicklage der Bühne: s Vergrößerung, p Punkt, der dabei stehen bleibt. Ränder bleiben so immer außerhalb. */
  var RUHE={s:1,p:[.5,.3]},ANA={s:1.42,p:[.72,.14]};
  function endlage(n){return n==='dash'?ANA:RUHE;}
  function lage(von,nach,rolle){                             /* rolle 'aus': Endlage der alten Bühne, 'ein': Anfangslage der neuen */
    var k=von+'>'+nach,tauch={s:5.2,p:haus()};
    if(rolle==='aus')return {'heute>basis':tauch,'plan>basis':{s:1.7,p:[0,.62]},'dash>basis':{s:1.15,p:[.1,.6]},'akt>basis':{s:1.7,p:[0,.34]},'basis>heute':{s:1.05,p:[.5,.5]},'basis>plan':{s:1.12,p:[.6,.3]},'basis>akt':{s:1.12,p:[.5,.6]}}[k]||RUHE;
    return {'basis>heute':{s:3.4,p:haus()},'basis>plan':{s:1.5,p:[0,.6]},'basis>dash':{s:1.15,p:[.1,.6]},'basis>akt':{s:1.5,p:[0,.34]},'heute>basis':{s:1.10,p:[.5,.55]},'plan>basis':{s:1.12,p:[.5,.6]},'dash>basis':{s:1.08,p:[.5,.5]},'akt>basis':{s:1.12,p:[.5,.62]}}[k]||RUHE;
  }
  var DAUER={'heute>basis':950,'basis>heute':900,'plan>basis':850,'basis>plan':850,'akt>basis':850,'basis>akt':850,'heute>akt':820,'akt>heute':820,'plan>akt':900,'akt>plan':900,'dash>akt':900,'akt>dash':900};
  /* Berg ↔ See: beide Bilder zeigen denselben Gipfel. Ihre Lage zueinander ist an über 800 gemeinsamen Bildpunkten gemessen.
     Während der Fahrt liegt der Berg der neuen Bühne deshalb genau auf dem der alten. Längen in Bildbreiten. */
  var SEEBLICK={s:.9,x:-.2075,y:-.163};
  function kamera(n){if(n==='plan'){var p=S.view.plan;return {x:p.x,z:p.zoom};}var x=.035;try{x=S.view.home.x;if(n===seite&&!S.state.inPlan)x=S.blickX();}catch(e){}return {x:x,z:1};}
  function zumSee(n){var k=kamera(n);return {s:SEEBLICK.s/k.z,x:SEEBLICK.x+SEEBLICK.s*k.x,y:SEEBLICK.y};}
  function mal(a,b){return {s:a.s*b.s,x:a.x+a.s*b.x,y:a.y+a.s*b.y};}
  function umkehr(a){return {s:1/a.s,x:-a.x/a.s,y:-a.y/a.s};}
  function lies(t,w){var z=new DOMMatrixReadOnly(t);return {s:z.a,x:z.e/w,y:z.f/w};}
  function alsLage(l,el){var w=el.offsetWidth||innerWidth,h=el.offsetHeight||innerHeight;return {s:l.s,x:(1-l.s)*l.p[0],y:(1-l.s)*l.p[1]*h/w};}
  function css(a,w){return 'matrix('+a.s.toFixed(5)+',0,0,'+a.s.toFixed(5)+','+(a.x*w).toFixed(2)+','+(a.y*w).toFixed(2)+')';}
  function m(l,el){var w=el.offsetWidth||innerWidth,h=el.offsetHeight||innerHeight;return 'matrix('+l.s+',0,0,'+l.s+','+((1-l.s)*l.p[0]*w).toFixed(2)+','+((1-l.s)*l.p[1]*h).toFixed(2)+')';}
  function jetzt(el){var c=getComputedStyle(el);return {t:c.transform==='none'?'matrix(1,0,0,1,0,0)':c.transform,o:+c.opacity};}
  function bewege(el,von,nach,ms,deckung,kurve){             /* ersetzt eine laufende Bewegung ab deren sichtbarer Lage */
    var a=[];if(el._weg)el._weg.forEach(function(x){x.cancel();});
    a.push(el.animate([{transform:von.t},{transform:nach}],{duration:ms,easing:kurve,fill:'both'}));
    a.push(el.animate(deckung.map(function(d){return {opacity:d[1],offset:d[0]};}),{duration:ms,easing:'linear',fill:'both'}));el._weg=a;return a[0].finished.catch(function(){});
  }
  function ruhe(el,l){if(!el)return;if(el._weg){el._weg.forEach(function(x){x.cancel();});el._weg=null;}el.style.transform=l&&l.s!==1?m(l,el):'';el.style.opacity='';}
  function inhalt(n){return n==='basis'?null:$('tab-'+n);}
  function blende(el,von,nach,ms,warte){if(!el)return;if(el._bl)el._bl.cancel();el._bl=el.animate([{opacity:von},{opacity:nach}],{duration:ms,delay:warte||0,fill:'both',easing:'ease-out'});return el._bl.finished.catch(function(){});}
  var fahrt=null,alt=window.showTab;
  function tauscheSeite(n,glatt,args){                       /* genau ein Seitentausch, auch bei Abbruch und Umkehr */
    if(n==='basis'){alt.call(window,'basis',false);offen=true;}
    else{offen=false;alt.apply(window,args||[n,glatt]);}
    seite=n==='mehr'?seite:n;if(seite!=='heute')html.classList.remove('ohne-auftritt');markiere();
  }
  function bereit(){return (modul||Promise.resolve()).then(function(x){return x&&x.erst;}).catch(function(){});}
  function markiereVorab(n){[].forEach.call(wrap.querySelectorAll('button[data-tab]'),function(k){k.classList.toggle('on',k.dataset.tab===n);});if(window._orviaTabSync&&n!=='basis')window._orviaTabSync();window.dispatchEvent(new Event('resize'));}
  function fahre(von,nach,fort){
    var t=fahrt=fort||{von:von,nach:nach},x=B[BUEHNE[von]],y=B[BUEHNE[nach]],k=von+'>'+nach,ms=ruhig.matches?200:(DAUER[k]||650),gleich=x===y;
    html.dataset.fahrt=k;hausknopf();x.an(true);document.body.classList.remove('basecamp-an');
    /* Haus noch nicht geladen: langsam darauf zu gehen, statt eine leere Fläche zu zeigen */
    if(nach==='basis'&&!(app&&app.bereit)&&!t.wartete){
      t.wartete=true;markiereVorab('basis');oeffne(null);var z=x.el;if(z&&!ruhig.matches){var n0=jetzt(z);bewege(z,n0,m({s:1.32,p:lage(von,nach,'aus').p},z),2600,[[0,n0.o],[1,1]],'cubic-bezier(.3,.5,.4,1)');}
      var hin=document.createElement('div');hin.className='weg-hinweis';hin.textContent='Basecamp wird geöffnet';hin.setAttribute('role','status');var hu=setTimeout(function(){document.body.appendChild(hin);},700);
      return Promise.race([bereit(),new Promise(function(r){setTimeout(r,4200);})]).then(function(){clearTimeout(hu);hin.remove();if(fahrt!==t)return false;return fahre(von,nach,t);});
    }
    y.an(true);
    var alte=inhalt(von),neu=inhalt(nach);
    /* Inhalt: alt aus, tauschen, neu ein. Die Bühnen laufen währenddessen auf dem Compositor weiter. */
    var aus=alte&&!alte.classList.contains('hide')?blende(alte,+getComputedStyle(alte).opacity,0,ruhig.matches?80:130):Promise.resolve();
    aus=aus.then(function(){if(fahrt!==t)return;tauscheSeite(nach,false);if(alte&&alte._bl){alte._bl.cancel();alte._bl=null;}if(neu)return blende(neu,0,1,ruhig.matches?120:280,ruhig.matches?0:Math.max(60,ms*.34));});
    var ein='cubic-bezier(.4,0,.3,1)',ps=[aus];
    if(welt()||BUEHNE[von]==='haus'||BUEHNE[nach]==='haus'){
      if(ruhig.matches){if(!gleich){if(y.el)ps.push(bewege(y.el,{t:m(endlage(nach),y.el)},m(endlage(nach),y.el),ms,[[0,0],[1,1]],'linear'));}else ruhe(x.el,endlage(nach));}
      else if(gleich){if(x.el){var j=jetzt(x.el);ps.push(bewege(x.el,j,m(endlage(nach),x.el),ms,[[0,j.o],[1,1]],ein));}}
      else{
        var a=x.el&&jetzt(x.el),c=y.el&&jetzt(y.el),wieder=y.el&&y.el._weg,seeweg=BUEHNE[von]==='see'&&BUEHNE[nach]==='berg'||BUEHNE[von]==='berg'&&BUEHNE[nach]==='see';   /* wieder: Ziel war eben noch sichtbar, aus dieser Lage weiter */
        if(seeweg&&x.el&&y.el){
          var hin2=BUEHNE[nach]==='see',berg=hin2?x.el:y.el,see=hin2?y.el:x.el,w=berg.offsetWidth||innerWidth,M=zumSee(hin2?von:nach),N=umkehr(M),bk='cubic-bezier(.45,.05,.25,1)';
          var b0,b1,s0,s1;if(hin2){b0=lies(a.t,w);b1=M;s0=wieder?lies(c.t,w):mal(b0,N);s1={s:1,x:0,y:0};}else{s0=lies(a.t,w);b1=alsLage(endlage(nach),berg);s1=mal(b1,N);b0=wieder?lies(c.t,w):mal(s0,M);}
          var bo=hin2?a.o:wieder?c.o:0;
          ps.push(bewege(see,{t:css(s0,w)},css(s1,w),ms,[[0,1],[1,1]],bk),bewege(berg,{t:css(b0,w)},css(b1,w),ms,hin2?[[0,bo],[.26,bo],[.68,0],[1,0]]:[[0,bo],[.28,bo],[.66,1],[1,1]],bk));
        }else{if(x.el){x.el.style.zIndex='';ps.push(bewege(x.el,a,m(lage(von,nach,'aus'),x.el),ms,[[0,a.o],[.42,a.o],[.86,0],[1,0]],'cubic-bezier(.5,0,.7,.4)'));}
        if(y.el)ps.push(bewege(y.el,wieder?c:{t:m(lage(von,nach,'ein'),y.el)},m(endlage(nach),y.el),ms,[[0,wieder?c.o:0],[.30,wieder?Math.max(c.o,.15):0],[.72,1],[1,1]],'cubic-bezier(.2,.6,.25,1)'));}
      }
    }
    if(nach==='basis')oeffne(t.ziel);
    /* Stockt die Grafik, endet die Fahrt trotzdem: die Zielseite ist dann ohne Bewegung da */
    return Promise.race([Promise.all(ps),new Promise(function(r){setTimeout(r,ms*2+1200);})]).then(function(){if(fahrt!==t)return false;if(seite!==nach)tauscheSeite(nach,false);fertig();return true;});
  }
  function fertig(){                                         /* Ruhezustand herstellen: nur die aktuelle Bühne lebt */
    fahrt=null;delete html.dataset.fahrt;
    ['berg','see','haus'].forEach(function(k){var hier=BUEHNE[seite]===k;B[k].an(hier);ruhe(B[k].el,hier?endlage(seite):null);});
    ['heute','plan','akt','dash'].forEach(function(n){var e=$('tab-'+n);if(e&&e._bl){e._bl.cancel();e._bl=null;}});
    if(!offen&&app)app.aus();if(S&&S.layer&&BUEHNE[seite]!=='berg')S.layer.classList.remove('halten');
    hausknopf();
  }
  window.showTab=function(n,glatt){
    try{if(typeof gmCloseSheets==='function'&&document.querySelector('.sheet.on')&&!behalte)gmCloseSheets();}catch(e){}
    var von=fahrt?fahrt.nach:seite;
    if(n==='mehr'||!BUEHNE[n]){var r=alt.apply(this,arguments);markiere();return r;}
    if(!glatt||von===n&&!fahrt){if(fahrt)fahrt=null;tauscheSeite(n,false,arguments);if(n==='basis')oeffne(null);fertig();return;}
    if(von===n)return;
    if(!fahrt&&BUEHNE[von]==='berg'&&BUEHNE[n]==='berg'&&von!=='dash'&&n!=='dash'){alt.apply(this,arguments);offen=false;seite=n;markiere();hausknopf();return;}   /* Heute ↔ Plan fährt js/summit.js selbst */
    if(fahrt&&fahrt.von===n&&seite===fahrt.von){             /* umgekehrt, bevor die Seite getauscht war */
      var q=fahrt;fahrt=null;var e=inhalt(n);if(e&&e._bl){e._bl.cancel();e._bl=null;}seite=q.nach;fahre(q.nach,n);return;}
    return fahre(von,n);
  };
  /* Heute wird bei jedem Öffnen neu berechnet. Das kostet Rechenzeit mitten in der Fahrt und lief teils doppelt.
     Während der Fahrt bleibt der letzte Stand stehen, direkt nach der Ankunft wird genau einmal frisch gezeichnet. */
  (function(){var echt=window.renderDay,schon='',wartet=0;if(typeof echt!=='function')return;
    function faehrt(){return !!fahrt||!!(S&&S.travelling);}
    /* Beim Zeichnen werden Lastreihe und Wochenplan je rund zwanzigmal mit gleichem Ergebnis berechnet. Innerhalb eines Durchlaufs
       reicht einmal. Jeder Aufrufer bekommt eine eigene Kopie, jedes Speichern verwirft den Merker. Die Rechenwege bleiben unberührt. */
    var MERK=['allLoads','activeWeekPlan'],LEER=['save','saveProfile'],tief=0;
    function einmal(d,a){
      if(tief||typeof structuredClone!=='function')return echt.apply(d,a);tief++;var alt={},W={};
      MERK.forEach(function(n){var f=window[n];if(typeof f!=='function')return;alt[n]=f;window[n]=function(){if(arguments.length)return f.apply(this,arguments);if(!(n in W)){var r=f.apply(this,arguments);try{W[n]=structuredClone(r);}catch(e){}return r;}return structuredClone(W[n]);};});
      LEER.forEach(function(n){var f=window[n];if(typeof f!=='function')return;alt[n]=f;window[n]=function(){W={};return f.apply(this,arguments);};});
      try{return echt.apply(d,a);}finally{tief--;Object.keys(alt).forEach(function(n){window[n]=alt[n];});}
    }
    function nachholen(){if(faehrt()){wartet=setTimeout(nachholen,60);return;}wartet=0;if(seite==='heute'){html.classList.add('ohne-auftritt');window.renderDay();}else schon='';}
    window.renderDay=function(){var t='';try{t=todayStr()+(ORVIA.user&&ORVIA.user.id||'');}catch(e){}
      if(faehrt()&&schon===t){if(!wartet)wartet=setTimeout(nachholen,60);return;}
      if(wartet){clearTimeout(wartet);wartet=0;}schon=t;return einmal(this,arguments);};})();
  var behalte=false;
  function tab(n){if(typeof window._orviaGoTab==='function')window._orviaGoTab(n);else window.showTab(n,true);markiere();}
  /* ---------------------------------------------------------------- Basecamp laden */
  function medaillen(){var a=null;try{a=gmAchievements();}catch(e){}return {medaillen:a?a.medals:[],leitern:(ORVIA.achievements&&ORVIA.achievements.LADDERS)||[]};}
  function einheitZu(x){                                     /* belegende Einheit: gleicher Tag, passende Sportart, größte Distanz */
    if(!x||!x.date)return null;try{var l=(ORVIA.achievements.LADDERS||[]).filter(function(q){return q.id===x.ladderId;})[0]||{};
      var A=listActivitiesUnified(2000).filter(function(a){return a&&a.status==='completed'&&String(a.startedAt||'').slice(0,10)===x.date&&(!l.sport||a.sportId===l.sport);});
      if(!A.length)return null;A.sort(function(p,q){return ((q.summary||{}).distanceKm||0)-((p.summary||{}).distanceKm||0);});var a=A[0],vm={};try{vm=activityDetailViewModel(a)||{};}catch(e){}
      return {id:a.clientRecordId||a.id,titel:vm.title||null,sport:vm.sportLabel||null,oeffne:function(){zu('einheit',{aktivitaet:a.clientRecordId||a.id,von:'basis'});}};}catch(e){return null;}
  }
  function oeffne(Z){
    if(app){app.an().catch(melde);if(!Z&&!app.gewaehlt)app.medaillenNeu();return Promise.resolve(app);}
    if(modul)return modul;
    modul=import(new URL('js/basecamp/basecamp.js',document.baseURI).href).then(function(M){return M.erstelle(pane,{pfad:new URL('assets/basecamp/',document.baseURI).href,licht:licht,unten:'calc(env(safe-area-inset-bottom,0px) + var(--leiste,86px))',medaillen:medaillen,einheit:einheitZu,
        ziel:function(id,objekt,vonListe){if(vonListe&&objekt)zu(id,{objekt:objekt,von:'basis'});else starte(id,{});},zurueck:zurueck});})
      .then(function(x){app=x;ORVIA.basecamp360.app=x;x.oeffne(wartet||Z);wartet=null;if(!offen&&!fahrt)x.aus();return x;})
      .catch(function(e){modul=null;melde(e);pane.innerHTML='<div class="bc-fehl">Das Basecamp konnte nicht geladen werden.<button type="button" class="btn">Erneut versuchen</button><button type="button" class="btn sec">Analyse öffnen</button></div>';var k=pane.querySelectorAll('button');k[0].onclick=function(){pane.innerHTML='';oeffne(Z);};k[1].onclick=function(){tab('dash');};});
    return modul;
  }
  var wartet=null;
  /* ---------------------------------------------------------------- Ziele. objekt/ort: Stelle im Haus · karte: öffnet über dem Raum */
  function analyse(s){tab('dash');try{gmSetAnaSeg(s);}catch(e){}window.scrollTo(0,0);}
  function profil(r){openProfile();if(r){try{_gmProfDirectEntry=true;}catch(e){}gmOpenProfPage(r);}}
  function metrik(k){return function(o){openMetric(k,o&&o.datum&&o.datum!==todayStr()?null:undefined);};}
  function K(name,gruppe,objekt,f,karte){return {name:name,gruppe:gruppe,objekt:objekt,auf:f,karte:!!karte};}
  var ZIELE={
    vo2lauf:K('VO₂max Laufen','Leistung',1,metrik('vo2max_running'),1),vo2rad:K('VO₂max Radfahren','Leistung',1,metrik('vo2max_cycling'),1),
    ausdauer:K('Ausdauer','Leistung',1,function(){analyse('endurance');}),leistung:K('FTP und Leistungswerte','Leistung',1,function(){ORVIA.kennzahl.lab('rad');profil('lab');}),lab:K('Performance Lab','Leistung',1,function(){profil('lab');}),last:K('Trainingslast','Leistung',1,function(){openLoadSheet();},1),
    analyse:K('Analyse','Übersicht',2,function(){analyse('overview');}),koerper:K('Körper und Muskeln','Körper',2,function(){analyse('body');}),kennzahlen:K('Alle Kennzahlen','Übersicht',5,function(){tab('dash');gmOpenMetricsLibrary();}),
    erholung:K('Erholung','Erholung',3,function(){analyse('recovery');}),batterie:K('Body Battery','Erholung',3,metrik('body_battery'),1),stress:K('Stress','Erholung',3,metrik('stress_avg'),1),
    schlaf:K('Schlaf','Erholung',7,metrik('sleep_duration_min'),1),hrv:K('Herzfrequenzvariabilität','Erholung',7,metrik('hrv_ms'),1),ruhepuls:K('Ruhepuls','Erholung',7,metrik('resting_hr'),1),
    konto:K('Konto','Konto',4,function(){profil('account');}),garmin:K('Garmin und Geräte','Konto',4,function(){profil('connections');}),einstellungen:K('Einstellungen','Konto',4,function(){profil('settings');}),profil:K('Athletenprofil','Konto',4,function(){profil();}),
    mitteilungen:K('Mitteilungen','Konto',4,function(){profil('notifications');}),
    verlauf:K('Trainingshistorie','Training',5,function(){tab('akt');}),rekorde:K('Bestzeiten','Erfolge',10,function(){profil('bestTimes');}),medaillen:K('Medaillen','Erfolge',10,function(){profil('medals');}),meilensteine:K('Meilensteine','Erfolge',10,function(){profil('milestones');}),
    ernaehrung:K('Ernährung','Ernährung',6,function(){gmOpenNutritionSheet();},1),
    checkin:K('Morgen-Check-in','Körper',9,function(){tab('heute');setTimeout(function(){try{var c=$('checkinCard');if(c&&c.classList.contains('ci-collapsed'))toggleCheckinCard();(c||document.body).scrollIntoView({behavior:ruhig.matches?'auto':'smooth',block:'start'});}catch(e){melde(e);}},ruhig.matches?250:760);}),
    abend:{name:'Abend-Check-in',auf:function(){tab('heute');setTimeout(function(){var c=$('eveCard')||document.querySelector('[data-mod="evening"]');if(c)c.scrollIntoView({behavior:ruhig.matches?'auto':'smooth',block:'center'});},700);}},
    heute:{name:'Heute',auf:function(){tab('heute');}},aktivitaeten:{name:'Aktivitäten',auf:function(){tab('akt');}},basecamp:{name:'Basecamp',auf:function(){tab('basis');}},
    plan:{name:'Plan',auf:function(o){tab('plan');if(o&&o.datum)setTimeout(function(){planTag(o.datum,o.einheit);},ruhig.matches?250:1120);}},
    einheit:{name:'Einheit',auf:function(o){tab('akt');setTimeout(function(){try{if(o.aktivitaet&&_resolveActivityAny(o.aktivitaet))gmOpenActivityPage(o.aktivitaet);else hinweis('Diese Einheit ist nicht mehr vorhanden.');}catch(e){melde(e);}},ruhig.matches?220:520);}},
    zentrale:{name:'Mitteilungszentrale',auf:function(){ORVIA.mitteilungen.zentrale();}}
  };
  function hinweis(t){try{if(typeof toast==='function')toast(t);else if(ORVIA.mitteilungen)ORVIA.mitteilungen.kurz(t);}catch(e){}}
  function planTag(datum,einheit){
    try{for(var i=0;i<7;i++)if(planLocalDateForIndex(i)===datum){var u=activeWeekPlan()[i]||[],k=einheit!=null?u.findIndex(function(x){return String(x.id)===String(einheit);}):u.length?0:-1;
        if(einheit!=null&&k<0){hinweis('Diese Einheit wurde geändert oder entfernt.');return false;}if(k>=0){openUnit(i,k,datum);return true;}return false;}
      hinweis('Dieser Tag liegt außerhalb der aktuellen Woche.');}catch(e){melde(e);}return false;
  }
  function starte(id,o){                                     /* Ziel am Ort öffnen. Karten liegen über dem Raum, Seiten lösen ihn weich ab. */
    var z=ZIELE[id];if(!z)return;
    if(z.karte||!offen){try{z.auf(o||{});}catch(e){melde(e);}return;}
    if(z.auf&&/profil\(/.test(String(z.auf))){pane.classList.add('geht');setTimeout(function(){try{z.auf(o||{});}catch(e){melde(e);}pane.classList.remove('geht');if(app)app.schliesse();},ruhig.matches?0:200);return;}
    if(app)app.schliesse();try{z.auf(o||{});}catch(e){melde(e);}
  }
  var lauf=0,herkunft=null;
  /** zu(ziel, {von, datum, aktivitaet, einheit, objekt, ort, direkt}) · direkt: ohne den Weg durchs Haus */
  function zu(id,o){
    o=o||{};var z=ZIELE[id],nr=++lauf;if(!z&&!o.ort)return Promise.resolve(false);
    if(document.body.classList.contains('profile-open')){try{closeProfile();}catch(e){}}
    try{if(document.querySelector('.sheet.on'))gmCloseSheets();}catch(e){}
    var objekt=o.objekt||(z&&z.objekt)||0;
    if(!objekt&&!o.ort||o.direkt){if(offen&&app)app.schliesse();z.auf(o);return Promise.resolve(true);}
    if(o.von&&o.von!=='basis'&&!offen)herkunft={seite:seite,y:window.scrollY,name:{heute:'Heute',plan:'Plan',akt:'Aktivitäten',dash:'Analyse'}[seite]||'Zurück'};
    var Z={objekt:objekt,ort:o.ort||null},neu=!app;if(neu)wartet=Z;
    if(!offen)tab('basis');
    return oeffne(Z).then(function(x){if(nr!==lauf||!x)return false;x.rueckweg(herkunft?herkunft.name:'');return Promise.resolve(x.erst).then(function(){if(nr!==lauf||!offen&&!fahrt)return false;return x.bringe({objekt:objekt,ort:o.ort});});}).then(function(da){return da&&angekommen(nr);})
      .then(function(da){if(!da||nr!==lauf||!offen)return false;if(id==='medaillen'&&o.von){neueMedaille(o.von==='mitteilung',nr);return true;}if(z&&!o.nurOrt){if(z.karte)starte(id,o);else return new Promise(function(r){setTimeout(function(){if(nr===lauf&&offen)starte(id,o);r(true);},ruhig.matches?0:360);});}return true;}).catch(function(e){melde(e);if(nr===lauf&&z)z.auf(o);return false;});
  }
  /* Steht die Kamera schon am Ziel, ist der Weg im Haus sofort fertig. Die Karte wartet trotzdem, bis die Seite gewechselt hat. */
  function angekommen(nr){return new Promise(function(r){(function pruefe(){if(nr!==lauf)r(false);else if(offen&&!fahrt)r(true);else if(!fahrt)r(false);else setTimeout(pruefe,40);})();});}
  /* Ein neuer Erfolg wird an der Wand einmal ins Licht gerückt, danach nie wieder. Antippen beendet es. */
  function neueMedaille(gemeldet,nr){try{
    var k='orvia_medaillen_gezeigt_'+(konto||'lokal'),S=JSON.parse(localStorage.getItem(k)||'null'),A=(app.medaillen||[]).filter(function(f){return f.m;}).map(function(f){return f.m;}),ab=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
    var n=A.filter(function(m){return m.date>=ab&&(S?S.indexOf(m.id)<0:gemeldet);}).sort(function(p,q){return String(q.date).localeCompare(String(p.date))||q.step-p.step;})[0];localStorage.setItem(k,JSON.stringify(A.map(function(m){return m.id;}).concat(S||[]).filter(function(x,i,l){return l.indexOf(x)===i;}).slice(0,300)));
    if(n)setTimeout(function(){if(nr===lauf&&offen&&app&&!app.raum.weg)app.zeigeMedaille(n.id);},ruhig.matches?0:420);}catch(e){melde(e);}}
  function zurueck(){lauf++;var h=herkunft;herkunft=null;if(app){app.rueckweg('');app.schliesse();}if(!h)return tab('heute');tab(h.seite);setTimeout(function(){if(seite===h.seite)window.scrollTo({top:h.y,behavior:'auto'});},ruhig.matches?120:180);}
  function gehe(id){return zu(id,{von:offen?'basis':seite});}
  /* Eine Handbewegung auf der Hotbar beendet offene Zielfahrten */
  wrap.addEventListener('pointerdown',function(){lauf++;herkunft=null;if(app)app.rueckweg('');},true);
  /* Profil liegt als eigene Ebene über der Seite: solange es offen ist, ruht die Raumansicht */
  try{new MutationObserver(function(){if(!offen||!app||fahrt)return;var p=document.body.classList.contains('profile-open');if((pane.style.visibility==='hidden')===p)return;pane.style.visibility=p?'hidden':'';document.body.classList.toggle('basecamp-an',!p);if(p)app.aus();else app.an().catch(melde);markiere();}).observe(document.body,{attributes:true,attributeFilter:['class']});}catch(e){}
  document.addEventListener('visibilitychange',function(){if(!app||!offen)return;if(document.hidden)app.aus();else if(!document.body.classList.contains('profile-open'))app.an().catch(melde);});
  /* Kontowechsel oder Abmelden: keine fremden Erfolge, keine alten Ziele */
  var konto=null;function werIst(){return (ORVIA.user&&ORVIA.user.id)||null;}konto=werIst();
  function pruefeKonto(){var k=werIst();if(k!==konto){konto=k;lauf++;herkunft=null;wartet=null;if(app){app.rueckweg('');app.schliesse();app.medaillenNeu();}try{window.dispatchEvent(new CustomEvent('orvia:konto',{detail:{an:!!k}}));}catch(e){}}}
  ['orvia:auth-ready','orvia:hydration-start','orvia:hydration-end','orvia:activity-updated'].forEach(function(n){window.addEventListener(n,function(){pruefeKonto();if(app&&offen&&!app.gewaehlt)app.medaillenNeu();});});
  /* ---------------------------------------------------------------- Haus auf Heute */
  var hk=document.createElement('button');hk.type='button';hk.id='hausknopf';hk.hidden=true;hk.setAttribute('aria-label','Zum Basecamp');hk.innerHTML='<span>Basecamp</span>';document.body.appendChild(hk);
  hk.onclick=function(){lauf++;herkunft=null;tab('basis');};
  function hausknopf(){
    var an=seite==='heute'&&!fahrt&&welt()&&scrollY<70&&!document.body.classList.contains('profile-open')&&!html.classList.contains('orvia-gated'),h=null;if(an)try{h=S.hausLage();}catch(e){}
    if(!h||h.y<80){hk.hidden=true;return;}hk.hidden=false;hk.style.width=Math.max(72,h.w)+'px';hk.style.height=Math.max(60,h.w*.62)+'px';hk.style.transform='translate3d('+Math.max(0,h.x-Math.max(72,h.w)*.62).toFixed(1)+'px,'+(h.y-Math.max(60,h.w*.62)*.62).toFixed(1)+'px,0)';
    html.style.setProperty('--haus-y',Math.round(h.y+h.w*.16)+'px');
  }
  var hq=0;function hausbald(){if(!hq)hq=requestAnimationFrame(function(){hq=0;hausknopf();});}
  ['scroll','resize','orvia:welt-bereit','orvia:launch-finish'].forEach(function(n){window.addEventListener(n,hausbald,{passive:true});});
  new MutationObserver(function(){pruefeKonto();hausbald();}).observe(html,{attributes:true,attributeFilter:['class','data-theme','data-orbit']});setTimeout(hausbald,300);
  html.style.setProperty('--haus-y',Math.round(1.115*Math.min(innerWidth,480))+'px');
  ORVIA.basecamp360={ziele:Object.keys(ZIELE).filter(function(k){return ZIELE[k].objekt;}),gehe:gehe,licht:licht,app:null,get offen(){return offen;}};
  ORVIA.weg={zu:zu,zurueck:zurueck,ziele:ZIELE,planTag:planTag,get seite(){return offen?'basis':seite;},get faehrt(){return fahrt?fahrt.von+'>'+fahrt.nach:'';},get herkunft(){return herkunft;}};
  window.addEventListener('orvia:tab-changed',markiere);
  setTimeout(function(){if(SEE&&SEE.vorladen)SEE.vorladen();},6000);
  /* Haus im Leerlauf in den Zwischenspeicher holen, nicht bei Sparmodus oder langsamem Netz */
  setTimeout(function(){var c=navigator.connection;if(app||modul||document.hidden||!navigator.onLine||(c&&(c.saveData||/2g|3g/.test(c.effectiveType||''))))return;var u=function(x){return new URL(x,document.baseURI).href;};import(u('js/basecamp/basecamp.js')).catch(function(){});
    fetch(u('assets/basecamp/welt.json')).then(function(r){return r.json();}).then(function(w){var l=w.licht[licht()]||w.licht.standard;(w.ankunft||[]).forEach(function(n){['raum.bin',l+'/klein.webp'].forEach(function(f){fetch(u('assets/basecamp/'+w.ordner+n+'/'+f)).catch(function(){});});});}).catch(function(){});},12000);
})();
