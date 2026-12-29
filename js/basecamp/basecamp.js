// ORVIA Basecamp · Oberfläche: Beschriftungen, Karten, Wege, Übergänge. Wird erst beim ersten Öffnen geladen.
// Räume, Gegenstände und Ziele stehen in assets/basecamp/welt.json. Ein neuer Raum braucht nur Bilder und einen Eintrag dort.
import {Raum,supported} from './raum.js'
import {zeichne,triff} from './medaillen.js'
const el=(t,k,h)=>{const e=document.createElement(t);if(k)e.className=k;if(h!=null)e.innerHTML=h;return e},esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const KREUZ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>'
const CSS=`
.bc{position:relative;width:100%;height:100%;overflow:hidden;background:#0b0c0f;color:#f6f3ec;font:500 16px/1.4 Inter,-apple-system,system-ui,sans-serif;-webkit-user-select:none;user-select:none;--glas:#17191f26;--linie:#ffffff24}
.bc canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;outline:none}.bc canvas:focus-visible{box-shadow:inset 0 0 0 3px #ecc98c}
.bc button{font:inherit;color:inherit;border:0;background:none;margin:0;-webkit-tap-highlight-color:transparent;cursor:pointer}.bc button:focus-visible{outline:2px solid #ecc98c;outline-offset:2px}
.bc-glas{background:var(--glas);border:1px solid var(--linie);-webkit-backdrop-filter:blur(18px) saturate(1.5) brightness(.72);backdrop-filter:blur(18px) saturate(1.5) brightness(.72);box-shadow:inset 0 1px 0 #ffffff2e,0 8px 28px #0005}
.bc-schild,.bc-weg{isolation:isolate;position:absolute;left:0;top:0;will-change:transform;transition:opacity .25s}
.bc-schild{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px 0 4px!important;font-size:14px!important;font-weight:600!important;text-shadow:0 1px 3px #000c,0 0 12px #000a;white-space:nowrap}
.bc-schild::before{content:"";position:absolute;inset:6px 0 6px -2px;border-radius:16px;background:#14161b80;border:1px solid #ffffff26;z-index:-1}
.bc-schild i{width:12px;height:12px;border-radius:50%;background:#ecc98c;box-shadow:0 0 0 4px #0b0c0f73,0 0 0 5.5px #ecc98cb8;flex:none;margin:0 4px}
.bc-weg{display:flex;flex-direction:column;align-items:center;font-size:14px!important;font-weight:600!important;text-shadow:0 1px 3px #000c,0 0 12px #000a;min-width:64px}
.bc-weg i{width:52px;height:24px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px #0004,0 2px 12px #0008,inset 0 0 10px #fff5;margin-bottom:2px}
.bc-weg.fern i{width:34px;height:15px}.bc-weg.hoch i{width:30px;height:30px;display:grid;place-content:center;background:#14161b80}.bc-weg.hoch i::after{content:"";width:8px;height:8px;border:solid #fff;border-width:2.5px 0 0 2.5px;transform:translateY(2px) rotate(45deg)}.bc-weg.tief i::after{transform:translateY(-2px) rotate(225deg)}
.weg{pointer-events:none!important;opacity:0!important}
.bc-kopf{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 40px;display:flex;justify-content:space-between;align-items:flex-start;background:linear-gradient(#0b0c0f8c,#0b0c0f00);pointer-events:none;transition:opacity .3s}
.bc-kopf h1{all:unset;display:block;font-size:26px;font-weight:680;letter-spacing:-.02em;line-height:1.1;text-shadow:0 1px 12px #0009}.bc-kopf p{margin:3px 0 0;font-size:14px;color:#ece6da;text-shadow:0 1px 8px #000b}
.bc-kopf button{pointer-events:auto;min-height:44px;padding:0 16px!important;border-radius:22px;font-size:14px!important;font-weight:600!important}
.bc-kopf .bc-zurueck{display:flex;align-items:center;gap:6px;margin:0 0 8px -2px!important;padding:0 14px 0 10px!important}.bc-kopf .bc-zurueck[hidden]{display:none}.bc-zurueck::before{content:"";width:8px;height:8px;border:solid;border-width:0 0 2px 2px;transform:rotate(45deg);margin-left:4px}
.bc-orte{position:absolute;left:0;right:0;bottom:calc(var(--bc-unten,16px) + 2px);display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:6px 14px;transition:opacity .3s;-webkit-mask-image:linear-gradient(90deg,#0000,#000 14px calc(100% - 26px),#0000);mask-image:linear-gradient(90deg,#0000,#000 14px calc(100% - 26px),#0000);touch-action:pan-x}.bc-orte::-webkit-scrollbar{display:none}
.bc-orte button{flex:none;min-height:44px;padding:0 15px!important;border-radius:22px;font-size:14px!important;font-weight:600!important;text-shadow:0 1px 4px #000b;background:#17191f33;border:1px solid #ffffff1f}.bc-orte button[aria-current]{background:#ecc98c40;border-color:#ecc98c80;color:#fff3dc}
.bc-karte{position:absolute;left:10px;right:10px;bottom:calc(var(--bc-unten,16px) + 4px);max-width:460px;margin:0 auto;padding:22px 18px 10px;border-radius:30px;transform:translateY(calc(100% + 140px));opacity:0;transition:transform .42s cubic-bezier(.2,.8,.2,1),opacity .3s;visibility:hidden;touch-action:none;--glas:#13151a4d}
.bc-karte.an{transform:none;opacity:1;visibility:visible}.bc-karte::before{content:"";position:absolute;left:50%;top:8px;width:38px;height:5px;margin-left:-19px;border-radius:3px;background:#fff6}
.bc-karte h2{all:unset;display:block;font-size:21px;font-weight:680;letter-spacing:-.015em;padding-right:48px}.bc-karte p{margin:2px 0 8px;font-size:14px;color:#d8d2c7;padding-right:44px}
.bc-karte dl{margin:4px 0 10px;display:grid;grid-template-columns:auto 1fr;gap:6px 16px;font-size:15px}.bc-karte dt{color:#cbc4b7}.bc-karte dd{margin:0;text-align:right;font-weight:600}
.bc .bc-zu{border-radius:50%!important;position:absolute;right:10px;top:12px;width:44px;height:44px;display:grid;place-content:center;color:#f1ece1}.bc-zu svg{width:22px;height:22px}
.bc-ziel{display:flex!important;width:100%;align-items:center;justify-content:space-between;min-height:50px;text-align:left;border-top:1px solid #ffffff26!important;font-size:16px!important;font-weight:560!important}.bc-ziel::after{content:"";width:8px;height:8px;border:solid #ecc98c;border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:6px;flex:none}
.bc-liste{position:absolute;inset:0;background:#0e101433;-webkit-backdrop-filter:blur(30px) saturate(1.35) brightness(.55);backdrop-filter:blur(30px) saturate(1.35) brightness(.55);overflow:auto;overscroll-behavior:contain;padding:calc(env(safe-area-inset-top,0px) + 16px) 18px calc(var(--bc-unten,16px) + 24px);opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s .25s}.bc-liste.an{opacity:1;visibility:visible;transition:opacity .25s}
.bc-liste>*{max-width:560px;margin-left:auto!important;margin-right:auto!important}.bc-liste h2{all:unset;display:block;font-size:28px;font-weight:700;letter-spacing:-.02em;margin:2px 60px 12px 0;text-shadow:0 1px 10px #0008}.bc-liste h3{all:unset;display:block;font-size:15px;font-weight:640;color:#f0cf96;margin:22px 0 4px 2px;text-shadow:0 1px 6px #000a}
.bc-liste .bc-zu{position:fixed;right:12px;top:calc(env(safe-area-inset-top,0px) + 8px)}.bc-gruppe{border-radius:22px;padding:0 16px;background:#ffffff14;border:1px solid #ffffff1c}.bc-gruppe .bc-ziel:first-child{border-top:0!important}
.bc-raeume{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.bc-raeume button{min-height:52px;border-radius:18px;background:#ffffff17;border:1px solid #ffffff21;font-size:14px!important;font-weight:600!important}.bc-raeume button[aria-current]{background:#ecc98c40;border-color:#ecc98c80}
.bc-tipp{position:absolute;left:50%;bottom:calc(var(--bc-unten,16px) + 66px);transform:translateX(-50%);padding:9px 16px;border-radius:20px;font-size:14px;white-space:nowrap;pointer-events:none;transition:opacity .5s}
.bc-blende{position:absolute;inset:0;background:#0b0c0f;transition:opacity .45s;pointer-events:none}.bc-laden{position:absolute;inset:0;display:grid;place-content:center;gap:10px;text-align:center;font-size:15px;color:#d8d2c6;transition:opacity .3s;padding:24px}.bc-laden button{min-height:48px;padding:0 20px;border-radius:24px;background:#ecc98c;color:#1b1711;font-weight:640}
.bc-balken{width:150px;height:3px;border-radius:2px;background:#ffffff24;overflow:hidden;margin:auto}.bc-balken::after{content:"";display:block;width:40%;height:100%;background:#ecc98c;border-radius:2px;animation:bcl 1.1s ease-in-out infinite alternate}@keyframes bcl{to{transform:translateX(150%)}}
@media(prefers-reduced-motion:reduce){.bc *{transition-duration:.01s!important;animation:none!important}}
@media(prefers-reduced-transparency:reduce),(prefers-contrast:more){.bc-glas,.bc-orte button,.bc-schild::before{background:#14161bf2!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-color:#ffffff59}.bc-liste{background:#0e1014f5}}
@media(min-aspect-ratio:1/1){.bc-karte{left:auto;margin:0;width:360px}}
`
const TIPP='orvia.basecamp.tipp'
export async function erstelle(host,{pfad='assets/basecamp/',licht=()=>'gold',ziel=()=>{},unten=null,ankunft=true,medaillen=()=>({medaillen:[],leitern:[]}),einheit=()=>null,zurueck=()=>{}}={}){
  let bild
  if(!document.getElementById('bc-css')){const s=el('style');s.id='bc-css';s.textContent=CSS;document.head.append(s)}
  const w=el('div','bc');w.dataset.noswipe='';const c=el('canvas');c.tabIndex=0;c.setAttribute('role','application');c.setAttribute('aria-label','Basecamp. Mit den Pfeiltasten umsehen. Alle Bereiche stehen auch als Liste bereit.')
  const schilder=el('div'),kopf=el('div','bc-kopf',`<div><button type="button" class="bc-zurueck bc-glas" hidden></button><h1>Basecamp</h1><p aria-live="polite"></p></div><button type="button" class="bc-alle bc-glas">Alle Bereiche</button>`),orte=el('nav','bc-orte'),karte=el('div','bc-karte bc-glas'),liste=el('div','bc-liste'),tipp=el('div','bc-tipp bc-glas','Wische, um dich umzusehen'),blende=el('div','bc-blende'),laden=el('div','bc-laden','<span>Basecamp wird geöffnet</span><div class="bc-balken"></div>')
  orte.setAttribute('aria-label','Räume');tipp.style.opacity=0;karte.setAttribute('role','dialog');karte.tabIndex=-1;liste.setAttribute('role','dialog');liste.setAttribute('aria-label','Alle Bereiche');w.append(c,schilder,kopf,orte,tipp,blende,laden,karte,liste);host.append(w);if(unten)w.style.setProperty('--bc-unten',unten)
  const antwort=await fetch(pfad+'welt.json',{cache:'no-cache'});if(!antwort.ok){w.remove();throw Error('welt.json '+antwort.status)}
  const welt=await antwort.json(),G=welt.gegenstaende,offen=Object.entries(G).filter(([,g])=>!g.geplant),O=welt.orte
  if(welt.version!==2){w.remove();throw Error('Raumdaten in unbekannter Fassung')}
  const lichtName=()=>{const l=licht();return welt.licht[l]||welt.licht.standard}
  const zeile=z=>`<button type="button" class="bc-ziel" data-ziel="${esc(z.id)}">${esc(z.text)}</button>`
  liste.innerHTML=`<h2>Alle Bereiche</h2><button type="button" class="bc-zu bc-glas" aria-label="Schließen">${KREUZ}</button><h3>Räume</h3><div class="bc-raeume">`+Object.entries(O).map(([n,o])=>`<button type="button" data-ort="${n}">${esc(o.name)}</button>`).join('')+'</div>'+offen.map(([i,g])=>`<h3>${esc(g.name)}</h3><div class="bc-gruppe" data-gegenstand="${i}">`+g.ziele.map(zeile).join('')+'</div>').join('')
  orte.innerHTML=Object.entries(O).map(([n,o])=>`<button type="button" data-ort="${n}">${esc(o.name)}</button>`).join('')
  let vorher=null
  const listeAn=an=>{if(an)vorher=document.activeElement;liste.classList.toggle('an',an);liste.inert=!an;if(an){liste.scrollTop=0;liste.querySelector('.bc-zu').focus({preventScroll:true})}else try{vorher?.focus({preventScroll:true})}catch{}};liste.inert=true
  kopf.querySelector('.bc-alle').onclick=()=>listeAn(true)
  const zk=kopf.querySelector('.bc-zurueck');zk.onclick=()=>{zk.hidden=true;zurueck()}
  if(!supported()){laden.remove();blende.style.opacity=.35;orte.hidden=true;w.style.background=`#0b0c0f url("${pfad}${welt.ordner}wohnen/gold/klein.webp") 42% 50%/auto 100%`;listeAn(true);liste.querySelector('.bc-zu').remove();liste.querySelector('.bc-raeume').previousElementSibling.remove();liste.querySelector('.bc-raeume').remove();liste.onclick=e=>{const z=e.target.closest('[data-ziel]');if(z)ziel(z.dataset.ziel,null)}
    return {async an(){},aus(){},raum:null,welt,w,bereit:true,gewaehlt:0,waehle:async()=>true,listeAn(){},oeffne:async()=>true,bringe:async()=>true,geh:async()=>true,schliesse(){},medaillenNeu(){},rueckweg(){},erst:Promise.resolve()}}
  let S=[],W=[],gewaehlt=0,getippt=false,feld=[],medaille=null
  try{getippt=!!localStorage.getItem(TIPP)}catch{}
  const raum=new Raum(c,welt,pfad,{
    ort(n){const o=O[n];kopf.querySelector('p').textContent=o.name;schilder.replaceChildren();S=[];W=[]
      for(const q of w.querySelectorAll('[data-ort]')){if(q.dataset.ort===n){q.setAttribute('aria-current','location');if(q.parentNode===orte)orte.scrollTo({left:q.offsetLeft-orte.clientWidth/2+q.offsetWidth/2,behavior:raum.ruhig.matches?'auto':'smooth'})}else q.removeAttribute('aria-current')}
      for(const [id,g] of offen){const m=o.gegenstaende[id];if(!m||!(o.zeigt||[]).includes(+id))continue;const b=el('button','bc-schild',`<i></i>${esc(g.name)}`);b.type='button';b.onclick=()=>waehle(+id);schilder.append(b);S.push({b,m})}
      for(const z of o.wege){const q=O[z],P=welt.wegpunkte?.[n+'>'+z],h=(q.stufe||0)-(o.stufe||0),d=P?P.map((v,i)=>v-o.pos[i]):[q.pos[0]-o.pos[0],q.pos[1]-o.pos[1],welt.boden-o.pos[2]+(q.stufe||0)],r=Math.hypot(d[0],d[1]),f=P?1:Math.min(1,3.6/r),b=el('button','bc-weg',`<i></i>${esc(q.name)}`);b.type='button';b.setAttribute('aria-label','Gehe zu '+q.name);b.classList.toggle('fern',!P&&r>7);b.classList.toggle('hoch',Math.abs(h)>1);b.classList.toggle('tief',h<-1);d[0]*=f;d[1]*=f;b.onclick=()=>geh(z);schilder.append(b);W.push({b,d})}
      schilder.style.opacity=1;stelle();api.beiOrt?.(n)},
    weg(){schilder.style.opacity=0},
    bild(){stelle();bild?.()},
    bewegt(){if(!getippt){getippt=true;tipp.style.opacity=0;try{localStorage.setItem(TIPP,'1')}catch{}}},
    tippen(x,y,g){const t=raum.aufTafel(x,y),m=t&&(!g||g===10)&&triff(feld,t[0],t[1]);if(m&&(raum.fov<.8||gewaehlt===10||!g)){if(m.mehr)ziel('medaillen',10);else zeigeMedaille(m);return}if(gewaehlt&&g!==gewaehlt){schliesse();return}if(g&&G[g]&&!G[g].geplant)waehle(g)},
    fehler(e){console.warn('[Basecamp]',e)}})
  // Beim Ankommen auf den Gegenstand schauen, der am ehesten in Laufrichtung liegt. Sonst der ruhige Blick des Raums.
  function ankunftsblick(a,z){const r=Math.atan2(z.pos[0]-a.pos[0],z.pos[1]-a.pos[1]),ab=y=>Math.abs(Math.atan2(Math.sin(y-r),Math.cos(y-r)));let y=null;for(const i of z.zeigt||[]){const m=z.gegenstaende[i];if(m&&m.breite<1.7&&(y===null||ab(m.yaw)<ab(y)))y=m.yaw}return y===null||(z.zeigt||[]).length>2?z.blick:y*180/Math.PI}
  function stelle(){const b=c.clientWidth,h=c.clientHeight;for(const {b:k,m} of S){const cp=Math.cos(m.pitch+m.hoehe*.30),p=raum.projiziere([Math.sin(m.yaw)*cp,Math.cos(m.yaw)*cp,Math.sin(m.pitch+m.hoehe*.30)]),aus=!p||p.x<-20||p.x>b-24||p.y<80||p.y>h-150||gewaehlt;k.classList.toggle('weg',!!aus);if(!aus)k.style.transform=`translate3d(${Math.min(p.x-14,b-k.offsetWidth-4).toFixed(1)}px,${(p.y-22).toFixed(1)}px,0)`}
    for(const {b:k,d} of W){const p=raum.projiziere(d),aus=!p||p.x<-10||p.x>b+10||p.y<90||p.y>h-150||gewaehlt;k.classList.toggle('weg',!!aus);if(!aus)k.style.transform=`translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-14px)`}}
  function karteAn(titel,text,innen){karte.setAttribute('aria-label',titel);karte.style.translate='';karte.innerHTML=`<button type="button" class="bc-zu" aria-label="Schließen">${KREUZ}</button><h2>${esc(titel)}</h2>${text?`<p>${esc(text)}</p>`:''}${innen}`;karte.classList.add('an');kopf.style.opacity=0;orte.style.opacity=0;orte.inert=true;tipp.style.opacity=0;stelle()}
  const wahlLage=(id,m)=>{const n=welt.nah?.[id];return n?{...m,...n}:m}
  async function waehle(id,{karte:zeig=true,sofort=false}={}){const g=G[id];if(!g)return false;const V=(g.von||[]).filter(n=>O[n]);
    if(V.length&&!V.includes(raum.ort)){const n=V[0],m=O[n].gegenstaende[id];if(!await geh(n,{blick:m?m.yaw*180/Math.PI:O[n].blick,sofort}))return false}
    const m=O[raum.ort].gegenstaende[id];gewaehlt=id;medaille=null;if(zeig)karteAn(g.name,g.text,g.ziele.map(zeile).join(''));raum.waehle(id,m?wahlLage(id,m):null,zeig?verdeckt():undefined);if(!zeig){kopf.style.opacity=1;stelle()}return true}
  const verdeckt=()=>karte.offsetHeight?Math.max(0,1-karte.offsetTop/Math.max(1,w.clientHeight)):.4
  function zeigeMedaille(f){const m=f.m,T=welt.tafel,o=raum.pos,p=T.ecke.map((v,i)=>v+T.rechts[i]*f.x+T.runter[i]*f.y-o[i]),r=Math.hypot(p[0],p[1]);gewaehlt=10;medaille=m;const a=einheit(m),v=(m.step%1?m.step.toFixed(1).replace('.',','):m.step)+(m.unit||''),Z=[['Leistung',v],m.date?['Datum',new Date(m.date+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'long',year:'numeric'})]:null,a?.sport?['Sportart',a.sport]:null,a?.titel?['Einheit',a.titel]:null].filter(Boolean)
    karteAn(m.label,'',`<dl>${Z.map(z=>`<dt>${esc(z[0])}</dt><dd>${esc(z[1])}</dd>`).join('')}</dl>`+(a?.id?`<button type="button" class="bc-ziel" data-einheit="${esc(a.id)}">Zugehörige Einheit öffnen</button>`:'')+zeile({id:'medaillen',text:'Alle Medaillen'}));raum.waehle(10,{yaw:Math.atan2(p[0],p[1]),pitch:Math.atan2(p[2],r),breite:.30,hoehe:.30},verdeckt())}
  function schliesse(){if(!gewaehlt)return;gewaehlt=0;medaille=null;raum.waehle(0);karte.classList.remove('an');kopf.style.opacity=1;orte.style.opacity=1;orte.inert=false;stelle()}
  karte.onclick=e=>{if(e.target.closest('.bc-zu'))return schliesse();const u=e.target.closest('[data-einheit]');if(u)return einheit(medaille)?.oeffne?.();const z=e.target.closest('[data-ziel]');if(z)ziel(z.dataset.ziel,gewaehlt)}
  // Karte mit dem Finger nach unten ziehen
  {let y=0,v=0,l=0,t=0,z=false;karte.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;z=true;y=l=e.clientY;v=0;t=e.timeStamp;karte.setPointerCapture(e.pointerId);karte.style.transition='none'});karte.addEventListener('pointermove',e=>{if(!z)return;const d=e.clientY-y;v=v*.5+(e.clientY-l)/Math.max(1,e.timeStamp-t)*.5;l=e.clientY;t=e.timeStamp;karte.style.translate=`0 ${d>0?d:-Math.pow(-d,.7)}px`});const los=e=>{if(!z)return;z=false;karte.style.transition='';const d=e.clientY-y;if(e.type==='pointerup'&&(d+v*180>karte.offsetHeight*.45||v>.6&&d>12)){schliesse();setTimeout(()=>{karte.style.translate=''},430)}else{karte.animate([{translate:karte.style.translate||'0 0'},{translate:'0 0'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});karte.style.translate=''}};karte.addEventListener('pointerup',los);karte.addEventListener('pointercancel',los)}
  const geh=async(n,o={})=>{if(!O[n])return false;schliesse();if(n===raum.ort&&!raum.weg){if(o.blick!=null)raum.dreh(o.blick*Math.PI/180);return true}if(o.sofort){await raum.oeffne(n,raum.licht||lichtName(),o.blick);return true}const a=O[raum.ort];return raum.geh(n,{blick:o.blick!=null?o.blick:a?ankunftsblick(a,O[n]):O[n].blick})}
  w.addEventListener('click',e=>{const o=e.target.closest('[data-ort]');if(o){if(liste.classList.contains('an'))listeAn(false);geh(o.dataset.ort,{blick:O[o.dataset.ort].blick})}})
  liste.onclick=e=>{if(e.target.closest('.bc-zu'))return listeAn(false);const z=e.target.closest('[data-ziel]');if(z){const g=+z.closest('[data-gegenstand]').dataset.gegenstand;listeAn(false);ziel(z.dataset.ziel,g,true)}}
  w.addEventListener('keydown',e=>{if(e.key==='Escape'){if(liste.classList.contains('an'))listeAn(false);else schliesse()}})
  let wandBild='';function medaillenNeu(){try{const d=medaillen()||{},sig=JSON.stringify((d.medaillen||[]).map(m=>[m.ladderId||m.label,m.step,m.date]));if(sig===wandBild&&raum.tafelB)return feld.length;wandBild=sig;const r=zeichne(d.medaillen||[],{leitern:d.leitern||[]});feld=r.feld;raum.tafel(r.c);return r.anzahl}catch(e){wandBild='';console.warn('[Basecamp] Medaillen',e);feld=[];raum.tafel(null);return 0}}
  // Ein ausdrückliches Ziel hat Vorrang vor der Ankunftsfahrt. Später eintreffende Fahrten dürfen es nicht überholen.
  let wunsch=0,bereit=false
  const start=async(Z=null)=>{const nr=++wunsch;laden.style.visibility='visible';laden.style.opacity=1;laden.innerHTML='<span>Basecamp wird geöffnet</span><div class="bc-balken"></div>';try{
      const L=lichtName(),n=Z?.objekt?(G[Z.objekt].von||[])[0]:Z?.ort,A=n?[O[n].wege.find(x=>!(welt.blende||[]).some(p=>p.includes(x)&&p.includes(n)))||n]:ankunft&&!raum.ruhig.matches?welt.ankunft:welt.ankunft.slice(-1);raum.an()
      const v=O[A[0]],b=n&&A[0]!==n?Math.atan2(O[n].pos[0]-v.pos[0],O[n].pos[1]-v.pos[1])*180/Math.PI:undefined
      await raum.oeffne(A[0],L,b);medaillenNeu();laden.style.opacity=0;laden.style.visibility='hidden';blende.style.opacity=0;bereit=true
      if(nr!==wunsch||n)return
      if(A[1])(async()=>{await new Promise(r=>setTimeout(r,450));if(nr===wunsch&&raum.aktiv&&!raum.weg&&raum.ort===A[0])await raum.geh(A[1],{blick:O[A[1]].blick})})()
      if(!getippt&&nr===wunsch){tipp.style.opacity=1;setTimeout(()=>tipp.style.opacity=0,6000)}
    }catch(e){console.warn('[Basecamp]',e);laden.style.visibility='visible';laden.style.opacity=1;laden.innerHTML='<span>Das Basecamp konnte nicht geladen werden. Prüfe deine Verbindung.</span>';const b=el('button','','Erneut laden');b.type='button';b.onclick=()=>start(Z);const l=el('button','','Alle Bereiche als Liste');l.type='button';l.style.cssText='background:none;color:inherit;text-decoration:underline';l.onclick=()=>listeAn(true);laden.append(b,l)}}
  new ResizeObserver(()=>raum.wecke()).observe(c)
  let ruhe=0
  const api={raum,welt,w,geh,waehle,schliesse,listeAn,medaillenNeu,erst:null,set aufBild(f){bild=f},get bereit(){return bereit},get medaillen(){return feld},get gewaehlt(){return gewaehlt},
    oeffne(Z){return api.erst=start(Z)},
    /** Zu einem Gegenstand oder Raum fahren. Liefert true, sobald die Kamera dort steht. */
    async bringe({objekt=0,ort=null,karte:k=false}={}){if(!bereit)await api.erst;const nr=++wunsch;const r=objekt?await waehle(objekt,{karte:k}):await geh(ort);return r&&nr===wunsch},
    /** Eine bestimmte Medaille ins Licht rücken */
    zeigeMedaille(id){const f=feld.find(f=>f.m&&f.m.id===id);if(!f||!welt.tafel?.orte.includes(raum.ort))return false;zeigeMedaille(f);return true},
    rueckweg(text){zk.hidden=!text;if(text)zk.textContent=text},
    async an(){clearTimeout(ruhe);await raum.wach();raum.an();const l=lichtName();if(raum.ort&&l!==raum.licht&&!raum.weg&&!raum.faehrt)await raum.licht_(l);raum.wecke()},
    aus(){raum.aus();clearTimeout(ruhe);ruhe=setTimeout(()=>{if(!raum.aktiv&&raum.jetzt){schliesse();raum.leeren()}},45000)}}
  return api
}
