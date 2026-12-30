/* ORVIA · KI · Woche einplanen
   Setzt vorhandene Einheiten in die verfügbare Zeit. Entscheidet nur über Lage und Kürzung, nie über neue Belastung.
   Belastungsregeln, Mindestumfänge und Umrechnung in Minuten kommen von der App (week-wishes, time-fit, training-tools).
   plane(w) → {varianten:[{tage,kosten,kuerzung,aenderungen,minuten,vorher}], engpass:{text,wege:[...]}}
     w: {woche:[7 Daten], tage:[7][Einheit], minuten(e), kuerzen(e,min), mindest(e), regeln(tage)→{…}, long:Tagindex|null,
         vorgaben:{datum:Angabe}, fenster:[7]([[a,b]]|null), grenze:[7](Minuten|null), aus:[7], hoechst:[7], fest(e,i), davor:[tag], danach:[tag], hart(e), lang(e)}
   REIN: kein DOM, keine Uhr, kein Speicher. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var SCHWER={off:5000,cap:4000,same:3000,two:3000,gap:2000,legs:1500,chain:1500};
  function schnitt(frei,belegt){var o=frei.map(function(x){return x.slice();});belegt.forEach(function(b){var n=[];o.forEach(function(x){if(b[1]<=x[0]||b[0]>=x[1]){n.push(x);return;}if(b[0]>x[0])n.push([x[0],b[0]]);if(b[1]<x[1])n.push([b[1],x[1]]);});o=n;});return o.filter(function(x){return x[1]-x[0]>=10;}).sort(function(a,b){return a[0]-b[0];});}
  /** Zusammenhängende freie Zeit eines Tages. {stuecke:[Minuten], uhr:[[a,b]]|null, unbekannt:bool, grund} */
  function platz(w,i){
    var a=w.vorgaben[w.woche[i]],f=w.fenster[i],g=w.grenze[i],weg=(a&&a.weg)||0;
    if(a&&!a.normal){
      if(a.aus)return {stuecke:[],uhr:null,grund:'gesperrt'};
      if(a.frei.length){var fr=a.frei.map(function(x){var y=x.slice();if(f){if(y[0]===0)y[0]=Math.min(f[0][0],y[1]);if(y[1]===1440)y[1]=Math.max(f[f.length-1][1],y[0]);}return y;}),offenesEnde=!f&&fr.some(function(x){return x[0]===0||x[1]===1440;}),u=schnitt(fr,a.belegt);if(offenesEnde&&a.grenze==null)return {stuecke:g?[g]:[],uhr:null,unbekannt:!g,grund:'fenster'};
        var L=u.map(function(x){return Math.max(0,x[1]-x[0]-weg);});if(offenesEnde)return {stuecke:[Math.max(0,a.grenze-weg)],uhr:null};if(a.grenze!=null)L=L.map(function(x){return Math.min(x,Math.max(0,a.grenze-weg));});return {stuecke:L,uhr:u};}
      if(a.belegt.length){if(!f)return a.grenze!=null?{stuecke:[Math.max(0,a.grenze-weg)],uhr:null}:{stuecke:[],uhr:null,unbekannt:true,grund:'fenster'};var v=schnitt(f,a.belegt),M=v.map(function(x){return Math.max(0,x[1]-x[0]-weg);});if(a.grenze!=null)M=M.map(function(x){return Math.min(x,Math.max(0,a.grenze-weg));});if(g)M=M.map(function(x){return Math.min(x,g);});return {stuecke:M,uhr:v,grund:v.length?null:'belegt'};}
      if(a.grenze!=null)return {stuecke:[Math.max(0,a.grenze-weg)],uhr:null};
      if(a.offen)return {stuecke:[],uhr:null,unbekannt:true,grund:'offen'};
    }
    if(w.aus[i])return {stuecke:[],uhr:null,grund:'frei'};
    if(f)return {stuecke:f.map(function(x){var n=x[1]-x[0]-weg;return g?Math.min(n,g):n;}),uhr:f};
    return {stuecke:[g?Math.max(0,g-weg):Infinity],uhr:null};
  }
  function passt(st,L){                 /* Einheiten ohne Überschneidung in die Stücke legen */
    if(!L.length)return true;var s=st.slice().sort(function(a,b){return b-a;}),d=L.slice().sort(function(a,b){return b-a;});
    return d.every(function(x){for(var i=0;i<s.length;i++)if(s[i]>=x-.5){s[i]-=x;return true;}return false;});
  }
  function wert(v){return Object.keys(SCHWER).reduce(function(s,k){return s+(v[k]>0?SCHWER[k]*v[k]:0);},0);}
  function nachbarn(w,T){              /* harte Tage über die Wochengrenze hinweg */
    var h=function(d){return (d||[]).some(function(e){return e.t==='Laufen'&&(w.hart(e)||w.lang(e));});},n=0;if(w.davor&&h(w.davor)&&h(T[0]))n++;if(w.danach&&h(w.danach)&&h(T[6]))n++;return n;}
  function plane(w,ohne){
    var P=w.woche.map(function(_,i){return platz(w,i);}),E=[];
    w.tage.forEach(function(d,i){d.forEach(function(e,j){if(ohne&&ohne===e.id)return;E.push({e:e,von:i,j:j,m:w.minuten(e),fest:!!w.fest(e,i),lang:w.lang(e),hart:w.hart(e)});});});
    var lang=E.filter(function(x){return x.lang;}),longZiel=w.long;
    if(longZiel!=null&&lang.length!==1)return {varianten:[],plaetze:P,engpass:{art:'long',text:lang.length?'In dieser Woche stehen mehrere lange Läufe. Welcher ist gemeint?':'In dieser Woche steht kein langer Lauf im Plan. Ich lege keinen zusätzlich an.',wege:[]}};
    var v0=w.regeln(w.tage),w0=wert(v0)+1e3*nachbarn(w,w.tage),grenze=[0,12,25,38,52,70,92,120,160],best={},knoten=0;
    E.sort(function(a,b){return (b.fest-a.fest)||((b.lang?1:0)-(a.lang?1:0))||((b.m||0)-(a.m||0));});
    var T=[[],[],[],[],[],[],[]],D=[[],[],[],[],[],[],[]];
    function lege(n,k,cut,max){
      if(knoten++>400000)return;
      if(n===E.length){
        var tage=T.map(function(d){return d.slice().sort(function(a,b){return a.von-b.von||a.j-b.j;}).map(function(x){return x.jetzt;});}),v=w.regeln(tage),nw=wert(v)+1e3*nachbarn(w,tage);
        if(nw>w0)return;var kos=k-Math.min(20,(w0-nw)/500)+T.reduce(function(s,d){return s+(d.length>1?6:0);},0),key=Math.round(cut);if(best[key]&&best[key].kosten<=kos)return;best[key]={tage:tage,kosten:kos,kuerzung:key};return;}
      var x=E[n],m=x.m||0,min=w.mindest(x.e);
      for(var r=0;r<7;r++){
        var i=(x.von+[0,1,-1,2,-2,3,-3][r]+7)%7,st=P[i].stuecke;
        if(x.fest&&i!==x.von)continue;if(x.lang&&longZiel!=null&&i!==longZiel)continue;
        if(!x.fest){if(!st.length||T[i].length>=w.hoechst[i])continue;if(T[i].some(function(y){return y.e.t===x.e.t;})&&i!==x.von)continue;}
        var kk=k+(i===x.von?0:10+Math.abs(i-x.von));if(x.lang&&longZiel!=null&&i===longZiel)kk=k;if(kk>max)continue;
        var ganz=x.fest||passt(st,D[i].concat(m));
        if(ganz){T[i].push(Object.assign({},x,{jetzt:x.e}));D[i].push(m);lege(n+1,kk,cut,max);T[i].pop();D[i].pop();}
        /* Kürzen nur, wenn die Einheit das verträgt und das Zeitlimit ausdrücklich genannt ist */
        else if(!x.lang&&!x.hart&&m>0&&min<m){var frei=Math.floor(Math.max.apply(null,st.concat(0))-(D[i].length&&st.length===1?D[i].reduce(function(a,b){return a+b;},0):0));if(frei>=min&&frei<m&&passt(st,D[i].concat(frei))){var neu=w.kuerzen(x.e,frei),nm=w.minuten(neu)||frei;T[i].push(Object.assign({},x,{jetzt:neu}));D[i].push(nm);lege(n+1,kk,cut+m-nm,max);T[i].pop();D[i].pop();}}
      }
    }
    for(var gi=0;gi<grenze.length;gi++){best={};knoten=0;lege(0,0,0,grenze[gi]);if(best[0]||(Object.keys(best).length&&gi>=grenze.length-3))break;}
    var L=Object.keys(best).map(function(k){return best[k];});
    if(L.length){var voll=L.sort(function(a,b){return a.kuerzung-b.kuerzung||a.kosten-b.kosten;})[0],alt=L.filter(function(x){return x!==voll&&x.kosten<voll.kosten-8;}).sort(function(a,b){return a.kosten-b.kosten||a.kuerzung-b.kuerzung;})[0];
      return {varianten:[voll].concat(alt?[alt]:[]).map(function(x){return fertig(w,x);}),plaetze:P,engpass:null};}
    return {varianten:[],plaetze:P,engpass:ohne?null:engpass(w,P,E,longZiel)};
  }
  function summe(w,T){return T.reduce(function(s,d){return s+d.reduce(function(a,e){return a+(w.minuten(e)||0);},0);},0);}
  function fertig(w,x){
    var wo={};w.tage.forEach(function(d,i){d.forEach(function(e){wo[e.id]={i:i,e:e,m:w.minuten(e)};});});var A=[],da={};
    x.tage.forEach(function(d,i){d.forEach(function(e){da[e.id]=1;var v=wo[e.id],m=w.minuten(e);if(!v)return;if(v.i!==i||(v.m!=null&&m!=null&&Math.abs(v.m-m)>=1))A.push({id:e.id,titel:e.l,sport:e.t,von:v.i,nach:i,alt:v.m,neu:m});});});
    Object.keys(wo).forEach(function(id){if(!da[id])A.push({id:id,titel:wo[id].e.l,sport:wo[id].e.t,von:wo[id].i,nach:null,alt:wo[id].m,neu:0});});
    var rv=w.regeln(w.tage),rn=w.regeln(x.tage);
    return {tage:x.tage,kosten:x.kosten,kuerzung:x.kuerzung,aenderungen:A.sort(function(a,b){return (a.nach==null?9:a.nach)-(b.nach==null?9:b.nach);}),minuten:Math.round(summe(w,x.tage)),vorher:Math.round(summe(w,w.tage)),ruhetage:x.tage.filter(function(d){return !d.length;}).length,ruhetageVorher:w.tage.filter(function(d){return !d.length;}).length,regeln:{vorher:rv,nachher:rn}};
  }
  function T_(i){return ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][i];}
  function engpass(w,P,E,lz){
    var wege=[],text='Für alle Einheiten gibt es in dieser Woche keinen zulässigen Platz.',lang=E.filter(function(x){return x.lang;})[0];
    if(lz!=null&&lang){var max=Math.max.apply(null,P[lz].stuecke.concat(0));if(max<(lang.m||0)-.5){text='Der lange Lauf dauert '+Math.round(lang.m)+' Minuten. Am '+T_(lz)+' sind '+(max===0?'keine':Math.round(max))+' Minuten frei. Es fehlen '+Math.ceil(lang.m-max)+' Minuten.';
        P.forEach(function(p,i){if(i!==lz&&Math.max.apply(null,p.stuecke.concat(0))>=lang.m){var r=plane(Object.assign({},w,{long:i}),'-');if(r.varianten.length)wege.push({art:'long',tag:i,text:'Langen Lauf auf '+T_(i)+' legen'});}});wege=wege.slice(0,2);wege.push({art:'zeit',tag:lz,minuten:Math.ceil(lang.m),text:'Am '+T_(lz)+' '+Math.ceil(lang.m)+' Minuten freihalten'});return {art:'long',text:text,wege:wege};}}
    var frei=E.filter(function(x){return !x.fest&&!x.lang&&!x.hart;}).sort(function(a,b){return (a.m||0)-(b.m||0);}).concat(E.filter(function(x){return !x.fest&&x.hart&&!x.lang;}));
    for(var i=0;i<frei.length&&wege.length<2;i++){var r=plane(w,frei[i].e.id);if(r.varianten.length)wege.push({art:'ohne',id:frei[i].e.id,text:'Ohne „'+frei[i].e.l+'“ ('+Math.round(frei[i].m||0)+' min) passt die Woche'});}
    if(wege.length)text='Die Zeit reicht nicht für alle Einheiten. Gestrichen wird nur, was du auswählst.';
    else{var am=E.filter(function(x){return !x.fest;}).sort(function(a,b){return (b.m||0)-(a.m||0);})[0];if(am)wege.push({art:'mehr',text:'Einen weiteren Tag mit mindestens '+Math.ceil(am.m||30)+' Minuten nennen'});}
    return {art:'platz',text:text,wege:wege};
  }
  /** Welche offenen Tage brauchen wirklich eine Antwort? Geht der Plan auch ohne den Tag auf und bliebe er ohnehin frei, erübrigt sich die Frage. */
  function noetig(w,offen){return offen.filter(function(d){var i=w.woche.indexOf(d);return i>=0&&(w.tage[i]||[]).length>0||i<0;});}
  root.ORVIA.kiWoche=Object.assign(root.ORVIA.kiWoche||{},{plane:plane,platz:platz,noetig:noetig,summe:summe,TAG:T_});
  if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiWoche;
})(typeof globalThis!=='undefined'?globalThis:this);
