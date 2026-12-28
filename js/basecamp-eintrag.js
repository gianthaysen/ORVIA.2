/* ORVIA Basecamp · Anschluss an die App. Standard: AUS.
   Einschalten nur auf diesem Gerät: Adresse mit ?basecamp=1 öffnen. Ausschalten: ?basecamp=0.
   Aus = kein Unterschied zu v8-537, keine Datei des Basecamps wird geladen.
   Diese Datei liest und schreibt keine Trainings-, Garmin- oder Profildaten. Sie ruft nur vorhandene Öffnen-Funktionen auf. */
(function(){
  'use strict';
  var KEY='orvia.basecamp',q=null;
  try{q=new URLSearchParams(location.search).get('basecamp');if(q==='1')localStorage.setItem(KEY,'1');if(q==='0')localStorage.removeItem(KEY);}catch(e){}
  var an=false;try{an=localStorage.getItem(KEY)==='1';}catch(e){}
  if(!an)return;
  var wrap=document.querySelector('.tabwrap');if(!wrap||typeof window.showTab!=='function')return;
  function knopf(n){return wrap.querySelector('button[data-tab="'+n+'"]');}
  /* Hotbar: Heute · Plan · Aktivitäten · Basecamp. Analyse und Profil bleiben als Ziele erhalten, nur ihr Knopf entfällt.
     Community folgt erst, wenn es sie gibt. */
  var b=document.createElement('button');b.type='button';b.dataset.tab='basis';b.setAttribute('aria-label','Basecamp');
  b.innerHTML='<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12.5 12 5l9.5 7.5M5 10.8V19h14v-8.2M10 19v-5.2h4V19"/></svg><span class="tl">Basecamp</span>';
  wrap.insertBefore(b,knopf('dash'));
  ['dash','mehr'].forEach(function(n){var x=knopf(n);if(x){x.style.display='none';x.tabIndex=-1;}});
  [['heute','Heute'],['akt','Aktivitäten']].forEach(function(p){var x=knopf(p[0]);if(x){x.setAttribute('aria-label',p[1]);var l=x.querySelector('.tl');if(l)l.textContent=p[1];}});
  try{var O=ORVIA.tabSwipe.ORDER;O.splice(0,O.length,'heute','plan','akt','basis');}catch(e){}
  var pane=document.createElement('div');pane.id='tab-basis';pane.className='hide noswipe';pane.setAttribute('data-noswipe','');document.body.appendChild(pane);
  var st=document.createElement('style');st.textContent='#tab-basis{position:fixed;inset:0;z-index:30;background:#0b0c0f}#tab-basis.hide{display:none}body.basecamp-an{overflow:hidden}body.basecamp-an .summit-object,body.basecamp-an .summit-flurry{display:none!important}#tab-basis{transition:opacity .28s}#tab-basis.geht{opacity:0}@media(prefers-reduced-motion:reduce){#tab-basis{transition:none}}';document.head.appendChild(st);
  /* Die Bildansicht aus v8-537 bleibt unberührt. Ihr Knopf im Profil führt hier in das begehbare Haus. */
  document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-bc-open]')){e.preventDefault();e.stopImmediatePropagation();closeProfile();setTimeout(function(){tab('basis');},60);}},true);
  var modul=null,app=null,offen=false;
  function licht(){try{return ORVIA.summit.state.env.period;}catch(e){var h=new Date().getHours();return h<6||h>=20?'nacht':h<9?'morgen':h<16?'tag':'abend';}}
  function markiere(){                                       /* Analyse und Profil gehören in der Hotbar zum Basecamp */
    var d=knopf('dash'),m=knopf('mehr'),hier=offen||(d&&d.classList.contains('on'))||(m&&m.classList.contains('on'));
    if(b.classList.contains('on')!==!!hier){b.classList.toggle('on',!!hier);if(hier)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');window.dispatchEvent(new Event('resize'));}
  }
  var alt=window.showTab;
  window.showTab=function(n,glatt){
    if(n!=='basis'){var r=alt.apply(this,arguments);if(offen){offen=false;pane.classList.add('hide');document.body.classList.remove('basecamp-an');if(app)app.aus();}markiere();return r;}
    alt.call(this,'basis',false);pane.classList.remove('hide','geht');document.body.classList.add('basecamp-an');offen=true;markiere();oeffne();
  };
  function oeffne(){
    if(app){app.an();return;}
    if(modul)return;
    modul=import(new URL('js/basecamp/basecamp.js',document.baseURI).href).then(function(M){return M.erstelle(pane,{pfad:new URL('assets/basecamp/',document.baseURI).href,licht:licht,ziel:gehe,unten:'calc(env(safe-area-inset-bottom,0px) + 92px)'});})
      .then(function(x){app=x;ORVIA.basecamp360.app=x;if(!offen)x.aus();})
      .catch(function(e){modul=null;try{console.error('[Basecamp]',e);}catch(_){}pane.innerHTML='<div style="position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:14px;color:#f4f1ea;padding:24px;font:500 16px/1.45 Inter,system-ui">Das Basecamp konnte nicht geladen werden.<button type="button" class="btn">Erneut versuchen</button></div>';pane.querySelector('button').onclick=function(){pane.innerHTML='';oeffne();};});
  }
  function tab(n){if(typeof window._orviaGoTab==='function')window._orviaGoTab(n);else window.showTab(n);markiere();}
  function analyse(s){tab('dash');try{gmSetAnaSeg(s);}catch(e){}window.scrollTo(0,0);}
  function profil(r){openProfile();if(r){try{_gmProfDirectEntry=true;}catch(e){}gmOpenProfPage(r);}}
  /* Ziel-Kennung aus welt.json → vorhandene Funktion der App */
  var ZIELE={
    ausdauer:function(){analyse('endurance');},vo2lauf:function(){openMetric('vo2max_running');},vo2rad:function(){openMetric('vo2max_cycling');},last:function(){openLoadSheet();},leistung:function(){profil('performance');},
    analyse:function(){analyse('overview');},koerper:function(){analyse('body');},kennzahlen:function(){tab('dash');gmOpenMetricsLibrary();},
    erholung:function(){analyse('recovery');},batterie:function(){openMetric('body_battery');},stress:function(){openMetric('stress_avg');},
    konto:function(){profil('account');},garmin:function(){profil('connections');},einstellungen:function(){profil('settings');},profil:function(){profil();},
    verlauf:function(){tab('akt');},rekorde:function(){profil('bestTimes');},medaillen:function(){profil('medals');},
    ernaehrung:function(){gmOpenNutritionSheet();}
  };
  var SEITE={vo2lauf:1,vo2rad:1,last:1,batterie:1,stress:1,ernaehrung:1};     /* öffnen als Karte über dem Raum */
  function gehe(id){var f=ZIELE[id];if(!f)return;
    if(SEITE[id]){try{f();}catch(e){console.error('[Basecamp]',e);}return;}
    pane.classList.add('geht');setTimeout(function(){try{f();}catch(e){console.error('[Basecamp]',e);if(offen)return pane.classList.remove('geht');}pane.classList.remove('geht');if(app)app.schliesse&&app.schliesse();},matchMedia('(prefers-reduced-motion: reduce)').matches?0:260);}
  /* Profil liegt als eigene Ebene über der Seite: solange es offen ist, ruht die Raumansicht */
  try{new MutationObserver(function(){if(!offen||!app)return;var p=document.body.classList.contains('profile-open');if((pane.style.visibility==='hidden')===p)return;pane.style.visibility=p?'hidden':'';document.body.classList.toggle('basecamp-an',!p);if(p)app.aus();else app.an();markiere();}).observe(document.body,{attributes:true,attributeFilter:['class']});}catch(e){}
  document.addEventListener('visibilitychange',function(){if(!app||!offen)return;if(document.hidden)app.aus();else app.an();});
  window.ORVIA=window.ORVIA||{};ORVIA.basecamp360={ziele:Object.keys(ZIELE),gehe:gehe,licht:licht,app:null,get offen(){return offen;}};
  window.addEventListener('orvia:tab-changed',markiere);
  if(q==='1')try{var u=new URL(location.href);u.searchParams.delete('basecamp');history.replaceState(history.state,'',u);}catch(e){}
})();
