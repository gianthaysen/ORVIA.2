// ORVIA Summit · Steuerung: Tageszeit, Jahreszeit, Kamera, Qualitätsstufen, Energie.
// Der Renderer läuft als Worker in js/gipfelpfad.js. Eine zweite Landschaft gibt es nicht mehr.
;(() => {
  const root=document.documentElement, today=document.getElementById('tab-heute'), plan=document.getElementById('tab-plan')
  if(!today)return
  const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, ease=t=>t*t*(3-2*t)
  const css=(k,v)=>layer.style.setProperty(k,v)
  const layer=document.createElement('div');let canvas=document.createElement('canvas')
  layer.className='summit-object';layer.setAttribute('aria-hidden','true')
  const shade=document.createElement('div')
  shade.style.cssText='position:absolute;inset:0;background:#030c1d;opacity:0;will-change:opacity;transition:opacity .16s linear'
  canvas.style.willChange='transform'
  // cam trägt Standbild und Panorama. Die Kamerafahrt bewegt nur dieses eine Element:
  // Berg, Wald, See und Schnee sind ein Bild und können sich nicht voneinander lösen.
  const cam=document.createElement('div'),dusk=document.createElement('div'),low=document.createElement('div')
  cam.className='summit-cam';dusk.className='summit-dusk';low.className='summit-low'
  cam.append(canvas);layer.append(cam,dusk,shade)
  // Direkt im body: .screen ist auf 430 px begrenzt und um die Safe Area eingerückt. Hier haben Berg und
  // Gipfelweg denselben Ursprung und dieselbe Breite, egal ob fixiert (Heute) oder mitscrollend (Plan).
  const seat=()=>document.body.prepend(layer)
  seat()
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const flurry=document.createElement('div');flurry.className='summit-flurry';layer.append(flurry,low)
  let flurryOn=0,treibt=[],wehtT=0
  // Schneefahne am Gipfelgrat: liegt auf derselben Fläche wie das Bild und fährt deshalb mit ihm
  const fahne=document.createElement('div');fahne.className='summit-fahne';fahne.innerHTML='<i><b></b></i>';fahne.hidden=true;cam.append(fahne)
  let fahnenzug=null
  function fahneAn(da){
    da=da&&!still.matches
    if(da&&!fahnenzug){
      const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d')
      for(let i=0;i<150;i++){const x=Math.random()*512,y=30+Math.random()*60*(.4+Math.random()*.6),l=40+Math.random()*110,a=.03+Math.random()*.075
        for(const X of [x-512,x,x+512]){const q=g.createLinearGradient(X,0,X+l,0);q.addColorStop(0,'#fff0');q.addColorStop(.35,`rgba(255,250,244,${a})`);q.addColorStop(1,'#fff0');g.fillStyle=q;g.beginPath();g.ellipse(X+l/2,y,l/2,2+Math.random()*7,-.05,0,7);g.fill()}}
      const b=fahne.querySelector('b');b.style.backgroundImage=`url(${c.toDataURL()})`
      fahnenzug=b.animate([{transform:'translate3d(-50%,0,0)'},{transform:'none'}],{duration:9000,iterations:Infinity})
    }
    fahne.hidden=!da;fahnenzug?.[da?'play':'pause']();weht()
  }
  // Zweimal je Sekunde reicht: die Böen sind weich, bewegt wird auf dem Compositor
  function weht(){
    clearTimeout(wehtT);const v=window.ORVIA?.wind?.stark??.7
    for(const a of treibt)a.updatePlaybackRate?.(.35+v)
    if(!fahne.hidden){fahnenzug?.updatePlaybackRate?.(.5+1.1*v);fahne.style.opacity=clamp(.25+.85*v,0,1).toFixed(2)}
    if((treibt.length||!fahne.hidden)&&!document.hidden&&layer.isConnected)wehtT=setTimeout(weht,500)
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)weht()})
  // Im Haus ist die Landschaft verdeckt: Schneefall und Fahne ruhen, bis man wieder hinausgeht (v8-544)
  let ruhT=0,ruht=false
  function ruhe(an){ruht=an;for(const a of flurry.getAnimations?.({subtree:true})||[])an?a.pause():a.play();if(fahnenzug)an||fahne.hidden?fahnenzug.pause():fahnenzug.play();if(an)clearTimeout(wehtT);else weht()}
  addEventListener('orvia:seite',e=>{clearTimeout(ruhT);if(e.detail.seite==='basis')ruhT=setTimeout(()=>{if(document.body.classList.contains('basecamp-an'))ruhe(true)},1200);else if(ruht)ruhe(false)})
  function snowflakes(amount){
    const n=still.matches||amount<.12?0:Math.ceil(amount*3)
    if(n===flurryOn)return
    flurryOn=n;flurry.replaceChildren();treibt=[]
    for(let l=0;l<n;l++){
      const size=[260,340,440][l],c=document.createElement('canvas');c.width=c.height=size*2
      const g=c.getContext('2d'),fall=[15,10.5,7][l],blur=[2.2,4.4,8][l]
      for(let i=0;i<[26,15,7][l];i++){
        // Belichtungsspur entlang der Fallrichtung, nahtlos über die Kachelgrenze
        const x=Math.random()*size*2,y=Math.random()*size*2,r=(.7+Math.random()*.7)*(1+l*.75)
        for(const X of [x-size*2,x,x+size*2])for(const Y of [y-size*2,y,y+size*2]){
          const q=g.createLinearGradient(X-blur*.3,Y-blur,X+blur*.3,Y+blur);q.addColorStop(0,'#fff0');q.addColorStop(.5,'rgba(255,255,255,'+[.5,.6,.42][l]+')');q.addColorStop(1,'#fff0')
          g.strokeStyle=q;g.lineWidth=r*2;g.lineCap='round';g.beginPath();g.moveTo(X-blur*.3,Y-blur);g.lineTo(X+blur*.3,Y+blur);g.stroke()
        }
      }
      const el=document.createElement('i');el.style.cssText=`background:url(${c.toDataURL()}) 0 0/${size}px ${size}px;inset:-${size}px 0 0 -${size}px`
      // Fallen und Treiben sind getrennt: der gemeinsame Wind ändert nur das Tempo der seitlichen Bewegung
      const zug=document.createElement('i');zug.style.cssText='inset:0;background:none';zug.append(el);flurry.append(zug)
      el.animate([{transform:'translate3d(0,0,0)'},{transform:`translate3d(0,${size}px,0)`}],{duration:fall*1000,iterations:Infinity})
      treibt.push(zug.animate([{transform:'translate3d(0,0,0)'},{transform:`translate3d(${size}px,0,0)`}],{duration:fall*1000,iterations:Infinity}))
    }
    weht()
  }

  /* ------------------------------------------------ Sonne, Mond, Jahreszeit */
  const DAY=864e5
  let fxTest=null                                           // Einzelne Techniken abschalten, nur Vorschau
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
  /* v8-545 · Ein Licht für alle Ansichten. Heute und Plan rechnete bisher der echte Sonnenstand, Flüge, See und Haus zeigten feste Motive.
     Kurz nach Sonnenaufgang war der Berg im Plan dadurch fast dunkel und im Flug hell. Jetzt gilt überall der Sonnenstand, bei dem die Motive entstanden sind.
     Die Tageszeit selbst (Nacht, Morgen, Tag, Abend) kommt weiter aus dem echten Sonnenstand, Schnee und Jahreszeit aus dem echten Datum. */
  const LICHT={winter:{morgen:[12,28,8,35],tag:[12,28,12,10],abend:[12,28,16,5],nacht:[12,28,22,30]},sommer:{morgen:[7,20,6,25],tag:[7,20,13,20],abend:[7,20,20,40],nacht:[7,20,23,45]}}
  const zeitraum=s=>s.elevation<-6?'nacht':s.elevation<9?(s.t<0?'morgen':'abend'):'tag'
  function world(){
    // Während einer Fahrt bleibt das Licht stehen
    if(!fixed&&typeof env!=='undefined'&&env&&document.documentElement.dataset.fahrt)return env
    const d=now(),echt=sky(d),y=season(echt.n),period=zeitraum(echt),z=zone(d),[mo,ta,st,mi]=LICHT[y.winter>.5?'winter':'sommer'][period],jz=z.south?(mo+5)%12:mo-1
    const s=sky(new Date(d.getFullYear(),jz,ta,st,mi)),phase=((d-Date.UTC(2000,0,6,18,14))/DAY/29.530588)%1
    const morning=Math.exp(-(((s.t+.95)/.45)**2)),evening=Math.exp(-(((s.t-1)/.35)**2))
    const roll=(Math.sin(Math.floor(d/DAY)*12.9898)*43758.5453)%1,flakes=Math.abs(roll)<.5?.35+.5*Math.abs(roll):0
    return {...(fxTest===null?{}:{fx:fxTest}),month:d.getMonth()+(d.getDate()-1)/31,hour:st+mi/60,elevation:s.elevation,azimuth:s.azimuth,season:y,mist:.025+(.15+.12*y.autumn)*morning+(.045+.05*y.autumn)*evening,haze:.013,
      moon:[-.150,.196,.969,phase],moonLight:.5-.5*Math.cos(phase*2*Math.PI),snowfall:flakes*clamp((y.winter-.6)*2.5,0,1),
      period}
  }
  // Himmel als Platzhalter und Kontraststeuerung der weißen Schrift: ohne WebGL-Zugriff berechnet
  /* v8-531 · Neuladen zeigt immer die aktuelle Landschaft.
     Bis v8-528 war der Platzhalter ein Bild des Vorgänger-Bergs. Er erschien bei jedem Start,
     sobald sich Tageszeit, Monat oder Version geändert hatten, und blieb nach Fehlern stehen.
     Jetzt stammen alle Bilder aus js/gipfelpfad.js, und das letzte fertige Bild liegt in voller
     Auflösung in IndexedDB. */
  let stageId=0,saved=''
  const LOOK='gipfelpfad-06'
  const previewKey=e=>LOOK+'-'+Math.floor(e.month)+'-'+e.period
  try{for(const k of Object.keys(localStorage))if(k.startsWith('orvia.landscape.'))localStorage.removeItem(k)}catch{}
  const shelf=(mode,run)=>new Promise((ok,no)=>{
    const open=indexedDB.open('orvia-landscape',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('views')
    open.onerror=()=>no(open.error)
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('views',mode),q=run(tx.objectStore('views'))
      tx.oncomplete=()=>{db.close();ok(q.result)};tx.onerror=tx.onabort=()=>{db.close();no(tx.error)}
    }
  })
  let savedAt=0
  // Das JPEG entsteht im Worker. Auf dem Hauptthread gibt es kein Auslesen des 4K-Canvas mehr.
  const due=key=>!fixed&&fxTest===null&&(saved!==key||performance.now()-savedAt>9e5)
  function remember(key,width,height,tiles){
    if(!tiles.every(t=>t.blob))return
    saved=key;savedAt=performance.now()
    shelf('readwrite',s=>s.put({key,width,height,tiles},'last')).catch(()=>{saved=''})
  }
  // Sofortbild vor dem ersten Rendern. Nur aus derselben Tageszeit, sonst greift das Standbild.
  async function recall(target,force=false){
    try{
      const v=await shelf('readonly',s=>s.get('last'))
      if(!v||v.key!==previewKey(env)||target!==canvas||detail||!force&&layer.classList.contains('rendered'))return false
      const images=await Promise.all(v.tiles.map(t=>createImageBitmap(t.blob)))
      await arrived()
      if(target!==canvas||detail||!force&&layer.classList.contains('rendered')||force&&shown===lightKey(env)){images.forEach(i=>i.close());return false}
      target.width=v.width;target.height=v.height
      const g=target.getContext('2d',{alpha:false})
      images.forEach((i,k)=>{g.drawImage(i,v.tiles[k].x,v.tiles[k].y);i.close()})
      pan();layer.classList.add('rendered','instant');return true
    }catch{return false}
  }
  function tint(){
    const e=env.elevation,k=[[-18,8,14,34,18,32,62],[-4,38,54,100,122,104,140],[4,62,92,150,186,158,160],[14,52,98,166,150,180,206],[40,38,88,160,150,188,222]]
    let i=0;while(i<k.length-2&&k[i+1][0]<e)i++
    const a=k[i],b=k[i+1],t=clamp((e-a[0])/(b[0]-a[0]),0,1),c=j=>Math.round(mix(a[j],b[j],t))
    css('--sky-top',`rgb(${c(1)} ${c(2)} ${c(3)})`);css('--sky-low',`rgb(${c(4)} ${c(5)} ${c(6)})`)
    // Im Winter immer ein Hauch Eiskristalle, bei Schneefall mehr
    snowflakes(env.fx!==undefined&&!(env.fx&256)?0:env.season.winter>.8?Math.max(env.snowfall,.14):env.snowfall)
    fahneAn(env.season.winter>.55&&!(env.fx!==undefined&&!(env.fx&256)))
    css('--scrim',mix(.35,1,ease(clamp((e+9)/20,0,1))).toFixed(3))
    // Absolute Adresse: url() in einer Variable löst sonst relativ zur vista.css auf
    css('--poster',`url("${new URL(`assets/summit/${env.season.winter>.5?'winter':'sommer'}-${env.period}.webp`,document.baseURI)}")`)
  }
  var env
  env=world();let envAt=performance.now(),shown=null
  // Neues 4K-Bild erst, wenn sich das Licht sichtbar geändert hat: spart Akku und Wärme.
  const lightKey=e=>[Math.round(e.elevation/(Math.abs(e.elevation)<9?.6:e.elevation<-9?6:2)),Math.floor(e.month*4),e.period,!!detail,fixed?+fixed:0,e.fx??''].join()

  /* ----------------------------------------------------------------- Kamera */
  const INTRO=4600
  let intro=1,scroll=0,time=(Date.now()/1000)%5400
  let flight=null                                           // {from,to,t,ms}
  const lerp3=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
  // Render the full horizontal field once. The viewport pans over it at
  // display cadence, independent of geometry, shadow and reflection passes.
  /* Einzige Quelle für Bildlage und Kamera. Längen in Bildbreiten, gemessen im Panorama (1,30 × 1,42).
     js/gipfelweg.js rechnet ausschließlich mit VIEW.place(). apex wird aus der Geometrie des Renderers
     bestätigt; der Startwert gilt, bis der Worker bereit ist, und für das Standbild. */
  const VIEW={wide:1.30,ratio:1.42,home:{x:.035,y:0,zoom:1},plan:{x:.4058,y:0,zoom:1.9},apex:[.7594,.3131],haus:[.2753,1.0236],ms:1050,
    place([X,Y]){const p=VIEW.plan;return [(X-p.x)*p.zoom,(Y-p.y)*p.zoom]}}
  const WIDE=VIEW.wide
  function home(){
    const eye=[0,.47,0],aim=scene.summit
    return {eye,lens:3.75/WIDE,horizon:0,yaw:Math.atan2(aim[0],aim[2])+.015}
  }
  let pane,wideMode,offset,drift,mit,nativeFailed=false
  // Only the horizontal translation follows scroll. One panorama for the whole timeline.
  function followScroll(wide){
    if(!wide||still.matches||intro<1||pane!==canvas||inPlan||trip){
      drift?.cancel();drift=null;mit?.cancel();mit=null
      return false
    }
    if(!drift&&!nativeFailed&&window.ScrollTimeline){
      try{
        const timeline=new ScrollTimeline({source:document.scrollingElement,axis:'y'})
        const keys=Array.from({length:17},(_,i)=>{
          const t=i/16,x=VIEW.home.x+.26*t*(1.55-.55*t)
          return {transform:'translate3d('+(-100*x/WIDE)+'%,0,0)'}
        })
        drift=canvas.animate(keys,{timeline,fill:'both',duration:'auto'})
        if(drift.timeline!==timeline)throw Error('timeline')
        mit=fahne.animate(keys,{timeline,fill:'both',duration:'auto'})
      }catch{drift?.cancel();drift=null;mit?.cancel();mit=null;nativeFailed=true}
    }
    return !!drift
  }
  function pan(){
    const wide=!detail&&!flight
    const x=wide ? VIEW.home.x+.26*scroll : 0
    const w=wide?WIDE:1
    const linked=followScroll(wide)
    if(canvas!==pane||wide!==wideMode){
      pane=canvas;wideMode=wide;offset=null
      canvas.style.width=wide?'130%':'100%'
      canvas.style.aspectRatio=wide?'1.3 / 1.42':'1 / 1.42'
      fahne.classList.toggle('weg',!wide)
    }
    if(linked){offset=null;return}
    if(x===offset)return
    offset=x
    canvas.style.transform='translate3d('+(-100*x/w)+'%,0,0)';if(wide)fahne.style.transform=canvas.style.transform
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
    const c=home();if(!flight)return c
    c.lens=3.75
    c.yaw+=(scroll-.5)*.068
    const k=ease(flight.t)*flight.weight,f=flight.to
    if(scene?.asyncPaint)return {...c,focus:flight.focus,amount:k}
    return {eye:lerp3(c.eye,f.eye,k),lens:mix(c.lens,f.lens,k),horizon:mix(c.horizon,f.horizon,k),yaw:mix(c.yaw,f.yaw,k)}
  }

  /* ------------------------------------------------- Kamerafahrt Heute ↔ Plan
     Ein Fortschritt für beide Richtungen: rig läuft von 0 (Heute) bis VIEW.ms (Plan). Umkehren heißt nur,
     die Laufrichtung zu wechseln, aus jeder Lage heraus. Bewegt werden transform und opacity.
     Ablauf: Inhalt ausblenden → Seite tauschen (unsichtbar) → Inhalt einblenden → Ankunft.
     Teure Arbeit (Seite neu rechnen, neues 4K-Bild übernehmen) wartet bis zur Ankunft. */
  let inPlan=false,rig=null,trip=null,wegRig=null
  const UI=['tab-heute','tab-plan','gipfelweg']
  const el=id=>document.getElementById(id)
  function camPose(v){const h=VIEW.home,z=v.zoom/h.zoom;return `translate3d(${(-(v.x-h.x)*z*100).toFixed(3)}%,${(-(v.y-h.y)*z/VIEW.ratio*100).toFixed(3)}%,0) scale(${z})`}
  // Lage des Gipfelwegs relativ zu seiner Ruhelage im Plan. Weg = Kamera(t) ∘ Kamera(Plan)⁻¹: Verschiebung und Zoom
  // laufen in beiden linear, deshalb liegt er mit derselben Kurve in jedem Bild der Fahrt genau auf dem Berg.
  function wegPose(v){
    const h=VIEW.home,p=VIEW.plan,z=v.zoom/h.zoom,zp=p.zoom/h.zoom,s=z/zp
    const x=-(v.x-h.x)*z+(p.x-h.x)*zp*s,y=-(v.y-h.y)*z+(p.y-h.y)*zp*s
    return `translate3d(${(x*100).toFixed(4)}%,${(y/1.69*100).toFixed(4)}%,0) scale(${s})`
  }
  function rigging(){
    const o={duration:VIEW.ms,fill:'both',easing:'cubic-bezier(.42,0,.38,1)'},weg=el('gipfelweg')
    const bahn=pose=>Array.from({length:37},(_,i)=>{
      const p=i/36,a=VIEW.home,b=VIEW.plan,h=Math.sin(p*Math.PI)
      return {offset:p,transform:pose({x:a.x+(b.x-a.x)*p+.043*h,y:.038*h*h,zoom:1+(b.zoom-1)*p+.12*h})}
    })
    if(rig&&!wegRig&&weg){
      wegRig=weg.animate(bahn(wegPose),o);wegRig.pause();wegRig.currentTime=rig[0].currentTime||0;rig.push(wegRig)
    }
    if(rig)return rig
    rig=[cam.animate(bahn(camPose),o),
      dusk.animate([{opacity:0},{opacity:1}],o),low.animate([{opacity:1},{opacity:0}],o)]
    rig.forEach(a=>a.pause());return rigging()
  }
  const ended=a=>a.finished.catch(()=>{})
  const arrived=async()=>{while(trip)await trip.done}
  // Weiche Blende ab dem aktuell sichtbaren Wert
  function fade(node,to,ms,delay=0){
    const from=+getComputedStyle(node).opacity
    node._fade?.cancel()
    const a=node.animate([{opacity:from},{opacity:to}],{duration:Math.max(1,ms*Math.abs(to-from)),delay,fill:'both',easing:'ease-out'})
    node._fade=a;return a
  }
  function clearFades(){for(const id of UI){const n=el(id);if(n?._fade){n._fade.cancel();n._fade=null}}}
  function hold(on){flurry.classList.toggle('off',on||inPlan);scene?.hold?.(on)}

  function travel(name,hooks={}){
    const to=name==='plan',old=trip
    if(old&&old.to===to)return true
    const incoming=el('tab-'+name),outgoing=el(to?'tab-heute':'tab-plan'),weg=el('gipfelweg'),t={to}
    let done;t.done=new Promise(ok=>done=ok)
    // ---- Erstes Bild: nur Lage lesen, dann ausschließlich Compositor-Animationen starten
    const from=canvasX()
    trip=t;inPlan=to
    if(to&&!old&&Math.abs(from-VIEW.home.x)>.0005){      // gescrollte Startseite: seitlichen Schwenk mitnehmen
      drift?.cancel();drift=null;mit?.cancel();mit=null;offset=null;scroll=0;pan()
      canvas.animate([{transform:`translate3d(${-100*from/WIDE}%,0,0)`},{transform:`translate3d(${-100*VIEW.home.x/WIDE}%,0,0)`}],{duration:VIEW.ms,easing:'cubic-bezier(.42,0,.38,1)'})
    }
    if(veil>0){shade.animate([{opacity:VEIL*veil},{opacity:0}],{duration:260});shade.style.opacity='0'}
    veil=0
    for(const a of rigging()){a.playbackRate=to?1:-1;a.play()}
    layer.classList.add('flying');hold(true)
    // ---- Oberfläche
    const lead=to?250:350,left=()=>{const c=rig[0].currentTime||0;return to?VIEW.ms-c:c}
    const show=()=>{const f=fade(incoming,1,lead,Math.max(0,left()-lead));return ended(f)}
    let ui
    if(!incoming.classList.contains('hide'))ui=show()    // vor dem Seitentausch umgekehrt
    else{
      if(weg&&!to)fade(weg,0,150)
      ui=ended(fade(outgoing,0,150)).then(()=>{
        if(trip!==t)return
        incoming.style.opacity='0'
        hooks.swap?.()
        outgoing._fade?.cancel();outgoing._fade=null
        incoming._fade?.cancel();const f=incoming.animate([{opacity:0},{opacity:1}],{duration:lead,delay:Math.max(0,left()-lead),fill:'both',easing:'ease-out'})
        incoming._fade=f;incoming.style.opacity=''
        return ended(f)
      })
    }
    // ---- Ankunft: wenn Kamera und Oberfläche wirklich fertig sind. Bleibt eine Meldung aus, landet die Fahrt nach Ablauf der Frist trotzdem.
    const frist=new Promise(ok=>{let rest=(VIEW.ms*1.5+1400)*(window.ORVIA_PRUEFSTAND?20:1),vor=Date.now();const u=setInterval(()=>{const j=Date.now(),d=j-vor;vor=j;if(trip!==t){clearInterval(u);return ok()}if(document.hidden)return;rest-=Math.min(400,d);if(rest<=0){clearInterval(u);ORVIA.diagnose?.melde('notlandung','Schwenk '+name);ok(true)}},120)})
    const akte=ORVIA.diagnose?.auftrag('Schwenk',to?'heute':'plan',name)
    Promise.race([Promise.all([ended(rig[0]),ui]).then(()=>{},()=>true),frist]).then(not=>{
      if(trip!==t){akte?.ende('umgelenkt');done();return}
      akte?.ende(not?'Frist':'angekommen')
      if(not){for(const a of rig){a.pause();a.currentTime=to?VIEW.ms:0}if(incoming.classList.contains('hide'))try{hooks.swap?.()}catch(e){console.error('[ORVIA Schwenk]',e)}incoming.classList.remove('hide');outgoing.classList.add('hide');incoming.style.opacity=outgoing.style.opacity=''}
      trip=null;clearFades();layer.classList.remove('flying');hold(false);offset=null;pan()
      done()
      try{hooks.land?.()}catch(e){console.error('[ORVIA Schwenk]',e)}
      ORVIA.gipfelweg?.enter?.(to);schedule()
    })
    return true
  }
  function canvasX(){                                       // aktueller Bildausschnitt, auch aus der Scroll-Timeline
    const m=new DOMMatrixReadOnly(getComputedStyle(canvas).transform)
    return canvas.offsetWidth?-m.m41/canvas.offsetWidth*WIDE:VIEW.home.x
  }
  // Lage ohne Fahrt herstellen: anderer Bereich, reduzierte Bewegung, Zieldetail
  function place(to){
    trip=null;clearFades();inPlan=to
    for(const a of rigging()){a.pause();a.currentTime=to&&!detail?VIEW.ms:0}
    layer.classList.remove('flying');hold(false);offset=null;pan()
    if(to){veil=0;shade.style.opacity='0'}
    ORVIA.gipfelweg?.enter?.(to&&!detail)
  }
  // Harter Bereichswechsel während der Fahrt: nichts Altes darf später noch zugreifen
  function halt(){if(trip){trip=null;clearFades();layer.classList.remove('flying');hold(false);inPlan=null}}

  /* --------------------------------------------------------------- Qualität */
  // Re-evaluate each session. Never carry a throttled thermal state into tomorrow.
  const nativeScale=Math.min(3,Math.max(1,devicePixelRatio||1))
  // Same drawing buffer for the intro, camera movement and resting view.
  // Panorama 2752 × 3006 = 8,3 Megapixel (4K). Fällt nur zurück, wenn der Speicher nicht reicht.
  const TIERS=[[2117,12],[1620,12],[1179,8]]
  let tier=nativeScale<2?1:0
  let step=0,beat=16.7,slow=0,fast=0,stalls=0,continuous=false
  let sampleMs=0,sampleFrames=0,reading=null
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
    // Back off ambient animation only. Never resize or thin the forest under load.
    if(stalls===3){step=1;return}
    if(dt>=240)return
    if(dt<beat&&dt>=7)beat=beat*.85+dt*.15
    if(dt>Math.max(beat*1.52,12)){slow++;fast=0}
    else{fast+=dt;slow=Math.max(0,slow-.42)}
    if(slow>=10){
      slow=fast=0
      step=1
    }else if(fast>2400&&step>0){
      fast=slow=0;step--
    }
  }
  const VEIL=.48                                            // trägt die Schrift auf den fast klaren Glaskarten
  let cssWidth=0
  function size(){
    if(!cssWidth)cssWidth=layer.clientWidth
    if(!cssWidth)return false
    const px=TIERS[tier][0]
    if(scene?.targetSize)return scene.targetSize(px)
    if(layer.classList.contains('instant'))return false        // Größenwechsel würde das Sofortbild löschen
    const width=Math.round(px*(detail||flight?1:WIDE))
    if(canvas.width!==width||canvas.height!==Math.round(px*1.42)){
      canvas.width=width;canvas.height=Math.round(px*1.42)
      sampleMs=sampleFrames=0
      return true
    }
    return false
  }

  /* ----------------------------------------------------------------- Ablauf */
  let scene=null,loading=false,failed=false,queued=false,last=0,drawn=0,touched=performance.now(),veil=-1,dirty=true,timer=0,route=null
  let detail=null,onStage=false,freeze=false
  const inPlanTab=()=>!!plan&&!plan.classList.contains('hide')
  const ana=document.getElementById('tab-dash'),inAnalyse=()=>!!ana&&!ana.classList.contains('hide')     // Analyse blickt auf denselben Gipfel
  const active=()=>!document.hidden&&root.dataset.orbit==='0'&&root.dataset.theme!=='light'&&(!!detail||!today.classList.contains('hide')||inPlanTab()||inAnalyse())&&!root.classList.contains('orvia-gated')
  function goal(){
    if(still.matches||inPlan||trip)return 0
    const limit=Math.max(1,document.scrollingElement.scrollHeight-innerHeight)
    const t=clamp(scrollY/limit,0,1)
    return t*(1.55-.55*t)
  }
  function frame(t){
    queued=false;if(!active()){last=drawn=0;continuous=false;stalls=0;return}
    const targetScroll=detail||failed||!scene?0:goal()
    const reading=detail||trip?0:clamp((scrollY-55)/120,0,1);if(reading!==veil){shade.style.opacity=String(VEIL*reading);veil=reading}
    if(failed){if(t-envAt>45e3){env=world();envAt=t;tint()}clearTimeout(timer);timer=setTimeout(schedule,60000);return}
    if(!scene){boot();return}
    const gap=last?t-last:16,dt=Math.min(gap,60);last=t
    if(t-envAt>45e3||t<envAt){env=world();envAt=t;tint();if(shown!==lightKey(env))dirty=true}
    if(detail||freeze){
      if(!detail)scroll=targetScroll
      pan()
      // A single fully resolved pass, using the same mesh, light and GPU context.
      if(size())dirty=true
      if(dirty){
        try{scene.render({...env,time,camera:detail?goalCamera():camera(),route:detail?null:route})}
        catch(e){fail(e);return}
        if(!scene.asyncPaint)layer.classList.add('rendered')
        dirty=false
      }
      clearTimeout(timer);timer=setTimeout(schedule,60000)
      return
    }
    scroll=targetScroll
    if(intro<1)intro=still.matches||scroll>0?1:Math.min(1,intro+dt/INTRO)
    const busy=!!flight&&(flight.dir<0||flight.t<1)
    if(busy){
      flight.t=clamp(flight.t+flight.dir*dt/Math.max(1,flight.ms),0,1)
      if(!flight.t&&flight.dir<0)flight=null
    }
    pan()
    const moving=busy
    // Refresh sky and lighting on the minute. No extra WebGL pass on scroll.
    if(dirty&&!still.matches)time=(Date.now()/1000)%5400
    if(size())dirty=true
    if(moving||dirty){
      const c=camera()
      try{scene.render(Object.assign({},env,{time,camera:c,route}))}catch(e){fail(e);return}
      if(!scene.asyncPaint&&!layer.classList.contains('rendered'))layer.classList.add('rendered')
      if(busy&&continuous&&drawn&&!scene.asyncPaint){
        measure(t-drawn)
        judge(t-drawn)
      }else if(!scene.asyncPaint||!moving){stalls=0;sampleMs=sampleFrames=0}
      continuous=busy
      if(freeze){schedule();return}
      if(failed)return
      drawn=t;dirty=false
    }
    clearTimeout(timer)
    if(busy||intro<1)schedule()
    else{last=0;drawn=0;timer=setTimeout(schedule,60e3)}    // Schlaf: nur noch der Sonnenstand, einmal pro Minute
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(frame)}}
  function wake(){touched=performance.now();if(scene||failed)schedule()}
  function fail(e){
    // Zuerst kleiner weiterrechnen. Das Standbild zeigt denselben Berg.
    if(scene&&tier<TIERS.length-1){tier++;scene.dispose?.();scene=null;loading=false;dirty=true;schedule();return}
    scene?.dispose?.();failed=true;scene=null;clearTimeout(timer);timer=setTimeout(schedule,60000);loading=false;layer.classList.remove('rendered');layer.classList.add('poster');if(e)console.warn('[ORVIA Summit] Standbild:',e.message||e)}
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
        // A level optical axis for the valley, detail and route. Shift the
        // framing vertically without lifting the viewpoint above the forest.
        const level=.26,pitch=0
        const start={level,pitch,yaw:0,zoom:.704,shift:.1585,rise:-.255}   // v8-541: Bild um .1388 Bildbreiten nach rechts, damit das Haus am linken Ufer frei steht
        if(c.lens<=4.5&&!flight)return start
        const close=c.lens>4.5,k=close?1:(c.amount||0)
        const [x,y,z]=along(close?1:(c.focus??flight.focus))
        const yaw=mix(0,close?-.15:-.12,k),zoom=mix(start.zoom,close?1.28:1.08,k)
        const scale=3.7*zoom/(3.7-x*Math.sin(yaw)-z*Math.cos(yaw))
        return {level,pitch,yaw,zoom,
          shift:mix(.3-.055*WIDE-2*(.035+.26*scroll),(close?.46:0)-(x*Math.cos(yaw)-z*Math.sin(yaw))*scale*1.42,k),
          rise:mix(start.rise,(close?.76:.13)-(y-level)*scale,k)}
      }
      function project([x,y,z],c){
        const m=map(c),u=x*Math.sin(m.yaw)+z*Math.cos(m.yaw)
        y-=m.level
        const depth=3.7-u*Math.cos(m.pitch)-y*Math.sin(m.pitch),scale=1.85*m.zoom/depth
        return {x:.5+m.shift/2+scale*1.42/(detail||flight?1:WIDE)*(x*Math.cos(m.yaw)-z*Math.sin(m.yaw)),y:.5-m.rise/2-scale*(y*Math.cos(m.pitch)-u*Math.sin(m.pitch)),depth}
      }
      function along(t){
        const k=clamp(t,0,1)*(path.length-1),i=Math.floor(k)
        return lerp3(path[i],path[Math.min(i+1,path.length-1)],k-i)
      }
      function send(s){
        if(closed)return
        if(busy||trip){pending={s,id:stageId};if(!busy)arrived().then(next);return}
        const id=stageId,saveHome=!detail&&!s.route&&!flight
        busy=true;started=performance.now()
        const live=!!flight,w=live?Math.min(px,1179):px
        const width=Math.round(w*(detail||live?1:WIDE)/2)*2,height=Math.round(w*1.42/2)*2,panel=detail,mark=lightKey(s)
        worker.postMessage({...s,id,camera:map(s.camera),width,height,samples:live?2:TIERS[tier][1],snowfall:0,keep:saveHome&&due(previewKey(s))})
        timeout=setTimeout(()=>abort('Bild nicht verfügbar'),120000)
        worker.onmessage=async({data:{parts,ms}})=>{
          clearTimeout(timeout)
          await arrived()                                  // kein Bildtausch und kein 4K-Upload während der Fahrt
          if(id===stageId&&target===canvas&&active()&&panel===detail){
            if(target.width!==width||target.height!==height){target.width=width;target.height=height}
            for(const p of parts)ctx.drawImage(p.image,p.x,p.y)
            shown=mark;reading={ms:Math.round(ms),width,height}
            if(saveHome)remember(previewKey(s),width,height,parts.map(({x,y,blob})=>({x,y,blob})))
            if(s.route){
              ctx.save();ctx.globalAlpha=s.route.alpha;ctx.lineWidth=width*.006;ctx.lineCap='round'
              for(let i=1;i<=80;i++){
                const a=project(along((i-1)/80),s.camera),b=project(along(i/80),s.camera)
                ctx.strokeStyle=i/80<=s.route.progress?'#ff773a':'#fff'
                ctx.beginPath();ctx.moveTo(a.x*width,a.y*height);ctx.lineTo(b.x*width,b.y*height);ctx.stroke()
              }
              ctx.restore()
            }
            // Das Standbild bleibt darunter liegen. Bis v8-531 verschwand es hier sofort: Während der
            // Überblendung war der Berg kurz weg und nur Himmel zu sehen.
            layer.classList.remove("instant");layer.classList.add("rendered")
          }
          for(const p of parts)p.image.close()
          busy=false
          next()
        }
      }
      function next(){
        const job=pending;pending=null
        if(job&&job.id===stageId&&active())send(job.s)
      }
      worker.onmessage=({data})=>{
        clearTimeout(timeout)
        path=data.path
        if(data.apex){const m=map({lens:1}),[x,y,z]=data.apex,k=3.7*m.zoom/(3.7-z)   // Gipfel in Panoramakoordinaten
          const ort=([x,y,z],k=3.7*m.zoom/(3.7-z))=>[(.5+m.shift/2+x*k*VIEW.ratio/WIDE/2)*WIDE,(.5-m.rise/2-(y-m.level)*k/2)*VIEW.ratio]
          VIEW.apex=ort([x,y,z]);if(data.haus)VIEW.haus=ort(data.haus);dispatchEvent(new Event('orvia:welt-bereit'))}
        ctx=target.getContext('2d',{alpha:false})
        if(!ctx)return abort('Canvas nicht verfügbar')
        api={asyncPaint:true,stats:data.stats,summit:path[path.length-1],project,along,ground:()=>0,
          targetSize(w){const changed=w!==px;px=w;return changed},
          render:send,dispose,hold(on){worker.postMessage({hold:on})}}
        resolve(api)
      }
    })
  }

  let primed;const ready=new Promise(ok=>primed=ok)          // letztes 4K-Bild liegt bereit oder es gibt keins
  async function boot(){
    if(loading||failed)return;loading=true;tint();layer.classList.add('poster')
    const current=canvas
    try{
      await new Promise(r=>document.readyState!=='loading'?r():addEventListener('DOMContentLoaded',r,{once:true}))
      await recall(current)
      primed()
      // GPU-Arbeit (Gelände, Wald, 4K-Bild) erst nach dem Ladebildschirm, sonst ruckelt dessen Bewegung
      await window.orviaLaunch?.gone
      // Start, Garmin-Abgleich und erste Eingaben gehen vor
      await new Promise(r=>window.requestIdleCallback?requestIdleCallback(r,{timeout:350}):setTimeout(r,80))
      if(current!==canvas||failed)return
      if(!active()){loading=false;return}
      size()
      let built
      if(!window.Worker||!window.OffscreenCanvas)throw new Error('Worker oder OffscreenCanvas fehlt')
      for(;;){
        try{built=await gipfelpfad(current);if(trip)built.hold?.(true);break}
        catch(e){if(tier>=TIERS.length-1)throw e;tier++;size()}
      }
      if(!still.matches)await pulse()
      if(current!==canvas||failed){built.dispose?.();return}
      scene=built;if(!built.asyncPaint)layer.classList.remove('poster');loading=false;last=drawn=0;dirty=true;touched=performance.now();env=world();envAt=touched;scroll=goal();schedule()
    }catch(e){if(current===canvas)fail(e)}
  }
  function reset(){                                        // neuer Kontext nach Verlust oder Landschaftswechsel
    scene?.dispose?.();const c=document.createElement('canvas');canvas.replaceWith(c);canvas=c;canvas.style.willChange='transform';watchCanvas();scene=null;reading=null;freeze=false;stalls=0;continuous=false;loading=failed=false;layer.classList.remove('rendered','poster');schedule()
  }
  function watchCanvas(){const c=canvas;c.addEventListener('webglcontextlost',e=>{if(c!==canvas)return;e.preventDefault();scene=null;fail('Kontext verloren')})
    c.addEventListener('webglcontextrestored',()=>{if(c===canvas)reset()})}
  watchCanvas();tint()
  // Linked motion doesn't need JS camera updates or a document layout read.
  addEventListener('scroll',()=>{
    if(!onStage||detail||trip)return
    if((drift||inPlan)&&!flight&&(inPlan||!still.matches)){
      const amount=clamp((scrollY-55)/120,0,1)
      if(amount!==veil){shade.style.opacity=String(VEIL*amount);veil=amount}
      return
    }
    touched=performance.now();schedule()
  },{passive:true})
  for(const k of ['pointerdown','keydown','pageshow'])addEventListener(k,wake,{passive:true})
  // Safari changes the viewport height as the address bar slides away.
  // Only a changed canvas width needs a fresh landscape.
  function resized(){
    if(cssWidth!==layer.clientWidth)cssWidth=0
    schedule()
  }
  addEventListener('resize',resized)
  document.addEventListener('visibilitychange',()=>{continuous=false;stalls=0;if(!document.hidden){envAt=-1e9;last=drawn=0;wake();schedule()}})
  still.addEventListener?.('change',()=>{dirty=true;schedule()})
  // A tab can be hidden and shown before another animation frame runs.
  // Never feed the inactive interval or a stale low-resolution buffer to judge().
  function enterStage(){
    stageId++
    last=drawn=slow=fast=stalls=sampleMs=sampleFrames=cssWidth=0
    reading=null;continuous=false;step=0;freeze=false
    if(!detail){scroll=goal();if(scene)intro=1}
    pan()
    if(!scene||shown!==lightKey(env))dirty=true
    envAt=-1e9
    touched=performance.now()-2000
    schedule()
  }
  function look(){
    const visible=active()
    layer.classList.toggle('on',visible)
    if(visible&&!detail&&!trip&&inPlanTab()!==inPlan)place(inPlanTab())
    if(!trip&&visible&&!detail&&inPlanTab())ORVIA.gipfelweg?.sichern?.()             // Rückkehr auf den Plan ohne neue Kamerafahrt
    if(!trip&&(!visible||detail||!inPlanTab()))ORVIA.gipfelweg?.enter?.(false)      // Weg gehört nur zur Planseite
    if(visible&&!onStage)enterStage()
    if(visible)schedule()
    else{clearTimeout(timer);continuous=false;last=drawn=0}
    onStage=visible
  }
  function syncStage(){
    const panel=root.dataset.orbit==='0'&&root.dataset.theme!=='light'
      ?document.getElementById('_goalDetail__t')?.closest('.orvia-sheet')?.querySelector('.gd2 .gd-hero')||null:null
    if(detail!==panel){
      detail=panel
      if(detail)detail.prepend(layer)
      else seat()
      place(inPlanTab())
      if(!detail)recall(canvas,true)                        // Panorama sofort zurück, statt des Detailbilds
      onStage=false
    }
    look()
  }
  // Opt-in browser timing. Never infer GPU completions from requestAnimationFrame.
  let probe=null,report=''
  function testPan(dlg){
    if(probe)return
    dlg.close()
    const badge=document.createElement('output')
    badge.style.cssText='position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:99999;background:#111e;color:white;border-radius:20px;padding:10px 16px;font:13px system-ui;white-space:nowrap;pointer-events:none'
    badge.textContent='2 Sekunden stillhalten'
    document.body.append(badge)
    const idle=[],moving=[]
    let start,last,previous=0,changed=false,idleMoved=false,events=0,end=0
    const mark=()=>{changed=true}
    addEventListener('scroll',mark,{passive:true})
    function stats(a){
      if(a.length<8)return 'zu wenige Daten'
      const hz=Math.round(1000*a.length/a.reduce((x,y)=>x+y,0))
      a.sort((x,y)=>x-y)
      return hz+' FPS · p95 '+a[Math.ceil(.95*a.length)-1].toFixed(1)+' ms'
    }
    let expire
    function stop(){
      clearTimeout(expire)
      removeEventListener('scroll',mark)
      cancelAnimationFrame(probe);probe=null;badge.remove()
      document.removeEventListener('visibilitychange',stop)
    }
    function tick(t){
      if(!active()||detail){stop();return}
      if(start===undefined)start=t
      const elapsed=t-start
      if(last!==undefined){
        if(elapsed<2000){
          if(changed)idleMoved=true
          if(elapsed>220)idle.push(t-last)
        }else{
          // Keep the entire span of the gesture, even callbacks with no scroll event.
          if(events)moving.push(t-last)
          if(changed){events++;end=moving.length}
        }
      }
      last=t;changed=false
      if(elapsed>=7000){
        moving.length=end
        const enough=events>=12&&moving.reduce((a,b)=>a+b,0)>=1800
        const result=enough?stats(moving):'Zu wenig gescrollt'
        const base=idleMoved?'Bewegung erkannt':stats(idle)
        report='Ruhe '+base+'\nScrollen '+result+'\n'+moving.length+' Intervalle · '+(still.matches?'Bewegung reduziert':drift?'Scroll-Timeline':'JS')+' · v8-541'
        badge.style.whiteSpace='pre-line'
        badge.style.textAlign='center'
        badge.style.width='min(82vw,330px)'
        badge.textContent=report
        badge.style.pointerEvents="auto";badge.onclick=stop
        expire=setTimeout(stop,6500)
        return
      }
      const second=Math.floor(elapsed/1000)
      if(second>=2&&second!==previous){
        previous=second
        badge.textContent='Jetzt scrollen · '+(7-second)+' s'
      }
      probe=requestAnimationFrame(tick)
    }
    document.addEventListener('visibilitychange',stop)
    probe=requestAnimationFrame(tick)
  }
  function addProbe(dlg){
    if(!dlg.matches?.('dialog.orb-dialog')||!dlg.querySelector('.orb-scenes')||!active()||detail)return
    const btn=document.createElement('button')
    btn.type='button';btn.className='btn sec';btn.textContent='Scroll-FPS messen · 7 s'
    btn.onclick=()=>testPan(dlg)
    const note=document.createElement('p')
    note.style.cssText='font-size:13px;line-height:1.45;white-space:pre-line;margin:8px 0 16px'
    note.textContent=report||'2 s stillhalten, dann 5 s auf und ab scrollen. Browser-Takt, Ziel 120 FPS (8,33 ms).'
    dlg.querySelector('.orb-scenes').before(btn,note)
  }
  // Sheets are appended and removed directly on body by openSheet/_closeM.
  new MutationObserver(changes=>{
    for(const change of changes)for(const el of change.addedNodes)addProbe(el)
    if(changes.some(c=>[...c.addedNodes,...c.removedNodes].some(n=>n.classList?.contains('orvia-sheet-backdrop'))))syncStage()
  }).observe(document.body,{childList:true})
  new MutationObserver(syncStage).observe(root,{attributes:true,attributeFilter:['data-theme','data-orbit']})
  const watch=new MutationObserver(look)
  watch.observe(root,{attributes:true,attributeFilter:['class']})
  watch.observe(today,{attributes:true,attributeFilter:['class']})
  if(plan)watch.observe(plan,{attributes:true,attributeFilter:['class']})
  if(ana)watch.observe(ana,{attributes:true,attributeFilter:['class']})
  if(window.ResizeObserver)new ResizeObserver(resized).observe(layer)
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
    /** Tages- und Jahreszeit prüfen: preview('2026-10-20T07:10') · zurück: preview().
        fx: Bitmaske der zwölf Techniken, 4095 = alle */
    preview(d,fx=null){fixed=d?new Date(d):null;fxTest=fx;env=world();envAt=performance.now();tint();dirty=true;wake();return env},
    /** Läuft beim Wechsel auf den Plan eine Kamerafahrt? */
    get flies(){return active()&&!detail&&!still.matches&&!!plan},
    /** Heute ↔ Plan fahren. swap: Seiten tauschen (unsichtbar), land: nach der Ankunft */
    travel(name,hooks){return api.flies&&(trip||(name==='plan')!==inPlan)?travel(name,hooks):false},
    halt,ready,view:VIEW,layer,
    /** Linker Rand des sichtbaren Ausschnitts in Bildbreiten */
    blickX:canvasX,
    /** Lage des Hauses im aktuellen Bild, in CSS-Pixeln des Bildschirms (nur Heute, ohne Scrollen) */
    hausLage(){if(!layer.clientWidth||detail||inPlan)return null;const w=layer.clientWidth,x=canvasX();return {x:layer.getBoundingClientRect().left+(VIEW.haus[0]-x)*w,y:VIEW.haus[1]*w,w:w*.46}},get travelling(){return !!trip},get progress(){return rig?(rig[0].currentTime||0)/VIEW.ms:0},
    get state(){return {fahrt:trip&&rig?Math.abs((trip.to?0:1)-(rig[0].currentTime||0)/VIEW.ms):null,inPlan,reading,renderWidth:canvas.width,renderHeight:canvas.height,ready:!!scene,failed,freeze,step,intro,scroll,env,stats:scene&&scene.stats}}
  }
  window.ORVIA=window.ORVIA||{};window.ORVIA.summit=api
})()
