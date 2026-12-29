/* ORVIA · Kennzahl-Ansicht (v8-541). Referenz: VO₂max Laufen, gleicher Aufbau für alle Messwerte.
   Oben Wert, Einheit, Messdatum, Herkunft und Veränderung im gewählten Zeitraum. Darunter der Verlauf mit echten Achsen,
   wählbaren Punkten und sichtbaren Lücken. Einordnung, Schlafphasen und Tagesverläufe kommen unverändert aus der bestehenden Ansicht.
   Gelesen wird nur aus dem vorhandenen Messwert-Speicher. Nichts wird ergänzt, geglättet oder hochgerechnet. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* ---- reine Rechenteile, einzeln geprüft */
  function tagzahl(s){return Math.round(Date.parse(s+'T12:00:00Z')/864e5);}
  /* zusammenhängende Stücke: eine Lücke ist deutlich länger als der übliche Messabstand dieser Reihe */
  function stuecke(p){if(!p.length)return [];var d=[];for(var i=1;i<p.length;i++)d.push(p[i][0]-p[i-1][0]);var s=d.slice().sort(function(a,b){return a-b;}),m=s.length?s[s.length>>1]:1,g=Math.max(2,m*2.6),o=[[p[0]]];for(i=1;i<p.length;i++){if(p[i][0]-p[i-1][0]>g)o.push([]);o[o.length-1].push(p[i]);}return o;}
  function achse(a,b){                                       /* runde Teilstriche, Wertebereich mit etwas Luft, nie künstlich ab null */
    if(a===b){a-=Math.max(1,Math.abs(a)*.03);b+=Math.max(1,Math.abs(b)*.03);}var l=(b-a)*.12;a-=l;b+=l;var r=(b-a)/3,e=Math.pow(10,Math.floor(Math.log10(r))),s=[1,2,2.5,5,10].filter(function(x){return x*e>=r*.8;})[0]*e,o=[];for(var v=Math.ceil(a/s)*s;v<=b+1e-9;v+=s)o.push(+v.toFixed(6));return {von:a,bis:b,striche:o};}
  function bilanz(p){if(!p.length)return null;var w=p.map(function(x){return x[1];}),s=w.reduce(function(a,b){return a+b;},0);return {n:w.length,mittel:s/w.length,min:Math.min.apply(null,w),max:Math.max.apply(null,w),erster:p[0],letzter:p[p.length-1]};}
  /* Woher ein Wert kommt, in einem Wort. Unbekanntes bleibt unbenannt, nie wird eine Messung behauptet. */
  var HERKUNFT={device_measurement:'gemessen',lab_test:'im Labor gemessen',provider_calculation:'berechnet',calculated:'berechnet',orvia_estimate:'geschätzt',estimate:'geschätzt',manual_entry:'eingetragen',manual_override:'eingetragen'};
  function herkunft(r){return r&&HERKUNFT[r.sourceType]||'';}
  root.ORVIA.kennzahl={stuecke:stuecke,achse:achse,bilanz:bilanz,tagzahl:tagzahl,herkunft:herkunft};
  if(typeof document==='undefined'||typeof root.openMetric!=='function')return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var EINHEIT={vo2max_running:'ml/kg/min',vo2max_cycling:'ml/kg/min',cycling_ftp:'W',stress_avg:'von 100',stress_max:'von 100',body_battery:'von 100',training_readiness:'von 100'};
  var ART={schaetz:['Geschätzt','Aus deinen Einheiten geschätzt, nicht im Labor gemessen'],rechn:['Berechnet','Vom Gerät aus mehreren Messwerten berechnet'],mess:['Gemessen','Vom Gerät gemessen']};
  var A={vo2max_running:'schaetz',vo2max_cycling:'schaetz',cycling_ftp:'schaetz',fitness_age:'schaetz',endurance_score:'rechn',running_tolerance:'rechn',training_readiness:'rechn',acute_load:'rechn',load_ratio:'rechn',recovery_time_h:'rechn',stress_avg:'rechn',stress_max:'rechn',body_battery:'rechn',active_kcal:'rechn'};
  var SELTEN={vo2max_running:1,vo2max_cycling:1,cycling_ftp:1,fitness_age:1,endurance_score:1,running_tolerance:1};
  var SPANNE=[[14,'2 Wochen'],[30,'1 Monat'],[90,'3 Monate'],[180,'6 Monate'],[365,'1 Jahr']];
  var gewaehlt={},lager={},nr=0,Z=null;
  if(typeof GM_METRIC_DEFS!=='undefined'&&!GM_METRIC_DEFS.cycling_ftp)GM_METRIC_DEFS.cycling_ftp={label:'FTP Radfahren',icon:'bolt',color:'activity',unit:' W'};
  function normal(roh,id){var MR=ORVIA.metricResolver,by={};(roh||[]).forEach(function(r){var e=MR&&MR.normalizeEntry?MR.normalizeEntry(r):null;if(e&&e.metricType===id&&e.validity==='valid'&&typeof e.valueNumeric==='number'&&isFinite(e.valueNumeric)&&e.metricDate)by[e.metricDate]=e.valueNumeric;});return Object.keys(by).sort().map(function(d){return [tagzahl(d),by[d],d];});}
  function hole(id,tage){                                    /* erst der Tagesspeicher, dann der breitere Bestand */
    var c=root._metricsResolved,t=todayStr();if(c&&c.date===t&&Array.isArray(c.entries)&&(c.days==null||c.days>=tage))return Promise.resolve(normal(c.entries,id));
    var k=(ORVIA.user&&ORVIA.user.id||'')+t,l=lager[k];if(l&&l.tage>=tage)return Promise.resolve(normal(l.roh,id));var P=ORVIA.profileMetricResolver;if(!P||!P.collect)return Promise.resolve(c&&c.entries?normal(c.entries,id):[]);
    return P.collect({withMeta:false,days:tage,today:t}).then(function(r){if(!r||!r.success)throw Error('kein Bestand');var roh=(r.data&&r.data.entries)||[];lager={};lager[k]={tage:tage,roh:roh};return normal(roh,id);});
  }
  function zahl(id,v){if(v==null)return '—';if(id==='sleep_duration_min'||/^sleep_(deep|light|rem|awake)_min$/.test(id)){var h=Math.floor(v/60),m=Math.round(v%60);if(m===60){h++;m=0;}return h?h+' h '+String(m).padStart(2,'0')+' min':m+' min';}var d=0;try{d=ORVIA.metricRegistry.byId(id).decimals||0;}catch(e){}return v.toLocaleString('de-DE',{maximumFractionDigits:d});}
  function einheit(id){return /_min$/.test(id)?'':EINHEIT[id]!=null?EINHEIT[id]:String((GM_METRIC_DEFS[id]||{}).unit||'').trim();}
  function datum(d,lang){return new Date(d+'T12:00').toLocaleDateString('de-DE',lang?{weekday:'short',day:'numeric',month:'long',year:d.slice(0,4)===todayStr().slice(0,4)?undefined:'numeric'}:{day:'numeric',month:'short'});}
  function diff(id,v){return (v>0?'+':v<0?'−':'±')+zahl(id,Math.abs(v));}
  root.ORVIA.kennzahl.reihe=hole;root.ORVIA.kennzahl.zahl=zahl;root.ORVIA.kennzahl.einheit=einheit;
  /* ---------------------------------------------------------------- Aufbau */
  var alt=root.openMetric;
  root.openMetric=function(key,sel){
    if(key==='load'||sel&&sel.host)return alt.apply(this,arguments);
    if(sel===null)sel=undefined;var r=alt.call(this,key,sel);var sh=document.getElementById('detailSheet');if(!sh||!sh.classList.contains('on')||!(GM_METRIC_DEFS[key]))return r;
    try{umbau(sh,key);}catch(e){console.error('[Kennzahl]',e);}return r;
  };
  /* Interne Begriffe gehören nicht in die Oberfläche. Blöcke ohne Inhalt für den Nutzer entfallen. */
  function klartext(sh){sh.querySelectorAll('.sh-block').forEach(function(b){var weg=0;b.querySelectorAll('p,div:not([id])').forEach(function(p){if(p.children.length>2||p.querySelector('p,[id]'))return;var t=p.textContent;if(/\/100.*(kanonisch|Provider)/.test(t)){var v=p.querySelector('b');p.innerHTML='<b style="font-size:22px">'+esc(v?v.textContent:'')+'</b> von 100';return;}if(/kanonisch|Vertrag|Provider|Speicher|Hypnogramm: /.test(t)){p.remove();weg++;}});if(weg&&!b.querySelector('p,[id],.phrow,.factchips,.confidence,.scalerow,svg'))b.remove();});}
  function kopf(sh,key){klartext(sh);var h=sh.querySelector('.sh-head');if(!h)return;var s=h.querySelector('.sh-sub'),a=A[key]||'mess',m=null;try{m=gmMetric(key);}catch(e){}if(m&&m.sourceType==='lab_test')a='mess';if(m&&/manual/.test(m.sourceType||''))a='';
    if(s)s.innerHTML=a?'<span class="kz-art" title="'+esc(ART[a][1])+'">'+ART[a][0]+'</span>':'<span class="kz-art">Selbst eingetragen</span>';h.querySelectorAll('.metric-return').forEach(function(b){b.remove();});}
  function umbau(sh,key){
    var slot=sh.querySelector('#gmMetricChartSlot')||sh.querySelector('.ochart'),st=sh.querySelector('.statgrid3'),k=document.createElement('section');k.className='kz';k.dataset.noswipe='';
    if(slot)slot.replaceWith(k);else sh.querySelector('.sh-head').after(k);if(st)st.remove();kopf(sh,key);
    var q=sh.querySelector('.source');if(q){var w=document.createElement('p');w.className='kz-quelle';var m=null;try{m=gmMetric(key);}catch(e){}w.textContent=(q.textContent||'').trim().replace(/^Gerätemessung/,A[key]==='schaetz'?'Schätzung deiner Uhr':'Von deiner Uhr');q.replaceWith(w);}
    Z={key:key,k:k,sh:sh,tage:gewaehlt[key]||(SELTEN[key]?180:30),p:[],i:-1,n:++nr};
    k.innerHTML='<div class="kz-oben"><div class="kz-wert"><strong>&nbsp;</strong></div><p class="kz-wann">Wird geladen</p></div><div class="kz-spanne" role="group" aria-label="Zeitraum">'+SPANNE.filter(function(s){return SELTEN[key]?s[0]>=90:s[0]<=180;}).map(function(s){return '<button type="button" data-t="'+s[0]+'" aria-pressed="'+(s[0]===Z.tage)+'">'+s[1]+'</button>';}).join('')+'</div><div class="kz-bild" aria-busy="true"></div><div class="kz-bilanz"></div>';
    k.querySelector('.kz-spanne').onclick=function(e){var b=e.target.closest('[data-t]');if(!b||!Z)return;Z.tage=gewaehlt[key]=+b.dataset.t;k.querySelectorAll('[data-t]').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});lade();};lade();
  }
  function lade(){var z=Z,n=z.n=++nr;z.k.querySelector('.kz-bild').setAttribute('aria-busy','true');
    hole(z.key,z.tage).then(function(p){if(!Z||Z.n!==n||!z.k.isConnected)return;var ab=tagzahl(todayStr())-z.tage+1;z.alle=p;z.p=p.filter(function(x){return x[0]>=ab;});z.i=z.p.length-1;male();}).catch(function(){if(!Z||Z.n!==n||!z.k.isConnected)return;z.k.querySelector('.kz-bild').innerHTML='<p class="kz-leer">Der Verlauf konnte nicht geladen werden. <button type="button">Erneut versuchen</button></p>';z.k.querySelector('.kz-bild button').onclick=lade;oben();});}
  function oben(){
    var z=Z,x=z.p[z.i],m=null;if(!x){try{m=gmMetric(z.key);}catch(e){}if(m&&m.value!=null)x=[tagzahl(m.metricDate||todayStr()),m.value,m.metricDate||todayStr()];}
    var w=z.k.querySelector('.kz-wert'),d=z.k.querySelector('.kz-wann'),letzt=z.i===z.p.length-1;if(!x){w.innerHTML='<strong>—</strong>';d.textContent='Noch keine Messung vorhanden';return;}
    w.innerHTML='<strong>'+esc(zahl(z.key,x[1])).replace(/( h | min)/g,'<small>$1</small>')+'</strong>'+(einheit(z.key)?'<small>'+esc(einheit(z.key))+'</small>':'');
    var heute=x[2]===todayStr(),e=z.p[0],v=z.p.length>1&&x!==e?' · '+diff(z.key,x[1]-e[1])+(einheit(z.key)&&!/von/.test(einheit(z.key))?' '+einheit(z.key).split('/')[0].replace('ml','').trim():'')+' seit '+datum(e[2]):'';
    d.innerHTML=esc((heute?'Heute':datum(x[2],true))+v.replace(/ {2,}/g,' '))+(letzt?'':' <button type="button" class="kz-neu">Neuester Wert</button>');var b=d.querySelector('.kz-neu');if(b)b.onclick=function(){waehle(Z.p.length-1,true);};
  }
  function male(){
    var z=Z,b=z.k.querySelector('.kz-bild'),p=z.p,q=z.k.querySelector('.kz-bilanz');b.removeAttribute('aria-busy');oben();
    if(p.length<2){b.innerHTML='<p class="kz-leer">'+(p.length?'Eine Messung in diesem Zeitraum. Ab der zweiten zeigt ORVIA den Verlauf.':'Keine Messung in diesem Zeitraum.')+'</p>';q.innerHTML='';return;}
    var B=bilanz(p),a=achse(B.min,B.max),W=Math.max(260,b.clientWidth||330),H=214,l=4,r=44,o=12,u=26,t1=tagzahl(todayStr()),t0=t1-z.tage+1,X=function(t){return l+(t-t0)/(t1-t0)*(W-l-r);},Y=function(v){return o+(a.bis-v)/(a.bis-a.von)*(H-o-u);};z.X=X;z.Y=Y;
    var S=stuecke(p),h='<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" role="slider" tabindex="0" aria-label="Verlauf '+esc(GM_METRIC_DEFS[z.key].label)+'" aria-valuemin="0" aria-valuemax="'+(p.length-1)+'"><defs><linearGradient id="kzf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecc98c" stop-opacity=".30"/><stop offset="1" stop-color="#ecc98c" stop-opacity="0"/></linearGradient></defs>';
    a.striche.forEach(function(v){h+='<line class="kz-gitter" x1="'+l+'" x2="'+(W-r+6)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text class="kz-y" x="'+(W-2)+'" y="'+(Y(v)+4)+'">'+esc(/_min$/.test(z.key)?(v/60).toLocaleString('de-DE',{maximumFractionDigits:1})+' h':v.toLocaleString('de-DE'))+'</text>';});
    for(var i=1;i<S.length;i++){var x0=X(S[i-1][S[i-1].length-1][0]),x1=X(S[i][0][0]);h+='<rect class="kz-luecke" x="'+(x0+4)+'" y="'+o+'" width="'+Math.max(0,x1-x0-8)+'" height="'+(H-o-u)+'"><title>Keine Messung</title></rect>';}
    S.forEach(function(s){var d=s.map(function(x){return X(x[0]).toFixed(1)+' '+Y(x[1]).toFixed(1);});if(s.length>1)h+='<path fill="url(#kzf)" d="M'+d.join('L')+'L'+X(s[s.length-1][0]).toFixed(1)+' '+(H-u)+'L'+X(s[0][0]).toFixed(1)+' '+(H-u)+'Z"/><path class="kz-linie" d="M'+d.join('L')+'"/>';});
    if(p.length<=46)p.forEach(function(x){h+='<circle class="kz-pkt" cx="'+X(x[0]).toFixed(1)+'" cy="'+Y(x[1]).toFixed(1)+'" r="'+(p.length>24?2:3)+'"/>';});
    [0,.5,1].forEach(function(f,j){var t=Math.round(t0+(t1-t0)*f),dd=new Date(t*864e5).toISOString().slice(0,10);h+='<text class="kz-x" x="'+(j===0?l:j===1?(W-r)/2:W-r)+'" y="'+(H-6)+'" text-anchor="'+['start','middle','end'][j]+'">'+esc(j===2?'heute':datum(dd))+'</text>';});
    h+='<line class="kz-stab" y1="'+o+'" y2="'+(H-u)+'"/><circle class="kz-wahl" r="6"/></svg>';b.innerHTML=h;zeiger();
    q.innerHTML=[['Ø im Zeitraum',zahl(z.key,Math.pow(10,2)*0+B.mittel)],['Spanne',zahl(z.key,B.min)+' bis '+zahl(z.key,B.max)],['Messungen',String(B.n)]].map(function(c){return '<div><span>'+c[0]+'</span><b>'+esc(c[1])+'</b></div>';}).join('')+(S.length>1?'<p>Schraffierte Bereiche: keine Messung.</p>':'');
    var s=b.querySelector('svg'),zieht=false;function treff(e){var R=s.getBoundingClientRect(),x=(e.clientX-R.left)/R.width*W,n=0,w=1e9;Z.p.forEach(function(q,i){var d=Math.abs(X(q[0])-x);if(d<w){w=d;n=i;}});waehle(n);}
    s.addEventListener('pointerdown',function(e){zieht=true;treff(e);});s.addEventListener('pointermove',function(e){if(zieht||e.pointerType==='mouse'&&e.buttons)treff(e);});['pointerup','pointercancel','pointerleave'].forEach(function(n){s.addEventListener(n,function(){if(zieht){zieht=false;tagesteil();}});});
    s.addEventListener('keydown',function(e){var d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(e.key==='Home')waehle(0,true);else if(e.key==='End')waehle(Z.p.length-1,true);else if(d)waehle(Math.max(0,Math.min(Z.p.length-1,Z.i+d)),true);else return;e.preventDefault();e.stopPropagation();});
  }
  function zeiger(){var z=Z,x=z.p[z.i],s=z.k.querySelector('svg');if(!x||!s)return;var a=s.querySelector('.kz-stab'),c=s.querySelector('.kz-wahl');a.setAttribute('x1',z.X(x[0]));a.setAttribute('x2',z.X(x[0]));a.style.opacity=z.i===z.p.length-1?0:1;c.setAttribute('cx',z.X(x[0]));c.setAttribute('cy',z.Y(x[1]));s.setAttribute('aria-valuenow',z.i);s.setAttribute('aria-valuetext',datum(x[2],true)+': '+zahl(z.key,x[1])+' '+einheit(z.key));}
  function waehle(i,fertig){if(!Z||i===Z.i&&!fertig)return;Z.i=i;zeiger();oben();try{ORVIA.nativ&&ORVIA.nativ.haptik('wahl');}catch(e){}if(fertig)tagesteil();}
  /* Schlafphasen, Tagesverlauf und Einordnung gehören zum gewählten Tag */
  var tu=0;function tagesteil(){clearTimeout(tu);var z=Z,n=z.n;tu=setTimeout(function(){if(!Z||Z.n!==n||!z.k.isConnected||!z.p[z.i])return;var d=z.p[z.i][2];if(z.tag===d||(!z.tag&&z.i===z.p.length-1))return;z.tag=d;var y=z.sh.scrollTop;try{alt(z.key,{series:{dates:z.p.map(function(x){return x[2];}),values:z.p.map(function(x){return x[1];})},day:d,host:z.k});}catch(e){console.error('[Kennzahl]',e);}
      var st=z.sh.querySelector('.statgrid3');if(st)st.remove();kopf(z.sh,z.key);z.sh.scrollTop=y;},220);}
  /* ---------------------------------------------------------------- Performance Lab: Sportarten klar getrennt */
  var teil='laufen';
  var LAB={laufen:['Laufen',['vo2max_running','running_tolerance']],rad:['Radfahren',['vo2max_cycling','cycling_ftp']],ausdauer:['Ausdauer',['endurance_score','training_readiness','recovery_time_h','fitness_age']],last:['Last',['acute_load','load_ratio']]};
  function labKachel(id){var r=null,s=null;try{r=gmMetric(id);s=gmMetricSeries(id,180)||gmMetricSeries(id,14);}catch(e){}var a=A[id]||'mess',d=GM_METRIC_DEFS[id]||{label:id},w=r&&r.value!=null,v=s&&s.values.length>1?s.values:null,k='';
    if(v){v=v.slice(-40);var lo=Math.min.apply(null,v),hi=Math.max.apply(null,v),t=Math.max(hi-lo,Math.abs(hi)*.02,.001);k='<svg viewBox="-2 0 104 40" preserveAspectRatio="none" aria-hidden="true"><path d="M'+v.map(function(x,i){return (i/(v.length-1)*100).toFixed(1)+' '+(35-(x-lo)/t*29).toFixed(1);}).join('L')+'"/></svg>';}
    return '<button type="button" class="lab-karte" data-metrik="'+id+'"><span><b>'+esc(d.label)+'</b><i class="kz-art">'+ART[a][0]+'</i></span>'+(w?'<strong>'+esc(zahl(id,r.value))+(einheit(id)?'<small>'+esc(einheit(id))+'</small>':'')+'</strong>':'<em>Noch keine Messung</em>')+'<div class="lab-lauf">'+k+'</div><small>'+esc(w&&r.metricDate?(r.metricDate===todayStr()?'Heute':'Stand '+datum(r.metricDate)):'Erscheint, sobald deine Uhr den Wert liefert')+'</small></button>';}
  function lab(){return gmPPageHead('Performance Lab','Leistung nach Sportart')+'<div class="lab"><div class="kz-spanne lab-teile" role="group" aria-label="Bereich">'+Object.keys(LAB).map(function(k){return '<button type="button" data-lab="'+k+'" aria-pressed="'+(k===teil)+'">'+LAB[k][0]+'</button>';}).join('')+'</div>'+LAB[teil][1].map(labKachel).join('')+
      '<div class="lab-mehr">'+({laufen:[['zonen','Zonen und Schwellen','Laufen'],['analyse','Lauf-Analyse','Umfang, Tempo, Entwicklung']],rad:[['zonen','FTP und Leistungszonen','Eintragen oder testen'],['analyse','Rad-Analyse','Umfang und Entwicklung']],ausdauer:[['analyse','Ausdauer-Analyse','Zusammenhänge und Verlauf']],last:[['last','Trainingslast im Verlauf','Fitness, Ermüdung, Form']]}[teil]).map(function(x){return '<button type="button" data-lauf="'+x[0]+'"><span><b>'+x[1]+'</b><small>'+x[2]+'</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6"/></svg></button>';}).join('')+'</div></div><div class="tabspacer"></div>';}
  if(typeof GM_PROF_ROUTES!=='undefined')GM_PROF_ROUTES.lab=lab;
  document.addEventListener('click',function(e){var L=e.target.closest&&e.target.closest('.lab');if(!L)return;var b=e.target.closest('button');if(!b)return;if(b.dataset.lab){teil=b.dataset.lab;gmOpenProfPage('lab');var n=document.querySelector('[data-lab="'+teil+'"]');if(n)n.focus({preventScroll:true});}else if(b.dataset.metrik)root.openMetric(b.dataset.metrik);else if(b.dataset.lauf==='last')openLoadSheet();else if(b.dataset.lauf==='zonen'){try{gmPerfSport&&0;}catch(_){}gmOpenProfPage('performance');}else if(b.dataset.lauf==='analyse'){closeProfile();ORVIA.weg.zu('ausdauer',{direkt:true});}});
  root.ORVIA.kennzahl.lab=function(t){if(LAB[t])teil=t;};
})(typeof window!=='undefined'?window:globalThis);
