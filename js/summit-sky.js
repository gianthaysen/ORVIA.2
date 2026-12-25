/* ORVIA Summit · Astronomie, Jahreszeit und Atmosphäre. Reine Rechnung, kein DOM, kein Netz, kein Standort.
   Beobachter: 47° Nord auf dem Mittelmeridian der eingestellten Zeitzone (MEZ: 10° Ost). Blick nach Süden:
   Osten liegt links, Westen rechts. Die Himmelskuppel wird für das schmale Hochformat gestaucht dargestellt. */
;(() => {
'use strict'
const RAD=Math.PI/180,DAY=864e5,LAT=47*RAD
const clamp=(x,a,b)=>x<a?a:x>b?b:x, mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)}
const sin=d=>Math.sin(d*RAD),cos=d=>Math.cos(d*RAD),hash=n=>{const x=Math.sin(n*12.9898+4.1414)*43758.5453;return x-Math.floor(x)}
const yearDay=d=>(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(d.getFullYear(),0,1))/DAY

/* --------------------------------------------------------- Sonne und Mond */
function equatorial(lon,lat,T){const e=23.4393-.013*T;return [cos(lat)*cos(lon),cos(e)*cos(lat)*sin(lon)-sin(e)*sin(lat),sin(e)*cos(lat)*sin(lon)+cos(e)*sin(lat)]}
function sunVector(T){const M=357.5291+35999.0503*T,L=280.4665+36000.7698*T+1.9146*sin(M)+.02*sin(2*M);return equatorial(L,0,T)}
// Gekürzte Mondtheorie nach Meeus
function moonVector(T){
  const L=218.3165+481267.8813*T,D=297.8502+445267.1115*T,M=357.5291+35999.0503*T,A=134.9634+477198.8676*T,F=93.2721+483202.0175*T
  const lon=L+6.289*sin(A)+1.274*sin(2*D-A)+.658*sin(2*D)+.214*sin(2*A)-.185*sin(M)-.114*sin(2*F)+.059*sin(2*D-2*A)+.057*sin(2*D-M-A)+.053*sin(2*D+A)+.046*sin(2*D-M)-.041*sin(M-A)-.035*sin(D)-.03*sin(M+A)
  const lat=5.128*sin(F)+.281*sin(A+F)+.278*sin(A-F)+.173*sin(2*D-F)+.055*sin(2*D-A+F)+.046*sin(2*D-A-F)+.033*sin(2*D+F)
  return equatorial(lon,lat,T)
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],mul=(m,v)=>[dot(m[0],v),dot(m[1],v),dot(m[2],v)]
// Drehmatrix Himmelsäquator -> Horizont [rechts=West, oben, vorn=Süd]
function horizon(d,shift){
  const jan=-new Date(d.getFullYear(),0,1).getTimezoneOffset(),jul=-new Date(d.getFullYear(),6,1).getTimezoneOffset()
  const days=(d.getTime()+shift-Date.UTC(2000,0,1,12))/DAY,east=Math.min(jan,jul)/4-5
  const s=280.46062+360.98564737*days+east-shift/DAY*360%360,c=cos(s),n=sin(s),a=Math.cos(LAT),b=Math.sin(LAT)
  return {T:days/36525,M:[[n,-c,0],[a*c,a*n,b],[b*c,b*n,-a]]}
}
// Konforme (stereografische) Abbildung um 32° Höhe: Sternbilder behalten ihre Form
const K=.30,C0=32*RAD,E0=K*C0
function dome(v){const y=v[1]*Math.cos(C0)-v[2]*Math.sin(C0),z=v[1]*Math.sin(C0)+v[2]*Math.cos(C0),k=2/(1+Math.max(z,-.9));return [v[0]*k*K,E0+y*k*K]}
const aim=(a,e)=>[Math.cos(e)*Math.sin(a),Math.sin(e),Math.cos(e)*Math.cos(a)]

/* ------------------------------------------------------------- Jahreszeit */
//      Tag Schneegrenze Frische Herbst Winter Schmelze
const YEAR=[[-22,-.32,0,0,.96,0],[15,-.45,0,0,1,0],[68,-.05,.1,0,.62,.4],[108,.55,1,0,0,1],[150,.84,.65,0,0,.8],[200,1.02,.25,0,0,.5],
  [255,.98,0,.25,0,.35],[290,.76,0,1,0,.3],[322,.25,0,.4,.3,.1],[343,-.32,0,0,.96,0],[380,-.45,0,0,1,0]]
function season(n){
  let i=0;while(i<YEAR.length-2&&YEAR[i+1][0]<n)i++
  const a=YEAR[i],b=YEAR[i+1],t=smooth(0,1,(n-a[0])/(b[0]-a[0])),v=k=>mix(a[k],b[k],t)
  return {snowline:v(1),fresh:v(2),autumn:v(3),winter:v(4),melt:v(5)}
}

function world(d){
  const y0=d.getFullYear(),south=new Date(y0,0,1).getTimezoneOffset()<new Date(y0,6,1).getTimezoneOffset()
  const h=horizon(d,0),half=south?horizon(d,182*DAY):h
  const S=mul(half.M,sunVector(half.T)),elevation=Math.asin(S[1])/RAD
  // Tagesbogen -1 (Aufgang) .. 0 (Mittag) .. 1 (Untergang)
  const H=Math.atan2(S[0],S[2]*Math.sin(LAT)+S[1]*Math.cos(LAT)),dec=Math.asin(clamp(S[1]*Math.sin(LAT)-S[2]*Math.cos(LAT),-1,1))
  const t=H/Math.acos(clamp(-Math.tan(LAT)*Math.tan(dec),-1,1))
  // Die Sonne steht für das Relief immer seitlich hinter der Kamera: morgens links, abends rechts
  const azimuth=t<-.25?mix(180,246,Math.pow(clamp((-t-.25)/.75,0,1),.55)):mix(180,110,Math.pow(clamp((t+.25)/1.25,0,1),.5))
  const n=(yearDay(d)+(south?182.62:0))%365.25,y=season(n)
  const morning=Math.exp(-(((t+.95)/.45)**2)),evening=Math.exp(-(((t-1)/.35)**2)),day=Math.floor((d.getTime()-d.getTimezoneOffset()*6e4)/DAY)
  const roll=hash(day),snowfall=(roll<.34?.35+roll:0)*clamp((y.winter-.6)*2.5,0,1)

  const m=mul(h.M,moonVector(h.T));m[1]-=.0166*(1-m[1]*m[1]);const ml=Math.hypot(...m);for(let i=0;i<3;i++)m[i]/=ml
  const sun=mul(h.M,sunVector(h.T)),alt=Math.asin(m[1]),lit=(1-dot(m,sun))/2
  // Bildebene des Mondes: r nach Westen, u zum Zenit, dritte Achse zum Betrachter
  const q=Math.hypot(m[0],m[2])||1,r=[m[2]/q,0,-m[0]/q],u=[-m[1]*m[0]/q,q,-m[1]*m[2]/q]
  const pole=[0,Math.sin(LAT),-Math.cos(LAT)],tilt=Math.atan2(dot(pole,r),dot(pole,u))
  // Weiche Grenzen halten den Mond im Bild und unter der Begrüßung
  const az=Math.atan2(m[0],m[2]),mx=.212*Math.tanh(az*K/.212),top=.172;let my=alt*K;my=my>.11?.11+(top-.11)*Math.tanh((my-.11)/(top-.11)):my
  const power=Math.pow(lit,1.6)*smooth(-1.5,9,alt/RAD),side=104*Math.tanh(mx/.045)*RAD,low=clamp(alt/RAD,9,46)*RAD
  return {elevation,azimuth,t,season:y,snowfall,day,
    mist:.025+(.15+.12*y.autumn)*morning+(.045+.05*y.autumn)*evening,haze:.013,
    clouds:{high:.45+.85*hash(day+.37),low:snowfall?1:.30+.95*hash(day+.71)},
    moon:{dir:aim(mx,my),light:[dot(sun,r),dot(sun,u),-dot(sun,m)],tilt,lit,up:smooth(-3,1,alt/RAD),altitude:alt/RAD,power,beam:aim(side,low)},
    stars:h.M,
    period:elevation<-6?'nacht':elevation<9?(t<0?'morgen':'abend'):'tag'}
}
// Seltene Sternschnuppe: im Mittel eine auf rund vier Minuten Betrachtung
function meteor(time){const w=Math.floor(time/53),p=(time-w*53-hash(w+.2)*50)/.85
  return hash(w)<.22&&p>0&&p<1?[-.20+.36*hash(w+.4),.215+.07*hash(w+.6),(hash(w+.8)<.5?-1:1)*(.35+.5*hash(w+.9)),p]:[0,0,0,-1]}

/* ------------------------------------------------------------- Atmosphäre
   Rayleigh-, Mie- und Ozonstreuung durch eine Kugelatmosphäre, je Sonnenstand einmal in eine kleine
   HDR-Tabelle gerechnet. Mehrfachstreuung ist als isotroper Anteil genähert. */
const LW=48,LH=40,RE=6360,RT=6440,BR=[.0058,.0135,.0331],BO=[.00065,.00188,.000085],BM=.0040
const shell=(r,c)=>-r*c+Math.sqrt(Math.max(0,r*r*(c*c-1)+RT*RT))
const layer=h=>[Math.exp(-h/8),Math.exp(-h/1.2),Math.max(0,1-Math.abs(h-25)/15)]
function depth(r,c){                                       // optische Tiefe zur Sonne: Luft, Aerosol, Ozon
  if(c<0&&r*r*(1-c*c)<RE*RE)return null                    // Erdschatten
  const L=shell(r,c),n=7,o=[0,0,0];let p=0
  for(let i=0;i<n;i++){const q=((i+1)/n)**2*L,t=(p+q)/2,ds=q-p,l=layer(Math.sqrt(r*r+t*t+2*r*t*c)-RE);p=q;for(let k=0;k<3;k++)o[k]+=l[k]*ds}
  return o}
function scatter(e,g0,sunUp,sunFlat){                      // Blickhöhe, Winkel zur Sonne -> Leuchtdichte
  const r0=RE+1.9,c=Math.sin(e),L=shell(r0,c),n=15,out=[0,0,0],od=[0,0,0];let p=0
  const pr=.0597*(1+g0*g0),g=.76,pm=.1194*(1-g*g)*(1+g0*g0)/((2+g*g)*Math.pow(1+g*g-2*g*g0,1.5))
  for(let i=0;i<n;i++){const q=((i+1)/n)**2*L,t=(p+q)/2,ds=q-p;p=q
    const r=Math.sqrt(r0*r0+t*t+2*r0*t*c),l=layer(r-RE).map(x=>x*ds);for(let k=0;k<3;k++)od[k]+=l[k]
    const cs=(sunUp*(r0+t*c)+sunFlat*t*Math.cos(e))/r,s=depth(r,cs),ms=.040*smooth(-.16,.12,cs)
    for(let k=0;k<3;k++){let x=ms*(BR[k]*l[0]+BM*l[1])
      if(s)x+=Math.exp(-(BR[k]*s[0]+BM*1.1*s[1]+BO[k]*s[2]))*(BR[k]*l[0]*pr+BM*l[1]*pm)
      out[k]+=x*Math.exp(-(BR[k]*od[0]+BM*1.1*od[1]+BO[k]*od[2]))}}
  return out}
function atmosphere(elevation,azimuth,target){
  const s=Math.max(elevation,-9.5)*RAD,A=azimuth*RAD,su=Math.sin(s),sc=Math.cos(s),lut=new Float32Array(LW*LH*4),mean=[0,0,0],low=[0,0,0]
  for(let j=0;j<LH;j++){const e=(j/(LH-1))**1.6*1.40+.004,ce=Math.cos(e),se=Math.sin(e)
    for(let i=0;i<LW;i++){const f=Math.cos((i/(LW-1)*2-1)*1.75-A)*sc,c=scatter(e,clamp(se*su+ce*f,-1,1),su,f),k=(j*LW+i)*4
      for(let n=0;n<3;n++){lut[k+n]=c[n];mean[n]+=c[n]/(LW*LH);if(j<9)low[n]+=c[n]/(LW*9)}lut[k+3]=1}}
  const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2],gain=target/Math.max(lum(mean),1e-9)
  for(let i=0;i<lut.length;i++)if(i%4!==3)lut[i]*=gain
  return {lut,width:LW,height:LH,low:low.map(x=>x*gain),mean:mean.map(x=>x*gain)}
}
window.ORVIA=window.ORVIA||{}
window.ORVIA.summitSky={world,meteor,atmosphere,dome,K,C0,E0}
})()
