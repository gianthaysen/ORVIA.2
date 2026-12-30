/* ORVIA · Aktivitäten am See (v8-542)
   Ufersicht aus demselben Tal wie Heute und Plan: gleicher Gipfel, gleiche Jahreszeit, gleiches Licht.
   Drei getrennte Ebenen: das Grundbild in voller Auflösung, darüber nur Wellen und Spiegelung, darüber die Strecke als scharfe Linie.
   Wird es eng, werden ausschließlich die Wellen gröber und später wieder feiner. Berg, Ufer und Strecke bleiben immer scharf.
   Gezeichnet wird nur die gespeicherte GPS-Strecke. Lücken bleiben Lücken, ohne GPS bleibt das Wasser ruhig oder schlägt im gemessenen Puls. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* Kamera der Seebilder (base/w/see.json). q: Tangenten im Bild, Wasser bei y=.107 */
  var KAM={x:.08,h:.223,z:2.50,half:.46,top:.56,bottom:-1.44},FELD={x:.08,z:.60,r:.30},
      SICHER={l:.07,r:.93,o:.435,u:.600};                        /* freie Fläche aus Wasser und Eis in Bildanteilen (Breite, Bildhöhe), in Sommer- und Winterbild gemessen */
  /* ---- reine Rechenteile, einzeln geprüft */
  function abstand(a,b){var r=Math.PI/180,la=(a[0]+b[0])/2*r,dy=(b[0]-a[0])*111195,dx=(b[1]-a[1])*111195*Math.cos(la);return Math.hypot(dx,dy);}
  function punkt(p){var a,b;if(Array.isArray(p)){a=p[0];b=p[1];}else if(p){a=p.lat!=null?p.lat:p.latitude;b=p.lon!=null?p.lon:p.lng!=null?p.lng:p.longitude;}
    a=a===null||a===''?NaN:+a;b=b===null||b===''?NaN:+b;return isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180&&!(a===0&&b===0)?[a,b]:null;}
  /* Strecke in zusammenhängende Stücke teilen. Fehlende Abschnitte werden nicht gerade verbunden. */
  function stuecke(route){
    if(!Array.isArray(route))return [];
    var teil=[],alle=[],d=[],vor=null;route.forEach(function(r){var p=punkt(r);if(!p){vor=null;teil.push(null);return;}if(vor)d.push(abstand(vor,p));vor=p;teil.push(p);});
    var s=d.slice().sort(function(a,b){return a-b;}),med=s.length?s[s.length>>1]:0,grenze=Math.max(150,med*9),akt=[];vor=null;
    teil.forEach(function(p){if(!p||(vor&&abstand(vor,p)>grenze)){if(akt.length>1)alle.push(akt);akt=[];}if(p){akt.push(p);vor=p;}else vor=null;});if(akt.length>1)alle.push(akt);return alle;
  }
  /* proportional in ein Quadrat -1…1, Norden zeigt zum Berg */
  function einpassen(teile){
    var a=1e9,b=-1e9,c=1e9,e=-1e9;teile.forEach(function(t){t.forEach(function(p){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);e=Math.max(e,p[1]);});});
    if(!(b>=a))return [];var m=(a+b)/2,l=(c+e)/2,k=Math.cos(m*Math.PI/180),g=Math.max(b-a,(e-c)*k,1e-7)/2;
    return teile.map(function(t){return t.map(function(p){return [(p[1]-l)*k/g,(p[0]-m)/g];});});
  }
  /* Punkt auf dem Wasser → Bildanteile. Umkehrung der Kamera, mit der die Seebilder gerechnet sind. */
  function insBild(x,z){return [((x-KAM.x)/z/KAM.half+1)/2,(KAM.top+KAM.h/z)/(KAM.top-KAM.bottom)];}
  /* Ganze Strecke proportional so groß wie möglich in die freie Fläche legen, Seitenverhältnis und Norden bleiben */
  function aufWasser(teile){
    if(!teile.length)return null;var z,k,i,best=null,gut=function(P){return P.every(function(t){return t.every(function(p){return p[0]>=SICHER.l&&p[0]<=SICHER.r&&p[1]>=SICHER.o&&p[1]<=SICHER.u;});});};
    for(k=FELD.r;k>.05&&!best;k*=.94)for(i=0;i<9;i++){z=.44+i*.045;if(z-k<.12)continue;var P=teile.map(function(t){return t.map(function(p){return insBild(FELD.x+p[0]*k,z+p[1]*k);});});if(gut(P)){best={teile:P,z:z,r:k};break;}}
    return best;}
  root.ORVIA.see={stuecke:stuecke,einpassen:einpassen,abstand:abstand,insBild:insBild,aufWasser:aufWasser,sicher:SICHER};
  if(typeof document==='undefined')return;
  var html=document.documentElement,ruhig=root.matchMedia('(prefers-reduced-motion: reduce)');
  var el=document.createElement('div');el.id='see';el.hidden=true;el.setAttribute('aria-hidden','true');el.innerHTML='<div class="see-bild"></div><canvas></canvas><svg class="see-strecke" preserveAspectRatio="none"></svg><div class="see-schleier"></div><i class="see-rand l"></i><i class="see-rand o"></i><i class="see-rand lo"></i>';
  document.body.prepend(el);
  var cv=el.querySelector('canvas'),strecke=el.querySelector('.see-strecke'),schleier=el.querySelector('.see-schleier'),gl=null,U=null,T={},raf=0,an=false,name='',geladen='',nr=0,wahl=null,zeich=0,welle=[0,0,-9],t0=performance.now(),letzt=0,gross=0,puls=0,fehl=false,fein=1,mess=[0,0],still=false,ruhigSeit=0,lage=null;
  function umwelt(){try{var e=root.ORVIA.summit.state.env;return (e.season.winter>.5?'winter':'sommer')+'-'+e.period;}catch(_){var h=new Date().getHours();return 'winter-'+(h<7||h>=19?'nacht':h<9?'morgen':h<16?'tag':'abend');}}
  function passt(){return html.dataset.orbit==='0'&&html.dataset.theme!=='light';}
  var V='#version 300 es\nin vec2 p;out vec2 q;void main(){q=p*.5+.5;gl_Position=vec4(p,0,1);}';
  var F='#version 300 es\nprecision highp float;in vec2 q;out vec4 aus;uniform sampler2D bild,maske,linie;uniform float zeit,hoehe,zeig,puls,dunkel,treibt,wind;uniform vec3 welle,lage;'+
    'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}'+
    'void main(){vec2 u=vec2(q.x,(1.-q.y)*hoehe);float m=u.y>1.?1.:smoothstep(.35,.9,texture(maske,u).r);if(m<.004){aus=vec4(0);return;}vec3 c=u.y>1.?texture(bild,vec2(u.x,.9995)).rgb:texture(bild,u).rgb;'+
    'if(u.y<=1.){vec2 k=vec2((u.x*2.-1.)*'+KAM.half.toFixed(3)+','+KAM.top.toFixed(3)+'-u.y*'+(KAM.top-KAM.bottom).toFixed(3)+');float t='+KAM.h.toFixed(3)+'/max(.02,-k.y);vec2 w=vec2('+KAM.x.toFixed(3)+'+k.x*t,t);'+   /* w: Punkt auf dem Wasser, y = Entfernung */
    'float a=n(w*vec2(26.,60.)+vec2(-treibt*.55,zeit*.42)),b=n(w.yx*vec2(130.,48.)+vec2(zeit*.55,-treibt*1.1)),g=smoothstep(.35,.75,n(w*3.+zeit*.03));vec2 o=vec2((a-.5)*.0016+(b-.5)*.0009,(b-.5)*.0042+(a-.5)*.0030)*(.35+g)*(.55+.62*wind)*smoothstep(1.9,.3,t);'+
    'float r=distance(w,welle.xy),s=zeit-welle.z,ring=0.;if(s>0.&&s<4.5){ring=sin((r-s*.11)*130.)*exp(-pow((r-s*.11)*17.,2.))*exp(-s*.75);o.y+=ring*.006;}'+
    'if(puls>0.){float z=mod(zeit,puls),e=(r-z*.20)*22.;float q2=exp(-e*e)*exp(-z*1.1);ring+=q2*.5;o.y+=q2*.002;}'+
    'float ml=texture(maske,u+o).r;c=mix(c,texture(bild,u+o*step(.5,ml)).rgb,m);c+=(ring*.10+.02*(b-.5)*g)*mix(vec3(1.),vec3(1.,.85,.6),.4)*m*mix(.8,.35,dunkel);'+
    'vec2 l=(w-lage.xy)/lage.z*.5+.5;l.y=1.-l.y;if(zeig>0.&&l.x>0.&&l.y>0.&&l.x<1.&&l.y<1.){vec4 L=texture(linie,l);float da=smoothstep(0.,.015,zeig*1.02-L.g);'+   /* der Lichtschein liegt deckungsgleich unter der Strecke, sonst entsteht eine zweite, versetzte Spur */
    'c+=da*vec3(1.,.66,.26)*L.b*.62*(.80+.40*n(w*vec2(90.,160.)+zeit*vec2(.6,1.7)));}}'+
    'aus=vec4((c+(h(gl_FragCoord.xy)-.5)/255.)*m,m);}';
  function start(){
    if(gl||fehl)return !!gl;
    gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'});if(!gl){fehl=true;return false;}
    var p=gl.createProgram();[[gl.VERTEX_SHADER,V],[gl.FRAGMENT_SHADER,F]].forEach(function(x){var s=gl.createShader(x[0]);gl.shaderSource(s,x[1]);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)&&!gl.isContextLost()){console.warn('[See]',gl.getShaderInfoLog(s));fehl=true;}gl.attachShader(p,s);});
    gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(fehl){gl=null;return false;}gl.useProgram(p);var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    U={};['bild','maske','linie','zeit','hoehe','zeig','puls','welle','lage','dunkel','treibt','wind'].forEach(function(k){U[k]=gl.getUniformLocation(p,k);});return true;
  }
  cv.addEventListener('webglcontextlost',function(e){e.preventDefault();gl=null;U=null;T={};geladen='';cv.style.opacity='0';});
  cv.addEventListener('webglcontextrestored',function(){if(an)lade();});
  function tex(q){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(function(a){gl.texParameteri(gl.TEXTURE_2D,a[0],a[1]);});gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,q);return t;}
  function hol(u){return fetch(new URL('assets/see/'+u,document.baseURI)).then(function(r){if(!r.ok)throw Error(u+' '+r.status);return r.blob();}).then(function(b){return createImageBitmap(b);});}
  function lade(){
    var n=umwelt(),i=++nr;if(n!==name){name=n;el.style.setProperty('--see','url("'+new URL('assets/see/'+n+'.webp',document.baseURI)+'")');}
    if(geladen===n||!start())return;
    Promise.all([hol(n+'.webp'),hol('maske-'+n.split('-')[0]+'.webp')]).then(function(b){
      if(i!==nr||!gl){b.forEach(function(x){x.close();});return;}
      ['bild','maske'].forEach(function(k,j){if(T[k])gl.deleteTexture(T[k]);T[k]=tex(b[j]);b[j].close();});if(!T.linie)linie();geladen=n;gross=0;cv.style.opacity='1';wecke();
    }).catch(function(e){console.warn('[See]',e.message||e);});                    /* Standbild bleibt sichtbar */
  }
  /* Strecke als Lichtlinie: Rot Kern, Blau weicher Schein, Grün Fortschritt für das Einzeichnen */
  function linie(){
    var N=1024,c=document.createElement('canvas');c.width=c.height=N;var x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,N,N);var teile=wahl&&wahl.teile||[];
    if(teile.length){
      var P=function(p){return [N/2+p[0]*N*.5,N/2-p[1]*N*.5];},ges=0;teile.forEach(function(t){for(var i=1;i<t.length;i++)ges+=Math.hypot(t[i][0]-t[i-1][0],t[i][1]-t[i-1][1]);});
      x.lineCap='round';x.lineJoin='round';var l=0;teile.forEach(function(t){var a=P(t[0]);for(var i=1;i<t.length;i++){var b=P(t[i]);l+=Math.hypot(t[i][0]-t[i-1][0],t[i][1]-t[i-1][1]);x.strokeStyle='rgb(0,'+Math.round(l/ges*255)+',0)';x.lineWidth=70;x.beginPath();x.moveTo(a[0],a[1]);x.lineTo(b[0],b[1]);x.stroke();a=b;}});
      x.globalCompositeOperation='lighter';[['#000030',44],['#000040',26],['#300050',13],['#cc0040',6.5]].forEach(function(s){x.strokeStyle=s[0];x.lineWidth=s[1];teile.forEach(function(t){x.beginPath();t.forEach(function(p,i){var b=P(p);i?x.lineTo(b[0],b[1]):x.moveTo(b[0],b[1]);});x.stroke();});});
    }
    if(!gl)return;if(T.linie)gl.deleteTexture(T.linie);T.linie=tex(c);
  }
  /* Strecke als Vektor: dunkle Kontur, goldener Kern. Jedes GPS-Stück ist ein eigener Pfad und zeichnet sich nach seiner Länge der Reihe nach ein.
     So deckt eine Kreuzung nie ein späteres Stück auf, und Lücken bleiben offen. */
  var zieht=[],wartend=false,letztBild=0;
  function vektor(neu){
    zieht.forEach(function(a){a.cancel();});zieht=[];var W=el.clientWidth||root.innerWidth,B=W*(KAM.top-KAM.bottom)/(2*KAM.half);if(!lage){strecke.innerHTML='';return;}
    strecke.setAttribute('viewBox','0 0 '+W+' '+B.toFixed(1));strecke.style.height=B.toFixed(1)+'px';
    var X=lage.teile.map(function(t){return t.map(function(p){return [p[0]*W,p[1]*B];});}),L=X.map(function(t){var s=0;for(var i=1;i<t.length;i++)s+=Math.hypot(t[i][0]-t[i-1][0],t[i][1]-t[i-1][1]);return s;}),ges=L.reduce(function(a,b){return a+b;},0)||1,d=X.map(function(t){return 'M'+t.map(function(p){return p[0].toFixed(1)+' '+p[1].toFixed(1);}).join('L');});
    strecke.innerHTML=d.map(function(q){return '<path class="k" pathLength="1" d="'+q+'"/>';}).join('')+d.map(function(q){return '<path class="l" pathLength="1" d="'+q+'"/>';}).join('')+'<circle class="s" r="4.6" cx="'+X[0][0][0].toFixed(1)+'" cy="'+X[0][0][1].toFixed(1)+'"/>';
    if(html.dataset.fahrt){wartend=true;strecke.style.visibility='hidden';return;}strecke.style.visibility='';   /* die Strecke zeichnet sich erst am Ziel ein */
    if(!neu||ruhig.matches||document.hidden)return;var P=strecke.querySelectorAll('path'),n=X.length,ab=0;
    X.forEach(function(_,i){var ms=1700*L[i]/ges;[P[i],P[i+n]].forEach(function(p){zieht.push(p.animate([{strokeDasharray:'0 1',opacity:0},{strokeDasharray:'.002 1',opacity:1,offset:.002},{strokeDasharray:'1 1',opacity:1}],{duration:Math.max(30,ms),delay:ab,fill:'backwards',easing:n===1?'cubic-bezier(.4,0,.3,1)':'linear'}));});ab+=ms;});
  }
  function groesse(){var d=Math.min(2,root.devicePixelRatio||1)*fein,w=Math.round(el.clientWidth*d),h=Math.round(el.clientHeight*d);if(w&&h&&(cv.width!==w||cv.height!==h)){cv.width=w;cv.height=h;}gross=1;}
  function male(t){
    raf=0;if(!an||!gl||geladen==='')return;if(html.dataset.fahrt){wartend=true;return;}if(t-letzt<30){wecke();return;}
    /* Zu langsam: nur die Wellen werden gröber. Nach drei ruhigen Messfenstern kommt die Feinheit stufenweise zurück. */
    var d=t-letzt;letzt=t;if(d<1500&&!root.ORVIA_PRUEFSTAND){mess[0]++;mess[1]+=d;if(mess[0]>=14){d=mess[1]/mess[0];mess=[0,0];
      if(d>50){ruhigSeit=0;if(fein>.45){fein=Math.max(.4,fein*.7);gross=0;}else still=true;}else if(d<37){still=false;if(++ruhigSeit>=3&&fein<1){ruhigSeit=0;fein=Math.min(1,fein*1.2);gross=0;}}else ruhigSeit=0;}}if(!gross)groesse();
    if(zeich<1&&wahl){zeich=ruhig.matches?1:Math.min(1,zeich+Math.min(66,t-letztBild)/1700);}letztBild=t;
    gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);[['bild',0],['maske',1],['linie',2]].forEach(function(k){gl.activeTexture(gl.TEXTURE0+k[1]);gl.bindTexture(gl.TEXTURE_2D,T[k[0]]);gl.uniform1i(U[k[0]],k[1]);});
    var B=(KAM.top-KAM.bottom)/(2*KAM.half);gl.uniform1f(U.hoehe,el.clientHeight/el.clientWidth/B);gl.uniform1f(U.zeit,ruhig.matches?4:(t-t0)/1000);gl.uniform1f(U.zeig,wahl&&wahl.teile.length?zeich*zeich*(3-2*zeich):0);gl.uniform1f(U.puls,ruhig.matches?0:puls);gl.uniform3f(U.welle,welle[0],welle[1],welle[2]);var wi=root.ORVIA.wind;gl.uniform1f(U.treibt,ruhig.matches||!wi?3:wi.weg%3600);gl.uniform1f(U.wind,wi&&!ruhig.matches?wi.stark:.7);gl.uniform1f(U.dunkel,/nacht/.test(name)?1:0);gl.uniform3f(U.lage,FELD.x,lage?lage.z:FELD.z,lage?lage.r:FELD.r);
    gl.drawArrays(gl.TRIANGLES,0,3);
    var ruht=(ruhig.matches||still)&&zeich>=1;if(!ruht&&sicht>.02)wecke();
  }
  function wecke(){if(an&&!raf&&!document.hidden)raf=requestAnimationFrame(male);}
  var sicht=1;
  root.addEventListener('scroll',function(){if(!an)return;var v=Math.max(0,Math.min(1,(root.scrollY-40)/360));schleier.style.opacity=String(v*.86);el.style.setProperty('--titel',(1-Math.min(1,Math.max(0,root.scrollY)/110)).toFixed(2));strecke.style.opacity=String(1-Math.min(1,root.scrollY/220));var s=1-Math.min(1,root.scrollY/(root.innerHeight*.95));if(s>.02&&sicht<=.02){sicht=s;wecke();}sicht=s;},{passive:true});
  root.addEventListener('resize',function(){gross=0;vektor(false);wecke();});document.addEventListener('visibilitychange',function(){if(!document.hidden&&an){lade();wecke();}});
  var api=root.ORVIA.see;
  api.el=el;api.passt=passt;
  api.angekommen=function(){if(!an||!wartend)return;wartend=false;zeich=0;vektor(true);wecke();};
  api.zeige=function(v){v=v&&passt();el.hidden=!v;if(v===an)return;an=v;if(v){lade();gross=0;sicht=1;schleier.style.opacity='0';strecke.style.opacity='1';vektor(true);wecke();}else if(raf){cancelAnimationFrame(raf);raf=0;}};
  api.vorladen=function(){if(passt()){var n=umwelt();if(n!==name){name=n;el.style.setProperty('--see','url("'+new URL('assets/see/'+n+'.webp',document.baseURI)+'")');}}};
  /* a: {route,puls} · route nur aus der gespeicherten Einheit */
  api.waehle=function(a){var teile=einpassen(stuecke(a&&a.route));wahl=a?{teile:teile}:null;lage=teile.length?aufWasser(teile):null;vektor(an);zeich=0;still=false;puls=a&&!teile.length&&a.puls>30&&a.puls<230?60/a.puls:0;if(gl)linie();welle=[FELD.x,FELD.z,(performance.now()-t0)/1000];wecke();return teile.length;};
  Object.defineProperty(api,'stand',{get:function(){return {an:an,bild:name,geladen:geladen,strecke:wahl?wahl.teile.length:0,fortschritt:zeich,puls:puls,ersatz:!gl,fein:fein,still:still,lage:lage};}});
})(typeof window!=='undefined'?window:globalThis);
