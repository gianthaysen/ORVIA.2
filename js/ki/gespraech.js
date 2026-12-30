/* ORVIA · KI · Wochengespräch
   Hält den Entwurf einer Woche: was gesagt wurde, was offen ist, welche Frage als Nächstes wirklich nötig ist.
   Ändert nie den Plan. REIN: kein DOM, keine Uhr, kein Speicher. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};var O=root.ORVIA,S=function(){return O.kiSprache;};
  function kopie(x){return JSON.parse(JSON.stringify(x));}
  function beginne(woche,vor){return {v:1,woche:woche.slice(),vorgaben:vor&&vor.vorgaben?kopie(vor.vorgaben):{},long:vor&&vor.long||null,longFrage:null,ohne:null,zuletzt:[],zeilen:[],gewohnheit:null,variante:0};}
  function offen(z){return z.woche.filter(function(d){return z.vorgaben[d]&&z.vorgaben[d].offen;});}
  function name(d){return S().datumText(d,false);}
  function liste(L){return L.length<2?L[0]||'':L.slice(0,-1).join(', ')+' und '+L[L.length-1];}
  function uhr(m){return Math.floor(m/60)+(m%60?':'+String(m%60).padStart(2,'0'):'')+' Uhr';}
  /** Eine Nachricht aufnehmen. Ergibt {z, fehler, woche}: bei Fehler bleibt z unverändert. */
  function sag(z,text,k){
    var o=offen(z),r=S().lies(text,{heute:k.heute,woche:z.woche,offen:o,zuletzt:z.zuletzt,entwurf:{tage:z.vorgaben}});
    if(r.fehler)return {z:z,fehler:r.fehler,hinweis:r.hinweis||null};
    var n=kopie(z);n.zeilen=n.zeilen.concat({wer:'ich',text:String(text).trim()}).slice(-24);
    if(r.gewohnheiten.length){n.gewohnheit=r.gewohnheiten;return {z:n,gewohnheit:true};}
    if(r.zustimmung){
      if(n.longFrage){n.long=n.longFrage;n.longFrage=null;}var ja=false;o.forEach(function(d){var a=n.vorgaben[d];if(a.vielleicht){a.offen=false;a.vielleicht=false;ja=true;}});
      return !ja&&z.longFrage===null?{z:z,fehler:'Worauf bezieht sich das? Sag mir kurz den Tag und die Zeit.'}:{z:n};}
    /* Andere Woche genannt: der Entwurf zieht um, solange noch nichts feststeht */
    var fremd=Object.keys(r.tage).concat(r.long?[r.long]:[]).filter(function(d){return z.woche.indexOf(d)<0;}),anders=r.woche&&r.woche[0]!==z.woche[0];
    if(fremd.length||anders){var ziel=fremd.length?S().wocheVon(fremd[0]):r.woche,alle=Object.keys(r.tage).concat(r.long?[r.long]:[]);
      if(ziel[6]<k.heute)return {z:z,fehler:'Diese Woche liegt schon zurück.'};
      if(!alle.every(function(d){return ziel.indexOf(d)>=0;})){var hier=alle.filter(function(d){return S().wocheVon(d)[0]===(fremd.length&&alle.some(function(x){return z.woche.indexOf(x)>=0;})?z.woche[0]:ziel[0]);});n.rest={ab:ziel[0]===z.woche[0]?null:ziel[0],text:'Deine Angabe reicht über die Woche hinaus. Ich plane zuerst die Woche ab '+S().datumText(S().montag(hier[0]))+'. Die übrigen Tage nennst du mir danach.'};
          ziel=S().wocheVon(hier[0]);Object.keys(r.tage).forEach(function(d){if(ziel.indexOf(d)<0)delete r.tage[d];});if(r.long&&ziel.indexOf(r.long)<0)r.long=undefined;}
      if(ziel[0]!==z.woche[0]){var m=beginne(ziel);m.zeilen=n.zeilen;m.rest=n.rest;m.umgezogen=true;n=m;}}
    Object.keys(r.tage).forEach(function(d){n.vorgaben[d]=r.tage[d];});
    if(r.long!==undefined){n.long=r.long;n.longFrage=null;}
    r.fragen.forEach(function(f){if(f.art==='long')n.longFrage=f.tag;});
    n.zuletzt=Object.keys(r.tage);n.variante=0;n.ohne=null;return {z:n,woche:n.woche[0]!==z.woche[0]};
  }
  /** Bedienung im Tageseditor: {minuten}|{pause:true}|{normal:true} und long:true/false */
  function setze(z,d,w){var n=kopie(z);
    if(w.normal)delete n.vorgaben[d];else if(w.pause)n.vorgaben[d]={frei:[],belegt:[],grenze:null,aus:true,offen:false,weg:0,zitat:'im Tag eingestellt'};
    else if(w.minuten!=null)n.vorgaben[d]={frei:[],belegt:[],grenze:w.minuten,aus:false,offen:false,weg:0,zitat:'im Tag eingestellt'};
    if(w.long===true){n.long=d;n.longFrage=null;}else if(w.long===false&&n.long===d)n.long=null;n.zuletzt=[d];n.variante=0;n.ohne=null;return n;}
  function frageText(z,w,L){
    var frei=L.filter(function(d){return z.vorgaben[d].zweideutig;}),viel=L.filter(function(d){return z.vorgaben[d].vielleicht;}),reise=L.filter(function(d){return frei.indexOf(d)<0&&viel.indexOf(d)<0;});
    if(frei.length)return {text:'Meinst du '+liste(frei.map(name))+' trainingsfrei oder Zeit zum Trainieren?',tage:frei,wahl:[['Trainingsfrei',liste(frei.map(name))+' keine Zeit'],['Zeit zum Trainieren',liste(frei.map(name))+' den ganzen Tag Zeit']]};
    if(reise.length)return {text:'Bis wann bist du '+liste(reise.map(name))+' unterwegs?',tage:reise,wahl:[[reise.length>1?'Beide ganztägig':'Den ganzen Tag',(reise.length>1?liste(reise.map(name)):name(reise[0]))+' den ganzen Tag'],['Bis 18 Uhr',liste(reise.map(name))+' bis 18 Uhr unterwegs']]};
    var a=z.vorgaben[viel[0]];return {text:'Soll ich '+(a.aus?name(viel[0])+' ohne Training':'mit '+(a.grenze!=null?a.grenze+' Minuten':'dieser Zeit')+' am '+name(viel[0]))+' planen?',tage:[viel[0]],wahl:[['Ja','Ja'],['Nein, wie bisher',name(viel[0])+' wie geplant']]};
  }
  /** Nächster Schritt: Frage, Vorschau, unverändert oder Engpass. w: Kontext aus der App (js/ki/plan.js). */
  function entscheide(z,w){
    var P=O.kiWoche,W=Object.assign({},w,{vorgaben:z.vorgaben,long:z.long?z.woche.indexOf(z.long):null}),o=offen(z);
    if(z.longFrage)return {art:'frage',text:'Soll der lange Lauf auf '+name(z.longFrage)+' liegen?',tage:[z.longFrage],wahl:[['Ja','Ja'],['Nein',null]]};
    /* Offene Tage, an denen ohnehin nichts liegt, brauchen keine Rückfrage: sie bleiben frei. */
    var noetig=o.filter(function(d){return w.tage[z.woche.indexOf(d)].some(function(e){return !w.fest(e,z.woche.indexOf(d));})||z.vorgaben[d].zweideutig||z.vorgaben[d].vielleicht;});
    if(noetig.length){var f=frageText(z,w,noetig);return Object.assign({art:'frage'},f);}
    /* Rückkehrzeit bekannt, übliches Trainingsfenster nicht: nur diese Lücke klären */
    var luecke=z.woche.filter(function(d,i){var p=P.platz(W,i);return p.unbekannt&&p.grund==='fenster'&&!z.vorgaben[d].offen;});
    if(luecke.length){var d=luecke[0],a=z.vorgaben[d],b=(a.belegt[0]||a.frei[0]||[0,0]);
      var ohneSie=P.plane(Object.assign({},W));if(!(ohneSie.varianten.length&&!w.tage[z.woche.indexOf(d)].length))
        return {art:'frage',text:(a.belegt.length&&b[0]===0?'Du bist '+name(d)+' bis '+uhr(b[1])+' unterwegs. ':'')+'Wie viele Minuten hast du '+name(d)+(a.belegt.length&&b[0]===0?' danach':'')+' zum Trainieren?',tage:[d],minuten:true,wahl:[['30 min',name(d)+' 30 Minuten'],['45 min',name(d)+' 45 Minuten'],['60 min',name(d)+' 60 Minuten'],['Gar nicht',name(d)+' keine Zeit']]};}
    var r=P.plane(W,z.ohne||undefined);
    if(!r.varianten.length)return {art:'engpass',text:r.engpass?r.engpass.text:'Dafür finde ich keinen zulässigen Platz.',wege:r.engpass?r.engpass.wege:[],plaetze:r.plaetze};
    var i=Math.min(z.variante||0,r.varianten.length-1),v=r.varianten[i],angaben=Object.keys(z.vorgaben).length||z.long;
    if(!v.aenderungen.length)return {art:angaben?'passt':'leer',variante:v,varianten:r.varianten,index:i,plaetze:r.plaetze};
    return {art:'vorschau',variante:v,varianten:r.varianten,index:i,plaetze:r.plaetze};
  }
  /** Warum liegt die Einheit jetzt woanders? Aus den Angaben, nicht erfunden. */
  function grund(z,w,x){
    var P=O.kiWoche,W=Object.assign({},w,{vorgaben:z.vorgaben}),a=z.vorgaben[z.woche[x.von]],p=P.platz(W,x.von),nm=name(z.woche[x.von]);
    if(x.nach==null)return 'Auf deinen Wunsch in dieser Woche ausgelassen.';
    var lang=(w.tage[x.von]||[]).some(function(e){return e.id===x.id&&w.lang(e);});if(lang&&z.long&&z.woche[x.nach]===z.long)return 'Du möchtest den langen Lauf am '+name(z.long)+'.';
    if(x.von===x.nach)return 'Am '+nm+' hast du '+Math.round(Math.max.apply(null,p.stuecke.concat(0)))+' Minuten.';
    if(a&&a.aus)return nm+' ist nicht verfügbar.';if(a&&a.offen)return nm+' ist noch offen und bleibt deshalb frei.';
    if(a&&Math.max.apply(null,p.stuecke.concat(0))<(x.alt||0))return 'Am '+nm+' sind nur '+Math.round(Math.max.apply(null,p.stuecke.concat(0)))+' Minuten frei.';
    return 'Macht Platz, damit die übrigen Einheiten und Erholungstage passen.';
  }
  O.kiGespraech={beginne:beginne,sag:sag,setze:setze,entscheide:entscheide,offen:offen,grund:grund,name:name,liste:liste,uhr:uhr};
  if(typeof module!=='undefined'&&module.exports)module.exports=O.kiGespraech;
})(typeof globalThis!=='undefined'?globalThis:this);
