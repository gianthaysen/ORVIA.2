// ORVIA Basecamp · Oberfläche: Beschriftungen, Karten, Wege, Übergänge. Wird erst beim ersten Öffnen geladen.
// Räume, Gegenstände und Ziele stehen in assets/basecamp/welt.json. Ein neuer Raum braucht nur Bilder und einen Eintrag dort.
import {Raum,supported} from './raum.js'
const el=(t,k,h)=>{const e=document.createElement(t);if(k)e.className=k;if(h!=null)e.innerHTML=h;return e},esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const CSS=`
.bc{position:relative;width:100%;height:100%;overflow:hidden;background:#0b0c0f;color:#f4f1ea;font:500 16px/1.4 Inter,-apple-system,system-ui,sans-serif;-webkit-user-select:none;user-select:none}
.bc canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block;outline:none}.bc canvas:focus-visible{box-shadow:inset 0 0 0 3px #ecc98c}
.bc button{font:inherit;color:inherit;border:0;background:none;margin:0;-webkit-tap-highlight-color:transparent;cursor:pointer}.bc button:focus-visible{outline:2px solid #ecc98c;outline-offset:2px}
.bc-schild,.bc-weg{isolation:isolate;position:absolute;left:0;top:0;will-change:transform;transition:opacity .25s}
.bc-schild{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px 0 4px!important;font-size:14px!important;font-weight:600!important;text-shadow:0 1px 3px #000c,0 0 12px #000a;white-space:nowrap}
.bc-schild::before{content:"";position:absolute;inset:6px 0 6px -2px;border-radius:16px;background:#14161ba8;border:1px solid #ffffff24;z-index:-1}
.bc-schild i{width:12px;height:12px;border-radius:50%;background:#ecc98c;box-shadow:0 0 0 4px #0b0c0f73,0 0 0 5.5px #ecc98cb8;flex:none;margin:0 4px}
.bc-weg{display:flex;flex-direction:column;align-items:center;font-size:14px!important;font-weight:600!important;text-shadow:0 1px 3px #000c,0 0 12px #000a;min-width:64px}
.bc-weg i{width:52px;height:24px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px #0004,0 2px 12px #0008,inset 0 0 10px #fff5;margin-bottom:2px}
.bc-weg.fern i{width:34px;height:15px}.weg{pointer-events:none!important;opacity:0!important}
.bc-kopf{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top,0px) + 14px) 16px 40px;display:flex;justify-content:space-between;align-items:flex-start;background:linear-gradient(#0b0c0f8c,#0b0c0f00);pointer-events:none;transition:opacity .3s}
.bc-kopf h1{all:unset;display:block;font-size:26px;font-weight:680;letter-spacing:-.02em;line-height:1.1;text-shadow:0 1px 12px #0009}.bc-kopf p{margin:3px 0 0;font-size:14px;color:#e6e0d4;text-shadow:0 1px 8px #000b}
.bc-kopf button{pointer-events:auto;min-height:44px;padding:0 16px;border-radius:22px;background:#14161bb8;border:1px solid #ffffff2b;font-size:14px;font-weight:600}
.bc-karte{position:absolute;left:12px;right:12px;bottom:calc(var(--bc-unten,16px) + 4px);max-width:460px;margin:0 auto;padding:18px 18px 10px;border-radius:24px;background:#14161be6;border:1px solid #ffffff24;box-shadow:0 18px 50px #0009;transform:translateY(calc(100% + 140px));opacity:0;transition:transform .42s cubic-bezier(.2,.8,.2,1),opacity .3s;visibility:hidden}
.bc-karte.an{transform:none;opacity:1;visibility:visible}.bc-karte h2{all:unset;display:block;font-size:21px;font-weight:680;letter-spacing:-.015em;padding-right:48px}.bc-karte p{margin:2px 0 8px;font-size:14px;color:#bfb9ae;padding-right:44px}
.bc-karte .bc-zu{border-radius:50%!important;position:absolute;right:8px;top:8px;width:44px;height:44px;font-size:22px;line-height:1;color:#d9d3c8}
.bc-ziel{display:flex!important;width:100%;align-items:center;justify-content:space-between;min-height:50px;text-align:left;border-top:1px solid #ffffff1f!important;font-size:16px!important;font-weight:560!important}.bc-ziel::after{content:"";width:8px;height:8px;border:solid #ecc98c;border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:6px;flex:none}
.bc-liste{position:absolute;inset:0;background:#0e1014;overflow:auto;padding:calc(env(safe-area-inset-top,0px) + 16px) 18px calc(var(--bc-unten,16px) + 24px);opacity:0;visibility:hidden;transition:opacity .25s}.bc-liste.an{opacity:1;visibility:visible}
.bc-liste h2{all:unset;display:block;font-size:26px;font-weight:680;margin:0 60px 10px 0}.bc-liste h3{all:unset;display:block;font-size:14px;font-weight:600;color:#ecc98c;margin:22px 0 2px}.bc-liste .bc-zu{border-radius:50%!important;position:absolute;right:10px;top:calc(env(safe-area-inset-top,0px) + 8px);width:44px;height:44px;font-size:24px}
.bc-tipp{position:absolute;left:50%;bottom:calc(var(--bc-unten,16px) + 18px);transform:translateX(-50%);padding:9px 16px;border-radius:20px;background:#14161bc7;font-size:14px;white-space:nowrap;pointer-events:none;transition:opacity .5s}
.bc-blende{position:absolute;inset:0;background:#0b0c0f;transition:opacity .45s;pointer-events:none}.bc-laden{position:absolute;inset:0;display:grid;place-content:center;gap:10px;text-align:center;font-size:15px;color:#d8d2c6;transition:opacity .3s;padding:24px}.bc-laden button{min-height:48px;padding:0 20px;border-radius:24px;background:#ecc98c;color:#1b1711;font-weight:640}
.bc-balken{width:150px;height:3px;border-radius:2px;background:#ffffff24;overflow:hidden;margin:auto}.bc-balken::after{content:"";display:block;width:40%;height:100%;background:#ecc98c;border-radius:2px;animation:bcl 1.1s ease-in-out infinite alternate}@keyframes bcl{to{transform:translateX(150%)}}
@media(prefers-reduced-motion:reduce){.bc *{transition-duration:.01s!important;animation:none!important}}
@media(min-aspect-ratio:1/1){.bc-karte{left:auto;margin:0;width:360px}}
`
let bild
export async function erstelle(host,{pfad='assets/basecamp/',licht=()=>'gold',ziel=()=>{},unten=null,ankunft=true}={}){
  if(!document.getElementById('bc-css')){const s=el('style');s.id='bc-css';s.textContent=CSS;document.head.append(s)}
  const w=el('div','bc');w.dataset.noswipe='';const c=el('canvas');c.tabIndex=0;c.setAttribute('role','application');c.setAttribute('aria-label','Basecamp. Mit den Pfeiltasten umsehen. Alle Bereiche stehen auch als Liste bereit.')
  const schilder=el('div'),kopf=el('div','bc-kopf',`<div><h1>Basecamp</h1><p aria-live="polite"></p></div><button type="button">Alle Bereiche</button>`),karte=el('div','bc-karte'),liste=el('div','bc-liste'),tipp=el('div','bc-tipp','Wische, um dich umzusehen'),blende=el('div','bc-blende'),laden=el('div','bc-laden','<span>Basecamp wird geöffnet</span><div class="bc-balken"></div>')
  tipp.style.opacity=0;karte.setAttribute('role','dialog');liste.setAttribute('role','dialog');liste.setAttribute('aria-label','Alle Bereiche');w.append(c,schilder,kopf,tipp,blende,laden,karte,liste);host.append(w);if(unten)w.style.setProperty('--bc-unten',unten)
  const welt=await (await fetch(pfad+'welt.json',{cache:'no-cache'})).json(),G=welt.gegenstaende,offen=Object.entries(G).filter(([,g])=>!g.geplant)
  const lichtName=()=>{const l=licht();return welt.licht[l]||welt.licht.standard}
  liste.innerHTML=`<h2>Alle Bereiche</h2><button type="button" class="bc-zu" aria-label="Schließen">×</button>`+offen.map(([,g])=>`<h3>${esc(g.name)}</h3>`+g.ziele.map(z=>`<button type="button" class="bc-ziel" data-ziel="${z.id}">${esc(z.text)}</button>`).join('')).join('')
  const listeAn=an=>{liste.classList.toggle('an',an);if(an)liste.querySelector('.bc-zu').focus({preventScroll:true})};kopf.querySelector('button').onclick=()=>listeAn(true);liste.onclick=e=>{if(e.target.closest('.bc-zu'))listeAn(false);const z=e.target.closest('[data-ziel]');if(z){listeAn(false);ziel(z.dataset.ziel,null)}}
  if(!supported()){laden.remove();blende.style.opacity=0;listeAn(true);return {an(){},aus(){},raum:null,welt,w}}
  let S=[],W=[],gewaehlt=0,getippt=false
  const raum=new Raum(c,welt,pfad,{
    ort(n){const o=welt.orte[n];kopf.querySelector('p').textContent=o.name;schilder.replaceChildren();S=[];W=[]
      for(const [id,g] of offen){const m=o.gegenstaende[id];if(!m||!(o.zeigt||[]).includes(+id))continue;const b=el('button','bc-schild',`<i></i>${esc(g.name)}`);b.type='button';b.onclick=()=>waehle(+id);schilder.append(b);S.push({b,m})}
      for(const z of o.wege){const q=welt.orte[z],b=el('button','bc-weg',`<i></i>${esc(q.name)}`),d=[q.pos[0]-o.pos[0],q.pos[1]-o.pos[1],welt.boden-o.pos[2]+(q.stufe||0)],r=Math.hypot(d[0],d[1]),f=Math.min(1,3.6/r);b.type='button';b.setAttribute('aria-label','Gehe zu '+q.name);b.classList.toggle('fern',r>7);d[0]*=f;d[1]*=f;b.onclick=()=>geh(z,{blick:ankunftsblick(o,q)});schilder.append(b);W.push({b,d})}
      schilder.style.opacity=1;stelle()},
    weg(){schilder.style.opacity=0},
    bild(){stelle();bild?.()},
    bewegt(){if(!getippt){getippt=true;tipp.style.opacity=0;try{localStorage.setItem('orvia.basecamp.tipp','1')}catch{}}},
    tippen(x,y,g){if(gewaehlt&&g!==gewaehlt){schliesse();return}if(g&&G[g]&&!G[g].geplant)waehle(g)},
    fehler(e){console.warn('[Basecamp]',e)}})
  // Beim Ankommen auf den Gegenstand schauen, der am ehesten in Laufrichtung liegt. Räume ohne Gegenstand: Laufrichtung.
  function ankunftsblick(a,z){const r=Math.atan2(z.pos[0]-a.pos[0],z.pos[1]-a.pos[1]),ab=y=>Math.abs(Math.atan2(Math.sin(y-r),Math.cos(y-r)));let y=null;for(const i of z.zeigt||[]){const m=z.gegenstaende[i];if(m&&(y===null||ab(m.yaw)<ab(y)))y=m.yaw}return y===null?null:y*180/Math.PI}
  function stelle(){const b=c.clientWidth,h=c.clientHeight;for(const {b:k,m} of S){const cp=Math.cos(m.pitch+m.hoehe*.30),p=raum.projiziere([Math.sin(m.yaw)*cp,Math.cos(m.yaw)*cp,Math.sin(m.pitch+m.hoehe*.30)]),aus=!p||p.x<-20||p.x>b-24||p.y<80||p.y>h-60||gewaehlt;k.classList.toggle('weg',!!aus);if(!aus)k.style.transform=`translate3d(${(p.x-14).toFixed(1)}px,${(p.y-22).toFixed(1)}px,0)`}
    for(const {b:k,d} of W){const p=raum.projiziere(d),aus=!p||p.x<-10||p.x>b+10||p.y<90||p.y>h-70||gewaehlt;k.classList.toggle('weg',!!aus);if(!aus)k.style.transform=`translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-14px)`}}
  async function waehle(id){const g=G[id];if(!g)return;if(g.von&&!g.von.includes(raum.ort)&&!(raum.mitte(id)?.breite>.5)){const m=welt.orte[g.von[0]].gegenstaende[id];if(!await geh(g.von[0],{blick:m.yaw*180/Math.PI}))return}
    gewaehlt=id;raum.waehle(id);karte.setAttribute('aria-label',g.name);karte.innerHTML=`<button type="button" class="bc-zu" aria-label="Schließen">×</button><h2>${esc(g.name)}</h2><p>${esc(g.text)}</p>`+g.ziele.map(z=>`<button type="button" class="bc-ziel" data-ziel="${z.id}">${esc(z.text)}</button>`).join('');karte.classList.add('an');kopf.style.opacity=0;stelle();tipp.style.opacity=0}
  function schliesse(){if(!gewaehlt)return;gewaehlt=0;raum.waehle(0);karte.classList.remove('an');kopf.style.opacity=1;stelle()}
  karte.onclick=e=>{if(e.target.closest('.bc-zu'))return schliesse();const z=e.target.closest('[data-ziel]');if(z)ziel(z.dataset.ziel,gewaehlt)}
  const geh=(n,o)=>{schliesse();return raum.geh(n,o)}
  w.addEventListener('keydown',e=>{if(e.key==='Escape'){if(liste.classList.contains('an'))listeAn(false);else schliesse()}})
  const start=async()=>{laden.style.opacity=1;laden.innerHTML='<span>Basecamp wird geöffnet</span><div class="bc-balken"></div>';try{
      const L=lichtName(),A=ankunft&&!raum.ruhig.matches?welt.ankunft:welt.ankunft.slice(-1);raum.an();await raum.oeffne(A[0],L);laden.style.opacity=0;laden.style.visibility='hidden';blende.style.opacity=0
      if(A[1]){await new Promise(r=>setTimeout(r,650));if(raum.aktiv)await raum.geh(A[1],{blick:welt.orte[A[1]].blick})}
      try{getippt=!!localStorage.getItem('orvia.basecamp.tipp')}catch{}if(!getippt){tipp.style.opacity=1;setTimeout(()=>tipp.style.opacity=0,6000)}
    }catch(e){console.warn('[Basecamp]',e);laden.style.visibility='visible';laden.style.opacity=1;laden.innerHTML='<span>Das Basecamp konnte nicht geladen werden. Prüfe deine Verbindung.</span>';const b=el('button','','Erneut laden');b.type='button';b.onclick=start;laden.append(b)}}
  new ResizeObserver(()=>raum.wecke()).observe(c);const erst=start()
  let ruhe=0
  return {raum,welt,w,geh,waehle,schliesse,listeAn,erst,set aufBild(f){bild=f},
    async an(){clearTimeout(ruhe);await raum.wach();raum.an();const l=lichtName();if(raum.ort&&l!==raum.licht&&!raum.weg&&!raum.reise)await raum.licht_(l);raum.wecke()},
    aus(){raum.aus();clearTimeout(ruhe);ruhe=setTimeout(()=>{if(!raum.aktiv&&raum.jetzt){schliesse();raum.leeren()}},45000)}}
}
