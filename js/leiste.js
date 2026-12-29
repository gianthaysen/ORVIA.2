/* ORVIA · Leiste unten (v8-543)
   Nachbau der iOS-Tab-Leiste mit Liquid Glass: Maße, Schrift, gefüllte Zeichen, schwebende Kapsel, Linse unter dem Finger.
   Safari erlaubt Webseiten keine echte Lichtbrechung. In der iPhone-App übernimmt deshalb die echte Systemleiste (Klasse nativ-leiste).
   Die alte Leiste bleibt unsichtbar im Dokument, weil andere Teile der App ihre Knöpfe auslösen. */
(function(){
  'use strict';
  var alt=document.querySelector('.tabwrap'),altNav=alt&&alt.closest('.tabbar');if(!alt||!window._orviaGoTab)return;window.ORVIA=window.ORVIA||{};
  var Z={heute:['Heute','<path d="M5.4 3.5h4.2c1 0 1.9.8 1.9 1.9v5.2c0 1-.9 1.9-1.9 1.9H5.4a1.9 1.9 0 0 1-1.9-1.9V5.4c0-1.1.9-1.9 1.9-1.9Zm9 0h4.2c1 0 1.9.8 1.9 1.9v2.2c0 1-.9 1.9-1.9 1.9h-4.2a1.9 1.9 0 0 1-1.9-1.9V5.4c0-1.1.9-1.9 1.9-1.9Zm0 8h4.2c1 0 1.9.8 1.9 1.9v5.2c0 1-.9 1.9-1.9 1.9h-4.2a1.9 1.9 0 0 1-1.9-1.9v-5.2c0-1 .9-1.9 1.9-1.9Zm-9 3h4.2c1 0 1.9.8 1.9 1.9v2.2c0 1-.9 1.9-1.9 1.9H5.4a1.9 1.9 0 0 1-1.9-1.9v-2.2c0-1 .9-1.9 1.9-1.9Z"/>'],
    plan:['Plan','<path d="M8 2.6c.5 0 .9.4.9.9v.9h6.2v-.9a.9.9 0 0 1 1.8 0v.9h.6a3.3 3.3 0 0 1 3.3 3.3v.6H3.2v-.6a3.3 3.3 0 0 1 3.3-3.3h.6v-.9c0-.5.4-.9.9-.9ZM3.2 10h17.6v8a3.3 3.3 0 0 1-3.3 3.3h-11A3.3 3.3 0 0 1 3.2 18v-8Zm4.4 2.6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm4.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm4.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm-8.8 4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm4.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z" fill-rule="evenodd"/>'],
    akt:['Aktivitäten','<path d="M14.6 6.1a1.6 1.6 0 0 1 2.8.1l5 11.2c.6 1.3-.3 2.7-1.7 2.7h-6.1c.6-.7.8-1.8.3-2.8l-3.1-6.8 2.8-4.4ZM8.9 9.9a1.5 1.5 0 0 0-2.7 0L1.6 17.600c-.6 1.200.2 2.500 1.500 2.500h8.900c1.300 0 2.100-1.300 1.500-2.500L8.900 9.900Z"/>'],
    basis:['Basecamp','<path d="M10.900 3.100a1.700 1.700 0 0 1 2.200 0l8 6.900c.4.300.6.700.6 1.100 0 .7-.5 1.200-1.200 1.200h-.9v6.200c0 1.500-1.200 2.600-2.600 2.600h-2.200v-5.300c0-.8-.6-1.400-1.400-1.400h-2.800c-.8 0-1.400.6-1.400 1.400v5.300H7a2.600 2.600 0 0 1-2.600-2.600v-6.200h-.9c-.7 0-1.200-.5-1.200-1.200 0-.4.200-.8.600-1.100l8-6.900Z"/>']};
  var N=Object.keys(Z),ruhig=matchMedia('(prefers-reduced-motion: reduce)');
  function reihe(taste){return N.map(function(n){var i='<svg viewBox="0 0 24 24" aria-hidden="true">'+Z[n][1]+'</svg><span>'+Z[n][0]+'</span>';return taste?'<button type="button" data-l="'+n+'" aria-label="'+Z[n][0]+'">'+i+'</button>':'<i>'+i+'</i>';}).join('');}
  var nav=document.createElement('nav');nav.id='leiste';nav.setAttribute('aria-label','Hauptnavigation');
  nav.innerHTML='<div class="ll"><div class="ll-glas"></div><div class="ll-reihe" role="presentation">'+reihe(true)+'</div><div class="ll-linse" aria-hidden="true"><div class="ll-reihe">'+reihe(false)+'</div></div></div>';
  document.body.appendChild(nav);altNav.setAttribute('aria-hidden','true');altNav.inert=true;
  var L=nav.firstChild,R=L.children[1],G=L.children[2],I=G.firstChild,T=[].slice.call(R.children),b=0,fach=0,aktiv=0;
  /* Zustand der Linse: x Mitte, v Tempo, h Höhe über der Leiste (0 liegt, 1 angehoben) */
  var x=0,v=0,h=0,hv=0,ziel=0,hoch=0,raf=0,letzt=0,zieht=null;
  function mitte(i){return 4+fach*(i+.5);}
  function mal(){
    var str=Math.min(.16,Math.abs(v)*.00011),s=1+.13*h,w=fach*(1+str)*s,ho=54*(1-str*.55)*s,l=x-w/2;
    G.style.width=w.toFixed(1)+'px';G.style.height=ho.toFixed(1)+'px';G.style.transform='translate3d('+l.toFixed(2)+'px,'+((62-ho)/2).toFixed(2)+'px,0)';G.style.setProperty('--h',h.toFixed(3));
    var z=1+.16*h;I.style.transform='translate3d('+(-l-(x)*(z-1)).toFixed(2)+'px,'+((ho-62*z)/2).toFixed(2)+'px,0) scale('+z.toFixed(4)+')';
    var a=(l+3).toFixed(1),c=(l+w-3).toFixed(1);R.style.clipPath='polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+a+'px 0,'+a+'px 100%,'+c+'px 100%,'+c+'px 0,'+a+'px 0)';
    L.style.transform=h>.001?'scale('+(1+.012*h).toFixed(4)+')':'';
  }
  /* Feder wie in iOS: Antwort .32 s, Dämpfung .78 */
  function takt(t){raf=0;var dt=Math.min(.032,letzt?(t-letzt)/1000:.016);letzt=t;for(var k=0;k<2;k++){var d=dt/2,o=2*Math.PI/(zieht?.14:.32),q=zieht?1:.78;v+=(-o*o*(x-ziel)-2*q*o*v)*d;x+=v*d;var p=2*Math.PI/.26;hv+=(-p*p*(h-hoch)-2*.82*p*hv)*d;h+=hv*d;}
    if(!zieht&&hoch&&Math.abs(x-ziel)<fach*.12)hoch=0;
    if(!zieht&&!hoch&&Math.abs(x-ziel)<.2&&Math.abs(v)<4&&Math.abs(h)<.004&&Math.abs(hv)<.05){x=ziel;v=h=hv=0;mal();letzt=0;return;}mal();raf=requestAnimationFrame(takt);}
  function los(){if(!raf){letzt=0;raf=requestAnimationFrame(takt);}}
  function setze(i,weich){aktiv=i;ziel=mitte(i);T.forEach(function(e,k){if(k===i)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');});if(!weich||ruhig.matches){x=ziel;v=h=hv=hoch=0;mal();}else if(Math.abs(x-ziel)>1){hoch=1;los();}}
  function messe(){var w=L.clientWidth;if(!w||w===b)return;b=w;fach=(w-8)/N.length;[R,I].forEach(function(e){e.style.width=w+'px';});x=ziel=mitte(aktiv);v=0;mal();}
  function lies(){var i=N.indexOf((alt.querySelector('button[data-tab].on')||{dataset:{}}).dataset.tab);if(alt.querySelector('button[data-tab=mehr].on,button[data-tab=dash].on'))i=3;if(i>=0&&i!==aktiv&&!zieht)setze(i,true);}
  function waehle(i){setze(i,true);try{ORVIA.nativ&&ORVIA.nativ.haptik('wahl');}catch(e){}if(ORVIA.weg&&ORVIA.weg.halt)ORVIA.weg.halt();window._orviaGoTab(N[i]);}
  function unter(cx){var r=L.getBoundingClientRect();return Math.max(0,Math.min(N.length-1,Math.floor((cx-r.left-4)/fach)));}
  L.addEventListener('pointerdown',function(e){if(e.button)return;var r=L.getBoundingClientRect(),i=unter(e.clientX);zieht={l:r.left,sx:e.clientX,i:i,auf:i===aktiv};try{L.setPointerCapture(e.pointerId);}catch(_){}hoch=1;ziel=mitte(i);if(ruhig.matches){x=ziel;hoch=0;}los();});
  L.addEventListener('pointermove',function(e){if(!zieht)return;if(!zieht.weit&&Math.abs(e.clientX-zieht.sx)<7)return;zieht.weit=true;var i=unter(e.clientX);if(i!==zieht.i){zieht.i=i;try{ORVIA.nativ&&ORVIA.nativ.haptik('wahl');}catch(_){}}ziel=Math.max(mitte(0),Math.min(mitte(N.length-1),e.clientX-zieht.l));los();});
  function ende(e){if(!zieht)return;var i=zieht.i,war=aktiv,weg=e.type==='pointercancel';zieht=null;if(weg)i=war;ziel=mitte(i);hoch=Math.abs(x-ziel)>fach*.12?1:0;los();if(weg)return;if(i===war){if(!document.body.classList.contains('profile-open')&&N[i]!=='basis'){window.scrollTo({top:0,behavior:ruhig.matches?'auto':'smooth'});}else window._orviaGoTab(N[i]);return;}waehle(i);}
  L.addEventListener('pointerup',ende);L.addEventListener('pointercancel',ende);
  L.addEventListener('click',function(e){if(e.detail!==0)return;var k=e.target.closest('[data-l]');if(k)waehle(T.indexOf(k));});
  L.addEventListener('keydown',function(e){var d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;var i=T.indexOf(document.activeElement);if(i<0)return;e.preventDefault();T[(i+d+N.length)%N.length].focus();});
  new MutationObserver(function(){nav.classList.toggle('kb',altNav.classList.contains('kb'));lies();}).observe(altNav,{subtree:true,attributes:true,attributeFilter:['class']});
  new ResizeObserver(messe).observe(L);messe();lies();
  ORVIA.leiste={el:nav,setze:function(n){var i=N.indexOf(n);if(i>=0)setze(i,true);},get aktiv(){return N[aktiv];}};
})();
