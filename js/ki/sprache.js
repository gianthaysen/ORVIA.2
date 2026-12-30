/* ORVIA · KI · Sprache der Wochenplanung
   Liest deutsche Sätze zu Terminen, Reisen und Trainingszeit und macht daraus geprüfte Angaben je Kalendertag.
   Regelbasiert und auf dem Gerät. Was nicht eindeutig ist, wird zur Rückfrage, nie zu einer Annahme.
   lies(text, k) → {tage:{datum:Angabe}, fragen:[...], long, gewohnheiten:[...], fehler, verstanden:[...]}
     k: {heute, woche:[7 Daten], offen:[Daten], zuletzt:[Daten], entwurf:{tage,long}}
   Angabe: {frei:[[von,bis]], belegt:[[von,bis]], grenze:Minuten|null, aus:bool, offen:bool, weg:Minuten, zitat}
   Zeiten in Minuten seit Mitternacht. REIN: kein DOM, keine Uhr, kein Speicher. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var TAGE=['montag','dienstag','mittwoch','donnerstag','freitag','samstag','sonntag'],KURZ={mo:0,di:1,mi:2,do:3,fr:4,sa:5,so:6,sonnabend:5};
  var MONATE=['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'];
  var EINER={null:0,ein:1,eins:1,eine:1,einer:1,einen:1,zwei:2,drei:3,vier:4,fünf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,zwölf:12,dreizehn:13,vierzehn:14,fünfzehn:15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19},ZEHNER={zwanzig:20,dreißig:30,dreissig:30,vierzig:40,fünfzig:50,sechzig:60,siebzig:70,achtzig:80,neunzig:90};
  var W=Object.assign({},EINER);delete W.ein;delete W.eine;delete W.einer;delete W.einen;Object.keys(ZEHNER).forEach(function(z){W[z]=ZEHNER[z];Object.keys(EINER).forEach(function(e){if(EINER[e]>0&&EINER[e]<10&&e!=='eins'&&!/^eine/.test(e)&&e!=='einen'&&e!=='einer')W[e+'und'+z]=ZEHNER[z]+EINER[e];});});W.hundertzwanzig=120;W.einhundertzwanzig=120;W.hundert=100;
  var U='a-zäöüß',ZW=new RegExp('(^|[^'+U+'])('+Object.keys(W).sort(function(a,b){return b.length-a.length;}).join('|')+')(?=[^'+U+']|$)','gi');
  function plus(d,n){return new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10);}
  function wtag(d){return (new Date(d+'T12:00Z').getUTCDay()+6)%7;}
  function montag(d){return plus(d,-wtag(d));}
  function wocheVon(d){var m=montag(d);return [0,1,2,3,4,5,6].map(function(i){return plus(m,i);});}
  function datumText(d,lang){var t=TAGE[wtag(d)];return t.charAt(0).toUpperCase()+t.slice(1)+(lang===false?'':', '+(+d.slice(8))+'. '+MONATE[+d.slice(5,7)-1].replace(/^./,function(c){return c.toUpperCase();}));}
  /* ---- Schreibweisen vereinheitlichen */
  function glatt(t){
    t=' '+String(t||'').replace(/[„“”"»«]/g,'').replace(/\s+/g,' ').trim()+' ';
    t=t.replace(/\b(Mo|Di|Mi|Do|Fr|Sa|So)\b\.?(?=[\s,:–-]|$)/g,function(m){return TAGE[KURZ[m.replace('.','').toLowerCase()]];}).replace(/\bsonnabend/gi,'samstag');
    t=t.replace(/\bund ne halbe stunde/gi,' 30 Minuten').replace(/\bviertel vor (\S+)/gi,function(_,h){return 'dreiviertel '+h;});
    for(var i=0;i<2;i++)t=t.replace(ZW,function(_,v,w){return v+W[w.toLowerCase()];});
    return t.replace(/\bhalb (\d{1,2})\b/gi,function(_,h){return ((+h+23)%24)+':30 Uhr';}).replace(/\bdreiviertel (\d{1,2})\b(?!\s*stunde)/gi,function(_,h){return ((+h+23)%24)+':45 Uhr';}).replace(/\bviertel nach (\d{1,2})\b/gi,'$1:15 Uhr')
      .replace(/\bca\.\s*/gi,'').replace(/\b(\d{1,2})\.(\d\d)\s*Uhr/gi,'$1:$2 Uhr').replace(/\b(\d{1,2}) ?uhr ?(\d{1,2})\b(?!\s*(?:min|uhr|:|\.))/gi,function(_,h,m){return h+':'+m.padStart(2,'0')+' Uhr';})
      .replace(/\b(?:eineinhalb|anderthalb|1,5) ?(?:stunden?|std\.?|h)\b/gi,'90 Minuten').replace(/\b2,5 ?(?:stunden|std\.?|h)\b/gi,'150 Minuten').replace(/\b(?:ein(?:e[rn]?)? )?halbe[nr]? ?stunde\b/gi,'30 Minuten').replace(/\b(?:ein(?:e[rn]?)? )?dreiviertel ?stunde\b/gi,'45 Minuten').replace(/\b(?:ein(?:e[rn]?)? )?viertel ?stunde\b/gi,'15 Minuten')
      .replace(/\b(\d{1,2}|eine[r]?) ?(?:stunden?|std\.?|h)\b(?: und)? ?(\d{1,2}) ?(?:minuten|min)\b/gi,function(_,h,m){return ((/^e/i.test(h)?1:+h)*60+ +m)+' Minuten';})
      .replace(/\b(\d{1,2}|einer?) ?(?:stunden?|std\.?|h)\b/gi,function(_,h){return (/^e/i.test(h)?60:+h*60)+' Minuten';})
      .replace(/\b(\d{1,3}) ?(?:min\.?|minuten?|')(?=[^a-zäöüß]|$)/gi,'$1 Minuten').replace(/\bmittags\b/gi,'mittags').replace(/\bmitternacht\b/gi,'24:00 Uhr').trim();
  }
  /* ---- Bezugswoche und Kalendertage */
  function woche(t,k){
    if(/übernächste[rn]? woche|in zwei wochen|in 2 wochen/i.test(t))return wocheVon(plus(k.heute,14));
    if(/\b(?:nächste[rn]?|kommende[rn]?|folge)[ -]?woche/i.test(t))return wocheVon(plus(k.heute,7));
    if(/\b(?:diese[rn]?|laufende[rn]?|aktuelle[rn]?) woche/i.test(t)&&!/nur diese woche/i.test(t))return wocheVon(k.heute);
    return null;
  }
  function kalender(t,k,woch){          /* Tagesnamen und Daten → Platzhalter ⟦datum⟧ */
    var jahr=+k.heute.slice(0,4),feh=null;
    var fest=function(d,m,j){var x=(j||jahr)+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');if(!j&&x<plus(k.heute,-60))x=(jahr+1)+x.slice(4);var p=new Date(x+'T12:00Z');if(isNaN(p)||p.getUTCDate()!==+d){feh='Dieses Datum gibt es nicht. Welcher Tag ist gemeint?';return '';}return '⟦'+x+'⟧';};
    t=t.replace(new RegExp('(?:\\b(?:'+TAGE.join('|')+'),?(?: (?:den|dem))? )?\\b(\\d{1,2})\\. ?('+MONATE.join('|')+')(?: (\\d{4}))?','gi'),function(_,d,m,j){return fest(d,MONATE.indexOf(m.toLowerCase())+1,j&&+j);});
    t=t.replace(new RegExp('(?:\\b(?:'+TAGE.join('|')+'),?(?: (?:den|dem))? )?\\b(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d\\d(?!\\d|:))?','gi'),function(_,d,m,j){return +m>=1&&+m<=12?fest(d,m,j?(+j<100?2000+ +j:+j):0):_;});
    t=t.replace(/\b(bis (?:zum|einschließlich)|am|vom|ab dem) (\d{1,2})\.(?=[\s,]|$)/gi,function(_,w,d){var b=woch[0],x=b.slice(0,8)+String(d).padStart(2,'0');if(x<b)x=plus(b.slice(0,8)+'28',5).slice(0,8)+String(d).padStart(2,'0');var p=new Date(x+'T12:00Z');if(isNaN(p)||p.getUTCDate()!==+d){feh='Dieses Datum gibt es nicht. Welcher Tag ist gemeint?';return _;}return w+' ⟦'+x+'⟧';});
    t=t.replace(/übermorgen\b/gi,'⟦'+plus(k.heute,2)+'⟧').replace(/\bheute(?: abend| morgen| früh)?\b/gi,function(m){return '⟦'+k.heute+'⟧'+(/abend/i.test(m)?' abends':/morgen|früh/i.test(m)?' morgens':'');}).replace(/(^|[\s,])morgen(?= (?:früh|abend|nachmittag|vormittag|habe|bin|kann|geht|nur|keine|gar|doch|ab|bis|um|von|frei|möchte|will|muss|\d)|[\s,.!?]*$)/gi,function(m,v){return v+'⟦'+plus(k.heute,1)+'⟧';});
    var naechster=/\b(?:diesen|dieser|dieses|kommenden|nächsten) (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/gi;
    t=t.replace(naechster,function(m,d){var i=TAGE.indexOf(d.toLowerCase()),x=plus(montag(k.heute),i);if(/^nächsten/i.test(m))return '⟦'+(x<=k.heute?plus(x,7):x)+'⟧';if(x<k.heute)x=plus(x,7);return '⟦'+x+'⟧';});
    t=t.replace(/\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b(?!s)/gi,function(m){return '⟦'+woch[TAGE.indexOf(m.toLowerCase())]+'⟧';}).replace(/\b(?:am |das |dieses |übers? )?wochenende\b/gi,'⟦'+woch[5]+'⟧ und ⟦'+woch[6]+'⟧');
    t=t.replace(/\b(?:die ganze|ganze|komplette) woche\b(?! nicht)/gi,'⟦'+woch[0]+'⟧ bis ⟦'+woch[6]+'⟧').replace(/\bunter der woche\b/gi,'⟦'+woch[0]+'⟧ bis ⟦'+woch[4]+'⟧');
    return {t:t,fehler:feh};
  }
  var DT='⟦(\\d{4}-\\d\\d-\\d\\d)⟧';
  function gruppen(t){                  /* „Di und Mi“, „Di bis Do“ → eine Gruppe */
    var m,re=new RegExp(DT,'g'),L=[],G=[];while((m=re.exec(t)))L.push({d:m[1],a:m.index,e:m.index+m[0].length});
    L.forEach(function(x){var g=G[G.length-1],b=g&&t.slice(g.e,x.a).trim().toLowerCase();
      if(g&&/^(und|,|sowie|&|\/|und am|, am|oder)$/.test(b)){if(b==='oder')g.oder=true;g.tage.push(x.d);g.e=x.e;}
      else if(g&&/^(bis|bis zum|bis einschließlich|–|-|bis inklusive)$/.test(b)&&x.d>g.tage[g.tage.length-1]){for(var d=plus(g.tage[g.tage.length-1],1);d<=x.d;d=plus(d,1))g.tage.push(d);g.e=x.e;}
      else G.push({tage:[x.d],a:x.a,e:x.e});});
    return G;
  }
  var WEG=/unterwegs|beruflich|dienstreise|auf reisen|geschäftsreise|verreis|auf montage|fortbildung|\btermin|geschäftlich|auswärts|außer haus|arbeite|im büro|spätschicht|frühschicht|nachtschicht|\bdienst\b|meeting|messe|besuch|\bweg\b|verplant|beschäftigt|blockiert|ausgebucht/i;
  var AUS=/(?:gar|überhaupt) nicht|\bkeine?r?n? (?:zeit|training|einheit|sport|möglichkeit)|geht (?:gar )?nichts?\b|geht nicht|kann ich nicht|kann nicht|schaffe ich (?:nicht|nichts)|nicht (?:möglich|trainieren|verfügbar)|trainingsfrei|ruhetag|pause\b|pausier|fällt (?:das training )?aus|ausfallen|auslassen|\bkomplett\b|den ganzen tag|ganzen tag|ganztägig|ganztags|\bgesperrt\b|\bnichts\b|frei ?halten|frei ?lassen/i;
  var LANG=/\blong ?-?run\b|\blange[nrs]? (?:lauf|dauerlauf)|\blanger lauf|\blanglauf(?!ski)/i,VIEL=/vielleicht|eventuell|\bevtl|vermutlich|unsicher|wahrscheinlich|möglicherweise|\bmal sehen\b|weiß (?:ich )?(?:noch )?nicht/i;
  var KORR=/^.*(?:ach nein|ach ne|nein,?|nee,?|quatsch,?|korrektur:?|moment,?|ich meine|besser gesagt|stimmt nicht,?|sondern)\s*/i;
  function uhr(h,m){return +h*60+ +(m||0);}
  var Z='(\\d{1,2})(?::(\\d\\d))?(?: ?Uhr)?(?! ?(?:Minuten|%|km|x|mal|einheit))';
  /** Zeitangaben eines Teilsatzes. weg: der Tag ist als Reise oder Termin gemeint. */
  function zeiten(s,weg){
    var frei=[],belegt=[],m,rest=s,feh=null,Zeit=/zeit|verfügbar|zu ?hause|daheim|trainier|möglich|könnte ich|kann ich|geht(?: es)?\b|frei\b|laufen|schwimmen|radfahren/i;
    var istFrei=function(t){return Zeit.test(t)&&!/keine zeit|nicht/i.test(t);};
    var re=new RegExp('(?:von |zwischen |ab )?'+Z+'(?: ?(?:bis|und|–|-) ?)'+Z,'gi');
    rest=s.replace(re,function(g,a,b,c,d,pos){if(!/uhr|:|von|zwischen|bis|–|-/i.test(g))return g;var x=uhr(a,b),y=uhr(c,d);if(+a>24||+c>24||+(b||0)>59||+(d||0)>59){feh='Diese Uhrzeit gibt es nicht. Wann genau?';return ' ';}if(y<=x){feh='Wann beginnt und wann endet das Zeitfenster?';return ' ';}
      var um=s.slice(Math.max(0,pos-40),pos+g.length+40);((weg&&!istFrei(um))||(WEG.test(um)&&!istFrei(um))||/keine zeit/i.test(um)?belegt:frei).push([x,y]);return ' ';});
    re=new RegExp('\\b(bis|vor|ab|nach|seit|gegen|um) (?:etwa |circa |ungefähr |spätestens |frühestens )?'+Z+'( zurück| wieder| zu ?hause| daheim)?','gi');
    rest=rest.replace(re,function(g,w,a,b,z,pos){if(!/uhr|:/i.test(g)&&+a>24)return g;if(+a>24||+(b||0)>59){feh='Diese Uhrzeit gibt es nicht. Wann genau?';return ' ';}
      var x=uhr(a,b),um=rest.slice(Math.max(0,pos-34),pos+g.length+34),da=z||/zurück|wieder da|zu ?hause|daheim/i.test(um);w=w.toLowerCase();
      if(/bis|vor/.test(w)){if((weg||WEG.test(um)||/keine zeit/i.test(um))&&!istFrei(um))belegt.push([0,x]);else frei.push([0,x]);}
      else if(da||/ab|nach|seit/.test(w)&&(istFrei(um)||!(WEG.test(um)||weg))||(/um|gegen/.test(w)&&da))frei.push([x,1440]);
      else if(/ab|nach|seit/.test(w))belegt.push([x,1440]);else frei.push([x,1440]);return ' ';});
    if(!frei.length&&!belegt.length&&(m=/^\D{0,12}(\d{1,2}):(\d\d)(?: Uhr)?\D*$|^\D{0,12}(\d{1,2}) Uhr\D*$/i.exec(rest.trim()))&&weg){belegt.push([0,uhr(m[1]||m[3],m[2])]);rest='';}
    if(weg||WEG.test(s)){[[/\bvormittags?\b/i,[0,720]],[/\bnachmittags?\b/i,[720,1080]],[/\babends?\b/i,[1080,1440]],[/\bmorgens\b|\bfrüh\b/i,[0,600]]].forEach(function(p){if(p[0].test(rest)&&!istFrei(rest)){belegt.push(p[1]);rest=rest.replace(p[0],' ');}});}
    else [[/\bvormittags?\b/i,[480,720]],[/\bnachmittags?\b/i,[720,1080]],[/\babends?\b/i,[1080,1320]],[/\bmorgens\b|\bfrüh\b/i,[300,540]]].forEach(function(p){if(p[0].test(rest)){(/keine zeit|nicht|gesperrt/i.test(rest)?belegt:frei).push(p[1]);rest=rest.replace(p[0],' ');}});
    return {frei:frei,belegt:belegt,rest:rest,fehler:feh};
  }
  function leer(z){return {frei:[],belegt:[],grenze:null,aus:false,offen:false,weg:0,zitat:z||''};}
  function saetze(t){                   /* Trennen, wo ein neuer Tag mit eigener Aussage beginnt */
    var roh=t.split(/(?<!\d)[.;!?\n]+(?=\s|$)|(?<=\D)\.(?=\s|$)/).map(function(x){return x.trim();}).filter(Boolean),o=[];
    roh.forEach(function(s){var G=gruppen(s);if(G.length<2){o.push(s);return;}var a=0;
      for(var i=1;i<G.length;i++){var zw=s.slice(G[i-1].e,G[i].a),vor=s.slice(a,G[i-1].a),p=-1,re=/,\s*(?:aber |und |dann |dafür )?|\s(?:und|aber|sowie|dann|dafür|jedoch)\s/gi,m;
        var inhalt=/\S{3,}/.test(zw.replace(/\b(und|am|aber|sowie|dann|dafür|bis|zum|von)\b|[,\s]/gi,''));while((m=re.exec(zw)))p=m.index;
        var cut=inhalt||/\S{3,}/.test(vor.replace(/\b(und|am|aber|sowie|dann|dafür|von|ab|bin|ich)\b|[,\s]/gi,''))?(p>=0?G[i-1].e+p:G[i].a):-1;
        if(/\bvon\b[^⟧]*$/i.test(s.slice(a,G[i-1].a))&&/^[^,]*\bbis(?: zum)?\s*$/i.test(zw))cut=-1;
        if(cut>a){o.push(s.slice(a,cut).replace(/^[\s,]+|[\s,]+$/g,''));a=cut;}}
      o.push(s.slice(a).replace(/^[\s,]*(?:und |aber |dann |sowie |dafür )?/i,'').trim());});
    return o.filter(Boolean);
  }
  function lies(text,k){
    var aus={tage:{},fragen:[],long:undefined,gewohnheiten:[],fehler:null,verstanden:[],woche:null},roh=String(text||'').trim(),offen=(k.offen||[]).slice(),zuletzt=(k.zuletzt||[]).slice();
    if(!roh){aus.fehler='Sag mir kurz, was sich ändert.';return aus;}if(roh.length>800){aus.fehler='Das war sehr viel auf einmal. Bitte in kürzeren Sätzen.';return aus;}
    var t=glatt(roh),gemeint=woche(t,k),woch=gemeint||k.woche;aus.woche=woch;
    if(/schmerz|verletz|\bkrank|fieber|erkältet/i.test(t)){aus.hinweis='beschwerden';aus.fehler='Das klingt nach Beschwerden. Trag sie bitte im Check-in ein, dann passt ORVIA den Plan nach den vorhandenen Regeln an. Für Termine nenne mir einfach die Tage.';return aus;}
    /* Gewohnheiten: „freitags“, „jeden Montag“, „ab nächster Woche immer“ */
    var gw=new RegExp('\\b(?:immer |meistens |normalerweise |in der regel )?(?:('+TAGE.join('|')+')s|jeden ('+TAGE.join('|')+')|immer (?:am )?('+TAGE.join('|')+'))\\b','gi'),mm,GT=[];
    while((mm=gw.exec(t)))GT.push(TAGE.indexOf((mm[1]||mm[2]||mm[3]).toLowerCase()));
    if(GT.length){var zg=zeiten(t.replace(gw,' '),WEG.test(t)),dg=/(\d{1,3}) Minuten/.exec(zg.rest);aus.gewohnheiten=GT.map(function(i){return {tag:i,frei:zg.frei,belegt:zg.belegt,grenze:dg?+dg[1]:null,aus:AUS.test(t),sport:(/schwimm/i.exec(t)&&'Schwimmen')||(/\brad|fahrrad/i.exec(t)&&'Rad')||(/kraft|gym/i.exec(t)&&'Gym')||(/lauf/i.exec(t)&&'Laufen')||null,weich:/meistens|normalerweise|in der regel|oft|häufig/i.test(t),ab:/ab (?:der )?(?:nächste[rn]?|kommende[rn]?) woche/i.test(t)?plus(montag(k.heute),7):null,zitat:roh};});return aus;}
    var kal=kalender(t,k,woch);if(kal.fehler){aus.fehler=kal.fehler;return aus;}t=kal.t.replace(/\b(?:in |für )?(?:der |die )?(?:über)?(?:nächste|kommende|diese)[rn]? woche\b|\bnur\b(?= ⟦)/gi,' ').replace(/\s+/g,' ').trim();
    var setze=function(d,a,zit){a.zitat=zit;aus.tage[d]=a;};
    /* Reise über mehrere Tage mit Uhrzeiten, auch über Mitternacht */
    t=t.replace(new RegExp('(?:von |ab )?'+DT+'(?: (?:ab |um )?'+Z+')?,? bis (?:zum )?'+DT+'(?: (?:um |gegen )?'+Z+')?([^,.;]*)','gi'),function(g,a,h1,m1,b,h2,m2,r){
      if((h1==null&&h2==null)||!(WEG.test(g)||WEG.test(t)||/reise|unterwegs/i.test(t)))return g;for(var d=a;d<=b;d=plus(d,1)){var x=leer();x.belegt=[[d===a&&h1!=null?uhr(h1,m1):0,d===b&&h2!=null?uhr(h2,m2):1440]];if(x.belegt[0][0]===0&&x.belegt[0][1]===1440){x.belegt=[];x.aus=true;}setze(d,x,roh);}return ' ';});
    t=t.replace(new RegExp('\\bvon (?:dem )?'+DT+' (?:auf|nach) (?:den )?'+DT,'gi'),'⟦$2⟧');
    if(WEG.test(t)||AUS.test(t))t=t.replace(new RegExp('^((?:(?!⟦).)*?)\\bbis (?:zum |einschließlich )?'+DT,'i'),function(g,v,d){var a=woch[0]>k.heute||d<woch[0]?woch[0]:k.heute;return a<d?v+'⟦'+a+'⟧ bis ⟦'+d+'⟧':g;});
    if(/\b(?:2[5-9]|[3-9]\d)(?::\d\d)? ?Uhr/i.test(t)){aus.fehler='Diese Uhrzeit gibt es nicht. Wann genau?';return aus;}
    var warOffen=offen.slice(),alleTage=[];t.replace(new RegExp(DT,'g'),function(_,d){alleTage.push(d);});
    var S=saetze(t),letzte=null,nurJa=/^(?:ja|genau|passt|stimmt|richtig|ok|okay|ja,? (?:genau|passt|stimmt))[.! ]*$/i.test(t);
    if(nurJa){aus.zustimmung=true;return aus;}
    for(var si=0;si<S.length;si++){
      var s=S[si],G=gruppen(s),korr=KORR.exec(s),tage=null,inh=s.replace(new RegExp(DT,'g'),' ').replace(/\s+/g,' ').trim(),z0=s;
      if(korr){var nach=s.slice(korr[0].length);if(/\d|gar nicht|keine|ganze|⟦|frei/i.test(nach)){var gn=gruppen(nach);if(gn.length||!G.length)G=gn;inh=nach.replace(new RegExp(DT,'g'),' ').trim();if(!gn.length&&gruppen(s).length)tage=[].concat.apply([],gruppen(s).map(function(g){return g.tage;})).slice(-1);}}
      /* Longrun von … auf … */
      if(LANG.test(s)&&G.length===2&&/\bvon\b/i.test(s.slice(0,G[0].a))&&/\bauf|nach\b/i.test(s.slice(G[0].e,G[1].a)))G=[G[1]];
      if(G.length)tage=tage||[].concat.apply([],G.map(function(g){return g.tage;}));
      if(G.some(function(g){return g.oder;})){aus.fehler='Welcher der beiden Tage soll es sein?';return aus;}
      if(!tage){
        if(!inh)continue;
        if(/\bbeide[nr]?\b|\balle(?: tage)?\b|jeweils|an (?:allen|keinem|beiden)/i.test(inh)&&offen.length)tage=offen.slice();
        else if(letzte)tage=letzte;
        else if(offen.length===1)tage=offen.slice();
        else if(offen.length>1){var teile=inh.split(/\s*(?:,| und | dann )\s*/i).filter(Boolean);if(teile.length===offen.length&&teile.every(function(p){return /\d|gar nicht|keine|ganze|ganztäg/i.test(p);})){for(var q=0;q<teile.length;q++)S.splice(si+1+q,0,'⟦'+offen[q]+'⟧ '+teile[q]);offen=[];continue;}
          if(/\d|gar nicht|keine zeit|ganze/i.test(inh)){aus.fehler='Für welchen Tag gilt das? Du kannst auch „beide“ sagen.';return aus;}}
        else if(zuletzt.length===1&&/\d|gar nicht|keine zeit|ganze|doch/i.test(inh))tage=zuletzt.slice();
        if(!tage){if(LANG.test(inh)){aus.fehler='An welchem Tag soll der lange Lauf liegen?';return aus;}if(S.length>1&&!/\d|zeit|unterwegs|termin/i.test(inh))continue;aus.fehler='Welchen Tag meinst du? Zum Beispiel: Donnerstag 30 Minuten.';return aus;}
      }
      letzte=tage;tage=tage.filter(function(d,i){return tage.indexOf(d)===i;});
      if(LANG.test(inh)){
        if(/\bkein|\bnicht\b|\bstatt\b/i.test(inh)&&!/sondern/i.test(s)){aus.fehler='An welchem Tag soll der lange Lauf stattdessen liegen?';return aus;}
        if(tage.length!==1){aus.fehler='An welchem einzelnen Tag soll der lange Lauf liegen?';return aus;}
        if(VIEL.test(inh))aus.fragen.push({art:'long',tag:tage[0]});else aus.long=tage[0];
        var rl=inh.replace(LANG,' ');if(!/\d|zeit|unterwegs|bis|ab /i.test(rl)||/km\b/.test(rl)){aus.verstanden.push({tage:tage,art:'long'});continue;}
      }
      var dauerWeg=/(\d{1,4}) Minuten (?:lang )?(?:unterwegs|auf reise|im büro|beschäftigt|weg\b|verplant|termin|meeting|arbeit)/i.test(inh)||/(?:unterwegs|termin|meeting|dauert)[^,]{0,14} (\d{1,4}) Minuten/i.test(inh);
      var fahrt=/(?:anfahrt|fahrzeit|wegezeit|fahrweg|anreise)[^\d]{0,16}(\d{1,3}) Minuten|(\d{1,3}) Minuten (?:anfahrt|fahrzeit|wegezeit|fahrweg|anreise|hinfahrt)/i.exec(inh),inh2=fahrt?inh.replace(fahrt[0],' '):inh;
      for(var ti=0;ti<tage.length;ti++){
        var d=tage[ti],wo=warOffen.indexOf(d)>=0||(aus.tage[d]&&aus.tage[d].offen)||false,alt=k.entwurf&&k.entwurf.tage&&k.entwurf.tage[d],zz=zeiten(inh2,wo&&!/zeit|trainier/i.test(inh2)||/unterwegs/i.test(inh2)),a=leer();
        if(zz.fehler){aus.fehler=zz.fehler;return aus;}
        a.frei=zz.frei;a.belegt=zz.belegt;if(fahrt)a.weg=+(fahrt[1]||fahrt[2]);
        var dauern=dauerWeg?[]:(zz.rest.match(/\b\d{1,4} Minuten/g)||[]).map(parseFloat);
        if(!dauern.length&&!dauerWeg&&!zz.frei.length&&!zz.belegt.length){var nz=/^\D*\b(\d{1,3})\b\D*$/.exec(zz.rest);if(nz&&+nz[1]>=10&&!/km|uhr|%/i.test(zz.rest))dauern=[+nz[1]];}
        if(dauern.length>1&&!korr&&dauern[0]!==dauern[1]){aus.fehler='Für '+datumText(d,false)+' habe ich zwei Zeiten gehört. Welche gilt?';return aus;}
        if(dauern.length){a.grenze=dauern[dauern.length-1];if(a.grenze>1440){aus.fehler='So viele Minuten hat kein Tag. Wie viel Zeit hast du?';return aus;}}
        var unsicher=VIEL.test(inh);
        if(/\bdoch wieder zeit|wie (?:bisher|geplant|immer)|normal(?:e zeit)?\b|ohne (?:limit|einschränkung)|ganz normal/i.test(inh)&&!dauern.length){a.normal=true;}
        else if(!dauern.length&&!a.frei.length&&!a.belegt.length){
          if(AUS.test(inh)&&!/ganzen? tag (?:zeit|frei\b|verfügbar)/i.test(inh))a.aus=true;
          else if(/ganzen? tag (?:zeit|verfügbar)/i.test(inh))a.normal=true;
          else if(/\bfrei\b/i.test(inh)){aus.fragen.push({art:'frei',tag:d});a.offen=true;a.zweideutig=true;}
          else if(dauerWeg||WEG.test(inh))a.offen=true;
          else if(/\d/.test(inh)||S.length===1||/zeit|training/i.test(inh)){if(aus.tage[d]||LANG.test(inh))continue;aus.fehler='Was gilt am '+datumText(d,false)+'? Nenne zum Beispiel „keine Zeit“ oder „30 Minuten“.';return aus;}
          else continue;
        }
        if(a.grenze===0)a.aus=true;
        if(unsicher&&!a.offen){a.offen=true;a.vielleicht=true;}
        /* dieselbe Nachricht nennt den Tag noch einmal genauer */
        var vor=aus.tage[d];if(vor&&!vor.offen&&a.offen&&!a.vielleicht)continue;
        if(vor&&!vor.offen&&!a.offen&&!korr&&JSON.stringify([vor.frei,vor.belegt,vor.grenze,vor.aus])!==JSON.stringify([a.frei,a.belegt,a.grenze,a.aus])){if(vor.grenze==null&&a.grenze!=null&&!a.frei.length){vor.grenze=a.grenze;continue;}if(/\bdoch\b|lieber/i.test(inh)){}else if(a.frei.length&&vor.frei.length){vor.frei=vor.frei.concat(a.frei);continue;}else {aus.fehler='Für '+datumText(d,false)+' habe ich zwei Angaben. Welche gilt?';return aus;}}
        if(alt&&alt.weg&&!a.weg&&!a.aus)a.weg=alt.weg;
        setze(d,a,roh);
      }
    }
    alleTage.forEach(function(d){if(!aus.fehler&&!aus.tage[d]&&aus.long!==d&&!aus.fragen.some(function(f){return f.tag===d;}))aus.fehler='Was gilt am '+datumText(d,false)+'?';});if(aus.fehler)return aus;
    if(!Object.keys(aus.tage).length&&aus.long===undefined&&!aus.fragen.length)aus.fehler='Ich habe noch keinen Termin herausgehört. Zum Beispiel: Donnerstag nur 30 Minuten.';
    return aus;
  }
  root.ORVIA.kiSprache={lies:lies,glatt:glatt,wocheVon:wocheVon,montag:montag,plus:plus,wtag:wtag,datumText:datumText,TAGE:TAGE,MONATE:MONATE};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiSprache;
})(typeof globalThis!=='undefined'?globalThis:this);
