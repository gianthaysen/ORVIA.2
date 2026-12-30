/* ORVIA · KI · Ziele aus einem Satz
   lies(text, {heute}) → {ziele:[{kategorie,titel,datum,monat,jahr,ort,wert,einheit,operator,messart,horizont,sport,zitat,offen:[...],stuetzt}], vorlieben:[...], fehler}
   Erfindet nichts: kein Datum aus „2028“, keine Zeit beim Wunsch „finishen“, keine Anmeldung. REIN. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};var S=function(){return root.ORVIA.kiSprache;};
  var ART=[['halbtriathlon',/\b70\.3\b|halb-?ironman|mitteldistanz/i,'triathlon','Mitteldistanz','triathlon'],['ironman',/\bironman\b|langdistanz/i,'ironman','Ironman','triathlon'],['triathlon',/triathlon|olympische distanz|sprintdistanz/i,'triathlon','Triathlon','triathlon'],['half_marathon',/halb-?marathon|\bhm\b|21,1 ?km/i,'half_marathon','Halbmarathon','running'],['marathon',/\bmarathon\b|42,2 ?km/i,'marathon','Marathon','running'],['10k',/\b(?:10|zehn) ?(?:km|kilometer|k)\b/i,'10k','10 km','running'],['5k',/\b(?:5|fünf) ?(?:km|kilometer|k)\b/i,'5k','5 km','running'],
    ['ftp',/\bftp\b|schwellenleistung/i,'ftp','FTP','cycling'],['radrennen',/radrennen|radmarathon|gran ?fondo|\bjedermannrennen/i,'custom','Radrennen','cycling'],['schwimm',/schwimm|kraulen/i,'custom','Schwimmen','swimming'],['kraft',/kniebeuge|bankdrücken|kreuzheben|klimmz(?:u|ü)g|liegest(?:u|ü)tz/i,'custom','Kraft','gym'],['regel',/(?:\d|ein|zwei|drei|vier|fünf|sechs)-? ?mal (?:pro|die|in der) woche|regelmäßig/i,'custom','Regelmäßigkeit',null],['gewicht',/abnehmen|\bzunehmen|\b\d{2,3} ?kg wiegen|körperfett/i,null,'Gewicht',null]];
  /* Zahlwörter vor Stunden und Minuten: „eine Stunde und fünfzig Minuten" → „1 stunde 50 minuten". Nur 0 bis 99, sonst bleibt der Text. */
  var EINER=['null','ein','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn','elf','zwölf','dreizehn','vierzehn','fünfzehn','sechzehn','siebzehn','achtzehn','neunzehn'],ZEHNER={zwanzig:20,'dreißig':30,dreissig:30,vierzig:40,'fünfzig':50,sechzig:60,siebzig:70,achtzig:80,neunzig:90},WZ={};
  EINER.forEach(function(w,i){WZ[w]=i;});WZ.zwo=2;WZ.eins=1;['eine','einer','einem','einen'].forEach(function(w){WZ[w]=1;});Object.keys(ZEHNER).forEach(function(z){WZ[z]=ZEHNER[z];for(var i=1;i<10;i++)WZ[EINER[i]+'und'+z]=ZEHNER[z]+i;});
  var WR='(?:'+Object.keys(WZ).sort(function(a,b){return b.length-a.length;}).join('|')+')';
  function woerter(t){
    return t.replace(/\b(?:anderthalb|eineinhalb)\s+stunden?\b/gi,'1 stunde 30 minuten').replace(new RegExp('(^|[\\s,])('+WR+')einhalb\\s+stunden?(?![a-zäöüß])','gi'),function(_,v,w){return v+WZ[w.toLowerCase()]+' stunden 30 minuten';})
      .replace(new RegExp('(^|[\\s,])('+WR+')(?=\\s+(?:stunden?|minuten?|std|min)(?![a-zäöüß]))','gi'),function(_,v,w){return v+WZ[w.toLowerCase()];})
      .replace(new RegExp('(\\d+\\s*(?:stunden?|std\\.?|h))\\s+(?:und\\s+)?('+WR+')(?![a-zäöüß])','gi'),function(_,v,w){return v+' '+WZ[w.toLowerCase()];})
      .replace(/(\d+\s*(?:stunden?|std\.?|h))\s+und\s+(?=\d)/gi,'$1 ').replace(/(\d)\s*stunde\b/gi,'$1 stunden').replace(/(\d)\s*minute\b/gi,'$1 minuten');
  }
  /* 75 Minuten hinter dem Doppelpunkt gibt es nicht. Nachfragen statt umrechnen. */
  function krumm(a,b,c,lang){var L=[],f=function(s){return hms(s).replace(/ (h|min)$/,function(_,e){return e==='h'?' Stunden':' Minuten';});};if(c==null&&lang){L=[[f(b*60)+' (also '+b+' Minuten)',b*60],[f(a*3600+b*60),a*3600+b*60]];}else if(c==null)L=[[f(a*60+b),a*60+b]];return {roh:a+':'+String(b).padStart(2,'0')+(c!=null?':'+String(c).padStart(2,'0'):''),wahl:L};}
  function zeit(t,art){                 /* 1:50 beim Halbmarathon sind Stunden, 48:30 beim 10-km-Lauf Minuten */
    t=woerter(t);var m=/(unter|sub|schneller als|weniger als|höchstens|maximal|in|bis)?\s*(\d{1,2}):(\d\d)(?::(\d\d))?(?:\s*(?:h|std|stunden|min|minuten))?/i.exec(t),s=null,op=null;
    if(m){var a=+m[2],b=+m[3],c=m[4]!=null?+m[4]:null,lang=/half_marathon|marathon|triathlon|ironman|halbtriathlon/.test(art)&&a<(/half/.test(art)?4:18);if(b>59||c>59)return {sek:null,op:/unter|sub|schneller|weniger/i.test(m[1]||'')?'<':'<=',text:m[0].trim(),unklar:krumm(a,b,c,lang)};s=c!=null?a*3600+b*60+c:(/half_marathon|marathon|triathlon|ironman|halbtriathlon/.test(art)&&a<(/half/.test(art)?4:18)?a*3600+b*60:a*60+b);}
    else{m=/(unter|sub|schneller als|weniger als|höchstens|maximal|in|bis)\s*(\d{1,3})\s*(minuten|min|stunden|std|h)(?![a-zäöüß])\.?(?:\s*(\d{1,2})(?:\s*(?:minuten|min)\b|(?=[\s.,!?]|$)(?!\s*(?:km|kilometer|\.\s*[A-ZÄÖÜa-z]))))?/i.exec(t);if(m&&+m[4]>59)return {sek:null,op:'<',text:m[0].trim(),unklar:krumm(+m[2],+m[4],null,true)};if(m)s=/^(st|h)/i.test(m[3])?+m[2]*3600+(m[4]?+m[4]*60:0):+m[2]*60;}
    if(s==null)return null;op=/unter|sub|schneller|weniger/i.test(m[1]||'')?'<':'<=';return {sek:s,op:op,text:m[0].trim()};}
  function datum(t,heute){
    var M=S().MONATE,m=new RegExp('(\\d{1,2})\\. ?('+M.join('|')+')(?:,? (\\d{4}))?','i').exec(t),J=+heute.slice(0,4),f=function(d,mo,j){var x=(j||J)+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0'),p=new Date(x+'T12:00Z');if(isNaN(p)||p.getUTCDate()!==+d)return {fehler:'Dieses Datum gibt es nicht.'};if(!j&&x<heute)x=(J+1)+x.slice(4);return x<heute?{fehler:'Dieses Datum liegt in der Vergangenheit.'}:{datum:x};};
    if(m)return f(m[1],M.indexOf(m[2].toLowerCase())+1,m[3]&&+m[3]);m=/(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/.exec(t);if(m)return f(m[1],m[2],m[3]&&(+m[3]<100?2000+ +m[3]:+m[3]));
    m=new RegExp('\\b(?:im |bis )?('+M.join('|')+')(?: (\\d{4}))?\\b','i').exec(t);if(m){var i=M.indexOf(m[1].toLowerCase())+1,j=m[2]?+m[2]:(J+'-'+String(i).padStart(2,'0')<heute.slice(0,7)?J+1:J);return {monat:i,jahr:j};}
    m=/\b(20\d\d)\b/.exec(t);if(m)return {jahr:+m[1]};if(/nächstes jahr/i.test(t))return {jahr:J+1};return {};}
  function ort(t){var m=/\b(?:in|beim?|von)\s+(?:den |der |dem )?([A-ZÄÖÜ][a-zäöüß]+(?:[- ][A-ZÄÖÜ][a-zäöüß]+)?)(?=[\s,.]|$)/g,x;while((x=m.exec(t)))if(!/^(?:Halbmarathon|Marathon|Ironman|Woche|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Zukunft|Form|Training|Minuten|Stunden|Zehn|Fünf|Triathlon|Schwimmen|Laufen)/.test(x[1]))return x[1].replace(/ (Den|Der|Einen|Halbmarathon|Marathon|Ironman)$/,'');return null;}
  function lies(text,k){
    var roh=String(text||'').trim(),o={ziele:[],vorlieben:[],fehler:null};if(!roh){o.fehler='Erzähl mir in einem Satz, was du erreichen möchtest.';return o;}if(roh.length>900){o.fehler='Bitte in kürzeren Sätzen.';return o;}
    var T=roh.split(/(?<=[^\d\s][.!?])\s+|(?<=\d{4}[.!?])\s+|\n+|;\s*|,?\s+(?:und |außerdem |dazu )(?=(?:langfristig|später|irgendwann|danach|20\d\d)\b)/i),letzte=null;
    T.forEach(function(s){
      if(!s||!s.trim())return;var gw=S().lies(s,{heute:k.heute,woche:S().wocheVon(k.heute),offen:[],zuletzt:[]});
      if(gw.gewohnheiten&&gw.gewohnheiten.length){o.vorlieben=o.vorlieben.concat(gw.gewohnheiten);return;}
      var A=ART.filter(function(a){return a[1].test(s);})[0];
      if(!A){var d0=datum(s,k.heute),z0=letzte&&zeit(s,letzte.art);if(letzte&&(d0.datum||d0.monat||z0)){if(d0.datum)letzte.datum=d0.datum;if(z0&&z0.unklar)letzte.zeitUnklar={roh:z0.unklar.roh,wahl:z0.unklar.wahl,op:z0.op};else if(z0){letzte.zeitUnklar=null;letzte.wert=z0.sek;letzte.operator=z0.op;letzte.einheit='s';letzte.messart='time';}}return;}
      if(!A[2]){o.sensibel=true;return;}
      var d=datum(s,k.heute),rest=s.replace(A[1],' '),z=/ftp|kraft|regel|schwimm|radrennen/.test(A[0])?null:zeit(rest,A[0]),g={art:A[0],kategorie:A[2],name:A[3],sport:A[4],datum:d.datum||null,monat:d.monat||null,jahr:d.jahr||null,ort:ort(s),wert:null,einheit:null,operator:null,messart:null,zitat:s.trim(),offen:[],stuetzt:A[2]!=='custom'};
      if(d.fehler){g.datumFehler=d.fehler;}
      if(z&&z.unklar)g.zeitUnklar={roh:z.unklar.roh,wahl:z.unklar.wahl,op:z.op};else if(z){g.wert=z.sek;g.operator=z.op;g.einheit='s';g.messart='time';}
      if(A[0]==='ftp'){var w=/(\d{2,3})\s*(?:w|watt)/i.exec(s);if(w){g.wert=+w[1];g.einheit='W';g.messart='power';g.operator='>=';}}
      if(A[0]==='kraft'){var kg=/(\d{2,3}(?:[.,]\d)?)\s*(?:kg|kilo)/i.exec(s),wd=/(\d{1,3})\s*(?:klimm|liege|wiederhol)/i.exec(s);g.uebung=A[1].exec(s)[0];g.name=g.uebung.charAt(0).toUpperCase()+g.uebung.slice(1);if(kg){g.wert=+kg[1].replace(',','.');g.einheit='kg';g.operator='>=';}else if(wd){g.wert=+wd[1];g.einheit='Wdh.';g.operator='>=';}}
      if(A[0]==='schwimm'){var mt=/(\d{1,2}(?:[.,]\d)?)\s*(?:km|kilometer)|(\d{3,5})\s*(?:m|meter)\b/i.exec(s.replace(/(\d)\.(\d{3})/g,'$1$2'));if(mt){g.wert=mt[2]?+mt[2]:Math.round(+mt[1].replace(',','.')*1000);g.einheit='m';g.operator='>=';}}
      if(A[0]==='regel'){var n=/(\d|ein|zwei|drei|vier|fünf|sechs)-? ?mal/i.exec(s);g.wert=n?({ein:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6}[n[1].toLowerCase()]||+n[1]):null;g.einheit='× pro Woche';g.operator='>=';g.sport=/schwimm/i.test(s)?'swimming':/rad/i.test(s)?'cycling':/kraft|gym/i.test(s)?'gym':/lauf/i.test(s)?'running':null;g.name=(g.wert||'')+' × pro Woche '+({swimming:'schwimmen',cycling:'Rad fahren',gym:'Krafttraining',running:'laufen'}[g.sport]||'trainieren');}
      g.finish=!g.wert&&/finish|ankommen|schaffen|durchhalten|beenden/i.test(s);
      g.horizont=g.datum?((Date.parse(g.datum)-Date.parse(k.heute))/864e5<=84?'short':(Date.parse(g.datum)-Date.parse(k.heute))/864e5<=270?'mid':'long'):/langfristig|irgendwann|eines tages/i.test(s)||g.jahr>+k.heute.slice(0,4)+1?'long':'open';
      if(!g.datum&&g.horizont!=='long'&&/half_marathon|marathon|10k|5k|triathlon|radrennen/.test(A[0]))g.offen.push('datum');
      g.titel=titel(g);o.ziele.push(g);letzte=g;});
    if(!o.ziele.length&&!o.vorlieben.length)o.fehler=o.sensibel?'Gewichtsziele legst du bitte von Hand an. Dafür gibt es eigene Angaben, die ORVIA hier nicht abfragt.':'Ich habe noch kein Ziel erkannt. Zum Beispiel: Halbmarathon am 11. April in Kopenhagen unter 1:50.';
    return o;
  }
  function hms(s){var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?h+':'+String(m).padStart(2,'0')+(x?':'+String(x).padStart(2,'0'):'')+' h':m+(x?':'+String(x).padStart(2,'0'):'')+' min';}
  function titel(g){var t=g.name+(g.ort?' '+g.ort:'');if(g.einheit==='s')t+=(g.operator==='<'?' unter ':' in ')+hms(g.wert);else if(g.wert&&g.art!=='regel')t+=' '+g.wert.toLocaleString('de-DE')+' '+g.einheit;else if(g.finish)t+=' finishen';if(!g.datum&&g.jahr&&g.horizont==='long')t+=' '+g.jahr;return t;}
  /** Bestehendes Ziel wiedererkennen: gleiche Art und gleicher Termin (±10 Tage) oder beide ohne Termin */
  function treffer(g,L){return (L||[]).filter(function(x){if(!x||x.status!=='active'||(x.category||x.type)!==g.kategorie)return false;if(g.kategorie==='custom')return String(x.title||'').toLowerCase().indexOf(g.name.toLowerCase())>=0;if(g.datum&&x.targetDate)return Math.abs(Date.parse(g.datum)-Date.parse(x.targetDate))<=10*864e5;return !g.datum||!x.targetDate;})[0]||null;}
  function erreicht(sek,ziel,op){return op==='<'?sek<ziel:op==='>='?sek>=ziel:sek<=ziel;}
  root.ORVIA.kiZiel={lies:lies,treffer:treffer,hms:hms,titel:titel,erreicht:erreicht,zeit:zeit};if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiZiel;
})(typeof globalThis!=='undefined'?globalThis:this);
