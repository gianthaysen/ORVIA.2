// ORVIA Basecamp · echte Hausgeometrie für die Kamerafahrten (v8-544)
// In Ruhe zeigt raum.js das fertig gerechnete Raumbild. In der Bewegung liegt dasselbe Bild auf der echten Geometrie des
// Hauses: Kanten, Geländer und Möbel bleiben an jeder Stelle der Fahrt gerade. Ein Raumbild gilt nur für Flächen, die sein
// Standpunkt wirklich sieht (Tiefenwürfel). Was kein Raumbild zeigt, füllt eine kleine vorberechnete Lichtkarte (ersatz-*.webp).
// Fehlt die Datei oder eine Grafikfunktion, fährt raum.js wie bisher über die gespeicherte Tiefe.
import {MeshoptDecoder} from './meshopt.js'
const WUERFEL=1024,FLAECHEN=[[1,0,0,0,-1,0],[-1,0,0,0,-1,0],[0,1,0,0,0,1],[0,-1,0,0,0,-1],[0,0,1,0,-1,0],[0,0,-1,0,-1,0]]
const VS=`#version 300 es
precision highp float;layout(location=0) in vec4 pos;layout(location=1) in vec4 nor;layout(location=2) in vec2 lm;uniform mat4 M;uniform vec3 nul,mass;out vec3 P;out vec3 N;out vec3 L;
void main(){P=nul+pos.xyz*mass;N=nor.xyz;L=vec3(lm,floor(pos.w*65535.+.5));gl_Position=M*vec4(P,1.);}`
const TIEF=`#version 300 es
precision highp float;in vec3 P;uniform vec3 auge;out vec4 aus;void main(){aus=vec4(distance(P,auge));}`
const VSF=`#version 300 es
layout(location=0) in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,1.,1.);}`
const MITTE=`
precision highp samplerCube;precision highp sampler2DArray;
uniform sampler2D bildA,bildB,aussen;uniform samplerCube tiefA,tiefB;uniform sampler2DArray ersatz;uniform vec2 grA,grB,schirm,frei;uniform vec3 ortA,ortB,rechts,hoch,vor;uniform vec2 linse,neu;uniform float eA,eB,ersatzAn;uniform vec4 luftB;out vec4 aus;
float lese(float y){return smoothstep(frei.x-.14,frei.x+.04,y)*(1.-smoothstep(frei.y-.04,frei.y+.10,y));}
vec3 kubik(sampler2D b,vec2 g,vec2 u){vec2 s=u*g-.5,f=fract(s);s=floor(s)+.5;vec2 a=f*(-.5+f*(1.-.5*f)),b1=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),w=b1+c,m=(s+c/w)/g,l=(s-1.)/g,r=(s+2.)/g;
 vec4 q=vec4(textureLod(b,vec2(m.x,l.y),0.).rgb,1.)*w.x*a.y+vec4(textureLod(b,vec2(l.x,m.y),0.).rgb,1.)*a.x*w.y+vec4(textureLod(b,m,0.).rgb,1.)*w.x*w.y+vec4(textureLod(b,vec2(r.x,m.y),0.).rgb,1.)*e.x*w.y+vec4(textureLod(b,vec2(m.x,r.y),0.).rgb,1.)*w.x*e.y;return clamp(q.rgb/q.a,0.,1.);}
// Anteil der Umgebung dieses Bildpunkts, den der Standpunkt sieht. Der kleine Ring hält Farbsäume der Möbelkanten fern.
float sieht(samplerCube t,vec3 q,float d,float c){vec3 a=normalize(cross(q,abs(q.z)<.9?vec3(0,0,1):vec3(1,0,0))),b=cross(q,a);float s=0.,e=.014+d*.0024/max(c,.12);
 for(int i=0;i<5;i++){vec2 o=i==0?vec2(0):.0021*vec2(i<3?1.:-1.,(i==1||i==3)?1.:-1.);s+=1.-smoothstep(e,e*2.,d-textureLod(t,q+a*o.x+b*o.y,0.).r);}return smoothstep(.55,1.,s*.2);}
vec4 eins(sampler2D b,vec2 g,samplerCube t,vec3 o,vec3 P,vec3 n,vec3 k,float da,float ein){if(ein<=0.)return vec4(0);vec3 v=P-o;float d=length(v);vec3 q=v/d;float c=abs(dot(q,n));if(c<.03)return vec4(0);float s=sieht(t,q,d,c);if(s<=0.)return vec4(0);
 float w=1.-dot(q,k),x=ein*s*smoothstep(.03,.12,c)/(2.*w+.0010+.02*max(d/da-1.,0.));return vec4(kubik(b,g,ab(q))*x,x);}
vec4 fern(sampler2D b,vec2 g,samplerCube t,vec3 o,vec3 d,float ein){if(ein<=0.)return vec4(0);float s=smoothstep(30.,60.,textureLod(t,d,0.).r)*ein*exp(-distance(auge,o)*3.);return s<=0.?vec4(0):vec4(kubik(b,g,ab(d))*s,s);}
vec3 schluss(vec3 c,vec3 d,float w){vec2 q=gl_FragCoord.xy/schirm*2.-1.;FREI=lese(q.y);
 float a=0.;if(luft.x>0.){bool in_=luft.y>.5;a=flocken(d,in_?17.:2.2,in_?1.05:.46,in_?.052:.021,zug[0],luft.x*.55,w)*(in_?.75:.62)+flocken(d,in_?28.:6.,in_?1.30:.80,in_?.072:.036,zug[1],luft.x*.75,w)*.72+flocken(d,in_?46.:15.,in_?1.75:1.35,in_?.095:.060,zug[2],luft.x*.9,w)*.58;}
 c=mix(c,schein,clamp(a*FREI,0.,.8));c=mix(c,schein*.92,faden(auge,d,w)*FREI);vec3 g=brand(auge,d,feuer[0],w)+brand(auge,d,feuer[1],w);c=1.-(1.-c)*(1.-clamp(g,0.,1.));
 if(tafelAn>0.){vec4 m=wand(auge,d,w);c=c*(1.-m.a)+m.rgb*tafelAn;}c=hebe(c);return c*(1.-.10*dot(q,q)*.5);}
`
const FS=MITTE+`in vec3 P;in vec3 N;in vec3 L;
void main(){vec3 v=P-auge;float w=length(v);vec3 k=v/w,n=normalize(N);vec4 s=eins(bildA,grA,tiefA,ortA,P,n,k,w,eA)+eins(bildB,grB,tiefB,ortB,P,n,k,w,eB);
 if(s.a<4.)s+=vec4(texture(ersatz,L).rgb,1.)*(.30*(1.-s.a/4.));aus=vec4(schluss(s.rgb/max(s.a,1e-4),k,w),1.);}`
const HS=MITTE+`in vec2 q;void main(){vec3 d=normalize(vor+rechts*q.x*linse.x+hoch*q.y*linse.y);vec4 s=fern(bildA,grA,tiefA,ortA,d,eA)+fern(bildB,grB,tiefB,ortB,d,eB);s+=vec4(textureLod(aussen,ab(d),0.).rgb,1.)*1e-5;aus=vec4(schluss(s.rgb/s.a,d,90.),1.);}`

export class Haus{
  constructor(gl,kopf,pfad){this.gl=gl;this.kopf=kopf;this.pfad=pfad;this.wuerfel=new Map();this.licht=null;this.bereit=false;this.auftrag=[]}
  static geht(gl){return !!(gl.getExtension('EXT_color_buffer_half_float')||gl.getExtension('EXT_color_buffer_float'))&&MeshoptDecoder.supported}
  #bau(v,f){const gl=this.gl,p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);p['s'+t]=h}gl.linkProgram(p);return p}
  // Übersetzen darf dauern, soll aber nichts anhalten: erst nach dem Laden nachsehen
  #pruef(p){const gl=this.gl;if(!gl.getProgramParameter(p,gl.LINK_STATUS)){if(gl.isContextLost())return null;throw Error('Haus: '+(gl.getShaderInfoLog(p['s'+gl.FRAGMENT_SHADER])||gl.getShaderInfoLog(p['s'+gl.VERTEX_SHADER])||gl.getProgramInfoLog(p)))}const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return {p,u}}
  async lade(){if(this.laeuft)return this.laeuft;return this.laeuft=(async()=>{const gl=this.gl,ps=[this.#bau(VS,this.kopf+FS),this.#bau(VSF,this.kopf+HS),this.#bau(VS,TIEF)],[b]=await Promise.all([fetch(this.pfad+'haus.bin').then(r=>{if(!r.ok)throw Error('haus.bin '+r.status);return r.arrayBuffer()}),MeshoptDecoder.ready])
      const n=new DataView(b).getUint32(0,true),K=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o=4+n,V=new Uint8Array(K.punkte*16),I=new Uint8Array(K.ecken*4);if(K.fassung!==1)throw Error('haus.bin passt nicht')
      const pa=()=>new Promise(r=>setTimeout(r,0));MeshoptDecoder.decodeGltfBuffer(V,K.punkte,16,new Uint8Array(b,o,K.v),'ATTRIBUTES');await pa();MeshoptDecoder.decodeGltfBuffer(I,K.ecken,4,new Uint8Array(b,o+K.v,K.i),'TRIANGLES');await pa();if(gl.isContextLost())return
      this.vA=gl.createVertexArray();gl.bindVertexArray(this.vA);const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.UNSIGNED_SHORT,true,16,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.BYTE,true,16,8);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.UNSIGNED_SHORT,true,16,12);gl.bindVertexArray(null)
      this.vF=gl.createVertexArray();gl.bindVertexArray(this.vF);const fb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,fb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.bindVertexArray(null)
      await pa();[this.haupt,this.hinten,this.tief]=ps.map(p=>this.#pruef(p));this.K=K;this.mass=K.mass.map(x=>x);this.fb=gl.createFramebuffer();this.rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,this.rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,WUERFEL,WUERFEL);this.bereit=!!(this.haupt&&this.hinten&&this.tief)})()}
  /** Füllbild und Landschaft der Lichtstimmung */
  async stimmung(l){if(!this.bereit||this.licht===l)return;const gl=this.gl,b=u=>fetch(this.pfad+u).then(r=>{if(!r.ok)throw Error(u+' '+r.status);return r.blob()}).then(x=>createImageBitmap(x,{premultiplyAlpha:'none',colorSpaceConversion:'none'}));const [e,a]=await Promise.all([b(`ersatz-${l}.webp`),b(`aussen-${l}.webp`)]);if(gl.isContextLost())return
    const W=e.width,t=gl.createTexture(),n=e.height/W,c=new OffscreenCanvas(W,e.height),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(e,0,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA8,W,W,n);for(let i=0;i<n;i++)gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,W,W,1,gl.RGBA,gl.UNSIGNED_BYTE,x.getImageData(0,i*W,W,W))
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v)
    const s=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,s);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,a);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
    e.close();a.close();if(this.ersatz){gl.deleteTexture(this.ersatz);gl.deleteTexture(this.aussen)}this.ersatz=t;this.aussen=s;this.licht=l}
  /** Tiefenwürfel eines Standpunkts. Eine Seite je Aufruf, damit die Vorbereitung unsichtbar bleibt. */
  richte(n,ort,ganz){let w=this.wuerfel.get(n);if(!this.bereit)return false;if(w&&w.seite>5){w.t=performance.now();return true}const gl=this.gl
    if(!w){while(this.wuerfel.size>=11){const [k,x]=[...this.wuerfel].reduce((a,b)=>a[1].t<b[1].t?a:b);gl.deleteTexture(x.tex);this.wuerfel.delete(k)}w={tex:gl.createTexture(),seite:0,t:performance.now()};gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_CUBE_MAP,w.tex);gl.texStorage2D(gl.TEXTURE_CUBE_MAP,1,gl.R16F,WUERFEL,WUERFEL);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_CUBE_MAP,k,v);this.wuerfel.set(n,w)}
    const {p,u}=this.tief;gl.useProgram(p);gl.bindVertexArray(this.vA);gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.rb);gl.viewport(0,0,WUERFEL,WUERFEL);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.uniform3fv(u.auge,ort);gl.uniform3fv(u.nul,this.K.nul);gl.uniform3fv(u.mass,this.mass)
    do{const i=w.seite,f=FLAECHEN[i],vor=f.slice(0,3),runter=f.slice(3),re=[vor[1]*runter[2]-vor[2]*runter[1],vor[2]*runter[0]-vor[0]*runter[2],vor[0]*runter[1]-vor[1]*runter[0]],M=matrix(ort,re,runter,vor,1,1,.03,200);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,w.tex,0);if(!i&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.bindFramebuffer(gl.FRAMEBUFFER,null);this.bereit=false;return false}
      gl.clearBufferfv(gl.COLOR,0,[500,0,0,1]);gl.clearBufferfv(gl.DEPTH,0,[1]);gl.uniformMatrix4fv(u.M,false,M);this.#teile(M);w.seite++}while(ganz&&w.seite<6)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);return w.seite>5}
  // Nur Hausteile zeichnen, die im Blickfeld liegen. Nachbarn werden zu einem Aufruf zusammengefasst.
  #teile(M){const gl=this.gl;let a=-1,z=0;this.gezeichnet=0;this.aufrufe=0;const los=()=>{if(a>=0){gl.drawElements(gl.TRIANGLES,z,gl.UNSIGNED_INT,a*4);this.gezeichnet+=z/3;this.aufrufe++}a=-1;z=0};for(const [i,n,x0,y0,z0,x1,y1,z1] of this.K.teile){let drin=true;for(let e=0;e<5&&drin;e++){const s=e&1?-1:1,r=e>>1,A=e<4?[0,1,2,3].map(c=>M[c*4+3]+s*M[c*4+r]):[0,1,2,3].map(c=>M[c*4+3]);if(A[0]*(A[0]>0?x1:x0)+A[1]*(A[1]>0?y1:y0)+A[2]*(A[2]>0?z1:z0)+A[3]<0)drin=false}
      if(!drin){los();continue}if(a>=0&&a+z===i)z+=n;else{los();a=i;z=n}}los()}
  /** k: {auge,achsen,linse,A,B,setz(uniforms,zeit)} · A,B: {n,ort,tex,gr,ein} */
  zeichne(k){const gl=this.gl,W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,A=k.A,B=k.B||k.A,wA=this.wuerfel.get(A.n),wB=this.wuerfel.get(B.n);if(!wA||!wB||wA.seite<6||wB.seite<6||!this.ersatz)return false;wA.t=wB.t=performance.now()
    const {vor,rechts,hoch}=k.achsen,M=matrix(k.auge,rechts,hoch,vor,k.linse[0],k.linse[1],.03,300);gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.clearColor(.02,.02,.025,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    for(const o of [this.haupt,this.hinten]){const u=o.u,b=(i,z,t,n)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(z,t);if(u[n])gl.uniform1i(u[n],i)};gl.useProgram(o.p);k.setz(u);b(4,gl.TEXTURE_2D,A.tex,'bildA');b(5,gl.TEXTURE_2D,B.tex,'bildB');b(6,gl.TEXTURE_CUBE_MAP,wA.tex,'tiefA');b(7,gl.TEXTURE_CUBE_MAP,wB.tex,'tiefB');b(8,gl.TEXTURE_2D_ARRAY,this.ersatz,'ersatz');b(9,gl.TEXTURE_2D,this.aussen,'aussen')
      gl.uniform2fv(u.grA,A.gr);gl.uniform2fv(u.grB,B.gr);gl.uniform3fv(u.ortA,A.ort);gl.uniform3fv(u.ortB,B.ort);gl.uniform1f(u.eA,A.ein);gl.uniform1f(u.eB,k.B?B.ein:0);gl.uniform3fv(u.auge,k.auge);gl.uniform2f(u.schirm,W,H)
      if(o===this.haupt){gl.uniformMatrix4fv(u.M,false,M);gl.uniform3fv(u.nul,this.K.nul);gl.uniform3fv(u.mass,this.mass);gl.bindVertexArray(this.vA);this.#teile(M)}else{gl.uniform3fv(u.vor,vor);gl.uniform3fv(u.rechts,rechts);gl.uniform3fv(u.hoch,hoch);gl.uniform2fv(u.linse,k.linse);gl.bindVertexArray(this.vF);gl.drawArrays(gl.TRIANGLES,0,3)}}
    gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);gl.activeTexture(gl.TEXTURE0);return true}
  /** Tiefenwürfel freigeben (Speicher). Geometrie bleibt, sie braucht nur wenige Megabyte. */
  leeren(){for(const w of this.wuerfel.values())this.gl.deleteTexture(w.tex);this.wuerfel.clear();for(const t of [this.ersatz,this.aussen])if(t)this.gl.deleteTexture(t);this.ersatz=this.aussen=this.licht=null}
}
// Blickmatrix (spaltenweise) aus Kameraachsen und halber Bildweite
function matrix(o,r,h,v,lx,ly,n,f){const s=a=>-(a[0]*o[0]+a[1]*o[1]+a[2]*o[2]),A=(f+n)/(f-n),B=-2*f*n/(f-n),R=s(r)/lx,H=s(h)/ly,V=s(v);return new Float32Array([r[0]/lx,h[0]/ly,A*v[0],v[0],r[1]/lx,h[1]/ly,A*v[1],v[1],r[2]/lx,h[2]/ly,A*v[2],v[2],R,H,A*V+B,V])}
