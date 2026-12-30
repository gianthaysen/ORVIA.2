/* Vista 5 · Präsentation und Interaktion */
;((T)=>{
(()=>{
const plan=document.querySelector('#gmPlan')
function tools(){
 const h=plan.querySelector('.hdr')
 if(!h||plan.querySelector('.pano-tools'))return
 let nav=document.createElement('div')
 nav.className='pano-tools'
 for(let [label,action] of [[T('vista.woche_aendern'),()=>openPlanEditor()],[T('vista.meine_ziele'),()=>{showTab('mehr');ORVIA.screens.profileV14.setTab('ziele')}],[T('vista.ziel'),()=>openGoalEditor()]]){
 let b=document.createElement('button');b.textContent=label;b.onclick=action;nav.append(b)}
 h.after(nav)
}
new MutationObserver(tools).observe(plan,{childList:true,subtree:true});tools()
})()
;(()=>{
const improve=()=>{
 const box=document.querySelector('#gw_cat')
 if(!box||box.dataset.enhanced)return
 box.dataset.enhanced='1'
 const input=document.createElement('input')
 input.type='search';input.placeholder=T('vista.ziel_suchen_z_b_halbmarathon');input.setAttribute('aria-label',T('vista.zielart_suchen'))
 box.before(input)
 const msg=document.createElement('small');box.after(msg)
 input.oninput=()=>{
 let group,found=0,term=input.value.trim().toLowerCase()
 for(let e of box.children){
 if(e.matches('.seg-group')){group=e;e.hidden=true;continue}
 e.hidden=!(e.textContent+' '+group.textContent).toLowerCase().includes(term)
 if(!e.hidden){group.hidden=false;found++}
 }
 msg.textContent=found?'':T('vista.kein_treffer_versuche_eine_sportart')
 }
 box.addEventListener('click',e=>{if(e.target.matches('button')){input.value=e.target.textContent;input.oninput()}})
}
new MutationObserver(improve).observe(document.body,{childList:true,subtree:true})
})()

;
;(()=>{
const $=s=>document.querySelector(s),esc=gmEsc,fmt=v=>v.toLocaleString('de-DE'),names=[T('vista.mo'),T('vista.di'),T('vista.mi'),T('vista.do'),T('vista.fr'),T('vista.sa'),T('vista.so')],letters=['A','B','C'],labels=['Voll','Kompakt','Minimal']
let chosen=0

function sums(v){let s=gmWeekSums(0,v.days);return [[s.run+s.race,T('vista.km_lauf')],[s.bike,T('vista.min_rad')],[s.swim,T('vista.m_schwimmen')],[s.gym,T('vista.kraft')]].filter(x=>x[0]).map(x=>fmt(x[0])+' '+x[1]).join(' · ')}
function dialog(title,content){
 let d=document.createElement('dialog');d.className='sun-dialog';d.innerHTML='<header><b>'+title+'</b><button aria-label="' + T('vista.schliessen') + '" data-sun="close">×</button></header>'+content
 document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d
}
function variants(){
 let m=gmPlanVariantModel()
 let d=dialog(T('vista.wie_viel_passt_in_die'),'<p>'+[0,6].map(i=>planLocalDateForIndex(i).split('-').reverse().join('.')).join(' – ')+'</p>'+letters.map((v,i)=>{let t=m.built[v];return '<button class="sun-choice '+(m.sel===v?'active':'')+'" data-sun="pick'+i+'"><strong>'+labels[i]+' · '+t.count+'' + T('vista.einheiten_') + '</strong><small>'+sums(t)+'</small></button>'}).join('')+'<div id="sun-diff"></div><button class="sun-primary" data-sun="accept">' + T('vista.woche_uebernehmen') + '</button>')
 choose(letters.indexOf(m.sel))
}
function choose(n){
 chosen=n;let m=gmPlanVariantModel(),next=m.built[letters[n]],a=m.built[m.sel]
 document.querySelectorAll('.sun-choice').forEach((b,i)=>b.classList.toggle('active',n===i))
 $('#sun-diff').innerHTML='<b>'+a.count+' → '+next.count+'' + T('vista.einheiten_') + '</b>'+next.days.map((d,i)=>{let old=a.days[i],str=t=>t.map(x=>x.l).join(' + ')||'Frei';return str(d)===str(old)?'':'<div>'+names[i]+'　<s>'+esc(str(old))+'</s> → '+esc(str(d))+'</div>'}).join('')
}
function update(){
 const card=$('#command .orb-training')
 if(!card||cur!==todayStr()||$('#sun-home'))return
 const m=gmPlanVariantModel(),v=m.built[m.sel]
 const host=document.createElement('section')
 host.id='sun-home'
 card.after(host)
 const ki=!!(window.ORVIA&&ORVIA.kiDialog&&ORVIA.kiPlan&&ORVIA.kiPlan.an()),n=v.days.reduce((s,a)=>s+a.length,0),um=v.days.reduce((s,a)=>s+(a.length>0),0)
 host.innerHTML='<div class="sun-head"><b>'+T('vista.deine_woche')+'</b><small>'+(n?n+(n===1?' Einheit':' Einheiten')+' an '+um+(um===1?' Tag':' Tagen'):'Noch keine Einheit')+'</small></div><div class="sun-days">'+v.days.map((a,i)=>{const date=planLocalDateForIndex(i);return '<button data-sun="day'+i+'" aria-expanded="false" aria-label="'+esc(new Date(date+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})+', '+(a.map(u=>u.l||u.t).join(' und ')||'frei'))+'" '+(date===todayStr()?'aria-current="date"':'')+'>'+names[i]+'<b>'+Number(date.slice(-2))+'</b><span>'+a.map(t=>'<i data-type="'+esc(t.t)+'"></i>').join('')+'</span></button>'}).join('')+'</div><div class="sun-tag" hidden></div><div class="sun-links"><button data-sun="'+(ki?'orvia':'variants')+'">'+(ki?'Mit ORVIA planen':T('vista.varianten_vergleichen'))+'</button><button data-sun="free">'+T('vista.freies_training')+'</button></div>'
}
function plan(){
 let tools=$('.pano-tools');if(!tools)return
 tools.firstChild.textContent='Grundplan';let fold=[...document.querySelectorAll('#gmPlan details')].find(x=>x.querySelector('summary')?.innerText.includes('Planvariante'));if(fold)fold.style.display='none'
 if(!$('#sun-change')){let b=document.createElement('button');b.id='sun-change';b.dataset.sun='variants';tools.before(b)}
 let m=gmPlanVariantModel(),v=m.built[m.sel]
 $('#sun-change').innerHTML='<span>' + T('vista.varianten_vergleichen') + '<small>'+T('vista.diese_woche_anpassen')+': '+v.count+T('vista.einheiten')+v.trainingDays+' Trainingstage</small></span><b>'+labels[letters.indexOf(m.sel)]+'　›</b>'
 /* „Mit ORVIA planen" steht vor den Werkzeugen, im ersten Bild */
 const tor=$('#gmPlan .ki-tor'),vor=$('#gmPlan .v-tabs')||$('#sun-change');if(tor&&vor&&tor.nextElementSibling!==vor)vor.before(tor)
}
function watch(){
 let last=$('#command .orb-training')
 if(last&&!last.dataset.sunReady){last.dataset.sunReady='1';update()}
 if($('.pano-tools')&&!$('#sun-change'))plan()
 let goal=$('#gw_cat')
 if(goal&&!goal.dataset.sun){goal.dataset.sun='1'
 let b=document.createElement('button');b.className='sun-quiet';b.textContent=T('vista.alle_zielarten_anzeigen');b.type='button';b.onclick=()=>{let i=$('#gwStep input[type=search]');i.value='';i.oninput();i.focus()};goal.after(b)
 goal.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;let title=$('#gw_title');if(!title.value||title.dataset.auto===title.value)title.dataset.auto=title.value=b.innerText})
 }
 let nav=$('#gwNav')
 if(nav&&window._gw&&!_gw.id&&!nav.dataset.busy){
 let step=_gw.step
 let races=['run_5k','run_10k','half_marathon','marathon']
 if(step===0&&!nav.querySelector('.sun-short')){
 let b=document.createElement('button');b.type='button';b.className='sun-short';b.textContent='Laufziel in 3 Schritten'
 let box=$('#gw_cat');let sync=()=>{b.hidden=!races.includes(box.dataset.val);if(b.hidden)_gw.fast=false}
 box.addEventListener('click',sync);sync()
 b.onclick=()=>{gwNext();if(_gw.step===1){_gw.fast=true;_gw.draft.sports=['running'];_gw.step=3;gwRender()}}
 nav.append(b)
 }
 if(_gw.fast&&[3,6].includes(step)&&!nav.querySelector('.sun-back')){
 let label=$('.gw-steplabel'); label.textContent=step===3?T('vista.2_von_3_datum_zeit'):T('vista.3_von_3_dein_laufziel')
 let dots=$('.gw-prog');dots.innerHTML='<span class="gw-dot done"></span><span class="gw-dot on"></span><span class="gw-dot '+(step===6?'on':'')+'"></span>'
 if(step===6){
 const g=_gw.draft,km=[5,10,21.0975,42.195][races.indexOf(g.category)],p=Math.round(g.targetValue/km)
 $('#gwStep').innerHTML='<div class="sun-goal"><small>'+esc(GOAL_ROLE_DE[g.role]||'Ziel')+'　 /　 LAUFEN</small><h2>'+esc(g.title)+'</h2><p>'+esc(g.targetDate?g.targetDate.split('-').reverse().join('.'):T('vista.termin_offen'))+'</p></div><div class="sun-step">' + T('vista.strecke') + '<b>'+km.toLocaleString("de-DE",{maximumFractionDigits:4})+' km</b></div><div class="sun-step">' + T('vista.zielzeit') + '<b>'+esc(g.targetValue?_goalValueLabel(g,g.targetValue):'Offen')+'</b></div>'+(p?'<div class="sun-step">' + T('vista.zieltempo') + '<b>'+Math.floor(p/60)+':'+String(p%60).padStart(2,'0')+' min/km</b></div>':'')+'<p style="color:var(--muted);margin:18px 0">' + T('vista.das_zieltempo_beschreibt_deinen_wunsch') + '</p>'
 }
 let back=nav.firstElementChild;back.classList.add('sun-back')
 back.onclick=()=>{_gwCollect();if(step===3){_gw.draft.role=_segVal('gw_role');_gw.fast=false}_gw.step=step===3?0:3;gwRender()}
 if(step===3){
 $('#gwStep').insertAdjacentHTML('beforeend',_gwStepHTML('role'))
 nav.lastElementChild.onclick=()=>{let role=_segVal('gw_role');gwNext();if(_gw.step===4){_gw.draft.role=role;_gw.step=6;gwRender()}}
 }
 }
 }

}
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-sun]')?.dataset.sun;if(!a)return
 if(a.startsWith('pick'))return choose(+a.at(-1))
 e.target.closest('dialog')?.close()
 if(a==='variants')variants()
 if(a==='accept'){gmSetPlanVariant(letters[chosen]);if(cur===todayStr())renderDay()}
 if(a==='plan')showTab('plan')
 if(a==='orvia')ORVIA.weg.zu('woche-planen',{von:'heute',datum:todayStr()})   /* dieselbe Woche, die hier zu sehen ist */
 if(a.startsWith('day')){                                   /* v8-545: Der Tag klappt unter der Woche auf, kein eigenes Fenster */
   const i=+a.at(-1),date=planLocalDateForIndex(i),units=activeWeekPlan()[i]||[],k=e.target.closest('[data-sun]'),box=k.closest('#sun-home')?.querySelector('.sun-tag');if(!box)return
   const zu=box.dataset.tag===date&&!box.hidden;k.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded',String(!zu&&b===k)))
   box.hidden=zu;box.dataset.tag=zu?'':date;if(zu)return
   box.innerHTML='<p>'+esc(new Date(date+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'}))+'</p>'+(units.length?units.map((u,k)=>'<button type="button" data-preview="'+k+'"><b>'+esc(u.l||u.t)+'</b><small>'+esc(u.t)+(u.d&&!/^(iv|ez|lr|tempo)$/.test(u.d)?' · '+esc(u.d):'')+'</small></button>').join(''):'<p class="frei">An diesem Tag ist nichts geplant.</p>')
   box.querySelectorAll('[data-preview]').forEach((b,k)=>b.onclick=()=>{
     if(planLocalDateForIndex(i)!==date||activeWeekPlan()[i]?.[k]?.id!==units[k].id)return showTab('plan')
     openUnit(i,k,date)
   })
 }
 if(a==='free')gmOpenStartSheet('free')
 if(a==='check')adaptFeelDifferent()
})
new MutationObserver(watch).observe(document.body,{childList:true,subtree:true});watch()
})()

;
;(()=>{
const $=s=>document.querySelector(s),esc=gmEsc,fmt=v=>v.toLocaleString('de-DE',{maximumFractionDigits:2}),art=[["./assets/vista/7.png", "./assets/vista/8.png", "./assets/vista/9.png", "./assets/vista/10.png"], ["./assets/vista/11.png", "./assets/vista/12.png", "./assets/vista/13.png", "./assets/vista/14.png"]]
const sports={running:'Laufen',cycling:'Radfahren',strength:'Kraft',swimming:'Schwimmen'},days=[T('vista.mo'),T('vista.di'),T('vista.mi'),T('vista.do'),T('vista.fr'),T('vista.sa'),T('vista.so')],names=['Leistung','Splits','Höhenprofil','Intervalle']
const icon={search:'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',bars:'M4 20v-6m6 6V4m6 16V9m5 11H2',book:'M5 3h14v18H5zM9 3v18m3-13h4m-4 4h4',card:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h1',timer:'M12 6a8 8 0 1 1-.1 0M12 10v5l3 1M9 2h6',goal:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',next:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19L19 5',weight:'M2 9v6m4-9v12m12-12v12m4-9v6M6 12h12'}
const svg=i=>'<svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon[i]+'"/></svg>',bt=(a,t,c='')=>'<button type="button" class="pl-btn '+c+'" data-pl="'+a+'">'+t+'</button>',row=(a,i,t,s)=>bt(a,svg(i)+'<span><b>'+t+'</b><small>'+s+'</small></span>'+svg('next'),'pl-row'),sw=(a,arr,n)=>'<div class="pl-switch">'+arr.map((t,i)=>bt(a+i,t,i===n?'pl-on':'')).join('')+'</div>'
let dlg,period=0,style=1,num=0,query='',sport=0,compact=true
function popup(t,x){
 if(!dlg?.open){dlg=document.createElement('dialog');dlg.className='plus';document.body.append(dlg);let d=dlg;d.onclose=()=>d.remove();d.showModal()}
 dlg.classList.toggle('tool-list',x.startsWith('<button')&&x.includes('pl-row'));dlg.innerHTML='<header><b>'+t+'</b>'+bt('close',svg('close')+'<span class="pl-sr">' + T('vista.schliessen') + '</span>')+'</header>'+x;dlg.scrollTop=0;dlg.querySelector('button').focus()
}
function items(){return listActivitiesUnified(500).filter(t=>t.status==='completed'&&typeof t.startedAt==='string'&&/^\d{4}-\d{2}-\d{2}/.test(t.startedAt)).map(t=>({...t,durationSeconds:Math.max(0,Number(t.durationSeconds)||0)}))}
function date(t){return t.startedAt.slice(0,10).split('-').reverse().join('.')}
const min=n=>Math.round(n/60),time=n=>{let m=min(n);return m>=60?Math.floor(m/60)+' h '+m%60+' min':m+' min'}
function journal(){let records=items(),a=records.filter(x=>!sport||x.sportId===Object.keys(sports)[sport-1]).filter(x=>query.toLowerCase().split(/\s+/).every(q=>[sports[x.sportId],date(x),x.source,fmt(x.summary?.distanceKm||0)+' km'].join(' ').toLowerCase().includes(q)))
 $('#pl-hits').innerHTML='<small>'+a.length+T('vista.treffer')+time(a.reduce((n,x)=>n+x.durationSeconds,0))+'</small>'+a.map(t=>row('item'+records.findIndex(z=>z.clientRecordId===t.clientRecordId),'book',esc(sports[t.sportId]||t.sportId)+(t.summary?.distanceKm?' · '+fmt(t.summary.distanceKm)+' km':''),date(t)+' · '+time(t.durationSeconds))).join('')
}
function search(){popup('Trainingsarchiv','<input type="search" id="pl-q" placeholder="' + T('vista.sport_datum_oder_distanz') + '" aria-label="' + T('vista.aktivit_ten_suchen') + '">'+sw('sp',['Alle','Lauf','Rad','Kraft','Pool'],sport)+'<section id="pl-hits"></section>');$('#pl-q').value=query;$('#pl-q').oninput=e=>{query=e.target.value;journal()};journal()}
function week(k){let start=Date.parse(planLocalDateForIndex(0)) - 604800000-604800000*k,iso=i=>new Date(start+i*86400000).toISOString().slice(0,10),r=items().filter(x=>x.startedAt.slice(0,10)>=iso(0)&&x.startedAt.slice(0,10)<iso(7))
return {label:[0,6].map(i=>iso(i).slice(5).split('-').reverse().join('.')+'.').join(' – '),rows:r,secs:r.reduce((a,t)=>a+t.durationSeconds,0),d:days.map((_,i)=>r.filter(x=>x.startedAt.startsWith(iso(i)))),s:Object.keys(sports).map(id=>r.filter(x=>x.sportId===id).reduce((a,t)=>a+t.durationSeconds,0))}}
function review(){
let a=week(period),b=week(period+1),tot=a.d.map(d=>d.reduce((n,t)=>n+t.durationSeconds,0)),diff=min(a.secs)-min(b.secs)
popup(T('vista.dein_wochenrueckblick'),sw('period',[0,1,2].map(n=>week(n).label),period)+'<div class="pl-feature"><small>TRAININGSZEIT　 /　 '+a.rows.length+' EINHEITEN</small><h2>'+time(a.secs)+'</h2><p>'+(diff>0?'+':'')+diff+' ' + T('vista.min_zur_woche_davor') + '</p><div class="pl-plot">'+tot.map((n,i)=>'<div><b>'+min(n)+'</b><i style="height:'+Math.max(2,Math.round(85*n/Math.max(...tot,1)))+'px"></i>'+days[i]+'</div>').join('')+'</div></div><p>' + T('vista.minuten_pro_tag_erfasste_aktivitaeten') + '</p>'+Object.values(sports).map((s,i)=>'<section class="pl-stat"><span>'+s+'</span><div><i style="width:'+100*a.s[i]/Math.max(a.secs,1)+'%"></i></div><b>'+min(a.s[i])+' min</b></section>').join('')+bt('findweek',T('vista.einheiten_ansehen'),'pl-primary'))
}
function cards(){let src=art[style][num];popup(T('vista.deine_radkarten'),sw('style',['Original','Neu'],style)+sw('art',names,num)+'<div class="pl-img"><img alt="Beispielkarte '+names[num]+'" src="'+src+'"></div><p>' + T('vista.beispiel_mit_festen_bildwerten') + '</p><a class="pl-primary" href="'+src+'" download="ORVIA-'+names[num]+'-'+(style?'Neu':'Original')+'.png">Beispiel speichern</a>'+bt('ridelist',T('vista.karte_aus_einer_radfahrt_erstellen'),'sun-quiet')+'')}
function createCard(index){
 let a=items()[index],s=a.summary||{},m=a.metrics?.streams||{},speed=s.distanceKm&&a.durationSeconds?s.distanceKm*3600/a.durationSeconds:0
 let pairs=[[time(a.durationSeconds),'Dauer'],[speed?fmt(speed)+' km/h':'–',T('vista.tempo')],[s.avgHr?Math.round(s.avgHr)+' bpm':'–',T('vista.puls')]]
 let series=['power','watts','hr','heartRate','heart_rate','speed'].find(k=>Array.isArray(m[k])&&m[k].length>2)
 let values=series?m[series].filter(v=>typeof v==='number'&&isFinite(v)):[]
 let label=({watts:'Leistung',power:'Leistung',hr:'Herzfrequenz',heartRate:'Herzfrequenz',heart_rate:'Herzfrequenz',speed:'Geschwindigkeit'})[series]
 popup(T('vista.deine_trainingskarte'),'<div class="pl-img"><canvas id="ride" width="900" height="1300" style="max-width:100%;max-height:55dvh;border-radius:20px"></canvas></div><p>Aus dem Trainingsarchiv · '+date(a)+' ' + T('vista.ohne_gps_und_namen') + '</p><a id="download" class="pl-primary" download="ORVIA-Rad-'+date(a)+'.png">Als PNG speichern</a>'+bt('cards',T('vista.zurueck_zu_den_beispielen'),'sun-quiet'))
 let c=$('#ride'),ctx=c.getContext('2d'),bg=ctx.createLinearGradient(0,0,700,1300)
 bg.addColorStop(0,'#1c354c');bg.addColorStop(.52,'#0c1827');bg.addColorStop(1,'#03111b');ctx.fillStyle=bg;ctx.fillRect(0,0,900,1300)
 function text(t,x,y,size,color='#f4f4ef',weight=550){ctx.font=weight+' '+size+'px system-ui';ctx.fillStyle=color;ctx.fillText(t,x,y)}
 let gold='#ffdda5',muted='#a9bfd5'
 text(T('vista.o_r_v_i_a'),64,96,32,gold);text('RADFAHREN',640,96,25,muted)
 text(date(a),64,215,34);text(s.distanceKm?fmt(s.distanceKm)+' km':time(a.durationSeconds),56,368,132)
 let lo=Math.min(...values),hi=Math.max(...values)
 if(values.length>1){
 text(label+T('vista.verlauf'),65,510,30,muted)
 ctx.lineWidth=2;ctx.strokeStyle='#ffffff24'
 for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(64,575+i*80);ctx.lineTo(836,575+i*80);ctx.stroke()}
 ctx.beginPath();values.forEach((v,i)=>ctx.lineTo(64+772*i/(values.length-1),895-320*(v-lo)/(hi-lo||1)))
 ctx.strokeStyle='#75c9ff';ctx.shadowColor='#2587cf';ctx.shadowBlur=22;ctx.lineWidth=5;ctx.stroke();ctx.shadowBlur=0;ctx.lineTo(836,895);ctx.lineTo(64,895);let gr=ctx.createLinearGradient(0,575,0,895);gr.addColorStop(0,'#309af777');gr.addColorStop(1,'#309af704');ctx.fillStyle=gr;ctx.fill()
 text('Start',64,940,23,muted);text('Ziel',790,940,23,muted)
 }else{
 let photo=new Image(),link=$('#download')
 photo.onload=()=>{
 let w=photo.width,h=photo.height,fade=ctx.createLinearGradient(0,400,0,990)
 ctx.drawImage(photo,w*.54,h*.502,w*.375,h*.245,0,400,900,590)
 fade.addColorStop(0,'#112335');fade.addColorStop(.28,'#11233500');fade.addColorStop(.72,'#07152200');fade.addColorStop(1,'#071522')
 ctx.fillStyle=fade;ctx.fillRect(0,400,900,590);link.href=c.toDataURL()
 }
 photo.src='./assets/vista/5.webp'
}
 pairs.forEach(([v,l],i)=>{text(l,64+i*270,1060,25,muted);text(v,64+i*270,1115,35)})
 text(T('vista.o_r_v_i_a_'),65,1245,22,gold);$('#download').href=c.toDataURL()
}
function selectRide(){if(!items().some(a=>a.sportId==='cycling'))return popup(T('vista.radfahrt_auswaehlen'),'<p>' + T('vista.noch_keine_radfahrt_erfasst') + '</p>');popup(T('vista.radfahrt_auswaehlen'),items().map((a,i)=>a.sportId==='cycling'?row('ride'+i,'card',date(a),time(a.durationSeconds)+' · '+fmt(a.summary?.distanceKm||0)+' km'):'').join(''))}
function shortcuts(){popup('Schnellzugriff',(window.ORVIA&&ORVIA.kiPlan&&ORVIA.kiPlan.an()?row('kiweek','timer','Mit ORVIA planen','Termine, Reisen oder wenig Zeit in einem Satz'):'')+row('variants','grid',T('vista.varianten_vergleichen'),'Weniger, normal oder mehr Umfang')+row('lab','book','Von Hand planen',T('vista.wochenplan_bearbeiten'))+row('goals','goal',T('vista.meine_ziele'),T('vista.prioritaet_und_fortschritt'))+row('addgoal','goal',T('vista.ziel_hinzuf_gen'),T('vista.alle_zielarten_und_schneller_laufmodus'))+row('journal','search',T('vista.training_finden'),T('vista.sport_datum_oder_distanz'))+row('review','bars','Wochenrückblick',T('vista.trainingszeit_und_verteilung'))+row('cards','card','Radkarten',T('vista.vier_motive_zwei_designs'))+row('pace','timer','Pace-Rechner',T('vista.zeit_tempo_und_distanz'))+row('best','bars','Bestzeiten',T('vista.laufen_rad_und_schwimmen'))+row('mile','goal','Meilensteine',T('vista.naechstes_etappenziel'))+row('strength','weight','Kraftprofil',T('vista.uebungen_und_satzverlauf'))+row('settings','grid','Einstellungen',T('vista.geraete_darstellung_und_konto')))}
function inject(){
 let previous;const summary=()=>previous??=week(0)
 for(let [id,selector,html] of [
 ['today','#sun-home',()=>row('review','bars',T('vista.dein_wochenrueckblick'),summary().label+' · '+summary().rows.length+T('vista.einheiten_'))+row('short','grid',T('vista.alle_werkzeuge'),T('vista.ziele_rekorde_rechner_und_mehr'))],
 ['plan','#gmPlan .pano-tools',()=>'<div class="pl-route drei">'+bt('addgoal',svg('goal')+' Neues Ziel')+bt('lab',svg('book')+' Von Hand')+bt('short',svg('grid')+T('vista.werkzeuge'))+'</div>'],
 ['akt','#gmAkt .hdr',()=>'<div class="pl-route">'+bt('journal',svg('search')+T('vista.suchen'))+bt('cards',svg('card')+T('vista.radkarten'))+bt('compact',svg('book')+(compact?T('vista.gross'):T('vista.liste')))+'</div>'],
 ['dash','#gmAna .hdr',()=>row('review','bars','Wochenrückblick',summary().label+' · '+time(summary().secs))],
 ['prof','#gmProf .ig-profile',()=>'<div class="pl-route">'+bt('short',svg('grid')+T('vista.werkzeuge'))+bt('cards',svg('card')+T('vista.radkarten'))+'</div>']
 ]){
 let root=$(selector);if(!root||$('#pl-'+id))continue;html=html()
 let el=document.createElement('div');el.id='pl-'+id;el.className='pl-panel';el.innerHTML=html;root.after(el)
 }
 document.body.classList.toggle('pl-small',compact)
 for(let card of document.querySelectorAll('#gmAkt .activity-card[data-shot=ride]:not(.pl-hit)')){
 card.classList.add('pl-hit')
 }
}
let timer;new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(inject,65)}).observe(document.body,{childList:true,subtree:true});inject()
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-pl]')?.dataset.pl;if(!a)return
 let k=a.replace(/\d+$/,''),n=Number(a.slice(k.length))
 if(k==='period'){period=n;return review()}
 if(k==='art'){num=n;return cards()}
 if(k==='style'){style=n;return cards()}
 if(k==='sp'){sport=n;return search()}
 if(k==='short')return shortcuts()
 if(k==='cards')return cards();if(k==='ridelist')return selectRide();if(k==='ride')return createCard(n)
 if(k==='review')return review()
 if(k==='journal'){query='';sport=0;search();$('#pl-q').focus();return}
 if(k==='findweek'){let a=week(period),records=items();popup(a.label,a.rows.map(t=>row('item'+records.findIndex(z=>z.clientRecordId===t.clientRecordId),'book',esc(sports[t.sportId]||t.sportId),date(t)+' · '+time(t.durationSeconds))).join(''));return}
 dlg?.close()
 switch(k){
 case 'compact':compact=!compact;$('#pl-akt').remove();inject();break
 case 'item':{let t=items()[n];if(!t)return;showTab('akt');gmOpenActivityPage(t.clientRecordId);break}
 // Dieselbe Woche wie der Knopf im Plan: die gerade gezeigte
 case 'kiweek':{const tor=!document.getElementById('tab-plan').classList.contains('hide')&&$('#gmPlan .ki-tor-a');if(tor)tor.click();else ORVIA.weg.zu('woche-planen',{von:'heute'});break}
 case 'variants':gmOpenVariantSheet();break
 case 'goals':showTab('mehr');ORVIA.screens.profileV14.setTab('ziele');break
 case 'addgoal':openGoalEditor();break
 case 'pace':gmOpenPaceCalcSheet();break
 case 'mile':gmOpenMilestonesEntry();break
 case 'best':gmOpenBestTimesEntry();break
 case 'strength':openStrengthProfile();break
 case 'settings':showTab('mehr');gmOpenProfPage('settings');break
 case 'lab':openPlanEditor();break
 case 'exit':e.target.closest('dialog').close()
 }
})
})()

;
;(()=>{
const $=(s,p=document)=>p.querySelector(s),all=(s,p=document)=>[...p.querySelectorAll(s)],esc=gmEsc
const div=(cl,h)=>{let n=document.createElement('div');n.className=cl;n.innerHTML=h;return n}
function nav(labels,fn){let n=div('v-tabs',labels.map(t=>'<button type="button">'+t+'</button>').join(''));[...n.children].forEach((b,i)=>b.onclick=()=>{[...n.children].forEach(c=>c.setAttribute('aria-pressed',String(c===b)));fn(i)});return n}
function fold(el,title){if(!el||el.closest('.v-fold'))return;let d=document.createElement('details');d.className='v-fold';d.innerHTML='<summary>'+title+'</summary>';el.before(d);d.append(el)}
function score(){
 let root=$('#detailSheet'),head=$('.sh-head',root)
 if(!head||!$('.score-not',root)||head.dataset.v)return
 let o=orviaScore(),d=gmDashVM();if(!o?.subs?.length)return
 head.dataset.v=1
 let blocks=all(':scope>.sh-block',root),body=blocks.find(b=>$('.fcard',b)),sum=blocks.find(b=>$('.brow',b))
 let top=div('v-score','<button aria-label="' + T('vista.schliessen') + '" onclick="gmCloseSheets()">×</button><div class="v-orb"><b>'+o.score+'</b><small>von 100</small></div><div><small>' + T('vista.deine_tagesform') + '</small><h2>'+esc(gmActionHeadline(o.decision)||o.status.l)+'</h2><span>Heute · '+new Date(todayStr()+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'long'})+'</span></div>')
 head.before(top);head.style.display='none'
 let rest=all(':scope>.source,:scope>.sh-block',root)
 let brief=div('v-brief',o.subs.map(([name,v,w])=>{
   const valid=Number.isFinite(v)&&Number.isFinite(w)&&w>0
   return '<div><span>'+esc(name)+'</span><b>'+(valid?Math.round(v):'—')+'</b><i style="--pct:'+(valid?v:0)+'%"></i><small>'+(valid?w+' % Gewicht':esc(T('focus.missing')))+'</small></div>'
 }).join(''))
 top.after(brief)
 const decision=o.decision
 if(decision?.scoreCapped&&Number.isFinite(decision.scoreRaw)){
   const note=div('focus-cap','')
   note.textContent=T('focus.cap',{raw:decision.scoreRaw,score:o.score})
   top.after(note)
 }
 let n=nav(['Erholung','Berechnung'],i=>{rest.forEach(b=>b.classList.toggle('v-hide',i===0?b!==body:b===body||!!$('.ci-vals',b)))})
 brief.after(n);n.firstChild.click()
 if(body){
 $('.bh',body).textContent=T('vista.deine_messwerte')
 $('p',body).textContent=T('vista.tippe_auf_einen_wert_um')
 all('.fcard',body).forEach((c,i)=>{
 let metric=d.breakdown?.filter(x=>x[1]!=null)[i],raw=$('.fraw',c);if(!metric||!raw||!$('.fp',c)||!$('.fbody-in',c))return;let [name,pts,key,reason,norm,val]=metric
 let value=name==='Schmerz'&&val!=null?val+' / 10':name==='HRV'&&val!=null?val+' ms':name==='Ruhepuls'&&val!=null?val+' bpm':name==='Schlaf-Konto'&&reason?.includes(': ')?reason.split(': ').pop().replace('.',','):norm+' / 100'
 raw.textContent=value;$('.fp',c).textContent=name==='Schlaf-Konto'?T('vista.defizit_der_letzten_7_naechte'):name==='Schmerz'&&val===0?T('vista.keine_schmerzen'):name==='HRV'?'Herzfrequenzvariabilität':''
 $('.fbody-in',c).prepend(div('v-note',T('vista.beitrag_zur_erholung')+pts+T('vista.punkte')))
 })
 }
 if(sum)$('.bh',sum).textContent=T('vista.so_wird_deine_tagesform_berechnet')
 let last=$('.score-not',root);$('.bh',last).textContent=T('vista.was_heute_vorrang_hat')
 $('p',last).textContent=T('vista.schmerzen_und_krankheit_koennen_die')
}
function plan(){
 let p=$('#gmPlan'),strip=$('.peak-week',p),list=$('.plan-list',p)
 if(!strip||!list||strip.dataset.v)return
 strip.dataset.v=1
 let current=$('[aria-current]',strip)||strip.firstChild
 let caption=div('v-day','<strong></strong><button>' + T('vista.ganze_woche') + '</button>')
 list.before(caption)
 function show(b){
 all('button',strip).forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',String(b===x))})
 all('.session-card',list).forEach(c=>c.classList.toggle('v-hide',!!b&&$('.peak-date',c)?.textContent!==b.getAttribute('aria-label')))
 // Zusätzliche Einheiten stehen hinter ihrem Tag und werden mit ihm gezeigt oder verborgen
 {let weg=false;for(const c of list.children){if(c.classList.contains('session-card'))weg=c.classList.contains('v-hide');else c.classList.toggle('v-hide',weg)}}
 $('strong',caption).textContent=b?['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'][[...strip.children].indexOf(b)]+' · '+b.getAttribute('aria-label').slice(3):T('vista.alle_tage')
 $('button',caption).textContent=b?T('vista.ganze_woche'):'Tagesansicht'
 $('button',caption).onclick=()=>show(b?null:current)
 list.classList.toggle('v-single',!!b)
 }
 all('button',strip).forEach(b=>b.onclick=()=>{current=b;show(b)})
 show(current);let totals=$('.ws-card',p);if(totals)list.after(totals)
 let group=0
 for(let el of [...p.children]){
 if(el.matches('.hdr,.pano-tools,#pl-plan,.tabspacer,.ki-tor'))continue
 if(el.matches('.sectlabel')&&el.nextElementSibling?.querySelector('.pq-grid'))group=1
 if(el.matches('.sectlabel')&&el.nextElementSibling?.querySelector('.fc-labels,.ph-bar,.ph-now,.vol-row'))group=2
 el.dataset.vgroup=group
 }
 let tabs=nav(['Woche','Plancheck','Aufbau'],i=>all('[data-vgroup]',p).forEach(x=>x.classList.toggle('v-hide',+x.dataset.vgroup!==i)))
 $('.hdr',p).after(tabs);{const tor=$('.ki-tor',p);if(tor)tabs.before(tor)}tabs.firstChild.click()   // der Assistent steht über den Reitern, im ersten Bild
 let tools=$('.pano-tools',p)
 if(tools){tools.children[0].textContent=T('vista.plan_aendern');tools.children[2].textContent=T('vista.ziel_');tabs.after(tools)}
 let ig=$('.ig-card',p);if(ig&&ig.tagName==='DETAILS')list.after(ig);if($('#pl-plan',p))p.insertBefore($('#pl-plan',p),$('.tabspacer',p))
 let note=list.nextElementSibling;if(note?.matches('.mini-note')&&note.innerText.includes('Goldenes'))note.style.display='none'
 let fc=$('.fc-labels',p);if(fc&&!/\d/.test(fc.textContent)){fc.style.display='none';$('.fc-corridor',p)?.classList.add('v-hide')}
}
function goals(){
 let tab=$('#gmProf .pv-tab')
 if(tab&&!tab.dataset.v){tab.dataset.v=1
 let ps=$('#gmProf .ps-card'),menu=$('#pl-prof')
 if(ps)tab.after(ps)
 if(menu&&ps)ps.after(menu)
 let note=$('.pv-alloc-note',tab);if(note)fold(note,T('vista.wie_sich_deine_trainingszeit_verteilt'))
 }
 let menu2=$('#pl-prof');if(menu2&&tab&&menu2.compareDocumentPosition(tab)&4)tab.after(menu2)
 let g=$('.gd2')
 if(g&&!g.dataset.v){g.dataset.v=1
 let reasons=$('.gd-reasons',g);if(reasons)fold(reasons,T('vista.was_die_einschaetzung_beeinflusst'))
 let group=0
 for(let el of [...g.children]){
 if(el.matches('.gd-hero,.gd-feas'))continue
 if(el.matches('.sectlabel')&&/plan|woche|schritt/i.test(el.innerText))group=1
 if(el.matches('.sectlabel')&&/historie|verwalten|wechselwirkungen/i.test(el.innerText))group=2
 el.dataset.g=group
 }
 let groups=[...new Set(all('[data-g]',g).map(c=>c.dataset.g))]
 if(groups.length>1){let bar=nav(groups.map(i=>['Ziel',T('vista.training'),'Verlauf'][i]),n=>all('[data-g]',g).forEach(c=>c.classList.toggle('v-hide',c.dataset.g!==groups[n])));let feas=$('.gd-feas',g);if(feas)feas.dataset.g=0;$('.gd-hero',g)?.after(bar);bar.firstChild.click()}
 }
}
const dict={'half_marathon':'Halbmarathon','marathon':'Marathon','Datenlage, Baselines & Konfidenz':T('vista.training_und_erholung_im_verlauf'),'ORVIA Intelligence':T('vista.deine_entwicklung'),'Grundplan':T('vista.plan_aendern'),[T('vista.n_chster_reiz')]:T('vista.im_fokus'),'Z2 Dauerlauf':T('vista.lockerer_lauf'),'Easy Z2':T('vista.lockere_fahrt'),'Long Run':T('vista.langer_lauf'),'Zielvertrag':T('vista.wann_dein_ziel_zaehlt'),'Prognoseverlauf':T('vista.deine_prognose_im_verlauf'),[T('vista.was_der_plan_daraus_macht')]:T('vista.training_fuer_dein_ziel'),'Einzahlungen der letzten 4 Wochen':T('vista.schluesseleinheiten_der_letzten_4_wochen'),'Kraftprofil':'Kraftprofil','Konfidenz':'Aussagekraft','Aktivitäten':'Aktivitäten','Profilstärke':'Profilangaben',[T('vista.wichtigste_erkenntnis_heute')]:T('vista.heute_im_fokus'),'Was ORVIA daraus macht':T('vista.deine_trainingsmuster'),[T('vista.bereit_f_r_technik')]:T('vista.heute_im_wasser'),[T('vista.daten_pr_fen')]:T('vista.daten_ansehen'),'Recovery Time':'Erholungszeit','Readiness':'Trainingsbereitschaft',[T('vista.sekund_res_entwicklungsziel')]:'Nebenziel','Erhaltungsziel':T('vista.niveau_halten'),'Langfristiges Hintergrundziel':T('vista.langfristiges_ziel'),'Die Stellschraube':T('vista.dein_naechster_schritt'),'Gefährdet':T('vista.zielzeit_noch_ausser_reichweite'),[T('vista.aufschl_sselung_der_erholung')]:T('vista.deine_erholung'),'Belastungsbalance':'Belastungsverteilung','Zeitmachbarkeit':'Zeitbedarf','Zielabdeckung':T('vista.ziele_im_plan'),'Sportbalance':T('vista.sportarten_im_plan'),'Ausgangswert':'Startwert',[T('vista.erreicht_hei_t')]:T('vista.dein_ziel'),[T('vista.wenn_es_nicht_klappt')]:T('vista.bei_verfehlter_zielzeit'),[T('vista.neue_aktivit_t')]:T('vista.training_eintragen'),'Weitere Aktionen':T('vista.training_erfassen'),'Schnellzugriff':'Werkzeuge','Laufziel in 3 Schritten':T('vista.direkt_zur_zielzeit'),[T('vista.ziel_hinzuf_gen')]:T('vista.neues_ziel')}
function copy(root){
 let w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),x
 while(x=w.nextNode()){
 if(!x.parentElement||x.parentElement.closest('script,style,textarea,option,svg,.v-tabs'))continue
 let t=x.nodeValue.trim();if(!t||t.length>1500)continue
 let a=Object.hasOwn(dict,t)?dict[t]:t.replace(/\bhalf_marathon\b/g,'Halbmarathon').replace(/\bACWR außerhalb\b/g,T('vista.acwr_ausserhalb_des_bereichs')).replace(/\bKonfidenz\b/g,'Aussagekraft').replace(/ · read-only| — read-only/g,'').replace(/\bGoal-Engine\b/g,'Zielplanung').replace(/Anteil am Trainingsbudget/g,T('vista.geplanter_zeitanteil')).replace(/(\d+) Lücken kosten dich gerade Genauigkeit\./g,T('vista.noch_1_angaben_offen')).replace(/verfügbar — keine Einheit geplant/g,T('vista.keine_einheit_geplant')).replace(T('vista.noch_nicht_verfuegbar_noch_keine'),T('vista.fuer_ein_muster_fehlen_noch')).replace(/Datenlage, Baselines & Konfidenz/g,T('vista.training_und_erholung_im_verlauf'))
 a=a.replace(T('vista.nichts_verschwindet_still'),'').replace(T('vista.aus_dem_ziel_und_den'),T('vista.aenderungen_findest_du_im_verlauf')).replace(T('vista.bei_gleichbleibendem_trend'),T('vista.bei_gleichbleibendem_trend')).replace(T('vista.belastungsbalance_einheiten_liegen_ungleich_ueber'),T('vista.die_belastung_verteilt_sich_ungleich')).replace(T('vista.es_fehlt_ein_leistungstest'),T('vista.fuer_eine_prognose_fehlt_noch')).replace(T('vista.datenlage_baselines_aussagekraft'),T('vista.training_und_erholung_im_verlauf')).replace(T('vista.tage_0_aktivitaeten'),T('vista.tage_0_aktivitaeten'))
 if(t!==a)x.nodeValue=x.nodeValue.replace(t,a)
 }
}
function wizard(){
 const cat=$('#gw_cat'),w=window._gw,races=['run_5k','run_10k','half_marathon','marathon']
 if(cat&&w&&!cat.dataset.v&&$('.sun-short')&&!w.id){
 cat.dataset.v=1
 let field=cat.parentNode,search=$('input[type=search]',field)
 if(!search)return
 let fast=div('v-fast','<small>' + T('vista.schnellstart') + '</small><h3>' + T('vista.welches_rennen') + '</h3><div>'+['5 km','10 km','Halbmarathon','Marathon'].map((t,i)=>'<button type="button" data-fast="'+i+'">'+t+'</button>').join('')+'</div>')
 field.before(fast)
 let progress=$('.gw-steplabel');if(progress)progress.textContent=T('vista.waehle_dein_ziel')
 $('.gw-prog').classList.add('v-hide')
 $('label',field).textContent=T('vista.weitere_ziele')
 let categories=div('v-cat',''),groups=all('.seg-group',cat)
 groups.forEach((g,i)=>{let b=document.createElement('button');b.type='button';b.textContent=g.textContent;b.onclick=()=>{
 search.value='';search.dispatchEvent(new Event('input',{bubbles:true}))
 let visible=false;for(let el of cat.children){if(el.classList.contains('seg-group'))visible=el===g;el.classList.toggle('v-hide',!visible)}
 all('button',categories).forEach(n=>n.classList.toggle('sel',n===b))
 };categories.append(b)})
 cat.before(categories)
 cat.classList.add('v-hide')
 search.addEventListener('input',()=>{cat.classList.remove('v-hide');all('.v-hide',cat).forEach(b=>b.classList.remove('v-hide'));all('.sel',categories).forEach(c=>c.classList.remove('sel'))})
 fast.onclick=ev=>{let b=ev.target.closest('button');if(!b)return;let key=races[+b.dataset.fast]
 search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));let target=$('[data-v="'+key+'"]',cat);target.click();if($('#gw_title'))$('#gw_title').value=b.textContent;$('.sun-short').click()
 }
 let reset=cat.nextElementSibling;if(reset?.classList.contains('sun-quiet'))reset.onclick=()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus()}
 }
 let input=$('#gw_tgt_time')
 if(input&&w?.fast&&!input.dataset.v){
 input.dataset.v=1
 let distance=[5,10,21.0975,42.195][races.indexOf(w.draft.category)]
 let preview=div('v-preview','')
 ;(input.closest('.row2')||input.closest('.gm-field')).after(preview)
 function calc(){
 let t=input.value.trim().split(':').map(Number);let s=t.reduce((a,b)=>a*60+b,0),pace=Math.round(s/distance)
 preview.innerHTML='<small>'+esc(w.draft.title)+' · ' + T('vista.zieltempo') + '</small><b>'+(t.length>=2&&t.length<=3&&t.slice(1).every(v=>v>=0&&v<60)&&pace>0?Math.floor(pace/60)+':'+String(pace%60).padStart(2,'0')+' min/km':T('vista.zeit_eingeben'))+'</b>'
 }
 calc();input.addEventListener('input',calc)
 }
}
function refresh(){
 wizard();
 score();plan();goals();let extra=$('#pl-plan'),spacer=$('#gmPlan .tabspacer');if(extra&&spacer&&extra.nextElementSibling!==spacer)spacer.before(extra)
 for(let n of all('#gmPlan .hdr .date:not([data-v])')){n.dataset.v=1;n.textContent=n.textContent.split(T('vista.struktur'))[0].replace(T('vista.varianten'),'').replace(T('vista.basis_woche_1_von_5'),'')}
 for(let a of all('#gmAna .seg-nav ~ div,.pv-tab,.orvia-sheet,.sheet.on,#gmPlan,#gmAkt,#gmProf>.ig-profile,#gmAna .hdr,.plus[open]'))copy(a)
 let empty=all('#gmAna .card').filter(n=>n.textContent.includes(T('vista.fuer_ein_muster_fehlen')));if(empty.length>1)empty.slice(1).forEach(n=>n.classList.add('v-hide'))
}
let timer;new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=0;refresh()},32)}).observe(document.body,{childList:true,subtree:true});setTimeout(refresh,500)
})()

;
;(()=>{
const all=(s,p=document)=>[...p.querySelectorAll(s)],$=(s,p=document)=>p.querySelector(s)
window.vistaActivity=(host,spec,ch,u,api)=>{
 let m=api.model();if(!m||m.have.length<2)return
 let valid=m.have.filter(p=>!p.mark&&Number.isFinite(p.v))
 if(!valid.length)return
 let root=document.createElement('div'),plot=document.createElement('div')
 root.className='v3activity';root.innerHTML='<div class="v3swap"><button type="button" aria-pressed="true">' + T('vista.saeulen') + '</button><button type="button" aria-pressed="false">' + T('vista.einzelwerte') + '</button></div>'
 root.append(plot);host.before(root)
 let n=Math.min(valid.length,host.clientWidth>500?24:12),width=(m.x1-m.x0)/n
 let buckets=Array.from({length:n},()=>[])
 valid.forEach(p=>buckets[Math.min(n-1,Math.max(0,Math.floor((p.xa-m.x0)/width)))].push(p))
 const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
 let series=buckets.map(b=>b.length?b.reduce((s,p)=>s+p.v,0)/b.length:null)
 let times=buckets.map((b,i)=>m.timeAxis?clock(m.x0+width*i):String(i+1))
 vistaBars(plot,{label:T('vista.je_abschnitt'),unit:u?' '+u:'',series,times,ranges:buckets.map(b=>b.length?[Math.min(...b.map(x=>x.v)),Math.max(...b.map(x=>x.v))]:[]),samples:valid.map(x=>x.v),ends:buckets.map((_,i)=>m.timeAxis?clock(m.x0+width*(i+1)):String(i+1)),fmtValue:spec.fmt})
 let note=document.createElement('div');note.className='v3note';note.textContent=m.timeAxis?T('vista.saeule_je_zeitabschnitt_strich_fuer'):T('vista.je_abschnitt');plot.append(note)
 let last=series.findLastIndex(Number.isFinite)
 if(last>=0&&last<n-1)plot.querySelector('.v3canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'Home'}))
 const toggle=i=>{plot.hidden=i===1;host.classList.toggle('v3off',!i);all('.v3swap button',root).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));api.clear()}
 all('.v3swap button',root).forEach((b,i)=>b.onclick=()=>toggle(i));toggle(0)
}
function clean(){
 for(let n of all('#gmPlan .pq-grid:not([data-scored])')){
 n.dataset.scored=1
 let nodes=all('.pq',n),vals=nodes.map(el=>parseFloat($('.pqv',el)?.textContent))
 if(vals.length!==6||!vals.every(x=>Number.isFinite(x)&&x>=0&&x<=100))continue
 let g=document.createElement('div');g.className='v3quality'
 nodes.forEach((el,i)=>{let b=document.createElement('div');b.innerHTML='<i style="height:'+vals[i]+'%"><b>'+vals[i]+'</b></i><small>'+(i+1)+'</small>';g.append(b);$('.pqt',el).prepend((i+1)+' · ')})
 n.before(g);n.classList.add('v3list')
 }
 
 let c=all('#gmAnaPanel .insight-card').filter(n=>n.textContent.includes(T('vista.fuer_ein_muster_fehlen'))||n.textContent.includes(T('vista.keine_belegten_muster')))
 for(let el of c){
 if(el.previousElementSibling?.classList.contains('sectlabel'))el.previousElementSibling.classList.add('v3off')
 el.classList.add('v3off')
 }
 for(let el of all('#tab-heute .card:not([data-v3]),#tab-heute .kcard:not([data-v3])')){
 el.dataset.v3=1
 let t=el.textContent
 if(t.includes('Belastungs-Beitrag')){
 let d=gmDashVM().contrib?.slice().reverse();if(!d?.length||!d.every(x=>Number.isFinite(+x[2])))continue
 el.innerHTML='<div class="ctitle">' + T('vista.trainingsbelastung') + '</div><div class="v3load"></div>'
 vistaBars(el.lastChild,{series:d.map(x=>+x[2]),times:d.map(x=>x[1].split(' ·')[0]),label:T('vista.letzte_trainingstage'),unit:T('vista.srpe')})
 }
 if(t.includes(T('vista.verlauf_noch_nicht_verfuegbar'))&&!/\d/.test(t)){
 let title=$('.ctitle',el)
 if(title){let label=document.createElement('span');label.className='v3note';label.textContent=T('vista.noch_keine_messreihe');el.replaceChildren(title,label)}
 }
 if(t.includes(T('vista.noch_nicht_verf_gbar'))){
 let metric=$('.kv',el)
 if(metric&&/\d/.test(metric.textContent))for(let child of [...el.children])if(!child.children.length&&child.textContent.trim()===T('vista.noch_nicht_verf_gbar'))child.classList.add('v3off')
 }
 }
 for(let n of all('#gmAnaPanel .kpi-row .kpi,#gmAnaPanel .kpi-row .kcard'))if($('b,.kv',n)?.textContent.trim()==='—'&&!n.hasAttribute('onclick'))n.classList.add('v3off')
 for(let n of all('.ps-card,.ax-page,.ig-card,.decision-hero,.ws-card,.card,.kcard,.insight-card,.mile,.goal-card,.gd2,.orvia-sheet,.sheet.on,.setting-group')){
 if(n.dataset.v3text)continue;n.dataset.v3text=1
 let w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT),x
 while(x=w.nextNode()){
 let s=x.nodeValue;if(s.length>600)continue
 let t=s.replace(T('vista.orvia_debrief'),T('vista.training_im_rueckblick')).replace(T('vista.ohne_geplante_vorgabe_gibt_es'),T('vista.fuer_diese_einheit_gibt_es')).replace(T('vista.keine_plan_einheit_zugeordnet'),T('vista.mit_dem_plan_verknuepfen')).replace(T('vista.zaehlt_nicht_zur_planerfuellung_bis'),T('vista.ordne_dieses_training_zu_damit')).replace(T('vista.umfang_und_erholung_tragen_das'),T('vista.dein_wochenumfang_und_deine_erholung')).replace(T('vista.grenzen_setzt_weiterhin_der_plan'),T('vista.die_vorgaben_stehen_im_wochenplan')).replace(T('vista.2_luecken_kosten_dich_gerade'),T('vista.zwei_angaben_fehlen_noch')).replace('Profilstärke','Profilangaben').replace(T('vista.echte_bestzeit'),T('vista.gemessene_bestzeit'))
 if(s!==t)x.nodeValue=t
 }
 }
 for(let el of all('#gmPlan .mini-note'))if(el.textContent.includes(T('vista.goldenes_symbol')))el.classList.toggle('v3off',!!$('#gmPlan .v-single'))
}
let t;new MutationObserver(()=>{if(!t)t=setTimeout(()=>{t=null;clean()},90)}).observe(document.body,{childList:true,subtree:true});setTimeout(clean,400)
})()

;
;(()=>{
const $=(s,p=document)=>p.querySelector(s),all=(s,p=document)=>[...p.querySelectorAll(s)],sports={running:'Laufen',cycling:'Rad',swimming:'Schwimmen',strength:'Kraft'}
const rows=()=>listActivitiesUnified(500).filter(t=>t.status==='completed'&&t.startedAt&&t.durationSeconds>0)
const clock=s=>{let m=Math.round(s/60);return (m>=60?Math.floor(m/60)+' h ':'')+m%60+' min'}
let span=28,filter='',focus=-1
const sum=a=>a.reduce((s,x)=>s+x.durationSeconds,0)
function chart(el){
 const count=span===7?7:span/7,unit=span/count,end=Date.parse(todayStr()+'T00:00:00Z'),start=end-(span-1)*86400000
 const date=i=>new Date(start+i*86400000).toISOString().slice(0,10),short=i=>date(i).slice(5).split('-').reverse().join('.')+'.'
 const data=rows().filter(x=>x.startedAt.slice(0,10)>=date(0)&&x.startedAt.slice(0,10)<date(span)),sub=a=>a.filter(x=>!filter||x.sportId===filter)
 const bins=Array.from({length:count},(_,i)=>data.filter(x=>x.startedAt.slice(0,10)>=date(i*unit)&&x.startedAt.slice(0,10)<date(i*unit+unit))),peak=Math.max(1,...bins.map(b=>sum(sub(b))))
 const names=Object.keys(sports),range=i=>short(i*unit)+(unit>1?' – '+short(i*unit+6):'')
 let a=sub(focus<0?data:bins[focus]),dlg=el.closest('dialog')
 el.innerHTML='<div class="spread"><strong>' + T('vista.trainingszeit') + '</strong><button class="expand4" aria-label="'+(dlg?T('vista.schliessen'):'Vergrößern')+'">'+(dlg?'×':'<svg width="18" height="18" viewBox="0 0 20 20"><path stroke="currentColor" fill="none" stroke-width="1.6" d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg>')+'</button></div><div class="period4">'+[7,28,84].map((n,i)=>'<button aria-pressed="'+(span===n)+'">'+[T('vista.7_tage'),T('vista.4_wochen'),T('vista.12_wochen')][i]+'</button>').join('')+'</div><div class="spread"><strong style="font-size:29px;letter-spacing:-1px">'+clock(sum(a))+'</strong><span>'+a.length+' '+(a.length===1?'Einheit':'Einheiten')+'</span></div><small>'+(focus<0?short(0)+' – '+short(span-1):range(focus))+'　·　'+(filter?sports[filter]:T('vista.alle_sportarten'))+'</small><div class="bars4">'+bins.map((b,i)=>{
 let total=sum(sub(b)),h=total/peak*100
 return '<button aria-label="'+range(i)+' '+clock(total)+'" aria-pressed="'+(focus===i)+'"><div style="height:'+h+'%">'+names.map((key,j)=>'<i class="c4'+j+'" style="height:'+sum(sub(b).filter(x=>x.sportId===key))/(total||1)*100+'%"></i>').join('')+'<b>'+(count===12&&(!dlg||innerWidth<700)?'':unit===1?Math.round(total/60): (total/3600).toFixed(1).replace('.',','))+'</b></div><small>'+(count===12&&i%3&&(!dlg||innerWidth<700)?'':short(i*unit))+'</small></button>'
 }).join('')+'</div><small>'+(unit===1?T('vista.minuten_pro_tag'):T('vista.stunden_pro_woche'))+'</small><div class="legend4">'+names.map((key,j)=>'<button aria-pressed="'+(filter===key)+'"><i class="c4'+j+'"></i>'+sports[key]+'<b>'+clock(sum((focus<0?data:bins[focus]).filter(x=>x.sportId===key)))+'</b></button>').join('')+'</div>'+(filter||focus>=0?'<button class="reset4">' + T('vista.auswahl_aufheben') + '</button>':'')
 let bind=(s,fn)=>all(s,el).forEach((b,i)=>b.onclick=()=>{fn(i);chart(el);all(s,el)[i]?.focus({preventScroll:true})})
 bind('.period4 button',i=>{span=[7,28,84][i];focus=-1});bind('.bars4 button',i=>focus=focus===i?-1:i);bind('.legend4 button',i=>filter=filter===names[i]?'':names[i]);bind('.reset4',()=>{focus=-1;filter=''})
 $('.expand4',el).onclick=()=>{if(dlg)return dlg.close()
 dlg=document.createElement('dialog');dlg.className='full4';dlg.innerHTML='<div class="panel4"></div>';document.body.append(dlg);dlg.onclose=()=>{dlg.remove();chart(el)};dlg.showModal();chart(dlg.firstChild);$('.expand4',dlg).focus()}
}
function refresh(){
 let panel=$('#gmAnaPanel'),c=$('#gmAnaChart')
 if(panel&&c&&panel.contains(c)&&!$('.panel4',panel)){
 let el=document.createElement('section');el.className='panel4';panel.prepend(el);chart(el)
 }
 let pg=$('#gmProf')
 if(pg)pg.classList.toggle('tickets',!!$('.seg-btn.on[data-tab=ziele]',pg))
 let goal=$('#tab-heute .goalbar')?.closest('.card'),box=$('#gmPlan .pano-tools')
 if(!goal&&(!box||box.dataset.four))return
 let g=listGoals().find(x=>x.priority===1&&x.status==='active')
 let title=g?gmEsc(g.title===g.category?({half_marathon:'Halbmarathon',marathon:'Marathon'}[g.category]||g.title):g.title):T('vista.ziel_auswaehlen')
 let dd=g?.targetDate?Math.round((Date.parse(g.targetDate)-Date.parse(todayStr()))/86400000):null
 let value=g?.metricType==='time'&&g.targetValue>0?Math.floor(g.targetValue/3600)+':'+String(Math.floor(g.targetValue/60)%60).padStart(2,'0')+':'+String(g.targetValue%60).padStart(2,'0'):''
 let text='<div><small>'+(g?'HAUPTZIEL':'SAISON')+(dd!=null&&dd>=0?'　·　'+dd+T('vista.tage'):'')+'</small><strong>'+title+'</strong></div><b>'+value+'　›</b>'
 let go=()=>{if(g)openGoalDetail(g.id);else openGoalEditor()}
 if(goal&&g&&!goal.querySelector('.link4')){goal.innerHTML='<button class="link4">'+text+'</button>';goal.firstChild.onclick=go}
 if(box&&!box.dataset.four&&$('#gmPlan .v-tabs')){
 box.dataset.four=1;let btn=document.createElement('button');btn.className='link4 race4';btn.innerHTML=text;btn.onclick=go
 $('#gmPlan .v-tabs')?.before(btn)
 }
}
let timer;new MutationObserver(()=>{if(!timer)timer=setTimeout(()=>{timer=null;refresh()},80)}).observe(document.body,{childList:true,subtree:true});refresh()
})()

;
;(()=>{
const $=(s,p=document)=>p.querySelector(s),el=(c,h,t='div')=>{let n=document.createElement(t);n.className=c;n.innerHTML=h;return n}
function view(){
 let mark=$('.peak-brand')
 if(!mark)return
 for(let root of ['#gmPlan','#gmAna','#gmAkt','#gmProf']){
 let page=$(root),hdr=page&&$('.hdr',page)
 if(!page)continue
 if(root==='#gmProf'){
 let profile=$('.ig-profile',page)
 if(!profile)continue
 hdr=$('.heading5',page)
 if(!hdr){hdr=el('heading5 hdr','<div><div class="greet">' + T('vista.deine_saison') + '</div><h1>' + T('vista.profil') + '</h1></div>');profile.before(hdr)
 let edit=$('.ig-top .mini-btn:not(.primary)',profile);if(edit){let b=edit.cloneNode(true);b.classList.add('iconbtn');hdr.append(b)}}
 let label=$('.seg-btn.on',page)?.dataset.tab
 let title=label==='ziele'?T('vista.meine_ziele'):label==='leistung'?'Leistung':T('vista.profil')
 if($('h1',hdr).textContent!==title)$('h1',hdr).textContent=title
 }
 if(!hdr||$('.word5',hdr))continue
 let logo=el('word5',mark.innerHTML);logo.setAttribute('aria-hidden','true');hdr.prepend(logo)
 }
 let tools=$('#gmPlan .pano-tools'),r=$('#gmPlan .race4'),tabs=$('#gmPlan .v-tabs')
 if(tools&&r&&tabs&&!$('.manage5')){
 let m=el('manage5','<summary>' + T('vista.verwalten') + '<span>＋</span></summary>','details')
 let card=el('focus5','');r.before(card);card.append(r,m);m.append(tools)
 tools.children[0].textContent=T('vista.plan_aendern');tools.children[1].textContent=T('vista.alle_ziele');tools.children[2].textContent=T('vista.neues_ziel')
 tools.addEventListener('click',()=>m.open=false)
 }
 let act=$('#gmAkt'),ha=act&&$('.hub-actions',act),pl=act&&$('#pl-akt',act)
 if(ha&&pl&&!$('.actions5',act)){
 let stats=$(':scope>.orb-fold',act),more=$('.orb-start',ha)
 if(stats&&more){let d=el('actions5','<summary>' + T('vista.training_erfassen_bestleistungen') + '<span>＋</span></summary>','details')
 ha.after(d);d.append(more,stats);ha.after(pl)}
 }
 let rev=$('#pl-dash'),pan=$('#gmAnaPanel'),seg=$('#gmAna .seg-nav')
 if(rev&&seg&&pan&&rev.nextElementSibling===seg)pan.after(rev)
 let score=$('#command .hero-right summary')
 if(score&&score.textContent.trim()==='Warum?')score.textContent=T('vista.tagesform_ansehen')
}
let token;new MutationObserver(()=>{if(!token)token=setTimeout(()=>{token=null;view()},85)}).observe(document.body,{childList:true,subtree:true});view()
})()

})(_uiT);

// Keep the fade on the stable host when fresh watch data replaces the ring.
;(() => {
  const host = document.querySelector('#command')
  if (!host || !window.requestAnimationFrame) return
  const scene = host.closest('.screen')
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  let pending = false, previous, lastLift
  function paint() {
    pending = false
    const y = Math.max(0, window.scrollY)
    // Move the existing photo on its own layer. Stop updating below the hero.
    const lift = still?.matches ? 0 : Math.min(1, y / Math.max(1, window.innerHeight * .72))
    const root=document.documentElement
    const mountain=root.dataset.orbit==='0'&&root.dataset.theme!=='light'
    if (!mountain && scene && lift !== lastLift) {
      const depth = 1 - (1-lift)**2
      scene.style.setProperty('--ridge-shift', (-32*depth).toFixed(2)+'px')
      scene.style.setProperty('--ridge-scale', (1+.036*depth).toFixed(4))
      lastLift = lift
    }
    const distance = Math.min(182, window.innerHeight * .21)
    const t = Math.max(0, Math.min(1, window.scrollY / (distance || 1)))
    const shade = (1 - t*t*(3 - 2*t)).toFixed(3)
    if (shade === previous) return
    const hero=host.querySelector('.hero-top')
    if(hero)hero.style.setProperty('--summit-shade', shade)
    previous = shade
  }
  function schedule() {
    if (!pending) {
      pending = true
      window.requestAnimationFrame(paint)
    }
  }
  new MutationObserver(()=>{ previous=undefined; schedule() }).observe(host,{childList:true})
  window.addEventListener('scroll', schedule, {passive:true})
  window.addEventListener('resize', schedule)
  window.addEventListener('pageshow', schedule)
  still?.addEventListener?.('change', schedule)
  paint()
})()

// Replay on re-entry and day selection. Keep the clock across sync redraws.
;(() => {
  const page = document.querySelector('#tab-heute')
  if (!page || !window.IntersectionObserver || !window.matchMedia) return
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const starts = new Map(), known = new WeakSet()
  // Only metric slots. Dates, user text, running clocks and form controls stay untouched.
  const metrics = [
    '.v-brief b','.activity-metrics b','.unit-stat .us-v','.iv-stat b','.rh-num','.md-row b','.wst-heronum b','.cd .num','.detail-kpis b',
    '.statgrid3 .n','.sh-stat .n','.sh-block p>b:first-child','.v-orb b','.kpi b',
    '.ig-stat b','.figures b','.ax-stats dd','.aa-hero-main b','.aa-hero-sub b',
    '.bt-time','.bts-time','.bts-tile b','.mt-v','.ps-score b','.kp-hero b',
    '.kp-read .rv','.oc-read2 .rv','.fc-head b','.wst-cell b',
    '.pl-stat b','.pl-feature h2','#gmPlan .ci-w b','#gmAna .spread strong',
    '.rev-serie .s b','.sun-water strong','.sh-head .sh-sub',
    '.sheet .kv','.sheet .fraw','.orvia-sheet .kv','.sheet .ring-c .big'
  ].join(',')
  const groups = '#command .hero-top,#command .ov-load,#command .batt,#modules .kcard,#modules .card:not(.warn),.v3plot,'+metrics
  const fields = '.ring-c .big,.ov-load b,.batt-head .v,.kv,.load-stats .n,.ring-c>div:first-child,.datacell .dn,.nu-hero b,.trend-main b,.v3head strong,.v3value,[onclick*="hrv_ms"] div[style*="font-weight:800"],[onclick*="stress_avg"] div[style*="font-weight:800"]'
  function counter(el) {
    if(el.closest(".link4,.gd-target")||el.matches(".rh-num")&&el.textContent.includes(":"))return
    const node=el.firstChild
    if (!node || node.nodeType!==3) return
    const raw=node.data
    const prefix=el.matches('.sh-head .sh-sub')?(raw.match(/^(?:heute|gestern)\s+/i)?.[0]||''):''
    const text=raw.slice(prefix.length)
    // Keep clock-like results valid across minute and hour boundaries.
    const clock=text.match(/^(\d{1,3}):([0-5]\d)(?::([0-5]\d))?(?![:\d])/)
    const duration=text.match(/^(\d+)\s*h\s*(\d+)\s*min/)
    const m=text.match(/^\s*([+−-]?)(\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?(?![\d.:/])/)
    if(!clock&&!duration&&!m)return
    if(!clock&&!duration&&/^(?:\d{1,2}[.\/-]\d{1,2}|\d{4}-\d{2})/.test(text)&&!/^\d{1,3}\.\d{3}\b/.test(text))return
    let display
    if(clock){
      const parts=clock[0].split(':')
      const total=parts.reduce((sum,n)=>sum*60+Number(n),0)
      display=t=>{
        let left=Math.round(total*t)
        const digits=parts.map((n,i)=>{const a=left%60;left=Math.floor(left/60);return String(a).padStart(2,'0')}).reverse()
        digits[0]=String(Math.floor(Math.round(total*t)/60**(parts.length-1))).padStart(parts[0].length,'0')
        return prefix+digits.join(':')+text.slice(clock[0].length)
      }
    }else if(duration){
      const total=Number(duration[1])*60+Number(duration[2])
      display=t=>{const n=Math.round(total*t);return prefix+Math.floor(n/60)+' h '+n%60+' min'+text.slice(duration[0].length)}
    }else{
      const target=Number(m[2].replaceAll('.','')+(m[3]||'').replace(',','.'))
      const precision=m[3]?m[3].length-1:0
      const format=new Intl.NumberFormat('de-DE',{minimumFractionDigits:precision,maximumFractionDigits:precision,useGrouping:m[2].includes('.')})
      display=t=>prefix+m[1]+format.format(t*target)+text.slice(m[0].length)
    }
    let last=raw
    const score=el.matches('#command .ring-c .big')
    return {raw,update(t){
      // Keep the actual score available to assistive technology while the visual layer counts.
      if(score){
        if(t===1)delete el.dataset.count
        else el.dataset.count=display(t)
        return
      }
      if(node.data!==last)return // interactive chart selection takes precedence
      const next=t===1?raw:display(t)
      if(next!==last)node.data=last=next
    }}
  }
  const active=new WeakMap(), visible=new Set(), visited=new WeakSet()
  function play(box,replay=false,day=false) {
    active.get(box)?.()
    const single=box.matches(metrics)
    const nums=Array.from(single?[box]:box.querySelectorAll(day?'.v3value':fields),counter).filter(Boolean)
    const circle=box.querySelector('.ringsvg circle[stroke-dashoffset]')
    const bars=box.querySelectorAll('.bar-mini i,.batt-fill,.spark rect,.v3hit i,.nu-stack')
    if(!nums.length&&!bars.length)return
    // A pick may interrupt the entrance before other bars have finished.
    // Finish them first, then animate only the selected measurement.
    if(day && !reduce.matches){
      const label=box.querySelector('.v3date')
      label?.getAnimations?.().forEach(a=>{if(a.id==='day-label')a.cancel()})
      label?.animate?.([{opacity:.42,translate:'0 3px'},{opacity:1,translate:'0 0'}],{id:'day-label',duration:220,easing:'ease-out'})
    }
    const key=[box.dataset.trend,box.getAttribute('onclick'),box.querySelector('.ctitle,.kh')?.textContent,box.classList[0],...nums.map(n=>n.raw)].join('|')
    const start=replay?performance.now():(starts.get(key)??performance.now())
    starts.set(key,start)
    if(starts.size>160)starts.delete(starts.keys().next().value)
    const hero=box.matches('.hero-top')
    const duration=day?540:hero?1350:1050
    const length=Number(circle?.getAttribute('stroke-dasharray'))
    const end=Number(circle?.getAttribute('stroke-dashoffset'))
    let id
    function finish(){
      cancelAnimationFrame(id)
      frame(true)
    }
    function frame(stop=false){
      if(!box.isConnected)stop=true
      const p=stop||reduce.matches?1:Math.min(1,(performance.now()-start)/duration)
      const t=hero ? 1-(1-p)**3*(1+1.6*p) : 1-(1-p)**2.4
      for(const n of nums)n.update(t)
      if(circle&&length){
        if(hero && length>end)box.style.setProperty('--tip-angle', (360*(1-end/length)*t)+'deg')
        circle.style.transition='none'
        circle.style.strokeDashoffset=String(length+(end-length)*t)
      }
      box.style.setProperty('--reading',String(t))
      if(p<1)id=requestAnimationFrame(()=>frame())
      else {
        active.delete(box)
        delete box.dataset.reading
        box.style.removeProperty('--reading')
        if(hero)box.style.removeProperty('--tip-angle')
        if(circle){circle.style.removeProperty('stroke-dashoffset');circle.style.removeProperty('transition')}
      }
    }
    if(!reduce.matches && performance.now()-start<duration){
      active.set(box,finish)
      box.dataset.reading=day?'day':'in'
      frame()
    }
  }
  function reveal(box,replay){
    delete box.dataset.reading
    if(!box.querySelector('.v3plot'))play(box,replay||box.matches('.v3plot,'+metrics))
  }
  document.addEventListener('orvia:chart-pick',e=>{
    if(e.target.matches('.v3plot'))play(e.target,true,true)
  })
  document.addEventListener('orvia:chart-draw',e=>{
    if(visible.has(e.target))play(e.target,true)
    else register(e.target)
  })
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)for(const box of visible)reveal(box,true)
  })
  reduce.addEventListener?.('change',()=>{
    for(const box of visible){
      if(reduce.matches)active.get(box)?.()
      else reveal(box,true)
    }
  })
  const io=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const box=entry.target
      if(!box.isConnected)continue
      if(!entry.isIntersecting){
        if(visible.delete(box)){
          active.get(box)?.()
          if(!reduce.matches)box.dataset.reading='wait'
        }
        continue
      }
      visible.add(box)
      reveal(box,visited.has(box))
      visited.add(box)
    }
  },{rootMargin:'0px 0px -86px 0px'})
  function register(el){
    if(known.has(el)||el.querySelector('.sk'))return
    known.add(el)
    if(!reduce.matches)el.dataset.reading='wait'
    io.observe(el)
  }
  function visit(node,fn){
    if(node.nodeType!==1)return
    if(node.matches(groups))fn(node)
    node.querySelectorAll(groups).forEach(fn)
  }
  function forget(box){
    if(!known.has(box))return
    active.get(box)?.()
    io.unobserve(box)
    visible.delete(box)
    known.delete(box)
  }
  const observer=new MutationObserver(records=>{
    for(const change of records){
      for(const node of change.removedNodes)if(!node.isConnected)visit(node,forget)
      for(const node of change.addedNodes)if(node.isConnected)visit(node,register)
      const el=change.target
      if(el.matches(metrics)&&visible.has(el))play(el,true)
      if(el.classList.contains('v3plot')&&!known.has(el))register(el)
    }
  })
  observer.observe(document.body,{childList:true,subtree:true})
  visit(document.body,register)
})()
