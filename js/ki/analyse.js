/* ORVIA · KI · Auswertung einer Einheit
   Vergleicht Vorgabe und Ausführung, findet vergleichbare frühere Einheiten und nennt, was sich daraus sagen lässt und was nicht.
   Alle Zahlen entstehen hier aus den Messwerten. Sätze verweisen auf Fakten (F), Fakten auf ihre Quelle.
   werte(a, {frueher, soll, naechste, rueck, ziel, heute, woche}) → Auswertung
   REIN: kein DOM, keine Uhr, kein Speicher. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  function num(v){return typeof v==='number'&&isFinite(v)?v:null;}function obj(v){return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}
  function median(L){var s=L.slice().sort(function(a,b){return a-b;}),n=s.length;return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null;}
  function mittel(L){return L.length?L.reduce(function(a,b){return a+b;},0)/L.length:null;}
  function streu(L){var m=mittel(L);return L.length?Math.sqrt(mittel(L.map(function(x){return (x-m)*(x-m);}))):null;}
  function tempo(s){if(!(s>0))return '–';s=Math.round(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
  function komma(n,k){return (Math.round(n*Math.pow(10,k||0))/Math.pow(10,k||0)).toLocaleString('de-DE',{maximumFractionDigits:k||0});}
  function dauer(s){var m=Math.round(s/60);return m>=100?Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min':m+' min';}
  function tag(d){return +d.slice(8,10)+'.'+ +d.slice(5,7)+'.';}
  var FAM={running:'lauf',trail_running:'lauf',cycling:'rad',swimming:'schwimm',gym:'kraft',strength:'kraft',strength_training:'kraft'};
  /** Aktivität in eine einheitliche Form bringen. Nur wirksame, vorhandene Werte. Fehlend bleibt null. */
  function lese(a){
    var s=obj(a.summary),m=obj(a.metrics),g=obj(m.garmin),st=obj(m.streams),sm=obj(m.stream_meta),t=Array.isArray(st.time)?st.time:null,ok=function(r){return Array.isArray(r)&&t&&r.length===t.length?r:null;};
    var km=num(s.distanceKm),dm=num(s.distanceM);if(dm==null)dm=num(s.distance_m);if(dm==null&&km!=null)dm=km*1000;
    var hr=ok(st.heart_rate),Q=[];if(hr)Q.push({id:'heart_rate',name:(obj(sm.heart_rate).source_label)||'importierter Pulskanal',reihe:hr});
    Object.keys(st).forEach(function(k){if(/^heart_rate_/.test(k)&&ok(st[k]))Q.push({id:k,name:obj(sm[k]).source_label||k.slice(11),reihe:st[k]});});
    var R=(Array.isArray(m.splits)?m.splits:[]).map(function(r,i){r=obj(r);return {i:i,sec:num(r.duration)!=null?num(r.duration):num(r.elapsedDuration)!=null?num(r.elapsedDuration):num(r.movingDuration),m:num(r.distance)!=null?num(r.distance):num(r.distanceInMeters),hf:num(r.averageHR)!=null?num(r.averageHR):num(r.avgHr),w:num(r.averagePower),kad:num(r.averageBikeCadence)!=null?num(r.averageBikeCadence):num(r.averageRunCadence),art:r.intensityType||r.type||null,zug:r.swimStroke||null};});
    return {id:a.id||a.clientRecordId,datum:String(a.startedAt||'').slice(0,10),start:a.startedAt||null,sport:a.sportId,fam:FAM[a.sportId]||'andere',titel:s.name||a.title||a.name||null,
      aktiv:num(a.durationSeconds),bewegt:num(g.moving_duration_s),gesamt:num(g.elapsed_duration_s),meter:dm,hf:a.hrExcluded?null:num(s.avgHr),hfAus:!!a.hrExcluded,watt:num(s.avgPowerW)!=null?num(s.avgPowerW):num(m.avg_power_w),np:num(s.normPowerW)!=null?num(s.normPowerW):num(m.norm_power_w),kad:num(m.avg_cadence),
      rpe:num(s.rpe),hoehe:num(s.elevationM),umfeld:m.environment||null,becken:num(m.poolLengthM),rennen:!!(m.is_race||s.isRace||/race|wettkampf/i.test(String(m.event_type||''))),art:m.runKind||m.kind||null,geraet:g.device||m.device||null,quelle:a.source||null,
      t:t,hr:a.hrExcluded?null:hr,v:ok(st.speed),d:ok(st.distance),h:ok(st.elevation),p:ok(st.power),k:ok(st.cadence),pulse:Q,runden:R,saetze:Array.isArray(a.workoutSnapshot)?a.workoutSnapshot:null,verworfen:a.status==='planned'||a.status==='active'};
  }
  function indoor(x){return /indoor|treadmill|laufband|rolle|trainer|virtual/i.test(String(x.umfeld||'')+' '+String(x.titel||''));}
  function umfeld(x){return x.fam==='schwimm'?(/open/i.test(x.umfeld||'')||/freiwasser/i.test(x.titel||'')?'Freiwasser':'Becken'):indoor(x)?(x.fam==='lauf'?'Laufband':/virtual/i.test(x.umfeld||'')?'virtuelle Strecke':'Rolle'):x.umfeld||x.d||x.h?'draußen':'unbekannt';}
  function absicht(x,soll){var s=((soll&&(soll.kind||'')+' '+(soll.l||''))||'')+' '+(x.art||'')+' '+(x.titel||'');return /interval|vo2|\d ?[x×] ?\d/i.test(s)?'intervalle':/tempo|schwelle|threshold/i.test(s)?'tempo':/long|lang/i.test(s)?'lang':/easy|locker|z2|grundlage|recovery|regener/i.test(s)?'locker':'offen';}
  /** Mittelwerte eines Zeitfensters. Lücken über 15 s zählen nicht als gemessen. */
  function fenster(x,von,bis){
    var t=x.t,i0=-1,i1=-1;for(var i=0;i<t.length;i++){if(i0<0&&t[i]>=von)i0=i;if(t[i]<=bis)i1=i;}if(i0<0||i1<=i0)return null;
    var gemessen=0,hs=0,hw=0,ps=0,pw=0,ks=0,kw=0,stueck=[],gm=null,vor=null;
    for(i=i0+1;i<=i1;i++){var dt=t[i]-t[i-1];if(dt<=0||dt>15){continue;}gemessen+=dt;if(x.hr&&num(x.hr[i])>40){hs+=x.hr[i]*dt;hw+=dt;}if(x.p&&num(x.p[i])!=null){ps+=x.p[i]*dt;pw+=dt;}if(x.k&&num(x.k[i])>0){ks+=x.k[i]*dt;kw+=dt;}}
    var L=bis-von,weg=null;if(x.d&&num(x.d[i0])!=null&&num(x.d[i1])!=null)weg=x.d[i1]-x.d[i0];
    for(var b=von;b+60<=bis+1;b+=60){var a0=null,a1=null;for(i=i0;i<=i1;i++){if(t[i]>=b&&a0==null)a0=i;if(t[i]<=b+60)a1=i;}if(a0!=null&&a1>a0){var dtt=t[a1]-t[a0];if(x.fam!=='rad'&&x.d&&x.d[a1]-x.d[a0]>30)stueck.push(dtt/((x.d[a1]-x.d[a0])/1000));if(x.p){var q=[];for(i=a0;i<=a1;i++)if(num(x.p[i])!=null)q.push(x.p[i]);if(x.fam==='rad')stueck.push(mittel(q));}}}
    var hoch=0,runter=0;if(x.h){for(i=i0+1;i<=i1;i++){var dh=x.h[i]-x.h[i-1];if(num(dh)!=null){if(dh>0)hoch+=dh;else runter-=dh;}}}
    return {von:von,bis:bis,sec:L,abdeckung:gemessen/L,hf:hw>L*.5?hs/hw:null,hfAbdeckung:hw/L,watt:pw>L*.5?ps/pw:null,kad:kw>L*.5?ks/kw:null,meter:weg,pace:weg>100?L/(weg/1000):null,streu:x.fam==='rad'?null:streu(stueck),streuWatt:x.fam==='rad'?streu(stueck):null,hoch:hoch,runter:runter};
  }
  function eben(f){return !f.meter||((f.hoch+f.runter)/(f.meter/1000))<14;}
  /** Gleichmäßigster ebener Abschnitt */
  function ruhig(x){
    if(!x.t||(!x.d&&!x.p))return null;var ende=x.t[x.t.length-1],best=null,D=[1200,900,600,480];
    for(var i=0;i<D.length;i++){if(ende<D[i]+240)continue;for(var v=180;v+D[i]<=ende-30;v+=60){var f=fenster(x,v,v+D[i]);if(!f||f.abdeckung<.95)continue;var s=x.fam==='rad'?(f.streuWatt!=null&&f.watt?f.streuWatt/f.watt:null):(f.streu!=null&&f.pace?f.streu/f.pace:null);if(s==null||s>(x.fam==='rad'?.09:.035)||(x.fam!=='rad'&&!eben(f)))continue;if(!best||s<best.s-1e-6)best={s:s,f:f};}if(best)return best.f;}
    return null;
  }
  /** Ähnlichster Abschnitt gleicher Länge in einer früheren Einheit: gleiches Tempo oder gleiche Leistung */
  function passend(x,z,fam){
    if(!x.t)return null;var ende=x.t[x.t.length-1],best=null;for(var v=120;v+z.sec<=ende+1;v+=60){var f=fenster(x,v,v+z.sec);if(!f||f.abdeckung<.95||f.hf==null||f.hfAbdeckung<.9)continue;
      var ab=fam==='rad'?(f.watt!=null&&z.watt?Math.abs(f.watt/z.watt-1):9):(f.pace!=null?Math.abs(f.pace/z.pace-1):9);if(ab>(fam==='rad'?.05:.02))continue;if(fam!=='rad'&&(!eben(f)||f.streu/f.pace>.05))continue;var s=ab*10+Math.abs(v-z.von)/3600;if(!best||s<best.s)best={s:s,f:f};}
    return best&&best.f;
  }
  function auswahl(x,L,soll){
    var aus=[],raus={},drin=[],ab=absicht(x,soll),nein=function(y,g){raus[g]=(raus[g]||0)+1;aus.push({id:y.id,datum:y.datum,grund:g});};
    var ges={};L.forEach(function(a){var y=a.lauf||lese(a);if(y.id===x.id||y.verworfen||y.fam!==x.fam)return;
      if(!y.start||!x.start||Date.parse(y.start)>=Date.parse(x.start)-60e3){if(y.start&&x.start&&Math.abs(Date.parse(y.start)-Date.parse(x.start))<60e3)nein(y,'doppelt');return;}
      var k=Math.round(Date.parse(y.start)/12e4)+'|'+y.sport;if(ges[k]){nein(y,'doppelt');return;}ges[k]=1;
      if((Date.parse(x.start)-Date.parse(y.start))/864e5>120)return nein(y,'älter als 120 Tage');
      if(y.rennen!==x.rennen)return nein(y,'Wettkampf');
      var ux=umfeld(x),uy=umfeld(y);if(ux!==uy&&ux!=='unbekannt'&&uy!=='unbekannt')return nein(y,'andere Umgebung ('+uy+')');
      if(x.fam==='schwimm'&&x.becken&&y.becken&&x.becken!==y.becken)return nein(y,'andere Beckenlänge');
      var ay=absicht(y,a.soll);if(ab!=='offen'&&ay!=='offen'&&ay!==ab)return nein(y,'anderer Zweck ('+ay+')');
      if(x.fam!=='kraft'){if(!y.aktiv||!x.aktiv||y.aktiv/x.aktiv<.55||y.aktiv/x.aktiv>1.8)return nein(y,'andere Dauer');
        if(x.fam!=='schwimm'&&x.meter&&y.meter&&x.hoehe!=null&&y.hoehe!=null&&Math.abs(x.hoehe/(x.meter/1000)-y.hoehe/(y.meter/1000))>12)return nein(y,'anderes Höhenprofil');}
      drin.push({y:y,s:Math.abs(Math.log((y.aktiv||1)/(x.aktiv||1)))*2+(Date.parse(x.start)-Date.parse(y.start))/864e5/60+(x.geraet&&y.geraet&&x.geraet!==y.geraet?.5:0)});});
    drin.sort(function(a,b){return a.s-b.s;});return {drin:drin.map(function(q){return q.y;}),ausgeschlossen:aus,gruende:raus,absicht:ab};
  }
  /** Zwei Pulsquellen im selben Zeitraum: gemeinsame Abdeckung, typische Abweichung. Es wird weder gemittelt noch gewählt. */
  function sensor(x){
    if(x.pulse.length<2)return x.pulse.length===1?{kanaele:1}:{kanaele:0};var a=x.pulse[0],b=x.pulse[1],t=x.t,D=[],A=[],B=[],sek=0;
    for(var i=1;i<t.length;i++){var p=num(a.reihe[i]),q=num(b.reihe[i]),dt=t[i]-t[i-1];if(p>40&&q>40&&dt>0&&dt<=15){D.push(Math.abs(p-q));A.push(p);B.push(q);sek+=dt;}}
    if(sek<300)return {kanaele:2,gemeinsam:sek,konflikt:false,zuKurz:true};var s=function(L){L=L.slice().sort(function(x,y){return x-y;});return [Math.round(L[Math.floor(L.length*.03)]),Math.round(L[Math.min(L.length-1,Math.floor(L.length*.97))])];},m=median(D);
    return {kanaele:2,gemeinsam:sek,konflikt:m>=10,abweichung:Math.round(m),a:{name:a.name,bereich:s(A)},b:{name:b.name,bereich:s(B)}};
  }
  function schwimmserien(x){
    var L=x.runden.filter(function(r){return r.m>=25&&r.sec>0&&!/rest|pause/i.test(r.art||'');}),P=x.runden.filter(function(r){return /rest|pause/i.test(r.art||'')||(!(r.m>0)&&r.sec>0);}),g={};
    L.forEach(function(r){var k=Math.round(r.m)+(r.zug?'|'+r.zug:'');(g[k]=g[k]||[]).push(r);});Object.keys(g).forEach(function(k){var md=median(g[k].map(function(r){return r.sec/r.m;}));g[k]=g[k].filter(function(r){return Math.abs(r.sec/r.m/md-1)<=.1;});});var K=Object.keys(g).filter(function(k){return g[k].length>=3;}).sort(function(a,b){return g[b].length*parseInt(b)-g[a].length*parseInt(a);})[0];
    return {pause:P.reduce(function(s,r){return s+r.sec;},0),schwimmzeit:L.reduce(function(s,r){return s+r.sec;},0),meter:L.reduce(function(s,r){return s+r.m;},0),serie:K?{anzahl:g[K].length,meter:parseInt(K),zug:K.split('|')[1]||null,je100:g[K].map(function(r){return r.sec/(r.m/100);})}:null};
  }
  function kraft(x){
    var U=(x.saetze||[]).map(function(u){var S=(u.sets||[]).filter(function(s){return s&&s.done!==false;}).map(function(s){return {kg:num(s.weightKg)!=null?num(s.weightKg):num(s.weight),wdh:num(s.reps),rir:num(s.rir),rpe:num(s.rpe),warm:!!(s.warmup||/warm/i.test(s.type||s.setType||''))};});var A=S.filter(function(s){return !s.warm&&s.wdh>0;});
      return {id:u.exerciseId||u.id||u.name,name:u.name||u.exerciseName||u.exerciseId,variante:u.variant||null,geraet:u.equipment||null,arbeit:A,warm:S.length-A.length,volumen:A.reduce(function(s,q){return s+(q.kg||0)*q.wdh;},0),top:A.filter(function(q){return q.kg>0;}).sort(function(a,b){return b.kg-a.kg||b.wdh-a.wdh;})[0]||null};}).filter(function(u){return u.arbeit.length;});
    return {uebungen:U,saetze:U.reduce(function(s,u){return s+u.arbeit.length;},0),volumen:U.reduce(function(s,u){return s+u.volumen;},0)};
  }
  function vz(n,k){return n>0?'+'+komma(n,k):n<0?'−'+komma(-n,k):'±0';}
  var KS={lauf:'Lauf',rad:'Radfahrt',schwimm:'Schwimmeinheit',kraft:'Krafteinheit',andere:'Einheit'};
  function werte(a,k){
    k=k||{};var x=lese(a),soll=k.soll||null,F={},n=0,luecken=[],rechen=[],E=[],R=k.rueck||null,rpe=R&&R.rpe!=null?R.rpe:x.rpe;
    var f=function(id,wert,einheit,text,herkunft,quelle){F[id]={id:id,wert:wert,einheit:einheit,text:text,herkunft:herkunft,quelle:quelle||{art:'aktivitaet',id:x.id}};return F[id];};
    var S=sensor(x),pulsOk=!S.konflikt&&!x.hfAus;
    if(x.aktiv!=null)f('dauer',x.aktiv,'s',dauer(x.aktiv),'gemessen');if(x.gesamt!=null&&x.gesamt>x.aktiv+20)f('gesamt',x.gesamt,'s',dauer(x.gesamt),'gemessen');
    if(x.meter!=null)f('distanz',x.meter,'m',x.fam==='schwimm'?komma(x.meter)+' m':komma(x.meter/1000,2)+' km','gemessen');
    if(x.fam==='lauf'&&x.meter>200&&x.aktiv){f('pace',Math.round(x.aktiv/(x.meter/1000)),'s/km',tempo(x.aktiv/(x.meter/1000))+' min/km','berechnet');rechen.push('Durchschnittstempo: '+tempo(x.aktiv)+' min aktive Zeit ÷ '+komma(x.meter/1000,2)+' km = '+tempo(x.aktiv/(x.meter/1000))+' min/km.');}
    if(x.fam==='schwimm'&&x.meter>=50&&x.aktiv){var sw=schwimmserien(x),zeit=sw.schwimmzeit>0&&Math.abs(sw.meter-x.meter)<x.meter*.06?sw.schwimmzeit:null;if(zeit){f('je100',Math.round(zeit/(x.meter/100)),'s/100m',tempo(zeit/(x.meter/100))+' min/100 m','berechnet');rechen.push('Tempo: '+tempo(zeit)+' min Schwimmzeit ohne Pausen ÷ '+komma(x.meter)+' m.');}}
    if(pulsOk&&x.hf!=null)f('puls',Math.round(x.hf),'bpm',Math.round(x.hf)+' bpm','gemessen');if(x.watt!=null)f('watt',Math.round(x.watt),'W',Math.round(x.watt)+' W','gemessen');if(rpe!=null)f('rpe',rpe,'/10',rpe+' von 10','selbst angegeben');
    /* ---- Soll gegen Ist */
    var SI=[],umfang=null;
    if(soll){if(soll.minuten>0&&x.aktiv!=null){var dm=x.aktiv/60-soll.minuten;umfang=Math.abs(dm)<=Math.max(5,soll.minuten*.1)?'passt':dm>0?'mehr':'weniger';f('soll_dauer',soll.minuten,'min',Math.round(soll.minuten)+' min',soll.geschaetzt?'geschätzt':'geplant',{art:'plan',id:soll.occ});f('dauer_diff',Math.round(dm*60),'s',vz(Math.round(dm))+' min','berechnet');SI.push({name:'Dauer',soll:Math.round(soll.minuten)+' min',ist:dauer(x.aktiv),diff:vz(Math.round(dm))+' min',ok:umfang==='passt'});}
      if(soll.km>0&&x.meter!=null){var dk=x.meter/1000-soll.km;SI.push({name:'Distanz',soll:(soll.kmCa?'ca. ':'')+komma(soll.km,1)+' km',ist:komma(x.meter/1000,2)+' km',diff:(dk>=0?'+':'−')+komma(Math.abs(dk),1)+' km',ok:Math.abs(dk)<=Math.max(.5,soll.km*.1)});if(umfang==null)umfang=Math.abs(dk)<=Math.max(.5,soll.km*.1)?'passt':dk>0?'mehr':'weniger';}
      if(soll.meter>0&&x.meter!=null){var dq=x.meter-soll.meter;SI.push({name:'Strecke',soll:komma(soll.meter)+' m',ist:komma(x.meter)+' m',diff:(dq>=0?'+':'−')+komma(Math.abs(dq))+' m',ok:Math.abs(dq)<=soll.meter*.1});if(umfang==null)umfang=Math.abs(dq)<=soll.meter*.1?'passt':dq>0?'mehr':'weniger';}
      if(soll.puls&&F.puls)SI.push({name:'Puls im Schnitt',soll:soll.puls[0]+'–'+soll.puls[1]+' bpm',ist:F.puls.text,diff:F.puls.wert>soll.puls[1]?'+'+(F.puls.wert-soll.puls[1]):F.puls.wert<soll.puls[0]?'−'+(soll.puls[0]-F.puls.wert):'im Bereich',ok:F.puls.wert<=soll.puls[1]&&F.puls.wert>=soll.puls[0]-15});
      if(soll.rpe&&rpe!=null)SI.push({name:'Anstrengung',soll:soll.rpe[0]+'–'+soll.rpe[1]+' von 10',ist:rpe+' von 10',diff:rpe>soll.rpe[1]?'+'+(rpe-soll.rpe[1]):rpe<soll.rpe[0]?'−'+(soll.rpe[0]-rpe):'im Bereich',ok:rpe<=soll.rpe[1]});
      if(soll.watt&&x.runden.length){var ab=x.runden.filter(function(r){return r.w!=null&&r.sec>=120;}).sort(function(p,q){return q.w-p.w;}).slice(0,soll.reps||1);if(ab.length===(soll.reps||1)){var tr=ab.filter(function(r){return r.w>=soll.watt[0]*.97&&r.w<=soll.watt[1]*1.03;}).length;SI.push({name:'Leistung je Abschnitt',soll:soll.watt[0]+'–'+soll.watt[1]+' W',ist:tr+' von '+ab.length+' im Bereich',diff:'',ok:tr===ab.length});}}}
    /* ---- Vergleich */
    var V={art:'keiner',referenzen:[],gruende:{},ausgeschlossen:[]},w=x.fam==='kraft'?null:auswahl(x,k.frueher||[],soll),Z=(x.fam==='lauf'||x.fam==='rad')?ruhig(x):null;
    if(w){V.gruende=w.gruende;V.ausgeschlossen=w.ausgeschlossen;}
    if(Z){f('abschnitt',Z.sec,'s',dauer(Z.sec),'berechnet',{art:'abschnitt',id:x.id,von:Z.von,bis:Z.bis});
      if(x.fam==='lauf')f('abschnitt_pace',Math.round(Z.pace),'s/km',tempo(Z.pace)+' min/km','berechnet',F.abschnitt.quelle);else if(Z.watt)f('abschnitt_watt',Math.round(Z.watt),'W',Math.round(Z.watt)+' W','gemessen',F.abschnitt.quelle);
      if(pulsOk&&Z.hf!=null&&Z.hfAbdeckung>=.9){f('abschnitt_puls',Math.round(Z.hf),'bpm',Math.round(Z.hf)+' bpm','gemessen',F.abschnitt.quelle);
        var ref=[];w.drin.forEach(function(y){if(ref.length>=5||(y.pulse.length>1&&sensor(y).konflikt)||y.hfAus)return;var p=passend(y,Z,x.fam);if(p)ref.push({id:y.id,datum:y.datum,titel:y.titel,puls:Math.round(p.hf),pace:p.pace?Math.round(p.pace):null,watt:p.watt?Math.round(p.watt):null,von:p.von,bis:p.bis});});
        if(ref.length){var md=median(ref.map(function(r){return r.puls;})),df=Math.round(Z.hf)-md;V={art:ref.length>=3?'median':ref.length===1?'einzel':'zwei',referenzen:ref,gruende:w.gruende,ausgeschlossen:w.ausgeschlossen,wert:Math.round(Z.hf),median:md,differenz:df,groesse:'puls',bei:x.fam==='rad'?'gleicher Leistung':'gleichem Tempo',spanne:[Math.min.apply(null,ref.map(function(r){return r.puls;})),Math.max.apply(null,ref.map(function(r){return r.puls;}))]};
          f('ref_puls',md,'bpm',komma(md,1)+' bpm','berechnet',{art:'vergleich',ids:ref.map(function(r){return r.id;})});f('puls_diff',df,'bpm',(df>0?'+':df<0?'−':'±')+komma(Math.abs(df),1)+' bpm','berechnet',{art:'vergleich',ids:ref.map(function(r){return r.id;})});
          rechen.push('Vergleich: '+(ref.length>=3?'Median aus '+ref.map(function(r){return r.puls;}).join(', '):ref.length===1?'einzelner Vergleichswert '+md:'Mitte aus '+ref.map(function(r){return r.puls;}).join(' und '))+' = '+komma(md,1)+' bpm. Heute '+Math.round(Z.hf)+' bpm, Differenz '+(df>=0?'+':'−')+komma(Math.abs(df),1)+' bpm.');}}}
    if(x.fam==='schwimm'){var Q=schwimmserien(x);if(Q.serie){var j=Q.serie.je100;f('serie',Q.serie.anzahl,'×',Q.serie.anzahl+' × '+Q.serie.meter+' m','gemessen');f('serie_tempo',Math.round(mittel(j)),'s/100m',tempo(mittel(j))+' min/100 m','berechnet');f('serie_spanne',Math.round(Math.max.apply(null,j)-Math.min.apply(null,j)),'s',Math.round(Math.max.apply(null,j)-Math.min.apply(null,j))+' s','berechnet');
        var rs=[];w.drin.forEach(function(y){var q=schwimmserien(y).serie;if(q&&q.meter===Q.serie.meter&&(q.zug||null)===(Q.serie.zug||null)&&rs.length<5)rs.push({id:y.id,datum:y.datum,titel:y.titel,tempo:Math.round(mittel(q.je100))});});
        if(rs.length){var ms=median(rs.map(function(r){return r.tempo;})),d1=Math.round(mittel(j))-ms;V={art:rs.length>=3?'median':rs.length===1?'einzel':'zwei',referenzen:rs,gruende:w.gruende,ausgeschlossen:w.ausgeschlossen,wert:Math.round(mittel(j)),median:ms,differenz:d1,groesse:'tempo100',bei:'gleicher Serie'};f('ref_tempo',ms,'s/100m',tempo(ms)+' min/100 m','berechnet',{art:'vergleich',ids:rs.map(function(r){return r.id;})});f('tempo_diff',d1,'s',(d1>0?'+':d1<0?'−':'±')+Math.abs(Math.round(d1))+' s','berechnet',{art:'vergleich',ids:rs.map(function(r){return r.id;})});}}
      if(Q.pause>0)f('pause',Q.pause,'s',dauer(Q.pause)+' Pause','gemessen');}
    var KR=null;if(x.fam==='kraft'){KR=kraft(x);if(KR.uebungen.length){f('saetze',KR.saetze,'Sätze',KR.saetze+' Arbeitssätze','gemessen');if(KR.volumen>0)f('volumen',Math.round(KR.volumen),'kg',komma(KR.volumen)+' kg','berechnet');
        var alt=(k.frueher||[]).map(lese).filter(function(y){return y.fam==='kraft'&&y.start<x.start;}).sort(function(p,q){return p.start<q.start?1:-1;}).map(function(y){return {y:y,k:kraft(y)};}),vs=[];
        KR.uebungen.forEach(function(u){if(!u.top)return;for(var i=0;i<alt.length;i++){var o=alt[i].k.uebungen.filter(function(q){return q.id===u.id&&(q.variante||null)===(u.variante||null)&&(q.geraet||null)===(u.geraet||null)&&q.top;})[0];if(o){vs.push({uebung:u.name,heute:u.top,frueher:o.top,id:alt[i].y.id,datum:alt[i].y.datum});return;}}});
        V={art:vs.length?'uebungen':'keiner',uebungen:vs,referenzen:vs.map(function(v){return {id:v.id,datum:v.datum};}),gruende:{},ausgeschlossen:[]};}
      else luecken.push('Zu dieser Einheit sind keine Sätze gespeichert. Deshalb gibt es keinen Übungsvergleich.');}
    /* ---- Lücken ehrlich benennen */
    if(!x.t&&(x.fam==='lauf'||x.fam==='rad'))luecken.push('Der Verlauf fehlt noch. Sobald er vom Import kommt, ergänzt ORVIA den Abschnittsvergleich.');else if((x.fam==='lauf'||x.fam==='rad')&&!Z&&!S.konflikt)luecken.push('Kein gleichmäßiger Abschnitt von mindestens 8 Minuten. Ein Pulsvergleich wäre deshalb nicht aussagekräftig.');
    if(x.t&&!x.hr&&!x.hfAus)luecken.push('Zu dieser Einheit fehlt der Puls.');if(x.hfAus)luecken.push('Den Puls dieser Einheit hast du ausgeschlossen.');
    if(Z&&pulsOk&&F.abschnitt_puls&&V.art==='keiner')luecken.push('Für einen Vergleich fehlt eine passende frühere Einheit.');if(V.art==='einzel')luecken.push('Es gibt genau eine passende Vergleichseinheit. Das ist ein Einzelvergleich und noch keine Entwicklung.');
    if(S.kanaele===1&&k.pulsZweifel)luecken.push('Der Import enthält nur einen zusammengeführten Pulskanal. Ob Uhr oder Brustgurt gemessen hat, lässt sich daraus nicht trennen.');
    if(!soll)luecken.push('Diese Einheit war nicht geplant. Es gibt deshalb keinen Vergleich mit einer Vorgabe.');else if(soll.nachtraeglich)luecken.push('Der Plan zum Trainingsbeginn war nicht gespeichert. Verglichen wird mit der jetzigen Fassung.');
    /* ---- Sätze */
    var erg='',D=F.dauer?F.dauer.text:null,min=F.dauer?Math.round(x.aktiv/60):null;
    var tat=x.fam==='lauf'?'gelaufen':x.fam==='rad'?'gefahren':x.fam==='schwimm'?'geschwommen':'trainiert',sein=x.fam==='kraft'||x.fam==='andere'?'Du hast ':'Du bist ';
    if(x.fam==='schwimm'&&F.distanz)erg=sein+F.distanz.text+' '+tat+(soll&&soll.meter?Math.abs(x.meter-soll.meter)<1?', genau wie geplant':', geplant waren '+komma(soll.meter)+' m':'')+'.';
    else if(min!=null)erg=sein+(soll&&soll.minuten?min+' statt '+Math.round(soll.minuten)+' Minuten ':min+' Minuten ')+tat+(soll&&soll.minuten&&min===Math.round(soll.minuten)?'':'')+'.';
    if(soll&&soll.minuten&&min===Math.round(soll.minuten))erg=sein+min+' Minuten '+tat+', genau wie geplant.';
    if(!erg)erg='Die Einheit ist gespeichert. Dauer und Distanz fehlen noch.';
    var B=[];
    if(S.konflikt)B.push({titel:'Zwei Pulsquellen widersprechen sich',text:S.a.name+' zeigt '+S.a.bereich.join('–')+' bpm, '+S.b.name+' '+S.b.bereich.join('–')+' bpm im selben Zeitraum.',warnung:true,fakten:[],ziel:{art:'sensor'}});
    if(V.groesse==='puls'){var we=V.differenz>0?'über':V.differenz<0?'unter':null;B.push({titel:'Puls bei '+V.bei,text:'Im gleichmäßigen Abschnitt ('+F.abschnitt.text+', '+(F.abschnitt_pace||F.abschnitt_watt).text+') lag dein Puls bei '+V.wert+' bpm, '+(we?komma(Math.abs(V.differenz),1)+' Schläge '+we+' ':'gleichauf mit ')+(V.art==='median'?(we?'dem Median deiner ':'dem Median deiner ')+V.referenzen.length+' Vergleichseinheiten':V.art==='einzel'?'deiner einzigen Vergleichseinheit vom '+tag(V.referenzen[0].datum).slice(0,-1):'der Mitte deiner zwei Vergleichseinheiten')+(V.art!=='einzel'&&V.referenzen.length<=5?' ('+V.referenzen.map(function(q){return q.puls;}).filter(Boolean).join(', ')+' bpm)':'')+'.',zahl:F.puls_diff.text,fakten:['abschnitt','abschnitt_puls','ref_puls','puls_diff'],ziel:{art:'vergleich'}});}
    if(V.groesse==='tempo100')B.push({titel:F.serie.text,text:'Im Schnitt '+F.serie_tempo.text+', '+(V.differenz===0?'gleichauf mit':Math.abs(Math.round(V.differenz))+' s '+(V.differenz<0?'schneller als':'langsamer als'))+' '+(V.art==='einzel'?'bei deiner einzigen gleichen Serie':'der Median deiner '+V.referenzen.length+' gleichen Serien')+'. Schnellste und langsamste Wiederholung liegen '+F.serie_spanne.text+' auseinander (je 100 m).',zahl:F.tempo_diff.text,fakten:['serie','serie_tempo','ref_tempo','tempo_diff','serie_spanne'],ziel:{art:'vergleich'}});
    else if(F.serie)B.push({titel:F.serie.text,text:'Im Schnitt '+F.serie_tempo.text+'. Die Wiederholungen liegen '+F.serie_spanne.text+' auseinander (je 100 m).',zahl:F.serie_tempo.text,fakten:['serie','serie_tempo','serie_spanne'],ziel:{art:'runden'}});
    if(KR&&V.uebungen)V.uebungen.slice(0,2).forEach(function(v){var h=v.heute,o=v.frueher,g=h.kg===o.kg&&h.wdh===o.wdh?'wie am '+tag(v.datum).slice(0,-1):'am '+tag(v.datum)+' waren es '+komma(o.kg,1)+' kg × '+o.wdh;B.push({titel:v.uebung,text:'Schwerster Arbeitssatz '+komma(h.kg,1)+' kg × '+h.wdh+', '+g+'.',zahl:h.kg!==o.kg?(h.kg>o.kg?'+':'−')+komma(Math.abs(h.kg-o.kg),1)+' kg':h.wdh!==o.wdh?(h.wdh>o.wdh?'+':'−')+Math.abs(h.wdh-o.wdh)+' Wdh.':'gleich',fakten:[],ziel:{art:'kraft'}});});
    if(soll&&F.dauer_diff&&x.fam!=='schwimm')B.push({titel:'Umfang',text:(umfang==='passt'?'Der Umfang passt zum Plan.':'Das ist '+(umfang==='mehr'?'mehr':'weniger')+' als geplant.')+(F.gesamt&&F.gesamt.text!==F.dauer.text?' '+F.dauer.text+' aktiv, '+F.gesamt.text+' insgesamt.':''),zahl:F.dauer_diff.text,fakten:['dauer','soll_dauer','dauer_diff'],ziel:{art:'soll'}});
    if(rpe!=null&&B.length<3)B.push({titel:'Deine Rückmeldung',text:'Du bewertest die Einheit mit '+rpe+' von 10.'+(soll&&soll.rpe&&rpe>soll.rpe[1]?' Vorgesehen waren '+soll.rpe[0]+'–'+soll.rpe[1]+'.':''),zahl:rpe+'/10',fakten:['rpe'],ziel:{art:'rueckmeldung'}});
    if(x.fam==='kraft'&&F.volumen&&B.length<3)B.push({titel:'Bewegtes Gewicht',text:F.saetze.text+' mit zusammen '+F.volumen.text+', ohne Aufwärmsätze.',zahl:F.volumen.text,fakten:['saetze','volumen'],ziel:{art:'kraft'}});
    if(x.fam==='rad'&&F.watt&&B.length<3)B.push({titel:'Leistung',text:'Im Schnitt '+F.watt.text+(x.np?', normalisiert '+Math.round(x.np)+' W':'')+'.',zahl:F.watt.text,fakten:['watt'],ziel:{art:'runden'}});
    if(F.pace&&B.length<3)B.push({titel:'Tempo über die ganze Einheit',text:F.distanz.text+' in '+F.dauer.text+' aktiver Zeit.',zahl:F.pace.text,fakten:['distanz','dauer','pace'],ziel:{art:'runden'}});
    /* ---- Einordnung */
    var hart=V.groesse==='puls'&&V.differenz>=4,hoch=soll&&soll.rpe&&rpe!=null&&rpe>soll.rpe[1],locker=w&&w.absicht==='locker'||soll&&absicht({},soll)==='locker',gef=R&&(R.gefordert||(R.koerper&&Object.keys(R.koerper).length)||R.text);
    if(S.konflikt)E.push('Aussagen zur Belastung lasse ich weg, solange unklar ist, welche Pulsquelle stimmt.'+(x.watt!=null?' Die Leistungsdaten bleiben auswertbar.':''));
    if(soll&&umfang==='passt'&&locker&&(hart||hoch))E.push(rpe==null?'Der Umfang passt zum Plan. Wie anstrengend sich die Einheit angefühlt hat, weiß ich noch nicht.':hoch?'Der Umfang passt zum Plan. Mit '+rpe+' von 10 war sie für dich deutlich fordernder als vorgesehen'+(soll.rpe?' ('+soll.rpe[0]+'–'+soll.rpe[1]+')':'')+'.'+(gef?'':' Warum, ist noch offen.'):'Umfang und Gefühl passen zum Plan, mit '+rpe+' von 10. Nur der Puls lag höher als sonst.');
    else if(soll&&umfang==='passt'&&locker&&!S.konflikt&&V.groesse==='puls')E.push('Umfang und Puls passen zu einer lockeren Einheit.');
    else if(soll&&umfang&&umfang!=='passt')E.push(umfang==='mehr'?'Du hast mehr gemacht als vorgesehen. Entscheidend ist, wie du dich morgen erholst.':'Eine kürzere Einheit ist kein Rückschritt. Nachholen ist nicht nötig.');
    if(R&&R.saetze&&R.saetze.length)E.push('Deine Rückmeldung: '+R.saetze.join(' ')+'');
    if(hart)E.push('Ein höherer Puls bei gleichem Tempo kann viele Gründe haben, zum Beispiel Wärme, wenig Schlaf, Restmüdigkeit oder die Messung selbst. Die Daten allein belegen keinen davon.');
    if(soll&&soll.zweck)E.push('Zweck war: '+soll.zweck+'. Eine einzelne Einheit sagt noch nichts über deine Entwicklung.');
    /* ---- Rückfrage und nächster Schritt */
    var frage=null;if(rpe==null)frage={id:'rpe',text:'Wie anstrengend war die Einheit von 1 bis 10?',art:'skala'};else if((hart||hoch)&&!gef)frage={id:'gefordert',text:'Was hat dich am meisten gefordert?',wahl:['Beine','Atmung','Etwas anderes']};
    var nx=k.naechste||null,schritt;
    if(S.konflikt)schritt={art:'messquelle',text:'Messquelle prüfen: Sitzt der Brustgurt, und ist er in der Uhr gekoppelt?'};
    else if(nx&&(hart||hoch)&&(nx.hart||nx.lang)&&nx.tage<=1)schritt={art:'alternative',text:nx.wann+' steht „'+nx.titel+'“ an. Sieh dir eine leichtere Fassung an. Entscheide nach dem Aufwachen.',ziel:nx};
    else if(frage&&(hart||hoch||rpe==null))schritt={art:'rueckmeldung',text:'Rückmeldung ergänzen. Danach ordne ich die Einheit genauer ein.'};
    else schritt={art:'beibehalten',text:nx?'Plan beibehalten. '+nx.wann+' folgt „'+nx.titel+'“.':'Plan beibehalten. Eine Änderung ist nicht nötig.'};
    return {v:1,id:x.id,datum:x.datum,sport:x.sport,fam:x.fam,art:KS[x.fam],fakten:F,ergebnis:erg,belege:B.slice(0,3),einordnung:E,schritt:schritt,frage:frage,sollIst:SI,vergleich:V,abschnitt:Z,sensor:S,kraft:KR,luecken:luecken,rechenweg:rechen,umfeld:umfeld(x),umfang:umfang,auffaellig:!!(hart||hoch),
      serie:x.t?{t:x.t,hf:pulsOk?x.hr:null,pulse:S.konflikt?x.pulse:null,d:x.d,h:x.h,p:x.p,k:x.k}:null,runden:x.runden};
  }
  root.ORVIA.kiAnalyse={werte:werte,lese:lese,sensor:sensor,auswahl:auswahl,ruhig:ruhig,fenster:fenster,tempo:tempo,median:median,dauer:dauer,komma:komma,tag:tag,umfeld:umfeld,kraft:kraft,schwimmserien:schwimmserien};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.ORVIA.kiAnalyse;
})(typeof globalThis!=='undefined'?globalThis:this);
