/* ORVIA · Zahlen lesen (v8-544)
   Eine strenge Lesart für alle Eingabefelder. Was nicht eindeutig eine Zahl ist, wird abgelehnt und erklärt, nie geraten:
   „75 g" beim Gewicht, „7 5", „75abc" oder „1.2.3" sind keine 75. Komma und Punkt gelten beide als Dezimalzeichen.
   Der untere Teil schützt jedes Zahlenfeld der App: Solange ein geändertes Feld unklar ist, wird nichts gespeichert. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var EINHEITEN={kg:1,g:1,mg:1,l:1,ml:1,cl:1,dl:1,m:1,km:1,cm:1,mm:1,kcal:1,kj:1,min:1,h:1,std:1,s:1,sek:1,w:1,watt:1,bpm:1,'%':1,lb:1,lbs:1,pfund:1,liter:1,gramm:1,kilo:1,kilogramm:1,milliliter:1,oz:1,meter:1,stunden:1,minuten:1};
  /** o: {einheiten:{name:faktor}, einheit:'kg', was:'Gewicht', stellen:2, minus:false} → {ok,wert} oder {ok:false,grund,text} */
  function lies(t,o){
    o=o||{};var beispiel=o.beispiel?', zum Beispiel '+o.beispiel:'';function nein(g,x){return {ok:false,grund:g,text:x};}
    t=String(t==null?'':t).replace(/[\u00a0\u2007\u202f]/g,' ').trim();if(!t)return nein('leer','Gib eine Zahl ein'+beispiel+'.');
    var m=/^([+\-−]?[\d.,\s]*\d)\s*(?:([a-zäöü%°/²]+)\.?)?$/i.exec(t);
    if(!m)return nein('zahl','Das ist keine Zahl. Gib nur Ziffern ein'+beispiel+'.');
    var z=m[1],e=(m[2]||'').toLowerCase(),f=1;
    if(e){var E=o.einheiten||{};if(Object.prototype.hasOwnProperty.call(E,e))f=E[e];else return nein('einheit',(EINHEITEN[e]?'„'+m[2]+'“ passt hier nicht. ':'„'+m[2]+'“ gehört nicht in dieses Feld. ')+(o.einheit?(o.was||'Der Wert')+' wird in '+o.einheit+' eingetragen.':'Gib nur die Zahl ein.'));}
    if(/\d\s+[\d.,]|[.,]\s+\d/.test(z))return nein('luecke','Zwischen den Ziffern ist eine Lücke. Schreib die Zahl zusammen'+beispiel+'.');
    z=z.replace(/\s/g,'').replace('−','-');if(!/^[+\-]?\d+([.,]\d+)?$/.test(z))return nein('zahl','Diese Zahl ist nicht eindeutig. Nutze höchstens ein Komma'+beispiel+'.');
    if(z[0]==='-'&&!o.minus)return nein('minus','Der Wert darf nicht negativ sein.');
    var s=(z.split(/[.,]/)[1]||'').length,g=o.stellen==null?3:o.stellen;if(s>g)return nein('genau',g?'Höchstens '+g+(g===1?' Nachkommastelle':' Nachkommastellen')+beispiel+'.':'Hier passt nur eine ganze Zahl'+beispiel+'.');
    var v=parseFloat(z.replace(',','.'));if(!isFinite(v))return nein('zahl','Das ist keine Zahl.');v=f===1?v:Math.round(v*f*1e4)/1e4;return {ok:true,wert:v};
  }
  /** Ersatz für parseFloat bei Eingaben: unklar ergibt NaN, nie eine halbe Zahl */
  function streng(t){if(typeof t==='number')return t;var r=lies(t,{minus:true,stellen:9});return r.ok?r.wert:NaN;}
  /* Felder mit festen Grenzen (data.js, LIM). Außerhalb wird gefragt statt still gekappt. */
  var GRENZEN={l_dist:'runKm',l_elev:'elev',l_hr:'hr',l_hrmin:'hr',l_hrmax:'hr',r_dist:'radKm',r_dur:'radMin',r_elev:'elev',r_hr:'hr',s_dist:'swimM',s_dur:'swimMin',s_long:'swimM',g_dur:'gymMin',g_sets:'sets',mo_dur:'mobMin',ssRepsIn:'reps',x_bb:'bb',x_rhr:'rhr',hmTarget:[60,240],l_cad:[100,260],wa_val:'weight',bd_weight:'weight',bd_height:[100,250],bd_bodyFat:[2,70],bd_restingHr:'rhr',bd_maxHr:[100,230],en_vo2:[10,95],en_ftp:[30,600]};
  function grenze(id){var g=GRENZEN[id];if(!g)return null;if(typeof g!=='string')return g;try{return (typeof LIM!=='undefined'&&LIM[g])||null;}catch(e){return null;}}
  function dauer(i){return /:/.test(i.placeholder||'')||i.hasAttribute('data-dauer')||/dur|zeit|time|pace|css|_tp$/i.test(i.id||'')&&i.type!=='number';}
  function zahlenfeld(i){return !!i&&i.tagName==='INPUT'&&!i.disabled&&!i.readOnly&&(i.type==='number'||i.type==='text'&&/^(decimal|numeric)$/.test(i.getAttribute('inputmode')||''))&&!i.closest('.wert-form,.onboarding,[data-eigene-pruefung]');}
  function zahlText(v){return String(v).replace('.',',');}
  /** Fehlertext eines Feldes oder '' */
  function fehler(i){
    if(!zahlenfeld(i))return '';if(i.validity&&i.validity.badInput)return 'Das ist keine eindeutige Zahl. Gib nur Ziffern ein, zum Beispiel 75,7.';var t=String(i.value||'').trim();if(!t)return '';
    if(dauer(i)){return /^[\d:.,'\s]+$/.test(t)?'':'Gib eine Zeit ein, zum Beispiel 45:30.';}
    var r=lies(t,{minus:i.type==='number'&&!(+i.min>=0),stellen:6});if(!r.ok)return r.text;var g=grenze(i.id),a=g?g[0]:i.min!==''&&i.type==='number'?+i.min:null,b=g?g[1]:i.max!==''&&i.type==='number'?+i.max:null;
    if(a!=null&&r.wert<a||b!=null&&r.wert>b)return a!=null&&b!=null?'Der Wert muss zwischen '+zahlText(a)+' und '+zahlText(b)+' liegen.':a!=null?'Mindestens '+zahlText(a)+'.':'Höchstens '+zahlText(b)+'.';return '';
  }
  root.ORVIA.zahl={lies:lies,streng:streng,fehler:fehler,grenze:grenze};
  if(typeof document==='undefined')return;
  function zeige(i,text){
    var n=i._zfehl;if(!text){if(n){n.remove();i._zfehl=null;i.removeAttribute('aria-invalid');i.removeAttribute('aria-errormessage');}return;}
    if(!n){n=document.createElement('small');n.className='zahl-fehl';n.setAttribute('role','alert');n.id='zf'+Math.random().toString(36).slice(2,8);i._zfehl=n;i.insertAdjacentElement('afterend',n);}
    n.textContent=text;i.setAttribute('aria-invalid','true');i.setAttribute('aria-errormessage',n.id);
  }
  /* Läuft vor den Handlern der Seite: ein unklarer Wert erreicht das automatische Speichern nicht */
  document.addEventListener('input',function(e){var i=e.target;if(!zahlenfeld(i))return;i._zneu=true;var f=fehler(i);if(!f)zeige(i,'');else e.stopImmediatePropagation();},true);
  document.addEventListener('change',function(e){var i=e.target;if(!zahlenfeld(i)||!i._zneu)return;var f=fehler(i);zeige(i,f);if(f)e.stopImmediatePropagation();},true);
  function huelle(b){return b.closest('form,dialog,.sheet,.orvia-sheet,.gm-modal,.modal,.orvia-modal-bg,.wo-overlay,.gm-page,.card')||document.body;}
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button,[role=button],.btn');if(!b)return;var t=(b.textContent||'')+' '+(b.getAttribute('aria-label')||'');
    if(!/speicher|sicher|fertig|übernehm|hinzuf|eintrag|bestätig|abschlie|beenden|weiter$|anlegen|^ok$/i.test(t.trim())||/abbrech|verwerf|löschen|zurück/i.test(t))return;
    var alle=[].filter.call(huelle(b).querySelectorAll('input'),function(i){return i._zneu&&i.offsetParent&&fehler(i);});if(!alle.length)return;
    e.stopImmediatePropagation();e.preventDefault();alle.forEach(function(i){zeige(i,fehler(i));});alle[0].focus();try{alle[0].scrollIntoView({block:'center',behavior:'smooth'});}catch(x){}
  },true);
})(typeof window!=='undefined'?window:globalThis);
