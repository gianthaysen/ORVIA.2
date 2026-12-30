/* ORVIA · Aktivitäten: Einheit auf dem Wasser wählen (v8-542)
   Ergänzt die bestehende Seite um den Blick auf den See. Liste, Filter, Suche und Details bleiben unverändert. */
(function(){
  'use strict';
  var host=document.getElementById('gmAkt'),SEE=window.ORVIA&&ORVIA.see;if(!host||!SEE||!SEE.waehle)return;
  var akt=null,gezeigt='';
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function id(a){return a?String(a.clientRecordId||a.id||''):'';}
  function liste(){var l=[];try{l=(listActivitiesUnified(2000)||[]).filter(function(a){return a&&a.status==='completed';});if(typeof gmActFilter!=='undefined'&&gmActFilter!=='Alle')l=l.filter(function(a){return a.sportId===GM_ACT_FILTER[gmActFilter];});}catch(e){}return l;}
  function strecke(a){try{var r=a.metrics&&a.metrics.route;if(Array.isArray(r)&&r.length>1)return r;var L=a._legacy&&((DB[a._legacy.date]||{}).sessions||{})[a._legacy.type];return actRoute(L||a.summary);}catch(e){return null;}}
  function zeige(neu){
    var h=host.querySelector('.see-held');if(!h)return;var l=liste(),i=l.findIndex(function(a){return id(a)===akt;});if(i<0){i=0;akt=id(l[0]);}
    var a=l[i],k=h.querySelector('.see-karte');
    if(!a){k.innerHTML='<p class="see-leer">Deine erste Einheit zeichnet hier ihre Strecke auf das Wasser.</p>';if(gezeigt!=='-'){gezeigt='-';SEE.waehle(null);}return;}
    var vm={};try{vm=activityDetailViewModel(a)||{};}catch(e){}
    var w=[];try{w=gmActCardKpis(a,vm).filter(function(c){return c[0]!=='—';}).slice(0,3);}catch(e){}
    var tag='';try{tag=vm.date?(typeof fmtDate==='function'?fmtDate(vm.date):vm.date):'';}catch(e){}
    var W=strecke(a),gps=!!W,ende='';try{var z=W&&W[W.length-1];ende=W?W.length+':'+(Array.isArray(z)?z.join():JSON.stringify(z)):'';}catch(e){}
    k.innerHTML='<div class="see-reihe"><button type="button" class="see-pfeil" data-see="1" aria-label="Ältere Einheit"'+(i>=l.length-1?' disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6"/></svg></button>'+
      '<button type="button" class="see-einheit" aria-description="Öffnet die Einheit"><b>'+esc(vm.title||vm.sportLabel||'Einheit')+'</b><span>'+esc(tag)+(gps?'':(tag?' · ':'')+'ohne GPS-Strecke')+'</span></button>'+
      '<button type="button" class="see-pfeil" data-see="-1" aria-label="Neuere Einheit"'+(i<=0?' disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></button></div>'+
      '<div class="see-werte">'+w.map(function(c){return '<span><b>'+esc(c[0])+'</b>'+(c[1]?'<small>'+esc(c[1])+'</small>':'')+'</span>';}).join('')+'</div>'+
      '<div class="see-los"><button type="button" data-auf="details">Details<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></button>'+(gps?'<button type="button" data-auf="karte">Karte öffnen</button>':'')+'</div>';
    var key=id(a)+'|'+(ORVIA.user&&ORVIA.user.id||'')+'|'+ende;if(key!==gezeigt||neu){gezeigt=key;var n=SEE.waehle({route:W,puls:+(vm.avgHr||(a.summary||{}).avgHr)||0});k.dataset.gps=n?'1':'0';}
    passeAn();
  }
  /* Der Hauptknopf steht im ersten Bild ganz über der Leiste. Gemessen statt gerechnet: Kopf, Statusleiste und Leiste sind je Gerät verschieden hoch. */
  var passt=0;function passeAn(){cancelAnimationFrame(passt);passt=requestAnimationFrame(function(){
    var h=host.querySelector('.see-held'),b=host.querySelector('.hub-act.primary'),t=document.getElementById('tab-akt');if(!h||!b||t.classList.contains('hide')||document.documentElement.dataset.fahrt)return;
    var L=document.querySelector('#leiste .tabwrap,.tabwrap'),r=L&&L.getBoundingClientRect(),nativ=document.documentElement.classList.contains('nativ-leiste'),q=document.createElement('i');q.style.cssText='position:fixed;bottom:0;height:calc(env(safe-area-inset-bottom,0px) + var(--leiste,86px));visibility:hidden';document.body.appendChild(q);var u=innerHeight-q.offsetHeight;q.remove();if(!nativ&&r&&r.height&&r.top>innerHeight*.6)u=Math.min(u,r.top);
    var ist=b.getBoundingClientRect().bottom+scrollY,neu=Math.round(h.offsetHeight+(u-12-ist)),inhalt=h.querySelector('.see-karte').scrollHeight+20;neu=Math.max(inhalt,Math.min(760,neu));if(Math.abs(neu-h.offsetHeight)>1){h.style.setProperty('height',neu+'px','important');h.style.setProperty('min-height','0','important');}});}
  window.addEventListener('resize',passeAn);window.addEventListener('orientationchange',passeAn);
  function zurKarte(n){var m=document.querySelector('#gmActPage :is(.ax-vroute,.route-map,.pl-route)');if(m)m.scrollIntoView({block:'center',behavior:'auto'});else if(n<12)setTimeout(function(){zurKarte(n+1);},60);}
  function schritt(d){var l=liste(),i=l.findIndex(function(a){return id(a)===akt;})+d;if(i<0||i>=l.length)return;akt=id(l[i]);zeige();}
  function einbau(){
    if(!SEE.passt()){var x=host.querySelector('.see-held');if(x)x.remove();return;}
    if(!host.querySelector('.hdr')||host.querySelector('.see-held')){if(host.querySelector('.see-held'))zeige();return;}
    var h=document.createElement('section');h.className='see-held noswipe';h.setAttribute('data-noswipe','');h.setAttribute('aria-label','Gewählte Einheit');h.innerHTML='<div class="see-karte" aria-live="polite"></div>';host.querySelector('.hdr').after(h);
    h.addEventListener('click',function(e){var p=e.target.closest('[data-see]');if(p)return schritt(+p.dataset.see);var b=e.target.closest('[data-auf]');if((b||e.target.closest('.see-einheit'))&&akt){gmOpenActivityPage(akt);if(b&&b.dataset.auf==='karte')zurKarte(0);}});
    var x0=null,y0=0;h.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY;},{passive:true});
    h.addEventListener('touchend',function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>44&&Math.abs(dx)>Math.abs(dy)*1.6)schritt(dx<0?1:-1);},{passive:true});
    zeige();
  }
  new MutationObserver(function(){if(!document.getElementById('tab-akt').classList.contains('hide')||!host.querySelector('.see-held'))einbau();}).observe(host,{childList:true});
  new MutationObserver(einbau).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-orbit']});
  window.addEventListener('orvia:konto',function(){akt=null;gezeigt='';zeige(true);});
  window.addEventListener('orvia:seite',function(e){if(e.detail.seite==='akt'){zeige();setTimeout(passeAn,60);}});
  if(host.childElementCount)einbau();
  ORVIA.see.einheit=function(i){akt=String(i);zeige();};
})();
