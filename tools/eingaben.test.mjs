// Eingaben: strenge Zahlenlesart. node tools/eingaben.test.mjs
import {createRequire} from 'node:module';const q=createRequire(import.meta.url);globalThis.ORVIA={};q('../js/zahl.js');q('../js/gewicht.js');const Z=globalThis.ORVIA.zahl,G=globalThis.ORVIA.gewicht;let n=0,f=0;const ok=(b,t)=>{n++;if(!b){f++;console.log('FEHLER',t)}}
// Die gemeldeten Fälle
for(const [t,g] of [['75 g','einheit'],['75 l','einheit'],['7 5','luecke'],['75g','einheit'],['7 5,2','luecke'],['75 ,7','luecke'],['75, 7','luecke'],['75 lb','einheit'],['165 pfund','einheit'],['75abc','einheit'],['abc','zahl'],['7.5.1','zahl'],['7,5,1','zahl'],['1.234,5','zahl'],['-75','minus'],['75,123','genau'],['','leer'],['kg','zahl'],['75 kg kg','zahl'],['7e1','zahl'],['٧٥','zahl']]){const r=G.pruefe(t,'gewicht');ok(!r.ok&&r.grund===g&&r.text.length>10,'Gewicht „'+t+'“ → '+JSON.stringify(r));ok(G.lies(t,'gewicht')===null,'kein Wert für „'+t+'“')}
for(const [t,v] of [['75',75],['75,7',75.7],['75.7',75.7],[' 75,7 ',75.7],['75,7 kg',75.7],['75.7kg',75.7],['75,7 KG',75.7],['75 Kilo',75],['75\u00a0kg',75]])ok(G.lies(t,'gewicht')===v,'Gewicht '+t)
for(const [t,v] of [['130',130],['130 g',130],['130 Gramm',130],['130 kg',null],['130 ml',null],['1 30',null]])ok(G.lies(t,'protein')===v,'Protein '+t)
for(const [t,v] of [['2,5',2.5],['2.5 l',2.5],['2500 ml',2.5],['750ml',.75],['2,5 Liter',2.5],['2,5 kg',null],['2 g',null],['2 5',null]])ok(G.lies(t,'wasser')===v,'Flüssigkeit '+t)
for(const [t,v] of [['75',75],['75,5',75.5],[75.5,75.5],['75 g',NaN],['7 5',NaN],['75abc',NaN],['',NaN],['1:30',NaN],['-3',-3]])ok(Object.is(Z.streng(t),v),'streng '+t)
// Tausenderpunkt darf nie zu einer winzigen Zahl werden
ok(!Z.lies('1.200',{stellen:2}).ok,'1.200 ist mehrdeutig')
// Zufall: Entweder abgelehnt oder die Ziffern bleiben vollständig erhalten
{const A='0123456789.,  kgl-';let s=1;const z=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<20000;i++){let t='';for(let k=1+Math.floor(z()*7);k--;)t+=A[Math.floor(z()*A.length)];const v=G.lies(t,'gewicht');if(v!=null){const d=t.replace(/[^\d.,]/g,'').replace(',','.');if(+d!==v||/\d\s+[\d.,]/.test(t.trim())||/(^|[^k])g|l/.test(t)){ok(false,'Zufall „'+t+'“ → '+v);break}}}ok(true,'')}
const A=q('../js/activity-edit.js');console.log(`${n-f} von ${n} Prüfungen bestanden`);process.exit(f?1:0)
