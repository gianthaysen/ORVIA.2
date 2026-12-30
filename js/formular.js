/* ORVIA · Check-in in einer Karte (v8-542)
   Zeigt die vorhandenen Formulare (Morgen, Abend) über dem aktuellen Raum. Felder, Prüfung und Speicherung bleiben die aus js/ui.js.
   In der Karte wird erst mit „Speichern" geschrieben. Wer schließt, behält den alten Stand. Der Entwurf bleibt bis zum Neuladen erhalten. */
(function(){
  'use strict';
  window.ORVIA=window.ORVIA||{};
  var F={eve:{id:'eveCard',titel:'Abendwerte',zeichne:'renderEve',auto:'autoEve',sichere:'saveEve',form:'eveForm'},routinen:{id:'routinesCard',titel:'Routinen und Supplemente',zeichne:'renderRoutines',form:'routinesCard',sofort:true},morning:{id:'checkinCard',titel:'Morgen-Check-in',zeichne:'renderMorning',auto:'autoMorning',sichere:'saveMorning',form:'morningForm'}};
  var sh=null,platz=null,offen=null,entwurf={},gespeichert=false;
  function el(i){return document.getElementById(i);}
  function wer(){return (window.ORVIA.user&&ORVIA.user.id||'')+'|'+(typeof cur!=='undefined'?cur:'');}
  /* Automatisches Sichern ruht, solange das Formular in der Karte liegt */
  Object.keys(F).forEach(function(k){var f=F[k],alt=window[f.auto],s=window[f.sichere];
    if(typeof alt==='function')window[f.auto]=function(){if(offen===k){merke();return;}return alt.apply(this,arguments);};
    if(typeof s==='function')window[f.sichere]=function(){var hier=offen===k,y=window.scrollY;if(hier){offen=null;}var r=s.apply(this,arguments);if(hier){gespeichert=true;delete entwurf[k];window.scrollTo({top:y,behavior:'auto'});schliesse();}melde();return r;};});
  function melde(){try{window.dispatchEvent(new CustomEvent('orvia:eingetragen'));}catch(e){}}
  function felder(){var f=offen&&F[offen];return f&&!f.sofort?el(f.form).querySelectorAll('input[id],textarea[id],select[id]'):[];}
  function merke(){if(!offen||F[offen].sofort)return;var w={};felder().forEach(function(x){if(x.type==='checkbox'||x.type==='radio')return;w[x.id]=[x.value,x.dataset.dirty||''];});entwurf[offen]={wer:wer(),w:w};}
  function hole(k){var e=entwurf[k];if(!e||e.wer!==wer())return;Object.keys(e.w).forEach(function(i){var x=el(i);if(!x)return;x.value=e.w[i][0];if(e.w[i][1])x.dataset.dirty=e.w[i][1];x.dispatchEvent(new Event('input',{bubbles:true}));});}
  function zurueck(){if(!platz)return;var n=platz.n,f=platz.f;n.className=platz.k;if(f.sofort){window._routinesForceShow=false;n.open=false;}platz.m.replaceWith(n);platz=null;offen=null;try{['e','m'].forEach(function(q){if(_debT[q]){clearTimeout(_debT[q].t);delete _debT[q];}});}catch(e){}try{if(typeof window[f.zeichne]==='function')window[f.zeichne]();}catch(e){}}
  function schliesse(){if(typeof gmCloseSheets==='function')gmCloseSheets();}
  function bau(){sh=document.createElement('div');sh.className='sheet';sh.id='formSheet';sh.setAttribute('role','dialog');var d=el('detailSheet');(d&&d.parentNode||document.body).appendChild(sh);
    new MutationObserver(function(){if(platz&&!sh.classList.contains('on')){if(!gespeichert)merke();zurueck();}}).observe(sh,{attributes:true,attributeFilter:['class']});}
  window.ORVIA.formular={oeffne:function(k){
      var f=F[k],n=f&&el(f.id);if(!n)return false;if(!sh)bau();if(platz)zurueck();gespeichert=false;
      if(typeof cur!=='undefined'&&typeof todayStr==='function'&&k==='morning'&&cur!==todayStr()&&typeof setDay==='function')try{setDay(todayStr());}catch(e){}
      var m=document.createComment('formular');platz={n:n,m:m,f:f,k:n.className};n.replaceWith(m);n.className='formular-karte';
      sh.setAttribute('aria-label',f.titel);sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>'+f.titel+'</h3></div></div>';sh.appendChild(n);if(f.sofort){window._routinesForceShow=true;n.open=true;n.style.display='';var fe=document.createElement('div');fe.className='sheet-cta';fe.innerHTML='<button type="button" class="prim">Fertig</button>';fe.firstChild.onclick=schliesse;sh.appendChild(fe);}
      try{if(typeof window[f.zeichne]==='function')window[f.zeichne]();}catch(e){}
      offen=k;hole(k);gmOpenSheet('formSheet');return true;},
    get offen(){return offen;},vergiss:function(){entwurf={};}};
  window.addEventListener('orvia:konto',function(){entwurf={};if(platz)schliesse();});
})();
