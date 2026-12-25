// ORVIA summit. Deterministic object-space relief, independent of user data.
;(() => {
  const root=document.documentElement, today=document.getElementById('tab-heute')
  if(!today)return
  const n=255, stride=n+1, step=3.6/n
  function terrain(){
    let seed=81237
    const lattice=Float32Array.from({length:65536},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed/2147483648-1
    })
    function noise(x,z){
      const a=Math.floor(x),b=Math.floor(z),i=(a+256*b)&65535
      let u=x-a,v=z-b
      u*=u*(3-2*u);v*=v*(3-2*v)
      return (1-v)*((1-u)*lattice[i]+u*lattice[(i+1)&65535])+v*((1-u)*lattice[(i+256)&65535]+u*lattice[(i+257)&65535])
    }
    function height(x,z){
      const X=x+.065*noise(4*x,3*z), Z=z+.055*noise(3*x+12,4*z)
      const flank=(dx,dz)=>Math.max(Math.abs(dx)*.84+dz*.46,-dz*.77+dx*.38,-dx*.43-dz*.62,dz*.85)
      let y=Math.max(1.76-1.42*flank(X,Z),1.22-1.1*flank(X+.64,Z+.35),
        1.36-1.08*flank(X-.78,Z+.29),1.05-.96*flank(X+1.24,Z+.8),
        .86-.96*flank(X+.79,Z-.76),.91-.94*flank(X-.58,Z-.86))
      let a=x*3,b=z*3
      for(let k=0,w=.20;k<7;k++,w*=.52){
        y+=w*(.36-Math.abs(noise(a+8,b+71)))
        const t=a*1.72-b*1.09
        b=b*1.72+a*1.09;a=t
      }
      // Two wooded shoulders frame a low valley in front of the glacier.
      const ridge=.61+.46*Math.min(1,Math.abs(x+.32)*1.48)-.68*Math.abs(z-1.37)
        +.049*noise(6*x,5*z)+.02*noise(18*x,15*z)
      return z>1.795?-1:Math.max(y,ridge)
    }
    const heights=new Float32Array(stride*stride),vertices=new Float32Array(heights.length*6)
    const faces=new Uint16Array(n*n*6)
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)heights[j*stride+i]=height(i*step-1.8,j*step-1.8)
    // Build asymmetric, overlapping fir boughs once in world coordinates.
    const forest=[]
    function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    function fir(x,y,z,h){
      const tint=.68+.78*rand(),width=h*(.17+.115*rand())
      const sides=h>.09?7:5
      const phase=rand()*6.28
      function put(x,y,z,l,frost){
        const c=l*tint
        forest.push(x,y,z,.044+c*.14+frost,.09+c*.245+frost*1.12,.095+c*.183+frost*1.32)
      }
      for(let b=0;b<3;b++){
        const r=width*(1-.23*b),base=y+h*(b*.24-.11),tip=y+h*(.53+b*.235)
        for(let i=0;i<sides;i++){
          const a=phase+i*6.283185/sides,beta=a+6.283185/sides
          const light=.37+.5*Math.max(0,-Math.cos(a))+.14*rand()
          const frost=rand()<.42?.21*light:0
          put(x,tip,z,light+.16,frost+.035)
          put(x+r*Math.cos(a),base+h*rand()*.1,z+r*Math.sin(a),light,frost)
          put(x+r*Math.cos(beta),base+h*rand()*.1,z+r*Math.sin(beta),light*.74,0)
        }
      }
    }
    let f=0
    for(let j=0;j<=n;j++){
      let horizon=-5
      for(let i=0;i<=n;i++){
        const k=j*stride+i,x=i*step-1.8,z=j*step-1.8,y=heights[k]
        const dx=(heights[k-(i>0)]-heights[k+(i<n)])/(2*step)
        const dz=(heights[k-stride*(j>0)]-heights[k+stride*(j<n)])/(2*step)
        const up=1/Math.hypot(dx,1,dz)
        const light=Math.max(0,(-dx+.44+.12*dz)*up*.9)
        horizon=Math.max(y,horizon-.44*step)
        const sun=light*Math.max(0,1-(horizon-y)*32)
        const snow=Math.min(1,Math.max(0,(up*.68+.51*y+.095*noise(x*32,z*34)-.897)*9))
        const ao=.48+.34*up+.18*Math.max(0,dz*up)
        const rock=ao*(.31+.69*snow)
        const p=k*6
        vertices[p]=x;vertices[p+1]=y;vertices[p+2]=z
        vertices[p+3]=rock*(.51+sun*.86)+sun*.15
        vertices[p+4]=rock*(.69+sun*.51)+sun*.08
        vertices[p+5]=rock*(.94+sun*.15)
        if(z>.89 && y<1.12 && x>-1.45 && x<.88){
          const grove=noise(5*x,7*z)
          const shade=.55+.3*sun+.13*grove
          vertices[p+3]=.145*shade;vertices[p+4]=.255*shade;vertices[p+5]=.265*shade
          if(z>1.13 && z<1.64 && up>.58 && rand()<.115+.125*grove){
            const h=(.031+.085*rand()**2)*(.84+.7*(z-.89)+.32*grove)
            fir(x+step*(rand()-.5),y-.009,z+step*(rand()-.5),h)
          }
        }
        // Exclude back faces of the massif beyond all camera positions.
        if(i<n&&j<n&&z> -1.52&&x<1.37){
          faces[f++]=k;faces[f++]=k+1;faces[f++]=k+stride
          faces[f++]=k+1;faces[f++]=k+stride+1;faces[f++]=k+stride
        }
      }
    }
    return {vertices,faces:faces.subarray(0,f),trees:new Float32Array(forest)}
  }
  function renderer(canvas){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,powerPreference:'low-power'})
    if(!gl)return
    const program=gl.createProgram()
    function compile(type,src){
      const shader=gl.createShader(type)
      gl.shaderSource(shader,src);gl.compileShader(shader)
      gl.attachShader(program,shader);gl.deleteShader(shader)
    }
    compile(gl.VERTEX_SHADER,`
      attribute vec3 position,albedo;
      uniform float travel;
      varying vec3 color;
      varying vec3 point;
      void main(){
        float a=travel*.19-.06;
        float x=position.x*cos(a)-position.z*sin(a);
        float z=position.x*sin(a)+position.z*cos(a);
        float d=4.-z-.22*travel;
        float y=position.y-1.10-.09*travel;
        gl_Position=vec4(3.35*x+(.41-.18*travel)*d,2.14*y+(.07+.19*travel)*d,d-4.,d);
        color=albedo;
        point=position;
      }`)
    compile(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D rock;
      uniform bool conifer;
      varying vec3 color;
      varying vec3 point;
      void main(){
        if(conifer){
          vec2 needles=texture2D(rock,vec2(point.x+point.z,point.y)*vec2(.56,1.24)).rg;
          if(needles.r<.23)discard;
          gl_FragColor=vec4(color*(.53+.9*needles.g),1.);
          return;
        }
        vec2 uv=vec2(point.x+.25*point.z,point.y-.28*point.x+.14*point.z);
        vec2 chip=texture2D(rock,uv*vec2(.73,1.35)).rg-.5;
        float strata=texture2D(rock,uv*vec2(.26,.64)+.014*chip).r;
        float crack=texture2D(rock,uv*vec2(.42,.18)+.009*chip).g;
        float detail=chip.r*.38+chip.g*.19+(strata-.5)*.49+(crack-.5)*.43;
        float frost=smoothstep(.67,.84,point.y*.25+color.b*.56+detail*.48);
        vec3 c=color*(.98+detail)+frost*vec3(.125,.13,.14);
        c-=max(c-.86,0.)*.65;
        c+=frost*vec3(.032,.009,0.);
        float haze=smoothstep(-.4,1.6,-point.z);
        c=mix(c,vec3(.46,.61,.8),haze*.7);
        gl_FragColor=vec4(c,1.);
      }`)
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return
    gl.useProgram(program)
    const {vertices,faces,trees}=terrain()
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength+trees.byteLength,gl.STATIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices)
    gl.bufferSubData(gl.ARRAY_BUFFER,vertices.byteLength,trees)
    const conifer=gl.getUniformLocation(program,'conifer')
    const firstTree=vertices.length/6,treeCount=trees.length/6,faceCount=faces.length
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW)
    for(const [name,offset] of [['position',0],['albedo',12]]){
      const slot=gl.getAttribLocation(program,name)
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot,3,gl.FLOAT,false,24,offset)
    }
    const travel=gl.getUniformLocation(program,'travel')
    // A repeatable microrelief map with mipmaps keeps fine strata stable during motion.
    const texture=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,texture)
    let seed=21
    const pixels=Uint8Array.from({length:256*256*4},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      return seed>>>24
    })
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.enable(gl.DEPTH_TEST)
    return t=>{
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.uniform1f(travel,t)
      gl.uniform1i(conifer,1)
      gl.drawArrays(gl.TRIANGLES,firstTree,treeCount)
      gl.uniform1i(conifer,0)
      gl.drawElements(gl.TRIANGLES,faceCount,gl.UNSIGNED_SHORT,0)
    }
  }
  const layer=document.createElement('div'),canvas=document.createElement('canvas')
  layer.className='summit-object';layer.setAttribute('aria-hidden','true')
  layer.append(canvas);today.before(layer)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let draw,queued=false,last=-1,failed=false
  let frameTime=0,veil=-1
  function paint(now){
    queued=false
    if(document.hidden||root.dataset.orbit!=='0'||root.dataset.theme==='light'||today.classList.contains('hide'))return
    const contrast=Math.min(1,Math.max(0,(scrollY-55)/120))
    if(contrast!==veil){layer.style.setProperty('--reading-veil',String(.36*contrast));veil=contrast}
    if(failed)return
    const w=layer.clientWidth
    if(!w)return
    try{
      if(!draw)draw=renderer(canvas)
      if(!draw){failed=true;return}
      const width=Math.min(1440,Math.round(w*Math.max(2,devicePixelRatio)))
      if(canvas.width!==width){canvas.width=width;canvas.height=Math.round(width*1.56);last=-1}
      const u=still.matches?0:Math.min(1,Math.max(0,scrollY/Math.max(1,innerHeight*.72)))
      const target=u*(2-u)
      // Time-based damping, independent of display refresh rate. Sleep once settled.
      if(target===last)return
      const dt=Math.min(85,Math.max(1,now-frameTime))
      frameTime=now
      let t=last<0||still.matches?target:last+(target-last)*(1-Math.exp(-dt/48))
      if(Math.abs(target-t)<.0008)t=target
      else schedule()
      draw(t);last=t
      layer.classList.add('rendered')
    }catch(_){failed=true;layer.classList.remove('rendered')}
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(paint)}}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;layer.classList.remove('rendered')})
  canvas.addEventListener('webglcontextrestored',()=>{failed=false;draw=null;last=-1;schedule()})
  addEventListener('scroll',schedule,{passive:true})
  addEventListener('resize',schedule)
  addEventListener('pageshow',schedule)
  document.addEventListener('visibilitychange',schedule)
  still.addEventListener?.('change',schedule)
  const watch=new MutationObserver(schedule)
  watch.observe(root,{attributes:true,attributeFilter:['data-orbit','data-theme','class']})
  watch.observe(today,{attributes:true,attributeFilter:['class']})
  if(window.ResizeObserver)new ResizeObserver(schedule).observe(layer)
  schedule()
})()
