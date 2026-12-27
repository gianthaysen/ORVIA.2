// ORVIA Gipfelweg · Saisonplan als Route an der Bergwand (Planseite, Hintergrund „Gipfel“).
// Reine Darstellung: Wochen und Phasen kommen aus gmSeasonNow(), das Ziel aus mainGoalOf().
;(() => {
  const root=document.documentElement,tab=document.getElementById('tab-plan')
  if(!tab||!window.ORVIA)return
  const T=(k,v)=>window._uiT?window._uiT(k,v):k
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  // Von Gian eingezeichnete Linie, gemessen auf der Startseite (1179 px breit, Bildlage .005), vom Waldrand zum Gipfel
  const LINE=[[463,992],[456,955],[454,920],[448,872],[445,830],[446,792],[452,766],[470,747],[495,736],[530,730],[590,730],[620,737],[643,745],[660,744],[670,726],[677,680],[683,632],[685,585],[682,562],[671,552],[657,545],[655,533],[668,515],[696,490],[720,468],[731,451],[733,432],[737,414],[731,396],[729,381],[735,371]]
  const VIEW={x:.267,zoom:1.9}                              // muss zu FLY in js/summit.js passen
  const P=LINE.map(([x,y])=>[(.005+x/1179-VIEW.x)*VIEW.zoom*1000,y/1179*VIEW.zoom*1000])
  const d='M'+P[0].map(n=>n.toFixed(1))+P.slice(1).map((p,i)=>{
    const a=P[Math.max(0,i-1)],b=P[i],e=P[Math.min(P.length-1,i+2)],k=.17
    return `C${(b[0]+(p[0]-a[0])*k).toFixed(1)},${(b[1]+(p[1]-a[1])*k).toFixed(1)} ${(p[0]-(e[0]-b[0])*k).toFixed(1)},${(p[1]-(e[1]-b[1])*k).toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`}).join('')
  const box=document.createElement('section');box.id='gipfelweg';box.setAttribute('aria-label',T('weg.titel'))
  tab.prepend(box)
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
  let last='',path=null,anims=[]
  function build(){
    const m=model(),key=JSON.stringify(m)+box.clientWidth
    if(key===last)return
    last=key
    const now=m.now??0
    box.innerHTML=`<svg viewBox="0 0 1000 1720" aria-hidden="true"><defs>
      <linearGradient id="wegGold" gradientUnits="userSpaceOnUse" x1="0" y1="1620" x2="0" y2="590"><stop offset="0" stop-color="#ffb765"/><stop offset=".55" stop-color="#ffd694"/><stop offset="1" stop-color="#fff3d8"/></linearGradient>
      <mask id="wegMask" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1720"><path class="weg-reveal" d="${d}" pathLength="1" fill="none" stroke="#fff" stroke-width="40" stroke-dasharray="1 1"/></mask></defs>
      <path d="${d}" class="weg-shadow" mask="url(#wegMask)"/>
      <path d="${d}" class="weg-ahead" mask="url(#wegMask)"/>
      <path d="${d}" class="weg-halo" pathLength="1"/><path d="${d}" class="weg-done" pathLength="1"/>
      <circle class="weg-spark" r="9"/></svg>`
    path=box.querySelector('.weg-ahead');const len=path.getTotalLength(),at=t=>{const q=path.getPointAtLength(t*len);return [q.x/10,q.y/10]}
    const place=(el,t,side)=>{const [x,y]=at(t);el.style.left=x+'%';el.style.top=y+'cqw';el.dataset.at=t;if(side)el.classList.add(side);box.append(el);return el}
    const el=(tag,cls,html)=>{const n=document.createElement(tag);n.className=cls;n.innerHTML=html;return n}
    for(const p of m.phases||[]){
      // Etappenmarke. Die laufende Etappe steht im Schild „Du bist hier“ und bekommt keine zweite Beschriftung.
      const n=el('div','weg-stop'+(p.done?' done':'')+(p.on?' on':''),`<i></i>${p.on?'':`<span><b>${esc(p.name)}</b>${esc(p.done?T('weg.geschafft'):T(p.weeks===1?'weg.woche1':'weg.wochen',{n:p.weeks}))}</span>`}`)
      const [x]=at(p.at);place(n,p.at,x>52?'left':'right')
    }
    if(m.phases){
      const cur=m.phases.find(p=>p.on),[x]=at(now)
      place(el('div','weg-me',`<i></i><span><small>${esc(T('weg.hier'))}</small><b>${esc(T('weg.woche_von',{x:m.week,y:m.weeks}))}</b>${cur?esc(cur.name):''}</span>`),now,x>52?'left':'right')
    }
    const top=el('button','weg-goal',m.empty
      ?`<span><b>${esc(T('weg.ziel_setzen'))}</b><small>${esc(T('weg.ziel_text'))}</small></span><i></i>`
      :`<span><b>${esc(m.title)}</b><small>${esc([m.value,m.date].filter(Boolean).join(' · ')||T('weg.ohne_datum'))}</small>${m.days!=null?`<em>${esc(T(m.days===1?'weg.tag':'weg.tage',{n:m.days}))}</em>`:''}</span><i></i>`)
    top.type='button';top.onclick=()=>{try{m.empty?openGoalEditor():openGoalDetail(m.id)}catch(e){console.warn('[ORVIA Weg]',e.message)}}
    place(top,1)
    arrange(at);rest()
  }
  // Schilder suchen sich eine freie Seite: nicht über den Weg, nicht über andere Schilder, nicht aus dem Bild.
  function arrange(at){
    const W=box.clientWidth;if(!W)return
    const dots=Array.from({length:90},(_,i)=>at(i/89).map(v=>v*W/100)),taken=[],B=box.getBoundingClientRect()
    const rect=e=>{const r=e.getBoundingClientRect();return [r.left-B.left,r.top-B.top,r.right-B.left,r.bottom-B.top]}
    const cost=(r)=>{let c=0
      for(const [x,y] of dots)if(x>r[0]-3&&x<r[2]+3&&y>r[1]-2&&y<r[3]+2)c+=1
      if(r[0]<10||r[2]>W-10)c+=60
      for(const t of taken)if(r[0]<t[2]+4&&r[2]>t[0]-4&&r[1]<t[3]+3&&r[3]>t[1]-3)c+=80
      return c}
    const goal=box.querySelector('.weg-goal span');taken.push(rect(goal))
    for(const e of [box.querySelector('.weg-me'),...box.querySelectorAll('.weg-stop')]){
      const s=e?.querySelector('span');if(!s)continue
      let best=null
      for(const side of ['right','left','low','high','highl']){
        e.classList.remove('right','left','low','high','highl');e.classList.add(side)
        const r=rect(s),c=cost(r);if(!best||c<best.c)best={c,side,r}
      }
      e.classList.remove('right','left','low','high','highl');e.classList.add(best.side)
      if(best.c>=60&&!e.matches('.weg-me'))e.classList.add('mute');else taken.push(best.r)
    }
  }
  function rest(){                                          // Endzustand ohne Bewegung
    anims.forEach(a=>a.cancel());anims=[]
    const now=model().now??0
    for(const c of ['.weg-done','.weg-halo']){const e=box.querySelector(c);e.style.strokeDasharray=now+' 1';e.style.visibility=now>0?'':'hidden'}
  }
  // Auftritt: Die Linie wächst vom Wald bis zu deiner Woche, der Rest folgt bis zum Gipfel.
  function play(delay){
    rest();if(still.matches||!path)return
    const m=model(),now=m.now??0,len=path.getTotalLength(),run=(e,k,o)=>{const a=e.animate(k,{fill:'backwards',...o});anims.push(a);return a}
    const T1=now>0?500+900*now:0,T2=1250
    const time=t=>delay+(t<=now?T1*(now?t/now:0):T1*.7+T2*(t-now)/(1-now||1))
    for(const c of ['.weg-done','.weg-halo'])if(now>0)run(box.querySelector(c),[{strokeDasharray:'0 1',opacity:0},{opacity:1,offset:.03},{strokeDasharray:now+' 1',opacity:1}],{duration:T1,delay,easing:'cubic-bezier(.4,0,.2,1)'})
    run(box.querySelector('.weg-reveal'),[{strokeDashoffset:1},{strokeDashoffset:1-now,offset:T1*.7/(T1*.7+T2)},{strokeDashoffset:0}],{duration:T1*.7+T2,delay})
    const keys=Array.from({length:41},(_,i)=>{const q=path.getPointAtLength(len*i/40);return {transform:`translate(${q.x}px,${q.y}px)`,opacity:i<2||i>38?0:1}})
    run(box.querySelector('.weg-spark'),keys,{duration:T1*.7+T2,delay,easing:'linear'})
    for(const e of box.querySelectorAll('.weg-stop,.weg-me')){
      const s=time(+e.dataset.at)
      run(e.querySelector('i'),[{scale:0},{scale:1.5,offset:.6},{scale:1}],{duration:420,delay:s,easing:'ease-out'})
      const t=e.querySelector('span');if(t)run(t,[{opacity:0,translate:e.classList.contains('left')?'10px 0':'-10px 0'},{opacity:1,translate:'0 0'}],{duration:460,delay:s+90,easing:'ease-out'})
    }
    const end=time(1),g=box.querySelector('.weg-goal')
    run(g.querySelector('i'),[{scale:0,opacity:0},{scale:1.7,opacity:1,offset:.5},{scale:1,opacity:1}],{duration:700,delay:end-120,easing:'cubic-bezier(.2,.8,.3,1)'})
    run(g.querySelector('span'),[{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:600,delay:end-60,easing:'ease-out'})
  }
  const shown=()=>!tab.classList.contains('hide')&&root.dataset.orbit==='0'&&root.dataset.theme!=='light'
  const refresh=()=>{if(shown())build()}
  addEventListener('orvia:summit-flight',e=>{if(e.detail.plan){build();play(Math.max(60,e.detail.ms*.62));tab.classList.remove('arrive');void tab.offsetWidth;tab.style.setProperty('--arrive',Math.round(e.detail.ms*.52)+'ms');tab.classList.add('arrive')}})
  for(const k of ['orvia:profile-updated','orvia:auth-ready','orvia:hydration-end','orvia:tab-changed','pageshow'])addEventListener(k,()=>setTimeout(refresh,60))
  addEventListener('resize',()=>{if(shown())build()})
  document.fonts?.ready.then(()=>{last='';refresh()})
  new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-theme','data-orbit']})
  window.ORVIA.gipfelweg={refresh:()=>{last='';refresh()},model}
})()
