// ORVIA Gipfelpfad 02.2. Only camera and lighting values cross the worker boundary.
'use strict'
const cv=new OffscreenCanvas(2,2),gl=cv.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:false})
function fail(msg){throw Error(msg)}
if(!gl)fail('WebGL 2 erforderlich')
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
sheet(552,318,(i,j)=>{let x=4.8*i-2.4,z=.45+j*3.13;return [x,valley(x,z),z]})
const waterStart=np
sheet(1,1,(i,j)=>[i*2.3-1.15,.107,.85+j*1.78],0)
const stoneIndex=ni,stoneStart=np
for(let k=0;k<2800;k++){
 let x=2.9*rand()-1.45,z=.9+rand()*1.97,y=valley(x,z),r=.002+.018*rand()**5
 if(y<.098||rand()>.42+fractal(x*6,z*6))continue
 let t=np
 for(let j=0;j<7;j++){
 let a=j*6.283/7,s=r*(.77+.47*rand())
 positions.set([x+s*cos(a),y+r*(.55*rand()-.29),z+s*sin(a)],np++*3)}
 positions.set([x-.34*r,y+r*(.26+.54*rand()),z+.47*r],np++*3);positions.set([x,y-r*1.6,z],np++*3)
 for(let j=0;j<7;j++){indices.set([t+7,t+(j+1)%7,t+j,t+8,t+j,t+(j+1)%7],ni);ni+=6}
}
const stands=Array.from({length:8},()=>[]);const treeStart=np,treeIndex=ni
for(let i=0;i<14700;i++){
 let x=rand()*3.5-1.75,z=rand()*2.02+.72,y=valley(x,z)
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
 let x=rand()*2.2-1.1,z=1.61+rand()*.63,y=valley(x,z)
 if(y<.119||noise(x*15,z*12)<-.4)continue
 for(let b=0;b<4;b++){
 let X=x+.016*rand(),Z=z+.017*rand(),Y=valley(X,Z)-.003,h=.005+.011*rand(),w=.00065+.00092*rand(),a=np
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
const size=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE))
const P=gl.createProgram()
function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))fail(gl.getShaderInfoLog(s));gl.attachShader(P,s)}
shader(gl.VERTEX_SHADER,`
layout(location=0)in vec3 p;layout(location=6)in vec4 drift;out vec4 slope;
layout(location=4)in vec4 base;layout(location=5)in vec4 spin;uniform bool woodland;uniform int grassStart;uniform bool mirror,realTree;uniform vec4 root;uniform vec3 treeTurn;uniform vec3 L;uniform vec4 eye;
layout(location=2)in vec3 tint;layout(location=3)in vec2 uv;centroid out vec2 twig;centroid out vec3 dye;flat out int material;uniform vec4 crop;uniform float level;uniform bool shadow;
layout(location=1)in vec3 norm;out vec3 normal;uniform bool backdrop;out vec2 screen;flat out int kind;uniform ivec4 limits;out vec3 S,W;
void main(){
slope=drift;
if(backdrop){
 vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 screen=((a-crop.zw)/crop.xy)*vec2(.5,-.5)+.5;gl_Position=vec4(a,.9999,1.);return;}
 kind=gl_VertexID<limits.x?0:gl_VertexID<limits.y?1:gl_VertexID<limits.z?2:gl_VertexID<limits.w?3:4;
 if(gl_VertexID>=grassStart)kind=6;vec3 pos=p;
 if(realTree){mat2 turn=mat2(treeTurn.x,treeTurn.y,-treeTurn.y,treeTurn.x);
 pos.xz=turn*pos.xz;pos=root.xyz+pos*root.w;normal=norm;normal.xz=turn*norm.xz;kind=5;material=uv.x<.003?0:uv.y<.5?1:2;twig=uv;dye=tint*treeTurn.z;}
 if(woodland){
 mat2 R=mat2(spin.x,spin.y,-spin.y,spin.x);
 pos.xz=R*p.xz;pos=base.xyz+base.w*pos;
 normal=norm;normal.xz=R*norm.xz;normal=normalize(normal);
 dye=tint*spin.z;twig=uv;kind=4;
 }
 vec3 r=normalize(cross(vec3(0,1,0),L)),u=cross(L,r),v=pos-vec3(0,.42,0);
vec3 q=vec3(dot(v,r),dot(v,u),-dot(v,L))*.36;
S=.5*q+.5;W=pos;if(!woodland&&!realTree)normal=norm;
vec3 d=vec3(sin(eye.x)*cos(eye.y),sin(eye.y),cos(eye.x)*cos(eye.y)),b=vec3(cos(eye.x),0,-sin(eye.x));
if(mirror)pos.y=.214-pos.y;v=pos-vec3(0,level,0);
float dist=3.7-dot(v,d);
gl_Position=shadow?vec4(q,1):vec4(dot(v,b)*eye.z*3.7,dot(v,cross(d,b))*eye.w*3.7,dist-.12,dist);if(!shadow)gl_Position.xy=gl_Position.xy*crop.xy+crop.zw*dist;
}`)
shader(gl.FRAGMENT_SHADER,`
in vec4 slope;uniform bool mirror;uniform sampler2D reservoir,branches;uniform vec2 viewport;uniform vec4 crop;
centroid in vec2 twig;centroid in vec3 dye;flat in int material;uniform highp sampler2DShadow depth;uniform sampler2D tex;uniform vec3 L;
uniform bool shadow;uniform int mode;uniform float snow;
in vec3 normal;in vec3 S,W;out vec4 col;
float f(vec2 p){return texture(tex,p/256.).r;}
uniform float hour,phase,autumn,day,ice,aspect,altitude,lunar;
uniform bool backdrop;

in vec2 screen;
flat in int kind;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
vec3 heavens(vec2 p){
 float y=clamp(p.y,0.,1.);
 vec3 blue=mix(vec3(.035,.41,.76),vec3(.85,.91,.98),smoothstep(.0,.5,y));
 float sunset=1.-smoothstep(.0,.42,abs(day-.49));
 blue=mix(blue,mix(vec3(.17,.24,.49),vec3(1.,.53,.28),smoothstep(0.,.39,y)),sunset);
 vec3 c=mix(mix(vec3(.018,.035,.105),vec3(.15,.23,.39),y),blue,day);
 vec2 s=p*vec2(aspect,1.);
 vec2 cell=s*78.,id=floor(cell);
 float h=hash(id);
 float stars=(1.-smoothstep(.0,.047+.076*pow(h,12.),length(fract(cell)-.15-.7*vec2(hash(id+1.),hash(id+2.)))))*step(.72,h)*(.19+.81*pow(h,9.));

 // Keep the nocturnal arc left of the summit and clear of the header.
 float arc=clamp(mod(hour+6.,24.)/16.,0.,1.);
 vec2 m=s-vec2(aspect*(.257+.107*arc),.11-.014*sin(3.141593*arc));
 float r=length(m);
 float maria=.48*f(m*148.)+.32*f(m*345.)+.2*f(m*961.);
 float disc=1.-smoothstep(.016,.017,r);
 vec2 disk=m/.0168;
 float terminator=dot(vec2(disk.x,sqrt(max(0.,1.-dot(disk,disk)))),vec2(sin(lunar),-cos(lunar)));
 float lit=smoothstep(-.044,.044,terminator);
 c+=(1.-smoothstep(-7.,1.,altitude))*((.46+.55*maria)*(.06+.94*lit)*disc+.048*(1.-cos(lunar))*exp(-r*23.));
 c+=vec3(.95,.94,1.)*stars*(1.-smoothstep(-8.,-1.,altitude))*(1.-disc);
 vec2 sun=s-vec2(aspect*(.15+.7*clamp((hour-6.)/12.,0.,1.)),.34-.315*sin((hour-6.)*.262));
 c+=.16*day*vec3(1.,.72,.38)*exp(-length(sun)*8.);
 vec2 q=vec2(s.x+phase*.003,p.y*2.4);q+=.05*vec2(f(q*11.),f(q.yx*14.));
 float g=f(q*4.)*.52+f(q*9.)*.25+f(q*17.)*.13+f(q*39.)*.065+f(q*99.)*.035;
 float a=smoothstep(.45,.69,g-abs(p.y-.215)*.57);
 return mix(c,mix(vec3(.13,.18,.27),mix(vec3(.98,.98,1.),vec3(1.,.7,.45),sunset),day)*(.42+.59*g+.22*f(q*6.)),a);
}
void main(){
if(backdrop){col=vec4(heavens(mirror?vec2(screen.x,1.-screen.y):screen),1.);return;}
if(kind==6&&(shadow||mirror||snow>.44))discard;if(mirror&&(W.y<.108||kind==2))discard;
 vec4 tip=vec4(1.);
 if(kind==5){tip=material==0?vec4(1.):texture(branches,twig,-.48);if(tip.a<.155)discard;tip.rgb/=max(.2,tip.a);}
 if(kind==4&&twig.x>1.5&&snow>.53&&twig.y<.52)discard;
 if(shadow){col=vec4(1);return;}
vec3 N=normalize(normal);if((!gl_FrontFacing)!=mirror&&kind!=5)N=-N;
float vis=0.;
float bias=kind==1||kind==2?clamp(.00088/max(.12,abs(dot(N,L))),.001,.004):.00018+.00056*(1.-abs(dot(N,L)));
if(kind>=4||mirror)vis=texture(depth,S-vec3(0.,0.,bias));else for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)vis+=texture(depth,S+vec3(vec2(i,j)*.00056,-bias))*(2.-abs(float(i)))*(2.-abs(float(j)))/16.;
float d=max(0.,dot(N,L));vec3 c=vec3(.29+.13*N.y+.53*vis*d);
if(mode!=3){
 vec3 sunlight=mix(vec3(.85,.89,1.),vec3(1.08,.88,.68),smoothstep(.42,.98,day));
 sunlight=mix(sunlight,vec3(1.08,.68,.39),smoothstep(.05,.46,day)*(1.-smoothstep(.64,.88,day)));
 if(kind==4||kind==5||kind==6){
 float grain=f(W.xz*430.)-.5,g=f(W.xz*80.);
if(kind==4){
 vec3 n=normalize(normal);
 float up=max(0.,n.y);
 float sunlit=max(0.,dot(n,L));
 float twigLight=.74+.22*f(W.xz*290.)+.19*f(vec2(W.x+W.z,W.y)*510.);
 vec3 pine=dye;
 if(twig.x>1.5)pine=mix(pine,pine.g*vec3(1.46,.75,.115),autumn);
 float crown=f(W.xz*15.)-.5;
 float load=snow*(.70+.56*crown+.21*twig.y);
 float powder=smoothstep(.38,.94,load+up*.38+grain*.10)*(.11+.87*smoothstep(.02,.64,up));
 if(twig.x>.5)pine=mix(pine,vec3(.83,.91,.995),powder);
 c=pine*(vec3(.43,.58,.73)*(.72+.32*up+.23*crown)+sunlight*vis*(.27+.73*sunlit))*twigLight;
 c=mix(c,vec3(.32,.43,.58),.16*(1.-smoothstep(.8,2.,W.z)));
}
if(kind==6)c=mix(vec3(.085,.17,.055),vec3(.53,.57,.235),normal.y*.86+.15*g)*(vec3(.34,.48,.59)+vis*sunlight*.65);
if(kind==5){
 // Subpixel foliage samples can reach the snowy region of the atlas.
 if(material==1){
 float needle=clamp(tip.g,.11,.44);
 tip.rgb=vec3(.67,.89,.65)*needle;
 }
 c=dye*tip.rgb*sqrt(vec3(.25,.36,.48)+vis*(.22+.72*abs(dot(normalize(normal),L)))*sunlight)*.96;
 float shadeTree=mix(.78,1.,smoothstep(3.,16.,altitude));
 c*=shadeTree*mix(vec3(1.),vec3(.72,.79,.91),snow*.64);
}
 }else if(kind==2){
 // A continuous ice shelf along the back shore opens into a reflective inlet.
 vec2 st=W.xz;
 float fleck=f(st*vec2(99.,154.))-.5;
 float wave=f(st*vec2(13.,72.)+phase*.18)-.5;
 float ripple=f(st*vec2(51.,319.)+phase*.62)-.5;
 vec2 uv=.5+.5*((gl_FragCoord.xy/viewport*2.-1.-crop.zw)/crop.xy);
 uv+=mix(vec2(.006*wave,.023*ripple+.014*wave),vec2(.0015*wave,.002*ripple+.001*wave),ice);
 vec3 reflection=texture(reservoir,uv).rgb;
 float fresnel=1.-smoothstep(1.05,2.52,W.z);
 vec3 lake=mix(vec3(.015,.16,.22),vec3(.025,.48,.42),.34+.42*f(st*4.)+.19*wave);
 lake=lake*(1.-.52*fresnel)*(.58+.42*vis)+.045*ripple;
 float edge=1.69-.39*st.x+.15*sin(st.x*11.+.8)+.39*abs(st.x)
    +.14*(f(st*9.)-.5)+.065*(f(st*25.)-.5)+.021*fleck-st.y;
 float fringe=smoothstep(-.043,-.021,edge)-smoothstep(-.021,-.004,edge);
 float shelf=smoothstep(-.011,.012,edge);
 float drift=.5*f(st*vec2(4.,14.))+.3*f(st*vec2(12.,38.))+.2*fleck;
 vec3 iceLight=mix(vec3(.41,.59,.75),vec3(.95,.97,1.),smoothstep(.0,.63,drift+.25*edge));
 vec3 pool=vec3(.035,.31,.405)*(.86+.14*vis+.12*wave)+.035*ripple;
 vec3 frozen=mix(pool,iceLight,shelf)+fringe*vec3(.24,.27,.3);
 c=mix(lake,frozen,ice);
 // The reflected scene is already exposed for the current time of day.
 float spec=mix(.28+.35*fresnel+.11*wave,(.69+.17*fresnel)*(1.-shelf),ice);
 vec3 dark=c*vec3(.455,.535,.64)+vec3(.018,.026,.042);
 col=vec4(mix(mix(dark,c,day),reflection,spec),1.);
 return;
 }else{
 vec3 T=W+vec3(.057*W.y,.11*W.x-.04*W.z,.04*W.y);
 vec2 p=vec2(T.x+.39*T.z,T.y);
 vec2 q=vec2(T.z-.71*T.x,T.y+.08*T.x);
 float warp=f(p*13.)*.013+f(q*45.)*.003;
 p.y+=warp;q.y+=warp;
 float grain=(f(p*1750.)+f(q*1280.)-1.);
 float g=f(p*18.)*.36+f(q*35.)*.26+f(p*90.)*.21+f(q*280.)*.17;
 float seam=f(p*vec2(12.,112.))*.54+f(q*vec2(28.,363.))*.46;
 float vertical=f(vec2(p.x*125.+g*2.,p.y*23.));
 float crack=smoothstep(.57,.84,vertical)*smoothstep(.2,.6,g);
 float rock=.604+.12*(seam-.5)+.54*(g-.46)+grain*.06-.15*crack;
 vec2 joint=vec2(W.x-.34*W.z+.27*W.y+.013*(g-.5),W.y+.29*W.x-.08*W.z);
 float twist=.006*f(joint*21.)+.002*f(p*81.)+.0006*f(q*320.);
 float lam=joint.y+.052*f(q*5.)+.017*f(p*23.)+twist;
 float band=f(vec2(joint.x*8.,lam*78.));
 float chisel=f(vec2(joint.x*19.,lam*306.));
 float strata=smoothstep(.19,.42,band+.15*chisel);
 float cleft=1.-smoothstep(.007,.088,abs(f(vec2(joint.x*19.+twist*45.,T.y*2.7))-.52));
 float broken=f(vec2(joint.x*89.,lam*103.))*.45+f(q*296.)*.3+f(p*740.)*.25;
 float chips=smoothstep(.46,.79,broken+.19*chisel);
 float lines=smoothstep(.62,.85,chisel)*smoothstep(.19,.54,band);
 rock*=.84+.16*strata+.115*chips-.29*cleft*smoothstep(.32,.68,g)-.18*lines;
 vec3 bump=vec3(f(p*333.),f(q*254.),f((p+q)*156.))-.5;
 vec3 fracture=vec3(vertical-.5,band-.5,chisel-.5);
 N=normalize(N+.06*bump+.115*fracture+.14*(chips-.5)*vec3(.6,1.,-.7));
 d=max(0.,dot(N,L));
 // Intersecting strata, eroded joints and wind-sheltered powder.
 vec2 cut=joint*vec2(74.,16.);
 float rib=abs(f(cut)-.5);
 float grit=f(cut*vec2(3.2,5.1))-.5;
 float split=1.-smoothstep(.012,.065,rib+.046*grit);
 float shelf=f(vec2(joint.x*16.,lam*108.));
 float recess=smoothstep(.30,.75,1.-shelf+.21*grit);
 rock*=.99+.38*grit+.18*(shelf-.5)-.28*split*recess;
 float ledge=smoothstep(.08,.74,N.y);
 float catchment=smoothstep(.03,.38,1.-length(normal));

 float flow=W.x-.072-.11*sin(4.*(W.z+.06))+.055*(W.z+.06);
 float basin=(1.-smoothstep(.53,1.,abs(flow)/(.11+.22*max(0.,W.z+.06))))*smoothstep(.08,.27,W.z)*(1.-smoothstep(.77,.96,W.z));
 float deposit=snow*.602+W.y*.178+.39*ledge+.065*smoothstep(.75,1.4,W.y)
    +.108*catchment+.085*(g-.5)+.034*(shelf-.5)+.044*grit+.042*split;
 float frost=smoothstep(.735,.844,deposit);
 float firn=basin*smoothstep(.22,.62,g)*smoothstep(.28,.65,N.y)*smoothstep(.17,.55,W.y);
 frost=max(frost,firn*smoothstep(.0,.45,snow+.14));
 if(kind==0&&slope.y>.5){
   vec3 driftN=normalize(slope.xyz*2.-1.);
   float hollow=smoothstep(.36,.83,slope.w);
   float mass=smoothstep(.28,.71,driftN.y+.18*hollow+.09*basin-.13*(1.-ledge));
   float field=smoothstep(.35,.91,snow+.22*W.y)*mass;
   float coverage=field*smoothstep(.16,.53,ledge+.23*hollow+.10*(shelf-.5));
   frost=max(frost,coverage);
   N=normalize(mix(N,driftN,.88*coverage));
   firn=max(firn,basin*mass*smoothstep(.44,.8,W.y));
 }
 float blueIce=basin*(1.-frost)*smoothstep(.33,.86,N.y)*.45;
 vec3 chiselled=N+vec3(.63*grit,.42*(shelf-.5),.44*(rib-.25))*(1.-frost);
 N=normalize(chiselled);
 d=max(0.,dot(N,L));
 vec3 stone=rock*mix(vec3(.86,.85,.85),vec3(1.,.89,.74),smoothstep(.25,.68,g));
 // Cross-flow fractures only where tension opens the surface.
 float bend=W.z+.87*flow*flow+.019*f(W.xz*17.)+.004*grit;
 float tension=smoothstep(.43,.7,f(vec2(flow*13.,bend*9.)));
 float crease=(1.-smoothstep(.015,.102,abs(f(vec2(flow*7.,bend*43.))-.51)))*tension;
 float lip=smoothstep(.11,.35,abs(f(vec2(flow*7.,bend*43.))-.51));

 stone=mix(stone,vec3(.51,.72,.81)*(.85+.25*g-.19*crease),max(blueIce,firn));
 stone=mix(stone,vec3(.99,1.,1.)*(.978+grain*.036+.04*grit),frost);
 stone*=1.+firn*(.036*lip-crease*mix(.47,.205,snow));
 float ao=kind==0?clamp(length(normal),.53,1.):1.;
 float ambient=(.76+.27*N.y+.15*g)*ao;
 float glow=smoothstep(-5.,.4,altitude)*(1.-smoothstep(2.,11.,altitude));
 float rim=smoothstep(.44,1.31,W.y);
 sunlight=mix(sunlight,vec3(1.38,.715,.315),glow);
 vec3 sky=mix(vec3(.143,.232,.389),vec3(.245,.198,.39),glow)*ambient;
 float rough=mix(.76,.49,frost);
 float sheen=pow(max(0.,dot(N,normalize(L+vec3(0.,.24,1.)))),mix(68.,8.,rough));
 float bounce=.6+.4*ao;
 sky+=frost*vec3(.13,.176,.217)*(1.-d)*bounce;
 sky+=frost*vec3(.035,.047,.061)*smoothstep(.45,1.28,W.y);
 sunlight*=1.+.13*sheen;
 sunlight*=mix(1.,.32+.81*rim,glow);

 c=stone*(sky+sunlight*vis*(.035+1.04*pow(d,.9)*(.68+.32*ao)));
 c=min(c,vec3(.8))+.19*(1.-exp(-max(vec3(0.),c-.8)*5.));
 
 c=mix(c,vec3(.32,.54,.88),.018+.16*smoothstep(.13,1.18,-W.z)+.39*smoothstep(1.,1.8,-W.z)+.095*smoothstep(.36,1.2,abs(W.x)));
float shade=.23+.77*d*vis;
float water=1.-smoothstep(.107,.182,W.y);
if(kind==1){
 vec2 G=W.xz+vec2(f(W.xz*12.),f(W.zx*16.))*.008;
 float tuft=f(G*vec2(440.,203.))*.43+f(G*vec2(970.,510.))*.31+f(G*2150.)*.26;
 float meadow=f(W.xz*12.)*.51+f(W.xz*47.)*.27+f(W.xz*133.)*.22;
 vec3 grass=mix(vec3(.106,.195,.093),vec3(.52,.56,.27),smoothstep(.20,.86,meadow+.36*(tuft-.5)));
 grass=mix(grass,vec3(.62,.42,.18),autumn*.72);
 grass=mix(grass,vec3(.43,.39,.33)*(.52+.92*tuft),smoothstep(.80,.99,water+.22*(tuft-.5)));
 grass*=.77+.39*tuft+.25*(f(G*28.)-.5);
 grass=mix(grass,stone,smoothstep(.245,.39,W.y+.07*g));float cover=smoothstep(.33,.64,snow+.35*(meadow-.5)+W.y*.4);
 c=mix(grass,vec3(.94,.97,.99),cover)*(vec3(.23,.36,.56)+cover*vec3(.14,.125,.09)+vis*(.11+.95*d)*sunlight)*(.83+.29*meadow+.074*grain);
}
 }
 // Lift cool indirect light on snow and in the valley without flattening the rock.
 vec3 night=c*vec3(.455,.535,.64)+vec3(.018,.026,.042);
 if(kind==0||kind==3){
   float fill=.48+.52*max(N.y,0.);
   float air=smoothstep(.25,1.5,-W.z);
   night=mix(night,vec3(.32,.415,.56)*fill,.08);
   night=mix(night,vec3(.205,.31,.52),.26*air);
 }

 if(kind==4||kind==5)night+=vec3(.016,.029,.045)*smoothstep(.4,1.7,2.4-W.z);
 c=mix(night,c,day);

}
col=vec4(c,1.);
}`)
gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))fail(gl.getProgramInfoLog(P))
gl.useProgram(P);let loc=k=>gl.getUniformLocation(P,k)
let V=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,V);gl.bufferData(gl.ARRAY_BUFFER,pts,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
let NB=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,NB);gl.bufferData(gl.ARRAY_BUFFER,normals.subarray(0,pts.length),gl.STATIC_DRAW);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,0,0)
let driftBuffer=gl.createBuffer()
gl.bindBuffer(gl.ARRAY_BUFFER,driftBuffer);gl.bufferData(gl.ARRAY_BUFFER,pack,gl.STATIC_DRAW)
gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,4,gl.UNSIGNED_BYTE,true,0,0)
let I=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,I);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,tris,gl.STATIC_DRAW)
let count=tris.length;const simpler=[]
for(let [start,w,h] of grids){
 let step=3
 for(let j=0;j<h;j+=step)for(let i=0;i<w;i+=step){
 let a=start+j*(w+1)+i,b=a+min(h-j,step)*(w+1),c=min(w-i,step)
 simpler.push(a,b,b+c,b+c,a+c,a)
 }}
for(let i=stoneIndex;i<treeIndex;i++)simpler.push(tris[i])
const fastI=gl.createBuffer(),fastN=simpler.length
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,fastI);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(simpler),gl.STATIC_DRAW);simpler.length=0

gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,table);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.uniform1i(loc('tex'),1);gl.activeTexture(gl.TEXTURE0)
gl.enable(gl.DEPTH_TEST)
let fb=gl.createFramebuffer(),D=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,D)
gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
for(let [k,v] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,D,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
gl.uniform1i(loc('grassStart'),meadowStart);gl.uniform4i(loc('limits'),mountainEnd,waterStart,stoneStart,treeStart)
let dirty=true, priorLight
const forestPass=(()=>{const species=[['Bergfichte','Picea abies','ORVIA   /   Studie 01',22,null,'Seitlich ziehen zum Drehen, vertikal für den Blickwinkel. Mit der Höhe wanderst du beim Zoomen durch die Krone.']]
species.push(['Weißtanne','Abies alba','Bergmischwald',26,null,'Breite Krone mit flachen, seitlich ausgebreiteten Zweigen.'],['Lärche','Larix decidua','Lichter Bergwald',23,null,'Im Herbst färben sich die Nadeln golden. Im Winter bleibt das verzweigte Astgerüst.'],['Zirbe','Pinus cembra','Oberer Bergwald',14,null,'Mehrere aufstrebende Kronenäste bilden eine unregelmäßige Silhouette.'],['Latsche','Pinus mugo','Krummholz',2.4,null,'Die Stämme wachsen vom Boden seitlich auseinander und richten sich an den Enden auf.'])
const atlas=new OffscreenCanvas(2048,2048);atlas.width=atlas.height=2048
const {sin,cos,PI}=Math,plus=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),mix=(a,b,t)=>plus(mul(a,1-t),mul(b,t)),unit=a=>mul(a,1/(Math.hypot(...a)||1)),cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-b[(i+1)%3]*a[(i+2)%3]),off=(p,a,r,y)=>plus(p,[cos(a)*r,y,sin(a)*r])
function rand(s){return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
function paint(id=0){
 const c=atlas.getContext('2d');c.clearRect(0,0,2048,2048);c.lineCap='round'
 for(let i=0;i<16;i++){
 c.save();c.translate(i%4*512,Math.floor(i/4)*512)
 let r=rand(753+i%8*491),snow=rand(i*237+14),caps=[]
 function shoot(x,y,a,l,k){
 let n=Math.ceil(l/2),dx=sin(a)*l,dy=cos(a)*l
 function line(x,y,X,Y,w,color){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=w;c.stroke()}
 line(x,y,x+dx,y+dy,k?4:2,'#645038')
 for(let j=0;j<n;j++){
 let t=j/n,X=x+dx*t,Y=y+dy*t
 if(k&&j%10===4&&t>.09){
 let b=a+(j%20===4?1:-1)*(.46+r()*.98)
 shoot(X,Y,b,(.48+r()*.52)*(144-119*t),0)}
 for(let h=0;h<5;h++){
 let b=a+(r()-.5)*2.95,L=(id>=3?12+r()*24:id===2?4+r()*12:6+r()*17)*(1-t*.23),v=(.48+r()*.84)*(.77+t*.42)
 line(X,Y,X+sin(b)*L,Y+cos(b)*L,(id===2?1:1.3)+r()*1.7,'rgb('+[59*v,89*v,44*v].join(',')+')')}
 if(i>=8&&snow()>.42)caps.push([X,Y,snow()*14+10])
 }}
 shoot(256,28,(r()-.5)*.11,442,1)
 for(let [x,y,w] of caps){let g=c.createLinearGradient(x,y-w,x,y+w);g.addColorStop(0,'#fff');g.addColorStop(1,'#9bafc8');c.fillStyle=g;c.beginPath();c.ellipse(x,y,w,w*.8,0,0,7);c.fill()}
 c.restore()}
 c.fillStyle='white';c.fillRect(0,0,12,12)
}
paint()
let record=null;function grow(id,variant,season,snow,lite=false){
 let R=rand(6139+id*251+variant*1171),U=()=>R()*2-1,ice=rand(414),load=season===0?snow:0
 let data=lite?(grow.temp??=new Float32Array(11*280000)):new Float32Array(11*1650000),n=0
 function v(p,N,C,u=.002,t=.002){data.set(p,n);data.set(N,n+3);data.set(C,n+6);data[n+9]=u;data[n+10]=t;n+=11}
 function stick(p,q,r,s,k=4,base=.38){
 if(lite&&r<.018)return;if(lite)k=3;let y=unit(plus(q,mul(p,-1))),x=unit(cross(y,[0,0,1])),z=cross(y,x),last
 for(let i=0;i<=k;i++){
 let a=i*2*PI/k,N=plus(mul(x,cos(a)),mul(z,sin(a))),b=k>8?1+.066*sin(a*7)+.035*cos(13*a):1,P=plus(p,mul(N,r*b)),Q=plus(q,mul(N,s*b)),C=mul([1,.795,.61],base*(.85+.14*sin(a*7)))
 if(i){let [A,B,F]=last;v(A,F,C);v(B,F,C);v(Q,N,C);v(A,F,C);v(Q,N,C);v(P,N,C)}
 last=[P,Q,N]}}
 function spray(p,q,a,shade,snowy){
 let y=unit(plus(q,mul(p,-1))),w=Math.hypot(...plus(q,mul(p,-1)))*(lite?.72:.52),j=Math.floor(R()*8)+(snowy?8:0),u=j%4*.25+.004,t=Math.floor(j/4)*.25+.004
 let C=mul([1+.09*U(),1,1+.12*U()],shade),z=unit(cross(y,[cos(a),.25,sin(a)])),x=cross(y,z)
 for(let b of (lite?[0]:[0,1.4])){
 let W=mul(plus(mul(x,cos(b)),mul(z,sin(b))),w),N=unit(cross(W,y));if(N[1]<0)N=mul(N,-1)
 let A=plus(p,W),B=plus(p,mul(W,-1)),D=plus(q,W),E=plus(q,mul(W,-1))
 v(A,N,C,u,t);v(B,N,C,u+.242,t);v(D,N,C,u,t+.242);v(D,N,C,u,t+.242);v(B,N,C,u+.242,t);v(E,N,C,u+.242,t+.242)}
 }
  if(id){
 const fir=id===1,lar=id===2,zir=id===3,low=id===4,H=species[id][3],winter=lar&&season===0
 const detail=rand(123),bark=rand(344),tint=lar?(season===2?[2.95,1.66,.44]:[1.52,1.31,1.02]):fir?[.82,1,1.22]:zir?[.98,1.05,1.32]:[1.21,1.09,.86]
 function axis(p,a,r,h,bend,curve,steps,base,woody=true){
 let pts=[p]
 for(let i=1;i<=steps;i++){
 let t=i/steps,q=off(p,a+curve*t,r*t,h*t+bend*t*(t-1)+.012*r*U()),prev=pts[i-1],s=base*(1-.95*t)
 stick(prev,q,s+.95*base/steps,s,base>.09?16:4,lar?.405:.346)
 if(!lite&&woody&&s>.06)for(let k=0;k<85;k++){
 let c=bark()*6.28,dir=unit(plus(q,mul(prev,-1))),ax=unit(cross(dir,[0,0,1])),N=plus(mul(ax,cos(c)),mul(cross(dir,ax),sin(c))),f=bark(),A=plus(mix(prev,q,f),mul(N,s+.95*base/steps*(1-f))),X=mul(cross(dir,N),s*.13),Y=mul(dir,.05+bark()*.14),B=plus(A,mul(N,.023)),C=mul([1,.78,.61],.15+.35*bark())
 for(let d of [-1,1]){v(plus(A,X),N,C);v(plus(A,mul(Y,d)),N,C);v(B,N,C);v(plus(A,mul(X,-1)),N,C);v(plus(A,mul(Y,d)),N,C);v(B,N,C)}
 }
 pts.push(q)}
 return pts
 }
 function tuft(p,a,l,rise,shade,snowy){
 let q=off(p,a,l,rise)
 if(winter){
 if(lite){let N=[0,1,0],C=[.39,.31,.23];v(off(p,a+1.57,.026,0),N,C);v(off(p,a-1.57,.026,0),N,C);v(q,N,C);R();R();R();return}
 R();R();R()
 stick(p,q,.009,.002,3,.43)
 for(let j=1;j<=4;j++){
 let t=j/5,o=mix(p,q,t),end=off(o,a+(j%2?1:-1)*detail(),l*(.18+.34*detail()),.05+.14*detail())
 let N=[0,1,0],C=[.34,.235,.19];for(let b of [a,a+1.57]){v(off(o,b,.006,0),N,C);v(off(o,b,-.006,0),N,C);v(end,N,C)}
 }
 if(snowy){let x=plus(p,[0,.012,0]),y=plus(q,[0,.012,0]),N=[0,1,0],C=[.89,.94,1];v(x,N,C);v(y,N,C);v(off(mix(x,y,.45),a+1.57,.048,.03),N,C)}
 }else{
 let start=n;spray(p,q,a,shade,snowy)
 if(!snowy)for(let k=start;k<n;k+=11)for(let j=0;j<3;j++)data[k+6+j]*=tint[j]
 }}
 function limb(root,a,L,u,dead=false){if(record&&!dead)record.push([root,a,L,u]);
 let rise=fir?-.11+.33*u:lar?-.32+.53*u:low?.4+.62*u:.1+.47*u
 let M=Math.ceil((low?7:4)*L)+3
 let pts=axis(root,a,L,L*(rise+.15*U()-load*.07),L*(fir?.32:lar?.62:.52),U()*.33,M,L*.019+.009,false),dust=ice()
 for(let j=1;j<=M;j++){
 let t=j/M,p=pts[j]
 if(t<.16||R()<.10)continue
 for(let d of [-1,1]){
 let A=a+d*(.52+.8*R()),l=(.16+.2*L)*(1-.61*t)*(.54+.69*R())*(low?.6:1),b=off(p,A,l,l*(.14*U()+(fir?.04:lar?-.22:.38)))
 stick(p,b,low?.009:.019,.003,3)
 if(dead)continue
 let K=lite?2:low?3:fir?5:4,shade=.83+.36*t+.09*u+U()*.13
 for(let k=0;k<K;k++){
 let y=(k+R())/K,o=mix(p,b,y),B=A+U()*1.14,w=(.22+.33*R())*(low?.51:1)*Math.min(1,L*1.6),up=fir?.17+.28*U():lar?-.42+.82*U():.52+1.06*R()
 tuft(o,B,w,w*up,shade,ice()*.66+dust*.34<load)
 }
 }}
 }
 if(low){
 for(let m=0;m<26;m++){
 let a=m*2.4+U()*.22,r=.56+R()*2.2,h=1.98-.51*r+U()*.49,pts=axis(off([0,.05,0],a,.1,0),a,r,h,h*1.12,.38*U(),12,.078)
 for(let j=4;j<=12;j++){
 let b=a+(j%2?1:-1)*(.68+R()),L=.35+.44*R()
 limb(pts[j],b,L,j/12);if(j===5&&m%2===0)limb(pts[j],a+.45,L*1.36,.1)
 }}
 }else{
 let trunk=axis([0,0,0],.4,zir?1.18:.45,H,.12,1.5,65,fir?.44:lar?.395:.36)
 if(zir){
 for(let m=0;m<13;m++){
 let a=m*2.4+U()*.3,k=12+Math.floor(m*3.6),h=Math.min(H*(1-k/65)*(.56+.36*R()),3.5+R()*4.6),L=(1-k/83)*(2.3+R()*1.7),pts=axis(trunk[k],a,L,h,h*.66,U()*.51,14,.09+.07*R())
 for(let j=3;j<=14;j++)for(let d of [-1,1])limb(pts[j],a+d*(.34+R()*1.86),(.69+R()*1.07)*(1-j*.039),j/14)
 }
 for(let k=44;k<=65;k++)limb(trunk[k],k*2.4,.35+(65-k)*.084,k/65)
 }else{
 for(let k=4;k<=65;k++){
 let u=k/65,A=R()*6.28,K=3+Math.floor(R()*(fir?4:3)),f=.92+U()*.13
 for(let j=0;j<K;j++){
 let a=A+j*6.28/K+U()*.22,dead=k<(lar?10:7)||R()<.24*(1-u)**3
 let L=(fir?.76+4.4*(1-u)**.68:.17+5.25*(1-u)**.83)*(1+U()*.22+.13*cos(a))*f
 limb(trunk[k],a,dead?L*R()*.53:L,u,dead)
 }}
 }}
 return {data:data.subarray(0,n)}
 }
 function trunk(h){return [.32*(h/22)**2+.066*sin(h*.53),h,.07*sin(.82*h)]}
 const radius=h=>.014+.33*(1-h/22)**1.17+.19*Math.exp(-h*2)
 for(let j=0;j<110;j++)stick(trunk(j/5),trunk((j+1)/5),radius(j/5),radius((j+1)/5),32,.33+U()*.04)
 const bark=rand(235)
 for(let j=0;j<(lite?0:12500);j++){
 let a=bark()*6.28,h=bark()**1.7*17,r=radius(h)*(1+.066*sin(a*7)+.035*cos(13*a)),p=off(trunk(h),a,r,0),w=.008+bark()*.042,l=.026+bark()*.141,N=[cos(a),0,sin(a)],C=mul([1,.83,.68],.19+.31*bark()),x=off(p,a+1.57,w,0),y=off(p,a-1.57,w,.01),z=off(p,a,.018,0)
 for(let d of [-1,1]){let tip=off(p,a,-.013,l*d);v(x,N,C);v(tip,N,C);v(z,N,C);v(y,N,C);v(tip,N,C);v(z,N,C)}
 }
 for(let h=.8;h<21.95;h+=.35+.36*R()){
 let u=h/22,az=R()*6.28,arms=3+Math.floor(R()*4),group=.93+U()*.13
 for(let m=0;m<arms;m++){
 let a=az+m*6.28/arms+U()*.23,p=trunk(h+U()*.093),dead=h<2.45||R()<.41*Math.exp(-h*.24),L=(.05+5.25*(1-u)**.91)*group*(1+.17*cos(a+1.4)+U()*.21)*(dead?.08+.56*R():1)
 if(record&&!dead)record.push([p,a,L,u]);
 let slope=-.26+.51*u+U()*.13-load*.05,curve=U()*.19,M=Math.ceil(4+L*3.4),last=p,dust=ice()
 for(let j=1;j<=M;j++){
 let f=j/M,A=a+f*curve,q=off(p,A,L*f,L*(slope*f-.46*f*(1-f)+.017*sin(f*8))+.035*U()*f)
 stick(last,q,L*.016*(1-f+1/M)+.006,L*.016*(1-f)+.006,5);last=q
 if(f<.12||R()<.115)continue
 for(let d of [-1,1]){
 let b=A+d*(.65+.78*R()),l=(.16+.19*L)*(1-.68*f)*(.44+.68*R()),s=off(q,b,l,l*(.14*U()-.23+u*.36))
 stick(q,s,.012,.003,3)
 if(dead)continue
 let shade=(.83+.39*f+.13*u+U()*.15),hang=(.15+.73*(1-u))*(.62+R()*.7)*Math.min(1,L*.78),K=lite?2:3+Math.floor(l*5)
 for(let k=0;k<K;k++){
 let t=(k+R())/K,o=mix(q,s,t),B=b+U()*1.38,len=(lite?1.32:1)*hang*(.28+R()*.79)*(.66+.55*t),w=(.13+.23*R())*Math.min(1,L)
 let mid=off(o,B,w,-len*.44+.058+U()*.075),end=off(mid,B+.32*U(),w*.38,-len*.64-.045)
 spray(o,mid,B,shade,ice()*.68+dust*.32<load)
 if(len>.16)spray(mix(o,mid,.85),end,B+.44,shade*.82,ice()<load*.14)
 }}
 }}}
 for(let j=0;j<7;j++)spray(trunk(21.72),off(trunk(22),j,.1,.18+.025*j),j,1.3,false);if(n>data.length)throw Error('mesh');return {data:data.subarray(0,n)}
}
function shape(i,k){
 let r=rand(899+499*k+i*67),s=k===0?1:k>23?.21+.32*r():.57+.5*r()
 return [s,s*(.76+.49*r()),s*(.78+.45*r()),r()*6.28,(r()-.47)*.116,.74+.33*r()]
}
function adjust(data,x,y,z,id,k){
 let [s,w,b,a,lean,hue]=shape(id,k)
 for(let m=0;m<data.length;m+=11){
 let t=data[m+1],u=data[m]*w+lean*t*s*(t/22),v=data[m+2]*b
 data[m]=x+u*cos(a)-v*sin(a);data[m+1]=y+s*t;data[m+2]=z+u*sin(a)+v*cos(a)
 let l=data[m+3],h=data[m+5];data[m+3]=l*cos(a)-h*sin(a);data[m+5]=l*sin(a)+h*cos(a)
 for(let j=6;j<9;j++)data[m+j]*=hue
 }}
// Reserve individual twig meshes for the nearest crowns. All other trees retain solid 3D branches.
const closeTrees=[]
for(let [idx,arr] of stands.entries()){
 for(let j=arr.length-8;j>=0;j-=8){
 let [x,y,z,sc,ca,sa,tone]=arr.slice(j,j+8)
 if(z>1.92&&closeTrees.length<4&&Math.abs(x)<.42&&sc>.00455){
 closeTrees.push([x,y,z,sc,idx>=4?1:idx%2?0:2,ca,sa,tone])
 arr.splice(j,8)
 }
 }}
let cache='',models=[]
const tex=gl.createTexture()
gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,tex)
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,7);gl.activeTexture(gl.TEXTURE0)
// Derive compact solid branches from the same trees as the near grove.
const groups=stands.map((instances,index)=>{
 const lar=index>=4,r=rand(781+index*124)
 record=[]; grow(lar?2:0,1+3*index,1,0,true)
 let axes=record;record=null
 let vertices=[]
 function face(a,b,c,color,kind,keep=1){
  let n=unit(cross(plus(b,mul(a,-1)),plus(c,mul(a,-1))))
  for(let p of [a,b,c])vertices.push(...p,...n,...color,kind,keep)
 }
 let H=lar?23:22
 for(let k=0;k<5;k++){
  let a=k*1.256637,b=a+1.256637
  let A=off([0,0,0],a,.39,0),B=off([0,0,0],b,.39,0),C=off([0,0,0],a,.12,H),D=off([0,0,0],b,.12,H)
  face(A,C,B,[.32,.22,.15],0);face(C,D,B,[.3,.21,.15],0)
 }
 for(let [o,a,L,u] of axes){
  if(r()<.485&&u<.89)continue
  let length=L*(.95+.13*r()),rise=length*((lar?-.32:-.26)+.5*u+.21*(r()-.5)),width=(.26+.245*r())*length+.075
  let mid=off(o,a,length*(.34+.23*r()),rise*.54-length*(.115+.21*r()))
  let end=off(o,a+.18*(r()-.5),length,rise)
  let ridge=plus(mid,[0,.16+length*.215,0]),low=plus(mid,[0,-.17-length*.19,0])
  let left=off(mid,a+1.57,width,-r()*.23),right=off(mid,a-1.57,width*.86,-r()*.25)
  let leaf=mul(lar?[.25,.36,.15]:[.128,.237,.151],(.78+r()*.44)*(.72+.47*u)),kind=lar?2:1,keep=r()
  let ring=[[0,o[1],0],left,end,right]
  for(let j=0;j<4;j++){
   let x=ring[j],y=ring[(j+1)%4]
   face(x,y,ridge,leaf,kind,keep)
   face(y,x,low,mul(leaf,.71),kind,keep)
  }
 }
 const mainCount=vertices.length/11
 for(let layer=0;layer<4;layer++){
   let base=H*(.13+.195*layer),rad=3.35-.66*layer
   for(let j=0;j<7;j++){
     let a=j*6.283185/7+layer*.73,b=a+6.283185/7
     face([0,min(H,base+H*.36),0],off([0,base,0],b,rad,0),off([0,base,0],a,rad,0),lar?[.21,.29,.12]:[.11,.22,.15],1,1)
   }
 }
 let vao=gl.createVertexArray(),ib;gl.bindVertexArray(vao)
 for(let [array,first,last,stride] of [[vertices,0,4,11],[instances,4,6,8]]){
  ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ib);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(array),first?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
  for(let i=first;i<last;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i>=4?4:i===3?2:3,gl.FLOAT,false,stride*4,(i-first)*(i>=4?16:12));if(i>=4)gl.vertexAttribDivisor(i,1)}
 }
 gl.bindVertexArray(null);return [vao,mainCount,instances,ib,new Float32Array(instances.length)]
})
function renderTrees(snow,autumn,visible,reflect){
gl.uniform1i(loc('woodland'),1)
for(let [vao,n,arr,ib,buffer] of groups){
 let used=0
 for(let k=0;k<arr.length;k+=8)if(visible(arr[k],arr[k+1],arr[k+2],arr[k+3])){
 for(let j=0;j<8;j++)buffer[used++]=arr[k+j]
 }
 if(!used)continue
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,ib);gl.bufferSubData(gl.ARRAY_BUFFER,0,buffer,0,used);gl.drawArraysInstanced(gl.TRIANGLES,reflect?n:0,reflect?28:n,used/8)
}
gl.uniform1i(loc('woodland'),0)

let state=snow>.5?0:autumn>.42?2:1
if(cache!==state){
for(let {v,b} of models){gl.deleteBuffer(b);gl.deleteVertexArray(v)}
models=[];cache=state
for(let [id,k] of [[0,1],[2,2],[0,7]]){
 let {data}=grow(id,k,state,.83,true)
 adjust(data,0,0,0,id,k)
 let v=gl.createVertexArray(),b=gl.createBuffer()
 gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
 for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?2:3,gl.FLOAT,false,44,i*12)}
 models.push({v,b,n:data.length/11})
}}
gl.uniform1i(loc('realTree'),1)
for(let [x,y,z,h,k,c,s,tint] of closeTrees){
 if(!visible(x,y,z,h))continue
 let {v,n}=models[k];gl.bindVertexArray(v);gl.uniform3f(loc('treeTurn'),c,s,tint);gl.uniform4f(loc('root'),x,y,z,h);gl.drawArrays(gl.TRIANGLES,0,n)
}
gl.uniform3f(loc('treeTurn'),1,0,1)
for(let [x,z,h,k] of [[-.373,1.97,.236,0],[.389,1.95,.208,1],[-.35,2.52,.184,2],[.303,2.55,.208,0],[-.61,2.13,.205,1],[.63,2.12,.224,2],[-.39,2.47,.155,0],[.57,2.23,.159,0],[-.69,2.27,.18,2]]){
 if(valley(x,z)<.109||!visible(x,valley(x,z),z,h/22))continue
 let {v,n}=models[k];gl.bindVertexArray(v);gl.uniform4f(loc('root'),x,valley(x,z)-.003,z,h/22);gl.drawArrays(gl.TRIANGLES,0,n)
}
gl.bindVertexArray(null);gl.uniform1i(loc('realTree'),0)
}
renderTrees.near=closeTrees.length
return renderTrees
})()
const rf=gl.createFramebuffer(),rt=gl.createTexture(),rd=gl.createRenderbuffer()
let lastMirror=''
gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,rt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1024,640,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
for(let [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)
gl.bindFramebuffer(gl.FRAMEBUFFER,rf);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rt,0)
gl.bindRenderbuffer(gl.RENDERBUFFER,rd);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,1024,640);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rd)
gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0)
let peak=0
for(let j=0;j<mountainEnd*3;j+=3)if(pts[j+1]>pts[peak+1])peak=j
let path=[Array.from(pts.slice(peak,peak+3))]
for(let i=1;i<=38;i++){
 let z=path[0][2]+i*.025, x=.047-.38*(z+.1)+.044*sin(i*.66)+.021*sin(i*1.33)
 let k=3*(Math.round((z+1.08)*590/2.35)*1071+Math.round((x+2.2)*1070/4.4))
 path.push(Array.from(pts.slice(k,k+3)))
}
path.reverse()

self.onmessage=({data})=>{
 const {width,height,camera,month,hour,elevation,azimuth,time,season}=data
 if(cv.width!==width||cv.height!==height){cv.width=width;cv.height=height}
 const {yaw,pitch,level,zoom:z,shift}=camera,a=width/height,phase=time
 const snow=season.winter,autumn=season.autumn
 const day=min(1,max(0,(elevation+7)/14))
 const blend=day*day*(3-2*day)
 const az=-.72+blend*((azimuth-180)*.018+.72)
 const el=.44+blend*(max(.19,elevation*.0174533)-.44),tile=[1,1,shift,camera.rise||0]
 const light=[month,hour,az,el,snow,autumn].join()
 if(light!==priorLight){dirty=true;priorLight=light}
 gl.uniform4f(loc('crop'),...(tile||[1,1,0,0]));gl.uniform3f(loc('L'),sin(az)*cos(el),sin(el),cos(az)*cos(el))
 gl.uniform4f(loc('eye'),yaw,pitch,z/a,z)
 for(let [k,v] of Object.entries({hour,phase,autumn,day,altitude:elevation,lunar:6.283185*(data.moon?.[3]??.5),ice:min(1,max(0,(snow-.55)/.39)),aspect:a,snow,level}))gl.uniform1f(loc(k),v)
 gl.uniform1i(loc('mode'),day<.88?2:0)
 function pass(sh,w,h,mir=false){
 gl.uniform2f(loc("viewport"),w,h);gl.uniform1i(loc("mirror"),mir);gl.uniform1i(loc("reservoir"),3);gl.uniform1i(loc("branches"),4);
 gl.bindVertexArray(null);
 gl.viewport(0,0,w,h);gl.uniform1i(loc('shadow'),sh);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 if(!sh){gl.uniform1i(loc('backdrop'),1);gl.drawArrays(gl.TRIANGLES,0,3);gl.uniform1i(loc('backdrop'),0)}
 // Keep the visible terrain identical to the shadow caster throughout movement.
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mir?fastI:I)
 if(sh){
   // Water must not cast a shadow on its own surface.
   gl.drawElements(gl.TRIANGLES,stoneIndex-6,gl.UNSIGNED_INT,0)
   gl.drawElements(gl.TRIANGLES,treeIndex-stoneIndex,gl.UNSIGNED_INT,stoneIndex*4)
 }else gl.drawElements(gl.TRIANGLES,mir?fastN:(snow>.44?treeIndex:count),gl.UNSIGNED_INT,0)
 // Test a conservative crown bound in the same clip space as the
 // vertex shader. The reflection pass uses an unshifted camera.
 const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch)
 const sx=3.7*z/a,syScale=3.7*z,offset=mir?0:shift
 const padX=hypot(sx,1+abs(offset)),padY=hypot(syScale,1+abs(tile[3]))
 forestPass(snow,autumn,(x,y,Z,h)=>{
 if(sh)return true
 const radius=h*25,Y=(mir?.214-y-radius*.5:y+radius*.5)-level
 const axis=x*sy+Z*cy,depth=3.7-axis*cp-Y*sp
 const u=(x*cy-Z*sy)*sx+offset*depth,v=(Y*cp-axis*sp)*syScale+(mir?0:tile[3])*depth
 return abs(u)<=depth+radius*padX&&abs(v)<=depth+radius*padY
 },mir)
 }
 if(dirty){gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);pass(1,size,size);dirty=false}
 gl.bindTexture(gl.TEXTURE_2D,D)
 // Reuse subpixel changes in the rippled reflection.
 let key=[a,Math.round(yaw*600),Math.round(pitch*600),Math.round(z*600),Math.round(level*600),light].join()
 if(key!==lastMirror&&level<.55&&tile[3]>-1){
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0)
 gl.bindFramebuffer(gl.FRAMEBUFFER,rf);gl.uniform4f(loc("crop"),1,1,0,0);pass(0,1024,640,true)
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,rt);gl.activeTexture(gl.TEXTURE0);lastMirror=key}
 gl.uniform4f(loc("crop"),...(tile||[1,1,0,0]));gl.bindFramebuffer(gl.FRAMEBUFFER,null);pass(0,cv.width,cv.height)

 if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Gipfelpfad WebGL')
 const frame=cv.transferToImageBitmap()
 self.postMessage({frame},[frame])
}
self.postMessage({path,stats:{name:'Gipfelpfad 02.2',trees:stands.reduce((s,a)=>s+a.length/8,9+forestPass.near)}})
