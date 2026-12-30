/* ORVIA · KI · Verbindung zum Wochenplan
   Liest die angezeigte Woche, baut den Rechenkontext aus den vorhandenen Regeln der App und speichert eine bestätigte Fassung.
   Eine bestätigte Woche ist ein Plan im vorhandenen Format (js/plan-domain.js): Ausgangswoche plus Änderungen mit Grund.
   Mit kanonischem Planmodell liegt sie in user_week_plans, sonst am Profil. Nie beides. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{};if(typeof document==='undefined')return;
  function P(){return typeof PROFILE!=='undefined'?PROFILE:null;}
  function kopie(x){return x==null?x:JSON.parse(JSON.stringify(x));}
  /* Ohne eigene Wahl: im Teststand an, in der veröffentlichten Fassung aus. Einschalten: Plan oder Basecamp > ORVIA Assistent */
  function an(){var t=!!(root.ORVIA_FASSUNG&&root.ORVIA_FASSUNG.test);try{var w=localStorage.getItem('orvia_flag_kiDialog');return w===null?t:w!=='0';}catch(e){return t;}}
  function off(montag){var a=O.kiSprache.montag(todayStr());return Math.round((Date.parse(montag+'T12:00Z')-Date.parse(a+'T12:00Z'))/6048e5);}
  function schluessel(o){return gmWeekKeyForOffset(o);}
  function kanon(){return typeof gmCanonPlanOn==='function'&&gmCanonPlanOn();}
  function fest(p){return !!(p&&p.baseline&&p.baseline.bestaetigt);}
  /** Bestätigter Plan einer Woche oder null */
  function dok(o){var k=schluessel(o),p=null;if(!k)return null;
    if(kanon())p=o===0?(_gmCanonPlan.weekKey===k?_gmCanonPlan.plan:null):(Object.prototype.hasOwnProperty.call(_gmWeekCache,k)?_gmWeekCache[k]:null);
    else{var W=P()&&P().wochenplaene;p=W&&W[k]||null;}
    return fest(p)?p:null;}
  var memo={};
  function tage(o){var p=dok(o);if(!p)return null;var s=p.weekKey+'|'+p.revision+'|'+(p.overrides||[]).length;if(!memo[o]||memo[o].s!==s)memo[o]={s:s,t:O.planDomain.effectiveSessions(p).days};return kopie(memo[o].t);}
  /** Minutengrenzen der bestätigten Woche. Sie gelten vor der allgemeinen Zeit je Wochentag. */
  function grenzen(o){var p=dok(o),V=p&&p.baseline.vorgaben;if(!V)return null;return V.grenzen||null;}
  function speichere(o,plan){var k=schluessel(o);
    if(kanon()){var repo=gmCanonPlanRepo();if(o===0){_gmCanonPlan.plan=plan;_gmCanonPlan.weekKey=k;}else _gmWeekCache[k]=plan;return Promise.resolve(repo.save(plan)).then(function(r){return !r||r.success||r.sync_status==='pending'||(r.error&&/no_session|no_client/.test(r.error.code||''))?{ok:true,wartet:!(r&&r.success)}:{ok:false,grund:r.error&&r.error.message};});}
    var p=P(),W=Object.assign({},p.wochenplaene||{});if(plan)W[k]=plan;else delete W[k];Object.keys(W).sort().slice(0,-8).forEach(function(x){delete W[x];});p.wochenplaene=W;
    p.updatedAt=new Date().toISOString();try{saveProfile();}catch(e){return Promise.resolve({ok:false,grund:'speichern'});}
    var da=null;try{da=JSON.parse(localStorage.getItem('orvia_profile_v1')||'null');}catch(e){}   /* nachsehen, ob es wirklich liegt */
    return Promise.resolve(da&&(!plan||(da.wochenplaene&&da.wochenplaene[k]&&da.wochenplaene[k].revision===plan.revision))?{ok:true}:{ok:false,grund:'speicher_voll'});}
  /* ---- Kontext */
  var ERSATZ={Gym:60,Laufen:45,Rad:60,Schwimmen:45,'Mobilität':20};
  function minuten(e,o){var m=null;try{m=O.trainingTools._minuten(e,o);}catch(x){}return m!=null?m:null;}
  function kontext(o){
    var T=O.trainingTools,cfg=O.profileModel.effectiveTrainingConfig(P()),c=T._ctx(cfg),D=O.weekPlanDesigner,mo=O.kiSprache.plus(O.kiSprache.montag(todayStr()),7*o),woche=O.kiSprache.wocheVon(mo),heute=todayStr();
    var sicht=gmPlanForOffset(o),tg=(sicht.days||[]).map(function(d,i){return (d||[]).map(function(e){return einfrieren(e,o);});}),links={};try{links=_linkedOccs()||{};}catch(e){}
    var X=P().timeDays||{},G=O.kiGedaechtnis,fc=P().availability&&P().availability.days||{},K=['mo','di','mi','do','fr','sa','so'],geschaetzt={};
    var mm=function(e){var m=minuten(e,o);if(m==null){geschaetzt[e.id]=1;return ERSATZ[e.t]||45;}return m;};
    var hatTage=(cfg.availableDayIdx||[]).length>0;
    return {offset:o,woche:woche,tage:tg,herkunft:sicht.provenance,minuten:mm,geschaetzt:geschaetzt,
      kuerzen:function(e,n){var s=T._kuerzen(e,n,o);return Object.assign({},s,{gekuerzt:{von:Math.round(mm(e)),auf:n}});},
      mindest:function(e){return O.timeFit.mindest(T._art(e));},art:T._art,
      regeln:function(t){return O.weekWishes.rules(t,{wishes:[]});},
      vorgaben:{},long:null,
      fenster:woche.map(function(d,i){var f=G.fenster(d,i),b=((fc[K[i]]||{}).fixedCommitments||[]).filter(function(x){return x&&x.startTime&&x.durationMinutes;}).map(function(x){var a=x.startTime.split(':');return [+a[0]*60+ +a[1],+a[0]*60+ +a[1]+x.durationMinutes];});
        if(f&&b.length){var n=[];f.forEach(function(x){var s=[x];b.forEach(function(y){var q=[];s.forEach(function(z){if(y[1]<=z[0]||y[0]>=z[1])q.push(z);else{if(y[0]>z[0])q.push([z[0],y[0]]);if(y[1]<z[1])q.push([y[1],z[1]]);}});s=q;});n=n.concat(s);});return n;}return f;}),
      grenze:woche.map(function(d,i){return X[d]>0?X[d]:G.grenze(d,i)||c.maxMin[i]||null;}),
      aus:woche.map(function(d,i){return X[d]===0||G.aus(d,i)||(d<heute)||(hatTage&&!!c.off[i]&&!tg[i].length);}),
      hoechst:c.cap.map(function(n,i){return Math.max(n||1,tg[i].length,1);}),
      fest:function(e,i){var d=woche[i];return d<heute||!!e.race||!!e.fixed||!!e.locked||!!links['po:'+d+':'+e.id]||(!!e.absenceAdjusted);},
      hart:function(e){return D.isHard(e)&&!D.isLong(e);},lang:function(e){return D.isLong(e);},
      davor:rand(o-1,6),danach:rand(o+1,0),stand:stand(o,tg,links)};
  }
  function rand(o,i){try{return (gmPlanForOffset(o).days||[])[i]||[];}catch(e){return [];}}
  function stand(o,tg,links){var p=dok(o),s=JSON.stringify([tg,p&&p.revision,P().timeDays||{},links,todayStr(),((P().goals)||[]).map(function(g){return [g.id,g.updatedAt];})]),h=5381;for(var i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h.toString(36)+s.length;}
  /* Umfang festhalten, wie er angezeigt wird. Sonst rechnet die nächste Ansicht ihn neu aus. */
  function einfrieren(e,o){var n=kopie(e);delete n.fit;if(n.t==='Laufen'&&!n.race&&!(n.fitKm>0)){var k=null;try{k=runUnitKm(e,o);}catch(x){}if(k>0)n.fitKm=k;}return n;}
  function gleich(a,b){var f=function(T){return T.map(function(d){return d.map(function(e){return [e.id,e.t,e.l,e.fitKm||null,e.d||null];});});};return JSON.stringify(f(a))===JSON.stringify(f(b));}
  /** Genau die geprüfte Fassung übernehmen. v: Variante aus kiWoche.plane, k: Kontext der Vorschau. */
  function uebernimm(z,v,k,id){
    var o=off(z.woche[0]),jetzt=kontext(o),alt=dok(o),nun=new Date(typeof orviaNowMs==='function'?orviaNowMs():Date.now()).toISOString();
    if(alt&&(alt.history||[]).some(function(h){return h.detail&&h.detail.vorschlag===id;}))return Promise.resolve({ok:true,schon:true});
    if(jetzt.stand!==k.stand)return Promise.resolve({ok:false,grund:'veraltet'});
    if(v.tage.some(function(d,i){return z.woche[i]<todayStr()&&JSON.stringify(d.map(function(e){return e.id;}))!==JSON.stringify(jetzt.tage[i].map(function(e){return e.id;}));}))return Promise.resolve({ok:false,grund:'vergangen'});
    var G=z.woche.map(function(d,i){var a=z.vorgaben[d];if(!a||a.offen||a.normal)return null;if(a.aus)return 0;var p=O.kiWoche.platz(Object.assign({},k,{vorgaben:z.vorgaben}),i),s=p.stuecke.filter(isFinite);return s.length?Math.round(s.reduce(function(x,y){return x+y;},0)):null;});
    var plan={planId:'wp:'+schluessel(o),weekKey:schluessel(o),revision:(alt?alt.revision:0)+1,
      baseline:{source:'manual_seed',engineVersion:null,generatedAt:nun,snapshotId:null,bestaetigt:nun,vorgaben:{grenzen:G,tage:kopie(z.vorgaben),long:z.long||null},sessions:[]},overrides:[],pendingConflicts:[],
      history:(alt?alt.history:[]).concat([{revision:(alt?alt.revision:0)+1,at:nun,reason:'woche_bestaetigt',detail:{vorschlag:id,vorher:alt?{baseline:kopie(alt.baseline),overrides:kopie(alt.overrides)}:null,aenderungen:kopie(v.aenderungen)}}]).slice(-8)};
    jetzt.tage.forEach(function(d,i){d.forEach(function(e){var x=kopie(e);x.wz=1;plan.baseline.sessions.push({sessionId:e.id,dayIndex:i,session:x});});});
    var n=0,PD=O.planDomain,neu={};v.tage.forEach(function(d,i){d.forEach(function(e){neu[e.id]={i:i,e:e};});});
    for(var bi=0;bi<plan.baseline.sessions.length;bi++){var b=plan.baseline.sessions[bi],x=neu[b.sessionId],z2=nun.slice(0,-1)+String(n).padStart(3,'0')+'Z',L=[];
      if(!x)L.push({type:'skip'});else{if(x.i!==b.dayIndex)L.push({type:'move',dayIndex:x.i});if(JSON.stringify([x.e.d,x.e.fitKm,x.e.l,x.e.kind])!==JSON.stringify([b.session.d,b.session.fitKm,b.session.l,b.session.kind]))L.push({type:'replace',session:Object.assign(kopie(x.e),{wz:1})});}
      for(var li=0;li<L.length;li++){n++;var r=PD.applyOverride(plan,Object.assign({overrideId:'ov:ki:'+id+':'+n,sessionId:b.sessionId,reason:'woche_bestaetigt',createdAt:z2},L[li]));if(r.error)return Promise.resolve({ok:false,grund:r.error});plan=r.plan;}}
    if(PD.validatePlan(plan).length)return Promise.resolve({ok:false,grund:'ungueltig'});
    var vorher=kopie(alt);
    return speichere(o,plan).then(function(r){
      memo={};if(!r.ok){return speichere(o,vorher||null).then(function(){memo={};return r;});}
      neuZeichnen(o);var da=gmPlanForOffset(o).days.map(function(d){return d.map(function(e){return einfrieren(e,o);});});
      /* Prüfen, dass die Ansicht genau der Vorschau entspricht. Sonst zurück auf den alten Stand. */
      if(!gleich(da,v.tage)&&!(o===0)){console.warn('[ORVIA] Anzeige weicht von der Vorschau ab');return speichere(o,vorher||null).then(function(){memo={};neuZeichnen(o);return {ok:false,grund:'abweichung'};});}
      try{root.dispatchEvent(new CustomEvent('orvia:week-plan-loaded',{detail:{weekKey:plan.weekKey}}));}catch(e){}
      return {ok:true,wartet:r.wartet,revision:plan.revision};});
  }
  /** Letzte Übernahme dieser Woche zurücknehmen. Aktivitäten sind davon nie betroffen. */
  function ruecknahme(o){
    var p=dok(o);if(!p)return Promise.resolve({ok:false,grund:'nichts'});var h=p.history.filter(function(x){return x.reason==='woche_bestaetigt'&&!x.zurueck;}).pop();if(!h)return Promise.resolve({ok:false,grund:'nichts'});
    var nun=new Date().toISOString(),links={};try{links=_linkedOccs()||{};}catch(e){}var woche=O.kiSprache.wocheVon(O.kiSprache.plus(O.kiSprache.montag(todayStr()),7*o));
    /* Eine schon ausgeführte Einheit bleibt an ihrem Tag */
    var jetzt=O.planDomain.effectiveSessions(p),fertig=jetzt.sessions.filter(function(e){return links['po:'+woche[e.dayIndex]+':'+e.sessionId];});
    var v=h.detail&&h.detail.vorher,n=kopie(p);n.revision=p.revision+1;if(v){n.baseline=kopie(v.baseline);n.overrides=kopie(v.overrides);}else if(fertig.length){n.overrides=[];}
    n.history=p.history.map(function(x){return x===h?Object.assign({},x,{zurueck:nun}):x;}).concat([{revision:n.revision,at:nun,reason:'woche_zurueck',detail:{vorschlag:h.detail&&h.detail.vorschlag}}]).slice(-8);
    fertig.forEach(function(e,i){var r=O.planDomain.applyOverride(n,{type:'move',overrideId:'ov:ki:fertig:'+i,sessionId:e.sessionId,dayIndex:e.dayIndex,reason:'bereits_ausgefuehrt',createdAt:nun});if(!r.error)n=r.plan;});
    var leer=!v&&!fertig.length;if(leer&&!kanon())n=null;else if(leer){n.baseline={source:'manual_seed',engineVersion:null,generatedAt:nun,snapshotId:null,sessions:[]};n.overrides=[];}
    return speichere(o,n).then(function(r){memo={};neuZeichnen(o);return Object.assign({behalten:fertig.length},r);});
  }
  /** Änderung aus dem vorhandenen Wochenplan-Editor in die bestätigte Woche übernehmen */
  function ausEditor(o,tageNeu){var p=dok(o);if(!p)return false;var PD=O.planDomain,nun=new Date().toISOString(),L=PD.diffEditedDays(PD.effectiveSessions(p),tageNeu,{now:nun,reason:'user_manual'}),n=p;L.forEach(function(x){var r=PD.applyOverride(n,x);if(!r.error)n=r.plan;});n=kopie(n);n.revision=p.revision+1;speichere(o,n);memo={};return true;}
  function loeseAlle(){var p=P();if(p)delete p.wochenplaene;memo={};}
  function neuZeichnen(o){try{if(typeof _runWeekMemo!=='undefined')_runWeekMemo=null;}catch(e){}['renderGMPlan','renderWeekPlan','renderDay'].forEach(function(f){try{if(typeof root[f]==='function')root[f]();}catch(e){}});try{O.mitteilungen&&O.mitteilungen.plane&&O.mitteilungen.plane();}catch(e){}}
  O.kiPlan={an:an,off:off,dok:dok,tage:tage,grenzen:grenzen,kontext:kontext,uebernimm:uebernimm,ruecknahme:ruecknahme,ausEditor:ausEditor,loeseAlle:loeseAlle,minuten:minuten,neuZeichnen:neuZeichnen};
})(window);
