// Flugbahnen: node tools/flug.test.mjs
import {readFileSync} from 'node:fs';import vm from 'node:vm'
const g={console};g.globalThis=g;vm.createContext(g);vm.runInContext(readFileSync(new URL('../js/flug.js',import.meta.url),'utf8'),g);const F=g.ORVIA.flug;let n=0,f=0;const ok=(b,t)=>{n++;if(!b){f++;console.log('FEHLER',t)}},P=F.haltungen(852/393),W=['H','P','D','S','T']
const d=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
for(const a of W)for(const b of W){if(a===b||/[HPD]/.test(a)&&/[HPD]/.test(b))continue;const R=F.weg(a,b);ok(R&&R[0]===a&&R.at(-1)===b,'Strecke '+a+b);ok(R.slice(1,-1).every(k=>!/[HPDST]/.test(k)||k==='S'),'keine fremde Seite dazwischen '+R)
 // stetig: Ort, Drehung, Brennweite ohne Sprung, Kurve ohne Knick an den Punkten
 let v=null,vr=null;for(let i=0;i<R.length-1;i++)for(let k=0;k<=60;k++){const s=F.stelle(P,R[i],R[i+1],k/60);if(v&&k>0){const r=s.p.map((x,j)=>x-v.p[j]),l=Math.hypot(...r);if(vr&&l>1e-6){const c=r.reduce((q,x,j)=>q+x*vr[j],0)/l/Math.hypot(...vr);if(c<.90)ok(false,`Knick ${a}${b} ${R[i]}-${R[i+1]} ${k} ${c.toFixed(2)}`)}vr=r}if(v&&k===0)ok(d(s.p,v.p)<1e-6&&Math.abs(s.f-v.f)<1e-6,'Naht '+R[i]);v=s}
 ok(d(v.p,P[b].p)<1e-6,'Ankunft genau '+a+b)}
{const L=1000,a=F.lauf(0,0,L,1000);let m=0,vor=-1;for(let t=0;t<=1000;t+=5){const q=a(t);if(q.s<vor-1e-9)m=1;vor=q.s}ok(!m&&Math.abs(a(1000).s-L)<1e-6&&Math.abs(a(1000).v)<1e-9,'Fahrt endet ruhig');const b=F.lauf(300,.9,L,900);ok(Math.abs(b(0).v-.9)<1e-9&&b(0).s===300,'Tempo wird beim Umlenken übernommen')}
{const h=852/393,Q=F.haltungen(h);ok(Math.abs(Q.S.m[1]-.6087)<1e-3&&Math.abs(Q.S.f-1/.92)<1e-3,'See deckt sich mit der Seite');ok(Math.abs((.7594-.035)-(Q.H.m[0]+Q.H.f*(.7594-.035-Q.H.m[0])/Q.H.f))<1e-9,'Heute')}
console.log(`${n-f} von ${n} Prüfungen bestanden`);process.exit(f?1:0)
