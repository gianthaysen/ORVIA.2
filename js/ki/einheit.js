/* ORVIA · KI · Einheit: Daten für Briefing und Auswertung aus der App holen
   Der Stand der Vorgabe wird vor dem Training festgehalten. Eine spätere Planänderung macht die Vergangenheit nicht passend. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{};if(typeof document==='undefined')return;
  var SP={Laufen:'running',Rad:'cycling',Schwimmen:'swimming',Gym:'gym','Mobilität':'mobility'},TG=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
  function K(){return O.kiSprache;}
  function konto(){return (O.user&&O.user.id)||'lokal';}
  function lager(k,v){k='orvia_ki_'+k+'_'+konto();try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){return null;}}
  function nun(){return new Date(typeof orviaNowMs==='function'?orviaNowMs():Date.now());}
  function wann(d){var t=todayStr(),n=Math.round((Date.parse(d+'T12:00Z')-Date.parse(t+'T12:00Z'))/864e5);return n===0?'Heute':n===1?'Morgen':n===-1?'Gestern':n>1&&n<7?TG[K().wtag(d)]:K().datumText(d);}
  function woche(d){var o=O.kiPlan.off(K().montag(d));try{return {off:o,tage:gmPlanForOffset(o).days||[]};}catch(e){return {off:o,tage:[]};}}
  function hart(e){try{return O.weekPlanDesigner.isHard(e)||O.weekPlanDesigner.isLong(e);}catch(x){return false;}}
  function hauptziel(){var g=null;try{g=mainGoalOf();}catch(e){}if(!g||!g.title)return null;var d=g.targetDate||g.raceDate||null;if(!d&&!g.targetValue&&/health|allgemein/i.test(String(g.category||g.type||'')))return null;var w=d?Math.max(0,Math.ceil((Date.parse(d)-Date.parse(todayStr()))/6048e5)):null;return {id:g.id,titel:g.title,datum:d,wochen:w,ort:(g.categoryData||{}).ort||null};}
  function phase(d){try{var s=gmSeasonNow();if(!s)return null;var p=s.phases.filter(function(x){return (!x.from||x.from<=d)&&(!x.to||x.to>=d);})[0]||null;return p&&p.n||null;}catch(e){return null;}}
  function nachbar(d,ri){for(var i=1;i<=4;i++){var x=K().plus(d,ri*i),w=woche(x),L=w.tage[K().wtag(x)]||[];if(L.length){var e=L.filter(hart)[0]||L[0];return {wann:TG[K().wtag(x)],datum:x,titel:e.l,sport:e.t,hart:hart(e)&&!O.weekPlanDesigner.isLong(e),lang:O.weekPlanDesigner.isLong(e),id:e.id,tage:i,occ:'po:'+x+':'+e.id};}}return null;}
  /** Vorgabe einer Einheit als geprüfte Zahlen */
  function vorgabe(e,d,off){
    var k=O.trainingTools._art(e),kind=null;try{kind=unitKind(e);}catch(x){}var min=O.kiPlan.minuten(e,off),km=null;try{km=e.t==='Laufen'?runUnitKm(e,off):null;}catch(x){}
    var x=null;try{x=unitOutline(e,off).o;}catch(q){}var A=null,geschaetzt=false,umfang=null;
    if(e.ablauf&&e.ablauf.length)A=e.ablauf.map(function(s){return {k:s.k,n:s.n,u:s.u||'min',reps:s.reps||1,text:s.text||_uiT('ui.so_'+s.k)};});
    else if(x&&x.steps)A=x.steps.map(function(s){return {k:s.k,n:s.n,u:s.u,reps:s.reps||1,text:_uiT('ui.so_'+s.k)};});
    if(e.dauer>0){min=e.dauer;umfang=e.dauer+' min';}else if(km>0){umfang=fmtDe(km)+' km';geschaetzt=true;}else if(x)umfang=fmtDe(x.total)+' '+x.unit;else if(min){umfang=min+' min';}
    if(e.t==='Schwimmen')geschaetzt=true;
    var hf=null;try{hf=off<2&&!e.race&&(e.t==='Laufen'||k==='bike')?unitHF(kind):null;}catch(q){}var m=/(\d{2,3})\s*[–-]\s*(\d{2,3})/.exec(hf||''),rpe=null;try{rpe=O.sessionDose.effort(e,kind);}catch(q){}var r=/(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?/.exec(String(rpe||''));
    var bp=null;try{bp=e.t==='Rad'?O.trainingTools.bikePlan(e,x&&x.total||min,d):null;}catch(q){}var ws=bp&&bp.watts&&bp.steps?bp.steps.filter(function(s){return s.reps>1;})[0]||bp.steps.slice().sort(function(a,b){return b.min-a.min;})[0]:null;
    return {occ:'po:'+d+':'+e.id,id:e.id,l:e.l,t:e.t,kind:kind,art:k,minuten:min||null,geschaetzt:geschaetzt,km:km||null,kmCa:!!(e.dauer>0),meter:e.t==='Schwimmen'&&x&&x.unit==='m'?x.total:null,umfang:umfang,ablauf:A,rpe:r?[+r[1],+(r[2]||r[1])]:null,rpeText:rpe||null,puls:m?[+m[1],+m[2]]:null,pulsText:hf||null,
      watt:ws?[Math.min(ws.loW,ws.hiW),Math.max(ws.loW,ws.hiW)]:null,reps:ws&&ws.reps||null,wattQuelle:bp&&bp.from?'aus FTP '+bp.from.w+' W':null,zweck:e.zweck||null,race:!!e.race};
  }
  function revision(d){var p=O.kiPlan.dok(O.kiPlan.off(K().montag(d)));return p?'r'+p.revision:'vorschau';}
  function hash(o){var s=JSON.stringify(o),h=5381;for(var i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36);}
  /** Vorgaben von heute und der nächsten Tage festhalten, solange nichts begonnen wurde */
  function merkeStand(){
    if(!O.kiPlan||!O.kiPlan.an())return;var S=lager('stand')||{},t=todayStr(),jetzt=nun().toISOString(),neu=false,links={};try{links=_linkedOccs()||{};}catch(e){}
    for(var i=0;i<8;i++){var d=K().plus(t,i),w=woche(d),L=w.tage[K().wtag(d)]||[];L.forEach(function(e){if(!e||!e.id)return;var occ='po:'+d+':'+e.id;if(links[occ])return;var v=vorgabe(e,d,w.off),h=hash(v),A=S[occ]=S[occ]||[];if(A.length&&A[A.length-1].h===h)return;A.push({ab:jetzt,h:h,r:revision(d),v:v});if(A.length>4)A.splice(1,A.length-4);neu=true;});}
    var alt=K().plus(t,-45);Object.keys(S).forEach(function(k){if(k.slice(3,13)<alt){delete S[k];neu=true;}});if(neu)lager('stand',S);
  }
  /** Fassung, die beim Start der Aktivität galt */
  function standVon(occ,start){var A=(lager('stand')||{})[occ]||[],g=A.filter(function(x){return !start||Date.parse(x.ab)<=Date.parse(start);});if(g.length)return Object.assign({},g[g.length-1].v,{revision:g[g.length-1].r,ab:g[g.length-1].ab});
    var d=occ.slice(3,13),id=occ.slice(14),w=woche(d),e=null;w.tage.forEach(function(L){(L||[]).forEach(function(x){if(x.id===id)e=x;});});return e?Object.assign(vorgabe(e,d,w.off),{nachtraeglich:true}):null;}
  function finde(d,ii){var w=woche(d),L=w.tage[K().wtag(d)]||[];return {e:typeof ii==='string'?L.filter(function(x){return x.id===ii;})[0]:L[ii],off:w.off,L:L};}
  function briefing(d,ii){
    var f=finde(d,ii),e=f.e;if(!e)return null;var v=vorgabe(e,d,f.off),n=null,p=O.kiPlan.dok(f.off),ae=null,z=hauptziel();
    if(p){var ov=(p.overrides||[]).filter(function(o){return o.sessionId===e.id&&o.type==='move';}).pop(),b=p.baseline.sessions.filter(function(s){return s.sessionId===e.id;})[0];if(ov&&b&&b.dayIndex!==K().wtag(d))ae='Von '+TG[b.dayIndex]+' auf '+TG[K().wtag(d)]+' verschoben.';}
    var X=PROFILE.timeDays&&PROFILE.timeDays[d],G=O.kiPlan.grenzen(f.off),zeit=G&&G[K().wtag(d)]!=null?G[K().wtag(d)]:X>0?X:null;
    var tf=null;if(d===todayStr()){try{var q=getDecision();if(q&&q.score!=null&&isFinite(q.score))tf={text:'Tagesform '+Math.round(q.score)+' von 100',herkunft:'heute berechnet'};}catch(x){}}
    var lr=null;try{lr=letzteRueck(e.t,d);}catch(x){}
    return O.kiBriefing.baue({occ:v.occ,revision:revision(d),einheit:e,art:v.art,minuten:v.minuten,geschaetzt:v.geschaetzt,umfang:v.umfang,ablauf:v.ablauf,zweck:e.zweck||null,ziel:z&&(!z.datum||z.datum>=d)?z:null,phase:phase(d),davor:nachbar(d,-1),danach:nachbar(d,1),
      ziele:{puls:v.pulsText,pulsQuelle:PROFILE.hfMax?'berechnet aus deinem Maximalpuls':'berechnet aus deinem Alter',watt:v.watt?v.watt.join('–'):null,wattQuelle:v.wattQuelle,rpe:v.rpeText},heute:d===todayStr(),wann:wann(d),aenderung:ae,zeit:zeit,tagesform:tf,rueck:lr});
  }
  function letzteRueck(t,d){var R=PROFILE.kiRueck||{},b=null;Object.keys(R).forEach(function(k){var r=R[k];if(r&&r.sport===SP[t]&&r.datum<d&&(Date.parse(d)-Date.parse(r.datum))/864e5<=10&&(!b||r.datum>b.datum))b=r;});return b&&b.saetze&&b.saetze.length?'Beim letzten Mal ('+K().datumText(b.datum,false)+'): '+b.saetze.join(' '):null;}
  /* ---- Auswertung */
  function akt(id){var a=null;try{a=_resolveActivityAny(id);}catch(e){}return a;}
  function alle(){try{return O.activityStore.listActivities().filter(function(a){return a&&!(O.activityStore.isTombstoned&&O.activityStore.isTombstoned(a));});}catch(e){return [];}}
  function rueck(id){return (PROFILE.kiRueck||{})[id]||null;}
  /** Welche geplanten Einheiten könnten gemeint sein? Nur am selben Tag, gleiche Sportart, noch frei. */
  function kandidaten(a){var d=null;try{d=O.activityConfig.dayOfActLocal(a,O.activityConfig.tzNow());}catch(e){d=String(a.startedAt).slice(0,10);}var w=woche(d),L=(w.tage[K().wtag(d)]||[]).filter(function(e){return SP[e.t]===a.sportId;}),links={};try{links=_linkedOccs()||{};}catch(e){}return L.map(function(e){var v=vorgabe(e,d,w.off);return {occ:'po:'+d+':'+e.id,titel:e.l,sport:e.t,umfang:v.umfang,kind:v.kind,km:v.km,frei:!links['po:'+d+':'+e.id]};}).filter(function(x){return x.frei;});}
  /** Offene Zuordnung einer Einheit: Kandidaten mit Zeit, Sport und Dauer. null, wenn nichts zu klären ist oder schon abgelehnt wurde. */
  function zuordnung(a,d){
    var c=a.metrics&&a.metrics.planLinkCorrection;if(c&&c.reason==='user_unlinked')return null;var L=kandidaten(a);if(!L.length)return null;var AL=O.planAutoLink,rf={};try{rf=AL.refs();}catch(e){}
    var s=a.summary||{},ak={sportId:a.sportId,km:s.distanceKm>0?s.distanceKm:null,effort:a.sportId==='running'&&AL?AL.effortOf(a,rf.hrMax,rf.easyLo):null};
    L.forEach(function(q){q.passt=!AL||AL.fits(ak,{kind:q.kind,km:q.km});});var gut=L.filter(function(q){return q.passt;}),st=O.activityStore;
    var andere=alle().filter(function(b){var bd=null;try{bd=O.activityConfig.dayOfActLocal(b,O.activityConfig.tzNow());}catch(e){}return b.id!==a.id&&b.sportId===a.sportId&&bd===d&&!(st.planLinkOf&&st.planLinkOf(b))&&((b.metrics||{}).planLinkCorrection||{}).reason!=='user_unlinked';});
    var uhr=a.startedAt?new Date(a.startedAt).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):null,min=a.durationSeconds?Math.round(a.durationSeconds/60)+' min':null;
    return {kandidaten:L,einheit:[uhr?uhr+' Uhr':null,s.distanceKm>0?fmtDe(Math.round(s.distanceKm*10)/10)+' km':null,min].filter(Boolean).join(' · '),
      grund:!gut.length?'passt_nicht':gut.length>1?'mehrere_plaene':andere.length?'mehrere_einheiten':'offen',
      text:!gut.length?'Diese Einheit passt nach Puls oder Länge nicht zu dem, was geplant war. Ich habe sie deshalb nicht zugeordnet.':gut.length>1?'An diesem Tag passen mehrere geplante Einheiten. Sag mir, welche gemeint ist.':andere.length?'An diesem Tag passen mehrere Einheiten zu demselben Planpunkt. Sag mir, welche dazugehört.':'Diese Einheit ist noch keiner geplanten zugeordnet.'};
  }
  var memo={};
  function auswertung(id){
    var a=akt(id);if(!a||a.status==='active'||a.status==='planned')return null;var st=O.activityStore,occ=st.planLinkOf?st.planLinkOf(a):null,d=String(a.startedAt||'').slice(0,10);try{d=O.activityConfig.dayOfActLocal(a,O.activityConfig.tzNow());}catch(e){}
    var R=rueck(id),soll=occ?standVon(occ,a.startedAt):null,nx=null,von=d>=todayStr()?d:K().plus(todayStr(),-1);nx=nachbar(von,1);if(nx)nx.wann=wann(nx.datum);
    var key=[id,st.revision?st.revision():0,occ,soll&&soll.revision,R&&R.am,nx&&nx.occ,todayStr()].join('|');if(memo[id]&&memo[id].k===key)return memo[id].r;
    var F=alle().filter(function(b){return b.sportId===a.sportId;}).map(function(b){var l=st.planLinkOf?st.planLinkOf(b):null;if(l){var s=(lager('stand')||{})[l];if(s&&s.length)return Object.assign({},b,{soll:s[s.length-1].v});}return b;});
    if(soll)soll=Object.assign({},soll,soll.geschaetzt&&soll.km?{minuten:null}:{},soll.minuten&&!soll.geschaetzt?{km:null}:{});
    var z=hauptziel(),r=O.kiAnalyse.werte(a,{frueher:F,soll:soll,naechste:nx,rueck:R,ziel:z,heute:todayStr()});r.occ=occ;r.datum=d;r.soll=soll;r.naechste=nx;r.rueck=R;r.ziel=z;r.zuordnung=occ?null:zuordnung(a,d);r.kandidaten=r.zuordnung?r.zuordnung.kandidaten:[];r.titel=(a.summary&&a.summary.name)||a.title||r.art;r.wann=wann(d);r.uhr=a.startedAt?new Date(a.startedAt).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):null;r.stand=key;
    if(r.zuordnung)r.luecken.unshift(r.zuordnung.text);
    memo[id]={k:key,r:r};return r;
  }
  /** Bestätigte Rückmeldung speichern. Wirkt genau einmal, ändert nie den Plan. */
  function speichereRueck(id,neu){
    var a=akt(id);if(!a)return false;var R=Object.assign({},PROFILE.kiRueck||{}),alt=R[id]||null,n=O.kiRueck.ergaenze(alt,neu),d=null;try{d=O.activityConfig.dayOfActLocal(a,O.activityConfig.tzNow());}catch(e){d=String(a.startedAt).slice(0,10);}
    R[id]=Object.assign(n,{am:nun().toISOString(),sport:a.sportId,datum:d});var L=Object.keys(R).sort(function(x,y){return R[x].am<R[y].am?-1:1;});L.slice(0,-60).forEach(function(k){delete R[k];});PROFILE.kiRueck=R;saveProfile();
    if(n.rpe!=null&&(!a.summary||a.summary.rpe!==n.rpe))try{O.activityStore.editActivity(id,[{key:'rpe',value:n.rpe}]);root.dispatchEvent(new CustomEvent('orvia:activity-updated',{detail:{id:id,source:'ki-rueckmeldung'}}));}catch(e){console.warn('[ORVIA] Anstrengung',e);}
    memo={};return true;
  }
  function loescheRueck(id){var R=Object.assign({},PROFILE.kiRueck||{});delete R[id];PROFILE.kiRueck=R;saveProfile();memo={};}
  /** Leichtere Fassung einer Einheit als geprüfte Wochenvorschau, nie direkt gespeichert */
  function leichter(occ){
    var d=occ.slice(3,13),id=occ.slice(14),o=O.kiPlan.off(K().montag(d)),k=O.kiPlan.kontext(o),i=K().wtag(d),e=k.tage[i].filter(function(x){return x.id===id;})[0];if(!e||k.fest(e,i))return null;
    var m=k.minuten(e),min=k.mindest(e),neu;if(k.hart(e)&&e.t==='Laufen')neu=Object.assign({},e,typeof _INT_UNIT!=='undefined'?_INT_UNIT.easy:{},{insteadOf:e.l,leichter:1});else{var z=Math.max(min,Math.round(m*.75/5)*5);if(z>=m)return null;neu=Object.assign(k.kuerzen(e,z),{leichter:1});if(e.dauer>0){neu.dauer=z;}}
    var T=k.tage.map(function(L,j){return L.map(function(x){return j===i&&x.id===id?neu:x;});});
    return {z:Object.assign(O.kiGespraech.beginne(k.woche),{zeilen:[]}),k:k,v:{tage:T,kosten:0,kuerzung:Math.round(m-k.minuten(neu)),aenderungen:[{id:id,titel:e.l,neuTitel:neu.l,sport:e.t,von:i,nach:i,alt:m,neu:k.minuten(neu),grund:'Leichter wegen deiner letzten Einheit.'}],minuten:Math.round(O.kiWoche.summe(k,T)),vorher:Math.round(O.kiWoche.summe(k,k.tage)),ruhetage:T.filter(function(x){return !x.length;}).length,ruhetageVorher:T.filter(function(x){return !x.length;}).length}};
  }
  O.kiEinheit={briefing:briefing,auswertung:auswertung,merkeStand:merkeStand,standVon:standVon,rueck:rueck,speichereRueck:speichereRueck,loescheRueck:loescheRueck,leichter:leichter,hauptziel:hauptziel,wann:wann,vorgabe:vorgabe,lager:lager,nachbar:nachbar,woche:woche,_leeren:function(){memo={};}};
})(window);
