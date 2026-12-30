/* ORVIA · Mitteilungen: Regeln (v8-541, v8-544)
   Reine Funktionen ohne DOM, Netz oder Uhr. Alles, was über Unterbrechen, Bündeln, Planen und Verwerfen entscheidet, steht hier
   und wird in tools/mitteilungen.test.mjs geprüft. Keine Messwerte, Strecken oder Schlüssel in Kennungen oder Protokollen. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* art: 'termin' kann iOS auch bei geschlossener App zeigen (vorher geplant). 'ereignis' entsteht erst, wenn ORVIA Daten abgeglichen hat.
     kanal: Vorgabe nach Einwilligung · quelle:false = Quelle fehlt noch, Kategorie bleibt inaktiv */
  var KAT=[
    {id:'morgen',name:'Morgenübersicht',text:'Zur gewählten Uhrzeit',art:'termin',kanal:'aus',ziel:'heute',zeit:'07:15',gruppe:'Tag'},
    {id:'checkin',name:'Morgen-Check-in',text:'Wenn er noch offen ist',art:'termin',kanal:'aus',ziel:'checkin',zeit:'08:30',gruppe:'Tag'},
    {id:'abend',name:'Tagesabschluss',text:'Offene Einträge am Abend',art:'termin',kanal:'aus',ziel:'abend',zeit:'20:30',gruppe:'Tag'},
    {id:'training',name:'Trainingserinnerung',text:'Vor deiner Trainingszeit',art:'termin',kanal:'sofort',ziel:'plan',gruppe:'Training'},
    {id:'plan',name:'Planänderung',text:'Termin, Umfang oder Sportart geändert',art:'ereignis',kanal:'app',ziel:'plan',gruppe:'Training'},
    {id:'folgewoche',name:'Nächste Woche planen',text:'Freitags, am Sonntag nur wenn noch offen',art:'termin',kanal:'aus',ziel:'woche-planen',zeit:'18:00',gruppe:'Training'},
    {id:'nachbericht',name:'Nachbesprechung',text:'Nach einer Einheit ohne Rückmeldung',art:'ereignis',kanal:'app',ziel:'einheit',gruppe:'Training'},
    {id:'aktivitaet',name:'Neue Aktivität',text:'Nach erfolgreichem Import',art:'ereignis',kanal:'app',ziel:'einheit',gruppe:'Training'},
    {id:'ziel',name:'Trainingsziel',text:'Meilenstein oder Zieltermin',art:'termin',kanal:'app',ziel:'plan',gruppe:'Erfolge'},
    {id:'wettkampf',name:'Wettkampf',text:'Sieben Tage, einen Tag und am Morgen vorher',art:'termin',kanal:'sofort',ziel:'plan',gruppe:'Erfolge'},
    {id:'erfolg',name:'Bestzeit und Medaille',text:'Neu belegter Erfolg',art:'ereignis',kanal:'app',ziel:'medaillen',gruppe:'Erfolge'},
    {id:'leistung',name:'Leistungsentwicklung',text:'Belastbare Änderung von VO₂max oder FTP',art:'ereignis',kanal:'app',ziel:'vo2lauf',gruppe:'Erfolge'},
    {id:'belastung',name:'Belastung und Erholung',text:'Status deiner Trainingslast ändert sich',art:'ereignis',kanal:'app',ziel:'last',gruppe:'Erholung'},
    {id:'schlaf',name:'Schlaf und HRV',text:'Neue Nachtwerte liegen vor',art:'ereignis',kanal:'aus',ziel:'schlaf',gruppe:'Erholung'},
    {id:'energie',name:'Body Battery und Stress',text:'Gebündelt mit den Tageswerten',art:'ereignis',kanal:'aus',ziel:'batterie',gruppe:'Erholung'},
    {id:'ernaehrung',name:'Ernährung und Trinken',text:'Zur gewählten Uhrzeit',art:'termin',kanal:'aus',ziel:'ernaehrung',zeit:'12:30',gruppe:'Tag'},
    {id:'woche',name:'Wochenrückblick',text:'Sonntags oder an deinem Wunschtag',art:'termin',kanal:'aus',ziel:'analyse',zeit:'18:00',tag:0,gruppe:'Tag'},
    {id:'garmin',name:'Garmin',text:'Neuanmeldung nötig oder Abgleich gestört',art:'ereignis',kanal:'app',ziel:'garmin',gruppe:'App'},
    {id:'offline',name:'Offline und Wiederherstellung',text:'Ausstehende Änderungen',art:'ereignis',kanal:'app',ziel:'konto',gruppe:'App'},
    {id:'konto',name:'Konto und Geräte',text:'Braucht eine Meldung vom Server',art:'ereignis',kanal:'aus',ziel:'konto',gruppe:'App',quelle:false},
    {id:'neu',name:'Neues in ORVIA',text:'Einmal je installierter Fassung',art:'ereignis',kanal:'app',ziel:'heute',gruppe:'App'}
  ],NACH={};KAT.forEach(function(k){NACH[k.id]=k;});
  var STUFEN=['aus','app','sammel','sofort'];
  function vorgabe(){var k={};KAT.forEach(function(x){k[x.id]={kanal:x.kanal};if(x.zeit)k[x.id].zeit=x.zeit;if(x.tag!=null)k[x.id].tag=x.tag;});
    return {v:1,an:false,gefragt:false,inApp:true,ton:true,zeichen:true,diskret:true,ruhe:true,ruheVon:'22:00',ruheBis:'07:00',sammel:'07:30',hoechstens:3,trainingszeit:'17:30',vorlauf:30,tage:[1,2,3,4,5,6,0],zeiten:{regel:{},tag:{}},kat:k};}
  function hm(s,ersatz){var m=/^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(s||''));return m?+m[1]*60+ +m[2]:ersatz;}
  function ganz(v,a,b,e){v=Math.round(+v);return isFinite(v)?Math.max(a,Math.min(b,v)):e;}
  /* gespeicherte Einstellungen prüfen: Unbekanntes fällt weg, Fehlendes bekommt die Vorgabe */
  function einst(e){
    var d=vorgabe();if(!e||typeof e!=='object')return d;['an','gefragt','inApp','ton','zeichen','diskret','ruhe'].forEach(function(k){if(typeof e[k]==='boolean')d[k]=e[k];});
    ['ruheVon','ruheBis','sammel','trainingszeit'].forEach(function(k){if(hm(e[k])!=null)d[k]=e[k];});d.hoechstens=ganz(e.hoechstens,1,10,3);d.vorlauf=ganz(e.vorlauf,0,180,30);
    if(Array.isArray(e.tage))d.tage=e.tage.filter(function(t){return t>=0&&t<=6&&t%1===0;});
    /* Uhrzeiten einzelner Einheiten: 'Wochentag|Sport|Nummer' gilt jede Woche, 'Datum|Sport|Nummer' nur an diesem Tag */
    [['regel',/^[0-6]\|[^|]{1,40}\|\d$/],['tag',/^\d{4}-\d\d-\d\d\|[^|]{1,40}\|\d$/]].forEach(function(p){var q=e.zeiten&&e.zeiten[p[0]];if(q&&typeof q==='object')Object.keys(q).slice(-200).forEach(function(k){if(p[1].test(k)&&hm(q[k])!=null)d.zeiten[p[0]][k]=q[k];});});
    KAT.forEach(function(k){var q=e.kat&&e.kat[k.id];if(!q)return;if(STUFEN.indexOf(q.kanal)>=0)d.kat[k.id].kanal=q.kanal;if(k.zeit&&hm(q.zeit)!=null)d.kat[k.id].zeit=q.zeit;if(k.tag!=null&&q.tag>=0&&q.tag<=6)d.kat[k.id].tag=q.tag;});return d;
  }
  /* stabile fachliche Kennung. FNV-1a, damit keine Konto-Kennung im Klartext steht */
  function streu(s){var h=2166136261,g=5381;for(var i=0;i<s.length;i++){h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;g=(Math.imul(g,33)^s.charCodeAt(i))>>>0;}return h.toString(36)+g.toString(36);}
  function kennung(konto,typ,ref,fassung){return typ+'-'+streu([konto||'lokal',typ,ref==null?'':ref,fassung==null?'':fassung].join('\u0001'));}
  function zwei(n){return (n<10?'0':'')+n;}
  function tag(d){return d.getFullYear()+'-'+zwei(d.getMonth()+1)+'-'+zwei(d.getDate());}
  /* örtliche Uhrzeit an einem Kalendertag. Über die Zeitumstellung hinweg bleibt die Uhrzeit gleich. */
  function um(t,min){var p=t.split('-');return new Date(+p[0],+p[1]-1,+p[2],0,min,0,0);}
  function plus(t,n){var p=t.split('-');return tag(new Date(+p[0],+p[1]-1,+p[2]+n,12));}
  function inRuhe(d,e){if(!e.ruhe)return false;var m=d.getHours()*60+d.getMinutes(),a=hm(e.ruheVon,1320),b=hm(e.ruheBis,420);if(a===b)return false;return a<b?m>=a&&m<b:m>=a||m<b;}
  function nachRuhe(d,e){if(!inRuhe(d,e))return d;var b=hm(e.ruheBis,420),t=tag(d),r=um(t,b);if(r<=d)r=um(plus(t,1),b);return r;}
  function uhr(min){return zwei(Math.floor(min/60)%24)+':'+zwei(min%60);}
  /* Uhrzeit einer Einheit: Tag vor Wochenregel vor üblicher Trainingszeit. n = wievielte Einheit dieser Sportart am Tag (0, 1, …) */
  function zeitFuer(e,datum,sport,n){var z=e.zeiten||{},q=sport+'|'+(n||0),t=(z.tag||{})[datum+'|'+q];if(t)return {zeit:t,art:'tag'};t=(z.regel||{})[um(datum,720).getDay()+'|'+q];if(t)return {zeit:t,art:'regel'};return {zeit:e.trainingszeit,art:'ueblich'};}
  /* „Heute auslassen": gilt für genau diesen Tag und Geltungsbereich. Training: die einzelne Einheit, sonst die Art des Hinweises */
  function ausSchluessel(kat,datum,einheit){return datum+'|'+kat+(kat==='training'&&einheit?'|'+einheit:'');}
  /* Wunschliste der nächsten Tage. s: {jetzt,einst,konto,name,plan:[{id,datum,titel,sport,nr,erledigt,abgesagt}],checkin:{datum:true},abendOffen,rennen:{datum,name,id},ziel:{datum,name,id},
     zugestellt:[{id,datum,rang}] (schon gezeigt, auch vor einem Neustart), ausgelassen:{schluessel:1}} */
  function plane(s){
    var e=einst(s.einst),o=[],j=s.jetzt,heute=tag(j),k=e.kat,aus=s.ausgelassen||{},war={},verbraucht={};if(!e.an)return o;
    (s.zugestellt||[]).forEach(function(x){if(!x||!x.datum)return;if(x.id&&!war[x.id]){war[x.id]=x;verbraucht[x.datum]=(verbraucht[x.datum]||0)+1;}});
    /* rang 0: Wettkampf, wird nie verdrängt · 1: Training, vom Nutzer bestellt · 2: übrige Hinweise */
    function dazu(kat,wann,ref,titel,text,ziel,o2){var x=k[kat];o2=o2||{};if(!x||x.kanal!=='sofort'&&x.kanal!=='sammel')return;if(!o2.frei&&inRuhe(wann,e)){if(!o2.nachholen)return;wann=nachRuhe(wann,e);}if(!(wann>j))return;var d=tag(wann),id=kennung(s.konto,kat,ref,'');
      if(aus[ausSchluessel(kat,d)]||(o2.einheiten||[]).length&&o2.einheiten.every(function(u){return aus[ausSchluessel(kat,d,u)];}))return;
      var z=uhr(wann.getHours()*60+wann.getMinutes());if(war[id]&&!(kat==='training'&&war[id].zeit&&war[id].zeit<z))return;      /* schon gezeigt: nicht noch einmal, außer die Einheit wurde nach hinten verschoben */
      o.push({id:id,kat:kat,datum:d,zeit:z,um:+wann,titel:e.diskret?diskret(kat).titel:titel,text:e.diskret?diskret(kat).text:text,ziel:ziel,ton:!!e.ton,rang:kat==='wettkampf'?0:kat==='training'?1:2,einheiten:o2.einheiten});}
    for(var i=0;i<7;i++){
      var t=plus(heute,i),wt=um(t,720).getDay(),offen=(s.plan||[]).filter(function(u){return u&&u.datum===t&&!u.erledigt&&!u.abgesagt&&u.titel;});
      dazu('morgen',um(t,hm(k.morgen.zeit)),t,'Guten Morgen'+(s.name?', '+s.name:''),'Öffne deinen Tagescheck und sieh dir dein Training an.',{art:'heute',datum:t});
      if(!(s.checkin&&s.checkin[t]))dazu('checkin',um(t,hm(k.checkin.zeit)),t,'Dein Check-in ist offen','Zwei Minuten für Schlaf, Gefühl und Beschwerden.',{art:'checkin',datum:t});
      /* Jede Einheit hat ihre eigene Erinnerung. Nur Einheiten ohne eigene Uhrzeit, die auf denselben Moment fallen, teilen sich eine. */
      if(e.tage.indexOf(wt)>=0){var G={};offen.forEach(function(u){if(aus[ausSchluessel('training',t,u.id)])return;var z=zeitFuer(e,t,u.sport||'',u.nr||0),g=z.art==='ueblich'?'~'+z.zeit:z.zeit+'|'+u.id;(G[g]=G[g]||{b:hm(z.zeit,1050),u:[]}).u.push(u);});
        Object.keys(G).forEach(function(g){var q=G[g],u=q.u[0];dazu('training',um(t,q.b-e.vorlauf),t+'|'+q.u.map(function(x){return x.id;}).join(','),q.u.length>1?q.u.length+' Einheiten':u.titel,'Start um '+uhr(q.b)+' Uhr. Die Einheit und deine Zielbereiche findest du im Plan.',{art:'plan',datum:t,einheit:String(u.id)},{einheiten:q.u.map(function(x){return String(x.id);})});});}
      dazu('ernaehrung',um(t,hm(k.ernaehrung.zeit)),t,'Kurzer Blick auf dein Essen','Trage ein, was du bisher gegessen und getrunken hast.',{art:'ernaehrung',datum:t});
      if(!(i===0&&s.abendOffen===false))dazu('abend',um(t,hm(k.abend.zeit)),t,'Tag abschließen','Schau, ob noch etwas offen ist.',{art:'abend',datum:t});
      /* folgeOffen: Montage, deren Woche noch nicht bestätigt ist. Freitag fragt, Sonntag nur, solange sie offen bleibt. */
      if(wt===5||wt===0){var fm=plus(t,wt===5?3:1);if((s.folgeOffen||[]).indexOf(fm)>=0)dazu('folgewoche',um(t,hm(k.folgewoche.zeit)),fm+'|'+wt,'Was steht nächste Woche an?','Ein Satz genügt. ORVIA zeigt dir den Vorschlag vor dem Speichern.',{art:'woche-planen',datum:fm});}
      if(wt===k.woche.tag)dazu('woche',um(t,hm(k.woche.zeit)),t,'Dein Wochenrückblick','Sieh dir an, wie deine Woche gelaufen ist.',{art:'analyse',datum:t});
    }
    [['wettkampf',s.rennen,[7,1,0]],['ziel',s.ziel,[7,1]]].forEach(function(p){var r=p[1];if(!r||!/^\d{4}-\d\d-\d\d$/.test(r.datum||''))return;p[2].forEach(function(n){var t=plus(r.datum,-n);if(t<heute||t>plus(heute,30))return;
      var w=um(t,n?600:Math.max(hm(e.ruheBis,420),390));if(p[0]==='wettkampf'&&n&&!(w>j)){var sp=um(t,1080);if(sp>j)w=sp;}      /* App erst mittags geöffnet: die Vorabend-Erinnerung kommt um 18 Uhr statt gar nicht */
      dazu(p[0],w,r.id+'|'+r.datum+'|'+n,n?(n===1?'Morgen: ':'Noch '+n+' Tage: ')+r.name:'Heute: '+r.name,n?'Deine Vorbereitung findest du im Plan.':'Dein Rennplan liegt bereit.',{art:'plan',datum:r.datum},{frei:p[0]==='wettkampf'&&!n,nachholen:p[0]==='wettkampf'});});});
    var S={};o=o.filter(function(x){if(S[x.id])return false;S[x.id]=1;return true;});
    /* Tagesgrenze: Gezeigtes und Geplantes zählen zusammen. Wettkampf und Training kommen immer, zählen aber mit. Übrige Hinweise füllen nur den Rest. */
    o.sort(function(a,b){return (a.rang<2?0:1)-(b.rang<2?0:1)||a.um-b.um;});var z={};Object.keys(verbraucht).forEach(function(d){z[d]=verbraucht[d];});
    o=o.filter(function(x){if(x.rang<2){z[x.datum]=(z[x.datum]||0)+1;return true;}if((z[x.datum]||0)>=e.hoechstens)return false;z[x.datum]=(z[x.datum]||0)+1;return true;});
    /* iOS hält höchstens 64 offene Hinweise je App. Wird es eng, fallen zuerst übrige Hinweise weg, nie der Wettkampf. */
    o.sort(function(a,b){return a.rang-b.rang||a.um-b.um;});return o.slice(0,48).sort(function(a,b){return a.um-b.um;});
  }
  /* Buch über Gezeigtes. Was geplant war und dessen Zeit vorbei ist, gilt als gezeigt, auch nach einem Neustart. Neu geplant wird nur in die Zukunft. */
  function buche(buch,geplant,jetzt,fern){var B={},t=tag(jetzt),ab=plus(t,-2),o=[];(buch||[]).concat((geplant||[]).filter(function(x){return x&&x.um<=+jetzt;}),(fern||[])).forEach(function(x){if(!x||!x.id||!x.datum||x.datum<ab||B[x.id+x.datum])return;B[x.id+x.datum]=1;o.push({id:x.id,datum:x.datum,zeit:x.zeit||'',rang:x.rang==null?2:x.rang});});return o.slice(-120);}
  /* Je Sportart gelten so viele Einheiten als erledigt, wie Aktivitäten vorliegen: Eine Radfahrt morgens hakt die Radfahrt am Abend nicht mit ab */
  function hakeAb(einheiten,anzahl){var n={},o=(einheiten||[]).map(function(u,i){return {u:u,i:i};});o.forEach(function(x){if(x.u.erledigt)n[x.u.sport]=(n[x.u.sport]||0)+1;});o.slice().sort(function(a,b){return String(a.u.zeit||'').localeCompare(String(b.u.zeit||''))||a.i-b.i;}).forEach(function(x){var u=x.u;if(u.erledigt)return;var h=(anzahl||{})[u.sport]||0;if((n[u.sport]||0)<h){u.erledigt=true;n[u.sport]=(n[u.sport]||0)+1;}});return einheiten;}
  /* gewünschte gegen vorhandene Planung. Nur eigene Kennungen, Testhinweise bleiben unberührt */
  function abgleich(soll,ist){var I={},S={},r={neu:[],weg:[],gleich:0};(ist||[]).forEach(function(x){if(x&&x.id&&x.id.indexOf('test-')!==0)I[x.id]=x;});
    (soll||[]).forEach(function(x){S[x.id]=1;var y=I[x.id];if(y&&y.datum===x.datum&&y.zeit===x.zeit&&y.titel===x.titel&&y.text===x.text&&!!y.ton===!!x.ton)r.gleich++;else r.neu.push(x);});Object.keys(I).forEach(function(i){if(!S[i])r.weg.push(i);});return r;}
  function diskret(){return {titel:'ORVIA',text:'Du hast eine neue Mitteilung.'};}
  /* Was passiert mit einem Ereignis jetzt? zustand: {jetzt,training,fahrt,dialog,bearbeitet,amZiel,heuteGezeigt} */
  function entscheide(ev,e,zu){
    e=einst(e);var k=NACH[ev.kat];if(!k||k.quelle===false)return 'aus';var c=e.kat[ev.kat].kanal;if(c==='aus')return 'aus';
    if(!e.inApp)return 'zentrale';if(zu.amZiel)return 'zentrale';if(c==='sammel')return 'zentrale';
    if(!ev.wichtig&&(zu.heuteGezeigt||0)>=e.hoechstens)return 'zentrale';if(zu.training||zu.fahrt||zu.dialog||zu.bearbeitet)return 'spaeter';return 'banner';
  }
  /* Ein Lauf, der zugleich importiert wurde, eine Bestzeit und eine Medaille bringt, wird eine Meldung */
  function buendle(l){
    var o=[],nach={};(l||[]).forEach(function(x){var g=x.einheit||x.gruppe;if(!g){o.push(x);return;}(nach[g]=nach[g]||[]).push(x);});
    Object.keys(nach).forEach(function(g){var a=nach[g];if(a.length===1){o.push(a[0]);return;}var R=['erfolg','leistung','aktivitaet','nachbericht'];a.sort(function(p,q){return R.indexOf(p.kat)-R.indexOf(q.kat);});var h=a[0],t=a.filter(function(x){return x.kat==='erfolg';}).map(function(x){return x.kurz||x.titel;});
      o.push(Object.assign({},h,{id:h.kat+'-'+streu(a.map(function(x){return x.id;}).sort().join()),titel:h.kat==='erfolg'?(t.length>1?t.length+' neue Erfolge':h.titel):h.titel,text:h.kat==='erfolg'?(t.length?t.join(' · ')+'. ':'')+'Deine Einheit ist ausgewertet.':h.text,teile:a.map(function(x){return x.id;})}));});return o;
  }
  /* Neue Einheiten seit dem letzten Stand. Erster Abgleich merkt nur: keine Flut alter Erfolge */
  function neueEinheiten(bekannt,liste,heute){var ids=(liste||[]).map(function(a){return a.id;});if(!Array.isArray(bekannt))return {bekannt:ids.slice(0,4000),neu:[]};var B={};bekannt.forEach(function(i){B[i]=1;});var ab=plus(heute,-3);
    var neu=(liste||[]).filter(function(a){return !B[a.id]&&a.datum>=ab&&a.datum<=plus(heute,1);});return {bekannt:bekannt.concat(ids.filter(function(i){return !B[i];})).slice(-4000),neu:neu.length>5?neu.slice(0,5):neu};}
  function neueErfolge(bekannt,liste,heute){var ids=(liste||[]).map(function(m){return m.id;});if(!Array.isArray(bekannt))return {bekannt:ids,neu:[]};var B={};bekannt.forEach(function(i){B[i]=1;});var ab=plus(heute,-14);
    return {bekannt:bekannt.concat(ids.filter(function(i){return !B[i];})),neu:(liste||[]).filter(function(m){return !B[m.id]&&m.datum&&m.datum>=ab;})};}
  /* fachlich relevante Planänderung: Sportart, Titel, Umfang. Reihenfolge und Kleinigkeiten zählen nicht */
  function planBild(tage){var o={};(tage||[]).forEach(function(t){o[t.datum]=(t.einheiten||[]).map(function(u){return [u.sport,u.titel,String(u.umfang==null?'':u.umfang).replace(/\s+/g,' ').trim()].join('|');}).sort().join('||');});return o;}
  function planWechsel(alt,neu,heute){if(!alt)return [];return Object.keys(neu).filter(function(d){return d>=heute&&alt[d]!=null&&alt[d]!==neu[d];}).sort();}
  /* Ziel aus einer Mitteilung prüfen. Nur bekannte Arten und einfache Felder, nie Adressen oder Programmtext */
  var ARTEN={heute:1,plan:1,checkin:1,abend:1,einheit:1,medaillen:1,rekorde:1,vo2lauf:1,vo2rad:1,leistung:1,last:1,analyse:1,erholung:1,schlaf:1,hrv:1,ruhepuls:1,batterie:1,stress:1,ernaehrung:1,garmin:1,konto:1,mitteilungen:1,zentrale:1,aktivitaeten:1,'woche-planen':1,auswertung:1};
  function pruefeZiel(z){if(!z||typeof z!=='object'||!ARTEN[z.art])return null;var o={art:z.art};if(/^\d{4}-\d\d-\d\d$/.test(z.datum||''))o.datum=z.datum;['einheit','aktivitaet'].forEach(function(k){if(typeof z[k]==='string'&&/^[\w:.\-]{1,120}$/.test(z[k]))o[k]=z[k];});return o;}
  var api={KAT:KAT,NACH:NACH,STUFEN:STUFEN,vorgabe:vorgabe,einst:einst,kennung:kennung,plane:plane,zeitFuer:zeitFuer,ausSchluessel:ausSchluessel,buche:buche,hakeAb:hakeAb,abgleich:abgleich,entscheide:entscheide,buendle:buendle,neueEinheiten:neueEinheiten,neueErfolge:neueErfolge,planBild:planBild,planWechsel:planWechsel,pruefeZiel:pruefeZiel,inRuhe:inRuhe,nachRuhe:nachRuhe,tag:tag,plus:plus,um:um,hm:hm,streu:streu};
  root.ORVIA.mitRegeln=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
