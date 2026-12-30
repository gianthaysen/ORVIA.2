// Eine Kennung an allen Stellen. node tools/fassung.test.mjs [--freigabe]   (--freigabe: zusätzlich darf kein Teststand-Schalter mehr an sein)
import fs from 'node:fs'
const l=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');let rot=0;const p=(n,b,m='')=>{if(!b)rot++;console.log((b?'ok  ':'ROT ')+n+(b?'':' '+m))}
globalThis.window={};(0,eval)(l('js/fassung.js'));const F=window.ORVIA_FASSUNG,sw=l('sw.js'),C=/^const C = '([^']+)'/m.exec(sw)?.[1],M=/name="orvia-build" content="([^"]+)"/.exec(l('index.html'))?.[1]
p('Kennung in sw.js',C===F.web,C+' / '+F.web);p('Kennung in index.html',M===F.web,M+' / '+F.web);p('Name passt zur Kennung',F.web.includes(F.name),F.name)
const block=sw.slice(sw.indexOf('const ASSETS = ['),sw.indexOf('];',sw.indexOf('const ASSETS = ['))).replace(/\/\*[\s\S]*?\*\//g,''),A=[...block.matchAll(/'(\.\/[^']*)'/g)].map(m=>m[1]),fehlt=A.filter(a=>a!=='./'&&!fs.existsSync(new URL('../'+a.replace(/^\.\//,'').split('?')[0],import.meta.url)));p('jede Datei im Vorrat gibt es',!fehlt.length,fehlt.join())
const geladen=[...l('index.html').matchAll(/<(?:script[^>]+src|link[^>]+rel="stylesheet"[^>]+href)="([^"]+)"/g)].map(m=>'./'+m[1].replace(/^\.\//,'').split('?')[0]).filter(u=>!/^\.\/(https?:|\/\/)/.test(u)&&u!=='./env.js');const ohne=geladen.filter(u=>!A.some(a=>a.split('?')[0]===u));p('jede geladene Datei liegt im Vorrat',!ohne.length,ohne.join())
if(process.argv.includes('--freigabe'))p('Teststand-Schalter ist aus',F.test===false,'js/fassung.js: test muss false sein')
console.log(rot?rot+' nicht bestanden':'alles bestanden');process.exit(rot?1:0)
