/* ORVIA · Brücke zur iPhone-App (v8-541)
   Feste Nachrichtentypen in beide Richtungen, geprüfte Felder, keine Adressen und kein Programmtext.
   Ohne die App (Safari, installierte Web-App) bleibt alles hier wirkungslos und die Webleiste sichtbar. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var tor=null;try{tor=root.webkit&&root.webkit.messageHandlers&&root.webkit.messageHandlers.orvia;}catch(e){}
  var hoerer={},stand={da:!!tor,version:0,recht:'unbekannt',geplant:0,naechste:null,fehler:null,leiste:false,test:null,ios:null,build:null,kanal:'lokal'},schlange=[];
  var EIN={hallo:1,status:1,tab:1,ziel:1,leiste:1,test:1,geplant:1,diktat:1};
  function sende(t,d){if(!tor)return false;try{tor.postMessage(Object.assign({v:1,t:t},d||{}));return true;}catch(e){return false;}}
  function auf(t,f){(hoerer[t]=hoerer[t]||[]).push(f);if(schlange.length)schlange=schlange.filter(function(m){if(m.t!==t)return true;f(m);return false;});}
  function zahl(v,a,b){v=+v;return isFinite(v)?Math.max(a,Math.min(b,v)):0;}
  function empfange(m){
    if(!m||typeof m!=='object'||m.v!==1||!EIN[m.t])return false;
    if(m.t==='hallo'){stand.da=true;stand.version=zahl(m.version,0,99);stand.ios=String(m.ios||'').slice(0,20);stand.build=String(m.build||'').slice(0,40);stand.umgebung=String(m.umgebung||'').slice(0,40);stand.kann=Array.isArray(m.kann)?m.kann.filter(function(x){return x==='diktat';}):[];}
    if(m.t==='leiste'){stand.leiste=!!m.an;document.documentElement.classList.toggle('nativ-leiste',stand.leiste);document.documentElement.style.setProperty('--leiste',stand.leiste?zahl(m.hoehe,0,160)+'px':'');if(!stand.leiste)document.documentElement.style.removeProperty('--leiste');root.dispatchEvent(new Event('resize'));}
    if(m.t==='status'||m.t==='geplant'){stand.recht=/^(offen|erlaubt|vorlaeufig|abgelehnt)$/.test(m.recht)?m.recht:stand.recht;if(m.geplant!=null)stand.geplant=zahl(m.geplant,0,64);stand.naechste=typeof m.naechste==='string'?m.naechste.slice(0,40):null;stand.fehler=m.fehler?String(m.fehler).slice(0,160):null;stand.ton=m.ton!==false;stand.zeichen=m.zeichen!==false;stand.bestand=Array.isArray(m.bestand)?m.bestand.slice(0,64):stand.bestand;
      var kurz=function(x,l){return typeof x==='string'?x.slice(0,l):'';},tagOk=function(x){return x&&/^\d{4}-\d\d-\d\d$/.test(x.datum||'');};if(Array.isArray(m.zugestellt))stand.zugestellt=m.zugestellt.filter(tagOk).slice(0,120).map(function(x){return {id:kurz(x.id,120),datum:x.datum,zeit:kurz(x.zeit,5)};});
      if(Array.isArray(m.ausgelassen))stand.ausgelassen=m.ausgelassen.filter(tagOk).slice(0,120).map(function(x){return {konto:kurz(x.konto,120),datum:x.datum,kat:kurz(x.kat,40),einheiten:Array.isArray(x.einheiten)?x.einheiten.filter(function(i){return typeof i==='string';}).slice(0,12).map(function(i){return i.slice(0,120);}):[]};});}
    if(m.t==='test')stand.test=m.um?zahl(m.um,0,9e12):null;
    if(m.t==='diktat'&&root.ORVIA.kiDialog){if(typeof m.text==='string')root.ORVIA.kiDialog.hoert(m.text.slice(0,900));if(m.ende)root.ORVIA.kiDialog.hoerEnde({recht:'Mikrofon oder Spracherkennung sind nicht freigegeben. Du kannst tippen oder das in den iPhone-Einstellungen unter ORVIA ändern.',sprache:'Deutsch ist auf diesem iPhone nicht für die Erkennung ohne Internet geladen. Nutze das Mikrofon deiner Tastatur.',ton:'Das Mikrofon ist gerade belegt. Versuch es noch einmal oder tippe.',leer:'Ich habe nichts verstanden. Versuch es noch einmal oder tippe.'}[m.fehler]||null);}
    if(m.t==='tab'&&/^(heute|plan|akt|basis)$/.test(m.tab)){if(root._orviaGoTab)root._orviaGoTab(m.tab);}
    if(hoerer[m.t])hoerer[m.t].forEach(function(f){try{f(m);}catch(e){console.error('[Brücke]',e);}});else if(m.t==='ziel')schlange=[m];                                 /* Kaltstart: genau ein Ziel vorhalten */
    return true;
  }
  root.ORVIA.nativ={get da(){return !!tor;},stand:stand,sende:sende,auf:auf,empfange:empfange,kann:function(x){return !!tor&&(stand.kann||[]).indexOf(x)>=0;},diktat:function(an){sende('diktat',{an:!!an});},haptik:function(a){sende('haptik',{art:/^(leicht|wahl|hebt|erfolg)$/.test(a)?a:'leicht'});}};
  if(!tor)return;
  document.documentElement.classList.add('nativ');
  root.addEventListener('orvia:seite',function(e){var s=e.detail.leiste;sende('seite',{seite:/^(heute|plan|akt|basis)$/.test(s)?s:'basis'});});
  /* Leiste zurücknehmen, wo eine Vollseite, ein Training oder das Bearbeiten sie nicht braucht */
  var vor=null;function pruefe(){var b=document.body,h=document.documentElement,z=!(h.classList.contains('orvia-gated')||h.classList.contains('hm-an')||b.classList.contains('story-open')||document.querySelector('.gm-page.on,.gm-story.on,.wo-overlay:not(.hide),.onboarding.show,.orvia-sheet-backdrop,.sheet.on,dialog[open]'));if(z!==vor){vor=z;sende('leisteSichtbar',{an:z});}}
  var q=0;function bald(){if(!q)q=root.setTimeout(function(){q=0;pruefe();},60);}
  new MutationObserver(bald).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','open']});new MutationObserver(bald).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  root.addEventListener('load',function(){var m=document.querySelector('meta[name="orvia-build"]');sende('bereit',{web:m?m.content:'?'});vor=null;pruefe();});
})(window);
