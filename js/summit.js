// ORVIA Summit · Steuerung: Tageszeit, Jahreszeit, Kamera, Qualitätsstufen, Energie.
// Der Renderer liegt in js/summit-scene.js und wird erst geladen, wenn die App ruht.
;(() => {
  const root=document.documentElement, today=document.getElementById('tab-heute')
  if(!today)return
  const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t)
  const css=(k,v)=>layer.style.setProperty(k,v)
  const layer=document.createElement('div');let canvas=document.createElement('canvas')
  layer.className='summit-object';layer.setAttribute('aria-hidden','true')
  layer.append(canvas);today.before(layer)
  const still=matchMedia('(prefers-reduced-motion: reduce)')

  /* Sonne, Mond, Sterne und Jahreszeit rechnet js/summit-sky.js */
  let fixed=null                                            // Vorschauzeit, nur über ORVIA.summit.preview
  const world=()=>window.ORVIA.summitSky.world(fixed||new Date())
  // Himmel als Platzhalter und Kontraststeuerung der weißen Schrift: ohne WebGL-Zugriff berechnet
  function tint(){
    const e=env.elevation,k=[[-18,8,14,34,18,32,62],[-4,38,54,100,122,104,140],[4,62,92,150,186,158,160],[14,52,98,166,150,180,206],[40,38,88,160,150,188,222]]
    let i=0;while(i<k.length-2&&k[i+1][0]<e)i++
    const a=k[i],b=k[i+1],t=clamp((e-a[0])/(b[0]-a[0]),0,1),c=j=>Math.round(mix(a[j],b[j],t))
    css('--sky-top',`rgb(${c(1)} ${c(2)} ${c(3)})`);css('--sky-low',`rgb(${c(4)} ${c(5)} ${c(6)})`)
    css('--scrim',mix(.35,1,ease(clamp((e+9)/20,0,1))).toFixed(3))
    // Absolute Adresse: url() in einer Variable löst sonst relativ zur vista.css auf
    css('--poster',`url("${new URL(`assets/summit/${env.season.winter>.5?'winter':'sommer'}-${env.period}.webp`,document.baseURI)}")`)
  }
  let env=world(),envAt=performance.now()

  /* ----------------------------------------------------------------- Kamera */
  const INTRO=4600
  let intro=still.matches?1:0,scroll=0,time=(Date.now()/1000)%5400
  let flight=null                                           // {from,to,t,ms}
  const lerp3=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
  function home(i,s){
    const g=1-i,drift=still.matches?0:Math.sin(time*.045)*.012
    const eye=[-.24*g+.74*s+drift,.56+.15*g+.13*s,-.85*g+.25*s],lens=3.75-.18*g+.12*s,aim=scene?scene.summit:[.42,2.75,9.68]
    return {eye,lens,horizon:.012*g+.085*s,yaw:Math.atan2(aim[0]-eye[0],aim[2]-eye[2])-Math.atan((mix(.575,.53,s)*2-1)/lens)}
  }
  // Keep the summit above and to the right of the fixed target time.
  function goalCamera(){
    const eye=[-1.6,1.42,2.4],lens=4.95
    const [x,y,z]=scene.summit,dx=x-eye[0],dz=z-eye[2]
    const yaw=Math.atan2(dx,dz)-Math.atan(.48/lens)
    const depth=dx*Math.sin(yaw)+dz*Math.cos(yaw)
    return {eye,lens,yaw,horizon:.84-(y-eye[1])*lens/(1.42*depth)}
  }
  function camera(){
    if(detail)return goalCamera()
    const c=home(1-Math.pow(1-intro,3),scroll);if(!flight)return c
    const k=ease(flight.t)*flight.weight,f=flight.to
    return {eye:lerp3(c.eye,f.eye,k),lens:mix(c.lens,f.lens,k),horizon:mix(c.horizon,f.horizon,k),yaw:mix(c.yaw,f.yaw,k)}
  }

  /* --------------------------------------------------------------- Qualität */
  // Re-evaluate each session. Never carry a throttled thermal state into tomorrow.
  const nativeScale=Math.min(3,Math.max(1,devicePixelRatio||1))
  const STEPS=[nativeScale,2.5,2,1.65,1.35,1].filter((v,i,a)=>!i||v<nativeScale)
  let step=0,beat=1000/120,slow=0,fast=0,stalls=0,continuous=false
  let sampleMs=0,sampleFrames=0,reading=null,settled=false
  function measure(dt){
    sampleMs+=dt;sampleFrames++
    if(sampleMs>=750){
      reading={targetHz:Math.round(1000/beat),source:'requestAnimationFrame',fps:Math.round(sampleFrames*1000/sampleMs),width:canvas.width,height:canvas.height}
      sampleMs=sampleFrames=0
    }
  }
  // Grundtakt vor dem ersten Rendern messen: im Stromsparmodus liefert iOS 30 statt 60 Bilder
  async function pulse(){let l=0;const d=[];await new Promise(ok=>{const f=t=>{if(l)d.push(t-l);l=t;d.length<9?requestAnimationFrame(f):ok()};requestAnimationFrame(f)});d.sort((a,b)=>a-b);beat=clamp(d[2],1000/120,40);if(beat<10)step=STEPS.findIndex(x=>x<=2)}
  function judge(dt){
    // Only consecutive active frames count. Never persist a stall caused by startup.
    stalls=dt>=240?stalls+1:0
    if(stalls>=7){
      // A slow GPU can still paint one sharp view. Reserve the poster for actual errors.
      freeze=true;dirty=true;intro=1;flight=null;scroll=goal();return
    }
    if(stalls===3){step=STEPS.length-1;scene.treeShare(.45);return}
    if(dt>=240)return
    if(dt<beat&&dt>=7)beat=Math.max(1000/120,beat*.85+dt*.15)
    if(dt>beat*1.38){slow++;fast=0}
    else{fast+=dt;slow=Math.max(0,slow-.42)}
    if(slow>=(beat<10?4:8)){
      slow=fast=0
      if(step<STEPS.length-1)step++
      else scene.treeShare(.55)
    }else if(fast>3600&&step>0){
      fast=slow=0;step--;scene.treeShare(1)
    }
  }
  let cssWidth=0
  function size(high=false){
    if(!cssWidth)cssWidth=layer.clientWidth
    if(!cssWidth)return false
    const scale=high?Math.max(2,nativeScale*1.18):STEPS[step]
    const px=Math.min(1680,Math.round(cssWidth*scale))
    if(canvas.width!==px){
      canvas.width=px;canvas.height=Math.round(px*1.42)
      sampleMs=sampleFrames=0
      return true
    }
    return false
  }

  /* ----------------------------------------------------------------- Ablauf */
  const REST=26e3,FADE=6e3                  // Ruhe nach 26 s ohne Eingabe, dann ausblenden
  let scene=null,loading=false,failed=false,queued=false,last=0,drawn=0,touched=performance.now(),veil=-1,dirty=true,timer=0,route=null
  let detail=null,onStage=false,freeze=false
  const active=()=>!document.hidden&&root.dataset.orbit==='0'&&root.dataset.theme!=='light'&&(!!detail||!today.classList.contains('hide'))&&!root.classList.contains('orvia-gated')
  function goal(){return still.matches?0:clamp(scrollY/Math.max(1,innerHeight*.72),0,1)}
  function frame(t){
    queued=false;if(!active()){last=drawn=0;continuous=false;stalls=0;return}
    const reading=detail?0:clamp((scrollY-55)/120,0,1);if(reading!==veil){css('--reading-veil',String(.46*reading));veil=reading}
    if(failed){if(t-envAt>45e3){env=world();envAt=t;tint()}clearTimeout(timer);timer=setTimeout(schedule,60000);return}
    if(!scene){boot();return}
    const gap=last?t-last:16,dt=Math.min(gap,60);last=t
    if(t-envAt>45e3||t<envAt){env=world();envAt=t;tint();dirty=true}
    if(detail||freeze){
      // A single fully resolved pass, using the same mesh, light and GPU context.
      if(size(true))dirty=true
      if(dirty){
        scene.treeShare(1)
        try{scene.render({...env,time,camera:detail?goalCamera():camera(),route:detail?null:route,meteor:null})}
        catch(e){fail(e);return}
        layer.classList.add('rendered')
        dirty=false
      }
      clearTimeout(timer);timer=setTimeout(schedule,60000)
      return
    }
    const g=goal();let busy=false
    if(intro<1){intro=still.matches?1:Math.min(1,intro+dt/INTRO);busy=true}
    if(g!==scroll){                                         // zeitbasierte Dämpfung, unabhängig von der Bildrate
      const s=still.matches?g:scroll+(g-scroll)*(1-Math.exp(-dt/120));scroll=Math.abs(g-s)<.0006?g:s;busy=true}
    if(flight){const d=dt/flight.ms;if(flight.dir>0){flight.t=Math.min(1,flight.t+d);if(flight.t<1)busy=true}else{flight.t=Math.max(0,flight.t-d);busy=true;if(!flight.t)flight=null}}
    // Umgebung läuft weiter, bis der Berg verdeckt ist oder niemand mehr zusieht
    const idle=t-touched,rate=still.matches||scroll>.92?0:1-ease(clamp((idle-REST)/FADE,0,1))
    // Full browser cadence in motion, supersample the last frame once at rest.
    const moving=busy||(rate>0&&(step===0||idle<1800))
    const sharp=!busy&&scroll<=.92&&(!moving||idle>1800)
    if(settled!==sharp){settled=sharp;dirty=true;if(sharp)scene.treeShare(1)}
    if(size(sharp)){dirty=true;continuous=false}
    if(moving||dirty){
      time+=(drawn?Math.min(t-drawn,180):16)/1000*rate
      const c=camera(),w=1-intro,open=1-ease(intro)
      try{scene.render(Object.assign({},env,{time,camera:c,haze:env.haze+.05*open,mist:env.mist+.22*open,route,meteor:ORVIA.summitSky.meteor(time)}))}catch(e){fail(e);return}
      if(!layer.classList.contains('rendered'))layer.classList.add('rendered')
      if(moving&&continuous&&drawn){
        measure(t-drawn)
        judge(t-drawn)
      }else{stalls=0;sampleMs=sampleFrames=0}
      continuous=moving
      if(freeze){schedule();return}
      if(failed)return
      drawn=t;dirty=false
    }
    clearTimeout(timer)
    if(moving)schedule()
    else{last=0;drawn=0;timer=setTimeout(schedule,60e3)}    // Schlaf: nur noch der Sonnenstand, einmal pro Minute
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(frame)}}
  function wake(){touched=performance.now();if(scene||failed)schedule()}
  function fail(e){failed=true;scene=null;clearTimeout(timer);timer=setTimeout(schedule,60000);loading=false;layer.classList.remove('rendered');layer.classList.add('poster');if(e)console.warn('[ORVIA Summit] Standbild:',e.message||e)}
  let landscape='./assets/summit/'
  async function boot(){
    if(loading||failed)return;loading=true;tint()
    const current=canvas
    try{
      await new Promise(r=>document.readyState==='complete'?r():addEventListener('load',r,{once:true}))
      // Start, Garmin-Abgleich und erste Eingaben gehen vor
      await new Promise(r=>window.requestIdleCallback?requestIdleCallback(r,{timeout:1800}):setTimeout(r,350))
      if(current!==canvas||failed)return
      if(!active()){loading=false;return}
      if(!window.ORVIA?.summitScene)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='js/summit-scene.js';s.onload=ok;s.onerror=()=>no(new Error('summit-scene.js'));document.head.append(s)})
      if(current!==canvas||failed)return
      size()
      const built=await ORVIA.summitScene.create(canvas,{base:landscape,detail:1,trees:1})
      if(!still.matches)await pulse()
      if(current!==canvas||failed)return
      scene=built;loading=false;last=drawn=0;dirty=true;touched=performance.now();env=world();envAt=touched;scroll=goal();schedule()
    }catch(e){if(current===canvas)fail(e)}
  }
  function reset(){                                        // neuer Kontext nach Verlust oder Landschaftswechsel
    const c=document.createElement('canvas');canvas.replaceWith(c);canvas=c;watchCanvas();scene=null;reading=null;freeze=false;stalls=0;continuous=false;loading=failed=false;layer.classList.remove('rendered','poster');schedule()
  }
  function watchCanvas(){const c=canvas;c.addEventListener('webglcontextlost',e=>{if(c!==canvas)return;e.preventDefault();scene=null;fail('Kontext verloren')})
    c.addEventListener('webglcontextrestored',()=>{if(c===canvas)reset()})}
  watchCanvas();tint()
  addEventListener('scroll',()=>{touched=performance.now();schedule()},{passive:true})
  for(const k of ['pointerdown','keydown','pageshow'])addEventListener(k,wake,{passive:true})
  addEventListener('resize',()=>{cssWidth=0;dirty=true;schedule()})
  document.addEventListener('visibilitychange',()=>{continuous=false;stalls=0;if(!document.hidden){envAt=-1e9;last=drawn=0;wake();schedule()}})
  still.addEventListener?.('change',()=>{dirty=true;schedule()})
  // A tab can be hidden and shown before another animation frame runs.
  // Never feed the inactive interval or a stale low-resolution buffer to judge().
  function enterStage(){
    last=drawn=slow=fast=stalls=sampleMs=sampleFrames=cssWidth=0
    reading=null;continuous=false;step=0;settled=false;freeze=false
    scene?.treeShare(1)
    if(!detail){scroll=goal();if(scene)intro=1}
    dirty=true;envAt=-1e9
    touched=performance.now()-2000
    schedule()
  }
  function look(){
    const visible=active()
    if(visible&&!onStage)enterStage()
    if(visible){dirty=true;schedule()}
    else{clearTimeout(timer);continuous=false;last=drawn=0}
    onStage=visible
  }
  function syncStage(){
    const panel=root.dataset.orbit==='0'&&root.dataset.theme!=='light'
      ?document.getElementById('_goalDetail__t')?.closest('.orvia-sheet')?.querySelector('.gd2 .gd-hero')||null:null
    if(detail!==panel){
      detail=panel
      if(detail)detail.prepend(layer)
      else today.before(layer)
      onStage=false
    }
    look()
  }
  // Sheets are appended and removed directly on body by openSheet/_closeM.
  new MutationObserver(changes=>{
    if(changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.classList?.contains('orvia-sheet-backdrop'))))syncStage()
  }).observe(document.body,{childList:true})
  new MutationObserver(syncStage).observe(root,{attributes:true,attributeFilter:['data-theme','data-orbit']})
  const watch=new MutationObserver(look)
  watch.observe(root,{attributes:true,attributeFilter:['class']})
  watch.observe(today,{attributes:true,attributeFilter:['class']})
  if(window.ResizeObserver)new ResizeObserver(()=>{cssWidth=0;dirty=true;schedule()}).observe(layer)
  syncStage()

  /* --------------------------------------------- Schnittstelle für später --
     Trainingsfortschritt als Aufstieg. Vorbereitet, auf der Startseite nicht aktiv.
     Alle Strecken laufen von 0 (Seeufer) bis 1 (Gipfel). */
  const api={
    /** Wanderweg zeigen: setRoute({progress:.42}) · Ausblenden: setRoute(null) */
    setRoute(r){route=r?{progress:clamp(+r.progress||0,0,1),alpha:r.alpha??1}:null;dirty=true;wake()},
    /** Bildschirmposition eines Wegpunkts in CSS-Pixeln, für Meilensteine und die eigene Position */
    locate(t){if(!scene)return null;const p=scene.project(scene.along(t),camera()),b=canvas.getBoundingClientRect();return {x:b.left+p.x*b.width,y:b.top+p.y*b.height,depth:p.depth}},
    /** Kameraflug zu einer Etappe: flyTo(.6) · zurück: flyHome() */
    flyTo(t,ms=3200){if(!scene||still.matches)return;const p=scene.along(t),back=mix(2.6,3.6,t),eye=[p[0]-.55,0,p[2]-back];eye[1]=Math.max(p[1]*.72+.25,scene.ground(eye[0],eye[2])+.25)
      const lens=3.4;flight={to:{eye,lens,yaw:Math.atan2(p[0]-eye[0],p[2]-eye[2]),horizon:.42-(p[1]-eye[1])/(p[2]-eye[2])*lens/1.42},t:0,ms,dir:1,weight:1};wake()},
    flyHome(ms=2600){if(flight){flight.dir=-1;flight.ms=ms;wake()}},
    /** Zielerreichung: Flug zum Gipfel mit vollendeter Route */
    celebrate(){api.setRoute({progress:1});api.flyTo(1,4200);setTimeout(()=>{api.flyHome(3600);setTimeout(()=>api.setRoute(null),3600)},7200)},
    /** Andere Landschaft je Trainingsziel: Ordner mit terrain.bin, trees.webp, route.json (tools/summit) */
    setLandscape(base){if(base!==landscape){landscape=base;reset()}},
    /** Tages- und Jahreszeit prüfen: preview('2026-10-20T07:10') · zurück: preview() */
    preview(d){fixed=d?new Date(d):null;env=world();envAt=performance.now();tint();dirty=true;wake();return env},
    /** Reale Rechenzeit je Bild inklusive Fertigstellung auf dem Grafikchip */
    async benchmark(n){if(!scene)return null;const r=await scene.benchmark({...env,time,camera:camera(),route:null},n);dirty=true;wake();return r},
    get state(){return {reading,renderWidth:canvas.width,renderHeight:canvas.height,ready:!!scene,failed,freeze,step,intro,scroll,env,stats:scene&&scene.stats}}
  }
  window.ORVIA=window.ORVIA||{};window.ORVIA.summit=api
})()
