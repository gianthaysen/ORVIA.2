// ORVIA Basecamp · Raumansicht (WebGL 2)
// Zeigt fertig gerechnete 360°-Bilder aus Blender. Beim Gehen wird das Bild auf die gespeicherte Tiefe
// gelegt, dadurch verschieben sich Vorder- und Hintergrund richtig. Kein Zugriff auf App-Daten.
// Fassung 2 (v8-541): Tiefe 1024×512, Objektmaske in 20er-Schritten (bis zwölf Gegenstände), Bilder 6144×3072 in
// feinen Streifen übertragen, Wege jederzeit umlenkbar, Medaillenwand als Fläche im Raum. Die Bilder liegen in
// einem eigenen Ordner (welt.json → ordner), alte und neue Dateien können sich deshalb nie mischen.
// v8-542: Zwei getrennte Bewegungen. geh(ort) wechselt direkt: ein Motiv im alten Bild trifft an derselben Bildstelle auf
// ein Motiv im neuen (welt.json → motive, wechsel). geh(ort,{tuer:true}) geht durch genau eine Tür in den Nachbarraum.
const GRUND=-.13;                                             // leicht gesenkter Blick: Leiste und Raumwahl verdecken unten rund ein Fünftel
export function supported(){try{const c=document.createElement('canvas');return !!c.getContext('webgl2')}catch{return false}}

const KOPF=`#version 300 es
precision highp float;precision highp sampler2D;
const float PI=3.14159265359;
uniform sampler2D bild,tiefe,tafel,davor;uniform float alt;uniform vec2 gr;uniform float zeit,glut,deck,heben,tafelAn;uniform vec3 tE,tR,tU;uniform vec4 fokus;uniform vec4 feuer[2];uniform vec3 auge,ort;
// Luft: x Flocken, y innen, z Staub, w Beschlag · zug: Versatz der drei Flockenebenen in Zellen · dunst: warme Quelle, rauch: Höhe, Deckung, Breite oben
uniform vec4 luft,dunst;uniform vec2 zug[3];uniform vec3 schein,rauch;float FREI=1.;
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
// Persönliche Medaillen: eine Ebene vor der leeren Wand, verdeckt durch die gespeicherte Tiefe
vec4 wand(vec3 o,vec3 d,float weit){vec3 n=cross(tR,tU);float t=dot(tE-o,n)/dot(d,n);if(t<=0.||t>weit+.16)return vec4(0);vec3 p=o+d*t-tE;vec2 u=vec2(dot(p,tR)/dot(tR,tR),dot(p,tU)/dot(tU,tU));if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec4(0);return texture(tafel,u);}
// Flocken auf Zylindern um den Standpunkt: nah wenige große, fern viele kleine. Jede Ebene endet an der gespeicherten Tiefe.
float flocken(vec3 d,float R,float zelle,float r,vec2 off,float dichte,float weit){if(R>weit||abs(d.z)>.88)return 0.;float n=floor(6.2831853*R/zelle),h=length(d.xy);vec2 p=vec2((atan(d.x,d.y)/6.2831853+.5)*n,-R*d.z/h/zelle)-off,i=floor(p),f=p-i-.5;i=vec2(mod(i.x,n),mod(i.y,128.));
 float z=hash(i+R);if(z>dichte)return 0.;f-=(vec2(hash(i+7.3),hash(i+3.1))-.5)*.56+.07*vec2(sin(zeit*1.3+z*60.),0.);f.y*=.82;float g=r/zelle*(.7+.6*hash(i+1.7));return (1.-smoothstep(g*.35,g,length(f)))*(.55+.45*hash(i+5.9));}
// Dampf: schmaler Faden über einer warmen Quelle, löst sich nach oben auf
float faden(vec3 o,vec3 d,float weit){vec3 z=dunst.xyz-o;float e=length(z.xy);if(dunst.w<=0.||e<.05)return 0.;vec2 n=z.xy/e;float k=dot(d.xy,n);if(k<.2)return 0.;float t=e/k;if(t>weit+.5)return 0.;vec3 p=o+d*t-dunst.xyz;float y=p.z/rauch.x;if(y<-.02||y>1.)return 0.;
 float x=dot(p.xy,vec2(n.y,-n.x)),w=mix(dunst.w,rauch.z,y);x+=(fbm(vec2(y*2.1-zeit*.16,1.7))-.47)*w*2.2*y;float q=exp(-x*x/(w*w));float s=fbm(vec2(x/w*1.1+4.,y*rauch.x*5.-zeit*.55));return q*smoothstep(-.02,.10,y)*(1.-smoothstep(.35,1.,y))*smoothstep(.25,.68,s)*rauch.y;}
vec3 atmo(vec3 c,vec3 d,float w){float a=0.;
 if(luft.w>0.&&w>16.){float m=0.;for(int i=0;i<8;i++){float q=float(i)*.7854;vec3 e=normalize(d+.075*(cos(q)*vec3(d.y,-d.x,0.)+sin(q)*vec3(0,0,1)));if(texture(tiefe,ab(e)).r<16.)m+=.125;}float b=smoothstep(.05,.5,m)*(.45+.75*fbm(d.xz*26.+d.yx*19.));c=mix(c,texture(davor,ab(d)).rgb*.92+schein*.07,clamp(b*luft.w,0.,.8));}
 if(luft.x>0.){bool in_=luft.y>.5;a=flocken(d,in_?17.:2.2,in_?1.05:.46,in_?.052:.021,zug[0],luft.x*.55,w)*(in_?.75:.62)+flocken(d,in_?28.:6.,in_?1.30:.80,in_?.072:.036,zug[1],luft.x*.75,w)*.72+flocken(d,in_?46.:15.,in_?1.75:1.35,in_?.095:.060,zug[2],luft.x*.9,w)*.58;}
 c=mix(c,schein,clamp(a*FREI,0.,.8));c=mix(c,schein*.92,faden(ort,d,w)*FREI);
 if(luft.z>0.){float L=smoothstep(.34,.80,max(c.r,max(c.g,c.b))),s=flocken(d,1.5,.30,.0036,vec2(zeit*.02,-zeit*.012),.10,w)+flocken(d,2.6,.42,.0052,vec2(-zeit*.014,zeit*.01),.12,w);c+=s*L*luft.z*vec3(1.,.86,.62)*FREI;}
 return c;}
// Schatten anheben, helle Flächen bleiben unverändert. Feines Rauschen gegen Farbstufen.
vec3 hebe(vec3 c){float L=max(c.r,max(c.g,c.b));c*=1.+heben*(1.-smoothstep(0.,.62,L));return c+(hash(gl_FragCoord.xy*.013)-.5)/255.;}
vec3 farbe(vec3 d,float scharf){
 vec2 u=ab(d);vec3 c=scharf>.5?kub(u):texture(bild,u).rgb;if(alt>0.)c=mix(c,texture(davor,u).rgb,alt);   /* Vorschau weicht dem scharfen Bild, Feuer und Medaillen bleiben */
float w=texture(tiefe,u).r;c=atmo(c,d,w);
 vec3 g=brand(ort,d,feuer[0],w)+brand(ort,d,feuer[1],w);c=1.-(1.-c)*(1.-clamp(g,0.,1.));
 if(tafelAn>0.){vec4 m=wand(ort,d,w);c=c*(1.-m.a)+m.rgb*tafelAn;}
 // Auswahl: der Gegenstand bekommt ruhiges, warmes Licht, die Umgebung tritt leicht zurück. Keine Umrisslinie.
 if(glut>.001){vec2 q=vec2(atan(d.x,d.y)-fokus.x,asin(clamp(d.z,-1.,1.))-fokus.y);q.x=q.x-2.*PI*floor(q.x/(2.*PI)+.5);float l=exp(-dot(q/fokus.zw,q/fokus.zw));c*=mix(vec3(1.),mix(vec3(.66),vec3(1.17,1.13,1.06),l),glut);}
 return c;}
`
const V1=`#version 300 es
in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,0,1);}`
const F1=KOPF+`in vec2 q;out vec4 aus;uniform vec3 rechts,hoch,vor;uniform vec2 linse;
uniform vec2 frei;float lese(float y){return smoothstep(frei.x-.14,frei.x+.04,y)*(1.-smoothstep(frei.y-.04,frei.y+.10,y));}
void main(){vec3 d=normalize(vor+rechts*q.x*linse.x+hoch*q.y*linse.y);FREI=lese(q.y);vec3 c=farbe(d,1.);
 c=hebe(c);c*=1.-.10*dot(q,q)*.5;aus=vec4(c*deck,1);}`
const V2=`#version 300 es
precision highp float;in vec2 g;uniform sampler2D tiefe;uniform vec3 auge,ort,rechts,hoch,vor;uniform vec2 linse;out vec3 r;
void main(){float a=(g.x-.5)*6.28318531,e=g.y*3.14159265;vec3 d=vec3(sin(a)*sin(e),cos(a)*sin(e),cos(e));float w=min(textureLod(tiefe,vec2(g.x,clamp(g.y,.002,.998)),0.).r,90.);r=d*w;vec3 k=r+ort-auge;
 float z=dot(k,vor);gl_Position=vec4(dot(k,rechts)/linse.x,dot(k,hoch)/linse.y,z-.05,z);}`
const F2=KOPF+`in vec3 r;out vec4 aus;uniform vec2 schirm;uniform float echt,scharf;uniform vec4 ankerL,wisch;uniform vec3 rechts,hoch,vor;uniform vec2 frei;float lese(float y){return smoothstep(frei.x-.14,frei.x+.04,y)*(1.-smoothstep(frei.y-.04,frei.y+.10,y));}
void main(){float w=length(r);if(echt>.5){float k=texture(tiefe,ab(r/w)).r;if(abs(min(k,90.)-w)>.025+w*.030)discard;}vec2 q=gl_FragCoord.xy/schirm*2.-1.;FREI=lese(q.y);vec3 c=hebe(farbe(normalize(r),scharf));c*=1.-.10*dot(q,q)*.5;float D=deck;
 // wisch: Weite, weiche Kante, Anteil Linie, Leuchten. Das neue Bild öffnet sich vom Motiv aus.
 if(wisch.y>0.){vec2 a=(q-ankerL.xy)*vec2(1.,schirm.y/schirm.x);float e=mix(length(a),abs(dot(a,ankerL.zw)),wisch.z)-wisch.x;D*=1.-smoothstep(-wisch.y,wisch.y,e);c+=vec3(1.,.66,.32)*wisch.w*exp(-pow(e/(wisch.y*.9),2.));}
 aus=vec4(c,D);}`
// Letztes sichtbares Bild als Ausgangspunkt, wenn mitten im Wechsel ein anderes Ziel gewählt wird
const F3=`#version 300 es
precision highp float;in vec2 q;out vec4 aus;uniform sampler2D stand;uniform vec4 lage;void main(){aus=vec4(texture(stand,((q-lage.xy)/lage.z+lage.xy)*.5+.5).rgb*lage.w,1);}`

const gang=(w)=>w.ein&&w.aus?weich(w.t):w.ein?w.t*w.t*(2-w.t):w.aus?1-(1-w.t)*(1-w.t)*(1+w.t):w.t
const glatt=t=>t*t*t*(t*(t*6-15)+10)                         // Geschwindigkeit und Beschleunigung an beiden Enden null
const klemm=(v,a,b)=>Math.max(a,Math.min(b,v)),TAU=Math.PI*2,weich=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,wickel=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI

// Größte Entfernung je 1/64 des Rundblicks, aus den Halbzahlen der Tiefenkarte (für die Sichtprüfung der Netzspalten)
function spaltenweite(d,W,H){const o=new Float32Array(64),n=W/64,h=x=>{const e=x>>10&31,m=x&1023;return e?(1+m/1024)*2**(e-15):m/1024*2**-14};for(let i=0;i<64;i++){let b=0;for(let j=0;j<H;j+=2)for(let k=i*n;k<(i+1)*n;k++){const v=d[j*W+k];if(v>b)b=v}for(const k of [i*n-1,(i+1)*n]){for(let j=0;j<H;j+=2){const v=d[j*W+(k+W)%W];if(v>b)b=v}}o[i]=Math.min(90,h(b))}return o}

export class Raum{
  // pfad: Ordner mit welt.json · rueck: {gegenstand,weg,bewegt,fehler}
  constructor(canvas,welt,pfad,rueck={}){
    this.c=canvas;this.welt=welt;this.pfad=pfad;this.rueck=rueck;this.lager=new Map();this.yaw=0;this.pitch=GRUND;this.fov=1;this.vy=0;this.vp=0;this.licht1=[0,0,1,1];this.glut=0;this.zGlut=0;this.misch=1;this.t0=performance.now();this.bilder=[];this.aktiv=false;this.nr=0;this.ruhF=1;this.blicke=new Map();this.hoechst=Math.min(3,devicePixelRatio||1);this.stufe=1
    this.ruhig=matchMedia('(prefers-reduced-motion: reduce)');this.gl=null;this.#start()
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.verloren=true})
    canvas.addEventListener('webglcontextrestored',()=>{this.verloren=false;this.nr++;this.weg?.nein?.();this.weg?.auf?.(false);this.weg=null;this.lager.clear();this.bilder.length=0;this.#start();if(this.tafelB)this.tafel(this.tafelB);if(this.schlaf||!this.ort)return;this.oeffne(this.ort,this.licht,false).catch(x=>this.rueck.fehler?.(x))})
    this.#gesten()
  }
  #start(){
    const gl=this.gl=this.c.getContext('webgl2',{alpha:false,antialias:false,depth:true,powerPreference:'high-performance',desynchronized:false});if(!gl)throw Error('WebGL 2 fehlt');this.grenze=gl.getParameter(gl.MAX_TEXTURE_SIZE);this.tafelT=null
    const bau=(v,f)=>{const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
      gl.bindAttribLocation(p,0,'p');gl.bindAttribLocation(p,0,'g');gl.linkProgram(p);const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return {p,u}}
    this.flach=bau(V1,F1);this.gang=bau(V2,F2);this.still=bau(V1,F3);this.standT=null
    const puffer=(d,t=gl.ARRAY_BUFFER)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b}
    this.vF=gl.createVertexArray();gl.bindVertexArray(this.vF);puffer(new Float32Array([-1,-1,3,-1,-1,3]));gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
    const W=1024,H=512,P=new Float32Array((W+1)*(H+1)*2),I=new Uint32Array(W*H*6);let k=0;for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){P[k++]=i/W;P[k++]=j/H}k=0;for(let i=0;i<W;i++)for(let j=0;j<H;j++){const a=j*(W+1)+i,b=a+W+1;I.set([a,b,a+1,a+1,b,b+1],k);k+=6}
    this.vG=gl.createVertexArray();gl.bindVertexArray(this.vG);puffer(P);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);puffer(I,gl.ELEMENT_ARRAY_BUFFER);this.nG=I.length;this.nB=I.length/64;gl.bindVertexArray(null)
  }
  #tex(filter,wrap=true){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);for(const [a,b] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);return t}
  async #datei(f){const r=await fetch(this.pfad+f);if(!r.ok)throw Error(f+' '+r.status);return r}
  async #dekodiere(b){try{return await createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}catch{return createImageBitmap(b)}}
  // Geometrie, Maske und Vorschaubild eines Standpunkts (zusammen etwa 380 KB)
  #grund(n,l){const s=n+'/'+l;let e=this.lager.get(s);if(e)return e.bereit;e={n,l,bild:null,vor:null};this.lager.set(s,e)
    return e.bereit=(async()=>{const gl=this.gl,[g,v]=await Promise.all([this.#datei(this.welt.ordner+n+'/raum.bin').then(r=>r.arrayBuffer()),this.#datei(`${this.welt.ordner}${n}/${l}/klein.webp`).then(r=>r.blob()).then(b=>this.#dekodiere(b))]),[TW,TH]=this.welt.tiefe,d=new Uint16Array(g,0,TW*TH),m=await this.#dekodiere(new Blob([new Uint8Array(g,TW*TH*2)],{type:'image/png'}));if(g.byteLength<=TW*TH*2||m.width!==TW*2)throw Error('Maske passt nicht: '+n)
      e.tiefe=this.#tex(gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.R16F,TW,TH,0,gl.RED,gl.HALF_FLOAT,d);e.weit=spaltenweite(d,TW,TH)
      const c=new OffscreenCanvas(m.width,m.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(m,0,0);const q=x.getImageData(0,0,m.width,m.height).data;e.m=new Uint8Array(m.width*m.height);for(let i=0;i<e.m.length;i++)e.m[i]=Math.round(q[i*4]/this.welt.maske);e.mw=m.width;e.mh=m.height
      e.vor=this.#tex(gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,v);e.vg=[v.width,v.height];return e})().catch(x=>{this.lager.delete(s);throw x})}
  // Volle Auflösung in acht Kacheln. Je Bild geht nur ein schmaler Streifen an die Grafikeinheit, damit nichts stockt.
  async #voll(e){if(e.bild||e.laedt)return e.laedt;const lebt=()=>this.lager.get(e.n+'/'+e.l)===e&&!e.weg;return e.laedt=(async()=>{const gl=this.gl,g=await (await this.#datei(`${this.welt.ordner}${e.n}/${e.l}/voll.bin`)).arrayBuffer();if(!lebt())return
      const L=new Uint32Array(g,0,8);let o=32;const Q=[...L].map(n=>new Blob([new Uint8Array(g,(o+=n)-n,n)],{type:'image/webp'})),HOCH=256
      /* Kleine Räume haben 5120, große 6144 Bildpunkte Breite. Die erste Kachel sagt, wie groß das Bild ist. */
      const erste=await this.#dekodiere(Q[0]),W=erste.width*4,teil=Math.max(1,Math.ceil(W/this.grenze)),w=W/teil,h=w/2,K=w/4;if(erste.width!==erste.height||K%1)throw Error('Raumbild beschädigt: '+e.n);if(!lebt())return erste.close();const t=this.#tex(gl.LINEAR);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h)
      try{for(let i=0;i<8;i++){let b=i?await this.#dekodiere(Q[i]):erste;if(b.width*4!==W)throw Error('Raumbild beschädigt: '+e.n);if(teil>1){const k=await createImageBitmap(b,{resizeWidth:K,resizeHeight:K,resizeQuality:'high'});b.close();b=k}
        await new Promise((ok,nein)=>{let y=0;const zug=()=>{if(!lebt()||gl.isContextLost()){b.close();return nein(null)}gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,y);const n=Math.min(HOCH,K-y);gl.texSubImage2D(gl.TEXTURE_2D,0,i%4*K,(i>>2)*K+y,K,n,gl.RGBA,gl.UNSIGNED_BYTE,b);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0);y+=n;if(y<K)this.bilder.push(zug);else{b.close();ok()}};this.bilder.push(zug);this.wecke()})}}
      catch(x){gl.deleteTexture(t);if(x)throw x;return}
      e.bild=t;e.bg=[w,h];if(this.jetzt===e&&!this.weg){this.misch=0;this.wecke()}this.rueck.scharf?.(e.n)})().finally(()=>e.laedt=null)}
  // Speicher: volle Bilder nur für die Räume, die gerade zu sehen sind. Vorschau und Tiefe bleiben für sechs Räume liegen.
  #raeume(behalte){const gl=this.gl;let n=this.lager.size;for(const [k,e] of this.lager){if(behalte.includes(e)||!e.vor)continue;if(e.bild){gl.deleteTexture(e.bild);e.bild=null}if(n>6||e.laedt){for(const t of [e.vor,e.tiefe])gl.deleteTexture(t);e.weg=true;this.lager.delete(k);n--}}}
  /** Nachbarräume leise vorladen, damit der nächste Weg sofort beginnt */
  vorladen(){const c=navigator.connection;if(c?.saveData||/2g/.test(c?.effectiveType||''))return;const n=this.ort,l=this.licht;setTimeout(async()=>{for(const z of this.welt.orte[n]?.wege||[]){if(this.ort!==n||!this.aktiv||this.weg||this.jetzt?.laedt)return;try{await this.#grund(z,l)}catch{}}},900)}
  async oeffne(n,l,blick){const e=await this.#grund(n,l);if(this.weg){const w=this.weg;this.weg=null;this.auftrag?.absage(false);this.auftrag=null;w.nein?.();w.auf?.(false)}this.jetzt=e;this.ort=n;this.licht=l;this.pos=this.welt.orte[n].pos;const A=this.ankunft(n);this.ruhF=A[2];if(blick!==false){this.yaw=blick!=null?blick*Math.PI/180:A[0];this.pitch=blick!=null?GRUND:A[1];this.fov=this.ruhF;this.zoom=null}this.misch=1;this.#raeume([e]);this.wecke();this.rueck.ort?.(n);this.#voll(e).then(()=>this.vorladen()).catch(x=>this.rueck.fehler?.(x));return e}
  async licht_(l){if(l===this.licht)return;const n=this.ort;if(!n){this.licht=l;return}await this.#grund(n,l);if(this.weg||this.faehrt||this.ort!==n)return;await this.oeffne(n,l,false)}
  /** Kürzeste Folge von Standpunkten. Ohne Verbindung: direkte Blende. */
  route(von,nach){const Q=[[von]],S=new Set([von]);while(Q.length){const r=Q.shift(),k=r[r.length-1];if(k===nach)return r.slice(1);for(const z of this.welt.orte[k]?.wege||[])if(!S.has(z)){S.add(z);Q.push([...r,z])}}return [nach]}
  #blende(a,b){return (this.welt.blende||[]).some(p=>p.includes(a)&&p.includes(b))}
  /** Blick bei der Ankunft: yaw, pitch, Bildwinkel. Der Gegenstand steht in der oberen Bildhälfte, darunter ist Platz für seine Werte. */
  ankunft(n){const o=this.welt.orte[n];return o.ankunft||[o.blick*Math.PI/180,GRUND,1]}
  /** Zu einem beliebigen Ort. Ohne opt.tuer direkt, mit opt.tuer durch die Tür in den Nachbarraum. Jede Wahl zählt nr hoch, ältere Vorgänge ändern danach nichts mehr. */
  geh(n,opt={}){if(!this.welt.orte[n])return Promise.resolve(false);if(!this.jetzt||this.wacht)return this.schlaf||this.wacht?this.wach().then(()=>this.jetzt?this.geh(n,opt):false):Promise.resolve(false)
    if(!opt.tuer||this.weg?.direkt)return this.#direkt(n,opt);this.nr++;if(this.auftrag?.n===n)return this.auftrag.ende
    this.auftrag?.absage(false);const A=this.auftrag={n,opt};A.ende=new Promise(ok=>{A.absage=v=>{ok(v);A.fertig=true}})
    if(!this.faehrt){this.faehrt=true;this.#fahre().finally(()=>{this.faehrt=false})}else if(this.weg){const w=this.weg;if(n===w.a.n&&!w.sprung)w.um=true;else w.eile=1.9}
    return A.ende}
  // Direkte Wahl: ein einziger Übergang aus dem sichtbaren Bild ins Zielbild. Kein Zwischenraum wird geladen oder gemeldet.
  async #direkt(n,opt){const w=this.weg
    if(w?.direkt){if(n===w.n){w.um=false;return w.ende}if(n===w.von&&!w.stand&&!w.um){this.nr++;w.um=true;w.auf(false);return w.ende=new Promise(ok=>w.auf=ok)}if(n===w.von&&w.um)return w.ende}
    else if(n===this.ort&&!w){this.nr++;if(opt.lage){const [y,p,f]=opt.lage;this.dreh(y,p,f)}else this.dreh(...this.ankunft(n));return true}
    const nr=++this.nr;let b;const warnt=setTimeout(()=>{if(nr===this.nr)this.rueck.laedt?.(n)},250)
    try{b=await this.#grund(n,this.licht)}catch(x){clearTimeout(warnt);this.rueck.fehler?.(x);if(nr===this.nr)this.rueck.fehlt?.(n);return false}
    clearTimeout(warnt);if(nr!==this.nr||!this.jetzt||!this.aktiv&&!this.weg&&this.schlaf)return false
    const alt=this.weg;let stand=false;if(alt){stand=this.#standbild();this.weg=null;this.auftrag?.absage(false);this.auftrag=null;alt.auf?.(false);alt.nein?.()}
    this.vy=this.vp=0;this.zGlut=0;const von=this.ort,jetzt=performance.now(),Z=opt.lage||this.ankunft(n),W=this.welt.wechsel?.[von+'>'+n],R=W||this.welt.wechsel?.[n+'>'+von],mot=this.welt.motive||{},wieder=this.zuletzt&&this.zuletzt.n===n&&this.zuletzt.von===von&&jetzt-this.zuletzt.t<2000
    if(!stand)this.blicke.set(von,[wickel(this.yaw),klemm(this.pitch,-1,1),klemm(this.fov,.5,1.18)])
    const ms=this.ruhig.matches?140:wieder?220:R?R[2]:560,g=this.linseF(this.fov),L=this.linseF(Z[2]),lies=(ort,k)=>mot[ort]?.[k]||null,ma=R&&!stand?lies(von,W?R[0]:R[1]):null,mb=R?lies(n,W?R[1]:R[0]):null
    this.weg={direkt:true,nr,von,n,a:this.jetzt,b,p:this.pos,q:this.welt.orte[n].pos,stand,t:0,v:1,ms,ganz:ms>=300,A0:[this.yaw,this.pitch,this.fov],B1:Z};const w2=this.weg
    // Motiv im Bild: alt an Sa, neu an Sb. Sie treffen sich in S. Alt dreht höchstens sechs Grad, neu höchstens fünfzehn.
    const sicht=(m,y,p,f)=>{if(!m)return null;const P=m.map(d=>this.#punkt(d,y,p,f));if(P.some(q=>!q))return null;let [a,c]=[P[0],P[P.length-1]];const o=[(a[0]+c[0])/2,(a[1]+c[1])/2],asp=this.c.height/this.c.width,dx=c[0]-a[0],dy=(c[1]-a[1])*asp,l=Math.hypot(dx,dy);return Math.abs(o[0])>.94||Math.abs(o[1])>.94?null:{o,n:l>.02?[-dy/l,dx/l]:null}}
    let sa=sicht(ma,...w2.A0),sb=sicht(mb,...Z);w2.B0=[Z[0],Z[1],Z[2]*(this.ruhig.matches?1:w2.ganz?.84:.96)];w2.A1=[w2.A0[0],w2.A0[1],w2.A0[2]*(this.ruhig.matches?1:w2.ganz?.84:.96)];w2.S=sb?sb.o:[0,0]
    if(sa&&sb&&w2.ganz){const S=sa.o.map((x,i)=>x+klemm(sb.o[i]-x,-.17*(i?1/g[1]*.56:1)-.42*(i?.4:1),.17*(i?1/g[1]*.56:1)+.42*(i?.4:1)));w2.S=S
      const zu=(m,G,f,gr)=>{const d=m.length>1?[0,1,2].map(i=>m[0][i]+m[1][i]):m[0];let y=G[0],p=G[1];for(let k=0;k<5;k++){const q=this.#punkt(d,y,p,f);if(!q)break;const l=this.linseF(f);y+=(q[0]-S[0])*l[0]*.9/Math.max(.4,Math.cos(p));p+=(q[1]-S[1])*l[1]*.9}return [G[0]+klemm(wickel(y-G[0]),-gr,gr),G[1]+klemm(p-G[1],-gr,gr),f]}
      w2.A1=zu(ma,w2.A0,w2.A1[2],.105);w2.B0=zu(mb,Z,w2.B0[2],.262)}
    else if(sa&&!sb)w2.S=sa.o
    const na=sa?.n,nb=sb?.n,nn=nb||na;w2.linie=nn?1:0;w2.na=na&&nb?(na[0]*nb[0]+na[1]*nb[1]<0?na.map(x=>-x):na):nn||[0,1];w2.nb=nb||nn||[0,1]
    w2.da=ma?ma[0]:null;w2.db=mb?mb[0]:null;this.#voll(b).catch(x=>this.rueck.fehler?.(x));this.rueck.weg?.(n,von);w2.ende=new Promise(ok=>w2.auf=ok);this.wecke();return w2.ende}
  #punkt(d,y,p,f){const {vor,rechts,hoch}=this.achsen(y,p),l=this.linseF(f),s=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],z=s(d,vor);return z<=.08?null:[s(d,rechts)/z/l[0],s(d,hoch)/z/l[1]]}
  #standbild(){const gl=this.gl;try{this.#zeichne(performance.now());if(!this.standT)this.standT=this.#tex(gl.LINEAR,false);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.standT);gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,this.c.width,this.c.height,0);return !gl.getError()}catch{return false}}
  // Ein Zeitwert für Kamera, Maske, Licht und Beschriftung. Umkehr läuft aus der aktuellen Lage weich zurück.
  #direktTakt(w,dt){w.v+=((w.um?-1:1)-w.v)*Math.min(1,dt/45);w.t=klemm(w.t+dt/w.ms*w.v,0,1);const e=glatt(w.t);w.e=e;const k=glatt(klemm(e/.80,0,1)),j=glatt(klemm((e-.26)/.74,0,1)),m=(a,b,t)=>[a[0]+wickel(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];w.A=m(w.A0,w.A1,k);w.B=m(w.B0,w.B1,j);w.k=k;w.j=j;w.m=klemm((w.t-.25)/.50,0,1);[this.yaw,this.pitch,this.fov]=w.m<.5?w.A:w.B;this.rueck.takt?.(e,w.n,w.von)
    if(w.um&&w.t<=0){this.weg=null;[this.yaw,this.pitch,this.fov]=w.A0;this.#raeume([w.a]);this.rueck.ort?.(this.ort,true);w.auf(true)}
    else if(!w.um&&w.t>=1){this.weg=null;this.zuletzt={von:w.n,n:w.von,t:performance.now()};this.jetzt=w.b;this.ort=w.n;this.pos=w.q;this.ruhF=this.ankunft(w.n)[2];[this.yaw,this.pitch,this.fov]=w.B1;this.zoom=null;this.misch=1;this.#raeume([w.b]);this.rueck.ort?.(w.n);this.vorladen();w.auf(true)}}
  async #fahre(){let fliegt=false;for(let schutz=0;schutz<24;schutz++){const A=this.auftrag;if(!A)return;if(this.ort===A.n){if(A.opt.blick!=null&&!fliegt)this.dreh(A.opt.blick*Math.PI/180);A.absage(true);this.auftrag=null;return}
      const R=A.direkt?[A.n]:this.route(this.ort,A.n),weit=R.length>2,ziel=weit?A.n:R[0],letzt=ziel===A.n;let gut=false
      try{gut=await this.#etappe(ziel,letzt?A.opt:{},fliegt,!letzt,weit?[R[0],R[R.length-2]]:A.direkt||this.#blende(this.ort,ziel)?[null,null]:null)}catch(x){this.rueck.fehler?.(x);if(!letzt&&!A.direkt&&this.auftrag===A){A.direkt=true;continue}   /* Zwischenraum lädt nicht: direkt überblenden */
        if(this.auftrag===A){A.absage(false);this.auftrag=null;this.rueck.ort?.(this.ort)}return}
      if(!gut&&!this.aktiv&&!this.jetzt){this.auftrag?.absage(false);this.auftrag=null;return}fliegt=true}}
  async #etappe(n,opt,fliegt,weiter,sprung){const a=this.jetzt,b=await this.#grund(n,this.licht);if(this.jetzt!==a)return false;const Z=this.welt.orte[n],P=this.welt.orte;if(!weiter)this.#voll(b).catch(x=>this.rueck.fehler?.(x))
    if(!fliegt)this.waehle(0);this.vy=this.vp=0;const p=P[this.ort].pos,q=Z.pos,m=Math.hypot(q[0]-p[0],q[1]-p[1],(q[2]-p[2])*1.3),lauf=(u,v)=>Math.atan2(v[0]-u[0],v[1]-u[1])
    // Weite Wege und Etagen: ein Stück auf dem echten Weg los, weich überblenden, das letzte Stück auf dem echten Weg an.
    let s=null;if(sprung&&!sprung[0]&&!sprung[1]){const t=Math.min(.25,.9/Math.max(.1,Math.hypot(q[0]-p[0],q[1]-p[1]))),k=(u,v)=>[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t,u[2]];s={ab:k(p,q),an:k(q,p),ya:this.yaw,yb:0}}else if(sprung){const e=sprung[0]?P[sprung[0]].pos:p,f=sprung[1]?P[sprung[1]].pos:q,k=(u,v,t)=>u.map((x,i)=>x+(v[i]-x)*t),lang=(u,v)=>Math.min(.42,1.9/Math.max(.1,Math.hypot(v[0]-u[0],v[1]-u[1])));s={ab:k(p,e,sprung[0]?lang(p,e):0),an:k(q,f,sprung[1]?lang(q,f):0),ya:sprung[0]?lauf(p,e):this.yaw,yb:0}}
    const y1=opt.blick!=null?opt.blick*Math.PI/180:opt.halte?this.yaw:weiter?lauf(p,q):this.ankunft(n)[0]
    if(s){s.yb=sprung[1]?lauf(P[sprung[1]].pos,q):y1;const d=wickel(s.yb-y1);if(Math.abs(d)>1)s.yb=y1+Math.sign(d)*.55;const g=klemm(wickel(y1-this.yaw)*.35,-.5,.5);if(!sprung[0]&&!sprung[1])s.yb=y1-g;s.ya=this.yaw+(sprung[0]?klemm(wickel(s.ya-this.yaw),-.8,.8):g)}
    this.weg={a,b,n,p,q,sprung:s,y0:this.yaw,dy:wickel(y1-this.yaw),y1,p0:this.pitch,p1:opt.neigung??(weiter?GRUND:this.ankunft(n)[1]),f0:this.fov,f1:weiter?1:this.ankunft(n)[2],t:0,eile:1,ein:!fliegt,aus:!weiter,ms:this.ruhig.matches?260:s?1250:klemm(620+m*170,900,1700)*(fliegt||weiter?.82:1)};this.rueck.weg?.(n);this.wecke();return new Promise(r=>{this.weg.fertig=()=>r(true);this.weg.nein=()=>r(false)})}
  /** Blick ruhig in eine Richtung drehen */
  dreh(y,neigung=GRUND,f=this.ruhF){this.zoom={y0:this.yaw,dy:wickel(y-this.yaw),p0:this.pitch,p1:neigung,f0:this.fov,f1:f,t:0,ms:this.ruhig.matches?1:420};this.wecke()}
  /** Persönliche Fläche (Medaillenwand): Leinwand übernehmen oder leeren */
  tafel(bild){this.tafelB=bild||null;const gl=this.gl;if(this.tafelT){gl.deleteTexture(this.tafelT);this.tafelT=null}if(bild){const t=this.tafelT=this.#tex(gl.LINEAR,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bild);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const x=gl.getExtension('EXT_texture_filter_anisotropic');if(x)gl.texParameterf(gl.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,8)}this.wecke()}
  /** Bildschirmpunkt → Lage auf der Medaillenwand (0…1) */
  aufTafel(x,y){const T=this.welt.tafel,o=this.pos;if(!T||!this.tafelT||!T.orte.includes(this.ort))return null;const d=this.strahl(x,y),R=T.rechts,U=T.runter,n=[R[1]*U[2]-R[2]*U[1],R[2]*U[0]-R[0]*U[2],R[0]*U[1]-R[1]*U[0]],s=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],k=s(T.ecke.map((v,i)=>v-o[i]),n)/s(d,n);if(!(k>0))return null;const p=d.map((v,i)=>o[i]+v*k-T.ecke[i]),u=s(p,R)/s(R,R),v=s(p,U)/s(U,U);return u<0||v<0||u>1||v>1?null:[u,v]}
  /** Gegenstand hervorheben und heranholen. verdeckt: Anteil des Bildes unter der Karte, der Gegenstand steht mittig darüber */
  waehle(id,ziel,verdeckt=.18){if(!id){this.zGlut=0;if(this.zoom){this.zoom={y0:this.yaw,dy:0,p0:this.pitch,p1:klemm(this.pitch,-.5,.5),f0:this.fov,f1:this.ruhF,t:0,ms:460};this.wecke()}return}
    this.zGlut=1;const z=ziel||this.mitte(id);if(z)this.licht1=[z.yaw,z.pitch,Math.max(.16,z.breite*.62),Math.max(.16,z.hoehe*.72)];if(z)this.zoom={y0:this.yaw,dy:wickel(z.yaw-this.yaw),p0:this.pitch,p1:klemm(z.pitch-Math.atan(klemm(verdeckt,0,.7)*this.linse()[1]/this.fov*klemm(z.breite*1.35/1.05,.55,.95)),-1,.9),f0:this.fov,f1:klemm(z.breite*1.35/1.05,.55,.95),t:0,ms:this.ruhig.matches?1:460};this.wecke()}
  mitte(id){return this.welt.orte[this.ort]?.gegenstaende?.[id]||null}
  linse(){return this.linseF(this.fov)}
  linseF(f,a=this.c.width/this.c.height){return a<1?[.56*f,.56*f/a]:[.62*f*a/Math.max(a,1.2)*Math.min(a,1.9)/1.2,.62*f*a/Math.max(a,1.2)*Math.min(a,1.9)/1.2/a]}
  achsen(y=this.yaw,p=this.pitch){const cy=Math.cos(y),sy=Math.sin(y),cp=Math.cos(p),sp=Math.sin(p);return {vor:[sy*cp,cy*cp,sp],rechts:[cy,-sy,0],hoch:[-sy*sp,-cy*sp,cp]}}
  /** Richtung oder Raumpunkt → Bildschirm in CSS-Pixeln */
  projiziere(d){const {vor,rechts,hoch}=this.achsen(),l=this.linse(),s=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],z=s(d,vor);if(z<=.05)return null;const b=this.c.getBoundingClientRect();return {x:(s(d,rechts)/z/l[0]*.5+.5)*b.width,y:(.5-s(d,hoch)/z/l[1]*.5)*b.height}}
  /** Richtung → Bildanteile (0…1). Gilt auch, solange die Ansicht noch verborgen ist und keine Größe hat. */
  anteil(d){const {vor,rechts,hoch}=this.achsen(),l=this.linseF(this.fov,innerWidth/innerHeight),s=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],z=s(d,vor);return z<=.05?null:{x:s(d,rechts)/z/l[0]*.5+.5,y:.5-s(d,hoch)/z/l[1]*.5}}
  strahl(x,y){const b=this.c.getBoundingClientRect(),l=this.linse(),{vor,rechts,hoch}=this.achsen(),u=((x-b.left)/b.width*2-1)*l[0],v=(1-(y-b.top)/b.height*2)*l[1],d=[0,1,2].map(i=>vor[i]+rechts[i]*u+hoch[i]*v),n=Math.hypot(...d);return d.map(q=>q/n)}
  // Kleine Gegenstände sollen auch neben dem Finger treffen: nächster Treffer im Umkreis
  treffer(x,y){const e=this.jetzt;if(!e?.m)return 0;const d=this.strahl(x,y),u=Math.floor((Math.atan2(d[0],d[1])/TAU+.5)*e.mw),v=Math.floor(Math.acos(klemm(d[2],-1,1))/Math.PI*e.mh),R=Math.round(22/this.c.clientWidth*2*this.linse()[0]/TAU*e.mw);let g=0,w=1e9
    for(let j=-R;j<=R;j++)for(let i=-R;i<=R;i++){const q=i*i+j*j;if(q<w&&q<=R*R){const m=e.m[klemm(v+j,0,e.mh-1)*e.mw+((u+i)%e.mw+e.mw)%e.mw];if(m&&this.mitte(m)){g=m;w=q}}}return g}
  #gesten(){const c=this.c,F=new Map();let weg=0,zeit=0,spann=0,ly=0,lp=0,lt=0
    c.addEventListener('pointerdown',e=>{F.set(e.pointerId,[e.clientX,e.clientY]);try{c.setPointerCapture(e.pointerId)}catch{}this.greift=true;this.vy=this.vp=0;this.zoomB=this.zoom;weg=0;zeit=performance.now();lt=zeit;if(F.size===2){const [a,b]=[...F.values()];spann=Math.hypot(a[0]-b[0],a[1]-b[1])}if(this.zoom&&this.zoom.t<1)this.zoom.t=1})
    c.addEventListener('pointermove',e=>{const o=F.get(e.pointerId);if(!o)return;const dx=e.clientX-o[0],dy=e.clientY-o[1];F.set(e.pointerId,[e.clientX,e.clientY]);if(this.weg&&!this.weg.frei)return
      if(F.size===2){const [a,b]=[...F.values()],s=Math.hypot(a[0]-b[0],a[1]-b[1]);if(spann)this.fov=klemm(this.fov*spann/s,.42,1.18);spann=s;weg=99;this.wecke();return}
      weg+=Math.abs(dx)+Math.abs(dy);if(weg<6)return;const k=2*this.linse()[0]/c.clientWidth,n=performance.now(),dt=Math.max(4,n-lt);lt=n;this.yaw-=dx*k*.92;this.pitch=klemm(this.pitch+dy*k*.92,-1.15,1.2);ly=-dx*k*.92/dt;lp=dy*k*.92/dt;this.vy=this.vy*.6+ly*.4;this.vp=this.vp*.6+lp*.4;this.rueck.bewegt?.();this.wecke()})
    const los=e=>{if(!F.delete(e.pointerId))return;spann=0;if(F.size)return;this.greift=false;const n=performance.now();if(n-lt>70||this.ruhig.matches)this.vy=this.vp=0;if(e.type==='pointerup'&&weg<8&&n-zeit<450&&!this.weg)this.rueck.tippen?.(e.clientX,e.clientY,this.treffer(e.clientX,e.clientY));this.wecke()}
    c.addEventListener('pointerup',los);c.addEventListener('pointercancel',los)
    c.addEventListener('wheel',e=>{e.preventDefault();this.fov=klemm(this.fov*(1+e.deltaY*.0012),.42,1.18);this.wecke()},{passive:false})
    c.addEventListener('keydown',e=>{const k={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];if(!k)return;e.preventDefault();this.yaw+=k[0];this.pitch=klemm(this.pitch+k[1],-1.15,1.2);this.rueck.bewegt?.();this.wecke()})}
  an(){if(this.aktiv)return;this.aktiv=true;this.letzt=0;this.wecke()}
  aus(){this.aktiv=false;cancelAnimationFrame(this.raf);this.raf=0}
  /** Grafikspeicher freigeben. Beim nächsten Öffnen wird neu geladen. */
  leeren(){this.aus();const gl=this.gl,q=this.weg;this.weg=null;this.zoom=null;this.bilder.length=0;this.nr++;q?.nein?.();q?.auf?.(false);if(this.standT){gl.deleteTexture(this.standT);this.standT=null}for(const e of this.lager.values())for(const t of [e.bild,e.vor,e.tiefe])if(t)gl.deleteTexture(t);for(const e of this.lager.values())e.weg=true;this.lager.clear();const n=this.ort,l=this.licht;this.jetzt=null;this.auftrag?.absage(false);this.auftrag=null;this.schlaf={n,l};this.c.width=this.c.height=1}
  /** Nach einer Pause sind alle Bilder freigegeben. Wer währenddessen ein Ziel wählt, wartet auf dieses Laden. */
  wach(){if(this.schlaf){const {n,l}=this.schlaf;this.schlaf=null;this.wacht=this.oeffne(n,this.licht||l,false).finally(()=>{this.wacht=null})}return this.wacht||Promise.resolve()}
  wecke(){this.schmutz=true;if(this.aktiv&&!this.raf)this.raf=requestAnimationFrame(t=>this.#takt(t))}
  #groesse(){const s=this.hoechst*this.stufe,w=Math.max(2,Math.round(this.c.clientWidth*s)),h=Math.max(2,Math.round(this.c.clientHeight*s));if(this.c.width!==w||this.c.height!==h){this.c.width=w;this.c.height=h;this.schmutz=true}}
  // Nur wenn Fahrten wirklich zu langsam sind, sinkt die Auflösung für diese Sitzung in kleinen Stufen
  #miss(dt){const m=this.mess||(this.mess={n:0,s:0});if(dt>=49)return;m.n++;m.s+=dt;if(m.n<40)return;const d=m.s/m.n;m.n=m.s=0;this.takt=d;if(d>24&&this.stufe>.62)this.stufe=Math.max(.6,this.stufe-.12)}
  // Welche der 64 Netzspalten kann die Kamera sehen? Vorsichtig gerechnet, bei steilem Blick alle.
  #spalten(e,ort,auge,yaw,pitch){if(Math.abs(pitch)>.62)return null;const [lx,ly]=this.linse(),w=Math.atan(lx*1.06/Math.max(.25,Math.cos(pitch)-ly*Math.abs(Math.sin(pitch)))),a=ort[0]-auge[0],b=ort[1]-auge[1],n=[[Math.sin(yaw+w-Math.PI/2),Math.cos(yaw+w-Math.PI/2)],[Math.sin(yaw-w+Math.PI/2),Math.cos(yaw-w+Math.PI/2)],[Math.sin(yaw),Math.cos(yaw)]],L=[];if(w>1.4)return null
    for(let i=0;i<64;i++){const r=e.weit[i],p=[[a,b]];for(const k of [i,i+.5,i+1]){const z=(k/64-.5)*TAU;p.push([a+Math.sin(z)*r*1.02,b+Math.cos(z)*r*1.02])}if(n.every(q=>p.some(v=>v[0]*q[0]+v[1]*q[1]>-.02))){const l=L[L.length-1];if(l&&l[0]+l[1]===i)l[1]++;else L.push([i,1])}}return L}
  #feuerSicht(){const o=this.pos,{vor}=this.achsen();return (this.welt.feuer||[]).some(f=>{const z=[f[0]-o[0],f[1]-o[1],f[2]+.3-o[2]],n=Math.hypot(...z);return n<14&&(z[0]*vor[0]+z[1]*vor[1]+z[2]*vor[2])/n>.62&&(f[4]||[]).includes(this.ort)})}
  #takt(t){this.raf=0;if(!this.aktiv||this.verloren)return;const dt=this.letzt?Math.min(50,t-this.letzt):16.7;this.letzt=t;let weiter=false
    const laden=this.bilder.shift();if(laden){laden();weiter=true}
    if(!this.jetzt){if(weiter||this.bilder.length)this.wecke();return}
    if(!this.greift&&!this.weg&&(Math.abs(this.vy)>2e-6||Math.abs(this.vp)>2e-6)){this.yaw+=this.vy*dt;this.pitch=klemm(this.pitch+this.vp*dt,-1.15,1.2);const k=Math.pow(.9955,dt);this.vy*=k;this.vp*=k;weiter=true;this.schmutz=true}
    if(this.zoom){const z=this.zoom;z.t=Math.min(1,z.t+dt/z.ms);const e=weich(z.t);if(z.t<1||!z.ende){this.yaw=z.y0+z.dy*e;this.pitch=z.p0+(z.p1-z.p0)*e;this.fov=z.f0+(z.f1-z.f0)*e;z.ende=z.t>=1;weiter=true;this.schmutz=true}if(z.ende&&z.f1===this.ruhF&&!this.zGlut)this.zoom=null}
    if(this.glut!==this.zGlut){const d=dt/420;this.glut=this.zGlut>this.glut?Math.min(1,this.glut+d):Math.max(0,this.glut-d);weiter=true;this.schmutz=true}
    if(this.misch<1){this.misch=Math.min(1,this.misch+dt/360);weiter=true;this.schmutz=true}
    if(this.weg?.direkt){this.#miss(dt);this.schmutz=weiter=true;this.#direktTakt(this.weg,dt)}else if(this.weg){const w=this.weg;this.#miss(dt);if(w.um){w.t=Math.max(0,w.t-dt/w.ms*1.15)}else w.t=Math.min(1,w.t+dt*w.eile/w.ms);this.schmutz=weiter=true;const e=gang(w);this.yaw=w.y0+w.dy*weich(Math.min(1,w.t*1.15));this.pitch=w.p0+(w.p1-w.p0)*e;this.fov=w.f0+(w.f1-w.f0)*e
      if(w.um&&w.t<=0){this.weg=null;this.#raeume([w.a]);const A=this.auftrag;if(A&&A.n===w.a.n){A.absage(true);this.auftrag=null;this.rueck.ort?.(this.ort)}w.nein()}else
      if(w.t>=1){this.weg=null;this.jetzt=w.b;this.ort=w.n;this.pos=w.q;this.ruhF=this.ankunft(w.n)[2];this.misch=1;this.#raeume([w.b]);if(w.aus&&(!this.auftrag||this.auftrag.n===w.n)){this.rueck.ort?.(w.n);this.vorladen()}else this.#voll(w.b).catch(()=>{});w.fertig?.()}}
    if(t-(this.wetterT||-1e9)>200){this.wetterT=t;this.wetter=this.rueck.wetter?.()||null}else if(this.wetter&&this.rueck.wetter)this.wetter.weg=this.rueck.wetter(true)
    const feuer=!this.weg&&!this.ruhig.matches&&(this.#feuerSicht()||this.#luftSicht());if(feuer&&!weiter&&t-(this.letztesFeuer||0)<30){this.raf=requestAnimationFrame(q=>this.#takt(q));return}
    this.#groesse();if(this.schmutz||feuer){if(feuer&&!this.weg&&!this.schmutz&&this.letztesFeuer)this.#ruhemass(t-this.letztesFeuer);this.schmutz=false;this.letztesFeuer=t;this.#zeichne(t);this.rueck.bild?.()}
    if(weiter||feuer||this.bilder.length||this.schmutz)this.raf=this.raf||requestAnimationFrame(q=>this.#takt(q));else this.letzt=0}
  #setz(o,e,ort,t,scharf,yaw=this.yaw,pitch=this.pitch){const gl=this.gl,u=o.u,A=this.achsen(yaw,pitch),T=this.welt.tafel,bind=(i,x,n)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x);gl.uniform1i(u[n],i)};gl.useProgram(o.p);bind(0,scharf&&e.bild||e.vor,'bild');bind(1,e.tiefe,'tiefe');bind(3,e.vor,'davor');this.#luft(u,e)
    gl.uniform2fv(u.gr,scharf&&e.bild?e.bg:e.vg);gl.uniform1f(u.zeit,this.ruhig.matches?3:(t-this.t0)/1000%600);gl.uniform1f(u.glut,this.glut);gl.uniform4fv(u.fokus,this.licht1);gl.uniform1f(u.deck,1);gl.uniform1f(u.heben,this.welt.heben?.[e.l]||0)
    const an=T&&this.tafelT;bind(2,an?this.tafelT:e.vor,'tafel');gl.uniform1f(u.tafelAn,an?T.licht?.[e.l]??.8:0);if(an){gl.uniform3fv(u.tE,T.ecke);gl.uniform3fv(u.tR,T.rechts);gl.uniform3fv(u.tU,T.runter)}
    const F=new Float32Array(8);(this.welt.feuer||[]).slice(0,2).forEach((f,i)=>F.set((f[4]||[]).includes(e.n)?f.slice(0,4):[0,0,0,0],i*4));gl.uniform4fv(u.feuer,F);gl.uniform3fv(u.ort,ort);gl.uniform3fv(u.rechts,A.rechts);gl.uniform3fv(u.hoch,A.hoch);gl.uniform3fv(u.vor,A.vor);gl.uniform2fv(u.linse,this.linse());return bind}
  // Luft je Raum: Flocken nur draußen (innen hinter den Scheiben), Dampf an einer Stelle, Beschlag nur im Bad. Nichts davon liegt auf Schrift oder Werten.
  #luft(u,e){const gl=this.gl,L=this.welt.luft?.[e.n]||{},W=this.wetter||{},k=this.ruhig.matches?0:this.dichte??1,z=new Float32Array(6),fall=(performance.now()-this.t0)/1000;gl.uniform4f(u.luft,L.schnee?(W.schnee||0)*k:0,L.schnee===2?0:1,L.staub?.5*k:0,L.beschlag||0)
    if(L.schnee){const in_=L.schnee!==2,R=in_?[17,28,46]:[2.2,6,15],C=in_?[1.05,1.30,1.75]:[.46,.80,1.35],V=in_?[1.0,1.15,1.3]:[.62,.85,1.05];for(let i=0;i<3;i++){const n=Math.floor(TAU*R[i]/C[i]);z[i*2]=(W.weg||0)*(W.richtung||1)*V[i]*.9/C[i]%n;z[i*2+1]=fall*V[i]/C[i]%128}}gl.uniform2fv(u.zug,z)
    gl.uniform3fv(u.schein,{tag:[.96,.97,1],gold:[1,.87,.76],nacht:[.52,.58,.74]}[e.l]||[1,1,1]);const D=k>0&&L.dampf;gl.uniform4fv(u.dunst,D?[...D.ort,D.unten]:[0,0,0,0]);gl.uniform3fv(u.rauch,D?[D.hoehe,D.deckung*(e.l==='nacht'?.8:1),D.oben]:[1,0,1]);gl.uniform2fv(u.frei,L.frei||[-.02,.68])}
  /** Bewegt sich in diesem Raum gerade etwas in der Luft? Nur dann wird im Stand weitergezeichnet. */
  #luftSicht(){if(this.ruhig.matches||this.dichte===0)return false;const L=this.welt.luft?.[this.ort];if(!L)return false;if(L.dampf){const o=this.pos,{vor}=this.achsen(),z=[L.dampf.ort[0]-o[0],L.dampf.ort[1]-o[1],L.dampf.ort[2]+L.dampf.hoehe*.5-o[2]],n=Math.hypot(...z);if((z[0]*vor[0]+z[1]*vor[1]+z[2]*vor[2])/n>.72)return true}
    return !!(L.schnee&&this.wetter?.schnee>.02)}
  // Wird der Stand zu langsam, sinkt erst die Zahl der Flocken, danach ruht die Luft. Nach ruhigen Fenstern kommt sie zurück, höchstens dreimal.
  #ruhemass(dt){if(globalThis.ORVIA_PRUEFSTAND||dt>400)return;const m=this.luftM||(this.luftM={n:0,s:0,gut:0,hoch:0});m.n++;m.s+=dt;if(m.n<45)return;const d=m.s/m.n;m.n=m.s=0;if(d>48){m.gut=0;this.dichte=(this.dichte??1)>.6?.5:0}else if((this.dichte??1)<1&&d<38&&m.hoch<3&&++m.gut>=6){m.gut=0;m.hoch++;this.dichte=1}}
  #zeichne(t){const gl=this.gl;gl.viewport(0,0,this.c.width,this.c.height)
    if(this.weg?.direkt&&this.weg.A){this.#zeichneDirekt(this.weg,t);return}
    if(!this.weg||this.weg.direkt){const e=this.jetzt;gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.bindVertexArray(this.vF);const b=this.#setz(this.flach,e,this.pos,t,true);b(3,e.vor,'davor');gl.uniform1f(this.flach.u.alt,e.bild?1-this.misch:0);gl.drawArrays(gl.TRIANGLES,0,3);return}
    const w=this.weg,e=gang(w),mix=(u,v,k)=>u.map((x,i)=>x+(v[i]-x)*k);gl.bindVertexArray(this.vG);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.02,.02,.025,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const mal=(k,ort,auge,a,echt,yaw,pitch)=>{this.#setz(this.gang,k,ort,t,true,yaw,pitch);const u=this.gang.u;gl.uniform4f(u.wisch,0,0,0,0);const L=this.#spalten(k,ort,auge,yaw,pitch)||[[0,64]],n=this.nB;gl.uniform3fv(u.auge,auge);gl.uniform2f(u.schirm,this.c.width,this.c.height);gl.uniform1f(u.deck,a);gl.uniform1f(u.echt,echt);gl.uniform1f(u.scharf,echt);gl.clear(gl.DEPTH_BUFFER_BIT);const zug=()=>{for(const [i,z] of L)gl.drawElements(gl.TRIANGLES,z*n,gl.UNSIGNED_INT,i*n*4)}
      if(a<1){gl.colorMask(false,false,false,false);zug();gl.colorMask(true,true,true,true);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}zug();gl.disable(gl.BLEND)}
    if(w.sprung||this.ruhig.matches){const s=w.sprung||{ab:w.p,an:w.q,ya:w.y0,yb:w.y1},r=this.ruhig.matches,h=klemm((w.t-.30)/.40,0,1),m=h*h*(3-2*h),k=x=>1-(1-x)*(1-x),ea=r?0:w.t*w.t*(3-2*w.t)*1.0,eb=r?1:k(w.t)
      if(m<1)mal(w.a,w.p,mix(w.p,s.ab,ea),1,0,w.y0+(s.ya-w.y0)*(r?0:weich(Math.min(1,w.t*1.6))),w.p0*(1-ea));if(m>0)mal(w.b,w.q,mix(s.an,w.q,eb),m,0,s.yb+wickel(w.y1-s.yb)*(r?1:eb),w.p1);gl.disable(gl.DEPTH_TEST);return}
    const o=mix(w.p,w.q,e);o[2]+=Math.sin(e*Math.PI*Math.round(Math.hypot(w.q[0]-w.p[0],w.q[1]-w.p[1])/1.5))*(Math.abs(w.q[2]-w.p[2])>1?0:.010)
    // Reihenfolge: gedehntes Startbild als Untergrund, echtes Zielbild, darüber echtes Startbild, das ausblendet
    const s=klemm((e-.22)/.5,0,1),m=s*s*(3-2*s),y=this.yaw,g=this.pitch;if(e<.5)mal(w.a,w.p,o,1,0,y,g);else mal(w.b,w.q,o,1,0,y,g);if(m>0)mal(w.b,w.q,o,1,1,y,g);if(m<1)mal(w.a,w.p,o,1-m,1,y,g);gl.disable(gl.DEPTH_TEST)}
  #zeichneDirekt(w,t){const gl=this.gl,r=this.ruhig.matches,m=w.m*w.m*(3-2*w.m),dunkel=1-.10*Math.sin(Math.PI*w.m);gl.clearColor(.02,.02,.025,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const bild=(k,ort,vor,L,wisch)=>{this.fov=L[2];gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.bindVertexArray(this.vG);const nah=vor?ort.map((x,i)=>x+vor[i]):ort;this.#setz(this.gang,k,ort,t,true,L[0],L[1]);const u=this.gang.u,S=this.#spalten(k,ort,nah,L[0],L[1])||[[0,64]],n=this.nB;gl.uniform3fv(u.auge,nah);gl.uniform2f(u.schirm,this.c.width,this.c.height);gl.uniform1f(u.deck,r&&wisch?m:1);gl.uniform1f(u.echt,0);gl.uniform1f(u.scharf,1)
      if(wisch&&!r){const f=w.m,q=[0,1].map(i=>w.na[i]+(w.nb[i]-w.na[i])*f),l=Math.hypot(q[0],q[1])||1;gl.uniform4f(u.ankerL,w.S[0],w.S[1],q[0]/l,q[1]/l);const weit=2.75*Math.pow(f,1.22);gl.uniform4f(u.wisch,weit-.20,.13+.27*f,w.linie*(1-.35*f),w.ganz?.30*Math.pow(Math.sin(Math.PI*Math.min(1,f*1.15)),2):0)}else gl.uniform4f(u.wisch,0,0,0,0)
      const zug=()=>{for(const [i,z] of S)gl.drawElements(gl.TRIANGLES,z*n,gl.UNSIGNED_INT,i*n*4)};gl.clear(gl.DEPTH_BUFFER_BIT);if(wisch){gl.colorMask(false,false,false,false);zug();gl.colorMask(true,true,true,true);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}zug();gl.disable(gl.BLEND)}
    const schub=(d,x)=>d&&!r?d.map(v=>v*x):null,f=this.fov
    if(w.m<1){if(w.stand){gl.disable(gl.DEPTH_TEST);gl.useProgram(this.still.p);gl.bindVertexArray(this.vF);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.standT);gl.uniform1i(this.still.u.stand,0);gl.uniform4f(this.still.u.lage,w.S[0],w.S[1],1+(r?0:.10*w.k),dunkel);gl.drawArrays(gl.TRIANGLES,0,3)}else bild(w.a,w.p,schub(w.da,.07*w.k),w.A,false)}
    if(w.m>0)bild(w.b,w.q,schub(w.db,.07*(1-w.j)),w.B,true)
    this.fov=f;gl.disable(gl.DEPTH_TEST)}
}
