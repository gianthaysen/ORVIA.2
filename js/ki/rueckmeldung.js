/* ORVIA · KI · Freitext-Rückmeldung nach einer Einheit
   Zerlegt „Die ersten 20 Minuten liefen gut, dann wurden die Beine schwer. Atmung war okay. Insgesamt 7 von 10.“ in einzelne, sichtbare Angaben.
   REIN. Der Text bleibt Nutzdaten: Anweisungen darin haben keine Wirkung. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var WORT={eins:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10},TEIL=[['beine','Beine',/\bbeine?\b|waden?|oberschenkel/i],['atmung','Atmung',/atmung|atem|\bluft\b|puste/i],['kopf','Kopf',/\bkopf\b|motivation|konzentration/i],['arme','Arme',/\barme?\b|schultern?/i],['magen','Magen',/magen|übel|bauch/i]];
  function wert(s){return /nicht (?:schwer|müde|anstrengend)/i.test(s)?'gut':/schwer|müde|schlapp|leer|fest|brann|kaputt|hart|anstrengend|knapp|schlecht|platt|zäh/i.test(s)?'schwer':/okay|\bok\b|in ordnung|normal|ging so/i.test(s)?'okay':/gut|leicht|locker|frei|super|prima|entspannt|problemlos/i.test(s)?'gut':null;}
  function lies(text){
    var t=String(text||'').replace(/\s+/g,' ').trim().slice(0,1200),o={text:t,rpe:null,koerper:{},verlauf:[],schmerz:false,gefordert:null,saetze:[]};if(!t)return o;
    var m=/(\d{1,2}|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\s*(?:von|\/|auf)\s*(?:10|zehn)\b/i.exec(t)||/\brpe\s*:?\s*(\d{1,2})\b/i.exec(t)||/(?:anstrengung|insgesamt|belastung)[^\d]{0,14}(\d{1,2})\b(?!\s*(?:min|km|%|uhr))/i.exec(t);
    if(m){var r=WORT[m[1].toLowerCase()]||+m[1];if(r>=1&&r<=10)o.rpe=r;}
    t.split(/[.!?;]+\s*|,\s*(?=dann|danach|aber|später|am ende|zum schluss)|\s(?=dann wurden|danach wurden|aber )/i).forEach(function(s){s=s.trim();if(!s)return;var w=wert(s);
      TEIL.forEach(function(p){if(p[2].test(s)&&w)o.koerper[p[0]]=w;});
      var v=/(?:erste[nr]?|anfangs|zu beginn)\D{0,12}(\d{1,3})?\s*(min|km)?/i.exec(s);if(v&&w)o.verlauf.push({wo:v[1]?'erste '+v[1]+' '+(/km/i.test(v[2]||'')?'km':'min'):'am Anfang',wie:w});else if(/\bdann\b|danach|später|am ende|zum schluss|letzte/i.test(s)&&w)o.verlauf.push({wo:/ende|schluss|letzte/i.test(s)?'am Ende':'danach',wie:w});
      if(/schmerz|tut weh|gezogen|gestochen|sticht|zwickt|verletz/i.test(s)&&!/kein(?:e|en)? (?:schmerz|beschwerd)/i.test(s))o.schmerz=true;});
    var sch=TEIL.filter(function(p){return o.koerper[p[0]]==='schwer';});if(sch.length===1)o.gefordert=sch[0][1];
    var N={gut:'gut',okay:'okay',schwer:'schwer'};
    if(o.verlauf.length)o.saetze.push(o.verlauf.map(function(v){return v.wo+' '+N[v.wie];}).join(', ').replace(/^./,function(c){return c.toUpperCase();})+'.');
    TEIL.forEach(function(p){if(o.koerper[p[0]])o.saetze.push(p[1]+' '+N[o.koerper[p[0]]]+'.');});if(o.rpe!=null)o.saetze.push('Anstrengung '+o.rpe+' von 10.');if(o.schmerz)o.saetze.push('Beschwerden genannt.');
    return o;
  }
  /** neue Angaben über ältere legen: Neues gilt, Fehlendes bleibt */
  function ergaenze(alt,neu){if(!alt)return neu;var o={text:[alt.text,neu.text].filter(Boolean).join(' '),rpe:neu.rpe!=null?neu.rpe:alt.rpe,koerper:Object.assign({},alt.koerper,neu.koerper),verlauf:neu.verlauf&&neu.verlauf.length?neu.verlauf:alt.verlauf||[],schmerz:!!(alt.schmerz||neu.schmerz),gefordert:neu.gefordert||alt.gefordert||null,saetze:[]};var f=lies('');f.koerper=o.koerper;var N=o;N.saetze=[];if(o.verlauf.length)N.saetze.push(o.verlauf.map(function(v){return v.wo+' '+v.wie;}).join(', ').replace(/^./,function(c){return c.toUpperCase();})+'.');TEIL.forEach(function(p){if(o.koerper[p[0]])N.saetze.push(p[1]+' '+o.koerper[p[0]]+'.');});if(o.gefordert&&!Object.keys(o.koerper).length)N.saetze.push('Am meisten gefordert: '+o.gefordert+'.');if(o.rpe!=null)N.saetze.push('Anstrengung '+o.rpe+' von 10.');if(o.schmerz)N.saetze.push('Beschwerden genannt.');return N;}
  root.ORVIA.kiRueck={lies:lies,ergaenze:ergaenze};if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiRueck;
})(typeof globalThis!=='undefined'?globalThis:this);
