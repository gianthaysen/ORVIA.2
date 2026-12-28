// ORVIA Basecamp · Raumansicht (WebGL 2)
// Zeigt fertig gerechnete 360°-Bilder aus Blender. Beim Gehen wird das Bild auf die gespeicherte Tiefe
// gelegt, dadurch verschieben sich Vorder- und Hintergrund richtig. Kein Zugriff auf App-Daten.
export function supported(){try{const c=document.createElement('canvas');return !!c.getContext('webgl2')}catch{return false}}

const KOPF=`#version 300 es
precision highp float;precision highp sampler2D;
const float PI=3.14159265359;
uniform sampler2D bild,tiefe,maske;uniform vec2 gr;uniform float zeit,wahl,glut,deck,zug,heben;uniform vec4 feuer[2];uniform vec3 auge,ort;
vec2 ab(vec3 d){return vec2(atan(d.x,d.y)/(2.*PI)+.5,acos(clamp(d.z,-1.,1.))/PI);}
vec3 kub(vec2 u){vec2 s=u*gr-.5,f=fract(s);s=floor(s)+.5;vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),w=b+c,m=(s+c/w)/gr,l=(s-1.)/gr,r=(s+2.)/gr;
 vec4 q=vec4(texture(bild,vec2(m.x,l.y)).rgb,1.)*w.x*a.y+vec4(texture(bild,vec2(l.x,m.y)).rgb,1.)*a.x*w.y+vec4(texture(bild,m).rgb,1.)*w.x*w.y+vec4(texture(bild,vec2(r.x,m.y)).rgb,1.)*e.x*w.y+vec4(texture(bild,vec2(m.x,r.y)).rgb,1.)*w.x*e.y;return q.rgb/q.a;}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float rau(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*rau(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
// Flammen: senkrechte Fläche zur Kamera, verdeckt durch die gespeicherte Tiefe
vec3 brand(vec3 o,vec3 d,vec4 f,float weit){
 vec3 z=f.xyz-o;float e=length(z.xy);if(f.w<=0.||e>30.)return vec3(0);vec2 n=z.xy/e;float t=e/max(dot(d.xy,n),.001);if(dot(d.xy,n)<.2||t>weit+.35)return vec3(0);
 vec3 p=o+d*t-f.xyz;float x=dot(p.xy,vec2(n.y,-n.x))/f.w,y=p.z/(f.w*1.55);if(abs(x)>1.||y<-.04||y>1.1)return vec3(0);
 // drei versetzte Zungen, Rauschen steigt auf und zieht die Spitzen seitlich
 float zug=(fbm(vec2(x*1.5+3.,y*1.6-zeit*1.1))-.5)*.62*y,X=x+zug,form=0.,hell=0.;
 for(int i=0;i<3;i++){float k=float(i),m=(k-1.)*.38+.07*sin(zeit*.9+k*2.1),w=.56-.08*abs(k-1.),h=(.66+.34*(1.-abs(k-1.)))*(.66+.38*rau(vec2(zeit*1.7+k*9.,k*4.)));float v=y/h,a=abs(X-m)/(w*(1.-v*.82)*(.42+1.05*sqrt(max(v+.03,0.)))+.001);
  float g=(1.-smoothstep(.45,1.0,a+1.1*(fbm(vec2(X*4.+k*7.,y*3.4-zeit*2.4))-.47)*(.35+v)))*(1.-smoothstep(.40,1.0,v+.5*(fbm(vec2(X*3.+k*5.,y*2.6-zeit*2.9))-.5)));form=1.-(1.-form)*(1.-g*.86);hell=max(hell,g*(1.-v*.75)*(1.-a*.55));}
 form*=smoothstep(-.04,.10,y)*(.62+.62*fbm(vec2(X*2.6,y*1.9-zeit*2.)));
 return form*mix(vec3(.95,.26,.03),vec3(1.,.83,.42),smoothstep(.12,.70,hell))*(.80+.35*hell);}
float gew(vec2 u){vec2 g=vec2(textureSize(maske,0)),s=u*g-.5,f=fract(s);s=(floor(s)+.5)/g;vec2 e=1./g;f=f*f*(3.-2.*f);
 vec4 m=step(abs(vec4(texture(maske,s).r,texture(maske,s+vec2(e.x,0)).r,texture(maske,s+vec2(0,e.y)).r,texture(maske,s+e).r)*6.375-wahl),vec4(.3));return mix(mix(m.x,m.y,f.x),mix(m.z,m.w,f.x),f.y);}
// Schatten anheben, helle Flächen bleiben unverändert. Feines Rauschen gegen Farbstufen.
vec3 hebe(vec3 c){float L=max(c.r,max(c.g,c.b));c*=1.+heben*(1.-smoothstep(0.,.62,L));return c+(hash(gl_FragCoord.xy*.013)-.5)/255.;}
vec3 farbe(vec3 d,float scharf){
 vec2 u=ab(d);vec3 c=scharf>.5?kub(u):texture(bild,u).rgb;float w=texture(tiefe,u).r;
 vec3 g=brand(ort,d,feuer[0],w)+brand(ort,d,feuer[1],w);c=1.-(1.-c)*(1.-clamp(g,0.,1.));
 if(glut>.001){float s=0.;vec2 e=vec2(.0010,.0020)*zug;for(int i=0;i<12;i++){float a=float(i)*.5236;s+=gew(u+vec2(cos(a),sin(a))*e*(i%2==0?1.:.55));}s/=12.;float innen=gew(u);
  c+=vec3(1.,.80,.50)*glut*(s*(1.-s)*2.2+innen*.055);}
 return c;}
`
const V1=`#version 300 es
in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,0,1);}`
const F1=KOPF+`in vec2 q;out vec4 aus;uniform vec3 rechts,hoch,vor;uniform vec2 linse;uniform sampler2D davor;uniform float misch;
void main(){vec3 d=normalize(vor+rechts*q.x*linse.x+hoch*q.y*linse.y);vec3 c=farbe(d,1.);if(misch<1.)c=mix(texture(davor,ab(d)).rgb,c,misch);
 c=hebe(c);c*=1.-.10*dot(q,q)*.5;aus=vec4(c*deck,1);}`
const V2=`#version 300 es
precision highp float;in vec2 g;uniform sampler2D tiefe;uniform vec3 auge,ort,rechts,hoch,vor;uniform vec2 linse;out vec3 r;
void main(){float a=(g.x-.5)*6.28318531,e=g.y*3.14159265;vec3 d=vec3(sin(a)*sin(e),cos(a)*sin(e),cos(e));float w=min(textureLod(tiefe,vec2(g.x,clamp(g.y,.002,.998)),0.).r,90.);r=d*w;vec3 k=r+ort-auge;
 float z=dot(k,vor);gl_Position=vec4(dot(k,rechts)/linse.x,dot(k,hoch)/linse.y,z-.05,z);}`
const F2=KOPF+`in vec3 r;out vec4 aus;uniform vec2 schirm;uniform float echt;uniform vec3 rechts,hoch,vor;void main(){float w=length(r);if(echt>.5){float k=texture(tiefe,ab(r/w)).r;if(abs(min(k,90.)-w)>.03+w*.045)discard;}vec2 q=gl_FragCoord.xy/schirm*2.-1.;vec3 c=hebe(farbe(normalize(r),0.));c*=1.-.10*dot(q,q)*.5;aus=vec4(c,deck);}`

const gang=(w)=>w.ein&&w.aus?weich(w.t):w.ein?w.t*w.t*(2-w.t):w.aus?1-(1-w.t)*(1-w.t)*(1+w.t):w.t
const klemm=(v,a,b)=>Math.max(a,Math.min(b,v)),TAU=Math.PI*2,weich=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,wickel=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI

export class Raum{
  // pfad: Ordner mit welt.json · rueck: {gegenstand,weg,bewegt,fehler}
  constructor(canvas,welt,pfad,rueck={}){
    this.c=canvas;this.welt=welt;this.pfad=pfad;this.rueck=rueck;this.lager=new Map();this.yaw=0;this.pitch=0;this.fov=1;this.vy=0;this.vp=0;this.wahl=0;this.glut=0;this.zGlut=0;this.misch=1;this.t0=performance.now();this.bilder=[];this.aktiv=false;this.hoechst=Math.min(3,devicePixelRatio||1);this.stufe=1
    this.ruhig=matchMedia('(prefers-reduced-motion: reduce)');this.gl=null;this.#start()
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.verloren=true})
    canvas.addEventListener('webglcontextrestored',()=>{this.verloren=false;this.lager.clear();this.#start();const n=this.ort,l=this.licht;this.ort=null;this.oeffne(n,l)})
    this.#gesten()
  }
  #start(){
    const gl=this.gl=this.c.getContext('webgl2',{alpha:false,antialias:false,depth:true,powerPreference:'high-performance',desynchronized:false});if(!gl)throw Error('WebGL 2 fehlt')
    const bau=(v,f)=>{const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
      gl.bindAttribLocation(p,0,'p');gl.bindAttribLocation(p,0,'g');gl.linkProgram(p);const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return {p,u}}
    this.flach=bau(V1,F1);this.gang=bau(V2,F2)
    const puffer=(d,t=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b}
    this.vF=gl.createVertexArray();gl.bindVertexArray(this.vF);puffer(new Float32Array([-1,-1,3,-1,-1,3]));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
    const W=512,H=256,P=new Float32Array((W+1)*(H+1)*2),I=new Uint32Array(W*H*6);let k=0;for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){P[k++]=i/W;P[k++]=j/H}k=0;for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=j*(W+1)+i,b=a+W+1;I.set([a,b,a+1,a+1,b,b+1],k);k+=6}
    this.vG=gl.createVertexArray();gl.bindVertexArray(this.vG);puffer(P);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);puffer(I,gl.ELEMENT_ARRAY_BUFFER);this.nG=I.length;gl.bindVertexArray(null)
  }
  #tex(filter,wrap=true){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const [a,b] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);return t}
  async #datei(f){const r=await fetch(this.pfad+f);if(!r.ok)throw Error(f+' '+r.status);return r}
  async #dekodiere(b){try{return await createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}catch{return createImageBitmap(b)}}
  // Geometrie, Maske und Vorschaubild eines Standpunkts (zusammen etwa 380 KB)
  #grund(n,l){const s=n+'/'+l;let e=this.lager.get(s);if(e)return e.bereit;e={n,l,bild:null,vor:null};this.lager.set(s,e)
    return e.bereit=(async()=>{const gl=this.gl,[g,v]=await Promise.all([this.#datei(n+'/raum.bin').then(r=>r.arrayBuffer()),this.#datei(`${n}/${l}/klein.webp`).then(r=>r.blob()).then(b=>this.#dekodiere(b))]),d=new Uint16Array(g,0,512*256),m=await this.#dekodiere(new Blob([new Uint8Array(g,262144)],{type:'image/png'}))
      e.tiefe=this.#tex(gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.R16F,512,256,0,gl.RED,gl.HALF_FLOAT,d);e.maske=this.#tex(gl.NEAREST);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,m)
      const c=new OffscreenCanvas(m.width,m.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(m,0,0);const q=x.getImageData(0,0,m.width,m.height).data;e.m=new Uint8Array(m.width*m.height);for(let i=0;i<e.m.length;i++)e.m[i]=Math.round(q[i*4]/40);e.mw=m.width;e.mh=m.height
      e.vor=this.#tex(gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,v);e.vg=[v.width,v.height];return e})().catch(x=>{this.lager.delete(s);throw x})}
  // Volle Auflösung in acht Kacheln, je Bild höchstens eine Übertragung an die Grafikeinheit
  async #voll(e){if(e.bild||e.laedt)return e.laedt;return e.laedt=(async()=>{const gl=this.gl,[w,h]=this.welt.groesse,t=this.#tex(gl.LINEAR);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);const K=w/4,g=await (await this.#datei(`${e.n}/${e.l}/voll.bin`)).arrayBuffer(),L=new Uint32Array(g,0,8);let o=32;const Q=[...L].map(n=>new Blob([new Uint8Array(g,(o+=n)-n,n)],{type:'image/webp'}))
      await Promise.all([...Array(8).keys()].map(async i=>{const b=await this.#dekodiere(Q[i]);await new Promise(r=>{this.bilder.push(()=>{if(!gl.isContextLost()){gl.bindTexture(gl.TEXTURE_2D,t);gl.texSubImage2D(gl.TEXTURE_2D,0,i%4*K,(i>>2)*K,gl.RGBA,gl.UNSIGNED_BYTE,b)}b.close();r()});this.wecke()})}))
      e.bild=t;e.bg=[w,h];if(this.lager.get(e.n+'/'+e.l)!==e){gl.deleteTexture(t);e.bild=null;return}if(this.jetzt===e&&!this.weg){this.misch=0;this.wecke()}this.rueck.scharf?.(e.n)})().finally(()=>e.laedt=null)}
  #raeume(behalte){const gl=this.gl;for(const [k,e] of this.lager)if(!behalte.includes(e)&&e.vor){if(e.bild){gl.deleteTexture(e.bild);e.bild=null}if(e.laedt||this.lager.size>behalte.length+4){for(const t of [e.vor,e.tiefe,e.maske])gl.deleteTexture(t);this.lager.delete(k)}}}
  async oeffne(n,l,blick){const e=await this.#grund(n,l);this.jetzt=e;this.ort=n;this.licht=l;this.pos=this.welt.orte[n].pos;if(blick!==false){this.yaw=(blick??this.welt.orte[n].blick)*Math.PI/180;this.pitch=0}this.misch=1;this.#raeume([e]);this.wecke();this.rueck.ort?.(n);this.#voll(e).catch(x=>this.rueck.fehler?.(x));return e}
  async licht_(l){if(l===this.licht)return;const n=this.ort;if(!n){this.licht=l;return}await this.oeffne(n,l,false)}
  /** Zu einem verbundenen Standpunkt gehen */
  route(von,nach){const Q=[[von]],S=new Set([von]);while(Q.length){const r=Q.shift(),k=r[r.length-1];if(k===nach)return r.slice(1);for(const z of this.welt.orte[k]?.wege||[])if(!S.has(z)){S.add(z);Q.push([...r,z])}}return [nach]}
  async geh(n,opt={}){if(this.weg||this.reise||n===this.ort||!this.welt.orte[n])return false;const R=this.route(this.ort,n);this.reise=true;try{for(let i=0;i<R.length;i++)if(!await this.#etappe(R[i],i===R.length-1?opt:{},i>0,i<R.length-1,R[i+1]))return false;return true}finally{this.reise=false}}
  async #etappe(n,opt,fliegt,weiter,dann){if(dann)this.#grund(dann,this.licht).catch(()=>{});const a=this.jetzt,b=await this.#grund(n,this.licht);if(this.weg||this.jetzt!==a)return false;const Z=this.welt.orte[n],voll=weiter?0:this.#voll(b).catch(x=>this.rueck.fehler?.(x))
    if(!fliegt)this.waehle(0);this.vy=this.vp=0;const p=this.welt.orte[this.ort].pos,q=Z.pos,m=Math.hypot(q[0]-p[0],q[1]-p[1]),y1=opt.blick!=null?opt.blick*Math.PI/180:opt.halte?this.yaw:Math.atan2(q[0]-p[0],q[1]-p[1])
    const dy=wickel(y1-this.yaw);this.weg={a,b,n,p,q,y0:this.yaw,dy,p0:this.pitch,f0:this.fov,t:0,ein:!fliegt,aus:!weiter,ms:this.ruhig.matches?1:klemm(600+m*200,1000,2000)*(fliegt||weiter?.8:1)};this.rueck.weg?.(n);this.wecke();return new Promise(r=>{this.weg.fertig=()=>r(true);this.weg.nein=()=>r(false)})}
  /** Gegenstand hervorheben und heranholen */
  waehle(id,ziel){if(!id){this.zGlut=0;if(this.zoom){this.zoom={y0:this.yaw,dy:0,p0:this.pitch,p1:klemm(this.pitch,-.5,.5),f0:this.fov,f1:1,t:0,ms:520};this.wecke()}return}
    this.wahl=id;this.zGlut=1;const z=ziel||this.mitte(id);if(z)this.zoom={y0:this.yaw,dy:wickel(z.yaw-this.yaw),p0:this.pitch,p1:klemm(z.pitch-z.hoehe*.25-.10,-.9,.9),f0:this.fov,f1:klemm(z.breite*1.35/1.05,.55,.95),t:0,ms:this.ruhig.matches?1:820};this.wecke()}
  mitte(id){return this.welt.orte[this.ort]?.gegenstaende?.[id]||null}
  linse(){const a=this.c.width/this.c.height;return a<1?[.56*this.fov,.56*this.fov/a]:[.62*this.fov*a/Math.max(a,1.2)*Math.min(a,1.9)/1.2,.62*this.fov*a/Math.max(a,1.2)*Math.min(a,1.9)/1.2/a]}
  achsen(y=this.yaw,p=this.pitch){const cy=Math.cos(y),sy=Math.sin(y),cp=Math.cos(p),sp=Math.sin(p);return {vor:[sy*cp,cy*cp,sp],rechts:[cy,-sy,0],hoch:[-sy*sp,-cy*sp,cp]}}
  /** Richtung oder Raumpunkt → Bildschirm in CSS-Pixeln */
  projiziere(d){const {vor,rechts,hoch}=this.achsen(),l=this.linse(),s=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],z=s(d,vor);if(z<=.05)return null;const b=this.c.getBoundingClientRect();return {x:(s(d,rechts)/z/l[0]*.5+.5)*b.width,y:(.5-s(d,hoch)/z/l[1]*.5)*b.height}}
  strahl(x,y){const b=this.c.getBoundingClientRect(),l=this.linse(),{vor,rechts,hoch}=this.achsen(),u=((x-b.left)/b.width*2-1)*l[0],v=(1-(y-b.top)/b.height*2)*l[1],d=[0,1,2].map(i=>vor[i]+rechts[i]*u+hoch[i]*v),n=Math.hypot(...d);return d.map(q=>q/n)}
  // Kleine Gegenstände sollen auch neben dem Finger treffen: nächster Treffer im Umkreis
  treffer(x,y){const e=this.jetzt;if(!e?.m)return 0;const d=this.strahl(x,y),u=Math.floor((Math.atan2(d[0],d[1])/TAU+.5)*e.mw),v=Math.floor(Math.acos(klemm(d[2],-1,1))/Math.PI*e.mh),R=Math.round(22/this.c.clientWidth*2*this.linse()[0]/TAU*e.mw);let g=0,w=1e9
    for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const q=i*i+j*j;if(q<w&&q<=R*R){const m=e.m[klemm(v+j,0,e.mh-1)*e.mw+((u+i)%e.mw+e.mw)%e.mw];if(m&&this.mitte(m)){g=m;w=q}}}return g}
  #gesten(){const c=this.c,F=new Map();let weg=0,zeit=0,spann=0,ly=0,lp=0,lt=0
    c.addEventListener('pointerdown',e=>{F.set(e.pointerId,[e.clientX,e.clientY]);try{c.setPointerCapture(e.pointerId)}catch{}this.greift=true;this.vy=this.vp=0;weg=0;zeit=performance.now();lt=zeit;if(F.size===2){const [a,b]=[...F.values()];spann=Math.hypot(a[0]-b[0],a[1]-b[1])}if(this.zoom&&this.zoom.t<1)this.zoom.t=1})
    c.addEventListener('pointermove',e=>{const o=F.get(e.pointerId);if(!o)return;const dx=e.clientX-o[0],dy=e.clientY-o[1];F.set(e.pointerId,[e.clientX,e.clientY]);if(this.weg)return
      if(F.size===2){const [a,b]=[...F.values()],s=Math.hypot(a[0]-b[0],a[1]-b[1]);if(spann)this.fov=klemm(this.fov*spann/s,.42,1.18);spann=s;weg=99;this.wecke();return}
      weg+=Math.abs(dx)+Math.abs(dy);if(weg<6)return;const k=2*this.linse()[0]/c.clientWidth,n=performance.now(),dt=Math.max(4,n-lt);lt=n;this.yaw-=dx*k*.92;this.pitch=klemm(this.pitch+dy*k*.92,-1.15,1.2);ly=-dx*k*.92/dt;lp=dy*k*.92/dt;this.vy=this.vy*.6+ly*.4;this.vp=this.vp*.6+lp*.4;this.rueck.bewegt?.();this.wecke()})
    const los=e=>{if(!F.delete(e.pointerId))return;spann=0;if(F.size)return;this.greift=false;const n=performance.now();if(n-lt>70||this.ruhig.matches)this.vy=this.vp=0;if(e.type==='pointerup'&&weg<8&&n-zeit<450&&!this.weg)this.rueck.tippen?.(e.clientX,e.clientY,this.treffer(e.clientX,e.clientY));this.wecke()}
    c.addEventListener('pointerup',los);c.addEventListener('pointercancel',los)
    c.addEventListener('wheel',e=>{e.preventDefault();this.fov=klemm(this.fov*(1+e.deltaY*.0012),.42,1.18);this.wecke()},{passive:false})
    c.addEventListener('keydown',e=>{const k={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];if(!k)return;e.preventDefault();this.yaw+=k[0];this.pitch=klemm(this.pitch+k[1],-1.15,1.2);this.rueck.bewegt?.();this.wecke()})}
  an(){if(this.aktiv)return;this.aktiv=true;this.letzt=0;this.wecke()}
  aus(){this.aktiv=false;cancelAnimationFrame(this.raf);this.raf=0}
  /** Grafikspeicher freigeben. Beim nächsten Öffnen wird neu geladen. */
  leeren(){this.aus();const gl=this.gl,q=this.weg;this.weg=null;this.zoom=null;this.bilder.length=0;q?.nein();for(const e of this.lager.values())for(const t of [e.bild,e.vor,e.tiefe,e.maske])if(t)gl.deleteTexture(t);this.lager.clear();const n=this.ort,l=this.licht;this.jetzt=null;this.schlaf={n,l};this.c.width=this.c.height=1}
  async wach(){if(!this.schlaf)return;const {n,l}=this.schlaf;this.schlaf=null;await this.oeffne(n,this.licht||l,false)}
  wecke(){this.schmutz=true;if(this.aktiv&&!this.raf)this.raf=requestAnimationFrame(t=>this.#takt(t))}
  #groesse(){const s=this.weg?Math.min(this.hoechst,1.7):this.hoechst*this.stufe,w=Math.max(2,Math.round(this.c.clientWidth*s)),h=Math.max(2,Math.round(this.c.clientHeight*s));if(this.c.width!==w||this.c.height!==h){this.c.width=w;this.c.height=h;this.schmutz=true}}
  #feuerSicht(){const o=this.pos,{vor}=this.achsen();return (this.welt.feuer||[]).some(f=>{const z=[f[0]-o[0],f[1]-o[1],f[2]+.3-o[2]],n=Math.hypot(...z);return n<14&&(z[0]*vor[0]+z[1]*vor[1]+z[2]*vor[2])/n>.62&&(f[4]||[]).includes(this.ort)})}
  #takt(t){this.raf=0;if(!this.aktiv||this.verloren)return;const dt=this.letzt?Math.min(50,t-this.letzt):16.7;this.letzt=t;let weiter=false
    const laden=this.bilder.shift();if(laden){laden();weiter=true}
    if(!this.jetzt){if(weiter||this.bilder.length)this.wecke();return}
    if(!this.greift&&!this.weg&&(Math.abs(this.vy)>2e-6||Math.abs(this.vp)>2e-6)){this.yaw+=this.vy*dt;this.pitch=klemm(this.pitch+this.vp*dt,-1.15,1.2);const k=Math.pow(.9955,dt);this.vy*=k;this.vp*=k;weiter=true;this.schmutz=true}
    if(this.zoom){const z=this.zoom;z.t=Math.min(1,z.t+dt/z.ms);const e=weich(z.t);if(z.t<1||!z.ende){this.yaw=z.y0+z.dy*e;this.pitch=z.p0+(z.p1-z.p0)*e;this.fov=z.f0+(z.f1-z.f0)*e;z.ende=z.t>=1;weiter=true;this.schmutz=true}if(z.ende&&z.f1===1&&!this.zGlut)this.zoom=null}
    if(this.glut!==this.zGlut){const d=dt/420;this.glut=this.zGlut>this.glut?Math.min(1,this.glut+d):Math.max(0,this.glut-d);weiter=true;this.schmutz=true}
    if(this.misch<1){this.misch=Math.min(1,this.misch+dt/360);weiter=true;this.schmutz=true}
    if(this.weg){const w=this.weg;w.t=Math.min(1,w.t+dt/w.ms);this.schmutz=weiter=true;const e=gang(w);this.yaw=w.y0+w.dy*weich(Math.min(1,w.t*1.25));this.pitch=w.p0*(1-e);this.fov=w.f0+(1-w.f0)*e
      if(w.t>=1){this.weg=null;this.jetzt=w.b;this.ort=w.n;this.pos=w.q;this.misch=1;this.#raeume([w.b]);if(w.aus)this.rueck.ort?.(w.n);w.fertig?.()}}
    const feuer=!this.weg&&!this.ruhig.matches&&this.#feuerSicht();if(feuer&&!weiter&&t-(this.letztesFeuer||0)<30){this.raf=requestAnimationFrame(q=>this.#takt(q));return}
    this.#groesse();if(this.schmutz||feuer){this.schmutz=false;this.letztesFeuer=t;this.#zeichne(t);this.rueck.bild?.()}
    if(weiter||feuer||this.bilder.length||this.schmutz)this.raf=this.raf||requestAnimationFrame(q=>this.#takt(q));else this.letzt=0}
  #setz(o,e,ort,t,scharf){const gl=this.gl,u=o.u,A=this.achsen(),bind=(i,x,n)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x);gl.uniform1i(u[n],i)};gl.useProgram(o.p);bind(0,scharf&&e.bild||e.vor,'bild');bind(1,e.tiefe,'tiefe');bind(2,e.maske,'maske')
    gl.uniform2fv(u.gr,scharf&&e.bild?e.bg:e.vg);gl.uniform1f(u.zeit,this.ruhig.matches?3:(t-this.t0)/1000%600);gl.uniform1f(u.wahl,this.wahl);gl.uniform1f(u.glut,this.glut);gl.uniform1f(u.zug,this.fov);gl.uniform1f(u.deck,1);gl.uniform1f(u.heben,this.welt.heben?.[e.l]||0)
    const F=new Float32Array(8);(this.welt.feuer||[]).slice(0,2).forEach((f,i)=>F.set((f[4]||[]).includes(e.n)?f.slice(0,4):[0,0,0,0],i*4));gl.uniform4fv(u.feuer,F);gl.uniform3fv(u.ort,ort);gl.uniform3fv(u.rechts,A.rechts);gl.uniform3fv(u.hoch,A.hoch);gl.uniform3fv(u.vor,A.vor);gl.uniform2fv(u.linse,this.linse());return bind}
  #zeichne(t){const gl=this.gl;gl.viewport(0,0,this.c.width,this.c.height)
    if(!this.weg){const e=this.jetzt;gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(this.vF);const b=this.#setz(this.flach,e,this.pos,t,true);b(3,e.vor,'davor');gl.uniform1f(this.flach.u.misch,e.bild?this.misch:1);gl.drawArrays(gl.TRIANGLES,0,3);return}
    const w=this.weg,e=gang(w),o=[0,1,2].map(i=>w.p[i]+(w.q[i]-w.p[i])*e);o[2]+=Math.sin(e*Math.PI*Math.round(Math.hypot(w.q[0]-w.p[0],w.q[1]-w.p[1])/1.5))*.012
    gl.bindVertexArray(this.vG);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.02,.02,.025,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    // Reihenfolge: gedehntes Startbild als Untergrund, echtes Zielbild, darüber echtes Startbild, das ausblendet
    const mal=(k,ort,a,echt)=>{this.#setz(this.gang,k,ort,t,true);const u=this.gang.u;gl.uniform3fv(u.auge,o);gl.uniform2f(u.schirm,this.c.width,this.c.height);gl.uniform1f(u.deck,a);gl.uniform1f(u.echt,echt);gl.clear(gl.DEPTH_BUFFER_BIT);if(a<1){gl.colorMask(false,false,false,false);gl.drawElements(gl.TRIANGLES,this.nG,gl.UNSIGNED_INT,0);gl.colorMask(true,true,true,true);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}gl.drawElements(gl.TRIANGLES,this.nG,gl.UNSIGNED_INT,0);gl.disable(gl.BLEND)}
    const s=klemm((e-.22)/.5,0,1),m=s*s*(3-2*s);if(e<.5)mal(w.a,w.p,1,0);else mal(w.b,w.q,1,0);if(m>0)mal(w.b,w.q,1,1);if(m<1)mal(w.a,w.p,1-m,1);gl.disable(gl.DEPTH_TEST)}
}
