/* ORVIA Summit · Renderer (WebGL 2, ohne Bibliothek)
   ---------------------------------------------------------------------------
   Einheiten: 1 = 1 km · x rechts · y oben (0 = Seespiegel) · z in Blickrichtung.
   Gelände, Schnee, Wald und Route stammen aus tools/summit (prozedural, reproduzierbar per Seed).
   Dieses Modul kennt weder DOM der App noch Nutzerdaten. Steuerung: js/summit.js. */
;(() => {
'use strict'
const W=960,H=1152,X0=-6,DX=.0125,SX=12,SZ=14.4
const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)}
const pause=()=>new Promise(r=>setTimeout(r,0))
const half=z=>1.0+.395*z                                  // sichtbarer Keil, siehe tools/summit/pack.py

/* ---------------------------------------------------------------- Shader -- */
const HEAD=`#version 300 es
precision highp float;precision highp sampler2D;
`
const COMMON=`
uniform vec3 eye,sun,sunC,skyT,skyH,amb,fogC;
uniform vec4 cam;            // sin, cos (Gieren), Brennweite, Horizont
uniform vec4 season;         // Schneegrenze, Frische, Herbst, Winter
uniform vec4 air;            // Zeit, Dunst, Talnebel, Nacht
uniform vec2 view,cloud;     // Pixelgröße · Zirren, Quellwolken
uniform vec3 moonD,moonL;    // Richtung im Bild · Beleuchtung in der Mondscheibe
uniform vec4 moonP;          // Neigung, beleuchteter Anteil, über Horizont, Lichtstärke
uniform float glow,expo,wet;
uniform sampler2D tH,tN,tA,tS,tR,tG,tK,tM;
const vec2 SZ=vec2(12.,14.4);
vec2 muv(vec2 p){return vec2(p.x+6.,p.y)/SZ;}
float hgt(vec2 p){return texture(tH,muv(p)).r;}
vec3 tone(vec3 c){
  c*=expo;
  c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.06);
  c=max(c,0.);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(1./2.2));
}
float dither(vec2 p){return (fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))))-.5)/255.;}
const float DOME=.30;
const vec3 MOONLIGHT=vec3(.96,.98,1.);
vec3 skyCol(vec3 d){
  float y=max(d.y,0.);
  // Gestreutes Sonnenlicht aus der Atmosphärentabelle (js/summit-sky.js)
  float e=asin(min(y,.99))/DOME,a=atan(d.x,d.z)/DOME;
  vec2 q=vec2(clamp(a/3.5+.5,0.,1.),pow(clamp((e-.004)/1.40,0.,1.),.625));
  q=(q*vec2(47.,39.)+.5)/vec2(48.,40.);
  vec3 c=texture(tK,q).rgb;
  vec3 n=mix(skyH,skyT,1.-exp(-y*6.2));
  // Einfachstreuung unterschätzt das weißblaue Mehrfachlicht am hohen Tag
  c=mix(c,n,max(air.w,.42*smoothstep(.06,.28,sun.y)));
  float side=dot(normalize(d.xz+1e-5),normalize(sun.xz));
  c+=glow*.42*mix(vec3(.17,.075,.10),vec3(.36,.15,.05),smoothstep(-.7,.6,side))*exp(-y*8.)*(.4+.6*smoothstep(0.,.07,y));
  if(air.w>0.){
    // Mondhelle Luft, Eigenleuchten und ein Rest Talbeleuchtung am Horizont
    float g=max(dot(d,moonD),0.);
    c+=air.w*moonP.w*vec3(.0050,.0092,.0195)*(.55+.45*g*g+.9*exp(-(1.-g)*90.));
    c+=air.w*(vec3(.0035,.0045,.0040)*exp(-y*5.)+vec3(.013,.0085,.0045)*exp(-y*15.));
  }
  return c;
}
// Bewölkung: x Zirren, y Quellwolken, z Dichte, w Schattierung. Auch die Sterne fragen sie ab.
vec4 clouds(vec3 d){
  float y=max(d.y,0.);vec2 p=d.xz/(d.y+.16);float t=air.x*.00042;
  float warp=texture(tR,p*.07+vec2(t,0.)).b-.5;
  float ci=texture(tR,vec2(p.x*.055+p.y*.035,p.y*.16)+warp*.13+vec2(t*1.6,0.)).r;
  float cj=texture(tR,vec2(p.x*.17+p.y*.10,p.y*.42)+warp*.3+vec2(t*2.6,.3)).b;
  float ck=texture(tR,vec2(p.x*.62+p.y*.35,p.y*1.7)+warp*.5+vec2(t*3.4,.7)).b;
  float cir=smoothstep(.52,.95,ci+.34*(cj-.5)+.16*(ck-.5)+.10*(cloud.x-.8))*smoothstep(.03,.16,y)*(1.-.90*smoothstep(.15,.31,y))*.40;
  vec2 u=vec2(atan(d.x,d.z)*1.05+t*2.2,y*2.7);
  float cu=texture(tR,u*vec2(.62,.70)+vec2(.13,.02)).r*.70+texture(tR,u*vec2(2.1,2.3)+vec2(t*2.,.4)).b*.28+texture(tR,u*5.9).b*.12+(texture(tR,u*14.).b-.5)*.07;
  float lay=smoothstep(.0,.05,y)*(1.-smoothstep(.09,.30,y));
  float den=smoothstep(.60,.80,cu*(.60+.50*lay)+.075*lay+.075*(cloud.y-.8));
  float up=texture(tR,(u+vec2(sun.x*.05,.035+.03*sun.y))*vec2(.62,.70)+vec2(.13,.02)).r;
  return vec4(cir,den,cu,clamp(.62+(cu-up)*2.4,.12,1.));
}
// Analytischer Höhennebel plus Luftperspektive
vec4 fog(vec3 p){
  vec3 v=p-eye;float L=length(v);
  float k=4.2,dy=v.y;
  float a=exp(-k*max(eye.y,0.)),b=(1.-exp(-k*dy))/(abs(dy)<1e-3?1e-3*k:k*dy);
  if(abs(dy)<1e-3)b=1.;
  float n=texture(tR,p.xz*.11+vec2(air.x*.0011,0.)).r*.7+texture(tR,p.xz*.31-vec2(air.x*.0017,.2)).b*.5;
  float m=air.z*a*b*max(L-1.2,0.)*(.35+1.25*n);
  float h=air.y*L*exp(-.38*max(p.y,0.));
  float f=1.-exp(-m-h);
  vec3 d=v/L;float s=max(dot(d,sun),0.);
  vec3 c=fogC+sunC*(.035+.11*pow(s,6.))*(1.-exp(-L*.12));
  return vec4(c,f);
}
float snowLine(vec3 p,float pot,float n){
  return pot-.52+(p.y-season.x)*.62+(n-.5)*.34;
}
`
const NOISE_FS=HEAD+`
in vec2 q;out vec4 o;
uint h(uvec2 p){p=p*uvec2(1597334673u,3812015801u);uint n=(p.x^p.y)*1597334673u;return n^(n>>15);}
vec2 g(ivec2 i,int m,uint s){i=((i%m)+m)%m;uint n=h(uvec2(i)+s*uvec2(7919u,104729u));n*=2654435769u;float a=float(n>>8)*6.2831853/16777216.;return vec2(cos(a),sin(a));}
float gn(vec2 p,int m,uint s){ivec2 i=ivec2(floor(p));vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(g(i,m,s),f),dot(g(i+ivec2(1,0),m,s),f-vec2(1,0)),u.x),mix(dot(g(i+ivec2(0,1),m,s),f-vec2(0,1)),dot(g(i+ivec2(1,1),m,s),f-vec2(1,1)),u.x),u.y);}
void main(){
  float a=0.,b=0.,c=0.,d=0.,w=.5,k=1.;int m=4;
  for(int i=0;i<7;i++){vec2 p=q*float(m);
    a+=w*gn(p,m,uint(i));float r=1.-abs(1.8*gn(p,m,uint(i+20)));r*=r;b+=w*r*k;k=clamp(r*1.6,0.,1.);
    if(i<6)c+=w*gn(p*2.,m*2,uint(i+40));
    m*=2;w*=.5;}
  d=gn(q*128.,128,77u)*.6+gn(q*64.,64,78u)*.4;
  o=vec4(a*1.25+.5,b*1.05,c*1.25+.5,d*.9+.5);
}`
// Felsrelief: Klüfte und Bankung als Gradient, für senkrechte Wände
const ROCK_FS=HEAD+`
in vec2 q;out vec4 o;uniform sampler2D tR;
float f(vec2 p){float w=texture(tR,p+.21).r-.5;
  return texture(tR,p*vec2(1.,.75)+w*.06).g*.60+texture(tR,p*vec2(1.,4.)+vec2(.37,w*.25)).g*.34+texture(tR,p*vec2(3.,2.)+.11).g*.22;}
void main(){float e=1./1024.,c=f(q);vec2 g=vec2(f(q+vec2(e,0.))-f(q-vec2(e,0.)),f(q+vec2(0.,e))-f(q-vec2(0.,e)));
  o=vec4(clamp(g*3.4+.5,0.,1.),clamp(c*.95,0.,1.),1.);}`
const QUAD_VS=HEAD+`out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(q*2.-1.,.99999,1.);}`
// Normale + Felsdetail in hoher Auflösung, einmalig
const NORMAL_FS=HEAD+`
in vec2 q;out vec4 o;uniform sampler2D tF,tR;uniform vec2 res;
float tx(ivec2 i){return texelFetch(tF,clamp(i,ivec2(0),ivec2(959,1151)),0).r;}
vec4 cw(float t){float a=t*t,b=a*t;return vec4(1.-3.*t+3.*a-b,4.-6.*a+3.*b,1.+3.*t+3.*a-3.*b,b)/6.;}
float hb(vec2 p){p-=.5;ivec2 i=ivec2(floor(p));vec2 f=fract(p);vec4 a=cw(f.x),b=cw(f.y);float s=0.;
  for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=a[x]*b[y]*tx(i+ivec2(x-1,y-1));return s;}
float fine(vec2 uv,float hh,float rk){
  vec2 p=uv*vec2(12.,14.4);
  float r=texture(tR,p*.83).g*.55+texture(tR,p*2.3+.37).g*.30;
  float c=texture(tR,p*3.7).r-.5;
  float s=hh*26.+p.x*4.1-p.y*1.7+3.*(texture(tR,p*.4).r-.5);
  float lay=abs(fract(s)-.5)-.25;
  return rk*(r*.050+c*.014+lay*.0085);
}
void main(){
  vec2 uv=q,e=1./vec2(960.,1152.),t=1./res;
  float l=hb((uv-vec2(e.x,0.))/e),r=hb((uv+vec2(e.x,0.))/e),d=hb((uv-vec2(0.,e.y))/e),u=hb((uv+vec2(0.,e.y))/e),m=hb(uv/e);
  vec2 g=vec2(r-l,u-d)/.025;
  float s=length(g),rk=smoothstep(.62,1.25,s)*smoothstep(.15,.6,m);
  // Halbe Zelle für schärfere Grate
  vec2 g2=vec2(hb((uv+vec2(t.x,0.))/e)-hb((uv-vec2(t.x,0.))/e),hb((uv+vec2(0.,t.y))/e)-hb((uv-vec2(0.,t.y))/e))/(2.*12.*t.x);
  g=mix(g,g2,.75);
  float f0=fine(uv,m,rk);
  vec2 df=vec2(fine(uv+vec2(t.x,0.),m,rk)-f0,fine(uv+vec2(0.,t.y),m,rk)-f0)/(12.*t.x);
  g+=clamp(df,-1.3,1.3);
  vec3 n=normalize(vec3(-g.x,1.,-g.y));
  o=vec4(n.xz*.5+.5,clamp(.5+f0*16.-.16*rk,0.,1.),1.);
}`
const AUX_FS=HEAD+`
in vec2 q;out vec4 o;uniform sampler2D tH,tP;
void main(){
  float h=texture(tH,q).r,s=0.;
  for(int a=0;a<14;a++){float w=float(a)*.44879895;vec2 d=vec2(cos(w),sin(w));float mt=0.,r=.018;
    for(int i=0;i<13;i++){mt=max(mt,(texture(tH,q+d*r/vec2(12.,14.4)).r-h)/r);r*=1.42;}
    s+=1.-mt/sqrt(1.+mt*mt);}
  vec4 p=texture(tP,q);                     // Schnee, Abfluss, Wald, Gletscher
  o=vec4(s/14.,p.x,p.z,mix(p.y,p.w,smoothstep(1.62,1.72,h)));
}`
const SHADOW_FS=HEAD+`
in vec2 q;out vec4 o;uniform sampler2D tH;uniform vec3 dir;uniform float low;
void main(){
  float h=texture(tH,q).r+.006,k=1.,t=.02;
  vec2 st=dir.xz/vec2(12.,14.4);
  for(int i=0;i<84;i++){
    float y=h+dir.y*t;if(y>2.95)break;
    vec2 p=q+st*t;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)break;
    k=min(k,.5+(y-texture(tH,p).r)/(t*.030+.004));
    if(k<0.)break;
    t+=.014+t*.045;}
  k=clamp(k,0.,1.);
  // Letztes Licht: der Erdschatten steigt an den Wänden hoch
  k*=smoothstep(low-.22,low+.22,h);
  o=vec4(k,0.,0.,1.);
}`
const PROJ=`
vec4 proj(vec3 p){vec3 v=p-eye;float x=v.x*cam.y-v.z*cam.x,z=v.x*cam.x+v.z*cam.y;
  return vec4(x*cam.z,v.y*cam.z*view.x/view.y+cam.w*z,z*1.004-.08,z);}
`
const TERRAIN_VS=HEAD+COMMON+PROJ+`
layout(location=0)in vec3 pos;out vec3 P;
void main(){P=pos;gl_Position=proj(pos);}`
const GROUND=`
vec3 ground(vec3 p,out vec3 N,out float sn){
  vec2 uv=muv(p.xz);
  vec4 nm=texture(tN,uv),ax=texture(tA,uv);
  N=vec3(nm.x*2.-1.,0.,nm.y*2.-1.);N.y=sqrt(max(.02,1.-dot(N.xz,N.xz)));
  float ao=ax.r,steep=1.-N.y;
  // Wandrelief triplanar: senkrechte Flächen bekommen echte Struktur statt gestreckter Karten
  float cliff=smoothstep(.16,.36,steep);
  vec2 wt=abs(N.xz)+.001;wt=wt*wt*wt;wt/=wt.x+wt.y;
  vec4 ga=texture(tG,p.zy*vec2(1.05,1.25)),gb=texture(tG,p.xy*vec2(1.05,1.25)+.3);
  vec4 gc=texture(tG,p.zy*vec2(3.9,4.3)+.6),gd=texture(tG,p.xy*vec2(3.9,4.3)+.8);
  vec2 da=(ga.xy-.5)*1.25+(gc.xy-.5)*.75,db=(gb.xy-.5)*1.25+(gd.xy-.5)*.75;
  float rel=mix(gb.z*.62+gd.z*.38,ga.z*.62+gc.z*.38,wt.x);
  vec3 N0=N;
  N=normalize(N-cliff*2.1*(wt.x*vec3(0.,da.y,da.x)+wt.y*vec3(db.x,db.y,0.)));
  float n1=texture(tR,p.xz*.52).r,n2=texture(tR,p.xz*2.9+.31).b,n3=texture(tR,vec2(p.x+p.z*.4,p.y*.6)*1.45).g;
  // Fels: Bankung, Klüfte, Verwitterung
  float tilt=p.y+.09*p.x-.05*p.z;
  float band=texture(tR,vec2(tilt*1.9,p.x*.045+p.z*.03)).r,streak=texture(tR,vec2((p.x+p.z)*1.25,p.y*.22)).b;
  vec3 rock=mix(vec3(.042,.044,.052),vec3(.172,.152,.134),clamp(band*.85+n1*.55-.28,0.,1.));
  rock=mix(rock,vec3(.27,.205,.145),.26*smoothstep(.52,.78,streak));
  // Schräg verlaufende Granitklüfte, mit der Felsnormalen gefiltert
  float seam=rel+.18*(streak-.5)+.12*(band-.5);
  float aa=clamp(fwidth(seam),.018,.16);
  float joint=1.-smoothstep(.34-aa,.39+aa,seam);
  rock*=mix(vec3(1.),vec3(.94,1.,1.09)*(1.08-.43*joint+.24*(rel-.5)),cliff);
  rock*=.62+.6*nm.b;rock*=mix(1.,.30+1.45*rel,cliff);
  // Geröll, Matten, Waldboden
  vec3 scree=vec3(.150,.143,.135)*(.68+.6*n2);
  vec3 meadow=mix(vec3(.088,.092,.034),vec3(.046,.066,.020),n1);
  meadow=mix(meadow,vec3(.078,.118,.030),season.y*.6);
  meadow=mix(meadow,vec3(.215,.125,.042),season.z*.75);
  meadow=mix(meadow,vec3(.155,.125,.078),season.w*.8);
  meadow*=.6+.8*n2;
  float bloom=season.y*smoothstep(.60,.72,texture(tR,p.xz*9.).a)*smoothstep(.5,.62,n1);
  meadow=mix(meadow,mix(vec3(.42,.34,.09),vec3(.36,.17,.33),step(.5,n2)),bloom*.5);
  float green=(1.-smoothstep(.95+.35*n1,1.45+.35*n1,p.y))*(1.-smoothstep(.24,.40,steep+.12*(n2-.5)));
  float talus=(1.-smoothstep(.26,.42,steep));
  vec3 c=mix(rock,scree,talus*.8);c=mix(c,meadow,green);
  float wood=smoothstep(.12,.55,ax.b);
  vec3 pine=mix(vec3(.016,.030,.017),vec3(.040,.062,.026),n2);
  pine=mix(pine,vec3(.20,.105,.022),season.z*smoothstep(.50,.64,n1)*.8);
  c=mix(c,pine,wood*.92);
  // Uferkies
  float shore=(1.-smoothstep(.006,.022,p.y));c=mix(c,vec3(.33,.31,.27)*(.75+.5*n2),shore*(1.-wood*.4));
  // Schmelzwasser
  float flow=ax.a; // oberhalb der Wasserfälle ab 1,72 km ist dieser Kanal die Gletschermaske
  float cas=smoothstep(.50,.62,flow)*smoothstep(.10,.30,steep)*smoothstep(.12,.3,p.y)*(1.-smoothstep(1.3,1.8,p.y));
  float run=texture(tR,vec2((p.x+p.z)*6.,p.y*2.4+air.x*.11)).b;
  c=mix(c,vec3(.72,.80,.86)*(.6+.7*run),cas*wet);
  // Schnee und Eis
  float cover=snowLine(p,ax.g,n1*.45+n2*.35+.2*rel)+.10*(rel-.5)*cliff;
  float lee=dot(N0.xz,vec2(.86,.51));
  float drift=(n3-.5)*.11+.074*lee+.042*(n1-.5);
  cover+=drift-.07*cliff*joint;
  sn=smoothstep(-.02,.07,cover)*(1.-smoothstep(.46,.66,1.-mix(N0.y,N.y,.45)-.16*ax.g));
  sn*=1.-.80*wood*(1.-.22*season.w);
  float dust=smoothstep(-.06,.22,cover)*smoothstep(.50,.80,N.y+.25*(n2-.5)+.2*(rel-.5))*.8;
  sn=max(sn,dust*(1.-wood*.8));
  vec3 white=mix(vec3(.80,.845,.90),vec3(.90,.915,.93),n2);
  // Gletschereis in Bruchzonen
  float glacier=smoothstep(1.72,1.83,p.y)*ax.a;
  float ice=max(glacier,.36*smoothstep(.6,.82,ax.g)*smoothstep(1.05,1.6,p.y))
           *smoothstep(.045,.22,steep)*(1.-smoothstep(.42,.55,steep));
  // Unterbrochene Brüche entlang gekrümmter Höhenlinien. Helle Firnlippe zur Bergseite.
  vec2 field=vec2(p.x*.62+p.z*.31,p.y*1.65-p.z*.14)+.13*vec2(n1,n3);
  vec2 fractures=texture(tR,field).rg;
  float edge=fractures.x+.16*(n2-.5)-.50;
  float fw=max(.009,fwidth(edge));
  float breaks=(.044/(.044+fw))
                 *smoothstep(.40,.66,fractures.y+.24*(n1-.5));
  float fissure=(1.-smoothstep(.012,.036+fw,abs(edge)))*breaks;
  float lip=(1.-smoothstep(.01,.055+fw,abs(edge-.068)))*breaks;
  white*=1.+drift*.75+.10*(n3-.5);
  white=mix(white,vec3(.21,.48,.59),ice*(.13+.83*fissure))+.15*lip*ice;
  c=mix(c,white,sn);
  N=normalize(mix(N,N0,sn*.86)+sn*vec3(n3-.5,0.,n2-.5)*.115);
  sn*=1.-.6*ice*fissure;
  // Waldboden liegt im Schatten der Kronen
  c*=mix(1.,.62,wood*(1.-sn));
  float winterDay=season.w*(1.-air.w);
  c*=mix(vec3(1.),vec3(.62,.72,.86),sn*winterDay*(1.-.32*smoothstep(.15,.55,sun.y)));
  c=mix(c,pine*vec3(.54,1.04,1.14),winterDay*wood*(.50+.33*n1));
  return c;
}
vec3 lit(vec3 p,vec3 c,vec3 N,float sn){
  vec2 uv=muv(p.xz);float ao=texture(tA,uv).r,sh=texture(tS,uv).r;
  float nl=dot(N,sun),d=max(nl,0.);
  d=mix(d,max((nl+.18)/1.18,0.),sn*.7);
  vec3 sk=mix(fogC*.55,amb,.5+.5*N.y);
  float shade=texture(tR,p.xz*.076+vec2(-air.x*.0018,.13)).g;
  sh*=1.-.30*cloud.y*smoothstep(.47,.71,shade)*(1.-air.w);
  vec3 L=sunC*d*sh+sk*(.22+.78*ao*ao);
  // Rückstrahlung der Schneefelder
  L+=sunC*(.055+.05*sn)*ao*max(0.,.55-.45*N.y+.2)*smoothstep(.4,1.5,p.y);
  vec3 o=c*L;
  if(sn>.02){vec3 v=normalize(eye-p),h=normalize(v+sun);
    float g=texture(tR,p.xz*31.).a;
    o+=sunC*sh*sn*(.045*pow(max(dot(N,h),0.),24.)+.35*step(.83,g)*pow(max(dot(N,h),0.),6.)*smoothstep(8.,2.,length(p-eye)));}
  return o;
}
`
const TERRAIN_FS=HEAD+COMMON+GROUND+`
in vec3 P;out vec4 o;
void main(){
  vec3 N;float s;vec3 c=ground(P,N,s);
  c=lit(P,c,N,s);
  vec4 f=fog(P);c=mix(c,f.rgb,f.a);
  o=vec4(tone(c)+dither(gl_FragCoord.xy),1.);
}`
const WATER_VS=HEAD+COMMON+PROJ+`
out vec3 P;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);P=vec3(mix(-2.3,2.1,q.x),0.,mix(3.7,6.3,q.y));gl_Position=proj(P);}`
const WATER_FS=HEAD+COMMON+GROUND+`
in vec3 P;out vec4 o;
void main(){
  float b=hgt(P.xz);if(b>.004)discard;
  float open=smoothstep(.50,.66,texture(tR,P.xz*vec2(.55,1.1)).r+.25*(texture(tR,P.xz*3.).b-.5));
  float sh=texture(tS,muv(P.xz)).r;
  vec3 iceC=vec3(.80,.85,.91)*(sunC*max(sun.y+.06,0.)*sh+amb*.92);
  // Opaque snow hides the reflection. Skip the height-field ray march on these pixels.
  if(season.w>=.95){
    float scour=texture(tR,P.xz*vec2(.8,4.2)).g;
    vec3 clearIce=vec3(.21,.39,.50)*(amb+sunC*sh*max(sun.y,0.))+.065*skyH;
    iceC=mix(iceC*(.92+.16*scour),clearIce,open*(.46+.33*scour));
    vec4 veil=fog(P);
    o=vec4(tone(mix(iceC,veil.rgb,veil.a))+dither(gl_FragCoord.xy),1.);
    return;
  }
  vec3 v=normalize(P-eye);float L=length(P-eye);
  float t=air.x*.004,amp=.020*(1.-season.w);
  vec2 w=vec2(texture(tR,P.xz*vec2(2.1,5.)+vec2(t,t*.6)).r+texture(tR,P.xz*vec2(5.3,13.)-vec2(t*1.3,0.)).b-1.,texture(tR,P.xz*vec2(3.,7.)+vec2(.4,t)).b-.5)*amp;
  float gust=smoothstep(.42,.66,texture(tR,P.xz*vec2(.35,.9)+t*.4).r);
  vec3 n=normalize(vec3(w.x*(.5+gust),1.,w.y*(.6+1.6*gust)));
  vec3 r=reflect(v,n);r.y=abs(r.y)+.004;r=normalize(r);
  vec3 c=skyCol(r);
  // Echte Spiegelung: Strahl durch das Höhenfeld
  float s=.06,last=0.;bool hit=false;
  for(int i=0;i<54;i++){vec3 p=P+r*s;if(p.y>2.9||p.z>14.)break;
    float d=p.y-hgt(p.xz)-texture(tA,muv(p.xz)).b*.022;
    if(d<0.){hit=true;break;}last=s;s+=max(.03,d*.42)+s*.012;}
  if(hit){for(int i=0;i<4;i++){float m=.5*(s+last);vec3 p=P+r*m;if(p.y<hgt(p.xz)+.01)s=m;else last=m;}
    vec3 p=P+r*s;p.y=hgt(p.xz);vec3 N;float sn;vec3 g=ground(p,N,sn);g=lit(p,g,N,sn);vec4 f=fog(p);c=mix(g,f.rgb,f.a);}
  float F=.03+.97*pow(1.-max(dot(-v,n),0.),5.);F=clamp(F*.92,0.,.86);
  float dep=smoothstep(0.,-.09,b);
  vec3 body=mix(vec3(.17,.34,.27),mix(vec3(.010,.105,.115),vec3(.012,.060,.085),season.z*.5),dep);
  vec3 deep=body*(sunC*max(sun.y,0.)*sh*1.1+amb*.9);
  vec3 col=mix(deep,c,F);
  // Winter: gefroren, vom Wind stellenweise freigeblasen
  vec3 blue=mix(vec3(.16,.27,.34)*(sunC*max(sun.y,0.)*sh+amb),c,.42*F+.12);
  col=mix(col,mix(iceC,blue,open*.75),smoothstep(.55,.95,season.w));
  vec4 f=fog(P);col=mix(col,f.rgb,f.a);
  o=vec4(tone(col)+dither(gl_FragCoord.xy),1.);
}`
const TREE_VS=HEAD+COMMON+PROJ+`
layout(location=0)in vec4 inst;layout(location=1)in vec4 kind;   // x,y,z,Höhe · Variante,Ton,Schnee,Breite
out vec2 uv;out vec3 L0,L1,tint;out float frost,fa;out vec3 fc;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
  float h=inst.w*(.90+.20*kind.z),w=h*.55*(.68+.62*kind.w);
  float ph=inst.x*31.+inst.z*17.;
  float sway=(sin(air.x*.9+ph)+.5*sin(air.x*1.7+ph*1.3))*.0065*q.y*q.y*h;
  vec3 p=inst.xyz;vec2 rt=vec2(cam.y,-cam.x);
  p.xz+=rt*((q.x-.5)*w+sway);p.y+=q.y*h-.03*h;
  gl_Position=proj(p);
  float v=floor(kind.x*255.+.5),flip=step(.5,kind.y);
  float fx=mix(q.x,1.-q.x,flip);
  uv=vec2((v+mix(.01,.99,fx))/8.,1.-q.y*.996);
  vec2 m=muv(inst.xz);
  float sh=texture(tS,m).r,ao=texture(tA,m).r;
  float larch=step(5.5,v);
  tint=mix(vec3(.014,.028,.018),vec3(.030,.046,.022),kind.y);
  tint=mix(tint,mix(vec3(.030,.046,.018),vec3(.050,.084,.026),season.y),larch);
  tint=mix(tint,mix(vec3(.30,.120,.014),vec3(.42,.205,.026),kind.y),larch*season.z);
  tint=mix(tint,vec3(.062,.045,.033),larch*season.w*.9);
  L0=sunC*sh*1.15;L1=amb*(.30+.75*ao);
  float n=texture(tR,inst.xz*.52).r;
  frost=smoothstep(-.10,.24,snowLine(inst.xyz,.58,n))*(.15+.65*kind.w+.35*n)*(.60+.55*q.y);
  vec4 f=fog(inst.xyz+vec3(0.,h*.5,0.));fc=f.rgb;fa=f.a;
}`
const TREE_FS=HEAD+COMMON+`
uniform sampler2D tT;
in vec2 uv;in vec3 L0,L1,tint,fc;in float frost,fa;out vec4 o;
void main(){
  vec4 t=texture(tT,uv,-.6);
  float a=smoothstep(.22,.62,t.a);if(a<.06)discard;
  vec2 n=t.gb*2.-1.;vec2 r=vec2(cam.y,-cam.x);
  float s=dot(sun.xz,r),b=-dot(sun.xz,vec2(cam.x,cam.y));
  float nl=n.x*s*.95+n.y*sun.y*.8+b*.45+.18;
  float d=max(nl,0.)*(.35+.9*t.r)+.10*max(-b,0.)*t.r;
  vec3 c=tint*(.65+.75*t.r);
  c*=mix(vec3(1.),vec3(.78,1.24,1.19),season.w);
  float w=frost*smoothstep(.20,.93,n.y+.52*t.r-.19);
  w*=1.-.27*season.w*(1.-air.w);
  c=mix(c,mix(vec3(.48,.65,.79),vec3(.99,.97,.94),smoothstep(.05,.70,nl)),clamp(w,0.,.96));
  vec3 L=L0*d+L1*(.18+1.0*t.r)*(.7+.3*n.y);
  vec3 needles=c*L*mix(vec3(1.),vec3(.61,.95,1.12),season.w*(1.-air.w)*(1.-w));
  c=mix(needles,fc,fa*(1.-.27*season.w));
  o=vec4(tone(c)+dither(gl_FragCoord.xy),a);
}`
const SKY_FS=HEAD+COMMON+`
uniform mat3 gal;            // Horizont -> galaktisch
uniform vec4 met;            // Sternschnuppe: Start x,y, Winkel, Fortschritt
in vec2 q;out vec4 o;
const float E0=.16755161,C0=.55850536;
void main(){
  vec2 s=vec2(q.x*2.-1.,(q.y*2.-1.)-cam.w)/vec2(cam.z,cam.z*view.x/view.y);
  vec3 d=normalize(vec3(s.x*cam.y+cam.x,s.y,-s.x*cam.x+cam.y));
  vec3 c=skyCol(d);float y=max(d.y,0.);
  float dark=air.w*(1.-.86*moonP.w);
  if(dark>.03){
    // Milchstraße im echten galaktischen Koordinatensystem
    vec2 a=vec2(atan(d.x,d.z),asin(clamp(d.y,-1.,1.))-E0)/DOME;float rr=dot(a,a)*.25;
    float z=(1.-rr)/(1.+rr),k=(1.+z)*.5;vec2 b=a*k;
    vec3 g=gal*vec3(b.x,b.y*cos(C0)+z*sin(C0),-b.y*sin(C0)+z*cos(C0));
    float lat=asin(clamp(g.z,-1.,1.)),lon=atan(g.y,g.x);
    float core=exp(-lon*lon*1.1);
    float n=texture(tR,vec2(lon,lat)*.33+.11).r*.55+texture(tR,vec2(lon,lat)*1.2+.4).b*.30+texture(tR,vec2(lon,lat)*3.7+.2).b*.15;
    float band=exp(-lat*lat/(.022+.030*core))*(.50+.85*core)*smoothstep(.22,.72,n);
    float rift=smoothstep(.46,.66,(texture(tR,vec2(lon*.55+.2,lat*.95+.37)).r*.65+texture(tR,vec2(lon*2.1,lat*2.9)).b*.35)+.10*core)*exp(-pow((lat-.02)/.075,2.))*smoothstep(-.6,.2,cos(lon));
    c+=dark*mix(vec3(.020,.024,.034),vec3(.040,.034,.029),core)*band*(1.-.80*rift)*smoothstep(.02,.20,y);
  }
  if(met.w>=0.){
    vec2 r=vec2(cos(met.z),-abs(sin(met.z))),v=s-met.xy;float L=.115,l=dot(v,r),head=met.w*L*1.5;
    float across=abs(dot(v,vec2(-r.y,r.x))),tail=smoothstep(head-L*.62,head,l)*step(l,head);
    c+=vec3(.80,.90,1.)*air.w*tail*tail*exp(-across*across*2.6e6)*sin(3.14159*met.w)*1.1;
  }
  // Mond: echte Karte, Kraterrelief im Streiflicht, aschgraues Licht der Erde
  float moonA=0.;
  vec3 mr=normalize(cross(vec3(0.,1.,0.),moonD)),mu=cross(moonD,mr);
  const float MR=.0092;
  vec2 m=vec2(dot(d,mr),dot(d,mu))/MR;float ml=length(m),px=2./(view.x*cam.z*MR);
  if(moonP.z>0.&&dot(d,moonD)>0.){
    if(ml<1.+px){
      float ca=cos(moonP.x),sa=sin(moonP.x);
      vec2 w=vec2(m.x*ca-m.y*sa,m.x*sa+m.y*ca);
      vec3 t=texture(tM,vec2(.5+w.x*.4902,.5-w.y*.4902),-.7).rgb;
      vec2 rl=(t.gb*2.-1.)*1.25;rl=vec2(rl.x*ca+rl.y*sa,-rl.x*sa+rl.y*ca);
      float z=sqrt(max(0.,1.-dot(m,m)));
      vec3 n=normalize(vec3(m+rl,z+.02));
      float m0=max(dot(n,moonL),0.)*smoothstep(-.10,.10,dot(vec3(m,z),moonL));
      float I=2.*m0/(m0+max(z,.10)+.02);
      float alb=t.r*t.r*1.22;
      vec3 warm=mix(vec3(1.,.70,.42),vec3(1.,.975,.93),smoothstep(.03,.12,moonD.y));
      moonA=(1.-smoothstep(1.-px,1.+px*.4,ml))*moonP.z;
      vec3 disc=warm*alb*I*mix(.34,.60,air.w)+vec3(.55,.70,1.)*alb*.010*(1.-moonP.y)*air.w;
      c=mix(c,c*mix(1.,.55,air.w)+disc,moonA);
    }
    float h=max(ml-1.,0.);
    c+=vec3(.62,.74,.95)*moonP.z*pow(moonP.y,1.4)*air.w*(.046*exp(-h*1.1)+.0095*exp(-h*.24))*(1.-moonA);
  }
  vec4 w=clouds(d);
  float bk=max(dot(d,sun),0.),mg=air.w*moonP.z*moonP.y*(.10*exp(-ml*.10)+.16*exp(-ml*.42));
  vec3 ml2=vec3(.55,.66,.86)*mg;
  // Streulicht der Luft färbt auch die Wolken
  vec3 cc=sunC*(.30*w.w+.25*pow(bk,8.))+amb*.62+glow*vec3(.30,.11,.06)*w.w+ml2;
  vec3 hi=sunC*(.21+.3*pow(bk,10.))+amb*.60+glow*vec3(.40,.15,.10)+ml2;
  c=mix(c,hi,w.x);c=mix(c,mix(cc,fogC,.30),w.y*.86);
  o=vec4(tone(c)+dither(gl_FragCoord.xy),1.);
}`
// Katalogsterne: Punkt je Stern, vom Gelände verdeckt, von Wolken und Mondlicht gedämpft
const STAR_VS=HEAD+COMMON+`
layout(location=0)in vec4 star;layout(location=1)in float bv;   // Richtung äquatorial, Größe · Farbindex
uniform mat3 eq;out vec4 col;out float core;
const float E0=.16755161,C0=.55850536;
void main(){
  gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;col=vec4(0.);core=0.;
  vec3 l=eq*star.xyz;if(l.y<.0||l.z<-.45)return;
  float yy=l.y*cos(C0)-l.z*sin(C0),zz=l.y*sin(C0)+l.z*cos(C0),k=2./(1.+zz)*DOME;
  float a=l.x*k,e=E0+yy*k;
  vec3 d=vec3(cos(e)*sin(a),sin(e),cos(e)*cos(a));
  float x=d.x*cam.y-d.z*cam.x,z=d.x*cam.x+d.z*cam.y;if(z<.1)return;
  float mag=star.w+.28*(1./(l.y+.06)-1.);
  float sep=1.-dot(d,moonD);
  float limit=7.6-9.*(1.-air.w)-moonP.w*(2.3+3.2*exp(-sep*55.));
  float b=clamp(1.75*pow(.715,mag),0.,1.6)*smoothstep(-.2,2.0,limit-mag);
  if(b<.012)return;
  vec4 w=clouds(d);b*=(1.-w.y)*(1.-min(1.,w.x*2.1));
  // Jeder Stern funkelt eigenständig, tief stehende stärker
  float id=fract(sin(dot(star.xyz,vec3(127.1,311.7,74.7)))*43758.5);
  float tw=sin(air.x*(1.7+4.1*id)+id*90.)*sin(air.x*(.9+2.3*fract(id*7.))+id*37.);
  b*=1.+tw*(.05+.20*pow(1.-l.y,3.));
  vec3 c=mix(vec3(.66,.78,1.),vec3(1.,.98,.95),smoothstep(-.2,.45,bv));
  c=mix(c,vec3(1.,.80,.56),smoothstep(.5,1.6,bv)*.85);
  float px=view.x/390.;
  gl_PointSize=max(2.4,px*(1.35+3.3*b*b));core=mix(5.5,13.,clamp(b,0.,1.));
  gl_Position=vec4(x*cam.z,d.y*cam.z*view.x/view.y+cam.w*z,z*.9999,z);
  col=vec4(c,min(b,1.));
}`
const STAR_FS=HEAD+`in vec4 col;in float core;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);float a=(exp(-r*core)+.10*exp(-r*2.6))*smoothstep(1.,.55,r);o=vec4(mix(col.rgb,vec3(1.),.35*a)*col.a*a,1.);}`
// Wolkenbänke: stehende Schleier zwischen den Graten, weich gegen das Gelände
const MIST_VS=HEAD+COMMON+PROJ+`
layout(location=0)in vec4 a;layout(location=1)in vec4 b;out vec3 P;out vec2 u;flat out vec4 k;   // x,y,z,Breite · Höhe,Dichte,Saat,Tempo
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);u=q;k=b;
  P=vec3(a.x+(q.x-.5)*a.w,a.y+(q.y-.5)*b.x,a.z+(q.x-.5)*.25*a.w*b.z*.3);gl_Position=proj(P);}`
const MIST_FS=HEAD+COMMON+`
in vec3 P;in vec2 u;flat in vec4 k;out vec4 o;
void main(){
  float t=air.x*.0021*k.w;
  vec2 p=vec2(P.x*.23-t,P.y*.52)+k.z*.37;
  float w=texture(tR,p*.6+vec2(0.,t*.4)).b-.5;
  float n=texture(tR,p+w*.16).r*.68+texture(tR,p*2.7+w*.3+vec2(-t*1.4,t*.7)).b*.30+texture(tR,p*7.1-vec2(t*2.,0.)).b*.10;
  vec2 e=smoothstep(vec2(0.),vec2(.28,.42),u)*smoothstep(vec2(0.),vec2(.28,.55),1.-u);
  float d=smoothstep(.50,.86,n+.20*e.x*e.y-.05)*e.x*e.y;
  if(k.z>2.39 && k.z<2.41){
    // Windfahne am Gipfel, hinter dem Fels durch den Tiefentest verdeckt
    float ridge=.37+.30*u.x+.09*(w+n-.50);
    float plume=1.-smoothstep(.03,.08+.34*u.x,abs(u.y-ridge));
    float gust=.62+.28*sin(air.x*.72)+.10*sin(air.x*1.9);
    float dust=texture(tR,vec2(u.x*.42-air.x*.059,u.y*.53+w*.08)).b;
    o=vec4(tone(amb*.83+sunC*.44),plume*e.x*gust*smoothstep(.25,.78,dust)*(.19+.34*season.w));
    return;
  }
  d*=.83+.24*season.w+.19*sin(air.x*.21+k.z);
  if(d*k.y<.004)discard;
  // Weites Mittel des Geländes: der Schleier folgt dem Hang, nicht jeder Rippe
  float g=0.,n1=0.;for(int i=-4;i<5;i++){float x=float(i);g+=hgt(P.xz+vec2(x*.105,x*.02));if(abs(x)<2.5)n1+=hgt(P.xz+vec2(x*.022,0.));}
  d*=smoothstep(-.12,.42,P.y-g/9.)*smoothstep(-.02,.34,P.y-n1/5.);
  float a=d*k.y;if(a<.004)discard;
  float top=texture(tR,p+vec2(sun.x*.03,.045)).r;
  float li=clamp(.60+(n-top)*1.7+.35*(u.y-.5),.1,1.15);
  float s=max(dot(normalize(P-eye),sun),0.);
  // Bodenschatten gilt nur bodennah und gemittelt, sonst zeichnet er senkrechte Streifen
  float sd=0.;for(int i=-3;i<4;i++)sd+=texture(tS,muv(P.xz+vec2(float(i)*.12,0.))).r;
  float sh=mix(.30,1.,mix(sd/7.,1.,smoothstep(.05,.45,P.y-g/9.)));
  vec3 c=sunC*(.34*li*sh+.35*pow(s,8.))+amb*.72;
  vec4 f=fog(P);c=mix(c,f.rgb,f.a*.7);
  o=vec4(tone(c),a);
}`
const FLAKE_VS=HEAD+COMMON+`
out float al;
void main(){
  float i=float(gl_VertexID);vec3 r=fract(sin(vec3(i*12.9898,i*78.233,i*37.719))*43758.5453);
  float z=mix(.35,1.,r.z),t=air.x;
  float y=fract(r.y-t*.030*z);float x=fract(r.x+.018*sin(t*.35+i)+t*.007*z);
  gl_Position=vec4(x*2.-1.,y*2.-1.,0.,1.);gl_PointSize=max(1.5,view.x*.0065*z*z);
  al=(.16+.42*z*z)*smoothstep(0.,.1,y)*smoothstep(1.,.86,y);
}`
const FLAKE_FS=HEAD+COMMON+`uniform float amount;in float al;out vec4 o;void main(){float d=length(gl_PointCoord-.5);o=vec4(tone(amb*1.1+sunC*.4),al*amount*smoothstep(.5,.1,d));}`
// Vorbereitet: goldene Route zum Gipfel
const ROUTE_VS=HEAD+COMMON+PROJ+`
layout(location=0)in vec4 a;out float d;out vec2 e;uniform float px;
void main(){vec4 p=proj(a.xyz+vec3(0.,.018,0.));float s=float(gl_VertexID&1)*2.-1.;p.x+=s*px*2./view.x*p.w;p.z-=.02;d=a.w;e=vec2(s,0.);gl_Position=p;}`
const ROUTE_FS=HEAD+`in float d;in vec2 e;out vec4 o;uniform float done,alpha;void main(){float k=1.-smoothstep(.35,1.,abs(e.x));float on=1.-smoothstep(done,done+.004,d);o=vec4(mix(vec3(1.),vec3(1.,.83,.52),on),k*alpha*mix(.28,.95,on));}`

/* ------------------------------------------------------------- Himmelslicht -- */
// Sonnenhöhe in Grad -> Zenit, Horizont, Umgebungslicht, Dunstfarbe, Sonnenstärke, Glühen, Belichtung (linear)
const SKY=[
 [-18,[.0035,.0068,.0175],[.010,.019,.042],[.020,.031,.062],[.010,.018,.037],0,0,1.65],
 [-9 ,[.0075,.017,.049],[.035,.047,.098],[.037,.052,.105],[.030,.043,.086],0,.22,1.60],
 [-4 ,[.020,.044,.118],[.135,.115,.175],[.078,.092,.172],[.085,.090,.155],0,.80,1.35],
 [0  ,[.040,.088,.215],[.31,.225,.235],[.125,.150,.265],[.170,.165,.235],2.9,1,1.10],
 [6  ,[.040,.110,.300],[.37,.34,.35],[.150,.200,.335],[.215,.245,.330],3.5,.42,.92],
 [16 ,[.034,.115,.335],[.27,.40,.55],[.165,.240,.400],[.235,.315,.430],3.6,.06,.88],
 [40 ,[.036,.112,.330],[.27,.43,.62],[.180,.270,.440],[.245,.355,.500],3.9,0,.70],
 [66 ,[.034,.106,.325],[.27,.43,.63],[.185,.275,.445],[.245,.360,.510],3.9,0,.66]]
function light(e){
  let i=0;while(i<SKY.length-2&&SKY[i+1][0]<e)i++
  const a=SKY[i],b=SKY[i+1],t=smooth(0,1,(e-a[0])/(b[0]-a[0])),v=k=>a[k].map((x,j)=>mix(x,b[k][j],t)),s=k=>mix(a[k],b[k],t)
  const m=1/(Math.sin(Math.max(e,-.5)*Math.PI/180)+.15*Math.pow(Math.max(e,-.5)+3.885,-1.253))
  const T=[.030,.098,.215].map(x=>Math.exp(-x*Math.min(m,14)*1.02))
  return {zenith:v(1),horizon:v(2),amb:v(3),fog:v(4),sun:T.map(x=>x*s(5)*smooth(-3.2,1.2,e)),glow:s(6),expo:s(7)}
}

// Äquatorial (J2000) -> galaktisch
const GAL=[[-.0548756,-.8734371,-.4838350],[.4941094,-.4448296,.7469822],[-.8676661,-.1980764,.4559838]]
const CLEAR={power:0,lit:0,up:0,tilt:0,dir:[0,-1,0],light:[0,0,1],beam:[-.62,.5,-.6]}

/* ------------------------------------------------------------------- Daten -- */
async function load(base){
  if(typeof DecompressionStream==='undefined')throw new Error('DecompressionStream fehlt')
  const get=async u=>{const r=await fetch(base+u);if(!r.ok)throw new Error(u+' '+r.status);return r}
  const [bin,img,route,sky,moon]=await Promise.all([
    get('terrain.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()),
    get('trees.webp').then(r=>r.blob()).then(b=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'})),
    get('route.json').then(r=>r.json()),
    fetch('./assets/summit/stars.bin').then(r=>{if(!r.ok)throw new Error('stars.bin');return r.arrayBuffer()}),
    fetch('./assets/summit/moon.webp').then(r=>r.blob()).then(b=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'}))])
  const head=new Int32Array(bin,0,8);if(head[0]!==W||head[1]!==H)throw new Error('terrain.bin: Format')
  const raw=new Uint8Array(bin,32),n=W*H,q=head[2],h=new Float32Array(n)
  const row=new Int32Array(W),prev=new Int32Array(W)
  for(let y=0,i=0;y<H;y++){
    for(let x=0;x<W;x++,i++){const e=raw[i]<<8|raw[n+i],d=(e>>>1)^-(e&1)
      row[x]=d+(x&&y?row[x-1]+prev[x]-prev[x-1]:x?row[x-1]:y?prev[x]:0);h[i]=row[x]/q-.25}
    prev.set(row)}
  await pause()
  let at=2*n
  function plane(div,scale){const w=W/div,l=H/div,o=new Uint8Array(w*l),v=new Int16Array(w),p=new Int16Array(w)
    for(let y=0,i=0;y<l;y++){for(let x=0;x<w;x++,i++){const e=raw[at+i],d=(e>>>1)^-(e&1)
      v[x]=(d+(x&&y?v[x-1]+p[x]-p[x-1]:x?v[x-1]:y?p[x]:0))&255;o[i]=Math.min(255,v[x]*scale)}p.set(v)}
    at+=w*l;return o}
  const snow=plane(2,3),flow=plane(2,4),wood=plane(4,4),ice=plane(4,4)
  // Halbe Auflösung genügt für die weichen Masken
  const w=W/2,l=H/2,mask=new Uint8Array(w*l*4)
  for(let y=0,i=0;y<l;y++)for(let x=0;x<w;x++,i++){const k=(y>>1)*(w/2)+(x>>1);mask[4*i]=snow[i];mask[4*i+1]=flow[i];mask[4*i+2]=wood[k];mask[4*i+3]=ice[k]}
  return {h,mask,wood,img,route,sky,moon}
}
function sampler(h){return (x,z)=>{const a=clamp((x-X0)/DX-.5,0,W-1.001),b=clamp(z/DX-.5,0,H-1.001),i=a|0,j=b|0,u=a-i,v=b-j,k=j*W+i
  return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+W]*(1-u)+h[k+W+1]*u)*v}}

/* ---------------------------------------------------------------- Aufbau -- */
async function create(canvas,opt){
  const o=Object.assign({base:'./assets/summit/',detail:1,trees:1,seed:20261225},opt)
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'default',preserveDrawingBuffer:!!o.capture})
  if(!gl)throw new Error('WebGL 2 fehlt')
  const par=gl.getExtension('KHR_parallel_shader_compile')
  const data=await load(o.base);await pause()
  const at=sampler(data.h)

  function start(vs,fs){const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);p['s'+t]=h}
    gl.linkProgram(p);return p}
  const src={noise:[QUAD_VS,NOISE_FS],rock:[QUAD_VS,ROCK_FS],normal:[QUAD_VS,NORMAL_FS],aux:[QUAD_VS,AUX_FS],shadow:[QUAD_VS,SHADOW_FS],terrain:[TERRAIN_VS,TERRAIN_FS],
    water:[WATER_VS,WATER_FS],tree:[TREE_VS,TREE_FS],sky:[QUAD_VS,SKY_FS],star:[STAR_VS,STAR_FS],mist:[MIST_VS,MIST_FS],flake:[FLAKE_VS,FLAKE_FS],route:[ROUTE_VS,ROUTE_FS]}
  const P={};for(const k in src)P[k]=start(...src[k])
  // Übersetzung im Treiber-Thread abwarten statt den Hauptthread zu blockieren
  if(par)for(const k in P)while(!gl.isContextLost()&&!gl.getProgramParameter(P[k],par.COMPLETION_STATUS_KHR))await new Promise(r=>setTimeout(r,12))
  const U={}
  for(const k in P){if(!gl.getProgramParameter(P[k],gl.LINK_STATUS))throw new Error('Shader '+k+': '+(gl.getShaderInfoLog(P[k]['s'+gl.VERTEX_SHADER])||'')+(gl.getShaderInfoLog(P[k]['s'+gl.FRAGMENT_SHADER])||'')+gl.getProgramInfoLog(P[k]))
    U[k]={};const n=gl.getProgramParameter(P[k],gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(P[k],i);U[k][a.name]=gl.getUniformLocation(P[k],a.name)}}
  await pause()

  const aniso=gl.getExtension('EXT_texture_filter_anisotropic')
  function tex(w,h,int,fmt,type,px,filter,wrap,mip){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
    if(mip&&!px)gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(w,h)))+1,int,w,h)
    else gl.texImage2D(gl.TEXTURE_2D,0,int,w,h,0,fmt,type,px||null)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);return t}
  const E=gl.CLAMP_TO_EDGE,R=gl.REPEAT,fbo=gl.createFramebuffer(),empty=gl.createVertexArray()
  const UNIT={tH:0,tN:1,tA:2,tS:3,tR:4,tT:5,tF:6,tP:7,tG:9,tK:10,tM:11}
  function bind(name,t){gl.activeTexture(gl.TEXTURE0+UNIT[name]);gl.bindTexture(gl.TEXTURE_2D,t)}
  function use(k){gl.useProgram(P[k]);for(const n in UNIT)if(U[k][n]!==undefined)gl.uniform1i(U[k][n],UNIT[n]);return U[k]}
  function pass(k,t,w,h,mip,set){gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Renderziel '+k)
    gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);const u=use(k);set&&set(u);gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(mip){gl.activeTexture(gl.TEXTURE0+8);gl.bindTexture(gl.TEXTURE_2D,t);gl.generateMipmap(gl.TEXTURE_2D)}}
  // Dreieck statt Viereck: q läuft im sichtbaren Bereich 0..1
  gl.activeTexture(gl.TEXTURE0+8)
  const tNoise=tex(1024,1024,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR,R,true)
  if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4)
  pass('noise',tNoise,1024,1024,true);bind('tR',tNoise)
  gl.activeTexture(gl.TEXTURE0+8)
  const tRock=tex(1024,1024,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR,R,true)
  if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4)
  pass('rock',tRock,1024,1024,true);bind('tG',tRock)
  gl.activeTexture(gl.TEXTURE0+8)
  const tFull=tex(W,H,gl.R32F,gl.RED,gl.FLOAT,data.h,gl.NEAREST,E),tHalf=tex(W,H,gl.R16F,gl.RED,gl.FLOAT,data.h,gl.LINEAR,E)
  bind('tF',tFull);bind('tH',tHalf)
  gl.activeTexture(gl.TEXTURE0+8);bind('tP',tex(W/2,H/2,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,data.mask,gl.LINEAR,E))
  await pause()
  const D=o.detail>=1?2:o.detail>=.6?1.5:1
  gl.activeTexture(gl.TEXTURE0+8)
  const tNorm=tex(W*D,H*D,gl.RGB10_A2,gl.RGBA,gl.UNSIGNED_INT_2_10_10_10_REV,null,gl.LINEAR,E,true)
  if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,4)
  pass('normal',tNorm,W*D,H*D,true,u=>gl.uniform2f(u.res,W*D,H*D));bind('tN',tNorm);await pause()
  gl.activeTexture(gl.TEXTURE0+8)
  const tAux=tex(W,H,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR,E,true)
  pass('aux',tAux,W,H,true);bind('tA',tAux);gl.deleteTexture(tFull);await pause()
  gl.activeTexture(gl.TEXTURE0+8)
  const tShadow=tex(W,H,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR,E);bind('tS',tShadow)
  gl.activeTexture(gl.TEXTURE0+8);const tTree=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tTree)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,data.img);gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,E);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,E)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,6);bind('tT',tTree);data.img.close&&data.img.close();await pause()

  // Mondkarte und Himmelstabelle
  function image(img){gl.activeTexture(gl.TEXTURE0+8);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,E);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,E);img.close&&img.close();return t}
  bind('tM',image(data.moon))
  gl.activeTexture(gl.TEXTURE0+8);const tSky=tex(48,40,gl.RGBA16F,gl.RGBA,gl.FLOAT,null,gl.LINEAR,E);bind('tK',tSky)

  /* Netz: Keil, dessen Zeilen dort dicht liegen, wo die Kamera sie sieht */
  const cols=Math.round(470*Math.sqrt(clamp(o.detail,.35,1.2))),zs=[]
  for(let z=.12;z<14.3;){zs.push(z);z+=clamp(z<6.4?z*.0075:z<10.4?.0175:.036,.009,.05)/Math.sqrt(clamp(o.detail,.35,1.2))}
  const rows=zs.length,vert=new Float32Array(rows*cols*3)
  for(let j=0,k=0;j<rows;j++){const z=zs[j],r=half(z);for(let i=0;i<cols;i++){const x=(i/(cols-1)*2-1)*r;vert[k++]=x;vert[k++]=at(x,z);vert[k++]=z}
    if(j%140===139)await pause()}
  const index=new Uint32Array((rows-1)*(cols-1)*6);let f=0
  for(let c=0;c<cols-1;c+=30)for(let j=0;j<rows-1;j++)for(let i=c;i<Math.min(cols-1,c+30);i++){const a=j*cols+i,b=a+cols
    // Diagonale entlang des flacheren Gefälles hält Grate scharf
    const d=Math.abs(vert[a*3+1]-vert[b*3+4])<Math.abs(vert[a*3+4]-vert[b*3+1])
    if(d){index[f++]=a;index[f++]=b+1;index[f++]=a+1;index[f++]=a;index[f++]=b;index[f++]=b+1}
    else{index[f++]=a;index[f++]=b;index[f++]=a+1;index[f++]=a+1;index[f++]=b;index[f++]=b+1}}
  const buffer=(target,d)=>{const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,d,gl.STATIC_DRAW);return b}
  const vTerrain=gl.createVertexArray();gl.bindVertexArray(vTerrain);buffer(gl.ARRAY_BUFFER,vert);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);buffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bindVertexArray(null)
  await pause()

  /* Wald: Verteilung folgt Waldmaske und Zufall, nie einem Raster */
  let seed=o.seed>>>0;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
  const trees=[],step=z=>(z<1.3?.0230:z<4?.0200:.0235)/Math.sqrt(Math.max(.2,o.trees))
  for(let z=.40;z<9.2;){const s=step(z),r=half(z)-.05
    for(let x=-r;x<r;x+=s){const px=x+(rnd()-.5)*s*1.9,pz=z+(rnd()-.5)*s*1.9,w=data.wood[clamp(pz/.05|0,0,287)*240+clamp((px+6)/.05|0,0,239)]/255
      const y=at(px,pz);if(y<.012||rnd()>w*.94+.012*(y<1.05))continue
      const edge=1-w,young=rnd()<.16+.3*edge,h=(young?.010+.012*rnd():.021+.020*Math.pow(rnd(),1.5))*(1-.42*smooth(.55,1.1,y))
      const g=Math.sin(px*3.1+1.3*Math.sin(pz*2.3))+Math.sin(pz*4.3+px*1.7),larch=rnd()<.16+.30*smooth(.3,1.4,g)+.25*edge*smooth(.3,.8,y)+.22*smooth(.10,.45,y)*(pz>5?1:0)
      trees.push([px,y,pz,h,larch?6+(rnd()*2|0):rnd()*6|0,rnd()*255|0,rnd()*255|0,rnd()*255|0])}
    z+=s*.8}
  trees.sort((a,b)=>a[2]-b[2])
  const inst=new ArrayBuffer(trees.length*20),fI=new Float32Array(inst),uI=new Uint8Array(inst)
  trees.forEach((t,i)=>{fI.set(t.slice(0,4),i*5);uI.set(t.slice(4),i*20+16)})
  const vTree=gl.createVertexArray();gl.bindVertexArray(vTree);buffer(gl.ARRAY_BUFFER,uI)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);gl.vertexAttribDivisor(0,1)
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,true,20,16);gl.vertexAttribDivisor(1,1);gl.bindVertexArray(null)

  /* Sterne: Katalog bis 6. Größe, darunter eine zufällige Hintergrundpopulation, zur Milchstraße hin dichter */
  const cat=new DataView(data.sky),nCat=cat.byteLength/6,nBack=4200,stars=new Float32Array((nCat+nBack)*5)
  for(let i=0;i<nCat;i++){const a=cat.getUint16(i*6,true)/65535*2*Math.PI,e=cat.getInt16(i*6+2,true)/32767*Math.PI/2,c=Math.cos(e);stars.set([c*Math.cos(a),c*Math.sin(a),Math.sin(e),cat.getUint8(i*6+4)/28-2,cat.getUint8(i*6+5)/100-.4],i*5)}
  for(let i=nCat;i<nCat+nBack;){const z=rnd()*2-1,a=rnd()*2*Math.PI,c=Math.sqrt(1-z*z),v=[c*Math.cos(a),c*Math.sin(a),z],b=GAL[2][0]*v[0]+GAL[2][1]*v[1]+GAL[2][2]*v[2]
    if(rnd()>.30+.70*Math.exp(-b*b/.05))continue;stars.set([...v,6+1.5*Math.pow(rnd(),.6),.1+1.1*rnd()],i*5);i++}
  const vStar=gl.createVertexArray();gl.bindVertexArray(vStar);buffer(gl.ARRAY_BUFFER,stars)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);gl.bindVertexArray(null)

  //                x    y    z    Breite Höhe Dichte Saat Tempo
  const banks=new Float32Array([ -1.6,1.30,9.0,3.6,.62,.62,1.7,1.0, 1.9,1.05,8.6,3.4,.52,.60,2.9,1.2, .1,.52,7.15,5.2,.46,.50,3.3,.9, -.9,.22,6.3,4.6,.26,.42,5.1,.8, ...data.route[data.route.length-1].map((v,i)=>v+[.31,.048,-.085][i]),.89,.24,.68,2.4,1.5 ])
  const vMist=gl.createVertexArray();gl.bindVertexArray(vMist);buffer(gl.ARRAY_BUFFER,banks)
  for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);gl.vertexAttribDivisor(i,1)}
  gl.bindVertexArray(null)

  /* Route: Punkte mit Bogenlänge 0..1 */
  let len=0;const path=data.route.map((p,i,a)=>{if(i)len+=Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1],p[2]-a[i-1][2]);return [...p,len]}).map(p=>(p[3]/=len,p))
  const strip=new Float32Array(path.length*8);path.forEach((p,i)=>{strip.set(p,i*8);strip.set(p,i*8+4)})
  const vRoute=gl.createVertexArray();gl.bindVertexArray(vRoute);buffer(gl.ARRAY_BUFFER,strip);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);gl.bindVertexArray(null)
  function along(t){t=clamp(t,0,1);let i=1;while(i<path.length-1&&path[i][3]<t)i++;const a=path[i-1],b=path[i],u=(t-a[3])/((b[3]-a[3])||1);return [0,1,2].map(k=>mix(a[k],b[k],u))}

  let shadowKey='',skyKey='',air=null,last=null,share=1
  const summit=path[path.length-1].slice(0,3)
  function camera(c){const w=canvas.width,h=canvas.height;return {e:c.eye,s:Math.sin(c.yaw),c:Math.cos(c.yaw),f:c.lens,hz:c.horizon,w,h}}
  function project(p,c){c=camera(c||last);const x=p[0]-c.e[0],y=p[1]-c.e[1],z=p[2]-c.e[2],u=x*c.c-z*c.s,d=x*c.s+z*c.c
    return {x:.5+.5*u*c.f/d,y:.5-.5*(y*c.f*c.w/c.h/d+c.hz),depth:d,visible:d>0}}

  function render(s){
    const L=light(s.elevation),night=smooth(-3,-11,s.elevation),m=s.moon||CLEAR,M=m.power
    const e=Math.max(s.elevation,1.6)*Math.PI/180,a=s.azimuth*Math.PI/180
    let dir=[Math.cos(e)*Math.sin(a),Math.sin(e),Math.cos(e)*Math.cos(a)],sun=L.sun,low=mix(3.4,-1,smooth(-3.4,3.2,s.elevation))
    if(s.elevation<-3.4){const f=smooth(-3.4,-8,s.elevation),b=M>.02?m.beam:CLEAR.beam,n=Math.hypot(...b),w=smooth(9,34,m.altitude||0)
      // Mondlicht fällt von der Seite ein, auf der der Mond im Bild steht; ohne Mond bleibt Sternenlicht
      dir=b.map(x=>x/n);sun=[0,1,2].map(i=>f*(mix([.165,.140,.125][i],[.132,.168,.232][i],w)*M+[.020,.029,.046][i]*(1-M)));low=-1
      L.amb=L.amb.map(x=>x*mix(1,.86+.40*M,f));L.fog=L.fog.map(x=>x*mix(1,.74+.42*M,f))}
    const sk=(Math.round(s.elevation*4)/4)+'|'+Math.round(s.azimuth)
    if(sk!==skyKey&&(s.elevation>-13||!air)){skyKey=sk
      const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2]
      air=window.ORVIA.summitSky.atmosphere(s.elevation,s.azimuth,.50*lum(L.zenith)+.42*lum(L.horizon))
      gl.activeTexture(gl.TEXTURE0+UNIT.tK);gl.bindTexture(gl.TEXTURE_2D,tSky);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,48,40,0,gl.RGBA,gl.FLOAT,air.lut)}
    // Dunst nimmt die Farbe des gerechneten Horizonts an
    L.fog=L.fog.map((x,i)=>mix(x,air.low[i]*.62,.55*(1-night)*smooth(15,4,s.elevation)))
    const key=dir.map(x=>x.toFixed(3)).join()+low.toFixed(2)
    if(key!==shadowKey){pass('shadow',tShadow,W,H,false,u=>{gl.uniform3fv(u.dir,dir);gl.uniform1f(u.low,low)});shadowKey=key;bind('tS',tShadow)}
    const w=canvas.width,h=canvas.height;gl.viewport(0,0,w,h);last=s.camera
    const c=camera(s.camera),haze=s.haze
    function set(k){const u=use(k)
      gl.uniform3fv(u.eye,c.e);gl.uniform3fv(u.sun,dir);gl.uniform3fv(u.sunC,sun);gl.uniform3fv(u.skyT,L.zenith);gl.uniform3fv(u.skyH,L.horizon);gl.uniform3fv(u.amb,L.amb);gl.uniform3fv(u.fogC,L.fog)
      gl.uniform4f(u.cam,c.s,c.c,c.f,c.hz);gl.uniform4f(u.season,s.season.snowline,s.season.fresh,s.season.autumn,s.season.winter);gl.uniform4f(u.air,s.time,haze,s.mist,night)
      gl.uniform2f(u.view,w,h);gl.uniform1f(u.glow,L.glow);gl.uniform1f(u.expo,L.expo*(1-.20*s.season.winter*smooth(6,16,s.elevation)));gl.uniform1f(u.wet,s.season.melt)
      gl.uniform2f(u.cloud,s.clouds?s.clouds.high:.8,s.clouds?s.clouds.low:.8);gl.uniform3fv(u.moonD,m.dir);gl.uniform3fv(u.moonL,m.light);gl.uniform4f(u.moonP,m.tilt,m.lit,m.up,M);return u}
    gl.colorMask(true,true,true,true);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND)
    set('tree');gl.bindVertexArray(vTree);gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,Math.floor(trees.length*share));gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    set('terrain');gl.bindVertexArray(vTerrain);gl.drawElements(gl.TRIANGLES,index.length,gl.UNSIGNED_INT,0)
    set('water');gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    let u=set('sky');const Q=s.stars||[[1,0,0],[0,1,0],[0,0,1]],G=GAL.map(g=>Q.map(h=>g[0]*h[0]+g[1]*h[1]+g[2]*h[2]))
    gl.uniformMatrix3fv(u.gal,true,G.flat());gl.uniform4f(u.met,...(s.meteor||[0,0,0,-1]));gl.drawArrays(gl.TRIANGLES,0,3)
    gl.enable(gl.BLEND);gl.depthMask(false)
    if(night>.08&&s.stars){u=set('star');gl.uniformMatrix3fv(u.eq,true,Q.flat());gl.blendFunc(gl.ONE,gl.ONE);gl.bindVertexArray(vStar);gl.drawArrays(gl.POINTS,0,nCat+nBack)}
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
    if(s.route&&s.route.alpha>0){u=set('route');gl.uniform1f(u.px,w*.0042);gl.uniform1f(u.done,s.route.progress);gl.uniform1f(u.alpha,s.route.alpha);gl.bindVertexArray(vRoute);gl.drawArrays(gl.TRIANGLE_STRIP,0,path.length*2)}
    set('mist');gl.bindVertexArray(vMist);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,5)
    if(s.snowfall>.01){u=set('flake');gl.uniform1f(u.amount,s.snowfall);gl.bindVertexArray(empty);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.POINTS,0,90)}
    gl.depthMask(true);gl.bindVertexArray(null)
  }
  /* Fertigstellung statt Aufrufabstand: jedes Bild wird mit einem Pixel zurückgelesen. Das erzwingt,
     dass Treiber und Grafikchip wirklich fertig sind. Zusätzlich GPU-Uhr, wo der Browser sie freigibt. */
  async function benchmark(s,n=40){
    const clock=gl.getExtension('EXT_disjoint_timer_query_webgl2'),px=new Uint8Array(4),wall=[],submit=[],gpu=[]
    for(let i=0;i<n+4;i++){
      await new Promise(r=>requestAnimationFrame(r))
      const q=clock&&gl.createQuery();if(q)gl.beginQuery(clock.TIME_ELAPSED_EXT,q)
      const t=performance.now();render({...s,time:s.time+i*.016});const c=performance.now()
      if(q)gl.endQuery(clock.TIME_ELAPSED_EXT)
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const e=performance.now()
      if(i>3){submit.push(c-t);wall.push(e-t);if(q&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)&&!gl.getParameter(clock.GPU_DISJOINT_EXT))gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6)}
      if(q)gl.deleteQuery(q)}
    const at=(a,p)=>a.length?a.sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))]:null
    return {frame:at(wall,.5),slow:at(wall,.95),submit:at(submit,.5),gpu:at(gpu,.5),width:canvas.width,height:canvas.height,frames:wall.length}
  }
  return {render,benchmark,project,along,summit,path,ground:at,gl,stats:{vertices:vert.length/3,triangles:index.length/3,trees:trees.length},
    treeShare(v){share=clamp(v,.2,1)},finish(){gl.finish()},lost:()=>gl.isContextLost()}
}
window.ORVIA=window.ORVIA||{}
window.ORVIA.summitScene={create,light}
})()
