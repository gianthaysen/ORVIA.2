/* ORVIA · KI-Dialog · Einbau in die vorhandenen Seiten
   Hängt Eingänge an Plan, Heute, Trainingsseite, Aktivitätsseite und Schreibtisch. Schalter: ORVIA.kiSchalter(false) stellt alles ab. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{};if(typeof document==='undefined'||!O.kiDialog)return;var D=O.kiDialog,E=O.kiEinheit,S=O.kiSprache;
  function an(){return O.kiPlan.an();}
  function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function neu(html){var d=document.createElement('div');d.innerHTML=html;return d.firstElementChild;}
  var PFEIL='<svg class="ki-z" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.500 5 7 7-7 7"/></svg>',MIK='<svg class="ki-z" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg>';
  /* ---- Plan: Fläche unter der Wochenübersicht, bezogen auf die angezeigte Woche */
  function plan(){
    var host=document.getElementById('gmPlan');if(!host)return;host.querySelectorAll('.ki-tor').forEach(function(e){e.remove();});var off=gmPlanWeekOff(),setze=function(t){var werk=host.querySelector('.v-tabs')||document.getElementById('sun-change')||host.querySelector('.pano-tools');if(werk&&host.contains(werk))return void werk.before(t);var a=host.querySelector('[data-gm-slot="plan-week"]'),s=host.querySelector('.ws-card');if(s)s.after(t);else if(a){var n=a;while(n.nextElementSibling&&/mini-note|ws-card/.test(n.nextElementSibling.className))n=n.nextElementSibling;n.after(t);}};
    if(!an()){var au=neu('<section class="ki-tor aus"><button type="button" class="ki-tor-a"><span><b>Mit ORVIA planen</b><small>Ausgeschaltet. Tippen zum Einschalten.</small></span></button></section>');au.firstChild.onclick=function(){D.assistent();};return setze(au);}
    if(off<0){var vb=neu('<section class="ki-tor"><button type="button" class="ki-tor-a"><span><b>Rückblick ansehen</b><small>Diese Woche ist vorbei und bleibt unverändert</small></span></button><button type="button" class="ki-still">Nächste Woche planen</button></section>');vb.firstChild.onclick=function(){D.assistent({teil:'rueckblick'});};vb.lastChild.onclick=function(){D.woche({woche:S.plus(S.montag(todayStr()),7)});};return setze(vb);}
    var m=S.plus(S.montag(todayStr()),7*off),z=D.entwurf(m),dok=O.kiPlan.dok(off),offen=z&&(Object.keys(z.vorgaben).length||z.long),t=neu('<section class="ki-tor"><button type="button" class="ki-tor-a"><span><b>Mit ORVIA planen</b><small>'+(offen?'Dein Entwurf ist noch offen':dok?'Bestätigt. Etwas geändert?':'Termine, Reisen oder wenig Zeit in einem Satz')+'</small></span></button><button type="button" class="ki-rund" aria-label="Mit ORVIA planen und diktieren">'+MIK+'</button></section>');
    t.querySelector('.ki-tor-a').onclick=function(){D.woche({woche:m});};t.querySelector('.ki-rund').onclick=function(){D.woche({woche:m});document.querySelector('#ki .ki-mik').click();};
    setze(t);
  }
  function huelle(name,danach){var f=root[name];if(typeof f!=='function'||f._ki)return;var g=function(){var r=f.apply(this,arguments);try{danach.apply(this,arguments);}catch(e){console.warn('[ORVIA] KI-Einbau',name,e);}return r;};g._ki=f;root[name]=g;}
  huelle('renderGMPlan',function(){plan();E.merkeStand();});
  /* ---- Ziele: „Neues Ziel“ beginnt im Gespräch. Von Hand bleibt möglich. */
  if(typeof root.openGoalEditor==='function'){var hand=root.openGoalEditor;root.openGoalEditor=function(id){if(!id&&an()&&D.offen()!=='ziel'&&!root._kiHand){root._kiHand=false;try{if(document.body.classList.contains('profile-open'))closeProfile();}catch(e){}return D.ziel();}root._kiHand=false;return hand(id);};
    document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-ki="ziel-hand"]'))root._kiHand=true;},true);}
  /* ---- Trainingsseite: Briefing ganz oben */
  function briefingHtml(b,d,id){
    var F=function(id2,t,L){return L.length?'<details class="ki-mehr" data-b="'+id2+'"><summary>'+t+'</summary>'+L.join('')+'</details>':'';},p=function(t){return '<p class="ki-lauf">'+h(t)+'</p>';};
    return '<section class="ki-brief" data-rev="'+h(b.revision)+'" data-occ="'+h(b.id)+'" aria-label="Briefing"><p class="ki-ergebnis">'+b.saetze.map(h).join(' ')+'</p>'+
      F('aufbau','Was mache ich?',b.aufbau.length?['<ol class="ki-schritte">'+b.aufbau.map(function(s){return '<li><b>'+h(s.menge)+'</b><span>'+h(s.text)+'</span></li>';}).join('')+'</ol>']:[])+
      F('warum','Warum gerade jetzt?',b.warum.map(p))+F('achten','Worauf achte ich?',b.achten.map(function(a){return '<p class="ki-lauf">'+h(a.text)+(a.herkunft?' <small>'+h(a.herkunft)+'</small>':'')+'</p>';}))+F('neu','Was hat sich geändert?',b.geaendert.map(p))+
      (b.luecken.length?'<p class="ki-lauf klein">'+b.luecken.map(h).join(' ')+'</p>':'')+
      (d>=todayStr()?'<div class="ki-wahl innen"><button type="button" class="ki-chip" data-k="warum">Warum '+(d===todayStr()?'heute':'an diesem Tag')+'?</button><button type="button" class="ki-chip" data-k="kurz">Ich habe nur 30 Minuten</button><button type="button" class="ki-chip" data-k="tag">Einheit anpassen</button><button type="button" class="ki-chip" data-k="frag">Etwas dazu fragen</button></div>':'')+'</section>';
  }
  function briefing(di,ii,d){
    var pg=document.getElementById('gmPage'),a=pg&&pg.querySelector('.ki-brief');if(a)a.remove();if(!an()||!pg||!pg.classList.contains('on')||!d)return;
    var f=E.woche(d),e=(f.tage[S.wtag(d)]||[])[ii];if(!e)return;var occ='po:'+d+':'+e.id,fertig=null;try{O.activityStore.listActivities().forEach(function(x){if(O.activityStore.planLinkOf(x)===occ)fertig=x;});}catch(x){}
    var b=E.briefing(d,ii);if(!b)return;pg._ki={di:di,ii:ii,d:d,id:e.id,rev:b.revision};var x=neu(briefingHtml(b,d,e.id)),k=pg.querySelector('.page-head');if(fertig){var t=neu('<button type="button" class="ki-tor-a allein"><span><b>Auswertung öffnen</b><small>Diese Einheit ist erledigt</small></span>'+PFEIL+'</button>');t.onclick=function(){gmCloseSessionPage();gmOpenActivityPage(fertig.id);D.auswertung(fertig.id);};x.prepend(t);}
    if(k)k.after(x);else pg.prepend(x);
    x.addEventListener('click',function(q){var c=q.target.closest('[data-k]');if(!c)return;if(c.dataset.k==='warum'){var w=x.querySelector('[data-b=warum]');if(w){w.open=true;w.scrollIntoView({block:'nearest'});}return;}
      if(c.dataset.k==='frag')return D.briefing(d,ii);D.woche({woche:S.montag(d),tag:c.dataset.k==='tag'?d:null,text:c.dataset.k==='kurz'?S.datumText(d,false)+' nur 30 Minuten':null,von:'einheit'});});
  }
  huelle('gmOpenSessionPage',function(){sichtbar();briefing.apply(this,arguments);});
  /* Die Trainingsseite liegt im Planbereich. Von Heute aus geöffnet, zieht sie solange in den sichtbaren Rahmen um. */
  function heim(){var pg=document.getElementById('gmPage'),tp=document.getElementById('tab-plan');if(pg&&tp&&pg.parentElement!==tp){pg.classList.remove('on');tp.insertBefore(pg,tp.children[1]||null);}}
  function sichtbar(){var pg=document.getElementById('gmPage'),tp=document.getElementById('tab-plan');if(pg&&tp&&pg.classList.contains('on')&&!pg.getClientRects().length)tp.parentElement.appendChild(pg);}
  huelle('gmCloseSessionPage',heim);root.addEventListener('orvia:seite',function(e){if(e.detail&&!/heute/.test(e.detail.leiste||''))heim();});
  /* Ändert sich der Plan, während die Seite offen ist, verschwindet das alte Briefing */
  ['orvia:week-plan-loaded','orvia:profile-updated'].forEach(function(n){root.addEventListener(n,function(){setTimeout(function(){var pg=document.getElementById('gmPage'),k=pg&&pg._ki;if(!k||!pg.classList.contains('on'))return;var L=E.woche(k.d).tage[S.wtag(k.d)]||[],i=L.findIndex(function(e){return e.id===k.id;});if(i<0){gmCloseSessionPage();if(typeof toast==='function')toast('Diese Einheit liegt nicht mehr an diesem Tag.');}else root.gmOpenSessionPage(k.di,i,k.d);},60);});});
  /* ---- Aktivitätsseite: Ergebnis und Weg zur Auswertung */
  function aktivitaet(id){
    var pg=document.getElementById('gmActPage');if(!pg)return;var a=pg.querySelector('.ki-akt');if(a)a.remove();if(!an())return;var r=E.auswertung(id);if(!r)return;
    var x=neu('<button type="button" class="ki-akt ki-tor-a allein'+(r.sensor.konflikt?' warn':'')+'"><span><small>Auswertung</small><b>'+h(r.ergebnis)+'</b><small>'+h(r.belege[0]?r.belege[0].titel+(r.belege[0].zahl?': '+r.belege[0].zahl:''):'')+'</small></span>'+PFEIL+'</button>');x.onclick=function(){D.auswertung(id);};
    var b=pg.querySelector('.ax-body');if(b)b.prepend(x);else{var t=pg.querySelector('.detail-title');if(t)t.after(x);else pg.appendChild(x);}
  }
  huelle('gmOpenActivityPage',aktivitaet);
  /* ---- Heute: höchstens eine Frage, nur wenn sie gerade etwas ändert */
  function pausiert(k){var P=E.lager('pause')||{};return P[k]&&(P[k]==='weg'||P[k]>orviaNowMs());}
  function pausiere(k,ms){var P=E.lager('pause')||{};Object.keys(P).forEach(function(q){if(P[q]!=='weg'&&P[q]<orviaNowMs())delete P[q];});P[k]=ms?orviaNowMs()+ms:'weg';var L=Object.keys(P);L.slice(0,-40).forEach(function(q){delete P[q];});E.lager('pause',P);}
  function frage(){
    if(!an()||E.lager('fragen_aus')===1)return null;var t=todayStr(),jetzt=new Date(orviaNowMs()),wt=S.wtag(t),nm=S.montag(S.plus(t,7)),V='';try{V=(PROFILE.firstName||PROFILE.name||'').split(' ')[0];}catch(e){}
    /* 1 neue Einheit ohne nötige Rückmeldung */
    var A=[];try{A=O.activityStore.listActivities().filter(function(a){return String(a.startedAt).slice(0,10)>=S.plus(t,-1)&&!(O.activityStore.isTombstoned&&O.activityStore.isTombstoned(a));}).sort(function(a,b){return a.startedAt<b.startedAt?1:-1;});}catch(e){}
    for(var i=0;i<Math.min(3,A.length);i++){var r=E.auswertung(A[i].id);if(!r)continue;var k='rueck:'+r.id;var zo=r.zuordnung&&/mehrere/.test(r.zuordnung.grund)?r.zuordnung:null;if((zo||(r.sensor.konflikt||r.frage)&&!r.rueck)&&!pausiert(k))return {k:k,titel:zo?(zo.kandidaten.length>1?'Zu welcher Einheit gehört „'+r.titel+'“?':'Gehört „'+r.titel+'“ zu „'+zo.kandidaten[0].titel+'“?'):r.sensor.konflikt?'Bei „'+r.titel+'“ widersprechen sich zwei Pulsquellen':r.frage.text,text:(zo&&zo.einheit?zo.einheit:r.titel)+' · '+E.wann(r.datum),knopf:zo?'Zuordnen':'Auswertung öffnen',los:function(){D.auswertung(r.id);}};}
    /* 2 Folgewoche noch offen: ab Freitag 17 Uhr, Samstag, Sonntag */
    var z=D.entwurf(nm),kw='woche:'+nm;if(!O.kiPlan.dok(1)&&(wt>4||wt===4&&jetzt.getHours()>=17)&&!pausiert(kw)){var hat=false;try{hat=(gmPlanForOffset(1).days||[]).some(function(d){return d.length;});}catch(e){}if(hat)return {k:kw,titel:(V?V+', was':'Was')+' steht nächste Woche an?',text:z&&(Object.keys(z.vorgaben).length||z.long)?'Dein Entwurf ist noch offen':'Woche '+D.wText(S.wocheVon(nm)),knopf:'Woche planen',los:function(){D.woche({woche:nm});}};}
    /* 3 verpasste Einheit, erst nach einem Abgleich an diesem Tag */
    var gestern=S.plus(t,-1),L=[];try{L=E.woche(gestern).tage[S.wtag(gestern)]||[];}catch(e){}var sync=null;try{sync=O.activitySync&&O.activitySync.lastPullAt?new Date(O.activitySync.lastPullAt):O.kiTestwelt?jetzt:null;}catch(e){}
    if(L.length&&sync&&new Date(sync).toDateString()===jetzt.toDateString()&&O.kiPlan.dok(O.kiPlan.off(S.montag(gestern)))){var li={};try{li=_linkedOccs();}catch(e){}var fe=L.filter(function(e){return !li['po:'+gestern+':'+e.id]&&!A.some(function(a){return String(a.startedAt).slice(0,10)===gestern;});})[0],kv=fe&&'verpasst:'+gestern+':'+fe.id;if(fe&&!pausiert(kv))return {k:kv,titel:'„'+fe.l+'“ von gestern fehlt',text:'Nachholen ist nicht nötig. Soll ich den Rest der Woche prüfen?',knopf:'Woche ansehen',los:function(){D.woche({woche:S.montag(t)});}};}
    return null;
  }
  var KARTE=null;
  if(typeof ALLMOD!=='undefined'&&typeof GM_REND!=='undefined'){
    ALLMOD.kifrage={t:'ORVIA fragt',d:'Höchstens eine Frage zum passenden Zeitpunkt',lvl:1,neu:1};
    GM_REND.kifrage=function(){var f=KARTE=frage();return f?'<div class="hm" data-mod="kifrage"><section class="ki-frage-k" aria-label="ORVIA fragt"><p class="ki-bezug">'+h(f.text)+'</p><h3>'+h(f.titel)+'</h3><div><button type="button" class="ki-gold" data-kf="los">'+h(f.knopf)+'</button><button type="button" class="ki-still" data-kf="spaeter">Später</button><button type="button" class="ki-still" data-kf="weg">Ausblenden</button></div></section></div>':'';};GM_REND.kifrage._hm=1;
    document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-kf]');if(!b||!KARTE)return;e.preventDefault();e.stopPropagation();var f=KARTE;if(b.dataset.kf==='los')return f.los();pausiere(f.k,b.dataset.kf==='spaeter'?4*36e5:0);root.renderModules();},true);
  }
  /* Heutiges Training: Zweck zeigen, nach dem Import führt derselbe Platz zur Auswertung */
  function training(){
    var c=document.querySelector('#command .orb-training'),a=document.querySelector('#command .ki-heute');if(a)a.remove();if(c&&c.classList.contains('ki-fertig')){c.nextElementSibling&&c.nextElementSibling.classList.contains('cta-row')&&c.nextElementSibling.style.removeProperty('display');c.remove();c=null;}if(!an()||typeof cur!=='undefined'&&cur!==todayStr())return;var t=todayStr(),L=E.woche(t).tage[S.wtag(t)]||[];if(!L.length)return;
    var fertig=null;try{O.activityStore.listActivities().forEach(function(x){var l=O.activityStore.planLinkOf(x);if(l&&l.indexOf('po:'+t+':')===0)fertig=x;});}catch(e){}
    var x;if(fertig){var r=E.auswertung(fertig.id);if(!r)return;x=neu('<div class="ki-heute"><p>'+h(r.ergebnis)+'</p><button type="button" class="ki-gold">Auswertung öffnen</button></div>');x.querySelector('button').onclick=function(e){e.stopPropagation();D.auswertung(fertig.id);};}
    else{var b=E.briefing(t,0);if(!b)return;x=neu('<div class="ki-heute"><p>'+h(b.saetze[b.saetze.length-1])+'</p><button type="button" class="ki-still">Training öffnen</button></div>');x.querySelector('button').onclick=function(e){e.stopPropagation();root.gmOpenSessionPage(S.wtag(t),0,t);};}
    /* Nach dem Training zeigt Heute nur „erledigt“. Derselbe Platz nennt dann das Ergebnis. */
    if(!c){var z=document.querySelector('#command .hero>.cta-row');if(!fertig||!z)return;c=neu('<div class="orb-training ki-fertig"><div class="orb-label">Heute erledigt</div><strong>'+h(r.titel)+'</strong></div>');z.before(c);z.style.setProperty('display','none','important');}
    c.appendChild(x);
  }
  huelle('renderModules',training);
  var co=document.getElementById('command');if(co){var w=0;new MutationObserver(function(){if(co.querySelector('.ki-heute')||!co.querySelector('.orb-training,.hero>.cta-row'))return;clearTimeout(w);w=setTimeout(function(){try{training();}catch(e){}},60);}).observe(co,{childList:true,subtree:true});}
  O.kiSchalter=function(on){try{localStorage.setItem('orvia_flag_kiDialog',on?'1':'0');}catch(e){}if(!on)D.schliesse(true);document.querySelectorAll('.ki-tor,.ki-brief,.ki-akt,.ki-heute,.ki-fertig').forEach(function(e){e.remove();});document.querySelectorAll('#command .hero>.cta-row').forEach(function(e){e.style.removeProperty('display');});try{renderGMPlan();renderDay();renderModules();}catch(e){}return on;};
  O.kiHeute={frage:frage,pausiere:pausiere};
  root.addEventListener('load',function(){setTimeout(function(){try{E.merkeStand();plan();training();}catch(e){}},1200);});
})(window);
