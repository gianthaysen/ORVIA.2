// ORVIA Gipfelweg · Saisonplan als Route an der Bergwand (Planseite, Hintergrund „Gipfel“).
// Reine Darstellung: Wochen und Phasen kommen aus gmSeasonNow(), das Ziel aus mainGoalOf().
;(() => {
  const root=document.documentElement,tab=document.getElementById('tab-plan')
  if(!tab||!window.ORVIA?.summit)return
  const T=(k,v)=>window._uiT?window._uiT(k,v):k
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  // Von Gian eingezeichnete Linie, gemessen auf der Startseite (1179 px breit, Bildlage .005), vom Waldrand zum Gipfel
  const LINE=[[463,992],[456,955],[454,920],[448,872],[445,830],[446,792],[452,766],[470,747],[495,736],[530,730],[590,730],[620,737],[643,745],[660,744],[670,726],[677,680],[683,632],[685,585],[682,562],[671,552],[657,545],[655,533],[668,515],[696,490],[720,468],[731,451],[733,432],[737,414],[731,396],[729,381],[735,371]]
  // Bildlage und Kamera kommen aus einer Quelle: ORVIA.summit.view. Hier stehen nur die gezeichneten Punkte.
  // Der Screenshot zeigte das Panorama ab Spalte .005 (Bildbreiten), daher die Umrechnung in Panoramakoordinaten.
  const VIEW=ORVIA.summit.view,SHOT={width:1179,left:.1438}
  const HEIGHT=1690                                        // Bildbreite = 1000 Einheiten
  function route(){
    // Letzter Punkt ist der aus der Geometrie berechnete Gipfel, nicht der Endpunkt der Handzeichnung
    const pan=LINE.slice(0,-1).map(([x,y])=>[SHOT.left+x/SHOT.width,y/SHOT.width]);pan.push(VIEW.apex)
    const P=pan.map(p=>VIEW.place(p).map(v=>v*1000))
    // Kurve und Punkte entlang der Kurve in einem Durchgang: getPointAtLength() kostete rund 60 ms
    let d='M'+P[0].map(n=>n.toFixed(1));const pts=[[...P[0],0]]
    P.slice(1).forEach((p,i)=>{
      const a=P[Math.max(0,i-1)],b=P[i],e=P[Math.min(P.length-1,i+2)],k=.17
      const c=[b[0]+(p[0]-a[0])*k,b[1]+(p[1]-a[1])*k],f=[p[0]-(e[0]-b[0])*k,p[1]-(e[1]-b[1])*k]
      d+=`C${[...c,...f,...p].map(n=>n.toFixed(1))}`
      for(let j=1;j<=12;j++){
        const t=j/12,u=1-t,q=[0,1].map(m=>u*u*u*b[m]+3*u*u*t*c[m]+3*u*t*t*f[m]+t*t*t*p[m]),l=pts.at(-1)
        pts.push([...q,l[2]+Math.hypot(q[0]-l[0],q[1]-l[1])])
      }
    })
    const total=pts.at(-1)[2]
    return {d,at(t){const s=t*total;let i=1;while(i<pts.length-1&&pts[i][2]<s)i++
      const a=pts[i-1],b=pts[i],k=Math.max(0,Math.min(1,(s-a[2])/(b[2]-a[2]||1)));return [a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]}}
  }
  const box=document.createElement('section');box.id='gipfelweg';box.setAttribute('aria-label',T('weg.titel'))
  // Geschwister der Landschaft im body: gleicher Ursprung, gleiche Breite, keine Safe-Area-Verschiebung
  document.body.prepend(box)
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
  const day=iso=>{const t=new Date(String(iso).slice(0,10)+'T12:00');return isNaN(t)?'':t.toLocaleDateString('de-DE',{day:'numeric',month:'long'})}
  const clock=s=>{s=Math.round(s);return Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}

  function model(){
    let sp=null,g=null
    try{sp=typeof gmSeasonNow==='function'?gmSeasonNow():null}catch{}
    try{g=typeof listGoals==='function'?listGoals().find(x=>x.priority===1&&x.status==='active')||null:null}catch{}
    if(!g)return {empty:true}
    const names={half_marathon:'Halbmarathon',marathon:'Marathon'}
    const m={id:g.id,title:g.title&&g.title!==g.category?g.title:names[g.category]||g.title,value:g.metricType==='time'&&g.targetValue>0?clock(g.targetValue):''}
    if(!sp||!g.targetDate||String(sp.targetDate)!==String(g.targetDate).slice(0,10))return {...m,date:g.targetDate?day(g.targetDate):''}
    const ms=x=>Date.parse(x+'T12:00:00Z'),total=Math.max(1,(ms(sp.targetDate)-ms(sp.startDate))/864e5)
    let weeks=0
    return {...m,date:day(sp.targetDate),days:sp.daysToRace,week:sp.weekIndex,weeks:sp.totalWeeks,now:Math.max(0,Math.min(1,1-sp.daysToRace/total)),
      phases:sp.phases.map(p=>{const at=weeks/sp.totalWeeks;weeks+=p.weeks;return {name:p.n,at,on:p.on,done:p.done,weeks:p.weeks}})}
  }
  let last='',path=null,anims=[],seen='',now=0
  function build(){
    const m=model(),W=box.clientWidth;if(!W)return
    const key=JSON.stringify([m,W,VIEW.apex]);if(key===last)return
    last=key;now=m.now??0
    anims.forEach(a=>a.cancel());anims=[]
    const {d,at:along}=route()
    box.innerHTML=`<div class="weg-line"><div class="weg-keep"><svg viewBox="0 0 1000 ${HEIGHT}" aria-hidden="true"><defs>
      <linearGradient id="wegGold" gradientUnits="userSpaceOnUse" x1="0" y1="1620" x2="0" y2="590"><stop offset="0" stop-color="#ffb765"/><stop offset=".55" stop-color="#ffd694"/><stop offset="1" stop-color="#fff3d8"/></linearGradient></defs>
      <g class="weg-rest"><path d="${d}" class="weg-shadow"/><path d="${d}" class="weg-ahead"/></g>
      <path d="${d}" class="weg-halo" pathLength="1"/><path d="${d}" class="weg-done" pathLength="1"/></svg></div></div>`
    box.classList.toggle('leer',!!m.empty)                 // ohne Ziel kein Weg und keine Fahne, nur die Einladung
    path=box.querySelector('.weg-ahead')
    const at=t=>along(t).map(v=>v*W/1000)
    const place=(n,t)=>{const [x,y]=at(t);n.style.left=x+'px';n.style.top=y+'px';n.dataset.at=t;n._p=[x,y];box.append(n);return n}
    const el=(tag,cls,html)=>{const n=document.createElement(tag);n.className=cls;n.innerHTML=html;return n}
    const signs=[]
    if(m.phases){
      const cur=m.phases.find(p=>p.on)
      signs.push(place(el('div','weg-me',`<i></i><span><small>${esc(T('weg.hier'))}</small><b>${esc(T('weg.woche_von',{x:m.week,y:m.weeks}))}</b>${cur?esc(cur.name):''}</span>`),now))
    }
    for(const p of m.phases||[]){
      // Die laufende Etappe steht im Schild „Du bist hier“ und bekommt keine zweite Beschriftung.
      const n=place(el('div','weg-stop'+(p.done?' done':'')+(p.on?' on':''),`<i></i>${p.on?'':`<span><b>${esc(p.name)}</b>${esc(p.done?T('weg.geschafft'):T(p.weeks===1?'weg.woche1':'weg.wochen',{n:p.weeks}))}</span>`}`),p.at)
      if(!p.on)signs.push(n)
    }
    const top=el('button','weg-goal',m.empty
      ?`<span><b>${esc(T('weg.ziel_setzen'))}</b><small>${esc(T('weg.ziel_text'))}</small></span><i></i>`
      :`<span><b>${esc(m.title)}</b><small>${esc([m.value,m.date].filter(Boolean).join(' · ')||T('weg.ohne_datum'))}</small>${m.days!=null?`<em>${esc(T(m.days===1?'weg.tag':'weg.tage',{n:m.days}))}</em>`:''}</span><i></i>`)
    top.type='button';top.onclick=()=>{try{m.empty?openGoalEditor():openGoalDetail(m.id)}catch(e){console.warn('[ORVIA Weg]',e.message)}}
    place(top,1)
    for(const c of ['.weg-done','.weg-halo']){const e=box.querySelector(c);e.style.strokeDasharray=now+' 1';e.style.visibility=now>0?'':'hidden'}
    arrange(at,W,signs,top)
    // Unterkanten und Kartenbeginn einmal lesen, nicht beim Scrollen
    for(const n of box.children)if(n._p){const t=n.querySelector('span');n._b=n._p[1]+Math.max(9,t&&!n.matches('.mute,.weg-goal')?t.offsetTop+t.offsetHeight:0)}
    measure()
    gone=-1;dissolve()
  }
  /* Schilder suchen eine freie Seite: nicht über den Weg, nicht über andere Schilder oder Marken, nicht aus dem
     Bild, nicht über die Navigation. Größen werden EINMAL gelesen, danach wird nur gerechnet (kein Layout je Versuch). */
  function arrange(at,W,signs,top){
    const dots=Array.from({length:140},(_,i)=>at(i/139)),spans=signs.map(n=>n.querySelector('span')),goal=top.querySelector('span')
    const sizes=[goal,...spans].map(s=>[s.offsetWidth,s.offsetHeight]),marks=signs.map(n=>n._p)
    const [ax,ay]=top._p,[gw,gh]=sizes[0],taken=[[ax-17-gw,ay+7-gh,ax-17,ay+7]],floor=W*HEIGHT/1000
    signs.forEach((n,i)=>{
      const [x,y]=n._p,[w,h]=sizes[i+1],me=n.matches('.weg-me'),g=me?20:15
      const spots=[]
      for(const f of [1,1.6,2.3])spots.push([x+g*f,y-h/2],[x-g*f-w,y-h/2],[x+g*.7,y+g*.8*f],[x-g*.7-w,y+g*.8*f],[x+g*.7,y-h-g*.7*f],[x-g*.7-w,y-h-g*.7*f],[x-w/2,y+g*f],[x-w/2,y-h-g*f])
      let best=null
      spots.forEach(([l,t],k)=>{
        const b=[l,t,l+w,t+h];let c=k*.01
        for(const [px,py] of dots)if(px>b[0]-5&&px<b[2]+5&&py>b[1]-4&&py<b[3]+4)c+=10
        for(const [px,py] of marks)if((px!==x||py!==y)&&px>b[0]-9&&px<b[2]+9&&py>b[1]-9&&py<b[3]+9)c+=40
        if(b[0]<10||b[2]>W-10||b[3]>floor-10)c+=100
        for(const q of taken)if(b[0]<q[2]+5&&b[2]>q[0]-5&&b[1]<q[3]+4&&b[3]>q[1]-4)c+=80
        if(!best||c<best.c)best={c,l,t,b}
      })
      const s=spans[i];s.style.left=best.l-x+'px';s.style.top=best.t-y+'px';s.style.textAlign=best.l+w/2<x?'right':''
      if(best.c>=10&&!me)n.classList.add('mute');else taken.push(best.b)
    })
  }
  /* Beim Scrollen löst sich der Plan an Ort und Stelle auf, von unten nach oben und immer kurz bevor die Karten
     ankommen: Die Linie zieht sich zum Gipfel zurück, jedes Schild verblasst, sobald ihr Ende es erreicht.
     Nur transform und opacity, keine Layoutabfrage. Beim Zurückscrollen läuft alles rückwärts. */
  let gone=0,asked=false,card=0
  const soft=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
  function measure(){
    const e=tab.querySelector('#gmPlan .focus5,#gmPlan .v-tabs'),r=e&&e.getBoundingClientRect()
    card=r&&r.height?r.top+scrollY:box.clientWidth*1.69;gone=-1
  }
  function dissolve(){
    asked=false
    const y=Math.max(0,scrollY),W=box.clientWidth,line=box.firstElementChild
    if(!line||!W)return
    const u=W/393,s=Math.min(y,480*u);if(s===gone)return
    if(s>3&&anims.length){anims.forEach(a=>a.finish());anims=[]}
    gone=s
    // Oberkante der ersten Karte: Die Karten sind durchsichtig, darunter darf nichts mehr zu sehen sein
    const lift=s+(W*HEIGHT/1000+110-card)*soft(s/(70*u))
    line.style.transform=`translate3d(0,${-lift}px,0)`;line.firstElementChild.style.transform=`translate3d(0,${lift}px,0)`
    line.style.opacity=1-.7*soft((s/u-20)/250)
    for(const n of box.children)if(n!==line){
      // Ungescrollt immer voll sichtbar, auch wenn ein Schild dicht über der ersten Karte steht (Woche 1)
      const end=Math.max(36*u,card-n._b-6),from=Math.max(0,end-130*u),o=1-soft((s-from)/(end-from));n.style.opacity=o;if(n.matches('.weg-goal'))n.style.pointerEvents=o<.5?'none':''
    }
  }
  addEventListener('scroll',()=>{if(!asked&&box.classList.contains('on')){asked=true;requestAnimationFrame(dissolve)}},{passive:true})
  /* Auftritt nach der Ankunft. Ausführlich nur beim ersten Mal und nach Fortschritt, sonst kurze Blende. */
  function enter(on){
    anims.forEach(a=>a.cancel());anims=[]
    if(!on||!shown()||root.dataset.fahrt){box.classList.remove('on');return}   // unterwegs verborgen, sichern() zeigt ihn bei der Ankunft
    build();if(!path)return
    box.classList.add('on');measure();dissolve()
    if(still.matches)return
    const run=(e,k,o)=>{if(e)anims.push(e.animate(k,{fill:'backwards',easing:'ease-out',...o}))},mark=last
    if(seen===mark)return run(box,[{opacity:0},{opacity:1}],{duration:220})
    seen=mark
    const $=c=>box.querySelector(c),gold=600,rest=now>0?300:0
    if(now>0){
      run($('.weg-done'),[{strokeDasharray:'0 1',opacity:0},{opacity:1,offset:.04},{strokeDasharray:now+' 1',opacity:1}],{duration:gold,easing:'cubic-bezier(.4,0,.2,1)'})
      run($('.weg-halo'),[{opacity:0},{opacity:1}],{duration:320,delay:gold-120})
    }
    run($('.weg-rest'),[{opacity:0},{opacity:1}],{duration:450,delay:rest})
    for(const e of box.querySelectorAll('.weg-stop,.weg-me')){
      const t=+e.dataset.at,wait=t<=now?gold*(now?t/now:0):rest+520*(t-now)/(1-now||1)
      run(e,[{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'none'}],{duration:260,delay:wait})
    }
    run($('.weg-goal'),[{opacity:0},{opacity:1}],{duration:320,delay:580})   // ohne Verschiebung: Der Fahnenfuß steht vom ersten Bild an auf dem Gipfel
  }
  const shown=()=>!tab.classList.contains('hide')&&root.dataset.orbit==='0'&&root.dataset.theme!=='light'
  // Ruhende Planseite aktualisieren, nie während der Fahrt
  // Zwei getrennte Fragen: Hat sich der Inhalt geändert (build)? Ist der vorhandene Weg sichtbar (sichern)?
  const refresh=()=>{if(shown()&&!ORVIA.summit.travelling&&!root.dataset.fahrt){const k=last;build();if(k!==last&&box.classList.contains('on'))seen=last;sichern()}}
  /** Gewünschten Zustand herstellen. Mehrfach aufrufbar: baut nichts doppelt und startet keinen laufenden Auftritt neu. true = war verborgen */
  function sichern(){if(!shown()||ORVIA.summit.travelling||root.dataset.fahrt||document.querySelector('.gd-hero .summit-object'))return false;if(box.classList.contains('on')){if(box.style.opacity)box.style.opacity='';return false}enter(true);return box.classList.contains('on')}
  for(const k of ['orvia:profile-updated','orvia:auth-ready','orvia:hydration-end','orvia:week-plan-loaded','pageshow'])addEventListener(k,()=>setTimeout(refresh,60))
  addEventListener('resize',()=>setTimeout(refresh,60))
  document.fonts?.ready.then(()=>{last='';refresh()})
  new MutationObserver(()=>{if(!shown())box.classList.remove('on');else if(!ORVIA.summit.travelling&&!box.classList.contains('on'))enter(true)}).observe(root,{attributes:true,attributeFilter:['data-theme','data-orbit']})
  window.ORVIA.gipfelweg={prepare:build,enter,sichern,model,refresh:()=>{last='';refresh()}}
})()
