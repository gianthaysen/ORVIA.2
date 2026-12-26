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

  /* ------------------------------------------------ Sonne, Mond, Jahreszeit */
  const DAY=864e5
  let fixed=null                                            // Vorschauzeit, nur über ORVIA.summit.preview
  const now=()=>fixed||new Date()
  function yearDay(d){return (Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(d.getFullYear(),0,1))/DAY}
  function zone(d){
    const y=d.getFullYear(),jan=-new Date(y,0,1).getTimezoneOffset(),jul=-new Date(y,6,1).getTimezoneOffset()
    return {dst:(-d.getTimezoneOffset()-Math.min(jan,jul))/60,south:jan>jul}
  }
  // Standort wird bewusst nicht abgefragt: Alpenbreite 47°, Sonnenhöchststand 12:20 Zonenzeit.
  function sky(d){
    const z=zone(d),n=yearDay(d)+(z.south?182.6:0),dec=-23.44*Math.cos((n+10)/365.25*2*Math.PI)*Math.PI/180,lat=47*Math.PI/180
    const hour=d.getHours()+d.getMinutes()/60+d.getSeconds()/3600-z.dst-12.33,H=hour*15*Math.PI/180
    const elevation=Math.asin(Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*Math.cos(dec)*Math.cos(H))*180/Math.PI
    const set=Math.acos(clamp(-Math.tan(lat)*Math.tan(dec),-1,1))*12/Math.PI
    // Blickrichtung so gewählt, dass die Sonne fast immer seitlich steht und das Relief zeichnet
    const t=hour/set,azimuth=t<-.25?mix(180,114,Math.pow(clamp((-t-.25)/.75,0,1),.55)):mix(180,250,Math.pow(clamp((t+.25)/1.25,0,1),.5))
    return {elevation,azimuth,t,n:n%365.25}
  }
  //      Tag Schneegrenze Frische Herbst Winter Schmelze
  const YEAR=[[-22,-.32,0,0,.96,0],[15,-.45,0,0,1,0],[68,-.05,.1,0,.62,.4],[108,.55,1,0,0,1],[150,.84,.65,0,0,.8],[200,1.02,.25,0,0,.5],
    [255,.98,0,.25,0,.35],[290,.76,0,1,0,.3],[322,.25,0,.4,.3,.1],[343,-.32,0,0,.96,0],[380,-.45,0,0,1,0]]
  function season(n){
    let i=0;while(i<YEAR.length-2&&YEAR[i+1][0]<n)i++
    const a=YEAR[i],b=YEAR[i+1],t=ease(clamp((n-a[0])/(b[0]-a[0]),0,1)),v=k=>mix(a[k],b[k],t)
    return {snowline:v(1),fresh:v(2),autumn:v(3),winter:v(4),melt:v(5)}
  }
  function world(){
    const d=now(),s=sky(d),y=season(s.n),phase=((d-Date.UTC(2000,0,6,18,14))/DAY/29.530588)%1
    const morning=Math.exp(-(((s.t+.95)/.45)**2)),evening=Math.exp(-(((s.t-1)/.35)**2))
    const roll=(Math.sin(Math.floor(d/DAY)*12.9898)*43758.5453)%1,flakes=Math.abs(roll)<.5?.35+.5*Math.abs(roll):0
    return {month:d.getMonth()+(d.getDate()-1)/31,hour:d.getHours()+d.getMinutes()/60,elevation:s.elevation,azimuth:s.azimuth,season:y,mist:.025+(.15+.12*y.autumn)*morning+(.045+.05*y.autumn)*evening,haze:.013,
      moon:[-.150,.196,.969,phase],moonLight:.5-.5*Math.cos(phase*2*Math.PI),snowfall:flakes*clamp((y.winter-.6)*2.5,0,1),
      period:s.elevation<-6?'nacht':s.elevation<9?(s.t<0?'morgen':'abend'):'tag'}
  }
  // Himmel als Platzhalter und Kontraststeuerung der weißen Schrift: ohne WebGL-Zugriff berechnet
  let stageId=0, saved='', placeholder=null
  const previewKey=e=>Math.floor(e.month)+'-'+e.period
  try{
    const cache=JSON.parse(localStorage.getItem('orvia.landscape.515'))
    if(cache&&/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(cache.url))placeholder=cache
  }catch{}
  function remember(key){
    if(fixed||saved===key||landscape!=='./assets/summit/')return
    saved=key
    try{
      const thumb=document.createElement('canvas')
      thumb.width=540;thumb.height=767
      thumb.getContext('2d').drawImage(canvas,0,0,540,767)
      thumb.toBlob(blob=>{
        if(!blob||blob.size>140000||saved!==key)return
        const reader=new FileReader()
        reader.onload=()=>{
          if(saved!==key)return
          placeholder={key,url:reader.result}
          try{localStorage.setItem('orvia.landscape.515',JSON.stringify(placeholder))}catch{}
        }
        reader.readAsDataURL(blob)
      },'image/jpeg',.84)
    }catch{}
  }
  function tint(){
    const e=env.elevation,k=[[-18,8,14,34,18,32,62],[-4,38,54,100,122,104,140],[4,62,92,150,186,158,160],[14,52,98,166,150,180,206],[40,38,88,160,150,188,222]]
    let i=0;while(i<k.length-2&&k[i+1][0]<e)i++
    const a=k[i],b=k[i+1],t=clamp((e-a[0])/(b[0]-a[0]),0,1),c=j=>Math.round(mix(a[j],b[j],t))
    css('--sky-top',`rgb(${c(1)} ${c(2)} ${c(3)})`);css('--sky-low',`rgb(${c(4)} ${c(5)} ${c(6)})`)
    css('--scrim',mix(.35,1,ease(clamp((e+9)/20,0,1))).toFixed(3))
    // Absolute Adresse: url() in einer Variable löst sonst relativ zur vista.css auf
    if(!fixed&&placeholder?.key===previewKey(env))return css('--poster','url("'+placeholder.url+'")')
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
    if(scene?.asyncPaint)return {...c,focus:flight.focus,amount:k}
    return {eye:lerp3(c.eye,f.eye,k),lens:mix(c.lens,f.lens,k),horizon:mix(c.horizon,f.horizon,k),yaw:mix(c.yaw,f.yaw,k)}
  }

  /* --------------------------------------------------------------- Qualität */
  // Re-evaluate each session. Never carry a throttled thermal state into tomorrow.
  const nativeScale=Math.min(3,Math.max(1,devicePixelRatio||1))
  const STEPS=[nativeScale,2.5,2,1.65,1.35,1].filter((v,i,a)=>!i||v<nativeScale)
  let step=0,beat=16.7,slow=0,fast=0,stalls=0,continuous=false
  let sampleMs=0,sampleFrames=0,reading=null,settled=false
  function measure(dt){
    sampleMs+=dt;sampleFrames++
    if(sampleMs>=750){
      reading={fps:Math.round(sampleFrames*1000/sampleMs),width:canvas.width,height:canvas.height}
      sampleMs=sampleFrames=0
    }
  }
  // Grundtakt vor dem ersten Rendern messen: im Stromsparmodus liefert iOS 30 statt 60 Bilder
  async function pulse(){let l=0;const d=[];await new Promise(ok=>{const f=t=>{if(l)d.push(t-l);l=t;d.length<9?requestAnimationFrame(f):ok()};requestAnimationFrame(f)});d.sort((a,b)=>a-b);beat=clamp(d[3],6,40)}
  function judge(dt){
    // Only consecutive active frames count. Never persist a stall caused by startup.
    stalls=dt>=240?stalls+1:0
    if(stalls>=7){
      // A slow GPU can still paint one sharp view. Reserve the poster for actual errors.
      freeze=true;dirty=true;intro=1;flight=null;scroll=goal();return
    }
    if(stalls===3){step=STEPS.length-1;scene.treeShare(.45);return}
    if(dt>=240)return
    if(dt<beat&&dt>=7)beat=beat*.85+dt*.15
    if(dt>Math.max(beat*1.52,12)){slow++;fast=0}
    else{fast+=dt;slow=Math.max(0,slow-.42)}
    if(slow>=10){
      slow=fast=0
      if(step<STEPS.length-1)step++
      else scene.treeShare(.55)
    }else if(fast>2400&&step>0){
      fast=slow=0;step--;scene.treeShare(1)
    }
  }
  let cssWidth=0
  function size(high=false){
    if(!cssWidth)cssWidth=layer.clientWidth
    if(!cssWidth)return false
    const scale=high?Math.max(2,nativeScale*1.18):STEPS[step]
    const px=Math.min(1680,Math.round(cssWidth*scale))
    if(scene?.targetSize)return scene.targetSize(px)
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
        try{scene.render({...env,time,camera:detail?goalCamera():camera(),route:detail?null:route})}
        catch(e){fail(e);return}
        if(!scene.asyncPaint)layer.classList.add('rendered')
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
    if(size(sharp))dirty=true
    if(moving||dirty){
      time+=(drawn?Math.min(t-drawn,120):16)/1000*rate
      const c=camera(),w=1-intro,open=1-ease(intro)
      try{scene.render(Object.assign({},env,{time,camera:c,haze:env.haze+.05*open,mist:env.mist+.22*open,route}))}catch(e){fail(e);return}
      if(!scene.asyncPaint&&!layer.classList.contains('rendered'))layer.classList.add('rendered')
      if(moving&&continuous&&drawn&&!scene.asyncPaint){
        measure(t-drawn)
        judge(t-drawn)
      }else if(!scene.asyncPaint||!moving){stalls=0;sampleMs=sampleFrames=0}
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
  function fail(e){scene?.dispose?.();failed=true;scene=null;clearTimeout(timer);timer=setTimeout(schedule,60000);loading=false;layer.classList.remove('rendered');layer.classList.add('poster');if(e)console.warn('[ORVIA Summit] Standbild:',e.message||e)}
  let landscape='./assets/summit/'
  // Keep the UI responsive while the GPU generates terrain and trees.
  // At most one outstanding render plus the newest requested camera.
  function gipfelpfad(target){
    return new Promise((resolve,reject)=>{
      const worker=new Worker(new URL('js/gipfelpfad.js',document.baseURI))
      let ctx,api,path,busy=false,pending,closed=false,px=target.width,started=0
      let timeout=setTimeout(()=>abort('Zeitüberschreitung'),45000)
      const dispose=()=>{closed=true;clearTimeout(timeout);worker.terminate();pending=null}
      function abort(reason){
        if(closed)return
        dispose()
        const error=new Error(reason)
        if(!api)reject(error)
        else if(target===canvas)fail(error)
      }
      worker.onerror=e=>abort(e.message||'WebGL nicht verfügbar')
      function map(c){
        const close=c.lens>4.5
        const rise=clamp(c.eye[0]/.74,0,1)
        if(c.amount){
          const p=along(c.focus),k=c.amount
          return {level:mix(.335,p[1]-.12,k),pitch:mix(.43,.18,k),yaw:mix(0,-.12,k),zoom:mix(.455,1.08,k),shift:mix(.12,-p[0]*1.48,k)}
        }
        return close?{level:.91,pitch:.16,yaw:-.15,zoom:1.28,shift:.46}:
          {level:.335+.1*rise,pitch:.43,yaw:c.eye[0]*.15,zoom:.455+.13*rise+.1*(c.lens-3.75),shift:.12-.07*rise}
      }
      function project([x,y,z],c){
        const m=map(c),u=x*Math.sin(m.yaw)+z*Math.cos(m.yaw)
        y-=m.level
        const depth=3.7-u*Math.cos(m.pitch)-y*Math.sin(m.pitch),scale=1.85*m.zoom/depth
        return {x:.5+m.shift/2+scale*1.42*(x*Math.cos(m.yaw)-z*Math.sin(m.yaw)),y:.5-scale*(y*Math.cos(m.pitch)-u*Math.sin(m.pitch)),depth}
      }
      function along(t){
        const k=clamp(t,0,1)*(path.length-1),i=Math.floor(k)
        return lerp3(path[i],path[Math.min(i+1,path.length-1)],k-i)
      }
      function send(s){
        if(closed)return
        if(busy){pending={s,id:stageId};return}
        const id=stageId,saveHome=!detail&&!s.route&&!flight&&intro===1&&scroll<.01
        busy=true;started=performance.now()
        const width=px,height=Math.round(px*1.42),panel=detail
        worker.postMessage({...s,camera:map(s.camera),width,height})
        timeout=setTimeout(()=>abort('Bild nicht verfügbar'),45000)
        worker.onmessage=({data:{frame}})=>{
          clearTimeout(timeout)
          if(id===stageId&&target===canvas&&active()&&panel===detail){
            if(target.width!==width){target.width=width;target.height=height}
            ctx.drawImage(frame,0,0)
            if(saveHome)remember(previewKey(s))
            if(s.route){
              ctx.save();ctx.globalAlpha=s.route.alpha;ctx.lineWidth=width*.006;ctx.lineCap='round'
              for(let i=1;i<=80;i++){
                const a=project(along((i-1)/80),s.camera),b=project(along(i/80),s.camera)
                ctx.strokeStyle=i/80<=s.route.progress?'#ff773a':'#fff'
                ctx.beginPath();ctx.moveTo(a.x*width,a.y*height);ctx.lineTo(b.x*width,b.y*height);ctx.stroke()
              }
              ctx.restore()
            }
            layer.classList.remove("poster");layer.classList.add("rendered")
            if(continuous&&!detail&&!freeze){const dt=performance.now()-started;measure(dt);judge(dt);if(freeze)schedule()}
          }
          frame.close();busy=false
          const next=pending;pending=null
          if(next&&next.id===stageId&&active())send(next.s)
        }
      }
      worker.onmessage=({data})=>{
        clearTimeout(timeout)
        path=data.path
        ctx=target.getContext('2d',{alpha:false})
        if(!ctx)return abort('Canvas nicht verfügbar')
        api={asyncPaint:true,stats:data.stats,summit:path[path.length-1],project,along,ground:()=>0,
          treeShare(){/* Keep the same 3D geometry in motion. */},
          targetSize(w){const changed=w!==px;px=w;return changed},
          render:send,dispose}
        resolve(api)
      }
    })
  }

  async function boot(){
    if(loading||failed)return;loading=true;tint();layer.classList.add('poster')
    const current=canvas
    try{
      await new Promise(r=>document.readyState!=='loading'?r():addEventListener('DOMContentLoaded',r,{once:true}))
      // Start, Garmin-Abgleich und erste Eingaben gehen vor
      await new Promise(r=>window.requestIdleCallback?requestIdleCallback(r,{timeout:350}):setTimeout(r,80))
      if(current!==canvas||failed)return
      if(!active()){loading=false;return}
      size()
      let built
      if(landscape==='./assets/summit/'&&window.Worker&&window.OffscreenCanvas){
        try{built=await gipfelpfad(current)}catch(e){console.warn('[ORVIA Summit] Standardansicht',e.message)}
      }
      if(!built){
      if(!window.ORVIA?.summitScene)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='js/summit-scene.js';s.onload=ok;s.onerror=()=>no(new Error('summit-scene.js'));document.head.append(s)})
      if(current!==canvas||failed)return
      size()
      built=await ORVIA.summitScene.create(canvas,{base:landscape,detail:1,trees:1})
      }
      if(!still.matches)await pulse()
      if(current!==canvas||failed){built.dispose?.();return}
      scene=built;if(!built.asyncPaint)layer.classList.remove('poster');loading=false;last=drawn=0;dirty=true;touched=performance.now();env=world();envAt=touched;scroll=goal();schedule()
    }catch(e){if(current===canvas)fail(e)}
  }
  function reset(){                                        // neuer Kontext nach Verlust oder Landschaftswechsel
    scene?.dispose?.();const c=document.createElement('canvas');canvas.replaceWith(c);canvas=c;watchCanvas();scene=null;reading=null;freeze=false;stalls=0;continuous=false;loading=failed=false;layer.classList.remove('rendered','poster');schedule()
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
    stageId++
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
      const lens=3.4;flight={focus:t,to:{eye,lens,yaw:Math.atan2(p[0]-eye[0],p[2]-eye[2]),horizon:.42-(p[1]-eye[1])/(p[2]-eye[2])*lens/1.42},t:0,ms,dir:1,weight:1};wake()},
    flyHome(ms=2600){if(flight){flight.dir=-1;flight.ms=ms;wake()}},
    /** Zielerreichung: Flug zum Gipfel mit vollendeter Route */
    celebrate(){api.setRoute({progress:1});api.flyTo(1,4200);setTimeout(()=>{api.flyHome(3600);setTimeout(()=>api.setRoute(null),3600)},7200)},
    /** Andere Landschaft je Trainingsziel: Ordner mit terrain.bin, trees.webp, route.json (tools/summit) */
    setLandscape(base){if(base!==landscape){landscape=base;reset()}},
    /** Tages- und Jahreszeit prüfen: preview('2026-10-20T07:10') · zurück: preview() */
    preview(d){fixed=d?new Date(d):null;env=world();envAt=performance.now();tint();dirty=true;wake();return env},
    get state(){return {reading,renderWidth:canvas.width,renderHeight:canvas.height,ready:!!scene,failed,freeze,step,intro,scroll,env,stats:scene&&scene.stats}}
  }
  window.ORVIA=window.ORVIA||{};window.ORVIA.summit=api
})()
