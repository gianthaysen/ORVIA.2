/* Original rendered images, not a geometry/material approximation. Hotspots use image coordinates.
 * App routes stay external to the scene list; adding a wing only adds an entry. */
(function(){'use strict';
const O=window.ORVIA=window.ORVIA||{}, $=id=>document.getElementById(id);
const scenes=[
 {id:'innen',name:'Wohnen',file:'wohnen.webp',w:818,h:1536,focus:.5,points:[['sternenhimmel_analyse','Analyse',.19,.47],['profil','Profil',.81,.49]]},
 {id:'galerie',name:'Galerie',file:'galerie.webp',w:1080,h:730,focus:.60,points:[['sternenhimmel_analyse','Analyse',.60,.53],['profil','Profil',.89,.89],['kueche','Küche',.12,.64,'station']]},
 {id:'kueche',name:'Küche',file:'kueche.webp',w:1080,h:738,focus:.55,points:[['ernaehrung','Gesundheit',.56,.62]]},
 {id:'kamin',name:'Kamin',file:'kamin.webp',w:1080,h:760,focus:.37,points:[['bibliothek','Bestleistungen',.35,.49],['kueche','Küche',.89,.63,'station']]},
 {id:'rad',name:'Rennrad',file:'rennrad.png',w:1179,h:909,focus:.60,points:[['performance_lab','Performance Lab',.56,.65]]},
 {id:'arbeit',name:'Arbeitsplatz',file:'laptop.webp',w:530,h:445,focus:.59,points:[['einstellungen','Einstellungen',.57,.72]]},
 {id:'aussen',name:'Terrasse',file:'aussen.jpg',w:860,h:1100,focus:.50,points:[]}
];
let active=false,index=0,scene=null,scale=1,offsetX=0,offsetY=0,drag=null,loadId=0,resize=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const panel=()=> $('orviaBasecamp'),view=()=> $('bcView'),plane=()=> $('bcPlane');
function close(){active=false;drag=null;panel()?.classList.add('hide');document.body.classList.remove('bc-explore')}
function route(a){
 if(document.body.dataset.bcPreview==='true'){ $('bcStatus').textContent='App-Verknüpfung: '+({performance_lab:'Performance Lab',sternenhimmel_analyse:'Analyse',profil:'Athletenprofil',einstellungen:'Einstellungen',bibliothek:'Bestleistungen',ernaehrung:'Gesundheit'}[a]||a);return}
 close();
 if(a==='sternenhimmel_analyse')return window._orviaGoTab('dash');
 if(a==='profil')return $('gmProf')?.scrollIntoView({block:'start'});
 if(a==='performance_lab')return window.gmPerfSetSport('cycling');
 if(a==='einstellungen')return window.gmOpenProfPage('settings');
 if(a==='bibliothek')return window.gmOpenProfPage('bestTimes');
 if(a==='ernaehrung')return window.gmOpenProfPage('health');
}
function place(){const v=view(),p=plane();if(!scene||!v.clientWidth)return;const w=scene.w*scale,h=scene.h*scale;offsetX=clamp(offsetX,Math.min(0,v.clientWidth-w),Math.max(0,v.clientWidth-w));offsetY=clamp(offsetY,Math.min(0,v.clientHeight-h),Math.max(0,v.clientHeight-h));p.style.transform='translate3d('+offsetX+'px,'+offsetY+'px,0)';}
function layout(reset){if(!scene||!view().clientWidth)return;const v=view(),p=plane();scale=Math.max(v.clientWidth/scene.w,v.clientHeight/scene.h);p.style.width=scene.w*scale+'px';p.style.height=scene.h*scale+'px';const im=p.querySelector('img');im.style.width=(scene.sourceW||scene.w)*scale+'px';im.style.height=(scene.sourceH||scene.h)*scale+'px';im.style.left=-(scene.cropX||0)*scale+'px';im.style.top=-(scene.cropY||0)*scale+'px';if(reset){offsetX=v.clientWidth/2-scene.w*scale*(scene.focus||.5);offsetY=(v.clientHeight-scene.h*scale)/2}place()}
function station(id){const next=scenes.findIndex(s=>s.id===id);if(next<0||!plane())return;const token=++loadId;index=next;const s=scenes[index];$('bcRoom').textContent=s.name;$('bcStatus').textContent='Objekte antippen · Wischen zum Erkunden';for(const b of $('bcStations').children)b.setAttribute('aria-current',String(b.dataset.bcStation===id));const im=new Image();im.alt='';im.draggable=false;im.onload=()=>{if(token!==loadId)return;scene={...s};if(!s.sourceW){scene.w=im.naturalWidth;scene.h=im.naturalHeight}const nodes=[im];for(const [action,label,x,y,type] of s.points){const b=document.createElement('button');b.type='button';b.className='bc-marker';b.style.left=(x*100)+'%';b.style.top=(y*100)+'%';b.setAttribute('aria-label',label);if(type==='station')b.dataset.bcStation=action;else b.dataset.bcAction=action;const dot=document.createElement('span');dot.textContent='+';const title=document.createElement('b');title.textContent=label;b.append(dot,title);nodes.push(b)}plane().replaceChildren(...nodes);layout(true);plane().style.opacity='1';};im.onerror=()=>{$('bcStatus').textContent='Ansicht konnte nicht geladen werden'};im.src='assets/basecamp/'+s.file;}
function step(d){station(scenes[(index+d+scenes.length)%scenes.length].id)}
function init(){const nav=$('bcStations');if(nav.childElementCount)return;for(const s of scenes){const b=document.createElement('button');b.type='button';b.dataset.bcStation=s.id;b.textContent=s.name;nav.append(b)}const v=view();v.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:offsetX,oy:offsetY};v.setPointerCapture(e.pointerId)});v.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;offsetX=drag.ox+e.clientX-drag.x;offsetY=drag.oy+e.clientY-drag.y;place()});v.addEventListener('pointerup',e=>{if(!drag)return;const dx=e.clientX-drag.x;const p=plane();if(Math.abs(dx)>55&&p.clientWidth-v.clientWidth<35)step(dx<0?1:-1);drag=null});v.addEventListener('pointercancel',()=>drag=null);v.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowRight'?1:-1)}});resize=new ResizeObserver(()=>layout(true));resize.observe(v)}
function open(){if(!panel())return;active=true;panel().classList.remove('hide');document.body.classList.add('bc-explore');init();station(scenes[index].id);panel().scrollIntoView({block:'start'})}
O.basecamp={open,close,action:route,station,scenes:scenes.map(s=>({id:s.id,name:s.name}))};
document.addEventListener('click',e=>{const b=e.target.closest('[data-bc-action],[data-bc-station],[data-bc-step],[data-bc-close],[data-bc-open]');if(!b)return;if(b.hasAttribute('data-bc-close')){if(document.body.dataset.bcPreview==='true')route('profil');else route('profil')}else if(b.hasAttribute('data-bc-open'))open();else if(b.dataset.bcAction)route(b.dataset.bcAction);else if(b.dataset.bcStation)station(b.dataset.bcStation);else step(Number(b.dataset.bcStep))});
new MutationObserver(()=>{if(!document.body.classList.contains('profile-open')&&active&&document.body.dataset.bcPreview!=='true')close()}).observe(document.body,{attributes:true,attributeFilter:['class']});
})();
