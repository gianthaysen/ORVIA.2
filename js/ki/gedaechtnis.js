/* ORVIA · KI · Gedächtnis
   Merkt sich nur ausdrücklich bestätigte Gewohnheiten, mit Herkunft, Datum und Gültigkeit. Einmalige Termine stehen nie hier.
   Liegt am Profil des Kontos und ist damit nie zwischen Personen geteilt. Jeder Eintrag lässt sich einzeln löschen. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  function P(){return typeof PROFILE!=='undefined'?PROFILE:root.PROFILE;}
  function liste(){var p=P();return (p&&p.kiGedaechtnis&&Array.isArray(p.kiGedaechtnis.eintraege)?p.kiGedaechtnis.eintraege:[]).filter(function(e){return e&&e.id&&e.tag>=0&&e.tag<7;});}
  function schreibe(L){var p=P();if(!p)return false;p.kiGedaechtnis={v:1,eintraege:L.slice(-40)};if(typeof saveProfile==='function')saveProfile();return true;}
  /** e: {art:'fenster'|'sport'|'aus', tag, von, bis, grenze, sport, weich, ab, quelle} */
  function merke(e,jetzt){var id='g'+e.art[0]+e.tag+(e.sport||''),n=Object.assign({},e,{id:id,am:jetzt});return schreibe(liste().filter(function(x){return x.id!==id;}).concat(n))&&n;}
  function vergiss(id){return schreibe(liste().filter(function(x){return x.id!==id;}));}
  function gilt(e,d){return (!e.ab||e.ab<=d)&&(!e.bis_datum||e.bis_datum>=d);}
  /** Bestätigtes Trainingsfenster eines Datums: [[von,bis]] oder null */
  function fenster(d,wt){var L=liste().filter(function(e){return e.tag===wt&&e.art==='fenster'&&gilt(e,d)&&e.bis>e.von;});return L.length?L.map(function(e){return [e.von,e.bis];}):null;}
  function aus(d,wt){return liste().some(function(e){return e.tag===wt&&e.art==='aus'&&gilt(e,d);});}
  function grenze(d,wt){var L=liste().filter(function(e){return e.tag===wt&&e.art==='fenster'&&e.grenze>0&&gilt(e,d);});return L.length?L[0].grenze:null;}
  var TG=['Montags','Dienstags','Mittwochs','Donnerstags','Freitags','Samstags','Sonntags'];
  function text(e){var z=function(m){return Math.floor(m/60)+(m%60?':'+String(m%60).padStart(2,'0'):'');},T=TG[e.tag];
    return e.art==='aus'?T+' kein Training':e.art==='sport'?T+(e.weich?' meistens ':' ')+({Schwimmen:'Schwimmen',Rad:'Radfahren',Gym:'Krafttraining',Laufen:'Laufen'}[e.sport]||e.sport):T+(e.bis>e.von?' Zeit von '+z(e.von)+' bis '+z(e.bis)+' Uhr':'')+(e.grenze?(e.bis>e.von?', ':' ')+'höchstens '+e.grenze+' Minuten':'');}
  /** Aus einer erkannten Gewohnheit speicherbare Einträge machen */
  function ausSatz(g){var o=[];if(g.aus)o.push({art:'aus',tag:g.tag,ab:g.ab||null,quelle:g.zitat});else{if(g.sport)o.push({art:'sport',tag:g.tag,sport:g.sport,weich:!!g.weich,ab:g.ab||null,quelle:g.zitat});var f=g.frei[0];if(f||g.grenze)o.push({art:'fenster',tag:g.tag,von:f?f[0]:0,bis:f?f[1]:0,grenze:g.grenze||null,ab:g.ab||null,quelle:g.zitat});}return o;}
  root.ORVIA.kiGedaechtnis={liste:liste,merke:merke,vergiss:vergiss,fenster:fenster,aus:aus,grenze:grenze,text:text,ausSatz:ausSatz,leeren:function(){return schreibe([]);}};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiGedaechtnis;
})(typeof globalThis!=='undefined'?globalThis:this);
