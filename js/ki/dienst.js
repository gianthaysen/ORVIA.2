/* ORVIA · KI · Dienst im Gerät
   Entscheidet, ob eine Anfrage das Gerät verlassen darf, begrenzt sie und prüft die Antwort. Standard: aus. Es gibt keinen Schlüssel in der App.
   Ohne Verbindung, ohne Freigabe oder bei jedem Fehler gilt weiter das Ergebnis der App. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{},transport=null,simu=false,laufend={},merker={},folge={};
  var GRENZE={tag:30,minute:6,zeit:15000};
  function konto(){return (O.user&&O.user.id)||'lokal';}
  function jetzt(){return typeof root.orviaNowMs==='function'?root.orviaNowMs():Date.now();}
  function lager(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){return null;}}
  function fk(){return 'orvia_ki_freigabe_'+konto();}
  function freigaben(){var f=lager(fk());return f&&f.v===1&&f.bereiche?f.bereiche:{};}
  function erlaube(b,an){var f=Object.assign({},freigaben());if(an)f[b]=new Date(jetzt()).toISOString();else delete f[b];lager(fk(),{v:1,bereiche:f});if(!an)widerrufe();melde(b,an);return f;}
  /* Der Server prüft Freigaben selbst. Nur mit eingerichtetem Dienst und angemeldetem Konto. */
  function melde(b,an){if(!(root.ORVIA_CFG&&root.ORVIA_CFG.KI_URL)||!O.sb||!O.user||transport)return;try{var am=new Date(jetzt()).toISOString();O.sb.from('ki_freigaben').upsert({konto:O.user.id,bereich:b,am:am,widerrufen:an?null:am}).then(function(r){if(r&&r.error)console.warn('[ORVIA] Freigabe nicht abgeglichen');},function(){});}catch(e){}}
  /* Widerruf: laufende Anfragen abbrechen, abgeleitete Antworten löschen */
  function widerrufe(){Object.keys(laufend).forEach(function(k){try{laufend[k].abbruch.abort();}catch(e){}});laufend={};merker={};lager('orvia_ki_antworten_'+konto(),null);}
  function verbunden(){return !!transport||!!(root.ORVIA_CFG&&root.ORVIA_CFG.KI_URL);}
  function streu(s){var h=5381;for(var i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36);}
  function zaehle(pruefen){var d=new Date(jetzt()).toISOString().slice(0,10),k='orvia_ki_zaehler_'+konto(),z=lager(k)||{};if(z.tag!==d)z={tag:d,n:0,L:[]};z.L=(z.L||[]).filter(function(t){return jetzt()-t<60e3;});if(pruefen)return z.n>=GRENZE.tag?'tag':z.L.length>=GRENZE.minute?'minute':null;z.n++;z.L.push(jetzt());lager(k,z);return null;}
  function netz(url){return function(a,signal,einmal){var t=null;try{t=O.sb&&O.sb.auth&&O.sb.auth.getSession?O.sb.auth.getSession():null;}catch(e){}return Promise.resolve(t).then(function(r){var tok=r&&r.data&&r.data.session&&r.data.session.access_token;if(!tok)throw fehler('anmeldung');return fetch(url,{method:'POST',headers:Object.assign({'content-type':'application/json',authorization:'Bearer '+tok,'x-orvia-vorgang':vorgang()},einmal?{'x-orvia-freigabe':'einmal'}:{}),body:JSON.stringify(a),signal:signal,credentials:'omit',referrerPolicy:'no-referrer'});}).then(function(r){if(!r.ok)throw fehler(r.status===429?'grenze':r.status===401?'anmeldung':'server');return r.json();});};}
  /* Jede Anfrage hat eine eigene Nummer. Kommt sie zweimal an, rechnet der Server sie nur einmal. */
  function vorgang(){try{return root.crypto.randomUUID();}catch(e){return 'v'+Date.now().toString(36)+Math.random().toString(36).slice(2,12);}}
  function fehler(g){var e=Error(g);e.grund=g;return e;}
  /** Anfrage stellen. o: {einmal:bool, kanal} → Promise<{ok,wert,quelle}|{ok:false,grund}> */
  function frage(a,o){
    o=o||{};var V=O.kiVertrag,p=V.pruefeAnfrage(a);if(!p.ok)return Promise.resolve({ok:false,grund:p.grund});if(!verbunden())return Promise.resolve({ok:false,grund:'nicht_verbunden'});
    var F=freigaben(),B=V.bereiche(a),fehlt=B.filter(function(b){return !F[b];}),hk=V.heikel(a);if((fehlt.length||hk)&&!o.einmal)return Promise.resolve({ok:false,grund:'freigabe',bereiche:fehlt.length?fehlt:B,heikel:hk});
    var schl=streu(JSON.stringify([konto(),a,Object.keys(F).sort(),V.V])),kanal=o.kanal||a.aufgabe,nr=folge[kanal]=(folge[kanal]||0)+1;
    if(merker[schl])return Promise.resolve(Object.assign({},merker[schl],{quelle:'gemerkt'}));if(laufend[schl])return laufend[schl].p;
    /* neuer Bezug im selben Kanal: ältere Anfrage beenden */
    Object.keys(laufend).forEach(function(k){if(laufend[k].kanal===kanal){laufend[k].abbruch.abort();delete laufend[k];}});
    if(typeof navigator!=='undefined'&&navigator.onLine===false)return Promise.resolve({ok:false,grund:'offline'});var g=zaehle(true);if(g)return Promise.resolve({ok:false,grund:'grenze'});zaehle();
    var ab=new AbortController(),uhr,wer=konto(),t=transport||netz(root.ORVIA_CFG.KI_URL);
    var P=new Promise(function(ok,nein){uhr=setTimeout(function(){nein(fehler('zeit'));ab.abort();},GRENZE.zeit);ab.signal.addEventListener('abort',function(){nein(fehler('abgebrochen'));});Promise.resolve().then(function(){return t(JSON.parse(JSON.stringify(a)),ab.signal,!!(o.einmal&&(fehlt.length||hk)));}).then(ok,nein);})
      .then(function(r){if(folge[kanal]!==nr||konto()!==wer)return {ok:false,grund:'veraltet'};var q=V.pruefeAntwort(r&&r.antwort?r.antwort:r,a);if(!q.ok)return {ok:false,grund:'ungueltig',genau:q.grund};var e={ok:true,wert:q.wert,quelle:'modell'};merker[schl]=e;return e;},function(e){return {ok:false,grund:e&&e.grund||'netz'};})
      .then(function(r){clearTimeout(uhr);delete laufend[schl];return r;});
    laufend[schl]={p:P,abbruch:ab,kanal:kanal};return P;
  }
  /* Testantworten in der normalen App: dieselben Wege, Freigaben und Prüfungen, die Antwort kommt aus js/ki/simulation.js auf diesem Gerät.
     Nur in privaten Testständen (js/fassung.js) und nur, wenn kein echter Dienst eingerichtet ist. Es wird nichts gesendet. */
  function testantworten(an){
    if(an===undefined)return simu;if(!an){if(simu){widerrufe();transport=null;simu=false;}lager('orvia_ki_testantworten',null);return Promise.resolve(false);}
    if(!(root.ORVIA_FASSUNG&&root.ORVIA_FASSUNG.test)||(root.ORVIA_CFG&&root.ORVIA_CFG.KI_URL)||typeof document==='undefined')return Promise.resolve(false);
    return new Promise(function(ok){if(O.kiSimulation)return ok(true);var s=document.createElement('script');s.src='js/ki/simulation.js';s.onload=function(){ok(!!O.kiSimulation);};s.onerror=function(){ok(false);};document.head.appendChild(s);}).then(function(da){if(!da)return false;
      transport=function(a,signal){return new Promise(function(ok,nein){var u=setTimeout(function(){ok({antwort:O.kiSimulation(a)});},root.ORVIA_KI_WARTE!=null?root.ORVIA_KI_WARTE:700);signal.addEventListener('abort',function(){clearTimeout(u);nein(fehler('abgebrochen'));});});};simu=true;lager('orvia_ki_testantworten',1);return true;});
  }
  if(typeof document!=='undefined'&&root.addEventListener)root.addEventListener('load',function(){if(lager('orvia_ki_testantworten')===1)testantworten(true);});
  function verwerfe(kanal){folge[kanal]=(folge[kanal]||0)+1;Object.keys(laufend).forEach(function(k){if(laufend[k].kanal===kanal){laufend[k].abbruch.abort();delete laufend[k];}});}
  O.kiDienst={frage:frage,verwerfe:verwerfe,verbunden:verbunden,freigaben:freigaben,erlaube:erlaube,widerrufe:widerrufe,GRENZE:GRENZE,_transport:function(t){transport=t;simu=false;},simuliert:function(){return simu;},testantworten:testantworten,_leeren:function(){merker={};}};
  if(typeof module!=='undefined'&&module.exports)module.exports=O.kiDienst;
})(typeof window!=='undefined'?window:globalThis);
