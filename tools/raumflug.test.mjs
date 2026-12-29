// Bahnen durchs Haus: node tools/raumflug.test.mjs [ausgabe.json]
import {readFileSync,writeFileSync} from 'node:fs';import {bahn,strecke,kurz} from '../js/basecamp/raum.js'
const W=JSON.parse(readFileSync(new URL('../assets/basecamp/welt.json',import.meta.url))),O=W.orte,N=Object.keys(O);let n=0,f=0;const ok=(b,t)=>{n++;if(!b){f++;console.log('FEHLER',t)}},d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const route=(a,b)=>[a,...kurz(W,a,b)]
ok(route('galerie','kueche').join()==='galerie,luft,kueche','Galerie → Küche ohne Umweg über Wohnen');ok(Object.keys(W.orte).every(n=>!W.orte[n].wege.includes('luft')),'Station ist kein Raum')
const aus={};for(const a of N)for(const b of N)if(a!==b){const R=route(a,b),H=[],P=strecke(W,R,[O[a].pos],H),B=bahn(P),L=B.lang
  ok(d(B.wo(0).p,O[a].pos)<1e-6&&d(B.wo(L).p,O[b].pos)<1e-6,a+'>'+b+' Anfang und Ende');ok(H.length===R.length-1&&H.at(-1).i1===P.length-1,a+'>'+b+' Teilstrecken')
  let knick=0,sprung=0,v=null,l=null;for(let i=0;i<=400;i++){const q=B.wo(L*i/400);if(l)sprung=Math.max(sprung,d(q.p,l));if(v&&i>1)knick=Math.max(knick,Math.acos(Math.min(1,q.d.reduce((s,x,k)=>s+x*v[k],0))));v=q.d;l=q.p}
  ok(sprung<L/400*1.3,a+'>'+b+' gleichmäßig');ok(knick<.5,a+'>'+b+' ohne Knick '+knick.toFixed(2))
  aus[a+'>'+b]=Array.from({length:161},(_,i)=>{const x=L*i/160,h=H.find(h=>x<=B.an[h.i1]+1e-9)||H.at(-1);return [...B.wo(x).p,h.a,h.b]})}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(aus));console.log(`${n-f}/${n} Prüfungen bestanden`);process.exit(f?1:0)
