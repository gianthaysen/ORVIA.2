/* ORVIA · Kameraflug durch die Landschaft (v8-543)
   Eine Kamera, eine Welt: Heute, Plan, Aktivitäten und das Haus liegen im selben Tal. Zwischen ihnen fliegt die Kamera auf festen Bahnen.
   Gezeichnet werden fertig gerechnete Ansichten entlang der Bahn. Jede liegt auf ihrer eigenen Tiefe, deshalb ziehen Bäume, Haus und Ufer richtig am Betrachter vorbei.
   Alle Maße in Metern, Ursprung ist die Hausmitte (x Osten, y Norden, z oben), wie im Basecamp. Keine Nutzerdaten. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var HS=.0145,C=[-.30,.134,2.45],T=-.137,BLICK=T;                                            /* Landschaft → Meter am Haus */
  function lokal(p){var d=[(p[0]-C[0])/HS,(p[1]-C[1])/HS,(p[2]-C[2])/HS];return [d[0]*Math.cos(T)-d[2]*Math.sin(T),-(d[0]*Math.sin(T)+d[2]*Math.cos(T)),d[1]];}
  /* Ansichten: Standort, Bildfeld in Tangenten [links, rechts, oben, unten] */
  var SICHT={H:{pos:lokal([0,.26,3.7]),tan:[-.43,.42,.52,-.76]},M:{pos:lokal([-.06,.275,3.05]),tan:[-.62,.56,.66,-1.02]},A:{pos:lokal([.045,.31,2.76]),tan:[-.62,.56,.64,-1.34]},
    C:{pos:lokal([-.10,.235,2.86]),tan:[-1,.56,.72,-1.12]},B:{pos:lokal([-.25,.186,2.737]),tan:[-.66,.90,.98,-1.18]},S:{pos:lokal([.08,.33,2.5]),tan:[-.46,.46,.56,-1.44]}};
  /* Haltungen: Ort, Drehung, Neigung, Brennweite und Bildmitte in Bildbreiten. Heute, Plan, Analyse und See entsprechen genau ihren Seiten. */
  function haltungen(h,heuteX){var x=heuteX==null?.035:heuteX,f=1.8496,cx=1.3*1.1585/2-x,cy=.8911,z=1.9,an=1.42;
    return {H:{s:'H',p:SICHT.H.pos,g:BLICK,n:0,f:f,m:[cx,cy]},
      P:{s:'H',p:SICHT.H.pos,g:BLICK,n:0,f:f*z,m:[(1.3*1.1585/2-.4058)*z,cy*z]},
      D:{s:'H',p:SICHT.H.pos,g:BLICK,n:0,f:f*an,m:[cx*an-(an-1)*.72,cy*an-(an-1)*.14*h]},
      M:{s:'M',p:SICHT.M.pos,g:BLICK+.02,n:0,f:1.34,m:[.60,.80]},A:{s:'A',p:SICHT.A.pos,g:BLICK,n:0,f:1.16,m:[.53,.66]},
      S:{s:'S',p:SICHT.S.pos,g:BLICK,n:0,f:1.08696,m:[.5,.6087]},
      C:{s:'C',p:SICHT.C.pos,g:BLICK-.30,n:-.02,f:1.05,m:[.5,.86]},B:{s:'B',p:SICHT.B.pos,g:BLICK-.02,n:-.02,f:.98,m:[.5,.98]},
      T:{s:'T',p:[.55,-9.6,2.32],g:.1,n:-.12,f:.89286,m:[.5,h/2]}};}
  /* Bahnen: gefühlte Dauer in ms. TEMPO: Richtung und Geschwindigkeit an jedem Punkt in Metern je ms. So läuft jede Strecke ohne Knick und ohne Ruck durch die Punkte. */
  function r_(x,y,z,v){var l=Math.hypot(x,y,z);return [x/l*v,y/l*v,z/l*v];}
  var TEMPO={H:r_(-3,42,.5,.082),M:r_(-7,34,.2,.080),A:r_(2,19,1.6,.060),S:r_(-1,17,.8,.036),C:r_(-16,1,-4,.048),B:r_(-6,13,-1.6,.040),T:r_(-1.2,5.5,-.5,.011)};TEMPO.P=TEMPO.D=TEMPO.H;
  var BAHN={'H-M':520,'P-M':560,'D-M':540,'M-A':260,'A-S':390,'M-B':360,'B-T':460,'A-C':310,'C-B':270},ZURUECK={'A-C':1};   /* A-C verlässt A rückwärts */
  var NACHBAR={};Object.keys(BAHN).forEach(function(k){var q=k.split('-');(NACHBAR[q[0]]=NACHBAR[q[0]]||[]).push(q[1]);(NACHBAR[q[1]]=NACHBAR[q[1]]||[]).push(q[0]);});
  function mal(a,k){return a.map(function(x){return x*k;});}
  function bahn(u,v){var k=u+'-'+v,ms=BAHN[k];if(ms)return {ms:ms,a:mal(TEMPO[u],ZURUECK[k]?-ms:ms),b:mal(TEMPO[v],ms)};k=v+'-'+u;ms=BAHN[k];return ms?{ms:ms,a:mal(TEMPO[u],-ms),b:mal(TEMPO[v],ZURUECK[k]?ms:-ms)}:null;}
  /* kürzeste Strecke über die Punkte (Dauer als Länge) */
  function weg(von,nach){var D={},V={},offen=[von];D[von]=0;while(offen.length){offen.sort(function(a,b){return D[a]-D[b];});var u=offen.shift();if(u===nach)break;(NACHBAR[u]||[]).forEach(function(v){if(/^[PDH]$/.test(v)&&v!==nach)return;var d=D[u]+bahn(u,v).ms;if(D[v]==null||d<D[v]){D[v]=d;V[v]=u;if(offen.indexOf(v)<0)offen.push(v);}});}
    if(D[nach]==null)return null;var r=[nach];while(r[0]!==von)r.unshift(V[r[0]]);return r;}
  function kurve(p,q,a,b,t){var t2=t*t,t3=t2*t,h0=2*t3-3*t2+1,h1=t3-2*t2+t,h2=-2*t3+3*t2,h3=t3-t2;return p.map(function(x,i){return h0*x+h1*a[i]+h2*q[i]+h3*b[i];});}
  function weich(t){return t*t*(3-2*t);}
  function dreh(a,b,t){var d=(b-a+Math.PI)%(2*Math.PI);if(d<0)d+=2*Math.PI;return a+(d-Math.PI)*t;}
  /* Haltung an der Stelle t auf der Strecke u → v */
  function stelle(P,u,v,t){var A=P[u],B=P[v],b=bahn(u,v),e=t;return {p:kurve(A.p,B.p,b.a,b.b,t),g:dreh(A.g,B.g,e),n:A.n+(B.n-A.n)*e,f:Math.exp(Math.log(A.f)+(Math.log(B.f)-Math.log(A.f))*e),m:[A.m[0]+(B.m[0]-A.m[0])*e,A.m[1]+(B.m[1]-A.m[1])*e]};}
  /* Fahrt über die ganze Strecke: Anfangsgeschwindigkeit v0 wird übernommen, am Ende steht die Kamera oder fliegt mit v1 weiter ins Haus. Glattes Polynom fünften Grades, Beschleunigung an beiden Enden null. */
  function lauf(s0,v0,L,ms,v1){return function(t){var x=Math.max(0,Math.min(1,t/ms)),d=L-s0,w=v0*ms,z=(v1||0)*ms,a3=10*d-6*w-4*z,a4=-15*d+8*w+7*z,a5=6*d-3*w-3*z;return {s:s0+w*x+a3*x*x*x+a4*x*x*x*x+a5*x*x*x*x*x,v:(w+3*a3*x*x+4*a4*x*x*x+5*a5*x*x*x*x)/ms,x:x};};}
  root.ORVIA.flug={lokal:lokal,weg:weg,bahn:bahn,kurve:kurve,lauf:lauf,haltungen:haltungen,stelle:stelle,SICHT:SICHT,bereit:function(){return false;}};
  if(typeof document==='undefined')return;

  /* Schärfe nur zwischen zwei Fahrten ändern. g: {s Faktor, gut Zahl flüssiger Fahrten am Stück, noetig}, D: Bildabstände einer Fahrt in ms.
     Sinkt nach einer zähen Fahrt um eine Stufe und kommt nach mehreren flüssigen Fahrten zurück. Fällt sie gleich wieder, dauert die nächste Rückkehr länger.
     Hält das Gerät selbst einen festen langsamen Takt (Stromsparmodus, 30 Bilder), hilft weniger Schärfe nicht: dann bleibt sie. */
  function regel(g,D,hoechst){
    if(D.length<16)return g;var a=D.slice().sort(function(x,y){return x-y;}),n=a.length,mitte=a[n>>1],weit=a[Math.floor(n*.85)]-a[Math.floor(n*.15)],mittel=a.reduce(function(x,y){return x+y;},0)/n,r={s:g.s,gut:g.gut,noetig:g.noetig,hoch:false};
    if(Math.abs(mitte-33.3)<2.2&&weit<4){r.gut=0;return r;}
    if(mittel>21){r.gut=0;if(g.hoch)r.noetig=Math.min(12,g.noetig*2);r.s=Math.max(1,g.s-.25);return r;}
    if(mittel<18.5&&g.s<hoechst){if(++r.gut>=g.noetig){r.s=Math.min(hoechst,g.s+.25);r.gut=0;r.hoch=true;}else r.hoch=g.hoch;}
    return r;
  }
  root.ORVIA.flug.regel=regel;
  var DA={winter:1};   /* Jahreszeiten mit fertigen Ansichten. Fehlt eine, gelten die kurzen Übergänge. */
  /* v8-544: Das Haus ist echte Geometrie (js/basecamp/haus.js). Die Landschaft liegt ohne Haus darunter, die Farben des Hauses stammen aus dem
     Ausschnitt der fertigen Ansicht. Fehlt etwas davon, gelten die bisherigen Ansichten aus v3. Ausschnitte in denselben Tangenten wie SICHT. */
  /* Schneefarbe je Licht: Lücken am Bildrand zeigen nie, was unter der Flugebene liegt */
  var GRUND={abend:[.631,.579,.686],tag:[.792,.801,.831],nacht:[.252,.367,.559],morgen:[.672,.601,.693]};
  var HAUS={H:[-.43,.03358,.01009,-.16053],M:[-.62,.11455,-.00984,-.62459],A:[-.62,.56,-.10173,-1.34],C:[-1.0,.23017,.1386,-1.12],B:[-.66,.9,.98,-1.18]},haus=null,hausWeg=false,vA_=null,ebene='v3';
  function mitHaus(){if(hausWeg||root.ORVIA_HAUS===false)return Promise.resolve(false);if(haus)return haus.bereit?Promise.resolve(true):haus.lade();
    if(!(gl.getExtension('EXT_color_buffer_half_float')||gl.getExtension('EXT_color_buffer_float'))){hausWeg=true;return Promise.resolve(false);}
    return import(new URL('js/basecamp/haus.js',document.baseURI).href).then(function(m){haus=new m.HausAussen(gl,new URL('assets/basecamp/v3/haus-1/',document.baseURI).href);return haus.lade();}).catch(function(e){hausWeg=true;haus=null;console.warn('[Flug] Haus',e.message||e);return false;});}
  var cv=null,gl=null,U={},fehl=false,lager={},look='',laedt=null,lauft=null,ruhig=root.matchMedia('(prefers-reduced-motion: reduce)'),HOECHST=Math.min(2,root.devicePixelRatio||1),schaerfe=HOECHST,mess=[],guete={s:HOECHST,gut:0,noetig:2},wuerfe=0,sperre=0;
  /* v8-545 · Die Tiefe liegt als Kehrwert vor. Der ist auf jeder ebenen Fläche linear im Bild, also wird er auch so gelesen: Eis und Wasser zerfallen im flachen Blick
     nicht mehr in Stufen. An echten Kanten zählt der Anteil passender Nachbarn, daraus entsteht eine glatte Kontur statt Klötzen in der Größe eines Tiefenpunkts. */
  var LESEN='float roh(ivec2 i){vec4 c=texelFetch(tiefe,clamp(i,ivec2(0),textureSize(tiefe,0)-1),0);return max((c.r*65280.+c.g*255.)/65535.,3.98e-4);}'+
    'void vier(vec2 u,out vec4 v,out vec4 g){vec2 p=u*vec2(textureSize(tiefe,0))-.5,f=fract(p);ivec2 i=ivec2(floor(p));v=vec4(roh(i),roh(i+ivec2(1,0)),roh(i+ivec2(0,1)),roh(i+ivec2(1,1)));g=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);}'+
    'bool eben(vec4 v){float a=min(min(v.x,v.y),min(v.z,v.w)),b=max(max(v.x,v.y),max(v.z,v.w));return b-a<.10*b;}';
  var VS='#version 300 es\nprecision highp float;precision highp int;in vec2 g;uniform highp sampler2D tiefe;uniform vec4 feld;uniform vec3 ort,auge,r0,h0,b0,r1,h1,b1;uniform vec4 linse;uniform float vor,echt;out vec3 q;'+LESEN+
    'void main(){vec4 v,a;vec2 u=clamp(g,.002,.998);vier(u,v,a);vec2 G=vec2(textureSize(tiefe,0));ivec2 i=ivec2(u*G),o=ivec2(0);float k0=roh(i),m=k0,n=k0;int d=echt>.5?2:3;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){float c=roh(i+ivec2(x,y)*d);m=max(m,c);if(c<n){n=c;o=ivec2(x,y)*d;}}'+
    /* Echte Flächen vorn reichen ein Feld über ihre Kante hinaus, geschnitten wird im Bild. Der Lückenfüller darunter nimmt an Kanten die Farbe der hinteren Fläche. */
    'bool rand=m-n>.2*m;float w=2.0689655/(!rand?(eben(v)?dot(v,a):k0):echt>.5?m:k0);vec2 h=g;if(rand&&echt<.5&&n<.8*k0)h+=vec2(o)/G;q=vec3(h*w,w);vec2 e=(step(.999,g)-step(g,vec2(.001)))*vec2(.55,-.55);vec2 t=vec2(mix(feld.x,feld.y,g.x)+e.x,mix(feld.z,feld.w,g.y)+e.y);vec3 k=ort+(b0+r0*t.x+h0*t.y)*w-auge;'+
    'float z=dot(k,b1);gl_Position=vec4((dot(k,r1)*linse.x+(linse.z*2.-1.)*z),(dot(k,h1)*linse.y+(1.-linse.w*2.)*z),z*(1.-1e-4)-.3-vor,z);}';
  var FS='#version 300 es\nprecision highp float;precision highp int;in vec3 q;out vec4 aus;uniform sampler2D bild;uniform highp sampler2D tiefe;uniform float deck,echt,wasser;'+LESEN+'float saum(ivec2 i){return texelFetch(tiefe,clamp(i,ivec2(0),textureSize(tiefe,0)-1),0).b;}'+
    'void main(){vec2 u=q.xy/q.z;float a=1.;if(echt>.1){vec2 r=min(u,1.-u);if(r.x<.004138||r.y<.002914)discard;}'+
    'if(echt>.5){vec4 v,g;vier(u,v,g);float s=q.z/2.0689655;if(eben(v)){if(abs(dot(v,g)*s-1.)>.05+.3/q.z)discard;}'+
    'if(wasser>.5){vec2 p=u*vec2(textureSize(tiefe,0))-.5;ivec2 i=ivec2(floor(p));vec4 b=vec4(saum(i),saum(i+ivec2(1,0)),saum(i+ivec2(0,1)),saum(i+ivec2(1,1)));a*=smoothstep(0.,1.,q.z>60.&&!eben(v)?min(min(b.x,b.y),min(b.z,b.w)):dot(g,b));}'+   /* Was hinter einem nahen Ufer liegt (Wasser, Spiegelbild), läuft weich in die andere Ansicht aus */
    'if(!eben(v)){vec4 d=abs(v*s-1.);float n=dot(g,step(d,vec4(.05+.3/q.z))),k=clamp(fwidth(n)*.75,.02,.5);a*=smoothstep(.5-k,.5+k,n);}if(a<.02)discard;}'+
    'aus=vec4(texture(bild,u).rgb,1.)*deck*a;}';
  function start(){
    if(gl||fehl)return !!gl;cv=document.createElement('canvas');cv.id='flug';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);
    gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,depth:true,powerPreference:'high-performance'});if(!gl){fehl=true;return false;}
    var p=gl.createProgram();[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]].forEach(function(x){var s=gl.createShader(x[0]);gl.shaderSource(s,x[1]);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)&&!gl.isContextLost()){console.warn('[Flug]',gl.getShaderInfoLog(s));fehl=true;}gl.attachShader(p,s);});
    gl.bindAttribLocation(p,0,'g');gl.linkProgram(p);if(fehl){gl=null;return false;}gl.useProgram(p);U.p=p;['tiefe','bild','feld','ort','auge','r0','h0','b0','r1','h1','b1','linse','deck','echt','vor','wasser'].forEach(function(k){U[k]=gl.getUniformLocation(p,k);});
    var W=240,H=340,P=new Float32Array((W+1)*(H+1)*2),I=new Uint32Array(W*H*6),k=0;for(var j=0;j<=H;j++)for(var i=0;i<=W;i++){P[k++]=i/W;P[k++]=j/H;}k=0;for(j=0;j<H;j++)for(i=0;i<W;i++){var a=j*(W+1)+i,b=a+W+1;I.set([a,b,a+1,a+1,b,b+1],k);k+=6;}
    vA_=gl.createVertexArray();gl.bindVertexArray(vA_);var b1=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b1);gl.bufferData(gl.ARRAY_BUFFER,P,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);var b2=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b2);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);U.n=I.length;
    cv.addEventListener('webglcontextlost',function(e){e.preventDefault();if(e.target!==cv)return;stoerung('Grafik verloren');verwerfen();});
    return true;
  }
  /* Grafik verwerfen und später frisch beginnen. Ein laufender Flug endet dabei immer, sein Auftrag bekommt Bescheid. */
  function verwerfen(){var l=lauft,c=cv,g=gl;gl=null;lager={};look='';laedt=null;haus=null;cv=null;if(c){c.classList.remove('an');c.remove();}if(g&&!g.isContextLost())try{var x=g.getExtension('WEBGL_lose_context');if(x)x.loseContext();}catch(_){}if(l)l.ab(false);}
  function stoerung(e){wuerfe++;sperre=Date.now()+(wuerfe>2?6e5:wuerfe>1?6e4:4000);try{root.ORVIA.diagnose.melde('zeichnen',String(e&&e.message||e));}catch(_){}console.warn('[Flug]',e&&e.message||e);}
  function tex(b,filter){var t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);[[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(function(a){gl.texParameteri(gl.TEXTURE_2D,a[0],a[1]);});gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,b);if(filter===gl.LINEAR_MIPMAP_LINEAR){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);}if(b.close)b.close();return t;}
  function hol(u,o){return fetch(new URL(u,document.baseURI)).then(function(r){if(!r.ok)throw Error(u+' '+r.status);return r.blob();}).then(function(b){return createImageBitmap(b,o||{});});}
  function ruhepause(){return new Promise(function(r){(root.requestIdleCallback||function(f){setTimeout(f,60);})(function(){r();},{timeout:500});});}
  function umwelt(){try{var e=root.ORVIA.summit.state.env;return (e.season.winter>.5?'winter':'sommer')+'-'+e.period;}catch(_){return '';}}
  /** Ansichten für das aktuelle Licht laden. Einzeln und nur in Pausen, damit nichts stockt. */
  function lade(){
    var n=umwelt();if(!n||!DA[n.split('-')[0]])return Promise.resolve(false);if(look===n&&!laedt)return Promise.resolve(look===n);if(laedt&&laedt.n===n)return laedt.p;if(Date.now()<sperre||!start())return Promise.resolve(false);
    var j=n.split('-')[0],neu={},auftrag={n:n};laedt=auftrag;
    var e='v3',L={abend:'gold',morgen:'gold',tag:'tag',nacht:'nacht'}[n.split('-')[1]];
    auftrag.p=Object.keys(SICHT).reduce(function(v,k){return v.then(function(){if(laedt!==auftrag)throw 0;var o=k==='S'?'v3':e;return Promise.all([hol(k==='S'?'assets/see/'+n+'.webp':'assets/flug/'+o+'/'+k+'-'+n+'.webp'),lager[k]&&lager[k].j===j&&lager[k].e===o?null:hol('assets/flug/'+o+'/'+k+'-'+j+'.png',{premultiplyAlpha:'none',colorSpaceConversion:'none'}),o==='v4'?hol('assets/flug/v4/'+k+'-haus-'+n+'.webp'):null]);}).then(function(b){return ruhepause().then(function(){
        if(laedt!==auftrag||!gl)throw 0;if(b[2]&&haus)haus.richte(k,{ort:SICHT[k].pos,feld:HAUS[k],r:A0.r,h:A0.h,b:A0.b});gl.useProgram(U.p);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);neu[k]={j:j,e:k==='S'?'v3':e,haus:b[2]?tex(b[2],gl.LINEAR_MIPMAP_LINEAR):null,bild:tex(b[0],gl.LINEAR_MIPMAP_LINEAR),tiefe:b[1]?tex(b[1],gl.NEAREST):lager[k].tiefe};if(b[1]&&lager[k])gl.deleteTexture(lager[k].tiefe);if(lager[k]){gl.deleteTexture(lager[k].bild);if(lager[k].haus)gl.deleteTexture(lager[k].haus);}lager[k]=neu[k];});});},mitHaus().then(function(ok){return ok?haus.stimmung(L).then(function(q){if(q)e='v4';}).catch(function(x){hausWeg=true;console.warn('[Flug] Haus',x.message||x);}):0;}).then(ruhepause))
      .then(function(){look=n;laedt=null;zeichne({p:SICHT.M.pos,g:BLICK,n:0,f:1.3,m:[.5,.8]},[['M',1]]);return true;}).catch(function(e){if(laedt===auftrag)laedt=null;if(e){if(look===n){stoerung(e);verwerfen();}else console.warn('[Flug]',e.message||e);}return false;});
    return auftrag.p;
  }
  function achsen(g,n){var cg=Math.cos(g),sg=Math.sin(g),cn=Math.cos(n),sn=Math.sin(n);return {b:[sg*cn,cg*cn,sn],r:[cg,-sg,0],h:[-sg*sn,-cg*sn,cn]};}
  var A0=achsen(BLICK,0);
  function groesse(){var w=Math.round(cv.clientWidth*schaerfe),h=Math.round(cv.clientHeight*schaerfe);if(w&&h&&(cv.width!==w||cv.height!==h)){cv.width=w;cv.height=h;}}
  /* L: [[Ansicht, Gewicht]] · Grund ist die nähere Ansicht samt gedehnter Stellen, die andere füllt diese Lücken mit echten Flächen, danach der weiche Übergang */
  function zeichne(k,L){
    if(!gl)return;groesse();var B=cv.clientWidth||1,H=cv.clientHeight||1,a=achsen(k.g,k.n);gl.useProgram(U.p);gl.bindVertexArray(vA_);gl.viewport(0,0,cv.width,cv.height);{var g_=GRUND[look.split('-')[1]]||GRUND.abend;gl.clearColor(g_[0],g_[1],g_[2],1);}gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    gl.uniform3fv(U.auge,k.p);gl.uniform3fv(U.r1,a.r);gl.uniform3fv(U.h1,a.h);gl.uniform3fv(U.b1,a.b);gl.uniform3fv(U.r0,A0.r);gl.uniform3fv(U.h0,A0.h);gl.uniform3fv(U.b0,A0.b);gl.uniform4f(U.linse,2*k.f,2*k.f*B/H,k.m[0],k.m[1]*B/H);gl.uniform1i(U.bild,0);gl.uniform1i(U.tiefe,1);gl.uniform1f(U.wasser,L.length>1&&(L[0][0]==='S'||L[1][0]==='S')?1:0);   /* nur neben der Seeansicht: sie kennt das Wasser hinter dem Ufer */
   
    function lege(n,deck,echt,auf){var s=SICHT[n],e=lager[n];if(!e)return;gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,e.bild);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,e.tiefe);gl.uniform4fv(U.feld,s.tan);gl.uniform3fv(U.ort,s.pos);gl.uniform1f(U.deck,deck);gl.uniform1f(U.echt,echt===true?1:+echt);gl.uniform1f(U.vor,auf?.03:0);if(!auf)gl.clear(gl.DEPTH_BUFFER_BIT);
      if(deck<1){gl.colorMask(false,false,false,false);gl.drawElements(gl.TRIANGLES,U.n,gl.UNSIGNED_INT,0);gl.colorMask(true,true,true,true);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}gl.drawElements(gl.TRIANGLES,U.n,gl.UNSIGNED_INT,0);gl.disable(gl.BLEND);}
    /* Haus zuletzt: es verdeckt Bäume dahinter und wird von Bäumen davor verdeckt */
    function dazu(){if(!haus||!haus.bereit)return;var Q=L.map(function(x){var e=lager[x[0]];return e&&e.haus?{n:x[0],ort:SICHT[x[0]].pos,feld:HAUS[x[0]],bild:e.haus,ein:1}:null;}).filter(Boolean);if(!Q.length)return;haus.zeichne({p:k.p,r:a.r,h:a.h,b:a.b,linse:[2*k.f,2*k.f*B/H,k.m[0],k.m[1]*B/H]},Q[0],Q[1]||null,A0);}
    if(L.length===1){lege(L[0][0],1,false);dazu();return;}
    var u=L[0][0],v=L[1][0],f=L[1][1],r=/[BC]/.test(u+v)?.36:.18,g=weich(Math.max(0,Math.min(1,(f-r)/(1-2*r))));var x=f<.5?u:v,y=f<.5?v:u,c=f<.5?g:1-g;lege(y,1,false);lege(x,1,.3,true);gl.clear(gl.DEPTH_BUFFER_BIT);lege(y,1,true);lege(x,1,true,true);if(c>0)lege(y,c,true,true);dazu();   /* was die nähere Ansicht davor zeigt, bleibt davor */
  }
  /** Ist für das aktuelle Licht alles da? */
  function bereit(){return !!gl&&!gl.isContextLost()&&!fehl&&Date.now()>=sperre&&look===umwelt()&&!ruhig.matches&&!document.hidden;}
  /** fliege(von, nach, {x, bild, ende}): von/nach sind Punkte H P D S T. Läuft schon ein Flug, geht es aus dessen Lage und Tempo weiter. bild(haltung, anteil, {T: Anteil Haus}) läuft je Bild. */
  function fliege(von,nach,o){
    o=o||{};if(!bereit())return null;var B=cv.clientWidth||root.innerWidth,h=(cv.clientHeight||root.innerHeight)/B,alt=lauft,P=haltungen(h,o.x),R,s0=0,v0=0;
    if(alt){var j=alt.jetzt();P=alt.P;if(o.x!=null&&nach==='H')P=haltungen(h,o.x);var r1=weg(j.u,nach),r2=weg(j.v,nach),b=bahn(j.u,j.v).ms,d1=r1?lang(r1)+j.t*b:1e9,d2=r2?lang(r2)+(1-j.t)*b:1e9;
      if(r1&&r1[1]===j.v||d2<=d1&&r2&&r2[1]!==j.u){R=[j.u].concat(r2&&r2[0]===j.v?r2:[j.v]);s0=j.t*b;v0=j.tempo;}else{R=[j.v].concat(r1);s0=(1-j.t)*b;v0=-j.tempo;}alt.still=true;}
    else R=weg(von,nach);
    if(!R||R.length<2)return null;if(!alt&&o.v0)v0=o.v0;var L=lang(R),v1=o.v1||0,ms=Math.max(420,Math.min(1500,(L-s0)*(1-.25*v0-.25*v1)+(alt?180:145)))*(o.zeit||1),F=lauf(s0,v0,L,ms,v1),um=0,raf=0,letzt=0,echt=0,z={P:P,nach:nach,ms:ms,still:false,strecke:R};
    z.wo=function(s){s=Math.max(0,Math.min(L,s));for(var i=0;i<R.length-1;i++){var b=bahn(R[i],R[i+1]).ms;if(s<=b||i===R.length-2)return {u:R[i],v:R[i+1],t:Math.max(0,Math.min(1,s/b))};s-=b;}};
    z.jetzt=function(){var q=F(um),w=z.wo(q.s);w.tempo=q.v;return w;};
    z.ab=function(gut){if(z.aus)return;z.aus=true;cancelAnimationFrame(raf);if(lauft===z)lauft=null;if(!root.ORVIA_PRUEFSTAND){guete=regel(guete,mess,HOECHST);}mess=[];z.auf(gut);};
    z.ende=new Promise(function(r){z.auf=r;});
    /* Jeder Weg aus dieser Funktion endet entweder mit einem neuen Bildaufruf oder mit z.ab(). Ein Fehler beim Zeichnen beendet nur diesen Flug. */
    function takt(t){if(z.aus)return;if(z.still){z.aus=true;z.auf(false);return;}try{schritt(t);}catch(e){stoerung(e);if(lauft===z)verwerfen();z.ab(false);}}
    function schritt(t){var dt=letzt?Math.max(0,t-letzt):0;letzt=t;echt+=Math.min(400,dt);um+=Math.min(40,dt);   /* ein Ruckler verkürzt nie den Weg, die Kamera springt nicht */
      if(!root.ORVIA_PRUEFSTAND){if(echt>ms*1.35+160)um=ms;if(dt>0&&dt<120){mess.push(dt);api.bildzeit=dt;}}   /* bei anhaltend langsamer Grafik lieber sauber landen als die Fahrt zu dehnen */
      var q=F(um),w=z.wo(q.s),k=stelle(P,w.u,w.v,w.t),a=P[w.u].s,b=P[w.v].s,T=b==='T'?w.t:a==='T'?1-w.t:0;
      zeichne(k,T>0?[[a==='T'?b:a,1]]:a===b?[[a,1]]:[[a,1-w.t],[b,w.t]]);if(o.bild)o.bild(k,q.x,T);if(z.aus)return;if(q.x>=1){z.ab(true);return;}raf=requestAnimationFrame(takt);}
    if(!alt)schaerfe=guete.s;lauft=z;zeigt();if(alt)alt.auf(false);raf=requestAnimationFrame(takt);var w0=z.wo(s0),k0=stelle(P,w0.u,w0.v,w0.t),a0=P[w0.u].s,b0=P[w0.v].s;if(!alt)try{zeichne(k0,b0==='T'?[[a0,1]]:a0==='T'?[[b0,1]]:a0===b0?[[a0,1]]:[[a0,1-w0.t],[b0,w0.t]]);}catch(e){stoerung(e);verwerfen();z.ab(false);return null;}return z;
  }
  function zeigt(){if(cv)cv.classList.add('an');}
  function lang(R){var s=0;for(var i=0;i<R.length-1;i++)s+=bahn(R[i],R[i+1]).ms;return s;}
  var api=root.ORVIA.flug;api.lade=lade;api.bereit=bereit;api.fliege=fliege;api.zeichne=zeichne;Object.defineProperty(api,'el',{get:function(){return cv;}});Object.defineProperty(api,'laeuft',{get:function(){return lauft;}});Object.defineProperty(api,'stand',{get:function(){return {look:look,laedt:!!laedt,schaerfe:guete.s,hoechst:HOECHST,sperre:Math.max(0,sperre-Date.now()),bildzeit:api.bildzeit||null,ansichten:Object.keys(lager)};}});
})(typeof window!=='undefined'?window:globalThis);
