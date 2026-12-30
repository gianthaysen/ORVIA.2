/* ORVIA · Karten von unten (v8-541)
   Ein Verhalten für alle .sheet und .orvia-sheet: Der Griff und der Kopf folgen dem Finger, rasten in zwei Höhen ein
   und schließen mit Schwung. Gescrollter Inhalt fährt erst an den Anfang, dann übernimmt die Karte.
   Die Rechenteile (ziel, achse) sind frei von DOM und einzeln prüfbar. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* ziel(y,v,rasten): y Lage in px unter der großen Höhe, v px/ms nach unten, rasten aufsteigend, letzte = zu */
  function ziel(y,v,rasten){
    var e=y+v*190,b=0,w=Infinity;
    for(var i=0;i<rasten.length;i++){var d=Math.abs(e-rasten[i]);if(d<w){w=d;b=i;}}
    if(v>.55){for(i=0;i<rasten.length;i++)if(rasten[i]>y+2){b=Math.max(b,i);break;}}       /* Schwung nach unten: mindestens eine Stufe */
    if(v<-.55){for(i=rasten.length-1;i>=0;i--)if(rasten[i]<y-2){b=Math.min(b,i);break;}}
    return b;
  }
  function achse(dx,dy){var a=Math.abs(dx),b=Math.abs(dy);if(Math.max(a,b)<7)return null;return b>=a*1.15?'v':'h';}
  /* über den Anschlag hinaus weich gebremst */
  function gummi(y){return y>=0?y:-Math.pow(-y,.72);}
  root.ORVIA.karten={ziel:ziel,achse:achse,gummi:gummi};
  if(typeof document==='undefined')return;
  var ruhig=root.matchMedia('(prefers-reduced-motion: reduce)');
  var EIN='input,textarea,select,[contenteditable="true"],[role="slider"],.v3canvas,.oc2 svg,.route-map,[data-noswipe]';
  function lage(el){return el._lage||0;}
  function setz(el,y){el._lage=y;el.style.translate=y?('0 '+y.toFixed(1)+'px'):'';if(el._schleier)el._schleier.style.opacity=String(Math.max(0,1-y/Math.max(1,el.offsetHeight)));}
  function rasten(el){
    var H=el.offsetHeight,sicht=root.innerHeight,mitte=H-sicht*.56;
    return (H>sicht*.68&&!el.classList.contains('orvia-sheet')&&el.id!=='mmSheet')?[0,Math.round(mitte),H+24]:[0,H+24];
  }
  function fahre(el,y,v,fertig){
    if(el._fahrt)cancelAnimationFrame(el._fahrt);
    if(ruhig.matches){setz(el,y);fertig&&fertig();return;}
    var x=lage(el)-y,s=(v||0)*1000,l=0,T=performance.now();      /* kritisch gedämpfte Feder, übernimmt die Fingergeschwindigkeit */
    el.style.transition='none';
    function takt(t){
      var ges=Math.min(.12,Math.max(.001,(t-T)/1000)),w=y>el.offsetHeight?19:17;T=t;l+=ges;while(ges>0){var dt=Math.min(.008,ges);ges-=dt;s+=(-w*w*x-2*w*s)*dt;x+=s*dt;}
      if((Math.abs(x)<.6&&Math.abs(s)<12)||l>.9){setz(el,y);el._fahrt=0;el.style.transition='';fertig&&fertig();return;}
      setz(el,y+x);el._fahrt=requestAnimationFrame(takt);
    }
    el._fahrt=requestAnimationFrame(takt);
  }
  function halt(el){if(el._fahrt){cancelAnimationFrame(el._fahrt);el._fahrt=0;}el.style.transition='none';}
  function frei(el){                                                 /* nach dem Schließen: keine Restlage, keine sichtbare Rückfahrt */
    halt(el);el.style.translate='';el._lage=0;el._stufe=0;if(el._schleier)el._schleier.style.opacity='';el._schleier=null;
    delete el.dataset.eingabe;void el.offsetHeight;el.style.transition='';
  }
  function darf(el){                                                  /* angefangene Eingaben nicht versehentlich verwerfen */
    if(!el.dataset.eingabe)return true;
    return root.confirm('Deine Eingaben sind noch nicht gespeichert. Karte trotzdem schließen?');
  }
  function schliesse(el,v){
    if(!darf(el)){fahre(el,rasten(el)[el._stufe||0]||0,0);return;}
    var ende=function(){
      if(el.classList.contains('orvia-sheet')){var x=el.querySelector('.orvia-sheet-x');if(x)x.click();frei(el);return;}
      el.style.transition='none';
      if(el.id==='suppSheet'&&typeof root.closeSupp==='function')root.closeSupp();else if(typeof root.gmCloseSheets==='function')root.gmCloseSheets();
      frei(el);
    };
    el._schliesst=1;fahre(el,el.offsetHeight+24,v,function(){if(!el._schliesst)return;el._schliesst=0;ende();});
  }
  function stufe(el,i,v){el._schliesst=0;var r=rasten(el);if(i>=r.length-1){schliesse(el,v);return;}el._stufe=i;fahre(el,r[i],v);griffText(el);}
  function griffText(el){var g=el.querySelector('.grab');if(g)g.setAttribute('aria-label',(el._stufe?'Karte vergrößern':'Karte verkleinern oder schließen'));}
  /* ---------------------------------------------------------------- Griff und Schließen-Knopf */
  function ruesten(el){
    if(!el.classList||!el.classList.contains('sheet'))return;
    var g=el.querySelector(':scope>.grab');
    if(g&&!g.dataset.griff){g.dataset.griff='1';g.setAttribute('role','button');g.tabIndex=0;griffText(el);}
    if(g&&!el.querySelector(':scope>.karte-zu')&&!el.querySelector('.v-score>button,.xbtn,.sheet-x')){
      var b=document.createElement('button');b.type='button';b.className='karte-zu';b.setAttribute('aria-label','Schließen');b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
      b.onclick=function(){if(darf(el))root.gmCloseSheets();};g.after(b);
    }
  }
  function beobachte(el){if(!el||el._karte)return;el._karte=1;new MutationObserver(function(){ruesten(el);}).observe(el,{childList:true});
    new MutationObserver(function(){if(!el.classList.contains('on'))setTimeout(abgleich,0);if(!el.classList.contains('on')&&!el._fahrt&&(el._lage||el.dataset.eingabe))setTimeout(function(){if(!el.classList.contains('on'))frei(el);},440);}).observe(el,{attributes:true,attributeFilter:['class']});ruesten(el);}
  document.querySelectorAll('.sheet').forEach(beobachte);
  document.addEventListener('keydown',function(e){
    var g=e.target&&e.target.closest&&e.target.closest('.grab[data-griff]');if(!g)return;var el=g.closest('.sheet'),r=rasten(el),i=el._stufe||0;
    if(e.key==='Enter'||e.key===' '){e.preventDefault();stufe(el,r.length>2?(i?0:1):r.length-1);}
    else if(e.key==='ArrowDown'){e.preventDefault();stufe(el,i+1);}
    else if(e.key==='ArrowUp'){e.preventDefault();stufe(el,Math.max(0,i-1));}
  });
  document.addEventListener('input',function(e){var t=e.target,s=t&&t.closest&&t.closest('.sheet.on,.orvia-sheet');if(s&&e.isTrusted&&/^(INPUT|TEXTAREA)$/.test(t.tagName)&&!/^(checkbox|radio|range|search|button)$/.test(t.type)&&t.value)s.dataset.eingabe='1';},true);
  document.addEventListener('click',function(e){                     /* Tippen neben die Karte schützt Eingaben ebenfalls */
    if(!e.target||e.target.id!=='scrim')return;var s=document.querySelector('.sheet.on');if(s&&!darf(s)){e.stopImmediatePropagation();e.preventDefault();}},true);
  var oeffne=root.gmOpenSheet;
  if(typeof oeffne==='function')root.gmOpenSheet=function(id){
    var el=document.getElementById(id);if(el){beobachte(el);if(el._fahrt||el._schliesst||!el.classList.contains('on')){var neu=!el.classList.contains('on')||el._schliesst;el._schliesst=0;frei(el);if(neu)el.scrollTop=0;}   /* Öffnen gewinnt: ein noch laufendes Schließen entfernt den neuen Inhalt nicht mehr */
    document.querySelectorAll('.sheet.on').forEach(function(s){if(s!==el){s.classList.remove('on');frei(s);}});}
    var r=oeffne.apply(this,arguments);if(el){ruesten(el);clearTimeout(el._probe);el._probe=setTimeout(function(){pruefe(el);},700);}return r;};
  /* Nie eine Abdunklung ohne sichtbare Karte: Schleier und Karte gehören zusammen */
  function abgleich(){var s=document.getElementById('scrim'),an=document.querySelector('.sheet.on');if(s&&!an&&(s.classList.contains('on')||s.style.opacity)){s.classList.remove('on');s.style.opacity='';}}
  function pruefe(el){
    if(!el.classList.contains('on')||el._fahrt||el.classList.contains('zieht')||document.hidden)return;var b=el.getBoundingClientRect();if(b.height>60&&b.top<root.innerHeight-40&&b.bottom>40)return;
    frei(el);b=el.getBoundingClientRect();if(b.height>60&&b.top<root.innerHeight-40)return;try{root.ORVIA.diagnose.melde('reparatur','Karte ohne Inhalt');}catch(_){}
    if(typeof root.gmCloseSheets==='function')root.gmCloseSheets();abgleich();}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)setTimeout(abgleich,60);});
  /* ---------------------------------------------------------------- Geste. Touch und Maus laufen durch dieselben drei Schritte. */
  var z=null;
  function start(ziel_,x,y,t){
    var el=ziel_.closest&&ziel_.closest('.sheet.on,.orvia-sheet');if(!el||el.classList.contains('kb-up'))return;
    if(el.id==='suppSheet')return;
    var kopf=!!ziel_.closest('.grab,.sh-head,.sheethead,.orvia-sheet-header'),voll=el.classList.contains('orvia-sheet');
    if(voll&&!kopf)return;if(ziel_.closest('button,a,select')&&!ziel_.closest('.grab')&&kopf&&!voll)kopf=true;
    if(!kopf&&ziel_.closest(EIN))return;
    var scroller=ziel_;while(scroller&&scroller!==el&&!(scroller.scrollHeight>scroller.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)))scroller=scroller.parentElement;
    z={el:el,x:x,y:y,y0:lage(el),kopf:kopf,frei:false,ly:y,lt:t,v:0,sc:scroller||el};
    if(el._fahrt&&kopf){halt(el);z.y0=lage(el);z.frei=true;}
  }
  function zug(x,y,t){                                              /* true: Karte führt, Seite darf nicht scrollen */
    if(!z)return false;var dx=x-z.x,dy=y-z.y;
    if(!z.frei){
      var a=achse(dx,dy);if(!a)return false;if(a==='h'){z=null;return false;}
      if(!z.kopf){
        if(dy>0&&z.sc.scrollTop>0){z.warte=true;return false;}       /* erst zum Anfang scrollen */
        if(dy<0&&!(z.el._stufe>0)){z=null;return false;}              /* große Höhe: Inhalt scrollt */
      }
      z.frei=true;z.y=y;z.ly=y;z.lt=t;z.y0=lage(z.el);dy=0;halt(z.el);z.el.classList.add('zieht');
      z.el._schleier=document.getElementById('scrim')&&z.el.classList.contains('sheet')?document.getElementById('scrim'):null;
    }
    var dt=Math.max(1,t-z.lt);if(t!==z.lt)z.v=z.v*.45+(y-z.ly)/dt*.55;z.ly=y;z.lt=t;
    setz(z.el,gummi(z.y0+y-z.y));return true;
  }
  function los(t,abbruch){
    var q=z;z=null;if(!q)return;q.el.classList.remove('zieht');if(!q.frei){return;}
    var v=t-q.lt>90?0:q.v,r=rasten(q.el),i=abbruch?(q.el._stufe||0):ziel(lage(q.el),v,r);stufe(q.el,i,v);
    root.ORVIA.karten.zuletzt=performance.now();
  }
  document.addEventListener('touchstart',function(e){if(e.touches.length!==1){if(z)los(e.timeStamp,true);return;}var t=e.touches[0];start(e.target,t.clientX,t.clientY,e.timeStamp);},{passive:true});
  document.addEventListener('touchmove',function(e){if(!z)return;var t=e.touches[0];
    if(z.warte&&z.sc.scrollTop<=0){z.warte=false;z.y=t.clientY;z.x=t.clientX;}
    if(zug(t.clientX,t.clientY,e.timeStamp)&&e.cancelable)e.preventDefault();},{passive:false});
  document.addEventListener('touchend',function(e){los(e.timeStamp,false);},{passive:true});
  document.addEventListener('touchcancel',function(e){los(e.timeStamp,true);},{passive:true});
  document.addEventListener('pointerdown',function(e){if(e.pointerType==='touch'||e.button)return;if(!e.target.closest('.grab,.sh-head,.orvia-sheet-header'))return;start(e.target,e.clientX,e.clientY,e.timeStamp);});
  document.addEventListener('pointermove',function(e){if(e.pointerType!=='touch'&&z)zug(e.clientX,e.clientY,e.timeStamp);});
  document.addEventListener('pointerup',function(e){if(e.pointerType!=='touch')los(e.timeStamp,false);});
  document.addEventListener('pointercancel',function(e){if(e.pointerType!=='touch')los(e.timeStamp,true);});
  document.addEventListener('click',function(e){                     /* Ziehen am Kopf ist kein Tippen */
    if(performance.now()-(root.ORVIA.karten.zuletzt||-1e9)<90&&e.target.closest&&e.target.closest('.sheet,.orvia-sheet')&&!e.target.closest('.karte-zu')){e.stopPropagation();e.preventDefault();return;}
    var g=e.target.closest&&e.target.closest('.grab[data-griff]');if(g&&e.detail){var el=g.closest('.sheet');if(rasten(el).length>2)stufe(el,el._stufe?0:1);}
  },true);
  root.ORVIA.karten.stufe=stufe;root.ORVIA.karten.schliesse=schliesse;root.ORVIA.karten.lage=lage;
})(typeof window!=='undefined'?window:globalThis);
