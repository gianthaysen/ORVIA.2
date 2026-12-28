// ORVIA Basecamp · Medaillenwand. Zeichnet nur belegte Erfolge des angemeldeten Kontos auf eine durchsichtige Fläche.
// Die Fläche entsteht erst im Gerät und wird nirgends gespeichert oder in ein Raumbild gerechnet.
const B=2560,H=1145,M=B/3.13                                       // Pixel je Meter der echten Wandfläche (3,13 m × 1,40 m)
const REIHE=[(5.20-5.085)/1.40*H,(5.20-4.52)/1.40*H],JE=12
const BAND={run:['#8a3b22','#d8a06a'],bike:['#1f4a4f','#9cc4b8'],bolt:['#5b4a1c','#e3c07a'],calendar:['#26324f','#a9b8dc'],activity:['#1f4a4f','#9cc4b8']}
const METALL={gold:['#fff0c0','#e0b45a','#8d6222','#5d3e12'],silber:['#ffffff','#c9ced6','#858c98','#4d535e'],bronze:['#ffd9b8','#c98452','#7f4a26','#4c2a14']}
const zahl=v=>(v%1?v.toFixed(1).replace('.',','):String(v))
/** Stufe innerhalb der eigenen Leiter: erstes Drittel Bronze, zweites Silber, letztes Gold */
export function metall(m,leitern){const l=(leitern||[]).find(x=>x.id===m.ladderId),n=l?l.steps.length:1,i=l?l.steps.indexOf(m.step):0,q=(i+1)/n;return q>.67?'gold':q>.34?'silber':'bronze'}
/** Doppelte aus wiederholtem Abgleich entfernen, neueste zuerst */
export function ordne(liste){const S=new Set(),o=[];for(const m of liste||[]){if(!m||m.step==null)continue;const k=(m.ladderId||m.label)+'|'+m.step;if(S.has(k))continue;S.add(k);o.push({...m,id:k})}return o.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))}
export function zeichne(liste,{leitern=[],leer='Hier hängen bald deine Medaillen',canvas}={}){
  const c=canvas||document.createElement('canvas');c.width=B;c.height=H;const x=c.getContext('2d'),A=ordne(liste),feld=[]
  x.clearRect(0,0,B,H)
  const platte=(t,u,cx,cy,w,h)=>{const g=x.createLinearGradient(0,cy-h/2,0,cy+h/2);g.addColorStop(0,'#d9b878');g.addColorStop(.5,'#a87f42');g.addColorStop(1,'#7b5829');x.save();x.shadowColor='#000a';x.shadowBlur=14;x.shadowOffsetY=7;x.fillStyle=g;x.beginPath();x.roundRect(cx-w/2,cy-h/2,w,h,8);x.fill();x.restore();x.strokeStyle='#f6dfae88';x.lineWidth=2;x.stroke();x.fillStyle='#2a1c0a';x.textAlign='center';x.textBaseline='middle';x.font='600 34px Inter,system-ui,sans-serif';x.fillText(t,cx,cy-(u?17:0),w-40);if(u){x.font='500 24px Inter,system-ui,sans-serif';x.fillText(u,cx,cy+22,w-40)}}
  if(!A.length){platte(leer,'Die erste kommt mit deinem ersten Meilenstein',B/2,H*.50,860,118);return {c,feld,anzahl:0}}
  const zeig=A.length>JE*2?A.slice(0,JE*2-1):A,rest=A.length-zeig.length,oben=Math.min(JE,Math.ceil(zeig.length/(zeig.length>7?2:1)))
  const reihen=[zeig.slice(0,oben),zeig.slice(oben)]
  reihen.forEach((R,r)=>{const n=R.length+(r&&rest?1:0);if(!n)return;const ab=Math.min(.262*M,(B-.22*M)/n),x0=B/2-ab*(n-1)/2;R.forEach((m,i)=>{const cx=x0+ab*i,y0=REIHE[r],lang=(.205+.012*Math.sin(i*2.1+r))*M,rad=.066*M,cy=y0+lang+rad*.86,[d,h]=BAND[m.icon]||BAND.activity,w=.040*M,k=METALL[metall(m,leitern)]
      // Schatten auf dem Holz: Licht kommt von oben
      x.save();x.filter='blur(9px)';x.fillStyle='#0009';x.beginPath();x.ellipse(cx+5,cy+17,rad*1.02,rad*1.0,0,0,7);x.fill();x.fillRect(cx-w*.5,y0+10,w*1.05,lang-6);x.restore()
      // Band: zwei Bahnen über der Stange, unten zur Öse gefasst
      for(const s of [-1,1]){const g=x.createLinearGradient(cx-w,0,cx+w,0);g.addColorStop(0,s<0?d:'#0000');x.beginPath();x.moveTo(cx+s*w*.92,y0-4);x.lineTo(cx+s*w*.02,y0-4);x.lineTo(cx-s*w*.10,y0+lang);x.lineTo(cx+s*w*.34,y0+lang);x.closePath();const q=x.createLinearGradient(cx+s*w*.9,0,cx,0);q.addColorStop(0,d);q.addColorStop(.55,d);q.addColorStop(1,s<0?'#0004':'#0002');x.fillStyle=d;x.fill();x.fillStyle=s<0?'#0000':'#0003';x.fill();x.save();x.clip();x.strokeStyle=h;x.globalAlpha=.75;x.lineWidth=w*.13;x.beginPath();x.moveTo(cx+s*w*.47,y0-4);x.lineTo(cx+s*w*.12,y0+lang);x.stroke();x.globalAlpha=.10;x.lineWidth=1.5;x.strokeStyle='#fff';for(let j=0;j<lang;j+=5){x.beginPath();x.moveTo(cx-w,y0+j);x.lineTo(cx+w,y0+j);x.stroke()}x.restore()}
      x.fillStyle='#3a2a14';x.fillRect(cx-w*.98,y0-7,w*1.96,5);x.strokeStyle=k[2];x.lineWidth=6;x.beginPath();x.arc(cx,y0+lang+4,11,0,7);x.stroke()
      // Scheibe mit Rand, Prägung und Lichtkante
      let g=x.createRadialGradient(cx-rad*.35,cy-rad*.5,rad*.05,cx,cy,rad*1.15);g.addColorStop(0,k[0]);g.addColorStop(.42,k[1]);g.addColorStop(.86,k[2]);g.addColorStop(1,k[3]);x.fillStyle=g;x.beginPath();x.arc(cx,cy,rad,0,7);x.fill();x.lineWidth=3;x.strokeStyle=k[3];x.stroke()
      g=x.createLinearGradient(cx,cy-rad,cx,cy+rad);g.addColorStop(0,k[2]);g.addColorStop(1,k[0]);x.strokeStyle=g;x.lineWidth=5;x.beginPath();x.arc(cx,cy,rad*.83,0,7);x.stroke()
      x.save();x.strokeStyle=k[3];x.globalAlpha=.5;x.lineWidth=2;for(let j=0;j<60;j++){const a=j/60*Math.PI*2;x.beginPath();x.moveTo(cx+Math.cos(a)*rad*.88,cy+Math.sin(a)*rad*.88);x.lineTo(cx+Math.cos(a)*rad*.96,cy+Math.sin(a)*rad*.96);x.stroke()}x.restore()
      x.textAlign='center';x.textBaseline='middle';const t=zahl(m.step),e=(m.unit||'').trim();const schrift=(s,y,f)=>{x.font=f;x.fillStyle=k[0];x.fillText(s,cx,y+1.6,rad*1.45);x.fillStyle=k[3];x.fillText(s,cx,y,rad*1.45)};schrift(t,cy-(e?6:0),`760 ${t.length>3?38:46}px Inter,system-ui,sans-serif`);if(e)schrift(e,cy+27,'680 20px Inter,system-ui,sans-serif')
      feld.push({m,x:cx/B,y:(y0+cy+rad)/2/H,w:ab/B,h:(cy+rad-y0+50)/H})})
    if(r&&rest){const cx=x0+ab*R.length;platte('+ '+rest,'weitere',cx,REIHE[r]+.18*M,ab*.86,104);feld.push({mehr:true,x:cx/B,y:(REIHE[r]+.18*M)/H,w:ab/B,h:.18})}})
  return {c,feld,anzahl:A.length}
}
/** Lage auf der Wand (0…1) → Medaille */
export const triff=(feld,u,v)=>feld.find(f=>Math.abs(u-f.x)<f.w/2&&Math.abs(v-f.y)<f.h/2)||null
