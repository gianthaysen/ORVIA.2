// ORVIA Gipfelpfad 06. Fotorealistischer Renderer im Worker. Berggeometrie unverändert aus 02.2.
// Das Basecamp am Ufer (v8-542) ist ein freigestelltes Bild der 3D-Szene, aus der App-Kamera und im selben Licht gerechnet.
// Ein einfacher Baukörper mit gleichen Maßen wirft den Schatten und das Spiegelbild. Solange das Bild lädt, ist er zu sehen.
'use strict'
const cv=new OffscreenCanvas(2,2),gl=cv.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:false,powerPreference:'high-performance'})
function fail(msg){throw Error(msg)}
if(!gl)fail('WebGL 2 erforderlich')
if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))fail('HDR-Ziel fehlt')
let seed=74125
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),{sin,cos,abs,min,max,pow,hypot}=Math,table=Uint8Array.from({length:65536},()=>rand()*255)
function noise(x,z){
 let i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j
 a*=a*(3-2*a);b*=b*(3-2*b)
 let p=(i&255),q=(i+1)&255,r=(j&255)*256,s=((j+1)&255)*256
 return (((1-a)*table[r+p]+a*table[r+q])*(1-b)+((1-a)*table[s+p]+a*table[s+q])*b)/127.5-1
}
const capacity=1400000,positions=new Float32Array(capacity*3),indices=new Uint32Array(capacity*6),normals=new Float32Array(capacity*3)
let np=0,ni=0
const grids=[];function sheet(nx,nz,fn,passes=1){
 grids.push([np,nx,nz]);const start=np,stride=nx+1
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
 let k=np++,p=fn(i/nx,j/nz)
 positions.set(p,3*k)
 if(i*j){
 let a=k-stride-1,b=k-1,c=k,d=k-stride
 indices.set((i+j)%2?[a,b,c,c,d,a]:[a,b,d,d,b,c],ni);ni+=6
 }}
 const tmp=new Float32Array((np-start)*3)
 for(let t=0;t<passes;t++){
 for(let j=1;j<nz;j++)for(let i=1;i<nx;i++){
 let k=3*(start+j*stride+i)
 for(let m=k;m<k+3;m++)tmp[m-start*3]=positions[m]*.52+.12*(positions[m-3]+positions[m+3]+positions[m-3*stride]+positions[m+3*stride])
 }
 for(let j=1;j<nz;j++){let l=3*(j*stride+1);positions.set(tmp.subarray(l,l+3*(nx-1)),start*3+l)}
 }
}
function smoothMax(a,b,k){let u=max(0,k-abs(a-b));return max(a,b)+u*u/(4*k)}
function fractal(x,z,k=5){
 let s=0,w=.53
 for(let i=0;i<k;i++){s+=noise(x,z)*w;let a=x*1.77+z*1.05;z=z*1.77-x*1.05;x=a;w*=.52}
 return s}
function ridge(x,z){
 let u=x+.034*fractal(x*6,z*4,3),v=z+.053*fractal(x*5+10,z*6,3)
 let flow=.014*fractal(9*x,7*z);let base=.14-.26*z+.06*fractal(x*3,z*3),a=0
 for(let [X,Z,H,w,l,s] of towers){
 let dz=v-Z,dx=u-X-dz*s
 if(abs(dx)>.68||abs(dz)>1.05)continue
 let t=abs(dx),r=max(t/w,abs(dz)/l,abs(dx*.83+dz*.46)/w)
 let crown=H-.161*r-.094*smoothMax(0,r-.45,.22)
 let talus=H*.72-.48*abs(z-Z)-.65*abs(x-X-(z-Z)*s*.36+flow)
 let rib=H*.83-.97*abs(dz)-1.49*t
 a=smoothMax(a,smoothMax(crown,smoothMax(rib,talus,.036),.029),.014)
 }
 // One high point, with a broken lateral divide and branching downhill arêtes.
 let t=z+.1,dx=x-.047+.048*fractal(7*x,4*z,4)+.036*sin(t*9),dz=t+.061*fractal(x*7,z*6,4)
 let h=dx+.2*dz,r=abs(h),front=abs(dz-.23*h+.052*sin(11*h))
 let crest=1.44-(h<0?.94:1.13)*r-.067*abs(sin(h*15))+.082*max(0,1-abs(h+.235)*10)+.048*fractal(19*h,2*z,3)
 let wall=crest-.78*front-1.28*max(0,front-.085)
 let toe=max(0,dz),fan=dx/(1+.98*toe)
 let prow=1.407-1.18*abs(dz)-2.48*abs(dx+.38*dz+.034*sin(dz*12))
 let east=1.265-.98*abs(dz)-2.18*abs(dx-.52*dz-.058-.024*sin(15*dz))
 let west=1.21-.97*abs(dz)-1.78*abs(dx+.71*dz+.196)
 let apron=1.16-1.04*abs(dz)-1.04*abs(dx+.09*dz)
 let gullies=abs(fractal(fan*19+dz*2.7,dz*6,4))+.32*abs(fractal(fan*62,dz*6,3))
 let ledges=1.09-.76*abs(dz)-1.51*abs(dx-.34+.29*dz+.046*sin(14*dz))
 let bench=1.08-.69*abs(dz)-1.76*abs(dx+.39-.16*dz+.037*sin(16*dz))
 // Secondary arêtes split off the main divide. Break up the long vertical faces.
 let fork=1.30-1.11*abs(dz)-2.5*abs(dx+.64*dz+.095+.027*sin(17*dz))
 let spur=1.18-.92*abs(dz)-2.14*abs(dx-.82*dz-.174+.029*sin(12*dz))
 let mass=max(wall,prow,east,west,apron,ledges,bench,fork,spur)-min(.074,.022+.16*abs(dz))*gullies
 a=smoothMax(a*(.88+.09*sin(8*x+1.5)+.055*noise(13*x,z)),mass,.034)
 a=max(a,.62-.44*abs(z-.11)-.49*abs(x+.16-.27*z)+.045*fractal(x*5,z*5),.67-.49*abs(z-.02)-.78*abs(x-.33-.57*z)+.042*fractal(x*7,z*6));let f=fractal(u*18,v*11)
 // Glacial trough between the central arête and the eastern buttress.
 const along=z+.06, axis=x-.072-.11*sin(4*along)+.055*along
 const span=.11+.22*max(0,along)
 // A continuous firn basin descends between two broken buttresses.
 const trough=(axis+.045*sin(along*10+.45)+.023*f)/span
 const bed=1.056-.79*along-.282*along*along-.216*trough*trough+.008*f+.016*sin(14*along+3*trough)*min(1,abs(trough))
 const rockBed=max(base,a+(.032*f+.008*fractal(x*65,z*48)+.002*noise(124*x,118*z))*max(.21,min(1,(a-.46)*4)))-.12*z
 const snowbed=max(bed, .86-.74*along-1.6*abs(x+.23+.14*along+.04*sin(z*9))+.016*f)
 const uBed=max(0,min(1,(along-.13)*5,(1.08-along)*6))
 return rockBed+uBed*uBed*(3-2*uBed)*(smoothMax(rockBed,snowbed,.09)-rockBed)
}
const towers=[[-2.08,.04,.68,.27,.25,.32],[-1.85,.18,.79,.19,.22,.21],[1.84,.13,.8,.23,.25,-.2],[2.12,.06,.65,.31,.16,-.42],
 [-1.52,-.08,.72,.26,.23,.1],[-1.2,-.33,.79,.18,.16,.3],[-1.02,-.18,.74,.15,.13,.5],[-.89,-.32,.82,.133,.125,.4],[-.738,-.13,1.005,.074,.115,.39],[-.657,-.16,.94,.068,.14,.42],[-.56,-.11,.82,.078,.115,.29],[-.418,-.37,.77,.15,.12,.17],[-.32,-.24,.84,.069,.083,.4],[-.24,.08,1.008,.076,.114,-.34],[-.162,.012,.936,.078,.077,-.46],[-.12,.25,.77,.067,.068,-.56],[.017,-.25,1.031,.076,.117,-.31],[.096,-.22,1.068,.103,.154,-.4],[.208,-.23,1.01,.087,.104,-.26],[.321,-.265,.935,.123,.14,-.33],[.409,-.1,.966,.054,.106,-.15],[.526,-.17,.834,.135,.107,-.39],[.638,-.11,.795,.12,.09,-.36],[.74,-.08,.88,.093,.132,-.46],[.86,.02,.867,.159,.18,-.34],[1.13,-.11,.91,.185,.16,-.44],[1.335,.11,.986,.15,.18,-.27],[1.51,.03,.91,.11,.13,-.3]]
sheet(1070,590,(i,j)=>{
 let x=4.4*i-2.2,z=j*2.35-1.08,y=ridge(x,z),g=max(0,min(1,(y-.46)*4))
 return [x+.013*g*sin(y*8+z*3),y,z+g*(.012*fractal(x*10+y*2,y*9,4)+.004*fractal(x*28,y*58,3))]})
sheet(370,56,(i,j)=>{let x=i*5-2.5,z=j*1.4-2.38;return [x,.695+.137*sin(4.85*x+.5)-.065*x+.24*fractal(4*x,z*2)+.085*fractal(24*x,z*19)-abs(j-.4)*1.13,z]})
sheet(555,206,(i,j)=>{let x=i*3.4-1.7,z=.29+j*.99,u=x+.041*fractal(5*x,6*z),v=z+.034*fractal(x*7,z*9);let y=max(.47-.72*abs(v-.59+.37*u)-.57*abs(u+.68),.52-.82*abs(v-.67-.3*u)-.53*abs(u-.72))
 return [x,y+.048*fractal(9*x,z*8)+.009*fractal(49*x,z*42)-.07,z]})
const groundIndex=ni
const mountainEnd=np
function valley(x,z){
 let u=x+.09*sin(z*9),v=z-1.49+.06*sin(x*7)
 let lake=hypot(u*1.52,v*2.48)-.91+.17*fractal(x*7,z*8)+.045*fractal(26*x,19*z)
 let ground=.055+.14*Math.tanh(lake*1.3)+.068*fractal(x*3,z*3)+.009*fractal(x*19,z*17)+.002*fractal(x*58,z*52)+.08*max(0,1.18-z)+.06*abs(x)+-.08*max(0,z-2.04)
 // A shallow meadow leads to the shore. Keep the two banks above water.
 let corridor=max(0,min(1,(z-1.6)*6,(.54-abs(x+.06*sin(z*9)))*4))
 let floor=.062+.108*(z-2.43)+.011*fractal(5*x,4*z)+.004*fractal(x*28,z*23)
 // Let the wooded spurs frame a lower, open snow chute at the far shore.
 let spur=max(0,min(1,(abs(x-.03)-.09)*3))**2
 ground+=max(0,min(1,(1.55-z)*3.2))*(.112*spur-.046+.023*sin(x*14+z*2))
 let bank=.042+ground+(min(ground,floor)-ground)*corridor*corridor*(3-2*corridor)
 // Always intersect the near ground across the entire horizontal pan.
 return z<=2.65?bank:bank+(min(.174,.12+.04*(z-2.65)+.012*fractal(x*6,z*4))-bank)*min(1,(z-2.65)*1.6)
}
// Bauplatz des Basecamps: nur die Bodenfläche wird eben, der Berg bleibt unverändert
const HS=.0145,GR=HS/.0105,CAMP={x:-.30,z:2.45,y:.134,r:.078*GR,turn:-.137}
const hausU=(x,z,C=CAMP)=>(x-C.x)*cos(C.turn)-(z-C.z)*sin(C.turn),hausV=(x,z,C=CAMP)=>(x-C.x)*sin(C.turn)+(z-C.z)*cos(C.turn)
function site(x,z,C=CAMP,g=GR){const u=hausU(x,z,C)/g,v=hausV(x,z,C)/g,e=hypot(max(0,-.132-u)/.085+max(0,u-.108)/.032,max(0,-.082-v)/.05+max(0,v-.30)/.06),t=max(0,min(1,1-e));return valley(x,z)*(1-t*t*(3-2*t))+C.y*t*t*(3-2*t)}
const imWeg=(x,z,C=CAMP,g=GR)=>{const u=hausU(x,z,C)/g,v=hausV(x,z,C)/g;return u>-.135&&u<.125&&v>-.10&&v<.33}
// Der Bauplatz bis v8-541 bestimmt weiter, welche Steine und Bäume entstehen. So bleibt der übrige Wald Baum für Baum gleich.
const ALT={x:-.385,z:2.43,y:.134,turn:-.137},frei=(x,z)=>imWeg(x,z,ALT,1)?-1:site(x,z,ALT,1)
sheet(552,318,(i,j)=>{let x=4.8*i-2.4,z=.45+j*3.13;return [x,site(x,z),z]})
const waterStart=np
sheet(1,1,(i,j)=>[i*2.3-1.15,.107,.85+j*1.78],0)
const stoneIndex=ni,stoneStart=np
for(let k=0;k<2800;k++){
 let x=2.9*rand()-1.45,z=.9+rand()*1.97,y=frei(x,z),r=.002+.018*rand()**5
 if(y<.098||rand()>.42+fractal(x*6,z*6))continue
 y=imWeg(x,z)?-9:site(x,z)
 let t=np
 for(let j=0;j<7;j++){
 let a=j*6.283/7,s=r*(.77+.47*rand())
 positions.set([x+s*cos(a),y+r*(.55*rand()-.29),z+s*sin(a)],np++*3)}
 positions.set([x-.34*r,y+r*(.26+.54*rand()),z+.47*r],np++*3);positions.set([x,y-r*1.6,z],np++*3)
 for(let j=0;j<7;j++){indices.set([t+7,t+(j+1)%7,t+j,t+8,t+j,t+(j+1)%7],ni);ni+=6}
}
const stands=Array.from({length:8},()=>[]);const treeStart=np,treeIndex=ni
for(let i=0;i<14700;i++){
 let x=rand()*3.5-1.75,z=rand()*2.02+.72,y=frei(x,z)
 if(y<.117||y>.367||fractal(x*4,z*4)+.31*noise(x*17,z*23)<-.045||z>1.82&&abs(x)<.39+.08*sin(z*18)||z>2.18)continue
 let h=(.029+rand()**1.56*.075)*(.96+.32*noise(x*7,z*8)+.11*noise(28*x,z*27)),w=h*(.276+.113*rand()),t=np,idx=Math.floor(rand()*4)+(fractal(x*2+16,z*4)+.42*rand()>.4?4:0)
 let angle=rand()*6.283,scale=w/.245/h
 // Smaller distant groves, taller side groups, and a winding clearing.
 let gap=abs(x-.055-.095*sin(7*z))
 if(z<1.53&&gap<.042+.045*noise(x*9,z*6))continue
 h*=min(1.34,.57+.43*max(0,z-.87)+.47*min(1,gap*2.3)+.19*noise(13*x,z*11))
 scale*=.84+.24*rand()
 let tint=.82+.39*rand(),variety=rand();rand()
 if(z<1.28){
 let [start,n,m]=grids[2],i=Math.round((x+1.7)*n/3.4),j=Math.round((z-.29)*m/.99)
 if(i>=0&&i<=n&&positions[3*(start+j*(n+1)+i)+1]>y+.003)continue
 }
 stands[idx].push(x,y-.003,z,h/22,cos(angle)*scale,sin(angle)*scale,tint,variety)
}
const meadowStart=np
for(let k=0;k<11000;k++){
 let x=rand()*2.2-1.1,z=1.61+rand()*.63,y=frei(x,z)
 if(y<.119||noise(x*15,z*12)<-.4)continue
 for(let b=0;b<4;b++){
 let X=x+.016*rand(),Z=z+.017*rand(),Y=frei(X,Z)-.003,h=.005+.011*rand(),w=.00065+.00092*rand(),a=np
 positions.set([X-w,Y,Z,X+w,Y,Z,X+.009*(rand()-.36),Y+h,Z+.003],np*3)
 normals.set([0,.36,1,0,.36,1,0,.99,1],np*3);np+=3;indices.set([a,a+1,a+2],ni);ni+=3
 }}
const pts=positions.subarray(0,np*3),tris=indices.subarray(0,ni)
function surface(){
 normals.fill(0,0,treeStart*3)
 for(let i=0;i<treeIndex;i+=3){
 let a=3*tris[i],b=3*tris[i+1],c=3*tris[i+2]
 let x=pts[b]-pts[a],y=pts[b+1]-pts[a+1],z=pts[b+2]-pts[a+2],u=pts[c]-pts[a],v=pts[c+1]-pts[a+1],w=pts[c+2]-pts[a+2]
 let X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
 let r=1/Math.sqrt(hypot(X,Y,Z)+1e-14)
 for(let t=i;t<i+3;t++){let q=tris[t]*3;normals[q]+=X*r;normals[q+1]+=Y*r;normals[q+2]+=Z*r}
 }
 for(let i=0;i<treeStart*3;i+=3){let r=1/(hypot(normals[i],normals[i+1],normals[i+2])||1);normals[i]*=r;normals[i+1]*=r;normals[i+2]*=r}
}
// Store a smoothed terrain normal and local shelter independently of the
// fine fractured rock. The snow cover can bridge small cracks in winter.
const pack=new Uint8Array(np*4)
{
 const [,nx,nz]=grids[0],stride=nx+1
 const heights=new Float32Array(stride*(nz+1)),temp=new Float32Array(heights.length)
 for(let i=0;i<heights.length;i++)heights[i]=pts[3*i+1]
 for(const r of [3,6,9]){
   for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
     let k=j*stride+i
     temp[k]=(heights[k]*2+heights[k-min(i,r)]+heights[k+min(nx-i,r)])*.25
   }
   for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
     let k=j*stride+i
     heights[k]=(temp[k]*2+temp[k-min(j,r)*stride]+temp[k+min(nz-j,r)*stride])*.25
   }
 }
 for(let j=1;j<nz;j++)for(let i=1;i<nx;i++){
   let k=j*stride+i,o=k*4
   let x=(heights[k-1]-heights[k+1])*nx/8.8,z=(heights[k-stride]-heights[k+stride])*nz/4.7
   let h=1/Math.sqrt(1+x*x+z*z)
   pack[o]=127.5*(1+x*h);pack[o+1]=127.5*(1+h);pack[o+2]=127.5*(1+z*h)
   pack[o+3]=255*max(0,min(1,.49+(heights[k]-pts[3*k+1])*12))
 }
}
surface()
for(let i=0;i<mountainEnd*3;i+=3){
 let x=pts[i],y=pts[i+1],z=pts[i+2],u=x+.63*z
 let bed=y+.28*x-.04*z+.004*fractal(x*23,y*15,3);let f=.0017*Math.tanh(5*noise(u*6,bed*35))+.0018*Math.tanh(4*noise((x-z*.49)*31,y*5))+.007*fractal(u*17,y*26,3)+fractal((x-z)*54,y*76,3)*.002
 // Coherent inclined joints and fluted rock ribs on steep exposures.
 let rake=x+.27*y-.34*z+.027*noise(10*x,6*y)+.034*sin(8*y+5*x)
 let hard=1-min(1,abs(normals[i+1])*1.44)
 f+=hard*(.017*(.37-abs(noise(34*rake,8*bed)))+.006*noise(69*rake,18*bed)+.002*noise(123*rake,58*bed))
 for(let t=0;t<3;t++)pts[i+t]+=normals[i+t]*f*(1-.42*max(0,min(1,(z-.23)/.44)))
}
surface()
// Bake multi-scale concavity into normal magnitude. Direction stays unit after shader normalization.
for(const [start,n,m] of grids.slice(0,3)){
 const row=3*(n+1)
 for(let j=2;j<m-1;j++)for(let i=2;i<n-1;i++){
   let k=3*(start+j*(n+1)+i),v=0
   for(let r=2;r<=32;r*=4){
     if(i<r||j<r||i+r>n||j+r>m)break
     let d=pts[k+1]
     let bend=pts[k+1+r*3]+pts[k+1-r*3]+pts[k+1+r*row]+pts[k+1-r*row]-4*d
     v+=min(1,max(0,bend/(.012*r)))
   }
   let ao=1-.18*v
   normals[k]*=ao;normals[k+1]*=ao;normals[k+2]*=ao
 }
}
/* ==================================================================== Licht
   Atmosphäre: Einfachstreuung (Rayleigh, Mie, Ozon) über eine Kugelerde.
   Daraus entstehen HDR-Himmelskarte, Umgebungslicht (SH9) und Sonnenfarbe. */
const RE=6360,RA=6420,BR=[.0058,.0135,.0331],BM=.0042,BO=[.00065,.00188,.000085]
function shell(o,d,R){const b=o[0]*d[0]+o[1]*d[1]+o[2]*d[2],c=o[0]*o[0]+o[1]*o[1]+o[2]*o[2]-R*R,q=b*b-c;return q<0?null:[-b-Math.sqrt(q),-b+Math.sqrt(q)]}
function density(h){return [Math.exp(-h/8),Math.exp(-h/1.2),max(0,1-abs(h-25)/15)]}
function transmit(o,d){
 const g=shell(o,d,RE);if(g&&g[0]>0)return null
 const t=shell(o,d,RA)[1],n=8,s=[0,0,0]
 for(let i=0;i<n;i++){const a=(i+.5)/n,k=t*a*a,w=t*2*a/n,q=density(hypot(o[0]+d[0]*k,o[1]+d[1]*k,o[2]+d[2]*k)-RE);for(let j=0;j<3;j++)s[j]+=q[j]*w}
 return BR.map((b,j)=>Math.exp(-(b*s[0]+BM*1.1*s[1]+BO[j]*s[2])))
}
function scatter(d,sun){
 const o=[0,RE+1.6,0],g=shell(o,d,RE),t=g&&g[0]>0?g[0]:shell(o,d,RA)[1],n=14,s=[0,0,0],c=[0,0,0]
 const mu=d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2],pr=.0597*(1+mu*mu),G=.76,pm=.0796*(1-G*G)/pow(1+G*G-2*G*mu,1.5)
 for(let i=0;i<n;i++){
  const a=(i+.5)/n,k=t*a*a,w=t*2*a/n,p=[o[0]+d[0]*k,o[1]+d[1]*k,o[2]+d[2]*k],q=density(hypot(...p)-RE)
  for(let j=0;j<3;j++)s[j]+=q[j]*w*.5
  const T=transmit(p,sun),h=hypot(...p)-RE
  for(let j=0;j<3;j++){
   const view=Math.exp(-(BR[j]*s[0]+BM*1.1*s[1]+BO[j]*s[2]))
   // Mehrfachstreuung als isotroper Anteil
   const lit=T?pow(T[j],.60):0,multi=[.030,.034,.044][j]*((T?pow(T[j],.38):0)+.10*Math.exp(-max(0,-sun[1])*26))
   c[j]+=view*w*(q[0]*BR[j]*(lit*pr+multi)+q[1]*BM*((T?pow(T[j],.8):0)*pm+multi))
  }
  for(let j=0;j<3;j++)s[j]+=q[j]*w*.5
 }
 return c.map(x=>x*22)
}
const SKYW=96,SKYH=64
function daylight(elevation,az,moonLight){
 const e=elevation*.0174533,sun=[sin(az)*cos(e),sin(e),cos(az)*cos(e)]
 const map=new Float32Array(SKYW*SKYH*4),sh=Array.from({length:9},()=>[0,0,0]);let total=0
 const dark=max(0,min(1,(-elevation-1)/9)),glow=.35+.65*moonLight,dusk=Math.exp(-(((elevation-.5)/6.5)**2))
 for(let y=0;y<SKYH;y++)for(let x=0;x<SKYW;x++){
  const v=y/(SKYH-1),el=v*v*1.5708,a=(x/SKYW)*6.283185,d=[sin(a)*cos(el),sin(el),cos(a)*cos(el)],c=scatter(d,sun)
  const night=[.0032,.0062,.0135].map((n,j)=>n*glow*(1+[1.4,1.5,1.35][j]*Math.exp(-el*4)))
  // Dämmerung: Gegendämmerungsbogen in Rosa über blauem Erdschatten, Zenit kühler
  const raw=c.slice()
  if(dusk>.01){const l=c[0]*.2126+c[1]*.7152+c[2]*.0722,arch=.86*dusk*Math.exp(-(((el-.13)/.15)**2)),base=.55*dusk*Math.exp(-el*22),top=.42*dusk*min(1,max(0,(el-.24)*4)),near=.5+.5*(d[0]*sun[0]+d[2]*sun[2])
   const pink=[1.62+.25*near,.84,.92-.34*near],low=[1.12+.5*near,.90,1.02-.35*near],zen=[.58,.92,1.62]
   for(let j=0;j<3;j++){c[j]=mix3(c[j],l*1.12*pink[j],arch);c[j]=mix3(c[j],l*low[j],base);c[j]=mix3(c[j],l*zen[j],top)}}
  for(let j=0;j<3;j++){c[j]+=night[j]*dark;map[4*(y*SKYW+x)+j]=c[j]}
  map[4*(y*SKYW+x)+3]=1
  const w=cos(el)*max(v,.5/SKYH)*2*1.5708/(SKYH-1)*6.283185/SKYW,B=[.282095,.488603*d[1],.488603*d[2],.488603*d[0],1.092548*d[0]*d[1],1.092548*d[1]*d[2],.315392*(3*d[2]*d[2]-1),1.092548*d[0]*d[2],.546274*(d[0]*d[0]-d[1]*d[1])]
  total+=w;for(let i=0;i<9;i++)for(let j=0;j<3;j++)sh[i][j]+=(c[j]*.28+(raw[j]+night[j]*dark)*.72)*B[i]*w
 }
 // Kosinusfaltung (Ramamoorthi), Ergebnis ist Bestrahlungsstärke / Pi
 const A=[1,2/3,2/3,2/3,.25,.25,.25,.25,.25]
 return {map,sun,sh:sh.map((c,i)=>c.map((x,j)=>x*A[i]*[1.62,1.72,1.86][j]))}
}

/* ============================================= Rauschkarten mit Normalen
   R Höhe · G,B Steigung · A Risse. Nahtlos kachelbar, mit Mip-Stufen. */
function tile(n,fn,k){
 const h=new Float32Array(n*n),out=new Uint8Array(n*n*4),crack=new Float32Array(n*n)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=fn(x/n,y/n);h[y*n+x]=r[0];crack[y*n+x]=r[1]}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,dx=(h[y*n+(x+1)%n]-h[y*n+(x+n-1)%n])*n/2,dy=(h[((y+1)%n)*n+x]-h[((y+n-1)%n)*n+x])*n/2
  out[4*i]=255*max(0,min(1,h[i]));out[4*i+1]=127.5+127.5*Math.tanh(dx*k);out[4*i+2]=127.5+127.5*Math.tanh(dy*k);out[4*i+3]=255*max(0,min(1,crack[i]))
 }
 return out
}
function grad(ix,iy,s){let h=Math.imul(ix*374761393+iy*668265263+s*1274126177,1);h=Math.imul(h^h>>>13,1274126177);h^=h>>>16;return (h&1023)*.0061359}
function perlin(x,y,p,s){
 const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,u=a*a*a*(a*(a*6-15)+10),v=b*b*b*(b*(b*6-15)+10)
 const g=(m,n)=>{const t=grad(((i+m)%p+p)%p,((j+n)%p+p)%p,s);return cos(t)*(a-m)+sin(t)*(b-n)}
 return (g(0,0)*(1-u)+g(1,0)*u)*(1-v)+(g(0,1)*(1-u)+g(1,1)*u)*v
}
function worley(x,y,p,s){
 let a=9,b=9;const i=Math.floor(x),j=Math.floor(y)
 for(let n=-1;n<2;n++)for(let m=-1;m<2;m++){const X=((i+m)%p+p)%p,Y=((j+n)%p+p)%p,q=grad(X,Y,s)/6.2832,r=grad(X,Y,s+7)/6.2832,d=hypot(i+m+q-x,j+n+r-y);if(d<a){b=a;a=d}else if(d<b)b=d}
 return [a,b-a]
}
// Fels: gebrochene Kanten, geneigte Bänke, Klüfte
const rockTile=tile(512,(x,y)=>{
 let wx=x+.05*perlin(x*4,y*4,4,1)+.02*perlin(x*11,y*11,11,2),wy=y+.05*perlin(x*4,y*4,4,3)+.02*perlin(x*13,y*13,13,4)
 let r=0,a=.5;for(let f=3,k=0;k<6;k++,f*=2){r+=a*(1-2.1*abs(perlin(wx*f,wy*f,f,10+k)));a*=.5}
 const bed=wy*9+.8*perlin(wx*3,wy*3,3,31),t=bed-Math.floor(bed),step=t<.78?t*.32:.25+(t-.78)*3.4
 const c=worley(wx*7,wy*5,1e9,40),c1=[worley(((wx%1)+1)%1*7,((wy%1)+1)%1*5,35,41)[1],0]
 const crack=max(0,1-c1[0]*9)
 void c
 return [.12+.52*r+.22*step-.16*crack,crack]
},.10)
// Schnee: windgepresste Dünen, feine Körnung
const snowTile=tile(512,(x,y)=>{
 let u=x+.06*perlin(x*3,y*3,3,51),v=y+.05*perlin(x*3,y*3,3,52),d=0,a=.5
 for(let f=2,k=0;k<6;k++,f*=2){d+=a*perlin(u*f,v*f*2,k?f*2:4,60+k);a*=.47}
 const s=perlin(u*6,v*22,22,71)
 return [.5+.55*d+.05*s,.5+.5*perlin(x*8,y*8,8,77)]
},.42)
function texture(unit,format,w,h,data,o={}){
 const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)
 const [i,f,y]=format;gl.texImage2D(gl.TEXTURE_2D,0,i,w,h,0,f,y,data)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,o.mip?gl.LINEAR_MIPMAP_LINEAR:o.near?gl.NEAREST:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,o.near?gl.NEAREST:gl.LINEAR)
 for(const [k,v] of [[gl.TEXTURE_WRAP_S,o.s||gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,o.t||gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
 if(o.mip){gl.generateMipmap(gl.TEXTURE_2D);const e=gl.getExtension('EXT_texture_filter_anisotropic');if(e)gl.texParameteri(gl.TEXTURE_2D,e.TEXTURE_MAX_ANISOTROPY_EXT,8)}
 return t
}
const RGBA8=[gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE],HDR=[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT],SKYF=[gl.RGBA16F,gl.RGBA,gl.FLOAT],DEPTH=[gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT]
const U={rock:1,snowy:2,shade:3,skymap:4,mirrorT:5,forest:6,forest2:7,color:8,depthT:9,accum:10,glare:11,haus:12}
texture(U.rock,RGBA8,512,512,rockTile,{mip:1,s:gl.REPEAT,t:gl.REPEAT})
texture(U.snowy,RGBA8,512,512,snowTile,{mip:1,s:gl.REPEAT,t:gl.REPEAT})

/* ================================================================= Shader */
const COMMON=`
uniform sampler2D rock,snowy,skymap;uniform highp sampler2DShadow shade;
uniform vec3 L,LS,sunC,cloudC,moonC,E;uniform vec3 SH[9];uniform vec4 eye,crop,tile;uniform float level,frameId,snow,autumn,melt,haze,mist,altitude,dark,time,shutter;uniform int fx;uniform bool mirror,shadow;uniform vec4 glut;
#define ON(n) (((fx>>n)&1)==1)
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float grain(vec2 p,float k){return fract(52.9829189*fract(dot(p+5.588238*k,vec2(.06711056,.00583715))));}
vec3 ambient(vec3 n){
 if(!ON(4))return SH[0]*.282095;
 return max(vec3(0.),SH[0]*.282095+.488603*(SH[1]*n.y+SH[2]*n.z+SH[3]*n.x)+1.092548*(SH[4]*n.x*n.y+SH[5]*n.y*n.z+SH[7]*n.x*n.z)+SH[6]*.315392*(3.*n.z*n.z-1.)+SH[8]*.546274*(n.x*n.x-n.y*n.y));}
vec3 dome(vec3 d){float el=asin(clamp(d.y,0.,1.));return textureLod(skymap,vec2(atan(d.x,d.z)/6.283185+.5/96.,(sqrt(el/1.5708)*63.+.5)/64.),0.).rgb;}
vec3 lightSpace(vec3 p){vec3 r=normalize(cross(vec3(0,1,0),LS)),u=cross(LS,r),v=p-vec3(0,.42,0);return vec3(dot(v,r),dot(v,u),-dot(v,LS))*.36;}
float sunAt(vec3 p,float bias){
 vec3 s=lightSpace(p)*.5+.5;s.z-=bias;float v=texture(shade,s);
 // Der Talboden bekommt die Sonne später als der Gipfel.
 float edge=mix(1.05,-.4,smoothstep(-1.2,6.5,altitude));
 return v*mix(1.,smoothstep(edge-.20,edge+.34,p.y),1.-dark);}
vec4 project(vec3 p){
 vec3 d=vec3(sin(eye.x)*cos(eye.y),sin(eye.y),cos(eye.x)*cos(eye.y)),b=vec3(cos(eye.x),0.,-sin(eye.x));
 if(mirror)p.y=.214-p.y;vec3 v=p-vec3(0.,level,0.);float z=3.7-dot(v,d);
 vec4 c=vec4(dot(v,b)*eye.z*3.7+crop.x*z,dot(v,cross(d,b))*eye.w*3.7+crop.y*z,(z-.12)*1.012-.02,z);
 c.xy=c.xy*tile.xy+tile.zw*z;return c;}
// Reflexion ohne eigenen Volumen-Durchgang: Dunst analytisch
vec3 veil(vec3 c,vec3 p){if(!mirror)return c;float d=length(p-E);vec3 h=dome(normalize(vec3(p.x-E.x,.45,p.z-E.z)));return mix(h*.8,c,exp(-d*haze*.55));}
float ggx(vec3 n,vec3 v,vec3 l,float r){float a=r*r;a*=a;vec3 h=normalize(v+l);float d=max(dot(n,h),0.),nl=max(dot(n,l),0.),nv=max(dot(n,v),.05),q=d*d*(a-1.)+1.;float k=(r+1.)*(r+1.)*.125;return a/(3.14159*q*q)*nl/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));}
`
function program(vs,fs){
 const p=gl.createProgram()
 for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,'#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n'+COMMON+s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))fail(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))fail(gl.getProgramInfoLog(p))
 const at={},loc=k=>k in at?at[k]:(at[k]=gl.getUniformLocation(p,k));gl.useProgram(p)
 for(const k in U)gl.uniform1i(loc(k),U[k])
 return {p,loc}
}
const FULL=`out vec2 uv;void main(){vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=a*.5+.5;gl_Position=vec4(a,.99999,1.);}`

/* ------------------------------------------------------------------ Himmel */
const SKY=program(FULL,`in vec2 uv;out vec4 col;uniform float aspect,hour,lunar;
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*vn(p);p=mat2(1.62,1.18,-1.18,1.62)*p+7.3;a*=.5;}return s;}
void main(){
 vec2 n=((uv*2.-1.)-tile.zw)/tile.xy;if(mirror)n.y=n.y;vec2 q=vec2((n.x-crop.x)/eye.z,(n.y-crop.y)/eye.w)/3.7;
 vec3 f=-vec3(sin(eye.x)*cos(eye.y),sin(eye.y),cos(eye.x)*cos(eye.y)),r=vec3(cos(eye.x),0.,-sin(eye.x)),u=cross(-f,r);
 vec3 d=normalize(f+r*q.x+u*q.y);if(mirror)d.y=-d.y;d.y=max(d.y,.002);d=normalize(d);
 vec3 c=dome(d);float el=asin(d.y),az=atan(d.x,-d.z);
 // Sterne und Mond, liegen hinter den Wolken
 vec2 s=vec2(az,el)*78.,id=floor(s);float h=hash(id+3.),rad=length(fract(s)-.2-.6*vec2(hash(id+1.),hash(id+2.)));
 float lum=pow(h,26.);c+=dark*mix(vec3(1.,.82,.66),vec3(.72,.84,1.),hash(id+9.))*(exp(-rad*rad*620.)*(.02+.9*lum)*step(.62,h))*.22*smoothstep(.02,.16,el);
 float arc=clamp(mod(hour+6.,24.)/16.,0.,1.);float ma=-.17+.10*arc,me=.335-.03*abs(arc-.5);vec3 md=vec3(sin(ma)*cos(me),sin(me),-cos(ma)*cos(me)),mx=normalize(cross(md,vec3(0.,1.,0.)));vec2 m=vec2(dot(d,mx),dot(d,cross(mx,md)));float mr=length(m);const float R=.0092;float seen=1.-smoothstep(-7.,1.,altitude);
 if(mr<R*1.1){vec2 k=m/R;float z=sqrt(max(0.,1.-dot(k,k)));float lit=smoothstep(-.03,.10,dot(vec2(k.x,z),vec2(sin(lunar),-cos(lunar))));float maria=.62+.5*fbm(k*2.4+4.,5);c=mix(c,vec3(.98,.95,.88)*maria*(.006+.36*lit),seen*smoothstep(R*1.02,R*.96,mr));}
 c+=dark*moonC*.05*exp(-mr*19.);
 // Hohe Schleierwolken, vom Wind gezogen
 vec2 p=vec2(az*3.1,el*9.5)+vec2(time*.00035,0.);p+=.55*vec2(fbm(p*1.3+3.,4)-.5,fbm(p*1.3+11.,4)-.5);
 float w=fbm(p*vec2(.9,1.9)+21.,7),strand=fbm(vec2(p.x*1.6+p.y*.8,p.y*7.)+5.,6);
 float ci=smoothstep(.47,.86,w+.26*(strand-.5))*smoothstep(.10,.22,el)*(1.-smoothstep(.40,.52,el))*.55;
 // Haufenwolken hinter dem Bergkamm
 vec2 g=vec2(az*4.2+time*.0006,el*11.+.7);g+=.42*vec2(fbm(g*1.7,5)-.5,fbm(g*1.7+9.,5)-.5);
 float base=fbm(g*vec2(.9,1.15)+2.,8),cover=.505+.34*smoothstep(.16,.36,el)-.03*smoothstep(.0,.1,el);
 float cu=smoothstep(cover,cover+.15,base);
 vec2 ls=normalize(vec2(dot(LS,r),max(LS.y,.12)));float thick=fbm((g+ls*vec2(.15,.21))*vec2(.9,1.15)+2.,5);
 float lit=exp(-max(0.,thick-cover)*8.5);
 vec3 amb=ambient(vec3(0.,1.,0.))*.50+ambient(vec3(0.,.1,1.))*.34;float ph=.55+.45*pow(max(0.,dot(d,L)),3.);
 vec3 cl=amb*(.80+.3*base)+cloudC*(.055+.27*lit)*ph;
 c=mix(c,amb*.95+cloudC*.23*ph,ci);c=mix(c,cl,cu*.93*exp(-max(0.,.05-el)*9.));
 col=vec4(c,1.);}`)

/* ------------------------------------------------------------ Fels, Schnee */
const LAND=program(`
layout(location=0)in vec3 p;layout(location=1)in vec3 nrm;layout(location=2)in vec4 pack;
uniform ivec4 limits;out vec3 W,N;out vec4 drift;flat out int kind;
void main(){kind=gl_VertexID<limits.x?0:gl_VertexID<limits.y?1:gl_VertexID<limits.z?2:gl_VertexID<limits.w?3:6;W=p;N=nrm;drift=pack;
 if(shadow){gl_Position=vec4(lightSpace(p),1.);return;}gl_Position=project(p);}`,`
in vec3 W,N;in vec4 drift;flat in int kind;out vec4 col;
vec4 G;vec3 bend;
// Dreiseitige Projektion: Höhe und Oberflächensteigung in Weltkoordinaten
void relief(sampler2D t,vec3 p,vec3 w,float f,float amp){
 vec4 a=texture(t,p.zy*f),b=texture(t,p.xz*f+.37),c=texture(t,p.xy*f+.71);
 G=a*w.x+b*w.y+c*w.z;vec3 A=a.xyz*2.-1.,B=b.xyz*2.-1.,C=c.xyz*2.-1.;
 bend+=amp*(w.x*vec3(0.,A.z,A.y)+w.y*vec3(B.y,0.,B.z)+w.z*vec3(C.y,C.z,0.));}
void main(){
 if(shadow){col=vec4(1.);return;}
 if(mirror&&W.y<.106)discard;
 vec3 Nm=normalize(N);if(kind==6&&snow>.44)discard;
 vec3 V=normalize(E-W);float far=length(E-W);
 float ao=ON(3)?mix(1.,clamp(length(N),.4,1.),1.25):1.;
 vec3 w=pow(abs(Nm),vec3(4.));w/=w.x+w.y+w.z;
 vec3 q=W+vec3(.05*W.y,.10*W.x-.05*W.z,.04*W.y);
 bend=vec3(0.);float h1=.5,h2=.5,h3=.5,cr=0.;
 if(ON(0)){
 relief(rock,q,w,1.9,.40);h1=G.x;cr+=G.w*.7;
 relief(rock,q.zxy*1.+q*.31,w,6.1,.80);h2=G.x;cr+=G.w*.6;
 relief(rock,q,w,19.,.95);h3=G.x;cr+=G.w*.35;
 relief(rock,q,w,57.,.80);}
 bend-=Nm*dot(bend,Nm);
 vec3 Nr=ON(1)?normalize(Nm-bend*1.35):Nm;
 float relH=h1*.5+h2*.32+h3*.18;
 // --- Fels: warmer Gneis mit kühlen Bändern, nasse Rinnen
 float bed=W.y+.29*W.x-.08*W.z+.05*(h1-.5);
 float band=texture(snowy,vec2(bed*3.1,.3+W.x*.05)).r,vein=texture(snowy,vec2(bed*11.,.7+W.z*.09)).r;
 vec3 stone=mix(vec3(.098,.102,.112),vec3(.222,.208,.194),smoothstep(.25,.75,band+.5*(h1-.5)));
 stone=mix(stone,vec3(.30,.296,.29),smoothstep(.55,.8,vein+.3*(h2-.5))*.6);
 stone*=(.34+1.32*smoothstep(.2,.8,relH))*mix(1.35,1.,snow);stone*=1.-.55*min(1.,cr*.55);
 float cavity=ON(3)?mix(1.,smoothstep(.12,.62,relH),.55)*(1.-.35*min(1.,cr*.6)):1.;
 float rough=.86;
 // --- Schnee legt sich auf Simse, in Mulden und windgeschützte Flächen
 float cover=0.,dust=0.;vec3 Ns=Nm;float hollow=.5;
 if(kind==0){
  vec3 D=normalize(drift.xyz*2.-1.);if(drift.y<.5)D=Nm;hollow=drift.w;
  float ledge=mix(Nr.y,Nm.y,.30);
  float amount=snow*.735+.20*W.y+melt*-.10;
  float dep=ledge*.86+.30*D.y+.62*(hollow-.49)-.30*(relH-.5)+.25*min(1.,cr*.5)*step(.3,Nm.y)+.30*(1.-clamp(length(N),0.,1.));
  cover=smoothstep(1.335-amount-.045,1.335-amount+.045,dep+.10*(h3-.5));
  float fine=G.x;dust=snow*smoothstep(.10,.42,Nr.y+.5*(.5-fine)+.35*(.5-h3)+.10*W.y-.02)*smoothstep(1.02,1.26,dep+amount)*.62;
  Ns=normalize(mix(Nm,D,.42)+.22*(Nr-Nm)*(1.-smoothstep(.55,.95,Nm.y)));
 }else if(kind==3){cover=smoothstep(.40,.58,Nr.y+.25*(h2-.5))*step(.3,snow);Ns=normalize(Nm+vec3(0.,.35,0.));}
 // --- Talboden
 stone=mix(stone,vec3(.80,.84,.90),dust*(1.-cover));vec3 ground=stone;float shore=1.-smoothstep(.108,.128,W.y);
 if(kind==1||kind==6){
  float t1=texture(snowy,W.xz*3.).r,t2=texture(rock,W.xz*21.).r,t3=texture(rock,W.xz*83.).r;
  vec3 grass=mix(vec3(.028,.052,.016),vec3(.115,.118,.040),smoothstep(.3,.75,t1*.5+t2*.35+t3*.25));
  grass=mix(grass,vec3(.17,.105,.042),autumn*.7);grass=mix(grass,vec3(.085,.078,.068)*(.6+.8*t2),shore);
  grass=mix(grass,stone,smoothstep(.27,.42,W.y+.12*(t2-.5)));ground=grass*(.55+.8*t3);
  if(kind==6)ground=mix(vec3(.03,.055,.016),vec3(.16,.16,.055),Nm.y);
  cover=smoothstep(.36,.62,snow+.22*(t1-.5)+.3*W.y-.05);cover*=mix(1.,smoothstep(.1075,.1105,W.y+.0022*(t2-.5)),1.);
  Nr=normalize(Nm-bend*.13*vec3(1.,.3,1.));
 }
 // --- Schneeoberfläche: Verwehungen, Körnung, Glitzer
 bend=vec3(0.);float cryst=.5;
 if(ON(0)){relief(snowy,W,vec3(0.,1.,0.),1.7,.10);relief(snowy,W.zyx+.17*W.x,vec3(0.,1.,0.),6.1,.07);cryst=G.x;relief(snowy,W,vec3(0.,1.,0.),43.,.05);}
 bend-=Ns*dot(bend,Ns);if(ON(1))Ns=normalize(Ns-bend);
 vec3 Nf=normalize(mix(Nr,Ns,cover));
 vec3 alb=mix(kind==1||kind==6?ground:stone,vec3(.875,.905,.94)*(.95+.08*cryst),cover);
 rough=ON(2)?mix(kind==1?.95:rough-.18*shore,.62,cover):.9;
 float occ=ao*mix(cavity,1.,cover);
 float vis=mirror?sunAt(W,.0016):sunAt(W+Nm*.0022,.0007+.0006*(1.-abs(dot(Nm,LS))));
 float nl=dot(Nf,L);float wrap=ON(7)?.22*cover:0.;
 float dif=max(0.,(nl+wrap)/(1.+wrap));if(ON(7))dif=mix(dif,dif*dif*(3.-2.*dif),.0);
 // Streuung unter der Oberfläche: Rot wird im Schnee geschluckt, Blau wandert weiter
 vec3 sss=ON(7)?cover*vec3(.020,.052,.105)*(.35+.65*smoothstep(-.6,.5,nl))*mix(.25,1.,vis):vec3(0.);
 vec3 direct=sunC*(dif*vis+sss);
 vec3 bounce=ambient(vec3(0.,1.,0.))*.42*mix(.35,.85,snow)+sunC*.055*snow*smoothstep(-2.,8.,altitude);
 vec3 amb=ambient(Nf)*occ+bounce*(.5-.5*Nf.y)*occ;
 vec3 c=alb*(direct+amb);
 // warmes Licht aus den Glasgiebeln auf Schnee und Boden
 {vec3 g=(W-glut.xyz)/.0145,ax=vec3(sin(-.137),0.,cos(-.137));float al=dot(g,ax),s=sign(al);g-=ax*s*5.2;float r2=dot(g,g);if(r2<900.&&abs(al)>4.5){g/=sqrt(r2);c+=alb*vec3(1.,.60,.30)*glut.w*max(0.,dot(Nf,-g)*.75+.25)*pow(max(0.,dot(g,ax)*s),1.4)/(r2*.22+2.5);}}
 float F=.028+.35*pow(1.-max(0.,dot(Nf,V)),5.)*(1.-rough);
 c+=sunC*vis*ggx(Nf,V,L,rough)*(F*3.14159);
 c+=F*.55*dome(normalize(reflect(-V,Nf)*vec3(1.,1.,1.)+vec3(0.,.15,0.)))*occ*(1.-rough);
 if(ON(7)&&cover>.4&&!mirror){vec2 g=floor(W.xz*2600.);float s=step(.9985,hash(g))*smoothstep(2.6,1.0,far);c+=sunC*vis*s*2.2*cover*(1.-dark);}
 // Feuchter Uferrand
 if(kind==1)c*=1.-.45*shore*(1.-cover);
 col=vec4(veil(c,W),1.);}`)

/* ------------------------------------------------------------------ Bäume */
const WOOD=program(`
layout(location=0)in vec4 base;layout(location=1)in vec4 kindT;out vec3 W,B;out vec2 q;flat out vec4 T;flat out vec3 R0,F0;
void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==3||i==4?1.:0.,i==2||i==4||i==5?1.:0.);if(i==3)c=vec2(1.,0.);if(i==4)c=vec2(1.,1.);if(i==5)c=vec2(0.,1.);
 vec3 f=shadow?normalize(vec3(LS.x,0.,LS.z)):vec3(sin(eye.x),0.,cos(eye.x));vec3 r=vec3(f.z,0.,-f.x);
 float hh=base.w,ww=hh*.5*kindT.w;vec3 p=base.xyz+r*(c.x-.5)*ww+vec3(0.,c.y*hh,0.);
 q=c;W=p;B=base.xyz;T=kindT;R0=r;F0=f;
 if(shadow){gl_Position=vec4(lightSpace(p),1.);return;}gl_Position=project(p);}`,`
in vec3 W,B;in vec2 q;flat in vec4 T;flat in vec3 R0,F0;out vec4 col;uniform sampler2D forest,forest2;uniform float treeN;
void main(){
 if(mirror&&W.y<.106)discard;
 bool flip=T.y<0.;vec2 t=vec2(flip?1.-q.x:q.x,q.y);vec2 cell=vec2(mod(T.x,6.),floor(T.x/6.));
 vec2 uv=(cell+vec2(clamp(t.x,.006,.994),1.-clamp(t.y,.003,.997)))/vec2(6.,2.);
 vec4 a=texture(forest,uv,-.7);float snowM=texture(forest2,uv,-.4).r;
 float cut=shadow?.42:mix(.18,.82,grain(gl_FragCoord.xy,frameId+mod(T.z*91.,17.)));
 bool larch=T.x>7.5&&T.x<9.5;float al=a.x;if(al<cut)discard;if(shadow){col=vec4(1.);return;}
 float nx=a.y*2.-1.;if(flip)nx=-nx;float ny=a.z*2.-1.;float nz=sqrt(max(.04,1.-nx*nx-ny*ny));
 vec3 N=ON(1)?normalize(R0*nx+vec3(0.,ny,0.)+F0*nz):normalize(F0+vec3(0.,.4,0.));
 float ao=ON(3)?pow(a.w,.85):.8;
 float sn=smoothstep(.36,.66,snowM)*smoothstep(.45,.7,snow+.25*(hash(vec2(T.z*77.,1.))-.5));
 float wood=(1.-smoothstep(.06,.20,abs(snowM-.25)))*(T.x>9.5?1.:.7);
 vec3 leaf=mix(vec3(.022,.050,.027),vec3(.050,.082,.036),fract(T.z*7.7))*(.75+.6*q.y);
 if(larch)leaf=mix(mix(vec3(.075,.115,.035),vec3(.36,.19,.025),autumn),vec3(.085,.066,.05),smoothstep(.5,.8,snow));
 vec3 alb=mix(mix(leaf,vec3(.075,.056,.042),wood),vec3(.86,.895,.94),sn);
 float vis=sunAt(W+LS*T.w*.018+vec3(0.,.004,0.),.0012);
 float self=smoothstep(.05,.62,a.w);float nl=dot(N,L),wr=ON(7)?.25:0.;float dif=max(0.,(nl+wr)/(1.+wr));
 vec3 V=normalize(E-W);
 // Gegenlicht scheint durch Nadeln und Schneepolster
 vec3 through=ON(7)?mix(leaf*vec3(1.5,1.7,.8),vec3(.10,.15,.22),sn)*pow(max(0.,dot(-V,L)),3.)*1.2:vec3(0.);
 float foot=mix(.45,1.,smoothstep(0.,.35,q.y));
 vec3 amb=(ambient(N)*ao*foot+ambient(vec3(0.,1.,0.))*.20*snow*(.5-.5*N.y)*ao);
 vec3 c=alb*(sunC*vis*self*dif+amb)+sunC*vis*through*self;
 float rg=ON(2)?mix(.55,.6,sn):.9;c+=sunC*vis*self*ggx(N,V,L,rg)*.05;
 col=vec4(veil(c,W),1.);}`)

/* ------------------------------------------------------- See: Wasser, Eis */
const LAKE=program(`layout(location=0)in vec3 p;out vec3 W;out vec4 clip;void main(){W=p;clip=project(p);gl_Position=clip;}`,`
in vec3 W;in vec4 clip;out vec4 col;uniform sampler2D mirrorT;uniform vec4 mcrop;uniform float ice;
vec3 waves(vec2 p,float t){vec3 a=texture(snowy,p*vec2(3.1,7.)+vec2(t*.010,t*.021)).xyz-.5,b=texture(snowy,p.yx*vec2(17.,9.)+vec2(-t*.031,t*.017)).xyz-.5,c=texture(snowy,p*vec2(23.,47.)+vec2(t*.05,-t*.06)).xyz-.5;return a*.5+b*.32+c*.24;}
void main(){
 vec3 V=normalize(E-W);vec2 s=W.xz;float t=ON(10)?time+shutter:time;
 vec3 w=waves(s,t);float gust=smoothstep(.35,.7,texture(snowy,s*.7+t*.0007).r);
 vec3 N=normalize(vec3(w.y*.045*(.35+gust),1.,w.z*.045*(.35+gust)));
 vec2 nd=clip.xy/clip.w;nd=(nd-tile.zw)/tile.xy;          // Bildlage ohne Kachel
 vec2 off=vec2(N.x*.35,N.z*1.5);
 vec2 uv=((nd+off)*mcrop.xy+mcrop.zw)*.5+.5;
 float F=.02+.98*pow(1.-clamp(dot(N,V),0.,1.),5.);F=clamp(F*1.25+.10,0.,1.);
 vec3 refl=ON(6)?texture(mirrorT,uv).rgb:dome(vec3(0.,.5,-1.));
 float vis=sunAt(W,.0012);
 vec3 body=mix(vec3(.004,.030,.036),vec3(.012,.075,.070),smoothstep(1.7,2.5,s.y))*(ambient(vec3(0.,1.,0.))*2.1+sunC*vis*.55);
 vec3 c=mix(body,refl,F);c+=sunC*vis*ggx(N,V,L,.09)*.05;
 // Eisdecke vom hinteren Ufer: gleiche Kante wie bisher
 float edge=1.69-.39*s.x+.15*sin(s.x*11.+.8)+.39*abs(s.x)+.14*(texture(rock,s*.7).r-.5)+.05*(texture(rock,s*3.1).r-.5)+.02*(texture(rock,s*11.).r-.5)-s.y;
 float on=smoothstep(-.004,.004,edge)*ice;
 float n1=texture(snowy,s*vec2(1.7,4.)).r,n2=texture(snowy,s*vec2(7.,19.)).r,n3=texture(rock,s*17.).r;
 float powder=smoothstep(.40,.62,n1*.62+n2*.38+.55*smoothstep(.0,.45,edge)-.10);
 float crackI=texture(rock,s*vec2(2.3,3.1)).a*.8+texture(rock,s*vec2(6.3,8.1)+.3).a*.4;
 vec3 light=ambient(vec3(0.,1.,0.))+sunC*vis*max(0.,L.y);
 vec3 thin=mix(vec3(.10,.17,.20),vec3(.34,.43,.48),n2*.6+n3*.4)+.16*crackI;
 vec3 sheet=thin*light;sheet=mix(sheet,texture(mirrorT,(nd*mcrop.xy+mcrop.zw)*.5+.5+.004*(vec2(n2,n3)-.5)).rgb,ON(6)?F*.55*(1.-powder):0.);
 vec3 Ns=normalize(vec3((texture(snowy,s*vec2(4.,9.)).y-.5)*.5,1.,(texture(snowy,s*vec2(4.,9.)).z-.5)*.5));
 vec3 pow_=vec3(.86,.895,.935)*(ambient(Ns)+sunC*vis*max(0.,dot(Ns,L))+ (ON(7)?sunC*vec3(.012,.03,.06)*vis:vec3(0.)));
 sheet=mix(sheet,pow_,powder);
 float rim=smoothstep(-.004,.003,edge)-smoothstep(.003,.020,edge);sheet=mix(sheet,vec3(.62,.72,.78)*light,rim*.55*ice);
 float wet=(smoothstep(-.03,-.004,edge)-smoothstep(-.004,.0,edge))*ice;c*=1.-.25*wet;
 col=vec4(mix(c,sheet,on),1.);}`)

/* ------------------- Volumenlicht, Dunst, Schneeflug; summiert Teilbilder */
const AIR=program(FULL,`in vec2 uv;out vec4 col;uniform sampler2D color,depthT;uniform float snowfall,aspect;
void main(){
 vec4 src=texelFetch(color,ivec2(gl_FragCoord.xy),0);vec3 c=min(src.rgb,vec3(60.));float z=texelFetch(depthT,ivec2(gl_FragCoord.xy),0).r;
 vec2 n=((uv*2.-1.)-tile.zw)/tile.xy;vec2 q=vec2((n.x-crop.x)/eye.z,(n.y-crop.y)/eye.w)/3.7;
 vec3 f=-vec3(sin(eye.x)*cos(eye.y),sin(eye.y),cos(eye.x)*cos(eye.y)),r=vec3(cos(eye.x),0.,-sin(eye.x)),u=cross(-f,r);
 float ndc=z*2.-1.,view=z>.99999?9.:(.12*1.012+.02)/(1.012-ndc);
 vec3 ray=f+r*q.x+u*q.y;float len=length(ray);vec3 d=ray/len;float far=min(view*len,z>.99999?5.2:9.);
 vec3 hz=dome(normalize(vec3(d.x,.035,d.z)));float mu=dot(d,L);float ph=.32+.68*pow(.5+.5*mu,5.);
 const int K=18;float T=1.;vec3 s=vec3(0.);float j=grain(gl_FragCoord.xy+17.,frameId);
 for(int i=0;i<K;i++){
  float a=(float(i)+j)/float(K),x=a*far;vec3 p=E+d*x;
  float puff=texture(snowy,p.xz*vec2(.55,.9)+vec2(time*.0009,p.y*1.3)).r*.65+texture(snowy,p.xz*vec2(1.7,2.3)-vec2(time*.0013,p.y*2.)).r*.35;
  float y=max(0.,p.y-.107);
  float dens=haze*(.35+.65*exp(-y*1.6))+mist*2.6*exp(-y*13.)*smoothstep(.38,.72,puff)*smoothstep(.9,1.7,x);
  float tau=dens*far/float(K),k=1.-exp(-tau);
  float v=ON(9)?sunAt(p,.001):.6;
  s+=T*k*(hz*.36+ambient(vec3(0.,1.,0.))*.34+sunC*ph*v*.30);T*=1.-k;}
 if(z>.99999)c=mix(c,c*T+s,.5);else c=c*T+s;
 // Schneeflocken mit Belichtungsspur
 if(ON(8)&&snowfall>.01){float t=time+(ON(10)?shutter*1.:0.);
  for(int l=0;l<4;l++){float sc=9.+float(l)*8.;vec2 p=(uv*vec2(1.,1.)-tile.zw*.5-.5)/tile.xy+.5;p*=vec2(aspect,1.)*sc;p+=vec2(t*.22+float(l)*3.7,t*(1.15+.2*float(l)));vec2 id=floor(p),k=fract(p)-.5-.32*(vec2(hash(id),hash(id+5.))*2.-1.);
   float e=exp(-dot(k,k)*(2600.-float(l)*330.));if(hash(id+11.)<snowfall*.75)c+=e*(ambient(vec3(0.,1.,0.))*.75+sunC*.12)*.9;}}
 col=vec4(c,1.);}`)
/* --------------------------------------------- Lichthof und Farbentwicklung */
const BLUR=program(FULL,`in vec2 uv;out vec4 col;uniform sampler2D color;uniform vec2 dir;uniform float cut;
void main(){vec3 s=vec3(0.);float k=0.;for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/14.);vec3 c=texture(color,uv+dir*float(i)).rgb;s+=w*max(vec3(0.),min(c,vec3(40.))-cut);k+=w;}col=vec4(s/k,1.);}`)
const GRADE=program(FULL,`in vec2 uv;out vec4 col;uniform sampler2D accum,glare;uniform float frames,exposure,warm;uniform vec4 spot;
vec3 film(vec3 x){ // ACES nach Hill
 x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;vec3 a=x*(x+.0245786)-.000090537,b=x*(.983729*x+.4329510)+.238081;x=a/b;
 return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
void main(){
 vec4 sum=texelFetch(accum,ivec2(gl_FragCoord.xy),0)/frames;vec3 c=sum.rgb;vec2 g=uv*spot.xy+spot.zw;
 c+=texture(glare,g).rgb*.085;c*=exposure;
 if(ON(11)){
  c=film(c*1.32);float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,1.10);c*=mix(vec3(.965,.99,1.05),vec3(1.03,1.,.955),smoothstep(.08,.75,l)*warm+.5*(1.-warm));
  c=mix(c,c*c*(3.-2.*c),.16);
 }else c=1.-exp(-c);
 c=mix(12.92*c,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
 float n=hash(gl_FragCoord.xy+frames*3.1)+hash(gl_FragCoord.yx+71.)-1.;c+=n*(1./255.+(ON(11)?.0055:0.));
 col=vec4(c,1.);}`)

/* ------------- Basecamp. Giebelbau in Fernsicht, Schatten und Spiegelbild. Die Nahansicht rechnet hut.js. */
const houseData=[]
{
 const co=cos(CAMP.turn),si=sin(CAMP.turn)
 const quad=(a,b,c,d,m)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=hypot(...n);n=n.map(q=>q/l)
  for(const p of [a,b,c,a,c,d])houseData.push(CAMP.x+(p[0]*co+p[2]*si)*HS,CAMP.y+p[1]*HS,CAMP.z+(p[2]*co-p[0]*si)*HS,n[0]*co+n[2]*si,n[1],n[2]*co-n[0]*si,m)}
 const e=2.72,g=5.9,w=3.7,L=6
 quad([-w,-.6,L],[-w,e,L],[-w,e,-L],[-w,-.6,-L],0);quad([w,-.6,-L],[w,e,-L],[w,e,L],[w,-.6,L],0)
 quad([w,e,L],[w,e,-L],[0,g,-L],[0,g,L],4);quad([-w,e,-L],[-w,e,L],[0,g,L],[0,g,-L],4)
 for(const s of [1,-1]){const z=5*s,a=[-3.3*s,.45,z],b=[3.3*s,.45,z];quad(a,b,[3.3*s,e-.3,z],[-3.3*s,e-.3,z],1);quad([-3.3*s,e-.3,z],[3.3*s,e-.3,z],[0,g-.45,z],[0,g-.45,z-.001*s],1)
  const f=[[-w,e],[0,g],[w,e]],h=[[-3.3,e-.3],[0,g-.45],[3.3,e-.3]],Z=L*s;for(let i=0;i<2;i++){const q=[[...h[i],Z],[...h[i+1],Z],[...f[i+1],Z],[...f[i],Z]];if(s<0)q.reverse();quad(...q,3)}}
 // Küche und Ruhetrakt: flache Anbauten im Westen, Glas nach Süden
 const kasten=(x0,x1,z0,z1,h,glas)=>{quad([x0,-.6,z1],[x1,-.6,z1],[x1,h,z1],[x0,h,z1],0);quad([x1,-.6,z0],[x0,-.6,z0],[x0,h,z0],[x1,h,z0],0);quad([x0,-.6,z0],[x0,-.6,z1],[x0,h,z1],[x0,h,z0],0);quad([x1,-.6,z1],[x1,-.6,z0],[x1,h,z0],[x1,h,z1],0)
  quad([x0-.2,h,z1+.2],[x1,h,z1+.2],[x1,h,z0-.3],[x0-.2,h,z0-.3],4);quad([x0-.2,h-.25,z1+.2],[x1,h-.25,z1+.2],[x1,h,z1+.2],[x0-.2,h,z1+.2],3)
  if(glas)quad([x0+.5,.75,z1+.02],[x1-.6,.75,z1+.02],[x1-.6,h-.35,z1+.02],[x0+.5,h-.35,z1+.02],1)}
 kasten(-11.4,-3.7,-2.95,2.62,3.7,1);kasten(-14.65,-5.75,-10.55,-5.6,3.6,0);kasten(-7.4,-5.4,-5.6,-2.95,3.5,0)
 quad([-4.3,.4,9.8],[4.3,.4,9.8],[4.3,.4,5],[-4.3,.4,5],4);quad([-4.3,-.4,9.8],[4.3,-.4,9.8],[4.3,.4,9.8],[-4.3,.4,9.8],0)
}
const HOUSE=program(`layout(location=0)in vec3 p;layout(location=1)in vec3 nrm;layout(location=2)in float mat;out vec3 W,N;flat out float M;
void main(){W=p;N=nrm;M=mat;gl_Position=shadow?vec4(lightSpace(p),1.):project(p);}`,`
#define CAMPX ${CAMP.x.toFixed(4)}
#define CAMPY ${CAMP.y.toFixed(4)}
#define CAMPZ ${CAMP.z.toFixed(4)}
#define HSS ${HS.toFixed(5)}
#define TURN (${CAMP.turn.toFixed(4)})
in vec3 W,N;flat in float M;out vec4 col;
void main(){if(shadow){col=vec4(1.);return;}if(mirror&&W.y<.106)discard;
 vec3 n=normalize(N),V=normalize(E-W);float vis=sunAt(W+n*.002,.0012);
 vec3 alb=M<.5?vec3(.055,.038,.027)*(.75+.5*texture(rock,vec2(W.x*90.,W.y*20.)).r):M<1.5?vec3(.02):M<2.5?vec3(.13,.125,.12)*(.5+texture(rock,W.xy*40.+W.zz*30.).r):M<3.5?vec3(.03,.032,.036):mix(vec3(.05),vec3(.80,.85,.90),snow);
 vec3 c=alb*(ambient(n)+sunC*vis*max(0.,dot(n,L)));
 if(M>.5&&M<1.5){float F=.05+.95*pow(1.-max(0.,dot(n,V)),4.);vec3 q=(W-vec3(CAMPX,CAMPY,CAMPZ))/HSS;vec2 h=vec2(q.x*cos(TURN)-q.z*sin(TURN),q.y);
  // Verglasung: Pfosten, Riegel, Galerieboden und unterschiedlich helle Räume dahinter
  float px=length(fwidth(h))*.7,po=min(abs(fract(h.x/1.1+.5)-.5)*1.1,min(abs(h.y-2.62),abs(h.y-.45))),raum=.55+.45*exp(-pow((h.x+1.4)/1.5,2.)-pow((h.y-1.3)/1.2,2.))+.35*exp(-pow((h.x-.5)/.5,2.)-pow((h.y-3.9)/.5,2.));raum*=.55+.45*smoothstep(5.4,.6,h.y);raum*=mix(1.,.45,smoothstep(.12,.0,abs(h.y-2.45)-.10));
  c=mix(vec3(1.,.55,.22)*(mix(.16,.36,dark)+.8*(1.-dark)*(1.-smoothstep(.04,.2,L.y)))*raum*mix(.12,1.,smoothstep(.05,.05+px+.03,po)),dome(normalize(reflect(-V,n)+vec3(0.,.1,0.))),F*.8);}
 col=vec4(veil(c,W),1.);}`)

// Hausbild: Fläche parallel zur Bildebene durch die Hausmitte. Werte in Metern, dieselben wie in aussen.json der 3D-Szene.
const HB=[-19,14.5,-5.2,11.5],BILD=program(`out vec2 u;out vec3 W;void main(){vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:0.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:0.);u=vec2(c.x,1.-c.y);
 W=vec3(${CAMP.x.toFixed(4)}+mix(${HB[0].toFixed(2)},${HB[1].toFixed(2)},c.x)*${HS.toFixed(5)},${CAMP.y.toFixed(4)}+mix(${HB[2].toFixed(2)},${HB[3].toFixed(2)},c.y)*${HS.toFixed(5)},${CAMP.z.toFixed(4)});gl_Position=project(W);}`,`
in vec2 u;in vec3 W;out vec4 col;uniform sampler2D haus;uniform float exposure;
void main(){vec4 t=texture(haus,u,-.5);if(t.a<.004)discard;col=vec4(pow(t.rgb/t.a,vec3(2.2))*3./exposure,t.a);}`)
let hausBild='',hausT=null
async function ladeHaus(n){if(n===hausBild)return;try{const a=await fetch(new URL('../assets/summit/haus-'+n+'.webp',self.location.href));if(!a.ok)throw Error(a.status);const b=await createImageBitmap(await a.blob(),{premultiplyAlpha:'premultiply'})
 gl.activeTexture(gl.TEXTURE0+U.haus);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,b);b.close();gl.generateMipmap(gl.TEXTURE_2D);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
 if(hausT)gl.deleteTexture(hausT);hausT=t;hausBild=n}catch{}}                  // ohne Netz bleibt das bisherige Bild oder der einfache Baukörper

/* ================================================================ Puffer */
const vb=(loc,data,n,type=gl.FLOAT,norm=false,stride=0,off=0,buf)=>{const b=buf||gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);if(!buf)gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,n,type,norm,stride,off);return b}
const land=gl.createVertexArray();gl.bindVertexArray(land)
vb(0,pts,3);vb(1,normals.subarray(0,pts.length),3);vb(2,pack,4,gl.UNSIGNED_BYTE,true)
const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,tris,gl.STATIC_DRAW)
const lakeFirst=stoneIndex-6,triCount=tris.length
// Baumstandorte: gleiche Haine und Lichtungen wie bisher, dazu jüngerer Bestand
const wood=[];{
 let s=9127;const r=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 const plant=(x,y,z,h,larch)=>{const k=larch?(r()<.6?8:9):[0,1,2,4,6,7,0,2,4,3,7,5][Math.floor(r()*12)];wood.push([x,y,z,h,k,r()<.5?-1:1,r(),.92+.3*r()])}
 for(const [i,a] of stands.entries())for(let j=0;j<a.length;j+=8)plant(a[j],a[j+1],a[j+2],a[j+3]*22*(.80+.22*r()),i>=4)
 for(const [x,z,h] of [[-.373,1.97,.236],[.389,1.95,.208],[-.35,2.52,.184],[.303,2.55,.208],[-.61,2.13,.205],[.63,2.12,.224],[-.39,2.47,.155],[.57,2.23,.159],[-.69,2.27,.18]]){const y=valley(x,z);if(y>=.109)wood.push([x,y-.004,z,h*.92,[7,1,0,4][Math.floor(r()*4)],r()<.5?-1:1,r(),1.12])}
 for(let i=0;i<90000;i++){
  const x=r()*3.5-1.75,z=r()*2.02+.72,y=valley(x,z)
  if(y<.119||y>.33||fractal(x*4,z*4)+.31*noise(x*17,z*23)<.02||z>1.82&&abs(x)<.41+.08*sin(z*18)||z>2.18)continue
  if(z<1.53&&abs(x-.055-.095*sin(7*z))<.05+.045*noise(x*9,z*6))continue
  if(z<1.28){const [st,n,m]=grids[2],a=Math.round((x+1.7)*n/3.4),b=Math.round((z-.29)*m/.99);if(a>=0&&a<=n&&positions[3*(st+b*(n+1)+a)+1]>y+.003)continue}
  plant(x,y-.002,z,(.011+.030*r()**1.8)*(.8+.35*max(0,z-.9)),r()<.12)
 }
 for(let i=0;i<5200;i++){ // Bereiftes Ufergebüsch
  const x=r()*2.3-1.15,z=1.0+r()*1.7,y=valley(x,z);if(y<.1115||y>.150||noise(x*13,z*13)<.12||abs(x)<.30&&z>1.9&&r()<.6)continue
  const t=r();wood.push([x,y-.0015,z,.007+.013*t*t,10+(r()<.5?1:0),r()<.5?-1:1,r(),1+.35*r()])
 }
 for(let i=wood.length;i--;){const w=wood[i],d=hypot(w[0]-CAMP.x,w[2]-CAMP.z);if(d<CAMP.r-.012||imWeg(w[0],w[2])||w[2]>CAMP.z-.06&&w[2]<CAMP.z+.9&&abs(w[0]-CAMP.x*(3.7-w[2])/(3.7-CAMP.z)-.02)<.24)wood.splice(i,1);else if(d<CAMP.r+.16||hypot(w[0]-ALT.x,w[2]-ALT.z)<.2)w[1]=site(w[0],w[2])-.003}   // Haus und Blick darauf bleiben frei
 wood.sort((a,b)=>b[2]-a[2])
}
const woodV=gl.createVertexArray();gl.bindVertexArray(woodV)
{const b=vb(0,new Float32Array(wood.flatMap(([x,y,z,h,k,f,t,w])=>[x,y,z,h,k,f,t,w])),4,gl.FLOAT,false,32,0);vb(1,null,4,gl.FLOAT,false,32,16,b);gl.vertexAttribDivisor(0,1);gl.vertexAttribDivisor(1,1)}
gl.bindVertexArray(null)
const empty=gl.createVertexArray()
const houseV=gl.createVertexArray();gl.bindVertexArray(houseV)
{const b=vb(0,new Float32Array(houseData),3,gl.FLOAT,false,28,0);vb(1,null,3,gl.FLOAT,false,28,12,b);vb(2,null,1,gl.FLOAT,false,28,24,b)}gl.bindVertexArray(null)
const houseN=houseData.length/7

function target(unit,format,w,h,depthUnit){
 const f=gl.createFramebuffer(),t=texture(unit,format,w,h,null);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0)
 let d=null;if(depthUnit){d=texture(depthUnit,DEPTH,w,h,null,{near:1});gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,d,0)}
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)fail('Zielpuffer')
 return {f,t,w,h,d,free(){gl.deleteFramebuffer(f);gl.deleteTexture(t);d&&gl.deleteTexture(d)}}
}
const SH=min(3072,gl.getParameter(gl.MAX_TEXTURE_SIZE)),shadowF=gl.createFramebuffer()
{const t=texture(U.shade,DEPTH,SH,SH,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
 gl.bindFramebuffer(gl.FRAMEBUFFER,shadowF);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,t,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
const MW=2048,MH=840,skyT=texture(U.skymap,SKYF,SKYW,SKYH,null,{s:gl.REPEAT})
// Der See liegt immer im unteren Bilddrittel: Die Reflexion nutzt ihre Auflösung nur dort.
let mirrorR=null,forestReady=null
async function loadForest(){
 const r=await fetch(new URL('../assets/summit/forest.webp',self.location.href));if(!r.ok)fail('forest.webp '+r.status)
 const m=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
 const src=texture(U.color,RGBA8,m.width,m.height,null);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,m);m.close()
 const P=program(FULL,`in vec2 uv;out vec4 col;uniform sampler2D color;uniform bool second;void main(){vec2 p=uv/vec2(2.,3.);
  #define R(x,y) texture(color,p+vec2(x,y)/vec2(2.,3.)).r
  col=second?vec4(R(0.,2.)):vec4(R(0.,0.),R(1.,0.),R(0.,1.),R(1.,1.));}`)
 for(const [unit,second,fmt] of [[U.forest,0,RGBA8],[U.forest2,1,[gl.R8,gl.RED,gl.UNSIGNED_BYTE]]]){
  const t=target(unit,fmt,1536,1024);gl.useProgram(P.p);gl.uniform1i(P.loc('second'),second);gl.viewport(0,0,1536,1024);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)
  gl.activeTexture(gl.TEXTURE0+unit);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,5);gl.deleteFramebuffer(t.f)
 }
 gl.deleteTexture(src);gl.deleteProgram(P.p)
}
let peak=0
for(let j=0;j<mountainEnd*3;j+=3)if(pts[j+1]>pts[peak+1])peak=j
let path=[Array.from(pts.slice(peak,peak+3))]
for(let i=1;i<=38;i++){
 let z=path[0][2]+i*.025, x=.047-.38*(z+.1)+.044*sin(i*.66)+.021*sin(i*1.33)
 let k=3*(Math.round((z+1.08)*590/2.35)*1071+Math.round((x+2.2)*1070/4.4))
 path.push(Array.from(pts.slice(k,k+3)))
}
path.reverse()


/* =============================================================== Bildaufbau */
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r}
const pause=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>r();c.port2.postMessage(0)})
// Kurze Atempause je Teilbild: Die Oberfläche der App behält Vorrang vor der Grafikkarte.
async function breathe(){const s=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();for(let k=0;k<4000;k++){const q=gl.clientWaitSync(s,0,0);if(q===gl.ALREADY_SIGNALED||q===gl.CONDITION_SATISFIED)break;if(q===gl.WAIT_FAILED)break;await new Promise(r=>setTimeout(r,3))}gl.deleteSync(s);await pause();while(hold)await new Promise(r=>wakers.push(r))}
// Während einer Kamerafahrt gehört die Grafikkarte der App: laufende Bilder warten zwischen zwei Teilbildern.
let hold=false,wakers=[]
let sunKey='',day=null
const mix3=(a,b,t)=>a+(b-a)*t
async function paint(data){
 const {width,height,camera,hour,elevation,azimuth,time,season,snowfall=0}=data,fx=data.fx??4095
 const samples=(fx>>5&1)||(fx>>10&1)?(data.samples||12):max(4,(data.samples||12)>>1)
 const {yaw,pitch,level,zoom:z,shift}=camera,rise=camera.rise||0,a=width/height
 const moonLight=data.moonLight??.5,dark=min(1,max(0,(-elevation-1.5)/6))
 const lit=min(1,max(0,(elevation+7)/14)),blend=lit*lit*(3-2*lit)
 // Lichtrichtung unverändert: seitlich, damit das Relief zeichnet
 const raw=(azimuth-180)*.018,sunAz=raw-.86*Math.exp(-((raw/.62)**2))
 const az=-.72+blend*(sunAz+.72),el=.44+blend*(max(.19,elevation*.0174533)-.44)
  const key=[elevation.toFixed(2),sunAz.toFixed(3),moonLight.toFixed(2)].join()
 if(key!==sunKey){sunKey=key;day=daylight(elevation,sunAz,moonLight);gl.activeTexture(gl.TEXTURE0+U.skymap);gl.bindTexture(gl.TEXTURE_2D,skyT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,SKYW,SKYH,0,gl.RGBA,gl.FLOAT,day.map)}
 const e=max(elevation,3.4)*.0174533,tr=transmit([0,RE+2.4,0],[cos(e),sin(e),0])||[1,.4,.1],up=min(1,max(0,(elevation+3.2)/3.6))
 const sunC=tr.map((t,j)=>6.4*mix3(t,.62,.16)*up*up*(3-2*up)*mix3(1,[1.38,.92,.80][j],Math.exp(-(((elevation-1)/5.5)**2)))+[.030,.043,.068][j]*(.16+moonLight)*dark)
 const sky=day.sh[0].map((x,j)=>x*.282095+day.sh[1][j]*.488603),lum=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722
 // Belichtung folgt dem Licht, lässt die Nacht aber dunkel
 const key0=lum(sky)*.9+lum(sunC)*(.20+.30*max(0,sin(el))),exposure=.47/pow(max(key0,.0015),.80)*(1-.50*dark)*(1+.62*(1-season.winter)*(1-dark))*(1+.22*Math.exp(-(((elevation-1)/6)**2)))
 const zx=z/a,E=[sin(yaw)*cos(pitch)*3.7,level+sin(pitch)*3.7,cos(yaw)*cos(pitch)*3.7]
 const dir=(A,B)=>[sin(A)*cos(B),sin(B),cos(A)*cos(B)],L=dir(az,el)
 const base={haze:.052+max(0,(data.haze||.013)-.013)*1.5+.018*Math.exp(-(((elevation-1)/7)**2)),mist:data.mist||.03}
 let LS=L,shutter=0,frame=0
 function use(P,mir,sh,tileV){
  gl.useProgram(P.p);const l=P.loc
  gl.uniform3fv(l('L'),L);gl.uniform3fv(l('LS'),LS);gl.uniform3fv(l('sunC'),sunC);gl.uniform3fv(l('cloudC'),sunC.map((x,j)=>x*(1-.0*j)));gl.uniform3f(l('moonC'),.35*moonLight,.42*moonLight,.55*moonLight);gl.uniform3fv(l('E'),mir?[E[0],.214-E[1],E[2]]:E);gl.uniform3fv(l('SH[0]'),day.sh.flat())
  gl.uniform4f(l('eye'),yaw,pitch,zx,z);gl.uniform4f(l('crop'),shift,rise,0,0);gl.uniform4f(l('glut'),CAMP.x,CAMP.y+2.2*HS,CAMP.z,dark*.9);gl.uniform4fv(l('tile'),tileV||[1,1,0,0])
  for(const [k,v] of Object.entries({level,frameId:frame,snow:season.winter,autumn:season.autumn,melt:season.melt||0,haze:base.haze,mist:base.mist,altitude:elevation,dark,time:time%5400,shutter,aspect:a,hour,lunar:6.283185*(data.moon?.[3]??.5),ice:min(1,max(0,(season.winter-.55)/.3)),snowfall}))gl.uniform1f(l(k),v)
  gl.uniform1i(l('fx'),fx);gl.uniform1i(l('mirror'),mir?1:0);gl.uniform1i(l('shadow'),sh?1:0)
 }
 const full=(P,t,...r)=>{use(P,0,0,...r);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)}
 function scene(mir,sh,tileV){
  use(LAND,mir,sh,tileV);gl.uniform4i(LAND.loc('limits'),mountainEnd,waterStart,stoneStart,treeStart);gl.bindVertexArray(land)
  gl.drawElements(gl.TRIANGLES,lakeFirst,gl.UNSIGNED_INT,0);gl.drawElements(gl.TRIANGLES,(season.winter>.44?treeIndex:triCount)-stoneIndex,gl.UNSIGNED_INT,stoneIndex*4)
  use(WOOD,mir,sh,tileV);gl.bindVertexArray(woodV);gl.drawArraysInstanced(gl.TRIANGLES,0,6,wood.length)
  if(mir||sh||!hausT){use(HOUSE,mir,sh,tileV);gl.bindVertexArray(houseV);gl.drawArrays(gl.TRIANGLES,0,houseN);return}
  use(BILD,0,0,tileV);bind(U.haus,hausT);gl.uniform1f(BILD.loc('exposure'),exposure);gl.bindVertexArray(empty);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,6);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST)
 }
 function backdrop(mir,tileV){gl.depthMask(false);gl.disable(gl.DEPTH_TEST);use(SKY,mir,0,tileV);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);gl.depthMask(true)}
 const unbind=(...u)=>{for(const k of u){gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,null)}},bind=(u,t)=>{gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t)}
 // Lage der Seefläche im Bild
 const ly=(Z)=>rise+(.107-level)*z*3.7/(3.7-Z),y0=min(ly(2.63),ly(.85))-.05,y1=max(ly(2.63),ly(.85))+.05,my=2/(y1-y0),mcrop=[.96,my,0,-(y0+y1)/2*my]
 async function sub(i,n,W,H,rect,out){
  frame=i;const u=halton(i+1,2),v=halton(i+1,3),rr=.016*Math.sqrt((i+.5)/n),th=i*2.39996
  LS=fx>>5&1?dir(az+rr*cos(th)/max(.3,cos(el)),el+rr*sin(th)*.8):L;shutter=(i/n-.5)*.35
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthFunc(gl.LEQUAL)
  unbind(U.shade);gl.bindFramebuffer(gl.FRAMEBUFFER,shadowF);gl.viewport(0,0,SH,SH);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.2,2);scene(0,1);gl.disable(gl.POLYGON_OFFSET_FILL);bind(U.shade,shadowT)
  if(fx>>6&1){unbind(U.mirrorT);gl.bindFramebuffer(gl.FRAMEBUFFER,mirrorR.f);gl.viewport(0,0,MW,MH);gl.clear(gl.DEPTH_BUFFER_BIT);backdrop(1,mcrop);scene(1,0,mcrop);bind(U.mirrorT,mirrorR.t)}
  // Kachel samt Versatz unterhalb eines Pixels
  const [tx,ty,tw,thh]=rect,sx=1/tw,sy=1/thh,T=[sx,sy,-(2*tx+tw-1)*sx+(u-.5)*2/W,-(2*ty+thh-1)*sy+(v-.5)*2/H]
  unbind(U.color,U.depthT);gl.bindFramebuffer(gl.FRAMEBUFFER,out.scene.f);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT)
  backdrop(0,T);scene(0,0,T)
  use(LAKE,0,0,T);gl.uniform4fv(LAKE.loc('mcrop'),mcrop);gl.bindVertexArray(land);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_INT,lakeFirst*4)
  bind(U.color,out.scene.t);bind(U.depthT,out.scene.d);unbind(U.accum);gl.bindFramebuffer(gl.FRAMEBUFFER,out.sum.f);gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);full(AIR,0,T);gl.disable(gl.BLEND)
  if(gl.isContextLost())fail('Kontext verloren')
  await breathe()
 }
 const shadowT=paint.shadowT,made=[],make=(...x)=>{const t=target(...x);made.push(t);return t}
 mirrorR=make(U.mirrorT,HDR,MW,MH,U.depthT)
 const clear=t=>{gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}
 // Vorlauf in Vorschaugröße: liefert den Lichthof für alle Kacheln
 const pw=Math.round(width/6),ph=Math.round(height/6),pre={scene:make(U.color,HDR,pw,ph,U.depthT),sum:make(U.accum,HDR,pw,ph)}
 clear(pre.sum);for(let i=0;i<2;i++)await sub(i,2,pw,ph,[0,0,1,1],pre)
 const b1=make(U.glare,HDR,pw>>1,ph>>1),b2=make(U.color,HDR,pw>>1,ph>>1);gl.viewport(0,0,b1.w,b1.h)
 const soft=(src,dst,dx,dy,cut)=>{bind(U.color,src.t);unbind(U.glare);gl.bindFramebuffer(gl.FRAMEBUFFER,dst.f);use(BLUR,0,0);gl.uniform2f(BLUR.loc('dir'),dx/b1.w,dy/b1.h);gl.uniform1f(BLUR.loc('cut'),cut);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)}
 soft(pre.sum,b1,1,0,.9/exposure);soft(b1,b2,0,1,0);soft(b2,b1,2.5,0,0);soft(b1,b2,0,2.5,0);bind(U.glare,b2.t)
 const cols=width>1500?2:1,rows=height>1700?2:1,W=Math.ceil(width/cols),H=Math.ceil(height/rows)
 const big={scene:make(U.color,HDR,W,H,U.depthT),sum:make(U.accum,HDR,W,H)},parts=[]
 cv.width=W;cv.height=H
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const cell=[x*W/width,1-(y+1)*H/height,W/width,H/height],rect=cell;clear(big.sum);gl.viewport(0,0,W,H)
  for(let i=0;i<samples;i++){if(newest&&newest!==data){made.forEach(t=>t.free());return null}await sub(i,samples,W,H,rect,big)}
  unbind(U.color);bind(U.accum,big.sum.t);bind(U.glare,b2.t);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H)
  use(GRADE,0,0);for(const [k,v] of Object.entries({frames:samples,exposure,warm:1-dark}))gl.uniform1f(GRADE.loc(k),v);gl.uniform4f(GRADE.loc('spot'),cell[2],cell[3],cell[0],cell[1]);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)fail('Gipfelpfad WebGL')
  const image=cv.transferToImageBitmap(),tile={x:x*W,y:y*H,image}
  if(data.keep)try{const c=new OffscreenCanvas(W,H);c.getContext('2d',{alpha:false}).drawImage(image,0,0);tile.blob=await c.convertToBlob({type:'image/jpeg',quality:.92})}catch{}
  parts.push(tile)
 }
 made.forEach(t=>t.free());return parts
}
paint.shadowT=gl.getFramebufferAttachmentParameter?(gl.bindFramebuffer(gl.FRAMEBUFFER,shadowF),gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME)):null
let newest=null,working=false
self.onmessage=async({data})=>{
 if('hold' in data){hold=data.hold;if(!hold)wakers.splice(0).forEach(r=>r());return}
 newest=data;if(working)return;working=true
 try{while(newest){const job=newest,t=performance.now(),parts=(await ladeHaus((job.season.winter>.5?'winter':'sommer')+'-'+job.period),await paint(job));if(!parts)continue
  if(newest===job)newest=null
  self.postMessage({id:job.id,parts,width:job.width,height:job.height,ms:performance.now()-t},parts.map(p=>p.image))}}
 catch(e){setTimeout(()=>{throw e})}
 working=false
}
// Höchster sichtbarer Punkt des Bergs aus Sicht der Startkamera (Sehhöhe .26, Abstand 3,7)
let apex=null;{let top=-1e9;for(let i=0;i<mountainEnd;i++){const d=3.7-pts[3*i+2],y=(pts[3*i+1]-.26)/d;if(d>.5&&y>top){top=y;apex=[pts[3*i],pts[3*i+1],pts[3*i+2]]}}}
loadForest().then(()=>self.postMessage({apex,path,haus:[CAMP.x-2*HS,CAMP.y+2.4*HS,CAMP.z],stats:{name:'Gipfelpfad 06',trees:wood.length}}),e=>setTimeout(()=>{throw e}))
