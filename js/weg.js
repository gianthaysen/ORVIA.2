/* ORVIA · Wege (v8-542)
   Eine Zielsteuerung für Hotbar, Wischen, Haus, Module, „Alle Bereiche", Mitteilungen und Zurück.
   Vier Bühnen in einer Welt: Heute und Plan (Landschaft, js/summit.js), Aktivitäten (See, js/see.js), Basecamp (js/basecamp).
   Zwischen Haus und Landschaft führt ein Motiv: Leuchte, Rahmen oder Kante im Raum trifft auf Gipfel, Grat oder Ufer (welt.json → motive, draussen).
   v8-543: Zwischen den Bühnen fliegt eine Kamera durch dieselbe Landschaft (js/flug.js) und ohne Halt weiter in jeden Raum (raum.js).
   Die Übergänge mit transform und opacity bleiben für reduzierte Bewegung, fehlende Bilder und Geräte ohne WebGL.
   Jeder Wechsel startet aus der sichtbaren Zwischenlage und ist jederzeit umlenkbar.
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
    var k=von+'>'+nach,tauch={s:3.1,p:haus()};
    if(rolle==='aus')return {'heute>basis':tauch,'plan>basis':{s:1.7,p:[0,.62]},'dash>basis':{s:1.15,p:[.1,.6]},'akt>basis':{s:1.7,p:[0,.34]},'basis>heute':{s:1.05,p:[.5,.5]},'basis>plan':{s:1.12,p:[.6,.3]},'basis>akt':{s:1.12,p:[.5,.6]}}[k]||RUHE;
    return {'basis>heute':{s:1.9,p:haus()},'basis>plan':{s:1.5,p:[0,.6]},'basis>dash':{s:1.15,p:[.1,.6]},'basis>akt':{s:1.5,p:[0,.34]},'heute>basis':{s:1.10,p:[.5,.55]},'plan>basis':{s:1.12,p:[.5,.6]},'dash>basis':{s:1.08,p:[.5,.5]},'akt>basis':{s:1.12,p:[.5,.62]}}[k]||RUHE;
  }
  var DAUER={'heute>basis':620,'basis>heute':600,'plan>basis':640,'basis>plan':640,'akt>basis':620,'basis>akt':620,'heute>akt':610,'akt>heute':610,'plan>akt':650,'akt>plan':650,'dash>akt':650,'akt>dash':650};
  /* Gegenstück draußen, in Bildbreiten: Gipfel (Punkt), Grat (Linie), Ufer (Linie) */
  function ankerDraussen(n){try{var V=S.view;if(n==='heute')return {x:V.apex[0]-V.home.x,y:V.apex[1],punkt:true};if(n==='plan'){var a=V.place(V.apex);return {x:a[0]-.095,y:a[1]+.145,w:-.98,l:.34};}}catch(e){}return n==='akt'?{x:.5,y:.735,w:0,l:.7}:null;}
  var funke=null,losZeit=0;
  function fuehre(raus,m,o,ms){                              /* goldene Linie oder Lichtpunkt wandert von Motiv zu Motiv */
    if(!m||m.x==null||!o||ruhig.matches)return;if(!funke){funke=document.createElement('i');funke.id='funke';funke.setAttribute('aria-hidden','true');document.body.appendChild(funke);}
    var W=innerWidth,H=innerHeight,linie=m.linie||!o.punkt,L=100,a={x:m.x*W,y:m.y*H,w:m.linie?m.w:(o.w||0),l:m.linie?Math.max(.08,Math.min(.6,m.l)):.02},b={x:o.x*W,y:o.y*W,w:o.punkt?a.w:o.w,l:o.punkt?.02:o.l};
    if(Math.cos(a.w)<0)a.w+=a.w>0?-Math.PI:Math.PI;if(b.w-a.w>Math.PI/2)b.w-=Math.PI;if(a.w-b.w>Math.PI/2)b.w+=Math.PI;
    var t=function(p){return 'translate('+(p.x-L/2).toFixed(1)+'px,'+(p.y-1).toFixed(1)+'px) rotate('+p.w.toFixed(4)+'rad) '+(linie?'scaleX('+(p.l*W/L).toFixed(4)+')':'scale(.42)');},k=raus?[a,b]:[b,a];funke.className=linie?'linie':'punkt';
    if(funke._a)funke._a.forEach(function(x){x.cancel();});funke._a=[funke.animate([{transform:t(k[0])},{transform:t(k[1])}],{duration:ms,easing:'cubic-bezier(.5,0,.2,1)',fill:'both'}),funke.animate([{opacity:0},{opacity:.95,offset:.2},{opacity:.95,offset:.7},{opacity:0}],{duration:ms,fill:'both'})];
  }
  /* Lage, bei der Punkt p (Bildanteile) an Stelle q steht. Der Bildrand bleibt immer bedeckt. */
  function legt(s,p,q,el){var w=el.offsetWidth||innerWidth,h=el.offsetHeight||innerHeight,k=function(v,g){return Math.min(0,Math.max(g*(1-s),v));};return 'matrix('+s+',0,0,'+s+','+k((q[0]-s*p[0])*w,w).toFixed(2)+','+k((q[1]-s*p[1])*h,h).toFixed(2)+')';}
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
  /* Schneefall wie draußen am Berg, Wind für alle Bühnen gemeinsam. Nur Gestaltung. */
  function wetter(nurWeg){var w=ORVIA.wind;if(nurWeg)return w?w.weg:0;var s=0;try{s=S.state.env.snowfall||0;}catch(e){}return {schnee:s,weg:w?w.weg:0,richtung:w?w.richtung:1};}
  function bereit(){return (modul||Promise.resolve()).then(function(x){return x&&x.erst;}).catch(function(){});}
  function markiereVorab(n){[].forEach.call(wrap.querySelectorAll('button[data-tab]'),function(k){k.classList.toggle('on',k.dataset.tab===n);});if(window._orviaTabSync&&n!=='basis')window._orviaTabSync();window.dispatchEvent(new Event('resize'));}
  /* ---------------------------------------------------------------- Kameraflug */
  var FL=ORVIA.flug,PUNKT={heute:'H',plan:'P',dash:'D',akt:'S',basis:'T'},SCHWUNG=.85,HINAUS=1.15,RAUS=[1.2,-5.5,.5],REIN=[-1.2,5.5,-.5],naechster=null,landung=null;
  function kannFliegen(){return !!(FL&&FL.bereit()&&welt()&&!(app&&app.raum&&app.raum.verloren));}
  var DG=ORVIA.diagnose||{auftrag:function(){return {merke:function(){},ende:function(){}};},melde:function(){}};
  function sicher(f){try{return f();}catch(e){melde(e);}}
  /* Aufsicht: Jede Fahrt hat eine Frist in sichtbarer Zeit. Läuft sie ab, landet die App ohne Animation am zuletzt gewählten Ziel.
     Die Uhr hängt an keinem Bild, keiner Grafik und keinem Versprechen. Zeit im Hintergrund zählt nicht mit. */
  function bewache(t,ms){
    t.rest=ms*(window.ORVIA_PRUEFSTAND?30:1);clearInterval(t.uhr);var vor=Date.now();
    t.uhr=setInterval(function(){var j=Date.now(),d=j-vor;vor=j;if(fahrt!==t){clearInterval(t.uhr);return;}if(document.hidden)return;t.rest-=Math.min(400,d);if(t.rest<=0){clearInterval(t.uhr);notlandung(t.nach,'Frist');}},120);
  }
  function notlandung(n,grund){
    var t=fahrt;DG.melde('notlandung',grund+' '+(t?t.von+'>'+t.nach:n));if(t&&t.akte)t.akte.ende('Notlandung '+grund);if(t)clearInterval(t.uhr);fahrt=null;rast='';hausDa=false;naechster=null;
    sicher(function(){var l=FL&&FL.laeuft;if(l)l.ab(false);});sicher(function(){if(app){app.fremd(null);if(app.raum&&app.raum.weg&&n!=='basis')app.raum.halt();}});sicher(function(){if(S&&S.halt)S.halt();});
    if(t&&t.gelandet)t.gelandet(false);if(seite!==n)sicher(function(){tauscheSeite(n,false);});seite=n;offen=n==='basis';flugAus(0);sicher(fertig);if(n==='basis')sicher(function(){oeffne(null);});
  }
  function flugAus(ms){var e=FL&&FL.el;if(!e)return;flugblende(0,ms);setTimeout(function(){if(!fahrt&&FL.el&&!FL.laeuft)FL.el.classList.remove('an');},ms+80);}
  /* Nachsehen, ob die Seite nach der Ankunft wirklich da ist. Stellt nur Sichtbarkeit wieder her, nie Inhalte oder Werte. Jeder Eingriff steht im Protokoll. */
  /* streng: ab einer Sekunde nach der Ankunft. Keine Einblendung dauert so lange, eine noch „laufende" steht also fest. */
  function nachsehen(streng){
    if(fahrt||document.hidden||S&&S.travelling||html.classList.contains('orvia-gated'))return;var n=offen?'basis':seite,e=$('tab-'+n),was=[];if(!e)return;
    if(html.dataset.fahrt){delete html.dataset.fahrt;was.push('Fahrtkennung');}
    if(e.classList.contains('hide')&&!document.body.classList.contains('profile-open')){sicher(function(){tauscheSeite(n,false);});e.classList.remove('hide');was.push('Seite verborgen');}
    var laeuft=e.getAnimations&&e.getAnimations().some(function(a){return a.playState==='running';});
    if((streng||!laeuft)&&+getComputedStyle(e).opacity<.99){if(e._bl){e._bl.cancel();e._bl=null;}if(e._fade){e._fade.cancel();e._fade=null;}if(e.getAnimations)e.getAnimations().forEach(function(a){a.cancel();});e.style.opacity='';was.push(laeuft?'Einblendung stand':'Inhalt unsichtbar');}
    var b=B[BUEHNE[n]];if(b&&b.el&&welt()&&!(b===B.berg&&b.el.closest('.gd-hero'))){if(b===B.see&&b.el.hidden){b.an(true);was.push('See');}if(!b.el._weg&&b.el.style.opacity){b.el.style.opacity='';was.push('Bühne');}}
    var f=FL&&FL.el;if(f&&!FL.laeuft&&f.classList.contains('an')){f.classList.remove('an');f.style.opacity=0;was.push('Flugbild');}
    if(document.body.classList.contains('basecamp-an')&&!offen){document.body.classList.remove('basecamp-an');was.push('Rollsperre');}
    var k=$('scrim');if(k&&k.classList.contains('on')&&!document.querySelector('.sheet.on')){k.classList.remove('on');k.style.opacity='';was.push('Schleier');}
    if(n==='plan'&&ORVIA.gipfelweg&&ORVIA.gipfelweg.sichern&&ORVIA.gipfelweg.sichern())was.push('Zielpfad');
    if(was.length)DG.melde('reparatur',n+': '+was.join(', '));
  }
  var schau=0;function schaunach(){clearTimeout(schau);schau=setTimeout(function(){sicher(function(){nachsehen(false);});schau=setTimeout(function(){sicher(function(){nachsehen(true);});schau=setTimeout(function(){sicher(function(){nachsehen(true);});},1200);},520);},520);}
  function meter(v){return v*.0113;}                         /* Tempo der Bahn an der Terrasse in Metern je ms */
  function flugblende(z,ms){var e=FL.el;if(!e)return;if(e._bl)e._bl.cancel();var v=+getComputedStyle(e).opacity;e.style.opacity=z;if(ms&&Math.abs(v-z)>.02)e._bl=e.animate([{opacity:v},{opacity:z}],{duration:ms,easing:'linear'});}
  var rast='',hausDa=false;                                 /* rast: Kamera wartet an diesem Punkt · hausDa: die Terrasse wird unter dem Flugbild mitgezeichnet */
  function hausAn(v){if(v===hausDa)return;hausDa=v;if(!v&&app)app.fremd(null);B.haus.an(v);}
  function fluege(von,nach){
    var weiter=!!(fahrt&&fahrt.flug)&&!fahrt.innen,t={von:von,nach:nach,flug:true},alte=inhalt(seite),neu=inhalt(nach),x=B[BUEHNE[seite]],y=B[BUEHNE[nach]],mit=nach==='basis'&&naechster?SCHWUNG:0,voll=weiter,da=false,gelandet=null;if(fahrt){clearInterval(fahrt.uhr);if(fahrt.akte)fahrt.akte.ende('umgelenkt');if(fahrt.gelandet)fahrt.gelandet(false);}fahrt=t;t.akte=DG.auftrag('Flug',von,nach);bewache(t,3600);
    html.dataset.fahrt=von+'>'+nach;hausknopf();document.body.classList.remove('basecamp-an');markiereVorab(nach);clearTimeout(losZeit);
    landung=nach==='basis'?new Promise(function(r){gelandet=t.gelandet=r;}):null;if(von==='basis'||nach==='basis')pane.classList.add('los');
    /* Seiteninhalt: alt löst sich sofort, neu erscheint erst am Ziel */
    var anders=alte!==neu,aus=alte&&anders&&!alte.classList.contains('hide')?blende(alte,+getComputedStyle(alte).opacity,0,120):Promise.resolve();if(neu&&anders)neu.style.opacity='0';
    aus.then(function(){if(fahrt!==t)return;if(seite!==nach)tauscheSeite(nach,false);if(alte&&anders){if(alte._bl){alte._bl.cancel();alte._bl=null;}alte.style.opacity='';}}).catch(melde);
    function zeigeNeu(){if(da)return;da=true;if(neu){neu.style.opacity='';blende(neu,0,1,460);}if(nach==='basis'&&!mit)pane.classList.remove('los');}
    function bild(k,p,T){
      if(fahrt!==t)return;
      if(T>0){var s=Math.max(0,Math.min(1,(T-.38)/.26));s=s*s*(3-2*s);hausAn(true);if(app)app.fremd(k);var fe=FL.el;if(fe){if(fe._bl){fe._bl.cancel();fe._bl=null;}fe.style.opacity=1-s;}voll=true;}
      else{if(hausDa&&nach!=='basis')hausAn(false);if(!voll){voll=true;flugblende(1,100);setTimeout(function(){if(fahrt===t)x.an(false);},150);}}
      if(nach!=='basis'){if(p>.62&&!t.y){t.y=true;ruhe(y.el,endlage(nach));y.an(true);}if(p>.80)zeigeNeu();}
      else if(p>.86&&app&&app.bereit&&T>0)zeigeNeu();
    }
    function los(ab,zu,v0,zeit){rast='';var o={bild:bild,v0:v0||0,zeit:zeit||1,v1:zu==='T'?mit:0};if(nach==='heute'||von==='heute')o.x=kamera('heute').x;var z=FL.fliege(ab,zu,o);return z?z.ende.then(function(g){if(g&&fahrt===t&&zu==='B')rast='B';return g;}):Promise.resolve(false);}
    function schluss(gut){
      if(fahrt!==t)return false;t.akte.ende(gut?'angekommen':'ohne Flug gelandet');if(seite!==nach)sicher(function(){tauscheSeite(nach,false);});seite=nach;zeigeNeu();rast='';
      if(nach==='basis'){B.haus.an(true);hausDa=false;sicher(function(){if(app){app.fremd(null);app.gelandet(gut?meter(mit):0,REIN);if(app.nachladen)app.nachladen();}});}else{y.an(true);hausAn(false);}
      fertig();if(mit){pane.classList.add('los');setTimeout(function(){if(!fahrt)pane.classList.remove('los');},90);}
      flugAus(nach==='basis'?0:180);if(gelandet)gelandet(true);naechster=null;return true;
    }
    var ab=rast||PUNKT[von];
    if(nach==='basis'){
      if(!app)oeffne(null);
      if(app&&app.bereit&&app.raum.jetzt&&app.raum.ort==='terrasse'&&!app.raum.weg){app.an().catch(melde);return los(ab,'T').then(schluss).catch(function(e){melde(e);if(fahrt===t)notlandung(nach,'Fehler');});}
      bewache(t,13500);t.akte.merke('Haus lädt');
      /* Haus noch nicht geladen: bis vor die Tür fliegen und dort warten */
      var hin=document.createElement('div');hin.className='weg-hinweis';hin.textContent='Basecamp wird geöffnet';hin.setAttribute('role','status');var hu=setTimeout(function(){if(fahrt===t)document.body.appendChild(hin);},1400);los(ab,'B');
      return Promise.race([bereit().then(function(){return fahrt===t&&app?app.anflug():false;}),new Promise(function(r){setTimeout(r,9000);})]).catch(melde).then(function(ok){
        clearTimeout(hu);hin.remove();if(fahrt!==t)return false;bewache(t,3600);return ok?los('B','T').then(schluss):schluss(false);}).catch(function(e){melde(e);hin.remove();if(fahrt===t)notlandung(nach,'Fehler');});
    }
    if(von==='basis'&&!weiter&&app&&app.bereit&&app.raum.jetzt){   /* erst rückwärts aus dem Raum, dann ohne Halt hinaus in die Landschaft */
      t.innen=true;t.raum=app.raum.weg?app.raum.weg.von:app.raum.ort;return app.hinaus(meter(HINAUS),RAUS).then(function(v){if(fahrt!==t)return false;t.innen=false;if(v===false)return schluss(false);hausDa=true;bewache(t,3600);return los('T',PUNKT[nach],v?HINAUS:0,v?.78:1).then(schluss);}).catch(function(e){melde(e);if(fahrt===t)notlandung(nach,'Fehler');});
    }
    return los(ab,PUNKT[nach]).then(schluss).catch(function(e){melde(e);if(fahrt===t)notlandung(nach,'Fehler');});
  }
  function fahre(von,nach,fort){
    if(fahrt&&fahrt!==fort){clearInterval(fahrt.uhr);if(fahrt.akte)fahrt.akte.ende('umgelenkt');}
    var t=fahrt=fort||{von:von,nach:nach},x=B[BUEHNE[von]],y=B[BUEHNE[nach]],k=von+'>'+nach,gleich=x===y,mot=null;
    if(app&&app.bereit&&app.motiv&&(von==='basis'||nach==='basis')&&!gleich)try{mot=app.motiv(von==='basis'?nach:von);}catch(e){}
    var ms=ruhig.matches?140:(mot&&mot.ms||DAUER[k]||600);
    if(!t.akte)t.akte=DG.auftrag('Blende',von,nach);bewache(t,nach==='basis'&&!(app&&app.bereit)&&!t.wartete?6500:ms*2+1800);
    html.dataset.fahrt=k;hausknopf();x.an(true);document.body.classList.remove('basecamp-an');
    /* Haus noch nicht geladen: langsam darauf zu gehen, statt eine leere Fläche zu zeigen */
    if(nach==='basis'&&!(app&&app.bereit)&&!t.wartete){
      t.wartete=true;markiereVorab('basis');oeffne(null);var z=x.el;if(z&&!ruhig.matches){var n0=jetzt(z);bewege(z,n0,m({s:1.32,p:lage(von,nach,'aus').p},z),2600,[[0,n0.o],[1,1]],'cubic-bezier(.3,.5,.4,1)');}
      var hin=document.createElement('div');hin.className='weg-hinweis';hin.textContent='Basecamp wird geöffnet';hin.setAttribute('role','status');var hu=setTimeout(function(){document.body.appendChild(hin);},700);
      return Promise.race([bereit(),new Promise(function(r){setTimeout(r,4200);})]).then(function(){clearTimeout(hu);hin.remove();if(fahrt!==t)return false;return fahre(von,nach,t);}).catch(function(e){melde(e);hin.remove();if(fahrt===t)notlandung(nach,'Fehler');});
    }
    y.an(true);
    /* Werte und Beschriftung lösen sich in den ersten 18 Prozent und kommen erst mit der Ankunft */
    clearTimeout(losZeit);if(!gleich){pane.classList.toggle('los',von==='basis'||nach==='basis');if(nach==='basis')losZeit=setTimeout(function(){pane.classList.remove('los');},ms*.66);}
    var alte=inhalt(von),neu=inhalt(nach);
    /* Inhalt: alt aus, tauschen, neu ein. Die Bühnen laufen währenddessen auf dem Compositor weiter. */
    var aus=alte&&!alte.classList.contains('hide')?blende(alte,+getComputedStyle(alte).opacity,0,ruhig.matches?80:130):Promise.resolve();
    aus=aus.then(function(){if(fahrt!==t)return;tauscheSeite(nach,false);if(alte&&alte._bl){alte._bl.cancel();alte._bl=null;}if(neu)return blende(neu,0,1,ruhig.matches?120:Math.min(260,ms*.42),ruhig.matches?0:Math.max(40,ms*.30));});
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
        }else if(mot&&!wieder&&k!=='heute>basis'&&x.el&&y.el&&welt()){
          /* Haus ↔ Landschaft: das Motiv im Raum und sein Gegenstück draußen treffen sich in der Bildmitte zwischen beiden */
          var raus=von==='basis',o=ankerDraussen(raus?nach:von),hw=innerWidth/innerHeight,p1=mot.x!=null?[mot.x,mot.y]:[.5,.4],p2=o?[o.x,o.y*hw]:[.5,.4],M2=[(p1[0]+p2[0])/2,(p1[1]+p2[1])/2],von2=raus?p1:p2,zu2=raus?p2:p1,q1=k==='basis>heute'?haus():null;
          fuehre(raus,mot,o,ms);x.el.style.zIndex='';
          ps.push(bewege(x.el,a,legt(1.36,von2,M2,x.el),ms,[[0,a.o],[.32,a.o],[.58,0],[1,0]],'cubic-bezier(.5,0,.6,.5)'),
            bewege(y.el,{t:q1?m({s:1.5,p:q1},y.el):legt(1.30,zu2,M2,y.el)},m(endlage(nach),y.el),ms,[[0,0],[.24,0],[.52,1],[1,1]],'cubic-bezier(.25,.6,.25,1)'));
        }else{if(x.el){x.el.style.zIndex='';ps.push(bewege(x.el,a,m(lage(von,nach,'aus'),x.el),ms,[[0,a.o],[.42,a.o],[.86,0],[1,0]],'cubic-bezier(.5,0,.7,.4)'));}
        if(y.el)ps.push(bewege(y.el,wieder?c:{t:m(lage(von,nach,'ein'),y.el)},m(endlage(nach),y.el),ms,[[0,wieder?c.o:0],[.30,wieder?Math.max(c.o,.15):0],[.72,1],[1,1]],'cubic-bezier(.2,.6,.25,1)'));}
      }
    }
    if(nach==='basis')oeffne(t.ziel);
    /* Stockt die Grafik, endet die Fahrt trotzdem: die Zielseite ist dann ohne Bewegung da */
    return Promise.race([Promise.all(ps),new Promise(function(r){setTimeout(r,ms*2+1200);})]).then(function(){if(fahrt!==t)return false;t.akte.ende('angekommen');if(seite!==nach)tauscheSeite(nach,false);fertig();if(nach==='basis'&&app&&app.nachladen)app.nachladen();return true;}).catch(function(e){melde(e);if(fahrt===t)notlandung(nach,'Fehler');});
  }
  function fertig(){                                         /* Ruhezustand herstellen: nur die aktuelle Bühne lebt */
    if(fahrt){clearInterval(fahrt.uhr);if(fahrt.akte)fahrt.akte.ende('sofort');}fahrt=null;delete html.dataset.fahrt;clearTimeout(losZeit);pane.classList.remove('los');
    ['berg','see','haus'].forEach(function(k){var hier=BUEHNE[seite]===k;B[k].an(hier);ruhe(B[k].el,hier?endlage(seite):null);});if(funke&&funke._a){funke._a.forEach(function(x){x.cancel();});funke._a=null;}
    ['heute','plan','akt','dash'].forEach(function(n){var e=$('tab-'+n);if(!e)return;e.style.opacity='';if(e._bl&&!(n===seite&&e._bl.playState==='running')){e._bl.cancel();e._bl=null;}});
    if(!offen&&app)app.aus();if(S&&S.layer&&BUEHNE[seite]!=='berg')S.layer.classList.remove('halten');
    if(!offen&&pane.classList.contains('verdeckt')){pane.classList.remove('verdeckt');pane.inert=false;}profilstand();hausknopf();if(seite==='akt'&&SEE&&SEE.angekommen)SEE.angekommen();
    if(seite==='plan'&&!offen)sicher(function(){if(ORVIA.gipfelweg&&ORVIA.gipfelweg.sichern)ORVIA.gipfelweg.sichern();});schaunach();
  }
  window.showTab=function(n,glatt){
    try{return wechsle.apply(this,arguments);}catch(e){melde(e);if(BUEHNE[n])notlandung(n,'Fehler');}
  };
  function wechsle(n,glatt){
    try{if(typeof gmCloseSheets==='function'&&document.querySelector('.sheet.on')&&!behalte)gmCloseSheets();}catch(e){}
    var von=fahrt?fahrt.nach:seite;
    if(n==='mehr'||!BUEHNE[n]){var r=alt.apply(this,arguments);markiere();return r;}
    if(!glatt||von===n&&!fahrt){if(fahrt){clearInterval(fahrt.uhr);if(fahrt.gelandet)fahrt.gelandet(false);sicher(function(){if(FL&&FL.laeuft)FL.laeuft.ab(false);flugAus(0);});}tauscheSeite(n,false,arguments);if(n==='basis')oeffne(null);fertig();return;}
    if(von===n)return;
    if(!fahrt&&BUEHNE[von]==='berg'&&BUEHNE[n]==='berg'&&von!=='dash'&&n!=='dash'){alt.apply(this,arguments);offen=false;seite=n;markiere();hausknopf();schaunach();return;}   /* Heute ↔ Plan fährt js/summit.js selbst */
    if(fahrt&&fahrt.flug||!fahrt&&kannFliegen()&&BUEHNE[von]!==BUEHNE[n]){   /* Kameraflug. Läuft schon einer, übernimmt der neue Ort, Richtung und Tempo */
      var f0=fahrt;if(f0&&f0.innen){if(n!=='basis')return fluege('basis',n);
        fahrt=null;if(seite!=='basis')tauscheSeite('basis',false);offen=true;fertig();app.geh(f0.raum);return;}   /* noch im Haus: umkehren */
      return fluege(von,n);}
    if(fahrt&&fahrt.von===n&&seite===fahrt.von){             /* umgekehrt, bevor die Seite getauscht war */
      var q=fahrt;fahrt=null;var e=inhalt(n);if(e&&e._bl){e._bl.cancel();e._bl=null;}seite=q.nach;fahre(q.nach,n);return;}
    return fahre(von,n);
  }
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
    if(!x||!x.date||x.woche)return null;try{var l=(ORVIA.achievements.LADDERS||[]).filter(function(q){return q.id===x.ladderId;})[0]||{};
      var A=listActivitiesUnified(2000).filter(function(a){return a&&a.status==='completed'&&String(a.startedAt||'').slice(0,10)===x.date&&(!l.sport||a.sportId===l.sport);});
      var B0=x.beleg&&listActivitiesUnified(2000).filter(function(a){return (a.id||a.clientRecordId)===x.beleg;})[0];if(B0)A=[B0];else if(x.beleg!==undefined&&x.beleg===null&&/total|sessions|gain/.test(x.ladderId||''))return null;if(!A.length)return null;A.sort(function(p,q){return ((q.summary||{}).distanceKm||0)-((p.summary||{}).distanceKm||0);});var a=A[0],vm={};try{vm=activityDetailViewModel(a)||{};}catch(e){}
      return {id:a.clientRecordId||a.id,titel:vm.title||null,sport:vm.sportLabel||null,oeffne:function(){zu('einheit',{aktivitaet:a.clientRecordId||a.id,von:'basis'});}};}catch(e){return null;}
  }
  function oeffne(Z){
    if(app){app.an().catch(melde);if(!Z&&!app.gewaehlt)app.medaillenNeu();return Promise.resolve(app);}
    if(modul)return modul;
    modul=import(new URL('js/basecamp/basecamp.js',document.baseURI).href).then(function(M){return M.erstelle(pane,{pfad:new URL('assets/basecamp/',document.baseURI).href,licht:licht,unten:'calc(env(safe-area-inset-bottom,0px) + var(--leiste,86px))',medaillen:medaillen,register:register,einheit:einheitZu,
        werte:ORVIA.raumwerte?ORVIA.raumwerte.hole:undefined,wetter:wetter,kz:{kennzahl:ORVIA.kennzahl,sport:ORVIA.raumwerte&&ORVIA.raumwerte.sport,spanne:ORVIA.raumwerte&&ORVIA.raumwerte.spanne},menge:function(a,m){return ORVIA.ernaehrung.schnell(a,m);},text:Object.assign({titel:ORVIA.raumwerte&&ORVIA.raumwerte.titel},ORVIA.raumwerte&&ORVIA.raumwerte.text),haptik:function(a){try{ORVIA.nativ&&ORVIA.nativ.haptik(a);}catch(e){}},
        /* aus der Liste oder zu einem anderen Raum: direkt dorthin. Am Ort: sofort öffnen. */
        ziel:function(id,objekt,vonListe,o){o=o||{};var z=ZIELE[id];if(!z)return;if(o.direkt)return void zu(id,{direkt:true});if(vonListe&&z.objekt||z.modus==='raum')zu(id,{objekt:z.objekt,von:'basis'});else starte(id,o);},zurueck:zurueck,
        /* Grafik kam nicht zurück: Haus mit frischer Zeichenfläche neu aufbauen */
        neustart:function(){DG.melde('zeichnen','Haus neu aufgebaut');var war=offen;app=null;modul=null;ORVIA.basecamp360.app=null;pane.innerHTML='';if(fahrt)notlandung(fahrt.nach,'Grafik');else if(war)oeffne(null);}});})
      .then(function(x){app=x;ORVIA.basecamp360.app=x;x.oeffne(wartet||Z);wartet=null;if(!offen&&!fahrt)x.aus();return x;})
      .catch(function(e){modul=null;melde(e);pane.innerHTML='<div class="bc-fehl">Das Basecamp konnte nicht geladen werden.<button type="button" class="btn">Erneut versuchen</button><button type="button" class="btn sec">Analyse öffnen</button></div>';var k=pane.querySelectorAll('button');k[0].onclick=function(){pane.innerHTML='';oeffne(Z);};k[1].onclick=function(){ORVIA.weg.zu('analyse',{direkt:true});};});
    return modul;
  }
  var wartet=null;
  /* ---------------------------------------------------------------- Ziele. objekt/ort: Stelle im Haus · karte: öffnet über dem Raum */
  function analyse(s){tab('dash');try{gmSetAnaSeg(s);}catch(e){}window.scrollTo(0,0);}
  function profil(r){openProfile();if(r){try{_gmProfDirectEntry=true;}catch(e){}gmOpenProfPage(r);}}
  function metrik(k){return function(o){openMetric(k,o&&o.datum&&o.datum!==todayStr()?null:undefined);};}
  /* Jedes Ziel sagt selbst, wie es erscheint:
     raum   die Werte stehen am Gegenstand, sicht wählt die Ansicht · karte  öffnet über dem Raum
     seite  eigene Seite, verlässt den Raum (nur, wenn es so heißt) · profil Systemseite über dem Raum
     auf    öffnet das Ziel, ersatz öffnet es ohne Raum (ohne Grafik, Raum nicht ladbar) */
  function K(name,gruppe,objekt,modus,f,mehr){var z={name:name,gruppe:gruppe,objekt:objekt,modus:modus,auf:f};for(var k in mehr||{})z[k]=mehr[k];z.karte=modus==='karte';return z;}
  function formular(a){return function(){return ORVIA.formular.oeffne(a);};}
  function nahrung(a,m){return function(){return m==='verlauf'?ORVIA.ernaehrung.verlauf(a):ORVIA.ernaehrung.eintragen(a,m);};}
  function N(a,name,worte){return K(name,'Körper und Ernährung',6,'raum',null,{sicht:a,worte:worte,ersatz:nahrung(a,'verlauf')});}
  function N2(a,m){return {name:ORVIA.ernaehrung?ORVIA.ernaehrung.ART[a].t:a,objekt:6,modus:'karte',auf:nahrung(a,m)};}
  var ZIELE={
    lab:K('Performance Lab','Leistung',1,'raum',null,{worte:'rennrad radtrainer training leistung',ersatz:function(){profil('lab');}}),
    vo2rad:K('VO₂max Radfahren','Leistung',1,'raum',null,{sicht:'rad',oft:4,worte:'vo2 vo2max rad ausdauer sauerstoff fitness',ersatz:metrik('vo2max_cycling')}),vo2lauf:K('VO₂max Laufen','Leistung',1,'raum',null,{sicht:'laufen',worte:'vo2 vo2max lauf sauerstoff fitness',ersatz:metrik('vo2max_running')}),
    ausdauer:K('Ausdauer und Entwicklung','Leistung',1,'raum',null,{sicht:'ausdauer',worte:'trainingszeit umfang wochen stunden',ersatz:function(){analyse('endurance');}}),leistung:K('FTP und Leistungswerte','Leistung',1,'karte',metrik('cycling_ftp'),{worte:'watt schwelle rad'}),last:K('Trainingslast','Leistung',1,'karte',function(){openLoadSheet();},{worte:'belastung form atl ctl tsb akut'}),ausdauerwert:K('Ausdauerwert','Leistung',1,'karte',metrik('endurance_score'),{worte:'garmin endurance score'}),
    'vo2rad-verlauf':{name:'VO₂max Radfahren, Verlauf',objekt:1,modus:'karte',auf:metrik('vo2max_cycling')},'vo2lauf-verlauf':{name:'VO₂max Laufen, Verlauf',objekt:1,modus:'karte',auf:metrik('vo2max_running')},
    gewicht:K('Gewicht','Körper und Ernährung',9,'raum',null,{oft:1,worte:'wiegen waage kg kilo koerpergewicht bmi',ersatz:function(){ORVIA.gewicht.verlauf();}}),'gewicht-neu':K('Gewicht eintragen','Körper und Ernährung',11,'karte',function(){ORVIA.gewicht.eintragen('gewicht');},{worte:'wiegen waage kg messen erfassen'}),'gewicht-verlauf':{name:'Gewichtsverlauf',objekt:9,modus:'karte',auf:function(){ORVIA.gewicht.verlauf();}},
    ernaehrung:K('Ernährung','Körper und Ernährung',6,'raum',null,{sicht:'alles',oft:2,worte:'essen naehrstoffe makros',ersatz:function(){ORVIA.ernaehrung.uebersicht();}}),wasser:N('wasser','Flüssigkeit','trinken wasser liter hydration'),protein:N('protein','Protein','eiweiss'),'energie-essen':N('energie','Energie aus Nahrung','kalorien kcal'),kh:N('kh','Kohlenhydrate','carbs zucker'),fett:N('fett','Fett','fette'),
    'wasser-neu':K('Flüssigkeit hinzufügen','Körper und Ernährung',6,'karte',nahrung('wasser','plus'),{worte:'trinken wasser liter erfassen eintragen'}),'protein-neu':K('Protein hinzufügen','Körper und Ernährung',6,'karte',nahrung('protein','plus'),{worte:'eiweiss essen erfassen eintragen'}),'energie-neu':N2('energie','plus'),'kh-neu':N2('kh','plus'),'fett-neu':N2('fett','plus'),
    'wasser-summe':N2('wasser','stand'),'protein-summe':N2('protein','stand'),'energie-summe':N2('energie','stand'),'kh-summe':N2('kh','stand'),'fett-summe':N2('fett','stand'),'wasser-verlauf':N2('wasser','verlauf'),'protein-verlauf':N2('protein','verlauf'),'energie-verlauf':N2('energie','verlauf'),'kh-verlauf':N2('kh','verlauf'),'fett-verlauf':N2('fett','verlauf'),
    'ernaehrung-ziele':K('Ernährungsziele anpassen','Körper und Ernährung',6,'karte',function(){ORVIA.ernaehrung.zieleAnpassen();},{worte:'kalorien kcal makros tagesziel'}),
    koerper:K('Körper und Muskeln','Körper und Ernährung',9,'seite',function(){analyse('body');},{worte:'koerperanalyse koerperfett muskulatur'}),
    schlaf:K('Schlaf','Erholung',7,'raum',null,{oft:3,worte:'nacht bett schlafdauer phasen rem tiefschlaf muede',ersatz:metrik('sleep_duration_min')}),'schlaf-verlauf':{name:'Nacht im Detail',objekt:7,modus:'karte',auf:metrik('sleep_duration_min')},
    energie:K('Energie','Erholung',3,'raum',null,{worte:'body battery akku stress bereitschaft tagesform',ersatz:metrik('body_battery')}),erholung:K('Erholung','Erholung',8,'raum',null,{worte:'regeneration hrv sauna recovery',ersatz:function(){analyse('recovery');}}),
    hrv:K('Herzfrequenzvariabilität','Erholung',8,'karte',metrik('hrv_ms'),{worte:'hrv puls nacht'}),ruhepuls:K('Ruhepuls','Erholung',7,'karte',metrik('resting_hr'),{worte:'puls herzfrequenz rhr'}),batterie:K('Body Battery','Erholung',3,'karte',metrik('body_battery'),{worte:'energie akku garmin'}),stress:K('Stress','Erholung',3,'karte',metrik('stress_avg'),{worte:'belastung anspannung'}),bereitschaft:K('Trainingsbereitschaft','Erholung',3,'karte',metrik('training_readiness'),{worte:'readiness garmin'}),
    'batterie-raum':{name:'Energie',objekt:3,modus:'raum',ersatz:metrik('body_battery')},
    medaillen:K('Medaillen','Erfolge',10,'profil',function(){profil('medals');setTimeout(function(){var m=document.querySelector('#gmProfPage .medal.gewaehlt');if(m)m.scrollIntoView({block:'center'});},80);},{worte:'erfolge auszeichnungen wand'}),rekorde:K('Bestzeiten','Erfolge',10,'profil',function(){profil('bestTimes');},{oft:5,worte:'erfolge rekorde pb bestleistung zeiten personal best'}),meilensteine:K('Meilensteine','Erfolge',10,'profil',function(){profil('milestones');},{worte:'erfolge fortschritt stufen ziele'}),
    analyse:K('Gesamtanalyse','Archiv und Analyse',2,'seite',function(){analyse('overview');},{worte:'auswertung trends zusammenhaenge statistik'}),'gesamt-ausdauer':{name:'Gesamtanalyse Ausdauer',modus:'seite',auf:function(){analyse('endurance');}},'gesamt-koerper':{name:'Gesamtanalyse Körper',modus:'seite',auf:function(){analyse('body');}},'gesamt-erholung':{name:'Gesamtanalyse Erholung',modus:'seite',auf:function(){analyse('recovery');}},
    archiv:K('Wochenarchiv','Archiv und Analyse',5,'raum',null,{worte:'wochenvergleich historie rueckblick bibliothek statistik',ersatz:function(){tab('akt');}}),kennzahlen:K('Alle Kennzahlen','Archiv und Analyse',5,'seite',function(){tab('dash');gmOpenMetricsLibrary();},{worte:'werte messwerte statistik bibliothek'}),verlauf:K('Alle Aktivitäten','Archiv und Analyse',5,'seite',function(){tab('akt');},{worte:'trainingshistorie einheiten laeufe fahrten'}),
    checkin:K('Morgen-Check-in','Eintragen',9,'karte',formular('morning'),{worte:'morgenbericht befinden beschwerden schlafqualitaet'}),abend:K('Abend-Check-in','Eintragen',6,'karte',formular('eve'),{worte:'abendwerte stimmung notiz'}),routinen:K('Routinen und Supplemente','Eintragen',6,'karte',formular('routinen'),{worte:'gewohnheiten nahrungsergaenzung abhaken'}),abendwerte:{name:'Abendwerte',objekt:6,modus:'karte',auf:formular('eve')},
    konto:K('Konto','Profil und Einstellungen',4,'profil',function(){profil('account');},{worte:'anmelden abmelden email passwort'}),garmin:K('Garmin und Geräte','Profil und Einstellungen',4,'profil',function(){profil('connections');},{worte:'uhr sync abgleich verbinden radcomputer'}),profil:K('Athletenprofil','Profil und Einstellungen',4,'profil',function(){profil();},{worte:'ich groesse alter ziele'}),mitteilungen:K('Mitteilungen','Profil und Einstellungen',4,'profil',function(){profil('notifications');},{worte:'benachrichtigungen push erinnerung'}),einstellungen:K('Einstellungen','Profil und Einstellungen',4,'profil',function(){profil('settings');},{worte:'design darstellung sprache optionen'}),
    assistent:K('ORVIA Assistent','Archiv und Analyse',4,'karte',function(){if(ORVIA.kiDialog)ORVIA.kiDialog.assistent();},{worte:'ki gespraech woche ziel auswertung laptop schreibtisch fragen',oft:0}),'woche-planen':{name:'Woche anpassen',modus:'seite',auf:function(o){tab('plan');setTimeout(function(){var D=ORVIA.kiDialog;if(!D)return;if(ORVIA.kiPlan&&!ORVIA.kiPlan.an())return D.assistent();var m=null;if(o&&o.datum)try{m=ORVIA.kiSprache.montag(o.datum);}catch(e){}D.woche({woche:m});},ruhig.matches?120:760);}},auswertung:{name:'Auswertung',modus:'seite',auf:function(o){ZIELE.einheit.auf(o);setTimeout(function(){ORVIA.kiDialog&&ORVIA.kiDialog.auswertung(o.aktivitaet);},ruhig.matches?320:900);}},
    eintragen:{name:'Eintragen',modus:'karte',auf:function(){gmOpenQA();}},
    heute:{name:'Heute',modus:'seite',auf:function(){tab('heute');}},aktivitaeten:{name:'Aktivitäten',modus:'seite',auf:function(){tab('akt');}},basecamp:{name:'Basecamp',modus:'seite',auf:function(){tab('basis');}},
    plan:{name:'Plan',modus:'seite',auf:function(o){tab('plan');if(o&&o.datum)setTimeout(function(){planTag(o.datum,o.einheit);},ruhig.matches?250:760);}},
    einheit:{name:'Einheit',modus:'seite',auf:function(o){if(seite!=='akt'||offen)tab('akt');setTimeout(function(){try{if(o.aktivitaet&&_resolveActivityAny(o.aktivitaet)){try{ORVIA.see.einheit&&ORVIA.see.einheit(o.aktivitaet);}catch(e){}gmOpenActivityPage(o.aktivitaet);}else hinweis('Diese Einheit ist nicht mehr vorhanden.');}catch(e){melde(e);}},ruhig.matches?220:520);}},
    zentrale:{name:'Mitteilungszentrale',modus:'karte',auf:function(){ORVIA.mitteilungen.zentrale();}}
  };
  /* Dieselben Ziele für Objekte, „Alle Bereiche" und Suche. Zuerst die Aufgabe, dann der Ort. */
  var IM={1:'Galerie',2:'Wohnen',3:'Wohnen',4:'Galerie',5:'Bibliothek',6:'Küche',7:'Schlafzimmer',8:'Sauna',9:'Bad',10:'Galerie',11:'Bad'};
  function register(){var o=Object.keys(ZIELE).filter(function(k){return ZIELE[k].gruppe;}).map(function(k){var z=ZIELE[k];return {id:k,name:z.name,gruppe:z.gruppe,objekt:z.objekt,ort:IM[z.objekt]||'',worte:z.worte||'',oft:z.oft||0};});
    o.push({id:'eintragen',name:'Schnellaktionen',gruppe:'Eintragen',objekt:0,ort:'',worte:'plus hinzufuegen training starten ziel termin',oft:0});return o;}
  function hinweis(t){try{if(typeof toast==='function')toast(t);else if(ORVIA.mitteilungen)ORVIA.mitteilungen.kurz(t);}catch(e){}}
  function planTag(datum,einheit){
    try{for(var i=0;i<7;i++)if(planLocalDateForIndex(i)===datum){var u=activeWeekPlan()[i]||[],k=einheit!=null?u.findIndex(function(x){return String(x.id)===String(einheit);}):u.length?0:-1;
        if(einheit!=null&&k<0){hinweis('Diese Einheit wurde geändert oder entfernt.');return false;}if(k>=0){openUnit(i,k,datum);return true;}return false;}
      hinweis('Dieser Tag liegt außerhalb der aktuellen Woche.');}catch(e){melde(e);}return false;
  }
  function starte(id,o){                                     /* Ziel öffnen, wenn der Ort erreicht ist */
    var z=ZIELE[id];if(!z)return;o=o||{};
    if(z.modus==='raum'){if(o.ohneRaum&&z.ersatz)z.ersatz(o);return;}
    if(z.modus==='karte'||!offen){try{z.auf(o);}catch(e){melde(e);}return;}
    if(z.modus==='profil'){pane.classList.add('geht');setTimeout(function(){try{z.auf(o);}catch(e){melde(e);}pane.classList.remove('geht');if(app)app.schliesse();},ruhig.matches?0:160);return;}
    if(app)app.schliesse();try{z.auf(o);}catch(e){melde(e);}
  }
  var lauf=0,herkunft=null;
  /** zu(ziel, {von, datum, aktivitaet, einheit, objekt, ort, direkt}) · direkt: ohne den Weg durchs Haus */
  function zu(id,o){
    o=o||{};var z=ZIELE[id],nr=++lauf;if(!z&&!o.ort)return Promise.resolve(false);
    if(document.body.classList.contains('profile-open')){try{closeProfile();}catch(e){}}
    try{if(document.querySelector('.sheet.on'))gmCloseSheets();}catch(e){}
    var objekt=o.objekt||(z&&z.objekt)||0;
    /* „Nur den Raum zeigen" bleibt „nur den Raum zeigen": mit Grafik der Raum, ohne Grafik eine Liste seiner Wege. Nie ungefragt ein Formular. */
    if(o.nurOrt&&o.ort){o=Object.assign({},o,{direkt:false});if(app&&app.ohneBild){if(offen)app.schliesse();return Promise.resolve(bereich(o.ort));}}
    naechster=null;if(!objekt&&!o.ort||o.direkt||app&&app.ohneBild){if(offen&&app)app.schliesse();if(z)(z.modus==='raum'?z.ersatz:z.auf)(o);return Promise.resolve(!!z);}
    if(o.von&&o.von!=='basis'&&!offen)herkunft={seite:seite,y:window.scrollY,name:{heute:'Heute',plan:'Plan',akt:'Aktivitäten',dash:'Analyse'}[seite]||'Zurück'};
    var Z={objekt:objekt,ort:o.ort||null,sicht:z&&z.sicht},neu=!app,flieg=!offen&&kannFliegen();if(neu&&!flieg)wartet=Z;if(flieg)naechster=Z;
    if(!offen)tab('basis');
    return oeffne(Z).then(function(x){if(nr!==lauf||!x)return false;x.rueckweg(herkunft?herkunft.name:'');return Promise.resolve(x.erst).then(function(){return flieg?landung:0;}).then(function(){if(nr!==lauf||!offen&&!fahrt)return false;return x.bringe({objekt:objekt,ort:o.ort,sicht:z&&z.sicht,offen:!!z&&z.modus==='raum'&&!o.nurOrt});});}).then(function(da){return da&&angekommen(nr);})
      .then(function(da){if(!da||nr!==lauf||!offen)return false;if(id==='medaillen'&&o.von&&o.von!=='basis'){neueMedaille(o.von==='mitteilung',nr);return true;}if(z&&!o.nurOrt&&z.modus!=='raum'){if(z.karte)starte(id,o);else return new Promise(function(r){setTimeout(function(){if(nr===lauf&&offen)starte(id,o);r(true);},ruhig.matches?0:240);});}return true;}).catch(function(e){melde(e);if(nr===lauf){if(o.nurOrt&&o.ort)bereich(o.ort);else if(z)(z.modus==='raum'?z.ersatz:z.auf)(o);}return false;});
  }
  var ORT={galerie:'Galerie',wohnen:'Wohnen',bibliothek:'Bibliothek',kueche:'Küche',schlafen:'Schlafzimmer',sauna:'Sauna',bad:'Bad'};
  function bereich(ort){
    var n=ORT[ort];if(!n)return false;var sh=document.getElementById('bereichSheet');if(!sh){sh=document.createElement('div');sh.className='sheet';sh.id='bereichSheet';sh.setAttribute('role','dialog');var d=document.getElementById('detailSheet');(d&&d.parentNode||document.body).appendChild(sh);}
    var L=register().filter(function(r){return r.ort===n;});if(ort==='bad')L.push({id:'erholung',name:'Zur Sauna: Erholung'});sh.setAttribute('aria-label',n);
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>'+n+'</h3></div></div>'+L.map(function(r){return '<button type="button" class="br-z" data-z="'+r.id+'"><b>'+r.name+'</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></button>';}).join('');
    sh.onclick=function(e){var b=e.target.closest('[data-z]');if(!b)return;gmCloseSheets();zu(b.dataset.z,{direkt:true});};gmOpenSheet('bereichSheet');return true;
  }
  /* Steht die Kamera schon am Ziel, ist der Weg im Haus sofort fertig. Die Karte wartet trotzdem, bis die Seite gewechselt hat. */
  function angekommen(nr){return new Promise(function(r){(function pruefe(){if(nr!==lauf)r(false);else if(offen&&!fahrt)r(true);else if(!fahrt)r(false);else setTimeout(pruefe,40);})();});}
  /* Ein neuer Erfolg wird an der Wand einmal ins Licht gerückt, danach nie wieder. Antippen beendet es. */
  function neueMedaille(gemeldet,nr){try{
    var k='orvia_medaillen_gezeigt_'+(konto||'lokal'),S=JSON.parse(localStorage.getItem(k)||'null'),A=(app.medaillen||[]).filter(function(f){return f.m;}).map(function(f){return f.m;}),ab=new Date(Date.now()-14*864e5).toISOString().slice(0,10);
    var n=A.filter(function(m){return m.date>=ab&&(S?S.indexOf(m.id)<0:gemeldet);}).sort(function(p,q){return String(q.date).localeCompare(String(p.date))||q.step-p.step;})[0];localStorage.setItem(k,JSON.stringify(A.map(function(m){return m.id;}).concat(S||[]).filter(function(x,i,l){return l.indexOf(x)===i;}).slice(0,300)));
    if(n)setTimeout(function(){if(nr===lauf&&offen&&app&&!app.raum.weg)app.zeigeMedaille(n.id);},ruhig.matches?0:420);}catch(e){melde(e);}}
  function zurueck(){lauf++;var h=herkunft;herkunft=null;if(app){app.rueckweg('');app.schliesse();}if(!h)return tab('heute');tab(h.seite);setTimeout(function(){if(seite===h.seite)window.scrollTo({top:h.y,behavior:'auto'});},ruhig.matches?120:180);}
  /* Liste und Wand gehören zusammen: dieselbe Medaille in der Galerie hervorheben */
  function medaille(id){window._medailleGewaehlt=id;if(app&&app.ohneBild)return Promise.resolve(false);return zu('',{ort:'galerie',nurOrt:true,von:offen?'basis':seite}).then(function(da){return !!(da&&offen&&app&&app.zeigeMedaille&&app.zeigeMedaille(id));});}
  function gehe(id){return zu(id,{von:offen?'basis':seite});}
  /* Eine Handbewegung auf der Hotbar beendet offene Zielfahrten */
  wrap.addEventListener('pointerdown',function(){lauf++;herkunft=null;if(app)app.rueckweg('');},true);
  /* Profil liegt als eigene Ebene über der Seite: solange es offen ist, ruht die Raumansicht */
  function profilstand(){if(!offen||!app||fahrt)return;var p=document.body.classList.contains('profile-open');if(pane.classList.contains('verdeckt')===p)return;pane.classList.toggle('verdeckt',p);pane.inert=p;document.body.classList.toggle('basecamp-an',!p);if(p){app.schliesse();app.aus(true);}else app.an().catch(melde);markiere();}
  try{new MutationObserver(profilstand).observe(document.body,{attributes:true,attributeFilter:['class']});}catch(e){}
  document.addEventListener('visibilitychange',function(){if(!app||!offen)return;if(document.hidden)app.aus(true);else if(!document.body.classList.contains('profile-open'))app.an().catch(melde);});
  /* Kontowechsel oder Abmelden: keine fremden Erfolge, keine alten Ziele */
  var konto=null;function werIst(){return (ORVIA.user&&ORVIA.user.id)||null;}konto=werIst();
  function pruefeKonto(){var k=werIst();if(k!==konto){konto=k;lauf++;herkunft=null;wartet=null;if(ORVIA.raumwerte)ORVIA.raumwerte.leere();if(app){app.rueckweg('');app.schliesse();app.medaillenNeu();app.kontoNeu();}try{window.dispatchEvent(new CustomEvent('orvia:konto',{detail:{an:!!k}}));}catch(e){}}}
  ['orvia:auth-ready','orvia:hydration-start','orvia:hydration-end','orvia:activity-updated'].forEach(function(n){window.addEventListener(n,function(){pruefeKonto();if(app&&offen&&!app.gewaehlt){app.medaillenNeu();app.werteNeu();}});});
  window.addEventListener('orvia:eingetragen',function(){if(app)app.werteNeu();});
  (function(){var f=window.gmStashResolved,t=0;if(typeof f==='function')window.gmStashResolved=function(){var r=f.apply(this,arguments);clearTimeout(t);t=setTimeout(function(){if(app&&offen)app.werteNeu();},120);return r;};})();
  /* ---------------------------------------------------------------- Haus auf Heute */
  var hk=document.createElement('button');hk.type='button';hk.id='hausknopf';hk.hidden=true;hk.setAttribute('aria-label','Zum Basecamp');hk.innerHTML='<span>Basecamp</span>';document.body.appendChild(hk);
  hk.onclick=function(){lauf++;herkunft=null;tab('basis');};
  function hausknopf(){
    var an=seite==='heute'&&!fahrt&&welt()&&scrollY<70&&!document.body.classList.contains('profile-open')&&!html.classList.contains('orvia-gated'),h=null;if(an)try{h=S.hausLage();}catch(e){}
    if(!h||h.y<80){hk.hidden=true;return;}hk.hidden=false;hk.style.width=Math.max(120,h.w)+'px';hk.style.height=Math.max(72,h.w*.52)+'px';hk.style.transform='translate3d('+Math.max(0,h.x-Math.max(120,h.w)*.5).toFixed(1)+'px,'+(h.y-Math.max(72,h.w*.52)*.70).toFixed(1)+'px,0)';
    html.style.setProperty('--haus-y',Math.round(h.y+h.w*.21)+'px');
  }
  var hq=0;function hausbald(){if(!hq)hq=requestAnimationFrame(function(){hq=0;hausknopf();});}
  ['scroll','resize','orvia:welt-bereit','orvia:launch-finish'].forEach(function(n){window.addEventListener(n,hausbald,{passive:true});});
  new MutationObserver(function(){pruefeKonto();hausbald();}).observe(html,{attributes:true,attributeFilter:['class','data-theme','data-orbit']});setTimeout(hausbald,300);
  html.style.setProperty('--haus-y',Math.round(1.115*Math.min(innerWidth,480))+'px');
  ORVIA.basecamp360={ziele:Object.keys(ZIELE).filter(function(k){return ZIELE[k].objekt;}),gehe:gehe,licht:licht,app:null,get offen(){return offen;}};
  ORVIA.weg={zu:zu,bereich:bereich,medaille:medaille,zurueck:zurueck,ziele:ZIELE,planTag:planTag,get seite(){return offen?'basis':seite;},get faehrt(){return fahrt?fahrt.von+'>'+fahrt.nach:'';},get herkunft(){return herkunft;}};
  window.addEventListener('orvia:tab-changed',markiere);
  setTimeout(function(){if(SEE&&SEE.vorladen)SEE.vorladen();},6000);
  /* Flugbilder (rund 1,5 MB je Licht) im Leerlauf laden. Bis dahin gelten die kurzen Übergänge. */
  /* Ruhiger Hintergrund der Datenseiten: dieselbe Welt, dasselbe Licht, stark verkleinert (rund 1 KB) */
  function weltbild(){try{var e=S.state.env;html.style.setProperty('--weltbild','url("'+new URL('assets/welt/'+(e.season.winter>.5?'winter':'sommer')+'-'+e.period+'.webp',document.baseURI).href+'")');}catch(x){}}
  weltbild();window.addEventListener('orvia:welt-bereit',weltbild);setInterval(weltbild,60000);
  function flugbilder(){var c=navigator.connection;if(!FL||document.hidden||ruhig.matches||!welt()||fahrt||(c&&(c.saveData||/2g/.test(c.effectiveType||''))))return;FL.lade();}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)schaunach();});window.addEventListener('pageshow',schaunach);
  setTimeout(flugbilder,2600);setInterval(flugbilder,30000);window.addEventListener('orvia:welt-bereit',function(){setTimeout(flugbilder,1200);});
  /* Haus im Leerlauf in den Zwischenspeicher holen, nicht bei Sparmodus oder langsamem Netz */
  setTimeout(function(){var c=navigator.connection;if(app||modul||document.hidden||!navigator.onLine||(c&&(c.saveData||/2g|3g/.test(c.effectiveType||''))))return;var u=function(x){return new URL(x,document.baseURI).href;};import(u('js/basecamp/basecamp.js')).catch(function(){});
    fetch(u('assets/basecamp/welt.json')).then(function(r){return r.json();}).then(function(w){var l=w.licht[licht()]||w.licht.standard;(w.ankunft||[]).forEach(function(n){['raum.bin',l+'/klein.webp'].forEach(function(f){fetch(u('assets/basecamp/'+w.ordner+(w.bilder&&w.bilder[n]||n)+'/'+f)).catch(function(){});});});}).catch(function(){});},12000);
})();
