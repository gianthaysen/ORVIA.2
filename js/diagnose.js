/* ORVIA · Ablaufprotokoll der Seitenwechsel (v8-545)
   Hält die letzten 40 Wechsel fest, nur auf diesem Gerät und nur im Arbeitsspeicher. Es enthält Zeiten, Seiten, Räume und technische Zustände.
   Bewusst nicht enthalten: Namen, Konten, Messwerte, Orte, Titel von Einheiten, Texte, Schlüssel. Es wird nichts gesendet. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var GRENZE=40,L=[],nr=0,t0=Date.now(),zaehl={reparatur:0,notlandung:0,zeichnen:0};
  function jetzt(){return Date.now()-t0;}
  function kurz(x){return String(x==null?'':x).replace(/[^\w äöüÄÖÜß>.,:()\/-]/g,'').slice(0,60);}
  /* beginnt einen Eintrag. ende(grund) schließt ihn genau einmal ab. */
  function auftrag(art,von,nach){
    var e={nr:++nr,t:jetzt(),art:kurz(art),von:kurz(von),nach:kurz(nach),ms:null,ende:'offen',m:[]};L.push(e);if(L.length>GRENZE)L.shift();
    return {nr:e.nr,merke:function(x){if(e.m.length<8)e.m.push(kurz(x));},ende:function(g){if(e.ende!=='offen')return;e.ende=kurz(g);e.ms=jetzt()-e.t;}};
  }
  function melde(art,text){if(art in zaehl)zaehl[art]++;var e={nr:++nr,t:jetzt(),art:kurz(art),von:'',nach:'',ms:0,ende:kurz(text),m:[]};L.push(e);if(L.length>GRENZE)L.shift();}
  function tief(e){var o=1;for(var x=e;x&&x!==document.documentElement;x=x.parentElement){var c=getComputedStyle(x);if(c.display==='none'||c.visibility==='hidden')return 0;o*=+c.opacity;}return o;}
  /* Momentaufnahme ohne Inhalte */
  function lage(){
    var W=root.ORVIA.weg||{},S=root.ORVIA.summit||{},F=root.ORVIA.flug||{},A=(root.ORVIA.basecamp360||{}).app,s=W.seite||'',t=document.getElementById('tab-'+(s==='basis'?'basis':s)),d=document.querySelector('.sheet.on,.orvia-sheet,dialog[open],#ki.an'),k=document.getElementById('scrim');
    return {seite:s,leiste:(document.querySelector('.tabwrap button.on')||{dataset:{}}).dataset.tab||'',raum:A&&A.raum&&A.raum.ort||'',fahrt:document.documentElement.dataset.fahrt||'',flug:!!F.laeuft,schwenk:!!S.travelling,
      inhalt:t?Math.round(tief(t)*100):0,grafik:F.stand?{bereit:!!(F.bereit&&F.bereit()),bild:F.stand.look,schaerfe:F.stand.schaerfe}:null,haus:!!(A&&A.bereit),hausVerloren:!!(A&&A.raum&&A.raum.verloren),
      dialog:d?(d.id||d.className||'').toString().split(' ')[0]:'',schleier:!!(k&&k.classList.contains('on')),bewegungen:document.getAnimations?document.getAnimations().filter(function(a){return a.playState==='running';}).length:-1};
  }
  function fassung(){return root.caches&&caches.keys?caches.keys().then(function(k){var x=k.filter(function(n){return /^orvia-v/.test(n);});return x.length?x.join(', '):'';}).catch(function(){return '';}):Promise.resolve('');}
  function stand(){
    return fassung().then(function(f){
      var n=root.ORVIA.nativ&&root.ORVIA.nativ.stand||{},FA=root.ORVIA_FASSUNG||{},ki=root.ORVIA.kiPlan,D=root.ORVIA.kiDienst,an=true;try{an=ki&&ki.an?ki.an():!!root.ORVIA.kiDialog;}catch(e){}
      var gemischt=!!f&&!!FA.web&&f.split(', ').indexOf(FA.web)<0;
      return {web:FA.web||'unbekannt',art:FA.stand||'',vorrat:f||'kein Offline-Vorrat',gemischt:gemischt,app:n.da&&n.build?n.build:'',ios:n.da&&n.ios||'',ort:/^(localhost|127\.|orvia:|file:)/.test(location.hostname||location.protocol)||/^(orvia|file|app)/.test(location.protocol)?'lokaler Teststand':'veröffentlichte Seite',
        leiste:document.documentElement.classList.contains('nativ-leiste')?'iPhone-Leiste':'Web-Leiste',assistent:root.ORVIA.kiDialog?(an?'an':'aus'):'nicht enthalten',modell:D&&D.simuliert&&D.simuliert()?'Testantworten auf diesem Gerät':D&&D.verbunden&&D.verbunden()?'verbunden':'nicht verbunden'};});
  }
  function bericht(){return stand().then(function(s){var o=['ORVIA Diagnose','Web '+s.web+' · Vorrat '+s.vorrat+(s.gemischt?' · passt nicht zusammen':''),'App '+(s.app||'keine')+' · '+s.ort+' · '+s.leiste,'Assistent '+s.assistent+' · Modell '+s.modell,'Notlandungen '+zaehl.notlandung+' · Reparaturen '+zaehl.reparatur+' · Zeichenfehler '+zaehl.zeichnen,'Jetzt '+JSON.stringify(lage()),''];
    L.forEach(function(e){o.push('#'+e.nr+' '+(e.t/1000).toFixed(1)+' s '+e.art+(e.von||e.nach?' '+e.von+'>'+e.nach:'')+' '+(e.ms!=null?e.ms+' ms ':'')+e.ende+(e.m.length?' ['+e.m.join(', ')+']':''));});return o.join('\n');});}
  /* Anzeige unter Einstellungen → Über ORVIA. Nur technische Angaben, Kopieren auf Knopfdruck, kein Versand. */
  function karte(){
    setTimeout(function(){var h=document.getElementById('stand-karte');if(!h)return;stand().then(function(s){if(!h.isConnected)return;
      var z=[['Web-Fassung',s.web+(s.art?' · '+s.art:'')],['App',s.app?s.app+(s.ios?' · iOS '+s.ios:''):'im Browser geöffnet'],['Herkunft',s.ort],['Navigation',s.leiste],['Assistent',s.assistent],['KI-Verbindung',s.modell],['Offline-Vorrat',s.gemischt?s.vorrat+'. Passt nicht zur Web-Fassung, einmal neu öffnen':s.vorrat]];
      h.innerHTML='<dl>'+z.map(function(q){return '<div><dt>'+q[0]+'</dt><dd>'+String(q[1]).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];})+'</dd></div>';}).join('')+'</dl><button type="button" class="stand-kopie">Diagnose kopieren</button><p>Enthält Zeiten, Seiten und technische Zustände. Keine Namen, Messwerte, Orte oder Texte. Es wird nichts gesendet.</p>';
      h.querySelector('button').onclick=function(e){var b=e.currentTarget;bericht().then(function(t){var gut=function(){b.textContent='Kopiert';setTimeout(function(){b.textContent='Diagnose kopieren';},2200);},alt=function(){var a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();var g=false;try{g=document.execCommand('copy');}catch(_){}a.remove();if(g)gut();else b.textContent='Kopieren nicht möglich';};try{navigator.clipboard.writeText(t).then(gut,alt);}catch(_){alt();}});};});},0);
    return '<div class="setting-title">Dieser Stand</div><div class="setting-group stand-karte" id="stand-karte"></div>';
  }
  root.ORVIA.diagnose={karte:karte,auftrag:auftrag,melde:melde,lage:lage,stand:stand,bericht:bericht,tief:tief,get liste(){return L.slice();},get zaehler(){return {reparatur:zaehl.reparatur,notlandung:zaehl.notlandung,zeichnen:zaehl.zeichnen};}};
})(typeof window!=='undefined'?window:globalThis);
