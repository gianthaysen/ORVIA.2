/* ORVIA · Mitteilungen (v8-541): Zentrale, Banner, Einstellungen, Auslöser
   Ereignisse entstehen nur aus bestätigten Daten der App. Gespeichert wird je Konto auf diesem Gerät.
   Drei getrennte Wege: lokale iOS-Mitteilungen (über die iPhone-App, vorher geplant), Hinweise in ORVIA, Push vom Server (vorbereitet, aus). */
(function(){
  'use strict';
  var O=window.ORVIA=window.ORVIA||{},R=O.mitRegeln,N=O.nativ;if(!R)return;
  var ruhig=matchMedia('(prefers-reduced-motion: reduce)');
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function $(s,e){return (e||document).querySelector(s);}
  function still(f,x){try{return f();}catch(e){return x;}}
  var BILD={glocke:'M6 9.5a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4s2-1.500 2-6.500M10 19.500a2.200 2.200 0 0 0 4 0',tag:'M12 4v2M12 18v2M4 12h2M18 12h2M6.500 6.500l1.400 1.400M16.100 16.100l1.400 1.400M6.500 17.500l1.400-1.400M16.100 7.900l1.400-1.400M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7',lauf:'M4 17l5-5 4 3 7-8M15 7h5v5',medaille:'M8 3l4 6 4-6M12 9a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11M12 12.500v3.500',puls:'M3 12h4l2-6 4 12 2-6h6',mond:'M19 14.500A7.500 7.500 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500',geraet:'M8 7h8v10H8zM9.500 7l.5-3h4l.5 3M9.500 17l.5 3h4l.5-3',plan:'M5 6h14v13H5zM5 10h14M9 4v3M15 4v3'};
  var KB={morgen:'tag',checkin:'tag',abend:'mond',training:'plan',plan:'plan',nachbericht:'lauf',aktivitaet:'lauf',ziel:'plan',wettkampf:'plan',erfolg:'medaille',leistung:'puls',belastung:'puls',schlaf:'mond',energie:'puls',ernaehrung:'tag',woche:'puls',garmin:'geraet',offline:'geraet',konto:'geraet',neu:'glocke'};
  function bild(n){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+BILD[n]+'"/></svg>';}
  /* ---------------------------------------------------------------- Speicher je Konto */
  function konto(){return (O.user&&O.user.id)||'lokal';}
  function key(){return 'orvia_mitteilungen_'+konto();}
  var D=null,Dk='';
  function lies(){var k=key();if(D&&Dk===k)return D;Dk=k;var j=still(function(){return JSON.parse(localStorage.getItem(k)||'null');},null)||{};
    D={einst:R.einst(j.einst),liste:Array.isArray(j.liste)?j.liste.filter(function(x){return x&&x.id&&x.titel&&R.NACH[x.kat];}).slice(0,200):[],gesehen:j.gesehen&&typeof j.gesehen==='object'?j.gesehen:{},merk:j.merk&&typeof j.merk==='object'?j.merk:{}};return D;}
  function schreib(){if(!D)return false;var g=Object.keys(D.gesehen);if(g.length>600){g.sort(function(a,b){return D.gesehen[a]-D.gesehen[b];}).slice(0,g.length-500).forEach(function(k){delete D.gesehen[k];});}
    var ab=Date.now()-60*864e5;D.liste=D.liste.filter(function(x){return x.um>ab;}).slice(0,200);return still(function(){localStorage.setItem(Dk,JSON.stringify({v:1,einst:D.einst,liste:D.liste,gesehen:D.gesehen,merk:D.merk}));return true;},false);}
  /* ---------------------------------------------------------------- Ereignis annehmen */
  var warte=[],offen=null,uhr=0;
  /* Folgewochen ohne bestätigten Plan. Nur wenn das Planungsgespräch eingeschaltet ist und dort etwas geplant ist */
  function folgeOffen(){return still(function(){if(!O.kiPlan||!O.kiPlan.an())return [];return [0,1].filter(function(i){return i&&!O.kiPlan.dok(i)&&gmPlanForOffset(i).days.some(function(d){return d.length;});}).map(function(i){var m=O.kiSprache.montag(todayStr());return O.kiSprache.plus(m,7*i);});},[]);}
  function auswertungsZiel(id){return {art:O.kiPlan&&O.kiPlan.an()?'auswertung':'einheit',aktivitaet:id};}
  function zustand(z){return {training:!!$('.wo-overlay:not(.hide)')||document.body.classList.contains('story-open'),fahrt:!!(O.weg&&O.weg.faehrt)||!!still(function(){return O.basecamp360.app.raum.weg;},0),dialog:!!$('html.ki-an,.sheet.on,.orvia-sheet,dialog[open],.orvia-modal-bg,.onboarding.show'),bearbeitet:!!(O.heute&&O.heute.bearbeitet),amZiel:!!z&&!!O.weg&&O.weg.seite==='plan'&&z.art==='plan',heuteGezeigt:gezeigtHeute()};}
  function gezeigtHeute(){var t=R.tag(new Date());return buch().filter(function(x){return x.datum===t;}).length;}
  /* ev: {kat,ref,fassung,titel,text,ziel,einheit,wichtig} → true, wenn neu */
  function melde(liste){
    var d=lies(),neu=[];(Array.isArray(liste)?liste:[liste]).forEach(function(ev){if(!ev||!R.NACH[ev.kat])return;ev.id=ev.id||R.kennung(konto(),ev.kat,ev.ref,ev.fassung);if(d.gesehen[ev.id])return;d.gesehen[ev.id]=Date.now();neu.push(ev);});
    if(!neu.length)return 0;
    R.buendle(neu).forEach(function(ev){var w=R.entscheide(ev,d.einst,zustand(ev.ziel));if(w==='aus')return;var x={id:ev.id,kat:ev.kat,titel:String(ev.titel).slice(0,120),text:String(ev.text||'').slice(0,240),ziel:R.pruefeZiel(ev.ziel),um:Date.now(),neu:true};d.liste.unshift(x);if(w==='banner'||w==='spaeter')warte.push(x);});
    schreib();zeichen();naechster();return neu.length;
  }
  function naechster(){
    if(offen||!warte.length)return;var z=zustand(null);if(z.training||z.fahrt||z.dialog||z.bearbeitet||document.hidden){clearTimeout(uhr);uhr=setTimeout(naechster,1500);return;}
    var x=warte.shift(),d=lies();if(!d.liste.some(function(y){return y.id===x.id&&y.neu;}))return naechster();var t=R.tag(new Date());d.merk.buch=(d.merk.buch||[]).filter(function(y){return y.id!==x.id;}).concat([{id:x.id,datum:t,zeit:'',rang:2}]);schreib();banner(x);
  }
  function banner(x){
    var b=document.createElement('div');b.className='mt-banner';b.setAttribute('role','status');b.innerHTML='<button type="button" class="mt-auf"><i>'+bild(KB[x.kat])+'</i><span><b>'+esc(x.titel)+'</b><small>'+esc(x.text)+'</small></span></button><button type="button" class="mt-zu" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>';
    document.body.appendChild(b);offen=b;var zu=function(){if(offen!==b)return;offen=null;clearTimeout(t);b.classList.add('geht');setTimeout(function(){b.remove();naechster();},ruhig.matches?0:240);},t=setTimeout(zu,7000);
    $('.mt-auf',b).onclick=function(){zu();oeffne(x);};$('.mt-zu',b).onclick=zu;b.onfocusin=function(){clearTimeout(t);};b.onmouseenter=function(){clearTimeout(t);};b.onmouseleave=function(){t=setTimeout(zu,3000);};
    var y=null;b.addEventListener('pointerdown',function(e){y=e.clientY;clearTimeout(t);});b.addEventListener('pointermove',function(e){if(y==null)return;var d=Math.min(0,e.clientY-y);b.style.translate='0 '+d+'px';});function los(e){if(y==null)return;var d=e.clientY-y;y=null;if(d<-26){b.dataset.wisch='1';zu();}else{b.style.translate='';t=setTimeout(zu,4000);}}b.addEventListener('pointerup',los);b.addEventListener('pointercancel',los);b.addEventListener('click',function(e){if(b.dataset.wisch){e.stopPropagation();e.preventDefault();}},true);
  }
  function kurz(t){var b=document.createElement('div');b.className='mt-kurz';b.setAttribute('role','status');b.textContent=t;document.body.appendChild(b);setTimeout(function(){b.classList.add('geht');setTimeout(function(){b.remove();},260);},2600);}
  /* ---------------------------------------------------------------- Öffnen */
  function gelesen(id,an){var d=lies(),x=d.liste.filter(function(y){return y.id===id;})[0];if(x&&x.neu!==!an){x.neu=!an;schreib();zeichen();}}
  function gehe(z){
    z=R.pruefeZiel(z);if(!z||!O.weg)return false;if(z.art==='zentrale'){zentrale();return true;}if(z.art==='einheit'&&!z.aktivitaet&&z.einheit)z.aktivitaet=z.einheit;
    O.weg.zu(z.art,{von:'mitteilung',datum:z.datum,einheit:z.art==='plan'?z.einheit:undefined,aktivitaet:z.aktivitaet});return true;
  }
  function oeffne(x){gelesen(x.id,true);if(!x.ziel)return zentrale();if($('.sheet.on')&&typeof gmCloseSheets==='function')gmCloseSheets();gehe(x.ziel);}
  /* ---------------------------------------------------------------- Glocke */
  function zahl(){return lies().liste.filter(function(x){return x.neu;}).length;}
  function zeichen(){var n=zahl(),g=$('#glocke');if(g){g.querySelector('em').textContent=n>9?'9+':n||'';g.classList.toggle('hat',!!n);g.setAttribute('aria-label',n?'Mitteilungen, '+n+' ungelesen':'Mitteilungen');}
    if(N&&N.da)N.sende('zeichen',{n:lies().einst.an&&lies().einst.zeichen?Math.min(n,99):0});if(auf==='zentrale')malZentrale(true);}
  function glocke(){var h=$('#tab-heute .hdr-actions');if(!h||$('#glocke'))return;var b=document.createElement('button');b.type='button';b.id='glocke';b.className='iconbtn';b.innerHTML=bild('glocke')+'<em></em>';b.onclick=function(){zentrale();};var z=h.querySelector('.iconbtn');h.insertBefore(b,z||null);zeichen();}
  /* ---------------------------------------------------------------- Zentrale */
  var auf='',filter='alle';
  function zeit(u){var d=new Date(u),t=R.tag(d),h=R.tag(new Date());if(t===h)return d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});return d.toLocaleDateString('de-DE',{day:'numeric',month:'short'});}
  function zentrale(){filter='alle';malZentrale();gmOpenSheet('detailSheet');auf='zentrale';}
  function malZentrale(nur){
    var sh=$('#detailSheet');if(!sh||nur&&(!sh.classList.contains('on')||!$('.mt-liste',sh)))return;var d=lies(),h=R.tag(new Date()),g=R.plus(h,-1),n=zahl(),L=d.liste.filter(function(x){return filter==='alle'||(filter==='neu'?x.neu:R.NACH[x.kat].gruppe===filter);}),y=sh.scrollTop;
    var gr=[['Heute',function(t){return t===h;}],['Gestern',function(t){return t===g;}],['Älter',function(t){return t<g;}]].map(function(p){return [p[0],L.filter(function(x){return p[1](R.tag(new Date(x.um)));})];}).filter(function(p){return p[1].length;});
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>Mitteilungen</h3><div class="sh-sub" style="margin:2px 0 0">'+(n?n+' ungelesen':'Alles gelesen')+(navigator.onLine===false?' · offline':'')+'</div></div></div>'+
      '<div class="mt-filter" role="group" aria-label="Filter">'+[['alle','Alle'],['neu','Ungelesen'],['Training','Training'],['Erfolge','Erfolge'],['Erholung','Erholung'],['App','App']].map(function(f){return '<button type="button" data-f="'+f[0]+'" aria-pressed="'+(filter===f[0])+'">'+f[1]+'</button>';}).join('')+'</div>'+
      '<div class="mt-liste">'+(gr.length?gr.map(function(p){return '<h4>'+p[0]+'</h4>'+p[1].map(function(x){return '<div class="mt-zeile'+(x.neu?' neu':'')+'" data-id="'+esc(x.id)+'"><button type="button" class="mt-auf"><i>'+bild(KB[x.kat])+'</i><span><b>'+esc(x.titel)+'</b><small>'+esc(x.text)+'</small></span><time>'+zeit(x.um)+'</time></button><button type="button" class="mt-mehr" aria-label="Optionen für '+esc(x.titel)+'" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg></button><div class="mt-opt" hidden><button type="button" data-o="lesen">'+(x.neu?'Als gelesen markieren':'Als ungelesen markieren')+'</button><button type="button" data-o="weg">Entfernen</button></div></div>';}).join('');}).join(''):'<div class="mt-leer">'+bild('glocke')+'<b>'+(filter==='alle'?'Hier ist noch nichts':'Nichts in dieser Auswahl')+'</b><p>'+(filter==='alle'?'Neue Einheiten, Erfolge und Planänderungen erscheinen hier, sobald ORVIA sie bestätigt hat.':'Wähle einen anderen Filter.')+'</p></div>')+'</div>'+
      '<div class="sheet-cta"><button type="button" class="sec" data-a="einst">Einstellungen</button><button type="button" class="sec" data-a="alle"'+(n?'':' disabled')+'>Alle gelesen</button></div>';
    sh.scrollTop=y;sh.onclick=function(e){
      var b=e.target.closest('button');if(!b||!$('.mt-liste',sh))return;if(b.dataset.f){filter=b.dataset.f;return malZentrale(true);}if(b.dataset.a==='einst'){gmCloseSheets();return einstellungen();}if(b.dataset.a==='alle'){lies().liste.forEach(function(x){x.neu=false;});schreib();return zeichen();}
      var r=b.closest('[data-id]');if(!r)return;var id=r.dataset.id,x=lies().liste.filter(function(q){return q.id===id;})[0];if(!x)return;
      if(b.classList.contains('mt-mehr')){var o=$('.mt-opt',r);o.hidden=!o.hidden;b.setAttribute('aria-expanded',String(!o.hidden));return;}
      if(b.dataset.o==='lesen')return gelesen(id,x.neu);if(b.dataset.o==='weg'){var d=lies();d.liste=d.liste.filter(function(q){return q.id!==id;});schreib();return zeichen();}oeffne(x);};
  }
  /* ---------------------------------------------------------------- Einstellungen → Mitteilungen */
  function recht(){return N&&N.da?N.stand.recht:'web';}
  function einstellungen(){if(typeof openProfile!=='function')return;if(!document.body.classList.contains('profile-open')){openProfile();still(function(){_gmProfDirectEntry=true;});}gmOpenProfPage('notifications');}
  function schalter(k,t,s,an,aus){return '<div class="mt-reihe"><span>'+esc(t)+(s?'<small>'+esc(s)+'</small>':'')+'</span><button type="button" class="sw'+(an?' on':'')+'" role="switch" aria-checked="'+!!an+'" aria-label="'+esc(t)+'" data-s="'+k+'"'+(aus?' disabled':'')+'></button></div>';}
  function feld(k,t,v,art){return '<label class="mt-reihe"><span>'+esc(t)+'</span><input type="'+(art||'time')+'" value="'+esc(v)+'" data-w="'+k+'"></label>';}
  function wahl(k,t,v,o){return '<label class="mt-reihe"><span>'+esc(t)+'</span><select data-w="'+k+'">'+o.map(function(p){return '<option value="'+esc(p[0])+'"'+(String(p[0])===String(v)?' selected':'')+'>'+esc(p[1])+'</option>';}).join('')+'</select></label>';}
  function zeitenListe(e){var h=R.tag(new Date()),W=['So','Mo','Di','Mi','Do','Fr','Sa'],S={},o='';planTage().forEach(function(t){if(t.datum<h||t.datum>=R.plus(h,7))return;t.einheiten.forEach(function(u){var k=R.um(t.datum,720).getDay()+'|'+u.sport+'|'+u.nr;if(S[k])return;S[k]=1;var z=R.zeitFuer(e,t.datum,u.sport,u.nr);o+='<label class="mt-reihe"><span>'+W[R.um(t.datum,720).getDay()]+' · '+esc(u.titel)+'<small>'+(z.art==='ueblich'?'Übliche Trainingszeit':z.art==='tag'?'Diese Woche anders':'Jede Woche')+'</small></span><input type="time" value="'+z.zeit+'" data-zr="'+t.datum+'|'+esc(u.sport)+'|'+u.nr+'"></label>';});});
    return o?'<h4>Uhrzeiten deiner Einheiten</h4><section class="mt-karte">'+o+'</section>':'';}
  function seite(){
    var e=lies().einst,r=recht(),app=r!=='web',st=N?N.stand:{},an=e.an&&(r==='erlaubt'||r==='vorlaeufig');
    var kopf=!app?['Hinweise in ORVIA','Auf diesem Weg zeigt ORVIA Hinweise, solange die App offen ist. Erinnerungen auf dem Sperrbildschirm kommen über die ORVIA-App aus Xcode.','']:
      r==='offen'||r==='unbekannt'?['Erinnerungen auf dem Sperrbildschirm','ORVIA erinnert dich an dein Training und an die Dinge, die du unten auswählst. Du kannst alles jederzeit ändern.','<div class="mt-vorschau" aria-hidden="true"><i>'+bild('plan')+'</i><span><b>Lockerer Dauerlauf</b><small>Start um '+esc(e.trainingszeit)+' Uhr. Die Einheit findest du im Plan.</small></span></div><div class="mt-knoepfe"><button type="button" class="btn" data-n="erlauben">Mitteilungen erlauben</button><button type="button" class="btn sec" data-n="spaeter">Später</button></div>']:
      r==='abgelehnt'?['In iOS ausgeschaltet','ORVIA funktioniert ohne Einschränkung weiter. Wenn du Erinnerungen möchtest, schalte sie in den iOS-Einstellungen ein.','<div class="mt-knoepfe"><button type="button" class="btn" data-n="ios">iOS-Einstellungen öffnen</button></div>']:
      ['Mitteilungen sind '+(e.an?'an':'aus'),r==='vorlaeufig'?'iOS stellt sie still zu, ohne Ton und Banner.':e.an?(st.geplant?st.geplant+(st.geplant===1?' Erinnerung':' Erinnerungen')+' geplant.':'Zurzeit ist nichts geplant.'):'Es wird nichts geplant.',''];
    var h=gmPPageHead('Mitteilungen','Was ORVIA dir sagen darf')+'<div class="mt-seite"><section class="mt-karte mt-kopf"><h3>'+esc(kopf[0])+'</h3><p>'+esc(kopf[1])+'</p>'+kopf[2]+'</section>';
    h+='<h4>Allgemein</h4><section class="mt-karte">'+(app?schalter('an','Mitteilungen',r==='erlaubt'||r==='vorlaeufig'?'':'Erst in iOS erlauben',an,!(r==='erlaubt'||r==='vorlaeufig')):'')+schalter('inApp','Hinweise in ORVIA','Kurze Banner, während du die App nutzt',e.inApp)+(app?schalter('ton','Ton',st.ton===false?'In iOS ausgeschaltet':'iOS und dein Fokus entscheiden mit',e.ton,st.ton===false)+schalter('zeichen','Zahl am App-Symbol',st.zeichen===false?'In iOS ausgeschaltet':'',e.zeichen,st.zeichen===false)+schalter('diskret','Diskrete Vorschau','Auf dem Sperrbildschirm steht nur, dass es etwas Neues gibt',e.diskret):'')+'</section>';
    h+='<h4>Training</h4><section class="mt-karte">'+feld('trainingszeit','Übliche Trainingszeit',e.trainingszeit)+wahl('vorlauf','Vorher erinnern',e.vorlauf,[[0,'Zum Start'],[15,'15 Minuten'],[30,'30 Minuten'],[60,'1 Stunde'],[120,'2 Stunden']])+'<div class="mt-tage" role="group" aria-label="Trainingstage">'+[[1,'Mo'],[2,'Di'],[3,'Mi'],[4,'Do'],[5,'Fr'],[6,'Sa'],[0,'So']].map(function(t){return '<button type="button" data-t="'+t[0]+'" aria-pressed="'+(e.tage.indexOf(t[0])>=0)+'">'+t[1]+'</button>';}).join('')+'</div></section>'+zeitenListe(e);
    h+='<h4>Ruhezeit</h4><section class="mt-karte">'+schalter('ruhe','Nachts nicht stören','Nur dein Wettkampfmorgen darf früher kommen',e.ruhe)+(e.ruhe?feld('ruheVon','Von',e.ruheVon)+feld('ruheBis','Bis',e.ruheBis):'')+wahl('hoechstens','Höchstens am Tag',e.hoechstens,[1,2,3,5,8].map(function(n){return [n,n+(n===1?' Hinweis':' Hinweise')];}))+'</section>';
    var G=['Training','Erfolge','Erholung','Tag','App'];h+=G.map(function(g){return '<h4>'+({Tag:'Tagesablauf'}[g]||g)+'</h4><section class="mt-karte">'+R.KAT.filter(function(k){return k.gruppe===g;}).map(function(k){
      var c=e.kat[k.id],o=k.quelle===false?[['aus','Noch nicht verfügbar']]:k.art==='termin'?[['aus','Aus'],['sofort',app?'Erinnern':'In der App']]:[['aus','Aus'],['sammel','Nur Zentrale'],['app','In ORVIA']],v=k.art==='termin'&&c.kanal!=='aus'?'sofort':k.art!=='termin'&&c.kanal==='sofort'?'app':c.kanal;
      return '<div class="mt-kat"><label class="mt-reihe"><span>'+esc(k.name)+'<small>'+esc(k.text)+(k.art==='ereignis'&&k.quelle!==false?', sobald ORVIA abgeglichen hat':'')+'</small></span><select data-k="'+k.id+'" aria-label="'+esc(k.name)+'"'+(k.quelle===false?' disabled':'')+'>'+o.map(function(p){return '<option value="'+p[0]+'"'+(p[0]===v?' selected':'')+'>'+p[1]+'</option>';}).join('')+'</select></label>'+(k.zeit&&c.kanal!=='aus'?'<div class="mt-unter">'+(k.tag!=null?wahl('tag:'+k.id,'Tag',c.tag,[[1,'Montag'],[2,'Dienstag'],[3,'Mittwoch'],[4,'Donnerstag'],[5,'Freitag'],[6,'Samstag'],[0,'Sonntag']]):'')+feld('zeit:'+k.id,'Uhrzeit',c.zeit)+'</div>':'')+'</div>';}).join('')+'</section>';}).join('');
    if(app)h+='<h4>Testen</h4><section class="mt-karte mt-test">'+(testBis()?'<p>Sperre jetzt dein iPhone. Die Mitteilung kommt in <b id="mt-uhr"></b>.</p><button type="button" class="btn sec" data-n="testab">Abbrechen</button>':'<p>Plant genau eine Testmitteilung. Sperre danach dein iPhone oder wechsle in eine andere App.</p><button type="button" class="btn" data-n="test"'+(r==='erlaubt'||r==='vorlaeufig'?'':' disabled')+'>Testmitteilung in 15 Sekunden</button>')+'</section>';
    h+='<h4>Push vom Server</h4><section class="mt-karte"><p class="mt-info">Neue Garmin-Einheiten meldet ORVIA nach dem nächsten Abgleich. Sofortige Hinweise bei geschlossener App brauchen einen Push-Dienst und ein bezahltes Apple-Entwicklerkonto. Beides ist nicht eingerichtet.</p></section>';
    if(app)h+='<details class="mt-karte mt-diag"><summary>Diagnose</summary><dl>'+[['Erlaubnis in iOS',{offen:'noch nicht gefragt',erlaubt:'erlaubt',vorlaeufig:'still erlaubt',abgelehnt:'abgelehnt'}[r]||r],['Geplant',st.geplant||0],['Nächster Termin',st.naechste||'keiner'],['Letzter Planungsfehler',st.fehler||'keiner'],['Kanal','lokal auf diesem iPhone'],['Umgebung',st.umgebung||'–'],['App-Build',st.build||'–'],['Web-Build',still(function(){return $('meta[name="orvia-build"]').content;},'–')]].map(function(p){return '<dt>'+esc(p[0])+'</dt><dd>'+esc(p[1])+'</dd>';}).join('')+'</dl></details>';
    return h+'</div><div class="tabspacer"></div>';
  }
  function neuMalen(){var p=$('#gmProfPage');if(!p||!p.classList.contains('on')||!$('.mt-seite',p))return;var y=p.scrollTop,f=document.activeElement,w=f&&p.contains(f)?['s','w','k','n','t'].map(function(k){return f.dataset[k]!=null?'[data-'+k+'="'+f.dataset[k]+'"]':null;}).filter(Boolean)[0]:null;p.innerHTML=seite();p.scrollTop=y;if(w){var n=$(w,p);if(n)n.focus({preventScroll:true});}tick();}
  function testBis(){var u=N&&N.stand.test;return u&&u>Date.now()?u:0;}
  var tk=0;function tick(){clearTimeout(tk);var u=$('#mt-uhr');if(!u)return;var s=Math.ceil((testBis()-Date.now())/1000);if(s<=0){if(N)N.stand.test=null;return neuMalen();}u.textContent=s+' s';tk=setTimeout(tick,250);}
  document.addEventListener('click',function(ev){
    var p=ev.target.closest&&ev.target.closest('.mt-seite'),b=p&&ev.target.closest('button');if(!b)return;var e=lies().einst,d=b.dataset;
    if(d.s){e[d.s]=!e[d.s];if(d.s==='an')e.gefragt=true;}
    else if(d.t!=null){var t=+d.t,i=e.tage.indexOf(t);if(i>=0)e.tage.splice(i,1);else e.tage.push(t);}
    else if(d.n==='erlauben'){e.gefragt=true;e.an=true;schreib();N.sende('erlauben',{});return;}
    else if(d.n==='spaeter'){e.gefragt=true;schreib();kurz('Du findest das jederzeit hier wieder.');return;}
    else if(d.n==='ios'){N.sende('iosEinstellungen',{});return;}
    else if(d.n==='test'){N.sende('test',{id:'test-15',titel:'ORVIA-Test',text:'Tippe hier, um zu den Mitteilungseinstellungen zurückzukehren.',nach:15});return;}
    else if(d.n==='testab'){N.stand.test=null;N.sende('testAb',{id:'test-15'});neuMalen();return;}
    else return;schreib();neuMalen();planeBald();zeichen();
  });
  document.addEventListener('change',function(ev){
    var t=ev.target;if(!t.closest||!t.closest('.mt-seite'))return;var e=lies().einst,d=t.dataset;
    if(d.k)e.kat[d.k].kanal=t.value;else if(d.w){var p=d.w.split(':');if(p[1])e.kat[p[1]][p[0]]=p[0]==='tag'?+t.value:t.value||e.kat[p[1]].zeit;else e[d.w]=/^(vorlauf|hoechstens)$/.test(d.w)?+t.value:t.value||e[d.w];}else return;
    lies().einst=R.einst(e);schreib();neuMalen();planeBald();
  });
  if(typeof GM_PROF_ROUTES!=='undefined')GM_PROF_ROUTES.notifications=function(){setTimeout(function(){if(N&&N.da)N.sende('status',{});tick();},0);return seite();};
  /* ---------------------------------------------------------------- Planung lokaler Erinnerungen */
  function planTage(){return still(function(){var o=[],w=activeWeekPlan(),e=lies().einst,A=einheiten(),h=R.tag(new Date());for(var i=0;i<14;i++){var t=i<7?planLocalDateForIndex(i):R.plus(planLocalDateForIndex(i-7),7),W=i<7?w[i]:still(function(){return gmPlanForOffset(1).days[i-7];},null);if(i>6&&t>R.plus(h,7))break;o.push({datum:t,einheiten:tagEinheiten(W,t,e,A)});}return o;},[]);}
  function tagEinheiten(reihe,t,e,A){var nr={},ids={};var U=(reihe||[]).filter(function(u){return u&&u.t!=='Ruhe'&&u.t!=='rest';}).map(function(u){var s=u.t||'',n=nr[s]=nr[s]==null?0:nr[s]+1,id=String(u.id||u.l||s);if(ids[id]!=null)id+='#'+(++ids[id]);else ids[id]=0;return {id:id,titel:u.l||s,sport:s,nr:n,zeit:R.zeitFuer(e,t,s,n).zeit,umfang:u.d,erledigt:!!erledigt(u,t)};});
    var anz={};(A||[]).forEach(function(a){if(a.datum===t)anz[a.sport]=(anz[a.sport]||0)+1;});var je={};U.forEach(function(u){je[u.sport]=anz[still(function(){return ORVIA.trainingDomain.normSport(u.sport);},'')]||0;});return R.hakeAb(U,je);}
  function erledigt(u,t){return u.done||u.completed||still(function(){return !!planDoneMarkerFor(u.t,t,u.id);},false)||(nurEine(u,t)&&still(function(){var s=(DB[t]||{}).sessions||{};return !!(s[u.t]&&(s[u.t].done||s[u.t].dur));},false));}
  function nurEine(u,t){return still(function(){var i=0;for(;i<7;i++)if(planLocalDateForIndex(i)===t)break;return (activeWeekPlan()[i]||[]).filter(function(x){return x&&x.t===u.t;}).length<2;},true);}
  function wunsch(){
    var d=lies(),P=[];P=einheitenListe();var h=R.tag(new Date()),e=still(function(){return DB[h];},null)||{},g=still(function(){return goalOf();},null),c={};if(e.morning&&Object.keys(e.morning).length)c[h]=true;
    var r=g&&g.raceDate?{datum:g.raceDate,name:still(function(){return gmGoalLabel(g);},'')||'Dein Wettkampf',id:String(g.id||'ziel')}:null,istRennen=g&&/half_marathon|marathon|run_|triathlon|race|wettkampf|ironman/i.test(String(g.category||g.type||''));
    return R.plane({zugestellt:buch(),ausgelassen:d.merk.aus||{},jetzt:new Date(),einst:d.einst,konto:konto(),name:vorname(),folgeOffen:folgeOffen(),plan:P,checkin:c,abendOffen:!(e.evening&&Object.keys(e.evening).length),rennen:istRennen?r:null,ziel:istRennen?null:r});
  }
  function vorname(){return still(function(){var n=String((PROFILE&&(PROFILE.firstName||PROFILE.name||PROFILE.displayName))||'').trim().split(/\s+/)[0];return /^[\p{L}\-']{2,24}$/u.test(n)?n:'';},'');}
  function einheitenListe(){var P=[];planTage().forEach(function(t){t.einheiten.forEach(function(u){P.push({id:u.id,datum:t.datum,titel:u.titel,sport:u.sport,nr:u.nr,erledigt:u.erledigt});});});return P;}
  /* Was heute schon gezeigt wurde: Banner, abgelaufene Planung und das, was iOS noch in der Mitteilungszentrale hat. Übersteht jeden Neustart. */
  function buch(){var d=lies();d.merk.buch=R.buche(d.merk.buch,d.merk.geplant,new Date(),N&&N.da?(N.stand.zugestellt||[]):[]);d.merk.geplant=(d.merk.geplant||[]).filter(function(x){return x.um>Date.now();});return d.merk.buch;}
  /* „Heute auslassen" bleibt für Tag, Konto und Geltungsbereich gemerkt. Neue Planung und Abgleich lassen es in Ruhe. */
  function lasseAus(datum,kat,ids,an){var d=lies(),a=d.merk.aus=d.merk.aus||{},ab=R.plus(R.tag(new Date()),-2);Object.keys(a).forEach(function(k){if(k.slice(0,10)<ab)delete a[k];});(ids&&ids.length&&kat==='training'?ids:['']).forEach(function(i){var k=R.ausSchluessel(kat,datum,i);if(an)a[k]=Date.now();else delete a[k];});schreib();}
  function nimmAuslassungen(){if(!N||!N.da)return;var k=R.streu(konto()),L=(N.stand.ausgelassen||[]).filter(function(x){return x&&x.konto===k;});if(!L.length)return;L.forEach(function(x){lasseAus(x.datum,x.kat,x.einheiten,true);});N.sende('auslassenOk',{konto:k});}
  var pu=0;function planeBald(){clearTimeout(pu);pu=setTimeout(plane,600);}
  function plane(){if(!N||!N.da)return;nimmAuslassungen();var S=(N.stand.recht==='erlaubt'||N.stand.recht==='vorlaeufig')?wunsch():[],r=R.abgleich(S,N.stand.bestand||[]),d=lies();buch();d.merk.geplant=S.map(function(x){return {id:x.id,datum:x.datum,zeit:x.zeit,um:x.um,rang:x.rang};});schreib();if(!r.neu.length&&!r.weg.length)return;
    N.sende('plane',{konto:R.streu(konto()),neu:r.neu.map(function(x){return {id:x.id,kat:x.kat,datum:x.datum,zeit:x.zeit,titel:x.titel,text:x.text,ton:x.ton,ziel:x.ziel,einheiten:x.einheiten||[]};}),weg:r.weg});}
  /* Browser und Web-App: ausgewählte Erinnerungen erscheinen, solange ORVIA offen ist */
  function imWeb(){if(N&&N.da)return;var d=lies(),j=Date.now(),e=JSON.parse(JSON.stringify(d.einst));e.an=true;e.diskret=false;
    var P=einheitenListe();if(!d.merk.web)d.merk.web=j;
    var L=R.plane({jetzt:new Date(Math.max(d.merk.web,j-6e5)),einst:e,konto:konto(),name:vorname(),folgeOffen:folgeOffen(),plan:P,checkin:{},zugestellt:buch(),ausgelassen:d.merk.aus||{}});d.merk.web=j;L.filter(function(x){return x.um<=j;}).forEach(function(x){if(x.kat==='checkin'&&still(function(){return Object.keys(DB[x.datum].morning).length;},0))return;melde({id:x.id,kat:x.kat,titel:x.titel,text:x.text,ziel:x.ziel,wichtig:true});d.merk.buch=(d.merk.buch||[]).concat([{id:x.id,datum:x.datum,zeit:x.zeit,rang:x.rang}]);schreib();});}
  /* ---------------------------------------------------------------- Ereignisse aus bestätigten Daten */
  function einheiten(){return still(function(){return listActivitiesUnified(2000).filter(function(a){return a&&a.status==='completed'&&a.startedAt;}).map(function(a){return {id:String(a.clientRecordId||a.id||''),datum:String(a.startedAt).slice(0,10),sport:a.sportId,a:a};}).filter(function(x){return x.id;});},[]);}
  var SPORT={running:'Lauf',cycling:'Radfahrt',swimming:'Schwimmeinheit',gym:'Krafteinheit',strength:'Krafteinheit',mobility:'Mobilitätseinheit',hiking:'Wanderung',walking:'Spaziergang'};
  var laeuft=0;
  function sammle(grund){
    if(O.hydrating||document.documentElement.classList.contains('orvia-gated'))return;var d=lies(),h=R.tag(new Date()),E=[],k=konto();
    var A=einheiten(),na=R.neueEinheiten(d.merk.akt,A,h);d.merk.akt=na.bekannt;
    na.neu.forEach(function(x){var s=SPORT[x.sport]||'Einheit',v=still(function(){return activityDetailViewModel(x.a);},{})||{};E.push({kat:'aktivitaet',ref:x.id,einheit:x.id,titel:'Neue Einheit: '+(v.title||s),text:[v.distanceLabel,v.durationLabel].filter(Boolean).join(' · ')||'Sieh dir deine Auswertung an.',ziel:auswertungsZiel(x.id)});
      if(x.a.source!=='manual'&&!still(function(){return x.a.summary.rpe;},null)&&x.datum>=R.plus(h,-1))E.push({kat:'nachbericht',ref:x.id,einheit:x.id,titel:'Wie war deine Einheit?',text:'Halte kurz fest, wie anstrengend sie sich angefühlt hat.',ziel:auswertungsZiel(x.id)});});
    var M=still(function(){return gmAchievements().medals.map(function(m){return {id:(m.ladderId||m.label)+'|'+m.step,datum:m.date,titel:m.title,m:m};});},null);
    if(M){var nm=R.neueErfolge(d.merk.med,M,h),hoch={};d.merk.med=nm.bekannt;nm.neu.forEach(function(m){var l=m.m.ladderId||m.m.label;if(!hoch[l]||m.m.step>hoch[l].m.step)hoch[l]=m;});nm.neu.filter(function(m){return hoch[m.m.ladderId||m.m.label]===m;}).forEach(function(m){var a=na.neu.filter(function(x){return x.datum===m.datum;})[0]||na.neu[0];E.push({kat:'erfolg',ref:m.id,einheit:a?a.id:undefined,gruppe:'med-'+m.datum,titel:'Neue Medaille',kurz:m.titel,text:m.titel+'. Sie hängt jetzt im Basecamp.',ziel:{art:'medaillen'}});});}
    var B=R.planBild(planTage().slice(0,7)),w=still(function(){return planLocalDateForIndex(0);},''),selbst=grund==='nutzer'||(O.weg&&O.weg.seite==='plan')||!!$('.sheet.on,.orvia-sheet,dialog[open]');
    if(Object.keys(B).length){if(d.merk.plan&&d.merk.planWoche===w&&!selbst)R.planWechsel(d.merk.plan,B,h).slice(0,1).forEach(function(t){E.push({kat:'plan',ref:t,fassung:B[t],titel:t===h?'Dein Training hat sich geändert':'Dein Plan hat sich geändert',text:t===h?'Sieh dir die Anpassung für heute an.':'Neu am '+new Date(t+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})+'.',ziel:{art:'plan',datum:t}});});d.merk.plan=B;d.merk.planWoche=w;}
    [['vo2max_running','VO₂max Laufen','vo2lauf',1],['vo2max_cycling','VO₂max Radfahren','vo2rad',1],['cycling_ftp','FTP','leistung',4]].forEach(function(p){var r=still(function(){return gmMetric(p[0]);},null);if(!r||!isFinite(r.value)||r.value==null||!r.metricDate)return;var a=(d.merk.wert=d.merk.wert||{})[p[0]];if(!a){d.merk.wert[p[0]]=[r.value,r.metricDate];return;}
      if(r.metricDate>a[1]&&Math.abs(r.value-a[0])>=p[3]){d.merk.wert[p[0]]=[r.value,r.metricDate];E.push({kat:'leistung',ref:p[0],fassung:r.metricDate,titel:p[1]+(r.value>a[0]?' gestiegen':' gesunken'),text:'Der neue Wert vom '+new Date(r.metricDate+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'long'})+' liegt im Performance Lab.',ziel:{art:p[2]}});}});
    var L=still(function(){var q=gmMetric('load_ratio');return q&&q.metricDate===h&&isFinite(q.value)?(q.value<.8?'niedrig':q.value<=1.3?'im Zielbereich':q.value<=1.5?'erhöht':'deutlich erhöht'):null;},null);if(L){if(d.merk.last&&d.merk.last!==L)E.push({kat:'belastung',ref:h,fassung:L,titel:'Trainingslast '+L,text:'Sieh dir an, wie sich deine letzten Tage auswirken.',ziel:{art:'last'}});d.merk.last=L;}
    [['schlaf',['sleep_duration_min','hrv_ms'],'Deine Nachtwerte sind da','Schlaf und HRV der letzten Nacht liegen bereit.','schlaf'],['energie',['body_battery','stress_avg'],'Neue Tageswerte','Body Battery und Stress sind aktualisiert.','batterie']].forEach(function(p){if(p[1].every(function(m){return still(function(){return gmMetricToday(m);},null);}))E.push({kat:p[0],ref:h,titel:p[2],text:p[3],ziel:{art:p[4]}});});
    if(still(function(){return gmDevReauthNeeded();},false))E.push({kat:'garmin',ref:'anmeldung',fassung:h.slice(0,7)+Math.floor(+h.slice(8)/7),titel:'Garmin erneut verbinden',text:'Öffne die Geräteverwaltung, um die Verbindung zu erneuern.',ziel:{art:'garmin'},wichtig:true});
    var m=still(function(){return $('meta[name="orvia-build"]').content;},'');if(m){if(d.merk.build&&d.merk.build!==m)E.push({kat:'neu',ref:m,titel:'ORVIA ist aktualisiert',text:'Startseite, Basecamp und Aktivitäten sind neu gestaltet.',ziel:{art:'heute'}});d.merk.build=m;}
    schreib();if(E.length)melde(E);planeBald();
  }
  function bald(g,ms){clearTimeout(laeuft);laeuft=setTimeout(function(){sammle(g);},ms||900);}
  /* Offline: erst melden, wenn etwas liegen bleibt, und einmal, wenn es nachgeholt ist */
  function pruefeOffline(){var q=O.offlineQueue;if(!q||!O.user)return;Promise.resolve(still(function(){return q.pendingForCurrentUser();},null)).then(function(r){var l=Array.isArray(r)?r:(r&&Array.isArray(r.data)?r.data:[]),n=l.length,d=lies(),j=Date.now();if(!n){if(d.merk.offline&&d.merk.offline.g)melde({kat:'offline',ref:'fertig',fassung:d.merk.offline.um,titel:'Alles gesichert',text:'Deine Änderungen von unterwegs sind übertragen.',ziel:{art:'heute'}});d.merk.offline=null;schreib();return;}
      if(!d.merk.offline)d.merk.offline={um:j,g:false};if(!d.merk.offline.g&&navigator.onLine!==false&&j-d.merk.offline.um>6e5){d.merk.offline.g=true;melde({kat:'offline',ref:'offen',fassung:d.merk.offline.um,titel:'Noch nicht übertragen',text:n===1?'Eine Änderung wartet auf den Abgleich.':n+' Änderungen warten auf den Abgleich.',ziel:{art:'konto'}});}schreib();}).catch(function(){});}
  /* ---------------------------------------------------------------- Anschluss */
  function start(){glocke();zeichen();bald('start',2500);}
  window.addEventListener('orvia:hydration-end',function(){D=null;start();setTimeout(pruefeOffline,4000);});
  window.addEventListener('orvia:activity-updated',function(){bald('daten');});window.addEventListener('orvia:week-plan-loaded',function(){bald('daten');});window.addEventListener('orvia:profile-updated',function(){bald('nutzer');});
  window.addEventListener('online',function(){setTimeout(pruefeOffline,5000);});
  window.addEventListener('orvia:konto',function(){D=null;warte=[];if(offen){offen.remove();offen=null;}document.querySelectorAll('.mt-banner').forEach(function(b){b.remove();});if(N&&N.da){N.stand.bestand=[];N.stand.test=null;N.sende('raeumen',{konto:R.streu(konto())});}if(auf&&$('.mt-liste')&&typeof gmCloseSheets==='function')gmCloseSheets();zeichen();bald('konto',3000);});
  document.addEventListener('visibilitychange',function(){if(document.hidden)return;if(N&&N.da)N.sende('status',{});bald('zurueck',1200);imWeb();naechster();});
  setInterval(function(){if(!document.hidden){imWeb();pruefeOffline();}},60000);
  if(N){N.auf('status',function(){nimmAuslassungen();neuMalen();planeBald();});N.auf('geplant',function(){neuMalen();});N.auf('test',function(){neuMalen();});
    N.auf('ziel',function(m){                                 /* Tipp auf eine Mitteilung, auch nach Kaltstart: warten, bis Anmeldung und Seite bereit sind, dann genau einmal */
      var z=R.pruefeZiel(m.ziel),t0=Date.now();if(!z)return;(function warten(){if(Date.now()-t0>9e4)return;var bereit=O.weg&&!O.hydrating&&!document.documentElement.classList.contains('orvia-gated')&&!still(function(){return $('.onboarding.show');},null);if(!bereit)return void setTimeout(warten,350);
        if(m.konto&&m.konto!==R.streu(konto())){kurz('Diese Mitteilung gehört zu einem anderen Konto.');return;}if(m.id)gelesen(String(m.id),true);gehe(z);})();});
  }
  /* ---------------------------------------------------------------- Uhrzeit und Erinnerung an der Einheit */
  var TAGE=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
  function vorher(z,v){var m=(R.hm(z,1050)-v+1440)%1440;return (m<600?'0':'')+Math.floor(m/60)+':'+(m%60<10?'0':'')+m%60;}
  function zeitBlock(datum,ii,reihe){
    if(!datum||datum<R.tag(new Date()))return '';var d=lies(),e=d.einst,echt=(reihe||[]).slice(0,ii+1).filter(function(u){return u&&u.t!=='Ruhe'&&u.t!=='rest';}).length-1,U=tagEinheiten(reihe,datum,e,einheiten()),u=U[echt];if(!u)return '';
    var z=R.zeitFuer(e,datum,u.sport,u.nr),w=TAGE[R.um(datum,720).getDay()],aus=!!(d.merk.aus||{})[R.ausSchluessel('training',datum,u.id)],moeglich=!(N&&N.da)||e.an&&/erlaubt|vorlaeufig/.test(recht()),an=moeglich&&e.kat.training.kanal!=='aus'&&!aus;
    return '<section class="tz" data-datum="'+datum+'" data-sport="'+esc(u.sport)+'" data-nr="'+u.nr+'" data-einheit="'+esc(u.id)+'"><h3>Wann trainierst du?</h3><label class="tz-reihe"><span>Uhrzeit<small>'+(z.art==='tag'?'Nur an diesem Tag':z.art==='regel'?'Jeden '+w:'Deine übliche Trainingszeit')+'</small></span><input type="time" value="'+z.zeit+'" data-tz="zeit" aria-label="Uhrzeit"></label>'+
      '<div class="tz-reihe"><span>Jeden '+w+'<small>Gilt für jede Woche</small></span><button type="button" class="sw'+(z.art==='regel'?' on':'')+'" role="switch" aria-checked="'+(z.art==='regel')+'" aria-label="Jeden '+w+'" data-tz="woche"></button></div>'+
      (moeglich&&e.kat.training.kanal!=='aus'?'<div class="tz-reihe"><span>Erinnern<small>'+(aus?'Für diesen Tag ausgelassen':'Um '+vorher(z.zeit,e.vorlauf)+' Uhr')+'</small></span><button type="button" class="sw'+(an?' on':'')+'" role="switch" aria-checked="'+an+'" aria-label="An diese Einheit erinnern" data-tz="erinnern"></button></div>':'<div class="tz-reihe"><span>Erinnern<small>Trainingserinnerungen sind aus</small></span><button type="button" class="tz-ein" data-tz="einst">Einschalten</button></div>')+'</section>';
  }
  function setzeZeit(datum,sport,nr,zeit,woche){var e=lies().einst,q=sport+'|'+nr,t=datum+'|'+q,r=R.um(datum,720).getDay()+'|'+q;if(zeit&&R.hm(zeit)==null)return false;if(woche){if(zeit)e.zeiten.regel[r]=zeit;else delete e.zeiten.regel[r];delete e.zeiten.tag[t];}else if(zeit)e.zeiten.tag[t]=zeit;else delete e.zeiten.tag[t];lies().einst=R.einst(e);schreib();planeBald();still(function(){window.dispatchEvent(new CustomEvent('orvia:trainingszeit',{detail:{datum:datum}}));});return true;}
  function tzNeu(b){var i=still(function(){var w=activeWeekPlan();return w;},null),n=document.createElement('div'),d=b.dataset,U=null;for(var k=0;i&&k<7;k++)if(planLocalDateForIndex(k)===d.datum)U=i[k];if(!U)U=still(function(){for(var k=0;k<7;k++)if(R.plus(planLocalDateForIndex(k),7)===d.datum)return gmPlanForOffset(1).days[k];},null);if(!U)return;
    var c=-1,idx=U.findIndex(function(u){return u&&u.t===d.sport&&++c===+d.nr;});n.innerHTML=zeitBlock(d.datum,idx,U);if(n.firstChild)b.replaceWith(n.firstChild);}
  document.addEventListener('change',function(ev){var i=ev.target;if(!i.dataset||!i.closest)return;var b=i.closest('.tz');if(b&&i.dataset.tz==='zeit'&&i.value){var d=b.dataset,w=b.querySelector('[data-tz=woche]');setzeZeit(d.datum,d.sport,+d.nr,i.value,w&&w.getAttribute('aria-checked')==='true');tzNeu(b);}
    if(i.dataset.zr){var p=i.dataset.zr.split('|');setzeZeit(p[0],p[1],+p[2],i.value,true);neuMalen();}});
  document.addEventListener('click',function(ev){var k=ev.target.closest&&ev.target.closest('.tz [data-tz]');if(!k||k.dataset.tz==='zeit')return;var b=k.closest('.tz'),d=b.dataset,z=b.querySelector('[data-tz=zeit]').value;if(k.dataset.tz==='einst'){lies().einst.kat.training.kanal='sofort';schreib();if(typeof gmCloseSessionPage==='function')gmCloseSessionPage();return einstellungen();}
    if(k.dataset.tz==='woche'){var an=k.getAttribute('aria-checked')==='true';if(an){setzeZeit(d.datum,d.sport,+d.nr,'',true);setzeZeit(d.datum,d.sport,+d.nr,z,false);}else setzeZeit(d.datum,d.sport,+d.nr,z,true);}
    if(k.dataset.tz==='erinnern'){var a=k.getAttribute('aria-checked')==='true';lasseAus(d.datum,'training',[d.einheit],a);planeBald();}
    if(N&&N.haptik)N.haptik('wahl');tzNeu(b);});
  O.mitteilungen={planTage:planTage,zeitBlock:zeitBlock,setzeZeit:setzeZeit,zeitFuer:function(datum,sport,nr){var z=R.zeitFuer(lies().einst,datum,sport,nr);return z.art==='ueblich'?null:z.zeit;},lasseAus:lasseAus,plane:plane,buch:buch,zentrale:zentrale,einstellungen:einstellungen,melde:melde,kurz:kurz,wunsch:wunsch,sammle:sammle,gehe:gehe,get stand(){var d=lies();return {ungelesen:zahl(),anzahl:d.liste.length,wartet:warte.length,einst:d.einst};},_neu:function(){D=null;}};
  start();
})();
