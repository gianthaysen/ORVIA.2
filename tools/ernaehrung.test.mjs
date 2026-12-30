// Ernährung, Heute-Anordnung und Abgleich: reine Rechenteile. node tools/ernaehrung.test.mjs
import {createRequire} from 'node:module'
const R=createRequire(import.meta.url);globalThis.ORVIA={};R('../js/zahl.js');const E=R('../js/ernaehrung.js');R('../js/heute.js');const H=globalThis.ORVIA.heute;const S=R('../js/sync-merge.js')
let gut=0,rot=0;const p=(...q)=>{const [n,ist]=q,soll=q.length>2?q[2]:true;const a=JSON.stringify(ist),b=JSON.stringify(soll);if(a===b)gut++;else{rot++;console.log('ROT',n,'\n  ist ',a,'\n  soll',b)}}
const wirft=f=>{try{f();return ''}catch(e){return e.message}}
let c=1000,nr=0;const plus=(t,a,m,o={})=>E.trage(t,{id:o.id||'n'+(++nr),a,k:'plus',m,z:o.z||'2026-12-30T12:00',c:o.c||++c}),stand=(t,a,m,o={})=>E.trage(t,{id:o.id||'n'+(++nr),a,k:'stand',m,z:o.z||null,c:o.c||++c})
// Rechenbeispiele aus dem Auftrag
let t=plus({date:'x'},'wasser',1250);t=plus(t,'wasser',250);p('1,25 l + 250 ml',t.eve.hydL,1.5);t=stand(t,'wasser',1400);p('Korrektur 1,40',t.eve.hydL,1.4);t=plus(t,'wasser',100);p('+100 ml',t.eve.hydL,1.5)
let q=plus({date:'x'},'protein',70);q=plus(q,'protein',25);p('70 g + 25 g',q.eve.prot,95);p('Wasser bleibt leer',q.eve.hydL,undefined);p('kein Check-in entstanden',q.eve.ts,undefined)
p('Doppeltipp zählt einmal',plus(plus({},'wasser',250,{id:'d'}),'wasser',250,{id:'d'}).eve.hydL,.25)
// Altwerte: Summe bleibt, Uhrzeit unbekannt, zweimal übernehmen ändert nichts
const alt={date:'y',eve:{prot:81,hydL:1.75,ts:5,mood:3}};let a1=plus(alt,'wasser',250);p('Altwert + 250 ml',a1.eve.hydL,2);p('Altwert steht als Stand ohne Uhrzeit',a1.nahrung.j.filter(x=>x.k==='stand').map(x=>[x.m,x.z,x.q]),[[1750,null,'bisher']]);p('Protein unberührt',a1.eve.prot,81);p('Rest des Abends unberührt',[a1.eve.ts,a1.eve.mood],[5,3]);p('Eingabe nicht verändert',alt.nahrung,undefined)
let a2=plus(a1,'wasser',250);p('Altwert wird nicht doppelt übernommen',[a2.eve.hydL,a2.nahrung.j.filter(x=>x.q==='bisher').length],[2.25,1])
p('Null ist ein Wert, fehlend bleibt fehlend',[E.summe({eve:{hydL:0}},'wasser').summe,E.summe({},'wasser').summe,E.summe({eve:{hydL:''}},'wasser').summe],[0,null,null])
// an anderer Stelle geändert (Abend-Check-in): Summe gilt
const f=JSON.parse(JSON.stringify(a2));f.eve.hydL=3;p('Fremde Änderung gilt',[E.summe(f,'wasser').summe,E.summe(f,'wasser').fremd],[3000,true]);p('Danach + 250 ml',plus(f,'wasser',250).eve.hydL,3.25)
const g=JSON.parse(JSON.stringify(a2));delete g.eve.hydL;p('Fremd gelöscht, danach + 250 ml',plus(g,'wasser',250).eve.hydL,.25)
// Rückgängig trifft nur den einen Eintrag
let r=plus({},'wasser',500,{id:'A'});r=plus(r,'wasser',250,{id:'B'});r=plus(r,'wasser',300,{id:'C'});p('B entfernt, C bleibt',E.nimm(r,'B',true,++c).eve.hydL,.8);p('B wiederhergestellt',E.nimm(E.nimm(r,'B',true,++c),'B',false,++c).eve.hydL,1.05);p('letzten Eintrag entfernt: kein Wert statt Null',E.nimm(plus({},'wasser',250,{id:'Z'}),'Z',true,++c).eve,undefined)
p('Energie ohne Altwertfeld',E.summe(plus(plus({},'energie',500),'energie',300),'energie').summe,800);p('Tagessumme begrenzt',/12\.000|12,00/.test(wirft(()=>plus({eve:{hydL:11.9}},'wasser',500))))
// Eingaben
const L=(t,a,e)=>{const r=E.lies(t,a,e);return r.ok?r.wert:r.grund};p('Eingaben Wasser',[L('250 ml','wasser','l'),L('0,25','wasser','l'),L('250','wasser','ml'),L('1,25 l','wasser','ml'),L('1.25','wasser','l'),L('250','wasser','l'),L('2','wasser','ml'),L('75 g','wasser','l'),L('7 5','wasser','l'),L('','wasser','l')],[250,250,250,1250,1250,'einheit','einheit','einheit','luecke','leer']);p('Eingaben Protein',[L('25','protein','g'),L('25 g','protein','g'),L('25 ml','protein','g'),L('-3','protein','g')],[25,25,'einheit','minus'])
p('Anzeige',[E.text('wasser',1500),E.text('protein',95),E.menge('wasser',250),E.menge('wasser',1250)],['1,50','95','250 ml','1,25 l'])
// Zwei Sitzungen
const A=plus(alt,'wasser',250,{id:'gA',c:100}),B=plus(alt,'wasser',500,{id:'gB',c:200});for(const [n,l,r] of [['A nach B',A,B],['B nach A',B,A]]){const m=S.mergeDay(l,r);p('Beide Zusätze bleiben · '+n,m.eve.hydL,2.5);p('noch einmal zusammenführen ändert nichts · '+n,S.mergeDay(m,l).eve.hydL,2.5);p('Protein bleibt · '+n,m.eve.prot,81)}
const n1=plus({date:'z'},'wasser',250,{id:'x1',c:1}),n2=plus({date:'z'},'protein',30,{id:'x2',c:2});p('verschiedene Arten',(m=>[m.eve.hydL,m.eve.prot])(S.mergeDay(n1,n2)),[.25,30])
const K1=E.nimm(A,'gA',true,300);p('Rücknahme auf einem Gerät bleibt zurückgenommen',S.mergeDay(K1,A).eve.hydL,1.75)
p('Tag ohne Protokoll wie bisher',S.mergeDay({eve:{prot:50,ts:1}},{eve:{prot:60,ts:2}}).eve.prot,60)
// Heute: Umzug alter Anordnungen
const V=['tagesform','empfehlung','evening','loadSimple','woche','loadPro','training','supplements','vitals','next','protein'];p('Umzug',H.umzug(V),['tagesform','training','woche','belastung','vitals','protein']);p('zweimal gleich',H.umzug(H.umzug(V)),H.umzug(V));p('ohne Belastungskarte kommt keine dazu',H.umzug(['tagesform','vitals']),['tagesform','vitals'])
// Raster
const halb=k=>/^h/.test(k);p('Zeilen',H.zeilen(['T','h1','h2','W','h3','h4'],halb),[['T'],['h1','h2'],['W'],['h3','h4']]);const Z=['T','h1','h2','W','h3','h4']
p('Woche in obere Hälfte von h4: über die ganze Zeile',H.einsetzen(['T','W','h1','h2','h3','h4'],'W','h4',true,false,halb),['T','h1','h2','W','h3','h4']);p('Woche in untere Hälfte von h1: unter die ganze Zeile',H.einsetzen(['T','W','h1','h2','h3','h4'],'W','h1',false,true,halb),['T','h1','h2','W','h3','h4']);p('unter die letzte Zeile',H.einsetzen(Z,'W','h3',false,true,halb),['T','h1','h2','h3','h4','W'])
p('Halbe tauschen',H.einsetzen(Z,'h1','h2',true,false,halb),['T','h2','h1','W','h3','h4']);p('Halbe über breite Karte',H.einsetzen(Z,'h4','W',true,true,halb),['T','h1','h2','h4','W','h3'])
let bruch=0;for(let i=0;i<4000;i++){let l=['T','h1','h2','W','h3','h4','X','h5'];for(let s=0;s<6;s++){const k=l[1+Math.floor(Math.random()*(l.length-1))],z=l[1+Math.floor(Math.random()*(l.length-1))];const v=H.einsetzen(l,k,z,Math.random()<.5,Math.random()<.5,halb);if(v.length!==l.length||new Set(v).size!==l.length)bruch++;if(!halb(k)&&k!==z){const zv=H.zeilen(l.filter(x=>x!==k),halb).filter(q=>q.length===2);for(const q of zv)if(Math.abs(v.indexOf(q[0])-v.indexOf(q[1]))!==1)bruch++}l=v}}p('24.000 zufällige Ablagen: nichts verloren, kein Paar getrennt',bruch,0)
console.log(`${gut} bestanden, ${rot} nicht bestanden`);process.exit(rot?1:0)
